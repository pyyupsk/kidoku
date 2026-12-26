const encoder = new TextEncoder();

export async function isSigned(body: string, secret: string, signature: string) {
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const secretBytes = encoder.encode(secret);
  const key = await crypto.subtle.importKey('raw', secretBytes, algorithm, false, ['verify']);

  try {
    const bytes = Uint8Array.fromBase64(signature);

    return await crypto.subtle.verify('HMAC', key, bytes, encoder.encode(body));
  } catch {
    return false;
  }
}
