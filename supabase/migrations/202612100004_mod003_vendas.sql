-- MOD-003: Vendas
-- Tabelas: public.venda, public.item_venda
-- Integração transacional com MOD-002 via fn_estoque_aplicar_movimentacao_venda (SALE_OUT / SALE_RETURN)
-- Depende de MOD-000 (estabelecimento, meu_estabelecimento_id), MOD-001 (produto) e MOD-002 (estoque).

-- ============================================================================
-- 1. Tabela VENDA
-- ============================================================================
CREATE TABLE public.venda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL DEFAULT public.meu_estabelecimento_id()
    REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  lote_importacao_id UUID NULL,
  codigo_externo VARCHAR(80) NULL,
  hash_conteudo_importado VARCHAR(128) NULL,
  idempotency_key UUID NULL,
  data_hora TIMESTAMPTZ NOT NULL DEFAULT now(),
  origem VARCHAR(20) NOT NULL DEFAULT 'MANUAL',
  situacao VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
  valor_total NUMERIC(14,2) NOT NULL,
  cancelada_em TIMESTAMPTZ NULL,
  motivo_cancelamento TEXT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT venda_origem_valida CHECK (origem IN ('MANUAL', 'IMPORT')),
  CONSTRAINT venda_situacao_valida CHECK (situacao IN ('COMPLETED', 'CANCELLED')),
  CONSTRAINT venda_valor_total_valido CHECK (
    valor_total >= 0 AND valor_total = round(valor_total, 2)
  ),
  CONSTRAINT venda_situacao_cancelamento_consistente CHECK (
    (situacao = 'COMPLETED' AND cancelada_em IS NULL AND motivo_cancelamento IS NULL)
    OR (
      situacao = 'CANCELLED'
      AND cancelada_em IS NOT NULL
      AND char_length(btrim(COALESCE(motivo_cancelamento, ''))) >= 3
    )
  ),
  CONSTRAINT venda_estabelecimento_id_unico UNIQUE (estabelecimento_id, id)
);

CREATE UNIQUE INDEX idx_venda_idempotencia_unica
  ON public.venda (estabelecimento_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX idx_venda_codigo_externo_unico
  ON public.venda (estabelecimento_id, codigo_externo)
  WHERE codigo_externo IS NOT NULL;

CREATE INDEX idx_venda_estabelecimento_data
  ON public.venda (estabelecimento_id, data_hora DESC, criado_em DESC);

CREATE INDEX idx_venda_estabelecimento_situacao_data
  ON public.venda (estabelecimento_id, situacao, data_hora DESC);

-- ============================================================================
-- 2. Tabela ITEM_VENDA (com snapshots históricos de preço, desconto e custo)
-- ============================================================================
CREATE TABLE public.item_venda (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL DEFAULT public.meu_estabelecimento_id()
    REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  venda_id UUID NOT NULL,
  produto_id UUID NOT NULL,
  codigo_item_externo VARCHAR(80) NULL,
  quantidade NUMERIC(14,3) NOT NULL,
  preco_unitario_praticado NUMERIC(14,2) NOT NULL,
  desconto_total NUMERIC(14,2) NOT NULL DEFAULT 0,
  custo_unitario_no_momento NUMERIC(14,2) NULL,
  subtotal NUMERIC(14,2) NOT NULL,
  destino_cancelamento VARCHAR(20) NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT item_venda_venda_mesmo_estabelecimento_fkey
    FOREIGN KEY (estabelecimento_id, venda_id)
    REFERENCES public.venda(estabelecimento_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT item_venda_produto_mesmo_estabelecimento_fkey
    FOREIGN KEY (estabelecimento_id, produto_id)
    REFERENCES public.produto(estabelecimento_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT item_venda_quantidade_valida CHECK (
    quantidade > 0 AND quantidade = round(quantidade, 3)
  ),
  CONSTRAINT item_venda_preco_valido CHECK (
    preco_unitario_praticado >= 0 AND preco_unitario_praticado = round(preco_unitario_praticado, 2)
  ),
  CONSTRAINT item_venda_desconto_valido CHECK (
    desconto_total >= 0 AND desconto_total = round(desconto_total, 2)
  ),
  CONSTRAINT item_venda_custo_valido CHECK (
    custo_unitario_no_momento IS NULL
    OR (custo_unitario_no_momento >= 0 AND custo_unitario_no_momento = round(custo_unitario_no_momento, 2))
  ),
  CONSTRAINT item_venda_subtotal_consistente CHECK (
    subtotal >= 0
    AND subtotal = round(subtotal, 2)
    AND subtotal = round(quantidade * preco_unitario_praticado - desconto_total, 2)
  ),
  CONSTRAINT item_venda_destino_valido CHECK (
    destino_cancelamento IS NULL OR destino_cancelamento IN ('RETURN_TO_STOCK', 'LOSS')
  )
);

CREATE UNIQUE INDEX idx_item_venda_codigo_externo_unico
  ON public.item_venda (estabelecimento_id, venda_id, codigo_item_externo)
  WHERE codigo_item_externo IS NOT NULL;

CREATE UNIQUE INDEX idx_item_venda_produto_unico_manual
  ON public.item_venda (estabelecimento_id, venda_id, produto_id)
  WHERE codigo_item_externo IS NULL;

CREATE INDEX idx_item_venda_estabelecimento_produto
  ON public.item_venda (estabelecimento_id, produto_id, venda_id);

CREATE INDEX idx_item_venda_venda
  ON public.item_venda (venda_id);

-- Amarra public.movimentacao_estoque.venda_id ao mesmo estabelecimento de public.venda
ALTER TABLE public.movimentacao_estoque
  ADD CONSTRAINT movimentacao_venda_mesmo_estabelecimento_fkey
  FOREIGN KEY (estabelecimento_id, venda_id)
  REFERENCES public.venda(estabelecimento_id, id)
  ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_movimentacao_venda_id
  ON public.movimentacao_estoque (venda_id)
  WHERE venda_id IS NOT NULL;

-- ============================================================================
-- 3. Triggers de proteção e imutabilidade histórica
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_venda_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Vendas não podem ser excluídas fisicamente; utilize o cancelamento integral.'
      USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.mod003_sale_tx', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Operações em vendas devem ser executadas por função transacional autorizada.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.situacao = 'CANCELLED' THEN
      RAISE EXCEPTION 'Venda já cancelada não pode ser alterada ou cancelada novamente.'
        USING ERRCODE = '22023';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.estabelecimento_id IS DISTINCT FROM OLD.estabelecimento_id
       OR NEW.lote_importacao_id IS DISTINCT FROM OLD.lote_importacao_id
       OR NEW.codigo_externo IS DISTINCT FROM OLD.codigo_externo
       OR NEW.hash_conteudo_importado IS DISTINCT FROM OLD.hash_conteudo_importado
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.data_hora IS DISTINCT FROM OLD.data_hora
       OR NEW.origem IS DISTINCT FROM OLD.origem
       OR NEW.valor_total IS DISTINCT FROM OLD.valor_total
       OR NEW.criado_em IS DISTINCT FROM OLD.criado_em THEN
      RAISE EXCEPTION 'Os dados originais da venda concluída são imutáveis e não podem ser editados.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.situacao <> 'CANCELLED' THEN
      RAISE EXCEPTION 'Atualização permitida em venda concluída apenas para cancelamento integral.'
        USING ERRCODE = '22023';
    END IF;

    NEW.atualizado_em := now();
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_venda_proteger
  BEFORE INSERT OR UPDATE OR DELETE ON public.venda
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_venda_proteger();

CREATE OR REPLACE FUNCTION public.fn_item_venda_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_unidade VARCHAR(4);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Itens de venda não podem ser excluídos fisicamente.'
      USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.mod003_sale_tx', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Operações em itens de venda devem ser executadas por função transacional autorizada.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT p.unidade_medida
    INTO v_unidade
    FROM public.produto p
    WHERE p.id = NEW.produto_id
      AND p.estabelecimento_id = NEW.estabelecimento_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado no estabelecimento para registrar item de venda.'
        USING ERRCODE = '22023';
    END IF;

    IF v_unidade = 'un' AND NEW.quantidade <> trunc(NEW.quantidade) THEN
      RAISE EXCEPTION 'Produtos com unidade "un" exigem quantidade inteira.'
        USING ERRCODE = '22023';
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.estabelecimento_id IS DISTINCT FROM OLD.estabelecimento_id
       OR NEW.venda_id IS DISTINCT FROM OLD.venda_id
       OR NEW.produto_id IS DISTINCT FROM OLD.produto_id
       OR NEW.codigo_item_externo IS DISTINCT FROM OLD.codigo_item_externo
       OR NEW.quantidade IS DISTINCT FROM OLD.quantidade
       OR NEW.preco_unitario_praticado IS DISTINCT FROM OLD.preco_unitario_praticado
       OR NEW.desconto_total IS DISTINCT FROM OLD.desconto_total
       OR NEW.custo_unitario_no_momento IS DISTINCT FROM OLD.custo_unitario_no_momento
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.criado_em IS DISTINCT FROM OLD.criado_em THEN
      RAISE EXCEPTION 'Snapshots históricos do item de venda são imutáveis.'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.destino_cancelamento IS NOT NULL THEN
      RAISE EXCEPTION 'Destino de cancelamento do item já foi definido.'
        USING ERRCODE = '22023';
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_item_venda_proteger
  BEFORE INSERT OR UPDATE OR DELETE ON public.item_venda
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_item_venda_proteger();

-- ============================================================================
-- 4. Segurança: Permissões e Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.venda ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.item_venda ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.venda FROM PUBLIC, anon;
REVOKE ALL ON public.item_venda FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON public.venda TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.item_venda TO authenticated;

CREATE POLICY venda_select_own
  ON public.venda FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY venda_insert_own
  ON public.venda FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY venda_update_own
  ON public.venda FOR UPDATE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY item_venda_select_own
  ON public.item_venda FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY item_venda_insert_own
  ON public.item_venda FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY item_venda_update_own
  ON public.item_venda FOR UPDATE TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id())
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

-- ============================================================================
-- 5. Função transacional de registro manual de venda (UC-005 / RF-012 / RF-015..020)
--    Persiste venda, itens, movimentações SALE_OUT e atualização de saldo em
--    uma única transação PostgreSQL, com proteção de concorrência e idempotência.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.registrar_venda_manual(
  p_itens JSONB,
  p_idempotency_key UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  lote_importacao_id UUID,
  codigo_externo VARCHAR(80),
  idempotency_key UUID,
  data_hora TIMESTAMPTZ,
  origem VARCHAR(20),
  situacao VARCHAR(20),
  valor_total NUMERIC(14,2),
  cancelada_em TIMESTAMPTZ,
  motivo_cancelamento TEXT,
  criado_em TIMESTAMPTZ,
  atualizado_em TIMESTAMPTZ,
  reaproveitada_idempotencia BOOLEAN
)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_existente public.venda;
  v_nova_venda public.venda;
  v_agora TIMESTAMPTZ;
  v_total NUMERIC(14,2) := 0;
  v_qtd_itens INTEGER := 0;
  v_qtd_distintos INTEGER := 0;
  v_rec RECORD;
  v_prod public.produto;
  v_qtd NUMERIC(14,3);
  v_preco NUMERIC(14,2);
  v_desconto NUMERIC(14,2);
  v_bruto_arredondado NUMERIC(14,2);
  v_subtotal NUMERIC(14,2);
  v_itens_preparados JSONB := '[]'::jsonb;
  v_item_prep JSONB;
  v_assinatura_nova JSONB;
  v_assinatura_existente JSONB;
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

  IF p_itens IS NULL OR jsonb_typeof(p_itens) <> 'array' OR jsonb_array_length(p_itens) = 0 THEN
    RAISE EXCEPTION 'A venda deve possuir pelo menos um item válido.'
      USING ERRCODE = '22023';
  END IF;

  -- Trava por estabelecimento + chave de idempotência para evitar corrida em duplo clique / retry
  IF p_idempotency_key IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(
      hashtext(v_estabelecimento_id::text || ':' || p_idempotency_key::text)
    );

    SELECT v.*
    INTO v_existente
    FROM public.venda v
    WHERE v.estabelecimento_id = v_estabelecimento_id
      AND v.idempotency_key = p_idempotency_key;

    IF FOUND THEN
      SELECT jsonb_agg(
        jsonb_build_object(
          'produto_id', r.produto_id,
          'quantidade', round(r.quantidade, 3),
          'preco', round(r.preco_unitario_praticado, 2),
          'desconto', round(COALESCE(r.desconto_total, 0), 2)
        )
        ORDER BY r.produto_id
      )
      INTO v_assinatura_nova
      FROM jsonb_to_recordset(p_itens) AS r(
        produto_id UUID,
        quantidade NUMERIC,
        preco_unitario_praticado NUMERIC,
        desconto_total NUMERIC
      );

      SELECT jsonb_agg(
        jsonb_build_object(
          'produto_id', iv.produto_id,
          'quantidade', iv.quantidade,
          'preco', iv.preco_unitario_praticado,
          'desconto', iv.desconto_total
        )
        ORDER BY iv.produto_id
      )
      INTO v_assinatura_existente
      FROM public.item_venda iv
      WHERE iv.venda_id = v_existente.id
        AND iv.estabelecimento_id = v_estabelecimento_id;

      IF v_assinatura_nova IS DISTINCT FROM v_assinatura_existente THEN
        RAISE EXCEPTION 'Chave de idempotência já utilizada por outra venda diferente.'
          USING ERRCODE = '22023';
      END IF;

      RETURN QUERY
      SELECT
        v_existente.id,
        v_existente.estabelecimento_id,
        v_existente.lote_importacao_id,
        v_existente.codigo_externo,
        v_existente.idempotency_key,
        v_existente.data_hora,
        v_existente.origem,
        v_existente.situacao,
        v_existente.valor_total,
        v_existente.cancelada_em,
        v_existente.motivo_cancelamento,
        v_existente.criado_em,
        v_existente.atualizado_em,
        true;
      RETURN;
    END IF;
  END IF;

  -- Valida ausência de produto duplicado no payload (itens devem ser consolidados antes)
  SELECT COUNT(*), COUNT(DISTINCT r.produto_id)
  INTO v_qtd_itens, v_qtd_distintos
  FROM jsonb_to_recordset(p_itens) AS r(produto_id UUID);

  IF v_qtd_itens <> v_qtd_distintos THEN
    RAISE EXCEPTION 'Itens repetidos na mesma venda devem ser consolidados em uma única linha por produto.'
      USING ERRCODE = '22023';
  END IF;

  -- Ordena por produto_id ao travar FOR UPDATE para prevenir deadlocks entre vendas concorrentes
  FOR v_rec IN
    SELECT
      r.produto_id,
      r.quantidade,
      r.preco_unitario_praticado,
      COALESCE(r.desconto_total, 0) AS desconto_total
    FROM jsonb_to_recordset(p_itens) AS r(
      produto_id UUID,
      quantidade NUMERIC,
      preco_unitario_praticado NUMERIC,
      desconto_total NUMERIC
    )
    ORDER BY r.produto_id ASC
  LOOP
    IF v_rec.produto_id IS NULL THEN
      RAISE EXCEPTION 'Todos os itens da venda devem informar um produto válido.'
        USING ERRCODE = '22023';
    END IF;

    SELECT p.*
    INTO v_prod
    FROM public.produto p
    WHERE p.id = v_rec.produto_id
      AND p.estabelecimento_id = v_estabelecimento_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado no estabelecimento autenticado.'
        USING ERRCODE = 'P0002';
    END IF;

    IF NOT v_prod.ativo THEN
      RAISE EXCEPTION 'Produto "%" está inativo e não pode ser incluído em uma venda.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.quantidade IS NULL OR v_rec.quantidade <= 0 THEN
      RAISE EXCEPTION 'A quantidade do produto "%" deve ser maior que zero.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.quantidade <> round(v_rec.quantidade, 3) THEN
      RAISE EXCEPTION 'A quantidade do produto "%" aceita no máximo três casas decimais.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    v_qtd := v_rec.quantidade::numeric(14,3);

    IF v_prod.unidade_medida = 'un' AND v_qtd <> trunc(v_qtd) THEN
      RAISE EXCEPTION 'O produto "%" possui unidade "un" e exige quantidade inteira.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.preco_unitario_praticado IS NULL OR v_rec.preco_unitario_praticado < 0 THEN
      RAISE EXCEPTION 'O preço unitário praticado de "%" não pode ser negativo.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.preco_unitario_praticado <> round(v_rec.preco_unitario_praticado, 2) THEN
      RAISE EXCEPTION 'O preço unitário praticado de "%" aceita no máximo duas casas decimais.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    v_preco := v_rec.preco_unitario_praticado::numeric(14,2);

    IF v_rec.desconto_total < 0 THEN
      RAISE EXCEPTION 'O desconto do item "%" não pode ser negativo.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.desconto_total <> round(v_rec.desconto_total, 2) THEN
      RAISE EXCEPTION 'O desconto do item "%" aceita no máximo duas casas decimais.', v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    v_desconto := v_rec.desconto_total::numeric(14,2);
    v_bruto_arredondado := round(v_qtd * v_preco, 2);

    IF v_desconto > v_bruto_arredondado THEN
      RAISE EXCEPTION 'O desconto do item "%" (% BRL) não pode ultrapassar o valor bruto (% BRL).',
        v_prod.nome, v_desconto, v_bruto_arredondado
        USING ERRCODE = '22023';
    END IF;

    -- Fórmula normativa: ROUND(quantidade × preço_unitario_praticado − desconto_total, 2)
    v_subtotal := round(v_qtd * v_preco - v_desconto, 2);
    IF v_subtotal < 0 THEN
      v_subtotal := 0;
    END IF;

    IF v_prod.estoque_atual < v_qtd THEN
      RAISE EXCEPTION 'Saldo insuficiente (% % disponível) para baixar % % do produto %.',
        v_prod.estoque_atual,
        v_prod.unidade_medida,
        v_qtd,
        v_prod.unidade_medida,
        v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    v_total := v_total + v_subtotal;
    v_item_prep := jsonb_build_object(
      'produto_id', v_prod.id,
      'quantidade', v_qtd,
      'preco_unitario_praticado', v_preco,
      'desconto_total', v_desconto,
      'custo_unitario_no_momento', v_prod.custo_unitario_atual,
      'subtotal', v_subtotal
    );
    v_itens_preparados := v_itens_preparados || jsonb_build_array(v_item_prep);
  END LOOP;

  -- Habilita flags transacionais locais exigidas pelos triggers e pelo contrato do MOD-002
  PERFORM set_config('app.mod003_sale_tx', 'true', true);
  v_agora := now();

  INSERT INTO public.venda (
    estabelecimento_id,
    idempotency_key,
    data_hora,
    origem,
    situacao,
    valor_total
  )
  VALUES (
    v_estabelecimento_id,
    p_idempotency_key,
    v_agora,
    'MANUAL',
    'COMPLETED',
    v_total
  )
  RETURNING * INTO v_nova_venda;

  -- Persiste cada item (com snapshots históricos) e aplica baixa SALE_OUT via contrato do MOD-002
  FOR v_rec IN
    SELECT
      x.produto_id,
      x.quantidade,
      x.preco_unitario_praticado,
      x.desconto_total,
      x.custo_unitario_no_momento,
      x.subtotal
    FROM jsonb_to_recordset(v_itens_preparados) AS x(
      produto_id UUID,
      quantidade NUMERIC(14,3),
      preco_unitario_praticado NUMERIC(14,2),
      desconto_total NUMERIC(14,2),
      custo_unitario_no_momento NUMERIC(14,2),
      subtotal NUMERIC(14,2)
    )
    ORDER BY x.produto_id ASC
  LOOP
    INSERT INTO public.item_venda (
      estabelecimento_id,
      venda_id,
      produto_id,
      quantidade,
      preco_unitario_praticado,
      desconto_total,
      custo_unitario_no_momento,
      subtotal
    )
    VALUES (
      v_estabelecimento_id,
      v_nova_venda.id,
      v_rec.produto_id,
      v_rec.quantidade,
      v_rec.preco_unitario_praticado,
      v_rec.desconto_total,
      v_rec.custo_unitario_no_momento,
      v_rec.subtotal
    );

    PERFORM public.fn_estoque_aplicar_movimentacao_venda(
      v_estabelecimento_id,
      v_rec.produto_id,
      v_nova_venda.id,
      'SALE_OUT',
      v_rec.quantidade,
      v_nova_venda.data_hora,
      'Venda manual #' || left(v_nova_venda.id::text, 8)
    );
  END LOOP;

  RETURN QUERY
  SELECT
    v_nova_venda.id,
    v_nova_venda.estabelecimento_id,
    v_nova_venda.lote_importacao_id,
    v_nova_venda.codigo_externo,
    v_nova_venda.idempotency_key,
    v_nova_venda.data_hora,
    v_nova_venda.origem,
    v_nova_venda.situacao,
    v_nova_venda.valor_total,
    v_nova_venda.cancelada_em,
    v_nova_venda.motivo_cancelamento,
    v_nova_venda.criado_em,
    v_nova_venda.atualizado_em,
    false;
END;
$$;

-- ============================================================================
-- 6. Função transacional de cancelamento integral de venda (UC-016 / RF-054)
--    Trata separadamente vendas MANUAL (gera SALE_RETURN apenas para RETURN_TO_STOCK)
--    e vendas IMPORT (nunca altera o estoque atual).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cancelar_venda(
  p_venda_id UUID,
  p_motivo TEXT,
  p_destinos JSONB
)
RETURNS public.venda
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_venda public.venda;
  v_motivo TEXT;
  v_agora TIMESTAMPTZ;
  v_total_itens_venda INTEGER := 0;
  v_total_destinos_informados INTEGER := 0;
  v_total_destinos_validos INTEGER := 0;
  v_item RECORD;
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

  v_motivo := regexp_replace(btrim(COALESCE(p_motivo, '')), '\s+', ' ', 'g');
  IF char_length(v_motivo) < 3 THEN
    RAISE EXCEPTION 'Informe o motivo do cancelamento com pelo menos 3 caracteres.'
      USING ERRCODE = '22023';
  END IF;

  IF p_destinos IS NULL OR jsonb_typeof(p_destinos) <> 'array' OR jsonb_array_length(p_destinos) = 0 THEN
    RAISE EXCEPTION 'Informe o destino de cancelamento para todos os itens da venda.'
      USING ERRCODE = '22023';
  END IF;

  SELECT v.*
  INTO v_venda
  FROM public.venda v
  WHERE v.id = p_venda_id
    AND v.estabelecimento_id = v_estabelecimento_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada no estabelecimento autenticado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_venda.situacao = 'CANCELLED' THEN
    RAISE EXCEPTION 'Esta venda já foi cancelada anteriormente e não pode ser cancelada novamente.'
      USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)
  INTO v_total_itens_venda
  FROM public.item_venda iv
  WHERE iv.venda_id = v_venda.id
    AND iv.estabelecimento_id = v_estabelecimento_id;

  SELECT
    COUNT(*),
    COUNT(DISTINCT d.item_venda_id)
  INTO v_total_destinos_informados, v_total_destinos_validos
  FROM jsonb_to_recordset(p_destinos) AS d(item_venda_id UUID, destino TEXT);

  IF v_total_destinos_informados <> v_total_destinos_validos THEN
    RAISE EXCEPTION 'Não informe destinos duplicados para o mesmo item da venda.'
      USING ERRCODE = '22023';
  END IF;

  IF v_total_destinos_informados <> v_total_itens_venda THEN
    RAISE EXCEPTION 'O cancelamento é integral e exige o destino de todos os % item(ns) da venda.', v_total_itens_venda
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_destinos) AS d(item_venda_id UUID, destino TEXT)
    WHERE d.destino NOT IN ('RETURN_TO_STOCK', 'LOSS')
       OR NOT EXISTS (
         SELECT 1
         FROM public.item_venda iv
         WHERE iv.id = d.item_venda_id
           AND iv.venda_id = v_venda.id
           AND iv.estabelecimento_id = v_estabelecimento_id
       )
  ) THEN
    RAISE EXCEPTION 'Destino de cancelamento inválido ou item não pertencente à venda selecionada.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.mod003_sale_tx', 'true', true);
  v_agora := now();

  UPDATE public.venda AS v
  SET
    situacao = 'CANCELLED',
    cancelada_em = v_agora,
    motivo_cancelamento = v_motivo
  WHERE v.id = v_venda.id
    AND v.estabelecimento_id = v_estabelecimento_id
    AND v.situacao = 'COMPLETED'
  RETURNING * INTO v_venda;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Não foi possível concluir o cancelamento da venda.'
      USING ERRCODE = '22023';
  END IF;

  -- Ordena por produto_id para travamento determinístico de estoque em itens retornados
  FOR v_item IN
    SELECT
      iv.id AS item_id,
      iv.produto_id,
      iv.quantidade,
      d.destino
    FROM public.item_venda iv
    INNER JOIN jsonb_to_recordset(p_destinos) AS d(item_venda_id UUID, destino TEXT)
      ON d.item_venda_id = iv.id
    WHERE iv.venda_id = v_venda.id
      AND iv.estabelecimento_id = v_estabelecimento_id
    ORDER BY iv.produto_id ASC, iv.id ASC
  LOOP
    UPDATE public.item_venda AS iv
    SET destino_cancelamento = v_item.destino
    WHERE iv.id = v_item.item_id
      AND iv.estabelecimento_id = v_estabelecimento_id;

    -- Regra normativa:
    -- - Venda MANUAL + RETURN_TO_STOCK -> gera movimentação positiva SALE_RETURN
    -- - Venda MANUAL + LOSS -> mantém SALE_OUT original sem segunda baixa nem retorno
    -- - Venda IMPORT -> nunca altera o saldo atual de estoque
    IF v_venda.origem = 'MANUAL' AND v_item.destino = 'RETURN_TO_STOCK' THEN
      PERFORM public.fn_estoque_aplicar_movimentacao_venda(
        v_estabelecimento_id,
        v_item.produto_id,
        v_venda.id,
        'SALE_RETURN',
        v_item.quantidade,
        v_agora,
        'Cancelamento de venda #' || left(v_venda.id::text, 8) || ': ' || v_motivo
      );
    END IF;
  END LOOP;

  RETURN v_venda;
END;
$$;

-- ============================================================================
-- 7. Consultas de histórico e detalhamento de vendas (UC-006 / RF-019)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.listar_vendas_historico(
  p_data_inicio TIMESTAMPTZ DEFAULT NULL,
  p_data_fim TIMESTAMPTZ DEFAULT NULL,
  p_produto_id UUID DEFAULT NULL,
  p_situacao TEXT DEFAULT NULL,
  p_origem TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  lote_importacao_id UUID,
  codigo_externo VARCHAR(80),
  idempotency_key UUID,
  data_hora TIMESTAMPTZ,
  origem VARCHAR(20),
  situacao VARCHAR(20),
  valor_total NUMERIC(14,2),
  cancelada_em TIMESTAMPTZ,
  motivo_cancelamento TEXT,
  criado_em TIMESTAMPTZ,
  atualizado_em TIMESTAMPTZ,
  quantidade_itens BIGINT,
  produtos_resumo TEXT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    v.id,
    v.estabelecimento_id,
    v.lote_importacao_id,
    v.codigo_externo,
    v.idempotency_key,
    v.data_hora,
    v.origem,
    v.situacao,
    v.valor_total,
    v.cancelada_em,
    v.motivo_cancelamento,
    v.criado_em,
    v.atualizado_em,
    COUNT(iv.id)::bigint AS quantidade_itens,
    COALESCE(string_agg(p.nome, ', ' ORDER BY lower(p.nome)), '') AS produtos_resumo
  FROM public.venda v
  LEFT JOIN public.item_venda iv
    ON iv.venda_id = v.id
   AND iv.estabelecimento_id = v.estabelecimento_id
  LEFT JOIN public.produto p
    ON p.id = iv.produto_id
   AND p.estabelecimento_id = iv.estabelecimento_id
  WHERE v.estabelecimento_id = public.meu_estabelecimento_id()
    AND (p_data_inicio IS NULL OR v.data_hora >= p_data_inicio)
    AND (p_data_fim IS NULL OR v.data_hora <= p_data_fim)
    AND (p_situacao IS NULL OR p_situacao = '' OR v.situacao = p_situacao)
    AND (p_origem IS NULL OR p_origem = '' OR v.origem = p_origem)
    AND (
      p_produto_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.item_venda ivf
        WHERE ivf.venda_id = v.id
          AND ivf.estabelecimento_id = v.estabelecimento_id
          AND ivf.produto_id = p_produto_id
      )
    )
  GROUP BY v.id
  ORDER BY v.data_hora DESC, v.criado_em DESC;
$$;

CREATE OR REPLACE FUNCTION public.listar_itens_venda(p_venda_id UUID)
RETURNS TABLE (
  id UUID,
  estabelecimento_id UUID,
  venda_id UUID,
  produto_id UUID,
  produto_nome VARCHAR(120),
  produto_codigo_referencia VARCHAR(40),
  produto_unidade_medida VARCHAR(4),
  produto_ativo BOOLEAN,
  codigo_item_externo VARCHAR(80),
  quantidade NUMERIC(14,3),
  preco_unitario_praticado NUMERIC(14,2),
  desconto_total NUMERIC(14,2),
  custo_unitario_no_momento NUMERIC(14,2),
  subtotal NUMERIC(14,2),
  destino_cancelamento VARCHAR(20),
  criado_em TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    iv.id,
    iv.estabelecimento_id,
    iv.venda_id,
    iv.produto_id,
    p.nome AS produto_nome,
    p.codigo_referencia AS produto_codigo_referencia,
    p.unidade_medida AS produto_unidade_medida,
    p.ativo AS produto_ativo,
    iv.codigo_item_externo,
    iv.quantidade,
    iv.preco_unitario_praticado,
    iv.desconto_total,
    iv.custo_unitario_no_momento,
    iv.subtotal,
    iv.destino_cancelamento,
    iv.criado_em
  FROM public.item_venda iv
  INNER JOIN public.produto p
    ON p.id = iv.produto_id
   AND p.estabelecimento_id = iv.estabelecimento_id
  WHERE iv.estabelecimento_id = public.meu_estabelecimento_id()
    AND iv.venda_id = p_venda_id
  ORDER BY iv.criado_em ASC, iv.id ASC;
$$;

GRANT EXECUTE ON FUNCTION public.registrar_venda_manual(JSONB, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_venda(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_vendas_historico(TIMESTAMPTZ, TIMESTAMPTZ, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_itens_venda(UUID) TO authenticated;
