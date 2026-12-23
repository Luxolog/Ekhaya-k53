const STORAGE_KEY = 'k53_device_session_token';
// Supabase installs this wrapper as global.fetch. Capture the native fetch first
// so the wrapper does not recursively call itself at request time.
const nativeFetch = globalThis.fetch.bind(globalThis);
const CHANNEL_NAME = 'ekhaya-k53-device-session';
let heartbeatTimer = null;
let leaseChannel = null;

function getDeviceToken() {
  let token = localStorage.getItem(STORAGE_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, token);
  }
  return token;
}

function setLeaseHeader(headers) {
  const token = localStorage.getItem(STORAGE_KEY);
  if (token) headers.set('x-k53-device-session', token);
  return headers;
}

export async function registerCurrentDevice(client) {
  const token = getDeviceToken();
  const { data, error } = await client.rpc('k53_register_device_session', { p_device_token: token });
  if (error) throw error;
  if (!data?.registered) throw new Error('This device could not be authorized for K53 access.');
  if (data.replaced_previous_device) {
    window.dispatchEvent(new CustomEvent('k53-device-session-replaced'));
  }
  startLeaseHeartbeat(client);
  return data;
}

export function startLeaseHeartbeat(client) {
  stopLeaseHeartbeat();
  const renew = async () => {
    const { error } = await client.rpc('k53_renew_device_session');
    if (error) {
      window.dispatchEvent(new CustomEvent('k53-device-session-invalid'));
      stopLeaseHeartbeat();
    }
  };
  renew();
  heartbeatTimer = window.setInterval(renew, 5 * 60 * 1000);
  if ('BroadcastChannel' in window) {
    leaseChannel = new BroadcastChannel(CHANNEL_NAME);
    leaseChannel.onmessage = event => {
      if (event.data?.type === 'replaced') {
        window.dispatchEvent(new CustomEvent('k53-device-session-replaced'));
      }
    };
  }
}

export function stopLeaseHeartbeat() {
  if (heartbeatTimer) window.clearInterval(heartbeatTimer);
  heartbeatTimer = null;
  if (leaseChannel) leaseChannel.close();
  leaseChannel = null;
}

export async function revokeCurrentDevice(client) {
  stopLeaseHeartbeat();
  try { await client.rpc('k53_revoke_device_session'); }
  finally { localStorage.removeItem(STORAGE_KEY); }
}

export function deviceSessionFetch(input, init = {}) {
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
  setLeaseHeader(headers);
  return nativeFetch(input, { ...init, headers });
}
