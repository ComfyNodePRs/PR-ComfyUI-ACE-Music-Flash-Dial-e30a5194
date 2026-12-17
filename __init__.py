"""ACE Music Flash Dial for ComfyUI."""
import copy
import hashlib
import math
import json
import yaml
import logging
import re
from pathlib import Path

import folder_paths
import nodes
from comfy.samplers import KSampler
from comfy_api.latest import io
from comfy_execution.graph_utils import GraphBuilder
from safetensors import safe_open

from .rhythm import BPM, METER, targets, align_plan, recover_score
from .finish import MusicFinish, PROFILES, profile_for
from . import lora, singing as performance, structure_link, form_check

WEB_DIRECTORY = "./web"
PRESETS = json.loads(Path(__file__).with_name("presets.json").read_text("utf-8"))
PRESET_BY_ID = {p["id"]: p for p in PRESETS}
DEFAULTS = dict(mode="Guided", priority="text", abc=True, loop=2, limit=8192,
                steps=15, cfg=1, sampler="ab3", scheduler="simple", denoise=1,
                Plan=[1, 30, .9, 1, 0], ABC=[.7, 30, .9, 1.005, 100], Music=[1, 100, .95, 1.2, 50])
FIELDS = [("temperature", .05, 2, float), ("top_k", 1, 1000, int),
          ("top_p", .01, 1, float), ("repetition_penalty", 1, 2, float),
          ("penalty_window", 0, 100, int)]
KEYS = ["Auto"] + [f"{key} {scale}" for key in "C C# D D# E F F# G G# A A# B".split()
                   for scale in ("major", "minor")]
LANGUAGES = json.loads(Path(__file__).with_name("languages.json").read_text("utf-8"))
VOICES = ["Auto", *LANGUAGES]
KEY = r"(?i)(?<!\w)[A-G][#b♯♭]?\s+(?:major|minor)\b"


ABC_ROLES = ("3", "7", "8", "9", "10", "11")
ABC_STYLES = ("net.high_and_low_duet", "children.japanese_childrens_choir",
              "children.school_choral_song", "children.childrens_choir")


def recommend_abc(c):
    if c.get("inst") or c.get("delivery", "song") != "song":
        return False
    role = str((c.get("singer") or {}).get("role") or "")
    return role in ABC_ROLES if role else c.get("style") in ABC_STYLES


def initial(models):
    p = PRESETS[0]
    model = next((m for m in models if re.search("ace.*music.*flash", m, re.I)), "")
    return dict(version=1, model=model, style=p["id"], base=p["caption"], vocal=p.get("vocal", ""),
                caption=p["caption"] + " Instrumental.", lyrics="", voice="Auto", duration=120,
                bpm=p["bpm"], meter=p["meter"], key="Auto", seed="0", random="randomize",
                locked=False, holdBpm=False, holdMeter=False, inst=False, params=DEFAULTS)


def number(name, x, low, high, kind=int):
    if type(x) not in (int, float) or not low <= x <= high or (kind is int and int(x) != x):
        raise ValueError(f"Flash Dial: {name} must be {kind.__name__} in [{low}, {high}].")
    return kind(x)


def check_model(model):
    if model not in folder_paths.get_filename_list("checkpoints"):
        raise ValueError(f"Flash Dial: select an installed ACE Music V1 Flash checkpoint. Missing: {model!r}")
    if model.lower().endswith(".safetensors"):
        path = folder_paths.get_full_path_or_raise("checkpoints", model)
        with safe_open(path, framework="pt", device="cpu") as handle:
            keys = handle.keys()
            if not all(any(k.endswith(suffix) for k in keys) for suffix in
                       ("ace_lm_tokenizer_json", "ace_dit_tokenizer_json")):
                raise ValueError(f"Flash Dial: {model} lacks Flash tokenizer data. Select the all-in-one Flash checkpoint.")


def parse(config):
    c = json.loads(config)
    if not isinstance(c, dict) or c.get("version") != 1:
        raise ValueError("Flash Dial: unsupported workflow version.")
    if c.get("lyricsSource", "external") not in ("external", "local"):
        raise ValueError("Flash Dial: invalid lyrics source.")
    p = c["params"]
    if not re.fullmatch(r"[0-9]{1,20}", c["seed"]) or int(c["seed"]) >= 2**64:
        raise ValueError("Flash Dial: seed must be 0–18446744073709551615.")
    sec = number("duration", c["duration"], .08, 600, float)
    if abs(sec*25 - round(sec*25)) > 1e-7:
        raise ValueError("Flash Dial: duration must use 0.04 s increments.")
    if c["bpm"] is not None:
        number("BPM", c["bpm"], 1, 2**53-1)
    for k, choices in (("key", KEYS), ("meter", ["Auto", "4/4", "3/4"]), ("voice", VOICES)):
        if c[k] not in choices:
            raise ValueError(f"Flash Dial: invalid {k}.")
    for k, choices in (("sampler", KSampler.SAMPLERS), ("scheduler", KSampler.SCHEDULERS),
                       ("mode", ["Auto", "Guided"]), ("priority", ["text", "controls"])):
        if p[k] not in choices:
            raise ValueError(f"Flash Dial: unsupported {k} {p[k]!r}. Check generation settings.")
    if any(type(x) is not bool for x in (c["inst"], c["locked"], p["abc"])):
        raise ValueError("Flash Dial: invalid toggle.")
    if type(p.get("abcFallback", True)) is not bool:
        raise ValueError("Flash Dial: invalid ABC fallback setting.")
    if type(p.get("abcAuto", False)) is not bool:
        raise ValueError("Flash Dial: invalid ABC recommendation mode.")
    if p.get("abcAuto") and not c.get("replay"):
        p["abc"] = bool(c.get("abcFixed")) or recommend_abc(c)
    for k, low, high, kind in (("loop", 1, 20, int), ("limit", 1, 8192, int),
                               ("steps", 1, 10000, int), ("cfg", 0, 100, float), ("denoise", 0, 1, float)):
        p[k] = number(k, p[k], low, high, kind)
    sampling = {}
    for stage in ("Plan", "ABC", "Music"):
        prefix = "plan_mode." if stage == "Plan" else ""
        sampling[stage] = {prefix + stage.lower() + "_" + name: number(name, v, low, high, kind)
                           for (name, low, high, kind), v in zip(FIELDS, p[stage], strict=True)}
    for field in ("plan", "abc"):
        if not isinstance(c.get(field, ""), str) or type(c.get(field+"Fixed", False)) is not bool:
            raise ValueError("Invalid score settings")
        if c.get(field+"Fixed") and not c.get(field,"").strip():
            raise ValueError("Empty fixed " + field)
    if c.get("planFixed"):
        try:
            meta = yaml.safe_load(c["plan"])
        except yaml.YAMLError as exc:
            raise ValueError("Invalid Plan YAML") from exc
        if not isinstance(meta,dict) or not meta or c["plan"].strip().startswith("{"):
            raise ValueError("Use a block YAML mapping for Plan")
    if c.get("abcFixed") and not p["abc"]:
        raise ValueError("Enable ABC or unlock the score")
    if c.get("retake") is not None:
        prefix = c["retake"]
        if (not isinstance(prefix, list) or not 0 < len(prefix) < math.floor(sec*25)
                or any(type(code) is not int or not 0 <= code < 32768 for code in prefix)):
            raise ValueError("Invalid Retake codes or cut point. Increase duration or clear Retake.")
    if "replay" in c:
        replay = c["replay"]
        codes = replay.get("codes") if isinstance(replay, dict) else None
        if (not isinstance(codes, list) or not 0 < len(codes) <= math.floor(sec*25)
                or any(type(code) is not int or not 0 <= code < 32768 for code in codes)
                or not isinstance(replay.get("stamp"), str) or c.get("retake")
                or not c.get("planFixed") or c.get("followCaption")
                or bool(c.get("abcFixed")) != p["abc"] or c.get("random") != "fixed"):
            raise ValueError("Invalid music token replay. Select Standard or reload the take from History.")
    lora.validate(c.get("lora"))
    check_model(c["model"])
    return c, p, sampling


def lyrics_source(c, lyrics):
    if c["inst"] or c.get("delivery") == "bed":
        return "muted"
    return "external" if lyrics is not None and c.get("lyricsSource") != "local" else "local"


def resolve(c, caption, lyrics, *, trigger=True, report=None):
    delivery = c.get("delivery", "song")
    source = lyrics_source(c, lyrics)
    words = "" if source == "muted" else lyrics if source == "external" else c["lyrics"]
    original, external = words, caption is not None
    singing = bool(re.sub(r"\[[^]]*\]", "", words).strip())
    if caption is None:
        if singing:
            words = performance.arrange(c, words)
        if c["locked"]:
            caption = c["caption"]
        else:
            voice = "" if c["voice"] == "Auto" else c["voice"] + (" speech." if delivery == "speech" else " vocals.")
            if singing:
                caption = " ".join(filter(None, [c["base"], c["vocal"], voice]))
            else:
                preset = PRESET_BY_ID.get(c.get("style")) if delivery == "song" else None
                base = c["base"]
                if preset and preset.get("lead") and base.startswith(preset["caption"]):
                    base = preset.get("instrumentalBase", preset["caption"]) + base[len(preset["caption"]):]
                    base += " Instrumental. Lead motif: " + preset["lead"] + "."
                else:
                    base += " Instrumental."
                caption = base
    p = c["params"]
    if p["mode"] == "Guided" and caption.strip():
        hints = []
        for regex, hint in [(BPM, f"{c['bpm']} BPM" if c["bpm"] else ""), (METER, c["meter"]), (KEY, c["key"])]:
            if hint in ("", "Auto"):
                continue
            if re.search(regex, caption):
                if p["priority"] == "controls":
                    caption = re.sub(regex, hint, caption)
            else:
                hints.append(hint)
        if hints:
            caption = caption.rstrip() + " " + ", ".join(hints) + "."
    trigger_size = len(lora.add_trigger(c, caption)) - len(caption) if c.get("structure") else 0
    caption, linked = structure_link.link(c, caption, external, original, words, trigger_size)
    caption, words, playing = structure_link.add_playing(c, caption, words, linked, trigger_size)
    if report is not None and playing:
        report["playingStatus"] = playing
    if report is not None and linked:
        report["structureLink"] = linked
    if trigger:
        caption = lora.add_trigger(c, caption)
    normalized = "\n".join(line.strip() for line in words.splitlines()) if singing else "[Instrumental]"
    if len(f"# Caption\n{caption.strip()}\n\n# Lyric\n{normalized}\n") > 4096:
        logging.warning("Flash Dial: the Flash LM sees only the first 4096 characters including headings.")
    return caption, words


def plan_body(c, caption):
    if not c.get("planFixed"):
        return ""
    body = c["plan"].strip()
    if c.get("followCaption"):
        meta = yaml.safe_load(body)
        meta["caption"] = caption
        meta["duration"] = c["duration"]
        return yaml.safe_dump(meta, allow_unicode=True, sort_keys=False).strip()
    duration = f"duration: {c['duration']:.15g}"
    return re.sub(r"(?m)^duration:.*$",duration,body) if re.search(r"(?m)^duration:",body) else body+"\n"+duration


class PlanOnly:
    """Generate a reusable plan when no new ABC is needed."""
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ("STRING","STRING")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"clip":("CLIP",),"config":("STRING",),"caption":("STRING",),"lyrics":("STRING",)}}

    def run(self, clip, config, caption, lyrics):
        import comfy.model_management as mm
        import comfy.ops
        from comfy_extras.nodes_ace import flash_sampling
        c,p,stages = parse(config)
        fields = {k.removeprefix("plan_mode."):v for k,v in stages["Plan"].items()}
        tokens = clip.tokenize(caption, lyrics=lyrics, seed=int(c["seed"]), duration=float(c["duration"]),
                               plan="", use_abc=p["abc"], loop_depth=p["loop"],
                               sampling=flash_sampling(fields,"plan"))
        encoder = clip.cond_stage_model
        if not hasattr(encoder,"_plan"):
            raise ValueError("Flash Dial requires a Flash encoder with Plan support")
        encoder.reset_clip_options()
        clip.load_model(tokens)
        device = clip.patcher.load_device
        encoder.set_clip_options({"execution_device": device})
        with mm.cuda_device_context(device), comfy.ops.use_quantized_matmul(encoder, device):
            plan,_ = encoder._plan(tokens)
        plan = plan.removeprefix("<think>").removesuffix("</think>").strip()
        if performance.link_plan(c, lyrics) or c.get("rhythmRetry", {}).get("linkPlan") or c.get("_linkStructure"):
            plan = performance.replace_caption(plan, caption)
        return align_plan(plan, *targets(c, caption))


class ScoreRhythm:
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ("STRING", "STRING", "STRING")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {**PlanOnly.INPUT_TYPES()["required"], "plan": ("STRING",), "abc": ("STRING",)}}

    def run(self, clip, config, caption, lyrics, plan, abc):
        c, p, stages = parse(config)
        bpm, meter = targets(c, caption)
        if c.get("planFixed") and (bpm or meter):
            # The fixed Plan takes priority over the controls.
            meta = plan_summary(plan)
            value = meta.get("bpm", "")
            if value.isdigit() and int(value):
                bpm = int(value)
            value = meta.get("timesignature", "").replace("time signature", "").strip()
            if value.isdigit() or re.fullmatch(r"\d+/4", value):
                meter = value.split("/")[0] + "/4"

        def regenerate(header, offset):
            import comfy.model_management as mm
            import comfy.ops
            from comfy_extras.nodes_ace import flash_sampling
            seed = (int(c["seed"]) + offset) % (2**64)
            tokens = clip.tokenize(caption, lyrics=lyrics, seed=seed, duration=float(c["duration"]),
                                   plan=plan, use_abc=True, loop_depth=p["loop"],
                                   sampling=flash_sampling(stages["ABC"], "abc"))
            enc = clip.cond_stage_model
            enc.reset_clip_options()
            clip.load_model(tokens)
            device = clip.patcher.load_device
            enc.set_clip_options({"execution_device": device})
            with mm.cuda_device_context(device), comfy.ops.use_quantized_matmul(enc, device):
                body, _ = enc._plan(tokens)
                prefix = tokens["chat"] + body + "\n<abc>\n" + header
                tok = tokens["tokenizer"]
                limit = p["limit"] - len(tok.lm.encode(header, add_special_tokens=False).ids)
                if limit <= 0:
                    return ""
                ids = enc._run_stage(tokens, prefix, "abc", limit, seed)
                score = header + tok.decode(ids, skip_special_tokens=False)
                if "</abc>" in score:
                    return score.split("</abc>", 1)[0]
                return score[:score.rfind("|") + 1]
        score, change = recover_score(abc, bpm, meter, regenerate, p.get("abcFallback", True))
        if score and c.get("_checkForm") and not c.get("abcFixed"):
            score, report = form_check.improve(score, c["structure"], regenerate, bpm, meter)
            return score, change, json.dumps(report)
        return score, change, ""


class ScorePreview:
    """Queue only the requested score stages. No sampling or VAE decode."""
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ()
    OUTPUT_NODE = True

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"config": ("STRING", {"dynamicPrompts": False})}}

    @classmethod
    def VALIDATE_INPUTS(cls, config):
        return FlashDial.VALIDATE_INPUTS(config)

    @classmethod
    def IS_CHANGED(cls, config):
        return FlashDial.IS_CHANGED(config)

    def run(self, config):
        from comfy_extras.nodes_ace import AceMusicFlashGenerateABC
        c,p,stages = parse(config)
        info = {}
        caption, lyrics = resolve(c, None, None, report=info)
        linked = info.get("structureLink") == "both"
        if linked:
            config = json.dumps({**c, "_linkStructure": True})
        plan = plan_body(c, caption)
        abc = c["abc"] if c.get("abcFixed") else ""
        planChange = abcChange = formReport = ""
        if not plan or (p["abc"] and not abc):
            clip = nodes.CheckpointLoaderSimple().load_checkpoint(c["model"])[1]
            if spec := lora.active(c):
                clip = lora.apply(clip, spec)
            if p["abc"] and not abc:
                if not plan and (linked or performance.link_plan(c, lyrics) or any(targets(c, caption))):
                    plan, planChange = PlanOnly().run(clip, config, caption, lyrics)
                options = {key.removeprefix("plan_mode."):val for key,val in stages["Plan"].items()}
                mode = {"plan_mode":"use supplied plan","plan":plan} if plan else {"plan_mode":"generate",**options}
                abc, plan = AceMusicFlashGenerateABC.execute(
                    clip=clip, caption=caption, lyrics=lyrics, duration=float(c["duration"]), seed=int(c["seed"]),
                    max_abc_tokens=p["limit"], plan_mode=mode, loop_depth=p["loop"], **stages["ABC"]).result
                check_config = json.dumps({**c, "_checkForm": info.get("structureLink") in ("both","caption","follow","fixed")})
                abc, abcChange, formReport = ScoreRhythm().run(clip, check_config, caption, lyrics, plan, abc)
            else:
                plan, planChange = PlanOnly().run(clip, config, caption, lyrics)
        if abc and c.get("abcFixed") and info.get("structureLink") in ("both","caption","follow","fixed"):
            abc, report = form_check.adjust(c["structure"], abc, fixed=True)
            formReport = json.dumps(report)
        return {"result": (), "ui": {"flashPreview": [{"formReport":json.loads(formReport) if formReport else None, "plan":plan, "abc":abc, "planChange":planChange, "abcChange":abcChange}]}}


class ContinueMusic:
    """Isolate the continuation on one CLIP wrapper, sharing the underlying weights."""
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ("CONDITIONING","FLOAT")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": dict(clip=("CLIP",), **{k:("STRING",) for k in ("config","caption","lyrics","plan","abc")})}

    def run(self, clip, config, caption, lyrics, plan, abc):
        import torch
        import comfy.model_management as mm
        from comfy.text_encoders.ace_music_flash import MUSIC_START, FRAMES_PER_SECOND
        from comfy_extras.nodes_ace import TextEncodeAceMusicFlash
        c,p,stages = parse(config)
        kept = c["retake"]
        branch = copy.copy(clip)
        encoder = branch.cond_stage_model = copy.copy(clip.cond_stage_model)
        if FRAMES_PER_SECOND != 25 or not hasattr(encoder, "_run_stage"):
            raise ValueError("Retake requires the 25 Hz ACE Music Flash text encoder.")
        original = encoder._run_stage
        resumed = False

        def resume(tokens, prefix, stage, limit, seed, sampling=None):
            nonlocal resumed
            if stage != "music":
                return original(tokens, prefix, stage, limit, seed, sampling)
            device = torch.device(encoder.execution_device)
            dtype = torch.bfloat16 if mm.should_use_bf16(device) else torch.float32
            tokenizer = tokens["tokenizer"].lm
            ids = tokenizer.encode(prefix, add_special_tokens=False).ids + [MUSIC_START+n for n in kept]
            tail = encoder.lm.generate_stage(ids, limit-len(kept), stage, seed % (2**64), device, dtype,
                                             tokenizer, sampling or tokens["sampling"][stage], tokens["loop_depth"])
            if not tail:
                raise ValueError("No continuation generated. Try a different seed or earlier cut.")
            resumed = True
            return kept + tail

        encoder._run_stage = resume
        try:
            result = TextEncodeAceMusicFlash.execute(
                clip=branch, caption=caption, lyrics=lyrics, duration=float(c["duration"]), seed=int(c["seed"]),
                plan_mode={"plan_mode":"use supplied plan","plan":plan}, abc=abc, use_abc=False,
                loop_depth=p["loop"], **stages["Music"], **stages["ABC"]).result
            if not resumed:
                raise ValueError("This encoder does not support Retake.")
            return result
        finally:
            del encoder._run_stage


def plan_summary(plan):
    try:
        meta = yaml.safe_load(plan) if plan else {}
    except (yaml.YAMLError, ValueError, RecursionError):
        return {}
    if not isinstance(meta, dict):
        return {}
    fields = ("bpm", "keyscale", "timesignature", "language", "duration", "caption")
    return {key: str(meta[key]) for key in fields if type(meta.get(key)) in (int, float, str)}


def token_stamp(c, caption, lyrics, plan, abc, codes):
    # Bind the performance to the effective inputs, independent of synthesis settings.
    identity = [c["model"], c["seed"], float(c["duration"]), c.get("style"), c["bpm"],
                c["meter"], c["key"], c["voice"], caption, lyrics, plan, abc, codes]
    if spec := lora.active(c):
        identity.append([spec["name"], float(spec["strength"]), spec.get("trigger", "")])
    return hashlib.sha256(json.dumps(identity, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


class ReplayMusic:
    """Rebuild Flash text conditioning from a saved performance without running the LM."""
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ("CONDITIONING", "FLOAT")

    @classmethod
    def INPUT_TYPES(cls):
        return ContinueMusic.INPUT_TYPES()

    def run(self, clip, config, caption, lyrics, plan, abc):
        import torch
        import comfy.model_management as mm
        from comfy.text_encoders.ace_music_flash import FRAMES_PER_SECOND, INSTRUCTION
        c, _, _ = parse(config)
        codes = c["replay"]["codes"]
        if (FRAMES_PER_SECOND != 25 or not plan.strip()
                or token_stamp(c, caption, lyrics, plan, abc, codes) != c["replay"]["stamp"]):
            raise ValueError("Music tokens do not match the inputs. Check external Caption or select Standard.")
        duration = float(c["duration"])
        tokens = clip.tokenize(caption, lyrics=lyrics, duration=duration, plan=plan, use_abc=False)
        encoder = clip.cond_stage_model
        # Only use the two DiT text towers. Keep the shared CLIP and its LM untouched.
        _, meta = encoder._plan(tokens)
        words = re.sub(r"\[[^\]]*\]", " ", lyrics).strip()
        language = str(meta.get("language") or "").split(",")[0].strip() if words else "zxx"
        if words and language.lower() in ("", "unknown", "und", "zxx", "none", "null", "n/a"):
            language = "en"
        description = meta.get("caption")
        if not isinstance(description, str) or description.strip().lower() in ("", "n/a", "none", "null"):
            description = caption
        meter = str(meta.get("timesignature") or "N/A").replace("time signature", "").strip()
        prompt = (f"# Instruction\n{INSTRUCTION}\n\n# Caption\n{description}\n\n# Metas\n"
                  f"- bpm: {meta.get('bpm') or 'N/A'}\n- timesignature: {meter}\n- keyscale: {meta.get('keyscale') or 'N/A'}\n"
                  f"- duration: {math.ceil(duration)} seconds\n<|endoftext|>\n")
        lyric = f"# Languages\n{language}\n\n# Lyric\n{lyrics}<|endoftext|>\n"
        clip.load_model(tokens)
        device = clip.patcher.load_device
        dtype = torch.bfloat16 if mm.should_use_bf16(device) else torch.float32

        def encode(tower, text, limit):
            ids = tokens["tokenizer"].dit.encode(text, add_special_tokens=False).ids[:limit]
            return tower(torch.tensor([ids], device=device), dtype=dtype)[0]

        with mm.cuda_device_context(device):
            prompt_embedding = encode(encoder.prompt_encoder, prompt, 512)
            lyric_embedding = encode(encoder.lyrics_encoder, lyric, 2048)
        extra = {"lyrics": lyric_embedding, "pooled_output": None,
                 "audio_codes": torch.tensor([codes], dtype=torch.long)}
        return ([[prompt_embedding, extra]], len(codes) / FRAMES_PER_SECOND)


class Take:
    """Pass through audio and emit the effective inputs from this execution."""
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "run"
    RETURN_TYPES = ("AUDIO",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": dict(audio=("AUDIO",), conditioning=("CONDITIONING",), seconds=("FLOAT",),
                                 **{k: ("STRING",) for k in ("caption", "lyrics", "config", "plan", "abc", "source", "caption_source")}),
                "optional": {"caption_before_trigger": ("STRING",), "planChange": ("STRING",), "abcChange": ("STRING",), "formReport": ("STRING",)}}

    def run(self, audio, conditioning, config, **take):
        c = json.loads(config)
        report = take.pop("formReport", "")
        if report:
            take["formReport"] = json.loads(report)
        preview = c.pop("barPreview", None)
        if (isinstance(preview, dict) and c.get("abcFixed") and preview.get("abc") == take.get("abc")
                and not take.get("formReport", {}).get("corrections")):
            saved = preview.get("report", {})
            if isinstance(saved, dict) and saved.get("originalABC") and saved.get("corrections"):
                current = take.setdefault("formReport", saved)
                current.update(originalABC=saved["originalABC"], corrections=saved["corrections"])
        take["reused"] = c.pop("replay", None) is not None
        if "rhythmRetry" in c:
            take["rhythmRetry"] = c.pop("rhythmRetry")
        if take.get("abcChange", "").startswith("ABC OFF"):
            take["abcFallback"] = True
            c["params"].update(abc=False, abcAuto=False)
        if "_structureLink" in c:
            take["structureLink"] = c.pop("_structureLink")
        if "_playingStatus" in c:
            take["playingStatus"] = c.pop("_playingStatus")
        take["config"] = c
        take["meta"] = plan_summary(take["plan"])
        take["frames"] = int(conditioning[0][1]["audio_codes"].shape[-1])
        if c.get("history", True):
            take["codes"] = conditioning[0][1]["audio_codes"][0].tolist()
            take["stamp"] = token_stamp(c, take["caption"], take["lyrics"], take["plan"], take["abc"], take["codes"])
            wave = audio["waveform"][0].detach().float().abs().amax(dim=0)
            if wave.numel():
                import torch
                take["peaks"] = torch.nn.functional.adaptive_max_pool1d(wave.view(1,1,-1), 512).flatten().tolist()
        bpm, meter = targets(c, take["caption"])
        audio = dict(audio, flash_style=c.get("style", ""), flash_seed=str(c["seed"]),
                     flash_bpm=bpm, flash_meter=meter)
        return {"result": (audio,), "ui": {"flashDial": [take]}}


class MusicLyrics(io.ComfyNode):
    @classmethod
    def define_schema(cls):
        return io.Schema(
            node_id="Ukr8AceMusicLyrics",
            display_name="ACE Music Lyrics",
            category="audio/ACE Music",
            search_aliases=["lyrics", "song lyrics", "歌詞", "作詞"],
            inputs=[io.String.Input("lyrics", multiline=True, default="", dynamic_prompts=False, socketless=True)],
            outputs=[io.String.Output(display_name="lyrics")],
        )

    @classmethod
    def execute(cls, lyrics: str) -> io.NodeOutput:
        return io.NodeOutput(lyrics)


class FlashDial:
    CATEGORY = "audio/ACE Music"
    FUNCTION = "render"
    RETURN_TYPES = ("AUDIO", "FLOAT", "STRING", "STRING", "STRING", "STRING", "STRING")
    RETURN_NAMES = ("AUDIO", "seconds", "caption", "lyrics", "plan", "abc", "seed")
    DESCRIPTION = "Compose and render ACE Music V1 Flash audio. Connect AUDIO to a preview or save node."

    @classmethod
    def INPUT_TYPES(cls):
        models = folder_paths.get_filename_list("checkpoints")
        metadata = dict(models=models, presets=PRESETS, abcRoles=ABC_ROLES, abcStyles=ABC_STYLES, keys=KEYS, voices=VOICES, voiceLabels=LANGUAGES, exampleVoices=VOICES[1:31],
                        samplers=KSampler.SAMPLERS, schedulers=KSampler.SCHEDULERS)
        return {"required": {"config": ("STRING", {"default": json.dumps(initial(models)),
                                                  "dynamicPrompts": False, "dial": metadata})},
                "optional": {"caption": ("STRING", {"forceInput": True}),
                             "lyrics": ("STRING", {"forceInput": True, "lazy": True})}}

    def check_lazy_status(self, config, **inputs):
        if "lyrics" in inputs and inputs["lyrics"] is None and lyrics_source(json.loads(config), "") == "external":
            return ["lyrics"]
        return []

    @classmethod
    def VALIDATE_INPUTS(cls, config):
        try:
            c, _, _ = parse(config)
            if "replay" not in c and (spec := lora.active(c)):
                lora.adapter_path(spec["name"])
        except (TypeError, KeyError, ValueError, OSError) as exc:
            return f"Flash Dial: {exc}"
        return True

    @classmethod
    def IS_CHANGED(cls, config, caption=None, lyrics=None):
        c = json.loads(config)
        return lora.file_state(spec) if "replay" not in c and (spec := lora.active(c)) else None

    def render(self, config, caption=None, lyrics=None):
        c, p, stages = parse(config)
        source = lyrics_source(c, lyrics)
        cap_source = "external" if caption is not None else "held" if c["locked"] else "auto"
        info = {}
        raw_caption, lyrics = resolve(c, caption, lyrics, trigger=False, report=info)
        linked = info.get("structureLink") == "both"
        caption = lora.add_trigger(c, raw_caption)
        graph = GraphBuilder()
        load = graph.node("CheckpointLoaderSimple", ckpt_name=c["model"])
        clip = load.out(1)
        if "replay" not in c and (spec := lora.active(c)):
            clip = graph.node("FlashDialLora", clip=clip, settings=json.dumps(spec)).out(0)
        seed = int(c["seed"])
        common = dict(clip=clip, caption=caption, lyrics=lyrics, duration=float(c["duration"]),
                      seed=seed, loop_depth=p["loop"])
        plan = c["plan"] if "replay" in c else plan_body(c, caption)
        abc = c["abc"] if c.get("abcFixed") else ""
        plan_change = abc_change = form_report = ""
        check_form = info.get("structureLink") in ("both","caption","follow","fixed")
        if abc and check_form:
            abc, report = form_check.adjust(c["structure"], abc, fixed=True)
            form_report = json.dumps(report)
        guided = any(targets(c, caption))
        if not plan and (linked or guided or not p["abc"] or abc or (cap_source=="auto" and performance.link_plan(c, lyrics))):
            plan_config = config if cap_source!="external" else json.dumps({**c,"singer":{}})
            if linked:
                # Bar fitting happens after ABC generation. Share the upstream
                # ComfyUI cache key across modes while keeping the full take config.
                structure = dict(c["structure"])
                structure.pop("barMode", None)
                plan_config = json.dumps({**c, "structure": structure, "_linkStructure": True})
            design = graph.node("FlashDialPlanOnly",clip=clip,config=plan_config,caption=caption,lyrics=lyrics)
            plan, plan_change = design.out(0), design.out(1)
        mode = ({"plan_mode":"use supplied plan","plan_mode.plan":plan} if plan else
                {"plan_mode": "generate", **stages["Plan"]})
        if p["abc"] and not abc:
            score = graph.node("AceMusicFlashGenerateABC", max_abc_tokens=p["limit"],
                               **common, **mode, **stages["ABC"])
            abc, plan = score.out(0), score.out(1)
            if guided or check_form:
                check_config = json.dumps({**c,"_checkForm":check_form})
                check = graph.node("FlashDialScoreRhythm", clip=clip, config=check_config, caption=caption,
                                   lyrics=lyrics, plan=plan, abc=abc)
                abc, abc_change, form_report = check.out(0), check.out(1), check.out(2)
        mode = {"plan_mode": "use supplied plan", "plan_mode.plan": plan}
        if "replay" in c or c.get("retake"):
            music = graph.node("FlashDialReplay" if "replay" in c else "FlashDialContinue",
                               clip=clip, config=config, caption=caption, lyrics=lyrics,
                               plan=plan, abc=abc)
        else:
            music = graph.node("TextEncodeAceMusicFlash", use_abc=False, abc=abc,
                               **common, **mode, **stages["Music"], **stages["ABC"])
        latent = graph.node("EmptyAceMusicFlashLatentAudio", seconds=music.out(1), batch_size=1)
        zero = graph.node("ConditioningZeroOut", conditioning=music.out(0))
        sampler = graph.node("KSampler", model=load.out(0), seed=seed, steps=p["steps"], cfg=p["cfg"],
                             sampler_name=p["sampler"], scheduler=p["scheduler"], denoise=p["denoise"],
                             positive=music.out(0), negative=zero.out(0), latent_image=latent.out(0))
        audio = graph.node("VAEDecodeAudio", samples=sampler.out(0), vae=load.out(2))
        audio = graph.node("FlashDialTake", audio=audio.out(0), conditioning=music.out(0), seconds=music.out(1),
                           source=source, caption_source=cap_source, formReport=form_report, planChange=plan_change, abcChange=abc_change,
                           config=json.dumps({**c, "_structureLink": info["structureLink"], "_playingStatus": info.get("playingStatus","")}) if info else config,
                           caption=caption, lyrics=lyrics, plan=plan, abc=abc)
        if caption != raw_caption:
            audio.set_input("caption_before_trigger", raw_caption)
        expanded = graph.finalize()
        missing = {v["class_type"] for v in expanded.values()} - nodes.NODE_CLASS_MAPPINGS.keys()
        if missing:
            raise RuntimeError("Install a ComfyUI build with Flash support. Missing: " + ", ".join(sorted(missing)))
        return {"expand": expanded, "result": (audio.out(0), music.out(1), caption, lyrics, plan, abc, str(seed))}


NODE_CLASS_MAPPINGS = {"Ukr8AceMusicFinish": MusicFinish, "Ukr8AceMusicLyrics": MusicLyrics, "Ukr8AceMusicFlashDial": FlashDial, "FlashDialScoreRhythm": ScoreRhythm, "FlashDialPlanOnly": PlanOnly, "FlashDialTake": Take,
                       "FlashDialPreview": ScorePreview, "FlashDialContinue": ContinueMusic, "FlashDialReplay": ReplayMusic,
                       "FlashDialLora": lora.FlashLora}
NODE_DISPLAY_NAME_MAPPINGS = {"Ukr8AceMusicFinish": "ACE Music Finish", "Ukr8AceMusicLyrics": "ACE Music Lyrics", "Ukr8AceMusicFlashDial": "ACE Music Flash Dial"}

# Standalone graph tools can load the node before ComfyUI creates its server.
from server import PromptServer
if hasattr(PromptServer, "instance"):
    from . import lyrics_server
    from aiohttp import web

    @PromptServer.instance.routes.get("/ace-flash-dial/loras")
    async def lora_list(request):
        import asyncio
        return web.json_response(await asyncio.to_thread(lora.options))

    @PromptServer.instance.routes.get("/ace-flash-dial/finish")
    async def finish_profiles(request):
        return web.json_response({"profiles": list(PROFILES), "styles": {
            p["id"]: {"profile": profile_for(p["id"]), "label": p["label"]} for p in PRESETS
        }})

    @PromptServer.instance.routes.post("/ace-flash-dial/inputs")
    async def preview_inputs(request):
        """Use the same text resolution as the queued node, without loading weights."""
        try:
            data = await request.json()
            c = data["config"]
            cap, words = data.get("caption"), data.get("lyrics")
            if any(x is not None and not isinstance(x, str) for x in (cap, words)):
                raise ValueError("Invalid external text")
            info = {}
            caption, lyrics = resolve(c, cap, words, report=info)
            plan = plan_body(c, caption)
            abc = c["abc"] if c.get("abcFixed") and c["params"]["abc"] else ""
            if abc and info.get("structureLink") in ("both","caption","follow","fixed"):
                abc, info["formReport"] = form_check.adjust(c["structure"], abc, fixed=True)
            return web.json_response(dict(**info, caption=caption, lyrics=lyrics, source=lyrics_source(c, words),
                                          plan=plan, meta=plan_summary(plan),
                                          abc=abc))
        except (KeyError, TypeError, ValueError, AttributeError, yaml.YAMLError, RecursionError):
            raise web.HTTPBadRequest()
