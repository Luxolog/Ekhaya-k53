/**
 * Opt-in Render QA API client. Disabled unless explicitly enabled in the
 * frontend build environment; the existing Supabase app path stays default.
 * Render session token is held only in module memory, never localStorage.
 */
let renderQaSessionToken = null;

const enabled = import.meta.env.VITE_RENDER_QA_ENABLED === "true";
const apiBase = String(import.meta.env.VITE_RENDER_QA_API_URL || "").replace(/\/$/, "");

export function isRenderQaEnabled() {
  return enabled && /^https:\/\//i.test(apiBase);
}

export async function exchangeForRenderQaSession(supabase) {
  if (!isRenderQaEnabled()) throw new Error("Render QA frontend is disabled.");
  const { data, error } = await supabase.auth.getSession();
  const accessToken = data?.session?.access_token;
  if (error || !accessToken) throw new Error("A signed-in Supabase session is required.");

  const response = await fetch(`${apiBase}/api/auth/exchange`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({}),
    credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.session?.token) {
    throw new Error(payload?.error || "Render QA identity exchange failed.");
  }
  renderQaSessionToken = payload.session.token;
  return payload.user;
}

export async function renderQaRequest(path, options = {}) {
  if (!isRenderQaEnabled()) throw new Error("Render QA frontend is disabled.");
  if (!renderQaSessionToken) throw new Error("Exchange the signed-in identity first.");
  if (typeof path !== "string" || !path.startsWith("/api/") || path.startsWith("//")) {
    throw new Error("Render QA requests must use a same-origin API path.");
  }
  const headers = new Headers(options.headers || {});
  headers.set("Authorization", `Bearer ${renderQaSessionToken}`);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers,
    credentials: "omit",
  });
  if (response.status === 401) renderQaSessionToken = null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "Render QA API request failed.");
  return payload;
}

export function clearRenderQaSession() {
  renderQaSessionToken = null;
}


export async function renderQaQuestionImage(questionId) {
  if (!isRenderQaEnabled() || !renderQaSessionToken) throw new Error("Render QA session is not active.");
  const response = await fetch(`${apiBase}/api/media/questions/${questionId}/image`, {
    headers: { Authorization: `Bearer ${renderQaSessionToken}` },
    credentials: "omit",
  });
  if (!response.ok) throw new Error("Question image is unavailable.");
  return URL.createObjectURL(await response.blob());
}

export async function renderQaAttemptImage(attemptId, questionId) {
  if (!isRenderQaEnabled() || !renderQaSessionToken) throw new Error("Render QA session is not active.");
  const response = await fetch(`${apiBase}/api/media/attempts/${attemptId}/questions/${questionId}/image`, {
    headers: { Authorization: `Bearer ${renderQaSessionToken}` },
    credentials: "omit",
  });
  if (!response.ok) throw new Error("Learner question image is unavailable.");
  return URL.createObjectURL(await response.blob());
}
