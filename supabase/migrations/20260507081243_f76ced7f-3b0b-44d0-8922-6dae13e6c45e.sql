
-- Update handle_new_user trigger to recognize multiple master/admin emails
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _email text := LOWER(COALESCE(NEW.email, ''));
  _is_admin boolean := _email IN ('mallang@mallangprep.com', 'sarahprk@umich.edu');
BEGIN
  INSERT INTO public.profiles (user_id, email, display_name, role, approved)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
    CASE WHEN _is_admin THEN 'tutor' ELSE 'student' END,
    CASE WHEN _is_admin THEN true ELSE false END
  );
  RETURN NEW;
END;
$function$;

-- Promote sarahprk@umich.edu if she already exists
UPDATE public.profiles
SET role = 'tutor', approved = true
WHERE LOWER(email) = 'sarahprk@umich.edu';

-- RPC for master admin to change roles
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
  SET role = _role::user_role, approved = _approved
  WHERE user_id = _target_user_id;
END;
$$;
