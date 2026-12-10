import * as XLSX from 'xlsx';
import type { Categoria, Produto, UnidadeMedida } from '@/modules/products/model/product.types';
import type { SaldoProdutoEstoque } from '@/modules/inventory/model/inventory.types';
import {
  CONTRATO_MODELOS_XLSX,
  LIMITE_BYTES_ARQUIVO_XLSX,
  LIMITE_LINHAS_LOTE,
  MOD004_VERSAO_MODELO,
  type CatalogoCategoriaPlanilha,
  type CatalogoProdutoPlanilha,
  type ExportacaoVendaEstruturadaRow,
  type MetadadosArquivoImportacao,
  type OcorrenciaValidacaoPlanilha,
  type PosicaoEstoquePlanilha,
  type TipoDadosImportacao,
  type VendaHistoricaLinhaPlanilha,
} from '@/modules/imports-exports/model/import-export.types';
import { normalizarEspacos, parseDecimalEntrada } from '@/shared/utils/format';
import { FUSO_HORARIO_MVP } from '@/shared/utils/date';

const CODIGO_PRODUTO_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,39}$/;

const UNIDADES_CANONICAS: Record<string, UnidadeMedida> = {
  un: 'un',
  kg: 'kg',
  g: 'g',
  l: 'L',
  ml: 'mL',
  m: 'm',
};

export interface LeituraModeloXlsxResultado {
  ok: boolean;
  tipoDados: TipoDadosImportacao;
  versaoModelo: string;
  metadadosArquivo: MetadadosArquivoImportacao;
  ocorrencias: OcorrenciaValidacaoPlanilha[];
  categorias: CatalogoCategoriaPlanilha[];
  produtos: CatalogoProdutoPlanilha[];
  vendasLinhas: VendaHistoricaLinhaPlanilha[];
  posicoesEstoque: PosicaoEstoquePlanilha[];
}

function textoCelula(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw).trim();
  if (raw instanceof Date) return raw.toISOString();
  return String(raw).trim();
}

export function parseBooleanoPlanilha(raw: unknown): { ok: true; value: boolean } | { ok: false } {
  if (typeof raw === 'boolean') {
    return { ok: true, value: raw };
  }
  if (typeof raw === 'number') {
    if (raw === 1) return { ok: true, value: true };
    if (raw === 0) return { ok: true, value: false };
    return { ok: false };
  }
  const limpo = textoCelula(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (['SIM', 'S', 'TRUE', '1', 'ATIVO', 'ATIVA'].includes(limpo)) {
    return { ok: true, value: true };
  }
  if (['NAO', 'N', 'FALSE', '0', 'INATIVO', 'INATIVA'].includes(limpo)) {
    return { ok: true, value: false };
  }
  return { ok: false };
}

export function parseUnidadePlanilha(raw: unknown): UnidadeMedida | null {
  const limpo = textoCelula(raw).toLowerCase();
  return UNIDADES_CANONICAS[limpo] ?? null;
}

export function parseNumeroPlanilha(
  raw: unknown,
  maxCasas: number,
): { ok: true; value: number } | { ok: false; reason: 'EMPTY' | 'FORMAT' | 'PRECISION' } {
  if (raw === null || raw === undefined || textoCelula(raw) === '') {
    return { ok: false, reason: 'EMPTY' };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { ok: false, reason: 'FORMAT' };
    }
    // Converte removendo ruído binário IEEE-754 acima de 8 casas antes de validar precisão
    const str = Number(raw.toFixed(8)).toString();
    return parseDecimalEntrada(str, maxCasas);
  }
  return parseDecimalEntrada(textoCelula(raw), maxCasas);
}

function validarCalendarioGregoriano(
  ano: number,
  mes: number,
  dia: number,
  h: number,
  m: number,
  s: number,
): boolean {
  if (
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31 ||
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59 ||
    s < 0 ||
    s > 59
  ) {
    return false;
  }
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  return dt.getUTCFullYear() === ano && dt.getUTCMonth() === mes - 1 && dt.getUTCDate() === dia;
}

export function parseDataHoraPlanilha(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (
      !parsed ||
      !validarCalendarioGregoriano(parsed.y, parsed.m, parsed.d, parsed.H, parsed.M, parsed.S)
    ) {
      return null;
    }
    const isoLocal = `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}T${String(parsed.H).padStart(2, '0')}:${String(parsed.M).padStart(2, '0')}:${String(parsed.S).padStart(2, '0')}-03:00`;
    const ms = Date.parse(isoLocal);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }

  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw.toISOString();
  }

  const txt = textoCelula(raw);
  if (!txt) return null;

  // ISO com offset explícito (Z ou ±HH:MM)
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/i.test(txt)) {
    const normalized = txt.replace(' ', 'T');
    const ms = Date.parse(normalized);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }

  // YYYY-MM-DD HH:mm[:ss] ou YYYY-MM-DDTHH:mm[:ss] (interpretado no fuso America/Fortaleza)
  const isoSemTz = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(txt);
  if (isoSemTz) {
    const ano = Number(isoSemTz[1]);
    const mes = Number(isoSemTz[2]);
    const dia = Number(isoSemTz[3]);
    const hora = Number(isoSemTz[4] ?? '0');
    const min = Number(isoSemTz[5] ?? '0');
    const seg = Number(isoSemTz[6] ?? '0');
    if (!validarCalendarioGregoriano(ano, mes, dia, hora, min, seg)) {
      return null;
    }
    const isoFortaleza = `${isoSemTz[1]}-${isoSemTz[2]}-${isoSemTz[3]}T${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}-03:00`;
    return new Date(Date.parse(isoFortaleza)).toISOString();
  }

  // DD/MM/YYYY[ HH:mm[:ss]] (interpretado no fuso America/Fortaleza)
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(txt);
  if (brMatch) {
    const dia = Number(brMatch[1]);
    const mes = Number(brMatch[2]);
    const ano = Number(brMatch[3]);
    const hora = Number(brMatch[4] ?? '0');
    const min = Number(brMatch[5] ?? '0');
    const seg = Number(brMatch[6] ?? '0');
    if (!validarCalendarioGregoriano(ano, mes, dia, hora, min, seg)) {
      return null;
    }
    const isoFortaleza = `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}T${String(hora).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}-03:00`;
    return new Date(Date.parse(isoFortaleza)).toISOString();
  }

  return null;
}

export function obterDataDiaFortaleza(timestampISO: string): string {
  const dt = new Date(timestampISO);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_HORARIO_MVP,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function formatarTimestampParaPlanilha(timestampISO: string | null | undefined): string {
  if (!timestampISO) return '';
  const dt = new Date(timestampISO);
  if (Number.isNaN(dt.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_HORARIO_MVP,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string, fb: string) => parts.find((p) => p.type === t)?.value ?? fb;
  const h = get('hour', '00') === '24' ? '00' : get('hour', '00');
  return `${get('year', '1970')}-${get('month', '01')}-${get('day', '01')} ${h}:${get('minute', '00')}:${get('second', '00')}`;
}

function verificarAssinaturaXlsx(nomeArquivo: string, bytes: Uint8Array): string | null {
  if (!nomeArquivo.toLowerCase().endsWith('.xlsx')) {
    return 'Formato inválido: somente arquivos com extensão oficial .xlsx são aceitos no MVP.';
  }
  if (bytes.byteLength === 0) {
    return 'O arquivo selecionado está vazio.';
  }
  if (bytes.byteLength > LIMITE_BYTES_ARQUIVO_XLSX) {
    return 'O arquivo excede o limite de 10 MB por lote.';
  }
  if (bytes.byteLength < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return 'Conteúdo inválido: o arquivo não possui assinatura XLSX válida (arquivos CSV, XLS antigo ou texto renomeado são rejeitados).';
  }
  // Garante estrutura interna OOXML de planilha (.xlsx contém entradas xl/) e rejeita .ods/.zip comuns
  const trechoAscii = new TextDecoder('latin1').decode(bytes);
  if (!trechoAscii.includes('xl/')) {
    return 'O arquivo ZIP não corresponde a uma planilha Excel (.xlsx) válida.';
  }
  return null;
}

function montarAbaInstrucoes(tipo: TipoDadosImportacao): unknown[][] {
  if (tipo === 'CATALOGO') {
    return [
      ['tipo_modelo', 'CATALOGO'],
      ['versao_modelo', MOD004_VERSAO_MODELO],
      ['idioma', 'pt-BR'],
      ['campo', 'regra_preenchimento'],
      [
        'CATEGORIAS',
        'Informe nome (2 a 100 caracteres) e ativa (SIM/NAO). Categorias equivalentes por nome normalizado são reutilizadas.',
      ],
      [
        'PRODUTOS',
        'codigo_referencia (A-Z, 0-9, _ ou -, 2 a 40 caracteres), nome (2 a 120), categoria_nome (opcional, deve existir ou constar em CATEGORIAS), unidade_medida (un, kg, g, L, mL, m), preco_venda_atual (>= 0, 2 casas), custo_unitario_atual (opcional), estoque_minimo (>= 0, inteiro se un), ativo (SIM/NAO).',
      ],
      [
        'IMPORTANTE',
        'A planilha de catálogo não importa saldo atual de estoque; produtos novos iniciam com saldo zero.',
      ],
    ];
  }
  if (tipo === 'VENDAS_HISTORICAS') {
    return [
      ['tipo_modelo', 'VENDAS_HISTORICAS'],
      ['versao_modelo', MOD004_VERSAO_MODELO],
      ['fuso_horario', FUSO_HORARIO_MVP],
      ['campo', 'regra_preenchimento'],
      [
        'VENDAS',
        'Uma linha por item vendido. Repita codigo_venda_externo, data_hora, situacao (COMPLETED ou CANCELLED), cancelada_em e motivo_cancelamento nos itens da mesma transação.',
      ],
      [
        'ITENS',
        'codigo_item_externo único por venda; produto_codigo_referencia deve existir no catálogo; quantidade (> 0, inteira se un); preco_unitario_praticado; desconto_total (<= bruto); custo_unitario_no_momento (opcional).',
      ],
      [
        'CANCELADAS',
        'Quando situacao = CANCELLED, cancelada_em e motivo_cancelamento (>= 3 caracteres) são obrigatórios.',
      ],
      [
        'IMPORTANTE',
        'Vendas históricas importadas recebem origem IMPORT e não alteram o saldo atual do estoque.',
      ],
    ];
  }
  return [
    ['tipo_modelo', 'POSICAO_ESTOQUE'],
    ['versao_modelo', MOD004_VERSAO_MODELO],
    ['idioma', 'pt-BR'],
    ['campo', 'regra_preenchimento'],
    [
      'ESTOQUE',
      'Informe codigo_referencia, quantidade_atual (>= 0, inteira se un) e observacao (opcional). As colunas produto_nome e unidade_medida são de referência.',
    ],
    [
      'ABERTURA',
      'Somente produtos sem histórico de movimentações recebem OPENING (> 0). Quantidade zero não gera movimentação de valor zero.',
    ],
    [
      'CONFLITOS',
      'Produtos com movimentações anteriores aceitam apenas saldo idêntico (no-op). Divergências bloqueiam o lote e devem ser ajustadas no módulo Estoque.',
    ],
  ];
}

function serializarWorkbook(abas: Array<{ nome: string; linhas: unknown[][] }>): Uint8Array {
  const wb = XLSX.utils.book_new();
  for (const aba of abas) {
    const ws = XLSX.utils.aoa_to_sheet(aba.linhas);
    XLSX.utils.book_append_sheet(wb, ws, aba.nome);
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array;
  return out instanceof Uint8Array ? out : new Uint8Array(out);
}

export function gerarModeloOficialXlsxBytes(tipo: TipoDadosImportacao): Uint8Array {
  const contrato = CONTRATO_MODELOS_XLSX[tipo];
  if (tipo === 'CATALOGO') {
    return serializarWorkbook([
      { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('CATALOGO') },
      { nome: 'CATEGORIAS', linhas: [[...contrato.cabecalhosPorAba.CATEGORIAS]] },
      { nome: 'PRODUTOS', linhas: [[...contrato.cabecalhosPorAba.PRODUTOS]] },
    ]);
  }
  if (tipo === 'VENDAS_HISTORICAS') {
    return serializarWorkbook([
      { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('VENDAS_HISTORICAS') },
      { nome: 'VENDAS', linhas: [[...contrato.cabecalhosPorAba.VENDAS]] },
    ]);
  }
  return serializarWorkbook([
    { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('POSICAO_ESTOQUE') },
    { nome: 'ESTOQUE', linhas: [[...contrato.cabecalhosPorAba.ESTOQUE]] },
  ]);
}

export function gerarExportacaoCatalogoXlsxBytes(
  categorias: Categoria[],
  produtos: Produto[],
): Uint8Array {
  const contrato = CONTRATO_MODELOS_XLSX.CATALOGO;
  const catLinhas: unknown[][] = [
    [...contrato.cabecalhosPorAba.CATEGORIAS],
    ...categorias.map((c) => [c.nome, c.ativa ? 'SIM' : 'NAO']),
  ];
  const prodLinhas: unknown[][] = [
    [...contrato.cabecalhosPorAba.PRODUTOS],
    ...produtos.map((p) => [
      p.codigoReferencia,
      p.nome,
      p.categoriaNome ?? '',
      p.unidadeMedida,
      Number(p.precoVendaAtual.toFixed(2)),
      p.custoUnitarioAtual === null ? '' : Number(p.custoUnitarioAtual.toFixed(2)),
      Number(p.estoqueMinimo.toFixed(p.unidadeMedida === 'un' ? 0 : 3)),
      p.ativo ? 'SIM' : 'NAO',
    ]),
  ];
  return serializarWorkbook([
    { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('CATALOGO') },
    { nome: 'CATEGORIAS', linhas: catLinhas },
    { nome: 'PRODUTOS', linhas: prodLinhas },
  ]);
}

export function gerarExportacaoVendasXlsxBytes(rows: ExportacaoVendaEstruturadaRow[]): Uint8Array {
  const contrato = CONTRATO_MODELOS_XLSX.VENDAS_HISTORICAS;
  const vendasLinhas: unknown[][] = [
    [...contrato.cabecalhosPorAba.VENDAS],
    ...rows.map((r) => [
      r.codigoVendaExterno,
      formatarTimestampParaPlanilha(r.dataHora),
      r.situacao,
      r.situacao === 'CANCELLED' ? formatarTimestampParaPlanilha(r.canceladaEm) : '',
      r.situacao === 'CANCELLED' ? (r.motivoCancelamento ?? '') : '',
      r.codigoItemExterno,
      r.produtoCodigoReferencia,
      Number(r.quantidade.toFixed(3)),
      Number(r.precoUnitarioPraticado.toFixed(2)),
      Number(r.descontoTotal.toFixed(2)),
      r.custoUnitarioNoMomento === null ? '' : Number(r.custoUnitarioNoMomento.toFixed(2)),
    ]),
  ];
  return serializarWorkbook([
    { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('VENDAS_HISTORICAS') },
    { nome: 'VENDAS', linhas: vendasLinhas },
  ]);
}

export function gerarExportacaoEstoqueXlsxBytes(saldos: SaldoProdutoEstoque[]): Uint8Array {
  const contrato = CONTRATO_MODELOS_XLSX.POSICAO_ESTOQUE;
  const estoqueLinhas: unknown[][] = [
    [...contrato.cabecalhosPorAba.ESTOQUE],
    ...saldos.map((s) => [
      s.codigoReferencia,
      s.nome,
      s.unidadeMedida,
      Number(s.estoqueAtual.toFixed(s.unidadeMedida === 'un' ? 0 : 3)),
      '',
    ]),
  ];
  return serializarWorkbook([
    { nome: 'INSTRUCOES', linhas: montarAbaInstrucoes('POSICAO_ESTOQUE') },
    { nome: 'ESTOQUE', linhas: estoqueLinhas },
  ]);
}

function extrairMatrizAba(wb: XLSX.WorkBook, nomeAba: string): unknown[][] {
  const ws = wb.Sheets[nomeAba];
  if (!ws) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
  });
}

function extrairIndiceCabecalhos(
  matriz: unknown[][],
  aba: string,
  obrigatorios: readonly string[],
  ocorrencias: OcorrenciaValidacaoPlanilha[],
): { mapa: Record<string, number>; cabecalhosNormalizados: string[] } {
  const headerRow = matriz[0] ?? [];
  const cabecalhosNormalizados = headerRow.map((h) => textoCelula(h).toLowerCase());
  const mapa: Record<string, number> = {};
  cabecalhosNormalizados.forEach((col, idx) => {
    if (col && !(col in mapa)) {
      mapa[col] = idx;
    }
  });

  for (const colObrigatoria of obrigatorios) {
    if (!(colObrigatoria in mapa)) {
      ocorrencias.push({
        aba,
        linha: 1,
        coluna: colObrigatoria,
        severidade: 'ERROR',
        codigo: 'MISSING_COLUMN',
        mensagem: `Aba ${aba}: coluna obrigatória "${colObrigatoria}" ausente no cabeçalho.`,
      });
    }
  }

  return { mapa, cabecalhosNormalizados };
}

function linhaVazia(row: unknown[]): boolean {
  return row.every((cell) => textoCelula(cell) === '');
}

export function lerArquivoXlsxParaModelo(params: {
  nomeArquivo: string;
  buffer: ArrayBuffer | Uint8Array;
  tipoEsperado: TipoDadosImportacao;
}): LeituraModeloXlsxResultado {
  const { nomeArquivo, tipoEsperado } = params;
  const bytes = params.buffer instanceof Uint8Array ? params.buffer : new Uint8Array(params.buffer);

  const metadadosVazios: MetadadosArquivoImportacao = {
    tipo_modelo: tipoEsperado,
    versao_modelo: '',
    abas: [],
    cabecalhos: {},
  };

  const erroAssinatura = verificarAssinaturaXlsx(nomeArquivo, bytes);
  if (erroAssinatura) {
    return {
      ok: false,
      tipoDados: tipoEsperado,
      versaoModelo: '',
      metadadosArquivo: metadadosVazios,
      ocorrencias: [
        {
          aba: 'ARQUIVO',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'INVALID_FILE_FORMAT',
          mensagem: erroAssinatura,
        },
      ],
      categorias: [],
      produtos: [],
      vendasLinhas: [],
      posicoesEstoque: [],
    };
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: 'array', raw: true });
  } catch {
    return {
      ok: false,
      tipoDados: tipoEsperado,
      versaoModelo: '',
      metadadosArquivo: metadadosVazios,
      ocorrencias: [
        {
          aba: 'ARQUIVO',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'CORRUPTED_XLSX',
          mensagem:
            'Não foi possível ler o arquivo XLSX. Verifique se a planilha não está corrompida.',
        },
      ],
      categorias: [],
      produtos: [],
      vendasLinhas: [],
      posicoesEstoque: [],
    };
  }

  const ocorrencias: OcorrenciaValidacaoPlanilha[] = [];
  const contrato = CONTRATO_MODELOS_XLSX[tipoEsperado];
  const abasPresentes = wb.SheetNames ?? [];

  for (const abaReq of contrato.abasObrigatorias) {
    if (!abasPresentes.includes(abaReq)) {
      ocorrencias.push({
        aba: abaReq,
        linha: null,
        coluna: null,
        severidade: 'ERROR',
        codigo: 'MISSING_SHEET',
        mensagem: `Aba obrigatória "${abaReq}" não encontrada no arquivo.`,
      });
    }
  }

  let tipoArquivo = '';
  let versaoArquivo = '';
  if (abasPresentes.includes('INSTRUCOES')) {
    const instMatriz = extrairMatrizAba(wb, 'INSTRUCOES');
    for (const row of instMatriz) {
      const chave = textoCelula(row[0]).toLowerCase();
      const val = textoCelula(row[1]);
      if (chave === 'tipo_modelo') tipoArquivo = val;
      if (chave === 'versao_modelo') versaoArquivo = val;
    }

    if (!tipoArquivo || tipoArquivo !== tipoEsperado) {
      ocorrencias.push({
        aba: 'INSTRUCOES',
        linha: 1,
        coluna: 'tipo_modelo',
        severidade: 'ERROR',
        codigo: 'MODEL_TYPE_MISMATCH',
        mensagem: `O arquivo identificado como "${tipoArquivo || 'desconhecido'}" não corresponde ao tipo selecionado (${tipoEsperado}).`,
      });
    }

    if (!versaoArquivo || versaoArquivo !== MOD004_VERSAO_MODELO) {
      ocorrencias.push({
        aba: 'INSTRUCOES',
        linha: 2,
        coluna: 'versao_modelo',
        severidade: 'ERROR',
        codigo: 'INCOMPATIBLE_VERSION',
        mensagem: `Versão do modelo "${versaoArquivo || 'ausente'}" incompatível com a versão oficial ${MOD004_VERSAO_MODELO}. Baixe um modelo atualizado.`,
      });
    }
  }

  const cabecalhos: Record<string, string[]> = {};
  const categorias: CatalogoCategoriaPlanilha[] = [];
  const produtos: CatalogoProdutoPlanilha[] = [];
  const vendasLinhas: VendaHistoricaLinhaPlanilha[] = [];
  const posicoesEstoque: PosicaoEstoquePlanilha[] = [];

  if (ocorrencias.length > 0) {
    return {
      ok: false,
      tipoDados: tipoEsperado,
      versaoModelo: versaoArquivo,
      metadadosArquivo: {
        tipo_modelo: (tipoArquivo as TipoDadosImportacao) || tipoEsperado,
        versao_modelo: versaoArquivo,
        abas: abasPresentes,
        cabecalhos,
      },
      ocorrencias,
      categorias,
      produtos,
      vendasLinhas,
      posicoesEstoque,
    };
  }

  if (tipoEsperado === 'CATALOGO') {
    const matCat = extrairMatrizAba(wb, 'CATEGORIAS');
    const hdrCat = extrairIndiceCabecalhos(
      matCat,
      'CATEGORIAS',
      contrato.cabecalhosPorAba.CATEGORIAS,
      ocorrencias,
    );
    cabecalhos.CATEGORIAS = hdrCat.cabecalhosNormalizados;

    const matProd = extrairMatrizAba(wb, 'PRODUTOS');
    const hdrProd = extrairIndiceCabecalhos(
      matProd,
      'PRODUTOS',
      contrato.cabecalhosPorAba.PRODUTOS,
      ocorrencias,
    );
    cabecalhos.PRODUTOS = hdrProd.cabecalhosNormalizados;

    if (ocorrencias.length === 0) {
      for (let i = 1; i < matCat.length; i++) {
        const row = matCat[i];
        if (linhaVazia(row)) continue;
        const linha = i + 1;
        const nome = normalizarEspacos(textoCelula(row[hdrCat.mapa.nome]));
        if (nome.length < 2 || nome.length > 100) {
          ocorrencias.push({
            aba: 'CATEGORIAS',
            linha,
            coluna: 'nome',
            severidade: 'ERROR',
            codigo: 'INVALID_CATEGORY_NAME',
            mensagem: `Aba CATEGORIAS, linha ${linha}: nome da categoria deve ter entre 2 e 100 caracteres.`,
          });
          continue;
        }
        const ativaRaw = row[hdrCat.mapa.ativa];
        const ativaRes =
          textoCelula(ativaRaw) === ''
            ? { ok: true as const, value: true }
            : parseBooleanoPlanilha(ativaRaw);
        if (!ativaRes.ok) {
          ocorrencias.push({
            aba: 'CATEGORIAS',
            linha,
            coluna: 'ativa',
            severidade: 'ERROR',
            codigo: 'INVALID_BOOLEAN',
            mensagem: `Aba CATEGORIAS, linha ${linha}: valor inválido em "ativa" (use SIM ou NAO).`,
          });
          continue;
        }
        categorias.push({ linha, nome, ativa: ativaRes.value });
      }

      for (let i = 1; i < matProd.length; i++) {
        const row = matProd[i];
        if (linhaVazia(row)) continue;
        const linha = i + 1;
        const codigo = textoCelula(row[hdrProd.mapa.codigo_referencia]).toUpperCase();
        if (!CODIGO_PRODUTO_REGEX.test(codigo)) {
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha,
            coluna: 'codigo_referencia',
            severidade: 'ERROR',
            codigo: 'INVALID_PRODUCT_CODE',
            mensagem: `Aba PRODUTOS, linha ${linha}: codigo_referencia "${codigo}" inválido (2 a 40 caracteres A-Z, 0-9, _ ou -).`,
          });
          continue;
        }

        const nome = normalizarEspacos(textoCelula(row[hdrProd.mapa.nome]));
        if (nome.length < 2 || nome.length > 120) {
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha,
            coluna: 'nome',
            severidade: 'ERROR',
            codigo: 'INVALID_PRODUCT_NAME',
            mensagem: `Aba PRODUTOS, linha ${linha}: nome do produto deve ter entre 2 e 120 caracteres.`,
          });
          continue;
        }

        const catRaw = normalizarEspacos(textoCelula(row[hdrProd.mapa.categoria_nome]));
        const categoriaNome = catRaw === '' ? null : catRaw;

        const unidade = parseUnidadePlanilha(row[hdrProd.mapa.unidade_medida]);
        if (!unidade) {
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha,
            coluna: 'unidade_medida',
            severidade: 'ERROR',
            codigo: 'INVALID_UNIT',
            mensagem: `Aba PRODUTOS, linha ${linha}: unidade_medida deve ser un, kg, g, L, mL ou m.`,
          });
          continue;
        }

        const precoRes = parseNumeroPlanilha(row[hdrProd.mapa.preco_venda_atual], 2);
        if (!precoRes.ok || precoRes.value < 0) {
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha,
            coluna: 'preco_venda_atual',
            severidade: 'ERROR',
            codigo: 'INVALID_PRICE',
            mensagem: `Aba PRODUTOS, linha ${linha}: preco_venda_atual inválido (deve ser >= 0 com até 2 casas decimais).`,
          });
          continue;
        }

        const custoRaw = row[hdrProd.mapa.custo_unitario_atual];
        let custo: number | null = null;
        if (textoCelula(custoRaw) !== '') {
          const custoRes = parseNumeroPlanilha(custoRaw, 2);
          if (!custoRes.ok || custoRes.value < 0) {
            ocorrencias.push({
              aba: 'PRODUTOS',
              linha,
              coluna: 'custo_unitario_atual',
              severidade: 'ERROR',
              codigo: 'INVALID_COST',
              mensagem: `Aba PRODUTOS, linha ${linha}: custo_unitario_atual inválido (deve ser >= 0 com até 2 casas decimais).`,
            });
            continue;
          }
          custo = custoRes.value;
        }

        const estMinRaw = row[hdrProd.mapa.estoque_minimo];
        let estMin = 0;
        if (textoCelula(estMinRaw) !== '') {
          const estMinRes = parseNumeroPlanilha(estMinRaw, unidade === 'un' ? 0 : 3);
          if (!estMinRes.ok || estMinRes.value < 0) {
            ocorrencias.push({
              aba: 'PRODUTOS',
              linha,
              coluna: 'estoque_minimo',
              severidade: 'ERROR',
              codigo: 'INVALID_MIN_STOCK',
              mensagem:
                unidade === 'un'
                  ? `Aba PRODUTOS, linha ${linha}: estoque_minimo para "un" deve ser inteiro >= 0.`
                  : `Aba PRODUTOS, linha ${linha}: estoque_minimo inválido (deve ser >= 0 com até 3 casas decimais).`,
            });
            continue;
          }
          estMin = estMinRes.value;
        }

        const ativoRaw = row[hdrProd.mapa.ativo];
        const ativoRes =
          textoCelula(ativoRaw) === ''
            ? { ok: true as const, value: true }
            : parseBooleanoPlanilha(ativoRaw);
        if (!ativoRes.ok) {
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha,
            coluna: 'ativo',
            severidade: 'ERROR',
            codigo: 'INVALID_BOOLEAN',
            mensagem: `Aba PRODUTOS, linha ${linha}: valor inválido em "ativo" (use SIM ou NAO).`,
          });
          continue;
        }

        produtos.push({
          linha,
          codigo_referencia: codigo,
          nome,
          categoria_nome: categoriaNome,
          unidade_medida: unidade,
          preco_venda_atual: precoRes.value,
          custo_unitario_atual: custo,
          estoque_minimo: estMin,
          ativo: ativoRes.value,
        });
      }

      if (categorias.length === 0 && produtos.length === 0 && ocorrencias.length === 0) {
        ocorrencias.push({
          aba: 'PRODUTOS',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'EMPTY_WORKBOOK',
          mensagem: 'A planilha de catálogo não contém linhas de categorias ou produtos.',
        });
      }
      if (categorias.length + produtos.length > LIMITE_LINHAS_LOTE) {
        ocorrencias.push({
          aba: 'PRODUTOS',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'ROW_LIMIT_EXCEEDED',
          mensagem: `O lote excede o limite operacional de ${LIMITE_LINHAS_LOTE} registros por transação.`,
        });
      }
    }
  } else if (tipoEsperado === 'VENDAS_HISTORICAS') {
    const matVendas = extrairMatrizAba(wb, 'VENDAS');
    const hdrVendas = extrairIndiceCabecalhos(
      matVendas,
      'VENDAS',
      contrato.cabecalhosPorAba.VENDAS,
      ocorrencias,
    );
    cabecalhos.VENDAS = hdrVendas.cabecalhosNormalizados;

    if (ocorrencias.length === 0) {
      for (let i = 1; i < matVendas.length; i++) {
        const row = matVendas[i];
        if (linhaVazia(row)) continue;
        const linha = i + 1;

        const codVenda = textoCelula(row[hdrVendas.mapa.codigo_venda_externo]);
        if (codVenda.length < 1 || codVenda.length > 80) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'codigo_venda_externo',
            severidade: 'ERROR',
            codigo: 'INVALID_SALE_CODE',
            mensagem: `Aba VENDAS, linha ${linha}: codigo_venda_externo obrigatório (1 a 80 caracteres).`,
          });
          continue;
        }

        const dataHora = parseDataHoraPlanilha(row[hdrVendas.mapa.data_hora]);
        if (!dataHora) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'data_hora',
            severidade: 'ERROR',
            codigo: 'INVALID_DATETIME',
            mensagem: `Aba VENDAS, linha ${linha}: data_hora inválida (use AAAA-MM-DD HH:mm:ss, DD/MM/AAAA HH:mm ou ISO).`,
          });
          continue;
        }

        const situacaoRaw = textoCelula(row[hdrVendas.mapa.situacao]).toUpperCase();
        if (situacaoRaw !== 'COMPLETED' && situacaoRaw !== 'CANCELLED') {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'situacao',
            severidade: 'ERROR',
            codigo: 'INVALID_SALE_STATUS',
            mensagem: `Aba VENDAS, linha ${linha}: situacao deve ser COMPLETED ou CANCELLED.`,
          });
          continue;
        }

        const canceladaRaw = row[hdrVendas.mapa.cancelada_em];
        const canceladaEm =
          textoCelula(canceladaRaw) === '' ? null : parseDataHoraPlanilha(canceladaRaw);
        const motivoCancelamento = normalizarEspacos(
          textoCelula(row[hdrVendas.mapa.motivo_cancelamento]),
        );

        if (situacaoRaw === 'CANCELLED') {
          if (!canceladaEm) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha,
              coluna: 'cancelada_em',
              severidade: 'ERROR',
              codigo: 'MISSING_CANCEL_DATE',
              mensagem: `Aba VENDAS, linha ${linha}: venda CANCELLED exige cancelada_em válida.`,
            });
            continue;
          }
          if (Date.parse(canceladaEm) < Date.parse(dataHora)) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha,
              coluna: 'cancelada_em',
              severidade: 'ERROR',
              codigo: 'INVALID_CANCEL_DATE',
              mensagem: `Aba VENDAS, linha ${linha}: cancelada_em não pode ser anterior a data_hora.`,
            });
            continue;
          }
          if (motivoCancelamento.length < 3) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha,
              coluna: 'motivo_cancelamento',
              severidade: 'ERROR',
              codigo: 'MISSING_CANCEL_REASON',
              mensagem: `Aba VENDAS, linha ${linha}: venda CANCELLED exige motivo_cancelamento com pelo menos 3 caracteres.`,
            });
            continue;
          }
        } else if (textoCelula(canceladaRaw) !== '' || motivoCancelamento !== '') {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'situacao',
            severidade: 'ERROR',
            codigo: 'INCONSISTENT_COMPLETED_SALE',
            mensagem: `Aba VENDAS, linha ${linha}: venda COMPLETED não pode informar cancelada_em ou motivo_cancelamento.`,
          });
          continue;
        }

        const codItem = textoCelula(row[hdrVendas.mapa.codigo_item_externo]);
        if (codItem.length < 1 || codItem.length > 80) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'codigo_item_externo',
            severidade: 'ERROR',
            codigo: 'INVALID_ITEM_CODE',
            mensagem: `Aba VENDAS, linha ${linha}: codigo_item_externo obrigatório (1 a 80 caracteres).`,
          });
          continue;
        }

        const codProd = textoCelula(row[hdrVendas.mapa.produto_codigo_referencia]).toUpperCase();
        if (!codProd) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'produto_codigo_referencia',
            severidade: 'ERROR',
            codigo: 'MISSING_PRODUCT_REF',
            mensagem: `Aba VENDAS, linha ${linha}: produto_codigo_referencia obrigatório.`,
          });
          continue;
        }

        const qtdRes = parseNumeroPlanilha(row[hdrVendas.mapa.quantidade], 3);
        if (!qtdRes.ok || qtdRes.value <= 0) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'quantidade',
            severidade: 'ERROR',
            codigo: 'INVALID_QUANTITY',
            mensagem: `Aba VENDAS, linha ${linha}: quantidade inválida (deve ser > 0 com até 3 casas decimais).`,
          });
          continue;
        }

        const precoRes = parseNumeroPlanilha(row[hdrVendas.mapa.preco_unitario_praticado], 2);
        if (!precoRes.ok || precoRes.value < 0) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha,
            coluna: 'preco_unitario_praticado',
            severidade: 'ERROR',
            codigo: 'INVALID_PRICE',
            mensagem: `Aba VENDAS, linha ${linha}: preco_unitario_praticado inválido.`,
          });
          continue;
        }

        const descRaw = row[hdrVendas.mapa.desconto_total];
        let desconto = 0;
        if (textoCelula(descRaw) !== '') {
          const descRes = parseNumeroPlanilha(descRaw, 2);
          if (!descRes.ok || descRes.value < 0) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha,
              coluna: 'desconto_total',
              severidade: 'ERROR',
              codigo: 'INVALID_DISCOUNT',
              mensagem: `Aba VENDAS, linha ${linha}: desconto_total inválido.`,
            });
            continue;
          }
          desconto = descRes.value;
        }

        const custoRaw = row[hdrVendas.mapa.custo_unitario_no_momento];
        let custo: number | null = null;
        if (textoCelula(custoRaw) !== '') {
          const custoRes = parseNumeroPlanilha(custoRaw, 2);
          if (!custoRes.ok || custoRes.value < 0) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha,
              coluna: 'custo_unitario_no_momento',
              severidade: 'ERROR',
              codigo: 'INVALID_COST',
              mensagem: `Aba VENDAS, linha ${linha}: custo_unitario_no_momento inválido.`,
            });
            continue;
          }
          custo = custoRes.value;
        }

        vendasLinhas.push({
          linha,
          codigo_venda_externo: codVenda,
          data_hora: dataHora,
          situacao: situacaoRaw,
          cancelada_em: canceladaEm,
          motivo_cancelamento: situacaoRaw === 'CANCELLED' ? motivoCancelamento : null,
          codigo_item_externo: codItem,
          produto_codigo_referencia: codProd,
          quantidade: qtdRes.value,
          preco_unitario_praticado: precoRes.value,
          desconto_total: desconto,
          custo_unitario_no_momento: custo,
        });
      }

      if (vendasLinhas.length === 0 && ocorrencias.length === 0) {
        ocorrencias.push({
          aba: 'VENDAS',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'EMPTY_WORKBOOK',
          mensagem: 'A aba VENDAS não contém linhas para importar.',
        });
      }
      if (vendasLinhas.length > LIMITE_LINHAS_LOTE) {
        ocorrencias.push({
          aba: 'VENDAS',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'ROW_LIMIT_EXCEEDED',
          mensagem: `O lote excede o limite operacional de ${LIMITE_LINHAS_LOTE} linhas por transação.`,
        });
      }
    }
  } else if (tipoEsperado === 'POSICAO_ESTOQUE') {
    const matEst = extrairMatrizAba(wb, 'ESTOQUE');
    const hdrEst = extrairIndiceCabecalhos(
      matEst,
      'ESTOQUE',
      contrato.cabecalhosPorAba.ESTOQUE,
      ocorrencias,
    );
    cabecalhos.ESTOQUE = hdrEst.cabecalhosNormalizados;

    if (ocorrencias.length === 0) {
      for (let i = 1; i < matEst.length; i++) {
        const row = matEst[i];
        if (linhaVazia(row)) continue;
        const linha = i + 1;

        const cod = textoCelula(row[hdrEst.mapa.codigo_referencia]).toUpperCase();
        if (!cod) {
          ocorrencias.push({
            aba: 'ESTOQUE',
            linha,
            coluna: 'codigo_referencia',
            severidade: 'ERROR',
            codigo: 'MISSING_PRODUCT_REF',
            mensagem: `Aba ESTOQUE, linha ${linha}: codigo_referencia obrigatório.`,
          });
          continue;
        }

        const prodNome = normalizarEspacos(textoCelula(row[hdrEst.mapa.produto_nome])) || null;
        const unidadeRaw = textoCelula(row[hdrEst.mapa.unidade_medida]);
        let unidade: string | null = null;
        if (unidadeRaw !== '') {
          const parsedUnit = parseUnidadePlanilha(unidadeRaw);
          if (!parsedUnit) {
            ocorrencias.push({
              aba: 'ESTOQUE',
              linha,
              coluna: 'unidade_medida',
              severidade: 'ERROR',
              codigo: 'INVALID_UNIT',
              mensagem: `Aba ESTOQUE, linha ${linha}: unidade_medida "${unidadeRaw}" inválida.`,
            });
            continue;
          }
          unidade = parsedUnit;
        }

        const qtdRes = parseNumeroPlanilha(row[hdrEst.mapa.quantidade_atual], 3);
        if (!qtdRes.ok || qtdRes.value < 0) {
          ocorrencias.push({
            aba: 'ESTOQUE',
            linha,
            coluna: 'quantidade_atual',
            severidade: 'ERROR',
            codigo: 'INVALID_QUANTITY',
            mensagem: `Aba ESTOQUE, linha ${linha}: quantidade_atual inválida (deve ser >= 0 com até 3 casas decimais).`,
          });
          continue;
        }

        const obs = normalizarEspacos(textoCelula(row[hdrEst.mapa.observacao])) || null;

        posicoesEstoque.push({
          linha,
          codigo_referencia: cod,
          produto_nome: prodNome,
          unidade_medida: unidade,
          quantidade_atual: qtdRes.value,
          observacao: obs,
        });
      }

      if (posicoesEstoque.length === 0 && ocorrencias.length === 0) {
        ocorrencias.push({
          aba: 'ESTOQUE',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'EMPTY_WORKBOOK',
          mensagem: 'A aba ESTOQUE não contém linhas de saldo para importar.',
        });
      }
      if (posicoesEstoque.length > LIMITE_LINHAS_LOTE) {
        ocorrencias.push({
          aba: 'ESTOQUE',
          linha: null,
          coluna: null,
          severidade: 'ERROR',
          codigo: 'ROW_LIMIT_EXCEEDED',
          mensagem: `O lote excede o limite operacional de ${LIMITE_LINHAS_LOTE} registros por transação.`,
        });
      }
    }
  }

  return {
    ok: ocorrencias.filter((o) => o.severidade === 'ERROR').length === 0,
    tipoDados: tipoEsperado,
    versaoModelo: versaoArquivo,
    metadadosArquivo: {
      tipo_modelo: tipoEsperado,
      versao_modelo: versaoArquivo,
      abas: abasPresentes,
      cabecalhos,
    },
    ocorrencias,
    categorias,
    produtos,
    vendasLinhas,
    posicoesEstoque,
  };
}
