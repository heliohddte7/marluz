import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { storeConfig } from "@/config/store";

export const Route = createFileRoute("/admin/login")({
  head: () => ({ meta: [{ title: "Entrar — Painel Mar Luz" }, { name: "description", content: "Acesso restrito à administração da loja." }, { name: "robots", content: "noindex" }, { property: "og:title", content: "Painel Mar Luz" }, { property: "og:description", content: "Acesso restrito." }] }),
  component: Login,
});

function Login() {
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError("E-mail ou senha incorretos.");
    nav({ to: "/admin" });
  }
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 border border-border bg-background p-8">
        <p className="font-display text-3xl">{storeConfig.name}</p>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Painel administrativo</p>
        <label className="block text-sm">E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full border border-input bg-background px-3 py-2" /></label>
        <label className="block text-sm">Senha<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full border border-input bg-background px-3 py-2" /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button disabled={busy} className="w-full bg-primary py-3 text-xs uppercase tracking-widest text-primary-foreground disabled:opacity-60">{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
