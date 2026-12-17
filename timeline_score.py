"""Section fitting for the plain, two-voice ABC subset emitted by Flash."""
import re

_NOTE = re.compile(r"(?:[=^_]{0,2}[A-Ga-g][,']*|[zx])([1-9]\d{0,3})?-?")
_CHORD = re.compile(r'"[^"|\r\n]*"')


def _notes(bar):
    return _CHORD.sub("", bar).replace(" ", "")


def _pitched(bar):
    return bool(re.search("[A-Ga-g]", _notes(bar)))


def _tie(pair):
    return any(_notes(bar).endswith("-") for bar in pair)


def _voices(body, units, count):
    voices = {"Vocal": [], "Ins": []}
    dest = None
    for line in body.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("V:"):
            dest = voices.get(line[2:].strip())
            if dest is None:
                raise ValueError("voice")
            continue
        if dest is None or not line.endswith("|"):
            raise ValueError("notation")
        for bar in line[:-1].split("|"):
            bar = bar.strip()
            if re.fullmatch(r"[ZX]\d{0,5}", bar):
                n = int(bar[1:] or 1)
                if not 0 < n <= count-len(dest):
                    raise ValueError("rest")
                dest.extend([bar[0]]*n)
                continue
            music = _notes(bar)
            tokens = list(_NOTE.finditer(music))
            if (not tokens or "".join(t[0] for t in tokens) != music
                    or sum(int(t[1] or 1) for t in tokens) != units):
                raise ValueError("notation")
            dest.append(bar)
    if any(len(v) != count for v in voices.values()):
        raise ValueError("voice")
    return list(zip(voices["Vocal"], voices["Ins"]))


def _read(score, actual, form):
    blocks = re.split(r"(?m)^%[ \t]*[^%\r\n]+\r?\n", score)
    meter = re.findall(r"(?m)^M:\s*(\d{1,2})/4\s*$", score)
    length = re.findall(r"(?m)^L:\s*1/(\d{1,3})\s*$", score)
    if (len(blocks) != len(actual)+1 or len(meter)!=1 or len(length)!=1
            or len(re.findall(r"(?m)^K:",score))!=1 or int(meter[0])*int(length[0])%4
            or form.get("meter") not in (None, "Auto", meter[0]+"/4")):
        raise ValueError("meter")
    units = int(meter[0])*int(length[0])//4
    if units<=0 or sum(n for _,n in actual)>10000:
        raise ValueError("size")
    sections = []
    for (label,count),body in zip(actual,blocks[1:]):
        pairs = _voices(body,units,count)
        sections.append((label,pairs))
    return blocks[0], sections


def _release(pair):
    # The pitches and durations stay the same. The next bar starts a new attack.
    return tuple(re.sub(r"-$", "", bar) for bar in pair)


def _fits(seq, target, protect):
    """Keep intact bars in order. No edit may split a tied phrase."""
    if len(seq) == target:
        return seq
    if _tie(seq[-1]):
        raise ValueError("tie")
    if len(seq) < target:
        if protect:
            raise ValueError("short")
        # Repeat whole phrases, then an intact suffix for the pickup to the next part.
        repeats, tail = divmod(target,len(seq))
        if tail and _tie(seq[-tail-1]):
            if _tie(seq[tail-1]):
                raise ValueError("tie")
            return seq[:tail]+seq*repeats
        return seq*repeats + (seq[-tail:] if tail else [])
    remove = len(seq)-target
    # Prefer rests and repeated figures before unique melodic material.
    activity = [0]
    # In preserve mode only omit pure rests or an exact repeated block.
    protected = [0]
    for pair in seq:
        activity.append(activity[-1]+int(_pitched(pair[0])))
        protected.append(protected[-1]+int(_active(pair) or any('"' in bar for bar in pair)))
    candidates = []
    for pos in range(target+1):
        end = pos+remove
        if (pos and _tie(seq[pos-1])) or _tie(seq[end-1]):
            continue
        lost = activity[end]-activity[pos]
        if protect and protected[end]!=protected[pos]:
            if lost or not ((pos>=remove and seq[pos-remove:pos]==seq[pos:end]) or
                            (end+remove<=len(seq) and seq[pos:end]==seq[end:end+remove])):
                continue
        duplicate = (pos>=remove and seq[pos-remove:pos]==seq[pos:end]) or (
            end+remove<=len(seq) and seq[pos:end]==seq[end:end+remove])
        cost = (lost, not duplicate, int(end==len(seq)), int(pos==0), abs(2*pos-target))
        candidates.append((cost,pos))
    if not candidates:
        raise ValueError("melody" if protect else "tie")
    pos = min(candidates)[1]
    return seq[:pos]+seq[pos+remove:]


def _retime(seq, target, units):
    """Map both voices to the same new grid, preserving note order and ties."""
    if not seq or not (len(seq) <= target*2 and target <= len(seq)*2):
        return None
    voices = []
    for voice in (0,1):
        bars = [""] * target
        remaining = sum(1 if p[voice] in ("Z","X") else
                        len(_NOTE.findall(_notes(p[voice]))) for p in seq)
        if remaining > target*units:
            return None
        old = pos = 0
        for pair in seq:
            text = pair[voice]
            if text in ("Z","X"):
                text = text.lower()+str(units)
            cursor = 0
            chord = ""
            while cursor < len(text):
                if text[cursor]==" ":
                    cursor+=1
                    continue
                quote = _CHORD.match(text,cursor)
                if quote:
                    chord+=quote[0]
                    cursor=quote.end()
                    continue
                note = _NOTE.match(text,cursor)
                if not note:
                    return None
                old+=int(note[1] or 1)
                end=(old*target+len(seq)//2)//len(seq)
                remaining-=1
                end=max(pos+1,min(end,target*units-remaining))
                key=re.sub(r"[0-9-]+$", "", note[0])
                while pos<end:
                    index=pos//units
                    dur=min(end-pos,units-pos%units)
                    pos+=dur
                    tie=key not in ("z","x") and (pos<end or note[0].endswith("-"))
                    bars[index]+=chord+key+(str(dur) if dur>1 else "")+("-" if tie else "")
                    chord=""
                cursor=note.end()
            if chord:
                return None
        if pos!=target*units:
            return None
        voices.append(bars)
    return list(zip(*voices))



def _active(pair):
    return _pitched(pair[0]) or _pitched(pair[1])


def _groups(items):
    result = []
    for vocal, value in items:
        if not result or result[-1][0]!=vocal:
            result.append((vocal,[]))
        result[-1][1].append(value)
    return result


def arrange(form, score, report, fixed=False):
    """Build the requested timeline from source bars. Never synthesize pitches."""
    expected, actual = report["expected"], report["actual"]
    if not actual:
        raise ValueError("notation")
    if sum(n for _,n in expected)>10000 or any(type(n) is not int or n<1 for _,n in expected):
        raise ValueError("size")
    header, sections = _read(score, actual, form)
    protect = fixed or form.get("barMode") == "preserve"
    sung = [bool(re.sub(r"\[[^\]]*\]", "", str(p.get("text",""))).strip())
            and not form.get("instrumental") for p in form["parts"]]
    # Group by sounding voice, not section names. Flash often labels two
    # consecutive vocal sections as a single verse, or writes a wrong comment.
    source = _groups((_pitched(pair[0]), pair) for _,bars in sections for pair in bars)
    wanted = _groups(zip(sung,range(len(expected))))
    # A short breath or pickup inside a vocal run is not an instrumental break.
    for i in range(len(source)-1,-1,-1):
        voice,bars = source[i]
        if voice or len(bars)>1 or any(_pitched(b[1]) for b in bars):
            continue
        if i and i+1<len(source):
            source[i-1][1].extend(bars+source[i+1][1])
            del source[i:i+2]
        elif i==0 and len(source)>1 and sung[0]:
            source[1][1][:0]=bars
            del source[0]
        elif i and sung[-1]:
            source[i-1][1].extend(bars)
            del source[i]
    # Instrumental answers inside a vocal phrase are not separate solos.
    # Merge the shortest internal answers until the requested number remains.
    if not protect:
        goal_breaks=sum(not v for v,_ in wanted[1:-1])
        while sum(not v for v,_ in source[1:-1])>goal_breaks:
            i=min((j for j in range(1,len(source)-1) if not source[j][0]),
                  key=lambda j:len(source[j][1]))
            source[i-1][1].extend(source[i][1]+source[i+1][1])
            del source[i:i+2]
    names_match = [x[0] for x in expected]==[x[0] for x in actual]
    originals=re.split(r"(?m)^%[ \t]*[^%\r\n]+\r?\n",score)[1:]
    changes, output = [], [header.rstrip()+"\n"]
    if not any(sung) and any(v for v,_ in source):
        raise ValueError("order")
    if names_match and all(any(_pitched(b[0]) for b in seq)==v for v,(_,seq) in zip(sung,sections)):
        source = [(v,seq) for v,(_,seq) in zip(sung,sections)]
        wanted = [(v,[i]) for i,v in enumerate(sung)]
    if protect and [v for v,_ in wanted]!=[v for v,_ in source]:
        raise ValueError("order")
    # A continuous sung passage can straddle a missing break. Split it
    # proportionally instead of recycling the first verse for the last chorus.
    vocal_targets = [sum(expected[i][1] for i in ids) for voice,ids in wanted if voice]
    if not protect and len(vocal_targets)==2 and sum(v for v,_ in source)==1:
        idx = next(i for i,(v,_) in enumerate(source) if v)
        bars = source[idx][1]
        target = len(bars)*vocal_targets[0]/sum(vocal_targets)
        choices = [j for j in range(1,len(bars)) if not _tie(bars[j-1])
                   and _pitched(bars[j-1][0]) and _pitched(bars[j][0])]
        if choices and len(bars)*2>=sum(vocal_targets) and (len(bars)>=sum(vocal_targets) or len(source)>2):
            split = min(choices,key=lambda j:abs(j-target))
            source[idx:idx+1] = [(True,bars[:split]),(True,bars[split:])]
    if not protect and len(vocal_targets)==2:
        positions=[i for i,(v,_) in enumerate(source) if v]
        if len(positions)==2:
            first,second=positions
            left,right=source[first][1],source[second][1]
            # Move the break only when the original allocation would require
            # extreme compression. Keep the order of all sung notes.
            if len(left)>2*vocal_targets[0] or len(right)>2*vocal_targets[1]:
                bars=left+right
                split=round(len(bars)*vocal_targets[0]/sum(vocal_targets))
                if 0<split<len(bars) and not _tie(bars[split-1]) and not _tie(left[-1]):
                    source[first]=(True,bars[:split])
                    source[second]=(True,bars[split:])
    cursor=0
    for v,indices in wanted:
        total=sum(expected[i][1] for i in indices)
        reuse=False
        if cursor<len(source) and source[cursor][0]==v:
            seq=source[cursor][1]
            cursor+=1
        else:
            # Missing sections may borrow a complete passage of the same voice.
            donors=[bars for voice,bars in source if voice==v and any(map(_active,bars))]
            if protect or not donors:
                raise ValueError("missing")
            seq=min(donors,key=lambda bars: abs(len(bars)-total))
            if not v:
                # A generated ending can contain several whole bars of silence.
                # Do not borrow those silent bars as a new instrumental phrase.
                last=max(j for j,b in enumerate(seq) if _active(b))
                seq=seq[:last+1]
            reuse=True
        reattack = False
        if _tie(seq[-1]):
            if protect:
                raise ValueError("tie")
            seq=seq[:-1]+[_release(seq[-1])]
            reattack=True
        scaled = None
        if v and not protect and not reuse and len(seq)!=total:
            beats=int(re.search(r"(?m)^M:\s*(\d+)/4",header)[1])
            denom=int(re.search(r"(?m)^L:\s*1/(\d+)",header)[1])
            scaled=_retime(seq,total,beats*denom//4)
        try:
            fitted=scaled or _fits(seq,total,protect)
        except ValueError as err:
            if protect or str(err)!="tie":
                raise
            # Retain intact phrases first. If a tie crosses every possible
            # cut point, release only the tie at the chosen splice.
            reattack=True
            if total<len(seq):
                head=total//2
                fitted=seq[:head]+seq[-(total-head):]
                if head:
                    fitted[head-1]=_release(fitted[head-1])
            else:
                fitted=(seq*(total//len(seq)+1))[:total]
                fitted[-1]=_release(fitted[-1])
        if any(map(_active,seq)) and not any(map(_active,fitted)):
            raise ValueError("empty")
        start=0
        for i in indices:
            name,n=expected[i]
            phrase=fitted[start:start+n]
            if v and not any(_pitched(pair[0]) for pair in phrase):
                raise ValueError("empty")
            if name=="interlude" and not v and not any(_pitched(pair[1]) for pair in phrase):
                raise ValueError("empty")
            output.append("% "+name+"\n")
            if names_match and phrase==sections[i][1]:
                output.append(originals[i].rstrip()+"\n")
                start+=n
                continue
            for offset in range(0,n,4):
                for j,part in enumerate(("Vocal","Ins")):
                    output.append("V: "+part+"\n"+"|".join(pair[j] for pair in phrase[offset:offset+4])+"|\n")
            start+=n
        changes.append(dict(section=indices[0]+1,last=indices[-1]+1,before=len(seq),after=total,
                            reuse=reuse,reattack=reattack,retimed=bool(scaled),melodyCuts=0 if scaled else max(0,sum(_pitched(b[0]) for b in seq)-sum(_pitched(b[0]) for b in fitted))))
    if sum(map(len,output)) > max(65536, len(score)*4):
        raise ValueError("size")
    if cursor<len(source):
        raise ValueError("order")
    return "".join(output),changes



def preserve_parts(form,score,report):
    """Shorten silences or identical instrumental repeats at unambiguous labels."""
    expected,actual=report["expected"],report["actual"]
    header,sections=_read(score,actual,form)
    blocks=re.split(r"(?m)(^%[ \t]*[^%\r\n]+\r?\n)",score)
    changes=[]
    for index,(name,bars) in enumerate(sections):
        if index and _tie(sections[index-1][1][-1]):
            continue
        matches=[i for i,(k,n) in enumerate(expected) if k==name]
        occurrences=[j for j,(k,n) in enumerate(actual) if k==name]
        if len(matches)!=len(occurrences):
            continue
        i=matches[occurrences.index(index)]
        n=expected[i][1]
        if n>=len(bars):
            continue
        try:
            kept=_fits(bars,n,True)
        except ValueError:
            continue
        if not any(map(_active,kept)) and any(map(_active,bars)):
            continue
        blocks[index*2+2]="".join("V: "+voice+"\n"+"|".join(b[j] for b in kept)+"|\n"
                                    for j,voice in enumerate(("Vocal","Ins")))
        changes.append(dict(section=i+1,last=i+1,before=len(bars),after=n))
    return "".join(blocks),changes
