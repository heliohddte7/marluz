import { Link } from "@tanstack/react-router";
import type { Category } from "@/types/catalog";

export function CategoryCard({ category }: { category: Category }) {
  return (
    <Link
      to="/categoria/$slug"
      params={{ slug: category.slug }}
      className="group flex aspect-square flex-col justify-end bg-secondary p-5 transition-colors hover:bg-blush"
    >
      <h3 className="text-2xl md:text-3xl">{category.name}</h3>
      {category.description && <p className="mt-1 text-xs text-muted-foreground">{category.description}</p>}
      <span className="mt-3 text-xs uppercase tracking-widest">Ver peças →</span>
    </Link>
  );
}
