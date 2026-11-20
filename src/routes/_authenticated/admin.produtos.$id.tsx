import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ProductForm } from "@/components/admin/ProductForm";
import { adminGetProduct } from "@/lib/db/admin.functions";

export const Route = createFileRoute("/_authenticated/admin/produtos/$id")({ component: Edit });

function Edit() {
  const { id } = Route.useParams();
  const get = useServerFn(adminGetProduct);
  const { data, isLoading } = useQuery({ queryKey: ["admin-product", id], queryFn: () => get({ data: { id } }) });
  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (!data) return <p>Produto não encontrado. <Link to="/admin/produtos" className="underline">Voltar</Link></p>;
  return <ProductForm key={data.product.updated_at} initial={data} />;
}
