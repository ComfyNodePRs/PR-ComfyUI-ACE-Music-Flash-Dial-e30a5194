import {drawSong} from "./draw_song.js"
import {playingEditor} from "./playing_editor.js"
import {compilePlaying} from "./performance.js"
import {formLibrary} from "./form_library.js"
import {retag,tagName,shiftEdge,editRange} from "./arrange.js"
import {listen,listenStyle} from "./listen.js"
import {vocalFit,sections,profilesFor,propose,block,resetProfile,exportText,distribute,resize,unit,sum,goal,phraseBars} from "./structure.js"

const css=`
#formLibrary{gap:6px;padding:8px 10px;background:#1d3332;border:1px solid #39635b;border-radius:8px;margin-top:9px}
#formLibrary strong{color:#9deed8;font-size:13px}
#formLibrary button,#formLibrary select,#formLibrary input[type=text]{font-size:13px;padding:4px 8px;min-height:30px}
#formLibrary #forms{min-width:130px;flex:1}
#formLibrary #fitMode{max-width:152px}
#formLibrary #loadForm:not(:disabled){background:#295246;border-color:#4d9282;color:#adf8e1}
#formManager{width:100%;padding-top:5px}
#formName{width:165px}
#formStatus{color:#ffdc97}
#formStatus:empty{display:none}

#palette{margin-top:10px;gap:4px}
#palette button,#rangeTools button,#moreTags{font-size:12px;padding:0 7px;height:28px;touch-action:none}
#moreTags{max-width:118px;flex:auto}
#context{position:fixed;z-index:12;background:#202630;padding:7px;display:grid;gap:3px;border-radius:9px;border:1px solid #647287;box-shadow:0 8px 35px #0009;max-height:70vh;overflow:auto}
#context button{text-align:left;padding:4px 10px}
#rangeTools{gap:5px}
#timelineTrack{position:relative}
#rangeMark,#dropMark{position:absolute;top:0;bottom:0;pointer-events:none;z-index:4;min-width:3px;display:grid;place-items:center;background:#72e2c125;border:2px solid #72e2c1;border-radius:6px}
#dropMark{background:#121a26cc;border-color:currentColor;font-weight:bold}
#rule{touch-action:none;cursor:crosshair;user-select:none}
.part .edge.left{left:0;right:auto;justify-content:start;padding:0 0 0 3px}
#blocks.rangeActive .chosen{outline:none}
#blocks .part{flex-basis:0;box-sizing:border-box;margin:0;padding:0;min-width:0;outline-offset:-2px}

:host{display:block;min-width:0;color:#eef1f6;font:14px/1.5 "Segoe UI","Yu Gothic UI",Meiryo,sans-serif;--mint:#72e2c1;--muted:#b4bdcc;--edge:#434b58;--bg:#191e26;color-scheme:dark}
*{box-sizing:border-box}
button,select,input,textarea{font:inherit;color:inherit;min-width:0;border:1px solid var(--edge);border-radius:7px;background:var(--bg);padding:6px 9px}
button{cursor:pointer;background:#323843;white-space:nowrap;font-weight:600}
button:hover:not(:disabled),select:hover{border-color:var(--mint)}
button:disabled{opacity:.42;cursor:default}
button:focus-visible,textarea:focus,input:focus,select:focus{outline:2px solid var(--mint)}
button.primary{background:var(--mint);color:#0e302b;border-color:transparent}
small,label{color:var(--muted);font-size:12px}
button.flat{padding:5px;background:transparent;color:var(--mint);border-color:transparent}
.flex{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.push{margin-left:auto}
.grow{flex:1;min-width:0}
#style{max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:#bac5d5}
.tools{margin-top:10px}
.tools label{display:flex;align-items:center;gap:5px}
.tools input,.tools select{font-size:14px;color:white}
.tools input{width:72px}
#profile{max-width:195px}
.box{margin:8px 0;background:var(--bg);border:1px solid #394250;border-radius:10px;padding:12px}
.scroll{overflow-x:auto;scrollbar-width:thin;padding:5px 4px 10px}
.num{font-variant-numeric:tabular-nums}
#total{font-size:21px;letter-spacing:.02em}
#rule{position:relative;height:32px;font-size:11px;color:#a8b3c4;border-bottom:1px solid #495260;margin-bottom:10px}
#rule span{position:absolute;top:3px;white-space:nowrap}
#rule span:after{content:"";display:block;width:1px;height:7px;margin-top:4px;background:#546074}
#rule span:last-child{right:0}
#rule span:last-child:after{margin-left:auto}
#blocks{display:flex;position:relative;user-select:none;touch-action:none}
.part{border-radius:8px;position:relative;display:grid;align-content:center;gap:5px;padding:0 3px;white-space:nowrap;min-width:0;margin:0 2px;height:68px;cursor:grab;text-align:center;background:color-mix(in srgb,var(--c) 17%,#151a22);color:var(--c);border:1px solid color-mix(in srgb,var(--c) 38%,#182332);border-top:4px solid var(--c)}
.part.chosen{outline:2px solid var(--c);outline-offset:1px;background:color-mix(in srgb,var(--c) 31%,#151a22)}
.part b,.part small{overflow:hidden;text-overflow:ellipsis;display:block}
.part small{color:#e6eaf4;font-weight:400}
.edge{position:absolute;right:0;top:0;bottom:0;width:15px;cursor:ew-resize;display:grid;align-items:center;justify-content:end;padding-right:3px}
.edge:after{content:"";width:2px;height:21px;background:currentColor;opacity:.65;border-radius:2px}
.pin{position:absolute;left:5px;top:2px;font-size:10px}
.marker{position:absolute;background:#fff;width:3px;border-radius:2px;top:-5px;height:78px;z-index:3;pointer-events:none}
.check{display:flex;align-items:center;gap:3px;color:#dae3f0;font-size:13px;cursor:pointer}
input[type=checkbox]{accent-color:var(--mint);width:16px;height:16px}
.focus{display:grid;grid-template-columns:340px 1fr;gap:20px}
.edit{display:grid;gap:10px;align-content:start}
.edit select{flex:1}.edit input{width:62px;text-align:center;padding:6px 2px}
#dot{display:inline-block;width:10px;height:10px;border-radius:3px}
.edit .flex{gap:5px}
#text{width:100%;height:108px;resize:vertical;font-size:15px;line-height:1.55;margin-top:7px}
:host(.expanded){display:flex;flex-direction:column;min-height:100%}
:host(.expanded) .focus{flex:1}
:host(.expanded) .focus>div:last-child{display:flex;flex-direction:column}
:host(.expanded) #text{flex:1 0 108px;min-height:108px}
footer{border-top:1px solid var(--edge);padding:7px 0;position:sticky;bottom:-15px;z-index:6;background:#262931}
#msg{margin:9px 0;font-size:12px;min-height:18px;color:#c3cddd}
#auto,button.active{background:#203e36;border-color:#3a665b;color:var(--mint)}
.tabs button{font-size:12px;padding:4px 9px}
#feedback,#alert{color:#ffcf8a;font-size:12px}
.ghost{position:fixed;opacity:.94;pointer-events:none;z-index:6;transform:translate(-50%,-70%);box-shadow:0 6px 18px #0008}
@media(max-width:815px){.focus{grid-template-columns:1fr;gap:12px}.edit{gap:7px}.box{padding:8px}#text{height:115px}}
[hidden]{display:none!important}
`
const clock=t=>Math.floor(Math.round(t)/60)+":"+String(Math.round(t)%60).padStart(2,"0")

export function timeline({D,P,T,drawNow=false,catalog=[],openDialog,openScore,take,autoOpen,c,words,preset,wire,muted,externalCaption,apply}){
    if(autoOpen){
        c=take.config
        words=take.lyrics??""
        muted=c.inst||c.delivery==="bed"
        wire=null
        preset=undefined
    }
    openDialog(autoOpen?T("タイムライン ／ 区間試聴","Timeline / Audition"):T("タイムライン ／ 楽曲構成","Timeline / Arrangement"))
    const host=document.createElement("section")
    P.append(host)
    const root=host.attachShadow({mode:"open"})
    const $=id=>root.getElementById(id)
    const set=(id,text)=>$(id).textContent=text
    const on=(id,fn)=>$(id).onclick=fn
    root.innerHTML=`<style>${css}${listenStyle}</style>
    <div class="flex"><span id="style"></span><small id="badge"></small><label class="push">${T("構成を送る","Send form to")} <select id="link">
    <option value="both">Caption ＋ Plan</option><option value="caption">${T("Captionのみ","Caption only")}</option><option value="off">OFF</option></select></label>
    <select id="policy" aria-label="${T("構成の反映","Form control")}" title="${T("おまかせは従来の指示。バランスはABCを最大1回、構成優先は最大2回再生成します。","Auto keeps legacy guidance. Balanced retries ABC once, Strict up to twice.")}">
    <option value="auto">${T("おまかせ","Auto")}</option><option value="balanced">${T("バランス","Balanced")}</option><option value="strict">${T("構成優先","Strict")}</option></select>
    <label title="${T("自動は長い間奏の末尾を残します。厳密は構成が合わない場合、生成ABCを最大2回再試行します。OFFは直接補正だけを止めます。","Auto keeps the end of long breaks. Strict allows two retries on generated scores. Off disables trimming only.")}">${T("ABC小節補正","ABC bars")} <select id="barMode"><option value="auto">${T("自動","Auto")}</option><option value="off">OFF</option><option value="strict">${T("厳密","Strict")}</option>
    <option value="preserve">${T("旋律を優先","Preserve melody")}</option><option value="timeline">${T("タイムラインを優先","Follow timeline")}</option></select></label>
    <label id="trimLabel"><input type="checkbox" id="trimFixed"> ${T("固定ABCも補正","Include fixed ABC")}</label>
    <button id="score">${T("Plan・ABC を編集","Edit Plan / ABC")}</button></div>
    <div id="formLibrary" class="flex" hidden></div>
    <div id="drawBar" class="flex" style="margin-top:7px" hidden><strong>${T("フルオート","Surprise me")}</strong>
    <select id="scope" title="${T("幅広くでは、離れたジャンルの楽器やリズムも一つだけ混ぜます。","Explore all can borrow one instrument or rhythm from a distant genre.")}" aria-label="${T("抽選の範囲","Range")}"><option value="stay">${T("今のスタイル","Current style")}</option><option value="family">${T("同系統","Same genre")}</option><option value="near">${T("近いジャンル","Related genres")}</option><option value="wide">${T("幅広く","Explore all")}</option></select>
    <button id="rollSong" style="color:#e1caff"></button><small id="drawInfo" class="grow" style="min-width:180px"></small></div>
    <div class="flex tools"><label>${T("配分","Bar allocation")} <select id="profile"></select></label>
    <label>BPM <input id="bpm" type="number" min="1" max="999"></label>
    <select id="meter" aria-label="${T("拍子","Meter")}"><option>4/4</option><option>3/4</option></select>
    <label>${T("目標","Target")} <input id="limit" type="number" min="0.08" max="600" step="0.04">s</label>
    <button class="push" id="auto">✦ ${T("自動で割り振る","Auto-fit")}</button>
    <button id="undo" title="${T("元に戻す","Undo")}">↶</button><button id="redo" title="${T("やり直す","Redo")}">↷</button></div>
    <div class="flex" id="palette"><select id="moreTags" aria-label="${T("タグを変更","Change tag")}"><option value="">${T("その他…","More…")}</option></select></div>
    <div id="context" hidden></div>
    <div class="box"><div class="flex"><b>${T("構成案","Structure")}</b><span class="num" id="total"></span><small id="bars"></small><span id="feedback"></span>
    <label class="push check"><input type="checkbox" id="fit">${T("目標時間を保つ","Keep target length")}</label></div>
    <div class="scroll" id="scroll"><div id="lane"><div id="rule"></div><div id="timelineTrack"><div id="blocks"></div><div id="playingLanes"></div><div id="rangeMark" hidden></div><div id="dropMark" hidden></div></div>
    <div id="wave" hidden><canvas id="peaks" width="2048" height="164"></canvas><div id="regions"></div><div id="cursor"></div></div></div></div>
    <div class="flex" id="rangeTools"><small id="rangeInfo"></small><button id="split">${T("分割","Split")}</button><button id="merge">${T("結合","Merge")}</button><button id="clearRange">${T("選択解除","Deselect")}</button><button id="zoomOut" class="push">−</button><small id="zoom">100%</small><button id="zoomIn">＋</button></div>
    <details id="playing" hidden></details><div id="listen" class="flex"></div>
    <div class="flex"><small>${T("タグを中央に置くと変更、境界に置くと挿入。右クリックで詳細","Drop on a section to replace, on a boundary to insert. Right-click for options.")}</small>
    <button class="push flat" id="add">＋ ${T("区間を追加","Add section")}</button></div></div>
    <div class="focus"><div class="edit"><div class="flex"><i id="dot"></i><b id="chosen"></b><small id="timing" class="push num"></small></div>
    <div class="flex"><select id="type" aria-label="${T("区間の種類","Section type")}"></select>
    <button id="minus" title="${T("1小節短く","One bar shorter")}">−</button>
    <input id="length" type="number" min="1" max="10000" aria-label="${T("小節数","Bars")}"><small>${T("小節","bars")}</small>
    <button id="plus" title="${T("1小節長く","One bar longer")}">＋</button></div>
    <div class="flex"><button id="prev" title="${T("前へ","Earlier")}">←</button><button id="next" title="${T("後ろへ","Later")}">→</button>
    <button id="duplicate">${T("複製","Duplicate")}</button><button id="del">${T("削除","Delete")}</button><button id="lock" class="flat push"></button></div><small id="help"></small></div>
    <div style="min-width:0"><div class="flex"><b>${T("歌詞","Lyrics")}</b><small id="dest"></small>
    <div class="tabs push"><button id="single">${T("選択区間","Selection")}</button> <button id="all">${T("全体を確認","Full text")}</button></div></div>
    <textarea id="text" aria-label="${T("区間の歌詞","Section lyrics")}" spellcheck="false"></textarea></div></div>
    <div id="msg" role="status"></div><div id="alert" role="alert"></div>
    <footer class="flex"><button class="flat" id="revert">${T("開いた時点に戻す","Reset edits")}</button>
    <button class="flat" id="original">${T("原文を復元","Restore original")}</button>
    <button id="fitLyrics" hidden></button><small class="grow">${T("小節数と区切りは目安です。","Section timings are estimates.")}</small>
    <button id="cancel">${T("キャンセル","Cancel")}</button><button class="primary" id="apply"></button></footer>`
    const layout=document.createElement("style")
    layout.textContent=`
        #modal{width:min(984px,96vw);max-height:96vh}
        #panel{max-height:calc(96vh - 64px);grid-template-columns:minmax(0,1fr)}
        #title{display:flex;align-items:center;flex:1;gap:8px}
        #timelineSize{flex:none;width:33px}
        #modal[open]:has(#panel>section.expanded){
            width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;
            margin:0;border-radius:0;display:grid;grid-template-rows:auto minmax(0,1fr);overflow:hidden
        }
        #panel:has(>section.expanded){max-height:none;grid-template-rows:minmax(min-content,1fr)}
    `
    P.append(layout)
    // openDialog replaces the title and panel together, including when switching to Plan / ABC.
    const sizeButton=document.createElement("button")
    sizeButton.id="timelineSize"
    sizeButton.type="button"
    sizeButton.className="flat right"
    D.querySelector("#title").append(sizeButton)
    function showSize(expanded){
        const label=expanded?T("元のサイズに戻す","Restore window"):T("最大化","Maximize")
        sizeButton.title=label
        sizeButton.setAttribute("aria-label",label)
        const icon=expanded?"M6 6V3H17V14H14 M3 6H14V17H3Z":"M3 3H17V17H3Z"
        sizeButton.innerHTML=`<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="${icon}"/></svg>`
    }
    showSize(false)
    let viewCenter=.5
    sizeButton.onclick=()=>{
        const scroll=$("scroll")
        if(scroll.scrollWidth>scroll.clientWidth)viewCenter=(scroll.scrollLeft+scroll.clientWidth/2)/scroll.scrollWidth
        showSize(host.classList.toggle("expanded"))
        scroll.scrollLeft=viewCenter*scroll.scrollWidth-scroll.clientWidth/2
    }
    const name=p=>tagName(p.kind)
    for(const k of Object.keys(sections)){
        const opt=new Option(tagName(k),k);opt.title=T(sections[k][0],k);$("type").add(opt)
    }
    for(const [id,text] of profilesFor(T))$("profile").add(new Option(text,id))
    set("style",preset?T(preset.label.ja,preset.label.en):c.style)
    $("style").title=$("style").textContent
    const blocked=c.replay||c.retake?T("再合成・Retakeを解除してから編集してください。","Exit replay or retake before applying."):
        !muted&&wire?.pending?T("LyricsのAI候補を確定するか閉じてください。","Accept or close the Lyrics draft first."):
        words===undefined?T("外部歌詞は実行時に確定するため編集できません。","External lyrics are unavailable until execution."):""
    const raw=words??""
    let s=propose(c,raw,preset),whole=false,drag,serial=0
    if(autoOpen){
        const saved=c.structure
        if(saved?.parts?.length&&saved.parts.every(p=>Object.hasOwn(sections,p.kind)&&Number.isSafeInteger(p.bars)&&p.bars>0)&&Number.isFinite(unit(saved))&&unit(saved)>0){
            s.parts=structuredClone(saved.parts)
            s.meter=saved.meter;s.bpm=saved.bpm;s.sel=0
        }
        for(const el of root.querySelectorAll("#palette,#rangeTools,.focus,#msg,#alert,.box>.flex:last-child,footer>*:not(#cancel)"))el.hidden=true
        $("style").parentElement.hidden=$("profile").parentElement.parentElement.hidden=true
        $("fit").parentElement.hidden=true
        $("total").previousElementSibling.textContent=saved?.parts?.length?T("生成時の構成","Saved form"):T("構成の目安","Estimated form")
        set("cancel",T("閉じる","Close"))
    }
    const priorForm=!externalCaption&&c.locked&&c.caption?.match(/ Song form in order: \d+ bars? [a-z -]+(?:, then \d+ bars? [a-z -]+)*\.(?: Lead vocals enter (?:after just \d+ bars|on the first beat)\. Sing all lyrics in order, finishing by bar \d+\.(?: Begin the last vocal section at bar \d+\. Keep instrumental fills within their allotted bars\.)?)?(?: Performance cues: [^\r\n]*)?$/)?.[0]
    s.link=c.locked&&!priorForm&&!c.structure?.includeHeld?"off":c.structure?.link??"both"
    s.policy=c.structure?.policy??(c.params.abc?"balanced":"auto")
    s.barMode=c.structure?.barMode??"auto"
    const canDraw=!autoOpen&&!blocked&&!externalCaption&&(!c.delivery||c.delivery==="song")&&catalog.length
    $("drawBar").hidden=!canDraw
    $("scope").value=s.draw?.scope||c.structure?.drawInfo?.scope||"near"
    $("scope").disabled=!!c.locked
    $("scope").onchange=()=>set("rollSong",T("⚄ 抽選","⚄ Draw"))
    on("rollSong",()=>{
        if(!canDraw)return
        const seed=crypto.getRandomValues(new Uint32Array(1))[0]
        const draft=drawSong(s,c,catalog,$("scope").value,seed)
        change(()=>{
            s=draft;whole=false
            for(const p of s.parts)if(!p.id)p.id=++serial
        })
    })
    s.trimFixed=!!c.abcFixed&&c.structure?.trimFixed===true
    $("barMode").onchange=()=>change(()=>s.barMode=$("barMode").value)
    $("trimFixed").onchange=()=>change(()=>s.trimFixed=$("trimFixed").checked)
    $("policy").onchange=()=>change(()=>s.policy=$("policy").value)
    $("link").disabled=!!externalCaption
    $("link").onchange=()=>change(()=>s.link=$("link").value)
    const undo=[],redo=[]
    for(const p of s.parts)p.id=++serial
    const original=structuredClone(s)
    const source=c.structure?.output===raw?c.structure.original??raw:raw
    const current=()=>s.parts[s.sel]
    const barText=n=>n+T("小節",n===1?" bar":" bars")
    const label=(p,list=s.parts,index=list.indexOf(p))=>name(p)+(p.kind==="Verse"?" "+list.slice(0,index+1).filter(b=>b.kind==="Verse").length:"")
    const result=()=>muted||(!raw.trim()&&!s.parts.some(p=>p.text.trim()))?raw:exportText(s.parts)
    const isLocal=!wire||!wire.sheet
    set("dest",muted?T("インスト","Instrumental"):wire?.sheet?"Lyrics #"+wire.id:wire?T("外部 → 内部コピー","External → local copy"):T("このノード","This node"))
    $("original").hidden=autoOpen||muted||!isLocal||source===raw
    set("apply",muted||!raw.trim()?T("構成を保存","Save structure"):wire?.sheet?T("Lyrics に反映","Apply to Lyrics"):T("このノードに反映","Apply to Dial"))
    function syncText(){
        $("text").readOnly=whole||muted
        $("text").value=whole?exportText(s.parts):current().text
        $("text").placeholder=muted?T("インスト中。元の歌詞は保持します。","Instrumental. Original lyrics are kept."):T("歌なしの区間。歌詞を入力できます。","No words. Type lyrics here.")
        $("all").classList.toggle("active",whole)
        $("single").classList.toggle("active",!whole)
    }
    let selection=null,zoom=1,point=0,lastPress
    const palette=$("palette"),menu=$("context"),lane=$("blocks"),ruler=$("rule")
    const startBar=i=>sum(s.parts.slice(0,i))
    const atBar=x=>{
        const r=lane.getBoundingClientRect(),n=sum(s.parts)
        return Math.min(n,Math.max(0,Math.round((x-r.left)*n/r.width)))
    }
    function showRange(){
        const mark=$("rangeMark")
        mark.hidden=!selection
        $("blocks").classList.toggle("rangeActive",!!selection)
        root.querySelector(".focus").inert=!!selection
        root.querySelector(".focus").style.opacity=selection?".45":""
        $("clearRange").disabled=!selection
        if(selection){
            mark.style.left=selection[0]/sum(s.parts)*100+"%"
            mark.style.width=(selection[1]-selection[0])/sum(s.parts)*100+"%"
        }
        set("rangeInfo",selection?T("選択 ","Selected ")+(selection[0]+1)+"–"+selection[1]+T("小節 · タグを選んで変更"," bars · Choose a tag to replace"):T("目盛りをドラッグして範囲選択","Drag the ruler to select bars"))
        $("merge").disabled=!selection
        $("split").disabled=!selection&&current().bars<2
    }
    function transform(action,kind,range=selection){
        const draft=structuredClone(s)
        if(!editRange(draft,range,action,()=>++serial,kind)){
            set("alert",T("長さの固定を解除してください。","Unlock the section length first."));return
        }
        change(()=>{s=draft;s.changed=true;whole=false},T("歌詞は行単位で配分しました。","Lyrics distributed by line."))
    }
    function replace(kind){
        if(selection)transform("replace",kind)
        else change(()=>retag(current(),kind))
    }
    function splitHere(at){
        if(selection)return transform("split")
        const left=startBar(s.sel),right=left+current().bars
        if(current().bars<2)return
        const n=at>left&&at<right?at:Math.floor((left+right)/2)
        transform("split",null,[n,n])
    }
    function markRange(a,b){
        selection=a===b?null:[Math.min(a,b),Math.max(a,b)]
        showRange()
    }
    if(!autoOpen){
        ruler.onpointerdown=e=>{
            if(e.button!==0)return
            e.preventDefault();point=atBar(e.clientX)
            ruler.setPointerCapture(e.pointerId);markRange(point,point)
        }
        ruler.onpointermove=e=>{if(ruler.hasPointerCapture(e.pointerId))markRange(point,atBar(e.clientX))}
        ruler.onpointerup=e=>{if(ruler.hasPointerCapture(e.pointerId))markRange(point,atBar(e.clientX))}
        on("split",()=>splitHere())
        on("merge",()=>transform("merge"))
        on("clearRange",()=>{selection=null;showRange()})
        const scale=delta=>{
            const scroll=$("scroll"),mid=(scroll.scrollLeft+scroll.clientWidth/2)/scroll.scrollWidth
            zoom=Math.max(1,Math.min(5,zoom+delta))
            set("zoom",Math.round(100*zoom)+"%");buildLane();drawAudio()
            scroll.scrollLeft=mid*scroll.scrollWidth-scroll.clientWidth/2
        }
        on("zoomIn",()=>scale(.5));on("zoomOut",()=>scale(-.5))
        $("scroll").addEventListener("wheel",e=>{
            if(!e.ctrlKey&&!e.metaKey)return
            e.preventDefault();e.stopPropagation();scale(e.deltaY<0 ? .5 : -.5)
        },{passive:false})
        const more=$("moreTags")
        const help=k=>T(sections[k][0],"Section")+" · "+tagName(k)
        for(const k of Object.keys(sections)){const opt=new Option(tagName(k),k);opt.title=help(k);more.add(opt)}
        more.onchange=()=>{if(more.value)replace(more.value);more.value=""}
        for(const k of ["Intro","Verse","Pre-Chorus","Chorus","Bridge","Drop","Solo","Guitar Solo","Outro"]){
            const b=document.createElement("button")
            b.textContent=tagName(k);b.style.color=sections[k][1];b.title=help(k)+T(" · クリックで変更、境界にドラッグで挿入"," · Click to replace, drag to a boundary to insert")
            palette.insertBefore(b,more)
            b.onclick=e=>{if(!e.detail)replace(k)}
            let target
            b.onpointerdown=e=>{
                if(e.button!==0)return
                e.preventDefault();b.setPointerCapture(e.pointerId);target={x:e.clientX,y:e.clientY,mode:"click"}
            }
            b.onpointermove=e=>{
                if(!target||!b.hasPointerCapture(e.pointerId)||Math.hypot(e.clientX-target.x,e.clientY-target.y)<4)return
                const box=lane.getBoundingClientRect(),preview=$("dropMark")
                target.mode="cancel";preview.hidden=true
                if(e.clientY<box.top||e.clientY>box.bottom||e.clientX<box.left||e.clientX>box.right)return
                const x=e.clientX-box.left,n=sum(s.parts),bar=x*n/box.width
                let endBar=0
                const i=s.parts.findIndex(p=>(endBar+=p.bars)>=bar)
                if(i<0)return
                const a=startBar(i),end=startBar(i+1),edge=bar-a<end-bar?i:i+1
                const insert=Math.abs(bar-startBar(edge))*box.width/n<9
                const range=selection&&bar>=selection[0]&&bar<selection[1]
                target.mode=range?"range":insert?"insert":"replace";target.i=insert?edge:i
                const [lo,hi]=range?selection:insert?[startBar(edge),startBar(edge)]:[a,end]
                preview.hidden=false;preview.style.left=lo/n*100+"%";preview.style.width=(hi-lo)/n*100+"%"
                preview.style.color=sections[k][1];preview.textContent=insert&&!range?"+":tagName(k)
            }
            b.onpointercancel=()=>{target=null;$("dropMark").hidden=true}
            b.onpointerup=()=>{
                const dest=target;b.onpointercancel()
                if(!dest||dest.mode==="cancel")return
                if(dest.mode==="click"||dest.mode==="range")replace(k)
                else if(dest.mode==="insert")change(()=>{s.sel=dest.i-1;insert(block(k))})
                else change(()=>{s.sel=dest.i;whole=false;retag(current(),k)})
            }
        }
        root.addEventListener("pointerdown",e=>{if(!menu.contains(e.target))menu.hidden=true})
        root.addEventListener("keydown",e=>{
            if(e.key==="Escape"&&(!menu.hidden||selection)){
                e.preventDefault();menu.hidden=true;selection=null;showRange()
            }
        })
        lane.oncontextmenu=e=>{
            e.preventDefault();e.stopPropagation()
            const i=[...lane.children].indexOf(e.target.closest(".part"))
            if(i<0)return
            const at=atBar(e.clientX)
            if(selection&&(at<selection[0]||at>selection[1]))selection=null
            s.sel=i;whole=false;render()
            menu.replaceChildren()
            const items=$("type").cloneNode(true);items.id="menuType";items.value=current().kind
            items.onchange=()=>{menu.hidden=true;replace(items.value)}
            menu.append(items)
            function action(title,fn,disabled=false){
                const b=document.createElement("button")
                b.textContent=title;b.disabled=disabled
                b.onclick=()=>{menu.hidden=true;fn()};menu.append(b)
            }
            if(!$("wave").hidden&&$("regions").children[i]?.tagName==="BUTTON"){
                action(T("区間を試聴","Play section"),()=>$("regions").children[i].click())
            }
            action(T("ここで分割","Split here"),()=>splitHere(at),!selection&&current().bars<2)
            action(T("選択範囲を結合","Merge selection"),()=>transform("merge"),!selection)
            if(!selection)action(T("前に挿入","Insert before"),()=>change(()=>{s.sel--;insert(block("Instrumental"))}))
            if(!selection)for(const id of ["add","duplicate","lock","del"])action($(id).textContent,()=>$(id).click(),$(id).disabled)
            menu.hidden=false
            const bounds=D.getBoundingClientRect()
            menu.style.left=Math.max(bounds.left+6,Math.min(e.clientX,bounds.right-menu.offsetWidth-8))+"px"
            menu.style.top=Math.max(bounds.top+6,Math.min(e.clientY,bounds.bottom-menu.offsetHeight-8))+"px"
        }
    }
    function buildLane(){
        const lane=$("lane"),line=$("blocks"),rule=$("rule"),len=sum(s.parts),seconds=len*unit(s)
        const width=Math.max(...s.parts.map(p=>len*(label(p).length>5?84:55)/p.bars))
        lane.style.width=zoom*100+"%"
        lane.style.minWidth=Math.max(580,s.parts.length*62,Math.min(2400,width))*zoom+"px"
        rule.replaceChildren();line.replaceChildren()
        const ticks=Math.min(8,Math.max(2,Math.round(seconds/15)))
        for(let i=0;i<=ticks;i++){
            const t=document.createElement("span")
            t.textContent=clock(seconds*i/ticks)
            if(i<ticks)t.style.left=i/ticks*100+"%"
            rule.append(t)
        }
        s.parts.forEach((p,i)=>{
            const el=document.createElement("button")
            el.className="part"+(!autoOpen&&p===current()?" chosen":"")
            el.style.setProperty("--c",sections[p.kind][1])
            el.style.flex=p.bars+" 0 0"
            el.innerHTML='<b></b><small></small><span class="edge"></span>'
            el.firstChild.textContent=label(p)
            el.children[1].textContent=barText(p.bars)
            el.title=T(sections[p.kind][0]+" · ","")+(p.tag||p.kind)+" · "+clock(p.bars*unit(s))+(p.lock?T(" · 固定"," · Locked"):"")
            el.lastChild.title=T("左右にドラッグして伸縮","Drag to resize")
            if(p.lock){el.lastChild.hidden=true;el.insertAdjacentHTML("beforeend",'<span class="pin">◆</span>')}
            if(autoOpen){
                el.querySelector(".edge").hidden=true
                el.style.cursor="pointer"
                el.onclick=()=>$("regions").querySelectorAll("button")[i]?.click()
                line.append(el)
                return
            }
            if(i&&!p.lock&&!s.parts[i-1].lock)el.insertAdjacentHTML("beforeend",'<span class="edge left"></span>')
            el.onpointerdown=e=>start(e,i)
            el.onclick=e=>{if(!e.detail){s.sel=i;whole=false;render();line.children[i].focus()}}
            line.append(el)
        })
    }
    const duration=()=>s.fit?s.limit:Math.round(sum(s.parts)*unit(s)*25)/25
    const useScore=()=>!externalCaption&&s.link!=="off"&&["timeline","preserve"].includes(s.barMode)
    function warn(){
        if(!muted&&!raw.trim())set("apply",result()?T("歌詞を反映","Apply lyrics"):T("構成を保存","Save structure"))
        const notes=[]
        if(externalCaption)notes.push(T("外部Captionを優先し、構成は追記しません。","External caption takes priority. No form added."))
        else if(c.locked&&s.link!=="off")notes.push(T("保持したCaptionには生成時だけ構成を追記します。","Form is appended to the held caption only at run time."))
        const tooLong=duration()>600||duration()<.08
        const overflow=s.fit&&sum(s.parts)!==goal(s)
        const invalid=s.bpm>999||s.bpm<1
        $("apply").disabled=!!blocked||tooLong||overflow||invalid
        if(blocked)notes.push(blocked)
        if(tooLong||invalid)notes.push(T("上限は0.08〜600秒、編集用BPMは1〜999です。","Use 0.08–600 s and 1–999 BPM."))
        if(overflow)notes.push(T("固定を解除するか、目標時間を延ばしてください。","Unlock sections or increase target length."))
        if(!muted&&wire&&!wire.sheet)notes.push(T("変更した歌詞はDialの内部にコピーし、配線と外部原文は残します。","Edited lyrics use a local copy. The wire and source remain intact."))
        if(c.planFixed)notes.push(c.followCaption?T("固定Planの曲調もCaptionに追従します。","Fixed Plan follows Caption."):T("固定Planの曲調は維持します。","Fixed Plan keeps its caption."))
        if(useScore()&&!c.abcFixed)notes.push(s.barMode==="preserve"?T("ABCをON。旋律やコードの変更が必要な場合は元の楽譜を維持します。","Enables ABC. Keep the original if melody or chord edits are needed."):
            T("ABCをON。歌の音の長さを調整し、必要に応じ小節を省略・反復します。原譜は生成結果に残ります。","Enables ABC. Note lengths may change and bars may be removed or repeated. Review the original in Results."))
        if(s.draw)notes.push(T("抽選Seedを固定。反映前は↶で取り消せます。","Seed fixed for this draw. Undo before applying."))
        if(!externalCaption&&s.link!=="off"&&!useScore()&&!c.params.abc&&s.policy!=="auto")notes.push(T("ABCがOFFのため、歌い出しの指示だけを追加します。前奏が長くなる場合は「おまかせ」をお試しください。","ABC is off. Only timing instructions apply. Try Auto if the intro runs long."))
        if(c.abcFixed&&!(s.trimFixed&&s.barMode!=="off"&&s.link!=="off"&&!externalCaption))notes.push(T("固定ABCは維持します。","Fixed ABC stays unchanged."))
        const fit=vocalFit(s)
        $("fitLyrics").hidden=muted||!fit.changed
        $("fitLyrics").disabled=fit.limit>600||invalid||overflow
        set("fitLyrics",T("歌詞を優先","Fit lyrics")+(fit.extra?" · "+fit.limit+" s":""))
        if(!muted&&s.parts.some(p=>phraseBars(p.text,s.meter)>p.bars))notes.push(T("歌詞が詰まる区間があります。固定した区間は調整されません。","Crowded lyrics. Locked sections will stay unchanged."))
        if(!s.fit)notes.push(T("反映後の上限 ","New cap ")+duration()+" s")
        if(c.params.mode==="Auto"||!c.bpm||c.meter==="Auto")notes.push(T("Autoのテンポ・拍子は仮の計算値です。","Auto tempo and meter are estimates."))
        if(s.parts.some(p=>p.held))notes.push(T("退避中の歌詞は歌唱タグに戻すと復元できます。","Held lyrics return when switched to a vocal tag."))
        set("alert",notes.join(" "))
    }
    function render(msg=""){
        $("barMode").value=s.barMode
        $("barMode").disabled=!!externalCaption||s.link==="off"
        const draw=s.draw
        const info=draw||(s.saved?c.structure?.drawInfo:null)
        set("rollSong",info?T("⚄ 引き直す","⚄ Reroll"):T("⚄ 抽選","⚄ Draw"))
        set("style",draw&&!c.locked?T(draw.label.ja,draw.label.en):preset?T(preset.label.ja,preset.label.en):c.style)
        $("style").title=$("style").textContent
        const accent=catalog.find(p=>p.category.id===info?.accent)?.category
        const summary=info?(c.locked?T("Caption保持","Caption held"):$("style").textContent+" × "+(accent?T(accent.ja,accent.en):info.accent))+" · Seed "+info.seed:T("曲調・演奏・展開を抽選。歌詞はそのまま。","Randomize music and performance. Keep lyrics.")
        set("drawInfo",summary)
        $("drawInfo").title=draw?.patch.base||info?.flavor||summary
        $("trimLabel").hidden=!c.abcFixed
        $("trimFixed").checked=s.trimFixed
        $("trimFixed").disabled=$("barMode").disabled||s.barMode==="off"
        $("policy").value=s.policy
        $("policy").disabled=!!externalCaption||s.link==="off"
        $("link").value=externalCaption?"off":s.link
        const p=current(),len=sum(s.parts),seconds=len*unit(s)
        for(const k of ["profile","limit","bpm","meter"])$(k).value=s[k]
        $("fit").checked=s.fit
        set("total",clock(seconds));set("bars",barText(len)+" · "+s.parts.length+T("区間"," sections"))
        const offset=Math.round((seconds-s.limit)*10)/10
        set("feedback",offset?T("目標比 ","Target ")+(offset>0?"+":"")+offset+"s":"")
        set("badge",s.changed?T("調整中","Edited"):s.saved?T("保存済み","Saved"):T("自動案","Suggested"))
        buildLane();drawAudio();showRange()
        if(autoOpen){set("feedback","");return}
        refreshPlaying();set("chosen",label(p));$("dot").style.background=sections[p.kind][1]
        const from=sum(s.parts.slice(0,s.sel))*unit(s)
        set("timing",clock(from)+" – "+clock(from+p.bars*unit(s))+" · "+Number((p.bars*unit(s)).toFixed(1))+"s")
        $("length").value=p.bars;$("type").value=p.kind
        set("lock",p.lock?T("◆ 固定中","◆ Locked"):T("長さを固定","Lock length"))
        $("lock").classList.toggle("active",p.lock)
        $("minus").disabled=p.lock||p.bars===1;$("plus").disabled=$("length").disabled=p.lock
        $("prev").disabled=!s.sel;$("next").disabled=s.sel===s.parts.length-1;$("del").disabled=s.parts.length===1
        $("undo").disabled=!undo.length;$("redo").disabled=!redo.length
        set("help",p.lock?T("自動調整でも長さは変わりません。","Length stays fixed during auto-fit."):s.fit?
            T("伸縮した分は他の固定していない区間で調整します。","Unlocked sections compensate for changes."):
            T("伸縮すると全体の長さも変わります。","Resizing changes the total length."))
        set("msg",msg||($("link").value!=="off"?T("演奏順と小節数を生成の目安として送ります。実際の演奏は前後します。","Order and bar counts guide generation. Performance may vary."):
            T("曲調に構成は追記しません。歌詞の構成タグと上限秒数は反映します。","No form added to the caption. Lyric tags and duration still apply.")))
        if(p.held)set("msg",T("元の歌詞を退避中。Verseなどに戻すと復元されます。","Lyrics held. Switch back to a vocal section to restore them."))
        syncText();warn()
    }
    function snap(){selection=null;undo.push(structuredClone(s));redo.length=0;s.changed=true}
    function change(fn,msg){
        snap();fn();render(msg)
        $("blocks").children[s.sel]?.scrollIntoView({inline:"nearest",block:"nearest"})
    }
    function report(before){
        const old=new Map(before.parts.map(p=>[p.id,p.bars]))
        return s.parts.filter(p=>old.has(p.id)&&old.get(p.id)!==p.bars).map(p=>label(p)+" "+old.get(p.id)+"→"+p.bars).join("　")
    }
    function size(n){snap();resize(s,n);render(report(undo.at(-1)))}
    function move(i){const p=s.parts.splice(s.sel,1)[0];s.parts.splice(i,0,p);s.sel=i}
    function start(e,i){
        if(e.button!==0||drag)return
        e.preventDefault()
        if(e.shiftKey){
            markRange(startBar(Math.min(s.sel,i)),startBar(Math.max(s.sel,i)+1));return
        }
        selection=null
        const now=performance.now()
        if(lastPress?.id===s.parts[i].id&&now-lastPress.time<360&&!e.ctrlKey&&!e.metaKey){
            lastPress=null;s.sel=i;whole=false;render()
            $("type").focus()
            try{$("type").showPicker?.()}catch{}
            return
        }
        lastPress=e.target.classList.contains("edge")?null:{id:s.parts[i].id,time:now}
        s.sel=i;whole=false
        drag={before:structuredClone(s),x:e.clientX,ratio:sum(s.parts)/$("blocks").clientWidth,
            copy:e.ctrlKey||e.metaKey,left:e.target.classList.contains("left"),right:e.target.classList.contains("edge"),rect:e.currentTarget.getBoundingClientRect(),idx:i,pointer:e.pointerId}
        $("blocks").setPointerCapture(e.pointerId)
        render()
    }
    $("blocks").onpointermove=e=>{
        const g=drag
        if(!g||g.pointer!==e.pointerId)return
        const dx=e.clientX-g.x
        if(!g.moved&&Math.abs(dx)<4)return
        lastPress=null;g.moved=true
        if(g.right){
            s=structuredClone(g.before)
            const step=Math.round(dx*g.ratio),edge=g.idx-(g.left?1:0)
            if(edge>=0&&edge<s.parts.length-1)shiftEdge(s.parts,edge,step)
            else resize(s,current().bars+step)
            s.changed=true
            render(report(g.before));return
        }
        const line=$("blocks"),scroll=$("scroll"),bounds=scroll.getBoundingClientRect()
        if(e.clientX<bounds.left+24)scroll.scrollLeft-=18
        if(e.clientX>bounds.right-24)scroll.scrollLeft+=18
        const r=line.getBoundingClientRect()
        if(!g.ghost){
            g.ghost=line.children[g.idx].cloneNode(true);g.ghost.classList.add("ghost")
            g.ghost.style.width=g.rect.width+"px";root.append(g.ghost)
            g.mark=document.createElement("i");g.mark.className="marker";line.append(g.mark)
        }
        g.ghost.style.left=e.clientX+"px";g.ghost.style.top=e.clientY+"px"
        const boxes=[...line.querySelectorAll("button")].map(el=>el.getBoundingClientRect())
        let k=boxes.findIndex(b=>e.clientX<b.left+b.width/2)
        if(k<0)k=boxes.length
        g.insert=k;g.to=k>g.idx?k-1:k
        g.mark.style.left=(k===boxes.length?r.width-2:boxes[k].left-r.left-2)+"px"
    }
    function end(cancel){
        const g=drag
        if(!g)return
        drag=null;g.ghost?.remove();g.mark?.remove()
        if(cancel)s=g.before
        else if(g.moved){
            undo.push(g.before);redo.length=0
            if(!g.right&&g.copy){
                const copy={...current(),lock:false}
                s.sel=(g.insert??g.idx+1)-1;insert(copy)
            }else if(!g.right)move(g.to??g.idx)
            s.changed=true
        }
        render(g.moved&&!cancel?(g.right?report(g.before):T("歌詞を含めて移動しました。","Section and lyrics moved.")):"")
    }
    $("blocks").onpointerup=()=>end(false)
    $("blocks").onlostpointercapture=$("blocks").onpointercancel=()=>end(true)
    on("plus",()=>size(current().bars+1));on("minus",()=>size(current().bars-1))
    $("length").onchange=()=>size(+$("length").value)
    on("prev",()=>change(()=>move(s.sel-1)));on("next",()=>change(()=>move(s.sel+1)))
    on("lock",()=>change(()=>current().lock=!current().lock))
    $("type").onchange=()=>replace($("type").value)
    function insert(p){
        p.id=++serial;s.parts.splice(++s.sel,0,p)
        if(s.fit)distribute(s,false,s.sel)
        whole=false
    }
    on("add",()=>change(()=>insert(block("Instrumental"))))
    on("duplicate",()=>change(()=>insert({...current(),lock:false})))
    on("del",()=>change(()=>{s.parts.splice(s.sel,1);s.sel=Math.min(s.sel,s.parts.length-1);if(s.fit)distribute(s,false)}))
    on("single",()=>{whole=false;syncText()});on("all",()=>{whole=true;syncText()})
    $("text").onfocus=()=>{$("text").dataset.start="yes"}
    $("text").oninput=()=>{
        if(whole||muted)return
        if($("text").dataset.start){snap();delete $("text").dataset.start}
        current().text=$("text").value;s.changed=true;refreshPlaying();set("badge",T("調整中","Edited"))
        $("undo").disabled=false;$("redo").disabled=true
        set("msg",T("歌詞を変更しました。「自動で割り振る」で行数に合わせて再計算できます。","Lyrics changed. Auto-fit to recalculate lengths."))
        warn()
    }
    $("fit").onchange=()=>change(()=>{s.fit=$("fit").checked;if(s.fit)distribute(s,false)})
    for(const k of ["limit","bpm","meter"])$(k).onchange=()=>{
        if(!$(k).value||!$(k).checkValidity()){$(k).value=s[k];return}
        change(()=>{s[k]=k==="meter"?$(k).value:+$(k).value;if(s.fit)distribute(s)})
    }
    $("profile").onchange=()=>change(()=>resetProfile(s,$("profile").value))
    on("fitLyrics",()=>{
        const fit=vocalFit(s)
        if(!fit.changed||fit.limit>600)return
        change(()=>{s.parts=fit.parts;s.limit=fit.limit},T("歌詞に合わせて配分しました。元に戻すには ↶ を押してください。","Refitted for vocals. Use ↶ to undo."))
    })
    on("auto",()=>change(()=>{distribute(s);s.fit=true},T("固定区間と並び順を維持して再配分しました。","Refitted lengths, preserving order and locks.")))
    on("revert",()=>{snap();s=structuredClone(original);render()})
    on("undo",()=>{selection=null;if(undo.length){redo.push(structuredClone(s));s=undo.pop();render()}})
    on("redo",()=>{selection=null;if(redo.length){undo.push(structuredClone(s));s=redo.pop();render()}})
    root.addEventListener("keydown",e=>{
        if(!e.isComposing&&(e.ctrlKey||e.metaKey)&&!["TEXTAREA","INPUT"].includes(e.target.tagName)&&["y","z"].includes(e.key)){
            e.preventDefault();$(e.shiftKey||e.key==="y"?"redo":"undo").click()
        }
    })
    on("cancel",()=>D.close())
    on("score",()=>{
        if(undo.length&&!confirm(T("未反映の構成変更を破棄してPlan・ABCを開きますか？","Discard pending structure edits and open Plan / ABC?")))return
        openScore()
    })
    function submit(next,text){
        if(autoOpen)return
        if(apply(next,text))D.close()
        else set("alert",T("変更は未反映です。歌詞・接続・AI候補を確認して開き直してください。","Not applied. Check lyrics, wiring and AI drafts, then reopen."))
    }
    on("original",()=>{
        const next={...c};delete next.structure
        if(confirm(T("保存した原文を歌詞欄に戻しますか？","Restore the original lyrics?")))submit(next,source)
    })
    on("apply",()=>{
        const output=result()
        const next={...c,...s.draw?.patch,duration:duration()}
        if(useScore()&&!c.abcFixed){
            next.params={...c.params,abc:true,abcAuto:false}
            if(!c.planFixed){
                next.bpm=s.bpm;next.meter=s.meter
                next.params.mode="Guided"
            }
        }
        if(priorForm){
            if(!confirm(T("Caption末尾の構成指定を外し、今回の連動設定を使いますか？","Remove the previous form from the caption and use the new linking setting?")))return
            next.caption=c.caption.slice(0,-priorForm.length)
        }
        if(s.bpm!==original.bpm){next.bpm=s.bpm;next.holdBpm=s.draw?!!c.holdBpm:true}
        if(s.meter!==original.meter){next.meter=s.meter;next.holdMeter=s.draw?!!c.holdMeter:true}
        const cues=compilePlaying(s,next.style)
        const playing=cues.some(x=>x.vocal||x.guitar)?{performanceCues:cues}:{}
        const drawInfo=s.draw?{scope:s.draw.scope,seed:s.draw.seed,accent:s.draw.accent,flavor:s.draw.flavor}:c.structure?.style===next.style?c.structure?.drawInfo:undefined
        next.structure={...playing,drawInfo,playing:s.playing,playTags:!!s.playTags,barMode:s.barMode,trimFixed:s.trimFixed&&s.barMode!=="off"&&s.link!=="off"&&!externalCaption,policy:s.policy,link:s.link,includeHeld:!!c.locked&&!externalCaption&&s.link!=="off",style:next.style,parts:s.parts.map(({id,...p})=>p),original:source,output,
            profile:s.profile,fit:s.fit,bpm:s.bpm,meter:s.meter,limit:next.duration,instrumental:!output.trim()||muted}
        submit(next,output)
    })
    if(!autoOpen){
        $("formLibrary").hidden=false
        formLibrary({$,T,muted,current:()=>s,load(next){
            change(()=>{
                s={...next,changed:true}
                for(const p of s.parts)p.id=++serial
                whole=false
            },T("歌詞の配分と上限秒数を確認してから反映してください。","Review lyrics and duration before applying."))
        }})
    }
    $("playing").hidden=!!autoOpen
    const refreshPlaying=autoOpen?null:playingEditor({$,T,get:()=>s,change,beginEdit:snap,genre:c.style,external:externalCaption,label,
        pick(i){selection=null;s.sel=i;whole=false;render()}})
    const drawAudio=listen({root,D,P,host,T,take,autoOpen,getForm:()=>s,label})
    render()
    if(drawNow&&canDraw)$("rollSong").click()
}
