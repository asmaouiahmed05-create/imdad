import { notFound } from "next/navigation";
import { SalesOrderDetail } from "@/components/sales/SalesOrderDetail";
import { hasPermission } from "@/lib/authorization";
import { requirePagePermission } from "@/lib/authz";
import { prisma } from "@/lib/db";
import { calculateAvailableQuantity } from "@/lib/sales-order-operations";

export default async function SalesOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const principal = await requirePagePermission("sales.read");
  const { id } = await params;
  const order = await prisma.customerOrder.findUnique({
    where: { id },
    include: {
      customer: true,
      createdBy: { select: { name: true } },
      lines: { include: { reservations: true } },
      movements: {
        include: { product: { select: { name: true, sku: true } } },
        orderBy: { createdAt: "asc" },
      },
      shipment: {
        include: {
          run: { select: { id: true, runNumber: true, status: true } },
          events: {
            include: {
              actor: { select: { name: true } },
              run: { select: { runNumber: true } },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          },
        },
      },
    },
  });
  if (!order) notFound();

  const productIds = order.lines.map((line) => line.productId);
  const [products, activeReservations] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, quantity: true },
    }),
    productIds.length
      ? prisma.customerOrderReservation.groupBy({
          by: ["productId"],
          where: { productId: { in: productIds }, releasedAt: null },
          _sum: { quantity: true },
        })
      : Promise.resolve([]),
  ]);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const reservedByProduct = new Map(
    activeReservations.map((reservation) => [
      reservation.productId,
      reservation._sum.quantity ?? 0,
    ]),
  );
  const availableByProduct = new Map(
    order.lines.map((line) => {
      const product = productsById.get(line.productId);
      return [
        line.productId,
        product
          ? Math.max(
              0,
              calculateAvailableQuantity(
                product.quantity,
                reservedByProduct.get(line.productId) ?? 0,
              ) ?? 0,
            )
          : 0,
      ] as const;
    }),
  );

  return (
    <SalesOrderDetail
      order={order}
      canManage={hasPermission(principal.role, "sales.order.manage")}
      canReadDelivery={hasPermission(principal.role, "distribution.read")}
      canManageDelivery={hasPermission(principal.role, "distribution.manage")}
      canManageCustomer={hasPermission(principal.role, "sales.customer.manage")}
      availableByProduct={availableByProduct}
    />
  );
}
