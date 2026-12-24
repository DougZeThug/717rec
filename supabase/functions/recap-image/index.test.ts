import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { handleRequest } from './index.ts';

Deno.env.set('SUPABASE_URL', 'https://project.test');
Deno.env.set('SUPABASE_ANON_KEY', 'anon-key');

const BASE = 'https://project.test/functions/v1/recap-image';
const FILE = 'fall-2026/week-6-0b7f4c1e-1111-4222-8333-444455556666.png';

/** Runs the handler with storage faked, and reports what it asked storage for. */
async function ask(url: string, storage: () => Response, method = 'GET') {
  const real = globalThis.fetch;
  const calls: Array<{ url: string; auth: string | null }> = [];
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), auth: new Headers(init?.headers).get('authorization') });
    return Promise.resolve(storage());
  };
  try {
    return { response: await handleRequest(new Request(url, { method })), calls };
  } finally {
    globalThis.fetch = real;
  }
}

Deno.test('sends the graphic of a published recap, read as a visitor', async () => {
  const { response, calls } = await ask(`${BASE}/${FILE}`, () => new Response('png-bytes'));

  assertEquals(response.status, 200);
  assertEquals(response.headers.get('content-type'), 'image/png');
  assertEquals(await response.text(), 'png-bytes');
  assertEquals(calls, [
    {
      url: `https://project.test/storage/v1/object/authenticated/recap-graphics/${FILE}`,
      auth: 'Bearer anon-key',
    },
  ]);
});

Deno.test('answers a HEAD request with the headers only', async () => {
  const { response } = await ask(`${BASE}/${FILE}`, () => new Response('png-bytes'), 'HEAD');

  assertEquals(response.status, 200);
  assertEquals(response.headers.get('content-type'), 'image/png');
  assertEquals(await response.text(), '');
});

Deno.test('says "not found" for a graphic the storage rule refuses', async () => {
  const { response } = await ask(`${BASE}/${FILE}`, () => new Response('{}', { status: 400 }));

  assertEquals(response.status, 404);
  assertEquals(await response.text(), 'Not found');
});

Deno.test('never asks storage for a name the app does not write', async () => {
  for (const name of [
    '',
    'other.png',
    'fall-2026/week-6.png',
    `${FILE}.svg`,
    `x/${FILE}`,
    `..%2Fteams%2F${FILE}`,
  ]) {
    const { response, calls } = await ask(`${BASE}/${name}`, () => new Response('secret'));
    assertEquals([name, response.status, calls.length], [name, 404, 0]);
    await response.body?.cancel();
  }
});

Deno.test('refuses a write', async () => {
  const { response, calls } = await ask(`${BASE}/${FILE}`, () => new Response('x'), 'POST');

  assertEquals([response.status, calls.length], [405, 0]);
  await response.body?.cancel();
});
