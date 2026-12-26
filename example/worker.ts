import { Hono } from 'hono';
import { Bot, buttons, choices, image } from 'kidoku';

const orders = new Bot<Env>()
  .text('สั่ง :item', ({ params }) => {
    const item = params.item.replaceAll('/', '%2F');

    return choices(`${params.item} ไซซ์ไหนครับ`, { S: `buy/${item}/S`, M: `buy/${item}/M` });
  })
  .text(/^#(?<id>\d+)$/, ({ params }) => `กำลังเช็กออเดอร์ ${params.id} ครับ`)
  .postback('buy/:item/:size', ({ params }) => `รับ ${params.item} ไซซ์ ${params.size} แล้วครับ`);

const staff = new Bot<Env>()
  .use(({ event }, next) => (event.source?.userId === 'U-staff' ? next() : 'เฉพาะพนักงานครับ'))
  .text('ยอดขาย', 'วันนี้ขายได้ 12 ตัว');

const bot = new Bot<Env>()
  .follow('ขอบคุณที่เพิ่มเพื่อนครับ')
  .text('ping', 'pong')
  .text('เมนู', ['เมนูวันนี้ครับ', image('https://example.com/menu.jpg')])
  .text('ขอบคุณ', null)
  .text('ติดต่อ', buttons('ติดต่อร้าน', { โทร: 'tel:021234567', เว็บ: 'https://example.com' }))
  .on('sticker', 'น่ารักครับ')
  .on('image', ({ event }) => `ได้รับรูป ${event.message.id} แล้วครับ`)
  .route(orders)
  .route(staff)
  .text(({ event }) => `You said: ${event.message.text}`);

const app = new Hono<{ Bindings: Env }>();

app.post('/webhook', bot.webhook);

export const Inbox = bot.inbox;

export default app;
