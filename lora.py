"""Load ordinary linear LoRA adapters onto the Flash composition LM."""
import json
import math
import re
from pathlib import Path

import folder_paths
from safetensors import SafetensorError, safe_open
import torch


PROJECTION = (
    r"layers\.(?:[0-9]|1[0-9]|2[0-3])\."
    r"(?:mlp\.(?:gate|up|down)_proj|linear_attn\.(?:in_proj_qkv|in_proj_z|out_proj)|"
    r"self_attn\.(?:q|k|v|o)_proj)"
)


def active(config):
    spec = config.get("lora")
    return spec if spec and spec["enabled"] and spec["strength"] else None


def validate(spec):
    if spec is None:
        return
    if not isinstance(spec, dict) or type(spec.get("enabled")) is not bool:
        raise ValueError("Invalid Flash LoRA settings.")
    strength = spec.get("strength")
    if (type(strength) not in (int, float) or not 0 <= strength <= 2
            or not isinstance(spec.get("name"), str) or not isinstance(spec.get("trigger", ""), str)):
        raise ValueError("Invalid Flash LoRA name, strength (0–2), or trigger.")


def add_trigger(config, caption):
    spec = active(config)
    trigger = spec.get("trigger", "").strip().rstrip(",").strip() if spec else ""
    if trigger and not re.match(r"^\s*" + re.escape(trigger) + r"(?:\s*,|\s*$)", caption, re.I):
        caption = trigger + (", " + caption if caption else "")
    return caption


def adapter_path(name):
    if not name or Path(name).suffix.lower() != ".safetensors":
        raise ValueError("Choose a Flash LM .safetensors LoRA.")
    if re.search(r"audiotok|audio[-_ ]tokeniz", Path(name).stem, re.I):
        raise ValueError("Choose a Flash composition LM LoRA. Audio tokenizer adapters are for audio input.")
    path = folder_paths.get_full_path("loras", name)
    if not path:
        raise ValueError(f"Flash LM LoRA missing: {name}. Check models/loras.")
    return Path(path)


def target(key):
    match = re.fullmatch(r"(?:layers/)?(\d+)/(.+)/([AB])", key)
    if match:
        name = f"layers.{match[1]}.{match[2].replace('/', '.')}"
    else:
        match = re.fullmatch(r"(.+)\.lora_([AB])(?:\.default)?(?:\.weight)?", key)
        if not match:
            raise ValueError(f"Unsupported Flash LM LoRA tensor: {key}")
        name = match[1].removeprefix("base_model.model.")
        name = re.sub(r"^(?:text_encoders\.lm|lm|model\.language_model|language_model\.model|model)\.", "", name)
    if not re.fullmatch(PROJECTION, name):
        raise ValueError(f"Unsupported Flash LM LoRA target: {name}")
    return "lm." + name, match[match.lastindex]


def layout(handle, settings):
    metadata = handle.metadata() or {}
    base = str(settings.get("base_model_name_or_path") or metadata.get("base_model") or "").lower()
    if (metadata.get("target", "").lower() == "dit" or "acestep-v15" in base or "ace-step" in base or "yue2" in base):
        raise ValueError("Select a composition LM LoRA for ACE Music V1 Flash.")
    if (settings.get("peft_type", "LORA") != "LORA" or any(settings.get(k) for k in
            ("use_dora", "fan_in_fan_out", "modules_to_save", "alpha_pattern", "rank_pattern", "lora_bias"))
            or settings.get("bias", "none") != "none"):
        raise ValueError("Flash Dial supports standard linear LoRA adapters.")
    pairs = {}
    for key in handle.keys():
        name, side = target(key)
        part = pairs.setdefault(name, {})
        if side in part:
            raise ValueError(f"Duplicate LoRA matrix: {name}.{side}")
        part[side] = key
    if not pairs or any(part.keys() != {"A", "B"} for part in pairs.values()):
        raise ValueError("Flash LM LoRA requires a complete pair of matrices for every layer.")
    return pairs, metadata


def adapter_config(path):
    sidecar = path.with_name("adapter_config.json")
    return json.loads(sidecar.read_text("utf-8")) if path.name == "adapter_model.safetensors" and sidecar.is_file() else {}


def options():
    result = []
    for name in folder_paths.get_filename_list("loras"):
        if not name.lower().endswith(".safetensors"):
            continue
        try:
            path = adapter_path(name)
            with safe_open(path, framework="pt", device="cpu") as handle:
                pairs, meta = layout(handle, adapter_config(path))
                first = next(iter(pairs.values()))
                shape = handle.get_slice(first["A"]).get_shape()
                if len(shape) == 2:
                    result.append(dict(name=name, rank=shape[0], layers=len(pairs),
                                       size=path.stat().st_size))
        except (ValueError, OSError, AttributeError, SafetensorError):
            # A normal LoRA directory also contains adapters for other model families.
            continue
    return result


def file_state(spec):
    path = adapter_path(spec["name"])
    sidecar = path.with_name("adapter_config.json")
    files = (path, sidecar) if path.name == "adapter_model.safetensors" and sidecar.is_file() else (path,)
    return tuple((p.stat().st_size, p.stat().st_mtime_ns) for p in files)


def apply(clip, spec):
    from comfy.sd import load_bypass_lora_for_models

    path = adapter_path(spec["name"])
    settings = adapter_config(path)
    weights = clip.cond_stage_model.state_dict()
    converted = {}
    with safe_open(path, framework="pt", device="cpu") as handle:
        pairs, metadata = layout(handle, settings)
        for name, part in pairs.items():
            a, b = (handle.get_tensor(part[side]) for side in "AB")
            weight = weights.get(name + ".weight")
            if (a.ndim != 2 or b.ndim != 2 or not a.shape[0] or b.shape[1] != a.shape[0]
                    or weight is None or weight.shape != (b.shape[0], a.shape[1])):
                raise ValueError(f"Flash LM LoRA shape mismatch: {name}")
            if not all(x.is_floating_point() and bool(torch.isfinite(x).all()) for x in (a, b)):
                raise ValueError(f"Invalid Flash LM LoRA values: {name}")
            rank = a.shape[0]
            alpha = settings.get("lora_alpha", metadata.get("alpha", metadata.get("lora_alpha")))
            if alpha is None:
                alpha = float(metadata.get("lora_scale", 1)) * rank
            else:
                alpha = float(alpha) * (math.sqrt(rank) if settings.get("use_rslora") else 1)
            if not math.isfinite(alpha):
                raise ValueError(f"Invalid Flash LM LoRA alpha: {name}")
            key = "text_encoders." + name
            converted[key + ".lora_A.weight"] = a
            converted[key + ".lora_B.weight"] = b
            converted[key + ".alpha"] = torch.tensor(alpha)
    _, patched = load_bypass_lora_for_models(None, clip, converted, 0, spec["strength"])
    injections = patched.patcher.get_injections("bypass_lora")
    if not injections:
        raise ValueError("ComfyUI did not apply the Flash LM LoRA.")
    patched.patcher.remove_injections("bypass_lora")
    # Model management compares injection keys when switching between cached CLIP clones.
    patched.patcher.set_injections(f"flash_lora:{path}:{spec['strength']}:{file_state(spec)}", injections)
    return patched


class FlashLora:
    CATEGORY = "_for_testing/Flash Dial"
    FUNCTION = "load"
    RETURN_TYPES = ("CLIP",)

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"clip": ("CLIP",), "settings": ("STRING",)}}

    @classmethod
    def IS_CHANGED(cls, settings):
        return file_state(json.loads(settings))

    def load(self, clip, settings):
        return (apply(clip, json.loads(settings)),)
