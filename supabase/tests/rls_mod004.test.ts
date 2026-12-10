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

describe('MOD-004 PostgreSQL Migration, Importação Atômica, Exportação Estruturada, Imutabilidade & RLS', () => {
  let db: PGlite;
  let estAId: string;
  let estBId: string;
  let loteCatalogoAId: string;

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
      GRANT USAGE ON SCHEMA auth TO authenticated;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

      INSERT INTO auth.users (id, email) VALUES
        ('${USER_A}', 'comerciante.a@exemplo.com'),
        ('${USER_B}', 'comerciante.b@exemplo.com');
    `);

    const migrations = [
      'supabase/migrations/202612100001_mod000_fundacao_estabelecimento.sql',
      'supabase/migrations/202612100002_mod001_produtos_categorias.sql',
      'supabase/migrations/202612100003_mod002_estoque.sql',
      'supabase/migrations/202612100004_mod003_vendas.sql',
      'supabase/migrations/202612100005_mod004_importacao_exportacao.sql',
    ];
    for (const file of migrations) {
      const sql = fs.readFileSync(path.resolve(process.cwd(), file), 'utf-8');
      await db.exec(sql);
    }

    estAId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.onboarding_estabelecimento('Mercearia Alfa', NULL, ARRAY[1,2,3,4,5]::smallint[], '2026-01-01')`,
        ),
      )
    ).rows[0].id;

    estBId = (
      await asRole('authenticated', USER_B, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.onboarding_estabelecimento('Padaria Beta', NULL, ARRAY[1,2,3,4,5]::smallint[], '2026-01-01')`,
        ),
      )
    ).rows[0].id;

    // Cria categoria pré-existente para testar reutilização normalizada em A
    await asRole('authenticated', USER_A, () =>
      db.query(
        `INSERT INTO public.categoria (nome, nome_normalizado) VALUES ('Bebidas', public.fn_normalizar_nome_categoria('Bebidas'))`,
      ),
    );
  });

  afterAll(async () => {
    await db.close();
  });

  it('rejeita formato não-XLSX, versão incompatível e contrato de abas/cabeçalhos adulterado no servidor', async () => {
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
          [
            'catalogo.csv',
            '1.0.0',
            JSON.stringify(metaOf('CATALOGO')),
            JSON.stringify([{ linha: 2, nome: 'Laticínios', ativa: true }]),
            JSON.stringify([]),
          ],
        ),
      ),
    ).rejects.toThrow(/Somente arquivos no formato oficial \.xlsx são aceitos/i);

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
          [
            'catalogo.xlsx',
            '0.9.0',
            JSON.stringify({ ...metaOf('CATALOGO'), versao_modelo: '0.9.0' }),
            JSON.stringify([{ linha: 2, nome: 'Laticínios', ativa: true }]),
            JSON.stringify([]),
          ],
        ),
      ),
    ).rejects.toThrow(/Versão do modelo incompatível/i);

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
          [
            'catalogo.xlsx',
            '1.0.0',
            JSON.stringify({ ...metaOf('CATALOGO'), abas: ['INSTRUCOES', 'PRODUTOS'] }),
            JSON.stringify([]),
            JSON.stringify([]),
          ],
        ),
      ),
    ).rejects.toThrow(/exige as abas INSTRUCOES, CATEGORIAS e PRODUTOS/i);
  });

  it('importa catálogo atomicamente reutilizando categoria equivalente, detecta reimportação idêntica e faz rollback total em conflito', async () => {
    const categorias = [
      { linha: 2, nome: '  BEBIDAS  ', ativa: true }, // Reutiliza 'Bebidas' existente
      { linha: 3, nome: 'Mercearia Seca', ativa: true }, // Nova categoria
    ];
    const produtos = [
      {
        linha: 2,
        codigo_referencia: 'REF-SUC-01',
        nome: 'Suco de Uva Integral 1L',
        categoria_nome: 'bebidas',
        unidade_medida: 'un',
        preco_venda_atual: 14.9,
        custo_unitario_atual: 8.5,
        estoque_minimo: 5,
        ativo: true,
      },
      {
        linha: 3,
        codigo_referencia: 'REF-ARR-05',
        nome: 'Arroz Parboilizado',
        categoria_nome: 'Mercearia Seca',
        unidade_medida: 'kg',
        preco_venda_atual: 7.5,
        custo_unitario_atual: null,
        estoque_minimo: 2.5,
        ativo: true,
      },
      {
        linha: 4,
        codigo_referencia: 'REF-DESAT',
        nome: 'Biscoito Sazonal',
        categoria_nome: null,
        unidade_medida: 'un',
        preco_venda_atual: 4.5,
        custo_unitario_atual: 2.0,
        estoque_minimo: 0,
        ativo: false,
      },
    ];

    const resLote = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string; quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT id, quantidade_nova, quantidade_duplicada FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
        [
          'catalogo_inicial.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('CATALOGO')),
          JSON.stringify(categorias),
          JSON.stringify(produtos),
        ],
      ),
    );
    loteCatalogoAId = resLote.rows[0].id;
    // 'Mercearia Seca' (1 cat) + 3 produtos = 4 novos; 'BEBIDAS' reutilizada = 1 duplicada
    expect(resLote.rows[0].quantidade_nova).toBe(4);
    expect(resLote.rows[0].quantidade_duplicada).toBe(1);

    // Produtos importados pelo catálogo iniciam com estoque_atual = 0 e nenhuma movimentação
    const prodsDb = await asRole('authenticated', USER_A, () =>
      db.query<{ codigo_referencia: string; estoque_atual: string }>(
        `SELECT codigo_referencia, estoque_atual::text FROM public.produto WHERE estabelecimento_id = $1 ORDER BY codigo_referencia`,
        [estAId],
      ),
    );
    expect(prodsDb.rows).toHaveLength(3);
    expect(prodsDb.rows.every((p) => Number(p.estoque_atual) === 0)).toBe(true);

    // Reimportação idêntica -> 0 novos, 5 duplicados, sem duplicar tabela
    const resReimport = await asRole('authenticated', USER_A, () =>
      db.query<{ quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT quantidade_nova, quantidade_duplicada FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
        [
          'catalogo_reimport.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('CATALOGO')),
          JSON.stringify(categorias),
          JSON.stringify(produtos),
        ],
      ),
    );
    expect(resReimport.rows[0].quantidade_nova).toBe(0);
    expect(resReimport.rows[0].quantidade_duplicada).toBe(5);

    // Conflito no último item após item novo -> ROLLBACK TOTAL (nenhuma categoria nem produto novo fica salvo)
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
          [
            'catalogo_conflito.xlsx',
            '1.0.0',
            JSON.stringify(metaOf('CATALOGO')),
            JSON.stringify([{ linha: 2, nome: 'Padaria Especial', ativa: true }]),
            JSON.stringify([
              {
                linha: 2,
                codigo_referencia: 'REF-NOVO-OK',
                nome: 'Produto Novo Antes do Conflito',
                categoria_nome: 'Padaria Especial',
                unidade_medida: 'un',
                preco_venda_atual: 10.0,
                custo_unitario_atual: 5.0,
                estoque_minimo: 1,
                ativo: true,
              },
              {
                linha: 3,
                codigo_referencia: 'REF-SUC-01',
                nome: 'Suco de Uva Integral 1L',
                categoria_nome: 'bebidas',
                unidade_medida: 'un',
                preco_venda_atual: 19.99, // Preço divergente!
                custo_unitario_atual: 8.5,
                estoque_minimo: 5,
                ativo: true,
              },
            ]),
          ],
        ),
      ),
    ).rejects.toThrow(/não será sobrescrito/i);

    const checkRollback = await asRole('authenticated', USER_A, () =>
      db.query(
        `SELECT count(*)::int AS cats, (SELECT count(*)::int FROM public.produto) AS prods FROM public.categoria`,
      ),
    );
    expect(checkRollback.rows[0]).toEqual({ cats: 2, prods: 3 });
  });

  it('importa vendas históricas multi-item concluídas e canceladas (IMPORT) sem baixar estoque e valida idempotência/rollback', async () => {
    const linhas = [
      // Venda multi-item concluída (referenciando inclusive produto inativo REF-DESAT)
      {
        linha: 2,
        codigo_venda_externo: 'EXT-2025-100',
        data_hora: '2025-11-10T14:30:00-03:00',
        situacao: 'COMPLETED',
        cancelada_em: null,
        motivo_cancelamento: null,
        codigo_item_externo: 'IT-1',
        produto_codigo_referencia: 'REF-SUC-01',
        quantidade: 2,
        preco_unitario_praticado: 14.5,
        desconto_total: 1.0, // subtotal = 28.00
        custo_unitario_no_momento: 8.5,
      },
      {
        linha: 3,
        codigo_venda_externo: 'EXT-2025-100',
        data_hora: '2025-11-10T14:30:00-03:00',
        situacao: 'COMPLETED',
        cancelada_em: null,
        motivo_cancelamento: null,
        codigo_item_externo: 'IT-2',
        produto_codigo_referencia: 'REF-ARR-05',
        quantidade: 1.5,
        preco_unitario_praticado: 7.5,
        desconto_total: 0, // subtotal = 11.25 -> total venda = 39.25
        custo_unitario_no_momento: 4.1,
      },
      {
        linha: 4,
        codigo_venda_externo: 'EXT-2025-100',
        data_hora: '2025-11-10T14:30:00-03:00',
        situacao: 'COMPLETED',
        cancelada_em: null,
        motivo_cancelamento: null,
        codigo_item_externo: 'IT-3',
        produto_codigo_referencia: 'REF-DESAT',
        quantidade: 1,
        preco_unitario_praticado: 4.5,
        desconto_total: 0, // total venda = 43.75
        custo_unitario_no_momento: 2.0,
      },
      // Venda histórica cancelada
      {
        linha: 5,
        codigo_venda_externo: 'EXT-2025-101',
        data_hora: '2025-11-12T10:00:00-03:00',
        situacao: 'CANCELLED',
        cancelada_em: '2025-11-12T10:15:00-03:00',
        motivo_cancelamento: 'Registro cancelado na planilha de origem',
        codigo_item_externo: 'IT-1',
        produto_codigo_referencia: 'REF-SUC-01',
        quantidade: 3,
        preco_unitario_praticado: 14.9,
        desconto_total: 0,
        custo_unitario_no_momento: 8.5,
      },
    ];

    const resLote = await asRole('authenticated', USER_A, () =>
      db.query<{
        id: string;
        quantidade_nova: number;
        quantidade_duplicada: number;
        periodo_coberto_inicio: string;
        periodo_coberto_fim: string;
        historico_completo: boolean;
      }>(
        `SELECT id, quantidade_nova, quantidade_duplicada, periodo_coberto_inicio::text, periodo_coberto_fim::text, historico_completo
         FROM public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6::boolean, $7::jsonb)`,
        [
          'vendas_nov_2025.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-01',
          '2025-11-30',
          true,
          JSON.stringify(linhas),
        ],
      ),
    );
    expect(resLote.rows[0].quantidade_nova).toBe(2);
    expect(resLote.rows[0].quantidade_duplicada).toBe(0);
    expect(resLote.rows[0].periodo_coberto_inicio).toBe('2025-11-01');
    expect(resLote.rows[0].periodo_coberto_fim).toBe('2025-11-30');
    expect(resLote.rows[0].historico_completo).toBe(true);

    // Verifica que vendas IMPORT não criaram movimentações e não alteraram saldo
    const estadoVendasEMovs = await asRole('authenticated', USER_A, () =>
      db.query<{
        codigo_externo: string;
        origem: string;
        situacao: string;
        valor_total: string;
        lote_importacao_id: string | null;
      }>(
        `SELECT codigo_externo, origem, situacao, valor_total::text, lote_importacao_id FROM public.venda ORDER BY codigo_externo`,
      ),
    );
    expect(estadoVendasEMovs.rows).toHaveLength(2);
    expect(estadoVendasEMovs.rows[0]).toMatchObject({
      codigo_externo: 'EXT-2025-100',
      origem: 'IMPORT',
      situacao: 'COMPLETED',
      lote_importacao_id: resLote.rows[0].id,
    });
    expect(Number(estadoVendasEMovs.rows[0].valor_total)).toBe(43.75);
    expect(estadoVendasEMovs.rows[1]).toMatchObject({
      codigo_externo: 'EXT-2025-101',
      origem: 'IMPORT',
      situacao: 'CANCELLED',
    });

    const movs = await asRole('authenticated', USER_A, () =>
      db.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.movimentacao_estoque`),
    );
    expect(movs.rows[0].total).toBe(0);

    // Reimportação idêntica -> 0 novas, 2 duplicadas
    const resDup = await asRole('authenticated', USER_A, () =>
      db.query<{ quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT quantidade_nova, quantidade_duplicada
         FROM public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6::boolean, $7::jsonb)`,
        [
          'vendas_nov_2025_dup.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-01',
          '2025-11-30',
          true,
          JSON.stringify(linhas),
        ],
      ),
    );
    expect(resDup.rows[0]).toEqual({ quantidade_nova: 0, quantidade_duplicada: 2 });

    // Conflito com venda existente após venda nova -> ROLLBACK TOTAL
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6::boolean, $7::jsonb)`,
          [
            'vendas_conflito.xlsx',
            '1.0.0',
            JSON.stringify(metaOf('VENDAS_HISTORICAS')),
            '2025-11-01',
            '2025-11-30',
            false,
            JSON.stringify([
              {
                linha: 2,
                codigo_venda_externo: 'EXT-2025-NOVA-999',
                data_hora: '2025-11-20T12:00:00-03:00',
                situacao: 'COMPLETED',
                cancelada_em: null,
                motivo_cancelamento: null,
                codigo_item_externo: 'IT-1',
                produto_codigo_referencia: 'REF-SUC-01',
                quantidade: 1,
                preco_unitario_praticado: 14.9,
                desconto_total: 0,
                custo_unitario_no_momento: 8.5,
              },
              {
                ...linhas[0],
                linha: 3,
                preco_unitario_praticado: 9.99, // Preço conflitante em EXT-2025-100!
              },
              linhas[1],
              linhas[2],
            ]),
          ],
        ),
      ),
    ).rejects.toThrow(/não pode ser sobrescrita/i);

    const vendasCount = await asRole('authenticated', USER_A, () =>
      db.query<{ total: number }>(`SELECT count(*)::int AS total FROM public.venda`),
    );
    expect(vendasCount.rows[0].total).toBe(2);
  });

  it('importa posição de estoque como OPENING apenas sem histórico de movimentação, trata saldo 0, no-op idêntico e bloqueia divergência com rollback', async () => {
    // Apesar de REF-SUC-01 e REF-ARR-05 terem item_venda de IMPORT, têm 0 movimentacao_estoque -> abertura permitida!
    const posicoes = [
      {
        linha: 2,
        codigo_referencia: 'REF-SUC-01',
        produto_nome: 'Suco de Uva Integral 1L',
        unidade_medida: 'un',
        quantidade_atual: 25,
        observacao: 'Contagem inicial',
      },
      {
        linha: 3,
        codigo_referencia: 'REF-ARR-05',
        produto_nome: 'Arroz Parboilizado',
        unidade_medida: 'kg',
        quantidade_atual: 12.5,
        observacao: null,
      },
      {
        linha: 4,
        codigo_referencia: 'REF-DESAT',
        produto_nome: 'Biscoito Sazonal',
        unidade_medida: 'un',
        quantidade_atual: 0, // Zero não gera movimento OPENING!
        observacao: null,
      },
    ];

    const resLote = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string; quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT id, quantidade_nova, quantidade_duplicada
         FROM public.importar_posicao_estoque_lote($1, $2, $3::jsonb, $4::jsonb)`,
        [
          'estoque_abertura.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('POSICAO_ESTOQUE')),
          JSON.stringify(posicoes),
        ],
      ),
    );
    expect(resLote.rows[0].quantidade_nova).toBe(2);
    expect(resLote.rows[0].quantidade_duplicada).toBe(1);

    const movsAbertura = await asRole('authenticated', USER_A, () =>
      db.query<{
        tipo: string;
        quantidade_delta: string;
        origem: string;
        lote_importacao_id: string | null;
      }>(
        `SELECT tipo, quantidade_delta::text, origem, lote_importacao_id FROM public.movimentacao_estoque ORDER BY quantidade_delta`,
      ),
    );
    expect(movsAbertura.rows).toHaveLength(2);
    expect(
      movsAbertura.rows.every(
        (m) =>
          m.tipo === 'OPENING' &&
          m.origem === 'IMPORTACAO_ESTOQUE' &&
          m.lote_importacao_id === resLote.rows[0].id,
      ),
    ).toBe(true);

    // Reimportação idêntica -> no-op sem movimentação adicional
    const resNoop = await asRole('authenticated', USER_A, () =>
      db.query<{ quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT quantidade_nova, quantidade_duplicada
         FROM public.importar_posicao_estoque_lote($1, $2, $3::jsonb, $4::jsonb)`,
        [
          'estoque_noop.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('POSICAO_ESTOQUE')),
          JSON.stringify(posicoes),
        ],
      ),
    );
    expect(resNoop.rows[0]).toEqual({ quantidade_nova: 0, quantidade_duplicada: 3 });

    // Divergência em produto com histórico (REF-SUC-01 tem 25, tenta importar 24) + produto novo REF-DESAT = 2 -> ROLLBACK TOTAL!
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.importar_posicao_estoque_lote($1, $2, $3::jsonb, $4::jsonb)`,
          [
            'estoque_conflito.xlsx',
            '1.0.0',
            JSON.stringify(metaOf('POSICAO_ESTOQUE')),
            JSON.stringify([
              {
                linha: 2,
                codigo_referencia: 'REF-DESAT',
                produto_nome: 'Biscoito Sazonal',
                unidade_medida: 'un',
                quantidade_atual: 2,
                observacao: null,
              },
              {
                linha: 3,
                codigo_referencia: 'REF-SUC-01',
                produto_nome: 'Suco de Uva Integral 1L',
                unidade_medida: 'un',
                quantidade_atual: 24,
                observacao: null,
              },
            ]),
          ],
        ),
      ),
    ).rejects.toThrow(/Utilize o módulo Estoque para registrar um ajuste/i);

    const checkDesat = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string }>(
        `SELECT estoque_atual::text FROM public.produto WHERE codigo_referencia = 'REF-DESAT'`,
      ),
    );
    expect(Number(checkDesat.rows[0].estoque_atual)).toBe(0);
  });

  it('exporta vendas manuais com UUID estável e reconhece reimportação como duplicidade idêntica (round-trip UC-015)', async () => {
    const prodSuco = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.produto WHERE codigo_referencia = 'REF-SUC-01'`,
      ),
    );
    const prodId = prodSuco.rows[0].id;

    // Registra venda MANUAL no MOD-003 (baixa estoque de 25 -> 22)
    await asRole('authenticated', USER_A, () =>
      db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`, [
        JSON.stringify([
          {
            produto_id: prodId,
            quantidade: 3,
            preco_unitario_praticado: 15.0,
            desconto_total: 0.5,
          },
        ]),
        '33333333-3333-4333-8333-333333333333',
      ]),
    );

    const exportRows = await asRole('authenticated', USER_A, () =>
      db.query<{
        codigo_venda_externo: string;
        data_hora: string;
        situacao: string;
        cancelada_em: string | null;
        motivo_cancelamento: string | null;
        codigo_item_externo: string;
        produto_codigo_referencia: string;
        quantidade: string;
        preco_unitario_praticado: string;
        desconto_total: string;
        custo_unitario_no_momento: string | null;
      }>(`SELECT * FROM public.exportar_vendas_estruturadas()`),
    );
    // 2 importadas (3 + 1 itens) + 1 manual (1 item) = 5 linhas
    expect(exportRows.rows).toHaveLength(5);

    const payloadRoundTrip = exportRows.rows.map((r, i) => ({
      linha: i + 2,
      codigo_venda_externo: r.codigo_venda_externo,
      data_hora: r.data_hora,
      situacao: r.situacao,
      cancelada_em: r.cancelada_em,
      motivo_cancelamento: r.motivo_cancelamento,
      codigo_item_externo: r.codigo_item_externo,
      produto_codigo_referencia: r.produto_codigo_referencia,
      quantidade: Number(r.quantidade),
      preco_unitario_praticado: Number(r.preco_unitario_praticado),
      desconto_total: Number(r.desconto_total),
      custo_unitario_no_momento:
        r.custo_unitario_no_momento === null ? null : Number(r.custo_unitario_no_momento),
    }));

    const hoje = new Date().toISOString().slice(0, 10);
    const resRoundTrip = await asRole('authenticated', USER_A, () =>
      db.query<{ quantidade_nova: number; quantidade_duplicada: number }>(
        `SELECT quantidade_nova, quantidade_duplicada
         FROM public.importar_vendas_historicas_lote($1, $2, $3::jsonb, $4::date, $5::date, $6::boolean, $7::jsonb)`,
        [
          'roundtrip_exportado.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('VENDAS_HISTORICAS')),
          '2025-11-01',
          hoje,
          true,
          JSON.stringify(payloadRoundTrip),
        ],
      ),
    );
    // Todas as 3 vendas (2 IMPORT + 1 MANUAL) devem ser reconhecidas como duplicadas sem erro ou reinserção!
    expect(resRoundTrip.rows[0]).toEqual({ quantidade_nova: 0, quantidade_duplicada: 3 });
  });

  it('garante imutabilidade de lote_importacao e isolamento total por RLS entre estabelecimento A e B', async () => {
    // Bloqueia UPDATE/DELETE por privilégio em authenticated, por trigger no owner e INSERT direto fora da RPC
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.lote_importacao SET nome_arquivo = 'alterado.xlsx' WHERE id = $1`, [
          loteCatalogoAId,
        ]),
      ),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.lote_importacao WHERE id = $1`, [loteCatalogoAId]),
      ),
    ).rejects.toThrow(/permission denied/i);

    await expect(
      db.query(`UPDATE public.lote_importacao SET nome_arquivo = 'alterado.xlsx' WHERE id = $1`, [
        loteCatalogoAId,
      ]),
    ).rejects.toThrow(/imutáveis/i);

    await expect(
      db.query(`DELETE FROM public.lote_importacao WHERE id = $1`, [loteCatalogoAId]),
    ).rejects.toThrow(/imutáveis/i);

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `INSERT INTO public.lote_importacao (estabelecimento_id, tipo_dados, nome_arquivo, versao_modelo, quantidade_nova, quantidade_duplicada, quantidade_rejeitada)
           VALUES ($1, 'CATALOGO', 'forjado.xlsx', '1.0.0', 0, 0, 0)`,
          [estAId],
        ),
      ),
    ).rejects.toThrow(/exclusivamente por função transacional/i);

    // USER_B não enxerga lotes nem vendas exportadas de USER_A
    const lotesB = await asRole('authenticated', USER_B, () =>
      db.query(`SELECT * FROM public.listar_lotes_importacao()`),
    );
    expect(lotesB.rows).toHaveLength(0);

    const exportB = await asRole('authenticated', USER_B, () =>
      db.query(`SELECT * FROM public.exportar_vendas_estruturadas()`),
    );
    expect(exportB.rows).toHaveLength(0);

    // USER_B pode usar exatamente os mesmos códigos externos e códigos de produto sem conflitar com A
    const catB = await asRole('authenticated', USER_B, () =>
      db.query<{ estabelecimento_id: string; quantidade_nova: number }>(
        `SELECT estabelecimento_id, quantidade_nova FROM public.importar_catalogo_lote($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)`,
        [
          'catalogo_b.xlsx',
          '1.0.0',
          JSON.stringify(metaOf('CATALOGO')),
          JSON.stringify([{ linha: 2, nome: 'Bebidas', ativa: true }]),
          JSON.stringify([
            {
              linha: 2,
              codigo_referencia: 'REF-SUC-01',
              nome: 'Suco da Padaria Beta',
              categoria_nome: 'Bebidas',
              unidade_medida: 'un',
              preco_venda_atual: 12.0,
              custo_unitario_atual: 6.0,
              estoque_minimo: 2,
              ativo: true,
            },
          ]),
        ],
      ),
    );
    expect(catB.rows[0].estabelecimento_id).toBe(estBId);
    expect(catB.rows[0].quantidade_nova).toBe(2);

    // Usuário anônimo não tem acesso
    await expect(
      asRole('anon', null, () => db.query(`SELECT * FROM public.listar_lotes_importacao()`)),
    ).rejects.toThrow(/permission denied/i);
  });
});
