import { Link } from "@tanstack/react-router";
import { Heart, Menu, ShoppingBag, X } from "lucide-react";
import { useState } from "react";
import type { Category } from "@/types/catalog";
import { storeConfig } from "@/config/store";
import { CategoryMenu } from "./CategoryMenu";
import { SearchBar } from "./SearchBar";

export function Header({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const demoIcon = "relative opacity-60 cursor-not-allowed";
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur">
      <div className="bg-secondary py-1.5 text-center text-[11px] uppercase tracking-widest text-secondary-foreground">
        Loja demonstrativa — compras desativadas
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
        <button className="md:hidden" aria-label="Abrir menu" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
        <Link to="/" className="font-display text-2xl tracking-wide md:text-3xl">{storeConfig.name}</Link>
        <div className="hidden w-56 md:block"><SearchBar /></div>
        <div className="flex items-center gap-4">
          <span className={demoIcon} title="Favoritos — em breve (demonstrativo)" aria-label="Favoritos (indisponível)"><Heart className="h-5 w-5" /></span>
          <span className={demoIcon} title="Carrinho — em breve (demonstrativo)" aria-label="Carrinho (indisponível)"><ShoppingBag className="h-5 w-5" /></span>
        </div>
      </div>
      <div className="mx-auto hidden max-w-7xl justify-center px-8 pb-4 md:flex">
        <CategoryMenu categories={categories} />
      </div>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-4/5 max-w-xs space-y-8 bg-background p-6 animate-in slide-in-from-left">
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl">{storeConfig.name}</span>
              <button aria-label="Fechar menu" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <SearchBar onDone={() => setOpen(false)} />
            <CategoryMenu categories={categories} vertical onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </header>
  );
}
