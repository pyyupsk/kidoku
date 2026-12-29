import { readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { type Browser, chromium, type Locator, type Page, webkit } from 'playwright';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { startBot } from './server';

// CI also runs this file with `--mode webkit`, the engine of Safari.
const engine = import.meta.env.MODE === 'webkit' ? webkit : chromium;

// A busy computer in CI can take more than the 1 second that vi.waitFor allows.
const PATIENCE = 4000;

const waitFor = (check: () => Promise<void>) => vi.waitFor(check, PATIENCE);

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const PICTURE = {
  contentType: 'image/svg+xml',
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="tomato"/></svg>',
};

let bot: Awaited<ReturnType<typeof startBot>>;
let browser: Browser;
let page: Page;

beforeAll(async () => {
  [bot, browser] = await Promise.all([startBot(), engine.launch()]);
});

afterAll(async () => {
  await browser.close();
  await bot.stop();
});

beforeEach(async () => {
  page = await browser.newPage();
  page.setDefaultTimeout(PATIENCE);
  await page.goto(bot.findUrl('/sandbox'));
  await page.getByText('Connected', { exact: true }).waitFor();

  return () => page.close();
});

const chat = () => page.getByRole('log');
const message = (text: string) => chat().getByText(text, { exact: true }).last();
const person = (name: RegExp) => page.getByRole('navigation').getByRole('button', { name });

async function say(text: string) {
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

// The page moves the focus to the input one frame after a click on a person.
const waitForFocus = () =>
  waitFor(async () =>
    expect(
      await page
        .getByRole('textbox', { name: 'Message' })
        .evaluate((input) => input === document.activeElement),
    ).toBe(true),
  );

// How far the chat is from its end.
const readRest = () =>
  chat().evaluate((list) => list.scrollHeight - list.scrollTop - list.clientHeight);

// This test is first, because the others share its customer.
it('asks for a first message, then shows the answer', async () => {
  await chat().getByText('Add your bot as a friend, or say something.').waitFor();

  await say('ping');

  await message('pong').waitFor();
  expect(await chat().getByText('Add your bot as a friend, or say something.').count()).toBe(0);
  expect(await page.getByRole('textbox', { name: 'Message' }).inputValue()).toBe('');
});

it('adds the bot as a friend', async () => {
  await page.getByRole('button', { name: 'Add as friend' }).click();

  await message('Thanks for adding us!').waitFor();
  const title = page.getByRole('heading', { name: /^New friend/ });
  await waitFor(async () => expect(await title.innerText()).toContain('Answered in'));
});

it('says that a message waits for an answer', async () => {
  await say('silent');
  await page.getByText('Waiting for an answer').waitFor();

  await say('ping');
  await waitFor(async () => expect(await page.getByText('Waiting for an answer').count()).toBe(0));
});

it('sends a quick reply once and then hides it', async () => {
  await say('order');
  await page.getByRole('button', { name: 'S', exact: true }).click();

  await message('Size S').waitFor();
  expect(await page.getByRole('button', { name: 'S', exact: true }).count()).toBe(0);
});

it('shows an image that opens the whole image, and says when it does not load', async () => {
  await page.route('https://example.com/menu.jpg', (route) => route.fulfill(PICTURE));
  await say('menu');
  const image = chat().getByRole('link', { name: 'Image from your bot' }).last();
  await waitFor(async () => expect((await image.boundingBox())?.width).toBe(200));
  expect(await image.getAttribute('href')).toBe('https://example.com/menu.jpg');
  await waitFor(async () => expect(await readRest()).toBeLessThan(2));

  await page.route('https://example.com/menu.jpg', (route) => route.abort());
  await page.reload(); // the page keeps an image that it loaded before
  await message('The image did not load: https://example.com/menu.jpg').waitFor();
  await waitFor(async () => expect(await readRest()).toBeLessThan(2));
});

it('shows a sticker', async () => {
  await page.route('https://stickershop.line-scdn.net/**', (route) => route.fulfill(PICTURE));
  await say('sticker');

  const sticker = chat().getByRole('img', { name: 'Sticker from your bot' });
  await waitFor(async () => expect(await sticker.count()).toBe(1));
});

const more = () => page.getByRole('button', { name: 'Send more' });

it('sends an image, and says which files it takes', async () => {
  const picker = page.getByLabel('Image to send');
  await picker.setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('a') });
  await page.getByText('Pick a JPEG, PNG, GIF or WebP image.').waitFor();

  await picker.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PIXEL });
  await message(`Got image/png of ${PIXEL.length} bytes`).waitFor();
  const image = chat().getByRole('img', { name: 'Image from you' });
  await waitFor(async () => expect(await image.isVisible()).toBe(true));
  await waitFor(async () => expect(await more().getAttribute('aria-expanded')).toBe('false'));
});

it('sends a sticker, and keeps the end of the chat in view', async () => {
  await page.route('https://stickershop.line-scdn.net/**', (route) => route.fulfill(PICTURE));
  await say('ping');
  await more().click();
  await page.getByRole('button', { name: 'Sticker', exact: true }).click();
  const sticker = page.getByRole('button', { name: 'Sticker 1988' });
  await sticker.waitFor();
  await waitFor(async () => expect(await readRest()).toBeLessThan(2));
  await sticker.click();

  await message('Got 446/1988').waitFor();
  await sticker.waitFor({ state: 'hidden' });
  await waitForFocus();
});

it('asks the browser for the location after a quick reply, and checks it', async () => {
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude: 10, longitude: 20 });
  await say('where');
  const reply = page.getByRole('button', { name: 'Send a location' });
  await reply.click();
  const latitude = page.getByRole('textbox', { name: 'Latitude' });
  const button = page.getByRole('button', { name: 'Send the location' });
  await waitFor(async () => expect(await latitude.inputValue()).toBe('10.00000'));

  await latitude.fill('91');
  await waitFor(async () => expect(await button.isDisabled()).toBe(true));
  expect(await reply.isVisible()).toBe(true);

  await latitude.fill('10.5');
  await button.click();
  await message('10.5, 20').waitFor();
  await message('Got 10.5, 20').waitFor();
  await waitFor(async () => expect(await reply.count()).toBe(0));
});

it('lets someone write a location when the browser gives none', async () => {
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_, fail) =>
      fail?.({ code: 1, message: 'denied' } as GeolocationPositionError);
  });
  await more().click();
  await page.getByRole('button', { name: 'Location', exact: true }).click();
  await page.getByText('Your browser gave no location. Write one here.').waitFor();
  const button = page.getByRole('button', { name: 'Send the location' });
  expect(await button.isDisabled()).toBe(true);

  await page.getByRole('textbox', { name: 'Name' }).fill('Shop');
  await page.getByRole('textbox', { name: 'Latitude' }).fill('1.5');
  await page.getByRole('textbox', { name: 'Longitude' }).fill('-2');
  await button.click();
  await waitFor(async () => expect(await message('Got 1.5, -2').isVisible()).toBe(true));
});

it('answers a tap on a card of a carousel', async () => {
  await say('shelf');
  await chat().getByText('Tea of the day').last().waitFor();
  await chat().getByRole('button', { name: 'Buy Tea' }).last().click();
  await message('buy Tea').waitFor();

  await page.route('https://example.com/shop.jpg', (route) => route.fulfill(PICTURE));
  await say('gallery');
  await chat().getByText('Front', { exact: true }).last().click();
  await waitFor(async () => expect(await message('see Front').isVisible()).toBe(true));
});

it('counts the new messages of the staff and answers their card with the keyboard', async () => {
  await say('person');
  await person(/Staff.*1 new/).click();
  await waitForFocus();

  await page.getByRole('button', { name: 'Start the bot' }).press('Enter');

  await message('The bot answers this customer again.').waitFor();
  expect(await person(/new/).count()).toBe(0);
});

it('opens the link of a button in a new tab', async () => {
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'shop' }));
  await say('site');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open' }).last().click();

  await waitFor(async () => expect((await popup).url()).toBe('https://example.com/shop'));
});

it('lists what happened and shows the data of a call', async () => {
  await say('late');
  await message('LINE answered 400').waitFor();
  const log = page.getByRole('region', { name: 'What happened' });
  const turn = log.getByRole('listitem').first();
  const rows = turn.getByRole('listitem');

  expect(await turn.getByRole('heading').innerText()).toMatch(
    /^late\s+Answered in (\d+ ms|\d+\.\d s)$/,
  );
  expect(await rows.nth(0).innerText()).toMatch(/Webhook\s+message\s[^]*200/);
  expect(await rows.nth(1).innerText()).toMatch(/Reply\s+late\s[^]*400\s+Invalid reply token/);
  expect(await rows.nth(2).innerText()).toMatch(/Reply\s+LINE answered 400\s[^]*200/);

  await rows.nth(1).locator('summary').click();
  await rows.nth(1).getByText('"replyToken": "used"').waitFor();
});

it('says which part of a message LINE refuses', async () => {
  await say('long');

  const log = page.getByRole('region', { name: 'What happened' });
  const turn = log.getByRole('listitem').first();
  await turn.getByText('messages[1].text: Length must be between 0 and 5000').waitFor();
  expect(await turn.getByRole('heading').innerText()).toMatch(/^long\s+Not answered$/);

  await turn.getByText('400', { exact: true }).last().click();
  await waitFor(async () =>
    expect(await turn.locator('mark').innerText()).toMatch(/^\s*"text": "a{5001}"$/),
  );

  await say('ping');
  await turn.getByRole('heading', { name: /^ping.*Answered in/ }).waitFor();
  await log.getByRole('button', { name: /^Failed \d/ }).click();
  await turn.getByRole('heading', { name: /^long/ }).waitFor();
});

it('shows in the chat why LINE refused the answer, until the next answer', async () => {
  await page.setViewportSize({ width: 390, height: 300 });
  const reason = chat().getByText('messages[1].text: Length must be between 0 and 5000');
  await say('ping');
  await reason.waitFor({ state: 'detached' });

  await say('long');
  await reason.waitFor();
  await waitFor(async () => expect(await readRest()).toBeLessThan(2));
  expect(await page.getByText('Waiting for an answer').count()).toBe(0);

  await say('ping');
  await reason.waitFor({ state: 'detached' });
});

it('does not say that a message failed when LINE took it before', async () => {
  await say('again');
  await message('LINE answered 200, 409').waitFor();

  await person(/gain/).click();
  await message('once').waitFor();
  expect(await chat().getByText('did not arrive').count()).toBe(0);
});

it('simulates a problem and says so until it ends', async () => {
  const problems = page.getByRole('group', { name: 'Simulate' });
  await problems.getByText('LINE is down').click();
  await page.getByRole('status').getByText('LINE is down').waitFor();

  await say('ping');
  await chat().getByText('Internal server error').waitFor();
  await page.reload();
  await page.getByRole('status').getByText('LINE is down').waitFor();

  await problems.getByText('No problem').click();
  await page.getByText('Connected', { exact: true }).waitFor();
  expect(await problems.getByRole('radio', { name: 'No problem' }).isChecked()).toBe(true);
});

it('shows the list in place of the chat on a phone', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  const log = page.getByRole('region', { name: 'What happened' });
  expect(await log.isVisible()).toBe(false);

  await page.getByRole('button', { name: 'What happened' }).click();

  await log.waitFor();
  expect(await chat().isVisible()).toBe(false);
});

it('keeps the open view of a phone in the address', async () => {
  await say('later');
  await person(/ther|^Staff ?\d/).click();
  await message('for another group').waitFor();
  await page.setViewportSize({ width: 390, height: 800 });
  const log = page.getByRole('region', { name: 'What happened' });

  await page.getByRole('button', { name: 'What happened' }).click();
  await log.waitFor();
  await page.reload();
  await log.waitFor();
  expect(await chat().isVisible()).toBe(false);

  await page.goBack();
  await log.waitFor({ state: 'hidden' });
  // The chat is still the one of the other person.
  await message('for another group').waitFor();
  await page.getByRole('textbox', { name: 'Message' }).waitFor();
  expect(await page.getByPlaceholder('Write as the staff').count()).toBe(1);
});

it('follows an address that changes while the page starts', async () => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.addInitScript(() => {
    // This runs after the first draw, and before the effects of the page.
    const observer = new MutationObserver(() => {
      if (document.querySelector('main')) {
        observer.disconnect();
        history.replaceState(null, '', '#/chat');
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });

  await page.goto(bot.findUrl('/sandbox#/calls'));
  await page.reload();

  const input = page.getByRole('textbox', { name: 'Message' });
  await waitFor(async () => expect(await input.isVisible()).toBe(true));
});

it('goes back to the end of the chat from the list on a phone', async () => {
  await page.setViewportSize({ width: 390, height: 300 });
  await say('later');
  await page.getByRole('button', { name: 'What happened' }).click();
  const log = page.getByRole('region', { name: 'What happened' });
  await log.getByText('Push to').first().waitFor();
  await page.getByRole('button', { name: 'Menu' }).click();

  await person(/Customer/).click();

  await waitForFocus();
  await page.getByRole('navigation').waitFor({ state: 'hidden' });
  expect(await readRest()).toBeLessThan(2);
});

it('keeps the focus on a person when a message arrives', async () => {
  await say('later');
  await person(/Customer/).focus();
  await person(/ther.*new/).waitFor();

  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Customer');
});

it('shows the cards of the project, and goes back to the chat', async () => {
  await page.getByRole('button', { name: 'Cards' }).click();
  const cards = page.getByRole('region', { name: 'Cards' });

  await cards.getByRole('figure', { name: 'orderCard' }).getByText('Total {{total}}').waitFor();
  await cards.getByText('items.map is not a function').waitFor();
  expect(await chat().isVisible()).toBe(false);
  expect(await person(/Customer/).getAttribute('aria-current')).toBeNull();

  await person(/Customer/).click();
  await waitForFocus();
  expect(await cards.count()).toBe(0);
});

it('shows a card again when its file changes', async () => {
  const file = fileURLToPath(new URL('bot/cards/new.ts', import.meta.url));
  const write = (text: string) =>
    writeFile(
      file,
      `export const newCard = { type: 'flex', altText: 'New', contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', contents: [{ type: 'text', text: '${text}' }] } } };`,
    );
  await page.getByRole('button', { name: 'Cards' }).click();
  const card = page.getByRole('figure', { name: 'newCard' });

  try {
    await write('first');
    await card.getByText('first').waitFor();
    await write('second');
    await card.getByText('second').waitFor();
    await writeFile(file, 'export const newCard = {');
    await page.getByRole('figure', { name: 'new.ts' }).getByText('Expected').waitFor();
  } finally {
    await rm(file);
  }

  await waitFor(async () =>
    expect(await page.getByRole('figure', { name: 'new.ts' }).count()).toBe(0),
  );
});

// Opens a card in its own file, which the test removes.
async function openCard(code: string) {
  const file = fileURLToPath(new URL('bot/cards/edit.ts', import.meta.url));
  await writeFile(file, code);
  await page.getByRole('button', { name: 'Cards' }).click();
  await page.getByRole('button', { name: /^(Edit|View) editCard$/ }).click();
  const editor = page.getByRole('region', { name: 'editCard' });

  return {
    editor,
    card: editor.locator('flex-message'),
    field: (name: string) => editor.getByLabel(name).and(editor.locator('input, select, textarea')),
    click: (name: string) => editor.getByRole('button', { name }).click(),
    read: () => readFile(file, 'utf8'),
    write: (text: string) => writeFile(file, text),
    remove: () => rm(file),
  };
}

const EDIT_CARD = `// my card
export const editCard = ({ total }: { total: string }) => ({
  type: 'flex',
  altText: 'Edit',
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      contents: [
        { type: 'text', text: 'first' },
        { type: 'text', text: \`Total \${total}\` },
      ],
    },
  },
});
`;

it('edits a card and saves it in its file', async () => {
  const { card, field, click, read, remove, editor } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await field('Text').fill('ready');
    await card.getByText('ready').waitFor();
    await field('Size').selectOption('xl');
    await field('More than one line').check();
    await click('Undo');
    expect(await field('More than one line').isChecked()).toBe(false);
    await click('Move down');
    expect(await read()).toBe(EDIT_CARD);

    await click('Undo');
    await click('Save');
    await waitFor(async () =>
      expect(await read()).toBe(EDIT_CARD.replace("text: 'first'", "text: 'ready', size: 'xl'")),
    );
    await waitFor(async () =>
      expect(await editor.getByRole('button', { name: 'Save' }).isDisabled()).toBe(true),
    );
    expect(await field('Text').inputValue()).toBe('ready');
  } finally {
    await remove();
  }
});

it('creates a card, adds parts and a new value, and saves them', async () => {
  const file = fileURLToPath(new URL('bot/cards/made.ts', import.meta.url));
  await page.getByRole('button', { name: 'Cards' }).click();
  const name = page.getByLabel('Name of the new card');
  const create = page.getByRole('button', { name: 'New card' });

  try {
    await name.fill('order');
    await create.click();
    await page.getByText('cards/order.ts already exists.').waitFor();
    await name.fill('made');
    await create.click();

    const editor = page.getByRole('region', { name: 'madeCard' });
    const click = (label: string) => editor.getByRole('button', { name: label }).click();
    await click('Add button');
    expect(await editor.getByLabel('Label').inputValue()).toBe('Button');
    await editor.getByLabel('Label').fill('');
    await editor.getByLabel('Label').fill('Track it');
    expect(await editor.getByLabel('Sends').inputValue()).toBe('Track it');
    await editor.getByLabel('Sends').fill('track');
    await editor.getByLabel('Label').fill('Track');
    expect(await editor.getByLabel('Sends').inputValue()).toBe('track');
    await click('Add text');
    await editor.getByLabel('Text', { exact: true }).fill('For {{person}}');
    await editor.getByText('Save also adds person').waitFor();
    await editor.getByText('madeCard({ person })').waitFor();
    await click('Save');
    await editor.getByText('Saved in cards/made.ts.').waitFor();
    await editor.getByText('madeCard({ person })').waitFor();
    await editor.getByText('This card already gets {{person}}.').waitFor();
    await editor.getByLabel('Text', { exact: true }).fill('{{first name}}');
    await editor.getByText('{{first name}} is only text').waitFor();

    await waitFor(async () => {
      const code = await readFile(file, 'utf8');
      expect(code).toContain('({ person }: { person: string }): FlexMessage');
      expect(code.indexOf("label: 'Track', text: 'track'")).toBeLessThan(
        code.indexOf('`For ${person}`'),
      );
    });
  } finally {
    await rm(file, { force: true });
  }
});

it('draws a line around the part under the mouse and the picked part', async () => {
  const { card, editor, remove } = await openCard(EDIT_CARD);
  const measure = async (part: Locator, frame: string) => {
    const [inner, outer] = await Promise.all([
      part.boundingBox(),
      editor.locator(`[data-frame="${frame}"]`).boundingBox(),
    ]);

    return [(inner?.x ?? 0) - (outer?.x ?? 0), (outer?.width ?? 0) - (inner?.width ?? 0)];
  };
  const text = card.locator('[data-path="/body/contents/0"]');

  try {
    await text.hover();
    await waitFor(async () => expect(await measure(text, 'hovered')).toEqual([4, 8]));
    expect(await text.evaluate((part) => getComputedStyle(part).cursor)).toBe('pointer');
    await text.click();
    await waitFor(async () => expect(await measure(text, 'picked')).toEqual([4, 8]));
    expect(await editor.locator('[data-frame="hovered"]').count()).toBe(0);

    await editor.getByRole('button', { name: 'Body' }).click();
    const body = card.locator('[data-path="/body"]');
    await waitFor(async () => expect(await measure(body, 'picked')).toEqual([4, 8]));
  } finally {
    await remove();
  }
});

it('shows a whole carousel, or has buttons to the other cards', async () => {
  const bubble = `{ type: 'bubble', size: 'micro', body: { type: 'box', layout: 'vertical', contents: [{ type: 'text', text: 'Tea' }] } }`;
  const { card, editor, remove } = await openCard(
    `export const editCard = { type: 'flex', altText: 'Menu', contents: { type: 'carousel', contents: [${bubble}, ${bubble}, ${bubble}] } };`,
  );
  const carousel = card.locator('.carousel');
  const readHidden = () => carousel.evaluate((box) => box.scrollWidth - box.clientWidth);

  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await waitFor(async () => expect(await readHidden()).toBe(0));
    expect(await editor.getByRole('button', { name: 'Next card' }).count()).toBe(0);

    await page.setViewportSize({ width: 390, height: 844 });
    await waitFor(async () => expect(await readHidden()).toBeGreaterThan(0));
    const next = editor.getByRole('button', { name: 'Next card' });
    const previous = editor.getByRole('button', { name: 'Previous card' });
    await next.waitFor();
    expect(await previous.count()).toBe(0);
    await next.click();
    await previous.waitFor();
    await next.click();
    await next.waitFor({ state: 'detached' });

    await card.locator('[data-path="/contents/2"]').click();
    const frame = editor.locator('[data-frame="picked"]');
    await waitFor(async () => {
      const [inner, outer] = await Promise.all([carousel.boundingBox(), frame.boundingBox()]);
      const end = (inner?.x ?? 0) + (inner?.width ?? 0);

      expect((outer?.x ?? 0) + (outer?.width ?? 0)).toBeLessThanOrEqual(end);
    });
  } finally {
    await remove();
  }
});

it('edits a card with the mouse and the keyboard only', async () => {
  const { card, field, click, read, editor, remove } = await openCard(EDIT_CARD);
  const readPicked = () => editor.locator('[aria-current]').innerText();

  try {
    await card.getByText('first').dblclick();
    await page.keyboard.type('ready');
    await card.getByText('ready').waitFor();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Alt+ArrowDown');
    expect(await readPicked()).toMatch(/ready/);
    await page.keyboard.press('ArrowUp');
    expect(await readPicked()).toMatch(/Total/);
    await page.keyboard.press('Delete');
    await waitFor(async () => expect(await card.getByText('Total').count()).toBe(0));

    await page.keyboard.press('Control+z');
    await card.getByText('Total').waitFor();
    await page.keyboard.press('Control+Shift+z');
    await waitFor(async () => expect(await card.getByText('Total').count()).toBe(0));
    await click('Undo');
    // A Thai keyboard gives another letter for the same key.
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ห', code: 'KeyS', ctrlKey: true })),
    );
    await editor.getByText('Saved in').waitFor();
    expect((await read()).indexOf('Total')).toBeLessThan((await read()).indexOf('ready'));

    await card.getByText('ready').click();
    await page.keyboard.press('Escape');
    expect(await readPicked()).toBe('Body');
    await editor.locator('[role="none"]').click({ position: { x: 5, y: 5 } });
    expect(await readPicked()).toBe('Bubble');
    expect(await field('Size').count()).toBe(1);
  } finally {
    await remove();
  }
});

it('keeps the open card and chat in the address', async () => {
  const { card, editor, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').waitFor();
    await waitFor(async () =>
      expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('editCard'),
    );
    await page.reload();
    await card.getByText('first').waitFor();

    await page.goBack();
    const button = page.getByRole('button', { name: 'Edit editCard' });
    await button.waitFor();
    await page.goForward();
    await editor.getByRole('button', { name: 'All cards' }).click();
    await waitFor(async () =>
      expect(await button.evaluate((item) => item === document.activeElement)).toBe(true),
    );

    const staff = person(/^Staff/).last();
    await staff.click();
    const heading = page.locator('#room');
    const name = await heading.innerText();
    expect(name).toMatch(/^Staff/);
    await page.reload();
    await waitFor(async () => expect(await heading.innerText()).toBe(name));
    await page.goBack();
    await button.waitFor();
  } finally {
    await remove();
  }
});

it('shows the fields of a new part, and one panel on a narrow screen', async () => {
  const { card, field, click, editor, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await click('Add button');
    await waitFor(async () =>
      expect(await field('Label').evaluate((item) => item === document.activeElement)).toBe(true),
    );
    await page.keyboard.type('Go');
    expect(await field('Label').inputValue()).toBe('Go');

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await editor.getByRole('heading', { name: 'Parts' }).isVisible()).toBe(false);
    await click('Parts');
    expect(await field('Label').isVisible()).toBe(false);
    await click('Text first');
    expect(await field('Text').inputValue()).toBe('first');
    expect(await field('Text').isVisible()).toBe(true);
  } finally {
    await remove();
  }
});

it('says where a new part goes, and checks a color before it saves', async () => {
  const { card, click, editor, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await click('Add box');
    await card.getByText('Right').click();
    await click('Add button');
    const box = await card.getByText('Right').boundingBox();
    const button = await card.getByText('Button').boundingBox();
    expect(button?.y).toBeGreaterThan(box?.y ?? Infinity);

    await card.getByText('Right').click();
    await click('Beside it');
    await click('Add text');
    const added = await card.getByText('Text', { exact: true }).boundingBox();
    expect(Math.abs((added?.y ?? 0) - (box?.y ?? 0))).toBeLessThan(3);

    await editor.getByLabel('Color', { exact: true }).fill('red');
    await editor.getByLabel('Color', { exact: true }).blur();
    await editor.getByText('LINE takes a color such as #0B7A3B.').waitFor();
    await click('Green');
    const color = editor.getByLabel('Color', { exact: true });
    expect(await color.inputValue()).toBe('#0B7A3B');

    await editor.getByLabel('Another color for Color').click();
    const saturation = editor.getByLabel('Saturation');
    await saturation.fill('0');
    expect(await color.inputValue()).toBe('#424242');
    await saturation.fill('84');
    // The hue is still green.
    expect(await color.inputValue()).toBe('#0B7A3B');
  } finally {
    await remove();
  }
});

it('keeps the edits of a card while the page shows a chat', async () => {
  const { card, field, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await field('Text').fill('later');
    await person(/Customer/).click();
    await page.getByRole('button', { name: 'Cards' }).click();
    const item = page.getByRole('figure', { name: 'editCard' });
    await item.getByText('Not saved').waitFor();
    await item.getByText('later').waitFor();
    await page.getByRole('button', { name: 'Edit editCard' }).click();

    await card.getByText('later').waitFor();
    expect(await card.getByText('first').count()).toBe(0);
  } finally {
    await remove();
  }
});

it('shows the file when it changes under the edits', async () => {
  const { card, field, click, write, editor, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await field('Text').fill('mine');
    await write(EDIT_CARD.replace('first', 'theirs'));
    await editor.getByText('The file changed after you started').waitFor();
    await card.getByText('theirs').waitFor();
    expect(await editor.getByRole('button', { name: 'Save' }).isDisabled()).toBe(true);

    await click('Drop my edits');
    expect(await editor.getByText('The file changed').count()).toBe(0);
  } finally {
    await remove();
  }
});

it('says why it cannot save a card', async () => {
  const { card, field, click, read, editor, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    await field('Text').fill('{{class}}');
    await click('Save');
    await editor.getByText('"class" cannot be the name of a value.').waitFor();
    expect(await read()).toBe(EDIT_CARD);
  } finally {
    await remove();
  }
});

it('only shows a card that has a condition', async () => {
  const { card, field, editor, remove } = await openCard(
    EDIT_CARD.replace("'first'", "total ? 'first' : 'none'"),
  );

  try {
    await editor.getByText('You can only look at this card.').waitFor();
    await card.getByText('first').click();
    expect(await field('Text').isDisabled()).toBe(true);
  } finally {
    await remove();
  }
});

it('says when the server is gone', async () => {
  await page.route('**/sandbox/events', (route) => route.abort());
  await page.reload();

  await waitFor(async () =>
    expect(await page.getByRole('banner').innerText()).toContain('Not connected'),
  );
});

// Keeps the name of each property that moves in the elements of `selector`.
async function watchMotion(selector: string) {
  const seen = await page.evaluateHandle((wanted) => {
    const names: string[] = [];
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (target instanceof Element && target.matches(wanted)) {
        names.push(propertyName);
      }
    });

    return names;
  }, selector);

  return () => seen.jsonValue();
}

const readTop = async (part: Locator) => (await part.boundingBox())?.y ?? 0;
const readStart = async (part: Locator) => (await part.boundingBox())?.x ?? 0;

it('slides the block of a choice, and keeps the choices in place', async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const log = page.getByRole('region', { name: 'What happened' });
  const block = log.locator('[data-block]');
  const choice = (name: RegExp) => log.getByRole('button', { name });
  const failed = choice(/^Failed/);
  const before = await readStart(failed);
  const readMotion = await watchMotion('[data-block]');
  // The block stands on a whole pixel, and a button can start between two.
  const isBehind = async (part: Locator) =>
    Math.abs((await readStart(block)) - (await readStart(part))) < 1;

  expect(await isBehind(choice(/^All/))).toBe(true);
  await failed.click();
  await waitFor(async () => expect(await isBehind(failed)).toBe(true));
  await waitFor(async () => expect(await readStart(failed)).toBe(before));
  expect(await readMotion()).toContain('translate');
});

it('moves the line to another part, but not while someone types', async () => {
  const { card, editor, remove } = await openCard(EDIT_CARD);
  const line = editor.locator('[data-frame="picked"]');
  const text = card.locator('[data-path="/body/contents/1"]');

  try {
    await line.waitFor();
    const readMotion = await watchMotion('[data-frame]');
    await text.click();
    await waitFor(async () =>
      expect(await readTop(line)).toBeCloseTo((await readTop(text)) - 4, 0),
    );
    expect(await readMotion()).toContain('top');

    await editor.getByLabel('Text', { exact: true }).fill('one\ntwo\nthree');
    await card.getByText('three').waitFor();
    const count = (await readMotion()).length;
    await editor.getByLabel('Text', { exact: true }).fill('one');
    await card.getByText('three').waitFor({ state: 'detached' });
    expect(await readMotion()).toHaveLength(count);
  } finally {
    await remove();
  }
});

it('says that the code is copied, then is ready to copy again', async () => {
  const { editor, remove } = await openCard(EDIT_CARD);
  const copy = editor.getByRole('button', { name: /^Cop/ });

  try {
    await page.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async () => undefined },
      }),
    );
    const before = await copy.boundingBox();
    await copy.click();
    await editor.getByRole('button', { name: 'Copied' }).waitFor();
    await waitFor(async () => expect(await copy.boundingBox()).toEqual(before));
    await editor.getByRole('button', { name: 'Copy', exact: true }).waitFor();
  } finally {
    await remove();
  }
});

it('keeps the colors but not the moves for someone who wants less motion', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  const log = page.getByRole('region', { name: 'What happened' });
  const readMotion = await watchMotion('button, [data-block]');

  await log.getByRole('button', { name: /^Failed/ }).click();
  await waitFor(async () => expect(await readMotion()).toContain('color'));
  const moves = (await readMotion()).filter((name) =>
    ['translate', 'scale', 'width'].includes(name),
  );
  expect(moves).toEqual([]);
});

// Says ping, and waits for its calls. A call shows when it ends, which can be after its message.
async function sayPing() {
  const turns = page.getByRole('region', { name: 'What happened' }).locator('[data-live] > li');
  const turn = turns.first();
  await page.locator('[role="log"] [data-live]').waitFor();
  const count = await turns.count();
  await say('ping');
  await waitFor(async () => expect(await turns.count()).toBe(count + 1));
  await turn.locator('details', { hasText: 'Reply' }).waitFor();

  return turn;
}

it('fades in a new message and its calls, but not the earlier ones', async () => {
  // The page says which elements of a list move, also while it loads.
  await page.addInitScript(() => {
    const moved: string[] = [];
    Object.assign(window, { moved });
    document.addEventListener('transitionrun', ({ target, propertyName }) => {
      if (target instanceof HTMLLIElement && propertyName === 'opacity') {
        moved.push(target.innerText);
      }
    });
  });
  const readMoved = () => page.evaluate(() => (window as unknown as { moved: string[] }).moved);
  const waitForReady = () => page.locator('[role="log"] [data-live]').waitFor();

  await page.setViewportSize({ width: 1280, height: 800 });
  await sayPing();
  await page.reload();
  await message('pong').waitFor();
  await waitForReady();
  expect(await readMoved()).toEqual([]);

  await say('ping');
  await waitFor(async () => {
    const moved = await readMoved();
    expect(moved.some((text) => text.includes('pong') && !text.includes('Reply'))).toBe(true);
    expect(moved.some((text) => text.includes('Reply'))).toBe(true);
  });

  const count = (await readMoved()).length;
  await person(/Staff|…/)
    .first()
    .click();
  await message('pong').waitFor({ state: 'detached' });
  await waitForReady();
  await person(/Customer/).click();
  await message('pong').waitFor();
  await waitForReady();
  expect(await readMoved()).toHaveLength(count);
});

it('opens and closes the data of a call and the colors with a move', async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const turn = await sayPing();
  const summary = turn.locator('summary').first();
  const sent = turn.getByText('Sent', { exact: true });
  // The browser sends no event for this move, and one frame is too short to look at.
  const readData = () =>
    summary.evaluate(({ parentElement }) => {
      const { opacity, transitionProperty } = getComputedStyle(
        parentElement ?? document.body,
        '::details-content',
      );

      return { opacity, transitionProperty };
    });
  const transitionProperty = 'block-size, opacity, content-visibility';

  expect(await readData()).toEqual({ opacity: '0', transitionProperty });
  await summary.click();
  await sent.waitFor();
  await waitFor(async () => expect(await readData()).toEqual({ opacity: '1', transitionProperty }));
  await summary.click();
  await sent.waitFor({ state: 'hidden' });

  const { card, editor, click, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    const hue = editor.getByLabel('Hue');
    expect(await hue.isVisible()).toBe(false);
    await click('Another color for Color');
    await hue.waitFor();
    await click('Another color for Color');
    await hue.waitFor({ state: 'hidden' });
  } finally {
    await remove();
  }
});

it('slides the parts that change places, and nothing while someone types', async () => {
  const { card, editor, click, field, remove } = await openCard(EDIT_CARD);

  try {
    await card.getByText('first').click();
    const seen = await page.evaluateHandle(() => {
      const known = new Set<Animation>();
      const names: string[] = [];

      function look() {
        for (const move of document.getAnimations()) {
          const row = move.effect instanceof KeyframeEffect ? move.effect.target : null;

          if (row instanceof HTMLLIElement && !known.has(move)) {
            known.add(move);
            names.push(row.innerText.replace('\n', ' '));
          }
        }

        requestAnimationFrame(look);
      }

      look();

      return names;
    });

    await field('Text').fill('ready');
    await card.getByText('ready').waitFor();
    expect(await seen.jsonValue()).toEqual([]);
    await click('Move down');
    await waitFor(async () =>
      expect(await seen.jsonValue()).toEqual(['Text Total {{total}}', 'Text ready']),
    );
    await click('Add line');
    await waitFor(async () => expect((await seen.jsonValue()).slice(2)).toEqual(['Line']));
    await editor.getByRole('button', { name: 'All cards' }).click();
  } finally {
    await remove();
  }
});

it('fades between the cards, a card and the chat', async () => {
  await page.locator('main[data-ready]').waitFor();
  const readMotion = await watchMotion('main > section');
  const { remove } = await openCard(EDIT_CARD);

  try {
    // The list, then the card.
    await waitFor(async () => expect(await readMotion()).toEqual(['opacity', 'opacity']));
  } finally {
    await remove();
  }
});

const RELOADS = [1440, 390].flatMap((width) =>
  ['chat', 'calls', 'cards', 'cards/order.ts/orderCard'].map((route) => ({ width, route })),
);

// Safari does not measure this. The tests above leave failed messages and more than two chats.
it.skipIf(engine === webkit).each(RELOADS)(
  'keeps $route in its place at $width while it loads again',
  async ({ width, route }) => {
    await say('order');
    await message('Which size?').waitFor();
    await page.addInitScript(() => {
      const shifts: string[] = [];

      Object.assign(window, { shifts });
      new PerformanceObserver((list) => {
        const entries = list.getEntries() as unknown as { sources: { node?: Element }[] }[];
        const nodes = entries.flatMap(({ sources }) => sources.map(({ node }) => node));
        shifts.push(...nodes.map((node) => node?.outerHTML?.slice(0, 80) ?? 'gone'));
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto(bot.findUrl(`/sandbox#/${route}`));
    await page.reload();
    await page.locator('main[data-ready]').waitFor();
    await page.waitForTimeout(300);

    expect(await page.evaluate(() => (window as unknown as { shifts: string[] }).shifts)).toEqual(
      [],
    );
  },
);
