"""Compare Flash ABC section comments and voice bars with the saved arrangement."""
import re
from .timeline_score import arrange, preserve_parts
from .rhythm import align_score, ScoreConflict

ALIASES = {"final chorus":"chorus", "pre chorus":"prechorus", "build up":"buildup",
           "instrumental":"interlude", "break":"interlude", "solo":"interlude",
           "guitar solo":"interlude", "sax solo":"interlude", "piano solo":"interlude"}


def kind(label):
    name = re.sub(r"[-_ ]+", " ", label.lower()).strip()
    name = re.sub(r"\s*\d+(?: bars?)?$", "", name).strip()
    return ALIASES.get(name, name)


def sections(score):
    """Return None for ambiguous voice lengths, repeats and unsupported notation."""
    blocks = re.split(r"(?m)^%[ \t]*([^%\r\n]+)\r?$", score)
    if len(blocks) < 3 or "|" in blocks[0]:
        return None
    result = []
    for label, body in zip(blocks[1::2], blocks[2::2]):
        totals = {}
        voice = None
        for line in body.splitlines():
            line = line.split("%", 1)[0].strip()
            if not line:
                continue
            if line.startswith("V:"):
                voice = line[2:].strip().split(" ")[0]
                continue
            if re.match(r"^[A-Za-z]:", line):
                continue
            line = re.sub(r'"[^"]*"', "", line)
            if not voice or re.search(r"\|:|:\||\[V:|\[\d", line) or not line.endswith(("|", "|]")):
                return None
            for bar in line.split("|"):
                bar = bar.strip()
                if bar in ("", "]", "["):
                    continue
                rest = re.fullmatch(r"[ZX](\d+)", bar)
                if rest and len(rest[1]) > 5:
                    return None
                totals[voice] = totals.get(voice, 0) + (int(rest[1]) if rest else 1)
        if len(set(totals.values())) != 1 or not min(totals.values()):
            return None
        result.append((kind(label), next(iter(totals.values()))))
    return result


def assess(form, abc):
    expected = [(kind(p["kind"]), p["bars"]) for p in form["parts"]]
    actual = sections(abc)
    report = dict(expected=expected, actual=actual)
    if not actual:
        return report
    # Compare what is left for each singing section, in order. A missing verse
    # or chorus takes precedence over closer timing of instrumental parts.
    wanted = [(i,k,n) for i,(k,n) in enumerate(expected) if str(form["parts"][i].get("text","")).strip()]
    missing = late = deficit = cursor = 0
    for i,k,n in wanted:
        j = next((j for j in range(cursor,len(actual)) if actual[j][0]==k),None)
        if j is None:
            missing += 1
            continue
        start = sum(x[1] for x in actual[:j])
        late += abs(start - sum(x[1] for x in expected[:i]))
        deficit += max(0, n-actual[j][1])
        cursor = j+1
    # Insertion/deletion costs the section length, including omitted outros.
    row = [0]
    for _,n in actual:
        row.append(row[-1]+n)
    for k,n in expected:
        new = [row[0]+n]
        for j,(t,m) in enumerate(actual):
            new.append(min(row[j+1]+n, new[-1]+m, row[j]+(abs(n-m) if k==t else n+m)))
        row = new
    report.update(rank=[missing, deficit, late, row[-1]], exact=expected==actual)
    return report


def prefix(abc, form):
    # Retain the validated key, tempo, voice declarations and meter.
    match = re.search(r"(?m)^K:[^\r\n]+",abc)
    if not match:
        return ""
    header = abc[:match.end()]+"\n"
    parts = form["parts"]
    first = parts[0]
    label = kind(first["kind"])
    if not re.fullmatch(r"[a-z ]+", label):
        return ""
    header += "% "+label+"\n"
    if re.search(r"(?m)^V:\s*Vocal\b",header) and re.search(r"(?m)^V:\s*Ins\b",header):
        header += "V: Vocal\n"
        if label=="intro" and not first.get("text") and first["bars"]<=4:
            header += ("Z" if first["bars"]==1 else "Z"+str(first["bars"]))+"|\nV: Ins\n"
    return header



def _tail(body, count, keep, units):
    """Only rewrite plain Flash bars with complete durations and two voices."""
    voices = {"Vocal": [], "Ins": []}
    seq = None
    for line in body.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("V:"):
            seq = voices.get(line[2:].strip())
            if seq is None:
                return None
            continue
        if seq is None or not line.endswith("|"):
            return None
        for bar in line[:-1].split("|"):
            if re.fullmatch(r"[ZX]\d{0,5}", bar):
                n = int(bar[1:] or 1)
                if not 1 <= n <= count-len(seq):
                    return None
                seq.extend([bar[0]]*n)
                continue
            notes = re.sub(r'"[^"|]*"', "", bar).replace(" ", "")
            token = r"(?:[=^_]{0,2}[A-Ga-g][,']*|[zx])([1-9]\d{0,3})?-?"
            if not re.fullmatch("(?:"+token+")+", notes):
                return None
            if sum(int(x or 1) for x in re.findall(token, notes)) != units:
                return None
            seq.append(bar)
    if any(len(v) != count for v in voices.values()):
        return None
    for bar in voices["Vocal"][:-keep]:
        if re.search("[A-Ga-g]", re.sub(r'"[^"]*"', "", bar)):
            return None
    tie = any(v[-keep-1].rstrip().endswith("-") for v in voices.values())
    return "".join("V: "+name+"\n"+"|".join(v[-keep:])+"|\n" for name,v in voices.items()), tie


def adjust(form, abc, fixed=False):
    report = assess(form, abc)
    actual, expected = report["actual"], report["expected"]
    mode = form.get("barMode", "auto")
    if mode in ("timeline","preserve"):
        report["fitMode"] = mode
        if fixed and not form.get("trimFixed"):
            report["fitSkip"] = "locked"
            return abc,report
        if report.get("exact"):
            return abc,report
        try:
            edited, changes = arrange(form,abc,report,fixed)
            check = assess(form,edited)
            if not check.get("exact"):
                raise ValueError("verification")
        except ValueError as err:
            if (mode=="preserve" or fixed) and actual and str(err) in ("order","melody","short","tie","empty"):
                partial, changes = preserve_parts(form,abc,report)
                if changes:
                    check=assess(form,partial)
                    if check.get("rank") and check["rank"] < report["rank"]:
                        check.update(fitMode=mode, originalABC=abc, corrections=changes,sourceBars=actual)
                        return partial,check
            report["fitSkip"] = str(err)
            return abc,report
        check.update(fitMode=mode,originalABC=abc,corrections=changes,sourceBars=actual)
        return edited,check
    if not actual or mode not in ("auto", "strict") or (fixed and form.get("trimFixed") is not True):
        return abc, report
    changes, skipped = [], []
    blocks = re.split(r"(?m)(^%[ \t]*[^%\r\n]+\r?\n)", abc)
    meters = re.findall(r"(?m)^M:[ \t]*(\d{1,3})/(\d{1,3})\s*$", abc)
    lengths = re.findall(r"(?m)^L:[ \t]*1/(\d{1,3})\s*$", abc)
    units = 0
    if len(meters)==len(lengths)==1 and len(re.findall(r"(?m)^[MLK]:",abc))==3:
        num, den = map(int, meters[0])
        if den and num*int(lengths[0]) % den == 0:
            units = num*int(lengths[0])//den
    for i,(name, target) in enumerate(expected):
        if name != "interlude" or i >= len(actual) or actual[i] == (name,target):
            continue
        count = actual[i][1]
        if (not units or len(blocks)!=2*len(actual)+1 or not 0 < target < count <= 10000
                or form["parts"][i].get("text","").strip()
                or [k for k,_ in expected[:i+2]] != [k for k,_ in actual[:i+2]]
                or any(k=="interlude" for k,_ in expected[max(0,i-1):i]+expected[i+1:i+2])):
            skipped.append(i+1)
            continue
        pos = 2*i+2
        previous = re.split(r"(?m)^V:",blocks[pos-2])[1:]
        last = {}
        for chunk in previous:
            voice, _, notes = chunk.strip().partition("\n")
            last[voice.strip()] = notes.strip()
        if i and (set(last)!={"Vocal","Ins"} or any(re.search(r"-\s*\|\s*$",x) for x in last.values())):
            skipped.append(i+1)
            continue
        tail = _tail(blocks[pos], count, target, units)
        if not tail:
            skipped.append(i+1)
            continue
        blocks[pos], tie = tail
        changes.append(dict(section=i+1, before=count, after=target, reattack=tie))
    if changes:
        edited = "".join(blocks)
        check = assess(form, edited)
        intended = list(actual)
        for change in changes:
            intended[change["section"]-1] = ("interlude", change["after"])
        if check["actual"] == intended:
            check.update(originalABC=abc, corrections=changes)
            abc,report = edited,check
        else:
            skipped.extend(x["section"] for x in changes)
    if skipped:
        report["skippedBars"] = skipped
    return abc, report


def improve(abc, form, generate, bpm, meter):
    abc, report = adjust(form, abc)
    report.update(attempts=0, selected=0, initial=sections(report.get("originalABC",abc)))
    if form.get("barMode") == "preserve":
        return abc,report
    if form.get("barMode") == "strict":
        policy = "strict"
    else:
        policy = form.get("policy","balanced")
    if not report["actual"] or policy not in ("balanced","strict"):
        return abc,report
    header = prefix(abc,form)
    if not header:
        return abc,report
    for attempt in range(1, 3 if policy=="strict" else 2):
        rank = report["rank"]
        if report.get("corrections") and not report.get("skippedBars") and rank[:2] == [0,0]:
            break
        if report["exact"] or (form.get("barMode")!="timeline" and policy=="balanced" and rank[:3]==[0,0,0] and rank[3]<=1):
            break
        report["attempts"] = attempt
        candidate = generate(header,attempt+1)
        if not candidate or not candidate.endswith(("|","|]","\n")):
            continue
        try:
            candidate,_ = align_score(candidate,bpm,meter,lambda _: "")
        except ScoreConflict:
            continue
        candidate, check = adjust(form,candidate)
        if check.get("rank") and check["rank"] < rank:
            abc = candidate
            report = dict(check, selected=attempt, attempts=attempt, initial=report["initial"])
    return abc,report
