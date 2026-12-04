import { notFound } from "next/navigation";
import { DeliveryRunDetail } from "@/components/distribution/DeliveryRunDetail";
import { getAuthenticatedPrincipal } from "@/lib/authz";
import { hasPermission } from "@/lib/authorization";
import { prisma } from "@/lib/db";
import { deliveryDayRange } from "@/lib/delivery-state";

export default async function DeliveryRunDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [principal, run] = await Promise.all([
    getAuthenticatedPrincipal(),
    prisma.deliveryRun.findUnique({
      where: { id },
      include: {
        driver: { select: { name: true, phone: true } },
        vehicle: { select: { plate: true, label: true, maxStops: true } },
        shipments: {
          select: {
            id: true,
            reference: true,
            status: true,
            customerName: true,
            address: true,
            region: true,
            expectedDeliveryAt: true,
            order: { select: { id: true, orderNumber: true } },
          },
          orderBy: [{ expectedDeliveryAt: "asc" }, { createdAt: "asc" }],
        },
      },
    }),
  ]);
  if (!run) notFound();

  const canManage =
    !!principal && hasPermission(principal.role, "distribution.manage");
  const runDay = deliveryDayRange(run.scheduledAt);
  const eligibleShipments =
    canManage && run.status === "PLANNED"
      ? await prisma.deliveryShipment.findMany({
          where: {
            status: "READY_FOR_DISPATCH",
            runId: null,
            region: { equals: run.region, mode: "insensitive" },
            expectedDeliveryAt: {
              gte: runDay.start,
              lt: runDay.end,
            },
          },
          select: {
            id: true,
            reference: true,
            customerName: true,
            address: true,
            expectedDeliveryAt: true,
            order: { select: { id: true, orderNumber: true } },
          },
          orderBy: [{ expectedDeliveryAt: "asc" }, { createdAt: "asc" }],
          take: 200,
        })
      : [];

  return (
    <DeliveryRunDetail
      run={run}
      eligibleShipments={eligibleShipments}
      canManage={canManage}
    />
  );
}
