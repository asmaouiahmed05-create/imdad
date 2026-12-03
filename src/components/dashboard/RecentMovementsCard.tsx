import { prisma } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

const dateFormatter = new Intl.DateTimeFormat("ar-DZ", {
  dateStyle: "medium",
  timeStyle: "short",
});
const quantityFormatter = new Intl.NumberFormat("ar-DZ", {
  maximumFractionDigits: 2,
});

export async function RecentMovementsCard() {
  const movements = await prisma.stockMovement.findMany({
    orderBy: { createdAt: "desc" },
    take: 10,
    select: {
      id: true,
      type: true,
      quantity: true,
      reason: true,
      reference: true,
      createdAt: true,
      product: { select: { name: true, unit: true } },
    },
  });

  return (
    <Card className="rounded-2xl border-slate-200 bg-white shadow-[var(--shadow-card)]">
      <CardHeader className="border-b border-slate-100 px-5 py-4 sm:px-6">
        <CardTitle className="text-base font-semibold text-slate-900">
          آخر حركات المخزون
        </CardTitle>
        <p className="text-xs text-slate-500">
          أحدث عمليات الاستلام والصرف المسجلة على المنتجات.
        </p>
      </CardHeader>
      <CardContent className="px-0 pb-1">
        <Table className="min-w-[700px]">
          <TableHeader>
            <TableRow className="border-slate-100 bg-slate-50/70 hover:bg-slate-50/70">
              <TableHead className="px-5 text-xs font-semibold text-slate-500 sm:px-6">التاريخ</TableHead>
              <TableHead className="text-xs font-semibold text-slate-500">المنتج</TableHead>
              <TableHead className="text-xs font-semibold text-slate-500">النوع</TableHead>
              <TableHead className="text-xs font-semibold text-slate-500">الكمية</TableHead>
              <TableHead className="pe-5 text-xs font-semibold text-slate-500 sm:pe-6">السبب / المرجع</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {movements.length === 0 ? (
              <TableRow className="border-slate-100 hover:bg-transparent">
                <TableCell colSpan={5} className="py-10 text-center text-sm text-slate-500">
                  لا توجد حركات بعد
                </TableCell>
              </TableRow>
            ) : (
              movements.map((m) => {
                const isIn = m.type === "IN";
                const isAdjustment = m.reason?.startsWith("تسوية جرد -") ?? false;
                return (
                  <TableRow key={m.id} className="border-slate-100 text-slate-700 hover:bg-slate-50/80">
                    <TableCell className="whitespace-nowrap px-5 text-xs text-slate-500 sm:px-6">
                      {dateFormatter.format(m.createdAt)}
                    </TableCell>
                    <TableCell className="font-medium text-slate-900">{m.product.name}</TableCell>
                    <TableCell>
                      <Badge
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium hover:bg-inherit ${
                          isAdjustment
                            ? "border-sky-200 bg-sky-50 text-sky-700"
                            : isIn
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {isAdjustment
                          ? `تسوية · ${isIn ? "استلام" : "صرف"}`
                          : isIn
                            ? "استلام"
                            : "صرف"}
                      </Badge>
                    </TableCell>
                    <TableCell className={`whitespace-nowrap font-medium tabular-nums ${
                      isIn ? "text-emerald-700" : "text-amber-800"
                    }`}>
                      {isIn ? "+" : "-"}
                      {quantityFormatter.format(m.quantity)} {m.product.unit}
                    </TableCell>
                    <TableCell className="pe-5 text-sm text-slate-500 sm:pe-6">
                      {[m.reason, m.reference].filter(Boolean).join(" · ") || "—"}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
