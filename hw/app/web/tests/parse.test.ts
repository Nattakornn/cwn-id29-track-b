import { expect, test } from "vitest";
import { AnswerStream, parseAnswer, readCompletion, type CompletionChunk } from "../lib/parse";

test("Category tokens overlap both quotes, confidence is floored", () => {
  const tokens = [
    { token: '{"category":', logprob: -4 }, { token: ' " re', logprob: -0.031 },
    { token: 'fund ",', logprob: -0.002 }, { token: '"intent":"GET_REFUND","reply":" 🐱ก "}', logprob: -5 },
  ];
  const parsed = parseAnswer(tokens.map(t => t.token).join(""), tokens);
  expect(parsed?.answer).toEqual({
    category: "REFUND", intent: "get_refund", reply: " 🐱ก ", reply_len: 2, conf_pct: 96,
  });
  expect(parsed?.logprobs.map(t => t.token)).toEqual([' " re', 'fund ",']);
});
for (const [logprob, expected] of [[-1000, 0], [0, 100]]) {
  test(`Confidence endpoint ${expected} ignores model-supplied confidence`, () => {
    const text = '{"category":"ORDER","intent":"buy","reply":"hi","conf_pct":42}';
    expect(parseAnswer(text, [{ token: "ORDER", logprob }])?.answer.conf_pct).toEqual(expected);
  });
}
test("Missing fields, malformed JSON or incomplete logprobs fail the attempt", () => {
  const text = '{"category":"ORDER","intent":"buy","reply":"hi"}';
  expect(parseAnswer("{", [])).toEqual(null);
  expect(parseAnswer('{"intent":"buy","reply":"hi"}', [])).toEqual(null);
  expect(parseAnswer(text, [])).toEqual(null);
  expect(parseAnswer(text, [{ token: "ORD", logprob: 0 }])).toEqual(null);
  expect(parseAnswer(text, [{ token: "ORDER", logprob: NaN }])).toEqual(null);
});
const opening: CompletionChunk = {
  choices: [{ delta: { content: '{"category":"ORDER","intent":"buy","reply":"' },
    logprobs: { content: [{ token: "ORDER", logprob: 0 }] } }],
};
const delta = (content: string): CompletionChunk => ({ choices: [{ delta: { content } }] });
test("TC-SSE-1 TTFT, draft growth, split escapes and final reply", () => {
  const stream = new AnswerStream(100);
  stream.push(delta(""), 101);
  expect(stream.ttft_ms).toEqual(null);
  stream.push(opening, 120);
  for (let i = 1; i <= 12; i++) {
    stream.push(delta("x".repeat(10)), 120 + i * 100);
    expect(stream.reply_draft).toEqual("x".repeat(i * 10));
  }
  stream.push(delta("\\u0"), 1400);
  stream.push(delta('E01"}'), 1401);
  stream.push({ usage: { completion_tokens: 14 } }, 1402);
  expect(stream.result()).toEqual(null);
  stream.push("[DONE]", 1403);
  const result = stream.result();
  expect(result?.answer.reply).toEqual("x".repeat(120) + "ก");
  expect(result?.ttft_ms).toEqual(20);
  expect(result?.answer.conf_pct).toEqual(100);
});
for (const [ms, tokens, valid] of [[60000, 2, true], [60001, 2, false], [1, 1, false]] as const) {
  test(`G5 done after ${ms} ms with ${tokens} tokens`, () => {
    const stream = new AnswerStream(0);
    stream.push(opening, 1);
    stream.push(delta('"}'), 1);
    stream.push({ usage: { completion_tokens: tokens } }, 1);
    stream.push("[DONE]", ms);
    expect(stream.result() !== null).toEqual(valid);
  });
}

test("SSE handles a split UTF-8 character and several events in a single read", async () => {
  const chunks = [
    delta(""),
    opening,
    delta("ก"),
    delta('🐱"}'),
    { choices: [], usage: { completion_tokens: 5 } },
  ];
  const sse = chunks.map(chunk => "data: " + JSON.stringify(chunk) + "\r\n\r\n").join("");
  const bytes = new TextEncoder().encode(": heartbeat\r\n" + sse + "data: [DONE]\r\n\r\n");
  const split = bytes.indexOf(0xe0) + 1;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, split));
      controller.enqueue(bytes.slice(split));
      controller.close();
    },
  });
  const drafts: string[] = [];
  const result = await readCompletion(new Response(body), Date.now(), draft => {
    drafts.push(draft.reply_draft);
  });
  expect(drafts).toEqual(["", "ก", "ก🐱"]);
  expect(result?.answer.reply_len).toBe(2);
  expect(result?.raw.logprobs).toEqual([{ token: "ORDER", logprob: 0 }]);
});

test("split category uses only overlapping tokens, even with a repeated value", () => {
  const stream = new AnswerStream();
  for (const [token, logprob] of [
    ['{"category":"', -4], ["REF", -0.031], ["UND", -0.002],
    ['","intent":"GET_REFUND","reply":"REFUND"}', -4],
  ] as const) {
    stream.push({ choices: [{ delta: { content: token }, logprobs: { content: [{ token, logprob }] } }] });
  }
  stream.push({ usage: { completion_tokens: 4 } });
  stream.push("[DONE]");
  expect(stream.result()?.answer.conf_pct).toBe(96);
  expect(stream.result()?.raw.logprobs).toEqual([
    { token: "REF", logprob: -0.031 }, { token: "UND", logprob: -0.002 },
  ]);
});

test.each([400, 401, 500, 503])("G5 HTTP %i is unsuccessful", async status => {
  expect(await readCompletion(new Response("", { status }), Date.now())).toBeNull();
});

test.each(['data: {"choices":[]}\n\n', "data: {bad}\n\n", "data: [DONE]\n\n"])(
  "G5 rejects an incomplete or malformed event stream %j", async data => {
    expect(await readCompletion(new Response(data), Date.now())).toBeNull();
  },
);
