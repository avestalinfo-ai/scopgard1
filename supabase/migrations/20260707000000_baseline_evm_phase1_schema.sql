-- ============================================================
-- BASELINE + EVM INTEGRATION — PHASE 1: SCHEMA
-- Applied to Supabase project: mnzamkodzptdshufemsx (Scopgard)
-- ============================================================

-- 1. Projects enhancement
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS current_baseline_version INTEGER NOT NULL DEFAULT 0;
-- NOTE: projects.status already exists in this schema (draft/review/approved/submitted/won/lost)
-- so we do not touch it here.

-- 2. Main Baselines Table
CREATE TABLE IF NOT EXISTS project_cost_baselines (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    baseline_version INTEGER NOT NULL,
    baseline_type TEXT NOT NULL CHECK (baseline_type IN ('initial', 'rebaseline')),
    reason TEXT,
    total_baseline_cost DECIMAL,
    snapshot_source JSONB DEFAULT '{}'::jsonb,  -- raw estimation snapshot at time of (re)baseline
    is_active BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id),
    UNIQUE (project_id, baseline_version)
);

-- Enforce reason is mandatory for rebaselines at the DB level (belt-and-suspenders w/ app layer)
ALTER TABLE project_cost_baselines
  ADD CONSTRAINT rebaseline_requires_reason
  CHECK (baseline_type = 'initial' OR (reason IS NOT NULL AND length(trim(reason)) > 0));

-- Enforce only one active baseline per project
CREATE UNIQUE INDEX IF NOT EXISTS one_active_baseline_per_project
  ON project_cost_baselines (project_id)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_baselines_project ON project_cost_baselines(project_id);

-- 3. Baseline Details (Manpower Snapshot)
CREATE TABLE IF NOT EXISTS project_baseline_manpower (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    baseline_id UUID NOT NULL REFERENCES project_cost_baselines(id) ON DELETE CASCADE,
    employee_id UUID REFERENCES employees(id),
    designation TEXT,
    baseline_daily_rate DECIMAL,
    baseline_team_output_m2 DECIMAL,
    baseline_number_of_workers INTEGER,
    baseline_total_cost DECIMAL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_baseline_manpower_baseline ON project_baseline_manpower(baseline_id);

-- ============================================================
-- RLS — following the same pattern as project_snapshots
-- (owner / project_member / admin can read & write; only admin can delete)
-- ============================================================
ALTER TABLE project_cost_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_baseline_manpower ENABLE ROW LEVEL SECURITY;

CREATE POLICY baselines_select_member ON project_cost_baselines
  FOR SELECT
  USING (
    is_admin()
    OR EXISTS (SELECT 1 FROM projects p WHERE p.id = project_cost_baselines.project_id AND p.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = project_cost_baselines.project_id AND pm.user_id = auth.uid())
  );

-- Direct INSERT/UPDATE is blocked for normal members; baselines should only be created via the
-- SECURITY DEFINER functions below, which perform their own permission checks.
CREATE POLICY baselines_write_admin_only ON project_cost_baselines
  FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY baselines_update_admin_only ON project_cost_baselines
  FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY baselines_delete_admin_only ON project_cost_baselines
  FOR DELETE
  USING (is_admin());

CREATE POLICY baseline_manpower_select_member ON project_baseline_manpower
  FOR SELECT
  USING (
    is_admin()
    OR EXISTS (
      SELECT 1 FROM project_cost_baselines b
      JOIN projects p ON p.id = b.project_id
      WHERE b.id = project_baseline_manpower.baseline_id
        AND (p.owner_id = auth.uid()
             OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = auth.uid()))
    )
  );

CREATE POLICY baseline_manpower_write_admin_only ON project_baseline_manpower
  FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY baseline_manpower_delete_admin_only ON project_baseline_manpower
  FOR DELETE
  USING (is_admin());
