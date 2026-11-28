export interface LineItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Shared order/invoice maths: line totals, subtotal, tax and grand total (2-decimal rounding). */
export function calculateTotals(items: LineItemInput[], taxRate: number) {
  const lineItems = items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: round2(item.quantity * item.unitPrice),
  }));
  const subtotal = round2(lineItems.reduce((acc, i) => acc + i.total, 0));
  const taxAmount = round2((subtotal * taxRate) / 100);
  const totalAmount = round2(subtotal + taxAmount);
  return { items: lineItems, subtotal, taxRate, taxAmount, totalAmount };
}
