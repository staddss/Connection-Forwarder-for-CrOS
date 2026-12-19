import test from 'node:test';
import assert from 'node:assert/strict';
import { ForwarderManager, getDirectSocketsDiagnostics } from '../app/src/forwarder.js';

function createDuplexStream() {
  let controller;
  const readable = new ReadableStream({
    start(c) {
      controller = c;
    },
  });
  return {
    readable,
    push(chunk) {
      try {
        controller.enqueue(chunk);
      } catch {
        // Already closed
      }
    },
    end() {
      try {
        controller.close();
      } catch {
        // Already closed
      }
    },
    fail(err) {
      try {
        controller.error(err);
      } catch {
        // Already closed
      }
    },
  };
}

function createFakeTcpSocket(options = {}) {
  const inbound = createDuplexStream();
  const writtenChunks = [];
  let closed = false;

  const writable = new WritableStream({
    write(chunk) {
      writtenChunks.push(chunk);
      if (typeof options.onWrite === 'function') {
        options.onWrite(chunk, { inbound, close });
      }
    },
    close() {
      closed = true;
    },
  });

  async function close() {
    if (closed) return;
    closed = true;
    inbound.end();
    if (typeof options.onClose === 'function') {
      options.onClose();
    }
  }

  return {
    socket: {
      opened: options.openError
        ? Promise.reject(options.openError)
        : Promise.resolve({
            readable: inbound.readable,
            writable,
            remoteAddress: options.remoteAddress || '192.168.1.50',
            remotePort: options.remotePort || 51234,
            localAddress: options.localAddress || '127.0.0.1',
            localPort: options.localPort || 8080,
          }),
      close,
    },
    inbound,
    writtenChunks,
    isClosed: () => closed,
  };
}

function createMockTcpEnv({ upstreamFactory }) {
  const servers = [];

  class FakeTCPServerSocket {
    constructor(localAddress, options) {
      this.localAddress = localAddress;
      this.localPort = options.localPort;
      this.acceptStream = createDuplexStream();
      this.closed = false;
      this.opened = Promise.resolve({
        readable: this.acceptStream.readable,
        localAddress,
        localPort: options.localPort,
      });
      servers.push(this);
    }
    async close() {
      this.closed = true;
      this.acceptStream.end();
    }
  }

  class FakeTCPSocket {
    constructor(remoteAddress, remotePort, options) {
      return upstreamFactory(remoteAddress, remotePort, options);
    }
  }

  return {
    TCPServerSocket: FakeTCPServerSocket,
    TCPSocket: FakeTCPSocket,
    servers,
  };
}

function createMockUdpEnv() {
  const instances = [];

  class FakeUDPSocket {
    constructor(options) {
      this.options = options;
      this.inbound = createDuplexStream();
      this.sent = [];
      this.closed = false;
      this.onWrite = null;
      this.writable = new WritableStream({
        write: (msg) => {
          this.sent.push(msg);
          if (typeof this.onWrite === 'function') {
            this.onWrite(msg, this);
          }
        },
        close: () => {
          this.closed = true;
        },
      });
      this.opened = Promise.resolve({
        readable: this.inbound.readable,
        writable: this.writable,
        localAddress: options.localAddress || '0.0.0.0',
        localPort: options.localPort || 45000,
        remoteAddress: options.remoteAddress,
        remotePort: options.remotePort,
      });
      instances.push(this);
    }
    async close() {
      this.closed = true;
      this.inbound.end();
    }
  }

  return { UDPSocket: FakeUDPSocket, instances };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('getDirectSocketsDiagnostics accurately detects capabilities', () => {
  assert.equal(getDirectSocketsDiagnostics({}).supported, false);

  // Matches ChromeOS M158 where window.isIsolatedContext is not exposed as a JS property
  const m158 = getDirectSocketsDiagnostics({
    location: { protocol: 'isolated-app:' },
    crossOriginIsolated: true,
    TCPServerSocket: class {},
    TCPSocket: class {},
    UDPSocket: class {},
  });
  assert.equal(m158.supported, true);
  assert.equal(m158.isIsolatedAppOrigin, true);
  assert.equal(m158.crossOriginIsolated, true);
  assert.equal(m158.isIsolatedContext, true);

  // Supported even when only socket constructors are present (isIsolatedContext undefined)
  const socketsOnly = getDirectSocketsDiagnostics({
    TCPServerSocket: class {},
    TCPSocket: class {},
    UDPSocket: class {},
  });
  assert.equal(socketsOnly.supported, true);
  assert.equal(socketsOnly.isIsolatedContext, false);
});

test('TCP forwarding relays bytes bidirectionally and counts stats', async () => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const client = createFakeTcpSocket({ remoteAddress: '192.168.1.9', remotePort: 44444 });
  let upstreamRef = null;

  const env = createMockTcpEnv({
    upstreamFactory: () => {
      upstreamRef = createFakeTcpSocket({
        onWrite(chunk, helpers) {
          const text = dec.decode(chunk);
          helpers.inbound.push(enc.encode(`echo:${text}`));
          helpers.inbound.end();
        },
      });
      return upstreamRef.socket;
    },
  });

  const logs = [];
  const manager = new ForwarderManager({
    sockets: env,
    onLog: (entry) => logs.push(entry),
  });

  const rule = {
    id: 'tcp-1',
    name: 'Test TCP',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38080,
    targetAddress: '127.0.0.1',
    targetPort: 8080,
  };

  const startRes = await manager.startRule(rule);
  assert.equal(startRes.ok, true);
  assert.equal(manager.getRuleStatus(rule.id).state, 'running');

  env.servers[0].acceptStream.push(client.socket);
  client.inbound.push(enc.encode('hello'));
  await wait(40);

  assert.equal(dec.decode(upstreamRef.writtenChunks[0]), 'hello');
  assert.equal(dec.decode(client.writtenChunks[0]), 'echo:hello');

  const st = manager.getRuleStatus(rule.id);
  assert.equal(st.totalConnections, 1);
  assert.equal(st.bytesUp, 5);
  assert.equal(st.bytesDown, 10);

  await manager.stopAll();
  assert.equal(manager.getRuleStatus(rule.id).state, 'stopped');
  assert.equal(env.servers[0].closed, true);
  assert.ok(logs.length >= 2);
});

test('TCP forwarding handles upstream connection failure gracefully', async () => {
  const client = createFakeTcpSocket({ remoteAddress: '192.168.1.11', remotePort: 50000 });
  const env = createMockTcpEnv({
    upstreamFactory: () => {
      const err = new Error('Connection refused');
      err.name = 'NetworkError';
      return createFakeTcpSocket({ openError: err }).socket;
    },
  });

  const logs = [];
  const manager = new ForwarderManager({
    sockets: env,
    onLog: (entry) => logs.push(entry),
  });

  const rule = {
    id: 'tcp-fail',
    name: 'Fail TCP',
    protocol: 'TCP',
    listenAddress: '0.0.0.0',
    listenPort: 38082,
    targetAddress: '127.0.0.1',
    targetPort: 9999,
  };

  await manager.startRule(rule);
  env.servers[0].acceptStream.push(client.socket);
  await wait(30);

  assert.equal(client.isClosed(), true);
  assert.equal(manager.getRuleStatus(rule.id).activeConnections, 0);
  assert.ok(logs.some((l) => l.level === 'error'));

  await manager.stopAll();
});

test('UDP forwarding creates NAT session, relays replies, and sweeps idle sessions', async () => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const env = createMockUdpEnv();

  const manager = new ForwarderManager({
    sockets: env,
    udpIdleTimeoutMs: 60,
  });

  const rule = {
    id: 'udp-1',
    name: 'Test UDP',
    protocol: 'UDP',
    listenAddress: '0.0.0.0',
    listenPort: 10000,
    targetAddress: '127.0.0.1',
    targetPort: 5353,
  };

  const res = await manager.startRule(rule);
  assert.equal(res.ok, true);
  const listener = env.instances[0];

  listener.inbound.push({
    data: enc.encode('ping'),
    remoteAddress: '192.168.1.25',
    remotePort: 55000,
  });
  await wait(25);

  assert.equal(env.instances.length, 2);
  const upstream = env.instances[1];
  assert.equal(dec.decode(upstream.sent[0].data), 'ping');

  upstream.inbound.push({ data: enc.encode('pong!') });
  await wait(25);

  assert.equal(listener.sent.length, 1);
  assert.equal(dec.decode(listener.sent[0].data), 'pong!');
  assert.equal(listener.sent[0].remoteAddress, '192.168.1.25');
  assert.equal(listener.sent[0].remotePort, 55000);

  const st = manager.getRuleStatus(rule.id);
  assert.equal(st.totalConnections, 1);
  assert.equal(st.bytesUp, 4);
  assert.equal(st.bytesDown, 5);

  // Wait for idle sweep to clean up session
  await wait(120);
  assert.equal(upstream.closed, true);
  assert.equal(manager.getRuleStatus(rule.id).activeConnections, 0);

  await manager.stopAll();
  assert.equal(listener.closed, true);
});
