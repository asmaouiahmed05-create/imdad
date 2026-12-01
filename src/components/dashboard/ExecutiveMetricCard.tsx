import Link from "next/link";
import { ArrowUpLeft, type LucideIcon } from "lucide-react";

type Accent = "blue" | "violet" | "amber" | "emerald" | "rose";

const accentClasses: Record<Accent, string> = {
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
};

export type ExecutiveMetric = {
  label: string;
  value: string;
  href: string;
  icon: LucideIcon;
  accent: Accent;
};

export function ExecutiveMetricCard({
  label,
  value,
  href,
  icon: Icon,
  accent,
}: ExecutiveMetric) {
  return (
    <Link
      href={href}
      className="group relative flex min-h-40 min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[var(--shadow-card)] transition duration-200 hover:border-sky-300 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ring-1 ${accentClasses[accent]}`}
        >
          <Icon aria-hidden="true" className="size-[18px]" />
        </div>
        <ArrowUpLeft
          aria-hidden="true"
          className="size-4 text-slate-400 transition group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-700"
        />
      </div>
      <div className="mt-5">
        <p className="text-[1.7rem] font-semibold tracking-tight text-slate-900 tabular-nums sm:text-3xl">
          {value}
        </p>
        <p className="mt-1.5 text-[13px] leading-5 text-slate-600">{label}</p>
      </div>
    </Link>
  );
}
