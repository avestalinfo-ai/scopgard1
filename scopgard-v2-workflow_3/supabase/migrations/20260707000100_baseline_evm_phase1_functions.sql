-- ============================================================
-- BASELINE + EVM INTEGRATION — PHASE 1: FUNCTIONS
-- ============================================================

-- Shared permission check: who is allowed to (re)baseline a project?
-- admin OR project owner OR a project_member with senior_estimator/estimator role
CREATE OR REPLACE FUNCTION can_manage_baseline(p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    is_admin()
    OR EXISTS (SELECT 1 FROM projects p WHERE p.id = p_project_id AND p.owner_id = auth.uid())
    OR (
      current_role_id() IN ('senior_estimator', 'estimator')
      AND EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p_project_id AND pm.user_id = auth.uid())
    );
$$;

-- ------------------------------------------------------------
-- create_initial_baseline
-- Call once per project (typically on contract win). Fails if a baseline already exists.
-- p_manpower: jsonb array of objects:
--   [{ "employee_id": uuid|null, "designation": text, "baseline_daily_rate": numeric,
--      "baseline_team_output_m2": numeric, "baseline_number_of_workers": int,
--      "baseline_total_cost": numeric, "notes": text }]
-- p_snapshot_source: raw jsonb snapshot of the estimation state used, stored for audit/history
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_initial_baseline(
  p_project_id UUID,
  p_manpower JSONB,
  p_reason TEXT DEFAULT NULL,
  p_snapshot_source JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_baseline_id UUID;
  v_existing_version INT;
  v_total_cost DECIMAL;
  v_item JSONB;
BEGIN
  IF NOT can_manage_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to create a baseline for this project';
  END IF;

  SELECT current_baseline_version INTO v_existing_version
  FROM projects WHERE id = p_project_id
  FOR UPDATE;

  IF v_existing_version IS NULL THEN
    RAISE EXCEPTION 'Project % not found', p_project_id;
  END IF;

  IF v_existing_version > 0 THEN
    RAISE EXCEPTION 'Project already has a baseline (version %). Use create_rebaseline() instead.', v_existing_version;
  END IF;

  SELECT COALESCE(SUM((elem->>'baseline_total_cost')::DECIMAL), 0)
  INTO v_total_cost
  FROM jsonb_array_elements(p_manpower) elem;

  INSERT INTO project_cost_baselines (
    project_id, baseline_version, baseline_type, reason,
    total_baseline_cost, snapshot_source, is_active, created_by
  ) VALUES (
    p_project_id, 1, 'initial', p_reason,
    v_total_cost, p_snapshot_source, true, auth.uid()
  )
  RETURNING id INTO v_baseline_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_manpower)
  LOOP
    INSERT INTO project_baseline_manpower (
      baseline_id, employee_id, designation, baseline_daily_rate,
      baseline_team_output_m2, baseline_number_of_workers, baseline_total_cost, notes
    ) VALUES (
      v_baseline_id,
      NULLIF(v_item->>'employee_id', '')::UUID,
      v_item->>'designation',
      (v_item->>'baseline_daily_rate')::DECIMAL,
      (v_item->>'baseline_team_output_m2')::DECIMAL,
      (v_item->>'baseline_number_of_workers')::INTEGER,
      (v_item->>'baseline_total_cost')::DECIMAL,
      v_item->>'notes'
    );
  END LOOP;

  UPDATE projects SET current_baseline_version = 1, updated_at = NOW() WHERE id = p_project_id;

  INSERT INTO usage_events (user_id, project_id, event_type, event_metadata)
  VALUES (auth.uid(), p_project_id, 'baseline_created',
          jsonb_build_object('baseline_id', v_baseline_id, 'version', 1, 'type', 'initial'));

  RETURN v_baseline_id;
END;
$$;

-- ------------------------------------------------------------
-- create_rebaseline
-- Deactivates the current active baseline and creates the next version.
-- p_reason is MANDATORY (enforced here and by the CHECK constraint on the table).
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_rebaseline(
  p_project_id UUID,
  p_reason TEXT,
  p_manpower JSONB,
  p_snapshot_source JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_baseline_id UUID;
  v_current_version INT;
  v_new_version INT;
  v_total_cost DECIMAL;
  v_item JSONB;
BEGIN
  IF NOT can_manage_baseline(p_project_id) THEN
    RAISE EXCEPTION 'Not authorized to re-baseline this project';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'A reason is required to re-baseline a project';
  END IF;

  SELECT current_baseline_version INTO v_current_version
  FROM projects WHERE id = p_project_id
  FOR UPDATE;

  IF v_current_version IS NULL THEN
    RAISE EXCEPTION 'Project % not found', p_project_id;
  END IF;

  IF v_current_version = 0 THEN
    RAISE EXCEPTION 'Project has no baseline yet. Use create_initial_baseline() first.';
  END IF;

  v_new_version := v_current_version + 1;

  -- Deactivate the currently active baseline
  UPDATE project_cost_baselines
  SET is_active = false
  WHERE project_id = p_project_id AND is_active = true;

  SELECT COALESCE(SUM((elem->>'baseline_total_cost')::DECIMAL), 0)
  INTO v_total_cost
  FROM jsonb_array_elements(p_manpower) elem;

  INSERT INTO project_cost_baselines (
    project_id, baseline_version, baseline_type, reason,
    total_baseline_cost, snapshot_source, is_active, created_by
  ) VALUES (
    p_project_id, v_new_version, 'rebaseline', p_reason,
    v_total_cost, p_snapshot_source, true, auth.uid()
  )
  RETURNING id INTO v_baseline_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_manpower)
  LOOP
    INSERT INTO project_baseline_manpower (
      baseline_id, employee_id, designation, baseline_daily_rate,
      baseline_team_output_m2, baseline_number_of_workers, baseline_total_cost, notes
    ) VALUES (
      v_baseline_id,
      NULLIF(v_item->>'employee_id', '')::UUID,
      v_item->>'designation',
      (v_item->>'baseline_daily_rate')::DECIMAL,
      (v_item->>'baseline_team_output_m2')::DECIMAL,
      (v_item->>'baseline_number_of_workers')::INTEGER,
      (v_item->>'baseline_total_cost')::DECIMAL,
      v_item->>'notes'
    );
  END LOOP;

  UPDATE projects SET current_baseline_version = v_new_version, updated_at = NOW() WHERE id = p_project_id;

  INSERT INTO usage_events (user_id, project_id, event_type, event_metadata)
  VALUES (auth.uid(), p_project_id, 'baseline_rebaselined',
          jsonb_build_object('baseline_id', v_baseline_id, 'version', v_new_version, 'type', 'rebaseline', 'reason', p_reason));

  -- Notify project owner + members of the rebaseline (Phase 3 will build richer notification content)
  INSERT INTO notifications (user_id, title, body, severity)
  SELECT DISTINCT owner_id, 'Project Re-baselined',
         'Baseline v' || v_new_version || ' created. Reason: ' || p_reason, 'warning'
  FROM projects WHERE id = p_project_id AND owner_id IS NOT NULL;

  RETURN v_baseline_id;
END;
$$;

-- ------------------------------------------------------------
-- get_active_baseline — convenience read function returning the active baseline + manpower
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_active_baseline(p_project_id UUID)
RETURNS TABLE (
  baseline_id UUID,
  baseline_version INT,
  baseline_type TEXT,
  reason TEXT,
  total_baseline_cost DECIMAL,
  created_at TIMESTAMPTZ,
  manpower JSONB
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.id, b.baseline_version, b.baseline_type, b.reason, b.total_baseline_cost, b.created_at,
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(m) - 'baseline_id')
       FROM project_baseline_manpower m WHERE m.baseline_id = b.id),
      '[]'::jsonb
    )
  FROM project_cost_baselines b
  WHERE b.project_id = p_project_id AND b.is_active = true;
$$;

-- Baseline mutation functions should only be callable by signed-in users, never anon
REVOKE EXECUTE ON FUNCTION create_initial_baseline(UUID, JSONB, TEXT, JSONB) FROM anon;
REVOKE EXECUTE ON FUNCTION create_rebaseline(UUID, TEXT, JSONB, JSONB) FROM anon;
REVOKE EXECUTE ON FUNCTION get_active_baseline(UUID) FROM anon;
