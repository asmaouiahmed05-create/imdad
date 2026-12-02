"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { createSourcingRequest } from "@/app/purchasing-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_INVENTORY_DECIMAL_PLACES,
  MAX_INVENTORY_QUANTITY,
} from "@/lib/inventory-quantity";

type SupplierOption = { id: string; name: string };
type ProductOption = { id: string; name: string; sku: string; unit: string };
type DraftLine = {
  productId: string;
  quantity: string;
  targetUnitPrice: string;
};

const quantityStep = 10 ** -MAX_INVENTORY_DECIMAL_PLACES;

export function SourcingRequestForm({
  suppliers,
  products,
}: {
  suppliers: SupplierOption[];
  products: ProductOption[];
}) {
  const router = useRouter();
  const [lines, setLines] = useState<DraftLine[]>([
    { productId: "", quantity: "", targetUnitPrice: "" },
  ]);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function updateLine(index: number, change: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...change } : line,
      ),
    );
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createSourcingRequest(formData);
      if (!result.ok) {
        setError(result.error ?? "تعذّر إنشاء طلب التسعير.");
        return;
      }
      router.push(`/supplier-rfqs/${result.id}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="title">عنوان الاحتياج *</Label>
          <Input id="title" name="title" required maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="currencyCode">عملة المقارنة *</Label>
          <Input
            id="currencyCode"
            name="currencyCode"
            required
            defaultValue="DZD"
            minLength={3}
            maxLength={3}
            autoCapitalize="characters"
            dir="ltr"
          />
          <p className="text-xs text-slate-500">
            تستخدم العملة نفسها لكل عروض هذا الطلب.
          </p>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="description">وصف إضافي</Label>
          <textarea
            id="description"
            name="description"
            rows={3}
            maxLength={2000}
            className="w-full rounded-lg border border-white/[0.12] bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus-visible:border-sky-400/50 focus-visible:ring-2 focus-visible:ring-sky-400/20"
          />
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-slate-200">
          الموردون المدعوون *
        </legend>
        <p className="text-xs text-slate-500">
          أنشئ سجل عرض مستقلًا لكل مورد لتسهيل مقارنة الأسعار والموعد المتوقع.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((supplier) => (
            <label
              key={supplier.id}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-white/[0.08] bg-slate-950/60 px-3 py-2 text-sm text-slate-200 transition-colors hover:border-sky-400/30 has-[:checked]:border-sky-400/40 has-[:checked]:bg-sky-400/[0.07]"
            >
              <input
                type="checkbox"
                name="supplierId"
                value={supplier.id}
                className="size-4 accent-sky-400"
              />
              <span className="min-w-0 truncate">{supplier.name}</span>
            </label>
          ))}
        </div>
        {suppliers.length === 0 && (
          <p className="text-sm text-amber-300">لا يوجد موردون نشطون لدعوتهم.</p>
        )}
      </fieldset>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-200">
            الأصناف والكميات المطلوبة
          </h3>
          <Button
            type="button"
            variant="outline"
            disabled={lines.length >= 100}
            onClick={() =>
              setLines((current) => [
                ...current,
                { productId: "", quantity: "", targetUnitPrice: "" },
              ])
            }
          >
            <Plus aria-hidden="true" />
            إضافة صنف
          </Button>
        </div>
        {lines.map((line, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-xl border border-white/[0.07] bg-slate-950/50 p-3 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_auto] sm:items-end"
          >
            <div className="space-y-2">
              <Label htmlFor={`rfq-product-${index}`}>الصنف *</Label>
              <select
                id={`rfq-product-${index}`}
                name="productId"
                required={index === 0 || Boolean(line.quantity)}
                value={line.productId}
                onChange={(event) =>
                  updateLine(index, { productId: event.target.value })
                }
                className="h-10 w-full rounded-lg border border-white/[0.12] bg-slate-900 px-3 text-sm text-slate-100 outline-none focus-visible:border-sky-400/50 focus-visible:ring-2 focus-visible:ring-sky-400/20"
              >
                <option value="">اختر صنفًا</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} — {product.sku} ({product.unit})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`rfq-quantity-${index}`}>الكمية *</Label>
              <Input
                id={`rfq-quantity-${index}`}
                name="quantity"
                type="number"
                min={quantityStep}
                max={MAX_INVENTORY_QUANTITY}
                step={quantityStep}
                inputMode="decimal"
                required={Boolean(line.productId) || index === 0}
                value={line.quantity}
                onChange={(event) =>
                  updateLine(index, { quantity: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`rfq-target-price-${index}`}>
                السعر المستهدف (اختياري)
              </Label>
              <Input
                id={`rfq-target-price-${index}`}
                name="targetUnitPrice"
                type="number"
                min="0.000001"
                step="0.000001"
                inputMode="decimal"
                value={line.targetUnitPrice}
                onChange={(event) =>
                  updateLine(index, { targetUnitPrice: event.target.value })
                }
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`إزالة الصنف ${index + 1}`}
              disabled={lines.length === 1}
              onClick={() =>
                setLines((current) =>
                  current.filter((_, lineIndex) => lineIndex !== index),
                )
              }
              className="text-rose-300 hover:text-rose-200"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        ))}
        {products.length === 0 && (
          <p className="text-sm text-amber-300">
            أضف منتجًا إلى النظام قبل إنشاء طلب تسعير.
          </p>
        )}
      </section>

      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={
            isPending ||
            suppliers.length === 0 ||
            products.length === 0
          }
        >
          {isPending ? "جارٍ الحفظ..." : "إنشاء طلب التسعير"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
