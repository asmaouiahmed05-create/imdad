import { Boxes } from "lucide-react";

export function BrandIdentity() {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-950/40">
        <Boxes aria-hidden="true" className="size-5" />
      </div>
      <div className="min-w-0">
        <p className="whitespace-nowrap text-[18px] font-semibold leading-tight tracking-[-0.04em] text-[var(--progestic-navy)]">
          <span dir="ltr">PROgestic</span>
        </p>
        <p className="mt-1 whitespace-nowrap text-[10px] font-medium tracking-wide text-slate-500">
          إدارة الأعمال وسلاسل الإمداد
        </p>
      </div>
    </div>
  );
}
