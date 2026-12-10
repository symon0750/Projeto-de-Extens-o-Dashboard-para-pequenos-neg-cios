-- MOD-000: Fundação, autenticação e estabelecimento
-- Tabelas pertencentes ao módulo: public.estabelecimento e public.dia_funcionamento
-- Identidade gerenciada externamente por auth.users (Supabase Auth).
-- Utiliza gen_random_uuid() nativo do PostgreSQL 13+.

-- ============================================================================
-- 1. Tabela ESTABELECIMENTO
-- ============================================================================
CREATE TABLE public.estabelecimento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL DEFAULT auth.uid() UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  nome VARCHAR(120) NOT NULL,
  moeda CHAR(3) NOT NULL DEFAULT 'BRL',
  fuso_horario VARCHAR(64) NOT NULL DEFAULT 'America/Fortaleza',
  cobertura_vendas_manuais_desde DATE NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT estabelecimento_nome_valido CHECK (char_length(btrim(nome)) BETWEEN 2 AND 120),
  CONSTRAINT estabelecimento_moeda_mvp CHECK (moeda = 'BRL'),
  CONSTRAINT estabelecimento_fuso_mvp CHECK (fuso_horario = 'America/Fortaleza')
);

CREATE INDEX idx_estabelecimento_owner_user_id ON public.estabelecimento (owner_user_id);

-- ============================================================================
-- 2. Tabela DIA_FUNCIONAMENTO
-- ============================================================================
CREATE TABLE public.dia_funcionamento (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  dia_semana SMALLINT NOT NULL,
  ativo BOOLEAN NOT NULL,
  vigente_desde DATE NOT NULL,
  vigente_ate DATE NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT dia_funcionamento_dia_semana_valido CHECK (dia_semana BETWEEN 0 AND 6),
  CONSTRAINT dia_funcionamento_vigencia_valida CHECK (
    vigente_ate IS NULL OR vigente_ate >= vigente_desde
  ),
  CONSTRAINT dia_funcionamento_estabelecimento_dia_inicio_unico UNIQUE (
    estabelecimento_id,
    dia_semana,
    vigente_desde
  )
);

CREATE INDEX idx_dia_funcionamento_estabelecimento_vigencia
  ON public.dia_funcionamento (estabelecimento_id, vigente_desde, vigente_ate);

-- ============================================================================
-- 3. Triggers de integridade e auditoria temporal
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_estabelecimento_validar_e_atualizar()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_hoje_fortaleza DATE;
BEGIN
  v_hoje_fortaleza := (now() AT TIME ZONE 'America/Fortaleza')::date;

  NEW.nome := btrim(NEW.nome);

  IF NEW.cobertura_vendas_manuais_desde IS NOT NULL
     AND NEW.cobertura_vendas_manuais_desde > v_hoje_fortaleza THEN
    RAISE EXCEPTION 'A data de início da cobertura manual não pode estar no futuro.'
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id THEN
      RAISE EXCEPTION 'O identificador do estabelecimento não pode ser alterado.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.owner_user_id <> OLD.owner_user_id THEN
      RAISE EXCEPTION 'O proprietário do estabelecimento não pode ser alterado no MVP.'
        USING ERRCODE = '42501';
    END IF;
    IF NEW.moeda <> OLD.moeda OR NEW.fuso_horario <> OLD.fuso_horario THEN
      RAISE EXCEPTION 'Moeda e fuso horário são fixos no MVP (BRL e America/Fortaleza).'
        USING ERRCODE = '42501';
    END IF;
    NEW.criado_em := OLD.criado_em;
    NEW.atualizado_em := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_estabelecimento_validar_e_atualizar
  BEFORE INSERT OR UPDATE ON public.estabelecimento
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_estabelecimento_validar_e_atualizar();

-- ============================================================================
-- 4. Segurança: Permissões e Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.estabelecimento ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dia_funcionamento ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.estabelecimento FROM PUBLIC, anon;
REVOKE ALL ON public.dia_funcionamento FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON public.estabelecimento TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.dia_funcionamento TO authenticated;

CREATE POLICY estabelecimento_select_own
  ON public.estabelecimento
  FOR SELECT
  TO authenticated
  USING (owner_user_id = auth.uid());

CREATE POLICY estabelecimento_insert_own
  ON public.estabelecimento
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY estabelecimento_update_own
  ON public.estabelecimento
  FOR UPDATE
  TO authenticated
  USING (owner_user_id = auth.uid())
  WITH CHECK (owner_user_id = auth.uid());

CREATE POLICY dia_funcionamento_select_own
  ON public.dia_funcionamento
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.estabelecimento e
      WHERE e.id = dia_funcionamento.estabelecimento_id
        AND e.owner_user_id = auth.uid()
    )
  );

CREATE POLICY dia_funcionamento_insert_own
  ON public.dia_funcionamento
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.estabelecimento e
      WHERE e.id = dia_funcionamento.estabelecimento_id
        AND e.owner_user_id = auth.uid()
    )
  );

CREATE POLICY dia_funcionamento_update_own
  ON public.dia_funcionamento
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.estabelecimento e
      WHERE e.id = dia_funcionamento.estabelecimento_id
        AND e.owner_user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.estabelecimento e
      WHERE e.id = dia_funcionamento.estabelecimento_id
        AND e.owner_user_id = auth.uid()
    )
  );

-- ============================================================================
-- 5. Contratos e funções transacionais do módulo
-- ============================================================================
CREATE OR REPLACE FUNCTION public.meu_estabelecimento_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT id
  FROM public.estabelecimento
  WHERE owner_user_id = auth.uid()
  LIMIT 1;
$$;

-- Onboarding idempotente e atômico: cria o único estabelecimento do usuário autenticado
-- e, opcionalmente, a programação inicial de dias de funcionamento.
CREATE OR REPLACE FUNCTION public.onboarding_estabelecimento(
  p_nome TEXT,
  p_cobertura_vendas_manuais_desde DATE DEFAULT NULL,
  p_dias_ativos SMALLINT[] DEFAULT NULL,
  p_vigente_desde DATE DEFAULT NULL
)
RETURNS public.estabelecimento
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento public.estabelecimento;
  v_nome TEXT;
  v_dia SMALLINT;
  v_vigente_desde DATE;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.'
      USING ERRCODE = '42501';
  END IF;

  -- Retorno idempotente caso o estabelecimento já exista para o usuário autenticado
  SELECT *
  INTO v_estabelecimento
  FROM public.estabelecimento
  WHERE owner_user_id = v_uid;

  IF FOUND THEN
    RETURN v_estabelecimento;
  END IF;

  v_nome := btrim(COALESCE(p_nome, ''));
  IF char_length(v_nome) < 2 OR char_length(v_nome) > 120 THEN
    RAISE EXCEPTION 'O nome do estabelecimento deve ter entre 2 e 120 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.estabelecimento (
    owner_user_id,
    nome,
    moeda,
    fuso_horario,
    cobertura_vendas_manuais_desde
  )
  VALUES (
    v_uid,
    v_nome,
    'BRL',
    'America/Fortaleza',
    p_cobertura_vendas_manuais_desde
  )
  ON CONFLICT (owner_user_id) DO NOTHING
  RETURNING * INTO v_estabelecimento;

  IF NOT FOUND THEN
    SELECT *
    INTO v_estabelecimento
    FROM public.estabelecimento
    WHERE owner_user_id = v_uid;
    RETURN v_estabelecimento;
  END IF;

  IF p_dias_ativos IS NOT NULL THEN
    v_vigente_desde := COALESCE(p_vigente_desde, (now() AT TIME ZONE 'America/Fortaleza')::date);

    FOREACH v_dia IN ARRAY p_dias_ativos LOOP
      IF v_dia < 0 OR v_dia > 6 THEN
        RAISE EXCEPTION 'Dia da semana inválido: %.', v_dia
          USING ERRCODE = '22023';
      END IF;
    END LOOP;

    FOR v_dia IN 0..6 LOOP
      INSERT INTO public.dia_funcionamento (
        estabelecimento_id,
        dia_semana,
        ativo,
        vigente_desde,
        vigente_ate
      )
      VALUES (
        v_estabelecimento.id,
        v_dia,
        v_dia = ANY(p_dias_ativos),
        v_vigente_desde,
        NULL
      );
    END LOOP;
  END IF;

  RETURN v_estabelecimento;
END;
$$;

-- Atualiza a programação de dias de funcionamento preservando o histórico de vigências
-- e opcionalmente atualiza a data de cobertura manual na mesma transação.
CREATE OR REPLACE FUNCTION public.salvar_configuracao_funcionamento(
  p_dias_ativos SMALLINT[],
  p_vigente_desde DATE,
  p_atualizar_cobertura BOOLEAN DEFAULT false,
  p_cobertura_vendas_manuais_desde DATE DEFAULT NULL
)
RETURNS SETOF public.dia_funcionamento
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_ultimo_inicio DATE;
  v_ultimo_fim DATE;
  v_dia SMALLINT;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.'
      USING ERRCODE = '42501';
  END IF;

  SELECT id
  INTO v_estabelecimento_id
  FROM public.estabelecimento
  WHERE owner_user_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Estabelecimento não encontrado para o usuário autenticado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_vigente_desde IS NULL THEN
    RAISE EXCEPTION 'A data de início da vigência é obrigatória.'
      USING ERRCODE = '22023';
  END IF;

  IF p_dias_ativos IS NULL THEN
    p_dias_ativos := ARRAY[]::SMALLINT[];
  END IF;

  FOREACH v_dia IN ARRAY p_dias_ativos LOOP
    IF v_dia < 0 OR v_dia > 6 THEN
      RAISE EXCEPTION 'Dia da semana inválido: %.', v_dia
        USING ERRCODE = '22023';
    END IF;
  END LOOP;

  SELECT MAX(vigente_desde), MAX(vigente_ate)
  INTO v_ultimo_inicio, v_ultimo_fim
  FROM public.dia_funcionamento
  WHERE estabelecimento_id = v_estabelecimento_id;

  IF v_ultimo_inicio IS NOT NULL AND p_vigente_desde <= v_ultimo_inicio THEN
    RAISE EXCEPTION
      'A nova data de vigência (%) deve ser posterior ao início da programação mais recente (%) para não reescrever o histórico.',
      p_vigente_desde,
      v_ultimo_inicio
      USING ERRCODE = '22023';
  END IF;

  IF v_ultimo_fim IS NOT NULL AND p_vigente_desde <= v_ultimo_fim THEN
    RAISE EXCEPTION
      'A nova data de vigência (%) sobrepõe um período histórico já encerrado (%).',
      p_vigente_desde,
      v_ultimo_fim
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.dia_funcionamento
  SET vigente_ate = (p_vigente_desde - INTERVAL '1 day')::date
  WHERE estabelecimento_id = v_estabelecimento_id
    AND vigente_ate IS NULL;

  FOR v_dia IN 0..6 LOOP
    INSERT INTO public.dia_funcionamento (
      estabelecimento_id,
      dia_semana,
      ativo,
      vigente_desde,
      vigente_ate
    )
    VALUES (
      v_estabelecimento_id,
      v_dia,
      v_dia = ANY(p_dias_ativos),
      p_vigente_desde,
      NULL
    );
  END LOOP;

  IF p_atualizar_cobertura THEN
    UPDATE public.estabelecimento
    SET cobertura_vendas_manuais_desde = p_cobertura_vendas_manuais_desde
    WHERE id = v_estabelecimento_id
      AND owner_user_id = v_uid;
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.dia_funcionamento
  WHERE estabelecimento_id = v_estabelecimento_id
    AND vigente_desde = p_vigente_desde
  ORDER BY dia_semana ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.meu_estabelecimento_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.onboarding_estabelecimento(TEXT, DATE, SMALLINT[], DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_configuracao_funcionamento(SMALLINT[], DATE, BOOLEAN, DATE) TO authenticated;
