import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Boxes, LayoutDashboard, LogOut, Menu, Package, Tags, X } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { adminCheck } from "@/lib/db/admin.functions";
import { storeConfig } from "@/config/store";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Painel — Mar Luz" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
});

const nav = [
  { to: "/admin", label: "Resumo", icon: LayoutDashboard, exact: true },
  { to: "/admin/produtos", label: "Produtos", icon: Package, exact: false },
  { to: "/admin/categorias", label: "Categorias", icon: Tags, exact: false },
  { to: "/admin/estoque", label: "Estoque", icon: Boxes, exact: true },
  { to: "/admin/estoque/movimentacoes", label: "Movimentações", icon: ArrowLeftRight, exact: false },
] as const;

function AdminLayout() {
  const check = useServerFn(adminCheck);
  const { data, isLoading } = useQuery({ queryKey: ["admin-check"], queryFn: () => check() });
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  async function signOut() {
    await qc.cancelQueries(); qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/admin/login", replace: true });
  }
  if (isLoading) return <p className="p-10 text-center text-muted-foreground">Verificando acesso…</p>;
  if (!data?.isAdmin)
    return (
      <div className="mx-auto max-w-md p-16 text-center">
        <p className="text-2xl">Acesso restrito</p>
        <p className="mt-2 text-sm text-muted-foreground">Esta conta não tem permissão de administradora.</p>
        <button onClick={signOut} className="mt-6 underline">Sair</button>
      </div>
    );
  const menu = (
    <nav className="space-y-1">
      {nav.map((n) => (
        <Link key={n.to} to={n.to} activeOptions={{ exact: n.exact }} onClick={() => setOpen(false)}
          className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-secondary [&.active]:bg-secondary [&.active]:font-medium">
          <n.icon className="h-4 w-4" />{n.label}
        </Link>
      ))}
      <button onClick={signOut} className="flex w-full items-center gap-3 px-3 py-2 text-sm hover:bg-secondary"><LogOut className="h-4 w-4" />Sair</button>
    </nav>
  );
  return (
    <div className="min-h-screen bg-background md:flex">
      <aside className="hidden w-56 shrink-0 border-r border-border p-4 md:block">
        <p className="mb-6 font-display text-2xl">{storeConfig.name}</p>{menu}
      </aside>
      <div className="flex items-center justify-between border-b border-border p-4 md:hidden">
        <button aria-label="Abrir menu" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
        <span className="font-display text-xl">{storeConfig.name} · Painel</span><span className="w-5" />
      </div>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-foreground/30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-background p-4">
            <div className="mb-6 flex justify-between"><span className="font-display text-2xl">{storeConfig.name}</span><button aria-label="Fechar" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button></div>
            {menu}
          </div>
        </div>
      )}
      <main className="min-w-0 flex-1 p-4 md:p-8">
        {storeConfig.catalogSource === "demo" && (
          <p className="mb-6 border border-border bg-secondary px-4 py-2 text-xs text-secondary-foreground">
            A loja pública ainda exibe o catálogo demonstrativo. Os produtos cadastrados aqui ficam salvos e aparecerão na loja quando o catálogo real for ativado.
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
