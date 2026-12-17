import {sum} from "./structure.js"

export const tagName=k=>k==="Instrumental"?"Interlude":k
const quiet=new Set(["Solo","Guitar Solo","Piano Solo","Sax Solo","Instrumental"])
export function retag(p,kind){
    if(p.kind===kind&&!quiet.has(kind)&&!p.held)return
    if(quiet.has(kind)&&p.text){
        p.held=[p.held,p.text].filter(Boolean).join("\n")
        p.text=""
    }else if(!quiet.has(kind)&&p.held){
        p.text=[p.held,p.text].filter(Boolean).join("\n")
        delete p.held
    }
    p.kind=kind;p.tag=""
}
export function shiftEdge(parts,i,bars){
    const a=parts[i],b=parts[i+1]
    if(!a||!b||a.lock||b.lock)return
    const delta=Math.max(1-a.bars,b.bars-10000,Math.min(b.bars-1,10000-a.bars,bars))
    a.bars+=delta;b.bars-=delta
}
function split(parts,at,newId){
    let pos=0
    for(const [i,p] of parts.entries()){
        if(at===pos)return i
        const n=at-pos
        if(n>0&&n<p.bars){
            const rest={...p,id:newId(),bars:p.bars-n}
            for(const field of ["text","held"]){
                if(!p[field])continue
                const lines=p[field].split("\n")
                const line=Math.round(lines.length*n/p.bars)
                p[field]=lines.slice(0,line).join("\n")
                rest[field]=lines.slice(line).join("\n")
            }
            p.bars=n
            parts.splice(i+1,0,rest)
            return i+1
        }
        pos+=p.bars
    }
    return parts.length
}
// Selection endpoints are bar offsets. No lyrics are cut in the middle of a line.
export function editRange(s,[a,b],action,newId,kind){
    if(a<0||a>b||b>sum(s.parts)||b-a>10000)return false
    let pos=0
    for(const p of s.parts){
        const end=pos+p.bars
        if(p.lock&&(a<end&&b>pos))return false
        pos=end
    }
    const i=split(s.parts,a,newId)
    s.sel=Math.min(i,s.parts.length-1)
    if(a===b)return true
    const j=split(s.parts,b,newId)
    const group=s.parts.slice(i,j)
    if(action==="split")return true
    const p=group[0]
    for(const key of ["text","held"]){
        const value=group.map(q=>q[key]).filter(Boolean).join("\n")
        if(value||key==="text")p[key]=value
    }
    p.bars=b-a
    if(kind||group.length>1)retag(p,kind||p.kind)
    s.parts.splice(i,j-i,p)
    return true
}
