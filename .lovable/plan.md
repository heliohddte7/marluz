# Loja de Moda Íntima — Etapa 1 (interface demonstrativa)

## Pontos de atenção antes de executar
1. **Publicação na Vercel**: o projeto roda sobre TanStack Start (React + TypeScript + Tailwind), pensado para publicação na Lovable/edge. Migrar para Vercel depois é possível, mas exige ajuste de configuração. Exportar para GitHub privado funciona normalmente.
2. **Banco de dados**: o documento cita Supabase. Na Lovable, o equivalente integrado é o Lovable Cloud (mesma base técnica). Nesta etapa nada será conectado; a camada de dados ficará isolada para trocar dados demo por banco depois sem mexer nas telas.
3. **Rotas**: `/categoria/:slug` vira `/categoria/$slug` (sintaxe do roteador). URLs finais iguais.
4. **Loja de referência**: será consultada apenas para estrutura (menu, categorias, página de produto). Nenhum logo, texto ou foto será copiado. O que não for acessível será informado.
5. **Imagens**: geradas por IA, marcadas como "Imagem demonstrativa".
6. **Shopify não será usado**, pois o documento pede estrutura própria de produtos/estoque.

## Escopo implementado
- Estrutura global: Header (logo textual configurável, menu de categorias, busca, ícones favoritos/carrinho), Footer, botão WhatsApp flutuante (número configurável).
- Navegação responsiva com menu lateral no celular.
- `/` — banner principal, grade de categorias, produtos em destaque.
- `/produtos` — catálogo com filtro simples por categoria e ordenação (no navegador).
- `/categoria/$slug` — produtos da categoria, com breadcrumbs.
- `/produto/$slug` — galeria, preço/promoção, seletor de cor e tamanho, indicação de disponibilidade e "Estoque baixo" por variante; botões "Adicionar ao carrinho" e "Favoritar" identificados como demonstrativos (sem simular compra).
- Página 404 temática.
- Rotas futuras (carrinho, favoritos, conta, pedidos, institucionais, admin) apenas documentadas.

## Identidade visual
Editorial e feminina: fundo marfim, texto grafite, acento rosé/nude, tipografia serifada elegante nos títulos (Cormorant) + sans refinada no texto (Karla). Cores em variáveis configuráveis. Muito espaço em branco, transições suaves.

## Dados demo
~8 produtos fictícios em 4 categorias (Sutiãs, Calcinhas, Conjuntos, Pijamas), com variantes de cor/tamanho e estoques variados (incluindo baixo e esgotado).

## Detalhes técnicos
```text
src/
  types/catalog.ts        Product, ProductVariant, Category, StockStatus, futuros StockMovement
  lib/stock.ts            getVariantStockStatus (available - reserved <= minStock => low_stock)
  lib/catalog.ts          funções de acesso (getProducts, getProductBySlug...) — ponto único de troca por banco
  data/demo/*.ts          categorias e produtos demo
  config/store.ts         nome, WhatsApp, cores/textos configuráveis
  components/layout/      Header, CategoryMenu, SearchBar, Footer, WhatsAppButton
  components/catalog/     ProductCard, ProductGrid, CategoryCard, PriceDisplay, ProductVariantSelector, Breadcrumbs, HeroBanner
  routes/                 index, produtos, categoria.$slug, produto.$slug
```
- Estoque por variante; produto sem variantes usa variante única padrão.
- Teste unitário da regra de "Estoque baixo" (no limite e abaixo dele).
- head() com título/descrição própria em cada página.
- Nenhuma biblioteca nova além das já existentes.
- AGENTS.md registra a separação interface / dados / regras.
