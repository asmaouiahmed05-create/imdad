import type { RequestForQuotationStatus } from "@/lib/supplier-rfq-state";

const statusDetails: Record<
  RequestForQuotationStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "مسودة",
    className: "border-slate-400/20 bg-slate-400/10 text-slate-300",
  },
  SENT: {
    label: "مرسل",
    className: "border-sky-400/20 bg-sky-400/10 text-sky-200",
  },
  RECEIVED: {
    label: "مستلم",
    className: "border-amber-400/20 bg-amber-400/10 text-amber-200",
  },
  ACCEPTED: {
    label: "معتمد",
    className: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200",
  },
  REJECTED: {
    label: "مرفوض",
    className: "border-rose-400/20 bg-rose-400/10 text-rose-200",
  },
};

export function RequestForQuotationStatusBadge({
  status,
}: {
  status: RequestForQuotationStatus;
}) {
  const detail = statusDetails[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${detail.className}`}
    >
      {detail.label}
    </span>
  );
}
