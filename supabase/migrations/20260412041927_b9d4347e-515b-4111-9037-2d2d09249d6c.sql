
CREATE TABLE public.goodnotes_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  course text NOT NULL,
  link text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course)
);

ALTER TABLE public.goodnotes_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Students can view own goodnotes links"
ON public.goodnotes_links FOR SELECT
TO authenticated
USING (student_id = auth.uid());

CREATE POLICY "Tutors can manage all goodnotes links"
ON public.goodnotes_links FOR ALL
TO authenticated
USING (is_tutor(auth.uid()))
WITH CHECK (is_tutor(auth.uid()));

CREATE TRIGGER update_goodnotes_links_updated_at
BEFORE UPDATE ON public.goodnotes_links
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
