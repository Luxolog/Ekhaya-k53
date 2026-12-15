import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeadersFor, rejectDisallowedOrigin } from "../_shared/cors.ts";

function json(req, req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeadersFor(req) });
  if (rejectDisallowedOrigin(req)) return json(req, req, { error: "Origin is not allowed" }, 403);
  if (req.method !== "POST") return json(req, { error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json(req, { error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return json(req, { error: "Server configuration is incomplete" }, 500);

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authError } = await userClient.auth.getUser();
  if (authError || !userData.user) return json(req, { error: "Your session is invalid or expired" }, 401);

  let body: { domain_id?: string };
  try { body = await req.json(req, ); } catch { return json(req, { error: "Invalid request body" }, 400); }
  if (!body.domain_id || !/^[0-9a-f-]{36}$/i.test(body.domain_id)) return json(req, { error: "A valid domain record is required" }, 400);

  const { data: domainRow, error: domainError } = await userClient
    .from("school_domains")
    .select("id,school_id,domain,verification_token,status")
    .eq("id", body.domain_id)
    .maybeSingle();
  if (domainError || !domainRow) return json(req, { error: "Domain not found or access denied" }, 404);
  if (domainRow.status === "verified") return json(req, { verified: true, domain: domainRow.domain, message: "Domain is already verified" });

  const { data: membership } = await userClient
    .from("school_memberships")
    .select("role")
    .eq("school_id", domainRow.school_id)
    .eq("user_id", userData.user.id)
    .eq("status", "active")
    .maybeSingle();
  const { data: platformRoles } = await userClient
    .from("platform_user_roles")
    .select("role")
    .eq("user_id", userData.user.id);
  const canManage = ["school_owner", "school_admin"].includes(membership?.role || "")
    || (platformRoles || []).some((r: { role: string }) => ["platform_owner", "content_admin", "support_admin"].includes(r.role));
  if (!canManage) return json(req, { error: "Only the school owner, school administrator or Ekhaya platform administrator can verify this domain" }, 403);

  const dnsName = "_ekhaya-k53." + domainRow.domain;
  const dnsUrl = new URL("https://cloudflare-dns.com/dns-query");
  dnsUrl.searchParams.set("name", dnsName);
  dnsUrl.searchParams.set("type", "TXT");

  let dnsData: { Answer?: Array<{ data?: string }> };
  try {
    const dnsResponse = await fetch(dnsUrl, {
      headers: { Accept: "application/dns-json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!dnsResponse.ok) return json(req, { error: "DNS lookup service is temporarily unavailable. Please try again." }, 502);
    dnsData = await dnsResponse.json(req, );
  } catch {
    return json(req, { error: "Could not check DNS right now. Please try again." }, 502);
  }

  const answers = (dnsData.Answer || []).map((record) => (record.data || "").replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
  if (!answers.includes(domainRow.verification_token)) {
    return json(req, {
      verified: false,
      domain: domainRow.domain,
      dns_name: dnsName,
      message: "The verification TXT record was not found yet. Confirm the host and value with your domain provider, wait for DNS propagation, then try again.",
    }, 200);
  }

  const { error: updateError } = await adminClient
    .from("school_domains")
    .update({ status: "verified", verified_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", domainRow.id)
    .eq("school_id", domainRow.school_id)
    .eq("status", "pending");
  if (updateError) return json(req, { error: "DNS was correct, but the domain status could not be saved. Please retry." }, 500);

  return json(req, { verified: true, domain: domainRow.domain, message: "DNS ownership verified. Live routing and SSL still need to be configured by Ekhaya." });
});
