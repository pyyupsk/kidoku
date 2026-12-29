import { preview } from 'astro';
import { type Browser, type BrowserContextOptions, chromium } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';

let server: Awaited<ReturnType<typeof preview>>;
let browser: Browser;

beforeAll(async () => {
  [server, browser] = await Promise.all([
    preview({ root: '.', server: { port: 4399 }, logLevel: 'error' }),
    chromium.launch(),
  ]);
});

afterAll(async () => {
  await browser.close();
  await server.stop();
});

async function open(options: BrowserContextOptions = {}) {
  const page = await browser.newPage(options);
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://localhost:${server.port}/`);

  return { page, errors, stage: page.getByRole('region', { name: 'Demo' }) };
}

it('answers after LINE comes back', async () => {
  const { page, errors, stage } = await open();
  const answer = stage.getByText('One tea, got it.').first();

  await expect.poll(() => stage.getAttribute('data-done')).toBeNull();
  expect(await answer.evaluate((node) => node.checkVisibility({ opacityProperty: true }))).toBe(
    false,
  );
  await expect.poll(() => stage.getAttribute('data-done'), { timeout: 8000 }).toBe('');
  expect(errors).toEqual([]);
  await page.close();
});

it('plays the problem that a person selects, and plays it again', async () => {
  const { page, stage } = await open();

  await stage.getByText('The AI is slow').click();
  await expect.poll(() => stage.getByText('The reply token expired').isVisible()).toBe(true);
  expect(await stage.getByText('LINE failed with 500').first().isVisible()).toBe(false);
  await expect.poll(() => stage.getAttribute('data-done'), { timeout: 8000 }).toBe('');

  await stage.getByRole('button', { name: 'Play again' }).click();
  await expect.poll(() => stage.getAttribute('data-done')).toBeNull();
  await page.close();
});

it('shows the end at once to a person who wants less motion', async () => {
  const { page, stage } = await open({ reducedMotion: 'reduce' });

  await expect.poll(() => stage.getAttribute('data-done'), { timeout: 500 }).toBe('');
  await page.close();
});

it('waits on a phone until the demo is on the screen', async () => {
  const { page, stage } = await open({
    viewport: { width: 390, height: 600 },
    reducedMotion: 'reduce',
  });

  await page.waitForTimeout(300);
  expect(await stage.getAttribute('data-done')).toBeNull();
  await stage.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 500);
  await expect.poll(() => stage.getAttribute('data-done')).toBe('');
  await page.close();
});

it('shows the answer without JavaScript', async () => {
  const { page, stage } = await open({ javaScriptEnabled: false });

  expect(await stage.getByText('One tea, got it.').first().isVisible()).toBe(true);
  await stage.getByText('The Worker stops').click();
  expect(await stage.getByText('The Worker stopped').first().isVisible()).toBe(true);
  await page.close();
});

it.each([1440, 768, 390, 320])('fits a screen of %i px', async (width) => {
  const { page } = await open({ viewport: { width, height: 844 } });

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  await page.close();
});

it.each([1440, 390])('keeps the text still while the font loads, at %i px', async (width) => {
  const page = await browser.newPage({ viewport: { width, height: 844 } });

  await page.route('**/*.woff2', async (route) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 600);
    });
    await route.continue();
  });
  await page.addInitScript(() => {
    const shifts: number[] = [];

    Object.assign(window, { shifts });
    new PerformanceObserver((list) => {
      shifts.push(
        ...list.getEntries().map((entry) => (entry as unknown as { value: number }).value),
      );
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(`http://localhost:${server.port}/`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);

  const total = await page.evaluate(() =>
    (window as unknown as { shifts: number[] }).shifts.reduce((sum, value) => sum + value, 0),
  );

  expect(total).toBeLessThan(0.005);
  await page.close();
});

it('copies the command', async () => {
  const { page } = await open({ permissions: ['clipboard-read', 'clipboard-write'] });

  await page.getByRole('button', { name: 'Copy the command' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'bun create kidoku my-bot',
  );
  await page.close();
});
