import {describeForm} from "./form_report.js"
export function planEditor({recommended=false,element:add,P,D,T,openDialog,current,apply,latest,preview,draw}) {
    openDialog(T("楽曲プラン","Song plan"))
    const c=current()
    const originalMode=k=>c[k+"Fixed"]?"fixed":k==="plan"?"auto":c.params.abcAuto?"recommend":c.params.abc?"auto":"off"
    const useABC=()=>modes.abc.value==="recommend"?recommended:modes.abc.value!=="off"
    const row=()=>add("div","",P,"row dialRow")
    const top=row()
    const fields={}
    for(const [key,label,choices] of [["bpm","BPM"],["key",T("キー","Key"),["Auto",...["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"].flatMap(n=>[n+" major",n+" minor"])]],["meter",T("拍子","Meter"),["Auto","3/4","4/4"]],["duration",T("上限秒数","Max seconds")]]){
        const l=add("label","",top,"fill")
        add("span",label,l)
        const f=fields[key]=add(choices?"select":"input","",l)
        if(choices)for(const x of choices)f.add(new Option(x,x))
        else Object.assign(f,{type:"number",min:key==="bpm"?1:.08,step:key==="bpm"?1:.04,required:key==="duration"})
        if(key==="duration")f.max=600
        f.value=c[key]??""
    }
    let keep=c.retake,followCaption=!!c.followCaption
    const prefs=row()
    const follow=add("button","",prefs)
    const sync=()=>follow.textContent=followCaption?T("固定Planに現在のCaptionを反映","Use current Caption in fixed Plan"):T("固定PlanのCaptionを維持","Keep Caption in fixed Plan")
    follow.onclick=()=>{followCaption=!followCaption;sync()}
    sync()
    if(keep){
        const off=add("button","Retake "+(keep.length/25).toFixed(2)+" s · "+T("解除","Clear"),prefs)
        off.onclick=()=>{keep=undefined;off.remove()}
    }
    const toolbar=row()
    const tabs={},boxes={},modes={}
    let active="plan"
    function select(key){
        active=key
        for(const k of Object.keys(boxes)){
            tabs[k].setAttribute("aria-pressed",k===key)
            boxes[k].hidden=k!==key
            modes[k].hidden=k!==key
        }
        refresh()
    }
    for(const k of ["plan","abc"]){
        tabs[k]=add("button",k==="plan"?"Plan":"ABC",toolbar)
        tabs[k].onclick=()=>select(k)
    }
    for(const k of ["plan","abc"]){
        const mode=modes[k]=add("select","",toolbar)
        mode.ariaLabel=k+" mode"
        if(k==="abc")mode.add(new Option(T("自動推奨","Recommended")+" · "+(recommended?"ON":"OFF"),"recommend"))
        mode.add(new Option(k==="abc"?T("常にON","Always ON"):T("自動生成","Auto"),"auto"))
        mode.add(new Option(T("固定して使う","Use fixed"),"fixed"))
        if(k==="abc")mode.add(new Option(T("常にOFF","Always OFF"),"off"))
        mode.value=originalMode(k)
        const box=boxes[k]=add("textarea","")
        box.id="dial-"+k
        box.spellcheck=false
        box.ariaLabel=k
        box.placeholder=k==="plan"?"bpm: 120\ntimesignature: 4/4\nkeyscale: C major":"X:1\nM:4/4\nK:C\nCDEF GABc|"
        box.value=c[k+"Fixed"]?c[k]:latest?.[k]||c[k]||""
        box.oninput=()=>{mode.value=box.value.trim()?"fixed":"auto";refresh()}
        mode.onchange=refresh
    }
    const chart=add("div","")
    const warning=add("small","")
    warning.style.color="#ffcf86"
    const info=add("small","")
    const status=add("small","")
    status.setAttribute("role","status")
    function refresh(){
        chart.replaceChildren()
        const plan=boxes.plan.value
        const mismatches=[]
        if(modes.plan.value==="fixed"){
            for(const [key,field,label] of [["bpm","bpm","BPM"],["key","keyscale",T("キー","key")],["meter","timesignature",T("拍子","meter")]]){
                const val=fields[key].value
                const fixed=plan.match(new RegExp("^"+field+": *([^\\n]+)","m"))?.[1]?.replace(/\s+#.*$/,"").replace(/["']/g,"").trim()
                if(val&&val!=="Auto"&&fixed&&fixed!==val)mismatches.push(label+" "+fixed)
            }
        }
        warning.textContent=mismatches.length?T("画面と異なる固定Planの値があります。","Fixed Plan differs from controls. ")+mismatches.join(" · "):""
        if(active==="abc"&&draw&&boxes.abc.value)draw(chart,boxes.abc.value,T)
        info.textContent=T("固定した内容だけ次の生成に使います。Planの秒数は上限秒数に合わせます。BPM・キー・拍子は楽譜と照合してください。","Only fixed text is reused. Plan duration follows Max seconds. Check tempo, key and meter against the score.")
        for(const k of Object.keys(tabs))tabs[k].textContent=(k==="abc"?"ABC":"Plan")+(modes[k].value==="fixed"?" ✓":k==="abc"&&!useABC()?" OFF":"")
    }
    for(const f of Object.values(fields))f.oninput=refresh
    let barPreview=c.barPreview
    function collect(){
        for(const f of Object.values(fields))if(!f.reportValidity())return
        for(const k of Object.keys(boxes))if(modes[k].value==="fixed"&&!boxes[k].value.trim()){
            select(k);boxes[k].focus();status.textContent=T("固定する内容を入力してください","Enter text to lock.");return
        }
        return {...c,barPreview:modes.abc.value==="fixed"&&boxes.abc.value===barPreview?.abc?barPreview:undefined,retake:keep,followCaption,params:{...c.params,abc:useABC(),abcAuto:modes.abc.value==="recommend"||(modes.abc.value==="fixed"&&!!c.params.abcAuto)},bpm:+fields.bpm.value||null,
            key:fields.key.value,meter:fields.meter.value,duration:+fields.duration.value,
            holdBpm:c.holdBpm||+fields.bpm.value!==Number(c.bpm),holdMeter:c.holdMeter||fields.meter.value!==c.meter,
            plan:boxes.plan.value,abc:boxes.abc.value,planFixed:modes.plan.value==="fixed",abcFixed:modes.abc.value==="fixed"}
    }
    function fill(pair,preserveOff=false){
        for(const k of Object.keys(boxes))if(typeof pair[k]==="string"){
            if(preserveOff&&k==="abc"&&!useABC())continue
            boxes[k].value=pair[k]
            modes[k].value=pair[k].trim()?"fixed":"auto"
        }
        refresh()
    }
    const actions=row()
    const last=add("button",T("前回の結果","Last result"),actions)
    last.disabled=!latest
    last.onclick=()=>fill(latest)
    add("button",T("元に戻す","Reset tab"),actions).onclick=()=>{
        boxes[active].value=c[active+"Fixed"]?c[active]:latest?.[active]||c[active]||""
        modes[active].value=originalMode(active)
        refresh()
    }
    add("button",T("コピー","Copy"),actions).onclick=async()=>{
        try{await navigator.clipboard.writeText(boxes[active].value)}catch{boxes[active].select()}
    }
    const file=add("input","",P)
    file.hidden=true;file.type="file";file.accept=".abc,.yaml,.yml,.txt,.json"
    file.onchange=async()=>{
        if(!file.files.length)return
        const f=file.files[0];file.value=""
        try{
            const text=await f.text()
            if(/\.json$/i.test(f.name)){
                const obj=JSON.parse(text)
                if(typeof obj?.abc!=="string"||typeof obj.plan!=="string")throw Error()
                fill(obj)
            }else fill({[/\.abc$/i.test(f.name)?"abc":/\.ya?ml$/i.test(f.name)?"plan":active]:text})
        }catch{status.textContent=T("読み込めません","Cannot read file")}
    }
    add("button",T("読込","Import"),actions).onclick=()=>file.click()
    for(const both of [false,true])add("button",both?"JSON":T("保存","Export"),actions).onclick=()=>{
        const a=document.createElement("a")
        a.download="flash-dial."+(both?"json":active==="plan"?"yaml":"abc")
        const text=both?JSON.stringify({plan:boxes.plan.value,abc:boxes.abc.value},null,2):boxes[active].value
        a.href=URL.createObjectURL(new Blob([text],{type:"text/plain"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    const bottom=row()
    if(preview){
        const pre=add("button",T("事前生成","Preview score"),bottom)
        pre.title=T("モデルを読み込みます。閉じてもキュー内の処理は続きます。","Loads weights. Closing this window does not cancel queued work.")
        pre.onclick=async()=>{
            const draft=collect()
            if(!draft)return
            const before=JSON.stringify(draft)
            pre.disabled=true
            status.textContent=T("キューで生成中…","Queued…")
            try{
                const result=await preview(draft,()=>D.open&&P.contains(pre))
                if(!P.contains(pre)||!D.open)return
                if(JSON.stringify(collect())!==before)throw Error(T("編集中のため上書きしませんでした","Draft changed. Preview not applied."))
                if(result.formReport?.originalABC)barPreview={abc:result.abc,report:result.formReport}
                fill(result,true)
                const review=describeForm(result.formReport,T)
                if(result.abcChange?.startsWith("ABC OFF")){
                    modes.abc.value="off"
                    refresh()
                    status.textContent=T("楽譜の補正に2回失敗しました。Planのみ固定し、ABCをOFFにしました。","Score recovery failed twice. Plan locked, ABC off.")
                }else status.textContent=T("生成結果を固定しました。「反映」で確定します","Preview locked. Apply to commit.")
                if(review.length)status.textContent+="　"+review.join(" / ")
            }catch(e){status.textContent=e.message}finally{pre.disabled=false}
        }
    }
    add("button",T("閉じる","Close"),bottom,"right").onclick=()=>D.close()
    add("button",T("反映","Apply"),bottom,"accent").onclick=()=>{
        const next=collect()
        if(next){
            if(next.retake?.length>=Math.floor(next.duration*25)){
                status.textContent=T("Retakeの位置より長い秒数を設定するか、Retakeを解除してください。","Increase duration past the cut or clear Retake.")
                return
            }
            apply(next);D.close()
        }
    }
    select("plan")
}
