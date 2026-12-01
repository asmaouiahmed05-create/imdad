import {
  Check,
  ChevronLeft,
  CircleX,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PurchaseOrderStatus } from "@/lib/purchase-order-state";

const numberFormatter = new Intl.NumberFormat("ar-DZ");
const workflowSteps: Array<{ status: PurchaseOrderStatus; label: string }> = [
  { status: "DRAFT", label: "مسودة" },
  { status: "SUBMITTED", label: "مرسل للمورد" },
  { status: "PARTIALLY_RECEIVED", label: "الاستلام" },
  { status: "RECEIVED", label: "مكتمل الاستلام" },
];

export function PurchaseOrderWorkflow({
  status,
  wasSubmitted,
}: {
  status: PurchaseOrderStatus;
  wasSubmitted: boolean;
}) {
  const activeIndex =
    status === "CANCELLED"
      ? wasSubmitted
        ? 1
        : 0
      : workflowSteps.findIndex((step) => step.status === status);
  const visibleSteps =
    status === "CANCELLED"
      ? workflowSteps.slice(0, activeIndex + 1)
      : workflowSteps;

  return (
    <div
      role="group"
      aria-label="مسار حالة أمر الشراء"
      className="overflow-x-auto border-t border-border px-5 py-4 sm:px-7"
    >
      <ol className="flex min-w-[620px] items-center" dir="rtl">
        {visibleSteps.map((step, index) => {
          const completed =
            status === "CANCELLED"
              ? index <= activeIndex
              : index < activeIndex;
          const current = index === activeIndex && status !== "CANCELLED";
          return (
            <li
              key={step.status}
              className="flex min-w-0 flex-1 items-center last:flex-none"
            >
              <span className="flex shrink-0 items-center gap-2">
                <span
                  className={`grid size-7 place-items-center rounded-full border text-xs font-semibold ${
                    completed
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : current
                        ? "border-primary bg-primary text-primary-foreground ring-4 ring-primary/10"
                        : "border-border bg-muted/50 text-muted-foreground"
                  }`}
                >
                  {completed ? (
                    <Check aria-hidden="true" className="size-3.5" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={`whitespace-nowrap text-xs ${
                    current || completed
                      ? "font-semibold text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {step.label}
                </span>
              </span>
              {index < visibleSteps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`mx-3 h-px min-w-6 flex-1 ${
                    completed ? "bg-emerald-500" : "bg-border"
                  }`}
                />
              )}
            </li>
          );
        })}
        {status === "CANCELLED" && (
          <li className="ms-5 flex shrink-0 items-center gap-2" aria-current="step">
            <span className="grid size-7 place-items-center rounded-full border border-rose-200 bg-rose-50 text-rose-700">
              <CircleX aria-hidden="true" className="size-4" />
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-rose-700">
              ملغى
            </span>
          </li>
        )}
      </ol>
    </div>
  );
}

export function SmartRecordLink({
  href,
  icon: Icon,
  label,
  count,
  tone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  count: number;
  tone: string;
}) {
  return (
    <a
      href={href}
      className="group flex min-w-[150px] items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-w-0"
    >
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon aria-hidden="true" className="size-[18px]" />
      </span>
      <span>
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
    </a>
  );
}
