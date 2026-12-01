import * as React from "react";
import { cn } from "cn";

type SwitchProps = Omit<React.ComponentProps<"input">, "type"> & {
  label: string;
  description?: string;
};

function Switch({
  className,
  id,
  label,
  description,
  ...props
}: SwitchProps) {
  const generatedId = React.useId();
  const controlId = id ?? generatedId;

  return (
    <label
      htmlFor={controlId}
      className="flex w-fit cursor-pointer items-center gap-3"
    >
      <input
        {...props}
        id={controlId}
        type="checkbox"
        role="switch"
        className={cn(
          "peer sr-only",
          className,
        )}
      />
      <span
        aria-hidden="true"
        className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition-colors peer-checked:bg-primary peer-focus-visible:outline-none peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 after:absolute after:start-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5"
      />
      <span className="grid gap-0.5 text-start">
        <span className="text-sm font-medium text-foreground">{label}</span>
        {description && (
          <span className="text-xs leading-5 text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}

export { Switch };
