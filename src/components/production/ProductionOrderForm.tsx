"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createProductionOrder,
  updateProductionOrder,
} from "@/app/production/orders/actions";
import { calculateMaterialRequirements } from "@/lib/production-orders";
import {
  ProductionMaterialRequirements,
  type ProductionMaterialLine,
} from "@/components/production/ProductionMaterialRequirements";

type BomOption = {
  id: string;
  revision: number;
  finishedProductName: string;
  finishedProductSku: string;
  finishedProductUnit: string;
  finishedProductId: string;
  components: {
    materialProductId: string;
    materialName: string;
    materialSku: string;
    unit: string;
    quantityPerUnit: string;
    availableQuantity: number;
  }[];
};

export function ProductionOrderForm({
  boms,
  selectedBomId,
  initialOrder,
}: {
  boms: BomOption[];
  selectedBomId?: string;
  initialOrder?: {
    id: string;
    bomId: string;
    plannedQuantity: string;
    plannedStartDate: string;
    expectedCompletionDate: string;
    notes: string;
  };
}) {
  const router = useRouter();
  const [bomId, setBomId] = useState(
    initialOrder?.bomId ?? selectedBomId ?? boms[0]?.id ?? "",
  );
  const [quantity, setQuantity] = useState(
    initialOrder?.plannedQuantity ?? "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const selectedBom = boms.find((bom) => bom.id === bomId);
  const requirements = useMemo(
    () =>
      selectedBom
        ? calculateMaterialRequirements(
            selectedBom.components,
            quantity,
            selectedBom.finishedProductId,
          )
        : null,
    [selectedBom, quantity],
  );
  const requirementLines = useMemo<ProductionMaterialLine[]>(() => {
    if (!selectedBom || !requirements?.ok) return [];
    const availableByProduct = new Map(
      selectedBom.components.map((component) => [
        component.materialProductId,
        component.availableQuantity,
      ]),
    );
    return requirements.requirements.map((requirement) => ({
      materialProductId: requirement.materialProductId,
      materialName: requirement.materialName,
      materialSku: requirement.materialSku,
      unit: requirement.unit,
      requiredQuantity: requirement.requiredQuantity,
      availableQuantity:
        availableByProduct.get(requirement.materialProductId) ?? 0,
    }));
  }, [requirements, selectedBom]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const formData = new FormData(event.currentTarget);
      const result = initialOrder
        ? await updateProductionOrder(formData)
        : await createProductionOrder(formData);
      if (!result.ok || !result.id) {
        setError(result.error ?? "تعذّر إنشاء أمر الإنتاج");
        return;
      }
      router.push(`/production/orders/${result.id}`);
      router.refresh();
    } catch {
      setError("تعذّر الاتصال بالخادم، حاول مرة أخرى");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {initialOrder && (
        <input type="hidden" name="orderId" value={initialOrder.id} />
      )}
      {boms.length === 0 ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          لا توجد مراجعة قائمة مواد معتمدة. أنشئ قائمة مواد واعتمدها أولًا.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="bomId">قائمة المواد المعتمدة *</Label>
            <select
              id="bomId"
              name="bomId"
              value={bomId}
              onChange={(event) => setBomId(event.target.value)}
              required
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20"
            >
              {boms.map((bom) => (
                <option key={bom.id} value={bom.id}>
                  {bom.finishedProductName} — {bom.finishedProductSku} · مراجعة{" "}
                  {bom.revision}
                </option>
              ))}
            </select>
            {selectedBom && (
              <p className="text-xs text-slate-500">
                الوحدة الناتجة: {selectedBom.finishedProductUnit}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="plannedQuantity">الكمية المخططة *</Label>
            <Input
              id="plannedQuantity"
              name="plannedQuantity"
              type="number"
              min="0.000001"
              max="1000000000"
              step="0.000001"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              inputMode="decimal"
              required
            />
          </div>

          {selectedBom && requirements?.ok && (
            <ProductionMaterialRequirements items={requirementLines} />
          )}
          {quantity && requirements && !requirements.ok && (
            <p role="alert" className="text-sm text-rose-700">
              {requirements.error}
            </p>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="plannedStartDate">تاريخ بدء الإنتاج</Label>
              <Input
                id="plannedStartDate"
                name="plannedStartDate"
                type="date"
                defaultValue={initialOrder?.plannedStartDate}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expectedCompletionDate">
                الإنجاز المتوقع
              </Label>
              <Input
                id="expectedCompletionDate"
                name="expectedCompletionDate"
                type="date"
                defaultValue={initialOrder?.expectedCompletionDate}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="notes">ملاحظات</Label>
              <textarea
                id="notes"
                name="notes"
                rows={3}
                maxLength={2000}
                defaultValue={initialOrder?.notes}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus-visible:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-400/20"
              />
            </div>
          </div>
        </>
      )}

      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={submitting || boms.length === 0 || !requirements?.ok}
        >
          {submitting
            ? initialOrder
              ? "جارٍ الحفظ..."
              : "جارٍ الإنشاء..."
            : initialOrder
              ? "حفظ تعديلات المسودة"
              : "إنشاء كمسودة"}
        </Button>
        <Button type="button" variant="outline" render={<Link href="/production" />}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}
