import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { catalog } from "@/lib/catalog";
import { storeConfig } from "@/config/store";
import { getAvailable, getVariantStockStatus } from "@/lib/stock";
import { fromCents, resolveUnitPrice } from "@/lib/shop/pricing";
import { useCart } from "@/hooks/useCart";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { PriceDisplay } from "@/components/catalog/PriceDisplay";
import { ProductImage } from "@/components/catalog/ProductImage";
import { ProductVariantSelector } from "@/components/catalog/ProductVariantSelector";
import { FavoriteButton } from "@/components/shop/FavoriteButton";
import { QuantityStepper } from "@/components/shop/QuantityStepper";

export const Route = createFileRoute("/produto/$slug")({
  loader: async ({ params }) => {
    const product = await catalog.getProductBySlug(params.slug);
    if (!product) throw notFound();
    const categories = await catalog.listCategories();
    return { product, category: categories.find((c) => c.id === product.categoryId) ?? null };
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.product.name} — Mar Luz` : "Produto — Mar Luz";
    const d = loaderData?.product.description ?? "Peça de moda íntima feminina.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }, { property: "og:type", content: "product" }] };
  },
  component: ProdutoPage,
  errorComponent: () => <p className="p-10 text-center">Não foi possível carregar o produto.</p>,
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <p className="text-2xl">Produto não encontrado.</p>
      <Link to="/produtos" search={{ q: undefined, categoria: undefined, ordem: undefined }} className="mt-4 inline-block underline">Ver todos os produtos</Link>
    </div>
  ),
});

function ProdutoPage() {
  const { product, category } = Route.useLoaderData();
  const { addItem, getVariantQuantity } = useCart();
  const activeVariants = product.variants.filter((v) => v.status === "active");
  const [color, setColor] = useState(activeVariants[0]?.color ?? "");
  const [size, setSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  const selected = activeVariants.find((v) => v.color === color && v.size === size);
  const available = selected ? Math.max(0, getAvailable(selected)) : 0;
  const inCart = selected ? getVariantQuantity(selected.id) : 0;
  const remaining = Math.max(0, available - inCart);
  const resolvedPrice = resolveUnitPrice(product, selected);
  const canAdd = Boolean(selected && getVariantStockStatus(selected, product) !== "out_of_stock" && resolvedPrice);

  const displayPrice = resolvedPrice ? fromCents(resolvedPrice.compareAtCents ?? resolvedPrice.unitCents) : product.price;
  const displaySale = resolvedPrice?.compareAtCents ? fromCents(resolvedPrice.unitCents) : null;

  function handleAddToCart() {
    if (!selected || !canAdd) return;
    const res = addItem({
      productId: product.id,
      variantId: selected.id,
      quantity,
      maxAvailable: available,
    });
    if (res.status === "added") {
      toast.success("Adicionado ao carrinho", {
        description: `${product.name} (${selected.color}, ${selected.size}) × ${res.addedQuantity}`,
      });
      setQuantity(1);
    } else if (res.status === "clamped") {
      toast(`Adicionamos ${res.addedQuantity} ${res.addedQuantity === 1 ? "unidade" : "unidades"}`, {
        description: `Só há ${res.available} disponíveis para esta combinação.`,
      });
      setQuantity(1);
    } else if (res.status === "limit_reached") {
      toast.error(`Você já atingiu o limite disponível (${res.available}) para esta combinação.`);
    } else if (res.status === "out_of_stock") {
      toast.error("Esta variante está esgotada no momento.");
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <Breadcrumbs
        items={[
          ...(category ? [{ label: category.name, link: <Link to="/categoria/$slug" params={{ slug: category.slug }} className="hover:text-foreground">{category.name}</Link> }] : []),
          { label: product.name },
        ]}
      />
      <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-16">
        <div className="grid gap-3">
          {product.images.map((img, i) => <ProductImage key={i} image={img} />)}
        </div>
        <div className="md:sticky md:top-40 md:self-start">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">{product.brand}</p>
          <h1 className="mt-2 text-5xl leading-tight">{product.name}</h1>
          <div className="mt-4"><PriceDisplay price={displayPrice} salePrice={displaySale} size="lg" /></div>
          <p className="mt-6 leading-relaxed text-muted-foreground">{product.description}</p>
          <div className="mt-8">
            <ProductVariantSelector
              product={product}
              variants={product.variants}
              color={color}
              size={size}
              onColor={(c) => { setColor(c); setSize(null); setQuantity(1); }}
              onSize={(s) => { setSize(s); setQuantity(1); }}
            />
          </div>
          {canAdd && (
            <div className="mt-6 flex items-center gap-4">
              <QuantityStepper
                value={quantity}
                min={1}
                max={Math.max(1, remaining)}
                disabled={remaining <= 0}
                label="Quantidade para adicionar"
                onChange={setQuantity}
              />
              <span className="text-xs text-muted-foreground">
                {remaining > 0
                  ? `${available} ${available === 1 ? "disponível" : "disponíveis"}${inCart > 0 ? ` (${inCart} no carrinho)` : ""}`
                  : `Todas as ${available} unidades já estão no carrinho`}
              </span>
            </div>
          )}
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              disabled={!canAdd || remaining <= 0}
              onClick={handleAddToCart}
              className="flex-1 bg-primary px-6 py-4 text-xs uppercase tracking-widest text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {!size
                ? "Selecione um tamanho"
                : !canAdd
                  ? "Indisponível"
                  : remaining <= 0
                    ? "Limite no carrinho"
                    : "Adicionar ao carrinho"}
            </button>
            <FavoriteButton productId={product.id} productName={product.name} variant="outline" />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {storeConfig.catalogSource === "demo"
              ? "Loja demonstrativa: o carrinho não reserva estoque nem realiza compras reais."
              : "Adicionar ao carrinho não reserva a peça nem garante preço até a finalização futura."}
          </p>
          <p className="mt-6 text-xs text-muted-foreground">SKU: {selected?.sku ?? product.sku}</p>
        </div>
      </div>
    </div>
  );
}
