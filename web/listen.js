import {sections,unit,sum} from "./structure.js"
import {api} from "../../scripts/api.js"

export const listenStyle=`
#listen{margin:5px 0;gap:6px}
#listen button,#listen select{padding:4px 8px;font-size:13px}
#listen select{max-width:170px}
#source{max-width:195px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#wave{position:relative;height:82px;background:#12161e;margin:5px 0;touch-action:none}
#wave canvas{width:100%;height:100%;cursor:crosshair;display:block}
#regions{position:absolute;inset:0;pointer-events:none}
#regions button{position:absolute;top:0;pointer-events:auto;height:23px;padding:0;overflow:hidden;white-space:nowrap;display:flex;justify-content:center;font-size:12px;align-items:flex-start;border:0;border-radius:0;color:var(--tone);background:color-mix(in srgb,var(--tone) 6%,transparent);padding-top:2px}
#regions button span{overflow:hidden;text-overflow:ellipsis;max-width:calc(100% - 10px)}
#regions button:hover,#regions button.current{background:color-mix(in srgb,var(--tone) 20%,transparent);box-shadow:inset 0 -3px var(--tone)}
#regions i{position:absolute;top:0;bottom:0;width:14px;margin-left:-7px;cursor:ew-resize;pointer-events:auto;background:linear-gradient(90deg,transparent 44%,#abb7c6 44% 56%,transparent 56%)}
#regions i:after{content:"";position:absolute;bottom:1px;left:2px;width:10px;height:15px;background:#c1cddd;border-radius:3px}
#regions i:focus-visible,#regions i:hover{outline:1px solid #72e2c1}
#cursor{position:absolute;top:0;bottom:0;border-left:2px solid #ffe396;pointer-events:none}
#cursor:before{content:"";position:absolute;left:-5px;border:4px solid transparent;border-top:6px solid #ffe396}
#position{font-size:13px;color:#ffe396}
#blocks .playing{box-shadow:inset 0 -4px #ffe396}
#listenNote{white-space:normal}
`

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const time=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0")+"."+Math.floor(t*10)%10
function boundaries(parts,bar,duration){
    let t=0
    const points=[0]
    for(const p of parts.slice(0,-1)){
        t+=p.bars*bar
        if(t>=duration-.1)break
        points.push(t)
    }
    return [...points,duration]
}

// Nearby changes in level are suggestions only. Never replace the saved marks automatically.
function suggest(buffer,points){
    const x=buffer.getChannelData(0),hop=Math.round(buffer.sampleRate*.025)
    const energy=[]
    for(let i=0;i<x.length;i+=hop){
        let v=0
        for(let j=i;j<Math.min(i+hop,x.length);j+=4)v+=x[j]*x[j]
        energy.push(Math.log(v+1e-5))
    }
    const result=points.slice()
    for(let i=1;i<points.length-1;i++){
        const p=points[i],start=Math.max(p-2,(p+points[i-1])/2+.05),end=Math.min(p+2,(p+points[i+1])/2-.05)
        let best=.5
        for(let j=Math.max(8,Math.ceil(start*40));j<Math.min(energy.length-8,end*40);j++){
            let delta=0
            for(let k=0;k<8;k++)delta+=energy[j+k]-energy[j-1-k]
            const score=Math.abs(delta)/8-.42*Math.abs(j/40-p)
            if(score>best){best=score;result[i]=j/40}
        }
    }
    return result
}

export function listen({root,D,P,host,T,take,getForm,label,autoOpen}){
    const $=id=>root.getElementById(id)
    $("listen").innerHTML=`<button id="loadTake"></button><button id="loadFile">${T("音源を開く","Open audio")}</button>
    <input hidden type="file" id="file" accept="audio/*"><small id="source"></small>
    <div id="transport" hidden class="flex">
    <button id="play">▶</button><span class="num" id="position"></span>
    <select id="segment" aria-label="${T("試聴区間","Audition range")}"></select>
    <button id="solo">${T("区間試聴","Play section")}</button>
    <label class="check"><input type="checkbox" id="repeat">${T("リピート","Loop")}</label>
    <button id="guess">${T("境界候補","Suggest marks")}</button><button id="restoreMarks">${T("境界を戻す","Reset marks")}</button>
    </div><small id="listenNote" role="status"></small>`
    const wave=$("wave"),regions=$("regions"),canvas=$("peaks"),note=$("listenNote"),pick=$("segment")
    const play=$("play"),repeat=$("repeat")
    let ctx,buffer,source,from=0,started=0,only=false,raf,marks=[],parts=[],initial=[],key,span,request=0,abort,disposed=false,proposal=false
    const selected=()=>pick.selectedIndex
    const range=()=>only?[marks[selected()],marks[selected()+1]]:[0,buffer.duration]
    const position=()=>{
        if(!source)return from
        const [a,b]=range(),t=from+ctx.currentTime-started
        return source.loop?a+(t-a)%(b-a):Math.min(b,t)
    }
    function paint(){
        if(!buffer)return
        const t=position(),i=marks.findIndex((m,j)=>j>0&&m>t)
        $("position").textContent=time(t)+" / "+time(buffer.duration)
        $("cursor").style.left=100*t/span+"%"
        const active=i<0?marks.length-2:i-1
        for(const [j,b] of [...regions.querySelectorAll("button")].entries())b.classList.toggle("current",j===active)
        const s=getForm()
        let end=0
        for(const [j,b] of [...$("blocks").children].entries()){
            if(!s.parts[j])break
            const start=end
            end+=unit(s)*s.parts[j].bars
            b.classList.toggle("playing",t>=start&&t<end)
        }
        if(source)raf=requestAnimationFrame(paint)
    }
    function pause(){
        cancelAnimationFrame(raf)
        if(source){from=position();source.onended=null;source.stop();source.disconnect();source=null}
        play.textContent="▶"
        play.title=T("ここから全曲再生","Play from here")
    }
    function start(t,section){
        pause()
        only=section
        const [a,b]=range()
        from=t>=b-.001?a:Math.max(t,a)
        ctx.resume().catch(()=>{note.textContent=T("再生できません。","Playback unavailable.")})
        const src=source=ctx.createBufferSource()
        src.buffer=buffer;src.connect(ctx.destination)
        src.loop=only&&repeat.checked
        src.loopStart=a;src.loopEnd=b
        src.onended=()=>{
            if(source!==src)return
            cancelAnimationFrame(raf);source=null;src.disconnect();from=only?a:0
            play.textContent="▶";play.title=T("再生","Play");paint()
        }
        started=ctx.currentTime
        if(src.loop)src.start(0,from)
        else src.start(0,from,b-from)
        play.textContent="Ⅱ";play.title=T("一時停止","Pause");paint()
    }
    play.onclick=()=>source?pause():start(from,only)
    $("solo").onclick=()=>start(marks[selected()],true)
    pick.onchange=()=>{pause();only=true;from=marks[selected()];paint()}
    repeat.onchange=()=>{
        if(repeat.checked&&!only){
            pick.selectedIndex=Math.max(0,marks.findIndex(m=>m>position())-1)
            start(marks[selected()],true)
        }else if(source&&only)start(position(),true)
    }
    const at=e=>clamp((e.clientX-wave.getBoundingClientRect().left)/wave.clientWidth*span,0,buffer.duration)
    canvas.onclick=e=>{if(at(e)<buffer.duration){repeat.checked=false;start(at(e),false)}}
    function save(){
        saved=marks.slice();proposal=false
        try{
            localStorage.setItem(key,JSON.stringify(marks))
            note.textContent=T("試聴境界をこのブラウザーに保存しました。構成・ABCは変わりません。","Audition marks saved locally. Form and ABC unchanged.")
        }catch{note.textContent=T("境界は今回の試聴だけに適用されます。","Marks apply to this session only.")}
    }
    function shift(i,t){
        marks[i]=clamp(t,marks[i-1]+.1,marks[i+1]-.1)
        note.textContent=pick.options[i].text+" · "+marks[i].toFixed(2)+"s"
        layout()
    }
    function layout(){
        regions.querySelectorAll("button").forEach((el,i)=>{
            el.style.left=100*marks[i]/span+"%"
            el.style.width=100*(marks[i+1]-marks[i])/span+"%"
            el.title=pick.options[i].text+" · "+time(marks[i])+" – "+time(marks[i+1])
        })
        regions.querySelectorAll("i").forEach((el,j)=>{
            el.style.left=100*marks[j+1]/span+"%"
            el.title=pick.options[j+1].text+" · "+marks[j+1].toFixed(2)+"s"
            el.setAttribute("aria-valuenow",marks[j+1].toFixed(2))
            el.setAttribute("aria-valuemin",marks[j]+.1)
            el.setAttribute("aria-valuemax",marks[j+2]-.1)
        })
    }
    function draw(){
        const s=getForm(),target=sum(s.parts)*unit(s)
        span=Math.max(target,buffer?.duration||0)
        for(const id of ["rule","timelineTrack"])$(id).style.width=100*target/span+"%"
        if(!buffer)return
        const ctx2=canvas.getContext("2d")
        ctx2.clearRect(0,0,canvas.width,canvas.height)
        ctx2.drawImage(envelope,0,0,canvas.width*buffer.duration/span,canvas.height)
        layout()
        if(autoOpen)for(const [i,b] of [...$("blocks").children].entries()){
            b.disabled=i>=marks.length-1
            if(b.disabled)b.title=T("音源の範囲外です","Outside this recording")
        }
        cancelAnimationFrame(raf);paint()
    }
    const envelope=document.createElement("canvas")
    function build(){
        const x=buffer.getChannelData(0),y=buffer.getChannelData(buffer.numberOfChannels-1)
        const size=envelope.width=canvas.width
        envelope.height=canvas.height
        const pen=envelope.getContext("2d")
        pen.fillStyle="#8dbad2"
        for(let j=0;j<size;j++){
            let peak=0
            for(let k=Math.floor(j*x.length/size);k<(j+1)*x.length/size;k++)peak=Math.max(peak,Math.abs(x[k]),Math.abs(y[k]))
            const h=Math.max(1,Math.min(1,peak)*53)
            pen.fillRect(j,102-h,1,2*h)
        }
        pick.replaceChildren();regions.replaceChildren()
        parts.slice(0,marks.length-1).forEach((p,i)=>{
            const title=label(p,parts,i)
            pick.add(new Option((i+1)+" · "+title,String(i)))
            const b=document.createElement("button")
            b.style.setProperty("--tone",sections[p.kind][1])
            b.append(document.createElement("span"));b.firstChild.textContent=title
            b.onclick=()=>{pause();pick.selectedIndex=i;start(marks[i],true)}
            regions.append(b)
        })
        for(let i=1;i<marks.length-1;i++){
            const el=document.createElement("i")
            regions.append(el);el.tabIndex=0
            el.setAttribute("role","slider");el.setAttribute("aria-label",pick.options[i].text)
            let before
            el.onpointerdown=e=>{
                if(e.button!==0)return
                e.preventDefault();pause();only=false;before=marks[i];el.setPointerCapture(e.pointerId)
            }
            el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))shift(i,at(e))}
            el.onpointerup=e=>{if(el.hasPointerCapture(e.pointerId)&&before!==marks[i])commit()}
            el.onpointercancel=()=>{marks[i]=before;layout()}
            el.onkeydown=e=>{
                if(!["ArrowLeft","ArrowRight"].includes(e.key))return
                e.preventDefault();pause();only=false
                shift(i,marks[i]+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey ? .01 : .1));commit()
            }
        }
        draw()
    }
    function commit(){
        $("guess").textContent=T("境界候補","Suggest marks")
        save()
    }
    $("guess").onclick=()=>{
        if(proposal){commit();return}
        pause();only=false
        marks=suggest(buffer,marks);layout();proposal=true
        $("guess").textContent=T("候補を保存","Save marks")
        note.textContent=T("音量の変化から推定した候補です。試聴後に保存、または「境界を戻す」で取り消せます。","Estimated from loudness changes. Audition, then save or reset.")
    }
    let saved
    $("restoreMarks").onclick=()=>{
        pause();only=false
        if(proposal){
            marks=saved.slice();proposal=false
            $("guess").textContent=T("境界候補","Suggest marks");note.textContent=T("候補を取り消しました。","Suggestions cancelled.")
        }else{marks=initial.slice();commit()}
        layout()
    }
    async function load(file){
        const id=++request
        abort?.abort();abort=new AbortController()
        pause();buffer=null;wave.hidden=$("transport").hidden=true
        $("source").textContent=file?file.name:"Seed "+take.config.seed
        $("source").title=file?file.name:take.ref.filename
        note.textContent=T("音源を読み込み中…","Loading audio…")
        draw()
        try{
            ctx??=new AudioContext()
            const r=take?.ref
            const response=file||await api.fetchApi("/view?"+new URLSearchParams({filename:r.filename,subfolder:r.subfolder||"",type:r.type||"output"}),{signal:abort.signal})
            if(!file&&!response.ok)throw Error()
            const bytes=await response.arrayBuffer()
            if(id!==request)return
            const decoded=await ctx.decodeAudioData(bytes)
            if(id!==request||disposed)return
            if(decoded.duration<.2)throw Error()
            buffer=decoded
            const stored=!file&&take.config.structure
            const form=stored?.parts?.length&&stored.parts.every(p=>Object.hasOwn(sections,p.kind)&&Number.isSafeInteger(p.bars)&&p.bars>0)&&Number.isFinite(unit(stored))&&unit(stored)>0?stored:getForm()
            parts=structuredClone(form.parts)
            const report=!file&&take.formReport
            const actual=report?.actual
            let abc=false
            if(actual?.length&&report.expected?.length===parts.length){
                for(let j=0;j<Math.min(actual.length,parts.length);j++){
                    if(actual[j][0]!==report.expected[j][0])break
                    parts[j].bars=actual[j][1];abc=true
                }
            }
            initial=boundaries(parts,unit(form),buffer.duration)
            const identity=file?[file.name,file.size,file.lastModified]:[api.user,take.id,r.filename,r.subfolder]
            key="flashDial.marks.v1:"+JSON.stringify([identity,buffer.length,initial,parts.map(p=>p.kind)])
            marks=initial.slice()
            try{
                const a=JSON.parse(localStorage.getItem(key))
                if(Array.isArray(a)&&a.length===marks.length&&a[0]===0&&a.at(-1)===buffer.duration&&
                    a.every((t,i)=>Number.isFinite(t)&&(!i||t-a[i-1]>=.099)))marks=a
            }catch{}
            saved=marks.slice();proposal=false;from=0;only=false;repeat.checked=false
            $("guess").textContent=T("境界候補","Suggest marks")
            $("guess").disabled=$("restoreMarks").disabled=marks.length<3
            wave.hidden=$("transport").hidden=false
            note.textContent=(abc?T("採用ABCの一致区間を優先","Matching ABC sections first"):T("構成から推定","Estimated from form"))+
                T(" · 下段の区間名で試聴、波形で連続再生、縦線で試聴境界だけ調整。"," · Click labels to audition, waveform to play through, drag lines to adjust listening marks only.")
            build()
        }catch{
            if(id===request)note.textContent=T("音源を読み込めません。保存済みの音源を開いてください。","Audio unavailable. Open a saved file.")
        }
    }
    $("file").onchange=e=>{const f=e.target.files[0];if(f)load(f);e.target.value=""}
    $("loadFile").onclick=()=>$("file").click()
    $("loadTake").hidden=!take?.ref
    $("loadTake").textContent=autoOpen?T("履歴の音源","History audio"):T("前回の音源","Last audio")
    $("loadTake").onclick=()=>load()
    function dispose(){
        if(disposed)return
        disposed=true;request++;abort?.abort();pause();buffer=null;ctx?.close()
        observer.disconnect();D.removeEventListener("close",onClose)
    }
    const observer=new MutationObserver(()=>{if(!P.contains(host)||!D.open)dispose()})
    observer.observe(D,{attributes:true,attributeFilter:["open"]})
    observer.observe(P,{childList:true})
    function onClose(){if(!D.open)dispose()}
    D.addEventListener("close",onClose)
    if(autoOpen&&take?.ref)load()
    return draw
}
