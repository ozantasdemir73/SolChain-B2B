// Phantom cüzdan bağlantısı ve Solana devnet'e Memo kaydı ekler.
const fs=require('fs');const f=process.argv[2];let s=fs.readFileSync(f,'utf8');
function rep(a,b){const n=s.split(a).length-1;if(n!==1){console.log('MISS',n,a.slice(0,90));process.exit(1)}s=s.replace(a,()=>b)}

// 1) Üst çubuğa cüzdan düğmesi + stil
rep(`<span class="chip"><span class="dot"></span><span id="slot">Slot –</span></span>`,
 `<span class="chip"><span class="dot"></span><span id="slot">Slot –</span></span><button type="button" class="chip walletbtn" id="walletBtn"></button>`);
rep(`.proto{`,`.walletbtn{cursor:pointer;font-weight:600;color:var(--brand);border-color:var(--brand)}.walletbtn:hover{background:var(--brand-soft)}.walletbtn.on{color:var(--ok);border-color:var(--ok);background:var(--ok-soft)}
.chainlink{color:var(--brand);text-decoration:underline;text-underline-offset:2px}.toast a{color:inherit;text-decoration:underline}.toastx{float:right;margin:-4px -6px 0 10px;background:none;border:0;color:inherit;font-size:18px;line-height:1;cursor:pointer}
.proto{`);

// 2) Zincir modülü
rep(`var TX=rng(424242);`,String.raw`var TX=rng(424242);

/* ================= Solana devnet: Phantom + Memo programı =================
   Cüzdan bağlıyken her kayıt devnet'e Memo işlemi olarak yazılır. Zincire yalnızca
   kayıt türü, sipariş numarası ve SHA-256 özeti gider; tutar ve firma bilgisi gitmez. */
var CHAIN={net:'devnet',rpc:'https://api.devnet.solana.com',memo:'Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo',program:'BTrjCZYnK6cQYCc6NoBWyvkgCNr777wFBY7NSs2sm6tj',pk:null,bal:null,queue:[],timer:null};
function b58enc(b){var d=[],s='',i,j,c,z=0;while(z<b.length&&b[z]===0)z++;for(i=z;i<b.length;i++){c=b[i];for(j=0;j<d.length;j++){c+=d[j]<<8;d[j]=c%58;c=(c/58)|0}while(c){d.push(c%58);c=(c/58)|0}}for(i=0;i<z;i++)s+='1';for(j=d.length-1;j>=0;j--)s+=B58[d[j]];return s}
function b58dec(str){var b=[],i,j,c;for(i=0;i<str.length;i++){c=B58.indexOf(str[i]);if(c<0)throw new Error('b58');for(j=0;j<b.length;j++){c+=b[j]*58;b[j]=c&255;c>>=8}while(c){b.push(c&255);c>>=8}}for(i=0;i<str.length&&str[i]==='1';i++)b.push(0);return new Uint8Array(b.reverse())}
function cu16(n){var o=[];do{var x=n&127;n>>=7;if(n)x|=128;o.push(x)}while(n);return o}
/* SolChain B2B proof programı (programs/solchain-proof): record_step(order_id, step, hash[32]).
   Anchor talimat kimliği = sha256("global:record_step") ilk 8 bayt. Hesap: imzalayan taraf. */
var RECORD_STEP=[73,169,197,19,10,159,58,199];
function u32le(n){return [n&255,(n>>8)&255,(n>>16)&255,(n>>>24)&255]}
function hexBytes(h){var o=[];for(var i=0;i<64;i+=2)o.push(parseInt(h.substr(i,2),16));return o}
function stepData(t){var enc=new TextEncoder(),o=Array.from(enc.encode(t.order)),s=Array.from(enc.encode(t.ix));
  return RECORD_STEP.concat(u32le(o.length),o,u32le(s.length),s,hexBytes(t.hashHex))}
function memoMsg(payer,blockhash,recs){var enc=new TextEncoder(),out=[1,0,1],prog=CHAIN.program||CHAIN.memo;
  out=out.concat(cu16(2),Array.from(b58dec(payer)),Array.from(b58dec(prog)),Array.from(b58dec(blockhash)),cu16(recs.length));
  recs.forEach(function(t){var d=CHAIN.program?stepData(t):Array.from(enc.encode(t.memo));out=out.concat([1],cu16(1),[0],cu16(d.length),d)});
  return new Uint8Array(out)}
function rpc(method,params){return fetch(CHAIN.rpc,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:method,params:params})}).then(function(r){return r.json()}).then(function(j){if(j.error)throw new Error(j.error.message);return j.result})}
function phantom(){var p=window.phantom&&window.phantom.solana;if(p&&p.isPhantom)return p;if(window.solana&&window.solana.isPhantom)return window.solana;return null}
function explorerTx(sig){return 'https://explorer.solana.com/tx/'+sig+'?cluster=devnet'}
function explorerAddr(a){return 'https://explorer.solana.com/address/'+a+'?cluster=devnet'}
function memoOf(t,order){var full=t.ix==='create_order'&&order.hashes&&order.hashes.terms?order.hashes.terms:sha256([t.order,t.ix,t.who,t.note,+t.time].join('|'));t.hashHex=full;return 'SolChainB2B|'+t.ix+'|'+t.order+'|'+(t.ix==='create_order'?'terms:'+full:'h:'+full.slice(0,32))}
function chainQueue(t,order){if(!CHAIN.pk)return;t.pending=true;t.memo=memoOf(t,order);CHAIN.queue.push(t);clearTimeout(CHAIN.timer);CHAIN.timer=setTimeout(chainFlush,60)}
function b64(u){var s='';for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s)}
function chainNote(s){CHAIN.status=s;CHAIN.log=(CHAIN.log||[]);CHAIN.log.unshift(fdt(new Date())+' · '+s);CHAIN.log=CHAIN.log.slice(0,8);try{console.log('[SolChain devnet] '+s)}catch(e){}var x=el('chainStatus');if(x)x.innerHTML=chainStatusHtml()}
function chainStatusHtml(){return (CHAIN.log||[]).map(function(l){return '<div>'+esc(l)+'</div>'}).join('')||'<div>Henüz devnet işlemi yok.</div>'}
function isReject(e){return e&&(e.code===4001||/reject|declin|cancel/i.test(e.message||''))}
function errText(e){return (e&&(e.message||e.toString&&e.toString()))||'bilinmeyen hata'}
/* Phantom'a gönderim: üç yol sırayla denenir (Phantom sürümleri arasında API farkı olabilir) */
function phantomSend(p,msg){var m58=b58enc(msg);
  function viaSignTx(){return p.request({method:'signTransaction',params:{message:m58}}).then(function(res){
    var sig=b58dec(res.signature),tx=new Uint8Array(1+64+msg.length);tx[0]=1;tx.set(sig,1);tx.set(msg,65);
    chainNote('İmza alındı, devnet’e gönderiliyor…');
    return rpc('sendTransaction',[b64(tx),{encoding:'base64',preflightCommitment:'confirmed'}])})}
  function viaObject(){var o={serializeMessage:function(){return msg},serialize:function(){var tx=new Uint8Array(1+64+msg.length);tx[0]=1;tx.set(msg,65);return tx},signatures:[]};return p.signAndSendTransaction(o).then(function(r){return r.signature||r})}
  function viaRequest(){return p.request({method:'signAndSendTransaction',params:{message:m58}}).then(function(res){return res.signature})}
  function quiet(e){try{console.warn('[SolChain devnet] yöntem atlandı:',errText(e))}catch(x){}}
  /* Güncel Phantom nesne yöntemini destekliyor; diğerleri eski sürümler için sessiz yedek */
  var first=typeof p.signAndSendTransaction==='function'?viaObject:viaRequest;
  return first().catch(function(e1){if(isReject(e1))throw e1;quiet(e1);
    return (first===viaObject?viaRequest():viaSignTx()).catch(function(e2){if(isReject(e2))throw e2;quiet(e2);return viaSignTx()})})}
function chainFlush(){var batch=CHAIN.queue.splice(0,6),p=phantom();if(!batch.length)return;
  if(!p||!CHAIN.pk){batch.forEach(function(t){t.pending=false});return}
  var msg;chainNote(batch.length+' kayıt hazırlanıyor…');
  rpc('getLatestBlockhash',[{commitment:'confirmed'}]).then(function(r){
    msg=memoMsg(CHAIN.pk,r.value.blockhash,batch);
    chainNote('Phantom’a imza isteği gönderildi; Phantom penceresinde “Onayla”ya basın.');
    toast('<b>Phantom’da onay bekleniyor.</b> Phantom penceresi açılmadıysa tarayıcının sağ üstündeki Phantom simgesine tıklayın.',null,0);
    return phantomSend(p,msg);
  }).then(function(sig){
    batch.forEach(function(t){t.pending=false;t.onchain=true;t.sim=t.sig;t.sig=sig});
    chainNote('Devnet’e yazıldı: '+sig.slice(0,12)+'…');
    toast('✓ Solana devnet’e yazıldı ('+batch.length+' kayıt) · <a href="'+explorerTx(sig)+'" target="_blank" rel="noopener">Explorer’da gör ↗</a>',null,0);
    render();setTimeout(chainBalance,2500);
  }).catch(function(e){
    batch.forEach(function(t){t.pending=false;t.chainErr=true});
    var m=isReject(e)?'İmza reddedildi; kayıt yalnızca simülasyonda kaldı.':'Devnet’e yazılamadı: '+errText(e).slice(0,200);
    chainNote(m);try{console.error('[SolChain devnet]',e)}catch(x){}
    toast('<b>'+esc(m)+'</b>',null,0);render();
  });
  if(CHAIN.queue.length)CHAIN.timer=setTimeout(chainFlush,400)}
function chainTest(){if(!CHAIN.pk){walletClick();return}
  st.slot+=Math.floor(60+TX()*1400);
  var t={sig:b58(TX,88),ix:'connection_test',order:'TEST-'+Date.now().toString(36).toUpperCase(),who:'Alıcı',note:'Devnet bağlantı testi',slot:st.slot,time:new Date()};
  st.txs.unshift(t);chainQueue(t,{});render()}
function chainBalance(){if(!CHAIN.pk)return;rpc('getBalance',[CHAIN.pk,{commitment:'confirmed'}]).then(function(r){CHAIN.bal=r.value/1e9;walletUi()}).catch(function(){})}
function walletUi(){var b=el('walletBtn');if(!b)return;
  if(CHAIN.pk){b.className='chip walletbtn on';b.textContent='Devnet · '+short(CHAIN.pk)+(CHAIN.bal!=null?' · '+fmt(CHAIN.bal,2)+' SOL':'');b.title='Cüzdan bağlı. Bağlantıyı kesmek için tıklayın.'}
  else{b.className='chip walletbtn';b.textContent='Cüzdanı bağla';b.title='Phantom ile Solana devnet’e bağlan'}}
function walletClick(){var p=phantom();
  if(CHAIN.pk){CHAIN.pk=null;CHAIN.bal=null;try{p&&p.disconnect()}catch(e){}walletUi();toast('Cüzdan bağlantısı kesildi; kayıtlar simülasyona döndü.');render();return}
  if(!p){toast('Phantom bulunamadı. Chrome’a Phantom eklentisini kurup sayfayı yenileyin.',null,7000);return}
  p.connect().then(function(r){CHAIN.pk=(r&&r.publicKey?r.publicKey:p.publicKey).toString();walletUi();chainBalance();
    toast('Cüzdan bağlandı: '+short(CHAIN.pk)+'. Yeni kayıtlar Solana devnet’e yazılacak.',null,6000);render()}).catch(function(e){toast('Cüzdan bağlanamadı: '+esc((e&&e.message)||'reddedildi'),null,6000)})}
`);

// 3) Her kayıt cüzdan bağlıysa kuyruğa
rep(`st.txs.unshift(t);order.log.push(t);return t}`,`st.txs.unshift(t);order.log.push(t);chainQueue(t,order);return t}`);

// 4) Bildirim: süre parametresi ve dürüst etiket (simülasyon / bekliyor / devnet)
rep(`function toast(msg,sig){`,`function sigLine(sig){var t=st.txs.filter(function(x){return x.sig===sig||x.sim===sig})[0];if(t&&t.pending)return 'Phantom’da imza bekleniyor · devnet';if(t&&t.onchain)return 'devnet tx '+t.sig.slice(0,10)+'… · zincire yazıldı';return 'tx '+sig.slice(0,10)+'…'+sig.slice(-6)+' · simülasyon'}
function toast(msg,sig,dur){`);
rep(`(sig?'<br><code>tx '+sig.slice(0,10)+'…'+sig.slice(-6)+' · zincire yazıldı</code>':'')`,`(sig?'<br><code>'+sigLine(sig)+'</code>':'')`);
rep(`st.toastT=setTimeout(function(){r.innerHTML=''},3600)}`,`if(dur!==0)st.toastT=setTimeout(function(){r.innerHTML=''},dur||3600);else{r.firstChild.insertAdjacentHTML('afterbegin','<button type="button" class="toastx" aria-label="Kapat">×</button>');r.querySelector('.toastx').onclick=function(){r.innerHTML=''}}}`);

// 5) Zincir kayıtları ekranı: durum açıklaması, imza sütununda devnet bağlantısı
rep(`<p>Firmanızla ilgili tüm Solana işlemleri. Her kayıt ilgili tarafın imzasını taşır ve sonradan değiştirilemez.</p></div><span class="chip">Program '+short(addrOf(777))+'</span></div>'+`,
 `<p>Firmanızla ilgili tüm Solana işlemleri. Her kayıt ilgili tarafın imzasını taşır ve sonradan değiştirilemez.</p></div><span class="chip">Program '+short(addrOf(777))+'</span></div>'+
   (CHAIN.pk?'<div class="callout"><b>Solana devnet’e bağlı:</b> <a class="chainlink" href="'+explorerAddr(CHAIN.pk)+'" target="_blank" rel="noopener">'+short(CHAIN.pk)+' ↗</a>. Yeni kayıtlar SolChain B2B proof programıyla gerçek devnet işlemi olarak yazılır. Zincire yalnızca kayıt türü, sipariş numarası ve SHA-256 özeti gider; tutar ve firma bilgisi gitmez.<div class="acts" style="margin-top:8px"><button type="button" class="btn sm br" id="chainTestBtn">Devnet’e test kaydı yaz</button></div><div class="foot" id="chainStatus" style="margin-top:6px">'+chainStatusHtml()+'</div></div>':'<div class="callout" style="background:var(--warn-soft)"><b style="color:var(--warn)">Simülasyon:</b> Bu listedeki kayıtlar şu an tarayıcıda üretilir. Gerçek Solana devnet kaydı için üst çubuktan <b>Cüzdanı bağla</b> ile Phantom’u bağlayın.<div class="acts" style="margin-top:8px"><button type="button" class="btn sm br" id="chainTestBtn">Cüzdanı bağla</button></div></div>')+`);
rep(`  el('vTxt').oninput=function(e){`,`  if(el('chainTestBtn'))el('chainTestBtn').onclick=chainTest;
  el('vTxt').oninput=function(e){`);
rep(`<td class="mono" style="font-size:11.5px">'+t.sig.slice(0,8)+'…'+t.sig.slice(-4)+'<br><span class="foot">slot '+fmt(t.slot)+'</span></td>`,
 `<td class="mono" style="font-size:11.5px">'+(t.onchain?'<a class="chainlink" href="'+explorerTx(t.sig)+'" target="_blank" rel="noopener">'+t.sig.slice(0,8)+'…'+t.sig.slice(-4)+' ↗</a><br><span class="pill ok">devnet</span>':t.pending?'<span class="pill warn">İmza bekleniyor</span>':t.sig.slice(0,8)+'…'+t.sig.slice(-4)+'<br><span class="foot">'+(t.chainErr?'yazılamadı · ':'')+'simülasyon</span>')+'</td>`);
// Belge doğrulama: sipariş kaydı zincirdeyse bağlantı
rep(`<div class="foot">Zincirdeki: <code class="h">'+o.hashes.terms+'</code></div>`,
 `<div class="foot">Zincirdeki: <code class="h">'+o.hashes.terms+'</code>'+(function(){var c=o.log.filter(function(t){return t.ix==='create_order'&&t.onchain})[0];return c?' · <a class="chainlink" href="'+explorerTx(c.sig)+'" target="_blank" rel="noopener">devnet kaydında gör ↗</a>':' · <span class="tag">simülasyon</span>'})()+'</div>`);

// 6) Sipariş zaman çizelgesinde devnet bağlantısı
rep(`<code>tx '+t.sig.slice(0,8)+'…</code></button>`,`<code>tx '+t.sig.slice(0,8)+'…</code></button>'+(t.onchain?' <a class="chainlink" href="'+explorerTx(t.sig)+'" target="_blank" rel="noopener">devnet ↗</a>':'')+'`);

// 7) Açılışta düğmeyi hazırla; Phantom zaten yetkiliyse sessizce bağlan
rep(`window.addEventListener('hashchange',route);`,`window.addEventListener('hashchange',route);
el('walletBtn').onclick=walletClick;walletUi();
setTimeout(function(){var p=phantom();if(p&&p.connect)p.connect({onlyIfTrusted:true}).then(function(r){CHAIN.pk=(r&&r.publicKey?r.publicKey:p.publicKey).toString();walletUi();chainBalance()}).catch(function(){})},400);`);

fs.writeFileSync(f,s);console.log('chain ok');
