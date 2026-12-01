import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpLeft,
  Boxes,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  Clock3,
  Factory,
  ShoppingBag,
  ShoppingCart,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

export type OperationalAlert = {
  title: string;
  description: string;
  category: string;
  count: number;
  href: string;
  severity: "critical" | "warning" | "information";
};

const severityConfig = {
  critical: {
    label: "حرج",
    icon: AlertTriangle,
    className:
      "border-rose-200 bg-rose-50 text-rose-800 ring-rose-100",
    dot: "bg-rose-400",
  },
  warning: {
    label: "تنبيه",
    icon: Clock3,
    className:
      "border-amber-200 bg-amber-50 text-amber-800 ring-amber-100",
    dot: "bg-amber-400",
  },
  information: {
    label: "معلومات",
    icon: CircleHelp,
    className:
      "border-sky-200 bg-sky-50 text-sky-800 ring-sky-100",
    dot: "bg-sky-400",
  },
} as const;

const categoryIcons: Record<string, LucideIcon> = {
  المخزون: Boxes,
  المشتريات: ShoppingCart,
  الإنتاج: Factory,
  المبيعات: ShoppingBag,
  التوزيع: Truck,
};

const severityOrder = {
  critical: 0,
  warning: 1,
  information: 2,
} as const;

const countFormatter = new Intl.NumberFormat("ar-DZ");

export function AlertsCenter({ alerts }: { alerts: OperationalAlert[] }) {
  const activeAlerts = alerts
    .filter((alert) => alert.count > 0)
    .sort(
      (left, right) =>
        severityOrder[left.severity] - severityOrder[right.severity],
    );

  return (
    <section
      id="alerts-center"
      aria-labelledby="alerts-center-title"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--shadow-card)]"
    >
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-amber-700">
            OPERATIONAL PRIORITIES
          </p>
          <h2
            id="alerts-center-title"
            className="text-base font-semibold text-slate-900 sm:text-lg"
          >
            التنبيهات والإجراءات المطلوبة
          </h2>
          <p className="mt-1.5 text-xs leading-5 text-slate-600 sm:text-sm">
            نقاط تشغيلية تتطلب المتابعة، مرتبة حسب مستوى الأهمية.
          </p>
        </div>
        {activeAlerts.length > 0 && (
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700">
            <span className="size-1.5 rounded-full bg-amber-400" />
            {countFormatter.format(activeAlerts.length)} تنبيهات نشطة
          </span>
        )}
      </header>

      {activeAlerts.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="لا توجد إجراءات تشغيلية معلّقة"
          description="لا توجد حاليًا حالات مخزون أو طلبات أو شحنات تتطلب المتابعة ضمن الوحدات المتاحة لك."
          iconClassName="border-emerald-200 bg-emerald-50 text-emerald-700"
        />
      ) : (
        <ul className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
          {activeAlerts.map((alert) => {
            const severity = severityConfig[alert.severity];
            const CategoryIcon = categoryIcons[alert.category] ?? ClipboardList;
            const SeverityIcon = severity.icon;

            return (
              <li key={`${alert.category}-${alert.title}`}>
                <Link
                  href={alert.href}
                  className="group relative flex h-full min-h-40 flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition duration-200 hover:border-slate-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`grid size-10 shrink-0 place-items-center rounded-xl border ${severity.className}`}
                    >
                      <CategoryIcon
                        aria-hidden="true"
                        className="size-[18px]"
                      />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${severity.className}`}
                    >
                      <span className={`size-1.5 rounded-full ${severity.dot}`} />
                      <SeverityIcon aria-hidden="true" className="size-3" />
                      {severity.label}
                    </span>
                  </div>

                  <div className="mt-4 flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
                    <CategoryIcon aria-hidden="true" className="size-3.5" />
                    <span>{alert.category}</span>
                  </div>
                  <h3 className="mt-2 text-sm font-semibold leading-5 text-slate-900">
                    {alert.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-5 text-slate-600">
                    {alert.description}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
                    <span className="text-xs text-slate-500">سجلات متأثرة</span>
                    <span className="text-lg font-semibold tabular-nums text-slate-900">
                      {countFormatter.format(alert.count)}
                    </span>
                  </div>
                  <ArrowUpLeft
                    aria-hidden="true"
                    className="absolute bottom-4 start-4 size-4 text-slate-400 transition group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-700"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
