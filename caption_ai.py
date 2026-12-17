"""Local caption editing. Only the user commits a candidate."""
import re

SYSTEM = """Write one English music caption. Copy the opening, then three short sentences (35-65 words total). Describe the final sounds in present tense and musical order. Follow the request over conflicting palette details. Include required cues and retain compatible instruments. Separate voice and band dynamics. No editing notes, negations, artist names, titles, lyrics or tempo numbers.
Use only the instruments mentioned in the palette or request when editing. Preserve the supplied opening followed by a clear description of the groove, changes and ending. Never describe an edit."""

SOUNDS = {
    "ドロップ":"drop", "ブラス":"brass", "フルート":"flute", "オルガン":"organ",
    "ドラム":"drums?", "叫び声":r"shout\w*|scream\w*", "レコードノイズ":"vinyl|crackle",
    "ギター":"guitars?", "ベース":"bass", "フィドル":"fiddle", "ピアノ":"piano",
    "トランペット":"trumpets?", "シンセ":"synths?|synthesizers?",
}
VOCAB = {
    "音量はずっと一定": "steady volume",
    "長いギターソロ": "extended guitar solo",
    "テナーサックス": "tenor saxophone",
    "拍がわからない": "free rhythm",
    "高く澄んだ女声": "high clear female voice",
    "ビブラフォン": "vibraphone",
    "テープエコー": "tape echo",
    "津軽三味線": "Tsugaru shamisen",
    "メロディカ": "melodica",
    "オルゴール": "music box",
    "澄んだ女声": "clear female voice",
    "ピアノ一音": "a single piano note",
    "ナイロン弦": "nylon guitar",
    "合いの手": "group responses",
    "ユニゾン": "in unison",
    "一瞬無音": "a brief silence",
    "かわいい": "cute",
    "低い男声": "deep male voice",
    "低い女声": "low female voice",
    "高い女声": "high female voice",
    "澄んだ音": "clean mix",
    "フルート": "flute",
    "フィドル": "fiddle",
    "低い女性": "low female voice",
    "サックス": "saxophone",
    "三味線": "shamisen",
    "こぶし": "ornamental turns",
    "裏打ち": "offbeat guitar",
    "エレピ": "electric piano",
    "無伴奏": "unaccompanied",
    "低い声": "low register",
    "ささや": "whispered vocals",
    "ラップ": "rap",
    "頭に戻": "seamless loop",
    "シンセ": "synth",
    "寂し": "wistful",
    "轟音": "roaring band",
    "ぼそ": "subdued voice",
    "間奏": "interlude",
    "早口": "rapid speech",
    "左右": "wide stereo",
    "独奏": "solo",
    "二番": "second verse",
    "二人": "both voices",
    "雨": "rain",
    "霧": "mist"
}


def cue(text, pattern):
    return re.search(r"\b(?:"+pattern+r")\b", text, re.I)


def prepare(data):
    text, palette = data["text"].strip(), data.get("base","").strip()
    omit = []
    for jp,sound in SOUNDS.items():
        # Only unqualified removals. Keep local changes like 最後だけ and negated edits.
        start = r"(?:^|(?<=[、。！\n, ]))"+jp
        removal = start+r"(?:を|は|が|も)?(?:全部)?(?:なし|やめて|抜いて|外して|外し(?=、|。|$)|の代わりに)"
        changed = re.sub(removal,"",text)
        changed = re.sub(start+r"を([^。、]{1,18})に(?:交代|置き換え)",r"\1",changed)
        if changed == text or jp in changed:
            continue
        text = changed
        omit.append(sound)
        palette = ". ".join(x.strip() for x in re.split(r"\.|, | and | with | answered by | over ",palette)
                            if x.strip() and not cue(x,sound))
    mode = data.get("delivery","song")
    lang = data["voice"]
    if lang=="Auto":
        lang = next((en for jp,en in [("日本語","Japanese"),("英語","English"),("ポルトガル語","Portuguese"),
                    ("韓国語","Korean"),("中国語","Chinese"),("スペイン語","Spanish")] if jp in text),"")
    female = re.search(r"女声|女性|女の子|\bfemale\b",text,re.I)
    male = re.search(r"男声|男性|男の子|\bmale\b",text,re.I)
    gender = "duet" if (female and male) or "男女" in text else "female" if female else "male" if male else ""
    style = data["style"].strip()
    if mode=="bed":
        voice = ["instrumental"]
    else:
        voice = list(filter(None,[lang,gender,"speech" if mode=="speech" else "vocals"]))
        palette = re.sub(r"\binstrumental\b\.?","",palette,flags=re.I)
    if mode=="bed":
        omit.append(r"vocals?|singer|singing|vocalist")
    opening = " ".join(filter(None,[style,"with" if style and mode!="bed" else "",*voice]))+"."
    required,rest = [],text
    for jp,en in VOCAB.items():
        if jp in rest:
            required.append(en)
            rest = rest.replace(jp,"")
    if mode=="bed":
        required = [v for v in required if not re.search("voice|vocal|speech",v)]
    if "最後のサビだけ" in text:
        required.append("only in the final chorus")
    elif "サビ" in text and not re.search("サビ(?:なし|は不要)",text):
        required.append("chorus")
    for jp,en in [("ギター","guitar"),("ピアノ","piano"),("ベース","bass"),("オルゴール","music box"),
                  ("エレピ","electric piano"),("チェロ","cello"),("三味線","shamisen")]:
        if re.search("(?:最初|冒頭)[はに]"+jp+"(?:だけ|独奏)",text):
            required.append("opening: "+en+" alone")
        if re.search("最後[はに]"+jp+"だけ",text):
            required.append("ending: "+en+" alone")
    prompt = (f"Opening: {opening}\nPalette: {palette}\nRequest: {text.strip('、。')}\n"
              f"Required cues: {', '.join(required)}\nCaption:")
    return prompt, ([style] if style else []) + voice + required, omit


def issues(s, terms, omit):
    missing = []
    normalized = re.sub(r"\b(?:vocalists?|singers?|singing|vocal)\b","vocals",s,flags=re.I)
    sentences = re.split(r"(?<=[.!?])\s+",s.strip())
    for term in terms:
        target = normalized
        if term.startswith("ending: "):
            target = sentences[-1]
        elif term.startswith("opening: "):
            target = sentences[0]
            if len(sentences)>1 and re.search(r"(vocals|instrumental|speech)\.$",target,re.I):
                target = sentences[1]
        if term.startswith(("opening: ","ending: ")):
            target = re.sub(r"\b(solo|solely|only|solitary|unaccompanied|lone)\b","alone",target,flags=re.I)
        words = re.findall(r"[a-zA-Z]+",term.split(": ")[-1].lower())
        if not all(cue(target,re.escape(w)) for w in words if len(w)>2):
            missing.append(term)
    bad = [p for p in omit if cue(s,p)]
    if len(s.split())>80 or re.search(r"[\nぁ-鿿]|\d+\s*bpm",s,re.I):
        bad.append("format")
    return missing,bad


async def generate(data, infer):
    prompt,terms,omit = prepare(data)

    async def draft(system,user,temp):
        result = await infer(dict(messages=[dict(role="system",content=system),dict(role="user",content=user)],
            temperature=temp,top_p=.9,top_k=30,min_p=0.,presence_penalty=0.,repeat_penalty=1.,
            max_tokens=240,chat_template_kwargs={"enable_thinking":False},
            json_schema=dict(type="object",properties={"caption":{"type":"string"}},
                             required=["caption"],additionalProperties=False)))
        s = result.get("caption") if isinstance(result,dict) else None
        if not isinstance(s,str) or len(s.split())<8:
            raise ValueError("format")
        return s.strip()

    first = await draft(SYSTEM,prompt,.45)
    missing,bad = issues(first,terms,omit)
    out = dict(answers=[first],selected=0,review=bool(missing or bad),retried=False)
    if not out["review"]:
        return out
    out["retried"] = True
    try:
        second = await draft("Revise the English caption once. Preserve the genre, voice and correct details. "
            "Restore missing cues and omit unwanted sounds entirely. Respect the timing of each edit. "
            "35-65 words in one paragraph. No negations, commentary, new performers or sections.",
            prompt+"\nPrevious: "+first+"\nMissing: "+", ".join(missing)+"\nOmit: "+", ".join(bad),.25)
    except ValueError:
        return out
    if second != first:
        out["answers"].append(second)
        x,y = issues(second,terms,omit)
        if set(x)<=set(missing) and set(y)<=set(bad) and len(x)+len(y)<len(missing)+len(bad):
            out.update(selected=1,review=bool(x or y))
    return out
