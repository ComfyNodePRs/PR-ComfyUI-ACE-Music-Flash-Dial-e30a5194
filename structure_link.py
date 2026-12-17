"""Render a saved timeline as performance directions without modifying source text."""
import re

KINDS = frozenset(("Intro", "Verse", "Pre-Chorus", "Chorus", "Guitar Solo", "Final Chorus",
                   "Outro", "Drop", "Bridge", "Instrumental", "Build-Up", "Rap", "Hook",
                   "Refrain", "Break", "Breakdown", "Post-Chorus", "Spoken", "Piano Solo", "Sax Solo", "Solo"))
PREFIX = "Song form in order: "


def link(c, caption, external, original, sent, trigger_size=0):
    form = c.get("structure")
    if not isinstance(form, dict):
        return caption, ""
    mode = form.get("link", "both")
    if mode not in ("both", "caption"):
        return caption, "off"
    if c.get("replay") or c.get("retake"):
        return caption, "reuse"
    if external:
        return caption, "external"
    if c.get("locked") and not form.get("includeHeld"):
        return caption, "held"
    if PREFIX in caption:
        return caption, "embedded"
    if (form.get("style") != c.get("style") or form.get("output") != original
            or form.get("limit") != c.get("duration")
            or (c.get("bpm") and form.get("bpm") != c["bpm"])
            or (c.get("meter") in ("3/4", "4/4") and form.get("meter") != c["meter"])):
        return caption, "stale"
    parts = form.get("parts")
    if not isinstance(parts, list) or not parts:
        return caption, "stale"
    sequence = []
    instrumental = not re.sub(r"\[[^\]]*\]", "", sent).strip()
    for p in parts:
        if (not isinstance(p, dict) or not isinstance(p.get("kind"), str) or p["kind"] not in KINDS
                or type(p.get("bars")) is not int or not 1 <= p["bars"] <= 10000):
            return caption, "stale"
        kind, n = p["kind"], p["bars"]
        if instrumental and kind in ("Verse", "Chorus", "Final Chorus", "Pre-Chorus", "Hook", "Refrain"):
            kind = "instrumental " + kind
        sequence.append(f"{n} {'bar' if n == 1 else 'bars'} {kind.lower()}")
    suffix = PREFIX + ", then ".join(sequence) + "."
    base = caption.rstrip() + " " + suffix
    result = base
    default_policy = "balanced" if c.get("params", {}).get("abc", True) else "auto"
    if not instrumental and form.get("policy",default_policy) in ("balanced","strict"):
        offset = 0
        lines = []
        for part in parts:
            if str(part.get("text","")).strip():
                lines.append((offset, offset+part["bars"]))
            offset += part["bars"]
        if lines:
            first = lines[0][0]
            start = f"after just {first} bars" if first else "on the first beat"
            result += f" Lead vocals enter {start}. Sing all lyrics in order, finishing by bar {lines[-1][1]}."
            if len(lines)>1:
                result += f" Begin the last vocal section at bar {lines[-1][0]+1}. Keep instrumental fills within their allotted bars."

    body = "\n".join(line.strip() for line in sent.splitlines()) if not instrumental else "[Instrumental]"
    if len(f"# Caption\n{result.strip()}\n\n# Lyric\n{body}\n") + trigger_size > 4096:
        result = base
        if len(f"# Caption\n{base.strip()}\n\n# Lyric\n{body}\n") + trigger_size > 4096:
            return caption, "length"
    if c.get("planFixed"):
        return result, "follow" if c.get("followCaption") else "fixed"
    return result, mode


def add_playing(c, caption, words, linked, trigger_size):
    """Keep lyric originals untouched and prefer complete directions to partial ones."""
    form = c.get("structure") or {}
    if linked not in ("both", "caption", "fixed", "follow"):
        return caption, words, ""
    cues = form.get("performanceCues")
    parts = form["parts"]
    if not isinstance(cues, list) or len(cues) != len(parts):
        return caption, words, ""
    grouped, tags = {}, []
    sung = bool(re.sub(r"\[[^\]]*\]", "", words).strip())
    for index, (part, cue) in enumerate(zip(parts, cues), 1):
        if not isinstance(cue, dict):
            return caption, words, "invalid"
        values = []
        for track in ("vocal", "guitar"):
            if track == "vocal" and (not sung or c.get("delivery") == "speech" or
                    part["kind"] == "Spoken" or not re.sub(r"\[[^\]]*\]", "", str(part.get("text",""))).strip()):
                continue
            phrase = cue.get(track, "")
            if not isinstance(phrase, str) or re.search(r"[\[\]\r\n]", phrase):
                return caption, words, "invalid"
            if phrase.strip():
                values.append(phrase.strip())
        description = ". ".join(values)
        tags.append("[" + " / ".join(values) + "]" if values else "")
        if description:
            grouped.setdefault(description, []).append(f"{index} {part['kind']}")
    if not grouped:
        return caption, words, ""
    result = caption + " Performance cues: " + " ".join(
        ", ".join(labels) + ": " + desc + "." for desc, labels in grouped.items())

    def fits(text):
        body = "\n".join(line.strip() for line in text.splitlines()) if sung else "[Instrumental]"
        return len(f"# Caption\n{result.strip()}\n\n# Lyric\n{body}\n") + trigger_size <= 4096

    if not fits(words):
        return caption, words, "length"
    if not sung or form.get("playTags") is not True:
        return result, words, "caption"
    # Locate the exported headers in order. Singer assignments may add a suffix.
    lines = words.splitlines(keepends=True)
    pos = 0
    for p, tag in zip(parts, tags):
        expected = str(p.get("tag") or p["kind"])
        if p["kind"] == "Verse" and re.fullmatch(r"verse\s*\d*", expected, re.I):
            expected = "Verse"
        name = re.split(r"\d+\s*(?:bars?\b|小節)", expected, flags=re.I)[0].strip()
        while pos < len(lines) and not re.match(r"^\s*\[" + re.escape(name) + r"(?:\s|\]|\d)", lines[pos], re.I):
            pos += 1
        if pos == len(lines):
            return result, words, "unmatched"
        if tag:
            nl = "\r\n" if lines[pos].endswith("\r\n") else "\n"
            lines[pos] = lines[pos].rstrip("\r\n") + nl + tag + nl
        pos += 1
    tagged = "".join(lines)
    return (result, tagged, "tags") if fits(tagged) else (result, words, "tagsLength")
