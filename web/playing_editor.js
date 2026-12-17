import {groups,banks,resolveTrack,describeTrack} from "./performance.js"

export function playingEditor({$,T,get,change,beginEdit,pick,genre,external,label}){
 const host=$("playing"),lanes=$("playingLanes")
 let track="vocal",global=false
 const el=(parent,tag,text,id)=>{
  const node=document.createElement(tag)
  if(id)node.id=id
  node.textContent=text||"";parent.append(node);return node
 }
 el(host,"style",`
 #playing{margin:6px 0}#playing summary{cursor:pointer;color:var(--mint);font-weight:650}
 #playing .flex{margin-top:7px;gap:5px}#playing button,#playing select,#playing input{font-size:12px;height:29px;padding:3px 7px}
 #playing .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:5px;margin:6px 0}
 #playing label>*{width:100%;margin-top:3px}#playing select{max-width:100%}
 #playing .active,#playingLanes .active{background:#1b413a;color:var(--mint);border-color:var(--mint)}
 #playingLanes>div{display:flex;margin-top:3px}
 #playingLanes button{min-width:0;box-sizing:border-box;text-overflow:ellipsis;overflow:hidden;font-size:11px;height:24px;padding:0;border-radius:4px;color:#b6d5fc}
 #playingLanes>div+div button{color:#f2d097}
 #playingPreview{display:block;overflow-wrap:anywhere;line-height:1.5;margin-top:4px;color:#c7d4df}`)
 const summary=el(host,"summary"),body=el(host,"div")
 function button(parent,text,fn,id,active=false){
  const b=el(parent,"button",text,id);b.type="button";b.onclick=fn
  if(active)b.className="active"
  return b
 }
 function row(){const r=el(body,"div");r.className="flex";return r}
 function refresh(){
  const s=get(),p=s.parts[s.sel],dst=global?s:p,fields=groups[track],data=dst.playing?.[track]||{}
  const set=values=>change(()=>{dst.playing={...dst.playing,[track]:values}})
  const update=(key,value)=>{const next={...data};if(value===undefined)delete next[key];else next[key]=value;set(next)}
  const inherited=p.drawPlaying?.[track]?T("全曲・抽選に従う","Inherit / Draw"):T("全曲に従う","Inherit"),auto=T("おまかせ","Auto"),none=T("指定なし","None")
  const enabled=s.parts.some(p=>p.drawPlaying&&Object.keys(p.drawPlaying).length)||[s,...s.parts].some(a=>Object.values(a.playing||{}).some(o=>Object.keys(o).length))
  summary.textContent=T("演奏指定","Performance")+"  ·  Vocal / Guitar"+(enabled?"  ✓":"")
  lanes.replaceChildren();body.replaceChildren()
  if(!host.open)return
  for(const t of Object.keys(groups)){
   const r=el(lanes,"div")
   s.parts.forEach((a,i)=>{
    const v=resolveTrack(s,a,t,s.draw?.patch.style??genre),detail=describeTrack(t,v)
    const short=t==="vocal"?v.extreme||v.register||v.style||v.technique:v.tone||v.role||v.type||v.effects||v.techniques
    const b=button(r,(t==="vocal"?"V · ":"G · ")+(short||"—"),()=>{track=t;global=false;pick(i)},null,i===s.sel&&track===t&&!global)
    b.title=label(a)+" · "+(detail||none);b.style.flex=a.bars+" 0 0"
   })
  }
  const top=row()
  for(const [t,title] of [["vocal","Vocal"],["guitar","Guitar"]])button(top,title,()=>{track=t;refresh()},"play"+t,t===track)
  button(top,T("全曲","Whole song"),()=>{global=true;refresh()},"playGlobal",global)
  button(top,(s.sel+1)+" · "+label(p),()=>{global=false;refresh()},"playPart",!global)
  const select=el(top,"select","","playBank")
  select.add(new Option(T("組み合わせ","Preset"),""))
  for(const name of Object.keys(banks[track]))select.add(new Option(name,name))
  const fill=x=>Object.fromEntries(Object.keys(fields).map(k=>[k,x]))
  select.value=Object.keys(banks[track]).find(name=>{
   const values={...fill("none"),...banks[track][name]}
   return Object.keys(fields).every(k=>JSON.stringify(data[k])===JSON.stringify(values[k]))
  })||""
  select.onchange=()=>{if(select.value)set({...fill("none"),...banks[track][select.value]})}
  button(top,auto,()=>set(fill("auto")),"playAuto")
  button(top,none,()=>set(fill("none")),"playNone")
  if(!global)button(top,inherited,()=>set({}),"playReset")
  const grid=el(body,"div");grid.className="fields"
  for(const [key,[jp,terms,tips,multi]] of Object.entries(fields)){
   const val=data[key],custom=typeof val==="string"&&val.startsWith("custom:")
   const box=el(grid,"label",T(jp,key[0].toUpperCase()+key.slice(1))+(multi?" ＋":""))
   const sel=el(box,"select","","play-"+key)
   if(!global)sel.add(new Option(inherited,""))
   sel.add(new Option(none,"none"));sel.add(new Option(auto,"auto"))
   const choices=terms.split("|")
   function title(i){return T(tips.split("|")[i],choices[i])}
   if(multi)sel.add(new Option(T("複数選択","Choose multiple"),"multi"))
   else choices.forEach((name,i)=>{const o=new Option(name,name);o.title=title(i);sel.add(o)})
   sel.add(new Option(T("Custom · 自由入力","Custom"),"custom"))
   sel.value=custom?"custom":Array.isArray(val)?"multi":val??(global?"none":"")
   sel.title=sel.selectedOptions[0]?.title||sel.selectedOptions[0]?.text||""
   sel.onchange=()=>update(key,sel.value==="multi"?[]:sel.value==="custom"?"custom:":sel.value||undefined)
   if(custom){
    const input=el(box,"input","","custom-"+key)
    input.placeholder=T("英語で入力","English phrase");input.value=val.slice(7)
    input.oninput=()=>{
     if(!input.dataset.edit){input.dataset.edit="1";beginEdit();$("undo").disabled=false;$("redo").disabled=true}
     dst.playing={...dst.playing,[track]:{...dst.playing[track],[key]:"custom:"+input.value.replace(/[\[\]]/g,"")}}
     preview()
     s.parts.forEach((a,i)=>{
      const t=track,v=resolveTrack(s,a,t,s.draw?.patch.style??genre)
      const b=lanes.children[t==="vocal"?0:1].children[i]
      b.textContent=(t==="vocal"?"V · ":"G · ")+((t==="vocal"?v.extreme||v.register||v.style||v.technique:v.tone||v.role||v.type||v.effects||v.techniques)||"—")
      b.title=label(a)+" · "+(describeTrack(t,v)||none)
     })
    }
    input.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();refresh()}}
   }
   if(Array.isArray(val)){
    const r=row();el(r,"small",T(jp,key))
    choices.forEach((name,i)=>{
     const active=val.includes(name)
     button(r,name,()=>update(key,active?val.filter(x=>x!==name):[...val,name]),null,active).title=title(i)
    })
   }
  }
  const hint=el(body,"small","","playingPreview")
  function preview(){
   const info=Object.keys(groups).map(t=>describeTrack(t,resolveTrack(s,p,t,s.draw?.patch.style??genre))).filter(Boolean)
   hint.textContent=(external||s.link==="off"?T("構成送信OFF · 保存のみ","Link off · saved only"):T("送信案","Preview"))+" · "+label(p)+" — "+(info.join(" / ")||none)
   if(track==="vocal"&&!resolveTrack(s,p,track,genre).register&&(s.muted||!p.text.trim()||p.kind==="Spoken"))hint.textContent+=T("（歌唱なし）"," (no singing)")
  }
  preview()
  const tag=el(row(),"label"),check=el(tag,"input","","playTags")
  check.type="checkbox";check.style.cssText="width:auto;height:auto;vertical-align:middle";check.checked=!!s.playTags
  tag.append(T(" 生成用Lyricsにも演奏タグを追加（原文は保持）"," Add tags to generated Lyrics only"))
  check.onchange=()=>change(()=>s.playTags=check.checked)
 }
 host.ontoggle=refresh
 return refresh
}
