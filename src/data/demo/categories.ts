import type { Category } from "@/types/catalog";

// Fonte única das categorias (futuro: tabela gerida pelo painel administrativo).
export const demoCategories: Category[] = [
  { id: "c1", name: "Sutiãs", slug: "sutias", description: "Conforto e sustentação com delicadeza.", sortOrder: 1, isActive: true },
  { id: "c2", name: "Calcinhas", slug: "calcinhas", description: "Modelagens para todos os dias.", sortOrder: 2, isActive: true },
  { id: "c3", name: "Conjuntos", slug: "conjuntos", description: "Peças pensadas para combinar.", sortOrder: 3, isActive: true },
  { id: "c4", name: "Pijamas", slug: "pijamas", description: "Noites leves e macias.", sortOrder: 4, isActive: true },
];
