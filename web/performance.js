// Values are stable English prompt tokens. Japanese is display-only.
export const groups={
 vocal:{
 register:["発声・声区","Chest Voice|Head Voice|Falsetto|Mixed Voice|Belting","地声・胸声|頭声|裏声|ミックスボイス|力強く張る高音"],
 style:["声質","Breathy Voice|Whispery Voice|Husky Voice|Powerful Vocals|Soft Vocals","息混じり|ささやき声|かすれた声|力強い歌唱|優しい歌唱"],
 technique:["歌唱技法","Vibrato|Straight Tone|Vocal Runs|Melisma|Growl","ビブラート|揺らさず伸ばす|素早い歌い回し|一音節で複数の音程|うなる声"],
 extreme:["特殊発声","Death Growl|Scream|Fry Scream|Guttural|Shout","デスボイス|叫び声|歪んだ高い叫び|喉奥の低い唸り|シャウト"]},
 guitar:{
 type:["種類","Electric Guitar|Acoustic Guitar|Classical Guitar|12-String Guitar|Steel Guitar","エレキギター|アコースティックギター|クラシックギター|12弦ギター|スティールギター"],
 tone:["音色","Clean|Crunch|Overdrive|Distortion|Fuzz","クリーン|軽い歪み|オーバードライブ|ディストーション|ファズ"],
 effects:["エフェクト","Reverb|Delay|Chorus|Wah-Wah|Tremolo|Phaser|Flanger","残響|反響|コーラス|ワウ|トレモロ|フェイザー|フランジャー",true],
 techniques:["奏法","Strumming|Fingerpicking|Arpeggio|Palm Muting|Power Chords|Slide|Bending|Tapping","ストローク|指弾き|アルペジオ|ブリッジミュート|パワーコード|スライド|チョーキング|タッピング",true],
 role:["演奏スタイル","Rhythm Guitar|Lead Guitar|Guitar Riff|Guitar Solo|Melodic Guitar|Shredding","リズムギター|リードギター|ギターリフ|ギターソロ|旋律重視|速弾き"]}}
export const banks={vocal:{
 "Soft Air":{style:"Breathy Voice",register:"Head Voice"},
 "Pop Lead":{register:"Mixed Voice",technique:"Straight Tone"},
 "Power Chorus":{register:"Belting",style:"Powerful Vocals"},
 "Soul":{technique:"Vocal Runs",register:"Chest Voice"},
 "Quiet Verse":{style:"Whispery Voice"},"Death Metal":{extreme:"Death Growl"},
 "Hardcore":{extreme:"Shout"},"Fry Scream":{extreme:"Fry Scream"}},
 guitar:{}}
for(const [name,tone,role,techniques,effects,type] of [
 ["Crystal Clean","Clean","Melodic Guitar","Arpeggio","Reverb"],
 ["80s City Pop","Clean","Rhythm Guitar","Strumming","Chorus|Reverb"],
 ["Funk Rhythm","Clean","Rhythm Guitar","Palm Muting","Wah-Wah"],
 ["Acoustic Folk","","Rhythm Guitar","Strumming","","Acoustic Guitar"],
 ["Fingerstyle","","Melodic Guitar","Fingerpicking|Arpeggio","","Acoustic Guitar"],
 ["Classical Nylon","","Lead Guitar","Fingerpicking","","Classical Guitar"],
 ["Blues Lead","Overdrive","Lead Guitar","Bending","Reverb"],
 ["Classic Rock","Overdrive","Guitar Riff","Power Chords"],
 ["British Rock","Crunch","Rhythm Guitar","Strumming"],
 ["Psychedelic","Fuzz","Lead Guitar","Bending","Phaser|Delay"],
 ["Alternative Fuzz","Fuzz","Guitar Riff","Power Chords"],
 ["Melancholic Fuzz Solo","Fuzz","Guitar Solo","Bending","Delay|Reverb"],
 ["Grunge","Distortion","Rhythm Guitar","Power Chords"],
 ["Shoegaze","Fuzz","Rhythm Guitar","Strumming","Chorus|Reverb"],
 ["Pop Punk","Distortion","Rhythm Guitar","Palm Muting|Power Chords"],
 ["Modern Metal","Distortion","Guitar Riff","Palm Muting"],
 ["Nu Metal","Distortion","Rhythm Guitar","Palm Muting","Wah-Wah"],
 ["J-Rock Lead","Overdrive","Melodic Guitar","Bending","Delay"],
 ["Math Rock","Clean","Lead Guitar","Tapping","Chorus"],
 ["Ambient Guitar","Clean","Melodic Guitar","Slide","Delay|Reverb"]
])banks.guitar[name]={type:type||"Electric Guitar",tone:tone||"none",role,techniques:techniques.split("|"),effects:effects?effects.split("|"):"none"}

export function validPlaying(value){
 if(value===undefined)return true
 const obj=x=>x&&typeof x==="object"&&!Array.isArray(x)
 return !!obj(value)&&Object.entries(value).every(([track,v])=>Object.hasOwn(groups,track)&&obj(v)&&Object.entries(v).every(([k,x])=>{
  if(!Object.hasOwn(groups[track],k))return false
  const [,terms,,multi]=groups[track][k],allowed=terms.split("|")
  if(typeof x==="string"&&(["none","auto"].includes(x)||/^custom:[^\r\n\[\]]*$/.test(x)))return true
  return multi?Array.isArray(x)&&x.every(a=>allowed.includes(a)):allowed.includes(x)
 }))
}
function automatic(style,p,track){
 const high=/^(Final Chorus|Chorus|Drop|Hook|Breakdown)$/.test(p.kind),solo=p.kind==="Guitar Solo"
 const heavy=/metal|hardcore/.test(style),rock=/rock|punk|grunge|fuzz|alternative/.test(style)
 if(track==="vocal"){
  if(heavy&&p.kind==="Breakdown")return banks.vocal["Death Metal"]
  if(/ballad|folk|acoustic|jazz/.test(style))return high?{register:"Mixed Voice",technique:"Vibrato"}:{style:"Soft Vocals"}
  return high?banks.vocal[rock||heavy?"Power Chorus":"Pop Lead"]:{register:"Chest Voice",style:"Soft Vocals"}
 }
 let key=heavy?"Modern Metal":/shoegaze/.test(style)?"Shoegaze":/grunge|fuzz|alternative/.test(style)?"Alternative Fuzz":
 /city|funk/.test(style)?"80s City Pop":/folk|ballad|acoustic/.test(style)?"Fingerstyle":rock&&high?"Classic Rock":"Crystal Clean"
 if(solo&&key==="Alternative Fuzz")key="Melancholic Fuzz Solo"
 return {...banks.guitar[key],...(solo?{role:"Guitar Solo"}:{})}
}
export function resolveTrack(s,p,track,genre=""){
 if(track==="vocal"&&(s.muted||!p.text.replace(/\[[^\]]*\]/g,"").trim()||p.kind==="Spoken"))return {}
 const auto=automatic((genre+" "+s.profile).toLowerCase(),p,track),out={}
 for(const k of Object.keys(groups[track])){
  let v=p.playing?.[track]?.[k]??s.playing?.[track]?.[k]??p.drawPlaying?.[track]?.[k]
  if(v==="auto"){
   const extreme=p.playing?.vocal?.extreme??s.playing?.vocal?.extreme
   if(track==="vocal"&&k!=="extreme"&&extreme&&!["auto","none","custom:"].includes(extreme))continue
   v=auto[k]
  }
  if(typeof v==="string"&&v.startsWith("custom:"))v=v.slice(7).trim()
  if(v&&v!=="none"&&v.length)out[k]=v
 }
 return out
}
export function describeTrack(t,v){
 if(!Object.keys(v).length)return ""
 if(t==="vocal")return "Vocals: "+Object.values(v).join(", ")
 const tone=({Overdrive:"Overdriven",Distortion:"Distorted"})[v.tone]||v.tone
 const join=x=>Array.isArray(x)?(x.length<3?x.join(" and "):x.slice(0,-1).join(", ")+ " and "+x.at(-1)):x
 const instrument=v.type||"Guitar"
 const role={"Lead Guitar":"lead","Rhythm Guitar":"rhythm","Melodic Guitar":"melodic"}[v.role]
 const part={"Guitar Solo":"solo","Guitar Riff":"riff",Shredding:"shredding"}[v.role]
 return [tone,role,instrument,part||(!role&&v.role),v.techniques?"using "+join(v.techniques):"",v.effects?"with "+join(v.effects):""].filter(Boolean).join(" ")
}
export function compilePlaying(s,genre){
 return s.parts.map(p=>Object.fromEntries(Object.keys(groups).map(t=>[t,describeTrack(t,resolveTrack(s,p,t,genre))])))
}
export function appendPerformanceTags(select,T){
 const locale=T("ja","en")
 if(select.dataset.cueLocale===locale)return
 select.dataset.cueLocale=locale
 for(const g of select.querySelectorAll("optgroup[data-performance]"))g.remove()
 for(const [t,fields] of Object.entries(groups))for(const [k,[jp,terms,tips]] of Object.entries(fields)){
  const g=document.createElement("optgroup");g.dataset.performance=t
  g.label=(t==="guitar"?"Guitar":"Vocal")+" · "+T(jp,k)
  terms.split("|").forEach((term,i)=>{
   const value=t==="guitar"?"Guitar: "+term:"Vocal: "+term
   const o=new Option(term,value);o.title=T(tips.split("|")[i],term);g.append(o)
  })
  select.append(g)
 }
}
