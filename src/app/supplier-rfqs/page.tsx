import Link from "next/link";
import { connection } from "next/server";
import { ArrowUpRight, FileText, Plus, Search, Send, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RequestForQuotationStatusBadge } from "@/components/purchasing/RequestForQuotationStatusBadge";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/authz";
import { hasPermission } from "@/lib/authorization";
import {
  isRequestForQuotationStatus,
  type RequestForQuotationStatus,
} from "@/lib/supplier-rfq-state";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 20;
const numberFormatter = new Intl.NumberFormat("ar-DZ");
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const statusNames: Record<RequestForQuotationStatus, string> = {
  DRAFT: "مسودة",
  SENT: "مرسل",
  RECEIVED: "مستلم",
  ACCEPTED: "معتمد",
  REJECTED: "مرفوض",
};
const statuses = Object.keys(statusNames) as RequestForQuotationStatus[];

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function pageHref(query: string, status: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/supplier-rfqs?${search}` : "/supplier-rfqs";
}

export default async function SupplierRfqsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("supplier.read");
  await requirePagePermission("purchase_order.read");
  await connection();
  const params = await searchParams;
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const requestedStatus = firstValue(params.status) ?? "all";
  const status = isRequestForQuotationStatus(requestedStatus)
    ? requestedStatus
    : "all";
  const rawPage = firstValue(params.page) ?? "";
  const parsedPage = /^\d+$/u.test(rawPage) ? Number(rawPage) : 1;
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const where = {
    AND: [
      ...(query
        ? [
            {
              OR: [
                { title: { contains: query, mode: "insensitive" as const } },
                {
                  quotations: {
                    some: {
                      supplier: {
                        name: {
                          contains: query,
                          mode: "insensitive" as const,
                        },
                      },
                    },
                  },
                },
              ],
            },
          ]
        : []),
      ...(status !== "all"
        ? [{ quotations: { some: { status } } }]
        : []),
    ],
  };
  const [count, totalRequests, sentQuotes, receivedQuotes] = await Promise.all([
    prisma.sourcingRequest.count({ where }),
    prisma.sourcingRequest.count(),
    prisma.requestForQuotation.count({ where: { status: "SENT" } }),
    prisma.requestForQuotation.count({ where: { status: "RECEIVED" } }),
  ]);
  const totalPages = Math.ceil(count / PAGE_SIZE);
  const currentPage = totalPages === 0 ? 1 : Math.min(page, totalPages);
  const requests = await prisma.sourcingRequest.findMany({
    where,
    select: {
      id: true,
      title: true,
      currencyCode: true,
      createdAt: true,
      _count: { select: { lines: true, quotations: true } },
      quotations: {
        select: {
          id: true,
          status: true,
          supplier: { select: { name: true } },
          purchaseOrder: { select: { orderNumber: true } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const canManage = hasPermission(principal.role, "supplier.manage");
  const start = count ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(currentPage * PAGE_SIZE, count);

  return (
    <main className="mx-auto w-full max-w-[1500px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-sky-300">
            <Workflow aria-hidden="true" className="size-4" />
            التوريد والمشتريات
          </div>
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">
            طلبات عروض الأسعار
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            اجمع عروض الموردين على احتياج موحد، ثم قارن الأسعار وموعد التسليم قبل
            اعتماد العرض وإنشاء أمر الشراء.
          </p>
        </div>
        {canManage && (
          <Button render={<Link href="/supplier-rfqs/new" />}>
            <Plus aria-hidden="true" />
            طلب تسعير جديد
          </Button>
        )}
      </header>

      <section
        aria-label="ملخص عروض الأسعار"
        className="grid gap-3 sm:grid-cols-3"
      >
        {[
          {
            label: "طلبات التوريد",
            value: totalRequests,
            icon: FileText,
            tone: "text-sky-300",
          },
          {
            label: "بانتظار عروض الموردين",
            value: sentQuotes,
            icon: Send,
            tone: "text-amber-300",
          },
          {
            label: "عروض جاهزة للمقارنة",
            value: receivedQuotes,
            icon: Workflow,
            tone: "text-emerald-300",
          },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div
            key={label}
            className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-slate-900/65 px-4 py-3"
          >
            <div>
              <p className="text-xs text-slate-400">{label}</p>
              <p className="mt-1 text-xl font-semibold text-white">
                {numberFormatter.format(value)}
              </p>
            </div>
            <Icon aria-hidden="true" className={`size-5 ${tone}`} />
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/70">
        <form
          method="get"
          action="/supplier-rfqs"
          className="flex flex-wrap items-end gap-3 border-b border-white/[0.06] p-4 sm:p-5"
        >
          <label className="grid min-w-56 flex-1 gap-1.5 text-xs text-slate-400">
            البحث بعنوان الطلب أو المورد
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
              />
              <input
                name="q"
                type="search"
                maxLength={100}
                defaultValue={query}
                placeholder="اسم الاحتياج أو المورد..."
                className="h-10 w-full rounded-lg border border-white/[0.1] bg-slate-950 ps-10 pe-3 text-sm text-slate-100 outline-none focus-visible:border-sky-400/50 focus-visible:ring-2 focus-visible:ring-sky-400/20"
              />
            </div>
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400">
            حالة عروض الموردين
            <select
              name="status"
              defaultValue={status}
              className="h-10 min-w-44 rounded-lg border border-white/[0.1] bg-slate-950 px-3 text-sm text-slate-100 outline-none focus-visible:border-sky-400/50 focus-visible:ring-2 focus-visible:ring-sky-400/20"
            >
              <option value="all">جميع الحالات</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {statusNames[value]}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            تطبيق
          </Button>
          {(query || status !== "all") && (
            <Link
              href="/supplier-rfqs"
              className="px-2 py-2 text-sm text-sky-300 hover:text-sky-200"
            >
              مسح الفلاتر
            </Link>
          )}
        </form>

        <div className="divide-y divide-white/[0.06]">
          {requests.map((request) => {
            const receivedCount = request.quotations.filter(
              (quotation) => quotation.status === "RECEIVED",
            ).length;
            const acceptedOrder = request.quotations.find(
              (quotation) => quotation.purchaseOrder,
            )?.purchaseOrder;
            return (
              <article
                key={request.id}
                className="grid gap-4 p-4 transition-colors hover:bg-white/[0.025] sm:grid-cols-[minmax(0,1.3fr)_minmax(15rem,1fr)_auto] sm:items-center sm:px-5"
              >
                <div className="min-w-0">
                  <Link
                    href={`/supplier-rfqs/${request.id}`}
                    className="group inline-flex items-center gap-2 font-semibold text-white hover:text-sky-200"
                  >
                    <span className="truncate">{request.title}</span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-slate-500 transition-colors group-hover:text-sky-300"
                    />
                  </Link>
                  <p className="mt-1 text-xs text-slate-500">
                    {dateFormatter.format(request.createdAt)} ·{" "}
                    {numberFormatter.format(request._count.lines)} أصناف ·{" "}
                    {numberFormatter.format(request._count.quotations)} موردين ·{" "}
                    {request.currencyCode}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {request.quotations.slice(0, 3).map((quotation) => (
                    <span
                      key={quotation.id}
                      className="inline-flex max-w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300"
                    >
                      <span className="max-w-32 truncate">
                        {quotation.supplier.name}
                      </span>
                      <RequestForQuotationStatusBadge status={quotation.status} />
                    </span>
                  ))}
                  {request.quotations.length > 3 && (
                    <span className="text-xs text-slate-500">
                      +{numberFormatter.format(request.quotations.length - 3)}
                    </span>
                  )}
                  {receivedCount > 0 && (
                    <span className="text-xs text-emerald-300">
                      {numberFormatter.format(receivedCount)} عرض للمقارنة
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 sm:justify-end">
                  {acceptedOrder && (
                    <Link
                      href={`/purchase-orders`}
                      className="text-xs text-emerald-300 hover:text-emerald-200"
                    >
                      أمر {acceptedOrder.orderNumber}
                    </Link>
                  )}
                  <Link
                    href={`/supplier-rfqs/${request.id}`}
                    className="whitespace-nowrap rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-sky-400/30 hover:text-sky-200"
                  >
                    فتح المقارنة
                  </Link>
                </div>
              </article>
            );
          })}
          {requests.length === 0 && (
            <div className="grid min-h-56 place-items-center p-8 text-center">
              <div>
                <FileText
                  aria-hidden="true"
                  className="mx-auto size-8 text-slate-500"
                />
                <p className="mt-3 text-sm font-medium text-slate-200">
                  {query || status !== "all"
                    ? "لا توجد طلبات تطابق البحث"
                    : "لا توجد طلبات عروض أسعار بعد"}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {query || status !== "all"
                    ? "غيّر كلمات البحث أو حالة عروض الموردين."
                    : "ابدأ بطلب تسعير موحد لمقارنة عروض الموردين."}
                </p>
                {canManage && !query && status === "all" && (
                  <Link
                    href="/supplier-rfqs/new"
                    className="mt-3 inline-flex text-sm text-sky-300 hover:text-sky-200"
                  >
                    إنشاء أول طلب تسعير
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
        <nav
          aria-label="صفحات طلبات عروض الأسعار"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-4 text-xs text-slate-400 sm:px-5"
        >
          <p aria-live="polite">
            عرض {numberFormatter.format(start)}–{numberFormatter.format(end)} من{" "}
            {numberFormatter.format(count)} طلب
          </p>
          <div className="flex items-center gap-2">
            <span>
              الصفحة {numberFormatter.format(currentPage)} من{" "}
              {numberFormatter.format(Math.max(totalPages, 1))}
            </span>
            {currentPage > 1 ? (
              <Link
                href={pageHref(query, status, currentPage - 1)}
                className="rounded-lg border border-white/10 px-3 py-2 hover:bg-white/5"
              >
                السابقة
              </Link>
            ) : (
              <span aria-disabled="true" className="rounded-lg border border-white/5 px-3 py-2 text-slate-600">
                السابقة
              </span>
            )}
            {currentPage < totalPages ? (
              <Link
                href={pageHref(query, status, currentPage + 1)}
                className="rounded-lg border border-white/10 px-3 py-2 hover:bg-white/5"
              >
                التالية
              </Link>
            ) : (
              <span aria-disabled="true" className="rounded-lg border border-white/5 px-3 py-2 text-slate-600">
                التالية
              </span>
            )}
          </div>
        </nav>
      </section>
    </main>
  );
}
