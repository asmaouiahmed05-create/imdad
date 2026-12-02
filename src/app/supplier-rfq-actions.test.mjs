import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { AuthorizationError } from "../lib/authorization.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(
        pathToFileURL(resolve("src", `${specifier.slice(2)}.ts`)).href,
        context,
      );
    }
    if (
      specifier === "next/headers" ||
      specifier === "next/cache" ||
      specifier === "next/navigation"
    ) {
      return nextResolve(
        pathToFileURL(resolve("node_modules/next", `${specifier.slice(5)}.js`)),
        context,
      );
    }
    return nextResolve(specifier, context);
  },
});

test("RFQ mutations enforce supplier and purchase-order permissions", async (t) => {
  const users = new Map([
    ["operator", { role: "inventory_operator" }],
    ["reader", { role: "read_only" }],
  ]);
  let actingUserId = "reader";
  const prisma = {
    user: {
      findUnique: async ({ where }) => {
        const user = users.get(where.id);
        return user
          ? {
              id: where.id,
              role: user.role,
              banned: false,
              banExpires: null,
            }
          : null;
      },
    },
  };
  const auth = {
    api: {
      getSession: async ({ headers }) => {
        const id = headers.get("x-test-user-id");
        return id ? { user: { id } } : null;
      },
    },
  };
  t.mock.module("@/lib/auth", { exports: { auth } });
  t.mock.module("@/lib/db", { exports: { prisma } });
  t.mock.module("next/headers", {
    exports: {
      headers: async () => new Headers({ "x-test-user-id": actingUserId }),
    },
  });
  t.mock.module("next/cache", { exports: { revalidatePath: () => {} } });
  t.mock.module("next/navigation", {
    exports: {
      redirect: () => {
        throw new Error("Unexpected redirect in RFQ action test.");
      },
    },
  });

  const {
    convertAcceptedQuotationToPurchaseOrder,
    createSourcingRequest,
    recordRequestForQuotation,
    transitionRequestForQuotation,
  } = await import("./purchasing-actions.ts");

  const emptyForm = new FormData();
  await assert.rejects(createSourcingRequest(emptyForm), AuthorizationError);
  await assert.rejects(transitionRequestForQuotation(emptyForm), AuthorizationError);
  await assert.rejects(recordRequestForQuotation(emptyForm), AuthorizationError);
  await assert.rejects(
    convertAcceptedQuotationToPurchaseOrder(emptyForm),
    AuthorizationError,
  );

  actingUserId = "operator";
  assert.equal((await createSourcingRequest(emptyForm)).ok, false);
  assert.equal((await transitionRequestForQuotation(emptyForm)).ok, false);
  assert.equal((await recordRequestForQuotation(emptyForm)).ok, false);
  assert.equal(
    (await convertAcceptedQuotationToPurchaseOrder(emptyForm)).ok,
    false,
  );
});
