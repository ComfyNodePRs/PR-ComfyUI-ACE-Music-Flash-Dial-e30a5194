import {modes,modeLabel,allowed,meterCaption,makePrompt,summary,advice} from "./retry.js"
import {app} from "../../scripts/app.js"
import {api} from "../../scripts/api.js"

const typeId="Ukr8AceMusicFinish"
const editors=new WeakMap()
export function finishTargets(dial){
    return (dial.graph?._nodes??[]).filter(n=>n.type===typeId&&editors.has(n)&&
        n.getInputNode(n.inputs.findIndex(i=>i.name==="audio"))===dial)
}
export function reviewFinish(node,info,take){
    editors.get(node)?.show(info,take)
}
export function savedTake(node,id,take){
    editors.get(node)?.attach(id,take)
}
const layout=`
<style>
:host{box-sizing:border-box;display:flex;flex-direction:column;gap:5px;background:#272a32;color:#eef1f7;font:13px/1.4 system-ui,"Yu Gothic UI",sans-serif;width:100%;height:100%;overflow:auto;border-radius:10px;padding:9px 12px!important;scrollbar-width:thin}
*{box-sizing:border-box}div,label{display:flex;align-items:center;gap:7px;min-width:0}
button,select{font:inherit;font-weight:550;color:inherit;background:#353943;padding:6px 9px;min-width:0;border-radius:6px;border:1px solid #474c56;cursor:pointer}
select{background:#191c22;flex:1}button[aria-pressed=true]{background:#203934;border-color:#538a7b;color:#84eacd}
button:hover,select:hover{border-color:#83e7c6}button:disabled,input:disabled{opacity:.5;cursor:default}
input{margin:0;accent-color:#7ce5c4;min-width:0}input[type=range],.fill{flex:1}
#enabled{white-space:nowrap;padding-inline:8px}
#enabled[aria-checked=true]{color:#84eacd;background:#203934;border-color:#538a7b}
select:disabled{opacity:.6;cursor:default}
#mode{flex:0 1 91px}#rerun{background:#7ce5c4;color:#142924;flex:1}
#matchLabel,#saveLabel,small{color:#c2c9d8;font-size:12px}
#matchLabel,#saveLabel{margin-left:auto;gap:4px}
#style{color:#84eacd;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
section{display:grid;grid-template-columns:auto 1fr 1fr;gap:3px 10px;align-items:center;background:#1b1e25;border-radius:6px;padding:6px 10px;font-size:12px;text-align:right;font-variant-numeric:tabular-nums}
section>span:nth-child(3n+1){text-align:left;color:#c2c9d8}
#tempo{grid-column:1/-1;border-top:1px solid #363c47;padding-top:4px;margin-top:2px;gap:5px;flex-wrap:wrap;color:#c2c9d8}
#tempo b{color:#84eacd;font-weight:600}#comparison{margin-left:auto}#conversion{font-size:11px}
#meter{grid-column:1/-1;gap:6px;color:#c2c9d8;flex-wrap:wrap}
#meterValue,#meter[data-confidence=high] #confidence{color:#84eacd}
#meter[data-confidence=hold] #meterValue{color:inherit;font-weight:400}
#meter[data-confidence=medium] #confidence{color:#a8d7ff}
#meterTarget{margin-left:auto}
#meter[data-warn=true] #meterTarget{color:#fdc988;font-weight:650}
#play{width:42px;padding-inline:5px}#time,output{font-variant-numeric:tabular-nums;font-size:12px}
#status{overflow-wrap:anywhere;margin-top:-2px}#status[data-warn=true]{color:#fdc988}
#strengthLabel{color:#c2c9d8}#status:empty{display:none}:focus-visible{outline:2px solid #83e7c6}
#style{flex:1;min-width:0}
#retry{padding:1px 6px;font-size:12px;white-space:nowrap}
#comparison[data-review=true]{color:#ffd399}
#retry[data-suggest=true]{border-color:#eaa953;color:#ffd399}
#retryDialog{background:#272a32;color:inherit;border:1px solid #636c7b;border-radius:10px;width:min(410px,88vw);padding:16px;font:14px/1.5 system-ui;box-shadow:0 12px 40px #0008}
#retryDialog::backdrop{background:#080b1280}
#retryDialog h3{margin:0 0 6px}
#retryDialog p{margin:8px 0;white-space:pre-line}
#retryDialog select{width:100%}
#retryDialog [hidden]{display:none}
#retryDialog{max-height:90vh;overflow:auto}
#meterEdit{display:block;text-align:left;font-size:14px;background:transparent;padding:0}
#retryDialog textarea{display:block;width:100%;background:#191c22;color:inherit;font:inherit;padding:8px;border:1px solid #555e6b;border-radius:6px;resize:vertical}
#retryDialog label{margin:6px 0}
#retryDialog #meterError{color:#ffd399}
#retryDialog footer{display:flex;justify-content:flex-end;gap:10px;margin-top:14px}
#retryDialog #submit{background:#7ce5c4;color:#142924}
#retryDialog #diagnosis{color:#ffd399}
</style>
<div><button id="enabled" type="button" role="switch"></button><select id="profile"></select><select id="mode"></select></div>
<div><small id="style"></small><button id="retry" type="button" disabled></button></div>
<dialog id="retryDialog" aria-labelledby="retryTitle">
<h3 id="retryTitle"></h3><p id="numbers"></p><p id="diagnosis"></p>
<select id="retryMode"></select><p id="effect"></p>
<label id="linkRow"><input type="checkbox" id="meterLink"><span id="meterText"></span></label>
<section id="meterEdit" hidden>
<label><span id="targetLabel"></span><select id="newMeter"><option>3/4</option><option>4/4</option></select></label>
<textarea id="meterCaption" aria-label="Caption" rows="5"></textarea>
<small id="meterError" role="alert"></small></section>
<label><input type="checkbox" id="newSeed" checked><span id="seedText"></span></label>
<label><input type="checkbox" id="retrySave" checked><span id="mp3Text"></span></label>
<p id="preserve"></p>
<footer><button id="cancel"></button><button id="submit"></button></footer></dialog>
<label><span id="strengthLabel"></span><input type="range" min="0" max="100" step="1" id="strength"><output id="value"></output></label>
<div><button id="a"></button><button id="b"></button><label id="matchLabel"><input type="checkbox" checked id="match"><span id="align"></span></label></div>
<div><button id="play">▶</button><input type="range" id="seek" value="0" min="0" max="1" step="0.01"><span id="time"></span></div>
<section><span id="listening"></span><small>LUFS</small><small>True Peak</small>
<span id="dry"></span><span id="la"></span><span id="pa"></span>
<span id="wet"></span><span id="lb"></span><span id="pb"></span>
<div id="tempo"><span id="tempoLabel"></span><span id="conversion"></span><b id="bpm"></b><span id="comparison"></span></div>
<div id="meter" role="status"><span id="meterLabel"></span><b id="meterValue"></b><span id="confidence"></span><span id="meterTarget"></span></div></section>
<div><button id="rerun"></button><label id="saveLabel"><input type="checkbox" id="save"><span id="alsoSave"></span></label></div>
<small id="status" role="status"></small>
`

const view=ref=>api.apiURL("/view?"+new URLSearchParams(ref))
const stamp=t=>Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0")
const sinks=new Set(["SaveAudio","SaveAudioMP3","SaveAudioOpus","SaveAudioAdvanced"])
let catalog
async function profiles(){
    if(!catalog){
        const response=await api.fetchApi("/ace-flash-dial/finish")
        if(!response.ok)throw Error("Finish presets unavailable")
        catalog=await response.json()
    }
    return catalog
}

function install(node){
    const raw=node.widgets.find(w=>w.name==="config")
    if(!raw||!node.addDOMWidget)return
    raw.hidden=true
    if(raw.element)raw.element.hidden=true
    const host=document.createElement("div")
    host.className="ace-music-finish"
    const root=host.attachShadow({mode:"open"})
    root.innerHTML=layout
    const $=id=>root.getElementById(id)
    const set=(id,text)=>{$(id).textContent=text}
    const players=[new Audio(),new Audio()]
    let active=1,info=null,cfg,signature,ja,timer,busy=false,pending=null,error="",expired=false
    const T=(j,e)=>ja?j:e
    let take=null, receivedId=null, retrying=false, dialogTake=null
    function source(){
        const i=node.inputs.findIndex(x=>x.name==="audio")
        return i<0?null:node.getInputNode(i)
    }
    function language(){
        const dial=source()?.widgets?.find(w=>w.name==="flash_dial")?.element
        if(dial?.lang)return dial.lang==="ja"
        let lang
        try{lang=JSON.parse(localStorage.getItem("flashDial.locale"))}catch{}
        return (lang&&lang!=="auto"?lang:String(app.ui.settings.getSettingValue("Comfy.Locale")||"en")).startsWith("ja")
    }
    function currentStyle(){
        const n=source()
        if(n?.type!=="Ukr8AceMusicFlashDial")return ""
        try{return JSON.parse(n.widgets.find(w=>w.name==="config").value).style}catch{return ""}
    }
    function describe(style){
        const entry=catalog?.styles[style]
        return entry?.label[ja?"ja":"en"]||style||T("外部音声","External audio")
    }
    function sync(force=false){
        const lang=language(),style=currentStyle()
        const key=[lang,style,raw.value,!!catalog].join("|")
        if(!force&&key===signature)return
        signature=key;ja=lang
        cfg=JSON.parse(raw.value)
        host.lang=ja?"ja":"en"
        $("profile").replaceChildren(new Option(T("自動連携","Auto"),"Auto"),...(catalog?.profiles??[]).map(x=>new Option(x,x)))
        $("profile").value=cfg.profile
        $("mode").replaceChildren(new Option(T("標準","Standard"),"Standard"),new Option(T("軽量","Light"),"Light"))
        $("mode").value=cfg.mode
        $("strength").value=cfg.strength
        set("value",cfg.strength+"%")
        const on=cfg.enabled!==false
        set("enabled",T("仕上げ ","Finish ")+(on?"ON":"OFF"))
        $("enabled").setAttribute("aria-checked",on)
        $("enabled").ariaLabel=T("仕上げ","Finish")
        $("enabled").title=T("オフでは次の実行で原音をそのまま出力します。補正設定は保持されます。","Off sends the original on the next run and retains the settings.")
        for(const id of ["profile","mode","strength"])$(id).disabled=!on
        set("strengthLabel",T("強度","Strength"))
        set("a",T("A 原音","A Original"));set("b",T("B 補正後","B Finished"))
        set("align",T("音量を揃える","Match volume"))
        set("dry",T("原音","Original"));set("wet",T("補正後","Finished"))
        set("listening",T("測定値","Levels"))
        set("rerun",T("仕上げだけ再実行","Finish only"))
        set("alsoSave",T("保存も行う","Also save"))
        for(const [id,title] of [
            ["profile",T("自動連携は生成時のスタイルを使用します。外部音声はNaturalです。","Auto uses the generated style or Natural for external audio.")],
            ["mode",T("標準は帯域別の分析と強弱の調整を追加します。","Standard adds spectral analysis and dynamics control.")],
            ["strength",T("0%で原音をそのまま出力","0% passes through the original")],
            ["seek",T("試聴位置","Playback position")],
            ["matchLabel",T("比較試聴のみ。保存音量は変わりません。","Audition only. Saved audio stays unchanged.")],
            ["rerun",T("前回の原音から再処理。作曲やSeed変更は行いません。","Reprocess the last original without composing or changing the seed.")],
            ["saveLabel",T("直結した標準の音声保存ノードを同時に実行","Run directly connected native audio savers too.")],
        ])$(id).title=$(id).ariaLabel=title
        update()
    }
    const pulseText=m=>m?.alternatives?.map(x=>x.bpm+" BPM · "+x.beats+T("拍"," beats")).join(" / ")
    const accentText=m=>m?.accentBpm?T("拍ごとの強弱","Beat accents")+" ("+m.accentBpm+" BPM) · "+(m.accent?m.accent+T("拍周期"," beats"):T("判定保留","Unclear")):""
    function showMeter(m){
        const row=$("meter")
        const hold=m?.confidence==="hold"
        row.dataset.confidence=m?.confidence??""
        row.dataset.warn=!!m?.mismatch
        set("meterLabel",T("推定拍子","Est. meter"))
        const duple=hold&&m.reason==="duple"
        set("meterValue",m?.alternatives?T("2拍・3拍候補","2 or 3 beats"):duple?T("2拍・4拍候補","2 or 4 beats"):m?.estimate??(hold?"":"—"))
        set("confidence",hold?T("判定保留","Uncertain"):m?.confidence==="high"?
            T("信頼度 高","High confidence"):m?.confidence==="medium"?T("信頼度 中","Medium confidence"):"")
        set("meterTarget",m?.target?(m.mismatch?T("⚠ 指定と相違 ","⚠ Differs from "):T("指定 ","Target "))+m.target:"")
        const reasons={
            accent:T("拍ごとの強弱と複数区間の反復から推定しました。","Beat accents support the repeated pattern in several windows."),
            disagreement:T("周期の分析と拍ごとの強弱が一致しません。","Recurrence and beat accents disagree."),
            stable:T("5区間すべてで同じ周期を検出しました。","All five windows agree."),
            partial:T("全体を含む3区間以上で同じ周期を検出しました。","At least three windows agree, including the full track."),
            duple:T("2拍単位の反復が強く、2拍子と4拍子を区別できません。","Two-beat repetition makes duple and quadruple meter ambiguous."),
            conflict:T("拍を取る速さによって判定が変わります。","Different tempo candidates give different meters."),
            unstable:T("区間によって拍の強弱が変わり、判定が安定しません。","The accent pattern varies across windows."),
            insufficient:T("音源が短いか、明瞭な拍の反復がありません。","Too short or no clear recurring pulse.")
        }
        row.title=m?(accentText(m)?accentText(m)+" · ":"")+(pulseText(m)?pulseText(m)+" · ":"")+reasons[m.reason]+" "+T("強弱の周期からの推定です。分母は確定できません。","Inferred from accents. The denominator is not independently detected."):
            T("測定結果は実行後に表示します。","Run to measure the meter.")
    }
    function update(){
        const style=currentStyle()
        const auto=cfg.profile==="Auto"
        const target=auto?(catalog?.styles[style]?.profile??"Natural"):cfg.profile
        $("style").title=$("style").textContent=describe(style)+" → "+(cfg.enabled===false?T("原音を出力","Original output"):target)
        for(const id of ["a","b","play","seek","match"])$(id).disabled=!info||expired
        if(info?.enabled===false)$("b").disabled=true
        $("rerun").disabled=!info||busy||expired
        $("save").disabled=busy
        $("a").setAttribute("aria-pressed",active===0)
        $("b").setAttribute("aria-pressed",active===1)
        const suggested=!!info?.rhythm?.suggested
        $("retry").dataset.suggest=suggested
        $("retry").disabled=busy||!take||source()?.type!=="Ukr8AceMusicFlashDial"
        set("retry",(suggested?"⚠ ":"")+T("リズム再生成","Retry rhythm"))
        $("retry").title=(info?advice(info,T)+" · ":"")+($("retry").disabled?
            T("履歴記録をONにし、Flash Dialを直接接続して生成してください。","Enable history and generate with a directly connected Flash Dial."):
            T("元のテイクを残して新しい候補を生成します。","Generate another take and retain the original."))
        const status=$("status")
        const changed=info&&((info.enabled===false)!==(cfg.enabled===false)||
            (cfg.enabled!==false&&(info.strength!==cfg.strength||info.choice!==cfg.profile||info.mode!==cfg.mode)))
        const preview=info?.enabled===false?[T("仕上げ OFF・原音","Finish OFF · Original")]:
            [info?.profile,info?.strength+"%",info?.mode==="Standard"?T("標準","Standard"):T("軽量","Light")]
        status.dataset.warn=!!(error||expired||changed)
        status.textContent=error||(expired?T("一時音源がありません。通常実行してください。","Audio expired. Run the workflow again."):
            busy?(retrying?T("リズム再生成中…","Retrying rhythm…"):T("前回の原音を仕上げ中…","Finishing the last take…")):
            info?[T("前回の出力","Last output"),...preview,
                  changed?T("設定は未反映","Settings pending"):""].filter(Boolean).join(" · "):
            T("最初に通常実行してください。","Run the workflow once to compare."))
        if(info&&info.style!==style)status.textContent+=" · "+T("再実行の原音 ","Rerun source ")+describe(info.style)
        else if(info?.seed&&!error&&!expired&&!busy&&!changed)status.textContent+=" · Seed "+info.seed
        status.title=info?[describe(info.style),info.seed?"Seed "+info.seed:""].join(" "):""
        for(const [suffix,m] of [["a",info?.before],["b",info?.after]]){
            set("l"+suffix,m?.lufs==null?"—":m.lufs.toFixed(1))
            set("p"+suffix,m?.peak==null?"—":m.peak.toFixed(1)+" dBTP")
        }
        showMeter(info?.meter)
        const t=info?.tempo
        const raw=t?.raw, factor=t?.factor
        const scale=factor===2?"×2":factor===.5?"÷2":""
        set("tempoLabel",T("推定BPM","Est. BPM"))
        set("conversion",scale&&Number.isFinite(raw)?raw.toFixed(1)+" "+scale+" →":"")
        set("bpm",Number.isFinite(t?.bpm)?t.bpm.toFixed(1):"—")
        const delta=Number.isFinite(t?.delta)?(t.delta>0?"+":t.delta===0?"±":"")+t.delta.toFixed(1):"—"
        $("comparison").dataset.review=!!info?.rhythm&& !["ok","minor","unknown"].includes(info.rhythm.level)
        $("comparison").title=info?advice(info,T):""
        set("comparison",Number.isFinite(t?.target)?T("指定 ","Target ")+t.target+T("　差 "," · Δ ")+delta:"")
        $("tempo").title=T("原音から推定したA/B共通のテンポです。音源の速度は変わりません。","Estimated from the original for both A/B tracks. Playback speed is unchanged.")+
            (scale?(factor===2?T(" 半速で検出したため2倍で表示。"," Half-time detected, shown at double the rate."):T(" 倍速で検出したため半分で表示。"," Double-time detected, shown at half the rate.")):
             info&&!Number.isFinite(t?.bpm)?T(" 測定できない音源、または未測定の履歴です。"," Uncertain tempo or unmeasured history entry."):"")
        gain()
        clock()
    }
    function commit(enabled=cfg.enabled!==false){
        const old=raw.value
        const next=JSON.stringify({enabled,profile:$("profile").value||cfg.profile,mode:$("mode").value,strength:Number($("strength").value)})
        if(next===old)return
        node.graph?.beforeChange()
        raw.value=next
        node.onWidgetChanged?.("config",next,old,raw)
        node.graph?.afterChange()
        node.setDirtyCanvas(true,true)
        error="";sync(true)
    }
    $("strength").oninput=()=>set("value",$("strength").value+"%")
    for(const k of ["profile","mode","strength"])$(k).onchange=()=>commit()
    $("enabled").onclick=()=>{
        commit(cfg.enabled===false)
        if(info&&!expired)$(cfg.enabled&&info.enabled!==false?"b":"a").click()
    }
    function clock(){
        const a=players[active],duration=Number.isFinite(a.duration)?a.duration:0
        $("seek").max=duration||1
        $("seek").value=a.currentTime
        set("time",stamp(a.currentTime)+" / "+stamp(duration))
        set("play",a.paused?"▶":"Ⅱ")
        $("play").ariaLabel=a.paused?T("再生","Play"):T("一時停止","Pause")
    }
    function gain(){
        if(!info)return
        const values=[info.before.lufs,info.after.lufs]
        const valid=values.every(Number.isFinite)
        $("match").disabled=!valid||expired
        players.forEach((player,i)=>{
            player.volume=$("match").checked&&valid?Math.pow(10,(Math.min(...values)-values[i])/20):1
        })
    }
    $("match").onchange=gain
    async function play(){
        try{await players[active].play()}catch(e){if(e.name!=="AbortError"){error=T("音声を再生できません。","Playback unavailable.");update()}}
    }
    $("play").onclick=()=>players[active].paused?play():players[active].pause()
    $("seek").oninput=()=>{players[active].currentTime=Number($("seek").value);clock()}
    players.forEach((p,i)=>{
        p.preload="metadata"
        p.ontimeupdate=p.onloadedmetadata=p.onplay=p.onpause=clock
        p.onerror=()=>{if(p.hasAttribute("src")){expired=true;players.forEach(a=>a.pause());update()}}
        $(i?"b":"a").onclick=()=>{
            if(active===i)return
            const prev=players[active],resume=!prev.paused,pos=prev.currentTime
            prev.pause();active=i
            p.currentTime=pos;update();gain()
            if(resume)play()
        }
    })
    function display(item){
        info=item;error="";expired=false;active=item.enabled===false?0:1
        $("save").checked=false
        players.forEach((p,i)=>{
            p.pause()
            if(i&&item.enabled===false)p.removeAttribute("src")
            else p.src=view(i?item.finished:item.original)
            p.load()
        })
        sync(true)
    }
    editors.set(node,{
        show(item,record){
            if(busy)return
            receivedId=null;take=record??null
            display(item)
            app.canvas.centerOnNode?.(node)
        },
        attach(id,record){
            if(id===receivedId&&info?.original.filename===record.finish?.original.filename){
                take=record;update()
            }
        }
    })
    const dialog=$("retryDialog")
    function resetMeterText(){
        $("meterCaption").value=meterCaption(dialogTake,$("newMeter").value)
        $("meterError").textContent=""
    }
    $("newMeter").onchange=resetMeterText
    $("meterLink").onchange=()=>{$("meterEdit").hidden=!$("meterLink").checked}
    const refreshMode=()=>{
        const mode=$("retryMode").value
        set("effect",({
            performance:T("Planと使用した楽譜を維持し、演奏を作り直します。","Keep the plan and existing score. Generate new music tokens."),
            score:T("Planを維持し、楽譜と演奏を作り直します。","Keep the plan. Regenerate score and performance."),
            full:T("Planから作り直します。曲調や旋律も変わることがあります。","Regenerate from the plan stage. The melody may change.")
        })[mode]??"")
        const enabled=mode==="full"&&dialogTake.config.params.mode==="Guided"
        $("linkRow").hidden=!enabled
        $("meterEdit").hidden=!enabled||!$("meterLink").checked
        if(mode==="score"&&dialogTake.finish?.meter?.target&&dialogTake.meta?.timesignature&&
            String(dialogTake.meta.timesignature).split("/")[0]!==dialogTake.finish.meter.target.split("/")[0]){
            $("effect").textContent+=" "+T("元のPlanの拍子が優先されます。","The original Plan meter takes priority.")
        }
        $("newSeed").disabled=mode==="performance"
        if($("newSeed").disabled)$("newSeed").checked=true
    }
    $("retryMode").onchange=refreshMode
    $("cancel").onclick=()=>dialog.close()
    $("retry").onclick=()=>{
        if(!take||busy)return
        dialogTake=take
        const f=take.finish,t=f.tempo,m=f.meter,r=f.rhythm
        set("retryTitle",T("リズム再生成","Retry rhythm"))
        set("numbers",T("指定 ","Target ")+(t?.target??"—")+" BPM · "+(m?.target??"—")+"\n"+T("測定 ","Measured ")+summary(f,T)+
            (r?.candidates?.length?"\n"+T("周期候補 ","Pulse candidates ")+r.candidates.join(" / ")+" BPM":""))
        set("diagnosis",advice(f,T)+(accentText(m)?"\n"+accentText(m):"")+(pulseText(m)?"\n"+pulseText(m):""))
        set("meterText",T("拍子に合わせてCaptionとPlanを調整","Adapt caption and Plan to meter"))
        set("targetLabel",T("指定拍子","Meter"))
        $("meterLink").checked=false
        $("newMeter").value=m?.target==="3/4"||(!m?.target&&take.config.meter==="3/4")?"3/4":"4/4"
        resetMeterText()
        const select=$("retryMode")
        select.ariaLabel=T("再生成方法","Retry method")
        select.replaceChildren()
        for(const mode of modes){
            const opt=new Option(modeLabel(mode,T),mode)
            opt.disabled=!allowed(take,mode)
            select.add(opt)
        }
        const plan=take.meta??{}
        const offPlan=(t?.target&&Number(plan.bpm)!==t.target)||(m?.target&&String(plan.timesignature??"").split("/")[0]!==m.target.split("/")[0])
        if(offPlan){
            const reason=allowed(take,"full")?T("楽曲全体でPlanを作り直せます。","Whole song will rebuild the Plan."):T("固定中のためPlanを変更できません。","Locks prevent changing the Plan.")
            $("diagnosis").textContent+="\nPlan "+(plan.bpm??"—")+" BPM · "+(plan.timesignature??"—")+T(" 拍子。"," beats. ")+reason
        }
        const preferred=offPlan||r?.meterRetry&&allowed(take,"full")?"full":r?.meterRetry?"score":"performance"
        select.value=allowed(take,preferred)?preferred:modes.find(v=>allowed(take,v))??""
        $("submit").disabled=!select.value
        $("newSeed").checked=true
        set("seedText",T("新しいSeedを使う","Use a new seed"))
        set("mp3Text",T("MP3も保存（V0）","Also save MP3 (V0)"))
        set("preserve",T("歌詞・仕上げ設定と固定項目を維持。曲調の調整は今回のみ。元の曲は履歴に残ります。","Retains lyrics, Finish settings and locks. Caption edits only affect this take. Compare in History."))
        set("cancel",T("キャンセル","Cancel"))
        set("submit",T("再生成","Generate"))
        refreshMode()
        dialog.showModal()
    }
    $("submit").onclick=async()=>{
        const dial=source()
        if(busy||!take||dialogTake!==take||dial?.type!=="Ukr8AceMusicFlashDial")return
        const adjustment=$("meterEdit").hidden?undefined:{meter:$("newMeter").value,caption:$("meterCaption").value}
        if(adjustment&&(!adjustment.caption.trim()||[...adjustment.caption.matchAll(/\b\d+\s*\/\s*(?:2|4|8|16)\b/g)].some(x=>x[0].replace(/\s/g,"")!==adjustment.meter))){
            set("meterError",T("Captionを入力し、拍子を指定と合わせてください。","Enter a caption with a matching meter."))
            return
        }
        dialog.close()
        busy=true;retrying=true;error="";update()
        try{
            let seed=take.config.seed
            if($("newSeed").checked){
                do{seed=String(Math.floor(Math.random()*Number.MAX_SAFE_INTEGER))}while(seed===take.config.seed)
            }
            const id=String(node.id)
            const output=makePrompt(take,$("retryMode").value,seed,String(dial.id),id,adjustment)
            if($("retrySave").checked)output[id+"_mp3"]={class_type:"SaveAudioMP3",inputs:{audio:[id,0],quality:"V0",filename_prefix:"audio/flash_retry"}}
            const res=await api.queuePrompt(0,{output,workflow:app.graph.serialize()})
            pending=res.prompt_id
            if(!pending)throw Error("queue")
        }catch(e){
            busy=retrying=false
            error=T("再生成を開始できません。","Could not start retry.")+" "+e.message
            update()
        }
    }
    // A separate prompt deliberately contains no Dial, sampler or text nodes.
    $("rerun").onclick=async()=>{
        if(!info||busy||expired)return
        busy=true;error="";update()
        const id=String(node.id)
        try{
            const replay={file:info.original.filename,style:info.style,seed:info.seed,targetBpm:info.tempo?.target,targetMeter:info.meter?.target}
            const output={[id]:{class_type:typeId,inputs:{config:JSON.stringify({...cfg,replay})}}}
            if($("save").checked){
                const graph=(await app.graphToPrompt()).output
                for(const [key,n] of Object.entries(graph)){
                    const wire=n.inputs.audio
                    if(!sinks.has(n.class_type)||!Array.isArray(wire)||String(wire[0])!==id||wire[1]!==0)continue
                    if(Object.entries(n.inputs).some(([k,v])=>k!=="audio"&&Array.isArray(v)))throw Error("saver")
                    output[key]=n
                }
                if(Object.keys(output).length===1)throw Error("saver")
            }
            const res=await api.queuePrompt(0,{output,workflow:app.graph.serialize()})
            pending=res.prompt_id
            if(!pending)throw Error("queue")
        }catch(e){
            busy=false
            error=e.message==="saver"?T("標準の音声保存ノードを直結し、保存設定をノード内で指定してください。","Connect a native audio saver with local settings."):
                T("仕上げをキューに追加できません。","Could not queue Finish.")
            update()
        }
    }
    function done(event){
        if(!pending||event.detail.prompt_id!==pending)return
        pending=null;busy=false
        if(event.type!=="execution_success")error=retrying?T("再生成を中断しました。元の履歴は残ります。","Retry stopped. The original is still in History."):T("仕上げが完了しませんでした。原音がない場合は通常実行してください。","Finish failed. Run normally if the original expired.")
        if(retrying&&/conflicting ABC [MQ] fields|ABC rhythm conflict/.test(event.detail.exception_message??"")){
            error=T("ABCの拍子・テンポが矛盾しています。Seedを変えてください。","Conflicting ABC rhythm fields. Try a new seed.")
        }
        retrying=false;update()
    }
    const events=["execution_success","execution_error","execution_interrupted"]
    const add=node.onAdded,remove=node.onRemoved
    function received({detail:d}){
        const item=d.output?.flashFinish?.[0]
        if(item&&String(d.display_node??d.node)===String(node.id)&&node.graph===app.graph){
            receivedId=d.prompt_id;take=null
            display(item)
        }
    }
    function start(){
        clearInterval(timer)
        api.addEventListener("executed",received)
        for(const e of events)api.addEventListener(e,done)
        sync(true)
        profiles().then(()=>sync(true)).catch(()=>{error=T("プリセットを取得できません。","Could not load profiles.");update()})
        timer=setInterval(sync,400)
    }
    node.onAdded=function(...args){const out=add?.apply(this,args);start();return out}
    node.onRemoved=function(...args){
        clearInterval(timer)
        api.removeEventListener("executed",received)
        for(const e of events)api.removeEventListener(e,done)
        for(const p of players){p.pause();p.removeAttribute("src");p.load()}
        dialog.close();take=dialogTake=receivedId=null;retrying=false
        info=null;pending=null;busy=false
        return remove?.apply(this,args)
    }
    for(const e of ["keydown","keyup","wheel","pointerdown","mousedown","dblclick","contextmenu"])
        root.addEventListener(e,event=>event.stopPropagation())
    const priorResize=node.onResize
    node.onResize=function(size,...args){
        size[0]=Math.max(size[0],350)
        return priorResize?.call(this,size,...args)
    }
    const widget=node.addDOMWidget("finish","ACE_FINISH_UI",host,{
        serialize:false,hideOnZoom:false,getHeight:()=>350,getMinHeight:()=>350,onDraw:w=>{w.width=undefined}
    })
    widget.serialize=widget.options.serialize=false
    node.setSize([396,418])
    if(node.graph)start()
}

app.registerExtension({
    name:"ukr8.AceMusicFinish",
    beforeRegisterNodeDef(type,def){
        if(def.name!==typeId)return
        const prev=type.prototype.onNodeCreated
        type.prototype.onNodeCreated=function(...args){
            const out=prev?.apply(this,args)
            install(this)
            return out
        }
    }
})
