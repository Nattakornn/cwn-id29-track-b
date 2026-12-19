'use strict';

const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');

const port = Number(process.env.PORT ?? 8001);
const delayMs = Number(process.env.MOCK_DELAY_MS ?? 200);
const apiKey = process.env.AI_API_KEY;
if (!apiKey) throw new Error('AI_API_KEY is required');
if (!Number.isSafeInteger(delayMs) || delayMs < 0 || delayMs > 2147483647) {
  throw new Error('Invalid MOCK_DELAY_MS');
}

const firstIntent = {
  ACCOUNT: 'create_account',
  ORDER: 'cancel_order',
  REFUND: 'check_refund_policy',
  CONTACT: 'contact_customer_service',
  INVOICE: 'check_invoice',
  PAYMENT: 'check_payment_methods',
  FEEDBACK: 'complaint',
  DELIVERY: 'delivery_options',
  SHIPPING: 'change_shipping_address',
  SUBSCRIPTION: 'newsletter_subscription',
  CANCEL: 'check_cancellation_fee',
};

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function fail(res, status, message) {
  const type = status >= 500 ? 'server_error' : 'invalid_request_error';
  json(res, status, { error: { message, type, param: null, code: null } });
}

async function streamReply(res, body, category, confidence, length) {
  const controller = new AbortController();
  const { signal } = controller;
  res.once('close', () => controller.abort());
  const meta = {
    id: 'chatcmpl-' + randomUUID(),
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: body.model ?? 'trained',
  };
  function event(choices, usage) {
    res.write('data: ' + JSON.stringify({ ...meta, choices, usage }) + '\n\n');
  }

  // Keep token boundaries aligned with the text offsets used by the dispatcher.
  function content(tokens) {
    const delta = { content: tokens.map(([token]) => token).join('') };
    const logprobs = body.logprobs === true ? {
      content: tokens.map(([token, logprob = 0]) => {
        const detail = { token, logprob, bytes: [...Buffer.from(token)] };
        return { ...detail, top_logprobs: body.top_logprobs > 0 ? [detail] : [] };
      }),
    } : null;
    event([{ index: 0, delta, logprobs, finish_reason: null }]);
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  await sleep(delayMs, undefined, { signal });
  event([{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }]);
  const intent = firstIntent[category] ?? 'unknown';
  const logprob = confidence === 100 ? 0 : Math.log((confidence + 0.5) / 100);
  content([['{"category": "'], [category, logprob], [`", "intent": "${intent}", "reply": "`]]);
  for (let remaining = length; remaining > 0; remaining -= 10) {
    await sleep(100, undefined, { signal });
    content([['x'.repeat(Math.min(10, remaining))]]);
  }
  content([['"}']]);
  event([{ index: 0, delta: {}, finish_reason: 'stop' }]);

  // Mock accounting counts the opening and closing JSON fragments once each.
  const completion_tokens = Math.ceil(length / 10) + 2;
  const prompt_tokens = body.messages.reduce((n, m) => n + m.content.trim().split(/\s+/).length, 0);
  event([], { prompt_tokens, completion_tokens, total_tokens: prompt_tokens + completion_tokens });
  res.end('data: [DONE]\n\n');
}

async function handle(req, res) {
  if (req.headers.authorization !== 'Bearer ' + apiKey) {
    return fail(res, 401, 'Invalid API key');
  }
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && path === '/health') {
    return json(res, 200, { status: 'ok' });
  }
  if (req.method === 'GET' && path === '/v1/models') {
    const data = ['baseline', 'trained'].map(id => ({
      id, object: 'model', created: 0, owned_by: 'mock-ai',
    }));
    return json(res, 200, { object: 'list', data });
  }
  if (req.method !== 'POST' || path !== '/v1/chat/completions') {
    return fail(res, 404, 'Unknown endpoint');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 32 * 1024 * 1024) return fail(res, 413, 'Request too large');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return fail(res, 400, 'Invalid JSON');
  }
  if (!Array.isArray(body?.messages) || body.messages.some(m => typeof m?.content !== 'string')) {
    return fail(res, 400, 'Expected messages with text content');
  }
  const message = body.messages.findLast(m => m.role === 'user')?.content.trim();
  if (message === undefined || body.stream === false) {
    return fail(res, 400, 'Expected a user message and streaming mode');
  }
  const attempt = Number(req.headers['x-attempt'] ?? 1);
  if (/poison/i.test(message) || (/fail2/i.test(message) && attempt <= 2)) {
    return fail(res, 500, 'Simulated upstream failure');
  }

  const prefix = /^\[\[([A-Z_]+):(\d+):(\d+)\]\](?: |$)/.exec(message);
  const category = prefix?.[1] ?? 'ORDER';
  const confidence = Number(prefix?.[2] ?? 90);
  const length = Number(prefix?.[3] ?? 120);
  if (confidence > 100 || !Number.isSafeInteger(length)) {
    return fail(res, 400, 'Invalid mock confidence or reply length');
  }
  return streamReply(res, body, category, confidence, length);
}

http.createServer((req, res) => {
  handle(req, res).catch(() => {
    if (res.destroyed) return;
    if (res.headersSent) res.destroy();
    else fail(res, 500, 'Internal server error');
  });
}).listen(port, '0.0.0.0');
