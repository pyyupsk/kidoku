import { readdirSync } from 'node:fs';

import { preview } from 'astro';
import { type Browser, type BrowserContextOptions, chromium } from 'playwright';
import { afterAll, beforeAll, expect, it } from 'vitest';

import { writePath } from '#utils/address.ts';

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

async function open(path = '/docs/', options: BrowserContextOptions = {}) {
  const page = await browser.newPage(options);

  await page.goto(`http://localhost:${server.port}${path}`);

  return page;
}

it('has each page in the menu, and no link that goes nowhere', async () => {
  const page = await open();
  const menu = page.getByRole('navigation', { name: 'Docs' }).getByRole('link');
  const paths = await menu.evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).pathname),
  );

  expect(paths).toHaveLength(readdirSync('src/content/docs').length);
  await page.close();

  await Promise.all(
    paths.map(async (path) => {
      const docs = await open(path);
      const broken = await docs.evaluate(async () => {
        const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].filter(
          ({ origin }) => origin === location.origin,
        );
        const checks = links.map(async ({ href, hash }) => {
          const answer = await fetch(href);
          const target = new DOMParser().parseFromString(await answer.text(), 'text/html');

          return answer.ok && (!hash || target.getElementById(hash.slice(1))) ? [] : [href];
        });

        return (await Promise.all(checks)).flat();
      });

      expect(broken).toEqual([]);
      expect(await docs.locator('nav [aria-current="page"]:visible').count()).toBe(1);
      await docs.close();
    }),
  );
});

it('goes through the pages with "Next" and "Previous"', async () => {
  const page = await open();
  const pager = page.getByRole('navigation', { name: 'Other pages' });

  expect(await pager.getByRole('link').count()).toBe(1);
  await pager.getByRole('link', { name: 'Next' }).click();
  await page.waitForURL('**/docs/online/');
  await pager.getByRole('link', { name: 'Previous' }).click();
  await page.waitForURL('**/docs/');
  await page.close();
});

it('copies the code of a block', async () => {
  const page = await open('/docs/', { permissions: ['clipboard-read', 'clipboard-write'] });

  await page.getByRole('button', { name: 'Copy: commands for bun' }).click();
  await expect
    .poll(() => page.locator('[data-manager="bun"] output').first().textContent())
    .toBe('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    'bun create kidoku my-bot\ncd my-bot',
  );
  await page.close();
});

it('copies the link to a section', async () => {
  const page = await open('/docs/staff/', {
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const heading = page.getByRole('heading', { name: 'Use your own words', exact: true });

  await heading.hover();
  await heading.getByRole('button', { name: 'Copy the link to this section' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(`http://localhost:${server.port}/docs/staff/#use-your-own-words`);
  await expect.poll(() => heading.getByRole('status').textContent()).toBe('Copied');
  await page.close();
});

it('copies the whole page for an AI agent', async () => {
  const page = await open('/docs/limits/', { permissions: ['clipboard-read', 'clipboard-write'] });

  await page.getByRole('button', { name: 'Copy page for AI' }).click();
  await expect.poll(() => page.getByRole('status').first().textContent()).toBe('Copied');

  const file = await fetch(`http://localhost:${server.port}/docs/limits.md`);

  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await file.text());
  await page.close();
});

it('opens an AI with the address of the page', async () => {
  const page = await open('/docs/limits/');
  const origin = `http://localhost:${server.port}`;
  const readText = async (name: string, key: string) => {
    const href = await page.getByRole('link', { name, exact: true }).getAttribute('href');

    return new URL(href ?? '').searchParams.get(key);
  };

  await page.getByRole('button', { name: 'Use with AI' }).click();
  expect(await readText('ChatGPT', 'q')).toContain(`Read ${origin}/docs/limits/ and`);
  expect(await readText('Claude', 'q')).toContain(`Read ${origin}/docs/limits/ and`);
  expect(await readText('Claude Code', 'q')).toContain(`Read ${origin}/docs/limits.md and`);
  expect(await readText('Codex', 'prompt')).toContain(`Read ${origin}/docs/limits.md and`);
  expect(await readText('Cursor', 'text')).toContain(`${origin}/llms.txt lists all pages.`);

  await page.keyboard.press('Escape');
  await expect.poll(() => page.getByRole('link', { name: 'ChatGPT' }).isVisible()).toBe(false);
  await page.close();
});

it('shows the commands of the package manager that a person picks, on every page', async () => {
  const page = await open('/docs/', { permissions: ['clipboard-read', 'clipboard-write'] });
  const pickers = page.getByRole('group', { name: 'Package manager' });

  await pickers.getByRole('button', { name: 'pnpm', exact: true }).click();
  await page.getByRole('button', { name: 'Copy: commands for pnpm' }).click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(
      [
        'pnpm create kidoku my-bot',
        'cd my-bot',
        'pnpm install',
        'pnpm approve-builds workerd',
        'pnpm run dev',
      ].join('\n'),
    );

  /* oxlint-disable no-await-in-loop -- a person picks one at a time */
  for (const name of ['bun', 'npm', 'yarn', 'pnpm']) {
    await pickers.getByRole('button', { name, exact: true }).click();
    const shown = await page
      .locator('[data-manager]:visible')
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset['manager']));

    expect(new Set(shown)).toEqual(new Set([name]));
  }
  /* oxlint-enable no-await-in-loop */

  await page.goto(`http://localhost:${server.port}/docs/existing/`);
  expect(await page.getByText('pnpm add kidoku').isVisible()).toBe(true);
  expect(await page.getByText('bun add kidoku').isVisible()).toBe(false);
  expect(await pickers.first().getByRole('button', { pressed: true }).allInnerTexts()).toEqual([
    'pnpm',
  ]);
  await page.close();
});

it.each(readdirSync('src/content/docs').map((file) => file.replace('.md', '')))(
  'shows each line of the code in %s without scrolling',
  async (id) => {
    const page = await open(writePath(id), { viewport: { width: 1440, height: 900 } });
    const wide = await page
      .locator('.code-frame pre:visible')
      .evaluateAll((blocks) =>
        blocks
          .filter((block) => block.scrollWidth > block.clientWidth)
          .map((block) => block.textContent),
      );

    expect(wide).toEqual([]);
    await page.close();
  },
);

it('marks the section that a person reads', async () => {
  const page = await open('/docs/', { viewport: { width: 1440, height: 900 } });
  const contents = page.getByRole('navigation', { name: 'On this page' });

  await contents.getByRole('link', { name: 'Change an answer' }).click();
  await expect
    .poll(() => contents.locator('[aria-current]').allInnerTexts())
    .toEqual(['Change an answer']);
  await page.close();
});

it('marks the right section after a jump, and the last one at the end', async () => {
  const page = await open('/docs/staff/', { viewport: { width: 1440, height: 900 } });
  const marked = page.getByRole('navigation', { name: 'On this page' }).locator('[aria-current]');
  const jump = (id: string, by: number) =>
    page.evaluate(
      ([target, extra]) => {
        const top = document.getElementById(String(target))?.getBoundingClientRect().top ?? 0;
        scrollBy({ top: top + Number(extra), behavior: 'instant' });
      },
      [id, by],
    );

  expect(await marked.count()).toBe(0);
  await jump('design-the-card-yourself', 5000);
  await expect.poll(() => marked.allInnerTexts()).toEqual(['Design the card yourself']);
  await jump('hand-a-chat-over-to-a-person', -500);
  await expect.poll(() => marked.allInnerTexts()).toEqual(['Send a message to the group']);
  await page.close();
});

it('shows the type of a name in a sample', async () => {
  const page = await open('/docs/routes/');
  const tip = page.getByRole('tooltip');
  const sample = page.locator('.code-frame').nth(1);
  const names = sample.locator('[data-hint]');

  expect(await tip.isVisible()).toBe(false);
  await names.filter({ hasText: 'params' }).last().hover();
  await expect.poll(() => tip.innerText()).toBe('(parameter) params: Params<"order :item">');
  await page.mouse.move(0, 0);
  await expect.poll(() => tip.isVisible()).toBe(false);

  await names.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => tip.innerText()).toContain('(method) Bot<Env>.text');
  await page.keyboard.press('Escape');
  await expect.poll(() => tip.isVisible()).toBe(false);
  await page.close();
});

it('shows where a message is for each problem', async () => {
  const page = await open('/docs/reliability/', { reducedMotion: 'reduce' });
  const timeline = page.locator('.timeline');
  const choices = await timeline.getByRole('radio').all();
  const texts: string[] = [];

  /* oxlint-disable no-await-in-loop -- a person selects one at a time */
  for (const choice of choices) {
    await choice.check({ force: true });
    expect(await timeline.locator('.timeline-scene:visible').count()).toBe(1);
    texts.push(await timeline.locator('p:visible').innerText());
  }
  /* oxlint-enable no-await-in-loop */

  expect(new Set(texts).size).toBe(4);
  await page.close();
});

it('lets the messages of a chat arrive when a person sees it', async () => {
  const page = await open('/docs/memory/', { viewport: { width: 1440, height: 700 } });
  const last = page.locator('.chat-lines').first().locator('> *').last();
  const readOpacity = () => last.evaluate((node) => getComputedStyle(node).opacity);

  expect(await readOpacity()).toBe('0');
  await last.evaluate((node) => {
    node.scrollIntoView({ block: 'center' });
  });
  await expect.poll(readOpacity, { timeout: 5000 }).toBe('1');
  await page.close();

  const still = await open('/docs/memory/', { reducedMotion: 'reduce' });
  const hidden = await still
    .locator('.chat-lines > *')
    .evaluateAll((all) => all.filter((node) => getComputedStyle(node).opacity !== '1').length);

  expect(hidden).toBe(0);
  await still.close();
});

it.each([1440, 1024, 390, 320])('fits a screen of %i px', async (width) => {
  const files = readdirSync('src/content/docs');
  const wide = await Promise.all(
    files.map(async (file) => {
      const page = await open(writePath(file.replace('.md', '')), {
        viewport: { width, height: 844 },
      });
      const isWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      await page.close();

      return isWide ? [file] : [];
    }),
  );

  expect(wide.flat()).toEqual([]);
});

it('shows the open page in the menu on a low screen', async () => {
  const page = await open('/docs/sandbox/', { viewport: { width: 1440, height: 640 } });
  const menu = page.getByRole('navigation', { name: 'Docs' });
  const isInside = await menu.evaluate((box) => {
    const link = box.querySelector('[aria-current="page"]');

    return link && link.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom;
  });

  expect(isInside).toBe(true);
  await page.close();
});

it.each([
  ['in the middle of a page', 0.5],
  ['at the end of a page', 1],
])('keeps the menu in place after a click %s', async (_, part) => {
  const page = await open('/docs/routes/', { viewport: { width: 1440, height: 640 } });
  const link = page
    .getByRole('navigation', { name: 'Docs' })
    .getByRole('link', { name: 'Do work once' });

  await link.scrollIntoViewIfNeeded();
  await page.evaluate((share) => {
    scrollTo(0, document.documentElement.scrollHeight * share);
  }, part);
  const readTop = () => link.evaluate((node) => Math.round(node.getBoundingClientRect().top));
  const before = await readTop();
  await link.click();
  await page.waitForURL('**/docs/steps/');

  expect(await readTop()).toBe(before);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.close();
});

it('stays where it is when the focus goes to the bar', async () => {
  const page = await open('/docs/routes/');

  await page.evaluate(() => {
    scrollTo(0, 900);
  });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');

  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toContain(
    'Search',
  );
  expect(await page.evaluate(() => scrollY)).toBe(900);
  await page.close();
});

it('finds a section, and opens it with the keyboard', async () => {
  const page = await open();
  const dialog = page.getByRole('dialog', { name: 'Search the docs' });

  await page.keyboard.press('/');
  await page.keyboard.type('group id');
  await expect.poll(() => dialog.getByRole('status').textContent()).toMatch(/^\d+ results?$/);
  expect(await dialog.getByRole('link').first().innerText()).toContain('Get the id of the group');

  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/docs/staff/#get-the-id-of-the-group');
  await page.close();
});

it('says when the search finds nothing, and gives the focus back', async () => {
  const page = await open('/docs/', { viewport: { width: 390, height: 844 } });
  const button = page.getByRole('button', { name: 'Search', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Search the docs' });

  await button.click();
  await page.keyboard.type('xylophone');
  await expect
    .poll(() => dialog.getByRole('status').textContent())
    .toBe('Nothing has "xylophone". Try another word.');
  await page.keyboard.press('Escape');
  await expect.poll(() => dialog.isVisible()).toBe(false);
  expect(await button.evaluate((node) => node === document.activeElement)).toBe(true);
  await page.close();
});

it('opens the menu on a phone', async () => {
  const page = await open('/docs/', { viewport: { width: 390, height: 844 } });
  const menu = page.getByRole('navigation', { name: 'Docs' });
  const link = menu.getByRole('link', { name: 'Put it online' });

  expect(await menu.isVisible()).toBe(false);
  await page.evaluate(() => {
    scrollTo(0, 900);
  });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect.poll(() => menu.locator('[aria-current]').isVisible()).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(900);
  await link.click();
  await page.waitForURL('**/docs/online/');
  await page.close();
});
