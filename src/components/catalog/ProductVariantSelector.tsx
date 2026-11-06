import type { Product, ProductVariant } from "@/types/catalog";
import { getVariantStockStatus, stockStatusLabel } from "@/lib/stock";
import { cn } from "@/lib/utils";

interface Props {
  product: Product;
  variants: ProductVariant[];
  color: string;
  size: string | null;
  onColor: (c: string) => void;
  onSize: (s: string) => void;
}

export function ProductVariantSelector({ product, variants, color, size, onColor, onSize }: Props) {
  const active = variants.filter((v) => v.status === "active");
  const colors = [...new Map(active.map((v) => [v.color, v.colorHex])).entries()];
  const sizes = active.filter((v) => v.color === color);
  const selected = sizes.find((v) => v.size === size);
  const status = selected ? getVariantStockStatus(selected, product) : null;

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs uppercase tracking-widest">Cor: <span className="text-muted-foreground">{color}</span></p>
        <div className="flex gap-2">
          {colors.map(([c, hex]) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={c === color}
              onClick={() => onColor(c)}
              className={cn("h-8 w-8 rounded-full border border-border ring-offset-2 ring-offset-background transition", c === color && "ring-2 ring-primary")}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-xs uppercase tracking-widest">Tamanho</p>
        <div className="flex flex-wrap gap-2">
          {sizes.map((v) => {
            const out = getVariantStockStatus(v, product) === "out_of_stock";
            return (
              <button
                key={v.id}
                type="button"
                disabled={out}
                aria-pressed={v.size === size}
                onClick={() => onSize(v.size)}
                className={cn(
                  "min-w-12 border border-border px-3 py-2 text-sm transition",
                  v.size === size ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary",
                  out && "cursor-not-allowed opacity-40 line-through",
                )}
              >
                {v.size}
              </button>
            );
          })}
        </div>
        {status && (
          <p className={cn("mt-3 text-sm", status === "low_stock" ? "text-accent" : status === "out_of_stock" ? "text-destructive" : "text-muted-foreground")}>
            {stockStatusLabel[status]}
            {status === "low_stock" && " — poucas unidades"}
          </p>
        )}
      </div>
    </div>
  );
}
