import crypto from 'node:crypto';

function deriveKey(seed: string): Buffer {
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

function getCandidateKeys(): Buffer[] {
  const custom = process.env.GENY_BROKER_SECRET_KEY?.trim() || '';
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const devFallback =
    process.env.NODE_ENV !== 'production'
      ? `dev-fallback:${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local'}`
      : '';

  const seeds: string[] = [];
  if (custom) seeds.push(custom);
  if (service && service !== custom) seeds.push(service);
  if (!seeds.length && devFallback) seeds.push(devFallback);

  if (!seeds.length) {
    throw new Error(
      'Falta configurar GENY_BROKER_SECRET_KEY o SUPABASE_SERVICE_ROLE_KEY en el servidor para cifrar credenciales de broker.'
    );
  }

  return seeds.map(deriveKey);
}

export function encryptBrokerSecret(plain: string): string {
  const value = String(plain || '').trim();
  if (!value) return '';

  const [primaryKey] = getCandidateKeys();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', primaryKey, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptBrokerSecret(encoded: string): string {
  const raw = String(encoded || '').trim();
  if (!raw) return '';
  if (!raw.startsWith('v1:')) {
    throw new Error('Formato de credencial cifrada inválido.');
  }

  const parts = raw.split(':');
  if (parts.length !== 4) {
    throw new Error('Credencial cifrada corrupta.');
  }

  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  const keys = getCandidateKeys();

  let lastErr: unknown;
  for (const key of keys) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      return decrypted.toString('utf8');
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('No se pudo descifrar la credencial.');
}

export function maskIdentifier(value: string): string {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (clean.length <= 6) return `${clean.slice(0, 2)}***`;
  return `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}
