"use client";

import { Suspense } from "react";
import { Bell } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ProductSearch } from "@/components/dashboard/ProductSearch";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { BrandIdentity } from "@/components/BrandIdentity";

export function Topbar() {
  const pathname = usePathname();
  const isDashboard = pathname === "/";
  const isInventory = pathname === "/inventory" || pathname.startsWith("/inventory/");
  const pageTitle = isDashboard
    ? "الرئيسية"
    : isInventory
      ? "إدارة المخزون"
      : "إدارة سلسلة التوريد";

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <BrandIdentity className="w-[112px] shrink-0 sm:w-[148px]" />
          <div className="min-w-0 border-s border-slate-200 ps-3">
            <h1 className="text-[15px] font-semibold tracking-tight text-slate-900 sm:text-base">
              {pageTitle}
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {isDashboard ? "لوحة الإدارة التنفيذية" : "منصة إدارة العمليات"}
            </p>
          </div>
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:gap-3">
          {isInventory && (
            <Suspense
              fallback={
                <div
                  aria-hidden="true"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 sm:w-56 lg:w-72"
                />
              }
            >
              <ProductSearch />
            </Suspense>
          )}
          <SignOutButton />
          <details className="group relative">
            <summary
              aria-label="التنبيهات التشغيلية"
              className="grid size-10 cursor-pointer list-none place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 [&::-webkit-details-marker]:hidden"
            >
              <Bell aria-hidden="true" className="size-[18px]" />
            </summary>
            <div className="absolute end-0 top-12 z-30 w-72 rounded-xl border border-slate-200 bg-white p-4 text-start shadow-xl shadow-slate-900/10 sm:w-80">
              <p className="text-sm font-semibold text-slate-900">
                التنبيهات التشغيلية
              </p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                راجع الأولويات والإجراءات المطلوبة من لوحة الإدارة التنفيذية.
              </p>
              <Link
                href="/#alerts-center"
                className="mt-3 inline-flex text-xs font-semibold text-primary hover:underline"
              >
                عرض التنبيهات
              </Link>
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
