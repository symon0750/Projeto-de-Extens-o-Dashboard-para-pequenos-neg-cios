# Plataforma de Análise de Dados para Pequenos Negócios

> **Parte I — Especificação geral do sistema**  
> Status: especificação geral aprovada para orientar a documentação dos módulos e a implementação incremental.  
> Idioma da documentação: português brasileiro.

Esta parte do README estabelece o que a plataforma deverá oferecer, os requisitos funcionais, os casos de uso, os modelos gerais do sistema e a arquitetura técnica de referência. A Parte II deverá detalhar cada módulo na ordem de implementação, fazendo referência aos identificadores, casos de uso e diagramas definidos aqui.

## Convenções

- **MVP:** funcionalidade prevista para a primeira versão funcional.
- **Evolução:** funcionalidade planejada para uma etapa posterior, após validação do núcleo do produto.
- **Fora do escopo inicial:** capacidade que não será implementada no MVP e não deve ser adicionada sem revisão explícita do escopo.
- Os identificadores `RF`, `KPI`, `UC` e `DP` devem ser preservados quando outras partes do README fizerem referência a eles.
- As versões exatas das dependências serão registradas em `package-lock.json` quando o projeto for inicializado. As linhas principais indicadas na stack devem ser mantidas, salvo decisão técnica justificada e aprovada.

---

# 1. Funcionalidades do sistema

## 1.1. Visão geral e objetivo

A plataforma será uma aplicação web de **análise de dados comerciais para pequenos comerciantes e varejistas**. Seu elemento central será um dashboard que transforma registros de produtos, vendas e estoque em indicadores, gráficos, relatórios e análises estatísticas compreensíveis.

O sistema não tem como objetivo ser um ERP completo. As operações de cadastro e registro existem principalmente para fornecer dados confiáveis às ferramentas de visualização e análise.

O comerciante deverá conseguir:

1. Cadastrar e organizar os produtos comercializados.
2. Registrar vendas e movimentações de estoque manualmente.
3. Importar dados a partir de planilhas que respeitem o modelo oficial da plataforma.
4. Consultar indicadores gerais do estabelecimento.
5. Investigar o comportamento de vendas por produto, categoria e período.
6. Utilizar medidas estatísticas e visualizações para compreender padrões, variações e possíveis associações.
7. Consultar e exportar registros e relatórios.

**Princípio central do produto:** cada funcionalidade operacional deverá contribuir para gerar, organizar, preservar ou apresentar dados úteis à análise comercial.

## 1.2. Usuário principal

**Comerciante:** pessoa responsável por utilizar a plataforma para acompanhar os dados de seu estabelecimento. É o ator principal dos casos de uso.

**Decisão para o MVP:** cada conta autenticada pertencerá a um único comerciante e estará associada a um único estabelecimento. Cada estabelecimento terá um único usuário proprietário. Não haverá, nesta versão, múltiplos estabelecimentos por conta, funcionários, convites ou diferentes níveis de permissão dentro de um estabelecimento.

A autenticação será realizada por e-mail e senha, com recuperação de senha. A identidade será gerenciada pelo Supabase Auth; o registro do estabelecimento manterá uma referência única ao usuário proprietário. Todos os dados comerciais deverão ser isolados por estabelecimento por meio de políticas de segurança no banco (RLS).

## 1.3. Áreas funcionais e requisitos

Os requisitos abaixo descrevem capacidades do sistema, não a ordem de implementação. A divisão definitiva em módulos será apresentada na Parte II.

### 1.3.1. Acesso e estabelecimento

| ID | Requisito | Prioridade |
|---|---|---|
| RF-001 | Permitir que o comerciante crie uma conta com e-mail e senha, autentique-se e recupere o acesso, incluindo o fluxo de redefinição de senha. | MVP |
| RF-002 | Associar os registros comerciais ao estabelecimento correspondente e impedir o acesso indevido aos dados de outro estabelecimento. | MVP |
| RF-003 | Permitir consultar e atualizar as informações básicas do estabelecimento. | MVP |
| RF-055 | Permitir configurar os dias habituais de funcionamento do estabelecimento, com vigência por período. | MVP |
| RF-061 | Permitir que um novo comerciante crie uma conta e cadastre o estabelecimento inicial associado à conta. | MVP |
| RF-062 | Permitir declarar a data a partir da qual o comerciante considera completo o registro manual de vendas na plataforma, para apoiar a identificação de dias sem venda. | MVP |

### 1.3.2. Categorias e produtos

| ID | Requisito | Prioridade |
|---|---|---|
| RF-004 | Permitir cadastrar, consultar, editar e organizar categorias de produtos. | MVP |
| RF-005 | Permitir cadastrar, consultar, pesquisar e editar produtos. | MVP |
| RF-006 | Registrar, para cada produto, código de referência único no estabelecimento, nome, categoria, unidade de medida, preço de venda, custo unitário quando conhecido, saldo atual de estoque (mantido em sincronia com o histórico de movimentações), estoque mínimo e situação (ativo/inativo). | MVP |
| RF-007 | Permitir desativar produtos sem apagar os registros históricos de vendas e movimentações associados. | MVP |
| RF-008 | Preservar em cada item de venda o preço praticado, o desconto e, quando conhecido, o custo unitário no momento da transação, sem alterar o histórico quando o cadastro atual for modificado. | MVP |

### 1.3.3. Estoque

| ID | Requisito | Prioridade |
|---|---|---|
| RF-009 | Permitir consultar a quantidade atual disponível de cada produto. | MVP |
| RF-010 | Permitir registrar entradas de estoque, ajustes e perdas. | MVP |
| RF-011 | Manter histórico das movimentações, incluindo estabelecimento, produto, tipo, quantidade com sinal (entrada positiva e saída negativa), data e origem da operação. | MVP |
| RF-012 | Atualizar o estoque automaticamente quando uma venda realizada na plataforma for concluída. | MVP |
| RF-013 | Impedir a conclusão de uma venda quando a quantidade solicitada superar o estoque disponível; estoque negativo não é permitido no MVP. | MVP |
| RF-014 | Identificar produtos com estoque baixo e produtos sem estoque. | MVP |

### 1.3.4. Vendas

| ID | Requisito | Prioridade |
|---|---|---|
| RF-015 | Permitir registrar uma venda contendo um ou mais produtos. | MVP |
| RF-016 | Registrar em cada item da venda o produto, a quantidade, o preço unitário praticado, o desconto aplicável e o subtotal. | MVP |
| RF-017 | Calcular automaticamente os subtotais e o valor final da venda. | MVP |
| RF-018 | Registrar data e hora da transação e sua origem (registro manual ou importação). | MVP |
| RF-019 | Permitir consultar o histórico de vendas e os detalhes de cada transação, com filtros por período e produto. | MVP |
| RF-020 | Garantir que o registro da venda, de seus itens, das movimentações correspondentes e da atualização do saldo sejam confirmados como uma única transação. | MVP |
| RF-054 | Permitir cancelar integralmente uma venda concluída, preservando o registro original, o motivo e o tratamento dado aos itens devolvidos. | MVP |

### 1.3.5. Dashboard geral

| ID | Requisito | Prioridade |
|---|---|---|
| RF-021 | Apresentar uma visão consolidada do desempenho comercial do estabelecimento. | MVP |
| RF-022 | Apresentar faturamento, quantidade de vendas, quantidades comercializadas por unidade de medida e ticket médio no período selecionado. | MVP |
| RF-023 | Apresentar ranking de produtos por quantidade vendida, respeitando as unidades de medida, e, quando disponível, desempenho por categoria. | MVP |
| RF-024 | Apresentar gráficos de evolução das vendas/faturamento ao longo do tempo. | MVP |
| RF-025 | Apresentar alertas e informações sobre produtos com estoque baixo ou zerado. | MVP |
| RF-026 | Permitir filtrar os indicadores comerciais por período. | MVP |
| RF-027 | Manter os indicadores de situação atual do estoque independentes do filtro temporal aplicado aos indicadores de vendas. | MVP |

### 1.3.6. Análise estatística e temporal

| ID | Requisito | Prioridade |
|---|---|---|
| RF-028 | Permitir selecionar um produto, vários produtos ou todos os produtos para análise. | MVP |
| RF-029 | Permitir filtrar análises por categoria e intervalo de datas. | MVP |
| RF-030 | Permitir selecionar a variável analisada, como quantidade vendida, faturamento ou preço praticado, conforme a técnica utilizada. | MVP |
| RF-031 | Permitir agrupar séries temporais por dia, semana ou mês. | MVP |
| RF-032 | Calcular medidas descritivas: média, mediana, moda, mínimo, máximo, amplitude, variância, desvio padrão, coeficiente de variação e quartis. | MVP |
| RF-033 | Apresentar histogramas e diagramas de caixa (box plots) quando o tipo e a quantidade de observações permitirem uma visualização útil. | MVP |
| RF-034 | Disponibilizar análise de assimetria e curtose como medidas descritivas avançadas. | Evolução |
| RF-035 | Permitir observar tendências e padrões recorrentes por dia da semana e por mês. | MVP |
| RF-036 | Sinalizar possíveis padrões sazonais somente quando houver histórico suficiente para comparar ciclos recorrentes, sem tratar um pico isolado como prova de sazonalidade. | Evolução |
| RF-037 | Permitir análises de associação entre variáveis por correlação de Pearson ou Spearman, quando os dados e os pressupostos forem adequados. | Evolução |
| RF-038 | Permitir teste qui-quadrado de associação entre variáveis categóricas somente quando seus pressupostos forem atendidos. | Evolução |
| RF-039 | Exibir explicações acessíveis sobre o significado dos indicadores e medidas estatísticas, incluindo limitações relevantes de interpretação. | MVP |

**Regras para análises com vários produtos:** quando as unidades ou características dos produtos não forem comparáveis, o sistema não deverá somar quantidades de maneira que produza uma interpretação enganosa. Deverá apresentar séries separadas por produto ou utilizar uma medida comparável, como faturamento ou participação percentual, quando apropriado.

**Regra para observações sem venda e cobertura histórica:** O comerciante configurará seus dias habituais de funcionamento e poderá declarar a data a partir da qual considera completo o registro manual de vendas na plataforma. Um dia sem venda somente poderá ser convertido em observação igual a zero quando for dia de funcionamento e estiver dentro de um período com cobertura confirmada: para vendas importadas, o lote deverá registrar o intervalo e a declaração de completude; para vendas registradas manualmente, deverá existir uma data inicial de cobertura declarada pelo comerciante. Ausência de informação fora desses períodos não será convertida silenciosamente em zero. Quando a cobertura não for confirmada, as análises deverão sinalizar a limitação e não inferir dias sem venda.

**Convenções estatísticas:** variância e desvio padrão utilizarão inicialmente a fórmula populacional para descrever o conjunto de observações selecionado. Quartis utilizarão o método de interpolação linear R-7. As telas deverão informar o número de observações (`n`) utilizado. Não haverá um tamanho mínimo universal para todas as técnicas: cada medida, gráfico ou teste deverá ter critérios próprios de adequação, documentados e testados antes da implementação.

**Sazonalidade:** padrões por dia da semana e por mês poderão ser explorados na análise temporal quando houver cobertura adequada. Um possível padrão sazonal anual só poderá ser sinalizado como indício após pelo menos dois ciclos anuais completos e comparáveis; três ou mais ciclos são preferíveis para uma interpretação mais consistente. Mesmo assim, o sistema não deverá afirmar que um padrão foi comprovado apenas pela repetição observada.

**Limites de interpretação:** correlação não demonstra causalidade. Um resultado estatístico não deverá ser apresentado como explicação causal para a variação das vendas. Técnicas inferenciais e testes deverão ser oferecidos somente quando os pressupostos aplicáveis forem verificados.

### 1.3.7. Relatórios

| ID | Requisito | Prioridade |
|---|---|---|
| RF-040 | Permitir consultar relatórios de vendas, produtos e estoque. | MVP |
| RF-041 | Permitir aplicar filtros de período, produto e categoria aos relatórios quando pertinentes. | MVP |
| RF-042 | Permitir exportar os registros e relatórios disponibilizados ao comerciante. | MVP |

### 1.3.8. Importação e exportação de planilhas

| ID | Requisito | Prioridade |
|---|---|---|
| RF-043 | Disponibilizar modelos oficiais de planilha para preenchimento externo. | MVP |
| RF-044 | Aceitar somente planilhas que respeitem a estrutura e as regras do modelo oficial da plataforma. | MVP |
| RF-045 | Permitir importar cadastro de produtos, histórico de vendas e posição atual do estoque. | MVP |
| RF-046 | Validar estrutura, campos obrigatórios, tipos de dados, referências e consistência dos registros antes de confirmar a importação. | MVP |
| RF-047 | Apresentar uma prévia dos registros e os erros ou avisos encontrados antes da confirmação. | MVP |
| RF-048 | Permitir que o comerciante confirme ou cancele a importação depois de visualizar a prévia. | MVP |
| RF-049 | Registrar a importação como uma operação identificável, permitindo consultar seu resultado. | MVP |
| RF-050 | Garantir que vendas históricas importadas alimentem as análises sem gerar novas baixas no estoque atual. | MVP |
| RF-051 | Permitir importar a posição atual do estoque separadamente do histórico de vendas. | MVP |
| RF-052 | Exportar dados em estrutura compatível com os modelos oficiais, permitindo uma futura reimportação dos dados exportados. | MVP |
| RF-053 | Identificar possíveis duplicidades em importações sucessivas e informar o resultado ao comerciante antes da confirmação. | MVP |
| RF-056 | Aceitar exclusivamente arquivos XLSX que correspondam a um modelo oficial versionado da plataforma. | MVP |
| RF-057 | Registrar, para cada importação de vendas históricas, o período coberto e se o comerciante confirma a completude dos registros nesse intervalo. | MVP |
| RF-058 | Executar a gravação de novos registros de um lote de importação de forma atômica, sem importação parcial silenciosa. | MVP |
| RF-059 | Tratar reimportações idênticas como duplicidades sem inserir registros novamente e rejeitar conflitos de mesma chave com conteúdo diferente. | MVP |
| RF-060 | Permitir importar a posição inicial do estoque somente para produtos sem histórico de movimentações; alterações posteriores deverão utilizar ajustes de estoque. | MVP |

**Decisões de importação e exportação aprovadas:**

- O formato aceito no MVP será exclusivamente `.xlsx` (Excel). Arquivos `.xls`, `.csv`, `.ods` e planilhas de estrutura arbitrária não serão aceitos.
- A plataforma disponibilizará três modelos oficiais: catálogo de produtos/categorias, vendas históricas e posição atual do estoque. Cada arquivo terá uma aba de instruções e identificação de versão do modelo.
- O modelo de catálogo terá abas `INSTRUCOES`, `CATEGORIAS` e `PRODUTOS`; a aba `PRODUTOS` conterá os dados cadastrais e não substituirá a importação separada de saldo inicial de estoque. No cadastro manual, eventual quantidade inicial será registrada como movimentação de abertura. O modelo de vendas históricas terá uma linha por item vendido; itens da mesma transação compartilharão o mesmo código externo de venda e cada item terá um código externo próprio. Cada linha conterá data/hora da venda, situação da transação, código do produto, quantidade, preço praticado e desconto. Para vendas canceladas, também serão exigidos data/hora e motivo do cancelamento; elas serão importadas como histórico cancelado e não participarão dos KPIs. O modelo de estoque terá uma linha por produto, a quantidade atual e a data de referência.
- O comerciante poderá preencher os modelos fora da plataforma, mesmo que nunca a tenha utilizado, desde que mantenha a estrutura e as regras oficiais.
- O código de referência do produto será único dentro do estabelecimento. Produtos cadastrados manualmente receberão um código gerado pelo sistema, que também poderá ser utilizado nas planilhas. O saldo inicial informado no cadastro manual será registrado como uma movimentação de abertura; o saldo atual não será alterado diretamente sem um registro correspondente no histórico.
- Vendas históricas importadas deverão possuir um código externo estável por transação. Cada linha/item também deverá possuir um código externo estável de item. O código da transação agrupa as linhas da mesma venda; o código do item identifica unicamente cada linha dentro da transação. Esses identificadores serão usados para reconhecer reimportações e impedir duplicidades sem confundir itens diferentes da mesma venda.
- Categorias com o mesmo nome normalizado dentro do estabelecimento serão reutilizadas durante a importação do catálogo; categorias ausentes no cadastro poderão ser criadas a partir da aba `CATEGORIAS` do modelo.
- Na importação histórica, várias linhas podem compartilhar o mesmo código externo de venda, pois representam itens de uma mesma transação. Cada código externo de item deverá ser único dentro da venda. Uma repetição idêntica de uma linha no mesmo arquivo será apontada como duplicidade e não será gravada duas vezes; o mesmo código de item com conteúdo diferente será conflito. O mesmo código de venda aparecerá em várias linhas quando a transação contiver vários itens. Reimportar uma venda com o mesmo código externo e o mesmo conjunto normalizado de itens será tratado como duplicidade idêntica: não será inserida novamente e será contabilizada no resultado. A mesma chave de venda com conteúdo diferente, ou um código externo de item repetido de forma conflitante, será conflito e bloqueará o lote. Duplicidades de produto ou de outros registros serão identificadas pelas respectivas chaves estáveis.
- A importação apresentará uma prévia com registros novos, duplicidades idênticas, avisos e erros. Erros impeditivos ou conflitos bloquearão a confirmação. Depois da confirmação, todos os novos registros do lote serão gravados em uma única transação; não haverá importação parcial silenciosa.
- A importação da posição atual do estoque será permitida como carga inicial para produtos sem histórico de movimentações. Para produtos que já possuam movimentações, o saldo não será sobrescrito por importação; alterações posteriores deverão ser registradas como ajustes de estoque.
- Importar vendas históricas não criará baixas de estoque. A posição atual será informada separadamente por meio do modelo de estoque.
- Para vendas históricas, o comerciante informará o período coberto e se o arquivo contém todas as vendas desse período. Essa declaração será armazenada com o lote de importação e usada para avaliar a cobertura das análises temporais.
- Os dados estruturados exportados pela plataforma utilizarão a estrutura oficial correspondente e poderão ser reimportados. Relatórios exportados para consulta poderão conter filtros e agregações e não serão necessariamente reimportáveis.
- O formato de exportação do MVP será `.xlsx`.

### 1.3.9. Indicadores comerciais (KPIs)

Os indicadores abaixo são distintos das medidas estatísticas. KPI é um indicador utilizado para acompanhar o desempenho do negócio; média, mediana, variância e outras medidas são ferramentas estatísticas usadas para explorar os dados.

| ID | Indicador | Definição inicial |
|---|---|---|
| KPI-001 | Faturamento no período | Soma dos valores finais das vendas válidas no período, considerando os descontos registrados. |
| KPI-002 | Quantidade de vendas | Número de transações válidas concluídas no período. |
| KPI-003 | Quantidade comercializada | Soma das quantidades vendidas, apresentada por produto e unidade de medida. Quantidades de unidades incompatíveis não serão somadas em um único total. |
| KPI-004 | Ticket médio | Faturamento dividido pela quantidade de vendas válidas no período. |
| KPI-005 | Produtos mais vendidos | Ranking pela quantidade vendida, apresentado separadamente por unidade de medida compatível; para comparação entre produtos com unidades diferentes, oferecer ranking por faturamento ou frequência de transações que contêm o produto. |
| KPI-006 | Produtos com estoque baixo | Produtos ativos cuja quantidade disponível é maior que zero e menor ou igual ao estoque mínimo configurado. |
| KPI-007 | Produtos sem estoque | Produtos ativos cuja quantidade disponível é igual a zero. |
| KPI-008 | Valor estimado do estoque | Soma da quantidade atual multiplicada pelo custo unitário conhecido de cada produto. O resultado deverá indicar quando houver produtos sem custo informado. |

**Fórmulas e regras de cálculo:**

- **Faturamento:** soma dos subtotais dos itens das vendas válidas no período. Para cada item, `subtotal = (quantidade × preço unitário praticado) − desconto total`.
- **Quantidade de vendas:** contagem de transações válidas concluídas no período.
- **Quantidade comercializada:** soma das quantidades dos itens das vendas válidas, sempre segmentada por produto ou unidade de medida compatível. Não somar, por exemplo, quilogramas e unidades.
- **Ticket médio:** `faturamento ÷ quantidade de vendas`. Quando não houver vendas válidas, o indicador será apresentado como indisponível, e não como zero.
- **Produtos mais vendidos:** agrupar por produto e ordenar pela quantidade comercializada dentro de grupos de unidades comparáveis. Para comparar produtos com unidades diferentes, utilizar faturamento ou frequência de transações que contêm o produto, sem comparar quilogramas com unidades, litros ou metros.
- **Estoque baixo:** contagem de produtos ativos com `0 < estoque atual ≤ estoque mínimo`.
- **Sem estoque:** contagem de produtos ativos com `estoque atual = 0`.
- **Valor estimado do estoque:** `soma(estoque atual × custo unitário atual conhecido)`. A interface deverá informar quando houver produtos sem custo conhecido.
- O faturamento considera o valor final registrado após os descontos conhecidos. Tributos, taxas de pagamento, despesas e lucro não fazem parte do cálculo inicial.
- Somente vendas concluídas e não canceladas entram nos KPIs de vendas. Vendas canceladas permanecem no histórico para auditoria, mas são excluídas dos indicadores comerciais.
- O filtro temporal dos KPIs de vendas não altera a quantidade atual nem o valor atual do estoque.
- Quantidades serão armazenadas com até três casas decimais para permitir produtos vendidos por peso, volume ou comprimento. Cada produto terá uma unidade de medida única: `un`, `kg`, `g`, `L`, `mL` ou `m`; quando a unidade for `un`, a quantidade deverá ser inteira. Não haverá conversão automática entre unidades no MVP.
- Preços, custos e descontos serão expressos em reais (BRL), com precisão monetária de duas casas decimais. A quantidade poderá usar até três casas decimais.
- O KPI-008 somará somente o valor do estoque dos produtos cujo custo unitário atual seja conhecido e informará quantos produtos ficaram sem valorização por ausência de custo.

### 1.3.10. Técnicas estatísticas consideradas

| Técnica | Finalidade | Situação |
|---|---|---|
| Média, mediana e moda | Descrever o comportamento central das observações. | MVP |
| Mínimo, máximo e amplitude | Descrever os extremos e a extensão dos valores. | MVP |
| Variância e desvio padrão | Medir a dispersão dos valores. | MVP |
| Coeficiente de variação | Comparar dispersão relativa quando a média for diferente de zero e a razão fizer sentido. | MVP |
| Quartis | Descrever a distribuição das observações. | MVP |
| Histograma e box plot | Visualizar distribuição, dispersão e possíveis valores atípicos. | MVP |
| Assimetria e curtose | Caracterizar aspectos da distribuição. | Evolução |
| Análise temporal | Comparar séries por dia, semana e mês. | MVP |
| Sazonalidade | Investigar padrões que se repetem em ciclos. | Evolução; requer histórico suficiente |
| Pearson e Spearman | Investigar associação entre variáveis quantitativas. | Evolução; requer validação dos pressupostos |
| Qui-quadrado | Investigar associação entre variáveis categóricas. | Evolução; requer validação das frequências esperadas |

As distribuições binomial, Poisson, hipergeométrica, normal, exponencial e Weibull, o teorema de Bayes, a amostragem probabilística e os procedimentos de inferência não fazem parte do escopo inicial. Poderão ser avaliados futuramente se surgir uma pergunta comercial concreta que justifique sua aplicação e houver dados adequados.

---

# 2. Casos de uso

## 2.1. Atores

| Ator | Descrição |
|---|---|
| **Comerciante** | Usuário autorizado que cadastra produtos, registra vendas e movimentações, consulta o dashboard, realiza análises, importa planilhas e exporta informações. |

Não há, nesta versão, um ator administrativo da plataforma com funcionalidades próprias especificadas. Cada conta autenticada estará associada a um único estabelecimento e cada estabelecimento terá um único usuário proprietário. Gestão de equipe, múltiplos usuários e múltiplos estabelecimentos por conta estão fora do escopo inicial.

## 2.2. Catálogo de casos de uso

| ID | Caso de uso | Ator principal | Requisitos relacionados |
|---|---|---|---|
| UC-001 | Autenticar-se | Comerciante | RF-001, RF-002 |
| UC-002 | Gerenciar categorias | Comerciante | RF-004 |
| UC-003 | Gerenciar produtos | Comerciante | RF-005 a RF-008 |
| UC-004 | Registrar movimentação de estoque | Comerciante | RF-009 a RF-011 |
| UC-005 | Registrar venda | Comerciante | RF-012, RF-015 a RF-020 |
| UC-006 | Consultar histórico de vendas | Comerciante | RF-019 |
| UC-007 | Consultar estoque | Comerciante | RF-009, RF-014 |
| UC-008 | Visualizar dashboard geral | Comerciante | RF-021 a RF-025 |
| UC-009 | Filtrar indicadores do dashboard | Comerciante | RF-026, RF-027 |
| UC-010 | Analisar dados comerciais | Comerciante | RF-028 a RF-039 |
| UC-011 | Consultar explicação de indicador ou medida | Comerciante | RF-039 |
| UC-012 | Consultar relatórios | Comerciante | RF-040, RF-041 |
| UC-013 | Baixar modelo de planilha | Comerciante | RF-043 |
| UC-014 | Importar planilha | Comerciante | RF-044 a RF-051, RF-053, RF-056 a RF-060 |
| UC-015 | Exportar dados ou relatório | Comerciante | RF-042, RF-052 |
| UC-016 | Cancelar venda | Comerciante | RF-054 |
| UC-017 | Configurar dias de funcionamento e cobertura manual | Comerciante | RF-055, RF-062 |
| UC-018 | Atualizar dados do estabelecimento | Comerciante | RF-003 |
| UC-019 | Criar conta e configurar estabelecimento | Comerciante | RF-001, RF-002, RF-061 |
| UC-020 | Recuperar senha | Comerciante | RF-001 |

## 2.3. Descrição dos casos de uso

As descrições seguem um formato uniforme: objetivo, ator, pré-condições, fluxo principal, fluxos alternativos/exceções e pós-condições. Os casos serão detalhados ou ajustados quando os módulos forem especificados na Parte II.

### UC-001 — Autenticar-se

- **Objetivo:** permitir que o comerciante acesse a plataforma e os dados aos quais possui autorização.
- **Ator principal:** Comerciante.
- **Pré-condições:** o comerciante possui uma conta válida e a plataforma está disponível.
- **Fluxo principal:** (1) O comerciante acessa a tela de entrada. (2) Informa suas credenciais. (3) O sistema valida as credenciais. (4) O sistema identifica o estabelecimento associado e apresenta a área principal.
- **Fluxos alternativos/exceções:** (a) Credenciais inválidas: o sistema informa que o acesso não foi autorizado e permite nova tentativa. (b) Conta indisponível ou não confirmada: o sistema informa a situação e não concede acesso. (c) Falha de conexão: o sistema informa que não foi possível concluir a autenticação.
- **Pós-condições:** sessão autenticada e contexto de estabelecimento definido; nenhum dado de outro estabelecimento é disponibilizado.

### UC-002 — Gerenciar categorias

- **Objetivo:** organizar produtos em categorias para facilitar consultas e análises agrupadas.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado.
- **Fluxo principal:** (1) O comerciante acessa o gerenciamento de categorias. (2) Consulta as categorias existentes. (3) Escolhe cadastrar ou editar uma categoria. (4) Informa ou altera o nome e confirma. (5) O sistema valida e salva a alteração.
- **Fluxos alternativos/exceções:** (a) Nome obrigatório ausente ou inválido: o sistema solicita correção. (b) Categoria com o mesmo nome no estabelecimento: o sistema informa a duplicidade conforme a regra de comparação definida. (c) Categoria associada a produtos: sua remoção não poderá apagar ou comprometer o histórico; a política de desativação ou reatribuição deverá ser aplicada.
- **Pós-condições:** categorias atualizadas e disponíveis para classificação dos produtos.

### UC-003 — Gerenciar produtos

- **Objetivo:** manter o catálogo de produtos utilizado nas vendas, no estoque e nas análises.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; categorias disponíveis ou possibilidade de cadastrar uma categoria.
- **Fluxo principal:** (1) O comerciante acessa produtos. (2) Consulta, pesquisa ou filtra o catálogo. (3) Seleciona cadastrar ou editar. (4) Informa nome, categoria, preço de venda e, quando conhecido, custo unitário, estoque mínimo e quantidade inicial. (5) O sistema valida os dados e salva o produto. (6) Se houver quantidade inicial, o sistema registra uma movimentação de abertura de estoque na mesma operação lógica, em vez de alterar o saldo sem histórico. (7) O produto passa a estar disponível para as operações permitidas.
- **Fluxos alternativos/exceções:** (a) Campo obrigatório, unidade não permitida ou valor numérico inválido: o sistema solicita correção. (b) Código de referência já utilizado no estabelecimento: o sistema informa a duplicidade. (c) Produto já utilizado em vendas ou movimentações: o sistema não o apaga fisicamente; permite desativá-lo, preservando o histórico.
- **Pós-condições:** catálogo atualizado; se houver saldo inicial, ele estará representado por uma movimentação de abertura; dados históricos relacionados ao produto permanecem íntegros.

### UC-004 — Registrar movimentação de estoque

- **Objetivo:** registrar alterações no estoque que não sejam consequência automática de uma venda.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; produto cadastrado e ativo.
- **Fluxo principal:** (1) O comerciante seleciona o produto. (2) Escolhe o tipo de movimentação, como entrada, ajuste ou perda. (3) Informa a quantidade, a data e uma observação quando necessária. (4) O sistema valida a operação. (5) O sistema atualiza o saldo e registra a movimentação no histórico.
- **Fluxos alternativos/exceções:** (a) Quantidade inválida ou igual a zero: o sistema rejeita o registro. (b) Ajuste que produziria saldo negativo: o sistema rejeita ou solicita correção. (c) Falha ao salvar saldo ou histórico: toda a operação deve ser revertida.
- **Pós-condições:** saldo atualizado e movimentação registrada de forma consistente.

### UC-005 — Registrar venda

- **Objetivo:** registrar uma transação comercial com um ou mais produtos e atualizar o estoque correspondente.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; produtos cadastrados e ativos; quantidades disponíveis.
- **Fluxo principal:** (1) O comerciante inicia uma venda. (2) Seleciona um ou mais produtos. (3) Informa a quantidade de cada produto e os descontos aplicáveis. (4) O sistema apresenta os subtotais e o total. (5) O comerciante confere e confirma. (6) O sistema valida novamente as quantidades disponíveis. (7) O sistema registra a venda como concluída, preserva preço, desconto e custo conhecido no momento da transação e atualiza o estoque e o histórico de movimentações na mesma transação. (8) O sistema informa o resultado.
- **Fluxos alternativos/exceções:** (a) Produto sem estoque suficiente: o sistema informa o item e impede a conclusão até a correção. (b) Quantidade ou desconto inválido: o sistema solicita correção. (c) Estoque alterado por outra operação antes da confirmação: o sistema revalida e solicita ajuste. (d) Falha durante a gravação: venda e movimentações associadas não podem ficar parcialmente registradas.
- **Pós-condições:** venda persistida, itens associados, saldo atualizado e histórico de estoque consistente.

### UC-006 — Consultar histórico de vendas

- **Objetivo:** permitir que o comerciante consulte transações registradas e seus detalhes.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado.
- **Fluxo principal:** (1) O comerciante acessa o histórico. (2) Informa filtros opcionais, como período ou produto. (3) O sistema apresenta as vendas correspondentes. (4) O comerciante seleciona uma transação. (5) O sistema apresenta data, itens, quantidades, preços, descontos e valor final.
- **Fluxos alternativos/exceções:** (a) Nenhum registro corresponde aos filtros: o sistema apresenta uma mensagem de resultado vazio. (b) Filtros inválidos: o sistema solicita correção.
- **Pós-condições:** nenhuma alteração nos registros; informações consultadas correspondem ao histórico persistido.

### UC-007 — Consultar estoque

- **Objetivo:** visualizar a situação atual dos produtos e identificar necessidades de reposição.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; existência de produtos cadastrados.
- **Fluxo principal:** (1) O comerciante acessa a consulta de estoque. (2) O sistema apresenta produtos e quantidades atuais. (3) O comerciante filtra ou pesquisa produtos. (4) O sistema destaca itens com estoque baixo ou zerado e permite consultar o histórico de movimentações.
- **Fluxos alternativos/exceções:** (a) Nenhum produto corresponde à pesquisa: o sistema informa que não foram encontrados resultados.
- **Pós-condições:** nenhuma alteração no estoque.

### UC-008 — Visualizar dashboard geral

- **Objetivo:** apresentar uma visão rápida do desempenho comercial e da situação atual do estoque.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; existência de registros para os indicadores apresentados.
- **Fluxo principal:** (1) O comerciante acessa o dashboard. (2) O sistema apresenta os KPIs comerciais do período padrão ou selecionado. (3) Apresenta gráficos de evolução, ranking de produtos por quantidade, segmentado por unidade de medida, e informações por categoria quando disponíveis. (4) Apresenta alertas da situação atual do estoque. (5) O comerciante pode acessar áreas de detalhamento.
- **Fluxos alternativos/exceções:** (a) Não há vendas no período: faturamento e quantidade de vendas são apresentados como zero; ticket médio é apresentado como indisponível, sem divisão por zero; quantidades comercializadas permanecem segmentadas por unidade de medida. (b) Não há dados suficientes para um gráfico: o sistema explica a ausência de dados em vez de mostrar uma visualização enganosa. (c) Falha ao consultar dados: o sistema informa que os indicadores não puderam ser carregados.
- **Pós-condições:** nenhuma alteração nos registros comerciais.

### UC-009 — Filtrar indicadores do dashboard

- **Objetivo:** restringir a visão dos indicadores comerciais a um intervalo de tempo.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado e dashboard acessível.
- **Fluxo principal:** (1) O comerciante seleciona um período predefinido ou personalizado. (2) O sistema valida o intervalo. (3) Atualiza faturamento, quantidade de vendas, unidades vendidas, ticket médio e gráficos temporais. (4) Mantém os indicadores de estoque atual baseados no saldo presente, sem aplicar a eles o filtro histórico.
- **Fluxos alternativos/exceções:** (a) Data inicial posterior à final ou intervalo inválido: o sistema solicita correção. (b) Não há registros no período: o sistema apresenta o estado sem dados.
- **Pós-condições:** dashboard atualizado para o período escolhido; dados persistidos não são alterados.

### UC-010 — Analisar dados comerciais

- **Objetivo:** permitir investigação detalhada do comportamento de vendas e produtos por meio de filtros, medidas e visualizações estatísticas.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; existência de dados compatíveis com a análise escolhida.
- **Fluxo principal:** (1) O comerciante acessa a área de análise. (2) Seleciona um produto, vários produtos ou todos os produtos. (3) Aplica filtros de categoria e período. (4) Escolhe a variável, como quantidade vendida, faturamento ou preço praticado. (5) Seleciona o agrupamento diário, semanal ou mensal quando aplicável. (6) O sistema verifica a cobertura dos dados, as unidades de medida e a adequação da técnica. (7) O sistema calcula as medidas disponíveis e informa o número de observações utilizadas. (8) O sistema apresenta resultados e visualizações, com explicações pertinentes.
- **Fluxos alternativos/exceções:** (a) Seleção sem dados: o sistema informa a ausência de observações. (b) Variável incompatível com a técnica: a técnica não é oferecida para aquela seleção. (c) Amostra insuficiente ou pressupostos não atendidos: o sistema explica a limitação e não apresenta conclusão estatística indevida. (d) Produtos com unidades não comparáveis: o sistema apresenta resultados separados ou utiliza uma medida comparável, sem somar quantidades indevidamente.
- **Pós-condições:** resultados exibidos correspondem aos filtros selecionados; registros comerciais não são alterados.

### UC-011 — Consultar explicação de indicador ou medida

- **Objetivo:** ajudar o comerciante a compreender o significado, a fórmula e os limites de interpretação de uma informação apresentada.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; indicador ou medida disponível na interface.
- **Fluxo principal:** (1) O comerciante seleciona o ícone ou a opção de explicação. (2) O sistema apresenta definição em linguagem acessível, fórmula quando pertinente e orientação de interpretação. (3) O comerciante retorna à análise.
- **Fluxos alternativos/exceções:** caso a medida dependa de pressupostos ou dados mínimos, a explicação informa essas condições.
- **Pós-condições:** nenhuma alteração nos dados.

### UC-012 — Consultar relatórios

- **Objetivo:** consultar informações consolidadas de vendas, produtos e estoque.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado.
- **Fluxo principal:** (1) O comerciante acessa relatórios. (2) Escolhe o tipo de relatório. (3) Informa filtros disponíveis, como período, categoria ou produto. (4) O sistema valida os filtros e apresenta os resultados. (5) O comerciante pode solicitar a exportação.
- **Fluxos alternativos/exceções:** (a) Filtros inválidos: o sistema solicita correção. (b) Nenhum resultado: o sistema apresenta uma mensagem de resultado vazio.
- **Pós-condições:** relatório apresentado sem modificar os registros.

### UC-013 — Baixar modelo de planilha

- **Objetivo:** fornecer ao comerciante a estrutura oficial para preparar dados fora da plataforma.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado.
- **Fluxo principal:** (1) O comerciante acessa a área de importação. (2) Escolhe o modelo de catálogo (com abas de categorias e produtos), vendas históricas ou posição atual do estoque. (3) O sistema disponibiliza o arquivo XLSX oficial, com aba de instruções e versão do modelo.
- **Fluxos alternativos/exceções:** modelo indisponível: o sistema informa que não foi possível disponibilizar o arquivo.
- **Pós-condições:** comerciante possui um modelo oficial para preenchimento.

### UC-014 — Importar planilha

- **Objetivo:** incorporar produtos, vendas históricas ou posição atual do estoque a partir de um arquivo XLSX que respeite o modelo oficial versionado.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; arquivo preenchido a partir do modelo oficial; estabelecimento definido.
- **Fluxo principal:** (1) O comerciante seleciona o tipo de dados e envia o arquivo XLSX. (2) O sistema verifica a estrutura, as abas obrigatórias e a versão do modelo. (3) Valida campos, tipos, datas, referências, códigos externos, unidades, situação da venda e consistência dos valores. Para vendas canceladas, valida também a data e o motivo do cancelamento. (4) Identifica duplicidades idênticas, chaves conflitantes e outros avisos. (5) Exibe uma prévia com registros novos, registros que serão ignorados por duplicidade idêntica e erros. (6) O comerciante informa o período coberto e declara se o histórico de vendas está completo, quando importar vendas históricas. (7) O comerciante confirma ou cancela. (8) Após confirmação sem erros impeditivos, o sistema grava todos os novos registros em uma única transação e registra o lote. (9) O sistema apresenta o resumo do resultado.
- **Fluxos alternativos/exceções:** (a) Arquivo fora do padrão ou versão incompatível: rejeitar a importação e informar o problema. (b) Campos ou valores inválidos, situação de venda inconsistente, dados obrigatórios de cancelamento ausentes, código externo de item repetido de forma conflitante ou chave existente com conteúdo diferente: bloquear a confirmação e apontar linhas e colunas. A repetição do código externo da venda em linhas de itens diferentes é esperada e não constitui duplicidade por si só. (c) Registro com mesma chave e conteúdo normalizado idêntico: ignorar sua reinserção e contabilizar como duplicidade idêntica. (d) Comerciante cancela: nenhuma alteração é efetivada. (e) Falha durante a gravação: toda a transação do lote deve ser revertida. (f) Vendas históricas: importar para análise, sem criar baixas de estoque. (g) Posição atual do estoque: aceitar como saldo inicial somente para produtos sem histórico de movimentações; para os demais, orientar o comerciante a registrar um ajuste manual. (h) Histórico incompleto ou sem cobertura confirmada: não preencher automaticamente dias sem registro com quantidade zero.
- **Pós-condições:** novos registros válidos importados integralmente; duplicidades idênticas não reinseridas; lote e resultado identificáveis; estoque atual não alterado por importação de vendas históricas.

### UC-015 — Exportar dados ou relatório

- **Objetivo:** permitir que o comerciante obtenha uma cópia dos dados ou resultados apresentados pela plataforma.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; conjunto de dados ou relatório selecionado.
- **Fluxo principal:** (1) O comerciante seleciona os dados ou relatório. (2) Define filtros. (3) O sistema prepara arquivo XLSX na estrutura oficial correspondente quando se tratar de dados que poderão ser reimportados, ou uma planilha de relatório quando se tratar de informação consolidada. (4) O comerciante baixa o arquivo.
- **Fluxos alternativos/exceções:** (a) Não há dados para exportar: o sistema informa que não há conteúdo. (b) Falha na geração: o sistema informa que a exportação não foi concluída.
- **Pós-condições:** arquivo XLSX disponibilizado sem alteração dos registros originais. Exportações estruturadas preservam códigos de referência e identificadores externos necessários à reimportação; relatórios consolidados são destinados à consulta e não precisam ser reimportáveis.


### UC-016 — Cancelar venda

- **Objetivo:** cancelar integralmente uma venda concluída, preservando o histórico e mantendo o estoque consistente.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado; venda concluída pertencente ao estabelecimento.
- **Fluxo principal:** (1) O comerciante consulta o histórico e seleciona uma venda concluída. (2) Solicita o cancelamento integral e informa o motivo. (3) Para cada item, informa se o produto retornou em condição de venda ou se deverá ser classificado como perda. (4) O sistema apresenta o efeito do cancelamento. (5) O comerciante confirma. (6) O sistema registra o cancelamento e preserva a venda original. Para itens retornados em condição de venda, cria movimentações positivas de retorno; para itens classificados como perda, preserva a saída original sem criar uma segunda baixa. Toda a operação é transacional. (7) O sistema confirma o resultado.
- **Fluxos alternativos/exceções:** (a) Venda já cancelada: impedir novo cancelamento. (b) Motivo ausente: solicitar preenchimento. (c) Falha ao gravar o cancelamento ou as movimentações de retorno: reverter toda a operação. (d) Venda importada: permitir o cancelamento do registro histórico sem gerar ajuste automático no estoque atual, pois essa venda não provocou baixa de estoque na plataforma.
- **Pós-condições:** venda marcada como cancelada, motivo preservado, movimentações coerentes registradas e venda excluída dos KPIs de vendas válidas. Não haverá devolução parcial no MVP.

### UC-017 — Configurar dias de funcionamento

- **Objetivo:** informar os dias habituais em que o estabelecimento funciona e a partir de quando o registro manual de vendas é considerado completo, permitindo interpretar corretamente dias sem vendas.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado e estabelecimento configurado.
- **Fluxo principal:** (1) O comerciante acessa as configurações do estabelecimento. (2) Seleciona os dias habituais de funcionamento da semana e a data a partir da qual a programação será válida. (3) Opcionalmente declara a data a partir da qual todas as vendas realizadas no estabelecimento passaram a ser registradas manualmente na plataforma. (4) Confirma. (5) O sistema encerra a vigência da programação anterior, quando houver, registra a nova programação e atualiza a data de cobertura manual, quando informada. (6) O sistema utiliza essas informações nas análises temporais.
- **Fluxos alternativos/exceções:** (a) Nenhum dia selecionado: o sistema informa que não será possível inferir dias sem venda com base na programação. (b) Data de vigência inválida ou sobreposta: o sistema solicita correção. (c) A data de cobertura manual é posterior ao fim do período analisado: o sistema não considera o intervalo anterior como coberto. (d) Alteração da programação: o sistema não reescreve o histórico; mantém a vigência das configurações anteriores e usa a programação correspondente a cada período analisado.
- **Pós-condições:** dias habituais de funcionamento e, quando declarada, data inicial de cobertura manual registrados. A configuração não transforma períodos anteriores ou importações incompletas em dias sem venda.

### UC-018 — Atualizar dados do estabelecimento

- **Objetivo:** permitir que o comerciante mantenha os dados básicos e as preferências regionais do estabelecimento.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante autenticado e associado a um único estabelecimento.
- **Fluxo principal:** (1) O comerciante acessa as configurações. (2) Consulta os dados atuais. (3) Altera nome ou outras informações básicas permitidas. (4) Confirma. (5) O sistema valida e salva os dados.
- **Fluxos alternativos/exceções:** dados obrigatórios inválidos: solicitar correção; falha de persistência: preservar os dados anteriores e informar o problema.
- **Pós-condições:** dados do estabelecimento atualizados sem alterar os registros históricos.

### UC-019 — Criar conta e configurar estabelecimento

- **Objetivo:** permitir que um novo comerciante crie sua conta e cadastre o estabelecimento que utilizará a plataforma.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante ainda não possui uma conta na plataforma; serviço de autenticação disponível.
- **Fluxo principal:** (1) O comerciante seleciona a opção de cadastro. (2) Informa e-mail e senha. (3) O sistema valida os dados e cria a identidade no Supabase Auth. (4) O comerciante informa os dados básicos do estabelecimento. (5) O sistema cria o estabelecimento associado exclusivamente à conta recém-criada. (6) O sistema inicia a sessão e apresenta a plataforma.
- **Fluxos alternativos/exceções:** (a) E-mail já cadastrado: informar e orientar a autenticação ou recuperação de senha. (b) Senha ou dados inválidos: solicitar correção. (c) Falha ao criar o estabelecimento após a criação da conta: não permitir acesso às áreas comerciais até concluir o cadastro inicial ou oferecer retomada segura do processo.
- **Pós-condições:** conta autenticada e um estabelecimento associado ao usuário proprietário; isolamento por RLS aplicado a todos os dados comerciais.

### UC-020 — Recuperar senha

- **Objetivo:** permitir que o comerciante recupere o acesso à conta quando não lembrar a senha.
- **Ator principal:** Comerciante.
- **Pré-condições:** comerciante possui uma conta cadastrada e acesso ao endereço de e-mail associado.
- **Fluxo principal:** (1) O comerciante seleciona a opção de recuperação de senha na tela de entrada. (2) Informa o e-mail cadastrado. (3) O sistema solicita ao Supabase Auth o envio de uma mensagem de recuperação. (4) O comerciante acessa o link recebido e define uma nova senha conforme as regras de segurança. (5) O sistema confirma a atualização e permite novo acesso.
- **Fluxos alternativos/exceções:** (a) E-mail em formato inválido: solicitar correção. (b) Conta não encontrada: apresentar mensagem que não revele indevidamente se um endereço possui cadastro. (c) Link expirado ou inválido: permitir solicitar nova mensagem. (d) Falha no serviço de autenticação: informar que a recuperação não foi concluída.
- **Pós-condições:** senha atualizada pelo fluxo seguro do provedor; os dados comerciais permanecem inalterados.

---

# 3. Diagramas gerais

Os diagramas abaixo representam a visão inicial do domínio e dos comportamentos especificados. Eles deverão ser atualizados quando uma decisão funcional aprovada alterar requisitos, casos de uso, entidades ou relacionamentos.

Os códigos PlantUML são a fonte dos diagramas. Podem ser visualizados em uma ferramenta compatível com PlantUML, como o PlantText, ou mantidos em arquivos `.puml` no repositório.

## 3.1. Diagrama geral de casos de uso

O diagrama apresenta as principais interações do comerciante com o sistema. A descrição textual de cada caso de uso permanece na Seção 2.

```plantuml
@startuml
left to right direction
skinparam packageStyle rectangle
actor "Comerciante" as Comerciante

rectangle "Plataforma de Análise de Dados" {
  usecase "UC-001\nAutenticar-se" as UC001
  usecase "UC-002\nGerenciar categorias" as UC002
  usecase "UC-003\nGerenciar produtos" as UC003
  usecase "UC-004\nRegistrar movimentação\nde estoque" as UC004
  usecase "UC-005\nRegistrar venda" as UC005
  usecase "UC-006\nConsultar histórico\nde vendas" as UC006
  usecase "UC-007\nConsultar estoque" as UC007
  usecase "UC-008\nVisualizar dashboard" as UC008
  usecase "UC-009\nFiltrar dashboard" as UC009
  usecase "UC-010\nAnalisar dados comerciais" as UC010
  usecase "UC-011\nConsultar explicação\nde indicador ou medida" as UC011
  usecase "UC-012\nConsultar relatórios" as UC012
  usecase "UC-013\nBaixar modelo de planilha" as UC013
  usecase "UC-014\nImportar planilha" as UC014
  usecase "UC-015\nExportar dados ou relatório" as UC015
  usecase "UC-016\nCancelar venda" as UC016
  usecase "UC-017\nConfigurar dias de funcionamento" as UC017
  usecase "UC-018\nAtualizar dados do estabelecimento" as UC018
  usecase "UC-019\nCriar conta e configurar estabelecimento" as UC019
  usecase "UC-020\nRecuperar senha" as UC020
}

Comerciante --> UC001
Comerciante --> UC002
Comerciante --> UC003
Comerciante --> UC004
Comerciante --> UC005
Comerciante --> UC006
Comerciante --> UC007
Comerciante --> UC008
Comerciante --> UC009
Comerciante --> UC010
Comerciante --> UC011
Comerciante --> UC012
Comerciante --> UC013
Comerciante --> UC014
Comerciante --> UC015
Comerciante --> UC016
Comerciante --> UC017
Comerciante --> UC018
Comerciante --> UC019
Comerciante --> UC020

@enduml
```

## 3.2. Diagrama de classes do domínio

O diagrama representa as principais entidades e suas relações. A identidade do usuário é fornecida pelo Supabase Auth e referenciada pelo estabelecimento. As camadas View, Controller, Service e Repository pertencem à arquitetura da aplicação e não são classes do domínio comercial.

```plantuml
@startuml
skinparam classAttributeIconSize 0

class UsuarioAuth <<Supabase Auth>> {
  +id: UUID
  +email: string
}

class Estabelecimento {
  +id: UUID
  +ownerUserId: UUID
  +nome: string
  +moeda: BRL
  +fusoHorario: America/Fortaleza
  +coberturaVendasManuaisDesde: Date [opcional]
  +criadoEm: DateTime
}

class DiaFuncionamento {
  +id: UUID
  +diaSemana: DiaSemana
  +ativo: boolean
  +vigenteDesde: Date
  +vigenteAte: Date [opcional]
}

class Categoria {
  +id: UUID
  +nome: string
  +ativa: boolean
}

class Produto {
  +id: UUID
  +codigoReferencia: string
  +nome: string
  +unidadeMedida: UnidadeMedida
  +precoVendaAtual: Decimal
  +custoUnitarioAtual: Decimal [opcional]
  +estoqueAtual: Decimal
  +estoqueMinimo: Decimal
  +ativo: boolean
}

class Venda {
  +id: UUID
  +codigoExterno: string [opcional]
  +hashConteudoImportado: string [opcional]
  +dataHora: DateTime
  +origem: OrigemVenda
  +situacao: SituacaoVenda
  +valorTotal: Decimal
  +canceladaEm: DateTime [opcional]
  +motivoCancelamento: string [opcional]
}

class ItemVenda {
  +id: UUID
  +codigoItemExterno: string [opcional; obrigatório em importação histórica]
  +quantidade: Decimal
  +precoUnitarioPraticado: Decimal
  +descontoTotal: Decimal
  +custoUnitarioNoMomento: Decimal [opcional]
  +subtotal: Decimal
  +destinoCancelamento: DestinoCancelamento [opcional]
}

class MovimentacaoEstoque {
  +id: UUID
  +tipo: TipoMovimentacao
  +quantidadeDelta: Decimal
  +dataHora: DateTime
  +origem: string
  +observacao: string [opcional]
}

class LoteImportacao {
  +id: UUID
  +tipoDados: TipoImportacao
  +nomeArquivo: string
  +versaoModelo: string
  +dataHora: DateTime
  +situacao: SituacaoImportacao
  +quantidadeNova: int
  +quantidadeDuplicada: int
  +quantidadeRejeitada: int
  +periodoCobertoInicio: Date [opcional]
  +periodoCobertoFim: Date [opcional]
  +historicoCompleto: boolean [opcional]
}

UsuarioAuth "1" -- "1" Estabelecimento : proprietário
Estabelecimento "1" -- "0..*" DiaFuncionamento
Estabelecimento "1" -- "0..*" Categoria
Estabelecimento "1" -- "0..*" Produto
Estabelecimento "1" -- "0..*" Venda
Estabelecimento "1" -- "0..*" LoteImportacao
Categoria "0..1" -- "0..*" Produto
Venda "1" *-- "1..*" ItemVenda
Produto "1" -- "0..*" ItemVenda
Produto "1" -- "0..*" MovimentacaoEstoque
Venda "0..1" -- "0..*" MovimentacaoEstoque : origem da movimentação
LoteImportacao "0..1" -- "0..*" Venda : vendas importadas
LoteImportacao "0..1" -- "0..*" MovimentacaoEstoque : saldo inicial importado

note bottom of Estabelecimento
  No MVP: uma conta autenticada,
  um proprietário e um estabelecimento.
  Todos os dados comerciais são isolados
  por estabelecimento (RLS).
end note

note bottom of Produto
  O código de referência é único por
  estabelecimento. O saldo atual é uma
  projeção mantida em sincronia com o
  histórico de movimentações.
end note

note bottom of Venda
  Vendas históricas importadas não geram
  baixas de estoque. O preço e o desconto
  praticados são preservados no item.
end note

note bottom of LoteImportacao
  Registra versão do modelo e, para vendas
  históricas, período e declaração de
  completude da cobertura.
end note
@enduml
```

## 3.3. Diagrama entidade-relacionamento (DER)

O DER representa a estrutura relacional conceitual. `auth.users` é uma tabela gerenciada pelo Supabase Auth e aparece como referência externa. Restrições, índices, tipos exatos e migrations serão detalhados na especificação técnica do banco. As relações entre estabelecimento, venda, produto e item deverão usar constraints compatíveis com o estabelecimento para impedir referências cruzadas entre comerciantes.

```plantuml
@startuml
hide circle
skinparam linetype ortho

entity "AUTH_USERS (Supabase)" as auth_users {
  * id : UUID <<PK>>
  email : VARCHAR
}

entity "ESTABELECIMENTO" as estabelecimento {
  * id : UUID <<PK>>
  --
  * owner_user_id : UUID <<FK, UNIQUE>>
  * nome : VARCHAR
  * moeda : CHAR(3)
  * fuso_horario : VARCHAR
  cobertura_vendas_manuais_desde : DATE [opcional]
  * criado_em : TIMESTAMPTZ
}

entity "DIA_FUNCIONAMENTO" as dia_funcionamento {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  * dia_semana : SMALLINT
  * ativo : BOOLEAN
  * vigente_desde : DATE
  vigente_ate : DATE [opcional]
}

entity "CATEGORIA" as categoria {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  * nome : VARCHAR
  * nome_normalizado : VARCHAR
  * ativa : BOOLEAN
}

entity "PRODUTO" as produto {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  categoria_id : UUID <<FK, opcional>>
  * codigo_referencia : VARCHAR
  * nome : VARCHAR
  * unidade_medida : VARCHAR
  * preco_venda_atual : NUMERIC(14,2)
  custo_unitario_atual : NUMERIC(14,2) [opcional]
  * estoque_atual : NUMERIC(14,3)
  * estoque_minimo : NUMERIC(14,3)
  * ativo : BOOLEAN
}

entity "VENDA" as venda {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  lote_importacao_id : UUID <<FK, opcional>>
  codigo_externo : VARCHAR [opcional]
  hash_conteudo_importado : VARCHAR [opcional]
  * data_hora : TIMESTAMPTZ
  * origem : VARCHAR
  * situacao : VARCHAR
  * valor_total : NUMERIC(14,2)
  cancelada_em : TIMESTAMPTZ [opcional]
  motivo_cancelamento : TEXT [opcional]
}

entity "ITEM_VENDA" as item_venda {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  * venda_id : UUID <<FK>>
  * produto_id : UUID <<FK>>
  codigo_item_externo : VARCHAR [opcional; obrigatório em importação histórica]
  * quantidade : NUMERIC(14,3)
  * preco_unitario_praticado : NUMERIC(14,2)
  * desconto_total : NUMERIC(14,2)
  custo_unitario_no_momento : NUMERIC(14,2) [opcional]
  * subtotal : NUMERIC(14,2)
  destino_cancelamento : VARCHAR [opcional]
}

entity "MOVIMENTACAO_ESTOQUE" as movimentacao {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  * produto_id : UUID <<FK>>
  venda_id : UUID <<FK, opcional>>
  lote_importacao_id : UUID <<FK, opcional>>
  * tipo : VARCHAR
  * quantidade_delta : NUMERIC(14,3)
  * data_hora : TIMESTAMPTZ
  * origem : VARCHAR
  observacao : TEXT [opcional]
}

entity "LOTE_IMPORTACAO" as lote {
  * id : UUID <<PK>>
  --
  * estabelecimento_id : UUID <<FK>>
  * tipo_dados : VARCHAR
  * nome_arquivo : VARCHAR
  * versao_modelo : VARCHAR
  * data_hora : TIMESTAMPTZ
  * situacao : VARCHAR
  * quantidade_nova : INTEGER
  * quantidade_duplicada : INTEGER
  * quantidade_rejeitada : INTEGER
  periodo_coberto_inicio : DATE [opcional]
  periodo_coberto_fim : DATE [opcional]
  historico_completo : BOOLEAN [opcional]
}

auth_users ||--|| estabelecimento : possui
estabelecimento ||--o{ dia_funcionamento : configura
estabelecimento ||--o{ categoria : possui
estabelecimento ||--o{ produto : cadastra
estabelecimento ||--o{ venda : registra
estabelecimento ||--o{ lote : recebe
categoria |o--o{ produto : classifica
venda ||--|{ item_venda : contem
produto ||--o{ item_venda : aparece_em
produto ||--o{ movimentacao : possui
venda |o--o{ movimentacao : pode_gerar
lote |o--o{ venda : importa
lote |o--o{ movimentacao : registra_saldo_inicial

note right of estabelecimento
  owner_user_id é único no MVP:
  uma conta para um estabelecimento.
end note

note right of venda
  codigo_externo é único por
  estabelecimento quando informado e
  identifica a venda importada. Cada item
  possui codigo_item_externo único na venda.
  Itens podem repetir o codigo_externo da
  venda quando pertencem à mesma transação.
  Vendas importadas não geram baixa. Vendas importadas canceladas permanecem no histórico, com motivo e data, mas não entram nos KPIs.
end note

note right of movimentacao
  quantidade_delta > 0: entrada.
  quantidade_delta < 0: saída.
  O saldo atual é atualizado na mesma
  transação que cria a movimentação.
end note
@enduml
```

### 3.4. Regras de integridade representadas nos diagramas

1. Uma conta autenticada possui exatamente um estabelecimento no MVP, e cada estabelecimento possui um único proprietário.
2. Todos os registros comerciais pertencem a um estabelecimento; consultas e operações devem respeitar RLS e constraints que impeçam referências cruzadas entre estabelecimentos, inclusive nos itens de venda.
3. O código de referência do produto é único por estabelecimento; nomes de categoria são normalizados para impedir duplicidade por diferença trivial de caixa ou espaços.
4. Cada produto possui uma única unidade de medida dentre `un`, `kg`, `g`, `L`, `mL` e `m`. Não há conversão automática entre unidades no MVP.
5. Uma venda possui um ou mais itens; cada item referencia um produto.
6. O preço praticado, o desconto e, quando conhecido, o custo no momento da venda são preservados no item.
7. Uma venda manual concluída gera movimentações de saída correspondentes ao estoque. A venda, os itens, as movimentações e o saldo são persistidos em uma única transação.
8. Estoque negativo não é permitido no MVP. O saldo atual é uma projeção atualizada em sincronia com o livro de movimentações.
9. Uma venda cancelada não é apagada: o motivo e o tratamento de cada item são preservados. Vendas canceladas não participam dos KPIs de vendas válidas.
10. Uma venda histórica importada pode estar associada a um lote, mas não gera saída de estoque. O identificador externo da venda será único por estabelecimento quando informado; o identificador externo do item será único no contexto da venda importada.
11. A posição atual do estoque pode ser importada como saldo inicial apenas para produtos sem histórico de movimentações. Ajustes posteriores são operações explícitas.
12. Reimportações idênticas são idempotentes; conflitos de mesma chave com conteúdo diferente bloqueiam o lote.
13. Um lote de importação com erros impeditivos não grava parcialmente seus novos registros.
14. Dias sem venda só podem ser considerados zero quando o dia for de funcionamento e estiver dentro de um intervalo com cobertura confirmada por lote histórico completo ou declaração de cobertura do registro manual.
15. O código externo da venda histórica pode repetir-se nas linhas dos diferentes itens da mesma venda; o código externo do item identifica cada linha e deve ser único no contexto da venda. No banco, aplicar unicidade por `(estabelecimento_id, codigo_externo)` para vendas importadas e por `(estabelecimento_id, venda_id, codigo_item_externo)` para itens importados, permitindo valores nulos em vendas registradas manualmente.
16. A unidade `un` aceita somente quantidades inteiras; unidades fracionáveis aceitam até três casas decimais.
17. KPIs e medidas estatísticas são derivados dos registros e não são entidades comerciais independentes.
# 4. Arquitetura e tecnologias

## 4.1. Arquitetura definida

**Decisão aprovada:** arquitetura **MVC (Model–View–Controller) modular**, complementada por Services e Repositories.

O projeto será uma aplicação React/TypeScript organizada por módulos funcionais. Cada módulo deverá manter suas responsabilidades separadas e expor contratos claros para integração com os demais.

### Model

Representa entidades, tipos, validações e regras do domínio. Exemplos: Estabelecimento, Categoria, Produto, Venda, ItemVenda e MovimentacaoEstoque. O Model não contém componentes visuais.

### View

Apresenta a interface e recebe as interações: páginas, formulários, tabelas, filtros, cards, gráficos e mensagens. Será implementada com React. A View não acessa diretamente o Supabase.

### Controller

Recebe ações da View, valida o formato da entrada e coordena a execução dos casos de uso por meio dos Services. Não deve concentrar regras complexas de negócio nem consultas diretas ao banco.

### Services

Implementam e coordenam operações de negócio, como registrar uma venda, cancelar uma venda, importar um lote e calcular análises estatísticas. Regras críticas de integridade também serão garantidas no banco por constraints e funções transacionais, pois validações executadas apenas no navegador não são suficientes.

### Repositories e infraestrutura

Os contratos de repositório serão definidos junto ao domínio/serviço do módulo; suas implementações concretas ficarão na infraestrutura. A comunicação com Supabase será centralizada, não espalhada pelos componentes React.

### Fluxo de referência

```text
Comerciante
  ↓
View (React)
  ↓
Controller
  ↓
Service (caso de uso e regra de negócio)
  ↓
Model + contrato de Repository
  ↓
Implementação do Repository (infraestrutura)
  ↓
Supabase / PostgreSQL
```

O fluxo de retorno fornece à View os dados ou mensagens necessários para atualizar a interface. O TanStack Query será utilizado para consultas, cache, invalidação e sincronização dos dados remotos; ele não substitui as responsabilidades do Controller ou do Service.

## 4.2. Stack tecnológica aprovada

As tecnologias abaixo constituem a stack aprovada para o projeto. As versões exatas serão resolvidas e registradas no `package-lock.json` na inicialização. Atualizações devem respeitar compatibilidade entre as dependências e não podem alterar a arquitetura sem decisão explícita.

| Responsabilidade | Tecnologia aprovada | Convenção |
|---|---|---|
| Linguagem principal | TypeScript | Modo `strict` habilitado. |
| Interface | React | Linha 19.x. |
| Desenvolvimento e build | Vite | Linha 8.x. |
| Navegação | React Router | Linha 7.x. |
| Runtime e ambiente local | Node.js | Linha 26.x LTS. |
| Gerenciador de pacotes | npm | `package-lock.json` versionado. |
| Estilização | Tailwind CSS | Linha 4.x. |
| Componentes de interface | shadcn/ui | Componentes incorporados e versionados no projeto. |
| Gráficos | Apache ECharts + `echarts-for-react` | Biblioteca única para gráficos comerciais e estatísticos. |
| Formulários | React Hook Form | Gerenciamento de formulários. |
| Validação de estruturas | Zod | Schemas compartilhados quando apropriado. |
| Consultas e cache remoto | TanStack Query | Estado remoto, cache e invalidação. |
| Importação/exportação | SheetJS Community Edition (`xlsx`) | Somente arquivos XLSX oficiais no MVP. |
| Estatística descritiva | `simple-statistics` | Utilizada por meio de serviços próprios e coberta por testes. |
| Banco de dados | PostgreSQL | Persistência relacional. |
| Backend gerenciado e autenticação | Supabase | Supabase Auth, PostgreSQL, RLS e funções transacionais/RPC. |
| Testes unitários e de integração | Vitest | Regras de domínio, serviços e integrações. |
| Testes de ponta a ponta | Playwright | Fluxos essenciais da aplicação. |
| Lint e formatação | ESLint + Prettier | Verificações automatizadas. |
| Versionamento | Git + GitHub | Histórico de código, documentação e commits. |
| Ferramenta de auxílio ao desenvolvimento | Google AI Studio | Implementação incremental com sincronização GitHub. |
| Hospedagem da aplicação | Google Cloud Run | Publicação da aplicação web. |
| Banco e autenticação hospedados | Supabase Cloud | Ambiente gerenciado, com configuração segura. |

**Runtime:** foi escolhida a linha Node.js 26.x LTS por estar no ciclo Active LTS no momento da aprovação da especificação. O projeto deverá usar uma versão LTS suportada, e não versões Current, Alpha ou experimentais.

**Gráficos:** Apache ECharts foi escolhido em vez de Recharts porque oferece os tipos de visualização necessários ao dashboard comercial e à análise estatística, incluindo histogramas, box plots, séries temporais e dispersão. Não adicionar outra biblioteca de gráficos sem justificativa aprovada.

**Estatística:** `simple-statistics` será usada como apoio para medidas descritivas. A aplicação deverá encapsular os cálculos em serviços próprios, definir as convenções estatísticas explicitamente e testar os resultados. Testes de hipótese ou técnicas não suportadas adequadamente pela biblioteca exigirão avaliação específica antes de serem implementados.

**Planilhas:** SheetJS Community Edition será utilizada para leitura e geração de arquivos XLSX. A licença Apache 2.0 e os avisos de atribuição exigidos deverão ser respeitados. O uso da biblioteca não significa aceitar planilhas arbitrárias: a aplicação deverá validar o modelo, as abas, a versão, os cabeçalhos e os dados.

**Hospedagem:** a aplicação será publicada no Google Cloud Run; autenticação e banco ficarão no Supabase Cloud. Credenciais privadas e chaves de serviço jamais poderão ser incluídas no bundle do frontend ou no repositório. As políticas RLS deverão ser configuradas e testadas antes de armazenar dados reais.

## 4.3. Organização de diretórios definida

A aplicação será modular. Os elementos MVC serão reconhecíveis dentro de cada módulo. Os nomes exatos de arquivos poderão evoluir, mas a separação de responsabilidades e os diretórios principais deverão ser preservados.

```text
src/
├── app/
│   ├── routes/
│   ├── providers/
│   └── config/
│
├── modules/
│   ├── auth/
│   ├── establishment/
│   ├── products/
│   ├── inventory/
│   ├── sales/
│   ├── dashboard/
│   ├── analytics/
│   ├── reports/
│   └── imports-exports/
│
├── shared/
│   ├── components/
│   ├── layouts/
│   ├── hooks/
│   ├── schemas/
│   ├── types/
│   └── utils/
│
├── infrastructure/
│   ├── supabase/
│   └── repositories/
│
└── main.tsx

supabase/
├── migrations/
└── tests/

public/
docs/
README.md
.env.example
.gitignore
package.json
package-lock.json
```

Quando um módulo possuir implementação MVC própria, a organização interna seguirá a convenção abaixo, adaptada apenas quando uma camada não for necessária:

```text
products/
├── model/
├── controller/
├── service/
└── view/
```

Não criar diretórios ou abstrações vazias somente para aparentar conformidade. A estrutura deve refletir responsabilidades reais. Repositórios concretos ficam em `infrastructure/repositories/`; contratos de acesso aos dados devem ser definidos de modo que os Services não dependam diretamente de componentes de interface.

## 4.4. Padrões obrigatórios de desenvolvimento

1. **TypeScript estrito:** evitar `any`; definir tipos para entidades, entradas, saídas e respostas de serviços.
2. **Separação de responsabilidades:** View não contém regras de negócio nem acessa diretamente o banco; Controller coordena operações; Services implementam os fluxos de negócio; Repositories isolam a persistência.
3. **Reutilização:** componentes, validações e funções compartilhadas devem ser reaproveitados quando possuírem o mesmo propósito.
4. **Validação:** validar dados na interface para orientar o usuário e novamente no limite confiável do backend/banco. Validação no navegador, isoladamente, não garante integridade.
5. **Integridade transacional:** operações que alteram conjuntamente venda, itens e estoque devem ser atômicas por meio de funções transacionais no PostgreSQL.
6. **Persistência histórica:** não sobrescrever preços, descontos e custos conhecidos praticados em vendas antigas quando o cadastro atual for alterado.
7. **Segurança:** dados de estabelecimentos diferentes devem permanecer isolados por RLS; credenciais privadas e `service_role` nunca devem ser expostas no frontend ou no repositório.
8. **Migrations:** alterações no esquema do banco devem ser versionadas, reproduzíveis e acompanhadas de testes pertinentes.
9. **Testabilidade:** cada módulo deverá possuir testes unitários, de integração ou E2E adequados às regras e aos fluxos que implementa.
10. **Integração incremental:** um novo módulo deverá ampliar o sistema sem quebrar funcionalidades anteriores.
11. **Documentação rastreável:** requisitos, KPIs, casos de uso, diagramas e critérios de aceitação deverão manter seus identificadores e referências.
12. **Escopo controlado:** a ferramenta de IA deverá implementar somente o módulo solicitado e as alterações transversais estritamente necessárias, sem adicionar funcionalidades não especificadas.
13. **Unidades e valores:** quantidades respeitam a unidade cadastrada; valores monetários são tratados em BRL e não devem usar ponto flutuante binário sem estratégia decimal apropriada para cálculos financeiros.
14. **Fuso horário:** timestamps serão persistidos com referência temporal adequada (`TIMESTAMPTZ`) e apresentados no fuso `America/Fortaleza`.
15. **Importação segura:** validar o arquivo no cliente para prévia e novamente no fluxo confiável que grava os dados; não confiar em conteúdo de planilha apenas porque foi gerado por um modelo oficial.

## 4.5. Regras para o desenvolvimento incremental com Google AI Studio

Cada implementação deverá seguir o processo:

1. Ler a especificação geral e a especificação do módulo solicitado.
2. Inspecionar a estrutura e o código existentes antes de alterar arquivos.
3. Respeitar a arquitetura, a stack e as convenções aprovadas.
4. Implementar somente o escopo descrito no prompt.
5. Integrar a implementação aos módulos já existentes por meio de contratos claros.
6. Executar os testes pertinentes e verificar os critérios de aceitação.
7. Atualizar a documentação afetada quando uma mudança aprovada exigir isso.
8. Resumir arquivos criados/alterados, funcionalidades implementadas, testes executados e limitações restantes.

Os prompts de implementação utilizarão quatro partes: **Objetivo**, **Formato de retorno**, **Restrições** e **Context dump**. O Context dump deverá conter a arquitetura aprovada, a stack, a estrutura real do repositório, as especificações do módulo e as informações relevantes dos módulos anteriores.

---

# 5. Decisões aprovadas e limites do MVP

As decisões abaixo foram incorporadas à especificação. Elas não devem ser reabertas pela ferramenta de desenvolvimento sem justificativa e aprovação explícita do grupo.

| ID | Decisão aprovada | Definição |
|---|---|---|
| DP-001 | Stack | React 19.x, TypeScript, Vite 8.x, React Router 7.x, Tailwind CSS 4.x, shadcn/ui, Apache ECharts, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier. |
| DP-002 | Contas e estabelecimentos | Uma conta autenticada por comerciante e um estabelecimento por conta; um usuário proprietário por estabelecimento. |
| DP-003 | Formato de planilhas | Somente XLSX, com modelos oficiais versionados para catálogo, vendas históricas e posição atual de estoque. |
| DP-004 | Duplicidades | Mesma chave e mesmo conteúdo: ignorar como duplicidade idêntica. Mesma chave e conteúdo diferente: conflito que bloqueia o lote. |
| DP-005 | Unidades | `un`, `kg`, `g`, `L`, `mL` e `m`; até três casas decimais para unidades fracionáveis; `un` aceita apenas valores inteiros; sem conversão automática no MVP. |
| DP-006 | Calendário e cobertura | Dias habituais de funcionamento configuráveis; dias sem venda só podem ser preenchidos com zero em períodos cobertos por importação histórica completa ou pela data declarada de início do registro manual completo. |
| DP-007 | Cancelamento | Cancelamento integral de venda concluída, com motivo e tratamento de cada item como retorno ao estoque vendável ou perda; sem devolução parcial no MVP. |
| DP-008 | Estatística | Convenções explícitas, `n` informado, sem mínimo universal de observações; critérios específicos por técnica. Variância populacional e quartis R-7. Sazonalidade anual sinalizada apenas como indício com pelo menos dois ciclos anuais completos comparáveis; três ou mais preferíveis. |
| DP-009 | Exportação | XLSX para dados estruturados e relatórios no MVP; dados estruturados preservam compatibilidade com modelos oficiais. |
| DP-010 | Hospedagem | Google Cloud Run para a aplicação e Supabase Cloud para banco e autenticação. |
| DP-011 | Localização | Português brasileiro, BRL, fuso `America/Fortaleza` e apresentação de datas/valores no padrão brasileiro. |
| DP-012 | Runtime e ferramentas | Node.js 26.x Active LTS e npm; versões exatas registradas no `package-lock.json`. |

## 5.1. Limites explícitos do MVP

Não fazem parte da primeira versão, salvo revisão aprovada do escopo:

- ERP completo, compras, fornecedores, CRM ou cadastro de clientes.
- Gestão de funcionários, múltiplos usuários por estabelecimento, múltiplos estabelecimentos por conta ou controle avançado de permissões.
- Frente de caixa integrada a meios de pagamento, emissão fiscal ou conciliação bancária.
- Fluxo completo de contas a pagar/receber, fluxo de caixa, despesas e cálculo de lucro líquido.
- Devoluções parciais, reembolsos parciais e integração com adquirentes de pagamento.
- Importação de CSV, XLS, ODS, formatos arbitrários ou integração automática com sistemas de terceiros.
- Conversões automáticas entre unidades de medida.
- Modelos probabilísticos e inferenciais avançados (binomial, Poisson, hipergeométrica, normal, exponencial, Weibull, Bayes, amostragem e estimação) no MVP.
- Previsões automáticas de demanda ou recomendações geradas por IA.

Detalhes de interface, limites de tamanho de arquivo, paginação, mensagens de erro, critérios particulares de cada teste estatístico e regras específicas de cada módulo serão definidos nas respectivas especificações da Parte II, sem contrariar as decisões aprovadas nesta Parte I.

---

# 6. Referências técnicas oficiais

- React: <https://react.dev/>
- TypeScript: <https://www.typescriptlang.org/docs/>
- Vite: <https://vite.dev/guide/>
- React Router: <https://reactrouter.com/>
- Node.js — ciclo de versões: <https://nodejs.org/en/about/previous-releases>
- Tailwind CSS: <https://tailwindcss.com/docs>
- shadcn/ui: <https://ui.shadcn.com/docs>
- Apache ECharts: <https://echarts.apache.org/en/index.html>
- echarts-for-react: <https://github.com/hustcc/echarts-for-react>
- React Hook Form: <https://react-hook-form.com/>
- Zod: <https://zod.dev/>
- TanStack Query: <https://tanstack.com/query/latest>
- SheetJS Community Edition: <https://docs.sheetjs.com/>
- Licença SheetJS CE: <https://docs.sheetjs.com/docs/miscellany/license/>
- simple-statistics: <https://simple-statistics.github.io/>
- Supabase: <https://supabase.com/docs>
- PostgreSQL: <https://www.postgresql.org/docs/>
- Vitest: <https://vitest.dev/>
- Playwright: <https://playwright.dev/>
- ESLint: <https://eslint.org/docs/latest/>
- Prettier: <https://prettier.io/docs/>
- Google Cloud Run: <https://cloud.google.com/run/docs>

---

# 7. Projetos de referência

Os repositórios abaixo servem como referências funcionais e técnicas. Não devem ser copiados integralmente nem tratados como especificações obrigatórias.

1. **Inventory Sales and Dashboard — RenzzoGG:** <https://github.com/RenzzoGG/inventory-sales-dashboard>  
   Referência para organização do dashboard, indicadores, filtros, gráficos, produtos, vendas e relatórios.

2. **Inventory Manager — Tamoor Farid:** <https://github.com/TamoorFarid/Inventory-manager>  
   Referência para gerenciamento de produtos, registro de vendas, persistência, integração entre estoque e vendas e organização da aplicação.

---

> **Regra de manutenção:** esta Parte I é a referência geral do sistema. As especificações individuais e os prompts de implementação serão organizados na Parte II, por módulo e em ordem de implementação. Se uma decisão futura alterar um requisito, caso de uso, entidade ou relacionamento, este documento e os diagramas correspondentes deverão ser atualizados antes ou junto da implementação afetada.

---

# PARTE II — Especificação dos módulos e ordem de implementação

Esta parte transforma a especificação geral da Parte I em unidades incrementais de implementação. Cada módulo possui sete seções padronizadas: objetivo e escopo; funcionalidades; regras de negócio; dependências e integrações; casos de uso; diagramas; e especificação de implementação, incluindo critérios de aceitação e prompt para o Google AI Studio.

## 8. Ordem de implementação

A ordem abaixo respeita as dependências funcionais e técnicas. Um módulo posterior não deve ser iniciado antes que os critérios de aceitação de suas dependências estejam atendidos.

| Ordem | ID | Módulo | Dependências |
|---:|---|---|---|
| 0 | MOD-000 | Fundação, autenticação e estabelecimento | Nenhuma |
| 1 | MOD-001 | Produtos e categorias | MOD-000 |
| 2 | MOD-002 | Estoque | MOD-000 e MOD-001 |
| 3 | MOD-003 | Vendas | MOD-000, MOD-001 e MOD-002 |
| 4 | MOD-004 | Importação e exportação | MOD-001, MOD-002 e MOD-003 |
| 5 | MOD-005 | Dashboard geral | Dados fornecidos por MOD-001 a MOD-003 |
| 6 | MOD-006 | Análise estatística | Histórico fornecido por MOD-001 a MOD-003 e, quando aplicável, MOD-004 |
| 7 | MOD-007 | Relatórios | Dados e consultas fornecidos pelos módulos anteriores |

**Regra de execução:** a ordem é a sequência planejada, não uma autorização para implementar módulos antecipadamente. A fundação poderá apresentar uma estrutura mínima de navegação, mas não deverá antecipar telas ou funcionalidades dos módulos posteriores.

**Critério de conclusão de cada módulo:** funcionalidades implementadas, critérios de aceitação aprovados, testes pertinentes executados, integração com os módulos anteriores verificada e documentação atualizada. A implementação não será considerada concluída apenas porque a interface visual foi criada.

---

# 9. MOD-000 — Fundação, autenticação e estabelecimento

## 9.1. Objetivo e escopo

Preparar a base executável e segura da aplicação, estabelecendo a estrutura do projeto, a configuração da stack aprovada, a integração inicial com o Supabase, o processo de autenticação e o vínculo entre cada conta e seu estabelecimento.

Este módulo cria a infraestrutura que os demais utilizarão. Deve entregar uma aplicação inicial funcional, com rotas públicas e protegidas, sessão autenticada, configuração básica do estabelecimento e isolamento de dados por proprietário.

**Incluído no escopo:**

- Inicialização do projeto React + TypeScript + Vite conforme a stack da Parte I.
- Configuração de rotas, estilos globais, componentes compartilhados mínimos e provedores da aplicação.
- Configuração do cliente Supabase por variáveis de ambiente.
- Cadastro de conta, confirmação de e-mail conforme a configuração de Auth, login, logout e recuperação de senha.
- Criação e consulta do estabelecimento associado à conta.
- Edição dos dados básicos do estabelecimento.
- Configuração dos dias habituais de funcionamento e de sua vigência.
- Registro da data a partir da qual o comerciante declara que o histórico de vendas manual está completo.
- Migrações iniciais e políticas RLS das tabelas pertencentes a este módulo.
- Testes da autenticação, do onboarding e do isolamento entre estabelecimentos.

**Fora do escopo deste módulo:**

- Cadastro e gerenciamento de produtos ou categorias (MOD-001).
- Operações e telas de movimentação de estoque (MOD-002).
- Registro ou consulta de vendas (MOD-003).
- Dashboard comercial, gráficos e análises estatísticas.
- Importação ou exportação de planilhas.
- Gestão de funcionários, convites, papéis adicionais ou múltiplos estabelecimentos por conta.

## 9.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-000-01 | Inicializar a aplicação, configurar scripts, dependências, TypeScript estrito e build de produção. | DP-001, DP-012 |
| F-000-02 | Configurar navegação, layouts compartilhados e proteção de rotas autenticadas. | RF-001 |
| F-000-03 | Criar conta com e-mail e senha. | RF-001, RF-061 |
| F-000-04 | Autenticar e encerrar a sessão do comerciante. | RF-001, RF-002 |
| F-000-05 | Recuperar senha por fluxo seguro de e-mail. | RF-001 |
| F-000-06 | Criar o estabelecimento inicial e associá-lo ao usuário autenticado. | RF-002, RF-061 |
| F-000-07 | Consultar e atualizar os dados básicos do estabelecimento. | RF-003 |
| F-000-08 | Configurar dias habituais de funcionamento com datas de vigência. | RF-055 |
| F-000-09 | Declarar a data de início da cobertura completa dos registros manuais de vendas. | RF-062 |
| F-000-10 | Isolar os dados pelo estabelecimento proprietário por meio de políticas RLS. | RF-002 |
| F-000-11 | Disponibilizar configuração de ambiente sem expor credenciais privadas. | DP-001, DP-010 |

A interface deverá conter somente as telas necessárias a este módulo: cadastro, entrada, recuperação/redefinição de senha, configuração inicial do estabelecimento, configurações básicas e um layout protegido mínimo. Os destinos dos módulos ainda não implementados poderão aparecer como indisponíveis ou permanecer ocultos; não devem conter telas fictícias apresentadas como funcionais.

## 9.3. Regras de negócio

1. Cada usuário autenticado poderá ser proprietário de exatamente um estabelecimento no MVP. O vínculo entre `owner_user_id` e estabelecimento deverá possuir restrição de unicidade no banco.
2. A identidade do usuário será mantida pelo Supabase Auth. Não criar uma tabela paralela de senhas ou armazenar credenciais de autenticação no banco da aplicação.
3. O estabelecimento será criado com referência ao identificador do usuário autenticado obtido de uma sessão confiável; o frontend não poderá escolher livremente o proprietário.
4. A criação de conta e a criação do estabelecimento são operações em serviços distintos. O onboarding deverá ser retomável: se a conta for criada e o estabelecimento não, o usuário autenticado deverá conseguir concluir o cadastro sem criar uma segunda conta ou duplicar o estabelecimento.
5. Enquanto não existir um estabelecimento associado, o usuário não poderá acessar as rotas comerciais protegidas. A aplicação deverá direcioná-lo ao fluxo de conclusão do cadastro inicial.
6. A autenticação será por e-mail e senha. O fluxo deverá tratar estados de conta não confirmada e confirmação de e-mail conforme a configuração do Supabase Auth. Nenhuma rota protegida poderá ser liberada sem uma sessão válida.
7. A recuperação de senha deverá utilizar o fluxo de recuperação do Supabase Auth. Mensagens ao usuário não deverão revelar se um e-mail está ou não cadastrado.
8. O logout deverá limpar a sessão local e redirecionar para a área pública. A proteção de dados continuará sendo aplicada no banco; ocultar rotas no frontend não é mecanismo de autorização suficiente.
9. Todas as tabelas comerciais introduzidas neste e nos módulos posteriores deverão possuir `estabelecimento_id` e políticas RLS coerentes com o proprietário autenticado.
10. A aplicação deverá usar somente a chave pública/anon ou publishable key apropriada ao frontend. Chaves `service_role`, senhas administrativas e segredos nunca poderão ser incorporados ao bundle, ao `.env.example` ou ao Git.
11. As variáveis públicas necessárias deverão ser documentadas em `.env.example`, sem valores secretos reais. A aplicação deverá falhar de forma clara quando a configuração obrigatória estiver ausente.
12. Os dados regionais iniciais serão `pt-BR`, `BRL` e `America/Fortaleza`, conforme DP-011. Não oferecer seleção livre de moeda ou fuso no MVP.
13. Os dias de funcionamento serão armazenados com vigência (`vigente_desde` e, quando encerrada, `vigente_ate`). Alterar a programação não poderá reescrever o histórico de configurações anteriores.
14. Se nenhum dia de funcionamento estiver configurado para o período, as análises futuras não poderão inferir automaticamente que os dias sem vendas correspondem a zero.
15. A data de cobertura manual deverá ser opcional, não poderá estar no futuro e indicará somente a partir de quando o comerciante declara que os registros de vendas manuais estão completos. Ela não comprova por si só que o histórico anterior é completo.
16. A atualização dos dados básicos do estabelecimento não poderá modificar vendas, produtos ou outros registros históricos.
17. Migrações SQL deverão ser versionadas e reproduzíveis. Políticas RLS deverão ser testadas com pelo menos dois usuários/estabelecimentos de teste para demonstrar isolamento.
18. Operações de onboarding deverão ser idempotentes ou protegidas contra duplicidade, considerando tentativas repetidas, atualização da página e retomada após falha de rede.

## 9.4. Dependências e integrações

**Dependências externas:**

- Supabase Auth para cadastro, confirmação, sessão, login, logout e recuperação de senha.
- Supabase PostgreSQL para persistência do estabelecimento e dos dias de funcionamento.
- React Router para navegação e proteção de rotas.
- TanStack Query, quando apropriado, para consultas remotas e invalidação dos dados do estabelecimento.

**Entidades e tabelas:**

- `auth.users`, gerenciada pelo Supabase Auth.
- `estabelecimento`.
- `dia_funcionamento`.

**Contratos disponibilizados aos próximos módulos:**

- Serviço para obter o contexto do estabelecimento autenticado.
- Serviço/repositório para consultar o identificador do estabelecimento sem aceitar identificador arbitrário como prova de autorização.
- Estado de autenticação e mecanismo de proteção de rotas.
- Tipos compartilhados de `Estabelecimento`, `DiaFuncionamento` e contexto do usuário.
- Políticas e convenções RLS para as tabelas futuras.

Os módulos posteriores deverão obter o estabelecimento pelo contexto autenticado, não por um `estabelecimento_id` livre enviado pela View. O banco deverá conferir o vínculo do usuário com o estabelecimento em toda operação.

## 9.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-001 | Autenticar-se | Implementação completa de login, sessão e logout. |
| UC-017 | Configurar dias de funcionamento | Implementação completa da programação de funcionamento e da data de cobertura manual. |
| UC-018 | Atualizar dados do estabelecimento | Implementação completa das informações básicas. |
| UC-019 | Criar conta e configurar estabelecimento | Implementação completa do cadastro e onboarding retomável. |
| UC-020 | Recuperar senha | Implementação completa do fluxo de recuperação. |

As descrições normativas desses casos estão na **Parte I, Seção 2.3**. Os identificadores devem ser preservados. A especificação do módulo complementa as descrições com critérios técnicos e de aceitação, sem criar versões contraditórias.

## 9.6. Diagramas

Referências aos diagramas gerais da Parte I:

- **Diagrama de casos de uso:** Seção 3.1 — UC-001, UC-017, UC-018, UC-019 e UC-020.
- **Diagrama de classes:** Seção 3.2 — `UsuarioAuth`, `Estabelecimento` e `DiaFuncionamento`.
- **DER:** Seção 3.3 — `AUTH_USERS`, `ESTABELECIMENTO` e `DIA_FUNCIONAMENTO`.

O módulo não deverá criar um segundo diagrama geral. Se a implementação exigir alteração de atributos ou relacionamentos, a fonte do diagrama da Parte I deverá ser atualizada e a mudança registrada neste módulo.

## 9.7. Especificação de implementação

### Critérios de aceitação

- [x] O projeto instala dependências por `npm ci` e inicia em ambiente local seguindo as instruções do README.
- [x] `npm run build`, lint e testes configurados são executados sem erros.
- [x] O comerciante consegue criar conta, tratar o estado de confirmação de e-mail, autenticar-se e encerrar a sessão. *(Fluxos implementados com Supabase Auth e cobertos por testes unitários/integração; validação contra projeto Supabase Cloud ativo depende da configuração de projeto e variáveis).*
- [x] O comerciante consegue solicitar recuperação de senha e concluir a redefinição pelo fluxo do Supabase Auth.
- [x] Um novo usuário consegue criar um único estabelecimento associado à própria identidade.
- [x] Se a criação do estabelecimento falhar após a criação da conta, o usuário consegue retomar o onboarding sem duplicar a conta ou o estabelecimento.
- [x] Rotas protegidas não são acessíveis sem sessão válida e com onboarding pendente.
- [x] O comerciante consegue consultar e atualizar os dados básicos do estabelecimento.
- [x] O comerciante consegue configurar dias de funcionamento com vigência e informar a data de cobertura manual.
- [x] Alterações na programação preservam períodos anteriores.
- [x] As políticas RLS impedem que um usuário consulte ou altere registros pertencentes a outro estabelecimento. *(Validado diretamente em PostgreSQL/PGlite com dois usuários e estabelecimentos distintos em `supabase/tests/rls_mod000.test.ts`).*
- [x] O repositório não contém segredos, chaves privadas ou credenciais reais.
- [x] `.env.example` documenta as variáveis públicas necessárias, sem valores secretos.
- [x] Não existem telas ou operações simuladas de produtos, estoque, vendas ou dashboard.

### 9.8. Configuração local e registro de implementação do MOD-000

#### Variáveis de ambiente necessárias

Crie um arquivo `.env.local` na raiz (não versionado) baseado em `.env.example`, informando apenas a URL e a chave pública (`anon` / `publishable`) do projeto Supabase:

```env
VITE_SUPABASE_URL="https://seu-projeto.supabase.co"
VITE_SUPABASE_ANON_KEY="sua-chave-publica-anon-ou-publishable"
```

#### Aplicação da migração SQL no Supabase

1. No painel do Supabase Cloud (SQL Editor) ou via Supabase CLI (`supabase db push`), aplique a migração versionada:
   - `supabase/migrations/202612100001_mod000_fundacao_estabelecimento.sql`
2. No painel **Authentication -> URL Configuration** do Supabase, cadastre as URLs de redirecionamento permitidas para confirmação de e-mail e recuperação de senha:
   - `http://localhost:3000/entrar`
   - `http://localhost:3000/redefinir-senha`
   - (e os respectivos domínios de produção quando publicados no Cloud Run).

#### Execução local e verificação

```bash
npm ci
npm run dev
npm run lint
npm test
npm run test:e2e
npm run build
```

#### Contratos disponibilizados aos próximos módulos

- **Contexto autenticado:** `useAuthContext()` (`src/app/providers/AuthContext.tsx`) e `EstablishmentService` (`src/modules/establishment/service/establishment.service.ts`) para obter o estabelecimento ativo do usuário autenticado sem confiar em `estabelecimento_id` enviado pela interface.
- **Banco e RLS:** função SQL `public.meu_estabelecimento_id()` e políticas RLS baseadas em `owner_user_id = auth.uid()`.
- **Nota de ambiente:** o build e os testes foram validados em Node.js `22.23.5` (ambiente local do contêiner), mantendo compatibilidade com a meta Node.js `26.x LTS` prevista em DP-012.

### Prompt de implementação — MOD-000

**1. Objetivo**

Implemente exclusivamente o MOD-000 — Fundação, autenticação e estabelecimento, conforme esta especificação e a Parte I do README. Antes de alterar qualquer arquivo, inspecione o repositório, seu estado atual, as dependências e os scripts existentes. Inicialize a aplicação somente se ela ainda não existir. Configure React, TypeScript, Vite, navegação, estilos, integração com Supabase, autenticação, onboarding e as tabelas/políticas deste módulo. Implemente as funcionalidades F-000-01 a F-000-11 e os casos UC-001, UC-017, UC-018, UC-019 e UC-020.

**2. Formato de retorno**

- Modifique os arquivos necessários no repositório, sem criar uma segunda aplicação ou duplicar estruturas existentes.
- Entregue aplicação executável, migrações SQL versionadas, testes pertinentes, `.env.example`, instruções de configuração e atualização do README.
- Apresente ao final: resumo das funcionalidades, arquivos criados/alterados, variáveis de ambiente necessárias, migrações criadas, comandos executados, testes e resultados, limitações e decisões que exigem intervenção humana.
- Demonstre que o isolamento por RLS foi testado com dois usuários/estabelecimentos distintos.

**3. Restrições**

- Siga a arquitetura MVC modular complementada por Services e Repositories e a stack aprovada na Parte I. Não substitua tecnologias ou versões principais sem autorização.
- Não implemente produtos, categorias, estoque operacional, vendas, dashboard, análises, relatórios ou planilhas.
- Não introduza Express, NestJS, Prisma, Redux ou outra infraestrutura não aprovada.
- Não acesse Supabase diretamente a partir de componentes View; use os Controllers, Services e Repositories definidos.
- Não coloque `service_role`, senha administrativa ou segredo no frontend, no repositório ou em arquivos de exemplo.
- Não use o `estabelecimento_id` enviado pela interface como autorização; derive e valide o vínculo no contexto autenticado e no banco.
- Não permita múltiplos estabelecimentos ou usuários por estabelecimento no MVP.
- Não simule autenticação, persistência, envio de e-mail ou proteção RLS com dados falsos.
- Não apague ou reestruture arquivos não relacionados sem justificativa.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais para pequenos comerciantes; não é um ERP.
- Arquitetura: MVC modular com Model, View, Controller, Services e Repositories.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Supabase e PostgreSQL; TanStack Query para dados remotos; Vitest e Playwright para testes; ESLint e Prettier.
- Hospedagem prevista: Cloud Run para a aplicação e Supabase Cloud para autenticação e banco. Não publicar durante esta tarefa sem instrução explícita.
- Uma conta autenticada corresponde a um comerciante e um estabelecimento; um usuário proprietário por estabelecimento.
- Requisitos: RF-001, RF-002, RF-003, RF-055, RF-061 e RF-062. Casos: UC-001, UC-017, UC-018, UC-019 e UC-020.
- Diagramas de referência: Parte I, Seções 3.1, 3.2 e 3.3. Arquitetura e diretórios: Parte I, Seções 4.1 a 4.5.
- As únicas entidades/tabelas comerciais deste módulo são Estabelecimento e DiaFuncionamento; a identidade é gerenciada por `auth.users`.
- Variáveis do Supabase no cliente devem conter somente URL e chave pública/anon ou publishable. Segredos administrativos não podem ser enviados ao navegador.
- O onboarding deve ser retomável se o usuário existir mas o estabelecimento ainda não tiver sido criado.
- Preserve os identificadores e atualize o README somente nas partes efetivamente implementadas. Não altere decisões funcionais aprovadas sem relatar e solicitar aprovação.

---

# 10. MOD-001 — Produtos e categorias

## 10.1. Objetivo e escopo

Implementar o catálogo de produtos e sua organização por categorias. Este módulo fornece os cadastros que serão utilizados pelo controle de estoque, pelas vendas e por todas as análises posteriores.

O comerciante deverá conseguir cadastrar, consultar, pesquisar, editar e desativar produtos, além de organizar o catálogo por categorias. O cadastro deve preservar os atributos comerciais e a unidade de medida de cada produto.

O módulo também deverá aceitar uma quantidade inicial opcional no cadastro do produto. Quando informada e maior que zero, essa quantidade será registrada como saldo de abertura por meio de uma movimentação inicial, mantendo a integridade entre o saldo atual e o histórico. Essa operação é apenas a capacidade mínima de abertura do saldo; o gerenciamento completo das movimentações pertence ao MOD-002.

**Incluído no escopo:**

- Gerenciamento de categorias.
- Cadastro, listagem, pesquisa, filtros, edição e desativação de produtos.
- Geração e preservação do código de referência do produto.
- Unidade de medida, preço de venda atual, custo atual opcional e estoque mínimo.
- Quantidade inicial opcional com registro de abertura, sem permitir alteração silenciosa do saldo.
- Validação de dados e persistência no Supabase/PostgreSQL.

**Fora do escopo deste módulo:**

- Movimentações operacionais de entrada, ajuste e perda, histórico completo ou tela de consulta de estoque (MOD-002).
- Registro, cancelamento e consulta de vendas (MOD-003).
- Importação/exportação de planilhas (MOD-004).
- Indicadores, dashboard e análises estatísticas.
- Fornecedores, compras, clientes, códigos de barras, variantes, lotes, validade e múltiplos depósitos.

## 10.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-001-01 | Cadastrar, listar, consultar e pesquisar categorias do estabelecimento. | RF-004 |
| F-001-02 | Criar e editar categorias com nome normalizado e validação de duplicidade. | RF-004 |
| F-001-03 | Desativar categorias sem apagar referências históricas. | RF-004 |
| F-001-04 | Cadastrar produtos com código de referência, nome, categoria opcional e unidade de medida. | RF-005, RF-006 |
| F-001-05 | Definir preço de venda, custo unitário opcional e estoque mínimo. | RF-006 |
| F-001-06 | Gerar código de referência único por estabelecimento quando o produto for criado manualmente. | RF-006 |
| F-001-07 | Consultar, pesquisar, filtrar e ordenar produtos. | RF-005 |
| F-001-08 | Editar os dados atuais do produto sem alterar informações já preservadas nas vendas. | RF-007, RF-008 |
| F-001-09 | Desativar produtos sem apagar seu histórico. | RF-007 |
| F-001-10 | Registrar quantidade inicial como movimentação de abertura, quando informada. | RF-006, RF-011 |

A interface deverá possuir uma área de categorias e uma área de produtos. As listagens deverão apresentar estados vazios, mensagens de validação, carregamento e falha de persistência. Pesquisa e filtros deverão operar sobre dados persistidos, e não apenas sobre registros demonstrativos.

## 10.3. Regras de negócio

1. Toda categoria e todo produto pertencem a um estabelecimento obtido do contexto autenticado.
2. O código de referência do produto será gerado pelo sistema no cadastro manual, será estável e único por estabelecimento. A interface deverá permitir copiá-lo e consultá-lo, mas não alterá-lo livremente depois de utilizado em referências históricas.
3. O nome normalizado da categoria deverá impedir duplicidades triviais dentro do estabelecimento, considerando espaços excedentes e diferenças entre letras maiúsculas/minúsculas. A comparação deverá ser feita de forma consistente no banco, não somente na interface.
4. Categoria poderá ser opcional no cadastro do produto, conforme o modelo geral. Não criar categoria padrão silenciosamente.
5. Uma categoria associada a produtos não poderá ser apagada fisicamente pela interface. Deverá ser desativada; os produtos já vinculados manterão a referência. Categoria inativa não poderá ser selecionada para novos produtos, mas continuará visível no histórico e nos detalhes dos produtos existentes.
6. Produto terá uma única unidade dentre `un`, `kg`, `g`, `L`, `mL` e `m`. Não haverá conversão automática entre unidades.
7. Quantidades de produtos fracionáveis aceitarão até três casas decimais. Para unidade `un`, a quantidade deverá ser inteira. Valores negativos serão rejeitados.
8. Preço de venda, custo unitário e estoque mínimo não poderão ser negativos. Custo unitário poderá permanecer ausente/desconhecido. Valores monetários serão tratados com precisão decimal e armazenados como `NUMERIC`, conforme a Parte I.
9. O estoque mínimo poderá ser zero. A quantidade inicial, quando informada, não poderá ser negativa e deverá respeitar a unidade do produto.
10. A criação do produto e a movimentação de abertura, quando houver quantidade inicial positiva, deverão ocorrer atomicamente. Se uma das gravações falhar, o produto não poderá ficar criado com saldo sem movimento correspondente, nem o movimento poderá existir sem o produto.
11. A criação sem quantidade inicial produzirá saldo zero. Não permitir que a interface altere `estoque_atual` diretamente sem movimento associado.
12. A capacidade de abertura não deverá antecipar o gerenciamento completo do MOD-002. Ela deverá compartilhar o mesmo contrato e a mesma regra de integridade de movimentação que será ampliada no módulo de estoque.
13. A edição do preço ou custo atual não alterará `preco_unitario_praticado`, `desconto_total` ou `custo_unitario_no_momento` dos itens de vendas anteriores.
14. Produtos que já tenham venda ou movimentação associada não poderão ser excluídos fisicamente pela interface; deverão ser desativados. A desativação preserva todas as referências.
15. Produto inativo não poderá ser selecionado em novas vendas, mas continuará consultável em vendas e movimentações históricas.
16. Não permitir alteração da unidade de medida de um produto depois que houver vendas ou movimentações associadas, pois isso tornaria as quantidades históricas incompatíveis. O comerciante poderá desativar o produto e cadastrar outro com a unidade correta.
17. Os códigos e nomes dos produtos não precisam ser globalmente únicos entre estabelecimentos; a unicidade é limitada ao estabelecimento.
18. Todas as operações de leitura e escrita devem respeitar RLS e validar que a categoria, quando informada, pertence ao mesmo estabelecimento do produto.

## 10.4. Dependências e integrações

**Dependências:**

- MOD-000: sessão autenticada, contexto de estabelecimento, rotas protegidas, Supabase configurado e RLS.

**Entidades e tabelas:**

- `Categoria` / `CATEGORIA`.
- `Produto` / `PRODUTO`.
- Integração mínima com `MovimentacaoEstoque` / `MOVIMENTACAO_ESTOQUE` para abertura de saldo.

**Contratos disponibilizados:**

- Consulta de produtos ativos por estabelecimento.
- Consulta individual de produto por identificador.
- Consulta de categorias disponíveis.
- Validação de existência, situação e unidade de produto para consumo pelo MOD-002 e MOD-003.
- Operação transacional de criação de produto com eventual saldo inicial.
- Tipos compartilhados de Produto, Categoria e UnidadeMedida.

MOD-002 e MOD-003 não deverão consultar ou alterar tabelas diretamente a partir da View. Deverão consumir os contratos definidos e manter a verificação no banco. O MOD-001 não poderá depender da interface do MOD-002; a abertura inicial será uma operação de domínio/persistência compartilhada.

## 10.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-002 | Gerenciar categorias | Implementação completa de cadastro, consulta, edição e desativação de categorias. |
| UC-003 | Gerenciar produtos | Implementação completa de cadastro, consulta, edição e desativação, incluindo saldo inicial opcional. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar os identificadores UC-002 e UC-003.

## 10.6. Diagramas

Referências aos diagramas gerais:

- **Casos de uso:** Parte I, Seção 3.1 — UC-002 e UC-003.
- **Diagrama de classes:** Parte I, Seção 3.2 — `Categoria` e `Produto`.
- **DER:** Parte I, Seção 3.3 — `CATEGORIA` e `PRODUTO`, incluindo as referências a `ESTABELECIMENTO`.
- **Integração de abertura de saldo:** relacionamento entre `PRODUTO` e `MOVIMENTACAO_ESTOQUE`, detalhado na Parte I, Seções 3.2, 3.3 e 3.4.

Qualquer mudança no modelo de atributos, cardinalidade, unicidade ou unidade de medida deverá atualizar os diagramas gerais e as migrations correspondentes.

## 10.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante autenticado consegue criar, consultar, pesquisar, editar e desativar categorias.
- [x] Não é possível cadastrar categorias duplicadas por diferenças triviais de caixa ou espaços no mesmo estabelecimento.
- [x] Categoria associada a produtos não é apagada fisicamente; desativá-la preserva os produtos vinculados.
- [x] O comerciante consegue cadastrar, consultar, pesquisar, filtrar, editar e desativar produtos.
- [x] O código de referência é gerado automaticamente, permanece estável e é único no estabelecimento.
- [x] O formulário valida nome, categoria, unidade, preço, custo opcional, estoque mínimo e quantidade inicial.
- [x] Valores e quantidades respeitam as regras de precisão e unidade da Parte I.
- [x] Um produto criado com quantidade inicial zero possui saldo zero e nenhuma movimentação artificial positiva.
- [x] Um produto criado com quantidade inicial positiva gera uma movimentação de abertura e atualiza o saldo na mesma operação atômica.
- [x] Falha na criação ou na movimentação de abertura reverte a operação inteira.
- [x] Editar preço ou custo atual não modifica itens de vendas anteriores.
- [x] Produto com histórico não pode ser excluído fisicamente pela interface; pode ser desativado.
- [x] Produto inativo não é oferecido para novas vendas, mas permanece em consultas históricas.
- [x] Um usuário não consegue consultar nem alterar categorias ou produtos de outro estabelecimento.
- [x] Testes unitários, de integração e verificações de build/lint cobrem as regras principais.

### Estado real da implementação — MOD-001

- **Migration versionada:** `supabase/migrations/202612100002_mod001_produtos_categorias.sql` (`public.categoria`, `public.produto`, `public.produto_sequencia_codigo`, contrato mínimo `public.movimentacao_estoque`, triggers de normalização/integridade/proteção de saldo e unidade, políticas RLS por `estabelecimento_id = public.meu_estabelecimento_id()`, e funções transacionais `criar_produto_com_abertura`, `listar_categorias_catalogo` e `listar_produtos_catalogo`).
- **Camadas do módulo (`src/modules/products/`):** `model/product.types.ts`, `service/product.repository.ts`, `service/product.service.ts`, `controller/useCategoriesController.ts`, `controller/useProductsController.ts`, `view/CategoriesPage.tsx` (`/categorias`) e `view/ProductsPage.tsx` (`/produtos`), além de `src/infrastructure/repositories/supabase-product.repository.ts`.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod001.test.ts`), testes unitários de domínio/serviço (`src/modules/products/model/product.types.test.ts`, `src/modules/products/service/product.service.test.ts`) e testes integrados de interface (`src/app/routes/products-categories-flow.test.tsx`).

### Prompt de implementação — MOD-001

**1. Objetivo**

Implemente exclusivamente o MOD-001 — Produtos e categorias, após verificar que MOD-000 está concluído e aprovado. Implemente UC-002 e UC-003, as funcionalidades F-001-01 a F-001-10 e os requisitos RF-004 a RF-008. Inclua a operação mínima e transacional de saldo de abertura prevista nesta especificação, sem antecipar a interface completa de movimentações de estoque.

**2. Formato de retorno**

- Inspecione primeiro a aplicação, os módulos existentes, as migrations, os contratos, os testes e o README.
- Implemente a camada Model, Controller, Service, Repository e View do módulo conforme a estrutura real do repositório.
- Crie/atualize migrations, constraints, índices, RLS, tipos, telas, formulários, validações, testes e documentação necessários.
- Apresente resumo de arquivos alterados, funcionalidades, migrations, critérios atendidos, testes executados e resultados.
- Demonstre os cenários de criação com e sem saldo inicial e a preservação do histórico após edição/desativação.

**3. Restrições**

- Não modificar a arquitetura, stack, convenções ou módulos anteriores sem justificativa e aprovação.
- Não acessar Supabase diretamente nas Views.
- Não alterar o saldo de estoque diretamente sem criar movimentação correspondente.
- Não criar telas completas de estoque, vendas, dashboard, análise estatística, relatórios ou importação/exportação.
- Não apagar produtos/categorias associados a registros históricos.
- Não modificar preço, desconto ou custo histórico dos itens de venda ao editar o cadastro atual.
- Não permitir mudança de unidade após existência de vendas ou movimentações.
- Não utilizar `any`, dados falsos como persistência ou bypass de RLS.
- Não criar contratos que obriguem módulos posteriores a acessar tabelas internas diretamente.
- Não alterar identificadores de requisitos e casos de uso.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais para pequenos comerciantes; o dashboard é o principal produto, e produtos/vendas/estoque fornecem dados para análise.
- Arquitetura: MVC modular com Model, View, Controller, Services e Repositories.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece autenticação, contexto do estabelecimento, RLS e dados básicos de estabelecimento.
- O módulo atual é MOD-001; dependência obrigatória MOD-000.
- Requisitos: RF-004 a RF-008. Casos: UC-002 e UC-003. Funcionalidades: F-001-01 a F-001-10.
- Diagramas: Parte I, Seções 3.1, 3.2 e 3.3. Arquitetura e diretórios: Parte I, Seções 4.1 a 4.5.
- Cada conta possui um estabelecimento; categorias e produtos são isolados por estabelecimento.
- Produto tem código gerado e único no estabelecimento, nome, categoria opcional, unidade (`un`, `kg`, `g`, `L`, `mL`, `m`), preço, custo opcional, saldo, estoque mínimo e situação.
- Quantidades fracionáveis permitem até três casas decimais; `un` exige inteiro. Valores monetários utilizam precisão decimal.
- Criação com saldo inicial positivo deve registrar uma movimentação `OPENING` e atualizar o saldo atomicamente. A interface completa de estoque será implementada em MOD-002.
- Categorias/produtos com histórico são desativados, não excluídos fisicamente. Produto inativo não pode ser vendido.
- Edição atual não modifica snapshots históricos de venda.
- RLS e constraints devem impedir referências cruzadas entre estabelecimentos.
- Atualize o README somente com o estado real da implementação; relate qualquer conflito entre o código existente e esta especificação antes de alterar contratos anteriores.

---

# 11. MOD-002 — Estoque

## 11.1. Objetivo e escopo

Implementar o controle operacional de estoque, permitindo ao comerciante consultar os saldos atuais e registrar entradas, ajustes e perdas. O módulo manterá um histórico imutável de movimentações, a partir do qual o saldo atual será mantido e conferido.

O estoque é uma dimensão central da análise comercial: os dados de disponibilidade alimentam alertas e indicadores, enquanto as movimentações explicam como os saldos foram alterados.

**Incluído no escopo:**

- Consulta do saldo atual por produto.
- Consulta do histórico de movimentações.
- Registro manual de entradas, ajustes e perdas.
- Pesquisa e filtros por produto, tipo e período.
- Identificação de estoque baixo e zerado.
- Atualização transacional do saldo e do histórico.
- Integração com o saldo inicial criado no MOD-001.
- Contrato de movimentação que será utilizado pelo MOD-003 para saídas de venda e retornos de cancelamento.

**Fora do escopo deste módulo:**

- Registro de vendas e cancelamento de vendas (MOD-003).
- Importação da posição atual do estoque por planilha (MOD-004).
- Compra de mercadorias, fornecedores, pedidos de compra, depósitos múltiplos ou transferência entre locais.
- Previsão automática de reposição.
- Dashboard completo ou análises estatísticas.

## 11.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-002-01 | Consultar saldo atual dos produtos. | RF-009 |
| F-002-02 | Registrar entrada manual de estoque. | RF-010, RF-011 |
| F-002-03 | Registrar ajuste positivo ou negativo de saldo. | RF-010, RF-011 |
| F-002-04 | Registrar perda de produtos. | RF-010, RF-011 |
| F-002-05 | Consultar histórico de movimentações por produto. | RF-011 |
| F-002-06 | Pesquisar e filtrar movimentações por período, produto e tipo. | RF-011 |
| F-002-07 | Destacar produtos com estoque baixo ou zerado. | RF-014 |
| F-002-08 | Manter o saldo em sincronia com o livro de movimentações. | RF-009, RF-011 |
| F-002-09 | Expor operações de domínio para que vendas e cancelamentos gerem movimentações apropriadas. | RF-012, RF-020, RF-054 |

A consulta deverá permitir localizar produtos por nome ou código de referência, filtrar por situação do estoque e abrir o histórico de um produto. A tela de movimentação deverá identificar o tipo da operação, quantidade, data/hora e observação quando aplicável.

## 11.3. Regras de negócio

1. Toda movimentação pertence a um estabelecimento e a um produto do mesmo estabelecimento.
2. O saldo de cada produto deverá corresponder à soma do saldo de abertura e de todas as movimentações efetivas aplicáveis. `estoque_atual` é uma projeção operacional mantida em sincronia com o histórico, não uma informação que possa ser editada isoladamente.
3. Tipos de movimentação previstos no domínio: `OPENING` (abertura), `ENTRY` (entrada manual), `ADJUSTMENT` (ajuste), `LOSS` (perda), `SALE_OUT` (saída gerada por venda) e `SALE_RETURN` (retorno de item de venda cancelada). O MOD-002 disponibiliza ao comerciante `ENTRY`, `ADJUSTMENT` e `LOSS`; `OPENING` é usado pelo MOD-001; `SALE_OUT` e `SALE_RETURN` serão gerados pelo MOD-003.
4. Entrada manual exige quantidade estritamente positiva e aumenta o saldo.
5. Ajuste deverá registrar uma variação assinada (`quantidade_delta`): valor positivo aumenta o saldo; valor negativo reduz. A interface deverá tornar o sentido do ajuste explícito antes da confirmação.
6. Perda exige quantidade positiva informada pelo usuário e será persistida como variação negativa. A operação não poderá produzir saldo negativo.
7. Não permitir quantidade zero, negativa em campo de entrada/perda, precisão superior a três casas ou quantidade fracionária para produto com unidade `un`.
8. O ajuste ou a perda só poderá ser concluído se o saldo resultante for maior ou igual a zero. A verificação será realizada de maneira transacional no banco para evitar concorrência que gere saldo negativo.
9. Data/hora e tipo da movimentação serão preservados. Alterações retroativas de data não reescrevem outras movimentações; a data representa o momento informado da ocorrência, enquanto a aplicação registra também o momento de criação/auditoria quando necessário.
10. Movimentações registradas não poderão ser apagadas ou editadas fisicamente pela interface. Correções deverão ocorrer por uma nova movimentação compensatória, preservando a trilha de auditoria.
11. Toda alteração de saldo e inserção da movimentação correspondente deverá ocorrer atomicamente. Falha em qualquer parte reverte a operação inteira.
12. Operações deverão usar bloqueio/atualização condicional ou mecanismo transacional equivalente para evitar que solicitações simultâneas produzam saldo negativo ou perda de atualização.
13. Produtos ativos com `0 < estoque_atual <= estoque_minimo` serão considerados com estoque baixo. Produtos ativos com saldo igual a zero serão considerados sem estoque. Produtos inativos não compõem esses indicadores, embora seus históricos permaneçam consultáveis.
14. Estoque mínimo zero significa que não há faixa positiva de alerta de estoque baixo para aquele produto; saldo zero continua sendo classificado como sem estoque.
15. O comerciante poderá consultar o histórico de produtos inativos, mas não registrar novas entradas, ajustes ou perdas para produtos inativos sem antes reativá-los, salvo operação de correção explicitamente autorizada e auditada.
16. A movimentação de abertura criada pelo MOD-001 deverá ser exibida no histórico. O MOD-002 não deverá criar uma segunda abertura para o mesmo produto.
17. `SALE_OUT` e `SALE_RETURN` deverão ser criados exclusivamente pelos fluxos transacionais de venda/cancelamento no MOD-003; não serão opções de movimentação manual neste módulo.
18. Todas as operações deverão respeitar RLS e impedir referências a produtos de outro estabelecimento.

## 11.4. Dependências e integrações

**Dependências:**

- MOD-000: autenticação, estabelecimento e RLS.
- MOD-001: catálogo de produtos, códigos, unidades, estoque mínimo e estado ativo/inativo.

**Entidades e tabelas:**

- `Produto` / `PRODUTO` — saldo atual e estoque mínimo.
- `MovimentacaoEstoque` / `MOVIMENTACAO_ESTOQUE` — livro de movimentações.

**Contratos disponibilizados ao MOD-003:**

- Consulta confiável do saldo disponível.
- Operação transacional para aplicar saída de estoque vinculada a uma venda.
- Operação transacional para registrar retorno ao estoque por cancelamento.
- Tipos de movimentação e resultado de validação de disponibilidade.

O MOD-003 deverá realizar a confirmação da venda e as movimentações de estoque dentro de uma única transação do banco. Não deverá chamar primeiro o Service de estoque e depois o Service de vendas em transações separadas.

## 11.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-004 | Registrar movimentação de estoque | Implementação de entradas, ajustes e perdas manuais. |
| UC-007 | Consultar estoque | Implementação da consulta de saldo, alertas e histórico de movimentações. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar UC-004 e UC-007. A abertura de saldo no cadastro do produto é parte de UC-003 e permanece no MOD-001.

## 11.6. Diagramas

Referências aos diagramas gerais:

- **Casos de uso:** Parte I, Seção 3.1 — UC-004 e UC-007.
- **Diagrama de classes:** Parte I, Seção 3.2 — `Produto` e `MovimentacaoEstoque`.
- **DER:** Parte I, Seção 3.3 — `PRODUTO` e `MOVIMENTACAO_ESTOQUE`, com referências ao estabelecimento e, para operações futuras, à venda e ao lote de importação.
- **Regras de integridade:** Parte I, Seção 3.4 — saldo, movimentações, isolamento e integridade transacional.

## 11.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante consegue consultar saldo e unidade de cada produto de seu estabelecimento.
- [x] O comerciante consegue registrar entradas, ajustes positivos/negativos e perdas.
- [x] Cada operação apresenta prévia do efeito no saldo antes da confirmação.
- [x] O sistema rejeita quantidades inválidas, precisão acima do permitido e valores fracionários para unidade `un`.
- [x] O sistema impede operações que produziriam saldo negativo, inclusive em solicitações concorrentes.
- [x] Cada alteração de saldo gera exatamente uma movimentação correspondente, na mesma transação.
- [x] Se a gravação falhar, nem o saldo nem a movimentação ficam parcialmente persistidos.
- [x] O comerciante consegue consultar o histórico de movimentações com filtros por produto, tipo e período.
- [x] Movimentações existentes não podem ser apagadas ou editadas fisicamente pela interface.
- [x] O sistema classifica corretamente estoque baixo e estoque zerado conforme as regras da Parte I.
- [x] A abertura de saldo criada no MOD-001 aparece no histórico e não é duplicada.
- [x] As operações destinadas ao MOD-003 possuem contratos testáveis e não dependem de chamadas em transações separadas.
- [x] RLS impede acesso a produtos e movimentações de outro estabelecimento.
- [x] Testes cobrem entrada, ajuste, perda, saldo zero, estoque mínimo, falha transacional e concorrência.

### Estado real da implementação — MOD-002

- **Migration versionada:** `supabase/migrations/202612100003_mod002_estoque.sql` (`fn_classificar_situacao_estoque`, `listar_saldos_estoque`, `listar_movimentacoes_estoque`, `registrar_movimentacao_estoque_manual` com bloqueio `SELECT ... FOR UPDATE` e atualização condicional `(estoque_atual + delta) >= 0`, e contratos transacionais `fn_estoque_verificar_disponibilidade` e `fn_estoque_aplicar_movimentacao_venda` para o MOD-003).
- **Camadas do módulo (`src/modules/inventory/`):** `model/inventory.types.ts`, `service/inventory.repository.ts`, `service/inventory.service.ts`, `controller/useInventoryController.ts`, `view/InventoryPage.tsx` (`/estoque`) e `src/infrastructure/repositories/supabase-inventory.repository.ts`.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod002.test.ts` cobrindo concorrência, rollback transacional, imutabilidade, contratos do MOD-003 e RLS), testes unitários (`src/modules/inventory/model/inventory.types.test.ts`, `src/modules/inventory/service/inventory.service.test.ts`) e testes integrados de interface (`src/app/routes/inventory-flow.test.tsx`).

### Prompt de implementação — MOD-002

**1. Objetivo**

Implemente exclusivamente o MOD-002 — Estoque, após verificar que MOD-000 e MOD-001 estão concluídos e aprovados. Implemente UC-004 e UC-007, as funcionalidades F-002-01 a F-002-09 e os requisitos RF-009 a RF-014. Implemente o histórico de movimentações, consulta de saldos, entradas, ajustes e perdas. Defina e teste os contratos transacionais que serão utilizados pelo MOD-003 para saídas de venda e retornos de cancelamento, sem implementar o fluxo de vendas.

**2. Formato de retorno**

- Inspecione as migrations, entidades, repositórios, serviços e testes existentes antes de alterar arquivos.
- Entregue as Views, Controllers, Services, Repositories, migrations, constraints, RLS, testes e atualizações documentais necessários.
- Apresente resumo das operações, tipos de movimento, contratos disponibilizados ao MOD-003, arquivos alterados, migrations e testes executados.
- Demonstre que saldo e movimento são persistidos atomicamente e que operações concorrentes não produzem saldo negativo.

**3. Restrições**

- Não alterar arquitetura, stack ou contratos anteriores sem justificativa aprovada.
- Não implementar vendas, cancelamento de vendas, dashboard, análise estatística, importação ou exportação.
- Não permitir edição direta do saldo sem movimento correspondente.
- Não permitir exclusão física de movimentações; correções devem ser compensatórias.
- Não oferecer `SALE_OUT` ou `SALE_RETURN` como operação manual do comerciante; esses tipos pertencem aos fluxos do MOD-003.
- Não usar operações de saldo e movimentação em transações separadas.
- Não confiar em validações exclusivamente no frontend para impedir saldo negativo.
- Não acessar o Supabase diretamente pela View.
- Não ignorar unidade de medida, RLS ou isolamento por estabelecimento.
- Não criar estoque negativo nem substituir o histórico por um único saldo editável.

**4. Context dump**

- Produto: plataforma de análise de dados comerciais para pequenos comerciantes. O estoque fornece dados confiáveis para alertas e análises; não é um ERP.
- Arquitetura: MVC modular com Services e Repositories.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece autenticação, estabelecimento e RLS. MOD-001 fornece categorias, produtos, códigos, unidades, preços, custos opcionais, estoque mínimo e saldo inicial.
- O módulo atual é MOD-002; dependências obrigatórias MOD-000 e MOD-001.
- Requisitos: RF-009 a RF-014. Casos: UC-004 e UC-007. Funcionalidades: F-002-01 a F-002-09.
- Diagramas: Parte I, Seções 3.1 a 3.4. Arquitetura: Parte I, Seções 4.1 a 4.5.
- Tipos de movimentação: `OPENING`, `ENTRY`, `ADJUSTMENT`, `LOSS`, `SALE_OUT` e `SALE_RETURN`. Neste módulo, comerciante opera somente `ENTRY`, `ADJUSTMENT` e `LOSS`; abertura pertence ao MOD-001; saídas e retornos de venda serão criados pelo MOD-003.
- O saldo atual é uma projeção do livro de movimentações. Toda alteração de saldo deverá ser atômica com a inserção da movimentação.
- Quantidades até três casas decimais para unidades fracionáveis; `un` exige inteiro; não há conversão automática.
- Estoque negativo é proibido. Operações concorrentes deverão ser protegidas no banco.
- O MOD-003 dependerá dos contratos transacionais deste módulo para registrar vendas e cancelar vendas sem inconsistência.
- RLS e constraints devem impedir referências cruzadas entre estabelecimentos.
- Atualize o README com o estado real da implementação e relate conflitos antes de alterar contratos existentes.

---

# 12. MOD-003 — Vendas

## 12.1. Objetivo e escopo

Implementar o registro e a consulta das vendas realizadas pelo comerciante, integrando cada transação ao catálogo de produtos e ao controle de estoque.

Este módulo transforma os registros operacionais em dados comerciais confiáveis: cada venda será composta por um ou mais itens, preservará os valores praticados no momento da transação e produzirá as movimentações de saída correspondentes. Também permitirá o cancelamento integral de vendas concluídas, mantendo o histórico e tratando corretamente os itens devolvidos ou perdidos.

**Incluído no escopo:**

- Registro manual de venda com um ou mais produtos.
- Seleção de produto ativo e quantidade disponível.
- Definição do preço praticado e desconto por item.
- Cálculo de subtotais e total da transação.
- Persistência de venda e itens com snapshots históricos.
- Baixa de estoque transacional.
- Consulta de histórico e detalhes de vendas com filtros.
- Cancelamento integral de venda concluída com motivo e destino de cada item.
- Exclusão das vendas canceladas dos KPIs de vendas válidas.

**Fora do escopo deste módulo:**

- Importação de vendas históricas e arquivos (MOD-004).
- Pagamentos, conciliação bancária, emissão fiscal, cadastro de clientes ou PDV integrado.
- Devolução parcial, reembolso parcial, parcelamento ou integração com adquirentes.
- Dashboard, análise estatística e relatórios consolidados (módulos posteriores).
- Edição de uma venda já concluída. Para corrigir uma venda, deverá ser feito o cancelamento integral e um novo registro.

## 12.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-003-01 | Iniciar venda e selecionar um ou mais produtos ativos. | RF-015 |
| F-003-02 | Informar quantidade e preço unitário praticado de cada item. | RF-016 |
| F-003-03 | Informar desconto total por item e validar seu limite. | RF-016, RF-017 |
| F-003-04 | Calcular subtotais dos itens e total da venda. | RF-017 |
| F-003-05 | Confirmar a venda com data/hora, origem e situação. | RF-018, RF-020 |
| F-003-06 | Preservar preço, desconto e custo conhecido no momento da transação. | RF-008, RF-016 |
| F-003-07 | Baixar o estoque e registrar movimentações de saída atomicamente com a venda. | RF-012, RF-020 |
| F-003-08 | Consultar histórico de vendas por período e produto. | RF-019 |
| F-003-09 | Consultar detalhes dos itens, valores, situação, origem e data/hora de uma venda. | RF-019 |
| F-003-10 | Cancelar integralmente venda concluída com motivo. | RF-054 |
| F-003-11 | Informar por item se o produto retornou ao estoque vendável ou foi classificado como perda. | RF-054 |
| F-003-12 | Restaurar estoque somente para itens retornados como vendáveis e de forma transacional. | RF-054 |

A tela de registro de venda deverá permitir adicionar e remover itens antes da confirmação, apresentar a quantidade disponível e recalcular os subtotais e o total. O histórico deverá distinguir vendas concluídas e canceladas e identificar a origem do registro quando futuramente houver vendas importadas.

## 12.3. Regras de negócio

1. Toda venda pertence ao estabelecimento autenticado. Todos os produtos dos itens devem pertencer ao mesmo estabelecimento da venda.
2. Somente produtos ativos podem ser incluídos em uma nova venda.
3. Cada venda deverá possuir pelo menos um item. Se o mesmo produto for selecionado várias vezes no formulário, a interface deverá consolidar suas quantidades em uma única linha antes da confirmação, evitando duplicidade de produto dentro da venda.
4. A quantidade de cada item deverá ser maior que zero e respeitar a unidade do produto: `un` aceita inteiro; unidades fracionáveis aceitam até três casas decimais.
5. O preço unitário praticado será preenchido inicialmente com o preço de venda atual do produto, mas poderá ser ajustado na transação quando o comerciante praticar preço diferente. A alteração não modifica o cadastro atual do produto.
6. O desconto será um valor monetário total aplicado ao item, não um percentual. Deverá ser maior ou igual a zero e não poderá ultrapassar o valor bruto do item (`quantidade × preço unitário praticado`).
7. O subtotal de cada item será calculado como `ROUND(quantidade × preço_unitário_praticado − desconto_total, 2)`. O total da venda será a soma dos subtotais já arredondados dos itens. PostgreSQL `NUMERIC` e uma estratégia decimal equivalente deverão evitar erros de ponto flutuante binário.
8. Valores monetários serão expressos em BRL com duas casas decimais. Quantidades seguirão a precisão e a unidade do produto.
9. A data/hora da venda manual será definida pelo sistema no momento da confirmação e persistida com fuso temporal adequado. O comerciante não poderá alterar livremente a data/hora de uma venda concluída; vendas de períodos anteriores deverão ser inseridas por importação histórica no MOD-004.
10. A venda manual será registrada com origem `MANUAL` e situação inicial `COMPLETED` (ou os valores equivalentes documentados no modelo de domínio).
11. O preço praticado, desconto e custo unitário conhecido serão copiados para o `ItemVenda` no momento da confirmação. Alterações posteriores no produto não poderão alterar esses snapshots.
12. Antes de concluir a venda, o sistema deverá validar o saldo disponível novamente no banco. A validação feita anteriormente na interface é apenas informativa e não garante disponibilidade no momento da confirmação.
13. Venda, itens, movimentações `SALE_OUT` e atualização dos saldos deverão ser persistidos em uma única transação no PostgreSQL. Se uma parte falhar, toda a operação será revertida.
14. Operações simultâneas não poderão vender mais unidades do que o saldo disponível. A função transacional deverá utilizar bloqueio ou atualização condicional segura no banco.
15. A confirmação deverá possuir proteção contra repetição acidental de requisição (idempotency key ou mecanismo equivalente), para que duplo clique, timeout ou repetição de chamada não criem vendas duplicadas.
16. Venda concluída não poderá ser editada nem apagada fisicamente pela interface. Para correção, deverá ser cancelada integralmente e, se necessário, registrada novamente.
17. Cancelamento exige motivo não vazio e só poderá ser realizado para venda concluída pertencente ao estabelecimento.
18. Para cada item cancelado, o comerciante deverá indicar um dos destinos: `RETURN_TO_STOCK` (retorna ao estoque vendável) ou `LOSS` (não retorna ao estoque vendável).
19. Para item com destino `RETURN_TO_STOCK`, o sistema cria uma movimentação positiva `SALE_RETURN`. Para item com destino `LOSS`, mantém-se a saída original `SALE_OUT`, sem gerar uma segunda baixa ou retorno.
20. O cancelamento, o registro do motivo, as decisões por item e as movimentações de retorno deverão ser atômicos. Se qualquer item falhar, o cancelamento inteiro será revertido.
21. Uma venda cancelada não poderá ser cancelada novamente e não poderá participar de faturamento, quantidade de vendas, ticket médio ou outros KPIs de vendas válidas.
22. Quando o MOD-004 introduzir vendas históricas importadas, elas serão identificadas pela origem `IMPORT`. Cancelar uma venda histórica importada não deverá alterar o estoque atual, pois a importação histórica não realizou baixa de estoque.
23. O histórico de vendas deverá apresentar filtros por período e produto, paginação ou carregamento incremental quando necessário, estados vazios e mensagens de erro.
24. Todas as consultas e operações deverão respeitar RLS e impedir referências cruzadas entre estabelecimentos.
25. Não registrar dados de pagamento, cliente, impostos, taxas ou lucro no MVP, pois esses campos não foram incluídos no escopo aprovado.

## 12.4. Dependências e integrações

**Dependências:**

- MOD-000: sessão, estabelecimento e RLS.
- MOD-001: produtos ativos, unidade de medida, preço atual e custo opcional.
- MOD-002: consulta de disponibilidade e contrato transacional de movimentação de estoque.

**Entidades e tabelas:**

- `Produto` / `PRODUTO` — produto comercializado e seu estado atual.
- `Venda` / `VENDA` — cabeçalho da transação.
- `ItemVenda` / `ITEM_VENDA` — produtos, quantidades e snapshots comerciais.
- `MovimentacaoEstoque` / `MOVIMENTACAO_ESTOQUE` — saídas e retornos vinculados à venda.

**Dados disponibilizados aos módulos posteriores:**

- Vendas concluídas e não canceladas para os KPIs comerciais.
- Itens vendidos com produto, quantidade, preço, desconto e custo conhecido no momento da venda.
- Data/hora e origem da transação para análises temporais.
- Histórico de cancelamentos para auditoria, excluindo-os dos indicadores de vendas válidas.

O MOD-005 (Dashboard), MOD-006 (Análise estatística) e MOD-007 (Relatórios) deverão consumir dados por serviços/repositórios ou consultas agregadas adequadas, sem duplicar regras de cálculo financeiro. As fórmulas de KPI continuam normativas na Parte I.

## 12.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-005 | Registrar venda | Implementação completa de venda com itens e baixa de estoque transacional. |
| UC-006 | Consultar histórico de vendas | Implementação completa de listagem, filtros e detalhes. |
| UC-016 | Cancelar venda | Implementação de cancelamento integral, motivo e destino dos itens. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar os identificadores UC-005, UC-006 e UC-016. O fluxo de importação de vendas históricas continua pertencendo a UC-014 e ao MOD-004.

## 12.6. Diagramas

Referências aos diagramas gerais:

- **Casos de uso:** Parte I, Seção 3.1 — UC-005, UC-006 e UC-016.
- **Diagrama de classes:** Parte I, Seção 3.2 — `Venda`, `ItemVenda`, `Produto` e `MovimentacaoEstoque`.
- **DER:** Parte I, Seção 3.3 — `VENDA`, `ITEM_VENDA`, `PRODUTO` e `MOVIMENTACAO_ESTOQUE`.
- **Regras de integridade:** Parte I, Seção 3.4 — transação de venda, snapshots históricos, cancelamento e isolamento por estabelecimento.

Não criar diagramas paralelos. Alterações necessárias no domínio deverão atualizar os diagramas centrais e manter compatibilidade com os módulos anteriores.

## 12.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante consegue iniciar uma venda e incluir um ou mais produtos ativos.
- [x] O formulário apresenta a quantidade disponível e impede quantidade inválida ou incompatível com a unidade.
- [x] O comerciante consegue ajustar o preço praticado e informar desconto por item, respeitando os limites.
- [x] Subtotais e total são calculados com precisão decimal e seguem a regra de arredondamento definida.
- [x] A venda preserva snapshots de preço, desconto e custo conhecido no momento da confirmação.
- [x] O sistema revalida o estoque no banco no momento da confirmação.
- [x] Venda, itens, saídas de estoque e atualização do saldo são atômicos.
- [x] Duas solicitações concorrentes não conseguem vender mais que o estoque disponível.
- [x] Repetir uma solicitação por falha de rede ou duplo clique não cria uma segunda venda.
- [x] O comerciante consegue consultar histórico por período e produto, e consultar os detalhes de uma venda.
- [x] O comerciante consegue cancelar integralmente uma venda concluída e informar o motivo.
- [x] Para cada item, o comerciante consegue escolher retorno vendável ou perda.
- [x] Itens retornados geram `SALE_RETURN`; itens classificados como perda não geram retorno ao saldo.
- [x] O cancelamento e todos os movimentos de retorno são atômicos.
- [x] Venda cancelada não participa dos KPIs de vendas válidas.
- [x] O fluxo de cancelamento diferencia a origem `MANUAL` da origem `IMPORT`, preparando a integração futura sem antecipar o MOD-004.
- [x] O usuário não consegue consultar ou operar vendas de outro estabelecimento.
- [x] Testes cobrem cálculo, arredondamento, estoque insuficiente, concorrência, idempotência, cancelamento, retorno, perda e rollback.

### Estado real da implementação — MOD-003

- **Migration versionada:** `supabase/migrations/202612100004_mod003_vendas.sql` (tabelas `public.venda` e `public.item_venda`, índices parciais de idempotência e de código externo, triggers de imutabilidade `trg_venda_proteger` e `trg_item_venda_proteger`, FK composta de `movimentacao_estoque` para `venda`, políticas RLS por `estabelecimento_id`, além das RPCs `registrar_venda_manual`, `cancelar_venda`, `listar_vendas_historico` e `listar_itens_venda` integradas aos contratos do MOD-002 `fn_estoque_aplicar_movimentacao_venda`).
- **Camadas do módulo (`src/modules/sales/`):** `model/sales.types.ts` (aritmética decimal exata via `BigInt` em centavos/milésimos e arredondamento `half-away-from-zero`, espelhando `ROUND(numeric, 2)` do PostgreSQL, e agregação de vendas válidas para KPIs), `service/sales.repository.ts`, `service/sales.service.ts`, `controller/useSalesController.ts`, `view/SalesPage.tsx` (`/vendas`), `view/SaleDetailModal.tsx`, `view/CancelSaleModal.tsx` e `src/infrastructure/repositories/supabase-sales.repository.ts`.
- **Idempotência e concorrência:** `registrar_venda_manual` utiliza `idempotency_key` único por estabelecimento com `pg_advisory_xact_lock`, validação de assinatura canônica dos itens para rejeitar reutilização com payload divergente (`IDEMPOTENCY_CONFLICT`) e bloqueio determinístico `SELECT ... FOR UPDATE` ordenado por `produto_id` antes da baixa via MOD-002.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod003.test.ts`), testes unitários de cálculo/arredondamento e serviço (`src/modules/sales/model/sales.types.test.ts`, `src/modules/sales/service/sales.service.test.ts`) e testes integrados de interface (`src/app/routes/sales-flow.test.tsx`).

### Prompt de implementação — MOD-003

**1. Objetivo**

Implemente exclusivamente o MOD-003 — Vendas, após verificar que MOD-000, MOD-001 e MOD-002 estão concluídos e aprovados. Implemente UC-005, UC-006 e UC-016; funcionalidades F-003-01 a F-003-12; e requisitos RF-008, RF-012, RF-015 a RF-020 e RF-054. A venda deverá ser integrada ao estoque por uma única operação transacional no PostgreSQL.

**2. Formato de retorno**

- Inspecione primeiro os módulos existentes, seus contratos, as migrations, o banco, os tipos e os testes.
- Implemente Views, Controllers, Services, Repositories, migrations/constraints se necessárias, funções transacionais, RLS, testes e atualizações do README.
- Entregue fluxo de registro, histórico/detalhamento e cancelamento integral.
- Apresente a fórmula de cálculo implementada, a regra de arredondamento, os contratos de integração com estoque e o tratamento de idempotência.
- Apresente arquivos criados/alterados, migrations, testes executados, resultados e limitações restantes.
- Demonstre os cenários de venda com múltiplos itens, estoque insuficiente, operações concorrentes, falha transacional e cancelamento com retorno/perda.

**3. Restrições**

- Não alterar arquitetura, stack, requisitos ou contratos dos módulos anteriores sem justificativa e aprovação explícita.
- Não implementar pagamentos, clientes, emissão fiscal, compras, fornecedores, dashboard, análise estatística, relatórios ou importação/exportação.
- Não editar ou apagar fisicamente vendas concluídas; correções devem usar cancelamento integral e novo registro.
- Não permitir estoque negativo ou validar disponibilidade somente no frontend.
- Não separar a gravação de venda, itens, movimentações e saldo em transações independentes.
- Não usar ponto flutuante binário sem estratégia decimal segura para dinheiro.
- Não deixar que edição posterior do produto altere snapshots históricos.
- Não cancelar novamente uma venda já cancelada.
- Não gerar retorno de estoque para item classificado como perda ou venda histórica importada.
- Não permitir acesso a registros de outro estabelecimento.
- Não acessar Supabase diretamente pela View.
- Não modificar os módulos anteriores para acomodar uma implementação apressada; adapte-se aos seus contratos ou relate a incompatibilidade.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais para pequenos comerciantes. Vendas e estoque fornecem dados confiáveis para o dashboard e as análises; não é um PDV completo nem um ERP.
- Arquitetura: MVC modular complementada por Services e Repositories.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece autenticação, estabelecimento e RLS. MOD-001 fornece produtos e unidades. MOD-002 fornece saldo, movimentações e contratos transacionais de estoque.
- O módulo atual é MOD-003; dependências obrigatórias MOD-000, MOD-001 e MOD-002.
- Requisitos: RF-008, RF-012, RF-015 a RF-020 e RF-054. Casos: UC-005, UC-006 e UC-016. Funcionalidades: F-003-01 a F-003-12.
- Diagramas: Parte I, Seções 3.1 a 3.4. Arquitetura: Parte I, Seções 4.1 a 4.5.
- Uma venda possui um ou mais itens. Cada item registra produto, quantidade, preço praticado, desconto e custo conhecido no momento.
- Quantidade respeita unidade do produto (`un`, `kg`, `g`, `L`, `mL`, `m`). Preços em BRL com duas casas; quantidades até três casas para unidades fracionáveis e inteiras para `un`.
- Desconto é valor monetário total por item. Subtotal = `ROUND(quantidade × preço unitário praticado − desconto total, 2)`. Total da venda = soma dos subtotais arredondados.
- Registro manual gera venda `COMPLETED` de origem `MANUAL`; data/hora é atribuída pelo sistema no momento da confirmação.
- Venda, itens, movimentações `SALE_OUT` e atualização de saldo devem ocorrer em uma transação no PostgreSQL; proteger concorrência e repetição de requisição.
- Cancelamento é integral. Cada item retorna ao estoque como `SALE_RETURN` ou é classificado como perda sem segunda baixa. Venda cancelada não entra nos KPIs.
- O futuro MOD-004 importará vendas históricas sem baixar estoque. O cancelamento de registros de origem `IMPORT` não poderá alterar o saldo atual.
- RLS e constraints devem impedir referências cruzadas entre estabelecimentos.
- Atualize o README com o estado real da implementação e relate qualquer incompatibilidade antes de alterar contratos anteriores.

---

---

# 13. MOD-004 — Importação e exportação de dados

## 13.1. Objetivo e escopo

Implementar os mecanismos padronizados de entrada em lote e saída de dados da plataforma. O módulo deverá permitir que o comerciante baixe modelos oficiais XLSX, preencha esses modelos fora da plataforma, importe produtos/categorias, vendas históricas e posição atual do estoque, visualize uma prévia da validação e confirme ou cancele a operação. Também deverá permitir exportar os dados comerciais estruturados em arquivos compatíveis com os modelos oficiais.

Este módulo é importante para permitir que comerciantes que já possuem registros em planilhas aproveitem seu histórico sem precisar cadastrar tudo manualmente. A importação de vendas históricas deverá alimentar os módulos de dashboard, análise e relatórios sem repetir movimentações no estoque atual.

**Incluído no escopo:**

- Disponibilizar os três modelos oficiais versionados: catálogo de categorias e produtos, vendas históricas e posição atual do estoque.
- Ler arquivos `.xlsx` com SheetJS Community Edition.
- Validar estrutura, versão, abas, cabeçalhos, campos, tipos, referências, unidades e regras de negócio.
- Apresentar prévia com linhas novas, duplicidades idênticas, avisos e erros impeditivos.
- Importar categorias e produtos respeitando os códigos de referência e as regras de normalização.
- Importar vendas históricas com data/hora, itens, preço, desconto e situação original, sem baixar o estoque.
- Importar posição atual do estoque como abertura somente nas condições definidas na Parte I.
- Registrar lotes confirmados e seus resultados.
- Exportar produtos/categorias, vendas e posição atual do estoque em estruturas oficiais reimportáveis.

**Fora do escopo deste módulo:**

- Importar CSV, XLS antigo, ODS, PDF, arquivos arbitrários ou planilhas criadas a partir de estruturas diferentes dos modelos oficiais.
- Integração automática com sistemas de terceiros, APIs de PDV ou serviços externos.
- Sincronização bidirecional em tempo real com outras aplicações.
- Exportação de relatórios analíticos consolidados, que pertence ao MOD-007. O MOD-004 exporta dados estruturados reimportáveis.
- Atualização silenciosa de produtos ou vendas existentes a partir de linhas conflitantes.
- Reprocessamento de vendas históricas para gerar baixas ou retornos no estoque atual.

## 13.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-004-01 | Disponibilizar o modelo XLSX oficial de categorias e produtos, com instruções e identificação da versão. | RF-043, RF-056 |
| F-004-02 | Disponibilizar o modelo XLSX oficial de vendas históricas, com uma linha por item vendido e identificadores externos estáveis. | RF-043, RF-056 |
| F-004-03 | Disponibilizar o modelo XLSX oficial de posição atual do estoque. | RF-043, RF-056 |
| F-004-04 | Receber arquivo XLSX e identificar o tipo de importação e a versão do modelo. | RF-044, RF-056 |
| F-004-05 | Validar abas, cabeçalhos, tipos, campos obrigatórios, datas, unidades, referências e consistência dos dados. | RF-044 a RF-046, RF-056 |
| F-004-06 | Apresentar prévia de registros novos, duplicidades idênticas, avisos e erros, identificando linha e coluna quando possível. | RF-047, RF-053, RF-059 |
| F-004-07 | Permitir confirmar ou cancelar a importação após consultar a prévia. | RF-048, RF-058 |
| F-004-08 | Importar categorias e produtos novos, reutilizando categorias equivalentes e respeitando códigos de referência únicos. | RF-045, RF-046, RF-053, RF-059 |
| F-004-09 | Importar vendas históricas concluídas ou canceladas, agrupando corretamente as linhas por transação e preservando seus identificadores externos. | RF-045, RF-046, RF-050, RF-057, RF-059 |
| F-004-10 | Importar posição inicial do estoque somente quando permitido pelas regras de movimentação existentes. | RF-045, RF-051, RF-060 |
| F-004-11 | Registrar lote confirmado, versão do modelo, período coberto quando aplicável, declaração de completude e resumo do resultado. | RF-049, RF-057, RF-058 |
| F-004-12 | Detectar reimportações idênticas e conflitos de mesma chave com conteúdo diferente, sem duplicar ou sobrescrever registros. | RF-053, RF-059 |
| F-004-13 | Exportar catálogo de produtos/categorias em formato compatível com o modelo oficial. | RF-052 |
| F-004-14 | Exportar histórico de vendas em formato compatível com o modelo oficial, incluindo identificadores estáveis dos itens. | RF-052 |
| F-004-15 | Exportar posição atual de estoque em formato compatível com o modelo oficial. | RF-052 |
| F-004-16 | Consultar o resultado das importações confirmadas anteriormente. | RF-049 |

Os modelos deverão conter uma aba de instruções e a identificação inequívoca da versão. Os nomes das abas, cabeçalhos e tipos serão definidos como contratos de dados e não poderão ser alterados sem atualização da versão do modelo e da documentação.

## 13.3. Regras de negócio

1. O único formato aceito no MVP é `.xlsx`. Arquivos `.xls`, `.csv`, `.ods`, PDFs e arquivos que não correspondam ao modelo oficial versionado deverão ser rejeitados.
2. Serão disponibilizados três modelos: catálogo de categorias e produtos; vendas históricas; posição atual de estoque. O modelo de catálogo conterá abas `INSTRUCOES`, `CATEGORIAS` e `PRODUTOS`. Os modelos de vendas e estoque conterão suas próprias abas de instruções e dados.
3. A versão do modelo deverá ser verificada antes de interpretar os dados. Versão ausente, desconhecida ou incompatível deverá bloquear a importação e informar a necessidade de baixar um modelo atualizado.
4. A planilha de catálogo não será responsável por importar o saldo atual. O saldo será importado separadamente pelo modelo de posição de estoque. Produtos criados por importação do catálogo iniciarão com saldo zero até que uma posição inicial seja importada ou uma movimentação seja registrada.
5. A importação de categorias deverá normalizar espaços e diferenças entre maiúsculas/minúsculas para localizar categorias equivalentes no mesmo estabelecimento. Categorias existentes equivalentes serão reutilizadas; categorias ausentes poderão ser criadas a partir da aba `CATEGORIAS`.
6. O código de referência do produto será obrigatório e único no estabelecimento. Produto com código novo poderá ser criado. Produto com código existente e conteúdo normalizado idêntico será tratado como duplicidade idêntica. Mesmo código com conteúdo diferente será conflito; o sistema não atualizará o produto silenciosamente.
7. A planilha de vendas históricas terá uma linha por item vendido. Linhas de itens pertencentes à mesma transação compartilharão o mesmo código externo da venda; cada item possuirá seu próprio código externo de item, único dentro daquela venda.
8. A repetição do código externo da venda em várias linhas do mesmo arquivo é esperada. Não deve ser tratada como duplicidade quando as linhas representam itens distintos da mesma transação.
9. Todas as linhas pertencentes à mesma venda deverão manter consistência de data/hora e situação. O código externo da venda e o conjunto completo de itens serão usados na detecção de reimportações. Código de item repetido na mesma venda com conteúdo diferente será conflito.
10. Para uma venda importada já existente, o mesmo código externo e o mesmo conjunto normalizado de itens serão considerados duplicidade idêntica e não serão inseridos novamente. O mesmo código externo com conjunto diferente de itens ou dados diferentes será conflito e bloqueará a confirmação do lote.
11. A planilha de vendas deverá referenciar produtos já cadastrados no estabelecimento pelo código de referência. A importação histórica não criará produtos implicitamente nem alterará o catálogo. Produtos inativos poderão ser referenciados quando já existirem, pois podem aparecer em vendas antigas.
12. Vendas históricas concluídas serão gravadas com origem `IMPORT`, situação concluída e data/hora fornecida na planilha, sujeita à validação. Não criar `SALE_OUT` nem qualquer outra movimentação de estoque para essas vendas.
13. Vendas históricas canceladas deverão conter data/hora do cancelamento e motivo. Serão gravadas como canceladas e preservadas para consulta/auditoria, mas não participarão dos KPIs de vendas válidas. Não gerar retorno ou baixa de estoque para vendas históricas importadas.
14. O comerciante deverá informar o início e o fim do período coberto pela importação de vendas históricas e declarar se o histórico está completo nesse intervalo. As datas das vendas deverão pertencer ao intervalo informado. Essa declaração será registrada no `LOTE_IMPORTACAO` e usada pelos módulos analíticos para avaliar a cobertura.
15. A posição atual do estoque poderá ser importada como abertura somente para produtos sem histórico de movimentações. Se o produto já possuir movimentações, a importação de quantidade diferente do saldo atual será bloqueada e o comerciante deverá utilizar o módulo Estoque para registrar um ajuste. Se a quantidade importada for idêntica ao saldo atual, o registro poderá ser tratado como duplicidade/no-op, sem criar movimentação adicional.
16. Para produto sem histórico de movimentações, uma quantidade inicial positiva deverá gerar uma movimentação `OPENING` associada ao lote e atualizar o saldo atomicamente. Quantidade inicial zero não deverá criar movimentação de valor zero; o saldo permanecerá em zero e o lote registrará o produto processado.
17. A importação de planilha deverá apresentar prévia antes de qualquer gravação definitiva. A prévia distinguirá registros novos, duplicidades idênticas, avisos e erros impeditivos, sempre que possível com referência à linha e coluna de origem.
18. Erros impeditivos, conflitos de chaves ou inconsistências de integridade bloquearão a confirmação do arquivo inteiro. O comerciante poderá corrigir a planilha e enviar novamente ou cancelar. Não haverá importação parcial silenciosa.
19. Ao confirmar, o sistema deverá revalidar no backend os dados e as regras de negócio. Validação realizada apenas no navegador não será considerada suficiente. A gravação dos registros novos, movimentações de abertura quando aplicáveis e registro do lote confirmado deverá ser feita em uma única transação no PostgreSQL. Falha em qualquer etapa deverá reverter a operação inteira.
20. Pré-visualizar ou cancelar uma importação não deverá modificar produtos, vendas, estoque ou lotes confirmados. Somente uma importação confirmada e concluída deverá gerar seu registro definitivo de lote.
21. Cada lote confirmado deverá registrar estabelecimento, tipo de dados, nome do arquivo, versão do modelo, data/hora, situação e quantidades de novos registros, duplicidades idênticas e registros rejeitados/impeditivos conforme o contrato da tabela `LOTE_IMPORTACAO`. Também deverá registrar período e completude para vendas históricas.
22. A reimportação de um mesmo catálogo, conjunto de vendas ou posição de estoque não poderá criar duplicidades. O comportamento deverá ser idempotente conforme as chaves estáveis e o conteúdo normalizado.
23. Para exportar vendas manuais que ainda não possuam identificadores externos, o arquivo deverá utilizar identificadores estáveis derivados dos IDs internos da venda e de seus itens. Na reimportação pelo mesmo estabelecimento, esses identificadores deverão ser reconhecidos como registros já existentes quando o conteúdo coincidir; conteúdo divergente será conflito. Para vendas já importadas, preservar os identificadores externos originais.
24. Exportar produtos/categorias, vendas ou posição de estoque deverá utilizar a estrutura da versão oficial correspondente. A exportação deverá incluir os códigos de referência e identificadores necessários para detectar reimportações. Não exportar segredos, dados de autenticação ou dados de outros estabelecimentos.
25. Uma posição de estoque exportada e reimportada com o mesmo saldo será um no-op idempotente. Se o produto já possuir histórico de movimentações e o saldo informado diferir do saldo atual, bloquear a importação e orientar o uso de ajuste manual; não sobrescrever o saldo.
26. A exportação de dados estruturados deverá preservar estados e datas necessários à reimportação. Exportações de relatórios agregados, formatadas para consulta, pertencem ao MOD-007 e não precisam ser reimportáveis.
27. Todas as importações, exportações e consultas de lotes deverão respeitar autenticação e RLS. Um estabelecimento não poderá importar, visualizar ou exportar dados de outro.
28. A leitura e a geração de XLSX serão realizadas por SheetJS Community Edition, mas a biblioteca não substitui a validação de schema, domínio e autorização no backend.

## 13.4. Dependências e integrações

**Dependências obrigatórias:**

- MOD-000: autenticação, estabelecimento, contexto do comerciante e RLS.
- MOD-001: categorias, produtos, códigos de referência e unidades de medida.
- MOD-002: saldo atual, histórico de movimentações e operação de abertura de estoque.
- MOD-003: vendas, itens, cancelamentos, origem e identificadores históricos.

**Entidades e tabelas utilizadas:**

- `Estabelecimento` — proprietário dos dados e do lote.
- `Categoria` e `Produto` — destino da importação do catálogo.
- `Venda` e `ItemVenda` — destino das vendas históricas.
- `MovimentacaoEstoque` — registro de abertura do saldo inicial importado.
- `LoteImportacao` — auditoria da importação confirmada.

**Contratos disponibilizados aos módulos posteriores:**

- Dados comerciais importados seguem as mesmas regras de domínio dos dados registrados manualmente, respeitando as diferenças de origem.
- Vendas importadas ficam disponíveis para os KPIs, análises temporais e relatórios, sem alterar estoque.
- Lotes de vendas históricas fornecem período coberto e declaração de completude para as regras de observações sem venda.
- Dados estruturados exportados podem ser reimportados usando os identificadores estáveis e as regras de idempotência.

## 13.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-013 | Baixar modelo de planilha | Implementação dos três modelos oficiais XLSX versionados. |
| UC-014 | Importar planilha | Implementação completa de pré-validação, prévia, confirmação/cancelamento, importação atômica e consulta do resultado do lote. |
| UC-015 | Exportar dados ou relatório | Implementação da exportação de dados estruturados reimportáveis: catálogo, vendas e posição atual do estoque. A exportação de relatórios consolidados será concluída no MOD-007. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar os identificadores UC-013, UC-014 e UC-015.

## 13.6. Diagramas

Referências aos diagramas gerais da Parte I:

- **Diagrama de casos de uso:** Seção 3.1 — UC-013, UC-014 e UC-015.
- **Diagrama de classes:** Seção 3.2 — `LoteImportacao`, `Categoria`, `Produto`, `Venda`, `ItemVenda` e `MovimentacaoEstoque`.
- **DER:** Seção 3.3 — `LOTE_IMPORTACAO`, `CATEGORIA`, `PRODUTO`, `VENDA`, `ITEM_VENDA` e `MOVIMENTACAO_ESTOQUE`.
- **Regras de integridade:** Seção 3.4 — unicidade dos códigos, idempotência, vendas importadas sem baixa, abertura de estoque, atomicidade do lote e isolamento por estabelecimento.

Não criar diagramas paralelos. Caso a inspeção do código revele atributo ou relação ausente na modelagem geral, registrar a divergência e propor atualização da Parte I antes de alterar o modelo.

## 13.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante consegue baixar os três modelos oficiais XLSX e cada modelo identifica sua versão e contém instruções.
- [x] O sistema aceita somente XLSX que corresponda ao tipo e à versão oficiais esperados.
- [x] Arquivos de formato, abas, cabeçalhos ou versão incompatíveis são rejeitados com explicação compreensível.
- [x] A prévia apresenta novos registros, duplicidades, avisos e erros impeditivos, identificando linha/coluna sempre que possível.
- [x] Nenhum dado é persistido antes da confirmação do comerciante.
- [x] O backend revalida os dados e as regras antes da gravação.
- [x] O catálogo importa categorias e produtos, reutilizando categorias equivalentes e detectando conflitos de códigos de produto.
- [x] A importação histórica agrupa corretamente itens com o mesmo código externo de venda e exige código externo estável por item.
- [x] Vendas históricas concluídas e canceladas preservam origem, data, situação e dados obrigatórios de cancelamento.
- [x] Vendas históricas importadas não criam `SALE_OUT`, `SALE_RETURN` nem alteram o saldo atual.
- [x] A importação de estoque cria movimentação `OPENING` para saldo positivo somente quando não há histórico de movimentações.
- [x] Reimportar o mesmo conjunto de dados não cria registros duplicados nem movimentações adicionais.
- [x] Mesma chave com conteúdo divergente bloqueia a confirmação e apresenta conflito.
- [x] Um lote com erro impeditivo não grava parcialmente produtos, vendas, itens, movimentações ou lote confirmado.
- [x] A confirmação grava todos os novos registros e o lote de auditoria em uma única transação.
- [x] O sistema registra período coberto e declaração de completude dos lotes de vendas históricas.
- [x] Exportações estruturadas seguem os modelos oficiais e preservam códigos necessários à reimportação.
- [x] Reimportar exportação de vendas manuais pelo mesmo estabelecimento é reconhecido como duplicidade quando o conteúdo coincide.
- [x] Reimportar snapshot de estoque idêntico não altera o saldo; diferença para produto com histórico de movimentações é bloqueada e orienta ajuste manual.
- [x] O comerciante consegue consultar o resultado dos lotes confirmados.
- [x] RLS impede importar, consultar ou exportar dados de outro estabelecimento.
- [x] Testes cobrem versão inválida, abas ausentes, campos inválidos, categoria reutilizada, produto duplicado/conflitante, venda com múltiplos itens, venda cancelada, estoque inicial, reimportação idempotente, conflito, cancelamento da prévia e rollback transacional.

### Estado real da implementação — MOD-004

- **Migration versionada:** `supabase/migrations/202612100005_mod004_importacao_exportacao.sql` (tabela `public.lote_importacao` com restrição imutável `trg_lote_importacao_proteger`, FKs compostas de `venda` e `movimentacao_estoque` por `(estabelecimento_id, lote_importacao_id)`, RLS por `estabelecimento_id`, helper de contrato `fn_mod004_validar_contrato_arquivo`, RPCs transacionais `importar_catalogo_lote`, `importar_vendas_historicas_lote` e `importar_posicao_estoque_lote`, além das consultas `listar_lotes_importacao` e `exportar_vendas_estruturadas`).
- **Camadas do módulo (`src/modules/imports-exports/`):** `model/import-export.types.ts` (contratos oficiais `v1.0.0`, limites de 10 MB e 10.000 linhas por lote e validação de período), `model/xlsx-workbook.ts` (leitura/geração `.xlsx` com SheetJS CE, verificação binária OOXML `PK/xl/`, parsing no fuso `America/Fortaleza` e exportação estruturada reimportável), `service/import-export.repository.ts`, `service/import-export.service.ts`, `controller/useImportExportController.ts`, `view/ImportExportPage.tsx` (`/importacao-exportacao`) e `src/infrastructure/repositories/supabase-import-export.repository.ts`.
- **Contratos e idempotência:** vendas históricas gravam com `origem = 'IMPORT'` sem movimentação de estoque e com agrupamento por `codigo_venda_externo` + `codigo_item_externo`; vendas manuais exportadas utilizam `venda.id` e `item_venda.id` como identificadores estáveis reconhecidos na reimportação; abertura inicial de estoque (`OPENING`) verifica ausência de linhas em `movimentacao_estoque` para não bloquear produtos importados apenas com vendas históricas.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod004.test.ts`), testes unitários XLSX e de serviço (`src/modules/imports-exports/model/xlsx-workbook.test.ts`, `src/modules/imports-exports/service/import-export.service.test.ts`) e fluxo integrado de UI (`src/app/routes/import-export-flow.test.tsx`).

### Prompt de implementação — MOD-004

**1. Objetivo**

Implemente exclusivamente o MOD-004 — Importação e exportação de dados, após verificar que MOD-000, MOD-001, MOD-002 e MOD-003 estão concluídos e aprovados. Implemente F-004-01 a F-004-16 e os requisitos RF-043 a RF-053 e RF-056 a RF-060. Implemente UC-013, UC-014 e a parte de dados estruturados de UC-015. A importação deverá aceitar exclusivamente modelos oficiais XLSX versionados, realizar prévia e validação, e gravar os dados confirmados atomicamente no PostgreSQL.

**2. Formato de retorno**

- Inspecione a implementação real dos módulos anteriores, suas migrations, constraints, RLS, entidades, tipos, serviços, repositórios e testes antes de modificar qualquer arquivo.
- Implemente os modelos XLSX oficiais, interface de importação, validação, prévia, confirmação/cancelamento, auditoria de lotes e exportação estruturada.
- Apresente a estrutura exata de cada modelo (abas, cabeçalhos, versão e campos), regras de normalização, chaves de idempotência e contratos de importação/exportação.
- Entregue migrations/RPC ou mecanismos transacionais necessários, testes unitários e de integração, arquivos criados/alterados e atualização do README.
- Demonstre importação de catálogo, venda histórica com vários itens, venda cancelada, posição inicial de estoque, reimportação idêntica, conflito de conteúdo, cancelamento e rollback.
- Informe limitações de tamanho ou volume identificadas, sem enfraquecer a exigência de atomicidade do lote.

**3. Restrições**

- Não alterar a arquitetura MVC modular nem a stack aprovada.
- Não implementar CSV, XLS antigo, ODS, PDF, planilhas arbitrárias ou integração com sistemas externos.
- Não modificar silenciosamente produtos/vendas existentes diante de conflito.
- Não permitir que vendas históricas gerem baixa ou retorno de estoque.
- Não sobrescrever estoque de produto com histórico de movimentações; divergência deverá ser resolvida pelo módulo Estoque.
- Não gravar dados antes da confirmação; não permitir importação parcial silenciosa.
- Não confiar exclusivamente na validação do frontend nem na origem supostamente oficial do arquivo.
- Não alterar regras transacionais de vendas e estoque dos módulos anteriores sem aprovação explícita.
- Não criar uma segunda implementação de cálculos de KPI ou análise estatística.
- Não exportar dados de outro estabelecimento nem segredos de autenticação.
- Não implementar exportação de relatórios agregados; essa responsabilidade pertence ao MOD-007.
- Não modificar módulos anteriores para acomodar uma implementação apressada. Se os contratos atuais forem insuficientes, relatar a incompatibilidade e propor a alteração antes de aplicá-la.

**4. Context dump**

- Produto: plataforma de análise de dados comerciais para pequenos comerciantes. Os registros de produtos, vendas e estoque alimentam dashboard e análises; a aplicação não é um ERP.
- Arquitetura: MVC modular, complementada por Services e Repositories. View não acessa Supabase diretamente.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts + echarts-for-react, React Hook Form, Zod, TanStack Query, SheetJS Community Edition, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece autenticação, estabelecimento e RLS; MOD-001 fornece categorias e produtos; MOD-002 fornece saldos e movimentações; MOD-003 fornece vendas, itens, cancelamentos e transações de venda.
- O módulo atual é MOD-004; dependências obrigatórias MOD-000 a MOD-003.
- Requisitos: RF-043 a RF-053 e RF-056 a RF-060. Casos: UC-013, UC-014 e parte de UC-015. Funcionalidades: F-004-01 a F-004-16. Diagramas: Parte I, Seções 3.1 a 3.4. Decisões gerais: DP-001 a DP-012.
- Somente `.xlsx`, com três modelos oficiais versionados: catálogo (abas `INSTRUCOES`, `CATEGORIAS`, `PRODUTOS`), vendas históricas (uma linha por item de venda) e posição atual de estoque.
- Produtos são identificados por código de referência único no estabelecimento. Categorias equivalentes são reutilizadas por nome normalizado.
- Vendas históricas usam código externo de venda repetido entre itens da mesma transação e código externo único por item dentro da venda. Mesma chave e mesmo conteúdo é duplicidade idêntica; mesma chave e conteúdo diferente é conflito.
- Vendas históricas preservam situação, data/hora, origem `IMPORT`, preço e desconto; vendas canceladas exigem data e motivo. Importação histórica não altera estoque.
- Posição atual de estoque é importada somente como abertura para produtos sem histórico de movimentação. Saldo positivo gera `OPENING`; saldo zero não gera movimento de valor zero. Para produtos com histórico, saldo idêntico é no-op; saldo diferente é bloqueado e exige ajuste pelo MOD-002.
- A importação tem prévia, confirmação/cancelamento e revalidação confiável. Lote confirmado e registros novos são gravados atomicamente; erro impeditivo bloqueia o lote inteiro.
- Lotes confirmados usam `LOTE_IMPORTACAO` e registram versão, tipo, contagens, período coberto e declaração de completude para vendas históricas.
- Exportações estruturadas devem seguir os modelos e preservar identificadores estáveis. Para registros manuais sem código externo, os arquivos podem usar os UUIDs internos estáveis como códigos externos de exportação, reconhecidos pelo importador no mesmo estabelecimento.
- Não alterar módulos anteriores sem apresentar a incompatibilidade e obter aprovação. Atualizar o README somente com o comportamento realmente implementado.

---

# 14. MOD-005 — Dashboard geral

## 14.1. Objetivo e escopo

Implementar a tela principal de análise rápida do estabelecimento. O dashboard deverá consolidar os indicadores comerciais definidos na Parte I, apresentar gráficos de evolução das vendas, rankings de produtos e alertas da situação atual do estoque. Sua função é permitir que o comerciante compreenda rapidamente como está o negócio e identifique informações que merecem investigação.

O dashboard é o núcleo visual da proposta, mas não deverá concentrar ferramentas estatísticas avançadas. A exploração detalhada das distribuições, medidas descritivas e padrões temporais pertence ao MOD-006.

**Incluído no escopo:**

- Apresentar os oito KPIs comerciais definidos na Parte I, conforme disponibilidade dos dados.
- Oferecer filtros temporais para os indicadores de vendas.
- Apresentar evolução do faturamento e das vendas.
- Apresentar ranking de produtos e desempenho por categoria quando comparáveis.
- Apresentar alertas de estoque baixo e zerado.
- Apresentar valor estimado do estoque e informar ausência de custos cadastrados.
- Exibir explicações breves dos KPIs e permitir acesso às áreas de detalhamento existentes.
- Apresentar estados de carregamento, ausência de dados, cobertura insuficiente e falha de consulta.

**Fora do escopo deste módulo:**

- Cadastro ou edição de produtos, vendas e movimentações de estoque.
- Histogramas, box plots, medidas de dispersão, correlação, testes estatísticos ou análises de sazonalidade avançada (MOD-006).
- Relatórios detalhados e exportação de relatórios consolidados (MOD-007).
- Previsões de vendas, recomendações automáticas ou explicações geradas por IA.
- Modificação de registros comerciais a partir dos cards ou gráficos.

## 14.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-005-01 | Apresentar o faturamento válido no período selecionado. | RF-021, RF-022 |
| F-005-02 | Apresentar a quantidade de vendas válidas no período. | RF-021, RF-022 |
| F-005-03 | Apresentar quantidades comercializadas segmentadas por unidade de medida. | RF-022, RF-023 |
| F-005-04 | Calcular e apresentar o ticket médio do período. | RF-022 |
| F-005-05 | Apresentar ranking de produtos mais vendidos, respeitando unidades comparáveis. | RF-023 |
| F-005-06 | Apresentar desempenho por categoria quando houver dados e comparação válida. | RF-023 |
| F-005-07 | Apresentar gráfico de evolução de faturamento e vendas ao longo do período. | RF-024 |
| F-005-08 | Apresentar quantidade de produtos com estoque baixo e sem estoque. | RF-025 |
| F-005-09 | Apresentar lista resumida de produtos em situação de estoque baixo ou zerado. | RF-025 |
| F-005-10 | Apresentar valor estimado do estoque e informar produtos sem custo conhecido. | KPI-008, RF-021 |
| F-005-11 | Filtrar os indicadores de vendas por intervalo predefinido ou personalizado. | RF-026 |
| F-005-12 | Manter indicadores de estoque atual independentes do filtro temporal das vendas. | RF-027 |
| F-005-13 | Apresentar explicações breves e acessíveis para os KPIs e suas fórmulas. | RF-039 |
| F-005-14 | Atualizar dados exibidos após mudança de filtro ou alteração relevante nos registros, sem duplicar regras de cálculo. | RF-021 a RF-027 |

## 14.3. Regras de negócio

1. O dashboard deverá consumir dados dos módulos Produtos, Estoque e Vendas. Não deverá criar uma fonte paralela de dados comerciais nem duplicar regras de cálculo definidas na Parte I.
2. As fórmulas normativas dos KPIs são as da Parte I, Seção 1.3.9. A implementação deverá centralizar os cálculos em serviços ou consultas agregadas reutilizáveis e testáveis.
3. Vendas canceladas serão excluídas do faturamento, quantidade de vendas, ticket médio e ranking de vendas válidas. Vendas históricas importadas concluídas serão incluídas normalmente, respeitando a data original; vendas históricas importadas canceladas serão excluídas.
4. O filtro temporal deverá afetar os indicadores derivados de vendas. O período padrão será os últimos 30 dias corridos, incluindo a data atual no fuso `America/Fortaleza`. O comerciante poderá escolher períodos predefinidos ou intervalo personalizado.
5. A data inicial não poderá ser posterior à data final. Os limites de data deverão ser interpretados no fuso local do estabelecimento e convertidos corretamente para consultas sobre timestamps.
6. O KPI-001 (faturamento) deverá utilizar o valor líquido das vendas válidas após os descontos registrados, conforme a fórmula da Parte I. Não incluir impostos, taxas de pagamento, despesas ou lucro, que estão fora do MVP.
7. O KPI-002 contará transações válidas, não itens vendidos. Uma venda com vários itens contará como uma transação.
8. O KPI-003 deverá apresentar quantidades por produto e unidade de medida. Não somar `un`, `kg`, `g`, `L`, `mL` e `m` como se fossem uma única unidade. Quando apresentar agrupamento, fazê-lo dentro de unidades compatíveis e identificá-las visualmente.
9. O KPI-004 será faturamento dividido pela quantidade de vendas válidas. Se não houver vendas válidas, apresentar `—` ou estado equivalente de indisponibilidade; não dividir por zero nem exibir ticket médio igual a zero.
10. O KPI-005 deverá apresentar produtos mais vendidos por quantidade dentro de unidades comparáveis. Se o comerciante visualizar produtos com unidades diferentes, oferecer comparação por faturamento ou frequência de transações que contêm o produto, sem comparar quantidades incompatíveis.
11. O KPI-006 considera produtos ativos com `0 < estoque_atual <= estoque_minimo`. O KPI-007 considera produtos ativos com estoque igual a zero. Produtos inativos permanecem no histórico, mas não compõem esses alertas.
12. O KPI-008 considera quantidade atual multiplicada pelo custo unitário atual conhecido. A interface deverá informar quantos produtos não possuem custo cadastrado e não sugerir que o valor calculado cobre todo o estoque quando houver custos ausentes.
13. Os indicadores de estoque representam a situação atual. Não serão alterados pelo período selecionado para as vendas. O gráfico/histórico de movimentações não faz parte do dashboard geral; pertence aos módulos Estoque e Relatórios.
14. A evolução temporal deverá usar a cobertura de dados disponível. Dias sem vendas só poderão ser apresentados como zero quando forem dias de funcionamento cobertos por declaração de completude, conforme as regras da Parte I. Ausência de registro sem cobertura não poderá ser interpretada como zero.
15. O gráfico temporal poderá agrupar por dia, semana ou mês conforme opção do comerciante. Sem seleção explícita, a granularidade deverá preservar legibilidade e informar qual agrupamento está sendo usado.
16. Gráficos e rankings deverão apresentar estado sem dados quando não houver observações suficientes. Não fabricar pontos, percentuais ou tendências.
17. O dashboard poderá exibir explicações resumidas dos KPIs, com link ou acesso à explicação correspondente. A descrição detalhada das medidas estatísticas pertence ao MOD-006.
18. Cards e gráficos serão somente de consulta. Ações de cadastro, edição, venda ou ajuste deverão direcionar aos módulos responsáveis, sem executar mutações diretamente no dashboard.
19. O carregamento de um KPI poderá falhar independentemente de outros. A interface deverá distinguir erro de carregamento, ausência real de dados e valor igual a zero.
20. As consultas deverão respeitar RLS e o estabelecimento autenticado. Nenhum agregado poderá incluir dados de outro estabelecimento.
21. Dados agregados deverão ser obtidos por consultas eficientes, views ou funções no banco quando apropriado. Evitar carregar todas as linhas de vendas para o navegador apenas para calcular cards do dashboard.
22. Os resultados exibidos deverão ser atualizáveis após operações realizadas nos módulos anteriores, usando invalidação de cache ou estratégia equivalente do TanStack Query.

## 14.4. Dependências e integrações

**Dependências obrigatórias:**

- MOD-000: autenticação, estabelecimento, preferências regionais e RLS.
- MOD-001: produtos, categorias, unidades, custos e estado ativo/inativo.
- MOD-002: saldos atuais e estoque mínimo.
- MOD-003: vendas, itens, cancelamentos, data/hora, preço, descontos e custo no momento.
- MOD-004: vendas históricas importadas e lotes com informação de cobertura, quando esse módulo já estiver implementado. O dashboard deverá funcionar mesmo antes de existir lote histórico, usando apenas a cobertura manual disponível e sinalizando limitações.

**Dados consumidos:**

- `Produto`, `Categoria` e saldos atuais.
- `Venda` concluída e não cancelada, manual ou importada.
- `ItemVenda` para quantidades, subtotais, produto e unidade.
- Dados de estoque e custo atual para KPIs de inventário.
- `LoteImportacao` e configurações de funcionamento para avaliar cobertura temporal.

**Integração posterior:** o MOD-006 oferece análise estatística detalhada; o MOD-007 oferece relatórios consultáveis e exportáveis. O MOD-005 poderá encaminhar o comerciante para essas áreas, mas não deverá antecipar suas implementações.

## 14.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-008 | Visualizar dashboard geral | Implementação da visão consolidada, KPIs, gráficos e alertas. |
| UC-009 | Filtrar indicadores do dashboard | Implementação de filtros temporais e atualização dos indicadores de vendas, mantendo estoque atual independente. |
| UC-011 | Consultar explicação de indicador ou medida | Implementação das explicações breves dos KPIs comerciais; explicações estatísticas avançadas serão complementadas pelo MOD-006. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar UC-008, UC-009 e UC-011.

## 14.6. Diagramas

Referências aos diagramas gerais da Parte I:

- **Diagrama de casos de uso:** Seção 3.1 — UC-008, UC-009 e UC-011.
- **Diagrama de classes:** Seção 3.2 — `Estabelecimento`, `Produto`, `Categoria`, `Venda`, `ItemVenda` e `MovimentacaoEstoque`. KPI e dados agregados são derivados, não entidades comerciais persistentes.
- **DER:** Seção 3.3 — tabelas `ESTABELECIMENTO`, `PRODUTO`, `CATEGORIA`, `VENDA` e `ITEM_VENDA`; dados de estoque para a situação atual.
- **Regras de integridade:** Seção 3.4 — cancelamentos, isolamento por estabelecimento, unidades, saldo e preservação histórica.

O dashboard não deverá criar tabelas para armazenar manualmente valores de KPIs que possam ser derivados dos registros transacionais, salvo decisão futura fundamentada por desempenho e com estratégia de atualização consistente.

## 14.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante autenticado consegue acessar a visão geral do próprio estabelecimento.
- [x] O dashboard apresenta os KPIs-001 a KPI-008 conforme aplicabilidade e cobertura dos dados.
- [x] Faturamento, quantidade de vendas e ticket médio excluem vendas canceladas.
- [x] Vendas históricas importadas concluídas são incluídas quando pertencem ao período; importadas canceladas são excluídas.
- [x] Quantidades comercializadas e ranking não misturam unidades incompatíveis.
- [x] O gráfico apresenta evolução de vendas/faturamento por dia, semana ou mês e identifica a granularidade utilizada.
- [x] Os filtros aceitam intervalos válidos e atualizam os indicadores de vendas.
- [x] Os indicadores atuais de estoque não mudam quando o período de vendas é alterado.
- [x] Produtos com estoque baixo, zerado e sem custo conhecido são identificados conforme as regras da Parte I.
- [x] Ticket médio é indisponível quando não há vendas válidas, evitando divisão por zero.
- [x] Dias sem registro não são convertidos em zero sem cobertura confirmada.
- [x] A interface diferencia carregamento, erro, ausência de dados e valor igual a zero.
- [x] Explicações dos KPIs apresentam significado e fórmula de maneira acessível.
- [x] Cards e gráficos não permitem alterações diretas de produtos, vendas ou estoque.
- [x] Após registro/cancelamento de venda ou movimentação de estoque, os dados pertinentes podem ser atualizados sem recarregar toda a aplicação.
- [x] Os dados consultados respeitam RLS e não contêm informações de outro estabelecimento.
- [x] Testes validam fórmulas, filtros, exclusão de cancelamentos, unidades incompatíveis, cobertura de dados e independência dos indicadores de estoque.

### Estado real da implementação — MOD-005

- **Migration versionada:** `supabase/migrations/202612100006_mod005_dashboard.sql` (RPCs `SECURITY INVOKER` somente leitura `obter_dashboard_vendas_resumo(DATE, DATE, TEXT)` e `obter_dashboard_estoque_atual()`, sem criação de tabelas persistidas de KPIs, com isolamento por `meu_estabelecimento_id()` e RLS, filtro de intervalo no fuso `America/Fortaleza`, avaliação diária de cobertura combinando `dia_funcionamento`, `cobertura_vendas_manuais_desde` e `lote_importacao` com `historico_completo = true`, e reuso da função `fn_classificar_situacao_estoque`).
- **Camadas do módulo (`src/modules/dashboard/`):** `model/dashboard.types.ts` (presets de período, padrão últimos 30 dias em `America/Fortaleza`, validação Zod de intervalo, resolução de granularidade `DAY`/`WEEK`/`MONTH`, ordenação de ranking respeitando unidades e definições `KPI_DEFINICOES` para UC-011), `service/dashboard.repository.ts`, `service/dashboard.service.ts`, `controller/useDashboardController.ts` (consultas TanStack Query independentes para vendas e estoque atual + invalidação cruzada nos controllers de MOD-000 a MOD-004), `view/DashboardCharts.tsx` (Apache ECharts via `echarts-for-react` em SVG), `view/KpiExplanationDialog.tsx`, `view/DashboardPage.tsx` (rota `/dashboard` protegida por `EstablishmentReadyRoute`) e `src/infrastructure/repositories/supabase-dashboard.repository.ts`.
- **Integração na plataforma:** rota `/dashboard` adicionada em `AppRouter.tsx`, item `Dashboard` na barra lateral de `AppShellLayout.tsx` e destaque de disponibilidade do `MOD-005 · Dashboard geral` em `EstablishmentOverviewPage.tsx`.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod005.test.ts`), testes unitários de domínio e serviço (`src/modules/dashboard/model/dashboard.types.test.ts`, `src/modules/dashboard/service/dashboard.service.test.ts`) e testes integrados de UI/rotas (`src/app/routes/dashboard-flow.test.tsx`).

### Prompt de implementação — MOD-005

**1. Objetivo**

Implemente exclusivamente o MOD-005 — Dashboard geral, após verificar que MOD-000, MOD-001, MOD-002 e MOD-003 estão concluídos e aprovados. Integre MOD-004 quando disponível, sem exigir sua implementação antecipada. Implemente F-005-01 a F-005-14, UC-008, UC-009 e a parte de KPIs comerciais de UC-011, respeitando RF-021 a RF-027 e RF-039. O dashboard deverá apresentar os indicadores comerciais e a situação atual do estoque sem duplicar cálculos ou regras de domínio.

**2. Formato de retorno**

- Inspecione as telas, rotas, serviços, repositórios, tipos e testes já existentes antes de alterar arquivos.
- Implemente a View do dashboard, os Controllers/Services necessários, consultas agregadas, gráficos ECharts e filtros.
- Apresente a origem de cada KPI, a fórmula efetivamente utilizada e os critérios de cobertura temporal.
- Apresente arquivos criados/alterados, consultas ou RPCs introduzidos, testes executados e resultados.
- Demonstre filtros de período, estado sem dados, dados incompletos, vendas canceladas, produtos com unidades diferentes, alertas de estoque e ausência de custos.
- Informe qualquer requisito que não pôde ser atendido sem alterar contratos anteriores.

**3. Restrições**

- Não alterar arquitetura, stack, requisitos, fórmulas de KPI ou regras dos módulos anteriores sem aprovação explícita.
- Não implementar cadastro, edição ou exclusão de produtos, vendas ou estoque.
- Não implementar análise estatística detalhada, histogramas, box plots, correlação, testes de hipótese ou relatórios exportáveis.
- Não somar quantidades de unidades incompatíveis.
- Não aplicar filtro temporal aos indicadores de estoque atual.
- Não incluir vendas canceladas nos KPIs de vendas válidas.
- Não inferir zero para dias sem registro quando não houver cobertura confirmada.
- Não calcular KPIs carregando indiscriminadamente todo o histórico de vendas no navegador.
- Não criar tabelas de KPIs persistidos sem justificativa e aprovação.
- Não acessar Supabase diretamente pela View.
- Não usar dados fictícios ou valores hardcoded como se fossem dados reais. Dados de demonstração, se necessários para testes, devem ser claramente isolados.
- Não implementar funcionalidades dos módulos 6 ou 7.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais para pequenos comerciantes. O dashboard é o núcleo da proposta e apresenta uma visão simples do desempenho comercial.
- Arquitetura: MVC modular com Services e Repositories; View não acessa Supabase diretamente.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts + echarts-for-react, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000: usuário, estabelecimento, configuração regional e dias de funcionamento. MOD-001: produtos, categorias, unidade, preço, custo e estado. MOD-002: saldos e movimentações. MOD-003: vendas, itens, snapshots comerciais, cancelamentos. MOD-004: lotes e dados históricos importados, quando disponível.
- O módulo atual é MOD-005; dependências obrigatórias MOD-000 a MOD-003; MOD-004 fornece cobertura e dados históricos adicionais quando disponível.
- Requisitos: RF-021 a RF-027 e RF-039. KPIs: KPI-001 a KPI-008. Casos: UC-008, UC-009 e UC-011. Funcionalidades: F-005-01 a F-005-14. Diagramas: Parte I, Seções 3.1 a 3.4. Fórmulas normativas: Parte I, Seção 1.3.9. Decisões: DP-001 a DP-012.
- Período padrão do dashboard: últimos 30 dias corridos, incluindo a data atual no fuso `America/Fortaleza`; permitir período predefinido ou personalizado.
- Faturamento considera vendas concluídas e não canceladas, incluindo vendas históricas importadas. Ticket médio é indisponível sem vendas válidas. Quantidades são segmentadas por unidade. Estoque baixo e zerado consideram produtos ativos. Valor estimado do estoque usa custo atual conhecido e sinaliza custos ausentes.
- Indicadores de estoque são atuais e não recebem o filtro temporal de vendas. Dias sem vendas só recebem zero quando a cobertura estiver confirmada.
- Não alterar módulos anteriores. Implementar apenas dashboard e integrações de leitura, com testes e atualização documental do estado real.

---

# 15. MOD-006 — Análise estatística e temporal

## 15.1. Objetivo e escopo

Implementar o ambiente de exploração estatística dos dados comerciais. O comerciante deverá selecionar um produto, vários produtos ou todos os produtos, definir categoria, período, variável e agrupamento temporal, e então consultar medidas descritivas e visualizações que ajudem a compreender o comportamento das vendas.

Este módulo é a principal diferenciação analítica da plataforma. Seu objetivo não é transformar todo conteúdo de uma disciplina de Estatística em funcionalidades, mas utilizar técnicas adequadas para responder perguntas comerciais com dados disponíveis e limitações explícitas.

**Incluído no escopo do MVP:**

- Filtros por um, vários ou todos os produtos, categoria e período.
- Seleção das variáveis quantidade vendida, faturamento e preço efetivo praticado, conforme compatibilidade.
- Agrupamento temporal diário, semanal ou mensal.
- Medidas descritivas: média, mediana, moda, mínimo, máximo, amplitude, variância populacional, desvio padrão populacional, coeficiente de variação e quartis R-7.
- Histogramas e box plots quando houver observações adequadas.
- Comparação das séries de produtos sem misturar unidades incompatíveis.
- Análise exploratória por dia da semana e por mês.
- Explicações acessíveis sobre medidas, fórmulas, quantidade de observações e limitações.
- Avaliação e sinalização da cobertura dos dados antes de tratar dias sem vendas como zero.

**Fora do escopo do MVP:**

- Assimetria e curtose, classificadas como evolução.
- Correlações de Pearson e Spearman e testes qui-quadrado, classificados como evolução.
- Distribuições probabilísticas binomial, Poisson, hipergeométrica, normal, exponencial e Weibull.
- Teorema de Bayes, amostragem probabilística, estimação e intervalos de confiança.
- Previsão automática de demanda, recomendação de compras ou modelos de aprendizado de máquina.
- Afirmações de causalidade ou garantia de sazonalidade com base em poucos ciclos.

## 15.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-006-01 | Permitir selecionar um, vários ou todos os produtos para análise. | RF-028 |
| F-006-02 | Permitir filtrar a seleção por categoria e intervalo de datas. | RF-029 |
| F-006-03 | Permitir selecionar quantidade vendida, faturamento ou preço efetivo praticado, respeitando compatibilidade. | RF-030 |
| F-006-04 | Permitir agrupar observações temporais por dia, semana ou mês. | RF-031 |
| F-006-05 | Calcular média, mediana, moda, mínimo, máximo e amplitude. | RF-032 |
| F-006-06 | Calcular variância populacional e desvio padrão populacional. | RF-032 |
| F-006-07 | Calcular coeficiente de variação e quartis pelo método R-7. | RF-032 |
| F-006-08 | Apresentar histogramas e box plots quando houver dados adequados. | RF-033 |
| F-006-09 | Comparar séries temporais de produtos selecionados sem agregar unidades incompatíveis. | RF-028 a RF-031, RF-035 |
| F-006-10 | Apresentar padrões observados por dia da semana e por mês, com indicação da quantidade de ciclos/observações disponíveis. | RF-035 |
| F-006-11 | Verificar cobertura temporal e distinguir dias zero, dias sem funcionamento e dados ausentes. | RF-029, RF-031, RF-035 |
| F-006-12 | Apresentar o número de observações (`n`) utilizado em cada resultado e sinalizar limitações. | RF-032, RF-033, RF-039 |
| F-006-13 | Exibir explicações de medidas, fórmulas e limites de interpretação. | RF-039 |
| F-006-14 | Atualizar as análises quando filtros ou seleções forem modificados, sem alterar os dados originais. | RF-028 a RF-039 |

## 15.3. Regras de negócio

1. O módulo deverá consumir vendas e itens persistidos pelos módulos anteriores. Não deverá criar ou editar vendas, produtos ou estoque.
2. Somente vendas concluídas e não canceladas participarão das análises de vendas válidas. Vendas históricas importadas concluídas serão consideradas de acordo com a data original; vendas canceladas serão excluídas dos cálculos de demanda e faturamento.
3. O comerciante poderá selecionar um produto, vários produtos ou todos os produtos. Produtos inativos que possuam histórico de vendas deverão permanecer disponíveis para análises históricas, identificados como inativos.
4. Filtros de categoria e intervalo de datas deverão ser aplicados antes do cálculo. As datas serão interpretadas no fuso `America/Fortaleza` e os limites da consulta deverão incluir corretamente o intervalo selecionado.
5. As variáveis suportadas no MVP são: (a) quantidade vendida; (b) faturamento líquido dos itens; (c) preço efetivo praticado por unidade de medida. Uma técnica só será disponibilizada se a variável selecionada for compatível com seu significado.
6. Para quantidade vendida, a observação temporal será a soma da quantidade comercializada pelo produto no período de agrupamento. Produtos com unidades incompatíveis deverão aparecer em séries separadas. Não somar unidades diferentes.
7. Para faturamento, a observação temporal será a soma dos subtotais dos itens de vendas válidas no período de agrupamento. Essa variável é comparável monetariamente entre produtos e categorias, mas não representa lucro.
8. Para preço efetivo praticado, calcular por item `((quantidade × preço_unitário_praticado) − desconto_total) ÷ quantidade`. Quando houver agrupamento temporal, calcular a média ponderada pela quantidade dos itens daquele produto no período (`soma dos subtotais ÷ soma das quantidades`). Não misturar produtos com unidades diferentes em uma única série de preço. Períodos sem venda não terão preço igual a zero; não haverá observação de preço nesses períodos.
9. Para múltiplos produtos, apresentar resultados por produto ou por grupos explicitamente comparáveis. Uma seleção de todos os produtos não autoriza a soma de quantidades de unidades incompatíveis. Faturamento total poderá ser agregado por ser uma medida monetária, desde que a composição esteja identificada.
10. Os agrupamentos deverão seguir o calendário local: dia civil; semana de segunda-feira a domingo; mês-calendário. A interface deverá informar o agrupamento utilizado.
11. Para quantidade e faturamento, um período sem venda só poderá ser preenchido com zero quando todas as datas de funcionamento consideradas nesse período estiverem dentro de um intervalo de cobertura confirmada. Dias em que o estabelecimento não funciona não são observações iguais a zero de venda; são dias não operacionais. Datas sem informação e sem cobertura confirmada são dados ausentes, não zero.
12. Para vendas importadas, a cobertura depende do período e da declaração de completude registrados no lote. Para registros manuais, depende da data inicial de cobertura declarada pelo comerciante e dos dias de funcionamento com vigência correspondente. Se a cobertura não estiver confirmada, a tela deverá sinalizar a limitação e não inferir dias sem venda.
13. Em agrupamentos semanais ou mensais, o sistema deverá evitar preencher parcialmente um intervalo com zero quando parte das datas operacionais não possuir cobertura. Deverá marcar o período como incompleto ou excluí-lo das medidas que exigem série completa, explicando o motivo.
14. Variância e desvio padrão utilizarão a fórmula populacional para o conjunto de observações selecionado: `variância = soma((x - média)^2) / n`; `desvio padrão = raiz quadrada da variância`. Não alternar silenciosamente entre fórmulas populacionais e amostrais.
15. Quartis utilizarão interpolação linear pelo método R-7. A interface ou explicação deverá identificar esse método quando o comerciante consultar a fórmula ou a metodologia.
16. Coeficiente de variação será apresentado como `desvio padrão / média × 100`. Se a média for zero, ou se a razão não tiver interpretação válida, apresentar resultado indisponível com explicação, sem divisão por zero.
17. Moda poderá ser inexistente ou múltipla. O serviço deverá preservar essa informação, não selecionar arbitrariamente um único valor quando houver mais de uma moda.
18. Toda tabela de medidas deverá apresentar `n`, a unidade/variável, o intervalo e os filtros utilizados. Quantidades e preços deverão manter sua unidade; não apresentar resultado numérico sem contexto.
19. Histogramas e box plots serão apresentados somente quando o conjunto de observações e a variável forem adequados. O sistema deverá aplicar critérios específicos documentados e testados; não há um mínimo universal de observações para todas as técnicas.
20. Histogramas deverão apresentar intervalos (bins) e frequências. A escolha do número/largura dos intervalos deverá ser consistente e explicável, sem distorcer a leitura. Box plots deverão representar mediana, quartis e extremos conforme a convenção adotada; valores atípicos não devem ser automaticamente removidos.
21. Análises por dia da semana deverão comparar observações de dias operacionais equivalentes, informando a cobertura e o número de ocorrências. Análises por mês deverão mostrar os meses do calendário no intervalo selecionado, sem afirmar sazonalidade anual apenas porque um mês teve valor elevado.
22. A identificação de indício de sazonalidade anual exige pelo menos dois ciclos anuais completos e comparáveis; três ou mais são preferíveis. Como RF-036 está classificado como evolução, o MVP poderá mostrar padrões descritivos por mês, mas não deverá exibir uma conclusão automática de sazonalidade anual.
23. Assimetria e curtose (RF-034), correlações (RF-037) e qui-quadrado (RF-038) não deverão ser implementados no MVP. Não criar botões inativos que sugiram que essas funções já existem; podem aparecer em documentação de evolução, claramente identificadas como indisponíveis.
24. Não implementar as distribuições probabilísticas e métodos inferenciais fora do MVP listados na Parte I. Não selecionar uma distribuição sem avaliar se ela representa o mecanismo gerador dos dados.
25. Nenhum resultado de correlação futuro poderá ser interpretado como causalidade. Nenhuma análise descritiva deverá ser apresentada como previsão.
26. A biblioteca `simple-statistics` deverá ser utilizada por meio de Services próprios. As convenções, o pré-processamento, o tratamento de observações ausentes e a validação de resultados pertencem à aplicação, não à biblioteca.
27. Cálculos não deverão ser realizados em componentes de View. Controllers coordenam filtros e requisições; Services preparam séries e calculam medidas; Repositories consultam os dados.
28. O cálculo deverá respeitar estabelecimento, produto, categoria e RLS. Nenhuma série poderá conter dados de outro estabelecimento.
29. Alterar filtros deverá recalcular/consultar a análise sem modificar registros comerciais. A interface deverá distinguir ausência de dados, cobertura incompleta, variável incompatível, quantidade insuficiente e erro de consulta.

## 15.4. Dependências e integrações

**Dependências obrigatórias:**

- MOD-000: estabelecimento, fuso horário, dias de funcionamento, início da cobertura manual e RLS.
- MOD-001: produtos, categorias, unidades de medida e estado ativo/inativo.
- MOD-002: histórico de movimentações quando uma análise futura utilizar dados de estoque; o MVP de análise de vendas não deverá exigir movimentações para calcular vendas históricas importadas.
- MOD-003: vendas, itens, situação, origem, datas, quantidades, preços, descontos e custos conhecidos.
- MOD-004: lotes de vendas históricas com período coberto e declaração de completude, quando houver importação.

**Entidades e tabelas utilizadas:**

- `Produto`, `Categoria`, `Venda` e `ItemVenda`.
- `Estabelecimento` e `DiaFuncionamento` para avaliar cobertura e calendário operacional.
- `LoteImportacao` para cobertura de vendas históricas importadas.

**Serviços a disponibilizar:**

- Serviço de preparação das séries temporais com os filtros e a cobertura aplicáveis.
- Serviço de cálculo de estatística descritiva, encapsulando `simple-statistics`.
- Serviço de explicação/metadados das medidas, incluindo fórmula, unidade, `n` e limites.

O MOD-007 poderá reutilizar os serviços ou resultados autorizados de análise para construir relatórios, sem duplicar fórmulas.

## 15.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-010 | Analisar dados comerciais | Implementação de filtros, séries, medidas descritivas, histogramas, box plots e análise temporal exploratória. |
| UC-011 | Consultar explicação de indicador ou medida | Implementação das explicações estatísticas, fórmulas, unidades, `n` e limitações de interpretação. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar os identificadores UC-010 e UC-011. As explicações de KPIs comerciais exibidos no dashboard também são acessíveis pelo UC-011, conforme MOD-005.

## 15.6. Diagramas

Referências aos diagramas gerais da Parte I:

- **Diagrama de casos de uso:** Seção 3.1 — UC-010 e UC-011.
- **Diagrama de classes:** Seção 3.2 — `Estabelecimento`, `DiaFuncionamento`, `Produto`, `Categoria`, `Venda`, `ItemVenda` e `LoteImportacao`. Medidas e séries calculadas são objetos/resultados de serviço, não entidades comerciais persistentes.
- **DER:** Seção 3.3 — `ESTABELECIMENTO`, `DIA_FUNCIONAMENTO`, `PRODUTO`, `CATEGORIA`, `VENDA`, `ITEM_VENDA` e `LOTE_IMPORTACAO`.
- **Regras de integridade:** Seção 3.4 e Parte I, Seção 1.3.6 — cobertura temporal, dias sem venda, unidades, cancelamentos e origem das vendas.

Não criar tabelas persistentes para médias, histogramas ou resultados derivados no MVP. Resultados deverão ser calculados a partir dos dados comerciais, a menos que uma futura decisão de desempenho justifique cache materializado com política de invalidação documentada.

## 15.7. Especificação de implementação

### Critérios de aceitação

- [x] O comerciante consegue selecionar um, vários ou todos os produtos e filtrar por categoria e datas.
- [x] O comerciante consegue escolher quantidade vendida, faturamento ou preço efetivo praticado, conforme compatibilidade da técnica.
- [x] O agrupamento diário, semanal e mensal respeita o calendário e o fuso `America/Fortaleza`.
- [x] As medidas média, mediana, moda, mínimo, máximo e amplitude são calculadas corretamente e testadas com conjuntos conhecidos.
- [x] Variância e desvio padrão usam fórmula populacional e são testados.
- [x] Quartis seguem o método R-7 e são testados com conjuntos de referência.
- [x] Coeficiente de variação não é calculado quando a média é zero ou a razão não faz sentido.
- [x] Modas múltiplas e ausência de moda única são tratadas corretamente.
- [x] Histogramas e box plots aparecem apenas quando aplicáveis e apresentam unidades e escalas compreensíveis.
- [x] Quantidades de produtos com unidades diferentes nunca são somadas como uma única quantidade.
- [x] Faturamento pode ser agregado monetariamente, enquanto preço efetivo permanece segmentado por produto/unidade compatível.
- [x] Preço efetivo considera descontos e usa a fórmula definida para observações por período.
- [x] Períodos sem venda só recebem zero quando a cobertura estiver confirmada; dias não operacionais e dados ausentes são tratados separadamente.
- [x] Resultados apresentam `n`, período, variável, unidade, agrupamento e filtros utilizados.
- [x] Padrões por dia da semana/mês são apresentados descritivamente, sem alegar sazonalidade anual comprovada.
- [x] Pearson, Spearman, qui-quadrado, assimetria, curtose e modelos probabilísticos não são oferecidos como funcionalidades implementadas no MVP.
- [x] A interface explica limitações de dados e resultados sem sugerir causalidade ou previsão.
- [x] Cálculos ficam em Services testáveis; a View não acessa banco nem executa fórmulas de domínio.
- [x] RLS impede misturar dados de estabelecimentos diferentes.
- [x] Testes cobrem filtros, unidades, cancelamentos, cobertura incompleta, dias zero, agregação diária/semanal/mensal, medidas, quartis, variância, moda e casos de dados insuficientes.

### Estado real da implementação — MOD-006

- **Migration versionada:** `supabase/migrations/202612100007_mod006_analise_estatistica.sql` (RPCs `SECURITY INVOKER` somente leitura `obter_opcoes_filtro_analise()` e `obter_base_analise_estatistica(DATE, DATE, UUID, BOOLEAN, UUID[])`, sem tabelas persistidas de resultados derivados, com isolamento via `meu_estabelecimento_id()` + RLS, filtro temporal no fuso `America/Fortaleza`, apuração exclusiva de vendas `COMPLETED` com contagem explícita de canceladas excluídas, inclusão de produtos inativos com histórico e avaliação diária de cobertura combinando `dia_funcionamento`, `cobertura_vendas_manuais_desde` e `lote_importacao` confirmado).
- **Camadas do módulo (`src/modules/analytics/`):** `model/analytics.types.ts` (filtros Zod, presets de período em `America/Fortaleza`, explicações normativas `EXPLICACOES_ESTATISTICAS` para UC-011 e formatadores), `service/analytics.repository.ts`, `service/analytics-statistics.service.ts` (`simple-statistics` com variância/desvio padrão populacionais, quartis R-7, CV `(σ / μ) × 100` protegido para `n < 2` ou `μ ≤ 0`, moda exata única/múltipla/inexistente, histograma Sturges e box plot com extremos reais sem remoção automática de atípicos), `service/analytics-series.service.ts` (agrupamento `DAY`/`WEEK`/`MONTH`, zeros apenas em dias operacionais cobertos, exclusão de buckets parciais em `WEEK`/`MONTH` quando há buckets completos, segmentação por unidade incompatível, preço efetivo ponderado por quantidade e padrões descritivos por dia da semana e mês com contagem de ciclos anuais completos), `service/analytics.service.ts`, `controller/useAnalyticsController.ts` (TanStack Query + invalidação cruzada nos controllers de MOD-000 a MOD-004), `view/AnalyticsCharts.tsx` (Apache ECharts SVG), `view/StatExplanationDialog.tsx` e `view/AnalyticsPage.tsx` (rota `/analise-estatistica`), além de `src/infrastructure/repositories/supabase-analytics.repository.ts`.
- **Integração na plataforma:** rota `/analise-estatistica` adicionada em `AppRouter.tsx`, item `Análise estatística` na barra lateral de `AppShellLayout.tsx` e atualização de disponibilidade do `MOD-006 · Análise estatística e temporal` em `EstablishmentOverviewPage.tsx`.
- **Testes automatizados:** testes reais PostgreSQL/PGlite (`supabase/tests/rls_mod006.test.ts`), testes unitários de fórmulas estatísticas e preparação de séries (`src/modules/analytics/service/analytics-statistics.service.test.ts`, `src/modules/analytics/service/analytics-series.service.test.ts`) e testes integrados de UI/rotas (`src/app/routes/analytics-flow.test.tsx`).

### Prompt de implementação — MOD-006

**1. Objetivo**

Implemente exclusivamente o MOD-006 — Análise estatística e temporal, após verificar que MOD-000 a MOD-004 estão concluídos e aprovados. Implemente F-006-01 a F-006-14, UC-010 e UC-011 e os requisitos RF-028 a RF-033, RF-035 e RF-039. O ambiente deverá permitir explorar vendas por produto, categoria, variável e período, apresentando estatística descritiva e visualizações adequadas. Não implemente as técnicas classificadas como evolução ou fora do MVP.

**2. Formato de retorno**

- Inspecione o modelo de dados, a origem das vendas, os serviços de cobertura, os contratos de produto/unidade e os testes existentes.
- Implemente filtros, preparação das séries, Controllers, Services estatísticos, Repositories/consultas, Views e visualizações ECharts.
- Documente as fórmulas e convenções efetivamente usadas, incluindo variância populacional, R-7, coeficiente de variação, preço efetivo e preenchimento de zeros.
- Apresente arquivos criados/alterados, cálculos implementados, testes e exemplos de validação com conjuntos conhecidos.
- Demonstre análises de um produto, vários produtos, todos os produtos, unidades incompatíveis, dados incompletos, períodos sem venda, dia não operacional e histórico importado.
- Informe qualquer limitação ou pressuposto que não possa ser verificado a partir dos dados.

**3. Restrições**

- Não alterar a arquitetura, a stack, as fórmulas aprovadas ou os módulos anteriores sem justificativa e aprovação explícita.
- Não implementar assimetria, curtose, Pearson, Spearman, qui-quadrado, distribuições probabilísticas, Bayes, amostragem, inferência, previsão ou recomendações no MVP.
- Não interpretar ausência de registro como venda zero sem cobertura confirmada.
- Não incluir vendas canceladas nas análises de demanda/faturamento válidos.
- Não misturar unidades incompatíveis nem combinar preços de unidades diferentes.
- Não afirmar sazonalidade anual com base em um pico ou em histórico insuficiente.
- Não afirmar causalidade a partir de relações descritivas.
- Não calcular estatística dentro da View nem duplicar fórmulas em componentes.
- Não persistir medidas derivadas como entidades comerciais nem criar tabelas de resultados calculados sem aprovação.
- Não usar dados simulados como resultados reais.
- Não implementar relatórios exportáveis; essa responsabilidade pertence ao MOD-007.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais. Este módulo é o ambiente de exploração estatística dos registros de vendas e produtos.
- Arquitetura: MVC modular com Services e Repositories. Cálculos e preparação de séries ficam nos Services; View apenas apresenta resultados.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts + echarts-for-react, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece estabelecimento, fuso, dias de funcionamento e data de cobertura manual. MOD-001 fornece produtos, categorias e unidades. MOD-002 fornece movimentações. MOD-003 fornece vendas e itens. MOD-004 fornece histórico importado e cobertura declarada.
- O módulo atual é MOD-006; dependências obrigatórias MOD-000 a MOD-004.
- Requisitos: RF-028 a RF-033, RF-035 e RF-039. Casos: UC-010 e UC-011. Funcionalidades: F-006-01 a F-006-14. Diagramas: Parte I, Seções 3.1 a 3.4. Convenções: Parte I, Seção 1.3.6 e DP-006/DP-008.
- Variáveis: quantidade vendida, faturamento líquido e preço efetivo praticado. Quantidade e faturamento são agregados por período; preço efetivo por item é `((quantidade × preço_unitário) − desconto_total) / quantidade` e, por período/produto, é ponderado pela quantidade (`soma dos subtotais / soma das quantidades`).
- Agrupamento: dia, semana de segunda a domingo e mês-calendário no fuso local. Produtos com unidades incompatíveis são séries separadas. Não somar unidades diferentes.
- Variância/desvio padrão populacionais; quartis R-7; coeficiente de variação `DP/média × 100` quando válido; moda pode ser múltipla ou inexistente; sempre informar `n`.
- Dias sem vendas só são zero se o dia for de funcionamento e estiver coberto por declaração válida. Dias não operacionais não são zeros; ausência sem cobertura é dado ausente. Lotes históricos fornecem período e declaração de completude.
- MVP inclui estatística descritiva, histogramas, box plots e padrões descritivos por dia da semana/mês. Assimetria, curtose, Pearson, Spearman, qui-quadrado, distribuições probabilísticas e inferência são evolução ou fora do escopo.
- Sazonalidade anual só poderá ser sinalizada como indício com pelo menos dois ciclos anuais completos e comparáveis; o MVP não deverá afirmar sazonalidade comprovada.
- Não alterar os módulos anteriores. Testar fórmulas com dados de referência, cobertura, filtros, unidades e cancelamentos. Atualizar o README com o estado real da implementação.

---

# 16. MOD-007 — Relatórios

## 16.1. Objetivo e escopo

Implementar a área de consulta e exportação de relatórios consolidados. Diferentemente do dashboard, que apresenta uma visão rápida, os relatórios deverão oferecer tabelas detalhadas e filtros para que o comerciante investigue vendas, desempenho de produtos/categorias, posição do estoque e movimentações registradas.

O módulo deverá permitir exportar os relatórios em XLSX para consulta externa. Esses arquivos serão relatórios formatados e agregados, portanto não precisam ser reimportáveis. A exportação estruturada de dados que precisa preservar compatibilidade com os modelos oficiais permanece responsabilidade do MOD-004.

**Incluído no escopo:**

- Relatório de vendas por período, com valores e quantidade de transações.
- Relatório de desempenho por produto e categoria.
- Relatório de posição atual do estoque.
- Relatório de movimentações de estoque por período, produto e tipo.
- Filtros pertinentes por período, produto e categoria.
- Consulta de vendas canceladas em contexto detalhado/auditável, sem incluí-las nos totais de vendas válidas.
- Exportação dos relatórios em XLSX, com identificação dos filtros e período utilizados.

**Fora do escopo deste módulo:**

- Cadastro ou alteração de produtos, vendas ou estoque.
- Exportação de dados estruturados reimportáveis (MOD-004).
- Emissão de PDF, CSV ou documentos fiscais.
- Fluxo de caixa, contas a pagar/receber, despesas, impostos, taxas ou lucro líquido.
- Previsões, recomendações ou modelos estatísticos que não façam parte do escopo aprovado.
- Criação de um mecanismo de relatório genérico configurável pelo usuário; o MVP terá tipos de relatório definidos.

## 16.2. Funcionalidades

| ID | Funcionalidade | Requisito(s) |
|---|---|---|
| F-007-01 | Consultar relatório consolidado de vendas por período. | RF-040, RF-041 |
| F-007-02 | Consultar vendas por produto e categoria, com quantidades segmentadas por unidade. | RF-040, RF-041 |
| F-007-03 | Consultar desempenho de produtos, com quantidade vendida e faturamento. | RF-040, RF-041 |
| F-007-04 | Consultar posição atual do estoque, estoque mínimo, situação e valor estimado quando o custo for conhecido. | RF-040 |
| F-007-05 | Consultar histórico de movimentações de estoque por período, produto e tipo. | RF-040, RF-041 |
| F-007-06 | Aplicar filtros compatíveis com cada relatório, incluindo período, produto e categoria. | RF-041 |
| F-007-07 | Distinguir vendas concluídas e canceladas nos relatórios detalhados, excluindo canceladas dos totais válidos. | RF-040, RF-054 |
| F-007-08 | Exportar relatório consolidado em XLSX para consulta. | RF-042 |
| F-007-09 | Incluir no arquivo exportado período, filtros, data/hora de geração e identificação do tipo de relatório. | RF-042 |
| F-007-10 | Apresentar estados de carregamento, resultado vazio, erro e paginação quando necessária. | RF-040, RF-041 |

## 16.3. Regras de negócio

1. Os relatórios são somente de consulta. Nenhuma função deste módulo poderá cadastrar, editar, cancelar ou excluir produtos, vendas ou movimentações.
2. Os relatórios deverão utilizar dados persistidos pelos módulos anteriores e reutilizar serviços, consultas agregadas e fórmulas normativas. Não duplicar regras financeiras, fórmulas de KPI ou cálculos estatísticos.
3. O relatório de vendas deverá apresentar transações válidas por período, incluindo faturamento, quantidade de vendas e ticket médio quando aplicável. Cancelamentos deverão ser excluídos dos totais válidos.
4. Quando o comerciante solicitar detalhamento que inclua cancelamentos, o relatório poderá listar as vendas canceladas em seção/coluna própria, com situação, data e motivo. Elas não deverão ser somadas ao faturamento válido, quantidade de vendas válidas ou ticket médio.
5. O relatório de desempenho por produto/categoria deverá apresentar quantidades por produto e unidade de medida. Não somar unidades incompatíveis. Faturamento pode ser agregado monetariamente, respeitando descontos e exclusão de cancelamentos.
6. Produtos inativos que possuam histórico deverão continuar aparecendo em relatórios históricos, identificados como inativos. Eles não deverão ser omitidos apenas por não estarem disponíveis para novas vendas.
7. O relatório de posição de estoque representa o saldo atual e não deverá ser alterado por filtro temporal de vendas. Deverá apresentar quantidade atual, unidade, estoque mínimo, situação e custo conhecido quando disponível.
8. O valor estimado do estoque utilizará a fórmula definida para KPI-008. Se houver produtos sem custo, o relatório deverá identificá-los e sinalizar que a valorização é parcial.
9. O relatório de movimentações deverá filtrar a data/hora das movimentações, produto e tipo. Deverá preservar quantidade com sinal e origem da movimentação, permitindo distinguir entradas, ajustes, perdas, saídas por venda, retornos e aberturas.
10. A movimentação `SALE_OUT` gerada por venda e `SALE_RETURN` gerada por cancelamento deverão ser identificáveis e coerentes com o histórico da venda. Movimentações de origem importada não deverão ser confundidas com baixas de estoque.
11. Filtros de período deverão respeitar o fuso `America/Fortaleza` e limites inclusivos do calendário selecionado. Para filtros de estoque atual, a data não altera o saldo presente; filtros temporais aplicam-se ao histórico de movimentações.
12. Relatórios vazios deverão apresentar estado sem resultados, não valores fictícios. Falhas de consulta deverão ser diferenciadas de ausência de registros.
13. Relatórios com grandes volumes de linhas deverão utilizar paginação ou carregamento incremental. A exportação deverá respeitar limites operacionais seguros, sem congelar a interface.
14. O arquivo exportado será `.xlsx` e conterá valores estáticos, sem macros ou fórmulas externas. Quando pertinente, poderá conter abas de resumo e detalhamento.
15. A exportação deverá incluir nome do relatório, data/hora de geração, período e filtros aplicados. Valores monetários deverão ser identificados em BRL e quantidades deverão apresentar suas unidades.
16. Relatórios consolidados são destinados à consulta e não precisam corresponder aos modelos oficiais de importação. Não apresentar esses arquivos como reimportáveis. Dados estruturados reimportáveis devem ser exportados pelo MOD-004.
17. As exportações deverão conter somente dados do estabelecimento autenticado, respeitando RLS. Não incluir credenciais, tokens ou informações de outros comerciantes.
18. O relatório não deverá inferir lucro, margem líquida, fluxo de caixa ou rentabilidade quando os dados de despesas, taxas e impostos necessários não fizerem parte do sistema.
19. Quando o relatório exibir indicadores estatísticos oriundos do MOD-006, deverá reutilizar as medidas e convenções implementadas naquele módulo e manter visível a metodologia. O MVP poderá limitar os relatórios aos dados comerciais e de estoque se a integração estatística não estiver concluída.
20. A geração de relatórios não poderá alterar a situação de vendas, saldos de estoque ou qualquer registro comercial.

## 16.4. Dependências e integrações

**Dependências obrigatórias:**

- MOD-000: autenticação, estabelecimento e RLS.
- MOD-001: produtos, categorias, unidades e custos.
- MOD-002: saldos e histórico de movimentações.
- MOD-003: vendas, itens, cancelamentos, preços, descontos e origem.
- MOD-004: origem e histórico importado, quando aplicável; o relatório deverá identificar dados importados quando isso for relevante.
- MOD-005: fórmulas e apresentação dos KPIs gerais poderão ser reutilizadas por serviços compartilhados, sem depender de componentes visuais do dashboard.
- MOD-006: medidas estatísticas poderão ser reutilizadas quando houver relatório que as apresente; não duplicar cálculos.

**Entidades e dados utilizados:**

- `Estabelecimento`, `Categoria`, `Produto`, `Venda`, `ItemVenda`, `MovimentacaoEstoque` e `LoteImportacao`.
- Serviços de KPI definidos para o dashboard.
- Serviços estatísticos definidos para o módulo Análise.

**Integração:** MOD-007 complementa UC-006 (histórico de vendas) com visões consolidadas e exportáveis, sem substituir a consulta transacional. A exportação de dados estruturados de UC-015 continua no MOD-004; este módulo implementa a exportação de relatórios consolidados.

## 16.5. Casos de uso

| ID | Caso de uso | Participação neste módulo |
|---|---|---|
| UC-012 | Consultar relatórios | Implementação completa dos relatórios de vendas, produtos/categorias, estoque e movimentações. |
| UC-015 | Exportar dados ou relatório | Implementação da exportação XLSX de relatórios consolidados e filtrados. A exportação estruturada reimportável foi implementada no MOD-004. |

As descrições normativas estão na **Parte I, Seção 2.3**. Preservar UC-012 e UC-015.

## 16.6. Diagramas

Referências aos diagramas gerais da Parte I:

- **Diagrama de casos de uso:** Seção 3.1 — UC-012 e UC-015.
- **Diagrama de classes:** Seção 3.2 — `Produto`, `Categoria`, `Venda`, `ItemVenda`, `MovimentacaoEstoque` e `LoteImportacao`. Relatórios são consultas/projeções e não exigem entidade comercial persistente no MVP.
- **DER:** Seção 3.3 — `PRODUTO`, `CATEGORIA`, `VENDA`, `ITEM_VENDA`, `MOVIMENTACAO_ESTOQUE` e `LOTE_IMPORTACAO`.
- **Regras de integridade:** Seção 3.4 — cancelamentos, unidades, estoque, origem das vendas, cobertura histórica e isolamento por estabelecimento.

Não criar entidades persistentes de relatório ou snapshots sem necessidade aprovada. A especificação dos relatórios poderá exigir views ou funções SQL de consulta, sem alterar o modelo conceitual comercial.

## 16.7. Especificação de implementação

### Critérios de aceitação

- [ ] O comerciante consegue consultar relatório consolidado de vendas por período.
- [ ] O comerciante consegue consultar desempenho por produto e categoria.
- [ ] Quantidades são apresentadas por unidade compatível e não são somadas indevidamente.
- [ ] O relatório de estoque apresenta saldo atual, unidade, estoque mínimo e situação.
- [ ] O relatório de movimentações apresenta data, produto, tipo, quantidade com sinal e origem.
- [ ] Filtros por período, produto e categoria funcionam apenas onde são pertinentes.
- [ ] Filtros temporais não alteram a posição atual do estoque.
- [ ] Vendas canceladas são identificadas e excluídas dos totais financeiros e quantitativos válidos.
- [ ] Produtos inativos permanecem consultáveis em relatórios históricos.
- [ ] Valor estimado do estoque sinaliza produtos sem custo conhecido.
- [ ] O comerciante consegue exportar relatórios filtrados em XLSX.
- [ ] Arquivos exportados identificam relatório, filtros, período, data/hora de geração, BRL e unidades aplicáveis.
- [ ] Relatórios exportados contêm valores estáticos e não são apresentados como modelos reimportáveis.
- [ ] Exportação de dados estruturados permanece no MOD-004.
- [ ] Resultados vazios e erros de consulta são distinguidos corretamente.
- [ ] Consultas extensas utilizam paginação ou carregamento incremental; exportações respeitam limites operacionais.
- [ ] RLS impede acesso a dados de outros estabelecimentos.
- [ ] Consultar ou exportar relatórios não altera dados comerciais.
- [ ] Testes cobrem filtros, valores, cancelamentos, unidades, estoque atual, movimentações, exportação XLSX e isolamento de dados.

### Prompt de implementação — MOD-007

**1. Objetivo**

Implemente exclusivamente o MOD-007 — Relatórios, após verificar que MOD-000 a MOD-006 estão concluídos e aprovados ou que os contratos de leitura necessários estão disponíveis. Implemente F-007-01 a F-007-10, UC-012 e a parte de relatórios de UC-015, respeitando RF-040 a RF-042. O comerciante deverá consultar relatórios de vendas, desempenho de produtos/categorias, posição do estoque e movimentações, aplicando filtros e exportando relatórios consolidados em XLSX.

**2. Formato de retorno**

- Inspecione os módulos existentes, serviços de KPI e estatística, queries, repositórios, políticas RLS e testes antes de alterar arquivos.
- Implemente Controllers, Services, Repositories, Views, tabelas, filtros, paginação e geração de XLSX necessários.
- Apresente a definição de cada relatório, suas colunas, filtros permitidos, regras de cálculo, abas exportadas e metadados incluídos no arquivo.
- Apresente arquivos criados/alterados, consultas/views/RPCs, testes e resultados.
- Demonstre relatórios com vendas válidas e canceladas, produtos de unidades diferentes, estoque atual, movimentações, dados importados e ausência de resultados.

**3. Restrições**

- Não alterar arquitetura, stack, fórmulas de KPI ou convenções estatísticas sem aprovação explícita.
- Não implementar edição, cadastro, cancelamento ou exclusão de dados comerciais.
- Não implementar PDF, CSV, emissão fiscal, fluxo de caixa, lucro líquido ou indicadores sem dados adequados.
- Não misturar unidades de medida incompatíveis.
- Não incluir vendas canceladas nos totais de vendas válidas.
- Não aplicar filtro temporal à posição atual do estoque; ele só poderá filtrar movimentações históricas.
- Não duplicar cálculos de KPI ou estatística já existentes; reutilizar serviços/consultas normativas.
- Não apresentar relatórios agregados como modelos reimportáveis. Exportação de dados estruturados pertence ao MOD-004.
- Não carregar todo o histórico no navegador sem necessidade; usar paginação/agregações adequadas.
- Não acessar Supabase diretamente pela View.
- Não acessar dados de outro estabelecimento nem contornar RLS.
- Não modificar módulos anteriores sem relatar incompatibilidade e obter aprovação.

**4. Context dump**

- Produto: plataforma web de análise de dados comerciais para pequenos comerciantes. Relatórios oferecem consultas detalhadas e exportáveis complementares ao dashboard e à análise estatística.
- Arquitetura: MVC modular com Services e Repositories; View não acessa Supabase diretamente.
- Stack: React 19.x, TypeScript strict, Vite 8.x, React Router 7.x, Node.js 26.x LTS, npm, Tailwind CSS 4.x, shadcn/ui, Apache ECharts + echarts-for-react, React Hook Form, Zod, TanStack Query, SheetJS CE, simple-statistics, Supabase/PostgreSQL, Vitest, Playwright, ESLint e Prettier.
- MOD-000 fornece estabelecimento e RLS; MOD-001 produtos/categorias; MOD-002 estoque e movimentações; MOD-003 vendas e cancelamentos; MOD-004 importações e exportação estruturada; MOD-005 KPIs gerais; MOD-006 análises estatísticas.
- O módulo atual é MOD-007; dependências funcionais MOD-000 a MOD-006, conforme consultas e contratos efetivamente utilizados.
- Requisitos: RF-040, RF-041 e RF-042. Casos: UC-012 e parte de UC-015. Funcionalidades: F-007-01 a F-007-10. Diagramas: Parte I, Seções 3.1 a 3.4. KPIs: Parte I, Seção 1.3.9. Decisões: DP-001 a DP-012.
- Relatórios do MVP: vendas por período; desempenho por produto/categoria; posição atual de estoque; histórico de movimentações. Todos são somente de consulta.
- Vendas concluídas e não canceladas compõem valores e totais válidos. Vendas canceladas podem aparecer em detalhamento/auditoria, separadas e excluídas dos totais.
- Quantidades permanecem segmentadas por unidade. Valor estimado do estoque considera custo conhecido e sinaliza ausência de custo. Posição atual não muda com filtro temporal; histórico de movimentações pode ser filtrado.
- Exportar relatórios em XLSX com filtros, período, data/hora, moeda e unidades identificados. Arquivos de relatórios são estáticos e não reimportáveis. Exportação estruturada reimportável pertence ao MOD-004.
- Não calcular lucro, margem líquida ou fluxo de caixa. Não duplicar fórmulas ou cálculos dos módulos anteriores. Atualizar README com o estado real e testar filtros, exportação, cancelamentos, unidades e RLS.

---

# 17. Controle de conclusão dos módulos 0 a 7

Preencher esta tabela somente após revisão e validação das implementações. Não marcar um módulo como concluído apenas porque o Google AI Studio informou que terminou.

| Módulo | Implementação | Testes | Integração | Revisão humana | Status |
|---|---|---|---|---|---|
| MOD-000 — Fundação, autenticação e estabelecimento | Pendente | Pendente | Pendente | Pendente | Não iniciado |
| MOD-001 — Produtos e categorias | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 |
| MOD-002 — Estoque | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 e MOD-001 |
| MOD-003 — Vendas | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000, MOD-001 e MOD-002 |
| MOD-004 — Importação e exportação | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 a MOD-003 |
| MOD-005 — Dashboard geral | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 a MOD-003; MOD-004 complementa cobertura histórica |
| MOD-006 — Análise estatística e temporal | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 a MOD-004 |
| MOD-007 — Relatórios | Pendente | Pendente | Pendente | Pendente | Bloqueado por MOD-000 a MOD-006 |

**Regra de atualização:** após cada implementação, registrar o que foi realmente concluído, os testes executados e os defeitos conhecidos. Se uma especificação precisar mudar, atualizar primeiro a decisão e os requisitos/documentos relacionados; não aceitar divergência silenciosa entre README, código, diagramas e banco.