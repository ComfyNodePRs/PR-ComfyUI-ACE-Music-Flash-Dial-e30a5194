import {barChanges} from "./form_report.js"
import {managed,takePanel} from "./takes.js"
import {api} from "../../scripts/api.js"
import {app} from "../../scripts/app.js"
import {advice,bestTake,groupOf,modeLabel,summary} from "./retry.js"
import {finishTargets,reviewFinish,savedTake} from "./finish.js"

const last=new WeakMap(),pending=new Map()
export const lastTake=node=>last.get(node)
let failure=""
function transaction(mode,fn){
    return new Promise((resolve,reject)=>{
        const open=indexedDB.open("ACE-Music-Flash-Dial:"+String(api.user??"default"),1)
        open.onupgradeneeded=()=>open.result.createObjectStore("takes",{keyPath:"id"})
        open.onerror=()=>reject(open.error)
        open.onsuccess=()=>{
            const db=open.result,tx=db.transaction("takes",mode)
            const result=fn(tx.objectStore("takes"))
            tx.oncomplete=()=>resolve(result.result)
            tx.onabort=()=>reject(tx.error)
            db.close()
        }
    })
}
const put=t=>transaction("readwrite",s=>s.put(t))
api.addEventListener("executed",({detail:d})=>{
    const item=d.output?.flashDial?.[0]
    if(managed(item))return
    if(!item){
        if(d.output?.flashFinish?.[0]?.rerun&&!pending.has(d.prompt_id))pending.set(d.prompt_id,new Map())
        return
    }
    const node=app.graph?.getNodeById(d.display_node??d.node)
    if(!pending.has(d.prompt_id))pending.set(d.prompt_id,new Map())
    pending.get(d.prompt_id).set(String(d.node),{node,item})
})
for(const name of ["execution_error","execution_interrupted"])api.addEventListener(name,e=>pending.delete(e.detail.prompt_id))
api.addEventListener("execution_success",async({detail:{prompt_id:id}})=>{
    const items=pending.get(id)
    if(!items)return
    pending.delete(id)
    const created=Date.now()
    for(const [key,{node,item}] of items){
        if(!node||node.type!=="Ukr8AceMusicFlashDial"||!item.config)continue
        const {codes,peaks,...info}=item
        last.set(node,{...info,created,id:id+"/"+key})
        window.dispatchEvent(new CustomEvent("flash-dial-result",{detail:node}))
    }
    try{
        let record
        for(const ms of [100,250,500,1000,2000]){
            await new Promise(r=>setTimeout(r,ms))
            try{
                const res=await api.fetchApi("/history/"+encodeURIComponent(id))
                if(res.ok&&(record=(await res.json())[id]))break
            }catch(e){if(ms===2000)console.warn("Flash Dial audio reference",e)}
        }
        const graph=record?.prompt?.[2]??{}
        const outputs={...record?.outputs}
        for(const [key,{item}] of items)if(!outputs[key]?.flashDial)outputs[key]={flashDial:[item]}
        const entries=Object.entries(outputs)
        function attached(dest,origin){
            const wire=graph[dest]?.inputs?.audio
            return Array.isArray(wire)&&String(wire[0])===origin&&wire[1]===0
        }
        function audioRef(origin){
            const links=entries.flatMap(([dest,result])=>attached(dest,origin)?result.audio??[]:[])
            return links.find(x=>x.type==="output")??links[0]
        }
        for(const [key,out] of entries){
            const replay=out.flashFinish?.[0]
            if(replay?.rerun&&replay.seed){
                const prior=await transaction("readonly",s=>s.getAll())
                const source=prior.find(t=>t.finish?.original.filename===replay.original.filename&&
                    t.finish.seed===replay.seed&&t.finish.style===replay.style)
                if(source){
                    const saved={...source,batch:undefined,finish:replay,ref:audioRef(key)??replay.finished,
                        id:id+"/"+key,created,favorite:false}
                    await put(saved)
                    savedTake(app.graph?.getNodeById(key),id,saved)
                }
            }
            const take=out.flashDial?.[0]
            if(!take?.config||managed(take))continue
            const origin=String(record?.meta?.[key]?.real_node_id??key.split(".")[0])
            const chain=entries.find(([dest,r])=>attached(dest,origin)&&r.flashFinish?.[0])
            const finish=chain?.[1].flashFinish[0]
            const ref=finish?(audioRef(chain[0])??finish.finished):audioRef(origin)
            const node=items.get(key)?.node
            const previous=last.get(node)
            if(previous?.id===id+"/"+key){
                previous.ref=ref
                previous.finish=finish
                window.dispatchEvent(new CustomEvent("flash-dial-result",{detail:node}))
            }
            if(take.config.history!==false){
                const saved={...take,ref,finish,id:id+"/"+key,created,favorite:false}
                await put(saved)
                if(chain)savedTake(app.graph?.getNodeById(chain[0]),id,saved)
            }
        }
        failure=record?"":"ComfyUI history unavailable"
        window.dispatchEvent(new Event("flash-dial-takes"))
    }catch(e){failure=e.message;console.warn("Flash Dial history",e)}
})

export function historyEditor({dial,openTimeline,P,D,T,element:add,openDialog,current,apply,randomSeed,external,presets,retake,inspect,captionState}){
    openDialog(T("履歴・比較","History & comparison"))
    const tabs=add("div","",P,"row dialRow")
    const library=add("button",T("履歴","History"),tabs)
    const multi=add("button",T("複数テイク・比較","Batch & compare"),tabs)
    const compare=add("div","",P)
    compare.hidden=true
    const normal=add("div","",P)
    normal.style.cssText="display:grid;gap:12px;min-width:0"
    const row=parent=>add("div","",parent??normal,"row dialRow")
    const tools=row(),query=add("input","",tools,"fill")
    query.placeholder=T("スタイル・歌詞・Seedを検索","Search style, lyrics or seed")
    const fav=add("button","☆",tools),toggle=add("button","",tools)
    fav.title=T("お気に入りのみ","Favorites only")
    let starred=false,records=[],selected
    const sync=()=>toggle.textContent=current().history===false?T("記録 OFF","Record OFF"):T("記録 ON","Record ON")
    sync()
    toggle.onclick=()=>{apply({...current(),history:current().history===false});sync()}
    const list=add("select","",normal)
    list.className="takeList"
    list.size=5;list.ariaLabel=T("テイク","Takes")
    list.style.height="auto"
    const box=add("div","",normal,"textbox")
    const note=add("small","",normal)
    const describe=t=>{
        const p=presets.find(p=>p.id===t.config.style)
        const steps=t.config.params.steps
        const label=t.reused?T("再合成","Re-render"):steps===8?T("下書き","Draft"):T("生成","Render")
        const lora=t.config.lora
        const rhythm=t.rhythmRetry?modeLabel(t.rhythmRetry.mode,T)+" · ":""
        return (t.batch?"#"+t.batch.index+"/"+t.batch.count+" · ":"")+(t.favorite?"★ ":"")+rhythm+label+" "+steps+" · "+new Date(t.created).toLocaleString()+" · "+(p?T(p.label.ja,p.label.en):t.config.style)+" · "+t.seconds+" s · "+t.config.seed+(lora?.enabled&&lora.strength?" · LoRA "+lora.strength.toFixed(2):"")+(t.finish?.enabled===false?" · Finish OFF":t.finish?" · "+t.finish.profile+" "+t.finish.strength+"%":"")
    }
    function filter(){
        const q=query.value.toLowerCase().trim()
        list.replaceChildren()
        const sorted=new Map()
        for(const t of records){
            const key=groupOf(t)
            if(!sorted.has(key))sorted.set(key,[])
            sorted.get(key).push(t)
        }
        for(const t of [...sorted.values()].flat()){
            if(starred&&!t.favorite)continue
            if(![describe(t),t.caption,t.lyrics,t.config.style].join(" ").toLowerCase().includes(q))continue
            list.add(new Option(describe(t),t.id))
        }
        list.value=[...list.options].some(o=>o.value===selected)?selected:list.options[0]?.value??""
        show()
    }
    function fail(e){note.textContent=e.message}
    async function load(){
        records=(await transaction("readonly",s=>s.getAll())).sort((a,b)=>b.created-a.created)
        if(D.open&&P.contains(box)){filter();panel.update(records)}
    }
    const reload=()=>load().catch(fail)
    function show(){
        box.querySelector("audio")?.pause()
        box.replaceChildren()
        selected=list.value
        const t=records.find(t=>t.id===selected)
        note.textContent=failure||T("このブラウザーに保存。試聴には保存・プレビューまたはFinishを接続してください。","Stored in this browser. Connect Save, Preview or Finish for playback.")
        if(!t){add("small",T("該当する履歴はありません","No takes found"),box);return}
        const player=add("audio","",box)
        if(t.ref){
            player.controls=true;player.preload="metadata"
            player.onerror=()=>{if(box.contains(player))note.textContent=T("音声が見つかりません。設定は復元できます","Audio unavailable. Settings can still be restored.")}
            player.src=api.apiURL("/view?"+new URLSearchParams({filename:t.ref.filename,subfolder:t.ref.subfolder||"",type:t.ref.type}))
        }else player.hidden=true
        const group=records.filter(item=>groupOf(item)===groupOf(t)).sort((a,b)=>a.created-b.created)
        if(t.abcFallback)add("small",T("ABC補正失敗・楽譜なしで生成","Score recovery failed · generated without ABC"),box)
        if(t.rhythmRetry?.originalCaption)add("small",T("拍子に合わせて曲調を調整","Caption adapted to meter")+" · "+t.config.meter,box)
        if(t.finish?.rhythm)add("small",summary(t.finish,T)+" · "+advice(t.finish,T),box)
        if(group.length>1){
            const compare=add("details","",box)
            compare.open=true
            add("summary",T("リズム比較","Compare rhythm")+" ("+group.length+")",compare)
            const recommended=bestTake(group)
            for(const candidate of group){
                const line=row(compare)
                const active=candidate.id===t.id
                const label=modeLabel(candidate.rhythmRetry?.mode,T)+" · "+summary(candidate.finish,T)
                const select=add("button",(active?"● ":"")+label,line,"fill")
                select.title="Seed "+candidate.config.seed+" · "+advice(candidate.finish,T)
                if(candidate.id===recommended)add("small",T("推奨","Best match"),line)
                select.onclick=()=>{
                    const position=player.currentTime,playing=!player.paused
                    if(![...list.options].some(o=>o.value===candidate.id)){
                        query.value="";starred=false;fav.textContent="☆"
                    }
                    selected=candidate.id;filter()
                    const audio=box.querySelector("audio")
                    if(!audio?.src)return
                    audio.onloadedmetadata=()=>{
                        audio.currentTime=position<audio.duration?position:0
                        if(playing)audio.play().catch(fail)
                    }
                }
            }
        }
        if(t.finish){
            const actions=row(box)
            const source=add("select","",actions,"fill")
            source.ariaLabel=T("試聴する音声","Preview source")
            source.add(new Option(t.finish.enabled===false?T("仕上げ OFF・原音","Finish OFF · Original"):T("補正後","Finished")+" · "+t.finish.profile+" "+t.finish.strength+"%","wet"))
            source.add(new Option(T("原音（一時ファイル）","Original (temporary)"),"dry"))
            for(const target of finishTargets(dial)){
                const open=add("button",T("原音をFinishへ","Open in Finish")+" #"+target.id,actions)
                open.title=T("この原音を仕上げ直します。曲やSeedは変更しません。","Review this original in Finish without changing the composition or seed.")
                open.onclick=()=>{player.pause();D.close();reviewFinish(target,t.finish,t)}
            }
            source.onchange=()=>{
                player.pause()
                const r=source.value==="dry"?t.finish.original:t.ref
                player.src=api.apiURL("/view?"+new URLSearchParams({filename:r.filename,subfolder:r.subfolder||"",type:r.type}))
            }
        }
        if(t.stamp&&t.codes?.length&&t.plan?.trim()){
            const replay=row(box)
            const use=add("button",T("この曲を仕上げる","Re-render this take"),replay,"accent")
            add("small",T("音楽トークンを再利用 · 15ステップに設定後、通常のキューで実行","Reuse music tokens · Sets 15 steps. Queue to run."),replay,"fill")
            use.dataset.replay="1";use.onclick=()=>restore("replay")
        }else add("small",T("この履歴では音楽トークンを再利用できません。設定の復元は可能です。","Token replay unavailable for this entry. Settings can still be restored."),box)
        const top=row(box)
        add("button",T("生成結果","Results"),top).onclick=()=>{player.pause();D.close();setTimeout(()=>inspect(t),0)}
        if(t.ref&&openTimeline)add("button",T("タイムラインで試聴","Audition timeline"),top).onclick=()=>{
            player.pause();D.close();setTimeout(()=>openTimeline(t),0)
        }
        const star=add("button",t.favorite?"★":"☆",top)
        star.title=T("お気に入りを切り替え","Toggle favorite")
        star.onclick=async()=>{
            try{await put({...t,favorite:!t.favorite});await load()}catch(e){fail(e)}
        }
        const mode=add("select","",top,"fill")
        for(const [v,ja,en] of [["all","全設定を復元","Restore all"],["variant","別テイク（Seed変更）","New seed"],["arrange","今の曲調でアレンジ","Arrange in current style"],["score","Plan + ABC のみ","Plan + ABC"],["plan","Plan のみ","Plan only"],["abc","ABC のみ","ABC only"],["lyrics","歌詞のみ","Lyrics only"],["caption","Caption のみ","Caption only"],["seed","Seed のみ","Seed only"]]){
            if(v==="abc"&&!t.abc||v==="lyrics"&&!t.lyrics?.trim())continue
            mode.add(new Option(T(ja,en),v))
        }
        if(t.formReport?.originalABC)mode.add(new Option(T("補正前のABCを復元","Restore original ABC"),"originalABC"))
        for(const line of barChanges(t.formReport,T))add("small",line,box)
        function restore(kind,keep){
            const now=current(),full=["all","variant","retake","replay"].includes(kind)
            const c=structuredClone(full?t.config:now)
            c.history=now.history??true
            const arrange=kind==="arrange"
            if(arrange){
                Object.assign(c,{followCaption:true,holdBpm:true,holdMeter:true,duration:t.config.duration,
                    bpm:t.config.bpm,meter:t.config.meter,key:t.config.key})
                delete c.retake
            }
            const has=k=>full||kind===k||(arrange&&["plan","abc","lyrics"].includes(k))
            if(has("caption"))Object.assign(c,{caption:full?t.caption_before_trigger??t.caption:t.caption,locked:true,fromPreset:false})
            if(has("lyrics")){
                const muted=t.config.inst||t.config.delivery==="bed"
                c.lyrics=muted?t.config.lyrics:t.lyrics
                if(!muted)c.lyricsSource="local"
                if(arrange)c.inst=t.config.inst||t.config.delivery==="bed"
                if(kind==="lyrics"&&c.lyrics)c.inst=false
            }
            if(has("seed")){c.seed=["variant","retake"].includes(kind)?randomSeed():t.config.seed;c.random="fixed"}
            if(has("plan")||kind==="score"){c.plan=t.plan;c.planFixed=!!t.plan.trim()}
            if(has("abc")||kind==="score"){c.abc=t.abc;c.abcFixed=c.params.abc=!!t.abc.trim()}
            if(kind==="originalABC"){
                c.abc=t.formReport.originalABC
                c.abcFixed=c.params.abc=true
                delete c.retake
                delete c.replay
                delete c.barPreview
            }
            if(c.structure&&(kind==="originalABC"||has("abc")||kind==="score"))c.structure.trimFixed=false
            if(keep)c.retake=keep
            if(kind==="replay"){
                delete c.retake
                c.followCaption=false
                c.params.steps=15
                c.replay={codes:t.codes,stamp:t.stamp}
            }
            if((arrange||kind==="lyrics")&&c.delivery==="bed"&&c.lyrics&&!c.inst){
                note.textContent=T("歌詞を使うにはBGM専用以外のスタイルを選択してください","Select a style that supports lyrics.")
                return
            }
            const wires=external().filter(k=>has(k)&&k==="caption")
            if(wires.length&&!confirm(kind==="replay"?T("外部Captionが元の曲と異なると再合成を停止します。設定を復元しますか？","A different wired Caption will stop replay. Restore settings?"):wires.join(", ")+T(" は外部接続が優先されます。内部値を復元しますか？"," uses wired inputs. Restore internal values?")))return
            apply(c);D.close()
        }
        if(external().includes("lyrics"))add("small",T("歌詞の復元時は「このノード」に切り替えます。外部の原文は残ります。","Restoring lyrics selects This node. The external source is unchanged."),box)
        const hint=add("small","",box)
        mode.onchange=()=>{hint.textContent=mode.value==="arrange"?T("現在のCaptionに、選んだ歌詞・楽譜・テンポ・長さを合わせます。","Use current Caption with the selected words, score, tempo and length."):""}
        add("button",T("反映","Apply"),top,"accent").onclick=()=>restore(mode.value)
        add("button",T("削除","Delete"),top).onclick=async()=>{
            if(!confirm(T("この履歴だけ削除しますか？ 音声ファイルは残ります。","Remove this entry? Audio files are kept.")))return
            try{await transaction("readwrite",s=>s.delete(t.id));await load()}catch(e){fail(e)}
        }
        if(retake&&t.codes?.length>1)retake({add,box,t,player,restore,T})
        for(const [k,v] of [["Caption",t.caption],["Lyrics",t.lyrics],["Plan",t.plan],["ABC",t.abc],[T("補正前のABC","Original ABC"),t.formReport?.originalABC]])if(v){
            const details=add("details","",box)
            add("summary",k,details)
            add("div",v,details).style.whiteSpace="pre-wrap"
        }
    }
    function switchTab(on){
        box.querySelector("audio")?.pause()
        panel.pause()
        normal.hidden=on
        compare.hidden=!on
        multi.classList.toggle("accent",on)
        library.classList.toggle("accent",!on)
        if(on)panel.update(records)
    }
    const panel=takePanel({dial,T,D,root:compare,add,current,randomSeed,presets,captionState,
        async save(t,source,pid){
            await put(t)
            if(t.finish)savedTake(app.graph?.getNodeById(source),pid,t)
            last.set(dial,t)
            window.dispatchEvent(new CustomEvent("flash-dial-result",{detail:dial}))
            window.dispatchEvent(new Event("flash-dial-takes"))
        },
        star:put,
        select(t,replay){
            starred=false;fav.textContent="☆";query.value="";selected=t.id
            if(!records.some(r=>r.id===t.id))records.unshift(t)
            filter();switchTab(false)
            if(replay)box.querySelector("[data-replay]")?.click()
        }})
    multi.onclick=()=>switchTab(true)
    library.onclick=()=>switchTab(false)
    library.classList.add("accent")
    list.onchange=show
    query.oninput=filter
    fav.onclick=()=>{starred=!starred;fav.textContent=starred?"★":"☆";filter()}
    window.addEventListener("flash-dial-takes",reload)
    D.addEventListener("close",()=>{window.removeEventListener("flash-dial-takes",reload);box.querySelector("audio")?.pause()},{once:true})
    reload()
}
