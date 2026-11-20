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

## Etapa 2 — Catálogo persistente e painel administrativo

### Infraestrutura
Supabase externo (projeto do proprietário). Migrações em `supabase/migrations/` — aplicar na mesma ordem em qualquer outro projeto Supabase (`supabase db push`). Armazenamento: bucket **privado** `product-images` (limite 5 MB; JPG/PNG/WebP).

### Modelo de dados
- `categories` (slug único, `parent_id` opcional; gatilho impede ciclos; exclusão bloqueada se houver produtos/subcategorias — use desativar).
- `products` (preços `NUMERIC(10,2)`; promoção > 0 e < preço normal; `status` draft/active/archived; `category_id` RESTRICT).
- `product_variants` (SKU único; combinação tamanho+cor única por produto, sem diferenciar maiúsculas; estoques inteiros ≥ 0; `min_stock` NULL = herda o padrão, 0 = substituição explícita). Produto `active` exige ≥ 1 variante ativa (gatilho adiado).
- `product_images` (uma principal por produto; `variant_id` opcional, ON DELETE SET NULL; ordem por `display_order`).
- `user_roles` + `has_role()` (SECURITY DEFINER, `search_path=public`, execução só para `authenticated`).
- `admin_save_product(payload)` (SECURITY INVOKER — respeita RLS): salva produto, variantes por **id** (não recria; removidas são desativadas) e imagens em uma única transação.

### Políticas de acesso (RLS)
- Visitantes: leem categorias ativas; produtos `active` de categoria ativa, e somente as variantes ativas/imagens desses produtos (`is_product_public()`).
- Administradoras: leitura e escrita completas.
- `user_roles`: sem nenhuma política de escrita — só altera pelo painel do Supabase/SQL. Cada usuária lê apenas a própria linha.
- Storage: visitantes só leem arquivos vinculados a produtos publicados; envio/remoção só por administradoras.
- Observação do linter: `has_role` e `is_product_public` são SECURITY DEFINER executáveis pelo papel de API; é intencional (usadas nas políticas) e retornam apenas verdadeiro/falso.

### Imagens
Caminho `<product_id>/<uuid>.<ext>`. A loja usa links assinados gerados no servidor (validade `storeConfig.imageUrlTtl`, padrão 24 h). Limitação: um link já emitido vale até expirar, mesmo após despublicar. Arquivos órfãos: se o 1º salvamento falhar, as fotos novas são removidas; a cada salvamento, arquivos da pasta do produto que não estão mais vinculados são apagados.

### Autenticação e funções do servidor
1. Login e-mail/senha em `/admin/login` (`supabase.auth.signInWithPassword`); sessão guardada no navegador pelo cliente oficial.
2. `src/start.ts` (functionMiddleware `attachAuth`) envia `Authorization: Bearer <token>` em cada `createServerFn`.
3. `requireSupabaseAuth` valida o token no servidor e cria um cliente com a identidade da usuária (RLS se aplica).
4. Cada função em `src/lib/db/admin.functions.ts` confere `has_role(admin)`. Nenhuma usa a chave privilegiada.
5. As rotas `/admin/*` ficam em `_authenticated` (ssr:false) — é só UX; a segurança está nos passos 3–4 e no RLS.

### Habilitar a primeira administradora
1. Supabase → Authentication → Users → **Add user** (e-mail + senha, marcar "Auto confirm").
2. SQL Editor: `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'EMAIL_AQUI';`
Cadastro público não concede acesso. Recomenda-se desativar "Allow new users to sign up" em Authentication → Providers → Email.

### Catálogo demonstrativo × real
`storeConfig.catalogSource` (`src/config/store.ts`): `"demo"` (padrão, 8 produtos fictícios em `src/data/demo`, nunca gravados no banco) ou `"database"`. Trocar para `"database"` somente após validação e aprovação.

### Portabilidade
Código usa apenas Supabase padrão (Postgres, Auth, Storage, RLS) e TanStack Start. Para outra hospedagem, definir `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` no servidor; o cliente do navegador usa a URL e a chave pública.
