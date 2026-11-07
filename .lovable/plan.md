# Mar Luz — Etapa 2: Painel administrativo de produtos

## Infraestrutura escolhida: Supabase externo (Opção A)
Nenhum projeto Supabase será criado automaticamente, e o Lovable Cloud não será ativado.

**Como conectar:**
1. Crie um projeto em supabase.com. Região sugerida: São Paulo (sa-east-1). O plano gratuito atende esta etapa.
2. Aqui na Lovable, abra Configurações do projeto → General → External Supabase → Connect e autorize o projeto criado.
3. Me avise quando terminar. Antes de escrever qualquer código, vou confirmar que a conexão está ativa, verificando se as chaves estão presentes e se o banco responde.

A implementação só começa depois de duas coisas: a conexão confirmada e este plano aprovado.

## 1. Avaliação da arquitetura atual
- As telas já leem os dados só por meio de `catalog` (o contrato CatalogRepository), e as regras de estoque estão em `lib/stock.ts`. Isso permite trocar a fonte de dados sem mexer nas telas.
- `react-hook-form` e `zod` já estão instalados. Nenhuma biblioteca nova será adicionada, só o cliente oficial `@supabase/supabase-js`, que é necessário para a conexão.
- Será preciso ajustar os tipos: `status` passa de "published" para "active" e entram os campos de imagem real (`storage_path`). Nas telas públicas, a mudança é mínima.

## 2. Compatibilidade com o Supabase externo
- As leituras públicas e as gravações do painel passam por funções no servidor do próprio projeto (`createServerFn`).
- A chave privilegiada fica só no servidor, e as funções do painel não precisam dela. O painel grava como a usuária logada, e o banco confere se ela é administradora.
- Alguns valores ficam disponíveis para o navegador: o endereço do banco e a chave pública (`VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`). Os valores do servidor ficam só lá.

## 3. Modelo de dados

```text
categories (id, name, slug UNIQUE, description, parent_id -> categories, display_order, is_active, timestamps)
products   (id, name, slug UNIQUE, sku_base UNIQUE NULL, description, category_id -> categories,
            brand, regular_price NUMERIC(10,2) >0, sale_price NUMERIC(10,2) NULL
            CHECK (sale_price > 0 AND sale_price < regular_price), track_inventory,
            default_min_stock INT >=0, status ENUM(draft,active,archived), featured, timestamps)
product_variants (id, product_id -> products CASCADE, sku UNIQUE, size, color_name, color_hex,
            price_override NUMERIC(10,2) NULL >0, physical_stock INT >=0, reserved_stock INT >=0,
            min_stock INT NULL >=0, is_active, timestamps,
            UNIQUE (product_id, coalesce(size,''), coalesce(color_name,'')))
product_images (id, product_id -> products CASCADE, variant_id NULL -> variants SET NULL,
            storage_path, alt_text, display_order, is_primary, created_at,
            índice único parcial: um is_primary=true por produto)
user_roles (user_id -> auth.users, role ENUM(admin)) + função has_role()
```
- **Categorias sem ciclos:** uma verificação no banco impede que uma categoria seja ligada como filha dela mesma ou de uma subcategoria sua.
- **Exclusão de categorias:** a ligação produto→categoria é `RESTRICT`, então o banco não deixa excluir uma categoria que tenha produtos. A ação normal no painel é desativar.
- **Variante padrão:** um produto sem tamanho nem cor ganha automaticamente uma variante única ao ser salvo.
- **Estoque:** as regras da Etapa 1 continuam iguais (disponível = físico − reservado; o mínimo da variante, inclusive zero, substitui o mínimo padrão; vazio herda o padrão). O campo de reservado existe, mas não há fluxo de reserva nesta etapa.
- A atualização de `updated_at` é automática.

## 4. Autenticação e segurança
- **Login:** e-mail e senha reais, numa página `/admin/login`. Não há cadastro público pela loja.
- **Permissão de administradora:** fica numa tabela separada (`user_roles`), consultada pela função `has_role()`.
- **Regras de acesso no banco:**
  - Visitantes só leem categorias ativas e produtos com status "active", com as variantes e imagens deles.
  - Gravação só para quem tem a permissão de administradora.
  - Nenhuma gravação pública.
- **Proteção do painel:** as rotas `/admin/*` ficam numa área protegida que exige login e a permissão de administradora. Cada função do servidor também confere a sessão, e o banco aplica as regras de acesso de novo.
- **Imagens:** um local de armazenamento privado (`product-images`), detalhado na seção 7b. Envio, troca e exclusão só para administradoras. O tamanho máximo fica configurável (padrão de 5 MB). Formatos aceitos: JPG, PNG e WebP.
- **Primeira administradora:** ela cria o usuário pelo painel do Supabase (Authentication → Add user) e depois roda uma linha SQL documentada para dar a permissão. Nenhuma credencial fica no código.

## 5. Telas do painel (layout próprio, com menu lateral que vira gaveta no celular)
- `/admin/login`
- `/admin`: cartões com produtos cadastrados, publicados, em rascunho, variantes com estoque baixo e variantes esgotadas.
- `/admin/produtos`: tabela com miniatura, nome, SKU, categoria, preço, status e estoque disponível. Tem filtros por categoria e status, busca, ordenação e as ações de editar, publicar, despublicar (volta para rascunho) e arquivar.
- `/admin/produtos/novo` e `/admin/produtos/$id`: um único formulário compartilhado, com 6 abas:
  1. Informações gerais.
  2. Preços.
  3. Imagens: envio, pré-visualização, escolha da imagem principal, ordenação com setas para cima e para baixo, e texto alternativo.
  4. Tamanhos e cores: um gerador de combinações e uma tabela editável com SKU e preço próprio de cada variante.
  5. Estoque: quantidade física e mínimo por variante, com selos de esgotado, baixo e normal.
  6. Publicação: salvar como rascunho ou publicar.

  O formulário mostra mensagens claras em português e avisa antes de sair da página com alterações não salvas.
- `/admin/categorias`: lista em árvore, criação e edição em janela, subcategoria, ordem com setas e opção de ativar ou desativar.

## 6. Integração com a loja pública
- O catálogo de demonstração dá lugar a um catálogo ligado ao banco, com o mesmo contrato.
- As telas públicas continuam praticamente iguais. Só mudam o nome do status e a origem das imagens: quando não houver foto, aparece o fundo simples que já existe hoje.
- **Os 8 produtos demonstrativos:**
  - Não vão para o banco comercial.
  - Os arquivos continuam no projeto como referência.
  - A loja continua em modo demonstrativo até a sua aprovação, como explicado na seção 7b.
- **Testes e migração:**
  - Um arquivo opcional e separado de carga de dados para testes, que só é executado se você aprovar. Ele cria produtos marcados como teste, que podem ser arquivados depois.
  - Um passo a passo para cadastrar o catálogo real.

## 7. Dependências e riscos
- **Dependências:**
  - Conexão do Supabase (externo ou Cloud). É o bloqueio para começar.
  - O pacote `@supabase/supabase-js`.
- **Riscos:**
  - **Imagens órfãs:** imagens enviadas cujo produto acabou não sendo salvo. Para evitar, o envio fica numa pasta temporária por produto, a exclusão é feita quando o salvamento falha e uma limpeza documentada fica para depois.
  - **Saídas com variantes:** se você remover uma variante que já existe, ela é desativada em vez de apagada, para preservar o histórico futuro.
  - **Supabase externo:** se você conectar seu próprio Supabase, as migrações precisam ser aplicadas na sua conta. O caminho é documentado.

## 7b. Ajustes da revisão

**Transição do catálogo demonstrativo**
- A escolha da fonte do catálogo fica num ajuste central (`catalogSource: "demo" | "database"`, em `config/store.ts`). As duas fontes seguem o mesmo contrato CatalogRepository.
- O padrão continua "demo" até você validar o painel e aprovar a troca. Enquanto isso, a loja pública segue igual à Etapa 1.
- Os produtos fictícios nunca são gravados no banco, então os dois catálogos não se misturam.
- O painel sempre trabalha com o banco real e mostra um aviso quando a loja ainda está em modo demonstrativo.

**Segurança e permissões**
- Todas as tabelas expostas têm RLS ativada e permissões explícitas: leitura para visitantes só onde houver uma regra pública, e gravação só para a administradora.
- As variantes e imagens de um produto só podem ser lidas por visitantes quando o produto está "active" e a categoria dele está ativa. Isso vale para todos os metadados.
- **Imagens:** o local de armazenamento é **privado**.
  - Uma regra de leitura libera um arquivo para visitantes só quando ele pertence a um produto ativo.
  - A loja exibe as fotos por links assinados, gerados no servidor e com validade (por exemplo, 24 h).
  - Fotos de produtos em rascunho ou arquivados não ficam acessíveis ao público.
  - Limitação documentada: um link já gerado continua válido até expirar, mesmo que o produto seja despublicado. Por isso a validade é curta e configurável.
- **Tabela `user_roles`:**
  - RLS ativada, sem nenhuma regra de gravação. Só a gestão direta pelo painel do Supabase consegue alterá-la.
  - Uma usuária logada só consegue ler a própria linha.
- **Função `has_role()`:**
  - Usa `SECURITY DEFINER`, com `search_path` fixado em `public` e retorno apenas de verdadeiro ou falso.
  - A permissão de execução é retirada de visitantes e dada só a usuárias logadas.

**Autenticação administrativa**
- A sessão fica no navegador, guardada pelo cliente oficial do Supabase. Cada chamada às funções do servidor envia o token de acesso da sessão.
- No servidor, um verificador confere o token a cada operação e cria um cliente com a identidade da administradora. Assim, todas as gravações respeitam as regras de acesso do banco.
- Depois, cada operação do painel confere `has_role(admin)` antes de agir.
- A chave privilegiada não é usada em nenhuma função do painel.
- O fluxo completo (sessão no navegador → token na chamada → verificação no servidor → regras do banco) fica documentado em `docs/ARQUITETURA.md`.

**Integridade das variantes**
- Ao salvar, as variantes existentes são atualizadas pelo `id`, não recriadas. Só combinações novas geram variantes novas.
- Remover uma variante que já existe a desativa, sem apagar. Assim, as imagens associadas continuam ligadas a ela.
- Uma regra no banco impede ativar um produto, ou mantê-lo ativo, sem ao menos uma variante ativa válida. O formulário mostra a mensagem correspondente.
- Imagens ligadas a uma variante desativada continuam ligadas e voltam a aparecer se ela for reativada.

## 8. Sequência (para economizar créditos)
0. Orientar a conexão do Supabase externo e confirmar que ela funciona.
1. Conectar a infraestrutura e criar uma migração única: tabelas, restrições, regras de acesso, permissões, armazenamento de imagens e função `has_role`.
2. Tipos, a nova implementação de CatalogRepository e os ajustes mínimos nas telas públicas.
3. Login, área protegida e layout do painel.
4. Categorias.
5. Formulário de produto completo e listagem.
6. Resumo do `/admin`.
7. Testes automáticos:
   - Regras de preço e de estoque mínimo.
   - Criação das variantes.
   - Impedimento de ciclos entre categorias.
8. Testes de banco:
   - SKU duplicado.
   - Combinação de variante duplicada.
   - Visitante sem acesso a rascunhos.
   - Visitante sem acesso à gravação.
9. Verificação no navegador, em computador e celular, do cadastro, da publicação e da exibição na loja.
10. Documentação: `docs/ARQUITETURA.md` (modelo, regras de acesso, imagens, migrações, primeira administradora e portabilidade) e `AGENTS.md`.

## Fora do escopo
Carrinho, favoritos, checkout, pagamentos, frete, pedidos, clientes, fornecedores, movimentações de estoque, relatórios e atacado.
