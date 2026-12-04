import type { Metadata } from "next";
import { BrandIdentity } from "@/components/BrandIdentity";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "تسجيل الدخول | PROgestic",
};

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/40 via-slate-950 to-slate-950 px-4 py-12">
      <div className="pointer-events-none absolute start-1/2 -top-32 size-80 -translate-x-1/2 rounded-full bg-sky-400/[0.06] blur-3xl" />
      <section className="relative w-full max-w-md space-y-7 rounded-3xl border border-white/[0.08] bg-slate-900/90 p-6 shadow-2xl shadow-black/30 sm:p-8">
        <BrandIdentity className="mx-auto w-full max-w-[360px]" />
        <div className="border-t border-white/[0.07] pt-6">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            تسجيل الدخول
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-400">
            سجّل الدخول باستخدام الحساب الذي أنشأه مسؤول النظام.
          </p>
        </div>
        <LoginForm />
      </section>
    </main>
  );
}
