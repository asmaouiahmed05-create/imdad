"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  convertAcceptedQuotationToPurchaseOrder,
  recordRequestForQuotation,
  transitionRequestForQuotation,
} from "@/app/purchasing-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type QuotationLine = {
  sourcingRequestLineId: string;
  productName: string;
  productSku: string;
  unit: string;
  requestedQuantity: number;
  targetUnitPrice: string | null;
  quotedUnitPrice: string | null;
};

function useActionFeedback() {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  return { error, setError, pending, startTransition };
}

export function RequestForQuotationTransition({
  quotationId,
  status,
  label,
  variant = "outline",
}: {
  quotationId: string;
  status: "SENT" | "ACCEPTED" | "REJECTED";
  label: string;
  variant?: "default" | "outline" | "destructive";
}) {
  const { error, setError, pending, startTransition } = useActionFeedback();

  function submit() {
    setError("");
    const formData = new FormData();
    formData.set("id", quotationId);
    formData.set("status", status);
    startTransition(async () => {
      const result = await transitionRequestForQuotation(formData);
      if (!result.ok) setError(result.error ?? "تعذّر تحديث حالة العرض.");
    });
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={variant}
        disabled={pending}
        onClick={submit}
      >
        {pending ? "جارٍ التحديث..." : label}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

export function RequestForQuotationResponseForm({
  quotationId,
  currencyCode,
  lines,
}: {
  quotationId: string;
  currencyCode: string;
  lines: QuotationLine[];
}) {
  const router = useRouter();
  const { error, setError, pending, startTransition } = useActionFeedback();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await recordRequestForQuotation(formData);
      if (!result.ok) {
        setError(result.error ?? "تعذّر تسجيل عرض المورد.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <input type="hidden" name="id" value={quotationId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="quotedDeliveryAt">موعد التسليم المتوقع</Label>
          <Input id="quotedDeliveryAt" name="quotedDeliveryAt" type="date" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="quotation-notes">ملاحظات العرض</Label>
          <Input
            id="quotation-notes"
            name="notes"
            maxLength={2000}
            placeholder="شروط أو توضيحات المورد"
          />
        </div>
      </div>

      <div className="space-y-3">
        {lines.map((line, index) => (
          <div
            key={line.sourcingRequestLineId}
            className="grid gap-3 rounded-xl border border-white/[0.07] bg-slate-950/50 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-end"
          >
            <input
              type="hidden"
              name="sourcingRequestLineId"
              value={line.sourcingRequestLineId}
            />
            <div>
              <p className="font-medium text-slate-100">{line.productName}</p>
              <p className="mt-1 text-xs text-slate-400" dir="ltr">
                {line.productSku} · {line.requestedQuantity} {line.unit}
              </p>
              {line.targetUnitPrice && (
                <p className="mt-1 text-xs text-slate-500">
                  السعر المستهدف: {line.targetUnitPrice} {currencyCode}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`quoted-price-${index}`}>
                سعر الوحدة ({currencyCode}) *
              </Label>
              <Input
                id={`quoted-price-${index}`}
                name="quotedUnitPrice"
                type="number"
                min="0.000001"
                max="999999999999.999999"
                step="0.000001"
                inputMode="decimal"
                defaultValue={line.quotedUnitPrice ?? ""}
                required
              />
            </div>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "جارٍ الحفظ..." : "تسجيل العرض المستلم"}
      </Button>
    </form>
  );
}

export function ConvertAcceptedQuotationButton({
  quotationId,
}: {
  quotationId: string;
}) {
  const router = useRouter();
  const { error, setError, pending, startTransition } = useActionFeedback();

  function submit() {
    setError("");
    const formData = new FormData();
    formData.set("id", quotationId);
    startTransition(async () => {
      const result = await convertAcceptedQuotationToPurchaseOrder(formData);
      if (!result.ok) {
        setError(result.error ?? "تعذّر إنشاء أمر الشراء.");
        return;
      }
      router.push(`/purchase-orders/${result.id}`);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <Button type="button" disabled={pending} onClick={submit}>
        {pending ? "جارٍ الإنشاء..." : "إنشاء أمر شراء من العرض"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}
