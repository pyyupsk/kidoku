export const writePath = (id: string) => (id === 'index' ? '/docs/' : `/docs/${id}/`);

export const writeFile = (id: string) => `/docs/${id}.md`;
