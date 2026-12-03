// SolChain B2B · Edge Function "anchor-record"
// Writes the hashes of an order's steps to Solana devnet with SolChain's own
// wallet, so users never need one. Only hashes leave the database.
//   { order: "<uuid>" }  anchors up to 5 steps that have no signature yet
//   { info: true }       returns the wallet address and balance
// The wallet key is derived from the project's service role key, so there is
// no extra secret to store. It never leaves this function.
import { createClient } from "npm:@supabase/supabase-js@2";
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "npm:@solana/web3.js@1.98.0";
import { Buffer } from "node:buffer";

const PROGRAM = "BTrjCZYnK6cQYCc6NoBWyvkgCNr777wFBY7NSs2sm6tj";

/* <instruction> */
// record_step(order_id: String, step: String, hash: [u8; 32])
function recordStepData(orderId, step, hashHex) {
  const str = (s) => {
    const b = Buffer.from(s, "utf8"), n = Buffer.alloc(4);
    n.writeUInt32LE(b.length);
    return Buffer.concat([n, b]);
  };
  return Buffer.concat([Buffer.from([73, 169, 197, 19, 10, 159, 58, 199]), str(orderId), str(step), Buffer.from(hashHex, "hex")]);
}
/* </instruction> */

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function wallet(serviceKey: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(serviceKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Keypair.fromSeed(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode("solchain-anchor-wallet-v1"))));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "not signed in" }, 401);

    const body = await req.json().catch(() => ({}));
    const payer = await wallet(serviceKey);
    const rpc = new Connection(Deno.env.get("SOLANA_RPC") ?? "https://api.devnet.solana.com", "confirmed");
    if (body.info) {
      return json({ wallet: payer.publicKey.toBase58(), sol: (await rpc.getBalance(payer.publicKey)) / 1e9 });
    }

    // Row level security: only the two sides of the order can see it.
    const { data: order } = await asUser.from("trade_orders").select("id").eq("id", String(body.order ?? "")).maybeSingle();
    if (!order) return json({ error: "order not found" }, 404);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } });
    const { data: steps, error } = await admin.from("trade_events").select("id,kind,record_hash")
      .eq("order_id", order.id).is("tx_signature", null).order("id").limit(5);
    if (error) return json({ error: error.message }, 500);
    if (!steps.length) return json({ ok: true, anchored: 0 });

    const { blockhash, lastValidBlockHeight } = await rpc.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: payer.publicKey, blockhash, lastValidBlockHeight });
    for (const s of steps) {
      tx.add(new TransactionInstruction({
        programId: new PublicKey(PROGRAM),
        keys: [{ pubkey: payer.publicKey, isSigner: true, isWritable: false }],
        data: recordStepData(order.id.replaceAll("-", ""), "trade_" + s.kind, s.record_hash),
      }));
    }
    tx.sign(payer);
    const sig = await rpc.sendRawTransaction(tx.serialize());
    for (let i = 0; ; i++) {
      const st = (await rpc.getSignatureStatuses([sig])).value[0];
      if (st?.err) return json({ error: "transaction failed on chain" }, 502);
      if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") break;
      if (i >= 30) return json({ error: "not confirmed in time" }, 504);
      await new Promise((r) => setTimeout(r, 1000));
    }
    const { error: saveErr } = await admin.from("trade_events")
      .update({ tx_signature: sig, network: "devnet" }).in("id", steps.map((s) => s.id)).is("tx_signature", null);
    if (saveErr) return json({ error: saveErr.message }, 500);
    return json({ ok: true, anchored: steps.length, signature: sig, ids: steps.map((s) => s.id) });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
