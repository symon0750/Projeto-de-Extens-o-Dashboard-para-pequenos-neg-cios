import type {
  CatalogoCategoriaPlanilha,
  CatalogoProdutoPlanilha,
  ExportacaoVendaEstruturadaRow,
  LoteImportacao,
  MetadadosArquivoImportacao,
  PosicaoEstoquePlanilha,
  VendaHistoricaLinhaPlanilha,
} from '@/modules/imports-exports/model/import-export.types';

export interface ImportarCatalogoRepositoryPayload {
  nomeArquivo: string;
  versaoModelo: string;
  metadadosArquivo: MetadadosArquivoImportacao;
  categorias: CatalogoCategoriaPlanilha[];
  produtos: CatalogoProdutoPlanilha[];
}

export interface ImportarVendasHistoricasRepositoryPayload {
  nomeArquivo: string;
  versaoModelo: string;
  metadadosArquivo: MetadadosArquivoImportacao;
  periodoInicio: string;
  periodoFim: string;
  historicoCompleto: boolean;
  linhas: VendaHistoricaLinhaPlanilha[];
}

export interface ImportarPosicaoEstoqueRepositoryPayload {
  nomeArquivo: string;
  versaoModelo: string;
  metadadosArquivo: MetadadosArquivoImportacao;
  posicoes: PosicaoEstoquePlanilha[];
}

export interface IImportExportRepository {
  listarLotes(): Promise<LoteImportacao[]>;
  exportarVendasEstruturadas(): Promise<ExportacaoVendaEstruturadaRow[]>;
  importarCatalogoLote(payload: ImportarCatalogoRepositoryPayload): Promise<LoteImportacao>;
  importarVendasHistoricasLote(
    payload: ImportarVendasHistoricasRepositoryPayload,
  ): Promise<LoteImportacao>;
  importarPosicaoEstoqueLote(
    payload: ImportarPosicaoEstoqueRepositoryPayload,
  ): Promise<LoteImportacao>;
}
