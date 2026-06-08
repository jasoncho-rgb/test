
-- Step 1: Create classes table
CREATE TABLE public.classes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tutor_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage own classes"
ON public.classes FOR ALL
TO authenticated
USING (public.is_tutor(auth.uid()) AND tutor_id = auth.uid())
WITH CHECK (public.is_tutor(auth.uid()) AND tutor_id = auth.uid());

CREATE TRIGGER update_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Step 2: Create class_members table
CREATE TABLE public.class_members (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL,
  joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (class_id, student_id)
);

ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tutors can manage class members"
ON public.class_members FOR ALL
TO authenticated
USING (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.classes WHERE classes.id = class_members.class_id AND classes.tutor_id = auth.uid())
)
WITH CHECK (
  public.is_tutor(auth.uid()) AND
  EXISTS (SELECT 1 FROM public.classes WHERE classes.id = class_members.class_id AND classes.tutor_id = auth.uid())
);

CREATE POLICY "Students can view own memberships"
ON public.class_members FOR SELECT
TO authenticated
USING (student_id = auth.uid());

-- Step 3: Now add student view policy for classes (class_members exists)
CREATE POLICY "Students can view their classes"
ON public.classes FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.class_members
    WHERE class_members.class_id = classes.id
    AND class_members.student_id = auth.uid()
  )
);
