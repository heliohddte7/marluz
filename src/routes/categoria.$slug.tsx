import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { catalog } from "@/lib/catalog";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { Breadcrumbs } from "@/components/catalog/Breadcrumbs";

export const Route = createFileRoute("/categoria/$slug")({
  loader: async ({ params }) => {
    const category = await catalog.getCategoryBySlug(params.slug);
    if (!category) throw notFound();
    return { category, products: await catalog.listProducts({ categoryId: category.id }) };
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.category.name} — Maison Íris` : "Categoria — Maison Íris";
    const d = loaderData?.category.description ?? "Peças de moda íntima feminina.";
    return { meta: [{ title: t }, { name: "description", content: d }, { property: "og:title", content: t }, { property: "og:description", content: d }] };
  },
  component: CategoriaPage,
  errorComponent: () => <p className="p-10 text-center">Não foi possível carregar a categoria.</p>,
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <p className="text-2xl">Categoria não encontrada.</p>
      <Link to="/produtos" search={{ q: undefined, categoria: undefined, ordem: undefined }} className="mt-4 inline-block underline">Ver todos os produtos</Link>
    </div>
  ),
});

function CategoriaPage() {
  const { category, products } = Route.useLoaderData();
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <Breadcrumbs items={[{ label: category.name }]} />
      <h1 className="mt-4 text-5xl">{category.name}</h1>
      {category.description && <p className="mt-2 mb-10 text-muted-foreground">{category.description}</p>}
      <ProductGrid products={products} />
    </div>
  );
}
