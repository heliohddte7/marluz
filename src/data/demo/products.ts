import type { ProductVariant, ProductWithVariants } from "@/types/catalog";

const now = "2026-11-06T00:00:00.000Z";
const img = (alt: string) => [{ url: null, alt, isDemo: true }];

type V = [size: string, color: string, hex: string, qty: number, reserved: number, min?: number | null];
const variants = (productId: string, sku: string, list: V[]): ProductVariant[] =>
  list.map(([size, color, colorHex, quantity, reserved, minStock], i) => ({
    id: `${productId}-v${i + 1}`,
    productId,
    sku: `${sku}-${color.slice(0, 3).toUpperCase()}-${size}`,
    size,
    color,
    colorHex,
    quantity,
    reserved,
    minStock,
    status: "active",
  }));

const base = { brand: "Maison Demo", status: "published" as const, trackStock: true, createdAt: now, updatedAt: now };

export const demoProducts: ProductWithVariants[] = [
  {
    ...base, id: "p1", name: "Sutiã Renda Aurora", slug: "sutia-renda-aurora", sku: "SUT-AUR",
    description: "Sutiã em renda delicada com bojo leve e alças reguláveis. Produto demonstrativo.",
    categoryId: "c1", images: img("Sutiã Renda Aurora"), price: 129.9, salePrice: 99.9, defaultMinStock: 3, featured: true,
    variants: variants("p1", "SUT-AUR", [["P", "Nude", "#d9b8a0", 8, 1], ["M", "Nude", "#d9b8a0", 3, 0], ["G", "Nude", "#d9b8a0", 0, 0], ["M", "Preto", "#222222", 12, 2]]),
  },
  {
    ...base, id: "p2", name: "Sutiã Tule Lírio", slug: "sutia-tule-lirio", sku: "SUT-LIR",
    description: "Sutiã sem bojo em tule bordado, toque suave. Produto demonstrativo.",
    categoryId: "c1", images: img("Sutiã Tule Lírio"), price: 139.9, defaultMinStock: 2,
    variants: variants("p2", "SUT-LIR", [["P", "Off-white", "#f1ebe1", 5, 0], ["M", "Off-white", "#f1ebe1", 2, 0, 0], ["G", "Rosé", "#d8a1a4", 6, 0]]),
  },
  {
    ...base, id: "p3", name: "Calcinha Cetim Brisa", slug: "calcinha-cetim-brisa", sku: "CAL-BRI",
    description: "Calcinha em cetim com acabamento invisível. Produto demonstrativo.",
    categoryId: "c2", images: img("Calcinha Cetim Brisa"), price: 49.9, defaultMinStock: 5, featured: true,
    variants: variants("p3", "CAL-BRI", [["P", "Champagne", "#e6d2b5", 20, 0], ["M", "Champagne", "#e6d2b5", 4, 0], ["G", "Champagne", "#e6d2b5", 9, 0]]),
  },
  {
    ...base, id: "p4", name: "Calcinha Renda Flor", slug: "calcinha-renda-flor", sku: "CAL-FLO",
    description: "Calcinha em renda floral com cós largo. Produto demonstrativo.",
    categoryId: "c2", images: img("Calcinha Renda Flor"), price: 59.9, salePrice: 44.9, defaultMinStock: 3,
    variants: variants("p4", "CAL-FLO", [["P", "Vinho", "#6e2a35", 7, 0], ["M", "Vinho", "#6e2a35", 1, 1], ["G", "Preto", "#222222", 10, 0]]),
  },
  {
    ...base, id: "p5", name: "Conjunto Seda Luar", slug: "conjunto-seda-luar", sku: "CON-LUA",
    description: "Conjunto de sutiã e calcinha em toque de seda. Produto demonstrativo.",
    categoryId: "c3", images: img("Conjunto Seda Luar"), price: 219.9, defaultMinStock: 2, featured: true,
    variants: variants("p5", "CON-LUA", [["P", "Rosé", "#d8a1a4", 4, 0], ["M", "Rosé", "#d8a1a4", 2, 0], ["G", "Rosé", "#d8a1a4", 5, 1]]),
  },
  {
    ...base, id: "p6", name: "Conjunto Renda Noir", slug: "conjunto-renda-noir", sku: "CON-NOI",
    description: "Conjunto em renda francesa com detalhes em tule. Produto demonstrativo.",
    categoryId: "c3", images: img("Conjunto Renda Noir"), price: 249.9, salePrice: 199.9, defaultMinStock: 3, featured: true,
    variants: variants("p6", "CON-NOI", [["P", "Preto", "#222222", 6, 0], ["M", "Preto", "#222222", 0, 0], ["G", "Preto", "#222222", 3, 0]]),
  },
  {
    ...base, id: "p7", name: "Pijama Algodão Nuvem", slug: "pijama-algodao-nuvem", sku: "PIJ-NUV",
    description: "Pijama curto em algodão macio com debrum contrastante. Produto demonstrativo.",
    categoryId: "c4", images: img("Pijama Algodão Nuvem"), price: 169.9, defaultMinStock: 2,
    variants: variants("p7", "PIJ-NUV", [["P", "Azul-claro", "#b9cbd8", 8, 0], ["M", "Azul-claro", "#b9cbd8", 8, 0], ["G", "Azul-claro", "#b9cbd8", 2, 0]]),
  },
  {
    ...base, id: "p8", name: "Camisola Cetim Aurora", slug: "camisola-cetim-aurora", sku: "PIJ-AUR",
    description: "Camisola em cetim com alças finas e renda na barra. Produto demonstrativo.",
    categoryId: "c4", images: img("Camisola Cetim Aurora"), price: 189.9, defaultMinStock: 1, featured: true,
    variants: variants("p8", "PIJ-AUR", [["P", "Champagne", "#e6d2b5", 3, 0], ["M", "Champagne", "#e6d2b5", 1, 0], ["G", "Champagne", "#e6d2b5", 0, 0]]),
  },
];
