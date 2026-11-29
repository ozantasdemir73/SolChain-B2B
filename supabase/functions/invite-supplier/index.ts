// SolChain B2B · Edge Function "invite-supplier"
// A signed-in manufacturer invites a supplier by email:
//   1. the invitation is recorded with the caller's own rights
//      (public.invite_supplier checks everything in SQL)
//   2. Supabase Auth sends the invitation email; if the person already has
//      an account, a sign-in link is sent instead.
// The service role key is provided by Supabase inside the function
// (SUPABASE_SERVICE_ROLE_KEY); it never reaches the browser.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = ["https://solchain-b2b.vercel.app", "http://localhost:5178"];
const DEFAULT_REDIRECT = "https://solchain-b2b.vercel.app/uygulama/";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // The caller, with their own permissions (RLS applies).
    const asUser = createClient(url, anonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: userErr } = await asUser.auth.getUser();
    if (userErr || !user) return json({ error: "not signed in" }, 401);

    const body = await req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim().toLowerCase();
    const resend = body.resend === true;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "invalid email address" }, 400);
    const redirectTo = ALLOWED_ORIGINS.some((o) => String(body.redirectTo ?? "").startsWith(o + "/"))
      ? String(body.redirectTo)
      : DEFAULT_REDIRECT;

    // 1) Record the invitation (or, for a resend, check that it exists).
    if (resend) {
      const { data, error } = await asUser.from("supplier_links").select("id")
        .eq("invited_email", email).eq("status", "invited").limit(1);
      if (error) return json({ error: error.message }, 400);
      if (!data?.length) return json({ error: "invitation not found" }, 404);
    } else {
      const { error } = await asUser.rpc("invite_supplier", { p_email: email });
      if (error) return json({ error: error.message }, 400);
    }

    const { data: prof } = await asUser.from("profiles")
      .select("companies(name)").eq("id", user.id).single();
    // deno-lint-ignore no-explicit-any
    const company = (prof as any)?.companies?.name ?? "";

    // 2) Send the email.
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { invited_by: company, lang: body.lang === "tr" ? "tr" : "en" },
    });
    if (!inviteErr) return json({ ok: true, emailed: true, existing: false });

    if (/already|registered|exists/i.test(inviteErr.message)) {
      // Existing account: send a one-time sign-in link instead.
      const mailer = createClient(url, anonKey, { auth: { persistSession: false, flowType: "implicit" } });
      const { error: otpErr } = await mailer.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
      });
      if (otpErr) return json({ ok: true, emailed: false, reason: otpErr.message });
      return json({ ok: true, emailed: true, existing: true });
    }
    return json({ ok: true, emailed: false, reason: inviteErr.message });
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
