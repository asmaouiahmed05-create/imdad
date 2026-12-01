"use client";

import { createAuthClient } from "better-auth/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const authClient = createAuthClient();

export function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState(false);
  const { data: session, isPending } = authClient.useSession();
  if (isPending || !session) return null;

  async function signOut() {
    setError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(true);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError(true);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="h-10 border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-50 hover:text-slate-950"
        onClick={signOut}
      >
        تسجيل الخروج
      </Button>
      {error ? (
        <Alert variant="destructive" className="px-3 py-1 text-xs">
          تعذّر تسجيل الخروج. حاول مرة أخرى.
        </Alert>
      ) : null}
    </>
  );
}
