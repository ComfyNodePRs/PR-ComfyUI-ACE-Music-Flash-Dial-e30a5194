const roles=["女性|Female lead","男性|Male lead","男女デュエット|Male and female duet","女性グループ|Female group","男性グループ|Male group","混声グループ|Mixed vocal group",
"児童合唱|Children's Choir","少年合唱|Boys' Choir","少女合唱|Girls' Choir","混声合唱|Mixed Choir",
"親子デュエット|Parent and Child","教育番組風|Educational Singers","クラシック声楽|Classical Vocals","語りと歌|Narration and Singing"]
const directions={
    7:"A school choir of twenty children sings every line together, from the first word to the last. Light treble voices spread across the room, slightly staggered consonants and shared breaths. Unison verses open into two distinct harmony parts in the chorus.",
    8:"A boys' choir sings with clear treble voices, rounded vowels and light harmony.",
    9:"A girls' choir sings in bright unison and soft two-part harmony.",
    10:"A mixed choir layers soprano, alto, tenor and bass voices in sustained harmony.",
    11:"A warm adult voice and a child trade short phrases and sing the refrain together.",
    12:"Two friendly educational TV hosts sing clear, playful call-and-response phrases.",
    13:"A classically trained voice sings with supported breath, resonant projection and long legato lines.",
    14:"Spoken storytelling alternates with a clearly sung melodic refrain."
}
const duetKeys=["maleStyle","femaleStyle","order","refrain"]
function selectRole(d,role){
    const next={...d,role}
    if(role==="3"||Number(role)>=7){
        if(d.role!=="3"&&!(Number(d.role)>=7)){
            next.linkTags=true
            next.linkPlan=true
        }
        if(role==="3"&&d.role!=="3")next.order="1"
        next.linkTags??=true
        next.linkPlan??=true
    }else{
        delete next.linkTags
        delete next.linkPlan
    }
    if(role!=="3")for(const k of duetKeys)delete next[k]
    return next
}
function duet(d){
    const man=entry("maleStyle",d)?.[2],woman=entry("femaleStyle",d)?.[2]
    const a=man?"A male voice ("+man+")":"A low male baritone"
    const b=woman?"A female voice ("+woman+")":"A high female soprano"
    const pair=a+" and "+b.toLowerCase()
    const sequence=[
        man||woman||d.refrain?pair+" sing a duet.":"",
        a+" sings the first verse alone. "+b+" answers alone in verse two.",
        b+" sings the first verse alone. "+a+" answers alone in verse two.",
        pair+" alternate sections, starting with the male voice.",
        pair+" alternate every line, starting with the male voice.",
        a+" leads while "+b.toLowerCase()+" sings harmony.",
        pair+(["2","3"].includes(d.refrain)?" sing the verses together.":" sing together throughout.")
    ]
    const hook=["","Both sing the chorus together.","The male voice alone sings the chorus.","The female voice alone sings the chorus.","Both sing the chorus in harmony."]
    return [sequence[d.order||0],hook[d.refrain||0]||(["1","2"].includes(d.order)?hook[1]:"")].filter(Boolean).join(" ")
}
export const styles=[
"ナチュラル|Natural|natural and relaxed","クリア|Clear|clear and articulate","キュート|Cute|bright, high and bouncy","キャラクター|Character|animated with playful changes of voice",
"アイドル|Idol|sweet and upbeat","ウィスパー|Whisper|intimate and whispered","エアリー|Airy|soft and airy","スイート|Sweet|sweet and smooth",
"ウォーム|Warm|warm and rounded","ハスキー|Husky|husky with a slight rasp","スモーキー|Smoky|smoky and mellow","ディープ|Deep|deep and resonant",
"クール|Cool|cool and understated","メランコリック|Melancholic|wistful and aching","レイジー|Lazy|a weary, laid-back drawl","ローファイ・インディー|Lo-fi indie|unpolished with a slight pitch wobble",
"エモーショナル|Emotional|expressive with dramatic swells","パワフル|Powerful|powerful and ringing","ロック|Rock|gritty and projected","ソウルフル|Soulful|soulful with fluid melodic runs",
"ファルセット|Falsetto|light falsetto","ラップ|Rap|rhythmic rap with crisp consonants","トークシング|Talk-singing|half-spoken melodic phrases","スクリーム|Scream|raw, distorted screams"]
const fields={
 role:["歌唱タイプ|Singers",roles],style:["声のプリセット|Vocal preset",styles],
 range:["音域|Register","低い|low register;中低音|lower middle register;中音|middle register;中高音|upper middle register;高い|high register"],
 timbre:["声質|Timbre","透明|clear;柔らかい|soft;息混じり|breathy;鼻にかかる|nasal;かすれ|raspy;太い|full-bodied;細い|thin"],
 tone:["トーン|Tone","明るい|bright;暗い|dark;切ない|wistful;甘い|sweet;冷たい|cold;温かい|warm;無表情|deadpan"],
 phrasing:["歌い方|Phrasing","滑らか|legato;歯切れよく|clipped phrasing;弾むように|bouncy phrasing;気だるく|laid-back drawl;語り|spoken;熱唱|belting;叫ぶ|shouted"],
 singing:["歌の強さ|Vocal energy","1 ごく弱い|barely above speech;2 控えめ|restrained;3 自然|moderate;4 強い|forceful;5 全力|full power"],
 band:["演奏の強さ|Band energy","1 ごく弱い|very gentle;2 控えめ|subdued;3 自然|moderate;4 強い|energetic;5 全力|explosive"],
 vibrato:["ビブラート|Vibrato","なし|straight tone;控えめ|subtle vibrato;豊か|rich vibrato"],
 chorus:["コーラス|Backing","ソロ|no backing vocals;ダブル|double-tracked vocals;ハーモニー|layered harmonies;掛け声|group responses;大合唱|crowd singalong"],
 position:["ボーカル位置|Mix","奥|recessed vocals;自然|balanced vocals;前面|upfront vocals;耳元|close-miked vocals"]
}
Object.assign(fields,{
 maleStyle:["男性の声|Male voice",styles],femaleStyle:["女性の声|Female voice",styles],
 order:["歌唱順|Singing order","男性 → 女性|Male then female;女性 → 男性|Female then male;セクション交互|Alternate sections;1行ずつ交互|Alternate lines;主旋律＋ハーモニー|Lead and harmony;全編デュエット|Together throughout"],
 refrain:["サビの担当|Chorus singers","二人で歌う|Both;男性のみ|Male only;女性のみ|Female only;二人でハモる|Harmonize"]
})
for(const f of Object.values(fields))if(typeof f[1]==="string")f[1]=f[1].split(";")
const entry=(k,d)=>fields[k][1][Number(d[k])-1]?.split("|")
export function describeVoice(d={},original="",styleId=""){
    const word=k=>entry(k,d)?.[1]
    const traits=["range","timbre","tone","phrasing","vibrato","chorus","position"].map(word).filter(Boolean)
    const custom=traits.length||word("role")||word("style")
    let style=entry("style",d)?.[2]
    if(word("range")&&style==="bright, high and bouncy")style="bright and bouncy"
    if(word("range")&&style==="deep and resonant")style="resonant"
    if(word("tone")&&style)style=style.replace(/^bright(, | and )/,"")
    const parts=[style,...traits].filter(Boolean)
    const lead=custom?(word("role")||"Vocals")+(parts.length?": "+parts.join(", "):"")+".":original
    const direction=d.role==="3"?duet(d):directions[d.role]
    const transition=custom&&["heavy.rap_metal_growl","heavy.rap_metal_hook"].includes(styleId)?original:""
    return [direction&&!parts.length?"":lead,direction,transition,word("singing")&&"Vocal energy: "+word("singing")+".",word("band")&&"Instrumental energy: "+word("band")+".",d.extra?.trim()].filter(Boolean).join(" ")
}
export function vocalUI({$,T,opts,named,element,openDialog,P,D,current,apply,previewLyrics}){
    const tr=s=>T(...s.split("|"))
    const auto=T.bind(null,"おまかせ","Auto")
    const fill=(el,k,d)=>{
        const [name,list]=fields[k]
        named(el,tr(name))
        opts(el,[["",auto()],...list.map((v,i)=>[String(i+1),tr(v)])],d[k]||"")
    }
    for(const k of ["role","style"]){
        $("voc"+k).onchange=e=>apply(k==="role"?selectRole(current().singer||{},e.target.value):{...current().singer,[k]:e.target.value})
    }
    const key="flashDial.myVocals.v1"
    $("vocEdit").onclick=()=>{
        const c=current(),before=JSON.stringify(c),original=c.genreVocal??c.vocal
        let draft={...c.singer}
        openDialog(T("ボーカル設定","Vocal settings"))
        const row=element("div","",P,"row")
        const list=element("select","",row)
        const name=element("input","",row,"fill")
        name.placeholder=T("保存名","Preset name")
        name.maxLength=64
        named(name,name.placeholder)
        const save=element("button",T("保存","Save"),row)
        const remove=element("button",T("削除","Delete"),row)
        const grid=element("div","",P,"vocGrid")
        const duetGrid=element("div","",P,"vocGrid")
        duetGrid.style.gridTemplateColumns="repeat(2,minmax(0,1fr))"
        const inputs={}
        for(const [k,[label]] of Object.entries(fields)){
            const box=element("label","",duetKeys.includes(k)?duetGrid:grid)
            element("span",tr(label),box)
            const input=inputs[k]=element("select","",box)
            input.onchange=()=>{
                if(k==="role")draft=selectRole(draft,input.value)
                else {
                    draft[k]=input.value
                    if(duetKeys.includes(k)){
                        draft.linkTags??=true
                        draft.linkPlan??=true
                    }
                }
                show()
            }
        }
        const links=element("div","",P)
        const switches={}
        for(const [k,label] of [["linkTags",T("生成時に歌詞へ歌唱タグを追加","Add singer tags at generation")],["linkPlan",T("自動Planに現在のCaptionを使う","Use current caption in automatic Plan")]]){
            const line=element("label","",links,"row loraToggle")
            const toggle=switches[k]=element("input","",line)
            toggle.type="checkbox"
            toggle.onchange=()=>{draft[k]=toggle.checked;preview()}
            element("span",label,line)
        }
        switches.linkPlan.disabled=!!c.planFixed
        element("small",c.planFixed?T("固定Planを優先します。","Fixed Plan takes priority."):T("歌詞の原文と手入力の担当は保持します。歌唱順や声質は生成の目安です。","Original lyrics and explicit parts are preserved. Voice and order are suggestions."),links)
        const extra=element("input","",P)
        extra.placeholder=T("追加指示（英語でCaptionに直接追加）","Extra direction, added verbatim in English")
        named(extra,extra.placeholder)
        extra.oninput=()=>{draft.extra=extra.value;preview()}
        const output=element("div","",P)
        const review=element("details","",P)
        element("summary",T("生成に使う歌詞を確認","Preview lyrics for generation"),review)
        const lyrics=element("textarea","",review)
        lyrics.readOnly=true
        lyrics.style.height="160px"
        let revision=0
        async function renderLyrics(){
            const id=++revision
            if(!review.open||!previewLyrics)return
            lyrics.value=T("確認中…","Checking…")
            try{
                const result=await previewLyrics({...draft})
                if(id===revision)lyrics.value=result||T("歌詞がありません","No lyrics")
            }catch{if(id===revision)lyrics.value=T("プレビューできません。ComfyUIを再起動してください。","Preview unavailable. Restart ComfyUI.")}
        }
        review.ontoggle=renderLyrics
        const actions=element("div","",P,"row")
        const reset=element("button",T("推奨に戻す","Reset"),actions)
        const status=element("small","",actions,"fill")
        const ok=element("button",T("適用","Apply"),actions,"accent")
        function preview(){
            duetGrid.style.display=draft.role==="3"?"grid":"none"
            inputs.order.title=T("1行交互は試験機能です。タグが増えるため短い歌詞向きです。","Line alternation is experimental and best for short lyrics.")
            links.hidden=!draft.role
            review.hidden=!draft.role
            for(const k in switches)switches[k].checked=!!draft[k]
            renderLyrics()
            output.textContent=describeVoice(draft,original,c.style)||T("声の指定なし","No vocal direction")
            status.textContent=""
        }
        function show(){
            for(const k in inputs)fill(inputs[k],k,draft)
            extra.value=draft.extra||""
            preview()
        }
        const read=()=>new Map(JSON.parse(localStorage.getItem(key)||"[]"))
        function reload(selected=""){
            opts(list,[["",T("マイボーカル","My vocals")],...Array.from(read().keys(),n=>[n,n])],selected)
            remove.disabled=!selected
        }
        function safe(fn){
            try{fn()}catch{status.textContent=T("ブラウザー保存領域を確認してください","Check browser storage")}
        }
        list.onchange=()=>safe(()=>{
            name.value=list.value
            remove.disabled=!list.value
            draft={...(read().get(list.value)||c.singer)}
            show()
        })
        save.onclick=()=>safe(()=>{
            const n=name.value.trim(),m=read()
            if(!n)return name.focus()
            if(m.has(n)&&!confirm(T("上書きしますか？","Overwrite preset?")))return
            m.set(n,draft)
            localStorage.setItem(key,JSON.stringify([...m]))
            reload(n)
            status.textContent=T("このブラウザーに保存しました","Saved in this browser")
        })
        remove.onclick=()=>safe(()=>{
            if(!confirm(T("保存した声を削除しますか？","Delete saved preset?")))return
            const m=read()
            m.delete(list.value)
            localStorage.setItem(key,JSON.stringify([...m]))
            name.value=""
            reload()
        })
        reset.onclick=()=>{draft={};name.value=list.value="";remove.disabled=true;show()}
        ok.onclick=()=>{
            if(before!==JSON.stringify(current())||!apply(draft)){
                status.textContent=T("設定が変わりました。開き直してください","Settings changed. Reopen this dialog.")
                return
            }
            D.close()
        }
        show()
        safe(()=>reload())
    }
    return (c,reason)=>{
        const d=c.singer||{}
        for(const k of ["role","style"])fill($("voc"+k),k,d)
        const details=Object.keys(d).some(k=>d[k]&&!["role","style"].includes(k))
        const order=d.role==="3"&&d.order?["",T("男→女","M→F"),T("女→男","F→M"),T("節交互","Sections"),T("行交互","Lines"),T("ハモり","Harmony"),T("全編","Together")][d.order]:""
        $("vocEdit").textContent=T("詳細","Details")+(order&&!reason?" · "+order:details?" •":"")
        named($("vocEdit"),T("声質・歌唱順・歌詞タグ・Planの連動を設定","Set vocal styles, order, lyric tags and Plan linking"))
        for(const id of ["vocrole","vocstyle","vocEdit"])$(id).disabled=!!reason
        $("vocHint").textContent=reason
        $("vocRow").title=reason||c.vocal
    }
}
