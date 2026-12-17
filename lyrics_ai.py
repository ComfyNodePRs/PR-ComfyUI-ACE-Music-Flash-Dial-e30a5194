"""Build constrained lyric requests and merge responses without rewriting supplied lines."""
import json
from pathlib import Path
LANGUAGES = json.loads(Path(__file__).with_name("languages.json").read_text("utf-8"))
import re

WRITE = ("日本語の歌詞を作ってください。最優先は題材にある具体的な名詞と動詞です。"
         "題材の一文をそのまま一人称の歌い言葉に直すところから始めます。"
         "いつ、どこで、何をしたのかが歌詞だけでわかるように。サビはその出来事を、もう一歩先へ。"
         "身近なものやしぐさで表現してください。各行は異なる短い歌詞。JSONで出力。")
TAG = re.compile(r"\[[^]\r\n]+\]")
SECTION = re.compile(r"\[\s*(?:intro|verse|pre[- ]?chorus|(?:final )?chorus|bridge|outro|drop|build[- ]?up|spoken|rap|refrain|hook|interlude|instrumental|(?:guitar )?solo|dub break|break|breakdown|間奏|サビ|[AB]メロ)\b", re.I)


def request(system, prompt, fields, seed, tagging=False):
    return dict(messages=[dict(role="system", content=system), dict(role="user", content=prompt)],
                temperature=.15 if tagging else .7, top_p=.9 if tagging else .8,
                top_k=30 if tagging else 20, min_p=0., repeat_penalty=1.,
                presence_penalty=0. if tagging else 1.5, seed=seed, max_tokens=2048,
                chat_template_kwargs={"enable_thinking": False},
                json_schema=dict(type="object", properties=fields, required=list(fields), additionalProperties=False))


def instrumental(style):
    if re.search(r"future.bass|dubstep|denpa|edm|drum.and.bass|trance|electro.house", style, re.I):
        return "Drop"
    if re.search(r"guitar|grunge|fuzz|alternative.rock|hard.rock|blues.rock", style, re.I):
        return "Guitar Solo"
    return ""


def linked_section(data):
    caption = data.get("caption","").strip()
    caption = re.sub(r"\bone[- ]drop\b", "", caption, flags=re.I)
    if not caption:
        return instrumental(data["style"])
    # An edited caption supersedes genre defaults, including a removed drop.
    for tag, pattern in [("Guitar Solo",r"guitar solo|solo guitar"),("Drop",r"drop")]:
        if re.search(r"\b(?:"+pattern+r")\b",caption,re.I) and not re.search(
                r"\b(?:no|without|omit|avoid|remove)\s+(?:a |the )?(?:"+pattern+r")\b",caption,re.I):
            return tag
    return ""


def context(data):
    caption = data.get("caption","").strip()
    if not caption:
        return ""
    tempo = f"{data['bpm']} BPM" if data.get("bpm") else ""
    return (f"\nArrangement only ({tempo} {data.get('meter','')}): {caption}\n"
            "Follow its mood, phrasing and pacing. Never copy production instructions into lyrics. "
            "Keep the song idea and existing words.")

def ending(data):
    # Reserve a wordless ending only when both timing and exclusivity are explicit.
    last = re.split(r"[.!?]\s+",data.get("caption","").strip())[-1].lower()
    if not re.search(r"\b(ends?|ending|outro|close[sd]?|closing|final bars|last bars|finally|concludes?|finishes|remains|fades? out)\b",last):
        return ""
    if not re.search(r"\b(only|alone|unaccompanied|solo|solitary)\b",last):
        return ""
    for sound in ("music box","nylon guitar","acoustic guitar","electric piano","piano","shamisen","guitar"):
        if sound in last and not re.search(r"\b(?:voice|vocal|vocalist|singer)s?\b",last):
            return "Outro - "+sound.title()
    return ""


def write(data, seed):
    sec, style, idea = data["seconds"], data["style"], data["text"]
    voice = data["voice"]
    if voice == "Auto" and data.get("caption"):
        language = re.search(r"\b("+"|".join(map(re.escape, LANGUAGES))+r") (?:[a-z]+ ){0,2}(?:vocals?|singing|speech)\b",data["caption"],re.I)
        if language:
            voice = language[1].title()
    japanese = voice == "Japanese" or (voice == "Auto" and re.search("[ぁ-ヿ]", idea))
    phrase, pos = data.get("phrase", ""), data.get("position", "auto")
    solo = linked_section(data)
    if sec <= 35:
        plan = [("Verse", 2 if sec < 25 else 4), ("Chorus", 2)]
    elif sec < 85:
        plan = [("Verse", 4), ("Chorus", 2 if solo == "Guitar Solo" else 4)]
        if solo == "Drop":
            plan.insert(1, ("Pre-Chorus", 2))
    else:
        plan = [("Verse", 4), ("Chorus", 4), ("Verse", 4)]
        if sec >= 145:
            plan += [("Chorus", 4), ("Bridge", 4)]
        if sec >= 215:
            plan += [("Verse", 4), ("Chorus", 4)]
        plan += [("Chorus", 4), ("Outro", 2)]
        if solo == "Drop" and sec < 145:
            plan.insert(1, ("Pre-Chorus", 2))
    if solo and sec >= 25:
        at = next(i for i, (tag, _) in enumerate(plan) if tag == "Chorus") + 1
        plan.insert(at if solo == "Drop" else len(plan), (solo, 0))
    if re.search("character.talk|セリフ|spoken|rapid speech", data.get("caption") or style, re.I):
        plan.insert(0, ("Spoken", 1))
    outro = ending(data)
    if outro and sec >= 45 and solo != "Guitar Solo":
        plan = [(tag,n) for tag,n in plan if tag != "Outro"] + [(outro,0)]
    if pos == "auto":
        pos = "last" if re.search("オチ|最後に|結び|punchline|last line", idea, re.I) else "chorus"
    target = {"first": 0, "last": max(i for i, (_, n) in enumerate(plan) if n),
              "verse": next(i for i, (a, _) in enumerate(plan) if a == "Verse"),
              "chorus": next(i for i, (a, _) in enumerate(plan) if a == "Chorus")}[pos]
    fields, sections = {}, []
    for i, (tag, size) in enumerate(plan):
        name = "Chorus" if tag == "Chorus" and not (phrase and pos == "last" and i == target) else f"{i+1}{tag}"
        reserved = bool(phrase) and (i == target or (pos == "chorus" and tag == "Chorus"))
        n = size - int(reserved)
        sections.append((tag, name, n, reserved))
        if n and name not in fields:
            fields[name] = dict(type="array", items=dict(type="string", minLength=2), minItems=n, maxItems=n)
    counts = {key: f["minItems"] for key, f in fields.items()}
    if japanese:
        system = WRITE
        feel = {"Drop": "弾む擬音と短いフック", "Guitar Solo": "歌の後にギターソロ"}.get(solo, "自然な口語で一行一息")
        prompt = f"{style}、{sec:g}秒。{feel}。\n題材：{idea}\n{counts} 各節の行数。"
        if phrase:
            prompt += f"\n{plan[target][0]}に別途挿入する一行「{phrase}」は出力せず、その内容と矛盾しない歌詞を書く。"
            if pos == "last":
                prompt += "結末はまだ明かさない。"
    else:
        language = "the language of the idea" if voice == "Auto" else voice
        system = f"Write original lyrics in {language}. Keep the concrete objects, actions and negations. Short distinct singable lines. Only JSON arrays of lines, no tags."
        prompt = f"{style}, {sec:g}s. Idea: {idea}\nLine counts: {counts}"
        if phrase:
            prompt += f"\nDo not repeat or contradict the reserved {pos} line: {phrase}"

    if data.get("caption"):
        prompt = context(data).strip()+"\n"+prompt
        if japanese:
            system += "曲調はリズムと雰囲気だけに使う。題材にある願いや否定の意味を逆転させない。"
            negated = re.findall(r"[^、。！？\n]{1,32}(?:たくない|くない|ないで|ないよ|ない|ません)",idea)
            if negated:
                prompt += "\n次の気持ちは否定形のまま保つ："+"、".join(negated)

    def merge(result):
        blocks = []
        for tag, name, n, reserved in sections:
            lines = list(result[name]) if n else []
            if len(lines) != n or any(not isinstance(x, str) or not x.strip() or len(x.splitlines()) != 1
                                      or '\n' in x or '\r' in x or TAG.search(x) for x in lines):
                raise ValueError("format")
            if phrase:
                lines = [x for x in lines if x.strip() != phrase.strip()]
                if reserved:
                    lines.insert(len(lines) if pos == "last" else 0, phrase)
            blocks.append("\n".join([f"[{tag}]", *lines]))
        return "\n\n".join(blocks)
    return request(system, prompt, fields, seed), merge


def arrange(data, seed):
    text, sec = data["text"], data["seconds"]
    raw = text.splitlines(keepends=True)
    newline = next(iter(re.findall(r"\r\n|\n|\r", text)), "\n")
    starts, lyrics, locked = [], [], set()
    boundary, marked = True, False
    for i, line in enumerate(raw):
        if not line.strip():
            boundary = True
            continue
        if SECTION.search(line):
            marked = boundary = True
        if not TAG.sub("", line).strip():
            continue
        if boundary:
            starts.append(len(lyrics))
            if marked:
                locked.add(len(lyrics))
        lyrics.append(i)
        boundary = marked = False
    if not lyrics:
        raise ValueError("empty")
    grouped = len(starts) > 1
    if not grouped and locked and len(lyrics) <= 4:
        return None, lambda result: text
    if not grouped:
        starts = list(range(len(lyrics)))
    parts = [tuple(TAG.sub("", raw[i]).strip() for i in lyrics[a:b])
             for a,b in zip(starts, starts[1:]+[len(lyrics)])]
    style = data["style"].lower()
    nursery = re.search(r"nursery|shoka|warabe|lullaby|clapping game|early japanese children", style)
    jingle = "jingle" in style
    rap = re.search(r"\brap\b|hip[ -]?hop|boom bap|drill|^trap$", style)
    fields, lines = {}, []
    for j, (a, part) in enumerate(zip(starts, parts)):
        key = str(a+1)
        lines.append(f"{key}{' (tagged)' if a in locked else ''}: " + " / ".join(part))
        if a in locked:
            continue
        options = ["Verse","Chorus","Bridge","Pre-Chorus","Outro"]
        if not a:
            options = ["Verse","Chorus"]
        elif not grouped:
            options += ["-"]
        elif parts.count(part) > 1:
            options = ["Chorus"]
        elif j == len(parts)-1:
            options = ["Chorus","Outro"]
        elif len(part)==1 and re.search("[a-zA-Z]{4}",part[0]) and any(re.search("[ぁ-ヿ]",x) for x in lines):
            options = ["Bridge","Verse"]
        if nursery:
            options = ["Verse"] + (["Refrain"] if parts.count(part)>1 else []) + (["-"] if "-" in options else [])
        elif jingle or rap:
            options = list(dict.fromkeys("Hook" if x=="Chorus" else "Rap" if rap and x=="Verse" else x for x in options))
        fields[key] = dict(type="string", enum=options)
    if not fields:
        return None, lambda result: text
    system = "歌詞の節を分類。番号をキーにJSONで答える。Verseは物語、Chorusは繰り返す決めぜりふ、Bridgeは終盤の変化。連続したChorusは避ける。"
    system += "番号ごとに一節。" if grouped else "節の開始行だけタグ、続きの行は必ず - 。通常4行で一節。"
    if nursery:
        system += "童謡・唱歌は同じ旋律を繰り返す節をVerse、反復句をRefrainにする。"
    elif rap or jingle:
        system += "反復する短い決めぜりふにはHookを使う。"
    prompt = f"{data['style']}、{sec:g}秒。既存タグを保持。\n"+"\n".join(lines)

    def merge(result):
        inserts = {}
        prev, last = None, -1
        for key, field in fields.items():
            tag = result[key]
            if tag not in field["enum"]:
                raise ValueError("format")
            idx = int(key)-1
            if tag == "-" or (not grouped and tag == prev and idx - last < 4):
                continue
            prev, last = tag, idx
            inserts[lyrics[idx]] = f"[{tag}]"+newline
        solo = linked_section(data)
        if not solo and "reggae" in style:
            solo = "Dub Break"
        if not solo and re.search("kayokyoku|mood kayo|enka|showa idol",style):
            solo = "Interlude"
        bpm = data.get("bpm") or 100
        beats = 3 if data.get("meter")=="3/4" else 4
        space = 4 * beats * 60 / max(1,bpm)
        if solo and not locked and sec >= 50 and len(lyrics) * 4 + max(12,space) <= sec:
            chorus = next((i for i in inserts if inserts[i].startswith("[Chorus]")), None)
            if chorus is not None:
                after = next((i for i in inserts if i > chorus), len(raw))
                if solo == "Guitar Solo":
                    after = next((i for i in inserts if inserts[i].startswith("[Outro]")), len(raw))
                inserts[after] = f"[{solo}]"+newline+inserts.get(after,"")
        result = "".join(inserts.get(i,"")+line for i,line in enumerate(raw))
        if len(raw) in inserts:
            result += ("" if result.endswith(("\r","\n")) else newline)+inserts[len(raw)].rstrip()
        return result
    return request(system, prompt+context(data), fields, seed, True), merge
