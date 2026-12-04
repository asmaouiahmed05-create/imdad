import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarRange, Truck, UsersRound } from "lucide-react";
import { requirePagePermission } from "@/lib/authz";

export default async function DistributionLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePagePermission("distribution.read");
  return (
    <>
      <div className="border-b border-slate-200 bg-white">
        <nav
          aria-label="مساحات التوزيع"
          className="mx-auto flex w-full max-w-[1600px] gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8"
        >
          <Link
            href="/distribution"
            className="inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-slate-600 transition hover:border-sky-500 hover:text-slate-950"
          >
            <Truck aria-hidden="true" className="size-4" />
            مركز التوزيع
          </Link>
          <Link
            href="/distribution/deliveries"
            className="inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-slate-600 transition hover:border-sky-500 hover:text-slate-950"
          >
            <Truck aria-hidden="true" className="size-4" />
            الشحنات
          </Link>
          <Link
            href="/distribution/runs"
            className="inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-slate-600 transition hover:border-sky-500 hover:text-slate-950"
          >
            <CalendarRange aria-hidden="true" className="size-4" />
            المسارات
          </Link>
          <Link
            href="/distribution/fleet"
            className="inline-flex shrink-0 items-center gap-2 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-slate-600 transition hover:border-sky-500 hover:text-slate-950"
          >
            <UsersRound aria-hidden="true" className="size-4" />
            الأسطول
          </Link>
        </nav>
      </div>
      {children}
    </>
  );
}
