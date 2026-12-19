import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_KEY_PATH = path.resolve(__dirname, '../keys/ed25519key.pem');

export function ensureSigningKey(keyPath = DEFAULT_KEY_PATH, { force = false } = {}) {
  if (!force && fs.existsSync(keyPath)) {
    return { keyPath, created: false };
  }

  fs.mkdirSync(path.dirname(keyPath), { recursive: true });
  const { privateKey } = crypto.generateKeyPairSync('ed25519', {
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  fs.writeFileSync(keyPath, privateKey, { mode: 0o600 });
  try {
    fs.chmodSync(keyPath, 0o600);
  } catch {
    // Ignore chmod failures on filesystems that do not support POSIX modes
  }
  return { keyPath, created: true };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const force = process.argv.includes('--force');
  const result = ensureSigningKey(DEFAULT_KEY_PATH, { force });
  if (result.created) {
    console.log(`Generated Ed25519 signing key: ${result.keyPath}`);
  } else {
    console.log(`Signing key already exists (use --force to overwrite): ${result.keyPath}`);
  }
}
