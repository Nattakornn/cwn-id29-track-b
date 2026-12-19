import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  port: { type: 'string' }, 'agent-port': { type: 'string' }, help: { type: 'boolean' }
} });
if (values.help) {
  console.log('node server.mjs [--port 9200] [--agent-port 9100] (DASHBOARD_PORT, AGENT_PORT)');
  process.exit(0);
}
const port = Number(values.port ?? process.env.DASHBOARD_PORT ?? 9200);
const agent = Number(values['agent-port'] ?? process.env.AGENT_PORT ?? 9100);
const html = await readFile(new URL('index.html', import.meta.url));
let latest;
createServer(async (req, res) => {
  const send = (status, type, data) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' });
    res.end(data);
  };
  const fail = code => send(code, 'text/plain', String(code));
  if (!['127.0.0.1', 'localhost'].some(host => req.headers.host === host + ':' + port)) return fail(403);
  try {
    if (req.url === '/vast.png' && req.method === 'PUT') {
      if (req.headers['content-type'] !== 'image/png') return fail(415);
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        if ((size += chunk.length) > 5000000) return fail(413);
        chunks.push(chunk);
      }
      const png = Buffer.concat(chunks);
      if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return fail(400);
      latest = png;
      return send(204, 'text/plain');
    }
    if (req.method !== 'GET') return fail(405);
    if (req.url === '/' || req.url === '/index.html') return send(200, 'text/html; charset=utf-8', html);
    if (req.url === '/vast.png') return send(latest ? 200 : 204, 'image/png', latest);
    if (req.url === '/agent') {
      const response = await fetch(`http://127.0.0.1:${agent}/`, {
        signal: AbortSignal.timeout(4500), redirect: 'error'
      });
      if (!response.ok) return fail(502);
      return send(200, 'application/json', JSON.stringify(await response.json()));
    }
    fail(404);
  } catch { fail(502); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
