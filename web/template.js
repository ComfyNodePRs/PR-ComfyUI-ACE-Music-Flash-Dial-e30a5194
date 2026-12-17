export const template = `
<style>
*{box-sizing:border-box} :host{color-scheme:dark;--ink:#f3f4f8;--muted:#b1b6c4;--mint:#67e4c0;--lav:#c2adff;--field:#191b21;--line:#43454e}
:host{display:flex;flex-direction:column;width:100%;height:100%;overflow:auto;background:#141519;color:var(--ink);font:14px/1.45 "Segoe UI","Yu Gothic UI","Meiryo",sans-serif}
button,input,select,textarea{font:inherit;color:inherit;border:1px solid var(--line);border-radius:7px;background:var(--field);max-width:100%;min-width:0}
button,select{cursor:pointer}button{background:#32353d;padding:0 11px;white-space:nowrap;font-weight:600}
button:hover:not(:disabled),select:hover{border-color:var(--mint);color:var(--mint)}
button:disabled{opacity:.47;cursor:default}button:focus-visible,select:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--mint);outline-offset:1px}
button,input,select{height:33px}input,select{padding:0 8px}select{flex:1;text-overflow:ellipsis}
button svg{vertical-align:middle} svg{flex:none}.flat{border-color:transparent;background:transparent;color:var(--muted);padding:0 6px}
.row,header,footer,.bar,.heading,.toolbar,.ports,.pair,.label,.switch{display:flex;align-items:center;gap:8px;min-width:0}
.fill{flex:1;min-width:0}.right{margin-left:auto}
.accent,.accent:hover:not(:disabled){background:var(--mint);border-color:var(--mint);color:#0e2a23}
.group{padding:6px 12px 7px;display:grid;gap:4px;min-width:0;grid-template-columns:minmax(0,1fr)}
.pair span,.cap,small,footer,.note{font-size:12px;color:var(--muted)}
.pair span{white-space:nowrap}.ckpt{font-family:Consolas,monospace;font-size:13px}
.styles{display:grid;grid-template-columns:1fr 1.55fr auto;gap:8px;align-items:end}
label{display:grid;gap:5px;min-width:0}label>span,.label{font-size:12px;color:var(--muted);font-weight:600}
label select,label input{width:100%;flex:auto}.styles select{font-weight:600;height:37px}
#style{color:var(--mint);border-color:#456e65;background:#1b302f;font-size:15px}
#fav{height:37px;width:39px;padding:0}.gold{color:#ffd576}
.settings{display:grid;grid-template-columns:1.3fr 1fr .85fr 1fr 1.22fr;gap:9px}
.unit{position:relative;display:flex}.unit input{padding-right:32px;font-variant-numeric:tabular-nums}
.unit i{position:absolute;right:10px;top:6px;color:#aaaebc;font-style:normal;pointer-events:none}
.unit input::-webkit-inner-spin-button{display:none}
.label{height:24px;gap:6px}.label strong{font-size:14px;color:#eee}.label button{height:25px;font-size:12px}
.label .on,.link{color:var(--mint)}.label .on{background:#25413d}
textarea{resize:none;display:block;width:100%;padding:6px 10px;line-height:1.38;scrollbar-color:#505660 transparent;font-size:14px}
.textbox{display:grid;gap:6px;min-width:0;grid-template-columns:minmax(0,1fr)}
#body1{display:flex;flex-direction:column;flex:1 0 auto}
#body1>*{flex-shrink:0}
#body1 .caption-box{position:relative;flex:1 0 auto;grid-template-rows:24px minmax(72px,1fr)}
#caption{height:100%;min-height:72px;padding-right:21px}
#capresize{position:absolute;right:1px;bottom:1px;width:20px;height:16px;padding:0;cursor:ns-resize;
 touch-action:none;background:transparent;border:0;color:var(--muted)}
#capresize:after{content:"";position:absolute;right:4px;bottom:3px;width:10px;height:10px;
 background:linear-gradient(135deg,transparent 40%,currentColor 41% 50%,transparent 51% 68%,currentColor 69% 78%,transparent 79%)}
#capresize:hover,#capresize:focus-visible{color:var(--mint)}
#drawSong{height:40px;color:#ebdfff;background:#382f4b;border-color:#745d96}#songPlan{flex:1;min-width:0;display:flex;align-items:center;gap:10px;height:40px;background:#1a302e;border-color:#508d81;color:#91f1d3;padding:0 10px}
#songPlan:hover{background:#20423c;border-color:var(--mint)}
#songPlan strong{font-size:15px}#songPlan>span:last-child{font-size:13px}
#miniForm{display:flex;flex:1;gap:3px;min-width:0;overflow:hidden}
#miniForm span{container-type:inline-size;min-width:0;height:25px;border-radius:4px;background:color-mix(in srgb,currentColor 13%,#101920);border-top:3px solid;overflow:hidden;font-size:11px;line-height:22px}
#miniForm b{font:500 11px Arial,sans-serif}
@container (min-width:12px){#miniForm b:before{content:attr(data-initial)}}
@container (min-width:39px){#miniForm b:before{content:attr(data-short)}}
@container (min-width:75px){#miniForm b:before{content:attr(data-full)}}
#gen,#note{flex:none}
#body1 .lyricBox:has(#lyrics:not([hidden])){flex:1.25 0 80px;grid-template-rows:auto minmax(50px,1fr)}
#lyrics{min-height:50px;height:100%;padding-block:4px}textarea:disabled{color:#808591}
#gen{border-top:1px solid var(--line);padding:6px 12px 4px}
#gen .pair{flex:1}#seed{flex:1;font:14px Consolas,monospace}#random{flex:0 0 117px}
dialog{background:#262931;border:1px solid #535964;color:white;border-radius:14px;width:min(620px,95vw);padding:0;box-shadow:0 22px 80px #0009}
dialog::backdrop{background:#070a0ec4}dialog .bar{padding:13px 17px;border-bottom:1px solid var(--line);font-size:16px}
#panel{padding:16px;display:grid;gap:15px;max-height:70vh;overflow:auto;overflow-wrap:anywhere}
#panel textarea{height:35vh;resize:vertical}#panel .settings{grid-template-columns:repeat(3,1fr)}
pre{white-space:pre-wrap;word-break:break-word;background:#17191f;border-radius:8px;margin:0;padding:12px;font-size:13px;color:#dae0ed}details{background:#202329;padding:10px;border-radius:8px}summary{cursor:pointer;color:var(--mint)}details .settings{margin-top:12px}
[hidden]{display:none!important}
#modelrow select{min-width:0}.unit i{right:34px}#duration{padding-right:45px}
#lora{flex:none;font-size:12px;padding:0 7px}#lora.on{color:var(--mint);border-color:#456e65}
#times{width:26px;height:100%;border-radius:0 6px 6px 0;position:absolute;right:0;top:0;padding:0}
.taghold{color:#ffd576}
#voice:disabled{opacity:.5}
label.row input[type=checkbox]{flex:none;height:18px;accent-color:var(--mint);margin:0}
#panel .loraToggle input{width:18px}
#panel .loraToggle span{color:var(--ink);font-size:14px}
#panel{max-height:75vh}
:host{background:#282b32;border-radius:9px;container-type:inline-size}
input,select,button,textarea{min-width:0;pointer-events:auto}
button{line-height:1.2}
#locale{max-width:90px}
#model{width:0}
#note{padding:0 12px 4px;font-size:12px;line-height:18px;color:#c1c9d1;overflow-wrap:anywhere}
#note.warn{color:#ffcf86}
#seed{width:0}
#search,#dice{padding:0 6px}
#style{font-size:14px}
dialog{margin:auto;color-scheme:dark;max-height:90vh;overflow:auto}
details summary{cursor:pointer;color:var(--mint);padding:6px 0}
details[open] summary{margin-bottom:8px}
:disabled{opacity:.58}
@container (width < 520px){.settings{grid-template-columns:repeat(3,1fr)}.styles{grid-template-columns:1fr 1.35fr auto}#gen{flex-wrap:wrap}#gen .pair{min-width:245px}#range{display:none}.label{gap:2px}.group{padding:6px}.flat{padding:0 3px}}
#menu{height:37px;font-size:19px}#ports{font-size:12px}
#panel .fill{height:auto;min-height:33px;white-space:normal;overflow-wrap:anywhere}
#capai,#lyredit,#results{color:var(--mint)}
#lyricSource{flex:0 1 auto;width:auto;height:25px;padding:0 5px;font-size:12px;color:var(--mint)}
#lyrics:read-only{border-color:#45786c;color:#d2eee6}
#suggestTime{color:var(--mint);font-size:12px;flex:none}#suggestTime[hidden]{display:none}#bars{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
#panel .resultView{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
#panel .resultView textarea{height:clamp(110px,25vh,260px);font-size:14px;line-height:1.6}
.resultView pre{max-height:25vh;overflow:auto}
.resultView .summaryGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.summaryGrid div{background:var(--field);padding:8px;border-radius:6px;font-size:13px}
.summaryGrid small{display:block}
#panel .resultView .origin{color:var(--mint)}
#panel .resultView .different{color:#ffcf86}
#panel .resultView .same{color:#99d9c9}
@container (width < 550px){#aimodel{display:none}.label{flex-wrap:wrap;height:auto;min-height:24px}}

#aimodel{color:#b1c1cd;font-size:12px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#panel .aiOptions,#panel .musicOptions{display:grid;gap:9px;grid-template-columns:minmax(0,1fr)}
.aiOptions small,.aiOptions details[open]{white-space:pre-wrap;line-height:1.5}
.aiOptions details{padding:6px 10px}
.aiOptions details summary{padding:2px 0!important}
#panel .aiOptions .settings{gap:7px}
.aiOptions pre{font-size:12px;max-height:230px;overflow:auto}
.aiOptions details small{display:block}
.aiOptions label,.musicOptions label{min-width:0}
.aiOptions select,.aiOptions input,.musicOptions input,.musicOptions select{width:100%}
.aiOptions strong{font-size:14px}
.aiOptions .settings label span{overflow-wrap:anywhere}
#panel .aiOptions details>div,#panel .musicOptions details>div{max-height:none}
#panel .settingsActions{position:sticky;bottom:-16px;background:#262931;padding:10px 0;border-top:1px solid var(--line);z-index:2}
.needsSetup{color:#ffcc85}
@media(max-width:540px){#panel .aiOptions .settings,#panel .musicOptions .settings{grid-template-columns:repeat(2,minmax(0,1fr))}}

#panel .caprow{flex-wrap:wrap}
#panel .caprow select{min-width:135px}
#panel #capidea{height:78px;min-height:60px}
#panel #capdraft{height:clamp(125px,23vh,270px)}
#panel .caprow [aria-pressed=true]{color:var(--mint);border-color:var(--mint)}
#panel small:empty{display:none}
.dialBottom{padding:0 10px 4px;gap:3px;flex:none}.dialBottom button{height:26px;color:var(--mint)}
#renderMode{flex:0 0 118px;height:27px;font-size:13px;padding:0 5px}
#renderMode.replay{color:var(--mint);border-color:#569e90}
.dialBottom #note{flex:1;min-width:0;padding:0 3px;font-size:11px;line-height:14px}
.dialRow{flex-wrap:wrap}.dialRow label.fill{min-width:100px}
.dialRow [aria-pressed=true]{background:#20483f;color:var(--mint)}
#panel #dial-plan,#panel #dial-abc{font:14px/1.5 Consolas,monospace;height:26vh;min-height:105px}
#panel>div:empty,#panel>small:empty{display:none}
#panel>.takeList{width:100%;padding:4px;min-height:115px}
#panel>.takeList option{padding:4px 6px;overflow:hidden;text-overflow:ellipsis}
#panel summary{cursor:pointer;color:var(--mint);padding:3px 0}
#panel details[open]{display:grid;gap:6px}
#panel details>div{max-height:190px;overflow:auto}
#panel{grid-template-columns:minmax(0,1fr)}
#panel audio{width:100%;height:38px}
.vocGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr));gap:10px}#vocRow{flex:none}#vocHint{color:var(--mint)}
</style>
<div class="group" id="body1">
<div class="pair" id="modelrow"><span data-t="モデル|Model"></span><select class="ckpt" id="model" aria-label="Checkpoint"></select><button type="button" id="lora"></button><select id="locale" aria-label="Interface language"><option value="auto">Auto</option><option value="en">English</option><option value="ja">日本語</option></select></div>
<div class="styles">
<label><span data-t="ジャンル|Category"></span><select id="cat"></select></label>
<label><span class="row"><span data-t="スタイル|Style"></span><span class="right" id="range"></span></span><select id="style"></select></label><div class="row"><button id="search"><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M12 12L18 18"/></svg></button><button id="fav"></button><button id="menu">⋮</button></div>
</div>
<div class="settings" id="song">
<div style="display:grid;gap:5px"><label class="cap" for="duration" data-t="上限秒数|Max duration"></label><div class="unit"><input id="duration" type="number" value="120" min=".08" max="600" step=".04"><i>s</i><button type="button" id="times" aria-label="Duration presets">▾</button></div></div>
<label><span>BPM <small class="taghold" id="tempostate"></small></span><input id="bpm" type="number" min="1" step="1" placeholder="Auto"></label>
<label><span><span data-t="拍子|Meter"></span> <small class="taghold" id="meterstate"></small></span><select id="meter"><option>4/4</option><option>3/4</option><option>Auto</option></select></label>
<label><span data-t="キー|Key"></span><select id="key"><option>Auto</option></select></label>
<label><span data-t="歌唱言語|Vocals"></span><select id="voice"></select></label>
</div>
<div class="row"><button type="button" id="songPlan"><strong data-t="タイムライン|Timeline"></strong><span id="miniForm" aria-hidden="true"></span><span data-t="編集・試聴  ›|Edit & play  ›"></span></button><button id="drawSong" type="button" data-t="⚄ フルオート|⚄ Surprise me"></button></div>
<div class="row" id="vocRow"><strong data-t="ボーカル|Vocal"></strong><select id="vocrole"></select><select id="vocstyle"></select><button id="vocEdit"></button><small id="vocHint"></small></div>
<div class="textbox caption-box"><div class="label"><strong data-t="曲調 Caption|Caption"></strong><button class="flat" id="lock" style="margin-right:auto"></button><span id="aimodel"></span><button class="flat right" id="undo" hidden>↶</button><button class="flat" id="reset" data-t="推奨に戻す|Use preset"></button><button class="flat" id="capai" data-t="AIで曲調を作る|AI Caption"></button><button class="flat" id="capedit"></button></div><textarea spellcheck="false" id="caption" aria-label="Caption"></textarea><button type="button" id="capresize"></button></div>
<div class="textbox lyricBox"><div class="label"><strong data-t="歌詞 Lyrics|Lyrics"></strong><select id="lyricSource" hidden></select><button class="flat" id="inst" data-t="インスト|Instrumental"></button><span class="right" id="bars"></span><button class="flat" id="suggestTime" type="button" hidden></button><button class="flat" id="lyredit"></button></div><textarea id="lyrics" aria-label="Lyrics" spellcheck="false"></textarea></div>
</div>
<div class="row" id="gen"><div class="pair"><span>Seed</span><input id="seed" value="0" inputmode="numeric" aria-label="Seed"><button class="flat" id="dice"></button><select id="random"></select></div><button id="details" class="adv"></button><button class="flat" id="ports"></button></div>
<div class="row dialBottom"><select id="renderMode"></select><button class="flat" id="takes" data-t="履歴・比較|History / A-B"></button><button class="flat" id="results" data-t="生成結果|Results"></button><button class="flat" id="openScore"></button><div id="note" class="fill" role="status"></div></div>
<dialog id="modal"><div class="bar"><strong id="title"></strong><button class="flat right" id="close">✕</button></div><div id="panel"></div></dialog>`
