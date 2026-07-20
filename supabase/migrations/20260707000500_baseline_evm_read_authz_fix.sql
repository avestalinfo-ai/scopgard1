-- ============================================================
-- SECURITY FIX: get_project_evm() / get_baseline_history() /
-- get_active_baseline() are SECURITY DEFINER (needed to read across the
-- baseline/manpower/progress tables in one call), which means they BYPASS
-- RLS entirely. As originally written in the phase1/phase3 migrations, they
-- had no authorization check of their own — so any signed-in user could
-- read baseline/EVM data for a project they have no access to.
-- can_manage_baseline() is too strict for a read (it's write-oriented and
-- excludes plain project_members) — this adds a read-scoped check matching
-- the SELECT policies on project_cost_baselines, and applies it to all
-- three read functions.
-- ============================================================

CREATE OR REPLACE FUNCTION can_view_baseline(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    is_admin()
    OR EXISTS (SELECT 1 FROM projects p WHERE p.id = p_project_id AND p.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p_project_id AND pm.user_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION can_view_baseline(UUID) FROM anon;

CREATE OR REPLACE FUNCTION get_active_baseline(p_project_id UUID)
RETURNS TABLE (
  baseline_id UUID, baseline_version INT, baseline_type TEXT, reason TEXT,
  total_baseline_cost DECIMAL, created_at TIMESTAMPTZ, manpower JSONB
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT can_view_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to view this project''s baseline';
  END IF;

  RETURN QUERY
  SELECT
    b.id, b.baseline_version, b.baseline_type, b.reason, b.total_baseline_cost, b.created_at,
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(m) - 'baseline_id') FROM project_baseline_manpower m WHERE m.baseline_id = b.id),
      '[]'::jsonb
    )
  FROM project_cost_baselines b
  WHERE b.project_id = p_project_id AND b.is_active = true;
END;
$$;

CREATE OR REPLACE FUNCTION get_project_evm(p_project_id UUID, p_as_of_date DATE DEFAULT CURRENT_DATE)
RETURNS TABLE (
  baseline_id UUID, baseline_version INT, as_of_date DATE, bac DECIMAL, pv DECIMAL,
  ev DECIMAL, ac DECIMAL, cv DECIMAL, sv DECIMAL, cpi DECIMAL, spi DECIMAL, eac DECIMAL,
  percent_complete DECIMAL, last_progress_date DATE
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_baseline RECORD; v_progress RECORD; v_project RECORD;
  v_pv DECIMAL; v_ev DECIMAL; v_ac DECIMAL;
BEGIN
  IF NOT can_view_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to view this project''s EVM data';
  END IF;

  SELECT b.id, b.baseline_version, b.total_baseline_cost INTO v_baseline
  FROM project_cost_baselines b WHERE b.project_id = p_project_id AND b.is_active = true;

  IF v_baseline IS NULL THEN
    RAISE EXCEPTION 'Project has no active baseline';
  END IF;

  SELECT p.planned_start_date, p.planned_end_date INTO v_project FROM projects p WHERE p.id = p_project_id;

  SELECT pe.percent_complete, pe.actual_cost_to_date, pe.entry_date INTO v_progress
  FROM project_progress_entries pe
  WHERE pe.project_id = p_project_id AND pe.baseline_id = v_baseline.id AND pe.entry_date <= p_as_of_date
  ORDER BY pe.entry_date DESC LIMIT 1;

  v_ev := v_baseline.total_baseline_cost * COALESCE(v_progress.percent_complete, 0) / 100.0;
  v_ac := COALESCE(v_progress.actual_cost_to_date, 0);

  IF v_project.planned_start_date IS NOT NULL AND v_project.planned_end_date IS NOT NULL
     AND v_project.planned_end_date > v_project.planned_start_date THEN
    v_pv := v_baseline.total_baseline_cost * LEAST(1.0, GREATEST(0.0,
      (p_as_of_date - v_project.planned_start_date)::DECIMAL /
      (v_project.planned_end_date - v_project.planned_start_date)::DECIMAL));
  ELSE
    v_pv := NULL;
  END IF;

  RETURN QUERY SELECT
    v_baseline.id, v_baseline.baseline_version, p_as_of_date, v_baseline.total_baseline_cost, v_pv, v_ev, v_ac,
    v_ev - v_ac,
    CASE WHEN v_pv IS NULL THEN NULL ELSE v_ev - v_pv END,
    CASE WHEN v_ac = 0 THEN NULL ELSE ROUND(v_ev / v_ac, 4) END,
    CASE WHEN v_pv IS NULL OR v_pv = 0 THEN NULL ELSE ROUND(v_ev / v_pv, 4) END,
    CASE WHEN v_ac = 0 OR v_ev = 0 THEN v_baseline.total_baseline_cost
         ELSE ROUND(v_baseline.total_baseline_cost / (v_ev / v_ac), 2) END,
    COALESCE(v_progress.percent_complete, 0), v_progress.entry_date;
END;
$$;

CREATE OR REPLACE FUNCTION get_baseline_history(p_project_id UUID)
RETURNS TABLE (
  baseline_id UUID, baseline_version INT, baseline_type TEXT, reason TEXT,
  total_baseline_cost DECIMAL, manpower_line_count BIGINT, is_active BOOLEAN,
  created_at TIMESTAMPTZ, created_by_name TEXT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT can_view_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to view this project''s baseline history';
  END IF;

  RETURN QUERY
  SELECT b.id, b.baseline_version, b.baseline_type, b.reason, b.total_baseline_cost,
    (SELECT COUNT(*) FROM project_baseline_manpower m WHERE m.baseline_id = b.id),
    b.is_active, b.created_at, pr.full_name
  FROM project_cost_baselines b
  LEFT JOIN profiles pr ON pr.id = b.created_by
  WHERE b.project_id = p_project_id
  ORDER BY b.baseline_version DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_active_baseline(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION get_project_evm(UUID, DATE) FROM anon;
REVOKE EXECUTE ON FUNCTION get_baseline_history(UUID) FROM anon;
