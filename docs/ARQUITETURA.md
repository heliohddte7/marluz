# Arquitetura — Etapa 1

## Camadas
- `src/types/catalog.ts` — contratos de dados (Product, ProductVariant, Category, StockMovement).
- `src/lib/stock.ts` — regras de status de estoque (apenas exibição).
- `src/lib/catalog.ts` — `CatalogRepository`: único ponto de acesso a dados. Hoje usa `src/data/demo/*`. Para Supabase externo ou outro backend, criar nova implementação e trocar a exportação `catalog`. Nenhuma tela importa os dados demo diretamente.
- `src/config/store.ts` — nome, WhatsApp, e-mail, moeda.
- `src/components/layout`, `src/components/catalog` — interface reutilizável.

## Regra de estoque
Disponível = físico − reservado. Mínimo efetivo = `variant.minStock` se definido (0 inclusive), senão `product.defaultMinStock`.
Esgotado ≤ 0 · Estoque baixo 0 < disp ≤ mínimo · Normal > mínimo.

## Rotas
Implementadas: `/`, `/produtos`, `/categoria/$slug`, `/produto/$slug`, 404.
Futuras: `/carrinho`, `/favoritos`, `/minha-conta`, `/meus-pedidos`, `/sobre`, `/contato`, `/politicas`, `/admin`, `/admin/produtos`, `/admin/produtos/novo`, `/admin/estoque`, `/admin/pedidos`, `/admin/clientes`, `/admin/configuracoes`.

## Portabilidade (GitHub / Vercel)
Dependências do TanStack Start: roteamento por arquivos em `src/routes`, `head()` por rota, `src/routeTree.gen.ts` gerado automaticamente, `src/router.tsx`, `src/start.ts`, `src/server.ts`.
Dependências do ambiente Lovable: `@lovable.dev/vite-tanstack-config` em `vite.config.ts` (agrupa plugins e define build para Cloudflare via Nitro).
Para Vercel: substituir o config Lovable pelos plugins padrão (`@tanstack/react-start/plugin/vite`, React, Tailwind, tsconfig-paths) e ajustar o preset do Nitro para `vercel`. O código de páginas, componentes e dados não muda.

## Segurança (etapas futuras)
Autenticação, autorização administrativa, reserva/baixa de estoque, prevenção de estoque negativo e confirmação de pedidos serão implementadas no backend. Campos e regras no frontend (ex.: status de estoque, botões desativados) são apenas visuais e não constituem segurança.
