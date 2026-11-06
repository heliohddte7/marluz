import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useState } from "react";

export function SearchBar({ onDone }: { onDone?: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        navigate({ to: "/produtos", search: { q: q.trim() || undefined, categoria: undefined, ordem: undefined } });
        onDone?.();
      }}
      className="flex items-center border-b border-border"
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar peças"
        aria-label="Buscar produtos"
        className="w-full bg-transparent py-1.5 text-sm outline-none placeholder:text-muted-foreground"
      />
      <button type="submit" aria-label="Buscar"><Search className="h-4 w-4" /></button>
    </form>
  );
}
