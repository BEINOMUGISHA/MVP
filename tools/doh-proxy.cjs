#!/usr/bin/env node
/**
 * doh-proxy.cjs — local HTTP/HTTPS CONNECT proxy with resilient resolution.
 *
 * WHY THIS EXISTS
 * ---------------
 * Some networks hand out a mixed set of CDN addresses: a few are fast, some
 * are slow, and some time out entirely. A client that picks one at random
 * then retries the whole request spends most of its time on dead endpoints.
 * This proxy resolves the hostname over DNS-over-HTTPS, keeps every address,
 * and fails over between them — remembering whichever one worked.
 *
 * It is also a workaround for networks whose only DNS resolver black-holes
 * queries, which adds a multi-second penalty to every registry request.
 *
 * USAGE
 *   node tools/doh-proxy.cjs [--port 8888] [--quiet]
 *
 *   # then, for the same shell:
 *   export HTTPS_PROXY=http://127.0.0.1:8888 HTTP_PROXY=http://127.0.0.1:8888
 *   pnpm install
 *
 * Development convenience only. Nothing in the application depends on it.
 */

'use strict';

const http = require('node:http');
const net = require('node:net');
const https = require('node:https');
const dnsPromises = require('node:dns').promises;

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const args = { port: 8888, quiet: false };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' || arg === '-p') {
      args.port = Number(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith('--port=')) {
      args.port = Number(arg.slice('--port='.length));
    } else if (arg === '--quiet' || arg === '-q') {
      args.quiet = true;
    } else if (arg === '--help' || arg === '-h') {
      process.stdout.write('Usage: node tools/doh-proxy.cjs [--port <n>] [--quiet]\n');
      process.exit(0);
    }
  }
  return args;
}

const args = parseArgs(process.argv);

function log(...parts) {
  if (!args.quiet) {
    process.stdout.write(`[doh-proxy] ${parts.join(' ')}\n`);
  }
}

// ---------------------------------------------------------------------------
// DoH resolution
// ---------------------------------------------------------------------------

const DOH_ENDPOINTS = [
  { ip: '8.8.8.8', hostname: 'dns.google', path: '/dns-query' },
  { ip: '1.1.1.1', hostname: 'cloudflare-dns.com', path: '/dns-query' },
];

const RECORD_TYPE = { A: 1, AAAA: 28 };

/** Build a DNS query packet for a single question (A record by default). */
function buildQuery(hostname, type = RECORD_TYPE.A) {
  const labels = hostname.replace(/\.$/, '').split('.');
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0x1234, 0); // transaction id
  header.writeUInt16BE(0x0100, 2); // recursion desired
  header.writeUInt16BE(1, 4); // qdcount
  header.writeUInt16BE(0, 6); // ancount
  header.writeUInt16BE(0, 8); // nscount
  header.writeUInt16BE(0, 10); // arcount

  const nameParts = [];
  for (const label of labels) {
    const buf = Buffer.from(label, 'ascii');
    nameParts.push(Buffer.from([buf.length]), buf);
  }
  nameParts.push(Buffer.from([0x00]));

  const question = Buffer.alloc(4);
  question.writeUInt16BE(type, 0);
  question.writeUInt16BE(1, 2); // class IN

  return Buffer.concat([header, ...nameParts, question]);
}

/** Walk a (possibly compressed) DNS name and return the offset just after it. */
function skipName(buf, offset) {
  let cursor = offset;
  while (cursor < buf.length) {
    const len = buf[cursor];
    if (len === 0) return cursor + 1;
    if ((len & 0xc0) === 0xc0) return cursor + 2; // compression pointer
    cursor += 1 + len;
  }
  return cursor;
}

/** Extract A records from a raw DNS response payload. */
function parseAnswers(buf) {
  const out = { A: [], AAAA: [] };
  if (buf.length < 12) return out;

  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  let offset = 12;

  for (let i = 0; i < qdCount; i += 1) {
    offset = skipName(buf, offset);
    offset += 4; // qtype + qclass
  }

  for (let i = 0; i < anCount; i += 1) {
    if (offset + 10 > buf.length) break;
    offset = skipName(buf, offset);
    const type = buf.readUInt16BE(offset);
    offset += 2; // type
    offset += 2; // class
    offset += 4; // ttl
    const rdLength = buf.readUInt16BE(offset);
    offset += 2;
    const rdata = buf.subarray(offset, offset + rdLength);
    offset += rdLength;

    if (type === RECORD_TYPE.A && rdLength === 4) {
      out.A.push(Array.from(rdata).join('.'));
    } else if (type === RECORD_TYPE.AAAA && rdLength === 16) {
      const groups = [];
      for (let g = 0; g < 8; g += 1) {
        groups.push(rdata.readUInt16BE(g * 2).toString(16));
      }
      out.AAAA.push(groups.join(':'));
    }
  }

  return out;
}

/** Resolve `hostname` to IPv4 addresses using DoH. */
async function resolveViaDoH(hostname) {
  const body = Buffer.from(buildQuery(hostname, RECORD_TYPE.A));

  let lastError;
  for (const endpoint of DOH_ENDPOINTS) {
    try {
      const response = await new Promise((resolve, reject) => {
        const req = https.request(
          {
            host: endpoint.ip,
            servername: endpoint.hostname,
            path: endpoint.path,
            method: 'POST',
            timeout: 8000,
            headers: {
              host: endpoint.hostname,
              'content-type': 'application/dns-message',
              accept: 'application/dns-message',
              'content-length': body.length,
            },
          },
          (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('end', () => resolve({ status: res.statusCode, data: Buffer.concat(chunks) }));
          },
        );
        req.on('timeout', () => req.destroy(new Error('DoH timeout')));
        req.on('error', reject);
        req.end(body);
      });

      if (response.status !== 200) {
        throw new Error(`DoH HTTP ${response.status}`);
      }

      const { A } = parseAnswers(response.data);
      if (A.length > 0) return A;
      lastError = new Error('no A record in DoH response');
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('DoH resolution failed');
}

// ---------------------------------------------------------------------------
// Resolution cache + connection failover
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 10 * 60 * 1000;
const CONNECT_TIMEOUT_MS = 5000;

/** hostname -> { addresses: string[], expiresAt: number, preferred: string | null } */
const hostState = new Map();

async function getHostState(hostname) {
  const cached = hostState.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  let addresses = [];
  try {
    addresses = await resolveViaDoH(hostname);
  } catch (dohError) {
    log(`DoH failed for ${hostname} (${dohError.message}); falling back to the OS resolver`);
    try {
      const result = await dnsPromises.lookup(hostname, { all: true, family: 4 });
      addresses = result.map((entry) => entry.address);
    } catch (osError) {
      throw new Error(
        `resolution failed for ${hostname}: ${dohError.message} / ${osError.message}`,
      );
    }
  }

  const state = { addresses, expiresAt: Date.now() + CACHE_TTL_MS, preferred: null };
  hostState.set(hostname, state);
  return state;
}

/** Open a TCP connection, rejecting when it does not complete in time. */
function connectWithTimeout(ip, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ port, host: ip });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`connect timeout ${ip}:${port}`));
    }, timeoutMs);

    socket.once('connect', () => {
      clearTimeout(timer);
      socket.removeAllListeners('error');
      resolve(socket);
    });

    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

/**
 * Connect to `host:port`.
 *
 * The preferred address is tried first because it is usually the quickest.
 * When it fails, every remaining address is probed in parallel and the first
 * one to connect wins — probing sequentially would pay the connect timeout
 * once per dead address.
 */
async function connectWithFailover(hostname, port) {
  const state = await getHostState(hostname);

  const others = state.addresses.filter((address) => address !== state.preferred);

  if (state.preferred) {
    try {
      const socket = await connectWithTimeout(state.preferred, port, CONNECT_TIMEOUT_MS);
      return socket;
    } catch {
      // Fall through and re-probe every address.
    }
  }

  if (others.length === 0) {
    throw new Error(`no usable address for ${hostname}:${port}`);
  }

  const attempts = others.map((ip) =>
    connectWithTimeout(ip, port, CONNECT_TIMEOUT_MS).then(
      () => ip,
      () => null,
    ),
  );

  const winner = await Promise.race(attempts);
  if (!winner) {
    throw new Error(`no usable address for ${hostname}:${port}`);
  }

  state.preferred = winner;
  return connectWithTimeout(winner, port, CONNECT_TIMEOUT_MS);
}

// ---------------------------------------------------------------------------
// CONNECT proxy
// ---------------------------------------------------------------------------

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;

async function handleConnect(req, clientSocket, head) {
  const [rawHost, rawPort] = String(req.url || '').split(':');
  const port = Number(rawPort || 443);
  const host = rawHost.replace(/^\[|\]$/g, '');

  let serverSocket;
  try {
    serverSocket = IPV4_RE.test(host)
      ? await connectWithTimeout(host, port, CONNECT_TIMEOUT_MS)
      : await connectWithFailover(host, port);
  } catch (error) {
    log(`connect failed for ${host}:${port} — ${error.message}`);
    clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
    return;
  }

  clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  if (head && head.length > 0) serverSocket.write(head);

  serverSocket.pipe(clientSocket);
  clientSocket.pipe(serverSocket);

  const fail = () => {
    serverSocket.destroy();
    clientSocket.destroy();
  };
  serverSocket.once('error', fail);
  clientSocket.once('error', fail);
}

const server = http.createServer((req, res) => {
  res.writeHead(400, { 'content-type': 'text/plain' });
  res.end('This proxy only supports the CONNECT method.\n');
});

server.on('connect', (req, socket, head) => {
  handleConnect(req, socket, head).catch(() => socket.destroy());
});

server.on('error', (error) => {
  log(`server error: ${error.message}`);
  process.exit(1);
});

server.listen(args.port, '127.0.0.1', () => {
  log(`listening on http://127.0.0.1:${args.port}`);
  log(
    `use it via: HTTPS_PROXY=http://127.0.0.1:${args.port} HTTP_PROXY=http://127.0.0.1:${args.port}`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
