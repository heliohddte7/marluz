import { Link } from "@tanstack/react-router";
import type { Category } from "@/types/catalog";
import { cn } from "@/lib/utils";

export function CategoryMenu({ categories, vertical, onNavigate }: { categories: Category[]; vertical?: boolean; onNavigate?: () => void }) {
  const cls = "text-xs uppercase tracking-widest transition-colors hover:text-accent";
  return (
    <nav aria-label="Categorias" className={cn("flex gap-8", vertical && "flex-col gap-5")}>
      <Link to="/produtos" search={{ q: undefined, categoria: undefined, ordem: undefined }} onClick={onNavigate} className={cls}>Todos</Link>
      {categories.map((c) => (
        <Link key={c.id} to="/categoria/$slug" params={{ slug: c.slug }} onClick={onNavigate} className={cls} activeProps={{ className: "text-accent" }}>
          {c.name}
        </Link>
      ))}
    </nav>
  );
}
