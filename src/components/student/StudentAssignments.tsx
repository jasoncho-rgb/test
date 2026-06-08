import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { ClipboardList, Play, CheckCircle2, Clock, Eye, ChevronRight } from "lucide-react";
import { getAssignmentResultSummary, isReviewCompleteStatus } from "@/lib/homeworkFlow";
import { loadQuestionBank } from "@/lib/question-bank";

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

interface Props {
  profile: Profile;
  onStartSolving?: (assignment: HomeworkAssignment) => void;
  onViewBlindReview?: (assignment: HomeworkAssignment) => void;
}

export default function StudentAssignments({ profile, onStartSolving, onViewBlindReview }: Props) {
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [solvedCounts, setSolvedCounts] = useState<Record<string, number>>({});
  const [reviewedCounts, setReviewedCounts] = useState<Record<string, number>>({});
  const [resultSummary, setResultSummary] = useState<Record<string, { correct: number; wrong: number; total: number }>>({});

  useEffect(() => {
    const load = async () => {
      const { data: hwData } = await supabase
        .from("homework_assignments")
        .select("id, note, due_date, status, blind_review, explanations_released, created_at")
        .eq("student_id", profile.user_id)
        .order("created_at", { ascending: false });

      if (!hwData) { setLoading(false); return; }

      const ids = hwData.map((h: any) => h.id);
      const [probRes, questionList] = await Promise.all([
        supabase
        .from("homework_problems")
        .select("assignment_id, problem_uid")
        .in("assignment_id", ids),
        loadQuestionBank("mixed"),
      ]);
      const probData = probRes.data;

      const problemMap: Record<string, string[]> = {};
      if (probData) {
        for (const p of probData) {
          if (!problemMap[p.assignment_id]) problemMap[p.assignment_id] = [];
          problemMap[p.assignment_id].push(p.problem_uid);
        }
      }

      const allProblemUids = probData?.map(p => p.problem_uid) || [];

      // Load question statuses for progress
      if (allProblemUids.length > 0) {
        const { data: statusData } = await supabase
          .from("question_statuses")
          .select("question_id, status, student_answer")
          .eq("student_id", profile.user_id)
          .in("question_id", allProblemUids);

        const statusMap: Record<string, { status: string; answer: string | null }> = {};
        if (statusData) {
          for (const s of statusData) {
            statusMap[s.question_id] = { status: s.status, answer: s.student_answer };
          }
        }

        // Count solved/reviewed per assignment (same logic as StudentQuestionBank)
        const solved: Record<string, number> = {};
        const reviewed: Record<string, number> = {};
        for (const [assignmentId, uids] of Object.entries(problemMap)) {
          solved[assignmentId] = uids.filter(uid => {
            const entry = statusMap[uid];
            return entry?.answer != null;
          }).length;
          reviewed[assignmentId] = uids.filter(uid => isReviewCompleteStatus(statusMap[uid]?.status)).length;
        }
        setSolvedCounts(solved);
        setReviewedCounts(reviewed);

        const qMap = new Map(questionList.map((q) => [q.id, q]));
        const summaryMap: Record<string, { correct: number; wrong: number; total: number }> = {};
        for (const [assignmentId, uids] of Object.entries(problemMap)) {
          const statusEntries = new Map(uids.map((uid) => [uid, { answer: statusMap[uid]?.answer ?? null }]));
          summaryMap[assignmentId] = getAssignmentResultSummary({ problem_uids: uids }, statusEntries as any, qMap);
        }
        setResultSummary(summaryMap);
      }

      setAssignments(
        hwData.map((a: any) => ({
          ...a,
          problem_uids: problemMap[a.id] || [],
        }))
      );
      setLoading(false);
    };
    load();
  }, [profile.user_id]);

  const formatAssignmentDate = (dateStr: string | undefined | null) => {
    if (!dateStr) return "숙제";
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} 숙제`;
  };

  const formatDueDate = (dateStr: string | null) => {
    if (!dateStr) return "마감 없음";
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${d.getMinutes().toString().padStart(2, "0")}`;
  };

  const isOverdue = (dateStr: string | null) => {
    if (!dateStr) return false;
    return new Date(dateStr).getTime() < Date.now();
  };

  const getTimeLeft = (dateStr: string | null) => {
    if (!dateStr) return null;
    const diff = new Date(dateStr).getTime() - Date.now();
    if (diff <= 0) return null;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${mins}m left`;
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  const pending = assignments.filter(a => a.status === "pending" || a.status === "in_progress");
  const blindReviewReady = assignments.filter(a => a.status === "blind_review_ready");
  const completed = assignments.filter(a => a.status === "completed");

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-display font-bold">숙제</h2>

      {assignments.length === 0 ? (
        <div className="bg-card border rounded-xl p-8 text-center space-y-3">
          <ClipboardList className="w-10 h-10 mx-auto text-muted-foreground" />
          <p className="text-muted-foreground">아직 배정된 숙제가 없어요.</p>
        </div>
      ) : (
        <>
          {pending.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-display font-semibold text-muted-foreground">📋 문제 풀기</p>
              {pending.map(a => {
                const timeLeft = getTimeLeft(a.due_date);
                const total = a.problem_uids.length;
                const solved = solvedCounts[a.id] || 0;
                return (
                  <div key={a.id} className="bg-card border rounded-xl p-4 space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-display font-semibold text-sm">{formatAssignmentDate(a.created_at)}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {timeLeft || formatDueDate(a.due_date)}
                          {isOverdue(a.due_date) && <span className="text-destructive font-bold ml-1">마감 지남</span>}
                        </p>
                      </div>
                     <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 font-display font-bold">
                        {solved}/{total} 완료
                      </span>
                    </div>
                    {total > 0 && (
                      <div className="w-full bg-muted rounded-full h-1.5">
                        <div
                          className="bg-primary h-1.5 rounded-full transition-all"
                          style={{ width: `${(solved / total) * 100}%` }}
                        />
                      </div>
                    )}
                    {onStartSolving && (
                      <button
                        onClick={() => onStartSolving(a)}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-display font-semibold hover:bg-primary/90 transition-colors"
                      >
                        <Play className="w-4 h-4" />
                        {a.status === "in_progress" ? "이어서 풀기" : "풀기 시작"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {blindReviewReady.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-display font-semibold text-muted-foreground">👀 블라인드 리뷰</p>
              {blindReviewReady.map(a => (
                <div key={a.id} className="bg-card border border-amber-500/30 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-display font-semibold text-sm">{formatAssignmentDate(a.created_at)}</p>
                      <p className="text-xs text-muted-foreground">{resultSummary[a.id]?.correct ?? 0}/{a.problem_uids.length}개 맞음 · {(resultSummary[a.id]?.wrong ?? 0)}개 오답 찾기</p>
                    </div>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 font-display font-bold">
                      리뷰 대기
                    </span>
                  </div>
                  {onStartSolving && (
                    <button
                      onClick={() => onStartSolving({ ...a, status: "blind_review_ready" })}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-display font-semibold hover:bg-amber-600 transition-colors"
                    >
                      👀 블라인드 리뷰 시작
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {completed.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-display font-semibold text-muted-foreground">✅ 완료</p>
              {completed.map(a => {
                const total = a.problem_uids.length;
                const solved = solvedCounts[a.id] || 0;
                const reviewed = reviewedCounts[a.id] || 0;
                return (
                  <button
                    key={a.id}
                    onClick={() => onViewBlindReview?.(a)}
                    className="w-full bg-card border rounded-xl p-4 space-y-3 text-left hover:border-primary/30 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-display font-semibold text-sm">{formatAssignmentDate(a.created_at)}</p>
                        <p className="text-xs text-muted-foreground">{total}문제 완료</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      </div>
                    </div>
                    {/* Progress bars */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground w-12">풀이</span>
                        <div className="flex-1 bg-muted rounded-full h-1.5">
                          <div className="bg-primary h-1.5 rounded-full" style={{ width: `${total > 0 ? (solved / total) * 100 : 0}%` }} />
                        </div>
                        <span className="text-[10px] text-muted-foreground w-8 text-right">{solved}/{total}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-muted-foreground w-12">리뷰</span>
                        <div className="flex-1 bg-muted rounded-full h-1.5">
                          <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: `${total > 0 ? (reviewed / total) * 100 : 0}%` }} />
                        </div>
                        <span className="text-[10px] text-muted-foreground w-8 text-right">{reviewed}/{total}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
