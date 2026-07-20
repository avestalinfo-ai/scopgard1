-- ============================================================
-- PHASE 4: Org Chart / reportsTo / Onboarding / Analytics — SCHEMA
-- ============================================================

-- Onboarding checklist progress, keyed per-user. Kept as a flexible jsonb map
-- (e.g. {"created_first_project": true, "invited_teammate": false, ...})
-- rather than fixed columns, since the checklist steps will likely change
-- during the beta period.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS onboarding_progress JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ------------------------------------------------------------
-- update_onboarding_step
-- Lets a user mark a single onboarding checklist step complete/incomplete
-- on their own profile. SECURITY DEFINER only so we can enforce
-- "own profile only" regardless of the existing profiles RLS shape.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_onboarding_step(p_step_key TEXT, p_completed BOOLEAN DEFAULT true)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_progress JSONB;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  UPDATE profiles
  SET onboarding_progress = jsonb_set(
    COALESCE(onboarding_progress, '{}'::jsonb),
    ARRAY[p_step_key],
    to_jsonb(p_completed),
    true
  )
  WHERE id = auth.uid()
  RETURNING onboarding_progress INTO v_progress;

  IF v_progress IS NULL THEN
    RAISE EXCEPTION 'Profile not found for current user';
  END IF;

  RETURN v_progress;
END;
$$;

REVOKE EXECUTE ON FUNCTION update_onboarding_step(TEXT, BOOLEAN) FROM anon;

-- ------------------------------------------------------------
-- get_analytics_summary
-- One-call aggregate for a company-wide analytics dashboard panel.
-- Non-admins are scoped to projects they own or are a member of.
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_analytics_summary()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_scope UUID[];
  v_result JSONB;
BEGIN
  IF is_admin() THEN
    SELECT array_agg(id) INTO v_project_scope FROM projects;
  ELSE
    SELECT array_agg(DISTINCT p.id) INTO v_project_scope
    FROM projects p
    LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = auth.uid()
    WHERE p.owner_id = auth.uid() OR pm.user_id = auth.uid();
  END IF;

  v_project_scope := COALESCE(v_project_scope, ARRAY[]::UUID[]);

  SELECT jsonb_build_object(
    'projects_total', (SELECT COUNT(*) FROM projects WHERE id = ANY(v_project_scope)),
    'projects_by_status', (
      SELECT COALESCE(jsonb_object_agg(status, cnt), '{}'::jsonb)
      FROM (
        SELECT status, COUNT(*) AS cnt FROM projects
        WHERE id = ANY(v_project_scope)
        GROUP BY status
      ) s
    ),
    'baselines_total', (
      SELECT COUNT(*) FROM project_cost_baselines WHERE project_id = ANY(v_project_scope)
    ),
    'projects_without_baseline', (
      SELECT COUNT(*) FROM projects
      WHERE id = ANY(v_project_scope) AND current_baseline_version = 0
    ),
    'pending_designations', (
      SELECT COUNT(*) FROM designations WHERE status = 'pending'
    ),
    'certifications_expiring_30d', (
      SELECT COUNT(*) FROM certifications
      WHERE expiry_date IS NOT NULL
        AND expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
    ),
    'certifications_expired', (
      SELECT COUNT(*) FROM certifications WHERE status = 'expired'
    ),
    'open_leave_requests', (
      SELECT COUNT(*) FROM leave_requests WHERE status = 'pending'
    ),
    'employees_active', (
      SELECT COUNT(*) FROM employees WHERE status = 'active'
    ),
    'recent_activity', (
      SELECT COALESCE(jsonb_agg(row_to_json(e) ORDER BY e.created_at DESC), '[]'::jsonb)
      FROM (
        SELECT event_type, user_name, project_id, created_at
        FROM usage_events
        WHERE project_id = ANY(v_project_scope) OR project_id IS NULL
        ORDER BY created_at DESC
        LIMIT 10
      ) e
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION get_analytics_summary() FROM anon;
