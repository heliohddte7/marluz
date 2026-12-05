# Mar Luz — Subetapa 5.2: Pedidos, estados e reservas (plano)

Somente planejamento. Nada migrado, criado ou alterado. v0.4.1 preservada.

## 1. Avaliação da arquitetura atual (conferida nesta interação)
- Estoque: toda alteração de saldo passa por `public._stock_apply` (advisory lock por `operation_id`, `FOR UPDATE` da variante, fingerprint md5, snapshots). Trigger `guard_variant_stock_mutation` + ausência de privilégio de coluna para `authenticated` em `physical_stock`/`reserved_stock` (confirmado: nenhum grant de coluna). `stock_movements` append-only por trigger e RLS.
- Checkout 5.1: `computeCheckoutPreview` recalcula preço/disponibilidade no servidor (somente leitura); regras de preço em `pricing.ts`; validação de cliente compartilhada.
- Conferência de dados atual: 1 produto, 4 variantes, 27 unidades físicas, 0 reservadas, 6 movimentações; **0 divergências** entre soma do ledger (`quantity_delta`) e `physical_stock`.
- `pg_cron` e `pg_net` **não estão habilitados** no Supabase externo.

## 2. Esquema de dados
```text
customers 1─N orders 1─N order_items
                 │ 1─N stock_reservations ──► product_variants
                 │ 1─N order_status_history
                 │ 1─N order_access_tokens (preparado, sem emissão)
stock_movements.reference_type='order', reference_id=order.id
```
- `customers`: id, full_name, email, phone, is_test, created_at. Sem unicidade de e-mail; nunca vincula pedidos por e-mail.
- `orders`: id, public_code (12 caracteres aleatórios, alfabeto sem ambíguos, único), customer_id, environment (`test`|`production`, imutável), status, payment_status, subtotal_cents, shipping_cents (NULL = não cotado), discount_cents (0), total_cents (NULL enquanto frete não cotado), currency `BRL`, reservation_expires_at, address_snapshot jsonb, shipping_snapshot jsonb NULL, payment_snapshot jsonb NULL, operation_id único, request_fingerprint, created_by (admin), created_at, updated_at.
- `order_items`: snapshots (nome, SKU, tamanho, cor), unit_price_cents, price_source, quantity (1–20), line_total_cents; UNIQUE(order_id, variant_id).
- `order_status_history`: order_id, from/to status, from/to payment_status, actor_type (`admin`|`system`|`provider`), actor_id, reason, notes, operation_id, created_at. Append-only (trigger igual ao do ledger).
- `stock_reservations`: order_id, variant_id, quantity, status (`active`|`released`|`consumed`|`expired`), expires_at, timestamps; UNIQUE(order_id, variant_id). Estado da reserva, nunca fonte de saldo.
- `order_status_transitions`: tabela de regras (from, to, actor_type permitido) — fonte única da máquina de estados.
- Enums novos: `order_status`, `payment_status`, `reservation_status`, `order_environment`.

## 3. Migração do ledger (aditiva)
1. Conferência anterior gravada no relatório (contagens e somas acima + checksum por variante).
2. `ALTER TYPE stock_movement_type ADD VALUE` `reservation`, `reservation_release`, `sale` (migração separada, pois enum novo não pode ser usado na mesma transação).
3. Colunas `reserved_delta int NOT NULL DEFAULT 0`, `previous_reserved int`, `resulting_reserved int`; preenchimento das 6 linhas antigas com 0/0 (reservado histórico era 0, confirmado). Como o histórico é imutável por trigger, o backfill desativa o trigger apenas dentro da transação da migração e o reativa ao final; nenhuma coluna existente é tocada. Depois, `SET NOT NULL`.
4. CHECKs por tipo: físicos ⇒ `reserved_delta=0`; reservation ⇒ `quantity_delta=0, reserved_delta>0`; release ⇒ `quantity_delta=0, reserved_delta<0`; sale ⇒ `quantity_delta=reserved_delta<0`. CHECK em `product_variants`: `0 <= reserved_stock <= physical_stock`.
5. Conferência posterior: mesmos números; `sum(quantity_delta)=physical_stock` e `sum(reserved_delta)=reserved_stock` por variante.
- `quantity_delta`, `previous_stock`, `resulting_stock` continuam exclusivamente físicos.
- Rollback: as colunas/CHECKs podem ser removidos; valores de enum não podem ser removidos no Postgres (limitação documentada, inofensiva sem uso). Backup: exportar `pg_dump` das tabelas pelo painel do Supabase antes da migração — o GitHub não guarda dados.

## 4. Funções transacionais
- `_stock_apply` estendida (mesma rotina, sem segundo caminho): aceita os três novos tipos com motivos fixos (`order_reservation`, `order_release`, `order_expiry`, `order_sale`) e calcula ambos os saldos sob o mesmo lock. `admin_stock_move` continua recusando tipos de pedido.
- `_order_create(payload, operation_id, environment, actor)`: valida 1–30 linhas, sem variante repetida, qtd 1–20; carrega produto publicado + categoria ativa + variante ativa; recalcula preço no SQL com a mesma precedência de `pricing.ts` (variante > promoção válida > regular) — teste cruzado garante paridade; trava variantes em ordem de `id`; verifica disponível; cria customer, order, itens, reservas e chama `_stock_apply('reservation')` por item com `operation_id` derivado (`uuid v5(order_op, variant, 'reserve')`); registra histórico `∅→pending_payment`. Idempotência: advisory lock no operation_id + fingerprint; repetição devolve o mesmo pedido, parâmetros diferentes ⇒ `ORDER_OP_CONFLICT`. Qualquer erro reverte tudo.
- `_order_cancel(order_id, operation_id, actor, reason)`: só a partir de `pending_payment`; libera reservas ativas (`reservation_release`), status `canceled`, payment `expired`→não; payment permanece `pending`→`expired`? Regra: cancelamento antes de pagamento ⇒ payment_status `expired`... simplificado: payment_status inalterado `pending` é ambíguo, então define-se `declined` não; **decisão: payment_status passa a `expired`** (nenhum pagamento possível após cancelamento).
- `_order_expire(order_id)` e `expire_due_orders(limit)`: libera reservas vencidas, status `expired`, payment `expired`; `FOR UPDATE SKIP LOCKED` evita dupla execução; idempotente (pedidos já finais são ignorados).
- `_order_confirm_sale` (preparada, **não exposta** em 5.2): converte reserva em `sale`; só será chamada pelo webhook da 5.4.
- Verificação de vencimento "preguiçosa": toda função de pedido checa `reservation_expires_at < now()` e expira antes de agir.
- Erros com códigos `ORDER_*` traduzidos em `src/lib/shop/order-errors.ts`.

## 5. Máquina de estados (5.2)
| De | Para | Quem | Efeito |
|---|---|---|---|
| — | pending_payment | admin (teste) | reserva |
| pending_payment | canceled | admin | libera reserva |
| pending_payment | expired | system | libera reserva |
| pending_payment | needs_review | system | nenhum |
Modeladas, sem efeito em 5.2: paid, preparing, shipped, delivered e todos os estados financeiros além de pending/expired. Nenhuma função de 5.2 grava `approved`; a única via futura será o provedor (actor_type `provider`, que nenhum caminho de 5.2 aceita). Transições nunca regridem; repetição da mesma transição com o mesmo operation_id é no-op.

## 6. Reserva e liberação
- Prazo: `storeConfig`/tabela `commerce_settings.reservation_minutes` = 30 (homologação, ajustável sem código); lido no banco, nunca do navegador.
- Reserva consome disponível (físico − reservado); duas reservas simultâneas da última unidade serializam no `FOR UPDATE` e a segunda recebe `ORDER_INSUFFICIENT_STOCK`.
- Telas da Etapa 3 passam a exibir a coluna de variação reservada no histórico (mínima alteração).

## 7. Expiração e cron
- Recomendação: habilitar `pg_cron` no Supabase externo (a ação é de vocês, no painel do Supabase) e agendar job SQL puro `select public.expire_due_orders(200)` **a cada 5 minutos** = 288 execuções/dia, consulta indexada barata; atraso máximo de liberação ≈ 5 min além dos 30.
- Alternativa sem cron: só a verificação preguiçosa + botão "expirar vencidos" no admin; reservas vencidas ficariam presas até alguém agir. Por isso o cron fica condicionado à sua decisão.
- Falhas: cada pedido é processado em sua própria subtransação; erro em um vai para `needs_review` no próximo ciclo sem bloquear os demais.

## 8. Homologação isolada
- `environment='test'` é definido **no servidor** a partir de `storeConfig` + sessão admin; o navegador não envia esse campo. Pedidos `production` são recusados pelo banco enquanto `commerce_settings.production_orders_enabled=false` (padrão).
- Pedidos de teste só são criados por administradora, por uma ação restrita no painel ("Pedido de teste") ou pelos testes; nunca pelo checkout público. Botão de compra continua desabilitado; nenhuma cobrança, nenhum e-mail.
- Produtos de teste: variantes reais do banco marcadas na criação do teste (o produto existente). Produtos demo não existem no banco e não podem entrar.
- Limpeza: pedidos de teste são cancelados (liberando reservas pelo ledger); nada é apagado — o histórico fica, filtrável por `environment`. Dados pessoais de teste fictícios e mínimos.
- Tela única nova: `/admin/pedidos` (lista simples + detalhe com histórico e ações cancelar/expirar). Pode ser adiada para 5.5 se preferirem só testes automatizados.

## 9. Segurança e permissões
- Todas as tabelas novas: RLS ligada; `anon` sem nenhum grant; `authenticated` só SELECT com `has_role(admin)`; INSERT/UPDATE/DELETE negados a todos exceto via funções.
- Funções `_order_*`: SECURITY DEFINER, `search_path=''`, nomes qualificados, `REVOKE EXECUTE FROM public, anon, authenticated`. Wrappers `admin_order_*` (checam `has_role`) com EXECUTE só para `authenticated`; `expire_due_orders` só para `postgres`/cron. Verificação final consultando `pg_proc`/`information_schema.routine_privileges` para garantir que nada de pedido seja chamável pela API pública.
- Servidor: `src/lib/db/orders.functions.ts` com `requireSupabaseAuth` + checagem de papel, cliente com escopo do usuário (sem service role), validação zod.
- Acompanhamento por visitante: tabela `order_access_tokens` (hash SHA-256, expires_at, revoked_at) criada, **sem emissão de links** até existir provedor de e-mail homologado. Rota `/pedido/...` não é criada em 5.2.

## 10. Contratos futuros (só tipos em `src/lib/shop/orders.ts`)
`ShippingQuote` (5.3, exigida para `total_cents` não nulo), `PaymentIntent`, `ProviderEvent` com `provider_event_id` único, `RefundRequest`, `Reconciliation`. Pedido só pode ir para cobrança com total definitivo (frete cotado) — barrado no banco.

## 11. Testes
- Unitários (vitest): paridade de preço SQL × `pricing.ts` (fixtures), máquina de estados, tradução de erros, schema do payload.
- Integração SQL (script `scripts/db-tests/orders.sql` executado em transação com ROLLBACK, dados criados e descartados): pedido válido; produto inexistente/despublicado; variante desativada; variante repetida; qtd inválida; preço manipulado ignorado; estoque insuficiente; última unidade concorrente (duas sessões via psql em paralelo); cancelamento e liberação; expiração; repetição e conflito de operation_id; falha intermediária com rollback; reservado > físico barrado pelo CHECK; anon/authenticated sem acesso direto a tabelas e funções; UPDATE direto em reservas negado; `admin_stock_move` da Etapa 3 segue funcionando e respeita reservado; soma do ledger = saldos.
- Regressão: suíte existente (56), catálogo demo inalterado, build.

## 12. Riscos e dependências
- Paridade de preço SQL × TS (mitigada por teste); valores de enum irremovíveis; backfill exige desativar o trigger de imutabilidade só na migração; cron depende de habilitação por vocês; reservas abusivas impossíveis em 5.2 (sem pedido público); e-mail transacional segue pendente.
- Custo: nenhum serviço novo; cron ≈ 288 execuções/dia no plano atual do Supabase.

## 13. Sequência econômica
1. Backup + conferência anterior.
2. Migração A: enums. Migração B: colunas do ledger, CHECKs, backfill, conferência posterior.
3. Migração C: tabelas de pedidos, grants, RLS, triggers append-only, settings.
4. Migração D: `_stock_apply` estendida e funções de pedido + revogações.
5. Testes SQL de integridade.
6. `orders.functions.ts`, tipos e erros + testes unitários.
7. (Opcional) `/admin/pedidos` mínimo.
8. Cron (após sua habilitação).
9. Documentação (`docs/ARQUITETURA.md`, `AGENTS.md`).

## Critérios de homologação 5.2
Todos os testes da seção 11 passando; conferência antes/depois idêntica; nenhum acesso público; botão de compra desabilitado; catálogo em demo; build sem erros.
