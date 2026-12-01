import { useId } from "react";
import { Check } from "lucide-react";
import { cn } from "@/shared/lib/utils";

export type ChoiceOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
};

type ChoiceGroupProps<T extends string> = {
  label: string;
  description?: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly ChoiceOption<T>[];
  disabled?: boolean;
  presentation?: "cards" | "pills";
  cardColumns?: 2 | 3;
  className?: string;
};

export function ChoiceGroup<T extends string>({
  label,
  description,
  value,
  onValueChange,
  options,
  disabled = false,
  presentation = "pills",
  cardColumns = 3,
  className,
}: ChoiceGroupProps<T>) {
  const name = useId();

  return (
    <fieldset disabled={disabled} className={cn("space-y-3", className)}>
      <legend className="text-sm font-semibold leading-none">{label}</legend>
      {description ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      <div
        className={cn(
          presentation === "cards"
            ? cn(
                "grid gap-2",
                cardColumns === 2 ? "sm:grid-cols-2" : "lg:grid-cols-3",
              )
            : "flex flex-wrap gap-2",
        )}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              className={cn(
                "relative cursor-pointer transition-colors has-[:focus-visible]:outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2",
                presentation === "cards"
                  ? "flex min-h-20 items-start gap-3 rounded-lg border bg-background p-3 hover:bg-muted/50"
                  : "inline-flex min-h-9 max-sm:min-h-11 items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm hover:bg-muted/50",
                disabled && "cursor-not-allowed",
                selected &&
                  "border-primary bg-primary/5 text-foreground shadow-xs dark:bg-primary/10",
              )}
            >
              <input
                className="sr-only"
                type="radio"
                name={name}
                value={option.value}
                checked={selected}
                onChange={() => onValueChange(option.value)}
              />
              <span className="min-w-0 flex-1">
                <span className="block break-keep font-medium leading-snug">{option.label}</span>
                {option.description ? (
                  <span className="mt-1 block break-keep text-xs leading-relaxed text-muted-foreground">
                    {option.description}
                  </span>
                ) : null}
              </span>
              {selected ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
                    presentation === "pills" && "size-4",
                  )}
                >
                  <Check className="size-3" strokeWidth={3} />
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
