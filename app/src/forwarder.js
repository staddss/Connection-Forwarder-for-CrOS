import { getLocale, t } from './i18n.js';
import { getMinListenPort } from './rules.js';

export function getDirectSocketsDiagnostics(env = globalThis) {
  const isIsolatedAppOrigin = env.location?.protocol === 'isolated-app:';
  const crossOriginIsolated = Boolean(env.crossOriginIsolated);
  const hasTCPServerSocket = typeof env.TCPServerSocket === 'function';
  const hasTCPSocket = typeof env.TCPSocket === 'function';
  const hasUDPSocket = typeof env.UDPSocket === 'function';
  const isIsolatedContext =
    Boolean(env.isIsolatedContext) ||
    isIsolatedAppOrigin ||
    (crossOriginIsolated && hasTCPServerSocket);
  const supported = hasTCPServerSocket && hasTCPSocket && hasUDPSocket;
  return {
    isIsolatedContext,
    isIsolatedAppOrigin,
    crossOriginIsolated,
    hasTCPServerSocket,
    hasTCPSocket,
    hasUDPSocket,
    supported,
  };
}

export function formatSocketError(error, rule, locale = getLocale()) {
  const name = error?.name || '';
  const message = error?.message || String(error);
  const proto = rule?.protocol || 'TCP';
  const port = rule?.listenPort;

  if (name === 'NotAllowedError') {
    const minPort = getMinListenPort(proto);
    return t('sockErr.notAllowed', { proto, port, message, minPort }, locale);
  }
  if (name === 'SecurityError') {
    return t('sockErr.security', { message }, locale);
  }
  if (name === 'NetworkError') {
    return t(
      'sockErr.network',
      { message, port, targetAddress: rule?.targetAddress, targetPort: rule?.targetPort },
      locale
    );
  }
  if (name === 'TypeError') {
    return t('sockErr.type', { message }, locale);
  }
  return t('sockErr.generic', { detail: `${name ? `${name}: ` : ''}${message}` }, locale);
}

async function safeCloseSocket(socket) {
  if (!socket || typeof socket.close !== 'function') return;
  try {
    await socket.close();
  } catch {
    // Ignore close errors during teardown
  }
}

async function safeCancelReader(reader) {
  if (!reader) return;
  try {
    await reader.cancel();
  } catch {
    // Ignore cancel errors during teardown
  }
}

async function safeCloseWriter(writer) {
  if (!writer) return;
  try {
    await writer.close();
  } catch {
    // Ignore close errors during teardown
  }
}

class TcpRuleRunner {
  constructor(rule, sockets, hooks) {
    this.rule = rule;
    this.sockets = sockets;
    this.hooks = hooks;
    this.stopping = false;
    this.server = null;
    this.acceptReader = null;
    this.acceptLoopPromise = null;
    this.activePairs = new Set();
    this.stats = {
      activeConnections: 0,
      totalConnections: 0,
      bytesUp: 0,
      bytesDown: 0,
    };
  }

  async start() {
    const TCPServerSocketCtor = this.sockets.TCPServerSocket;
    if (typeof TCPServerSocketCtor !== 'function') {
      throw new Error(t('log.tcpServerMissing'));
    }

    this.server = new TCPServerSocketCtor(this.rule.listenAddress, {
      localPort: this.rule.listenPort,
      backlog: 64,
    });
    const opened = await this.server.opened;
    this.acceptReader = opened.readable.getReader();
    this.acceptLoopPromise = this.acceptLoop();
    const listen = `${opened.localAddress || this.rule.listenAddress}:${opened.localPort || this.rule.listenPort}`;
    const target = `${this.rule.targetAddress}:${this.rule.targetPort}`;
    this.hooks.onLog('info', t('log.tcpListening', { listen, target }));
  }

  async acceptLoop() {
    try {
      while (!this.stopping) {
        const { value: clientSocket, done } = await this.acceptReader.read();
        if (done) break;
        if (!clientSocket) continue;
        this.handleClient(clientSocket).catch((err) => {
          if (!this.stopping) {
            this.hooks.onLog('error', t('log.tcpClientError', { error: formatSocketError(err, this.rule) }));
          }
        });
      }
    } catch (err) {
      if (!this.stopping) {
        this.hooks.onLog('error', t('log.tcpAcceptError', { error: formatSocketError(err, this.rule) }));
      }
    }
  }

  async handleClient(clientSocket) {
    const TCPSocketCtor = this.sockets.TCPSocket;
    let upstreamSocket = null;
    let pair = null;
    let clientLabel = 'client';

    try {
      upstreamSocket = new TCPSocketCtor(this.rule.targetAddress, this.rule.targetPort, {
        noDelay: true,
      });

      const [clientOpened, upstreamOpened] = await Promise.all([
        clientSocket.opened,
        upstreamSocket.opened,
      ]);

      clientLabel = `${clientOpened.remoteAddress || '?'}:${clientOpened.remotePort || '?'}`;
      pair = { clientSocket, upstreamSocket };
      this.activePairs.add(pair);
      this.stats.activeConnections = this.activePairs.size;
      this.stats.totalConnections += 1;
      this.hooks.onStatsChange();
      this.hooks.onLog(
        'info',
        t('log.tcpConnected', {
          client: clientLabel,
          target: `${this.rule.targetAddress}:${this.rule.targetPort}`,
        })
      );

      const pumpUp = this.pumpStream(clientOpened.readable, upstreamOpened.writable, 'bytesUp');
      const pumpDown = this.pumpStream(upstreamOpened.readable, clientOpened.writable, 'bytesDown');

      await Promise.allSettled([pumpUp, pumpDown]);
    } catch (err) {
      if (!this.stopping) {
        this.hooks.onLog(
          'error',
          t('log.tcpForwardError', { client: clientLabel, error: formatSocketError(err, this.rule) })
        );
      }
    } finally {
      if (pair) {
        this.activePairs.delete(pair);
        this.stats.activeConnections = this.activePairs.size;
      }
      await Promise.allSettled([safeCloseSocket(clientSocket), safeCloseSocket(upstreamSocket)]);
      this.hooks.onStatsChange();
    }
  }

  async pumpStream(readable, writable, counterKey) {
    const reader = readable.getReader();
    const writer = writable.getWriter();
    try {
      while (!this.stopping) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;
        const byteLength = value.byteLength ?? value.length ?? 0;
        await writer.write(value);
        this.stats[counterKey] += byteLength;
      }
    } catch {
      // Peer closed or aborted stream
    } finally {
      await safeCancelReader(reader);
      await safeCloseWriter(writer);
      try {
        reader.releaseLock();
      } catch {
        // Ignore
      }
      try {
        writer.releaseLock();
      } catch {
        // Ignore
      }
    }
  }

  async stop() {
    this.stopping = true;
    await safeCancelReader(this.acceptReader);
    const closes = [safeCloseSocket(this.server)];
    for (const pair of this.activePairs) {
      closes.push(safeCloseSocket(pair.clientSocket), safeCloseSocket(pair.upstreamSocket));
    }
    this.activePairs.clear();
    this.stats.activeConnections = 0;
    await Promise.allSettled(closes);
    if (this.acceptLoopPromise) {
      await Promise.allSettled([this.acceptLoopPromise]);
    }
    this.hooks.onLog(
      'info',
      t('log.tcpStopped', { listen: `${this.rule.listenAddress}:${this.rule.listenPort}` })
    );
  }
}

class UdpRuleRunner {
  constructor(rule, sockets, hooks, idleTimeoutMs = 60_000) {
    this.rule = rule;
    this.sockets = sockets;
    this.hooks = hooks;
    this.idleTimeoutMs = idleTimeoutMs;
    this.stopping = false;
    this.listenSocket = null;
    this.listenReader = null;
    this.listenWriter = null;
    this.receiveLoopPromise = null;
    this.sweepTimer = null;
    this.sessions = new Map();
    this.stats = {
      activeConnections: 0,
      totalConnections: 0,
      bytesUp: 0,
      bytesDown: 0,
    };
  }

  async start() {
    const UDPSocketCtor = this.sockets.UDPSocket;
    if (typeof UDPSocketCtor !== 'function') {
      throw new Error(t('log.udpSocketMissing'));
    }

    this.listenSocket = new UDPSocketCtor({
      localAddress: this.rule.listenAddress,
      localPort: this.rule.listenPort,
    });
    const opened = await this.listenSocket.opened;
    this.listenReader = opened.readable.getReader();
    this.listenWriter = opened.writable.getWriter();

    const sweepIntervalMs = Math.max(20, Math.min(10_000, Math.floor(this.idleTimeoutMs / 2)));
    this.sweepTimer = setInterval(() => {
      this.sweepIdleSessions().catch(() => {});
    }, sweepIntervalMs);
    if (typeof this.sweepTimer.unref === 'function') {
      this.sweepTimer.unref();
    }

    this.receiveLoopPromise = this.receiveLoop();
    const listen = `${opened.localAddress || this.rule.listenAddress}:${opened.localPort || this.rule.listenPort}`;
    const target = `${this.rule.targetAddress}:${this.rule.targetPort}`;
    this.hooks.onLog('info', t('log.udpListening', { listen, target }));
  }

  async receiveLoop() {
    try {
      while (!this.stopping) {
        const { value: message, done } = await this.listenReader.read();
        if (done) break;
        if (!message || !message.data) continue;
        await this.forwardInbound(message);
      }
    } catch (err) {
      if (!this.stopping) {
        this.hooks.onLog('error', t('log.udpReceiveError', { error: formatSocketError(err, this.rule) }));
      }
    }
  }

  async forwardInbound(message) {
    const clientAddr = message.remoteAddress;
    const clientPort = message.remotePort;
    const key = `${clientAddr}:${clientPort}`;
    const byteLength = message.data.byteLength ?? message.data.length ?? 0;

    let session = this.sessions.get(key);
    if (!session) {
      try {
        session = await this.createSession(key, clientAddr, clientPort);
      } catch (err) {
        this.hooks.onLog('error', t('log.udpSessionError', { key, error: formatSocketError(err, this.rule) }));
        return;
      }
    }

    session.lastSeen = Date.now();
    try {
      await session.writer.write({ data: message.data });
      this.stats.bytesUp += byteLength;
      this.hooks.onStatsChange();
    } catch (err) {
      this.hooks.onLog('error', t('log.udpSendError', { key, error: formatSocketError(err, this.rule) }));
      await this.closeSession(key);
    }
  }

  async createSession(key, clientAddr, clientPort) {
    const UDPSocketCtor = this.sockets.UDPSocket;
    const upstreamSocket = new UDPSocketCtor({
      remoteAddress: this.rule.targetAddress,
      remotePort: this.rule.targetPort,
    });
    const opened = await upstreamSocket.opened;
    const writer = opened.writable.getWriter();
    const reader = opened.readable.getReader();

    const session = {
      key,
      clientAddr,
      clientPort,
      socket: upstreamSocket,
      writer,
      reader,
      lastSeen: Date.now(),
      pumpPromise: null,
    };

    this.sessions.set(key, session);
    this.stats.activeConnections = this.sessions.size;
    this.stats.totalConnections += 1;
    this.hooks.onStatsChange();

    session.pumpPromise = this.pumpUpstreamReplies(session);
    return session;
  }

  async pumpUpstreamReplies(session) {
    try {
      while (!this.stopping) {
        const { value: reply, done } = await session.reader.read();
        if (done) break;
        if (!reply || !reply.data) continue;
        session.lastSeen = Date.now();
        const byteLength = reply.data.byteLength ?? reply.data.length ?? 0;
        await this.listenWriter.write({
          data: reply.data,
          remoteAddress: session.clientAddr,
          remotePort: session.clientPort,
        });
        this.stats.bytesDown += byteLength;
        this.hooks.onStatsChange();
      }
    } catch {
      // Upstream closed or aborted
    } finally {
      if (this.sessions.get(session.key) === session) {
        await this.closeSession(session.key);
      }
    }
  }

  async closeSession(key) {
    const session = this.sessions.get(key);
    if (!session) return;
    this.sessions.delete(key);
    this.stats.activeConnections = this.sessions.size;
    await safeCancelReader(session.reader);
    await safeCloseWriter(session.writer);
    await safeCloseSocket(session.socket);
    this.hooks.onStatsChange();
  }

  async sweepIdleSessions() {
    if (this.stopping) return;
    const now = Date.now();
    const expired = [];
    for (const [key, session] of this.sessions) {
      if (now - session.lastSeen >= this.idleTimeoutMs) {
        expired.push(key);
      }
    }
    await Promise.allSettled(expired.map((key) => this.closeSession(key)));
  }

  async stop() {
    this.stopping = true;
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    await safeCancelReader(this.listenReader);
    await safeCloseWriter(this.listenWriter);
    await safeCloseSocket(this.listenSocket);

    const sessionKeys = Array.from(this.sessions.keys());
    await Promise.allSettled(sessionKeys.map((key) => this.closeSession(key)));

    if (this.receiveLoopPromise) {
      await Promise.allSettled([this.receiveLoopPromise]);
    }
    this.hooks.onLog(
      'info',
      t('log.udpStopped', { listen: `${this.rule.listenAddress}:${this.rule.listenPort}` })
    );
  }
}

export class ForwarderManager {
  constructor(options = {}) {
    this.sockets = options.sockets || {
      TCPServerSocket: globalThis.TCPServerSocket,
      TCPSocket: globalThis.TCPSocket,
      UDPSocket: globalThis.UDPSocket,
    };
    this.onStateChange = typeof options.onStateChange === 'function' ? options.onStateChange : () => {};
    this.onLog = typeof options.onLog === 'function' ? options.onLog : () => {};
    this.udpIdleTimeoutMs = options.udpIdleTimeoutMs ?? 60_000;
    this.runners = new Map();
    this.statuses = new Map();
  }

  emitLog(level, ruleId, message) {
    this.onLog({
      timestamp: new Date().toISOString(),
      level,
      ruleId,
      message,
    });
  }

  ensureStatus(ruleId) {
    if (!this.statuses.has(ruleId)) {
      this.statuses.set(ruleId, {
        state: 'stopped',
        error: null,
        activeConnections: 0,
        totalConnections: 0,
        bytesUp: 0,
        bytesDown: 0,
      });
    }
    return this.statuses.get(ruleId);
  }

  syncRunnerStats(ruleId) {
    const runner = this.runners.get(ruleId);
    if (!runner) return;
    const status = this.ensureStatus(ruleId);
    status.activeConnections = runner.stats.activeConnections;
    status.totalConnections = runner.stats.totalConnections;
    status.bytesUp = runner.stats.bytesUp;
    status.bytesDown = runner.stats.bytesDown;
  }

  getRuleStatus(ruleId) {
    this.syncRunnerStats(ruleId);
    return { ...this.ensureStatus(ruleId) };
  }

  getAllStatuses() {
    const result = {};
    for (const ruleId of this.statuses.keys()) {
      result[ruleId] = this.getRuleStatus(ruleId);
    }
    return result;
  }

  async startRule(rule) {
    if (this.runners.has(rule.id)) {
      return { ok: true, alreadyRunning: true };
    }

    const status = this.ensureStatus(rule.id);
    status.state = 'starting';
    status.error = null;
    this.onStateChange();

    const hooks = {
      onLog: (level, message) => this.emitLog(level, rule.id, message),
      onStatsChange: () => {
        this.syncRunnerStats(rule.id);
        this.onStateChange();
      },
    };

    const runner =
      rule.protocol === 'UDP'
        ? new UdpRuleRunner(rule, this.sockets, hooks, this.udpIdleTimeoutMs)
        : new TcpRuleRunner(rule, this.sockets, hooks);

    try {
      await runner.start();
      this.runners.set(rule.id, runner);
      status.state = 'running';
      status.error = null;
      this.syncRunnerStats(rule.id);
      this.onStateChange();
      return { ok: true };
    } catch (err) {
      const errorMsg = formatSocketError(err, rule);
      await safeCloseSocket(runner.server || runner.listenSocket);
      status.state = 'error';
      status.error = errorMsg;
      status.activeConnections = 0;
      this.emitLog('error', rule.id, errorMsg);
      this.onStateChange();
      return { ok: false, error: errorMsg };
    }
  }

  async stopRule(ruleId) {
    const runner = this.runners.get(ruleId);
    if (!runner) {
      const status = this.ensureStatus(ruleId);
      status.state = 'stopped';
      status.activeConnections = 0;
      this.onStateChange();
      return { ok: true };
    }

    this.runners.delete(ruleId);
    await runner.stop();
    const status = this.ensureStatus(ruleId);
    status.state = 'stopped';
    status.activeConnections = 0;
    status.bytesUp = runner.stats.bytesUp;
    status.bytesDown = runner.stats.bytesDown;
    status.totalConnections = runner.stats.totalConnections;
    this.onStateChange();
    return { ok: true };
  }

  async startAll(rules) {
    const results = [];
    for (const rule of rules) {
      results.push({ id: rule.id, ...(await this.startRule(rule)) });
    }
    return results;
  }

  async stopAll() {
    const ids = Array.from(this.runners.keys());
    await Promise.allSettled(ids.map((id) => this.stopRule(id)));
  }
}
