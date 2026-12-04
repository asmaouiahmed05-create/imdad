import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import ExcelJS from "exceljs";
import JSZip from "jszip";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(
        pathToFileURL(resolve("src", `${specifier.slice(2)}.ts`)).href,
        context,
      );
    }
    return nextResolve(specifier, context);
  },
});

test("data-transfer exports and imports preserve branded files", async (t) => {
  let deliveryRunWhere;
  const prisma = {
    product: {
      findMany: async () => [],
      findUnique: async () => null,
    },
    deliveryRun: {
      findMany: async ({ where }) => {
        deliveryRunWhere = where;
        return [];
      },
    },
  };
  t.mock.module("@/lib/authz", {
    exports: {
      getAuthenticatedPrincipal: async () => ({
        id: "test-admin",
        role: "administrator",
      }),
    },
  });
  t.mock.module("@/lib/db", { exports: { prisma } });
  t.mock.module("@/app/actions", {
    exports: { createProduct: async () => undefined },
  });
  t.mock.module("@/app/purchasing-actions", {
    exports: { createSupplier: async () => undefined },
  });
  t.mock.module("@/app/sales/actions", {
    exports: { createCustomer: async () => undefined },
  });

  const { GET, POST } = await import("./route.ts");
  const get = (query) =>
    GET(new Request(`http://localhost/api/data-transfer${query}`));

  const templateResponse = await get("?template=products");
  assert.equal(templateResponse.status, 200);
  assert.match(
    templateResponse.headers.get("content-disposition") ?? "",
    /progestic-products-template\.xlsx/u,
  );
  const template = new ExcelJS.Workbook();
  await template.xlsx.load(await templateResponse.arrayBuffer());
  assert.match(
    String(template.getWorksheet("تعليمات")?.getCell(1, 1).value),
    /PROgestic/u,
  );

  const xlsxResponse = await get("?dataset=products&format=xlsx");
  assert.equal(xlsxResponse.status, 200);
  assert.match(
    xlsxResponse.headers.get("content-disposition") ?? "",
    /progestic-products-/u,
  );
  const exportedWorkbook = new ExcelJS.Workbook();
  await exportedWorkbook.xlsx.load(await xlsxResponse.arrayBuffer());
  assert.equal(exportedWorkbook.creator, "PROgestic");

  const docxResponse = await get("?dataset=products&format=docx");
  assert.equal(docxResponse.status, 200);
  const docx = await JSZip.loadAsync(await docxResponse.arrayBuffer());
  const document = await docx.file("word/document.xml")?.async("string");
  assert.match(document ?? "", /PROgestic/u);

  const deliveryRunsResponse = await get(
    "?dataset=delivery-runs&region=Alger&status=PLANNED",
  );
  assert.equal(deliveryRunsResponse.status, 200);
  assert.deepEqual(deliveryRunWhere.region, {
    equals: "Alger",
    mode: "insensitive",
  });
  assert.equal(deliveryRunWhere.status, "PLANNED");

  const dataSheet = template.getWorksheet("البيانات");
  assert.ok(dataSheet);
  dataSheet.addRow(["Test product", "SKU-TEST", "piece", "0", "0", "UNCLASSIFIED"]);
  const importFile = new File(
    [await template.xlsx.writeBuffer()],
    "products.xlsx",
    { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
  );
  const form = new FormData();
  form.set("dataset", "products");
  form.set("mode", "preview");
  form.set("file", importFile);

  const previousSecret = process.env.BETTER_AUTH_SECRET;
  process.env.BETTER_AUTH_SECRET = "data-transfer-test-secret";
  try {
    const importResponse = await POST(
      new Request("http://localhost/api/data-transfer", {
        method: "POST",
        headers: { origin: "http://localhost" },
        body: form,
      }),
    );
    assert.equal(importResponse.status, 200);
    const result = await importResponse.json();
    assert.equal(result.accepted, 1);
    assert.equal(result.rejected, 0);
    assert.equal(typeof result.previewToken, "string");
  } finally {
    if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = previousSecret;
  }
});
