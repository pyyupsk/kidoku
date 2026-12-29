type Section = {
  title: string;
  url: string;
  excerpt: string;
  weighted_locations: { weight: number }[];
};

type Page = { meta: { title: string }; sub_results: Section[] };

type Pagefind = {
  init: () => Promise<void>;
  debouncedSearch: (text: string) => Promise<{
    results: { data: () => Promise<Page> }[];
  } | null>;
};

const PATH = '/pagefind/pagefind.js'; // `pagefind` writes it after the build, so `astro dev` has none
const HINT = 'Write a word, such as "group" or "429".';

let library: Promise<Pagefind> | undefined;

async function load() {
  const pagefind = (await import(/* @vite-ignore */ PATH)) as Pagefind;
  await pagefind.init();

  return pagefind;
}

function find<K extends keyof HTMLElementTagNameMap>(root: ParentNode, tag: K, name = '') {
  const element = root.querySelector<HTMLElementTagNameMap[K]>(name ? `${tag}[data-${name}]` : tag);

  if (!element) {
    throw new Error(`The search has no <${tag}> ${name}.`);
  }

  return element;
}

// A match in a heading weighs more than one in the text.
const weigh = ({ weighted_locations: matches }: Section) =>
  matches.reduce((sum, { weight }) => sum + weight, 0);

// The two best sections of a page.
const pickSections = (page: Page) =>
  page.sub_results
    .toSorted((a, b) => weigh(b) - weigh(a))
    .slice(0, 2)
    .map((section) => ({ section, page: page.meta.title }));

function count(results: number, text: string) {
  if (results === 0) {
    return `Nothing has "${text}". Try another word.`;
  }

  return results === 1 ? '1 result' : `${results} results`;
}

/** Searches the docs in `dialog`, which `buttons`, "/" and Ctrl+K open. */
export function search(dialog: HTMLDialogElement, buttons: HTMLElement[]) {
  const input = find(dialog, 'input');
  const status = find(dialog, 'output');
  const list = find(dialog, 'ul');
  const row = find(dialog, 'template');

  function draw({ section, page }: { section: Section; page: string }) {
    const item = row.content.cloneNode(true) as DocumentFragment;

    find(item, 'a').href = section.url;
    find(item, 'span', 'title').textContent = section.title;
    find(item, 'span', 'page').textContent = section.title === page ? '' : page;
    find(item, 'span', 'text').innerHTML = section.excerpt; // our own text, which pagefind escapes

    return item;
  }

  async function handleInput() {
    const text = input.value.trim();

    if (!text) {
      list.replaceChildren();
      status.textContent = HINT;

      return;
    }

    try {
      library ??= load();
      const found = await (await library).debouncedSearch(text);
      const pages = await Promise.all((found?.results ?? []).slice(0, 8).map(({ data }) => data()));

      // A newer text has its own search.
      if (!found || text !== input.value.trim()) {
        return;
      }

      const sections = pages.flatMap(pickSections);
      list.replaceChildren(...sections.map(draw));
      list.scrollTop = 0;
      status.textContent = count(sections.length, text);
    } catch {
      library = undefined;
      list.replaceChildren();
      status.textContent = 'The search did not load. Write again to try it once more.';
    }
  }

  function open() {
    if (!dialog.open) {
      dialog.showModal();
      input.select();
    }
  }

  function handleKeys(event: KeyboardEvent) {
    const links = [...list.querySelectorAll('a')];
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      links[index + 1]?.focus();
    } else if (event.key === 'ArrowUp' && index !== -1) {
      event.preventDefault();
      (links[index - 1] ?? input).focus();
    } else if (event.key === 'Enter' && document.activeElement === input) {
      links[0]?.click();
    }
  }

  buttons.forEach((button) => {
    button.addEventListener('click', open);
  });
  document.addEventListener('keydown', (event) => {
    const isWriting = (event.target as Element).matches('input, textarea, select');
    const isSlash = event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;
    const isShortcut = event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey);

    if (isShortcut || (isSlash && !isWriting)) {
      event.preventDefault();
      open();
    }
  });
  input.addEventListener('input', () => void handleInput());
  dialog.addEventListener('keydown', handleKeys);
  dialog.addEventListener('click', (event) => {
    const target = event.target as Element;

    // A click beside the box has the dialog itself as its target.
    if (target === dialog || target.closest('a, [data-close]')) {
      dialog.close();
    }
  });
}
