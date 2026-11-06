import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { useState } from "react";
import { catalog } from "@/lib/catalog";
import { getVariantStockStatus } from "@/lib/stock";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";
import { PriceDisplay } from "@/components/catalog/PriceDisplay";
import { ProductImage } from "@/components/catalog/ProductImage";
import { ProductVariantSelector } from "@/components/catalog/ProductVariantSelector";

export const Route = createFileRoute("/produto/$slug")({
  loader: async ({ params }) => {
    const product = await catalog.getProductBySlug(params.slug);
    if (!product) throw notFound();
    const categories = await catalog.listCategories();
    return { product, category: categories.find((c) => c.id === product.categoryId) ?? null };
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.product.name} — Maison Íris` : "Produto — Maison Íris";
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
  const [color, setColor] = useState(product.variants[0]?.color ?? "");
  const [size, setSize] = useState<string | null>(null);
  const selected = product.variants.find((v) => v.color === color && v.size === size);
  const canAdd = selected && getVariantStockStatus(selected, product) !== "out_of_stock";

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
          <div className="mt-4"><PriceDisplay price={product.price} salePrice={product.salePrice} size="lg" /></div>
          <p className="mt-6 leading-relaxed text-muted-foreground">{product.description}</p>
          <div className="mt-8">
            <ProductVariantSelector
              product={product}
              variants={product.variants}
              color={color}
              size={size}
              onColor={(c) => { setColor(c); setSize(null); }}
              onSize={setSize}
            />
          </div>
          <div className="mt-8 flex gap-3">
            <button type="button" disabled className="flex-1 cursor-not-allowed bg-primary px-6 py-4 text-xs uppercase tracking-widest text-primary-foreground opacity-60">
              {canAdd ? "Adicionar ao carrinho (demonstrativo)" : size ? "Indisponível" : "Selecione um tamanho"}
            </button>
            <button type="button" disabled aria-label="Favoritar (demonstrativo)" className="cursor-not-allowed border border-border px-4 opacity-60">
              <Heart className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Versão demonstrativa: carrinho, favoritos e compras ainda não estão ativos.</p>
          <p className="mt-6 text-xs text-muted-foreground">SKU: {selected?.sku ?? product.sku}</p>
        </div>
      </div>
    </div>
  );
}
