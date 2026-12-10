-- MOD-004: Importação e exportação de dados
-- Tabela: public.lote_importacao
-- Integração com MOD-001 (categoria, produto), MOD-002 (movimentacao_estoque OPENING) e MOD-003 (venda IMPORT, item_venda)

-- ============================================================================
-- 1. Tabela LOTE_IMPORTACAO
-- ============================================================================
CREATE TABLE public.lote_importacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estabelecimento_id UUID NOT NULL DEFAULT public.meu_estabelecimento_id()
    REFERENCES public.estabelecimento(id) ON DELETE CASCADE,
  tipo_dados VARCHAR(30) NOT NULL,
  nome_arquivo VARCHAR(255) NOT NULL,
  versao_modelo VARCHAR(20) NOT NULL,
  data_hora TIMESTAMPTZ NOT NULL DEFAULT now(),
  situacao VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
  quantidade_nova INTEGER NOT NULL,
  quantidade_duplicada INTEGER NOT NULL,
  quantidade_rejeitada INTEGER NOT NULL,
  periodo_coberto_inicio DATE NULL,
  periodo_coberto_fim DATE NULL,
  historico_completo BOOLEAN NULL,
  CONSTRAINT lote_tipo_dados_valido CHECK (
    tipo_dados IN ('CATALOGO', 'VENDAS_HISTORICAS', 'POSICAO_ESTOQUE')
  ),
  CONSTRAINT lote_nome_arquivo_valido CHECK (
    char_length(btrim(nome_arquivo)) BETWEEN 1 AND 255
  ),
  CONSTRAINT lote_versao_modelo_valida CHECK (versao_modelo = '1.0.0'),
  CONSTRAINT lote_situacao_valida CHECK (situacao IN ('CONFIRMED')),
  CONSTRAINT lote_contagens_nao_negativas CHECK (
    quantidade_nova >= 0
    AND quantidade_duplicada >= 0
    AND quantidade_rejeitada >= 0
  ),
  CONSTRAINT lote_cobertura_vendas_consistente CHECK (
    (
      tipo_dados = 'VENDAS_HISTORICAS'
      AND periodo_coberto_inicio IS NOT NULL
      AND periodo_coberto_fim IS NOT NULL
      AND periodo_coberto_inicio <= periodo_coberto_fim
      AND historico_completo IS NOT NULL
    )
    OR (
      tipo_dados <> 'VENDAS_HISTORICAS'
      AND periodo_coberto_inicio IS NULL
      AND periodo_coberto_fim IS NULL
      AND historico_completo IS NULL
    )
  ),
  CONSTRAINT lote_estabelecimento_id_unico UNIQUE (estabelecimento_id, id)
);

CREATE INDEX idx_lote_estabelecimento_data
  ON public.lote_importacao (estabelecimento_id, data_hora DESC);

CREATE INDEX idx_lote_estabelecimento_tipo_data
  ON public.lote_importacao (estabelecimento_id, tipo_dados, data_hora DESC);

-- Amarra FKs de venda e movimentacao_estoque ao mesmo estabelecimento de lote_importacao
ALTER TABLE public.venda
  ADD CONSTRAINT venda_lote_importacao_mesmo_estabelecimento_fkey
  FOREIGN KEY (estabelecimento_id, lote_importacao_id)
  REFERENCES public.lote_importacao(estabelecimento_id, id)
  ON DELETE RESTRICT;

ALTER TABLE public.movimentacao_estoque
  ADD CONSTRAINT movimentacao_lote_importacao_mesmo_estabelecimento_fkey
  FOREIGN KEY (estabelecimento_id, lote_importacao_id)
  REFERENCES public.lote_importacao(estabelecimento_id, id)
  ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_venda_lote_importacao
  ON public.venda (lote_importacao_id)
  WHERE lote_importacao_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_movimentacao_lote_importacao
  ON public.movimentacao_estoque (lote_importacao_id)
  WHERE lote_importacao_id IS NOT NULL;

-- ============================================================================
-- 2. Trigger de proteção e imutabilidade dos lotes confirmados
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_lote_importacao_proteger()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'Lotes de importação confirmados são registros de auditoria imutáveis.'
      USING ERRCODE = '42501';
  END IF;

  IF current_setting('app.mod004_import_tx', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Lotes de importação devem ser gravados exclusivamente por função transacional autorizada.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_lote_importacao_proteger
  BEFORE INSERT OR UPDATE OR DELETE ON public.lote_importacao
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_lote_importacao_proteger();

-- ============================================================================
-- 3. Segurança: Permissões e Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.lote_importacao ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.lote_importacao FROM PUBLIC, anon;
GRANT SELECT, INSERT ON public.lote_importacao TO authenticated;

CREATE POLICY lote_importacao_select_own
  ON public.lote_importacao FOR SELECT TO authenticated
  USING (estabelecimento_id = public.meu_estabelecimento_id());

CREATE POLICY lote_importacao_insert_own
  ON public.lote_importacao FOR INSERT TO authenticated
  WITH CHECK (estabelecimento_id = public.meu_estabelecimento_id());

-- ============================================================================
-- 4. Helper de revalidação de contrato do arquivo oficial no servidor
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fn_mod004_validar_contrato_arquivo(
  p_tipo_esperado TEXT,
  p_versao_modelo TEXT,
  p_nome_arquivo TEXT,
  p_metadados_arquivo JSONB
)
RETURNS VOID
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_nome TEXT;
  v_abas JSONB;
  v_cab JSONB;
BEGIN
  v_nome := btrim(COALESCE(p_nome_arquivo, ''));
  IF char_length(v_nome) = 0 OR lower(right(v_nome, 5)) <> '.xlsx' THEN
    RAISE EXCEPTION 'Somente arquivos no formato oficial .xlsx são aceitos.'
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_versao_modelo, '') <> '1.0.0' THEN
    RAISE EXCEPTION 'Versão do modelo incompatível ou ausente ("%"). Baixe o modelo oficial versão 1.0.0.',
      COALESCE(p_versao_modelo, 'ausente')
      USING ERRCODE = '22023';
  END IF;

  IF p_metadados_arquivo IS NULL OR jsonb_typeof(p_metadados_arquivo) <> 'object' THEN
    RAISE EXCEPTION 'Metadados estruturais do arquivo XLSX oficial são obrigatórios.'
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_metadados_arquivo->>'tipo_modelo', '') <> p_tipo_esperado THEN
    RAISE EXCEPTION 'O arquivo enviado não corresponde ao modelo oficial esperado (%).', p_tipo_esperado
      USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_metadados_arquivo->>'versao_modelo', '') <> '1.0.0' THEN
    RAISE EXCEPTION 'A aba INSTRUCOES não possui a versão oficial 1.0.0.'
      USING ERRCODE = '22023';
  END IF;

  v_abas := p_metadados_arquivo->'abas';
  v_cab := p_metadados_arquivo->'cabecalhos';

  IF v_abas IS NULL OR jsonb_typeof(v_abas) <> 'array' OR v_cab IS NULL OR jsonb_typeof(v_cab) <> 'object' THEN
    RAISE EXCEPTION 'Estrutura de abas e cabeçalhos do arquivo XLSX inválida.'
      USING ERRCODE = '22023';
  END IF;

  IF p_tipo_esperado = 'CATALOGO' THEN
    IF NOT (v_abas ?& ARRAY['INSTRUCOES', 'CATEGORIAS', 'PRODUTOS']) THEN
      RAISE EXCEPTION 'O modelo de catálogo exige as abas INSTRUCOES, CATEGORIAS e PRODUTOS.'
        USING ERRCODE = '22023';
    END IF;
    IF NOT (
      (v_cab->'CATEGORIAS') @> '["nome", "ativa"]'::jsonb
      AND (v_cab->'PRODUTOS') @> '["codigo_referencia", "nome", "categoria_nome", "unidade_medida", "preco_venda_atual", "custo_unitario_atual", "estoque_minimo", "ativo"]'::jsonb
    ) THEN
      RAISE EXCEPTION 'Cabeçalhos obrigatórios do modelo de catálogo ausentes ou alterados.'
        USING ERRCODE = '22023';
    END IF;
  ELSIF p_tipo_esperado = 'VENDAS_HISTORICAS' THEN
    IF NOT (v_abas ?& ARRAY['INSTRUCOES', 'VENDAS']) THEN
      RAISE EXCEPTION 'O modelo de vendas históricas exige as abas INSTRUCOES e VENDAS.'
        USING ERRCODE = '22023';
    END IF;
    IF NOT (
      (v_cab->'VENDAS') @> '["codigo_venda_externo", "data_hora", "situacao", "cancelada_em", "motivo_cancelamento", "codigo_item_externo", "produto_codigo_referencia", "quantidade", "preco_unitario_praticado", "desconto_total", "custo_unitario_no_momento"]'::jsonb
    ) THEN
      RAISE EXCEPTION 'Cabeçalhos obrigatórios do modelo de vendas históricas ausentes ou alterados.'
        USING ERRCODE = '22023';
    END IF;
  ELSIF p_tipo_esperado = 'POSICAO_ESTOQUE' THEN
    IF NOT (v_abas ?& ARRAY['INSTRUCOES', 'ESTOQUE']) THEN
      RAISE EXCEPTION 'O modelo de posição de estoque exige as abas INSTRUCOES e ESTOQUE.'
        USING ERRCODE = '22023';
    END IF;
    IF NOT (
      (v_cab->'ESTOQUE') @> '["codigo_referencia", "produto_nome", "unidade_medida", "quantidade_atual", "observacao"]'::jsonb
    ) THEN
      RAISE EXCEPTION 'Cabeçalhos obrigatórios do modelo de posição de estoque ausentes ou alterados.'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    RAISE EXCEPTION 'Tipo de modelo oficial inválido: %.', p_tipo_esperado
      USING ERRCODE = '22023';
  END IF;
END;
$$;

-- ============================================================================
-- 5. RPC Transacional 1: Importação atômica de Catálogo (CATEGORIAS + PRODUTOS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.importar_catalogo_lote(
  p_nome_arquivo TEXT,
  p_versao_modelo TEXT,
  p_metadados_arquivo JSONB,
  p_categorias JSONB,
  p_produtos JSONB
)
RETURNS public.lote_importacao
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_lote public.lote_importacao;
  v_qtd_nova INTEGER := 0;
  v_qtd_duplicada INTEGER := 0;
  v_cat RECORD;
  v_prod RECORD;
  v_cat_existente public.categoria;
  v_prod_existente public.produto;
  v_nome TEXT;
  v_nome_norm TEXT;
  v_codigo TEXT;
  v_cat_nome_norm TEXT;
  v_cat_id UUID;
  v_cat_ativa BOOLEAN;
  v_preco NUMERIC(14,2);
  v_custo NUMERIC(14,2);
  v_est_min NUMERIC(14,3);
  v_cat_existente_nome_norm TEXT;
  v_categorias_novas JSONB := '[]'::jsonb;
  v_produtos_novos JSONB := '[]'::jsonb;
  v_novas_cats_mapa JSONB := '{}'::jsonb;
  v_cats_arquivo JSONB := '{}'::jsonb;
  v_prods_arquivo JSONB := '{}'::jsonb;
  v_assinatura_prod JSONB;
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

  PERFORM public.fn_mod004_validar_contrato_arquivo(
    'CATALOGO',
    p_versao_modelo,
    p_nome_arquivo,
    p_metadados_arquivo
  );

  IF p_categorias IS NULL OR jsonb_typeof(p_categorias) <> 'array'
     OR p_produtos IS NULL OR jsonb_typeof(p_produtos) <> 'array' THEN
    RAISE EXCEPTION 'Os dados de categorias e produtos devem ser listas válidas.'
      USING ERRCODE = '22023';
  END IF;

  IF jsonb_array_length(p_categorias) = 0 AND jsonb_array_length(p_produtos) = 0 THEN
    RAISE EXCEPTION 'A planilha de catálogo não possui registros nas abas CATEGORIAS ou PRODUTOS.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mod004:' || v_estabelecimento_id::text));

  -- 1) Validação e classificação das categorias
  FOR v_cat IN
    SELECT
      r.linha,
      r.nome,
      r.ativa
    FROM jsonb_to_recordset(p_categorias) AS r(
      linha INTEGER,
      nome TEXT,
      ativa BOOLEAN
    )
    ORDER BY COALESCE(r.linha, 0) ASC
  LOOP
    v_nome := regexp_replace(btrim(COALESCE(v_cat.nome, '')), '\s+', ' ', 'g');
    v_nome_norm := public.fn_normalizar_nome_categoria(v_nome);

    IF char_length(v_nome) < 2 OR char_length(v_nome) > 100 THEN
      RAISE EXCEPTION 'Aba CATEGORIAS, linha %: nome da categoria deve ter entre 2 e 100 caracteres.',
        COALESCE(v_cat.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    IF v_cat.ativa IS NULL THEN
      RAISE EXCEPTION 'Aba CATEGORIAS, linha %: campo "ativa" é obrigatório.', COALESCE(v_cat.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    -- Verifica duplicidade / conflito no próprio arquivo
    IF v_cats_arquivo ? v_nome_norm THEN
      IF (v_cats_arquivo->v_nome_norm->>'ativa')::boolean IS DISTINCT FROM v_cat.ativa THEN
        RAISE EXCEPTION 'Conflito na aba CATEGORIAS, linha %: categoria "%" repetida no arquivo com estado diferente.',
          COALESCE(v_cat.linha, 0), v_nome
          USING ERRCODE = '22023';
      END IF;
      v_qtd_duplicada := v_qtd_duplicada + 1;
      CONTINUE;
    END IF;

    v_cats_arquivo := v_cats_arquivo || jsonb_build_object(
      v_nome_norm,
      jsonb_build_object('nome', v_nome, 'ativa', v_cat.ativa)
    );

    SELECT c.*
    INTO v_cat_existente
    FROM public.categoria c
    WHERE c.estabelecimento_id = v_estabelecimento_id
      AND c.nome_normalizado = v_nome_norm;

    IF FOUND THEN
      IF v_cat_existente.ativa IS DISTINCT FROM v_cat.ativa THEN
        RAISE EXCEPTION 'Conflito na aba CATEGORIAS, linha %: categoria "%" já existe com estado diferente e não pode ser sobrescrita silenciosamente.',
          COALESCE(v_cat.linha, 0), v_nome
          USING ERRCODE = '22023';
      END IF;
      v_qtd_duplicada := v_qtd_duplicada + 1;
    ELSE
      v_qtd_nova := v_qtd_nova + 1;
      v_novas_cats_mapa := v_novas_cats_mapa || jsonb_build_object(
        v_nome_norm,
        jsonb_build_object('nome', v_nome, 'ativa', v_cat.ativa)
      );
      v_categorias_novas := v_categorias_novas || jsonb_build_array(
        jsonb_build_object('nome', v_nome, 'nome_normalizado', v_nome_norm, 'ativa', v_cat.ativa)
      );
    END IF;
  END LOOP;

  -- 2) Validação e classificação dos produtos
  FOR v_prod IN
    SELECT
      r.linha,
      r.codigo_referencia,
      r.nome,
      r.categoria_nome,
      r.unidade_medida,
      r.preco_venda_atual,
      r.custo_unitario_atual,
      r.estoque_minimo,
      r.ativo
    FROM jsonb_to_recordset(p_produtos) AS r(
      linha INTEGER,
      codigo_referencia TEXT,
      nome TEXT,
      categoria_nome TEXT,
      unidade_medida TEXT,
      preco_venda_atual NUMERIC,
      custo_unitario_atual NUMERIC,
      estoque_minimo NUMERIC,
      ativo BOOLEAN
    )
    ORDER BY COALESCE(r.linha, 0) ASC
  LOOP
    v_codigo := upper(btrim(COALESCE(v_prod.codigo_referencia, '')));
    IF v_codigo !~ '^[A-Z0-9][A-Z0-9_-]{1,39}$' THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: código de referência "%" inválido (use 2 a 40 caracteres A-Z, 0-9, _ ou -).',
        COALESCE(v_prod.linha, 0), v_codigo
        USING ERRCODE = '22023';
    END IF;

    v_nome := regexp_replace(btrim(COALESCE(v_prod.nome, '')), '\s+', ' ', 'g');
    IF char_length(v_nome) < 2 OR char_length(v_nome) > 120 THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: nome do produto deve ter entre 2 e 120 caracteres.',
        COALESCE(v_prod.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    IF COALESCE(v_prod.unidade_medida, '') NOT IN ('un', 'kg', 'g', 'L', 'mL', 'm') THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: unidade de medida "%" inválida.',
        COALESCE(v_prod.linha, 0), COALESCE(v_prod.unidade_medida, '')
        USING ERRCODE = '22023';
    END IF;

    IF v_prod.preco_venda_atual IS NULL OR v_prod.preco_venda_atual < 0
       OR v_prod.preco_venda_atual <> round(v_prod.preco_venda_atual, 2) THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: preço de venda inválido (deve ser >= 0 com até 2 casas decimais).',
        COALESCE(v_prod.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_preco := v_prod.preco_venda_atual::numeric(14,2);

    IF v_prod.custo_unitario_atual IS NOT NULL THEN
      IF v_prod.custo_unitario_atual < 0
         OR v_prod.custo_unitario_atual <> round(v_prod.custo_unitario_atual, 2) THEN
        RAISE EXCEPTION 'Aba PRODUTOS, linha %: custo unitário inválido (deve ser >= 0 com até 2 casas decimais).',
          COALESCE(v_prod.linha, 0)
          USING ERRCODE = '22023';
      END IF;
      v_custo := v_prod.custo_unitario_atual::numeric(14,2);
    ELSE
      v_custo := NULL;
    END IF;

    IF v_prod.estoque_minimo IS NULL OR v_prod.estoque_minimo < 0
       OR v_prod.estoque_minimo <> round(v_prod.estoque_minimo, 3) THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: estoque mínimo inválido (deve ser >= 0 com até 3 casas decimais).',
        COALESCE(v_prod.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_est_min := v_prod.estoque_minimo::numeric(14,3);

    IF v_prod.unidade_medida = 'un' AND v_est_min <> trunc(v_est_min) THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: produto em "un" exige estoque mínimo inteiro.',
        COALESCE(v_prod.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    IF v_prod.ativo IS NULL THEN
      RAISE EXCEPTION 'Aba PRODUTOS, linha %: campo "ativo" é obrigatório.', COALESCE(v_prod.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    v_cat_nome_norm := NULLIF(public.fn_normalizar_nome_categoria(v_prod.categoria_nome), '');
    v_cat_ativa := true;

    IF v_cat_nome_norm IS NOT NULL THEN
      SELECT c.id, c.ativa
      INTO v_cat_id, v_cat_ativa
      FROM public.categoria c
      WHERE c.estabelecimento_id = v_estabelecimento_id
        AND c.nome_normalizado = v_cat_nome_norm;

      IF NOT FOUND THEN
        IF v_novas_cats_mapa ? v_cat_nome_norm THEN
          v_cat_ativa := (v_novas_cats_mapa->v_cat_nome_norm->>'ativa')::boolean;
        ELSE
          RAISE EXCEPTION 'Aba PRODUTOS, linha %: categoria "%" não existe no cadastro nem na aba CATEGORIAS.',
            COALESCE(v_prod.linha, 0), btrim(v_prod.categoria_nome)
            USING ERRCODE = '22023';
        END IF;
      END IF;
    END IF;

    v_assinatura_prod := jsonb_build_object(
      'nome', v_nome,
      'categoria_nome_norm', v_cat_nome_norm,
      'unidade_medida', v_prod.unidade_medida,
      'preco_venda_atual', v_preco,
      'custo_unitario_atual', v_custo,
      'estoque_minimo', v_est_min,
      'ativo', v_prod.ativo
    );

    IF v_prods_arquivo ? v_codigo THEN
      IF (v_prods_arquivo->v_codigo) IS DISTINCT FROM v_assinatura_prod THEN
        RAISE EXCEPTION 'Conflito na aba PRODUTOS, linha %: código "%" repetido no arquivo com conteúdo diferente.',
          COALESCE(v_prod.linha, 0), v_codigo
          USING ERRCODE = '22023';
      END IF;
      v_qtd_duplicada := v_qtd_duplicada + 1;
      CONTINUE;
    END IF;
    v_prods_arquivo := v_prods_arquivo || jsonb_build_object(v_codigo, v_assinatura_prod);

    SELECT p.*
    INTO v_prod_existente
    FROM public.produto p
    WHERE p.estabelecimento_id = v_estabelecimento_id
      AND p.codigo_referencia = v_codigo;

    IF FOUND THEN
      v_cat_existente_nome_norm := NULL;
      IF v_prod_existente.categoria_id IS NOT NULL THEN
        SELECT c.nome_normalizado
        INTO v_cat_existente_nome_norm
        FROM public.categoria c
        WHERE c.id = v_prod_existente.categoria_id
          AND c.estabelecimento_id = v_estabelecimento_id;
      END IF;

      IF v_prod_existente.nome = v_nome
         AND v_cat_existente_nome_norm IS NOT DISTINCT FROM v_cat_nome_norm
         AND v_prod_existente.unidade_medida = v_prod.unidade_medida
         AND v_prod_existente.preco_venda_atual = v_preco
         AND v_prod_existente.custo_unitario_atual IS NOT DISTINCT FROM v_custo
         AND v_prod_existente.estoque_minimo = v_est_min
         AND v_prod_existente.ativo = v_prod.ativo THEN
        v_qtd_duplicada := v_qtd_duplicada + 1;
      ELSE
        RAISE EXCEPTION 'Conflito na aba PRODUTOS, linha %: código "%" já existe no estabelecimento com dados diferentes e não será sobrescrito.',
          COALESCE(v_prod.linha, 0), v_codigo
          USING ERRCODE = '22023';
      END IF;
    ELSE
      IF v_cat_nome_norm IS NOT NULL AND NOT v_cat_ativa THEN
        RAISE EXCEPTION 'Aba PRODUTOS, linha %: categoria "%" está inativa e não pode ser vinculada a produto novo.',
          COALESCE(v_prod.linha, 0), btrim(v_prod.categoria_nome)
          USING ERRCODE = '22023';
      END IF;

      v_qtd_nova := v_qtd_nova + 1;
      v_produtos_novos := v_produtos_novos || jsonb_build_array(
        jsonb_build_object(
          'codigo_referencia', v_codigo,
          'nome', v_nome,
          'categoria_nome_norm', v_cat_nome_norm,
          'unidade_medida', v_prod.unidade_medida,
          'preco_venda_atual', v_preco,
          'custo_unitario_atual', v_custo,
          'estoque_minimo', v_est_min,
          'ativo', v_prod.ativo
        )
      );
    END IF;
  END LOOP;

  -- 3) Persistência atômica: lote + categorias novas + produtos novos (estoque_atual = 0)
  PERFORM set_config('app.mod004_import_tx', 'true', true);

  INSERT INTO public.lote_importacao (
    estabelecimento_id,
    tipo_dados,
    nome_arquivo,
    versao_modelo,
    situacao,
    quantidade_nova,
    quantidade_duplicada,
    quantidade_rejeitada
  )
  VALUES (
    v_estabelecimento_id,
    'CATALOGO',
    btrim(p_nome_arquivo),
    '1.0.0',
    'CONFIRMED',
    v_qtd_nova,
    v_qtd_duplicada,
    0
  )
  RETURNING * INTO v_lote;

  FOR v_cat IN
    SELECT x.nome, x.ativa
    FROM jsonb_to_recordset(v_categorias_novas) AS x(nome TEXT, ativa BOOLEAN)
  LOOP
    INSERT INTO public.categoria (estabelecimento_id, nome, nome_normalizado, ativa)
    VALUES (
      v_estabelecimento_id,
      v_cat.nome,
      public.fn_normalizar_nome_categoria(v_cat.nome),
      v_cat.ativa
    );
  END LOOP;

  FOR v_prod IN
    SELECT
      x.codigo_referencia,
      x.nome,
      x.categoria_nome_norm,
      x.unidade_medida,
      x.preco_venda_atual,
      x.custo_unitario_atual,
      x.estoque_minimo,
      x.ativo
    FROM jsonb_to_recordset(v_produtos_novos) AS x(
      codigo_referencia VARCHAR(40),
      nome VARCHAR(120),
      categoria_nome_norm TEXT,
      unidade_medida VARCHAR(4),
      preco_venda_atual NUMERIC(14,2),
      custo_unitario_atual NUMERIC(14,2),
      estoque_minimo NUMERIC(14,3),
      ativo BOOLEAN
    )
  LOOP
    v_cat_id := NULL;
    IF v_prod.categoria_nome_norm IS NOT NULL THEN
      SELECT c.id
      INTO v_cat_id
      FROM public.categoria c
      WHERE c.estabelecimento_id = v_estabelecimento_id
        AND c.nome_normalizado = v_prod.categoria_nome_norm;
    END IF;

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
      v_cat_id,
      v_prod.codigo_referencia,
      v_prod.nome,
      v_prod.unidade_medida,
      v_prod.preco_venda_atual,
      v_prod.custo_unitario_atual,
      0,
      v_prod.estoque_minimo,
      v_prod.ativo
    );
  END LOOP;

  RETURN v_lote;
END;
$$;

-- ============================================================================
-- 6. RPC Transacional 2: Importação atômica de Vendas Históricas (sem alterar estoque)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.importar_vendas_historicas_lote(
  p_nome_arquivo TEXT,
  p_versao_modelo TEXT,
  p_metadados_arquivo JSONB,
  p_periodo_inicio DATE,
  p_periodo_fim DATE,
  p_historico_completo BOOLEAN,
  p_linhas JSONB
)
RETURNS public.lote_importacao
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_lote public.lote_importacao;
  v_hoje_local DATE;
  v_qtd_nova INTEGER := 0;
  v_qtd_duplicada INTEGER := 0;
  v_linha RECORD;
  v_prod public.produto;
  v_venda_existente public.venda;
  v_cod_venda TEXT;
  v_cod_item TEXT;
  v_cod_prod TEXT;
  v_situacao TEXT;
  v_data_hora TIMESTAMPTZ;
  v_data_local DATE;
  v_cancelada_em TIMESTAMPTZ;
  v_motivo TEXT;
  v_qtd NUMERIC(14,3);
  v_preco NUMERIC(14,2);
  v_desconto NUMERIC(14,2);
  v_custo NUMERIC(14,2);
  v_bruto NUMERIC(14,2);
  v_subtotal NUMERIC(14,2);
  v_vendas_arquivo JSONB := '{}'::jsonb;
  v_venda_obj JSONB;
  v_itens_obj JSONB;
  v_item_novo JSONB;
  v_item_existente_arq JSONB;
  v_cab_arquivo JSONB;
  v_venda_key TEXT;
  v_vendas_novas JSONB := '[]'::jsonb;
  v_itens_canonicos JSONB;
  v_assinatura_nova JSONB;
  v_assinatura_existente JSONB;
  v_itens_db JSONB;
  v_total_venda NUMERIC(14,2);
  v_nova_venda_id UUID;
  v_vrec RECORD;
  v_irec RECORD;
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

  PERFORM public.fn_mod004_validar_contrato_arquivo(
    'VENDAS_HISTORICAS',
    p_versao_modelo,
    p_nome_arquivo,
    p_metadados_arquivo
  );

  IF p_periodo_inicio IS NULL OR p_periodo_fim IS NULL OR p_historico_completo IS NULL THEN
    RAISE EXCEPTION 'Informe o período coberto (início e fim) e a declaração de completude do histórico.'
      USING ERRCODE = '22023';
  END IF;

  IF p_periodo_inicio > p_periodo_fim THEN
    RAISE EXCEPTION 'A data inicial do período coberto não pode ser posterior à data final.'
      USING ERRCODE = '22023';
  END IF;

  v_hoje_local := (now() AT TIME ZONE 'America/Fortaleza')::date;
  IF p_periodo_fim > v_hoje_local THEN
    RAISE EXCEPTION 'O período coberto por vendas históricas não pode terminar em data futura.'
      USING ERRCODE = '22023';
  END IF;

  IF p_linhas IS NULL OR jsonb_typeof(p_linhas) <> 'array' OR jsonb_array_length(p_linhas) = 0 THEN
    RAISE EXCEPTION 'A aba VENDAS não possui linhas de itens para importar.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mod004:' || v_estabelecimento_id::text));

  -- 1) Validação de todas as linhas e agrupamento transacional por codigo_venda_externo
  FOR v_linha IN
    SELECT
      r.linha,
      r.codigo_venda_externo,
      r.data_hora,
      r.situacao,
      r.cancelada_em,
      r.motivo_cancelamento,
      r.codigo_item_externo,
      r.produto_codigo_referencia,
      r.quantidade,
      r.preco_unitario_praticado,
      r.desconto_total,
      r.custo_unitario_no_momento
    FROM jsonb_to_recordset(p_linhas) AS r(
      linha INTEGER,
      codigo_venda_externo TEXT,
      data_hora TIMESTAMPTZ,
      situacao TEXT,
      cancelada_em TIMESTAMPTZ,
      motivo_cancelamento TEXT,
      codigo_item_externo TEXT,
      produto_codigo_referencia TEXT,
      quantidade NUMERIC,
      preco_unitario_praticado NUMERIC,
      desconto_total NUMERIC,
      custo_unitario_no_momento NUMERIC
    )
    ORDER BY COALESCE(r.linha, 0) ASC
  LOOP
    v_cod_venda := btrim(COALESCE(v_linha.codigo_venda_externo, ''));
    IF char_length(v_cod_venda) < 1 OR char_length(v_cod_venda) > 80 THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: codigo_venda_externo obrigatório (1 a 80 caracteres).',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    v_cod_item := btrim(COALESCE(v_linha.codigo_item_externo, ''));
    IF char_length(v_cod_item) < 1 OR char_length(v_cod_item) > 80 THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: codigo_item_externo obrigatório (1 a 80 caracteres).',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    IF v_linha.data_hora IS NULL THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: data_hora inválida ou ausente.', COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    v_data_hora := v_linha.data_hora;
    IF v_data_hora > now() + INTERVAL '15 minutes' THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: a data/hora da venda não pode estar no futuro.',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    v_data_local := (v_data_hora AT TIME ZONE 'America/Fortaleza')::date;
    IF v_data_local < p_periodo_inicio OR v_data_local > p_periodo_fim THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: a data da venda (%) está fora do período coberto declarado (% a %).',
        COALESCE(v_linha.linha, 0), v_data_local, p_periodo_inicio, p_periodo_fim
        USING ERRCODE = '22023';
    END IF;

    v_situacao := upper(btrim(COALESCE(v_linha.situacao, '')));
    IF v_situacao NOT IN ('COMPLETED', 'CANCELLED') THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: situacao deve ser COMPLETED ou CANCELLED.',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    v_motivo := NULLIF(regexp_replace(btrim(COALESCE(v_linha.motivo_cancelamento, '')), '\s+', ' ', 'g'), '');
    v_cancelada_em := v_linha.cancelada_em;

    IF v_situacao = 'CANCELLED' THEN
      IF v_cancelada_em IS NULL THEN
        RAISE EXCEPTION 'Aba VENDAS, linha %: venda CANCELLED exige cancelada_em.',
          COALESCE(v_linha.linha, 0)
          USING ERRCODE = '22023';
      END IF;
      IF v_cancelada_em < v_data_hora THEN
        RAISE EXCEPTION 'Aba VENDAS, linha %: cancelada_em não pode ser anterior a data_hora da venda.',
          COALESCE(v_linha.linha, 0)
          USING ERRCODE = '22023';
      END IF;
      IF v_motivo IS NULL OR char_length(v_motivo) < 3 THEN
        RAISE EXCEPTION 'Aba VENDAS, linha %: venda CANCELLED exige motivo_cancelamento com pelo menos 3 caracteres.',
          COALESCE(v_linha.linha, 0)
          USING ERRCODE = '22023';
      END IF;
    ELSE
      IF v_cancelada_em IS NOT NULL OR v_motivo IS NOT NULL THEN
        RAISE EXCEPTION 'Aba VENDAS, linha %: venda COMPLETED não deve informar cancelada_em nem motivo_cancelamento.',
          COALESCE(v_linha.linha, 0)
          USING ERRCODE = '22023';
      END IF;
    END IF;

    v_cod_prod := upper(btrim(COALESCE(v_linha.produto_codigo_referencia, '')));
    SELECT p.*
    INTO v_prod
    FROM public.produto p
    WHERE p.estabelecimento_id = v_estabelecimento_id
      AND p.codigo_referencia = v_cod_prod;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: produto com código "%" não está cadastrado no estabelecimento.',
        COALESCE(v_linha.linha, 0), v_cod_prod
        USING ERRCODE = '22023';
    END IF;

    IF v_linha.quantidade IS NULL OR v_linha.quantidade <= 0
       OR v_linha.quantidade <> round(v_linha.quantidade, 3) THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: quantidade inválida (deve ser > 0 com até 3 casas decimais).',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_qtd := v_linha.quantidade::numeric(14,3);

    IF v_prod.unidade_medida = 'un' AND v_qtd <> trunc(v_qtd) THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: produto "%" (%) possui unidade "un" e exige quantidade inteira.',
        COALESCE(v_linha.linha, 0), v_prod.nome, v_prod.codigo_referencia
        USING ERRCODE = '22023';
    END IF;

    IF v_linha.preco_unitario_praticado IS NULL OR v_linha.preco_unitario_praticado < 0
       OR v_linha.preco_unitario_praticado <> round(v_linha.preco_unitario_praticado, 2) THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: preco_unitario_praticado inválido.',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_preco := v_linha.preco_unitario_praticado::numeric(14,2);

    IF COALESCE(v_linha.desconto_total, 0) < 0
       OR COALESCE(v_linha.desconto_total, 0) <> round(COALESCE(v_linha.desconto_total, 0), 2) THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: desconto_total inválido.',
        COALESCE(v_linha.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_desconto := COALESCE(v_linha.desconto_total, 0)::numeric(14,2);

    v_bruto := round(v_qtd * v_preco, 2);
    IF v_desconto > v_bruto THEN
      RAISE EXCEPTION 'Aba VENDAS, linha %: desconto_total (% BRL) excede o valor bruto do item (% BRL).',
        COALESCE(v_linha.linha, 0), v_desconto, v_bruto
        USING ERRCODE = '22023';
    END IF;

    IF v_linha.custo_unitario_no_momento IS NOT NULL THEN
      IF v_linha.custo_unitario_no_momento < 0
         OR v_linha.custo_unitario_no_momento <> round(v_linha.custo_unitario_no_momento, 2) THEN
        RAISE EXCEPTION 'Aba VENDAS, linha %: custo_unitario_no_momento inválido.',
          COALESCE(v_linha.linha, 0)
          USING ERRCODE = '22023';
      END IF;
      v_custo := v_linha.custo_unitario_no_momento::numeric(14,2);
    ELSE
      v_custo := NULL;
    END IF;

    v_subtotal := round(v_qtd * v_preco - v_desconto, 2);
    IF v_subtotal < 0 THEN
      v_subtotal := 0;
    END IF;

    v_cab_arquivo := jsonb_build_object(
      'data_hora_seg', to_char(date_trunc('second', v_data_hora) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'situacao', v_situacao,
      'cancelada_em_seg', CASE
        WHEN v_cancelada_em IS NULL THEN NULL
        ELSE to_char(date_trunc('second', v_cancelada_em) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
      END,
      'motivo_cancelamento', v_motivo
    );

    v_item_novo := jsonb_build_object(
      'codigo_item_externo', v_cod_item,
      'produto_id', v_prod.id,
      'quantidade', v_qtd,
      'preco_unitario_praticado', v_preco,
      'desconto_total', v_desconto,
      'custo_unitario_no_momento', v_custo,
      'subtotal', v_subtotal
    );

    IF NOT (v_vendas_arquivo ? v_cod_venda) THEN
      v_vendas_arquivo := v_vendas_arquivo || jsonb_build_object(
        v_cod_venda,
        jsonb_build_object(
          'cabecalho', v_cab_arquivo,
          'data_hora', v_data_hora,
          'situacao', v_situacao,
          'cancelada_em', v_cancelada_em,
          'motivo_cancelamento', v_motivo,
          'itens', jsonb_build_object(v_cod_item, v_item_novo)
        )
      );
    ELSE
      v_venda_obj := v_vendas_arquivo->v_cod_venda;
      IF (v_venda_obj->'cabecalho') IS DISTINCT FROM v_cab_arquivo THEN
        RAISE EXCEPTION 'Conflito na aba VENDAS, linha %: linhas da mesma venda "%" divergem em data_hora, situacao ou cancelamento.',
          COALESCE(v_linha.linha, 0), v_cod_venda
          USING ERRCODE = '22023';
      END IF;

      v_itens_obj := v_venda_obj->'itens';
      IF v_itens_obj ? v_cod_item THEN
        v_item_existente_arq := v_itens_obj->v_cod_item;
        IF v_item_existente_arq IS DISTINCT FROM v_item_novo THEN
          RAISE EXCEPTION 'Conflito na aba VENDAS, linha %: codigo_item_externo "%" repetido na venda "%" com conteúdo diferente.',
            COALESCE(v_linha.linha, 0), v_cod_item, v_cod_venda
            USING ERRCODE = '22023';
        END IF;
        -- Repetição idêntica do mesmo item no arquivo é ignorada
        CONTINUE;
      END IF;

      v_itens_obj := v_itens_obj || jsonb_build_object(v_cod_item, v_item_novo);
      v_venda_obj := jsonb_set(v_venda_obj, '{itens}', v_itens_obj);
      v_vendas_arquivo := jsonb_set(v_vendas_arquivo, ARRAY[v_cod_venda], v_venda_obj);
    END IF;
  END LOOP;

  -- 2) Confronto de cada venda agrupada contra a base existente (idempotência vs conflito)
  FOR v_venda_key, v_venda_obj IN
    SELECT kv.key, kv.value
    FROM jsonb_each(v_vendas_arquivo) AS kv(key, value)
    ORDER BY kv.key ASC
  LOOP
    SELECT jsonb_agg(item_val ORDER BY item_key ASC), COALESCE(SUM((item_val->>'subtotal')::numeric), 0)
    INTO v_itens_canonicos, v_total_venda
    FROM jsonb_each(v_venda_obj->'itens') AS ikv(item_key, item_val);

    v_assinatura_nova := jsonb_build_object(
      'cabecalho', v_venda_obj->'cabecalho',
      'valor_total', round(v_total_venda, 2),
      'itens', v_itens_canonicos
    );

    -- Localiza por codigo_externo (IMPORT) ou por id interno exportado de venda MANUAL
    SELECT v.*
    INTO v_venda_existente
    FROM public.venda v
    WHERE v.estabelecimento_id = v_estabelecimento_id
      AND (
        v.codigo_externo = v_venda_key
        OR (
          v.codigo_externo IS NULL
          AND v_venda_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          AND v.id = v_venda_key::uuid
        )
      )
    LIMIT 1;

    IF FOUND THEN
      SELECT jsonb_agg(
        jsonb_build_object(
          'codigo_item_externo', COALESCE(iv.codigo_item_externo, iv.id::text),
          'produto_id', iv.produto_id,
          'quantidade', iv.quantidade,
          'preco_unitario_praticado', iv.preco_unitario_praticado,
          'desconto_total', iv.desconto_total,
          'custo_unitario_no_momento', iv.custo_unitario_no_momento,
          'subtotal', iv.subtotal
        )
        ORDER BY COALESCE(iv.codigo_item_externo, iv.id::text) ASC
      )
      INTO v_itens_db
      FROM public.item_venda iv
      WHERE iv.venda_id = v_venda_existente.id
        AND iv.estabelecimento_id = v_estabelecimento_id;

      v_assinatura_existente := jsonb_build_object(
        'cabecalho', jsonb_build_object(
          'data_hora_seg', to_char(date_trunc('second', v_venda_existente.data_hora) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
          'situacao', v_venda_existente.situacao,
          'cancelada_em_seg', CASE
            WHEN v_venda_existente.cancelada_em IS NULL THEN NULL
            ELSE to_char(date_trunc('second', v_venda_existente.cancelada_em) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
          END,
          'motivo_cancelamento', v_venda_existente.motivo_cancelamento
        ),
        'valor_total', v_venda_existente.valor_total,
        'itens', COALESCE(v_itens_db, '[]'::jsonb)
      );

      IF v_assinatura_nova IS DISTINCT FROM v_assinatura_existente THEN
        RAISE EXCEPTION 'Conflito na venda "%": esta transação já existe no estabelecimento com dados ou itens diferentes e não pode ser sobrescrita.',
          v_venda_key
          USING ERRCODE = '22023';
      END IF;

      v_qtd_duplicada := v_qtd_duplicada + 1;
    ELSE
      v_qtd_nova := v_qtd_nova + 1;
      v_vendas_novas := v_vendas_novas || jsonb_build_array(
        jsonb_build_object(
          'codigo_externo', v_venda_key,
          'hash_conteudo', md5(v_assinatura_nova::text),
          'data_hora', (v_venda_obj->>'data_hora')::timestamptz,
          'situacao', v_venda_obj->>'situacao',
          'valor_total', round(v_total_venda, 2),
          'cancelada_em', NULLIF(v_venda_obj->>'cancelada_em', '')::timestamptz,
          'motivo_cancelamento', v_venda_obj->'cabecalho'->>'motivo_cancelamento',
          'itens', v_itens_canonicos
        )
      );
    END IF;
  END LOOP;

  -- 3) Persistência atômica: lote + vendas IMPORT + itens (sem baixa ou retorno no estoque!)
  PERFORM set_config('app.mod004_import_tx', 'true', true);
  PERFORM set_config('app.mod003_sale_tx', 'true', true);

  INSERT INTO public.lote_importacao (
    estabelecimento_id,
    tipo_dados,
    nome_arquivo,
    versao_modelo,
    situacao,
    quantidade_nova,
    quantidade_duplicada,
    quantidade_rejeitada,
    periodo_coberto_inicio,
    periodo_coberto_fim,
    historico_completo
  )
  VALUES (
    v_estabelecimento_id,
    'VENDAS_HISTORICAS',
    btrim(p_nome_arquivo),
    '1.0.0',
    'CONFIRMED',
    v_qtd_nova,
    v_qtd_duplicada,
    0,
    p_periodo_inicio,
    p_periodo_fim,
    p_historico_completo
  )
  RETURNING * INTO v_lote;

  FOR v_vrec IN
    SELECT
      x.codigo_externo,
      x.hash_conteudo,
      x.data_hora,
      x.situacao,
      x.valor_total,
      x.cancelada_em,
      x.motivo_cancelamento,
      x.itens
    FROM jsonb_to_recordset(v_vendas_novas) AS x(
      codigo_externo VARCHAR(80),
      hash_conteudo VARCHAR(128),
      data_hora TIMESTAMPTZ,
      situacao VARCHAR(20),
      valor_total NUMERIC(14,2),
      cancelada_em TIMESTAMPTZ,
      motivo_cancelamento TEXT,
      itens JSONB
    )
  LOOP
    INSERT INTO public.venda (
      estabelecimento_id,
      lote_importacao_id,
      codigo_externo,
      hash_conteudo_importado,
      data_hora,
      origem,
      situacao,
      valor_total,
      cancelada_em,
      motivo_cancelamento
    )
    VALUES (
      v_estabelecimento_id,
      v_lote.id,
      v_vrec.codigo_externo,
      v_vrec.hash_conteudo,
      v_vrec.data_hora,
      'IMPORT',
      v_vrec.situacao,
      v_vrec.valor_total,
      v_vrec.cancelada_em,
      v_vrec.motivo_cancelamento
    )
    RETURNING id INTO v_nova_venda_id;

    FOR v_irec IN
      SELECT
        i.codigo_item_externo,
        i.produto_id,
        i.quantidade,
        i.preco_unitario_praticado,
        i.desconto_total,
        i.custo_unitario_no_momento,
        i.subtotal
      FROM jsonb_to_recordset(v_vrec.itens) AS i(
        codigo_item_externo VARCHAR(80),
        produto_id UUID,
        quantidade NUMERIC(14,3),
        preco_unitario_praticado NUMERIC(14,2),
        desconto_total NUMERIC(14,2),
        custo_unitario_no_momento NUMERIC(14,2),
        subtotal NUMERIC(14,2)
      )
    LOOP
      INSERT INTO public.item_venda (
        estabelecimento_id,
        venda_id,
        produto_id,
        codigo_item_externo,
        quantidade,
        preco_unitario_praticado,
        desconto_total,
        custo_unitario_no_momento,
        subtotal
      )
      VALUES (
        v_estabelecimento_id,
        v_nova_venda_id,
        v_irec.produto_id,
        v_irec.codigo_item_externo,
        v_irec.quantidade,
        v_irec.preco_unitario_praticado,
        v_irec.desconto_total,
        v_irec.custo_unitario_no_momento,
        v_irec.subtotal
      );
    END LOOP;
  END LOOP;

  RETURN v_lote;
END;
$$;

-- ============================================================================
-- 7. RPC Transacional 3: Importação atômica de Posição Inicial de Estoque
-- ============================================================================
CREATE OR REPLACE FUNCTION public.importar_posicao_estoque_lote(
  p_nome_arquivo TEXT,
  p_versao_modelo TEXT,
  p_metadados_arquivo JSONB,
  p_posicoes JSONB
)
RETURNS public.lote_importacao
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_lote public.lote_importacao;
  v_qtd_nova INTEGER := 0;
  v_qtd_duplicada INTEGER := 0;
  v_rec RECORD;
  v_prod public.produto;
  v_cod TEXT;
  v_unidade_inf TEXT;
  v_qtd NUMERIC(14,3);
  v_obs TEXT;
  v_tem_movs BOOLEAN;
  v_mapa_arquivo JSONB := '{}'::jsonb;
  v_aberturas JSONB := '[]'::jsonb;
  v_abr RECORD;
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

  PERFORM public.fn_mod004_validar_contrato_arquivo(
    'POSICAO_ESTOQUE',
    p_versao_modelo,
    p_nome_arquivo,
    p_metadados_arquivo
  );

  IF p_posicoes IS NULL OR jsonb_typeof(p_posicoes) <> 'array' OR jsonb_array_length(p_posicoes) = 0 THEN
    RAISE EXCEPTION 'A aba ESTOQUE não possui linhas de posição de estoque para importar.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('mod004:' || v_estabelecimento_id::text));

  FOR v_rec IN
    SELECT
      r.linha,
      r.codigo_referencia,
      r.unidade_medida,
      r.quantidade_atual,
      r.observacao
    FROM jsonb_to_recordset(p_posicoes) AS r(
      linha INTEGER,
      codigo_referencia TEXT,
      unidade_medida TEXT,
      quantidade_atual NUMERIC,
      observacao TEXT
    )
    ORDER BY upper(btrim(COALESCE(r.codigo_referencia, ''))) ASC, COALESCE(r.linha, 0) ASC
  LOOP
    v_cod := upper(btrim(COALESCE(v_rec.codigo_referencia, '')));
    IF v_cod = '' THEN
      RAISE EXCEPTION 'Aba ESTOQUE, linha %: codigo_referencia obrigatório.', COALESCE(v_rec.linha, 0)
        USING ERRCODE = '22023';
    END IF;

    IF v_rec.quantidade_atual IS NULL OR v_rec.quantidade_atual < 0
       OR v_rec.quantidade_atual <> round(v_rec.quantidade_atual, 3) THEN
      RAISE EXCEPTION 'Aba ESTOQUE, linha %: quantidade_atual inválida (deve ser >= 0 com até 3 casas decimais).',
        COALESCE(v_rec.linha, 0)
        USING ERRCODE = '22023';
    END IF;
    v_qtd := v_rec.quantidade_atual::numeric(14,3);
    v_obs := NULLIF(btrim(COALESCE(v_rec.observacao, '')), '');

    -- Verifica duplicidade / conflito dentro do arquivo
    IF v_mapa_arquivo ? v_cod THEN
      IF (v_mapa_arquivo->v_cod)::numeric(14,3) IS DISTINCT FROM v_qtd THEN
        RAISE EXCEPTION 'Conflito na aba ESTOQUE, linha %: produto "%" repetido no arquivo com quantidades divergentes.',
          COALESCE(v_rec.linha, 0), v_cod
          USING ERRCODE = '22023';
      END IF;
      v_qtd_duplicada := v_qtd_duplicada + 1;
      CONTINUE;
    END IF;
    v_mapa_arquivo := v_mapa_arquivo || jsonb_build_object(v_cod, v_qtd);

    SELECT p.*
    INTO v_prod
    FROM public.produto p
    WHERE p.estabelecimento_id = v_estabelecimento_id
      AND p.codigo_referencia = v_cod
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Aba ESTOQUE, linha %: produto com código "%" não encontrado no estabelecimento.',
        COALESCE(v_rec.linha, 0), v_cod
        USING ERRCODE = '22023';
    END IF;

    v_unidade_inf := NULLIF(btrim(COALESCE(v_rec.unidade_medida, '')), '');
    IF v_unidade_inf IS NOT NULL AND v_unidade_inf <> v_prod.unidade_medida THEN
      RAISE EXCEPTION 'Aba ESTOQUE, linha %: unidade "%" diverge da unidade cadastrada ("%") para o produto "%".',
        COALESCE(v_rec.linha, 0), v_unidade_inf, v_prod.unidade_medida, v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    IF v_prod.unidade_medida = 'un' AND v_qtd <> trunc(v_qtd) THEN
      RAISE EXCEPTION 'Aba ESTOQUE, linha %: produto "%" possui unidade "un" e exige quantidade inteira.',
        COALESCE(v_rec.linha, 0), v_prod.nome
        USING ERRCODE = '22023';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM public.movimentacao_estoque m
      WHERE m.estabelecimento_id = v_estabelecimento_id
        AND m.produto_id = v_prod.id
    )
    INTO v_tem_movs;

    IF v_tem_movs THEN
      IF v_prod.estoque_atual = v_qtd THEN
        -- Reimportação idêntica de posição para produto com histórico -> no-op
        v_qtd_duplicada := v_qtd_duplicada + 1;
      ELSE
        RAISE EXCEPTION 'Aba ESTOQUE, linha %: o produto "%" (%) já possui histórico de movimentações e seu saldo atual (% %) difere da planilha (% %). Utilize o módulo Estoque para registrar um ajuste.',
          COALESCE(v_rec.linha, 0),
          v_prod.nome,
          v_prod.codigo_referencia,
          v_prod.estoque_atual,
          v_prod.unidade_medida,
          v_qtd,
          v_prod.unidade_medida
          USING ERRCODE = '22023';
      END IF;
    ELSE
      IF v_qtd = 0 THEN
        -- Saldo zero sem histórico não cria movimentação de valor zero; saldo permanece 0
        v_qtd_duplicada := v_qtd_duplicada + 1;
      ELSE
        v_qtd_nova := v_qtd_nova + 1;
        v_aberturas := v_aberturas || jsonb_build_array(
          jsonb_build_object(
            'produto_id', v_prod.id,
            'quantidade', v_qtd,
            'observacao', COALESCE(v_obs, 'Abertura inicial importada via planilha (' || btrim(p_nome_arquivo) || ')')
          )
        );
      END IF;
    END IF;
  END LOOP;

  -- Persistência atômica: lote + aberturas OPENING + projeção de estoque
  PERFORM set_config('app.mod004_import_tx', 'true', true);
  PERFORM set_config('app.allow_stock_projection_update', 'true', true);

  INSERT INTO public.lote_importacao (
    estabelecimento_id,
    tipo_dados,
    nome_arquivo,
    versao_modelo,
    situacao,
    quantidade_nova,
    quantidade_duplicada,
    quantidade_rejeitada
  )
  VALUES (
    v_estabelecimento_id,
    'POSICAO_ESTOQUE',
    btrim(p_nome_arquivo),
    '1.0.0',
    'CONFIRMED',
    v_qtd_nova,
    v_qtd_duplicada,
    0
  )
  RETURNING * INTO v_lote;

  FOR v_abr IN
    SELECT x.produto_id, x.quantidade, x.observacao
    FROM jsonb_to_recordset(v_aberturas) AS x(
      produto_id UUID,
      quantidade NUMERIC(14,3),
      observacao TEXT
    )
    ORDER BY x.produto_id ASC
  LOOP
    INSERT INTO public.movimentacao_estoque (
      estabelecimento_id,
      produto_id,
      lote_importacao_id,
      tipo,
      quantidade_delta,
      data_hora,
      origem,
      observacao
    )
    VALUES (
      v_estabelecimento_id,
      v_abr.produto_id,
      v_lote.id,
      'OPENING',
      v_abr.quantidade,
      v_lote.data_hora,
      'IMPORTACAO_ESTOQUE',
      v_abr.observacao
    );

    UPDATE public.produto
    SET estoque_atual = v_abr.quantidade
    WHERE id = v_abr.produto_id
      AND estabelecimento_id = v_estabelecimento_id;
  END LOOP;

  RETURN v_lote;
END;
$$;

-- ============================================================================
-- 8. Consultas de auditoria de lotes e exportação estruturada (UC-014 / UC-015)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.listar_lotes_importacao()
RETURNS SETOF public.lote_importacao
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT l.*
  FROM public.lote_importacao l
  WHERE l.estabelecimento_id = public.meu_estabelecimento_id()
  ORDER BY l.data_hora DESC, l.id DESC;
$$;

CREATE OR REPLACE FUNCTION public.exportar_vendas_estruturadas()
RETURNS TABLE (
  codigo_venda_externo VARCHAR(80),
  data_hora TIMESTAMPTZ,
  situacao VARCHAR(20),
  cancelada_em TIMESTAMPTZ,
  motivo_cancelamento TEXT,
  codigo_item_externo VARCHAR(80),
  produto_codigo_referencia VARCHAR(40),
  quantidade NUMERIC(14,3),
  preco_unitario_praticado NUMERIC(14,2),
  desconto_total NUMERIC(14,2),
  custo_unitario_no_momento NUMERIC(14,2)
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
  SELECT
    COALESCE(v.codigo_externo, v.id::text)::varchar(80) AS codigo_venda_externo,
    v.data_hora,
    v.situacao,
    v.cancelada_em,
    v.motivo_cancelamento,
    COALESCE(iv.codigo_item_externo, iv.id::text)::varchar(80) AS codigo_item_externo,
    p.codigo_referencia AS produto_codigo_referencia,
    iv.quantidade,
    iv.preco_unitario_praticado,
    iv.desconto_total,
    iv.custo_unitario_no_momento
  FROM public.venda v
  INNER JOIN public.item_venda iv
    ON iv.venda_id = v.id
   AND iv.estabelecimento_id = v.estabelecimento_id
  INNER JOIN public.produto p
    ON p.id = iv.produto_id
   AND p.estabelecimento_id = iv.estabelecimento_id
  WHERE v.estabelecimento_id = public.meu_estabelecimento_id()
  ORDER BY v.data_hora DESC, v.id ASC, iv.criado_em ASC, iv.id ASC;
$$;

GRANT EXECUTE ON FUNCTION public.fn_mod004_validar_contrato_arquivo(TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.importar_catalogo_lote(TEXT, TEXT, JSONB, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.importar_vendas_historicas_lote(TEXT, TEXT, JSONB, DATE, DATE, BOOLEAN, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.importar_posicao_estoque_lote(TEXT, TEXT, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.listar_lotes_importacao() TO authenticated;
GRANT EXECUTE ON FUNCTION public.exportar_vendas_estruturadas() TO authenticated;
