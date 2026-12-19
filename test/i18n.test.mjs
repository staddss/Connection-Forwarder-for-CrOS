import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANG_STORAGE_KEY,
  MESSAGES,
  detectInitialLocale,
  normalizeLocale,
  t,
} from '../app/src/i18n.js';
import { validateRule, normalizeRule } from '../app/src/rules.js';
import { formatSocketError } from '../app/src/forwarder.js';

const hasJapanese = (str) => /[\u3040-\u30ff\u3400-\u9faf]/.test(str);

test('MESSAGES.ja and MESSAGES.en have exact key parity', () => {
  const jaKeys = Object.keys(MESSAGES.ja).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();
  assert.deepEqual(enKeys, jaKeys);
});

test('t() interpolates parameters in both ja and en', () => {
  assert.equal(t('summary.running', { running: 2, total: 5 }, 'ja'), '稼働中: 2 / 5');
  assert.equal(t('summary.running', { running: 2, total: 5 }, 'en'), 'Running: 2 / 5');
  assert.equal(t('hint.listenPort', { protocol: 'TCP', min: 32678, max: 65535 }, 'en'), 'TCP: 32678–65535');
});

test('normalizeLocale and detectInitialLocale respect saved choice and navigator.language', () => {
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('ja-JP'), 'ja');
  assert.equal(normalizeLocale(''), 'ja');

  const fakeStorage = (val) => ({ getItem: (k) => (k === LANG_STORAGE_KEY ? val : null) });
  assert.equal(detectInitialLocale(fakeStorage('en'), { language: 'ja-JP' }), 'en');
  assert.equal(detectInitialLocale(fakeStorage('ja'), { language: 'en-US' }), 'ja');
  assert.equal(detectInitialLocale(fakeStorage(null), { language: 'en-US' }), 'en');
  assert.equal(detectInitialLocale(fakeStorage(null), { language: 'ja-JP' }), 'ja');
  assert.equal(detectInitialLocale(fakeStorage(null), {}), 'ja');
});

test('validateRule and formatSocketError produce English messages for en locale', () => {
  const invalid = normalizeRule({
    name: 'Low TCP',
    protocol: 'TCP',
    listenAddress: 'bad ip',
    listenPort: 80,
    targetAddress: '',
    targetPort: 0,
  });
  const res = validateRule(invalid, [], 'en');
  assert.equal(res.valid, false);
  assert.ok(res.errors.length >= 3);
  for (const err of res.errors) {
    assert.equal(hasJapanese(err), false, `Unexpected Japanese in: ${err}`);
  }

  for (const name of ['NotAllowedError', 'SecurityError', 'NetworkError', 'TypeError', 'OtherError']) {
    const e = new Error('boom');
    e.name = name;
    const msg = formatSocketError(e, { protocol: 'TCP', listenPort: 80, targetAddress: '127.0.0.1', targetPort: 8080 }, 'en');
    assert.equal(hasJapanese(msg), false, `Unexpected Japanese in ${name}: ${msg}`);
  }
});
