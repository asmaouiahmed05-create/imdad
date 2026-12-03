import "server-only";
import { prisma } from "@/lib/db";
import { calculateAvailableQuantity } from "@/lib/sales-order-operations";

export async function getAvailableProductionMaterialQuantities(
  productIds: readonly string[],
) {
  const ids = [...new Set(productIds)];
  if (ids.length === 0) return new Map<string, number>();

  const [products, reservations] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, quantity: true },
    }),
    prisma.customerOrderReservation.groupBy({
      by: ["productId"],
      where: { productId: { in: ids }, releasedAt: null },
      _sum: { quantity: true },
    }),
  ]);
  const reservedByProduct = new Map(
    reservations.map((reservation) => [
      reservation.productId,
      reservation._sum.quantity ?? 0,
    ]),
  );

  return new Map(
    products.map((product) => [
      product.id,
      Math.max(
        0,
        calculateAvailableQuantity(
          product.quantity,
          reservedByProduct.get(product.id) ?? 0,
        ) ?? 0,
      ),
    ]),
  );
}

export async function getReleasedProductionBomOptions() {
  const boms = await prisma.billOfMaterials.findMany({
    where: { status: "RELEASED" },
    include: {
      components: {
        orderBy: { materialName: "asc" },
      },
    },
    orderBy: [{ finishedProductName: "asc" }, { revision: "desc" }],
  });
  const availableByProduct =
    await getAvailableProductionMaterialQuantities(
      boms.flatMap((bom) =>
        bom.components.map((component) => component.materialProductId),
      ),
    );

  return boms.map((bom) => ({
    id: bom.id,
    revision: bom.revision,
    finishedProductId: bom.finishedProductId,
    finishedProductName: bom.finishedProductName,
    finishedProductSku: bom.finishedProductSku,
    finishedProductUnit: bom.finishedProductUnit,
    components: bom.components.map((component) => ({
      materialProductId: component.materialProductId,
      materialName: component.materialName,
      materialSku: component.materialSku,
      unit: component.unit,
      quantityPerUnit: component.quantityPerUnit.toString(),
      availableQuantity: availableByProduct.get(component.materialProductId) ?? 0,
    })),
  }));
}
