import {modelInfo,recordRun} from "./ai_settings.js"
import { api } from "../../scripts/api.js"

export async function post(body){
    const response=await api.fetchApi("/ace-flash-dial/lyrics",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
    if(response.status===404)throw Error("missing")
    const result=await response.json()
    if(!response.ok)throw Error(result.error)
    if(body.action!=="stop")recordRun(result)
    return result
}

export function assistant(root, T, get, blocked, box, update, sheet=false) {
    const panel = document.createElement("section")
    box.before(panel)
    panel.innerHTML = '<div id="aiName" style="font-size:12px;color:#bed1e0;overflow-wrap:anywhere;margin-bottom:6px"></div><div class="actions"><button id="write"></button><button id="arrange"></button><button id="stop" hidden></button></div>'+
        '<div id="compose" hidden><textarea id="idea" rows="2"></textarea>'+
        '<details><summary></summary><div class="actions"><input id="phrase"><select id="where"></select></div></details>'+
        '<div class="actions"><select id="quality"></select><button id="generate"></button></div></div>'+
        '<label id="caplink"><input type="checkbox" checked><span></span></label><div id="choices" class="actions" hidden></div><div id="status" role="status"></div>'
    const el = id=>panel.querySelector(id)
    const write=el("#write"), compose=el("#compose"), arrange=el("#arrange"), idea=el("#idea")
    const phrase=el("#phrase"), where=el("#where"), quality=el("#quality"), submit=el("#generate")
    const status=el("#status"), stop=el("#stop"), choices=el("#choices")
    const apply=root.querySelector("#apply")
    let draftAction="", job=null, drafts=[], index=0, message="", disabled=false
    function options(select, pairs){
        const prev=select.value
        select.replaceChildren(...pairs.map(([k,ja,en])=>new Option(T(ja,en),k)))
        if(prev)select.value=prev
    }
    function sync(){
        const busy=!!job
        el("#aiName").textContent=modelInfo(T)+T(" · 完了時に自動解放"," · Auto-unload")
        write.textContent=T("おまかせ作詞","Write lyrics")
        write.setAttribute("aria-expanded",!compose.hidden)
        arrange.textContent=T("構成タグを追加","Add section tags")
        stop.textContent=T("停止して解放","Stop & unload")
        stop.hidden=!busy
        idea.ariaLabel=T("曲の題材","Song idea")
        idea.placeholder=T("例：晴れた野原で女の子が花を摘んでいる","A girl picking flowers in a sunny meadow")
        el("summary").textContent=T("残したいフレーズ（任意）","Keep a phrase (optional)")+(phrase.value && !el("details").open?" •":"")
        phrase.placeholder=phrase.ariaLabel=T("そのまま歌う一行","One line, exactly as written")
        where.ariaLabel=T("挿入位置","Placement")
        quality.ariaLabel=T("候補数","Candidates")
        options(where,[["auto","自動","Auto"],["first","最初の行","First line"],["verse","Aメロ","Verse"],["chorus","サビ","Chorus"],["last","最後の行","Last line"]])
        options(quality,[["fast","標準・1案","Standard · 1"],["quality","じっくり・2案","Quality · 2"]])
        submit.textContent=T("歌詞の下書きを作成","Generate lyrics")
        el("#caplink span").textContent=get().externalCaption?T("外部Captionは参照できません","External caption unavailable"):
            T("Captionの曲調と構成を反映","Follow caption mood and structure")
        disabled=blocked()
        for(const b of panel.querySelectorAll("input,textarea,button:not(#stop),select"))b.disabled=busy||disabled
        for(const b of root.querySelectorAll("nav button,nav select"))b.disabled=busy
        el("#caplink input").disabled=busy||disabled||get().externalCaption
        box.readOnly=busy
        apply.disabled=disabled||busy
        status.textContent=message
        if(sheet){
            el("#aiName").hidden=compose.hidden
            el("#caplink").hidden=compose.hidden
            apply.hidden=!drafts.length
        }
        choices.hidden=!drafts.length
        choices.replaceChildren(...drafts.map((v,i)=>{
            const b=document.createElement("button")
            b.textContent=i?T("候補 "+i,"Draft "+i):T("生成前","Before")
            b.setAttribute("aria-pressed",index===i)
            b.disabled=busy
            b.onclick=()=>{
                drafts[index]=box.value
                index=i
                box.value=drafts[i]
                message=""
                update()
            }
            return b
        }))
    }
    write.onclick=()=>{compose.hidden=!compose.hidden;sync();if(!compose.hidden)idea.focus()}
    el("details").ontoggle=sync
    const config=()=>{
        const c=get()
        const state={seconds:Number(c.duration),style:c.styleName,voice:c.voice,bpm:c.bpm,meter:c.meter}
        if(el("#caplink input").checked&&!c.externalCaption)
            Object.assign(state,{caption:c.arrangement,bpm:c.bpm,meter:c.meter})
        if(sheet&&state.caption&&c.key&&c.key!=="Auto")state.caption+=" Key: "+c.key+"."
        return state
    }
    async function run(action){
        if(job||blocked())return
        const before=box.value, writing=action==="write", text=writing?idea.value:before
        if(!text.trim()){message=writing?T("題材を入力してください","Enter a song idea"):T("下の欄に歌詞を入力してください","Enter lyrics below");sync();return}
        if(drafts.length && !confirm(T("今の歌詞を残して、ほかの候補を置き換えますか？","Keep the current text and replace the other drafts?")))return
        const state=config(), target=get().dialId
        const id=Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")
        job=id
        message=T("生成中… 完了後に自動解放します","Generating… Auto-unload on completion")
        sync()
        try{
            const {answers}=await post({...state,job:id,action,text,quality:quality.value==="quality",phrase:writing?phrase.value:"",position:where.value})
            if(job!==id)return
            if(blocked()||get().dialId!==target||JSON.stringify(config())!==JSON.stringify(state)||box.value!==before){
                message=T("設定が変わったため、もう一度生成してください","Settings changed. Generate again.")
                return
            }
            if(answers.length===1&&answers[0]===before){message=T("追加できるタグはありません","No new tags to add");return}
            compose.hidden=true
            get().onDrafts(answers)
            draftAction=action
            drafts=[before,...answers]
            index=1
            box.value=answers[0]
            const dense=!writing && text.split(/\r?\n/).filter(l=>l.trim()).length*3>state.seconds
            message=dense?T("歌詞が尺に収まらない可能性があります。原文は保持しました。","Lyrics may exceed the duration. Original preserved."):
                T("下書きです。確認後に「この歌詞を使う」を押してください","Draft ready. Review it and choose Use these lyrics.")
        }catch(err){
            const errors={
                missing:T("ComfyUI を再起動してください","Restart ComfyUI to load the lyrics service."),
                settings:T("生成・AI設定で文章AIの設定を保存し直してください","Save text settings again in Music & AI settings."),
                model:T("GGUFが見つかりません。生成・AI設定で再検出してください","GGUF missing. Rescan in Music & AI settings."),
                runtime:T("llama-server が見つかりません。生成・AI設定で再検出してください","llama-server missing. See setup guide."),
                busy:T("別の生成が終わってからお試しください","Wait for the current job to finish."),
                empty:T("歌詞本文を入力してください","Enter lyrics first."),
                cancelled:T("停止し、モデルを解放しました","Stopped and unloaded."),
                context:T("入力の長さやモデル設定を確認してください","Check input length and model settings."),
                load:T("モデルを読み込めません。空きメモリを確認してください","Cannot load model. Check available memory.")
            }
            if(job===id)message=errors[err.message]||T("生成できませんでした。再試行してください","Could not generate. Please retry.")
        }finally{
            if(job===id){job=null;update()}
        }
    }
    submit.onclick=()=>run("write")
    arrange.onclick=()=>run("arrange")
    function cancel(){
        if(job)post({job,action:"stop"}).catch(()=>{status.textContent=T("停止を確認できません","Could not confirm stop")})
    }
    stop.onclick=cancel
    return {sync,draftAction:()=>draftAction,hasDrafts:()=>drafts.length>0,busy:()=>!!job,compose(){compose.hidden=false;sync();idea.focus()},dirty:()=>!!drafts.length||!!job,reset(){
        cancel()
        if(!sheet)el("#caplink input").checked=true
        job=null;drafts=[];index=0;message="";compose.hidden=true
        idea.value=phrase.value="";el("details").open=false;where.value="auto"
    }}
}
