import { Hono } from 'hono';
import { action, Bot, buttons, choices, image } from 'kidoku';
import { handoff } from 'kidoku/handoff';

const buy = action('buy/:item/:size');

const orders = new Bot<Env>()
  .text('สั่ง :item', ({ params: { item } }) =>
    choices(`${item} ไซซ์ไหนครับ`, { S: buy({ item, size: 'S' }), M: buy({ item, size: 'M' }) }),
  )
  .text(/^#(?<id>\d+)$/, ({ params }) => `กำลังเช็กออเดอร์ ${params.id} ครับ`)
  .postback(buy, ({ params }) => `รับ ${params.item} ไซซ์ ${params.size} แล้วครับ`);

const staff = new Bot<Env>()
  .use(({ event }, next) => (event.source?.userId === 'U-staff' ? next() : 'เฉพาะพนักงานครับ'))
  .text('ยอดขาย', 'วันนี้ขายได้ 12 ตัว');

const person = handoff<Env>({
  staff: (env) => env.STAFF_GROUP,
  texts: {
    wait: 'รอสักครู่นะครับ พนักงานกำลังมา',
    unreachable: 'ขออภัยครับ ตอนนี้ติดต่อพนักงานไม่ได้',
    label: 'ขอคุยกับพนักงาน',
    message: 'ลูกค้าพิมพ์ว่า',
    note: 'บอทหยุดตอบแชทนี้ 30 นาที คุยเสร็จแล้วกดเปิดบอท',
    resumeButton: 'เปิดบอท',
    pauseButton: 'หยุดบอทต่อ',
    resumed: 'เปิดบอทแล้วครับ',
    paused: 'หยุดบอทต่ออีก 30 นาทีครับ',
  },
});

const bot = new Bot<Env>({ plugins: [person] })
  .follow('ขอบคุณที่เพิ่มเพื่อนครับ')
  .text('chat id', ({ chat }) => chat.id) // write this in the group of your staff to get STAFF_GROUP
  .text('ping', 'pong')
  .text('เมนู', ['เมนูวันนี้ครับ', image('https://example.com/menu.jpg')])
  .text('ขอบคุณ', null)
  .text('ติดต่อ', buttons('ติดต่อร้าน', { โทร: 'tel:021234567', เว็บ: 'https://example.com' }))
  .text('ขอคุยกับคน', person.start)
  .on('sticker', 'น่ารักครับ')
  .on('image', ({ event }) => `ได้รับรูป ${event.message.id} แล้วครับ`)
  .route(orders)
  .route(staff)
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
