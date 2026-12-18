import {block,distribute,profile,goal} from "./structure.js"
import {banks} from "./performance.js"
import {describeVoice} from "./vocal.js"

// Borrow one arrangement detail from a related family, not a second full caption.
const colors={
 rock:["a ringing guitar countermelody","a loose live drum fill"],
 jrock:["octave guitar answers","a melodic moving bass line"],
 heavy:["a syncopated half-time breakdown","palm-muted low guitar accents"],
 acoustic:["a fingerpicked acoustic pattern","a brushed snare pulse"],
 jazz:["a short syncopated piano answer","extended jazz chords"],
 soul:["a warm electric piano response","a syncopated soul bass line"],
 net:["a stop-start synth hook","brief chiptune flourishes"],
 pop:["a bright repeating keyboard motif","a handclap backbeat"],
 japan:["a sweeping string response","a short brass answer"],
 hiphop:["a swung drum break","a chopped piano loop"],
 electronic:["a glassy plucked synth motif","a softly pulsing sub bass"],
 dance:["a pumping synth swell","a filtered dance beat"],
 reggae:["a dub delay tail","offbeat organ stabs"],
 latin:["a syncopated shaker groove","a nylon-string syncopation"],
 ambient:["a slowly shifting pad","a distant tape echo"],
 score:["an orchestral swell","a low string ostinato"],
 blues:["a sliding blues turnaround","a bent guitar double stop"],
 guitar:["a clean octave guitar response","a brief tremolo guitar phrase"],
 film:["a suspenseful string swell","a muted film noir trumpet"],
 game:["a short looping flute theme","a retro game arpeggio"],
 world:["a modal fiddle answer","an acoustic lute pattern"],
 asia:["a plucked sitar response","a rolling tabla fill"],
 africa:["an interlocking balafon reply","a short kora ostinato"],
 children:["a toy bell answer","a playful pizzicato pattern"]}
const families=[
 ["jrock","rock","heavy","pop","net"],["japan","pop","net","jrock","soul"],
 ["hiphop","jazz","soul","reggae","latin"],["acoustic","jazz","japan","children","pop"],
 ["electronic","dance","net","hiphop","pop"],["ambient","score","acoustic","electronic"],
 ["guitar","blues","rock","jrock","jazz","soul"],
 ["film","score","game","ambient","japan"],["game","electronic","net","dance"],
 ["world","acoustic","latin","asia","africa"],["asia","japan","pop","net"]]
const band=["jrock","rock","heavy","acoustic","blues","guitar"]
const near=k=>[...new Set(families.filter(a=>a.includes(k)).flat())]
export function drawSong(state,c,presets,scope,seed){
 let rng=Number(seed)>>>0
 const roll=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
 const pick=a=>a[Math.floor(roll()*a.length)]
 const s=structuredClone(state)
 const catalog=presets.filter(p=>Object.hasOwn(colors,p.category.id)&&!p.exact&&!p.delivery?.match(/speech|bed/))
 const current=catalog.find(p=>p.id===c.style)
 const anchor=current?.category.id||"pop"
 const singing=!s.muted&&s.parts.some(p=>p.text.replace(/\[[^\]]*\]/g,"").trim())
 const pool=catalog.filter(p=>!singing||(!p.instrumentalPreferred&&!["ambient","score","film","game"].includes(p.category.id)))
 const categories=scope==="wide"?Object.keys(colors):scope==="near"?near(anchor):[anchor]
 const available=new Set(pool.map(p=>p.category.id))
 let allowed=categories.filter(k=>available.has(k))
 // A whole category can be instrumental. Expand the scope without reintroducing excluded styles.
 if(!allowed.length)allowed=near(anchor).filter(k=>available.has(k))
 const cat=pick(allowed.length?allowed:[...available])
 const chosen=(scope==="stay"||c.locked)&&current?current:pick(pool.filter(p=>p.category.id===cat))
 if(!chosen)throw Error("No music presets")
 const k=chosen.category.id
 // Wide may borrow one contrasting colour; never stack two whole arrangements.
 const related=near(k)
 const contrast=scope==="wide"&&roll()<.4
 const accent=pick((contrast?Object.keys(colors).filter(x=>!related.includes(x)):related)
   .filter(x=>x!==k&&x!=="children"))
 const color=pick(colors[accent])
 const flavor=pick(["Introduce","Add touches of","Build a contrast with"])+" "+color+" "+pick(["between phrases.","in the second half.","around the main hook."])
 const patch={seed:String(seed),random:"fixed"}
 if(!c.locked){
  Object.assign(patch,{style:chosen.id,base:chosen.caption+" "+flavor,genreVocal:chosen.vocal||"",
    vocal:describeVoice(c.singer,chosen.vocal||"",chosen.id),delivery:"song",fromPreset:false})
 }
 const timingLocked=c.planFixed||c.abcFixed
 if(!timingLocked&&!c.holdBpm&&chosen.bpm>0){
  const [lo,hi]=chosen.suggested_range?.length===2?chosen.suggested_range:[chosen.bpm,chosen.bpm]
  s.bpm=Math.round((Number(lo)+Number(hi)+2*Number(chosen.bpm))/4+(roll()-.5)*(hi-lo)*.75)
  s.bpm=Math.max(lo,Math.min(hi,s.bpm))
 }
 if(!timingLocked&&!c.holdMeter&&["3/4","4/4"].includes(chosen.meter))s.meter=chosen.meter
 s.profile=profile({...c,...patch})
 // Only replace a break that this generator inserted; never discard user lyrics.
 const old=s.parts.findIndex(p=>p.drawBreak===p.kind&&!p.lock&&!p.text.trim()&&!p.held&&!p.playing)
 if(!timingLocked&&old>=0&&s.parts.length>1)s.parts.splice(old,1)
 const options=band.includes(k)?["Guitar Solo","Instrumental","Break"]:k==="jazz"?["Piano Solo","Sax Solo"]:
    ["ambient","score","film","game","world","africa"].includes(k)?["Break","Instrumental"]:["Break","Instrumental","Drop"]
 let inserted=-1
 if(!timingLocked&&s.parts.length>1&&goal(s)>=s.parts.length*3&&!s.parts.some(p=>/Solo|Break|Instrumental|Drop/.test(p.kind))){
  const idx=s.parts.findLastIndex(p=>p.text.trim())
  const kind=pick(options)
  inserted=idx>0?idx:s.parts.length-1
  s.parts.splice(inserted,0,{...block(kind),drawBreak:kind})
 }
 s.sel=Math.min(s.sel,s.parts.length-1)
 if(!timingLocked){
  s.fit=true;distribute(s)
  // Leave room for the last sung line in short previews. Only limit a newly drawn break.
  if(singing&&inserted>=0&&s.limit<=45&&s.parts.some(p=>!p.lock&&p.text.trim())){
   const cap=Math.max(2,Math.floor(goal(s)/5))
   if(s.parts[inserted].bars>cap){
    s.parts[inserted].bars=cap
    distribute(s,true,inserted)
   }
  }
  if(s.parts.reduce((n,p)=>n+p.bars,0)>goal(s)){
   s.parts=s.parts.filter(p=>p.drawBreak!==p.kind||p.lock||p.text.trim()||p.held||p.playing)
   s.bpm=state.bpm;s.meter=state.meter;distribute(s)
   s.sel=Math.min(s.sel,s.parts.length-1)
  }
 }
 s.draw={scope,seed,patch,accent,flavor,category:k,label:chosen.label}
 s.barMode="timeline";s.trimFixed=false;s.link="both";s.policy="balanced";s.playTags=state.playTags??true
 for(const p of s.parts){
  const high=/^(Chorus|Final Chorus|Hook|Drop)$/.test(p.kind)
  const vocal=pick(high?["Pop Lead","Power Chorus","Soul"]:["Quiet Verse","Soft Air","Pop Lead"])
  const guitar=pick(/classical_guitar|flamenco_guitar/.test(chosen.id)?["Classical Nylon"]:
    chosen.id==="guitar.fingerstyle_guitar"?["Fingerstyle"]:
    chosen.id==="guitar.ambient_guitar"?["Ambient Guitar"]:
    k==="blues"||chosen.id==="guitar.blues_guitar_instrumental"?["Blues Lead"]:
    p.kind==="Guitar Solo"?["Blues Lead","Melancholic Fuzz Solo","J-Rock Lead"]:
    k==="acoustic"?["Fingerstyle","Acoustic Folk"]:k==="heavy"?["Modern Metal","Nu Metal"]:
    high?["Classic Rock","Alternative Fuzz","J-Rock Lead"]:["Crystal Clean","British Rock","Math Rock"])
  p.drawPlaying={}
  if(singing&&p.text.trim()&&c.delivery!=="speech"&&!c.singer?.role&&k!=="children"&&p.kind!=="Spoken")p.drawPlaying.vocal=banks.vocal[vocal]
  if(band.includes(k)||p.kind==="Guitar Solo"){
   const tone=banks.guitar[guitar]
   p.drawPlaying.guitar=p.kind==="Guitar Solo"?{...tone,role:"Guitar Solo"}:tone
  }
 }
 return s
}
