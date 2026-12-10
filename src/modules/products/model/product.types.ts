import { z } from 'zod';
import { normalizarEspacos, parseDecimalEntrada } from '@/shared/utils/format';

export const UNIDADES_MEDIDA = ['un', 'kg', 'g', 'L', 'mL', 'm'] as const;
export type UnidadeMedida = (typeof UNIDADES_MEDIDA)[number];

export interface UnidadeMedidaMeta {
  codigo: UnidadeMedida;
  rotulo: string;
  aceitaFracao: boolean;
}

export const UNIDADES_MEDIDA_META: readonly UnidadeMedidaMeta[] = [
  { codigo: 'un', rotulo: 'Unidade (un)', aceitaFracao: false },
  { codigo: 'kg', rotulo: 'Quilograma (kg)', aceitaFracao: true },
  { codigo: 'g', rotulo: 'Grama (g)', aceitaFracao: true },
  { codigo: 'L', rotulo: 'Litro (L)', aceitaFracao: true },
  { codigo: 'mL', rotulo: 'Mililitro (mL)', aceitaFracao: true },
  { codigo: 'm', rotulo: 'Metro (m)', aceitaFracao: true },
] as const;

export function unidadeAceitaFracao(unidade: UnidadeMedida): boolean {
  return unidade !== 'un';
}

export interface Categoria {
  id: string;
  estabelecimentoId: string;
  nome: string;
  nomeNormalizado: string;
  ativa: boolean;
  produtosVinculados: number;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Produto {
  id: string;
  estabelecimentoId: string;
  categoriaId: string | null;
  categoriaNome: string | null;
  categoriaAtiva: boolean | null;
  codigoReferencia: string;
  nome: string;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueAtual: number;
  estoqueMinimo: number;
  ativo: boolean;
  temHistorico: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export type ProdutoOrdenacao =
  | 'nome_asc'
  | 'nome_desc'
  | 'preco_asc'
  | 'preco_desc'
  | 'estoque_asc'
  | 'estoque_desc'
  | 'codigo_asc';

export interface FiltroCategorias {
  busca?: string;
  status?: 'TODAS' | 'ATIVAS' | 'INATIVAS';
}

export interface FiltroProdutos {
  busca?: string;
  categoriaId?: string;
  status?: 'TODOS' | 'ATIVOS' | 'INATIVOS';
  unidade?: UnidadeMedida | 'TODAS';
  ordenacao?: ProdutoOrdenacao;
}

export interface ValidacaoProdutoOperacao {
  valido: boolean;
  produto: Produto | null;
  motivo?: string;
}

export interface CriarProdutoInput {
  nome: string;
  categoriaId: string | null;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueMinimo: number;
  quantidadeInicial: number;
  observacaoAbertura?: string | null;
}

export interface EditarProdutoInput {
  nome: string;
  categoriaId: string | null;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueMinimo: number;
  ativo: boolean;
}

export const categoriaFormSchema = z.object({
  nome: z
    .string()
    .transform((v) => normalizarEspacos(v))
    .refine((v) => v.length >= 2, {
      message: 'O nome da categoria deve ter pelo menos 2 caracteres.',
    })
    .refine((v) => v.length <= 100, {
      message: 'O nome da categoria deve ter no máximo 100 caracteres.',
    }),
});

export type CategoriaFormValues = z.infer<typeof categoriaFormSchema>;

export const produtoFormSchema = z
  .object({
    nome: z
      .string()
      .transform((v) => normalizarEspacos(v))
      .refine((v) => v.length >= 2, {
        message: 'O nome do produto deve ter pelo menos 2 caracteres.',
      })
      .refine((v) => v.length <= 120, {
        message: 'O nome do produto deve ter no máximo 120 caracteres.',
      }),
    categoriaId: z.string(),
    unidadeMedida: z.enum(UNIDADES_MEDIDA, {
      error: 'Selecione uma unidade de medida válida.',
    }),
    precoVendaAtual: z.string(),
    custoUnitarioAtual: z.string(),
    estoqueMinimo: z.string(),
    quantidadeInicial: z.string(),
    observacaoAbertura: z
      .string()
      .max(240, 'A observação da abertura deve ter no máximo 240 caracteres.'),
    ativo: z.boolean(),
  })
  .superRefine((data, ctx) => {
    const preco = parseDecimalEntrada(data.precoVendaAtual, 2);
    if (!preco.ok) {
      ctx.addIssue({
        code: 'custom',
        path: ['precoVendaAtual'],
        message:
          preco.reason === 'PRECISION'
            ? 'O preço de venda aceita no máximo duas casas decimais.'
            : 'Informe um preço de venda válido (ex.: 19,90).',
      });
    } else if (preco.value < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['precoVendaAtual'],
        message: 'O preço de venda não pode ser negativo.',
      });
    }

    if (data.custoUnitarioAtual.trim() !== '') {
      const custo = parseDecimalEntrada(data.custoUnitarioAtual, 2);
      if (!custo.ok) {
        ctx.addIssue({
          code: 'custom',
          path: ['custoUnitarioAtual'],
          message:
            custo.reason === 'PRECISION'
              ? 'O custo unitário aceita no máximo duas casas decimais.'
              : 'Informe um custo unitário válido ou deixe em branco.',
        });
      } else if (custo.value < 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['custoUnitarioAtual'],
          message: 'O custo unitário não pode ser negativo.',
        });
      }
    }

    const maxCasasQtd = data.unidadeMedida === 'un' ? 0 : 3;
    const estMinRaw = data.estoqueMinimo.trim() === '' ? '0' : data.estoqueMinimo;
    const estMin = parseDecimalEntrada(estMinRaw, maxCasasQtd);
    if (!estMin.ok) {
      ctx.addIssue({
        code: 'custom',
        path: ['estoqueMinimo'],
        message:
          data.unidadeMedida === 'un'
            ? 'Para a unidade "un", o estoque mínimo deve ser um número inteiro.'
            : estMin.reason === 'PRECISION'
              ? 'O estoque mínimo aceita no máximo três casas decimais.'
              : 'Informe um estoque mínimo válido.',
      });
    } else if (estMin.value < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['estoqueMinimo'],
        message: 'O estoque mínimo não pode ser negativo.',
      });
    }

    const qtdInitRaw = data.quantidadeInicial.trim() === '' ? '0' : data.quantidadeInicial;
    const qtdInit = parseDecimalEntrada(qtdInitRaw, maxCasasQtd);
    if (!qtdInit.ok) {
      ctx.addIssue({
        code: 'custom',
        path: ['quantidadeInicial'],
        message:
          data.unidadeMedida === 'un'
            ? 'Para a unidade "un", a quantidade inicial deve ser um número inteiro.'
            : qtdInit.reason === 'PRECISION'
              ? 'A quantidade inicial aceita no máximo três casas decimais.'
              : 'Informe uma quantidade inicial válida.',
      });
    } else if (qtdInit.value < 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['quantidadeInicial'],
        message: 'A quantidade inicial não pode ser negativa.',
      });
    }
  });

export type ProdutoFormValues = z.infer<typeof produtoFormSchema>;

export function validarQuantidadePorUnidade(
  quantidade: number,
  unidade: UnidadeMedida,
  permiteZero = true,
): string | null {
  if (!Number.isFinite(quantidade)) {
    return 'Informe uma quantidade numérica válida.';
  }
  if (quantidade < 0) {
    return 'A quantidade não pode ser negativa.';
  }
  if (!permiteZero && quantidade === 0) {
    return 'A quantidade deve ser maior que zero.';
  }
  const scaled = Math.round(quantidade * 1000);
  if (Math.abs(quantidade * 1000 - scaled) > 1e-6) {
    return 'Quantidades aceitam no máximo três casas decimais.';
  }
  if (unidade === 'un' && !Number.isInteger(quantidade)) {
    return 'Produtos com unidade "un" exigem quantidade inteira.';
  }
  return null;
}

export function validarValorMonetario(valor: number, rotulo: string): string | null {
  if (!Number.isFinite(valor)) {
    return `Informe um valor válido para ${rotulo}.`;
  }
  if (valor < 0) {
    return `O valor de ${rotulo} não pode ser negativo.`;
  }
  const scaled = Math.round(valor * 100);
  if (Math.abs(valor * 100 - scaled) > 1e-6) {
    return `O valor de ${rotulo} aceita no máximo duas casas decimais.`;
  }
  return null;
}

export function converterProdutoFormParaCriarInput(values: ProdutoFormValues): CriarProdutoInput {
  const maxCasas = values.unidadeMedida === 'un' ? 0 : 3;
  const preco = parseDecimalEntrada(values.precoVendaAtual, 2);
  const custo =
    values.custoUnitarioAtual.trim() === ''
      ? null
      : parseDecimalEntrada(values.custoUnitarioAtual, 2);
  const estMin = parseDecimalEntrada(
    values.estoqueMinimo.trim() === '' ? '0' : values.estoqueMinimo,
    maxCasas,
  );
  const qtdInit = parseDecimalEntrada(
    values.quantidadeInicial.trim() === '' ? '0' : values.quantidadeInicial,
    maxCasas,
  );

  return {
    nome: normalizarEspacos(values.nome),
    categoriaId: values.categoriaId.trim() || null,
    unidadeMedida: values.unidadeMedida,
    precoVendaAtual: preco.ok ? preco.value : -1,
    custoUnitarioAtual: custo === null ? null : custo.ok ? custo.value : -1,
    estoqueMinimo: estMin.ok ? estMin.value : -1,
    quantidadeInicial: qtdInit.ok ? qtdInit.value : -1,
    observacaoAbertura: values.observacaoAbertura.trim() || null,
  };
}

export function converterProdutoFormParaEditarInput(values: ProdutoFormValues): EditarProdutoInput {
  const maxCasas = values.unidadeMedida === 'un' ? 0 : 3;
  const preco = parseDecimalEntrada(values.precoVendaAtual, 2);
  const custo =
    values.custoUnitarioAtual.trim() === ''
      ? null
      : parseDecimalEntrada(values.custoUnitarioAtual, 2);
  const estMin = parseDecimalEntrada(
    values.estoqueMinimo.trim() === '' ? '0' : values.estoqueMinimo,
    maxCasas,
  );

  return {
    nome: normalizarEspacos(values.nome),
    categoriaId: values.categoriaId.trim() || null,
    unidadeMedida: values.unidadeMedida,
    precoVendaAtual: preco.ok ? preco.value : -1,
    custoUnitarioAtual: custo === null ? null : custo.ok ? custo.value : -1,
    estoqueMinimo: estMin.ok ? estMin.value : -1,
    ativo: values.ativo,
  };
}
