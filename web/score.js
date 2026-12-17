import {api} from "../../scripts/api.js"

export async function preview(draft,T,external,active){
    if(external)throw Error(T("事前生成は外部入力を外して、内部のCaptionと歌詞でお試しください。","Disconnect external inputs before previewing internal text."))
    const prompt={"1":{class_type:"FlashDialPreview",inputs:{config:JSON.stringify(draft)}}}
    const res=await api.fetchApi("/prompt",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({client_id:api.clientId,prompt})})
    const data=await res.json()
    if(!res.ok||!data.prompt_id)throw Error(data.node_errors?.["1"]?.errors?.[0]?.details||data.error?.message||"Queue error")
    let missing=0
    while(active()){
        await new Promise(resolve=>setTimeout(resolve,1000))
        const result=await api.fetchApi("/history/"+encodeURIComponent(data.prompt_id))
        if(!result.ok)throw Error("History HTTP "+result.status)
        const rec=(await result.json())[data.prompt_id]
        if(!rec){
            if(++missing%10===0){
                const queue=await api.fetchApi("/queue")
                if(queue.ok){
                    const {queue_running=[],queue_pending=[]}=await queue.json()
                    if(![...queue_running,...queue_pending].some(entry=>entry[1]===data.prompt_id)){
                        const check=await api.fetchApi("/history/"+encodeURIComponent(data.prompt_id))
                        if(check.ok&&!(await check.json())[data.prompt_id])throw Error(T("キューに生成タスクがありません","Preview job is no longer queued."))
                    }
                }
            }
            continue
        }
        const pair=rec.outputs?.["1"]?.flashPreview?.[0]
        if(pair)return pair
        throw Error(rec.status?.messages?.find(([k])=>k==="execution_error")?.[1]?.exception_message||T("生成を完了できませんでした","Preview did not complete"))
    }
    throw Error("Closed")
}

// Deliberately show pitch contour only, without implying exact notation or timing.
export function draw(box,abc,T){
    const body=abc.replace(/^\s*[A-Za-z]:.*$/gm,"").replace(/%.*$/gm,"").replace(/![^!]*!|\[[A-Za-z]:[^\]]*\]|\{[^}]*\}/g,"")
    const notes=[],chords=[]
    for(const m of body.matchAll(/"([^"\n]*)"|([_=^]*)([A-Ga-g])([',]*)/g)){
        if(notes.length===128)break
        if(m[1]!=null){chords.push([notes.length,m[1]]);continue}
        const [, ,acc,n,oct]=m
        notes.push([0,2,4,5,7,9,11]["CDEFGAB".indexOf(n.toUpperCase())]+(n===n.toLowerCase()?12:0)
            +12*(oct.split("'").length-oct.split(",").length)+(acc.includes("^")?1:acc.includes("_")?-1:0))
    }
    if(!notes.length)return
    const label=document.createElement("small")
    label.textContent=T("音高の概略（先頭128音まで。調号・音価・声部は省略）","Pitch sketch · first 128 notes, ignoring key signature, timing and voices")
    const canvas=document.createElement("canvas")
    canvas.width=1100;canvas.height=170;canvas.style.width="100%"
    const ctx=canvas.getContext("2d")
    const low=Math.min(...notes),range=Math.max(1,Math.max(...notes)-low)
    const x=i=>10+i*1080/Math.max(notes.length-1,1)
    ctx.strokeStyle="#455059"
    for(let y=45;y<=165;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(1100,y);ctx.stroke()}
    ctx.fillStyle="#68dfc6"
    notes.forEach((v,i)=>ctx.fillRect(x(i),157-(v-low)*110/range,6,7))
    ctx.fillStyle="#e4ebf1";ctx.font="22px sans-serif"
    let end=-1
    for(const [i,chord] of chords)if(x(i)>end){
        ctx.fillText(chord,x(i),24);end=x(i)+ctx.measureText(chord).width+10
    }
    box.append(label,canvas)
}

export function retake({add,box,t,player,restore,T}){
    const section=add("details","",box)
    add("summary",T("途中から作り直す · Retake（試験）","Retake · experimental"),section)
    const canvas=add("canvas","",section)
    canvas.width=1024;canvas.height=100;canvas.style.cssText="width:100%;cursor:crosshair"
    const row=add("div","",section,"row dialRow")
    const cut=add("input","",row,"fill")
    const n=t.codes.length
    Object.assign(cut,{type:"range",min:1,max:n-1,step:1,value:Math.floor(n/2)})
    cut.ariaLabel=T("残す長さ","Keep intro")
    const readout=add("strong","",row)
    const seek=add("button",T("再生位置を使う","Use playhead"),row)
    seek.disabled=!t.ref
    function paint(){
        const v=+cut.value
        readout.textContent=(v/25).toFixed(2)+" s"
        const ctx=canvas.getContext("2d")
        ctx.clearRect(0,0,1024,100)
        const peaks=t.peaks||[],scale=49/Math.max(.001,...peaks)
        peaks.forEach((p,i)=>{
            ctx.fillStyle=i/peaks.length<v/n?"#62e4be":"#828a99"
            const h=Math.max(1,scale*p)
            ctx.fillRect(i*2,50-h,2,h*2)
        })
        ctx.fillStyle="white";ctx.fillRect(1024*v/n,0,2,100)
    }
    cut.oninput=paint
    canvas.onclick=e=>{cut.value=Math.round(n*e.offsetX/canvas.clientWidth);paint()}
    seek.onclick=()=>{cut.value=Math.round(player.currentTime*25);paint()}
    paint()
    add("small",T("冒頭の音楽トークンを残し、新しいSeedで続きを生成します。音声全体を再合成するため、前半の音も変わります。","Keep opening music codes and use a new seed for the rest. The entire waveform is resynthesized."),section)
    add("button",T("この位置で設定","Set cut"),section).onclick=()=>restore("retake",t.codes.slice(0,+cut.value))
}
