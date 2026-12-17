export function barChanges(report,T){
    if(report?.fitMode){
        const lines=[]
        if(report.fitSkip){
            const reason={
                locked:T("固定ABCを保護","Fixed ABC protected"),notation:T("未対応の記譜","Unsupported notation"),
                order:T("歌と間奏の並びが不一致","Incompatible voice order"),melody:T("旋律・コードを保護","Protected melody and chords"),
                missing:T("再利用できるフレーズなし","No matching phrase"),meter:T("拍子が不一致","Meter mismatch"),
                short:T("反復が必要","Would require repetition"),voice:T("声部が不一致","Inconsistent voices"),
                tie:T("タイを保護","Protected tie"),empty:T("無音区間を回避","Avoided empty section")
            }
            lines.push(T("楽譜を維持 · ","Score retained · ")+(reason[report.fitSkip]||report.fitSkip))
        }
        for(const x of report.corrections||[]){
            const span=x.section+(x.last>x.section?"–"+x.last:"")
            lines.push(T("区間 ","Section ")+span+" · "+x.before+" → "+x.after+T("小節"," bars")+
                (x.reattack?T(" · 境界のタイを解除"," · tie released at splice"):"")+
                (x.reuse?T(" · 別区間を再利用"," · borrowed phrase"):"")+
                (x.retimed?T(" · 音の長さを調整"," · note lengths adjusted"):x.before<x.after?T(" · 反復"," · repeated"):x.before>x.after?T(" · 短縮"," · shortened"):"")+
                (x.melodyCuts?T(" · 歌の旋律を"+x.melodyCuts+"小節省略"," · omitted "+x.melodyCuts+" vocal bars"):""))
        }
        return lines
    }
    const lines=(report?.corrections??[]).map(x=>
        T("間奏（区間","Interlude (section ")+x.section+T("） ",") ")+x.before+" → "+x.after+
        T("小節 · 末尾を維持"," bars · ending retained")+(x.reattack?T(" · タイを弾き直し"," · tied note rearticulated"):""))
    if(report?.skippedBars?.length)lines.push(T("安全に短縮できないため維持した区間 ","Kept sections that could not safely be shortened: ")+report.skippedBars.join(", "))
    return lines
}

export function describeForm(report,T){
    if(!report)return []
    const fmt=parts=>parts.map(([kind,n])=>kind+" "+n).join(" → ")
    const lines=[T("指定（小節） ","Requested bars · ")+fmt(report.expected)]
    if(!report.actual)return [...lines,T("ABCの区切りや声部の長さを判定できません。楽譜を保持しました。","Unclear sections or voice lengths. Score retained.")]
    lines.push(...barChanges(report,T))
    if(report.attempts){
        lines.push(T("初回 ","First · ")+fmt(report.initial))
        lines.push(T("ABC再生成 ","ABC retries · ")+report.attempts+T("回　採用 "," · Kept ")+(report.selected?"#"+report.selected:T("初回","original")))
    }
    lines.push(T("採用ABC ","Selected · ")+fmt(report.actual))
    lines.push(report.exact?T("区間と小節数が一致しました。","Sections and bar counts match."):
        T("指定と違う区間があります。歌詞の欠落や時間超過にご注意ください。","Sections differ. Check for missing lyrics or overruns."))
    return lines
}
