import type { ProductWithVariants } from "@/types/catalog";
import { ProductCard } from "./ProductCard";

export function ProductGrid({ products }: { products: ProductWithVariants[] }) {
  if (!products.length) return <p className="py-16 text-center text-muted-foreground">Nenhum produto encontrado.</p>;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => <ProductCard key={p.id} product={p} />)}
    </div>
  );
}
