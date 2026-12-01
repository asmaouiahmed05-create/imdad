"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { receivePurchaseOrder } from "@/app/purchasing-actions";
import {
  MAX_INVENTORY_DECIMAL_PLACES,
  MAX_INVENTORY_QUANTITY,
} from "@/lib/inventory-quantity";

export type ReceiptFormLine = {
  id: string;
  productName: string;
  productSku: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
};

const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 4,
});

const quantityStep = 10 ** -MAX_INVENTORY_DECIMAL_PLACES;

export function PurchaseOrderReceiptForm({
  id,
  receiptToken,
  lines,
}: {
  id: string;
  receiptToken: string;
  lines: ReceiptFormLine[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const hasRemainder = lines.some(
    (line) => line.receivedQuantity < line.orderedQuantity,
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("id", id);
    startTransition(async () => {
      const result = await receivePurchaseOrder(formData);
      if (!result.ok) {
        setError(result.error ?? "تعذّر تسجيل الاستلام.");
        return;
      }
      form.reset();
      setMessage("تم تسجيل الاستلام وتحديث الكميات وحركة المخزون.");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="receiptToken" value={receiptToken} />
      <div className="hidden grid-cols-[minmax(0,1fr)_minmax(12rem,0.8fr)_12rem] gap-4 border-b border-border pb-2 text-[11px] font-semibold text-muted-foreground md:grid">
        <span>الصنف</span>
        <span>الكمية المستلمة حتى الآن</span>
        <span>كمية هذه الدفعة</span>
      </div>
      {lines.map((line) => {
        const remaining = Math.max(
          0,
          line.orderedQuantity - line.receivedQuantity,
        );
        const percentage =
          line.orderedQuantity > 0
            ? Math.min(
                100,
                (line.receivedQuantity / line.orderedQuantity) * 100,
              )
            : 0;
        return (
          <div
            key={line.id}
            className="grid gap-3 border-b border-border py-4 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.8fr)_12rem] md:items-center md:gap-4"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {line.productName}
              </p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground" dir="ltr">
                {line.productSku}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                المطلوب {numberFormatter.format(line.orderedQuantity)} {line.unit}
              </p>
            </div>
            <div>
              <p className="text-xs tabular-nums text-foreground">
                <span className="font-semibold">
                  {numberFormatter.format(line.receivedQuantity)} {line.unit}
                </span>
                <span className="text-muted-foreground">
                  {" "}من {numberFormatter.format(line.orderedQuantity)} {line.unit}
                </span>
              </p>
              <div
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={`تقدم استلام ${line.productName}`}
                aria-valuemin={0}
                aria-valuemax={line.orderedQuantity}
                aria-valuenow={Math.min(
                  line.receivedQuantity,
                  line.orderedQuantity,
                )}
              >
                <div
                  className={`h-full rounded-full ${
                    remaining === 0 ? "bg-emerald-500" : "bg-primary"
                  }`}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                المتبقي {numberFormatter.format(remaining)} {line.unit}
              </p>
            </div>
            {remaining > 0 ? (
              <label className="grid gap-1.5 text-xs font-medium text-foreground">
                <span className="md:sr-only">
                  الكمية المستلمة الآن، المتبقي {numberFormatter.format(remaining)}{" "}
                  {line.unit}
                </span>
                <Input
                  name={`receipt-${line.id}`}
                  type="number"
                  min={quantityStep}
                  max={Math.min(remaining, MAX_INVENTORY_QUANTITY)}
                  step={quantityStep}
                  inputMode="decimal"
                  placeholder={`حتى ${numberFormatter.format(remaining)}`}
                  aria-label={`كمية الاستلام للصنف ${line.productName}`}
                  disabled={isPending}
                  className="tabular-nums"
                />
              </label>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                اكتمل استلام الصنف
              </span>
            )}
          </div>
        );
      })}
      {error && (
        <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"
        >
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="max-w-2xl text-xs leading-5 text-muted-foreground">
          تُسجل كل دفعة كحركة مخزون مرتبطة بهذا الأمر، وتُحدّث الكميات ضمن معاملة واحدة.
        </p>
        <Button type="submit" disabled={isPending || !hasRemainder}>
          {isPending ? "جارٍ تسجيل الاستلام..." : "تسجيل الاستلام"}
        </Button>
      </div>
    </form>
  );
}
