# Mar Luz — Etapa 4: Carrinho e Favoritos (varejo)

## 1. Avaliação da arquitetura atual
- Telas leem dados só por `catalog` (`CatalogRepository`), com origem escolhida por `storeConfig.catalogSource` (hoje `"demo"`). O carrinho usará o mesmo contrato, então funciona igual nas duas origens.
- Regras de estoque (disponível = físico − reservado, status) já estão em `src/lib/stock.ts` e serão reutilizadas sem mudança.
- Cabeçalho e página de produto já têm ícones/botões de carrinho e favoritos desativados ("demonstrativo") — serão ativados, sem refazer layout.
- `Toaster` (sonner) já está montado na raiz — usado para o aviso "adicionado ao carrinho". Nenhuma biblioteca nova.
- Falta no contrato uma busca de produtos por id (para revalidar carrinho/favoritos). Será adicionado um método ao `CatalogRepository`.

## 2. Estrutura de carrinho e favoritos
Módulos separados (sem dependências cruzadas indevidas):

```text
src/lib/shop/
  cart.ts          Cart: estado puro (adicionar, somar, alterar, remover), sem preço/estoque
  favorites.ts     Favoritos: conjunto de productIds
  pricing.ts       Pricing: preço unitário em centavos, subtotais, total
  availability.ts  Availability: cruza itens com o catálogo atual -> linhas resolvidas + avisos
  storage.ts       Leitura/gravação local versionada e validada
  checkout.ts      Apenas a interface futura (CheckoutRequest/Validator), sem implementação
src/hooks/useCart.tsx, useFavorites.tsx   Provedores React (contexto) montados na raiz
```

- Item do carrinho guardado: `{ productId, variantId, quantity, addedAt }`. Chave única = `variantId` (variante já pertence a um produto), então cores/tamanhos nunca se misturam.
- Favorito guardado: `{ productId, addedAt }` (produto, não variante).
- Nada de preço, nome, SKU ou estoque é salvo localmente: tudo é recalculado do catálogo a cada exibição.

## 3. Persistência local e SSR
- Chaves `marluz.cart.v1` e `marluz.favorites.v1`, formato `{ version: 1, items: [...] }`.
- Leitura só em `useEffect` após hidratação; no servidor e no primeiro render o carrinho é vazio e o contador do cabeçalho fica oculto até hidratar → sem erro de hidratação.
- Flag `loaded`: nenhuma gravação ocorre antes de a leitura inicial terminar, evitando sobrescrever dados salvos com estado vazio. Gravação só após ações do usuário.
- Validação manual (sem bibliotecas): JSON inválido, versão diferente, itens malformados, quantidade não inteira/≤0 ou ids duplicados são descartados ou corrigidos; armazenamento indisponível (modo privado) não quebra a loja.
- Sincroniza entre abas pelo evento `storage`: ao receber, relê e valida o valor, sem regravar (evita laço entre abas).
- Nenhum dado pessoal ou credencial é salvo.

## 4. Política de preços (precedência exata)
Para uma variante V do produto P, em centavos inteiros:
1. Se V tem preço específico (`price` definido e > 0) → usa esse preço. Ele é o preço final da variante; a promoção do produto não se aplica sobre ele.
2. Senão, se P tem preço promocional válido (> 0 e < preço normal) → usa o promocional.
3. Senão → preço normal de P.

Conversão para centavos com `Math.round(valor * 100)`; subtotal = unitário × quantidade; total = soma dos subtotais. Exibição via formatador existente. A página do produto passa a mostrar o preço da variante selecionada pela mesma função (`pricing.ts`), garantindo que produto e carrinho nunca divirjam. Regra centralizada exclusivamente em `pricing.ts`.
- Valores exibidos no navegador não são autoritativos para pagamento; o checkout futuro recalculará preços e revalidará disponibilidade no servidor antes de criar qualquer pedido (documentado em `checkout.ts` e `docs/ARQUITETURA.md`).

## 5. Validação de disponibilidade
- Limite por variante = disponível (físico − reservado) informado pelo catálogo público.
- Adicionar: exige cor + tamanho válidos de variante ativa; bloqueia esgotada; quantidade inteira ≥ 1; se já existe no carrinho, soma até o limite e avisa quando reduzido ("Só há N unidades disponíveis").
- Página do produto ganha seletor de quantidade (− / +) limitado ao disponível.
- `/carrinho` revalida ao abrir. A quantidade **solicitada** fica sempre preservada no armazenamento local; nunca é reduzida automaticamente. A quantidade **validada** é calculada a cada exibição.
- Verificações por linha: produto existe; está publicado; variante existe e está ativa; disponibilidade atual; preço válido (> 0).
- Estados por linha (`availability.ts`):
  - `ok` — apta à compra;
  - `insufficient` — mostra "Solicitado: N · Disponível: M", destaque visual e botão explícito "Ajustar para M";
  - `out_of_stock` — variante esgotada;
  - `unavailable` — produto/variante inexistente, despublicado ou inativo;
  - `invalid_price` — preço ausente ou ≤ 0;
  - `verification_failed` — falha na consulta ao catálogo (rede/servidor): aviso "Não foi possível verificar agora" com "Tentar novamente"; o item **não** é removido nem tratado como produto removido.
- Somente linhas `ok` entram no "Subtotal apto à compra" e seriam elegíveis para checkout futuro; as demais aparecem com aviso e botão remover.
- A consulta distingue "produto não retornado" (indisponível) de "erro na consulta" (falha de verificação).
- Estoque mínimo não bloqueia venda (só alerta interno).
- Nenhuma escrita: sem `stock_movements`, sem alteração de `physical_stock`/`reserved_stock`, sem reserva. Aviso no carrinho: "o carrinho não reserva peças nem garante preço".

## 6. Compatibilidade demo × real
- Novo método `getProductsByIds(ids)` no contrato:
  - demo: filtra `demoProducts` ativos;
  - banco: nova leitura pública reaproveitando `loadProducts` (filtro por ids, mesmas regras RLS de só publicados/variantes ativas).
- Em modo demo: faixa e textos continuam identificando "loja demonstrativa"; o botão final é "Finalizar compra — em breve" desativado nas duas origens.
- Os carrinhos não se misturam entre origens: a chave local inclui a origem (`marluz.cart.v1.demo` / `.database`).
- Ativação do catálogo real documentada: cadastrar e publicar produtos no painel → conferir → trocar `catalogSource` para `"database"` → publicar.

## 7. Arquivos e rotas
Novos:
- `src/routes/carrinho.tsx`, `src/routes/favoritos.tsx` (com `head()` próprios).
- `src/lib/shop/*` (acima), `src/hooks/useCart.tsx`, `src/hooks/useFavorites.tsx`.
- `src/components/shop/FavoriteButton.tsx`, `QuantityStepper.tsx`, `CartLine.tsx`.

Modificados (mudanças pequenas):
- `Header.tsx`: ícones viram links para `/favoritos` e `/carrinho`, com contador (aria-label "Carrinho, 3 itens").
- `produto.$slug.tsx`: ativa "Adicionar ao carrinho", quantidade, favoritar, preço da variante.
- `ProductCard.tsx`: botão de coração sobreposto (fora do link, acessível).
- `ProductVariantSelector.tsx`: sem mudança de regra; apenas mensagem de disponibilidade.
- `src/lib/catalog.ts`, `src/lib/db/catalog.functions.ts`: método `getProductsByIds`.
- `__root.tsx`: monta os provedores.
- `docs/ARQUITETURA.md`, `AGENTS.md`.

Sem mudanças: banco, RLS, migrações, painel administrativo, estoque, identidade visual.

## 8. Riscos e dependências
- Disponibilidade não é em tempo real: o saldo vem da última consulta; o checkout futuro deve revalidar no servidor (documentado).
- Links assinados de imagens expiram (24 h): o carrinho recarrega do catálogo, nunca guarda URLs.
- Variante removida/renomeada no painel: tratada como "indisponível".
- Em modo banco, cada visita ao carrinho faz 1 leitura pública agrupada (custo baixo).
- Clientes: sem cadastro agora; futuramente, ao logar, o carrinho local será enviado ao servidor, mesclado por `variantId` e revalidado (documentado, não implementado). Autenticação de clientes ficará separada da administrativa.

## 9. Testes
Unitários (Vitest, ao lado dos existentes):
- `cart.test.ts`: vazio; adicionar válido; variantes diferentes; repetir variante soma; aumentar/diminuir; não aceita 0/negativo; remover; limite ao disponível.
- `pricing.test.ts`: promocional; preço da variante prevalece; preço normal; promo inválida ignorada; subtotal e total em centavos (ex.: 3 × 99,90 = 299,70).
- `availability.test.ts`: solicitado > disponível mantém quantidade solicitada e marca `insufficient`; esgotada; produto ou variante despublicado/inativo; preço inválido; falha da consulta → `verification_failed` sem remover item; item indisponível fora do subtotal apto; mínimo não bloqueia.
- `storage.test.ts`: persistência ida e volta; JSON corrompido; versão errada; itens inválidos; ausência de `localStorage`; sem sobrescrita antes da leitura inicial (hidratação); sincronização entre abas pelo evento `storage`.
- `favorites.test.ts`: favoritar/desfavoritar, sem duplicar.
- Roteamento: `/carrinho` e `/favoritos` renderizam no servidor sem acessar `localStorage`.
Navegador (Playwright): adicionar, recarregar e conferir persistência; contador; desktop e celular; regressão das páginas públicas e redirecionamento do admin.
Banco: consulta antes/depois confirmando `physical_stock`, `reserved_stock` e contagem de `stock_movements` inalterados.

## 10. Sequência econômica
1. `src/lib/shop/*` + testes unitários (núcleo puro).
2. Método `getProductsByIds` (demo + banco).
3. Provedores e cabeçalho com contadores.
4. Página do produto (adicionar, quantidade, favoritar) e coração nos cards.
5. Páginas `/carrinho` e `/favoritos`.
6. Documentação; testes, verificação no navegador e conferência do estoque no banco; commit.
