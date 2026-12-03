/**
 * Web Crypto helpers for E2EE device sync: 256-bit random sync keys, SHA-256
 * collection IDs, and AES-GCM encryption bound to each Firestore record ID.
 *
 * Connected to:
 * - Called by `src/lib/cloud.ts` (`CloudDatabase`) and `src/lib/sync-link.ts` (`validSyncKey`).
 */
export function newSyncKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function validSyncKey(value: string): boolean {
  return /^[a-f0-9]{64}$/.test(value);
}

function bytes(value: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(
    value.match(/.{2}/g)!.map((byte) => parseInt(byte, 16)),
  );
}

// Derive the Firestore collection ID via SHA-256 so the server never sees the raw sync secret.
export async function databaseId(secret: string): Promise<string> {
  if (!validSyncKey(secret)) {
    throw new Error("The connection link is invalid.");
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes(secret));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function encryptionKey(secret: string) {
  if (!validSyncKey(secret)) throw new Error("The connection link is invalid.");
  return crypto.subtle.importKey("raw", bytes(secret), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export async function encrypt(
  secret: string,
  value: unknown,
  recordId: string,
) {
  // Fresh 96-bit IV per encryption; recordId is bound via AAD to prevent cross-document ciphertext swapping.
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey(secret);
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(recordId) },
    key,
    plaintext,
  );
  const payload = new Uint8Array(iv.length + ciphertext.byteLength);
  payload.set(iv);
  payload.set(new Uint8Array(ciphertext), iv.length);
  let binary = "";
  for (const byte of payload) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function decrypt(
  secret: string,
  payload: string,
  recordId: string,
): Promise<unknown> {
  const binary = atob(payload);
  const data = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  // AES-GCM payloads require at least a 12-byte IV + 16-byte authentication tag.
  if (data.byteLength < 28) {
    throw new Error("Encrypted sync payload is truncated or malformed.");
  }
  const key = await encryptionKey(secret);
  const plaintext = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: data.slice(0, 12),
      additionalData: new TextEncoder().encode(recordId),
    },
    key,
    data.slice(12),
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}
