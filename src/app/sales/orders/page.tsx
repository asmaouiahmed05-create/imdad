import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  ClipboardList,
  Clock3,
  PackageCheck,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/components/dashboard/StatCard";
import { ImportExportPanel } from "@/components/data-transfer/ImportExportPanel";
import { CustomerOrderLifecycleActions } from "@/components/sales/CustomerOrderLifecycleActions";
import { CustomerOrderStatusBadge } from "@/components/sales/CustomerOrderStatusBadge";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import {
  CUSTOMER_ORDER_STATUSES,
  CUSTOMER_ORDER_STATUS_LABELS,
  isCustomerOrderStatus,
  type CustomerOrderStatus,
} from "@/lib/sales-order-state";

const PAGE_SIZE = 15;
const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 6,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function ordersHref(query: string, status: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/sales/orders?${search}` : "/sales/orders";
}

function progressPercent(values: number[]) {
  if (values.length === 0) return 0;
  const completion = values.reduce(
    (total, value) => total + Math.min(Math.max(value, 0), 1),
    0,
  );
  return Math.round((completion / values.length) * 100);
}

function ProgressMeter({
  label,
  value,
  note,
  color,
}: {
  label: string;
  value: number;
  note: string;
  color: "sky" | "emerald";
}) {
  return (
    <div className="min-w-36 space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-700">{value}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} ${value}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-1.5 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full ${
            color === "sky" ? "bg-sky-600" : "bg-emerald-600"
          }`}
          style={{ width: `${value}%` }}
        />
      </div>
      <p className="truncate text-[10px] text-slate-500">{note}</p>
    </div>
  );
}

export default async function SalesOrdersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("sales.read");
  await connection();
  const params = await searchParams;
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const requestedStatus = firstValue(params.status) ?? "all";
  const status = isCustomerOrderStatus(requestedStatus)
    ? requestedStatus
    : "all";
  const rawPage = firstValue(params.page) ?? "";
  const parsedPage = /^\d+$/u.test(rawPage) ? Number(rawPage) : 1;
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const where: Prisma.CustomerOrderWhereInput = {
    ...(status === "all" ? {} : { status }),
    ...(query
      ? {
          OR: [
            { orderNumber: { contains: query, mode: "insensitive" } },
            { customerName: { contains: query, mode: "insensitive" } },
            {
              customer: {
                is: { name: { contains: query, mode: "insensitive" } },
              },
            },
            {
              customer: {
                is: { phone: { contains: query, mode: "insensitive" } },
              },
            },
            {
              customer: {
                is: { email: { contains: query, mode: "insensitive" } },
              },
            },
            {
              lines: {
                some: {
                  OR: [
                    { productName: { contains: query, mode: "insensitive" } },
                    { productSku: { contains: query, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };
  const [total, count, groupedOrders] = await Promise.all([
    prisma.customerOrder.count(),
    prisma.customerOrder.count({ where }),
    prisma.customerOrder.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);
  const statusCounts = Object.fromEntries(
    CUSTOMER_ORDER_STATUSES.map((value) => [value, 0]),
  ) as Record<CustomerOrderStatus, number>;
  for (const entry of groupedOrders) {
    statusCounts[entry.status] = entry._count._all;
  }
  const totalPages = Math.ceil(count / PAGE_SIZE);
  const currentPage = totalPages === 0 ? 1 : Math.min(page, totalPages);
  const orders = await prisma.customerOrder.findMany({
    where,
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      status: true,
      createdAt: true,
      expectedFulfillmentAt: true,
      confirmedAt: true,
      customer: {
        select: { name: true, phone: true, city: true, email: true },
      },
      lines: {
        select: {
          productId: true,
          productName: true,
          productSku: true,
          unit: true,
          orderedQuantity: true,
          reservations: { select: { quantity: true, releasedAt: true } },
        },
        orderBy: { id: "asc" },
      },
      movements: {
        where: { type: "OUT" },
        select: { productId: true, quantity: true },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const canManage = hasPermission(principal.role, "sales.order.manage");

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/sales"
            className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
          >
            <ArrowRight aria-hidden="true" className="size-4" />
            مركز المبيعات
          </Link>
          <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-sky-700">
            المبيعات
          </p>
          <h1 className="text-2xl font-semibold text-slate-950">
            إدارة طلبات العملاء
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            تابع العملاء والكميات والحجوزات وتجهيز الطلبات من قائمة واحدة.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportExportPanel
            dataset="customer-orders"
            filters={{
              ...(query ? { q: query } : {}),
              ...(status !== "all" ? { status } : {}),
            }}
          />
          <Button
            variant="outline"
            render={<Link href="/sales/customers" />}
          >
            <UsersRound aria-hidden="true" />
            سجل العملاء
          </Button>
          {canManage && (
            <Button render={<Link href="/sales/orders/new" />}>
              <Plus aria-hidden="true" />
              طلب جديد
            </Button>
          )}
        </div>
      </header>

      <section
        aria-label="ملخص طلبات العملاء"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          label="إجمالي الطلبات"
          value={numberFormatter.format(total)}
          icon={ClipboardList}
          accent="blue"
        />
        <StatCard
          label={CUSTOMER_ORDER_STATUS_LABELS.DRAFT}
          value={numberFormatter.format(statusCounts.DRAFT)}
          icon={Clock3}
          accent="violet"
        />
        <StatCard
          label={CUSTOMER_ORDER_STATUS_LABELS.CONFIRMED}
          value={numberFormatter.format(statusCounts.CONFIRMED)}
          icon={PackageCheck}
          accent="amber"
        />
        <StatCard
          label={CUSTOMER_ORDER_STATUS_LABELS.FULFILLED}
          value={numberFormatter.format(statusCounts.FULFILLED)}
          icon={PackageCheck}
          accent="emerald"
        />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <form
          method="get"
          action="/sales/orders"
          className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-end"
        >
          <label className="grid min-w-56 flex-1 gap-1.5 text-xs text-slate-600">
            ابحث برقم الطلب أو العميل أو المنتج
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
            حالة الطلب
            <select
              name="status"
              defaultValue={status}
              className="h-10 min-w-44 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="all">جميع الحالات</option>
              {CUSTOMER_ORDER_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {CUSTOMER_ORDER_STATUS_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            تطبيق
          </Button>
        </form>

        {orders.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-slate-800">
              {query || status !== "all"
                ? "لا توجد طلبات تطابق البحث."
                : "لا توجد طلبات بعد."}
            </p>
            {canManage && !query && status === "all" && (
              <Button
                className="mt-4"
                render={<Link href="/sales/orders/new" />}
              >
                إنشاء أول طلب
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">الطلب</th>
                  <th className="px-5 py-3 font-medium">العميل</th>
                  <th className="px-5 py-3 font-medium">الأصناف والكميات</th>
                  <th className="px-5 py-3 font-medium">تاريخ الطلب</th>
                  <th className="px-5 py-3 font-medium">الإنجاز المتوقع</th>
                  <th className="px-5 py-3 font-medium">الحالة</th>
                  <th className="px-5 py-3 font-medium">
                    <span className="block">تقدم الطلب</span>
                    <span className="mt-1 block font-normal text-slate-400">
                      متوسط التغطية لكل صنف
                    </span>
                  </th>
                  <th className="px-5 py-3 font-medium">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => {
                  const movementByProduct = new Map<string, number>();
                  for (const movement of order.movements) {
                    movementByProduct.set(
                      movement.productId,
                      (movementByProduct.get(movement.productId) ?? 0) +
                        movement.quantity,
                    );
                  }
                  const reservationProgress = progressPercent(
                    order.lines.map((line) => {
                      const reserved = line.reservations.reduce(
                        (totalReserved, reservation) =>
                          totalReserved + reservation.quantity,
                        0,
                      );
                      return reserved / line.orderedQuantity;
                    }),
                  );
                  const fulfillmentProgress = progressPercent(
                    order.lines.map(
                      (line) =>
                        (movementByProduct.get(line.productId) ?? 0) /
                        line.orderedQuantity,
                    ),
                  );
                  const reservationNote =
                    order.status === "CONFIRMED"
                      ? "الحجز نشط"
                      : order.status === "FULFILLED"
                        ? "حُرّر بعد الإكمال"
                        : order.status === "CANCELLED" && order.confirmedAt
                          ? "حُرّر عند الإلغاء"
                          : "غير محجوز";
                  const fulfillmentNote =
                    order.status === "FULFILLED"
                      ? "تم صرف الأصناف"
                      : order.status === "CANCELLED"
                        ? "أُلغي دون إكمال"
                        : "بانتظار الإكمال";

                  return (
                    <tr
                      key={order.id}
                      className="align-top transition hover:bg-slate-50/70"
                    >
                      <td className="whitespace-nowrap px-5 py-4">
                        <Link
                          href={`/sales/orders/${order.id}`}
                          className="font-mono text-xs font-semibold text-sky-800 hover:underline"
                          dir="ltr"
                        >
                          {order.orderNumber}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          {numberFormatter.format(order.lines.length)} صنف
                        </p>
                      </td>
                      <td className="min-w-48 px-5 py-4">
                        <p className="font-medium text-slate-900">
                          {order.customerName}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          {[order.customer.city, order.customer.phone]
                            .filter(Boolean)
                            .join(" · ") || "لا توجد بيانات اتصال إضافية"}
                        </p>
                        {order.customer.email && (
                          <p className="mt-1 max-w-52 truncate text-xs text-slate-500">
                            {order.customer.email}
                          </p>
                        )}
                      </td>
                      <td className="max-w-80 px-5 py-4 text-slate-700">
                        <ul className="space-y-1">
                          {order.lines.slice(0, 2).map((line) => (
                            <li key={line.productId}>
                              <span className="font-medium text-slate-800">
                                {line.productName}
                              </span>
                              <span className="ms-1 whitespace-nowrap text-xs text-slate-500">
                                {numberFormatter.format(line.orderedQuantity)}{" "}
                                {line.unit}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {order.lines.length > 2 && (
                          <p className="mt-1 text-xs text-slate-500">
                            +{numberFormatter.format(order.lines.length - 2)}{" "}
                            أصناف أخرى
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {dateFormatter.format(order.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                        {order.expectedFulfillmentAt
                          ? dateFormatter.format(order.expectedFulfillmentAt)
                          : "—"}
                      </td>
                      <td className="px-5 py-4">
                        <CustomerOrderStatusBadge
                          status={order.status}
                          appearance="light"
                        />
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-3">
                          <ProgressMeter
                            label="الحجز"
                            value={reservationProgress}
                            note={reservationNote}
                            color="sky"
                          />
                          <ProgressMeter
                            label="التجهيز"
                            value={fulfillmentProgress}
                            note={fulfillmentNote}
                            color="emerald"
                          />
                        </div>
                      </td>
                      <td className="min-w-56 px-5 py-4">
                        <div className="flex flex-col items-start gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            render={<Link href={`/sales/orders/${order.id}`} />}
                          >
                            فتح التفاصيل
                          </Button>
                          {canManage &&
                            (order.status === "DRAFT" ||
                              order.status === "CONFIRMED") && (
                              <CustomerOrderLifecycleActions
                                orderId={order.id}
                                status={order.status}
                                canManage={canManage}
                                appearance="light"
                              />
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {count > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-600">
            <span>
              عرض {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, count)} من {count} نتيجة
              {query || status !== "all" ? ` · ${total} طلب إجمالًا` : ""}
            </span>
            <div className="flex gap-2">
              {currentPage > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link href={ordersHref(query, status, currentPage - 1)} />
                  }
                >
                  السابق
                </Button>
              )}
              {currentPage < totalPages && (
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link href={ordersHref(query, status, currentPage + 1)} />
                  }
                >
                  التالي
                </Button>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
