# Mar Luz — Etapa 3: Gestão e controle de estoque

## 1. Avaliação da arquitetura atual
- Supabase externo com `categories`, `products`, `product_variants` (physical_stock, reserved_stock, min_stock), `product_images`, `user_roles` + `has_role`.
- Escritas administrativas passam por `src/lib/db/admin.functions.ts` (requireSupabaseAuth + checagem admin + cliente do usuário com RLS).
- Produto salvo pela RPC `admin_save_product`, que hoje **grava `physical_stock` diretamente** (variantes novas e existentes). A política "admin write variants" também permite UPDATE direto. Esses são os dois caminhos que precisam ser fechados.
- O formulário (`ProductForm.tsx`) permite editar o estoque físico por variante; regras de status ficam em `src/lib/stock.ts` (reutilizadas, sem mudança).
- A loja pública continua com `catalogSource: "demo"`. Nada muda nas páginas públicas.

## 2. Modelo de dados (migração versionada)
Tipo `stock_movement_type`: `opening_balance`, `entry`, `exit`, `adjustment`.

Tabela `stock_movements`:
- id, operation_id (uuid UNIQUE), request_fingerprint (hash dos parâmetros), variant_id e product_id (FK ON DELETE RESTRICT), movement_type, quantity_delta, previous_stock, resulting_stock (>= 0), reason, notes, reference_type, reference_id, performed_by, created_at.
- Fotografia histórica: sku_snapshot, product_name_snapshot, size_snapshot, color_snapshot — o histórico continua legível mesmo após mudança de SKU ou nome.
- CHECK `resulting_stock = previous_stock + quantity_delta`; CHECK de motivo compatível com o tipo.
- Índice único parcial: no máximo um `opening_balance` por variante (inclusive com saldo zero).
- Índices: (variant_id, created_at desc), (created_at desc), performed_by, movement_type.

Motivos (códigos genéricos): entry `receipt`, `customer_return`, `other_entry`; exit `loss`, `damage`, `sample_internal`, `other_exit`; adjustment `physical_count`, `discrepancy_fix`; opening_balance `opening_balance`. Rótulos em português em um único arquivo `src/lib/stock-movements.ts`; motivos "outro" exigem observação.

Responsável: tabela `admin_profiles` (user_id, display_name), leitura só para admins.

## 3. Preservação dos saldos existentes (implantação)
Procedimento em uma única migração/transação:
1. Conferência anterior (registrada no chat antes de executar): quantidade de variantes, soma de `physical_stock`, soma de `reserved_stock`, lista id/sku/físico/reservado/mínimo.
2. `LOCK TABLE product_variants IN SHARE ROW EXCLUSIVE MODE` — impede edições concorrentes durante a implantação.
3. Para cada variante sem `opening_balance`: inserir `opening_balance` com previous 0, delta = physical_stock, resulting = physical_stock, operation_id determinístico derivado do id da variante, performed_by nulo, nota "Saldo de implantação". `ON CONFLICT DO NOTHING` + índice único parcial = idempotente.
4. Nenhuma alteração em `physical_stock`, `reserved_stock`, `min_stock`, ids ou cadastros: o registro só documenta o saldo existente, sem soma dupla.
5. Conferência automática no fim: para toda variante, soma dos deltas = physical_stock e totais iguais aos do passo 1; qualquer divergência aborta a transação inteira (nada é gravado).
6. Conferência posterior repetida e comparada com a anterior.

Recuperação: falha = rollback completo, banco permanece como v0.2.0; nova tentativa é segura por ser idempotente. Consulta de auditoria permanente (soma dos deltas x saldo físico) documentada para uso futuro.

## 4. Método transacional
Função `public.admin_stock_move(p_operation_id, p_variant_id, p_type, p_quantity, p_reason, p_notes)`:
1. `auth.uid()` obrigatório e `has_role(admin)`; senão erro de acesso.
2. `pg_advisory_xact_lock` sobre o operation_id: duas requisições simultâneas com o mesmo id são serializadas.
3. Se o operation_id já existe: compara o `request_fingerprint`; igual → retorna o registro original (repetição segura); diferente → erro "Identificador de operação já utilizado com outros dados".
4. `SELECT ... FOR UPDATE` na variante; erro claro se inexistente.
5. Valida tipo, motivo e quantidade inteira > 0. entry +q; exit −q; adjustment recebe a contagem conferida e o banco calcula o delta (zero recusado); opening_balance só via cadastro/implantação.
6. Recusa resultado < 0 e resultado < reservado.
7. Insere histórico (com fotografias) e atualiza `physical_stock` na mesma transação. A restrição UNIQUE de operation_id é a última barreira; um conflito vira a mesma resposta do passo 3.
Saldos anterior/resultante sempre calculados no banco. Erros com códigos estáveis traduzidos para mensagens em português em `admin.functions.ts`.

## 5. Segurança e permissões (camadas)
1. Privilégios SQL: `REVOKE UPDATE ON product_variants FROM anon, authenticated` e novo `GRANT UPDATE` apenas nas colunas cadastrais (sku, size, cores, preço, min_stock, is_active). INSERT de variante continua permitido, mas trigger força físico/reservado = 0 na inserção fora da função. Assim nem a API do Supabase nem o painel alteram saldo diretamente. Verificação antes e depois via `information_schema.column_privileges`.
2. Trigger em `product_variants` como segunda barreira: recusa mudança de físico/reservado salvo quando chamado de dentro da função de estoque (flag local da transação, só eficaz porque os privilégios já bloqueiam o resto).
3. `admin_stock_move` SECURITY DEFINER (necessário para gravar saldo e histórico que os papéis comuns não podem gravar), `SET search_path = ''`, nomes totalmente qualificados, `REVOKE EXECUTE FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated`, checagem admin interna.
4. `stock_movements`: RLS ativo; SELECT só para admins; GRANT apenas SELECT a authenticated; sem INSERT/UPDATE/DELETE para nenhum papel da aplicação; trigger que recusa UPDATE/DELETE. Correções = movimentação compensatória.
5. `performed_by` = `auth.uid()`, nunca do cliente. Server functions seguem o padrão existente (sessão + assertAdmin + cliente do usuário).

## 5b. Saldo inicial de novas variantes (mesma transação)
Menor risco, sem reestruturar `admin_save_product`:
- Payload ganha `initial_stock` apenas para variantes novas; `physical_stock` deixa de ser lido para variantes existentes.
- Dentro de `admin_save_product`, logo após inserir a variante (com 0), chama-se a rotina interna de estoque que registra `opening_balance` (mesmo zero) e aplica o saldo — tudo na mesma transação do salvamento. Qualquer falha desfaz produto, variante e saldo juntos.
- Rotina interna separada (`_stock_apply`, sem EXECUTE para anon/authenticated), usada por `admin_stock_move` e por `admin_save_product`, evitando lógica duplicada.
- Variantes já existentes e produtos atuais continuam funcionando sem mudança.

## 6. Telas administrativas (mesmo layout/navegação do painel)
- `/admin/estoque`: cartões (físico, disponível, reservado, normal, baixo, esgotado); tabela por variante (imagem, nome, SKU, tamanho, cor, físico, reservado, disponível, mínimo efetivo, status, ações Entrada/Saída/Ajuste); filtros nome/SKU, categoria, situação; aba "Reposição" com faltante = max(0, mínimo − disponível), apenas indicativo.
- `/admin/estoque/movimentacoes`: histórico paginado no servidor (50 por página), filtros período, produto, tipo, responsável.
- Janela de movimentação única com três modos: seleção de produto/variante (pré-preenchida quando aberta da tabela), quantidade ou contagem conferida com diferença calculada, motivo, observação, etapa de confirmação, botão desabilitado durante envio e `operation_id` gerado ao abrir a janela (repetir cliques não duplica). Mensagens claras de sucesso/erro.
- Resumo de `/admin` ganha link para estoque.

## 7. Integração com o cadastro de produtos
- "Estoque físico" somente leitura para variantes existentes, com link "Movimentar estoque".
- Variantes novas: campo "Saldo inicial" opcional, gravado na mesma transação do salvamento (seção 5b).
- Estoque mínimo editável sem gerar movimentação; reservado somente leitura.
- Único caminho que altera saldo: a rotina interna de estoque.

## 8. Riscos e soluções
- Contorno por UPDATE direto → privilégios por coluna + trigger.
- Corrida entre operações → advisory lock por operação + `FOR UPDATE` na variante.
- Reenvio/duplo clique → operation_id único + fingerprint.
- Falha no meio do cadastro → saldo inicial na mesma transação.
- Implantação repetida ou concorrente → lock de tabela, idempotência, conferência que aborta.
- Mudança de SKU → fotografias no histórico; FKs RESTRICT.

## 9. Testes
- Unitários (vitest): diferença de ajuste, faltante para o mínimo, validação de motivos, mínimo zero, limite mínimo, esgotado, variantes diferentes (reaproveitando `stock.ts`).
- Banco (SQL com admin de teste e visitante): entrada; saída; saída acima do estoque; ajuste ±; ajuste abaixo do reservado; mesmo operation_id repetido; duas chamadas simultâneas com o mesmo operation_id (uma movimentação); operation_id reutilizado com dados diferentes (erro); duas operações concorrentes na mesma variante; UPDATE direto de physical_stock/reserved_stock por authenticated e anon (recusado); INSERT de variante com estoque > 0 fora da função (zerado/recusado); falha forçada após criar variante com saldo inicial (nada persiste); segundo opening_balance (recusado); UPDATE/DELETE no histórico (recusado); mudança de SKU com histórico (fotografia preservada); visitante tentando mover/ler; comparação de saldos antes/depois da implantação.
- Navegador: fluxo autenticado completo, cadastro com variante nova, desktop e celular; loja pública sem regressão; build limpo.

## 10. Sequência de implementação
1. Conferência anterior dos saldos; migração (tipo, tabela, privilégios, RLS, funções, triggers, ajuste de `admin_save_product`, implantação com conferência); conferência posterior.
2. Server functions e ajuste do formulário de produto.
3. Janela de movimentação e histórico.
4. Dashboard e reposição.
5. Testes, validação e documentação (`docs/ARQUITETURA.md`, `AGENTS.md`: modelo, integridade, transação, autorização, migração, erros, recuperação/auditoria).

Fora do escopo: carrinho, pedidos, pagamentos, frete, baixa por venda, fornecedores, compras, código de barras, etiquetas, alertas automáticos, relatórios financeiros, IA, atacado. Nenhuma biblioteca nova.
