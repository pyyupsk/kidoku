// A pretend shop, where every customer has the same order. Replace it with your own database.
const order = { id: 7, item: 'T-shirt, size M', paid: 500, status: 'arrives tomorrow' };
const refunds = new Map<string, string>(); // customer to key, gone after a restart, so use your database

export function findOrder(customer: string) {
  console.log(`find the order of ${customer}`);

  return { ...order, isPaidBack: refunds.has(customer) };
}

// `key` stays the same when kidoku runs this again. Send it to your payment service, so that it pays once.
export function payBack(customer: string, amount: number, key: string) {
  if (amount > order.paid) {
    throw new Error(`The customer paid only ${order.paid} baht.`);
  }

  // The same key is the same refund, which kidoku runs again after a failure.
  if ((refunds.get(customer) ?? key) !== key) {
    throw new Error('This order is already paid back.');
  }

  refunds.set(customer, key);
  console.log(`pay ${amount} baht back to ${customer}, key ${key}`);

  return `Paid ${amount} baht back.`;
}
