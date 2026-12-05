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

## Etapa 3 — Gestão e controle auditável de estoque

### Modelo de movimentações
- Enum `stock_movement_type`: `opening_balance`, `entry`, `exit`, `adjustment`.
- Tabela `stock_movements`: `operation_id` (UUID único), `request_fingerprint` (MD5 dos parâmetros), `variant_id` e `product_id` (`ON DELETE RESTRICT`), `movement_type`, `quantity_delta`, `previous_stock`, `resulting_stock`, `reason`, `notes`, `reference_type`, `reference_id`, `performed_by`, `created_at` e fotografias históricas (`sku_snapshot`, `product_name_snapshot`, `size_snapshot`, `color_snapshot`) que preservam a identificação mesmo após alterações cadastrais.
- `admin_profiles` (user_id, display_name) + `admin_list_actors()` (SECURITY DEFINER, restrita a admins) para exibir nome/e-mail do responsável no histórico.

### Regras de integridade e estratégia transacional
- CHECKs: `resulting_stock = previous_stock + quantity_delta`, sinais do delta por tipo e motivos válidos por tipo.
- Índice único parcial `stock_movements_one_opening_uq`: garante no máximo um `opening_balance` por variante (inclusive com saldo zero).
- Rotina interna `public._stock_apply()` (sem EXECUTE para `anon`/`authenticated`):
  1. Serializa chamadas concorrentes com o mesmo `operation_id` via `pg_advisory_xact_lock`.
  2. Se `operation_id` já existe: retorna o registro original se o `request_fingerprint` for idêntico; recusa (`STOCK_OP_CONFLICT`) se os parâmetros diferirem.
  3. Bloqueia a variante com `SELECT ... FOR UPDATE`.
  4. Calcula saldos anterior e resultante no banco (nunca confia no navegador), bloqueando resultado negativo ou abaixo de `reserved_stock`.
  5. Atualiza `product_variants.physical_stock` e insere em `stock_movements` na mesma transação.
- Novas variantes em `admin_save_product`: nascem com estoque `0` e registram `opening_balance` via `_stock_record_opening` na mesma transação do salvamento do produto. Variantes existentes nunca têm `physical_stock` alterado por `admin_save_product`.

### Modelo de autorização e proteção contra contorno
- Privilégios por coluna em `product_variants`: `REVOKE UPDATE` geral para `anon`/`authenticated` e `GRANT UPDATE` apenas nas colunas cadastrais (`sku`, `size`, `color_name`, `color_hex`, `price_override`, `min_stock`, `is_active`, `updated_at`). `physical_stock` e `reserved_stock` não podem ser alterados via API ou SQL pelos papéis da aplicação.
- Gatilho `variants_guard_stock` (segunda barreira): recusa INSERT com estoque ≠ 0 ou UPDATE de `physical_stock`/`reserved_stock` fora da rotina controlada.
- `stock_movements`: RLS ativo (SELECT apenas para admins), sem GRANT de INSERT/UPDATE/DELETE para `anon`/`authenticated`, e gatilho `stock_movements_immutable` que bloqueia UPDATE/DELETE. Correções exigem movimentação compensatória.
- Funções `admin_stock_move`, `_stock_record_opening` e `admin_list_actors` são `SECURITY DEFINER` com `SET search_path = ''`, `REVOKE EXECUTE FROM PUBLIC, anon` e verificação `has_role(auth.uid(), 'admin')`. O alerta do linter sobre funções SECURITY DEFINER executáveis por `authenticated` é esperado e intencional.

### Migração dos saldos iniciais, recuperação e auditoria
- A migração trava `product_variants` (`SHARE ROW EXCLUSIVE`), insere `opening_balance` para variantes sem saldo inicial usando `variant_id` como `operation_id` determinístico (`ON CONFLICT DO NOTHING`) sem somar nem alterar `physical_stock`, e aborta a transação inteira se os totais ou a soma dos deltas divergirem.
- Recuperação em caso de falha: rollback completo devolve o banco ao estado `v0.2.0`; a migração é idempotente e segura para reexecução.
- Consulta permanente de auditoria (deve retornar 0 linhas):
  ```sql
  SELECT v.id, v.sku, v.physical_stock, COALESCE(sum(m.quantity_delta), 0) AS sum_deltas
  FROM public.product_variants v
  LEFT JOIN public.stock_movements m ON m.variant_id = v.id
  GROUP BY v.id, v.sku, v.physical_stock
  HAVING COALESCE(sum(m.quantity_delta), 0) <> v.physical_stock;
  ```
- Resolução de erros: códigos `STOCK_*` emitidos pelo banco são traduzidos em `src/lib/stock-movements.ts` (`friendlyStockError`).

## Etapa 4 — Experiência de compra no varejo (carrinho e favoritos)

### Separação de responsabilidades (`src/lib/shop/`)
- `cart.ts` — estado puro do carrinho (`CartItem`: `productId`, `variantId`, `quantity`, `addedAt`), indexado por `variantId` para nunca misturar cores/tamanhos.
- `favorites.ts` — conjunto de `productId` salvos pelo visitante (por produto, não por variante).
- `pricing.ts` — única fonte de verdade para preços no varejo, com cálculo em centavos inteiros (`toCents`/`fromCents`).
- `availability.ts` — cruza itens salvos com o catálogo atual (`CatalogRepository.getProductsByIds`), distinguindo `requestedQuantity` (sempre preservada) de `validatedQuantity`.
- `storage.ts` — persistência local versionada (`marluz.cart.v1.<source>` e `marluz.favorites.v1.<source>`), isolando carrinho demo e catálogo real.
- `checkout.ts` — contrato preparatório (`CheckoutValidator`) sem implementação; o botão final permanece desativado ("Finalizar compra — em breve").

### Política de preços (precedência exata)
1. Preço específico da variante (`variant.price > 0`) — substitui o preço do produto (promoção do produto não se aplica).
2. Preço promocional válido do produto (`0 < salePrice < price`).
3. Preço regular do produto (`price > 0`).
Valores exibidos no navegador são apenas estimativa e não são autoritativos para pagamento.

### Persistência local, SSR e favoritos
- Leitura do `localStorage` ocorre somente em `useEffect` (após hidratação). Nenhuma gravação é disparada antes da leitura inicial (`loadedRef`), evitando sobrescrita durante a hidratação.
- Sincronização entre abas via evento `storage`, sem regravação em laço.
- Dados ausentes, versão divergente, JSON corrompido ou armazenamento indisponível (modo privado) são tratados sem erro.
- Nenhum dado pessoal, credencial, preço ou saldo de estoque é salvo no navegador.

### Disponibilidade e limitações
- Estados por linha em `/carrinho`: `ok`, `insufficient` (mostra solicitado × disponível com botão explícito "Ajustar para M", sem redução silenciosa), `out_of_stock`, `unavailable`, `invalid_price` e `verification_failed` (falha de consulta ao catálogo — preserva o item com ação "Tentar novamente").
- Apenas linhas `ok` compõem o "Subtotal apto à compra".
- Estoque mínimo gera apenas alertas internos e não bloqueia compras enquanto houver unidades disponíveis (`físico − reservado > 0`).
- O carrinho não reserva estoque, não grava `stock_movements` e não altera `physical_stock`/`reserved_stock`. A disponibilidade reflete a última consulta e não é em tempo real.

### Integração futura com checkout e clientes
- O checkout futuro deverá recalcular preços e revalidar existência, publicação e estoque no servidor (com bloqueio transacional) antes de reservar peças ou criar pedidos.
- Quando contas de clientes forem implementadas (separadas da autenticação administrativa), o carrinho local será enviado ao servidor após o login, mesclado por `variantId` e revalidado.

### Ativação futura do catálogo real
1. Cadastrar e publicar categorias e produtos reais no painel `/admin`.
2. Conferir preços, fotos assinadas e saldos de estoque.
3. Alterar `storeConfig.catalogSource` em `src/config/store.ts` de `"demo"` para `"database"`.
4. Publicar a aplicação (carrinhos/favoritos da origem `"demo"` ficam isolados em chave separada).

## Etapa 5.1 — Checkout e identificação (sem pedidos)

- Rota `/checkout` (contato → endereço → entrega → revisão). Dados pessoais ficam só em memória da página; nada em localStorage/sessionStorage nem em logs. CPF não é coletado.
- Validação compartilhada navegador/servidor: `src/lib/shop/customer-validation.ts` (zod).
- CEP: `src/lib/shop/cep.ts` consulta ViaCEP (8 dígitos, timeout de 5 s, CEP inexistente/indisponível tratados). Campos editados manualmente não são sobrescritos; divergências exigem clique em "Usar dados do CEP". Preenchimento manual sempre disponível.
- Prévia no servidor: `getCheckoutPreview` (`src/lib/shop/checkout-preview.functions.ts`) aceita só `{productId, variantId, quantity}` (máx. 30 linhas, 1–20 unidades, IDs `[A-Za-z0-9-]`, sem variantes repetidas), descarta preços do navegador, recalcula pela política de `pricing.ts` a partir do catálogo ativo (`catalogSource`) e devolve apenas status, preço e subtotal; a quantidade disponível só aparece quando insuficiente. Nada é gravado.
- Frete exibido como "a calcular"; total final indisponível; botão "Finalizar compra — em breve" desabilitado (`canFinalize: false`).
- Leitura pública do catálogo real compartilhada em `src/lib/db/catalog.server.ts` (`loadProducts`).
- Regra registrada para a 5.2: baixa de venda totalmente reservada usa `quantity_delta = reserved_delta < 0`.
