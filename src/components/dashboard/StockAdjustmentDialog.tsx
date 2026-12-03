"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck } from "lucide-react";
import { adjustStock } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_INVENTORY_DECIMAL_PLACES,
  MAX_INVENTORY_QUANTITY,
  parseInventoryQuantity,
} from "@/lib/inventory-quantity";

type ProductOption = {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
};

const quantityStep = 10 ** -MAX_INVENTORY_DECIMAL_PLACES;
const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 2,
});
const selectClass =
  "flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 outline-none transition focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20";

export function StockAdjustmentDialog({
  products,
}: {
  products: ProductOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [countedQuantity, setCountedQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const selectedProduct = products.find((product) => product.id === productId);
  const parsedCount = parseInventoryQuantity(countedQuantity, true);
  const difference =
    selectedProduct && parsedCount !== null
      ? Number(
          (parsedCount - selectedProduct.quantity).toFixed(
            MAX_INVENTORY_DECIMAL_PLACES,
          ),
        )
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const result = await adjustStock(formData);
      if (!result.ok) {
        setError(result.error ?? "حدث خطأ غير متوقع");
        return;
      }
      if (!result.adjusted) {
        setNotice("الكمية الفعلية تطابق رصيد النظام؛ لا حاجة إلى حركة تسوية.");
        router.refresh();
        return;
      }

      formRef.current?.reset();
      setProductId(products[0]?.id ?? "");
      setCountedQuantity("");
      setReason("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("تعذّر تطبيق التسوية، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(value: boolean) {
    setOpen(value);
    setError(null);
    setNotice(null);
  }

  const differenceLabel =
    difference === null
      ? "—"
      : difference > 0
        ? `+${numberFormatter.format(difference)}`
        : numberFormatter.format(difference);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="h-10 gap-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            disabled={products.length === 0}
          >
            <ClipboardCheck aria-hidden="true" className="size-4" />
            تسوية جرد
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>تسوية المخزون بعد الجرد</DialogTitle>
          <DialogDescription>
            أدخل الكمية الفعلية؛ سيُحسب الفرق ويُسجل كحركة استلام أو صرف.
          </DialogDescription>
        </DialogHeader>
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="adjustment-product">المنتج</Label>
            <select
              id="adjustment-product"
              name="productId"
              value={productId}
              onChange={(event) => {
                setProductId(event.currentTarget.value);
                setCountedQuantity("");
                setError(null);
                setNotice(null);
              }}
              required
              className={selectClass}
            >
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} — {product.sku}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="adjustment-counted-quantity">
                الكمية الفعلية بعد العد
              </Label>
              <Input
                id="adjustment-counted-quantity"
                name="countedQuantity"
                type="number"
                inputMode="decimal"
                min="0"
                max={MAX_INVENTORY_QUANTITY}
                step={quantityStep}
                value={countedQuantity}
                onChange={(event) => {
                  setCountedQuantity(event.currentTarget.value);
                  setError(null);
                  setNotice(null);
                }}
                required
                className="h-10 border-slate-200"
              />
              <p className="text-xs text-slate-500">
                أدخل العدد الفعلي (بحد أقصى {MAX_INVENTORY_DECIMAL_PLACES} منازل عشرية).
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="adjustment-reason">سبب التسوية</Label>
              <Input
                id="adjustment-reason"
                name="reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.currentTarget.value);
                  setError(null);
                  setNotice(null);
                }}
                maxLength={300}
                placeholder="مثال: نتيجة الجرد الدوري"
                required
                className="h-10 border-slate-200"
              />
            </div>
          </div>

          {selectedProduct && (
            <section
              aria-label="ملخص فرق الجرد"
              aria-live="polite"
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"
            >
              <p className="text-xs font-medium text-slate-600">
                ملخص الجرد · {selectedProduct.unit}
              </p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <p className="text-xs text-slate-500">رصيد النظام</p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
                    {numberFormatter.format(selectedProduct.quantity)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الكمية الفعلية</p>
                  <p className="mt-1 text-base font-semibold tabular-nums text-slate-900">
                    {parsedCount === null ? "—" : numberFormatter.format(parsedCount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الفرق</p>
                  <p
                    className={`mt-1 text-base font-semibold tabular-nums ${
                      difference === null || difference === 0
                        ? "text-slate-700"
                        : difference > 0
                          ? "text-emerald-700"
                          : "text-amber-800"
                    }`}
                  >
                    {differenceLabel}
                  </p>
                </div>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
                {difference === null || difference === 0 ? (
                  "لا يوجد فرق؛ لن تُسجل حركة."
                ) : difference > 0 ? (
                  <>
                    <ArrowDownToLine
                      aria-hidden="true"
                      className="size-3.5 text-emerald-700"
                    />
                    سيُسجل الفرق كاستلام للمخزون.
                  </>
                ) : (
                  <>
                    <ArrowUpFromLine
                      aria-hidden="true"
                      className="size-3.5 text-amber-800"
                    />
                    سيُسجل الفرق كصرف من المخزون.
                  </>
                )}
              </p>
            </section>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" aria-live="polite" className="text-sm text-sky-800">
              {notice}
            </p>
          )}
          <DialogFooter className="sm:mx-0 sm:mb-0">
            <Button
              type="submit"
              disabled={
                loading ||
                products.length === 0 ||
                parsedCount === null ||
                !reason.trim()
              }
            >
              {loading ? "جارٍ تطبيق التسوية..." : "تطبيق التسوية"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
