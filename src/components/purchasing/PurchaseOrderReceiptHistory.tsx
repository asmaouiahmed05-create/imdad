import {
  ChevronDown,
  Clock3,
  PackageCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PurchaseOrderStatus } from "@/lib/purchase-order-state";

const dateTimeFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});
const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 4,
});

export type PurchaseOrderReceiptView = {
  id: string;
  createdAt: Date;
  movements: Array<{
    id: string;
    quantity: number;
    createdAt: Date;
    reference: string | null;
    product: { name: string; sku: string; unit: string };
    purchaseOrderLine: {
      productName: string;
      productSku: string;
      unit: string;
    } | null;
  }>;
};

export function PurchaseOrderReceiptHistory({
  receipts,
  receiptCount,
  orderStatus,
  canRecordReceipt,
}: {
  receipts: PurchaseOrderReceiptView[];
  receiptCount: number;
  orderStatus: PurchaseOrderStatus;
  canRecordReceipt: boolean;
}) {
  return (
    <section
      id="receipt-history"
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary">
            سجل المخزون
          </p>
          <h2 className="mt-1 text-base font-semibold text-foreground">
            دفعات الاستلام
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {numberFormatter.format(receiptCount)} سجل استلام مرتبط بهذا الأمر.
            {receiptCount > receipts.length
              ? ` أحدث ${numberFormatter.format(receipts.length)} سجلًا معروض.`
              : ""}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock3 aria-hidden="true" className="size-3.5" />
          الأحدث أولًا
        </span>
      </div>

      {receipts.length > 0 ? (
        <div className="overflow-x-auto">
          <Table className="min-w-[820px]">
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead>معرّف سجل الاستلام</TableHead>
                <TableHead>تاريخ ووقت التسجيل</TableHead>
                <TableHead>عدد حركات المخزون</TableHead>
                <TableHead><span className="sr-only">تفاصيل الاستلام</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {receipts.map((receipt) => (
                <TableRow key={receipt.id}>
                  <TableCell>
                    <span
                      dir="ltr"
                      title={receipt.id}
                      className="block max-w-48 truncate text-start font-mono text-xs text-foreground"
                    >
                      {receipt.id}
                    </span>
                  </TableCell>
                  <TableCell>
                    {dateTimeFormatter.format(receipt.createdAt)}
                  </TableCell>
                  <TableCell>
                    {numberFormatter.format(receipt.movements.length)}
                  </TableCell>
                  <TableCell>
                    <details className="group">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                        تفاصيل الحركة
                        <ChevronDown
                          aria-hidden="true"
                          className="size-3.5 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <div className="mt-2 max-h-64 w-[min(80vw,28rem)] overflow-y-auto rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-sm">
                        {receipt.movements.length ? (
                          <ul className="divide-y divide-border">
                            {receipt.movements.map((movement) => {
                              const line = movement.purchaseOrderLine;
                              const productName =
                                line?.productName ?? movement.product.name;
                              const productSku =
                                line?.productSku ?? movement.product.sku;
                              const unit = line?.unit ?? movement.product.unit;
                              return (
                                <li
                                  key={movement.id}
                                  className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
                                >
                                  <span className="min-w-0">
                                    <span className="block truncate text-xs font-medium">
                                      {productName}
                                    </span>
                                    <span
                                      dir="ltr"
                                      className="mt-0.5 block text-start font-mono text-[10px] text-muted-foreground"
                                    >
                                      {productSku}
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-xs font-semibold tabular-nums text-emerald-700">
                                    +{numberFormatter.format(movement.quantity)} {unit}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            لا توجد حركات أصناف في سجل الاستلام هذا.
                          </p>
                        )}
                      </div>
                    </details>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          icon={PackageCheck}
          title="لا توجد دفعات استلام بعد"
          description={
            orderStatus === "DRAFT"
              ? "تظهر دفعات الاستلام بعد إرسال الأمر وتسجيل الكميات المستلمة."
              : "لم يُسجل أي استلام لهذا الأمر حتى الآن."
          }
          action={
            canRecordReceipt ? (
              <Button
                size="sm"
                variant="outline"
                render={<a href="#record-receipt" />}
              >
                <PackageCheck aria-hidden="true" />
                تسجيل استلام
              </Button>
            ) : undefined
          }
        />
      )}
    </section>
  );
}
