import { api } from "../../scripts/api.js"

const path="/userdata/ace-music-flash-dial.json"
const mine={id:"mine",en:"My presets",ja:"マイプリセット"}
let entries=[], loading, writing=false
const changes=new EventTarget()
const fields=["id","name","caption","base","exact","vocal","delivery","bpm","meter","key","voice","params","lora"]
const plain=x=>x && typeof x==="object" && !Array.isArray(x)
const known=(obj,keys)=>plain(obj)&&Object.keys(obj).every(k=>keys.includes(k))
function validParams(p,data){
    const ranges=[[.05,2],[1,1000],[.01,1],[1,2],[0,100]]
    const within=(v,min,max,int=false)=>Number.isFinite(v)&&v>=min&&v<=max&&(!int||Number.isInteger(v))
    return known(p,["mode","priority","abc","abcAuto","loop","limit","steps","cfg","sampler","scheduler","denoise","Plan","ABC","Music"]) &&
        ["Guided","Auto"].includes(p.mode)&&["text","controls"].includes(p.priority)&&typeof p.abc==="boolean"&&(!("abcAuto" in p)||typeof p.abcAuto==="boolean")&&
        data.samplers.includes(p.sampler)&&data.schedulers.includes(p.scheduler)&&
        within(p.steps,1,10000,true)&&within(p.cfg,0,100)&&within(p.denoise,0,1)&&
        within(p.loop,1,20,true)&&within(p.limit,1,8192,true)&&
        ["Plan","ABC","Music"].every(k=>Array.isArray(p[k])&&p[k].length===5&&
            p[k].every((v,i)=>within(v,...ranges[i],i===1||i===4)))
}
function validate(doc,data){
    if(!known(doc,["version","presets"])||doc.version!==1||!Array.isArray(doc.presets))throw Error("format")
    const ids=new Set(), names=new Set()
    for(const p of doc.presets){
        if(!known(p,fields)||typeof p.id!=="string"||ids.has(p.id)||
           !(data.presets.some(x=>x.id===p.id)||/^user\.[a-z0-9-]+$/.test(p.id))||
           typeof p.name!=="string"||!p.name.trim()||typeof p.caption!=="string"||!p.caption.trim()||
           ("base" in p && typeof p.base!=="string")||typeof p.exact!=="boolean"||typeof p.vocal!=="string"||!["song","bed","speech"].includes(p.delivery)||
           !(p.bpm===null||Number.isSafeInteger(p.bpm)&&p.bpm>0)||!["Auto","3/4","4/4"].includes(p.meter)||
           !data.keys.includes(p.key)||("voice" in p&&!data.voices.includes(p.voice))||
           ("params" in p&&!validParams(p.params,data))||
           ("lora" in p&&(!known(p.lora,["enabled","name","strength","trigger"])||typeof p.lora.enabled!=="boolean"||
               typeof p.lora.name!=="string"||typeof p.lora.trigger!=="string"||!Number.isFinite(p.lora.strength)||
               p.lora.strength<0||p.lora.strength>2)))throw Error("format")
        ids.add(p.id)
        if(p.id.startsWith("user.")){
            const name=p.name.trim().toLowerCase()
            if(names.has(name))throw Error("duplicate")
            names.add(name)
        }
    }
    return doc.presets
}
async function read(data){
    const res=await api.fetchApi(path,{cache:"no-store"})
    if(res.status===404)return []
    if(!res.ok)throw Error("read")
    return validate(await res.json(),data)
}
function publish(list){
    entries=list
    changes.dispatchEvent(new Event("change"))
}
async function write(next,data){
    validate({version:1,presets:next},data)
    if(writing)throw Error("busy")
    writing=true
    try{
        const current=await read(data)
        if(JSON.stringify(current)!==JSON.stringify(entries)){
            publish(current)
            throw Error("stale")
        }
        const res=await api.fetchApi(path,{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({version:1,presets:next},null,2)})
        if(!res.ok)throw Error("write")
        publish(next)
    }finally{writing=false}
}
function catalog(data){
    const byId=new Map(entries.map(p=>[p.id,p]))
    const users=entries.filter(p=>p.id.startsWith("user.")).map(p=>({...p,category:mine,label:{en:p.name,ja:p.name}}))
    return [...users,...data.presets.map(p=>byId.has(p.id)?{...p,...byId.get(p.id),customized:true}:p)]
}
export function library({data,T,D,P,openDialog,element,current,select,changed,external}){
    function sync(){changed(catalog(data))}
    const built=id=>data.presets.find(p=>p.id===id)
    const saved=id=>entries.find(p=>p.id===id)
    const get=id=>catalog(data).find(p=>p.id===id)
    function start(){
        changes.addEventListener("change",sync)
        loading??=read(data).then(publish).catch(()=>{loading=null})
        sync()
    }
    function stop(){changes.removeEventListener("change",sync)}
    function message(err){
        const messages={
            format:T("プリセットの形式または設定値を確認してください。","Check preset format and settings."),
            duplicate:T("同名のプリセットがあります。","That preset name is already in use."),
            stale:T("別の画面で更新されました。開き直してください。","Changed elsewhere. Reopen the menu."),
            busy:T("保存中です。","Saving in progress.")
        }
        alert(messages[err.message]||T("プリセットを読み書きできません。","Cannot read or write presets."))
    }
    function button(parent,title,run,cls=""){
        const b=element("button",title,parent,cls)
        b.onclick=async()=>{
            b.disabled=true
            try{await run()}catch(e){message(e)}finally{b.disabled=false}
        }
        return b
    }
    function option(title,checked){
        const row=element("label","",P,"row")
        const box=element("input","",row)
        box.type="checkbox"
        box.checked=checked
        element("span",title,row)
        return box
    }
    function edit(asNew){
        const s=current(), prev=saved(s.style)
        P.replaceChildren()
        const id=asNew?"user."+Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join("-"):s.style
        const name=element("input","")
        name.id="presetName"
        name.placeholder=T("プリセット名","Preset name")
        name.ariaLabel=name.placeholder
        name.value=asNew?"":built(id)?.label.en||prev.name
        name.disabled=!!built(id)
        element("small",T("Caption・BPM・拍子・キーを保存。歌詞、秒数、Seed、モデルは含みません。","Saves caption, BPM, meter and key. Lyrics, duration, seed and model stay out."))
        const voice=option(T("言語を含める","Include language"),!!prev?.voice)
        const params=option(T("生成設定を含める","Include generation settings"),!!prev?.params)
        const lora=option(T("作曲LoRAを含める","Include composition LoRA"),!!prev?.lora)
        const row=element("div","",P,"row")
        button(row,T("戻る","Back"),menu)
        button(row,T("保存","Save"),async()=>{
            if(!name.value.trim()){name.focus();return}
            const next={id,name:name.value.trim(),caption:s.locked?s.caption:s.base,exact:s.locked,
                vocal:s.vocal,delivery:s.delivery||"song",bpm:s.bpm,meter:s.meter,key:s.key}
            if(s.locked)next.base=s.base
            if(voice.checked)next.voice=s.voice
            if(params.checked)next.params=JSON.parse(JSON.stringify(s.params))
            if(lora.checked)next.lora={...(s.lora??{enabled:false,name:"",strength:1,trigger:""})}
            if(prev&&!asNew&&!confirm(T("保存した設定を上書きしますか？","Overwrite saved settings?")))return
            await write([...entries.filter(p=>p.id!==id),next],data)
            D.close()
            select(get(id))
        },"accent right").id="savePreset"
        if(asNew)name.focus()
    }
    async function remove(p){
        const original=built(p.id)
        if(!confirm(original?T("カスタマイズを削除して標準に戻しますか？","Remove customization and restore factory style?"):
            T("削除しますか？ ","Delete preset? ")+p.name))return
        await write(entries.filter(x=>x.id!==p.id),data)
        if(current().style===p.id&&original)select(original,p)
        D.close()
    }
    function manage(){
        P.replaceChildren()
        const row=element("div","",P,"row")
        button(row,T("戻る","Back"),menu)
        button(row,T("JSON出力","Export JSON"),()=>{
            const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,presets:entries},null,2)],{type:"application/json"}))
            const a=document.createElement("a")
            a.href=url
            a.download="flash-dial-presets.json"
            a.click()
            setTimeout(()=>URL.revokeObjectURL(url),5000)
        }).id="exportPresets"
        const file=element("input","")
        file.type="file"
        file.accept=".json"
        file.hidden=true
        button(row,T("JSON読込","Import JSON"),()=>file.click()).id="importPresets"
        file.onchange=async()=>{
            try{
                if(!file.files.length)return
                const incoming=validate(JSON.parse(await file.files[0].text()),data)
                const merged=new Map(entries.map(p=>[p.id,p]))
                const conflicts=incoming.filter(p=>merged.has(p.id)).length
                if(!confirm(T(incoming.length+"件を読み込み、"+conflicts+"件を上書きしますか？","Import "+incoming.length+" and overwrite "+conflicts+"?")))return
                for(const p of incoming)merged.set(p.id,p)
                await write([...merged.values()],data)
                manage()
            }catch(e){message(e instanceof SyntaxError?Error("format"):e)}
            finally{file.value=""}
        }
        element("small",T("保存した設定を選ぶとノードに反映します。編集後は「この設定を保存」で更新できます。","Select a preset to apply it. Edit it on the node, then save to update."))
        for(const p of entries){
            const line=element("div","",P,"row")
            const item=get(p.id)
            button(line,item.label[T("ja","en")],()=>{
                if(current().locked&&!current().fromPreset&&!confirm(T("編集中のCaptionを置き換えますか？","Replace edited caption?")))return
                D.close()
                select(item)
            },"fill")
            button(line,built(p.id)?T("標準に戻す","Restore default"):T("削除","Delete"),()=>remove(p))
        }
    }
    function menu(){
        P.replaceChildren()
        const s=current(),prev=saved(s.style)
        if(external())element("small",T("外部Captionを使用中。保存するには接続を外してください。","Disconnect external caption before saving."))
        if(get(s.style))button(P,T("この設定を保存","Save current settings"),()=>edit(false)).disabled=external()
        button(P,T("名前を付けて保存…","Save as…"),()=>edit(true)).disabled=external()
        if(prev&&built(s.style))button(P,T("標準に戻す","Restore factory style"),()=>remove(prev)).id="factory"
        button(P,T("プリセット管理…","Manage presets…"),manage).id="manage"
    }
    return {start,stop,async open(){
        try{
            await loading
            if(!loading)publish(await read(data))
            openDialog(T("プリセット","Presets"))
            menu()
        }catch(e){message(e)}
    }}
}
