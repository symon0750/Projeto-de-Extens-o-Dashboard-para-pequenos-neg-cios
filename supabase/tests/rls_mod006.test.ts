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

describe('MOD-006 PostgreSQL RPCs (Filtros, Série Base, Cancelamentos, Cobertura & RLS)', () => {
  let db: PGlite;
  let catBebId: string;
  let pSucoId: string;
  let pQueijoId: string;
  let pPaoId: string;
  let pInativoComVendaId: string;
  let pInativoSemVendaId: string;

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
      '202612100007_mod006_analise_estatistica.sql',
    ];

    for (const file of migrations) {
      const sql = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations', file), 'utf8');
      await db.exec(sql);
    }

    await db.query(
      `INSERT INTO auth.users (id, email) VALUES ($1, 'alfa@teste.com'), ($2, 'beta@teste.com');`,
      [USER_A, USER_B],
    );

    // Estabelecimento A: funciona seg..sáb (1..6), fecha domingo (0); cobertura manual >= 2025-11-10
    await asRole('authenticated', USER_A, async () => {
      await db.query(
        `SELECT id FROM public.onboarding_estabelecimento($1, $2::date, $3::smallint[], $4::date);`,
        ['Mercadinho Alfa', '2025-11-10', [1, 2, 3, 4, 5, 6], '2025-11-01'],
      );
    });

    // Estabelecimento B: isolado
    await asRole('authenticated', USER_B, async () => {
      await db.query(
        `SELECT id FROM public.onboarding_estabelecimento($1, $2::date, $3::smallint[], $4::date);`,
        ['Padaria Beta', '2025-11-01', [0, 1, 2, 3, 4, 5, 6], '2025-11-01'],
      );
    });

    await asRole('authenticated', USER_A, async () => {
      catBebId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.categoria (nome, nome_normalizado) VALUES ('Bebidas', 'bebidas') RETURNING id;`,
        )
      ).rows[0].id;
      const catLatId = (
        await db.query<{ id: string }>(
          `INSERT INTO public.categoria (nome, nome_normalizado) VALUES ('Laticínios', 'laticínios') RETURNING id;`,
        )
      ).rows[0].id;

      pSucoId = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Suco 1L', $1, 'un', 10.00, 5.00, 5, 10, NULL);`,
          [catBebId],
        )
      ).rows[0].id;
      pQueijoId = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Queijo Minas', $1, 'kg', 40.00, 20.00, 1, 5, NULL);`,
          [catLatId],
        )
      ).rows[0].id;
      pPaoId = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Pão Caseiro', NULL, 'un', 8.00, NULL, 2, 10, NULL);`,
        )
      ).rows[0].id;
      pInativoComVendaId = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Bolo Sazonal', NULL, 'un', 25.00, 12.00, 2, 0, NULL);`,
        )
      ).rows[0].id;
      pInativoSemVendaId = (
        await db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Item Arquivado', NULL, 'un', 15.00, 8.00, 0, 0, NULL);`,
        )
      ).rows[0].id;

      const codes = await db.query<{ id: string; codigo_referencia: string }>(
        `SELECT id, codigo_referencia FROM public.produto WHERE id = ANY($1::uuid[]);`,
        [[pSucoId, pQueijoId, pPaoId, pInativoComVendaId]],
      );
      const codeById = new Map(codes.rows.map((r) => [r.id, r.codigo_referencia]));

      // Lote completo: 2025-11-01 a 2025-11-05
      // 2025-11-03 10:00 Fortaleza (13:00Z): Suco 2 un (preco 10, desc 2 -> sub 18) + Queijo 1.5 kg (preco 40, desc 0 -> sub 60)
      // 2025-11-04 12:00 Fortaleza: Bolo Sazonal 1 un (sub 25) -> depois o produto será inativado
      // 2025-11-04 13:00 Fortaleza: venda CANCELLED de Pão (não pode entrar em agregados_diarios!)
      await db.query(
        `SELECT public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6, $7::jsonb);`,
        [
          'lote_completo_nov.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-01',
          '2025-11-05',
          true,
          JSON.stringify([
            {
              codigo_venda_externo: 'H-001',
              data_hora: '2025-11-03T13:00:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'H-001-1',
              produto_codigo_referencia: codeById.get(pSucoId),
              quantidade: 2,
              preco_unitario_praticado: 10,
              desconto_total: 2,
              custo_unitario_no_momento: 5,
            },
            {
              codigo_venda_externo: 'H-001',
              data_hora: '2025-11-03T13:00:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'H-001-2',
              produto_codigo_referencia: codeById.get(pQueijoId),
              quantidade: 1.5,
              preco_unitario_praticado: 40,
              desconto_total: 0,
              custo_unitario_no_momento: 20,
            },
            {
              codigo_venda_externo: 'H-002',
              data_hora: '2025-11-04T15:00:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'H-002-1',
              produto_codigo_referencia: codeById.get(pInativoComVendaId),
              quantidade: 1,
              preco_unitario_praticado: 25,
              desconto_total: 0,
              custo_unitario_no_momento: 12,
            },
            {
              codigo_venda_externo: 'H-CANC',
              data_hora: '2025-11-04T16:00:00Z',
              situacao: 'CANCELLED',
              cancelada_em: '2025-11-04T17:00:00Z',
              motivo_cancelamento: 'Cancelamento histórico',
              codigo_item_externo: 'H-CANC-1',
              produto_codigo_referencia: codeById.get(pPaoId),
              quantidade: 4,
              preco_unitario_praticado: 8,
              desconto_total: 0,
              custo_unitario_no_momento: null,
            },
          ]),
        ],
      );

      // Lote incompleto: 2025-11-06 a 2025-11-09
      // 2025-11-07T01:30:00Z = 2025-11-06 22:30 America/Fortaleza!
      await db.query(
        `SELECT public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6, $7::jsonb);`,
        [
          'lote_incompleto_nov.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-06',
          '2025-11-09',
          false,
          JSON.stringify([
            {
              codigo_venda_externo: 'H-003',
              data_hora: '2025-11-07T01:30:00Z',
              situacao: 'COMPLETED',
              cancelada_em: null,
              motivo_cancelamento: null,
              codigo_item_externo: 'H-003-1',
              produto_codigo_referencia: codeById.get(pPaoId),
              quantidade: 3,
              preco_unitario_praticado: 8,
              desconto_total: 0,
              custo_unitario_no_momento: null,
            },
          ]),
        ],
      );

      await db.query(`UPDATE public.produto SET ativo = false WHERE id = ANY($1::uuid[]);`, [
        [pInativoComVendaId, pInativoSemVendaId],
      ]);
    });

    await asRole('authenticated', USER_B, async () => {
      await db.query(
        `SELECT id FROM public.criar_produto_com_abertura('Produto Secreto B', NULL, 'un', 99.00, 40.00, 1, 5, NULL);`,
      );
    });
  });

  afterAll(async () => {
    await db.close();
  });

  it('bloqueia acesso anônimo e isola opções de filtro e base analítica entre estabelecimentos via RLS', async () => {
    await expect(
      asRole('anon', null, async () => db.query(`SELECT public.obter_opcoes_filtro_analise();`)),
    ).rejects.toThrow();

    await expect(
      asRole('anon', null, async () =>
        db.query(`SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10');`),
      ),
    ).rejects.toThrow();

    const opcoesB = await asRole('authenticated', USER_B, async () => {
      const res = await db.query<{ data: { produtos: Array<{ nome: string }> } }>(
        `SELECT public.obter_opcoes_filtro_analise() AS data;`,
      );
      return res.rows[0].data;
    });

    expect(opcoesB.produtos.map((p) => p.nome)).toEqual(['Produto Secreto B']);

    const baseB = await asRole('authenticated', USER_B, async () => {
      const res = await db.query<{
        data: { produtos: Array<{ nome: string }>; agregados_diarios: unknown[] };
      }>(`SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10') AS data;`);
      return res.rows[0].data;
    });

    expect(baseB.produtos.map((p) => p.nome)).toEqual(['Produto Secreto B']);
    expect(baseB.agregados_diarios).toHaveLength(0);
  });

  it('lista produtos inativos apenas quando possuem histórico de vendas e aplica filtros por categoria e produto', async () => {
    const opcoesA = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          categorias: Array<{ id: string; nome: string }>;
          produtos: Array<{
            id: string;
            nome: string;
            ativo: boolean;
            tem_historico_vendas: boolean;
          }>;
        };
      }>(`SELECT public.obter_opcoes_filtro_analise() AS data;`);
      return res.rows[0].data;
    });

    const nomes = opcoesA.produtos.map((p) => p.nome);
    expect(nomes).toContain('Bolo Sazonal');
    expect(nomes).not.toContain('Item Arquivado');
    const bolo = opcoesA.produtos.find((p) => p.nome === 'Bolo Sazonal');
    expect(bolo?.ativo).toBe(false);
    expect(bolo?.tem_historico_vendas).toBe(true);

    // Filtro por categoria Bebidas
    const baseBebidas = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          produtos: Array<{ id: string; nome: string }>;
          agregados_diarios: Array<{ produto_id: string; quantidade: number; faturamento: number }>;
        };
      }>(
        `SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10', $1::uuid, false, NULL) AS data;`,
        [catBebId],
      );
      return res.rows[0].data;
    });

    expect(baseBebidas.produtos.map((p) => p.nome)).toEqual(['Suco 1L']);
    expect(baseBebidas.agregados_diarios).toHaveLength(1);
    expect(baseBebidas.agregados_diarios[0].faturamento).toBe(18);

    // Filtro sem categoria
    const baseSemCat = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          produtos: Array<{ id: string; nome: string }>;
          agregados_diarios: Array<{ data_dia: string; produto_id: string; faturamento: number }>;
        };
      }>(
        `SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10', NULL, true, NULL) AS data;`,
      );
      return res.rows[0].data;
    });

    expect(baseSemCat.produtos.map((p) => p.nome)).toEqual(['Pão Caseiro', 'Bolo Sazonal']);
    // 2025-11-04 Bolo (25) e 2025-11-06 Pão (24; 2025-11-07T01:30Z em Fortaleza); H-CANC excluída!
    expect(baseSemCat.agregados_diarios).toHaveLength(2);

    // Filtro por múltiplos produtos específicos
    const baseMulti = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          produtos: Array<{ id: string; nome: string }>;
          agregados_diarios: Array<{ produto_id: string }>;
        };
      }>(
        `SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10', NULL, false, $1::uuid[]) AS data;`,
        [[pSucoId, pQueijoId]],
      );
      return res.rows[0].data;
    });

    expect(baseMulti.produtos.map((p) => p.nome).sort()).toEqual(['Queijo Minas', 'Suco 1L']);
    expect(baseMulti.agregados_diarios).toHaveLength(2);
  });

  it('retorna calendário diário com distinção entre dia coberto, não operacional, lote incompleto e cancelamentos', async () => {
    const base = await asRole('authenticated', USER_A, async () => {
      const res = await db.query<{
        data: {
          resumo_vendas: {
            vendas_validas_periodo: number;
            vendas_canceladas_periodo: number;
          };
          dias_calendario: Array<{
            data_dia: string;
            funciona: boolean | null;
            coberto_manual: boolean;
            coberto_import: boolean;
            dia_coberto: boolean;
          }>;
          lotes_historicos: Array<{ nome_arquivo: string; historico_completo: boolean }>;
        };
      }>(`SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-12') AS data;`);
      return res.rows[0].data;
    });

    expect(base.resumo_vendas.vendas_validas_periodo).toBe(3);
    expect(base.resumo_vendas.vendas_canceladas_periodo).toBe(1);
    expect(base.lotes_historicos).toHaveLength(2);

    const dias = new Map(base.dias_calendario.map((d) => [d.data_dia, d]));
    expect(dias.get('2025-11-01')?.funciona).toBe(true);
    expect(dias.get('2025-11-01')?.dia_coberto).toBe(true); // lote completo
    expect(dias.get('2025-11-02')?.funciona).toBe(false); // domingo não operacional
    expect(dias.get('2025-11-07')?.coberto_import).toBe(false); // lote incompleto
    expect(dias.get('2025-11-07')?.dia_coberto).toBe(false);
    expect(dias.get('2025-11-10')?.coberto_manual).toBe(true);
    expect(dias.get('2025-11-10')?.dia_coberto).toBe(true);
  });

  it('valida parâmetros inválidos no servidor', async () => {
    await expect(
      asRole('authenticated', USER_A, async () =>
        db.query(`SELECT public.obter_base_analise_estatistica('2025-11-10', '2025-11-01');`),
      ),
    ).rejects.toThrow(/posterior/i);

    await expect(
      asRole('authenticated', USER_A, async () =>
        db.query(`SELECT public.obter_base_analise_estatistica('2020-01-01', '2026-12-01');`),
      ),
    ).rejects.toThrow(/1\.827 dias/i);

    await expect(
      asRole('authenticated', USER_A, async () =>
        db.query(
          `SELECT public.obter_base_analise_estatistica('2025-11-01', '2025-11-10', $1::uuid, true, NULL);`,
          [catBebId],
        ),
      ),
    ).rejects.toThrow(/simultaneamente/i);
  });
});
