"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  Play,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ProductionMaterialRequirements,
  type ProductionMaterialLine,
} from "@/components/production/ProductionMaterialRequirements";
import {
  cancelProductionOrder,
  completeProductionOrder,
  startProductionOrder,
} from "@/app/production/orders/actions";
import {
  calculateMaterialRequirements,
  PRODUCTION_ORDER_STATUS_LABELS,
  PRODUCTION_ORDER_STATUS_LIGHT_CLASSES,
  type MaterialRequirement,
  type ProductionOrderStatusValue,
} from "@/lib/production-orders";

type ProductionOrderView = {
  id: string;
  orderNumber: string;
  status: ProductionOrderStatusValue;
  plannedQuantity: string;
  producedQuantity: string | null;
  plannedStartDate: string | null;
  expectedCompletionDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  notes: string | null;
  createdAt: string;
  bom: {
    revision: number;
    status: "DRAFT" | "RELEASED" | "RETIRED";
    finishedProductId: string;
    finishedProductName: string;
    finishedProductSku: string;
    finishedProductUnit: string;
    components: {
      materialProductId: string;
      materialName: string;
      materialSku: string;
      unit: string;
      quantityPerUnit: string;
      availableQuantity: number;
    }[];
  };
  movements: {
    type: "IN" | "OUT";
    quantity: number;
    reason: string | null;
    createdAt: string;
    productName: string;
    productSku: string;
    unit: string;
  }[];
};

type DialogAction = "start" | "complete" | "cancel" | null;

const quantityFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 6,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});
const dateTimeFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Algiers",
});

function materialLines(
  requirements: MaterialRequirement[],
  components: ProductionOrderView["bom"]["components"],
): ProductionMaterialLine[] {
  const availableByProduct = new Map(
    components.map((component) => [
      component.materialProductId,
      component.availableQuantity,
    ]),
  );
  return requirements.map((requirement) => ({
    materialProductId: requirement.materialProductId,
    materialName: requirement.materialName,
    materialSku: requirement.materialSku,
    unit: requirement.unit,
    requiredQuantity: requirement.requiredQuantity,
    availableQuantity:
      availableByProduct.get(requirement.materialProductId) ?? 0,
  }));
}

export function ProductionOrderDetail({
  order,
  canManage,
}: {
  order: ProductionOrderView;
  canManage: boolean;
}) {
  const router = useRouter();
  const [dialogAction, setDialogAction] = useState<DialogAction>(null);
  const [producedQuantity, setProducedQuantity] = useState(order.plannedQuantity);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const requirements = useMemo(
    () =>
      calculateMaterialRequirements(
        order.bom.components,
        order.plannedQuantity,
        order.bom.finishedProductId,
      ),
    [order.bom.components, order.bom.finishedProductId, order.plannedQuantity],
  );
  const requirementLines = useMemo(
    () =>
      requirements.ok
        ? materialLines(requirements.requirements, order.bom.components)
        : [],
    [order.bom.components, requirements],
  );
  const completionRequirements = useMemo(
    () =>
      calculateMaterialRequirements(
        order.bom.components,
        producedQuantity,
        order.bom.finishedProductId,
      ),
    [order.bom.components, order.bom.finishedProductId, producedQuantity],
  );
  const completionRequirementLines = useMemo(
    () =>
      completionRequirements.ok
        ? materialLines(
            completionRequirements.requirements,
            order.bom.components,
          )
        : [],
    [completionRequirements, order.bom.components],
  );
  const shortageCount = requirementLines.filter(
    (line) => line.requiredQuantity > line.availableQuantity,
  ).length;

  function confirmAction() {
    if (!dialogAction) return;
    const action = dialogAction;
    setError("");
    startTransition(async () => {
      try {
        const result =
          action === "start"
            ? await startProductionOrder(order.id)
            : action === "complete"
              ? await completeProductionOrder(order.id, producedQuantity)
              : await cancelProductionOrder(order.id);
        if (!result.ok) {
          setError(result.error ?? "تعذّر تنفيذ الإجراء");
          return;
        }
        setDialogAction(null);
        router.refresh();
      } catch {
        setError("تعذّر تنفيذ الإجراء، تحقق من صلاحيتك وحاول مجددًا");
      }
    });
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <Link
        href="/production"
        className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
      >
        <ArrowRight aria-hidden="true" className="size-4" />
        قائمة الإنتاج
      </Link>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.16em] text-sky-700">
              أمر إنتاج
            </p>
            <h1 className="font-mono text-xl font-semibold text-slate-950" dir="ltr">
              {order.orderNumber}
            </h1>
          </div>
          <Badge
            variant="outline"
            className={PRODUCTION_ORDER_STATUS_LIGHT_CLASSES[order.status]}
          >
            {PRODUCTION_ORDER_STATUS_LABELS[order.status]}
          </Badge>
        </div>

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs text-slate-500">المنتج النهائي</dt>
            <dd className="mt-2 font-medium text-slate-950">
              {order.bom.finishedProductName}
              <span className="ms-2 font-mono text-xs text-slate-500">
                {order.bom.finishedProductSku}
              </span>
            </dd>
            <dd className="mt-1 text-xs text-slate-600">
              مراجعة قائمة المواد {order.bom.revision} · لكل{" "}
              {order.bom.finishedProductUnit} واحد
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <dt className="text-xs text-slate-500">الكمية المخططة</dt>
            <dd className="mt-2 font-medium text-slate-950">
              {quantityFormatter.format(Number(order.plannedQuantity))}{" "}
              {order.bom.finishedProductUnit}
            </dd>
            {order.producedQuantity && (
              <dd className="mt-1 text-xs text-emerald-700">
                الكمية المنتجة فعليًا:{" "}
                {quantityFormatter.format(Number(order.producedQuantity))}
              </dd>
            )}
          </div>
          {order.plannedStartDate && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs text-slate-500">تاريخ البدء المخطط</dt>
              <dd className="mt-2 font-medium text-slate-950">
                {dateFormatter.format(new Date(order.plannedStartDate))}
              </dd>
            </div>
          )}
          {order.expectedCompletionDate && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs text-slate-500">الإنجاز المتوقع</dt>
              <dd className="mt-2 font-medium text-slate-950">
                {dateFormatter.format(new Date(order.expectedCompletionDate))}
              </dd>
            </div>
          )}
          {order.notes && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
              <dt className="text-xs text-slate-500">ملاحظات</dt>
              <dd className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                {order.notes}
              </dd>
            </div>
          )}
        </dl>

        <section className="mt-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            تتبع الأمر
          </h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              {
                label: "تم الإنشاء",
                value: order.createdAt,
                icon: CircleCheck,
                complete: true,
              },
              {
                label: "بدء الإنتاج",
                value: order.startedAt,
                icon: Play,
                complete: Boolean(order.startedAt),
              },
              {
                label: "إكمال الإنتاج",
                value: order.completedAt,
                icon: Check,
                complete: Boolean(order.completedAt),
              },
            ].map((step) => {
              const StepIcon = step.icon;
              return (
                <li
                  key={step.label}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <span
                    className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${
                      step.complete
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    <StepIcon aria-hidden="true" className="size-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-slate-800">
                      {step.label}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {step.value
                        ? dateTimeFormatter.format(new Date(step.value))
                        : "بانتظار التنفيذ"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ol>
          {order.cancelledAt && (
            <p className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              <CircleX aria-hidden="true" className="size-4 text-slate-500" />
              أُلغي الأمر في{" "}
              {dateTimeFormatter.format(new Date(order.cancelledAt))}
            </p>
          )}
        </section>

        {order.status !== "COMPLETED" && order.status !== "CANCELLED" && (
          <div className="mt-6">
            {requirements.ok ? (
              <ProductionMaterialRequirements items={requirementLines} />
            ) : (
              <p
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
              >
                {requirements.error}
              </p>
            )}
          </div>
        )}

        {error && !dialogAction && (
          <p role="alert" className="mt-4 text-sm text-rose-700">
            {error}
          </p>
        )}
        {canManage && order.status === "DRAFT" && shortageCount > 0 && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
            لا تكفي الكميات المتاحة حاليًا لـ{shortageCount} من المواد. سيعيد
            النظام التحقق من المخزون عند بدء الإنتاج.
          </p>
        )}
        {canManage && order.status !== "COMPLETED" && order.status !== "CANCELLED" && (
          <div className="mt-6 flex flex-wrap gap-2">
            {order.status === "DRAFT" && (
              <>
                <Button
                  variant="outline"
                  render={<Link href={`/production/orders/${order.id}/edit`} />}
                >
                  تعديل المسودة
                </Button>
                <Button onClick={() => setDialogAction("start")}>
                  <Play aria-hidden="true" />
                  بدء الإنتاج
                </Button>
              </>
            )}
            {order.status === "IN_PROGRESS" && (
              <Button onClick={() => setDialogAction("complete")}>
                <Check aria-hidden="true" />
                إكمال الإنتاج
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setDialogAction("cancel")}
            >
              <X aria-hidden="true" />
              إلغاء الأمر
            </Button>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-semibold text-slate-950">حركات أمر الإنتاج</h2>
          <p className="mt-1 text-xs text-slate-600">
            لا تُسجل حركات المخزون إلا عند إكمال الأمر بنجاح.
          </p>
        </div>
        {order.movements.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            لم تُسجل حركات إنتاج لهذا الأمر بعد.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {order.movements.map((movement, index) => (
              <li
                key={`${movement.type}-${movement.productSku}-${index}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {movement.productName}
                    <span className="ms-2 font-mono text-xs text-slate-500">
                      {movement.productSku}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {movement.reason ?? "حركة إنتاج"} ·{" "}
                    {dateTimeFormatter.format(new Date(movement.createdAt))}
                  </p>
                </div>
                <p
                  className={
                    movement.type === "IN"
                      ? "text-sm font-medium text-emerald-700"
                      : "text-sm font-medium text-amber-700"
                  }
                >
                  {movement.type === "IN" ? "إنتاج" : "استهلاك"}{" "}
                  {quantityFormatter.format(movement.quantity)} {movement.unit}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={dialogAction !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setDialogAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogAction === "start"
                ? "تأكيد بدء الإنتاج"
                : dialogAction === "complete"
                  ? "تأكيد إكمال الإنتاج"
                  : "تأكيد إلغاء أمر الإنتاج"}
            </DialogTitle>
          </DialogHeader>
          {dialogAction === "start" && (
            <div className="space-y-3">
              <p className="leading-6 text-slate-700">
                سيُعاد التحقق من رصيد جميع المواد المطلوبة قبل بدء الأمر.
              </p>
              {shortageCount > 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
                  توجد نواقص في {shortageCount} من المواد المطلوبة. لن يبدأ
                  الأمر ما لم تتوفر الكميات اللازمة.
                </p>
              )}
            </div>
          )}
          {dialogAction === "complete" && (
            <div className="max-h-[65vh] space-y-4 overflow-y-auto pe-1">
              <p className="text-sm leading-6 text-slate-700">
                سيخصم الخادم المواد المطلوبة ويضيف المنتج النهائي في معاملة
                واحدة. الحد الأقصى هو الكمية المخططة (
                {quantityFormatter.format(Number(order.plannedQuantity))}).
              </p>
              <Label htmlFor="producedQuantity">الكمية المنتجة فعليًا</Label>
              <Input
                id="producedQuantity"
                type="number"
                min="0.000001"
                max={order.plannedQuantity}
                step="0.000001"
                value={producedQuantity}
                onChange={(event) => setProducedQuantity(event.target.value)}
                required
              />
              {completionRequirements.ok ? (
                <ProductionMaterialRequirements
                  items={completionRequirementLines}
                  title="احتياجات المواد للكمية الفعلية"
                  description="تتغير الاحتياجات حسب الكمية المدخلة. يعيد الخادم التحقق من الرصيد عند الإكمال."
                />
              ) : (
                <p role="alert" className="text-sm text-rose-700">
                  {completionRequirements.error}
                </p>
              )}
            </div>
          )}
          {dialogAction === "cancel" && (
            <p className="leading-6 text-slate-700">
              يمكن إلغاء المسودة أو الأمر قيد التنفيذ. لم تُجرَ أي حركات مخزون
              قبل الإكمال.
            </p>
          )}
          {dialogAction && error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setDialogAction(null)}
            >
              رجوع
            </Button>
            <Button
              type="button"
              disabled={
                pending ||
                (dialogAction === "complete" && !completionRequirements.ok)
              }
              onClick={confirmAction}
            >
              {pending ? "جارٍ التنفيذ..." : "تأكيد"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
