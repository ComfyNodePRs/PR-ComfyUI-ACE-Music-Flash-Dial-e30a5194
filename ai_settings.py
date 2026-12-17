"""Local-only text assistant preferences. Never accept a command or path from the browser."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import tempfile

LM = Path.home() / ".lmstudio"
MODEL = "Qwen3.5-4B-Q4_K_S.gguf"
FILENAME = "ace-music-flash-dial-ai.json"
RANGES = {
    "temperature": [0, 2, .01], "top_p": [.01, 1, .01], "top_k": [1, 1000, 1],
    "min_p": [0, 1, .01], "presence_penalty": [-2, 2, .01],
    "repeat_penalty": [.5, 2, .01], "max_tokens": [32, 8192, 1],
}
LIMITS = {"context": [2048, 32768, 1], "layers": [0, 999, 1], "threads": [1, 128, 1],
          "seed": [-1, 2147483647, 1]}


def profile(temp, p=.9, k=30, presence=0., limit=240):
    return dict(temperature=temp, top_p=p, top_k=k, min_p=0., presence_penalty=presence,
                repeat_penalty=1., max_tokens=limit)


DEFAULTS = dict(model="auto", runtime="auto", context=8192, layers=999, threads=8, seed=-1,
                caption=profile(.45), repair=profile(.25), write=profile(.7, .8, 20, 1.5, 2048),
                arrange=profile(.15, limit=2048))


def validate(value, defaults=DEFAULTS):
    if not isinstance(value, dict) or value.keys() != defaults.keys():
        raise ValueError("settings")
    for key, expected in defaults.items():
        v = value[key]
        if isinstance(expected, dict):
            validate(v, expected)
        elif isinstance(expected, str):
            if not isinstance(v, str) or not re.fullmatch(r"auto|[a-f0-9]{20}", v):
                raise ValueError("settings")
        else:
            lo, hi, step = (LIMITS if key in LIMITS else RANGES)[key]
            if (type(v) not in (int, float) or not lo <= v <= hi or
                    (step == 1 and type(v) is not int)):
                raise ValueError("settings")
    if defaults is DEFAULTS and any(value[k]["max_tokens"] >= value["context"]
                                    for k in ("caption","repair","write","arrange")):
        raise ValueError("settings")
    return value


def load(path):
    if not path.exists():
        return DEFAULTS
    return validate(json.loads(path.read_text(encoding="utf-8")))


def save(path, data):
    validate(data)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, mode="w", encoding="utf-8") as f:
        temp = Path(f.name)
        json.dump(data, f)
    try:
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def devices(models_dir):
    """Discover trusted server paths only. Labels omit absolute home directories."""
    models, runtimes = {}, {}
    def add(group, path, source, label):
        if not path or not Path(path).is_file():
            return
        path = Path(path)
        ident = hashlib.sha256(os.fsencode(os.path.normcase(str(path.absolute())))).hexdigest()[:20]
        group.setdefault(ident, (path, source, label))

    configured = os.getenv("FLASH_DIAL_LLAMA_SERVER")
    if configured:
        add(runtimes, configured, "FLASH_DIAL_LLAMA_SERVER", Path(configured).name)
    else:
        lm_servers = (LM/"extensions/backends").glob("llama.cpp-win-x86_64-nvidia-cuda13-avx2-*/llama-server.exe")
        for exe in sorted(lm_servers, key=lambda p:tuple(map(int,re.findall(r"\d+",p.parent.name))), reverse=True):
            add(runtimes, exe, "LM Studio", exe.parent.name)
        exe = shutil.which("llama-server")
        if exe:
            add(runtimes, exe, "PATH", Path(exe).name)
    configured = os.getenv("FLASH_DIAL_GGUF")
    if configured:
        add(models, configured, "FLASH_DIAL_GGUF", Path(configured).name)
    else:
        local = Path(models_dir)/"LLM"
        original = LM/"models/unsloth/Qwen3.5-4B-GGUF"
        add(models, local/MODEL, "models/LLM", MODEL)
        add(models, original/MODEL, "LM Studio", MODEL)
        for root, source in [(local, "models/LLM"), (LM/"models", "LM Studio")]:
            pattern = "*/*/*.gguf" if root == LM/"models" else "**/*.gguf"
            for f in sorted(root.glob(pattern)):
                if re.match(r"(?i)^qwen3[._-]?5[-_ ]4b(?=[._ -])", f.name) and not re.search(r"(?i)mmproj|vision|-\d{5}-of-", f.name):
                    add(models, f, source, f.relative_to(root).as_posix())
    return {"model":models, "runtime":runtimes}


def describe(available):
    return {key:[dict(id=i,source=source,name=label) for i,(_,source,label) in group.items()]
            for key,group in available.items()}


def resolve(available, prefs):
    selected = {}
    for key, group in available.items():
        ident = prefs[key]
        if ident == "auto":
            ident = next(iter(group), None)
        if ident not in group:
            raise ValueError(key)
        selected[key] = group[ident][0]
    return selected


def command(exe, model, prefs, port, token):
    threads = str(prefs["threads"])
    return [str(exe), "-m", str(model), "--host", "127.0.0.1", "--port", str(port), "--api-key", token,
            "-c", str(prefs["context"]), "-np", "1", "-ngl", str(prefs["layers"]), "--no-mmproj",
            "--no-webui", "--reasoning", "off", "--jinja", "-t", threads, "-tb", threads]


LANGUAGE_GUIDANCE = (
    "日本語で回答\n"
    "ユーザーの入力した言葉に誤変換があると思われる場合は伝えたいと思われる言葉を推測すること。\n"
    "これは通常の回答と依頼文の解釈に適用する。以下の出力形式と言語指定を優先し、"
    "Captionは英語、歌詞は指定言語で出力する。原文、残すフレーズ、タグ、JSONキーは勝手に修正しない。\n"
)


def configure(payload, prefs, action, attempt):
    stage = "repair" if action == "caption" and attempt else action
    seed = secrets.randbits(31) if prefs["seed"] == -1 else (prefs["seed"] + attempt) % 2**31
    payload.update(prefs[stage], seed=seed)
    system = payload["messages"][0]
    if not system["content"].startswith(LANGUAGE_GUIDANCE):
        system["content"] = LANGUAGE_GUIDANCE + system["content"]
    return dict(stage=stage, seed=seed, system=payload["messages"][0]["content"], **prefs[stage])
