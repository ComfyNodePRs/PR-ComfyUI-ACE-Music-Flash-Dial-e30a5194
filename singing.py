"""Resolve performance cues on a copy. The source Lyrics widget is never edited."""
import re
import yaml

CAST = {
    "1":"Female", "2":"Male", "4":"Female Group", "5":"Male Group",
    "6":"Mixed Group", "7":"Children's Choir", "8":"Boys' Choir",
    "9":"Girls' Choir", "10":"Mixed Choir", "11":"Parent and Child",
    "12":"Educational Singers", "13":"Classical Vocals", "14":"Narration and Singing",
}
SECTION = re.compile(r"\[(?P<name>verse|pre[- ]?chorus|(?:final )?chorus|refrain|hook|bridge|rap(?: verse)?|spoken|サビ|[AB]メロ)(?:[ \t]*\d*)\]", re.I)
STRUCTURE = re.compile(r"\[(?:intro|verse|pre[- ]?chorus|(?:final )?chorus|refrain|hook|bridge|rap|spoken|outro|instrumental|drop|break|interlude|build[- ]?up|(?:guitar )?solo|サビ|[AB]メロ)\b",re.I)
PART = re.compile(r"\[(?:male|female|both|duet|choir|children's choir|man|woman|boy|girl|男性|女性|二人)(?:\s[^\]]*)?\]",re.I)
WORDS = re.compile(r"\[[^\]\r\n]*\]")

def enabled(c):
    return (not c.get("locked") and not c.get("inst") and not c.get("replay")
            and c.get("delivery","song")=="song" and isinstance(c.get("singer"),dict))

def link_plan(c, lyrics):
    return (enabled(c) and not c.get("planFixed") and c["singer"].get("linkPlan") is True
            and bool(WORDS.sub("",lyrics).strip()))

def replace_caption(plan, caption):
    data=yaml.safe_load(plan)
    if not isinstance(data, dict):
        raise ValueError("Flash Dial: cannot apply the vocal caption to a malformed Plan.")
    data["caption"]=caption
    return yaml.safe_dump(data,allow_unicode=True,sort_keys=False).strip()

def arrange(c, text):
    if not enabled(c) or not text or c["singer"].get("linkTags") is not True:
        return text
    d=c["singer"]
    role=str(d.get("role",""))
    if (role!="3" and role not in CAST) or not WORDS.sub("",text).strip():
        return text
    order=str(d.get("order") or "")
    chorus={"1":"Both","2":"Male","3":"Female","4":"Both in Harmony"}.get(str(d.get("refrain") or ""))
    singers=("Female","Male") if order=="2" else ("Male","Female")
    if role=="3" and not order and not chorus:
        return text
    newline="\r\n" if "\r\n" in text else "\n"
    if not STRUCTURE.search(text) and not PART.search(text):
        lines=text.splitlines(keepends=True)
        starts=[i for i,line in enumerate(lines) if WORDS.sub("",line).strip() and (not i or not lines[i-1].strip())]
        if not starts:
            starts=[next(i for i,line in enumerate(lines) if WORDS.sub("",line).strip())]
        if len(starts)==1 and role=="3" and order in ("1","2","3"):
            voiced=[i for i,line in enumerate(lines) if WORDS.sub("",line).strip()]
            if len(voiced)>=2:starts.append(voiced[(len(voiced)+1)//2])
        for n,i in enumerate(starts,1):
            lines[i]=f"[Verse {n}]"+newline+lines[i]
        text="".join(lines)
    result=[]
    section=verse=line_number=0
    lines_mode=False
    lines=text.splitlines(keepends=True)
    for index,line in enumerate(lines):
        if STRUCTURE.search(line) or PART.search(line):
            lines_mode=False
        if PART.search(line) or (SECTION.search(line) and index+1<len(lines) and PART.match(lines[index+1].lstrip())):
            result.append(line)
            continue
        def cue(m):
            nonlocal section,verse,lines_mode
            name=m["name"].lower()
            hook=name in ("chorus","final chorus","hook","refrain","サビ")
            lead=CAST.get(role)
            if role=="3":
                if hook and chorus:
                    lead=chorus
                elif order=="4":
                    lines_mode=True
                    return m[0]
                elif order=="3":
                    lead=singers[section%2]
                    section+=1
                elif order in ("1","2") and not hook:
                    if name in ("verse","aメロ","rap","rap verse"):
                        verse+=1
                    number=re.search(r"\d+",m[0])
                    if number and name in ("verse","rap verse"):
                        verse=int(number[0])
                    lead=singers[max(0,verse-1)%2]
                elif order=="5":
                    lead="Male Lead and Female Harmony"
                elif order=="6" or hook and order in ("1","2"):
                    lead="Both"
            if role=="14":
                if name=="spoken":return m[0]
                lead="Singing" if hook else "Narration"
            return m[0][:-1]+" - "+lead+"]" if lead else m[0]
        tagged=SECTION.sub(cue,line)
        if lines_mode and WORDS.sub("",line).strip():
            part=f"[{singers[line_number%2]}]"
            if SECTION.search(line):
                tagged=SECTION.sub(lambda m:m[0]+newline+part,tagged,count=1)
            else:
                tagged=part+newline+tagged
            line_number+=1
        result.append(tagged)
    return "".join(result)
