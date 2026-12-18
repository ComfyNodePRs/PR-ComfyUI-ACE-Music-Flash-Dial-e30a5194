const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g,x=>String.fromCharCode(x.charCodeAt(0)-96)).replace(/[・\s_&-]/g,"")
const aliases={ギター:"guitar",ベース:"bass",ドラム:"drum",ピアノ:"piano",シンセ:"synth",弦:"strings",和楽器:"shamisen|koto|taiko|shakuhachi|shinobue|gagaku|sanshin",三味線:"shamisen",琴:"koto",サックス:"sax",金管:"brass",轟音:"fuzz|noise rock|distort",ラップ:"rap",ボカロ:"vocal synth",vtuber:"virtual singer|character talk|denpa",アニソン:"anime",ローファイ:"lofi",EDM:"electronic|house|trance|dubstep",オルタナ:"alternative|slacker|grunge|shoegaze|noise pop|college rock",KFB:"kawaii future bass",dnb:"drum and bass",
    トリップホップ:"trip hop",ビッグルーム:"big room",フォンク:"phonk",ドゥーム:"doom metal",メロデス:"melodic death metal",KPOP:"k-pop",韓流:"k-pop|trot",韓国:"k-pop|trot",
    劇伴:"soundtrack|score|anime ost|film",サントラ:"soundtrack|score|anime ost|film|game",ゲーム:"game|jrpg",RPG:"jrpg|fantasy tavern",刑事:"detective",和風:"japanese ambient|japanese electronica|taiko|koto|shamisen|shakuhachi|gagaku|sanshin",尺八:"shakuhachi",シタール:"sitar",タブラ:"tabla",
    フルート:"flute",オルガン:"organ",バイオリン:"violin|fiddle",チェロ:"cello",アコギ:"acoustic guitar|fingerstyle",エレキ:"electric guitar",ワウ:"wah",速弾き:"shred",トランペット:"trumpet",エレピ:"electric piano",ベル:"bell",環境音:"field recording|soundscape",北欧:"nordic",ハウス:"house",オーケストラ:"orchestral|orchestra|symphony",ベートーベン:"beethoven",ノクターン:"nocturne",ガムラン:"gamelan",笙:"gagaku",カヤグム:"gayageum",マリアッチ:"mariachi",スティールパン:"steelpan",邦ロック:"jrock",和ジャズ:"showa jazz|japanese jazz",ビーイング:"nineties japanese melodic rock",DTM:"electronic",OST:"score|film|game"}
// Alternate titles used on the listening page. Keep them out of generated captions.
const listeningNames={
    "reggae.highlife":"Ghanaian guitar highlife ガーナ・ギターハイライフ",
    "jazz.cool_jazz":"West Coast cool jazz ウェストコースト・クールジャズ ウエストコースト",
}
export function matches(p,q){
    const hay=normalize([p.label.en,p.label.ja,p.category.en,p.category.ja,p.caption,p.vocal,p.lead,p.id,listeningNames[p.id]].join(" "))
    return q.split(/\s+/).every(word=>{
        const needle=normalize(word)
        // Category labels also contain these words for pop styles such as K-pop.
        if(needle==="伝統音楽"||needle==="民族音楽")return p.traditional===true
        if(needle!=="ost"&&hay.includes(needle))return true
        return Object.entries(aliases).some(([k,v])=>normalize(k)===needle&&v.split("|").some(a=>hay.includes(normalize(a))))
    })
}
