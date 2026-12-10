import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  cancelarVendaFormSchema,
  type CancelarVendaFormValues,
  type CancelarVendaInput,
  type DestinoCancelamento,
  type VendaDetalhada,
} from '@/modules/sales/model/sales.types';
import { Alert, AlertDescription, AlertTitle } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { formatarMoedaBRL, formatarQuantidade } from '@/shared/utils/format';

export interface CancelSaleModalProps {
  aberto: boolean;
  detalhe: VendaDetalhada | null;
  carregando: boolean;
  enviando: boolean;
  erro: string | null;
  onFechar: () => void;
  onConfirmar: (input: CancelarVendaInput) => Promise<void>;
}

export function CancelSaleModal({
  aberto,
  detalhe,
  carregando,
  enviando,
  erro,
  onFechar,
  onConfirmar,
}: CancelSaleModalProps) {
  if (!aberto) {
    return null;
  }

  const venda = detalhe?.venda ?? null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-cancelar-venda"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
    >
      <div className="my-8 w-full max-w-2xl rounded-lg border border-border bg-card shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2
              id="titulo-modal-cancelar-venda"
              className="text-base font-semibold text-foreground"
            >
              {venda ? `Cancelar integralmente venda #${venda.id.slice(0, 8)}` : 'Cancelar venda'}
            </h2>
            <p className="text-xs text-muted-foreground">
              O cancelamento é integral, preserva o histórico e exclui a venda dos KPIs válidos.
            </p>
          </div>
          <button
            type="button"
            onClick={onFechar}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
            aria-label="Fechar cancelamento de venda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {erro && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}

          {carregando || !detalhe ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Carregando itens da venda para cancelamento...
            </div>
          ) : (
            <CancelSaleModalForm
              key={detalhe.venda.id}
              detalhe={detalhe}
              enviando={enviando}
              onFechar={onFechar}
              onConfirmar={onConfirmar}
            />
          )}
        </div>
      </div>
    </div>
  );
}

interface CancelSaleModalFormProps {
  detalhe: VendaDetalhada;
  enviando: boolean;
  onFechar: () => void;
  onConfirmar: (input: CancelarVendaInput) => Promise<void>;
}

function CancelSaleModalForm({
  detalhe,
  enviando,
  onFechar,
  onConfirmar,
}: CancelSaleModalFormProps) {
  const { venda, itens } = detalhe;
  const isImportada = venda.origem === 'IMPORT';

  const [destinosPorItem, setDestinosPorItem] = useState<Record<string, DestinoCancelamento>>({});

  const form = useForm<CancelarVendaFormValues>({
    resolver: zodResolver(cancelarVendaFormSchema),
    defaultValues: {
      motivo: '',
    },
  });

  const definirDestino = (itemId: string, destino: DestinoCancelamento) => {
    setDestinosPorItem((prev) => ({
      ...prev,
      [itemId]: destino,
    }));
  };

  const handleSubmit = form.handleSubmit(async (values) => {
    if (itens.length === 0) return;

    await onConfirmar({
      vendaId: venda.id,
      motivo: values.motivo,
      destinos: itens.map((item) => ({
        itemVendaId: item.id,
        destino: destinosPorItem[item.id] ?? 'RETURN_TO_STOCK',
      })),
    });
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {isImportada ? (
        <Alert>
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex-1 space-y-1">
            <AlertTitle>Venda histórica importada (IMPORT)</AlertTitle>
            <AlertDescription>
              Como vendas importadas não baixam o estoque atual na plataforma, este cancelamento
              registrará o motivo e o destino de cada item sem alterar o saldo atual.
            </AlertDescription>
          </div>
        </Alert>
      ) : (
        <Alert>
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex-1 space-y-1">
            <AlertTitle>Efeito transacional no estoque</AlertTitle>
            <AlertDescription>
              Itens marcados como retorno vendável gerarão movimentação positiva (SALE_RETURN).
              Itens classificados como perda manterão a saída original sem retornar ao saldo.
            </AlertDescription>
          </div>
        </Alert>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="motivo-cancelamento-venda">Motivo do cancelamento</Label>
        <Input
          id="motivo-cancelamento-venda"
          placeholder="Ex.: Desistência do cliente, erro de lançamento, mercadoria avariada..."
          {...form.register('motivo')}
        />
        {form.formState.errors.motivo && (
          <p className="text-xs text-destructive">{form.formState.errors.motivo.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label>Destino de cada item ({itens.length})</Label>
        <div className="divide-y divide-border rounded-md border border-border">
          {itens.map((item) => {
            const destino = destinosPorItem[item.id] ?? 'RETURN_TO_STOCK';
            const qtdFmt = formatarQuantidade(item.quantidade, item.produtoUnidadeMedida);

            return (
              <div key={item.id} className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {item.produtoCodigoReferencia} · {item.produtoNome}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-muted-foreground">
                      {qtdFmt} × {formatarMoedaBRL(item.precoUnitarioPraticado)} ={' '}
                      {formatarMoedaBRL(item.subtotal)}
                    </p>
                  </div>

                  <span className="text-xs font-mono tabular-nums text-muted-foreground">
                    {isImportada
                      ? 'Sem efeito no estoque atual'
                      : destino === 'RETURN_TO_STOCK'
                        ? `+${qtdFmt} ao estoque (SALE_RETURN)`
                        : 'Sem retorno ao estoque (perda)'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={destino === 'RETURN_TO_STOCK' ? 'default' : 'outline'}
                    onClick={() => definirDestino(item.id, 'RETURN_TO_STOCK')}
                    aria-label={`Retornar ${item.produtoNome} ao estoque`}
                  >
                    Retornar ao estoque vendável
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={destino === 'LOSS' ? 'destructive' : 'outline'}
                    onClick={() => definirDestino(item.id, 'LOSS')}
                    aria-label={`Classificar ${item.produtoNome} como perda`}
                  >
                    Classificar como perda
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onFechar}>
          Voltar
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={enviando || venda.situacao === 'CANCELLED'}
        >
          {enviando ? 'Cancelando...' : 'Confirmar cancelamento integral'}
        </Button>
      </div>
    </form>
  );
}
