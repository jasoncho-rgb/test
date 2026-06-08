
CREATE OR REPLACE FUNCTION public.admin_set_user_role(_target_user_id uuid, _role text, _approved boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _caller_email text;
BEGIN
  SELECT LOWER(email) INTO _caller_email FROM public.profiles WHERE user_id = auth.uid();
  IF _caller_email <> 'mallang@mallangprep.com' THEN
    RAISE EXCEPTION 'Only the master admin can change roles';
  END IF;
  IF _role NOT IN ('student', 'tutor') THEN
    RAISE EXCEPTION 'Invalid role';
  END IF;
  UPDATE public.profiles
  SET role = _role, approved = _approved
  WHERE user_id = _target_user_id;
END;
$$;
