import { preview } from 'astro';
import { type Browser, type BrowserContextOptions, chromium } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';

let server: Awaited<ReturnType<typeof preview>>;
let browser: Browser;

beforeAll(async () => {
  [server, browser] = await Promise.all([
    preview({ root: '.', server: { port: 0 }, logLevel: 'error' }),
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

  await expect.poll(() => stage.getAttribute('data-done'), { timeout: 3000 }).toBe('');

  /* oxlint-disable no-await-in-loop -- a person selects one at a time */
  for (const choice of await stage.getByRole('radio').all()) {
    await choice.check({ force: true });
    expect(await stage.locator('[data-scene]:visible').count()).toBe(1);

    const readBox = (name: string) => stage.locator(name).boundingBox();
    const [pill, label] = await Promise.all([
      readBox('fieldset span[aria-hidden]'),
      readBox('label:has(:checked)'),
    ]);

    expect(pill?.x).toBeCloseTo(label?.x ?? 0, 0);
  }
  /* oxlint-enable no-await-in-loop */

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

it('shows the type of a name, as an editor does', async () => {
  const { page, errors } = await open();
  const code = page.getByRole('region', { name: 'Code' });
  const tip = code.getByRole('tooltip');

  await code.scrollIntoViewIfNeeded();
  await expect.poll(() => tip.allInnerTexts()).toEqual(['(property) size: string']);

  await code.getByRole('button', { name: 'follow' }).hover();
  expect(await tip.innerText()).toContain('Answers a new friend');

  await page.mouse.move(0, 0);
  await expect.poll(() => tip.innerText()).toBe('(property) size: string');

  await code.getByRole('button', { name: 'buttons' }).last().focus();
  expect(await tip.innerText()).toContain('stay');
  expect(errors).toEqual([]);
  await page.close();
});

it('connects each route with its messages', async () => {
  const { page } = await open();
  const code = page.getByRole('region', { name: 'Code' });
  const chat = page.getByRole('region', { name: 'Chat' });
  const readActive = async () => [
    await code.locator('.line[data-active]').innerText(),
    await chat.locator('[data-active]').innerText(),
  ];

  expect(await code.locator('[data-route]').count()).toBe(
    await chat.locator('[data-route]').count(),
  );
  await expect
    .poll(readActive)
    .toEqual([expect.stringContaining('.postback('), expect.stringContaining('Size M, got it.')]);

  await chat.getByText('pong').hover();
  expect(await readActive()).toEqual([
    expect.stringContaining(".text('ping', 'pong')"),
    expect.stringContaining('pong'),
  ]);

  await code.getByRole('button', { name: 'item' }).hover();
  expect(await readActive()).toEqual([
    expect.stringContaining("'order :item'"),
    expect.stringContaining('One tea, got it.'),
  ]);
  await page.close();
});

it('shows the error of a wrong name', async () => {
  const { page } = await open();

  expect(await page.getByText("Did you mean 'item'?").isVisible()).toBe(true);
  await page.close();
});

it('keeps each type on the screen of a phone', async () => {
  const { page } = await open({ viewport: { width: 360, height: 800 }, hasTouch: true });
  const code = page.getByRole('region', { name: 'Code' });

  /* oxlint-disable no-await-in-loop -- one finger taps one name at a time */
  for (const name of await code.getByRole('button').all()) {
    await name.tap();

    const box = await code.getByRole('tooltip').boundingBox();

    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
  }
  /* oxlint-enable no-await-in-loop */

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

it('runs the sandbox with a sample bot, also when LINE is down', async () => {
  const { page, errors } = await open({ colorScheme: 'dark' });
  const box = page.locator('iframe[title="The sandbox with a sample bot"]');
  const frame = box.contentFrame();

  expect(await box.getAttribute('src')).toBeNull();
  await page.locator('iframe').last().scrollIntoViewIfNeeded(); // both open
  const top = await page.evaluate(() => scrollY);
  const input = frame.getByPlaceholder('Write as the customer');

  await expect
    .poll(() => page.locator('iframe').last().contentFrame().getByText('orderCard').count())
    .toBeGreaterThan(0);
  await expect.poll(() => frame.getByText('Which size?').first().isVisible()).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(top);
  expect(await frame.locator('html').evaluate((node) => getComputedStyle(node).colorScheme)).toBe(
    'light',
  );

  await frame.getByText('LINE is down').click();
  await input.fill('order coffee');
  await input.press('Enter');
  await expect.poll(() => frame.getByText('500').count()).toBeGreaterThan(0);
  expect(await frame.getByText('coffee', { exact: true }).count()).toBe(0);

  await frame.getByText('No problem').click();
  await expect
    .poll(() => frame.getByText('coffee', { exact: true }).count(), { timeout: 8000 })
    .toBe(1);
  expect(errors).toEqual([]);
  await page.close();
}, 15_000);

const createFile = (name: string, mimeType: string) => ({
  name,
  mimeType,
  buffer: Buffer.from('a'),
});

it('sends an image in the sandbox, and says which files it takes', async () => {
  const { page } = await open({ viewport: { width: 1440, height: 900 } });
  const box = page.locator('iframe[title="The sandbox with a sample bot"]');
  const frame = box.contentFrame();

  await box.scrollIntoViewIfNeeded();
  const picker = frame.getByLabel('Image to send');
  await picker.setInputFiles(createFile('a.txt', 'text/plain'));
  await frame.getByText('Pick a JPEG, PNG, GIF or WebP image.').waitFor();
  expect(await frame.getByText('You sent: image').count()).toBe(0);
  await picker.setInputFiles(createFile('a.png', 'image/png'));
  await frame.getByText('You sent: image').first().waitFor();
  await page.close();
});

it('saves an edit of the card, and the bot sends the new card', async () => {
  const { page, errors } = await open({ viewport: { width: 1120, height: 800 } });
  const box = page.locator('iframe[title="The card editor of the sandbox"]');
  const frame = box.contentFrame();

  await box.scrollIntoViewIfNeeded();

  await frame.getByRole('button', { name: 'Text Which size?' }).click();
  await frame.getByRole('textbox', { name: 'Text', exact: true }).fill('Hot or iced?');
  await frame.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => frame.getByText('Saved in cards/order.ts.').count()).toBe(1);

  await frame.getByRole('button', { name: 'Customer' }).click();
  await frame.getByPlaceholder('Write as the customer').fill('order coffee');
  await frame.getByPlaceholder('Write as the customer').press('Enter');
  await expect.poll(() => frame.getByText('Hot or iced?').first().isVisible()).toBe(true);
  expect(errors).toEqual([]);
  await page.close();
});

it('takes a click in the small card editor', async () => {
  const { page } = await open({ viewport: { width: 1440, height: 900 } });
  const box = page.locator('iframe[title="The card editor of the sandbox"]');
  const part = box.contentFrame().getByRole('button', { name: 'Text Which size?' });

  await box.scrollIntoViewIfNeeded();
  await part.waitFor();
  // Playwright cannot click in a scaled frame, so this finds the place from the size in the frame.
  const [frame, inner] = await Promise.all([
    box.boundingBox(),
    part.evaluate((node) => {
      const { x, y } = node.getBoundingClientRect();

      return { x: (x + 40) / innerWidth, y: (y + 15) / innerHeight };
    }),
  ]);

  await page.mouse.click(
    (frame?.x ?? 0) + inner.x * (frame?.width ?? 0),
    (frame?.y ?? 0) + inner.y * (frame?.height ?? 0),
  );
  await expect.poll(() => part.getAttribute('aria-current')).toBe('true');
  await page.close();
});

it('keeps the sandbox still while it loads', async () => {
  const { page } = await open();
  const box = page.locator('iframe[title="The sandbox with a sample bot"]');

  await page.context().addInitScript(() => {
    const shifts: PerformanceEntry[] = [];

    Object.assign(window, { shifts });
    new PerformanceObserver((list) => shifts.push(...list.getEntries())).observe({
      type: 'layout-shift',
      buffered: true,
    });
  });
  await page.reload();
  await box.scrollIntoViewIfNeeded();
  await box.contentFrame().locator('main[data-ready]').waitFor();
  await page.waitForTimeout(300);
  expect(
    await box
      .contentFrame()
      .locator('html')
      .evaluate(() => (window as unknown as { shifts: PerformanceEntry[] }).shifts.length),
  ).toBe(0);
  await page.close();
});

it('shows the real request, and the answers after each decision', async () => {
  const { page, errors } = await open();
  const box = page.getByRole('region', { name: 'Approval' });
  const card = box.locator('flex-message');

  expect(await card.locator('.text').allInnerTexts()).toEqual([
    'Needs approval',
    'refund',
    'Customer',
    'Mali',
    'amount',
    '590',
    'Message',
    'The shirt has a hole. Can I get my money back?',
  ]);
  expect(await box.getByText('Done. You get 590 baht back.').isVisible()).toBe(true);

  const deny = card.locator('.label', { hasText: 'Do not allow' });

  expect(await deny.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  await card.getByRole('button', { name: 'Do not allow' }).click();
  await expect
    .poll(() => box.getByText('Our staff did not allow the refund.').isVisible())
    .toBe(true);
  expect(await box.getByText('Done. You get 590 baht back.').isVisible()).toBe(false);

  await card.getByRole('button', { name: 'Allow', exact: true }).press('Enter');
  await expect.poll(() => box.getByText('Done. You get 590 baht back.').isVisible()).toBe(true);
  expect(errors).toEqual([]);
  await page.close();
});

it('leads a keyboard to the content, and through the code with one stop', async () => {
  const { page } = await open();
  const code = page.getByRole('region', { name: 'Code' });
  const readFocus = () => page.evaluate(() => document.activeElement?.textContent.trim());

  await page.keyboard.press('Tab');
  expect(await readFocus()).toBe('Skip to the content');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');

  expect(await code.locator('[tabindex="0"]').count()).toBe(1);
  await code.locator('[tabindex="0"]').focus();
  await page.keyboard.press('ArrowRight');
  expect(await readFocus()).toBe('Bot');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  expect(await readFocus()).toBe('Bot');
  await page.close();
});

it('keeps the focus on "Play again" while the demo plays', async () => {
  const { page, stage } = await open();
  const again = stage.getByRole('button', { name: 'Play again' });

  await again.waitFor({ timeout: 8000 });
  await again.press('Enter');
  await expect.poll(() => stage.getAttribute('data-done')).toBeNull();
  await page.waitForTimeout(300);
  expect(await again.evaluate((node) => node === document.activeElement)).toBe(true);
  await page.close();
});

it('plays each motion when a person sees it, and again on the way back', async () => {
  const { page } = await open();
  const order = page.locator('[data-play="order"]');
  const eye = page.locator('[data-play="eye"] [data-eye]');
  const readFill = () =>
    order
      .locator('.step-done')
      .last()
      .evaluate((node) => getComputedStyle(node).backgroundSize);

  expect(await readFill()).toBe('0% 100%');
  expect(await eye.evaluate((node) => getComputedStyle(node).scale)).toBe('0');

  const scrollTo = (share: number) =>
    order.evaluate((node, part) => {
      window.scrollBy(0, node.getBoundingClientRect().top - window.innerHeight * part);
    }, share);

  // At the bottom edge it waits, because nobody looks there yet.
  await scrollTo(0.75);
  await page.waitForTimeout(600);
  expect(await order.getAttribute('data-played')).toBeNull();

  await scrollTo(0.3);
  await expect.poll(readFill, { timeout: 4000 }).toBe('100% 100%');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(readFill).toBe('0% 100%');
  await scrollTo(0.3);
  await expect.poll(readFill, { timeout: 4000 }).toBe('100% 100%');
  await eye.evaluate((node) => node.closest('section')?.scrollIntoView());
  await expect
    .poll(() => eye.evaluate((node) => getComputedStyle(node).scale), { timeout: 4000 })
    .toMatch(/^(none|1)$/);
  await page.close();
});

it('shows the end of each motion to a person who wants less motion', async () => {
  const { page } = await open({ reducedMotion: 'reduce' });
  const eye = page.locator('[data-play="eye"] [data-eye]');

  expect(await eye.evaluate((node) => getComputedStyle(node).scale)).toBe('none');
  await page.close();
});
