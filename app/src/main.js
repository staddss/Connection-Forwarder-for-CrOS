import {
  LANG_STORAGE_KEY,
  detectInitialLocale,
  setLocale,
  t,
  applyStaticTranslations,
} from './i18n.js';
import {
  RULE_PRESETS,
  normalizeRule,
  validateRule,
  serializeRules,
  parseImportedRules,
  mergeImportedRules,
  sanitizeStoredRules,
} from './rules.js';
import {
  ForwarderManager,
  getDirectSocketsDiagnostics,
} from './forwarder.js';
import {
  renderDiagnostics,
  renderSummary,
  renderPresetButtons,
  renderRules,
  renderLogs,
  initAddressSelects,
  syncListenPortConstraints,
  populateRuleDialog,
  readRuleDialog,
  setDialogErrors,
} from './ui.js';

const STORAGE_KEY = 'iwa-connection-forwarder.rules.v1';
const MAX_LOGS = 200;

const els = {
  diagnosticsBanner: document.getElementById('diagnostics-banner'),
  pillRunning: document.getElementById('pill-running'),
  pillConnections: document.getElementById('pill-connections'),
  btnAddRule: document.getElementById('btn-add-rule'),
  btnStartAll: document.getElementById('btn-start-all'),
  btnStopAll: document.getElementById('btn-stop-all'),
  btnExport: document.getElementById('btn-export'),
  btnImport: document.getElementById('btn-import'),
  langSelect: document.getElementById('lang-select'),
  importFileInput: document.getElementById('import-file-input'),
  quickPresets: document.getElementById('quick-presets'),
  rulesContainer: document.getElementById('rules-container'),
  btnClearLogs: document.getElementById('btn-clear-logs'),
  logList: document.getElementById('log-list'),
  dialog: document.getElementById('rule-dialog'),
  form: document.getElementById('rule-form'),
  btnDialogClose: document.getElementById('btn-dialog-close'),
  btnDialogCancel: document.getElementById('btn-dialog-cancel'),
  dialogPresets: document.getElementById('dialog-presets'),
  confirmDialog: document.getElementById('confirm-dialog'),
  confirmMessage: document.getElementById('confirm-dialog-message'),
  confirmDetail: document.getElementById('confirm-dialog-detail'),
  btnConfirmClose: document.getElementById('btn-confirm-close'),
  btnConfirmCancel: document.getElementById('btn-confirm-cancel'),
  btnConfirmOk: document.getElementById('btn-confirm-ok'),
};

const dialogFields = {
  title: document.getElementById('rule-dialog-title'),
  id: document.getElementById('rule-id'),
  name: document.getElementById('rule-name'),
  protocol: document.getElementById('rule-protocol'),
  listenPort: document.getElementById('rule-listen-port'),
  listenPortHint: document.getElementById('listen-port-hint'),
  listenSelect: document.getElementById('rule-listen-select'),
  listenCustom: document.getElementById('rule-listen-custom'),
  targetSelect: document.getElementById('rule-target-select'),
  targetPort: document.getElementById('rule-target-port'),
  targetCustom: document.getElementById('rule-target-custom'),
  autoStart: document.getElementById('rule-autostart'),
  errorBox: document.getElementById('rule-errors'),
};

const diagnostics = getDirectSocketsDiagnostics();
let rules = loadRules();
let logs = [];
let renderScheduled = false;
let statsTimer = null;
let pendingDeleteRuleId = null;

const manager = new ForwarderManager({
  onStateChange: () => {
    scheduleRender();
    syncStatsTimer();
  },
  onLog: (entry) => {
    addLog(entry);
  },
});

function loadRules() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const healed = sanitizeStoredRules(parsed);
    const changed =
      healed.length !== parsed.length ||
      healed.some((rule, idx) => rule.id !== parsed[idx]?.id);
    if (changed) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(healed));
    }
    return healed;
  } catch {
    return [];
  }
}

function saveRules() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch (err) {
    addLog({
      timestamp: new Date().toISOString(),
      level: 'warn',
      ruleId: null,
      message: t('log.saveFailed', { error: err?.message || err }),
    });
  }
}

function addLog(entry) {
  logs.unshift(entry);
  if (logs.length > MAX_LOGS) {
    logs.length = MAX_LOGS;
  }
  renderLogs(els.logList, logs);
}

function scheduleRender() {
  if (renderScheduled) return;
  renderScheduled = true;
  queueMicrotask(() => {
    renderScheduled = false;
    renderAll();
  });
}

function syncStatsTimer() {
  const hasActive = manager.runners.size > 0;
  if (hasActive && !statsTimer) {
    statsTimer = setInterval(() => {
      renderSummary(els.pillRunning, els.pillConnections, rules, manager.getAllStatuses());
      renderRulesView();
    }, 500);
  } else if (!hasActive && statsTimer) {
    clearInterval(statsTimer);
    statsTimer = null;
  }
}

function renderRulesView() {
  const statuses = manager.getAllStatuses();
  renderRules(els.rulesContainer, rules, statuses, diagnostics.supported, RULE_PRESETS, {
    onStart: (id) => {
      const rule = rules.find((r) => r.id === id);
      if (rule) manager.startRule(rule);
    },
    onStop: (id) => {
      manager.stopRule(id);
    },
    onEdit: (rule) => {
      openRuleDialog(rule, true);
    },
    onDelete: (id) => {
      const rule = rules.find((r) => r.id === id);
      if (!rule) return;
      openDeleteConfirm(rule);
    },
    onQuickAddPreset: (preset) => {
      openRuleDialog({ ...preset, id: undefined }, false);
    },
  });
}

function renderAll() {
  const statuses = manager.getAllStatuses();
  renderDiagnostics(els.diagnosticsBanner, diagnostics);
  renderSummary(els.pillRunning, els.pillConnections, rules, statuses);
  renderRulesView();
  renderLogs(els.logList, logs);

  const hasAnyRule = rules.length > 0;
  const hasRunning = manager.runners.size > 0;
  els.btnStartAll.disabled = !diagnostics.supported || !hasAnyRule;
  els.btnStopAll.disabled = !hasRunning;
  els.btnExport.disabled = !hasAnyRule;
}

function openRuleDialog(rule = null, isEdit = false) {
  populateRuleDialog(dialogFields, rule, isEdit);
  els.dialog.showModal();
  dialogFields.name.focus();
}

function closeRuleDialog() {
  if (els.dialog.open) {
    els.dialog.close();
  }
}

async function handleSaveRule(event) {
  event.preventDefault();
  const raw = readRuleDialog(dialogFields);
  const isEdit = Boolean(raw.id);
  const candidate = normalizeRule(raw);
  const validation = validateRule(candidate, rules);
  if (!validation.valid) {
    setDialogErrors(dialogFields.errorBox, validation.errors);
    return;
  }

  if (isEdit) {
    const wasRunning = manager.runners.has(candidate.id);
    if (wasRunning) {
      await manager.stopRule(candidate.id);
    }
    rules = rules.map((r) => (r.id === candidate.id ? candidate : r));
    saveRules();
    addLog({
      timestamp: new Date().toISOString(),
      level: 'info',
      ruleId: candidate.id,
      message: t('log.ruleUpdated', { name: candidate.name }),
    });
    closeRuleDialog();
    renderAll();
    if (wasRunning && diagnostics.supported) {
      await manager.startRule(candidate);
    }
  } else {
    rules = [...rules, candidate];
    saveRules();
    addLog({
      timestamp: new Date().toISOString(),
      level: 'info',
      ruleId: candidate.id,
      message: t('log.ruleAdded', { name: candidate.name }),
    });
    closeRuleDialog();
    renderAll();
  }
}

function handleExport() {
  const json = serializeRules(rules);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `connection-forwarder-rules-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  addLog({
    timestamp: new Date().toISOString(),
    level: 'info',
    ruleId: null,
    message: t('log.exported', { count: rules.length }),
  });
}

async function handleImportFile(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;

  const text = await file.text();
  const result = parseImportedRules(text);
  if (result.rules.length === 0) {
    addLog({
      timestamp: new Date().toISOString(),
      level: 'error',
      ruleId: null,
      message: t('log.importFailed', { errors: result.errors.join(' / ') }),
    });
    return;
  }

  const merged = mergeImportedRules(rules, result.rules);
  rules = merged.rules;
  saveRules();
  const invalidSuffix = result.errors.length
    ? t('log.importInvalidSuffix', { invalid: result.errors.length })
    : '';
  const summary =
    t('log.importSummary', { added: merged.added.length, skipped: merged.skipped.length }) +
    invalidSuffix;
  addLog({
    timestamp: new Date().toISOString(),
    level: merged.skipped.length > 0 || result.errors.length > 0 ? 'warn' : 'info',
    ruleId: null,
    message: summary,
  });
  renderAll();
}

function openDeleteConfirm(rule) {
  pendingDeleteRuleId = rule.id;
  els.confirmMessage.textContent = t('confirm.message', { name: rule.name });
  const listenHost = rule.listenAddress.includes(':') ? `[${rule.listenAddress}]` : rule.listenAddress;
  const targetHost = rule.targetAddress.includes(':') ? `[${rule.targetAddress}]` : rule.targetAddress;
  const route = `${rule.protocol} ${listenHost}:${rule.listenPort} → ${targetHost}:${rule.targetPort}`;
  const isRunning = manager.runners.has(rule.id);
  els.confirmDetail.textContent = isRunning ? `${route}\n${t('confirm.runningNote')}` : route;
  els.confirmDialog.showModal();
  els.btnConfirmCancel.focus();
}

function closeDeleteConfirm() {
  pendingDeleteRuleId = null;
  if (els.confirmDialog.open) {
    els.confirmDialog.close();
  }
}

async function confirmDeleteRule() {
  const id = pendingDeleteRuleId;
  closeDeleteConfirm();
  if (!id) return;
  const rule = rules.find((r) => r.id === id);
  if (!rule) return;
  await manager.stopRule(id);
  rules = rules.filter((r) => r.id !== id);
  saveRules();
  addLog({
    timestamp: new Date().toISOString(),
    level: 'info',
    ruleId: id,
    message: t('log.ruleDeleted', { name: rule.name }),
  });
  renderAll();
}

function bindEvents() {
  els.btnAddRule.addEventListener('click', () => openRuleDialog(null, false));
  els.btnStartAll.addEventListener('click', () => manager.startAll(rules));
  els.btnStopAll.addEventListener('click', () => manager.stopAll());
  els.btnExport.addEventListener('click', handleExport);
  els.btnImport.addEventListener('click', () => els.importFileInput.click());
  els.langSelect.addEventListener('change', () => {
    const nextLocale = setLocale(els.langSelect.value);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLocale);
    } catch {
      // Ignore storage errors
    }
    applyStaticTranslations(document, nextLocale);
    initAddressSelects(dialogFields.listenSelect, dialogFields.targetSelect);
    syncListenPortConstraints(dialogFields.protocol, dialogFields.listenPort, dialogFields.listenPortHint);
    renderAll();
  });
  els.importFileInput.addEventListener('change', handleImportFile);
  els.btnClearLogs.addEventListener('click', () => {
    logs = [];
    renderLogs(els.logList, logs);
  });

  els.btnDialogClose.addEventListener('click', closeRuleDialog);
  els.btnDialogCancel.addEventListener('click', closeRuleDialog);
  els.form.addEventListener('submit', handleSaveRule);

  els.btnConfirmClose.addEventListener('click', closeDeleteConfirm);
  els.btnConfirmCancel.addEventListener('click', closeDeleteConfirm);
  els.btnConfirmOk.addEventListener('click', confirmDeleteRule);
  els.confirmDialog.addEventListener('cancel', () => {
    pendingDeleteRuleId = null;
  });

  dialogFields.protocol.addEventListener('change', () => {
    syncListenPortConstraints(dialogFields.protocol, dialogFields.listenPort, dialogFields.listenPortHint);
  });

  dialogFields.listenSelect.addEventListener('change', () => {
    if (dialogFields.listenSelect.value !== '__custom__') {
      dialogFields.listenCustom.value = dialogFields.listenSelect.value;
    } else {
      dialogFields.listenCustom.focus();
    }
  });

  dialogFields.targetSelect.addEventListener('change', () => {
    if (dialogFields.targetSelect.value !== '__custom__') {
      dialogFields.targetCustom.value = dialogFields.targetSelect.value;
    } else {
      dialogFields.targetCustom.focus();
    }
  });

  window.addEventListener('beforeunload', () => {
    manager.stopAll();
  });
}

function init() {
  const initialLocale = detectInitialLocale();
  setLocale(initialLocale);
  els.langSelect.value = initialLocale;
  applyStaticTranslations(document, initialLocale);

  initAddressSelects(dialogFields.listenSelect, dialogFields.targetSelect);
  renderPresetButtons(
    els.quickPresets,
    RULE_PRESETS,
    (preset) => openRuleDialog({ ...preset, id: undefined }, false),
    '+ '
  );
  renderPresetButtons(
    els.dialogPresets,
    RULE_PRESETS,
    (preset) => {
      const keepId = dialogFields.id.value.trim() || undefined;
      populateRuleDialog(dialogFields, { ...preset, id: keepId }, Boolean(keepId));
    },
    ''
  );

  bindEvents();
  renderAll();

  if (diagnostics.supported) {
    const autoRules = rules.filter((r) => r.autoStart);
    if (autoRules.length > 0) {
      addLog({
        timestamp: new Date().toISOString(),
        level: 'info',
        ruleId: null,
        message: t('log.autoStart', { count: autoRules.length }),
      });
      manager.startAll(autoRules);
    }
  }
}

init();
