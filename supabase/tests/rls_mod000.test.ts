import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

describe('MOD-000 PostgreSQL Migration & Isolamento RLS', () => {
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

    // Emula estrutura mínima do Supabase Auth e papéis padrão antes de aplicar a migration oficial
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

    const migrationPath = path.resolve(
      process.cwd(),
      'supabase/migrations/202612100001_mod000_fundacao_estabelecimento.sql',
    );
    const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
    await db.exec(migrationSql);
  });

  afterAll(async () => {
    await db.close();
  });

  it('bloqueia qualquer leitura ou escrita pelo papel anon', async () => {
    await expect(
      asRole('anon', null, async () => {
        return db.query('SELECT * FROM public.estabelecimento');
      }),
    ).rejects.toThrow();

    await expect(
      asRole('anon', null, async () => {
        return db.query('SELECT * FROM public.dia_funcionamento');
      }),
    ).rejects.toThrow();
  });

  it('permite onboarding idempotente para Usuário A e Usuário B com proprietário derivado de auth.uid()', async () => {
    const resA1 = await asRole('authenticated', USER_A, async () => {
      return db.query<{
        id: string;
        owner_user_id: string;
        nome: string;
        moeda: string;
        fuso_horario: string;
      }>(`SELECT * FROM public.onboarding_estabelecimento($1, $2, $3::smallint[], $4::date)`, [
        'Mercearia Bom Preço',
        '2025-01-01',
        [1, 2, 3, 4, 5, 6],
        '2025-01-01',
      ]);
    });

    expect(resA1.rows).toHaveLength(1);
    estAId = resA1.rows[0].id;
    expect(resA1.rows[0].owner_user_id).toBe(USER_A);
    expect(resA1.rows[0].nome).toBe('Mercearia Bom Preço');
    expect(resA1.rows[0].moeda).toBe('BRL');
    expect(resA1.rows[0].fuso_horario).toBe('America/Fortaleza');

    // Repetição / retomada de onboarding deve retornar o mesmo registro sem duplicar
    const resA2 = await asRole('authenticated', USER_A, async () => {
      return db.query<{ id: string }>(
        `SELECT * FROM public.onboarding_estabelecimento($1, NULL, NULL, NULL)`,
        ['Tentativa Duplicada'],
      );
    });
    expect(resA2.rows).toHaveLength(1);
    expect(resA2.rows[0].id).toBe(estAId);

    const resB = await asRole('authenticated', USER_B, async () => {
      return db.query<{ id: string; owner_user_id: string }>(
        `SELECT * FROM public.onboarding_estabelecimento($1, NULL, $2::smallint[], $3::date)`,
        ['Padaria Estrela', [0, 1, 2, 3, 4, 5, 6], '2025-02-01'],
      );
    });
    expect(resB.rows).toHaveLength(1);
    estBId = resB.rows[0].id;
    expect(resB.rows[0].owner_user_id).toBe(USER_B);
    expect(estBId).not.toBe(estAId);
  });

  it('impede criação de segundo estabelecimento para o mesmo usuário e impede forjar owner_user_id', async () => {
    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(
          `INSERT INTO public.estabelecimento (owner_user_id, nome) VALUES ($1, $2)`,
          [USER_A, 'Segundo Estabelecimento'],
        );
      }),
    ).rejects.toThrow();

    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(
          `INSERT INTO public.estabelecimento (owner_user_id, nome) VALUES ($1, $2)`,
          [USER_B, 'Estabelecimento Forjado'],
        );
      }),
    ).rejects.toThrow();
  });

  it('isola consultas e alterações entre Usuário A e Usuário B via RLS', async () => {
    const readAsA = await asRole('authenticated', USER_A, async () => {
      return db.query<{ id: string; nome: string }>('SELECT id, nome FROM public.estabelecimento');
    });
    expect(readAsA.rows).toHaveLength(1);
    expect(readAsA.rows[0].id).toBe(estAId);

    const readDiasAsA = await asRole('authenticated', USER_A, async () => {
      return db.query<{ estabelecimento_id: string }>(
        'SELECT DISTINCT estabelecimento_id FROM public.dia_funcionamento',
      );
    });
    expect(readDiasAsA.rows).toEqual([{ estabelecimento_id: estAId }]);

    // Usuário A tentando ler diretamente pelo ID de B não encontra nada
    const crossRead = await asRole('authenticated', USER_A, async () => {
      return db.query('SELECT * FROM public.estabelecimento WHERE id = $1', [estBId]);
    });
    expect(crossRead.rows).toHaveLength(0);

    // Usuário A tentando atualizar estabelecimento B afeta 0 linhas
    const crossUpdate = await asRole('authenticated', USER_A, async () => {
      return db.query('UPDATE public.estabelecimento SET nome = $1 WHERE id = $2 RETURNING id', [
        'Nome Invadido',
        estBId,
      ]);
    });
    expect(crossUpdate.rows).toHaveLength(0);

    // Usuário A tentando inserir dia de funcionamento para estabelecimento B é bloqueado por RLS
    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(
          `INSERT INTO public.dia_funcionamento (estabelecimento_id, dia_semana, ativo, vigente_desde)
           VALUES ($1, 1, true, '2025-03-01')`,
          [estBId],
        );
      }),
    ).rejects.toThrow();

    // Usuário B verifica que seu nome permanece intacto
    const readAsB = await asRole('authenticated', USER_B, async () => {
      return db.query<{ nome: string }>('SELECT nome FROM public.estabelecimento WHERE id = $1', [
        estBId,
      ]);
    });
    expect(readAsB.rows[0].nome).toBe('Padaria Estrela');
  });

  it('preserva histórico de vigência ao atualizar dias de funcionamento e bloqueia sobreposição ou cobertura futura', async () => {
    const novaProg = await asRole('authenticated', USER_A, async () => {
      return db.query<{ dia_semana: number; ativo: boolean; vigente_desde: string }>(
        `SELECT dia_semana, ativo, vigente_desde::text
         FROM public.salvar_configuracao_funcionamento($1::smallint[], $2::date, $3, $4::date)`,
        [[1, 2, 3, 4, 5], '2025-06-01', true, '2025-01-15'],
      );
    });
    expect(novaProg.rows).toHaveLength(7);

    // Vigência anterior (2025-01-01) deve ter sido encerrada em 2025-05-31 e preservada
    const historico = await asRole('authenticated', USER_A, async () => {
      return db.query<{
        vigente_desde: string;
        vigente_ate: string | null;
        count: string;
      }>(
        `SELECT vigente_desde::text, vigente_ate::text, COUNT(*)::text
         FROM public.dia_funcionamento
         GROUP BY vigente_desde, vigente_ate
         ORDER BY vigente_desde ASC`,
      );
    });

    expect(historico.rows).toEqual([
      { vigente_desde: '2025-01-01', vigente_ate: '2025-05-31', count: '7' },
      { vigente_desde: '2025-06-01', vigente_ate: null, count: '7' },
    ]);

    // Data sobreposta ou anterior deve ser rejeitada
    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(
          `SELECT * FROM public.salvar_configuracao_funcionamento($1::smallint[], $2::date, false, NULL)`,
          [[1, 2], '2025-05-15'],
        );
      }),
    ).rejects.toThrow();

    // Data de cobertura manual no futuro deve ser rejeitada pelo trigger no banco
    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(
          `UPDATE public.estabelecimento SET cobertura_vendas_manuais_desde = '2099-12-31' WHERE id = $1`,
          [estAId],
        );
      }),
    ).rejects.toThrow();

    // Tentativa de alterar moeda ou proprietário deve ser rejeitada no banco
    await expect(
      asRole('authenticated', USER_A, async () => {
        return db.query(`UPDATE public.estabelecimento SET moeda = 'USD' WHERE id = $1`, [estAId]);
      }),
    ).rejects.toThrow();
  });
});
