import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  iconClassName,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  iconClassName?: string;
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        "flex min-h-44 flex-col items-center justify-center px-6 py-10 text-center",
        className,
      )}
    >
      {Icon && (
        <span
          className={cn(
            "grid size-11 place-items-center rounded-2xl border border-primary/15 bg-primary/5 text-primary",
            iconClassName,
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
      <h3 className="mt-4 text-sm font-semibold text-foreground">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export { EmptyState };
