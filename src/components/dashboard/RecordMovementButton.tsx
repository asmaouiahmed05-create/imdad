import { prisma } from "@/lib/db";
import { RecordMovementDialog } from "./RecordMovementDialog";
import { StockAdjustmentDialog } from "./StockAdjustmentDialog";

export async function RecordMovementButton() {
  const products = await prisma.product.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      sku: true,
      unit: true,
      quantity: true,
      minQuantity: true,
    },
  });
  return (
    <>
      <RecordMovementDialog products={products} />
      <StockAdjustmentDialog products={products} />
    </>
  );
}
