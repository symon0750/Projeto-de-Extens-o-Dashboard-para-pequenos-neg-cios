import {
  maxSorted,
  mean,
  medianSorted,
  minSorted,
  numericSort,
  quantileSorted,
  standardDeviation,
  sumSimple,
  variance,
} from 'simple-statistics';
import {
  formatarValorVariavelAnalise,
  type BoxPlotResultado,
  type HistogramaBin,
  type HistogramaResultado,
  type MedidasDescritivas,
  type ResultadoModa,
  type VariavelAnalise,
} from '@/modules/analytics/model/analytics.types';
import type { UnidadeMedida } from '@/modules/products/model/product.types';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function resolveComparisonPrecision(
  variavel: VariavelAnalise,
  unidadeProduto: UnidadeMedida | null,
): number {
  if (variavel === 'FATURAMENTO' || variavel === 'PRECO_EFETIVO') {
    return 2;
  }
  return unidadeProduto === 'un' ? 0 : 3;
}

export class AnalyticsStatisticsService {
  calcularMedidasDescritivas(
    valoresBrutos: ReadonlyArray<number>,
    variavel: VariavelAnalise,
    unidadeProduto: UnidadeMedida | null,
  ): MedidasDescritivas {
    const valores = valoresBrutos.filter((v) => Number.isFinite(v));
    const n = valores.length;

    if (n === 0) {
      return {
        n: 0,
        soma: null,
        media: null,
        mediana: null,
        moda: {
          tipo: 'INEXISTENTE',
          valores: [],
          frequenciaMaxima: 0,
          motivo: 'Sem observações válidas para calcular a moda.',
        },
        minimo: null,
        maximo: null,
        amplitude: null,
        varianciaPopulacional: null,
        desvioPadraoPopulacional: null,
        coeficienteVariacao: {
          disponivel: false,
          valorPercentual: null,
          motivoIndisponibilidade: 'Sem observações válidas no recorte selecionado.',
        },
        quartisR7: null,
      };
    }

    const sorted = numericSort(valores);
    const media = mean(sorted);
    const mediana = medianSorted(sorted);
    const minimo = minSorted(sorted);
    const maximo = maxSorted(sorted);
    const amplitude = maximo - minimo;
    const varianciaPopulacional = variance(sorted);
    const desvioPadraoPopulacional = standardDeviation(sorted);

    // Quartis pelo método R-7 (interpolação linear: índice (n - 1) * p)
    const q1 = quantileSorted(sorted, 0.25);
    const q2 = quantileSorted(sorted, 0.5);
    const q3 = quantileSorted(sorted, 0.75);
    const iiq = q3 - q1;

    // Preço efetivo não é aditivo: soma não se aplica a preços unitários
    const soma = variavel === 'PRECO_EFETIVO' ? null : sumSimple(sorted);

    // Coeficiente de variação populacional (DP / média * 100), evitando divisão por zero
    let coeficienteVariacao: MedidasDescritivas['coeficienteVariacao'];
    if (n < 2) {
      coeficienteVariacao = {
        disponivel: false,
        valorPercentual: null,
        motivoIndisponibilidade:
          'Necessárias ao menos 2 observações para medir dispersão relativa (com n = 1, não há variação entre períodos).',
      };
    } else if (!Number.isFinite(media) || media <= 0) {
      coeficienteVariacao = {
        disponivel: false,
        valorPercentual: null,
        motivoIndisponibilidade:
          'Indisponível porque a média das observações é igual a zero (evita divisão por zero).',
      };
    } else {
      coeficienteVariacao = {
        disponivel: true,
        valorPercentual: roundTo((desvioPadraoPopulacional / media) * 100, 2),
        motivoIndisponibilidade: null,
      };
    }

    const moda = this.calcularModa(sorted, variavel, unidadeProduto);

    return {
      n,
      soma: soma === null ? null : roundTo(soma, 4),
      media: roundTo(media, 4),
      mediana: roundTo(mediana, 4),
      moda,
      minimo: roundTo(minimo, 4),
      maximo: roundTo(maximo, 4),
      amplitude: roundTo(amplitude, 4),
      varianciaPopulacional: roundTo(varianciaPopulacional, 6),
      desvioPadraoPopulacional: roundTo(desvioPadraoPopulacional, 4),
      coeficienteVariacao,
      quartisR7: {
        q1: roundTo(q1, 4),
        q2: roundTo(q2, 4),
        q3: roundTo(q3, 4),
        iiq: roundTo(iiq, 4),
      },
    };
  }

  calcularModa(
    sorted: ReadonlyArray<number>,
    variavel: VariavelAnalise,
    unidadeProduto: UnidadeMedida | null,
  ): ResultadoModa {
    const n = sorted.length;
    if (n === 0) {
      return {
        tipo: 'INEXISTENTE',
        valores: [],
        frequenciaMaxima: 0,
        motivo: 'Sem observações disponíveis.',
      };
    }

    const precisao = resolveComparisonPrecision(variavel, unidadeProduto);
    const freqMap = new Map<number, number>();

    for (const raw of sorted) {
      const chave = roundTo(raw, precisao);
      freqMap.set(chave, (freqMap.get(chave) ?? 0) + 1);
    }

    let maxFreq = 0;
    for (const freq of freqMap.values()) {
      if (freq > maxFreq) {
        maxFreq = freq;
      }
    }

    if (maxFreq <= 1) {
      return {
        tipo: 'INEXISTENTE',
        valores: [],
        frequenciaMaxima: maxFreq,
        motivo:
          n === 1
            ? 'Apenas 1 observação disponível.'
            : 'Todos os valores observados ocorreram uma única vez (conjunto amodal).',
      };
    }

    const valoresModais = Array.from(freqMap.entries())
      .filter(([, freq]) => freq === maxFreq)
      .map(([val]) => val)
      .sort((a, b) => a - b);

    if (valoresModais.length === 1) {
      return {
        tipo: 'UNICA',
        valores: valoresModais,
        frequenciaMaxima: maxFreq,
        motivo: null,
      };
    }

    const todosEmpatados = valoresModais.length === freqMap.size;
    return {
      tipo: 'MULTIPLA',
      valores: valoresModais,
      frequenciaMaxima: maxFreq,
      motivo: todosEmpatados
        ? `Todos os ${valoresModais.length} valores distintos repetiram-se exatamente ${maxFreq} vez(es).`
        : `${valoresModais.length} valores empataram com a maior frequência (${maxFreq} ocorrências cada).`,
    };
  }

  construirHistograma(
    valoresBrutos: ReadonlyArray<number>,
    variavel: VariavelAnalise,
    unidadeProduto: UnidadeMedida | null,
  ): HistogramaResultado {
    const valores = valoresBrutos.filter((v) => Number.isFinite(v));
    const n = valores.length;

    if (n < 6) {
      return {
        adequado: false,
        motivoInadequacao: `Histograma exige ao menos 6 observações válidas para distribuir frequências sem distorção (atual: n = ${n}).`,
        n,
        criterioUtilizado: 'Regra de Sturges com mínimo de n ≥ 6 e amplitude > 0',
        bins: [],
      };
    }

    const sorted = numericSort(valores);
    const min = minSorted(sorted);
    const max = maxSorted(sorted);
    const amplitude = max - min;

    if (amplitude <= 0) {
      return {
        adequado: false,
        motivoInadequacao:
          'Todas as observações válidas possuem exatamente o mesmo valor (amplitude = 0); não há variação para dividir em faixas.',
        n,
        criterioUtilizado: 'Regra de Sturges com mínimo de n ≥ 6 e amplitude > 0',
        bins: [],
      };
    }

    const precisao = resolveComparisonPrecision(variavel, unidadeProduto);
    const distinctCount = new Set(sorted.map((v) => roundTo(v, precisao))).size;
    if (distinctCount < 2) {
      return {
        adequado: false,
        motivoInadequacao: 'Há menos de 2 valores distintos para agrupar em intervalos.',
        n,
        criterioUtilizado: 'Regra de Sturges com mínimo de n ≥ 6 e amplitude > 0',
        bins: [],
      };
    }

    const todosInteiros = sorted.every((v) => Number.isInteger(v));
    let k = Math.min(10, Math.max(4, Math.ceil(Math.log2(n) + 1)));
    let criterioUtilizado = `Regra de Sturges (${k} faixas de igual amplitude)`;

    if (todosInteiros && amplitude < 4) {
      k = Math.max(2, Math.round(amplitude));
      criterioUtilizado = `Faixas unitárias (${k} intervalos para amplitude inteira reduzida)`;
    }

    const largura = amplitude / k;
    const counts = new Array<number>(k).fill(0);

    for (const val of sorted) {
      let idx = Math.floor((val - min) / largura);
      if (idx >= k) {
        idx = k - 1;
      }
      if (idx < 0) {
        idx = 0;
      }
      counts[idx] += 1;
    }

    const bins: HistogramaBin[] = [];
    for (let i = 0; i < k; i++) {
      const inicio = roundTo(min + i * largura, 4);
      const fim = i === k - 1 ? roundTo(max, 4) : roundTo(min + (i + 1) * largura, 4);
      const incluiLimiteSuperior = i === k - 1;
      const inicioFmt = formatarValorVariavelAnalise(inicio, variavel, unidadeProduto);
      const fimFmt = formatarValorVariavelAnalise(fim, variavel, unidadeProduto);
      const rotulo = incluiLimiteSuperior
        ? `[${inicioFmt} ; ${fimFmt}]`
        : `[${inicioFmt} ; ${fimFmt})`;
      const frequencia = counts[i];
      bins.push({
        inicio,
        fim,
        incluiLimiteSuperior,
        rotulo,
        frequencia,
        percentual: roundTo((frequencia / n) * 100, 2),
      });
    }

    return {
      adequado: true,
      motivoInadequacao: null,
      n,
      criterioUtilizado,
      bins,
    };
  }

  construirBoxPlot(valoresBrutos: ReadonlyArray<number>): BoxPlotResultado {
    const valores = valoresBrutos.filter((v) => Number.isFinite(v));
    const n = valores.length;
    const criterioUtilizado =
      'Mínimo de n ≥ 5 observações e amplitude > 0; quartis R-7 e extremos reais sem remoção automática de atípicos';

    if (n < 5) {
      return {
        adequado: false,
        motivoInadequacao: `Diagrama de caixa exige ao menos 5 observações válidas para representar quartis e extremos sem redundância (atual: n = ${n}).`,
        n,
        criterioUtilizado,
        minimo: null,
        q1: null,
        mediana: null,
        q3: null,
        maximo: null,
        iiq: null,
        limiteInferiorTukey: null,
        limiteSuperiorTukey: null,
        outliersInferiores: [],
        outliersSuperiores: [],
      };
    }

    const sorted = numericSort(valores);
    const minimo = minSorted(sorted);
    const maximo = maxSorted(sorted);

    if (maximo - minimo <= 0) {
      return {
        adequado: false,
        motivoInadequacao:
          'Todas as observações possuem o mesmo valor (amplitude = 0); consulte os valores nas medidas descritivas.',
        n,
        criterioUtilizado,
        minimo: null,
        q1: null,
        mediana: null,
        q3: null,
        maximo: null,
        iiq: null,
        limiteInferiorTukey: null,
        limiteSuperiorTukey: null,
        outliersInferiores: [],
        outliersSuperiores: [],
      };
    }

    const q1 = quantileSorted(sorted, 0.25);
    const mediana = quantileSorted(sorted, 0.5);
    const q3 = quantileSorted(sorted, 0.75);
    const iiq = q3 - q1;
    const limiteInferiorTukey = q1 - 1.5 * iiq;
    const limiteSuperiorTukey = q3 + 1.5 * iiq;

    // Regra 20: valores atípicos são apenas sinalizados, nunca removidos automaticamente
    const outliersInferiores = sorted
      .filter((v) => v < limiteInferiorTukey)
      .map((v) => roundTo(v, 4));
    const outliersSuperiores = sorted
      .filter((v) => v > limiteSuperiorTukey)
      .map((v) => roundTo(v, 4));

    return {
      adequado: true,
      motivoInadequacao: null,
      n,
      criterioUtilizado,
      minimo: roundTo(minimo, 4),
      q1: roundTo(q1, 4),
      mediana: roundTo(mediana, 4),
      q3: roundTo(q3, 4),
      maximo: roundTo(maximo, 4),
      iiq: roundTo(iiq, 4),
      limiteInferiorTukey: roundTo(limiteInferiorTukey, 4),
      limiteSuperiorTukey: roundTo(limiteSuperiorTukey, 4),
      outliersInferiores,
      outliersSuperiores,
    };
  }
}
