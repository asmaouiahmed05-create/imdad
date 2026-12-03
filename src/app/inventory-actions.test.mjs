import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(
        pathToFileURL(resolve("src", `${specifier.slice(2)}.ts`)).href,
        context,
      );
    }
    if (specifier === "next/cache") {
      return nextResolve(pathToFileURL(resolve("node_modules/next/cache.js")).href, context);
    }
    return nextResolve(specifier, context);
  },
});

function form(values) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

test("stock movement action validates dates and keeps outbound stock non-negative", async (t) => {
  let balance = 5;
  let reservedQuantity = 0;
  let transactionCount = 0;
  const movements = [];
  const revalidatedPaths = [];
  class SalesOrderError extends Error {}

  const tx = {
    product: {
      findUnique: async ({ where }) =>
        where.id === "product-1"
          ? {
              id: "product-1",
              name: "Product",
              quantity: balance,
            }
          : null,
      updateMany: async ({ where, data }) => {
        if (
          where.id !== "product-1" ||
          (where.quantity?.gte !== undefined && balance < where.quantity.gte)
        ) {
          return { count: 0 };
        }
        if (data.quantity.decrement !== undefined) {
          balance -= data.quantity.decrement;
        } else {
          balance += data.quantity.increment;
        }
        return { count: 1 };
      },
    },
    stockMovement: {
      create: async ({ data }) => {
        movements.push(data);
        return data;
      },
    },
  };
  const prisma = {
    $transaction: async (callback) => {
      transactionCount += 1;
      return callback(tx);
    },
  };

  t.mock.module("@/lib/authz", {
    exports: { requirePermission: async () => ({ id: "operator-1" }) },
  });
  t.mock.module("@/lib/db", { exports: { prisma } });
  t.mock.module("next/cache", {
    exports: { revalidatePath: (path) => revalidatedPaths.push(path) },
  });
  t.mock.module("@/lib/sales-order-operations", {
    exports: {
      lockInventoryProducts: async () => {},
      assertUnreservedStockAvailable: async (_tx, requested) => {
        if (
          requested.some(
            (item) => item.quantity > balance - reservedQuantity,
          )
        ) {
          throw new SalesOrderError("Insufficient unreserved stock");
        }
      },
      SalesOrderError,
    },
  });

  const { adjustStock, recordMovement } = await import("./actions.ts");
  const validDate = new Date(Date.now() - 60_000).toISOString();
  const invalidDates = [
    "",
    "not-a-date",
    new Date(Date.now() + 60_000).toISOString(),
  ];

  for (const movementDate of invalidDates) {
    const result = await recordMovement(
      form({
        productId: "product-1",
        type: "IN",
        quantity: "1",
        movementDate,
      }),
    );
    assert.equal(result.ok, false);
  }
  assert.equal(transactionCount, 0);

  for (const invalidCount of ["-1", "3.1234567"]) {
    const result = await adjustStock(
      form({
        productId: "product-1",
        countedQuantity: invalidCount,
        reason: "جرد دوري",
      }),
    );
    assert.equal(result.ok, false);
  }
  const missingReason = await adjustStock(
    form({
      productId: "product-1",
      countedQuantity: "4",
      reason: " ",
    }),
  );
  assert.equal(missingReason.ok, false);
  assert.equal(transactionCount, 0);

  const inbound = await recordMovement(
    form({
      productId: "product-1",
      type: "IN",
      quantity: "3",
      movementDate: validDate,
    }),
  );
  assert.deepEqual(inbound, { ok: true });
  assert.equal(balance, 8);
  assert.equal(movements[0].createdAt.toISOString(), validDate);
  assert.equal(movements[0].type, "IN");

  const excessiveOutbound = await recordMovement(
    form({
      productId: "product-1",
      type: "OUT",
      quantity: "9",
      movementDate: validDate,
    }),
  );
  assert.equal(excessiveOutbound.ok, false);
  assert.equal(balance, 8);
  assert.equal(movements.length, 1);

  const outbound = await recordMovement(
    form({
      productId: "product-1",
      type: "OUT",
      quantity: "2",
      movementDate: validDate,
    }),
  );
  assert.deepEqual(outbound, { ok: true });
  assert.equal(balance, 6);
  assert.equal(movements[1].type, "OUT");

  const unchangedAdjustment = await adjustStock(
    form({
      productId: "product-1",
      countedQuantity: "6",
      reason: "جرد دوري",
    }),
  );
  assert.deepEqual(unchangedAdjustment, { ok: true, adjusted: false });
  assert.equal(balance, 6);
  assert.equal(movements.length, 2);

  const inboundAdjustment = await adjustStock(
    form({
      productId: "product-1",
      countedQuantity: "9",
      reason: "جرد دوري",
    }),
  );
  assert.deepEqual(inboundAdjustment, { ok: true, adjusted: true });
  assert.equal(balance, 9);
  assert.equal(movements[2].type, "IN");
  assert.equal(movements[2].quantity, 3);
  assert.match(movements[2].reason, /الكمية الفعلية: 9/u);
  assert.equal(movements[2].reference, "رصيد النظام السابق: 6");

  reservedQuantity = 2;
  const reservedAdjustment = await adjustStock(
    form({
      productId: "product-1",
      countedQuantity: "1",
      reason: "جرد دوري",
    }),
  );
  assert.equal(reservedAdjustment.ok, false);
  assert.equal(balance, 9);
  assert.equal(movements.length, 3);

  reservedQuantity = 0;
  const outboundAdjustment = await adjustStock(
    form({
      productId: "product-1",
      countedQuantity: "4",
      reason: "جرد دوري",
    }),
  );
  assert.deepEqual(outboundAdjustment, { ok: true, adjusted: true });
  assert.equal(balance, 4);
  assert.equal(movements[3].type, "OUT");
  assert.equal(movements[3].quantity, 5);
  assert.ok(revalidatedPaths.includes("/inventory"));
});
