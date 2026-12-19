import { getLocale, t } from './i18n.js';

export const TCP_MIN_LISTEN_PORT = 32678;
export const UDP_MIN_LISTEN_PORT = 1024;
export const MAX_PORT = 65535;

export const LISTEN_ADDRESS_PRESETS = [
  { value: '0.0.0.0', labelKey: 'preset.listen.0.0.0.0', label: '0.0.0.0 (全IPv4インターフェース / LAN公開)' },
  { value: '::', labelKey: 'preset.listen.::', label: ':: (全IPv6インターフェース)' },
  { value: '127.0.0.1', labelKey: 'preset.listen.127.0.0.1', label: '127.0.0.1 (ループバックのみ)' },
];

export const TARGET_ADDRESS_PRESETS = [
  { value: '127.0.0.1', labelKey: 'preset.target.127.0.0.1', label: '127.0.0.1 (Baguette Linux)' },
  { value: '100.115.92.2', labelKey: 'preset.target.100.115.92.2', label: '100.115.92.2 (Android ARCVM)' },
];

export function getListenAddressPresets(locale = getLocale()) {
  return LISTEN_ADDRESS_PRESETS.map((p) => ({
    value: p.value,
    label: t(p.labelKey, {}, locale),
  }));
}

export function getTargetAddressPresets(locale = getLocale()) {
  return TARGET_ADDRESS_PRESETS.map((p) => ({
    value: p.value,
    label: t(p.labelKey, {}, locale),
  }));
}

export const RULE_PRESETS = [
  {
    id: 'preset-baguette-http',
    name: 'Baguette HTTP (8080)',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38080,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
    enabled: false,
    autoStart: false,
  },
  {
    id: 'preset-android-arcvm',
    name: 'Android ARCVM (8080)',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38081,
    targetAddress: '100.115.92.2',
    targetPort: 8080,
    enabled: false,
    autoStart: false,
  },
];

function generateId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `rule-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function isValidIpv4(value) {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

export function isValidIpv6(value) {
  if (!value.includes(':') || /\s/.test(value)) return false;
  // Strip optional zone ID only? Keep strict literal check.
  if (!/^[0-9a-fA-F:.]+$/.test(value)) return false;
  const doubleColonParts = value.split('::');
  if (doubleColonParts.length > 2) return false;

  const parseGroups = (segment) => {
    if (segment === '') return [];
    const tokens = segment.split(':');
    const groups = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.includes('.')) {
        if (i !== tokens.length - 1 || !isValidIpv4(tok)) return null;
        groups.push('ipv4', 'ipv4');
      } else if (/^[0-9a-fA-F]{1,4}$/.test(tok)) {
        groups.push(tok);
      } else {
        return null;
      }
    }
    return groups;
  };

  if (doubleColonParts.length === 2) {
    const left = parseGroups(doubleColonParts[0]);
    const right = parseGroups(doubleColonParts[1]);
    if (!left || !right) return false;
    return left.length + right.length < 8;
  }

  const groups = parseGroups(value);
  return groups !== null && groups.length === 8;
}

export function isValidIpLiteral(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return isValidIpv4(trimmed) || isValidIpv6(trimmed);
}

export function getMinListenPort(protocol) {
  return protocol === 'UDP' ? UDP_MIN_LISTEN_PORT : TCP_MIN_LISTEN_PORT;
}

export function normalizeRule(input = {}) {
  const protocol = String(input.protocol || 'TCP').toUpperCase() === 'UDP' ? 'UDP' : 'TCP';
  const listenAddress = String(input.listenAddress ?? '0.0.0.0').trim();
  const targetAddress = String(input.targetAddress ?? '127.0.0.1').trim();
  const listenPort = Number(input.listenPort);
  const targetPort = Number(input.targetPort);
  const name = String(input.name ?? '').trim();

  return {
    id: input.id ? String(input.id) : generateId(),
    name: name || `${protocol} :${Number.isFinite(listenPort) ? listenPort : ''} → ${targetAddress}:${Number.isFinite(targetPort) ? targetPort : ''}`,
    protocol,
    listenAddress,
    listenPort,
    targetAddress,
    targetPort,
    enabled: Boolean(input.enabled),
    autoStart: Boolean(input.autoStart),
  };
}

export function validateRule(rule, existingRules = [], locale = getLocale()) {
  const errors = [];

  if (!rule || typeof rule !== 'object') {
    return { valid: false, errors: [t('err.invalidRule', {}, locale)] };
  }

  const protocol = String(rule.protocol || '').toUpperCase();
  if (protocol !== 'TCP' && protocol !== 'UDP') {
    errors.push(t('err.protocol', {}, locale));
  }

  const listenAddress = String(rule.listenAddress ?? '').trim();
  if (!listenAddress || !isValidIpLiteral(listenAddress)) {
    errors.push(t('err.listenAddress', {}, locale));
  }

  const listenPort = Number(rule.listenPort);
  const minPort = getMinListenPort(protocol);
  if (!Number.isInteger(listenPort) || listenPort < minPort || listenPort > MAX_PORT) {
    if (protocol === 'UDP') {
      errors.push(t('err.udpListenPort', { min: UDP_MIN_LISTEN_PORT, max: MAX_PORT }, locale));
    } else {
      errors.push(t('err.tcpListenPort', { min: TCP_MIN_LISTEN_PORT, max: MAX_PORT }, locale));
    }
  }

  const targetAddress = String(rule.targetAddress ?? '').trim();
  if (!targetAddress || /\s/.test(targetAddress)) {
    errors.push(t('err.targetAddress', {}, locale));
  }

  const targetPort = Number(rule.targetPort);
  if (!Number.isInteger(targetPort) || targetPort < 1 || targetPort > MAX_PORT) {
    errors.push(t('err.targetPort', { max: MAX_PORT }, locale));
  }

  if (Array.isArray(existingRules)) {
    const conflict = existingRules.find(
      (other) =>
        other &&
        other.id !== rule.id &&
        String(other.protocol || '').toUpperCase() === protocol &&
        String(other.listenAddress || '').trim().toLowerCase() === listenAddress.toLowerCase() &&
        Number(other.listenPort) === listenPort
    );
    if (conflict) {
      errors.push(
        t(
          'err.conflict',
          { protocol, listenAddress, listenPort, name: conflict.name },
          locale
        )
      );
    }
  }

  return { valid: errors.length === 0, errors };
}

export function serializeRules(rules) {
  return JSON.stringify(
    {
      schema: 'iwa-connection-forwarder/rules',
      version: 1,
      exportedAt: new Date().toISOString(),
      rules: rules.map((r) => ({
        id: r.id,
        name: r.name,
        protocol: r.protocol,
        listenAddress: r.listenAddress,
        listenPort: r.listenPort,
        targetAddress: r.targetAddress,
        targetPort: r.targetPort,
        autoStart: Boolean(r.autoStart),
      })),
    },
    null,
    2
  );
}

export function parseImportedRules(jsonText, locale = getLocale()) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { valid: false, rules: [], errors: [t('err.invalidJson', {}, locale)] };
  }

  const rawRules = Array.isArray(parsed) ? parsed : parsed?.rules;
  if (!Array.isArray(rawRules)) {
    return { valid: false, rules: [], errors: [t('err.missingRulesArray', {}, locale)] };
  }

  const accepted = [];
  const errors = [];

  for (let i = 0; i < rawRules.length; i++) {
    // Always drop exported IDs so re-importing cannot bypass duplicate detection or collide on delete
    const normalized = normalizeRule({ ...rawRules[i], id: undefined, enabled: false });
    const check = validateRule(normalized, accepted, locale);
    if (!check.valid) {
      errors.push(`#${i + 1} (${normalized.name}): ${check.errors.join(' / ')}`);
      continue;
    }
    accepted.push(normalized);
  }

  if (errors.length > 0 && accepted.length === 0) {
    return { valid: false, rules: [], errors };
  }

  return { valid: errors.length === 0, rules: accepted, errors };
}

function getRuleSignature(rule) {
  return [
    String(rule.protocol || '').toUpperCase(),
    String(rule.listenAddress || '').trim().toLowerCase(),
    Number(rule.listenPort),
    String(rule.targetAddress || '').trim().toLowerCase(),
    Number(rule.targetPort),
  ].join('|');
}

export function mergeImportedRules(existingRules, importedRules) {
  const merged = [...existingRules];
  const usedIds = new Set(existingRules.map((r) => r.id));
  const added = [];
  const skipped = [];

  for (const imported of importedRules) {
    let candidate = normalizeRule({ ...imported, id: undefined, enabled: false });
    while (usedIds.has(candidate.id)) {
      candidate = normalizeRule({ ...imported, id: undefined, enabled: false });
    }

    const check = validateRule(candidate, merged);
    if (!check.valid) {
      skipped.push({ rule: candidate, reasons: check.errors });
      continue;
    }

    merged.push(candidate);
    added.push(candidate);
    usedIds.add(candidate.id);
  }

  return { rules: merged, added, skipped };
}

export function sanitizeStoredRules(rawRules) {
  if (!Array.isArray(rawRules)) return [];

  const sanitized = [];
  const seenIds = new Set();
  const seenSignatures = new Set();

  for (const raw of rawRules) {
    let rule = normalizeRule(raw);
    const sig = getRuleSignature(rule);

    if (seenIds.has(rule.id) && seenSignatures.has(sig)) {
      // Exact duplicate created by older import bug — drop it
      continue;
    }
    if (seenIds.has(rule.id)) {
      // Distinct rule sharing an ID — assign a fresh unique ID
      rule = normalizeRule({ ...rule, id: undefined });
      while (seenIds.has(rule.id)) {
        rule = normalizeRule({ ...rule, id: undefined });
      }
    }

    seenIds.add(rule.id);
    seenSignatures.add(sig);
    sanitized.push(rule);
  }

  return sanitized;
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(2)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
