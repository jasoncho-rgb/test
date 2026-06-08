
CREATE TABLE public.student_surveys (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL UNIQUE,
  grade TEXT NOT NULL,
  sat_experience TEXT NOT NULL,
  recent_sat_score TEXT,
  rw_approach TEXT NOT NULL,
  hardest_part_rw TEXT NOT NULL,
  wrong_answer_behavior TEXT NOT NULL,
  explain_wrong TEXT NOT NULL,
  explain_abcd_confidence TEXT NOT NULL,
  blind_review_experience TEXT NOT NULL,
  hardest_digital_sat TEXT NOT NULL,
  time_management TEXT NOT NULL,
  harder_section_behavior TEXT NOT NULL,
  learning_style TEXT NOT NULL,
  writing_homework_pref TEXT NOT NULL,
  weekly_study_hours TEXT NOT NULL,
  main_goal TEXT NOT NULL,
  frustrations TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.student_surveys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own survey"
ON public.student_surveys FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Students can insert own survey"
ON public.student_surveys FOR INSERT
TO authenticated
WITH CHECK (student_id = auth.uid());

CREATE POLICY "Students can update own survey"
ON public.student_surveys FOR UPDATE
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Tutors can view all surveys"
ON public.student_surveys FOR SELECT
TO authenticated
USING (public.is_tutor(auth.uid()));

CREATE TRIGGER update_student_surveys_updated_at
  BEFORE UPDATE ON public.student_surveys
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
