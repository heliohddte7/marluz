# Mar Luz — Etapa 5 (plano revisado)

Execução autorizada: somente a Subetapa 5.1 (concluída). 5.2 em diante aguarda nova aprovação.

## Título original
# Mar Luz — Etapa 5 (plano revisado): Checkout, Pedidos e Gestão Comercial

Nada é implementado, migrado ou contratado nesta interação. v0.4.0 e a correção do menu mobile (commit `8bc65dc`) ficam preservadas.

## 1. Plano geral revisado
Ordem mantida, com dependências:
```text
5.1 Checkout e identificação (só interface + validação, sem gravar nada)
  └─► 5.2 Pedidos, estados e reservas (banco, ledger de reserva, acompanhamento)
        └─► 5.3 Frete e entrega (regras de frete entram no total do pedido)
              └─► 5.5 Administração de pedidos (operar pedidos de teste, exceções)
                    └─► 5.4 Pagamentos (provedor aprovado, webhooks, estorno)
                          └─► ativação controlada do catálogo real
```
- Pedidos só podem existir com `catalogSource: "database"`; no modo demo o checkout é navegável, mas a finalização fica bloqueada e identificada como demonstrativa.
- Finalização comercial só é liberada após 5.3 e 5.4 homologadas.

## 2. Decisão: auditoria de estoque físico e reservado
**Escolha: extensão controlada do ledger atual com colunas explícitas por saldo** (em vez de tabela separada de reservas como fonte de saldo).

Justificativa: um único ledger mantém uma só rotina de escrita (`_stock_apply`), o mesmo lock por variante e a mesma idempotência por `operation_id` + fingerprint; uma tabela separada criaria um segundo caminho de alteração de `reserved_stock`.

Mudanças propostas (migração aditiva, sem reescrever linhas existentes):
- Novas colunas em `stock_movements`: `reserved_delta`, `previous_reserved`, `resulting_reserved`. Linhas históricas recebem `reserved_delta = 0` e `previous/resulting_reserved` iguais ao reservado da época (0 — confirmado na conferência anterior à migração).
- `quantity_delta`, `previous_stock`, `resulting_stock` continuam significando **somente estoque físico**.
- Novos tipos: `reservation` (físico 0, reservado +q), `reservation_release` (físico 0, reservado −q), `sale` (físico −q e reservado −q na mesma linha e transação).
- CHECKs por tipo: `entry/exit/adjustment/opening_balance` exigem `reserved_delta = 0`; `reservation/release` exigem `quantity_delta = 0`; `sale` (baixa de venda totalmente reservada) exige `quantity_delta = reserved_delta < 0` — ambos negativos, reduzindo físico e reservado simultaneamente.
- Invariantes na mesma transação: `0 ≤ reserved ≤ physical`; disponível nunca negativo após reserva.
- `stock_reservations` permanece como **estado da reserva** por pedido/variante (active/released/consumed, expires_at), nunca como fonte de saldo; cada mudança de estado chama `_stock_apply`.
- Manuais (`admin_stock_move`) continuam limitados a entry/exit/adjustment; os tipos de pedido só são aceitos a partir de funções de pedido.
- Idempotência: `operation_id` determinístico por (pedido, variante, efeito).
- Telas da Etapa 3 passam a mostrar a coluna de variação reservada.

## 3. Estados de pedido e pagamento
Estado operacional (`status`) e financeiro (`payment_status`) separados, transições em tabela de regras, histórico append-only.

- status: `pending_payment`, `paid`, `preparing`, `shipped`, `delivered`, `canceled`, `expired`, `needs_review`.
- payment_status: `pending`, `approved`, `declined`, `expired`, `refund_pending`, `partially_refunded`, `refunded`.

Regras:
| Situação | Efeito |
|---|---|
| Aprovado no prazo | reserva → `sale`; status `paid` |
| Pendente | mantém reserva até expirar |
| Aprovado após expiração | tenta nova reserva; se houver estoque → `paid`; senão `needs_review` (administradora decide estorno ou reposição) |
| Recusado | `declined`; reserva mantida até expirar para nova tentativa |
| Cancelado antes do pagamento | libera reserva; `canceled` |
| Cancelado após pagamento | `canceled` + `refund_pending`; estoque físico volta por entrada `entry/return` só se a peça retornar |
| Estorno | `refunded`/`partially_refunded` **somente** após confirmação do provedor |
| Duplicado | ignorado por `provider_event_id` único |
| Fora de ordem | estado oficial consultado no provedor; transições só avançam conforme a tabela, nunca regridem |
Inconsistência não prevista → `needs_review`, sem efeito automático.

## 4. Identificação segura da cliente
- `customers` sem unicidade de e-mail: cada pedido de visitante cria/usa um registro próprio; e-mail não prova identidade e não vincula pedidos anteriores.
- Acompanhamento: token aleatório de 256 bits, só hash SHA-256 armazenado, expiração (ex.: 30 dias após entrega), revogável pela administradora e renovável por novo link.
- O link `/pedido/acesso?t=...` troca o token por cookie httpOnly, Secure, SameSite=Lax, restrito ao pedido e com validade curta; a URL é imediatamente limpa (redirect para `/pedido/$codigo`).
- Código público não é sequencial; acesso sem sessão válida retorna resposta genérica (sem diferenciar "não existe" de "sem permissão"); limite de tentativas.

## 5. Integração checkout × frete × pedidos
```text
Navegador: {variantId, qty}[] + contato + endereço + método escolhido
  ▼
Servidor (5.1): valida campos e recalcula preços → "prévia" sem gravar
Servidor (5.3): calcula frete por regra/CEP → cotação com validade
Servidor (5.2): create_order(itens, cliente, endereço, cotação)
   recalcula tudo de novo, compara com a prévia exibida;
   divergência → devolve para revisão; senão grava pedido + reserva
Servidor (5.4): cria cobrança pelo total do pedido gravado
Webhook: confere assinatura, id do pagamento, valor, moeda, pedido
```
Contratos em `src/lib/shop/checkout.ts` (já existente) serão estendidos com tipos de prévia, cotação e erro.

## 6. Subetapa 5.1 — escopo fechado
Inclui:
- Rota `/checkout` a partir do carrinho, em etapas: contato → endereço → entrega → revisão.
- Campos: nome, e-mail, telefone, CEP, endereço, número, complemento, bairro, cidade, UF. CPF não coletado em 5.1 (decidido em 5.4 conforme provedor).
- Validação de formato no navegador e no servidor (mesmas regras puras em módulo compartilhado).
- Preenchimento de endereço por CEP (ViaCEP, público, sem credencial) com fallback manual se falhar.
- Função de servidor de **prévia**: recalcula preços e disponibilidade a partir do catálogo ativo, sem gravar.
- Etapa de entrega exibe "frete calculado na próxima fase", sem valor.
- Botão final desabilitado com aviso de funcionalidade futura; no modo demo, aviso adicional.
- Dados digitados mantidos apenas em memória durante a sessão da página (sem localStorage/sessionStorage); voltar entre etapas não perde dados.
- Sem logs com dados pessoais.

Não inclui: pedidos, tabelas, reservas, cobranças, frete com valor, CPF, e-mails.

Critérios de homologação 5.1:
1. Fluxo completo navegável no celular (393px) e desktop, identidade visual preservada.
2. Erros de validação claros por campo; correção sem perda dos demais campos.
3. Prévia do servidor ignora preços enviados pelo navegador e sinaliza itens indisponíveis/divergentes.
4. Nenhum dado pessoal em localStorage/sessionStorage (verificado no navegador).
5. Nenhuma alteração no banco (contagens de variantes, saldos e movimentações iguais antes/depois).
6. Finalização impossível; carrinho, favoritos, admin e menu mobile sem regressão.
7. Testes unitários de validação e prévia passando; build sem erros.

## 7. Arquivos da 5.1 (sequência)
1. `src/lib/shop/customer-validation.ts` + teste — regras puras de nome, e-mail, telefone, CEP, UF.
2. `src/lib/shop/checkout.ts` — tipos de prévia e erros (extensão).
3. `src/lib/shop/checkout-preview.functions.ts` + teste — função de servidor de prévia usando `catalog` e `pricing`.
4. `src/lib/shop/cep.ts` — consulta ViaCEP com timeout e fallback.
5. `src/components/shop/checkout/` — `CheckoutSteps`, `ContactStep`, `AddressStep`, `DeliveryStep`, `ReviewStep` reutilizando componentes de formulário existentes.
6. `src/routes/checkout.tsx` — rota e estado em memória.
7. `src/routes/carrinho.tsx` — botão "Continuar" leva ao checkout (alteração mínima).
8. `docs/ARQUITETURA.md` e `AGENTS.md` — contratos e regras da 5.1.

## 8. Retenção de dados (proposta por categoria, a validar com contador/jurídico)
- Dados de pedido e fiscais: prazo exigido pela legislação fiscal aplicável (obrigação legal).
- Contato/endereço vinculados ao pedido: enquanto necessário para entrega, trocas e defesa em reclamações do consumidor (execução de contrato / exercício regular de direitos).
- Tokens e sessões de acompanhamento: até expiração.
- Logs técnicos: curtos, sem dados pessoais completos.
- Checkouts não concluídos: não persistidos.

## 9. Segurança das operações futuras
- Funções de pedido SECURITY DEFINER com `search_path` fixo, EXECUTE revogado de `anon`/`authenticated` e concedido apenas ao papel de servidor; chamadas somente por funções de servidor com validação de parâmetros, limite de tentativas e chave de idempotência.
- Nenhuma tabela de pedidos legível diretamente pela API pública.
- Webhooks: assinatura, id do pagamento, valor, moeda e vínculo com o pedido conferidos antes de qualquer efeito.

## 10. Riscos, custos e requisitos externos
- Decisões pendentes de vocês: provedor de pagamento (Mercado Pago, Pagar.me, Asaas ou Stripe — tarifas confirmadas nas páginas oficiais antes da escolha), política de frete (CEP de origem, regiões, valores, prazos, retirada), prazo de reserva, coleta de CPF, textos de privacidade e trocas.
- Expiração de reservas exige agendamento (cron no Supabase externo); custo de execução a definir com a frequência.
- E-mails transacionais (link de acompanhamento) exigem serviço de envio e domínio próprio — necessário antes da 5.2 ser homologada.
- Riscos: reservas abusivas (limite + prazo curto), webhook perdido (conciliação periódica), divergência demo/real (bloqueio no demo), ViaCEP indisponível (preenchimento manual).
- 5.1 não tem custo externo nem novas bibliotecas.
