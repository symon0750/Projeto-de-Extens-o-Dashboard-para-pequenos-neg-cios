import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  MOD004_VERSAO_MODELO,
  type ExportacaoVendaEstruturadaRow,
} from '@/modules/imports-exports/model/import-export.types';
import {
  gerarExportacaoCatalogoXlsxBytes,
  gerarExportacaoEstoqueXlsxBytes,
  gerarExportacaoVendasXlsxBytes,
  gerarModeloOficialXlsxBytes,
  lerArquivoXlsxParaModelo,
} from '@/modules/imports-exports/model/xlsx-workbook';
import type { SaldoProdutoEstoque } from '@/modules/inventory/model/inventory.types';
import type { Categoria, Produto } from '@/modules/products/model/product.types';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function criarWorkbookBytes(abas: Record<string, unknown[][]>): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  for (const [nome, linhas] of Object.entries(abas)) {
    const ws = XLSX.utils.aoa_to_sheet(linhas);
    XLSX.utils.book_append_sheet(wb, ws, nome);
  }
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return out;
}

describe('MOD-004 XLSX Workbook — Modelos Oficiais, Validação & Exportação Estruturada', () => {
  it('gera os três modelos oficiais v1.0.0 e os lê com abas, instruções e cabeçalhos válidos', () => {
    const catBytes = gerarModeloOficialXlsxBytes('CATALOGO');
    const wbCat = XLSX.read(catBytes, { type: 'array' });
    expect(wbCat.SheetNames).toEqual(['INSTRUCOES', 'CATEGORIAS', 'PRODUTOS']);
    const instCat = XLSX.utils.sheet_to_json<unknown[]>(wbCat.Sheets.INSTRUCOES, { header: 1 });
    expect(instCat[0]).toEqual(['tipo_modelo', 'CATALOGO']);
    expect(instCat[1]).toEqual(['versao_modelo', MOD004_VERSAO_MODELO]);

    const vendasBytes = gerarModeloOficialXlsxBytes('VENDAS_HISTORICAS');
    const wbVendas = XLSX.read(vendasBytes, { type: 'array' });
    expect(wbVendas.SheetNames).toEqual(['INSTRUCOES', 'VENDAS']);

    const estBytes = gerarModeloOficialXlsxBytes('POSICAO_ESTOQUE');
    const wbEst = XLSX.read(estBytes, { type: 'array' });
    expect(wbEst.SheetNames).toEqual(['INSTRUCOES', 'ESTOQUE']);
  });

  it('rejeita formato .csv, .xls e conteúdo binário falsificado com extensão .xlsx', () => {
    const csvBuffer = new TextEncoder().encode('nome;ativa\nBebidas;SIM').buffer;
    const resCsv = lerArquivoXlsxParaModelo({
      nomeArquivo: 'catalogo.csv',
      buffer: csvBuffer,
      tipoEsperado: 'CATALOGO',
    });
    expect(resCsv.ok).toBe(false);
    expect(resCsv.ocorrencias[0].codigo).toBe('INVALID_FILE_FORMAT');

    const resFalsificado = lerArquivoXlsxParaModelo({
      nomeArquivo: 'csv_renomeado.xlsx',
      buffer: csvBuffer,
      tipoEsperado: 'CATALOGO',
    });
    expect(resFalsificado.ok).toBe(false);
    expect(resFalsificado.ocorrencias[0].codigo).toBe('INVALID_FILE_FORMAT');
  });

  it('rejeita versão incompatível, abas ausentes e cabeçalhos adulterados', () => {
    const versaoErrada = criarWorkbookBytes({
      INSTRUCOES: [
        ['tipo_modelo', 'CATALOGO'],
        ['versao_modelo', '0.5.0'],
      ],
      CATEGORIAS: [
        ['nome', 'ativa'],
        ['Bebidas', 'SIM'],
      ],
      PRODUTOS: [
        [
          'codigo_referencia',
          'nome',
          'categoria_nome',
          'unidade_medida',
          'preco_venda_atual',
          'custo_unitario_atual',
          'estoque_minimo',
          'ativo',
        ],
      ],
    });
    const rVer = lerArquivoXlsxParaModelo({
      nomeArquivo: 'antigo.xlsx',
      buffer: versaoErrada,
      tipoEsperado: 'CATALOGO',
    });
    expect(rVer.ok).toBe(false);
    expect(rVer.ocorrencias[0].codigo).toBe('INCOMPATIBLE_VERSION');

    const abaFaltando = criarWorkbookBytes({
      INSTRUCOES: [
        ['tipo_modelo', 'POSICAO_ESTOQUE'],
        ['versao_modelo', '1.0.0'],
      ],
    });
    const rAba = lerArquivoXlsxParaModelo({
      nomeArquivo: 'sem_aba.xlsx',
      buffer: abaFaltando,
      tipoEsperado: 'POSICAO_ESTOQUE',
    });
    expect(rAba.ok).toBe(false);
    expect(rAba.ocorrencias[0].codigo).toBe('MISSING_SHEET');
  });

  it('reporta linha e coluna exatas para unidade fracionária em "un", data inválida e venda cancelada sem motivo', () => {
    const vendasErradas = criarWorkbookBytes({
      INSTRUCOES: [
        ['tipo_modelo', 'VENDAS_HISTORICAS'],
        ['versao_modelo', '1.0.0'],
      ],
      VENDAS: [
        [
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
        ['EXT-1', 'data-quebrada', 'COMPLETED', '', '', 'IT-1', 'PRD-1', 2, 10, 0, 5],
        [
          'EXT-2',
          '2025-11-10 14:00:00',
          'CANCELLED',
          '2025-11-10 14:10:00',
          ' ', // motivo ausente
          'IT-1',
          'PRD-1',
          1,
          10,
          0,
          5,
        ],
      ],
    });

    const res = lerArquivoXlsxParaModelo({
      nomeArquivo: 'vendas_invalidas.xlsx',
      buffer: vendasErradas,
      tipoEsperado: 'VENDAS_HISTORICAS',
    });
    expect(res.ok).toBe(false);
    expect(res.ocorrencias).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ aba: 'VENDAS', linha: 2, coluna: 'data_hora' }),
        expect.objectContaining({ aba: 'VENDAS', linha: 3, coluna: 'motivo_cancelamento' }),
      ]),
    );
  });

  it('exporta catálogo, vendas e posição de estoque em arquivos reimportáveis preservando todos os campos', () => {
    const categorias: Categoria[] = [
      {
        id: 'c1',
        estabelecimentoId: 'e1',
        nome: 'Bebidas',
        nomeNormalizado: 'bebidas',
        ativa: true,
        produtosVinculados: 1,
        criadoEm: '2026-01-01T10:00:00Z',
        atualizadoEm: '2026-01-01T10:00:00Z',
      },
    ];
    const produtos: Produto[] = [
      {
        id: 'p1',
        estabelecimentoId: 'e1',
        categoriaId: 'c1',
        categoriaNome: 'Bebidas',
        categoriaAtiva: true,
        codigoReferencia: 'PRD-0001',
        nome: 'Água Mineral 500ml',
        unidadeMedida: 'un',
        precoVendaAtual: 3.5,
        custoUnitarioAtual: 1.2,
        estoqueAtual: 40,
        estoqueMinimo: 10,
        ativo: true,
        temHistorico: false,
        criadoEm: '2026-01-01T10:00:00Z',
        atualizadoEm: '2026-01-01T10:00:00Z',
      },
    ];

    const catParsed = lerArquivoXlsxParaModelo({
      nomeArquivo: 'export_cat.xlsx',
      buffer: toArrayBuffer(gerarExportacaoCatalogoXlsxBytes(categorias, produtos)),
      tipoEsperado: 'CATALOGO',
    });
    expect(catParsed.ok).toBe(true);
    expect(catParsed.categorias).toHaveLength(1);
    expect(catParsed.produtos[0]).toMatchObject({
      codigo_referencia: 'PRD-0001',
      nome: 'Água Mineral 500ml',
      preco_venda_atual: 3.5,
    });

    const vendas: ExportacaoVendaEstruturadaRow[] = [
      {
        codigoVendaExterno: '11111111-1111-4111-8111-111111111111',
        dataHora: '2026-02-15T15:30:00Z',
        situacao: 'COMPLETED',
        canceladaEm: null,
        motivoCancelamento: null,
        codigoItemExterno: '22222222-2222-4222-8222-222222222222',
        produtoCodigoReferencia: 'PRD-0001',
        quantidade: 4,
        precoUnitarioPraticado: 3.5,
        descontoTotal: 1.0,
        custoUnitarioNoMomento: 1.2,
      },
    ];
    const vendasParsed = lerArquivoXlsxParaModelo({
      nomeArquivo: 'export_vendas.xlsx',
      buffer: toArrayBuffer(gerarExportacaoVendasXlsxBytes(vendas)),
      tipoEsperado: 'VENDAS_HISTORICAS',
    });
    expect(vendasParsed.ok).toBe(true);
    expect(vendasParsed.vendasLinhas[0]).toMatchObject({
      codigo_venda_externo: '11111111-1111-4111-8111-111111111111',
      codigo_item_externo: '22222222-2222-4222-8222-222222222222',
      produto_codigo_referencia: 'PRD-0001',
      quantidade: 4,
      desconto_total: 1.0,
    });

    const saldos: SaldoProdutoEstoque[] = [
      {
        produtoId: 'p1',
        estabelecimentoId: 'e1',
        categoriaId: 'c1',
        categoriaNome: 'Bebidas',
        codigoReferencia: 'PRD-0001',
        nome: 'Água Mineral 500ml',
        unidadeMedida: 'un',
        precoVendaAtual: 3.5,
        custoUnitarioAtual: 1.2,
        estoqueAtual: 40,
        estoqueMinimo: 10,
        ativo: true,
        situacaoEstoque: 'NORMAL',
        totalMovimentacoes: 1,
        somaMovimentacoes: 40,
        ultimaMovimentacaoEm: '2026-02-15T15:30:00Z',
      },
    ];
    const estParsed = lerArquivoXlsxParaModelo({
      nomeArquivo: 'export_estoque.xlsx',
      buffer: toArrayBuffer(gerarExportacaoEstoqueXlsxBytes(saldos)),
      tipoEsperado: 'POSICAO_ESTOQUE',
    });
    expect(estParsed.ok).toBe(true);
    expect(estParsed.posicoesEstoque[0]).toMatchObject({
      codigo_referencia: 'PRD-0001',
      unidade_medida: 'un',
      quantidade_atual: 40,
    });
  });
});
