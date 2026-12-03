import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  CalendarDays,
  CircleAlert,
  CircleCheck,
  Factory,
  Plus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StatCard } from "@/components/dashboard/StatCard";
import { ProductionMaterialRequirements } from "@/components/production/ProductionMaterialRequirements";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { getAvailableProductionMaterialQuantities } from "@/lib/production-order-data";
import {
  calculateMaterialRequirements,
  PRODUCTION_ORDER_STATUS_LABELS,
  PRODUCTION_ORDER_STATUS_LIGHT_CLASSES,
} from "@/lib/production-orders";
import type { ProductionMaterialLine } from "@/components/production/ProductionMaterialRequirements";

const quantityFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 6,
});
const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeZone: "Africa/Algiers",
});

const QUANTITY_SCALE = 1_000_000;

export default async function ProductionPlanningPage() {
  const principal = await requirePagePermission("production.order.read");
  const orders = await prisma.productionOrder.findMany({
    where: { status: { in: ["DRAFT", "IN_PROGRESS"] } },
    include: {
      bom: {
        include: {
          components: { orderBy: { materialName: "asc" } },
        },
      },
    },
    orderBy: [
      { plannedStartDate: { sort: "asc", nulls: "last" } },
      { createdAt: "asc" },
    ],
    take: 100,
  });
  const availableByProduct = await getAvailableProductionMaterialQuantities(
    orders.flatMap((order) =>
      order.bom.components.map((component) => component.materialProductId),
    ),
  );

  const planningOrders = orders.map((order) => {
    const calculation = calculateMaterialRequirements(
      order.bom.components.map((component) => ({
        materialProductId: component.materialProductId,
        quantityPerUnit: component.quantityPerUnit.toString(),
        materialName: component.materialName,
        materialSku: component.materialSku,
        unit: component.unit,
      })),
      order.plannedQuantity.toString(),
      order.bom.finishedProductId,
    );
    if (!calculation.ok) {
      return { order, lines: [], calculationError: calculation.error };
    }

    const lines: ProductionMaterialLine[] = calculation.requirements.map(
      (requirement) => ({
        materialProductId: requirement.materialProductId,
        materialName: requirement.materialName,
        materialSku: requirement.materialSku,
        unit: requirement.unit,
        requiredQuantity: requirement.requiredQuantity,
        availableQuantity:
          availableByProduct.get(requirement.materialProductId) ?? 0,
      }),
    );
    return { order, lines, calculationError: null };
  });

  const aggregateDemand = new Map<
    string,
    {
      materialName: string;
      materialSku: string;
      unit: string;
      requiredScaled: bigint;
    }
  >();
  for (const plan of planningOrders) {
    for (const line of plan.lines) {
      const current = aggregateDemand.get(line.materialProductId);
      const requiredScaled = BigInt(
        Math.round(line.requiredQuantity * QUANTITY_SCALE),
      );
      aggregateDemand.set(line.materialProductId, {
        materialName: current?.materialName ?? line.materialName,
        materialSku: current?.materialSku ?? line.materialSku,
        unit: current?.unit ?? line.unit,
        requiredScaled: (current?.requiredScaled ?? BigInt(0)) + requiredScaled,
      });
    }
  }
  const aggregateLines: ProductionMaterialLine[] = Array.from(
    aggregateDemand,
    ([materialProductId, material]) => ({
      materialProductId,
      materialName: material.materialName,
      materialSku: material.materialSku,
      unit: material.unit,
      requiredQuantity: Number(material.requiredScaled) / QUANTITY_SCALE,
      availableQuantity: availableByProduct.get(materialProductId) ?? 0,
    }),
  ).sort((left, right) => left.materialName.localeCompare(right.materialName));

  const readyCount = planningOrders.filter(
    (plan) =>
      !plan.calculationError &&
      plan.lines.every((line) => line.requiredQuantity <= line.availableQuantity),
  ).length;
  const shortageCount = planningOrders.filter(
    (plan) =>
      !plan.calculationError &&
      plan.lines.some((line) => line.requiredQuantity > line.availableQuantity),
  ).length;
  const calculationErrorCount = planningOrders.filter(
    (plan) => plan.calculationError,
  ).length;
  const canManage = hasPermission(principal.role, "production.order.manage");

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/production"
            className="mb-4 inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-950"
          >
            <ArrowRight aria-hidden="true" className="size-4" />
            أوامر الإنتاج
          </Link>
          <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-sky-700">
            التصنيع
          </p>
          <h1 className="text-2xl font-semibold text-slate-950">
            تخطيط الإنتاج
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
            راجع أوامر الإنتاج المفتوحة واحتياجاتها من المواد، مع مقارنة الطلب
            المخطط بالمخزون المتاح بعد حجوزات العملاء.
          </p>
        </div>
        {canManage && (
          <Button render={<Link href="/production/orders/new" />}>
            <Plus aria-hidden="true" />
            إنشاء أمر إنتاج
          </Button>
        )}
      </header>

      <section
        aria-label="ملخص تخطيط الإنتاج"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <StatCard
          label="أوامر مفتوحة"
          value={quantityFormatter.format(orders.length)}
          icon={Factory}
          accent="blue"
        />
        <StatCard
          label="متاحة حسب الرصيد الحالي"
          value={quantityFormatter.format(readyCount)}
          icon={CircleCheck}
          accent="emerald"
        />
        <StatCard
          label="غير جاهزة أو تحتاج مراجعة"
          value={quantityFormatter.format(shortageCount + calculationErrorCount)}
          icon={CircleAlert}
          accent="amber"
        />
      </section>

      {calculationErrorCount > 0 && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800"
        >
          تعذّر احتساب احتياجات {quantityFormatter.format(calculationErrorCount)}{" "}
          من الأوامر بسبب بيانات قائمة مواد غير صالحة. راجع تفاصيل الأوامر قبل
          متابعة الإنتاج.
        </p>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">
            إجمالي المواد للخطة النشطة
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            مجموع احتياجات أوامر المسودة وقيد الإنتاج المعروضة، مقارنة بالرصيد
            الحالي غير المحجوز للعملاء.
          </p>
        </div>
        {aggregateLines.length > 0 ? (
          <ProductionMaterialRequirements
            items={aggregateLines}
            title="احتياجات المواد المجمعة"
            description="العجز هنا يقارن إجمالي طلب الأوامر المفتوحة بالمتاح الحالي؛ قد تشترك عدة أوامر في الرصيد نفسه."
          />
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center shadow-sm">
            <Boxes
              aria-hidden="true"
              className="mx-auto size-8 text-slate-400"
            />
            <p className="mt-3 font-medium text-slate-900">
              لا توجد احتياجات مواد مخططة
            </p>
            <p className="mt-1 text-sm text-slate-500">
              ستظهر المواد المطلوبة عند وجود أوامر إنتاج مفتوحة.
            </p>
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-slate-950">
              أوامر الإنتاج المفتوحة
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              الجاهزية لكل أمر محسوبة على احتياجات كميته المخططة مقابل المخزون
              المتاح حاليًا.
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-slate-200 bg-slate-50 text-slate-700"
          >
            {quantityFormatter.format(orders.length)} أمر
          </Badge>
        </header>

        {planningOrders.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <CalendarDays
              aria-hidden="true"
              className="mx-auto size-8 text-slate-400"
            />
            <p className="mt-3 font-medium text-slate-900">
              لا توجد أوامر إنتاج مخططة حاليًا
            </p>
            <p className="mt-1 text-sm text-slate-500">
              أوامر المسودة وقيد الإنتاج ستظهر هنا.
            </p>
            {canManage && (
              <Button
                className="mt-4"
                variant="outline"
                render={<Link href="/production/orders/new" />}
              >
                <Plus aria-hidden="true" />
                إنشاء أمر إنتاج
              </Button>
            )}
          </div>
        ) : (
          <Table className="min-w-[1050px]">
            <TableHeader>
              <TableRow className="border-slate-200 bg-slate-50 hover:bg-slate-50">
                <TableHead>أمر الإنتاج</TableHead>
                <TableHead>المنتج النهائي</TableHead>
                <TableHead>الجدول الزمني</TableHead>
                <TableHead>الكمية المخططة</TableHead>
                <TableHead>الحالة</TableHead>
                <TableHead>الجاهزية</TableHead>
                <TableHead>احتياجات المواد</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {planningOrders.map(({ order, lines, calculationError }) => {
                const hasShortages = lines.some(
                  (line) => line.requiredQuantity > line.availableQuantity,
                );
                const readinessClass = calculationError
                  ? "border-rose-200 bg-rose-50 text-rose-800"
                  : hasShortages
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800";
                return (
                  <TableRow key={order.id} className="border-slate-100 align-top">
                    <TableCell>
                      <Link
                        href={`/production/orders/${order.id}`}
                        className="font-mono text-xs font-medium text-sky-800 hover:underline"
                        dir="ltr"
                      >
                        {order.orderNumber}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <p className="font-medium text-slate-900">
                        {order.bom.finishedProductName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        مراجعة {order.bom.revision}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-slate-600">
                      <p>
                        البدء:{" "}
                        {order.plannedStartDate
                          ? dateFormatter.format(order.plannedStartDate)
                          : "غير محدد"}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        الإنجاز:{" "}
                        {order.expectedCompletionDate
                          ? dateFormatter.format(order.expectedCompletionDate)
                          : "غير محدد"}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {quantityFormatter.format(Number(order.plannedQuantity))}{" "}
                      {order.bom.finishedProductUnit}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          PRODUCTION_ORDER_STATUS_LIGHT_CLASSES[order.status]
                        }
                      >
                        {PRODUCTION_ORDER_STATUS_LABELS[order.status]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className={readinessClass}>
                        {calculationError
                          ? "تعذّر الاحتساب"
                          : hasShortages
                            ? `${lines.filter((line) => line.requiredQuantity > line.availableQuantity).length} مواد ناقصة`
                            : "جاهز"}
                      </Badge>
                    </TableCell>
                    <TableCell className="min-w-[260px]">
                      <details>
                        <summary className="cursor-pointer text-sm font-medium text-sky-800 hover:text-sky-950">
                          عرض {quantityFormatter.format(lines.length)} مادة
                        </summary>
                        <div className="mt-3 max-w-[760px]">
                          {calculationError ? (
                            <p
                              role="alert"
                              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
                            >
                              {calculationError}
                            </p>
                          ) : (
                            <ProductionMaterialRequirements
                              items={lines}
                              title={`مواد الأمر ${order.orderNumber}`}
                              description="الاحتياجات محسوبة للكمية المخططة؛ يعاد التحقق من المخزون عند بدء الإنتاج والإكمال."
                            />
                          )}
                        </div>
                      </details>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {orders.length === 100 && (
          <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            تُعرض أول 100 أمر حسب موعد البدء؛ الإجماليات تخص الأوامر المعروضة.
          </p>
        )}
      </section>
    </main>
  );
}
