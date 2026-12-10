-- MOD-005: Dashboard geral
-- Consultas agregadas de leitura para indicadores comerciais (KPI-001 a KPI-008),
-- evolução temporal com verificação de cobertura e alertas atuais de estoque.
-- Não cria tabelas persistidas de KPIs e respeita integralmente RLS e meu_estabelecimento_id().

-- ============================================================================
-- 1. RPC de leitura agregada de vendas e cobertura temporal (KPI-001 a KPI-005)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.obter_dashboard_vendas_resumo(
  p_data_inicio DATE,
  p_data_fim DATE,
  p_granularidade TEXT DEFAULT 'DAY'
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
  v_granularidade TEXT;
  v_hoje_fortaleza DATE;
  v_inicio_ts TIMESTAMPTZ;
  v_fim_ts TIMESTAMPTZ;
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
    RAISE EXCEPTION 'As datas inicial e final do período são obrigatórias.'
      USING ERRCODE = '22023';
  END IF;

  IF p_data_inicio > p_data_fim THEN
    RAISE EXCEPTION 'A data inicial não pode ser posterior à data final.'
      USING ERRCODE = '22023';
  END IF;

  v_granularidade := upper(btrim(COALESCE(p_granularidade, 'DAY')));
  IF v_granularidade NOT IN ('DAY', 'WEEK', 'MONTH') THEN
    RAISE EXCEPTION 'Granularidade temporal inválida (%). Utilize DAY, WEEK ou MONTH.', v_granularidade
      USING ERRCODE = '22023';
  END IF;

  v_hoje_fortaleza := (now() AT TIME ZONE 'America/Fortaleza')::date;
  v_inicio_ts := (p_data_inicio::timestamp AT TIME ZONE 'America/Fortaleza');
  v_fim_ts := ((p_data_fim + 1)::timestamp AT TIME ZONE 'America/Fortaleza');

  WITH vendas_periodo AS (
    SELECT
      v.id,
      v.origem,
      v.situacao,
      v.valor_total,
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
  resumo_vendas AS (
    SELECT
      COALESCE(ROUND(SUM(valor_total), 2), 0)::numeric(14,2) AS faturamento_total,
      COUNT(*)::integer AS quantidade_vendas,
      CASE
        WHEN COUNT(*) > 0 THEN ROUND(SUM(valor_total) / COUNT(*), 2)::numeric(14,2)
        ELSE NULL
      END AS ticket_medio,
      COUNT(*) FILTER (WHERE origem = 'MANUAL')::integer AS vendas_manuais_validas,
      COUNT(*) FILTER (WHERE origem = 'IMPORT')::integer AS vendas_importadas_validas,
      (SELECT COUNT(*)::integer FROM vendas_periodo WHERE situacao = 'CANCELLED') AS vendas_canceladas_periodo
    FROM vendas_validas
  ),
  itens_validos AS (
    SELECT
      vv.id AS venda_id,
      iv.produto_id,
      p.codigo_referencia,
      p.nome AS produto_nome,
      p.unidade_medida,
      p.ativo AS produto_ativo,
      p.categoria_id,
      COALESCE(c.nome, 'Sem categoria') AS categoria_nome,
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
  ),
  quantidades_unidade AS (
    SELECT
      unidade_medida,
      ROUND(SUM(quantidade), 3) AS quantidade_total,
      ROUND(SUM(subtotal), 2) AS faturamento_total,
      COUNT(DISTINCT venda_id)::integer AS frequencia_vendas,
      COUNT(DISTINCT produto_id)::integer AS produtos_distintos
    FROM itens_validos
    GROUP BY unidade_medida
    ORDER BY faturamento_total DESC, unidade_medida ASC
  ),
  ranking_produtos AS (
    SELECT
      produto_id,
      codigo_referencia,
      produto_nome AS nome,
      categoria_id,
      categoria_nome,
      unidade_medida,
      produto_ativo AS ativo,
      ROUND(SUM(quantidade), 3) AS quantidade_vendida,
      ROUND(SUM(subtotal), 2) AS faturamento,
      COUNT(DISTINCT venda_id)::integer AS frequencia_vendas
    FROM itens_validos
    GROUP BY
      produto_id,
      codigo_referencia,
      produto_nome,
      categoria_id,
      categoria_nome,
      unidade_medida,
      produto_ativo
    ORDER BY faturamento DESC, frequencia_vendas DESC, lower(produto_nome) ASC
    LIMIT 200
  ),
  categoria_totais AS (
    SELECT
      categoria_id,
      categoria_nome,
      ROUND(SUM(subtotal), 2) AS faturamento,
      COUNT(DISTINCT venda_id)::integer AS frequencia_vendas,
      COUNT(DISTINCT produto_id)::integer AS produtos_distintos
    FROM itens_validos
    GROUP BY categoria_id, categoria_nome
  ),
  categoria_unidades AS (
    SELECT
      categoria_id,
      categoria_nome,
      unidade_medida,
      ROUND(SUM(quantidade), 3) AS quantidade_vendida
    FROM itens_validos
    GROUP BY categoria_id, categoria_nome, unidade_medida
  ),
  desempenho_categorias AS (
    SELECT
      ct.categoria_id,
      ct.categoria_nome,
      ct.faturamento,
      ct.frequencia_vendas,
      ct.produtos_distintos,
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'unidade_medida', cu.unidade_medida,
              'quantidade_vendida', cu.quantidade_vendida
            )
            ORDER BY cu.unidade_medida ASC
          )
          FROM categoria_unidades cu
          WHERE cu.categoria_id IS NOT DISTINCT FROM ct.categoria_id
            AND cu.categoria_nome = ct.categoria_nome
        ),
        '[]'::jsonb
      ) AS quantidades_por_unidade
    FROM categoria_totais ct
    ORDER BY ct.faturamento DESC, ct.frequencia_vendas DESC, lower(ct.categoria_nome) ASC
  ),
  dias_calendario AS (
    SELECT d::date AS data_dia
    FROM generate_series(p_data_inicio, p_data_fim, INTERVAL '1 day') AS d
  ),
  vendas_por_dia AS (
    SELECT
      data_local,
      ROUND(SUM(valor_total), 2) AS faturamento,
      COUNT(*)::integer AS quantidade_vendas
    FROM vendas_validas
    GROUP BY data_local
  ),
  dias_avaliados AS (
    SELECT
      dc.data_dia,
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
      ) AS coberto_import,
      COALESCE(vpd.faturamento, 0)::numeric(14,2) AS faturamento_dia,
      COALESCE(vpd.quantidade_vendas, 0)::integer AS vendas_dia
    FROM dias_calendario dc
    LEFT JOIN vendas_por_dia vpd
      ON vpd.data_local = dc.data_dia
  ),
  dias_com_cobertura AS (
    SELECT
      *,
      (NOT no_futuro AND (coberto_manual OR coberto_import)) AS dia_coberto,
      CASE v_granularidade
        WHEN 'DAY' THEN data_dia
        WHEN 'WEEK' THEN date_trunc('week', data_dia::timestamp)::date
        ELSE date_trunc('month', data_dia::timestamp)::date
      END AS bucket_data
    FROM dias_avaliados
  ),
  buckets_agregados AS (
    SELECT
      bucket_data,
      MIN(data_dia) AS periodo_inicio,
      MAX(data_dia) AS periodo_fim,
      ROUND(SUM(faturamento_dia), 2) AS faturamento_bruto,
      SUM(vendas_dia)::integer AS vendas_bruto,
      COUNT(*)::integer AS dias_no_bucket,
      COUNT(*) FILTER (WHERE no_futuro)::integer AS dias_futuros,
      COUNT(*) FILTER (WHERE NOT no_futuro AND funciona IS NULL)::integer AS dias_sem_programacao,
      COUNT(*) FILTER (WHERE funciona IS TRUE AND NOT no_futuro)::integer AS dias_funcionamento,
      COUNT(*) FILTER (WHERE funciona IS TRUE AND dia_coberto)::integer AS dias_funcionamento_cobertos,
      COUNT(*) FILTER (WHERE funciona IS FALSE AND NOT no_futuro)::integer AS dias_fechados,
      COUNT(*) FILTER (WHERE NOT no_futuro AND dia_coberto)::integer AS dias_cobertos_no_bucket
    FROM dias_com_cobertura
    GROUP BY bucket_data
    ORDER BY bucket_data ASC
  ),
  serie_temporal AS (
    SELECT
      to_char(bucket_data, 'YYYY-MM-DD') AS bucket_chave,
      to_char(periodo_inicio, 'YYYY-MM-DD') AS periodo_inicio,
      to_char(periodo_fim, 'YYYY-MM-DD') AS periodo_fim,
      CASE
        WHEN vendas_bruto > 0 THEN faturamento_bruto
        WHEN dias_funcionamento > 0 AND dias_funcionamento_cobertos = dias_funcionamento THEN 0::numeric(14,2)
        ELSE NULL
      END AS faturamento,
      CASE
        WHEN vendas_bruto > 0 THEN vendas_bruto
        WHEN dias_funcionamento > 0 AND dias_funcionamento_cobertos = dias_funcionamento THEN 0
        ELSE NULL
      END AS quantidade_vendas,
      CASE
        WHEN vendas_bruto > 0 AND dias_funcionamento > 0 AND dias_funcionamento_cobertos = dias_funcionamento
          THEN 'COBERTO'
        WHEN vendas_bruto > 0
          THEN 'PARCIAL_COM_DADOS'
        WHEN dias_funcionamento > 0 AND dias_funcionamento_cobertos = dias_funcionamento
          THEN 'COBERTO_ZERO'
        WHEN dias_no_bucket = dias_fechados AND dias_fechados > 0
          THEN 'NAO_OPERACIONAL'
        WHEN dias_no_bucket = dias_futuros AND dias_futuros > 0
          THEN 'FUTURO'
        ELSE 'SEM_COBERTURA'
      END AS cobertura_status,
      dias_funcionamento,
      dias_funcionamento_cobertos,
      dias_sem_programacao
    FROM buckets_agregados
  ),
  resumo_cobertura AS (
    SELECT
      COUNT(*)::integer AS dias_no_periodo,
      COUNT(*) FILTER (WHERE NOT no_futuro)::integer AS dias_ate_hoje,
      COUNT(*) FILTER (WHERE NOT no_futuro AND funciona IS NULL)::integer AS dias_sem_programacao,
      COUNT(*) FILTER (WHERE funciona IS TRUE AND NOT no_futuro)::integer AS dias_funcionamento,
      COUNT(*) FILTER (WHERE funciona IS TRUE AND dia_coberto)::integer AS dias_funcionamento_cobertos,
      COUNT(*) FILTER (WHERE NOT no_futuro AND dia_coberto)::integer AS dias_cobertos,
      COUNT(*) FILTER (
        WHERE NOT no_futuro
          AND (
            funciona IS NULL
            OR (funciona IS TRUE AND NOT dia_coberto)
          )
      )::integer AS dias_sem_cobertura,
      (
        SELECT COUNT(*)::integer
        FROM public.lote_importacao l
        WHERE l.estabelecimento_id = v_estabelecimento.id
          AND l.tipo_dados = 'VENDAS_HISTORICAS'
          AND l.situacao = 'CONFIRMED'
          AND l.historico_completo = true
          AND l.periodo_coberto_inicio <= LEAST(p_data_fim, v_hoje_fortaleza)
          AND l.periodo_coberto_fim >= p_data_inicio
      ) AS lotes_completos_no_periodo
    FROM dias_com_cobertura
  )
  SELECT jsonb_build_object(
    'periodo', jsonb_build_object(
      'data_inicio', to_char(p_data_inicio, 'YYYY-MM-DD'),
      'data_fim', to_char(p_data_fim, 'YYYY-MM-DD'),
      'granularidade', v_granularidade,
      'fuso_horario', v_estabelecimento.fuso_horario,
      'moeda', v_estabelecimento.moeda
    ),
    'resumo', (
      SELECT jsonb_build_object(
        'faturamento_total', r.faturamento_total,
        'quantidade_vendas', r.quantidade_vendas,
        'ticket_medio', r.ticket_medio,
        'vendas_manuais_validas', r.vendas_manuais_validas,
        'vendas_importadas_validas', r.vendas_importadas_validas,
        'vendas_canceladas_periodo', r.vendas_canceladas_periodo
      )
      FROM resumo_vendas r
    ),
    'quantidades_por_unidade', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'unidade_medida', q.unidade_medida,
            'quantidade_total', q.quantidade_total,
            'faturamento_total', q.faturamento_total,
            'frequencia_vendas', q.frequencia_vendas,
            'produtos_distintos', q.produtos_distintos
          )
        )
        FROM quantidades_unidade q
      ),
      '[]'::jsonb
    ),
    'ranking_produtos', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'produto_id', rp.produto_id,
            'codigo_referencia', rp.codigo_referencia,
            'nome', rp.nome,
            'categoria_id', rp.categoria_id,
            'categoria_nome', rp.categoria_nome,
            'unidade_medida', rp.unidade_medida,
            'ativo', rp.ativo,
            'quantidade_vendida', rp.quantidade_vendida,
            'faturamento', rp.faturamento,
            'frequencia_vendas', rp.frequencia_vendas
          )
        )
        FROM ranking_produtos rp
      ),
      '[]'::jsonb
    ),
    'desempenho_categorias', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'categoria_id', dc.categoria_id,
            'categoria_nome', dc.categoria_nome,
            'faturamento', dc.faturamento,
            'frequencia_vendas', dc.frequencia_vendas,
            'produtos_distintos', dc.produtos_distintos,
            'quantidades_por_unidade', dc.quantidades_por_unidade
          )
        )
        FROM desempenho_categorias dc
      ),
      '[]'::jsonb
    ),
    'serie_temporal', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'bucket_chave', st.bucket_chave,
            'periodo_inicio', st.periodo_inicio,
            'periodo_fim', st.periodo_fim,
            'faturamento', st.faturamento,
            'quantidade_vendas', st.quantidade_vendas,
            'cobertura_status', st.cobertura_status,
            'dias_funcionamento', st.dias_funcionamento,
            'dias_funcionamento_cobertos', st.dias_funcionamento_cobertos,
            'dias_sem_programacao', st.dias_sem_programacao
          )
        )
        FROM serie_temporal st
      ),
      '[]'::jsonb
    ),
    'cobertura', (
      SELECT jsonb_build_object(
        'dias_no_periodo', rc.dias_no_periodo,
        'dias_ate_hoje', rc.dias_ate_hoje,
        'dias_sem_programacao', rc.dias_sem_programacao,
        'dias_funcionamento', rc.dias_funcionamento,
        'dias_funcionamento_cobertos', rc.dias_funcionamento_cobertos,
        'dias_cobertos', rc.dias_cobertos,
        'dias_sem_cobertura', rc.dias_sem_cobertura,
        'cobertura_manual_desde', to_char(v_estabelecimento.cobertura_vendas_manuais_desde, 'YYYY-MM-DD'),
        'lotes_completos_no_periodo', rc.lotes_completos_no_periodo,
        'tem_cobertura_completa', (
          rc.dias_ate_hoje > 0
          AND rc.dias_sem_programacao = 0
          AND rc.dias_sem_cobertura = 0
          AND (rc.dias_funcionamento > 0 OR rc.dias_cobertos > 0)
        ),
        'tem_cobertura_parcial', (
          (rc.dias_funcionamento_cobertos > 0 OR rc.dias_cobertos > 0)
          AND NOT (
            rc.dias_ate_hoje > 0
            AND rc.dias_sem_programacao = 0
            AND rc.dias_sem_cobertura = 0
            AND (rc.dias_funcionamento > 0 OR rc.dias_cobertos > 0)
          )
        )
      )
      FROM resumo_cobertura rc
    )
  )
  INTO v_resultado;

  RETURN v_resultado;
END;
$$;

-- ============================================================================
-- 2. RPC de leitura da situação atual de estoque (KPI-006 a KPI-008)
--    Independente do filtro temporal das vendas (RF-027 / Regra 13).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.obter_dashboard_estoque_atual()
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

  WITH produtos_est AS (
    SELECT
      p.id AS produto_id,
      p.codigo_referencia,
      p.nome,
      COALESCE(c.nome, 'Sem categoria') AS categoria_nome,
      p.unidade_medida,
      p.estoque_atual,
      p.estoque_minimo,
      p.custo_unitario_atual,
      p.ativo,
      public.fn_classificar_situacao_estoque(p.ativo, p.estoque_atual, p.estoque_minimo) AS situacao_estoque
    FROM public.produto p
    LEFT JOIN public.categoria c
      ON c.id = p.categoria_id
     AND c.estabelecimento_id = p.estabelecimento_id
    WHERE p.estabelecimento_id = v_estabelecimento_id
  ),
  resumo AS (
    SELECT
      COUNT(*) FILTER (WHERE ativo)::integer AS total_produtos_ativos,
      COUNT(*) FILTER (WHERE NOT ativo)::integer AS total_produtos_inativos,
      COUNT(*) FILTER (WHERE situacao_estoque = 'ESTOQUE_BAIXO')::integer AS produtos_estoque_baixo,
      COUNT(*) FILTER (WHERE situacao_estoque = 'SEM_ESTOQUE')::integer AS produtos_sem_estoque,
      COUNT(*) FILTER (WHERE situacao_estoque = 'NORMAL')::integer AS produtos_estoque_normal,
      COUNT(*) FILTER (WHERE ativo AND custo_unitario_atual IS NOT NULL)::integer AS produtos_com_custo,
      COUNT(*) FILTER (WHERE ativo AND custo_unitario_atual IS NULL)::integer AS produtos_sem_custo,
      COUNT(*) FILTER (WHERE ativo AND estoque_atual > 0 AND custo_unitario_atual IS NULL)::integer AS produtos_com_saldo_sem_custo,
      CASE
        WHEN COUNT(*) FILTER (WHERE ativo AND custo_unitario_atual IS NOT NULL) > 0 THEN
          ROUND(
            COALESCE(
              SUM(estoque_atual * custo_unitario_atual)
                FILTER (WHERE ativo AND custo_unitario_atual IS NOT NULL),
              0
            ),
            2
          )::numeric(14,2)
        ELSE NULL
      END AS valor_estimado_estoque
    FROM produtos_est
  ),
  alertas AS (
    SELECT
      produto_id,
      codigo_referencia,
      nome,
      categoria_nome,
      unidade_medida,
      estoque_atual,
      estoque_minimo,
      situacao_estoque,
      custo_unitario_atual
    FROM produtos_est
    WHERE situacao_estoque IN ('SEM_ESTOQUE', 'ESTOQUE_BAIXO')
    ORDER BY
      CASE situacao_estoque WHEN 'SEM_ESTOQUE' THEN 1 ELSE 2 END,
      (estoque_atual / NULLIF(estoque_minimo, 0)) ASC NULLS FIRST,
      lower(nome) ASC
    LIMIT 50
  )
  SELECT jsonb_build_object(
    'resumo', (
      SELECT jsonb_build_object(
        'total_produtos_ativos', r.total_produtos_ativos,
        'total_produtos_inativos', r.total_produtos_inativos,
        'produtos_estoque_baixo', r.produtos_estoque_baixo,
        'produtos_sem_estoque', r.produtos_sem_estoque,
        'produtos_estoque_normal', r.produtos_estoque_normal,
        'produtos_com_custo', r.produtos_com_custo,
        'produtos_sem_custo', r.produtos_sem_custo,
        'produtos_com_saldo_sem_custo', r.produtos_com_saldo_sem_custo,
        'valor_estimado_estoque', r.valor_estimado_estoque
      )
      FROM resumo r
    ),
    'alertas_reposicao', COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'produto_id', a.produto_id,
            'codigo_referencia', a.codigo_referencia,
            'nome', a.nome,
            'categoria_nome', a.categoria_nome,
            'unidade_medida', a.unidade_medida,
            'estoque_atual', a.estoque_atual,
            'estoque_minimo', a.estoque_minimo,
            'situacao_estoque', a.situacao_estoque,
            'custo_unitario_atual', a.custo_unitario_atual
          )
        )
        FROM alertas a
      ),
      '[]'::jsonb
    )
  )
  INTO v_resultado;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION public.obter_dashboard_vendas_resumo(DATE, DATE, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.obter_dashboard_estoque_atual() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.obter_dashboard_vendas_resumo(DATE, DATE, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.obter_dashboard_estoque_atual() TO authenticated;
