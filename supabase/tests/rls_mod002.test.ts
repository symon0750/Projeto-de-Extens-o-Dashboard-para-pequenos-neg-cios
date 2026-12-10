import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('MOD-002 PostgreSQL Migration, Atomicidade, Concorrência & Contratos MOD-003', () => {
  let db: PGlite;
  let estAId: string;
  let estBId: string;
  let prodAUnId: string;
  let prodAKgId: string;
  let prodAMinZeroId: string;
  let prodAInativoId: string;
  let prodBId: string;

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
    ];
    for (const file of migrations) {
      const sql = fs.readFileSync(path.resolve(process.cwd(), file), 'utf-8');
      await db.exec(sql);
    }

    const resA = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento('Mercearia Alfa', NULL, ARRAY[1,2,3,4,5]::smallint[], '2026-01-01')`,
      ),
    );
    estAId = resA.rows[0].id;

    const resB = await asRole('authenticated', USER_B, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.onboarding_estabelecimento('Padaria Beta', NULL, ARRAY[1,2,3,4,5]::smallint[], '2026-01-01')`,
      ),
    );
    estBId = resB.rows[0].id;

    // Produtos de A: unidade inteira com abertura (10 un, min 4), fracionável sem abertura (0 kg, min 2), min zero (0 un, min 0), e inativo
    prodAUnId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Refrigerante 2L', NULL, 'un', 9.00, 5.00, 4, 10, 'Abertura loja')`,
        ),
      )
    ).rows[0].id;

    prodAKgId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Queijo Coalho', NULL, 'kg', 42.00, 28.00, 2.000, 0, NULL)`,
        ),
      )
    ).rows[0].id;

    prodAMinZeroId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Guardanapo', NULL, 'un', 4.50, NULL, 0, 0, NULL)`,
        ),
      )
    ).rows[0].id;

    prodAInativoId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Item Descontinuado', NULL, 'un', 7.00, NULL, 1, 2, NULL)`,
        ),
      )
    ).rows[0].id;
    await asRole('authenticated', USER_A, () =>
      db.query(`UPDATE public.produto SET ativo = false WHERE id = $1`, [prodAInativoId]),
    );

    // Produto de B
    prodBId = (
      await asRole('authenticated', USER_B, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Bolo de Milho', NULL, 'un', 18.00, 8.00, 2, 6, 'Abertura B')`,
        ),
      )
    ).rows[0].id;
  });

  afterAll(async () => {
    await db.close();
  });

  it('exibe abertura do MOD-001 no histórico, classifica estoque baixo/zerado/min zero e bloqueia movimentações manuais em produto inativo', async () => {
    const saldos = await asRole('authenticated', USER_A, () =>
      db.query<{
        produto_id: string;
        estoque_atual: string;
        estoque_minimo: string;
        situacao_estoque: string;
        soma_movimentacoes: string;
      }>(
        `SELECT produto_id, estoque_atual::text, estoque_minimo::text, situacao_estoque, soma_movimentacoes::text FROM public.listar_saldos_estoque()`,
      ),
    );

    const byId = new Map(saldos.rows.map((r) => [r.produto_id, r]));
    expect(byId.get(prodAUnId)?.situacao_estoque).toBe('NORMAL');
    expect(Number(byId.get(prodAUnId)?.soma_movimentacoes)).toBe(10);
    expect(byId.get(prodAKgId)?.situacao_estoque).toBe('SEM_ESTOQUE');
    expect(byId.get(prodAMinZeroId)?.situacao_estoque).toBe('SEM_ESTOQUE');
    expect(byId.get(prodAInativoId)?.situacao_estoque).toBe('INATIVO');

    // Entrada de 1 unidade no item com estoque_minimo = 0 => NORMAL (sem alerta de estoque baixo)
    await asRole('authenticated', USER_A, () =>
      db.query(
        `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ENTRY', 1, now(), 'Compra avulsa')`,
        [prodAMinZeroId],
      ),
    );
    const saldosApos = await asRole('authenticated', USER_A, () =>
      db.query<{ situacao_estoque: string }>(
        `SELECT situacao_estoque FROM public.listar_saldos_estoque() WHERE produto_id = $1`,
        [prodAMinZeroId],
      ),
    );
    expect(saldosApos.rows[0].situacao_estoque).toBe('NORMAL');

    // Histórico do item inativo permanece consultável, mas nova movimentação manual é bloqueada
    const histInativo = await asRole('authenticated', USER_A, () =>
      db.query<{ tipo: string }>(
        `SELECT tipo FROM public.listar_movimentacoes_estoque($1, NULL, NULL, NULL)`,
        [prodAInativoId],
      ),
    );
    expect(histInativo.rows).toHaveLength(1);
    expect(histInativo.rows[0].tipo).toBe('OPENING');

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ENTRY', 3, now(), 'Tentativa inativo')`,
          [prodAInativoId],
        ),
      ),
    ).rejects.toThrow();
  });

  it('registra ENTRY, ADJUSTMENT (+/-) e LOSS atomicamente mantendo saldo sincronizado e rejeitando tipos proibidos/frações em un', async () => {
    // ENTRY fracionável em kg
    await asRole('authenticated', USER_A, () =>
      db.query(
        `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ENTRY', 3.500, '2026-11-01T10:00:00Z', 'Reposição')`,
        [prodAKgId],
      ),
    );

    // ADJUSTMENT negativo em kg (3.500 - 1.750 = 1.750 <= 2.000 min -> ESTOQUE_BAIXO)
    await asRole('authenticated', USER_A, () =>
      db.query(
        `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ADJUSTMENT', -1.750, '2026-11-02T10:00:00Z', 'Acerto inventário')`,
        [prodAKgId],
      ),
    );

    // LOSS negativa em kg (1.750 - 0.250 = 1.500)
    await asRole('authenticated', USER_A, () =>
      db.query(
        `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'LOSS', -0.250, '2026-11-03T10:00:00Z', 'Avaria')`,
        [prodAKgId],
      ),
    );

    const saldoKg = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string; soma_movimentacoes: string; situacao_estoque: string }>(
        `SELECT estoque_atual::text, soma_movimentacoes::text, situacao_estoque
         FROM public.listar_saldos_estoque() WHERE produto_id = $1`,
        [prodAKgId],
      ),
    );
    expect(Number(saldoKg.rows[0].estoque_atual)).toBe(1.5);
    expect(Number(saldoKg.rows[0].soma_movimentacoes)).toBe(1.5);
    expect(saldoKg.rows[0].situacao_estoque).toBe('ESTOQUE_BAIXO');

    // Rejeita LOSS com valor positivo, ENTRY com zero/negativo, fração para un, e OPENING/SALE_OUT/SALE_RETURN manuais
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'LOSS', 1, now(), NULL)`,
          [prodAUnId],
        ),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ENTRY', 1.5, now(), NULL)`,
          [prodAUnId],
        ),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'SALE_OUT', -1, now(), NULL)`,
          [prodAUnId],
        ),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'OPENING', 5, now(), NULL)`,
          [prodAUnId],
        ),
      ),
    ).rejects.toThrow();
  });

  it('impede edição física ou exclusão de movimentações e bloqueia alteração direta de estoque_atual', async () => {
    const movs = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.movimentacao_estoque WHERE produto_id = $1 LIMIT 1`,
        [prodAUnId],
      ),
    );
    const movId = movs.rows[0].id;

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.movimentacao_estoque WHERE id = $1`, [movId]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.movimentacao_estoque SET quantidade_delta = 99 WHERE id = $1`, [
          movId,
        ]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.produto SET estoque_atual = 999 WHERE id = $1`, [prodAUnId]),
      ),
    ).rejects.toThrow();
  });

  it('impede saldo negativo em solicitações concorrentes simultâneas (prodAUnId = 10 un -> duas retiradas de 7 un)', async () => {
    // Dispara duas transações concorrentes tentando baixar 7 un cada uma de um saldo de 10 un
    const execWithdrawal = () =>
      db.transaction(async (tx) => {
        await tx.exec('SET LOCAL ROLE authenticated;');
        await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [USER_A]);
        return tx.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'LOSS', -7, now(), 'Retirada concorrente')`,
          [prodAUnId],
        );
      });

    const results = await Promise.allSettled([execWithdrawal(), execWithdrawal()]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Saldo deve ser exatamente 3 (nunca -4) e bater com a soma do livro de movimentações
    const check = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string; soma_movimentacoes: string }>(
        `SELECT estoque_atual::text, soma_movimentacoes::text
         FROM public.listar_saldos_estoque() WHERE produto_id = $1`,
        [prodAUnId],
      ),
    );
    expect(Number(check.rows[0].estoque_atual)).toBe(3);
    expect(Number(check.rows[0].soma_movimentacoes)).toBe(3);
  });

  it('valida e executa contratos transacionais do MOD-003 (SALE_OUT / SALE_RETURN), revertendo se estoque insuficiente e bloqueando uso fora de transação de venda', async () => {
    const vendaId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

    // Sem flag de transação MOD-003, fn_estoque_aplicar_movimentacao_venda é rejeitada
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, $3, 'SALE_OUT', 1, now(), NULL)`,
          [estAId, prodAUnId, vendaId],
        ),
      ),
    ).rejects.toThrow();

    // Consulta de disponibilidade
    const dispOk = await asRole('authenticated', USER_A, () =>
      db.query<{ disponivel: boolean }>(
        `SELECT disponivel FROM public.fn_estoque_verificar_disponibilidade($1, 2)`,
        [prodAUnId],
      ),
    );
    expect(dispOk.rows[0].disponivel).toBe(true);

    const dispInsuf = await asRole('authenticated', USER_A, () =>
      db.query<{ disponivel: boolean; motivo: string }>(
        `SELECT disponivel, motivo FROM public.fn_estoque_verificar_disponibilidade($1, 99)`,
        [prodAUnId],
      ),
    );
    expect(dispInsuf.rows[0].disponivel).toBe(false);

    // Simula transação única de venda do MOD-003 com dois itens onde o segundo falha -> reverte também o primeiro item!
    await expect(
      asRole('authenticated', USER_A, async () => {
        await db.query(`SELECT set_config('app.mod003_sale_tx', 'true', true)`);
        // Baixa 2 un de prodAUnId (tinha 3)
        await db.query(
          `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, $3, 'SALE_OUT', 2, now(), 'Item 1')`,
          [estAId, prodAUnId, vendaId],
        );
        // Tenta baixar 50 kg de prodAKgId (só tem 1.500 kg) -> falha e reverte toda a transação
        await db.query(
          `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, $3, 'SALE_OUT', 50, now(), 'Item 2')`,
          [estAId, prodAKgId, vendaId],
        );
      }),
    ).rejects.toThrow();

    // Saldo de prodAUnId continua 3 e não existe movimentação SALE_OUT parcial
    const aposRollback = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string }>(
        `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
        [prodAUnId],
      ),
    );
    expect(Number(aposRollback.rows[0].estoque_atual)).toBe(3);

    // Executa venda válida (2 un) e depois retorno integral (SALE_RETURN 2 un)
    await asRole('authenticated', USER_A, async () => {
      await db.query(`SELECT set_config('app.mod003_sale_tx', 'true', true)`);
      await db.query(
        `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, $3, 'SALE_OUT', 2, now(), 'Venda #1')`,
        [estAId, prodAUnId, vendaId],
      );
    });
    const aposVenda = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string }>(
        `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
        [prodAUnId],
      ),
    );
    expect(Number(aposVenda.rows[0].estoque_atual)).toBe(1);

    await asRole('authenticated', USER_A, async () => {
      await db.query(`SELECT set_config('app.mod003_sale_tx', 'true', true)`);
      await db.query(
        `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, $3, 'SALE_RETURN', 2, now(), 'Cancelamento venda #1')`,
        [estAId, prodAUnId, vendaId],
      );
    });
    const aposRetorno = await asRole('authenticated', USER_A, () =>
      db.query<{ estoque_atual: string }>(
        `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
        [prodAUnId],
      ),
    );
    expect(Number(aposRetorno.rows[0].estoque_atual)).toBe(3);
  });

  it('isola saldos e movimentações entre Usuário A e Usuário B via RLS e bloqueia referências cruzadas', async () => {
    // Usuário A não pode movimentar produto de B
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(
          `SELECT * FROM public.registrar_movimentacao_estoque_manual($1, 'ENTRY', 5, now(), 'Cruzado')`,
          [prodBId],
        ),
      ),
    ).rejects.toThrow();

    // Usuário A tentando chamar contrato de venda em estabelecimento B é bloqueado
    await expect(
      asRole('authenticated', USER_A, async () => {
        await db.query(`SELECT set_config('app.mod003_sale_tx', 'true', true)`);
        return db.query(
          `SELECT * FROM public.fn_estoque_aplicar_movimentacao_venda($1, $2, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'SALE_OUT', 1, now(), NULL)`,
          [estBId, prodBId],
        );
      }),
    ).rejects.toThrow();

    // Usuário B enxerga apenas seu produto e sua abertura
    const saldosB = await asRole('authenticated', USER_B, () =>
      db.query<{ produto_id: string }>(`SELECT produto_id FROM public.listar_saldos_estoque()`),
    );
    expect(saldosB.rows).toEqual([{ produto_id: prodBId }]);

    const movsB = await asRole('authenticated', USER_B, () =>
      db.query<{ produto_id: string }>(
        `SELECT produto_id FROM public.listar_movimentacoes_estoque(NULL, NULL, NULL, NULL)`,
      ),
    );
    expect(movsB.rows.every((m) => m.produto_id === prodBId)).toBe(true);
  });
});
