import {describeForm} from "./form_report.js"
import {api} from "../../scripts/api.js"

// Only keep draft candidates in this node's current browser session.
export function showResults({P,D,T,element:add,openDialog,current,apply,last,node,wireInfo,draw,take,drafts}){
    openDialog(T("生成結果と次回の入力","Results and next inputs"))
    let previous=take||last(), mode=previous?"previous":"next", field="lyrics", next
    const row=parent=>add("div","",parent??P,"row dialRow")
    const switcher=row(),tabs=row(),view=add("div","",P,"resultView")
    const message=add("small","",P)
    message.setAttribute("role","status")
    const previousButton=add("button",take?T("履歴のテイク","Saved take"):T("前回の生成結果","Last result"),switcher,"fill")
    const nextButton=add("button",T("次回の入力","Next inputs"),switcher,"fill")
    const labels={caption:T("曲調","Caption"),lyrics:T("歌詞","Lyrics"),plan:T("楽曲設計","Plan"),abc:T("楽譜","Score"),info:T("生成情報","Run info")}
    const buttons={}
    const edits=new Map()
    const hint=(s,cls="")=>add("small",s,view,cls)
    const formatTime=t=>new Date(t.created).toLocaleString()
    const valueName=(key,source)=>({
        external:T("外部入力","External input"),local:T("このノード","This node"),
        muted:T("歌詞を送らない","Lyrics omitted"),auto:T("自動の曲調","Automatic caption"),held:T("保持した曲調","Held caption")
    }[source]??labels[key])
    function select(which,key=field){
        field=key;mode=which
        previousButton.disabled=!previous
        previousButton.setAttribute("aria-pressed",mode==="previous")
        nextButton.setAttribute("aria-pressed",mode==="next")
        for(const [k,el] of Object.entries(buttons))el.setAttribute("aria-pressed",field===k)
        render()
    }
    for(const [key,label] of Object.entries(labels)){
        const b=buttons[key]=add("button",label,tabs)
        b.onclick=()=>select(mode,key)
    }
    previousButton.onclick=()=>select("previous")
    nextButton.onclick=()=>select("next")
    function grid(entries){
        const group=add("div","",view,"summaryGrid")
        for(const [name,val] of entries)if(val!=null&&val!==""){
            const cell=add("div","",group)
            add("small",name,cell)
            add("span",String(val),cell)
        }
    }
    function reveal(name,value,open=false){
        const d=add("details","",view)
        add("summary",name,d)
        add("pre",value,d)
        d.open=open
    }
    function rawValue(t,key){
        return t?.unknown?.[key]?undefined:t?.[key]
    }
    function render(){
        view.querySelector("audio")?.pause()
        view.replaceChildren();message.textContent=""
        const past=mode==="previous"
        const t=past?previous:next
        if(!t){hint(T("入力を確認しています…","Checking inputs…"));return}
        if(t.error){hint(t.error,"different");return}
        const c=t.config,m=t.meta??{},p=c.params
        const summary=row(view)
        add("strong",past?formatTime(t)+" · "+t.seconds+" s":T("次の実行に渡す内容","For the next run"),summary)
        if(past&&t.ref){
            const player=add("audio","",view)
            player.controls=true;player.preload="none"
            player.src=api.apiURL("/view?"+new URLSearchParams({filename:t.ref.filename,subfolder:t.ref.subfolder||"",type:t.ref.type}))
            player.onerror=()=>{message.textContent=T("音声ファイルを再生できません","Audio file unavailable")}
        }
        if(!previous)hint(T("この画面での生成はまだありません。以前の曲は「履歴」から選べます。","No completed run in this session. Browse History for older takes."))
        if(field==="info"){
            grid([[T("音楽モデル","Checkpoint"),c.model],["Seed",c.seed],[T("上限","Limit"),c.duration+" s"],
                [T("生成した長さ","Generated"),past?t.seconds+" s":null],[T("歌詞の入力元","Lyrics source"),valueName("lyrics",t.source)],
                [T("楽曲設計","Plan"),c.planFixed?T("固定","Fixed"):T("自動","Auto")],
                [T("楽譜","Score"),t.abcFallback?T("補正失敗 · ABCなし","Recovery failed · ABC omitted"):!p.abc?"OFF":c.abcFixed?T("固定","Fixed"):T("自動","Auto")],
                [T("音楽トークン","Music codes"),[(t.reused||c.replay)?T("再利用","Reused"):T("新規","New"),t.frames??t.codes?.length??c.replay?.codes.length].filter(Boolean).join(" · ")],
                [T("ステップ数","Steps"),p.steps],
                [T("作曲LoRA","Composition LoRA"),c.lora?.enabled&&c.lora.strength>0?
                    c.lora.name+" · "+c.lora.strength.toFixed(2)+((t.reused||c.replay)?T("（元テイク）"," (source take)"):""):"OFF"],
                ["Retake",c.retake?.length?c.retake.length/25+" s":null]])
            hint(T("楽曲設計 → 楽譜（任意）→ 音楽トークン → 音声。音楽トークンは演奏や歌声のもとになるデータです。","Plan → optional score → music codes → audio. Codes describe the performance and vocals."))
            for(const [k,title] of [["Plan",T("楽曲設計","Plan")],["ABC",T("楽譜","Score")],["Music",T("音楽トークン","Music codes")]]){
                if(t.reused||c.replay||k==="Plan"&&c.planFixed||k==="ABC"&&(!p.abc||c.abcFixed))continue
                reveal(title+" · "+k,["Temperature","Top K","Top P","Repeat penalty","Window"].map((n,i)=>n+" = "+p[k][i]).join("\n"))
            }
            reveal(T("音響生成（KSampler）","Sound synthesis (KSampler)"),"Sampler = "+p.sampler+"\nScheduler = "+p.scheduler+"\nSteps = "+p.steps+"\nCFG = "+p.cfg+"\nDenoise = "+p.denoise)
            return
        }
        const val=rawValue(t,field)
        if((field==="caption"||field==="plan")&&t.structureLink){
            const status={
                both:T("Captionと自動Planに演奏順・小節数を指定","Order and bars in Caption and automatic Plan"),
                caption:T("Captionに指定。Planへの転記なし","Caption requested, no forced Plan copy"),
                fixed:T("Captionに指定。固定Planの曲調を維持","Caption only, fixed Plan keeps its caption"),
                follow:T("固定PlanもCaptionに追従","Fixed Plan follows Caption"),
                stale:T("入力が変わりました。構成を開いて再反映してください","Inputs changed. Reapply the structure."),
                length:T("文字数上限のため追記を省略","Skipped to protect lyrics at the character limit"),
                external:T("外部Captionを優先","External caption takes priority"),
                held:T("保持したCaptionを優先","Held caption takes priority"),
                embedded:T("Caption内の既存の構成を使用","Using form already in Caption"),
                reuse:T("再利用のため追記なし","No addition during reuse"),off:"OFF"
            }
            hint(T("構成連動 · ","Song form · ")+status[t.structureLink],["stale","length"].includes(t.structureLink)?"different":"origin")
        }
        if(t.playingStatus&&["caption","plan","lyrics"].includes(field)){
            const messages={caption:T("演奏指定を曲調に追加","Performance cues in caption"),tags:T("演奏指定を曲調・歌詞に追加","Performance cues in caption and lyrics"),
                length:T("文字数上限のため演奏指定を省略","Performance cues exceed length budget"),
                tagsLength:T("文字数上限のため歌詞への追記を省略","Lyrics tags exceed length budget"),
                unmatched:T("区間が一致しないため歌詞への追記を省略","Section mismatch. Lyrics unchanged"),
                invalid:T("演奏指定の形式が不正","Invalid performance cues")}
            hint(messages[t.playingStatus],["caption","tags"].includes(t.playingStatus)?"origin":"different")
        }
        const key=(past?t.id:"next")+field
        if(field==="lyrics"||field==="caption"){
            const lyrics=field==="lyrics"
            const source=lyrics?t.source:t.caption_source
            const note=past?T("生成に使用","Used for this run"):T("次に使用","Next input")
            hint(note+" · "+valueName(field,source)+(source==="external"&&!past&&t.wires[field]?.id!=null?" #"+t.wires[field].id:""),"origin")
            if(lyrics&&past)hint(T("モデルに渡した歌詞です。実際に歌われた内容の文字起こしではありません。","Lyrics sent to the model. The vocal performance can differ."))
            if(!lyrics)hint(T("Guidedで追加・置換したテンポ、拍子、キーもここに含まれます。","Includes any tempo, meter or key changes made by Guided mode."))
            if(val===undefined)hint(T("外部ノードを実行すると確定します。生成後に確認してください。","Resolved by an upstream node during execution. Check the result after completion."),"different")
            if(!val&&lyrics&&val!==undefined)hint(T("歌詞本文は空です。","No lyric text."))
            const other=past?next:previous
            const otherVal=rawValue(other,field)
            if(val!==undefined&&otherVal!==undefined){
                const same=val===otherVal
                hint(same?T("次回と実行時の本文は同じです。","Next and recorded text match."):T("次回と実行時の本文が異なります。","Next and recorded text differ."),same?"same":"different")
                if(!same)reveal(past?T("次回の入力と比較","Compare next input"):T("実行時の入力と比較","Compare recorded input"),otherVal||T("（空）","(empty)"))
            }
            if(!lyrics&&t.rhythmRetry?.originalCaption)reveal(T("拍子調整前の曲調","Caption before meter adjustment"),t.rhythmRetry.originalCaption)
            if(!lyrics&&typeof m.caption==="string"&&m.caption.trim()&&!["n/a","none","null"].includes(m.caption.trim().toLowerCase())&&m.caption!==val)
                reveal(T("音響生成で使う楽曲設計内の曲調","Plan caption used for sound synthesis"),m.caption,true)
            if(!take&&drafts[field]?.length){
                drafts[field].forEach((v,i)=>{
                    const d=add("details","",view)
                    add("summary",T("直近のAI候補 ","Latest AI draft ")+(i+1)+(v===val?T(" · 入力と一致"," · matches input"):T(" · 入力と別"," · different input")),d)
                    add("pre",v,d)
                    if(v!==val)add("button",T("候補を編集欄に入れる","Edit candidate"),d).onclick=()=>{
                        edits.set(key,v);render();view.querySelector("textarea")?.focus()
                    }
                })
            }
        }else if(field==="plan"){
            hint(T("楽曲設計（Plan）· テンポ、調、拍子などをまとめた設計です。","Plan · tempo, key, meter and other musical decisions."),"origin")
            if(t.planChange)hint(T("自動補正　","Adjusted · ")+t.planChange,"origin")
            grid([["BPM",m.bpm],[T("キー","Key"),m.keyscale],[T("拍子","Meter"),m.timesignature],[T("言語","Language"),m.language],[T("指定秒数","Duration"),m.duration]])
        }else{
            hint(T("楽譜（ABC）· メロディーやコードを文字で表したものです。","ABC · a text score for melody and chords."),"origin")
            for(const line of describeForm(t.formReport,T))hint(line,"origin")
            if(t.abcFallback)hint(T("2回の再作成後も楽譜を確認できず、ABCなしで生成しました。","The score failed both retries. Generated without ABC."),"different")
            if(t.abcChange)hint(T("自動補正　","Adjusted · ")+t.abcChange,"origin")
            if(t.formReport?.originalABC){
                const raw=add("details","",view)
                add("summary",T("補正前のABC","Original ABC"),raw)
                const original=add("textarea","",raw)
                original.readOnly=true
                original.value=t.formReport.originalABC
            }
            if(val)draw(view,val,T)
        }
        if(!val&&field==="abc"&&t.abcFallback)return
        if(!val&&!edits.has(key)){
            if(["plan","abc"].includes(field))hint(field==="abc"&&!p.abc?T("楽譜の生成はオフです。","Score generation is off."):
                past?T("記録がありません。","No data recorded."):T("実行時に作ります。「Plan / ABC」で事前生成もできます。","Generated at run time. Plan / ABC also offers a preview."))
            return
        }
        const box=add("textarea","",view)
        box.ariaLabel=labels[field];box.spellcheck=false
        box.value=edits.get(key)??val??""
        const editState=hint("","different")
        const actions=row(view)
        const copy=add("button",T("コピー","Copy"),actions)
        copy.onclick=async()=>{
            try{await navigator.clipboard.writeText(box.value);message.textContent=T("コピーしました","Copied")}
            catch{box.select();message.textContent=T("Ctrl+C でコピーしてください","Press Ctrl+C to copy")}
        }
        const reset=add("button",T("編集を戻す","Reset text"),actions)
        reset.onclick=()=>{edits.delete(key);render()}
        const use=add("button",T("次回に使う","Use next time"),actions,"accent right")
        box.oninput=()=>{
            const dirty=box.value!==(val??"")
            if(dirty)edits.set(key,box.value);else edits.delete(key)
            reset.disabled=!dirty
            editState.textContent=dirty?T("下書き · 「次回に使う」を押すまで入力は変わりません。","Draft · inputs stay unchanged until you choose Use next time."):""
        }
        box.oninput()
        use.onclick=()=>{
            const c=structuredClone(current())
            if(!box.value.trim()){message.textContent=T("本文が空です","Text is empty");return}
            if(field==="lyrics"){
                if(c.delivery==="bed"){message.textContent=T("歌詞対応のスタイルを選んでください","Choose a vocal style");return}
                if(wireInfo("lyrics"))c.lyricsSource="local"
                c.inst=false;c.lyrics=box.value
            }else if(field==="caption"){
                if(wireInfo("caption")){message.textContent=T("外部Captionを外してから反映してください","Disconnect the external caption first");return}
                c.caption=box.value;c.locked=true;c.fromPreset=false
            }else{
                c[field]=box.value;c[field+"Fixed"]=true
                if(field==="abc")c.params.abc=true
            }
            if([...edits.keys()].some(k=>k!==key)&&!confirm(T("他のタブの下書きを破棄して、この項目だけ反映しますか？","Discard other edits and apply only this field?")))return
            apply(c);D.close()
        }
        hint(field==="lyrics"?T("「次回に使う」でこのノードの歌詞に切り替えます。外部の原文は残ります。","Use next time selects this node's lyrics and preserves external text."):
            T("「次回に使う」でこの項目だけ固定します。","Use next time locks only this field."))
    }
    async function getInputs(){
        const c=structuredClone(current()),wires={caption:wireInfo("caption"),lyrics:wireInfo("lyrics")}
        const unknown={lyrics:!!wires.lyrics&&c.lyricsSource!=="local"&&!c.inst&&c.delivery!=="bed"&&wires.lyrics.text===undefined}
        unknown.caption=wires.caption?wires.caption.text===undefined:!c.locked&&unknown.lyrics
        try{
            const response=await api.fetchApi("/ace-flash-dial/inputs",{method:"POST",headers:{"Content-Type":"application/json"},
                body:JSON.stringify({config:c,caption:wires.caption?.text,lyrics:wires.lyrics?.text})})
            if(!response.ok)throw Error()
            next={...await response.json(),config:c,wires,unknown,caption_source:wires.caption?"external":c.locked?"held":"auto"}
            if(unknown.caption||unknown.lyrics){
                delete next.structureLink
                if(next.formReport){delete next.formReport;next.abc=c.abc}
            }
            if(unknown.lyrics)next.source="external"
            if(unknown.caption&&c.followCaption){next.plan="";next.meta={}}
        }catch{next={error:T("入力を確認できません。設定を確認し、更新後はComfyUIを再起動してください。","Cannot preview inputs. Check settings and restart ComfyUI after updates.")}}
        if(D.open&&P.contains(view)&&!edits.size&&(!view.querySelector("audio")||view.querySelector("audio").paused))render()
    }
    const update=e=>{
        if(e.detail!==node||take||!D.open)return
        if(edits.size){message.textContent=T("新しい結果があります。開き直して確認してください。","New result available. Reopen to review.");return}
        previous=last();select(mode)
    }
    window.addEventListener("flash-dial-result",update)
    const close=D.querySelector("#close"),old=close.onclick
    close.onclick=()=>{if(!edits.size||confirm(T("未反映の編集を破棄しますか？","Discard edits?")))D.close()}
    D.oncancel=e=>{e.preventDefault();close.onclick()}
    D.addEventListener("close",()=>{
        window.removeEventListener("flash-dial-result",update);close.onclick=old;D.oncancel=null
        view.querySelector("audio")?.pause();edits.clear()
    },{once:true})
    select(mode)
    getInputs()
}
