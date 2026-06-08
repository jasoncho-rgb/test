ALTER TABLE public.question_statuses
ADD COLUMN IF NOT EXISTS time_spent_seconds integer;