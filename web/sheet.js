import {appendPerformanceTags} from "./performance.js"
import {layout} from "./sheet_layout.js"
import {app} from "../../scripts/app.js"
import {assistant} from "./assistant.js"
import {watchAI} from "./ai_settings.js"

export const lyricsType="Ukr8AceMusicLyrics"
const dials=new WeakMap(),sheets=new WeakMap()
export const hasPendingLyrics=node=>!!sheets.get(node)?.pending()
export function applyStructure(node,before,text){
    return sheets.get(node)?.structure(before,text)??false
}
export function registerDial(node,context){dials.set(node,context)}
export function openSheet(source,dial,compose){
    const open=sheets.get(source)?.focus
    if(!open)return false
    open(dial,compose)
    return true
}

// Follow the actual lyrics wire. The reverse lookup is UI-only, never a graph input.
function targets(source){
    const nodes=source.graph?._nodes??[]
    return nodes.filter(n=>{
        if(!dials.has(n))return false
        const slot=n.inputs?.findIndex(i=>i.name==="lyrics")
        return slot>=0&&n.getInputNode?.(slot)===source
    })
}

const tags=["Intro","Verse 1","Verse 2","Pre-Chorus","Chorus","Final Chorus","Bridge","Build-Up","Drop","Instrumental","Guitar Solo","Dub Break","Refrain","Hook","Interlude","Break","Spoken","Rap","Outro"]
const tones=[
    [/^(intro|outro|end|前奏|後奏)/i,"edge"],
    [/^(verse|rap|spoken|[AB]メロ)/i,"verse"],
    [/^(pre[- ]?chorus|build[- ]?up|bridge|間奏)/i,"bridge"],
    [/^(chorus|final chorus|refrain|hook|サビ)/i,"chorus"],
    [/^(drop|break)/i,"drop"],
    [/solo|instrumental|ソロ/i,"solo"]
]
function highlight(pre,text){
    const output=document.createDocumentFragment()
    let start=0
    for(const tag of text.matchAll(/\[([^\]\n]+)\]/g)){
        output.append(text.slice(start,tag.index))
        const mark=document.createElement("span")
        mark.className=tones.find(([rule])=>rule.test(tag[1].trim()))?.[1]??"edge"
        mark.textContent=tag[0]
        output.append(mark)
        start=tag.index+tag[0].length
    }
    output.append(text.slice(start),"\n")
    pre.replaceChildren(output)
}

function install(node){
    const raw=node.widgets?.find(w=>w.name==="lyrics")
    if(!raw||!node.addDOMWidget)return
    raw.hidden=true
    raw.options.dynamicPrompts=false
    if(raw.element)raw.element.hidden=true
    const host=document.createElement("div")
    host.className="ace-music-lyrics"
    const root=host.attachShadow({mode:"open"})
    root.innerHTML=layout
    const $=id=>root.getElementById(id)
    const box=$("words"),pre=$("colors"),paper=$("paper")
    let selected,context,signature,lastValue=raw.value??"",typing=false
    const past=[],future=[]
    const snapshot=()=>({text:lastValue,pair:node.properties.lyricPair})
    const strip=text=>text.split("\n").flatMap(line=>{
        const cleaned=line.replace(/\[\s*(?:male|female|both|intro|verse|pre[- ]?chorus|(?:final )?chorus|bridge|outro|drop|build[- ]?up|spoken|rap(?: verse)?|refrain|hook|interlude|instrumental|(?:guitar )?solo|dub break|break|breakdown|間奏|サビ|[AB]メロ)(?:\s*\d+)?(?:\s*[-–—:].*?)?\s*\]/gi,"")
        return cleaned!==line&&!cleaned.trim()?[]:[cleaned]
    }).join("\n")
    function active(){
        return node.properties.lyricPair?.mode??(strip(lastValue)!==lastValue?"tagged":"plain")
    }
    let timer,unwatch,composing=false,frame,started=false
    const fallback=()=>({duration:120,bpm:null,meter:"Auto",voice:"Auto",styleName:"",arrangement:"",
        active:false,onDrafts:()=>{},jp:String(app.ui.settings.getSettingValue("Comfy.Locale")||"en").startsWith("ja")})
    const T=(ja,en)=>(context??fallback()).jp?ja:en
    function linked(){
        const list=targets(node)
        if(!list.includes(selected))selected=list.find(n=>dials.get(n)().active)??list[0]
        return {list,state:selected?dials.get(selected)():fallback()}
    }
    const get=()=>linked().state
    const ai=assistant(root,T,get,()=>false,box,update,true)
    $("tools").append(root.querySelector("section"))
    box.value=lastValue
    function button(id,ja,en){
        $(id).textContent=T(ja,en)
        $(id).title=$(id).textContent
    }
    function name(id,ja,en){
        $(id).title=$(id).ariaLabel=T(ja,en)
    }
    for(const tag of ["",...tags])$("insert").add(new Option(tag,tag))
    function syncContext(force=false){
        const {list,state}=linked()
        const key=JSON.stringify([list.map(n=>n.id),state])
        if(!force&&key===signature)return
        signature=key;context=state
        const sel=$("target")
        sel.replaceChildren(...list.map(n=>new Option("Dial #"+n.id,String(n.id))))
        sel.hidden=list.length<2
        if(selected)sel.value=String(selected.id)
        name("target","作詞で参照するFlash Dial","Flash Dial for writing lyrics")
        const id=selected?"Dial #"+selected.id:T("単独","Standalone")
        const active=selected&&state.active&&!state.muted
        const status=!selected?T("未接続","Not connected"):state.muted?T("インスト中","Instrumental"):
            !state.active?T("未使用","Not in use"):T("接続中","Connected")
        $("link").textContent=(sel.hidden?id+" · ":"")+status
        $("link").classList.toggle("linked",!!active)
        $("style").textContent=(state.styleLabel??T("右の lyrics 入力に接続","Connect to the lyrics input"))+
            (active&&state.singerTags?T(" · 歌唱タグ連動"," · Singer tags"):"")
        $("style").title=[state.styleLabel,state.arrangement].filter(Boolean).join("\n")
        $("info").textContent=[state.duration+" s",state.bpm?state.bpm+" BPM":"",state.meter==="Auto"?"":state.meter,state.key==="Auto"?"":state.key,
            state.voiceLabel??state.voice].filter(Boolean).join(" · ")
        $("context").title=T("作詞に使う曲調を確認","Inspect the caption used for writing")
        $("caption").textContent=state.externalCaption?T("実行時に確定する外部Captionは参照できません。","Run-time captions are unavailable."):
            state.arrangement||T("接続するとスタイル、曲調、秒数、BPM、拍子、キー、歌唱言語を参照します。","Connect a Dial to read style, caption, duration, tempo, meter, key and language.")
        $("help").textContent=list.length>1?T("歌詞は接続先で共有します。参照するDialを選択してください。","Lyrics are shared. Choose which Dial supplies writing settings."):
            state.muted?T("Flash Dialがインストのため歌詞は送信されません。","Instrumental mode omits lyrics."):
            selected&&!active?T("右の歌詞欄で Lyrics #","Select Lyrics #")+node.id+T(" を選ぶと使用されます。"," on the Dial to use this text."):""
        $("insert").options[0].text=T("＋ タグ","+ Tag")
        appendPerformanceTags($("insert"),T)
        name("insert","構成・歌唱・ギターのタグを挿入","Insert section, vocal or guitar tags")
        name("less","文字を小さく","Smaller type");name("more","文字を大きく","Larger type")
        name("fit","全体が見える文字サイズに調整（最小12px）","Fit the lyrics, down to 12 px")
        name("undo","直前の編集または採用を元に戻す","Undo the last edit or adoption")
        button("apply","この歌詞を使う","Use these lyrics")
        button("dismiss","候補を閉じる","Discard drafts")
        button("plain","原文","Original")
        button("tagged","構成付き","Structured")
        button("strip","構成タグだけ削除","Strip section tags")
        name("redo","やり直す","Redo")
        $("fit").textContent=T("全体表示","Fit")
        box.ariaLabel=T("歌詞本文","Lyrics")
        box.placeholder=T("歌詞を入力、または「おまかせ作詞」で題材を入力","Enter lyrics or choose Write lyrics to start with an idea")
        update()
    }
    function onScroll(){
        pre.scrollTop=box.scrollTop
        pre.scrollLeft=box.scrollLeft
    }
    function resize(){
        cancelAnimationFrame(frame)
        frame=requestAnimationFrame(()=>{
            if(!host.isConnected)return
            const fit=node.properties.lyricsFit!==false
            let size=Math.max(12,Math.min(26,Number(node.properties.lyricsSize)||14))
            if(fit&&box.clientHeight>0&&box.value){
                let lo=12,hi=22
                while(lo<hi){
                    const mid=Math.ceil((hi+lo)/2)
                    paper.style.setProperty("--size",mid+"px")
                    if(box.scrollHeight<=box.clientHeight+1)lo=mid
                    else hi=mid-1
                }
                size=lo
            }
            paper.style.setProperty("--size",size+"px")
            $("size").textContent=size+"px"
            $("fit").setAttribute("aria-pressed",fit)
            pre.style.width=box.clientWidth+"px"
            onScroll()
        })
    }
    const observer=new ResizeObserver(resize)
    function paint(){
        highlight(pre,box.value)
        const lines=box.value?box.value.split("\n").length:0
        const bars=context?.bpm&&context.meter!=="Auto"?Math.round(context.duration*context.bpm/60/parseInt(context.meter)):null
        $("count").textContent=[Array.from(box.value).length+T("文字"," chars"),lines+T("行"," lines"),bars?T("約"+bars+"小節","~"+bars+" bars"):""].filter(Boolean).join(" · ")
        const blocked=ai.hasDrafts()||ai.busy()||composing
        $("undo").disabled=!past.length||blocked
        $("redo").disabled=!future.length||blocked
        $("strip").disabled=blocked||strip(lastValue)===lastValue
        for(const k of ["plain","tagged"]){
            $(k).setAttribute("aria-pressed",active()===k)
            $(k).disabled=blocked||(k==="tagged"&&!node.properties.lyricPair&&active()==="plain")
        }
        $("insert").disabled=ai.busy()
        $("dismiss").hidden=!ai.hasDrafts()
        $("dismiss").disabled=ai.busy()
        $("state").textContent=ai.hasDrafts()?T("下書き · 未反映","Draft · not applied"):T("出力中 · ","Output · ")+$(active()).textContent
        $("state").classList.toggle("draft",ai.hasDrafts())
        resize()
    }
    function update(){ai.sync();paint()}
    function store(value,pair=node.properties.lyricPair,record=true){
        if(raw.value===value&&node.properties.lyricPair===pair)return
        if(record){
            past.push(snapshot())
            if(past.length>100)past.shift()
            future.length=0
        }
        const old=raw.value
        node.graph?.beforeChange?.()
        if(pair)node.properties.lyricPair=pair
        else delete node.properties.lyricPair
        raw.value=lastValue=value
        node.onWidgetChanged?.("lyrics",value,old,raw)
        node.graph?.afterChange?.()
        node.setDirtyCanvas(true,true)
    }
    function commitText(text,pair,record=true){
        typing=false
        box.value=text
        store(text,pair,record)
        paint()
    }
    function switchTo(mode){
        if(active()===mode)return
        const other=node.properties.lyricPair?.other??strip(lastValue)
        commitText(other,{mode,other:lastValue})
    }
    $("plain").onclick=()=>switchTo("plain")
    $("tagged").onclick=()=>switchTo("tagged")
    $("strip").onclick=()=>{
        const cleaned=strip(lastValue)
        if(active()==="tagged"){
            const saved=node.properties.lyricPair?.other
            if(saved!=null&&saved!==cleaned&&!confirm(T("タグを除いた歌詞で保存済みの原文を更新しますか？","Replace the saved original with these stripped lyrics?")))return
            commitText(cleaned,{mode:"plain",other:lastValue})
        }else commitText(cleaned,node.properties.lyricPair)
    }
    function edit(){
        if(!ai.hasDrafts()&&box.value!==lastValue){
            let pair=node.properties.lyricPair
            if(!pair&&active()==="tagged")pair={mode:"tagged",other:strip(lastValue)}
            if(!pair&&strip(box.value)!==box.value)pair={mode:"tagged",other:lastValue||strip(box.value)}
            store(box.value,pair,!typing)
            typing=true
        }
        paint()
    }
    box.onblur=()=>{typing=false}
    box.onbeforeinput=e=>{if(e.inputType!=="insertText")typing=false}
    box.oninput=()=>{if(!composing)edit()}
    box.onscroll=onScroll
    box.oncompositionstart=()=>{composing=true;paper.classList.add("ime")}
    box.oncompositionend=()=>{composing=false;paper.classList.remove("ime");edit()}
    $("insert").onchange=()=>{
        const tag=$("insert").value
        if(!tag||ai.busy())return
        typing=false
        const pos=box.selectionStart
        const prefix=pos&&box.value[pos-1]!=="\n"?"\n":""
        box.setRangeText(prefix+"["+tag+"]\n",pos,pos,"end")
        $("insert").value=""
        box.focus()
        if(!ai.hasDrafts()&&active()==="plain")commitText(box.value,{mode:"tagged",other:lastValue})
        else edit()
    }
    $("target").onchange=()=>{selected=targets(node).find(n=>String(n.id)===$("target").value);syncContext(true)}
    $("apply").onclick=()=>{
        if(!ai.hasDrafts()||ai.busy())return
        if(box.value!==lastValue){
            const original=ai.draftAction()==="write"?strip(box.value):
                active()==="plain"?lastValue:node.properties.lyricPair?.other??strip(lastValue)
            typing=false
            store(box.value,{mode:"tagged",other:original})
        }
        ai.reset();update()
    }
    $("dismiss").onclick=()=>{
        if(ai.busy()||!confirm(T("候補を閉じ、出力中の歌詞に戻りますか？","Discard the drafts and return to the output?")))return
        ai.reset();box.value=lastValue;update()
    }
    function travel(from,to){
        if(!from.length||ai.hasDrafts()||ai.busy())return
        to.push(snapshot())
        const {text,pair}=from.pop()
        commitText(text,pair??null,false)
    }
    $("undo").onclick=()=>travel(past,future)
    $("redo").onclick=()=>travel(future,past)
    for(const [key,delta] of [["less",-1],["more",1],["fit",0]])$(key).onclick=()=>{
        node.graph?.beforeChange?.()
        node.properties.lyricsFit=delta===0&&node.properties.lyricsFit===false
        node.properties.lyricsSize=Math.max(12,Math.min(26,(parseInt($("size").textContent)||14)+delta))
        node.graph?.afterChange?.()
        resize()
    }
    for(const type of ["keydown","keyup","wheel","pointerdown","mousedown","dblclick","copy","cut","paste","contextmenu"])
        root.addEventListener(type,e=>e.stopPropagation())
    function tick(){
        if(raw.value!==lastValue){
            ai.reset();box.value=lastValue=raw.value??"";past.length=future.length=0;typing=false;update()
        }
        syncContext()
    }
    function start(){
        if(started)return
        started=true
        observer.observe(paper)
        syncContext(true)
        unwatch=watchAI(()=>syncContext(true))
        timer=setInterval(tick,300)
    }
    const origAdd=node.onAdded,origRemove=node.onRemoved,origConfigure=node.onConfigure
    node.onAdded=function(...args){const value=origAdd?.apply(this,args);start();return value}
    node.onRemoved=function(...args){
        clearInterval(timer);unwatch?.();observer.disconnect();cancelAnimationFrame(frame)
        ai.reset();started=false
        return origRemove?.apply(this,args)
    }
    node.onConfigure=function(...args){
        const out=origConfigure?.apply(this,args)
        tick();update();resize();return out
    }
    sheets.set(node,{pending:()=>ai.hasDrafts()||ai.busy(),structure(before,text){
        if(composing||ai.busy()||ai.hasDrafts()||before!==raw.value||before!==lastValue)return false
        if(targets(node).length>1&&!confirm(T("この歌詞は複数のDialで共有中です。すべての接続先で変更しますか？","This Lyrics node feeds several Dials. Update the shared lyrics?")))return false
        const original=active()==="plain"?lastValue:node.properties.lyricPair?.other??strip(lastValue)
        commitText(text,{mode:"tagged",other:original})
        return true
    },focus(dial,compose){
        selected=dial;syncContext(true)
        const bounds=host.getBoundingClientRect()
        if(bounds.left<0||bounds.top<0||bounds.right>innerWidth||bounds.bottom>innerHeight)
            app.canvas.centerOnNode?.(node)
        if(compose)ai.compose()
        else box.focus({preventScroll:true})
    }})
    const widget=node.addDOMWidget("lyrics_sheet","ACE_LYRICS_SHEET",host,{
        serialize:false,hideOnZoom:false,getHeight:()=>405,getMinHeight:()=>405,onDraw:w=>{w.width=undefined}
    })
    widget.serialize=widget.options.serialize=false
    node.setSize([480,790])
    if(node.graph)start()
}

app.registerExtension({
    name:"ukr8.AceMusicLyrics",
    beforeRegisterNodeDef(type,def){
        if(def.name!==lyricsType)return
        const created=type.prototype.onNodeCreated
        type.prototype.onNodeCreated=function(...args){
            const result=created?.apply(this,args)
            install(this)
            return result
        }
    }
})
