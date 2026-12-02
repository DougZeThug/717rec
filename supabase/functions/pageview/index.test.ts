import 'https://deno.land/std@0.224.0/dotenv/load.ts';

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { computeAnonDayId } from './index.ts';

Deno.test('computeAnonDayId is deterministic for same inputs', async () => {
  const first = await computeAnonDayId('1.2.3.4', 'ua', 'salt', '2026-07-17');
  const second = await computeAnonDayId('1.2.3.4', 'ua', 'salt', '2026-07-17');
  assertEquals(first, second);
  assertEquals(first.length, 16);
});

Deno.test('computeAnonDayId rotates when day changes', async () => {
  const first = await computeAnonDayId('1.2.3.4', 'ua', 'salt', '2026-07-17');
  const second = await computeAnonDayId('1.2.3.4', 'ua', 'salt', '2026-07-18');
  if (first === second) throw new Error('anon_day_id must differ across days');
});

Deno.test('computeAnonDayId differs across IPs', async () => {
  const first = await computeAnonDayId('1.2.3.4', 'ua', 'salt', '2026-07-17');
  const second = await computeAnonDayId('5.6.7.8', 'ua', 'salt', '2026-07-17');
  if (first === second) throw new Error('anon_day_id must differ across IPs');
});
