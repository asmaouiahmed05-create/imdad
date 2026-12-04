import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  ClipboardList,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  UserRound,
} from "lucide-react";
import { StatCard } from "@/components/dashboard/StatCard";
import { CustomerOrderStatusBadge } from "@/components/sales/CustomerOrderStatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { DELIVERY_SHIPMENT_STATUS_LABELS } from "@/lib/delivery-state";

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 6,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const dateTimeFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});
const shipmentStatusClasses = {
  PREPARING: "border-amber-200 bg-amber-50 text-amber-800",
  READY_FOR_DISPATCH: "border-sky-200 bg-sky-50 text-sky-800",
  DISPATCHED: "border-indigo-200 bg-indigo-50 text-indigo-800",
  IN_TRANSIT: "border-blue-200 bg-blue-50 text-blue-800",
  DELIVERED: "border-emerald-200 bg-emerald-50 text-emerald-800",
  DELIVERY_FAILED: "border-rose-200 bg-rose-50 text-rose-800",
};

export default async function CustomerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const principal = await requirePagePermission("sales.read");
  const { id } = await params;
  const [customer, orderCounts] = await Promise.all([
    prisma.customer.findUnique({
      where: { id },
      include: {
        orders: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            expectedFulfillmentAt: true,
            lines: {
              select: {
                productName: true,
                productSku: true,
                orderedQuantity: true,
                unit: true,
              },
              orderBy: { id: "asc" },
            },
            shipment: {
              select: {
                id: true,
                reference: true,
                status: true,
                expectedDeliveryAt: true,
              },
            },
          },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
          take: 50,
        },
        _count: { select: { orders: true } },
      },
    }),
    prisma.customerOrder.groupBy({
      by: ["status"],
      where: { customerId: id },
      _count: { _all: true },
    }),
  ]);
  if (!customer) notFound();

  const canManageCustomer = hasPermission(
    principal.role,
    "sales.customer.manage",
  );
  const canManageOrders = hasPermission(principal.role, "sales.order.manage");
  const canReadDelivery = hasPermission(principal.role, "distribution.read");
  const counts = new Map(
    orderCounts.map((entry) => [entry.status, entry._count._all]),
  );
  const fulfilledOrders = counts.get("FULFILLED") ?? 0;
  const activeOrders =
    (counts.get("DRAFT") ?? 0) + (counts.get("CONFIRMED") ?? 0);
  const latestActivity = customer.orders[0] ?? null;

  return (
    <main className="mx-auto w-full max-w-[1400px] space-y-6 p-4 sm:p-6 lg:p-8">
      <nav className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/sales/customers"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950"
        >
          <ArrowRight aria-hidden="true" className="size-4" />
          دليل العملاء
        </Link>
        <div className="flex flex-wrap gap-2">
          {canManageOrders && customer.isActive && (
            <Button render={<Link href={`/sales/orders/new?customer=${customer.id}`} />}>
              <Plus aria-hidden="true" />
              طلب جديد
            </Button>
          )}
          {canManageCustomer && (
            <Button
              variant="outline"
              render={<Link href={`/sales/customers/${customer.id}/edit`} />}
            >
              <Pencil aria-hidden="true" />
              تعديل بيانات العميل
            </Button>
          )}
        </div>
      </nav>

      <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-l from-slate-950 via-slate-900 to-sky-950 px-5 py-7 text-white sm:px-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div className="flex items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/10 text-sky-100 ring-1 ring-white/15">
                <UserRound aria-hidden="true" className="size-6" />
              </span>
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-sky-200">
                  ملف العميل
                </p>
                <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">
                  {customer.name}
                </h1>
                {customer.contactPerson && (
                  <p className="mt-2 text-sm text-slate-300">
                    جهة الاتصال: {customer.contactPerson}
                  </p>
                )}
              </div>
            </div>
            <Badge
              variant="outline"
              className={
                customer.isActive
                  ? "border-emerald-300/30 bg-emerald-300/10 text-emerald-100"
                  : "border-slate-300/30 bg-white/5 text-slate-200"
              }
            >
              {customer.isActive ? "عميل نشط" : "عميل غير نشط"}
            </Badge>
          </div>

          <div className="mt-6 grid gap-3 border-t border-white/10 pt-5 sm:grid-cols-3">
            <div className="flex items-center gap-2 text-sm text-slate-200">
              <Phone aria-hidden="true" className="size-4 text-sky-200" />
              {customer.phone ? (
                <span dir="ltr">{customer.phone}</span>
              ) : (
                <span className="text-slate-400">لا يوجد هاتف مسجل</span>
              )}
            </div>
            <div className="flex min-w-0 items-center gap-2 text-sm text-slate-200">
              <Mail aria-hidden="true" className="size-4 shrink-0 text-sky-200" />
              {customer.email ? (
                <span className="truncate" dir="ltr">
                  {customer.email}
                </span>
              ) : (
                <span className="text-slate-400">لا يوجد بريد مسجل</span>
              )}
            </div>
            <div className="flex items-start gap-2 text-sm text-slate-200">
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sky-200" />
              <span>
                {[customer.city, customer.address].filter(Boolean).join(" · ") ||
                  "لا يوجد عنوان مسجل"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <section
        aria-label="ملخص العميل"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          label="إجمالي الطلبات"
          value={numberFormatter.format(customer._count.orders)}
          icon={ClipboardList}
          accent="blue"
        />
        <StatCard
          label="طلبات نشطة"
          value={numberFormatter.format(activeOrders)}
          icon={CalendarClock}
          accent="amber"
        />
        <StatCard
          label="طلبات مكتملة"
          value={numberFormatter.format(fulfilledOrders)}
          icon={ClipboardList}
          accent="emerald"
        />
        <StatCard
          label="آخر نشاط طلب"
          value={
            latestActivity
              ? dateFormatter.format(latestActivity.updatedAt)
              : "—"
          }
          icon={CalendarClock}
          accent="violet"
        />
      </section>

      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
        إجمالي قيمة الطلبات غير متاح؛ لا تتضمن سجلات المبيعات الحالية أسعارًا
        أو إجماليات مالية. يعرض الملف سجل الكميات وحالات الطلبات فقط.
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-950">سجل الطلبات</h2>
            <p className="mt-1 text-xs text-slate-500">
              أحدث {numberFormatter.format(customer.orders.length)} من{" "}
              {numberFormatter.format(customer._count.orders)} طلب.
            </p>
          </div>
          <Button
            variant="outline"
            render={
              <Link
                href={`/sales/orders?q=${encodeURIComponent(customer.name)}`}
              />
            }
          >
            البحث في الطلبات
          </Button>
        </header>

        {customer.orders.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <ClipboardList
              aria-hidden="true"
              className="mx-auto size-8 text-slate-400"
            />
            <p className="mt-3 font-medium text-slate-900">
              لا توجد طلبات مرتبطة بهذا العميل.
            </p>
            {canManageOrders && customer.isActive && (
              <Button
                className="mt-4"
                render={
                  <Link href={`/sales/orders/new?customer=${customer.id}`} />
                }
              >
                <Plus aria-hidden="true" />
                إنشاء أول طلب
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">رقم الطلب</th>
                  <th className="px-5 py-3 font-medium">الأصناف</th>
                  <th className="px-5 py-3 font-medium">الإنجاز المتوقع</th>
                  <th className="px-5 py-3 font-medium">الحالة</th>
                  <th className="px-5 py-3 font-medium">التوصيل</th>
                  <th className="px-5 py-3 font-medium">آخر تحديث</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customer.orders.map((order) => (
                  <tr key={order.id} className="align-top hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-4">
                      <Link
                        href={`/sales/orders/${order.id}`}
                        className="font-mono text-xs font-semibold text-sky-800 hover:underline"
                        dir="ltr"
                      >
                        {order.orderNumber}
                      </Link>
                      <p className="mt-1 text-xs text-slate-500">
                        {dateFormatter.format(order.createdAt)}
                      </p>
                    </td>
                    <td className="max-w-80 px-5 py-4">
                      <ul className="space-y-1 text-slate-700">
                        {order.lines.slice(0, 3).map((line) => (
                          <li key={`${line.productSku}-${line.productName}`}>
                            <span>{line.productName}</span>
                            <span className="ms-2 whitespace-nowrap text-xs text-slate-500">
                              {numberFormatter.format(line.orderedQuantity)}{" "}
                              {line.unit}
                            </span>
                          </li>
                        ))}
                        {order.lines.length > 3 && (
                          <li className="text-xs text-slate-500">
                            +{numberFormatter.format(order.lines.length - 3)} أصناف
                          </li>
                        )}
                      </ul>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {order.expectedFulfillmentAt
                        ? dateFormatter.format(order.expectedFulfillmentAt)
                        : "غير محدد"}
                    </td>
                    <td className="px-5 py-4">
                      <CustomerOrderStatusBadge
                        status={order.status}
                        appearance="light"
                      />
                    </td>
                    <td className="px-5 py-4">
                      {order.shipment && canReadDelivery ? (
                        <Link
                          href={`/distribution/deliveries/${order.shipment.id}`}
                          className="inline-flex flex-col items-start gap-1"
                        >
                          <span className="font-mono text-xs text-sky-800" dir="ltr">
                            {order.shipment.reference}
                          </span>
                          <Badge
                            variant="outline"
                            className={shipmentStatusClasses[order.shipment.status]}
                          >
                            {DELIVERY_SHIPMENT_STATUS_LABELS[order.shipment.status]}
                          </Badge>
                        </Link>
                      ) : order.shipment ? (
                        <Badge
                          variant="outline"
                          className={shipmentStatusClasses[order.shipment.status]}
                        >
                          {DELIVERY_SHIPMENT_STATUS_LABELS[order.shipment.status]}
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-400">
                          لا توجد شحنة
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      <time dateTime={order.updatedAt.toISOString()}>
                        {dateTimeFormatter.format(order.updatedAt)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {customer._count.orders > customer.orders.length && (
          <p className="border-t border-slate-200 px-5 py-3 text-xs text-slate-500">
            يُعرض أحدث 50 طلبًا. استخدم سجل الطلبات للبحث في بقية النتائج.
          </p>
        )}
      </section>
    </main>
  );
}
