import { Badge } from "@/components/ui/badge";
import {
  CUSTOMER_ORDER_STATUS_CLASSES,
  CUSTOMER_ORDER_STATUS_LABELS,
  type CustomerOrderStatus,
} from "@/lib/sales-order-state";

export function CustomerOrderStatusBadge({
  status,
  appearance = "default",
}: {
  status: CustomerOrderStatus;
  appearance?: "default" | "light";
}) {
  const lightClasses = {
    DRAFT: "border-slate-200 bg-slate-100 text-slate-700",
    CONFIRMED: "border-sky-200 bg-sky-50 text-sky-800",
    FULFILLED: "border-emerald-200 bg-emerald-50 text-emerald-800",
    CANCELLED: "border-rose-200 bg-rose-50 text-rose-800",
  };
  return (
    <Badge
      variant="outline"
      className={`rounded-full ${
        appearance === "light"
          ? lightClasses[status]
          : CUSTOMER_ORDER_STATUS_CLASSES[status]
      }`}
    >
      {CUSTOMER_ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
