import {propose,sections} from "./structure.js"
import {timeline} from "./timeline.js"
import {recommendDuration} from "./duration.js"
import { vocalUI, describeVoice } from "./vocal.js"
import {lyricsType,registerDial,openSheet,hasPendingLyrics,applyStructure} from "./sheet.js"
import {showResults} from "./results.js"
import {aiPanel, modelInfo, watchAI} from "./ai_settings.js"
import {preview,draw,retake} from "./score.js"
import {historyEditor, lastTake} from "./history.js"
import {planEditor} from "./plan.js"
import { captionDialog } from "./caption.js"
import { library } from "./library.js"
import { lyricsEditor } from "./lyrics.js"
import { app } from "../../scripts/app.js"
import { api } from "../../scripts/api.js"
import { template } from "./template.js"

import {matches} from "./style_search.js"

const id = "Ukr8AceMusicFlashDial"
const activeLora=s=>s?.enabled&&s.strength>0?s:null
const controls = ["model","duration","bpm","meter","key","voice","caption","lyrics","seed","random"]
const randomSeed = () => String(Math.floor(Math.random() * Number.MAX_SAFE_INTEGER))
const linked = (node, name) => node.inputs?.some(i => i.name === name && i.link != null)
function opts(el, pairs, selected) {
    el.replaceChildren(...pairs.map(([id, label]) => new Option(label, id)))
    el.value = selected
}
function named(el, title) {
    el.title = title
    el.setAttribute("aria-label", title)
}
function preference(key, fallback) {
    try { return JSON.parse(localStorage.getItem("flashDial."+key)) ?? fallback }
    catch { return fallback }
}
function remember(key,value) {
    try { localStorage.setItem("flashDial."+key,JSON.stringify(value)) } catch {}
}

function install(node, spec) {
    const raw = node.widgets.find(w=>w.name==="config")
    if (!raw || !node.addDOMWidget) return
    const data = spec.dial
    let presets = data.presets
    const initial = JSON.parse(spec.default)
    // Old graphs serialize only abc. Keep those explicit choices until the user opts in.
    const recommend=state=>{
        if(state.inst||(state.delivery??"song")!=="song")return false
        const role=state.singer?.role
        return role?data.abcRoles?.includes(String(role))===true:data.abcStyles?.includes(state.style)===true
    }
    initial.params.abcAuto=true
    initial.params.abc=recommend(initial)
    const defaults = JSON.stringify(initial.params)
    const host = document.createElement("div")
    host.className = "ace-flash-dial"
    const root = host.attachShadow({mode:"open"})
    root.innerHTML = template
    const $ = key => root.getElementById(key)
    const D = $("modal"), P = $("panel")
    const preset = () => presets.find(p=>p.id===c.style)
    let c, undo, jp, category, lastWires, lastRaw
    const T = (ja,en) => jp ? ja : en
    const label = x => jp ? x.ja : x.en
    const favs = () => new Set(preference("favorites",[]))
    const locale = () => $("locale").value==="auto" ? String(app.ui.settings.getSettingValue("Comfy.Locale")||"en").startsWith("ja") : $("locale").value==="ja"
    const text = (key, value) => { $(key).textContent = value }
    const setVal = (key,value) => {
        const str = String(value ?? "")
        if ($(key).value !== str) $(key).value = str
    }
    const wires = () => JSON.stringify([wireInfo("caption"),wireInfo("lyrics")])
    function pickLists() {
        const favorites = favs()
        const cats = new Map(presets.map(p=>[p.category.id,label(p.category)]))
        if (presets.some(p=>favorites.has(p.id))) cats.set("*",T("★ お気に入り","★ Favorites"))
        if (!cats.has(category) || (category==="*"&&!favorites.has(c.style))) category = preset()?.category.id
        if (!category) cats.set("missing",T("保存済み","Saved"))
        opts($("cat"),[...cats],category||"missing")
        const list = presets.filter(p=>category==="*" ? favorites.has(p.id) : p.category.id===category)
        opts($("style"),list.length ? list.map(p=>[p.id,label(p.label)+(p.customized?" •":"")]) : [[c.style,c.style]],c.style)
        $("style").title = $("style").selectedOptions[0]?.text || c.style
        $("fav").disabled = !preset()
        text("fav",favorites.has(c.style)?"★":"☆")
        $("fav").classList.toggle("gold",favorites.has(c.style))
        $("fav").setAttribute("aria-pressed",favorites.has(c.style))
        const range = preset()?.suggested_range
        text("range",range?.length?range.join("–")+" BPM":"")
    }
    function translate(){
        jp = locale()
        host.lang = jp?"ja":"en"
        root.querySelectorAll("[data-t]").forEach(el=>el.textContent=el.dataset.t.split("|")[jp?0:1])
        const models = data.models.slice()
        if (!models.includes(c.model)) models.unshift(c.model)
        opts($("model"),models.map(m=>[m,m?(data.models.includes(m)?m:"⚠ "+m):T("モデルを選択","Select checkpoint")]),c.model)
        opts($("voice"),data.voices.map(v=>{
            const trial=v!=="Auto"&&data.exampleVoices&&!data.exampleVoices.includes(v)
            return [v,T(data.voiceLabels?.[v]||v,v)+(trial?T("（試験）"," (trial)"):"")]
        }),c.voice)
        named($("voice"),T("歌唱言語。試験は公式作例にない言語です。歌詞の翻訳は行いません。","Vocal language. Trial languages have no official examples. Does not translate lyrics."))
        opts($("key"),data.keys.map(k=>[k,k]),c.key)
        opts($("random"),[["randomize",T("ランダム","Randomize")],["fixed",T("固定","Fixed")]],c.random)
        text("details",T("生成・AI設定","Music & AI settings"))
        text("dice","⚄")
        for (const [name,ja,en] of [["menu","プリセット","Presets"],["dice","Seedを振り直す","Roll seed"],["fav","お気に入りを切り替え","Toggle favorite"],
             ["search","スタイル検索","Find style"],["undo","変更を元に戻す","Undo change"],["close","閉じる","Close"],
             ["times","上限秒数の候補","Duration presets"],["random","次のSeed","Next seed"],["cat","ジャンル","Category"],
             ["style","スタイル","Style"],["locale","表示言語","UI language"],["model","モデル","Model"]]) named($(name),T(ja,en))
        for (const k of ["capedit","lyredit"]) {
            text(k,"⛶")
            named($(k),T("拡大編集","Expand editor"))
        }
        named($("capresize"),T("上下にドラッグで高さを調整・クリックで標準に戻す","Drag vertically to resize the caption. Click to reset."))
        pickLists()
        for (const k of controls) setVal(k,c[k])
        refresh()
    }
    function inputNode(name){
        const slot=node.inputs?.findIndex(i=>i.name===name)
        return slot>=0&&node.inputs[slot].link!=null?node.getInputNode?.(slot):null
    }
    function wireInfo(name){
        const slot=node.inputs?.findIndex(i=>i.name===name)
        if(slot<0||node.inputs[slot].link==null)return null
        const source=inputNode(name)
        const wire={id:source?.id,title:source?.title||source?.type||"",link:node.inputs[slot].link}
        if(source?.type===lyricsType){
            wire.sheet=true
            wire.pending=hasPendingLyrics(source)
            wire.text=source.widgets?.find(w=>w.name==="lyrics")?.value??""
        }else if(source?.type==="PrimitiveStringMultiline"&&!source.inputs?.some(i=>i.link!=null)){
            const value=source.widgets?.find(w=>w.name==="value")?.value??source.widgets?.[0]?.value
            if(typeof value==="string")wire.text=value
        }
        return wire
    }
    const usesExternal=()=>linked(node,"lyrics")&&c.lyricsSource!=="local"
    const drafts={}
    registerDial(node,()=>{
        const cap=wireInfo("caption")
        const p=preset()
        return {
            dialId:node.id,jp,duration:Number(c.duration),bpm:c.bpm,meter:c.meter,key:c.key,voice:c.voice,
            singerTags:!!c.singer?.linkTags&&!cap&&!c.locked&&!c.inst&&!c.replay&&(c.delivery??"song")==="song",
            styleName:p?.label.en||c.style,styleLabel:p?label(p.label):c.style,voiceLabel:T(data.voiceLabels?.[c.voice]||c.voice,c.voice),
            arrangement:cap?cap.text??"":c.locked?c.caption:[c.base,c.vocal].filter(Boolean).join(" "),
            externalCaption:!!cap&&cap.text===undefined,
            muted:c.inst||c.delivery==="bed",active:usesExternal(),
            onDrafts:values=>{drafts.lyrics=values.slice()}
        }
    })
    const editor=lyricsEditor(node,T,()=>({...c,styleName:preset()?.label.en||c.style,
        onDrafts:values=>{drafts.lyrics=values.slice()},externalCaption:linked(node,"caption"),externalLyrics:usesExternal(),sourceLyrics:wireInfo("lyrics")?.text,
        arrangement:c.locked?c.caption:[c.base,c.vocal].filter(Boolean).join(" ")}),()=>c.inst||c.delivery==="bed",value=>{
        replaceConfig({...c,lyrics:value,lyricsSource:linked(node,"lyrics")?"local":c.lyricsSource})
    })
    $("lyricSource").onchange=()=>replaceConfig({...c,lyricsSource:$("lyricSource").value})
    $("lyrics").onblur=()=>{$("lyrics").scrollTop=0}
    function openLyrics(compose){
        const source=inputNode("lyrics")
        if(usesExternal()&&source?.type===lyricsType&&openSheet(source,node,compose))return
        editor.open(host.getBoundingClientRect(),compose)
    }
    $("lyredit").onclick=()=>openLyrics(!usesExternal()&&!c.lyrics.trim())
    const outputDefs=node.outputs.slice(1).map(({name,type,localized_name})=>({name,type,localized_name}))
    let layoutKey, portsKey, compact=false
    const height=()=>compact?472:528
    let minimum, restoredHeight
    const grip=$("capresize")
    let drag, moved=false
    function resizeCaption(h){
        node.setSize([node.size[0],Math.max(minimum??node.computeSize()[1],Math.round(h))])
        node.setDirtyCanvas(true,true)
    }
    grip.onpointerdown=e=>{
        if(e.button!==0||drag)return
        moved=false
        drag={id:e.pointerId,y:e.clientY,height:node.size[1],scale:host.getBoundingClientRect().width/host.offsetWidth||1}
        grip.setPointerCapture(e.pointerId)
    }
    grip.onpointermove=e=>{
        if(drag?.id!==e.pointerId)return
        const delta=e.clientY-drag.y
        if(!moved&&Math.abs(delta)<3)return
        if(!moved)node.graph?.beforeChange?.()
        moved=true
        resizeCaption(drag.height+delta/drag.scale)
    }
    grip.onlostpointercapture=e=>{
        if(drag?.id!==e.pointerId)return
        drag=null
        if(moved)node.graph?.afterChange?.()
    }
    grip.onclick=e=>{
        if(e.detail&&moved)return
        node.graph?.beforeChange?.()
        resizeCaption(minimum??node.computeSize()[1])
        node.graph?.afterChange?.()
    }
    grip.onkeydown=e=>{
        if(!["ArrowUp","ArrowDown"].includes(e.key))return
        e.preventDefault()
        node.graph?.beforeChange?.()
        resizeCaption(node.size[1]+(e.key==="ArrowDown"?24:-24))
        node.graph?.afterChange?.()
    }
    function layout(){
        if(!node.graph)return
        const wired=node.outputs.slice(1).some(o=>o.links?.length)
        if(wired)node.properties.flashDialOutputs=true
        const expanded=!!node.properties.flashDialOutputs
        const state=[wired,expanded,jp].join()
        if(state!==portsKey){
            portsKey=state
            $("ports").disabled=wired
            named($("ports"),wired?T("詳細出力を使用中","Extra outputs connected"):T("詳細出力を切り替え","Toggle extra outputs"))
            text("ports",T("詳細出力","Outputs")+(expanded?" −":" ＋"))
        }
        const key=[compact,expanded].join()
        if(key===layoutKey && node.outputs.length===(expanded?outputDefs.length+1:1))return
        const previous=node.size[1]
        const wasTall=minimum!=null && previous>minimum+1
        layoutKey=key
        if(!expanded){
            for(let i=node.outputs.length-1;i>0;i--)node.removeOutput(i)
        }else{
            for(const o of outputDefs.slice(node.outputs.length-1))node.addOutput(o.name,o.type,{localized_name:o.localized_name})
        }
        minimum=Math.max(height()+(expanded?158:58),node.computeSize()[1])
        const desired=restoredHeight??(wasTall?previous:minimum)
        restoredHeight=undefined
        node.setSize([Math.max(600,node.size[0]),Math.max(minimum,desired)])
        node.setDirtyCanvas(true,true)
    }
    $("ports").onclick=()=>{
        node.graph?.beforeChange?.()
        node.properties.flashDialOutputs=!node.properties.flashDialOutputs
        layout()
        node.graph?.afterChange?.()
    }
    function clearReplay(previous){
        delete c.replay
        for(const field of ["plan","abc"]){
            if(c[field]===previous[field])c[field+"Fixed"]=false
        }
    }
    function composition(state){
        const {steps,cfg,sampler,scheduler,denoise,...music}=state.params
        return JSON.stringify([music,state.singer,...["model","style","seed","random","duration","bpm","meter","key","voice",
            "delivery","vocal","inst","locked","caption","lyrics","lyricsSource","plan","planFixed","abc","abcFixed",
            "followCaption","retake"].map(k=>state[k]),activeLora(state.lora)])
    }
    $("renderMode").onchange=()=>{
        const choice=$("renderMode").value
        if(choice==="history"){$("takes").click();refresh();return}
        if(choice==="current")return
        undo={fullState:structuredClone(c)}
        if(c.replay)clearReplay(c)
        c.params.steps=Number(choice)
        commit()
    }
    const showVocal=vocalUI({$,T,opts,named,element,openDialog,P,D,current:()=>c,previewLyrics:async singer=>{
        const wire=usesExternal()?wireInfo("lyrics"):null
        if(wire&&wire.text===undefined)return T("外部歌詞は実行時に確定します","External lyrics resolve at run time")
        const config={...c,singer,vocal:describeVoice(singer,c.genreVocal??c.vocal,c.style)}
        delete config.replay
        const response=await api.fetchApi("/ace-flash-dial/inputs",{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({config,lyrics:wire?.text})})
        if(!response.ok)throw Error()
        return (await response.json()).lyrics
    },apply:d=>{
        if(c.locked||linked(node,"caption")||c.delivery==="speech"||c.delivery==="bed"||c.inst){
            refresh()
            return false
        }
        undo={fullState:structuredClone(c)}
        c.genreVocal??=c.vocal
        c.singer=d
        c.vocal=describeVoice(d,c.genreVocal,c.style)
        commit()
        return true
    }})
    function suggestion(){
        const cap=linked(node,"caption")?wireInfo("caption")?.text:c.caption
        const lyrics=usesExternal()?wireInfo("lyrics")?.text:c.lyrics
        return recommendDuration(c,lyrics,cap)
    }
    function explainTime(v){
        const reason=v.reason==="waltz"?T("アコースティックの3拍子・男女デュエット","Acoustic duet in 3/4"):
            v.reason==="cityBallad"?T("シティポップ・バラード","City ballad"):
            v.reason==="pianoBallad"?T("ネット発ピアノバラード（推奨は標準と同じ）","Internet piano ballad (same as Standard)"):
            v.reason==="jpopBallad"?T("J-POPバラード","J-Pop ballad"):
            v.reason==="powerBallad"?T("パワーバラード","Power ballad"):
            v.reason==="ballad"?T("ゆったりしたバラード","Slow ballad"):T("ジャンル補正なし","No genre adjustment")
        return T(v.lines+"行 · 歌 "+v.sung+"小節＋前奏・間奏など "+(v.extra-v.handoff)+"小節",
            v.lines+" lines · "+v.sung+" sung + "+(v.extra-v.handoff)+" instrumental bars")+
            (v.handoff?T("＋歌い分け4小節"," + 4 bars for vocal changes"):"")+
            " · "+v.bpm+" BPM · "+v.meter+" · "+reason+
            (v.bars?T("（推奨 ＋"+v.bars+"小節）"," (recommended +"+v.bars+" bars)"):"")+
            T("。各候補に10%の余裕を含みます。曲は上限より早く終わることがあります。",
              ". All caps include 10% headroom. The song can end earlier.")
    }
    function applyTime(key="recommended",shown){
        const choice=suggestion()?.choices[key]
        if(!choice||choice.over||shown!==undefined&&shown!==choice.seconds)return false
        c.duration=choice.seconds
        setVal("duration",c.duration)
        commit()
        return true
    }
    function refresh(){
        if(c.params.abcAuto&&!c.replay)c.params.abc=!!c.abcFixed||recommend(c)
        const lora=activeLora(c.lora)
        text("lora",lora?"LoRA "+lora.strength.toFixed(2)+(c.replay?" · "+T("元","Src"):""):"LoRA OFF")
        $("lora").classList.toggle("on",!!lora)
        named($("lora"),T("作曲LoRA設定","Composition LoRA settings")+(lora?" · "+lora.name:""))
        const steps=c.params.steps, mode=$("renderMode")
        const choices=[["15",T("標準 15","Standard 15")],["8",T("下書き 8","Draft 8")]]
        const custom=c.replay||![8,15].includes(steps)
        if(custom)choices.unshift(["current",(c.replay?T("再合成 ","Re-render "):T("手動 ","Custom "))+steps])
        choices.push(["history",T("履歴から仕上げる…","Re-render from history…")])
        opts(mode,choices,custom?"current":String(steps))
        mode.classList.toggle("replay",!!c.replay)
        named(mode,T("音声化のステップ数。下書きは8、標準は15。再合成を解除するには標準または下書きを選択。","Synthesis steps. Choose Draft (8) or Standard (15) to leave replay."))
        const extCap=linked(node,"caption"), extLyr=usesExternal()
        const wire=wireInfo("lyrics")
        const words=extLyr?wire?.text:c.lyrics
        lastWires = wires()
        const bed=c.delivery==="bed"
        const podcast=bed||c.delivery==="speech"
        const muted=bed||c.inst
        const instrumental=muted || (words!==undefined && !words.replace(/\[[^\]]*\]/g,"").trim())
        showVocal(c,extCap?T("外部優先","External"):podcast?T("番組用","Podcast"):muted?T("インスト","Instrumental"):c.locked?T("Caption保持中","Held caption"):"")
        const held=T("保持","held"), external=T("外部入力","External")
        text("lock",extCap?external:c.locked?held:T("自動","Auto"))
        $("lock").classList.toggle("on",c.locked || extCap)
        $("lock").disabled=extCap||(!preset() && c.locked)
        $("reset").disabled=!preset()
        $("undo").hidden=!undo
        text("inst",bed?T("BGM専用","Music only"):T("インスト","Instrumental"))
        $("inst").disabled=bed
        $("voice").previousElementSibling.textContent=podcast?T("発話言語","Speech"):T("歌唱言語","Vocals")
        $("lyrics").placeholder=bed?T("歌詞や台本は送信されません","Lyrics and scripts are omitted"):podcast?T("台本を入力。空欄なら伴奏のみ","Enter a script or leave blank for music only"):""
        $("inst").classList.toggle("on",muted)
        $("inst").setAttribute("aria-pressed",muted)
        $("voice").disabled=muted
        const selector=$("lyricSource")
        selector.hidden=!wire||muted
        const sourceLabel=(wire?.sheet?"Lyrics":T("外部","External"))+(wire?.id!=null?" #"+wire.id:"")
        if(wire){
            opts(selector,[["external",sourceLabel],["local",T("このノード","This node")]],extLyr?"external":"local")
            named(selector,T("次に使う歌詞。外部の原文と接続は保持します。","Lyrics for the next run. External text and wiring are preserved.")+" "+wire.title)
        }
        $("lyrics").readOnly=extLyr
        $("lyrics").disabled=muted
        compact=$("lyrics").hidden=muted||extLyr
        if(extLyr&&words===undefined)$("lyrics").placeholder=T("外部ノードの出力は実行時に決まります。完了後に「生成結果」で確認できます。","External text is resolved at run time. Check Results after completion.")
        setVal("lyrics",words??"")
        $("lyredit").disabled=$("lyredit").hidden=muted
        text("lyredit",extLyr&&wire?.sheet?T("歌詞へ","Go to lyrics"):T("AI作詞・編集","AI lyrics & edit"))
        named($("lyredit"),extLyr&&wire?.sheet?T("接続中のLyricsノードへ移動","Focus the connected Lyrics node"):T("下書きを確認してから使う歌詞を選びます","Review a draft before using it"))
        text("aimodel",modelInfo(T))
        $("aimodel").title=modelInfo(T)+T(" · 生成・AI設定で確認"," · See Music & AI settings")
        editor.update()
        $("caption").disabled=$("capedit").disabled=$("capai").disabled=extCap
        $("model").title=c.model
        const bars=c.bpm && c.meter!=="Auto" && c.duration?Math.round(c.duration*c.bpm/60/parseInt(c.meter)):0
        text("openScore","Plan / ABC"+(c.replay?"":(c.planFixed?" · Plan":"")+(c.abcFixed?" · ABC":"")+(c.retake?" · Retake":"")))
        text("bars",[instrumental?T("歌詞なし","No vocals"):extLyr&&wire?.pending?T("採用前の歌詞を使用","Using saved lyrics"):extLyr&&words===undefined?T("実行時に確定","At run time"):T("次に使用","Next input"),extLyr&&words!==undefined?[...words].length+T("文字"," chars"):"",bars?T("約"+bars+"小節","~"+bars+" bars"):""].filter(Boolean).join(" · "))
        text("tempostate",c.holdBpm?held:"")
        text("meterstate",c.holdMeter?held:"")
        if (!c.locked) {
            const voice=c.voice==="Auto"?"":c.voice+(podcast?" speech.":" vocals.")
            const p=instrumental&&!podcast&&data.presets.find(item=>item.id===c.style)
            const lead=p?.lead&&c.base.startsWith(p.caption)
            const base=lead&&p.instrumentalBase?p.instrumentalBase+c.base.slice(p.caption.length):c.base
            c.caption=instrumental?base+" Instrumental."+(lead?" Lead motif: "+p.lead+".":""):[c.base,c.vocal,voice].filter(Boolean).join(" ")
        }
        const previewForm=propose(c,muted?"":words??"",preset()??{})
        const strip=$("miniForm")
        const signature=JSON.stringify([jp,previewForm.parts.map(p=>[p.kind,p.bars])])
        if(strip.dataset.layout!==signature){
            strip.dataset.layout=signature
            const short={"Pre-Chorus":"Pre","Post-Chorus":"Post","Final Chorus":"Final","Guitar Solo":"Gtr","Piano Solo":"Pno","Sax Solo":"Sax",Instrumental:"Inst","Build-Up":"Build",Breakdown:"Break",Refrain:"Ref",Spoken:"Talk",Chorus:"Cho",Bridge:"Br"}
            strip.replaceChildren(...previewForm.parts.map(p=>{
                const segment=document.createElement("span")
                segment.style.flex=p.bars+" 1 0px"
                segment.style.color=sections[p.kind][1]
                segment.title=p.kind+T("（"+sections[p.kind][0]+"）","")+" · "+p.bars+T("小節"," bars")
                const name=p.kind==="Instrumental"?"Interlude":p.kind
                const label=document.createElement("b")
                label.dataset.full=name
                label.dataset.short=short[p.kind]||name
                label.dataset.initial=label.dataset.short.slice(0,1)
                segment.append(label)
                return segment
            }))
        }
        $("drawSong").disabled=!!(extCap||c.replay||c.retake||podcast)
        named($("drawSong"),$("drawSong").disabled?T("外部Caption・再合成・Retake・番組モードでは抽選できません","Unavailable for external captions, replay, retake or podcast"):
            T("曲調・構成・演奏を抽選。タイムラインで確認して反映","Draw a style, arrangement and performance. Review in the timeline."))
        named($("songPlan"),T("タイムラインを開く · 楽曲構成の編集と区間試聴","Open timeline · Arrange and audition sections"))
        const structured=Array.isArray(c.structure?.parts)&&c.structure.output===words&&c.structure.style===c.style&&
            c.structure.limit===c.duration&&(!c.bpm||c.structure.bpm===c.bpm)&&
            (c.meter==="Auto"||c.structure.meter===c.meter)
        const timing=structured?null:suggestion()
        $("suggestTime").hidden=!timing&&!structured
        if(structured){
            const button=$("suggestTime")
            button.textContent=(c.structure.drawInfo?T("抽選 ","Draw "):T("構成 ","Form "))+c.structure.parts.length+T("区間"," sections")
            button.disabled=false
            named(button,T("保存した構成を編集","Edit saved structure"))
            button.onclick=()=>$("songPlan").click()
        }else $("suggestTime").onclick=()=>applyTime()
        if(timing){
            const button=$("suggestTime")
            button.textContent=timing.over?T("600秒超","Over 600 s"):T("推奨 "+timing.seconds+"秒","Use "+timing.seconds+" s")
            button.disabled=timing.over||timing.seconds===c.duration
            named(button,(button.disabled?"":T("上限に反映 · ","Apply cap · "))+explainTime(timing))
        }
        setVal("caption",extCap?(wireInfo("caption")?.text??T("外部入力 · 実行時に確定","External · resolved at run time")):c.caption)
        const lyricText=instrumental?"[Instrumental]":(words??"").split(/\r?\n/).map(x=>x.trim()).join("\n")
        const estimated=[...(extCap?"":c.caption.trim()),...lyricText].length+21
        const conflicts = c.params.mode==="Guided" && (c.locked||extCap) &&
            (extCap || /\d\s*bpm|bpm\s*[:=]?\s*\d|\d\s*\/\s*\d|[A-G][#b]?\s+(major|minor)/i.test(c.caption))
        const warning = !data.models.includes(c.model)?T("Flashモデルを選択してください","Select a Flash checkpoint"):
            !preset()?T("保存値を使用中。スタイルを再選択できます","Using saved values. Select a style to relink."):
            !/^\d{1,20}$/.test(c.seed)||BigInt(c.seed)>18446744073709551615n?T("Seedは0〜18446744073709551615","Invalid unsigned 64-bit seed"):
            !c.duration||c.duration<.08||c.duration>600||Math.abs(c.duration*25-Math.round(c.duration*25))>1e-7?T("0.08〜600秒、0.04秒刻み","Use 0.08–600 s in 0.04 s increments"):
            c.retake?.length>=Math.floor(c.duration*25)?T("上限秒数を延ばすかPlan / ABCでRetakeを解除","Increase duration or clear Retake in Plan / ABC"):
            c.bpm!=null && !(Number.isSafeInteger(c.bpm)&&c.bpm>0)?T("BPMは正の整数か空欄","Use a positive whole BPM or leave blank"):
            estimated+(c.params.mode==="Guided"?36:0)>4096?T("長文です。作曲用の入力は見出し込みで4096文字までです","Long text. Flash LM reads 4096 characters including headings."):
            c.replay?"":steps===8&&c.history===false?T("履歴の記録がOFFです","Recording is off"):
            steps===8?"":conflicts?(c.params.priority==="text"?T("重複時はCaptionを優先","Caption wins for duplicate hints"):T("重複時は画面の数値を優先","Controls override duplicate hints")):
            c.locked?T("保持中のCaptionと歌唱指定を確認してください","Check vocals in the held caption"):""
        $("note").classList.toggle("warn",!!warning)
        if(!warning&&(c.replay||steps===8)){
            text("note",c.replay?T("音楽トークンを再利用・Seed固定","Reusing tokens · fixed seed"):T("履歴に自動保存 → この曲を仕上げる","Auto-save → Re-render from History"))
            return
        }
        text("note",warning || (c.params.mode==="Auto"?T("Auto · BPM、拍子、キーは参考表示","Auto · BPM, meter and key are for reference"):T("Guided · BPM、拍子、キーを生成時に追加","Guided · Tempo, meter and key added at generation"))+"   ·   "+(c.abcFixed?T("ABC固定","ABC fixed"):c.params.abcAuto?T("ABC自動 ","ABC auto ")+(c.params.abc?"ON":"OFF"):c.params.abc?"ABC ON":"ABC OFF"))
    }
    function restore(){
        const state = JSON.parse(raw.value)
        if (state.version!==1) throw Error("Unsupported Flash Dial data")
        c=state
        lastRaw=raw.value
        undo=null
        category=preset()?.category.id
        translate()
    }
    function commit(){
        if(c.replay){
            const previous=JSON.parse(raw.value)
            if(previous.replay?.stamp===c.replay.stamp&&composition(previous)!==composition(c))clearReplay(previous)
        }
        refresh()
        const next=JSON.stringify(c)
        if (next===raw.value) return
        const previous=raw.value
        node.graph?.beforeChange?.()
        raw.value=lastRaw=next
        node.onWidgetChanged?.("config",next,previous,raw)
        node.graph?.afterChange?.()
        node.setDirtyCanvas(true,true)
    }
    function choose(p,full=false,removed){
        if(!p)return
        undo={genreVocal:c.genreVocal,abcFixed:!!c.abcFixed,fromPreset:!!c.fromPreset,key:c.key,voice:c.voice,params:structuredClone(c.params),lora:c.lora,delivery:c.delivery,style:c.style,base:c.base,vocal:c.vocal,caption:c.caption,bpm:c.bpm,meter:c.meter,locked:c.locked,holdBpm:c.holdBpm,holdMeter:c.holdMeter}
        if(full)c.locked=c.holdBpm=c.holdMeter=false
        if(c.fromPreset)c.locked=false
        c.fromPreset=false
        if(p.exact&&!c.locked){
            c.caption=p.caption
            c.locked=c.fromPreset=true
        }
        if(p.key||removed)c.key=p.key||"Auto"
        if(p.voice||removed?.voice)c.voice=p.voice||initial.voice
        if(p.params||removed?.params)c.params=JSON.parse(JSON.stringify(p.params||initial.params))
        if(p.lora)c.lora=structuredClone(p.lora)
        setVal("key",c.key)
        setVal("voice",c.voice)
        if(!c.params.abcAuto&&!c.params.abc)c.abcFixed=false
        c.style=p.id
        c.delivery=p.delivery||"song"
        c.base=p.base||p.caption
        c.genreVocal=p.vocal||""
        c.vocal=c.delivery==="song"?describeVoice(c.singer,c.genreVocal,c.style):c.genreVocal
        if(!c.holdBpm)c.bpm=p.bpm
        if(!c.holdMeter)c.meter=p.meter
        setVal("bpm",c.bpm)
        setVal("meter",c.meter)
        pickLists()
        commit()
    }
    $("locale").value=preference("locale","auto")
    $("locale").onchange=()=>{remember("locale",$("locale").value);translate()}
    $("cat").onchange=()=>{
        category=$("cat").value
        choose(presets.find(p=>category==="*"?favs().has(p.id):p.category.id===category))
    }
    $("style").onchange=()=>choose(presets.find(p=>p.id===$("style").value))
    $("fav").onclick=()=>{
        const f=favs()
        f.has(c.style)?f.delete(c.style):f.add(c.style)
        remember("favorites",[...f])
        pickLists()
    }
    $("undo").onclick=()=>{
        if(undo.fullState)c=undo.fullState
        else Object.assign(c,undo)
        undo=null
        category=preset()?.category.id
        translate()
        commit()
    }
    function relink(all){
        if(c.locked && !confirm(T("編集したCaptionをプリセットに戻しますか？","Replace the edited caption with the preset?")))return
        if(!all){
            undo={locked:true,caption:c.caption,fromPreset:c.fromPreset}
            c.fromPreset=false
            c.locked=false
            commit()
        }else choose(preset(),true)
    }
    $("reset").onclick=()=>relink(true)
    $("lock").onclick=()=>{if(c.locked)relink(false);else{c.locked=true;commit()}}
    $("inst").onclick=()=>{c.inst=!c.inst;commit()}
    function roll(){c.seed=randomSeed();setVal("seed",c.seed);commit()}
    $("dice").onclick=roll
    for(const k of controls){
        const el=$(k)
        el.addEventListener(el.tagName==="SELECT"?"change":"input",()=>{
            c[k]=el.type==="number"?(el.value===""?null:Number(el.value)):el.value
            if(k==="bpm")c.holdBpm=true
            if(k==="meter")c.holdMeter=true
            if(k==="caption"){c.locked=true;c.fromPreset=false}
            if(["caption","bpm","meter","key","voice"].includes(k))undo=null
            commit()
        })
    }
    function element(tag,txt,parent=P,cls=""){
        const a=document.createElement(tag)
        a.textContent=txt
        a.className=cls
        parent.append(a)
        return a
    }
    function openDialog(title){
        text("title",title)
        P.replaceChildren()
        D.showModal()
    }
    $("close").onclick=()=>D.close()
    $("lora").onclick=async()=>{
        openDialog(T("作曲LoRA","Composition LoRA"))
        const previous=raw.value
        const saved=c.lora??{enabled:false,name:"",strength:1,trigger:""}
        const check=element("label","",P,"row loraToggle")
        const enabled=element("input","",check)
        enabled.type="checkbox";enabled.checked=saved.enabled
        element("span",T("LoRAを使用する","Use LoRA"),check)
        const file=element("label","",P)
        element("span",T("LoRAファイル","LoRA file"),file)
        const select=element("select","",file)
        const row=element("div","",P,"row dialRow")
        const level=element("label","",row,"fill")
        element("span",T("強度（0でOFF）","Strength (0 is off)"),level)
        const slider=element("input","",level)
        Object.assign(slider,{type:"range",min:0,max:2,step:.05,value:saved.strength})
        const strength=element("input","",row)
        Object.assign(strength,{type:"number",min:0,max:2,step:"any",value:saved.strength,required:true})
        strength.ariaLabel=T("強度","Strength")
        slider.oninput=()=>strength.value=slider.value
        strength.oninput=()=>slider.value=strength.value
        const group=element("div","",P,"row dialRow")
        for(const gain of [.25,.5,.75,1,1.25]){
            element("button",gain.toFixed(2),group).onclick=()=>slider.value=strength.value=gain
        }
        const label=element("label","",P)
        element("span",T("Captionの先頭に加える語（任意）","Prefix for Caption (optional)"),label)
        const trigger=element("input","",label)
        trigger.value=saved.trigger??""
        const status=element("small","",P)
        status.setAttribute("role","status")
        const buttons=element("div","",P,"row")
        element("button",T("初期値に戻す","Reset"),buttons).onclick=()=>{
            enabled.checked=false;select.value="";slider.value=strength.value=1;trigger.value="";update()
        }
        element("button",T("閉じる","Close"),buttons,"right").onclick=()=>D.close()
        const apply=element("button",T("反映","Apply"),buttons,"accent")
        let files=[],loaded=false,loadFailed=false
        function update(){
            const info=files.find(f=>f.name===select.value)
            const using=enabled.checked&&Number(strength.value)>0
            apply.disabled=using&&!info
            status.textContent=info?"Rank "+info.rank+" · "+info.layers+T("箇所"," projections")+" · "+(info.size/1e6).toFixed(1)+" MB":
                !loaded?T("LoRA一覧を読み込み中…","Checking adapters…"):
                loadFailed?T("LoRA一覧を取得できませんでした。開き直してください。","Could not list LoRAs. Reopen to retry."):
                select.value?T("このファイルを確認できません。models/lorasのFlash用LoRAを選択してください。","File unavailable. Select a Flash LM LoRA from models/loras."):
                T("Flash用LoRAをmodels/lorasに入れると一覧に表示されます。","Add a Flash LM LoRA to models/loras to list it here.")
        }
        for(const input of [enabled,select,strength,slider])input.addEventListener("input",update)
        for(const button of group.querySelectorAll("button"))button.addEventListener("click",update)
        apply.onclick=()=>{
            if(!strength.reportValidity())return
            if(enabled.checked&&Number(strength.value)>0&&!files.some(f=>f.name===select.value))return
            if(raw.value!==previous){
                status.textContent=T("ノードの設定が変わりました。開き直してください。","Node settings changed. Reopen to continue.")
                return
            }
            replaceConfig({...c,lora:{enabled:enabled.checked,name:select.value,strength:Number(strength.value),trigger:trigger.value.trim()}})
            D.close()
        }
        opts(select,saved.name?[[saved.name,saved.name]]:[["",T("選択してください","Choose a file")]],saved.name)
        update()
        try{
            const response=await api.fetchApi("/ace-flash-dial/loras",{cache:"no-store"})
            if(!response.ok)throw Error(response.status)
            files=await response.json()
        }catch{loadFailed=true}
        if(!D.open||!P.contains(apply))return
        loaded=true
        const choices=[["",T("選択してください","Choose a file")],...files.map(f=>[f.name,f.name])]
        if(saved.name&&!files.some(f=>f.name===saved.name))choices.push([saved.name,"⚠ "+saved.name])
        opts(select,choices,saved.name)
        update()
    }
    $("times").onclick=()=>{
        openDialog(T("上限秒数","Maximum duration"))
        const timing=suggestion()
        if(timing){
            element("small",explainTime(timing))
            const options=element("div","",P,"settings")
            options.style.gridTemplateColumns="repeat(auto-fit,minmax(min(160px,100%),1fr))"
            for(const [key,label] of [["standard",T("標準","Standard")],["recommended",T("推奨","Recommended")],["roomy",T("余裕","Extra room")]]){
                const choice=timing.choices[key]
                const value=choice.over?T("600秒超","Over 600 s"):choice.seconds+T("秒"," s")
                const use=element("button",label+" "+value,options,key==="recommended"?"accent":"")
                use.disabled=choice.over
                const delta=choice.bars?T("標準＋"+choice.bars+"小節","Standard + "+choice.bars+" bars"):T("歌詞・BPM・拍子から計算","Based on lyrics, BPM and meter")
                use.title=choice.over?T("上限は600秒です。歌詞を分けてください。","Maximum 600 s. Split the lyrics."):delta
                use.onclick=()=>{
                    if(applyTime(key,choice.seconds))D.close()
                    else {D.close();$("times").click()}
                }
            }
            element("small",T("現在の上限 "+c.duration+"秒　·　余裕は推奨に4小節を追加","Current cap "+c.duration+" s · Extra room adds four bars to Recommended"))
        }else if(!c.inst&&(!c.delivery||c.delivery==="song")){
            element("small",T("確定した歌詞とBPM・拍子があるときに推奨を表示します。Plan・ABC固定中と再合成・Retakeは対象外です。","Suggestions need available lyrics, BPM and meter. Fixed scores, fixed plans, replay and Retake are excluded."))
        }
        const group=element("div","",P,"settings")
        for(const val of [15,30,60,90,120,180,240,300,600]){
            element("button",val+" s",group).onclick=()=>{c.duration=val;setVal("duration",val);commit();D.close()}
        }
    }
    $("search").onclick=()=>{
        openDialog(T("スタイル検索","Find a style"))
        const input=element("input","")
        input.type="search"
        input.placeholder=T("スタイル・ジャンル・楽器名","Style, category or instrument")
        named(input,input.placeholder)
        const list=element("div","",P,"textbox")
        input.oninput=()=>{
            list.replaceChildren()
            const q=input.value.trim().toLowerCase()
            for(const p of presets){
                if(!matches(p,q))continue
                const button=element("button",label(p.category)+" · "+label(p.label),list)
                button.title=p.lead?p.caption+"\n"+T("インストの主役　","Instrumental lead · ")+p.lead:p.caption
                button.onclick=()=>{category=p.category.id;choose(p);D.close()}
            }
            if(!list.children.length)element("small",T("該当なし","No matches"),list)
        }
        input.oninput()
        input.focus()
    }
    function captionState(){
        const p=preset()
        const muted=c.inst||c.delivery==="bed"
        return {caption:c.caption,style:p?.label.en||c.style,voice:c.voice,seconds:Number(c.duration),
            delivery:muted?"bed":c.delivery==="speech"?"speech":"song",
            preset:p?.exact?p.caption:[c.base,muted?"":c.vocal].filter(Boolean).join(" "),
            external:linked(node,"caption"),noLyrics:muted||c.delivery==="speech"}
    }
    function editCaption(ai){
        if(linked(node,"caption"))return
        captionDialog({D,P,T,element,openDialog,state:captionState,ai,onDrafts:values=>{drafts.caption=values.slice()},
            apply(value){
                undo={caption:c.caption,locked:c.locked,fromPreset:c.fromPreset}
                c.caption=value
                c.locked=true
                c.fromPreset=false
                setVal("caption",value)
                commit()
            },
            write(){openLyrics(true)}
        })
    }
    $("capedit").onclick=()=>editCaption(false)
    $("capai").onclick=()=>editCaption(true)
    function settings(){
        openDialog(T("生成・AI設定","Music & AI settings"))
        const tabs=element("div","",P,"row dialRow")
        const aiTab=element("button",T("文章AI（LLM）","Text AI (LLM)"),tabs,"fill")
        const musicTab=element("button",T("楽曲生成 · Plan / ABC","Music · Plan / ABC"),tabs,"fill")
        const aiRoot=element("section","",P,"aiOptions")
        const music=element("section","",P,"musicOptions")
        const problem=element("small","",P,"needsSetup")
        problem.setAttribute("role","status")
        const actions=element("div","",P,"row dialRow settingsActions")
        const resetButton=element("button",T("このタブを初期化","Reset tab"),actions)
        const cancel=element("button",T("閉じる","Close"),actions,"right")
        const save=element("button",T("設定を反映","Apply settings"),actions,"accent")
        const ai=aiPanel({root:aiRoot,add:element,T,onChange:()=>problem.textContent=""})
        let draft=structuredClone(c.params),reset=false
        function selectAI(active){
            aiRoot.hidden=!active;music.hidden=active
            aiTab.setAttribute("aria-pressed",active)
            musicTab.setAttribute("aria-pressed",!active)
            P.scrollTop=0
        }
        aiTab.onclick=()=>selectAI(true)
        musicTab.onclick=()=>selectAI(false)
        function drawMusic(P){
            P.replaceChildren()
            element("small",T("このノードの楽曲生成に使用します。","Applies to music generation on this node.")+" · "+c.model,P)
            const fields=['Temperature','Top K','Top P','Repeat penalty','Window']
            const row=element('div','',P,'settings')
            function field(parent,str,obj,key,range){
            const lb=element('label','',parent);element('span',str,lb)
            const n=element('input','',lb);n.type='number';[n.min,n.max,n.step]=range;n.value=obj[key];n.required=true;n.oninput=()=>{obj[key]=+n.value;}
            }
            const l=element('label','',row);element('span',T('曲調の指定方法','Caption controls'),l);const mode=element('select','',l);opts(mode,[['Auto','Auto'],['Guided','Guided']],draft.mode);mode.onchange=()=>draft.mode=mode.value
            field(row,T('反復の深さ','Loop depth'),draft,'loop',[1,20,1])
            row.lastElementChild.title=T('Loop depth · 音楽モデル内部の層を繰り返す回数。曲のリピート回数ではありません。','Number of internal layer passes, independent of song repeats.')
            field(row,T('楽譜の最大トークン','Max ABC tokens'),draft,'limit',[1,8192,1])
            row.lastElementChild.title=T('ABC楽譜を生成する量の上限。曲の長さは上限秒数で指定します。','Limits generated ABC tokens. Set the song length with Max seconds.')
            const maxABC=row.lastElementChild.querySelector("input")
            maxABC.disabled=!draft.abc
            const priority=element('label','',P)
            element('span',T('Guided で指定が重複した場合','Conflicting hints in Guided'),priority)
            const policy=element('select','',priority)
            opts(policy,[['text',T('Captionを優先','Prefer caption')],['controls',T('画面の設定を優先','Prefer controls')]],draft.priority)
            policy.onchange=()=>draft.priority=policy.value
            const ch=element("label","",P)
            element("span",T("ABC楽譜","ABC score"),ch)
            const abcMode=element("select","",ch)
            abcMode.id="abcMode"
            const autoLabel=T("自動推奨","Recommended")+" · "+(recommend(c)?"ON":"OFF")
            opts(abcMode,[["recommend",autoLabel],["on",T("常にON","Always ON")],["off",T("常にOFF","Always OFF")]],draft.abcAuto?"recommend":draft.abc?"on":"off")
            const reason=element("small","",P)
            function setABC(){
                draft.abcAuto=abcMode.value==="recommend"
                draft.abc=draft.abcAuto?!!c.abcFixed||recommend(c):abcMode.value==="on"
                maxABC.disabled=!draft.abc
                if(abcSec)abcSec.hidden=!draft.abc
                reason.textContent=c.abcFixed?(draft.abc?T("固定した楽譜を優先します。","The fixed score takes priority."):T("反映すると楽譜の固定を解除します。","Applying will release the fixed score.")):
                    T("自動推奨はデュエット・合唱でON、その他はOFF。歌唱タイプを優先します。","Recommended enables ABC for duets and choirs only. Singer selection takes precedence.")
            }
            abcMode.onchange=setABC
            element('small',T('Guided はBPM・拍子・キーを曲調に追記。Auto はモデルに任せます。実際の入力と出力は「生成結果」で確認できます。','Guided appends tempo, meter and key. Auto leaves them to the model. Inspect actual inputs and outputs in Results.'),P)
            let abcSec
            setABC()
            for(const stage of ['Plan','ABC','Music']){
            const d=element('details','',P);if(stage==='ABC'){abcSec=d;d.hidden=!draft.abc}
            const [title,help]={
                Plan:[T("楽曲設計（Plan）","Song plan (Plan)"),T("曲調と歌詞からテンポや調、拍子などを決めます。固定時は既存の設計を使います。","Sets tempo, key and meter from caption and lyrics unless fixed.")],
                ABC:[T("メロディー・楽譜（ABC）","Melody and score (ABC)"),T("メロディーやコードを記した楽譜を作ります。固定時は楽譜を再利用します。","Generates notes and chords or reuses a fixed score.")],
                Music:[T("音楽トークン生成（Music）","Music tokens (Music)"),T("設計や楽譜をもとに、演奏や歌声のもとになる音楽トークンを作ります。","Turns the plan and optional score into codes for the performance and vocals.")]
            }[stage]
            element('summary',title,d)
            element('small',help,d)
            if(stage==="ABC"){
                const label=element("label","",d)
                const fallback=element("input","",label)
                fallback.type="checkbox";fallback.checked=draft.abcFallback!==false
                fallback.onchange=()=>draft.abcFallback=fallback.checked
                element("span",T("補正に失敗したらABCなしで続行","Continue without ABC if recovery fails"),label)
                element("small",T("Guidedで楽譜の拍子・テンポに矛盾があると最大2回再作成。オフの場合は補正失敗時に停止します。固定した楽譜は変更しません。","Guided retries conflicting scores up to twice. Uncheck to stop on failure. Fixed scores are preserved."),d)
            }
            const group=element('div','',d,'settings')
            fields.forEach((f,i)=>field(group,f,draft[stage],i,[[.05,2,.05],[1,1000,1],[.01,1,.01],[1,2,.005],[0,100,1]][i]))
            }
            const d=element('details','',P);element('summary',T('音響生成（KSampler）','Sound synthesis (KSampler)'),d);element('small',T('音楽トークンをもとに音を合成し、VAEで再生できる音声に変換します。','Synthesizes from music codes. The VAE decodes the result into audio.'),d);let g=element('div','',d,'settings')
            field(g,'Steps',draft,'steps',[1,10000,1]);field(g,'CFG',draft,'cfg',[0,100,.1])
            field(g,'Denoise',draft,'denoise',[0,1,.01])
            for(const [k,values] of [['sampler',data.samplers],['scheduler',data.schedulers]]){
                const label=element('label','',g)
                element('span',k,label)
                const select=element('select','',label)
                opts(select,values.map(x=>[x,x]),draft[k])
                select.onchange=()=>draft[k]=select.value
            }
        }
        drawMusic(music)
        selectAI(true)
        resetButton.onclick=()=>{
            if(!aiRoot.hidden){ai.reset();return}
            draft=JSON.parse(defaults);reset=true;drawMusic(music)
        }
        cancel.onclick=()=>D.close()
        save.onclick=async()=>{
            for(const n of P.querySelectorAll("input:invalid")){
                const d=n.closest("details")
                if(d?.hidden)continue
                selectAI(aiRoot.contains(n))
                if(d)d.open=true
                n.reportValidity()
                return
            }
            save.disabled=true
            try{
                await ai.save()
                if(!D.open||!P.contains(save))return
                if(!draft.abc&&!reset){draft.ABC=c.params.ABC.slice();draft.limit=c.params.limit}
                undo=null;c.params=draft
                if(!draft.abc)c.abcFixed=false
                commit();D.close()
            }catch(e){selectAI(true);problem.textContent=e.message;problem.scrollIntoView({block:"nearest"})}
            finally{save.disabled=false}
        }
    }

    function replaceConfig(next){
        undo={fullState:structuredClone(c)}
        c=next
        category=preset()?.category.id
        translate()
        commit()
    }
    const openScore=()=>planEditor({P,D,T,recommended:recommend(c),element,openDialog,current:()=>c,apply:replaceConfig,latest:lastTake(node),draw,
        preview:(draft,active)=>{
            const wire=usesExternal()?wireInfo("lyrics"):null
            return preview(wire?.text!==undefined?{...draft,lyrics:wire.text}:draft,T,
                linked(node,"caption")||!!wire&&wire.text===undefined,active)
        }})
    $("openScore").onclick=openScore
    $("songPlan").onclick=()=>openTimeline()
    $("drawSong").onclick=()=>openTimeline(null,true)
    function openTimeline(historyTake,drawNow=false){
        refresh() // Refresh derived caption after a wiring change before taking the edit snapshot.
        const before=JSON.stringify(c),source=inputNode("lyrics")
        const wire=usesExternal()?wireInfo("lyrics"):null
        const muted=c.inst||c.delivery==="bed"
        const words=muted?"":wire?wire.text:c.lyrics??""
        const same=()=>{
            const live=usesExternal()?wireInfo("lyrics"):null
            return JSON.stringify(c)===before&&inputNode("lyrics")===source&&wire?.link===live?.link&&
                wire?.text===live?.text&&!live?.pending
        }
        timeline({D,P,T,drawNow,catalog:data.presets,openDialog,openScore,take:historyTake??lastTake(node),autoOpen:!!historyTake,c,words,preset:preset(),wire,muted,externalCaption:linked(node,'caption'),
            apply(next,lyrics){
                if(!same())return false
                if(!muted&&lyrics!==words){
                    if(wire?.sheet){
                        if(!applyStructure(source,words,lyrics))return false
                    }else{
                        next.lyrics=lyrics
                        if(wire)next.lyricsSource="local"
                    }
                }
                replaceConfig(next)
                return true
            }})
    }
    function inspect(take){
        showResults({P,D,T,element,openDialog,current:()=>c,apply:replaceConfig,
            last:()=>lastTake(node),node,wireInfo,draw,take,drafts})
    }
    $("results").onclick=()=>inspect()
    $("takes").onclick=()=>historyEditor({dial:node,openTimeline,P,D,T,element,openDialog,current:()=>c,apply:replaceConfig,randomSeed,retake,inspect,captionState,
        external:()=>["caption","lyrics"].filter(k=>linked(node,k)),presets})
    $("details").onclick=settings
    for(const name of ["keydown","keyup","wheel","pointerdown","mousedown","dblclick","contextmenu"]){
        root.addEventListener(name,e=>{
            e.stopPropagation()
            if (e.isComposing && e.key==="Escape") e.preventDefault()
        })
    }
    const lib=library({data,T,D,P,openDialog,element,current:()=>c,external:()=>linked(node,"caption"),
        changed:list=>{
            presets=list
            if(c){
                if(category!=="*")category=preset()?.category.id
                pickLists()
                refresh()
            }
        },
        select:(p,removed)=>{category=p.category.id;choose(p,true,removed)}
    })
    $("menu").onclick=lib.open
    raw.hidden=true
    raw.options.dynamicPrompts=false
    if(raw.element)raw.element.hidden=true
    if(raw.value===spec.default){
        initial.seed=randomSeed()
        raw.value=JSON.stringify(initial)
    }
    restore()
    const widget=node.addDOMWidget("flash_dial","FLASH_DIAL_UI",host,{
        serialize:false,hideOnZoom:false,getHeight:height,getMinHeight:height,
        onDraw:w=>{w.width=undefined}
    })
    widget.serialize=false
    widget.options.serialize=false
    raw.beforeQueued=()=>{queuedSeed=c.seed}
    let queuedSeed
    raw.afterQueued=()=>{
        if(c.random==="randomize"&&queuedSeed===c.seed)roll()
    }
    const orig=node.onConfigure
    node.onConfigure=function(...args){
        const result=orig?.apply(this,args)
        restore()
        restoredHeight=Number(args[0]?.size?.[1])||undefined
        layoutKey=null
        return result
    }
    const tick=()=>{
        if(lastRaw!==raw.value)restore()
        else if(jp!==locale())translate()
        else if(lastWires!==wires())refresh()
        layout()
    }
    let timer,unwatch
    const start=()=>{
        clearInterval(timer)
        lib.start()
        unwatch?.();unwatch=watchAI(()=>{if(c)refresh()})
        timer=setInterval(tick,350)
    }
    const removed=node.onRemoved, added=node.onAdded
    node.onRemoved=function(...args){clearInterval(timer);unwatch?.();lib.stop();editor.dispose();D.close();return removed?.apply(this,args)}
    node.onAdded=function(...args){start();return added?.apply(this,args)}
    if(node.graph)start()
    node.setSize([610,Math.max(height()+58,node.computeSize()[1])])
}

app.registerExtension({
    name:"ukr8.AceMusicFlashDial",
    beforeRegisterNodeDef(type,def){
        if(def.name!==id)return
        const previous=type.prototype.onNodeCreated
        type.prototype.onNodeCreated=function(...args){
            const result=previous?.apply(this,args)
            install(this,def.input.required.config[1])
            return result
        }
    }
})
