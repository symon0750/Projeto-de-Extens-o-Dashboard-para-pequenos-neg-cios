import type { IInventoryRepository } from '@/modules/inventory/service/inventory.repository';
import type { IProductRepository } from '@/modules/products/service/product.repository';
import {
  MOD004_VERSAO_MODELO,
  TIPO_DADOS_META,
  periodoVendasHistoricasSchema,
  type ItemPreviaImportacao,
  type LoteImportacao,
  type OcorrenciaValidacaoPlanilha,
  type PeriodoVendasHistoricasInput,
  type PreviaImportacao,
  type TipoDadosImportacao,
  type VendaHistoricaLinhaPlanilha,
} from '@/modules/imports-exports/model/import-export.types';
import {
  gerarExportacaoCatalogoXlsxBytes,
  gerarExportacaoEstoqueXlsxBytes,
  gerarExportacaoVendasXlsxBytes,
  gerarModeloOficialXlsxBytes,
  lerArquivoXlsxParaModelo,
  obterDataDiaFortaleza,
} from '@/modules/imports-exports/model/xlsx-workbook';
import type { IImportExportRepository } from '@/modules/imports-exports/service/import-export.repository';
import { calcularSubtotalItem, calcularValorBrutoItem } from '@/modules/sales/model/sales.types';
import { AppError } from '@/shared/types/errors';
import { obterDataAtualFortalezaISO } from '@/shared/utils/date';
import {
  formatarMoedaBRL,
  formatarQuantidade,
  normalizarEspacos,
  normalizarNomeCategoria,
} from '@/shared/utils/format';

export interface ArquivoEntradaPlanilha {
  name: string;
  arrayBuffer: () => Promise<ArrayBuffer>;
}

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function bytesParaBlobXlsx(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: XLSX_MIME });
}

function segundoEpoch(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return Math.trunc(ms / 1000);
}

export class ImportExportService {
  constructor(
    private readonly importExportRepository: IImportExportRepository,
    private readonly productRepository: IProductRepository,
    private readonly inventoryRepository: IInventoryRepository,
  ) {}

  gerarModeloOficial(tipo: TipoDadosImportacao): { blob: Blob; nomeArquivo: string } {
    const bytes = gerarModeloOficialXlsxBytes(tipo);
    return {
      blob: bytesParaBlobXlsx(bytes),
      nomeArquivo: TIPO_DADOS_META[tipo].nomeArquivoModelo,
    };
  }

  async listarLotes(): Promise<LoteImportacao[]> {
    return this.importExportRepository.listarLotes();
  }

  async previsualizarArquivo(params: {
    arquivo: ArquivoEntradaPlanilha;
    tipoEsperado: TipoDadosImportacao;
    periodoVendas?: Partial<PeriodoVendasHistoricasInput>;
  }): Promise<PreviaImportacao> {
    const buffer = await params.arquivo.arrayBuffer();
    const leitura = lerArquivoXlsxParaModelo({
      nomeArquivo: params.arquivo.name,
      buffer,
      tipoEsperado: params.tipoEsperado,
    });

    const ocorrencias: OcorrenciaValidacaoPlanilha[] = [...leitura.ocorrencias];
    const itens: ItemPreviaImportacao[] = [];

    if (!leitura.ok) {
      return {
        tipoDados: params.tipoEsperado,
        nomeArquivo: params.arquivo.name,
        versaoModelo: leitura.versaoModelo || MOD004_VERSAO_MODELO,
        metadadosArquivo: leitura.metadadosArquivo,
        totais: {
          novos: 0,
          duplicados: 0,
          semMovimentoZero: 0,
          avisos: ocorrencias.filter((o) => o.severidade === 'WARNING').length,
          erros: ocorrencias.filter((o) => o.severidade === 'ERROR').length,
        },
        ocorrencias,
        itens,
        podeConfirmar: false,
      };
    }

    if (params.tipoEsperado === 'CATALOGO') {
      const [categoriasDb, produtosDb] = await Promise.all([
        this.productRepository.listarCategorias(),
        this.productRepository.listarProdutos(),
      ]);

      const catDbMap = new Map(categoriasDb.map((c) => [c.nomeNormalizado, c]));
      const prodDbMap = new Map(produtosDb.map((p) => [p.codigoReferencia.toUpperCase(), p]));

      const catsArquivoMap = new Map<string, { nome: string; ativa: boolean; linha: number }>();
      const catsNovasMap = new Map<string, { nome: string; ativa: boolean }>();

      for (const cat of leitura.categorias) {
        const norm = normalizarNomeCategoria(cat.nome);
        const dupArq = catsArquivoMap.get(norm);
        if (dupArq) {
          if (dupArq.ativa !== cat.ativa) {
            const msg = `Aba CATEGORIAS, linha ${cat.linha}: conflito com linha ${dupArq.linha} (categoria "${cat.nome}" com estado divergente).`;
            ocorrencias.push({
              aba: 'CATEGORIAS',
              linha: cat.linha,
              coluna: 'ativa',
              severidade: 'ERROR',
              codigo: 'CATEGORY_FILE_CONFLICT',
              mensagem: msg,
            });
            itens.push({
              chave: `cat-err-${cat.linha}`,
              aba: 'CATEGORIAS',
              linha: cat.linha,
              status: 'ERROR',
              identificador: cat.nome,
              resumo: 'Conflito no arquivo',
              detalhe: msg,
            });
          } else {
            itens.push({
              chave: `cat-dup-arq-${cat.linha}`,
              aba: 'CATEGORIAS',
              linha: cat.linha,
              status: 'DUPLICATE_IDENTICAL',
              identificador: cat.nome,
              resumo: 'Categoria repetida no arquivo (ignorada)',
              detalhe: `Equivalente à linha ${dupArq.linha}.`,
            });
          }
          continue;
        }

        catsArquivoMap.set(norm, { nome: cat.nome, ativa: cat.ativa, linha: cat.linha });
        const existente = catDbMap.get(norm);
        if (existente) {
          if (existente.ativa !== cat.ativa) {
            const msg = `Aba CATEGORIAS, linha ${cat.linha}: categoria "${cat.nome}" já existe com estado diferente e não será sobrescrita.`;
            ocorrencias.push({
              aba: 'CATEGORIAS',
              linha: cat.linha,
              coluna: 'ativa',
              severidade: 'ERROR',
              codigo: 'CATEGORY_CONFLICT',
              mensagem: msg,
            });
            itens.push({
              chave: `cat-conf-${cat.linha}`,
              aba: 'CATEGORIAS',
              linha: cat.linha,
              status: 'ERROR',
              identificador: cat.nome,
              resumo: 'Conflito com cadastro existente',
              detalhe: msg,
            });
          } else {
            ocorrencias.push({
              aba: 'CATEGORIAS',
              linha: cat.linha,
              coluna: 'nome',
              severidade: 'WARNING',
              codigo: 'CATEGORY_REUSED',
              mensagem: `Categoria "${cat.nome}" já existe como "${existente.nome}" e será reutilizada.`,
            });
            itens.push({
              chave: `cat-dup-${cat.linha}`,
              aba: 'CATEGORIAS',
              linha: cat.linha,
              status: 'DUPLICATE_IDENTICAL',
              identificador: cat.nome,
              resumo: 'Categoria equivalente reutilizada',
              detalhe: `Cadastro existente: ${existente.nome}`,
            });
          }
        } else {
          catsNovasMap.set(norm, { nome: cat.nome, ativa: cat.ativa });
          itens.push({
            chave: `cat-new-${cat.linha}`,
            aba: 'CATEGORIAS',
            linha: cat.linha,
            status: 'NEW',
            identificador: cat.nome,
            resumo: 'Nova categoria',
            detalhe: cat.ativa ? 'Ativa' : 'Inativa',
          });
        }
      }

      const prodsArquivoMap = new Map<string, (typeof leitura.produtos)[number]>();

      for (const prod of leitura.produtos) {
        const cod = prod.codigo_referencia.toUpperCase();
        const catNorm = prod.categoria_nome ? normalizarNomeCategoria(prod.categoria_nome) : null;

        let catValida = true;
        let catAtiva = true;
        if (catNorm) {
          const catDb = catDbMap.get(catNorm);
          const catNova = catsNovasMap.get(catNorm);
          if (catDb) {
            catAtiva = catDb.ativa;
          } else if (catNova) {
            catAtiva = catNova.ativa;
          } else {
            catValida = false;
          }
        }

        if (!catValida) {
          const msg = `Aba PRODUTOS, linha ${prod.linha}: categoria "${prod.categoria_nome}" não existe no estabelecimento nem na aba CATEGORIAS.`;
          ocorrencias.push({
            aba: 'PRODUTOS',
            linha: prod.linha,
            coluna: 'categoria_nome',
            severidade: 'ERROR',
            codigo: 'CATEGORY_NOT_FOUND',
            mensagem: msg,
          });
          itens.push({
            chave: `prod-err-cat-${prod.linha}`,
            aba: 'PRODUTOS',
            linha: prod.linha,
            status: 'ERROR',
            identificador: `${cod} · ${prod.nome}`,
            resumo: 'Categoria ausente',
            detalhe: msg,
          });
          continue;
        }

        const prodArq = prodsArquivoMap.get(cod);
        if (prodArq) {
          const mesmoArq =
            prodArq.nome === prod.nome &&
            (prodArq.categoria_nome ? normalizarNomeCategoria(prodArq.categoria_nome) : null) ===
              catNorm &&
            prodArq.unidade_medida === prod.unidade_medida &&
            prodArq.preco_venda_atual === prod.preco_venda_atual &&
            prodArq.custo_unitario_atual === prod.custo_unitario_atual &&
            prodArq.estoque_minimo === prod.estoque_minimo &&
            prodArq.ativo === prod.ativo;

          if (!mesmoArq) {
            const msg = `Aba PRODUTOS, linha ${prod.linha}: código "${cod}" repetido no arquivo (linha ${prodArq.linha}) com conteúdo divergente.`;
            ocorrencias.push({
              aba: 'PRODUTOS',
              linha: prod.linha,
              coluna: 'codigo_referencia',
              severidade: 'ERROR',
              codigo: 'PRODUCT_FILE_CONFLICT',
              mensagem: msg,
            });
            itens.push({
              chave: `prod-conf-arq-${prod.linha}`,
              aba: 'PRODUTOS',
              linha: prod.linha,
              status: 'ERROR',
              identificador: `${cod} · ${prod.nome}`,
              resumo: 'Conflito no arquivo',
              detalhe: msg,
            });
          } else {
            itens.push({
              chave: `prod-dup-arq-${prod.linha}`,
              aba: 'PRODUTOS',
              linha: prod.linha,
              status: 'DUPLICATE_IDENTICAL',
              identificador: `${cod} · ${prod.nome}`,
              resumo: 'Produto repetido no arquivo (ignorado)',
              detalhe: `Idêntico à linha ${prodArq.linha}.`,
            });
          }
          continue;
        }

        prodsArquivoMap.set(cod, prod);
        const prodDb = prodDbMap.get(cod);

        if (prodDb) {
          const catDbNorm = prodDb.categoriaNome
            ? normalizarNomeCategoria(prodDb.categoriaNome)
            : null;
          const identico =
            prodDb.nome === prod.nome &&
            catDbNorm === catNorm &&
            prodDb.unidadeMedida === prod.unidade_medida &&
            Number(prodDb.precoVendaAtual.toFixed(2)) ===
              Number(prod.preco_venda_atual.toFixed(2)) &&
            (prodDb.custoUnitarioAtual === null
              ? prod.custo_unitario_atual === null
              : prod.custo_unitario_atual !== null &&
                Number(prodDb.custoUnitarioAtual.toFixed(2)) ===
                  Number(prod.custo_unitario_atual.toFixed(2))) &&
            Number(prodDb.estoqueMinimo.toFixed(3)) === Number(prod.estoque_minimo.toFixed(3)) &&
            prodDb.ativo === prod.ativo;

          if (identico) {
            itens.push({
              chave: `prod-dup-${prod.linha}`,
              aba: 'PRODUTOS',
              linha: prod.linha,
              status: 'DUPLICATE_IDENTICAL',
              identificador: `${cod} · ${prod.nome}`,
              resumo: 'Duplicidade idêntica (ignorado)',
              detalhe: `Já cadastrado com os mesmos atributos (${formatarMoedaBRL(prod.preco_venda_atual)}).`,
            });
          } else {
            const msg = `Aba PRODUTOS, linha ${prod.linha}: código "${cod}" já cadastrado como "${prodDb.nome}" com conteúdo divergente (não será sobrescrito).`;
            ocorrencias.push({
              aba: 'PRODUTOS',
              linha: prod.linha,
              coluna: 'codigo_referencia',
              severidade: 'ERROR',
              codigo: 'PRODUCT_CONFLICT',
              mensagem: msg,
            });
            itens.push({
              chave: `prod-conf-${prod.linha}`,
              aba: 'PRODUTOS',
              linha: prod.linha,
              status: 'ERROR',
              identificador: `${cod} · ${prod.nome}`,
              resumo: 'Conflito com produto existente',
              detalhe: msg,
            });
          }
        } else {
          if (catNorm && !catAtiva) {
            const msg = `Aba PRODUTOS, linha ${prod.linha}: categoria "${prod.categoria_nome}" está inativa e não pode receber novos produtos.`;
            ocorrencias.push({
              aba: 'PRODUTOS',
              linha: prod.linha,
              coluna: 'categoria_nome',
              severidade: 'ERROR',
              codigo: 'INACTIVE_CATEGORY',
              mensagem: msg,
            });
            itens.push({
              chave: `prod-err-inat-${prod.linha}`,
              aba: 'PRODUTOS',
              linha: prod.linha,
              status: 'ERROR',
              identificador: `${cod} · ${prod.nome}`,
              resumo: 'Categoria inativa',
              detalhe: msg,
            });
            continue;
          }

          itens.push({
            chave: `prod-new-${prod.linha}`,
            aba: 'PRODUTOS',
            linha: prod.linha,
            status: 'NEW',
            identificador: `${cod} · ${prod.nome}`,
            resumo: 'Novo produto (saldo inicial 0)',
            detalhe: `${prod.unidade_medida} · ${formatarMoedaBRL(prod.preco_venda_atual)}${prod.categoria_nome ? ` · ${prod.categoria_nome}` : ''}`,
          });
        }
      }

      const erros = ocorrencias.filter((o) => o.severidade === 'ERROR').length;
      const avisos = ocorrencias.filter((o) => o.severidade === 'WARNING').length;
      const novos = itens.filter((i) => i.status === 'NEW').length;
      const duplicados = itens.filter((i) => i.status === 'DUPLICATE_IDENTICAL').length;

      return {
        tipoDados: 'CATALOGO',
        nomeArquivo: params.arquivo.name,
        versaoModelo: leitura.versaoModelo,
        metadadosArquivo: leitura.metadadosArquivo,
        totais: { novos, duplicados, semMovimentoZero: 0, avisos, erros },
        ocorrencias,
        itens,
        podeConfirmar: erros === 0 && (novos > 0 || duplicados > 0),
        payloadCatalogo: {
          categorias: leitura.categorias,
          produtos: leitura.produtos,
        },
      };
    }

    if (params.tipoEsperado === 'VENDAS_HISTORICAS') {
      const hojeFortaleza = obterDataAtualFortalezaISO();
      const periodoParsed = periodoVendasHistoricasSchema.safeParse({
        periodoInicio: params.periodoVendas?.periodoInicio ?? '',
        periodoFim: params.periodoVendas?.periodoFim ?? '',
        historicoCompleto: params.periodoVendas?.historicoCompleto,
      });

      if (!periodoParsed.success) {
        ocorrencias.push({
          aba: 'PERIODO',
          linha: null,
          coluna: 'periodo_coberto',
          severidade: 'ERROR',
          codigo: 'INVALID_PERIOD',
          mensagem:
            periodoParsed.error.issues[0]?.message ??
            'Informe o período coberto (início e fim) e declare se o histórico está completo.',
        });
      } else if (periodoParsed.data.periodoFim > hojeFortaleza) {
        ocorrencias.push({
          aba: 'PERIODO',
          linha: null,
          coluna: 'periodo_fim',
          severidade: 'ERROR',
          codigo: 'FUTURE_PERIOD',
          mensagem: 'O período coberto por vendas históricas não pode terminar em data futura.',
        });
      }

      const [produtosDb, vendasExistentesRows] = await Promise.all([
        this.productRepository.listarProdutos(),
        this.importExportRepository.exportarVendasEstruturadas(),
      ]);

      const prodDbMap = new Map(produtosDb.map((p) => [p.codigoReferencia.toUpperCase(), p]));

      // Agrupa vendas existentes no banco para idempotência e detecção de conflito
      const vendasDbMap = new Map<
        string,
        {
          dataHoraSeg: number | null;
          situacao: string;
          canceladaEmSeg: number | null;
          motivoCancelamento: string | null;
          itens: Map<
            string,
            {
              produtoCodigo: string;
              quantidade: number;
              preco: number;
              desconto: number;
              custo: number | null;
            }
          >;
        }
      >();

      for (const r of vendasExistentesRows) {
        let entry = vendasDbMap.get(r.codigoVendaExterno);
        if (!entry) {
          entry = {
            dataHoraSeg: segundoEpoch(r.dataHora),
            situacao: r.situacao,
            canceladaEmSeg: segundoEpoch(r.canceladaEm),
            motivoCancelamento: r.motivoCancelamento
              ? normalizarEspacos(r.motivoCancelamento)
              : null,
            itens: new Map(),
          };
          vendasDbMap.set(r.codigoVendaExterno, entry);
        }
        entry.itens.set(r.codigoItemExterno, {
          produtoCodigo: r.produtoCodigoReferencia.toUpperCase(),
          quantidade: Number(r.quantidade.toFixed(3)),
          preco: Number(r.precoUnitarioPraticado.toFixed(2)),
          desconto: Number(r.descontoTotal.toFixed(2)),
          custo:
            r.custoUnitarioNoMomento === null ? null : Number(r.custoUnitarioNoMomento.toFixed(2)),
        });
      }

      // Valida linhas no arquivo e agrupa por codigo_venda_externo
      const vendasArqMap = new Map<
        string,
        {
          primeiraLinha: number;
          cabecalho: {
            dataHoraSeg: number | null;
            situacao: string;
            canceladaEmSeg: number | null;
            motivoCancelamento: string | null;
          };
          dataHora: string;
          situacao: string;
          itensMap: Map<string, VendaHistoricaLinhaPlanilha>;
          comErroLinha: boolean;
        }
      >();

      for (const row of leitura.vendasLinhas) {
        let erroLinha = false;

        if (Date.parse(row.data_hora) > Date.now() + 15 * 60_000) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha: row.linha,
            coluna: 'data_hora',
            severidade: 'ERROR',
            codigo: 'FUTURE_SALE_DATE',
            mensagem: `Aba VENDAS, linha ${row.linha}: data_hora da venda não pode estar no futuro.`,
          });
          erroLinha = true;
        } else if (periodoParsed.success) {
          const diaVenda = obterDataDiaFortaleza(row.data_hora);
          if (
            diaVenda < periodoParsed.data.periodoInicio ||
            diaVenda > periodoParsed.data.periodoFim
          ) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'data_hora',
              severidade: 'ERROR',
              codigo: 'SALE_OUTSIDE_PERIOD',
              mensagem: `Aba VENDAS, linha ${row.linha}: data da venda (${diaVenda}) está fora do período coberto declarado (${periodoParsed.data.periodoInicio} a ${periodoParsed.data.periodoFim}).`,
            });
            erroLinha = true;
          }
        }

        const prod = prodDbMap.get(row.produto_codigo_referencia.toUpperCase());
        if (!prod) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha: row.linha,
            coluna: 'produto_codigo_referencia',
            severidade: 'ERROR',
            codigo: 'PRODUCT_NOT_FOUND',
            mensagem: `Aba VENDAS, linha ${row.linha}: produto "${row.produto_codigo_referencia}" não está cadastrado no estabelecimento.`,
          });
          erroLinha = true;
        } else {
          if (prod.unidadeMedida === 'un' && !Number.isInteger(row.quantidade)) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'quantidade',
              severidade: 'ERROR',
              codigo: 'FRACTIONAL_UNIT_UN',
              mensagem: `Aba VENDAS, linha ${row.linha}: produto "${prod.nome}" (${prod.codigoReferencia}) possui unidade "un" e exige quantidade inteira.`,
            });
            erroLinha = true;
          }
          if (!prod.ativo) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'produto_codigo_referencia',
              severidade: 'WARNING',
              codigo: 'INACTIVE_HISTORICAL_PRODUCT',
              mensagem: `Aba VENDAS, linha ${row.linha}: produto "${prod.nome}" (${prod.codigoReferencia}) está inativo hoje, mas será aceito no histórico.`,
            });
          }
        }

        const bruto = calcularValorBrutoItem(row.quantidade, row.preco_unitario_praticado);
        if (row.desconto_total > bruto) {
          ocorrencias.push({
            aba: 'VENDAS',
            linha: row.linha,
            coluna: 'desconto_total',
            severidade: 'ERROR',
            codigo: 'DISCOUNT_EXCEEDS_GROSS',
            mensagem: `Aba VENDAS, linha ${row.linha}: desconto (${formatarMoedaBRL(row.desconto_total)}) excede o valor bruto (${formatarMoedaBRL(bruto)}).`,
          });
          erroLinha = true;
        }

        const cab = {
          dataHoraSeg: segundoEpoch(row.data_hora),
          situacao: row.situacao,
          canceladaEmSeg: segundoEpoch(row.cancelada_em),
          motivoCancelamento: row.motivo_cancelamento
            ? normalizarEspacos(row.motivo_cancelamento)
            : null,
        };

        let vendaGrp = vendasArqMap.get(row.codigo_venda_externo);
        if (!vendaGrp) {
          vendaGrp = {
            primeiraLinha: row.linha,
            cabecalho: cab,
            dataHora: row.data_hora,
            situacao: row.situacao,
            itensMap: new Map(),
            comErroLinha: erroLinha,
          };
          vendasArqMap.set(row.codigo_venda_externo, vendaGrp);
        } else {
          if (erroLinha) vendaGrp.comErroLinha = true;
          if (
            vendaGrp.cabecalho.dataHoraSeg !== cab.dataHoraSeg ||
            vendaGrp.cabecalho.situacao !== cab.situacao ||
            vendaGrp.cabecalho.canceladaEmSeg !== cab.canceladaEmSeg ||
            vendaGrp.cabecalho.motivoCancelamento !== cab.motivoCancelamento
          ) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'codigo_venda_externo',
              severidade: 'ERROR',
              codigo: 'INCONSISTENT_SALE_HEADER',
              mensagem: `Aba VENDAS, linha ${row.linha}: cabeçalho da venda "${row.codigo_venda_externo}" diverge da linha ${vendaGrp.primeiraLinha}.`,
            });
            vendaGrp.comErroLinha = true;
          }
        }

        const itemExistArq = vendaGrp.itensMap.get(row.codigo_item_externo);
        if (itemExistArq) {
          const identico =
            itemExistArq.produto_codigo_referencia === row.produto_codigo_referencia &&
            itemExistArq.quantidade === row.quantidade &&
            itemExistArq.preco_unitario_praticado === row.preco_unitario_praticado &&
            itemExistArq.desconto_total === row.desconto_total &&
            itemExistArq.custo_unitario_no_momento === row.custo_unitario_no_momento;
          if (!identico) {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'codigo_item_externo',
              severidade: 'ERROR',
              codigo: 'CONFLICTING_ITEM_CODE_IN_FILE',
              mensagem: `Aba VENDAS, linha ${row.linha}: codigo_item_externo "${row.codigo_item_externo}" repetido na venda "${row.codigo_venda_externo}" com dados diferentes (linha ${itemExistArq.linha}).`,
            });
            vendaGrp.comErroLinha = true;
          } else {
            ocorrencias.push({
              aba: 'VENDAS',
              linha: row.linha,
              coluna: 'codigo_item_externo',
              severidade: 'WARNING',
              codigo: 'DUPLICATE_ITEM_ROW_IN_FILE',
              mensagem: `Aba VENDAS, linha ${row.linha}: item "${row.codigo_item_externo}" repetido de forma idêntica na venda "${row.codigo_venda_externo}" (será ignorado).`,
            });
          }
        } else {
          vendaGrp.itensMap.set(row.codigo_item_externo, row);
        }
      }

      // Confronta cada venda agrupada contra a base existente
      for (const [codVenda, grp] of vendasArqMap.entries()) {
        const subtotais = Array.from(grp.itensMap.values()).map((it) =>
          calcularSubtotalItem(it.quantidade, it.preco_unitario_praticado, it.desconto_total),
        );
        const totalVenda = subtotais.reduce((acc, s) => acc + s, 0);

        if (grp.comErroLinha) {
          itens.push({
            chave: `venda-err-${codVenda}`,
            aba: 'VENDAS',
            linha: grp.primeiraLinha,
            status: 'ERROR',
            identificador: codVenda,
            resumo: 'Erro de validação nos itens',
            detalhe: `${grp.itensMap.size} item(ns) · Verifique as ocorrências listadas.`,
          });
          continue;
        }

        const vendaDb = vendasDbMap.get(codVenda);
        if (vendaDb) {
          let identica =
            vendaDb.dataHoraSeg === grp.cabecalho.dataHoraSeg &&
            vendaDb.situacao === grp.cabecalho.situacao &&
            vendaDb.canceladaEmSeg === grp.cabecalho.canceladaEmSeg &&
            vendaDb.motivoCancelamento === grp.cabecalho.motivoCancelamento &&
            vendaDb.itens.size === grp.itensMap.size;

          if (identica) {
            for (const [codItem, it] of grp.itensMap.entries()) {
              const dbIt = vendaDb.itens.get(codItem);
              if (
                !dbIt ||
                dbIt.produtoCodigo !== it.produto_codigo_referencia.toUpperCase() ||
                dbIt.quantidade !== Number(it.quantidade.toFixed(3)) ||
                dbIt.preco !== Number(it.preco_unitario_praticado.toFixed(2)) ||
                dbIt.desconto !== Number(it.desconto_total.toFixed(2)) ||
                dbIt.custo !==
                  (it.custo_unitario_no_momento === null
                    ? null
                    : Number(it.custo_unitario_no_momento.toFixed(2)))
              ) {
                identica = false;
                break;
              }
            }
          }

          if (identica) {
            itens.push({
              chave: `venda-dup-${codVenda}`,
              aba: 'VENDAS',
              linha: grp.primeiraLinha,
              status: 'DUPLICATE_IDENTICAL',
              identificador: codVenda,
              resumo: 'Reimportação idêntica (ignorada)',
              detalhe: `${grp.itensMap.size} item(ns) · ${formatarMoedaBRL(totalVenda)} · ${grp.situacao === 'CANCELLED' ? 'Cancelada' : 'Concluída'}`,
            });
          } else {
            const msg = `Venda "${codVenda}" já existe no estabelecimento com dados ou itens diferentes e não será sobrescrita.`;
            ocorrencias.push({
              aba: 'VENDAS',
              linha: grp.primeiraLinha,
              coluna: 'codigo_venda_externo',
              severidade: 'ERROR',
              codigo: 'SALE_CONFLICT',
              mensagem: msg,
            });
            itens.push({
              chave: `venda-conf-${codVenda}`,
              aba: 'VENDAS',
              linha: grp.primeiraLinha,
              status: 'ERROR',
              identificador: codVenda,
              resumo: 'Conflito com venda existente',
              detalhe: msg,
            });
          }
        } else {
          itens.push({
            chave: `venda-new-${codVenda}`,
            aba: 'VENDAS',
            linha: grp.primeiraLinha,
            status: 'NEW',
            identificador: codVenda,
            resumo:
              grp.situacao === 'CANCELLED'
                ? 'Nova venda histórica cancelada (IMPORT)'
                : 'Nova venda histórica concluída (IMPORT)',
            detalhe: `${grp.itensMap.size} item(ns) · ${formatarMoedaBRL(totalVenda)} · sem alteração de estoque`,
          });
        }
      }

      const erros = ocorrencias.filter((o) => o.severidade === 'ERROR').length;
      const avisos = ocorrencias.filter((o) => o.severidade === 'WARNING').length;
      const novos = itens.filter((i) => i.status === 'NEW').length;
      const duplicados = itens.filter((i) => i.status === 'DUPLICATE_IDENTICAL').length;

      return {
        tipoDados: 'VENDAS_HISTORICAS',
        nomeArquivo: params.arquivo.name,
        versaoModelo: leitura.versaoModelo,
        metadadosArquivo: leitura.metadadosArquivo,
        totais: { novos, duplicados, semMovimentoZero: 0, avisos, erros },
        ocorrencias,
        itens,
        podeConfirmar: erros === 0 && (novos > 0 || duplicados > 0),
        payloadVendas: periodoParsed.success
          ? {
              linhas: leitura.vendasLinhas,
              periodoInicio: periodoParsed.data.periodoInicio,
              periodoFim: periodoParsed.data.periodoFim,
              historicoCompleto: periodoParsed.data.historicoCompleto,
            }
          : undefined,
      };
    }

    // POSICAO_ESTOQUE
    const saldos = await this.inventoryRepository.listarSaldos();
    const saldoMap = new Map(saldos.map((s) => [s.codigoReferencia.toUpperCase(), s]));
    const arquivoMap = new Map<string, { linha: number; quantidade: number }>();

    for (const pos of leitura.posicoesEstoque) {
      const cod = pos.codigo_referencia.toUpperCase();
      const dupArq = arquivoMap.get(cod);
      if (dupArq) {
        if (dupArq.quantidade !== pos.quantidade_atual) {
          const msg = `Aba ESTOQUE, linha ${pos.linha}: código "${cod}" repetido no arquivo (linha ${dupArq.linha}) com quantidade divergente.`;
          ocorrencias.push({
            aba: 'ESTOQUE',
            linha: pos.linha,
            coluna: 'quantidade_atual',
            severidade: 'ERROR',
            codigo: 'STOCK_FILE_CONFLICT',
            mensagem: msg,
          });
          itens.push({
            chave: `est-conf-arq-${pos.linha}`,
            aba: 'ESTOQUE',
            linha: pos.linha,
            status: 'ERROR',
            identificador: cod,
            resumo: 'Conflito no arquivo',
            detalhe: msg,
          });
        } else {
          itens.push({
            chave: `est-dup-arq-${pos.linha}`,
            aba: 'ESTOQUE',
            linha: pos.linha,
            status: 'DUPLICATE_IDENTICAL',
            identificador: cod,
            resumo: 'Linha repetida no arquivo (ignorada)',
            detalhe: `Idêntica à linha ${dupArq.linha}.`,
          });
        }
        continue;
      }
      arquivoMap.set(cod, { linha: pos.linha, quantidade: pos.quantidade_atual });

      const saldo = saldoMap.get(cod);
      if (!saldo) {
        const msg = `Aba ESTOQUE, linha ${pos.linha}: produto "${cod}" não encontrado no estabelecimento.`;
        ocorrencias.push({
          aba: 'ESTOQUE',
          linha: pos.linha,
          coluna: 'codigo_referencia',
          severidade: 'ERROR',
          codigo: 'PRODUCT_NOT_FOUND',
          mensagem: msg,
        });
        itens.push({
          chave: `est-notfound-${pos.linha}`,
          aba: 'ESTOQUE',
          linha: pos.linha,
          status: 'ERROR',
          identificador: cod,
          resumo: 'Produto não cadastrado',
          detalhe: msg,
        });
        continue;
      }

      if (pos.unidade_medida && pos.unidade_medida !== saldo.unidadeMedida) {
        const msg = `Aba ESTOQUE, linha ${pos.linha}: unidade "${pos.unidade_medida}" diverge da unidade cadastrada ("${saldo.unidadeMedida}") de "${saldo.nome}".`;
        ocorrencias.push({
          aba: 'ESTOQUE',
          linha: pos.linha,
          coluna: 'unidade_medida',
          severidade: 'ERROR',
          codigo: 'UNIT_MISMATCH',
          mensagem: msg,
        });
        itens.push({
          chave: `est-unit-${pos.linha}`,
          aba: 'ESTOQUE',
          linha: pos.linha,
          status: 'ERROR',
          identificador: `${cod} · ${saldo.nome}`,
          resumo: 'Unidade divergente',
          detalhe: msg,
        });
        continue;
      }

      if (saldo.unidadeMedida === 'un' && !Number.isInteger(pos.quantidade_atual)) {
        const msg = `Aba ESTOQUE, linha ${pos.linha}: produto "${saldo.nome}" possui unidade "un" e exige quantidade inteira.`;
        ocorrencias.push({
          aba: 'ESTOQUE',
          linha: pos.linha,
          coluna: 'quantidade_atual',
          severidade: 'ERROR',
          codigo: 'FRACTIONAL_UNIT_UN',
          mensagem: msg,
        });
        itens.push({
          chave: `est-un-${pos.linha}`,
          aba: 'ESTOQUE',
          linha: pos.linha,
          status: 'ERROR',
          identificador: `${cod} · ${saldo.nome}`,
          resumo: 'Quantidade incompatível com "un"',
          detalhe: msg,
        });
        continue;
      }

      if (saldo.totalMovimentacoes > 0) {
        if (Number(saldo.estoqueAtual.toFixed(3)) === Number(pos.quantidade_atual.toFixed(3))) {
          itens.push({
            chave: `est-noop-${pos.linha}`,
            aba: 'ESTOQUE',
            linha: pos.linha,
            status: 'DUPLICATE_IDENTICAL',
            identificador: `${cod} · ${saldo.nome}`,
            resumo: 'Saldo idêntico ao atual (no-op)',
            detalhe: `Produto já possui movimentações e mantém ${formatarQuantidade(saldo.estoqueAtual, saldo.unidadeMedida)}.`,
          });
        } else {
          const msg = `Aba ESTOQUE, linha ${pos.linha}: "${saldo.nome}" (${cod}) já possui histórico de movimentações e saldo atual ${formatarQuantidade(saldo.estoqueAtual, saldo.unidadeMedida)} diverge de ${formatarQuantidade(pos.quantidade_atual, saldo.unidadeMedida)}. Utilize o módulo Estoque para registrar ajuste.`;
          ocorrencias.push({
            aba: 'ESTOQUE',
            linha: pos.linha,
            coluna: 'quantidade_atual',
            severidade: 'ERROR',
            codigo: 'STOCK_HISTORY_CONFLICT',
            mensagem: msg,
          });
          itens.push({
            chave: `est-conflict-${pos.linha}`,
            aba: 'ESTOQUE',
            linha: pos.linha,
            status: 'ERROR',
            identificador: `${cod} · ${saldo.nome}`,
            resumo: 'Histórico exige ajuste manual no módulo Estoque',
            detalhe: msg,
          });
        }
      } else if (pos.quantidade_atual === 0) {
        itens.push({
          chave: `est-zero-${pos.linha}`,
          aba: 'ESTOQUE',
          linha: pos.linha,
          status: 'NOOP_ZERO',
          identificador: `${cod} · ${saldo.nome}`,
          resumo: 'Saldo inicial zero (sem movimentação)',
          detalhe: 'Saldo mantido em 0 sem gerar movimentação OPENING de valor zero.',
        });
      } else {
        if (!saldo.ativo) {
          ocorrencias.push({
            aba: 'ESTOQUE',
            linha: pos.linha,
            coluna: 'codigo_referencia',
            severidade: 'WARNING',
            codigo: 'INACTIVE_PRODUCT_OPENING',
            mensagem: `Aba ESTOQUE, linha ${pos.linha}: produto "${saldo.nome}" está inativo, mas receberá abertura inicial.`,
          });
        }
        itens.push({
          chave: `est-new-${pos.linha}`,
          aba: 'ESTOQUE',
          linha: pos.linha,
          status: 'NEW',
          identificador: `${cod} · ${saldo.nome}`,
          resumo: 'Abertura inicial (OPENING)',
          detalhe: `Saldo inicial de ${formatarQuantidade(pos.quantidade_atual, saldo.unidadeMedida)} vinculado ao lote.`,
        });
      }
    }

    const erros = ocorrencias.filter((o) => o.severidade === 'ERROR').length;
    const avisos = ocorrencias.filter((o) => o.severidade === 'WARNING').length;
    const novos = itens.filter((i) => i.status === 'NEW').length;
    const duplicados = itens.filter((i) => i.status === 'DUPLICATE_IDENTICAL').length;
    const semMovimentoZero = itens.filter((i) => i.status === 'NOOP_ZERO').length;

    return {
      tipoDados: 'POSICAO_ESTOQUE',
      nomeArquivo: params.arquivo.name,
      versaoModelo: leitura.versaoModelo,
      metadadosArquivo: leitura.metadadosArquivo,
      totais: { novos, duplicados, semMovimentoZero, avisos, erros },
      ocorrencias,
      itens,
      podeConfirmar: erros === 0 && (novos > 0 || duplicados > 0 || semMovimentoZero > 0),
      payloadEstoque: {
        posicoes: leitura.posicoesEstoque,
      },
    };
  }

  async confirmarImportacao(previa: PreviaImportacao): Promise<LoteImportacao> {
    if (!previa.podeConfirmar || previa.totais.erros > 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Corrija os erros impeditivos da prévia antes de confirmar a importação.',
      );
    }

    if (previa.tipoDados === 'CATALOGO' && previa.payloadCatalogo) {
      return this.importExportRepository.importarCatalogoLote({
        nomeArquivo: previa.nomeArquivo,
        versaoModelo: previa.versaoModelo,
        metadadosArquivo: previa.metadadosArquivo,
        categorias: previa.payloadCatalogo.categorias,
        produtos: previa.payloadCatalogo.produtos,
      });
    }

    if (previa.tipoDados === 'VENDAS_HISTORICAS' && previa.payloadVendas) {
      return this.importExportRepository.importarVendasHistoricasLote({
        nomeArquivo: previa.nomeArquivo,
        versaoModelo: previa.versaoModelo,
        metadadosArquivo: previa.metadadosArquivo,
        periodoInicio: previa.payloadVendas.periodoInicio,
        periodoFim: previa.payloadVendas.periodoFim,
        historicoCompleto: previa.payloadVendas.historicoCompleto,
        linhas: previa.payloadVendas.linhas,
      });
    }

    if (previa.tipoDados === 'POSICAO_ESTOQUE' && previa.payloadEstoque) {
      return this.importExportRepository.importarPosicaoEstoqueLote({
        nomeArquivo: previa.nomeArquivo,
        versaoModelo: previa.versaoModelo,
        metadadosArquivo: previa.metadadosArquivo,
        posicoes: previa.payloadEstoque.posicoes,
      });
    }

    throw new AppError('VALIDATION_ERROR', 'Prévia de importação incompleta para confirmação.');
  }

  async exportarDadosEstruturados(
    tipo: TipoDadosImportacao,
  ): Promise<{ blob: Blob; nomeArquivo: string; totalRegistros: number }> {
    if (tipo === 'CATALOGO') {
      const [categorias, produtos] = await Promise.all([
        this.productRepository.listarCategorias(),
        this.productRepository.listarProdutos(),
      ]);
      if (categorias.length === 0 && produtos.length === 0) {
        throw new AppError(
          'EMPTY_EXPORT',
          'Não há categorias nem produtos cadastrados para exportar.',
        );
      }
      const bytes = gerarExportacaoCatalogoXlsxBytes(categorias, produtos);
      return {
        blob: bytesParaBlobXlsx(bytes),
        nomeArquivo: TIPO_DADOS_META.CATALOGO.nomeArquivoExportacao,
        totalRegistros: categorias.length + produtos.length,
      };
    }

    if (tipo === 'VENDAS_HISTORICAS') {
      const rows = await this.importExportRepository.exportarVendasEstruturadas();
      if (rows.length === 0) {
        throw new AppError('EMPTY_EXPORT', 'Não há vendas registradas para exportar.');
      }
      const bytes = gerarExportacaoVendasXlsxBytes(rows);
      return {
        blob: bytesParaBlobXlsx(bytes),
        nomeArquivo: TIPO_DADOS_META.VENDAS_HISTORICAS.nomeArquivoExportacao,
        totalRegistros: rows.length,
      };
    }

    const saldos = await this.inventoryRepository.listarSaldos();
    if (saldos.length === 0) {
      throw new AppError(
        'EMPTY_EXPORT',
        'Não há produtos cadastrados para exportar a posição de estoque.',
      );
    }
    const bytes = gerarExportacaoEstoqueXlsxBytes(saldos);
    return {
      blob: bytesParaBlobXlsx(bytes),
      nomeArquivo: TIPO_DADOS_META.POSICAO_ESTOQUE.nomeArquivoExportacao,
      totalRegistros: saldos.length,
    };
  }
}
