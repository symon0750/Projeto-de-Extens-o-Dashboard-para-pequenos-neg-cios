import { describe, expect, it } from 'vitest';
import type {
  BaseAnaliseEstatistica,
  DiaCalendarioAnalise,
  FiltroAnaliseEstatistica,
} from '@/modules/analytics/model/analytics.types';
import { AnalyticsSeriesService } from '@/modules/analytics/service/analytics-series.service';
import { AnalyticsStatisticsService } from '@/modules/analytics/service/analytics-statistics.service';

function gerarDias(
  inicio: string,
  fim: string,
  opts: {
    diasFechados?: number[]; // 0=Dom..6=Sab
    cobertoDe?: string;
    cobertoAte?: string;
    semProgramacaoDias?: string[];
  } = {},
): DiaCalendarioAnalise[] {
  const result: DiaCalendarioAnalise[] = [];
  const [y1, m1, d1] = inicio.split('-').map(Number);
  const [y2, m2, d2] = fim.split('-').map(Number);
  const cur = new Date(Date.UTC(y1, m1 - 1, d1));
  const end = new Date(Date.UTC(y2, m2 - 1, d2));

  while (cur <= end) {
    const iso = cur.toISOString().slice(0, 10);
    const dow = cur.getUTCDay();
    const semProg = opts.semProgramacaoDias?.includes(iso) ?? false;
    const funciona = semProg ? null : !(opts.diasFechados ?? []).includes(dow);
    const coberto =
      Boolean(opts.cobertoDe && opts.cobertoAte) &&
      iso >= opts.cobertoDe! &&
      iso <= opts.cobertoAte!;

    result.push({
      dataDia: iso,
      diaSemana: dow,
      noFuturo: false,
      funciona,
      cobertoManual: coberto,
      cobertoImport: false,
      diaCoberto: coberto,
    });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return result;
}

describe('AnalyticsSeriesService', () => {
  const stats = new AnalyticsStatisticsService();
  const seriesService = new AnalyticsSeriesService(stats);

  it('distingue zero confirmado, dia não operacional e sem cobertura, e segmenta unidades incompatíveis', () => {
    // 2026-11-02 (seg) a 2026-11-08 (dom):
    // Domingo (2026-11-08) é fechado (não operacional)
    // 2026-11-02 e 2026-11-03 estão SEM cobertura; 2026-11-04..2026-11-08 estão cobertos
    const dias = gerarDias('2026-11-02', '2026-11-08', {
      diasFechados: [0],
      cobertoDe: '2026-11-04',
      cobertoAte: '2026-11-08',
    });

    const base: BaseAnaliseEstatistica = {
      periodo: {
        dataInicio: '2026-11-02',
        dataFim: '2026-11-08',
        hojeFortaleza: '2026-11-10',
        fusoHorario: 'America/Fortaleza',
        moeda: 'BRL',
        coberturaManualDesde: '2026-11-04',
      },
      resumoVendas: {
        vendasValidasPeriodo: 2,
        vendasValidasRecorte: 2,
        vendasManuaisRecorte: 2,
        vendasImportadasRecorte: 0,
        vendasCanceladasPeriodo: 1,
      },
      produtos: [
        {
          id: 'p-un',
          codigoReferencia: 'PRD-0001',
          nome: 'Suco 1L',
          categoriaId: 'c1',
          categoriaNome: 'Bebidas',
          unidadeMedida: 'un',
          ativo: true,
        },
        {
          id: 'p-kg',
          codigoReferencia: 'PRD-0002',
          nome: 'Queijo Coalho',
          categoriaId: 'c2',
          categoriaNome: 'Laticínios',
          unidadeMedida: 'kg',
          ativo: true,
        },
      ],
      diasCalendario: dias,
      agregadosDiarios: [
        // 2026-11-04: Suco 4 un (R$ 40) e Queijo 1.5 kg (R$ 60)
        {
          dataDia: '2026-11-04',
          produtoId: 'p-un',
          quantidade: 4,
          faturamento: 40,
          vendasDistintas: 1,
          itensCount: 1,
        },
        {
          dataDia: '2026-11-04',
          produtoId: 'p-kg',
          quantidade: 1.5,
          faturamento: 60,
          vendasDistintas: 1,
          itensCount: 1,
        },
        // 2026-11-06: Suco 6 un (R$ 54)
        {
          dataDia: '2026-11-06',
          produtoId: 'p-un',
          quantidade: 6,
          faturamento: 54,
          vendasDistintas: 1,
          itensCount: 1,
        },
      ],
      lotesHistoricos: [],
    };

    const filtroQtd: FiltroAnaliseEstatistica = {
      dataInicio: '2026-11-02',
      dataFim: '2026-11-08',
      modoSelecao: 'TODOS',
      categoriaFiltro: 'TODAS',
      produtoIds: [],
      variavel: 'QUANTIDADE',
      agrupamento: 'DAY',
    };

    const resQtd = seriesService.prepararAnalise(base, filtroQtd);
    expect(resQtd.possuiUnidadesIncompativeis).toBe(true);
    expect(resQtd.unidadesPresentes).toEqual(['kg', 'un']);
    expect(resQtd.grupos).toHaveLength(2); // Nunca soma kg + un!

    const grupoUn = resQtd.grupos.find((g) => g.unidadeExibicao === 'un')!;
    const porDiaUn = new Map(grupoUn.seriePrincipal.pontos.map((p) => [p.bucketChave, p]));
    expect(porDiaUn.get('2026-11-02')?.status).toBe('SEM_COBERTURA');
    expect(porDiaUn.get('2026-11-02')?.valor).toBeNull();
    expect(porDiaUn.get('2026-11-04')?.valor).toBe(4);
    expect(porDiaUn.get('2026-11-05')?.status).toBe('COBERTO_ZERO');
    expect(porDiaUn.get('2026-11-05')?.valor).toBe(0);
    expect(porDiaUn.get('2026-11-08')?.status).toBe('NAO_OPERACIONAL');
    expect(porDiaUn.get('2026-11-08')?.valor).toBeNull();

    // Dias observados válidos para Suco: 04 (4), 05 (0), 06 (6), 07 (0) -> n = 4, média = 2.5
    expect(grupoUn.seriePrincipal.medidas.n).toBe(4);
    expect(grupoUn.seriePrincipal.medidas.media).toBe(2.5);
    // Domingo é NAO_OPERACIONAL no padrão de dia da semana
    const dom = grupoUn.padraoDiaSemana.find((d) => d.diaSemana === 0);
    expect(dom?.situacao).toBe('NAO_OPERACIONAL');
    expect(dom?.nObservacoes).toBe(0);

    // Em FATURAMENTO, agrega monetariamente em 1 grupo BRL
    const resFat = seriesService.prepararAnalise(base, { ...filtroQtd, variavel: 'FATURAMENTO' });
    expect(resFat.grupos).toHaveLength(1);
    expect(resFat.grupos[0].unidadeExibicao).toBe('BRL');
    expect(resFat.grupos[0].seriePrincipal.medidas.soma).toBe(154); // 40 + 60 + 54
  });

  it('calcula preço efetivo ponderado pela quantidade e mantém períodos sem venda ausentes (nunca zero)', () => {
    const dias = gerarDias('2026-11-02', '2026-11-08', {
      diasFechados: [],
      cobertoDe: '2026-11-02',
      cobertoAte: '2026-11-08',
    });

    const base: BaseAnaliseEstatistica = {
      periodo: {
        dataInicio: '2026-11-02',
        dataFim: '2026-11-08',
        hojeFortaleza: '2026-11-10',
        fusoHorario: 'America/Fortaleza',
        moeda: 'BRL',
        coberturaManualDesde: '2026-11-02',
      },
      resumoVendas: {
        vendasValidasPeriodo: 2,
        vendasValidasRecorte: 2,
        vendasManuaisRecorte: 2,
        vendasImportadasRecorte: 0,
        vendasCanceladasPeriodo: 0,
      },
      produtos: [
        {
          id: 'p1',
          codigoReferencia: 'PRD-0001',
          nome: 'Café 500g',
          categoriaId: null,
          categoriaNome: 'Sem categoria',
          unidadeMedida: 'un',
          ativo: true,
        },
      ],
      diasCalendario: dias,
      agregadosDiarios: [
        // 2026-11-02: 2 un por R$ 18 (preço efetivo = 9,00)
        {
          dataDia: '2026-11-02',
          produtoId: 'p1',
          quantidade: 2,
          faturamento: 18,
          vendasDistintas: 1,
          itensCount: 1,
        },
        // 2026-11-04: 6 un por R$ 42 (preço efetivo = 7,00)
        {
          dataDia: '2026-11-04',
          produtoId: 'p1',
          quantidade: 6,
          faturamento: 42,
          vendasDistintas: 1,
          itensCount: 1,
        },
      ],
      lotesHistoricos: [],
    };

    const diario = seriesService.prepararAnalise(base, {
      dataInicio: '2026-11-02',
      dataFim: '2026-11-08',
      modoSelecao: 'UM',
      categoriaFiltro: 'TODAS',
      produtoIds: ['p1'],
      variavel: 'PRECO_EFETIVO',
      agrupamento: 'DAY',
    });

    const serieDia = diario.grupos[0].seriePrincipal;
    // Apenas os 2 dias com venda entram no cálculo de preço (0 não entra!)
    expect(serieDia.medidas.n).toBe(2);
    expect(serieDia.medidas.media).toBe(8);
    expect(serieDia.pontos.find((p) => p.bucketChave === '2026-11-03')?.status).toBe(
      'SEM_VENDA_PRECO',
    );
    expect(serieDia.pontos.find((p) => p.bucketChave === '2026-11-03')?.valor).toBeNull();

    // Na semana inteira (seg 02 a dom 08): média ponderada pela quantidade = (18 + 42) / (2 + 6) = 60 / 8 = 7.50
    const semanal = seriesService.prepararAnalise(base, {
      dataInicio: '2026-11-02',
      dataFim: '2026-11-08',
      modoSelecao: 'UM',
      categoriaFiltro: 'TODAS',
      produtoIds: ['p1'],
      variavel: 'PRECO_EFETIVO',
      agrupamento: 'WEEK',
    });

    expect(semanal.grupos[0].seriePrincipal.medidas.n).toBe(1);
    expect(semanal.grupos[0].seriePrincipal.medidas.media).toBe(7.5);
  });

  it('marca e exclui semanas incompletas quando há mistura com semanas completas (Regra 13)', () => {
    // Semana 1 (2026-11-02..08): apenas 2026-11-08 coberto (com venda!) -> INCOMPLETO_COM_DADOS
    // Semana 2 (2026-11-09..15): 100% coberta -> COBERTO (com venda)
    // Semana 3 (2026-11-16..22): 100% coberta -> COBERTO_ZERO (0)
    const dias = gerarDias('2026-11-02', '2026-11-22', {
      diasFechados: [],
      cobertoDe: '2026-11-08',
      cobertoAte: '2026-11-22',
    });

    const base: BaseAnaliseEstatistica = {
      periodo: {
        dataInicio: '2026-11-02',
        dataFim: '2026-11-22',
        hojeFortaleza: '2026-11-25',
        fusoHorario: 'America/Fortaleza',
        moeda: 'BRL',
        coberturaManualDesde: '2026-11-08',
      },
      resumoVendas: {
        vendasValidasPeriodo: 2,
        vendasValidasRecorte: 2,
        vendasManuaisRecorte: 2,
        vendasImportadasRecorte: 0,
        vendasCanceladasPeriodo: 0,
      },
      produtos: [
        {
          id: 'p1',
          codigoReferencia: 'PRD-0001',
          nome: 'Água',
          categoriaId: null,
          categoriaNome: 'Sem categoria',
          unidadeMedida: 'un',
          ativo: true,
        },
      ],
      diasCalendario: dias,
      agregadosDiarios: [
        {
          dataDia: '2026-11-06',
          produtoId: 'p1',
          quantidade: 1,
          faturamento: 5,
          vendasDistintas: 1,
          itensCount: 1,
        },
        {
          dataDia: '2026-11-10',
          produtoId: 'p1',
          quantidade: 10,
          faturamento: 50,
          vendasDistintas: 1,
          itensCount: 1,
        },
      ],
      lotesHistoricos: [],
    };

    const res = seriesService.prepararAnalise(base, {
      dataInicio: '2026-11-02',
      dataFim: '2026-11-22',
      modoSelecao: 'UM',
      categoriaFiltro: 'TODAS',
      produtoIds: ['p1'],
      variavel: 'FATURAMENTO',
      agrupamento: 'WEEK',
    });

    const serie = res.grupos[0].seriePrincipal;
    expect(serie.periodosIncompletosExcluidos).toBe(1);
    expect(serie.pontos[0].status).toBe('INCOMPLETO_COM_DADOS');
    expect(serie.pontos[0].incluidoNasMedidas).toBe(false);
    expect(serie.medidas.n).toBe(2); // Apenas Semana 2 (50) e Semana 3 (0)
    expect(serie.medidas.media).toBe(25);
    expect(res.cobertura.ciclosAnuaisCompletos).toBe(0);
  });
});
