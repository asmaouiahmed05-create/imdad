import Link from "next/link";
import { connection } from "next/server";
import { Fragment } from "react";
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  ChartNoAxesCombined,
  ChevronDown,
  ClipboardList,
  Clock3,
  LayoutGrid,
  List,
  Mail,
  PackageSearch,
  Plus,
  Search,
  SlidersHorizontal,
  Truck,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { SupplierStatusControl } from "@/components/purchasing/SupplierStatusControl";
import { ImportExportPanel } from "@/components/data-transfer/ImportExportPanel";

const PAGE_SIZE = 15;
const numberFormatter = new Intl.NumberFormat("ar-DZ");
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type SupplierView = "list" | "kanban";
type SupplierGroup = "none" | "status" | "purchasing";
type PurchaseActivity =
  | "all"
  | "with-orders"
  | "without-orders"
  | "recent-orders"
  | "quiet";
type SupplierSort = "name" | "name-desc" | "orders" | "recent";

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function supplierHref({
  query,
  active,
  activity,
  sort,
  view,
  group,
  page,
}: {
  query: string;
  active: string;
  activity: PurchaseActivity;
  sort: SupplierSort;
  view: SupplierView;
  group: SupplierGroup;
  page: number;
}) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (active !== "all") params.set("active", active);
  if (activity !== "all") params.set("activity", activity);
  if (sort !== "name") params.set("sort", sort);
  if (view !== "list") params.set("view", view);
  if (group !== "none") params.set("group", group);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/suppliers?${search}` : "/suppliers";
}

function getActivityLabel(activity: PurchaseActivity) {
  switch (activity) {
    case "with-orders":
      return "لديهم أوامر شراء";
    case "without-orders":
      return "بلا أوامر شراء";
    case "recent-orders":
      return "نشاط خلال 90 يومًا";
    case "quiet":
      return "بلا نشاط خلال 90 يومًا";
    default:
      return "كل أنشطة الشراء";
  }
}

function getRecentOrderCutoff() {
  return new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
}

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("supplier.read");
  const canManage = hasPermission(principal.role, "supplier.manage");
  const canCreatePurchaseOrder = hasPermission(
    principal.role,
    "purchase_order.create",
  );
  const canReadPurchaseOrders = hasPermission(
    principal.role,
    "purchase_order.read",
  );
  await connection();
  const params = await searchParams;
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const activeValue = firstValue(params.active);
  const active =
    activeValue === "active" || activeValue === "inactive"
      ? activeValue
      : "all";
  const activityValue = firstValue(params.activity);
  const activity: PurchaseActivity =
    activityValue === "with-orders" ||
    activityValue === "without-orders" ||
    activityValue === "recent-orders" ||
    activityValue === "quiet"
      ? activityValue
      : "all";
  const sortValue = firstValue(params.sort);
  const sort: SupplierSort =
    sortValue === "name-desc" ||
    sortValue === "orders" ||
    sortValue === "recent"
      ? sortValue
      : "name";
  const view: SupplierView =
    firstValue(params.view) === "kanban" ? "kanban" : "list";
  const groupValue = firstValue(params.group);
  const group: SupplierGroup =
    groupValue === "status" || groupValue === "purchasing"
      ? groupValue
      : "none";
  const rawPage = firstValue(params.page) ?? "";
  const parsedPage = /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const recentCutoff = getRecentOrderCutoff();

  const where = {
    ...(active === "all" ? {} : { isActive: active === "active" }),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" as const } },
            { contactPerson: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(activity === "with-orders"
      ? { purchaseOrders: { some: {} } }
      : activity === "without-orders"
        ? { purchaseOrders: { none: {} } }
        : activity === "recent-orders"
          ? { purchaseOrders: { some: { createdAt: { gte: recentCutoff } } } }
          : activity === "quiet"
            ? {
                purchaseOrders: {
                  some: {},
                  none: { createdAt: { gte: recentCutoff } },
                },
              }
            : {}),
  };
  const orderBy =
    sort === "orders"
      ? [
          { purchaseOrders: { _count: "desc" as const } },
          { name: "asc" as const },
        ]
      : sort === "recent"
        ? [{ updatedAt: "desc" as const }, { name: "asc" as const }]
        : [
            {
              name: sort === "name-desc" ? ("desc" as const) : ("asc" as const),
            },
          ];

  const [total, activeCount, purchaseOrderCount, suppliersWithOrders, count] =
    await Promise.all([
      prisma.supplier.count(),
      prisma.supplier.count({ where: { isActive: true } }),
      prisma.purchaseOrder.count(),
      prisma.supplier.count({ where: { purchaseOrders: { some: {} } } }),
      prisma.supplier.count({ where }),
    ]);
  const totalPages = Math.ceil(count / PAGE_SIZE);
  const currentPage = totalPages === 0 ? 1 : Math.min(page, totalPages);
  const suppliers = await prisma.supplier.findMany({
    where,
    select: {
      id: true,
      name: true,
      contactPerson: true,
      phone: true,
      email: true,
      isActive: true,
      _count: { select: { purchaseOrders: true } },
      purchaseOrders: {
        select: { createdAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
    orderBy,
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const start = count ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const end = Math.min(currentPage * PAGE_SIZE, count);
  const groupedSuppliers =
    group === "status"
      ? [
          {
            label: "الموردون النشطون",
            suppliers: suppliers.filter((supplier) => supplier.isActive),
          },
          {
            label: "الموردون غير النشطين",
            suppliers: suppliers.filter((supplier) => !supplier.isActive),
          },
        ].filter((section) => section.suppliers.length > 0)
      : group === "purchasing"
        ? [
            {
              label: "لديهم سجل شراء",
              suppliers: suppliers.filter(
                (supplier) => supplier._count.purchaseOrders > 0,
              ),
            },
            {
              label: "بلا سجل شراء",
              suppliers: suppliers.filter(
                (supplier) => supplier._count.purchaseOrders === 0,
              ),
            },
          ].filter((section) => section.suppliers.length > 0)
        : [{ label: "", suppliers }];
  const hasFilters =
    Boolean(query) || active !== "all" || activity !== "all";
  const commonHref = {
    query,
    active,
    activity,
    sort,
    view,
    group,
  };

  return (
    <main className="mx-auto w-full max-w-[1680px] space-y-5 p-4 sm:p-6 lg:p-8">
      <header className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/60 p-5 shadow-2xl shadow-black/10 sm:p-7 lg:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -end-24 -top-32 -z-10 size-80 rounded-full bg-sky-400/[0.08] blur-3xl"
        />
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-300/15 bg-sky-300/[0.07] px-3 py-1.5 text-xs font-medium text-sky-200">
              <Building2 aria-hidden="true" className="size-3.5" />
              المشتريات · علاقات الموردين
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              مركز إدارة الموردين
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400 sm:text-base">
              نظرة تشغيلية موحّدة على شركائك، بيانات التواصل، وسجل التوريد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canReadPurchaseOrders && (
              <Button variant="outline" className="h-10 border-sky-300/20 bg-slate-950/40 text-sky-100 hover:bg-sky-300/[0.08]" render={<Link href="/suppliers/performance" />}>
                <ChartNoAxesCombined aria-hidden="true" />
                تقييم الأداء
              </Button>
            )}
            <ImportExportPanel
              dataset="suppliers"
              filters={{
                ...(query ? { q: query } : {}),
                ...(active !== "all" ? { active } : {}),
              }}
              importDataset={canManage ? "suppliers" : undefined}
            />
            {canManage && (
              <Button
                className="h-10 bg-sky-400 px-4 font-semibold text-slate-950 shadow-lg shadow-sky-950/25 hover:bg-sky-300"
                render={<Link href="/suppliers/new" />}
              >
                <Plus aria-hidden="true" />
                إضافة مورد
              </Button>
            )}
          </div>
        </div>

        <div
          aria-label="ملخص الموردين"
          className="mt-7 grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-x-reverse sm:divide-white/[0.08]"
        >
          {[
            {
              label: "إجمالي الموردين",
              value: total,
              icon: UsersRound,
              tone: "text-sky-300",
            },
            {
              label: "نشطون",
              value: activeCount,
              icon: Check,
              tone: "text-emerald-300",
            },
            {
              label: "لديهم سجل شراء",
              value: suppliersWithOrders,
              icon: PackageSearch,
              tone: "text-violet-300",
            },
            {
              label: "أوامر شراء مسجلة",
              value: purchaseOrderCount,
              icon: ClipboardList,
              tone: "text-amber-300",
            },
          ].map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="flex items-center gap-3 sm:px-5 first:sm:ps-0 last:sm:pe-0">
              <div className={`grid size-9 shrink-0 place-items-center rounded-xl bg-white/[0.045] ${tone}`}>
                <Icon aria-hidden="true" className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] leading-4 text-slate-400">{label}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-100">
                  {numberFormatter.format(value)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </header>

      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-slate-900/80 shadow-xl shadow-black/10">
        <form
          method="get"
          action="/suppliers"
          className="space-y-4 border-b border-white/[0.07] p-4 sm:p-5"
        >
          <input type="hidden" name="view" value={view} />
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
            <label className="grid min-w-56 flex-1 gap-1.5 text-xs font-medium text-slate-400">
              ابحث في دليل الموردين
              <span className="relative">
                <Search
                  aria-hidden="true"
                  className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                />
                <input
                  name="q"
                  type="search"
                  maxLength={100}
                  defaultValue={query}
                  placeholder="اسم المورد، جهة الاتصال، الهاتف أو البريد الإلكتروني"
                  className="h-11 w-full rounded-xl border border-white/[0.1] bg-slate-950/80 ps-10 pe-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-600 hover:border-white/[0.16] focus-visible:border-sky-400/60 focus-visible:ring-2 focus-visible:ring-sky-400/15"
                />
              </span>
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-400">
              حالة المورد
              <span className="relative">
                <select
                  name="active"
                  defaultValue={active}
                  className="h-11 min-w-36 appearance-none rounded-xl border border-white/[0.1] bg-slate-950/80 px-3 pe-9 text-sm text-slate-200 outline-none transition hover:border-white/[0.16] focus-visible:border-sky-400/60 focus-visible:ring-2 focus-visible:ring-sky-400/15"
                >
                  <option value="all">كل الحالات</option>
                  <option value="active">نشط</option>
                  <option value="inactive">غير نشط</option>
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              </span>
            </label>
            <label className="grid gap-1.5 text-xs font-medium text-slate-400">
              نشاط الشراء
              <span className="relative">
                <select
                  name="activity"
                  defaultValue={activity}
                  className="h-11 min-w-48 appearance-none rounded-xl border border-white/[0.1] bg-slate-950/80 px-3 pe-9 text-sm text-slate-200 outline-none transition hover:border-white/[0.16] focus-visible:border-sky-400/60 focus-visible:ring-2 focus-visible:ring-sky-400/15"
                >
                  <option value="all">كل أنشطة الشراء</option>
                  <option value="with-orders">لديهم أوامر شراء</option>
                  <option value="without-orders">بلا أوامر شراء</option>
                  <option value="recent-orders">نشاط خلال 90 يومًا</option>
                  <option value="quiet">بلا نشاط خلال 90 يومًا</option>
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
              </span>
            </label>
            <Button
              type="submit"
              className="h-11 px-4"
              aria-label="تطبيق البحث والفلاتر"
            >
              <SlidersHorizontal aria-hidden="true" />
              تطبيق
            </Button>
          </div>

          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] bg-slate-950/50 px-2.5 text-xs text-slate-400">
                <ArrowDownWideNarrow aria-hidden="true" className="size-3.5 text-slate-500" />
                ترتيب حسب
                <select
                  name="sort"
                  defaultValue={sort}
                  className="max-w-52 bg-transparent text-xs text-slate-200 outline-none focus-visible:text-white"
                  aria-label="ترتيب الموردين"
                >
                  <option value="name">الاسم: أ إلى ي</option>
                  <option value="name-desc">الاسم: ي إلى أ</option>
                  <option value="orders">عدد أوامر الشراء</option>
                  <option value="recent">آخر تحديث للبيانات</option>
                </select>
              </label>
              <label className="flex h-9 items-center gap-2 rounded-lg border border-white/[0.08] bg-slate-950/50 px-2.5 text-xs text-slate-400">
                <UsersRound aria-hidden="true" className="size-3.5 text-slate-500" />
                تجميع
                <select
                  name="group"
                  defaultValue={group}
                  className="bg-transparent text-xs text-slate-200 outline-none focus-visible:text-white"
                  aria-label="تجميع الموردين"
                >
                  <option value="none">بدون تجميع</option>
                  <option value="status">حسب الحالة</option>
                  <option value="purchasing">حسب سجل الشراء</option>
                </select>
              </label>
              <Button type="submit" variant="ghost" size="sm" className="h-9 text-slate-300">
                تحديث العرض
              </Button>
              {hasFilters && (
                <Link
                  href={supplierHref({
                    query: "",
                    active: "all",
                    activity: "all",
                    sort,
                    view,
                    group,
                    page: 1,
                  })}
                  className="px-1 text-xs text-sky-300 transition hover:text-sky-200"
                >
                  مسح البحث والفلاتر
                </Link>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <p className="text-xs text-slate-500" aria-live="polite">
                {numberFormatter.format(count)} مورد
                {activity !== "all" ? ` · ${getActivityLabel(activity)}` : ""}
              </p>
              <nav
                aria-label="طريقة عرض الموردين"
                className="inline-flex rounded-xl border border-white/[0.09] bg-slate-950/80 p-1"
              >
                <Link
                  href={supplierHref({ ...commonHref, view: "list", page: 1 })}
                  aria-current={view === "list" ? "page" : undefined}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 ${
                    view === "list"
                      ? "bg-slate-800 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <List aria-hidden="true" className="size-3.5" />
                  قائمة
                </Link>
                <Link
                  href={supplierHref({ ...commonHref, view: "kanban", page: 1 })}
                  aria-current={view === "kanban" ? "page" : undefined}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 ${
                    view === "kanban"
                      ? "bg-slate-800 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <LayoutGrid aria-hidden="true" className="size-3.5" />
                  بطاقات
                </Link>
              </nav>
            </div>
          </div>
        </form>

        {suppliers.length === 0 ? (
          <div className="flex min-h-72 flex-col items-center justify-center px-5 py-12 text-center">
            <div className="mb-4 grid size-14 place-items-center rounded-2xl border border-white/[0.08] bg-slate-950/70 text-slate-500">
              {hasFilters ? (
                <Search aria-hidden="true" className="size-6" />
              ) : (
                <Truck aria-hidden="true" className="size-6" />
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-100">
              {hasFilters
                ? "لا توجد نتائج مطابقة"
                : "ابدأ ببناء شبكة الموردين"}
            </h2>
            <p className="mt-1 max-w-sm text-sm leading-6 text-slate-400">
              {hasFilters
                ? "جرّب تغيير عبارة البحث أو معايير الحالة ونشاط الشراء."
                : "أضف أول مورد لتسهيل متابعة بيانات التواصل وأوامر الشراء."}
            </p>
            {hasFilters ? (
              <Link
                href={supplierHref({
                  query: "",
                  active: "all",
                  activity: "all",
                  sort: "name",
                  view,
                  group,
                  page: 1,
                })}
                className="mt-4 text-sm font-medium text-sky-300 hover:text-sky-200"
              >
                إزالة الفلاتر
              </Link>
            ) : canManage ? (
              <Button className="mt-4" render={<Link href="/suppliers/new" />}>
                <Plus aria-hidden="true" />
                إضافة أول مورد
              </Button>
            ) : null}
          </div>
        ) : view === "list" ? (
          <div className="overflow-x-auto">
            <Table className="min-w-[1020px]">
              <TableHeader>
                <TableRow className="border-white/[0.06] bg-slate-950/35 hover:bg-slate-950/35">
                  <TableHead className="h-12 px-5 text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    المورد
                  </TableHead>
                  <TableHead className="text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    جهة الاتصال
                  </TableHead>
                  <TableHead className="text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    بيانات التواصل
                  </TableHead>
                  <TableHead className="text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    أوامر الشراء
                  </TableHead>
                  <TableHead className="text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    آخر أمر شراء
                  </TableHead>
                  <TableHead className="text-start text-[11px] font-semibold tracking-wide text-slate-400">
                    الحالة
                  </TableHead>
                  <TableHead className="pe-5 text-end text-[11px] font-semibold tracking-wide text-slate-400">
                    إجراءات
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groupedSuppliers.map((section) => (
                  <Fragment key={section.label || "all-suppliers"}>
                    {section.label && (
                      <TableRow key={`${section.label}-heading`} className="border-white/[0.06] bg-white/[0.025] hover:bg-white/[0.025]">
                        <TableCell
                          colSpan={7}
                          className="h-10 px-5 text-xs font-semibold text-slate-300"
                        >
                          <span className="flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-sky-300" />
                            {section.label}
                            <span className="font-normal text-slate-500">
                              {numberFormatter.format(section.suppliers.length)}
                            </span>
                          </span>
                        </TableCell>
                      </TableRow>
                    )}
                    {section.suppliers.map((supplier) => {
                      const latestOrder = supplier.purchaseOrders[0]?.createdAt;
                      return (
                        <TableRow
                          key={supplier.id}
                          className="border-white/[0.045] text-slate-300 transition-colors hover:bg-white/[0.025]"
                        >
                          <TableCell className="px-5 py-4">
                            <div className="flex min-w-56 items-center gap-3">
                              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-sky-300/10 bg-gradient-to-br from-sky-300/10 to-indigo-400/[0.06] text-sm font-semibold text-sky-200">
                                {supplier.name.trim().charAt(0) || <Building2 aria-hidden="true" className="size-4" />}
                              </span>
                              <div className="min-w-0">
                                <Link
                                  href={`/suppliers/${supplier.id}`}
                                  className="block max-w-64 truncate font-semibold text-slate-100 transition hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                                  title={supplier.name}
                                >
                                  {supplier.name}
                                </Link>
                                <span className="mt-1 block text-[11px] text-slate-500">
                                  ملف المورد
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-2 text-sm text-slate-300">
                              <UserRound aria-hidden="true" className="size-3.5 text-slate-500" />
                              {supplier.contactPerson || "غير محدد"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="grid gap-1 text-xs">
                              {supplier.phone ? (
                                <a
                                  href={`tel:${supplier.phone}`}
                                  dir="auto"
                                  className="w-fit text-slate-300 transition hover:text-sky-300"
                                >
                                  {supplier.phone}
                                </a>
                              ) : (
                                <span className="text-slate-600">لا يوجد هاتف</span>
                              )}
                              {supplier.email ? (
                                <a
                                  href={`mailto:${supplier.email}`}
                                  dir="ltr"
                                  className="w-fit text-start text-slate-500 transition hover:text-sky-300"
                                >
                                  {supplier.email}
                                </a>
                              ) : (
                                <span className="text-slate-600">لا يوجد بريد</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-200">
                              <ClipboardList aria-hidden="true" className="size-4 text-sky-300/80" />
                              {canReadPurchaseOrders ? (
                                <Link
                                  href={`/suppliers/${supplier.id}?view=orders`}
                                  className="rounded-sm transition hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                                  aria-label={`عرض ${supplier._count.purchaseOrders} من أوامر شراء ${supplier.name}`}
                                >
                                  {numberFormatter.format(supplier._count.purchaseOrders)}
                                </Link>
                              ) : (
                                numberFormatter.format(supplier._count.purchaseOrders)
                              )}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                              <Clock3 aria-hidden="true" className="size-3.5 text-slate-600" />
                              {latestOrder ? dateFormatter.format(latestOrder) : "لا يوجد سجل"}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                supplier.isActive
                                  ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300"
                                  : "border-slate-500/25 bg-slate-500/[0.07] text-slate-400"
                              }
                            >
                              <span className={`size-1.5 rounded-full ${supplier.isActive ? "bg-emerald-300" : "bg-slate-500"}`} />
                              {supplier.isActive ? "نشط" : "غير نشط"}
                            </Badge>
                          </TableCell>
                          <TableCell className="pe-5">
                            <div className="flex items-center justify-end gap-1">
                              {canCreatePurchaseOrder && supplier.isActive && (
                                <Link
                                  href={`/purchase-orders/new?supplierId=${supplier.id}`}
                                  aria-label={`إنشاء أمر شراء لـ ${supplier.name}`}
                                  title="إنشاء أمر شراء"
                                  className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-sky-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                                >
                                  <Plus aria-hidden="true" className="size-4" />
                                </Link>
                              )}
                              {canManage && (
                                <>
                                  <Link
                                    href={`/suppliers/${supplier.id}/edit`}
                                    aria-label={`تعديل ${supplier.name}`}
                                    title="تعديل بيانات المورد"
                                    className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                                  >
                                    <ArrowUpRight aria-hidden="true" className="size-4" />
                                  </Link>
                                  <SupplierStatusControl
                                    supplierId={supplier.id}
                                    supplierName={supplier.name}
                                    isActive={supplier.isActive}
                                    purchaseOrderCount={supplier._count.purchaseOrders}
                                  />
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="space-y-7 p-4 sm:p-5">
            {groupedSuppliers.map((section) => (
              <section key={section.label || "all-suppliers"} className="space-y-3">
                {section.label && (
                  <div className="flex items-center gap-2 px-1">
                    <span className="size-1.5 rounded-full bg-sky-300" />
                    <h2 className="text-sm font-semibold text-slate-200">{section.label}</h2>
                    <span className="text-xs text-slate-500">
                      {numberFormatter.format(section.suppliers.length)}
                    </span>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {section.suppliers.map((supplier) => {
                    const latestOrder = supplier.purchaseOrders[0]?.createdAt;
                    return (
                      <article
                        key={supplier.id}
                        className="group relative flex min-h-64 flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-slate-900 to-slate-950 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-sky-300/25 hover:shadow-xl hover:shadow-sky-950/20 focus-within:border-sky-300/30"
                      >
                        <div aria-hidden="true" className="pointer-events-none absolute -end-10 -top-12 size-32 rounded-full bg-sky-400/[0.035] blur-2xl transition group-hover:bg-sky-400/[0.08]" />
                        <div className="relative flex items-start justify-between gap-3">
                          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-sky-300/[0.12] bg-gradient-to-br from-sky-300/[0.12] to-indigo-400/[0.04] text-lg font-semibold text-sky-200">
                            {supplier.name.trim().charAt(0) || <Building2 aria-hidden="true" className="size-5" />}
                          </span>
                          <Badge
                            variant="outline"
                            className={
                              supplier.isActive
                                ? "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-300"
                                : "border-slate-500/25 bg-slate-500/[0.07] text-slate-400"
                            }
                          >
                            <span className={`size-1.5 rounded-full ${supplier.isActive ? "bg-emerald-300" : "bg-slate-500"}`} />
                            {supplier.isActive ? "نشط" : "غير نشط"}
                          </Badge>
                        </div>

                        <div className="relative mt-4 min-w-0">
                          <h2 className="truncate text-base font-semibold text-white" title={supplier.name}>
                            <Link
                              href={`/suppliers/${supplier.id}`}
                              className="rounded-sm outline-none transition hover:text-sky-300 focus-visible:ring-2 focus-visible:ring-sky-400/50"
                            >
                              {supplier.name}
                            </Link>
                          </h2>
                          <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-400">
                            <UserRound aria-hidden="true" className="size-3.5 shrink-0 text-slate-500" />
                            {supplier.contactPerson || "جهة الاتصال غير محددة"}
                          </p>
                        </div>

                        <div className="relative mt-4 grid gap-2 border-y border-white/[0.06] py-3 text-xs">
                          {supplier.phone ? (
                            <a
                              href={`tel:${supplier.phone}`}
                              dir="auto"
                              className="inline-flex min-w-0 items-center gap-2 truncate text-slate-300 transition hover:text-sky-300"
                            >
                              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/[0.04] text-slate-500">
                                <Truck aria-hidden="true" className="size-3" />
                              </span>
                              {supplier.phone}
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-slate-600">
                              <span className="grid size-6 place-items-center rounded-md bg-white/[0.04]">
                                <Truck aria-hidden="true" className="size-3" />
                              </span>
                              لا يوجد هاتف مسجل
                            </span>
                          )}
                          {supplier.email ? (
                            <a
                              href={`mailto:${supplier.email}`}
                              dir="ltr"
                              className="inline-flex min-w-0 items-center gap-2 truncate text-start text-slate-300 transition hover:text-sky-300"
                            >
                              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/[0.04] text-slate-500">
                                <Mail aria-hidden="true" className="size-3" />
                              </span>
                              <span className="truncate">{supplier.email}</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-2 text-slate-600">
                              <span className="grid size-6 place-items-center rounded-md bg-white/[0.04]">
                                <Mail aria-hidden="true" className="size-3" />
                              </span>
                              لا يوجد بريد مسجل
                            </span>
                          )}
                        </div>

                        <div className="relative mt-3 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs">
                            <ClipboardList aria-hidden="true" className="size-3.5 text-violet-300" />
                            <span className="font-semibold text-slate-100">
                              {canReadPurchaseOrders ? (
                                <Link
                                  href={`/suppliers/${supplier.id}?view=orders`}
                                  className="rounded-sm transition hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                                >
                                  {numberFormatter.format(supplier._count.purchaseOrders)}
                                </Link>
                              ) : (
                                numberFormatter.format(supplier._count.purchaseOrders)
                              )}
                            </span>
                            <span className="text-slate-500">أمر شراء</span>
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {latestOrder ? dateFormatter.format(latestOrder) : "بلا سجل شراء"}
                          </span>
                        </div>

                        <div className="relative mt-auto flex items-center gap-2 pt-3">
                          <Link
                            href={`/suppliers/${supplier.id}`}
                            className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-white/[0.06] px-3 text-xs font-semibold text-slate-100 transition hover:bg-sky-300/[0.12] hover:text-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                          >
                            فتح مساحة المورد
                            <ArrowUpRight aria-hidden="true" className="size-3.5" />
                          </Link>
                          {canCreatePurchaseOrder && supplier.isActive && (
                            <Link
                              href={`/purchase-orders/new?supplierId=${supplier.id}`}
                              aria-label={`إنشاء أمر شراء لـ ${supplier.name}`}
                              title="إنشاء أمر شراء"
                              className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-sky-300/20 hover:bg-sky-300/[0.08] hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                            >
                              <Plus aria-hidden="true" className="size-4" />
                            </Link>
                          )}
                          {canManage && (
                            <Link
                              href={`/suppliers/${supplier.id}/edit`}
                              aria-label={`تعديل ${supplier.name}`}
                              title="تعديل المورد"
                              className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] text-slate-400 transition hover:border-white/15 hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                            >
                              <ArrowUpRight aria-hidden="true" className="size-4" />
                            </Link>
                          )}
                        </div>
                        {canManage && (
                          <div className="relative pt-2">
                            <SupplierStatusControl
                              supplierId={supplier.id}
                              supplierName={supplier.name}
                              isActive={supplier.isActive}
                              purchaseOrderCount={supplier._count.purchaseOrders}
                            />
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        <nav
          aria-label="صفحات الموردين"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-4 py-4 text-xs text-slate-400 sm:px-5"
        >
          <p aria-live="polite">
            عرض {numberFormatter.format(start)}–{numberFormatter.format(end)} من{" "}
            {numberFormatter.format(count)} مورد
          </p>
          <div className="flex items-center gap-2">
            <span className="me-1">
              الصفحة {numberFormatter.format(currentPage)} من{" "}
              {numberFormatter.format(Math.max(totalPages, 1))}
            </span>
            {currentPage > 1 ? (
              <Link
                href={supplierHref({ ...commonHref, page: currentPage - 1 })}
                aria-label="الصفحة السابقة"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 transition hover:border-white/[0.18] hover:bg-white/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              >
                <ArrowRight aria-hidden="true" className="size-3.5" />
                السابقة
              </Link>
            ) : (
              <span aria-disabled="true" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.05] px-3 text-slate-600">
                <ArrowRight aria-hidden="true" className="size-3.5" />
                السابقة
              </span>
            )}
            {currentPage < totalPages ? (
              <Link
                href={supplierHref({ ...commonHref, page: currentPage + 1 })}
                aria-label="الصفحة التالية"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 transition hover:border-white/[0.18] hover:bg-white/[0.04] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              >
                التالية
                <ArrowLeft aria-hidden="true" className="size-3.5" />
              </Link>
            ) : (
              <span aria-disabled="true" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.05] px-3 text-slate-600">
                التالية
                <ArrowLeft aria-hidden="true" className="size-3.5" />
              </span>
            )}
          </div>
        </nav>
      </section>
    </main>
  );
}
