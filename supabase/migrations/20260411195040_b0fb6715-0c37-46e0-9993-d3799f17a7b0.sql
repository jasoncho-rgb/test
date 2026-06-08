
ALTER TABLE public.classes
  ADD COLUMN start_date date,
  ADD COLUMN end_date date,
  ADD COLUMN schedule_time text,
  ADD COLUMN max_students integer DEFAULT 10;
