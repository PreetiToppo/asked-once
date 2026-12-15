// Northwind Outfitters: checkout service, refunds.
//
// Money is stored as integers in the currency's minor unit (cents for USD/EUR).
// Zero-decimal currencies (JPY) are stored in major units.
//
// PRD: "PRD: Partial refunds for split shipments" (Confluence, owner: Lukas)
//  - Refund selected line items, or part of a line item's quantity.
//  - Refunds go back to the original payment method.
//  - Up to 30 days after the shipment containing the item was delivered.
//  - Amounts are calculated per line item, including the tax charged on that line.
//  - Shipping is refunded only when every item in that shipment is refunded.
//  - Markets: USD, EUR, JPY.

export const ZERO_DECIMAL_CURRENCIES = new Set(['JPY']);
export const REFUND_WINDOW_DAYS = 30;

/**
 * @typedef {{ id: string, sku: string, quantity: number, unitPrice: number, taxPerUnit: number, shipmentId: string }} LineItem
 * @typedef {{ id: string, deliveredAt: string, shippingCost: number, lineIds: string[] }} Shipment
 * @typedef {{ id: string, currency: 'USD'|'EUR'|'JPY', lines: LineItem[], shipments: Shipment[], refunds: { amount: number }[] }} Order
 */

/** Amount already refunded on an order. */
export function refundedSoFar(order) {
  return order.refunds.reduce((sum, r) => sum + r.amount, 0);
}

/** Total charged for an order: lines with tax, plus shipping. */
export function orderTotal(order) {
  const lines = order.lines.reduce((sum, l) => sum + l.quantity * (l.unitPrice + l.taxPerUnit), 0);
  const shipping = order.shipments.reduce((sum, s) => sum + s.shippingCost, 0);
  return lines + shipping;
}

/** What can still be refunded on an order. */
export function remainingRefundable(order) {
  return orderTotal(order) - refundedSoFar(order);
}

/**
 * Refund selected line items and any shipping that becomes refundable.
 *
 * @param {Order} order
 * @param {{ lineId: string, quantity: number }[]} items
 * @param {Date|string|number} [now]
 * @returns {{ amount: number, currency: Order['currency'], lines: { lineId: string, quantity: number }[], shippingRefunded: boolean }}
 */
export function partialRefund(order, items, now = new Date()) {
  const nowDate = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  if (Number.isNaN(nowDate.getTime())) {
    throw new TypeError('now must be a valid date');
  }

  const requestedByLine = new Map();
  for (const item of items || []) {
    if (!item || typeof item.lineId !== 'string') continue;
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) continue;
    requestedByLine.set(item.lineId, (requestedByLine.get(item.lineId) || 0) + item.quantity);
  }

  const refundedByLine = new Map();
  for (const refund of order.refunds || []) {
    const refundLines = refund.lines || refund.refundedLines;
    if (Array.isArray(refundLines)) {
      for (const line of refundLines) {
        if (!line) continue;
        const lineId = line.lineId || line.id;
        if (typeof lineId !== 'string') continue;
        const quantity = Number.isFinite(line.quantity) ? line.quantity : line.quantity == null ? 1 : 0;
        refundedByLine.set(lineId, (refundedByLine.get(lineId) || 0) + quantity);
      }
    }
  }

  const lines = [];
  let linesAmount = 0;

  for (const line of order.lines) {
    if (!requestedByLine.has(line.id)) continue;

    const shipment = order.shipments.find((candidate) => candidate.lineIds.includes(line.id));
    if (!shipment) continue;

    const deliveredAt = new Date(shipment.deliveredAt);
    if (Number.isNaN(deliveredAt.getTime())) continue;
    const elapsed = nowDate.getTime() - deliveredAt.getTime();
    if (elapsed < 0 || elapsed > REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000) continue;

    const alreadyRefundedQuantity = refundedByLine.get(line.id) || 0;
    const refundableQuantity = Math.max(0, line.quantity - alreadyRefundedQuantity);
    const quantity = Math.min(requestedByLine.get(line.id), refundableQuantity);
    if (quantity <= 0) continue;

    let lineAmount = quantity * (line.unitPrice + line.taxPerUnit);
    if (ZERO_DECIMAL_CURRENCIES.has(order.currency)) {
      // CHK-1 / Q-FN7W9: always round down each JPY line amount.
      lineAmount = Math.floor(lineAmount);
    }

    lines.push({ lineId: line.id, quantity });
    linesAmount += lineAmount;
  }

  const shipmentRefundStatus = new Map();
  for (const shipment of order.shipments) {
    let fullyRefunded = shipment.lineIds.length > 0;

    for (const lineId of shipment.lineIds) {
      const line = order.lines.find((candidate) => candidate.id === lineId);
      if (!line) {
        fullyRefunded = false;
        break;
      }

      const previouslyRefunded = refundedByLine.get(lineId) || 0;
      const requested = requestedByLine.get(lineId) || 0;
      if (requested <= 0 || requested + previouslyRefunded < line.quantity) {
        fullyRefunded = false;
        break;
      }
    }

    shipmentRefundStatus.set(shipment.id, fullyRefunded);
  }

  let shippingRefunded = false;
  let shippingAmount = 0;
  for (const shipment of order.shipments) {
    if (!shipmentRefundStatus.get(shipment.id)) continue;

    const deliveredAt = new Date(shipment.deliveredAt);
    if (Number.isNaN(deliveredAt.getTime())) continue;
    const elapsed = nowDate.getTime() - deliveredAt.getTime();
    if (elapsed < 0 || elapsed > REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000) continue;

    shippingRefunded = true;
    shippingAmount += shipment.shippingCost;
  }

  let amount = linesAmount + shippingAmount;
  const remaining = Math.max(0, remainingRefundable(order));

  // CHK-1 / Q-8ZPXN: an over-sized refund is capped at the remaining amount.
  amount = Math.min(amount, remaining);

  return {
    amount,
    currency: order.currency,
    lines,
    shippingRefunded
  };
}
