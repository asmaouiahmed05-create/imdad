"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  CircleAlert,
  PackageCheck,
} from "lucide-react";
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
import { recordMovement } from "@/app/actions";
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
  minQuantity: number;
};
type MovementType = "IN" | "OUT";

const quantityStep = 10 ** -MAX_INVENTORY_DECIMAL_PLACES;
const numberFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 2,
});
const selectClass =
  "flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 outline-none transition focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20";

function localDateTimeValue(date: Date) {
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );
  return localDate.toISOString().slice(0, 16);
}

export function RecordMovementDialog({
  products,
}: {
  products: ProductOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [movementType, setMovementType] = useState<MovementType>("IN");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [movementDate, setMovementDate] = useState("");
  const [maxMovementDate, setMaxMovementDate] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const selectedProduct = products.find((product) => product.id === productId);
  const parsedQuantity = parseInventoryQuantity(quantity, false);
  const exceedsStock =
    movementType === "OUT" &&
    selectedProduct !== undefined &&
    parsedQuantity !== null &&
    parsedQuantity > selectedProduct.quantity;
  const projectedQuantity =
    selectedProduct && parsedQuantity !== null
      ? selectedProduct.quantity +
        (movementType === "IN" ? parsedQuantity : -parsedQuantity)
      : null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selectedDate = String(formData.get("movementLocalDate") ?? "");
    const movementTimestamp = new Date(selectedDate);
    if (!selectedDate || Number.isNaN(movementTimestamp.getTime())) {
      setError("أدخل تاريخًا ووقتًا صالحين للحركة");
      return;
    }
    if (movementTimestamp.getTime() > Date.now()) {
      setError("لا يمكن تسجيل حركة بتاريخ مستقبلي");
      return;
    }
    if (exceedsStock) {
      setError("الكمية المطلوبة أكبر من الرصيد الحالي");
      return;
    }

    formData.set("movementDate", movementTimestamp.toISOString());
    formData.delete("movementLocalDate");
    setLoading(true);
    setError(null);
    try {
      const result = await recordMovement(formData);
      if (!result.ok) {
        setError(result.error ?? "حدث خطأ غير متوقع");
        return;
      }
      formRef.current?.reset();
      setMovementType("IN");
      setProductId(products[0]?.id ?? "");
      setQuantity("");
      setMovementDate("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("تعذّر حفظ الحركة، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(value: boolean) {
    setOpen(value);
    setError(null);
    if (value) {
      const now = localDateTimeValue(new Date());
      setMaxMovementDate(now);
      if (!movementDate) setMovementDate(now);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button
            variant="outline"
            className="h-10 gap-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            disabled={products.length === 0}
          >
            <PackageCheck aria-hidden="true" className="size-4" />
            تسجيل حركة
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>تسجيل حركة مخزون</DialogTitle>
          <DialogDescription>
            سجّل استلامًا أو صرفًا مع تحديث الرصيد وسجل الحركة.
          </DialogDescription>
        </DialogHeader>
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="space-y-5"
        >
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">
              نوع الحركة
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={movementType === "IN"}
                onClick={() => {
                  setMovementType("IN");
                  setError(null);
                }}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                  movementType === "IN"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <ArrowDownToLine aria-hidden="true" className="size-4" />
                استلام · إدخال
              </button>
              <button
                type="button"
                aria-pressed={movementType === "OUT"}
                onClick={() => {
                  setMovementType("OUT");
                  setError(null);
                }}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 ${
                  movementType === "OUT"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <ArrowUpFromLine aria-hidden="true" className="size-4" />
                صرف · إخراج
              </button>
            </div>
            <input type="hidden" name="type" value={movementType} />
          </fieldset>

          <div className="space-y-2">
            <Label htmlFor="movement-product">المنتج</Label>
            <select
              id="movement-product"
              name="productId"
              value={productId}
              onChange={(event) => {
                setProductId(event.currentTarget.value);
                setError(null);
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
              <Label htmlFor="movement-quantity">الكمية</Label>
              <Input
                id="movement-quantity"
                name="quantity"
                type="number"
                inputMode="decimal"
                step={quantityStep}
                min={quantityStep}
                max={
                  movementType === "OUT" && selectedProduct
                    ? Math.min(MAX_INVENTORY_QUANTITY, selectedProduct.quantity)
                    : MAX_INVENTORY_QUANTITY
                }
                value={quantity}
                onChange={(event) => {
                  setQuantity(event.currentTarget.value);
                  setError(null);
                }}
                required
                className="h-10 border-slate-200"
              />
              <p className="text-xs text-slate-500">
                أدخل كمية موجبة، حتى {numberFormatter.format(MAX_INVENTORY_QUANTITY)}.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="movement-date">تاريخ ووقت الحركة</Label>
              <div className="relative">
                <CalendarDays
                  aria-hidden="true"
                  className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
                <Input
                  id="movement-date"
                  name="movementLocalDate"
                  type="datetime-local"
                  value={movementDate}
                  max={maxMovementDate}
                  onChange={(event) => {
                    setMovementDate(event.currentTarget.value);
                    setError(null);
                  }}
                  required
                  className="h-10 border-slate-200 ps-9"
                />
              </div>
            </div>
          </div>

          {selectedProduct && (
            <div
              className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"
              aria-live="polite"
            >
              <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <PackageCheck aria-hidden="true" className="size-4 text-sky-700" />
                رصيد المنتج · {selectedProduct.unit}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">الرصيد الحالي</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
                    {numberFormatter.format(selectedProduct.quantity)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">الرصيد بعد الحركة</p>
                  <p
                    className={`mt-1 text-lg font-semibold tabular-nums ${
                      exceedsStock
                        ? "text-rose-700"
                        : movementType === "IN"
                          ? "text-emerald-700"
                          : "text-slate-900"
                    }`}
                  >
                    {projectedQuantity === null
                      ? "—"
                      : numberFormatter.format(projectedQuantity)}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                حد التنبيه: {numberFormatter.format(selectedProduct.minQuantity)}{" "}
                {selectedProduct.unit}
              </p>
            </div>
          )}

          {exceedsStock && selectedProduct && (
            <p
              role="alert"
              className="flex items-center gap-2 text-sm text-rose-700"
            >
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
              الكمية أكبر من الرصيد المتاح ({numberFormatter.format(selectedProduct.quantity)}{" "}
              {selectedProduct.unit}).
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="movement-reason">السبب (اختياري)</Label>
              <Input
                id="movement-reason"
                name="reason"
                placeholder="استلام من مورد، صرف للإنتاج..."
                className="h-10 border-slate-200"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="movement-reference">المرجع (اختياري)</Label>
              <Input
                id="movement-reference"
                name="reference"
                placeholder="رقم وصل أو فاتورة"
                className="h-10 border-slate-200"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="sm:mx-0 sm:mb-0">
            <Button
              type="submit"
              disabled={
                loading ||
                products.length === 0 ||
                parsedQuantity === null ||
                exceedsStock
              }
            >
              {loading ? "جارٍ الحفظ..." : "تأكيد الحركة"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
