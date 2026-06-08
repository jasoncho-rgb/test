ALTER TABLE public.question_statuses ADD COLUMN IF NOT EXISTS confidence_level integer;
ALTER TABLE public.question_statuses ADD COLUMN IF NOT EXISTS review_note text;