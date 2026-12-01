import Link from "next/link";
import {
  ArrowUpRight,
  CircleCheck,
  ClipboardList,
  Info,
  Pencil,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 4,
});

export type PurchaseOrderLineView = {
  id: string;
  productName: string;
  productSku: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  product: { name: string; sku: string };
};

function QuantityProgress({
  ordered,
  received,
  unit,
}: {
  ordered: number;
  received: number;
  unit: string;
}) {
  const remaining = Math.max(0, ordered - received);
  const percentage = ordered > 0 ? Math.min(100, (received / ordered) * 100) : 0;
  const complete = remaining === 0;

  return (
    <div className="min-w-36">
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className="font-medium text-foreground">
          {numberFormatter.format(received)}{" "}
          <span className="font-normal text-muted-foreground">
            / {numberFormatter.format(ordered)} {unit}
          </span>
        </span>
        <span className={complete ? "text-emerald-700" : "text-muted-foreground"}>
          {numberFormatter.format(Math.round(percentage))}٪
        </span>
      </div>
      <div
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={`الكمية المستلمة: ${numberFormatter.format(received)} من ${numberFormatter.format(ordered)} ${unit}`}
        aria-valuemin={0}
        aria-valuemax={ordered}
        aria-valuenow={Math.min(received, ordered)}
      >
        <div
          className={`h-full rounded-full transition-[width] ${
            complete ? "bg-emerald-500" : "bg-primary"
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        المتبقي {numberFormatter.format(remaining)} {unit}
      </p>
    </div>
  );
}

function LineStatus({
  ordered,
  received,
  orderStatus,
}: {
  ordered: number;
  received: number;
  orderStatus: PurchaseOrderStatus;
}) {
  if (received >= ordered) {
    return (
      <Badge
        variant="outline"
        className="border-emerald-200 bg-emerald-50 text-emerald-700"
      >
        <CircleCheck aria-hidden="true" />
        مكتمل
      </Badge>
    );
  }
  if (received > 0) {
    return (
      <Badge
        variant="outline"
        className="border-amber-200 bg-amber-50 text-amber-800"
      >
        جزئي
      </Badge>
    );
  }
  if (orderStatus === "CANCELLED") {
    return (
      <Badge
        variant="outline"
        className="border-rose-200 bg-rose-50 text-rose-700"
      >
        ملغى
      </Badge>
    );
  }
  if (orderStatus === "DRAFT") {
    return (
      <Badge
        variant="outline"
        className="border-slate-200 bg-slate-50 text-slate-600"
      >
        مسودة
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="border-slate-200 bg-slate-50 text-slate-600"
    >
      بانتظار الاستلام
    </Badge>
  );
}

export function PurchaseOrderLines({
  lines,
  orderStatus,
  orderId,
  canReadInventory,
  canEditDraft,
}: {
  lines: PurchaseOrderLineView[];
  orderStatus: PurchaseOrderStatus;
  orderId: string;
  canReadInventory: boolean;
  canEditDraft: boolean;
}) {
  const lineCount = lines.length;
  const fullyReceivedLineCount = lines.filter(
    (line) => line.receivedQuantity >= line.orderedQuantity,
  ).length;
  const partiallyReceivedLineCount = lines.filter(
    (line) =>
      line.receivedQuantity > 0 &&
      line.receivedQuantity < line.orderedQuantity,
  ).length;
  const remainingLineCount = lineCount - fullyReceivedLineCount;
  const lineCompletion = lineCount
    ? Math.round((fullyReceivedLineCount / lineCount) * 100)
    : 0;

  return (
    <section
      id="order-lines"
      className="scroll-mt-24 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
        <div>
          <p className="text-xs font-semibold tracking-wide text-primary">
            تفاصيل التوريد
          </p>
          <h2 className="mt-1 text-base font-semibold text-foreground">
            أصناف أمر الشراء
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            أسماء الأصناف ورموزها محفوظة كما كانت عند إنشاء الأمر.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <span className="font-medium text-foreground">
            {numberFormatter.format(lineCount)} صنف
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <CircleCheck aria-hidden="true" className="size-3.5" />
            {numberFormatter.format(fullyReceivedLineCount)} مكتمل
          </span>
          {partiallyReceivedLineCount > 0 && (
            <span className="text-amber-800">
              {numberFormatter.format(partiallyReceivedLineCount)} جزئي
            </span>
          )}
          <span className="text-muted-foreground">
            {numberFormatter.format(remainingLineCount)} متبقٍ
          </span>
        </div>
      </div>

      {lineCount > 0 && (
        <div className="flex flex-wrap items-center gap-4 border-b border-border bg-muted/20 px-5 py-3 sm:px-6">
          <div className="min-w-48 flex-1">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-foreground">اكتمال الأصناف</span>
              <span className="tabular-nums text-muted-foreground">
                {numberFormatter.format(fullyReceivedLineCount)} من{" "}
                {numberFormatter.format(lineCount)} صنف
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="نسبة الأصناف المكتملة الاستلام"
              aria-valuemin={0}
              aria-valuemax={lineCount}
              aria-valuenow={fullyReceivedLineCount}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width]"
                style={{ width: `${lineCompletion}%` }}
              />
            </div>
          </div>
          <p className="max-w-md text-[11px] leading-5 text-muted-foreground">
            يعرض هذا المؤشر الأصناف المكتملة من إجمالي الأصناف؛ وتُعرض الكميات المستلمة والمتبقية لكل وحدة على حدة.
          </p>
        </div>
      )}

      {lineCount > 0 ? (
        <div className="overflow-x-auto">
          <Table className="min-w-[1020px]">
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="min-w-64">الصنف والمرجع</TableHead>
                <TableHead className="text-end">الكمية المطلوبة</TableHead>
                <TableHead className="min-w-48">تقدم الاستلام</TableHead>
                <TableHead className="text-end">المتبقي</TableHead>
                <TableHead>حالة الصنف</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((line) => {
                const remaining = Math.max(
                  0,
                  line.orderedQuantity - line.receivedQuantity,
                );
                return (
                  <TableRow key={line.id}>
                    <TableCell className="whitespace-normal">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">
                          {line.productName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span
                            dir="ltr"
                            className="font-mono text-[11px] text-muted-foreground"
                          >
                            {line.productSku}
                          </span>
                          {canReadInventory && (
                            <Link
                              href={`/inventory?q=${encodeURIComponent(line.product.sku)}`}
                              title={`فتح سجل ${line.product.name} في المخزون`}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                            >
                              <ArrowUpRight aria-hidden="true" className="size-3" />
                              فتح الصنف
                            </Link>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-end">
                      <span className="font-semibold tabular-nums text-foreground">
                        {numberFormatter.format(line.orderedQuantity)}
                      </span>
                      <span className="ms-1 text-xs text-muted-foreground">
                        {line.unit}
                      </span>
                    </TableCell>
                    <TableCell>
                      <QuantityProgress
                        ordered={line.orderedQuantity}
                        received={line.receivedQuantity}
                        unit={line.unit}
                      />
                    </TableCell>
                    <TableCell className="text-end">
                      <span
                        className={`font-semibold tabular-nums ${
                          remaining > 0
                            ? "text-amber-800"
                            : "text-emerald-700"
                        }`}
                      >
                        {numberFormatter.format(remaining)}
                      </span>
                      <span className="ms-1 text-xs text-muted-foreground">
                        {line.unit}
                      </span>
                    </TableCell>
                    <TableCell>
                      <LineStatus
                        ordered={line.orderedQuantity}
                        received={line.receivedQuantity}
                        orderStatus={orderStatus}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title="لا توجد أصناف في هذا الأمر"
          description={
            orderStatus === "DRAFT"
              ? "أضف صنفًا واحدًا على الأقل إلى المسودة قبل إرسالها."
              : "لا يحتوي أمر الشراء على تفاصيل أصناف."
          }
          action={
            orderStatus === "DRAFT" && canEditDraft ? (
              <Button
                size="sm"
                render={<Link href={`/purchase-orders/${orderId}/edit`} />}
              >
                <Pencil aria-hidden="true" />
                تعديل المسودة
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="flex items-start gap-2 border-t border-border px-5 py-3 text-xs leading-5 text-muted-foreground sm:px-6">
        <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        <p>
          لا تُسجل أسعار أو ضرائب على الأصناف في نموذج الشراء الحالي؛ تعرض هذه الصفحة الكميات وحالة الاستلام فقط.
        </p>
      </div>
    </section>
  );
}
