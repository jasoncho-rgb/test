import { useState, useCallback, useEffect } from "react";
import { useProfile } from "@/hooks/useProfile";
import { supabase } from "@/integrations/supabase/client";
import AuthPage from "@/pages/AuthPage";
import PendingApproval from "@/pages/PendingApproval";
import TutorDashboard from "@/pages/TutorDashboard";
import StudentSurveyForm from "@/components/StudentSurveyForm";
import StudentDashboard from "@/pages/StudentDashboard";

function AuthenticatedApp({ onLogout }: { onLogout: () => void }) {
  const { profile, loading, refetch } = useProfile();
  const [surveyDone, setSurveyDone] = useState<boolean | null>(null);
  // Track if user has "seen" approved status and clicked continue
  const [readyForDashboard, setReadyForDashboard] = useState(false);

  useEffect(() => {
    if (profile?.role === "student" && profile.approved) {
      supabase
        .from("student_surveys")
        .select("id")
        .eq("student_id", profile.user_id)
        .maybeSingle()
        .then(({ data }) => setSurveyDone(!!data));
    }
  }, [profile]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  // Tutor → tutor dashboard
  if (profile?.role === "tutor") {
    return <TutorDashboard onLogout={onLogout} profile={profile} />;
  }

  // Student not approved → pending screen
  if (profile && !profile.approved) {
    return <PendingApproval status="pending" onRefresh={refetch} onLogout={onLogout} />;
  }

  // Approved but survey not done yet
  if (profile && profile.approved && surveyDone === false) {
    return (
      <StudentSurveyForm
        studentId={profile.user_id}
        onComplete={() => setSurveyDone(true)}
      />
    );
  }

  // Still checking survey
  if (surveyDone === null && profile?.approved) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  // Survey done, show approval confirmation once then dashboard
  if (profile && profile.approved && surveyDone && !readyForDashboard) {
    return (
      <PendingApproval
        status="approved"
        onRefresh={refetch}
        onLogout={onLogout}
        onContinue={() => setReadyForDashboard(true)}
      />
    );
  }

  // Student dashboard
  if (profile && profile.approved && surveyDone && readyForDashboard) {
    return <StudentDashboard profile={profile} onLogout={onLogout} />;
  }

  return null;
}

export default function Index() {
  const [authed, setAuthed] = useState(false);
  const handleAuth = useCallback(() => setAuthed(true), []);
  const handleLogout = useCallback(() => setAuthed(false), []);

  if (!authed) {
    return <AuthPage onAuth={handleAuth} />;
  }

  return <AuthenticatedApp onLogout={handleLogout} />;
}
