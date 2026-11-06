import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { catalog } from "@/lib/catalog";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";

type Ordem = "relevancia" | "menor" | "maior";
interface Search { q?: string | undefined; categoria?: string | undefined; ordem?: Ordem | undefined }

export const Route = createFileRoute("/produtos")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s["q"] === "string" && s["q"] ? s["q"] : undefined,
    categoria: typeof s["categoria"] === "string" && s["categoria"] ? s["categoria"] : undefined,
    ordem: s["ordem"] === "menor" || s["ordem"] === "maior" ? s["ordem"] : undefined,
  }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: async ({ deps }) => ({
    categories: await catalog.listCategories(),
    products: await catalog.listProducts({ search: deps["q"] }),
  }),
  head: () => ({
    meta: [
      { title: "Todos os produtos — Maison Íris" },
      { name: "description", content: "Catálogo completo de moda íntima: sutiãs, calcinhas, conjuntos e pijamas." },
      { property: "og:title", content: "Todos os produtos — Maison Íris" },
      { property: "og:description", content: "Catálogo completo de moda íntima feminina." },
    ],
  }),
  component: Produtos,
  errorComponent: () => <p className="p-10 text-center">Não foi possível carregar o catálogo.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Catálogo não encontrado.</p>,
});

const effective = (p: { price: number; salePrice?: number | null | undefined }) => p.salePrice ?? p.price;

function Produtos() {
  const { categories, products } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/produtos" });
  const cat = categories.find((c) => c.slug === search.categoria);
  let list = cat ? products.filter((p) => p.categoryId === cat.id) : products;
  if (search.ordem === "menor") list = [...list].sort((a, b) => effective(a) - effective(b));
  if (search.ordem === "maior") list = [...list].sort((a, b) => effective(b) - effective(a));

  const select = "border border-border bg-background px-3 py-2 text-sm";
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <Breadcrumbs items={[{ label: "Produtos" }]} />
      <h1 className="mt-4 text-5xl">{search.q ? `Busca: “${search.q}”` : "Todos os produtos"}</h1>
      <div className="my-8 flex flex-wrap gap-3">
        <select aria-label="Categoria" className={select} value={search.categoria ?? ""}
          onChange={(e) => navigate({ search: (p) => ({ ...p, categoria: e.target.value || undefined }) })}>
          <option value="">Todas as categorias</option>
          {categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
        <select aria-label="Ordenar" className={select} value={search.ordem ?? "relevancia"}
          onChange={(e) => navigate({ search: (p) => ({ ...p, ordem: e.target.value === "relevancia" ? undefined : (e.target.value as Ordem) }) })}>
          <option value="relevancia">Relevância</option>
          <option value="menor">Menor preço</option>
          <option value="maior">Maior preço</option>
        </select>
      </div>
      <ProductGrid products={list} />
    </div>
  );
}
