# SolChain B2B

**Proof-based procurement and trust infrastructure between manufacturers and raw-material suppliers.**

> The spoiled star of the digital age has had enough applause; now the stage belongs to manufacturers and suppliers.

| | |
|---|---|
| **Live demo** | https://solchain-b2b.vercel.app · English: https://solchain-b2b.vercel.app/uygulama/?lang=en |
| **Proof on Solana devnet** | [A real record written from the demo](https://explorer.solana.com/tx/5XDtokqdf4RcBnR5AP8RzNWJsbBD3HgxEvZNGQQ54pCr934DmHj7aKAsGyPpSSw7VKjjFFt4v7Bvxt8gxTNVdGFz?cluster=devnet) |
| **Demo video** | [link] |

*All companies, amounts and records in the demo are example data.*

## The problem

In industrial purchasing, trust still lives on paper. Suppliers fear late or missing payments. Manufacturers fear late, short or off-spec deliveries. Neither side has a verifiable track record of the other, so every new relationship starts from zero.

## What SolChain B2B does

| | |
|---|---|
| **Purchasing assistant** | A buyer describes the need in plain language; the assistant drafts the request for quotation and ranks verified suppliers by quality, landed cost, lead time and payment terms. |
| **Two-sided scorecards** | Suppliers are scored on delivery, quality, declared-versus-measured capacity and certificates (levels Verified → Silver → Gold → Platinum, which cannot be bought). Suppliers see the buyer’s payment record too. |
| **Conditional payment** | A licensed payment institution holds the funds and releases them only after delivery and quality are confirmed. Bank guarantees and letters of credit are supported as alternatives. |
| **NFC goods receipt** | The supplier writes an NFC tag onto the pallet; the warehouse scans it with a phone. Order, lot and hash must match, so a wrong pallet or an altered tag is caught instantly. |
| **Three-way matching** | Order, counted quantity and e-invoice are compared; a difference above 2% blocks payment until a corrected invoice arrives. |
| **Tamper-proof documents** | Each document’s SHA-256 hash is recorded; change one character and verification fails. |
| **Risk early warning** | Expiring certificates, capacity gaps, single-source dependency and price movements are flagged before they become problems. |

## Solana’s role

Solana is the **proof layer only**: record type, order number and SHA-256 hash. Prices, company data and money never go on-chain; in Türkiye funds stay in TRY at a licensed payment institution.

- **Working today:** connect Phantom (devnet) with **Connect wallet** in the demo. Each workflow step is then written to Solana devnet as a real transaction through the Memo program (`Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo`). Steps that happen at the same moment are batched into one signature. The order record carries the SHA-256 hash of the order terms, so document verification is backed by an on-chain record. Each record links to Solana Explorer.
- **Cost observed:** 0.00008 SOL per transaction with Phantom’s default priority fee (base fee 0.000005 SOL).
- **Without a wallet** the demo runs in simulation mode and labels every record as “simulation”.
- **Next:** a dedicated Anchor program for orders, escrow rules, scorecards and disputes.

## Try it

1. Open the [English demo](https://solchain-b2b.vercel.app/uygulama/?lang=en). The **TR / EN** button switches the language.
2. **Purchasing assistant:** press **Analyse**, or type e.g. “40 tons of DC01 steel sheet within 14 days, payment term 60 days”.
3. **Orders:** advance an order; **Goods receipt · NFC:** scan the tag (simulated on desktop).
4. **Invoice matching:** enter a lower counted quantity at receipt to see payment blocked.
5. **On-chain records:** connect Phantom on devnet and press **Write test record to devnet**; open the Explorer link. Change one character in the document to see verification fail.

Use the **Role** menu in the top bar to walk through the approval chain. Eleven raw-material sectors are included: metal, aluminium, copper, plastics, rubber, chemicals, textiles, cotton yarn, paper and packaging, glass, food.

**Run locally:** open `uygulama/index.html` in a browser, or run `python -m http.server` in the repo folder and go to `http://localhost:8000/`. No build step. Data resets on reload.

**NFC:** real tag reading and writing works with Chrome on Android over HTTPS (Web NFC). NTAG213 or larger blank tags are enough. On other devices the read is simulated.

## Status

| Component | Status |
|---|---|
| Manufacturer panel: 17 screens, 11 sectors, Turkish and English | Working |
| NFC goods receipt, three-way matching, SHA-256 document check | Working |
| Phantom wallet and Solana devnet records (Memo program) | Working |
| Purchasing assistant | Rule-based in the prototype; LLM-based version planned |
| Solana program for orders, escrow rules, scorecards, disputes (Anchor) | Next step |
| ERP, e-invoice and payment institution integrations | Planned |

## Repository

```
solchain-b2b/
├── index.html              Root page (redirects to the app)
├── uygulama/               Manufacturer panel: single-file web app (TR/EN, NFC, Phantom)
│   ├── index.html
│   ├── manifest.webmanifest
│   └── icon.svg
├── prototip/
│   └── ag-konsolu.html     Solana network console prototype
├── sunum/                  Presentation slide sources
└── dokumanlar/             Product and project documents (PDF, Turkish) and their HTML sources
```

**Deploy:** the repo is connected to Vercel; every push to `main` is published automatically (no build, Framework Preset: Other). GitHub Pages also serves it at https://ozantasdemir73.github.io/SolChain-B2B/.

## Team

- [Name Surname] · [role]
- [Name Surname] · [role]
- Contact: [e-mail]

---

## Türkçe

**Üretici ile tedarikçi arasında kanıta dayalı satın alma ve güven altyapısı.** Talepten ödemeye kadar satın alma sürecini tek akışta yönetir ve her adımda değiştirilemez bir kanıt bırakır. Solana ekosistemi hackathonu için geliştirildi.

| # | Adım | Ne olur? | Bıraktığı kanıt |
|---|---|---|---|
| 1 | Talep | Kalem, miktar, bütçe ve ihtiyaç tarihi girilir | Talep kaydı |
| 2 | Onay | Tutara göre onay zinciri: birim yöneticisi; 250.000 ₺ üzeri satın alma müdürü; 1.000.000 ₺ üzeri ya da bütçe aşımında finans | Her onay ayrı kayıtlı |
| 3 | Teklif | Satın alma asistanı tedarikçi önerir; teklifler bugünkü değer, kapıda maliyet, karne ve riske göre karşılaştırılır | Gerekçeli öneri |
| 4 | Sipariş | Koşullar iki tarafça mühürlenir, tutar lisanslı ödeme kuruluşunda kilitlenir | Koşul özeti |
| 5 | Sevk | Tedarikçi palete NFC etiketi yazar (sipariş, lot, miktar, özet) | Sevk ve etiket kaydı |
| 6 | Mal kabul | Depo etiketi telefonla okutur, sayılan miktarı girer | Teslim anı ve miktar |
| 7 | Kalite | Giriş kalite kontrolü; itirazda akrediteli hakem laboratuvar | Kalite sonucu |
| 8 | Fatura ve ödeme | Sipariş, mal kabul ve fatura üçlü eşleştirmesi; %2'yi aşan fark ödemeyi bloke eder | Eşleşme ve ödeme kaydı |
| 9 | Karne | Teslim, kalite ve saha sonucu karneye işlenir, seviye güncellenir | Karne kaydı |

- **Canlı demo:** https://solchain-b2b.vercel.app (sağ üstteki **TR / EN** düğmesiyle dil değişir)
- **Solana:** Zincire yalnızca kanıt yazılır (kayıt türü, sipariş numarası, SHA-256 özeti); ticari veri ve para zincire yazılmaz. Phantom cüzdan devnet'te bağlandığında her adım Memo programıyla gerçek devnet işlemi olarak yazılır; cüzdan bağlı değilken kayıtlar "simülasyon" olarak işaretlenir.
- **Ödeme:** Türkiye'de para TL olarak lisanslı ödeme kuruluşunda tutulur; demo bu adımı simüle eder.
- Tüm firmalar, tutarlar ve kayıtlar örnek veridir.
