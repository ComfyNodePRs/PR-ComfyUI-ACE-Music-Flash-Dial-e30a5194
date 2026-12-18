import {describeVoice} from "./vocal.js"

const batches=new Set()
const working=new WeakSet()
export const managed=item=>batches.has(item?.config?.takeBatch?.id)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const uid=()=>Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")

// Only copy ancestors needed by this Dial. Never submit unrelated output branches.
export function takeGraph(graph,id,config,batch,T){
    const output=Object.create(null)
    function copy(key){
        if(output[key])return
        const n=graph[key]
        if(!n)throw Error(T("入力接続を確認してください","Check input connections"))
        output[key]=structuredClone(n)
        for(const v of Object.values(n.inputs))if(Array.isArray(v)&&v.length===2&&graph[v[0]])copy(String(v[0]))
    }
    if(graph[id]?.class_type!=="Ukr8AceMusicFlashDial")throw Error(T("Dialの接続を確認してください","Check Dial connections"))
    copy(id)
    output[id].inputs.config=JSON.stringify({...config,takeBatch:batch})
    const sinks=Object.keys(graph).filter(k=>{
        const n=graph[k],a=n.inputs.audio
        return n.class_type==="Ukr8AceMusicFinish"&&Array.isArray(a)&&String(a[0])===id&&a[1]===0
    })
    if(sinks.length>1)throw Error(T("直結するFinishは1つにしてください","Use one directly connected Finish"))
    const source=sinks[0]??id
    if(source!==id)copy(source)
    const key=id+"_take_mp3"
    output[key]={class_type:"SaveAudioMP3",inputs:{audio:[source,0],quality:"V0",filename_prefix:"audio/flash_takes/"+batch.id+"_"+String(batch.index).padStart(2,"0")}}
    return {output,source,key}
}

async function completed(pid,T,api,sleep){
    let missing=0
    for(;;){
        await sleep(1000)
        const res=await api.fetchApi("/history/"+encodeURIComponent(pid),{cache:"no-store"})
        if(!res.ok)throw Error(T("実行履歴を取得できません","History unavailable"))
        const record=(await res.json())[pid]
        if(record){
            if(record.status.status_str!=="success"){
                const msg=record.status.messages?.find(([k])=>k==="execution_error")?.[1]
                throw Error(msg?.exception_message||T("実行が中断されました","Execution interrupted"))
            }
            return record
        }
        if(++missing%5===0){
            const q=await (await api.fetchApi("/queue",{cache:"no-store"})).json()
            if(![...q.queue_running,...q.queue_pending].some(job=>job[1]===pid)){
                const last=(await (await api.fetchApi("/history/"+encodeURIComponent(pid))).json())[pid]
                if(last?.status.status_str==="success")return last
                throw Error(T("キューから削除されたか、実行履歴がありません","Job removed or history missing"))
            }
        }
    }
}

export async function runBatch({api,app,post,sleep=wait,dial,current,T,randomSeed,save,progress,state,mode,variants,steps,captionState}){
    const id=String(dial.id),initial=structuredClone(current())
    if(initial.history===false||initial.replay||initial.retake)throw Error(T("履歴の記録をONにし、再合成と途中からの作り直しを解除してください","Enable history and exit Replay and Retake first"))
    const graph=await app.graphToPrompt()
    if(!graph.output[id])throw Error(T("Dialを有効にしてください","Enable the Dial"))
    const wired=graph.output[id].inputs.caption!=null
    if(wired&&["voice","arrange","caption"].includes(mode))throw Error(T("外部Caption接続中はSeedとLoRAのみ変更できます","A wired caption allows only seed and LoRA comparisons"))
    if(mode==="voice"&&(initial.inst||initial.locked||(initial.delivery??"song")!=="song"))throw Error(T("自動Captionの歌ものを選んでください","Use a song with automatic caption"))
    if(mode==="lora"&&!initial.lora?.name)throw Error(T("先にLoRAファイルを選んでください","Select a LoRA file first"))
    if(mode==="arrange"&&initial.delivery==="speech")throw Error(T("話し声のアレンジ比較はできません","Speech does not support arrangement comparison"))
    if(working.has(dial))throw Error(T("前のテイクを処理中です","The previous take is still running"))
    const group=uid(),seeds=new Set([initial.seed])
    batches.add(group);working.add(dial)
    let first
    try{
        for(const [i,value] of variants.entries()){
            if(state.stop)break
            const c=structuredClone(initial)
            c.random="fixed"
            c.params.steps=steps
            const batch={id:group,index:i+1,count:variants.length,mode}
            if(mode==="seed"&&i){
                do{c.seed=randomSeed()}while(seeds.has(c.seed))
                seeds.add(c.seed)
            }
            if(mode==="lora")c.lora={...c.lora,enabled:value!==0,strength:value}
            if(mode==="voice"){
                c.singer={...c.singer,style:value}
                c.vocal=describeVoice(c.singer,c.genreVocal??c.vocal,c.style)
                c.caption=[c.base,c.vocal,c.voice==="Auto"?"":c.voice+" vocals."].filter(Boolean).join(" ")
            }
            if(mode==="arrange"){
                c.params.abc=true;c.params.abcAuto=false
                if(i){
                    if(!first?.abc?.trim()||!first.plan?.trim())throw Error(T("1曲目のPlanまたはABCがないため停止しました","First take has no Plan or ABC"))
                    Object.assign(c,{plan:first.plan,abc:first.abc,planFixed:true,abcFixed:true,followCaption:true,
                        base:value.caption,style:value.id,locked:false,fromPreset:true,genreVocal:value.vocal||""})
                    c.caption=[c.base,c.vocal,c.voice==="Auto"?"":c.voice+" vocals."].filter(Boolean).join(" ")
                }
            }
            if(mode==="caption"&&i){
                progress(i,T("AIでCaptionを作成中","Writing caption"))
                state.job=uid()
                const {style,voice,seconds,delivery}=captionState()
                const result=await post({action:"caption",job:state.job,base:c.caption,text:value,style,voice,seconds,delivery})
                state.job=null
                if(!result.answers?.[result.selected]?.trim())throw Error("Caption")
                Object.assign(c,{caption:result.answers[result.selected],locked:true,fromPreset:false})
            }
            if(["voice","caption"].includes(mode)&&c.planFixed)c.followCaption=true
            if(state.stop)break
            progress(i,T("生成中","Rendering"))
            const {output,source,key}=takeGraph(graph.output,id,c,batch,T)
            const workflow=structuredClone(graph.workflow??app.graph.serialize())
            const saved=workflow.nodes?.find(n=>String(n.id)===id)
            if(saved?.widgets_values?.length)saved.widgets_values[0]=JSON.stringify(c)
            const pid=(await api.queuePrompt(0,{output,workflow})).prompt_id
            if(!pid)throw Error(T("キューに追加できません","Queue failed"))
            const record=await completed(pid,T,api,sleep)
            const entries=Object.entries(record.outputs)
            const pair=entries.find(([,r])=>r.flashDial?.[0]?.config?.takeBatch?.id===group)
            const take=pair?.[1].flashDial[0],ref=record.outputs[key]?.audio?.[0]
            if(!take||!ref)throw Error(T("生成結果またはMP3がありません","Missing take or MP3"))
            const finish=record.outputs[source]?.flashFinish?.[0]
            delete take.config.takeBatch
            const item={...take,batch,ref,finish,created:Date.now(),favorite:false,id:pid+"/"+pair[0]}
            await save(item,source,pid)
            first??=item
        }
    }finally{batches.delete(group);working.delete(dial)}
}
