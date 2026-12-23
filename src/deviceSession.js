const STORAGE_KEY = 'k53_device_session_token';

function getDeviceToken() {
  let token = localStorage.getItem(STORAGE_KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, token);
  }
  return token;
}

export async function registerCurrentDevice(client) {
  const token = getDeviceToken();
  const { data, error } = await client.rpc('k53_register_device_session', {
    p_device_token: token
  });
  if (error) throw error;
  if (!data?.registered) throw new Error('This device could not be authorized for K53 access.');
  return data;
}

export async function revokeCurrentDevice(client) {
  try {
    await client.rpc('k53_revoke_device_session');
  } finally {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export function deviceSessionFetch(input, init = {}) {
  const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
  const token = localStorage.getItem(STORAGE_KEY);
  if (token) headers.set('x-k53-device-session', token);
  return fetch(input, { ...init, headers });
}
