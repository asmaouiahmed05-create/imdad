import { Badge } from "@/components/ui/badge";
import type { PurchaseOrderStatus } from "@/lib/purchase-order-state";

const statusDetails: Record<
  PurchaseOrderStatus,
  { label: string; className: string; lightClassName: string }
> = {
  DRAFT: {
    label: "مسودة",
    className: "border-slate-500/30 bg-slate-500/10 text-slate-300",
    lightClassName: "border-slate-200 bg-slate-100 text-slate-700",
  },
  SUBMITTED: {
    label: "مرسل للمورد",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    lightClassName: "border-sky-200 bg-sky-50 text-sky-700",
  },
  PARTIALLY_RECEIVED: {
    label: "استلام جزئي",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    lightClassName: "border-amber-200 bg-amber-50 text-amber-800",
  },
  RECEIVED: {
    label: "مستلم بالكامل",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    lightClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  CANCELLED: {
    label: "ملغى",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    lightClassName: "border-rose-200 bg-rose-50 text-rose-700",
  },
};

export function PurchaseOrderStatusBadge({
  status,
  light = false,
}: {
  status: PurchaseOrderStatus;
  light?: boolean;
}) {
  const details = statusDetails[status];
  return (
    <Badge
      variant="outline"
      className={`rounded-full ${light ? details.lightClassName : details.className}`}
    >
      {details.label}
    </Badge>
  );
}
