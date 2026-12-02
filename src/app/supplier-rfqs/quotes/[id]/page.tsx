import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  CircleDollarSign,
  ExternalLink,
  FileCheck2,
  Truck,
} from "lucide-react";
import {
  ConvertAcceptedQuotationButton,
  RequestForQuotationResponseForm,
  RequestForQuotationTransition,
} from "@/components/purchasing/RequestForQuotationControls";
import { RequestForQuotationStatusBadge } from "@/components/purchasing/RequestForQuotationStatusBadge";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { calculateQuotationTotal } from "@/lib/supplier-rfq-state";

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 3,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});

export default async function SupplierQuotationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const principal = await requirePagePermission("supplier.read");
  await requirePagePermission("purchase_order.read");
  await connection();
  const { id } = await params;
  const quotation = await prisma.requestForQuotation.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      sentAt: true,
      receivedAt: true,
      acceptedAt: true,
      rejectedAt: true,
      quotedDeliveryAt: true,
      notes: true,
      createdAt: true,
      supplier: {
        select: {
          id: true,
          name: true,
          isActive: true,
          contactPerson: true,
          email: true,
          phone: true,
        },
      },
      sourcingRequest: {
        select: {
          id: true,
          title: true,
          currencyCode: true,
          lines: {
            select: {
              id: true,
              productName: true,
              productSku: true,
              unit: true,
              requestedQuantity: true,
              targetUnitPrice: true,
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      lines: {
        select: {
          sourcingRequestLineId: true,
          quotedUnitPrice: true,
        },
      },
      purchaseOrder: { select: { id: true, orderNumber: true } },
    },
  });
  if (!quotation) notFound();

  const currencyCode = quotation.sourcingRequest.currencyCode;
  const currencyFormatter = new Intl.NumberFormat("ar-DZ", {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: 2,
  });
  const priceLines = quotation.sourcingRequest.lines.map((line) => ({
    quantity: line.requestedQuantity,
    quotedUnitPrice:
      quotation.lines
        .find((quoteLine) => quoteLine.sourcingRequestLineId === line.id)
        ?.quotedUnitPrice?.toString() ?? null,
  }));
  const total = calculateQuotationTotal(priceLines);
  const canManage = hasPermission(principal.role, "supplier.manage");
  const canConvert = hasPermission(principal.role, "purchase_order.create");

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
      <Link
        href={`/supplier-rfqs/${quotation.sourcingRequest.id}`}
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white"
      >
        <ArrowRight aria-hidden="true" className="size-4" />
        المقارنة · {quotation.sourcingRequest.title}
      </Link>

      <header className="rounded-2xl border border-white/[0.08] bg-slate-900/75 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.14em] text-sky-300">
              عرض مورد
            </p>
            <h1 className="text-2xl font-semibold text-white sm:text-3xl">
              {quotation.supplier.name}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <RequestForQuotationStatusBadge status={quotation.status} />
              <Link
                href={`/suppliers/${quotation.supplier.id}`}
                className="inline-flex items-center gap-1 text-xs text-sky-300 hover:text-sky-200"
              >
                ملف المورد
                <ExternalLink aria-hidden="true" className="size-3" />
              </Link>
            </div>
            <p className="mt-4 text-sm text-slate-400">
              طلب مرتبط:{" "}
              <Link
                href={`/supplier-rfqs/${quotation.sourcingRequest.id}`}
                className="text-slate-200 hover:text-sky-200"
              >
                {quotation.sourcingRequest.title}
              </Link>
            </p>
          </div>
          <div className="grid min-w-52 gap-3 rounded-xl border border-white/[0.06] bg-slate-950/60 p-4">
            <p className="flex items-center justify-between gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <CircleDollarSign aria-hidden="true" className="size-4 text-sky-300" />
                قيمة العرض
              </span>
              <span className="text-sm font-semibold text-white">
                {total === null ? "غير مكتمل" : currencyFormatter.format(total)}
              </span>
            </p>
            <p className="flex items-center justify-between gap-3 text-xs text-slate-400">
              <span className="inline-flex items-center gap-2">
                <Truck aria-hidden="true" className="size-4 text-amber-300" />
                التسليم
              </span>
              <span className="text-sm text-slate-200">
                {quotation.quotedDeliveryAt
                  ? dateFormatter.format(quotation.quotedDeliveryAt)
                  : "غير محدد"}
              </span>
            </p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 border-t border-white/[0.06] pt-5 text-sm sm:grid-cols-3">
          <p>
            <span className="block text-xs text-slate-500">الشخص المسؤول</span>
            <span className="mt-1 block text-slate-200">
              {quotation.supplier.contactPerson || "غير مسجل"}
            </span>
          </p>
          <p>
            <span className="block text-xs text-slate-500">البريد الإلكتروني</span>
            <span className="mt-1 block break-all text-slate-200" dir="ltr">
              {quotation.supplier.email || "غير مسجل"}
            </span>
          </p>
          <p>
            <span className="block text-xs text-slate-500">الهاتف</span>
            <span className="mt-1 block text-slate-200" dir="ltr">
              {quotation.supplier.phone || "غير مسجل"}
            </span>
          </p>
        </div>
      </header>

      {canManage && quotation.status === "DRAFT" && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-sky-400/15 bg-sky-400/[0.04] p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              إرسال طلب التسعير
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              سجّل الإرسال بعد التواصل مع المورد خارج النظام. لا يرسل PROgestic بريدًا
              إلكترونيًا تلقائيًا.
            </p>
          </div>
          <RequestForQuotationTransition
            quotationId={quotation.id}
            status="SENT"
            label="تسجيل الإرسال"
          />
        </section>
      )}

      {canManage && quotation.status === "SENT" && (
        <section className="space-y-4 rounded-xl border border-white/[0.08] bg-slate-900/70 p-4 sm:p-5">
          <div>
            <h2 className="text-lg font-semibold text-white">
              تسجيل رد المورد
            </h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              أدخل أسعار الوحدات كما وردت من المورد. يجب إدخال سعر لكل صنف قبل
              تسجيل العرض كمستلم.
            </p>
          </div>
          <RequestForQuotationResponseForm
            quotationId={quotation.id}
            currencyCode={currencyCode}
            lines={quotation.sourcingRequest.lines.map((line) => ({
              sourcingRequestLineId: line.id,
              productName: line.productName,
              productSku: line.productSku,
              unit: line.unit,
              requestedQuantity: line.requestedQuantity,
              targetUnitPrice: line.targetUnitPrice?.toString() ?? null,
              quotedUnitPrice:
                quotation.lines
                  .find((quoteLine) => quoteLine.sourcingRequestLineId === line.id)
                  ?.quotedUnitPrice?.toString() ?? null,
            }))}
          />
        </section>
      )}

      {canManage && quotation.status === "RECEIVED" && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              حسم تقييم العرض
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">
              اعتمد هذا العرض لاختياره لهذا الاحتياج، أو سجّله كمرفوض.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <RequestForQuotationTransition
              quotationId={quotation.id}
              status="ACCEPTED"
              label="اعتماد العرض"
            />
            <RequestForQuotationTransition
              quotationId={quotation.id}
              status="REJECTED"
              label="رفض العرض"
              variant="destructive"
            />
          </div>
        </section>
      )}

      {quotation.status === "ACCEPTED" && (
        <section className="rounded-xl border border-emerald-400/15 bg-emerald-400/[0.04] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-200">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                العرض معتمد
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {quotation.acceptedAt
                  ? `تاريخ الاعتماد ${dateFormatter.format(quotation.acceptedAt)}`
                  : "تم اعتماد هذا العرض."}
              </p>
            </div>
            {quotation.purchaseOrder ? (
              <Link
                href={`/purchase-orders/${quotation.purchaseOrder.id}`}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-300/20 px-3 py-2 text-sm font-medium text-emerald-200 hover:bg-emerald-300/[0.06]"
              >
                فتح أمر {quotation.purchaseOrder.orderNumber}
                <ExternalLink aria-hidden="true" className="size-4" />
              </Link>
            ) : canConvert ? (
              <ConvertAcceptedQuotationButton quotationId={quotation.id} />
            ) : (
              <p className="text-xs text-slate-400">
                لا تملك صلاحية إنشاء أمر شراء من هذا العرض.
              </p>
            )}
          </div>
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/70">
        <div className="border-b border-white/[0.06] p-4 sm:p-5">
          <h2 className="text-lg font-semibold text-white">تفاصيل الأسعار</h2>
          <p className="mt-1 text-sm text-slate-400">
            الكميات من طلب التوريد الموحد، وأسعار المورد بهذه العملة: {currencyCode}.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-start text-sm">
            <thead className="bg-white/[0.025] text-xs text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  الصنف
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  الكمية المطلوبة
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  السعر المستهدف
                </th>
                <th scope="col" className="px-4 py-3 text-start font-medium">
                  سعر الوحدة المعروض
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {quotation.sourcingRequest.lines.map((line) => {
                const quotedPrice = quotation.lines.find(
                  (quoteLine) => quoteLine.sourcingRequestLineId === line.id,
                )?.quotedUnitPrice;
                return (
                  <tr key={line.id}>
                    <th scope="row" className="px-4 py-4 text-start">
                      <span className="block font-medium text-slate-100">
                        {line.productName}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500" dir="ltr">
                        {line.productSku}
                      </span>
                    </th>
                    <td className="px-4 py-4 text-slate-300">
                      {numberFormatter.format(line.requestedQuantity)} {line.unit}
                    </td>
                    <td className="px-4 py-4 text-slate-400">
                      {line.targetUnitPrice
                        ? currencyFormatter.format(Number(line.targetUnitPrice))
                        : "غير محدد"}
                    </td>
                    <td className="px-4 py-4 font-medium text-white">
                      {quotedPrice
                        ? currencyFormatter.format(Number(quotedPrice))
                        : "لم يُسجل"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-white/[0.08] bg-white/[0.025]">
              <tr>
                <th scope="row" colSpan={3} className="px-4 py-4 text-start text-slate-300">
                  إجمالي العرض
                </th>
                <td className="px-4 py-4 font-semibold text-white">
                  {total === null ? "غير مكتمل" : currencyFormatter.format(total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {quotation.notes && (
        <section className="rounded-xl border border-white/[0.08] bg-slate-900/70 p-4">
          <h2 className="text-sm font-semibold text-slate-200">ملاحظات العرض</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-400">
            {quotation.notes}
          </p>
        </section>
      )}

      {quotation.status === "REJECTED" && (
        <p className="flex items-center gap-2 rounded-xl border border-rose-400/15 bg-rose-400/[0.04] p-4 text-sm text-rose-200">
          <FileCheck2 aria-hidden="true" className="size-4" />
          تم رفض هذا العرض
          {quotation.rejectedAt
            ? ` في ${dateFormatter.format(quotation.rejectedAt)}.`
            : "."}
        </p>
      )}
    </main>
  );
}
