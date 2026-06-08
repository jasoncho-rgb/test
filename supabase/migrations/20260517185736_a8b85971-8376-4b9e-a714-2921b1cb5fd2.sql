-- 1. profiles.plan
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan text NOT NULL DEFAULT 'managed';

-- Validation via trigger (not CHECK constraint, per guidelines)
CREATE OR REPLACE FUNCTION public.validate_profile_plan()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.plan NOT IN ('managed', 'self_study') THEN
    RAISE EXCEPTION 'Invalid plan: %, must be managed or self_study', NEW.plan;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_profile_plan_trigger ON public.profiles;
CREATE TRIGGER validate_profile_plan_trigger
BEFORE INSERT OR UPDATE OF plan ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.validate_profile_plan();

-- 2. topics table
CREATE TABLE IF NOT EXISTS public.topics (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  subject text NOT NULL,              -- 'english' | 'math'
  unit_number int NOT NULL,
  unit_name text NOT NULL,
  topic_number text NOT NULL,         -- e.g. '3.6'
  topic_name text NOT NULL,
  estimated_minutes int NOT NULL DEFAULT 25,
  order_index int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject, topic_number)
);

ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view topics"
ON public.topics FOR SELECT TO authenticated USING (true);

CREATE POLICY "Tutors can manage topics"
ON public.topics FOR ALL TO authenticated
USING (public.is_tutor(auth.uid()))
WITH CHECK (public.is_tutor(auth.uid()));

CREATE TRIGGER update_topics_updated_at
BEFORE UPDATE ON public.topics
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_topics_subject_order ON public.topics (subject, unit_number, order_index);

-- 3. topic_problems
CREATE TABLE IF NOT EXISTS public.topic_problems (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  problem_uid text NOT NULL,
  order_index int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (topic_id, problem_uid)
);

ALTER TABLE public.topic_problems ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view topic_problems"
ON public.topic_problems FOR SELECT TO authenticated USING (true);

CREATE POLICY "Tutors can manage topic_problems"
ON public.topic_problems FOR ALL TO authenticated
USING (public.is_tutor(auth.uid()))
WITH CHECK (public.is_tutor(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_topic_problems_topic ON public.topic_problems (topic_id);

-- 4. self-study daily plans
CREATE TABLE IF NOT EXISTS public.self_study_daily_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id uuid NOT NULL,
  plan_date date NOT NULL DEFAULT CURRENT_DATE,
  topic_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, plan_date)
);

ALTER TABLE public.self_study_daily_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students manage own daily plans"
ON public.self_study_daily_plans FOR ALL TO authenticated
USING (student_id = auth.uid())
WITH CHECK (student_id = auth.uid());

CREATE POLICY "Tutors view all daily plans"
ON public.self_study_daily_plans FOR SELECT TO authenticated
USING (public.is_tutor(auth.uid()));

CREATE TRIGGER update_self_study_daily_plans_updated_at
BEFORE UPDATE ON public.self_study_daily_plans
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_ssdp_student_date ON public.self_study_daily_plans (student_id, plan_date DESC);

-- 5. Extend homework RLS to support self-assignment
CREATE POLICY "Students can self-assign homework"
ON public.homework_assignments FOR INSERT TO authenticated
WITH CHECK (student_id = auth.uid() AND assigned_by = auth.uid());

CREATE POLICY "Students can update own self-assigned homework"
ON public.homework_assignments FOR UPDATE TO authenticated
USING (student_id = auth.uid() AND assigned_by = auth.uid())
WITH CHECK (student_id = auth.uid() AND assigned_by = auth.uid());

CREATE POLICY "Students can add problems to own self-assignment"
ON public.homework_problems FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.homework_assignments ha
  WHERE ha.id = homework_problems.assignment_id
    AND ha.student_id = auth.uid()
    AND ha.assigned_by = auth.uid()
));