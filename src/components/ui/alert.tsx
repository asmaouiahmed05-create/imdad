import * as React from "react";
import { cn } from "cn";

const alertVariants = {
  info: "border-sky-200 bg-sky-50 text-sky-950",
  success: "border-emerald-200 bg-emerald-50 text-emerald-950",
  warning: "border-amber-200 bg-amber-50 text-amber-950",
  destructive: "border-rose-200 bg-rose-50 text-rose-950",
} as const;

function Alert({
  className,
  variant = "info",
  role,
  ...props
}: React.ComponentProps<"div"> & {
  variant?: keyof typeof alertVariants;
}) {
  return (
    <div
      data-slot="alert"
      data-variant={variant}
      role={role ?? (variant === "destructive" ? "alert" : "status")}
      className={cn(
        "rounded-xl border px-4 py-3 text-sm leading-6",
        alertVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export { Alert };
