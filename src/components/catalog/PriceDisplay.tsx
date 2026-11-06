import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PriceDisplay({ price, salePrice, size = "sm" }: { price: number; salePrice?: number | null | undefined; size?: "sm" | "lg" }) {
  const onSale = salePrice != null && salePrice < price;
  return (
    <div className={cn("flex items-baseline gap-2", size === "lg" ? "text-2xl" : "text-sm")}>
      <span className="font-medium text-foreground">{formatPrice(onSale ? salePrice : price)}</span>
      {onSale && <span className="text-muted-foreground line-through text-[0.8em]">{formatPrice(price)}</span>}
    </div>
  );
}
