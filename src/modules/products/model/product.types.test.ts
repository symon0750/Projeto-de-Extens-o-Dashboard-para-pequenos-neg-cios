import { describe, expect, it } from 'vitest';
import {
  converterProdutoFormParaCriarInput,
  produtoFormSchema,
  validarQuantidadePorUnidade,
  validarValorMonetario,
} from '@/modules/products/model/product.types';
import { normalizarNomeCategoria, parseDecimalEntrada } from '@/shared/utils/format';

describe('MOD-001 Model: validações de unidades, valores decimais e normalização', () => {
  it('normaliza nomes de categorias eliminando espaços duplicados e diferença de caixa', () => {
    expect(normalizarNomeCategoria('  Bebidas   Geladas  ')).toBe('bebidas geladas');
    expect(normalizarNomeCategoria('BEBIDAS geladas')).toBe('bebidas geladas');
  });

  it('converte entradas decimais pt-BR e padrão com verificação estrita de precisão', () => {
    expect(parseDecimalEntrada('19,90', 2)).toEqual({ ok: true, value: 19.9 });
    expect(parseDecimalEntrada('1.250,50', 2)).toEqual({ ok: true, value: 1250.5 });
    expect(parseDecimalEntrada('12.345', 3)).toEqual({ ok: true, value: 12.345 });
    expect(parseDecimalEntrada('12,3456', 3)).toEqual({ ok: false, reason: 'PRECISION' });
    expect(parseDecimalEntrada('abc', 2)).toEqual({ ok: false, reason: 'FORMAT' });
  });

  it('exige quantidade inteira para unidade un e aceita até 3 casas decimais para unidades fracionáveis', () => {
    expect(validarQuantidadePorUnidade(10, 'un')).toBeNull();
    expect(validarQuantidadePorUnidade(1.5, 'un')).not.toBeNull();
    expect(validarQuantidadePorUnidade(-1, 'un')).not.toBeNull();

    expect(validarQuantidadePorUnidade(2.375, 'kg')).toBeNull();
    expect(validarQuantidadePorUnidade(0.25, 'L')).toBeNull();
    expect(validarQuantidadePorUnidade(1.2345, 'kg')).not.toBeNull();
  });

  it('valida valores monetários sem permitir negativos nem mais de duas casas decimais', () => {
    expect(validarValorMonetario(0, 'preço de venda')).toBeNull();
    expect(validarValorMonetario(14.99, 'preço de venda')).toBeNull();
    expect(validarValorMonetario(-0.01, 'preço de venda')).not.toBeNull();
    expect(validarValorMonetario(10.123, 'custo unitário')).not.toBeNull();
  });

  it('valida formulário completo de produto aceitando custo opcional e rejeitando fração em un', () => {
    const valido = produtoFormSchema.safeParse({
      nome: '  Café   Especial  ',
      categoriaId: '',
      unidadeMedida: 'kg',
      precoVendaAtual: '34,90',
      custoUnitarioAtual: '',
      estoqueMinimo: '1,5',
      quantidadeInicial: '5,250',
      observacaoAbertura: 'Lote inicial',
      ativo: true,
    });
    expect(valido.success).toBe(true);
    if (valido.success) {
      const dto = converterProdutoFormParaCriarInput(valido.data);
      expect(dto.nome).toBe('Café Especial');
      expect(dto.custoUnitarioAtual).toBeNull();
      expect(dto.precoVendaAtual).toBe(34.9);
      expect(dto.quantidadeInicial).toBe(5.25);
    }

    const fracaoEmUn = produtoFormSchema.safeParse({
      nome: 'Refrigerante Lata',
      categoriaId: '',
      unidadeMedida: 'un',
      precoVendaAtual: '5,00',
      custoUnitarioAtual: '2,50',
      estoqueMinimo: '2',
      quantidadeInicial: '1,5',
      observacaoAbertura: '',
      ativo: true,
    });
    expect(fracaoEmUn.success).toBe(false);
  });
});
