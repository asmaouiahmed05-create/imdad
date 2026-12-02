import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSupplierCompletionTrend,
  calculateSupplierPerformance,
  canViewSupplierPerformance,
  getSupplierPerformanceWindow,
  isWithinSupplierPerformanceWindow,
  isPerformanceRankable,
  type SupplierPerformanceOrder,
} from "./supplier-performance.ts";

const now = new Date("2026-12-02T12:00:00.000Z");
const window = getSupplierPerformanceWindow("90d", now);

function order(
  id: string,
  overrides: Partial<SupplierPerformanceOrder> = {},
): SupplierPerformanceOrder {
  return {
    id,
    orderNumber: `PO-${id}`,
    status: "PARTIALLY_RECEIVED",
    createdAt: new Date("2026-11-01T10:00:00.000Z"),
    receivedAt: null,
    lines: [{ orderedQuantity: 10, receivedQuantity: 5 }],
    ...overrides,
  };
}

test("scores a received order using equal line and order averages", () => {
  const scorecard = calculateSupplierPerformance(
    [
      order("1", {
        lines: [
          { orderedQuantity: 10, receivedQuantity: 10 },
          { orderedQuantity: 100, receivedQuantity: 0 },
        ],
      }),
      order("2", {
        lines: [{ orderedQuantity: 10, receivedQuantity: 5 }],
      }),
    ],
    window,
  );

  assert.equal(scorecard.score, 50);
  assert.equal(scorecard.observedOrderCount, 2);
  assert.equal(scorecard.observedLineCount, 3);
  assert.equal(scorecard.completedOrderCount, 0);
  assert.equal(scorecard.isComparable, false);
  assert.equal(isPerformanceRankable(scorecard), false);
});

test("requires actual receipt activity and excludes draft, submitted, and cancelled orders", () => {
  const scorecard = calculateSupplierPerformance(
    [
      order("no-receipt", {
        status: "RECEIVED",
        lines: [{ orderedQuantity: 10, receivedQuantity: 0 }],
      }),
      order("draft", { status: "DRAFT" }),
      order("submitted", { status: "SUBMITTED" }),
      order("cancelled", { status: "CANCELLED" }),
      order("invalid", {
        lines: [
          { orderedQuantity: 0, receivedQuantity: 1 },
          { orderedQuantity: 10, receivedQuantity: Number.NaN },
        ],
      }),
    ],
    window,
  );

  assert.equal(scorecard.score, null);
  assert.equal(scorecard.observedOrderCount, 0);
  assert.equal(scorecard.isComparable, false);
});

test("keeps rankings unavailable until five orders have observed receipts", () => {
  const scorecard = calculateSupplierPerformance(
    ["1", "2", "3", "4"].map((id) => order(id)),
    window,
  );
  assert.equal(scorecard.score, 50);
  assert.equal(scorecard.observedOrderCount, 4);
  assert.equal(isPerformanceRankable(scorecard), false);

  const rankable = calculateSupplierPerformance(
    ["1", "2", "3", "4", "5"].map((id) => order(id)),
    window,
  );
  assert.equal(rankable.observedOrderCount, 5);
  assert.equal(isPerformanceRankable(rankable), true);
});

test("caps valid received quantities at the ordered amount", () => {
  const scorecard = calculateSupplierPerformance(
    [
      order("1", {
        lines: [{ orderedQuantity: 10, receivedQuantity: 12 }],
      }),
    ],
    window,
  );
  assert.equal(scorecard.score, 100);
});

test("includes the exact evaluation date boundaries and rejects out-of-period orders", () => {
  const start = window.from;
  assert.ok(start);
  assert.equal(isWithinSupplierPerformanceWindow(start, window), true);
  assert.equal(isWithinSupplierPerformanceWindow(window.to, window), true);
  assert.equal(
    isWithinSupplierPerformanceWindow(
      new Date(start.getTime() - 1),
      window,
    ),
    false,
  );
  assert.equal(
    isWithinSupplierPerformanceWindow(
      new Date(window.to.getTime() + 1),
      window,
    ),
    false,
  );

  const scorecard = calculateSupplierPerformance(
    [
      order("before", { createdAt: new Date(start.getTime() - 1) }),
      order("boundary", { createdAt: start }),
    ],
    window,
  );
  assert.equal(scorecard.observedOrderCount, 1);
});

test("anchors year-to-date and all-history periods to the supplied evaluation date", () => {
  const yearToDate = getSupplierPerformanceWindow("ytd", now);
  assert.equal(yearToDate.from?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(yearToDate.to.toISOString(), "2026-12-02T23:59:59.999Z");

  const allHistory = getSupplierPerformanceWindow("all", now);
  assert.equal(allHistory.from, null);
  assert.equal(allHistory.to, now);
});

test("builds historical completion counts from actual receipt dates", () => {
  const trend = buildSupplierCompletionTrend(
    [
      { supplierId: "supplier-1", receivedAt: new Date("2026-11-03T10:00:00Z") },
      { supplierId: "supplier-1", receivedAt: new Date("2026-11-20T10:00:00Z") },
      { supplierId: "supplier-2", receivedAt: new Date("2026-11-21T10:00:00Z") },
      { supplierId: "supplier-1", receivedAt: new Date("2026-10-31T23:59:59Z") },
      { supplierId: "supplier-1", receivedAt: new Date("2026-12-03T00:00:00Z") },
    ],
    "90d",
    now,
    "supplier-1",
  );

  const november = trend.find((point) => point.key === "2026-11");
  assert.equal(november?.completedOrders, 2);
  assert.equal(
    trend.find((point) => point.key === "2026-10")?.completedOrders,
    1,
  );
});

test("requires both supplier and purchasing read permissions", () => {
  assert.equal(canViewSupplierPerformance("read_only"), true);
  assert.equal(canViewSupplierPerformance("inventory_operator"), true);
  assert.equal(canViewSupplierPerformance("administrator"), true);
  assert.equal(canViewSupplierPerformance("unknown"), false);
  assert.equal(canViewSupplierPerformance(null), false);
});
