# Mar Luz — Subetapa 5.2: Pedidos, estados e reservas (plano aprovado)

Execução autorizada somente do escopo 5.2. 5.3 não será iniciada.

## 0. Pré-requisitos (bloqueantes antes de qualquer migração)
- Conexão com o Supabase externo: **restabelecida e confirmada em 17/12** (1 produto, 4 variantes, 27 físicas, 0 reservadas, 6 movimentações — iguais a 05/12).
- Estrutura atual conferida nas migrações e no banco; contagens e checksum por variante registrados no relatório.
- Backup recuperável do PostgreSQL: não consigo gerá-lo nem comprová-lo daqui. A execução para antes da primeira migração até vocês confirmarem um backup concluído (painel do Supabase → Database → Backups, ou exportação feita por vocês).
- v0.4.1 no GitHub: confirmo pela tag/commit no histórico git local; se a tag não aparecer, informo e sigo apenas com a confirmação de vocês.

## 1. Avaliação da arquitetura atual
Conferido nas migrações aplicadas (`20261201142847_…` da Etapa 3) e na consulta de dados de 05/12:
- Toda alteração de saldo passa por `public._stock_apply` (advisory lock por `operation_id`, `FOR UPDATE` da variante, fingerprint, snapshots). `authenticated` só tem UPDATE nas colunas cadastrais de `product_variants`; trigger `variants_guard_stock` é a segunda barreira. `stock_movements` é append-only (trigger `stock_movements_immutable` + grants só SELECT).
- Restrições atuais de `stock_movements` que **recusariam** os novos movimentos e precisam ser substituídas:
  - `stock_movements_delta_chk`: só aceita opening_balance ≥ 0, entry > 0, exit < 0, adjustment ≠ 0 — recusaria reserva/liberação com delta físico 0.
  - `stock_movements_reason_chk`: lista fechada de motivos por tipo.
  - Mantidas como estão: `stock_movements_math_chk`, `previous_stock >= 0`, `resulting_stock >= 0`, índice único de opening_balance, `operation_id` único.
- `product_variants`: `physical_stock >= 0`, `reserved_stock >= 0`; falta `reserved_stock <= physical_stock` no banco (hoje só verificado dentro de `_stock_apply`).
- Dados em 05/12: 1 produto, 4 variantes, 27 físicas, 0 reservadas, 6 movimentações, 0 divergências ledger × saldo. `pg_cron`/`pg_net` não habilitados.
- Observação: hoje a ferramenta de leitura do banco recusou a conexão (falha de autenticação do usuário somente leitura). A conferência será refeita no início da execução; se a falha persistir, a execução para até a conexão ser restabelecida.

## 2. Esquema de dados
```text
customers 1─N orders 1─N order_items
                 ├ 1─N stock_reservations ──► product_variants
                 ├ 1─N order_status_history
                 └ 1─N order_access_tokens (preparado, sem emissão)
products.is_test ─► somente variantes de produtos de teste entram em pedidos de teste
stock_movements.reference_type='order', reference_id=order.id
commerce_settings (linha única) · order_job_runs (log do cron)
```
- `products.is_test boolean NOT NULL DEFAULT false` (coluna aditiva, não altera dados existentes). CHECK: `NOT (is_test AND status = 'active')` — produto de teste fica sempre em rascunho (ou arquivado) e nunca é público; RLS do catálogo público inalterada.
- `customers`: id, full_name, email, phone, environment, created_at. Sem unicidade de e-mail; nunca vincula pedidos por e-mail.
- `orders`: id, public_code (12 caracteres aleatórios, único), customer_id, environment (`test`|`production`, imutável), status, payment_status, subtotal_cents, shipping_cents NULL (não cotado), discount_cents 0, total_cents NULL até frete, currency BRL, reservation_expires_at, review_deadline_at NULL, address_snapshot, shipping_snapshot NULL, payment_snapshot NULL, operation_id único, request_fingerprint, created_by, timestamps.
- `order_items`: snapshots (nome, SKU, tamanho, cor), unit_price_cents, price_source, quantity 1–20, line_total_cents; UNIQUE(order_id, variant_id).
- `order_status_history`: from/to status, from/to payment_status, actor_type (`admin`|`system`|`provider`), actor_id, reason, notes, operation_id, created_at. Append-only.
- `stock_reservations`: order_id, variant_id, quantity, status (`active`|`released`|`consumed`|`expired`), expires_at, timestamps; UNIQUE(order_id, variant_id).
- `order_status_transitions`: tabela de regras, fonte única da máquina de estados.
- `commerce_settings`: reservation_minutes (30), review_hold_hours (24), production_orders_enabled (false), test_orders_enabled (false). As duas chaves são independentes; nenhuma decide o ambiente de um pedido.
- `order_job_runs`: started_at, finished_at, processed, failed, error_summary (sem dados pessoais).

## 3. Migração do ledger (aditiva, sem reescrever o histórico)
1. Conferência anterior: contagens, somas e checksum por variante (id, físico, reservado, soma dos deltas).
2. Migração A (isolada): `ALTER TYPE stock_movement_type ADD VALUE` `reservation`, `reservation_release`, `sale`.
3. Migração B, em uma transação:
   - `ADD COLUMN reserved_delta int NOT NULL DEFAULT 0`, `previous_reserved int NOT NULL DEFAULT 0`, `resulting_reserved int NOT NULL DEFAULT 0`. Default constante não regrava linhas e não dispara o trigger de imutabilidade — o histórico da Etapa 3 não é tocado (o reservado histórico era 0, confirmado). Depois, `DROP DEFAULT` em previous/resulting_reserved para que novos movimentos informem os valores.
   - Substituição de `stock_movements_delta_chk` por versão estendida (`ADD … NOT VALID` → `VALIDATE` → `DROP` da antiga):
     - opening_balance/entry/exit/adjustment: regras originais idênticas + `reserved_delta = 0`.
     - reservation: `quantity_delta = 0 AND reserved_delta > 0`.
     - reservation_release: `quantity_delta = 0 AND reserved_delta < 0`.
     - sale: `quantity_delta = reserved_delta AND quantity_delta < 0`.
   - `stock_movements_reason_chk` estendida com motivos de pedido: reservation → `order_reservation`; release → `order_cancel`, `order_expiry`, `order_review_release`; sale → `order_sale`. Motivos antigos intactos.
   - Novos CHECKs: `resulting_reserved = previous_reserved + reserved_delta`, `previous_reserved >= 0`, `resulting_reserved >= 0`, `resulting_reserved <= resulting_stock`.
   - `product_variants`: CHECK `reserved_stock <= physical_stock` (NOT VALID → VALIDATE).
4. Conferência posterior por variante: `sum(quantity_delta) = physical_stock`, `sum(reserved_delta) = reserved_stock`, `0 <= reserved <= physical`; resultado idêntico ao anterior.
- Backup: exportação das tabelas pelo painel do Supabase antes da migração (o GitHub não guarda dados). Rollback: colunas e CHECKs são removíveis; valores de enum não são removíveis no Postgres (limitação documentada, inofensiva sem uso).

## 4. Funções transacionais
Todas `SECURITY DEFINER`, `search_path=''`, nomes qualificados, e **na mesma migração de criação**: `REVOKE ALL … FROM PUBLIC, anon, authenticated`, seguido de GRANT apenas ao papel necessário.
- `_stock_apply` estendida (mesma rotina e lock, sem segundo caminho): calcula físico e reservado juntos; valida `0 <= reservado <= físico` antes de gravar. `admin_stock_move` continua recusando tipos de pedido e passa a respeitar o reservado (já respeita).
- Duas rotinas de criação separadas, com o ambiente **fixo no código da função** (nunca parâmetro, nunca derivado de configuração):
  - `_order_create_test(payload, operation_id, actor)` → grava sempre `environment='test'`. Pré-condições: administradora autenticada (`has_role`), `test_orders_enabled=true`, produto `is_test=true` (aceito em rascunho), variante existente e ativa, preço válido (> 0 pela precedência de `pricing.ts`) e quantidades 1–20. Recusa qualquer produto `is_test=false`.
  - `_order_create_production(...)` → grava sempre `environment='production'`; **só a assinatura é preparada em 5.2, sem GRANT** e com corpo que recusa (`ORDER_PRODUCTION_DISABLED`). Pré-condições futuras próprias: `production_orders_enabled=true`, produto publicado, categoria ativa, variante ativa, `is_test=false`, frete cotado; nunca aceita produto de teste.
  - Núcleo comum interno `_order_insert_core(env, lines, …)` sem GRANT, chamado apenas pelas duas: valida 1–30 linhas, variante não repetida, recalcula preço no SQL, trava variantes em ordem de `id`, verifica disponível, cria cliente, pedido, itens, reservas e `_stock_apply('reservation')` com `operation_id` derivado (uuid v5 de pedido+variante+efeito), histórico inicial. Idempotência por advisory lock + fingerprint; mesmo id com dados diferentes → `ORDER_OP_CONFLICT`. Qualquer erro reverte tudo.
  - `orders.environment` é imutável (trigger) e todas as operações posteriores (cancelar, expirar, revisar) conferem que a rotina chamada corresponde ao ambiente do pedido: ações de teste só atuam em pedidos `test`.
- `_order_cancel`, `_order_expire`, `_order_flag_review`, `_order_resolve_review` conforme §5.
- `expire_due_orders(limit)`: processa vencidos com `FOR UPDATE SKIP LOCKED`, um pedido por subtransação; idempotente; grava `order_job_runs`.
- `_order_confirm_sale` preparada e **sem GRANT a ninguém além do dono** em 5.2.
- Verificação preguiçosa: toda função de pedido expira antes de agir se o prazo passou.
- Wrappers `admin_order_*` (checam `has_role` + `test_orders_enabled`) com EXECUTE só para `authenticated`; chamados apenas por `src/lib/db/orders.functions.ts` (requireSupabaseAuth, cliente do usuário, sem service role).
- Ponto de atenção registrado: `_stock_record_opening` hoje tem EXECUTE para `authenticated` (com checagem de admin interna); fica inalterado, mas será listado na auditoria de permissões.

## 5. Estados e regras de transição
Estado financeiro passa a incluir **`not_started`** (pagamento nunca iniciado) — valor inicial em 5.2. `pending` fica reservado para quando houver cobrança criada (5.4).

| De | Para (status / pagamento) | Quem | Efeito na reserva |
|---|---|---|---|
| — | pending_payment / not_started | admin (teste) | cria reserva |
| pending_payment / not_started | canceled / not_started | admin | libera (`order_cancel`) |
| pending_payment / not_started | expired / not_started | system | libera (`order_expiry`) |
| pending_payment | needs_review / inalterado | system ou admin | mantém por até `review_hold_hours` |
| needs_review | pending_payment | admin | mantém; prazo renovado |
| needs_review | canceled | admin | libera (`order_review_release`) |
| needs_review vencido | canceled | system | libera automaticamente |

- Cancelamento **não** altera o estado financeiro para `expired`: o pagamento fica registrado como `not_started`, distinguindo "cancelado sem pagamento" de "expirado".
- `payment_status = expired` só será usado quando uma cobrança real expirar (5.4).
- Reserva nunca fica presa: todo pedido com reserva ativa tem `reservation_expires_at` ou `review_deadline_at`, ambos varridos pelo job.
- `approved`, `refund_pending`, `partially_refunded`, `refunded`, `declined` e os estados `paid/preparing/shipped/delivered` ficam modelados, mas nenhuma função expõe essas transições; actor_type `provider` não é aceito em 5.2.
- Transições nunca regridem; repetir a mesma transição com o mesmo operation_id é no-op.

## 6. Prazo e expiração (cron)
- Prazo de reserva lido de `commerce_settings` (30 min em homologação, ajustável sem código).
- Recomendação: pg_cron com **chamada SQL direta** `select public.expire_due_orders(200)` a cada 5 minutos (288 execuções/dia, consulta indexada leve; atraso máximo ≈ 5 min além do prazo). **Sem pg_net.**
- Executor — revisão da proposta `marluz_jobs NOLOGIN`: no pg_cron o job roda como o usuário registrado em `cron.job.username` e, no modo padrão, o agendador abre uma conexão como esse usuário; um papel NOLOGIN não conseguiria conectar. A compatibilidade com o Supabase externo **não está verificada** e será testada antes de adotar qualquer papel dedicado. Estratégia suportada adotada:
  - Agenda: `postgres` (papel que o Supabase usa para pg_cron), via `cron.schedule('marluz-expire-orders', '*/5 * * * *', $$select public.expire_due_orders(200)$$)`.
  - Executa: `postgres`, mas o comando é fixo e chama uma única função limitada (lote de 200, só pedidos vencidos, só libera reservas); nenhum SQL dinâmico.
  - Permissões: `expire_due_orders` com EXECUTE revogado de PUBLIC/anon/authenticated; só o dono (`postgres`) executa. Nenhum privilégio adicional criado.
  - Alternativa de menor privilégio (só se o teste confirmar suporte): papel dedicado com LOGIN, sem senha utilizável externamente, apenas EXECUTE nessa função, agendado com `cron.schedule_in_database(..., username := ...)`.
- Monitoramento: `order_job_runs` (início, fim, processados, falhas, sem dados pessoais) + `cron.job_run_details` (status/mensagem); o painel mostra o último ciclo e alerta se passar de 30 min sem execução ou houver falhas.
- Teste de execução real (após vocês habilitarem pg_cron): pedido de teste com prazo de 1 min; aguardar o ciclo; conferir pedido `expired`, reserva liberada, movimento `reservation_release` único, linha em `order_job_runs` e `succeeded` em `cron.job_run_details`; repetir o ciclo e confirmar que nada muda (idempotência).
- Desativar: `select cron.alter_job(<jobid>, active := false)` (pausa) ou `select cron.unschedule('marluz-expire-orders')` (remove); a verificação preguiçosa e a ação manual continuam funcionando.
- Recuperação: como o job reprocessa tudo que venceu, um intervalo sem execução é recuperado no ciclo seguinte; a verificação preguiçosa cobre ações feitas antes disso.
- **pg_cron não será habilitado por mim**: é uma ação de vocês no Supabase; até lá, o painel terá a ação "expirar vencidos".

## 7. Homologação isolada
- Produto de teste dedicado ("[TESTE] Peça de homologação", `is_test=true`, status draft, 2–3 variantes com saldo inicial próprio por `opening_balance`). O estoque comercial existente não é usado em reservas de teste.
- Ambiente fixado pela rotina (§4): o painel de homologação só chama `admin_order_create_test`, que só produz pedidos `test`; o navegador não envia ambiente e mudar configurações não converte teste em comercial. Pedidos de teste ficam identificados como teste para sempre.
- `test_orders_enabled` e `production_orders_enabled` começam `false`; a homologação liga apenas `test_orders_enabled`.
- Pedidos de produção impossíveis em 5.2 (rotina sem GRANT e recusando).
- Sem cobranças, sem e-mails, botão de compra desabilitado, catálogo em demo.
- Limpeza: pedidos de teste são cancelados (liberando reserva pelo ledger); nada é apagado. Ao fim da homologação, o produto de teste é arquivado e o saldo zerado por saída justificada — histórico preservado e filtrável por `environment`/`is_test`.

## 8. Interface administrativa mínima (obrigatória)
`/admin/pedidos-teste` com criar pedido de teste (produto de teste), listar, ver histórico, cancelar, enviar/resolver revisão e expirar vencidos. Sem painel comercial (fica para 5.5). Tela de movimentações ganha a coluna "variação reservada".

## 9. Segurança e permissões
- Tabelas novas: RLS ativa; nenhum grant a `anon`; `authenticated` só SELECT com `has_role(admin)`; nenhum INSERT/UPDATE/DELETE direto (só pelas funções). Históricos com trigger de imutabilidade.
- Auditoria de exposição: consulta a `routine_privileges` e chamadas reais pela API do Supabase com chave pública (anon) e com usuária autenticada sem papel admin, para cada função e tabela nova — todas devem ser negadas.
- Acompanhamento por visitante: `order_access_tokens` (hash SHA-256, validade, revogação) criada, **sem emissão de links** até haver envio de e-mail homologado. Nenhuma rota pública de pedido em 5.2.

## 10. Contratos futuros (somente tipos em `src/lib/shop/orders.ts`)
`ShippingQuote` (5.3; exigida para `total_cents` não nulo), `PaymentIntent`, `ProviderEvent` (`provider_event_id` único), `RefundRequest`, `Reconciliation`. Cobrança só com total definitivo — barrado no banco.

## 11. Testes
A. **SQL transacional com rollback** (`scripts/db-tests/orders.sql`, tudo em BEGIN…ROLLBACK): pedido válido com produto de teste **em rascunho**; recusa com `test_orders_enabled=false`, sem papel admin, produto `is_test=false` (inclusive publicado); `environment` sempre `test` mesmo com `production_orders_enabled=true`; rotina de produção recusando; tentativa de publicar produto de teste recusada; catálogo público sem o produto de teste; produto inexistente, despublicado, não-teste; variante desativada; variante repetida; qtd inválida; preço manipulado ignorado; estoque insuficiente; cancelamento/liberação; expiração; needs_review e vencimento da revisão; repetição e conflito de operation_id; falha intermediária e rollback completo; reservado > físico recusado pelo CHECK; movimentos antigos ainda aceitos e novos tipos aceitos/recusados conforme §3; UPDATE/DELETE direto em reservas e históricos negado; `admin_stock_move` da Etapa 3 funcionando.
B. **Concorrência com duas sessões PostgreSQL independentes** (script com duas conexões `psql` em paralelo, sincronizadas por advisory lock de teste), sobre variante de teste com 1 unidade, preparada e limpa pelo próprio script:
   - disputa da última unidade → exatamente uma reserva, a outra `ORDER_INSUFFICIENT_STOCK`;
   - mesmo operation_id nas duas sessões → um pedido, um conjunto de movimentações;
   - cancelamento × expiração simultâneos → uma única liberação;
   - ao fim: sem saldo negativo, sem movimento duplicado, somas do ledger = saldos.
C. **Permissões pela API** com papéis anon e authenticated (§9).
D. Unitários (vitest): paridade de preço SQL × `pricing.ts`, máquina de estados, tradução de erros, schema do payload; suíte existente (56) e build.

## 12. Riscos e dependências
Paridade de preço SQL × TS (teste cruzado); enum irremovível; conexão de leitura do banco hoje com falha; pg_cron depende de vocês; e-mail transacional pendente; produto de teste nunca pode ser publicado (garantido no banco). Custo: nenhum serviço novo; cron ≈ 288 execuções/dia.

## 13. Sequência econômica
1. Confirmação do backup por vocês e conferência anterior.
2. Migração A (enum) → Migração B (ledger e CHECKs) → conferência posterior.
3. Migração C: `is_test`, tabelas de pedidos, settings, grants, RLS, triggers.
4. Migração D: funções com REVOKE/GRANT na criação, papel `marluz_jobs`.
5. Produto de teste via cadastro existente (saldo inicial pelo ledger).
6. Testes A, B e C.
7. `orders.functions.ts`, tipos, erros e testes D.
8. Tela `/admin/pedidos-teste` + testes no navegador (desktop e celular).
9. Cron: apenas preparado e documentado; extensão e job só com autorização específica. Expiração automática fica pendente até ativação e validação.
10. `docs/ARQUITETURA.md` e `AGENTS.md`.

## Critérios de homologação 5.2
Testes A–D passando; conferência antes/depois idêntica para dados comerciais; nenhuma reserva sobre estoque comercial; nenhum acesso público; botão de compra desabilitado; catálogo em demo; build sem erros.
