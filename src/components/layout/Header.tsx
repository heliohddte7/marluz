import { Link } from "@tanstack/react-router";
import { Heart, Menu, ShoppingBag, X } from "lucide-react";
import { useState } from "react";
import type { Category } from "@/types/catalog";
import { storeConfig } from "@/config/store";
import { useCart } from "@/hooks/useCart";
import { useFavorites } from "@/hooks/useFavorites";
import { CategoryMenu } from "./CategoryMenu";
import { SearchBar } from "./SearchBar";

export function Header({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const cart = useCart();
  const favorites = useFavorites();
  const cartCount = cart.hydrated ? cart.itemCount : 0;
  const favCount = favorites.hydrated ? favorites.count : 0;
  return (
    <>
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      {storeConfig.catalogSource === "demo" && (
        <div className="bg-secondary py-1.5 text-center text-[11px] uppercase tracking-widest text-secondary-foreground">
          Loja demonstrativa — compras desativadas
        </div>
      )}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
        <button className="md:hidden" aria-label="Abrir menu" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
        <Link to="/" className="font-display text-2xl tracking-wide md:text-3xl">{storeConfig.name}</Link>
        <div className="hidden w-56 md:block"><SearchBar /></div>
        <div className="flex items-center gap-4">
          <Link
            to="/favoritos"
            aria-label={favCount > 0 ? `Favoritos, ${favCount} ${favCount === 1 ? "item" : "itens"}` : "Favoritos"}
            className="relative p-1 transition-opacity hover:opacity-75"
          >
            <Heart className="h-5 w-5" />
            {favCount > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-medium text-accent-foreground tabular-nums">
                {favCount}
              </span>
            )}
          </Link>
          <Link
            to="/carrinho"
            aria-label={cartCount > 0 ? `Carrinho, ${cartCount} ${cartCount === 1 ? "item" : "itens"}` : "Carrinho"}
            className="relative p-1 transition-opacity hover:opacity-75"
          >
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground tabular-nums">
                {cartCount}
              </span>
            )}
          </Link>
        </div>
      </div>
      <div className="mx-auto hidden max-w-7xl justify-center px-8 pb-4 md:flex">
        <CategoryMenu categories={categories} />
      </div>
    </header>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-4/5 max-w-xs space-y-8 overflow-y-auto bg-background p-6 text-foreground animate-in slide-in-from-left">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl">{storeConfig.name}</span>
              <button aria-label="Fechar menu" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <SearchBar onDone={() => setOpen(false)} />
            <CategoryMenu categories={categories} vertical onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
