# Mar Luz — Etapa 5: Checkout, Pedidos e Gestão Comercial (planejamento)

Nada será criado, migrado ou contratado até a aprovação explícita de cada subetapa.

## 1. Avaliação da arquitetura atual
- Catálogo via `CatalogRepository` com `catalogSource: "demo"`; o carrinho guarda apenas IDs e quantidades (`src/lib/shop/*`), com o contrato futuro de checkout já separado.
- Estoque: `product_variants.physical_stock/reserved_stock` são alterados somente por `public._stock_apply` (lock por variante, idempotência por `operation_id` + fingerprint, `stock_movements` append-only). `authenticated` não tem UPDATE nessas colunas.
- Autenticação Supabase usada somente por administradoras (`user_roles` + `has_role`). Não existe cadastro público de clientes.
- Ponto de extensão: novos tipos de movimento (`reservation`, `reservation_release`, `sale`) no mesmo `_stock_apply`, sem um segundo caminho de escrita.

## 2. Modelo de dados proposto
```text
customers (1) ──< orders (1) ──< order_items
                    │ ├──< order_status_history
                    │ ├──< stock_reservations >── product_variants
                    │ ├──< payment_transactions ──< payment_events
                    │ └── shipping snapshot (colunas no pedido) >── delivery_methods
```
- **customers**: id, full_name, email (único, minúsculas), phone, cpf (nulo; obrigatório só se o provedor de pagamento/nota exigir), created_at. Sem login nesta etapa.
- **orders**: id, public_code (curto, legível), access_token_hash, customer_id, status, payment_status, catalog_source (sempre `database`), subtotal_cents, shipping_cents, discount_cents (0), total_cents, endereço de entrega copiado (cep, logradouro, número, complemento, bairro, cidade, UF), delivery_method_id + snapshot do nome/prazo, reservation_expires_at, created_at, updated_at. CHECK: total = subtotal + frete − desconto, todos ≥ 0.
- **order_items**: order_id, product_id, variant_id, product_name, sku, size, color_name, unit_price_cents, quantity > 0, line_total_cents = unit × qty. Snapshots imutáveis.
- **order_status_history**: order_id, from_status, to_status, payment_status, actor_type (system/admin/webhook), actor_id, note, created_at. Append-only.
- **stock_reservations**: order_id, variant_id, quantity, status (active/released/consumed), expires_at; único (order_id, variant_id).
- **payment_transactions**: order_id, provider, provider_payment_id (único), method (pix/card/boleto), status, amount_cents, raw status timestamps.
- **payment_events**: provider, provider_event_id (único — deduplicação), payload resumido, processed_at.
- **delivery_methods**: name, kind (carrier/local/pickup), price rule, prazo, is_active — gerenciado pela administradora.
- Valores em centavos inteiros (`integer`/`bigint`). Todas as tabelas com GRANTs explícitos, RLS e sem acesso `anon` direto.

## 3. Estados do pedido
Estado operacional e de pagamento separados.
```text
status:   pending_payment ─► paid ─► preparing ─► shipped ─► delivered
               │               │         │
               ├─► expired     └─► canceled (com estorno)
               └─► canceled
payment_status: pending ─► approved ─► refunded / partially_refunded
                   └─► declined / expired
```
- Transições definidas numa tabela de regras no banco; função `order_transition(order, to, actor)` rejeita transições fora dela e grava histórico na mesma transação.
- Efeitos (reserva, liberação, baixa, estorno) acontecem apenas dentro da transição, uma vez — repetição retorna o resultado anterior.

## 4. Reservas e baixas de estoque
```text
Cliente        Servidor (checkout)            Banco (transação única)
  │ confirmar ─► recalcula preços/frete ─► BEGIN
  │                                         lock variantes (ordem por id)
  │                                         valida disponível ≥ qty
  │                                         insere order + items + snapshots
  │                                         _stock_apply(reservation): reserved += qty
  │                                         reservation active, expires_at = now()+N min
  │                                         COMMIT
  │ ◄─ pedido + link de pagamento
Webhook pago ─► valida assinatura + consulta provedor ─► BEGIN
                                          dedup payment_event
                                          se reserva ativa: _stock_apply(sale): physical −= qty, reserved −= qty
                                          status paid, histórico; COMMIT
Expiração (cron) / cancelamento ─► _stock_apply(reservation_release): reserved −= qty; expired/canceled
```
- Prazo de reserva sugerido: 30 min para Pix/cartão (a definir com vocês; boleto exige prazo maior).
- `operation_id` determinístico por (pedido, variante, efeito) → impossível baixar ou liberar duas vezes.
- Pagamento tardio após expiração: tenta reservar de novo; se não houver estoque, marca para estorno automático/ação administrativa.
- Recuperação: rotina de conciliação compara pedidos `pending_payment` com o estado oficial no provedor.
- Movimentos de reserva registrados em `stock_movements` com `reference_type='order'`.

## 5. Checkout e identificação
- Compra como visitante, sem senha. Etapas: contato → endereço (CEP com preenchimento automático via ViaCEP, gratuito) → entrega → revisão → pagamento → confirmação.
- Obrigatórios: nome, e-mail, telefone, endereço completo (exceto retirada). CPF só se o provedor exigir (Pix/boleto em vários provedores brasileiros exigem).
- Formulário em memória e sessionStorage apenas de campos não sensíveis enquanto a página está aberta; nada pessoal no localStorage.
- Acompanhamento em `/pedido/$codigo?t=token`: token aleatório enviado por e-mail, armazenado como hash, com validade (ex.: 90 dias).
- Pedidos só podem ser criados com `catalogSource: "database"`; no modo demo o botão continua como “em breve”.

## 6. Alternativas de frete
1. **Tabela própria** (valor fixo por região/UF ou faixa de CEP + frete grátis acima de um valor): sem custo, sem credenciais — recomendada para iniciar.
2. **Melhor Envio**: cotação Correios/transportadoras via API, etiquetas; requer conta e token.
3. **Correios contrato direto**: exige contrato empresarial.
4. **Entrega local / retirada**: apenas cadastro de regras.
Dados necessários de vocês: CEP de origem, regiões atendidas, valores, prazos, frete grátis, retirada (endereço/horários), peso e dimensões por produto (necessário para cotação por API).

## 7. Alternativas de pagamento (Brasil)
| Provedor | Pix | Cartão | Boleto | Checkout hospedado | Observação |
|---|---|---|---|---|---|
| Mercado Pago | sim | sim, parcelado | sim | sim | muito conhecido pelas clientes |
| Pagar.me (Stone) | sim | sim | sim | sim (link) | voltado a e-commerce |
| Asaas | sim | sim | sim | sim | simples, boa API de Pix |
| Stripe (integrado ao Lovable) | sim | sim | sim | sim | conta Brasil; sem tratamento fiscal completo para vendedores do Brasil |
Tarifas variam e serão confirmadas nas páginas oficiais antes da escolha. Em todos: checkout hospedado (nenhum dado de cartão passa pela Mar Luz), webhook com assinatura verificada, consulta ao estado oficial antes de marcar como pago, estorno via API. Decisão de vocês antes da 5.4.

## 8. Segurança e privacidade
- Visitante: só cria pedido via função de servidor; nenhuma leitura direta de tabelas de pedidos.
- Cliente sem login: lê o próprio pedido apenas com código + token válido, via servidor, com dados mascarados.
- Administradora: leitura e transições permitidas via `has_role`.
- Serviços internos/webhook: rota de servidor que verifica assinatura e usa credenciais só no servidor; funções SECURITY DEFINER com `search_path` fixo e EXECUTE restrito.
- LGPD: coleta mínima, finalidade descrita na política de privacidade, retenção de dados fiscais conforme obrigação legal (5 anos), anonimização de clientes sem pedidos após prazo, canal para solicitação de exclusão.
- Limite de tentativas na criação de pedidos para evitar reservas abusivas.

## 9. Dependências, riscos e custos
- Decisões de vocês: provedor de pagamento, política de frete, prazo de reserva, uso de CPF, texto de privacidade/trocas.
- Agendamento da expiração de reservas (cron no Supabase externo ou rota agendada).
- E-mails transacionais (confirmação/link de acompanhamento) exigem serviço de envio e domínio.
- Riscos: reservas abusivas (limite + prazo curto), webhook perdido (conciliação), divergência demo/real (bloqueio de pedidos no demo).
- Custos: tarifas do provedor por transação; frete por API conforme contrato; sem novas bibliotecas previstas além de SDK de pagamento, se necessário.

## 10. Sequência otimizada
1. **5.1 Checkout e dados da cliente** — rotas e formulário, validação, recálculo de preço no servidor (sem gravar pedido).
2. **5.2 Pedidos, estados e reservas** — migração, transição, reserva/liberação/expiração, página de acompanhamento.
3. **5.3 Entrega e frete** — `delivery_methods` com tabela própria; API externa só se aprovada.
4. **5.5 Administração de pedidos** (antecipada para operar pedidos de teste antes do pagamento real).
5. **5.4 Pagamentos** — provedor escolhido, ambiente de teste, webhooks, estorno.
6. Transição controlada do catálogo para `database` após checklist da seção 14 do pedido.

## 11. Critérios de homologação
- **5.1**: checkout completo no celular e desktop; valores alterados no navegador são ignorados; nenhum dado pessoal no localStorage; demo bloqueia pedido.
- **5.2**: testes transacionais de última unidade concorrente, expiração, cancelamento, idempotência, `stock_movements` consistente com saldos; pedido inacessível sem token.
- **5.3**: frete correto por regra, retirada sem endereço, total = subtotal + frete.
- **5.5**: lista com filtros/busca, detalhe, apenas ações válidas por estado, histórico completo, acesso negado a não administradoras.
- **5.4**: aprovado, recusado, pendente, webhook repetido/fora de ordem/sem assinatura, pagamento tardio, estorno — tudo no ambiente de teste do provedor.
- Cada subetapa: build sem erros, testes passando, documentação (`docs/ARQUITETURA.md`, `AGENTS.md`, máquina de estados, contratos) e versão intermediária (v0.4.1…); v0.5.0 na homologação final.

## Detalhes técnicos
- Novos valores do enum `stock_movement_type`: `reservation`, `reservation_release`, `sale`; `_stock_apply` ganha validações para `reserved_stock` (nunca < 0 nem > physical).
- Função `create_order(payload)` SECURITY DEFINER chamada apenas pelo servidor; recebe só IDs e quantidades.
- Rotas: `/checkout`, `/pedido/$codigo`, `/admin/pedidos`, `/admin/pedidos/$id`, `/api/public/webhooks/<provedor>`.
