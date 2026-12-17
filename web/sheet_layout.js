export const layout = `
<style>
:host{display:flex;flex-direction:column;gap:7px;box-sizing:border-box;width:100%;height:100%;min-height:0;padding:9px 10px!important;background:#272a32;border-radius:10px;color:#edf0f6;font:13px/1.45 system-ui,"Yu Gothic UI",sans-serif;overflow:auto;scrollbar-width:thin}
*{box-sizing:border-box}
[hidden],:is(#status,#help):empty{display:none!important}
button,input,textarea,select{border:1px solid #464b56;border-radius:6px;background:#191c22;color:inherit;font:inherit;padding:5px 8px;min-width:0}
button,select,summary{cursor:pointer}
button{background:#323640;font-weight:550}
button:hover,select:hover{border-color:#91dfc9}
button:disabled{opacity:.46;cursor:default}
button[aria-pressed=true],button[aria-expanded=true],#arrange:hover{color:#83edcf;background:#203735;border-color:#518478}
#write{color:#7ce4c5}
#generate,#apply{color:#102821;background:#80e5c7}
:focus-visible{outline:1px solid #81e5c6;outline-offset:1px}
summary{color:#c6ccd7}
header,footer,#tools,nav,#help{flex:none}
nav{flex-wrap:wrap}
@media (forced-colors:active){#colors{display:none}#words{-webkit-text-fill-color:CanvasText!important}}
header,.actions,nav,footer{display:flex;align-items:center;gap:6px}
#context{flex:1;min-width:0}
#context summary{display:flex;gap:8px;align-items:center;font-size:12px;white-space:nowrap}
#context summary::before{content:"▸";color:#adb7cb}
#context[open] summary::before{content:"▾"}
#link.linked{color:#7ce4c5}
#style{overflow:hidden;text-overflow:ellipsis;min-width:0;color:#eef1f7;font-weight:600}
#info{margin-left:auto;font-variant-numeric:tabular-nums}
#caption{padding:6px 0;color:#c7cedc;max-height:7em;overflow:auto;overflow-wrap:anywhere}
#help,#status,.draft{color:#f9cc98;font-size:12px}
.actions{flex-wrap:wrap}
#compose,#choices,#status{margin-top:6px}
#compose details{margin:4px 0}
#idea{display:block;width:100%;resize:vertical}
#phrase{flex:1}
#caplink{display:flex;align-items:center;font-size:12px;margin:6px 0 0;color:#ccd1dd}
#caplink input{accent-color:#81e5c6}
nav button,nav select{font-size:12px;padding:4px 7px}
#insert{width:116px}
#less{margin-left:auto}
#size{font-variant-numeric:tabular-nums;text-align:center;min-width:28px}
#undo{font-size:16px;line-height:17px}
#paper{flex:1;min-height:165px;position:relative;border:1px solid #464b56;border-radius:7px;overflow:hidden;background:#191c22}
#paper:focus-within{border-color:#82e4c7}
#words,#colors{position:absolute;inset:0;width:100%;height:100%;border:0;outline:0;padding:11px 12px;margin:0;font:400 var(--size,14px)/1.4 "Segoe UI","Yu Gothic UI","Meiryo",sans-serif;white-space:pre-wrap;word-break:normal;overflow-wrap:break-word;tab-size:4;letter-spacing:normal;text-align:left;scrollbar-width:thin}
#colors{overflow:hidden;pointer-events:none;color:#f0f2f7}
#words{background:transparent;resize:none;overflow:auto;color:transparent;-webkit-text-fill-color:transparent;caret-color:white}
#words::placeholder{color:#abb2c1;-webkit-text-fill-color:#abb2c1}
#words::selection{background:rgba(88,155,255,.4)}
#paper.ime #colors{visibility:hidden}
#paper.ime #words{color:#f0f2f7;-webkit-text-fill-color:#f0f2f7}
.edge{color:#aeb7c9}.verse{color:#8fcaff}.bridge{color:#cbb0ff}.chorus{color:#ffbe83}.drop{color:#ffa3cd}.solo{color:#82e5c2}
footer{font-size:12px;color:#bfc8d8;flex-wrap:wrap}
#count{margin-right:auto}
footer button{padding:4px 7px}
</style>
<header><select id="target" hidden></select><details id="context">
<summary><span id="link"></span><span id="style"></span><span id="info"></span></summary>
<div id="caption"></div></details></header>
<div id="help"></div>
<div id="tools"></div>
<nav id="versions"><button id="plain"></button><button id="tagged"></button><button id="strip" style="margin-left:auto"></button></nav>
<nav><select id="insert"></select><button id="undo">↶</button><button id="redo">↷</button>
<button id="less">A−</button><span id="size"></span><button id="more">A+</button><button id="fit"></button></nav>
<div id="paper"><pre id="colors" aria-hidden="true"></pre><textarea id="words" spellcheck="false" autocomplete="off"></textarea></div>
<footer><span id="state"></span><span id="count"></span><button id="dismiss" hidden></button><button id="apply" hidden></button></footer>
`
