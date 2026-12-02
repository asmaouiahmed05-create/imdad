import type { SupplierCompletionTrendPoint } from "@/lib/supplier-performance";

const numberFormatter = new Intl.NumberFormat("ar-DZ");

export function SupplierCompletionTrendChart({
  points,
  emptyMessage = "لا توجد أوامر مكتملة ضمن هذه الفترة.",
}: {
  points: SupplierCompletionTrendPoint[];
  emptyMessage?: string;
}) {
  const maximum = Math.max(...points.map((point) => point.completedOrders), 0);

  return (
    <div
      role="img"
      aria-label="عدد أوامر الشراء المكتملة شهريًا بحسب تاريخ الاستلام الفعلي"
      className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 xl:grid-cols-12"
    >
      {points.map((point) => {
        const height =
          maximum === 0
            ? 3
            : Math.max(5, (point.completedOrders / maximum) * 100);
        return (
          <div
            key={point.key}
            title={`${point.label}: ${numberFormatter.format(point.completedOrders)} أمر مكتمل`}
            className="flex min-w-0 flex-col items-center gap-2"
          >
            <span className="text-[11px] font-semibold tabular-nums text-slate-600">
              {numberFormatter.format(point.completedOrders)}
            </span>
            <span className="flex h-24 w-full items-end justify-center rounded-lg border border-slate-100 bg-slate-50/80 p-1.5">
              <span
                aria-hidden="true"
                style={{ height: `${height}%` }}
                className={`w-full rounded-md transition-all ${
                  point.completedOrders > 0
                    ? "bg-gradient-to-t from-sky-700 to-cyan-400"
                    : "bg-slate-200"
                }`}
              />
            </span>
            <span className="max-w-full truncate text-[10px] text-slate-500">
              {point.label}
            </span>
          </div>
        );
      })}
      {maximum === 0 && (
        <p className="col-span-full text-center text-xs text-slate-500">
          {emptyMessage}
        </p>
      )}
    </div>
  );
}
