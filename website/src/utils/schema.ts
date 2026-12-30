type Place = { name: string; path: string };

/** Writes data for a script tag. A `<` in a text cannot close the tag. */
export const writeData = (data: object) => JSON.stringify(data).replaceAll('<', String.raw`\u003c`);

/** The way from the home page to a page, which a search result can show. */
export const writeTrail = (places: Place[], site: URL | undefined) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: places.map(({ name, path }, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item: new URL(path, site),
  })),
});
