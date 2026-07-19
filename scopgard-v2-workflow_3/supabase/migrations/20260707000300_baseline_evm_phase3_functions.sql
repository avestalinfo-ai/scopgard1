-- ============================================================
-- BASELINE + EVM INTEGRATION — PHASE 3: FUNCTIONS
-- ============================================================

-- ------------------------------------------------------------
-- log_project_progress
-- Records a progress entry against the CURRENT active baseline.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION log_project_progress(
  p_project_id UUID,
  p_percent_complete DECIMAL,
  p_actual_cost_to_date DECIMAL,
  p_entry_date DATE DEFAULT CURRENT_DATE,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_baseline_id UUID;
  v_entry_id UUID;
BEGIN
  IF NOT can_manage_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to log progress for this project';
  END IF;

  SELECT id INTO v_baseline_id
  FROM project_cost_baselines
  WHERE project_id = p_project_id AND is_active = true;

  IF v_baseline_id IS NULL THEN
    RAISE EXCEPTION 'Project has no active baseline yet. Set a baseline before logging progress.';
  END IF;

  INSERT INTO project_progress_entries (
    project_id, baseline_id, entry_date, percent_complete, actual_cost_to_date, notes, created_by
  ) VALUES (
    p_project_id, v_baseline_id, p_entry_date, p_percent_complete, p_actual_cost_to_date, p_notes, auth.uid()
  )
  ON CONFLICT (project_id, baseline_id, entry_date)
  DO UPDATE SET
    percent_complete = EXCLUDED.percent_complete,
    actual_cost_to_date = EXCLUDED.actual_cost_to_date,
    notes = EXCLUDED.notes
  RETURNING id INTO v_entry_id;

  INSERT INTO usage_events (user_id, project_id, event_type, event_metadata)
  VALUES (auth.uid(), p_project_id, 'progress_logged',
          jsonb_build_object('entry_id', v_entry_id, 'percent_complete', p_percent_complete,
                              'actual_cost_to_date', p_actual_cost_to_date, 'entry_date', p_entry_date));

  RETURN v_entry_id;
END;
$$;

-- ------------------------------------------------------------
-- get_project_evm
-- Core EVM calculation using the ACTIVE baseline as Planned Value source (BAC)
-- and the latest progress entry as of p_as_of_date.
--
--   BAC (Budget At Completion)   = active baseline total_baseline_cost
--   PV  (Planned Value)          = BAC × schedule fraction elapsed (needs planned dates;
--                                   null if project has no planned_start/end_date)
--   EV  (Earned Value)           = BAC × latest percent_complete / 100
--   AC  (Actual Cost)            = latest actual_cost_to_date
--   CV  (Cost Variance)          = EV - AC        (negative = over budget)
--   SV  (Schedule Variance)      = EV - PV        (negative = behind schedule)
--   CPI (Cost Performance Index) = EV / AC        (>1 = under budget)
--   SPI (Schedule Perf. Index)   = EV / PV        (>1 = ahead of schedule)
--   EAC (Estimate At Completion) = BAC / CPI      (classic formula, assumes current CPI holds)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_project_evm(p_project_id UUID, p_as_of_date DATE DEFAULT CURRENT_DATE)
RETURNS TABLE (
  baseline_id UUID,
  baseline_version INT,
  as_of_date DATE,
  bac DECIMAL,
  pv DECIMAL,
  ev DECIMAL,
  ac DECIMAL,
  cv DECIMAL,
  sv DECIMAL,
  cpi DECIMAL,
  spi DECIMAL,
  eac DECIMAL,
  percent_complete DECIMAL,
  last_progress_date DATE
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_baseline RECORD;
  v_progress RECORD;
  v_project RECORD;
  v_pv DECIMAL;
  v_ev DECIMAL;
  v_ac DECIMAL;
BEGIN
  SELECT b.id, b.baseline_version, b.total_baseline_cost
  INTO v_baseline
  FROM project_cost_baselines b
  WHERE b.project_id = p_project_id AND b.is_active = true;

  IF v_baseline IS NULL THEN
    RAISE EXCEPTION 'Project has no active baseline';
  END IF;

  SELECT p.planned_start_date, p.planned_end_date INTO v_project
  FROM projects p WHERE p.id = p_project_id;

  SELECT pe.percent_complete, pe.actual_cost_to_date, pe.entry_date
  INTO v_progress
  FROM project_progress_entries pe
  WHERE pe.project_id = p_project_id
    AND pe.baseline_id = v_baseline.id
    AND pe.entry_date <= p_as_of_date
  ORDER BY pe.entry_date DESC
  LIMIT 1;

  v_ev := v_baseline.total_baseline_cost * COALESCE(v_progress.percent_complete, 0) / 100.0;
  v_ac := COALESCE(v_progress.actual_cost_to_date, 0);

  IF v_project.planned_start_date IS NOT NULL AND v_project.planned_end_date IS NOT NULL
     AND v_project.planned_end_date > v_project.planned_start_date THEN
    v_pv := v_baseline.total_baseline_cost * LEAST(1.0, GREATEST(0.0,
      (p_as_of_date - v_project.planned_start_date)::DECIMAL /
      (v_project.planned_end_date - v_project.planned_start_date)::DECIMAL
    ));
  ELSE
    v_pv := NULL;
  END IF;

  RETURN QUERY SELECT
    v_baseline.id,
    v_baseline.baseline_version,
    p_as_of_date,
    v_baseline.total_baseline_cost,
    v_pv,
    v_ev,
    v_ac,
    v_ev - v_ac,                                            -- CV
    CASE WHEN v_pv IS NULL THEN NULL ELSE v_ev - v_pv END,   -- SV
    CASE WHEN v_ac = 0 THEN NULL ELSE ROUND(v_ev / v_ac, 4) END,  -- CPI
    CASE WHEN v_pv IS NULL OR v_pv = 0 THEN NULL ELSE ROUND(v_ev / v_pv, 4) END, -- SPI
    CASE WHEN v_ac = 0 OR v_ev = 0 THEN v_baseline.total_baseline_cost
         ELSE ROUND(v_baseline.total_baseline_cost / (v_ev / v_ac), 2) END,     -- EAC
    COALESCE(v_progress.percent_complete, 0),
    v_progress.entry_date;
END;
$$;

-- ------------------------------------------------------------
-- get_baseline_history
-- Full version history for a project, with per-version totals, so the UI can
-- render a comparison table (v1 vs v2 vs v3, deltas between them).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_baseline_history(p_project_id UUID)
RETURNS TABLE (
  baseline_id UUID,
  baseline_version INT,
  baseline_type TEXT,
  reason TEXT,
  total_baseline_cost DECIMAL,
  manpower_line_count BIGINT,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  created_by_name TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.id,
    b.baseline_version,
    b.baseline_type,
    b.reason,
    b.total_baseline_cost,
    (SELECT COUNT(*) FROM project_baseline_manpower m WHERE m.baseline_id = b.id),
    b.is_active,
    b.created_at,
    pr.full_name
  FROM project_cost_baselines b
  LEFT JOIN profiles pr ON pr.id = b.created_by
  WHERE b.project_id = p_project_id
  ORDER BY b.baseline_version DESC;
$$;

-- ------------------------------------------------------------
-- check_evm_thresholds
-- Raises a notification to the project owner if CPI or SPI breaches a
-- configurable threshold. Call after log_project_progress(), or wire to a
-- scheduled Edge Function/cron for automatic daily checks.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION check_evm_thresholds(
  p_project_id UUID,
  p_cpi_floor DECIMAL DEFAULT 0.9,
  p_spi_floor DECIMAL DEFAULT 0.9
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_evm RECORD;
  v_owner UUID;
  v_fired BOOLEAN := false;
BEGIN
  SELECT * INTO v_evm FROM get_project_evm(p_project_id) LIMIT 1;
  SELECT owner_id INTO v_owner FROM projects WHERE id = p_project_id;

  IF v_owner IS NULL THEN
    RETURN false;
  END IF;

  IF v_evm.cpi IS NOT NULL AND v_evm.cpi < p_cpi_floor THEN
    INSERT INTO notifications (user_id, title, body, severity)
    VALUES (v_owner, 'Cost Performance Alert',
            format('CPI is %.2f on baseline v%s — project is running over budget.', v_evm.cpi, v_evm.baseline_version),
            'critical');
    v_fired := true;
  END IF;

  IF v_evm.spi IS NOT NULL AND v_evm.spi < p_spi_floor THEN
    INSERT INTO notifications (user_id, title, body, severity)
    VALUES (v_owner, 'Schedule Performance Alert',
            format('SPI is %.2f on baseline v%s — project is behind schedule.', v_evm.spi, v_evm.baseline_version),
            'warning');
    v_fired := true;
  END IF;

  RETURN v_fired;
END;
$$;

REVOKE EXECUTE ON FUNCTION log_project_progress(UUID, DECIMAL, DECIMAL, DATE, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION get_project_evm(UUID, DATE) FROM anon;
REVOKE EXECUTE ON FUNCTION get_baseline_history(UUID) FROM anon;
REVOKE EXECUTE ON FUNCTION check_evm_thresholds(UUID, DECIMAL, DECIMAL) FROM anon;
