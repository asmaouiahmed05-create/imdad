import {
  AlertTriangle,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Filter,
  Package,
  PackageCheck,
  PackageX,
  Search,
  Warehouse,
} from "lucide-react";
import { connection } from "next/server";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AddProductDialog } from "@/components/dashboard/AddProductDialog";
import { ProductActions } from "@/components/dashboard/ProductActions";
import { StatCard } from "@/components/dashboard/StatCard";
import { StockStatusChart } from "@/components/dashboard/StockStatusChart";
import { TopProductsChart } from "@/components/dashboard/TopProductsChart";
import type {
  StockStatusDatum,
  WarehouseProduct,
} from "@/components/dashboard/types";
import { prisma } from "@/lib/db";
import {
  inventoryStatus,
  inventoryStatusWhere,
  type InventoryStatus,
} from "@/lib/inventory-status";
import { RecordMovementButton } from "@/components/dashboard/RecordMovementButton";
import { RecentMovementsCard } from "@/components/dashboard/RecentMovementsCard";
import { requirePagePermission } from "@/lib/authz";
import { hasPermission } from "@/lib/authorization";
import {
  isProductClassification,
  PRODUCT_CLASSIFICATION_LABELS,
  PRODUCT_CLASSIFICATIONS,
  type ProductClassificationValue,
} from "@/lib/production-bom";
import { ImportExportPanel } from "@/components/data-transfer/ImportExportPanel";

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 2,
});

const PAGE_SIZE = 10;

type SearchParams = Promise<{
  q?: string | string[];
  status?: string | string[];
  classification?: string | string[];
  page?: string | string[];
}>;

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function pageHref(
  query: string,
  status: InventoryStatus,
  classification: ProductClassificationValue | undefined,
  page: number,
) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  if (classification) params.set("classification", classification);
  params.set("page", String(page));
  return `/inventory?${params.toString()}`;
}

export default async function Home({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("inventory.read");
  await connection();

  const params = await searchParams;
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const requestedStatus = firstValue(params.status);
  const status: InventoryStatus =
    requestedStatus === "normal" ||
    requestedStatus === "low" ||
    requestedStatus === "out"
      ? requestedStatus
      : "all";
  const requestedClassification = firstValue(params.classification);
  const classification = isProductClassification(requestedClassification)
    ? requestedClassification
    : undefined;
  const rawPage = firstValue(params.page);
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;
  const requestedPage =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const searchFilter: Prisma.ProductWhereInput = query
    ? {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { sku: { contains: query, mode: "insensitive" } },
        ],
      }
    : {};
  const where: Prisma.ProductWhereInput = {
    AND: [
      searchFilter,
      inventoryStatusWhere(status),
      ...(classification ? [{ classification }] : []),
    ],
  };

  const [
    totalProducts,
    inventory,
    lowStockCount,
    outOfStockCount,
    availableCount,
    matchingCount,
    categoryGroups,
    topProducts,
  ] = await Promise.all([
    prisma.product.count(),
    prisma.product.aggregate({
      _sum: { quantity: true },
    }),
    prisma.product.count({ where: inventoryStatusWhere("low") }),
    prisma.product.count({ where: inventoryStatusWhere("out") }),
    prisma.product.count({ where: inventoryStatusWhere("normal") }),
    prisma.product.count({ where }),
    prisma.product.groupBy({
      by: ["classification"],
      _count: { _all: true },
      _sum: { quantity: true },
    }),
    prisma.product.findMany({
      select: { name: true, sku: true, quantity: true },
      orderBy: { quantity: "desc" },
      take: 8,
    }),
  ]);

  const totalPages = Math.ceil(matchingCount / PAGE_SIZE);
  const currentPage =
    totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);
  const products = await prisma.product.findMany({
    where,
    select: {
      id: true,
      name: true,
      sku: true,
      unit: true,
      quantity: true,
      minQuantity: true,
      classification: true,
    },
    orderBy: { createdAt: "desc" },
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const showingFrom = matchingCount ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const showingTo = Math.min(currentPage * PAGE_SIZE, matchingCount);
  const categoryCounts = new Map(
    categoryGroups.map((group) => [
      group.classification,
      {
        count: group._count._all,
        quantity: group._sum.quantity ?? 0,
      },
    ]),
  );
  const stockStatus: StockStatusDatum[] = [
    { name: "متوفر", value: availableCount, color: "#34d399" },
    { name: "مخزون منخفض", value: lowStockCount, color: "#a78bfa" },
    { name: "نفد المخزون", value: outOfStockCount, color: "#fb7185" },
  ];
  const categories = [
    { value: "MATERIAL", icon: Boxes, tone: "sky" },
    { value: "FINISHED_GOOD", icon: PackageCheck, tone: "emerald" },
    { value: "BOTH", icon: Package, tone: "violet" },
    { value: "UNCLASSIFIED", icon: Filter, tone: "slate" },
  ] as const;

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-7 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <div className="mb-3 flex items-center gap-2 text-xs font-medium text-slate-500">
            <Warehouse aria-hidden="true" className="size-4 text-sky-700" />
            <span>العمليات</span>
            <span aria-hidden="true">/</span>
            <span className="text-slate-700">المخزون</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            مركز إدارة المخزون
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            نظرة موحدة على كميات المنتجات، تنبيهات إعادة الطلب، وحركات المخزون.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="me-1 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            <span className="size-2 rounded-full bg-emerald-500" />
            بيانات مباشرة
          </span>
          <Link
            href="#recent-movements"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <ClipboardList aria-hidden="true" className="size-4" />
            سجل الحركات
          </Link>
          {hasPermission(principal.role, "stock.move") && (
            <RecordMovementButton />
          )}
          {hasPermission(principal.role, "product.create") && (
            <AddProductDialog />
          )}
          <ImportExportPanel
            dataset="products"
            filters={{
              ...(query ? { q: query } : {}),
              ...(status !== "all" ? { status } : {}),
            }}
            importDataset={
              hasPermission(principal.role, "product.create") ? "products" : undefined
            }
          />
        </div>
      </header>

      <section
        aria-label="إحصائيات المخزون"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
      >
        <StatCard
          label="عدد الأصناف"
          value={numberFormatter.format(totalProducts)}
          icon={Boxes}
          accent="amber"
        />
        <StatCard
          label="إجمالي الكمية"
          value={numberFormatter.format(inventory._sum.quantity ?? 0)}
          icon={Package}
          accent="blue"
        />
        <StatCard
          label="أصناف منخفضة المخزون"
          value={numberFormatter.format(lowStockCount)}
          icon={AlertTriangle}
          accent="violet"
        />
        <StatCard
          label="أصناف نفذت"
          value={numberFormatter.format(outOfStockCount)}
          icon={PackageX}
          accent="rose"
        />
        <StatCard
          label="أصناف متوفرة"
          value={numberFormatter.format(availableCount)}
          icon={CircleCheck}
          accent="emerald"
        />
      </section>

      <section
        aria-label="تحليلات المخزون"
        className="grid min-w-0 gap-4 xl:grid-cols-[0.9fr_1.1fr]"
      >
        <StockStatusChart data={stockStatus} total={totalProducts} />
        <TopProductsChart data={topProducts} />
      </section>

      <section aria-labelledby="categories-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2
              id="categories-heading"
              className="text-base font-semibold text-slate-900"
            >
              تصنيفات المنتجات
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              اختر تصنيفًا لعرض المنتجات التابعة له.
            </p>
          </div>
          <span className="text-xs text-slate-500">
            {numberFormatter.format(totalProducts)} منتج
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Link
            href={pageHref(query, status, undefined, 1)}
            aria-current={!classification ? "page" : undefined}
            className={`group rounded-xl border p-4 shadow-[var(--shadow-card)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
              !classification
                ? "border-sky-300 bg-sky-50/70 ring-1 ring-sky-200"
                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700">
                <Boxes aria-hidden="true" className="size-4" />
              </span>
              <span className="text-xs text-slate-500">الكل</span>
            </div>
            <p className="mt-4 text-sm font-semibold text-slate-900">
              جميع المنتجات
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {numberFormatter.format(totalProducts)} منتج
            </p>
          </Link>
          {categories.map(({ value, icon: Icon, tone }) => {
            const stats = categoryCounts.get(value);
            const selected = classification === value;
            const toneClass = {
              sky: "bg-sky-50 text-sky-700",
              emerald: "bg-emerald-50 text-emerald-700",
              violet: "bg-violet-50 text-violet-700",
              slate: "bg-slate-100 text-slate-700",
            }[tone];
            return (
              <Link
                key={value}
                href={pageHref(query, status, value, 1)}
                aria-current={selected ? "page" : undefined}
                className={`rounded-xl border p-4 shadow-[var(--shadow-card)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
                  selected
                    ? "border-sky-300 bg-sky-50/70 ring-1 ring-sky-200"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`grid size-9 place-items-center rounded-lg ${toneClass}`}
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="text-xs tabular-nums text-slate-500">
                    {numberFormatter.format(stats?.count ?? 0)}
                  </span>
                </div>
                <p className="mt-4 truncate text-sm font-semibold text-slate-900">
                  {PRODUCT_CLASSIFICATION_LABELS[value]}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {numberFormatter.format(stats?.quantity ?? 0)} وحدة بالمخزون
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              مخزون المنتجات
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              الكميات المتاحة وحدود التنبيه لكل منتج.
            </p>
          </div>
          <Badge className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50">
            {numberFormatter.format(matchingCount)} صنف
          </Badge>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <form
            method="get"
            action="/inventory"
            className="flex w-full flex-wrap items-end gap-3"
          >
            <label className="grid min-w-[220px] flex-1 gap-1.5 text-xs font-medium text-slate-600">
              البحث عن منتج
              <span className="relative">
                <Search
                  aria-hidden="true"
                  className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
                <Input
                  type="search"
                  name="q"
                  defaultValue={query}
                  maxLength={100}
                  placeholder="الاسم أو رمز SKU"
                  className="h-10 border-slate-200 bg-white ps-9 text-sm placeholder:text-slate-400"
                />
              </span>
            </label>
            <label className="grid min-w-40 gap-1.5 text-xs font-medium text-slate-600">
              تصنيف المنتج
              <select
                name="classification"
                defaultValue={classification ?? "all"}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20"
              >
                <option value="all">جميع التصنيفات</option>
                {PRODUCT_CLASSIFICATIONS.map((value) => (
                  <option key={value} value={value}>
                    {PRODUCT_CLASSIFICATION_LABELS[value]}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid min-w-40 gap-1.5 text-xs font-medium text-slate-600">
              تصفية حسب الحالة
              <select
                aria-label="تصفية الأصناف حسب حالة المخزون"
                name="status"
                defaultValue={status}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20"
              >
                <option value="all">كل الحالات</option>
                <option value="normal">متوفر</option>
                <option value="low">مخزون منخفض</option>
                <option value="out">نفد المخزون</option>
              </select>
            </label>
            <Button
              type="submit"
              variant="outline"
              className="h-10 gap-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <Search aria-hidden="true" className="size-4" />
              تطبيق
            </Button>
          </form>
          {(query || status !== "all" || classification) && (
            <Link
              href="/inventory"
              className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-sky-700 transition hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
            >
              مسح عوامل التصفية
            </Link>
          )}
        </div>

        <Table className="min-w-[760px] text-start">
          <TableHeader>
            <TableRow className="border-slate-100 bg-slate-50/70 hover:bg-slate-50/70">
              <TableHead className="h-11 px-5 text-start text-xs font-semibold text-slate-500 sm:px-6">
                المنتج
              </TableHead>
              <TableHead className="text-start text-xs font-semibold text-slate-500">
                التصنيف
              </TableHead>
              <TableHead className="text-start text-xs font-semibold text-slate-500">
                المتاح
              </TableHead>
              <TableHead className="text-start text-xs font-semibold text-slate-500">
                حد التنبيه
              </TableHead>
              <TableHead className="text-start text-xs font-semibold text-slate-500">
                حالة المخزون
              </TableHead>
              <TableHead className="pe-5 text-end text-xs font-semibold text-slate-500 sm:pe-6">
                إجراءات
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.length === 0 ? (
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableCell colSpan={6} className="h-48 px-6 text-center">
                  <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                    <PackageX aria-hidden="true" className="size-8 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-800">
                      {query || status !== "all" || classification
                        ? "لا توجد أصناف تطابق البحث أو التصفية"
                        : "لا توجد أصناف في المخزون بعد"}
                    </p>
                    <p className="text-xs leading-5 text-slate-500">
                      {query || status !== "all" || classification
                        ? "جرّب تغيير عبارة البحث أو حالة المخزون."
                        : "أضف صنفًا جديدًا للبدء في متابعة مخزونك."}
                    </p>
                    {(query || status !== "all" || classification) && (
                      <Link
                        href="/inventory"
                        className="mt-1 text-xs font-medium text-sky-700 hover:text-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
                      >
                        مسح عوامل التصفية
                      </Link>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <ProductTableRow
                  key={product.id}
                  product={product}
                  canUpdate={hasPermission(principal.role, "product.update")}
                  canDelete={hasPermission(principal.role, "product.delete")}
                />
              ))
            )}
          </TableBody>
        </Table>
        <nav
          aria-label="التنقل بين صفحات الأصناف"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 text-xs text-slate-500 sm:px-6"
        >
          <p aria-live="polite">
            عرض {numberFormatter.format(showingFrom)}–
            {numberFormatter.format(showingTo)} من{" "}
            {numberFormatter.format(matchingCount)} صنف
          </p>
          <div className="flex items-center gap-2">
            <span className="px-2">
              الصفحة {numberFormatter.format(currentPage)} من{" "}
              {numberFormatter.format(Math.max(totalPages, 1))}
            </span>
            {currentPage > 1 ? (
              <Link
                href={pageHref(query, status, classification, currentPage - 1)}
                scroll={false}
                aria-label="الصفحة السابقة"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
                السابق
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-100 px-3 text-slate-400"
              >
                <ChevronRight aria-hidden="true" className="size-4" />
                السابق
              </span>
            )}
            {currentPage < totalPages ? (
              <Link
                href={pageHref(query, status, classification, currentPage + 1)}
                scroll={false}
                aria-label="الصفحة التالية"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
              >
                التالي
                <ChevronLeft aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-100 px-3 text-slate-400"
              >
                التالي
                <ChevronLeft aria-hidden="true" className="size-4" />
              </span>
            )}
          </div>
        </nav>
      </section>
      <div id="recent-movements" className="scroll-mt-6">
        <RecentMovementsCard />
      </div>
    </main>
  );
}

function ProductTableRow({
  product,
  canUpdate,
  canDelete,
}: {
  product: WarehouseProduct;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const productStatus = inventoryStatus(product.quantity, product.minQuantity);
  const status = {
    normal: {
      label: "متوفر",
      className: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    low: {
      label: "مخزون منخفض",
      className: "border-amber-200 bg-amber-50 text-amber-800",
    },
    out: {
      label: "نفد المخزون",
      className: "border-rose-200 bg-rose-50 text-rose-700",
    },
  }[productStatus];

  return (
    <TableRow className="border-slate-100 text-slate-700 transition-colors hover:bg-slate-50/80">
      <TableCell className="px-5 py-3.5 sm:px-6">
        <div className="min-w-[180px]">
          <p className="font-semibold text-slate-900">{product.name}</p>
          <p className="mt-1 font-mono text-[11px] text-slate-500" dir="ltr">
            {product.sku}
          </p>
        </div>
      </TableCell>
      <TableCell>
        <span className="inline-flex rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-600">
          {PRODUCT_CLASSIFICATION_LABELS[product.classification]}
        </span>
      </TableCell>
      <TableCell>
        <span className={`font-semibold tabular-nums ${
          productStatus === "out"
            ? "text-rose-700"
            : productStatus === "low"
              ? "text-amber-800"
              : "text-slate-900"
        }`}>
          {numberFormatter.format(product.quantity)}
        </span>
        <span className="ms-1 text-xs text-slate-500">{product.unit}</span>
      </TableCell>
      <TableCell className="tabular-nums text-slate-600">
        {numberFormatter.format(product.minQuantity)}
        <span className="ms-1 text-xs text-slate-500">{product.unit}</span>
      </TableCell>
      <TableCell>
        <Badge
          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-inherit ${status.className}`}
        >
          {status.label}
        </Badge>
      </TableCell>
      <TableCell className="pe-5 text-end sm:pe-6">
        <ProductActions
          product={{
            id: product.id,
            name: product.name,
            sku: product.sku,
            unit: product.unit,
            minQuantity: product.minQuantity,
            classification: product.classification,
          }}
          canUpdate={canUpdate}
          canDelete={canDelete}
        />
      </TableCell>
    </TableRow>
  );
}
