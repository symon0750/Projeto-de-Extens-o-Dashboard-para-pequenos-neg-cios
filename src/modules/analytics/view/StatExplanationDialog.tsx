import { BookOpen, X } from 'lucide-react';
import type {
  CodigoExplicacaoEstatistica,
  ExplicacaoEstatistica,
} from '@/modules/analytics/model/analytics.types';
import { Button } from '@/shared/components/ui/button';

export interface StatExplanationDialogProps {
  activeDefinition: ExplicacaoEstatistica | null;
  allDefinitions: ReadonlyArray<ExplicacaoEstatistica>;
  isOpen: boolean;
  onSelectCode: (codigo: CodigoExplicacaoEstatistica) => void;
  onClose: () => void;
}

export function StatExplanationDialog({
  activeDefinition,
  allDefinitions,
  isOpen,
  onSelectCode,
  onClose,
}: StatExplanationDialogProps) {
  if (!isOpen || !activeDefinition) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stat-dialog-titulo"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-border bg-card text-card-foreground">
        <div className="flex items-start justify-between gap-4 border-b border-border p-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>UC-011 · Metodologia e fórmulas estatísticas</span>
            </div>
            <h2 id="stat-dialog-titulo" className="font-display text-lg font-bold text-foreground">
              {activeDefinition.titulo}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Fechar explicação estatística"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          <div className="flex flex-wrap gap-1.5 border-b border-border pb-4">
            {allDefinitions.map((def) => (
              <Button
                key={def.codigo}
                type="button"
                size="sm"
                variant={def.codigo === activeDefinition.codigo ? 'default' : 'outline'}
                onClick={() => onSelectCode(def.codigo)}
                className="text-xs"
              >
                {def.titulo}
              </Button>
            ))}
          </div>

          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-medium text-muted-foreground">O que mede</p>
              <p className="mt-1 leading-relaxed text-foreground">{activeDefinition.oQueMede}</p>
            </div>

            <div className="rounded-md border border-border bg-secondary/40 p-3">
              <p className="text-xs font-medium text-muted-foreground">Fórmula e convenção</p>
              <p className="mt-1 font-mono text-xs text-foreground break-words">
                {activeDefinition.formula}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">Critérios de adequação</p>
              <p className="mt-1 leading-relaxed text-foreground">
                {activeDefinition.criterioAdequacao}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">Limites de interpretação</p>
              <p className="mt-1 leading-relaxed text-muted-foreground">
                {activeDefinition.limitesInterpretacao}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-border p-4">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Voltar à análise
          </Button>
        </div>
      </div>
    </div>
  );
}
