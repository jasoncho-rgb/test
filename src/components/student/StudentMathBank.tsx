import { useState, useEffect, useMemo, useCallback } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { BankQuestion, QuestionStatus, STATUS_COLORS, STATUS_DOT_COLORS, STATUS_LABELS } from "@/data/questionBankTypes";
import { MATH_FILE_TITLES, MATH_UNITS, MATH_UNIT_COLORS, MATH_UNIT_SHORT } from "@/data/mathBankTypes";
import { loadQuestionBank } from "@/lib/question-bank";
import { ClipboardList, CheckCircle2, Eye, ExternalLink, Flame, Zap, Coins, Trophy, Sigma, X } from "lucide-react";
import { getAssignmentResultSummary, getDisplayQuestionStatus, isReviewCompleteStatus } from "@/lib/homeworkFlow";
import { MathText } from "@/components/MathText";
import { formatMathQuestionTag } from "@/lib/mathText";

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

interface StatusEntry {
  status: QuestionStatus;
  answer: string | null;
  confidence_level: number | null;
  review_note: string | null;
  time_spent_seconds?: number | null;
  original_answer?: string | null;
  reason_wrong?: string | null;
  passage_summary?: string | null;
  option_explanations?: Record<string, string> | null;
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

type LeftTab = "homework" | "progress";

export default function StudentMathBank({
  profile,
  studentId: propStudentId,
  viewOnly = false,
  onStartSolving,
  onNavigateToQuestion,
  onViewBlindReview,
  onWrongAnswerReview,
}: Props) {
  const effectiveUserId = propStudentId || profile?.user_id || "";
  const [activeTab, setActiveTab] = useState(0);
  const [leftTab, setLeftTab] = useState<LeftTab>("homework");
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [statuses, setStatuses] = useState<Map<string, StatusEntry>>(new Map());
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [goodnotesLinks, setGoodnotesLinks] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [explanationPopup, setExplanationPopup] = useState<BankQuestion | null>(null);
  const [reviewPopup, setReviewPopup] = useState<BankQuestion | null>(null);

  const loadData = useCallback(async () => {
    const [questionList, statusesRes, hwProblemsRes, assignmentsRes, linksRes] = await Promise.all([
      loadQuestionBank("math"),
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

    setQuestions(questionList.filter((q) => q.subject === "math"));

    const assignmentProblems: Record<string, string[]> = {};
    const incompleteHwUids = new Set<string>();

    if (hwProblemsRes.data) {
      for (const row of hwProblemsRes.data as any[]) {
        if (!row.problem_uid?.startsWith("math_")) continue;
        if (!assignmentProblems[row.assignment_id]) assignmentProblems[row.assignment_id] = [];
        assignmentProblems[row.assignment_id].push(row.problem_uid);
        if (row.homework_assignments && (row.homework_assignments.status === "pending" || row.homework_assignments.status === "in_progress")) {
          incompleteHwUids.add(row.problem_uid);
        }
      }
    }

    if (assignmentsRes.data) {
      setAssignments(
        assignmentsRes.data
          .map((a: any) => ({ ...a, problem_uids: assignmentProblems[a.id] || [] }))
          .filter((a: HomeworkAssignment) => a.problem_uids.length > 0),
      );
    }

    const linkMap = new Map<string, string>();
    if (linksRes.data) {
      for (const row of linksRes.data) linkMap.set(row.course, row.link);
    }
    setGoodnotesLinks(linkMap);

    const statusMap = new Map<string, StatusEntry>();
    if (statusesRes.data) {
      for (const row of statusesRes.data as any[]) {
        if (!String(row.question_id).startsWith("math_")) continue;
        statusMap.set(row.question_id, {
          status: row.status as QuestionStatus,
          answer: row.student_answer,
          confidence_level: row.confidence_level,
          review_note: row.review_note,
          time_spent_seconds: row.time_spent_seconds,
          original_answer: row.original_answer,
          reason_wrong: row.reason_wrong,
          passage_summary: row.passage_summary,
          option_explanations: row.option_explanations,
        });
      }
    }

    for (const uid of incompleteHwUids) {
      const existing = statusMap.get(uid);
      statusMap.set(uid, {
        status: "assigned",
        answer: existing?.answer || null,
        confidence_level: null,
        review_note: null,
      });
    }

    setStatuses(statusMap);
    setLoading(false);
  }, [effectiveUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeFileTitle = MATH_FILE_TITLES[activeTab];
  const filtered = useMemo(() => questions.filter((q) => q.fileTitle === activeFileTitle), [questions, activeFileTitle]);

  const unitTopics = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const unit of MATH_UNITS) map[unit] = [];
    for (const q of filtered) {
      if (!q.unit || !q.topic) continue;
      if (!map[q.unit]) map[q.unit] = [];
      if (!map[q.unit].includes(q.topic)) map[q.unit].push(q.topic);
    }
    for (const unit of Object.keys(map)) {
      map[unit].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    return map;
  }, [filtered]);

  const grid = useMemo(() => {
    const map: Record<string, Record<number, BankQuestion>> = {};
    for (const q of filtered) {
      if (!q.topic) continue;
      if (!map[q.topic]) map[q.topic] = {};
      map[q.topic][q.questionNumber] = q;
    }
    return map;
  }, [filtered]);

  const maxRows = useMemo(() => filtered.reduce((max, q) => Math.max(max, q.questionNumber), 0), [filtered]);

  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const getQuestionStatus = (q?: BankQuestion): QuestionStatus => {
    if (!q) return "unattempted";
    const assignment = assignments.find((a) => a.problem_uids.includes(q.id)) || null;
    return getDisplayQuestionStatus(statuses.get(q.id), assignment);
  };
  const getCellColor = (q?: BankQuestion) => (q ? STATUS_COLORS[getQuestionStatus(q)] : "");
  const getCellContent = (q?: BankQuestion) => {
    if (!q) return null;
    const status = getQuestionStatus(q);
    if (status === "unattempted") return <span className="text-foreground/40 text-[8px]">·</span>;
    if (status === "assigned") {
      const answer = statuses.get(q.id)?.answer;
      return answer ? <span className="font-bold text-[9px] text-white">{answer}</span> : <span className="text-white text-[8px] font-bold">★</span>;
    }
    return <span className="font-bold text-[9px] text-white">{statuses.get(q.id)?.answer ?? "—"}</span>;
  };
  const canClick = (q?: BankQuestion) => !!q && getQuestionStatus(q) !== "unattempted";

  const pendingAssignments = useMemo(() => assignments.filter((a) => a.status === "pending" || a.status === "in_progress"), [assignments]);
  const blindReviewReadyAssignments = useMemo(() => assignments.filter((a) => a.status === "blind_review_ready"), [assignments]);
  const completedAssignments = useMemo(() => assignments.filter((a) => a.status === "completed"), [assignments]);

  const summary = useMemo(() => {
    const counts: Record<QuestionStatus, number> = {
      unattempted: 0,
      assigned: 0,
      correct: 0,
      wrong: 0,
      confused: 0,
      explained: 0,
      reviewed: 0,
    };
    for (const q of filtered) counts[getQuestionStatus(q)] += 1;
    return counts;
  }, [filtered, statuses]);

  const totalQ = filtered.length;
  const attempted = totalQ - summary.unattempted - summary.assigned;
  const correctCount = summary.correct;
  const estimatedScore = totalQ > 0 ? Math.round(200 + (correctCount / totalQ) * 600) : 200;

  const getAssignmentProgress = (a: HomeworkAssignment) => {
    const total = a.problem_uids.length;
    const answered = a.problem_uids.filter((uid) => statuses.get(uid)?.answer != null).length;
      const blindReviewed = a.problem_uids.filter((uid) => isReviewCompleteStatus(statuses.get(uid)?.status)).length;
    return { answered, blindReviewed, total };
  };

  const isAllSolved = (a: HomeworkAssignment) => {
    const { answered, total } = getAssignmentProgress(a);
    return total > 0 && answered === total;
  };

  const formatAssignmentDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} 숙제`;
  };

  const formatDueDate = (dateStr: string | null) => {
    if (!dateStr) return "마감 없음";
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${d.getMinutes().toString().padStart(2, "0")}`;
  };

  const isDueSoon = (dateStr: string | null) => {
    if (!dateStr) return false;
    const diff = new Date(dateStr).getTime() - Date.now();
    return diff > 0 && diff < 24 * 60 * 60 * 1000;
  };

  const isOverdue = (dateStr: string | null) => !!dateStr && new Date(dateStr).getTime() < Date.now();

  const handleCellClick = (q: BankQuestion) => {
    const status = getQuestionStatus(q);
    if (status === "reviewed") {
      const reviewedAssignment = assignments.find((a) => a.problem_uids.includes(q.id));
      if (reviewedAssignment && onViewBlindReview) return onViewBlindReview(reviewedAssignment);
      return setReviewPopup(q);
    }
    if ((status === "correct" || status === "explained") && assignments.some((a) => a.explanations_released && a.problem_uids.includes(q.id))) {
      return setExplanationPopup(q);
    }
    if ((status === "wrong" || status === "confused" || status === "explained") && onWrongAnswerReview) {
      return onWrongAnswerReview(q.id);
    }
    onNavigateToQuestion?.(q.id);
  };

  return (
    <div className="w-full">
      <div className="flex gap-0 border-b border-border mb-4 overflow-x-auto">
        {MATH_FILE_TITLES.map((tab, i) => {
          const count = questions.filter((q) => q.fileTitle === tab).length;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(i)}
              className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-1 ${
                activeTab === i ? "bg-card text-foreground border-border -mb-px" : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
              }`}
            >
              {tab}
              <span className="text-xs text-muted-foreground ml-1">({count})</span>
            </button>
          );
        })}
      </div>

      <div className={`grid grid-cols-1 ${viewOnly ? "" : "lg:grid-cols-[260px_1fr]"} gap-4`}>
        {!viewOnly && (
          <div className="space-y-0">
            <div className="flex border border-border rounded-t-xl overflow-hidden">
              <button onClick={() => setLeftTab("homework")} className={`flex-1 px-3 py-2 text-xs font-display font-semibold flex items-center justify-center gap-1.5 transition-colors ${leftTab === "homework" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                <ClipboardList className="w-3.5 h-3.5" /> 숙제
                {pendingAssignments.length > 0 && <span className="bg-destructive text-destructive-foreground text-[10px] rounded-full w-4 h-4 flex items-center justify-center">{pendingAssignments.length}</span>}
              </button>
              <button onClick={() => setLeftTab("progress")} className={`flex-1 px-3 py-2 text-xs font-display font-semibold flex items-center justify-center gap-1.5 transition-colors ${leftTab === "progress" ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground"}`}>
                <Sigma className="w-3.5 h-3.5" /> 진도 현황
              </button>
            </div>

            <div className="border border-t-0 border-border rounded-b-xl bg-card">
              {leftTab === "homework" ? (
                <div className="p-3 space-y-3 max-h-[70vh] overflow-y-auto">
                  {pendingAssignments.length === 0 && blindReviewReadyAssignments.length === 0 && completedAssignments.length === 0 ? (
                    <div className="text-center py-6 space-y-2">
                      <ClipboardList className="w-8 h-8 mx-auto text-muted-foreground" />
                      <p className="text-xs text-muted-foreground">배정된 Math 숙제가 없어요</p>
                    </div>
                  ) : (
                    <>
                      {pendingAssignments.map((a) => {
                        const { answered, blindReviewed, total } = getAssignmentProgress(a);
                        const solvePct = total > 0 ? Math.round((answered / total) * 100) : 0;
                        const brPct = total > 0 ? Math.round((blindReviewed / total) * 100) : 0;
                        const allSolved = isAllSolved(a);
                        const result = getAssignmentResultSummary(a, statuses as any, questionMap);
                        return (
                          <div key={a.id} className="rounded-xl border border-border p-3 space-y-2">
                            <div className="flex items-center gap-3">
                              <p className="text-sm font-display font-semibold truncate flex-1">{a.note || formatAssignmentDate(a.created_at)}</p>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-display font-bold shrink-0 ${isOverdue(a.due_date) ? "bg-destructive/20 text-destructive" : isDueSoon(a.due_date) ? "bg-amber-500/20 text-amber-600" : "bg-muted text-muted-foreground"}`}>{formatDueDate(a.due_date)}</span>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-muted-foreground font-display w-14 shrink-0">문제 풀기</span>
                                <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: `${solvePct}%` }} /></div>
                                <span className="text-[10px] font-display font-bold text-foreground w-12 text-right">{answered}/{total}</span>
                              </div>
                              {a.blind_review && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] text-muted-foreground font-display w-14 shrink-0">블라인드</span>
                                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden"><div className="h-full bg-amber-500 rounded-full" style={{ width: `${brPct}%` }} /></div>
                                  <span className="text-[10px] font-display font-bold text-foreground w-12 text-right">{blindReviewed}/{total}</span>
                                </div>
                              )}
                            </div>
                            {!allSolved && onStartSolving && <button onClick={() => onStartSolving(a)} className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors">풀기 시작</button>}
                            {allSolved && a.blind_review && onStartSolving && <>
                              <div className="rounded-lg bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-xs font-body text-amber-700"><span className="font-display font-bold">{result.correct}/{result.total}개 맞음</span><span className="ml-1">· {result.wrong}개 오답 찾기</span></div>
                              <button onClick={() => onStartSolving({ ...a, status: "blind_review_ready" })} className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors"><Eye className="w-3.5 h-3.5" /> 블라인드 리뷰 시작</button>
                            </>}
                            {allSolved && !a.blind_review && onStartSolving && <button onClick={() => onStartSolving(a)} className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors"><CheckCircle2 className="w-3.5 h-3.5" /> 숙제 제출하기</button>}
                          </div>
                        );
                      })}

                      {blindReviewReadyAssignments.length > 0 && (
                        <div className="pt-2 border-t border-border space-y-2">
                          <p className="text-[10px] text-muted-foreground font-display mb-2">👀 블라인드 리뷰</p>
                          {blindReviewReadyAssignments.map((a) => {
                            const { total } = getAssignmentProgress(a);
                            const result = getAssignmentResultSummary(a, statuses as any, questionMap);
                            return (
                              <div key={a.id} className="rounded-lg border border-amber-500/30 p-2.5 space-y-2 bg-amber-500/5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-display font-semibold truncate flex-1">{a.note || formatAssignmentDate(a.created_at)}</span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full font-display font-bold bg-amber-500/20 text-amber-600 shrink-0">리뷰 대기</span>
                                </div>
                                <p className="text-[10px] text-muted-foreground font-display">{result.correct}/{total}개 맞음 · {result.wrong}개 오답 찾기</p>
                                {onStartSolving && (
                                  <button onClick={() => onStartSolving({ ...a, status: "blind_review_ready" })} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-white text-xs font-display font-semibold hover:bg-amber-600 transition-colors">
                                    <Eye className="w-3.5 h-3.5" /> 블라인드 리뷰 시작
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {completedAssignments.length > 0 && (
                        <div className="pt-2 border-t border-border space-y-2">
                          <p className="text-[10px] text-muted-foreground font-display mb-2">✅ 완료된 Math 숙제</p>
                          {completedAssignments.slice(0, 10).map((a) => {
                            const { blindReviewed, total } = getAssignmentProgress(a);
                            return (
                              <div key={a.id} className="rounded-lg border border-border p-2.5 space-y-1.5 cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => onViewBlindReview?.(a)}>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-display font-semibold truncate flex-1">{a.note || formatAssignmentDate(a.created_at)}</span>
                                  <span className="text-success font-display font-bold text-[10px] shrink-0 ml-2">{blindReviewed}/{total} ✓</span>
                                </div>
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
                    <p className="text-xs font-display text-muted-foreground mb-1">Estimated Math Score</p>
                    <p className="font-display font-bold text-3xl text-primary">{estimatedScore}</p>
                    <p className="text-xs text-muted-foreground">/ 800</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{totalQ}문제 중 {attempted}개 시도, {correctCount}개 정답</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="text-center"><Flame className="w-5 h-5 text-streak mx-auto" /><p className="font-display font-bold text-lg">3</p><p className="text-[10px] text-muted-foreground">Streak</p></div>
                    <div className="text-center"><Zap className="w-5 h-5 text-xp mx-auto" /><p className="font-display font-bold text-lg">0</p><p className="text-[10px] text-muted-foreground">XP</p></div>
                    <div className="text-center"><Coins className="w-5 h-5 text-coin mx-auto" /><p className="font-display font-bold text-lg">100</p><p className="text-[10px] text-muted-foreground">Coins</p></div>
                    <div className="text-center"><Trophy className="w-5 h-5 text-primary mx-auto" /><p className="font-display font-bold text-lg">2</p><p className="text-[10px] text-muted-foreground">Level</p></div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="bg-card border rounded-xl p-4 overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-12"><div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" /></div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
                <div className="flex items-center gap-4">
                  {(() => {
                    const link = goodnotesLinks.get(activeFileTitle || "");
                    return link ? (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-xs font-body text-primary hover:underline">
                        📒 GoodNotes 열기 <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground font-body">📒 GoodNotes 미연동</span>
                    );
                  })()}
                </div>
                <div className="flex gap-2 text-[10px] font-body flex-wrap">
                  {(Object.keys(STATUS_LABELS) as QuestionStatus[]).map((status) => (
                    <div key={status} className="flex items-center gap-1">
                      <div className={`w-2.5 h-2.5 rounded ${STATUS_DOT_COLORS[status]}`} />
                      <span className="text-muted-foreground">{STATUS_LABELS[status]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="overflow-auto max-h-[70vh]">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-20 bg-card">
                    <tr>
                      <th className="sticky left-0 bg-card z-30 p-1.5 text-left font-display text-muted-foreground border-b border-r border-border w-8">#</th>
                      {MATH_UNITS.map((unit) => {
                        const topics = unitTopics[unit] || [];
                        if (!topics.length) return null;
                        const colors = MATH_UNIT_COLORS[unit];
                        return <th key={unit} colSpan={topics.length} className={`p-1.5 text-center font-display font-semibold border-b border-r border-border ${colors.header}`}><span className="hidden md:inline">{MATH_UNIT_SHORT[unit] || unit}</span><span className="md:hidden">{unit.split(".")[0]}</span></th>;
                      })}
                    </tr>
                    <tr>
                      <th className="sticky left-0 bg-card z-30 p-0.5 border-b border-r border-border" />
                      {MATH_UNITS.flatMap((unit) => {
                        const colors = MATH_UNIT_COLORS[unit];
                        return (unitTopics[unit] || []).map((topic, idx, arr) => <th key={`${unit}-${topic}`} className={`p-1 text-center font-display text-[10px] border-b border-border ${colors.sub} ${idx === arr.length - 1 ? "border-r" : ""}`}>{topic}</th>);
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.min(maxRows, 80) }, (_, rowIdx) => {
                      const qnum = rowIdx + 1;
                      return (
                        <tr key={qnum} className="border-b border-border/50">
                          <td className="sticky left-0 bg-card z-10 p-0.5 text-center font-body text-muted-foreground border-r border-border text-[9px]">{qnum}</td>
                          {MATH_UNITS.flatMap((unit) => {
                            const colors = MATH_UNIT_COLORS[unit];
                            return (unitTopics[unit] || []).map((topic, idx, arr) => {
                              const q = grid[topic]?.[qnum];
                              return (
                                <td key={`${topic}-${qnum}`} className={`p-px text-center border-r border-border/30 ${idx === arr.length - 1 ? "border-r-border" : ""}`}>
                                  {q ? (
                                    <button onClick={() => canClick(q) && handleCellClick(q)} disabled={!canClick(q)} className={`w-5 h-5 rounded mx-auto flex items-center justify-center transition-all ${getCellColor(q)} ${canClick(q) ? "cursor-pointer hover:ring-2 hover:scale-110" : "cursor-default opacity-60"} ${colors.ring}`}>
                                      {getCellContent(q)}
                                    </button>
                                  ) : null}
                                </td>
                              );
                            });
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {explanationPopup && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setExplanationPopup(null)}>
          <div className="bg-card rounded-2xl border shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><div className="flex items-center gap-2 flex-wrap"><span className="px-2 py-0.5 rounded-full text-xs font-display font-bold bg-muted text-muted-foreground">{formatMathQuestionTag(explanationPopup)}</span></div><button onClick={() => setExplanationPopup(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button></div>
            <div className="text-sm font-body font-medium whitespace-pre-wrap"><MathText text={explanationPopup.question} /></div>
            {explanationPopup.format === "mcq" ? (
              <div className="space-y-2">{Object.entries(explanationPopup.choices).map(([letter, text]) => <div key={letter} className={`flex items-start gap-3 p-3 rounded-xl border ${letter === explanationPopup.answer ? "border-success bg-success/10" : "border-border"}`}><span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 ${letter === explanationPopup.answer ? "bg-success text-white" : "bg-muted text-muted-foreground"}`}>{letter}</span><span className="text-sm font-body flex-1"><MathText text={text} /></span></div>)}</div>
            ) : (
              <div className="rounded-xl border border-success/30 bg-success/10 p-4"><p className="text-xs font-display text-muted-foreground mb-1">정답</p><p className="text-2xl font-display font-bold text-success">{explanationPopup.answer}</p></div>
            )}
            {explanationPopup.explanation && <div className="bg-muted/30 rounded-xl p-4"><p className="text-sm font-body leading-relaxed"><FormattedExplanation text={explanationPopup.explanation} correctAnswer={explanationPopup.answer} /></p></div>}
          </div>
        </div>
      )}

      {reviewPopup && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setReviewPopup(null)}>
          <div className="bg-card rounded-2xl border shadow-xl max-w-lg w-full max-h-[80vh] overflow-y-auto p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><span className="px-2 py-0.5 rounded-full text-xs font-display font-bold bg-violet-500/10 text-violet-600">🔍 블라인드 리뷰 완료</span><button onClick={() => setReviewPopup(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button></div>
            <div className="text-sm font-body font-medium whitespace-pre-wrap"><MathText text={reviewPopup.question} /></div>
            <div className="text-sm font-body flex items-center gap-3 flex-wrap"><span>내 답: <strong className="text-primary">{statuses.get(reviewPopup.id)?.answer || "—"}</strong></span><span className="text-muted-foreground">소요 시간: <strong className="text-foreground">{formatSecondsLabel(statuses.get(reviewPopup.id)?.time_spent_seconds)}</strong></span></div>
            {statuses.get(reviewPopup.id)?.review_note && <div className="bg-muted/30 rounded-xl p-4"><p className="text-sm font-body whitespace-pre-wrap">{statuses.get(reviewPopup.id)?.review_note}</p></div>}
          </div>
        </div>
      )}
    </div>
  );
}