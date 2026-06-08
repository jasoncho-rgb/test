import { useState, useEffect, useMemo, useCallback } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { Flame, Zap, Coins, Trophy, Lock, Eye, CheckCircle2, ClipboardList, BookOpen, ArrowRight, ExternalLink } from "lucide-react";
import {
  BankQuestion,
  QUESTION_TYPE_NAMES,
  DIFFICULTIES,
  FILE_TITLES,
  QuestionStatus,
  STATUS_LABELS,
  STATUS_COLORS,
  STATUS_DOT_COLORS,
  parseBankQuestions,
} from "@/data/questionBankTypes";
import { rawToScaledScore, questionTypes } from "@/data/scoring";
import { toast } from "sonner";
import { getAssignmentResultSummary, getDisplayQuestionStatus, isReviewCompleteStatus } from "@/lib/homeworkFlow";
import { inferQuestionSubject } from "@/lib/question-bank";

interface HomeworkAssignmentForSolving {
  id: string;
  note: string | null;
  due_date: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  problem_uids: string[];
}

interface Props {
  profile?: Profile;
  studentId?: string;
  viewOnly?: boolean;
  onStartSolving?: (assignment: HomeworkAssignmentForSolving) => void;
  onNavigateToQuestion?: (questionId: string) => void;
  onViewBlindReview?: (assignment: HomeworkAssignmentForSolving) => void;
  onWrongAnswerReview?: (questionId: string) => void;
}

interface QuestionStatusRecord {
  question_id: string;
  status: string;
  student_answer: string | null;
  confidence_level: number | null;
  review_note: string | null;
}

interface StatusEntry {
  status: QuestionStatus;
  answer: string | null;
  confidence_level: number | null;
  review_note: string | null;
  time_spent_seconds?: number | null;
  original_answer?: string | null;
  reason_wrong?: string | null;
  passage_summary?: string | null;
  option_explanations?: any;
}

const formatSecondsLabel = (seconds: number | null | undefined) => {
  const value = seconds ?? 0;
  if (value < 60) return `${value}초`;
  const minutes = Math.floor(value / 60);
  const remain = value % 60;
  return remain === 0 ? `${minutes}분` : `${minutes}분 ${remain}초`;
};

interface HomeworkAssignment {
  id: string;
  note: string | null;
  due_date: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  problem_uids: string[];
  created_at: string;
}


const courseTabs = [
  { name: "Foundation", displayName: "Module 1", count: 718 },
  { name: "Advanced", displayName: "Module 2", count: 936 },
];

const STATUS_ORDER: QuestionStatus[] = [
  "correct", "wrong", "confused", "assigned", "explained", "reviewed", "unattempted",
];

type LeftTab = "homework" | "progress";

export default function StudentQuestionBank({ profile, studentId: propStudentId, viewOnly = false, onStartSolving, onNavigateToQuestion, onViewBlindReview, onWrongAnswerReview }: Props) {
  const effectiveUserId = propStudentId || profile?.user_id || "";
  const [activeTab, setActiveTab] = useState(0);
  const [leftTab, setLeftTab] = useState<LeftTab>("homework");
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [statuses, setStatuses] = useState<Map<string, StatusEntry>>(new Map());
  const [reviewPopup, setReviewPopup] = useState<BankQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [goodnotesLinks, setGoodnotesLinks] = useState<Map<string, string>>(new Map());
  const [explanationPopup, setExplanationPopup] = useState<BankQuestion | null>(null);
  const [tutorDetailPopup, setTutorDetailPopup] = useState<BankQuestion | null>(null);

  const loadData = useCallback(async () => {
    const [questionsRes, statusesRes, hwProblemsRes, assignmentsRes, linksRes] = await Promise.all([
      fetch("/questionBank.json").then(r => r.json()),
      supabase
        .from("question_statuses")
        .select("question_id, status, student_answer, confidence_level, review_note, time_spent_seconds, original_answer, reason_wrong, passage_summary, option_explanations")
        .eq("student_id", effectiveUserId),
      supabase
        .from("homework_problems")
        .select("problem_uid, assignment_id, homework_assignments!inner(student_id, status)")
        .eq("homework_assignments.student_id", effectiveUserId),
      supabase
        .from("homework_assignments")
        .select("id, note, due_date, status, blind_review, explanations_released, created_at")
        .eq("student_id", effectiveUserId)
        .order("created_at", { ascending: false }),
      supabase
        .from("goodnotes_links")
        .select("course, link")
        .eq("student_id", effectiveUserId),
    ]);
    setBankQuestions(parseBankQuestions(questionsRes));

    if (linksRes.data) {
      const linkMap = new Map<string, string>();
      for (const row of linksRes.data) linkMap.set(row.course, row.link);
      setGoodnotesLinks(linkMap);
    }

    const assignmentProblems: Record<string, string[]> = {};
    if (hwProblemsRes.data) {
      for (const row of hwProblemsRes.data as any[]) {
        if (inferQuestionSubject(row.problem_uid) !== "english") continue;
        if (!assignmentProblems[row.assignment_id]) assignmentProblems[row.assignment_id] = [];
        assignmentProblems[row.assignment_id].push(row.problem_uid);
      }
    }

    if (assignmentsRes.data) {
      setAssignments(
        assignmentsRes.data.map((a: any) => ({
          ...a,
          problem_uids: assignmentProblems[a.id] || [],
        }))
      );
    }

    const statusMap = new Map<string, StatusEntry>();

    // Build set of question IDs that belong to incomplete assignments
    const incompleteHwUids = new Set<string>();
    if (hwProblemsRes.data) {
      for (const row of hwProblemsRes.data as any[]) {
        if (inferQuestionSubject(row.problem_uid) !== "english") continue;
        const assignment = row.homework_assignments;
        if (assignment && (assignment.status === "pending" || assignment.status === "in_progress")) {
          incompleteHwUids.add(row.problem_uid);
        }
      }
    }

    // Load actual question statuses first
    if (statusesRes.data) {
      for (const row of statusesRes.data as any[]) {
          if (inferQuestionSubject(row.question_id) !== "english") continue;
          statusMap.set(row.question_id, { status: row.status as QuestionStatus, answer: row.student_answer, confidence_level: row.confidence_level, review_note: row.review_note, time_spent_seconds: row.time_spent_seconds, original_answer: row.original_answer, reason_wrong: row.reason_wrong, passage_summary: row.passage_summary, option_explanations: row.option_explanations });
        }
    }

    // Override: force "assigned" for questions in incomplete homework (keep answer for display)
    for (const uid of incompleteHwUids) {
      const existing = statusMap.get(uid);
      statusMap.set(uid, { status: "assigned", answer: existing?.answer || null, confidence_level: null, review_note: null });
    }
    setStatuses(statusMap);
    setLoading(false);
  }, [effectiveUserId]);

  useEffect(() => { loadData(); }, [loadData]);

  const activeFileTitle = courseTabs[activeTab]?.name as typeof FILE_TITLES[number] | undefined;

  const filtered = useMemo(
    () => bankQuestions.filter(q => q.fileTitle === activeFileTitle),
    [bankQuestions, activeFileTitle]
  );

  const grid = useMemo(() => {
    const map: Record<number, Record<string, BankQuestion[]>> = {};
    for (const q of filtered) {
      if (!map[q.questionType]) map[q.questionType] = { E: [], M: [], H: [] };
      map[q.questionType][q.difficulty].push(q);
    }
    for (const typeId in map) {
      for (const diff of DIFFICULTIES) {
        map[Number(typeId)][diff].sort((a, b) => a.questionNumber - b.questionNumber);
      }
    }
    return map;
  }, [filtered]);

  const maxRows = useMemo(() => {
    let max = 0;
    for (const typeId in grid) {
      for (const diff of DIFFICULTIES) {
        max = Math.max(max, grid[Number(typeId)][diff]?.length || 0);
      }
    }
    return max;
  }, [grid]);

  const typeIds = Object.keys(QUESTION_TYPE_NAMES).map(Number);

  const summary = useMemo(() => {
    const counts: Record<QuestionStatus, number> = {
      unattempted: 0, assigned: 0, correct: 0, wrong: 0,
      confused: 0, explained: 0, reviewed: 0,
    };
    for (const q of filtered) {
      const s = statuses.get(q.id)?.status || "unattempted";
      counts[s]++;
    }
    return counts;
  }, [filtered, statuses]);

  const totalQ = filtered.length;
  const attempted = totalQ - summary.unattempted - summary.assigned;
  const correctCount = summary.correct;
  const scaledScore = rawToScaledScore(correctCount);

  const typeAccuracy = questionTypes.map(type => {
    const typeQs = filtered.filter(q => q.questionType === type.id);
    const typeCorrect = typeQs.filter(q => statuses.get(q.id)?.status === "correct").length;
    const typeAttempted = typeQs.filter(q => {
      const s = statuses.get(q.id)?.status;
      return s && s !== "unattempted" && s !== "assigned";
    }).length;
    return {
      ...type,
      correct: typeCorrect,
      total: typeAttempted,
      pct: typeAttempted > 0 ? Math.round((typeCorrect / typeAttempted) * 100) : null,
    };
  });

  const calibrationPct = 0;

  const getQuestionStatus = (q: BankQuestion | undefined): QuestionStatus | null => {
    if (!q) return null;
    const assignment = assignments.find((a) => a.problem_uids.includes(q.id)) || null;
    return getDisplayQuestionStatus(statuses.get(q.id), assignment);
  };

  const getCellColor = (q: BankQuestion | undefined) => {
    if (!q) return "";
    const status = getQuestionStatus(q);
    if (!status) return "";
    return STATUS_COLORS[status];
  };

  const getCellContent = (q: BankQuestion | undefined) => {
    if (!q) return null;
    const status = getQuestionStatus(q);
    if (status === "unattempted") return <span className="text-foreground/40 text-[8px]">—</span>;
    if (status === "assigned") {
      const answer = statuses.get(q.id)?.answer;
      return answer
        ? <span className="font-bold text-[9px] text-white">{answer}</span>
        : <span className="text-white text-[8px] font-bold">★</span>;
    }
    const entry = statuses.get(q.id);
    return <span className="font-bold text-[9px] text-white">{entry?.answer ?? "—"}</span>;
  };

  const canClick = (q: BankQuestion | undefined) => {
    if (!q) return false;
    const status = getQuestionStatus(q);
    if (viewOnly) return status !== "unattempted";
    return status !== "unattempted";
  };

  const handleCellClick = (q: BankQuestion) => {
    if (viewOnly) {
      setTutorDetailPopup(q);
      return;
    }
    const status = getQuestionStatus(q);
    if (status === "reviewed") {
      // Find the assignment this question belongs to
      const reviewedAssignment = assignments.find(a => a.problem_uids.includes(q.id));
      if (reviewedAssignment && onViewBlindReview) {
        onViewBlindReview(reviewedAssignment);
        return;
      }
      // Fallback to popup if no assignment found
      setReviewPopup(q);
      return;
    }
    // For correct/explained cells, show explanation popup instead of navigating
    if ((status === "correct" || status === "explained") && assignments.some(a => a.explanations_released && a.problem_uids.includes(q.id))) {
      const releasedAssignment = assignments.find(
        a => a.explanations_released && a.problem_uids.includes(q.id)
      );
      if (releasedAssignment) {
        setExplanationPopup(q);
        return;
      }
    }
    // For wrong/confused cells, open wrong answer review
    if ((status === "wrong" || status === "confused" || status === "explained") && onWrongAnswerReview) {
      onWrongAnswerReview(q.id);
      return;
    }
    if (onNavigateToQuestion) {
      onNavigateToQuestion(q.id);
    }
  };

  // Assignment helpers
  const pendingAssignments = useMemo(() => {
    return assignments.filter(a => a.status === "pending" || a.status === "in_progress");
  }, [assignments]);

  const blindReviewReadyAssignments = useMemo(() => {
    return assignments.filter(a => a.status === "blind_review_ready");
  }, [assignments]);

  const completedAssignments = useMemo(() => {
    return assignments.filter(a => a.status === "completed");
  }, [assignments]);

  const getAssignmentProgress = (a: HomeworkAssignment) => {
    const total = a.problem_uids.length;
    const answered = a.problem_uids.filter(uid => {
      const entry = statuses.get(uid);
      return entry?.answer != null;
    }).length;
    // For blind review progress, count questions where status is not "assigned" 
    // (i.e. they went through blind review and got final status)
      const blindReviewed = a.problem_uids.filter(uid => isReviewCompleteStatus(statuses.get(uid)?.status)).length;
    return { answered, blindReviewed, total };
  };

  const isAllSolved = (a: HomeworkAssignment) => {
    const { answered, total } = getAssignmentProgress(a);
    return total > 0 && answered === total;
  };

  const formatAssignmentDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const month = d.getMonth() + 1;
    const day = d.getDate();
    return `${month}/${day} 숙제`;
  };

  const formatDueDate = (dateStr: string | null) => {
    if (!dateStr) return "마감 없음";
    const d = new Date(dateStr);
    const month = d.getMonth() + 1;
    const day = d.getDate();
    const hour = d.getHours();
    const min = d.getMinutes().toString().padStart(2, "0");
    return `${month}/${day} ${hour}:${min}`;
  };

  const isDueSoon = (dateStr: string | null) => {
    if (!dateStr) return false;
    const due = new Date(dateStr);
    const now = new Date();
    const diff = due.getTime() - now.getTime();
    return diff > 0 && diff < 24 * 60 * 60 * 1000;
  };

  const isOverdue = (dateStr: string | null) => {
    if (!dateStr) return false;
    return new Date(dateStr).getTime() < Date.now();
  };

  const startBlindReview = (a: HomeworkAssignment) => {
    if (onStartSolving) {
      onStartSolving({ ...a, status: "blind_review_ready" });
    }
  };

  return (
    <div className="w-full">
      {/* Tabs */}
      <div className="flex gap-0 border-b border-border mb-4 overflow-x-auto">
        {courseTabs.map((tab, i) => (
          <button
            key={tab.name}
            onClick={() => setActiveTab(i)}
            className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-1 ${
              activeTab === i
                ? "bg-card text-foreground border-border -mb-px"
                : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
            }`}
          >
            {tab.displayName}
            <span className="text-xs text-muted-foreground ml-1">({tab.count})</span>
          </button>
        ))}
      </div>

      {/* Main layout */}
      <div className={`grid grid-cols-1 ${viewOnly ? "" : "lg:grid-cols-[260px_1fr]"} gap-4`}>
        {!viewOnly && <>
        {/* Left panel with tabs */}
        <div className="space-y-0">
          <div className="flex border border-border rounded-t-xl overflow-hidden">
            <button
              onClick={() => setLeftTab("homework")}
              className={`flex-1 px-3 py-2 text-xs font-display font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                leftTab === "homework"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              숙제
              {pendingAssignments.length > 0 && (
                <span className="bg-destructive text-destructive-foreground text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
                  {pendingAssignments.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setLeftTab("progress")}
              className={`flex-1 px-3 py-2 text-xs font-display font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                leftTab === "progress"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              진도 현황
            </button>
          </div>

          <div className="border border-t-0 border-border rounded-b-xl bg-card">
            {leftTab === "homework" ? (
              <div className="p-3 space-y-3 max-h-[70vh] overflow-y-auto">
                {pendingAssignments.length === 0 && blindReviewReadyAssignments.length === 0 && completedAssignments.length === 0 ? (
                  <div className="text-center py-6 space-y-2">
                    <ClipboardList className="w-8 h-8 mx-auto text-muted-foreground" />
                    <p className="text-xs text-muted-foreground">배정된 숙제가 없어요</p>
                  </div>
                ) : (
                  <>
                    {pendingAssignments.map(a => {
                        const allSolved = isAllSolved(a);
                        const result = getAssignmentResultSummary(a, statuses as any, new Map(bankQuestions.map((q) => [q.id, q])));
                      const timeLeft = a.due_date ? (() => {
                        const diff = new Date(a.due_date).getTime() - Date.now();
                        if (diff <= 0) return null; // overdue
                        const hours = Math.floor(diff / (1000 * 60 * 60));
                        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                        if (hours >= 24) {
                          const days = Math.floor(hours / 24);
                          return `${days}일 ${hours % 24}시간 남음`;
                        }
                        return hours > 0 ? `${hours}시간 ${mins}분 남음` : `${mins}분 남음`;
                      })() : null;

                      return (
                        <div key={a.id} className="rounded-xl border border-border p-3 space-y-2">
                          <div className="flex items-center gap-3">
                            <p className="text-sm font-display font-semibold truncate flex-1">
                              {a.note || formatAssignmentDate(a.created_at)}
                            </p>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-display font-bold shrink-0 ${
                              isOverdue(a.due_date)
                                ? "bg-destructive/20 text-destructive"
                                : isDueSoon(a.due_date)
                                ? "bg-amber-500/20 text-amber-600"
                                : "bg-muted text-muted-foreground"
                            }`}>
                              {isOverdue(a.due_date) ? "마감 지남" : timeLeft || formatDueDate(a.due_date)}
                            </span>
                          </div>

                          {/* Progress breakdown */}
                          {(() => {
                            const { answered, blindReviewed, total } = getAssignmentProgress(a);
                            const solvePct = total > 0 ? Math.round((answered / total) * 100) : 0;
                            const brPct = total > 0 ? Math.round((blindReviewed / total) * 100) : 0;
                            return (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[10px]">
                                  <span className="text-muted-foreground font-display">총 {total}문제</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-muted-foreground font-display w-14 shrink-0">문제 풀기</span>
                                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                                    <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${solvePct}%` }} />
                                  </div>
                                  <span className="text-[10px] font-display font-bold text-foreground w-12 text-right">{answered}/{total}</span>
                                </div>
                                {a.blind_review && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-muted-foreground font-display w-14 shrink-0">블라인드</span>
                                    <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                                      <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${brPct}%` }} />
                                    </div>
                                    <span className="text-[10px] font-display font-bold text-foreground w-12 text-right">{blindReviewed}/{total}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* Start solving / blind review button */}
                          {!allSolved && onStartSolving && (
                            <button
                              onClick={() => onStartSolving(a)}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                              {a.status === "in_progress" ? "이어서 풀기" : "풀기 시작"}
                            </button>
                          )}

                          {allSolved && a.blind_review && (
                            <>
                              <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-body text-amber-700">
                                <span className="font-display font-bold">{result.correct}/{result.total}개 맞음</span>
                                <span className="ml-1">· {result.wrong}개 오답 찾기</span>
                              </div>
                            <button
                              onClick={() => {
                                if (onStartSolving) {
                                  onStartSolving({ ...a, status: "blind_review_ready" });
                                } else {
                                  startBlindReview(a);
                                }
                              }}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              블라인드 리뷰 시작
                            </button>
                            </>
                          )}

                          {allSolved && !a.blind_review && onStartSolving && (
                            <button
                              onClick={() => onStartSolving(a)}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              숙제 제출하기
                            </button>
                          )}
                        </div>
                      );
                    })}

                    {blindReviewReadyAssignments.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <p className="text-[10px] text-muted-foreground font-display mb-2">👀 블라인드 리뷰</p>
                        {blindReviewReadyAssignments.map(a => {
                          const { answered, total } = getAssignmentProgress(a);
                          return (
                            <div key={a.id} className="rounded-lg border border-amber-500/30 p-2.5 space-y-2 bg-amber-500/5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-display font-semibold truncate flex-1">
                                  {a.note || formatAssignmentDate(a.created_at)}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-display font-bold bg-amber-500/20 text-amber-600 shrink-0">리뷰 대기</span>
                              </div>
                              {(() => {
                                const result = getAssignmentResultSummary(a, statuses as any, new Map(bankQuestions.map((q) => [q.id, q])));
                                return <p className="text-[10px] text-muted-foreground font-display">{result.correct}/{result.total}개 맞음 · {result.wrong}개 오답 찾기</p>;
                              })()}
                              {onStartSolving && (
                                <button
                                  onClick={() => onStartSolving({ ...a, status: "blind_review_ready" })}
                                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-white text-xs font-display font-semibold hover:bg-amber-600 transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  블라인드 리뷰 시작
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {completedAssignments.length > 0 && (
                      <div className="pt-2 border-t border-border space-y-2">
                        <p className="text-[10px] text-muted-foreground font-display mb-2">✅ 완료된 숙제</p>
                        {completedAssignments.slice(0, 10).map(a => {
                          const { answered, blindReviewed, total } = getAssignmentProgress(a);
                          const solvePct = total > 0 ? Math.round((answered / total) * 100) : 0;
                          const brPct = total > 0 ? Math.round((blindReviewed / total) * 100) : 0;
                          return (
                            <div
                              key={a.id}
                              className="rounded-lg border border-border p-2.5 space-y-1.5 cursor-pointer hover:bg-muted/50 transition-colors"
                              onClick={() => {
                                if (onViewBlindReview) {
                                  onViewBlindReview(a);
                                }
                              }}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-display font-semibold truncate flex-1">
                                  {a.note || formatAssignmentDate(a.created_at)}
                                </span>
                                <span className="text-success font-display font-bold text-[10px] shrink-0 ml-2">{blindReviewed}/{total} ✓</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-muted-foreground font-display w-10 shrink-0">풀기</span>
                                <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                                  <div className="h-full bg-primary rounded-full" style={{ width: `${solvePct}%` }} />
                                </div>
                                <span className="text-[9px] font-display font-bold text-foreground w-10 text-right">{answered}/{total}</span>
                              </div>
                              {a.blind_review && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-muted-foreground font-display w-10 shrink-0">리뷰</span>
                                  <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                                    <div className="h-full bg-violet-500 rounded-full" style={{ width: `${brPct}%` }} />
                                  </div>
                                  <span className="text-[9px] font-display font-bold text-foreground w-10 text-right">{blindReviewed}/{total}</span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div className="p-3 space-y-3">
                <div className="text-center">
                  <p className="text-xs font-display text-muted-foreground mb-1">Estimated R&W Score</p>
                  <p className="text-xs text-muted-foreground">🎯 1400</p>
                  <p className="font-display font-bold text-3xl text-primary">—</p>
                  <p className="text-xs text-muted-foreground">/ 800</p>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    {totalQ}문제 중 {attempted}개 시도, {correctCount}개 정답
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="text-center">
                    <Flame className="w-5 h-5 text-streak mx-auto" />
                    <p className="font-display font-bold text-lg">3</p>
                    <p className="text-[10px] text-muted-foreground">Streak</p>
                  </div>
                  <div className="text-center">
                    <Zap className="w-5 h-5 text-xp mx-auto" />
                    <p className="font-display font-bold text-lg">0</p>
                    <p className="text-[10px] text-muted-foreground">XP</p>
                  </div>
                  <div className="text-center">
                    <Coins className="w-5 h-5 text-coin mx-auto" />
                    <p className="font-display font-bold text-lg">100</p>
                    <p className="text-[10px] text-muted-foreground">Coins</p>
                  </div>
                  <div className="text-center">
                    <Trophy className="w-5 h-5 text-primary mx-auto" />
                    <p className="font-display font-bold text-lg">2</p>
                    <p className="text-[10px] text-muted-foreground">Level</p>
                  </div>
                </div>

                <div className="text-center">
                  <p className="text-xs font-display text-muted-foreground mb-1">🎯 Confidence Calibration</p>
                  <p className="font-display font-bold text-2xl text-primary">{calibrationPct}%</p>
                  <p className="text-[10px] text-muted-foreground">Match between confidence & reality</p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-display font-semibold mb-2">🧩 Type Accuracy</p>
                  {typeAccuracy.map(t => (
                    <div key={t.id} className="flex justify-between text-xs font-body">
                      <span className="truncate">{t.id}. {t.name}</span>
                      <span className="text-muted-foreground font-semibold">{t.pct !== null ? `${t.pct}%` : "—"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        </>}

        {/* Right grid */}
        <div className="bg-card border rounded-xl p-4 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
            </div>
          ) : (
            <>
              {/* Info bar: GoodNotes link + cumulative time + legend on right */}
              <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
                <div className="flex items-center gap-4">
                  {/* GoodNotes link */}
                  {(() => {
                    const link = goodnotesLinks.get(activeFileTitle || "");
                    return link ? (
                      <a
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-xs font-body text-primary hover:underline"
                      >
                        📒 GoodNotes 열기
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground font-body">📒 GoodNotes 미연동</span>
                    );
                  })()}
                  {/* Cumulative solving time */}
                  <span className="text-xs text-muted-foreground font-body flex items-center gap-1">
                    ⏱ 누적 풀이 시간: <span className="font-display font-bold text-foreground">—</span>
                  </span>
                </div>
                {/* Legend - horizontal on the right */}
                <div className="flex gap-2 text-[10px] font-body flex-wrap">
                  {(Object.keys(STATUS_LABELS) as QuestionStatus[]).map(status => (
                    <div key={status} className="flex items-center gap-1">
                      <div className={`w-2.5 h-2.5 rounded ${STATUS_DOT_COLORS[status]}`} />
                      <span className="text-muted-foreground">{STATUS_LABELS[status]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-auto max-h-[70vh]">
              <table className="w-full text-xs" style={{ borderSpacing: '2px 1px', borderCollapse: 'separate' }}>
                <thead className="sticky top-0 z-20 bg-card">
                  <tr>
                    <th className="sticky left-0 bg-card z-30 p-1 text-left font-display text-muted-foreground border-b border-r border-border w-6 text-[10px]">#</th>
                    {typeIds.map(typeId => (
                      <th key={typeId} colSpan={3} className="p-1 text-center font-display font-semibold border-b border-border text-foreground text-[10px] bg-card">
                        <span className="hidden md:inline">{typeId}. {QUESTION_TYPE_NAMES[typeId]}</span>
                        <span className="md:hidden">{typeId}</span>
                      </th>
                    ))}
                  </tr>
                  <tr>
                    <th className="sticky left-0 bg-card z-30 p-0.5 border-b border-r border-border" />
                    {typeIds.map(typeId =>
                      DIFFICULTIES.map(d => (
                        <th key={`${typeId}-${d}`} className={`p-0.5 text-center font-display text-[9px] border-b border-border bg-card ${d === "E" ? "text-success" : d === "M" ? "text-amber-500" : "text-destructive"}`}>
                          {d}
                        </th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: Math.min(maxRows, 80) }, (_, rowIdx) => (
                    <tr key={rowIdx} className="border-b border-border/50">
                      <td className="sticky left-0 bg-card z-10 p-0.5 text-center font-body text-muted-foreground border-r border-border text-[9px]">
                        {rowIdx + 1}
                      </td>
                      {typeIds.map(typeId =>
                        DIFFICULTIES.map(d => {
                          const q = grid[typeId]?.[d]?.[rowIdx];
                          const clickable = canClick(q);
                          return (
                            <td key={`${typeId}-${d}-${rowIdx}`} className="p-px text-center border-r border-border/30 last:border-r-0">
                              {q ? (
                              <button
                                  onClick={() => clickable && handleCellClick(q)}
                                  disabled={!clickable}
                                  className={`w-5 h-5 rounded mx-auto flex items-center justify-center transition-all ${getCellColor(q)} ${
                                    clickable ? "cursor-pointer hover:ring-2 ring-primary/40 hover:scale-110" : "cursor-default opacity-60"
                                  }`}
                                >
                                  {getCellContent(q)}
                                </button>
                              ) : null}
                            </td>
                          );
                        })
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              {maxRows > 80 && (
                <p className="text-xs text-muted-foreground text-center mt-2 font-body">
                  Showing first 80 rows of {maxRows}.
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Explanation Popup */}
      {explanationPopup && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setExplanationPopup(null)}>
          <div className="bg-card rounded-2xl border shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto p-6 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-xs font-display font-bold bg-muted text-muted-foreground">
                  Type {explanationPopup.questionType} · {explanationPopup.difficulty} · #{explanationPopup.questionNumber}
                </span>
                {(() => {
                  const entry = statuses.get(explanationPopup.id);
                  const isCorrect = entry?.answer === explanationPopup.answer;
                  return (
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                      isCorrect ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"
                    }`}>
                      {isCorrect ? "✅ 정답" : "❌ 오답"}
                    </span>
                  );
                })()}
              </div>
              <button onClick={() => setExplanationPopup(null)} className="text-muted-foreground hover:text-foreground text-lg">✕</button>
            </div>

            {/* Question */}
            {explanationPopup.passage && (
              <p className="text-xs font-body text-muted-foreground leading-relaxed border-l-2 border-border pl-3">
                {explanationPopup.passage.slice(0, 200)}{explanationPopup.passage.length > 200 ? "..." : ""}
              </p>
            )}
            <p className="text-sm font-body font-medium">{explanationPopup.question}</p>

            {/* Your answer vs correct */}
            <div className="flex items-center gap-3 text-sm font-body flex-wrap">
              <span>내 답: <strong className="text-primary">{statuses.get(explanationPopup.id)?.answer || "—"}</strong></span>
              <span className="text-muted-foreground">소요 시간: <strong className="text-foreground">{formatSecondsLabel(statuses.get(explanationPopup.id)?.time_spent_seconds)}</strong></span>
              <span>정답: <strong className="text-success">{explanationPopup.answer}</strong></span>
            </div>

            {/* Explanation */}
            <div className="bg-muted/30 rounded-xl p-4 space-y-3">
              <h4 className="font-display font-bold text-sm">📖 해설</h4>
              <p className="text-sm font-body leading-relaxed"><FormattedExplanation text={explanationPopup.explanation} correctAnswer={explanationPopup.answer} /></p>
            </div>

            {/* Choice explanations */}
            <div className="space-y-1.5">
              {["A", "B", "C", "D"].map(letter => {
                if (!explanationPopup.choices[letter]) return null;
                const isCorrectChoice = letter === explanationPopup.answer;
                const isMyAnswer = statuses.get(explanationPopup.id)?.answer === letter;
                return (
                  <div key={letter} className={`text-xs font-body p-2.5 rounded-lg ${
                    isCorrectChoice ? "bg-success/10 text-success" :
                    isMyAnswer ? "bg-destructive/10 text-destructive" :
                    "text-muted-foreground"
                  }`}>
                    <span className="font-display font-bold">{letter}.</span> {explanationPopup.choices[letter]}
                  </div>
                );
              })}
            </div>

            <button
              onClick={() => setExplanationPopup(null)}
              className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-display font-semibold text-sm hover:bg-primary/90 transition-colors"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      {/* Blind Review Popup */}
      {reviewPopup && (() => {
        const entry = statuses.get(reviewPopup.id);
        const confidenceLabels: Record<number, string> = {
          1: "✅ My original answer is correct, and I can explain the reason.",
          2: "🤔 My original answer is correct, but I don't know why.",
          3: "😐 I am not sure about the answer, but other options don't make sense.",
          4: "😵 I have no idea of the question, and I just randomly selected.",
        };
        return (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setReviewPopup(null)}>
            <div className="bg-card rounded-2xl border shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto p-6 space-y-4" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-xs font-display font-bold bg-muted text-muted-foreground">
                    Type {reviewPopup.questionType} · {reviewPopup.difficulty} · #{reviewPopup.questionNumber}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-violet-500/10 text-violet-600">
                    🔍 블라인드 리뷰 완료
                  </span>
                </div>
                <button onClick={() => setReviewPopup(null)} className="text-muted-foreground hover:text-foreground text-lg">✕</button>
              </div>

              {/* Question */}
              {reviewPopup.passage && (
                <p className="text-xs font-body text-muted-foreground leading-relaxed border-l-2 border-border pl-3">
                  {reviewPopup.passage.slice(0, 200)}{reviewPopup.passage.length > 200 ? "..." : ""}
                </p>
              )}
              <p className="text-sm font-body font-medium">{reviewPopup.question}</p>

              {/* My answer */}
              <div className="flex items-center gap-3 text-sm font-body flex-wrap">
                <span>내 답: <strong className="text-primary">{entry?.answer || "—"}</strong></span>
                <span className="text-muted-foreground">소요 시간: <strong className="text-foreground">{formatSecondsLabel(entry?.time_spent_seconds)}</strong></span>
              </div>

              {/* Confidence */}
              {entry?.confidence_level && (
                <div className="bg-muted/30 rounded-xl p-4 space-y-2">
                  <h4 className="font-display font-bold text-sm">🧠 Confidence Level</h4>
                  <p className="text-sm font-body">{confidenceLabels[entry.confidence_level] || `Level ${entry.confidence_level}`}</p>
                </div>
              )}

              {/* Note */}
              {entry?.review_note && (
                <div className="bg-muted/30 rounded-xl p-4 space-y-2">
                  <h4 className="font-display font-bold text-sm">📝 Notes</h4>
                  <p className="text-sm font-body leading-relaxed whitespace-pre-wrap">{entry.review_note}</p>
                </div>
              )}

              {!entry?.confidence_level && !entry?.review_note && (
                <p className="text-sm text-muted-foreground font-body text-center py-4">블라인드 리뷰 데이터가 없습니다.</p>
              )}

              <button
                onClick={() => setReviewPopup(null)}
                className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-display font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        );
      })()}

      {/* Tutor Detail Popup (viewOnly mode) */}
      {tutorDetailPopup && (() => {
        const entry = statuses.get(tutorDetailPopup.id);
        const status = entry?.status || "unattempted";
        const confidenceLabels: Record<number, string> = {
          1: "정답 확신 & 설명 가능",
          2: "정답 같지만 이유 불확실",
          3: "불확실 / 소거법",
          4: "완전 찍음",
        };
        return (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setTutorDetailPopup(null)}>
            <div className="bg-card rounded-2xl border shadow-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full text-xs font-display font-bold bg-muted text-muted-foreground">
                    Type {tutorDetailPopup.questionType} · {tutorDetailPopup.difficulty} · #{tutorDetailPopup.questionNumber}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${STATUS_COLORS[status]} text-white`}>
                    {STATUS_LABELS[status]}
                  </span>
                </div>
                <button onClick={() => setTutorDetailPopup(null)} className="text-muted-foreground hover:text-foreground text-lg">✕</button>
              </div>

              {/* Passage */}
              {tutorDetailPopup.passage && (
                <div className="bg-muted/50 rounded-xl p-4 text-xs font-body leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                  {tutorDetailPopup.passage}
                </div>
              )}

              {/* Question */}
              <p className="text-sm font-body font-medium">{tutorDetailPopup.question}</p>

              {/* Choices with correct/student/original answer highlighting */}
              <div className="grid gap-1.5">
                {Object.entries(tutorDetailPopup.choices).map(([key, val]) => {
                  const isCorrect = key === tutorDetailPopup.answer;
                  const isStudentAnswer = key === entry?.answer;
                  const isOriginalAnswer = entry?.original_answer && key === entry.original_answer;
                  const changedAnswer = entry?.original_answer && entry.original_answer !== entry?.answer;
                  return (
                    <div
                      key={key}
                      className={`px-3 py-2 rounded-lg text-sm font-body flex items-center gap-2 border ${
                        isCorrect ? "bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700" :
                        isStudentAnswer && !isCorrect ? "bg-red-50 border-red-300 dark:bg-red-950/30 dark:border-red-700" :
                        "border-border"
                      }`}
                    >
                      <span className="font-bold w-5">{key}.</span>
                      <span className="flex-1">{val}</span>
                      {isCorrect && <span className="text-xs text-emerald-600 font-bold shrink-0">✅ 정답</span>}
                      {isStudentAnswer && !isCorrect && <span className="text-xs text-destructive font-bold shrink-0">학생 답</span>}
                      {isOriginalAnswer && changedAnswer && (
                        <span className="text-xs text-amber-600 font-bold shrink-0">최초 답</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Explanation */}
              <div className="bg-muted/30 rounded-xl p-4 space-y-1">
                <h4 className="text-xs font-display font-bold text-muted-foreground">📖 정답 해설</h4>
                <p className="text-sm font-body leading-relaxed"><FormattedExplanation text={tutorDetailPopup.explanation} correctAnswer={tutorDetailPopup.answer} /></p>
              </div>

              {/* Student review data section */}
              {entry && (
                <div className="space-y-3 border-t pt-4">
                  <h4 className="text-xs font-display font-bold text-primary">🧠 학생 리뷰 데이터</h4>

                  {/* Confidence */}
                  {entry.confidence_level != null && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-body text-muted-foreground">자신감:</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-muted font-display font-semibold">
                        Lv.{entry.confidence_level} — {confidenceLabels[entry.confidence_level] || ""}
                      </span>
                    </div>
                  )}

                  {/* Blind review note */}
                  {entry.review_note && (
                    <div className="bg-violet-50 dark:bg-violet-950/20 rounded-lg p-3 space-y-1">
                      <h5 className="text-xs font-display font-bold text-violet-700 dark:text-violet-400">🔍 블라인드 리뷰 메모</h5>
                      <p className="text-sm font-body whitespace-pre-wrap">{entry.review_note}</p>
                    </div>
                  )}

                  {/* Reason wrong */}
                  {entry.reason_wrong && (
                    <div className="bg-red-50 dark:bg-red-950/20 rounded-lg p-3 space-y-1">
                      <h5 className="text-xs font-display font-bold text-red-700 dark:text-red-400">❌ 틀린 이유</h5>
                      <p className="text-sm font-body whitespace-pre-wrap">{entry.reason_wrong}</p>
                    </div>
                  )}

                  {/* Passage summary */}
                  {entry.passage_summary && (
                    <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-3 space-y-1">
                      <h5 className="text-xs font-display font-bold text-blue-700 dark:text-blue-400">📝 지문 요약</h5>
                      <p className="text-sm font-body whitespace-pre-wrap">{entry.passage_summary}</p>
                    </div>
                  )}

                  {/* Option explanations */}
                  {entry.option_explanations && typeof entry.option_explanations === "object" && (
                    <div className="bg-amber-50 dark:bg-amber-950/20 rounded-lg p-3 space-y-2">
                      <h5 className="text-xs font-display font-bold text-amber-700 dark:text-amber-400">📋 선택지별 분석</h5>
                      {Object.entries(entry.option_explanations as Record<string, string>).map(([key, text]) => (
                        text ? (
                          <div key={key} className="text-sm font-body">
                            <span className="font-bold">{key}.</span> {text}
                          </div>
                        ) : null
                      ))}
                    </div>
                  )}

                  {/* No data */}
                  {!entry.review_note && !entry.reason_wrong && !entry.passage_summary && entry.confidence_level == null && (
                    <p className="text-xs text-muted-foreground font-body">아직 작성된 리뷰 데이터가 없습니다.</p>
                  )}
                </div>
              )}

              <button
                onClick={() => setTutorDetailPopup(null)}
                className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-display font-semibold text-sm hover:bg-primary/90 transition-colors"
              >
                닫기
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
