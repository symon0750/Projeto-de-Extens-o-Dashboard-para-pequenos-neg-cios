-- MOD-001: Produtos e categorias
-- Tabelas pertencentes ao módulo: public.categoria, public.produto, public.produto_sequencia_codigo
-- Integração mínima compartilhada com MOD-002: public.movimentacao_estoque (abertura OPENING)
-- Depende de MOD-000: public.estabelecimento e public.meu_estabelecimento_id()

-- ============================================================================
-- 1. Tabela CATEGORIA
-- ============================================================================
CREATE TABLE public.categoria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL DEFAULT public.meu_estabelecimento_id()
    REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  nome VARCHAR(100) NOT NULL,
  nome_normalizado VARCHAR(100) NOT NULL,
  ativa BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT categoria_nome_valido CHECK (
    char_length(btrim(regexp_replace(nome, '\s+', ' ', 'g'))) BETWEEN 2 AND 100
  ),
  CONSTRAINT categoria_nome_normalizado_unico UNIQUE (estabelecimento_id, nome_normalizado),
  CONSTRAINT categoria_estabelecimento_id_unico UNIQUE (estabelecimento_id, id)
);

CREATE INDEX idx_categoria_estabelecimento_ativa
  ON public.categoria (estabelecimento_id, ativa, nome_normalizado);

-- ============================================================================
-- 2. Tabela PRODUTO e sequência de código de referência por estabelecimento
-- ============================================================================
CREATE TABLE public.produto_sequencia_codigo (
  estabelecimento_id UUID PRIMARY KEY REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  ultimo_numero INTEGER NOT NULL DEFAULT 0 CHECK (ultimo_numero >= 0)
);

CREATE TABLE public.produto (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL DEFAULT public.meu_estabelecimento_id()
    REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  categoria_id UUID NULL,
  codigo_referencia VARCHAR(40) NOT NULL,
  nome VARCHAR(120) NOT NULL,
  unidade_medida VARCHAR(4) NOT NULL,
  preco_venda_atual NUMERIC(14,2) NOT NULL,
  custo_unitario_atual NUMERIC(14,2) NULL,
  estoque_atual NUMERIC(14,3) NOT NULL DEFAULT 0,
  estoque_minimo NUMERIC(14,3) NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT produto_categoria_mesmo_estabelecimento_fkey
    FOREIGN KEY (estabelecimento_id, categoria_id)
    REFERENCES public.categoria(estabelecimento_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT produto_nome_valido CHECK (
    char_length(btrim(regexp_replace(nome, '\s+', ' ', 'g'))) BETWEEN 2 AND 120
  ),
  CONSTRAINT produto_codigo_valido CHECK (
    codigo_referencia ~ '^[A-Z0-9][A-Z0-9_-]{1,39}$'
  ),
  CONSTRAINT produto_unidade_valida CHECK (
    unidade_medida IN ('un', 'kg', 'g', 'L', 'mL', 'm')
  ),
  CONSTRAINT produto_preco_nao_negativo CHECK (preco_venda_atual >= 0),
  CONSTRAINT produto_custo_nao_negativo CHECK (
    custo_unitario_atual IS NULL OR custo_unitario_atual >= 0
  ),
  CONSTRAINT produto_estoque_atual_nao_negativo CHECK (estoque_atual >= 0),
  CONSTRAINT produto_estoque_minimo_nao_negativo CHECK (estoque_minimo >= 0),
  CONSTRAINT produto_unidade_inteira_quando_un CHECK (
    unidade_medida <> 'un'
    OR (estoque_atual = trunc(estoque_atual) AND estoque_minimo = trunc(estoque_minimo))
  ),
  CONSTRAINT produto_codigo_unico_por_estabelecimento UNIQUE (estabelecimento_id, codigo_referencia),
  CONSTRAINT produto_estabelecimento_id_unico UNIQUE (estabelecimento_id, id)
);

CREATE INDEX idx_produto_estabelecimento_ativo_nome
  ON public.produto (estabelecimento_id, ativo, nome);

CREATE INDEX idx_produto_estabelecimento_categoria
  ON public.produto (estabelecimento_id, categoria_id);

-- ============================================================================
-- 3. Tabela MOVIMENTACAO_ESTOQUE (contrato mínimo compartilhado com MOD-002)
-- ============================================================================
CREATE TABLE public.movimentacao_estoque (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  produto_id UUID NOT NULL,
  venda_id UUID NULL,
  lote_importacao_id UUID NULL,
  tipo VARCHAR(20) NOT NULL,
  quantidade_delta NUMERIC(14,3) NOT NULL,
  data_hora TIMESTAMPTZ NOT NULL DEFAULT now(),
  origem VARCHAR(40) NOT NULL,
  observacao TEXT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT movimentacao_produto_mesmo_estabelecimento_fkey
    FOREIGN KEY (estabelecimento_id, produto_id)
    REFERENCES public.produto(estabelecimento_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT movimentacao_tipo_valido CHECK (
    tipo IN ('OPENING', 'ENTRY', 'ADJUSTMENT', 'LOSS', 'SALE_OUT', 'SALE_RETURN')
  ),
  CONSTRAINT movimentacao_quantidade_delta_nao_zero CHECK (quantidade_delta <> 0),
  CONSTRAINT movimentacao_opening_positivo CHECK (
    tipo <> 'OPENING' OR quantidade_delta > 0
  )
);

CREATE UNIQUE INDEX idx_movimentacao_unica_abertura_por_produto
  ON public.movimentacao_estoque (produto_id)
  WHERE tipo = 'OPENING';

CREATE INDEX idx_movimentacao_estabelecimento_produto_data
  ON public.movimentacao_estoque (estabelecimento_id, produto_id, data_hora DESC);

-- ============================================================================
-- 4. Funções auxiliares de domínio e triggers de integridade
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_normalizar_nome_categoria(p_nome TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT lower(regexp_replace(btrim(COALESCE(p_nome, '')), '\s+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.fn_produto_possui_historico(
  p_estabelecimento_id UUID,
  p_produto_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_tem_mov BOOLEAN := false;
  v_tem_venda BOOLEAN := false;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.movimentacao_estoque m
    WHERE m.estabelecimento_id = p_estabelecimento_id
      AND m.produto_id = p_produto_id
  )
  INTO v_tem_mov;

  IF v_tem_mov THEN
    RETURN true;
  END IF;

  -- Compatível com MOD-003 (item_venda) quando existir no schema
  IF to_regclass('public.item_venda') IS NOT NULL THEN
    EXECUTE
      'SELECT EXISTS (
         SELECT 1
         FROM public.item_venda iv
         WHERE iv.estabelecimento_id = $1
           AND iv.produto_id = $2
       )'
    INTO v_tem_venda
    USING p_estabelecimento_id, p_produto_id;
  END IF;

  RETURN COALESCE(v_tem_venda, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_proximo_codigo_produto(p_estabelecimento_id UUID)
RETURNS VARCHAR(40)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_num INTEGER;
  v_codigo VARCHAR(40);
BEGIN
  IF p_estabelecimento_id IS NULL THEN
    RAISE EXCEPTION 'Estabelecimento obrigatório para gerar código de referência.'
      USING ERRCODE = '42501';
  END IF;

  LOOP
    INSERT INTO public.produto_sequencia_codigo (estabelecimento_id, ultimo_numero)
    VALUES (p_estabelecimento_id, 1)
    ON CONFLICT (estabelecimento_id)
    DO UPDATE SET ultimo_numero = public.produto_sequencia_codigo.ultimo_numero + 1
    RETURNING ultimo_numero INTO v_num;

    v_codigo := 'PRD-' || lpad(v_num::text, 4, '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.produto p
      WHERE p.estabelecimento_id = p_estabelecimento_id
        AND p.codigo_referencia = v_codigo
    );
  END LOOP;

  RETURN v_codigo;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_categoria_validar_e_atualizar()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1
      FROM public.produto p
      WHERE p.categoria_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Categoria associada a produtos não pode ser excluída fisicamente; desative-a.'
        USING ERRCODE = '22023';
    END IF;
    RETURN OLD;
  END IF;

  NEW.nome := regexp_replace(btrim(COALESCE(NEW.nome, '')), '\s+', ' ', 'g');
  NEW.nome_normalizado := public.fn_normalizar_nome_categoria(NEW.nome);

  IF char_length(NEW.nome) < 2 OR char_length(NEW.nome) > 100 THEN
    RAISE EXCEPTION 'O nome da categoria deve ter entre 2 e 100 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id OR NEW.estabelecimento_id <> OLD.estabelecimento_id THEN
      RAISE EXCEPTION 'Identificador e estabelecimento da categoria não podem ser alterados.'
        USING ERRCODE = '42501';
    END IF;
    NEW.criado_em := OLD.criado_em;
    NEW.atualizado_em := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_categoria_validar_e_atualizar
  BEFORE INSERT OR UPDATE OR DELETE ON public.categoria
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_categoria_validar_e_atualizar();

CREATE OR REPLACE FUNCTION public.fn_produto_validar_e_atualizar()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_cat_ativa BOOLEAN;
  v_tem_historico BOOLEAN;
  v_allow_stock TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF public.fn_produto_possui_historico(OLD.estabelecimento_id, OLD.id) THEN
      RAISE EXCEPTION 'Produto com histórico de movimentações ou vendas não pode ser excluído; desative-o.'
        USING ERRCODE = '22023';
    END IF;
    RETURN OLD;
  END IF;

  v_allow_stock := current_setting('app.allow_stock_projection_update', true);
  NEW.nome := regexp_replace(btrim(COALESCE(NEW.nome, '')), '\s+', ' ', 'g');

  IF char_length(NEW.nome) < 2 OR char_length(NEW.nome) > 120 THEN
    RAISE EXCEPTION 'O nome do produto deve ter entre 2 e 120 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.estoque_atual, 0) <> 0 AND v_allow_stock IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'O saldo inicial não pode ser definido diretamente sem movimentação de abertura.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.codigo_referencia IS NULL OR btrim(NEW.codigo_referencia) = '' THEN
      NEW.codigo_referencia := public.fn_proximo_codigo_produto(NEW.estabelecimento_id);
    ELSE
      NEW.codigo_referencia := upper(btrim(NEW.codigo_referencia));
    END IF;

    IF NEW.categoria_id IS NOT NULL THEN
      SELECT c.ativa
      INTO v_cat_ativa
      FROM public.categoria c
      WHERE c.id = NEW.categoria_id
        AND c.estabelecimento_id = NEW.estabelecimento_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Categoria não encontrada para o estabelecimento autenticado.'
          USING ERRCODE = '22023';
      END IF;

      IF NOT v_cat_ativa THEN
        RAISE EXCEPTION 'Categoria inativa não pode ser selecionada para novos produtos.'
          USING ERRCODE = '22023';
      END IF;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id <> OLD.id OR NEW.estabelecimento_id <> OLD.estabelecimento_id THEN
      RAISE EXCEPTION 'Identificador e estabelecimento do produto não podem ser alterados.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.estoque_atual IS DISTINCT FROM OLD.estoque_atual
       AND v_allow_stock IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'O saldo de estoque não pode ser alterado diretamente sem movimentação correspondente.'
        USING ERRCODE = '42501';
    END IF;

    NEW.codigo_referencia := upper(btrim(NEW.codigo_referencia));
    v_tem_historico := public.fn_produto_possui_historico(OLD.estabelecimento_id, OLD.id);

    IF NEW.unidade_medida IS DISTINCT FROM OLD.unidade_medida AND v_tem_historico THEN
      RAISE EXCEPTION 'Não é permitido alterar a unidade de medida após existirem movimentações ou vendas associadas.'
        USING ERRCODE = '22023';
    END IF;

    IF NEW.codigo_referencia IS DISTINCT FROM OLD.codigo_referencia AND v_tem_historico THEN
      RAISE EXCEPTION 'Não é permitido alterar o código de referência após existirem movimentações ou vendas associadas.'
        USING ERRCODE = '22023';
    END IF;

    IF NEW.categoria_id IS DISTINCT FROM OLD.categoria_id AND NEW.categoria_id IS NOT NULL THEN
      SELECT c.ativa
      INTO v_cat_ativa
      FROM public.categoria c
      WHERE c.id = NEW.categoria_id
        AND c.estabelecimento_id = NEW.estabelecimento_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Categoria não encontrada para o estabelecimento autenticado.'
          USING ERRCODE = '22023';
      END IF;

      IF NOT v_cat_ativa THEN
        RAISE EXCEPTION 'Categoria inativa não pode ser atribuída ao produto.'
          USING ERRCODE = '22023';
      END IF;
    END IF;

    NEW.criado_em := OLD.criado_em;
    NEW.atualizado_em := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_produto_validar_e_atualizar
  BEFORE INSERT OR UPDATE OR DELETE ON public.produto
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_produto_validar_e_atualizar();

CREATE OR REPLACE FUNCTION public.fn_movimentacao_validar_e_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_unidade VARCHAR(4);
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'Movimentações de estoque são imutáveis e não podem ser editadas ou excluídas.'
      USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.allow_stock_projection_update', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Movimentações devem ser registradas por meio de função transacional autorizada.'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.unidade_medida
  INTO v_unidade
  FROM public.produto p
  WHERE p.id = NEW.produto_id
    AND p.estabelecimento_id = NEW.estabelecimento_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não encontrado no estabelecimento para registrar movimentação.'
      USING ERRCODE = '22023';
  END IF;

  IF v_unidade = 'un' AND NEW.quantidade_delta <> trunc(NEW.quantidade_delta) THEN
    RAISE EXCEPTION 'Produtos em unidade (un) exigem quantidade inteira.'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_movimentacao_validar_e_proteger
  BEFORE INSERT OR UPDATE OR DELETE ON public.movimentacao_estoque
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_movimentacao_validar_e_proteger();

-- ============================================================================
-- 5. Segurança: Permissões e Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.categoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produto_sequencia_codigo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimentacao_estoque ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.categoria FROM PUBLIC, anon;
REVOKE ALL ON public.produto FROM PUBLIC, anon;
REVOKE ALL ON public.produto_sequencia_codigo FROM PUBLIC, anon;
REVOKE ALL ON public.movimentacao_estoque FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categoria TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.produto TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.produto_sequencia_codigo TO authenticated;
GRANT SELECT, INSERT ON public.movimentacao_estoque TO authenticated;

CREATE POLICY categoria_select_own
  ON public.categoria FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY categoria_insert_own
  ON public.categoria FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY categoria_update_own
  ON public.categoria FOR UPDATE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY categoria_delete_own
  ON public.categoria FOR DELETE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_select_own
  ON public.produto FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_insert_own
  ON public.produto FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_update_own
  ON public.produto FOR UPDATE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_delete_own
  ON public.produto FOR DELETE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_seq_select_own
  ON public.produto_sequencia_codigo FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_seq_insert_own
  ON public.produto_sequencia_codigo FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY produto_seq_update_own
  ON public.produto_sequencia_codigo FOR UPDATE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY movimentacao_select_own
  ON public.movimentacao_estoque FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY movimentacao_insert_own
  ON public.movimentacao_estoque FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

-- ============================================================================
-- 6. Funções transacionais e consultas do catálogo (Contratos MOD-001)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.criar_produto_com_abertura(
  p_nome TEXT,
  p_categoria_id UUID DEFAULT NULL,
  p_unidade_medida TEXT DEFAULT 'un',
  p_preco_venda_atual NUMERIC DEFAULT 0,
  p_custo_unitario_atual NUMERIC DEFAULT NULL,
  p_estoque_minimo NUMERIC DEFAULT 0,
  p_quantidade_inicial NUMERIC DEFAULT 0,
  p_observacao_abertura TEXT DEFAULT NULL
)
RETURNS public.produto
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_codigo VARCHAR(40);
  v_produto public.produto;
  v_qtd_inicial NUMERIC(14,3);
  v_estoque_minimo NUMERIC(14,3);
  v_preco NUMERIC(14,2);
  v_custo NUMERIC(14,2);
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.'
      USING ERRCODE = '42501';
  END IF;

  v_estabelecimento_id := public.meu_estabelecimento_id();
  IF v_estabelecimento_id IS NULL THEN
    RAISE EXCEPTION 'Estabelecimento não encontrado para o usuário autenticado.'
      USING ERRCODE = 'P0002';
  END IF;

  v_qtd_inicial := COALESCE(p_quantidade_inicial, 0);
  v_estoque_minimo := COALESCE(p_estoque_minimo, 0);
  v_preco := COALESCE(p_preco_venda_atual, 0);
  v_custo := p_custo_unitario_atual;

  IF v_qtd_inicial < 0 THEN
    RAISE EXCEPTION 'A quantidade inicial não pode ser negativa.'
      USING ERRCODE = '22023';
  END IF;

  IF v_estoque_minimo < 0 THEN
    RAISE EXCEPTION 'O estoque mínimo não pode ser negativo.'
      USING ERRCODE = '22023';
  END IF;

  IF v_preco < 0 THEN
    RAISE EXCEPTION 'O preço de venda não pode ser negativo.'
      USING ERRCODE = '22023';
  END IF;

  IF v_custo IS NOT NULL AND v_custo < 0 THEN
    RAISE EXCEPTION 'O custo unitário não pode ser negativo.'
      USING ERRCODE = '22023';
  END IF;

  IF v_qtd_inicial <> round(v_qtd_inicial, 3) OR v_estoque_minimo <> round(v_estoque_minimo, 3) THEN
    RAISE EXCEPTION 'Quantidades aceitam no máximo três casas decimais.'
      USING ERRCODE = '22023';
  END IF;

  IF p_unidade_medida = 'un' AND v_qtd_inicial <> trunc(v_qtd_inicial) THEN
    RAISE EXCEPTION 'Produtos com unidade "un" exigem quantidade inicial inteira.'
      USING ERRCODE = '22023';
  END IF;

  v_codigo := public.fn_proximo_codigo_produto(v_estabelecimento_id);

  INSERT INTO public.produto (
    estabelecimento_id,
    categoria_id,
    codigo_referencia,
    nome,
    unidade_medida,
    preco_venda_atual,
    custo_unitario_atual,
    estoque_atual,
    estoque_minimo,
    ativo
  )
  VALUES (
    v_estabelecimento_id,
    p_categoria_id,
    v_codigo,
    p_nome,
    p_unidade_medida,
    v_preco,
    v_custo,
    0,
    v_estoque_minimo,
    true
  )
  RETURNING * INTO v_produto;

  IF v_qtd_inicial > 0 THEN
    PERFORM set_config('app.allow_stock_projection_update', 'true', true);

    INSERT INTO public.movimentacao_estoque (
      estabelecimento_id,
      produto_id,
      tipo,
      quantidade_delta,
      origem,
      observacao
    )
    VALUES (
      v_estabelecimento_id,
      v_produto.id,
      'OPENING',
      v_qtd_inicial,
      'CADASTRO_PRODUTO',
      COALESCE(NULLIF(btrim(p_observacao_abertura), ''), 'Saldo inicial informado no cadastro')
    );

    UPDATE public.produto
    SET estoque_atual = v_qtd_inicial
    WHERE id = v_produto.id
      AND estabelecimento_id = v_estabelecimento_id
    RETURNING * INTO v_produto;
  END IF;

  RETURN v_produto;
END;
$$;

CREATE OR REPLACE FUNCTION public.listar_categorias_catalogo()
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  nome VARCHAR(100),
  nome_normalizado VARCHAR(100),
  ativa BOOLEAN,
  produtos_vinculados BIGINT,
  criado_em TIMESTAMPTZ,
  atualizado_em TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    c.id,
    c.estabelecimento_id,
    c.nome,
    c.nome_normalizado,
    c.ativa,
    COUNT(p.id)::bigint AS produtos_vinculados,
    c.criado_em,
    c.atualizado_em
  FROM public.categoria c
  LEFT JOIN public.produto p
    ON p.categoria_id = c.id
   AND p.estabelecimento_id = c.estabelecimento_id
  WHERE c.estabelecimento_id = public.meu_estabelecimento_id()
  GROUP BY c.id
  ORDER BY c.ativa DESC, c.nome_normalizado ASC;
$$;

CREATE OR REPLACE FUNCTION public.listar_produtos_catalogo()
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  categoria_id UUID,
  categoria_nome VARCHAR(100),
  categoria_ativa BOOLEAN,
  codigo_referencia VARCHAR(40),
  nome VARCHAR(120),
  unidade_medida VARCHAR(4),
  preco_venda_atual NUMERIC(14,2),
  custo_unitario_atual NUMERIC(14,2),
  estoque_atual NUMERIC(14,3),
  estoque_minimo NUMERIC(14,3),
  ativo BOOLEAN,
  tem_historico BOOLEAN,
  criado_em TIMESTAMPTZ,
  atualizado_em TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    p.id,
    p.estabelecimento_id,
    p.categoria_id,
    c.nome AS categoria_nome,
    c.ativa AS categoria_ativa,
    p.codigo_referencia,
    p.nome,
    p.unidade_medida,
    p.preco_venda_atual,
    p.custo_unitario_atual,
    p.estoque_atual,
    p.estoque_minimo,
    p.ativo,
    public.fn_produto_possui_historico(p.estabelecimento_id, p.id) AS tem_historico,
    p.criado_em,
    p.atualizado_em
  FROM public.produto p
  LEFT JOIN public.categoria c
    ON c.id = p.categoria_id
   AND c.estabelecimento_id = p.estabelecimento_id
  WHERE p.estabelecimento_id = public.meu_estabelecimento_id()
  ORDER BY p.ativo DESC, lower(p.nome) ASC;
$$;

GRANT EXECUTE ON FUNCTION public.fn_normalizar_nome_categoria(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_produto_possui_historico(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_proximo_codigo_produto(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.criar_produto_com_abertura(TEXT, UUID, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_categorias_catalogo() TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_produtos_catalogo() TO authenticated;
