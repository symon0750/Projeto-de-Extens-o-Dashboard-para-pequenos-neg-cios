import { describe, expect, it } from 'vitest';
import {
  calcularDiasInclusivos,
  formatarRotuloBucketTemporal,
  obterIntervaloPresetDashboard,
  ordenarRankingProdutos,
  periodoDashboardSchema,
  resolverGranularidadeTemporal,
  type ProdutoRankingDashboard,
} from '@/modules/dashboard/model/dashboard.types';

describe('dashboard.types — regras de período, granularidade e unidades (MOD-005)', () => {
  it('calcula o período padrão dos últimos 30 dias corridos no fuso America/Fortaleza', () => {
    const referencia = new Date('2026-12-10T15:00:00Z'); // 12:00 em Fortaleza
    const intervalo30 = obterIntervaloPresetDashboard('ULTIMOS_30_DIAS', referencia);
    expect(intervalo30).toEqual({
      dataInicio: '2026-11-11',
      dataFim: '2026-12-10',
    });
    expect(calcularDiasInclusivos(intervalo30.dataInicio, intervalo30.dataFim)).toBe(30);

    const intervalo7 = obterIntervaloPresetDashboard('ULTIMOS_7_DIAS', referencia);
    expect(intervalo7).toEqual({
      dataInicio: '2026-12-04',
      dataFim: '2026-12-10',
    });
    expect(calcularDiasInclusivos(intervalo7.dataInicio, intervalo7.dataFim)).toBe(7);

    expect(obterIntervaloPresetDashboard('MES_ATUAL', referencia)).toEqual({
      dataInicio: '2026-12-01',
      dataFim: '2026-12-10',
    });

    expect(obterIntervaloPresetDashboard('MES_ANTERIOR', referencia)).toEqual({
      dataInicio: '2026-11-01',
      dataFim: '2026-11-30',
    });
  });

  it('rejeita intervalo com data inicial posterior à data final', () => {
    const parsed = periodoDashboardSchema.safeParse({
      dataInicio: '2026-12-15',
      dataFim: '2026-12-10',
    });
    expect(parsed.success).toBe(false);
  });

  it('resolve granularidade automática preservando legibilidade (DAY / WEEK / MONTH)', () => {
    expect(resolverGranularidadeTemporal('2026-11-11', '2026-12-10', 'AUTO')).toBe('DAY');
    expect(resolverGranularidadeTemporal('2026-09-01', '2026-12-10', 'AUTO')).toBe('WEEK');
    expect(resolverGranularidadeTemporal('2026-01-01', '2026-12-10', 'AUTO')).toBe('MONTH');
    expect(resolverGranularidadeTemporal('2026-11-11', '2026-12-10', 'WEEK')).toBe('WEEK');
  });

  it('nunca mistura unidades incompatíveis ao ordenar ranking por quantidade', () => {
    const itens: ProdutoRankingDashboard[] = [
      {
        produtoId: '1',
        codigoReferencia: 'PRD-0001',
        nome: 'Arroz Branco',
        categoriaId: null,
        categoriaNome: 'Grãos',
        unidadeMedida: 'kg',
        ativo: true,
        quantidadeVendida: 25.5,
        faturamento: 140,
        frequenciaVendas: 8,
      },
      {
        produtoId: '2',
        codigoReferencia: 'PRD-0002',
        nome: 'Refrigerante Lata',
        categoriaId: null,
        categoriaNome: 'Bebidas',
        unidadeMedida: 'un',
        ativo: true,
        quantidadeVendida: 50,
        faturamento: 250,
        frequenciaVendas: 20,
      },
      {
        produtoId: '3',
        codigoReferencia: 'PRD-0003',
        nome: 'Feijão Carioca',
        categoriaId: null,
        categoriaNome: 'Grãos',
        unidadeMedida: 'kg',
        ativo: true,
        quantidadeVendida: 12,
        faturamento: 180,
        frequenciaVendas: 10,
      },
    ];

    const apenasKg = ordenarRankingProdutos(itens, 'QUANTIDADE', 'kg');
    expect(apenasKg.map((p) => p.nome)).toEqual(['Arroz Branco', 'Feijão Carioca']);

    const porFaturamento = ordenarRankingProdutos(itens, 'FATURAMENTO');
    expect(porFaturamento.map((p) => p.nome)).toEqual([
      'Refrigerante Lata',
      'Feijão Carioca',
      'Arroz Branco',
    ]);

    const porFrequencia = ordenarRankingProdutos(itens, 'FREQUENCIA');
    expect(porFrequencia.map((p) => p.nome)).toEqual([
      'Refrigerante Lata',
      'Feijão Carioca',
      'Arroz Branco',
    ]);
  });

  it('formata rótulos de dia, semana e mês corretamente', () => {
    expect(
      formatarRotuloBucketTemporal(
        { periodoInicio: '2026-12-05', periodoFim: '2026-12-05' },
        'DAY',
      ),
    ).toBe('05/12');
    expect(
      formatarRotuloBucketTemporal(
        { periodoInicio: '2026-12-01', periodoFim: '2026-12-07' },
        'WEEK',
      ),
    ).toBe('01/12–07/12');
    expect(
      formatarRotuloBucketTemporal(
        { periodoInicio: '2026-11-01', periodoFim: '2026-11-30' },
        'MONTH',
      ),
    ).toBe('nov/2026');
  });
});
