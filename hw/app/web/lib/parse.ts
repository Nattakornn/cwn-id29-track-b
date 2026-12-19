import { ATTEMPT_TIMEOUT_MS, trimmedLength } from "./rules";

// Offsets refer to the original JSON string, before normalizing the category.
export type LogToken = { token: string; logprob: number; start?: number };
export type Answer = {
  category: string;
  intent: string;
  reply: string;
  reply_len: number;
  conf_pct: number;
};

function categoryTokens(text: string, tokens: readonly LogToken[]) {
  const field = /"category"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(text);
  if (!field || !field[1]) return null;
  const end = field.index + field[0].length - 1;
  const start = end - field[1].length;
  const selected: Pick<LogToken, "token" | "logprob">[] = [];
  let cursor = 0;
  let covered = start;
  for (const token of tokens) {
    if (!token.token) continue;
    const offset = token.start ?? text.indexOf(token.token, cursor);
    if (offset < cursor || !text.startsWith(token.token, offset)) return null;
    cursor = offset + token.token.length;
    if (cursor <= start) continue;
    if (offset >= end) break;
    if (offset > covered || !Number.isFinite(token.logprob) || token.logprob > 0) return null;
    selected.push({ token: token.token, logprob: token.logprob });
    covered = cursor;
    if (covered >= end) return selected;
  }
  // Incomplete coverage must not be interpreted as a probability of one.
  return null;
}

export function parseAnswer(text: string, tokens: readonly LogToken[]) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value?.category !== "string" || typeof value.intent !== "string" ||
      typeof value.reply !== "string") return null;
  const logprobs = categoryTokens(text, tokens);
  if (!logprobs) return null;
  const sum = logprobs.reduce((acc, token) => acc + token.logprob, 0);
  const answer: Answer = {
    category: value.category.trim().toUpperCase(),
    intent: value.intent.trim().toLowerCase(),
    reply: value.reply,
    reply_len: trimmedLength(value.reply),
    conf_pct: Math.floor(Math.exp(sum) * 100),
  };
  return { answer, logprobs };
}

export type CompletionChunk = {
  error?: unknown;
  choices?: {
    delta?: { content?: string | null };
    logprobs?: { content?: LogToken[] | null } | null;
  }[];
  usage?: { completion_tokens: number } | null;
};

// Feed decoded SSE data in order. Only [DONE] can complete an attempt.
export class AnswerStream {
  private text = "";
  private tokens: LogToken[] = [];
  private completionTokens = 0;
  private done = false;
  private timedOut = false;
  private startedAt: number;
  ttft_ms: number | null = null;
  reply_draft = "";

  constructor(startedAt = Date.now()) {
    this.startedAt = startedAt;
  }

  push(chunk: CompletionChunk | "[DONE]", now = Date.now()) {
    if (this.done || this.timedOut) return;
    if (now - this.startedAt > ATTEMPT_TIMEOUT_MS) {
      this.timedOut = true;
      return;
    }
    if (chunk === "[DONE]") {
      this.done = true;
      return;
    }
    if (chunk.usage) this.completionTokens = chunk.usage.completion_tokens;
    const choice = chunk.choices?.[0];
    const content = choice?.delta?.content;
    if (!content) return;
    this.ttft_ms ??= Math.max(1, Math.round(now - this.startedAt));
    let cursor = 0;
    for (const token of choice.logprobs?.content ?? []) {
      const offset = content.indexOf(token.token, cursor);
      if (offset < 0) continue;
      this.tokens.push({ token: token.token, logprob: token.logprob, start: this.text.length + offset });
      cursor = offset + token.token.length;
    }
    this.text += content;
    // Decode complete JSON escapes only, leaving a split escape for the next chunk.
    const draft = /"reply"\s*:\s*"((?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*)/.exec(this.text);
    if (draft) this.reply_draft = JSON.parse('"' + draft[1] + '"');
  }

  result() {
    if (!this.done || !Number.isInteger(this.completionTokens) || this.completionTokens < 2) return null;
    const parsed = parseAnswer(this.text, this.tokens);
    if (!parsed) return null;
    return {
      answer: parsed.answer,
      raw: { text: this.text, logprobs: parsed.logprobs, completion_tokens: this.completionTokens },
      ttft_ms: this.ttft_ms,
    };
  }
}

export type Draft = { reply_draft: string; ttft_ms: number };

// The caller sets the fetch deadline from the same startedAt, including time
// waiting for headers. A single network read can contain partial or many events.
export async function readCompletion(
  response: Response,
  startedAt: number,
  onDraft?: (draft: Draft) => void | Promise<void>,
) {
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    return null;
  }
  const stream = new AnswerStream(startedAt);
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let partial = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      const receivedAt = Date.now();
      const lines = (partial + decoder.decode(value, { stream: !done })).split("\n");
      partial = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          stream.push("[DONE]", receivedAt);
          return stream.result();
        }
        const previous = stream.reply_draft;
        const first = stream.ttft_ms === null;
        let chunk: CompletionChunk;
        try {
          chunk = JSON.parse(data);
        } catch {
          return null;
        }
        if (!chunk || chunk.error) return null;
        stream.push(chunk, receivedAt);
        if (stream.ttft_ms !== null && (first || previous !== stream.reply_draft)) {
          await onDraft?.({ reply_draft: stream.reply_draft, ttft_ms: stream.ttft_ms });
        }
      }
      if (done) return null;
    }
  } finally {
    await reader.cancel();
  }
}
