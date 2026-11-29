# SolChain B2B

**SolChain B2B is procurement software for manufacturers that turns every purchase step — order, payment lock, delivery, quality, invoice — into a signed, hash-only proof on Solana.**

Suppliers get paid on proven delivery; manufacturers pay only for what arrived and passed quality; both build a verifiable track record they can carry to the next business partner.

| | |
|---|---|
| **Live demo** | https://solchain-b2b.vercel.app (English by default; **TR / EN** switch in the top bar) |
| **Demo video** | https://youtu.be/U_nMfr8iKzg (1:56, English subtitles) |
| **Program ID (devnet)** | `BTrjCZYnK6cQYCc6NoBWyvkgCNr777wFBY7NSs2sm6tj` · [Explorer](https://explorer.solana.com/address/BTrjCZYnK6cQYCc6NoBWyvkgCNr777wFBY7NSs2sm6tj?cluster=devnet) |
| **Program source** | [`programs/solchain-proof/src/lib.rs`](programs/solchain-proof/src/lib.rs) |
| **Example transaction** | [`record_step` signed with Phantom from the live demo](https://explorer.solana.com/tx/4i4wzQ8ribtuMSWXYjQF7wUKAaaqPuJVQyteLizCxmidUfnefpYatUHPdEzjfqyMs5X1KAjr85qLgyLDSV74AxGF?cluster=devnet) |

*All companies, amounts and records in the demo are example data. See [What is simulated](#what-is-simulated).*

---

## Problem

Take the **purchasing manager of a mid-size manufacturer** buying steel sheet, plastics or chemicals from suppliers they have worked with for a few months.

- The supplier wants payment security, so it asks for upfront payment or a bank guarantee that costs the buyer money.
- The buyer has been burned by late, short or off-spec deliveries, so it delays payment and disputes invoices.
- Performance history lives in spreadsheets and email threads. When a supplier says “we deliver on time”, nobody can check it, and a good record earned with one customer is worth nothing with the next.

Trust is rebuilt from zero in every relationship, and both sides pay for it in working capital, disputes and lost time.

## What works today

| Area | What the demo does |
|---|---|
| **Purchasing assistant** | The buyer types a need in plain English or Turkish (“40 tons of DC01 steel sheet within 14 days, payment term 60 days”). A rule-based parser drafts the RFQ and ranks verified suppliers by scorecard index, landed cost at present value, lead time and payment terms. |
| **Two-sided scorecards** | Suppliers are scored on on-time delivery, quality (incoming + field), declared-vs-measured capacity, certificates and disputes. Levels Verified → Silver → Gold → Platinum cannot be bought. The buyer’s payment record is visible to suppliers. |
| **Approval chain** | Purchase requests route by amount: department manager; purchasing manager above ₺250,000; finance director above ₺1,000,000 or over budget. |
| **Conditional payment** | Funds are locked with a licensed payment institution and released after delivery and quality acceptance; an advance tier (0/10/25/40%) follows the supplier’s index. Bank guarantee, letter of credit and open account are alternatives. |
| **NFC goods receipt** | The supplier writes an NFC tag (order, lot, quantity, hash) at dispatch; the warehouse scans it with a phone. A wrong pallet or altered tag is rejected. Real read/write works with Web NFC (Chrome on Android, HTTPS). |
| **Three-way matching** | Order price × counted quantity vs. e-invoice; a difference above 2% blocks payment until a corrected invoice arrives. Only the received quantity is paid; the rest is refunded. |
| **Document verification** | The SHA-256 hash of the order terms is computed in the browser and recorded on-chain; change one character and verification fails. |
| **Risk early warning** | Expiring certificates, capacity gaps, single-source dependency, official notices and price movements are flagged. |
| **On-chain proofs** | With Phantom connected on devnet, each step is sent to the SolChain B2B proof program and linked to Solana Explorer. |
| **Scope** | 17 screens, 11 raw-material sectors (metal, aluminium, copper, plastics, rubber, chemicals, textiles, cotton yarn, paper and packaging, glass, food), Turkish and English. |

## Why Solana

Proof has to be **cheap enough to record every single step** and **public enough that a third party can verify it** without trusting either company.

- **Cost:** a proof transaction cost 0.00008 SOL on devnet with Phantom’s default priority fee (base fee 0.000005 SOL). Recording 10–20 steps per order stays far below any bank or notary fee.
- **Speed:** steps are confirmed in seconds, so the warehouse scan and the payment release are not held up.
- **Neutral record:** a supplier’s history is signed by its counterparties and readable by any future buyer, so reputation becomes portable.
- **Privacy:** only the order reference, the step name and a SHA-256 hash go on-chain. Prices, quantities and company data stay off-chain; whoever holds the original document can re-hash and compare.

Money does not move on Solana in Türkiye: crypto payments are not permitted there, so funds stay in TRY at a licensed payment institution and Solana holds the conditions and the proofs.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Manufacturer panel (uygulama/index.html)"]
    UI[17 screens · TR/EN]
    H[SHA-256 hashing]
    TX[Transaction builder]
  end
  P[Phantom wallet] -- signs --> TX
  UI --> H --> TX
  TX -- record_step --> SP[(SolChain B2B proof program<br/>devnet)]
  SP -- event + log --> EX[Solana Explorer]
  UI -. planned .-> PSP[Licensed payment institution · TRY]
  UI -. planned .-> ERP[ERP · e-invoice · LIMS]
  NFC[NFC tag on pallet] -- Web NFC --> UI
```

### On-chain program

[`programs/solchain-proof`](programs/solchain-proof/src/lib.rs) (Anchor 0.30):

| Instruction | Accounts | Arguments | Effect |
|---|---|---|---|
| `record_step` | `authority` (signer) | `order_id: String` (≤32 B), `step: String` (≤48 B), `hash: [u8; 32]` | Validates input, writes a log line `SolChainB2B|<step>|<order>` and emits `StepRecorded { authority, order_id, step, hash, slot, unix_timestamp }` |

The program is stateless on purpose: a proof costs only the transaction fee and no rent. Steps that happen together (for example shipment + advance release) are batched as several `record_step` instructions in one transaction, so the user signs once. The browser builds the transaction itself (Anchor discriminator + Borsh arguments) without extra libraries.

Step names used by the app: `create_request`, `create_rfq_from_request`, `create_order`, `sign_order`, `attest_funding`, `attest_guarantee`, `attest_letter_of_credit`, `confirm_open_account`, `record_shipment`, `release_advance`, `present_documents`, `verify_nfc_tag`, `confirm_receipt`, `accept_delivery`, `open_dispute`, `resolve_dispute`, `record_invoice`, `request_invoice_correction`, `settle_order`, `record_field_feedback`, `approve_early_payment`, `verify_activity_certificate`, `connection_test`.

## What is simulated

Honest list of what is mocked in this prototype:

- **Data:** suppliers, buyers, orders, prices, market indices and scorecards are example data generated in the browser; they reset on reload.
- **Other parties:** supplier, bank, payment institution and laboratory actions are triggered by “Simulate …” buttons.
- **Payments:** no money moves; the payment institution, bank guarantee, letter of credit and early-payment financing are simulated.
- **Chain records without a wallet:** if Phantom is not connected, records get a locally generated signature and are labelled **“simulation”**. Only records written with a connected wallet are real devnet transactions.
- **Slot counter** in the top bar is decorative.
- **NFC on desktop / iPhone:** the tag read is simulated; real Web NFC works on Android Chrome over HTTPS.
- **Purchasing assistant:** rule-based parsing, not an LLM.
- **Integrations screen:** ERP, e-invoice, LIMS and chamber-of-commerce connections are mock-ups.

## Run it

**Web app (no build):**

```bash
git clone https://github.com/ozantasdemir73/SolChain-B2B.git
cd SolChain-B2B
python -m http.server 8000
# open http://localhost:8000/uygulama/
```

To write real proofs: install Phantom, switch it to **Solana Devnet** (Settings → Developer Settings → Testnet Mode), get devnet SOL, press **Connect wallet**, then **On-chain records → Write test record to devnet**.

**Program:**

```bash
anchor build
anchor deploy --provider.cluster devnet
```

It was built and deployed with [Solana Playground](https://beta.solpg.io) (Anchor, devnet).

**Deploy:** the repo is connected to Vercel; every push to `main` is published (no build step). GitHub Pages mirror: https://ozantasdemir73.github.io/SolChain-B2B/

## Roadmap

| Next | |
|---|---|
| Stateful program | Order account (PDA) with sealed terms hash, escrow rule, step state machine and dispute flag |
| Scorecard on-chain | Index components written as attestations by counterparties |
| Payment institution | Real escrow and partial release through a licensed TRY payment institution’s API |
| ERP and e-invoice | Purchase requests in, orders and receipts out; e-invoice match from the integrator |
| Pilot | First manufacturer–supplier pairs in metal and plastics |

## Repository

```
SolChain-B2B/
├── programs/solchain-proof/   Anchor program (Rust)
├── Anchor.toml · Cargo.toml   Anchor workspace
├── uygulama/                  Manufacturer panel: single-file web app (TR/EN, NFC, Phantom)
├── index.html                 Root page (redirects to the app)
├── prototip/ag-konsolu.html   Early network-console prototype
├── sunum/                     Presentation slide sources (Turkish)
└── dokumanlar/                Product documents (PDF, Turkish) and their HTML sources
```

### Before and during the hackathon

The concept and the first version of the manufacturer panel (Turkish UI, procurement flow, scorecards, NFC goods receipt, three-way matching, SHA-256 document check) existed before the Dev3pack Türkiye hackathon; the repository history starts on 26 November 2026. Added during the hackathon:

- The Anchor proof program (`programs/solchain-proof`) and its devnet deployment
- Phantom wallet connection and real devnet transactions from the app, batched per user action, with Explorer links
- English version and TR/EN switch; six new raw-material sectors (aluminium, copper, rubber, cotton yarn, paper and packaging, glass)
- Honest labelling of simulated records, the rule-based assistant label, and this README

## Team

| Name | Role |
|---|---|
| Şeyda Korkmaz | Founder · AI and software support |
| Ozan Efe Taşdemir | AI and software |
| Mustafa Emin Sucu | AI and software |
| Ecrin Çukurluoğlu | Project support |

Contact: krkmzseyda1@gmail.com · ozantasdemir73@gmail.com
