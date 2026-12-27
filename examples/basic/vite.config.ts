import { cloudflare } from '@cloudflare/vite-plugin';
import { sandbox } from '@kidoku/sandbox';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [cloudflare(), sandbox()] });
