import { IconCheck, IconCopy } from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import { type Card, type CardMessage, listNames } from '#shared/card';

import { SMALL_BUTTON } from './add-part';

// The code that someone writes in the bot to send this card.
function printUse({ file, name, values }: Card, message: CardMessage) {
  const names = [...new Set([...(values ?? []), ...listNames(message)])];
  const given = names.length > 0 ? `{ ${names.join(', ')} }` : '';

  return [
    `import { ${name} } from '../cards/${file.replace(/\.[jt]sx?$/, '')}';`,
    values ? `${name}(${given})` : name,
  ];
}

export function CardUse({ card, message }: Readonly<{ card: Card; message: CardMessage }>) {
  const lines = printUse(card, message);
  const code = lines.join('\n\n');
  const [copied, setCopied] = useState<string>();
  const isCopied = copied === code;

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(code);
  }

  return (
    <section class="flex items-center justify-between gap-4" aria-labelledby="use">
      <h3 id="use" class="text-xs font-medium text-muted">
        Use it in your bot
      </h3>
      <pre class="hidden min-w-0 flex-1 overflow-x-auto font-mono text-xs/relaxed lg:block">
        <code>{lines.join('\n')}</code>
      </pre>
      <button type="button" class={SMALL_BUTTON} onClick={() => void copy()}>
        {isCopied ? (
          <IconCheck size={16} aria-hidden="true" />
        ) : (
          <IconCopy size={16} aria-hidden="true" />
        )}
        <span aria-live="polite">{isCopied ? 'Copied' : 'Copy'}</span>
      </button>
    </section>
  );
}
