
-- Create a security definer function to check class membership without RLS recursion
CREATE OR REPLACE FUNCTION public.is_class_member(_user_id uuid, _class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.class_members
    WHERE student_id = _user_id AND class_id = _class_id
  )
$$;

-- Drop problematic policies
DROP POLICY IF EXISTS "Students can view their classes" ON public.classes;
DROP POLICY IF EXISTS "Students can view own memberships" ON public.class_members;
DROP POLICY IF EXISTS "Students can view their class logs" ON public.class_logs;

-- Recreate without recursion
CREATE POLICY "Students can view their classes"
ON public.classes
FOR SELECT
TO authenticated
USING (public.is_class_member(auth.uid(), id));

CREATE POLICY "Students can view own memberships"
ON public.class_members
FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Students can view their class logs"
ON public.class_logs
FOR SELECT
TO authenticated
USING (public.is_class_member(auth.uid(), class_id));
