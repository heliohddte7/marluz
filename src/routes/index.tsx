import { createFileRoute, Link } from "@tanstack/react-router";
import { catalog } from "@/lib/catalog";
import { HeroBanner } from "@/components/catalog/HeroBanner";
import { CategoryCard } from "@/components/catalog/CategoryCard";
import { ProductGrid } from "@/components/catalog/ProductGrid";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Maison Íris — Moda íntima feminina" },
      { name: "description", content: "Lingerie, conjuntos e pijamas com delicadeza e conforto." },
      { property: "og:title", content: "Maison Íris — Moda íntima feminina" },
      { property: "og:description", content: "Lingerie, conjuntos e pijamas com delicadeza e conforto." },
    ],
  }),
  loader: async () => ({
    categories: await catalog.listCategories(),
    featured: await catalog.listProducts({ featured: true }),
  }),
  component: Index,
  errorComponent: () => <p className="p-10 text-center">Não foi possível carregar a página.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Página não encontrada.</p>,
});

function Index() {
  const { categories, featured } = Route.useLoaderData();
  return (
    <>
      <HeroBanner />
      <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
        <h2 className="mb-8 text-4xl">Categorias</h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {categories.map((c) => <CategoryCard key={c.id} category={c} />)}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
        <div className="mb-8 flex items-end justify-between">
          <h2 className="text-4xl">Destaques</h2>
          <Link to="/produtos" search={{ q: undefined, categoria: undefined, ordem: undefined }} className="text-xs uppercase tracking-widest hover:text-accent">Ver tudo →</Link>
        </div>
        <ProductGrid products={featured} />
      </section>
    </>
  );
}
