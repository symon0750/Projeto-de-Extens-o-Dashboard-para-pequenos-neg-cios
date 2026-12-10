# Plataforma de Análise de Dados para Pequenos Negócios

> **Documento central de referência do projeto.**  
> Este `README.md` concentra a visão de produto, os objetivos, as decisões estabelecidas, as propostas em avaliação e as questões pendentes. Ele será atualizado de forma incremental ao longo do projeto para incorporar especificações de módulos, casos de uso, diagramas, decisões arquiteturais e registros de implementação.

---

## Sumário

1. [Apresentação do projeto](#1-apresentação-do-projeto)
2. [Público-alvo](#2-público-alvo)
3. [Proposta da plataforma](#3-proposta-da-plataforma)
4. [Funcionalidades gerais](#4-funcionalidades-gerais)
5. [Indicadores e análises estatísticas](#5-indicadores-e-análises-estatísticas)
6. [Entrada e saída de dados](#6-entrada-e-saída-de-dados)
7. [Organização funcional da plataforma](#7-organização-funcional-da-plataforma)
8. [Desenvolvimento e documentação](#8-desenvolvimento-e-documentação)
9. [Decisões pendentes](#9-decisões-pendentes)

---

## Status das definições neste documento

Para evitar ambiguidade entre o que já está definido e o que ainda será especificado ou escolhido, este documento adota a seguinte distinção:

- **Decisão estabelecida:** diretriz funcional ou metodológica já definida para o projeto.
- **Proposta em avaliação:** ideia inicial de escopo, métrica, técnica ou organização sujeita a validação e refinamento.
- **Questão pendente:** definição técnica ou de negócio que ainda precisa ser tomada antes ou durante as etapas de especificação e desenvolvimento.

---

## 1. Apresentação do projeto

### Nome do projeto
**Plataforma de Análise de Dados para Pequenos Negócios**

### Descrição geral da plataforma
Plataforma voltada à organização de registros comerciais e à análise de dados de vendas, produtos e estoque para pequenos estabelecimentos comerciais. A solução tem como núcleo um dashboard analítico e um ambiente de exploração estatística que transformam dados operacionais em informações compreensíveis para apoiar a tomada de decisão.

### Problema que a solução pretende atender
Pequenos comerciantes frequentemente registram suas vendas e controlam seus estoques de maneira informal, fragmentada ou em planilhas isoladas, sem conseguir transformar esses registros em leitura clara sobre o comportamento do negócio (como evolução das vendas, giro de mercadorias, sazonalidade e necessidade de reposição).

### Objetivo principal
Disponibilizar uma plataforma acessível que estruture o registro e a importação de dados comerciais para alimentar indicadores gerenciais e análises estatísticas confiáveis, permitindo que o pequeno comerciante compreenda melhor o desempenho de seu estabelecimento.

### Diretriz principal de concepção *(Decisão estabelecida)*
- A plataforma deve ser concebida **a partir das necessidades reais do dashboard e de suas análises**.
- Os cadastros e registros comerciais existem principalmente para fornecer dados consistentes e confiáveis às ferramentas de visualização e análise.
- Toda funcionalidade incluída no sistema deve possuir uma finalidade clara dentro dessa proposta analítica.
- **Delimitação de escopo:** a solução **não** pretende ser um ERP nem um sistema de gestão empresarial completo (não abrangendo, por exemplo, módulos fiscais, contábeis, folha de pagamento ou rotinas administrativas amplas).

### Contexto acadêmico *(Decisão estabelecida)*
O projeto é desenvolvido no âmbito da disciplina de **Fundamentos da Extensão**, do curso superior de **Tecnologia em Análise e Desenvolvimento de Sistemas do IFPI** (Instituto Federal do Piauí). Seu propósito extensionista é aproximar técnicas de programação, modelagem de dados, visualização e análise estatística de demandas reais do comércio local.

---

## 2. Público-alvo

*(Decisão estabelecida)*

A plataforma destina-se a **pequenos comerciantes e varejistas** que precisam organizar seus dados comerciais — mesmo partindo de controles simples ou planilhas externas — e compreender melhor o desempenho de seus negócios por meio de indicadores claros e análises estatísticas aplicadas à realidade do varejo de pequeno porte.

---

## 3. Proposta da plataforma

*(Decisão estabelecida)*

O produto é uma **plataforma de análise de dados comerciais**, cujo elemento central é o **dashboard**.

A experiência de uso organiza-se em torno de **dois principais ambientes de utilização**:

1. **Dashboard geral**  
   Ambiente de visão consolidada do estabelecimento, reunindo indicadores comerciais, gráficos de acompanhamento, alertas operacionais (como itens com estoque crítico) e sínteses rápidas do período.

2. **Análise estatística**  
   Ambiente dedicado à exploração aprofundada dos dados de vendas e produtos por meio de filtros (como recortes temporais, produtos ou categorias a serem especificados) e ferramentas estatísticas que auxiliem na leitura de padrões, variabilidade e tendências.

---

## 4. Funcionalidades gerais

*(Proposta inicial de capacidades previstas, ainda sujeita a detalhamento por módulo)*

- Cadastro e gerenciamento de produtos.
- Registro e consulta de vendas.
- Controle e acompanhamento de estoque.
- Visualização de indicadores comerciais no dashboard.
- Análises estatísticas e temporais sobre vendas e produtos.
- Geração de relatórios e exportação de dados.
- Importação de planilhas padronizadas (incluindo dados históricos).

---

## 5. Indicadores e análises estatísticas

> **Nota conceitual importante *(Decisão estabelecida)*:**  
> Os conceitos de **faturamento** e **lucro** não são equivalentes e não devem ser tratados como sinônimos. Os indicadores listados abaixo referem-se inicialmente ao acompanhamento de vendas, faturamento e estoque; eventuais métricas de margem ou lucro dependerão de definições específicas futuras sobre custos e precificação.

A tabela e as listas a seguir separam os **indicadores comerciais** das **ferramentas estatísticas**. Todos os itens listados representam **possibilidades iniciais em avaliação**, **não** configurando compromisso obrigatório de implementação integral nesta fase.

### 5.1. Indicadores comerciais *(Proposta em avaliação)*

| Indicador em avaliação | Finalidade esperada no negócio |
| :--- | :--- |
| **Faturamento** | Acompanhar o volume financeiro bruto obtido com as vendas no período analisado. |
| **Quantidade de vendas** | Medir o número de transações/vendas realizadas no período. |
| **Unidades vendidas** | Quantificar o total de itens comercializados. |
| **Ticket médio** | Avaliar o valor médio por venda realizada. |
| **Produtos mais vendidos** | Identificar os itens com maior saída (em unidades ou faturamento, a definir). |
| **Produtos com estoque baixo ou zerado** | Apoiar a identificação rápida de risco de ruptura e necessidade de reposição. |
| **Valor estimado do estoque** | Estimar o montante financeiro imobilizado nos produtos atualmente em estoque. |

### 5.2. Ferramentas estatísticas *(Proposta em avaliação — sem compromisso de implementação total)*

- **Medidas de tendência central:** média, mediana e moda.
- **Medidas de dispersão:** amplitude, variância e desvio padrão.
- **Dispersão relativa e separatrizes:** coeficiente de variação e quartis.
- **Medidas de forma:** assimetria e curtose.
- **Visualizações distributivas:** histogramas e *box plots*.
- **Comportamento ao longo do tempo:** análise temporal e sazonalidade.
- **Relação entre variáveis:** correlação e testes de associação.

> A seleção efetiva das métricas e técnicas estatísticas que integrarão cada entrega será definida durante a especificação de cada módulo, considerando utilidade prática para o comerciante e viabilidade técnica.

---

## 6. Entrada e saída de dados

*(Decisões estabelecidas quanto ao fluxo e às regras conceituais)*

### 6.1. Registro manual
O comerciante poderá cadastrar produtos, registrar vendas e lançar movimentações de estoque diretamente na plataforma.

### 6.2. Importação de planilhas padronizadas
- A plataforma disponibilizará **modelos próprios de planilhas**.
- **Somente arquivos que respeitem o padrão definido pela plataforma serão aceitos** na importação.
- O comerciante poderá preencher o modelo externamente (por exemplo, em computador local), mesmo antes de utilizar a plataforma pela primeira vez.
- Todo processo de importação deverá **validar os dados antes de confirmar sua inclusão**, prevenindo inconsistências nos cadastros e nas análises.

### 6.3. Tratamento de dados históricos
- Será possível importar **cadastros de produtos**, **histórico de vendas** e **estoque atual**.
- **Regra fundamental de integridade:** a importação de vendas históricas deverá alimentar as análises estatísticas e o histórico comercial **sem provocar novas baixas no estoque atual**. Os registros históricos de vendas e a situação atual do inventário devem permanecer claramente distintos.

### 6.4. Exportação de dados e relatórios
- O comerciante poderá exportar seus registros e relatórios em formatos padronizados pela plataforma.
- A estrutura dos arquivos exportados deverá manter **compatibilidade para uma futura reimportação** pela própria plataforma.

> *Observação:* as extensões de arquivo (como formatos tabulares específicos), layouts exatos de colunas e bibliotecas de processamento ainda **não** foram escolhidos e constam nas decisões pendentes.

---

## 7. Organização funcional da plataforma

*(Proposta inicial em aberto — sujeita a especificação e ajustes)*

As áreas funcionais inicialmente previstas para estruturar a plataforma são:

1. **Produtos** — manutenção do catálogo de mercadorias e informações básicas necessárias às análises.
2. **Vendas** — registro manual, consulta e importação histórica de transações comerciais.
3. **Estoque** — controle da posição atual de inventário, movimentações e alertas de níveis críticos.
4. **Dashboard** — consolidação visual dos principais indicadores e alertas do estabelecimento.
5. **Análise estatística** — exploração interativa dos dados com filtros e recursos estatísticos selecionados.
6. **Relatórios** — extração de visões consolidadas e exportação padronizada de dados.

Essas áreas constituem uma divisão preliminar para orientar o planejamento e **não estão definitivamente fechadas** até a conclusão das etapas de especificação funcional.

---

## 8. Desenvolvimento e documentação

### 8.1. Abordagem incremental *(Decisão estabelecida)*
O desenvolvimento seguirá uma abordagem **incremental**: cada novo módulo deverá ampliar o sistema anterior preservando sua compatibilidade, integridade dos dados e funcionamento contínuo.

### 8.2. Metodologia planejada por módulo *(Decisão estabelecida)*
Cada ciclo de evolução do sistema deverá seguir as sete etapas abaixo:

1. **Definição do módulo** — delimitação de escopo e objetivo dentro da proposta da plataforma.
2. **Especificação funcional** — detalhamento de regras de negócio, entradas, saídas e requisitos.
3. **Descrição dos casos de uso** — mapeamento dos fluxos de interação e cenários principais/alternativos.
4. **Elaboração dos diagramas correspondentes** — modelagem visual (dados, arquitetura ou fluxos pertinentes ao módulo).
5. **Preparação do prompt de implementação** — consolidação das instruções de desenvolvimento a partir da documentação.
6. **Desenvolvimento** — codificação modular e integração ao sistema existente.
7. **Testes e validação da integração** — verificação funcional e de compatibilidade com os módulos anteriores.

### 8.3. Diretrizes arquiteturais e ferramental *(Parcialmente definido)*
- **Arquitetura prevista *(Decisão estabelecida)*:** padrão **MVC (Model, View e Controller)**, organizado de forma modular.
- **Fluxo de apoio ao desenvolvimento *(Decisão estabelecida)*:** utilização do **Google AI Studio** como ferramenta de apoio ao desenvolvimento, integrado ao **GitHub** para versionamento e acompanhamento.
- **Estrutura de futuros prompts de implementação *(Decisão estabelecida)*:** os prompts seguirão quatro blocos fixos — `1. Objetivo`, `2. Formato de retorno`, `3. Restrições` e `4. Context dump` (atualizado continuamente com arquitetura, stack, estrutura atual, especificações e módulos implementados).
- **Stack tecnológica *(Pendente)*:** linguagens, frameworks, bibliotecas, banco de dados, convenções de nomenclatura e estrutura de diretórios ainda serão definidos e registrados neste documento antes do início da codificação.

### 8.4. Referências de desenvolvimento
Dois projetos servem como referência conceitual e de organização (não como especificações obrigatórias a serem copiadas integralmente):

| Projeto de referência | Repositório | Aspectos observados como referência |
| :--- | :--- | :--- |
| **Inventory Sales and Dashboard** — *RenzzoGG* | https://github.com/RenzzoGG/inventory-sales-dashboard | Organização visual, apresentação de indicadores, uso de filtros e estrutura de relatórios. |
| **Inventory Manager** — *Tamoor Farid* | https://github.com/TamoorFarid/Inventory-manager | Gerenciamento de produtos e vendas, estratégia de persistência e integração entre operações comerciais. |

### 8.5. Evolução deste documento
Este `README.md` será atualizado progressivamente ao longo do projeto para concentrar:
- Especificações individuais dos módulos;
- Casos de uso detalhados;
- Diagramas de modelagem e arquitetura;
- Decisões arquiteturais e técnicas consolidadas;
- Registro histórico das implementações concluídas.

---

## 9. Decisões pendentes

*(Questões em aberto a serem definidas nas próximas etapas de planejamento e especificação)*

1. **Stack tecnológica e persistência:** definição das linguagens, frameworks de interface e servidor, modelo de persistência/banco de dados e estratégia de implantação.
2. **Convenções e estrutura do projeto:** definição da árvore de diretórios do padrão MVC modular e das convenções de nomenclatura de arquivos, código e dados.
3. **Formatos de importação e exportação:** escolha das extensões de arquivo padronizadas para planilhas e relatórios, definição do layout de colunas/campos obrigatórios e seleção das bibliotecas de leitura, validação e geração de arquivos.
4. **Escopo definitivo de indicadores e estatísticas:** definição de quais indicadores comerciais e técnicas estatísticas (listados na Seção 5 como possibilidades em avaliação) entrarão na primeira entrega e nos incrementos posteriores.
5. **Regras de negócio detalhadas por área funcional:**
   - Campos mínimos do cadastro de produtos e critério de valorização do estoque (preço de venda vs. custo, se aplicável).
   - Critérios para alertas de estoque baixo e definição de periodicidade/granularidade das análises temporais.
   - Regras de validação na importação de dados históricos e prevenção de duplicidades.
6. **Autenticação e controle de acesso:** definição sobre a necessidade ou não de contas de usuário, autenticação e perfis de acesso na plataforma.
7. **Especificação formal dos módulos:** elaboração das especificações funcionais, casos de uso e diagramas antes da geração dos prompts de implementação.
