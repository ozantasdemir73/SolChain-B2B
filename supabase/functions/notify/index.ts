// SolChain B2B · Edge Function "notify"
//   { order: "<uuid>" }             emails the other company about new steps
//   { member: "a@b.com", role: r }  adds an employee and emails the invitation
// Emails go through Brevo's API. Secrets to set in Supabase:
// BREVO_API_KEY (needs only "Transactional email") and BREVO_SENDER (verified sender address).
import { createClient } from "npm:@supabase/supabase-js@2";

const APP = "https://solchain-b2b.vercel.app/uygulama/";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

// Which side acted, what it means for the reader (TR, EN), and who reads it.
const STEP: Record<string, { tr: string; en: string; roles: string[] }> = {
  created: { tr: "yeni bir sipariş gönderdi", en: "sent you a new order", roles: ["purchasing_manager"] },
  confirmed: { tr: "siparişi onayladı", en: "confirmed the order", roles: ["purchasing_manager"] },
  rejected: { tr: "siparişi reddetti", en: "rejected the order", roles: ["purchasing_manager"] },
  shipped: { tr: "malı yola çıkardı", en: "shipped the goods", roles: ["purchasing_manager", "warehouse"] },
  received: { tr: "malı teslim aldı", en: "received the goods", roles: ["purchasing_manager"] },
  accepted: { tr: "kaliteyi kabul etti", en: "accepted the quality", roles: ["purchasing_manager", "quality"] },
  disputed: { tr: "kaliteye itiraz etti", en: "disputed the quality", roles: ["purchasing_manager", "quality"] },
  cancelled: { tr: "siparişi iptal etti", en: "cancelled the order", roles: ["purchasing_manager", "warehouse"] },
  paid: { tr: "ödemenizi aldığını kaydetti", en: "recorded your payment", roles: ["purchasing_manager"] },
  pay_disputed: { tr: "ödeme kaydına itiraz etti", en: "objected to the payment record", roles: ["purchasing_manager"] },
};

function page(lines: string[], link: string, tr: string, en: string) {
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#101a20;line-height:1.5">
<h2 style="color:#0d6b6e;margin:0 0 12px">SolChain B2B</h2>${lines.map((l) => `<p>${l}</p>`).join("")}
<p style="margin:22px 0"><a href="${esc(link)}" style="background:#0d6b6e;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block">${tr} / ${en}</a></p></div>`;
}

async function brevo(path: string, body: unknown) {
  const key = Deno.env.get("BREVO_API_KEY");
  if (!key) throw new Error("BREVO_API_KEY is not set");
  const r = await fetch("https://api.brevo.com/v3" + path, {
    method: "POST",
    headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("Brevo: " + (d.message ?? r.status));
  return d;
}
async function send(to: string[], subject: string, html: string) {
  const from = Deno.env.get("BREVO_SENDER")?.trim();
  if (!from) throw new Error("BREVO_SENDER is not set");
  for (const email of to) {
    await brevo("/smtp/email", { sender: { name: "SolChain B2B", email: from }, to: [{ email }], subject, htmlContent: html });
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "not signed in" }, 401);
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));

    // ---- employee invitation: the database checks that the caller is a company admin
    if (body.member) {
      const email = String(body.member).trim().toLowerCase();
      const { error } = await asUser.rpc("invite_member", { p_email: email, p_role: String(body.role ?? "") });
      if (error) return json({ error: error.message }, 400);
      try {
        const { data: me } = await asUser.from("profiles").select("companies(name)").eq("id", user.id).single();
        // deno-lint-ignore no-explicit-any
        const company = (me as any)?.companies?.name ?? "";
        // The sign-in link is only ever sent to the invited address.
        let link = await admin.auth.admin.generateLink({ type: "invite", email, options: { redirectTo: APP } });
        if (link.error) link = await admin.auth.admin.generateLink({ type: "magiclink", email, options: { redirectTo: APP } });
        if (link.error) throw link.error;
        await send([email], `${company}: SolChain B2B`, page([
          `<b>${esc(company)}</b> sizi SolChain B2B’ye çalışan olarak ekledi.`,
          `<b>${esc(company)}</b> added you to SolChain B2B as an employee.`,
        ], link.data.properties!.action_link, "Hesabımı aç", "Open my account"));
        return json({ ok: true, emailed: true });
      } catch (e) {
        return json({ ok: true, emailed: false, reason: String((e as Error)?.message ?? e) });
      }
    }

    // ---- order steps: only someone who can see the order may trigger emails
    const { data: o } = await asUser.from("trade_orders")
      .select("id,order_no,material,buyer_company_id,supplier_company_id").eq("id", String(body.order ?? "")).maybeSingle();
    if (!o) return json({ error: "order not found" }, 404);
    // Claim the steps first, so that two calls never send the same email.
    const { data: steps, error } = await admin.from("trade_events").update({ notified_at: new Date().toISOString() })
      .eq("order_id", o.id).is("notified_at", null).select("id,kind,company_id");
    if (error) return json({ error: error.message }, 500);
    let sent = 0;
    for (const s of (steps ?? []).sort((a, b) => a.id - b.id)) {
      const step = STEP[s.kind];
      try {
        const other = s.company_id === o.buyer_company_id ? o.supplier_company_id : o.buyer_company_id;
        const { data: c } = await admin.from("companies").select("name").eq("id", s.company_id).single();
        const { data: people } = await admin.from("profiles").select("id").eq("company_id", other).in("role", ["admin", ...step.roles]);
        const to: string[] = [];
        for (const p of people ?? []) {
          const { data } = await admin.auth.admin.getUserById(p.id);
          if (data.user?.email) to.push(data.user.email);
        }
        await send(to, `${o.order_no}: ${c?.name} ${step.tr}`, page([
          `<b>${esc(c?.name)}</b> ${step.tr}.<br>Sipariş ${esc(o.order_no)} · ${esc(o.material)}`,
          `<b>${esc(c?.name)}</b> ${step.en}.`,
        ], APP + "?giris=1", "Siparişi aç", "Open the order"));
        sent += to.length;
      } catch (e) {
        await admin.from("trade_events").update({ notified_at: null }).eq("id", s.id);
        return json({ ok: false, sent, error: String((e as Error)?.message ?? e) });
      }
    }
    return json({ ok: true, sent });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
