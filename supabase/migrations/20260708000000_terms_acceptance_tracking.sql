-- ============================================================
-- TERMS & CONDITIONS ACCEPTANCE TRACKING
-- ============================================================
-- Kept as its own append-only log (not just a column on profiles) so that
-- if the Terms are revised mid-beta (Section 12 allows this), each
-- version's acceptance is preserved rather than overwritten -- gives a real
-- audit trail of who accepted which version, when.

CREATE TABLE IF NOT EXISTS terms_acceptances (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    document TEXT NOT NULL CHECK (document IN ('terms', 'privacy')),
    version TEXT NOT NULL,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, document, version)
);

CREATE INDEX IF NOT EXISTS idx_terms_acceptances_user ON terms_acceptances(user_id);

ALTER TABLE terms_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY terms_select_own_or_admin ON terms_acceptances
  FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

CREATE POLICY terms_no_direct_insert ON terms_acceptances
  FOR INSERT
  WITH CHECK (is_admin());

CREATE OR REPLACE FUNCTION accept_terms(p_document TEXT, p_version TEXT)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_accepted_at TIMESTAMPTZ;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF p_document NOT IN ('terms', 'privacy') THEN
    RAISE EXCEPTION 'Unknown document type: %', p_document;
  END IF;

  INSERT INTO terms_acceptances (user_id, document, version)
  VALUES (auth.uid(), p_document, p_version)
  ON CONFLICT (user_id, document, version) DO NOTHING;

  SELECT accepted_at INTO v_accepted_at
  FROM terms_acceptances
  WHERE user_id = auth.uid() AND document = p_document AND version = p_version;

  RETURN v_accepted_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION accept_terms(TEXT, TEXT) FROM anon;

CREATE OR REPLACE FUNCTION has_accepted_terms(p_document TEXT, p_version TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM terms_acceptances
    WHERE user_id = auth.uid() AND document = p_document AND version = p_version
  );
$$;

REVOKE EXECUTE ON FUNCTION has_accepted_terms(TEXT, TEXT) FROM anon;
