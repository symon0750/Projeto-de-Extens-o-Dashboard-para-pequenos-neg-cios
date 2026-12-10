import { z } from 'zod';
import {
  type UnidadeMedida,
  validarQuantidadePorUnidade,
} from '@/modules/products/model/product.types';
import { normalizarEspacos, parseDecimalEntrada } from '@/shared/utils/format';

export const ORIGENS_VENDA = ['MANUAL', 'IMPORT'] as const;
export type OrigemVenda = (typeof ORIGENS_VENDA)[number];

export const SITUACOES_VENDA = ['COMPLETED', 'CANCELLED'] as const;
export type SituacaoVenda = (typeof SITUACOES_VENDA)[number];

export const DESTINOS_CANCELAMENTO = ['RETURN_TO_STOCK', 'LOSS'] as const;
export type DestinoCancelamento = (typeof DESTINOS_CANCELAMENTO)[number];

export const ORIGEM_VENDA_META: Record<OrigemVenda, { rotulo: string; descricao: string }> = {
  MANUAL: {
    rotulo: 'Manual',
    descricao: 'Venda registrada diretamente na plataforma (baixa estoque na confirmação).',
  },
  IMPORT: {
    rotulo: 'Importada',
    descricao: 'Venda histórica importada por planilha (não gera baixa nem retorno de estoque).',
  },
};

export const SITUACAO_VENDA_META: Record<SituacaoVenda, { rotulo: string }> = {
  COMPLETED: { rotulo: 'Concluída' },
  CANCELLED: { rotulo: 'Cancelada' },
};

export const DESTINO_CANCELAMENTO_META: Record<
  DestinoCancelamento,
  { rotulo: string; descricao: string }
> = {
  RETURN_TO_STOCK: {
    rotulo: 'Retornar ao estoque vendável',
    descricao: 'Registra movimentação positiva SALE_RETURN para vendas manuais.',
  },
  LOSS: {
    rotulo: 'Classificar como perda',
    descricao: 'Mantém a saída original sem retornar ao saldo vendável.',
  },
};

export interface Venda {
  id: string;
  estabelecimentoId: string;
  loteImportacaoId: string | null;
  codigoExterno: string | null;
  idempotencyKey: string | null;
  dataHora: string;
  origem: OrigemVenda;
  situacao: SituacaoVenda;
  valorTotal: number;
  canceladaEm: string | null;
  motivoCancelamento: string | null;
  criadoEm: string;
  atualizadoEm: string;
  quantidadeItens: number;
  produtosResumo: string;
  reaproveitadaIdempotencia?: boolean;
}

export interface ItemVenda {
  id: string;
  estabelecimentoId: string;
  vendaId: string;
  produtoId: string;
  produtoNome: string;
  produtoCodigoReferencia: string;
  produtoUnidadeMedida: UnidadeMedida;
  produtoAtivo: boolean;
  codigoItemExterno: string | null;
  quantidade: number;
  precoUnitarioPraticado: number;
  descontoTotal: number;
  custoUnitarioNoMomento: number | null;
  subtotal: number;
  destinoCancelamento: DestinoCancelamento | null;
  criadoEm: string;
}

export interface VendaDetalhada {
  venda: Venda;
  itens: ItemVenda[];
}

export interface ItemVendaInput {
  produtoId: string;
  quantidade: number;
  precoUnitarioPraticado: number;
  descontoTotal: number;
}

export interface RascunhoItemVenda {
  produtoId: string;
  produtoNome: string;
  codigoReferencia: string;
  unidadeMedida: UnidadeMedida;
  estoqueDisponivel: number;
  precoCatalogo: number;
  custoCatalogo: number | null;
  quantidade: number;
  precoUnitarioPraticado: number;
  descontoTotal: number;
  subtotal: number;
}

export interface RegistrarVendaManualInput {
  itens: ItemVendaInput[];
  idempotencyKey?: string;
}

export interface DestinoCancelamentoItemInput {
  itemVendaId: string;
  destino: DestinoCancelamento;
}

export interface CancelarVendaInput {
  vendaId: string;
  motivo: string;
  destinos: DestinoCancelamentoItemInput[];
}

export interface FiltroVendasHistorico {
  busca?: string;
  dataInicio?: string;
  dataFim?: string;
  produtoId?: string;
  situacao?: SituacaoVenda | 'TODAS';
  origem?: OrigemVenda | 'TODAS';
}

export interface ResumoVendasFiltradas {
  totalVendasValidas: number;
  faturamentoValido: number;
  totalVendasCanceladas: number;
  ticketMedioValido: number | null;
}

/**
 * Converte um número decimal validado (ex.: 2 casas para BRL ou 3 casas para quantidade)
 * para inteiro exato em escala fixa (centavos ou milésimos) evitando erros de IEEE-754.
 */
export function converterDecimalParaInteiroEscala(valor: number, escala: 2 | 3): bigint {
  if (!Number.isFinite(valor)) {
    throw new Error('Valor numérico inválido para cálculo decimal.');
  }
  const fixo = valor.toFixed(escala);
  const [inteiroRaw, fracaoRaw = ''] = fixo.split('.');
  const negativo = inteiroRaw.startsWith('-');
  const inteiroLimpo = negativo ? inteiroRaw.slice(1) : inteiroRaw;
  const fracaoPad = fracaoRaw.padEnd(escala, '0').slice(0, escala);
  const magnitude = BigInt(`${inteiroLimpo}${fracaoPad}`);
  return negativo ? -magnitude : magnitude;
}

/**
 * Arredondamento half-away-from-zero idêntico ao ROUND(numeric, 2) do PostgreSQL.
 */
export function arredondarMetadeParaCima(numerador: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) {
    throw new Error('Divisor deve ser positivo.');
  }
  const negativo = numerador < 0n;
  const abs = negativo ? -numerador : numerador;
  const quociente = abs / divisor;
  const resto = abs % divisor;
  const arredondado = resto * 2n >= divisor ? quociente + 1n : quociente;
  return negativo ? -arredondado : arredondado;
}

export function centavosParaNumero(centavos: bigint): number {
  return Number(centavos) / 100;
}

/**
 * Calcula o valor bruto arredondado do item: ROUND(quantidade × preço unitário praticado, 2).
 */
export function calcularValorBrutoItem(quantidade: number, precoUnitarioPraticado: number): number {
  const qtdMilesimos = converterDecimalParaInteiroEscala(quantidade, 3);
  const precoCentavos = converterDecimalParaInteiroEscala(precoUnitarioPraticado, 2);
  const brutoCentavos = arredondarMetadeParaCima(qtdMilesimos * precoCentavos, 1000n);
  return centavosParaNumero(brutoCentavos);
}

/**
 * Fórmula normativa do MOD-003 (Regra 7 / Context dump):
 * Subtotal = ROUND(quantidade × preço_unitario_praticado − desconto_total, 2)
 */
export function calcularSubtotalItem(
  quantidade: number,
  precoUnitarioPraticado: number,
  descontoTotal: number,
): number {
  const qtdMilesimos = converterDecimalParaInteiroEscala(quantidade, 3);
  const precoCentavos = converterDecimalParaInteiroEscala(precoUnitarioPraticado, 2);
  const descontoCentavos = converterDecimalParaInteiroEscala(descontoTotal, 2);

  const liquidoMilCentavos = qtdMilesimos * precoCentavos - descontoCentavos * 1000n;
  const subtotalCentavos = arredondarMetadeParaCima(liquidoMilCentavos, 1000n);
  return centavosParaNumero(subtotalCentavos < 0n ? 0n : subtotalCentavos);
}

/**
 * Total da venda = soma exata (em centavos) dos subtotais já arredondados dos itens.
 */
export function calcularTotalVenda(itens: ReadonlyArray<{ subtotal: number }>): number {
  let somaCentavos = 0n;
  for (const item of itens) {
    somaCentavos += converterDecimalParaInteiroEscala(item.subtotal, 2);
  }
  return centavosParaNumero(somaCentavos);
}

export function validarValoresMonetariosItem(
  quantidade: number,
  unidadeMedida: UnidadeMedida,
  precoUnitarioPraticado: number,
  descontoTotal: number,
): string | null {
  const erroQtd = validarQuantidadePorUnidade(quantidade, unidadeMedida, false);
  if (erroQtd) {
    return erroQtd;
  }

  if (!Number.isFinite(precoUnitarioPraticado) || precoUnitarioPraticado < 0) {
    return 'O preço unitário praticado não pode ser negativo.';
  }

  if (Math.abs(precoUnitarioPraticado * 100 - Math.round(precoUnitarioPraticado * 100)) > 1e-6) {
    return 'O preço unitário praticado aceita no máximo duas casas decimais.';
  }

  if (!Number.isFinite(descontoTotal) || descontoTotal < 0) {
    return 'O desconto do item não pode ser negativo.';
  }

  if (Math.abs(descontoTotal * 100 - Math.round(descontoTotal * 100)) > 1e-6) {
    return 'O desconto do item aceita no máximo duas casas decimais.';
  }

  const brutoCentavos = converterDecimalParaInteiroEscala(
    calcularValorBrutoItem(quantidade, precoUnitarioPraticado),
    2,
  );
  const descontoCentavos = converterDecimalParaInteiroEscala(descontoTotal, 2);

  if (descontoCentavos > brutoCentavos) {
    return 'O desconto total do item não pode ultrapassar o valor bruto (quantidade × preço).';
  }

  return null;
}

/**
 * Regra normativa de KPIs: vendas canceladas não participam dos indicadores de vendas válidas.
 */
export function ehVendaValidaParaKPI(venda: Pick<Venda, 'situacao'>): boolean {
  return venda.situacao === 'COMPLETED';
}

export function calcularResumoVendasFiltradas(
  vendas: ReadonlyArray<Pick<Venda, 'situacao' | 'valorTotal'>>,
): ResumoVendasFiltradas {
  let totalVendasValidas = 0;
  let totalVendasCanceladas = 0;
  let faturamentoCentavos = 0n;

  for (const venda of vendas) {
    if (ehVendaValidaParaKPI(venda)) {
      totalVendasValidas += 1;
      faturamentoCentavos += converterDecimalParaInteiroEscala(venda.valorTotal, 2);
    } else {
      totalVendasCanceladas += 1;
    }
  }

  const faturamentoValido = centavosParaNumero(faturamentoCentavos);
  const ticketMedioValido =
    totalVendasValidas > 0
      ? centavosParaNumero(
          arredondarMetadeParaCima(faturamentoCentavos, BigInt(totalVendasValidas)),
        )
      : null;

  return {
    totalVendasValidas,
    faturamentoValido,
    totalVendasCanceladas,
    ticketMedioValido,
  };
}

export function gerarChaveIdempotencia(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const adicionarItemVendaFormSchema = z.object({
  produtoId: z.string().min(1, 'Selecione um produto ativo.'),
  quantidade: z.string().refine(
    (raw) => {
      const parsed = parseDecimalEntrada(raw, 3);
      return parsed.ok && parsed.value > 0;
    },
    { message: 'Informe uma quantidade positiva com até três casas decimais.' },
  ),
  precoUnitario: z.string().refine(
    (raw) => {
      const parsed = parseDecimalEntrada(raw, 2);
      return parsed.ok && parsed.value >= 0;
    },
    { message: 'Informe um preço unitário válido com até duas casas decimais.' },
  ),
  descontoTotal: z.string().refine(
    (raw) => {
      if (raw.trim() === '') return true;
      const parsed = parseDecimalEntrada(raw, 2);
      return parsed.ok && parsed.value >= 0;
    },
    { message: 'Informe um desconto válido com até duas casas decimais.' },
  ),
});

export type AdicionarItemVendaFormValues = z.infer<typeof adicionarItemVendaFormSchema>;

export const cancelarVendaFormSchema = z.object({
  motivo: z
    .string()
    .transform((v) => normalizarEspacos(v))
    .refine((v) => v.length >= 3, {
      message: 'Informe o motivo do cancelamento com pelo menos 3 caracteres.',
    })
    .refine((v) => v.length <= 500, {
      message: 'O motivo do cancelamento deve ter no máximo 500 caracteres.',
    }),
});

export type CancelarVendaFormValues = z.infer<typeof cancelarVendaFormSchema>;
