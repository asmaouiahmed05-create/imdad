import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ArrowRight, BadgeCheck, CircleDollarSign, PackageSearch } from "lucide-react";
import { RequestForQuotationStatusBadge } from "@/components/purchasing/RequestForQuotationStatusBadge";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/authz";
import { calculateQuotationTotal } from "@/lib/supplier-rfq-state";

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 3,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});

export default async function SourcingRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePagePermission("supplier.read");
  await requirePagePermission("purchase_order.read");
  await connection();
  const { id } = await params;
  const request = await prisma.sourcingRequest.findUnique({
    where: { id },
    select: {
      id: true,
      title: true,
      description: true,
      currencyCode: true,
      createdAt: true,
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
      quotations: {
        select: {
          id: true,
          status: true,
          quotedDeliveryAt: true,
          notes: true,
          supplier: { select: { id: true, name: true, isActive: true } },
          purchaseOrder: { select: { id: true, orderNumber: true } },
          lines: {
            select: {
              sourcingRequestLineId: true,
              quotedUnitPrice: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!request) notFound();

  const currencyFormatter = new Intl.NumberFormat("ar-DZ", {
    style: "currency",
    currency: request.currencyCode,
    maximumFractionDigits: 2,
  });
  const quotes = request.quotations.map((quote) => ({
    ...quote,
    total: calculateQuotationTotal(
      request.lines.map((line) => ({
        quantity: line.requestedQuantity,
        quotedUnitPrice:
          quote.lines.find(
            (quoteLine) => quoteLine.sourcingRequestLineId === line.id,
          )?.quotedUnitPrice?.toString() ?? null,
      })),
    ),
  }));
  const comparableQuotes = quotes.filter(
    (quote) =>
      quote.status === "RECEIVED" ||
      quote.status === "ACCEPTED" ||
      quote.status === "REJECTED",
  );
  const lowestTotal = comparableQuotes
    .filter((quote) => quote.total !== null)
    .reduce<number | null>(
      (lowest, quote) =>
        lowest === null || (quote.total !== null && quote.total < lowest)
          ? quote.total
          : lowest,
      null,
    );

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <Link
        href="/supplier-rfqs"
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white"
      >
        <ArrowRight aria-hidden="true" className="size-4" />
        طلبات عروض الأسعار
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-5">
        <div className="max-w-3xl">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-sky-300">
            <PackageSearch aria-hidden="true" className="size-4" />
            مقارنة عروض الموردين
          </div>
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">
            {request.title}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            أُنشئ {dateFormatter.format(request.createdAt)} ·{" "}
            {request.currencyCode} · {numberFormatter.format(request.lines.length)}{" "}
            أصناف · {numberFormatter.format(request.quotations.length)} موردين
          </p>
          {request.description && (
            <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-300">
              {request.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <div className="rounded-xl border border-white/[0.08] bg-slate-900/70 px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <CircleDollarSign aria-hidden="true" className="size-4 text-sky-300" />
              أقل إجمالي مكتمل
            </p>
            <p className="mt-1 text-lg font-semibold text-white">
              {lowestTotal === null
                ? "بانتظار عروض مكتملة"
                : currencyFormatter.format(lowestTotal)}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-slate-900/70 px-4 py-3">
            <p className="flex items-center gap-2 text-xs text-slate-400">
              <BadgeCheck aria-hidden="true" className="size-4 text-emerald-300" />
              عروض قابلة للمقارنة
            </p>
            <p className="mt-1 text-lg font-semibold text-white">
              {numberFormatter.format(comparableQuotes.length)}
            </p>
          </div>
        </div>
      </header>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-white">ملخص الموردين</h2>
          <p className="mt-1 text-sm text-slate-400">
            سجل العرض يوضح حالة الرد وموعد التسليم، ويمكن فتحه لتسجيل العرض أو
            اعتماد السعر.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {quotes.map((quote) => (
            <article
              key={quote.id}
              className="rounded-2xl border border-white/[0.08] bg-slate-900/70 p-4 transition-colors hover:border-sky-400/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link
                    href={`/suppliers/${quote.supplier.id}`}
                    className="truncate font-semibold text-white hover:text-sky-200"
                  >
                    {quote.supplier.name}
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    {quote.supplier.isActive ? "مورد نشط" : "مورد غير نشط"}
                  </p>
                </div>
                <RequestForQuotationStatusBadge status={quote.status} />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4">
                <div>
                  <p className="text-xs text-slate-500">إجمالي العرض</p>
                  <p className="mt-1 text-sm font-semibold text-slate-100">
                    {quote.total === null
                      ? "غير مكتمل"
                      : currencyFormatter.format(quote.total)}
                  </p>
                  {quote.total !== null && quote.total === lowestTotal && (
                    <span className="mt-1 inline-block text-[11px] font-medium text-emerald-300">
                      الأقل ضمن العروض المكتملة
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-500">التسليم المتوقع</p>
                  <p className="mt-1 text-sm text-slate-200">
                    {quote.quotedDeliveryAt
                      ? dateFormatter.format(quote.quotedDeliveryAt)
                      : "غير محدد"}
                  </p>
                </div>
              </div>
              {quote.purchaseOrder && (
                <Link
                  href={`/purchase-orders/${quote.purchaseOrder.id}`}
                  className="mt-3 inline-flex text-xs text-emerald-300 hover:text-emerald-200"
                >
                  أمر شراء {quote.purchaseOrder.orderNumber}
                </Link>
              )}
              {quote.notes && (
                <p className="mt-3 line-clamp-2 text-xs leading-5 text-slate-400">
                  {quote.notes}
                </p>
              )}
              <Link
                href={`/supplier-rfqs/quotes/${quote.id}`}
                className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-sky-400/30 hover:bg-sky-400/[0.04] hover:text-sky-200"
              >
                فتح سجل العرض
              </Link>
            </article>
          ))}
          {quotes.length === 0 && (
            <p className="rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-400">
              لا توجد عروض موردين مرتبطة بهذا الطلب.
            </p>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/70">
        <div className="border-b border-white/[0.06] p-4 sm:p-5">
          <h2 className="text-lg font-semibold text-white">مصفوفة مقارنة الأسعار</h2>
          <p className="mt-1 text-sm text-slate-400">
            السعر مضروبًا في الكمية المطلوبة. يتم تمييز الأقل لكل صنف بين
            العروض المستلمة أو المحسومة فقط؛ العروض غير المكتملة لا تدخل في
            إجمالي المقارنة.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-start text-sm">
            <thead>
              <tr className="bg-white/[0.025] text-xs text-slate-400">
                <th scope="col" className="min-w-56 px-4 py-3 font-medium">
                  الصنف والكمية
                </th>
                {quotes.map((quote) => (
                  <th
                    key={quote.id}
                    scope="col"
                    className="min-w-48 px-4 py-3 text-start font-medium"
                  >
                    <span className="block truncate text-slate-200">
                      {quote.supplier.name}
                    </span>
                    <span className="mt-1 block">
                      <RequestForQuotationStatusBadge status={quote.status} />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {request.lines.map((line) => {
                const prices = quotes.map((quote) => {
                  const amount = quote.lines.find(
                    (quoteLine) =>
                      quoteLine.sourcingRequestLineId === line.id,
                  )?.quotedUnitPrice;
                  return {
                    quote,
                    amount: amount ? Number(amount) : null,
                  };
                });
                const comparablePrices = prices
                  .filter(
                    ({ quote, amount }) =>
                      amount !== null &&
                      (quote.status === "RECEIVED" ||
                        quote.status === "ACCEPTED" ||
                        quote.status === "REJECTED"),
                  )
                  .map(({ amount }) => ({
                    amount: (amount ?? 0) * line.requestedQuantity,
                  }));
                const lowestLineAmount = comparablePrices.reduce<number | null>(
                  (lowest, price) =>
                    lowest === null || price.amount < lowest
                      ? price.amount
                      : lowest,
                  null,
                );
                return (
                  <tr key={line.id} className="align-top">
                    <th scope="row" className="px-4 py-4 text-start">
                      <span className="block font-medium text-slate-100">
                        {line.productName}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500" dir="ltr">
                        {line.productSku}
                      </span>
                      <span className="mt-2 inline-flex rounded-md bg-white/[0.04] px-2 py-1 text-xs text-slate-300">
                        {numberFormatter.format(line.requestedQuantity)} {line.unit}
                      </span>
                      {line.targetUnitPrice && (
                        <span className="mt-1 block text-xs text-slate-500">
                          مستهدف: {line.targetUnitPrice.toString()} {request.currencyCode}
                        </span>
                      )}
                    </th>
                    {prices.map(({ quote, amount }) => {
                      const lineTotal =
                        (amount ?? 0) * line.requestedQuantity;
                      const canCompare =
                        quote.status === "RECEIVED" ||
                        quote.status === "ACCEPTED" ||
                        quote.status === "REJECTED";
                      return (
                        <td key={quote.id} className="px-4 py-4">
                          {amount === null ? (
                            <span className="text-slate-600">—</span>
                          ) : (
                            <>
                              <span
                                className={`block font-medium ${
                                  canCompare && lineTotal === lowestLineAmount
                                    ? "text-emerald-300"
                                    : "text-slate-100"
                                }`}
                              >
                                {currencyFormatter.format(lineTotal)}
                              </span>
                              <span className="mt-1 block text-xs text-slate-500">
                                {currencyFormatter.format(amount)} / وحدة
                              </span>
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-white/[0.08] bg-white/[0.025]">
              <tr>
                <th scope="row" className="px-4 py-4 text-start text-slate-300">
                  إجمالي العرض
                </th>
                {quotes.map((quote) => (
                  <td key={quote.id} className="px-4 py-4">
                    <span
                      className={`font-semibold ${
                        quote.total !== null && quote.total === lowestTotal
                          ? "text-emerald-300"
                          : "text-white"
                      }`}
                    >
                      {quote.total === null
                        ? "غير مكتمل"
                        : currencyFormatter.format(quote.total)}
                    </span>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </main>
  );
}
