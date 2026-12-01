import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  FileText,
  Info,
  Mail,
  Package,
  PackageCheck,
  Pencil,
  Phone,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PurchaseOrderLines } from "@/components/purchasing/PurchaseOrderLines";
import { PurchaseOrderReceiptForm } from "@/components/purchasing/PurchaseOrderReceiptForm";
import { PurchaseOrderReceiptHistory } from "@/components/purchasing/PurchaseOrderReceiptHistory";
import { PurchaseOrderStatusBadge } from "@/components/purchasing/PurchaseOrderStatusBadge";
import { PurchaseOrderTransitions } from "@/components/purchasing/PurchaseOrderTransitions";
import {
  PurchaseOrderWorkflow,
  SmartRecordLink,
} from "@/components/purchasing/PurchaseOrderWorkflow";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";

const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const dateTimeFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});
export default async function PurchaseOrderDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const principal = await requirePagePermission("purchase_order.read");
  const canEditDraft = hasPermission(principal.role, "purchase_order.edit_draft");
  const canSubmit = hasPermission(principal.role, "purchase_order.submit");
  const canCancel = hasPermission(principal.role, "purchase_order.cancel");
  const canReceive = hasPermission(principal.role, "purchase_order.receive");
  const canReadInventory = hasPermission(principal.role, "inventory.read");
  await connection();
  const { id } = await params;
  const order = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      supplier: {
        select: {
          id: true,
          name: true,
          contactPerson: true,
          phone: true,
          email: true,
          address: true,
          isActive: true,
        },
      },
      lines: {
        include: {
          product: { select: { id: true, name: true, sku: true } },
        },
        orderBy: { createdAt: "asc" },
      },
      receipts: {
        select: {
          id: true,
          createdAt: true,
          movements: {
            select: {
              id: true,
              quantity: true,
              createdAt: true,
              reference: true,
              product: { select: { name: true, sku: true, unit: true } },
              purchaseOrderLine: {
                select: { productName: true, productSku: true, unit: true },
              },
            },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
      },
      _count: { select: { receipts: true } },
    },
  });
  if (!order) notFound();

  const lineCount = order.lines.length;
  const canRecordReceipt =
    canReceive &&
    (order.status === "SUBMITTED" ||
      order.status === "PARTIALLY_RECEIVED") &&
    order.lines.some((line) => line.receivedQuantity < line.orderedQuantity);

  return (
    <main className="mx-auto w-full max-w-[1480px] space-y-5 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <nav aria-label="مسار التنقل" className="text-sm text-muted-foreground">
        <Link
          href="/purchase-orders"
          className="transition-colors hover:text-foreground"
        >
          أوامر الشراء
        </Link>
        <span aria-hidden="true" className="mx-2 text-border">/</span>
        <span dir="ltr" className="font-mono font-medium text-foreground">
          {order.orderNumber}
        </span>
      </nav>

      <header className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:px-7">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold tracking-wide text-primary">
                أمر شراء
              </span>
              <span aria-hidden="true" className="text-border">·</span>
              <span className="text-xs text-muted-foreground">
                {dateTimeFormatter.format(order.createdAt)}
              </span>
              <PurchaseOrderStatusBadge status={order.status} light />
            </div>

            <h1
              dir="ltr"
              className="mt-2 text-start font-mono text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {order.orderNumber}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <Link
                href={`/suppliers/${order.supplier.id}`}
                className="inline-flex items-center gap-2 rounded-md text-sm font-semibold text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <Building2 aria-hidden="true" className="size-4" />
                {order.supplier.name}
                <ArrowUpRight aria-hidden="true" className="size-3.5" />
              </Link>
              {order.supplier.contactPerson && (
                <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                  <span className="text-border">·</span>
                  {order.supplier.contactPerson}
                </span>
              )}
              {order.supplier.phone && (
                <a
                  href={`tel:${order.supplier.phone}`}
                  dir="auto"
                  className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
                >
                  <Phone aria-hidden="true" className="size-3.5" />
                  {order.supplier.phone}
                </a>
              )}
              {order.supplier.email && (
                <a
                  href={`mailto:${order.supplier.email}`}
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
                >
                  <Mail aria-hidden="true" className="size-3.5" />
                  {order.supplier.email}
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {order.status === "DRAFT" && canEditDraft && (
              <Button
                variant="outline"
                render={<Link href={`/purchase-orders/${id}/edit`} />}
              >
                <Pencil aria-hidden="true" />
                تعديل المسودة
              </Button>
            )}
            <PurchaseOrderTransitions
              id={id}
              status={order.status}
              canSubmit={
                canSubmit && lineCount > 0 && order.supplier.isActive
              }
              canCancel={canCancel}
            />
          </div>
        </div>

        {order.status === "DRAFT" &&
          !order.supplier.isActive &&
          canSubmit && (
            <p
              role="note"
              className="border-t border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 sm:px-7"
            >
              لا يمكن إرسال المسودة لأن المورد غير نشط.{" "}
              <Link
                href={`/suppliers/${order.supplier.id}`}
                className="font-semibold underline underline-offset-2"
              >
                افتح ملف المورد
              </Link>{" "}
              لتفعيل التعامل معه.
            </p>
          )}

        <div className="grid gap-4 border-t border-border bg-muted/20 px-5 py-4 sm:grid-cols-2 sm:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(260px,0.65fr)]">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <CalendarDays
                aria-hidden="true"
                className="mt-0.5 size-4 text-muted-foreground"
              />
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  تاريخ الطلب
                </p>
                <p className="mt-1 text-sm font-medium text-foreground">
                  {dateFormatter.format(order.createdAt)}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Truck
                aria-hidden="true"
                className="mt-0.5 size-4 text-muted-foreground"
              />
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  موعد التسليم المتوقع
                </p>
                <p className="mt-1 text-sm font-medium text-muted-foreground">
                  غير مسجل لهذا الأمر
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-start gap-2.5 border-t border-border pt-3 sm:border-t-0 sm:border-s sm:pt-0 sm:ps-5">
            <Info
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-primary"
            />
            <div>
              <p className="text-[11px] font-medium text-muted-foreground">
                القيمة الإجمالية والعملة
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                غير مسجلة في النظام
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                نموذج أمر الشراء الحالي يتتبع الأصناف والكميات فقط، ولا يحفظ أسعارًا أو ضرائب أو عملة.
              </p>
            </div>
          </div>
        </div>

        <PurchaseOrderWorkflow
          status={order.status}
          wasSubmitted={order.submittedAt !== null}
        />

        <nav
          aria-label="الانتقال إلى سجلات الأمر"
          className="flex flex-wrap items-stretch gap-1 border-t border-border px-3 py-2 sm:px-5 lg:px-6"
        >
          <SmartRecordLink
            href={`/suppliers/${order.supplier.id}`}
            icon={Building2}
            label="ملف المورد"
            count={1}
            tone="bg-primary/8 text-primary"
          />
          <SmartRecordLink
            href="#order-lines"
            icon={Package}
            label="أصناف الأمر"
            count={lineCount}
            tone="bg-sky-50 text-sky-700"
          />
          <SmartRecordLink
            href="#receipt-history"
            icon={PackageCheck}
            label="سجلات الاستلام"
            count={order._count.receipts}
            tone="bg-emerald-50 text-emerald-700"
          />
        </nav>
      </header>

      <section
        id="order-information"
        className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]"
      >
        <div className="rounded-xl border border-border bg-card px-5 py-4 shadow-[var(--shadow-card)] sm:px-6">
          <div className="mb-3 flex items-center gap-2">
            <FileText aria-hidden="true" className="size-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">معلومات الأمر</h2>
          </div>
          <dl className="grid gap-x-8 sm:grid-cols-2">
            <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
              <dt className="text-xs text-muted-foreground">المورد</dt>
              <dd className="min-w-0 text-end">
                <Link
                  href={`/suppliers/${order.supplier.id}`}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  {order.supplier.name}
                </Link>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
              <dt className="text-xs text-muted-foreground">رقم المرجع</dt>
              <dd dir="ltr" className="font-mono text-xs font-medium text-foreground">
                {order.orderNumber}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
              <dt className="text-xs text-muted-foreground">تاريخ الإنشاء</dt>
              <dd className="text-sm font-medium text-foreground">
                {dateTimeFormatter.format(order.createdAt)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
              <dt className="text-xs text-muted-foreground">تاريخ الإرسال</dt>
              <dd className="text-sm font-medium text-foreground">
                {order.submittedAt
                  ? dateTimeFormatter.format(order.submittedAt)
                  : "لم يُرسل بعد"}
              </dd>
            </div>
            {order.receivedAt && (
              <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
                <dt className="text-xs text-muted-foreground">اكتمال الاستلام</dt>
                <dd className="text-sm font-medium text-emerald-700">
                  {dateTimeFormatter.format(order.receivedAt)}
                </dd>
              </div>
            )}
            {order.cancelledAt && (
              <div className="flex items-baseline justify-between gap-3 border-b border-border/70 py-2.5">
                <dt className="text-xs text-muted-foreground">تاريخ الإلغاء</dt>
                <dd className="text-sm font-medium text-rose-700">
                  {dateTimeFormatter.format(order.cancelledAt)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <aside className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800">
              <Info aria-hidden="true" className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                البيانات التجارية
              </h2>
              <p className="mt-1 text-xs leading-5 text-amber-900/80">
                لا يتضمن سجل الأمر سعر الوحدة أو الضرائب أو العملة، لذلك لا يمكن حساب إجمالي مالي موثوق.
                كما أن تاريخ التسليم المتوقع غير محفوظ في البيانات الحالية.
              </p>
            </div>
          </div>
        </aside>
      </section>

      <PurchaseOrderLines
        lines={order.lines}
        orderStatus={order.status}
        orderId={id}
        canReadInventory={canReadInventory}
        canEditDraft={canEditDraft}
      />

      {canRecordReceipt && (
        <section
          id="record-receipt"
          className="scroll-mt-24 overflow-hidden rounded-xl border border-primary/20 bg-card shadow-[var(--shadow-card)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border bg-primary/[0.03] px-5 py-4 sm:px-6">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <PackageCheck aria-hidden="true" className="size-4.5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  تسجيل استلام
                </h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  أدخل الكميات التي وصلت في هذه الدفعة فقط؛ لا يمكن تجاوز المتبقي لكل صنف.
                </p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="border-primary/20 bg-card text-primary"
            >
              {order.status === "PARTIALLY_RECEIVED"
                ? "استلام جزئي مسموح"
                : "بانتظار أول استلام"}
            </Badge>
          </div>
          <div className="p-5 sm:p-6">
            <PurchaseOrderReceiptForm
              id={id}
              receiptToken={randomUUID()}
              lines={order.lines.map((line) => ({
                id: line.id,
                productName: line.productName,
                productSku: line.productSku,
                unit: line.unit,
                orderedQuantity: line.orderedQuantity,
                receivedQuantity: line.receivedQuantity,
              }))}
            />
          </div>
        </section>
      )}

      <PurchaseOrderReceiptHistory
        receipts={order.receipts}
        receiptCount={order._count.receipts}
        orderStatus={order.status}
        canRecordReceipt={canRecordReceipt}
      />
    </main>
  );
}
