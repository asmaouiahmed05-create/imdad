import { hasPermission } from "./authorization.ts";

export const SUPPLIER_PERFORMANCE_MIN_ORDERS = 5;
export const SUPPLIER_PERFORMANCE_PERIODS = ["90d", "ytd", "all"] as const;

export type SupplierPerformancePeriod =
  (typeof SUPPLIER_PERFORMANCE_PERIODS)[number];
export type SupplierPerformanceOrderStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";

export type SupplierPerformanceWindow = {
  from: Date | null;
  to: Date;
};

export type SupplierPerformanceOrder = {
  id: string;
  orderNumber: string;
  status: SupplierPerformanceOrderStatus;
  createdAt: Date;
  receivedAt: Date | null;
  lines: Array<{
    orderedQuantity: number;
    receivedQuantity: number;
  }>;
};

export type SupplierPerformanceOrderResult = {
  id: string;
  orderNumber: string;
  status: "PARTIALLY_RECEIVED" | "RECEIVED";
  createdAt: Date;
  receivedAt: Date | null;
  completionPercent: number;
};

export type SupplierPerformanceScorecard = {
  score: number | null;
  observedOrderCount: number;
  completedOrderCount: number;
  observedLineCount: number;
  isComparable: boolean;
  orders: SupplierPerformanceOrderResult[];
};

export type SupplierCompletionEvent = {
  receivedAt: Date;
  supplierId: string;
};

export type SupplierCompletionTrendPoint = {
  key: string;
  label: string;
  completedOrders: number;
};

export function canViewSupplierPerformance(role: unknown) {
  return (
    hasPermission(role, "supplier.read") &&
    hasPermission(role, "purchase_order.read")
  );
}

export function isSupplierPerformancePeriod(
  value: string | undefined,
): value is SupplierPerformancePeriod {
  return SUPPLIER_PERFORMANCE_PERIODS.some((period) => period === value);
}

export function getSupplierPerformanceNow() {
  return new Date();
}

export function getSupplierPerformanceWindow(
  period: SupplierPerformancePeriod,
  now: Date = new Date(),
): SupplierPerformanceWindow {
  if (period === "all") return { from: null, to: now };

  const endOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
  );
  const from =
    period === "ytd"
      ? new Date(Date.UTC(now.getUTCFullYear(), 0, 1))
      : new Date(
          Date.UTC(
            now.getUTCFullYear(),
            now.getUTCMonth(),
            now.getUTCDate() - 89,
          ),
        );
  return { from, to: endOfToday };
}

export function getSupplierPerformanceTrendStart(
  period: SupplierPerformancePeriod,
  now: Date,
) {
  if (period !== "all") {
    const from = getSupplierPerformanceWindow(period, now).from;
    if (!from) throw new Error("A bounded performance period must have a start date.");
    return from;
  }
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
  );
}

export function isWithinSupplierPerformanceWindow(
  date: Date,
  window: SupplierPerformanceWindow,
) {
  return (
    Number.isFinite(date.getTime()) &&
    (!window.from || date.getTime() >= window.from.getTime()) &&
    date.getTime() <= window.to.getTime()
  );
}

function roundPercent(value: number) {
  return Math.round(value * 10) / 10;
}

export function calculateSupplierPerformance(
  orders: readonly SupplierPerformanceOrder[],
  window: SupplierPerformanceWindow,
): SupplierPerformanceScorecard {
  const observedOrders: SupplierPerformanceOrderResult[] = [];
  let observedLineCount = 0;

  for (const order of orders) {
    if (
      !isWithinSupplierPerformanceWindow(order.createdAt, window) ||
      (order.status !== "PARTIALLY_RECEIVED" && order.status !== "RECEIVED")
    ) {
      continue;
    }

    const validLines = order.lines.filter(
      (line) =>
        Number.isFinite(line.orderedQuantity) &&
        Number.isFinite(line.receivedQuantity) &&
        line.orderedQuantity > 0 &&
        line.receivedQuantity >= 0,
    );
    if (!validLines.some((line) => line.receivedQuantity > 0)) continue;

    const lineCompletion = validLines.map((line) =>
      Math.min(line.receivedQuantity / line.orderedQuantity, 1),
    );
    const completionPercent =
      (lineCompletion.reduce((total, completion) => total + completion, 0) /
        lineCompletion.length) *
      100;

    observedOrders.push({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      createdAt: order.createdAt,
      receivedAt: order.receivedAt,
      completionPercent: roundPercent(completionPercent),
    });
    observedLineCount += validLines.length;
  }

  const score =
    observedOrders.length > 0
      ? roundPercent(
          observedOrders.reduce(
            (total, order) => total + order.completionPercent,
            0,
          ) / observedOrders.length,
        )
      : null;

  return {
    score,
    observedOrderCount: observedOrders.length,
    completedOrderCount: observedOrders.filter(
      (order) => order.status === "RECEIVED",
    ).length,
    observedLineCount,
    isComparable:
      observedOrders.length >= SUPPLIER_PERFORMANCE_MIN_ORDERS,
    orders: observedOrders.sort(
      (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
    ),
  };
}

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("ar-DZ", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

export function buildSupplierCompletionTrend(
  events: readonly SupplierCompletionEvent[],
  period: SupplierPerformancePeriod,
  now: Date,
  supplierId?: string,
): SupplierCompletionTrendPoint[] {
  const from = getSupplierPerformanceTrendStart(period, now);
  const window = { from, to: now };
  const monthStarts: Date[] = [];
  const cursor = new Date(
    Date.UTC(
      (from ?? now).getUTCFullYear(),
      (from ?? now).getUTCMonth(),
      1,
    ),
  );
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  while (cursor.getTime() <= lastMonth.getTime()) {
    monthStarts.push(new Date(cursor));
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const totals = new Map(monthStarts.map((month) => [monthKey(month), 0]));

  for (const event of events) {
    if (
      (supplierId && event.supplierId !== supplierId) ||
      !isWithinSupplierPerformanceWindow(event.receivedAt, window)
    ) {
      continue;
    }
    const key = monthKey(event.receivedAt);
    if (totals.has(key)) totals.set(key, (totals.get(key) ?? 0) + 1);
  }

  return monthStarts.map((month) => ({
    key: monthKey(month),
    label: monthLabel(month),
    completedOrders: totals.get(monthKey(month)) ?? 0,
  }));
}

export function isPerformanceRankable(
  scorecard: SupplierPerformanceScorecard,
) {
  return scorecard.isComparable && scorecard.score !== null;
}
