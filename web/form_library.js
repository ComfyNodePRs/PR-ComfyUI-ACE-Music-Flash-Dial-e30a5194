import {api} from "../../scripts/api.js"
import {forms,applyForm,validate,snapshot} from "./form_presets.js"
import {sum} from "./structure.js"

const path="/userdata/ace-music-flash-forms.json"
async function read(){
    const res=await api.fetchApi(path,{cache:"no-store"})
    if(res.status===404)return []
    if(!res.ok)throw Error("read")
    return validate(await res.json())
}

export function formLibrary({$,T,current,load,muted}){
    const row=$("formLibrary")
    row.innerHTML=`<strong>${T("構成プリセット","Arrangement")}</strong>
        <select id="forms" aria-label="${T("構成プリセット","Arrangement preset")}"></select>
        <select id="fitMode" aria-label="${T("長さ","Length")}"><option value="fit">${T("目標に合わせる","Fit target")}</option><option value="bars">${T("小節数を維持","Keep bars")}</option></select>
        <label class="check" id="recall"><input id="recallText" type="checkbox">${T("歌詞も復元","Restore lyrics")}</label>
        <button id="loadForm">${T("呼び出す","Load")}</button>
        <button id="manageForm">${T("保存・管理","Save & manage")}</button>
        <div id="formManager" class="flex" hidden>
        <input id="formName" type="text" placeholder="${T("プリセット名","Preset name")}">
        <label class="check"><input id="saveText" type="checkbox">${T("歌詞も保存","Include lyrics")}</label>
        <button id="saveForm" class="primary">${T("保存","Save")}</button>
        <button id="removeForm">${T("削除","Delete")}</button>
        <small>${T("演奏指定もユーザー別に保存。曲調・BPMは含みません。","Includes performance settings per user. Style and BPM are excluded.")}</small></div>
        <small id="formStatus" role="status"></small>`
    let entries=[],busy=false,ready=false
    const select=$("forms"),status=$("formStatus"),manager=$("formManager"),name=$("formName")
    const mine=()=>select.value.startsWith("user.")?entries[Number(select.value.slice(5))]:null
    const selected=()=>mine()||forms.find(f=>f.id===select.value)
    const errors={
        instrumental:T("この構成には歌唱区間がありません。歌詞を保持するため変更しませんでした。","No vocal sections. Kept the current lyrics and arrangement."),
        held:T("退避中の歌詞があります。歌唱タグに戻してから呼び出してください。","Restore held lyrics to vocal sections before loading."),
        short:T("固定区間または最小小節数が目標に収まりません。「小節数を維持」を選んでください。","Locked or minimum bars do not fit. Choose Keep bars."),
        duration:T("このテンポでは上限秒数を超えます。目標に合わせてください。","Too long at this tempo. Choose Fit target."),
        stale:T("別の画面で変更されました。更新した一覧を確認してください。","Another window changed the list. Review the refreshed entries."),
        read:T("ユーザー設定を読み込めません。既存ファイルは保持しました。","Could not read the library. Existing data is intact."),
        write:T("保存できませんでした。ComfyUIとの接続を確認してください。","Save failed. Check the connection to ComfyUI.")
    }
    function buttons(){
        $("removeForm").disabled=busy||!ready||!mine()
        $("saveForm").disabled=busy||!ready
        $("loadForm").disabled=busy||!selected()
        select.disabled=busy
    }
    function selectForm(){
        const f=selected()
        $("fitMode").value=mine()?"bars":"fit"
        $("recall").hidden=!mine()?.lyrics||muted
        $("recallText").checked=false
        $("saveText").checked=false
        name.value=mine()?.name||""
        status.textContent=""
        select.title=f?f.parts.map(p=>p.kind+" "+p.bars).join(" → "):""
        buttons()
    }
    function rebuild(chosen){
        select.replaceChildren(new Option(T("構成を選択…","Choose a form…"),""))
        function group(label,list,user){
            const g=document.createElement("optgroup");g.label=label
            list.forEach((f,i)=>{
                const option=new Option((user?f.name:T(f.ja,f.en))+" · "+sum(f.parts)+T("小節"," bars")+(f.lyrics?T(" ＋歌詞"," + lyrics"):""),user?"user."+i:f.id)
                option.title=f.parts.map(p=>p.kind+" "+p.bars).join(" → ")
                g.append(option)
            })
            if(list.length)select.append(g)
        }
        group(T("マイ構成","My arrangements"),entries,true)
        group(T("標準","Built-in"),forms,false)
        select.value=chosen||""
        selectForm()
    }
    select.onchange=selectForm
    $("manageForm").onclick=()=>{manager.hidden=!manager.hidden;if(!manager.hidden)name.focus()}
    $("loadForm").onclick=()=>{
        const f=selected(),lyrics=!!(f?.lyrics&&$("recallText").checked&&!muted)
        if(!f)return
        if(lyrics&&!confirm(T("編集中の歌詞を保存済みの歌詞に置き換えますか？","Replace draft lyrics with the saved lyrics?")))return
        try{
            const next=applyForm(current(),f,$("fitMode").value==="fit",lyrics)
            load(next)
            status.textContent=T("編集中の構成に反映。↶ で取り消せます。","Draft loaded. Use ↶ to undo.")
        }catch(e){status.textContent=errors[e.message]||errors.read}
    }
    async function write(next,index){
        if(busy||!ready)return
        busy=true;buttons()
        try{
            const old=await read()
            if(JSON.stringify(old)!==JSON.stringify(entries)){
                entries=old;rebuild();throw Error("stale")
            }
            const doc={version:1,forms:next}
            validate(doc)
            const res=await api.fetchApi(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(doc)})
            if(!res.ok)throw Error("write")
            entries=next;rebuild(index===undefined?"":"user."+index)
            status.textContent=index===undefined?T("削除しました。","Deleted."):T("保存しました。","Saved.")
        }catch(e){status.textContent=errors[e.message]||errors.write}
        finally{busy=false;buttons()}
    }
    $("saveForm").onclick=()=>{
        const key=name.value.trim()
        if(!key){status.textContent=T("名前を入力してください。","Enter a name.");name.focus();return}
        const next=entries.slice(),i=next.findIndex(f=>f.name===key)
        const overwrite=i>=0&&next[i].lyrics&&!$("saveText").checked?
            T(" の保存済み歌詞を除いて上書きしますか？"," · Replace and remove saved lyrics?"):
            T(" を上書きしますか？"," · Replace this preset?")
        if(i>=0&&!confirm(key+overwrite))return
        const index=i<0?next.length:i
        next[index]=snapshot(current(),key,$("saveText").checked)
        write(next,index)
    }
    $("removeForm").onclick=()=>{
        const f=mine()
        if(f&&confirm(f.name+T(" を削除しますか？"," · Delete this preset?")))write(entries.filter(p=>p!==f))
    }
    rebuild()
    read().then(list=>{
        entries=list;ready=true
        if(list.length){
            const pending=name.value
            rebuild(select.value)
            name.value=pending
        }
        buttons()
    }).catch(()=>{status.textContent=errors.read})
}
