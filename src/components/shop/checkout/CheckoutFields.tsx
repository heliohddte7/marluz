import type { InputHTMLAttributes, ReactNode } from "react";

export function Field({
  id, label, error, hint, children,
}: { id: string; label: string; error?: string | undefined; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-xs uppercase tracking-widest text-muted-foreground">{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function TextInput({ invalid, id, ...props }: InputHTMLAttributes<HTMLInputElement> & { id: string; invalid?: boolean }) {
  return (
    <input
      id={id}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? `${id}-error` : undefined}
      className={`w-full border bg-background px-3 py-3 text-sm outline-hidden focus:border-foreground ${invalid ? "border-destructive" : "border-border"}`}
      {...props}
    />
  );
}

const STEPS = ["Contato", "Endereço", "Entrega", "Revisão"] as const;

export function CheckoutSteps({ current, onGo, maxReached }: { current: number; maxReached: number; onGo: (i: number) => void }) {
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Etapas do checkout">
      {STEPS.map((label, i) => {
        const done = i < current;
        const reachable = i <= maxReached && i !== current;
        return (
          <li key={label} className="min-w-0">
            <button
              type="button"
              disabled={!reachable}
              onClick={() => onGo(i)}
              aria-current={i === current ? "step" : undefined}
              className={`w-full border-t-2 pt-2 text-left text-[11px] uppercase tracking-widest disabled:cursor-default ${
                i === current ? "border-foreground text-foreground" : done ? "border-primary text-foreground" : "border-border text-muted-foreground"
              }`}
            >
              <span className="block tabular-nums">{i + 1}</span>
              <span className="block truncate">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
