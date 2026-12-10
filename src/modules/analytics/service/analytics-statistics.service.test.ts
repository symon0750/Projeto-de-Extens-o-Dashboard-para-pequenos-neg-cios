import { describe, expect, it } from 'vitest';
import { AnalyticsStatisticsService } from '@/modules/analytics/service/analytics-statistics.service';

describe('AnalyticsStatisticsService', () => {
  const service = new AnalyticsStatisticsService();

  it('calcula medidas descritivas exatas com variância populacional, DP populacional, R-7 e CV para conjunto conhecido', () => {
    // Conjunto clássico: [2, 4, 4, 4, 5, 5, 7, 9]
    // Média = 5; Variância populacional = 32 / 8 = 4; DP populacional = 2; CV = 2/5 * 100 = 40%
    // R-7: Q1 = 4, Q2 = 4.5, Q3 = 5.5, IIQ = 1.5
    const res = service.calcularMedidasDescritivas([9, 2, 5, 4, 4, 7, 4, 5], 'QUANTIDADE', 'un');

    expect(res.n).toBe(8);
    expect(res.soma).toBe(40);
    expect(res.media).toBe(5);
    expect(res.mediana).toBe(4.5);
    expect(res.minimo).toBe(2);
    expect(res.maximo).toBe(9);
    expect(res.amplitude).toBe(7);
    expect(res.varianciaPopulacional).toBe(4);
    expect(res.desvioPadraoPopulacional).toBe(2);
    expect(res.coeficienteVariacao).toEqual({
      disponivel: true,
      valorPercentual: 40,
      motivoIndisponibilidade: null,
    });
    expect(res.quartisR7).toEqual({
      q1: 4,
      q2: 4.5,
      q3: 5.5,
      iiq: 1.5,
    });
    expect(res.moda).toEqual({
      tipo: 'UNICA',
      valores: [4],
      frequenciaMaxima: 3,
      motivo: null,
    });
  });

  it('valida interpolação linear R-7 para quartis com n = 4', () => {
    // [10, 20, 30, 40]: h(0.25) = 3*0.25 = 0.75 -> 17.5; h(0.5) = 1.5 -> 25; h(0.75) = 2.25 -> 32.5
    const res = service.calcularMedidasDescritivas([40, 10, 30, 20], 'FATURAMENTO', null);
    expect(res.quartisR7).toEqual({
      q1: 17.5,
      q2: 25,
      q3: 32.5,
      iiq: 15,
    });
    expect(res.moda.tipo).toBe('INEXISTENTE');
  });

  it('preserva múltiplas modas sem escolher arbitrariamente um único valor', () => {
    const res = service.calcularMedidasDescritivas([10, 20, 10, 30, 20], 'QUANTIDADE', 'un');
    expect(res.moda.tipo).toBe('MULTIPLA');
    expect(res.moda.valores).toEqual([10, 20]);
    expect(res.moda.frequenciaMaxima).toBe(2);
  });

  it('retorna CV indisponível quando a média é zero (sem divisão por zero) ou n < 2', () => {
    const zeros = service.calcularMedidasDescritivas([0, 0, 0, 0], 'FATURAMENTO', null);
    expect(zeros.media).toBe(0);
    expect(zeros.varianciaPopulacional).toBe(0);
    expect(zeros.desvioPadraoPopulacional).toBe(0);
    expect(zeros.coeficienteVariacao.disponivel).toBe(false);
    expect(zeros.coeficienteVariacao.valorPercentual).toBeNull();
    expect(zeros.coeficienteVariacao.motivoIndisponibilidade).toMatch(/zero/i);

    const unico = service.calcularMedidasDescritivas([25], 'FATURAMENTO', null);
    expect(unico.n).toBe(1);
    expect(unico.coeficienteVariacao.disponivel).toBe(false);
    expect(unico.coeficienteVariacao.motivoIndisponibilidade).toMatch(/2 observações/i);
  });

  it('não calcula soma aditiva para preço efetivo praticado', () => {
    const res = service.calcularMedidasDescritivas([10, 12, 10], 'PRECO_EFETIVO', 'kg');
    expect(res.soma).toBeNull();
    expect(res.media).toBeCloseTo(10.6667, 4);
  });

  it('aplica critérios de adequação do histograma (n >= 6 e amplitude > 0) preservando soma das frequências', () => {
    const insuficiente = service.construirHistograma([1, 2, 3, 4, 5], 'QUANTIDADE', 'un');
    expect(insuficiente.adequado).toBe(false);
    expect(insuficiente.bins).toEqual([]);

    const constante = service.construirHistograma([5, 5, 5, 5, 5, 5], 'QUANTIDADE', 'un');
    expect(constante.adequado).toBe(false);

    const dados = [2, 4, 4, 4, 5, 5, 7, 9, 10, 12];
    const hist = service.construirHistograma(dados, 'QUANTIDADE', 'un');
    expect(hist.adequado).toBe(true);
    expect(hist.n).toBe(dados.length);
    expect(hist.bins.length).toBeGreaterThanOrEqual(4);
    const totalFreq = hist.bins.reduce((acc, b) => acc + b.frequencia, 0);
    expect(totalFreq).toBe(dados.length);
  });

  it('constrói box plot apenas para n >= 5 e sinaliza atípicos sem removê-los dos extremos', () => {
    const insuficiente = service.construirBoxPlot([10, 20, 30, 40]);
    expect(insuficiente.adequado).toBe(false);

    const dadosComAtipico = [10, 11, 12, 13, 14, 15, 50];
    const box = service.construirBoxPlot(dadosComAtipico);
    expect(box.adequado).toBe(true);
    expect(box.minimo).toBe(10);
    expect(box.maximo).toBe(50); // Extremo real preservado!
    expect(box.outliersSuperiores).toEqual([50]);
  });
});
