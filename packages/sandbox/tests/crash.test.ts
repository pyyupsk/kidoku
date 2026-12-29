import { expect, it } from 'vitest';

import { readCrash } from '#server/webhook';

it('reads why the code of the bot does not run', () => {
  const page = `<script type="module">
    const error = {"message":"Failed to load url ./nothing.\\nDoes the file exist?","stack":"    at \\u003canonymous>"}
    try {`;

  expect(readCrash(page)).toBe('Failed to load url ./nothing.\nDoes the file exist?');
  expect(readCrash('Invalid signature')).toBeUndefined();
  expect(readCrash('const error = 1')).toBeUndefined();
});
