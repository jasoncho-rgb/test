CREATE POLICY "Students can update own homework status"
ON public.homework_assignments
FOR UPDATE
TO authenticated
USING (student_id = auth.uid())
WITH CHECK (student_id = auth.uid());