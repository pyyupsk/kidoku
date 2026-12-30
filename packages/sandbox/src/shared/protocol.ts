import type { Action } from './action';
import type { Call } from './call';
import type { Card, Edit } from './card';
import type { ChatMessage, Place, Sticker } from './message';
import type { Problem } from './problem';

export type People = { customer: string; group: string };

// What the server keeps, and sends again to a page that opens later.
export type Entry =
  | { name: 'message'; data: ChatMessage }
  | { name: 'call'; data: Call }
  | { name: 'problem'; data: { problem: Problem } };

// What the server sends to the page. Everything before `ready` is from earlier.
export type ServerEvent =
  | Entry
  | { name: 'people'; data: People }
  | { name: 'ready'; data: object }
  | { name: 'cards'; data: Card[] };

export type Sent = { text: string } | { action: Action } | { message: Sticker | Place };

export type SaveRequest = { file: string; name: string; version?: string; edits: Edit[] };

// What the page sends to the server as JSON.
export type Requests = {
  messages: { chat: string } & Sent;
  follow: object;
  problem: { problem: Problem };
  cards: SaveRequest;
  'cards/new': { name: string };
};
