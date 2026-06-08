
CREATE TABLE public.question_statuses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL,
  question_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unattempted',
  student_answer TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (student_id, question_id)
);

ALTER TABLE public.question_statuses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own statuses"
ON public.question_statuses FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Students can upsert own statuses"
ON public.question_statuses FOR INSERT
TO authenticated
WITH CHECK (student_id = auth.uid());

CREATE POLICY "Students can update own statuses"
ON public.question_statuses FOR UPDATE
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Tutors can view all statuses"
ON public.question_statuses FOR SELECT
TO authenticated
USING (public.is_tutor(auth.uid()));

CREATE POLICY "Tutors can manage all statuses"
ON public.question_statuses FOR ALL
TO authenticated
USING (public.is_tutor(auth.uid()))
WITH CHECK (public.is_tutor(auth.uid()));

CREATE INDEX idx_question_statuses_student ON public.question_statuses(student_id);
CREATE INDEX idx_question_statuses_question ON public.question_statuses(question_id);

CREATE TRIGGER update_question_statuses_updated_at
  BEFORE UPDATE ON public.question_statuses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
