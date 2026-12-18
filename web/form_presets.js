import {validPlaying} from "./performance.js"
import {block,sections,distribute,goal,sum,unit} from "./structure.js"

// Relative lengths for a new arrangement. Captions, singer settings and style stay with the track.
export const forms=[
    ["jpop","王道J-POP","J-Pop","Intro4 Verse8 Pre-Chorus4 Chorus8 Verse8 Pre-Chorus4 Chorus8 Bridge4 Final-Chorus8 Outro4"],
    ["anime","アニメOP・90秒","Anime opening · 90 s","Intro2 Verse8 Pre-Chorus4 Chorus12 Bridge4 Final-Chorus12 Outro2",90],
    ["hook","サビ始まり","Chorus first","Chorus8 Verse8 Pre-Chorus4 Chorus8 Bridge4 Final-Chorus8 Outro4"],
    ["guitar","ギターヒーロー","Guitar hero","Intro4 Verse8 Chorus8 Verse8 Guitar-Solo16 Final-Chorus8 Outro4"],
    ["alt","オルタナティブ","Alternative","Intro4 Verse8 Chorus8 Verse8 Break4 Guitar-Solo8 Final-Chorus8 Outro4"],
    ["bass","Future Bass","Future Bass","Intro4 Verse8 Build-Up4 Drop8 Verse8 Build-Up4 Drop8 Outro4"],
    ["kayo","昭和歌謡","Showa kayō","Intro8 Verse8 Chorus8 Instrumental8 Verse8 Final-Chorus8 Outro4"],
    ["city","シティポップ","City Pop","Intro4 Verse8 Pre-Chorus4 Chorus8 Sax-Solo8 Verse8 Final-Chorus8 Outro8"],
    ["ballad","バラード","Ballad","Intro4 Verse8 Pre-Chorus4 Chorus8 Piano-Solo4 Verse8 Bridge4 Final-Chorus12 Outro4"],
    ["rap","ラップ・フック","Rap and hook","Intro4 Rap16 Hook8 Rap16 Hook8 Outro4"],
    ["kids","童謡・繰り返し","Children’s song","Intro2 Verse4 Chorus4 Verse4 Chorus4 Outro2"],
    ["ambient","アンビエント","Ambient","Intro8 Instrumental16 Breakdown8 Instrumental16 Outro8"],
    ["talk","ポッドキャスト","Podcast","Intro2 Spoken16 Break2 Spoken16 Outro2"]
].map(([id,ja,en,pattern,seconds])=>({id,ja,en,seconds,parts:pattern.split(" ").map(value=>{
    const [,name,n]=value.match(/^(.+?)(\d+)$/)
    return {kind:name.replace("-Solo"," Solo").replace("Final-Chorus","Final Chorus"),bars:+n,lock:false}
})}))

forms.push({
    id:"rap-growl",ja:"ラップメタル A・サビ直前の1行",en:"Rap Metal A · Growl before Chorus",playTags:true,
    parts:[
        {kind:"Rap",bars:8,lock:false,playing:{vocal:{register:"Chest Voice"},guitar:{tone:"Distortion",techniques:["Palm Muting"]}}},
        {kind:"Pre-Chorus",bars:1,lock:true,playing:{vocal:{extreme:"Death Growl"}}},
        {kind:"Chorus",bars:8,lock:false,playing:{vocal:{register:"Belting",style:"Powerful Vocals",extreme:"none"},guitar:{tone:"Distortion",techniques:["Power Chords"]}}}
    ]
})

forms.push({
    id:"rap-growl-hook",ja:"ラップメタル C・サビ頭の一語だけ",en:"Rap Metal C · Growl on First Word",playTags:true,
    parts:[
        {kind:"Rap",bars:12,lock:false,playing:{vocal:{style:"custom:Rhythmic rap"}}},
        {kind:"Pre-Chorus",bars:1,lock:true,playing:{vocal:{extreme:"custom:Short guttural death growl"}}},
        {kind:"Chorus",bars:8,lock:false,playing:{vocal:{style:"custom:Clean melodic belting"}}}
    ]
})

// Keep the separator so switching back to A can rejoin Japanese or spaced lyrics.
function splitHook(parts,lines,cut){
    parts[0].text=lines.slice(0,cut).join("\n")
    const hook=lines.slice(cut).join("\n")
    parts[2].text=hook
    const word=typeof Intl.Segmenter==="function"?
        Array.from(new Intl.Segmenter("ja",{granularity:"word"}).segment(lines[cut]||"")).find(x=>x.isWordLike):
        /^\s*\S+/.exec(lines[cut]||"")
    if(!word)return
    const end=word.index+(word.segment||word[0]).length
    const rest=hook.slice(end),separator=rest.match(/^\s*/u)[0]
    if(!rest.trim())return
    parts[1].text=hook.slice(0,end)
    parts[1].growlJoin=separator
    parts[2].text=rest.slice(separator.length)
}

// A single pickup line keeps the harsh delivery out of the melodic hook.
function splitGrowl(parts,words,firstWord){
    const lines=words.flatMap(p=>p.text.split("\n"))
    const hook=words.findIndex(p=>["Chorus","Final Chorus","Hook","Refrain"].includes(p.kind))
    const cut=hook===0&&firstWord?0:hook>0?words.slice(0,hook).flatMap(p=>p.text.split("\n")).length:Math.max(1,Math.round(lines.length*2/3))
    if(firstWord)return splitHook(parts,lines,cut)
    let pickup=cut-1
    while(pickup>0&&!lines[pickup].trim())pickup--
    if(pickup>0&&cut<lines.length){
        parts[0].text=lines.slice(0,pickup).join("\n")
        parts[1].text=lines.slice(pickup,cut).join("\n")
    }else parts[0].text=lines.slice(0,cut).join("\n")
    parts[2].text=lines.slice(cut).join("\n")
}

export function snapshot(s,name,lyrics){
    return structuredClone({name,lyrics,playing:s.playing,playTags:!!s.playTags,parts:s.parts.map(({kind,bars,lock,text,held,tag,growlJoin,playing,drawPlaying})=>
        lyrics?{kind,bars,playing,drawPlaying,lock:!!lock,text,growlJoin,held:held||"",tag:tag||""}:{kind,bars,playing,drawPlaying,lock:!!lock,lyricSlot:!!text.trim()})})
}
export function validate(data){
    if(data?.version!==1||!Array.isArray(data.forms))throw Error("format")
    const names=new Set()
    for(const f of data.forms){
        if(typeof f?.name!=="string"||!f.name.trim()||names.has(f.name)||typeof f.lyrics!=="boolean"||
            !validPlaying(f.playing)||("playTags" in f&&typeof f.playTags!=="boolean")||!Array.isArray(f.parts)||!f.parts.length||f.parts.some(p=>
                (p?.growlJoin!==undefined&&(typeof p.growlJoin!=="string"||!/^\s*$/u.test(p.growlJoin)))||!validPlaying(p?.playing)||!validPlaying(p?.drawPlaying)||!Object.hasOwn(sections,p?.kind)||!Number.isInteger(p.bars)||p.bars<1||p.bars>10000||
                typeof p.lock!=="boolean"||("lyricSlot" in p&&typeof p.lyricSlot!=="boolean")||f.lyrics&&["text","held","tag"].some(k=>typeof p[k]!=="string")))throw Error("format")
        names.add(f.name)
    }
    return data.forms
}
const sung=new Set(["Verse","Pre-Chorus","Chorus","Final Chorus","Post-Chorus","Bridge","Hook","Refrain","Spoken","Rap"])
// Preserve order and line boundaries. Keep the exact layout when it is already a match.
export function applyForm(s,form,fit,useLyrics){
    const parts=form.parts.map(p=>({...block(p.kind,"",p.bars),lock:p.lock,playing:structuredClone(p.playing),drawPlaying:structuredClone(p.drawPlaying)}))
    const hook=form.id==="rap-growl-hook",growl=hook||form.id==="rap-growl"
    const same=s.parts.length===parts.length&&parts.every((p,i)=>p.kind===s.parts[i].kind)
    const pickup=s.parts[1]
    const wasHook=same&&typeof pickup?.growlJoin==="string"&&/^\s*$/u.test(pickup.growlJoin)
    if(useLyrics&&form.lyrics){
        parts.forEach((p,i)=>{const a=form.parts[i];p.text=a.text;p.tag=a.tag;if(a.held)p.held=a.held;if(typeof a.growlJoin==="string")p.growlJoin=a.growlJoin})
    }else if(same&&(!growl||hook===wasHook)){
        parts.forEach((p,i)=>Object.assign(p,{text:s.parts[i].text,tag:s.parts[i].tag,held:s.parts[i].held}))
        if(wasHook)parts[1].growlJoin=pickup.growlJoin
    }else{
        const words=s.parts.filter(p=>p.text.trim())
        const marked=parts.filter((p,i)=>form.parts[i].lyricSlot||form.parts[i].text?.trim())
        const slots=marked.length?marked:parts.filter(p=>sung.has(p.kind))
        if(words.length&&!slots.length)throw Error("instrumental")
        if(s.parts.some(p=>p.held))throw Error("held")
        if(growl&&words.length){
            const source=wasHook?[s.parts[0],{...s.parts[2],text:pickup.text+pickup.growlJoin+s.parts[2].text}]:words
            splitGrowl(parts,source,hook)
        }else if(words.length===slots.length){
            slots.forEach((p,i)=>{p.text=words[i].text;if(p.kind===words[i].kind)p.tag=words[i].tag})
        }else if(words.length){
            const lines=words.flatMap(p=>p.text.split("\n"))
            const total=sum(slots)
            let offset=0,idx=0
            for(const [i,p] of slots.entries()){
                offset+=p.bars
                const end=lines.length>=slots.length?Math.min(lines.length-(slots.length-i-1),Math.max(idx+1,Math.round(lines.length*offset/total))):Math.min(i+1,lines.length)
                p.text=lines.slice(idx,end).join("\n")
                idx=end
            }
        }
    }
    const next={...s,parts,playing:structuredClone(form.playing),playTags:!!form.playTags,fit,sel:Math.max(0,parts.findIndex(p=>p.kind==="Chorus"))}
    if(fit){
        if(form.seconds)next.limit=form.seconds
        if(sum(parts)!==goal(next)){
            if(parts.reduce((n,p)=>n+(p.lock?p.bars:1),0)>goal(next))throw Error("short")
            distribute(next,false)
        }
        if(sum(parts)!==goal(next))throw Error("short")
    }else{
        next.limit=Math.round(sum(parts)*unit(next)*25)/25
        if(next.limit>600||next.limit<.08)throw Error("duration")
    }
    return next
}
