
-- Create a security definer function to check if user is tutor (avoids recursion)
CREATE OR REPLACE FUNCTION public.is_tutor(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = _user_id AND role = 'tutor'
  );
$$;

-- Drop old recursive policies
DROP POLICY IF EXISTS "Tutors can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Tutors can update any profile" ON public.profiles;

-- Recreate with security definer function
CREATE POLICY "Tutors can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.is_tutor(auth.uid()));

CREATE POLICY "Tutors can update any profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (public.is_tutor(auth.uid()));
