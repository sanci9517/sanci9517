const encoder = new TextEncoder();

function encode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decode(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("INTEGRATION_TOKEN_CIPHERTEXT_INVALID");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function keyFromSecret(secret: string): Promise<CryptoKey> {
  if (typeof secret !== "string" || secret.length < 32) throw new Error("INTEGRATIONS_TOKEN_ENCRYPTION_KEY_INVALID");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`sanci9517:integration-token:v1:${secret}`));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptIntegrationToken(secret: string, value: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyFromSecret(secret), encoder.encode(value));
  return { ciphertext: encode(new Uint8Array(cipher)), iv: encode(iv) };
}

export async function decryptIntegrationToken(secret: string, ciphertext: string, iv: string): Promise<string> {
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv) }, await keyFromSecret(secret), decode(ciphertext));
  return new TextDecoder().decode(clear);
}

export async function hashIntegrationOAuthState(state: string): Promise<string> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(state)) throw new Error("INTEGRATION_OAUTH_STATE_INVALID");
  return encode(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(state))));
}
