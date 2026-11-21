# Mar Luz — Etapa 3: Gestão e controle de estoque

## 1. Avaliação da arquitetura atual
- Supabase externo com `categories`, `products`, `product_variants` (physical_stock, reserved_stock, min_stock), `product_images`, `user_roles` + `has_role`.
- Escritas administrativas passam por `src/lib/db/admin.functions.ts` (requireSupabaseAuth + checagem admin + cliente do usuário com RLS).
- Produto salvo pela RPC `admin_save_product`, que hoje **grava `physical_stock` diretamente** (variantes novas e existentes). A política "admin write variants" também permite UPDATE direto. Esses são os dois caminhos que precisam ser fechados.
- O formulário (`ProductForm.tsx`) permite editar o estoque físico por variante; regras de status ficam em `src/lib/stock.ts` (reutilizadas, sem mudança).
- A loja pública continua com `catalogSource: "demo"`. Nada muda nas páginas públicas.

## 2. Modelo de dados (migração versionada)
Tipo `stock_movement_type`: `opening_balance`, `entry`, `exit`, `adjustment`.

Tabela `stock_movements` (somente inserção pela função):
- id, variant_id (FK, sem cascade), movement_type, quantity_delta (int, ≠ 0 exceto opening_balance 0 permitido), previous_stock, resulting_stock (≥ 0), reason (text com CHECK por tipo), notes, reference_type, reference_id, performed_by (uuid, nulo apenas na implantação), operation_id (uuid UNIQUE), created_at.
- CHECK: `resulting_stock = previous_stock + quantity_delta`.
- Índices: (variant_id, created_at desc), (created_at desc), performed_by, movement_type.

Motivos (códigos genéricos e extensíveis):
- entry: `receipt`, `customer_return`, `other_entry`
- exit: `loss`, `damage`, `sample_internal`, `other_exit`
- adjustment: `physical_count`, `discrepancy_fix`
- opening_balance: `opening_balance`
Rótulos em português ficam num único arquivo `src/lib/stock-movements.ts`. Motivos "outro" exigem observação.

Para mostrar o nome do responsável: tabela `admin_profiles` (user_id, display_name) leitura só para admins; fallback para o e-mail via função restrita a admins.

## 3. Preservação dos saldos existentes
Na mesma migração, para cada variante ainda sem `opening_balance`:
- inserir `opening_balance` com previous_stock = 0, quantity_delta = physical_stock, resulting_stock = physical_stock, operation_id determinístico (`uuid` derivado do id da variante), performed_by nulo, nota "Saldo de implantação".
- **Não altera** `physical_stock`, `reserved_stock`, `min_stock` nem variantes. O registro apenas documenta o saldo já existente, portanto não há soma dupla.
- Idempotente: `WHERE NOT EXISTS` + `ON CONFLICT (operation_id) DO NOTHING`.
- Verificação pós-migração: para toda variante, soma dos deltas = physical_stock (consulta de auditoria documentada).
- Variantes criadas depois: nascem com estoque 0; saldo inicial opcional é registrado como `opening_balance` pela própria função transacional, com o administrador identificado.

## 4. Método transacional
Função `public.admin_stock_move(p_variant_id, p_type, p_quantity, p_reason, p_notes, p_operation_id)` em PL/pgSQL:
1. `auth.uid()` obrigatório e `has_role(admin)`; senão erro 42501.
2. Se `operation_id` já existe, retorna o registro existente (repetição segura, sem duplicar).
3. `SELECT ... FOR UPDATE` na variante (bloqueio contra concorrência); erro se inexistente.
4. Valida tipo/motivo/quantidade inteira > 0. Para entry: +q; exit: −q; adjustment: recebe a **quantidade conferida** e o banco calcula o delta (delta 0 é recusado); opening_balance: só se a variante não tem movimentações.
5. Recusa resultado < 0 e resultado < reserved_stock.
6. Insere o histórico e atualiza `physical_stock` na mesma transação; retorna o registro.
Saldo anterior/resultante sempre calculados no banco; valores do navegador são ignorados.

Bloqueio de contorno: trigger BEFORE UPDATE em `product_variants` recusa mudança de `physical_stock`/`reserved_stock`, exceto quando a função ativa uma flag local da transação (`set_config('marluz.stock_move','on', true)`). Assim nem UPDATE direto nem `admin_save_product` alteram saldos.

`admin_save_product` é ajustado: não grava mais `physical_stock` (variantes novas entram com 0); mínimo continua editável.

## 5. Segurança e permissões
- `stock_movements`: RLS ligado; SELECT só para admins; sem políticas de INSERT/UPDATE/DELETE; GRANT apenas SELECT a authenticated (sem anon). Trigger adicional bloqueia UPDATE/DELETE até para o dono da tabela fora de manutenção. Correções = movimentação compensatória.
- `admin_stock_move` é SECURITY DEFINER (precisa inserir no histórico que ninguém pode gravar diretamente), com `SET search_path = ''`, nomes totalmente qualificados, `REVOKE EXECUTE FROM PUBLIC, anon` e `GRANT EXECUTE TO authenticated` (checagem admin interna).
- `performed_by` vem de `auth.uid()`, nunca do cliente.
- Servidor: novas server functions em `admin.functions.ts` com o mesmo padrão (sessão + assertAdmin + cliente do usuário).

## 6. Telas administrativas (mesmo layout/navegação do painel)
- `/admin/estoque`: cartões (físico, disponível, reservado, normal, baixo, esgotado); tabela por variante (imagem, nome, SKU, tamanho, cor, físico, reservado, disponível, mínimo efetivo, status, ações Entrada/Saída/Ajuste); filtros nome/SKU, categoria, situação; aba "Reposição" com faltante = max(0, mínimo − disponível), apenas indicativo.
- `/admin/estoque/movimentacoes`: histórico paginado no servidor (50 por página), filtros período, produto, tipo, responsável.
- Janela de movimentação única com três modos: seleção de produto/variante (pré-preenchida quando aberta da tabela), quantidade ou contagem conferida com diferença calculada, motivo, observação, etapa de confirmação, botão desabilitado durante envio e `operation_id` gerado ao abrir a janela (repetir cliques não duplica). Mensagens claras de sucesso/erro.
- Resumo de `/admin` ganha link para estoque.

## 7. Integração com o cadastro de produtos
- Coluna "Estoque físico" passa a ser somente leitura para variantes existentes, com link "Movimentar estoque".
- Variantes novas: campo "Saldo inicial" opcional; após salvar o produto, o servidor registra `opening_balance` para cada uma (mesma operação identificada). Falha nessa etapa é informada e pode ser refeita pela tela de estoque.
- Estoque mínimo continua editável sem gerar movimentação; reservado segue somente leitura.
- Um único caminho altera saldo: `admin_stock_move`.

## 8. Riscos e soluções
- Contorno por UPDATE direto → trigger com flag de transação.
- Corrida entre duas operações → `FOR UPDATE`.
- Duplo clique/reenvio → `operation_id` único.
- Migração repetida → idempotência + verificação de soma.
- Variante desativada com histórico → FK sem cascade; variantes nunca são apagadas (já é o padrão).
- Variantes novas sem saldo inicial registrado → aparecem com 0 e permitem `opening_balance` uma única vez.

## 9. Testes
- Unitários (vitest): cálculo de ajuste/diferença, faltante para o mínimo, validação de motivos, mínimo zero, limite mínimo, esgotado, variantes diferentes (reaproveitando `stock.ts`).
- Banco (scripts SQL executados com usuário de teste admin e anônimo): entrada, saída, saída acima do estoque, ajuste ±, ajuste abaixo do reservado, repetição do mesmo operation_id, duas operações concorrentes, visitante tentando mover/ler, UPDATE/DELETE direto no histórico, UPDATE direto de physical_stock, preservação dos saldos na migração.
- Navegador: fluxo completo autenticado (entrada → histórico → ajuste), cadastro de produto com variante nova, desktop e celular; loja pública sem regressão; build limpo.

## 10. Sequência de implementação
1. Migração: tipo, tabela, RLS, função, triggers, ajuste de `admin_save_product`, saldos de implantação + verificação.
2. Server functions e ajuste do formulário de produto.
3. Janela de movimentação e histórico.
4. Dashboard e reposição.
5. Testes, validação e documentação (`docs/ARQUITETURA.md`, `AGENTS.md`: modelo, integridade, transação, autorização, migração, erros, recuperação/auditoria).

Fora do escopo: carrinho, pedidos, pagamentos, frete, baixa por venda, fornecedores, compras, código de barras, etiquetas, alertas automáticos, relatórios financeiros, IA, atacado. Nenhuma biblioteca nova.
