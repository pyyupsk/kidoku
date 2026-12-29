import { IconCheck, IconCopy } from '@tabler/icons-preact';
import { useEffect, useState } from 'preact/hooks';

import { Button } from '#components/ui/button';
import { cn } from '#page/utils/cn';
import { type Card, type CardMessage, listNames } from '#shared/card';

const GLYPH =
  'col-start-1 row-start-1 transition duration-200 ease-out motion-reduce:transition-opacity';

const HIDDEN = 'scale-50 opacity-0';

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

  useEffect(() => {
    const timer = setTimeout(() => setCopied(undefined), 2000);

    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(code);
  }

  // The longer word is there unseen, so the button does not grow.
  return (
    <section class="flex items-center justify-between gap-4" aria-labelledby="use">
      <h3 id="use" class="text-xs font-medium text-muted">
        Use it in your bot
      </h3>
      <pre class="hidden min-w-0 flex-1 overflow-x-auto font-mono text-xs/relaxed lg:block">
        <code>{lines.join('\n')}</code>
      </pre>
      <Button onClick={() => void copy()}>
        <span class="grid" aria-hidden="true">
          <IconCopy class={cn(GLYPH, isCopied && HIDDEN)} size={16} />
          <IconCheck class={cn(GLYPH, !isCopied && HIDDEN)} size={16} />
        </span>
        <span class="grid text-start">
          <span class="col-start-1 row-start-1" aria-live="polite">
            {isCopied ? 'Copied' : 'Copy'}
          </span>
          <span class="invisible col-start-1 row-start-1" aria-hidden="true">
            Copied
          </span>
        </span>
      </Button>
    </section>
  );
}
