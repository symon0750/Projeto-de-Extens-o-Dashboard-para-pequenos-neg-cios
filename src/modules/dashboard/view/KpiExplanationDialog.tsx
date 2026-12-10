import { ArrowRight, BookOpen, X } from 'lucide-react';
import { Link } from 'react-router';
import type { KpiDefinicao } from '@/modules/dashboard/model/dashboard.types';
import { Button } from '@/shared/components/ui/button';

export interface KpiExplanationDialogProps {
  definition: KpiDefinicao | null;
  onClose: () => void;
}

export function KpiExplanationDialog({ definition, onClose }: KpiExplanationDialogProps) {
  if (!definition) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-dialog-titulo"
    >
      <div className="w-full max-w-lg rounded-lg border border-border bg-card p-6 text-card-foreground">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{definition.codigo} · Explicação do indicador</span>
            </div>
            <h2 id="kpi-dialog-titulo" className="font-display text-lg font-bold text-foreground">
              {definition.titulo}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar explicação do indicador"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="mt-4 space-y-4 text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              O que mede
            </p>
            <p className="mt-1 text-foreground leading-relaxed">{definition.definicao}</p>
          </div>

          <div className="rounded-md border border-border bg-secondary/40 p-3">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Fórmula normativa
            </p>
            <p className="mt-1 font-mono text-xs text-foreground break-words">
              {definition.formula}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Limites e interpretação
            </p>
            <p className="mt-1 text-muted-foreground leading-relaxed">
              {definition.observacaoInterpretacao}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <Link
            to={definition.rotaDetalhe}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <span>{definition.rotuloRota}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Voltar ao dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
