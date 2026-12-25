import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
function allowedOrigins() {
  return (Deno.env.get("K53_ALLOWED_ORIGINS") ?? "").split(",").map((v) => v.trim()).filter(Boolean);
}
function rejectDisallowedOrigin(req: Request): boolean {
  const origin = req.headers.get("Origin");
  if (!origin) return false;
  const normalized = origin;
  try {
    const url = new URL(normalized);
    const local = (url.hostname === "localhost" || url.hostname === "127.0.0.1") && (url.protocol === "http:" || url.protocol === "https:");
    return !allowedOrigins().includes(normalized) && !local;
  } catch { return true; }
}
function corsHeadersFor(req: Request): HeadersInit {
  const origin = req.headers.get("Origin");
  const headers: Record<string,string> = { "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
  if (origin && !rejectDisallowedOrigin(req)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function respond(req: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (rejectDisallowedOrigin(req)) return respond(req, 403, { error: "Origin is not allowed" });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeadersFor(req) });
  if (req.method !== "POST") return respond(req, 405, { error: "Method not allowed" });

  const provider = (Deno.env.get("K53_AI_PROVIDER") || "gemini").toLowerCase();
  const apiKey = provider === "openai" ? Deno.env.get("OPENAI_API_KEY") : Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return respond(req, 503, { error: provider === "openai" ? "OpenAI API key is missing from Edge Function secrets." : "Free-tier Gemini API is not configured yet. Add GEMINI_API_KEY to Supabase Edge Function secrets." });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return respond(req, 503, { error: "Supabase function environment is incomplete." });

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return respond(req, 401, { error: "Sign in is required." });

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await supabase.auth.getUser(token);
  if (authError || !userData.user) return respond(req, 401, { error: "Your session is invalid. Sign in again." });

  const { data: roleRows, error: roleError } = await supabase
    .from("platform_user_roles")
    .select("role")
    .eq("user_id", userData.user.id);
  if (roleError) return respond(req, 403, { error: "Unable to verify platform permissions." });
  const allowed = (roleRows || []).some((r) => ["platform_owner", "content_admin", "support_admin"].includes(r.role));
  if (!allowed) return respond(req, 403, { error: "Only approved Ekhaya content administrators can draft questions." });

  let body: { topic?: string; instruction?: string; category?: string; question_type?: string; difficulty?: string; mode?: string; source_text?: string; document_title?: string; question_count?: number };
  try { body = await req.json(); } catch { return respond(req, 400, { error: "Request body must be valid JSON." }); }
  const topic = String(body.topic || "").trim();
  const instruction = String(body.instruction || "").trim();
  const category = String(body.category || "K53 learner driver preparation").trim();
  if (!topic || topic.length > 300 || instruction.length > 1200 || category.length > 120) {
    return respond(req, 400, { error: "Provide a topic (max 300 characters) and a concise instruction (max 1,200 characters)." });
  }

  if (body.mode === "document_test") {
    const sourceText = String(body.source_text || "").trim();
    const count = Math.min(100, Math.max(1, Number(body.question_count) || 72));
    if (!sourceText || sourceText.length > 90000) return respond(req, 400, { error: "A readable source document up to 90,000 characters is required." });
    const testPrompt = `You are creating a draft K53 multiple-choice test for a South African learner-driver education platform. Use the supplied source document as the primary basis. Extract and faithfully preserve source questions where possible; where the owner asks for generation, create clear source-grounded questions. Never invent a legal rule or pretend an answer is in the source if it is not. Return JSON only: { "title": string, "questions": [ { "question_number": number, "prompt": string, "options": [ {"option_key":"A","option_text":string}, {"option_key":"B","option_text":string}, {"option_key":"C","option_text":string}, {"option_key":"D","option_text":string} ], "correct_option_key":"A|B|C|D|null", "explanation":string, "source_page":number|null, "review_note":string } ] }. Make exactly ${count} distinct questions if the source supports them; if not, return only the supported count and flag gaps. Correct answer must be source-supported; otherwise set null and explain uncertainty. `;
    const userPrompt = `Test title/topic: ${topic || body.document_title || "K53 source test"}\nCategory: ${category}\nOwner instructions: ${instruction}\n\nSOURCE DOCUMENT TEXT:\n${sourceText}`;
    try {
      let raw = "";
      if (provider === "gemini") {
        const model = Deno.env.get("K53_GEMINI_MODEL") || "gemini-2.5-flash";
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: testPrompt + "\\n\\n" + userPrompt }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" } }),
        });
        const data = await response.json();
        if (!response.ok) return respond(req, 502, { error: "Gemini could not generate this source-based test.", detail: data?.error?.message || "Upstream request failed." });
        raw = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
      } else return respond(req, 400, { error: "Document-based test generation currently requires the configured Gemini provider." });
      const generated = JSON.parse(raw || "{}");
      const questions = Array.isArray(generated.questions) ? generated.questions : [];
      if (!questions.length) return respond(req, 502, { error: "Gemini returned no test questions. Try a shorter source or smaller test." });
      const cleaned = questions.slice(0, count).map((q: any, i: number) => {
        const options = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
        const key = String(q.correct_option_key || "").toUpperCase();
        return { question_number: Number(q.question_number) || i + 1, prompt: String(q.prompt || "").slice(0, 2000),
          options: options.map((o: any, j: number) => ({ option_key: ["A","B","C","D"][j], option_text: String(o.option_text || "").slice(0, 500) })),
          correct_option_key: ["A","B","C","D"].includes(key) ? key : "", explanation: String(q.explanation || "").slice(0, 2000),
          source_page: Number(q.source_page) || null, answer_key_confidence: key ? "gemini_source_based_review_required" : "not_found",
          review_flags: [String(q.review_note || "Verify this question and answer against the source before approval."), "Gemini-generated/extracted draft; owner verification required."] };
      }).filter((q: any) => q.prompt && q.options.length >= 2 && q.options.every((o: any) => o.option_text));
      return respond(req, 200, { document_title: String(generated.title || topic || body.document_title || "K53 source test"), questions: cleaned, requested_count: count, returned_count: cleaned.length, warning: cleaned.length < count ? "Source did not support the requested number of questions; review coverage." : "All generated answers require owner verification." });
    } catch (_error) { return respond(req, 502, { error: "Gemini document test generation failed. Retry with a shorter source document." }); }
  }

  const systemPrompt = `You are an assessment-writing assistant for Ekhaya K53, a South African learner-driver education platform. Draft one original multiple-choice practice question in clear South African English. Do not claim that the question is an official exam question. Do not reproduce copyrighted manual text or claim legal certainty where road rules may need verification. If a rule or sign interpretation is uncertain, say so in the review_note. Return ONLY valid JSON with keys: prompt, explanation, difficulty, question_type, options, review_note. options must be an array of exactly four objects with option_key A/B/C/D, option_text, is_correct boolean. Exactly one is_correct must be true. Keep distractors plausible but unambiguous. The explanation must explain the correct choice and why it matters. Never invent a source citation.`;

  const userPrompt = [
    `Category: ${category}`,
    `Topic: ${topic}`,
    `Requested difficulty: ${body.difficulty || "medium"}`,
    `Question style: ${body.question_type || "multiple choice"}`,
    instruction ? `Additional instruction: ${instruction}` : "",
    "Create one draft question only. The human editor will verify the road-rule accuracy, answer key and wording before approval.",
  ].filter(Boolean).join("\n");

  try {
    let raw = "";
    if (provider === "openai") {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: Deno.env.get("K53_OPENAI_MODEL") || "gpt-4.1-mini",
          temperature: 0.3,
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        }),
      });
      const data = await response.json();
      if (!response.ok) return respond(req, 502, { error: "OpenAI could not draft this question.", detail: data?.error?.message || "Upstream request failed." });
      raw = data?.choices?.[0]?.message?.content || "";
    } else if (provider === "gemini") {
      const model = Deno.env.get("K53_GEMINI_MODEL") || "gemini-2.5-flash";
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: systemPrompt + "\n\n" + userPrompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      });
      const data = await response.json();
      if (!response.ok) return respond(req, 502, { error: "Gemini could not draft this question.", detail: data?.error?.message || "Upstream request failed." });
      raw = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "";
    } else {
      return respond(req, 400, { error: "Unsupported K53 AI provider. Set K53_AI_PROVIDER to gemini or openai." });
    }
    const draft = JSON.parse(raw || "{}");
    const options = Array.isArray(draft.options) ? draft.options : [];
    const correctCount = options.filter((o: { is_correct?: boolean }) => o.is_correct === true).length;
    if (!draft.prompt || !draft.explanation || options.length !== 4 || correctCount !== 1) {
      return respond(req, 502, { error: "The generated draft did not pass structural validation. Please try again." });
    }
    return respond(req, 200, {
      draft: {
        prompt: String(draft.prompt).slice(0, 2000),
        explanation: String(draft.explanation).slice(0, 2000),
        difficulty: ["easy", "medium", "hard"].includes(draft.difficulty) ? draft.difficulty : "medium",
        question_type: "multiple_choice",
        options: options.map((o: { option_key?: string; option_text?: string; is_correct?: boolean }, i: number) => ({
          option_key: ["A", "B", "C", "D"][i],
          option_text: String(o.option_text || "").slice(0, 500),
          is_correct: o.is_correct === true,
        })),
        review_note: String(draft.review_note || "Verify the road-rule accuracy and answer key before approval.").slice(0, 1000),
      },
    });
  } catch (_error) {
    return respond(req, 502, { error: provider === "gemini" ? "Unable to reach Gemini. Please try again." : "Unable to reach OpenAI. Please try again." });
  }
});
