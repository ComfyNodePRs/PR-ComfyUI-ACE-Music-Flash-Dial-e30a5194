import {appendPerformanceTags} from "./performance.js"
import { assistant } from "./assistant.js"
// A separate shadow host keeps the editor independent of canvas pan and zoom.
export function lyricsEditor(node, T, get, blocked, apply) {
    const host = document.createElement("div")
    host.className = "flash-dial-lyrics"
    const root = host.attachShadow({mode:"open"})
    root.innerHTML = `<style>
    *{box-sizing:border-box}
    :host{position:fixed;z-index:10001;width:min(470px,94vw);height:min(680px,88vh);
      min-width:min(330px,90vw);min-height:min(300px,85vh);max-width:98vw;max-height:96vh;
      display:flex;flex-direction:column;resize:both;overflow:auto;color:#eee;background:#252931;
      border:1px solid #556269;border-radius:12px;box-shadow:0 14px 40px #0008;
      font:14px/1.5 "Segoe UI","Yu Gothic UI",sans-serif;color-scheme:dark}
    header,nav,footer{display:flex;align-items:center;gap:6px;padding:10px 12px;flex-wrap:wrap}
    header{background:#223a39;cursor:move;touch-action:none;user-select:none}
    strong,small{margin-right:auto}small{color:#c4cbd4}
    button,select,textarea{font:inherit;border-radius:6px;border:1px solid #515863;color:inherit;background:#32363f;padding:4px 8px}
    button,select{cursor:pointer;font-size:13px}
    button:hover,select:hover{border-color:#67e4c0}
    button:disabled{opacity:.55}
    textarea{flex:1;min-height:90px;margin:0 12px;padding:12px;resize:none;background:#181b21;line-height:1.7;font-size:16px}
    [hidden]{display:none!important}
    section{padding:0 12px 8px;flex:none}
    .actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    #idea{margin:6px 0 2px;width:100%;min-height:56px;padding:6px 9px;font-size:14px;line-height:1.4;resize:vertical}
    summary{cursor:pointer;color:#c8dbdd;font-size:13px}
    details,.actions+.actions{margin:6px 0}
    details .actions{margin-top:5px}
    input{flex:1;min-width:120px;border-radius:6px;border:1px solid #515863;background:#181b21;color:inherit;font:inherit;padding:5px}
    #caplink{display:flex;align-items:center;gap:6px;font-size:13px;margin:6px 0}
    #caplink input{min-width:0;flex:none;accent-color:#67e4c0}
    #status{font-size:12px;color:#c4dbdf;overflow-wrap:anywhere}
    #status:not(:empty),#choices{margin-top:6px}
    [aria-pressed=true],#write[aria-expanded=true],#generate{color:#79efce;border-color:#62bda4;background:#233f39}
    #stop{color:#ffc4b4}
    footer small{flex:1 1 95px;font-size:12px}
    #apply{background:#67e4c0;color:#122821;font-weight:bold}
    </style><header><strong></strong><button id="close">×</button></header>
    <nav><button>Verse</button><button>Chorus</button><button>Bridge</button><select></select></nav>
    <small id="wired" style="padding:0 12px 6px;color:#ffcf86" hidden></small>
    <textarea spellcheck="false" aria-label="Lyrics"></textarea>
    <footer><small></small><button id="copy"></button><button id="cancel"></button><button id="apply"></button></footer>`
    const el = s => root.querySelector(s)
    const box = el("textarea"), bar = el("header"), tags = el("select")
    const ai=assistant(root,T,get,blocked,box,update)
    let original, drag, external, copied, originalLocal
    function position(x,y) {
        host.style.left = Math.max(0,Math.min(x,innerWidth-host.offsetWidth))+"px"
        host.style.top = Math.max(0,Math.min(y,innerHeight-host.offsetHeight))+"px"
    }
    const fit = () => position(host.offsetLeft,host.offsetTop)
    const resize = new ResizeObserver(fit)
    bar.onpointerdown = e => {
        if (e.target.closest("button") || e.button!==0) return
        drag=[e.clientX-host.offsetLeft,e.clientY-host.offsetTop]
        bar.setPointerCapture(e.pointerId)
    }
    bar.onpointermove=e=>{if(drag)position(e.clientX-drag[0],e.clientY-drag[1])}
    bar.onlostpointercapture=()=>{drag=null}
    function insert(tag) {
        const start=box.selectionStart
        const prefix=start && box.value[start-1]!=="\n" ? "\n" : ""
        box.setRangeText(prefix+"["+tag+"]\n",start,start,"end")
        box.focus()
        update()
    }
    for(const b of root.querySelectorAll("nav button"))b.onclick=()=>insert(b.textContent)
    for(const tag of ["","Intro","Verse 1","Verse 2","Pre-Chorus","Build-Up","Drop","Spoken","Guitar Solo","Instrumental","Final Chorus","Outro"])
        tags.add(new Option(tag,tag))
    appendPerformanceTags(tags,T)
    tags.onchange=()=>{if(tags.value)insert(tags.value);tags.value=""}
    function update(){
        if(!host.isConnected)return
        const state=get()
        const len=Array.from(box.value).length, lines=len?box.value.split("\n").length:0
        const bars=state.bpm && state.meter!=="Auto"?Math.round(state.duration*state.bpm/60/parseInt(state.meter)):0
        const draft=box.value!==original||ai.dirty()
        el("strong").textContent=(draft?T("下書き · 未反映","Draft · not applied"):T("歌詞を編集","Edit lyrics"))+" · #"+node.id
        tags.options[0].text=T("＋タグ","+ Tag")
        el("#close").title=el("#close").ariaLabel=el("#cancel").textContent=T("閉じる","Close")
        el("#wired").hidden=false
        el("#wired").textContent=state.externalLyrics?
            T("現在は外部入力です。採用するとこのノードに切り替わり、元の歌詞は残ります。","Using external lyrics. Use these lyrics switches to this node and keeps the original intact."):
            T("「この歌詞を使う」を押すまで、次回の歌詞は変わりません。","The next run keeps the current lyrics until you choose Use these lyrics.")
        el("#apply").textContent=T("この歌詞を使う","Use these lyrics")
        el("#copy").textContent=T("コピー","Copy")
        ai.sync()
        el("#copy").disabled=box.readOnly||!box.value
        if(state.externalLyrics&&!box.value.trim())el("#apply").disabled=true
        el("footer small").textContent=blocked()?T("インスト中は反映できません","Cannot apply while instrumental"):
            len+T("文字  "," chars  ")+lines+T("行  "," lines  ")+state.duration+"s"+(bars?" · "+bars+T("小節"," bars"):"")
    }
    function dispose(){
        ai.reset()
        resize.disconnect()
        window.removeEventListener("resize",fit)
        host.remove()
    }
    function close(){
        if((box.value===copied&&!box.readOnly)||(box.value===original&&!ai.dirty())||confirm(T("未反映の編集を破棄しますか？","Discard unapplied changes?")))dispose()
    }
    el("#close").onclick=el("#cancel").onclick=close
    el("#copy").onclick=async()=>{
        const value=box.value
        try{
            await navigator.clipboard.writeText(value)
            copied=value
            el("#wired").textContent=T("コピーしました。使用する歌詞は変更していません。","Copied. The selected lyrics are unchanged.")
        }catch{
            box.select()
            el("#wired").textContent=T("選択中の歌詞を Ctrl+C でコピーしてください。","Press Ctrl+C to copy the selected text.")
        }
    }
    el("#apply").onclick=()=>{
        if(blocked())return update()
        const state=get()
        if((state.lyrics!==originalLocal||state.externalLyrics!==external||
            (external&&(state.sourceLyrics??"")!==original))&&
            !confirm(T("編集中に歌詞か入力元が変わりました。この下書きを使いますか？","Lyrics or source changed while editing. Use this draft?")))return
        apply(box.value)
        dispose()
    }
    box.oninput=update
    host.onkeydown=e=>{
        e.stopPropagation()
        if(!e.isComposing&&e.key==="Escape")close()
    }
    for(const event of ["keyup","wheel","pointerdown","mousedown","paste","copy","cut","contextmenu"])
        host.addEventListener(event,e=>e.stopPropagation())
    return {update,dispose,open(anchor,compose=false){
        if(!host.isConnected){
            const state=get()
            external=state.externalLyrics
            copied=undefined
            originalLocal=state.lyrics
            original=box.value=external?(state.sourceLyrics??""):state.lyrics
            document.body.append(host)
            position(anchor.left>host.offsetWidth+32?anchor.left-host.offsetWidth-32:anchor.right+32,anchor.top-50)
            resize.observe(host)
            window.addEventListener("resize",fit)
        }
        update()
        if(compose)ai.compose();else box.focus()
    }}
}
