// SolChain B2B · doldurulabilir geri bildirim formu (PDF)
// Kullanım: node olustur.js <cikti.pdf>   (pdf-lib ve @pdf-lib/fontkit gerekir)
// Sorular Google Formdakilerle aynıdır. Kişisel isim/e-posta içermez.
const fs = require('fs');
const { PDFDocument, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');

const OUT = process.argv[2] || 'SolChain-B2B-Geri-Bildirim-Formu.pdf';
const TEAL = rgb(0.051, 0.42, 0.431), NAVY = rgb(0.059, 0.11, 0.133), INK = rgb(0.063, 0.102, 0.125);
const MUTED = rgb(0.333, 0.388, 0.427), LINE = rgb(0.847, 0.875, 0.894), SOFT = rgb(0.973, 0.98, 0.984), WHITE = rgb(1, 1, 1);
const W = 595.28, H = 841.89, M = 44, CW = W - 2 * M, BOTTOM = 58;

(async () => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle('SolChain B2B Geri Bildirim Formu');
  doc.setAuthor('SolChain B2B');
  doc.setSubject('Tedarikçi süreçleri geri bildirim formu');
  doc.setCreator('SolChain B2B');
  doc.setProducer('SolChain B2B');
  const F = await doc.embedFont(fs.readFileSync('C:/Windows/Fonts/arial.ttf'), { subset: false });
  const B = await doc.embedFont(fs.readFileSync('C:/Windows/Fonts/arialbd.ttf'), { subset: true });
  const form = doc.getForm();
  let page, y, pageNo = 0, q = 0;

  function wrap(str, font, size, width) {
    const out = [];
    for (const para of String(str).split('\n')) {
      let line = '';
      for (const w of para.split(' ')) {
        const t = line ? line + ' ' + w : w;
        if (font.widthOfTextAtSize(t, size) > width && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  function newPage() {
    page = doc.addPage([W, H]); pageNo++;
    if (pageNo === 1) {
      page.drawRectangle({ x: 0, y: H - 150, width: W, height: 150, color: NAVY });
      page.drawRectangle({ x: M, y: H - 62, width: 26, height: 26, color: TEAL });
      page.drawText('SC', { x: M + 4.5, y: H - 54.5, size: 11, font: B, color: WHITE });
      page.drawText('SolChain B2B', { x: M + 36, y: H - 55, size: 16, font: B, color: WHITE });
      page.drawText('Tedarikçi süreçleri geri bildirim formu', { x: M, y: H - 95, size: 19, font: B, color: WHITE });
      let yy = H - 116;
      for (const l of wrap('Sektördeki gerçek ihtiyaçları anlamak için hazırlandı; satış amacı taşımaz. Yaklaşık 5 dakika sürer. Firma ve iletişim bilgileri isteğe bağlıdır.', F, 9.5, CW)) {
        page.drawText(l, { x: M, y: yy, size: 9.5, font: F, color: rgb(0.78, 0.83, 0.85) }); yy -= 13;
      }
      y = H - 172;
    } else {
      page.drawRectangle({ x: 0, y: H - 30, width: W, height: 30, color: NAVY });
      page.drawText('SolChain B2B · Geri bildirim formu', { x: M, y: H - 19, size: 9, font: B, color: WHITE });
      y = H - 54;
    }
    page.drawLine({ start: { x: M, y: 40 }, end: { x: W - M, y: 40 }, thickness: 0.6, color: LINE });
    page.drawText('Doldurduktan sonra kaydedip, bu formu size gönderen e-postaya yanıt olarak ekleyin.', { x: M, y: 27, size: 8, font: F, color: MUTED });
    page.drawText(String(pageNo), { x: W - M - 6, y: 27, size: 8, font: F, color: MUTED });
  }
  function ensure(h) { if (y - h < BOTTOM) newPage(); }
  function para(str, { size = 9.5, font = F, color = INK, indent = 0, gap = 3, width = CW - indent } = {}) {
    const lines = wrap(str, font, size, width);
    ensure(lines.length * (size + 3) + gap);
    for (const l of lines) { page.drawText(l, { x: M + indent, y: y - size, size, font, color }); y -= size + 3; }
    y -= gap;
  }
  function section(t) {
    ensure(60); y -= 8;
    page.drawRectangle({ x: M, y: y - 15, width: 3.5, height: 15, color: TEAL });
    page.drawText(t, { x: M + 10, y: y - 12.5, size: 13, font: B, color: TEAL });
    y -= 26;
  }
  function question(t, help) {
    q++;
    const lines = wrap(q + '. ' + t, B, 10, CW);
    ensure(lines.length * 13 + 30);
    for (const l of lines) { page.drawText(l, { x: M, y: y - 10, size: 10, font: B, color: INK }); y -= 13; }
    if (help) { for (const l of wrap(help, F, 8.5, CW)) { page.drawText(l, { x: M, y: y - 8.5, size: 8.5, font: F, color: MUTED }); y -= 11; } }
    y -= 5;
  }
  function textField(name, { h = 20, width = CW, x = M, multiline = false } = {}) {
    ensure(h + 6);
    const tf = form.createTextField(name);
    if (multiline) tf.enableMultiline();
    tf.addToPage(page, { x, y: y - h, width, height: h, font: F, borderColor: LINE, backgroundColor: SOFT, borderWidth: 1 });
    tf.setFontSize(multiline ? 9.5 : 10);
    y -= h + 10;
    return tf;
  }
  function radios(name, options, { cols = 2, other = false } = {}) {
    const rg = form.createRadioGroup(name);
    const colW = CW / cols, rows = Math.ceil(options.length / cols);
    for (let r = 0; r < rows; r++) {
      let rowH = 0;
      for (let c = 0; c < cols; c++) { const i = r * cols + c; if (i < options.length) rowH = Math.max(rowH, wrap(options[i], F, 9.5, colW - 22).length); }
      const h = rowH * 12.5 + 4; ensure(h);
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c; if (i >= options.length) continue;
        const x = M + c * colW;
        rg.addOptionToPage('s' + (i + 1), page, { x, y: y - 11, width: 10, height: 10, borderColor: TEAL, borderWidth: 1, backgroundColor: WHITE });
        let ly = y;
        for (const l of wrap(options[i], F, 9.5, colW - 22)) { page.drawText(l, { x: x + 16, y: ly - 9.5, size: 9.5, font: F, color: INK }); ly -= 12.5; }
      }
      y -= h;
    }
    if (other) { ensure(24); page.drawText('Diğer:', { x: M, y: y - 13, size: 9.5, font: F, color: MUTED }); const yy = y; y = yy; textField(name + '_diger', { h: 18, x: M + 36, width: CW - 36 }); }
    else y -= 6;
    return rg;
  }
  function checks(name, options, { cols = 2, other = false } = {}) {
    const colW = CW / cols, rows = Math.ceil(options.length / cols);
    for (let r = 0; r < rows; r++) {
      ensure(17);
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c; if (i >= options.length) continue;
        const x = M + c * colW;
        form.createCheckBox(name + '_' + (i + 1)).addToPage(page, { x, y: y - 11, width: 10, height: 10, borderColor: TEAL, borderWidth: 1, backgroundColor: WHITE });
        page.drawText(options[i], { x: x + 16, y: y - 9.5, size: 9.5, font: F, color: INK });
      }
      y -= 17;
    }
    if (other) { ensure(24); page.drawText('Diğer:', { x: M, y: y - 13, size: 9.5, font: F, color: MUTED }); textField(name + '_diger', { h: 18, x: M + 36, width: CW - 36 }); }
    else y -= 6;
  }
  function scale(name, left, right) {
    ensure(30);
    const rg = form.createRadioGroup(name);
    page.drawText(left, { x: M, y: y - 10, size: 9, font: F, color: MUTED });
    const x0 = M + 110;
    for (let i = 1; i <= 5; i++) {
      const x = x0 + (i - 1) * 42;
      rg.addOptionToPage('p' + i, page, { x, y: y - 12, width: 11, height: 11, borderColor: TEAL, borderWidth: 1, backgroundColor: WHITE });
      page.drawText(String(i), { x: x + 15, y: y - 10, size: 9.5, font: B, color: INK });
    }
    page.drawText(right, { x: x0 + 5 * 42 + 6, y: y - 10, size: 9, font: F, color: MUTED });
    y -= 26;
  }
  function grid(prefix, rows) {
    const labelW = CW - 5 * 30 - 8, gx = M + labelW + 8;
    ensure(40);
    for (let i = 1; i <= 5; i++) page.drawText(String(i), { x: gx + (i - 1) * 30 + 2.5, y: y - 10, size: 9.5, font: B, color: TEAL });
    y -= 16;
    rows.forEach((label, k) => {
      const lines = wrap(label, F, 9.3, labelW);
      const h = Math.max(18, lines.length * 12 + 6);
      ensure(h);
      if (k % 2 === 0) page.drawRectangle({ x: M - 4, y: y - h + 2, width: CW + 8, height: h, color: SOFT });
      let ly = y - 3;
      for (const l of lines) { page.drawText(l, { x: M, y: ly - 9.3, size: 9.3, font: F, color: INK }); ly -= 12; }
      const rg = form.createRadioGroup(prefix + '_' + (k + 1));
      for (let i = 1; i <= 5; i++) rg.addOptionToPage('p' + i, page, { x: gx + (i - 1) * 30, y: y - (h / 2) - 4, width: 11, height: 11, borderColor: TEAL, borderWidth: 1, backgroundColor: WHITE });
      y -= h;
    });
    y -= 8;
  }

  newPage();

  section('1. Firma bilgileri');
  question('Firma adı', 'İsteğe bağlı'); textField('firma_adi');
  question('Sektörünüz');
  radios('sektor', ['Soğuk oda ve soğutma', 'Metal ve metal işleme', 'Plastik ve kauçuk', 'Kimya', 'Tekstil', 'Gıda', 'Ambalaj ve kağıt', 'Makine', 'Otomotiv yan sanayi', 'Yapı malzemeleri'], { cols: 2, other: true });
  question('Firmanızın tedarik zincirindeki yeri');
  radios('zincirdeki_yer', ['Üreticiyiz (hammadde / parça satın alıyoruz)', 'Tedarikçiyiz (üreticilere satış yapıyoruz)', 'İkisi de'], { cols: 1 });
  question('Çalışan sayısı');
  radios('calisan_sayisi', ['1–19', '20–49', '50–249', '250 ve üzeri'], { cols: 4 });
  question('Göreviniz');
  radios('gorev', ['Satın alma / tedarik', 'Kalite', 'Üretim / planlama', 'Genel müdür / firma sahibi', 'Finans / muhasebe'], { cols: 2, other: true });

  section('2. Bugün nasıl çalışıyorsunuz?');
  question('Tedarikçi belgelerini (sertifika, faaliyet belgesi, test raporu vb.) nasıl takip ediyorsunuz?', 'Birden fazla seçebilirsiniz.');
  checks('belge_takibi', ['E-posta', 'Fiziksel klasör / dosya', 'Excel veya Google E-Tablolar', 'ERP sistemi', 'Satın alma yazılımı', 'Düzenli olarak takip etmiyoruz'], { cols: 2, other: true });
  question('Satın alma veya ERP için kullandığınız bir yazılım varsa adı nedir?', 'İsteğe bağlı'); textField('kullanilan_yazilim');
  question('Son 12 ayda eksik, süresi dolmuş veya şüpheli bir tedarikçi belgesi yüzünden sorun yaşadınız mı?');
  radios('belge_sorunu', ['Hiç yaşamadık', '1–2 kez', '3 kez veya daha fazla', 'Bilmiyorum'], { cols: 4 });
  question('Geç veya hatalı (eksik miktar, kalite dışı) teslimat ne sıklıkla oluyor?');
  radios('gec_teslimat', ['Nadiren', 'Ayda bir civarı', 'Haftada bir veya daha sık', 'Bilmiyorum'], { cols: 2 });
  question('Müşteriniz veya bir denetçi belge istediğinde, ilgili tedarikçi belgelerini toplamak ne kadar sürüyor?');
  radios('belge_toplama', ['Birkaç saat', '1–2 gün', '3 gün veya daha fazla', 'Böyle bir talep olmuyor'], { cols: 2 });
  question('Tedarikçiyle bir anlaşmazlıkta (teslim tarihi, miktar, kalite) kimin haklı olduğunu kanıtlamak ne kadar zor?');
  scale('kanit_zorlugu', 'Hiç zor değil', 'Çok zor');

  section('3. Sizin için ne kadar önemli?');
  question('Aşağıdakiler sizin için ne kadar önemli?', '1 = önemsiz, 5 = çok önemli');
  grid('onem', [
    'Tedarikçi belgelerinin resmi kaynaktan (e-Devlet, TSE, TÜRKAK) bağımsız olarak doğrulanması',
    'Belgenin süresi dolmadan önceden uyarı alınması',
    'Sektöre göre zorunlu belgelerin listelenmesi ve eksiklerin görünmesi',
    'Tedarikçinin belgelerini bir kez yükleyip tüm müşterilerinin görebilmesi',
    'Teslimat ve kalite kayıtlarının iki tarafça tutulması ve sonradan değiştirilememesi',
    'Gerçek teslimat ve kalite verisine dayalı tedarikçi karnesi',
    'Teslim ve kalite onayına bağlı şartlı ödeme (emanet)']);
  question('Tedarikçi süreçlerinde size en çok zaman kaybettiren veya en çok sorun çıkaran konu nedir?', 'Yaşadığınız son bir örneği yazabilirsiniz.');
  textField('en_buyuk_sorun', { h: 70, multiline: true });

  section('4. Ücretlendirme');
  question('Böyle bir hizmetin ücretini sizce kim ödemeli?');
  radios('kim_oder', ['Alıcı (üretici)', 'Tedarikçi ("doğrulanmış tedarikçi" olmak için)', 'İkisi birlikte', 'Emin değilim'], { cols: 2 });
  question('Bu sorunları çözen bir hizmet için firmanız aylık ne kadar ayırabilir?', 'İsteğe bağlı');
  radios('butce', ['Ücret ödemezdik', '500 TL altı', '500–1.500 TL', '1.500–5.000 TL', '5.000 TL üzeri', 'Bilmiyorum'], { cols: 3 });

  section('5. Pilot ve iletişim');
  para('Pilot: 2 ay boyunca, ücretsiz olarak, gerçek tedarikçilerinizden 2–3 tanesiyle belgeleri ve siparişleri SolChain B2B üzerinde takip etmek.', { size: 9, color: MUTED, gap: 6 });
  question('2 aylık ücretsiz bir pilota katılmak ister misiniz?');
  radios('pilot', ['Evet', 'Belki, önce daha fazla bilgi almak isterim', 'Hayır'], { cols: 3 });
  question('İletişim bilgileri', 'İsteğe bağlı');
  ensure(70);
  const lab = (t, x) => page.drawText(t, { x, y: y - 9, size: 8.5, font: F, color: MUTED });
  lab('Ad soyad', M); lab('E-posta', M + CW / 2 + 5); y -= 13;
  { const yy = y; textField('ad_soyad', { width: CW / 2 - 5 }); y = yy; textField('eposta', { x: M + CW / 2 + 5, width: CW / 2 - 5 }); }
  lab('Telefon', M); y -= 13; textField('telefon', { width: CW / 2 - 5 });
  question('Eklemek istedikleriniz', 'İsteğe bağlı');
  textField('ekler', { h: 55, multiline: true });

  section('Kişisel verilerin korunması');
  para('Bu formda verdiğiniz bilgiler (isteğe bağlı ad, e-posta, telefon ve firma bilgileri) yalnızca SolChain B2B ekibi tarafından; ihtiyaç analizi yapmak ve talep etmeniz halinde sizinle iletişime geçmek amacıyla, açık rızanıza dayanarak işlenir. Üçüncü kişilerle paylaşılmaz ve satılmaz. Verilerinizin silinmesini veya düzeltilmesini istediğinizde, bu formu gönderdiğiniz e-posta adresine yazabilirsiniz (6698 sayılı KVKK md. 11).', { size: 8.8, color: MUTED, gap: 8 });
  ensure(30);
  form.createCheckBox('kvkk_onay').addToPage(page, { x: M, y: y - 11, width: 11, height: 11, borderColor: TEAL, borderWidth: 1, backgroundColor: WHITE });
  { let ly = y; for (const l of wrap('Yukarıdaki açıklamayı okudum; bilgilerimin bu amaçlarla işlenmesine onay veriyorum.', B, 9.5, CW - 18)) { page.drawText(l, { x: M + 18, y: ly - 9.5, size: 9.5, font: B, color: INK }); ly -= 12.5; } y = ly - 8; }
  para('Teşekkür ederiz! Demo: solchain-b2b.vercel.app · Çevrim içi form: forms.gle/MveWTcvh4JoH8VJ38', { size: 9, color: TEAL, font: B });

  form.updateFieldAppearances(F);
  fs.writeFileSync(OUT, await doc.save());
  console.log('ok', OUT, pageNo + ' sayfa', form.getFields().length + ' alan');
})().catch((e) => { console.error(e); process.exit(1); });
