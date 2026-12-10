import { AlertCircle, X } from 'lucide-react';
import {
  DESTINO_CANCELAMENTO_META,
  ORIGEM_VENDA_META,
  SITUACAO_VENDA_META,
  type VendaDetalhada,
} from '@/modules/sales/model/sales.types';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { formatarDataHoraBR } from '@/shared/utils/date';
import { formatarMoedaBRL, formatarQuantidade } from '@/shared/utils/format';

export interface SaleDetailModalProps {
  aberto: boolean;
  detalhe: VendaDetalhada | null;
  carregando: boolean;
  erro: string | null;
  onFechar: () => void;
  onSolicitarCancelamento: (vendaId: string) => void;
}

export function SaleDetailModal({
  aberto,
  detalhe,
  carregando,
  erro,
  onFechar,
  onSolicitarCancelamento,
}: SaleDetailModalProps) {
  if (!aberto) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-detalhe-venda"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
    >
      <div className="my-8 w-full max-w-3xl rounded-lg border border-border bg-card shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 id="titulo-modal-detalhe-venda" className="text-base font-semibold text-foreground">
              {detalhe ? `Detalhes da venda #${detalhe.venda.id.slice(0, 8)}` : 'Detalhes da venda'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Snapshots históricos de preço, desconto e custo no momento da transação.
            </p>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Fechar detalhes da venda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {erro && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}

          {carregando ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Carregando itens e snapshots da venda...
            </div>
          ) : detalhe ? (
            <>
              <div className="grid gap-4 border-b border-border pb-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Data e hora</p>
                  <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-foreground">
                    {formatarDataHoraBR(detalhe.venda.dataHora)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Origem</p>
                  <p className="mt-0.5 font-medium text-foreground">
                    {ORIGEM_VENDA_META[detalhe.venda.origem].rotulo}
                    {detalhe.venda.codigoExterno ? ` · ${detalhe.venda.codigoExterno}` : ''}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Situação</p>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        detalhe.venda.situacao === 'COMPLETED' ? 'bg-emerald-600' : 'bg-red-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-sm font-medium ${
                        detalhe.venda.situacao === 'COMPLETED' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {SITUACAO_VENDA_META[detalhe.venda.situacao].rotulo}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Valor total</p>
                  <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                    {formatarMoedaBRL(detalhe.venda.valorTotal)}
                  </p>
                </div>
              </div>

              {detalhe.venda.situacao === 'CANCELLED' && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <AlertDescription className="space-y-1">
                    <p className="font-medium">
                      Venda cancelada em {formatarDataHoraBR(detalhe.venda.canceladaEm)} (excluída
                      dos KPIs de vendas válidas).
                    </p>
                    <p>Motivo: {detalhe.venda.motivoCancelamento}</p>
                  </AlertDescription>
                </Alert>
              )}

              <div className="overflow-x-auto border-t border-border">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                      <th className="py-2.5 pr-3">Produto</th>
                      <th className="py-2.5 pr-3 text-right">Qtd</th>
                      <th className="py-2.5 pr-3 text-right">Preço praticado</th>
                      <th className="py-2.5 pr-3 text-right">Desconto</th>
                      <th className="py-2.5 pr-3 text-right">Custo no momento</th>
                      <th className="py-2.5 text-right">Subtotal</th>
                      {detalhe.venda.situacao === 'CANCELLED' && (
                        <th className="py-2.5 pl-3">Destino cancelamento</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {detalhe.itens.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-3 pr-3">
                          <p className="font-medium text-foreground">
                            {item.produtoNome}
                            {!item.produtoAtivo && (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                (inativo)
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                            {item.produtoCodigoReferencia}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-right whitespace-nowrap font-mono tabular-nums text-foreground">
                          {formatarQuantidade(item.quantidade, item.produtoUnidadeMedida)}
                        </td>
                        <td className="py-3 pr-3 text-right whitespace-nowrap font-mono tabular-nums text-foreground">
                          {formatarMoedaBRL(item.precoUnitarioPraticado)}
                        </td>
                        <td className="py-3 pr-3 text-right whitespace-nowrap font-mono tabular-nums text-muted-foreground">
                          {formatarMoedaBRL(item.descontoTotal)}
                        </td>
                        <td className="py-3 pr-3 text-right whitespace-nowrap font-mono tabular-nums text-muted-foreground">
                          {formatarMoedaBRL(item.custoUnitarioNoMomento)}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap font-mono font-semibold tabular-nums text-foreground">
                          {formatarMoedaBRL(item.subtotal)}
                        </td>
                        {detalhe.venda.situacao === 'CANCELLED' && (
                          <td className="py-3 pl-3 text-xs text-muted-foreground">
                            {item.destinoCancelamento
                              ? DESTINO_CANCELAMENTO_META[item.destinoCancelamento].rotulo
                              : 'Não informado'}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            {detalhe?.venda.situacao === 'COMPLETED' && (
              <Button
                type="button"
                variant="destructive"
                onClick={() => onSolicitarCancelamento(detalhe.venda.id)}
              >
                Cancelar venda
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onFechar}>
              Fechar
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
