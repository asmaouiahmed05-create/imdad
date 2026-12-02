"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Building2,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  LayoutDashboard,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserRoundCog,
  Warehouse,
  Menu,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { BrandIdentity } from "@/components/BrandIdentity";

const navGroups: {
  label: string;
  items: { label: string; icon: LucideIcon; href: string; featured?: boolean }[];
}[] = [
  {
    label: "نظرة الإدارة",
    items: [
      {
        label: "لوحة الإدارة التنفيذية",
        icon: LayoutDashboard,
        href: "/",
      },
      {
        label: "برج مراقبة سلسلة التوريد",
        icon: Activity,
        href: "/control-tower",
        featured: true,
      },
    ],
  },
  {
    label: "عمليات سلسلة التوريد",
    items: [
      { label: "الموردون", icon: Building2, href: "/suppliers" },
      { label: "المشتريات", icon: ShoppingCart, href: "/purchase-orders" },
      { label: "طلبات عروض الأسعار", icon: ClipboardList, href: "/supplier-rfqs" },
      { label: "المخزون والمستودعات", icon: Warehouse, href: "/inventory" },
      { label: "الإنتاج والعمليات", icon: Factory, href: "/production" },
      { label: "المبيعات وطلبات العملاء", icon: ShoppingBag, href: "/sales" },
      { label: "التوزيع والتوصيل", icon: Truck, href: "/distribution" },
    ],
  },
  {
    label: "الإدارة والتحليلات",
    items: [
      {
        label: "التقارير والتحليلات",
        icon: FileSpreadsheet,
        href: "/reports",
      },
      {
        label: "إدارة المستخدمين والصلاحيات",
        icon: UserRoundCog,
        href: "/users",
      },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside className="border-b border-slate-200 bg-white px-4 py-3 md:sticky md:top-0 md:flex md:h-screen md:w-[var(--layout-sidebar-width)] md:shrink-0 md:flex-col md:overflow-y-auto md:border-b-0 md:border-e md:px-5 md:py-6">
      <div className="flex items-center justify-between gap-3 px-1">
        <BrandIdentity />
        <button
          type="button"
          aria-label={mobileOpen ? "إغلاق القائمة" : "فتح القائمة"}
          aria-expanded={mobileOpen}
          aria-controls="primary-navigation"
          onClick={() => setMobileOpen((open) => !open)}
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
        >
          {mobileOpen ? (
            <X aria-hidden="true" className="size-5" />
          ) : (
            <Menu aria-hidden="true" className="size-5" />
          )}
        </button>
      </div>

      <nav
        id="primary-navigation"
        aria-label="القائمة الرئيسية"
        className={`${mobileOpen ? "flex" : "hidden"} mt-6 flex-col gap-5 md:flex`}
      >
        {navGroups.map(({ label: groupLabel, items }) => (
          <section key={groupLabel} className="min-w-0">
            <h2 className="mb-2 px-3 text-[10px] font-semibold tracking-[0.04em] text-slate-500">
              {groupLabel}
            </h2>
            <div className="flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible md:pb-0">
              {items.map(({ label, icon: Icon, href, featured = false }) => {
                const active =
                  href === "/"
                    ? pathname === "/"
                    : pathname === href || pathname.startsWith(`${href}/`);
                const linkStyle = active
                  ? featured
                    ? "border-teal-200 bg-teal-50 font-semibold text-teal-900"
                    : "border-blue-100 bg-blue-50 font-semibold text-[var(--progestic-navy)]"
                  : featured
                    ? "border-teal-100 bg-teal-50/60 font-semibold text-teal-800 hover:bg-teal-50"
                    : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900";

                return (
                  <Link
                    key={label}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-10 shrink-0 items-center gap-3 whitespace-nowrap rounded-xl border px-3 text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 md:w-full ${linkStyle}`}
                  >
                    <Icon aria-hidden="true" className="size-[17px] shrink-0" />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <div className="mt-7 hidden rounded-2xl border border-slate-200 bg-slate-50 p-4 md:block">
        <div className="mb-3 grid size-8 place-items-center rounded-lg bg-sky-100 text-sky-700">
          <Warehouse aria-hidden="true" className="size-4" />
        </div>
        <p className="text-sm font-medium text-slate-800">مساحة العمل</p>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          أدوات إدارة المخزون في مكان واحد.
        </p>
      </div>

      <div className="mt-auto hidden border-t border-slate-200 pt-4 md:flex md:items-center md:gap-3">
        <div className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-sm font-semibold text-white">
          م
        </div>
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-800">مستخدم النظام</p>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">جلسة مصادقة</p>
        </div>
      </div>
    </aside>
  );
}
