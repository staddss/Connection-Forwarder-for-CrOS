export const LANG_STORAGE_KEY = 'iwa-connection-forwarder.lang.v1';

export const MESSAGES = {
  ja: {
    // Header & actions
    'btn.addRule': 'ルール追加',
    'btn.startAll': 'すべて開始',
    'btn.stopAll': 'すべて停止',
    'btn.export': 'エクスポート',
    'btn.import': 'インポート',
    'btn.clearLogs': 'クリア',
    'btn.start': '開始',
    'btn.stop': '停止',
    'btn.edit': '編集',
    'btn.delete': '削除',
    'btn.cancel': 'キャンセル',
    'btn.save': '保存',
    'btn.confirmDelete': '削除する',
    'aria.close': '閉じる',
    'aria.language': '言語',
    'aria.notice': '制限事項の案内',
    'aria.quickPresets': 'クイックプリセット',

    // Summary pills
    'summary.running': '稼働中: {running} / {total}',
    'summary.connections': '接続中: {count}',

    // Notice bar
    'notice.label': '利用上の注意:',
    'notice.beforePorts': ' Direct Sockets API の仕様により、待ち受けポートは ',
    'notice.tcpRange': 'TCP: 32678〜65535',
    'notice.sep': '・',
    'notice.udpRange': 'UDP: 1024〜65535',
    'notice.afterPorts': ' のみ利用できます。',
    'notice.line2': 'ポート転送はこのウィンドウを開いている間のみ有効です（最小化して動作させられます）。',

    // Section headings
    'heading.rules': '転送ルール',
    'heading.logs': '接続ログ',

    // Diagnostics banner
    'diag.okTitle': 'Direct Sockets API 利用可能（Isolated Context）',
    'diag.okDetail': 'TCPServerSocket / TCPSocket / UDPSocket がすべて有効です。ルールを開始して LAN からの接続を受け付けできます。',
    'diag.warnTitle': 'Direct Sockets API が利用できない環境です',
    'diag.warnState': '状態: protocol={protocol} / crossOriginIsolated={crossOriginIsolated} / TCPServerSocket={hasTCPServerSocket} / TCPSocket={hasTCPSocket} / UDPSocket={hasUDPSocket}',
    'diag.step1': 'chrome://flags/#enable-isolated-web-app-dev-mode（および #enable-isolated-web-app-unmanaged-install）を有効化して ChromeOS を再起動してください。',
    'diag.step2': 'ChromeOS 設定 → アプリ →「独立したウェブアプリをオンにする」が有効になっていることを確認してください。',
    'diag.step3': 'chrome://iwa-dev（ChromeOS M158+）または chrome://web-app-internals（旧バージョン）からインストールし、isolated-app:// ウィンドウで起動してください。',

    // Rules panel & cards
    'rules.empty': '転送ルールがまだ登録されていません。「ルール追加」またはプリセットから作成してください。',
    'state.running': '稼働中',
    'state.starting': '開始中…',
    'state.error': 'エラー',
    'state.stopped': '停止中',
    'badge.autoStart': '自動開始',
    'stats.connections': '接続: {active} (累計 {total})',
    'stats.sent': '送信: {bytes}',
    'stats.received': '受信: {bytes}',

    // Logs
    'logs.empty': 'ログはまだありません。',

    // Rule dialog
    'dialog.addTitle': '転送ルールを追加',
    'dialog.editTitle': '転送ルールを編集',
    'dialog.applyPreset': 'プリセットを適用:',
    'field.name': 'ルール名',
    'placeholder.name': '例: Baguette Web Server',
    'field.protocol': 'プロトコル',
    'field.listenPort': '待ち受けポート (Chromebook側)',
    'hint.listenPort': '{protocol} は {min}〜{max}',
    'field.listenSelect': '待ち受けアドレス',
    'field.listenCustom': '待ち受けアドレス (直接入力)',
    'field.targetSelect': '転送先プリセット',
    'field.targetPort': '転送先ポート',
    'field.targetCustom': '転送先アドレス (ホスト名またはIP)',
    'field.autoStart': 'アプリ起動時に自動で転送を開始する',
    'option.custom': 'カスタム入力',

    // Address presets
    'preset.listen.0.0.0.0': '0.0.0.0 (全IPv4インターフェース / LAN公開)',
    'preset.listen.::': ':: (全IPv6インターフェース)',
    'preset.listen.127.0.0.1': '127.0.0.1 (ループバックのみ)',
    'preset.target.127.0.0.1': '127.0.0.1 (Baguette Linux)',
    'preset.target.100.115.92.2': '100.115.92.2 (Android ARCVM)',

    // Confirm delete dialog
    'confirm.title': 'ルールの削除確認',
    'confirm.message': 'ルール「{name}」を削除してもよろしいですか？',
    'confirm.runningNote': '※ 稼働中のため転送も停止されます。',

    // Validation errors
    'err.invalidRule': 'ルールデータが不正です。',
    'err.protocol': 'プロトコルは TCP または UDP を選択してください。',
    'err.listenAddress': '待ち受けアドレスは有効な IPv4 または IPv6 アドレスで入力してください（例: 0.0.0.0, ::, 127.0.0.1）。',
    'err.udpListenPort': 'UDP 待ち受けポートは {min}〜{max} の整数で指定してください。',
    'err.tcpListenPort': 'TCP 待ち受けポートは Direct Sockets 仕様により {min}〜{max} の整数で指定してください。',
    'err.targetAddress': '転送先アドレスを入力してください（空白は使用できません）。',
    'err.targetPort': '転送先ポートは 1〜{max} の整数で指定してください。',
    'err.conflict': '同じ待ち受け設定 ({protocol} {listenAddress}:{listenPort}) のルール「{name}」が既に存在します。',
    'err.invalidJson': 'JSON の形式が不正です。',
    'err.missingRulesArray': 'rules 配列が見つかりません。',

    // Socket errors
    'sockErr.notAllowed': '{proto} ポート {port} の利用が拒否されました ({message})。{proto} 待ち受けポートは {minPort} 以上を指定し、manifest.webmanifest の permissions_policy（direct-sockets / local-network / loopback-network）を確認してください。',
    'sockErr.security': 'セキュリティ制限によりソケットを開けません ({message})。Isolated Web App (isolated-app://) コンテキストで起動しているか確認してください。',
    'sockErr.network': 'ネットワークエラー ({message})。ポート {port} が他のアプリで使用中、または待ち受けアドレス・宛先 ({targetAddress}:{targetPort}) に到達できない可能性があります。',
    'sockErr.type': 'パラメータエラー ({message})。IPアドレスやポート番号の形式を確認してください。',
    'sockErr.generic': 'ソケットエラー ({detail})',

    // Runner & app logs
    'log.tcpServerMissing': 'TCPServerSocket API が利用できません。',
    'log.udpSocketMissing': 'UDPSocket API が利用できません。',
    'log.tcpListening': 'TCP 待ち受け開始: {listen} → {target}',
    'log.tcpAcceptError': 'TCP accept エラー: {error}',
    'log.tcpClientError': 'TCP 接続処理エラー: {error}',
    'log.tcpConnected': 'TCP 接続: {client} → {target}',
    'log.tcpForwardError': 'TCP 転送エラー ({client}): {error}',
    'log.tcpStopped': 'TCP 待ち受け停止: {listen}',
    'log.udpListening': 'UDP 待ち受け開始: {listen} → {target}',
    'log.udpReceiveError': 'UDP 受信エラー: {error}',
    'log.udpSessionError': 'UDP セッション作成エラー ({key}): {error}',
    'log.udpSendError': 'UDP 送信エラー ({key}): {error}',
    'log.udpStopped': 'UDP 待ち受け停止: {listen}',
    'log.saveFailed': 'ルールの保存に失敗しました: {error}',
    'log.ruleAdded': 'ルールを追加しました: {name}',
    'log.ruleUpdated': 'ルールを更新しました: {name}',
    'log.ruleDeleted': 'ルールを削除しました: {name}',
    'log.exported': '{count} 件のルールをエクスポートしました。',
    'log.importFailed': 'インポート失敗: {errors}',
    'log.importSummary': 'インポート完了: 追加 {added} 件 / 重複等でスキップ {skipped} 件',
    'log.importInvalidSuffix': ' / 無効 {invalid} 件',
    'log.autoStart': '自動開始ルール {count} 件を起動します。',
  },
  en: {
    // Header & actions
    'btn.addRule': 'Add Rule',
    'btn.startAll': 'Start All',
    'btn.stopAll': 'Stop All',
    'btn.export': 'Export',
    'btn.import': 'Import',
    'btn.clearLogs': 'Clear',
    'btn.start': 'Start',
    'btn.stop': 'Stop',
    'btn.edit': 'Edit',
    'btn.delete': 'Delete',
    'btn.cancel': 'Cancel',
    'btn.save': 'Save',
    'btn.confirmDelete': 'Delete',
    'aria.close': 'Close',
    'aria.language': 'Language',
    'aria.notice': 'Important notice',
    'aria.quickPresets': 'Quick presets',

    // Summary pills
    'summary.running': 'Running: {running} / {total}',
    'summary.connections': 'Active: {count}',

    // Notice bar
    'notice.label': 'Note:',
    'notice.beforePorts': ' Due to Direct Sockets API restrictions, listen ports must be in ',
    'notice.tcpRange': 'TCP: 32678–65535',
    'notice.sep': ' / ',
    'notice.udpRange': 'UDP: 1024–65535',
    'notice.afterPorts': '.',
    'notice.line2': 'Port forwarding stays active only while this window is open (minimizing is OK).',

    // Section headings
    'heading.rules': 'Forwarding Rules',
    'heading.logs': 'Connection Logs',

    // Diagnostics banner
    'diag.okTitle': 'Direct Sockets API available (Isolated Context)',
    'diag.okDetail': 'TCPServerSocket / TCPSocket / UDPSocket are all enabled. Start a rule to accept incoming LAN connections.',
    'diag.warnTitle': 'Direct Sockets API is not available in this environment',
    'diag.warnState': 'Status: protocol={protocol} / crossOriginIsolated={crossOriginIsolated} / TCPServerSocket={hasTCPServerSocket} / TCPSocket={hasTCPSocket} / UDPSocket={hasUDPSocket}',
    'diag.step1': 'Enable chrome://flags/#enable-isolated-web-app-dev-mode (and #enable-isolated-web-app-unmanaged-install), then restart ChromeOS.',
    'diag.step2': 'Verify that ChromeOS Settings → Apps → "Turn on Isolated Web Apps" is enabled.',
    'diag.step3': 'Install from chrome://iwa-dev (ChromeOS M158+) or chrome://web-app-internals (older versions), and launch in an isolated-app:// window.',

    // Rules panel & cards
    'rules.empty': 'No forwarding rules yet. Click "Add Rule" or choose a preset to create one.',
    'state.running': 'Running',
    'state.starting': 'Starting…',
    'state.error': 'Error',
    'state.stopped': 'Stopped',
    'badge.autoStart': 'Auto-start',
    'stats.connections': 'Connections: {active} (total {total})',
    'stats.sent': 'Sent: {bytes}',
    'stats.received': 'Received: {bytes}',

    // Logs
    'logs.empty': 'No log entries yet.',

    // Rule dialog
    'dialog.addTitle': 'Add Forwarding Rule',
    'dialog.editTitle': 'Edit Forwarding Rule',
    'dialog.applyPreset': 'Apply preset:',
    'field.name': 'Rule name',
    'placeholder.name': 'e.g. Baguette Web Server',
    'field.protocol': 'Protocol',
    'field.listenPort': 'Listen port (Chromebook)',
    'hint.listenPort': '{protocol}: {min}–{max}',
    'field.listenSelect': 'Listen address',
    'field.listenCustom': 'Listen address (custom)',
    'field.targetSelect': 'Target preset',
    'field.targetPort': 'Target port',
    'field.targetCustom': 'Target address (host or IP)',
    'field.autoStart': 'Start forwarding automatically on app launch',
    'option.custom': 'Custom input',

    // Address presets
    'preset.listen.0.0.0.0': '0.0.0.0 (All IPv4 interfaces / LAN)',
    'preset.listen.::': ':: (All IPv6 interfaces)',
    'preset.listen.127.0.0.1': '127.0.0.1 (Loopback only)',
    'preset.target.127.0.0.1': '127.0.0.1 (Baguette Linux)',
    'preset.target.100.115.92.2': '100.115.92.2 (Android ARCVM)',

    // Confirm delete dialog
    'confirm.title': 'Confirm Rule Deletion',
    'confirm.message': 'Delete rule "{name}"?',
    'confirm.runningNote': 'Note: This rule is running and forwarding will be stopped.',

    // Validation errors
    'err.invalidRule': 'Invalid rule data.',
    'err.protocol': 'Protocol must be TCP or UDP.',
    'err.listenAddress': 'Listen address must be a valid IPv4 or IPv6 literal (e.g. 0.0.0.0, ::, 127.0.0.1).',
    'err.udpListenPort': 'UDP listen port must be an integer between {min} and {max}.',
    'err.tcpListenPort': 'TCP listen port must be an integer between {min} and {max} per Direct Sockets rules.',
    'err.targetAddress': 'Enter a target address (no whitespace allowed).',
    'err.targetPort': 'Target port must be an integer between 1 and {max}.',
    'err.conflict': 'A rule "{name}" already uses {protocol} {listenAddress}:{listenPort}.',
    'err.invalidJson': 'Invalid JSON format.',
    'err.missingRulesArray': 'Could not find a rules array.',

    // Socket errors
    'sockErr.notAllowed': 'Access to {proto} port {port} was denied ({message}). Use {proto} listen port {minPort} or higher and verify permissions_policy (direct-sockets / local-network / loopback-network) in manifest.webmanifest.',
    'sockErr.security': 'Blocked by security policy ({message}). Confirm the app is running inside an Isolated Web App (isolated-app://) context.',
    'sockErr.network': 'Network error ({message}). Port {port} may already be in use, or the listen address / target ({targetAddress}:{targetPort}) may be unreachable.',
    'sockErr.type': 'Parameter error ({message}). Check the IP address and port format.',
    'sockErr.generic': 'Socket error ({detail})',

    // Runner & app logs
    'log.tcpServerMissing': 'TCPServerSocket API is not available.',
    'log.udpSocketMissing': 'UDPSocket API is not available.',
    'log.tcpListening': 'TCP listening: {listen} → {target}',
    'log.tcpAcceptError': 'TCP accept error: {error}',
    'log.tcpClientError': 'TCP connection handler error: {error}',
    'log.tcpConnected': 'TCP connected: {client} → {target}',
    'log.tcpForwardError': 'TCP forwarding error ({client}): {error}',
    'log.tcpStopped': 'TCP stopped: {listen}',
    'log.udpListening': 'UDP listening: {listen} → {target}',
    'log.udpReceiveError': 'UDP receive error: {error}',
    'log.udpSessionError': 'UDP session creation error ({key}): {error}',
    'log.udpSendError': 'UDP send error ({key}): {error}',
    'log.udpStopped': 'UDP stopped: {listen}',
    'log.saveFailed': 'Failed to save rules: {error}',
    'log.ruleAdded': 'Rule added: {name}',
    'log.ruleUpdated': 'Rule updated: {name}',
    'log.ruleDeleted': 'Rule deleted: {name}',
    'log.exported': 'Exported {count} rule(s).',
    'log.importFailed': 'Import failed: {errors}',
    'log.importSummary': 'Import complete: {added} added / {skipped} skipped (duplicates, etc.)',
    'log.importInvalidSuffix': ' / {invalid} invalid',
    'log.autoStart': 'Auto-starting {count} rule(s).',
  },
};

let currentLocale = 'ja';

export function normalizeLocale(value) {
  if (typeof value === 'string' && value.trim().toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'ja';
}

export function detectInitialLocale(storage = globalThis.localStorage, nav = globalThis.navigator) {
  try {
    const saved = storage?.getItem?.(LANG_STORAGE_KEY);
    if (saved === 'ja' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }

  const navLang = nav?.language;
  if (!navLang || String(navLang).toLowerCase().startsWith('ja')) {
    return 'ja';
  }
  return 'en';
}

export function getLocale() {
  return currentLocale;
}

export function setLocale(locale) {
  currentLocale = normalizeLocale(locale);
  return currentLocale;
}

export function t(key, params = {}, locale = currentLocale) {
  const dict = MESSAGES[locale] || MESSAGES.ja;
  const template = dict[key] ?? MESSAGES.ja[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  );
}

export function applyStaticTranslations(doc = globalThis.document, locale = currentLocale) {
  if (!doc) return;
  if (doc.documentElement) {
    doc.documentElement.lang = locale;
  }

  for (const node of doc.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.getAttribute('data-i18n'), {}, locale);
  }
  for (const node of doc.querySelectorAll('[data-i18n-placeholder]')) {
    node.placeholder = t(node.getAttribute('data-i18n-placeholder'), {}, locale);
  }
  for (const node of doc.querySelectorAll('[data-i18n-aria]')) {
    node.setAttribute('aria-label', t(node.getAttribute('data-i18n-aria'), {}, locale));
  }

  const noticeBar = doc.getElementById('notice-bar');
  if (noticeBar) {
    const strong = doc.createElement('strong');
    strong.textContent = t('notice.label', {}, locale);

    const tcpCode = doc.createElement('code');
    tcpCode.textContent = t('notice.tcpRange', {}, locale);

    const udpCode = doc.createElement('code');
    udpCode.textContent = t('notice.udpRange', {}, locale);

    noticeBar.replaceChildren(
      strong,
      doc.createTextNode(t('notice.beforePorts', {}, locale)),
      tcpCode,
      doc.createTextNode(t('notice.sep', {}, locale)),
      udpCode,
      doc.createTextNode(t('notice.afterPorts', {}, locale)),
      doc.createElement('br'),
      doc.createTextNode(t('notice.line2', {}, locale))
    );
  }
}
