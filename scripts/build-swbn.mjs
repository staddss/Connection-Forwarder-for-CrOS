import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureSigningKey, DEFAULT_KEY_PATH } from './keygen.mjs';
import { IWA_SECURITY_HEADERS, getContentType } from './iwa-headers.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const appDir = path.join(projectRoot, 'app');
const distDir = path.join(projectRoot, 'dist');
const outSwbnPath = path.join(distDir, 'connection-forwarder.swbn');
const outUpdateManifestPath = path.join(distDir, 'update-manifest.json');

function walkFiles(dir, baseDir = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    // Explicitly include dotfiles/dotdirs such as .well-known/manifest.webmanifest
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath, baseDir));
    } else if (entry.isFile()) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join('/');
      files.push({ fullPath, relPosix });
    }
  }
  return files;
}

async function signUnsignedBundle(unsignedBytes, wbnSign, privateKey, webBundleId) {
  const strategy = new wbnSign.NodeCryptoSigningStrategy(privateKey);

  if (typeof wbnSign.SignedWebBundle?.fromWebBundle === 'function') {
    const signed = await wbnSign.SignedWebBundle.fromWebBundle(unsignedBytes, [strategy]);
    if (typeof signed.getSignedWebBundleBytes === 'function') {
      return signed.getSignedWebBundleBytes();
    }
    return signed;
  }

  if (typeof wbnSign.IntegrityBlockSigner === 'function') {
    const signer = new wbnSign.IntegrityBlockSigner(unsignedBytes, webBundleId, [strategy]);
    const result = await signer.sign();
    return result.signedWebBundle;
  }

  throw new Error('Unsupported wbn-sign API: neither SignedWebBundle.fromWebBundle nor IntegrityBlockSigner was found.');
}

async function main() {
  const keyResult = ensureSigningKey(DEFAULT_KEY_PATH);
  if (keyResult.created) {
    console.log(`Signing key not found; generated a new Ed25519 key at ${keyResult.keyPath}`);
  }

  let wbn;
  let wbnSign;
  try {
    wbn = await import('wbn');
    wbnSign = await import('wbn-sign');
  } catch (err) {
    console.error('Failed to load "wbn" / "wbn-sign". Please run "npm install" inside iwa-connection-forwarder/ first.');
    console.error(err?.message || err);
    process.exit(1);
  }

  const pemText = fs.readFileSync(keyResult.keyPath, 'utf-8');
  const privateKey = wbnSign.parsePemKey(pemText);
  const bundleIdObj = new wbnSign.WebBundleId(privateKey);
  const webBundleId = bundleIdObj.serialize();
  const iwaOrigin = bundleIdObj.serializeWithIsolatedWebAppOrigin().replace(/\/+$/, '');

  const builder = new wbn.BundleBuilder();
  // NOTE: Do NOT call builder.setPrimaryURL(...) — Chromium's IsolatedWebAppValidator
  // forbids primaryURL inside Isolated Web App Signed Web Bundles.

  const files = walkFiles(appDir);
  if (!files.some((f) => f.relPosix === '.well-known/manifest.webmanifest')) {
    throw new Error('Missing required app/.well-known/manifest.webmanifest');
  }

  for (const file of files) {
    const body = fs.readFileSync(file.fullPath);
    const headers = {
      'Content-Type': getContentType(file.fullPath),
      ...IWA_SECURITY_HEADERS,
    };
    const url = `${iwaOrigin}/${file.relPosix}`;
    builder.addExchange(url, 200, headers, body);

    if (file.relPosix === 'index.html') {
      builder.addExchange(`${iwaOrigin}/`, 200, headers, body);
    }
  }

  const unsignedBytes = builder.createBundle();
  const signedBytes = await signUnsignedBundle(unsignedBytes, wbnSign, privateKey, webBundleId);

  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(outSwbnPath, signedBytes);

  const manifestJson = JSON.parse(
    fs.readFileSync(path.join(appDir, '.well-known/manifest.webmanifest'), 'utf-8')
  );
  const version = manifestJson.version || '1.0.0';
  const updateManifest = {
    versions: [
      {
        version,
        src: 'https://example.invalid/connection-forwarder.swbn',
      },
    ],
  };
  fs.writeFileSync(outUpdateManifestPath, `${JSON.stringify(updateManifest, null, 2)}\n`);

  console.log('Build succeeded!');
  console.log(`  Web Bundle ID : ${webBundleId}`);
  console.log(`  IWA Origin    : ${iwaOrigin}`);
  console.log(`  Files bundled : ${files.length}`);
  console.log(`  Output (.swbn): ${outSwbnPath} (${signedBytes.byteLength} bytes)`);
  console.log(`  Update templ. : ${outUpdateManifestPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
