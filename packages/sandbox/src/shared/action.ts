export type Action = {
  type: string;
  label?: string;
  text?: string;
  data?: string;
  displayText?: string;
  uri?: string;
  clipboardText?: string;
};

// The links that LINE takes.
export const LINK = /^(https?|line|tel|mailto):/i;

// What a person sends, and the text that the chat shows for it.
export function readTap({ type, text, data, displayText }: Action) {
  switch (type) {
    case 'message':
      return { shown: text, content: { type: 'message', text: text ?? '' } as const };
    case 'postback':
      return {
        shown: displayText ?? text,
        content: { type: 'postback', data: data ?? '' } as const,
      };
    default:
      return null;
  }
}
