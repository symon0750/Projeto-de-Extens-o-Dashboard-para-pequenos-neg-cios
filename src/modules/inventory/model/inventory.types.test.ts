import { describe, expect, it } from 'vitest';
import {
  calcularDeltaMovimentacao,
  calcularPreviaSaldo,
  classificarSituacaoEstoque,
} from '@/modules/inventory/model/inventory.types';

describe('MOD-002 Model: classificação de situação, cálculo de delta e prévia de saldo', () => {
  it('classifica corretamente NORMAL, ESTOQUE_BAIXO, SEM_ESTOQUE e INATIVO inclusive com estoque mínimo zero', () => {
    expect(classificarSituacaoEstoque(false, 10, 5)).toBe('INATIVO');
    expect(classificarSituacaoEstoque(false, 0, 5)).toBe('INATIVO');
    expect(classificarSituacaoEstoque(true, 0, 5)).toBe('SEM_ESTOQUE');
    expect(classificarSituacaoEstoque(true, 0, 0)).toBe('SEM_ESTOQUE');
    expect(classificarSituacaoEstoque(true, 1, 0)).toBe('NORMAL');
    expect(classificarSituacaoEstoque(true, 5, 5)).toBe('ESTOQUE_BAIXO');
    expect(classificarSituacaoEstoque(true, 2.5, 5)).toBe('ESTOQUE_BAIXO');
    expect(classificarSituacaoEstoque(true, 5.001, 5)).toBe('NORMAL');
  });

  it('calcula delta assinado para ENTRY, ADJUSTMENT (+/-) e LOSS', () => {
    expect(calcularDeltaMovimentacao('ENTRY', 5)).toBe(5);
    expect(calcularDeltaMovimentacao('LOSS', 3)).toBe(-3);
    expect(calcularDeltaMovimentacao('ADJUSTMENT', 2.5, 'POSITIVO')).toBe(2.5);
    expect(calcularDeltaMovimentacao('ADJUSTMENT', 2.5, 'NEGATIVO')).toBe(-2.5);
  });

  it('calcula prévia de saldo rejeitando saldo resultante negativo e quantidade fracionária para unidade un', () => {
    expect(calcularPreviaSaldo(10, -4, 'un')).toEqual({
      saldoResultante: 6,
      valido: true,
    });

    const negativo = calcularPreviaSaldo(3, -4, 'un');
    expect(negativo.valido).toBe(false);
    expect(negativo.saldoResultante).toBe(-1);

    const fracaoUn = calcularPreviaSaldo(10, 1.5, 'un');
    expect(fracaoUn.valido).toBe(false);

    const fracaoKg = calcularPreviaSaldo(2.5, -1.25, 'kg');
    expect(fracaoKg).toEqual({
      saldoResultante: 1.25,
      valido: true,
    });
  });
});
