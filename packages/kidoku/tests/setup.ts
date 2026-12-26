import { reset } from 'cloudflare:test';
import { afterEach, vi } from 'vitest';

afterEach(async () => {
  await reset();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
