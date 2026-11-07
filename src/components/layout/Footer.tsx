import type { Category } from "@/types/catalog";
import { storeConfig } from "@/config/store";
import { CategoryMenu } from "./CategoryMenu";

export function Footer({ categories }: { categories: Category[] }) {
  return (
    <footer className="mt-24 border-t border-border bg-secondary">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
        <div>
          <p className="font-display text-2xl">{storeConfig.name}</p>
          <p className="mt-2 text-sm text-muted-foreground">{storeConfig.tagline}</p>
        </div>
        <div>
          <p className="mb-4 text-xs uppercase tracking-widest text-muted-foreground">Categorias</p>
          <CategoryMenu categories={categories} vertical />
        </div>
        <div className="text-sm text-muted-foreground">
          <p className="mb-4 text-xs uppercase tracking-widest">Atendimento</p>
          <a href={`mailto:${storeConfig.email}`} className="break-all hover:text-foreground">{storeConfig.email}</a>
          <p className="mt-4 text-xs">Institucional, políticas e contato: em breve.</p>
        </div>
      </div>
      <p className="border-t border-border py-4 text-center text-[11px] text-muted-foreground">
        © {new Date().getFullYear()} {storeConfig.name} · Versão demonstrativa · Produtos e imagens fictícios
      </p>
    </footer>
  );
}
