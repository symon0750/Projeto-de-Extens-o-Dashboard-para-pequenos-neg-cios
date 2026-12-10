-- MOD-006: Análise estatística e temporal
-- Consultas somente leitura com SECURITY INVOKER e isolamento integral por RLS
-- (meu_estabelecimento_id()), sem persistir tabelas derivadas de resultados estatísticos.

-- ============================================================================
-- 1. RPC de opções de filtro para análise (categorias e produtos elegíveis)
--    Inclui produtos inativos que possuam histórico de vendas válidas (Regra 3).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.obter_opcoes_filtro_analise()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento_id UUID;
  v_resultado JSONB;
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

  WITH categorias_est AS (
    SELECT
      c.id,
      c.nome,
      c.ativa AS ativo
    FROM public.categoria c
    WHERE c.estabelecimento_id = v_estabelecimento_id
    ORDER BY c.ativa DESC, lower(c.nome) ASC
  ),
  produtos_est AS (
    SELECT
      p.id,
      p.codigo_referencia,
      p.nome,
      p.categoria_id,
      COALESCE(c.nome, 'Sem categoria') AS categoria_nome,
      p.unidade_medida,
      p.ativo,
      EXISTS (
        SELECT 1
        FROM public.item_venda iv
        INNER JOIN public.venda v
          ON v.id = iv.venda_id
         AND v.estabelecimento_id = iv.estabelecimento_id
        WHERE iv.estabelecimento_id = v_estabelecimento_id
          AND iv.produto_id = p.id
          AND v.situacao = 'COMPLETED'
      ) AS tem_historico_vendas
    FROM public.produto p
    LEFT JOIN public.categoria c
      ON c.id = p.categoria_id
     AND c.estabelecimento_id = p.estabelecimento_id
    WHERE p.estabelecimento_id = v_estabelecimento_id
  )
  SELECT jsonb_build_object(
    'categorias', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', c.id,
            'nome', c.nome,
            'ativo', c.ativo
          )
        )
        FROM categorias_est c
      ),
      '[]'::jsonb
    ),
    'produtos', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', p.id,
            'codigo_referencia', p.codigo_referencia,
            'nome', p.nome,
            'categoria_id', p.categoria_id,
            'categoria_nome', p.categoria_nome,
            'unidade_medida', p.unidade_medida,
            'ativo', p.ativo,
            'tem_historico_vendas', p.tem_historico_vendas
          )
          ORDER BY p.ativo DESC, lower(p.nome) ASC
        )
        FROM produtos_est p
        WHERE p.ativo = true OR p.tem_historico_vendas = true
      ),
      '[]'::jsonb
    )
  )
  INTO v_resultado;

  RETURN v_resultado;
END;
$$;

-- ============================================================================
-- 2. RPC de base diária para análise estatística e avaliação de cobertura
--    Retorna:
--    - contexto regional do estabelecimento e cobertura manual declarada
--    - calendário diário no fuso America/Fortaleza (funcionamento e cobertura)
--    - lotes históricos no intervalo
--    - produtos participantes do recorte
--    - agregados diários por produto exclusivamente de vendas COMPLETED
--    - contagens de vendas válidas vs canceladas para transparência
-- ============================================================================
CREATE OR REPLACE FUNCTION public.obter_base_analise_estatistica(
  p_data_inicio DATE,
  p_data_fim DATE,
  p_categoria_id UUID DEFAULT NULL,
  p_sem_categoria BOOLEAN DEFAULT false,
  p_produto_ids UUID[] DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID;
  v_estabelecimento public.estabelecimento;
  v_hoje_fortaleza DATE;
  v_inicio_ts TIMESTAMPTZ;
  v_fim_ts TIMESTAMPTZ;
  v_tem_filtro_produtos BOOLEAN;
  v_resultado JSONB;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessão autenticada obrigatória.'
      USING ERRCODE = '42501';
  END IF;

  SELECT e.*
  INTO v_estabelecimento
  FROM public.estabelecimento e
  WHERE e.id = public.meu_estabelecimento_id();

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Estabelecimento não encontrado para o usuário autenticado.'
      USING ERRCODE = 'P0002';
  END IF;

  IF p_data_inicio IS NULL OR p_data_fim IS NULL THEN
    RAISE EXCEPTION 'As datas inicial e final da análise são obrigatórias.'
      USING ERRCODE = '22023';
  END IF;

  IF p_data_inicio > p_data_fim THEN
    RAISE EXCEPTION 'A data inicial não pode ser posterior à data final.'
      USING ERRCODE = '22023';
  END IF;

  IF (p_data_fim - p_data_inicio) > 1827 THEN
    RAISE EXCEPTION 'O intervalo máximo por consulta analítica é de 1.827 dias (5 anos).'
      USING ERRCODE = '22023';
  END IF;

  IF p_sem_categoria AND p_categoria_id IS NOT NULL THEN
    RAISE EXCEPTION 'Não é possível filtrar simultaneamente por categoria específica e sem categoria.'
      USING ERRCODE = '22023';
  END IF;

  v_hoje_fortaleza := (now() AT TIME ZONE 'America/Fortaleza')::date;
  v_inicio_ts := (p_data_inicio::timestamp AT TIME ZONE 'America/Fortaleza');
  v_fim_ts := ((p_data_fim + 1)::timestamp AT TIME ZONE 'America/Fortaleza');
  v_tem_filtro_produtos := (p_produto_ids IS NOT NULL AND cardinality(p_produto_ids) > 0);

  WITH vendas_periodo AS (
    SELECT
      v.id,
      v.origem,
      v.situacao,
      (v.data_hora AT TIME ZONE 'America/Fortaleza')::date AS data_local
    FROM public.venda v
    WHERE v.estabelecimento_id = v_estabelecimento.id
      AND v.data_hora >= v_inicio_ts
      AND v.data_hora < v_fim_ts
  ),
  vendas_validas AS (
    SELECT *
    FROM vendas_periodo
    WHERE situacao = 'COMPLETED'
  ),
  itens_filtrados AS (
    SELECT
      vv.id AS venda_id,
      vv.origem,
      vv.data_local,
      iv.produto_id,
      p.codigo_referencia,
      p.nome AS produto_nome,
      p.categoria_id,
      COALESCE(c.nome, 'Sem categoria') AS categoria_nome,
      p.unidade_medida,
      p.ativo AS produto_ativo,
      iv.quantidade,
      iv.subtotal
    FROM vendas_validas vv
    INNER JOIN public.item_venda iv
      ON iv.venda_id = vv.id
     AND iv.estabelecimento_id = v_estabelecimento.id
    INNER JOIN public.produto p
      ON p.id = iv.produto_id
     AND p.estabelecimento_id = iv.estabelecimento_id
    LEFT JOIN public.categoria c
      ON c.id = p.categoria_id
     AND c.estabelecimento_id = p.estabelecimento_id
    WHERE (
      NOT p_sem_categoria OR p.categoria_id IS NULL
    )
      AND (
        p_categoria_id IS NULL OR p.categoria_id = p_categoria_id
      )
      AND (
        NOT v_tem_filtro_produtos OR iv.produto_id = ANY(p_produto_ids)
      )
  ),
  agregados_diarios AS (
    SELECT
      data_local,
      produto_id,
      ROUND(SUM(quantidade), 3) AS quantidade,
      ROUND(SUM(subtotal), 2) AS faturamento,
      COUNT(DISTINCT venda_id)::integer AS vendas_distintas,
      COUNT(*)::integer AS itens_count
    FROM itens_filtrados
    GROUP BY data_local, produto_id
    ORDER BY data_local ASC, produto_id ASC
  ),
  produtos_recorte AS (
    SELECT
      p.id,
      p.codigo_referencia,
      p.nome,
      p.categoria_id,
      COALESCE(c.nome, 'Sem categoria') AS categoria_nome,
      p.unidade_medida,
      p.ativo
    FROM public.produto p
    LEFT JOIN public.categoria c
      ON c.id = p.categoria_id
     AND c.estabelecimento_id = p.estabelecimento_id
    WHERE p.estabelecimento_id = v_estabelecimento.id
      AND (NOT p_sem_categoria OR p.categoria_id IS NULL)
      AND (p_categoria_id IS NULL OR p.categoria_id = p_categoria_id)
      AND (
        (v_tem_filtro_produtos AND p.id = ANY(p_produto_ids))
        OR (
          NOT v_tem_filtro_produtos
          AND (
            p.ativo = true
            OR EXISTS (
              SELECT 1
              FROM itens_filtrados itf
              WHERE itf.produto_id = p.id
            )
          )
        )
      )
    ORDER BY p.ativo DESC, lower(p.nome) ASC
  ),
  dias_calendario AS (
    SELECT d::date AS data_dia
    FROM generate_series(p_data_inicio, p_data_fim, INTERVAL '1 day') AS d
  ),
  dias_avaliados AS (
    SELECT
      dc.data_dia,
      EXTRACT(DOW FROM dc.data_dia)::smallint AS dia_semana,
      (dc.data_dia > v_hoje_fortaleza) AS no_futuro,
      (
        SELECT df.ativo
        FROM public.dia_funcionamento df
        WHERE df.estabelecimento_id = v_estabelecimento.id
          AND df.dia_semana = EXTRACT(DOW FROM dc.data_dia)::smallint
          AND df.vigente_desde <= dc.data_dia
          AND (df.vigente_ate IS NULL OR dc.data_dia <= df.vigente_ate)
        ORDER BY df.vigente_desde DESC
        LIMIT 1
      ) AS funciona,
      (
        v_estabelecimento.cobertura_vendas_manuais_desde IS NOT NULL
        AND dc.data_dia >= v_estabelecimento.cobertura_vendas_manuais_desde
        AND dc.data_dia <= v_hoje_fortaleza
      ) AS coberto_manual,
      EXISTS (
        SELECT 1
        FROM public.lote_importacao l
        WHERE l.estabelecimento_id = v_estabelecimento.id
          AND l.tipo_dados = 'VENDAS_HISTORICAS'
          AND l.situacao = 'CONFIRMED'
          AND l.historico_completo = true
          AND dc.data_dia BETWEEN l.periodo_coberto_inicio AND l.periodo_coberto_fim
      ) AS coberto_import
    FROM dias_calendario dc
  ),
  lotes_periodo AS (
    SELECT
      l.id,
      l.nome_arquivo,
      l.periodo_coberto_inicio,
      l.periodo_coberto_fim,
      COALESCE(l.historico_completo, false) AS historico_completo
    FROM public.lote_importacao l
    WHERE l.estabelecimento_id = v_estabelecimento.id
      AND l.tipo_dados = 'VENDAS_HISTORICAS'
      AND l.situacao = 'CONFIRMED'
      AND l.periodo_coberto_inicio <= p_data_fim
      AND l.periodo_coberto_fim >= p_data_inicio
    ORDER BY l.periodo_coberto_inicio ASC, l.data_hora ASC
  ),
  resumo_contagens AS (
    SELECT
      (SELECT COUNT(*)::integer FROM vendas_validas) AS vendas_validas_periodo,
      (SELECT COUNT(DISTINCT venda_id)::integer FROM itens_filtrados) AS vendas_validas_recorte,
      (SELECT COUNT(DISTINCT venda_id)::integer FROM itens_filtrados WHERE origem = 'MANUAL') AS vendas_manuais_recorte,
      (SELECT COUNT(DISTINCT venda_id)::integer FROM itens_filtrados WHERE origem = 'IMPORT') AS vendas_importadas_recorte,
      (SELECT COUNT(*)::integer FROM vendas_periodo WHERE situacao = 'CANCELLED') AS vendas_canceladas_periodo
  )
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object(
      'data_inicio', to_char(p_data_inicio, 'YYYY-MM-DD'),
      'data_fim', to_char(p_data_fim, 'YYYY-MM-DD'),
      'hoje_fortaleza', to_char(v_hoje_fortaleza, 'YYYY-MM-DD'),
      'fuso_horario', v_estabelecimento.fuso_horario,
      'moeda', v_estabelecimento.moeda,
      'cobertura_manual_desde', to_char(v_estabelecimento.cobertura_vendas_manuais_desde, 'YYYY-MM-DD')
    ),
    'resumo_vendas', (
      SELECT jsonb_build_object(
        'vendas_validas_periodo', rc.vendas_validas_periodo,
        'vendas_validas_recorte', rc.vendas_validas_recorte,
        'vendas_manuais_recorte', rc.vendas_manuais_recorte,
        'vendas_importadas_recorte', rc.vendas_importadas_recorte,
        'vendas_canceladas_periodo', rc.vendas_canceladas_periodo
      )
      FROM resumo_contagens rc
    ),
    'produtos', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', pr.id,
            'codigo_referencia', pr.codigo_referencia,
            'nome', pr.nome,
            'categoria_id', pr.categoria_id,
            'categoria_nome', pr.categoria_nome,
            'unidade_medida', pr.unidade_medida,
            'ativo', pr.ativo
          )
        )
        FROM produtos_recorte pr
      ),
      '[]'::jsonb
    ),
    'dias_calendario', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'data_dia', to_char(da.data_dia, 'YYYY-MM-DD'),
            'dia_semana', da.dia_semana,
            'no_futuro', da.no_futuro,
            'funciona', da.funciona,
            'coberto_manual', da.coberto_manual,
            'coberto_import', da.coberto_import,
            'dia_coberto', (NOT da.no_futuro AND (da.coberto_manual OR da.coberto_import))
          )
          ORDER BY da.data_dia ASC
        )
        FROM dias_avaliados da
      ),
      '[]'::jsonb
    ),
    'agregados_diarios', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'data_dia', to_char(ad.data_local, 'YYYY-MM-DD'),
            'produto_id', ad.produto_id,
            'quantidade', ad.quantidade,
            'faturamento', ad.faturamento,
            'vendas_distintas', ad.vendas_distintas,
            'itens_count', ad.itens_count
          )
        )
        FROM agregados_diarios ad
      ),
      '[]'::jsonb
    ),
    'lotes_historicos', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', lp.id,
            'nome_arquivo', lp.nome_arquivo,
            'periodo_coberto_inicio', to_char(lp.periodo_coberto_inicio, 'YYYY-MM-DD'),
            'periodo_coberto_fim', to_char(lp.periodo_coberto_fim, 'YYYY-MM-DD'),
            'historico_completo', lp.historico_completo
          )
        )
        FROM lotes_periodo lp
      ),
      '[]'::jsonb
    )
  )
  INTO v_resultado;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.obter_opcoes_filtro_analise() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obter_base_analise_estatistica(DATE, DATE, UUID, BOOLEAN, UUID[]) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.obter_opcoes_filtro_analise() TO authenticated;
GRANT EXECUTE ON FUNCTION public.obter_base_analise_estatistica(DATE, DATE, UUID, BOOLEAN, UUID[]) TO authenticated;
