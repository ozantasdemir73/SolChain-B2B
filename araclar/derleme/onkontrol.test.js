// node onkontrol.test.js
const assert = require('assert');
const { read, analyze, vknOk } = require('./onkontrol.js');
const has = (r, s, part) => r.some((x) => x.s === s && x.m.includes(part));

// Public tax numbers of listed companies, and the same numbers with one digit changed.
for (const v of ['8790017566', '6220529513', '0730018000', '1750051846']) {
  assert(vknOk(v), 'valid VKN ' + v);
  assert(!vknOk(v.slice(0, 9) + ((+v[9] + 1) % 10)), 'broken VKN ' + v);
}

const sgk = `T.C. SOSYAL GÜVENLİK KURUMU  Borcu Yoktur Yazısı
Unvan: İĞDIR SOĞUTMA SANAYİ VE TİCARET LTD. ŞTİ.  Vergi No: 8790017566
Düzenleme Tarihi: 25.11.2026  Barkod No: SGK1-ABCD-2345`;
const r = read(sgk);
assert.deepStrictEqual([r.issued, r.code, r.vkn[0]], ['2026-11-25', 'SGK1-ABCD-2345', '8790017566']);

const doc = { doc_type: 'sgk_no_debt', issued_on: '2026-11-25', barcode: 'SGK1ABCD2345', file_sha256: 'aa' };
const ctx = { today: '2026-12-03', name: 'Iğdır Soğutma Ltd. Şti.', taxId: '8790017566', maxAge: 30, text: sgk, sha: 'aa' };
const good = analyze(doc, ctx, 'tr');
assert(good.every((x) => x.s === 'ok'), JSON.stringify(good.filter((x) => x.s !== 'ok')));

assert(has(analyze(doc, { ...ctx, name: 'Başka Metal A.Ş.' }, 'tr'), 'bad', 'Firma adı'));
assert(has(analyze(doc, { ...ctx, taxId: '6220529513' }, 'tr'), 'bad', 'başka bir vergi'));
assert(has(analyze(doc, { ...ctx, sha: 'bb' }, 'tr'), 'bad', 'aynı değil'));
assert(has(analyze(doc, { ...ctx, dupOther: 1 }, 'tr'), 'bad', 'başka bir şirket'));
assert(has(analyze({ ...doc, issued_on: '2026-09-01' }, ctx, 'tr'), 'bad', 'günlük'));
assert(has(analyze({ ...doc, valid_until: '2026-12-01' }, ctx, 'tr'), 'bad', 'süresi dolmuş'));
assert(has(analyze({ ...doc, doc_type: 'tax_certificate' }, ctx, 'tr'), 'warn', 'türüne'));
assert(has(analyze(doc, { ...ctx, text: null }, 'tr'), 'warn', 'okunamadı'));
assert(has(analyze(doc, { ...ctx, text: 'x' }, 'en'), 'warn', 'No readable text'));
const iso = 'ISO 9001:2015 Certificate. Iğdır Soğutma. Geçerlilik Tarihi: 3 Ekim 2026';
assert(has(analyze({ doc_type: 'iso_certificate' }, { today: '2026-12-03', name: 'Iğdır Soğutma', text: iso }, 'tr'), 'bad', 'geçmiş: 2026-10-03'));
console.log('onkontrol: all tests passed');
