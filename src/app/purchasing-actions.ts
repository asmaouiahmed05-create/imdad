"use server";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  parsePositiveQuantity,
} from "@/lib/purchase-order-state";
import {
  canTransitionRfqStatus,
  isRequestForQuotationStatus,
  parseRfqCurrencyCode,
  parseRfqDeliveryDate,
  parseRfqUnitPrice,
  type RequestForQuotationStatus,
} from "@/lib/supplier-rfq-state";
import {
  PurchasingError,
  recordPurchaseOrderReceipt,
} from "@/lib/purchase-order-receiving";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/authz";

type ActionResult = { ok: boolean; error?: string; id?: string };
type OrderLineInput = { productId: string; quantity: number };
type TransactionClient = Prisma.TransactionClient;
const MAX_ORDER_LINES = 100;
const MAX_RFQ_SUPPLIERS = 50;

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function optionalField(
  formData: FormData,
  name: string,
  label: string,
  maxLength: number,
) {
  const value = field(formData, name);
  if (value.length > maxLength) {
    throw new PurchasingError(`يجب ألا يتجاوز حقل ${label} ${maxLength} حرفًا.`);
  }
  return value || null;
}

function supplierFields(formData: FormData) {
  const name = field(formData, "name").replace(/\s+/gu, " ");
  if (!name) throw new PurchasingError("اسم المورد مطلوب.");
  if (name.length > 120) {
    throw new PurchasingError("يجب ألا يتجاوز اسم المورد 120 حرفًا.");
  }

  const email = optionalField(formData, "email", "البريد الإلكتروني", 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) {
    throw new PurchasingError("أدخل عنوان بريد إلكتروني صالحًا.");
  }

  return {
    name,
    nameKey: name.normalize("NFKC").toLocaleLowerCase("ar"),
    contactPerson: optionalField(formData, "contactPerson", "الشخص المسؤول", 120),
    phone: optionalField(formData, "phone", "الهاتف", 40),
    email,
    address: optionalField(formData, "address", "العنوان", 300),
    notes: optionalField(formData, "notes", "الملاحظات", 2000),
  };
}

function orderLines(formData: FormData): OrderLineInput[] {
  const productIds = formData.getAll("productId").map((value) => String(value).trim());
  const quantities = formData.getAll("quantity").map((value) => String(value).trim());
  if (productIds.length !== quantities.length) {
    throw new PurchasingError("تحقق من أصناف وكميات أمر الشراء.");
  }
  if (productIds.length > MAX_ORDER_LINES) {
    throw new PurchasingError(
      `لا يمكن أن يتجاوز أمر الشراء ${MAX_ORDER_LINES} صنفًا.`,
    );
  }

  const lines: OrderLineInput[] = [];
  const seenProducts = new Set<string>();
  for (let index = 0; index < productIds.length; index += 1) {
    const productId = productIds[index];
    const rawQuantity = quantities[index];
    if (!productId && !rawQuantity) continue;
    if (!productId) throw new PurchasingError("اختر صنفًا لكل كمية مدخلة.");
    const quantity = parsePositiveQuantity(rawQuantity);
    if (quantity === null) {
      throw new PurchasingError("يجب أن تكون كمية كل صنف رقمًا أكبر من صفر.");
    }
    if (seenProducts.has(productId)) {
      throw new PurchasingError("لا تكرر الصنف نفسه في أمر الشراء.");
    }
    seenProducts.add(productId);
    lines.push({ productId, quantity });
  }

  if (lines.length === 0) {
    throw new PurchasingError("أضف صنفًا واحدًا على الأقل إلى أمر الشراء.");
  }
  return lines;
}

function prismaErrorCode(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function revalidatePurchasing(orderId?: string) {
  revalidatePath("/");
  revalidatePath("/reports");
  revalidatePath("/suppliers");
  revalidatePath("/control-tower");
  revalidatePath("/production");
  revalidatePath("/purchase-orders");
  revalidatePath("/supplier-rfqs");
  if (orderId) revalidatePath(`/purchase-orders/${orderId}`);
}

function revalidateRfq(id?: string) {
  revalidatePath("/supplier-rfqs");
  revalidatePath("/suppliers");
  if (id) revalidatePath(`/supplier-rfqs/${id}`);
}

function actionError(error: unknown, fallback: string): ActionResult {
  if (error instanceof PurchasingError) return { ok: false, error: error.message };
  console.error("Purchasing operation failed", {
    code: prismaErrorCode(error),
  });
  return { ok: false, error: fallback };
}

export async function createSupplier(formData: FormData): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  try {
    const supplier = supplierFields(formData);
    const created = await prisma.supplier.create({
      data: { ...supplier, isActive: true },
    });
    revalidatePurchasing();
    return { ok: true, id: created.id };
  } catch (error) {
    if (prismaErrorCode(error) === "P2002") {
      return { ok: false, error: "يوجد مورد مسجل بهذا الاسم بالفعل." };
    }
    return actionError(error, "تعذّر حفظ المورد. حاول مرة أخرى.");
  }
}

export async function updateSupplier(formData: FormData): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  const id = field(formData, "id");
  if (!id) return { ok: false, error: "المورد غير محدد." };

  try {
    const supplier = supplierFields(formData);
    await prisma.supplier.update({ where: { id }, data: supplier });
    revalidatePurchasing();
    return { ok: true, id };
  } catch (error) {
    const code = prismaErrorCode(error);
    if (code === "P2002") {
      return { ok: false, error: "يوجد مورد آخر مسجل بهذا الاسم بالفعل." };
    }
    if (code === "P2025") {
      return { ok: false, error: "المورد غير موجود." };
    }
    return actionError(error, "تعذّر تحديث المورد. حاول مرة أخرى.");
  }
}

export async function changeSupplierStatus(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  const id = field(formData, "id");
  const status = field(formData, "status");
  if (!id) return { ok: false, error: "المورد غير محدد." };
  if (status !== "active" && status !== "inactive") {
    return { ok: false, error: "حالة المورد غير صالحة." };
  }

  try {
    await prisma.supplier.update({
      where: { id },
      data: { isActive: status === "active" },
      select: { id: true },
    });
    revalidatePurchasing();
    revalidatePath(`/suppliers/${id}`);
    return { ok: true, id };
  } catch (error) {
    if (prismaErrorCode(error) === "P2025") {
      return { ok: false, error: "المورد غير موجود." };
    }
    return actionError(error, "تعذّر تحديث حالة المورد. حاول مرة أخرى.");
  }
}

async function productSnapshots(
  tx: TransactionClient,
  lines: OrderLineInput[],
) {
  const products = await tx.product.findMany({
    where: { id: { in: lines.map((line) => line.productId) } },
    select: { id: true, name: true, sku: true, unit: true },
  });
  if (products.length !== lines.length) {
    throw new PurchasingError("تعذّر العثور على أحد الأصناف المحددة.");
  }
  const productById = new Map(products.map((product) => [product.id, product]));
  return lines.map((line) => {
    const product = productById.get(line.productId);
    if (!product) throw new PurchasingError("الصنف المحدد غير موجود.");
    return {
      productId: product.id,
      productName: product.name,
      productSku: product.sku,
      unit: product.unit,
      orderedQuantity: line.quantity,
    };
  });
}

async function activeSupplier(tx: TransactionClient, supplierId: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Supplier" WHERE "id" = ${supplierId} FOR SHARE
  `;
  if (locked.length === 0) {
    throw new PurchasingError("المورد غير موجود أو غير نشط.");
  }
  const supplier = await tx.supplier.findUnique({
    where: { id: supplierId },
    select: { id: true, isActive: true },
  });
  if (!supplier || !supplier.isActive) {
    throw new PurchasingError("المورد غير موجود أو غير نشط.");
  }
  return supplier;
}

function orderYear(date: Date) {
  const year = new Intl.DateTimeFormat("en", {
    year: "numeric",
    timeZone: "Africa/Algiers",
  })
    .formatToParts(date)
    .find((part) => part.type === "year")?.value;
  if (!year) throw new Error("Could not determine the purchase order year");
  return year;
}

async function createPurchaseOrderRecord(
  tx: TransactionClient,
  supplierId: string,
  lines: OrderLineInput[],
  requestForQuotationId?: string,
) {
  await activeSupplier(tx, supplierId);
  const snapshots = await productSnapshots(tx, lines);
  const [sequence] = await tx.$queryRaw<Array<{ value: string }>>`
    SELECT nextval('"PurchaseOrder_orderNumber_seq"')::text AS value
  `;
  if (!sequence) throw new Error("Purchase order sequence returned no value");
  const orderNumber = `PO-${orderYear(new Date())}-${sequence.value.padStart(7, "0")}`;
  return tx.purchaseOrder.create({
    data: {
      orderNumber,
      supplierId,
      ...(requestForQuotationId ? { requestForQuotationId } : {}),
      lines: { create: snapshots },
    },
    select: { id: true },
  });
}

export async function createPurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.create");

  const supplierId = field(formData, "supplierId");
  if (!supplierId) return { ok: false, error: "اختر موردًا نشطًا." };

  try {
    const lines = orderLines(formData);
    const created = await prisma.$transaction((tx) =>
      createPurchaseOrderRecord(tx, supplierId, lines),
    );
    revalidatePurchasing(created.id);
    return { ok: true, id: created.id };
  } catch (error) {
    if (prismaErrorCode(error) === "P2002") {
      return { ok: false, error: "تعذّر إنشاء رقم فريد لأمر الشراء. حاول مرة أخرى." };
    }
    return actionError(error, "تعذّر إنشاء أمر الشراء. حاول مرة أخرى.");
  }
}

type RfqLineInput = {
  productId: string;
  quantity: number;
  targetUnitPrice: string | null;
};

function rfqLines(formData: FormData): RfqLineInput[] {
  const productIds = formData.getAll("productId").map((value) => String(value).trim());
  const quantities = formData.getAll("quantity").map((value) => String(value).trim());
  const targetPrices = formData
    .getAll("targetUnitPrice")
    .map((value) => String(value).trim());
  if (
    productIds.length !== quantities.length ||
    productIds.length !== targetPrices.length ||
    productIds.length > MAX_ORDER_LINES
  ) {
    throw new PurchasingError("تحقق من أصناف وكميات وأسعار الطلب.");
  }

  const lines: RfqLineInput[] = [];
  const seenProducts = new Set<string>();
  for (let index = 0; index < productIds.length; index += 1) {
    const productId = productIds[index];
    const rawQuantity = quantities[index];
    const rawPrice = targetPrices[index];
    if (!productId && !rawQuantity && !rawPrice) continue;
    if (!productId) throw new PurchasingError("اختر صنفًا لكل كمية مدخلة.");
    const quantity = parsePositiveQuantity(rawQuantity);
    if (quantity === null) {
      throw new PurchasingError("يجب أن تكون كمية كل صنف رقمًا أكبر من صفر.");
    }
    if (seenProducts.has(productId)) {
      throw new PurchasingError("لا تكرر الصنف نفسه في طلب التسعير.");
    }
    seenProducts.add(productId);
    const targetUnitPrice = rawPrice ? parseRfqUnitPrice(rawPrice) : null;
    if (rawPrice && targetUnitPrice === null) {
      throw new PurchasingError("أدخل سعرًا مستهدفًا صالحًا أو اترك الحقل فارغًا.");
    }
    lines.push({ productId, quantity, targetUnitPrice });
  }
  if (lines.length === 0) {
    throw new PurchasingError("أضف صنفًا واحدًا على الأقل إلى طلب التسعير.");
  }
  return lines;
}

function rfqSuppliers(formData: FormData) {
  const supplierIds = formData
    .getAll("supplierId")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const uniqueIds = [...new Set(supplierIds)];
  if (uniqueIds.length === 0 || uniqueIds.length > MAX_RFQ_SUPPLIERS) {
    throw new PurchasingError("اختر موردًا واحدًا على الأقل، وبحد أقصى 50 موردًا.");
  }
  if (uniqueIds.length !== supplierIds.length) {
    throw new PurchasingError("لا تكرر المورد نفسه في طلب التسعير.");
  }
  return uniqueIds;
}

async function lockRfq(tx: TransactionClient, id: string) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "RequestForQuotation" WHERE "id" = ${id} FOR UPDATE
  `;
  if (locked.length === 0) throw new PurchasingError("طلب التسعير غير موجود.");
  const quotation = await tx.requestForQuotation.findUnique({
    where: { id },
    include: {
      sourcingRequest: { include: { lines: true } },
      lines: true,
      purchaseOrder: { select: { id: true } },
    },
  });
  if (!quotation) throw new PurchasingError("طلب التسعير غير موجود.");
  return quotation;
}

export async function createSourcingRequest(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  const title = field(formData, "title").replace(/\s+/gu, " ");
  const rawDescription = field(formData, "description");
  if (rawDescription.length > 2000) {
    return { ok: false, error: "يجب ألا يتجاوز حقل الوصف 2000 حرف." };
  }
  const description = rawDescription || null;
  const currencyCode = parseRfqCurrencyCode(field(formData, "currencyCode"));
  if (!title || title.length > 120) {
    return { ok: false, error: "أدخل عنوانًا لا يتجاوز 120 حرفًا." };
  }
  if (!currencyCode) return { ok: false, error: "رمز العملة غير صالح." };

  try {
    const supplierIds = rfqSuppliers(formData);
    const lines = rfqLines(formData);
    const created = await prisma.$transaction(async (tx) => {
      const suppliers = await tx.supplier.findMany({
        where: { id: { in: supplierIds }, isActive: true },
        select: { id: true },
      });
      if (suppliers.length !== supplierIds.length) {
        throw new PurchasingError("تأكد من اختيار موردين نشطين فقط.");
      }

      const snapshots = await productSnapshots(
        tx,
        lines.map(({ productId, quantity }) => ({ productId, quantity })),
      );
      const request = await tx.sourcingRequest.create({
        data: {
          title,
          description,
          currencyCode,
          lines: {
            create: snapshots.map((snapshot, index) => ({
              productId: snapshot.productId,
              productName: snapshot.productName,
              productSku: snapshot.productSku,
              unit: snapshot.unit,
              requestedQuantity: snapshot.orderedQuantity,
              targetUnitPrice: lines[index].targetUnitPrice,
            })),
          },
        },
        select: { id: true, lines: { select: { id: true } } },
      });
      const quotations = await tx.requestForQuotation.createManyAndReturn({
        data: supplierIds.map((supplierId) => ({
          sourcingRequestId: request.id,
          supplierId,
        })),
        select: { id: true },
      });
      await tx.requestForQuotationLine.createMany({
        data: quotations.flatMap((quotation) =>
          request.lines.map((line) => ({
            requestForQuotationId: quotation.id,
            sourcingRequestLineId: line.id,
          })),
        ),
      });
      return request;
    });
    revalidateRfq();
    return { ok: true, id: created.id };
  } catch (error) {
    return actionError(error, "تعذّر إنشاء طلب التسعير. حاول مرة أخرى.");
  }
}

export async function transitionRequestForQuotation(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  const id = field(formData, "id");
  const rawStatus = field(formData, "status");
  if (!isRequestForQuotationStatus(rawStatus)) {
    return { ok: false, error: "الحالة المطلوبة غير صالحة." };
  }
  const nextStatus: RequestForQuotationStatus = rawStatus;
  if (!id) return { ok: false, error: "طلب التسعير غير محدد." };
  if (nextStatus !== "SENT" && nextStatus !== "ACCEPTED" && nextStatus !== "REJECTED") {
    return { ok: false, error: "الحالة المطلوبة غير صالحة." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const quotation = await lockRfq(tx, id);
      if (!canTransitionRfqStatus(quotation.status, nextStatus)) {
        throw new PurchasingError("لا يمكن تغيير حالة طلب التسعير بهذه الطريقة.");
      }
      if (nextStatus === "SENT") {
        await tx.requestForQuotation.update({
          where: { id },
          data: { status: "SENT", sentAt: new Date() },
        });
        return;
      }

      const [requestLock] = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "SourcingRequest"
        WHERE "id" = ${quotation.sourcingRequestId}
        FOR UPDATE
      `;
      if (!requestLock) throw new PurchasingError("طلب التوريد غير موجود.");
      if (nextStatus === "ACCEPTED") {
        const acceptedCount = await tx.requestForQuotation.count({
          where: {
            sourcingRequestId: quotation.sourcingRequestId,
            status: "ACCEPTED",
          },
        });
        if (acceptedCount > 0) {
          throw new PurchasingError("تم اعتماد عرض آخر لهذا الطلب بالفعل.");
        }
      }
      const now = new Date();
      await tx.requestForQuotation.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(nextStatus === "ACCEPTED" ? { acceptedAt: now } : {}),
          ...(nextStatus === "REJECTED" ? { rejectedAt: now } : {}),
        },
      });
    });
    revalidateRfq(id);
    return { ok: true, id };
  } catch (error) {
    return actionError(error, "تعذّر تحديث حالة طلب التسعير.");
  }
}

export async function recordRequestForQuotation(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("supplier.manage");

  const id = field(formData, "id");
  if (!id) return { ok: false, error: "طلب التسعير غير محدد." };
  const rawDelivery = field(formData, "quotedDeliveryAt");
  const delivery = parseRfqDeliveryDate(rawDelivery);
  if (!delivery.valid) {
    return { ok: false, error: "أدخل تاريخ تسليم متوقعًا صالحًا." };
  }
  const rawPrices = formData.getAll("quotedUnitPrice").map((value) =>
    String(value).trim(),
  );
  const lineIds = formData.getAll("sourcingRequestLineId").map((value) =>
    String(value).trim(),
  );
  if (rawPrices.length === 0 || rawPrices.length !== lineIds.length) {
    return { ok: false, error: "تحقق من أسعار جميع أصناف العرض." };
  }
  const prices = new Map<string, string>();
  for (let index = 0; index < lineIds.length; index += 1) {
    const lineId = lineIds[index];
    const price = parseRfqUnitPrice(rawPrices[index]);
    if (!lineId || prices.has(lineId) || price === null) {
      return { ok: false, error: "أدخل سعرًا صالحًا لكل صنف دون تكرار." };
    }
    prices.set(lineId, price);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const quotation = await lockRfq(tx, id);
      if (quotation.status !== "SENT") {
        throw new PurchasingError("يمكن تسجيل عرض المورد بعد إرسال طلب التسعير فقط.");
      }
      if (
        quotation.lines.length !== prices.size ||
        quotation.lines.some((line) => !prices.has(line.sourcingRequestLineId))
      ) {
        throw new PurchasingError("يجب تسجيل سعر لكل صنف مطلوب.");
      }
      await tx.requestForQuotationLine.deleteMany({
        where: { requestForQuotationId: id },
      });
      await tx.requestForQuotationLine.createMany({
        data: quotation.lines.map((line) => ({
          requestForQuotationId: id,
          sourcingRequestLineId: line.sourcingRequestLineId,
          quotedUnitPrice: prices.get(line.sourcingRequestLineId),
        })),
      });
      await tx.requestForQuotation.update({
        where: { id },
        data: {
          status: "RECEIVED",
          receivedAt: new Date(),
          quotedDeliveryAt: delivery.date,
          notes: optionalField(formData, "notes", "الملاحظات", 2000),
        },
      });
    });
    revalidateRfq(id);
    return { ok: true, id };
  } catch (error) {
    return actionError(error, "تعذّر تسجيل عرض المورد.");
  }
}

export async function convertAcceptedQuotationToPurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.create");

  const id = field(formData, "id");
  if (!id) return { ok: false, error: "عرض السعر غير محدد." };

  try {
    const created = await prisma.$transaction(async (tx) => {
      const quotation = await lockRfq(tx, id);
      if (quotation.status !== "ACCEPTED") {
        throw new PurchasingError("يجب اعتماد عرض السعر قبل إنشاء أمر الشراء.");
      }
      if (quotation.purchaseOrder) {
        throw new PurchasingError("تم تحويل هذا العرض إلى أمر شراء بالفعل.");
      }
      const lines = quotation.sourcingRequest.lines.map((line) => ({
        productId: line.productId,
        quantity: line.requestedQuantity,
      }));
      return createPurchaseOrderRecord(
        tx,
        quotation.supplierId,
        lines,
        quotation.id,
      );
    });
    revalidatePurchasing(created.id);
    revalidateRfq(id);
    return { ok: true, id: created.id };
  } catch (error) {
    if (prismaErrorCode(error) === "P2002") {
      return {
        ok: false,
        error: "تم تحويل هذا العرض بالفعل أو تعذّر إنشاء أمر شراء فريد.",
      };
    }
    return actionError(error, "تعذّر تحويل العرض إلى أمر شراء.");
  }
}

async function lockPurchaseOrder(
  tx: TransactionClient,
  id: string,
) {
  const locked = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "PurchaseOrder" WHERE "id" = ${id} FOR UPDATE
  `;
  if (locked.length === 0) throw new PurchasingError("أمر الشراء غير موجود.");
  const order = await tx.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: { select: { id: true, isActive: true } },
      lines: true,
    },
  });
  if (!order) throw new PurchasingError("أمر الشراء غير موجود.");
  return order;
}

export async function updatePurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.edit_draft");

  const id = field(formData, "id");
  const supplierId = field(formData, "supplierId");
  if (!id || !supplierId) {
    return { ok: false, error: "أمر الشراء والمورد مطلوبان." };
  }

  try {
    const lines = orderLines(formData);
    await prisma.$transaction(async (tx) => {
      const order = await lockPurchaseOrder(tx, id);
      if (order.status !== "DRAFT") {
        throw new PurchasingError("يمكن تعديل أوامر المسودة فقط.");
      }
      await activeSupplier(tx, supplierId);
      const snapshots = await productSnapshots(tx, lines);
      await tx.purchaseOrderLine.deleteMany({ where: { purchaseOrderId: id } });
      await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId,
          lines: { create: snapshots },
        },
      });
    });
    revalidatePurchasing(id);
    return { ok: true, id };
  } catch (error) {
    return actionError(error, "تعذّر تحديث المسودة. حاول مرة أخرى.");
  }
}

export async function submitPurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.submit");

  const id = field(formData, "id");
  if (!id) return { ok: false, error: "أمر الشراء غير محدد." };

  try {
    await prisma.$transaction(async (tx) => {
      const order = await lockPurchaseOrder(tx, id);
      if (order.status !== "DRAFT") {
        throw new PurchasingError("لا يمكن إرسال هذا الأمر في حالته الحالية.");
      }
      if (order.lines.length === 0) {
        throw new PurchasingError("أضف صنفًا واحدًا على الأقل قبل إرسال الأمر.");
      }
      const supplier = await activeSupplier(tx, order.supplierId);
      if (!supplier.isActive) throw new PurchasingError("فعّل المورد قبل إرسال الأمر.");
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: "SUBMITTED", submittedAt: new Date() },
      });
    });
    revalidatePurchasing(id);
    return { ok: true, id };
  } catch (error) {
    return actionError(error, "تعذّر إرسال أمر الشراء. حاول مرة أخرى.");
  }
}

export async function cancelPurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.cancel");

  const id = field(formData, "id");
  if (!id) return { ok: false, error: "أمر الشراء غير محدد." };

  try {
    await prisma.$transaction(async (tx) => {
      const order = await lockPurchaseOrder(tx, id);
      if (order.status !== "DRAFT" && order.status !== "SUBMITTED") {
        throw new PurchasingError("لا يمكن إلغاء الأمر بعد بدء الاستلام.");
      }
      if (order.lines.some((line) => line.receivedQuantity > 0)) {
        throw new PurchasingError("لا يمكن إلغاء أمر يحتوي على كميات مستلمة.");
      }
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      });
    });
    revalidatePurchasing(id);
    return { ok: true, id };
  } catch (error) {
    return actionError(error, "تعذّر إلغاء أمر الشراء. حاول مرة أخرى.");
  }
}

export async function receivePurchaseOrder(
  formData: FormData,
): Promise<ActionResult> {
  await requirePermission("purchase_order.receive");

  const id = field(formData, "id");
  const receiptToken = field(formData, "receiptToken");
  if (!id) return { ok: false, error: "أمر الشراء غير محدد." };
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      receiptToken,
    )
  ) {
    return { ok: false, error: "انتهت صلاحية نموذج الاستلام. حدّث الصفحة وحاول مجددًا." };
  }

  const requested = new Map<string, number>();
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("receipt-")) continue;
    const lineId = key.slice("receipt-".length);
    if (requested.has(lineId)) {
      return { ok: false, error: "لا ترسل كمية استلام مكررة للصنف نفسه." };
    }
    const raw = String(value).trim();
    if (!raw) continue;
    const quantity = parsePositiveQuantity(raw);
    if (quantity === null) {
      return { ok: false, error: "أدخل كمية استلام صالحة وأكبر من صفر." };
    }
    requested.set(lineId, quantity);
  }
  if (requested.size === 0) {
    return { ok: false, error: "أدخل كمية استلام لصنف واحد على الأقل." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const order = await lockPurchaseOrder(tx, id);
      await recordPurchaseOrderReceipt(tx, order, receiptToken, requested);
    });
    revalidatePurchasing(id);
    return { ok: true, id };
  } catch (error) {
    if (prismaErrorCode(error) === "P2002") {
      return {
        ok: false,
        error: "تم تسجيل هذا الاستلام مسبقًا. حدّث الصفحة للتحقق من الحالة.",
      };
    }
    return actionError(error, "تعذّر تسجيل الاستلام. لم تُحدّث الكميات.");
  }
}
