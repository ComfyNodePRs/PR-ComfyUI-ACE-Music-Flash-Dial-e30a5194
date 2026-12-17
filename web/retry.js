// Retry only the captured take. Never serialize current upstream inputs into it.
export const groupOf=t=>t.rhythmRetry?.group||t.id
export const modes=["performance","score","full"]
export function modeLabel(m,T){
    return ({performance:T("演奏のみ","Performance"),score:T("楽譜から","New score"),full:T("楽曲全体","Whole song")})[m]??T("元テイク","Original")
}
function locks(t){
    return t.rhythmRetry?.locks??{plan:!!t.config.planFixed,abc:!!t.config.abcFixed}
}
export function allowed(t,mode){
    const fixed=locks(t)
    if(mode==="full")return !fixed.plan&&!fixed.abc
    if(!t.plan?.trim())return false
    if(mode==="score")return !!t.config.params.abc&&!fixed.abc
    return mode==="performance"&&(!t.config.params.abc||!!t.abc?.trim())
}
export function meterCaption(t,meter){
    const original=t.caption_before_trigger??t.caption
    let text=original.replace(/\b[34]\s*\/\s*4\b/g,meter)
    const cues={
        "acoustic.acoustic_waltz":"Acoustic guitar and soft cello in steady four-four time. A strong bass note on beat one, lighter guitar strokes on beats two, three and four. The melody returns on strings.",
        "score.chamber_waltz":"Chamber music in steady four-four time. Pizzicato low strings on beats one and three, answering chords on two and four. Graceful violin and clarinet.",
        "rock.grunge":"Grunge in steady triple meter. A three-beat guitar riff repeats each bar, heavy downbeat then two short chords. Ragged overdrive and a melodic chorus."
    }
    const c=t.config,base=c.base
    const cue=cues[c.style]
    if(cue&&base&&text.startsWith(base)&&meter===(c.style==="rock.grunge"?"3/4":"4/4")){
        text=cue+text.slice(base.length)
    }else{
        if(meter==="4/4")text=text.replace(/\bwaltz\b/gi,"piece").replace(/\b(?:triple meter|three-four time)\b/gi,"four-four time")
        else text=text.replace(/\b(?:four-four time|common time)\b/gi,"triple meter")
        const hint=meter==="4/4"?"Steady four-four time, accents on one and three, responses on two and four.":"Steady triple meter, one strong downbeat followed by two lighter beats."
        if(!text.includes(hint))text=text.trim()+" "+hint
    }
    return text.includes(meter)?text:text+" "+meter+"."
}
export function makeRetry(t,mode,seed,adjustment){
    if(!allowed(t,mode)||!t.id)throw Error("Unavailable retry mode")
    const c=structuredClone(t.config)
    delete c.retake
    delete c.replay
    const linkPlan=t.rhythmRetry?.linkPlan??(t.caption_source==="auto"&&!!c.singer?.linkPlan&&!!t.lyrics?.trim())
    c.rhythmRetry={group:groupOf(t),parent:t.id,mode,locks:locks(t),linkPlan}
    Object.assign(c,{seed:String(seed),random:"fixed",history:true,locked:true,fromPreset:false,
        caption:t.caption_before_trigger??t.caption,lyrics:t.lyrics??"",lyricsSource:"local",
        followCaption:false,planFixed:mode!=="full",abcFixed:mode==="performance"&&!!c.params.abc})
    c.plan=c.planFixed?t.plan:""
    c.abc=c.abcFixed?t.abc:""
    if(adjustment){
        const {meter,caption}=adjustment
        if(mode!=="full"||c.params.mode!=="Guided"||!["3/4","4/4"].includes(meter)||!caption?.trim())
            throw Error("Meter correction requires an unlocked Guided plan and caption")
        if([...caption.matchAll(/\b\d+\s*\/\s*(?:2|4|8|16)\b/g)].some(m=>m[0].replace(/\s/g,"")!==meter))
            throw Error("Caption meter differs from "+meter)
        c.rhythmRetry.originalCaption=c.caption
        c.rhythmRetry.linkPlan=true
        c.caption=caption.trim()
        c.meter=meter
    }
    c.params.abcAuto=false
    return c
}
export function makePrompt(t,mode,seed,dialId,finishId,adjustment){
    const c=makeRetry(t,mode,seed,adjustment),f=t.finish
    const finish={profile:f.choice,mode:f.mode,strength:f.strength,enabled:f.enabled!==false}
    return {
        [dialId]:{class_type:"Ukr8AceMusicFlashDial",inputs:{config:JSON.stringify(c)}},
        [finishId]:{class_type:"Ukr8AceMusicFinish",inputs:{audio:[String(dialId),0],config:JSON.stringify(finish)}}
    }
}
export function summary(f,T){
    const t=f?.tempo,m=f?.meter
    const bpm=Number.isFinite(t?.bpm)?t.bpm.toFixed(1)+" BPM":"— BPM"
    return bpm+" · "+(m?.estimate??T("拍子保留","Meter unclear"))
}
export function advice(f,T){
    const r=f?.rhythm
    if(!r)return T("測定データなし","No analysis")
    const reason={
        ok:T("許容範囲内","Within tolerance"),minor:T("軽微なずれ","Minor drift"),
        review:T("要確認","Check tempo"),alternative:T("指定に近い別の周期あり","Alternative pulse near target"),
        unstable:T("テンポの判定保留","Unstable tempo"),retry:T("大幅なずれ","Large deviation"),
        unknown:T("比較できません","No comparison")
    }[r.level]
    const pct=Number.isFinite(r.percent)?" ("+(r.percent>0?"+":"")+r.percent.toFixed(1)+"%)":""
    return "BPM "+reason+pct+(f.meter?.mismatch?" · "+T("拍子不一致","Meter mismatch"):"")
}
// Only recommend a measurable take within tolerance. Unclear meters do not beat matches.
export function bestTake(group){
    const eligible=group.filter(t=>{
        const f=t.finish
        return f?.rhythm&&!f.meter?.mismatch&&(!f.meter?.target||f.meter.estimate)&&(f.tempo?.target?
            ["ok","minor"].includes(f.rhythm.level):f.meter?.target&&f.meter?.estimate)
    })
    const distance=t=>Math.abs(t.finish.rhythm.percent??0)
    eligible.sort((a,b)=>distance(a)-distance(b)||a.created-b.created)
    return eligible[0]?.id
}
