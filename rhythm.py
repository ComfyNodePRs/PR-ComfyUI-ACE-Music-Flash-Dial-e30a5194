"""Guided rhythm constraints. ACE Plan uses quarter-note meter numerators."""
import re
import yaml

BPM = r"(?i)(?:\b\d+(?:\.\d+)?\s*bpm\b|\bbpm\s*[:=]?\s*\d+(?:\.\d+)?)"
METER = r"(?<!\d)\d{1,2}\s*/\s*(?:2|4|8|16)\b"


def targets(c, caption):
    if c["params"]["mode"] != "Guided" or "replay" in c:
        return None, None
    bpm = int(c["bpm"]) if c["bpm"] else None
    meter = None if c["meter"] == "Auto" else c["meter"]
    if c["params"]["priority"] == "text":
        if bpm and (match := re.search(BPM, caption)):
            value = float(re.search(r"\d+(?:\.\d+)?", match[0])[0])
            bpm = int(value) if value.is_integer() and value > 0 else None
        if meter and (match := re.search(METER, caption)):
            value = re.sub(r"\s", "", match[0])
            meter = value if value.endswith("/4") else None
    return bpm, meter


def align_plan(plan, bpm, meter):
    if not (bpm or meter):
        return plan, ""
    data = yaml.safe_load(plan)
    changes = []
    for key, label, value in (("bpm", "BPM", bpm), ("timesignature", "M", int(meter[:-2]) if meter else None)):
        old = data.get(key)
        if value and str(old) != str(value):
            changes.append(f"{label} {old if old is not None else '—'} → {value}")
            data[key] = value
    if changes:
        plan = yaml.safe_dump(data, allow_unicode=True, sort_keys=False).strip()
    return plan, " · ".join(changes)


def header(abc, field):
    return re.search(r"(?m)^" + field + r":[^\n]*", abc)


class ScoreConflict(ValueError):
    """Only malformed score data is recoverable, never inference or cancellation errors."""


def align_score(abc, bpm, meter, regenerate):
    if not abc.strip() or not (meter or bpm):
        return abc, ""
    changes = []
    m = header(abc, "M")
    if meter and (not m or m[0][2:].split("%")[0].strip() != meter):
        changes.append(f"{m[0] if m else 'M:—'} → {meter}")
        # Re-score under the correct meter. Relabelling bars changes their meaning.
        abc = regenerate(f"X:1\nT:\nM:{meter}\n")
        if not abc or not header(abc, "K") or "|" not in abc:
            raise ScoreConflict("Flash Dial: incomplete ABC after meter correction. Increase Max ABC tokens or try another seed.")
    q = header(abc, "Q")
    if bpm and (not q or q[0].strip() != f"Q:1/4={bpm}"):
        changes.append(f"{q[0] if q else 'Q:—'} → 1/4={bpm}")
        pos = q or header(abc, "K")
        start = pos.start() if pos else 0
        abc = abc[:start] + f"Q:1/4={bpm}" + (abc[q.end():] if q else "\n" + abc[start:])
    for field, expected in (("M", meter), ("Q", f"1/4={bpm}" if bpm else None)):
        if expected:
            body = re.sub(r"(?m)%.*$", "", abc)
            values = re.findall(r"(?m)^[ \t]*" + field + r":([^\n]*)", body)
            values.extend(re.findall(r"\[" + field + r":([^\]\n]*)\]", body))
            if not values or any(x.strip() != expected for x in values):
                raise ScoreConflict(f"Flash Dial: conflicting ABC {field} fields. Try another seed.")
    return abc, " · ".join(changes)


def recover_score(abc, bpm, meter, generate, fallback=True):
    """Check all voices. Retry only the ABC stage, then optionally omit the score."""
    if not meter and not bpm:
        return abc, ""
    prefix = "X:1\nT:\n"
    if meter:
        prefix += f"M:{meter}\n"
    prefix += "L:1/32\n"
    if bpm:
        prefix += f"Q:1/4={bpm}\n"
    issues = []
    for attempt in range(3):
        if attempt:
            abc = generate(prefix, attempt - 1)
        if not abc or not header(abc, "K") or "|" not in abc:
            issues.append("incomplete")
            continue
        m = header(abc, "M")
        if meter and (not m or m[0][2:].split("%")[0].strip() != meter):
            issues.append(m[0][:30] if m else "M:—")
            continue
        try:
            score, change = align_score(abc, bpm, meter, None)
        except ScoreConflict as err:
            issues.append("Q" if " Q " in str(err) else "M")
            continue
        if attempt:
            change = " · ".join(filter(None, [f"ABC retry {attempt}/2 ({', '.join(issues)})", change]))
        return score, change
    if not fallback:
        raise ScoreConflict("Flash Dial: ABC rhythm conflict after 2 retries. Change Seed or allow ABC fallback.")
    return "", "ABC OFF · 2 retries (" + ", ".join(issues) + ")"
