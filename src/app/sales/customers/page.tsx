import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowLeft,
  Building2,
  ClipboardList,
  Plus,
  Search,
  UserRound,
  UsersRound,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { ImportExportPanel } from "@/components/data-transfer/ImportExportPanel";
import { StatCard } from "@/components/dashboard/StatCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";

const PAGE_SIZE = 15;
const numberFormatter = new Intl.NumberFormat("ar-DZ");
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type CustomerFilter = "all" | "active" | "inactive";

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function customerHref(query: string, filter: CustomerFilter, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (filter !== "all") params.set("status", filter);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return search ? `/sales/customers?${search}` : "/sales/customers";
}

export default async function SalesCustomersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const principal = await requirePagePermission("sales.read");
  await connection();
  const params = await searchParams;
  const query = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const rawStatus = firstValue(params.status);
  const filter: CustomerFilter =
    rawStatus === "active" || rawStatus === "inactive" ? rawStatus : "all";
  const rawPage = firstValue(params.page) ?? "";
  const parsedPage = /^\d+$/u.test(rawPage) ? Number(rawPage) : 1;
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const where: Prisma.CustomerWhereInput = {
    ...(filter === "all" ? {} : { isActive: filter === "active" }),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { contactPerson: { contains: query, mode: "insensitive" } },
            { phone: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
            { city: { contains: query, mode: "insensitive" } },
            { address: { contains: query, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [total, count, activeCount, inactiveCount, orderCount] =
    await Promise.all([
      prisma.customer.count(),
      prisma.customer.count({ where }),
      prisma.customer.count({ where: { isActive: true } }),
      prisma.customer.count({ where: { isActive: false } }),
      prisma.customerOrder.count(),
    ]);
  const totalPages = Math.ceil(count / PAGE_SIZE);
  const currentPage = totalPages === 0 ? 1 : Math.min(page, totalPages);
  const customers = await prisma.customer.findMany({
    where,
    select: {
      id: true,
      name: true,
      contactPerson: true,
      phone: true,
      email: true,
      city: true,
      address: true,
      isActive: true,
      _count: { select: { orders: true } },
      orders: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          updatedAt: true,
        },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (currentPage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const canManage = hasPermission(principal.role, "sales.customer.manage");

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/sales"
            className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            مركز المبيعات
          </Link>
          <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-sky-700">
            المبيعات
          </p>
          <h1 className="text-2xl font-semibold text-slate-950">
            مركز إدارة العملاء
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            دليل موحد لبيانات الاتصال وسجل الطلبات وآخر نشاط لكل عميل.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ImportExportPanel
            dataset="customers"
            filters={query ? { q: query } : {}}
            importDataset={canManage ? "customers" : undefined}
          />
          {canManage && (
            <Button render={<Link href="/sales/customers/new" />}>
              <Plus aria-hidden="true" />
              إضافة عميل
            </Button>
          )}
        </div>
      </header>

      <section
        aria-label="ملخص العملاء"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          label="إجمالي العملاء"
          value={numberFormatter.format(total)}
          icon={UsersRound}
          accent="blue"
        />
        <StatCard
          label="عملاء نشطون"
          value={numberFormatter.format(activeCount)}
          icon={UserRound}
          accent="emerald"
        />
        <StatCard
          label="عملاء غير نشطين"
          value={numberFormatter.format(inactiveCount)}
          icon={Building2}
          accent="violet"
        />
        <StatCard
          label="طلبات العملاء"
          value={numberFormatter.format(orderCount)}
          icon={ClipboardList}
          accent="amber"
        />
      </section>

      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
        <span className="font-semibold">قيمة الطلبات:</span>
        <span>
          غير متاحة — سجلات المبيعات الحالية تحفظ الأصناف والكميات، ولا تحتوي
          أسعارًا أو إجماليات مالية. لا تُقدّر القيم من بيانات غير مسعّرة.
        </span>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <form
          method="get"
          action="/sales/customers"
          className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-end"
        >
          <label className="grid min-w-56 flex-1 gap-1.5 text-xs text-slate-600">
            ابحث بالاسم أو جهة الاتصال أو الهاتف أو المدينة أو البريد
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
            حالة العميل
            <select
              name="status"
              defaultValue={filter}
              className="h-10 min-w-40 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
            >
              <option value="all">جميع العملاء</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
            </select>
          </label>
          <Button type="submit" variant="outline" className="h-10">
            تطبيق
          </Button>
        </form>

        {customers.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-medium text-slate-800">
              {query || filter !== "all"
                ? "لا يوجد عملاء يطابقون البحث والتصفية."
                : "لا يوجد عملاء مسجلون بعد."}
            </p>
            {canManage && !query && filter === "all" && (
              <Button
                className="mt-4"
                render={<Link href="/sales/customers/new" />}
              >
                إضافة أول عميل
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-start text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">العميل</th>
                  <th className="px-5 py-3 font-medium">بيانات الاتصال</th>
                  <th className="px-5 py-3 font-medium">الطلبات</th>
                  <th className="px-5 py-3 font-medium">إجمالي قيمة الطلبات</th>
                  <th className="px-5 py-3 font-medium">آخر نشاط</th>
                  <th className="px-5 py-3 font-medium">الحالة</th>
                  <th className="px-5 py-3 font-medium">الملف</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((customer) => {
                  const latestOrder = customer.orders[0];
                  return (
                    <tr
                      key={customer.id}
                      className="align-top transition hover:bg-slate-50/70"
                    >
                      <td className="min-w-52 px-5 py-4">
                        <Link
                          href={`/sales/customers/${customer.id}`}
                          className="font-semibold text-sky-800 hover:text-sky-950 hover:underline"
                        >
                          {customer.name}
                        </Link>
                        <p className="mt-1 text-xs text-slate-500">
                          {customer.contactPerson || "لا توجد جهة اتصال مسجلة"}
                        </p>
                        {customer.city && (
                          <p className="mt-1 text-xs text-slate-500">
                            {customer.city}
                          </p>
                        )}
                      </td>
                      <td className="min-w-56 px-5 py-4">
                        <div className="space-y-1 text-xs text-slate-600">
                          {customer.phone ? (
                            <p dir="ltr" className="text-start">
                              {customer.phone}
                            </p>
                          ) : (
                            <p className="text-slate-400">لا يوجد هاتف</p>
                          )}
                          {customer.email && (
                            <p dir="ltr" className="break-all text-start">
                              {customer.email}
                            </p>
                          )}
                          {customer.address && (
                            <p className="line-clamp-2">{customer.address}</p>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <Link
                          href={`/sales/customers/${customer.id}`}
                          className="font-semibold tabular-nums text-slate-900 hover:text-sky-800"
                        >
                          {numberFormatter.format(customer._count.orders)}
                        </Link>
                        <span className="ms-1 text-xs text-slate-500">طلب</span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-500">
                        <span aria-label="قيمة الطلبات غير متاحة">غير متاحة</span>
                      </td>
                      <td className="min-w-48 px-5 py-4">
                        {latestOrder ? (
                          <>
                            <Link
                              href={`/sales/orders/${latestOrder.id}`}
                              className="font-mono text-xs font-medium text-sky-800 hover:underline"
                              dir="ltr"
                            >
                              {latestOrder.orderNumber}
                            </Link>
                            <p className="mt-1 text-xs text-slate-600">
                              {dateFormatter.format(latestOrder.updatedAt)}
                            </p>
                          </>
                        ) : (
                          <span className="text-xs text-slate-400">
                            لا يوجد نشاط طلب
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
                            customer.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {customer.isActive ? "نشط" : "غير نشط"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            render={
                              <Link href={`/sales/customers/${customer.id}`} />
                            }
                          >
                            الملف
                          </Button>
                          {canManage && (
                            <Button
                              size="sm"
                              variant="ghost"
                              render={
                                <Link
                                  href={`/sales/customers/${customer.id}/edit`}
                                />
                              }
                            >
                              تعديل
                            </Button>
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
              {query || filter !== "all" ? ` · ${total} عميل إجمالًا` : ""}
            </span>
            <div className="flex gap-2">
              {currentPage > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link
                      href={customerHref(query, filter, currentPage - 1)}
                    />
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
                    <Link
                      href={customerHref(query, filter, currentPage + 1)}
                    />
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
