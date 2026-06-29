import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  createHash,
  timingSafeEqual,
} from 'node:crypto';

function keyFrom(appSecret: string): Buffer {
  return createHash('sha256').update(appSecret).digest(); // 32 bytes
}

export function encryptSecret(plain: string, appSecret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFrom(appSecret), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString('base64url'),
    tag.toString('base64url'),
    enc.toString('base64url'),
  ].join('.');
}

export function decryptSecret(payload: string, appSecret: string): string {
  const [iv, tag, enc] = payload.split('.');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    keyFrom(appSecret),
    Buffer.from(iv, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(enc, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function sign(value: string, appSecret: string): string {
  const mac = createHmac('sha256', appSecret).update(value).digest('base64url');
  return `${Buffer.from(value).toString('base64url')}.${mac}`;
}

export function verify(signed: string, appSecret: string): string | null {
  const [b64, mac] = signed.split('.');
  if (!b64 || !mac) return null;
  const value = Buffer.from(b64, 'base64url').toString('utf8');
  const expected = createHmac('sha256', appSecret).update(value).digest('base64url');
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return value;
}
