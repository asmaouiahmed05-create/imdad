import { AlertTriangle, CircleCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type ProductionMaterialLine = {
  materialProductId: string;
  materialName: string;
  materialSku: string;
  unit: string;
  requiredQuantity: number;
  availableQuantity: number;
};

const quantityFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 6,
});

export function ProductionMaterialRequirements({
  items,
  title = "احتياجات المواد",
  description = "المتاح هو الرصيد الحالي بعد خصم حجوزات العملاء النشطة. يعاد التحقق من المخزون عند بدء الإنتاج وإكماله.",
}: {
  items: ProductionMaterialLine[];
  title?: string;
  description?: string;
}) {
  const shortageCount = items.filter(
    (item) => item.requiredQuantity > item.availableQuantity,
  ).length;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
            {description}
          </p>
        </div>
        <Badge
          variant="outline"
          className={
            shortageCount > 0
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }
        >
          {shortageCount > 0
            ? `${shortageCount} مواد تحتاج استكمال`
            : "المواد متاحة"}
        </Badge>
      </header>

      {shortageCount > 0 && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
        >
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          لا يمكن متابعة الإنتاج حتى تتوفر الكميات المطلوبة غير المحجوزة.
        </p>
      )}

      <Table className="min-w-[680px]">
        <TableHeader>
          <TableRow className="border-slate-100 bg-slate-50 hover:bg-slate-50">
            <TableHead className="px-4 text-start text-xs font-semibold text-slate-500">
              المادة
            </TableHead>
            <TableHead className="text-start text-xs font-semibold text-slate-500">
              المطلوب
            </TableHead>
            <TableHead className="text-start text-xs font-semibold text-slate-500">
              المتاح
            </TableHead>
            <TableHead className="text-start text-xs font-semibold text-slate-500">
              العجز
            </TableHead>
            <TableHead className="pe-4 text-start text-xs font-semibold text-slate-500">
              الحالة
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => {
            const shortage = Number(
              Math.max(
                item.requiredQuantity - item.availableQuantity,
                0,
              ).toFixed(6),
            );
            const sufficient = shortage === 0;
            return (
              <TableRow
                key={item.materialProductId}
                className="border-slate-100 text-slate-700 hover:bg-slate-50/70"
              >
                <TableCell className="px-4 py-3">
                  <p className="font-medium text-slate-900">
                    {item.materialName}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500" dir="ltr">
                    {item.materialSku}
                  </p>
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {quantityFormatter.format(item.requiredQuantity)} {item.unit}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {quantityFormatter.format(item.availableQuantity)} {item.unit}
                </TableCell>
                <TableCell
                  className={`whitespace-nowrap font-medium tabular-nums ${
                    sufficient ? "text-slate-400" : "text-amber-800"
                  }`}
                >
                  {sufficient ? "—" : `${quantityFormatter.format(shortage)} ${item.unit}`}
                </TableCell>
                <TableCell className="pe-4">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      sufficient ? "text-emerald-700" : "text-amber-800"
                    }`}
                  >
                    {sufficient ? (
                      <CircleCheck aria-hidden="true" className="size-4" />
                    ) : (
                      <AlertTriangle aria-hidden="true" className="size-4" />
                    )}
                    {sufficient ? "كافٍ" : "ناقص"}
                  </span>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
