import { Heart } from "lucide-react";
import { toast } from "sonner";
import { useFavorites } from "@/hooks/useFavorites";
import { cn } from "@/lib/utils";

interface FavoriteButtonProps {
  productId: string;
  productName: string;
  variant?: "icon" | "outline";
  className?: string;
}

export function FavoriteButton({ productId, productName, variant = "icon", className }: FavoriteButtonProps) {
  const { hydrated, has, toggle } = useFavorites();
  const active = hydrated && has(productId);

  function handleClick() {
    const added = toggle(productId);
    toast(added ? "Adicionado aos favoritos" : "Removido dos favoritos", {
      description: productName,
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={active}
      aria-label={active ? `Remover ${productName} dos favoritos` : `Adicionar ${productName} aos favoritos`}
      className={cn(
        "inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        variant === "outline"
          ? "border border-border px-4 hover:border-primary"
          : "h-9 w-9 rounded-full bg-background/85 text-foreground backdrop-blur hover:bg-background",
        className,
      )}
    >
      <Heart className={cn("h-4 w-4", variant === "outline" && "h-5 w-5", active && "fill-accent text-accent")} />
    </button>
  );
}