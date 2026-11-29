// Sektör ağını genişletir: yeni ham madde kategorileri, piyasa serileri, bütçe eşlemesi,
// sektöre özel makine/uzmanlık bilgisi ve asistan anahtar kelimeleri.
const fs=require('fs');const f=process.argv[2];let s=fs.readFileSync(f,'utf8');
function rep(a,b){const n=s.split(a).length-1;if(n!==1){console.log('MISS',n,a.slice(0,80));process.exit(1)}s=s.replace(a,()=>b)}

// 1) Yeni kategoriler (CATS kapanışından önce)
rep(String.raw`['Küf ve maya','Uygun','ISO 21527',15]]}
};`, String.raw`['Küf ve maya','Uygun','ISO 21527',15]]},
 aluminyum:{name:'Alüminyum',mat:'Alüminyum levha · 5754 H111, 2,00 mm',base:168000,sfx:'Alüminyum',certs:['ISO 9001','EN 10204 3.1 muayene belgesi','ASI Performans Standardı'],
  params:[['Kalınlık','1,92 – 2,08 mm','EN 485-4',25],['Çekme dayanımı','190 – 240 MPa','EN ISO 6892-1',20],['Kimyasal bileşim','EN 573-3 sınırları içinde','Spektrometre',20],['Yüzey kusuru','Kusur yok','Görsel muayene',15],['Düzlemsellik','≤ 3 mm/m','EN 485-4',20]]},
 bakir:{name:'Bakır',mat:'Elektrolitik bakır filmaşin · Cu-ETP, 8 mm',base:415000,sfx:'Bakır',certs:['ISO 9001','EN 1977 uygunluk beyanı','LME marka kaydı'],
  params:[['Bakır içeriği','≥ %99,90','EN 1977',25],['İletkenlik','≥ %100 IACS','IEC 60028',25],['Çap','8,0 ± 0,4 mm','Kumpas ölçümü',15],['Oksijen','≤ 400 ppm','EN 1977',15],['Kopma uzaması','≥ %35','EN ISO 6892-1',20]]},
 kaucuk:{name:'Kauçuk',mat:'EPDM kauçuk karışım · 70 Shore A',base:96000,sfx:'Kauçuk',certs:['ISO 9001','IATF 16949','REACH uygunluk beyanı'],
  params:[['Sertlik','70 ± 5 Shore A','ISO 48-4',25],['Çekme dayanımı','≥ 9 MPa','ISO 37',20],['Kopma uzaması','≥ %300','ISO 37',15],['Basma deformasyonu','≤ %25','ISO 815-1',25],['Yoğunluk','1,18 – 1,22 g/cm³','ISO 2781',15]]},
 pamuk:{name:'Pamuk ipliği',mat:'Penye pamuk ipliği · Ne 30/1',base:142000,sfx:'İplik',certs:['ISO 9001','OEKO-TEX Standard 100','Better Cotton üyelik belgesi'],
  params:[['İplik numarası','Ne 30 ± %1,5','ISO 2060',20],['Mukavemet','≥ 16 cN/tex','ISO 2062',25],['Düzgünsüzlük','CVm ≤ %11','Uster tester',20],['Büküm','850 ± 30 T/m','ISO 2061',15],['Nem','≤ %8,5','ASTM D2495',20]]},
 kagit:{name:'Kağıt ve ambalaj',mat:'Kraftliner kağıt · 175 g/m²',base:27500,sfx:'Kağıt',certs:['ISO 9001','FSC tedarik zinciri belgesi','Gıda temasına uygunluk beyanı'],
  params:[['Gramaj','170 – 180 g/m²','ISO 536',20],['Patlama dayanımı','≥ 600 kPa','ISO 2759',25],['Halka ezilme (RCT)','≥ 1,6 kN/m','ISO 12192',20],['Nem','%7 – 9','ISO 287',15],['Su emme (Cobb 60)','≤ 35 g/m²','ISO 535',20]]},
 cam:{name:'Cam',mat:'Float düzcam · 4 mm şeffaf',base:19500,sfx:'Cam',certs:['ISO 9001','EN 572 uygunluk beyanı','CE işareti'],
  params:[['Kalınlık','3,8 – 4,2 mm','EN 572-2',25],['Optik kusur','Kusur yok','EN 572-8',25],['Işık geçirgenliği','≥ %89','EN 410',20],['Kabarcık ve taş','Kusur yok','Görsel muayene',15],['Kenar kalitesi','Kırık ve çatlak yok','Görsel muayene',15]]}
};`);
rep(`var CATK=['metal','plastik','kimya','tekstil','gida'];`,`var CATK=['metal','plastik','kimya','tekstil','gida','aluminyum','bakir','kaucuk','pamuk','kagit','cam'];`);

// 2) Sektöre özel uzmanlık ve makine bilgisi (metal için tedarikçinin kendi kaydı kullanılır)
rep(`function supById(id){`,String.raw`var SECTOR={
 plastik:{exp:'Enjeksiyon ve şişirme kalıplama granülleri',mach:['Ekstrüzyon ve granül hattı ×2','Kurutma ve karıştırma silosu','MFI ve nem test laboratuvarı']},
 kimya:{exp:'Endüstriyel boya ve kaplama',mach:['Boya üretim reaktörü ×2','Dispersiyon ve dolum hattı','Renk ve viskozite laboratuvarı']},
 tekstil:{exp:'Örme kumaş, boya ve apre',mach:['Yuvarlak örme makinesi ×24','Kumaş boyama hattı','Haslık test laboratuvarı']},
 gida:{exp:'Ekmeklik ve endüstriyel un',mach:['Değirmen hattı (günlük 400 ton)','Buğday silosu','Un analiz laboratuvarı']},
 aluminyum:{exp:'Alüminyum levha ve rulo',mach:['Sıcak ve soğuk haddeleme hattı','Tavlama fırını','Spektrometre ve çekme cihazı']},
 bakir:{exp:'Bakır filmaşin ve iletken tel',mach:['Sürekli döküm ve haddeleme hattı','Tel çekme makinesi','İletkenlik test laboratuvarı']},
 kaucuk:{exp:'Otomotiv ve beyaz eşya conta karışımları',mach:['Banbury karıştırıcı','Kalender hattı','Reometre ve sertlik laboratuvarı']},
 pamuk:{exp:'Penye ve karde pamuk ipliği',mach:['Ring iplik makinesi ×12','Penye ve tarak hattı','Uster test laboratuvarı']},
 kagit:{exp:'Kraftliner ve oluklu mukavva kağıdı',mach:['Kağıt makinesi (yıllık 120 bin ton)','Atık kağıt hamur hattı','Fiziksel test laboratuvarı']},
 cam:{exp:'Float düzcam ve işlenmiş cam',mach:['Float cam hattı','Kesme ve kenar işleme hattı','Optik kalite tarama sistemi']}
};
function supById(id){`);
rep(`'<div class="summ"><div><span>Uzmanlık</span><b>'+esc(x.exp)+'</b>`,`'<div class="summ"><div><span>Uzmanlık</span><b>'+esc(SECTOR[cat]?SECTOR[cat].exp:x.exp)+'</b>`);
rep(`'+x.mach.map(function(m){`,`'+(SECTOR[cat]?SECTOR[cat].mach.slice(0,x.mach.length):x.mach).map(function(m){`);

// 3) Piyasa serileri (bin TRY/ton, örnek)
rep(`gida:[13.6,13.8,13.9,14.0,14.1,14.0,14.2,14.3,14.4,14.4,14.5,14.6]};`,`gida:[13.6,13.8,13.9,14.0,14.1,14.0,14.2,14.3,14.4,14.4,14.5,14.6],aluminyum:[158,160,159,161,162,164,163,165,166,167,168,169],bakir:[388,392,395,393,398,402,405,404,408,411,414,416],kaucuk:[94.2,94.0,94.6,95.1,94.8,95.3,95.6,95.2,95.9,96.1,95.8,96.0],pamuk:[148,147,146,146,145,144,144,143,143,142,142,141],kagit:[26.1,26.3,26.6,26.8,27.0,27.1,27.3,27.2,27.4,27.6,27.5,27.6],cam:[18.4,18.6,18.7,18.9,19.0,19.1,19.2,19.3,19.4,19.4,19.5,19.6]};`);

// 4) Bütçe eşlemesi
rep(`cats:['metal','plastik','tekstil','gida'],limit:9000000`,`cats:['metal','plastik','tekstil','gida','aluminyum','bakir','kaucuk','pamuk','kagit','cam'],limit:9000000`);

// 5) Asistan: yeni sektör anahtar kelimeleri (Türkçe karakterler \u ile; çeviri katmanı dokunmasın)
rep(String.raw`else if(/ un |bu\u011fday|unu|flour|wheat/.test(' '+lc+' '))q.cat='gida';`,
 String.raw`else if(/ un |bu\u011fday|unu|flour|wheat/.test(' '+lc+' '))q.cat='gida';
  if(/alüminyum|aluminyum|alumin/.test(lc))q.cat='aluminyum';else if(/bakır|copper/.test(lc))q.cat='bakir';else if(/kauçuk|epdm|rubber|conta|gasket/.test(lc))q.cat='kaucuk';else if(/iplik|yarn/.test(lc)||(/pamuk|cotton/.test(lc)&&q.cat!=='tekstil'))q.cat='pamuk';else if(/kağıt|karton|mukavva|kraft|paper|cardboard/.test(lc))q.cat='kagit';else if(/düzcam| cam |glass/.test(' '+lc+' '))q.cat='cam';`);

// 6) Tasarruf kutusu yalnızca gerçek bir tasarruf varken gösterilir
rep(`'<div class="callout"><b>Tasarruf:</b> Önerilen ilk tedarikçi, uygun tekliflerin ortalamasına göre bu siparişte yaklaşık '+tl(Math.max(0,sav))+' daha avantajlı (kapıda toplam maliyet, bugünkü değerle).</div></section>';`,
 `(sav>0?'<div class="callout"><b>Tasarruf:</b> Önerilen ilk tedarikçi, uygun tekliflerin ortalamasına göre bu siparişte yaklaşık '+tl(sav)+' daha avantajlı (kapıda toplam maliyet, bugünkü değerle).</div>':'')+'</section>';`);

// 7) İddia ile kodun tutması: asistan kural tabanlı; göstergeler örnek kayıtlardan hesaplanır
rep(`<div class="eyebrow">Yapay zekâ destekli</div>`,`<div class="eyebrow">Kural tabanlı asistan</div>`);
rep(`İhtiyacınızı kendi cümlelerinizle yazın; asistan teklif talebini hazırlar, ağdaki doğrulanmış tedarikçileri karşılaştırır ve gerekçesiyle önerir. Puanlar yapay zekâ ile değil, zincirdeki kayıtlardan hesaplanır.`,
 `İhtiyacınızı kendi cümlelerinizle yazın; asistan teklif talebini hazırlar, ağdaki doğrulanmış tedarikçileri karşılaştırır ve gerekçesiyle önerir. Prototipte istek kural tabanlı ayrıştırılır; puanlar tedarikçi karnelerinden hesaplanır.`);
rep(`Tüm göstergeler Solana üzerindeki kayıtlardan hesaplanır.`,`Göstergeler sipariş, teslimat ve kalite kayıtlarından hesaplanır; her kaydın özeti Solana’ya yazılır.`);

fs.writeFileSync(f,s);console.log('sector ok');
