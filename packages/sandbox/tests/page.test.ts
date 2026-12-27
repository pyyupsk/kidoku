import { type Browser, chromium, type Page } from 'playwright';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { startBot } from './server';

let bot: Awaited<ReturnType<typeof startBot>>;
let browser: Browser;
let page: Page;

beforeAll(async () => {
  [bot, browser] = await Promise.all([startBot(), chromium.launch()]);
});

afterAll(async () => {
  await browser.close();
  await bot.stop();
});

beforeEach(async () => {
  page = await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.goto(bot.findUrl('/sandbox'));
  await page.getByText('Connected', { exact: true }).waitFor();

  return () => page.close();
});

const chat = () => page.getByRole('log');
const message = (text: string) => chat().getByText(text, { exact: true }).last();
const person = (name: RegExp) => page.getByRole('navigation').getByRole('button', { name });

async function say(text: string) {
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
}

// This test is first, because the others share its customer.
it('asks for a first message, then shows the answer', async () => {
  await chat().getByText('Say something to your bot.').waitFor();

  await say('ping');

  await message('pong').waitFor();
  expect(await chat().getByText('Say something to your bot.').count()).toBe(0);
  expect(await page.getByRole('textbox', { name: 'Message' }).inputValue()).toBe('');
});

it('says that a message waits for an answer', async () => {
  await say('silent');
  await page.getByText('Waiting for an answer').waitFor();

  await say('ping');
  await vi.waitFor(async () =>
    expect(await page.getByText('Waiting for an answer').count()).toBe(0),
  );
});

it('sends a quick reply once and then hides it', async () => {
  await say('order');
  await page.getByRole('button', { name: 'S', exact: true }).click();

  await message('Size S').waitFor();
  expect(await page.getByRole('button', { name: 'S', exact: true }).count()).toBe(0);
});

it('counts the new messages of the staff and answers their card with the keyboard', async () => {
  await say('person');
  await person(/Staff.*1 new/).click();

  await page.getByRole('button', { name: 'Start the bot' }).press('Enter');

  await message('The bot answers this customer again.').waitFor();
  expect(await person(/new/).count()).toBe(0);
});

it('opens the link of a button in a new tab', async () => {
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'shop' }));
  await say('site');
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open' }).last().click();

  await vi.waitFor(async () => expect((await popup).url()).toBe('https://example.com/shop'));
});

it('keeps the focus on a person when a message arrives', async () => {
  await say('later');
  await person(/Customer/).focus();
  await person(/ther.*new/).waitFor();

  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Customer');
});

it('says when the server is gone', async () => {
  await page.route('**/sandbox/events', (route) => route.abort());
  await page.reload();

  await vi.waitFor(async () =>
    expect(await page.getByRole('banner').innerText()).toContain('Not connected'),
  );
});
