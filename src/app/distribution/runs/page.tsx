import Link from "next/link";
import { connection } from "next/server";
import { CalendarRange, Plus, Search, Truck } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { ImportExportPanel } from "@/components/data-transfer/ImportExportPanel";
import { StatCard } from "@/components/dashboard/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prisma } from "@/lib/db";
import { getAuthenticatedPrincipal } from "@/lib/authz";
import { hasPermission } from "@/lib/authorization";
import {
  DELIVERY_PRIORITY_LABELS,
  DELIVERY_RUN_STATUSES,
  DELIVERY_RUN_STATUS_LABELS,
  type DeliveryRunStatus,
} from "@/lib/delivery-state";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type RunFilter = "all" | DeliveryRunStatus;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isRunFilter(value: string): value is RunFilter {
  return value === "all" || DELIVERY_RUN_STATUSES.includes(value as DeliveryRunStatus);
}

const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const numberFormatter = new Intl.NumberFormat("ar-DZ");
const statusClasses: Record<DeliveryRunStatus, string> = {
  PLANNED: "border-sky-200 bg-sky-50 text-sky-800",
  DISPATCHED: "border-amber-200 bg-amber-50 text-amber-800",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  CANCELLED: "border-slate-200 bg-slate-100 text-slate-600",
};

export default async function DeliveryRunsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await connection();
  const [principal, params] = await Promise.all([
    getAuthenticatedPrincipal(),
    searchParams,
  ]);
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const rawStatus = firstValue(params.status) ?? "all";
  const status: RunFilter = isRunFilter(rawStatus) ? rawStatus : "all";
  const region = (firstValue(params.region) ?? "").trim().slice(0, 100);
  const where: Prisma.DeliveryRunWhereInput = {
    ...(status === "all" ? {} : { status }),
    ...(region ? { region } : {}),
    ...(query
      ? {
          OR: [
            { runNumber: { contains: query, mode: "insensitive" } },
            { region: { contains: query, mode: "insensitive" } },
            { driver: { is: { name: { contains: query, mode: "insensitive" } } } },
            {
              vehicle: {
                is: {
                  OR: [
                    { label: { contains: query, mode: "insensitive" } },
                    { plate: { contains: query, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };
  const [
    runs,
    total,
    plannedCount,
    dispatchedCount,
    completedCount,
    regions,
  ] =
    await Promise.all([
      prisma.deliveryRun.findMany({
        where,
        select: {
          id: true,
          runNumber: true,
          region: true,
          priority: true,
          scheduledAt: true,
          status: true,
          driver: { select: { name: true } },
          vehicle: {
            select: { label: true, plate: true, maxStops: true },
          },
          _count: { select: { shipments: true } },
        },
        orderBy: [{ scheduledAt: "desc" }, { createdAt: "desc" }],
        take: 200,
      }),
      prisma.deliveryRun.count({ where }),
      prisma.deliveryRun.count({ where: { ...where, status: "PLANNED" } }),
      prisma.deliveryRun.count({ where: { ...where, status: "DISPATCHED" } }),
      prisma.deliveryRun.count({ where: { ...where, status: "COMPLETED" } }),
      prisma.deliveryRun.findMany({
        distinct: ["region"],
        select: { region: true },
        orderBy: { region: "asc" },
      }),
    ]);
  const canManage =
    !!principal && hasPermission(principal.role, "distribution.manage");

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-sky-700">
            التوزيع
          </p>
          <h1 className="text-2xl font-semibold text-slate-950">
            مسارات التوصيل
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            تابع المواعيد والسائقين والمركبات والتوقفات في كل مسار. لا يتضمن
            التخطيط تتبع GPS أو تحسينًا تلقائيًا للمسار.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportExportPanel
            dataset="delivery-runs"
            filters={{
              ...(query ? { q: query } : {}),
              ...(region ? { region } : {}),
              ...(status !== "all" ? { status } : {}),
            }}
          />
          {canManage && (
            <Button render={<Link href="/distribution/runs/new" />}>
              <Plus aria-hidden="true" />
              تخطيط مسار
            </Button>
          )}
        </div>
      </header>

      <section
        aria-label="ملخص المسارات"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          label="المسارات المطابقة"
          value={numberFormatter.format(total)}
          icon={CalendarRange}
          accent="blue"
        />
        <StatCard
          label="مخطط"
          value={numberFormatter.format(plannedCount)}
          icon={CalendarRange}
          accent="violet"
        />
        <StatCard
          label="قيد التنفيذ"
          value={numberFormatter.format(dispatchedCount)}
          icon={Truck}
          accent="amber"
        />
        <StatCard
          label="مكتمل"
          value={numberFormatter.format(completedCount)}
          icon={Truck}
          accent="emerald"
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <form
          method="get"
          action="/distribution/runs"
          className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <label className="grid min-w-56 flex-1 gap-1.5 text-xs text-slate-600">
            ابحث برقم المسار أو المنطقة أو السائق أو المركبة
            <div className="relative">
              <Search
                aria-hidden="true"
                className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
              />
              <Input
                name="q"
                type="search"
                maxLength={100}
                defaultValue={query}
                className="h-10 border-slate-200 bg-white ps-10 text-slate-900"
              />
            </div>
          </label>
          <label className="grid gap-1.5 text-xs text-slate-600">
            المنطقة
            <select
              name="region"
              defaultValue={region}
              className="h-10 min-w-44 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="">جميع المناطق</option>
              {regions.map(({ region: option }) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-xs text-slate-600">
            حالة المسار
            <select
              name="status"
              defaultValue={status}
              className="h-10 min-w-44 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="all">جميع الحالات</option>
              {DELIVERY_RUN_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {DELIVERY_RUN_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            تطبيق
          </Button>
        </form>

        {runs.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <CalendarRange
              aria-hidden="true"
              className="mx-auto size-9 text-slate-400"
            />
            <p className="mt-3 font-medium text-slate-900">
              {query || status !== "all"
                ? "لا توجد مسارات تطابق البحث والتصفية."
                : "لا توجد مسارات توصيل مسجلة."}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              سجّل سائقًا ومركبة نشطين ثم خطط المسار وأضف الشحنات الجاهزة.
            </p>
            {canManage && !query && status === "all" && (
              <Button
                className="mt-4"
                render={<Link href="/distribution/runs/new" />}
              >
                <Plus aria-hidden="true" />
                تخطيط أول مسار
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">المسار</th>
                  <th className="px-5 py-3 font-medium">المنطقة والموعد</th>
                  <th className="px-5 py-3 font-medium">السائق والمركبة</th>
                  <th className="px-5 py-3 font-medium">التوقفات</th>
                  <th className="px-5 py-3 font-medium">الأولوية</th>
                  <th className="px-5 py-3 font-medium">الحالة</th>
                  <th className="px-5 py-3 font-medium">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((run) => {
                  const utilization =
                    run.vehicle.maxStops === 0
                      ? 0
                      : Math.round(
                          (run._count.shipments / run.vehicle.maxStops) * 100,
                        );
                  return (
                    <tr key={run.id} className="align-top hover:bg-slate-50/70">
                      <td className="whitespace-nowrap px-5 py-4">
                        <Link
                          href={`/distribution/runs/${run.id}`}
                          className="font-mono text-xs font-semibold text-sky-800 hover:underline"
                          dir="ltr"
                        >
                          {run.runNumber}
                        </Link>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">{run.region}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {dateFormatter.format(run.scheduledAt)}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">
                          {run.driver.name}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {run.vehicle.label} · {run.vehicle.plate}
                        </p>
                      </td>
                      <td className="min-w-40 px-5 py-4">
                        <p className="tabular-nums text-slate-800">
                          {numberFormatter.format(run._count.shipments)} /{" "}
                          {numberFormatter.format(run.vehicle.maxStops)}
                        </p>
                        <div
                          role="progressbar"
                          aria-label={`استخدام سعة المسار ${utilization}%`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={utilization}
                          className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"
                        >
                          <div
                            className="h-full rounded-full bg-sky-600"
                            style={{ width: `${Math.min(utilization, 100)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {DELIVERY_PRIORITY_LABELS[run.priority]}
                      </td>
                      <td className="px-5 py-4">
                        <Badge
                          variant="outline"
                          className={statusClasses[run.status]}
                        >
                          {DELIVERY_RUN_STATUS_LABELS[run.status]}
                        </Badge>
                      </td>
                      <td className="px-5 py-4">
                        <Button
                          size="sm"
                          variant="outline"
                          render={<Link href={`/distribution/runs/${run.id}`} />}
                        >
                          فتح المسار
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {total > runs.length && (
          <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            عُرضت أول 200 نتيجة. استخدم البحث والتصفية لتضييق القائمة.
          </p>
        )}
      </section>
    </main>
  );
}
