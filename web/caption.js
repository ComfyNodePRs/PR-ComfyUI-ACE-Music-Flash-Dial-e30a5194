import {modelInfo} from "./ai_settings.js"
import { post } from "./assistant.js"

export function captionDialog({D,P,T,element,openDialog,state,apply,write,ai,onDrafts}) {
    const initial=state()
    openDialog(T("Captionを編集","Edit Caption"))
    const row=()=>element("div","",P,"row caprow")
    element("small",modelInfo(T)+T(" · 生成・AI設定で変更 · 完了時に自動解放"," · Music & AI settings · Auto-unload"))
    const top=row()
    const base=element("select","",top)
    base.ariaLabel=T("ベース","Base")
    base.add(new Option(T("現在のCaption","Current caption"),"current"))
    if(initial.preset)base.add(new Option(T("プリセット","Preset"),"preset"))
    base.add(new Option(T("自由生成","Start fresh"),"free"))
    const gen=element("button",T("AI生成","Generate"),top,"accent")
    gen.id="capgen"
    const stop=element("button",T("停止して解放","Stop & unload"),top)
    const idea=element("textarea","")
    idea.id="capidea"
    idea.placeholder=T("どんな曲にしたいですか？ 例：少し切ない女声で、最後はオルゴールだけ。","Describe the sound, e.g. wistful female vocals, ending with music box alone.")
    idea.ariaLabel=T("曲調のリクエスト","Describe the music")
    const status=element("small","")
    status.setAttribute("role","status")
    const tabs=row()
    const box=element("textarea","")
    box.id="capdraft"
    box.ariaLabel="Caption"
    box.value=initial.caption
    const bottom=row()
    const cancel=element("button",T("閉じる","Close"),bottom)
    const save=element("button",T("反映","Apply"),bottom,"right")
    const next=element("button",T("反映して作詞","Apply & write lyrics"),bottom,"accent")
    next.hidden=initial.noLyrics
    let job=null, drafts=[], index=0, saved=false
    const labels=[T("生成前","Before"),T("初稿","Draft"),T("修正案","Revision")]
    function sync(){
        for(const b of [gen,base,idea,save,next,...tabs.children])b.disabled=!!job
        stop.hidden=!job
        box.readOnly=!!job
        tabs.hidden=!drafts.length
        for(const [i,b] of [...tabs.children].entries()) b.setAttribute("aria-pressed",i===index)
    }
    function switchTo(i){
        drafts[index]=box.value
        index=i
        box.value=drafts[i]
        sync()
    }
    function abort(){
        if(job)post({job,action:"stop"}).catch(()=>{status.textContent=T("停止を確認できません","Could not confirm stop")})
    }
    function close(){
        if(!job && (idea.value || drafts.length || box.value!==initial.caption) &&
            !confirm(T("未反映の編集を破棄しますか？","Discard unapplied changes?")))return
        D.close()
    }
    const x=D.querySelector("#close"), previous=x.onclick
    x.onclick=cancel.onclick=close
    D.oncancel=e=>{e.preventDefault();close()}
    D.addEventListener("close",()=>{
        abort()
        job=null
        x.onclick=previous
        D.oncancel=null
        if(saved)write()
    },{once:true})
    stop.onclick=abort
    save.onclick=next.onclick=e=>{
        if(job)return
        if(JSON.stringify(initial)!==JSON.stringify(state())){
            status.textContent=T("設定が変わりました。開き直してください","Settings changed. Reopen the editor.")
            return
        }
        if(box.value!==initial.caption)apply(box.value)
        saved=e.currentTarget===next
        D.close()
    }
    gen.onclick=async()=>{
        if(job)return
        if(!idea.value.trim()){idea.focus();status.textContent=T("曲調を入力してください","Describe the music first.");return}
        if(drafts.length&&!confirm(T("今の文章を生成前に残して候補を更新しますか？","Keep current text and replace the other drafts?")))return
        const before=box.value
        const id=Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")
        job=id
        status.textContent=T("生成・確認中… 完了後に自動解放します","Generating and checking… Auto-unload on completion.")
        sync()
        try{
            const {style,voice,seconds,delivery}=initial
            const source=base.value==="free"?"":base.value==="preset"?initial.preset:before
            const result=await post({job:id,action:"caption",base:source,text:idea.value,
                style:base.value==="free"?"":style,voice,seconds,delivery})
            if(job!==id||!D.open)return
            onDrafts(result.answers)
            drafts=[before,...result.answers]
            index=0
            tabs.replaceChildren()
            drafts.forEach((_,i)=>element("button",labels[i],tabs).onclick=()=>switchTo(i))
            switchTo(result.selected+1)
            base.value="current"
            status.textContent=result.review?T("モデル解放済み。指定が抜けていないか確認してください","Unloaded. Check for missing details."):
                T("モデル解放済み。候補を編集して反映できます","Unloaded. Review or edit before applying.")
        }catch(err){
            const errors={cancelled:T("停止して解放しました","Stopped and unloaded"),busy:T("ほかの生成が終わるまでお待ちください","Wait for other jobs to finish."),
                model:T("GGUF未検出。生成・AI設定で再検出してください","GGUF missing. Rescan in Music & AI settings."),runtime:T("llama-server未検出。生成・AI設定を確認してください","llama-server missing. Check Music & AI settings."),
                settings:T("生成・AI設定で文章AIを再設定してください","Check your text AI settings."),
                context:T("入力を短くしてください","Shorten the input"),missing:T("ComfyUIを再起動してください","Restart ComfyUI")}
            status.textContent=errors[err.message]||T("生成できませんでした。入力とモデルを確認してください","Generation failed. Check the request and model.")
        }finally{
            if(job===id){job=null;sync()}
        }
    }
    sync()
    if(ai)idea.focus();else box.focus()
}
