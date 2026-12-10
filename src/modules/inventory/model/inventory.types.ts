import { z } from 'zod';
import {
  type UnidadeMedida,
  validarQuantidadePorUnidade,
} from '@/modules/products/model/product.types';
import { parseDecimalEntrada } from '@/shared/utils/format';

export const TIPOS_MOVIMENTACAO = [
  'OPENING',
  'ENTRY',
  'ADJUSTMENT',
  'LOSS',
  'SALE_OUT',
  'SALE_RETURN',
] as const;
export type TipoMovimentacao = (typeof TIPOS_MOVIMENTACAO)[number];

export const TIPOS_MOVIMENTACAO_MANUAIS = ['ENTRY', 'ADJUSTMENT', 'LOSS'] as const;
export type TipoMovimentacaoManual = (typeof TIPOS_MOVIMENTACAO_MANUAIS)[number];

export type SentidoAjuste = 'POSITIVO' | 'NEGATIVO';

export interface TipoMovimentacaoMeta {
  codigo: TipoMovimentacao;
  rotulo: string;
  descricao: string;
  manual: boolean;
}

export const TIPO_MOVIMENTACAO_META: Record<TipoMovimentacao, TipoMovimentacaoMeta> = {
  OPENING: {
    codigo: 'OPENING',
    rotulo: 'Abertura inicial',
    descricao: 'Saldo inicial informado no cadastro do produto (MOD-001).',
    manual: false,
  },
  ENTRY: {
    codigo: 'ENTRY',
    rotulo: 'Entrada manual',
    descricao: 'Reposição ou entrada de mercadoria que aumenta o saldo disponível.',
    manual: true,
  },
  ADJUSTMENT: {
    codigo: 'ADJUSTMENT',
    rotulo: 'Ajuste de saldo',
    descricao: 'Correção positiva ou negativa após conferência de inventário.',
    manual: true,
  },
  LOSS: {
    codigo: 'LOSS',
    rotulo: 'Perda / avaria',
    descricao: 'Baixa por vencimento, quebra, extravio ou avaria (reduz o saldo).',
    manual: true,
  },
  SALE_OUT: {
    codigo: 'SALE_OUT',
    rotulo: 'Saída de venda',
    descricao: 'Baixa gerada automaticamente ao concluir venda (MOD-003).',
    manual: false,
  },
  SALE_RETURN: {
    codigo: 'SALE_RETURN',
    rotulo: 'Retorno de cancelamento',
    descricao: 'Retorno ao estoque vendável gerado no cancelamento de venda (MOD-003).',
    manual: false,
  },
};

export const SITUACOES_ESTOQUE = ['NORMAL', 'ESTOQUE_BAIXO', 'SEM_ESTOQUE', 'INATIVO'] as const;
export type SituacaoEstoque = (typeof SITUACOES_ESTOQUE)[number];

export interface SaldoProdutoEstoque {
  produtoId: string;
  estabelecimentoId: string;
  categoriaId: string | null;
  categoriaNome: string | null;
  codigoReferencia: string;
  nome: string;
  unidadeMedida: UnidadeMedida;
  precoVendaAtual: number;
  custoUnitarioAtual: number | null;
  estoqueAtual: number;
  estoqueMinimo: number;
  ativo: boolean;
  situacaoEstoque: SituacaoEstoque;
  totalMovimentacoes: number;
  somaMovimentacoes: number;
  ultimaMovimentacaoEm: string | null;
}

export interface MovimentacaoEstoque {
  id: string;
  estabelecimentoId: string;
  produtoId: string;
  produtoNome: string;
  produtoCodigoReferencia: string;
  produtoUnidadeMedida: UnidadeMedida;
  produtoAtivo: boolean;
  vendaId: string | null;
  loteImportacaoId: string | null;
  tipo: TipoMovimentacao;
  quantidadeDelta: number;
  dataHora: string;
  origem: string;
  observacao: string | null;
  criadoEm: string;
}

export interface FiltroSaldosEstoque {
  busca?: string;
  situacao?: SituacaoEstoque | 'TODAS';
  categoriaId?: string;
  incluirInativos?: boolean;
}

export interface FiltroMovimentacoesEstoque {
  busca?: string;
  produtoId?: string;
  tipo?: TipoMovimentacao | 'TODOS';
  dataInicio?: string;
  dataFim?: string;
}

export interface RegistrarMovimentacaoManualInput {
  produtoId: string;
  tipo: TipoMovimentacaoManual;
  sentidoAjuste?: SentidoAjuste;
  quantidade: number;
  dataHoraISO?: string;
  observacao?: string | null;
}

/**
 * Contrato de leitura e validação exposto ao MOD-003 para vendas e cancelamentos.
 * A efetivação transacional da venda no MOD-003 deverá ocorrer na mesma transação
 * PostgreSQL via função `fn_estoque_aplicar_movimentacao_venda`.
 */
export interface DisponibilidadeEstoqueResultado {
  disponivel: boolean;
  produtoId: string;
  ativo: boolean;
  unidadeMedida: UnidadeMedida;
  estoqueAtual: number;
  motivo?: string;
}

export interface ItemMovimentacaoVendaContrato {
  vendaId: string;
  produtoId: string;
  tipo: 'SALE_OUT' | 'SALE_RETURN' | 'LOSS';
  quantidade: number;
  observacao?: string | null;
}

export function classificarSituacaoEstoque(
  ativo: boolean,
  estoqueAtual: number,
  estoqueMinimo: number,
): SituacaoEstoque {
  if (!ativo) {
    return 'INATIVO';
  }
  if (estoqueAtual <= 0) {
    return 'SEM_ESTOQUE';
  }
  if (estoqueMinimo > 0 && estoqueAtual <= estoqueMinimo) {
    return 'ESTOQUE_BAIXO';
  }
  return 'NORMAL';
}

export function calcularDeltaMovimentacao(
  tipo: TipoMovimentacaoManual,
  quantidadePositiva: number,
  sentidoAjuste: SentidoAjuste = 'POSITIVO',
): number {
  const absQtd = Math.round(Math.abs(quantidadePositiva) * 1000) / 1000;
  if (tipo === 'ENTRY') {
    return absQtd;
  }
  if (tipo === 'LOSS') {
    return -absQtd;
  }
  return sentidoAjuste === 'NEGATIVO' ? -absQtd : absQtd;
}

export function calcularPreviaSaldo(
  estoqueAtual: number,
  delta: number,
  unidade: UnidadeMedida,
): { saldoResultante: number; valido: boolean; erro?: string } {
  const erroUnidade = validarQuantidadePorUnidade(Math.abs(delta), unidade, false);
  if (erroUnidade) {
    return {
      saldoResultante: estoqueAtual,
      valido: false,
      erro: erroUnidade,
    };
  }

  const saldoResultante = Math.round((estoqueAtual + delta) * 1000) / 1000;
  if (saldoResultante < 0) {
    return {
      saldoResultante,
      valido: false,
      erro: 'A movimentação resultaria em saldo negativo, o que não é permitido.',
    };
  }

  return {
    saldoResultante,
    valido: true,
  };
}

export const movimentacaoManualFormSchema = z.object({
  produtoId: z.string().min(1, 'Selecione um produto ativo.'),
  tipo: z.enum(TIPOS_MOVIMENTACAO_MANUAIS, {
    error: 'Selecione o tipo de movimentação.',
  }),
  sentidoAjuste: z.enum(['POSITIVO', 'NEGATIVO']),
  quantidade: z.string().refine(
    (raw) => {
      const parsed = parseDecimalEntrada(raw, 3);
      return parsed.ok && parsed.value > 0;
    },
    {
      message: 'Informe uma quantidade positiva com até três casas decimais.',
    },
  ),
  dataHoraLocal: z.string().min(1, 'Informe a data e hora da movimentação.'),
  observacao: z.string().max(300, 'A observação deve ter no máximo 300 caracteres.'),
});

export type MovimentacaoManualFormValues = z.infer<typeof movimentacaoManualFormSchema>;
