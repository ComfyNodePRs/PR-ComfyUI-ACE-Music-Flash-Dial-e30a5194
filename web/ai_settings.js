import {api} from "../../scripts/api.js"

const path="/ace-flash-dial/ai-settings"
const events=new EventTarget()
let latest, pending, lastRun
export function recordRun(result){
    if(result.trace)lastRun={trace:result.trace,model:result.model}
}
async function request(value){
    const req=value?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)}:{cache:"no-store"}
    const res=await api.fetchApi(path,req)
    if(!res.ok)throw Error(String(res.status))
    const data=await res.json()
    latest=data
    events.dispatchEvent(new Event("refresh"))
    return data
}
function read(){
    return pending??=request().finally(()=>pending=null)
}
function choice(data,prefs,k){
    const list=data.choices[k]
    return prefs[k]==="auto"?list[0]:list.find(x=>x.id===prefs[k])
}
export function modelInfo(T){
    if(!latest)return T("AI設定を確認","Check AI settings")
    if(latest.invalid)return T("AI設定を再保存","Reset AI settings")
    const item=choice(latest,latest.settings,"model")
    if(!item)return T("GGUF 未検出","GGUF missing")
    if(!choice(latest,latest.settings,"runtime"))return T("実行環境なし","Runtime missing")
    return "LLM · "+item.name.split("/").pop().replace(/\.gguf$/i,"")
}
export function watchAI(fn){
    events.addEventListener("refresh",fn)
    if(latest)fn()
    else read().catch(fn)
    return ()=>events.removeEventListener("refresh",fn)
}
const titles={
    caption:["Caption 初稿","Caption"],repair:["Caption 修正","Revision"],write:["作詞","Lyrics"],arrange:["タグ追加","Tagging"]
}
const fields={
    context:["コンテキスト","Context","入出力を合わせたトークン数。大きいほどメモリを使います。","Token budget for input and output. Larger values use more memory."],
    layers:["GPUレイヤー","GPU layers","999で全層をGPUへ要求、0でCPU。実際の配置は実行環境に依存します。","999 requests full offload. 0 uses CPU. Actual placement depends on the runtime."],
    threads:["CPUスレッド","CPU threads","生成・入力処理のスレッド数","CPU threads for generation and prompt processing"],
    seed:["文章AIのSeed","Text seed","−1で毎回ランダム。固定時は2回目以降に1ずつ加算。楽曲のSeedとは独立。","−1 randomizes each call. Fixed seeds increment on subsequent calls, independent of the music seed."],
    temperature:["Temperature","Temperature","高いほど言い回しが変化します。","Higher values increase variation."],
    top_k:["Top K","Top K","候補を確率上位の指定数に絞ります。","Keep at most this many likely tokens."],
    top_p:["Top P","Top P","累積確率による候補の絞り込み。","Keep tokens up to this cumulative probability."],
    min_p:["Min P","Min P","最有力候補に対する確率の下限。0で無効。","Minimum probability relative to the most likely token. 0 disables it."],
    repeat_penalty:["反復ペナルティ","Repeat penalty","同じ語の反復を抑制します。1で無効。","Discourages repeated tokens. 1 disables it."],
    presence_penalty:["出現ペナルティ","Presence penalty","既出の語に対する補正。0で無効。","Adjusts tokens seen before. 0 disables it."],
    max_tokens:["最大出力トークン","Max output tokens","JSON形式を含む1回の上限。小さすぎると生成に失敗します。","Output limit per call including JSON. A low limit can truncate results."]
}

export function aiPanel({root,add,T,onChange}){
    const tr=k=>T(...titles[k])
    let data,draft,stage="caption",changed=false,loading=false
    const text=(ja,en,parent=root)=>add("small",T(ja,en),parent)
    function redraw(){
        root.replaceChildren()
        const row=add("div","",root,"row dialRow")
        const status=add("strong","",row,"fill")
        const rescan=add("button",T("再検出","Rescan"),row)
        rescan.onclick=()=>{rescan.disabled=true;load(true)}
        const selectors={}
        for(const [k,ja,en] of [["model","文章モデル（GGUF）","Text model (GGUF)"],["runtime","実行環境（llama-server）","Runtime (llama-server)"]]){
            const label=add("label","",root)
            add("span",T(ja,en),label)
            const field=selectors[k]=add("select","",label)
            field.id="ai-"+k
            const options=data.choices[k]
            const name=o=>o.name+"  ·  "+o.source
            field.add(new Option(T("自動","Auto")+" — "+(options.length?name(options[0]):T("未検出","Not found")),"auto"))
            for(const item of options)field.add(new Option(name(item),item.id))
            if(draft[k]!=="auto"&&!choice(data,draft,k))field.add(new Option(T("保存した候補が見つかりません","Saved selection missing"),draft[k]))
            field.value=draft[k]
            field.onchange=()=>{draft[k]=field.value;mark();update()}
        }
        const guide=add("details","",root)
        add("summary",T("導入方法・検出先","Setup and discovery"),guide)
        const summary=add("small","",guide)
        text("① Qwen3.5-4B-Q4_K_S.gguf を ComfyUI/models/LLM に配置。② llama.cpp の llama-server をPATHに追加。③ ComfyUIを再起動。LM Studioの起動は不要です。","Place Qwen3.5-4B-Q4_K_S.gguf under ComfyUI/models/LLM, put llama-server from llama.cpp on PATH, then restart ComfyUI. LM Studio need not be running.",guide)
        text("既存のLM StudioモデルとWindows CUDA 13 AVX2版も検出。環境変数 FLASH_DIAL_GGUF / FLASH_DIAL_LLAMA_SERVER を指定した場合、そのファイルだけを使います。","Also detects LM Studio models and Windows CUDA 13 AVX2 runtimes. FLASH_DIAL_GGUF and FLASH_DIAL_LLAMA_SERVER override the corresponding discovery list.",guide)
        function update(){
            const m=choice(data,draft,"model"),r=choice(data,draft,"runtime")
            const missing=[!m&&"GGUF",!r&&"llama-server"].filter(Boolean).join(" / ")
            status.textContent=missing?missing+T(" 未検出"," missing"):data.busy?T("文章AI 実行中","Text AI running"):T("モデル・実行環境を検出","Model and runtime found")
            status.classList.toggle("needsSetup",!!missing)
            summary.textContent=[m&&m.source+" / "+m.name,r&&r.source+" / "+r.name].filter(Boolean).join("\n")
            for(const f of Object.values(selectors))f.title=f.selectedOptions[0].text
            if(missing)guide.open=true
        }
        update()
        const title=add("div","",root,"row dialRow")
        add("strong",T("推論設定","Sampling"),title)
        const reset=add("button",T("この用途を初期化","Reset task"),title,"flat right")
        reset.onclick=()=>{draft[stage]=structuredClone(data.defaults[stage]);mark();redraw()}
        const tabs=add("div","",root,"row dialRow")
        function numbers(parent,obj,ranges){
            const grid=add("div","",parent,"settings")
            for(const [k,[min,max,step]] of Object.entries(ranges)){
                const label=add("label","",grid)
                const [ja,en,jTip,eTip]=fields[k]
                label.title=T(jTip,eTip)
                add("span",T(ja,en),label)
                const f=add("input","",label)
                Object.assign(f,{type:"number",min,max,step,required:true,value:obj[k],id:"ai-"+k,title:label.title})
                f.oninput=()=>{obj[k]=f.valueAsNumber;mark()}
            }
        }
        const group=add("div","",root)
        const taskHint=text("","")
        const buttons={}
        function switchTask(key){
            const invalid=group.querySelector(":invalid")
            if(invalid){invalid.reportValidity();return}
            stage=key
            for(const [k,b] of Object.entries(buttons))b.setAttribute("aria-pressed",k===key)
            group.replaceChildren()
            numbers(group,draft[key],data.ranges)
            taskHint.textContent={
                caption:T("プリセットと指示から英語のCaptionを作ります。","Writes an English caption from the preset and request."),
                repair:T("初稿に不足や矛盾があるときだけ、最大1回修正します。","Runs at most once if the draft fails checks."),
                write:T("標準は1案、じっくりは2案。出力形式の不備は再試行します。","One draft in Standard, two in Quality. Invalid responses are retried."),
                arrange:T("歌詞本文を残し、節の分類にAIを使います。短い歌詞ではAIを呼ばない場合があります。","Classifies sections while preserving the lyrics. Short inputs can skip inference.")
            }[key]
        }
        for(const key of Object.keys(titles)){
            const b=buttons[key]=add("button",tr(key),tabs)
            b.onclick=()=>switchTask(key)
        }
        switchTask(stage)
        const shared=add("details","",root)
        add("summary",T("共通設定 · GPU・CPU・Seed","Runtime · GPU, CPU and seed"),shared)
        numbers(shared,draft,data.limits)
        text("Seed −1 はランダム。固定値は試行ごとに +1。GPUレイヤー 999 は全層を要求、0 は CPU。","Seed −1 is random. Fixed seeds increment per attempt. GPU layers 999 requests full offload, 0 uses CPU.",shared)
        title.before(shared)
        text("Thinking OFF · JSON出力 · 処理ごとに自動解放。文章AIの設定はこのComfyUIユーザーで共有します。","Thinking off · JSON output · automatic unload after each job. Text settings apply to this ComfyUI user.")
        if(lastRun){
            const trace=add("details","",root)
            add("summary",T("直近の実行内容とシステム指示","Last run and system instructions"),trace)
            text(lastRun.model||"LLM OFF",lastRun.model||"LLM OFF",trace)
            for(const {stage,system,...args} of lastRun.trace){
                add("strong",tr(stage),trace)
                add("pre",Object.entries(args).map(([k,v])=>k+" = "+v).join("  ")+"\n\n"+system,trace)
            }
        }
    }
    function mark(){changed=true;onChange()}
    async function load(preserve=false){
        loading=true
        const note=text("検出中…","Checking…")
        try{
            const next=await read()
            data=next
            if(!preserve||!draft)draft=structuredClone(next.settings)
            redraw()
            if(next.invalid){mark();root.prepend(add("small",T("保存値が不正です。初期値を確認して再保存してください。","Invalid stored settings. Check the defaults and save again."),root,"needsSetup"))}
        }catch{
            root.replaceChildren()
            text("文章AI設定を取得できません。ComfyUI再起動後に再読み込みしてください。","AI settings unavailable. Restart ComfyUI and refresh the browser.")
            add("button",T("再試行","Retry"),root).onclick=()=>load(true)
        }finally{note.remove();loading=false}
    }
    load()
    return {
        reset(){if(data){draft=structuredClone(data.defaults);mark();redraw()}},
        async save(){
            if(!changed)return
            if(loading)throw Error(T("検出完了をお待ちください","Wait for discovery to finish."))
            for(const k of ["model","runtime"])if(draft[k]!=="auto"&&!choice(data,draft,k))throw Error(T("見つからない候補を選び直してください","Replace the missing selection."))
            for(const k of Object.keys(titles))if(draft[k].max_tokens>=draft.context)throw Error(tr(k)+T(" の最大出力をコンテキスト未満にしてください"," needs a smaller output limit than the context."))
            try{await request(draft)}catch{throw Error(T("保存できません。再検出して設定値を確認してください。","Save failed. Rescan and check the settings."))}
            changed=false
        }
    }
}
