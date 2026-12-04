// Build step 6 (after build.js): Supabase sign-in, company onboarding, and
// persistence of orders and order steps. Usage: node db.js F
const fs = require('fs');
const F = process.argv[2];
let h = fs.readFileSync(F, 'utf8');

const URL_ = 'https://drgzzksnpwsunvtdbxsh.supabase.co';
const KEY = 'sb_publishable_L3RfgCwle71zormnqiXJbg_8tAVhMO_'; // publishable key: safe in the browser, RLS protects data

function rep(a, b) {
  const n = h.split(a).length - 1;
  if (n !== 1) throw new Error('expected 1 match, got ' + n + ': ' + a.slice(0, 60));
  h = h.replace(a, () => b);
}

// 1) every recorded step is handed to the database layer
rep('chainQueue(t,order);return t}', 'chainQueue(t,order);if(window.scDb)window.scDb.step(t,order);return t}');

// 2) a small bridge so the database layer can read and restore app state
rep('\nroute();\n})();', `
function scRev(v){if(typeof v==='string'&&/^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d/.test(v))return new Date(v);if(Array.isArray(v))return v.map(scRev);if(v&&typeof v==='object'){for(var k in v)v[k]=scRev(v[k])}return v}
window.scApp={
 row:function(o){var s=supById(o.sup);return {order_no:o.id,supplier_name:supName(s,o.cat),category:o.cat,material:CATS[o.cat]?CATS[o.cat].mat:null,quantity:o.qty,unit:'ton',unit_price:Math.round(o.unit*100)/100,currency:'TRY',payment_term_days:Math.max(0,Math.min(365,o.vade||0)),guarantee:o.guar,incoterm:o.term||null,stage:Math.max(0,Math.min(7,o.stage||0)),terms_hash:o.hashes&&/^[0-9a-f]{64}$/.test(o.hashes.terms||'')?o.hashes.terms:null,data:JSON.parse(JSON.stringify(o))}},
 hash:function(t){return t.hashHex||sha256([t.order,t.ix,t.who,t.note,+t.time].join('|'))},
 restore:function(list){var n=0;list.forEach(function(o){if(!o||!o.id||!o.log)return;scRev(o);
   st.orders=st.orders.filter(function(x){return x.id!==o.id});st.orders.unshift(o);
   st.txs=st.txs.filter(function(t){return t.order!==o.id});o.log.forEach(function(t){st.txs.push(t)});
   var m=/(\\d+)$/.exec(o.id);if(m&&+m[1]>=st.poSeq)st.poSeq=+m[1]+1;n++});
   st.txs.sort(function(a,b){return b.time-a.time});if(n)render();return n},
 toast:function(m){toast(m)},
 wallet:function(){return !!CHAIN.pk},
 anchor:function(id,step,hex,cb){if(!CHAIN.pk)return false;var t={sig:'',ix:step,order:id,who:'',note:'',time:new Date(),fixedHash:hex,pending:true};
   chainQueue(t,{});var n=0;(function w(){if(t.pending&&n++<240)return setTimeout(w,500);if(t.onchain)cb(t.sig)})();return true},
 sectors:function(){return Object.keys(CATS).map(function(k){return {id:k,name:CATS[k].name}})},
 suppliers:function(){return SUPS.map(function(s){return {id:s.id,name:supName(s,st.kCat||'metal')}})},
 setDocs:function(list){var m={};list.forEach(function(d){(m[d.ref]=m[d.ref]||[]).push(d)});DOCS=m;render();if(st.drawer)drawSup()},
 chainOn:function(){return SC_CHAIN}};
DOCS=DOCS||{};
if(!SC_CHAIN){var wb0=el('walletBtn');if(wb0)wb0.style.display='none'}
route();
})();`);

// 2b) a document anchor writes the file's own SHA-256 on chain
rep('function memoOf(t,order){var full=t.ix===', 'function memoOf(t,order){var full=t.fixedHash?t.fixedHash:t.ix===');

// 2c) own-wallet signing (Phantom) is opt-in: ?chain=1 or the switch in the account window
rep('setTimeout(function(){var p=phantom();if(p&&p.connect)', 'setTimeout(function(){var p=phantom();if(SC_CHAIN&&p&&p.connect)');
rep('function riskOf(s){var x=SUPX[s.id],r=[];', `var SC_CHAIN=(function(){try{var q=new URLSearchParams(location.search).get('chain');if(q==='1')localStorage.setItem('scChain','1');if(q==='0')localStorage.removeItem('scChain');return localStorage.getItem('scChain')==='1'}catch(e){return false}})();
var SC_EN=(function(){try{var q=new URLSearchParams(location.search).get('lang');return (q||localStorage.getItem('scLang')||'en')!=='tr'}catch(e){return true}})();
function DL(a,b){return SC_EN?b:a}
var DOCS;
function docInfo(id){var a=(DOCS&&DOCS[id])||[];return {all:a,exp:a.filter(function(d){return d.s==='expired'}),soon:a.filter(function(d){return d.s==='verified'&&d.left!=null&&d.left<=30}),pend:a.filter(function(d){return d.s==='pending'}),ok:a.filter(function(d){return d.s==='verified'})}}
function docSection(id){var a=docInfo(id).all;if(!a.length)return '';
  return '<section class="panel"><div class="ph"><h2>'+DL('Platformda yüklenen belgeler','Documents on the platform')+'</h2></div><div class="tblw"><table><thead><tr><th>'+DL('Belge','Document')+'</th><th>'+DL('Geçerlilik','Valid until')+'</th><th>'+DL('Durum','Status')+'</th></tr></thead><tbody>'+
  a.map(function(d){var c=d.s==='verified'?'ok':d.s==='pending'?'warn':'bad';return '<tr><td>'+esc(d.l)+'<br><span class="foot">'+esc(d.iss)+'</span></td><td>'+(d.until?esc(d.until)+(d.left!=null?' · '+(d.left<0?DL((-d.left)+' gün önce doldu','expired '+(-d.left)+' days ago'):DL(d.left+' gün kaldı',d.left+' days left')):''):'–')+'</td><td><span class="pill '+c+'">'+esc(d.sl)+'</span></td></tr>'}).join('')+
  '</tbody></table></div><p class="foot">'+DL('Doğrulama: SolChain ekibi her belgeyi resmi kaynağından kontrol eder. Süresi dolan doğrulanmış belge seviyeyi askıya alır.','Verification: SolChain staff check each document at its official source. An expired verified document suspends the level.')+'</p></section>'}
function riskOf(s){var x=SUPX[s.id],r=[];
  var di=docInfo(s.id);
  di.exp.forEach(function(d){r.push(['bad',d.l+DL(': süresi doldu (platformda doğrulanmış belge)',': expired (verified on the platform)'),'belge'])});
  di.soon.forEach(function(d){r.push(['warn',d.l+DL(': süresinin dolmasına '+d.left+' gün kaldı',': expires in '+d.left+' days'),'belge'])});
  if(di.pend.length)r.push(['warn',DL(di.pend.length+' belge SolChain doğrulaması bekliyor',di.pend.length+' document(s) awaiting SolChain verification'),'belge']);`);

// 2d) documents feed the level, the supplier profile and the offer list
rep("function levelOf(s,cat){var x=SUPX[s.id],ix=idxOf(s,cat||'metal',defWeights(cat||'metal'));",
  "function levelOf(s,cat){var x=SUPX[s.id],ix=idxOf(s,cat||'metal',defWeights(cat||'metal'));if(docInfo(s.id).exp.length)return {n:'Askıda',c:'bad',d:DL('Platformda doğrulanmış bir belgenin süresi doldu; seviye askıya alındı','A verified document has expired; the level is suspended')};");
rep(`'<section class="panel"><div class="ph"><h2>Yeterlilik</h2>`, `docSection(s.id)+'<section class="panel"><div class="ph"><h2>Yeterlilik</h2>`);
rep(`Faaliyet belgesi sipariş öncesi güncellenecek</span>':'')`, `Faaliyet belgesi sipariş öncesi güncellenecek</span>':'')+(docInfo(s.id).exp.length?'<span class="pill bad">'+DL('Süresi dolmuş belge','Expired document')+'</span>':'')`);
rep('st.orders.unshift(ord);', "st.orders.unshift(ord);if(docInfo(sid).exp.length)setTimeout(function(){toast(DL('Uyarı: bu tedarikçinin süresi dolmuş doğrulanmış belgesi var. Sipariş öncesi güncel belge isteyin.','Warning: this supplier has an expired verified document. Ask for a current one before ordering.'))},900);");

// 3) sign-in UI and database layer (outside the translated app source)
const css = `<style>
.dbbtn{cursor:pointer}
.dbov{position:fixed;inset:0;background:rgba(8,13,16,.55);display:flex;align-items:center;justify-content:center;z-index:200;padding:16px}
.dbm{background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:10px;width:min(420px,100%);padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.3);font-family:var(--body)}
.dbm h2{font-family:var(--display);margin:0 0 4px;font-size:20px}
.dbm p{color:var(--muted);margin:0 0 14px;font-size:14px;line-height:1.45}
.dbm label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
.dbm input,.dbm select{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid var(--line);border-radius:6px;background:var(--raised);color:var(--fg);font:inherit}
.dbm .row{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}
.dbm .row button{flex:1}
.dbm .msg{margin-top:12px;font-size:13px;padding:8px 10px;border-radius:6px;display:none}
.dbm .msg.err{display:block;background:var(--bad-soft);color:var(--bad)}
.dbm .msg.ok{display:block;background:var(--ok-soft);color:var(--ok)}
.dbm .x{float:right;background:none;border:0;color:var(--muted);font-size:20px;cursor:pointer;line-height:1}
.dbm dl{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:14px;margin:0 0 6px}
.dbm dt{color:var(--muted)}
.dbm.wide{width:min(880px,100%);max-height:90vh;overflow:auto}
.dbm .g2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}
@media(max-width:600px){.dbm .g2{grid-template-columns:1fr}}
.dbm table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px}
.dbm th{text-align:left;color:var(--muted);font-weight:500;border-bottom:1px solid var(--line);padding:6px 6px}
.dbm td{border-bottom:1px solid var(--soft);padding:7px 6px;vertical-align:top}
.dbm .pl{display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;white-space:nowrap}
.dbm .pl.pending{background:var(--accent-soft);color:var(--accent)}
.dbm .pl.verified{background:var(--ok-soft);color:var(--ok)}
.dbm .pl.rejected,.dbm .pl.expired{background:var(--bad-soft);color:var(--bad)}
.dbm .sm{font-size:12px;color:var(--muted)}
.dbm h3{font-size:15px;margin:18px 0 4px;font-family:var(--display)}
.dbm a{color:var(--brand)}
.dbm .lnk{background:none;border:0;color:var(--brand);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.pw{position:fixed;inset:0;z-index:150;background:var(--bg);color:var(--fg);overflow:auto;font-family:var(--body)}
.pw header{position:sticky;top:0;z-index:2;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:12px 22px;background:var(--nav);color:var(--nav-fg)}
.pw header b{font-family:var(--display);font-size:17px;color:#fff}
.pw header .sp{flex:1}
.pw header button{background:var(--nav-act);color:var(--nav-fg);border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:7px 11px;font:inherit;font-size:13px;cursor:pointer}
.pw header button:hover{color:#fff}
.pw main{max-width:1120px;margin:0 auto;padding:22px}
.pw h1{font-family:var(--display);font-size:24px;margin:0 0 4px}
.pw .lead{color:var(--muted);margin:0 0 18px;font-size:14px}
.pw .card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:16px 18px;margin-bottom:16px}
.pw .card h2{font-family:var(--display);font-size:17px;margin:0 0 10px}
.pw .g4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
@media(max-width:800px){.pw .g4{grid-template-columns:1fr 1fr}}
.pw label{display:block;font-size:12px;color:var(--muted);margin:0 0 4px}
.pw input,.pw select{width:100%;box-sizing:border-box;padding:8px 9px;border:1px solid var(--line);border-radius:6px;background:var(--raised);color:var(--fg);font:inherit;font-size:14px}
.pw table{width:100%;border-collapse:collapse;font-size:13px}
.pw th{text-align:left;color:var(--muted);font-weight:500;border-bottom:1px solid var(--line);padding:7px 6px}
.pw td{border-bottom:1px solid var(--soft);padding:8px 6px;vertical-align:top}
.pw .pl{display:inline-block;padding:2px 8px;border-radius:99px;font-size:12px;white-space:nowrap;background:var(--soft);color:var(--muted)}
.pw .pl.good{background:var(--ok-soft);color:var(--ok)}.pw .pl.wait{background:var(--accent-soft);color:var(--accent)}.pw .pl.badp{background:var(--bad-soft);color:var(--bad)}
.pw .acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.pw .acts input{width:90px}
.pw .sm{font-size:12px;color:var(--muted)}
.pw .lnk{background:none;border:0;color:var(--brand);cursor:pointer;padding:0;font:inherit;text-decoration:underline}
.pw .hist{margin:8px 0 0;padding:0 0 0 16px;font-size:12px;color:var(--muted)}
.kp{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-top:8px}
@media(max-width:800px){.kp{grid-template-columns:1fr 1fr}}
.kp div{background:var(--raised);border:1px solid var(--soft);border-radius:8px;padding:8px 10px}
.kp span{display:block;font-size:11px;color:var(--muted)}.kp b{font-size:17px}
.pw .msg{display:none;margin:8px 0;padding:8px 10px;border-radius:6px;font-size:13px}.pw .msg.err{display:block;background:var(--bad-soft);color:var(--bad)}.pw .msg.ok{display:block;background:var(--ok-soft);color:var(--ok)}
.dbdemo{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:140;background:var(--accent);color:#fff;border:0;border-radius:99px;padding:9px 16px;font:inherit;font-size:13px;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.25)}
.dbm .vbox{border:1px solid var(--line);border-radius:8px;padding:12px;margin:10px 0;background:var(--raised)}
</style>`;

const js = `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js"></script>
<script>
/* SolChain B2B · Supabase: sign-in, company onboarding, saved orders and steps */
(function(){
'use strict';
var L='en';try{var q=new URLSearchParams(location.search).get('lang');L=q==='tr'||q==='en'?q:(localStorage.getItem('scLang')||'en')}catch(e){}
var T={
 en:{signin:'Sign in',acct:'Account',title:'Sign in to save your work',sub:'Your orders and every recorded step are saved to your company account. Without signing in, the demo still works but nothing is kept.',email:'Email',pass:'Password (min. 8 characters)',login:'Sign in',signup:'Create account',
  check:'Account created. Open the confirmation email we sent you, click the link, then sign in here.',
  obTitle:'Set up your company',obSub:'One time only. You become the admin of this company account.',company:'Company name',kind:'Company type',mfr:'Manufacturer (buyer)',sup:'Supplier',name:'Your full name',save:'Save',
  company_l:'Company',user_l:'User',saved_l:'Saved orders',out:'Sign out',close:'Close',
  loaded:function(n){return n+' saved order'+(n===1?'':'s')+' loaded from your account.'},
  errSave:'Could not save to the database: ',offline:'Database connection is not available right now; the demo continues without saving.',
  bad:'Email or password is wrong, or the email is not confirmed yet.',short:'Password must be at least 8 characters.',need:'Please fill in all fields.'},
 tr:{signin:'Giriş yap',acct:'Hesap',title:'Çalışmanızı kaydetmek için giriş yapın',sub:'Siparişleriniz ve kaydedilen her adım şirket hesabınıza saklanır. Giriş yapmadan da demo çalışır ama hiçbir şey kaydedilmez.',email:'E-posta',pass:'Şifre (en az 8 karakter)',login:'Giriş yap',signup:'Hesap oluştur',
  check:'Hesap oluşturuldu. Gönderdiğimiz onay e-postasını açıp bağlantıya tıklayın, sonra buradan giriş yapın.',
  obTitle:'Şirketinizi tanımlayın',obSub:'Yalnızca bir kez. Bu şirket hesabının yöneticisi siz olursunuz.',company:'Şirket adı',kind:'Şirket türü',mfr:'Üretici (alıcı)',sup:'Tedarikçi',name:'Adınız soyadınız',save:'Kaydet',
  company_l:'Şirket',user_l:'Kullanıcı',saved_l:'Kayıtlı sipariş',out:'Çıkış yap',close:'Kapat',
  loaded:function(n){return 'Hesabınızdan '+n+' kayıtlı sipariş yüklendi.'},
  errSave:'Veritabanına kaydedilemedi: ',offline:'Veritabanı bağlantısı şu an yok; demo kaydetmeden devam ediyor.',
  bad:'E-posta veya şifre hatalı ya da e-posta henüz onaylanmadı.',short:'Şifre en az 8 karakter olmalı.',need:'Lütfen tüm alanları doldurun.'}}[L==='tr'?'tr':'en'];
var D={
 en:{docs:'Documents',queue:'Verification queue',back:'Back',
  docsSub:'Certificates and reports of your company or your suppliers. You can upload them, but only SolChain staff can mark them verified, after checking the official source.',
  types:{activity_certificate:'Activity certificate (chamber)',sgk_no_debt:'SGK no-debt letter',tax_certificate:'Tax certificate',tse_certificate:'TSE certificate',iso_certificate:'ISO certificate',lab_report:'Laboratory report',accreditation:'Accreditation certificate',bank_guarantee:'Bank guarantee letter',other:'Other'},
  st:{pending:'Pending check',verified:'Verified',rejected:'Rejected',expired:'Expired'},
  methods:{edevlet_barcode:'e-Devlet barcode check',tse_query:'TSE certificate query',turkak_list:'TÜRKAK accreditation list',issuer_contact:'Confirmed with the issuer',manual:'Manual review'},
  none:'No documents yet.',add:'Upload a document',type:'Document type',ownerSel:'Whose document is it?',
  sector:'Sector',sectorPick:'Choose your sector',req:'Which requirement does it meet?',reqNone:'(not in the checklist)',
  vkn:'Company tax number (VKN, 10 digits)',saveVkn:'Save tax number',vknBad:'This is not a valid 10-digit tax number.',vknOk:'Tax number saved.',
  team:'Employees',teamSub:'Each person signs in with their own email and only does their own steps.',addM:'Add employee',role:'Role',remove:'Remove',waiting:'Invitation waiting',you:'You',
  roles:{admin:'Admin · everything',purchasing_manager:'Orders',warehouse:'Warehouse · shipping and receipt',quality:'Quality',requester:'Employee',department_manager:'Employee',purchasing_specialist:'Employee',finance_director:'Employee'},
  mSent:function(e){return 'Invitation sent to '+e+'.'},mNot:function(e,x){return 'Added, but the email could not be sent ('+x+'). Ask them to sign up with '+e+'; they will join your company.'},
  joinT:function(c){return 'Join '+c},joinS:function(c){return c+' added you as an employee.'},join:'Join',sure:'Click again to remove this person.',
  todoT:'Documents you need to upload',todoS:'Manufacturers see whether these are verified. Complete them once and they count for every buyer.',todoOk:'All required documents are verified.',todoSec:'Choose your sector first, so we can show your document list.',upl:'Upload',
  seen:'Only SolChain verification staff open your file. It is deleted once they decide; the result and a fingerprint of the file stay.',gone:'File deleted',delErr:'Decision saved, but the file could not be deleted: ',
  opened:'Opened by staff: ',
  chk:'Automatic pre-check',chkRun:'Checking…',chkSum:function(o,w,b){return o+' OK · '+w+' to look at · '+b+' problem'+(b===1?'':'s')},chkNote:'This only speeds up the review; the official source must still be checked.',
  openSrc:'Open official page',openCopy:'Copy barcode and open official page',again:'The pre-check found a problem. Click again if you still want to mark it verified.',filled:'Some fields were filled in from the document. Please check them.',
  comp:'Compliance',compSub:'Documents your sector requires. "OK" means verified by SolChain and still valid.',
  cst:{ok:'OK',missing:'Missing',pending:'Pending check',expired:'Expired',too_old:'Not recent enough'},reqd:'Required',rec:'Recommended',maxAge:function(n){return 'issued in the last '+n+' days'},
  saveSector:'Save sector',score:function(a,b){return a+' of '+b+' required documents OK'},
  sups:'My suppliers',supsSub:'Invite a supplier by email. When they sign up with that email and accept, you see their verified documents and compliance status. You never see their files.',
  inv:'Supplier email',invite:'Invite',invited:function(e){return 'Invitation saved. Your email app opens with a ready message to '+e+'; just press Send. If it does not open, use "Send invitation email" in the list.'},
  mSend:'Send invitation email',resend:'Resend email',sent:function(e){return 'Invitation email sent to '+e+'.'},sentExisting:function(e){return e+' already has an account, so a sign-in link was sent. They will see the invitation after signing in.'},notSent:function(e,x){return 'Invitation saved, but the email could not be sent ('+x+'). Use "Copy message" and send it yourself.'},linkErr:'The link could not be used: ',pwTitle:'Set your password',pwSub:'You opened an invitation link. Choose a password for your next sign-ins.',pwSubReset:'Choose a new password for your account.',forgot:'Forgot password?',resetSent:'If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.',needEmail:'Type your email address first.',pwOk:'Password saved.',pwNew:'New password (min. 8 characters)',pwSave:'Save password',mCopy:'Copy message',mCopied:'Message copied. Paste it into an email to your supplier.',
  mSubj:function(n){return n+' invites you to SolChain B2B'},
  mBody:function(n,u,e){return 'Hello,\\n\\n'+n+' would like to work with you on SolChain B2B, a platform for verified supplier documents and order records.\\n\\n1. Open '+u+'\\n2. Click "Sign in", then "Create account", using this email address: '+e+'\\n3. Confirm your email and sign in. Choose "Supplier" as company type and pick your sector.\\n4. Open "Invitations and buyers" and click "Accept".\\n5. Upload the documents listed under "Compliance".\\n\\nThank you,\\n'+n},
  lst:{invited:'Invited',active:'Connected',ended:'Ended'},end:'Remove',view:'Compliance',noSups:'No suppliers yet.',
  buyers:'Invitations and buyers',buyersSub:'Manufacturers that invited you. Accepting shares your verified documents and compliance status with them (never the files).',accept:'Accept',noBuyers:'No invitations yet.',ownCo:'Our company',chainLbl:'Sign steps with my own Solana wallet (Phantom, devnet). Advanced; customers do not need this.',issuer:'Issued by',no:'Document number',barcode:'e-Devlet barcode (if any)',issued:'Issue date',until:'Valid until',file:'File (PDF, PNG or JPG, max 10 MB)',upload:'Upload',
  open:'Open file',daysLeft:function(n){return n<0?'expired '+(-n)+' days ago':n+' days left'},own:'Own',
  uploaded:'Document uploaded. It stays "Pending check" until SolChain staff verify it.',anchored:'File fingerprint written to Solana devnet.',
  tooBig:'File must be PDF, PNG or JPG and at most 10 MB.',
  qSub:'Check each document at its official source, then record the result. The decision, the method and your name are stored.',
  qNone:'No documents are waiting.',company:'Company',method:'How did you check it?',note:'Note (optional)',verify:'Mark verified',reject:'Reject',done:'Decision saved.',
  sources:'Official sources',chain:'On-chain',hash:'SHA-256'},
 tr:{docs:'Belgeler',queue:'Doğrulama kuyruğu',back:'Geri',
  docsSub:'Şirketinizin veya tedarikçilerinizin belge ve raporları. Siz yükleyebilirsiniz; "doğrulandı" işaretini yalnızca SolChain ekibi, resmi kaynaktan kontrol ettikten sonra koyar.',
  types:{activity_certificate:'Faaliyet belgesi (oda)',sgk_no_debt:'SGK borcu yoktur yazısı',tax_certificate:'Vergi levhası',tse_certificate:'TSE belgesi',iso_certificate:'ISO belgesi',lab_report:'Laboratuvar raporu',accreditation:'Akreditasyon belgesi',bank_guarantee:'Banka teminat mektubu',other:'Diğer'},
  st:{pending:'Kontrol bekliyor',verified:'Doğrulandı',rejected:'Reddedildi',expired:'Süresi doldu'},
  methods:{edevlet_barcode:'e-Devlet barkod doğrulama',tse_query:'TSE belge sorgulama',turkak_list:'TÜRKAK akreditasyon listesi',issuer_contact:'Belgeyi veren kurumla teyit',manual:'Elle inceleme'},
  none:'Henüz belge yok.',add:'Belge yükle',type:'Belge türü',ownerSel:'Belge kime ait?',
  sector:'Sektör',sectorPick:'Sektörünüzü seçin',req:'Hangi şartı karşılıyor?',reqNone:'(kontrol listesinde yok)',
  vkn:'Şirket vergi numarası (VKN, 10 hane)',saveVkn:'Vergi numarasını kaydet',vknBad:'Geçerli bir 10 haneli vergi numarası değil.',vknOk:'Vergi numarası kaydedildi.',
  team:'Çalışanlar',teamSub:'Herkes kendi e-postasıyla girer ve yalnızca kendi adımlarını yapar.',addM:'Çalışan ekle',role:'Görev',remove:'Çıkar',waiting:'Davet bekliyor',you:'Siz',
  roles:{admin:'Yönetici · her şey',purchasing_manager:'Siparişler',warehouse:'Depo · sevk ve teslim',quality:'Kalite',requester:'Çalışan',department_manager:'Çalışan',purchasing_specialist:'Çalışan',finance_director:'Çalışan'},
  mSent:function(e){return 'Davet gönderildi: '+e},mNot:function(e,x){return 'Eklendi ama e-posta gönderilemedi ('+x+'). '+e+' ile kaydolmasını isteyin; şirketinize katılacak.'},
  joinT:function(c){return c+' ekibine katılın'},joinS:function(c){return c+' sizi çalışan olarak ekledi.'},join:'Katıl',sure:'Bu kişiyi çıkarmak için tekrar tıklayın.',
  todoT:'Yüklemeniz gereken belgeler',todoS:'Üreticiler bunların doğrulanıp doğrulanmadığını görür. Bir kez tamamlayın, bütün alıcılar için geçerli olsun.',todoOk:'Zorunlu belgelerin tamamı doğrulandı.',todoSec:'Belge listenizi gösterebilmemiz için önce sektörünüzü seçin.',upl:'Yükle',
  seen:'Dosyanızı yalnızca SolChain doğrulama yetkilisi açar. Karar verilince dosya silinir; sonuç ve dosyanın parmak izi kalır.',gone:'Dosya silindi',delErr:'Karar kaydedildi ama dosya silinemedi: ',
  opened:'Yetkili açtı: ',
  chk:'Otomatik ön kontrol',chkRun:'Kontrol ediliyor…',chkSum:function(o,w,b){return o+' uygun · '+w+' bakılacak · '+b+' sorun'},chkNote:'Bu yalnızca incelemeyi hızlandırır; resmî kaynaktan kontrol yine gerekir.',
  openSrc:'Resmî sayfayı aç',openCopy:'Barkodu kopyala ve resmî sayfayı aç',again:'Ön kontrolde sorun çıktı. Yine de doğrulamak istiyorsanız tekrar tıklayın.',filled:'Bazı alanlar belgeden okunarak dolduruldu. Lütfen kontrol edin.',
  comp:'Belge uyumu',compSub:'Sektörünüzün istediği belgeler. "Tamam", SolChain tarafından doğrulanmış ve süresi geçmemiş demektir.',
  cst:{ok:'Tamam',missing:'Eksik',pending:'Kontrol bekliyor',expired:'Süresi doldu',too_old:'Güncel değil'},reqd:'Zorunlu',rec:'Önerilen',maxAge:function(n){return 'son '+n+' gün içinde alınmış'},
  saveSector:'Sektörü kaydet',score:function(a,b){return b+' zorunlu belgeden '+a+' tamam'},
  sups:'Tedarikçilerim',supsSub:'Tedarikçinizi e-postasıyla davet edin. O e-postayla kaydolup daveti kabul edince doğrulanmış belgelerini ve uyum durumunu görürsünüz. Dosyalarını göremezsiniz.',
  inv:'Tedarikçi e-postası',invite:'Davet et',invited:function(e){return 'Davet kaydedildi. E-posta programınız '+e+' adresine hazır bir mesajla açılıyor; sadece Gönder’e basın. Açılmazsa listedeki "Davet e-postasını gönder"i kullanın.'},
  mSend:'Davet e-postasını gönder',resend:'E-postayı tekrar gönder',sent:function(e){return 'Davet e-postası gönderildi: '+e},sentExisting:function(e){return e+' adresinin zaten hesabı var; giriş bağlantısı gönderildi. Giriş yapınca daveti görecek.'},notSent:function(e,x){return 'Davet kaydedildi ama e-posta gönderilemedi ('+x+'). "Mesajı kopyala" ile kendiniz gönderebilirsiniz.'},linkErr:'Bağlantı kullanılamadı: ',pwTitle:'Şifrenizi belirleyin',pwSub:'Bir davet bağlantısıyla geldiniz. Sonraki girişleriniz için bir şifre seçin.',pwSubReset:'Hesabınız için yeni bir şifre seçin.',forgot:'Şifremi unuttum',resetSent:'Bu e-postayla bir hesap varsa şifre sıfırlama bağlantısı gönderildi. Gelen kutunuza ve spam klasörüne bakın.',needEmail:'Önce e-posta adresinizi yazın.',pwOk:'Şifre kaydedildi.',pwNew:'Yeni şifre (en az 8 karakter)',pwSave:'Şifreyi kaydet',mCopy:'Mesajı kopyala',mCopied:'Mesaj kopyalandı. Tedarikçinize göndereceğiniz e-postaya yapıştırın.',
  mSubj:function(n){return n+' sizi SolChain B2B’ye davet ediyor'},
  mBody:function(n,u,e){return 'Merhaba,\\n\\n'+n+' sizinle SolChain B2B üzerinden çalışmak istiyor. SolChain B2B, doğrulanmış tedarikçi belgeleri ve sipariş kayıtları için bir platformdur.\\n\\n1. '+u+' adresini açın.\\n2. "Giriş yap" ve ardından "Hesap oluştur"a tıklayın. Bu e-posta adresini kullanın: '+e+'\\n3. E-postanızı onaylayıp giriş yapın. Şirket türü olarak "Tedarikçi"yi ve sektörünüzü seçin.\\n4. "Davetler ve alıcılar" bölümünü açıp "Kabul et"e tıklayın.\\n5. "Belge uyumu" altında listelenen belgeleri yükleyin.\\n\\nTeşekkürler,\\n'+n},
  lst:{invited:'Davet edildi',active:'Bağlı',ended:'Sonlandı'},end:'Kaldır',view:'Uyum',noSups:'Henüz tedarikçi yok.',
  buyers:'Davetler ve alıcılar',buyersSub:'Sizi davet eden üreticiler. Kabul ederseniz doğrulanmış belgeleriniz ve uyum durumunuz onlarla paylaşılır (dosyalar asla paylaşılmaz).',accept:'Kabul et',noBuyers:'Henüz davet yok.',ownCo:'Kendi şirketimiz',chainLbl:'Adımları kendi Solana cüzdanımla imzala (Phantom, devnet). İleri seviye; müşterilerin buna ihtiyacı yok.',issuer:'Veren kurum',no:'Belge numarası',barcode:'e-Devlet barkodu (varsa)',issued:'Veriliş tarihi',until:'Geçerlilik sonu',file:'Dosya (PDF, PNG veya JPG, en fazla 10 MB)',upload:'Yükle',
  open:'Dosyayı aç',daysLeft:function(n){return n<0?(-n)+' gün önce doldu':n+' gün kaldı'},own:'Kendi',
  uploaded:'Belge yüklendi. SolChain ekibi doğrulayana kadar "Kontrol bekliyor" görünür.',anchored:'Dosyanın parmak izi Solana devnet\\'e yazıldı.',
  tooBig:'Dosya PDF, PNG veya JPG olmalı ve 10 MB\\'ı geçmemeli.',
  qSub:'Her belgeyi resmi kaynağından kontrol edin, sonra sonucu kaydedin. Karar, yöntem ve adınız saklanır.',
  qNone:'Bekleyen belge yok.',company:'Şirket',method:'Nasıl kontrol ettiniz?',note:'Not (isteğe bağlı)',verify:'Doğrulandı olarak işaretle',reject:'Reddet',done:'Karar kaydedildi.',
  sources:'Resmi kaynaklar',chain:'Zincir',hash:'SHA-256'}}[L==='tr'?'tr':'en'];
var SRC=[['e-Devlet','https://www.turkiye.gov.tr/belge-dogrulama'],['TSE','https://www.tse.org.tr'],['TÜRKAK','https://www.turkak.org.tr']];
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function toast(m){if(window.scApp)window.scApp.toast(m)}

var db=null,user=null,prof=null,company=null,ready=false,saved=0,ids={},chains={};
var btn=document.createElement('button');btn.type='button';btn.className='chip dbbtn';btn.id='dbBtn';btn.textContent=T.signin;
var wb=document.getElementById('walletBtn');if(wb&&wb.parentNode)wb.parentNode.insertBefore(btn,wb);
btn.onclick=function(){open()};
function ui(){btn.textContent=user?(company?company.name:user.email):T.signin;btn.title=user?(user.email||''):''}

if(!window.supabase||!window.supabase.createClient){btn.onclick=function(){toast(T.offline)};return}
db=window.supabase.createClient('${URL_}','${KEY}',{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
var NEEDPW=false,RESET=false;
try{var u0=new URL(location.href);if(u0.searchParams.get('reset')==='1'){RESET=true;NEEDPW=true;u0.searchParams.delete('reset');history.replaceState(null,'',u0.pathname+u0.search+u0.hash)}}catch(e){}
(function(){var h=location.hash||'';if(h.indexOf('access_token=')<0&&h.indexOf('error_description=')<0)return;
  var p=new URLSearchParams(h.slice(1));history.replaceState(null,'',location.pathname+location.search);
  if(p.get('error_description')){setTimeout(function(){toast(D.linkErr+p.get('error_description'))},900);return}
  if(p.get('type')==='invite'||p.get('type')==='recovery')NEEDPW=true;if(p.get('type')==='recovery')RESET=true;
  db.auth.setSession({access_token:p.get('access_token'),refresh_token:p.get('refresh_token')}).catch(function(e){console.error('[SolChain db]',e)})})();
function invitedBy(){return user&&user.user_metadata&&user.user_metadata.invited_by||''}
function fnRes(r){if(!r.error){if(r.data&&r.data.error)throw new Error(r.data.error);return r.data}
  var c=r.error.context;if(c&&typeof c.json==='function')return c.json().then(function(j){throw new Error(j&&j.error||r.error.message)},function(){throw r.error});throw r.error}

function loadProfile(){
  return db.from('profiles').select('id,full_name,role,company_id').eq('id',user.id).maybeSingle().then(function(r){
    if(r.error)throw r.error;prof=r.data;if(!prof){company=null;return null}
    return db.from('companies').select('id,name,kind,sector,tax_id').eq('id',prof.company_id).single().then(function(c){if(c.error)throw c.error;company=c.data;return prof})})}
function loadOrders(){if(!SAVE_DEMO)return Promise.resolve();
  return db.from('orders').select('id,order_no,data').not('data','is',null).order('created_at',{ascending:true}).then(function(r){
    if(r.error)throw r.error;ids={};r.data.forEach(function(x){ids[x.order_no]=x.id});saved=r.data.length;
    var n=window.scApp?window.scApp.restore(r.data.map(function(x){return x.data})):0;if(n)toast(T.loaded(n))})}
var MINV;
function start(session){
  user=session?session.user:null;ready=false;prof=null;company=null;MINV=undefined;ids={};ui();
  if(!user)return;
  loadProfile().then(function(p){ui();if(!p||NEEDPW){open();if(!p)return}ready=true;db.rpc('is_platform_admin').then(function(r){admin=!r.error&&r.data===true;autoWs()});supDocs();return loadOrders()}).catch(function(e){console.error('[SolChain db]',e)})}

var last=null,GIRIS=false;
/* ?giris=1 (landing page): open the sign-in window, or the workspace when already signed in */
try{var u1=new URL(location.href);if(u1.searchParams.get('giris')==='1'){GIRIS=true;localStorage.removeItem('scDemo');u1.searchParams.delete('giris');history.replaceState(null,'',u1.pathname+u1.search+u1.hash)}}catch(e){}
function autoWs(){var d=false;try{d=localStorage.getItem('scDemo')==='1'}catch(e){}if(d)demoChip();else showWs()}
db.auth.onAuthStateChange(function(ev,session){if(ev==='INITIAL_SESSION'&&!session&&GIRIS){GIRIS=false;setTimeout(open,0)}var id=session&&session.user?session.user.id:null;if(ev==='PASSWORD_RECOVERY'){NEEDPW=true;RESET=true;if(id&&id===last){setTimeout(open,0);return}}if(id===last&&ev!=='SIGNED_OUT')return;last=id;setTimeout(function(){start(session)},0)});
try{var u=new URL(location.href);if(u.searchParams.has('code')){setTimeout(function(){u.searchParams.delete('code');history.replaceState(null,'',u.toString())},1500)}}catch(e){}

function saveOrder(o){
  var row=window.scApp.row(o);row.company_id=company.id;
  return db.from('orders').upsert(row,{onConflict:'company_id,order_no'}).select('id').single().then(function(r){
    if(r.error)throw r.error;if(!ids[o.id])saved++;ids[o.id]=r.data.id;return r.data.id})}
function waitChain(t){return new Promise(function(res){var n=0;(function w(){if(!t.pending||n++>240)return res();setTimeout(w,500)})()})}
function insertStep(oid,t){
  return db.from('order_steps').insert({order_id:oid,company_id:company.id,step:String(t.ix).slice(0,48),note:t.note||null,signer:t.who||null,
    record_hash:window.scApp.hash(t),tx_signature:t.sig||null,network:t.onchain?'devnet':'simulation'}).then(function(r){if(r.error)throw r.error})}
var SAVE_DEMO=false;
window.scDb={step:function(t,o){
  if(!SAVE_DEMO||!ready||!company)return;
  var p=(chains[o.id]||Promise.resolve()).then(function(){return new Promise(function(r){setTimeout(r,300)})}).then(function(){return saveOrder(o)});
  chains[o.id]=p.catch(function(){});
  p.then(function(oid){return waitChain(t).then(function(){return insertStep(oid,t)})}).catch(function(e){console.error('[SolChain db]',e);toast(T.errSave+esc(e.message||e))})}};

/* ---- modal ---- */
var ov=null;
function close(){if(ov){ov.remove();ov=null}if(pw&&company)refreshWs()}
function shell(inner){close();ov=document.createElement('div');ov.className='dbov';ov.innerHTML='<div class="dbm" role="dialog" aria-modal="true"><button class="x" aria-label="'+T.close+'">×</button>'+inner+'<div class="msg" id="dbMsg"></div></div>';
  document.body.appendChild(ov);ov.querySelector('.x').onclick=close;ov.onclick=function(e){if(e.target===ov)close()};
  var f=ov.querySelector('input');if(f)f.focus()}
function msg(t,ok){var m=document.getElementById('dbMsg');if(m){m.className='msg '+(ok?'ok':'err');m.textContent=t}}
function busy(b){if(ov)ov.querySelectorAll('button').forEach(function(x){x.disabled=b})}
function v(id){var e=document.getElementById(id);return e?e.value.trim():''}
function open(){
  if(!user){
    shell('<h2>'+T.title+'</h2><p>'+T.sub+'</p><form id="dbF"><label for="dbE">'+T.email+'</label><input id="dbE" type="email" autocomplete="email" required>'+
      '<label for="dbP">'+T.pass+'</label><input id="dbP" type="password" autocomplete="current-password" minlength="8" required>'+
      '<div class="row"><button class="btn br" type="submit">'+T.login+'</button><button class="btn" type="button" id="dbUp">'+T.signup+'</button></div><p style="margin:12px 0 0;font-size:13px"><button class="lnk" type="button" id="dbFg">'+D.forgot+'</button></p></form>');
    document.getElementById('dbF').onsubmit=function(e){e.preventDefault();var em=v('dbE'),pw=document.getElementById('dbP').value;if(!em||!pw)return msg(T.need);
      busy(true);db.auth.signInWithPassword({email:em,password:pw}).then(function(r){busy(false);if(r.error)return msg(T.bad);close()})};
    document.getElementById('dbFg').onclick=function(){var em=v('dbE');if(!em)return msg(D.needEmail);busy(true);db.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname+'?reset=1'}).then(function(r){busy(false);if(r.error)return msg(r.error.message);msg(D.resetSent,true)})};
    document.getElementById('dbUp').onclick=function(){var em=v('dbE'),pw=document.getElementById('dbP').value;if(!em||!pw)return msg(T.need);if(pw.length<8)return msg(T.short);
      busy(true);db.auth.signUp({email:em,password:pw,options:{emailRedirectTo:location.origin+location.pathname}}).then(function(r){busy(false);if(r.error)return msg(r.error.message);msg(T.check,true)})};
    return}
  if(NEEDPW){
    shell('<h2>'+D.pwTitle+'</h2><p>'+(RESET?D.pwSubReset:D.pwSub)+'</p><form id="dbPw"><label for="dbPn">'+D.pwNew+'</label><input id="dbPn" type="password" autocomplete="new-password" minlength="8" required>'+
      '<div class="row"><button class="btn br" type="submit">'+D.pwSave+'</button></div></form>');
    document.getElementById('dbPw').onsubmit=function(e){e.preventDefault();var pw=document.getElementById('dbPn').value;if(pw.length<8)return msg(T.short);busy(true);
      db.auth.updateUser({password:pw}).then(function(r){busy(false);if(r.error)return msg(r.error.message);NEEDPW=false;RESET=false;toast(D.pwOk);if(prof){close();autoWs()}else open()})};
    return}
  if(!prof&&MINV===undefined){db.rpc('pending_member_invite').then(function(r){MINV=r.data&&r.data[0]||null;open()});return}
  if(!prof&&MINV){
    shell('<h2>'+esc(D.joinT(MINV.company))+'</h2><p>'+esc(D.joinS(MINV.company))+' '+esc(D.roles[MINV.role]||'')+'</p><form id="dbJ"><label for="dbN">'+T.name+'</label><input id="dbN" maxlength="80" minlength="2" autocomplete="name" required>'+
      '<div class="row"><button class="btn br" type="submit">'+D.join+'</button><button class="btn" type="button" id="dbOut">'+T.out+'</button></div></form>');
    document.getElementById('dbOut').onclick=function(){db.auth.signOut();close()};
    document.getElementById('dbJ').onsubmit=function(e){e.preventDefault();busy(true);db.rpc('accept_member_invite',{p_name:v('dbN')}).then(function(r){if(r.error)throw r.error;return loadProfile()})
      .then(function(){ui();ready=true;close();autoWs()}).catch(function(e){busy(false);msg(e.message||String(e))})};
    return}
  if(!prof){
    shell('<h2>'+T.obTitle+'</h2><p>'+T.obSub+'</p><form id="dbO"><label for="dbC">'+T.company+'</label><input id="dbC" maxlength="120" required>'+
      '<label for="dbK">'+T.kind+'</label><select id="dbK"><option value="manufacturer">'+T.mfr+'</option><option value="supplier"'+(invitedBy()?' selected':'')+'>'+T.sup+'</option></select>'+
      '<label for="dbSe">'+D.sector+'</label><select id="dbSe" required>'+sectorOpts(null)+'</select>'+'<label for="dbN">'+T.name+'</label><input id="dbN" maxlength="80" autocomplete="name" required>'+
      '<div class="row"><button class="btn br" type="submit">'+T.save+'</button><button class="btn" type="button" id="dbOut">'+T.out+'</button></div></form>');
    document.getElementById('dbOut').onclick=function(){db.auth.signOut();close()};
    document.getElementById('dbO').onsubmit=function(e){e.preventDefault();var c=v('dbC'),n=v('dbN');if(c.length<2||n.length<2)return msg(T.need);
      busy(true);db.rpc('create_company_and_profile',{p_company:c,p_kind:v('dbK'),p_full_name:n,p_role:'admin'}).then(function(r){
        if(r.error){busy(false);return msg(r.error.message)}
        var se=v('dbSe');return (se?db.from('companies').update({sector:se}).eq('id',r.data):Promise.resolve()).then(function(){return loadProfile()}).then(function(){ui();ready=true;close();autoWs();if(invitedBy())buyers();return loadOrders()})}).catch(function(e){busy(false);msg(e.message||String(e))})};
    return}
  shell('<h2>'+T.acct+'</h2><dl><dt>'+T.company_l+'</dt><dd>'+esc(company&&company.name)+'</dd><dt>'+T.user_l+'</dt><dd>'+esc(prof.full_name)+' · '+esc(user.email)+'</dd></dl>'+
    '<div class="row"><button class="btn br" type="button" id="dbWs">'+W.title+'</button>'+(prof.role==='admin'?'<button class="btn br" type="button" id="dbTm">'+D.team+'</button>':'')+'</div><div class="row"><button class="btn br" type="button" id="dbDocs">'+D.docs+'</button><button class="btn br" type="button" id="dbComp">'+D.comp+'</button></div>'+
    '<div class="row">'+(company.kind==='supplier'?'<button class="btn br" type="button" id="dbBuy">'+D.buyers+'</button>':'<button class="btn br" type="button" id="dbSup">'+D.sups+'</button>')+(admin?'<button class="btn br" type="button" id="dbQ">'+D.queue+'</button>':'')+'</div>'+
    '<label style="display:flex;gap:8px;align-items:flex-start;margin-top:14px"><input type="checkbox" id="dbCh" style="width:auto;margin-top:3px"'+(window.scApp&&window.scApp.chainOn()?' checked':'')+'><span>'+D.chainLbl+'</span></label>'+'<div class="row"><button class="btn" type="button" id="dbOut">'+T.out+'</button><button class="btn" type="button" id="dbCl">'+T.close+'</button></div>');
  document.getElementById('dbOut').onclick=function(){db.auth.signOut().then(function(){location.reload()})};
  if(prof.role==='admin')document.getElementById('dbTm').onclick=team;document.getElementById('dbWs').onclick=function(){close();showWs()};document.getElementById('dbDocs').onclick=docs;document.getElementById('dbComp').onclick=function(){compliance(company.id,company.name,true)};if(document.getElementById('dbBuy'))document.getElementById('dbBuy').onclick=buyers;if(document.getElementById('dbSup'))document.getElementById('dbSup').onclick=suppliersWin;document.getElementById('dbCh').onchange=function(e){try{if(e.target.checked)localStorage.setItem('scChain','1');else localStorage.removeItem('scChain')}catch(x){}var u=new URL(location.href);u.searchParams.delete('chain');location.href=u.toString()};
  if(admin){document.getElementById('dbQ').onclick=queue;walletInfo()}
  document.getElementById('dbCl').onclick=close}

/* ---- pilot workspace: real orders, steps and scorecards ---- */
var W={
 en:{title:'Pilot workspace',lead:'Only your real data. The demo with sample suppliers is kept apart.',demo:'Open demo',back:'Back to pilot workspace',demoChip:'Demo · sample data — back to pilot workspace',acct:'Account',
  newOrder:'New order',supplier:'Supplier',buyer:'Buyer',orderNo:'Order no.',material:'Material',qty:'Quantity',unit:'Unit',price:'Unit price (TRY)',due:'Promised delivery',note:'Note',create:'Create order',
  noLinked:'Connect a supplier first: Account → My suppliers.',orders:'Orders',noOrders:'No orders yet.',created:'Order created and sent to the supplier.',
  st:{created:'Created',sent:'Waiting for supplier',confirmed:'Confirmed',rejected:'Rejected',shipped:'Shipped',received:'Received',accepted:'Accepted',disputed:'Disputed',cancelled:'Cancelled',paid:'Payment received',pay_disputed:'Payment record disputed'},
  payDays:'Payment term (days)',term:function(n){return 'payment in '+n+' days'},payDue:'Payment due: ',payLate:'Payment overdue: ',payOk:'Paid: ',payObj:'Payment record disputed',paidB:'Payment received',payDis:'Object to payment record',
  myBuyer:'Our scorecard',myBuyerSub:'This is what your suppliers see about you.',buyerCards:'Manufacturer scorecards',buyerCardsSub:'Are their company documents verified, and do they pay on time? With fewer than 3 payments the score is not shown.',
  cDocs:'Company documents',cPay:'Paid on time',cLate:'Avg. delay',cOver:'Overdue',cObj:'Quality objections',cPObj:function(n){return n+' payment record(s) disputed'},days:' days',noBuy:'No connected manufacturers yet.',
  confirm:'Confirm',reject:'Reject',ship:'Mark shipped',receive:'Record receipt',recvQty:'Received',recvDate:'Date',accept:'Accept quality',dispute:'Dispute',cancel:'Cancel',history:'History',saved:'Step recorded.',
  cards:'Supplier scorecards',myCard:'My scorecard',cardsSub:'Calculated only from real orders on SolChain, across all buyers. With fewer than 3 deliveries the score is not shown.',
  otif:'On time & in full',quality:'Quality acceptance',confH:'Avg. confirmation',docs:'Required documents',dels:'Deliveries',notEnough:'Not enough data yet',h:' h',noSup:'No connected suppliers yet.',
  hashT:'Record hash (SHA-256)',okRec:'✓ unchanged',badRec:'✕ This record was changed later!',onChain:'on Solana ↗',wl:'SolChain’s Solana wallet (devnet): '},
 tr:{title:'Pilot alanı',lead:'Yalnızca gerçek verileriniz. Örnek tedarikçili demo ayrı tutulur.',demo:'Demoyu aç',back:'Pilot alanına dön',demoChip:'Demo · örnek veri — Pilot alanına dön',acct:'Hesap',
  newOrder:'Yeni sipariş',supplier:'Tedarikçi',buyer:'Alıcı',orderNo:'Sipariş no.',material:'Malzeme',qty:'Miktar',unit:'Birim',price:'Birim fiyat (TL)',due:'Söz verilen teslim',note:'Not',create:'Siparişi oluştur',
  noLinked:'Önce bir tedarikçi bağlayın: Hesap → Tedarikçilerim.',orders:'Siparişler',noOrders:'Henüz sipariş yok.',created:'Sipariş oluşturuldu ve tedarikçiye gönderildi.',
  st:{created:'Oluşturuldu',sent:'Tedarikçi onayı bekleniyor',confirmed:'Onaylandı',rejected:'Reddedildi',shipped:'Sevk edildi',received:'Teslim alındı',accepted:'Kabul edildi',disputed:'İtiraz edildi',cancelled:'İptal edildi',paid:'Ödeme alındı',pay_disputed:'Ödeme kaydına itiraz edildi'},
  payDays:'Ödeme vadesi (gün)',term:function(n){return n+' gün vade'},payDue:'Son ödeme: ',payLate:'Ödeme gecikti: ',payOk:'Ödendi: ',payObj:'Ödeme kaydı itirazlı',paidB:'Ödeme alındı',payDis:'Ödeme kaydına itiraz et',
  myBuyer:'Firmamızın karnesi',myBuyerSub:'Tedarikçileriniz sizi böyle görür.',buyerCards:'Üretici karneleri',buyerCardsSub:'Firma belgeleri doğrulanmış mı, ödemesini zamanında yapıyor mu? 3’ten az ödemede puan gösterilmez.',
  cDocs:'Firma belgeleri',cPay:'Zamanında ödeme',cLate:'Ort. gecikme',cOver:'Vadesi geçen',cObj:'Kalite itirazı',cPObj:function(n){return n+' ödeme kaydı itirazlı'},days:' gün',noBuy:'Henüz bağlı üretici yok.',
  confirm:'Onayla',reject:'Reddet',ship:'Sevk edildi',receive:'Teslim alındı',recvQty:'Gelen',recvDate:'Tarih',accept:'Kaliteyi kabul et',dispute:'İtiraz et',cancel:'İptal et',history:'Geçmiş',saved:'Adım kaydedildi.',
  cards:'Tedarikçi karneleri',myCard:'Karnem',cardsSub:'Yalnızca SolChain’deki gerçek siparişlerden, tüm alıcılar üzerinden hesaplanır. 3’ten az teslimatta puan gösterilmez.',
  otif:'Zamanında ve tam',quality:'Kalite kabulü',confH:'Ort. onay süresi',docs:'Zorunlu belgeler',dels:'Teslimat',notEnough:'Henüz yeterli veri yok',h:' sa',noSup:'Henüz bağlı tedarikçi yok.',
  hashT:'Kayıt özeti (SHA-256)',okRec:'✓ değişmemiş',badRec:'✕ Bu kayıt sonradan değiştirilmiş!',onChain:'Solana’da ↗',wl:'SolChain’in Solana cüzdanı (devnet): '}}[L==='tr'?'tr':'en'];
var pw=null,chip=null,LINKS=[];
function nf(x,d){return x==null?'–':Number(x).toLocaleString(L==='tr'?'tr-TR':'en-US',{maximumFractionDigits:d==null?2:d})}
function stCls(s){return s==='accepted'?'good':s==='rejected'||s==='disputed'||s==='cancelled'?'badp':s==='sent'||s==='received'?'wait':''}
function pmsg(t,ok){var m=document.getElementById('pwMsg');if(m){m.className='msg '+(ok?'ok':'err');m.textContent=t;if(ok)setTimeout(function(){if(m.textContent===t)m.className='msg'},4000)}}
function demoChip(){if(pw){pw.remove();pw=null}if(chip)return;chip=document.createElement('button');chip.className='dbdemo';chip.type='button';chip.textContent=W.demoChip;
  chip.onclick=function(){try{localStorage.removeItem('scDemo')}catch(e){}chip.remove();chip=null;showWs()};document.body.appendChild(chip)}
function showWs(){
  if(!company)return;if(chip){chip.remove();chip=null}
  var buyer=company.kind!=='supplier';
  if(!pw){pw=document.createElement('div');pw.className='pw';document.body.appendChild(pw)}
  pw.innerHTML='<header><b>SolChain B2B</b><span>· '+esc(W.title)+'</span><span class="sp"></span><span>'+esc(company.name)+'</span>'+
    '<button type="button" id="pwDocs">'+D.docs+'</button><button type="button" id="pwComp">'+D.comp+'</button>'+
    (buyer?'<button type="button" id="pwSup">'+D.sups+'</button>':'<button type="button" id="pwBuy">'+D.buyers+'</button>')+
    (admin?'<button type="button" id="pwQ">'+D.queue+'</button>':'')+'<button type="button" id="pwDemo">'+W.demo+'</button><button type="button" id="pwAcct">'+W.acct+'</button></header>'+
    '<main><h1>'+esc(W.title)+'</h1><p class="lead">'+esc(W.lead)+'</p><div class="msg" id="pwMsg"></div>'+
    (buyer?'':'<section class="card" id="pwTodo" hidden></section>')+
    (buyer&&can('created')?'<section class="card"><h2>'+W.newOrder+'</h2><div id="pwNew" class="sm">…</div></section>':'')+
    '<section class="card"><h2>'+W.orders+'</h2><div id="pwOrders" class="sm">…</div></section>'+
    '<section class="card"><h2>'+(buyer?W.cards:W.myCard)+'</h2><p class="sm" style="margin:0 0 6px">'+W.cardsSub+'</p><div id="pwCards" class="sm">…</div></section>'+
    '<section class="card"><h2>'+(buyer?W.myBuyer:W.buyerCards)+'</h2><p class="sm" style="margin:0 0 6px">'+(buyer?W.myBuyerSub:W.buyerCardsSub)+'</p><div id="pwBC" class="sm">…</div></section></main>';
  document.getElementById('pwDocs').onclick=docs;
  document.getElementById('pwComp').onclick=function(){compliance(company.id,company.name,true)};
  if(buyer)document.getElementById('pwSup').onclick=suppliersWin;else document.getElementById('pwBuy').onclick=buyers;
  if(admin)document.getElementById('pwQ').onclick=queue;
  document.getElementById('pwAcct').onclick=open;
  document.getElementById('pwDemo').onclick=function(){try{localStorage.setItem('scDemo','1')}catch(e){}demoChip()};
  refreshWs()}
/* same rules as role_may() in the database */
function can(k){var r=prof&&prof.role;return r==='admin'||(/^(created|cancelled|confirmed|rejected|paid|pay_disputed)$/.test(k)?r==='purchasing_manager':/^(shipped|received)$/.test(k)?r==='purchasing_manager'||r==='warehouse':r==='quality')}
function notify(id){db.functions.invoke('notify',{body:{order:id}}).then(fnRes).then(function(d){if(d.error)throw new Error(d.error)}).catch(function(e){console.warn('[SolChain] notify',e.message||e)})}
function todo(){
  var box=document.getElementById('pwTodo');if(!box)return;box.hidden=false;
  if(!company.sector){box.innerHTML='<h2>'+D.todoT+'</h2><p class="sm">'+D.todoSec+'</p><button class="btn br" type="button">'+D.sectorPick+'</button>';box.querySelector('button').onclick=function(){compliance(company.id,company.name,true)};return}
  db.rpc('company_compliance',{p_company:company.id}).then(function(r){if(r.error){box.hidden=true;return console.error('[SolChain db]',r.error)}
    var req=r.data.filter(function(x){return x.required}),left=req.filter(function(x){return x.state!=='ok'});
    if(!left.length){box.innerHTML='<span class="pl good">✓ '+D.todoOk+'</span>';return}
    box.innerHTML='<h2>'+D.todoT+' · '+(req.length-left.length)+'/'+req.length+'</h2><p class="sm" style="margin:0 0 6px">'+D.todoS+'</p><table><tbody>'+left.map(function(x){
      return '<tr><td><b>'+esc(reqName(x))+'</b>'+(x.max_age_days?'<br><span class="sm">'+D.maxAge(x.max_age_days)+'</span>':'')+'</td><td><span class="pl '+(x.state==='pending'?'wait':'badp')+'">'+esc(D.cst[x.state]||x.state)+'</span></td><td style="text-align:right">'+(x.state==='pending'?'':'<button class="btn br" type="button" data-up="'+x.code+'">'+D.upl+'</button>')+'</td></tr>'}).join('')+'</tbody></table>';
    box.querySelectorAll('[data-up]').forEach(function(b){b.onclick=function(){PRESEL=b.dataset.up;docs()}})})}
var PRESEL=null;

/* ---- employees ---- */
function team(){
  var opts=['purchasing_manager','warehouse','quality','admin'].map(function(k){return '<option value="'+k+'">'+D.roles[k]+'</option>'}).join('');
  shell('<h2>'+D.team+'</h2><p>'+D.teamSub+'</p><div id="dbTL" class="sm">…</div><h3>'+D.addM+'</h3><form id="dbTF"><div class="g2"><div><label for="dbTe">'+T.email+'</label><input id="dbTe" type="email" required></div><div><label for="dbTr">'+D.role+'</label><select id="dbTr">'+opts+'</select></div></div>'+
    '<div class="row"><button class="btn br" type="submit">'+D.addM+'</button><button class="btn" type="button" id="dbBk">'+D.back+'</button></div></form>');
  wide();document.getElementById('dbBk').onclick=open;loadTeam();
  document.getElementById('dbTF').onsubmit=function(e){e.preventDefault();var em=v('dbTe');busy(true);
    db.functions.invoke('notify',{body:{member:em,role:v('dbTr')}}).then(fnRes).then(function(d){busy(false);document.getElementById('dbTe').value='';msg(d.emailed?D.mSent(em):D.mNot(em,d.reason||'?'),!!d.emailed);loadTeam()}).catch(function(e){busy(false);msg(e.message||String(e))})}}
function loadTeam(){
  Promise.all([db.from('profiles').select('id,full_name,role').eq('company_id',company.id).order('created_at'),db.from('member_invites').select('id,email,role').order('created_at')]).then(function(q){
    var box=document.getElementById('dbTL');if(!box)return;var er=q[0].error||q[1].error;if(er){box.textContent=er.message;return}
    box.className='';box.innerHTML='<table><tbody>'+q[0].data.map(function(p){var me=p.id===user.id;return '<tr><td><b>'+esc(p.full_name)+'</b></td><td>'+esc(D.roles[p.role]||p.role)+'</td><td style="text-align:right">'+(me?D.you:'<button class="lnk" type="button" data-rm="'+p.id+'">'+D.remove+'</button>')+'</td></tr>'}).join('')+
      q[1].data.map(function(i){return '<tr><td>'+esc(i.email)+'<br><span class="sm">'+D.waiting+'</span></td><td>'+esc(D.roles[i.role]||i.role)+'</td><td style="text-align:right"><button class="lnk" type="button" data-ri="'+i.id+'">'+D.remove+'</button></td></tr>'}).join('')+'</tbody></table>';
    function done(r){if(r.error)return msg(r.error.message);loadTeam()}
    box.querySelectorAll('[data-rm]').forEach(function(b){b.onclick=function(){if(!b.dataset.sure){b.dataset.sure='1';return msg(D.sure)}db.rpc('set_member',{p_user:b.dataset.rm,p_role:null}).then(done)}});
    box.querySelectorAll('[data-ri]').forEach(function(b){b.onclick=function(){db.rpc('cancel_member_invite',{p_id:b.dataset.ri}).then(done)}})})}
function refreshWs(){
  if(!pw)return;var buyer=company.kind!=='supplier';
  var lp=buyer?db.from('supplier_links').select('supplier_company_id,supplier:companies!supplier_links_supplier_company_id_fkey(name)').eq('buyer_company_id',company.id).eq('status','active'):Promise.resolve({data:[]});
  lp.then(function(r){LINKS=(r.data||[]).filter(function(x){return x.supplier_company_id});if(buyer)newForm();cards()});
  if(!buyer)todo();
  if(!buyer&&can('created'))db.from('supplier_links').select('id',{count:'exact',head:true}).eq('status','invited').then(function(q){if(q.count&&!ov)buyers()});
  wsOrders()}
function newForm(){
  var box=document.getElementById('pwNew');if(!box)return;
  if(!LINKS.length){box.textContent=W.noLinked;return}
  var d=new Date();d.setDate(d.getDate()+14);var due=d.toISOString().slice(0,10);
  box.className='';box.innerHTML='<form id="pwF"><div class="g4">'+
    '<div><label for="pS">'+W.supplier+'</label><select id="pS">'+LINKS.map(function(x){return '<option value="'+x.supplier_company_id+'">'+esc(x.supplier&&x.supplier.name||'–')+'</option>'}).join('')+'</select></div>'+
    '<div><label for="pN">'+W.orderNo+'</label><input id="pN" maxlength="32" required></div>'+
    '<div style="grid-column:span 2"><label for="pM">'+W.material+'</label><input id="pM" maxlength="160" required></div>'+
    '<div><label for="pQ">'+W.qty+'</label><input id="pQ" type="number" min="0.001" step="any" required></div>'+
    '<div><label for="pU">'+W.unit+'</label><input id="pU" value="ton" maxlength="16"></div>'+
    '<div><label for="pP">'+W.price+'</label><input id="pP" type="number" min="0" step="0.01" required></div>'+
    '<div><label for="pD">'+W.due+'</label><input id="pD" type="date" value="'+due+'" required></div>'+
    '<div><label for="pV">'+W.payDays+'</label><input id="pV" type="number" min="0" max="365" step="1" value="30" required></div>'+
    '<div style="grid-column:span 2"><label for="pT">'+W.note+'</label><input id="pT" maxlength="300"></div>'+
    '<div style="align-self:end"><button class="btn br" type="submit" style="width:100%">'+W.create+'</button></div></div></form>';
  db.from('trade_orders').select('id',{count:'exact',head:true}).eq('buyer_company_id',company.id).then(function(r){var n=(r.count||0)+1;var e=document.getElementById('pN');if(e&&!e.value)e.value='P-'+String(new Date().getFullYear()).slice(2)+'-'+String(n).padStart(3,'0')});
  document.getElementById('pwF').onsubmit=function(e){e.preventDefault();var b=e.target.querySelector('button');b.disabled=true;
    db.rpc('create_trade_order',{p_supplier:v('pS'),p_order_no:v('pN'),p_material:v('pM'),p_qty:+v('pQ'),p_unit:v('pU'),p_price:+v('pP'),p_due:v('pD'),p_note:v('pT')||null,p_pay_days:+v('pV')}).then(function(r){
      b.disabled=false;if(r.error)return pmsg(r.error.message);pmsg(W.created,true);notify(r.data);e.target.reset();document.getElementById('pN').value='';refreshWs()})}}
function txLink(sig,net){return sig&&net==='devnet'?'<a target="_blank" rel="noopener" href="https://explorer.solana.com/tx/'+esc(sig)+'?cluster=devnet">'+W.onChain+'</a>':''}
var ANCH={};
function anchorMissing(list){   // the server writes missing hashes to Solana; one try per new step
  var p=Promise.resolve();
  list.forEach(function(o){var left=(o.trade_events||[]).filter(function(e){return !e.tx_signature}).length,k=o.id+':'+left;if(!left||ANCH[k])return;ANCH[k]=1;
    p=p.then(function again(){return db.functions.invoke('anchor-record',{body:{order:o.id}}).then(fnRes).then(function(d){
      (d.ids||[]).forEach(function(i){var e=document.querySelector('[data-tx="'+i+'"]');if(e)e.innerHTML=txLink(d.signature,'devnet')});
      if(d.anchored===5)return again()})}).catch(function(e){console.warn('[SolChain] anchor',e.message||e)})})}
function walletInfo(){var m=document.getElementById('dbMsg');if(!m)return;var p=document.createElement('p');p.className='sm';p.style.margin='12px 0 0';m.parentNode.insertBefore(p,m);
  db.functions.invoke('anchor-record',{body:{info:true}}).then(fnRes).then(function(d){p.innerHTML=W.wl+'<code style="user-select:all;word-break:break-all">'+esc(d.wallet)+'</code> · '+nf(d.sol,3)+' SOL'}).catch(function(e){p.textContent=W.wl+(e.message||e)})}
function wsOrders(){
  var buyer=company.kind!=='supplier';
  db.from('trade_orders').select('*,buyer:companies!trade_orders_buyer_company_id_fkey(name),supplier:companies!trade_orders_supplier_company_id_fkey(name),trade_events(id,kind,qty,event_date,note,record_hash,created_at,tx_signature,network)').order('created_at',{ascending:false}).then(function(r){
    var box=document.getElementById('pwOrders');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    if(!r.data.length){box.textContent=W.noOrders;return}
    var today=new Date().toISOString().slice(0,10);
    box.className='';box.innerHTML='<table><thead><tr><th>'+W.orderNo+'</th><th>'+(buyer?W.supplier:W.buyer)+'</th><th>'+W.material+'</th><th>'+W.qty+'</th><th>'+W.due+'</th><th></th><th></th></tr></thead><tbody>'+
      r.data.map(function(o){var me=o.buyer_company_id===company.id,a='';
        if(!me&&o.status==='sent')a='<button class="btn br" data-k="confirmed">'+W.confirm+'</button><button class="btn bad" data-k="rejected">'+W.reject+'</button>';
        if(!me&&o.status==='confirmed')a='<button class="btn br" data-k="shipped">'+W.ship+'</button>';
        if(me&&o.status==='shipped')a='<input class="rq" type="number" step="any" min="0" value="'+o.quantity+'" title="'+W.recvQty+'"><input class="rd" type="date" value="'+today+'" max="'+today+'" style="width:140px" title="'+W.recvDate+'"><button class="btn br" data-k="received">'+W.receive+'</button>';
        if(me&&o.status==='received')a='<button class="btn br" data-k="accepted">'+W.accept+'</button><button class="btn bad" data-k="disputed">'+W.dispute+'</button>';
        if(me&&(o.status==='sent'||o.status==='confirmed'))a+='<button class="btn" data-k="cancelled">'+W.cancel+'</button>';
        var ev=(o.trade_events||[]).sort(function(x,y){return x.id-y.id}),rc=ev.filter(function(e){return e.kind==='received'})[0],py=ev.filter(function(e){return /^(paid|pay_disputed)$/.test(e.kind)}).pop(),ps='';
        if(rc&&o.payment_days!=null){var dd=new Date(rc.event_date+'T00:00:00Z');dd.setUTCDate(dd.getUTCDate()+o.payment_days);dd=dd.toISOString().slice(0,10);var lt=today>dd;
          ps=py&&py.kind==='paid'?'<span class="pl good">'+W.payOk+esc(py.event_date)+'</span>':py?'<span class="pl wait">'+W.payObj+'</span>':o.status==='disputed'?'':'<span class="pl '+(lt?'badp':'')+'">'+(lt?W.payLate:W.payDue)+dd+'</span>';
          if(!me&&!(py&&py.kind==='paid'))a+='<input class="rd" type="date" value="'+today+'" max="'+today+'" style="width:140px" title="'+W.recvDate+'"><button class="btn br" data-k="paid">'+W.paidB+'</button>';
          if(me&&(py?py.kind==='paid':lt))a+='<button class="btn" data-k="pay_disputed">'+W.payDis+'</button>'}
        return '<tr data-o="'+o.id+'"><td><b>'+esc(o.order_no)+'</b><br><button class="lnk sm" type="button" data-h="'+o.id+'">'+W.history+' ('+ev.length+')</button></td><td>'+esc(me?(o.supplier&&o.supplier.name):(o.buyer&&o.buyer.name))+'</td><td>'+esc(o.material)+'</td><td>'+nf(o.quantity,3)+' '+esc(o.unit)+'<br><span class="sm">'+nf(o.unit_price)+' TL'+(o.payment_days!=null?' · '+W.term(o.payment_days):'')+'</span></td><td>'+esc(o.due_date)+'</td>'+
          '<td><span class="pl '+stCls(o.status)+'">'+esc(W.st[o.status]||o.status)+'</span>'+(ps?'<div style="margin-top:8px">'+ps+'</div>':'')+'</td><td><div class="acts">'+a+'</div></td></tr>'+
          '<tr data-hr="'+o.id+'" hidden><td colspan="7"><ol class="hist">'+ev.map(function(e){return '<li><b>'+esc(W.st[e.kind]||e.kind)+'</b> · '+esc(e.event_date)+(e.qty!=null&&e.kind==='received'?' · '+nf(e.qty,3)+' '+esc(o.unit):'')+(e.note?' · '+esc(e.note):'')+'<br><span title="'+W.hashT+'">'+esc(e.record_hash.slice(0,32))+'…</span> <b data-ck="'+e.id+'"></b> <span data-tx="'+e.id+'">'+txLink(e.tx_signature,e.network)+'</span></li>'}).join('')+'</ol></td></tr>'}).join('')+'</tbody></table>';
    box.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){var t=box.querySelector('[data-hr="'+b.dataset.h+'"]');t.hidden=!t.hidden;
      if(!t.hidden)db.rpc('trade_check',{p_order:b.dataset.h}).then(function(r){if(r.error)return pmsg(r.error.message);r.data.forEach(function(x){var e=t.querySelector('[data-ck="'+x.id+'"]');if(e){e.textContent=x.ok?W.okRec:W.badRec;e.style.color=x.ok?'var(--ok)':'var(--bad)'}})})}});
    anchorMissing(r.data);
    box.querySelectorAll('[data-k]').forEach(function(b){if(can(b.dataset.k))return;if(/^(received|paid)$/.test(b.dataset.k))b.parentNode.querySelectorAll('input').forEach(function(i){i.remove()});b.remove()});
    box.querySelectorAll('[data-k]').forEach(function(b){b.onclick=function(){var tr=b.closest('tr'),q=tr.querySelector('.rq'),d=tr.querySelector('.rd');b.disabled=true;
      db.rpc('trade_step',{p_order:tr.dataset.o,p_kind:b.dataset.k,p_qty:q?+q.value:null,p_date:d?d.value:null,p_note:null}).then(function(r){
        if(r.error){b.disabled=false;return pmsg(r.error.message)}pmsg(W.saved,true);notify(tr.dataset.o);wsOrders();cards()})}})})}
function buyerCard(id,name){return db.rpc('buyer_scorecard',{p_buyer:id}).then(function(r){var c=r.data&&r.data[0];if(r.error||!c)return '<p>'+esc(name)+': '+esc(r.error?r.error.message:'–')+'</p>';var en=c.enough_data;
  function k(t,b,x){return '<div><span>'+t+'</span><b>'+b+'</b>'+(x?'<span>'+x+'</span>':'')+'</div>'}
  return '<div style="margin-bottom:14px"><b>'+esc(name)+'</b> '+(c.docs_required&&c.docs_ok===c.docs_required?'<span class="pl good">✓ '+D.st.verified+'</span> ':'')+(en?'':'<span class="pl wait">'+W.notEnough+'</span>')+'<div class="kp">'+
    k(W.cDocs,c.docs_ok+'/'+c.docs_required)+k(W.cPay,en?nf(c.on_time_pct,1)+'%':'–',c.on_time+'/'+c.payments)+k(W.cLate,en?nf(c.avg_late_days,1)+W.days:'–')+k(W.cOver,c.overdue,c.pay_disputed?W.cPObj(c.pay_disputed):'')+k(W.cObj,c.quality_disputed+'/'+c.quality_decided)+'</div></div>'})}
function buyerCards(){
  var lp=company.kind!=='supplier'?Promise.resolve({data:[{buyer_company_id:company.id,buyer:company}]}):db.from('supplier_links').select('buyer_company_id,buyer:companies!supplier_links_buyer_company_id_fkey(name)').eq('supplier_company_id',company.id).eq('status','active');
  lp.then(function(r){if(r.error)throw r.error;return Promise.all(r.data.map(function(x){return buyerCard(x.buyer_company_id,x.buyer&&x.buyer.name||'–')}))}).then(function(h){
    var box=document.getElementById('pwBC');if(!box)return;box.className=h.length?'':'sm';box.innerHTML=h.join('')||W.noBuy}).catch(function(e){var box=document.getElementById('pwBC');if(box)box.textContent=e.message||e})}
function cards(){
  buyerCards();
  var box=document.getElementById('pwCards');if(!box)return;var buyer=company.kind!=='supplier';
  var list=buyer?LINKS.map(function(x){return {id:x.supplier_company_id,name:x.supplier&&x.supplier.name}}):[{id:company.id,name:company.name}];
  if(!list.length){box.textContent=W.noSup;return}
  Promise.all(list.map(function(x){return db.rpc('supplier_scorecard',{p_supplier:x.id}).then(function(r){return {x:x,r:r}})})).then(function(res){
    box.className='';box.innerHTML=res.map(function(o){var c=o.r.data&&o.r.data[0];if(o.r.error||!c)return '<p>'+esc(o.x.name)+': '+esc(o.r.error?o.r.error.message:'–')+'</p>';
      var en=c.enough_data;
      return '<div style="margin-bottom:14px"><b>'+esc(o.x.name)+'</b> '+(en?'':'<span class="pl wait">'+W.notEnough+'</span>')+'<div class="kp">'+
        '<div><span>'+W.otif+'</span><b>'+(en&&c.otif_pct!=null?nf(c.otif_pct,1)+'%':'–')+'</b><span>'+c.on_time+'/'+c.deliveries+' · '+c.in_full+'/'+c.deliveries+'</span></div>'+
        '<div><span>'+W.quality+'</span><b>'+(en&&c.quality_pct!=null?nf(c.quality_pct,1)+'%':'–')+'</b><span>'+c.quality_ok+'/'+c.quality_decided+'</span></div>'+
        '<div><span>'+W.confH+'</span><b>'+(c.confirm_hours!=null?nf(c.confirm_hours,1)+W.h:'–')+'</b></div>'+
        '<div><span>'+W.docs+'</span><b>'+c.docs_ok+'/'+c.docs_required+'</b></div>'+
        '<div><span>'+W.dels+'</span><b>'+c.deliveries+'</b><span>'+c.orders_total+' '+W.orders.toLowerCase()+'</span></div></div></div>'}).join('')})}

/* ---- sectors, requirements, compliance, supplier links ---- */
var REQS=null;
function sectorOpts(sel){return '<option value="">'+D.sectorPick+'</option>'+(window.scApp?window.scApp.sectors():[]).map(function(x){return '<option value="'+x.id+'"'+(x.id===sel?' selected':'')+'>'+esc(x.name)+'</option>'}).join('')}
function reqName(x){return L==='tr'?x.name_tr:x.name_en}
function loadReqs(){if(REQS)return Promise.resolve(REQS);return db.from('doc_requirements').select('*').order('sort').then(function(r){if(r.error)throw r.error;REQS=r.data;return REQS})}
function fillReqs(){loadReqs().then(function(all){var el=document.getElementById('dR');if(!el)return;
  all.filter(function(x){return x.sector==='*'||x.sector===company.sector}).forEach(function(x){var o=document.createElement('option');o.value=x.code;o.textContent=reqName(x)+(x.required?'':' · '+D.rec);el.appendChild(o)});
  el.onchange=function(){var x=all.filter(function(q){return q.code===el.value})[0];if(x)document.getElementById('dT').value=x.doc_type};
  if(PRESEL){el.value=PRESEL;PRESEL=null;el.onchange();document.getElementById('dbD').scrollIntoView()}}).catch(function(e){console.error('[SolChain db]',e)})}
function cpill(s){var c=s==='ok'?'verified':s==='pending'?'pending':'rejected';return '<span class="pl '+c+'">'+esc(D.cst[s]||s)+'</span>'}
function compliance(cid,cname,own){var adm=own&&prof.role==='admin';
  shell('<h2>'+D.comp+' · '+esc(cname||'')+'</h2><p>'+D.compSub+'</p>'+(adm?'<div class="row" style="margin-top:0"><select id="dbSe2" style="flex:2">'+sectorOpts(company.sector)+'</select><button class="btn" type="button" id="dbSeS">'+D.saveSector+'</button></div><label for="dbVk">'+D.vkn+'</label><div class="row" style="margin-top:0"><input id="dbVk" inputmode="numeric" maxlength="10" style="flex:2" value="'+esc(company.tax_id||'')+'"><button class="btn" type="button" id="dbVkS">'+D.saveVkn+'</button></div>':'')+
    '<div id="dbCL" class="sm" style="margin-top:12px">…</div><div class="row"><button class="btn" type="button" id="dbBk">'+D.back+'</button></div>');
  wide();document.getElementById('dbBk').onclick=own?open:suppliersWin;
  if(adm)document.getElementById('dbVkS').onclick=function(){var t=v('dbVk');if(t&&!window.scCheck.vknOk(t))return msg(D.vknBad);
    db.from('companies').update({tax_id:t||null}).eq('id',company.id).then(function(r){if(r.error)return msg(r.error.message);company.tax_id=t||null;msg(D.vknOk,true)})};
  if(adm)document.getElementById('dbSeS').onclick=function(){var se=v('dbSe2')||null;db.from('companies').update({sector:se}).eq('id',company.id).then(function(r){if(r.error)return msg(r.error.message);company.sector=se;compliance(cid,cname,own)})};
  db.rpc('company_compliance',{p_company:cid}).then(function(r){var box=document.getElementById('dbCL');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    var req=r.data.filter(function(x){return x.required}),ok=req.filter(function(x){return x.state==='ok'}).length;
    box.className='';box.innerHTML='<p><b>'+D.score(ok,req.length)+'</b></p><table><thead><tr><th>'+D.type+'</th><th></th><th>'+D.until+'</th><th></th></tr></thead><tbody>'+
      r.data.map(function(x){return '<tr><td>'+esc(reqName(x))+(x.max_age_days?'<br><span class="sm">'+D.maxAge(x.max_age_days)+'</span>':'')+'</td><td class="sm">'+(x.required?D.reqd:D.rec)+'</td><td>'+esc(x.valid_until||'–')+'</td><td>'+cpill(x.state)+'</td></tr>'}).join('')+'</tbody></table>'})}
function suppliersWin(){
  shell('<h2>'+D.sups+'</h2><p>'+D.supsSub+'</p><form id="dbIv" class="row" style="margin-top:0"><input id="dbIe" type="email" placeholder="'+D.inv+'" style="flex:2" required><button class="btn br" type="submit">'+D.invite+'</button></form>'+
    '<div id="dbSL" class="sm" style="margin-top:12px">…</div><div class="row"><button class="btn" type="button" id="dbBk">'+D.back+'</button></div>');
  wide();document.getElementById('dbBk').onclick=open;
  document.getElementById('dbIv').onsubmit=function(e){e.preventDefault();var em=v('dbIe');if(!em)return msg(T.need);busy(true);
    db.functions.invoke('invite-supplier',{body:{email:em,redirectTo:location.origin+location.pathname,lang:L}}).then(fnRes).then(function(d){busy(false);document.getElementById('dbIe').value='';msg(d.emailed?(d.existing?D.sentExisting(em):D.sent(em)):D.notSent(em,d.reason||'?'),!!d.emailed);loadLinks()}).catch(function(e){busy(false);msg(e.message||String(e))})};
  loadLinks()}
function mailto(em){return 'mailto:'+encodeURIComponent(em)+'?subject='+encodeURIComponent(D.mSubj(company.name))+'&body='+encodeURIComponent(D.mBody(company.name,location.origin+location.pathname,em))}
function loadLinks(){
  db.from('supplier_links').select('id,status,invited_email,created_at,supplier_company_id,supplier:companies!supplier_links_supplier_company_id_fkey(name,sector)').eq('buyer_company_id',company.id).neq('status','ended').order('created_at',{ascending:false}).then(function(r){
    var box=document.getElementById('dbSL');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    if(!r.data.length){box.textContent=D.noSups;return}
    box.className='';box.innerHTML='<table><tbody>'+r.data.map(function(x){return '<tr><td><b>'+esc(x.supplier&&x.supplier.name?x.supplier.name:x.invited_email)+'</b><br><span class="sm">'+esc(x.invited_email)+'</span></td><td><span class="pl '+(x.status==='active'?'verified':'pending')+'">'+esc(D.lst[x.status])+'</span></td><td style="text-align:right;white-space:nowrap">'+
      (x.status==='active'?'<button class="lnk" type="button" data-cv="'+x.supplier_company_id+'" data-cn="'+esc(x.supplier&&x.supplier.name||'')+'">'+D.view+'</button> · ':'')+
      (x.status==='invited'?'<button class="lnk" type="button" data-rs="'+esc(x.invited_email)+'">'+D.resend+'</button> · <button class="lnk" type="button" data-cp="'+esc(x.invited_email)+'">'+D.mCopy+'</button> · ':'')+'<button class="lnk" type="button" data-end="'+x.id+'">'+D.end+'</button></td></tr>'}).join('')+'</tbody></table>';
    box.querySelectorAll('[data-rs]').forEach(function(b){b.onclick=function(){b.disabled=true;var em=b.dataset.rs;db.functions.invoke('invite-supplier',{body:{email:em,resend:true,redirectTo:location.origin+location.pathname,lang:L}}).then(fnRes).then(function(d){b.disabled=false;msg(d.emailed?(d.existing?D.sentExisting(em):D.sent(em)):D.notSent(em,d.reason||'?'),!!d.emailed)}).catch(function(e){b.disabled=false;msg(e.message||String(e))})}});
    box.querySelectorAll('[data-cp]').forEach(function(b){b.onclick=function(){var t=D.mSubj(company.name)+'\\n\\n'+D.mBody(company.name,location.origin+location.pathname,b.dataset.cp);
      (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){msg(D.mCopied,true)},function(){window.prompt(D.mCopy,t)})}});
    box.querySelectorAll('[data-cv]').forEach(function(b){b.onclick=function(){compliance(b.dataset.cv,b.dataset.cn,false)}});
    box.querySelectorAll('[data-end]').forEach(function(b){b.onclick=function(){db.rpc('end_link',{p_link:b.dataset.end}).then(function(r){if(r.error)return msg(r.error.message);loadLinks()})}})})}
function buyers(){
  shell('<h2>'+D.buyers+'</h2><p>'+D.buyersSub+'</p><div id="dbBL" class="sm">…</div><div class="row"><button class="btn" type="button" id="dbBk">'+D.back+'</button></div>');
  wide();document.getElementById('dbBk').onclick=open;loadBuyers()}
function loadBuyers(){
  db.from('supplier_links').select('id,status,invited_email,created_at,buyer_company_id,buyer:companies!supplier_links_buyer_company_id_fkey(name)').neq('status','ended').order('created_at',{ascending:false}).then(function(r){
    var box=document.getElementById('dbBL');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    if(!r.data.length){box.textContent=D.noBuyers;return}
    box.className='';box.innerHTML='<table><tbody>'+r.data.map(function(x){return '<tr><td><b>'+esc(x.buyer&&x.buyer.name||'–')+'</b><br><span class="sm">'+esc(x.invited_email)+'</span></td><td><span class="pl '+(x.status==='active'?'verified':'pending')+'">'+esc(D.lst[x.status])+'</span></td><td style="text-align:right;white-space:nowrap">'+
      (x.status==='invited'?'<button class="btn br" type="button" data-acc="'+x.id+'">'+D.accept+'</button> ':'')+'<button class="lnk" type="button" data-end="'+x.id+'">'+D.end+'</button></td></tr>'+(x.status==='invited'?'<tr><td colspan="3" data-bc="'+x.buyer_company_id+'" data-bn="'+esc(x.buyer&&x.buyer.name||'–')+'"></td></tr>':'')}).join('')+'</tbody></table>';
    box.querySelectorAll('[data-bc]').forEach(function(t){buyerCard(t.dataset.bc,t.dataset.bn).then(function(h){t.innerHTML=h})});
    box.querySelectorAll('[data-acc]').forEach(function(b){b.onclick=function(){b.disabled=true;db.rpc('accept_invite',{p_link:b.dataset.acc}).then(function(r){if(r.error){b.disabled=false;return msg(r.error.message)}loadBuyers()})}});
    box.querySelectorAll('[data-end]').forEach(function(b){b.onclick=function(){db.rpc('end_link',{p_link:b.dataset.end}).then(function(r){if(r.error)return msg(r.error.message);loadBuyers()})}})})}

/* ---- documents ---- */
var admin=false;
function hex(buf){return Array.from(new Uint8Array(buf)).map(function(b){return b.toString(16).padStart(2,'0')}).join('')}
function wide(){if(ov)ov.querySelector('.dbm').classList.add('wide')}
function pill(d){var s=d.effective_status||d.status;return '<span class="pl '+s+'">'+esc(D.st[s]||s)+'</span>'}
function fileLink(d){return d.file_path?'<button class="lnk" type="button" data-f="'+esc(d.file_path)+'">'+D.open+'</button>':d.file_deleted_at?'<span class="sm">'+D.gone+'</span>':''}
function logAccess(d,a){return db.rpc('log_document_access',{p_id:d.id,p_action:a}).then(function(r){if(r.error)throw r.error})}
function bindFiles(){if(!ov)return;ov.querySelectorAll('[data-f]').forEach(function(b){b.onclick=function(){
  var w=window.open('about:blank','_blank');
  var c=b.closest('.vbox');(c?logAccess({id:c.dataset.id},'open'):Promise.resolve()).then(function(){return db.storage.from('documents').createSignedUrl(b.dataset.f,120)}).catch(function(e){return {error:e}}).then(function(r){if(r.error){if(w)w.close();return msg(r.error.message)}if(w)w.location=r.data.signedUrl;else location.href=r.data.signedUrl})}})}
function chainCell(d){return d.network==='devnet'&&d.tx_signature?'<a target="_blank" rel="noopener" href="https://explorer.solana.com/tx/'+esc(d.tx_signature)+'?cluster=devnet">devnet ↗</a>':'<span class="sm">–</span>'}
function docs(){
  shell('<h2>'+D.docs+'</h2><p>'+D.docsSub+'</p><div id="dbList" class="sm">…</div>'+
    '<h3>'+D.add+'</h3><form id="dbD"><div class="g2">'+
    '<div><label for="dT">'+D.type+'</label><select id="dT">'+Object.keys(D.types).map(function(k){return '<option value="'+k+'">'+D.types[k]+'</option>'}).join('')+'</select></div>'+
    '<div><label for="dI">'+D.issuer+'</label><input id="dI" maxlength="120" required></div>'+
    '<div><label for="dR">'+D.req+'</label><select id="dR"><option value="">'+D.reqNone+'</option></select></div>'+(company.kind==='supplier'?'':'<div><label for="dS">'+D.ownerSel+'</label><select id="dS"><option value="">'+D.ownCo+'</option>'+(window.scApp?window.scApp.suppliers():[]).map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>'}).join('')+'</select></div>')+
    '<div><label for="dN">'+D.no+'</label><input id="dN" maxlength="80"></div>'+
    '<div><label for="dB">'+D.barcode+'</label><input id="dB" maxlength="80"></div>'+
    '<div><label for="dF">'+D.file+'</label><input id="dF" type="file" accept="application/pdf,image/png,image/jpeg" required></div>'+
    '<div><label for="dA">'+D.issued+'</label><input id="dA" type="date"></div>'+
    '<div><label for="dU">'+D.until+'</label><input id="dU" type="date"></div></div><div id="dCk" class="sm" style="margin-top:10px"></div><p class="sm" style="margin:10px 0 0">'+D.seen+'</p>'+
    '<div class="row"><button class="btn br" type="submit">'+D.upload+'</button><button class="btn" type="button" id="dbBk">'+D.back+'</button></div></form>');
  wide();document.getElementById('dbBk').onclick=open;
  loadDocs();fillReqs();document.getElementById('dbD').onchange=preUpload;
  document.getElementById('dbD').onsubmit=function(e){e.preventDefault();upload()}}
function supDocs(){if(!company||!window.scApp||!window.scApp.setDocs)return;db.from('documents_v').select('supplier_ref,doc_type,issuer,valid_until,days_left,effective_status').eq('company_id',company.id).not('supplier_ref','is',null).then(function(r){if(r.error)return console.error('[SolChain db]',r.error);window.scApp.setDocs(r.data.map(function(d){return {ref:d.supplier_ref,l:D.types[d.doc_type]||d.doc_type,iss:d.issuer,until:d.valid_until,left:d.days_left,s:d.effective_status,sl:D.st[d.effective_status]||d.effective_status}}))})}
function loadDocs(){supDocs();
  db.from('documents_v').select('*').eq('company_id',company.id).order('created_at',{ascending:false}).then(function(r){
    var box=document.getElementById('dbList');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    if(!r.data.length){box.textContent=D.none;return}
    box.className='';box.innerHTML='<table><thead><tr><th>'+D.type+'</th><th>'+D.issuer+'</th><th>'+D.until+'</th><th></th><th>'+D.chain+'</th><th></th></tr></thead><tbody>'+
      r.data.map(function(d){return '<tr><td>'+esc(D.types[d.doc_type]||d.doc_type)+'<br><span class="sm">'+esc(d.supplier_name||D.own)+(d.doc_no?' · '+esc(d.doc_no):'')+'</span></td><td>'+esc(d.issuer)+'</td><td>'+
        (d.valid_until?esc(d.valid_until)+'<br><span class="sm">'+D.daysLeft(d.days_left)+'</span>':'–')+'</td><td>'+pill(d)+(d.verify_method?'<br><span class="sm">'+esc(D.methods[d.verify_method]||d.verify_method)+'</span>':'')+'</td><td>'+chainCell(d)+'</td><td>'+fileLink(d)+'<br><span class="sm" data-lg="'+d.id+'"></span></td></tr>'}).join('')+'</tbody></table>';
    bindFiles();
    db.from('document_access_log').select('document_id,created_at').eq('action','open').order('created_at').then(function(r){(r.data||[]).forEach(function(x){var e=document.querySelector('[data-lg="'+x.document_id+'"]');if(e)e.textContent=D.opened+new Date(x.created_at).toLocaleString(L==='tr'?'tr-TR':'en-GB',{dateStyle:'short',timeStyle:'short'})})})})}
function upload(){
  var f=document.getElementById('dF').files[0],issuer=v('dI');
  if(!f||issuer.length<2)return msg(T.need);
  if(['application/pdf','image/png','image/jpeg'].indexOf(f.type)<0||f.size>10485760)return msg(D.tooBig);
  var iss=v('dA')||null,unt=v('dU')||null,ext=f.type==='application/pdf'?'pdf':f.type==='image/png'?'png':'jpg',sha,path,id;
  busy(true);
  f.arrayBuffer().then(function(b){return crypto.subtle.digest('SHA-256',b)}).then(function(h){
    sha=hex(h);path=company.id+'/'+crypto.randomUUID()+'.'+ext;
    return db.storage.from('documents').upload(path,f,{contentType:f.type,upsert:false})}).then(function(r){
    if(r.error)throw r.error;
    return db.from('documents').insert({company_id:company.id,requirement_code:v('dR')||null,supplier_ref:v('dS')||null,supplier_name:v('dS')?document.getElementById('dS').selectedOptions[0].textContent:null,doc_type:v('dT'),issuer:issuer,doc_no:v('dN')||null,barcode:v('dB')||null,
      issued_on:iss,valid_until:unt,file_path:path,file_sha256:sha}).select('id').single()}).then(function(r){
    if(r.error)throw r.error;id=r.data.id;busy(false);
    document.getElementById('dbD').reset();document.getElementById('dCk').innerHTML='';PRE={};msg(D.uploaded,true);loadDocs();
    if(window.scApp&&window.scApp.anchor)window.scApp.anchor('DOC-'+id.replace(/-/g,'').slice(0,28),'upload_document',sha,function(sig){
      db.from('documents').update({tx_signature:sig,network:'devnet'}).eq('id',id).then(function(u){if(u.error)console.error('[SolChain db]',u.error);else{toast(D.anchored);if(document.getElementById('dbList'))loadDocs()}})})
  }).catch(function(e){busy(false);msg(e.message||String(e))})}

var PRE={};
function today(){return new Date().toLocaleDateString('sv-SE')}
function maxAge(code){var x=(REQS||[]).filter(function(q){return q.code===code})[0];return x&&x.max_age_days||null}
function ckHtml(a){var c={ok:['verified','✓'],warn:['pending','!'],bad:['rejected','✕']};
  return '<ul style="list-style:none;padding:0;margin:6px 0">'+a.map(function(x){return '<li style="margin-bottom:4px"><span class="pl '+c[x.s][0]+'">'+c[x.s][1]+'</span> '+esc(x.m)+'</li>'}).join('')+'</ul>'}
function ckCount(a){function n(s){return a.filter(function(x){return x.s===s}).length}return D.chkSum(n('ok'),n('warn'),n('bad'))}
function preUpload(){
  var f=document.getElementById('dF').files[0],box=document.getElementById('dCk');if(!f){box.innerHTML='';return}
  var first=PRE.f!==f;if(first){box.textContent=D.chkRun;PRE={f:f,text:f.type==='application/pdf'?f.arrayBuffer().then(window.scCheck.pdfText):Promise.resolve(null)}}
  PRE.text.then(function(text){
    if(PRE.f!==f||!document.getElementById('dCk'))return;var filled=false;
    if(first&&text){var r=window.scCheck.read(text);[['dB',r.code],['dA',r.issued],['dU',r.until]].forEach(function(x){var e=document.getElementById(x[0]);if(x[1]&&!e.value){e.value=x[1];filled=true}})}
    var sel=document.getElementById('dS'),sup=sel&&sel.value?sel.selectedOptions[0].textContent:null;
    var a=window.scCheck.analyze({doc_type:v('dT'),issued_on:v('dA'),valid_until:v('dU'),barcode:v('dB')},{today:today(),name:sup||company.name,taxId:sup?null:company.tax_id,maxAge:maxAge(v('dR')),text:text},L);
    box.innerHTML='<b>'+D.chk+'</b> · '+ckCount(a)+(filled?'<br>'+D.filled:'')+ckHtml(a)})}

var OFFICIAL={tax_certificate:'https://www.turkiye.gov.tr/gelir-idaresi-baskanligi',iso_certificate:'https://www.iafcertsearch.org',tse_certificate:'https://www.tse.org.tr',lab_report:'https://www.turkak.org.tr',accreditation:'https://www.turkak.org.tr'};
var METHOD={activity_certificate:'edevlet_barcode',sgk_no_debt:'edevlet_barcode',tax_certificate:'edevlet_barcode',tse_certificate:'tse_query',lab_report:'turkak_list',accreditation:'turkak_list'};
function autoCheck(list){
  var p=loadReqs().catch(function(){});
  list.forEach(function(d){p=p.then(function(){
    var card=document.querySelector('.vbox[data-id="'+d.id+'"]');if(!card)return;var box=card.querySelector('.ck');
    return (d.file_path?logAccess(d,'check'):Promise.resolve()).then(function(){return Promise.all([d.file_path?db.storage.from('documents').download(d.file_path):{data:null},
      d.file_sha256?db.from('documents').select('company_id').eq('file_sha256',d.file_sha256).neq('id',d.id):{data:[]}])}).then(function(q){
      if(q[0].error)throw q[0].error;var dup=q[1].data||[];
      return (q[0].data?q[0].data.arrayBuffer():Promise.resolve(null)).then(function(buf){
        if(!buf)return [null,undefined];
        return Promise.all([crypto.subtle.digest('SHA-256',buf).then(hex),/[.]pdf$/.test(d.file_path)?window.scCheck.pdfText(buf):null])}).then(function(x){
        var co=d.companies||{},a=window.scCheck.analyze(d,{today:today(),name:d.supplier_name||co.name,taxId:d.supplier_name?null:co.tax_id,maxAge:maxAge(d.requirement_code),text:x[1],sha:x[0],
          dupOther:dup.filter(function(z){return z.company_id!==d.company_id}).length,dupOwn:dup.length},L);
        card.dataset.bad=a.some(function(z){return z.s==='bad'})?'1':'';card.dataset.sum=ckCount(a);
        box.innerHTML='<b>'+D.chk+'</b> · '+ckCount(a)+ckHtml(a)+D.chkNote})
    }).catch(function(e){box.textContent=D.chk+': '+(e.message||e)})})})}

function queue(){
  shell('<h2>'+D.queue+'</h2><p>'+D.qSub+'</p><p class="sm">'+D.sources+': '+SRC.map(function(s){return '<a target="_blank" rel="noopener" href="'+s[1]+'">'+s[0]+' ↗</a>'}).join(' · ')+'</p><div id="dbQL" class="sm">…</div>'+
    '<div class="row"><button class="btn" type="button" id="dbBk">'+D.back+'</button></div>');
  wide();document.getElementById('dbBk').onclick=open;loadQueue()}
function dropFiles(){
  return db.from('documents').select('id,file_path').eq('delete_file',true).not('file_path','is',null).then(function(r){
    if(r.error)throw r.error;
    return Promise.all(r.data.map(function(d){return logAccess(d,'delete').then(function(){return db.storage.from('documents').remove([d.file_path])}).then(function(x){if(x.error)throw x.error;
      return db.rpc('document_file_deleted',{p_id:d.id})}).then(function(x){if(x.error)throw x.error})}))})
    .catch(function(e){console.error('[SolChain db]',e);msg(D.delErr+(e.message||e))})}
function loadQueue(){
  db.from('documents').select('*, companies(name,tax_id)').eq('status','pending').order('created_at',{ascending:true}).then(function(r){
    var box=document.getElementById('dbQL');if(!box)return;if(r.error){box.textContent=r.error.message;return}
    if(!r.data.length){box.textContent=D.qNone;return}
    box.className='';box.innerHTML=r.data.map(function(d){return '<div class="vbox" data-id="'+d.id+'"><b>'+esc(D.types[d.doc_type]||d.doc_type)+'</b> · '+esc(d.issuer)+
      '<dl style="margin-top:8px"><dt>'+D.company+'</dt><dd>'+esc(d.companies&&d.companies.name?d.companies.name:d.company_id.slice(0,8))+(d.supplier_name?' → '+esc(d.supplier_name):'')+'</dd>'+
      (d.doc_no?'<dt>'+D.no+'</dt><dd>'+esc(d.doc_no)+'</dd>':'')+(d.barcode?'<dt>'+D.barcode+'</dt><dd><code>'+esc(d.barcode)+'</code></dd>':'')+
      '<dt>'+D.until+'</dt><dd>'+esc(d.valid_until||'–')+'</dd><dt>'+D.hash+'</dt><dd><code class="sm">'+esc((d.file_sha256||'').slice(0,24))+'…</code> '+fileLink(d)+'</dd></dl>'+
      '<div class="ck sm" style="margin:8px 0">'+D.chkRun+'</div><button class="btn" type="button" data-src="'+esc(OFFICIAL[d.doc_type]||'https://www.turkiye.gov.tr/belge-dogrulama')+'" data-code="'+esc(d.barcode||'')+'">'+(d.barcode?D.openCopy:D.openSrc)+' ↗</button>'+
      '<label>'+D.method+'</label><select class="qm">'+Object.keys(D.methods).map(function(k){return '<option value="'+k+'"'+(k===(METHOD[d.doc_type]||'manual')?' selected':'')+'>'+D.methods[k]+'</option>'}).join('')+'</select>'+
      '<label>'+D.note+'</label><input class="qn" maxlength="300">'+
      '<div class="row"><button class="btn br" type="button" data-a="verified">'+D.verify+'</button><button class="btn bad" type="button" data-a="rejected">'+D.reject+'</button></div></div>'}).join('');
    bindFiles();
    autoCheck(r.data);
    box.querySelectorAll('[data-src]').forEach(function(b){b.onclick=function(){if(b.dataset.code&&navigator.clipboard)navigator.clipboard.writeText(b.dataset.code).catch(function(){});window.open(b.dataset.src,'_blank','noopener')}});
    box.querySelectorAll('[data-a]').forEach(function(b){b.onclick=function(){var c=b.closest('.vbox');
      if(b.dataset.a==='verified'&&c.dataset.bad&&!b.dataset.sure){b.dataset.sure='1';return msg(D.again)}
      b.disabled=true;db.rpc('verify_document',{p_id:c.dataset.id,p_status:b.dataset.a,p_method:c.querySelector('.qm').value,p_note:[c.querySelector('.qn').value.trim(),c.dataset.sum?D.chk+': '+c.dataset.sum:''].filter(Boolean).join(' · ')||null}).then(function(r){
        if(r.error){b.disabled=false;return msg(r.error.message)}msg(D.done,true);dropFiles().then(function(){loadQueue();supDocs()})})}})})}
})();
</script>`;

rep('</head>', css + '\n</head>');
const i = h.lastIndexOf('</body>');
if (i < 0) throw new Error('no </body>');
const check = '<script>\n' + fs.readFileSync(__dirname + '/onkontrol.js', 'utf8') + '</script>\n';
h = h.slice(0, i) + check + js + '\n' + h.slice(i);
fs.writeFileSync(F, h);
console.log('db.js ok');
