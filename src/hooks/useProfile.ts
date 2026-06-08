import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Profile {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  role: "student" | "tutor";
  approved: boolean;
  avatar_url: string | null;
  created_at?: string;
  tutor_notes?: string | null;
}

export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchOrCreateProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      // Try to fetch existing profile
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (!cancelled) {
        if (data && !error) {
          setProfile(data as Profile);
          setLoading(false);
          return;
        }

        // Profile doesn't exist — create one (for users who signed up before the trigger)
        const email = session.user.email?.toLowerCase() || "";
        const isTutor = email === "mallang@mallangprep.com";
        const displayName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || "";

        const { data: newProfile } = await supabase
          .from("profiles")
          .insert({
            user_id: session.user.id,
            email,
            display_name: displayName,
            role: isTutor ? "tutor" : "student",
            approved: isTutor,
          })
          .select()
          .single();

        if (newProfile && !cancelled) {
          setProfile(newProfile as Profile);
        }
        setLoading(false);
      }
    }

    fetchOrCreateProfile();
    return () => { cancelled = true; };
  }, []);

  const refetch = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (data) setProfile(data as Profile);
  };

  return { profile, loading, refetch };
}
