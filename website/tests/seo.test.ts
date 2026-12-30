import { existsSync, readdirSync, readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

const SITE = 'https://kidoku.fasu.dev';
const DOCS = readdirSync('src/content/docs').map((file) => {
  const id = file.replace('.md', '');

  return id === 'index' ? '/docs/' : `/docs/${id}/`;
});
const PAGES = ['/', ...DOCS];

const read = (path: string) => readFileSync(`dist/${path}`, 'utf8');
const readPage = (path: string) => read(`${path}index.html`);

const readData = (html: string) =>
  JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/s.exec(html)?.[1] ?? 'null');

it('tells search engines the one address of each page', () => {
  const addresses = PAGES.map((path) => {
    const html = readPage(path);

    return [
      /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1],
      /<meta property="og:url" content="([^"]+)"/.exec(html)?.[1],
    ];
  });

  expect(addresses).toEqual(PAGES.map((path) => [SITE + path, SITE + path]));
});

it('has a picture for a shared link', () => {
  const pictures = PAGES.map(
    (path) => /<meta property="og:image" content="([^"]+)"/.exec(readPage(path))?.[1] ?? '',
  );

  expect(pictures.filter((url) => !url.startsWith(`${SITE}/`))).toEqual([]);
  expect(pictures.filter((url) => !existsSync(`dist${url.slice(SITE.length)}`))).toEqual([]);
});

it('lists the pages for search engines, without the sandbox and the 404 page', () => {
  expect(read('robots.txt')).toBe(
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap-index.xml\n`,
  );
  expect(read('sitemap-index.xml')).toContain(`<loc>${SITE}/sitemap-0.xml</loc>`);

  const list = [...read('sitemap-0.xml').matchAll(/<loc>(.+?)<\/loc>/g)].map(([, url = '']) => url);

  expect(list.toSorted()).toEqual(PAGES.map((path) => SITE + path).toSorted());
});

it('says what the site is, and where a page of the docs is', () => {
  expect(readData(readPage('/'))).toMatchObject({
    '@graph': [
      { '@type': 'WebSite', name: 'kidoku', url: `${SITE}/` },
      { '@type': 'SoftwareSourceCode', programmingLanguage: 'TypeScript' },
    ],
  });

  const readTrail = (path: string) =>
    readData(readPage(path)).itemListElement.map(
      ({ position, name, item }: Record<string, unknown>) => [position, name, item],
    );

  expect(readTrail('/docs/routes/')).toEqual([
    [1, 'kidoku', `${SITE}/`],
    [2, 'Docs', `${SITE}/docs/`],
    [3, 'Routes', `${SITE}/docs/routes/`],
  ]);
  expect(readTrail('/docs/')).toHaveLength(2);
});

it('keeps the 404 page out of search', () => {
  const html = read('404.html');

  expect(html).toContain('<meta name="robots" content="noindex"');
  expect(html).not.toContain('rel="canonical"');
  expect(html).toContain('href="/docs/"');
});

it('says in each title and description that the page is about LINE', () => {
  const texts = DOCS.map((path) => {
    const html = readPage(path);

    return {
      title: /<title>([^<]+)<\/title>/.exec(html)?.[1] ?? '',
      description: /<meta name="description" content="([^"]+)"/.exec(html)?.[1] ?? '',
    };
  });

  expect(new Set(texts.map(({ title }) => title)).size).toBe(DOCS.length);
  expect(texts.filter(({ title }) => !title.includes('LINE') || title.length > 60)).toEqual([]);
  expect(texts.filter(({ description }) => !description.includes('LINE'))).toEqual([]);
});

it('starts the headings of a page with its name', () => {
  const first = DOCS.map((path) => /<h[1-6]/.exec(readPage(path))?.[0]);

  expect(new Set(first)).toEqual(new Set(['<h1']));
});

it('keeps the types of the samples out of the text of a page', () => {
  const text = readPage('/docs/routes/').replaceAll(/<script[^>]*>.*?<\/script>/gs, '');

  expect(text).not.toContain('(method)');
});

it('sends search engines from each Markdown file to its page', () => {
  const links = [...read('_headers').matchAll(/Link: <([^>]+)>; rel="canonical"/g)];

  expect(links.map(([, url]) => url)).toEqual([`${SITE}/docs/:page/`, `${SITE}/docs/`]);
});

it('tells browsers that the text files are UTF-8', () => {
  const headers = read('_headers');

  expect(headers).toMatch(/^\/docs\/:page\.md\n {2}Content-Type: text\/markdown; charset=utf-8$/m);
  expect(headers).toMatch(/^\/\*\.txt\n {2}Content-Type: text\/plain; charset=utf-8$/m);
});
