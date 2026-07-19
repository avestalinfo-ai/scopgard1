-- ============================================================
-- SAMPLE / TEST DATA — Baseline + EVM end-to-end demo
-- ============================================================
-- Populates one demo project with a full Estimate -> Baseline -> Re-baseline
-- -> Progress -> EVM history so the whole flow can be exercised immediately
-- in cloud mode, without clicking through every step manually first.
--
-- Already applied directly to the live Supabase project (mnzamkodzptdshufemsx)
-- as of 2026-07-07. Included here so it's reproducible / re-runnable against
-- a fresh environment (e.g. a staging project). Uses ON CONFLICT DO NOTHING
-- throughout, so it's safe to re-run.
--
-- NOTE: no auth.users existed at seed time, so owner_id/created_by are left
-- NULL where the column allows it (all do). If you want your own account
-- auto-linked as admin on first sign-up, change the email on employee
-- a0000000-...-001 to your real login email BEFORE signing up in cloud mode
-- -- handle_new_user() auto-links a profile to any employee row with a
-- matching, not-yet-linked email (see supabase/schema.sql).

-- ─── DEMO EMPLOYEES (hierarchy for Org Chart / Employee Directory testing) ──
INSERT INTO employees (id, name, email, phone, job_title, department, role_id, supervisor_id, employment_type, status, hire_date, site_location)
VALUES
  ('a0000000-0000-4000-8000-000000000001', 'Nonso Okafor', 'admin@avescor.com.ng', '+2348030000001', 'Managing Director', 'Management', 'admin', NULL, 'full_time', 'active', '2022-01-10', 'Port Harcourt HQ'),
  ('a0000000-0000-4000-8000-000000000002', 'Chidi Eze', 'chidi.eze@avescor.com.ng', '+2348030000002', 'Site Supervisor', 'Operations', 'field_supervisor', 'a0000000-0000-4000-8000-000000000001', 'full_time', 'active', '2023-03-01', 'IEL Metering Skid Site'),
  ('a0000000-0000-4000-8000-000000000003', 'Amaka Nwosu', 'amaka.nwosu@avescor.com.ng', '+2348030000003', 'QA/QC Inspector', 'Quality', 'quality_inspector', 'a0000000-0000-4000-8000-000000000001', 'full_time', 'active', '2023-06-15', 'IEL Metering Skid Site'),
  ('a0000000-0000-4000-8000-000000000004', 'Emeka Obi', 'emeka.obi@avescor.com.ng', '+2348030000004', 'Blaster/Painter Lead', 'Operations', 'field_operator', 'a0000000-0000-4000-8000-000000000002', 'full_time', 'active', '2023-02-01', 'IEL Metering Skid Site'),
  ('a0000000-0000-4000-8000-000000000005', 'Ifeoma Chukwu', 'ifeoma.chukwu@avescor.com.ng', '+2348030000005', 'Insulation Technician Lead', 'Operations', 'field_operator', 'a0000000-0000-4000-8000-000000000002', 'contract', 'active', '2023-04-10', 'IEL Metering Skid Site')
ON CONFLICT (id) DO NOTHING;

-- ─── DEMO DESIGNATIONS (approved, so they show up in Add Employee dropdowns) ─
INSERT INTO designations (id, title, department, level, description, status, approved_at)
VALUES
  ('b0000000-0000-4000-8000-000000000001', 'Blaster/Painter', 'Operations', 4, 'Surface prep & coating application crew', 'approved', NOW()),
  ('b0000000-0000-4000-8000-000000000002', 'Insulation Technician', 'Operations', 4, 'Insulation & cladding installation crew', 'approved', NOW()),
  ('b0000000-0000-4000-8000-000000000003', 'Site Supervisor', 'Operations', 2, 'Day-to-day site execution oversight', 'approved', NOW()),
  ('b0000000-0000-4000-8000-000000000004', 'QA/QC Inspector', 'Quality', 3, 'Inspection & compliance sign-off', 'approved', NOW())
ON CONFLICT (id) DO NOTHING;

-- ─── DEMO PROJECT ────────────────────────────────────────────────────────────
INSERT INTO projects (id, name, client_name, project_number, location, status, owner_id, planned_start_date, planned_end_date, current_baseline_version, data)
VALUES (
  'c0000000-0000-4000-8000-000000000001',
  'IEL Metering Skid — Corrosion Protection (DEMO)',
  'Integrated Energy Ltd',
  'AVC-2026-014',
  'Port Harcourt, Rivers State',
  'won',
  NULL,
  '2026-03-01',
  '2026-08-31',
  2,
  '{}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ─── BASELINE v1 (initial — locked at contract win, 2026-03-01) ─────────────
INSERT INTO project_cost_baselines (id, project_id, baseline_version, baseline_type, reason, total_baseline_cost, snapshot_source, is_active, created_at)
VALUES (
  'd0000000-0000-4000-8000-000000000001',
  'c0000000-0000-4000-8000-000000000001',
  1, 'initial', NULL, 18500000,
  '{"manpower_source": "estimation", "note": "seed data"}'::jsonb,
  false,
  '2026-03-01 09:00:00+01'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO project_baseline_manpower (baseline_id, employee_id, designation, baseline_daily_rate, baseline_team_output_m2, baseline_number_of_workers, baseline_total_cost, notes)
VALUES
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000004', 'Blaster/Painter', 15000, 120, 4, 8100000, 'Full contract duration, 135 days'),
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000005', 'Insulation Technician', 18000, 80, 3, 7290000, 'Full contract duration, 135 days'),
  ('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002', 'Site Supervisor', 30000, 0, 1, 3110000, 'Full contract duration, ~104 effective days')
ON CONFLICT DO NOTHING;

-- ─── BASELINE v2 (rebaseline — scope variation, 2026-05-10) ─────────────────
INSERT INTO project_cost_baselines (id, project_id, baseline_version, baseline_type, reason, total_baseline_cost, snapshot_source, is_active, created_at)
VALUES (
  'd0000000-0000-4000-8000-000000000002',
  'c0000000-0000-4000-8000-000000000001',
  2, 'rebaseline',
  'Client approved Variation Order VO-003 — added 2 additional storage tanks to insulation scope, +1 QA inspector for expanded coverage.',
  24750000,
  '{"manpower_source": "estimation", "note": "seed data"}'::jsonb,
  true,
  '2026-05-10 11:30:00+01'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO project_baseline_manpower (baseline_id, employee_id, designation, baseline_daily_rate, baseline_team_output_m2, baseline_number_of_workers, baseline_total_cost, notes)
VALUES
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000004', 'Blaster/Painter', 15000, 120, 5, 10125000, 'Increased to 5-man crew after VO-003'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000005', 'Insulation Technician', 18000, 80, 4, 9720000, 'Increased to 4-man crew for 2 additional tanks'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'Site Supervisor', 30000, 0, 1, 3110000, 'Unchanged'),
  ('d0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', 'QA/QC Inspector', 20000, 0, 1, 1795000, 'Added post-VO-003 for expanded scope coverage')
ON CONFLICT DO NOTHING;

-- ─── PROGRESS ENTRIES (spread across the project timeline, before + after the
-- rebaseline, so get_project_evm()/get_baseline_history() have real data) ───
INSERT INTO project_progress_entries (project_id, baseline_id, entry_date, percent_complete, actual_cost_to_date, notes)
VALUES
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '2026-03-15', 5,  1050000, 'Mobilization + blasting started on tank 1'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '2026-04-01', 14, 2650000, 'Blasting complete tanks 1-2, coating started'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '2026-04-15', 22, 4200000, 'Coating tank 2 complete, insulation mobilized'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', '2026-05-01', 29, 5750000, 'Insulation started tank 1, VO-003 under discussion'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', '2026-05-20', 24, 6400000, 'VO-003 approved, additional crew mobilized'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', '2026-06-05', 34, 8550000, 'Insulation tank 1 complete, tank 3 (new scope) started'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', '2026-06-20', 46, 10900000, 'Coating tank 3 in progress, QA inspections passing'),
  ('c0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', '2026-07-01', 55, 13100000, 'Tank 4 blasting started, on track against revised baseline')
ON CONFLICT (project_id, baseline_id, entry_date) DO NOTHING;
