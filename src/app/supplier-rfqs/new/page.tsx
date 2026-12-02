import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, FilePlus2 } from "lucide-react";
import { SourcingRequestForm } from "@/components/purchasing/SourcingRequestForm";
import { prisma } from "@/lib/db";
import { requirePagePermission } from "@/lib/authz";

export default async function NewSupplierRfqPage() {
  await requirePagePermission("supplier.manage");
  await connection();
  const [suppliers, products] = await Promise.all([
    prisma.supplier.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.product.findMany({
      select: { id: true, name: true, sku: true, unit: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-5 p-4 sm:p-6 lg:p-8">
      <Link
        href="/supplier-rfqs"
        className="inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white"
      >
        <ArrowRight aria-hidden="true" className="size-4" />
        العودة إلى طلبات عروض الأسعار
      </Link>
      <section className="rounded-2xl border border-white/[0.08] bg-slate-900/75 p-5 sm:p-7">
        <div className="mb-6 flex items-start gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-sky-400/20 bg-sky-400/[0.08] text-sky-300">
            <FilePlus2 aria-hidden="true" className="size-5" />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold tracking-[0.14em] text-sky-300">
              بدء دورة توريد
            </p>
            <h1 className="text-xl font-semibold text-white sm:text-2xl">
              طلب تسعير للموردين
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              حدّد المنتجات والكميات، ثم اختر الموردين النشطين. ينشأ سجل مستقل
              لكل مورد ضمن طلب واحد وعملة مقارنة موحدة.
            </p>
          </div>
        </div>
        <SourcingRequestForm suppliers={suppliers} products={products} />
      </section>
    </main>
  );
}
