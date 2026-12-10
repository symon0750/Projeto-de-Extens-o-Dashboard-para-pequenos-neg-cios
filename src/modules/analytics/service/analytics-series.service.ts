import {
  mean,
  medianSorted,
  numericSort,
  minSorted,
  maxSorted,
  sumSimple,
} from 'simple-statistics';
import {
  formatarRotuloBucketAnalise,
  obterInicioSemanaSegundaISO,
  type AgrupamentoTemporal,
  type BaseAnaliseEstatistica,
  type CoberturaAnaliseResumo,
  type DiaCalendarioAnalise,
  type FiltroAnaliseEstatistica,
  type GrupoAnaliseCompativel,
  type PadraoDiaSemanaItem,
  type PadraoMensalItem,
  type PontoSerieAnalitica,
  type ProdutoBaseAnalise,
  type ResultadoAnaliseEstatistica,
  type SerieAnalitica,
  type StatusPontoSerieAnalitica,
  type VariavelAnalise,
} from '@/modules/analytics/model/analytics.types';
import type { AnalyticsStatisticsService } from '@/modules/analytics/service/analytics-statistics.service';
import type { UnidadeMedida } from '@/modules/products/model/product.types';

const DIAS_SEMANA_ORDEM_SEG_DOM: ReadonlyArray<{
  diaSemana: number;
  nomeCurto: string;
  nomeCompleto: string;
}> = [
  { diaSemana: 1, nomeCurto: 'Seg', nomeCompleto: 'Segunda-feira' },
  { diaSemana: 2, nomeCurto: 'Ter', nomeCompleto: 'Terça-feira' },
  { diaSemana: 3, nomeCurto: 'Qua', nomeCompleto: 'Quarta-feira' },
  { diaSemana: 4, nomeCurto: 'Qui', nomeCompleto: 'Quinta-feira' },
  { diaSemana: 5, nomeCurto: 'Sex', nomeCompleto: 'Sexta-feira' },
  { diaSemana: 6, nomeCurto: 'Sáb', nomeCompleto: 'Sábado' },
  { diaSemana: 0, nomeCurto: 'Dom', nomeCompleto: 'Domingo' },
];

interface BucketCalendario {
  bucketChave: string;
  periodoInicio: string;
  periodoFim: string;
  dias: DiaCalendarioAnalise[];
  diasNoBucket: number;
  diasFuturos: number;
  diasSemProgramacao: number;
  diasFuncionamento: number;
  diasFuncionamentoCobertos: number;
  diasFechados: number;
}

interface AcumuladoProdutoBucket {
  quantidade: number;
  faturamento: number;
  vendasDistintas: number;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function resolverChaveBucket(dataDia: string, agrupamento: AgrupamentoTemporal): string {
  if (agrupamento === 'DAY') {
    return dataDia;
  }
  if (agrupamento === 'WEEK') {
    return obterInicioSemanaSegundaISO(dataDia);
  }
  return dataDia.slice(0, 7); // YYYY-MM
}

function agruparCalendarioEmBuckets(
  diasCalendario: ReadonlyArray<DiaCalendarioAnalise>,
  agrupamento: AgrupamentoTemporal,
): BucketCalendario[] {
  const mapa = new Map<string, DiaCalendarioAnalise[]>();

  for (const dia of diasCalendario) {
    const chave = resolverChaveBucket(dia.dataDia, agrupamento);
    const lista = mapa.get(chave);
    if (lista) {
      lista.push(dia);
    } else {
      mapa.set(chave, [dia]);
    }
  }

  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucketChave, dias]) => {
      const sortedDias = dias.slice().sort((a, b) => a.dataDia.localeCompare(b.dataDia));
      let diasFuturos = 0;
      let diasSemProgramacao = 0;
      let diasFuncionamento = 0;
      let diasFuncionamentoCobertos = 0;
      let diasFechados = 0;

      for (const d of sortedDias) {
        if (d.noFuturo) {
          diasFuturos += 1;
          continue;
        }
        if (d.funciona === null) {
          diasSemProgramacao += 1;
        } else if (d.funciona) {
          diasFuncionamento += 1;
          if (d.diaCoberto) {
            diasFuncionamentoCobertos += 1;
          }
        } else {
          diasFechados += 1;
        }
      }

      return {
        bucketChave,
        periodoInicio: sortedDias[0].dataDia,
        periodoFim: sortedDias[sortedDias.length - 1].dataDia,
        dias: sortedDias,
        diasNoBucket: sortedDias.length,
        diasFuturos,
        diasSemProgramacao,
        diasFuncionamento,
        diasFuncionamentoCobertos,
        diasFechados,
      };
    });
}

export class AnalyticsSeriesService {
  constructor(private readonly statsService: AnalyticsStatisticsService) {}

  prepararAnalise(
    base: BaseAnaliseEstatistica,
    filtro: FiltroAnaliseEstatistica,
  ): ResultadoAnaliseEstatistica {
    const cobertura = this.avaliarCoberturaGeral(base);
    const bucketsPeriodo = agruparCalendarioEmBuckets(base.diasCalendario, filtro.agrupamento);
    const bucketsDiarios = agruparCalendarioEmBuckets(base.diasCalendario, 'DAY');
    const bucketsMensais = agruparCalendarioEmBuckets(base.diasCalendario, 'MONTH');

    // Índice rápido: produtoId -> bucketChave -> acumulado
    const agregadoPorProdutoEBucket = (
      agrupamento: AgrupamentoTemporal,
    ): Map<string, Map<string, AcumuladoProdutoBucket>> => {
      const mapa = new Map<string, Map<string, AcumuladoProdutoBucket>>();
      for (const item of base.agregadosDiarios) {
        const chave = resolverChaveBucket(item.dataDia, agrupamento);
        let porBucket = mapa.get(item.produtoId);
        if (!porBucket) {
          porBucket = new Map();
          mapa.set(item.produtoId, porBucket);
        }
        const atual = porBucket.get(chave);
        if (atual) {
          atual.quantidade = roundTo(atual.quantidade + item.quantidade, 3);
          atual.faturamento = roundTo(atual.faturamento + item.faturamento, 2);
          atual.vendasDistintas += item.vendasDistintas;
        } else {
          porBucket.set(chave, {
            quantidade: item.quantidade,
            faturamento: item.faturamento,
            vendasDistintas: item.vendasDistintas,
          });
        }
      }
      return mapa;
    };

    const porBucketPeriodo = agregadoPorProdutoEBucket(filtro.agrupamento);
    const porDia = agregadoPorProdutoEBucket('DAY');
    const porMes = agregadoPorProdutoEBucket('MONTH');

    const unidadesPresentes = Array.from(new Set(base.produtos.map((p) => p.unidadeMedida))).sort(
      (a, b) => a.localeCompare(b),
    );
    const possuiUnidadesIncompativeis = unidadesPresentes.length > 1;

    const grupos: GrupoAnaliseCompativel[] = [];

    if (base.produtos.length > 0) {
      if (filtro.variavel === 'FATURAMENTO') {
        grupos.push(
          this.construirGrupoAnalise({
            id: 'grupo-faturamento-brl',
            titulo:
              base.produtos.length === 1
                ? `${base.produtos[0].nome} · Faturamento líquido`
                : 'Faturamento líquido (comparável em BRL)',
            subtitulo:
              base.produtos.length === 1
                ? `${base.produtos[0].codigoReferencia} · Categoria: ${base.produtos[0].categoriaNome}${base.produtos[0].ativo ? '' : ' (Inativo)'}`
                : `${base.produtos.length} produto(s) selecionado(s) agregados monetariamente em BRL (não representa lucro).`,
            unidadeExibicao: 'BRL',
            unidadeProduto: null,
            produtosGrupo: base.produtos,
            variavel: 'FATURAMENTO',
            agrupamento: filtro.agrupamento,
            bucketsPeriodo,
            bucketsDiarios,
            bucketsMensais,
            porBucketPeriodo,
            porDia,
            porMes,
            permitirSerieAgregada: base.produtos.length > 1,
          }),
        );
      } else {
        // QUANTIDADE ou PRECO_EFETIVO: sempre segmentar por unidade de medida compatível (Regras 6, 8, 9)
        for (const unidade of unidadesPresentes) {
          const produtosDaUnidade = base.produtos.filter((p) => p.unidadeMedida === unidade);
          const titulo =
            filtro.variavel === 'QUANTIDADE'
              ? produtosDaUnidade.length === 1
                ? `${produtosDaUnidade[0].nome} · Quantidade vendida (${unidade})`
                : `Quantidade vendida — unidade ${unidade}`
              : produtosDaUnidade.length === 1
                ? `${produtosDaUnidade[0].nome} · Preço efetivo (R$/${unidade})`
                : `Preço efetivo praticado — unidade ${unidade}`;

          const subtitulo =
            filtro.variavel === 'QUANTIDADE'
              ? produtosDaUnidade.length === 1
                ? `${produtosDaUnidade[0].codigoReferencia} · Categoria: ${produtosDaUnidade[0].categoriaNome}${produtosDaUnidade[0].ativo ? '' : ' (Inativo)'}`
                : `${produtosDaUnidade.length} produto(s) compatíveis em ${unidade}. Quantidades desta unidade nunca são somadas a outras unidades.`
              : `Cada produto mantém sua série individual de preço ponderado em R$/${unidade}. Períodos sem venda permanecem ausentes (nunca zero).`;

          grupos.push(
            this.construirGrupoAnalise({
              id: `grupo-${filtro.variavel.toLowerCase()}-${unidade}`,
              titulo,
              subtitulo,
              unidadeExibicao: unidade,
              unidadeProduto: unidade,
              produtosGrupo: produtosDaUnidade,
              variavel: filtro.variavel,
              agrupamento: filtro.agrupamento,
              bucketsPeriodo,
              bucketsDiarios,
              bucketsMensais,
              porBucketPeriodo,
              porDia,
              porMes,
              permitirSerieAgregada:
                filtro.variavel === 'QUANTIDADE' && produtosDaUnidade.length > 1,
            }),
          );
        }
      }
    }

    const avisos = this.construirAvisos(
      base,
      filtro,
      cobertura,
      possuiUnidadesIncompativeis,
      grupos,
    );

    return {
      filtroAplicado: filtro,
      periodo: base.periodo,
      resumoVendas: base.resumoVendas,
      cobertura,
      unidadesPresentes,
      possuiUnidadesIncompativeis,
      avisos,
      grupos,
    };
  }

  private construirGrupoAnalise(params: {
    id: string;
    titulo: string;
    subtitulo: string;
    unidadeExibicao: UnidadeMedida | 'BRL';
    unidadeProduto: UnidadeMedida | null;
    produtosGrupo: ProdutoBaseAnalise[];
    variavel: VariavelAnalise;
    agrupamento: AgrupamentoTemporal;
    bucketsPeriodo: BucketCalendario[];
    bucketsDiarios: BucketCalendario[];
    bucketsMensais: BucketCalendario[];
    porBucketPeriodo: Map<string, Map<string, AcumuladoProdutoBucket>>;
    porDia: Map<string, Map<string, AcumuladoProdutoBucket>>;
    porMes: Map<string, Map<string, AcumuladoProdutoBucket>>;
    permitirSerieAgregada: boolean;
  }): GrupoAnaliseCompativel {
    const {
      id,
      titulo,
      subtitulo,
      unidadeExibicao,
      unidadeProduto,
      produtosGrupo,
      variavel,
      agrupamento,
      bucketsPeriodo,
      bucketsDiarios,
      bucketsMensais,
      porBucketPeriodo,
      porDia,
      porMes,
      permitirSerieAgregada,
    } = params;

    const seriesIndividuais: SerieAnalitica[] = produtosGrupo.map((prod) =>
      this.construirSerieParaProdutos({
        id: prod.id,
        nome: prod.ativo ? prod.nome : `${prod.nome} (Inativo)`,
        codigoReferencia: prod.codigoReferencia,
        ativo: prod.ativo,
        tipoSerie: 'PRODUTO',
        unidadeExibicao,
        unidadeProduto,
        produtosAlvo: [prod],
        variavel,
        agrupamento,
        buckets: bucketsPeriodo,
        acumuladosPorProduto: porBucketPeriodo,
      }),
    );

    const seriePrincipal: SerieAnalitica = permitirSerieAgregada
      ? this.construirSerieParaProdutos({
          id: `${id}-agregado`,
          nome:
            variavel === 'FATURAMENTO'
              ? 'Total monetário do recorte (BRL)'
              : `Total compatível (${unidadeExibicao})`,
          codigoReferencia: null,
          ativo: true,
          tipoSerie: 'AGREGADO_COMPATIVEL',
          unidadeExibicao,
          unidadeProduto,
          produtosAlvo: produtosGrupo,
          variavel,
          agrupamento,
          buckets: bucketsPeriodo,
          acumuladosPorProduto: porBucketPeriodo,
        })
      : seriesIndividuais[0];

    // Padrões por dia da semana e por mês:
    // Para PRECO_EFETIVO com múltiplos produtos, não agregamos preços de produtos diferentes;
    // usamos o primeiro produto como referência ou calculamos por série principal quando aditivo / produto único.
    const produtosParaPadraoTemporal =
      variavel === 'PRECO_EFETIVO' && produtosGrupo.length > 1 ? [produtosGrupo[0]] : produtosGrupo;

    const padraoDiaSemana = this.construirPadraoDiaSemana({
      bucketsDiarios,
      produtosAlvo: produtosParaPadraoTemporal,
      acumuladosPorProduto: porDia,
      variavel,
    });

    const padraoMensal = this.construirPadraoMensal({
      bucketsMensais,
      produtosAlvo: produtosParaPadraoTemporal,
      acumuladosPorProduto: porMes,
      variavel,
    });

    return {
      id,
      titulo,
      subtitulo,
      unidadeExibicao,
      unidadeProduto,
      produtosComponentes: produtosGrupo,
      seriePrincipal,
      seriesIndividuais,
      padraoDiaSemana,
      padraoMensal,
    };
  }

  private construirSerieParaProdutos(params: {
    id: string;
    nome: string;
    codigoReferencia: string | null;
    ativo: boolean;
    tipoSerie: 'PRODUTO' | 'AGREGADO_COMPATIVEL';
    unidadeExibicao: UnidadeMedida | 'BRL';
    unidadeProduto: UnidadeMedida | null;
    produtosAlvo: ProdutoBaseAnalise[];
    variavel: VariavelAnalise;
    agrupamento: AgrupamentoTemporal;
    buckets: BucketCalendario[];
    acumuladosPorProduto: Map<string, Map<string, AcumuladoProdutoBucket>>;
  }): SerieAnalitica {
    const {
      id,
      nome,
      codigoReferencia,
      ativo,
      tipoSerie,
      unidadeExibicao,
      unidadeProduto,
      produtosAlvo,
      variavel,
      agrupamento,
      buckets,
      acumuladosPorProduto,
    } = params;

    const pontosPreliminares: PontoSerieAnalitica[] = buckets.map((bucket) => {
      let quantidadeBruta = 0;
      let faturamentoBruto = 0;
      let vendasDistintas = 0;

      for (const prod of produtosAlvo) {
        const ac = acumuladosPorProduto.get(prod.id)?.get(bucket.bucketChave);
        if (ac) {
          quantidadeBruta = roundTo(quantidadeBruta + ac.quantidade, 3);
          faturamentoBruto = roundTo(faturamentoBruto + ac.faturamento, 2);
          vendasDistintas += ac.vendasDistintas;
        }
      }

      const rotulo = formatarRotuloBucketAnalise(
        bucket.periodoInicio,
        bucket.periodoFim,
        agrupamento,
      );

      if (variavel === 'PRECO_EFETIVO') {
        if (quantidadeBruta > 0) {
          return {
            bucketChave: bucket.bucketChave,
            rotulo,
            periodoInicio: bucket.periodoInicio,
            periodoFim: bucket.periodoFim,
            valor: roundTo(faturamentoBruto / quantidadeBruta, 4),
            quantidadeBruta,
            faturamentoBruto,
            vendasDistintas,
            status:
              bucket.diasFuncionamento > 0 &&
              bucket.diasFuncionamentoCobertos === bucket.diasFuncionamento &&
              bucket.diasSemProgramacao === 0
                ? 'COBERTO'
                : 'INCOMPLETO_COM_DADOS',
            diasFuncionamento: bucket.diasFuncionamento,
            diasFuncionamentoCobertos: bucket.diasFuncionamentoCobertos,
            diasSemProgramacao: bucket.diasSemProgramacao,
            incluidoNasMedidas: true,
          };
        }

        const statusSemVenda: StatusPontoSerieAnalitica =
          bucket.diasNoBucket === bucket.diasFuturos && bucket.diasFuturos > 0
            ? 'FUTURO'
            : bucket.diasNoBucket === bucket.diasFechados && bucket.diasFechados > 0
              ? 'NAO_OPERACIONAL'
              : 'SEM_VENDA_PRECO';

        return {
          bucketChave: bucket.bucketChave,
          rotulo,
          periodoInicio: bucket.periodoInicio,
          periodoFim: bucket.periodoFim,
          valor: null,
          quantidadeBruta: 0,
          faturamentoBruto: 0,
          vendasDistintas: 0,
          status: statusSemVenda,
          diasFuncionamento: bucket.diasFuncionamento,
          diasFuncionamentoCobertos: bucket.diasFuncionamentoCobertos,
          diasSemProgramacao: bucket.diasSemProgramacao,
          incluidoNasMedidas: false,
        };
      }

      // QUANTIDADE ou FATURAMENTO
      const valorBruto = variavel === 'QUANTIDADE' ? quantidadeBruta : faturamentoBruto;
      const temVendas = vendasDistintas > 0 || valorBruto > 0;
      const bucketIntegralmenteCoberto =
        bucket.diasFuturos === 0 &&
        bucket.diasSemProgramacao === 0 &&
        bucket.diasFuncionamento > 0 &&
        bucket.diasFuncionamentoCobertos === bucket.diasFuncionamento;

      let status: StatusPontoSerieAnalitica;
      let valor: number | null;

      if (temVendas) {
        valor = valorBruto;
        status = bucketIntegralmenteCoberto ? 'COBERTO' : 'INCOMPLETO_COM_DADOS';
      } else if (bucketIntegralmenteCoberto) {
        valor = 0;
        status = 'COBERTO_ZERO';
      } else if (bucket.diasNoBucket === bucket.diasFechados && bucket.diasFechados > 0) {
        valor = null;
        status = 'NAO_OPERACIONAL';
      } else if (bucket.diasNoBucket === bucket.diasFuturos && bucket.diasFuturos > 0) {
        valor = null;
        status = 'FUTURO';
      } else {
        valor = null;
        status = 'SEM_COBERTURA';
      }

      return {
        bucketChave: bucket.bucketChave,
        rotulo,
        periodoInicio: bucket.periodoInicio,
        periodoFim: bucket.periodoFim,
        valor,
        quantidadeBruta,
        faturamentoBruto,
        vendasDistintas,
        status,
        diasFuncionamento: bucket.diasFuncionamento,
        diasFuncionamentoCobertos: bucket.diasFuncionamentoCobertos,
        diasSemProgramacao: bucket.diasSemProgramacao,
        incluidoNasMedidas: false,
      };
    });

    // Regra 13: em agrupamentos semanais/mensais (e em geral quando há períodos completos),
    // evitar misturar intervalos parcialmente cobertos com intervalos completos.
    let pontosFinais: PontoSerieAnalitica[];
    let periodosIncompletosExcluidos = 0;
    let baseParcialSemCoberturaCompleta = false;

    if (variavel === 'PRECO_EFETIVO') {
      pontosFinais = pontosPreliminares.map((p) => ({
        ...p,
        incluidoNasMedidas: p.valor !== null,
      }));
    } else {
      const temBucketCompleto = pontosPreliminares.some(
        (p) => p.status === 'COBERTO' || p.status === 'COBERTO_ZERO',
      );
      const temBucketIncompletoComDados = pontosPreliminares.some(
        (p) => p.status === 'INCOMPLETO_COM_DADOS',
      );

      if (agrupamento !== 'DAY' && temBucketCompleto && temBucketIncompletoComDados) {
        // Exclui os buckets semanais/mensais incompletos das medidas para preservar série homogênea (Regra 13)
        pontosFinais = pontosPreliminares.map((p) => {
          if (p.status === 'INCOMPLETO_COM_DADOS') {
            periodosIncompletosExcluidos += 1;
            return { ...p, incluidoNasMedidas: false };
          }
          return {
            ...p,
            incluidoNasMedidas: p.valor !== null,
          };
        });
      } else {
        pontosFinais = pontosPreliminares.map((p) => ({
          ...p,
          incluidoNasMedidas: p.valor !== null,
        }));
        if (!temBucketCompleto && temBucketIncompletoComDados) {
          baseParcialSemCoberturaCompleta = true;
        }
      }
    }

    const valoresObservados = pontosFinais
      .filter((p) => p.incluidoNasMedidas && p.valor !== null)
      .map((p) => p.valor as number);

    const medidas = this.statsService.calcularMedidasDescritivas(
      valoresObservados,
      variavel,
      unidadeProduto,
    );
    const histograma = this.statsService.construirHistograma(
      valoresObservados,
      variavel,
      unidadeProduto,
    );
    const boxPlot = this.statsService.construirBoxPlot(valoresObservados);

    return {
      id,
      nome,
      codigoReferencia,
      ativo,
      tipoSerie,
      unidadeExibicao,
      pontos: pontosFinais,
      valoresObservados,
      periodosIncompletosExcluidos,
      baseParcialSemCoberturaCompleta,
      medidas,
      histograma,
      boxPlot,
    };
  }

  private construirPadraoDiaSemana(params: {
    bucketsDiarios: BucketCalendario[];
    produtosAlvo: ProdutoBaseAnalise[];
    acumuladosPorProduto: Map<string, Map<string, AcumuladoProdutoBucket>>;
    variavel: VariavelAnalise;
  }): PadraoDiaSemanaItem[] {
    const { bucketsDiarios, produtosAlvo, acumuladosPorProduto, variavel } = params;

    return DIAS_SEMANA_ORDEM_SEG_DOM.map(({ diaSemana, nomeCurto, nomeCompleto }) => {
      const diasDoDia = bucketsDiarios.filter(
        (b) => !b.dias[0].noFuturo && b.dias[0].diaSemana === diaSemana,
      );

      let ocorrenciasOperacionais = 0;
      let ocorrenciasCobertas = 0;
      let ocorrenciasSemFuncionamento = 0;
      const observacoes: number[] = [];

      for (const bucket of diasDoDia) {
        const dia = bucket.dias[0];
        if (dia.funciona === true) {
          ocorrenciasOperacionais += 1;
          if (dia.diaCoberto) {
            ocorrenciasCobertas += 1;
          }
        } else if (dia.funciona === false) {
          ocorrenciasSemFuncionamento += 1;
        }

        let qtd = 0;
        let fat = 0;
        let vendas = 0;
        for (const prod of produtosAlvo) {
          const ac = acumuladosPorProduto.get(prod.id)?.get(bucket.bucketChave);
          if (ac) {
            qtd = roundTo(qtd + ac.quantidade, 3);
            fat = roundTo(fat + ac.faturamento, 2);
            vendas += ac.vendasDistintas;
          }
        }

        if (variavel === 'PRECO_EFETIVO') {
          if (qtd > 0) {
            observacoes.push(roundTo(fat / qtd, 4));
          }
        } else {
          const valorBruto = variavel === 'QUANTIDADE' ? qtd : fat;
          if (vendas > 0 || valorBruto > 0) {
            observacoes.push(valorBruto);
          } else if (dia.funciona === true && dia.diaCoberto) {
            observacoes.push(0);
          }
        }
      }

      const sorted = numericSort(observacoes);
      const nObservacoes = sorted.length;

      let situacao: PadraoDiaSemanaItem['situacao'];
      if (diasDoDia.length > 0 && ocorrenciasSemFuncionamento === diasDoDia.length) {
        situacao = 'NAO_OPERACIONAL';
      } else if (ocorrenciasOperacionais > 0 && ocorrenciasCobertas === ocorrenciasOperacionais) {
        situacao = 'OPERACIONAL_COBERTO';
      } else if (nObservacoes > 0 || ocorrenciasCobertas > 0) {
        situacao = 'COBERTURA_PARCIAL';
      } else {
        situacao = 'SEM_DADOS';
      }

      return {
        diaSemana,
        nomeCurto,
        nomeCompleto,
        ocorrenciasNoPeriodo: diasDoDia.length,
        ocorrenciasOperacionais,
        ocorrenciasCobertas,
        ocorrenciasSemFuncionamento,
        nObservacoes,
        total:
          nObservacoes > 0 && variavel !== 'PRECO_EFETIVO' ? roundTo(sumSimple(sorted), 4) : null,
        media: nObservacoes > 0 ? roundTo(mean(sorted), 4) : null,
        mediana: nObservacoes > 0 ? roundTo(medianSorted(sorted), 4) : null,
        minimo: nObservacoes > 0 ? roundTo(minSorted(sorted), 4) : null,
        maximo: nObservacoes > 0 ? roundTo(maxSorted(sorted), 4) : null,
        situacao,
      };
    });
  }

  private construirPadraoMensal(params: {
    bucketsMensais: BucketCalendario[];
    produtosAlvo: ProdutoBaseAnalise[];
    acumuladosPorProduto: Map<string, Map<string, AcumuladoProdutoBucket>>;
    variavel: VariavelAnalise;
  }): PadraoMensalItem[] {
    const { bucketsMensais, produtosAlvo, acumuladosPorProduto, variavel } = params;

    return bucketsMensais.map((bucket) => {
      let qtd = 0;
      let fat = 0;
      let vendas = 0;

      for (const prod of produtosAlvo) {
        const ac = acumuladosPorProduto.get(prod.id)?.get(bucket.bucketChave);
        if (ac) {
          qtd = roundTo(qtd + ac.quantidade, 3);
          fat = roundTo(fat + ac.faturamento, 2);
          vendas += ac.vendasDistintas;
        }
      }

      const rotulo = formatarRotuloBucketAnalise(bucket.periodoInicio, bucket.periodoFim, 'MONTH');
      const completo =
        bucket.diasFuturos === 0 &&
        bucket.diasSemProgramacao === 0 &&
        bucket.diasFuncionamento > 0 &&
        bucket.diasFuncionamentoCobertos === bucket.diasFuncionamento;

      if (variavel === 'PRECO_EFETIVO') {
        const valor = qtd > 0 ? roundTo(fat / qtd, 4) : null;
        return {
          mesChave: bucket.bucketChave,
          rotulo,
          diasFuncionamento: bucket.diasFuncionamento,
          diasFuncionamentoCobertos: bucket.diasFuncionamentoCobertos,
          diasSemProgramacao: bucket.diasSemProgramacao,
          valor,
          status:
            valor !== null ? (completo ? 'COBERTO' : 'INCOMPLETO_COM_DADOS') : 'SEM_VENDA_PRECO',
          incluidoComoCompleto: valor !== null && completo,
        };
      }

      const bruto = variavel === 'QUANTIDADE' ? qtd : fat;
      const temDados = vendas > 0 || bruto > 0;
      let status: StatusPontoSerieAnalitica;
      let valor: number | null;

      if (temDados) {
        valor = bruto;
        status = completo ? 'COBERTO' : 'INCOMPLETO_COM_DADOS';
      } else if (completo) {
        valor = 0;
        status = 'COBERTO_ZERO';
      } else if (bucket.diasNoBucket === bucket.diasFechados && bucket.diasFechados > 0) {
        valor = null;
        status = 'NAO_OPERACIONAL';
      } else if (bucket.diasNoBucket === bucket.diasFuturos && bucket.diasFuturos > 0) {
        valor = null;
        status = 'FUTURO';
      } else {
        valor = null;
        status = 'SEM_COBERTURA';
      }

      return {
        mesChave: bucket.bucketChave,
        rotulo,
        diasFuncionamento: bucket.diasFuncionamento,
        diasFuncionamentoCobertos: bucket.diasFuncionamentoCobertos,
        diasSemProgramacao: bucket.diasSemProgramacao,
        valor,
        status,
        incluidoComoCompleto: completo,
      };
    });
  }

  private avaliarCoberturaGeral(base: BaseAnaliseEstatistica): CoberturaAnaliseResumo {
    let diasAteHoje = 0;
    let diasFuncionamento = 0;
    let diasFuncionamentoCobertos = 0;
    let diasSemFuncionamento = 0;
    let diasSemProgramacao = 0;
    let diasSemCobertura = 0;

    // Agrupa por ano civil para verificar ciclos anuais completos comparáveis (Regra 22)
    const mesesPorAno = new Map<string, Set<string>>();
    const mesesCompletosPorAno = new Map<string, Set<string>>();

    for (const d of base.diasCalendario) {
      if (d.noFuturo) {
        continue;
      }
      diasAteHoje += 1;
      const ano = d.dataDia.slice(0, 4);
      const mes = d.dataDia.slice(0, 7);

      if (!mesesPorAno.has(ano)) {
        mesesPorAno.set(ano, new Set());
        mesesCompletosPorAno.set(ano, new Set());
      }
      mesesPorAno.get(ano)!.add(mes);

      if (d.funciona === null) {
        diasSemProgramacao += 1;
        diasSemCobertura += 1;
      } else if (d.funciona) {
        diasFuncionamento += 1;
        if (d.diaCoberto) {
          diasFuncionamentoCobertos += 1;
        } else {
          diasSemCobertura += 1;
        }
      } else {
        diasSemFuncionamento += 1;
      }
    }

    // Verifica por mês dentro do intervalo se todos os dias operacionais daquele mês estão cobertos e o mês tem 28+ dias no filtro
    const bucketsMensais = agruparCalendarioEmBuckets(base.diasCalendario, 'MONTH');
    for (const bm of bucketsMensais) {
      const ano = bm.bucketChave.slice(0, 4);
      const mes = bm.bucketChave;
      const [anoNum, mesNum] = mes.split('-').map(Number);
      const diasNoMesCalendario = new Date(Date.UTC(anoNum, mesNum, 0)).getUTCDate();
      const mesInteiroCoberto =
        bm.diasNoBucket === diasNoMesCalendario &&
        bm.diasFuturos === 0 &&
        bm.diasSemProgramacao === 0 &&
        bm.diasFuncionamento > 0 &&
        bm.diasFuncionamentoCobertos === bm.diasFuncionamento;
      if (mesInteiroCoberto) {
        mesesCompletosPorAno.get(ano)?.add(mes);
      }
    }

    let ciclosAnuaisCompletos = 0;
    for (const mesesCompletos of mesesCompletosPorAno.values()) {
      if (mesesCompletos.size === 12) {
        ciclosAnuaisCompletos += 1;
      }
    }

    const lotesCompletosNoPeriodo = base.lotesHistoricos.filter((l) => l.historicoCompleto).length;
    const lotesIncompletosNoPeriodo = base.lotesHistoricos.filter(
      (l) => !l.historicoCompleto,
    ).length;

    const temCoberturaCompleta =
      diasAteHoje > 0 &&
      diasSemProgramacao === 0 &&
      diasSemCobertura === 0 &&
      (diasFuncionamento > 0 || diasFuncionamentoCobertos > 0);

    const temCoberturaParcial =
      !temCoberturaCompleta &&
      (diasFuncionamentoCobertos > 0 || base.resumoVendas.vendasValidasPeriodo > 0);

    return {
      diasNoPeriodo: base.diasCalendario.length,
      diasAteHoje,
      diasFuncionamento,
      diasFuncionamentoCobertos,
      diasSemFuncionamento,
      diasSemProgramacao,
      diasSemCobertura,
      coberturaManualDesde: base.periodo.coberturaManualDesde,
      lotesCompletosNoPeriodo,
      lotesIncompletosNoPeriodo,
      temCoberturaCompleta,
      temCoberturaParcial,
      ciclosAnuaisCompletos,
    };
  }

  private construirAvisos(
    base: BaseAnaliseEstatistica,
    filtro: FiltroAnaliseEstatistica,
    cobertura: CoberturaAnaliseResumo,
    possuiUnidadesIncompativeis: boolean,
    grupos: GrupoAnaliseCompativel[],
  ): string[] {
    const avisos: string[] = [];

    if (base.produtos.length === 0) {
      avisos.push('Nenhum produto corresponde aos filtros de categoria e seleção informados.');
      return avisos;
    }

    if (possuiUnidadesIncompativeis && filtro.variavel !== 'FATURAMENTO') {
      avisos.push(
        `Os produtos selecionados utilizam unidades diferentes (${Array.from(new Set(base.produtos.map((p) => p.unidadeMedida))).join(', ')}). As análises permanecem em blocos separados sem somar unidades incompatíveis.`,
      );
    }

    if (cobertura.diasSemProgramacao > 0) {
      avisos.push(
        `${cobertura.diasSemProgramacao} dia(s) do intervalo não possuem programação habitual de funcionamento configurada e não foram tratados como zero.`,
      );
    }

    if (cobertura.diasSemCobertura > 0) {
      avisos.push(
        `${cobertura.diasSemCobertura} dia(s) até hoje estão sem cobertura confirmada (registro manual declarado ou lote histórico completo). Ausência de registro nesses dias permanece como dado ausente.`,
      );
    }

    if (cobertura.lotesIncompletosNoPeriodo > 0) {
      avisos.push(
        `Há ${cobertura.lotesIncompletosNoPeriodo} lote(s) histórico(s) marcado(s) como incompleto(s) no período; dias sem vendas dentro desses lotes não recebem zero.`,
      );
    }

    if (filtro.variavel === 'PRECO_EFETIVO') {
      avisos.push(
        'No preço efetivo praticado, períodos sem venda não geram observação igual a zero e produtos diferentes mantêm séries próprias.',
      );
    }

    const totalExcluidosIncompletos = grupos.reduce(
      (acc, g) => acc + g.seriePrincipal.periodosIncompletosExcluidos,
      0,
    );
    if (totalExcluidosIncompletos > 0) {
      avisos.push(
        'Intervalos semanais/mensais com cobertura apenas parcial foram sinalizados no gráfico e excluídos das medidas descritivas para evitar distorção por dias não cobertos.',
      );
    }

    if (base.resumoVendas.vendasCanceladasPeriodo > 0) {
      avisos.push(
        `${base.resumoVendas.vendasCanceladasPeriodo} venda(s) cancelada(s) no intervalo foram excluídas das análises de demanda, faturamento e preço.`,
      );
    }

    return avisos;
  }
}
