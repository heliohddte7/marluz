# Subetapa 5.2 — Pedidos de homologação

- [x] Confirmar conexão: 1 produto, 4 variantes, 27 unidades físicas, 0 reservadas, 6 movimentações; nenhuma divergência ledger/saldo.
- [x] Backup PostgreSQL: administradores dispensaram conscientemente novo backup para esta execução em 19/12/2026, assumindo o risco; backup próprio previsto para 21/12/2026.
- [x] Confirmar preservação de v0.4.1 no GitHub — Release pública verificada em 19/12/2026 (publicada em 05/12/2026).
- [ ] Após os pré-requisitos, conferir estrutura e registrar saldos por variante; executar migrações e funções transacionais do plano aprovado.
- [ ] Implementar /admin/pedidos-teste e produtos dedicados, sem habilitar produção.
- [ ] Executar testes A/B/C/D e navegador; comparar dados comerciais antes/depois.
- [ ] Documentar e preparar pg_cron, sem habilitar extensão ou criar job.
- [ ] Entregar relatório e procedimento de homologação; não iniciar 5.3.