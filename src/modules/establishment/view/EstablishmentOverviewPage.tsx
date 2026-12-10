import { ArrowRight, CalendarDays, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { useEstablishmentController } from '@/modules/establishment/controller/useEstablishmentController';
import { DIAS_SEMANA } from '@/modules/establishment/model/establishment.types';
import { Button } from '@/shared/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/components/ui/card';
import { formatarDataBR, formatarDataHoraBR } from '@/shared/utils/date';

const MODULOS_PLANEJADOS = [{ codigo: 'MOD-007', nome: 'Relatórios' }] as const;

export function EstablishmentOverviewPage() {
  const { establishmentContext, establishment } = useEstablishmentController();

  const vigenciaAtual = establishmentContext?.vigenciaAtual ?? null;
  const diasAtivosNomes =
    vigenciaAtual && vigenciaAtual.diasAtivos.length > 0
      ? vigenciaAtual.diasAtivos
          .map((codigo) => DIAS_SEMANA.find((d) => d.codigo === codigo)?.nomeCompleto)
          .filter(Boolean)
          .join(', ')
      : 'Nenhum dia ativo configurado';

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            {establishment?.nome}
          </h1>
          <p className="text-sm text-muted-foreground">
            Fundação do estabelecimento autenticada e pronta para receber os próximos módulos
            comerciais.
          </p>
        </div>

        <Button asChild>
          <Link to="/configuracoes">
            <span>Configurações do estabelecimento</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* Resumo de configuração do MOD-000 */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Identidade e padrão regional</span>
            </div>
            <CardTitle className="text-base">{establishment?.nome}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            <p className="text-muted-foreground">
              Moeda:{' '}
              <span className="font-mono font-medium text-foreground">{establishment?.moeda}</span>
            </p>
            <p className="text-muted-foreground">
              Fuso:{' '}
              <span className="font-mono font-medium text-foreground">
                {establishment?.fusoHorario}
              </span>
            </p>
            <p className="text-xs text-muted-foreground pt-1 font-mono tabular-nums">
              Cadastrado em {formatarDataHoraBR(establishment?.criadoEm)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Dias habituais de funcionamento</span>
            </div>
            <CardTitle className="text-base">
              {vigenciaAtual
                ? `Vigente desde ${formatarDataBR(vigenciaAtual.vigenteDesde)}`
                : 'Não configurado'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>
              {vigenciaAtual ? diasAtivosNomes : 'Configure os dias habituais nas configurações.'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Cobertura de vendas manuais</span>
            </div>
            <CardTitle className="text-base font-mono tabular-nums">
              {establishment?.coberturaVendasManuaisDesde
                ? `Desde ${formatarDataBR(establishment.coberturaVendasManuaisDesde)}`
                : 'Não declarada'}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <p>
              {establishment?.coberturaVendasManuaisDesde
                ? 'Dias de funcionamento a partir desta data poderão considerar ausência de registro como zero.'
                : 'Sem data declarada, períodos anteriores não serão preenchidos automaticamente com zero.'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Estado incremental dos módulos (sem telas fictícias) */}
      <Card>
        <CardHeader>
          <CardTitle>Estrutura incremental da plataforma</CardTitle>
          <CardDescription>
            Os módulos disponíveis já oferecem fundação autenticada, configurações operacionais,
            catálogo de produtos/categorias e controle de estoque. As demais áreas serão habilitadas
            na ordem especificada.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-border border-t border-border">
            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <span className="font-medium text-foreground">
                  MOD-000 · Fundação, autenticação e estabelecimento
                </span>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/produtos"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-001 · Produtos e categorias
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/estoque"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-002 · Estoque
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/vendas"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-003 · Vendas
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/importacao-exportacao"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-004 · Importação e exportação de planilhas
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/dashboard"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-005 · Dashboard geral
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <Link
                  to="/analise-estatistica"
                  className="font-medium text-foreground hover:text-primary hover:underline"
                >
                  MOD-006 · Análise estatística e temporal
                </Link>
              </div>
              <span className="text-xs font-medium text-emerald-700 whitespace-nowrap">
                Disponível
              </span>
            </div>

            {MODULOS_PLANEJADOS.map((mod) => (
              <div
                key={mod.codigo}
                className="flex items-center justify-between gap-4 py-3 text-sm text-muted-foreground"
              >
                <span>
                  {mod.codigo} · {mod.nome}
                </span>
                <span className="text-xs whitespace-nowrap">Indisponível nesta etapa</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
