import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Heart, RefreshCw } from "lucide-react";
import { useMemo } from "react";
import { catalog } from "@/lib/catalog";
import { storeConfig } from "@/config/store";
import { useFavorites } from "@/hooks/useFavorites";
import { ProductGrid } from "@/components/catalog/ProductGrid";

export const Route = createFileRoute("/favoritos")({
  head: () => ({
    meta: [
      { title: "Favoritos — Mar Luz" },
      { name: "description", content: "Suas peças favoritas salvas na Mar Luz." },
      { property: "og:title", content: "Favoritos — Mar Luz" },
      { property: "og:description", content: "Suas peças favoritas salvas na Mar Luz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FavoritosPage,
});

function FavoritosPage() {
  const { items, hydrated, remove } = useFavorites();
  const productIds = useMemo(() => items.map((i) => i.productId).sort(), [items]);

  const query = useQuery({
    queryKey: ["favorites-catalog", storeConfig.catalogSource, productIds],
    queryFn: () => catalog.getProductsByIds(productIds),
    enabled: hydrated && productIds.length > 0,
    retry: false,
    staleTime: 0,
  });

  const products = query.data ?? [];
  const foundIds = useMemo(() => new Set(products.map((p) => p.id)), [products]);
  const unavailableIds = useMemo(
    () => (query.isSuccess ? items.filter((i) => !foundIds.has(i.productId)).map((i) => i.productId) : []),
    [items, foundIds, query.isSuccess],
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
      <h1 className="text-4xl md:text-5xl">Favoritos</h1>

      {!hydrated ? (
        <p className="py-16 text-sm text-muted-foreground">Carregando seus favoritos…</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <Heart className="h-10 w-10 text-muted-foreground/60" />
          <p className="mt-4 font-display text-2xl">Nenhum favorito salvo</p>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Toque no coração das peças que você gostar para encontrá-las com facilidade depois.
          </p>
          <Link
            to="/produtos"
            search={{ q: undefined, categoria: undefined, ordem: undefined }}
            className="mt-6 bg-primary px-6 py-3 text-xs uppercase tracking-widest text-primary-foreground transition-opacity hover:opacity-90"
          >
            Explorar catálogo
          </Link>
        </div>
      ) : query.isError ? (
        <div role="alert" className="mt-8 border border-border bg-secondary/40 p-6 text-sm">
          <p className="font-medium">Não foi possível carregar seus favoritos agora.</p>
          <p className="mt-1 text-muted-foreground">Sua lista foi preservada neste navegador.</p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-4 inline-flex items-center gap-2 border border-border px-4 py-2 text-xs uppercase tracking-wider hover:border-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tentar novamente
          </button>
        </div>
      ) : query.isPending ? (
        <p className="py-16 text-sm text-muted-foreground">Carregando peças favoritas…</p>
      ) : (
        <div className="mt-8 space-y-8">
          {products.length > 0 && <ProductGrid products={products} />}
          {unavailableIds.length > 0 && (
            <div className="border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
              <p>
                {unavailableIds.length === 1
                  ? "1 peça salva não está mais disponível no catálogo."
                  : `${unavailableIds.length} peças salvas não estão mais disponíveis no catálogo.`}
              </p>
              <button
                type="button"
                onClick={() => unavailableIds.forEach((id) => remove(id))}
                className="mt-2 text-xs uppercase tracking-wider text-foreground underline underline-offset-4"
              >
                Limpar indisponíveis
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}