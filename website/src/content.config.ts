import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { defineCollection } from 'astro:content';

const docs = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/docs' }),
  schema: z.object({
    title: z.string(),
    search: z.string(), // the title in a search result, which has no menu around it
    description: z.string(),
  }),
});

export const collections = { docs };
