import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CircleHelp,
  ClipboardCheck,
  Gauge,
  Info,
  PackageCheck,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SupplierCompletionTrendChart } from "@/components/purchasing/SupplierCompletionTrendChart";
import {
  buildSupplierCompletionTrend,
  calculateSupplierPerformance,
  canViewSupplierPerformance,
  getSupplierPerformanceWindow,
  isPerformanceRankable,
  isSupplierPerformancePeriod,
  SUPPLIER_PERFORMANCE_MIN_ORDERS,
  type SupplierPerformancePeriod,
} from "@/lib/supplier-performance";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 1,
});
const periodLabels: Record<SupplierPerformancePeriod, string> = {
  "90d": "آخر 90 يومًا",
  ytd: "منذ بداية العام",
  all: "كل السجل",
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function currentDate() {
  return new Date();
}

function scoreColor(score: number) {
  if (score >= 85) return "bg-emerald-500";
  if (score >= 65) return "bg-amber-500";
  return "bg-rose-500";
}

export default async function SupplierPerformancePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("supplier.read");
  if (!canViewSupplierPerformance(principal.role)) {
    await requirePagePermission("purchase_order.read");
  }
  await connection();
  const params = await searchParams;
  const rawPeriod = firstValue(params.period);
  const period = isSupplierPerformancePeriod(rawPeriod) ? rawPeriod : "90d";
  const rawSupplierId = firstValue(params.supplierId)?.trim() ?? "";
  const now = currentDate();
  const window = getSupplierPerformanceWindow(period, now);
  const trendFrom = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
  );
  const orderCreatedAt = {
    ...(window.from ? { gte: window.from } : {}),
    lte: window.to,
  };
  const orderSupplierWhere = rawSupplierId
    ? { supplierId: rawSupplierId }
    : {};

  const [suppliers, orders, completedOrders] = await Promise.all([
    prisma.supplier.findMany({
      select: { id: true, name: true, isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.purchaseOrder.findMany({
      where: {
        ...orderSupplierWhere,
        createdAt: orderCreatedAt,
        status: { in: ["PARTIALLY_RECEIVED", "RECEIVED"] },
        lines: { some: { receivedQuantity: { gt: 0 } } },
      },
      select: {
        id: true,
        orderNumber: true,
        supplierId: true,
        status: true,
        createdAt: true,
        receivedAt: true,
        lines: {
          select: { orderedQuantity: true, receivedQuantity: true },
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    }),
    prisma.purchaseOrder.findMany({
      where: {
        ...orderSupplierWhere,
        status: "RECEIVED",
        receivedAt: { gte: trendFrom, lte: now },
      },
      select: { supplierId: true, receivedAt: true },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    }),
  ]);

  const filteredSuppliers = rawSupplierId
    ? suppliers.filter((supplier) => supplier.id === rawSupplierId)
    : suppliers;
  const scorecards = filteredSuppliers.map((supplier) => ({
    supplier,
    scorecard: calculateSupplierPerformance(
      orders.filter((order) => order.supplierId === supplier.id),
      window,
    ),
  }));
  const comparable = scorecards
    .filter(({ scorecard }) => isPerformanceRankable(scorecard))
    .sort((left, right) => {
      const scoreDifference =
        (right.scorecard.score ?? 0) - (left.scorecard.score ?? 0);
      return (
        scoreDifference ||
        left.supplier.name.localeCompare(right.supplier.name, "ar")
      );
    });
  const notComparable = scorecards.filter(
    ({ scorecard }) => !isPerformanceRankable(scorecard),
  );
  const meanScore =
    comparable.length > 0
      ? comparable.reduce(
          (total, { scorecard }) => total + (scorecard.score ?? 0),
          0,
        ) / comparable.length
      : null;
  const distribution = [
    { label: "90–100%", min: 90, max: 100, tone: "bg-emerald-500" },
    { label: "75–89.9%", min: 75, max: 90, tone: "bg-sky-500" },
    { label: "60–74.9%", min: 60, max: 75, tone: "bg-amber-500" },
    { label: "أقل من 60%", min: 0, max: 60, tone: "bg-rose-500" },
  ].map((band) => ({
    ...band,
    count: comparable.filter(
      ({ scorecard }) =>
        scorecard.score !== null &&
        scorecard.score >= band.min &&
        (band.max === 100
          ? scorecard.score <= band.max
          : scorecard.score < band.max),
    ).length,
  }));
  const trend = buildSupplierCompletionTrend(
    completedOrders.flatMap((order) =>
      order.receivedAt
        ? [{ supplierId: order.supplierId, receivedAt: order.receivedAt }]
        : [],
    ),
    "all",
    now,
    rawSupplierId || undefined,
  );
  const selectedSupplier = rawSupplierId
    ? suppliers.find((supplier) => supplier.id === rawSupplierId) ?? null
    : null;
  const filteredSupplierMissing = Boolean(rawSupplierId && !selectedSupplier);
  const evaluatedOrderCount = scorecards.reduce(
    (total, item) => total + item.scorecard.observedOrderCount,
    0,
  );
  const totalCompletedCount = scorecards.reduce(
    (total, item) => total + item.scorecard.completedOrderCount,
    0,
  );

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="relative isolate overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-white to-sky-50 p-5 shadow-sm sm:p-7 lg:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-24 -top-32 -z-10 size-80 rounded-full bg-sky-300/20 blur-3xl"
        />
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <Link
              href="/suppliers"
              className="mb-4 inline-flex items-center gap-2 text-xs font-medium text-sky-800 transition hover:text-sky-950"
            >
              <UsersRound aria-hidden="true" className="size-4" />
              إدارة الموردين
              <span aria-hidden="true">/</span>
              تقييم الأداء
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              تقييم أداء الموردين
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              مقارنة قابلة للتدقيق من بيانات الاستلام الفعلية. المؤشر المتاح
              حاليًا يقيس اكتمال الكميات فقط، ولا يحوّل غياب البيانات إلى تقييم
              سلبي.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" render={<Link href="/suppliers" />}>
              دليل الموردين
            </Button>
          </div>
        </div>

        <form
          method="get"
          action="/suppliers/performance"
          className="mt-6 grid gap-3 border-t border-slate-200/80 pt-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        >
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            فترة التقييم
            <span className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
              <CalendarDays aria-hidden="true" className="size-4 text-slate-500" />
              <select
                name="period"
                defaultValue={period}
                className="w-full bg-transparent text-sm text-slate-800 outline-none"
              >
                {Object.entries(periodLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </span>
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-slate-600">
            المورد
            <span className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
              <UsersRound aria-hidden="true" className="size-4 text-slate-500" />
              <select
                name="supplierId"
                defaultValue={rawSupplierId}
                className="w-full bg-transparent text-sm text-slate-800 outline-none"
              >
                <option value="">جميع الموردين</option>
                {!selectedSupplier && rawSupplierId && (
                  <option value={rawSupplierId}>المورد المحدد غير موجود</option>
                )}
                {suppliers.map((supplier) => (
                    <option key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </option>
                  ))}
              </select>
            </span>
          </label>
          <Button type="submit" className="h-11 px-5">
            تطبيق التصفية
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
          <span>
            الفترة: {periodLabels[period]}
            {window.from ? ` · من ${window.from.toLocaleDateString("ar-DZ", { timeZone: "Africa/Algiers" })}` : ""}
          </span>
          <span>القياس حتى {now.toLocaleDateString("ar-DZ", { timeZone: "Africa/Algiers" })}</span>
        </div>
      </header>

      {filteredSupplierMissing && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          المورد المحدد غير موجود أو لم يعد متاحًا؛ لا توجد نتائج لهذا المرشح.
        </p>
      )}

      <section aria-label="ملخص أداء الموردين" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">موردون ضمن التصفية</p>
            <UsersRound aria-hidden="true" className="size-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
            {numberFormatter.format(scorecards.length)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">يشمل السجلات النشطة وغير النشطة</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">قابلون للمقارنة</p>
            <ShieldCheck aria-hidden="true" className="size-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
            {numberFormatter.format(comparable.length)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {SUPPLIER_PERFORMANCE_MIN_ORDERS}+ أوامر باستلام فعلي
          </p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">متوسط مؤشر المستوفين للشروط</p>
            <Gauge aria-hidden="true" className="size-4 text-violet-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
            {meanScore === null ? "—" : `${numberFormatter.format(meanScore)}%`}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">متوسط الموردين بالتساوي، وليس بحسب حجم الوحدات</p>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">أوامر استُلمت بالكامل</p>
            <PackageCheck aria-hidden="true" className="size-4 text-cyan-700" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
            {numberFormatter.format(totalCompletedCount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {numberFormatter.format(evaluatedOrderCount)} أمرًا ضمن مؤشر الكميات
          </p>
        </article>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
            <div>
              <p className="text-xs font-semibold tracking-wide text-sky-800">
                مقارنة الموردين
              </p>
              <h2 className="mt-1 text-base font-semibold text-slate-950">
                {rawSupplierId ? "نتيجة المورد المحدد" : "ترتيب اكتمال الكميات"}
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                الترتيب يقتصر على الموردين ذوي العينة الكافية؛ الآخرون يظهرون دون مركز.
              </p>
            </div>
            <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
              {numberFormatter.format(comparable.length)} قابل للمقارنة
            </Badge>
          </header>

          {scorecards.length === 0 ? (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 py-10 text-center">
              <CircleHelp aria-hidden="true" className="size-8 text-slate-400" />
              <h3 className="mt-3 text-sm font-semibold text-slate-800">
                لا توجد بيانات موردين لهذه التصفية
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                اختر موردًا آخر أو اعرض جميع الموردين.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {comparable.map(({ supplier, scorecard }, index) => (
                <article
                  key={supplier.id}
                  className="grid gap-3 px-4 py-4 transition-colors hover:bg-slate-50/70 sm:grid-cols-[44px_minmax(150px,1fr)_minmax(140px,1.2fr)_76px] sm:items-center sm:px-5"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-sky-50 text-sm font-semibold tabular-nums text-sky-900">
                    {rawSupplierId ? (
                      <Gauge aria-hidden="true" className="size-4" />
                    ) : (
                      numberFormatter.format(index + 1)
                    )}
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/suppliers/${supplier.id}?view=performance&period=${period}`}
                      className="block truncate text-sm font-semibold text-slate-900 hover:text-sky-800"
                    >
                      {supplier.name}
                    </Link>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      {numberFormatter.format(scorecard.observedOrderCount)} أوامر مرصودة
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500">متوسط استيفاء الأصناف</span>
                      <span className="font-semibold tabular-nums text-slate-800">
                        {numberFormatter.format(scorecard.score ?? 0)}%
                      </span>
                    </div>
                    <div
                      role="meter"
                      aria-label={`اكتمال الكميات لدى ${supplier.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={scorecard.score ?? 0}
                      className="h-2 overflow-hidden rounded-full bg-slate-100"
                    >
                      <span
                        style={{ width: `${scorecard.score ?? 0}%` }}
                        className={`block h-full rounded-full ${scoreColor(scorecard.score ?? 0)}`}
                      />
                    </div>
                  </div>
                  <Link
                    href={`/suppliers/${supplier.id}?view=performance&period=${period}`}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 px-2 text-xs font-medium text-slate-600 transition hover:border-sky-200 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                  >
                    التفاصيل
                    <ArrowUpRight aria-hidden="true" className="size-3.5" />
                  </Link>
                </article>
              ))}
              {notComparable.length > 0 && (
                <div className="bg-slate-50/70 px-4 py-4 sm:px-5">
                  <div className="mb-3 flex items-center gap-2">
                    <Info aria-hidden="true" className="size-4 text-amber-700" />
                    <h3 className="text-xs font-semibold text-slate-700">
                      بيانات غير كافية للترتيب
                    </h3>
                    <span className="text-[11px] tabular-nums text-slate-500">
                      {numberFormatter.format(notComparable.length)}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {notComparable.map(({ supplier, scorecard }) => (
                      <Link
                        key={supplier.id}
                        href={`/suppliers/${supplier.id}?view=performance&period=${period}`}
                        className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition hover:border-sky-200"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-medium text-slate-800">
                            {supplier.name}
                          </span>
                          <span className="mt-1 block text-[10px] text-slate-500">
                            {scorecard.observedOrderCount === 0
                              ? "لا توجد استلامات مرصودة"
                              : `${numberFormatter.format(scorecard.observedOrderCount)} من ${SUPPLIER_PERFORMANCE_MIN_ORDERS} أوامر`}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-500">
                          {scorecard.score === null
                            ? "—"
                            : `${numberFormatter.format(scorecard.score)}%`}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-sky-800">
                  توزيع الأداء
                </p>
                <h2 className="mt-1 text-base font-semibold text-slate-950">
                  فئات مؤشر الاستيفاء
                </h2>
              </div>
              <BarChart3 aria-hidden="true" className="size-5 text-slate-500" />
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {rawSupplierId
                ? "فئة المؤشر للمورد المحدد؛ الحدود وصفية وليست درجات جودة معتمدة."
                : "توزيع الموردين القابلين للمقارنة فقط؛ الحدود وصفية وليست درجات جودة معتمدة."}
            </p>
            <div className="mt-5 space-y-3">
              {distribution.map((band) => (
                <div key={band.label} className="grid grid-cols-[78px_minmax(0,1fr)_28px] items-center gap-2">
                  <span className="text-[10px] text-slate-600">{band.label}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <span
                      style={{
                        width: comparable.length
                          ? `${(band.count / comparable.length) * 100}%`
                          : "0%",
                      }}
                      className={`block h-full rounded-full ${band.tone}`}
                    />
                  </span>
                  <span className="text-end text-xs tabular-nums text-slate-700">
                    {numberFormatter.format(band.count)}
                  </span>
                </div>
              ))}
            </div>
            {comparable.length === 0 && (
              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                سيظهر التوزيع بعد توفر{" "}
                {numberFormatter.format(SUPPLIER_PERFORMANCE_MIN_ORDERS)} أوامر ذات استلام فعلي.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wide text-sky-800">
                  وتيرة التوريد
                </p>
                <h2 className="mt-1 text-base font-semibold text-slate-950">
                  أوامر اكتمل استلامها
                </h2>
              </div>
              <ClipboardCheck aria-hidden="true" className="size-5 text-emerald-700" />
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              عدد أوامر الشراء حسب تاريخ اكتمال الاستلام الفعلي، خلال آخر 12 شهرًا.
            </p>
            <div className="mt-5">
              <SupplierCompletionTrendChart
                points={trend}
                emptyMessage="لا توجد أوامر مكتملة ضمن الفترة المعروضة."
              />
            </div>
          </section>
        </div>
      </div>

      <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <div>
            <h2 className="text-sm font-semibold text-amber-950">
              حدود المؤشر وشفافية المقارنة
            </h2>
            <p className="mt-1 max-w-5xl text-xs leading-5 text-amber-900/80">
              يُحسب المؤشر من نسب استلام أصناف الأوامر ذات الاستلام الفعلي فقط،
              بمتوسط متساوٍ لكل أمر. الأوامر الجزئية تعكس التقدم الحالي وليست
              متأخرة تلقائيًا. لا تُرتّب العينات الأصغر من{" "}
              {SUPPLIER_PERFORMANCE_MIN_ORDERS} أوامر. مواعيد التوريد المتفق
              عليها، فحوص الجودة، وأسعار الشراء غير محفوظة حاليًا، ولذلك لا تدخل
              في التقييم.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
