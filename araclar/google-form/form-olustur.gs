/**
 * SolChain B2B · Şirket geri bildirim formu
 * script.google.com → Yeni proje → bu kodu yapıştır → "formOlustur" fonksiyonunu çalıştır.
 * Form ve yanıtların toplanacağı Google E-Tablo, çalıştıran kişinin Google Drive'ında oluşur.
 * Bağlantılar "Yürütme günlüğü"nde yazılır.
 */
function formOlustur() {
  var DEMO = 'https://solchain-b2b.vercel.app';
  var form = FormApp.create('SolChain B2B · Tedarikçi süreçleri geri bildirim formu');

  form.setTitle('SolChain B2B · Tedarikçi süreçleri geri bildirim formu')
    .setDescription(
      'Merhaba,\n\n' +
      'SolChain B2B, üreticiler ile hammadde ve parça tedarikçileri arasında tedarikçi belgelerinin doğrulanmasını, ' +
      'teslimat ve kalite kayıtlarının ortak tutulmasını sağlayan bir platform üzerinde çalışıyor.\n\n' +
      'Bu form, sektördeki gerçek ihtiyaçları anlamak için hazırlandı. Satış amacı taşımaz. ' +
      'Yaklaşık 4 dakika sürer; firma ve iletişim bilgileri isteğe bağlıdır.\n\n' +
      'Demoyu incelemek isterseniz: ' + DEMO)
    .setProgressBar(true)
    .setCollectEmail(false)
    .setAllowResponseEdits(false)
    .setLimitOneResponsePerUser(false)
    .setConfirmationMessage(
      'Teşekkür ederiz! Yanıtlarınız SolChain B2B ekibine ulaştı. ' +
      'Pilot veya görüşme için iletişim bilgisi bıraktıysanız en kısa sürede size dönüş yapacağız.\n\n' +
      'Demo: ' + DEMO);

  // ---------- 1. Firma bilgileri ----------
  form.addSectionHeaderItem().setTitle('1. Firma bilgileri');
  form.addTextItem().setTitle('Firma adı').setHelpText('İsteğe bağlı');
  form.addMultipleChoiceItem().setTitle('Sektörünüz')
    .setChoiceValues(['Soğuk oda ve soğutma', 'Metal ve metal işleme', 'Plastik ve kauçuk', 'Kimya',
      'Tekstil', 'Gıda', 'Ambalaj ve kağıt', 'Makine', 'Otomotiv yan sanayi', 'Yapı malzemeleri'])
    .showOtherOption(true).setRequired(true);
  form.addMultipleChoiceItem().setTitle('Firmanızın tedarik zincirindeki yeri')
    .setChoiceValues(['Üreticiyiz (hammadde / parça satın alıyoruz)', 'Tedarikçiyiz (üreticilere satış yapıyoruz)', 'İkisi de'])
    .setRequired(true);
  form.addMultipleChoiceItem().setTitle('Çalışan sayısı')
    .setChoiceValues(['1–19', '20–49', '50–249', '250 ve üzeri']).setRequired(true);
  form.addMultipleChoiceItem().setTitle('Göreviniz')
    .setChoiceValues(['Satın alma / tedarik', 'Kalite', 'Üretim / planlama', 'Genel müdür / firma sahibi', 'Finans / muhasebe'])
    .showOtherOption(true).setRequired(true);

  // ---------- 2. Bugünkü durum ----------
  form.addPageBreakItem().setTitle('2. Bugün nasıl çalışıyorsunuz?');
  form.addCheckboxItem().setTitle('Tedarikçi belgelerini (sertifika, faaliyet belgesi, test raporu vb.) nasıl takip ediyorsunuz?')
    .setHelpText('Birden fazla seçebilirsiniz.')
    .setChoiceValues(['E-posta', 'Fiziksel klasör / dosya', 'Excel veya Google E-Tablolar', 'ERP sistemi',
      'Satın alma yazılımı', 'Düzenli olarak takip etmiyoruz'])
    .showOtherOption(true).setRequired(true);
  form.addTextItem().setTitle('Satın alma veya ERP için kullandığınız bir yazılım varsa adı nedir?').setHelpText('İsteğe bağlı');
  form.addMultipleChoiceItem().setTitle('Son 12 ayda eksik, süresi dolmuş veya şüpheli bir tedarikçi belgesi yüzünden sorun yaşadınız mı?')
    .setChoiceValues(['Hiç yaşamadık', '1–2 kez', '3 kez veya daha fazla', 'Bilmiyorum']).setRequired(true);
  form.addMultipleChoiceItem().setTitle('Geç veya hatalı (eksik miktar, kalite dışı) teslimat ne sıklıkla oluyor?')
    .setChoiceValues(['Nadiren', 'Ayda bir civarı', 'Haftada bir veya daha sık', 'Bilmiyorum']).setRequired(true);
  form.addMultipleChoiceItem().setTitle('Müşteriniz veya bir denetçi belge istediğinde, ilgili tedarikçi belgelerini toplamak ne kadar sürüyor?')
    .setChoiceValues(['Birkaç saat', '1–2 gün', '3 gün veya daha fazla', 'Böyle bir talep olmuyor']).setRequired(true);
  form.addScaleItem().setTitle('Tedarikçiyle bir anlaşmazlıkta (teslim tarihi, miktar, kalite) kimin haklı olduğunu kanıtlamak ne kadar zor?')
    .setBounds(1, 5).setLabels('Hiç zor değil', 'Çok zor').setRequired(true);

  // ---------- 3. Sizin için önemi ----------
  form.addPageBreakItem().setTitle('3. Sizin için ne kadar önemli?');
  form.addGridItem().setTitle('Aşağıdakiler sizin için ne kadar önemli?')
    .setHelpText('1 = önemsiz, 5 = çok önemli')
    .setRows([
      'Tedarikçi belgelerinin resmi kaynaktan (e-Devlet, TSE, TÜRKAK) bağımsız olarak doğrulanması',
      'Belgenin süresi dolmadan önceden uyarı alınması',
      'Sektöre göre zorunlu belgelerin listelenmesi ve eksiklerin görünmesi',
      'Tedarikçinin belgelerini bir kez yükleyip tüm müşterilerinin görebilmesi',
      'Teslimat ve kalite kayıtlarının iki tarafça tutulması ve sonradan değiştirilememesi',
      'Gerçek teslimat ve kalite verisine dayalı tedarikçi karnesi',
      'Teslim ve kalite onayına bağlı şartlı ödeme (emanet)'])
    .setColumns(['1', '2', '3', '4', '5'])
    .setRequired(true);
  form.addParagraphTextItem().setTitle('Tedarikçi süreçlerinde size en çok zaman kaybettiren veya en çok sorun çıkaran konu nedir?')
    .setHelpText('İsteğe bağlı, ama en değerli soru bu. Yaşadığınız son bir örneği yazabilirsiniz.');

  // ---------- 4. Ücretlendirme ----------
  form.addPageBreakItem().setTitle('4. Ücretlendirme');
  form.addMultipleChoiceItem().setTitle('Böyle bir hizmetin ücretini sizce kim ödemeli?')
    .setChoiceValues(['Alıcı (üretici)', 'Tedarikçi ("doğrulanmış tedarikçi" olmak için)', 'İkisi birlikte', 'Emin değilim'])
    .setRequired(true);
  form.addMultipleChoiceItem().setTitle('Bu sorunları çözen bir hizmet için firmanız aylık ne kadar ayırabilir?')
    .setHelpText('İsteğe bağlı')
    .setChoiceValues(['Ücret ödemezdik', '500 TL altı', '500–1.500 TL', '1.500–5.000 TL', '5.000 TL üzeri', 'Bilmiyorum']);

  // ---------- 5. Pilot ve iletişim ----------
  form.addPageBreakItem().setTitle('5. Pilot ve iletişim')
    .setHelpText('Pilot: 2 ay boyunca, ücretsiz olarak, gerçek tedarikçilerinizden 2–3 tanesiyle belgeleri ve siparişleri SolChain B2B üzerinde takip etmek.');
  form.addMultipleChoiceItem().setTitle('2 aylık ücretsiz bir pilota katılmak ister misiniz?')
    .setChoiceValues(['Evet', 'Belki, önce daha fazla bilgi almak isterim', 'Hayır']).setRequired(true);
  form.addTextItem().setTitle('Ad soyad').setHelpText('İsteğe bağlı');
  form.addTextItem().setTitle('E-posta').setHelpText('İsteğe bağlı')
    .setValidation(FormApp.createTextValidation().requireTextIsEmail().setHelpText('Geçerli bir e-posta adresi girin.').build());
  form.addTextItem().setTitle('Telefon').setHelpText('İsteğe bağlı');
  form.addParagraphTextItem().setTitle('Eklemek istedikleriniz').setHelpText('İsteğe bağlı');

  // ---------- KVKK ----------
  form.addSectionHeaderItem().setTitle('Kişisel verilerin korunması')
    .setHelpText(
      'Bu formda verdiğiniz bilgiler (isteğe bağlı ad, e-posta, telefon ve firma bilgileri) yalnızca SolChain B2B ' +
      'ekibi tarafından; ihtiyaç analizi yapmak ve talep etmeniz halinde sizinle iletişime geçmek amacıyla, ' +
      'açık rızanıza dayanarak işlenir. Üçüncü kişilerle paylaşılmaz ve satılmaz. Yanıtlar Google Formlar ' +
      'altyapısında saklanır; bu nedenle verileriniz yurt dışındaki sunucularda tutulabilir. Verilerinizin silinmesini ' +
      'veya düzeltilmesini istediğinizde krkmzseyda1@gmail.com adresine yazabilirsiniz (6698 sayılı KVKK md. 11).');
  form.addCheckboxItem().setTitle('Onay')
    .setChoiceValues(['Yukarıdaki açıklamayı okudum; bilgilerimin bu amaçlarla işlenmesine ve yurt dışında saklanmasına onay veriyorum.'])
    .setRequired(true);

  // ---------- Yanıt tablosu ----------
  var ss = SpreadsheetApp.create('SolChain B2B · Geri bildirim yanıtları');
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  Logger.log('PAYLAŞILACAK FORM BAĞLANTISI: ' + form.getPublishedUrl());
  Logger.log('Kısa bağlantı: ' + form.shortenFormUrl(form.getPublishedUrl()));
  Logger.log('Formu düzenleme: ' + form.getEditUrl());
  Logger.log('Yanıtlar (Google E-Tablo): ' + ss.getUrl());
}
