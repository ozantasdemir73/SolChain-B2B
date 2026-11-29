// index.html'e İngilizce sözlük, dil yükleyicisi ve TR/EN düğmesi ekler.
const fs = require('fs');
const [,, file, dictFile] = process.argv;
let html = fs.readFileSync(file, 'utf8');
if (html.includes('id="scApp"')) { console.log('already built'); process.exit(1); }

const pairs = [];
const seen = new Set();
for (const line of fs.readFileSync(dictFile, 'utf8').split(/\r?\n/)) {
  if (!line.trim()) continue;
  const t = line.indexOf('\t'); if (t < 0) { console.log('NO TAB', line); process.exit(1); }
  const k = line.slice(0, t).trim(); let v = line.slice(t + 1);
  if (k === "\\'ten beri ·") v = ' ·';
  if (k === v || seen.has(k)) continue;
  if (/'/.test(v) || /"/.test(v)) { console.log('QUOTE IN VALUE', v); process.exit(1); }
  seen.add(k); pairs.push([k, v]);
}

// 1) uygulama betiğini düz metin olarak sakla
const a = html.indexOf('<script>\n(function(){');
if (a < 0) { console.log('app script not found'); process.exit(1); }
html = html.slice(0, a) + '<script type="text/plain" id="scApp">' + html.slice(a + '<script>'.length);
// end aşağıda hesaplanır

// 2) dil düğmesi (üst çubuk)
const roleAnchor = '<label class="rolesel">';
if (html.split(roleAnchor).length !== 2) { console.log('role anchor'); process.exit(1); }
html = html.replace(roleAnchor, '<button type="button" class="chip langbtn" id="langBtn" aria-label="Dil / Language">EN</button>' + roleAnchor);
html = html.replace('.proto{', '.langbtn{cursor:pointer;font-weight:600;color:var(--fg)}.langbtn:hover{background:var(--soft)}\n.proto{');

// 3) yükleyici
const loader = `
<script>
/* Dil yükleyicisi: Türkçe kaynak metin İngilizce sözlükle çevrilip çalıştırılır. Sözlük: [Türkçe, English] */
(function(){
'use strict';
var DICT=${JSON.stringify(pairs)};
var CODE_EN=[["class=\\"tag\\">'+a[4]+'","class=\\"tag\\">'+RT(a[4])+'"],["<span>Kaynak: '+esc(r[2])","<span>Kaynak: '+esc(RT(r[2]))"],["(function(){\\n'use strict';","var RT=function(x){return {kalite:'quality',kapasite:'capacity',belge:'certificate',finans:'finance',bildirim:'notice',piyasa:'market'}[x]||x};\\n(function(){\\n'use strict';"],["'tr-TR'","'en-US'"],["function pc(v,d){return v==null?'–':'%'+fmt(v,d==null?0:d)}","function pc(v,d){return v==null?'–':fmt(v,d==null?0:d)+'%'}"]];
var q=null;try{q=new URLSearchParams(location.search).get('lang')}catch(e){}
var L=(q==='en'||q==='tr')?q:null;
try{if(L)localStorage.setItem('scLang',L);else L=localStorage.getItem('scLang')}catch(e){}
if(L!=='tr')L='en';
window.SC_LANG=L;
var src=document.getElementById('scApp').textContent;
var btn=document.getElementById('langBtn');
btn.textContent=L==='en'?'TR':'EN';
btn.title=L==='en'?'Türkçeye geç':'Switch to English';
btn.onclick=function(){var n=L==='en'?'tr':'en';try{localStorage.setItem('scLang',n)}catch(e){}var u=new URL(location.href);u.searchParams.set('lang',n);location.href=u.toString()};
if(L==='en'){
  var map={},keys=[];
  DICT.forEach(function(p){map[p[0]]=p[1];keys.push(p[0])});
  keys.sort(function(x,y){return y.length-x.length});
  var LET='[\\\\p{L}\\\\p{N}]';
  var rx=new RegExp(keys.map(function(k){
    var e=k.replace(/[.*+?^\${}()|[\\]\\\\]/g,'\\\\$&');
    return (/^[\\p{L}\\p{N}]/u.test(k)?'(?<!'+LET+')':'')+e+(/[\\p{L}\\p{N}]$/u.test(k)?'(?!'+LET+')':'');
  }).join('|'),'gu');
  var tr=function(s){return s.replace(rx,function(m){return map[m]})};
  CODE_EN.forEach(function(c){src=src.split(c[0]).join(c[1])});
  src=tr(src);
  document.documentElement.lang='en';
  document.title=tr(document.title);
  var app=document.querySelector('.app');
  app.querySelectorAll('aside, .crumb, .user, .rolesel > span, nav').forEach(function(n){n.innerHTML=tr(n.innerHTML)});
  app.querySelectorAll('[aria-label]').forEach(function(n){n.setAttribute('aria-label',tr(n.getAttribute('aria-label')))});
  /* Türkçe yüzde biçimi (%25) İngilizcede 25% olur */
  var PR=/%(\\d+(?:[.,]\\d+)*)/g;
  var fix=function(root){
    var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,null),n,list=[];
    while((n=w.nextNode()))list.push(n);
    list.forEach(function(t){var p=t.parentNode;if(!p||p.nodeName==='TEXTAREA'||p.nodeName==='SCRIPT'||p.nodeName==='STYLE')return;if(t.data.indexOf('%')<0)return;var v=t.data.replace(PR,'$1%');if(v!==t.data)t.data=v});
  };
  new MutationObserver(function(ms){ms.forEach(function(m){if(m.type==='characterData'){if(m.target.parentNode&&m.target.parentNode.nodeName!=='TEXTAREA'&&PR.test(m.target.data)){PR.lastIndex=0;m.target.data=m.target.data.replace(PR,'$1%')}PR.lastIndex=0}else m.addedNodes.forEach(function(a){if(a.nodeType===3){if(a.parentNode&&a.parentNode.nodeName!=='TEXTAREA'&&a.data.indexOf('%')>=0)a.data=a.data.replace(PR,'$1%')}else if(a.nodeType===1&&a.nodeName!=='TEXTAREA')fix(a)})})}).observe(document.body,{childList:true,subtree:true,characterData:true});
}
var s=document.createElement('script');s.textContent=src;document.body.appendChild(s);
})();
</script>`;
const end = html.indexOf('</script>', html.indexOf('id="scApp"')) + '</script>'.length;
html = html.slice(0, end) + loader + html.slice(end);
fs.writeFileSync(file, html);
console.log('built; entries', pairs.length);
