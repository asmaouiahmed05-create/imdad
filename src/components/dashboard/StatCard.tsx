import type { LucideIcon } from "lucide-react";

type Accent = "rose" | "blue" | "violet" | "amber" | "emerald";

const accentClasses: Record<Accent, string> = {
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

type StatCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  accent: Accent;
};

export function StatCard({ label, value, icon: Icon, accent }: StatCardProps) {
  return (
    <article className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-[var(--shadow-card)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ring-1 ${accentClasses[accent]}`}
        >
          <Icon aria-hidden="true" className="size-5" />
        </div>
        <span className="mt-1 size-1.5 rounded-full bg-white/15" />
      </div>
      <p className="mt-5 truncate text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
        {value}
      </p>
      <p className="mt-1.5 text-xs leading-5 text-slate-600 sm:text-sm">{label}</p>
    </article>
  );
}
