import { Link } from "@tanstack/react-router";
import { AlertTriangle, RefreshCw, Trash2 } from "lucide-react";
import type { ResolvedCartLine } from "@/lib/shop/availability";
import { fromCents } from "@/lib/shop/pricing";
import { formatPrice } from "@/lib/format";
import { ProductImage } from "@/components/catalog/ProductImage";
import { QuantityStepper } from "./QuantityStepper";

interface CartLineProps {
  line: ResolvedCartLine;
  onSetQuantity: (variantId: string, quantity: number, maxAvailable?: number) => void;
  onRemove: (variantId: string) => void;
  onRetry: () => void;
}

export function CartLine({ line, onSetQuantity, onRemove, onRetry }: CartLineProps) {
  const { item, status, product, variant, price, requestedQuantity, available, subtotalCents } = line;
  const title = product?.name ?? "Produto indisponível";
  const unitText = price ? formatPrice(fromCents(price.unitCents)) : "—";
  const compareText = price?.compareAtCents ? formatPrice(fromCents(price.compareAtCents)) : null;

  return (
    <article className="flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-start">
      <div className="w-24 shrink-0 sm:w-28">
        {product ? (
          <Link to="/produto/$slug" params={{ slug: product.slug }} className="block">
            <ProductImage image={product.images[0]} />
          </Link>
        ) : (
          <ProductImage image={undefined} />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            {product ? (
              <Link to="/produto/$slug" params={{ slug: product.slug }} className="font-display text-xl leading-snug hover:underline">
                {title}
              </Link>
            ) : (
              <p className="font-display text-xl leading-snug text-muted-foreground">{title}</p>
            )}
            {variant && (
              <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">
                {variant.color} · Tam. {variant.size} · SKU {variant.sku}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.variantId)}
            aria-label={`Remover ${title} do carrinho`}
            className="text-muted-foreground transition-colors hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {price && (
          <div className="flex items-baseline gap-2 text-sm">
            <span className="font-medium">{unitText}</span>
            {compareText && <span className="text-xs text-muted-foreground line-through">{compareText}</span>}
            <span className="text-xs text-muted-foreground">cada</span>
          </div>
        )}

        {status === "ok" && available !== null && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <QuantityStepper
              value={requestedQuantity}
              min={1}
              max={available}
              label={`Quantidade de ${title}`}
              onChange={(next) => onSetQuantity(item.variantId, next, available)}
            />
            <p className="text-sm font-medium">{formatPrice(fromCents(subtotalCents))}</p>
          </div>
        )}

        {status === "insufficient" && available !== null && (
          <div role="alert" className="mt-2 space-y-2 border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <p className="flex items-center gap-2 font-medium text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Estoque insuficiente — Solicitado: {requestedQuantity} · Disponível: {available}
            </p>
            <p className="text-xs text-muted-foreground">
              Este item não entra no subtotal apto à compra até que a quantidade seja ajustada.
            </p>
            <button
              type="button"
              onClick={() => onSetQuantity(item.variantId, available, available)}
              className="border border-primary bg-primary px-3 py-1.5 text-xs uppercase tracking-wider text-primary-foreground transition-opacity hover:opacity-90"
            >
              Ajustar para {available}
            </button>
          </div>
        )}

        {status === "out_of_stock" && (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Variante esgotada no momento (solicitado: {requestedQuantity}). Remova para continuar.
          </p>
        )}

        {status === "unavailable" && (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Produto ou variante indisponível no catálogo (solicitado: {requestedQuantity}).
          </p>
        )}

        {status === "invalid_price" && (
          <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Preço indisponível para esta variante no momento.
          </p>
        )}

        {status === "verification_failed" && (
          <div role="alert" className="mt-2 space-y-2 border border-border bg-secondary/40 p-3 text-sm">
            <p className="font-medium">Não foi possível verificar a disponibilidade agora.</p>
            <p className="text-xs text-muted-foreground">
              Quantidade solicitada preservada: {requestedQuantity}. O item não foi removido.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 border border-border px-3 py-1.5 text-xs uppercase tracking-wider hover:border-primary"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </button>
          </div>
        )}
      </div>
    </article>
  );
}