-- ============================================================
-- BASELINE + EVM INTEGRATION — PHASE 3: SCHEMA
-- ============================================================

-- Optional linear schedule window, used to compute a schedule-based Planned Value.
-- Nullable: projects without a schedule can still track EVM using percent-complete only
-- (PV will simply be null/unavailable until dates are set).
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS planned_start_date DATE,
  ADD COLUMN IF NOT EXISTS planned_end_date DATE;

-- Progress entries: periodic reporting of % complete + actual cost incurred,
-- always tied to the baseline version that was active when reported (so EVM
-- stays correct even after a re-baseline changes the BAC retroactively).
CREATE TABLE IF NOT EXISTS project_progress_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    baseline_id UUID NOT NULL REFERENCES project_cost_baselines(id) ON DELETE CASCADE,
    entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
    percent_complete DECIMAL NOT NULL CHECK (percent_complete >= 0 AND percent_complete <= 100),
    actual_cost_to_date DECIMAL NOT NULL CHECK (actual_cost_to_date >= 0),
    notes TEXT,
    created_by UUID REFERENCES auth.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (project_id, baseline_id, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_progress_project_date ON project_progress_entries(project_id, entry_date DESC);

ALTER TABLE project_progress_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY progress_select_member ON project_progress_entries
  FOR SELECT
  USING (
    is_admin()
    OR EXISTS (SELECT 1 FROM projects p WHERE p.id = project_progress_entries.project_id AND p.owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = project_progress_entries.project_id AND pm.user_id = auth.uid())
  );

-- Progress entries are written via the log_project_progress() function (permission-checked
-- there), so direct table writes stay admin-only just like the baseline tables.
CREATE POLICY progress_write_admin_only ON project_progress_entries
  FOR INSERT
  WITH CHECK (is_admin());

CREATE POLICY progress_update_admin_only ON project_progress_entries
  FOR UPDATE
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY progress_delete_admin_only ON project_progress_entries
  FOR DELETE
  USING (is_admin());
