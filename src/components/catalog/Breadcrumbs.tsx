import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export interface Crumb { label: string; link?: ReactNode }

// Cada item pode trazer um <Link> pronto (tipado) ou só texto (item atual).
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Navegação estrutural" className="text-xs uppercase tracking-wider text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-2">
        <li><Link to="/" className="hover:text-foreground">Início</Link></li>
        {items.map((c, i) => (
          <li key={i} className="flex items-center gap-2">
            <span aria-hidden>/</span>
            {c.link ?? <span className="text-foreground">{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
