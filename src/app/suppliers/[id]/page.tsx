import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowUpRight,
  Building2,
  ChevronLeft,
  CircleCheck,
  CircleX,
  ClipboardList,
  Clock3,
  ChartNoAxesCombined,
  Mail,
  PackageCheck,
  Pencil,
  Phone,
  Plus,
  Send,
  ShoppingCart,
  Truck,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PurchaseOrderStatusBadge } from "@/components/purchasing/PurchaseOrderStatusBadge";
import { SupplierStatusControl } from "@/components/purchasing/SupplierStatusControl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import type { PurchaseOrderStatus } from "@/lib/purchase-order-state";
import {
  buildSupplierCompletionTrend,
  calculateSupplierPerformance,
  getSupplierPerformanceNow,
  getSupplierPerformanceTrendStart,
  getSupplierPerformanceWindow,
  isSupplierPerformancePeriod,
  type SupplierPerformancePeriod,
} from "@/lib/supplier-performance";
import { SupplierPerformancePanel } from "@/components/purchasing/SupplierPerformancePanel";

type SupplierView =
  | "overview"
  | "orders"
  | "receipts"
  | "activity"
  | "performance";
type SupplierActivityEvent = {
  id: string;
  date: Date;
  kind: "created" | "submitted" | "received" | "cancelled" | "receipt";
  label: string;
  orderId: string;
  orderNumber: string;
  icon: LucideIcon;
};

const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const dateTimeFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});
const numberFormatter = new Intl.NumberFormat("ar-DZ");
const openOrderStatuses: readonly PurchaseOrderStatus[] = [
  "SUBMITTED",
  "PARTIALLY_RECEIVED",
];

const purchaseOrderStatuses: Array<{
  status: PurchaseOrderStatus;
  label: string;
}> = [
  { status: "DRAFT", label: "مسودات" },
  { status: "SUBMITTED", label: "مرسلة" },
  { status: "PARTIALLY_RECEIVED", label: "استلام جزئي" },
  { status: "RECEIVED", label: "مكتملة" },
  { status: "CANCELLED", label: "ملغاة" },
];

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function sectionHref(
  supplierId: string,
  view: SupplierView,
  period?: SupplierPerformancePeriod,
) {
  const params = new URLSearchParams();
  if (view !== "overview") params.set("view", view);
  if (view === "performance" && period) params.set("period", period);
  const search = params.size ? `?${params.toString()}` : "";
  return `/suppliers/${encodeURIComponent(supplierId)}${search}#supplier-content`;
}

function ProfileField({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid min-w-0 gap-1 border-b border-border/70 py-3 last:border-0 sm:grid-cols-[145px_minmax(0,1fr)] sm:gap-4 ${className}`}
    >
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-medium text-foreground">
        {children}
      </dd>
    </div>
  );
}

function InformationGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
        {title}
      </h3>
      <dl className="mt-1">{children}</dl>
    </section>
  );
}

function SmartLink({
  href,
  icon: Icon,
  label,
  count,
  accentClass,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  count: number;
  accentClass: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-[150px] items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-w-0"
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${accentClass}`}>
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <span className="min-w-0">
        <span className="block text-lg font-semibold leading-5 tabular-nums text-foreground">
          {numberFormatter.format(count)}
        </span>
        <span className="mt-1 block whitespace-nowrap text-xs text-muted-foreground group-hover:text-foreground">
          {label}
        </span>
      </span>
      <ChevronLeft
        aria-hidden="true"
        className="ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-0.5 group-hover:text-primary"
      />
    </Link>
  );
}

export default async function SupplierDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const principal = await requirePagePermission("supplier.read");
  const canManage = hasPermission(principal.role, "supplier.manage");
  const canReadPurchaseOrders = hasPermission(principal.role, "purchase_order.read");
  const canCreatePurchaseOrder = hasPermission(principal.role, "purchase_order.create");
  await connection();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const saved = firstValue(query.saved) === "1";
  const requestedPeriod = firstValue(query.period);
  const performancePeriod: SupplierPerformancePeriod =
    isSupplierPerformancePeriod(requestedPeriod) ? requestedPeriod : "90d";
  const performanceNow = getSupplierPerformanceNow();
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: { _count: { select: { purchaseOrders: true } } },
  });
  if (!supplier) notFound();

  const requestedView = firstValue(query.view);
  const selectedView: SupplierView =
    requestedView === "orders" ||
    requestedView === "receipts" ||
    requestedView === "activity" ||
    requestedView === "performance"
      ? canReadPurchaseOrders
        ? requestedView
        : "overview"
      : "overview";

  const [orders, orderStatusCounts, receiptCount, receipts, activityOrders] =
    canReadPurchaseOrders
      ? await Promise.all([
          prisma.purchaseOrder.findMany({
            where: { supplierId: supplier.id },
            select: {
              id: true,
              orderNumber: true,
              status: true,
              createdAt: true,
              submittedAt: true,
              receivedAt: true,
              _count: { select: { lines: true } },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 20,
          }),
          prisma.purchaseOrder.groupBy({
            by: ["status"],
            where: { supplierId: supplier.id },
            _count: { _all: true },
          }),
          prisma.purchaseOrderReceipt.count({
            where: { purchaseOrder: { supplierId: supplier.id } },
          }),
          prisma.purchaseOrderReceipt.findMany({
            where: { purchaseOrder: { supplierId: supplier.id } },
            select: {
              id: true,
              createdAt: true,
              purchaseOrder: {
                select: { id: true, orderNumber: true, status: true },
              },
              _count: { select: { movements: true } },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 15,
          }),
          prisma.purchaseOrder.findMany({
            where: { supplierId: supplier.id },
            select: {
              id: true,
              orderNumber: true,
              createdAt: true,
              submittedAt: true,
              receivedAt: true,
              cancelledAt: true,
            },
            orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
            take: 20,
          }),
        ])
      : [[], [], 0, [], []];

  const performanceWindow = getSupplierPerformanceWindow(
    performancePeriod,
    performanceNow,
  );
  const performanceTrendStart = getSupplierPerformanceTrendStart(
    performancePeriod,
    performanceNow,
  );
  const [performanceOrders, completedPerformanceOrders] =
    selectedView === "performance" && canReadPurchaseOrders
      ? await Promise.all([
          prisma.purchaseOrder.findMany({
            where: {
              supplierId: supplier.id,
              ...(performanceWindow.from
                ? { createdAt: { gte: performanceWindow.from, lte: performanceWindow.to } }
                : { createdAt: { lte: performanceWindow.to } }),
              status: { in: ["PARTIALLY_RECEIVED", "RECEIVED"] },
              lines: { some: { receivedQuantity: { gt: 0 } } },
            },
            select: {
              id: true,
              orderNumber: true,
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
              supplierId: supplier.id,
              status: "RECEIVED",
              receivedAt: { gte: performanceTrendStart, lte: performanceNow },
            },
            select: { supplierId: true, receivedAt: true },
            orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
          }),
        ])
      : [[], []];
  const performanceScorecard = calculateSupplierPerformance(
    performanceOrders,
    performanceWindow,
  );
  const performanceTrend = buildSupplierCompletionTrend(
    completedPerformanceOrders.flatMap((order) =>
      order.receivedAt
        ? [{ supplierId: order.supplierId, receivedAt: order.receivedAt }]
        : [],
    ),
    performancePeriod,
    performanceNow,
    supplier.id,
  );

  const getStatusCount = (status: PurchaseOrderStatus) =>
    orderStatusCounts.find((item) => item.status === status)?._count._all ?? 0;
  const openOrderCount = openOrderStatuses.reduce(
    (total, status) => total + getStatusCount(status),
    0,
  );

  const activityEvents = canReadPurchaseOrders
    ? [
        ...activityOrders.flatMap((order) => {
          const events: SupplierActivityEvent[] = [
            {
              id: `${order.id}-created`,
              date: order.createdAt,
              kind: "created",
              label: "إنشاء أمر شراء",
              orderId: order.id,
              orderNumber: order.orderNumber,
              icon: ClipboardList,
            },
          ];
          if (order.submittedAt) {
            events.push({
              id: `${order.id}-submitted`,
              date: order.submittedAt,
              kind: "submitted",
              label: "إرسال أمر الشراء",
              orderId: order.id,
              orderNumber: order.orderNumber,
              icon: Send,
            });
          }
          if (order.receivedAt) {
            events.push({
              id: `${order.id}-received`,
              date: order.receivedAt,
              kind: "received",
              label: "اكتمال استلام الأمر",
              orderId: order.id,
              orderNumber: order.orderNumber,
              icon: CircleCheck,
            });
          }
          if (order.cancelledAt) {
            events.push({
              id: `${order.id}-cancelled`,
              date: order.cancelledAt,
              kind: "cancelled",
              label: "إلغاء أمر الشراء",
              orderId: order.id,
              orderNumber: order.orderNumber,
              icon: CircleX,
            });
          }
          return events;
        }),
        ...receipts.map((receipt) => ({
          id: receipt.id,
          date: receipt.createdAt,
          kind: "receipt",
          label: "تسجيل استلام مخزون",
          orderId: receipt.purchaseOrder.id,
          orderNumber: receipt.purchaseOrder.orderNumber,
          icon: PackageCheck,
        })),
      ]
        .sort((left, right) => right.date.getTime() - left.date.getTime())
        .slice(0, 15)
    : [];

  const views: Array<{ id: SupplierView; label: string; icon: LucideIcon }> = [
    { id: "overview", label: "نظرة عامة", icon: Building2 },
    ...(canReadPurchaseOrders
      ? [
          { id: "orders" as const, label: "أوامر الشراء", icon: ClipboardList },
          { id: "receipts" as const, label: "الاستلامات", icon: PackageCheck },
          { id: "activity" as const, label: "النشاط", icon: Clock3 },
          {
            id: "performance" as const,
            label: "تقييم الأداء",
            icon: ChartNoAxesCombined,
          },
        ]
      : []),
  ];

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <nav aria-label="مسار التنقل" className="text-sm text-muted-foreground">
        <Link href="/suppliers" className="transition-colors hover:text-foreground">
          الموردون
        </Link>
        <span aria-hidden="true" className="mx-2 text-border">/</span>
        <span className="font-medium text-foreground">{supplier.name}</span>
      </nav>

      {saved && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          تم حفظ بيانات المورد بنجاح.
        </p>
      )}

      <header className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between lg:px-7">
          <div className="flex min-w-0 items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm sm:size-16">
              <Building2 aria-hidden="true" className="size-7 sm:size-8" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="max-w-full break-words text-2xl font-semibold tracking-tight text-foreground sm:text-[1.8rem]">
                  {supplier.name}
                </h1>
                <Badge
                  variant="outline"
                  className={
                    supplier.isActive
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }
                >
                  {supplier.isActive ? "نشط" : "غير نشط"}
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-xs">مرجع السجل</span>
                  <span
                    dir="ltr"
                    title={supplier.id}
                    className="max-w-40 truncate rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground"
                  >
                    {supplier.id}
                  </span>
                </span>
                {supplier.contactPerson && (
                  <span className="inline-flex items-center gap-1.5">
                    <UserRound aria-hidden="true" className="size-4" />
                    {supplier.contactPerson}
                  </span>
                )}
                {supplier.phone && (
                  <a
                    href={`tel:${supplier.phone}`}
                    dir="auto"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
                  >
                    <Phone aria-hidden="true" className="size-4" />
                    {supplier.phone}
                  </a>
                )}
                {supplier.email && (
                  <a
                    href={`mailto:${supplier.email}`}
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 text-start transition-colors hover:text-primary"
                  >
                    <Mail aria-hidden="true" className="size-4" />
                    {supplier.email}
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
            {supplier.isActive && canCreatePurchaseOrder && (
              <Button
                render={
                  <Link
                    href={`/purchase-orders/new?supplierId=${encodeURIComponent(id)}`}
                  />
                }
              >
                <Plus aria-hidden="true" />
                أمر شراء جديد
              </Button>
            )}
            {canManage && (
              <>
                <Button
                  variant="outline"
                  render={<Link href={`/suppliers/${id}/edit`} />}
                >
                  <Pencil aria-hidden="true" />
                  تعديل
                </Button>
                <SupplierStatusControl
                  supplierId={supplier.id}
                  supplierName={supplier.name}
                  isActive={supplier.isActive}
                  purchaseOrderCount={supplier._count.purchaseOrders}
                />
              </>
            )}
          </div>
        </div>

        {canReadPurchaseOrders && (
          <nav
            aria-label="روابط التعاملات"
            className="flex flex-wrap items-stretch gap-1 border-t border-border px-3 py-2 sm:px-5 lg:px-6"
          >
            <SmartLink
              href={sectionHref(supplier.id, "orders")}
              icon={ClipboardList}
              label="أوامر الشراء"
              count={supplier._count.purchaseOrders}
              accentClass="bg-primary/8 text-primary"
            />
            <SmartLink
              href={sectionHref(supplier.id, "orders")}
              icon={Truck}
              label="بانتظار الاستلام"
              count={openOrderCount}
              accentClass="bg-amber-50 text-amber-700"
            />
            <SmartLink
              href={sectionHref(supplier.id, "receipts")}
              icon={PackageCheck}
              label="الاستلامات"
              count={receiptCount}
              accentClass="bg-emerald-50 text-emerald-700"
            />
          </nav>
        )}
      </header>

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
        <nav
          aria-label="أقسام ملف المورد"
          className="flex overflow-x-auto border-b border-border px-3 sm:px-5"
        >
          {views.map(({ id: view, label, icon: Icon }) => (
            <Link
              key={view}
              href={sectionHref(
                supplier.id,
                view,
                view === "performance" ? performancePeriod : undefined,
              )}
              aria-current={selectedView === view ? "page" : undefined}
              className={`relative flex min-h-12 shrink-0 items-center gap-2 px-3 text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50 sm:px-4 ${
                selectedView === view
                  ? "text-primary after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary sm:after:inset-x-4"
                  : "text-muted-foreground"
              }`}
            >
              <Icon aria-hidden="true" className="size-4" />
              {label}
              {view === "orders" && canReadPurchaseOrders && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                  {numberFormatter.format(supplier._count.purchaseOrders)}
                </span>
              )}
              {view === "receipts" && canReadPurchaseOrders && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
                  {numberFormatter.format(receiptCount)}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div id="supplier-content" className="p-4 sm:p-6 lg:p-7">
          {selectedView === "overview" && (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
              <section aria-labelledby="supplier-information-heading">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-primary">
                      ملف الشريك
                    </p>
                    <h2
                      id="supplier-information-heading"
                      className="mt-1 text-lg font-semibold text-foreground"
                    >
                      بيانات المورد
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      معلومات الشركة والتواصل والعنوان المحفوظة في PROgestic.
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      variant="outline"
                      size="sm"
                      render={<Link href={`/suppliers/${id}/edit`} />}
                    >
                      <Pencil aria-hidden="true" />
                      تعديل البيانات
                    </Button>
                  )}
                </div>

                <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
                  <InformationGroup title="بيانات السجل">
                    <ProfileField label="اسم المورد">{supplier.name}</ProfileField>
                    <ProfileField label="معرّف المورد">
                      <span dir="ltr" className="font-mono text-xs">
                        {supplier.id}
                      </span>
                    </ProfileField>
                    <ProfileField label="حالة التعامل">
                      <span
                        className={
                          supplier.isActive
                            ? "inline-flex items-center gap-1.5 text-emerald-700"
                            : "inline-flex items-center gap-1.5 text-slate-600"
                        }
                      >
                        <span
                          className={`size-1.5 rounded-full ${
                            supplier.isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {supplier.isActive ? "نشط" : "غير نشط"}
                      </span>
                    </ProfileField>
                    <ProfileField label="تاريخ الإضافة">
                      {dateFormatter.format(supplier.createdAt)}
                    </ProfileField>
                  </InformationGroup>

                  <InformationGroup title="جهات التواصل">
                    <ProfileField label="الشخص المسؤول">
                      {supplier.contactPerson || "—"}
                    </ProfileField>
                    <ProfileField label="الهاتف">
                      {supplier.phone ? (
                        <a
                          href={`tel:${supplier.phone}`}
                          dir="auto"
                          className="hover:text-primary"
                        >
                          {supplier.phone}
                        </a>
                      ) : "—"}
                    </ProfileField>
                    <ProfileField label="البريد الإلكتروني">
                      {supplier.email ? (
                        <a
                          href={`mailto:${supplier.email}`}
                          dir="ltr"
                          className="text-start hover:text-primary"
                        >
                          {supplier.email}
                        </a>
                      ) : "—"}
                    </ProfileField>
                  </InformationGroup>

                  <InformationGroup title="الموقع والملاحظات">
                    <ProfileField label="العنوان">
                      {supplier.address || "لا يوجد عنوان مسجل"}
                    </ProfileField>
                    <ProfileField label="ملاحظات داخلية" className="sm:items-start">
                      {supplier.notes ? (
                        <span className="whitespace-pre-wrap leading-6">
                          {supplier.notes}
                        </span>
                      ) : "لا توجد ملاحظات"}
                    </ProfileField>
                  </InformationGroup>
                </div>
              </section>

              <aside className="rounded-xl border border-border bg-muted/25 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-wide text-primary">
                      التوريد
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-foreground">
                      ملخص التعاملات
                    </h2>
                  </div>
                  <ShoppingCart
                    aria-hidden="true"
                    className="size-5 text-muted-foreground"
                  />
                </div>

                {canReadPurchaseOrders ? (
                  <>
                    <dl className="mt-4 divide-y divide-border rounded-lg border border-border bg-card px-3">
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-sm text-muted-foreground">
                          إجمالي أوامر الشراء
                        </dt>
                        <dd className="font-semibold tabular-nums text-foreground">
                          {numberFormatter.format(supplier._count.purchaseOrders)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-sm text-muted-foreground">
                          بانتظار الاستلام
                        </dt>
                        <dd className="font-semibold tabular-nums text-amber-700">
                          {numberFormatter.format(openOrderCount)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 py-3">
                        <dt className="text-sm text-muted-foreground">
                          عمليات الاستلام
                        </dt>
                        <dd className="font-semibold tabular-nums text-emerald-700">
                          {numberFormatter.format(receiptCount)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h3 className="text-xs font-semibold text-muted-foreground">
                          أحدث أمر شراء
                        </h3>
                        <Link
                          href={sectionHref(supplier.id, "orders")}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          كل الأوامر
                        </Link>
                      </div>
                      {orders[0] ? (
                        <Link
                          href={`/purchase-orders/${orders[0].id}`}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30 hover:bg-primary/[0.02]"
                        >
                          <span className="min-w-0">
                            <span
                              dir="ltr"
                              className="block truncate text-start font-mono text-sm font-semibold text-foreground"
                            >
                              {orders[0].orderNumber}
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {dateFormatter.format(orders[0].createdAt)}
                            </span>
                          </span>
                          <PurchaseOrderStatusBadge
                            status={orders[0].status}
                            light
                          />
                        </Link>
                      ) : (
                        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                          لا توجد أوامر شراء حتى الآن.
                        </p>
                      )}
                    </div>

                    <Link
                      href={sectionHref(supplier.id, "activity")}
                      className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      عرض سجل النشاط
                      <ArrowUpRight aria-hidden="true" className="size-4" />
                    </Link>
                  </>
                ) : (
                  <p className="mt-4 rounded-lg border border-border bg-card px-3 py-4 text-sm text-muted-foreground">
                    تتطلب تفاصيل التعاملات صلاحية قراءة أوامر الشراء.
                  </p>
                )}
              </aside>
            </div>
          )}

          {selectedView === "orders" && canReadPurchaseOrders && (
            <section aria-labelledby="supplier-orders-heading">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-primary">
                    سجل المشتريات
                  </p>
                  <h2
                    id="supplier-orders-heading"
                    className="mt-1 text-lg font-semibold text-foreground"
                  >
                    أوامر الشراء
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    أحدث {numberFormatter.format(orders.length)} من{" "}
                    {numberFormatter.format(supplier._count.purchaseOrders)} أمر لهذا المورد.
                  </p>
                </div>
                {supplier.isActive && canCreatePurchaseOrder && (
                  <Button
                    render={
                      <Link
                        href={`/purchase-orders/new?supplierId=${encodeURIComponent(id)}`}
                      />
                    }
                  >
                    <Plus aria-hidden="true" />
                    إنشاء أمر شراء
                  </Button>
                )}
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-y border-border py-3">
                {purchaseOrderStatuses.map(({ status, label }) => (
                  <span
                    key={status}
                    className="inline-flex items-center gap-2 rounded-full bg-muted/60 py-1 ps-2 pe-2.5"
                  >
                    <PurchaseOrderStatusBadge status={status} light />
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {numberFormatter.format(getStatusCount(status))} {label}
                    </span>
                  </span>
                ))}
              </div>

              {orders.length ? (
                <div className="mt-3 overflow-x-auto">
                  <Table className="min-w-[850px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead>رقم الأمر</TableHead>
                        <TableHead>تاريخ الإنشاء</TableHead>
                        <TableHead>تاريخ الإرسال</TableHead>
                        <TableHead>الأصناف</TableHead>
                        <TableHead>الاستلام</TableHead>
                        <TableHead>الحالة</TableHead>
                        <TableHead><span className="sr-only">فتح الأمر</span></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((order) => (
                        <TableRow key={order.id}>
                          <TableCell>
                            <Link
                              href={`/purchase-orders/${order.id}`}
                              className="font-mono font-semibold text-primary hover:underline"
                              dir="ltr"
                            >
                              {order.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell>{dateFormatter.format(order.createdAt)}</TableCell>
                          <TableCell>
                            {order.submittedAt
                              ? dateFormatter.format(order.submittedAt)
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {numberFormatter.format(order._count.lines)}
                          </TableCell>
                          <TableCell>
                            {order.receivedAt
                              ? dateFormatter.format(order.receivedAt)
                              : "—"}
                          </TableCell>
                          <TableCell>
                            <PurchaseOrderStatusBadge status={order.status} light />
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/purchase-orders/${order.id}`}
                              aria-label={`فتح أمر الشراء ${order.orderNumber}`}
                              className="inline-grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                            >
                              <ChevronLeft aria-hidden="true" className="size-4" />
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  className="mt-3"
                  icon={ClipboardList}
                  title="لا توجد أوامر شراء مرتبطة"
                  description="ستظهر هنا أوامر الشراء عند إنشائها لهذا المورد."
                  action={
                    supplier.isActive && canCreatePurchaseOrder ? (
                      <Button
                        size="sm"
                        render={
                          <Link
                            href={`/purchase-orders/new?supplierId=${encodeURIComponent(id)}`}
                          />
                        }
                      >
                        <Plus aria-hidden="true" />
                        إنشاء أول أمر شراء
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </section>
          )}

          {selectedView === "receipts" && canReadPurchaseOrders && (
            <section aria-labelledby="supplier-receipts-heading">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-primary">
                    الاستلام والمخزون
                  </p>
                  <h2
                    id="supplier-receipts-heading"
                    className="mt-1 text-lg font-semibold text-foreground"
                  >
                    سجل الاستلامات
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {numberFormatter.format(receiptCount)} عملية مرتبطة بأوامر هذا المورد.
                    يظهر أحدث 15 سجلًا.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                  <PackageCheck aria-hidden="true" className="size-4 text-emerald-700" />
                  الاستلامات تُسجل من أمر الشراء
                </div>
              </div>

              {receipts.length ? (
                <div className="mt-5 overflow-x-auto rounded-lg border border-border">
                  <Table className="min-w-[850px]">
                    <TableHeader>
                      <TableRow className="bg-muted/35 hover:bg-muted/35">
                        <TableHead>مرجع الاستلام</TableHead>
                        <TableHead>تاريخ ووقت التسجيل</TableHead>
                        <TableHead>أمر الشراء</TableHead>
                        <TableHead>حركات المخزون</TableHead>
                        <TableHead>حالة الأمر</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.map((receipt) => (
                        <TableRow key={receipt.id}>
                          <TableCell>
                            <span
                              dir="ltr"
                              title={receipt.id}
                              className="block max-w-48 truncate text-start font-mono text-xs text-muted-foreground"
                            >
                              {receipt.id}
                            </span>
                          </TableCell>
                          <TableCell>
                            {dateTimeFormatter.format(receipt.createdAt)}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/purchase-orders/${receipt.purchaseOrder.id}`}
                              className="font-mono font-semibold text-primary hover:underline"
                              dir="ltr"
                            >
                              {receipt.purchaseOrder.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell>
                            {numberFormatter.format(receipt._count.movements)}
                          </TableCell>
                          <TableCell>
                            <PurchaseOrderStatusBadge
                              status={receipt.purchaseOrder.status}
                              light
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <EmptyState
                  className="mt-5 rounded-xl border border-dashed border-border"
                  icon={PackageCheck}
                  title="لا توجد عمليات استلام مسجلة"
                  description="تظهر هنا سجلات الاستلام الفعلية بعد استلام أصناف أمر شراء."
                />
              )}
            </section>
          )}

          {selectedView === "activity" && canReadPurchaseOrders && (
            <section aria-labelledby="supplier-activity-heading">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wide text-primary">
                    سجل العمليات
                  </p>
                  <h2
                    id="supplier-activity-heading"
                    className="mt-1 text-lg font-semibold text-foreground"
                  >
                    نشاط المورد
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    أحداث مستمدة من أوامر الشراء والاستلامات المسجلة، مرتبة من الأحدث.
                  </p>
                </div>
                <Badge variant="outline" className="border-border bg-muted/40 text-muted-foreground">
                  أحدث {numberFormatter.format(activityEvents.length)} حدثًا
                </Badge>
              </div>

              {activityEvents.length ? (
                <ol className="mt-6">
                  {activityEvents.map((event, index) => {
                    const Icon = event.icon;
                    const tone =
                      event.kind === "received"
                        ? "bg-emerald-50 text-emerald-700"
                        : event.kind === "cancelled"
                          ? "bg-rose-50 text-rose-700"
                          : event.kind === "submitted"
                            ? "bg-sky-50 text-sky-700"
                            : event.kind === "receipt"
                              ? "bg-teal-50 text-teal-700"
                              : "bg-primary/8 text-primary";
                    return (
                      <li
                        key={event.id}
                        className="relative grid grid-cols-[36px_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0 sm:grid-cols-[40px_minmax(0,1fr)] sm:gap-x-4"
                      >
                        {index < activityEvents.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-9 start-[17px] w-px bg-border sm:start-[19px]"
                          />
                        )}

                        <span
                          className={`relative z-10 grid size-9 place-items-center rounded-full ring-4 ring-card sm:size-10 ${tone}`}
                        >
                          <Icon aria-hidden="true" className="size-4" />
                        </span>
                        <div className="min-w-0 border-b border-border/70 pb-5 last:border-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <h3 className="text-sm font-semibold text-foreground">
                              {event.label}
                            </h3>
                            <time
                              dateTime={event.date.toISOString()}
                              className="text-xs text-muted-foreground"
                            >
                              {dateTimeFormatter.format(event.date)}
                            </time>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">
                            أمر شراء{" "}
                            <Link
                              href={`/purchase-orders/${event.orderId}`}
                              className="font-mono font-medium text-primary hover:underline"
                              dir="ltr"
                            >
                              {event.orderNumber}
                            </Link>
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <EmptyState
                  className="mt-5 rounded-xl border border-dashed border-border"
                  icon={Clock3}
                  title="لا يوجد نشاط مسجل بعد"
                  description="ستظهر هنا أحداث إنشاء أوامر الشراء وإرسالها والاستلامات الفعلية."
                  action={
                    supplier.isActive && canCreatePurchaseOrder ? (
                      <Button
                        size="sm"
                        render={
                          <Link
                            href={`/purchase-orders/new?supplierId=${encodeURIComponent(id)}`}
                          />
                        }
                      >
                        <Plus aria-hidden="true" />
                        إنشاء أمر شراء
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </section>
          )}

          {selectedView === "performance" && canReadPurchaseOrders && (
            <SupplierPerformancePanel
              supplierId={supplier.id}
              period={performancePeriod}
              asOf={performanceNow}
              scorecard={performanceScorecard}
              trend={performanceTrend}
            />
          )}
        </div>
      </section>
    </main>
  );
}
