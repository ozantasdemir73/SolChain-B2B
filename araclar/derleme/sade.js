// Arayüzü sadeleştirir: 5 ana menü + "Diğer", sade genel bakış, terimsiz metinler, küçük telefon başlığı.
// chain.js'ten sonra, build.js'ten önce çalışır. Kullanım: node sade.js F
// "node sade.js --dict dict.txt" yalnızca eksik çevirileri sözlüğe ekler (bir kez).
const fs = require('fs');

// OTIF → Zamanında teslim, endeks → puan (fiyat endeksleri olduğu gibi kalır)
const SUF = { ler: 'lar', i: 'ı', e: 'a', in: 'ın', ine: 'ına' };
function T(s) {
  return s.replace(/OTIF/g, 'Zamanında teslim')
    .replace(/(?<!(?:fiyat|Fiyat|teklif|DC01) )([Ee])ndeks(ler|ine|in|i|e)?(?![a-zçğıöşü]| \(3 ay)/g, (m, e, x) => (e === 'E' ? 'P' : 'p') + 'uan' + (x ? SUF[x] : ''));
}
const E = (s) => s.replace(/OTIF/g, 'On-time delivery').replace(/\bindex\b/g, 'score').replace(/\bIndex\b/g, 'Score').replace(/\bIndices\b/g, 'Scores');

// Yeni metinlerin çevirileri
const TEXT = [
  ['Diğer', 'More'],
  ['Zamanında teslim', 'On-time delivery'],
  ['Örnek verilerle hazırlanmış tanıtım ekranı. Siparişlerinizi ve tedarikçilerinizin ne kadar güvenilir olduğunu tek yerden görün.', 'A demo with sample data. See your orders and how reliable your suppliers are, in one place.'],
  ['Tedarikçi karnelerini gör', 'See supplier scorecards'],
  ['Zamanında ve tam teslim', 'On time and in full'],
  ['Son 90 gün · hedef %90', 'Last 90 days · target 90%'],
  ['Ortalama tedarikçi puanı', 'Average supplier score'],
  ['100 üzerinden', 'Out of 100'],
  ['Tedarikçi uyarıları', 'Supplier alerts'],
  ['Tümünü gör →', 'See all →'],
  ['Tedarikçiler malı zamanında mı getiriyor?', 'Do suppliers deliver on time?'],
  ['Aylık zamanında teslim', 'Monthly on-time delivery'],
  ['Demo · örnek veriler', 'Demo · sample data'],
];

if (process.argv[2] === '--dict') {
  const f = process.argv[3];
  let d = fs.readFileSync(f, 'utf8');
  const have = new Set(d.split(/\r?\n/).map((l) => l.split('\t')[0].trim()));
  const add = TEXT.slice();
  d.split(/\r?\n/).forEach((l) => { const [k, v] = l.split('\t'); if (v != null && T(k) !== k) add.push([T(k), E(v)]); });
  const out = add.filter(([k]) => !have.has(k.trim()) && have.add(k.trim())).map((p) => p.join('\t'));
  fs.writeFileSync(f, d.replace(/\s*$/, '\n') + out.join('\n') + (out.length ? '\n' : ''));
  console.log(out.join('\n'));
  process.exit(0);
}

const F = process.argv[2];
let s = fs.readFileSync(F, 'utf8');
function rep(a, b) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(n + ' matches: ' + a.slice(0, 80)); s = s.replace(a, () => b); }
function cut(a, b, html) { const i = s.indexOf(a), j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error('cut: ' + a); s = s.slice(0, i) + html + s.slice(j); }

s = T(s);

// 1) menü
cut('function renderNav(){', 'function sigLine(', `var CORE=['genel','siparisler','tedarikciler','karneler','risk'];
function renderNav(){var g='',open=st.orders.filter(function(o){return o.stage<6}).length,
  cnt={siparisler:open,talepler:st.prs.filter(function(p){return p.state==='wait'&&nextApprover(p)===st.role}).length,kabul:st.orders.filter(function(o){return o.stage===3}).length,fatura:st.orders.filter(function(o){return o.stage===5}).length};
  function link(n){return '<a href="#'+n[1]+'"'+(st.route===n[1]?' aria-current="page"':'')+'><span>'+n[2]+'</span>'+(cnt[n[1]]?'<span class="ct">'+cnt[n[1]]+'</span>':'')+'</a>'}
  var main=CORE.map(function(k){return link(NAV.filter(function(n){return n[1]===k})[0])}).join(''),
   more=NAV.filter(function(n){return CORE.indexOf(n[1])<0}).map(function(n){var l=n[0]!==g?'<div class="lbl">'+n[0]+'</div>':'';g=n[0];return l+link(n)}).join(''),
   d=el('nav').querySelector('details'),op=innerWidth>900&&((d&&d.open)||CORE.indexOf(st.route)<0);
  el('nav').innerHTML='<div class="navc">'+main+'</div><details class="navm"'+(op?' open':'')+'><summary>Diğer</summary>'+more+'</details>';
  var cur=NAV.filter(function(n){return n[1]===st.route})[0];el('crumb').innerHTML='<b>'+cur[2]+'</b>'}
`);

// 2) genel bakış: üç sayı, yapılacaklar, uyarılar, tek grafik
cut('function vGenel(V){', '/* ================= Teklif talebi', `function vGenel(V){
  var open=st.orders.filter(function(o){return o.stage<6}),waitIqc=st.orders.filter(function(o){return o.stage===4});
  var avg=SUPS.filter(function(s){return s.del>=5&&s.cert!=='expired'}).map(function(s){return idxOf(s,'metal',defWeights('metal'))}),avgI=avg.reduce(function(a,b){return a+b},0)/avg.length;
  V.innerHTML='<div class="vh"><div><h1>Genel bakış</h1><p>Örnek verilerle hazırlanmış tanıtım ekranı. Siparişlerinizi ve tedarikçilerinizin ne kadar güvenilir olduğunu tek yerden görün.</p></div><div class="acts"><button class="btn br" id="gNew">Tedarikçi karnelerini gör</button></div></div>'+
  '<div class="kpis k3">'+
   '<div class="kpi"><span>Açık sipariş</span><b>'+open.length+'</b><small>'+waitIqc.length+' parti kalite kontrolü bekliyor</small></div>'+
   '<div class="kpi"><span>Zamanında ve tam teslim</span><b>%88,6</b><small>Son 90 gün · hedef %90</small></div>'+
   '<div class="kpi"><span>Ortalama tedarikçi puanı</span><b>'+fmt(avgI,1)+'</b><small>100 üzerinden</small></div></div>'+
  '<div class="g2"><section class="panel"><div class="ph"><h2>Yapılacaklar</h2></div><div class="list" id="gTodo"></div></section>'+
  '<section class="panel"><div class="ph"><h2>Tedarikçi uyarıları</h2><a class="foot" href="#risk">Tümünü gör →</a></div><div class="list" id="gRisk"></div></section></div>'+
  '<section class="panel"><div class="ph"><h2>Tedarikçiler malı zamanında mı getiriyor?</h2></div><div class="chart" id="gOtif"></div></section>';
  el('gNew').onclick=function(){go('karneler')};
  var m=['Ara','Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas'],vals=[84,85,83,86,87,86,88,87,89,88,89,88.6];
  lineChart(el('gOtif'),m.map(function(l,i){return {l:l,v:vals[i]}}),{lo:70,hi:100,ticks:[70,80,90,100],suf:'%',target:90,targetLabel:'Hedef %90',dec:1,label:'Aylık zamanında teslim'});
  var todo=[];
  st.orders.forEach(function(o){var sn=supName(supById(o.sup),o.cat);if(o.stage===4)todo.push(['bad','!',o.id+' · kalite kontrolü bekliyor',sn+' · '+o.qty+' ton',o.id]);if(o.stage===3)todo.push(['br','↓',o.id+' · mal kabul bekliyor',o.term+' · '+o.place,o.id]);if(o.stage===6&&o.field.length===0)todo.push(['br','✓',o.id+' · saha geri bildirimi',sn+' · garanti süresinde',o.id])});
  todo.push(['warn','!','Tedarikçi C · belge süresi doluyor','ISO 9001 belgesi 45 gün içinde sona eriyor',null]);
  el('gTodo').innerHTML=todo.slice(0,4).map(function(t){return '<div class="li"><span class="ic '+t[0]+'">'+t[1]+'</span><div><b>'+esc(t[2])+'</b><span>'+esc(t[3])+'</span></div>'+(t[4]?'<button class="btn sm" data-o="'+t[4]+'">Aç</button>':'<span></span>')+'</div>'}).join('');
  el('gTodo').querySelectorAll('[data-o]').forEach(function(b){b.onclick=function(){st.selOrder=b.dataset.o;go('siparisler')}});
  el('gRisk').innerHTML=riskAlerts().filter(function(r){return r[3]}).slice(0,3).map(function(r){return '<div class="li"><span class="ic '+r[0]+'">!</span><div><b>'+esc(r[1])+'</b><span>'+esc(r[2])+'</span></div><span></span></div>'}).join('');
}

`);

// 3) üst çubuk ve marka
rep('<span class="chip"><span class="dot"></span><span id="slot">', '<span class="chip" style="display:none"><span class="dot"></span><span id="slot">');
rep('<div class="brand"><svg', '<a class="brand" href="../"><svg');
rep('<small>Üretici paneli</small></div></div>', '<small>Üretici paneli</small></div></a>');
rep('<span class="net"><span class="dot"></span>Solana ağına bağlı</span><span>Ödeme yolu: lisanslı ödeme kuruluşu (TRY)</span><span class="proto">Prototip · örnek veriler</span>', '<span class="proto">Demo · örnek veriler</span>');

// 4) ilk ziyarette dil: tarayıcı Türkçeyse Türkçe, değilse İngilizce
rep('<meta name="theme-color"', `<script>try{if(!localStorage.getItem('scLang')&&!/[?&]lang=/.test(location.search))localStorage.setItem('scLang',/^tr/i.test(navigator.language||'')?'tr':'en')}catch(e){}</script>
<meta name="theme-color"`);

// 5) stil
rep('.proto{', `a.brand{text-decoration:none}
.kpis.k3{grid-template-columns:repeat(3,minmax(0,1fr))}
.navc{display:flex;flex-direction:column;gap:2px}
.navm{margin-top:8px}.navm summary{cursor:pointer;color:var(--nav-mut);padding:8px 10px;border-radius:7px;font-size:13.5px}.navm summary:hover{background:var(--nav-act);color:#fff}
@media (max-width:900px){.navg{flex-direction:column;overflow:visible}.navc{flex-direction:row;overflow-x:auto;scrollbar-width:none}.navc::-webkit-scrollbar{display:none}.navm{margin-top:0}.navm summary{padding:6px 10px}}
@media (max-width:700px){.crumb,.user,.brand small{display:none}.top{padding-top:8px;padding-bottom:8px}.topr{margin-left:0;gap:8px;width:100%}.rolesel{margin-left:auto}}
@media (max-width:600px){.kpis.k3{grid-template-columns:1fr}}
.proto{`);

fs.writeFileSync(F, s);
console.log('sade ok');
