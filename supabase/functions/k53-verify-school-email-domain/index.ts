import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);
  const url = Deno.env.get("SUPABASE_URL"), anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Server configuration is incomplete" }, 500);

  const user = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await user.auth.getUser();
  if (authError || !authData.user) return json({ error: "Session is invalid or expired" }, 401);
  let body: { settings_id?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request body" }, 400); }
  if (!body.settings_id || !/^[0-9a-f-]{36}$/i.test(body.settings_id)) return json({ error: "A valid school email settings record is required" }, 400);

  const { data: row, error } = await user.from("school_email_settings")
    .select("id,school_id,sender_email,verification_token,domain_verified_at")
    .eq("id", body.settings_id).maybeSingle();
  if (error || !row) return json({ error: "Email settings not found or access denied" }, 404);
  if (row.domain_verified_at) return json({ verified: true, message: "Sender domain is already verified." });

  const [{ data: membership }, { data: roles }] = await Promise.all([
    user.from("school_memberships").select("role").eq("school_id", row.school_id).eq("user_id", authData.user.id).eq("status", "active").maybeSingle(),
    user.from("platform_user_roles").select("role").eq("user_id", authData.user.id),
  ]);
  const allowed = ["school_owner", "school_admin"].includes(membership?.role || "")
    || (roles || []).some((r: { role: string }) => ["platform_owner", "content_admin", "support_admin"].includes(r.role));
  if (!allowed) return json({ error: "Only school managers or platform administrators can verify this sender domain." }, 403);

  const domain = row.sender_email.split("@")[1]?.toLowerCase();
  if (!domain) return json({ error: "Sender email address is invalid." }, 400);
  const dnsName = "_ekhaya-k53-mail." + domain;
  const dnsUrl = new URL("https://cloudflare-dns.com/dns-query");
  dnsUrl.searchParams.set("name", dnsName);
  dnsUrl.searchParams.set("type", "TXT");
  let dns: { Answer?: Array<{ data?: string }> };
  try {
    const response = await fetch(dnsUrl, { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return json({ error: "DNS lookup is temporarily unavailable. Try again shortly." }, 502);
    dns = await response.json();
  } catch { return json({ error: "Could not check DNS right now. Try again shortly." }, 502); }
  const answers = (dns.Answer || []).map(x => (x.data || "").replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
  if (!answers.includes(row.verification_token)) {
    return json({ verified: false, dns_name: dnsName, message: "The TXT record was not found yet. Check the host and value, allow DNS propagation, then retry." });
  }
  const now = new Date().toISOString();
  const { error: updateError } = await admin.from("school_email_settings")
    .update({ domain_verified_at: now, updated_at: now, provider_status: "pending" })
    .eq("id", row.id).eq("school_id", row.school_id).is("domain_verified_at", null);
  if (updateError) return json({ error: "DNS matched, but verification could not be saved. Please retry." }, 500);
  return json({ verified: true, domain, message: "Sender domain ownership verified. Configure SPF/DKIM with your email provider before sending." });
});
