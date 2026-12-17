import {api} from "../../scripts/api.js"
import {app} from "../../scripts/app.js"
import {styles} from "./vocal.js"
import {post} from "./assistant.js"

import {runBatch} from "./take_queue.js"
export {managed} from "./take_queue.js"

const clock=s=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0")
const pad=i=>String(i).padStart(2,"0")
function paint(canvas,peaks,ratio,active){
    const g=canvas.getContext("2d"),w=canvas.width,h=canvas.height
    g.clearRect(0,0,w,h)
    const top=Math.max(.001,...peaks)
    for(let x=0;x<w;x+=6){
        const y=peaks.length?Math.max(...peaks.slice(Math.floor(x/w*peaks.length),Math.ceil((x+6)/w*peaks.length)))/top:0
        g.fillStyle=x<w*ratio?"#f6c96d":active?"#73e1c0":"#95aec9"
        const size=Math.max(3,y*(h-4))
        g.fillRect(x,(h-size)/2,4,size)
    }
}

export function takePanel({dial,T,D,root,add,current,randomSeed,presets,captionState,save,star,select}){
    root.className="takePanel"
    add("style",`
    #panel:has(.takePanel:not([hidden])){gap:9px;max-height:calc(90vh - 70px);padding:12px}
    .takePanel{display:grid;gap:7px;min-width:0;font-variant-numeric:tabular-nums}
    .takePanel .strip{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
    .takePanel .strip select{flex:1 1 100px}.takePanel button{padding:0 9px}
    .takePanel .takeLine{display:grid;grid-template-columns:30px 26px minmax(46px,1fr) 45px 86px 34px;align-items:center;gap:5px;padding:5px;border-radius:8px;border:1px solid transparent;background:#1b1e25}
    .takeLine+.takeLine{margin-top:4px}
    .takePanel .takeLine.active{border-color:var(--mint);background:#1c3332}
    .takeLine button{padding:0;font-size:15px}.takeLine button.star{font-size:19px;color:#f2c367}
    .takeLine canvas{width:100%;height:36px;display:block}
    .takeLine .wave{border:0;padding:0;background:none;cursor:crosshair;height:36px}
    .takeLine small{text-align:right}.takePanel .strip button[aria-pressed=true]{border-color:var(--mint);color:var(--mint)}
    .takePanel input[type=checkbox]{width:16px;accent-color:var(--mint)}
    .takePanel pre{max-height:250px;overflow:auto}.takePanel .stamp{color:var(--mint);min-width:0}
    .takePanel .dif{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px}
    .takePanel .dif b{grid-column:1/-1}
    @media(max-width:520px){.takePanel .takeLine{grid-template-columns:26px 21px minmax(36px,1fr) 36px 60px 28px;gap:3px;padding:3px}.takeLine small{font-size:11px}.takePanel .dif{display:block}}
    `,root)
    const row=(p=root)=>add("div","",p,"strip")
    function menu(p,title,items){
        const el=add("select","",p)
        el.ariaLabel=el.title=title
        for(const [v,label] of items)el.add(new Option(label,v))
        return el
    }
    const controls=row(),mode=menu(controls,T("変更する項目","Vary"),[
        ["seed",T("Seedのみ","Seed only")],["arrange",T("アレンジ","Arrangement")],["voice",T("声質","Vocal style")],
        ["caption",T("AIで曲調を変更","AI captions")],["lora",T("LoRA強度","LoRA strength")]])
    const count=menu(controls,T("テイク数","Count"),[2,3,4,5,6,7,8].map(i=>[i,i+T("曲"," takes")]))
    count.value="4"
    const steps=menu(controls,T("音声化","Render"),[[8,T("下書き 8","Draft 8")],[15,T("標準 15","Standard 15")]])
    const choices=add("div","",root),fields=[],drafts=new Map()
    function setup(){
        fields.length=0;choices.replaceChildren()
        const m=mode.value
        const hints={
            seed:T("1曲目は現在のSeed。2曲目からSeedだけ変更します。","Current seed first, then a new seed for each take."),
            arrange:T("1曲目のPlanとABCを固定し、伴奏のスタイルを変えます。ABCはON。","Use the first Plan and ABC with different arrangements. ABC on."),
            voice:T("自動Captionの声質を変更。歌唱タイプは維持します。","Vary vocal style in auto captions. Keep singer type."),
            caption:T("1曲目は現在のCaption。以降は各指示で文章AIが変更します。","Current caption first, then one AI edit per instruction."),
            lora:T("選択中のLoRAを比較。0はOFF。","Compare the selected LoRA. 0 is off.")+" "+(current().lora?.name??"")
        }
        add("small",hints[m],choices)
        if(m==="seed")return
        const available=presets.filter(p=>p.id!==current().style&&(p.delivery??"song")==="song"&&!p.exact)
        for(let i=0;i<+count.value;i++){
            if(!i&&(m==="arrange"||m==="caption"))continue
            const line=row(choices)
            line.style.marginTop="5px"
            add("small",pad(i+1),line)
            let f
            if(m==="arrange"){
                f=menu(line,"Style "+(i+1),available.map(p=>[p.id,T(p.label.ja,p.label.en)]))
                f.selectedIndex=i-1
            }else if(m==="voice"){
                f=menu(line,T("声質","Voice")+" "+(i+1),styles.map((s,j)=>[j+1,T(...s.split("|"))]))
                f.value=String([1,6,10,18,2,9,12,14][i])
            }else{
                f=add("input","",line,"fill")
                f.ariaLabel=mode.selectedOptions[0].text+" "+(i+1)
                if(m==="lora")Object.assign(f,{type:"number",min:0,max:2,step:"any",value:[0,.5,1,1.5,.25,.75,1.25,2][i]})
                else f.placeholder=T("例：アコースティックギター中心に","e.g. acoustic guitar arrangement")
            }
            const k=mode.value+":"+i
            if(drafts.has(k))f.value=drafts.get(k)
            f.oninput=()=>drafts.set(k,f.value)
            fields[i]=f
        }
    }
    mode.onchange=count.onchange=setup;setup()
    const action=row(),start=add("button",T("まとめて生成","Generate takes"),action,"accent")
    const stop=add("button",T("この曲で停止","Stop after take"),action)
    stop.hidden=true
    const status=add("small","",action,"fill")
    status.role="status"
    status.textContent=T("MP3を audio/flash_takes に保存。閉じると次の曲から停止。","MP3 → audio/flash_takes. Closing stops after the current take.")
    const head=row(),group=menu(head,T("表示するテイク","Take group"),[])
    const matchLabel=add("label","",head,"row"),match=add("input","",matchLabel)
    match.type="checkbox";match.checked=true
    add("small",T("音量を揃える","Match volume"),matchLabel)
    const list=add("div","",root),transport=row(),stamp=add("small","",transport,"stamp")
    const seek=add("input","",transport,"fill")
    Object.assign(seek,{type:"range",min:0,max:1,step:.01,value:0,ariaLabel:T("再生位置","Position")})
    const ab=row(),a=menu(ab,"A",[]),b=menu(ab,"B",[])
    const swap=add("button",T("A/B 切替","Switch A/B"),ab)
    const hint=add("small","",root)
    const detail=add("details","",root)
    add("summary",T("A/B 設定の違い","Compare A/B settings"),detail)
    const diff=add("div","",detail,"dif")
    const actions=row(),open=add("button",T("履歴で開く","Open in history"),actions)
    const finish=add("button",T("この曲を仕上げる","Re-render this take"),actions,"accent")
    const info=add("small","",root)
    let state,records=[],shown=[],active,players=[],position=0,request=0
    const fail=e=>{status.textContent=e.message||String(e)}
    const pause=()=>{request++;for(const p of players)p.audio.pause()}
    const urls=new Map()
    async function load(p){
        if(!urls.has(p.t.id)){
            const ref=p.t.ref
            const url=api.apiURL("/view?"+new URLSearchParams({filename:ref.filename,type:ref.type,subfolder:ref.subfolder||""}))
            const task=fetch(url).then(async response=>{
                if(!response.ok)throw Error(T("音声が見つかりません","Missing audio"))
                return URL.createObjectURL(await response.blob())
            })
            urls.set(p.t.id,task)
        }
        return urls.get(p.t.id)
    }
    function clearAudio(){
        pause()
        for(const p of players){p.audio.removeAttribute("src");p.audio.load()}
        for(const url of urls.values())url.then(u=>URL.revokeObjectURL(u)).catch(()=>{})
        urls.clear()
    }
    const measured=new Map()
    const shortHint=T("番号で選択、波形で再生。≈ は推定BPM。","Select a number or play from a waveform. ≈ estimated BPM.")
    function gain(reset=false){
        const tracks=players.filter(p=>p.t.ref)
        const lufs=tracks.every(p=>Number.isFinite(p.t.finish?.after?.lufs))
        const level=p=>lufs?p.t.finish.after.lufs:measured.get(p.t.id)
        const levels=tracks.map(level)
        const ok=levels.length>1&&levels.every(Number.isFinite)
        match.disabled=tracks.length<2
        if(reset)match.checked=ok
        matchLabel.title=lufs?T("FinishのLUFSで試聴音量だけを調整","Match playback using Finish LUFS"):
            T("オンにするとブラウザーで音声の平均音量を測定します。保存音量は変わりません。","Enable to measure RMS in the browser. Saved audio is unchanged.")
        for(const p of players)p.audio.volume=ok&&match.checked&&p.t.ref?Math.min(1,10**((Math.min(...levels)-level(p))/20)):1
        return ok
    }
    match.onchange=async()=>{
        if(gain()||!match.checked)return
        const view=players
        match.disabled=true
        try{
            const ctx=new OfflineAudioContext(1,1,16000)
            for(const p of view){
                if(view!==players||!D.open)return
                if(!p.t.ref||measured.has(p.t.id))continue
                hint.textContent=T("試聴音量を測定中","Measuring playback levels")+" · "+p.num
                const response=await fetch(await load(p))
                const buf=await ctx.decodeAudioData(await response.arrayBuffer())
                let sum=0
                for(let i=0;i<buf.numberOfChannels;i++){
                    const data=buf.getChannelData(i)
                    for(let j=0;j<data.length;j++)sum+=data[j]*data[j]
                }
                if(!sum)throw Error("silent")
                measured.set(p.t.id,10*Math.log10(sum/(buf.length*buf.numberOfChannels)))
            }
            if(view===players)hint.textContent=shortHint+" · RMS"
        }catch{
            if(view===players){match.checked=false;hint.textContent=T("音量を測定できません。元の音量で再生します","Measurement unavailable. Playing at original levels.")}
        }finally{if(view===players)gain()}
    }
    function refresh(){
        for(const p of players){
            const on=active===p
            p.line.classList.toggle("active",on)
            p.play.textContent=on&&!p.audio.paused?"Ⅱ":"▶"
            paint(p.canvas,p.t.peaks??[],on?position/p.t.seconds:0,on)
        }
        const t=active?.t
        open.disabled=!t||!!state
        finish.disabled=open.disabled||!t?.stamp||!t?.codes?.length||!t?.plan?.trim()
        seek.disabled=!t?.ref;seek.max=t?.seconds||1;seek.value=position
        stamp.textContent=(active?"#"+active.num+"  ":"")+clock(position)
        info.textContent=t?[t.config.style,"Seed "+t.config.seed,t.config.params.steps+" steps",t.ref?.filename??T("音声なし","No audio")].join(" · "):""
    }
    async function play(p,at,force=false){
        const toggle=!force&&active===p&&!p.audio.paused
        pause()
        const serial=request
        active=p
        position=at>=p.t.seconds?0:Math.max(0,at)
        refresh()
        if(toggle||!p.t.ref)return
        const audio=p.audio
        try{
            if(!audio.src){
                const url=await load(p)
                if(request!==serial)return
                audio.src=url
            }
            if(!audio.readyState)await new Promise((resolve,reject)=>{
                audio.onloadedmetadata=resolve
                audio.onerror=reject
                audio.load()
            })
            if(request!==serial)return
            audio.currentTime=position
            await audio.play()
        }catch{
            if(request===serial)hint.textContent=T("音声ファイルを再生できません","Audio unavailable")
        }
    }
    seek.oninput=()=>{if(active){position=+seek.value;if(active.audio.readyState)active.audio.currentTime=position;refresh()}}
    function differences(){
        diff.replaceChildren()
        const l=shown[+a.value],r=shown[+b.value]
        swap.disabled=!l||!r||l===r||!l.ref||!r.ref
        if(!l||!r||l===r)return
        const values=t=>({Seed:t.config.seed,Style:t.config.style,BPM:t.config.bpm,Key:t.config.key,Meter:t.config.meter,
            Voice:t.config.vocal,LoRA:t.config.lora,Caption:t.caption,Lyrics:t.lyrics,Plan:t.plan,ABC:t.abc,
            [T("生成設定","Generation")]:t.config.params,Finish:t.finish&&[t.finish.enabled,t.finish.profile,t.finish.strength]})
        const x=values(l),y=values(r)
        for(const key of Object.keys(x)){
            if(JSON.stringify(x[key])===JSON.stringify(y[key]))continue
            add("b",key,diff)
            for(const value of [x[key],y[key]])add("pre",typeof value==="object"?JSON.stringify(value,null,2):String(value??"—"),diff)
        }
        if(!diff.children.length)add("small",T("表示項目は同じです","Same settings"),diff)
    }
    a.onchange=b.onchange=differences
    swap.onclick=()=>play(players[active===players[+a.value]?+b.value:+a.value],position,true)
    function draw(){
        const previous=active?.t.id
        clearAudio();players=[];list.replaceChildren();a.replaceChildren();b.replaceChildren()
        shown=group.value.startsWith("page:")?records.slice(+group.value.slice(5),+group.value.slice(5)+8):
            records.filter(t=>t.batch?.id===group.value).sort((x,y)=>x.batch.index-y.batch.index)
        if(!shown.length)add("small",T("生成したテイクがここに並びます","Generated takes will appear here"),list)
        shown.forEach((t,i)=>{
            const num=pad(t.batch?.id===group.value?t.batch.index:i+1)
            const line=add("div","",list,"takeLine")
            const fav=add("button",t.favorite?"★":"☆",line,"star")
            fav.ariaLabel=T("お気に入り","Favorite")+" "+num
            fav.onclick=async()=>{
                fav.disabled=true
                try{
                    const next={...t,favorite:!t.favorite}
                    await star(next);t.favorite=next.favorite;fav.textContent=t.favorite?"★":"☆"
                    window.dispatchEvent(new Event("flash-dial-takes"))
                }catch(e){fail(e)}finally{fav.disabled=false}
            }
            const pick=add("button",num,line,"flat")
            pick.title=T("選択","Select")+" · "+t.config.style+" · "+t.config.seed
            const wave=add("button","",line,"wave"),canvas=add("canvas","",wave)
            wave.ariaLabel=T("波形から再生","Play from waveform")+" "+num
            canvas.width=600;canvas.height=72
            add("small",clock(t.seconds),line)
            const bpm=t.finish?.tempo?.bpm,measured=Number.isFinite(bpm)
            const tag=add("small",measured?"≈"+Math.round(bpm)+" BPM":t.config.bpm?T("指定 ","Set ")+t.config.bpm:"—",line)
            tag.title=measured?T("推定BPM","Estimated BPM"):T("指定BPM・未測定","Target BPM · unmeasured")
            const button=add("button","▶",line)
            button.ariaLabel=T("再生・一時停止","Play / Pause")+" "+num
            const audio=new Audio()
            audio.preload="none"
            if(!t.ref)wave.disabled=button.disabled=true
            const p={t,num,line,canvas,audio,play:button}
            players.push(p)
            pick.onclick=()=>{pause();active=p;position=0;refresh()}
            button.onclick=()=>play(p,position)
            wave.onclick=e=>play(p,e.detail?(e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth*t.seconds:0,true)
            audio.ontimeupdate=()=>{if(active===p&&!audio.paused){position=audio.currentTime;refresh()}}
            audio.onended=()=>{if(active===p){position=0;refresh()}}
            audio.onplay=audio.onpause=()=>{if(active===p)refresh()}
            for(const [el,title] of [[a,"A"],[b,"B"]])el.add(new Option(title+" · "+num+" · "+t.config.seed,i))
        })
        b.selectedIndex=shown.length>1?1:0
        active=players.find(p=>p.t.id===previous)??players[0];position=0
        hint.textContent=shortHint
        gain(true);differences();refresh()
    }
    group.onchange=draw
    function update(items,focus){
        records=items
        if(root.hidden)return
        const last=focus??(group.value||items[0]?.batch?.id)
        const groups=new Map()
        for(const t of items)if(t.batch){
            if(!groups.has(t.batch.id))groups.set(t.batch.id,{t,count:0})
            groups.get(t.batch.id).count++
        }
        group.replaceChildren()
        for(let i=0;i<items.length;i+=8)
            group.add(new Option(T("履歴 ","History ")+(i+1)+"–"+Math.min(items.length,i+8),"page:"+i))
        for(const [id,{t,count}] of groups)group.add(new Option(new Date(t.created).toLocaleString()+" · "+(Array.from(mode.options).find(o=>o.value===t.batch.mode)?.text??t.batch.mode)+" · "+count+"/"+t.batch.count,id))
        if(Array.from(group.options).some(o=>o.value===last))group.value=last
        if(!items.length)group.add(new Option(T("履歴","History"),""))
        const keys=items.filter(t=>t.batch?.id===group.value)
        if(keys.length&&keys.length===shown.length&&keys.every(t=>shown.some(r=>r.id===t.id))){
            for(const p of players){
                p.t=keys.find(t=>t.id===p.t.id)
                p.line.querySelector(".star").textContent=p.t.favorite?"★":"☆"
            }
            return
        }
        draw()
    }
    open.onclick=()=>select(active.t,false)
    finish.onclick=()=>select(active.t,true)
    function busy(value){
        for(const el of [...controls.children,...fields.filter(Boolean),start,group])el.disabled=value
        stop.hidden=!value
        stop.disabled=false
        refresh()
    }
    function cancel(){
        if(!state)return
        state.stop=true;stop.disabled=true
        if(state.job)post({action:"stop",job:state.job}).catch(fail)
        status.textContent=T("停止待ち…","Stopping…")
    }
    stop.onclick=cancel
    D.addEventListener("close",()=>{clearAudio();cancel()},{once:true})
    start.onclick=async()=>{
        if(state)return
        const variants=Array.from({length:+count.value},(_,i)=>{
            const f=fields[i]
            if(!f)return null
            if(!f.value.trim()||!f.checkValidity())return undefined
            if(mode.value==="arrange")return presets.find(p=>p.id===f.value)
            return mode.value==="lora"?Number(f.value):f.value.trim()
        })
        if(variants.includes(undefined)){status.textContent=T("各テイクの指定を確認してください","Check all take settings");return}
        state={stop:false}
        pause();busy(true)
        let done=0
        try{
            await runBatch({api,app,post,dial,current,T,randomSeed,captionState,mode:mode.value,variants,steps:+steps.value,state,
                progress(i,msg){status.textContent=(i+1)+" / "+variants.length+" · "+msg},
                async save(t){
                    await save(t);done++
                    if(D.open&&D.contains(root))update([t,...records.filter(r=>r.id!==t.id)],t.batch.id)
                }})
            status.textContent=done+" / "+variants.length+T("曲 保存済み"," saved")+(state.stop?T(" · 停止"," · stopped"):"")
        }catch(e){fail(e)}
        finally{state=null;busy(false)}
    }
    return {pause,update}
}
