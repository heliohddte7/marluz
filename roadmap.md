# Subetapa 5.2 — Pedidos de homologação

- [x] Confirmar conexão: 1 produto, 4 variantes, 27 unidades físicas, 0 reservadas, 6 movimentações; nenhuma divergência ledger/saldo.
- [ ] Confirmar backup PostgreSQL concluído e recuperável — bloqueado: aguarda confirmação do administrador.
- [ ] Confirmar preservação de v0.4.1 no GitHub — nenhuma tag v0.4.1 disponível no checkout local; aguarda comprovação do administrador.
- [ ] Após os pré-requisitos, conferir estrutura e registrar saldos por variante; executar migrações e funções transacionais do plano aprovado.
- [ ] Implementar /admin/pedidos-teste e produtos dedicados, sem habilitar produção.
- [ ] Executar testes A/B/C/D e navegador; comparar dados comerciais antes/depois.
- [ ] Documentar e preparar pg_cron, sem habilitar extensão ou criar job.
- [ ] Entregar relatório e procedimento de homologação; não iniciar 5.3.