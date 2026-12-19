import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TCP_MIN_LISTEN_PORT,
  UDP_MIN_LISTEN_PORT,
  RULE_PRESETS,
  normalizeRule,
  validateRule,
  serializeRules,
  parseImportedRules,
  mergeImportedRules,
  sanitizeStoredRules,
  formatBytes,
} from '../app/src/rules.js';

test('validateRule enforces TCP listen port >= 32678', () => {
  const lowPortRule = normalizeRule({
    name: 'Invalid TCP',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: TCP_MIN_LISTEN_PORT - 1,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
  });
  const lowResult = validateRule(lowPortRule, []);
  assert.equal(lowResult.valid, false);
  assert.match(lowResult.errors.join(' '), /32678/);

  const okRule = normalizeRule({ ...lowPortRule, listenPort: TCP_MIN_LISTEN_PORT });
  assert.equal(validateRule(okRule, []).valid, true);
});

test('validateRule enforces UDP listen port >= 1024', () => {
  const lowUdp = normalizeRule({
    name: 'Invalid UDP',
    protocol: 'UDP',
    listenAddress: '0.0.0.0',
    listenPort: UDP_MIN_LISTEN_PORT - 1,
    targetAddress: '127.0.0.1',
    targetPort: 5353,
  });
  const lowResult = validateRule(lowUdp, []);
  assert.equal(lowResult.valid, false);
  assert.match(lowResult.errors.join(' '), /1024/);

  const okUdp = normalizeRule({ ...lowUdp, listenPort: UDP_MIN_LISTEN_PORT });
  assert.equal(validateRule(okUdp, []).valid, true);
});

test('validateRule checks IP literals, target ports, and duplicate conflicts', () => {
  const badIp = normalizeRule({
    name: 'Bad IP',
    protocol: 'TCP',
    listenAddress: '999.0.0.1',
    listenPort: 38080,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
  });
  assert.equal(validateRule(badIp, []).valid, false);

  const ipv6Ok = normalizeRule({
    name: 'IPv6 Rule',
    protocol: 'TCP',
    listenAddress: '::',
    listenPort: 38080,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
  });
  assert.equal(validateRule(ipv6Ok, []).valid, true);

  const existing = [
    normalizeRule({
      id: 'rule-1',
      name: 'Existing',
      protocol: 'TCP',
      listenAddress: '0.0.0.0',
      listenPort: 38080,
      targetAddress: '127.0.0.1',
      targetPort: 8080,
    }),
  ];

  // Duplicate with different ID must fail
  const dup = normalizeRule({
    id: 'rule-2',
    name: 'Dup',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38080,
    targetAddress: '100.115.92.2',
    targetPort: 9000,
  });
  const dupResult = validateRule(dup, existing);
  assert.equal(dupResult.valid, false);
  assert.match(dupResult.errors.join(' '), /既に存在/);

  // Editing same ID must pass
  const selfEdit = { ...existing[0], targetPort: 9090 };
  assert.equal(validateRule(selfEdit, existing).valid, true);

  // Same port with different protocol must pass
  const udpSamePort = normalizeRule({ ...dup, protocol: 'UDP' });
  assert.equal(validateRule(udpSamePort, existing).valid, true);
});

test('RULE_PRESETS are all valid and distinct', () => {
  const accepted = [];
  for (const preset of RULE_PRESETS) {
    const rule = normalizeRule(preset);
    const res = validateRule(rule, accepted);
    assert.equal(res.valid, true, `Preset ${preset.name} invalid: ${res.errors.join(', ')}`);
    accepted.push(rule);
  }
});

test('serializeRules and parseImportedRules roundtrip cleanly', () => {
  const original = RULE_PRESETS.map((p) => normalizeRule({ ...p, autoStart: true }));
  const json = serializeRules(original);
  const parsed = parseImportedRules(json);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.rules.length, original.length);
  for (let i = 0; i < original.length; i++) {
    assert.equal(parsed.rules[i].name, original[i].name);
    assert.equal(parsed.rules[i].listenPort, original[i].listenPort);
    assert.equal(parsed.rules[i].targetAddress, original[i].targetAddress);
    assert.equal(parsed.rules[i].autoStart, true);
  }

  const badJson = parseImportedRules('{not json');
  assert.equal(badJson.valid, false);
  assert.equal(badJson.rules.length, 0);
});

test('formatBytes formats sizes human-readably', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(1024 * 1024), '1.00 MB');
});

test('importing the same exported JSON twice skips duplicates and keeps unique IDs', () => {
  const original = RULE_PRESETS.map((p) => normalizeRule({ ...p, autoStart: true }));
  const json = serializeRules(original);

  // First import into empty list
  const firstParsed = parseImportedRules(json);
  assert.equal(firstParsed.valid, true);
  const firstMerge = mergeImportedRules([], firstParsed.rules);
  assert.equal(firstMerge.added.length, original.length);
  assert.equal(firstMerge.skipped.length, 0);
  // Exported IDs must be replaced with fresh unique IDs
  for (let i = 0; i < original.length; i++) {
    assert.notEqual(firstMerge.added[i].id, original[i].id);
  }

  // Second import of the exact same JSON must skip all duplicates
  const secondParsed = parseImportedRules(json);
  const secondMerge = mergeImportedRules(firstMerge.rules, secondParsed.rules);
  assert.equal(secondMerge.added.length, 0);
  assert.equal(secondMerge.skipped.length, original.length);
  assert.equal(secondMerge.rules.length, original.length);
  assert.equal(new Set(secondMerge.rules.map((r) => r.id)).size, original.length);
});

test('sanitizeStoredRules removes exact duplicate IDs and heals colliding distinct rules', () => {
  const r1 = normalizeRule({
    id: 'dup-id',
    name: 'HTTP',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38080,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
  });
  const exactDup = { ...r1 };
  const collidingDistinct = normalizeRule({
    id: 'dup-id',
    name: 'Other',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 39090,
    targetAddress: '127.0.0.1',
    targetPort: 9090,
  });

  const healed = sanitizeStoredRules([r1, exactDup, collidingDistinct]);
  assert.equal(healed.length, 2);
  assert.equal(healed[0].id, 'dup-id');
  assert.equal(healed[1].name, 'Other');
  assert.notEqual(healed[1].id, 'dup-id');
  assert.equal(new Set(healed.map((r) => r.id)).size, 2);
});
