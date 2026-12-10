import { z } from 'zod';
import type { UnidadeMedida } from '@/modules/products/model/product.types';
import type { SituacaoVenda } from '@/modules/sales/model/sales.types';

export const MOD004_VERSAO_MODELO = '1.0.0' as const;
export const LIMITE_BYTES_ARQUIVO_XLSX = 10 * 1024 * 1024; // 10 MB por lote para manter atomicidade e responsividade
export const LIMITE_LINHAS_LOTE = 10_000;

export const TIPOS_DADOS_IMPORTACAO = ['CATALOGO', 'VENDAS_HISTORICAS', 'POSICAO_ESTOQUE'] as const;

export type TipoDadosImportacao = (typeof TIPOS_DADOS_IMPORTACAO)[number];

export const TIPO_DADOS_META: Record<
  TipoDadosImportacao,
  { titulo: string; descricao: string; nomeArquivoModelo: string; nomeArquivoExportacao: string }
> = {
  CATALOGO: {
    titulo: 'Catálogo (categorias e produtos)',
    descricao:
      'Importa categorias e produtos novos respeitando códigos de referência únicos. Novos produtos iniciam com saldo zero.',
    nomeArquivoModelo: 'modelo_catalogo_v1.0.0.xlsx',
    nomeArquivoExportacao: 'exportacao_catalogo_v1.0.0.xlsx',
  },
  VENDAS_HISTORICAS: {
    titulo: 'Vendas históricas',
    descricao:
      'Importa vendas concluídas ou canceladas do passado (1 linha por item), preservando origem IMPORT sem baixar estoque.',
    nomeArquivoModelo: 'modelo_vendas_historicas_v1.0.0.xlsx',
    nomeArquivoExportacao: 'exportacao_vendas_historicas_v1.0.0.xlsx',
  },
  POSICAO_ESTOQUE: {
    titulo: 'Posição atual do estoque',
    descricao:
      'Registra abertura inicial (OPENING) para produtos sem histórico de movimentações. Divergências em produtos com histórico exigem ajuste manual.',
    nomeArquivoModelo: 'modelo_posicao_estoque_v1.0.0.xlsx',
    nomeArquivoExportacao: 'exportacao_posicao_estoque_v1.0.0.xlsx',
  },
};

export const CONTRATO_MODELOS_XLSX: Record<
  TipoDadosImportacao,
  {
    versao: string;
    abasObrigatorias: readonly string[];
    cabecalhosPorAba: Record<string, readonly string[]>;
  }
> = {
  CATALOGO: {
    versao: MOD004_VERSAO_MODELO,
    abasObrigatorias: ['INSTRUCOES', 'CATEGORIAS', 'PRODUTOS'],
    cabecalhosPorAba: {
      CATEGORIAS: ['nome', 'ativa'],
      PRODUTOS: [
        'codigo_referencia',
        'nome',
        'categoria_nome',
        'unidade_medida',
        'preco_venda_atual',
        'custo_unitario_atual',
        'estoque_minimo',
        'ativo',
      ],
    },
  },
  VENDAS_HISTORICAS: {
    versao: MOD004_VERSAO_MODELO,
    abasObrigatorias: ['INSTRUCOES', 'VENDAS'],
    cabecalhosPorAba: {
      VENDAS: [
        'codigo_venda_externo',
        'data_hora',
        'situacao',
        'cancelada_em',
        'motivo_cancelamento',
        'codigo_item_externo',
        'produto_codigo_referencia',
        'quantidade',
        'preco_unitario_praticado',
        'desconto_total',
        'custo_unitario_no_momento',
      ],
    },
  },
  POSICAO_ESTOQUE: {
    versao: MOD004_VERSAO_MODELO,
    abasObrigatorias: ['INSTRUCOES', 'ESTOQUE'],
    cabecalhosPorAba: {
      ESTOQUE: [
        'codigo_referencia',
        'produto_nome',
        'unidade_medida',
        'quantidade_atual',
        'observacao',
      ],
    },
  },
};

export interface LoteImportacao {
  id: string;
  estabelecimentoId: string;
  tipoDados: TipoDadosImportacao;
  nomeArquivo: string;
  versaoModelo: string;
  dataHora: string;
  situacao: 'CONFIRMED';
  quantidadeNova: number;
  quantidadeDuplicada: number;
  quantidadeRejeitada: number;
  periodoCobertoInicio: string | null;
  periodoCobertoFim: string | null;
  historicoCompleto: boolean | null;
}

export interface MetadadosArquivoImportacao {
  tipo_modelo: TipoDadosImportacao;
  versao_modelo: string;
  abas: string[];
  cabecalhos: Record<string, string[]>;
}

export interface CatalogoCategoriaPlanilha {
  linha: number;
  nome: string;
  ativa: boolean;
}

export interface CatalogoProdutoPlanilha {
  linha: number;
  codigo_referencia: string;
  nome: string;
  categoria_nome: string | null;
  unidade_medida: UnidadeMedida;
  preco_venda_atual: number;
  custo_unitario_atual: number | null;
  estoque_minimo: number;
  ativo: boolean;
}

export interface VendaHistoricaLinhaPlanilha {
  linha: number;
  codigo_venda_externo: string;
  data_hora: string;
  situacao: SituacaoVenda;
  cancelada_em: string | null;
  motivo_cancelamento: string | null;
  codigo_item_externo: string;
  produto_codigo_referencia: string;
  quantidade: number;
  preco_unitario_praticado: number;
  desconto_total: number;
  custo_unitario_no_momento: number | null;
}

export interface PosicaoEstoquePlanilha {
  linha: number;
  codigo_referencia: string;
  produto_nome: string | null;
  unidade_medida: string | null;
  quantidade_atual: number;
  observacao: string | null;
}

export interface ExportacaoVendaEstruturadaRow {
  codigoVendaExterno: string;
  dataHora: string;
  situacao: SituacaoVenda;
  canceladaEm: string | null;
  motivoCancelamento: string | null;
  codigoItemExterno: string;
  produtoCodigoReferencia: string;
  quantidade: number;
  precoUnitarioPraticado: number;
  descontoTotal: number;
  custoUnitarioNoMomento: number | null;
}

export type SeveridadeOcorrencia = 'ERROR' | 'WARNING';

export interface OcorrenciaValidacaoPlanilha {
  aba: string;
  linha: number | null;
  coluna: string | null;
  severidade: SeveridadeOcorrencia;
  codigo: string;
  mensagem: string;
}

export type StatusItemPrevia = 'NEW' | 'DUPLICATE_IDENTICAL' | 'NOOP_ZERO' | 'WARNING' | 'ERROR';

export interface ItemPreviaImportacao {
  chave: string;
  aba: string;
  linha: number;
  status: StatusItemPrevia;
  identificador: string;
  resumo: string;
  detalhe: string;
}

export interface PeriodoVendasHistoricasInput {
  periodoInicio: string;
  periodoFim: string;
  historicoCompleto: boolean;
}

export interface PreviaImportacao {
  tipoDados: TipoDadosImportacao;
  nomeArquivo: string;
  versaoModelo: string;
  metadadosArquivo: MetadadosArquivoImportacao;
  totais: {
    novos: number;
    duplicados: number;
    semMovimentoZero: number;
    avisos: number;
    erros: number;
  };
  ocorrencias: OcorrenciaValidacaoPlanilha[];
  itens: ItemPreviaImportacao[];
  podeConfirmar: boolean;
  payloadCatalogo?: {
    categorias: CatalogoCategoriaPlanilha[];
    produtos: CatalogoProdutoPlanilha[];
  };
  payloadVendas?: {
    linhas: VendaHistoricaLinhaPlanilha[];
    periodoInicio: string;
    periodoFim: string;
    historicoCompleto: boolean;
  };
  payloadEstoque?: {
    posicoes: PosicaoEstoquePlanilha[];
  };
}

export const periodoVendasHistoricasSchema = z
  .object({
    periodoInicio: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data inicial no formato AAAA-MM-DD.'),
    periodoFim: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data final no formato AAAA-MM-DD.'),
    historicoCompleto: z.boolean(),
  })
  .refine((v) => v.periodoInicio <= v.periodoFim, {
    message: 'A data inicial do período coberto não pode ser posterior à data final.',
    path: ['periodoFim'],
  });
