import { Bot } from 'kidoku';

// Only `tsc` reads this file. Each line marked as an error must stay one.
export const bot = new Bot()
  .text('สั่ง :countชิ้น :size_2', ({ params }) => params.count + params.size_2)
  // @ts-expect-error the pattern has no such name
  .text('สั่ง :item', ({ params }) => params.size)
  // @ts-expect-error a time is not a name
  .text('เปิด 10:30', ({ params }) => params['30'])
  // @ts-expect-error the handler returns nothing
  .text('ping', () => {})
  // @ts-expect-error a handler without a pattern has no names
  .text(({ params }) => params.item)
  // @ts-expect-error the answer is missing
  .text('ping');
