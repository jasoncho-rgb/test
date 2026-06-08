ALTER TABLE public.question_statuses
ADD COLUMN IF NOT EXISTS reason_wrong TEXT,
ADD COLUMN IF NOT EXISTS passage_summary TEXT,
ADD COLUMN IF NOT EXISTS option_explanations JSONB DEFAULT '{}'::jsonb;