import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  FlaskConical,
  Gauge,
  ShieldAlert,
  Tag,
  Truck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SupplierCompletionTrendChart } from "@/components/purchasing/SupplierCompletionTrendChart";
import {
  SUPPLIER_PERFORMANCE_MIN_ORDERS,
  type SupplierCompletionTrendPoint,
  type SupplierPerformancePeriod,
  type SupplierPerformanceScorecard,
} from "@/lib/supplier-performance";

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 1,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});

const periodLabels: Record<SupplierPerformancePeriod, string> = {
  "90d": "آخر 90 يومًا",
  ytd: "منذ بداية العام",
  all: "كل السجل",
};

function CriterionUnavailable({
  icon: Icon,
  title,
  reason,
}: {
  icon: LucideIcon;
  title: string;
  reason: string;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
            <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-500">
              غير متاح
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">{reason}</p>
        </div>
      </div>
    </article>
  );
}

function ScoreRing({
  score,
  comparable,
}: {
  score: number | null;
  comparable: boolean;
}) {
  const circumference = 2 * Math.PI * 43;
  const offset =
    score === null ? circumference : circumference * (1 - score / 100);
  const tone =
    score === null
      ? "text-slate-300"
      : score >= 85
        ? "text-emerald-500"
        : score >= 65
          ? "text-amber-500"
          : "text-rose-500";

  return (
    <div className="relative grid size-32 shrink-0 place-items-center">
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="-rotate-90 size-full"
      >
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke="currentColor"
          strokeWidth="7"
          className="text-slate-100"
        />
        {score !== null && (
          <circle
            cx="50"
            cy="50"
            r="43"
            fill="none"
            stroke="currentColor"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${tone} transition-[stroke-dashoffset] duration-700`}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-3xl font-semibold tabular-nums tracking-tight ${score === null ? "text-slate-400" : "text-slate-900"}`}>
          {score === null ? "—" : numberFormatter.format(score)}
        </span>
        <span className="mt-0.5 text-[10px] font-medium text-slate-500">
          {score === null ? "لا توجد بيانات" : "من 100"}
        </span>
        {score !== null && !comparable && (
          <span className="mt-1 text-[9px] font-semibold text-amber-700">
            عينة محدودة
          </span>
        )}
      </div>
    </div>
  );
}

export function SupplierPerformancePanel({
  supplierId,
  period,
  asOf,
  scorecard,
  trend,
}: {
  supplierId: string;
  period: SupplierPerformancePeriod;
  asOf: Date;
  scorecard: SupplierPerformanceScorecard;
  trend: SupplierCompletionTrendPoint[];
}) {
  const trackedRatio =
    scorecard.score === null ? 0 : Math.max(0, Math.min(scorecard.score, 100));

  return (
    <section aria-labelledby="supplier-performance-heading" className="space-y-5">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-white to-sky-50/70 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <ScoreRing score={scorecard.score} comparable={scorecard.isComparable} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold tracking-wide text-sky-800">
                مؤشر تشغيلي موثّق
              </p>
              {scorecard.score !== null && (
                <Badge
                  variant="outline"
                  className={
                    scorecard.isComparable
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }
                >
                  {scorecard.isComparable ? "قابل للمقارنة" : "لا يكفي للترتيب"}
                </Badge>
              )}
            </div>
            <h2
              id="supplier-performance-heading"
              className="mt-1 text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl"
            >
              اكتمال كميات الاستلام
            </h2>
            <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600">
              متوسط نسبة الكميات المستلمة لكل صنف، محسوبًا بالتساوي لكل أمر شراء
              ذي استلام فعلي.
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              هذا مؤشر مرحلي وليس تقييمًا شاملًا أو لقياس الالتزام بالموعد؛
              الأوامر الجزئية تعكس حالة الاستلام وقت التقييم.
            </p>
          </div>
        </div>
        <form
          method="get"
          action={`/suppliers/${encodeURIComponent(supplierId)}`}
          className="grid shrink-0 gap-1.5"
        >
          <input type="hidden" name="view" value="performance" />
          <label htmlFor="supplier-performance-period" className="text-[11px] font-medium text-slate-500">
            فترة التقييم
          </label>
          <span className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
            <CalendarDays aria-hidden="true" className="size-4 text-slate-500" />
            <select
              id="supplier-performance-period"
              name="period"
              defaultValue={period}
              className="h-10 min-w-40 bg-transparent text-sm text-slate-800 outline-none"
            >
              {Object.entries(periodLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              تطبيق
            </button>
          </span>
          <span className="text-[10px] text-slate-500">
            محسوب حتى {dateFormatter.format(asOf)}
          </span>
        </form>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ClipboardList aria-hidden="true" className="size-4 text-sky-700" />
            أوامر ذات استلام فعلي
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
            {numberFormatter.format(scorecard.observedOrderCount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            حد المقارنة: {SUPPLIER_PERFORMANCE_MIN_ORDERS} أوامر
          </p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-700" />
            أوامر استُلمت بالكامل
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
            {numberFormatter.format(scorecard.completedOrderCount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            وفق حالة أمر الشراء وسجلات الكميات
          </p>
        </article>
        <article className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Gauge aria-hidden="true" className="size-4 text-violet-700" />
            أصناف ضمن القياس
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">
            {numberFormatter.format(scorecard.observedLineCount)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            يُحسب متوسط كل أمر قبل متوسط المورد
          </p>
        </article>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="mb-4">
          <p className="text-xs font-semibold tracking-wide text-sky-800">
            مكونات التقييم
          </p>
          <h3 className="mt-1 text-base font-semibold text-slate-900">
            ما الذي نعرفه — وما الذي لا نعرفه؟
          </h3>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            لا تدخل المعايير غير المتاحة في المؤشر، ولا تُعامل البيانات الناقصة
            على أنها أداء ضعيف.
          </p>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <article className="rounded-xl border border-sky-200 bg-white p-4 shadow-sm shadow-sky-950/[0.03]">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
                <CheckCircle2 aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    استيفاء الكميات
                  </h3>
                  <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-800">
                    {scorecard.score === null
                      ? "بيانات غير كافية"
                      : `مقاس · ${numberFormatter.format(trackedRatio)}%`}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-5 text-slate-600">
                  لكل أمر مؤهل: متوسط (الكمية المستلمة ÷ الكمية المطلوبة) لكل
                  صنف. ثم يؤخذ متوسط الأوامر، كي لا تهيمن اختلافات وحدات القياس
                  أو كثرة الأصناف على النتيجة.
                </p>
                <p className="mt-2 text-[11px] leading-5 text-slate-500">
                  يشمل الأوامر الجزئية ذات استلام مسجل فقط، ويستبعد المسودات
                  والملغاة والأوامر التي لم يبدأ استلامها.
                </p>
              </div>
            </div>
          </article>
          <CriterionUnavailable
            icon={Truck}
            title="الالتزام بموعد التسليم"
            reason="لا تُسجّل أوامر الشراء موعد توريد متوقعًا؛ لذا لا يمكن مقارنة الموعد الفعلي بموعد متفق عليه."
          />
          <CriterionUnavailable
            icon={FlaskConical}
            title="جودة التوريد"
            reason="لا توجد سجلات فحص جودة أو رفض مرتبطة بالاستلام في البيانات الحالية."
          />
          <CriterionUnavailable
            icon={Tag}
            title="الأداء التجاري"
            reason="أسعار الأصناف غير محفوظة على أوامر الشراء؛ ولا تتوفر مقارنة سعرية تاريخية عادلة."
          />
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-sky-800">
              سجل تاريخي
            </p>
            <h3 className="mt-1 text-base font-semibold text-slate-900">
              أوامر اكتمل استلامها شهريًا
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              عدد أوامر الشراء بتاريخ الاستلام الفعلي — نشاط تاريخي، وليس مقياسًا للالتزام بالموعد.
            </p>
          </div>
          <Link
            href={`/suppliers/${encodeURIComponent(supplierId)}?view=orders`}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 hover:text-sky-950"
          >
            مراجعة أوامر المورد
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
        <div className="mt-5">
          <SupplierCompletionTrendChart
            points={trend}
            emptyMessage="لا توجد أوامر مكتملة ضمن الفترة المعروضة."
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                سجلات المصدر التي بُني عليها المؤشر
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {periodLabels[period]} · مرتبة من الأحدث · كل نسبة قابلة للتدقيق من أمر الشراء.
              </p>
            </div>
            <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
              {numberFormatter.format(scorecard.observedOrderCount)} أمر
            </Badge>
          </div>
        </div>
        {scorecard.orders.length ? (
          <ul className="divide-y divide-slate-100">
            {scorecard.orders.slice(0, 8).map((order) => (
              <li
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                    <ClipboardList aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/purchase-orders/${order.id}`}
                      className="font-mono text-sm font-semibold text-sky-800 hover:underline"
                      dir="ltr"
                    >
                      {order.orderNumber}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      أُنشئ {dateFormatter.format(order.createdAt)}
                      {order.receivedAt
                        ? ` · اكتمل ${dateFormatter.format(order.receivedAt)}`
                        : " · استلام جزئي"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">
                    {order.status === "RECEIVED" ? "مكتمل" : "قيد الاستلام"}
                  </span>
                  <span className="min-w-16 text-end text-sm font-semibold tabular-nums text-slate-800">
                    {numberFormatter.format(order.completionPercent)}%
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5 text-slate-400" />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex min-h-32 flex-col items-center justify-center px-4 py-8 text-center">
            <CircleHelp aria-hidden="true" className="size-6 text-slate-400" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              لا توجد سجلات استلام مؤهلة لهذه الفترة
            </p>
            <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">
              سيظهر المؤشر عند تسجيل استلام فعلي لأمر شراء غير ملغى.
            </p>
          </div>
        )}
      </section>

      <aside className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950">
        <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-700" />
        <p className="text-xs leading-5">
          المنهجية: متوسط نسب استلام أصناف كل أمر، ثم متوسط الأوامر المؤهلة
          بالتساوي. لا تُستخدم أوزان لمعايير غير متاحة. لا يظهر المورد في ترتيب
          المقارنة إلا بعد {SUPPLIER_PERFORMANCE_MIN_ORDERS} أوامر مرصودة على الأقل.
        </p>
      </aside>
    </section>
  );
}
