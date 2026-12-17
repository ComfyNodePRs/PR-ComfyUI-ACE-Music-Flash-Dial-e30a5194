/** Estimate a generation cap, not the duration of the rendered waveform.
 * One line is a phrase. Count approximate sung units, then round sections
 * to two-bar phrases. Allow instrumental space and 10% timing headroom.
 */
export function units(line){
    const text=line.normalize("NFKC").replace(/[ゃゅょぁぃぅぇぉャュョァィゥェォ]/gu,"")
    let n=0
    const rest=text.replace(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}ー]/gu,ch=>{
        n+=/\p{Script=Han}/u.test(ch)?1.5:1
        return ""
    })
    for(const word of rest.match(/[\p{L}\p{N}\p{M}]+/gu)??[]){
        const groups=word.normalize("NFD").replace(/\p{M}/gu,"").match(/[aeiouy]+/gi)
        n+=groups?.length??Math.ceil([...word].length/3)
    }
    return n
}

export function recommendDuration(c,lyrics,caption){
    if(c.inst||c.replay||c.retake||c.planFixed||c.abcFixed||
       (c.delivery&&c.delivery!=="song")||typeof lyrics!=="string")return null
    let bpm=Number(c.bpm),meter=c.meter
    if(c.params?.mode==="Guided"&&c.params.priority==="text"&&caption){
        const tempo=caption.match(/\b(?:bpm\s*[:=]?\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*bpm)\b/i)
        if(tempo)bpm=Number(tempo[1]??tempo[2])
        meter=caption.match(/\b\d{1,2}\s*\/\s*(?:2|4|8|16)\b/)?.[0]?.replace(/\s/g,"")??meter
    }
    if(!Number.isFinite(bpm)||bpm<=0||!["3/4","4/4"].includes(meter))return null
    const beats=parseInt(meter)
    let lines=0,section=0,sung=0,breaks=0,intro=false,outro=false
    function flush(){
        sung+=2*Math.ceil(section/2)
        section=0
    }
    for(const raw of lyrics.split(/\r?\n/)){
        if(!raw.trim()){flush();continue}
        const line=raw.replace(/\[([^\]]+)\]/g,(_,tag)=>{
            tag=tag.trim()
            if(/^(verse|chorus|pre[- ]?chorus|bridge|refrain|final chorus|hook|intro|outro|interlude|instrumental|solo|drop|break|(?:guitar|piano|sax) solo)\b/i.test(tag))flush()
            if(/^(intro|前奏)/i.test(tag))intro=true
            else if(/^(outro|後奏)/i.test(tag))outro=true
            else if(/^(interlude|instrumental|solo|drop|break|(?:guitar|piano|sax) solo)\b|^間奏/i.test(tag)){
                const explicit=tag.match(/(\d+)\s*(?:bars?|小節)/i)
                breaks+=explicit?Number(explicit[1]):4
            }
            return " "
        })
        const count=units(line)
        if(count){
            lines++
            section+=Math.max(2,Math.ceil(count/(beats*2)))
        }
    }
    flush()
    if(!lines)return null
    // Reserve two bars for each of the usual solo/answer/refrain handoffs.
    const duet=String(c.singer?.role)==="3"||(/\[[^\]]*\bmale\b/i.test(lyrics)&&/\[[^\]]*\bfemale\b/i.test(lyrics))
    const handoff=duet&&lines>=4?4:0
    const extra=breaks+(intro?4:2)+(outro?4:2)+handoff
    // Fixed phrase allowances, independent of the number of verses.
    const style=c.style||""
    const children=style.startsWith("children.")||["7","8","9"].includes(String(c.singer?.role))
    const acoustic=style.startsWith("acoustic.")||/\bacoustic\b|アコースティック/i.test(caption)
    const ballad=/(?:[._])ballad$/.test(style)||/\bballad\b|バラード/i.test(caption)
    // Preset IDs take precedence over descriptive words in a custom caption.
    const subtype=style==="japan.city_ballad"?"cityBallad":
        style==="net.internet_ballad"?"pianoBallad":
        style==="japan.j_pop_ballad"?"jpopBallad":
        style==="pop.power_ballad"?"powerBallad":"ballad"
    const reason=children?"standard":handoff&&meter==="3/4"&&acoustic?"waltz":
        ballad&&bpm<=90?subtype:"standard"
    const boost=reason==="waltz"?8:reason==="cityBallad"?4:
        reason==="standard"||reason==="pianoBallad"?0:2
    const option=bars=>{
        const seconds=Math.ceil((sung+extra+bars)*beats*60/bpm*1.1)
        return {bars,seconds:Math.min(600,seconds),over:seconds>600}
    }
    const choices={standard:option(0),recommended:option(boost),roomy:option(boost+4)}
    return {...choices.recommended,choices,reason,sung,extra,handoff,lines,meter,bpm}
}
