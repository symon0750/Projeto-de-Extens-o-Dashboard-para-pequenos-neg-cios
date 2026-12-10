import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  CONTRATO_MODELOS_XLSX,
  MOD004_VERSAO_MODELO,
} from '@/modules/imports-exports/model/import-export.types';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

function metaOf(tipo: 'CATALOGO' | 'VENDAS_HISTORICAS' | 'POSICAO_ESTOQUE') {
  const c = CONTRATO_MODELOS_XLSX[tipo];
  return {
    tipo_modelo: tipo,
    versao_modelo: MOD004_VERSAO_MODELO,
    abas: [...c.abasObrigatorias],
    cabecalhos: c.cabecalhosPorAba,
  };
}

describe('MOD-005 PostgreSQL Dashboard RPCs, Cobertura Temporal, Unidades, Estoque & RLS', () => {
  let db: PGlite;
  let estAId: string;
  let estBId: string;

  async function asRole<T>(
    role: 'anon' | 'authenticated',
    userId: string | null,
    fn: () => Promise<T>,
  ): Promise<T> {
    await db.exec('BEGIN');
    try {
      await db.exec(`SET LOCAL ROLE ${role};`);
      if (userId) {
        await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [userId]);
      } else {
        await db.query(`SELECT set_config('request.jwt.claim.sub', '', true);`);
      }
      const result = await fn();
      await db.exec('COMMIT');
      return result;
    } catch (err) {
      await db.exec('ROLLBACK');
      throw err;
    }
  }

  beforeAll(async () => {
    db = new PGlite();

    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;

      CREATE TABLE auth.users (
        id UUID PRIMARY KEY,
        email TEXT NOT NULL UNIQUE
      );

      CREATE OR REPLACE FUNCTION auth.uid()
      RETURNS UUID
      LANGUAGE sql
      STABLE
      AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
      END
      $$;

      GRANT USAGE ON SCHEMA public TO anon, authenticated;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    `);

    const migrations = [
      '202612100001_mod000_fundacao_estabelecimento.sql',
      '202612100002_mod001_produtos_categorias.sql',
      '202612100003_mod002_estoque.sql',
      '202612100004_mod003_vendas.sql',
      '202612100005_mod004_importacao_exportacao.sql',
      '202612100006_mod005_dashboard.sql',
    ];

    for (const file of migrations) {
      const sql = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations', file), 'utf8');
      await db.exec(sql);
    }

    await db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, 'alfa@teste.com'), ($2, 'beta@teste.com');`,
      [USER_A, USER_B],
    );

    // Estabelecimento A: funciona Segunda a Sábado (1..6), fecha Domingo (0); cobertura manual a partir de 2025-11-10
    estAId = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento($1, $2::date, $3::smallint[], $4::date);`,
        ['Mercadinho Alfa', '2025-11-10', [1, 2, 3, 4, 5, 6], '2025-11-01'],
      );
      return res.rows[0].id;
    });

    // Estabelecimento B: isolado
    estBId = await asRole('authenticated', USER_B, async () => {
      const res = await db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento($1, $2::date, $3::smallint[], $4::date);`,
        ['Padaria Beta', null, [0, 1, 2, 3, 4, 5, 6], '2025-11-01'],
      );
      return res.rows[0].id;
    });

    // Dados do Estabelecimento A:
    // - Bebidas: Suco (un, estoque 2, min 5 -> ESTOQUE_BAIXO, custo 5.00)
    // - Laticínios: Queijo (kg, estoque 0, min 1 -> SEM_ESTOQUE, custo 20.00)
    // - Padaria: Pão (un, estoque 10, min 2 -> NORMAL, custo NULL -> sem custo!)
    // - Produto inativo: Bolo Antigo (un, estoque 0, min 5, ativo = false -> excluído dos alertas!)
    await asRole('authenticated', USER_A, async () => {
      const catBeb = (
        await db.query<{ id: string }>(
          `INSERT INTO public.categoria (nome, nome_normalizado) VALUES ('Bebidas', 'bebidas') RETURNING id;`,
        )
      ).rows[0].id;
      const catLat = (
        await db.query<{ id: string }>(
          `INSERT INTO public.categoria (nome, nome_normalizado) VALUES ('Laticínios', 'laticínios') RETURNING id;`,
        )
      ).rows[0].id;

      const pSuco = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Suco 1L', $1, 'un', 10.00, 5.00, 5, 2, 'Abertura');`,
          [catBeb],
        )
      ).rows[0].id;
      const pQueijo = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Queijo Minas', $1, 'kg', 40.00, 20.00, 1, 0, NULL);`,
          [catLat],
        )
      ).rows[0].id;
      const pPao = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Pão Caseiro', NULL, 'un', 8.00, NULL, 2, 10, NULL);`,
        )
      ).rows[0].id;
      const pInativo = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Bolo Antigo', NULL, 'un', 20.00, 10.00, 5, 0, NULL);`,
        )
      ).rows[0].id;
      await db.query(`UPDATE public.produto SET ativo = false WHERE id = $1;`, [pInativo]);

      // Importa catálogo de códigos conhecidos ou consulta os códigos gerados:
      const codes = await db.query<{ id: string; codigo_referencia: string }>(
        `SELECT id, codigo_referencia FROM public.produto WHERE id = ANY($1::uuid[]);`,
        [[pSuco, pQueijo, pPao]],
      );
      const codeById = new Map(codes.rows.map((r) => [r.id, r.codigo_referencia]));

      // Lote histórico COMPLETO de 2025-11-01 a 2025-11-05 (inclui 1 venda concluída com desconto + 1 venda cancelada)
      // Fuso Fortaleza (-03:00): 2025-11-03 10:00-03 = 2025-11-03T13:00:00Z
      // 2025-11-03: 2 un Suco a 10 - 2 desc (= 18,00) + 1.500 kg Queijo a 40 - 0 desc (= 60,00) -> venda 78,00
      // 2025-11-04: venda cancelada EXT-CANC-1 (não entra nos KPIs!)
      await db.query(
        `SELECT public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6, $7::jsonb);`,
        [
          'historico_nov_completo.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-01',
          '2025-11-05',
          true,
          JSON.stringify([
            {
              codigo_venda_externo: 'EXT-001',
              data_hora: '2025-11-03T13:00:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'IT-1',
              produto_codigo_referencia: codeById.get(pSuco),
              quantidade: 2,
              preco_unitario_praticado: 10.0,
              desconto_total: 2.0,
              custo_unitario_no_momento: 5.0,
            },
            {
              codigo_venda_externo: 'EXT-001',
              data_hora: '2025-11-03T13:00:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'IT-2',
              produto_codigo_referencia: codeById.get(pQueijo),
              quantidade: 1.5,
              preco_unitario_praticado: 40.0,
              desconto_total: 0,
              custo_unitario_no_momento: 20.0,
            },
            {
              codigo_venda_externo: 'EXT-CANC-1',
              data_hora: '2025-11-04T15:00:00Z',
              situacao: 'CANCELLED',
              cancelada_em: '2025-11-04T16:00:00Z',
              motivo_cancelamento: 'Erro de digitação histórica',
              codigo_item_externo: 'IT-C1',
              produto_codigo_referencia: codeById.get(pPao),
              quantidade: 5,
              preco_unitario_praticado: 8.0,
              desconto_total: 0,
              custo_unitario_no_momento: null,
            },
          ]),
        ],
      );

      // Lote histórico INCOMPLETO de 2025-11-06 a 2025-11-09 (1 venda em 2025-11-07T01:30:00Z -> 2025-11-06 22:30 Fortaleza!)
      // 3 un Pão a 8,00 (= 24,00)
      await db.query(
        `SELECT public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6, $7::jsonb);`,
        [
          'historico_nov_parcial.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-06',
          '2025-11-09',
          false,
          JSON.stringify([
            {
              codigo_venda_externo: 'EXT-002',
              data_hora: '2025-11-07T01:30:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'IT-1',
              produto_codigo_referencia: codeById.get(pPao),
              quantidade: 3,
              preco_unitario_praticado: 8.0,
              desconto_total: 0,
              custo_unitario_no_momento: null,
            },
          ]),
        ],
      );

      // Também cria uma venda manual HOJE e outra venda manual cancelada hoje para testar exclusão manual
      const vHoje = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.registrar_venda_manual($1::jsonb, $2::uuid);`,
          [
            JSON.stringify([
              {
                produto_id: pPao,
                quantidade: 2,
                preco_unitario_praticado: 8.0,
                desconto_total: 1.0,
              },
            ]),
            'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          ],
        )
      ).rows[0].id;
      const itensV = await db.query<{ id: string }>(
        `SELECT id FROM public.item_venda WHERE venda_id = $1;`,
        [vHoje],
      );
      await db.query(`SELECT public.cancelar_venda($1::uuid, $2, $3::jsonb);`, [
        vHoje,
        'Cliente desistiu no balcão',
        JSON.stringify([{ item_venda_id: itensV.rows[0].id, destino: 'RETURN_TO_STOCK' }]),
      ]);
    });

    // Dados do Estabelecimento B (isolamento RLS)
    await asRole('authenticated', USER_B, async () => {
      await db.query(
        `SELECT id FROM public.criar_produto_com_abertura('Produto Sigiloso B', NULL, 'un', 999.00, 500.00, 10, 1, NULL);`,
      );
    });
  });

  afterAll(async () => {
    await db.close();
  });

  it('bloqueia acesso anon e isola KPIs e estoque por estabelecimento via RLS', async () => {
    await expect(
      asRole('anon', null, async () =>
        db.query(`SELECT public.obter_dashboard_vendas_resumo('2025-11-01', '2025-11-10', 'DAY');`),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('anon', null, async () => db.query(`SELECT public.obter_dashboard_estoque_atual();`)),
    ).rejects.toThrow();

    const estoqueB = await asRole('authenticated', USER_B, async () => {
      const res = await db.query<{ data: Record<string, unknown> }>(
        `SELECT public.obter_dashboard_estoque_atual() AS data;`,
      );
      return res.rows[0].data as {
        resumo: { valor_estimado_estoque: number; total_produtos_ativos: number };
        alertas_reposicao: Array<{ nome: string }>;
      };
    });

    expect(estoqueB.resumo.total_produtos_ativos).toBe(1);
    expect(estoqueB.resumo.valor_estimado_estoque).toBe(500);
    expect(estoqueB.alertas_reposicao.map((a) => a.nome)).toEqual(['Produto Sigiloso B']);

    const vendasB = await asRole('authenticated', USER_B, async () => {
      const res = await db.query<{ data: Record<string, unknown> }>(
        `SELECT public.obter_dashboard_vendas_resumo('2025-11-01', '2025-11-10', 'DAY') AS data;`,
      );
      return res.rows[0].data as {
        resumo: {
          faturamento_total: number;
          quantidade_vendas: number;
          ticket_medio: number | null;
        };
      };
    });

    expect(vendasB.resumo.faturamento_total).toBe(0);
    expect(vendasB.resumo.quantidade_vendas).toBe(0);
    expect(vendasB.resumo.ticket_medio).toBeNull();
    expect(estAId).not.toBe(estBId);
  });

  it('calcula KPI-001 a KPI-005 excluindo canceladas, respeitando fuso Fortaleza e segmentando unidades', async () => {
    const dash = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          resumo: {
            faturamento_total: number;
            quantidade_vendas: number;
            ticket_medio: number | null;
            vendas_importadas_validas: number;
            vendas_manuais_validas: number;
            vendas_canceladas_periodo: number;
          };
          quantidades_por_unidade: Array<{
            unidade_medida: string;
            quantidade_total: number;
            faturamento_total: number;
          }>;
          ranking_produtos: Array<{ nome: string; unidade_medida: string; faturamento: number }>;
          desempenho_categorias: Array<{ categoria_nome: string; faturamento: number }>;
          serie_temporal: Array<{
            bucket_chave: string;
            faturamento: number | null;
            quantidade_vendas: number | null;
            cobertura_status: string;
          }>;
        };
      }>(`SELECT public.obter_dashboard_vendas_resumo('2025-11-01', '2025-11-12', 'DAY') AS data;`);
      return res.rows[0].data;
    });

    // EXT-001 (78.00) + EXT-002 (24.00) = 102.00; EXT-CANC-1 excluída!
    expect(dash.resumo.faturamento_total).toBe(102);
    expect(dash.resumo.quantidade_vendas).toBe(2);
    expect(dash.resumo.ticket_medio).toBe(51);
    expect(dash.resumo.vendas_importadas_validas).toBe(2);
    expect(dash.resumo.vendas_manuais_validas).toBe(0);
    expect(dash.resumo.vendas_canceladas_periodo).toBe(1);

    // KPI-003 segmentado: un = 2 (Suco) + 3 (Pão) = 5 un; kg = 1.5 kg (nunca somado com un!)
    const un = dash.quantidades_por_unidade.find((q) => q.unidade_medida === 'un');
    const kg = dash.quantidades_por_unidade.find((q) => q.unidade_medida === 'kg');
    expect(un?.quantidade_total).toBe(5);
    expect(kg?.quantidade_total).toBe(1.5);

    // Cobertura temporal dia a dia:
    const porDia = new Map(dash.serie_temporal.map((p) => [p.bucket_chave, p]));
    // 2025-11-01 (sábado, funciona=true, coberto pelo lote completo, 0 vendas) -> COBERTO_ZERO (0)
    expect(porDia.get('2025-11-01')?.cobertura_status).toBe('COBERTO_ZERO');
    expect(porDia.get('2025-11-01')?.faturamento).toBe(0);
    // 2025-11-02 (domingo, funciona=false) -> NAO_OPERACIONAL (null)
    expect(porDia.get('2025-11-02')?.cobertura_status).toBe('NAO_OPERACIONAL');
    expect(porDia.get('2025-11-02')?.faturamento).toBeNull();
    // 2025-11-03 -> venda EXT-001 (78.00)
    expect(porDia.get('2025-11-03')?.faturamento).toBe(78);
    expect(porDia.get('2025-11-03')?.cobertura_status).toBe('COBERTO');
    // 2025-11-06 (2025-11-07T01:30Z em Fortaleza!) -> EXT-002 (24.00) com cobertura parcial
    expect(porDia.get('2025-11-06')?.faturamento).toBe(24);
    expect(porDia.get('2025-11-06')?.cobertura_status).toBe('PARCIAL_COM_DADOS');
    // 2025-11-07 e 2025-11-08 (lote incompleto, 0 vendas) -> SEM_COBERTURA (null, nunca 0!)
    expect(porDia.get('2025-11-07')?.cobertura_status).toBe('SEM_COBERTURA');
    expect(porDia.get('2025-11-07')?.faturamento).toBeNull();
    // 2025-11-10 (início da cobertura manual, segunda-feira ativa, 0 vendas) -> COBERTO_ZERO (0)
    expect(porDia.get('2025-11-10')?.cobertura_status).toBe('COBERTO_ZERO');
    expect(porDia.get('2025-11-10')?.faturamento).toBe(0);
  });

  it('retorna situação atual de estoque (KPI-006..008) excluindo inativos e sinalizando custos ausentes', async () => {
    const estoqueA = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          resumo: {
            total_produtos_ativos: number;
            total_produtos_inativos: number;
            produtos_estoque_baixo: number;
            produtos_sem_estoque: number;
            produtos_estoque_normal: number;
            produtos_com_custo: number;
            produtos_sem_custo: number;
            produtos_com_saldo_sem_custo: number;
            valor_estimado_estoque: number | null;
          };
          alertas_reposicao: Array<{ nome: string; situacao_estoque: string }>;
        };
      }>(`SELECT public.obter_dashboard_estoque_atual() AS data;`);
      return res.rows[0].data;
    });

    // Ativos: Suco (2*5=10, baixo), Queijo (0*20=0, sem estoque), Pão (10*NULL, normal, sem custo); Inativo: Bolo
    expect(estoqueA.resumo.total_produtos_ativos).toBe(3);
    expect(estoqueA.resumo.total_produtos_inativos).toBe(1);
    expect(estoqueA.resumo.produtos_estoque_baixo).toBe(1);
    expect(estoqueA.resumo.produtos_sem_estoque).toBe(1);
    expect(estoqueA.resumo.produtos_estoque_normal).toBe(1);
    expect(estoqueA.resumo.produtos_com_custo).toBe(2);
    expect(estoqueA.resumo.produtos_sem_custo).toBe(1);
    expect(estoqueA.resumo.produtos_com_saldo_sem_custo).toBe(1);
    expect(estoqueA.resumo.valor_estimado_estoque).toBe(10);
    // Bolo Antigo (inativo) não pode aparecer nos alertas
    expect(estoqueA.alertas_reposicao).toEqual([
      expect.objectContaining({ nome: 'Queijo Minas', situacao_estoque: 'SEM_ESTOQUE' }),
      expect.objectContaining({ nome: 'Suco 1L', situacao_estoque: 'ESTOQUE_BAIXO' }),
    ]);
  });

  it('valida datas inválidas e granularidade inválida no servidor', async () => {
    await expect(
      asRole('authenticated', USER_A, async () =>
        db.query(`SELECT public.obter_dashboard_vendas_resumo('2025-11-10', '2025-11-01', 'DAY');`),
      ),
    ).rejects.toThrow(/posterior/i);

    await expect(
      asRole('authenticated', USER_A, async () =>
        db.query(
          `SELECT public.obter_dashboard_vendas_resumo('2025-11-01', '2025-11-10', 'INVALIDO');`,
        ),
      ),
    ).rejects.toThrow(/granularidade/i);
  });
});
