import { type Call, isFailed } from '#shared/call';
import type { Card } from '#shared/card';
import { isPerson } from '#shared/event';
import type { ChatMessage } from '#shared/message';
import type { Problem } from '#shared/problem';
import type { People, ServerEvent } from '#shared/protocol';

import { nameCard } from './draft';

export type State = People & {
  current: string;
  messages: ChatMessage[];
  calls: Call[];
  problem: Problem;
  unread: Record<string, number>;
  cards?: Card[];
  // The earlier messages are all here.
  isReady: boolean;
};

export type Change =
  | ServerEvent
  | { name: 'card'; data: Card }
  | { name: 'open'; data: string }
  | { name: 'hideQuickReply' };

export const empty: State = {
  customer: '',
  group: '',
  current: '',
  messages: [],
  calls: [],
  problem: 'none',
  unread: {},
  isReady: false,
};

// The empty group leaves the list when the bot writes to another one.
export function listChats({ customer, group, messages }: State) {
  const others = new Set(messages.map(({ chat }) => chat));
  others.delete(customer);

  return [customer, ...(others.size > 0 ? others : [group])];
}

export function nameChat(state: State, chat: string) {
  if (chat === state.customer) {
    return 'Customer';
  }

  const name = isPerson(chat) ? 'Person' : 'Staff';

  return listChats(state).length > 2 ? `${name} …${chat.slice(-4)}` : name;
}

// The last message of the bot to the open chat, when LINE did not take it.
export function findFailure({ calls, messages, current }: State) {
  const last = messages.findLast(({ chat }) => chat === current);
  const call = calls.findLast(
    ({ kind, chat }) => chat === current && (kind === 'reply' || kind === 'push'),
  );

  return call && isFailed(call) && call.time > (last?.time ?? 0) ? call : undefined;
}

function open(state: State, chat: string): State {
  return { ...state, current: chat, unread: { ...state.unread, [chat]: 0 } };
}

function addMessage(state: State, message: ChatMessage): State {
  const { chat } = message;
  const added = { ...state, messages: [...state.messages, message] };

  if (chat === state.current || !listChats(added).includes(state.current)) {
    return open(added, chat);
  }

  return { ...added, unread: { ...state.unread, [chat]: (state.unread[chat] ?? 0) + 1 } };
}

export function reduce(state: State, change: Change): State {
  switch (change.name) {
    case 'people': {
      const { customer, group } = change.data;
      const current = customer === state.customer ? state.current : customer;

      return { ...empty, customer, group, current, cards: state.cards };
    }
    case 'ready':
      return { ...state, isReady: true };
    case 'message':
      return addMessage(state, change.data);
    case 'call':
      // A call shows when it ends, so a slow webhook can come after its answer.
      return { ...state, calls: [...state.calls, change.data].toSorted((a, b) => a.time - b.time) };
    case 'problem':
      return { ...state, problem: change.data.problem };
    case 'cards':
      return { ...state, cards: change.data };
    case 'card':
      return {
        ...state,
        cards: state.cards?.map((card) =>
          nameCard(card) === nameCard(change.data) ? change.data : card,
        ),
      };
    case 'open':
      return open(state, change.data);
    case 'hideQuickReply':
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.chat === state.current ? { ...message, quickReply: undefined } : message,
        ),
      };
  }
}
