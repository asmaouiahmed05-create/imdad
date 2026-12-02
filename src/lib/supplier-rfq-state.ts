import { MAX_INVENTORY_QUANTITY } from "./inventory-quantity.ts";

export type RequestForQuotationStatus =
  | "DRAFT"
  | "SENT"
  | "RECEIVED"
  | "ACCEPTED"
  | "REJECTED";

export function isRequestForQuotationStatus(
  value: string,
): value is RequestForQuotationStatus {
  return (
    value === "DRAFT" ||
    value === "SENT" ||
    value === "RECEIVED" ||
    value === "ACCEPTED" ||
    value === "REJECTED"
  );
}

export type QuotationAmountLine = {
  quantity: number;
  quotedUnitPrice: string | null;
};

const currencyCodes = new Set(Intl.supportedValuesOf("currency"));

export function parseRfqCurrencyCode(value: string) {
  const currencyCode = value.trim().toUpperCase();
  return currencyCodes.has(currencyCode) ? currencyCode : null;
}

export function parseRfqUnitPrice(value: string) {
  const normalized = value.trim();
  if (
    normalized.length === 0 ||
    normalized.length > 19 ||
    !/^(?:\d{1,12})(?:\.\d{1,6})?$/u.test(normalized)
  ) {
    return null;
  }
  const price = Number(normalized);
  return Number.isFinite(price) && price > 0 ? normalized : null;
}

export function parseRfqDeliveryDate(value: string) {
  const normalized = value.trim();
  if (!normalized) return { valid: true as const, date: null };
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(normalized)) {
    return { valid: false as const, date: null };
  }
  const date = new Date(`${normalized}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== normalized) {
    return { valid: false as const, date: null };
  }
  return { valid: true as const, date };
}

export function calculateQuotationTotal(
  lines: readonly QuotationAmountLine[],
) {
  if (
    lines.length === 0 ||
    lines.some(
      (line) =>
        line.quotedUnitPrice === null ||
        !Number.isFinite(line.quantity) ||
        line.quantity <= 0 ||
        line.quantity > MAX_INVENTORY_QUANTITY,
    )
  ) {
    return null;
  }

  const total = lines.reduce((sum, line) => {
    const price = Number(line.quotedUnitPrice);
    if (!Number.isFinite(price) || price <= 0) return Number.NaN;
    return sum + line.quantity * price;
  }, 0);

  return Number.isFinite(total) ? total : null;
}

export function canTransitionRfqStatus(
  current: RequestForQuotationStatus,
  next: RequestForQuotationStatus,
) {
  return (
    (current === "DRAFT" && next === "SENT") ||
    (current === "SENT" && next === "RECEIVED") ||
    (current === "RECEIVED" &&
      (next === "ACCEPTED" || next === "REJECTED"))
  );
}
