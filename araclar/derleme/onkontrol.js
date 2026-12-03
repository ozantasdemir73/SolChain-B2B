/* SolChain B2B · automatic document pre-check (runs in the browser, no API key).
   It reads the text layer of a PDF and compares it with what was typed in.
   It never verifies a document: a person still checks the official source. */
(function (root) {
'use strict';
var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';

// Upper-case ASCII, so that "İğdır Soğutma" and "IGDIR SOGUTMA" compare equal.
function fold(s) {
  return String(s == null ? '' : s).replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}
function iso(y, m, d) {
  y = +y; m = +m; d = +d;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}
var MONTHS = { OCAK: 1, SUBAT: 2, MART: 3, NISAN: 4, MAYIS: 5, HAZIRAN: 6, TEMMUZ: 7, AGUSTOS: 8, EYLUL: 9, EKIM: 10, KASIM: 11, ARALIK: 12,
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6, JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12 };
// All dates in folded text, with their position.
function dates(t) {
  var out = [], m, re = /\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})\b|\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{1,2})\s+([A-Z]{3,9})\s+(\d{4})\b/g;
  while ((m = re.exec(t))) {
    var d = m[1] ? iso(m[3], m[2], m[1]) : m[4] ? iso(m[4], m[5], m[6]) : MONTHS[m[8]] ? iso(m[9], MONTHS[m[8]], m[7]) : null;
    if (d) out.push({ d: d, i: m.index });
  }
  return out;
}
// Turkish tax number (VKN): 10 digits with a check digit.
function vknOk(s) {
  if (!/^\d{10}$/.test(s)) return false;
  var sum = 0;
  for (var i = 0; i < 9; i++) {
    var t = (+s[i] + 9 - i) % 10, v = (t * Math.pow(2, 9 - i)) % 9;
    if (t !== 0 && v === 0) v = 9;
    sum += v;
  }
  return (10 - (sum % 10)) % 10 === +s[9];
}
function near(t, ds, labels) {   // first date within 60 characters after one of the labels
  for (var k = 0; k < labels.length; k++) {
    var i = t.indexOf(labels[k]);
    if (i < 0) continue;
    for (var j = 0; j < ds.length; j++) if (ds[j].i > i && ds[j].i - i < labels[k].length + 60) return ds[j].d;
  }
  return null;
}
// What can be read from the document itself.
function read(text) {
  var t = fold(text).replace(/\s+/g, ' ').trim(), ds = dates(t);
  var code = /(?:BARKOD|DOGRULAMA KODU|ONAY KODU|BARCODE)\s*(?:NO|NUMARASI|NUMBER)?\s*[:.]?\s*([A-Z0-9][A-Z0-9-]{6,39})/.exec(t);
  return {
    t: t, dates: ds,
    vkn: (t.match(/\b\d{10}\b/g) || []).filter(vknOk),
    code: code && /\d/.test(code[1]) ? code[1] : null,
    issued: near(t, ds, ['DUZENLEME TARIHI', 'DUZENLENME TARIHI', 'VERILIS TARIHI', 'BELGE TARIHI', 'ISSUE DATE', 'DATE OF ISSUE']),
    until: near(t, ds, ['GECERLILIK TARIHI', 'GECERLILIK BITIS', 'SON GECERLILIK', 'GECERLILIK SURESI', 'VALID UNTIL', 'EXPIRY DATE'])
  };
}
var STOP = /^(VE|SAN|SANAYI|TIC|TICARET|LTD|LIMITED|STI|SIRKETI|ANONIM|AS|A|S|INC|GMBH|CO|THE|AND|PAZ|PAZARLAMA|ITH|IHR|ITHALAT|IHRACAT)$/;
function words(s) { return fold(s).split(/[^A-Z0-9]+/).filter(Boolean); }
function nameIn(name, t) {       // 'yes' | 'part' | 'no' | null (nothing to compare)
  var w = words(name).filter(function (x) { return !STOP.test(x) && x.length > 1; });
  if (!w.length) return null;
  var have = {}; words(t).forEach(function (x) { have[x] = 1; });
  var n = w.filter(function (x) { return have[x]; }).length;
  return n === w.length ? 'yes' : n ? 'part' : 'no';
}
var TYPE = {
  activity_certificate: /FAALIYET/, sgk_no_debt: /(SOSYAL GUVENLIK|SGK)[\s\S]*BORC|BORC[\s\S]*(SOSYAL GUVENLIK|SGK)/, tax_certificate: /VERGI LEVHASI/,
  tse_certificate: /\bTSE\b|TURK STANDARD/, iso_certificate: /\bISO\b|\bIATF\b/, lab_report: /RAPOR|REPORT|ANALIZ|DENEY|MUAYENE|INSPECTION/,
  accreditation: /AKREDIT|ACCREDIT|TURKAK/, bank_guarantee: /TEMINAT|GUARANTEE/
};

/* doc: the typed-in record. c: {today, name, taxId, maxAge, text, sha, dupOther, dupOwn}
   text === null means the file has no readable text (scan or photo). */
function analyze(doc, c, lang) {
  var out = [], tr = lang === 'tr';
  function add(s, a, b) { out.push({ s: s, m: tr ? a : b }); }
  if (c.sha && doc.file_sha256) {
    if (c.sha === doc.file_sha256) add('ok', 'Dosya yüklendiğinden beri değişmemiş', 'File unchanged since upload');
    else add('bad', 'Dosya, yüklenen dosyayla aynı değil', 'File differs from the one uploaded');
  }
  if (c.dupOther) add('bad', 'Aynı dosyayı başka bir şirket de yüklemiş', 'Another company uploaded the same file');
  else if (c.dupOwn) add('warn', 'Bu dosya daha önce de yüklenmiş', 'This file was uploaded before');
  if (doc.issued_on && doc.issued_on > c.today) add('bad', 'Veriliş tarihi gelecekte', 'Issue date is in the future');
  if (doc.valid_until && doc.valid_until < c.today) add('bad', 'Belgenin süresi dolmuş', 'The document has expired');
  if (c.maxAge) {
    if (!doc.issued_on) add('warn', 'Veriliş tarihi girilmemiş; en çok ' + c.maxAge + ' günlük olmalı', 'Issue date missing; must be at most ' + c.maxAge + ' days old');
    else {
      var age = Math.round((Date.parse(c.today) - Date.parse(doc.issued_on)) / 864e5);
      if (age > c.maxAge) add('bad', 'Belge ' + age + ' günlük; en çok ' + c.maxAge + ' günlük olmalı', 'Document is ' + age + ' days old; limit is ' + c.maxAge);
      else if (age >= 0) add('ok', 'Belge yeterince yeni (' + age + ' günlük)', 'Recent enough (' + age + ' days old)');
    }
  }
  if (c.text === undefined) return out;
  var r = c.text ? read(c.text) : null;
  if (!r || r.t.replace(/[^A-Z0-9]/g, '').length < 30) {
    add('warn', 'Dosyadaki yazı okunamadı (tarama ya da fotoğraf); içeriği gözle kontrol edin', 'No readable text (scan or photo); check the content by eye');
    return out;
  }
  var n = nameIn(c.name, r.t);
  if (n === 'yes') add('ok', 'Firma adı belgede geçiyor', 'Company name found in the document');
  else if (n === 'part') add('warn', 'Firma adının yalnızca bir kısmı belgede geçiyor', 'Only part of the company name found');
  else if (n === 'no') add('bad', 'Firma adı belgede geçmiyor: ' + c.name, 'Company name not found: ' + c.name);
  if (c.taxId) {
    if (r.t.indexOf(c.taxId) >= 0) add('ok', 'Vergi numarası eşleşiyor', 'Tax number matches');
    else if (r.vkn.length) add('bad', 'Belgede başka bir vergi numarası var: ' + r.vkn[0], 'Document shows another tax number: ' + r.vkn[0]);
  }
  var k = TYPE[doc.doc_type];
  if (k) {
    if (k.test(r.t)) add('ok', 'Belge türü uyuyor', 'Document type matches');
    else add('warn', 'İçerik, seçilen belge türüne benzemiyor', 'Content does not look like the selected type');
  }
  function has(d) { return r.dates.some(function (x) { return x.d === d; }); }
  if (r.dates.length) {
    if (doc.issued_on && !has(doc.issued_on)) add('warn', 'Girilen veriliş tarihi belgede bulunamadı', 'Issue date not found in the document');
    if (doc.valid_until && !has(doc.valid_until)) add('warn', 'Girilen bitiş tarihi belgede bulunamadı', 'End date not found in the document');
  }
  if (r.until && r.until < c.today && r.until !== doc.valid_until) add('bad', 'Belgede yazan geçerlilik tarihi geçmiş: ' + r.until, 'Validity date printed on the document has passed: ' + r.until);
  if (doc.barcode) {
    var sq = function (x) { return fold(x).replace(/[^A-Z0-9]/g, ''); };
    if (sq(r.t).indexOf(sq(doc.barcode)) >= 0) add('ok', 'Barkod belgede geçiyor', 'Barcode found in the document');
    else add('warn', 'Girilen barkod belgede bulunamadı', 'Barcode not found in the document');
  }
  return out;
}

var lib = null;
function pdfText(buf) {          // resolves to text, or null when it cannot be read
  if (!lib) lib = import(PDFJS + 'pdf.min.mjs').then(function (m) { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m; });
  return lib.then(function (m) {
    return m.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise;
  }).then(function (pdf) {
    var out = [], n = Math.min(pdf.numPages, 5), p = Promise.resolve();
    for (var i = 1; i <= n; i++) (function (i) {
      p = p.then(function () { return pdf.getPage(i); }).then(function (pg) { return pg.getTextContent(); })
        .then(function (tc) { out.push(tc.items.map(function (x) { return x.str + (x.hasEOL ? '\n' : ' '); }).join('')); });
    })(i);
    return p.then(function () { pdf.destroy(); return out.join('\n'); });
  }).catch(function (e) { lib = null; console.warn('[SolChain] PDF text', e); return null; });
}

var api = { read: read, analyze: analyze, vknOk: vknOk, pdfText: pdfText };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.scCheck = api;
})(typeof window !== 'undefined' ? window : this);
