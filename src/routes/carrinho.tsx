import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ShoppingBag } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import { catalog } from "@/lib/catalog";
import { storeConfig } from "@/config/store";
import { formatPrice } from "@/lib/format";
import { resolveCartAvailability } from "@/lib/shop/availability";
import { fromCents } from "@/lib/shop/pricing";
import { useCart } from "@/hooks/useCart";
import { CartLine } from "@/components/shop/CartLine";

export const Route = createFileRoute("/carrinho")({
  head: () => ({
    meta: [
      { title: "Carrinho — Mar Luz" },
      { name: "description", content: "Revise as peças selecionadas no seu carrinho da Mar Luz." },
      { property: "og:title", content: "Carrinho — Mar Luz" },
      { property: "og:description", content: "Revise as peças selecionadas no seu carrinho da Mar Luz." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CarrinhoPage,
});

function CarrinhoPage() {
  const { items, hydrated, setQuantity, removeItem } = useCart();
  const productIds = useMemo(() => [...new Set(items.map((i) => i.productId))].sort(), [items]);

  const query = useQuery({
    queryKey: ["cart-catalog", storeConfig.catalogSource, productIds],
    queryFn: () => catalog.getProductsByIds(productIds),
    enabled: hydrated && productIds.length > 0,
    retry: false,
    staleTime: 0,
  });

  const summary = useMemo(
    () =>
      resolveCartAvailability(items, query.data ?? [], {
        verificationFailed: query.isError,
      }),
    [items, query.data, query.isError],
  );

  function handleSetQuantity(variantId: string, nextQty: number, maxAvailable?: number) {
    const res = setQuantity(variantId, nextQty, maxAvailable);
    if (res.status === "exceeds_available") {
      toast.error(`Só há ${res.available} ${res.available === 1 ? "unidade disponível" : "unidades disponíveis"}.`);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-8">
      <h1 className="text-4xl md:text-5xl">Carrinho</h1>
      {storeConfig.catalogSource === "demo" && (
        <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
          Modo demonstrativo — compras e reservas ainda desativadas
        </p>
      )}

      {!hydrated ? (
        <p className="py-16 text-sm text-muted-foreground">Carregando seu carrinho…</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <ShoppingBag className="h-10 w-10 text-muted-foreground/60" />
          <p className="mt-4 font-display text-2xl">Seu carrinho está vazio</p>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Explore o catálogo da {storeConfig.name} e escolha as peças que deseja levar.
          </p>
          <Link
            to="/produtos"
            search={{ q: undefined, categoria: undefined, ordem: undefined }}
            className="mt-6 bg-primary px-6 py-3 text-xs uppercase tracking-widest text-primary-foreground transition-opacity hover:opacity-90"
          >
            Ver catálogo
          </Link>
        </div>
      ) : query.isPending ? (
        <p className="py-16 text-sm text-muted-foreground">Verificando disponibilidade das peças…</p>
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px] lg:items-start">
          <section aria-label="Itens do carrinho" className="border-t border-border">
            {summary.lines.map((line) => (
              <CartLine
                key={line.item.variantId}
                line={line}
                onSetQuantity={handleSetQuantity}
                onRemove={removeItem}
                onRetry={() => void query.refetch()}
              />
            ))}
          </section>

          <aside aria-label="Resumo do carrinho" className="border border-border bg-secondary/30 p-6 lg:sticky lg:top-40">
            <h2 className="font-display text-2xl">Resumo</h2>
            <div className="mt-6 space-y-3 border-b border-border pb-4 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Itens aptos à compra</span>
                <span className="tabular-nums">{summary.eligibleItemCount}</span>
              </div>
              <div className="flex justify-between text-base font-medium">
                <span>Subtotal apto à compra</span>
                <span className="tabular-nums">{formatPrice(fromCents(summary.eligibleSubtotalCents))}</span>
              </div>
            </div>

            {summary.hasIssues && (
              <p className="mt-4 text-xs text-destructive">
                Há itens com pendência de estoque ou verificação. Eles não entram no subtotal até serem ajustados ou removidos.
              </p>
            )}

            <button
              type="button"
              disabled
              className="mt-6 w-full cursor-not-allowed bg-primary px-6 py-4 text-xs uppercase tracking-widest text-primary-foreground opacity-60"
            >
              Finalizar compra — em breve
            </button>

            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              O carrinho não reserva peças nem garante preço. A confirmação de valores e estoque será feita no checkout futuro.
            </p>

            <Link
              to="/produtos"
              search={{ q: undefined, categoria: undefined, ordem: undefined }}
              className="mt-5 block text-center text-xs uppercase tracking-widest underline underline-offset-4 hover:opacity-75"
            >
              Continuar comprando
            </Link>
          </aside>
        </div>
      )}
    </div>
  );
}