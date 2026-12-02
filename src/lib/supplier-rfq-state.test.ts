import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateQuotationTotal,
  canTransitionRfqStatus,
  isRequestForQuotationStatus,
  parseRfqCurrencyCode,
  parseRfqDeliveryDate,
  parseRfqUnitPrice,
} from "./supplier-rfq-state.ts";

test("RFQ accepts supported currency codes and validates unit prices", () => {
  assert.equal(parseRfqCurrencyCode(" dzd "), "DZD");
  assert.equal(parseRfqCurrencyCode("not-a-currency"), null);
  assert.equal(parseRfqUnitPrice("125.500001"), "125.500001");
  assert.equal(parseRfqUnitPrice("0"), null);
  assert.equal(parseRfqUnitPrice("-1"), null);
  assert.equal(parseRfqUnitPrice("1.1234567"), null);
  assert.equal(parseRfqUnitPrice("9999999999999"), null);
});

test("RFQ delivery date rejects impossible calendar dates", () => {
  assert.deepEqual(parseRfqDeliveryDate("2026-03-15"), {
    valid: true,
    date: new Date("2026-03-15T12:00:00.000Z"),
  });
  assert.deepEqual(parseRfqDeliveryDate("2026-02-30"), {
    valid: false,
    date: null,
  });
  assert.deepEqual(parseRfqDeliveryDate(""), { valid: true, date: null });
});

test("quotation total requires every comparable line", () => {
  assert.equal(
    calculateQuotationTotal([
      { quantity: 2, quotedUnitPrice: "12.5" },
      { quantity: 0.5, quotedUnitPrice: "20" },
    ]),
    35,
  );
  assert.equal(
    calculateQuotationTotal([
      { quantity: 2, quotedUnitPrice: "12.5" },
      { quantity: 1, quotedUnitPrice: null },
    ]),
    null,
  );
  assert.equal(
    calculateQuotationTotal([{ quantity: 0, quotedUnitPrice: "12" }]),
    null,
  );
});

test("quotation transitions only follow the RFQ workflow", () => {
  assert.equal(isRequestForQuotationStatus("RECEIVED"), true);
  assert.equal(isRequestForQuotationStatus("CANCELLED"), false);
  assert.equal(canTransitionRfqStatus("DRAFT", "SENT"), true);
  assert.equal(canTransitionRfqStatus("SENT", "RECEIVED"), true);
  assert.equal(canTransitionRfqStatus("RECEIVED", "ACCEPTED"), true);
  assert.equal(canTransitionRfqStatus("RECEIVED", "REJECTED"), true);
  assert.equal(canTransitionRfqStatus("DRAFT", "ACCEPTED"), false);
  assert.equal(canTransitionRfqStatus("ACCEPTED", "REJECTED"), false);
});
