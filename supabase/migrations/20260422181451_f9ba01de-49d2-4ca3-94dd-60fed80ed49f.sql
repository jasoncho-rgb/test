ALTER TABLE public.question_statuses
ADD COLUMN IF NOT EXISTS review_time_spent_seconds integer;