import { t } from './i18n.js';
import {
  getListenAddressPresets,
  getTargetAddressPresets,
  MAX_PORT,
  formatBytes,
  getMinListenPort,
} from './rules.js';

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function renderDiagnostics(container, diagnostics) {
  if (diagnostics.supported) {
    container.className = 'banner banner-ok';
    const title = el('p', 'banner-title', t('diag.okTitle'));
    const detail = el('p', '', t('diag.okDetail'));
    detail.style.margin = '0';
    container.replaceChildren(title, detail);
    return;
  }

  container.className = 'banner banner-warn';
  const title = el('p', 'banner-title', t('diag.warnTitle'));
  const desc = el(
    'div',
    '',
    t('diag.warnState', {
      protocol: globalThis.location?.protocol || 'unknown',
      crossOriginIsolated: diagnostics.crossOriginIsolated,
      hasTCPServerSocket: diagnostics.hasTCPServerSocket,
      hasTCPSocket: diagnostics.hasTCPSocket,
      hasUDPSocket: diagnostics.hasUDPSocket,
    })
  );
  const steps = el('ul', 'banner-list');
  const items = [t('diag.step1'), t('diag.step2'), t('diag.step3')];
  for (const text of items) {
    steps.appendChild(el('li', '', text));
  }
  container.replaceChildren(title, desc, steps);
}

export function renderSummary(pillRunning, pillConnections, rules, statuses) {
  let runningCount = 0;
  let activeConns = 0;
  for (const rule of rules) {
    const st = statuses[rule.id];
    if (!st) continue;
    if (st.state === 'running') runningCount += 1;
    activeConns += st.activeConnections || 0;
  }

  pillRunning.textContent = t('summary.running', { running: runningCount, total: rules.length });
  pillRunning.className = runningCount > 0 ? 'pill pill-active' : 'pill';
  pillConnections.textContent = t('summary.connections', { count: activeConns });
}

export function renderPresetButtons(container, presets, onSelect, prefix = '') {
  const buttons = presets.map((preset) => {
    const btn = el('button', 'btn btn-ghost btn-sm', `${prefix}${preset.name}`);
    btn.type = 'button';
    btn.addEventListener('click', () => onSelect(preset));
    return btn;
  });
  container.replaceChildren(...buttons);
}

function stateLabel(state) {
  if (state === 'running') return t('state.running');
  if (state === 'starting') return t('state.starting');
  if (state === 'error') return t('state.error');
  return t('state.stopped');
}

export function renderRules(container, rules, statuses, canStart, presets, handlers) {
  if (rules.length === 0) {
    const empty = el('div', 'empty-state');
    empty.appendChild(el('p', '', t('rules.empty')));
    const presetWrap = el('div', 'preset-buttons');
    presetWrap.style.justifyContent = 'center';
    for (const preset of presets) {
      const btn = el('button', 'btn btn-secondary btn-sm', `+ ${preset.name}`);
      btn.type = 'button';
      btn.addEventListener('click', () => handlers.onQuickAddPreset(preset));
      presetWrap.appendChild(btn);
    }
    empty.appendChild(presetWrap);
    container.replaceChildren(empty);
    return;
  }

  const cards = rules.map((rule) => {
    const status = statuses[rule.id] || {
      state: 'stopped',
      error: null,
      activeConnections: 0,
      totalConnections: 0,
      bytesUp: 0,
      bytesDown: 0,
    };

    const card = el('article', 'rule-card');
    card.dataset.ruleId = rule.id;
    card.dataset.state = status.state;

    const header = el('div', 'rule-card-header');
    const title = el('h3', 'rule-title', rule.name);
    const badges = el('div', 'badges');
    badges.appendChild(el('span', 'badge badge-proto', rule.protocol));
    if (rule.autoStart) {
      badges.appendChild(el('span', 'badge', t('badge.autoStart')));
    }
    const stateBadge = el('span', `badge badge-${status.state}`, stateLabel(status.state));
    badges.appendChild(stateBadge);
    header.append(title, badges);

    const listenHost = rule.listenAddress.includes(':') ? `[${rule.listenAddress}]` : rule.listenAddress;
    const targetHost = rule.targetAddress.includes(':') ? `[${rule.targetAddress}]` : rule.targetAddress;
    const route = el('div', 'rule-route', `${listenHost}:${rule.listenPort}  →  ${targetHost}:${rule.targetPort}`);

    const stats = el('div', 'rule-stats');
    stats.appendChild(
      el('span', '', t('stats.connections', { active: status.activeConnections, total: status.totalConnections }))
    );
    stats.appendChild(el('span', '', t('stats.sent', { bytes: formatBytes(status.bytesUp) })));
    stats.appendChild(el('span', '', t('stats.received', { bytes: formatBytes(status.bytesDown) })));

    card.append(header, route, stats);

    if (status.error) {
      card.appendChild(el('div', 'rule-error', status.error));
    }

    const actions = el('div', 'rule-actions');
    if (status.state === 'running' || status.state === 'starting') {
      const stopBtn = el('button', 'btn btn-warning btn-sm', t('btn.stop'));
      stopBtn.type = 'button';
      stopBtn.addEventListener('click', () => handlers.onStop(rule.id));
      actions.appendChild(stopBtn);
    } else {
      const startBtn = el('button', 'btn btn-success btn-sm', t('btn.start'));
      startBtn.type = 'button';
      startBtn.disabled = !canStart;
      startBtn.addEventListener('click', () => handlers.onStart(rule.id));
      actions.appendChild(startBtn);
    }

    const editBtn = el('button', 'btn btn-ghost btn-sm', t('btn.edit'));
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => handlers.onEdit(rule));
    actions.appendChild(editBtn);

    const delBtn = el('button', 'btn btn-danger btn-sm', t('btn.delete'));
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => handlers.onDelete(rule.id));
    actions.appendChild(delBtn);

    card.appendChild(actions);
    return card;
  });

  container.replaceChildren(...cards);
}

export function renderLogs(listElement, logs) {
  if (logs.length === 0) {
    listElement.replaceChildren(el('li', 'log-empty', t('logs.empty')));
    return;
  }

  const items = logs.map((entry) => {
    const cls =
      entry.level === 'error'
        ? 'log-item log-error'
        : entry.level === 'warn'
          ? 'log-item log-warn'
          : 'log-item';
    const li = el('li', cls);
    const timeStr = entry.timestamp ? entry.timestamp.slice(11, 19) : '--:--:--';
    li.appendChild(el('span', 'log-time', `[${timeStr}]`));
    li.appendChild(el('span', 'log-msg', entry.message));
    return li;
  });

  listElement.replaceChildren(...items);
}

export function initAddressSelects(listenSelect, targetSelect) {
  const prevListen = listenSelect.value;
  const prevTarget = targetSelect.value;

  const listenPresets = getListenAddressPresets();
  const listenOpts = listenPresets.map((p) => {
    const opt = el('option', '', p.label);
    opt.value = p.value;
    return opt;
  });
  const listenCustom = el('option', '', t('option.custom'));
  listenCustom.value = '__custom__';
  listenOpts.push(listenCustom);
  listenSelect.replaceChildren(...listenOpts);
  if (prevListen) {
    listenSelect.value = prevListen;
  }

  const targetPresets = getTargetAddressPresets();
  const targetOpts = targetPresets.map((p) => {
    const opt = el('option', '', p.label);
    opt.value = p.value;
    return opt;
  });
  const targetCustom = el('option', '', t('option.custom'));
  targetCustom.value = '__custom__';
  targetOpts.push(targetCustom);
  targetSelect.replaceChildren(...targetOpts);
  if (prevTarget) {
    targetSelect.value = prevTarget;
  }
}

export function syncListenPortConstraints(protocolSelect, portInput, hintEl) {
  const proto = protocolSelect.value === 'UDP' ? 'UDP' : 'TCP';
  const minPort = getMinListenPort(proto);
  portInput.min = String(minPort);
  portInput.max = String(MAX_PORT);
  hintEl.textContent = t('hint.listenPort', { protocol: proto, min: minPort, max: MAX_PORT });
}

export function populateRuleDialog(fields, rule, isEdit) {
  fields.title.textContent = isEdit ? t('dialog.editTitle') : t('dialog.addTitle');
  fields.id.value = isEdit && rule?.id ? rule.id : '';
  fields.name.value = rule?.name || '';
  fields.protocol.value = rule?.protocol === 'UDP' ? 'UDP' : 'TCP';
  fields.listenPort.value = rule?.listenPort ? String(rule.listenPort) : '38080';
  fields.listenCustom.value = rule?.listenAddress || '0.0.0.0';
  fields.targetPort.value = rule?.targetPort ? String(rule.targetPort) : '8080';
  fields.targetCustom.value = rule?.targetAddress || '127.0.0.1';
  fields.autoStart.checked = Boolean(rule?.autoStart);

  const hasListenPreset = getListenAddressPresets().some((p) => p.value === fields.listenCustom.value);
  fields.listenSelect.value = hasListenPreset ? fields.listenCustom.value : '__custom__';

  const hasTargetPreset = getTargetAddressPresets().some((p) => p.value === fields.targetCustom.value);
  fields.targetSelect.value = hasTargetPreset ? fields.targetCustom.value : '__custom__';

  syncListenPortConstraints(fields.protocol, fields.listenPort, fields.listenPortHint);
  setDialogErrors(fields.errorBox, []);
}

export function readRuleDialog(fields) {
  return {
    id: fields.id.value.trim() || undefined,
    name: fields.name.value.trim(),
    protocol: fields.protocol.value,
    listenAddress: fields.listenCustom.value.trim(),
    listenPort: Number(fields.listenPort.value),
    targetAddress: fields.targetCustom.value.trim(),
    targetPort: Number(fields.targetPort.value),
    autoStart: fields.autoStart.checked,
    enabled: false,
  };
}

export function setDialogErrors(errorBox, errors) {
  if (!errors || errors.length === 0) {
    errorBox.hidden = true;
    errorBox.replaceChildren();
    return;
  }
  const ul = el('ul');
  for (const err of errors) {
    ul.appendChild(el('li', '', err));
  }
  errorBox.replaceChildren(ul);
  errorBox.hidden = false;
}
