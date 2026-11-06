import type { ProductImage as Img } from "@/types/catalog";
import { cn } from "@/lib/utils";

// Placeholder leve quando não há foto; selo "Imagem demonstrativa" sempre que isDemo.
export function ProductImage({ image, className }: { image?: Img | undefined; className?: string }) {
  return (
    <div className={cn("relative aspect-[3/4] overflow-hidden bg-placeholder", className)}>
      {image?.url ? (
        <img src={image.url} alt={image.alt} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-6 text-center font-display text-xl italic text-muted-foreground">
          {image?.alt ?? "Sem imagem"}
        </div>
      )}
      {image?.isDemo && (
        <span className="absolute bottom-2 left-2 bg-background/80 px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
          Imagem demonstrativa
        </span>
      )}
    </div>
  );
}
