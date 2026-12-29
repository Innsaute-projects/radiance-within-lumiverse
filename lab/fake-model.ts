// A scripted OpenAI-compatible model for the lab.
//   POST /script    {replies: (string | Reply)[], replace?: boolean}  queue replies; DELETE /script clears
//   The model "echo" takes no script: it repeats the user (lab/try/echo.ts).
//   GET  /requests  every completion request so far; DELETE /requests clears
import { FAKE_PORT, HOST } from './config';
import { echo } from './try/echo';

export interface Reply {
  text?: string;
  /** Sent as reasoning_content before the text. */
  reasoning?: string;
  /** Pause before each chunk, in ms. */
  delayMs?: number;
  /** Characters per streamed chunk. */
  chunkSize?: number;
  /** Cut the reply after `at` characters: 'length' ends it as a token limit would, 'drop' breaks the connection. */
  cut?: { at: number; mode?: 'length' | 'drop' };
  /** Answer with this HTTP error instead. */
  status?: number;
}

export interface RecordedRequest {
  n: number;
  at: string;
  stream: boolean;
  /** The whole JSON body as Lumiverse sent it. */
  body: { model: string; messages: { role: string; content: unknown }[]; stream?: boolean; [key: string]: unknown };
  /** True once the caller hung up before the reply was finished. */
  aborted: boolean;
}

export const DEFAULT_REPLY = `Mira sets the lantern on the desk. "You found it," she says, and her shoulders loosen a little.

<!--
<World_Update>
Time: Day 1 · Evening
Loc: The upper gallery
Wx: Rain easing
Mira.Mood: wary
Offscreen: Old Tomas = at the north gate
</World_Update>
<Bonds_Update>
Mira.Affection: +1 (you kept your word)
</Bonds_Update>
-->`;

export function startFakeModel(port = FAKE_PORT) {
  let queue: Reply[] = [];
  let requests: RecordedRequest[] = [];
  let count = 0;

  const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };

  return Bun.serve({
    hostname: HOST,
    port,
    idleTimeout: 120,
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === '/health') return Response.json({ ok: true, queued: queue.length, requests: requests.length });
      if (path === '/v1/models') return Response.json({ object: 'list', data: ['fake-story', 'echo'].map(id => ({ id, object: 'model' })) });
      if (path === '/script') {
        if (req.method === 'DELETE') queue = [];
        if (req.method === 'POST') {
          const body = await req.json() as { replies: (string | Reply)[]; replace?: boolean };
          if (body.replace) queue = [];
          queue.push(...body.replies.map(r => typeof r === 'string' ? { text: r } : r));
        }
        return Response.json({ queued: queue.length });
      }
      if (path === '/requests') {
        if (req.method === 'DELETE') requests = [];
        return Response.json(requests);
      }
      if (path !== '/v1/chat/completions' || req.method !== 'POST') return new Response('Not found', { status: 404 });

      const body = await req.json() as RecordedRequest['body'];
      const record: RecordedRequest = { n: ++count, at: new Date().toISOString(), stream: body.stream === true, body, aborted: false };
      requests.push(record);
      const reply: Reply = body.model === 'echo' ? { text: echo(body.messages) } : queue.shift() ?? {};
      if (reply.status) return Response.json({ error: { message: 'Scripted error' } }, { status: reply.status });

      const full = reply.text ?? DEFAULT_REPLY;
      const text = reply.cut ? full.slice(0, reply.cut.at) : full;
      const finish = reply.cut ? 'length' : 'stop';
      const drop = reply.cut?.mode === 'drop';
      const base = { id: `fake-${record.n}`, created: Math.floor(Date.now() / 1000), model: body.model };

      if (!body.stream) {
        if (reply.delayMs) await Bun.sleep(reply.delayMs);
        if (drop) return new Response('{"choices":[', { headers: { 'content-type': 'application/json' } });
        return Response.json({ ...base, object: 'chat.completion', usage, choices: [{ index: 0, finish_reason: finish, message: { role: 'assistant', content: text, ...(reply.reasoning ? { reasoning_content: reply.reasoning } : {}) } }] });
      }

      const encoder = new TextEncoder();
      const size = reply.chunkSize ?? 16;
      const pieces: Record<string, string>[] = [];
      if (reply.reasoning) pieces.push({ reasoning_content: reply.reasoning });
      for (let i = 0; i < text.length; i += size) pieces.push({ content: text.slice(i, i + size) });
      let gone = false;
      const stream = new ReadableStream({
        type: 'direct',
        async pull(controller: ReadableStreamDirectController) {
          const send = async (data: unknown) => {
            controller.write(encoder.encode(`data: ${typeof data === 'string' ? data : JSON.stringify(data)}\n\n`));
            await controller.flush();
          };
          const chunk = (delta: object, finish_reason: string | null) => ({ ...base, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }] });
          for (const delta of pieces) {
            if (reply.delayMs) await Bun.sleep(reply.delayMs);
            if (gone || req.signal.aborted) return void controller.close();
            await send(chunk(delta, null));
          }
          if (drop) {
            await Bun.sleep(20);
            // A clean end without finish_reason or [DONE]: what a lost upstream looks like to the reader.
            return void controller.close();
          }
          await send(chunk({}, finish));
          await send({ ...base, object: 'chat.completion.chunk', choices: [], usage });
          await send('[DONE]');
          controller.close();
        },
        cancel() { gone = true; record.aborted = true; },
      } as never);
      req.signal.addEventListener('abort', () => { gone = true; record.aborted = true; });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } });
    },
  });
}

if (import.meta.main) {
  startFakeModel();
  console.log(`Fake model on http://${HOST}:${FAKE_PORT}`);
}
