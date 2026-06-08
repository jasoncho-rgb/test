
-- 1. Add tutor_notes to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tutor_notes TEXT;

-- 2. Class logs table
CREATE TABLE public.class_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  tutor_id UUID NOT NULL,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  session_number INT,
  content TEXT,
  homework_assigned TEXT,
  next_plan TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.class_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage own class logs"
ON public.class_logs FOR ALL
TO authenticated
USING (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.classes WHERE classes.id = class_logs.class_id AND classes.tutor_id = auth.uid())
)
WITH CHECK (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.classes WHERE classes.id = class_logs.class_id AND classes.tutor_id = auth.uid())
);

CREATE POLICY "Students can view their class logs"
ON public.class_logs FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.class_members
    WHERE class_members.class_id = class_logs.class_id
    AND class_members.student_id = auth.uid()
  )
);

CREATE TRIGGER update_class_logs_updated_at
  BEFORE UPDATE ON public.class_logs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Homework assignments table
CREATE TABLE public.homework_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  student_id UUID NOT NULL,
  assigned_by UUID NOT NULL,
  class_id UUID REFERENCES public.classes(id) ON DELETE SET NULL,
  due_date DATE,
  blind_review BOOLEAN NOT NULL DEFAULT true,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.homework_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage homework"
ON public.homework_assignments FOR ALL
TO authenticated
USING (public.is_tutor(auth.uid()) AND assigned_by = auth.uid())
WITH CHECK (public.is_tutor(auth.uid()) AND assigned_by = auth.uid());

CREATE POLICY "Students can view own homework"
ON public.homework_assignments FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE TRIGGER update_homework_assignments_updated_at
  BEFORE UPDATE ON public.homework_assignments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4. Homework problems table
CREATE TABLE public.homework_problems (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES public.homework_assignments(id) ON DELETE CASCADE,
  problem_uid TEXT NOT NULL,
  order_index INT NOT NULL DEFAULT 0
);

ALTER TABLE public.homework_problems ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage homework problems"
ON public.homework_problems FOR ALL
TO authenticated
USING (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.homework_assignments WHERE homework_assignments.id = homework_problems.assignment_id AND homework_assignments.assigned_by = auth.uid())
)
WITH CHECK (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.homework_assignments WHERE homework_assignments.id = homework_problems.assignment_id AND homework_assignments.assigned_by = auth.uid())
);

CREATE POLICY "Students can view own homework problems"
ON public.homework_problems FOR SELECT
TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.homework_assignments WHERE homework_assignments.id = homework_problems.assignment_id AND homework_assignments.student_id = auth.uid())
);
