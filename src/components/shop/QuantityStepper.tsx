import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface QuantityStepperProps {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  label?: string;
  onChange: (next: number) => void;
  className?: string;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  disabled = false,
  label = "Quantidade",
  onChange,
  className,
}: QuantityStepperProps) {
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && (max === undefined || value < max);

  return (
    <div className={cn("inline-flex items-center border border-border", className)} role="group" aria-label={label}>
      <button
        type="button"
        disabled={!canDecrease}
        aria-label="Diminuir quantidade"
        onClick={() => canDecrease && onChange(value - 1)}
        className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <span className="min-w-10 text-center text-sm tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        disabled={!canIncrease}
        aria-label="Aumentar quantidade"
        onClick={() => canIncrease && onChange(value + 1)}
        className="flex h-10 w-10 items-center justify-center text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}