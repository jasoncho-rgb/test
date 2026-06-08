import { useState, useCallback, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { GameProvider } from "@/contexts/GameContext";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { BookOpen, ClipboardList, GraduationCap, LogOut, Calculator, FileText, BookMarked, PlayCircle, Sparkles } from "lucide-react";

import StudentDashboardHome from "@/components/student/StudentDashboardHome";
import StudentQuestionBank from "@/components/student/StudentQuestionBank";
import StudentMathBank from "@/components/student/StudentMathBank";
import StudentPastExamBank from "@/components/student/StudentPastExamBank";
import StudentAssignments from "@/components/student/StudentAssignments";
import StudentClass from "@/components/student/StudentClass";
import VocabBankView from "@/components/VocabBankView";
import LecturesView from "@/components/LecturesView";
import ConsultingView from "@/components/ConsultingView";
import StudentProfile from "@/pages/StudentProfile";
import HomeworkSolver from "@/pages/HomeworkSolver";
import HomeworkBlindReview from "@/pages/HomeworkBlindReview";
import WrongAnswerReview from "@/pages/WrongAnswerReview";

interface Props {
  profile: Profile;
  onLogout: () => void;
}

interface HomeworkAssignment {
  id: string;
  note: string | null;
  due_date: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  problem_uids: string[];
  created_at?: string;
}

type View = 
  | { type: "main" }
  | { type: "profile" }
  | { type: "solving"; assignment: HomeworkAssignment }
  | { type: "blind_review"; assignment: HomeworkAssignment }
  | { type: "wrong_answer_review"; questionId: string }
  | { type: "single_question"; questionId: string; explanationsReleased?: boolean };

export default function StudentDashboard({ profile, onLogout }: Props) {
  const [tab, setTab] = useState("english");
  const [view, setView] = useState<View>({ type: "main" });
  const [currentProfile, setCurrentProfile] = useState(profile);
  const [dataVersion, setDataVersion] = useState(0);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    onLogout();
  };

  const handleStartSolving = useCallback((assignment: HomeworkAssignment) => {
    if (assignment.status === "blind_review_ready") {
      setView({ type: "blind_review", assignment });
    } else {
      setView({ type: "solving", assignment });
    }
  }, []);

  // Track assignments for explanation release check
  const [allAssignments, setAllAssignments] = useState<HomeworkAssignment[]>([]);

  const loadAssignments = useCallback(async () => {
    const [hwRes, probRes] = await Promise.all([
      supabase.from("homework_assignments")
        .select("id, note, due_date, status, blind_review, explanations_released")
        .eq("student_id", profile.user_id),
      supabase.from("homework_problems")
        .select("problem_uid, assignment_id")
        .eq("homework_assignments.student_id", profile.user_id),
    ]);
    const assignmentProblems: Record<string, string[]> = {};
    if (probRes.data) {
      for (const row of probRes.data as any[]) {
        if (!assignmentProblems[row.assignment_id]) assignmentProblems[row.assignment_id] = [];
        assignmentProblems[row.assignment_id].push(row.problem_uid);
      }
    }
    if (hwRes.data) {
      setAllAssignments(hwRes.data.map((a: any) => ({
        ...a,
        problem_uids: assignmentProblems[a.id] || [],
      })));
    }
  }, [profile.user_id]);

  useEffect(() => { loadAssignments(); }, [loadAssignments]);

  const handleNavigateToQuestion = useCallback((questionId: string) => {
    // Check if this question belongs to an assignment with explanations released
    const releasedAssignment = allAssignments.find(
      a => a.explanations_released && a.problem_uids.includes(questionId)
    );
    setView({
      type: "single_question",
      questionId,
      ...(releasedAssignment ? { explanationsReleased: true } : {}),
    } as any);
  }, [allAssignments]);

  const handleSolvingComplete = useCallback(() => {
    loadAssignments();
    setDataVersion((v) => v + 1);
    setView({ type: "main" });
  }, [loadAssignments]);

  const handleBlindReviewComplete = useCallback(() => {
    loadAssignments();
    setDataVersion((v) => v + 1);
    setView({ type: "main" });
  }, [loadAssignments]);

  const handleViewBlindReview = useCallback((assignment: HomeworkAssignment) => {
    setView({ type: "blind_review", assignment });
  }, []);

  const handleWrongAnswerReview = useCallback((questionId: string) => {
    setView({ type: "wrong_answer_review", questionId });
  }, []);

  const handleProfileUpdate = useCallback(async () => {
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("user_id", profile.user_id)
      .maybeSingle();
    if (data) setCurrentProfile(data as Profile);
  }, [profile.user_id]);

  // Full-page views
  if (view.type === "profile") {
    return (
      <StudentProfile
        profile={currentProfile}
        onBack={() => setView({ type: "main" })}
        onProfileUpdate={handleProfileUpdate}
      />
    );
  }

  if (view.type === "solving") {
    return (
      <HomeworkSolver
        profile={currentProfile}
        assignment={view.assignment}
        onExit={() => setView({ type: "main" })}
        onComplete={handleSolvingComplete}
      />
    );
  }

  if (view.type === "blind_review") {
    return (
      <HomeworkBlindReview
        profile={currentProfile}
        assignment={view.assignment}
        onExit={() => setView({ type: "main" })}
        onComplete={handleBlindReviewComplete}
      />
    );
  }

  if (view.type === "wrong_answer_review") {
    return (
      <WrongAnswerReview
        profile={currentProfile}
        questionId={view.questionId}
        assignments={allAssignments}
        onExit={() => setView({ type: "main" })}
      />
    );
  }

  if (view.type === "single_question") {
    // Create a virtual single-question assignment for the solver
    const singleAssignment: HomeworkAssignment = {
      id: `single_${view.questionId}`,
      note: null,
      due_date: null,
      status: "pending",
      blind_review: false,
      explanations_released: view.explanationsReleased || false,
      problem_uids: [view.questionId],
    };
    return (
      <HomeworkSolver
        profile={currentProfile}
        assignment={singleAssignment}
        onExit={() => setView({ type: "main" })}
        onComplete={() => setView({ type: "main" })}
      />
    );
  }

  return (
    <GameProvider>
      <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setView({ type: "profile" })}
            className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center hover:bg-primary/20 transition-colors"
          >
            <span className="text-lg">🐻</span>
          </button>
          <div>
            <p className="text-xs text-muted-foreground">안녕하세요 👋</p>
            <h1 className="text-lg font-display font-bold">{currentProfile.display_name || "학생"}</h1>
          </div>
        </div>
        <button onClick={handleLogout} className="text-muted-foreground hover:text-foreground transition-colors">
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      {/* Tabs */}
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <div className="border-b bg-card px-4">
          <TabsList className="bg-transparent h-auto p-0 gap-1">
            <TabsTrigger value="english" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <BookOpen className="w-4 h-4" /> English
            </TabsTrigger>
            <TabsTrigger value="math" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <Calculator className="w-4 h-4" /> Math
            </TabsTrigger>
            <TabsTrigger value="past" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <FileText className="w-4 h-4" /> 기출
            </TabsTrigger>
            <TabsTrigger value="assignments" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <ClipboardList className="w-4 h-4" /> 숙제
            </TabsTrigger>
            <TabsTrigger value="class" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <GraduationCap className="w-4 h-4" /> 클래스
            </TabsTrigger>
            <TabsTrigger value="vocab" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <BookMarked className="w-4 h-4" /> 단어장
            </TabsTrigger>
            <TabsTrigger value="lectures" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <PlayCircle className="w-4 h-4" /> 인강
            </TabsTrigger>
            <TabsTrigger value="consulting" className="data-[state=active]:bg-primary/10 data-[state=active]:text-primary rounded-lg px-3 py-2 gap-1.5 text-sm">
              <Sparkles className="w-4 h-4" /> 학습/입시 컨설팅
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="p-4 max-w-[1400px] mx-auto">
          <TabsContent value="english">
            <StudentQuestionBank key={`english-${currentProfile.user_id}-${dataVersion}`} profile={currentProfile} onStartSolving={handleStartSolving} onNavigateToQuestion={handleNavigateToQuestion} onViewBlindReview={handleViewBlindReview} onWrongAnswerReview={handleWrongAnswerReview} />
          </TabsContent>
          <TabsContent value="math">
            <StudentMathBank key={`math-${currentProfile.user_id}-${dataVersion}`} profile={currentProfile} onStartSolving={handleStartSolving} onNavigateToQuestion={handleNavigateToQuestion} onViewBlindReview={handleViewBlindReview} onWrongAnswerReview={handleWrongAnswerReview} />
          </TabsContent>
          <TabsContent value="past">
            <StudentPastExamBank />
          </TabsContent>
          <TabsContent value="assignments">
            <StudentAssignments key={`assignments-${currentProfile.user_id}-${dataVersion}`} profile={currentProfile} onStartSolving={handleStartSolving} onViewBlindReview={handleViewBlindReview} />
          </TabsContent>
          <TabsContent value="class">
            <StudentClass profile={currentProfile} />
          </TabsContent>
          <TabsContent value="vocab">
            <VocabBankView />
          </TabsContent>
          <TabsContent value="lectures">
            <LecturesView />
          </TabsContent>
          <TabsContent value="consulting">
            <ConsultingView />
          </TabsContent>
        </div>
      </Tabs>
      </div>
    </GameProvider>
  );
}
