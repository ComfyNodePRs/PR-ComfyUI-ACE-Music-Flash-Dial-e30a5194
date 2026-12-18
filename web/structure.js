import {units} from "./duration.js"

// Relative phrase lengths. Existing section tags take precedence over templates.
export const sections={
    Intro:["前奏","#c5a6ff",4],Verse:["Aメロ","#83c5ff",8],"Pre-Chorus":["Bメロ","#f0c267",4],
    Chorus:["サビ","#ff919c",8],"Guitar Solo":["ギターソロ","#62ebc2",12],
    "Final Chorus":["大サビ","#ff89bb",12],Outro:["終奏","#bac6d9",4],
    "Post-Chorus":["サビ直後のフック","#ffae96",4],Breakdown:["音数を減らす展開","#b79ce9",8],
    Drop:["ドロップ","#e79dff",8],Bridge:["ブリッジ","#ffb674",4],Instrumental:["間奏","#84dedb",4],
    "Build-Up":["ビルド","#f5c559",4],Rap:["ラップ","#b5c5ff",12],Hook:["フック","#ffad98",4],
    Refrain:["リフレイン","#ffaaaf",8],Break:["ブレイク","#94dedb",4],Spoken:["語り","#cad8fa",8],
    "Piano Solo":["ピアノソロ","#8bdcc3",8],"Sax Solo":["サックスソロ","#74d8b8",8],Solo:["ソロ","#75dac5",8]
}
const profiles={
    pop:["ポップス","Pop","Bridge","Verse","Chorus"],
    rock:["ギターロック","Guitar rock","Guitar Solo","Verse","Chorus"],
    ballad:["バラード","Ballad","Instrumental","Verse","Chorus"],
    dance:["ダンス","Dance","Drop","Verse","Chorus"],
    rap:["ラップ","Rap","Break","Rap","Hook"],
    jazz:["ジャズ","Jazz","Piano Solo","Verse","Refrain"],
    folk:["有節形式","Strophic","Instrumental","Verse","Verse"],
    sound:["インスト","Instrumental","Instrumental","Instrumental","Bridge"],
    talk:["トーク","Spoken","Break","Spoken","Spoken"],
    anime:["アニメ主題歌","Anime theme","Bridge","Verse","Chorus"]
}
export const profilesFor=T=>Object.entries(profiles).map(([id,[ja,en]])=>[id,T(ja,en)])
export function profile(c){
    const k=c.style??""
    if(c.delivery==="speech")return "talk"
    if(/ballad/.test(k))return "ballad"
    if(/anime_opening|anime_ending/.test(k))return "anime"
    if(/hiphop\.|rap_metal|mixture|rap_/.test(k))return "rap"
    if(/^guitar\.(fingerstyle|classical|flamenco)|^(world|africa)\.|^asia\.(indian_classical|gagaku|honkyoku|sanshin|gamelan|kulintang|guqin|gayageum|morin_khuur)/.test(k))return "folk"
    if(/^(rock|jrock|heavy|guitar|blues)\.|shamisen_rock/.test(k))return "rock"
    if(/^(electronic|dance)\.|dance_pop|future_bass/.test(k))return "dance"
    if(/^(children|acoustic)\.|enka|minyo|kayokyoku/.test(k))return "folk"
    if(/^jazz\./.test(k))return "jazz"
    if(c.inst||c.delivery==="bed"||/^(ambient|score|film|game)\./.test(k))return "sound"
    return "pop"
}
const aliases={"前奏":"Intro","終奏":"Outro","後奏":"Outro","Aメロ":"Verse","Bメロ":"Pre-Chorus","間奏":"Instrumental","大サビ":"Final Chorus","サビ":"Chorus","ギターソロ":"Guitar Solo",Interlude:"Instrumental","Dub Break":"Break","Rap Verse":"Rap","Pre Chorus":"Pre-Chorus","Build Up":"Build-Up"}
const names=[...Object.keys(sections),...Object.keys(aliases)].sort((a,b)=>b.length-a.length)
export const block=(kind,text="",bars=sections[kind][2])=>({kind,text,bars,lock:false,tag:""})
const cues=new Set(["Intro","Outro","Guitar Solo","Piano Solo","Sax Solo","Solo","Instrumental","Break","Breakdown","Drop"])
export function readTags(raw){
    const result=[]
    let current,head=[]
    for(const line of raw.split(/\r?\n/)){
        const tag=line.match(/^\s*\[([^\]]+)\]\s*$/)?.[1]
        const name=tag&&names.find(n=>tag.trim().toLowerCase().startsWith(n.toLowerCase())&& !/[a-z]/i.test(tag.trim()[n.length]||""))
        if(name){
            if(!current&&head.some(x=>x.trim()))result.push(block("Verse",head.join("\n")))
            current=block(aliases[name]??name)
            current.tag=tag
            const size=Number(tag.match(/(\d+)\s*(?:bars?\b|小節)/i)?.[1])
            if(size&&size<=10000){current.bars=size;current.lock=true}
            result.push(current)
            current.lines=[]
        }else (current?.lines??head).push(line)
    }
    for(const p of result)if(p.lines){
        p.text=p.lines.join("\n").replace(/^\n+|\n+$/g,"")
        delete p.lines
    }
    return result
}
export function exportText(parts){
    let verse=0
    return parts.map(p=>{
        let tag=p.tag||p.kind
        if(p.kind==="Verse"){
            verse++
            if(!p.tag||/^verse\s*\d+$/i.test(p.tag))tag="Verse "+verse
        }
        // Keep vocal tags compatible with the existing singer/duet parser.
        if(/\d+\s*(?:bars?\b|小節)/i.test(tag))tag=tag.replace(/\d+(?=\s*(?:bars?\b|小節))/i,String(p.bars))
        else if(cues.has(p.kind)&&!p.text.trim())tag+=" - "+p.bars+" bars"
        return "["+tag+"]"+(p.text?"\n"+p.text:"")
    }).join("\n\n")
}
export const unit=s=>parseInt(s.meter)*60/s.bpm
export const sum=parts=>parts.reduce((a,b)=>a+b.bars,0)
export const goal=s=>Math.max(1,Math.round(s.limit/unit(s)))
export function phraseBars(text,meter){
    return text.split(/\r?\n/).reduce((n,line)=>{
        const syllables=units(line.replace(/\[[^\]]*\]/g,""))
        return n+(syllables?Math.max(2,Math.ceil(syllables/(parseInt(meter)*2))):0)
    },0)
}
function compose(raw,s){
    const [, ,middle,verse,hook]=profiles[s.profile]
    if(!raw.trim()){
        const kinds=s.profile==="sound"?["Intro","Instrumental","Bridge","Outro"]:
            s.muted?["Intro","Instrumental",middle,"Outro"]:
            s.profile==="talk"?["Intro","Spoken","Break","Spoken","Outro"]:
            s.profile==="dance"?["Intro","Verse","Build-Up","Drop","Verse","Build-Up","Drop","Outro"]:
            s.profile==="folk"?["Intro","Verse","Instrumental","Verse","Outro"]:
            s.profile==="anime"?["Intro","Verse","Pre-Chorus","Chorus","Outro"]:
            ["Intro",verse,hook,verse,middle,hook==="Chorus"?"Final Chorus":hook,"Outro"]
        return kinds.map(k=>block(k))
    }
    const chunks=raw.trim().split(/\r?\n(?:[ \t]*\r?\n)+/).filter(v=>v.trim())
    if(chunks.length===1&&!raw.includes("[")){
        const lines=raw.trim().split(/\r?\n/)
        if(lines.length>=4){
            chunks.length=0
            const n=Math.ceil(lines.length/4),count=Math.max(2,n)
            for(let i=0;i<count;i++)chunks.push(lines.slice(Math.round(i*lines.length/count),Math.round((i+1)*lines.length/count)).join("\n"))
        }
    }
    const short=s.limit<=60, out=[]
    if(s.profile!=="anime"||!short)out.push(block("Intro"))
    chunks.forEach((text,i)=>{
        let kind=i%2?hook:verse
        if(chunks.length===3&&["pop","anime","rock","ballad"].includes(s.profile))kind=["Verse","Pre-Chorus","Chorus"][i]
        if(i===chunks.length-1&&i>=3&&kind==="Chorus")kind="Final Chorus"
        if(i&&s.profile==="folk"&&!short)out.push(block("Instrumental"))
        if(i===chunks.length-1&&i>=3&&!short&&s.profile!=="folk"&&s.profile!=="dance")out.push(block(middle))
        out.push(block(kind,text))
        if(s.profile==="dance"&&kind==="Chorus")out.push(block("Build-Up"),block("Drop"))
    })
    if(!short&&chunks.length<4&&["rock","jazz"].includes(s.profile))out.push(block(middle))
    out.push(block("Outro"))
    return out
}
function weight(p,s){
    let base=sections[p.kind][2]
    if(s.profile==="dance"&&p.kind==="Drop")base=16
    if(s.profile==="rock"&&p.kind==="Guitar Solo")base=16
    if(s.profile==="ballad"&&["Intro","Outro"].includes(p.kind))base=8
    if(s.profile==="anime"&&p.kind==="Intro")base=2
    const need=phraseBars(p.text,s.meter)
    return p.text.trim()?Math.max(2,need+base/2):base
}
// Distribute integer bars. Keep full phrases where possible and never shrink a lock.
export function distribute(s,auto=true,except=-1){
    const free=s.parts.filter((p,i)=>!p.lock&&i!==except)
    const budget=goal(s)-sum(s.parts)+sum(free)
    if(!free.length||!Number.isFinite(budget)||s.bpm>999)return
    if(budget<free.length){for(const p of free)p.bars=1;return}
    const weights=free.map(p=>auto?weight(p,s):p.bars)
    const total=weights.reduce((a,b)=>a+b,0)
    const targets=weights.map(w=>budget*w/total)
    const step=auto&&budget>=free.length*2?2:1
    if(auto)free.forEach((p,i)=>p.bars=Math.max(step,Math.floor(targets[i]/step)*step))
    let diff=budget-sum(free)
    for(const chunk of auto?[step,1]:[4,2,1]){
        while(Math.abs(diff)>=chunk){
            const dir=Math.sign(diff)
            let best=-Infinity,winner
            free.forEach((p,i)=>{
                if(dir<0&&p.bars-chunk<Math.min(chunk,step))return
                const score=dir*(targets[i]-p.bars)
                if(score>best){best=score;winner=p}
            })
            if(!winner)break
            winner.bars+=dir*chunk
            diff-=dir*chunk
        }
    }
}
export function resize(s,n){
    const p=s.parts[s.sel]
    if(p.lock)return
    const free=s.parts.filter(b=>b!==p&&!b.lock)
    const max=s.fit?free.length?goal(s)-sum(s.parts.filter(b=>b.lock))-free.length:p.bars:10000
    p.bars=Math.max(1,Math.min(max,Math.round(n)||1))
    if(s.fit)distribute(s,false,s.sel)
}
export function propose(c,raw,style={}){
    const instrumental=!!c.inst||c.delivery==="bed"||!raw.trim()
    const s={muted:!!c.inst||c.delivery==="bed",bpm:c.bpm||style.bpm||120,meter:c.meter==="3/4"?"3/4":"4/4",limit:c.duration,
        profile:profile(c),instrumental,fit:true,sel:0,parts:readTags(raw)}
    const prior=c.structure
    if(prior?.style===c.style&&prior.output===raw&&prior.instrumental===instrumental&&
        Array.isArray(prior.parts)&&prior.parts.length&&prior.parts.every(p=>Object.hasOwn(sections,p.kind)&&typeof p.text==="string"&&typeof p.tag==="string"&&Number.isSafeInteger(p.bars)&&p.bars>0&&p.bars<=10000)){
        s.parts=structuredClone(prior.parts)
        s.playing=structuredClone(prior.playing);s.playTags=!!prior.playTags
        s.fit=prior.fit
        if(Object.hasOwn(profiles,prior.profile))s.profile=prior.profile
        if(prior.limit===s.limit&&prior.bpm===s.bpm&&prior.meter===s.meter)s.saved=true
    }
    if(!s.parts.length)s.parts=compose(raw,s)
    if(!s.saved)distribute(s)
    s.sel=Math.max(0,s.parts.findIndex(p=>p.kind==="Chorus"))
    return s
}
export function resetProfile(s,profileId){
    const old=profiles[s.profile][2],next=profiles[profileId][2]
    s.profile=profileId
    for(const p of s.parts){
        if(!p.lock&&!p.text.trim()&&p.kind===old&&(!p.tag||p.tag===old)){
            p.kind=next;p.tag=""
        }
    }
    distribute(s)
}

// Offer a reversible alternative. Never shorten a locked block or a sung phrase.
export function vocalFit(s){
    const parts=s.parts.map(p=>({...p}))
    let need=0
    for(const p of parts){
        if(p.lock||!p.text.trim())continue
        const extra=Math.max(0,phraseBars(p.text,s.meter)-p.bars)
        need+=extra
        p.bars+=extra
    }
    const spare=parts.filter(p=>!p.lock&&!p.text.trim())
    // Start with the intro, then use instrumental space before extending the cap.
    spare.sort((a,b)=>Number(b.kind==="Intro")-Number(a.kind==="Intro")||b.bars-a.bars)
    for(const p of spare){
        const n=Math.min(need,Math.max(0,p.bars-2))
        p.bars-=n
        need-=n
    }
    const limit=need?Math.ceil(sum(parts)*unit(s)*25)/25:s.limit
    return {parts,limit,extra:need,changed:parts.some((p,i)=>p.bars!==s.parts[i].bars)}
}
