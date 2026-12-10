import { describe, expect, it } from 'vitest';
import {
  calcularResumoVendasFiltradas,
  calcularSubtotalItem,
  calcularTotalVenda,
  calcularValorBrutoItem,
  ehVendaValidaParaKPI,
  validarValoresMonetariosItem,
} from '@/modules/sales/model/sales.types';

describe('sales.types — cálculo decimal, arredondamento e regras de KPI', () => {
  it('calcula subtotais e total sem erro de ponto flutuante binário e com arredondamento half-away-from-zero', () => {
    // 0.335 * 10.01 = 3.35335 -> - 0.35 = 3.00335 -> ROUND(..., 2) = 3.00
    expect(calcularSubtotalItem(0.335, 10.01, 0.35)).toBe(3.0);

    // Meio exato: 0.500 * 1.01 = 0.50500 -> ROUND(..., 2) = 0.51
    expect(calcularValorBrutoItem(0.5, 1.01)).toBe(0.51);
    expect(calcularSubtotalItem(0.5, 1.01, 0)).toBe(0.51);

    // Caso clássico IEEE-754 (0.1 + 0.2 = 0.30000000000000004 em float puro)
    const sub1 = calcularSubtotalItem(1, 0.1, 0);
    const sub2 = calcularSubtotalItem(1, 0.2, 0);
    expect(calcularTotalVenda([{ subtotal: sub1 }, { subtotal: sub2 }])).toBe(0.3);

    // Soma de subtotais já arredondados
    const itemA = calcularSubtotalItem(0.333, 10.0, 0); // 3.33
    const itemB = calcularSubtotalItem(0.333, 10.0, 0); // 3.33
    expect(calcularTotalVenda([{ subtotal: itemA }, { subtotal: itemB }])).toBe(6.66);
  });

  it('valida limites de desconto, precisão decimal e unidade inteira para un', () => {
    expect(validarValoresMonetariosItem(1.5, 'un', 10, 0)).toContain('inteira');
    expect(validarValoresMonetariosItem(0.1234, 'kg', 10, 0)).toContain('três casas decimais');
    expect(validarValoresMonetariosItem(2, 'un', 10.555, 0)).toContain('duas casas decimais');
    expect(validarValoresMonetariosItem(2, 'un', 10, -1)).toContain('negativo');
    expect(validarValoresMonetariosItem(2, 'un', 10, 20.01)).toContain('ultrapassar');
    expect(validarValoresMonetariosItem(2, 'un', 10, 20)).toBeNull();
  });

  it('exclui vendas canceladas dos KPIs válidos e evita divisão por zero no ticket médio', () => {
    expect(ehVendaValidaParaKPI({ situacao: 'COMPLETED' })).toBe(true);
    expect(ehVendaValidaParaKPI({ situacao: 'CANCELLED' })).toBe(false);

    const resumoMisto = calcularResumoVendasFiltradas([
      { situacao: 'COMPLETED', valorTotal: 45.0 },
      { situacao: 'CANCELLED', valorTotal: 200.0 },
      { situacao: 'COMPLETED', valorTotal: 55.0 },
    ]);
    expect(resumoMisto).toEqual({
      totalVendasValidas: 2,
      faturamentoValido: 100.0,
      totalVendasCanceladas: 1,
      ticketMedioValido: 50.0,
    });

    const resumoSemValidas = calcularResumoVendasFiltradas([
      { situacao: 'CANCELLED', valorTotal: 120.0 },
    ]);
    expect(resumoSemValidas.totalVendasValidas).toBe(0);
    expect(resumoSemValidas.faturamentoValido).toBe(0);
    expect(resumoSemValidas.ticketMedioValido).toBeNull();
  });
});
