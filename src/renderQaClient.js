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

export async function loginRenderQaSession(email, password) {
  if (!isRenderQaEnabled()) throw new Error("Render QA frontend is disabled.");
  const response = await fetch(`${apiBase}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload?.session?.token) throw new Error(payload?.error || "Render QA sign-in failed.");
  renderQaSessionToken = payload.session.token;
  return payload.user;
}
export async function registerRenderQaAccount(displayName, email, password) {
  if (!isRenderQaEnabled()) throw new Error("Render QA frontend is disabled.");
  const response = await fetch(`${apiBase}/api/auth/signup`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName, email, password }), credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.message || payload?.error || "Registration failed.");
  return payload;
}
export async function verifyRenderQaEmail(token) {
  const response = await fetch(`${apiBase}/api/auth/verify`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }), credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "Email verification failed.");
  return payload;
}
export async function requestRenderQaPasswordReset(email) {
  const response = await fetch(`${apiBase}/api/auth/forgot-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }), credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "Password reset request failed.");
  return payload;
}
export async function resetRenderQaPassword(token, password) {
  const response = await fetch(`${apiBase}/api/auth/reset-password`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }), credentials: "omit",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || "Password reset failed.");
  return payload;
}
