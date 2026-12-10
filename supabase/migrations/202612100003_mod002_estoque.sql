-- MOD-002: Estoque
-- Amplia o uso de public.movimentacao_estoque e public.produto criados no MOD-001
-- Implementa consultas de saldo/alertas, histórico imutável, operações manuais (ENTRY, ADJUSTMENT, LOSS)
-- e contratos transacionais internos para MOD-003 (SALE_OUT, SALE_RETURN).

-- ============================================================================
-- 1. Constraints e índices complementares para consultas e precisão
-- ============================================================================
ALTER TABLE public.movimentacao_estoque
  ADD CONSTRAINT movimentacao_quantidade_escala_valida
  CHECK (quantidade_delta = round(quantidade_delta, 3));

CREATE INDEX IF NOT EXISTS idx_movimentacao_estabelecimento_tipo_data
  ON public.movimentacao_estoque (estabelecimento_id, tipo, data_hora DESC);

CREATE INDEX IF NOT EXISTS idx_movimentacao_estabelecimento_data
  ON public.movimentacao_estoque (estabelecimento_id, data_hora DESC);

-- ============================================================================
-- 2. Função de classificação de situação de estoque (RF-014 / Regras 13 e 14)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_classificar_situacao_estoque(
  p_ativo BOOLEAN,
  p_estoque_atual NUMERIC,
  p_estoque_minimo NUMERIC
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN NOT p_ativo THEN 'INATIVO'
    WHEN p_estoque_atual <= 0 THEN 'SEM_ESTOQUE'
    WHEN p_estoque_minimo > 0 AND p_estoque_atual <= p_estoque_minimo THEN 'ESTOQUE_BAIXO'
    ELSE 'NORMAL'
  END;
$$;

-- ============================================================================
-- 3. Contrato de consulta de saldos e histórico (UC-007)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.listar_saldos_estoque()
RETURNS TABLE (
  produto_id UUID,
  estabelecimento_id UUID,
  categoria_id UUID,
  categoria_nome VARCHAR(100),
  codigo_referencia VARCHAR(40),
  nome VARCHAR(120),
  unidade_medida VARCHAR(4),
  preco_venda_atual NUMERIC(14,2),
  custo_unitario_atual NUMERIC(14,2),
  estoque_atual NUMERIC(14,3),
  estoque_minimo NUMERIC(14,3),
  ativo BOOLEAN,
  situacao_estoque TEXT,
  total_movimentacoes BIGINT,
  soma_movimentacoes NUMERIC(14,3),
  ultima_movimentacao_em TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    p.id AS produto_id,
    p.estabelecimento_id,
    p.categoria_id,
    c.nome AS categoria_nome,
    p.codigo_referencia,
    p.nome,
    p.unidade_medida,
    p.preco_venda_atual,
    p.custo_unitario_atual,
    p.estoque_atual,
    p.estoque_minimo,
    p.ativo,
    public.fn_classificar_situacao_estoque(p.ativo, p.estoque_atual, p.estoque_minimo) AS situacao_estoque,
    COUNT(m.id)::bigint AS total_movimentacoes,
    COALESCE(SUM(m.quantidade_delta), 0)::numeric(14,3) AS soma_movimentacoes,
    MAX(m.data_hora) AS ultima_movimentacao_em
  FROM public.produto p
  LEFT JOIN public.categoria c
    ON c.id = p.categoria_id
   AND c.estabelecimento_id = p.estabelecimento_id
  LEFT JOIN public.movimentacao_estoque m
    ON m.produto_id = p.id
   AND m.estabelecimento_id = p.estabelecimento_id
  WHERE p.estabelecimento_id = public.meu_estabelecimento_id()
  GROUP BY p.id, c.nome
  ORDER BY
    CASE public.fn_classificar_situacao_estoque(p.ativo, p.estoque_atual, p.estoque_minimo)
      WHEN 'SEM_ESTOQUE' THEN 1
      WHEN 'ESTOQUE_BAIXO' THEN 2
      WHEN 'NORMAL' THEN 3
      ELSE 4
    END,
    lower(p.nome) ASC;
$$;

CREATE OR REPLACE FUNCTION public.listar_movimentacoes_estoque(
  p_produto_id UUID DEFAULT NULL,
  p_tipo TEXT DEFAULT NULL,
  p_data_inicio TIMESTAMPTZ DEFAULT NULL,
  p_data_fim TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  produto_id UUID,
  produto_nome VARCHAR(120),
  produto_codigo_referencia VARCHAR(40),
  produto_unidade_medida VARCHAR(4),
  produto_ativo BOOLEAN,
  venda_id UUID,
  lote_importacao_id UUID,
  tipo VARCHAR(20),
  quantidade_delta NUMERIC(14,3),
  data_hora TIMESTAMPTZ,
  origem VARCHAR(40),
  observacao TEXT,
  criado_em TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    m.id,
    m.estabelecimento_id,
    m.produto_id,
    p.nome AS produto_nome,
    p.codigo_referencia AS produto_codigo_referencia,
    p.unidade_medida AS produto_unidade_medida,
    p.ativo AS produto_ativo,
    m.venda_id,
    m.lote_importacao_id,
    m.tipo,
    m.quantidade_delta,
    m.data_hora,
    m.origem,
    m.observacao,
    m.criado_em
  FROM public.movimentacao_estoque m
  INNER JOIN public.produto p
    ON p.id = m.produto_id
   AND p.estabelecimento_id = m.estabelecimento_id
  WHERE m.estabelecimento_id = public.meu_estabelecimento_id()
    AND (p_produto_id IS NULL OR m.produto_id = p_produto_id)
    AND (p_tipo IS NULL OR p_tipo = '' OR m.tipo = p_tipo)
    AND (p_data_inicio IS NULL OR m.data_hora >= p_data_inicio)
    AND (p_data_fim IS NULL OR m.data_hora <= p_data_fim)
  ORDER BY m.data_hora DESC, m.criado_em DESC;
$$;

-- ============================================================================
-- 4. Registro manual atômico e protegido contra concorrência (UC-004)
--    Aceita exclusivamente ENTRY, ADJUSTMENT e LOSS.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.registrar_movimentacao_estoque_manual(
  p_produto_id UUID,
  p_tipo TEXT,
  p_quantidade_delta NUMERIC,
  p_data_hora TIMESTAMPTZ DEFAULT now(),
  p_observacao TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  produto_id UUID,
  produto_nome VARCHAR(120),
  produto_codigo_referencia VARCHAR(40),
  produto_unidade_medida VARCHAR(4),
  produto_ativo BOOLEAN,
  venda_id UUID,
  lote_importacao_id UUID,
  tipo VARCHAR(20),
  quantidade_delta NUMERIC(14,3),
  data_hora TIMESTAMPTZ,
  origem VARCHAR(40),
  observacao TEXT,
  criado_em TIMESTAMPTZ,
  saldo_apos_movimentacao NUMERIC(14,3)
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_produto public.produto;
  v_delta NUMERIC(14,3);
  v_data_hora TIMESTAMPTZ;
  v_obs TEXT;
  v_mov public.movimentacao_estoque;
  v_novo_saldo NUMERIC(14,3);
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

  IF p_tipo NOT IN ('ENTRY', 'ADJUSTMENT', 'LOSS') THEN
    RAISE EXCEPTION 'Tipo de movimentação manual inválido. Operações manuais aceitam apenas ENTRY, ADJUSTMENT ou LOSS.'
      USING ERRCODE = '22023';
  END IF;

  IF p_quantidade_delta IS NULL OR p_quantidade_delta = 0 THEN
    RAISE EXCEPTION 'A quantidade da movimentação deve ser diferente de zero.'
      USING ERRCODE = '22023';
  END IF;

  IF p_quantidade_delta <> round(p_quantidade_delta, 3) THEN
    RAISE EXCEPTION 'Quantidades aceitam no máximo três casas decimais.'
      USING ERRCODE = '22023';
  END IF;

  v_delta := p_quantidade_delta::numeric(14,3);

  IF p_tipo = 'ENTRY' AND v_delta <= 0 THEN
    RAISE EXCEPTION 'Entrada manual exige quantidade estritamente positiva.'
      USING ERRCODE = '22023';
  END IF;

  IF p_tipo = 'LOSS' AND v_delta >= 0 THEN
    RAISE EXCEPTION 'Perda deve ser registrada como variação negativa de estoque.'
      USING ERRCODE = '22023';
  END IF;

  v_data_hora := COALESCE(p_data_hora, now());
  IF v_data_hora > now() + INTERVAL '15 minutes' THEN
    RAISE EXCEPTION 'A data/hora da movimentação não pode estar no futuro.'
      USING ERRCODE = '22023';
  END IF;

  v_obs := NULLIF(btrim(COALESCE(p_observacao, '')), '');

  -- Bloqueia a linha do produto até o fim da transação para evitar corrida e saldo negativo
  SELECT *
  INTO v_produto
  FROM public.produto p
  WHERE p.id = p_produto_id
    AND p.estabelecimento_id = v_estabelecimento_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não encontrado no estabelecimento autenticado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_produto.ativo THEN
    RAISE EXCEPTION 'Produto inativo não pode receber movimentações manuais sem ser reativado.'
      USING ERRCODE = '22023';
  END IF;

  IF v_produto.unidade_medida = 'un' AND v_delta <> trunc(v_delta) THEN
    RAISE EXCEPTION 'Produtos com unidade "un" exigem quantidade inteira.'
      USING ERRCODE = '22023';
  END IF;

  IF (v_produto.estoque_atual + v_delta) < 0 THEN
    RAISE EXCEPTION 'Saldo insuficiente (% % disponível) para aplicar variação de % %.',
      v_produto.estoque_atual,
      v_produto.unidade_medida,
      v_delta,
      v_produto.unidade_medida
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.allow_stock_projection_update', 'true', true);

  UPDATE public.produto AS p
  SET estoque_atual = p.estoque_atual + v_delta
  WHERE p.id = v_produto.id
    AND p.estabelecimento_id = v_estabelecimento_id
    AND (p.estoque_atual + v_delta) >= 0
  RETURNING p.estoque_atual INTO v_novo_saldo;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Conflito de concorrência ou saldo insuficiente ao atualizar o estoque.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.movimentacao_estoque (
    estabelecimento_id,
    produto_id,
    tipo,
    quantidade_delta,
    data_hora,
    origem,
    observacao
  )
  VALUES (
    v_estabelecimento_id,
    v_produto.id,
    p_tipo,
    v_delta,
    v_data_hora,
    'MANUAL',
    v_obs
  )
  RETURNING * INTO v_mov;

  RETURN QUERY
  SELECT
    v_mov.id,
    v_mov.estabelecimento_id,
    v_mov.produto_id,
    v_produto.nome,
    v_produto.codigo_referencia,
    v_produto.unidade_medida,
    v_produto.ativo,
    v_mov.venda_id,
    v_mov.lote_importacao_id,
    v_mov.tipo,
    v_mov.quantidade_delta,
    v_mov.data_hora,
    v_mov.origem,
    v_mov.observacao,
    v_mov.criado_em,
    v_novo_saldo;
END;
$$;

-- ============================================================================
-- 5. Contratos transacionais disponibilizados ao MOD-003 (Vendas e Cancelamentos)
--    Devem ser invocados exclusivamente dentro da transação de venda/cancelamento.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_estoque_verificar_disponibilidade(
  p_produto_id UUID,
  p_quantidade_solicitada NUMERIC
)
RETURNS TABLE (
  disponivel BOOLEAN,
  produto_id UUID,
  ativo BOOLEAN,
  unidade_medida VARCHAR(4),
  estoque_atual NUMERIC(14,3),
  motivo TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_estabelecimento_id UUID;
  v_produto public.produto;
BEGIN
  v_estabelecimento_id := public.meu_estabelecimento_id();
  IF v_estabelecimento_id IS NULL THEN
    RETURN QUERY SELECT false, p_produto_id, false, 'un'::varchar(4), 0::numeric(14,3), 'Estabelecimento não encontrado.'::text;
    RETURN;
  END IF;

  SELECT *
  INTO v_produto
  FROM public.produto p
  WHERE p.id = p_produto_id
    AND p.estabelecimento_id = v_estabelecimento_id;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, p_produto_id, false, 'un'::varchar(4), 0::numeric(14,3), 'Produto não encontrado no estabelecimento autenticado.'::text;
    RETURN;
  END IF;

  IF NOT v_produto.ativo THEN
    RETURN QUERY SELECT false, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, 'Produto inativo não pode ser selecionado em novas vendas.'::text;
    RETURN;
  END IF;

  IF p_quantidade_solicitada IS NULL OR p_quantidade_solicitada <= 0 THEN
    RETURN QUERY SELECT false, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, 'A quantidade solicitada deve ser maior que zero.'::text;
    RETURN;
  END IF;

  IF p_quantidade_solicitada <> round(p_quantidade_solicitada, 3) THEN
    RETURN QUERY SELECT false, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, 'Quantidades aceitam no máximo três casas decimais.'::text;
    RETURN;
  END IF;

  IF v_produto.unidade_medida = 'un' AND p_quantidade_solicitada <> trunc(p_quantidade_solicitada) THEN
    RETURN QUERY SELECT false, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, 'Produtos com unidade "un" exigem quantidade inteira.'::text;
    RETURN;
  END IF;

  IF v_produto.estoque_atual < p_quantidade_solicitada THEN
    RETURN QUERY SELECT false, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, 'Estoque insuficiente para a quantidade solicitada.'::text;
    RETURN;
  END IF;

  RETURN QUERY SELECT true, v_produto.id, v_produto.ativo, v_produto.unidade_medida, v_produto.estoque_atual, NULL::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_estoque_aplicar_movimentacao_venda(
  p_estabelecimento_id UUID,
  p_produto_id UUID,
  p_venda_id UUID,
  p_tipo TEXT,
  p_quantidade NUMERIC,
  p_data_hora TIMESTAMPTZ DEFAULT now(),
  p_observacao TEXT DEFAULT NULL
)
RETURNS public.movimentacao_estoque
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_est_autenticado UUID;
  v_produto public.produto;
  v_qtd NUMERIC(14,3);
  v_delta NUMERIC(14,3);
  v_mov public.movimentacao_estoque;
BEGIN
  IF current_setting('app.mod003_sale_tx', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Operações de estoque de venda devem ser executadas exclusivamente dentro da transação de venda/cancelamento (MOD-003).'
      USING ERRCODE = '42501';
  END IF;

  v_est_autenticado := public.meu_estabelecimento_id();
  IF v_est_autenticado IS NULL OR v_est_autenticado <> p_estabelecimento_id THEN
    RAISE EXCEPTION 'Estabelecimento não autorizado para aplicar movimentação de venda.'
      USING ERRCODE = '42501';
  END IF;

  IF p_venda_id IS NULL THEN
    RAISE EXCEPTION 'Identificador da venda é obrigatório para movimentações de venda ou cancelamento.'
      USING ERRCODE = '22023';
  END IF;

  IF p_tipo NOT IN ('SALE_OUT', 'SALE_RETURN', 'LOSS') THEN
    RAISE EXCEPTION 'Tipo de movimentação de venda/cancelamento inválido: %.', p_tipo
      USING ERRCODE = '22023';
  END IF;

  IF p_quantidade IS NULL OR p_quantidade <= 0 THEN
    RAISE EXCEPTION 'A quantidade informada para o item de venda deve ser estritamente positiva.'
      USING ERRCODE = '22023';
  END IF;

  IF p_quantidade <> round(p_quantidade, 3) THEN
    RAISE EXCEPTION 'Quantidades aceitam no máximo três casas decimais.'
      USING ERRCODE = '22023';
  END IF;

  v_qtd := p_quantidade::numeric(14,3);

  SELECT *
  INTO v_produto
  FROM public.produto p
  WHERE p.id = p_produto_id
    AND p.estabelecimento_id = p_estabelecimento_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produto não encontrado no estabelecimento.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_tipo = 'SALE_OUT' AND NOT v_produto.ativo THEN
    RAISE EXCEPTION 'Produto inativo não pode receber saída de venda.'
      USING ERRCODE = '22023';
  END IF;

  IF v_produto.unidade_medida = 'un' AND v_qtd <> trunc(v_qtd) THEN
    RAISE EXCEPTION 'Produtos com unidade "un" exigem quantidade inteira.'
      USING ERRCODE = '22023';
  END IF;

  IF p_tipo = 'SALE_RETURN' THEN
    -- Retorno de cancelamento para estoque vendável soma ao saldo
    v_delta := v_qtd;
  ELSIF p_tipo = 'SALE_OUT' THEN
    v_delta := -v_qtd;
  ELSE
    -- LOSS no cancelamento: item já havia saído na venda e foi descartado; não reentra no saldo vendável
    -- ou é registrado conforme fluxo do MOD-003. Quando chamado via estoque, reduz apenas se houver delta negativo explícito.
    v_delta := -v_qtd;
  END IF;

  IF (v_produto.estoque_atual + v_delta) < 0 THEN
    RAISE EXCEPTION 'Saldo insuficiente (% % disponível) para baixar % % do produto %.',
      v_produto.estoque_atual,
      v_produto.unidade_medida,
      v_qtd,
      v_produto.unidade_medida,
      v_produto.nome
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.allow_stock_projection_update', 'true', true);

  UPDATE public.produto
  SET estoque_atual = estoque_atual + v_delta
  WHERE id = v_produto.id
    AND estabelecimento_id = p_estabelecimento_id
    AND (estoque_atual + v_delta) >= 0;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Saldo insuficiente ou conflito concorrente ao atualizar estoque na venda.'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.movimentacao_estoque (
    estabelecimento_id,
    produto_id,
    venda_id,
    tipo,
    quantidade_delta,
    data_hora,
    origem,
    observacao
  )
  VALUES (
    p_estabelecimento_id,
    v_produto.id,
    p_venda_id,
    p_tipo,
    v_delta,
    COALESCE(p_data_hora, now()),
    CASE p_tipo
      WHEN 'SALE_OUT' THEN 'VENDA_MANUAL'
      WHEN 'SALE_RETURN' THEN 'CANCELAMENTO_VENDA'
      ELSE 'PERDA_CANCELAMENTO'
    END,
    NULLIF(btrim(COALESCE(p_observacao, '')), '')
  )
  RETURNING * INTO v_mov;

  RETURN v_mov;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fn_classificar_situacao_estoque(BOOLEAN, NUMERIC, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_saldos_estoque() TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_movimentacoes_estoque(UUID, TEXT, TIMESTAMPTZ, TIMESTAMPTZ) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_movimentacao_estoque_manual(UUID, TEXT, NUMERIC, TIMESTAMPTZ, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_estoque_verificar_disponibilidade(UUID, NUMERIC) TO authenticated;
GRANT EXECUTE ON FUNCTION public.fn_estoque_aplicar_movimentacao_venda(UUID, UUID, UUID, TEXT, NUMERIC, TIMESTAMPTZ, TEXT) TO authenticated;
