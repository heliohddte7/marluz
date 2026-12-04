import { Link } from "@tanstack/react-router";
import type { ProductWithVariants } from "@/types/catalog";
import { getAvailable } from "@/lib/stock";
import { PriceDisplay } from "./PriceDisplay";
import { ProductImage } from "./ProductImage";
import { FavoriteButton } from "@/components/shop/FavoriteButton";

export function ProductCard({ product }: { product: ProductWithVariants }) {
  const soldOut = product.variants.every((v) => getAvailable(v) <= 0);
  const onSale = product.salePrice != null && product.salePrice < product.price;
  return (
    <div className="group relative">
      <Link to="/produto/$slug" params={{ slug: product.slug }} className="block">
        <div className="relative">
          <ProductImage image={product.images[0]} className="transition-opacity duration-500 group-hover:opacity-90" />
          {(onSale || soldOut) && (
            <span className="absolute left-2 top-2 bg-primary px-2 py-0.5 text-[10px] uppercase tracking-wider text-primary-foreground">
              {soldOut ? "Esgotado" : "Oferta"}
            </span>
          )}
        </div>
        <div className="mt-3 space-y-1">
          <h3 className="text-lg leading-tight underline-offset-4 group-hover:underline">{product.name}</h3>
          <PriceDisplay price={product.price} salePrice={product.salePrice} />
        </div>
      </Link>
      <FavoriteButton
        productId={product.id}
        productName={product.name}
        className="absolute right-2 top-2"
      />
    </div>
  );
}
