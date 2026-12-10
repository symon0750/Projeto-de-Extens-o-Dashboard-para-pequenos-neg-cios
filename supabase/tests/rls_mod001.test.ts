import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('MOD-001 PostgreSQL Migration, Integridade & Isolamento RLS', () => {
  let db: PGlite;
  let estAId: string;
  let estBId: string;
  let catAId: string;
  let catBId: string;
  let prodSemSaldoId: string;
  let prodComSaldoId: string;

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

    const mod000Sql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/202612100001_mod000_fundacao_estabelecimento.sql',
      ),
      'utf-8',
    );
    const mod001Sql = fs.readFileSync(
      path.resolve(
        process.cwd(),
        'supabase/migrations/202612100002_mod001_produtos_categorias.sql',
      ),
      'utf-8',
    );

    await db.exec(mod000Sql);
    await db.exec(mod001Sql);

    const resA = await asRole('authenticated', USER_A, async () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento('Mercearia Alfa', NULL, ARRAY[1,2,3,4,5]::smallint[], '2026-01-01')`,
      ),
    );
    estAId = resA.rows[0].id;

    const resB = await asRole('authenticated', USER_B, async () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento('Padaria Beta', NULL, ARRAY[1,2,3,4,5,6]::smallint[], '2026-01-01')`,
      ),
    );
    estBId = resB.rows[0].id;
  });

  afterAll(async () => {
    await db.close();
  });

  it('bloqueia acesso anon às tabelas do MOD-001', async () => {
    await expect(
      asRole('anon', null, () => db.query('SELECT * FROM public.categoria')),
    ).rejects.toThrow();
    await expect(
      asRole('anon', null, () => db.query('SELECT * FROM public.produto')),
    ).rejects.toThrow();
    await expect(
      asRole('anon', null, () => db.query('SELECT * FROM public.movimentacao_estoque')),
    ).rejects.toThrow();
  });

  it('impede categorias duplicadas por caixa ou espaços no mesmo estabelecimento, permitindo o mesmo nome em outro estabelecimento', async () => {
    const insA = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string; nome: string; nome_normalizado: string }>(
        `INSERT INTO public.categoria (nome) VALUES ('  Bebidas   Geladas ') RETURNING id, nome, nome_normalizado`,
      ),
    );
    catAId = insA.rows[0].id;
    expect(insA.rows[0].nome).toBe('Bebidas Geladas');
    expect(insA.rows[0].nome_normalizado).toBe('bebidas geladas');

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`INSERT INTO public.categoria (nome) VALUES ('BEBIDAS geladas')`),
      ),
    ).rejects.toThrow();

    // Estabelecimento B pode usar o mesmo nome normalmente
    const insB = await asRole('authenticated', USER_B, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.categoria (nome) VALUES ('Bebidas Geladas') RETURNING id`,
      ),
    );
    catBId = insB.rows[0].id;
    expect(catBId).not.toBe(catAId);
  });

  it('cria produto sem saldo inicial (saldo zero e nenhuma movimentação) e com saldo inicial (OPENING atômico)', async () => {
    const semSaldo = await asRole('authenticated', USER_A, () =>
      db.query<{
        id: string;
        codigo_referencia: string;
        estoque_atual: string;
      }>(
        `SELECT id, codigo_referencia, estoque_atual::text
         FROM public.criar_produto_com_abertura('Água Mineral 500ml', $1, 'un', 3.50, 1.40, 10, 0, NULL)`,
        [catAId],
      ),
    );
    prodSemSaldoId = semSaldo.rows[0].id;
    expect(semSaldo.rows[0].codigo_referencia).toBe('PRD-0001');
    expect(Number(semSaldo.rows[0].estoque_atual)).toBe(0);

    const movSemSaldo = await asRole('authenticated', USER_A, () =>
      db.query(`SELECT * FROM public.movimentacao_estoque WHERE produto_id = $1`, [prodSemSaldoId]),
    );
    expect(movSemSaldo.rows).toHaveLength(0);

    const comSaldo = await asRole('authenticated', USER_A, () =>
      db.query<{
        id: string;
        codigo_referencia: string;
        estoque_atual: string;
      }>(
        `SELECT id, codigo_referencia, estoque_atual::text
         FROM public.criar_produto_com_abertura('Café Torrado', $1, 'kg', 38.90, 22.10, 2.500, 12.750, 'Inventário inicial')`,
        [catAId],
      ),
    );
    prodComSaldoId = comSaldo.rows[0].id;
    expect(comSaldo.rows[0].codigo_referencia).toBe('PRD-0002');
    expect(Number(comSaldo.rows[0].estoque_atual)).toBe(12.75);

    const movComSaldo = await asRole('authenticated', USER_A, () =>
      db.query<{ tipo: string; quantidade_delta: string; origem: string }>(
        `SELECT tipo, quantidade_delta::text, origem
         FROM public.movimentacao_estoque WHERE produto_id = $1`,
        [prodComSaldoId],
      ),
    );
    expect(movComSaldo.rows).toHaveLength(1);
    expect(movComSaldo.rows[0].tipo).toBe('OPENING');
    expect(Number(movComSaldo.rows[0].quantidade_delta)).toBe(12.75);
    expect(movComSaldo.rows[0].origem).toBe('CADASTRO_PRODUTO');
  });

  it('reverte atomicamente quando criação ou abertura inicial falha (ex.: fração para unidade un)', async () => {
    const antes = await asRole('authenticated', USER_A, () =>
      db.query<{ count: string }>('SELECT COUNT(*)::text FROM public.produto'),
    );

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.criar_produto_com_abertura('Biscoito Pacote', $1, 'un', 5.00, NULL, 2, 1.5, NULL)`,
          [catAId],
        ),
      ),
    ).rejects.toThrow();

    const depois = await asRole('authenticated', USER_A, () =>
      db.query<{ count: string }>('SELECT COUNT(*)::text FROM public.produto'),
    );
    expect(depois.rows[0].count).toBe(antes.rows[0].count);
  });

  it('impede alteração direta de estoque_atual e bloqueia mudança de unidade/exclusão física após histórico', async () => {
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.produto SET estoque_atual = 999 WHERE id = $1`, [prodSemSaldoId]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `INSERT INTO public.produto (codigo_referencia, nome, unidade_medida, preco_venda_atual, estoque_atual)
           VALUES ('PRD-9999', 'Direto Inválido', 'un', 10.00, 5)`,
        ),
      ),
    ).rejects.toThrow();

    // Produto com movimentação OPENING não pode mudar unidade de medida nem ser excluído fisicamente
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.produto SET unidade_medida = 'g' WHERE id = $1`, [prodComSaldoId]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.produto WHERE id = $1`, [prodComSaldoId]),
      ),
    ).rejects.toThrow();

    // Categoria associada a produtos não pode ser excluída fisicamente; desativar preserva vínculo
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.categoria WHERE id = $1`, [catAId]),
      ),
    ).rejects.toThrow();

    await asRole('authenticated', USER_A, () =>
      db.query(`UPDATE public.categoria SET ativa = false WHERE id = $1`, [catAId]),
    );

    // Novo produto não pode usar categoria inativa
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.criar_produto_com_abertura('Suco Uva', $1, 'L', 9.00, NULL, 1, 0, NULL)`,
          [catAId],
        ),
      ),
    ).rejects.toThrow();

    // Produto já vinculado preserva referência e categoria continua visível na consulta
    const catalogo = await asRole('authenticated', USER_A, () =>
      db.query<{
        id: string;
        categoria_nome: string;
        categoria_ativa: boolean;
        tem_historico: boolean;
      }>(
        `SELECT id, categoria_nome, categoria_ativa, tem_historico
         FROM public.listar_produtos_catalogo() WHERE id = $1`,
        [prodComSaldoId],
      ),
    );
    expect(catalogo.rows[0].categoria_nome).toBe('Bebidas Geladas');
    expect(catalogo.rows[0].categoria_ativa).toBe(false);
    expect(catalogo.rows[0].tem_historico).toBe(true);
  });

  it('isola totalmente categorias, produtos e movimentações entre Usuário A e Usuário B e bloqueia vínculo cruzado', async () => {
    // Usuário A tenta vincular categoria de B ao criar produto
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.criar_produto_com_abertura('Item Cruzado', $1, 'un', 10, NULL, 0, 0, NULL)`,
          [catBId],
        ),
      ),
    ).rejects.toThrow();

    // Usuário A tenta inserir categoria diretamente no estabelecimento B
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`INSERT INTO public.categoria (estabelecimento_id, nome) VALUES ($1, 'Invasão')`, [
          estBId,
        ]),
      ),
    ).rejects.toThrow();

    // Usuário B não enxerga produtos nem movimentações de A
    const produtosB = await asRole('authenticated', USER_B, () =>
      db.query('SELECT * FROM public.produto'),
    );
    expect(produtosB.rows).toHaveLength(0);

    const movsB = await asRole('authenticated', USER_B, () =>
      db.query('SELECT * FROM public.movimentacao_estoque'),
    );
    expect(movsB.rows).toHaveLength(0);

    // Usuário B pode ter seu próprio PRD-0001 sem colidir com A
    const prodB = await asRole('authenticated', USER_B, () =>
      db.query<{ codigo_referencia: string; estabelecimento_id: string }>(
        `SELECT codigo_referencia, estabelecimento_id
         FROM public.criar_produto_com_abertura('Pão Francês', $1, 'kg', 16.00, 8.00, 5, 10, NULL)`,
        [catBId],
      ),
    );
    expect(prodB.rows[0].codigo_referencia).toBe('PRD-0001');
    expect(prodB.rows[0].estabelecimento_id).toBe(estBId);
    expect(estAId).not.toBe(estBId);
  });

  it('preserva preço, desconto e custo históricos em item_venda após editar preço/custo e desativar produto', async () => {
    // Simula estrutura mínima de item_venda do MOD-003 para validar preservação histórica e bloqueio de unidade/exclusão por venda
    await db.exec(`
      CREATE TABLE public.item_venda (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        estabelecimento_id UUID NOT NULL,
        venda_id UUID NOT NULL,
        produto_id UUID NOT NULL REFERENCES public.produto(id) ON DELETE RESTRICT,
        quantidade NUMERIC(14,3) NOT NULL,
        preco_unitario_praticado NUMERIC(14,2) NOT NULL,
        desconto_total NUMERIC(14,2) NOT NULL,
        custo_unitario_no_momento NUMERIC(14,2) NULL
      );
      GRANT SELECT, INSERT ON public.item_venda TO authenticated;
    `);

    const vendaId = '33333333-3333-4333-8333-333333333333';
    await db.query(
      `INSERT INTO public.item_venda (estabelecimento_id, venda_id, produto_id, quantidade, preco_unitario_praticado, desconto_total, custo_unitario_no_momento)
       VALUES ($1, $2, $3, 2, 3.50, 0.50, 1.40)`,
      [estAId, vendaId, prodSemSaldoId],
    );

    // Editar preço, custo e desativar o produto no cadastro atual
    await asRole('authenticated', USER_A, () =>
      db.query(
        `UPDATE public.produto
         SET preco_venda_atual = 5.90, custo_unitario_atual = 2.75, ativo = false
         WHERE id = $1`,
        [prodSemSaldoId],
      ),
    );

    // Snapshot histórico em item_venda permanece intocado
    const snapshot = await db.query<{
      preco_unitario_praticado: string;
      desconto_total: string;
      custo_unitario_no_momento: string;
    }>(
      `SELECT preco_unitario_praticado::text, desconto_total::text, custo_unitario_no_momento::text
       FROM public.item_venda WHERE produto_id = $1`,
      [prodSemSaldoId],
    );
    expect(snapshot.rows[0]).toEqual({
      preco_unitario_praticado: '3.50',
      desconto_total: '0.50',
      custo_unitario_no_momento: '1.40',
    });

    // Produto com venda associada também não pode alterar unidade nem ser excluído fisicamente
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.produto SET unidade_medida = 'L' WHERE id = $1`, [prodSemSaldoId]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.produto WHERE id = $1`, [prodSemSaldoId]),
      ),
    ).rejects.toThrow();
  });
});
