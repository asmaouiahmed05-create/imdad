import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CalendarClock,
  Check,
  CircleAlert,
  CircleCheck,
  Clock3,
  MapPin,
  PackageCheck,
  Pencil,
  Phone,
  Truck,
  UserRound,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CustomerOrderLifecycleActions } from "@/components/sales/CustomerOrderLifecycleActions";
import { CustomerOrderStatusBadge } from "@/components/sales/CustomerOrderStatusBadge";
import {
  DELIVERY_SHIPMENT_STATUS_LABELS,
} from "@/lib/delivery-state";
import {
  CUSTOMER_ORDER_STATUS_LABELS,
} from "@/lib/sales-order-state";

type CustomerOrderDetails = Prisma.CustomerOrderGetPayload<{
  include: {
    customer: true;
    createdBy: { select: { name: true } };
    lines: { include: { reservations: true } };
    movements: {
      include: { product: { select: { name: true; sku: true } } };
      orderBy: { createdAt: "asc" };
    };
    shipment: {
      include: {
        run: { select: { id: true; runNumber: true; status: true } };
        events: {
          include: {
            actor: { select: { name: true } };
            run: { select: { runNumber: true } };
          };
          orderBy: [{ createdAt: "desc" }, { id: "desc" }];
        };
      };
    };
  };
}>;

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

type Activity = {
  id: string;
  at: Date;
  title: string;
  detail: string;
  kind: "order" | "stock" | "delivery";
};

function percentage(values: number[]) {
  if (values.length === 0) return 0;
  return Math.round(
    (values.reduce(
      (total, value) => total + Math.min(Math.max(value, 0), 1),
      0,
    ) /
      values.length) *
      100,
  );
}

function Meter({
  label,
  value,
  detail,
  color,
}: {
  label: string;
  value: number;
  detail: string;
  color: "sky" | "emerald";
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums text-slate-800">
          {value}%
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${label} ${value}%`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className={`h-full rounded-full transition-[width] ${
            color === "sky" ? "bg-sky-600" : "bg-emerald-600"
          }`}
          style={{ width: `${value}%` }}
        />
      </div>
      <p className="mt-1.5 text-[11px] leading-5 text-slate-500">{detail}</p>
    </div>
  );
}

function orderActivity(order: CustomerOrderDetails): Activity[] {
  const activity: Activity[] = [
    {
      id: "created",
      at: order.createdAt,
      title: "إنشاء طلب العميل",
      detail: `أنشأه ${order.createdBy.name}`,
      kind: "order",
    },
  ];
  if (order.confirmedAt) {
    activity.push({
      id: "confirmed",
      at: order.confirmedAt,
      title: "تأكيد الطلب وحجز المخزون",
      detail: "تم تخصيص الكميات المطلوبة من المخزون.",
      kind: "order",
    });
  }
  if (order.fulfilledAt) {
    activity.push({
      id: "fulfilled",
      at: order.fulfilledAt,
      title: "إكمال الطلب",
      detail: "تم خصم الأصناف المحجوزة وتسجيل حركات الصرف.",
      kind: "order",
    });
  }
  if (order.cancelledAt) {
    activity.push({
      id: "cancelled",
      at: order.cancelledAt,
      title: "إلغاء الطلب",
      detail: order.confirmedAt
        ? "حُررت حجوزات المخزون النشطة."
        : "أُلغي الطلب قبل تأكيده.",
      kind: "order",
    });
  }
  for (const movement of order.movements) {
    activity.push({
      id: `movement-${movement.id}`,
      at: movement.createdAt,
      title: `صرف ${movement.product.name}`,
      detail: `${numberFormatter.format(movement.quantity)} ${order.lines.find((line) => line.productId === movement.productId)?.unit ?? ""} · ${movement.product.sku}`,
      kind: "stock",
    });
  }
  for (const event of order.shipment?.events ?? []) {
    const eventTitle: Record<string, string> = {
      CREATED: "إنشاء سجل التوصيل",
      STATUS_CHANGED: event.toStatus
        ? `تحديث التوصيل: ${DELIVERY_SHIPMENT_STATUS_LABELS[event.toStatus]}`
        : "تحديث حالة التوصيل",
      ASSIGNED_TO_RUN: "إسناد الشحنة إلى مسار",
      RESCHEDULED: "إعادة جدولة موعد التوصيل",
      RUN_DISPATCHED: "إرسال مسار التوصيل",
    };
    const detail = [
      event.actor.name,
      event.run ? `مسار ${event.run.runNumber}` : null,
      event.reason,
      event.receiverName ? `المستلم ${event.receiverName}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    activity.push({
      id: `delivery-${event.id}`,
      at: event.createdAt,
      title: eventTitle[event.type] ?? "تحديث التوصيل",
      detail: detail || "تحديث محفوظ في سجل التوصيل.",
      kind: "delivery",
    });
  }
  return activity.sort((left, right) => right.at.getTime() - left.at.getTime());
}

function Timeline({
  order,
  shipment,
}: {
  order: CustomerOrderDetails;
  shipment: CustomerOrderDetails["shipment"];
}) {
  const steps = [
    {
      label: "تم الإنشاء",
      date: order.createdAt,
      reached: true,
      icon: CircleCheck,
    },
    {
      label: "تم التأكيد والحجز",
      date: order.confirmedAt,
      reached: Boolean(order.confirmedAt),
      icon: PackageCheck,
    },
    {
      label: "تم إكمال الطلب",
      date: order.fulfilledAt,
      reached: Boolean(order.fulfilledAt),
      icon: Check,
    },
    {
      label: shipment
        ? DELIVERY_SHIPMENT_STATUS_LABELS[shipment.status]
        : "التوصيل",
      date:
        shipment?.deliveredAt ??
        shipment?.inTransitAt ??
        shipment?.dispatchedAt ??
        shipment?.readyAt ??
        shipment?.createdAt,
      reached: Boolean(shipment),
      icon: Truck,
    },
  ];
  const cancelled = order.status === "CANCELLED";

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-950">مسار الطلب</h2>
          <p className="mt-1 text-sm text-slate-500">
            من تسجيل الطلب إلى تنفيذ المخزون والتوصيل.
          </p>
        </div>
        <CustomerOrderStatusBadge status={order.status} appearance="light" />
      </div>
      <ol className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => {
          const StepIcon = step.icon;
          const active = step.reached;
          return (
            <li key={step.label} className="relative flex gap-3">
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute start-4 top-9 hidden h-px w-[calc(100%-1rem)] xl:block ${
                    active ? "bg-emerald-300" : "bg-slate-200"
                  }`}
                />
              )}
              <span
                className={`relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-white ${
                  active
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                <StepIcon aria-hidden="true" className="size-4" />
              </span>
              <span className="min-w-0">
                <span
                  className={`block text-sm font-medium ${
                    active ? "text-slate-900" : "text-slate-500"
                  }`}
                >
                  {step.label}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {step.date
                    ? dateTimeFormatter.format(step.date)
                    : "بانتظار التنفيذ"}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      {cancelled && (
        <p className="mt-5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          <CircleAlert aria-hidden="true" className="size-4" />
          أُلغي هذا الطلب
          {order.cancelledAt
            ? ` في ${dateTimeFormatter.format(order.cancelledAt)}`
            : ""}
        </p>
      )}
    </section>
  );
}

export function SalesOrderDetail({
  order,
  canManage,
  canReadDelivery,
  canManageDelivery,
  canManageCustomer,
  availableByProduct,
}: {
  order: CustomerOrderDetails;
  canManage: boolean;
  canReadDelivery: boolean;
  canManageDelivery: boolean;
  canManageCustomer: boolean;
  availableByProduct: ReadonlyMap<string, number>;
}) {
  const shipment = order.shipment;
  const activeReservationTotal = order.lines.reduce(
    (total, line) =>
      total +
      line.reservations
        .filter((reservation) => reservation.releasedAt === null)
        .reduce((sum, reservation) => sum + reservation.quantity, 0),
    0,
  );
  const historicalReservationTotal = order.lines.reduce(
    (total, line) =>
      total +
      line.reservations.reduce((sum, reservation) => sum + reservation.quantity, 0),
    0,
  );
  const fulfilledByProduct = new Map<string, number>();
  for (const movement of order.movements) {
    if (movement.type !== "OUT") continue;
    fulfilledByProduct.set(
      movement.productId,
      (fulfilledByProduct.get(movement.productId) ?? 0) + movement.quantity,
    );
  }
  const reservationProgress = percentage(
    order.lines.map((line) => {
      const reserved = line.reservations.reduce(
        (sum, reservation) =>
          sum +
          (order.status === "CONFIRMED" && reservation.releasedAt !== null
            ? 0
            : reservation.quantity),
        0,
      );
      return reserved / line.orderedQuantity;
    }),
  );
  const fulfillmentProgress = percentage(
    order.lines.map(
      (line) =>
        (fulfilledByProduct.get(line.productId) ?? 0) / line.orderedQuantity,
    ),
  );
  const reservedLineCount = order.lines.filter((line) => {
    const reserved = line.reservations.reduce(
      (sum, reservation) =>
        sum +
        (order.status === "CONFIRMED" && reservation.releasedAt !== null
          ? 0
          : reservation.quantity),
      0,
    );
    return reserved >= line.orderedQuantity;
  }).length;
  const fulfilledLineCount = order.lines.filter(
    (line) =>
      (fulfilledByProduct.get(line.productId) ?? 0) >= line.orderedQuantity,
  ).length;
  const shortages =
    order.status === "DRAFT"
      ? order.lines.flatMap((line) => {
          const available = availableByProduct.get(line.productId) ?? 0;
          return available < line.orderedQuantity
            ? [{ line, available, shortage: line.orderedQuantity - available }]
            : [];
        })
      : [];
  const activities = orderActivity(order);
  const hasDeliveryAccess = canReadDelivery;
  const hasCustomerRegion = Boolean(order.customer.city?.trim());
  const hasCustomerAddress = Boolean(order.customer.address?.trim());
  const hasCompleteDeliveryAddress = hasCustomerRegion && hasCustomerAddress;
  const customerLocation = [order.customer.city, order.customer.address]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value))
    .join(" · ");

  let promptTitle = "";
  let promptDetail = "";
  let promptTone: "sky" | "amber" | "emerald" | "rose" = "sky";
  if (order.status === "DRAFT" && shortages.length > 0) {
    promptTitle = "توجد عوائق قبل تأكيد الطلب";
    promptDetail = `${shortages.length} من الأصناف لا تملك رصيدًا كافيًا غير محجوز. أضف المخزون أو راجع الكميات قبل التأكيد.`;
    promptTone = "amber";
  } else if (order.status === "DRAFT") {
    promptTitle = "الخطوة التالية: تأكيد الطلب وحجز المخزون";
    promptDetail =
      "الرصيد الحالي يغطي الكميات المطلوبة. سيعيد النظام التحقق ويحجزها ذريًا عند التأكيد.";
    promptTone = "sky";
  } else if (order.status === "CONFIRMED") {
    promptTitle = "الطلب مؤكد والمخزون محجوز";
    promptDetail =
      "بعد تجهيز الأصناف، أكمل الطلب لتسجيل الصرف وتحديث أرصدة المخزون.";
    promptTone = "sky";
  } else if (order.status === "FULFILLED" && !shipment) {
    promptTitle = "تم صرف الطلب؛ التوصيل غير مسجل بعد";
    promptDetail = hasCompleteDeliveryAddress
      ? canManageDelivery
        ? "أنشئ سجل شحنة لبدء متابعة التوصيل وربطه بمسار عند الحاجة."
        : "بيانات الوجهة جاهزة. يمكن لفريق التوزيع إنشاء شحنة ومتابعتها."
      : `أكمل بيانات الوجهة أولًا حتى تتمكن من إنشاء شحنة. ${[
          !hasCustomerRegion ? "المدينة" : null,
          !hasCustomerAddress ? "العنوان" : null,
        ]
          .filter(Boolean)
          .join(" و")} غير مسجل.`;
    promptTone = hasCompleteDeliveryAddress ? "emerald" : "amber";
  } else if (shipment?.status === "DELIVERY_FAILED") {
    promptTitle = "تعذّر تسليم الشحنة";
    promptDetail =
      shipment.failedReason ??
      "راجع سجل الشحنة لتحديد سبب التعذر وخطوة المعالجة التالية.";
    promptTone = "rose";
  } else if (shipment?.status === "DELIVERED") {
    promptTitle = "اكتمل الطلب والتوصيل";
    promptDetail = shipment.receiverName
      ? `تم التسليم إلى ${shipment.receiverName}.`
      : "تم تسجيل التسليم بنجاح.";
    promptTone = "emerald";
  } else if (shipment) {
    promptTitle = "الطلب في مسار التوصيل";
    promptDetail = `حالة الشحنة: ${DELIVERY_SHIPMENT_STATUS_LABELS[shipment.status]}.`;
    promptTone = "sky";
  } else {
    promptTitle = "الطلب مغلق";
    promptDetail = "لا توجد إجراءات تشغيلية أخرى لهذا الطلب.";
    promptTone = order.status === "CANCELLED" ? "rose" : "emerald";
  }

  const promptClasses = {
    sky: "border-sky-200 bg-sky-50 text-sky-950",
    amber: "border-amber-200 bg-amber-50 text-amber-950",
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-950",
    rose: "border-rose-200 bg-rose-50 text-rose-950",
  };
  const activityIconClasses = {
    order: "bg-sky-100 text-sky-700",
    stock: "bg-amber-100 text-amber-700",
    delivery: "bg-violet-100 text-violet-700",
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-6 p-4 sm:p-6 lg:p-8">
      <nav className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/sales/orders"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-950"
        >
          <ArrowRight aria-hidden="true" className="size-4" />
          جميع الطلبات
        </Link>
        {canManage && order.status === "DRAFT" && (
          <Button
            variant="outline"
            render={<Link href={`/sales/orders/${order.id}/edit`} />}
          >
            <Pencil aria-hidden="true" />
            تعديل المسودة
          </Button>
        )}
      </nav>

      <header className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-l from-slate-950 via-slate-900 to-sky-950 px-5 py-6 text-white sm:px-8 sm:py-8">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-sky-200">
                مركز تنفيذ الطلب
              </p>
              <h1 className="mt-2 font-mono text-2xl font-semibold sm:text-3xl" dir="ltr">
                {order.orderNumber}
              </h1>
              <p className="mt-2 text-sm text-slate-300">
                أُنشئ {dateTimeFormatter.format(order.createdAt)} · بواسطة{" "}
                {order.createdBy.name}
              </p>
            </div>
            <CustomerOrderStatusBadge status={order.status} />
          </div>
          <div className="mt-7 grid gap-5 border-t border-white/10 pt-5 sm:grid-cols-2">
            <Meter
              label="تقدم الحجز"
              value={reservationProgress}
              detail={
                order.status === "CONFIRMED"
                  ? `${numberFormatter.format(reservedLineCount)} من ${numberFormatter.format(order.lines.length)} أصناف مغطاة بالحجز`
                  : historicalReservationTotal > 0
                    ? `${numberFormatter.format(reservedLineCount)} أصناف حُجزت تاريخيًا${activeReservationTotal === 0 ? " وتم تحريرها" : ""}`
                    : "لا توجد حجوزات لهذا الطلب"
              }
              color="sky"
            />
            <Meter
              label="تقدم الصرف"
              value={fulfillmentProgress}
              detail={
                order.status === "FULFILLED"
                  ? `${numberFormatter.format(fulfilledLineCount)} من ${numberFormatter.format(order.lines.length)} أصناف تم صرفها بالكامل`
                  : "يُسجل الصرف عند إكمال الطلب"
              }
              color="emerald"
            />
          </div>
        </div>

        <div className="grid gap-px bg-slate-200 sm:grid-cols-3">
          <div className="flex items-center gap-3 bg-white px-5 py-4">
            <span className="grid size-10 place-items-center rounded-xl bg-sky-50 text-sky-700">
              <UserRound aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">العميل</p>
              <p className="truncate font-medium text-slate-900">
                {order.customerName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-white px-5 py-4">
            <span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-700">
              <Box aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">بنود الطلب</p>
              <p className="font-medium text-slate-900">
                {numberFormatter.format(order.lines.length)} صنف
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-white px-5 py-4">
            <span className="grid size-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
              <CalendarClock aria-hidden="true" className="size-5" />
            </span>
            <div>
              <p className="text-xs text-slate-500">موعد الإنجاز المتوقع</p>
              <p className="font-medium text-slate-900">
                {order.expectedFulfillmentAt
                  ? dateFormatter.format(order.expectedFulfillmentAt)
                  : "غير محدد"}
              </p>
            </div>
          </div>
        </div>
      </header>

      <section
        aria-labelledby="next-action-title"
        className={`rounded-2xl border p-5 sm:p-6 ${promptClasses[promptTone]}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-white/80">
              {promptTone === "amber" || promptTone === "rose" ? (
                <CircleAlert aria-hidden="true" className="size-5" />
              ) : promptTone === "emerald" ? (
                <CircleCheck aria-hidden="true" className="size-5" />
              ) : (
                <ArrowLeft aria-hidden="true" className="size-5" />
              )}
            </span>
            <div>
              <h2 id="next-action-title" className="font-semibold">
                {promptTitle}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 opacity-80">
                {promptDetail}
              </p>
              {shortages.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {shortages.slice(0, 4).map(({ line, available, shortage }) => (
                    <li
                      key={line.id}
                      className="rounded-lg border border-amber-300/70 bg-white/70 px-3 py-2 text-xs"
                    >
                      <span className="font-medium">{line.productName}</span>
                      <span className="ms-2">
                        ناقص {numberFormatter.format(shortage)} {line.unit} ·{" "}
                        المتاح {numberFormatter.format(available)}
                      </span>
                    </li>
                  ))}
                  {shortages.length > 4 && (
                    <li className="px-2 py-2 text-xs">
                      و{numberFormatter.format(shortages.length - 4)} أصناف أخرى
                    </li>
                  )}
                </ul>
              )}
              {order.status === "CONFIRMED" &&
                order.lines.some((line) => {
                  const reserved = line.reservations
                    .filter((reservation) => reservation.releasedAt === null)
                    .reduce((sum, reservation) => sum + reservation.quantity, 0);
                  return reserved !== line.orderedQuantity;
                }) && (
                  <p className="mt-3 flex items-center gap-2 text-sm font-medium">
                    <CircleAlert aria-hidden="true" className="size-4" />
                    بعض حجوزات الأصناف لا تطابق الكمية المطلوبة؛ تحقق قبل الإكمال.
                  </p>
                )}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {canManage && (
              <CustomerOrderLifecycleActions
                orderId={order.id}
                status={order.status}
                canManage={canManage}
                appearance="light"
              />
            )}
            {order.status === "FULFILLED" &&
              !shipment &&
              canManageDelivery &&
              hasCompleteDeliveryAddress && (
                <Button
                  render={
                    <Link
                      href={`/distribution/deliveries/new?order=${order.id}`}
                    />
                  }
                >
                  <Truck aria-hidden="true" />
                  إنشاء شحنة
                </Button>
              )}
            {order.status === "FULFILLED" &&
              !shipment &&
              !hasCompleteDeliveryAddress &&
              canManageCustomer && (
                <Button
                  variant="outline"
                  render={
                    <Link href={`/sales/customers/${order.customerId}/edit`} />
                  }
                >
                  إضافة عنوان العميل
                </Button>
              )}
            {shipment && canReadDelivery && (
              <Button
                variant="outline"
                render={<Link href={`/distribution/deliveries/${shipment.id}`} />}
              >
                فتح سجل الشحنة
                <ArrowLeft aria-hidden="true" />
              </Button>
            )}
            {order.status === "FULFILLED" &&
              !shipment &&
              !canManageDelivery &&
              hasDeliveryAccess && (
                <Button
                  variant="outline"
                  render={<Link href="/distribution/deliveries" />}
                >
                  فتح سجل التوصيل
                </Button>
              )}
          </div>
        </div>
      </section>

      <Timeline order={order} shipment={shipment} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,0.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
            <div>
              <h2 className="font-semibold text-slate-950">أصناف الطلب</h2>
              <p className="mt-1 text-xs text-slate-500">
                حجز المخزون والصرف المسجل لكل صنف.
              </p>
            </div>
            <Badge
              variant="outline"
              className="border-slate-200 bg-slate-50 text-slate-700"
            >
              {numberFormatter.format(order.lines.length)} صنف
            </Badge>
          </header>
          <div className="divide-y divide-slate-100">
            {order.lines.map((line) => {
              const reservations = line.reservations;
              const activeReservation = reservations
                .filter((reservation) => reservation.releasedAt === null)
                .reduce((sum, reservation) => sum + reservation.quantity, 0);
              const totalReserved = reservations.reduce(
                (sum, reservation) => sum + reservation.quantity,
                0,
              );
              const fulfilled = fulfilledByProduct.get(line.productId) ?? 0;
              const available = availableByProduct.get(line.productId) ?? 0;
              const isShort = order.status === "DRAFT" && available < line.orderedQuantity;
              return (
                <article
                  key={line.id}
                  className="grid gap-4 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <h3 className="font-medium text-slate-900">
                      {line.productName}
                    </h3>
                    <p className="mt-1 font-mono text-xs text-slate-500" dir="ltr">
                      {line.productSku}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:min-w-[360px]">
                    <div>
                      <p className="text-xs text-slate-500">مطلوب</p>
                      <p className="mt-1 font-semibold tabular-nums text-slate-900">
                        {numberFormatter.format(line.orderedQuantity)} {line.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">
                        {order.status === "DRAFT" ? "متاح الآن" : "محجوز الآن"}
                      </p>
                      <p
                        className={`mt-1 font-semibold tabular-nums ${
                          isShort ? "text-amber-800" : "text-slate-900"
                        }`}
                      >
                        {numberFormatter.format(
                          order.status === "DRAFT" ? available : activeReservation,
                        )}{" "}
                        {line.unit}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">الحجز</p>
                      <p className="mt-1 text-xs text-slate-700">
                        {activeReservation > 0
                          ? "نشط"
                          : totalReserved > 0
                            ? "محرر"
                            : "غير محجوز"}
                        {totalReserved > 0 && (
                          <span className="ms-1 text-slate-500">
                            ({numberFormatter.format(totalReserved)} {line.unit})
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">تم صرفه</p>
                      <p className="mt-1 text-xs font-medium text-emerald-800">
                        {numberFormatter.format(fulfilled)} {line.unit}
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="grid gap-3 border-t border-slate-200 bg-slate-50/70 p-5 sm:grid-cols-2">
            <Meter
              label="تغطية الحجز"
              value={reservationProgress}
              detail={`${numberFormatter.format(reservedLineCount)} من ${numberFormatter.format(order.lines.length)} أصناف مغطاة`}
              color="sky"
            />
            <Meter
              label="تغطية الصرف"
              value={fulfillmentProgress}
              detail={`${numberFormatter.format(fulfilledLineCount)} من ${numberFormatter.format(order.lines.length)} أصناف صُرفت بالكامل`}
              color="emerald"
            />
          </div>
        </section>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-950">العميل والوجهة</h2>
                <p className="mt-1 text-xs text-slate-500">
                  بيانات العميل المرتبطة بالطلب.
                </p>
              </div>
              <UserRound aria-hidden="true" className="size-5 text-slate-400" />
            </div>
            <p className="mt-4 text-lg font-semibold text-slate-900">
              {order.customerName}
            </p>
            {order.customer.contactPerson && (
              <p className="mt-1 text-sm text-slate-600">
                جهة الاتصال: {order.customer.contactPerson}
              </p>
            )}
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
              {order.customer.phone && (
                <p className="flex items-start gap-2 text-slate-700">
                  <Phone aria-hidden="true" className="mt-0.5 size-4 text-slate-400" />
                  <span dir="ltr">{order.customer.phone}</span>
                </p>
              )}
              {customerLocation ? (
                <p className="flex items-start gap-2 text-slate-700">
                  <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />
                  <span>{customerLocation}</span>
                </p>
              ) : (
                <p className="flex items-start gap-2 text-amber-800">
                  <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  لا يوجد عنوان محفوظ للعميل.
                </p>
              )}
              {order.customer.email && (
                <p className="break-all text-slate-600">{order.customer.email}</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-950">التوصيل</h2>
                <p className="mt-1 text-xs text-slate-500">
                  سجل الشحن مرتبط بالطلب عند توفره.
                </p>
              </div>
              <Truck aria-hidden="true" className="size-5 text-slate-400" />
            </div>
            {shipment ? (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-sm font-semibold text-sky-800" dir="ltr">
                    {shipment.reference}
                  </p>
                  <Badge
                    variant="outline"
                    className="border-slate-200 bg-slate-50 text-slate-700"
                  >
                    {DELIVERY_SHIPMENT_STATUS_LABELS[shipment.status]}
                  </Badge>
                </div>
                <p className="text-sm text-slate-600">
                  الموعد المتوقع: {dateFormatter.format(shipment.expectedDeliveryAt)}
                </p>
                <p className="text-sm text-slate-600">
                  {[shipment.region, shipment.address].filter(Boolean).join(" · ")}
                </p>
                {shipment.run && (
                  <p className="text-sm text-slate-600">
                    المسار: {shipment.run.runNumber}
                  </p>
                )}
                {hasDeliveryAccess && (
                  <Button
                    className="w-full"
                    variant="outline"
                    render={
                      <Link href={`/distribution/deliveries/${shipment.id}`} />
                    }
                  >
                    عرض سجل الشحنة
                    <ArrowLeft aria-hidden="true" />
                  </Button>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-800">
                  {order.status === "FULFILLED"
                    ? "لا يوجد سجل شحنة لهذا الطلب."
                    : "يمكن إنشاء الشحنة بعد إكمال طلب العميل."}
                </p>
                {order.status === "FULFILLED" && hasCompleteDeliveryAddress && (
                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    {canManageDelivery
                      ? "استخدم الإجراء المقترح أعلى الصفحة لبدء متابعة التوصيل."
                      : "يمكن لفريق التوزيع إنشاء شحنة ومتابعة التوصيل."}
                  </p>
                )}
              </div>
            )}
          </section>
        </aside>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-950">النشاط والسجل</h2>
            <p className="mt-1 text-xs text-slate-500">
              أحداث الطلب والمخزون والتوصيل مرتبة زمنيًا.
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-slate-200 bg-slate-50 text-slate-700"
          >
            {numberFormatter.format(activities.length)} أحداث
          </Badge>
        </header>
        {activities.length === 0 ? (
          <p className="px-5 py-8 text-sm text-slate-500">
            لا توجد أحداث مسجلة لهذا الطلب.
          </p>
        ) : (
          <ol className="divide-y divide-slate-100">
            {activities.map((activity) => (
              <li
                key={activity.id}
                className="flex flex-wrap items-start gap-3 px-5 py-4"
              >
                <span
                  className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-full ${activityIconClasses[activity.kind]}`}
                >
                  {activity.kind === "stock" ? (
                    <Box aria-hidden="true" className="size-4" />
                  ) : activity.kind === "delivery" ? (
                    <Truck aria-hidden="true" className="size-4" />
                  ) : (
                    <Clock3 aria-hidden="true" className="size-4" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    {activity.title}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {activity.detail}
                  </p>
                </div>
                <time
                  dateTime={activity.at.toISOString()}
                  className="whitespace-nowrap text-xs text-slate-500"
                >
                  {dateTimeFormatter.format(activity.at)}
                </time>
              </li>
            ))}
          </ol>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-500">
          الطلب {CUSTOMER_ORDER_STATUS_LABELS[order.status].toLowerCase()} · آخر
          تحديث {dateTimeFormatter.format(order.updatedAt)}
        </p>
        <Button
          variant="ghost"
          render={<Link href="/sales/orders" />}
        >
          العودة إلى الطلبات
          <ArrowLeft aria-hidden="true" />
        </Button>
      </footer>
    </main>
  );
}
