
-- Add zoom_link to classes
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS zoom_link text;

-- Create class announcements table
CREATE TABLE IF NOT EXISTS public.class_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  tutor_id uuid NOT NULL,
  title text NOT NULL,
  content text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.class_announcements ENABLE ROW LEVEL SECURITY;

-- Students in the class can read announcements
CREATE POLICY "Students can view class announcements"
  ON public.class_announcements FOR SELECT
  TO authenticated
  USING (
    public.is_class_member(class_id, auth.uid())
    OR public.is_tutor(auth.uid())
  );

-- Tutors can manage announcements
CREATE POLICY "Tutors can manage announcements"
  ON public.class_announcements FOR ALL
  TO authenticated
  USING (public.is_tutor(auth.uid()))
  WITH CHECK (public.is_tutor(auth.uid()));
