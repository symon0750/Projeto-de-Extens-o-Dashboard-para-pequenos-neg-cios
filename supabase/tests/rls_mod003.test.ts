import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('MOD-003 PostgreSQL Migration, Transação Única, Idempotência, Concorrência, Cancelamento & RLS', () => {
  let db: PGlite;
  let estAId: string;
  let estBId: string;
  let prodAUnId: string;
  let prodAKgId: string;
  let prodAConcurrentId: string;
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
      'supabase/migrations/202612100004_mod003_vendas.sql',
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

    prodAUnId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Café Torrado 500g', NULL, 'un', 15.00, 9.50, 3, 20, 'Abertura café')`,
        ),
      )
    ).rows[0].id;

    prodAKgId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Queijo Coalho', NULL, 'kg', 40.00, 26.00, 1.000, 5.000, 'Abertura queijo')`,
        ),
      )
    ).rows[0].id;

    prodAConcurrentId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Refrigerante 2L', NULL, 'un', 10.00, 6.00, 2, 10, 'Abertura refri')`,
        ),
      )
    ).rows[0].id;

    prodAInativoId = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Biscoito Antigo', NULL, 'un', 6.00, NULL, 1, 4, NULL)`,
        ),
      )
    ).rows[0].id;
    await asRole('authenticated', USER_A, () =>
      db.query(`UPDATE public.produto SET ativo = false WHERE id = $1`, [prodAInativoId]),
    );

    prodBId = (
      await asRole('authenticated', USER_B, () =>
        db.query<{ id: string }>(
          `SELECT id FROM public.criar_produto_com_abertura('Pão Francês', NULL, 'kg', 16.00, 7.00, 2, 12, 'Abertura pão')`,
        ),
      )
    ).rows[0].id;
  });

  afterAll(async () => {
    await db.close();
  });

  it('registra venda multi-item atomicamente com cálculo decimal, SALE_OUT e preservação de snapshots após edição do produto', async () => {
    const itensPayload = JSON.stringify([
      {
        produto_id: prodAUnId,
        quantidade: 2,
        preco_unitario_praticado: 14.5, // ajustado na transação
        desconto_total: 1.0, // subtotal = ROUND(2 * 14.50 - 1.00, 2) = 28.00
      },
      {
        produto_id: prodAKgId,
        quantidade: 0.335,
        preco_unitario_praticado: 10.01, // 0.335 * 10.01 = 3.35335 -> -0.35 = 3.00335 -> ROUND(..., 2) = 3.00
        desconto_total: 0.35,
      },
    ]);

    const res = await asRole('authenticated', USER_A, () =>
      db.query<{
        id: string;
        origem: string;
        situacao: string;
        valor_total: string;
        reaproveitada_idempotencia: boolean;
      }>(`SELECT * FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`, [
        itensPayload,
        '10000000-0000-4000-8000-000000000001',
      ]),
    );

    const venda = res.rows[0];
    expect(venda.origem).toBe('MANUAL');
    expect(venda.situacao).toBe('COMPLETED');
    expect(Number(venda.valor_total)).toBe(31.0);
    expect(venda.reaproveitada_idempotencia).toBe(false);

    // Verifica itens persistidos e snapshots
    const itens = await asRole('authenticated', USER_A, () =>
      db.query<{
        produto_id: string;
        quantidade: string;
        preco_unitario_praticado: string;
        desconto_total: string;
        custo_unitario_no_momento: string | null;
        subtotal: string;
      }>(`SELECT * FROM public.listar_itens_venda($1)`, [venda.id]),
    );
    expect(itens.rows).toHaveLength(2);
    const itemUn = itens.rows.find((i) => i.produto_id === prodAUnId)!;
    const itemKg = itens.rows.find((i) => i.produto_id === prodAKgId)!;
    expect(Number(itemUn.subtotal)).toBe(28.0);
    expect(Number(itemUn.custo_unitario_no_momento)).toBe(9.5);
    expect(Number(itemKg.subtotal)).toBe(3.0);
    expect(Number(itemKg.custo_unitario_no_momento)).toBe(26.0);

    // Verifica baixa no estoque e movimentações SALE_OUT ligadas à venda
    const saldos = await asRole('authenticated', USER_A, () =>
      db.query<{ produto_id: string; estoque_atual: string; soma_movimentacoes: string }>(
        `SELECT produto_id, estoque_atual::text, soma_movimentacoes::text FROM public.listar_saldos_estoque()`,
      ),
    );
    const saldoUn = saldos.rows.find((s) => s.produto_id === prodAUnId)!;
    const saldoKg = saldos.rows.find((s) => s.produto_id === prodAKgId)!;
    expect(Number(saldoUn.estoque_atual)).toBe(18); // 20 - 2
    expect(Number(saldoUn.soma_movimentacoes)).toBe(18);
    expect(Number(saldoKg.estoque_atual)).toBe(4.665); // 5.000 - 0.335
    expect(Number(saldoKg.soma_movimentacoes)).toBe(4.665);

    const movs = await asRole('authenticated', USER_A, () =>
      db.query<{ tipo: string; quantidade_delta: string }>(
        `SELECT tipo, quantidade_delta::text FROM public.movimentacao_estoque WHERE venda_id = $1`,
        [venda.id],
      ),
    );
    expect(movs.rows).toHaveLength(2);
    expect(movs.rows.every((m) => m.tipo === 'SALE_OUT')).toBe(true);

    // Edita cadastro atual de preço e custo do produto -> snapshots antigos permanecem intocados
    await asRole('authenticated', USER_A, () =>
      db.query(
        `UPDATE public.produto SET preco_venda_atual = 99.00, custo_unitario_atual = 55.00 WHERE id = $1`,
        [prodAUnId],
      ),
    );

    const itensAposEdicao = await asRole('authenticated', USER_A, () =>
      db.query<{
        preco_unitario_praticado: string;
        custo_unitario_no_momento: string | null;
        subtotal: string;
      }>(
        `SELECT preco_unitario_praticado::text, custo_unitario_no_momento::text, subtotal::text
         FROM public.listar_itens_venda($1) WHERE produto_id = $2`,
        [venda.id, prodAUnId],
      ),
    );
    expect(Number(itensAposEdicao.rows[0].preco_unitario_praticado)).toBe(14.5);
    expect(Number(itensAposEdicao.rows[0].custo_unitario_no_momento)).toBe(9.5);
    expect(Number(itensAposEdicao.rows[0].subtotal)).toBe(28.0);
  });

  it('reverte toda a transação quando um dos itens possui estoque insuficiente, produto inativo ou validação inválida', async () => {
    const vendasAntes = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.venda`),
      )
    ).rows[0].total;

    // Item 1 válido (prodAUnId tem 18 un), Item 2 excede saldo (prodAKgId tem 4.665 kg -> pede 50 kg)
    const payloadFalha = JSON.stringify([
      {
        produto_id: prodAUnId,
        quantidade: 3,
        preco_unitario_praticado: 15.0,
        desconto_total: 0,
      },
      {
        produto_id: prodAKgId,
        quantidade: 50,
        preco_unitario_praticado: 40.0,
        desconto_total: 0,
      },
    ]);

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`, [
          payloadFalha,
          '10000000-0000-4000-8000-000000000002',
        ]),
      ),
    ).rejects.toThrow();

    // Saldo de prodAUnId permanece 18 (nenhuma baixa parcial) e nenhuma venda extra foi criada
    const vendasDepois = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM public.venda`),
      )
    ).rows[0].total;
    expect(vendasDepois).toBe(vendasAntes);

    const saldoAposRollback = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ estoque_atual: string }>(
          `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
          [prodAUnId],
        ),
      )
    ).rows[0].estoque_atual;
    expect(Number(saldoAposRollback)).toBe(18);

    // Rejeita produto inativo, quantidade fracionária para 'un', desconto > bruto e duplicidade de item
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodAInativoId,
              quantidade: 1,
              preco_unitario_praticado: 6,
              desconto_total: 0,
            },
          ]),
        ]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodAUnId,
              quantidade: 1.5,
              preco_unitario_praticado: 15,
              desconto_total: 0,
            },
          ]),
        ]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodAUnId,
              quantidade: 1,
              preco_unitario_praticado: 10,
              desconto_total: 10.01,
            },
          ]),
        ]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodAUnId,
              quantidade: 1,
              preco_unitario_praticado: 10,
              desconto_total: 0,
            },
            {
              produto_id: prodAUnId,
              quantidade: 2,
              preco_unitario_praticado: 10,
              desconto_total: 0,
            },
          ]),
        ]),
      ),
    ).rejects.toThrow();
  });

  it('protege idempotência contra duplo clique/retry e impede venda duplicada ou baixa dupla', async () => {
    const key = '20000000-0000-4000-8000-000000000001';
    const payload = JSON.stringify([
      {
        produto_id: prodAUnId,
        quantidade: 2,
        preco_unitario_praticado: 15.0,
        desconto_total: 0,
      },
    ]);

    const primeira = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string; reaproveitada_idempotencia: boolean }>(
        `SELECT id, reaproveitada_idempotencia FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`,
        [payload, key],
      ),
    );
    expect(primeira.rows[0].reaproveitada_idempotencia).toBe(false);

    // Retry com a mesma chave devolve a mesma venda sem baixar estoque pela segunda vez
    const segunda = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string; reaproveitada_idempotencia: boolean }>(
        `SELECT id, reaproveitada_idempotencia FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`,
        [payload, key],
      ),
    );
    expect(segunda.rows[0].id).toBe(primeira.rows[0].id);
    expect(segunda.rows[0].reaproveitada_idempotencia).toBe(true);

    // Saldo deve ser 18 - 2 = 16 (nunca 14)
    const saldo = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ estoque_atual: string }>(
          `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
          [prodAUnId],
        ),
      )
    ).rows[0].estoque_atual;
    expect(Number(saldo)).toBe(16);

    // Reutilizar a mesma chave de idempotência para itens diferentes é rejeitado
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`, [
          JSON.stringify([
            {
              produto_id: prodAUnId,
              quantidade: 1,
              preco_unitario_praticado: 15.0,
              desconto_total: 0,
            },
          ]),
          key,
        ]),
      ),
    ).rejects.toThrow();
  });

  it('impede saldo negativo em vendas concorrentes simultâneas (10 un -> duas tentativas de 7 un)', async () => {
    const execSale = (idemKey: string) =>
      db.transaction(async (tx) => {
        await tx.exec('SET LOCAL ROLE authenticated;');
        await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [USER_A]);
        return tx.query<{ id: string }>(
          `SELECT id FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`,
          [
            JSON.stringify([
              {
                produto_id: prodAConcurrentId,
                quantidade: 7,
                preco_unitario_praticado: 10.0,
                desconto_total: 0,
              },
            ]),
            idemKey,
          ],
        );
      });

    const results = await Promise.allSettled([
      execSale('30000000-0000-4000-8000-000000000001'),
      execSale('30000000-0000-4000-8000-000000000002'),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);

    const check = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ estoque_atual: string; soma_movimentacoes: string }>(
          `SELECT estoque_atual::text, soma_movimentacoes::text
           FROM public.listar_saldos_estoque() WHERE produto_id = $1`,
          [prodAConcurrentId],
        ),
      )
    ).rows[0];
    expect(Number(check.estoque_atual)).toBe(3);
    expect(Number(check.soma_movimentacoes)).toBe(3);
  });

  it('realiza cancelamento integral com RETURN_TO_STOCK e LOSS, bloqueia recancelamento/edição/exclusão e preserva saldo em venda IMPORT', async () => {
    // Cria venda com 2 itens (prodAUnId: 4 un, prodAKgId: 1.000 kg)
    const vendaRes = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.registrar_venda_manual($1::jsonb, $2::uuid)`,
        [
          JSON.stringify([
            {
              produto_id: prodAUnId,
              quantidade: 4,
              preco_unitario_praticado: 15.0,
              desconto_total: 0,
            },
            {
              produto_id: prodAKgId,
              quantidade: 1.0,
              preco_unitario_praticado: 40.0,
              desconto_total: 0,
            },
          ]),
          '40000000-0000-4000-8000-000000000001',
        ],
      ),
    );
    const vendaId = vendaRes.rows[0].id;

    // Saldos após venda: prodAUnId = 16 - 4 = 12; prodAKgId = 4.665 - 1.000 = 3.665
    const itens = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string; produto_id: string }>(
          `SELECT id, produto_id FROM public.listar_itens_venda($1)`,
          [vendaId],
        ),
      )
    ).rows;
    const itemUn = itens.find((i) => i.produto_id === prodAUnId)!;
    const itemKg = itens.find((i) => i.produto_id === prodAKgId)!;

    // Edição direta e exclusão física bloqueadas
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`DELETE FROM public.venda WHERE id = $1`, [vendaId]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`UPDATE public.venda SET valor_total = 1 WHERE id = $1`, [vendaId]),
      ),
    ).rejects.toThrow();

    // Cancelamento integral: itemUn -> RETURN_TO_STOCK, itemKg -> LOSS
    const cancelRes = await asRole('authenticated', USER_A, () =>
      db.query<{ situacao: string; motivo_cancelamento: string }>(
        `SELECT situacao, motivo_cancelamento FROM public.cancelar_venda($1, $2, $3::jsonb)`,
        [
          vendaId,
          'Cliente desistiu; queijo abriu embalagem',
          JSON.stringify([
            { item_venda_id: itemUn.id, destino: 'RETURN_TO_STOCK' },
            { item_venda_id: itemKg.id, destino: 'LOSS' },
          ]),
        ],
      ),
    );
    expect(cancelRes.rows[0].situacao).toBe('CANCELLED');
    expect(cancelRes.rows[0].motivo_cancelamento).toBe('Cliente desistiu; queijo abriu embalagem');

    // prodAUnId voltou para 16 (12 + 4 via SALE_RETURN), prodAKgId permaneceu 3.665 (sem segunda baixa nem retorno)
    const saldosAposCancel = await asRole('authenticated', USER_A, () =>
      db.query<{ produto_id: string; estoque_atual: string }>(
        `SELECT produto_id, estoque_atual::text FROM public.listar_saldos_estoque()`,
      ),
    );
    expect(
      Number(saldosAposCancel.rows.find((s) => s.produto_id === prodAUnId)?.estoque_atual),
    ).toBe(16);
    expect(
      Number(saldosAposCancel.rows.find((s) => s.produto_id === prodAKgId)?.estoque_atual),
    ).toBe(3.665);

    const movsCancel = await asRole('authenticated', USER_A, () =>
      db.query<{ produto_id: string; tipo: string; quantidade_delta: string }>(
        `SELECT produto_id, tipo, quantidade_delta::text
         FROM public.movimentacao_estoque
         WHERE venda_id = $1 AND tipo = 'SALE_RETURN'`,
        [vendaId],
      ),
    );
    expect(movsCancel.rows).toHaveLength(1);
    expect(movsCancel.rows[0].produto_id).toBe(prodAUnId);
    expect(Number(movsCancel.rows[0].quantidade_delta)).toBe(4);

    // Tentativa de cancelar novamente falha
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.cancelar_venda($1, $2, $3::jsonb)`, [
          vendaId,
          'Segunda tentativa',
          JSON.stringify([
            { item_venda_id: itemUn.id, destino: 'RETURN_TO_STOCK' },
            { item_venda_id: itemKg.id, destino: 'LOSS' },
          ]),
        ]),
      ),
    ).rejects.toThrow();

    // Venda histórica de origem IMPORT (preparada para MOD-004): cancelar nunca altera estoque
    const importVendaId = '50000000-0000-4000-8000-000000000001';
    const importItemId = '50000000-0000-4000-8000-000000000002';
    await asRole('authenticated', USER_A, async () => {
      await db.query(`SELECT set_config('app.mod003_sale_tx', 'true', true)`);
      await db.query(
        `INSERT INTO public.venda (id, estabelecimento_id, codigo_externo, data_hora, origem, situacao, valor_total)
         VALUES ($1, $2, 'EXT-VND-001', '2025-12-01T14:00:00Z', 'IMPORT', 'COMPLETED', 30.00)`,
        [importVendaId, estAId],
      );
      await db.query(
        `INSERT INTO public.item_venda (id, estabelecimento_id, venda_id, produto_id, codigo_item_externo, quantidade, preco_unitario_praticado, desconto_total, subtotal)
         VALUES ($1, $2, $3, $4, 'EXT-ITEM-001', 2, 15.00, 0, 30.00)`,
        [importItemId, estAId, importVendaId, prodAUnId],
      );
    });

    await asRole('authenticated', USER_A, () =>
      db.query(`SELECT * FROM public.cancelar_venda($1, $2, $3::jsonb)`, [
        importVendaId,
        'Cancelamento de histórico importado',
        JSON.stringify([{ item_venda_id: importItemId, destino: 'RETURN_TO_STOCK' }]),
      ]),
    );

    const saldoAposImportCancel = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ estoque_atual: string }>(
          `SELECT estoque_atual::text FROM public.produto WHERE id = $1`,
          [prodAUnId],
        ),
      )
    ).rows[0].estoque_atual;
    expect(Number(saldoAposImportCancel)).toBe(16);

    const movsImport = (
      await asRole('authenticated', USER_A, () =>
        db.query<{ id: string }>(`SELECT id FROM public.movimentacao_estoque WHERE venda_id = $1`, [
          importVendaId,
        ]),
      )
    ).rows;
    expect(movsImport).toHaveLength(0);
  });

  it('isola vendas e itens entre Usuário A e Usuário B via RLS e impede referências cruzadas', async () => {
    // Usuário B registra uma venda própria
    const vendaB = (
      await asRole('authenticated', USER_B, () =>
        db.query<{ id: string }>(`SELECT id FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodBId,
              quantidade: 1.5,
              preco_unitario_praticado: 16.0,
              desconto_total: 0,
            },
          ]),
        ]),
      )
    ).rows[0].id;

    // Usuário A não enxerga a venda de B
    const vendasA = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(
        `SELECT id FROM public.listar_vendas_historico(NULL, NULL, NULL, NULL, NULL)`,
      ),
    );
    expect(vendasA.rows.some((v) => v.id === vendaB)).toBe(false);

    const itensBParaA = await asRole('authenticated', USER_A, () =>
      db.query<{ id: string }>(`SELECT id FROM public.listar_itens_venda($1)`, [vendaB]),
    );
    expect(itensBParaA.rows).toHaveLength(0);

    // Usuário A não pode vender produto de B nem cancelar venda de B
    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.registrar_venda_manual($1::jsonb, NULL)`, [
          JSON.stringify([
            {
              produto_id: prodBId,
              quantidade: 1,
              preco_unitario_praticado: 16.0,
              desconto_total: 0,
            },
          ]),
        ]),
      ),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, () =>
        db.query(`SELECT * FROM public.cancelar_venda($1, 'Tentativa cruzada', '[]'::jsonb)`, [
          vendaB,
        ]),
      ),
    ).rejects.toThrow();

    expect(estBId).not.toBe(estAId);
  });
});
