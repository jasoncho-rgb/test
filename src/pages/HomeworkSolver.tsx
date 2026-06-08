import { useState, useEffect, useMemo, useRef } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { BankQuestion, QuestionStatus, parseBankQuestions } from "@/data/questionBankTypes";
import { loadQuestionBank } from "@/lib/question-bank";
import {
  ChevronDown,
  ChevronUp,
  Bookmark,
  X,
  MapPin,
  Pencil,
  StickyNote,
  MoreVertical,
  Calculator,
} from "lucide-react";
import { toast } from "sonner";
import { getAssignmentResultSummary } from "@/lib/homeworkFlow";
import { MathText } from "@/components/MathText";

interface HomeworkAssignment {
  id: string;
  note: string | null;
  due_date: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  problem_uids: string[];
}

interface Props {
  profile: Profile;
  assignment: HomeworkAssignment;
  onExit: () => void;
  onComplete: (assignment: HomeworkAssignment) => void;
}

export default function HomeworkSolver({ profile, assignment, onExit, onComplete }: Props) {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Map<string, string>>(new Map());
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [frqAnswer, setFrqAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [markedForReview, setMarkedForReview] = useState<Set<string>>(new Set());
  const [eliminated, setEliminated] = useState<Map<string, Set<string>>>(new Map());
  const [eliminatorMode, setEliminatorMode] = useState(false);
  const [showResultSummary, setShowResultSummary] = useState(false);
  const [showNavigator, setShowNavigator] = useState(false);
  const [showTimer, setShowTimer] = useState(true);
  const [showDirections, setShowDirections] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);

  // Timer per question
  const [questionTimers, setQuestionTimers] = useState<Map<string, number>>(new Map());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const currentQuestionIdRef = useRef<string>("");

  const studentName = profile.display_name || profile.email.split("@")[0];
  const isMath = assignment.problem_uids.some((uid) => uid.startsWith("math_"));
  const isVirtualAssignment = assignment.id.startsWith("single_");

  // Load questions
  useEffect(() => {
    loadQuestionBank("mixed")
      .then((allQ) => {
        const ordered = assignment.problem_uids
          .map(uid => allQ.find(q => q.id === uid))
          .filter(Boolean) as BankQuestion[];
        setQuestions(ordered);

        supabase
          .from("question_statuses")
          .select("question_id, student_answer, status, time_spent_seconds")
          .eq("student_id", profile.user_id)
          .in("question_id", assignment.problem_uids)
          .then(({ data }) => {
            if (data) {
              const existing = new Map<string, string>();
              const existingTimes = new Map<string, number>();
              for (const r of data) {
                if (r.student_answer && r.status !== "assigned" && r.status !== "unattempted") {
                  existing.set(r.question_id, r.student_answer);
                }
                if (typeof (r as any).time_spent_seconds === "number") {
                  existingTimes.set(r.question_id, (r as any).time_spent_seconds);
                }
              }
              setAnswers(existing);
              setQuestionTimers(existingTimes);
              const firstUnanswered = ordered.findIndex(q => !existing.has(q.id));
              if (firstUnanswered > 0) setCurrentIndex(firstUnanswered);
            }
            setLoading(false);
          });
      });
  }, [assignment, profile.user_id]);

  const currentQ = questions[currentIndex];

  useEffect(() => {
    if (currentQ) {
      currentQuestionIdRef.current = currentQ.id;
      setSelectedAnswer(answers.get(currentQ.id) || null);
      setFrqAnswer(answers.get(currentQ.id) || "");
      setShowExplanation(false);
    }
  }, [currentIndex, currentQ, answers]);

  useEffect(() => {
    if (!currentQ) return;
    timerRef.current = setInterval(() => {
      const qId = currentQuestionIdRef.current;
      setQuestionTimers(prev => {
        const next = new Map(prev);
        next.set(qId, (next.get(qId) || 0) + 1);
        return next;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [currentQ]);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const totalTime = useMemo(() => {
    let total = 0;
    questionTimers.forEach(v => total += v);
    return total;
  }, [questionTimers]);

  const clearQuestionTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const persistQuestionTime = async (questionId: string) => {
    const seconds = questionTimers.get(questionId) || 0;
    await supabase
      .from("question_statuses")
      .upsert({
        student_id: profile.user_id,
        question_id: questionId,
        time_spent_seconds: seconds,
      } as any, { onConflict: "student_id,question_id" });
  };

  const pauseAndPersistCurrentQuestionTime = async () => {
    const questionId = currentQuestionIdRef.current;
    if (!questionId) return;
    clearQuestionTimer();
    await persistQuestionTime(questionId);
  };

  // Persist answer immediately on selection (Bluebook style)
  const questionMap = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);

  const persistAnswer = async (letter: string) => {
    if (!currentQ) return;
    await supabase
      .from("question_statuses")
      .upsert({
        student_id: profile.user_id,
        question_id: currentQ.id,
        status: "assigned" as QuestionStatus,
        student_answer: letter,
        original_answer: answers.has(currentQ.id) ? undefined : letter,
        time_spent_seconds: questionTimers.get(currentQ.id) || 0,
      }, { onConflict: "student_id,question_id" });

    setAnswers(prev => {
      const next = new Map(prev);
      next.set(currentQ.id, letter);
      return next;
    });
  };

  const handleSelectAnswer = async (letter: string) => {
    if (!currentQ) return;
    // Don't allow selecting eliminated choices
    if (eliminated.get(currentQ.id)?.has(letter)) return;
    setSelectedAnswer(letter);
    setSubmitting(true);
    try {
      await persistAnswer(letter);
    } catch {
      toast.error("저장 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleFrqSubmit = async () => {
    if (!currentQ || currentQ.format !== "frq") return;
    const value = frqAnswer.trim();
    if (!value) return;
    setSubmitting(true);
    try {
      await persistAnswer(value);
      setSelectedAnswer(value);
    } catch {
      toast.error("저장 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEliminate = (letter: string) => {
    if (!currentQ) return;
    setEliminated(prev => {
      const next = new Map(prev);
      const set = new Set(next.get(currentQ.id) || []);
      if (set.has(letter)) set.delete(letter);
      else set.add(letter);
      next.set(currentQ.id, set);
      return next;
    });
    // If selected letter is being eliminated, unselect
    if (selectedAnswer === letter) {
      setSelectedAnswer(null);
    }
  };

  const goToIndex = async (i: number) => {
    await pauseAndPersistCurrentQuestionTime();
    setCurrentIndex(i);
    setShowNavigator(false);
  };

  const handleNext = async () => {
    await pauseAndPersistCurrentQuestionTime();
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      await handleFinish();
    }
  };

  const handleBack = async () => {
    await pauseAndPersistCurrentQuestionTime();
    if (currentIndex > 0) setCurrentIndex(currentIndex - 1);
  };

  const handleFinish = async () => {
    const unansweredCount = questions.filter(q => !answers.has(q.id)).length;

    if (unansweredCount > 0) {
      toast.error(`아직 ${unansweredCount}개 문제를 풀지 않았습니다.`);
      setShowNavigator(true);
      return;
    }

    try {
      await pauseAndPersistCurrentQuestionTime();

      if (isVirtualAssignment) {
        setShowResultSummary(true);
        return;
      }

      const newStatus = assignment.blind_review ? "blind_review_ready" : "completed";
      const { error: assignmentError } = await supabase
        .from("homework_assignments")
        .update({ status: newStatus })
        .eq("id", assignment.id);

      if (assignmentError) throw assignmentError;

      setShowResultSummary(true);
    } catch {
      toast.error("제출 중 오류가 발생했습니다.");
    }
  };

  const resultSummary = useMemo(
    () => getAssignmentResultSummary(assignment, answersToStatusMap(), questionMap),
    [assignment, answers, questionMap],
  );

  function answersToStatusMap() {
    const map = new Map<string, { answer: string | null }>();
    answers.forEach((answer, id) => map.set(id, { answer }));
    return map;
  }

  const toggleReview = () => {
    if (!currentQ) return;
    setMarkedForReview(prev => {
      const next = new Set(prev);
      if (next.has(currentQ.id)) next.delete(currentQ.id);
      else next.add(currentQ.id);
      return next;
    });
  };

  // Keyboard shortcuts (Bluebook compatible)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        setShowShortcuts(s => !s);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        toggleReview();
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey) {
        const map: Record<string, string> = { "1": "A", "2": "B", "3": "C", "4": "D" };
        const letter = map[e.key];
        if (letter) {
          e.preventDefault();
          handleEliminate(letter);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentQ]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  // Result summary
  if (showResultSummary) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-6 text-center">
          <div className="text-5xl">📝</div>
          <h1 className="text-2xl font-bold">문제 풀이 완료!</h1>
           <p className="text-sm text-muted-foreground">
             총 {questions.length}문제 · 소요 시간: {formatTime(totalTime)}
           </p>
          {assignment.blind_review && (
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
               <p className="text-sm font-semibold text-amber-600">📋 {resultSummary.correct}/{resultSummary.total}개 맞음 · {resultSummary.wrong}개 오답 찾기</p>
               <p className="text-xs text-muted-foreground mt-1">정오답은 아직 공개되지 않으며, 메인 화면에서 블라인드 리뷰를 시작할 수 있습니다.</p>
            </div>
          )}
          <button
            onClick={() => onComplete(assignment)}
            className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors"
          >
            돌아가기
          </button>
        </div>
      </div>
    );
  }

  if (!currentQ) return null;

  const isAnswered = answers.has(currentQ.id);
  const isCorrect = isAnswered && String(answers.get(currentQ.id)).trim() === String(currentQ.answer).trim();
  const isMarked = markedForReview.has(currentQ.id);
  const elimSet = eliminated.get(currentQ.id) || new Set<string>();
  const isFrq = currentQ.format === "frq";
  const mathHasPassage = Boolean(currentQ.passage?.trim());

  return (
    <div
      className="min-h-screen bg-white dark:bg-background flex flex-col"
      style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
    >
      {/* ============= TOP BAR ============= */}
      <header className="px-6 pt-4 pb-2 relative">
        <div className="grid grid-cols-3 items-start">
          {/* Left: Title + Directions */}
          <div>
            <h1 className="text-[17px] font-bold text-foreground">
               {isMath ? "Section 2, Module 1: Math" : "Section 1, Module 1: Reading and Writing"}
            </h1>
            <button
              onClick={() => setShowDirections(true)}
              className="mt-1 flex items-center gap-1 text-[15px] text-foreground hover:opacity-70 transition-opacity"
            >
              Directions <ChevronDown className="w-4 h-4" />
            </button>
          </div>

          {/* Center: Timer */}
          <div className="flex flex-col items-center gap-1">
            <div className="text-[28px] font-mono font-medium tabular-nums text-foreground tracking-wide">
              {showTimer ? formatTime(totalTime) : "\u00A0\u00A0\u00A0"}
            </div>
            <button
              onClick={() => setShowTimer(t => !t)}
              className="px-4 py-0.5 rounded-full border border-foreground/40 text-xs font-medium hover:bg-muted transition-colors"
            >
              {showTimer ? "Hide" : "Show"}
            </button>
          </div>

          {/* Right: Highlights & Notes + More */}
          <div className="flex items-start justify-end gap-6">
            <button className="flex flex-col items-center text-foreground hover:opacity-70 transition-opacity">
              <div className="flex items-center gap-1">
                <Pencil className="w-4 h-4" />
                <StickyNote className="w-4 h-4" />
              </div>
              <span className="text-[11px] mt-0.5">Highlights & Notes</span>
            </button>
            <div className="relative">
              <button
                onClick={() => setShowMoreMenu(m => !m)}
                className="flex flex-col items-center text-foreground hover:opacity-70 transition-opacity"
              >
                <MoreVertical className="w-5 h-5" />
                <span className="text-[11px] mt-0.5">More</span>
              </button>
              {showMoreMenu && (
                <div className="absolute right-0 top-full mt-2 bg-white dark:bg-card border border-border rounded-lg shadow-xl py-2 w-56 z-40">
                  <button
                    onClick={() => { setShowShortcuts(true); setShowMoreMenu(false); }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors"
                  >
                    Keyboard Shortcuts
                  </button>
                  <button
                    onClick={() => { setEliminatorMode(m => !m); setShowMoreMenu(false); }}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors"
                  >
                    {eliminatorMode ? "✓ " : ""}Option Eliminator
                  </button>
                  <button
                    onClick={onExit}
                    className="w-full text-left px-4 py-2 text-sm hover:bg-muted transition-colors text-destructive"
                  >
                    Exit Section
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Dashed separator line */}
        <div className="mt-3 border-b border-dashed border-foreground/30" />

        {/* Practice Test banner */}
        <div className="-mx-6 mt-0 bg-foreground text-background text-center text-[13px] font-bold tracking-wider py-2.5">
          THIS IS A PRACTICE TEST
        </div>
      </header>

      {/* ============= MAIN SPLIT ============= */}
      <div className={`flex-1 ${isMath && !mathHasPassage ? "flex flex-col" : "grid grid-cols-1 md:grid-cols-2"} overflow-hidden relative`}>
        {/* Vertical divider */}
        {!isMath || mathHasPassage ? <div className="hidden md:block absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-foreground/30" /> : null}
        {/* Divider grip */}
        {!isMath || mathHasPassage ? <div className="hidden md:flex absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-7 bg-foreground/70 rounded items-center justify-center text-white z-10 cursor-ew-resize">
          <span className="text-[10px]">◀▶</span>
        </div> : null}

        {/* Left: Passage */}
        <div className={`px-10 py-8 overflow-y-auto ${isMath && !mathHasPassage ? "order-2 border-t border-foreground/20" : ""}`}>
          {currentQ.passage && (
            <p className="text-[18px] leading-[1.55] text-foreground whitespace-pre-line">
              {currentQ.passage}
            </p>
          )}
        </div>

        {/* Right: Question */}
        <div className={`px-10 py-8 overflow-y-auto ${isMath && !mathHasPassage ? "order-1" : ""}`}>
          {/* Question header strip */}
          <div className="flex items-stretch mb-5 -mx-10 border-y border-foreground/20">
            <div className="bg-foreground text-background w-11 h-11 flex items-center justify-center font-bold text-lg shrink-0 ml-10">
              {currentIndex + 1}
            </div>
            <div className="flex-1 flex items-center justify-between px-3">
              <button
                onClick={toggleReview}
                className="flex items-center gap-1.5 text-[14px] hover:opacity-70 transition-opacity"
              >
                <Bookmark className={`w-4 h-4 ${isMarked ? "fill-destructive text-destructive" : ""}`} />
                <span className={isMarked ? "text-destructive font-medium" : ""}>Mark for Review</span>
              </button>
              <button
                onClick={() => setEliminatorMode(m => !m)}
                title="Option Eliminator"
                className={`px-2 py-1 rounded transition-colors mr-10 ${
                  eliminatorMode ? "bg-foreground" : "bg-primary hover:bg-primary/90"
                }`}
              >
                <span className="text-white font-bold text-sm tracking-tight" style={{ textDecoration: "line-through" }}>
                  ABC
                </span>
              </button>
            </div>
          </div>

          {/* Question text */}
          <div className="flex items-center gap-2 mb-3 text-xs font-display font-semibold text-muted-foreground">
            {isMath ? <Calculator className="w-4 h-4" /> : null}
            <span>{isMath ? "Math" : "Reading and Writing"}</span>
            {isMath && currentQ.unit ? <span>· {currentQ.unit}</span> : null}
            {isMath && currentQ.topicTitle ? <span>· {currentQ.topicTitle}</span> : null}
          </div>

          <div className="text-[17px] leading-[1.5] text-foreground mb-5 whitespace-pre-line">
            <MathText text={currentQ.question} />
          </div>

          {/* Choices */}
          {!isFrq ? <div className="space-y-3">
            {["A", "B", "C", "D"].map(letter => {
              if (!currentQ.choices[letter]) return null;
              const isSelected = selectedAnswer === letter;
              const isElim = elimSet.has(letter);

              return (
                <div key={letter} className="flex items-center gap-3">
                  <button
                    onClick={() => handleSelectAnswer(letter)}
                    disabled={isElim || submitting}
                    className={`flex-1 flex items-center gap-4 px-5 py-3 rounded-lg border text-left transition-all ${
                      isElim
                        ? "border-foreground/30 bg-transparent cursor-not-allowed"
                        : isSelected
                        ? "border-foreground border-2 bg-foreground/[0.03]"
                        : "border-foreground/40 hover:border-foreground/70"
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-full border flex items-center justify-center text-[14px] font-medium shrink-0 ${
                        isSelected && !isElim
                          ? "border-foreground bg-foreground text-background"
                          : "border-foreground/60 text-foreground"
                      } ${isElim ? "line-through opacity-50" : ""}`}
                    >
                      {letter}
                    </span>
                    <span className={`text-[16px] flex-1 ${isElim ? "line-through opacity-50" : ""}`}>
                      <MathText text={currentQ.choices[letter]} />
                    </span>
                  </button>

                  {/* Eliminator toggle (right side) */}
                  {eliminatorMode && (
                    <div className="w-14 shrink-0 flex justify-center">
                      {isElim ? (
                        <button
                          onClick={() => handleEliminate(letter)}
                          title="Undo elimination"
                          className="text-xs text-foreground underline hover:opacity-70"
                        >
                          Undo
                        </button>
                      ) : (
                        <button
                          onClick={() => handleEliminate(letter)}
                          title="Eliminate choice"
                          className="w-8 h-8 rounded-full border border-foreground/60 text-foreground/60 hover:border-foreground hover:text-foreground flex items-center justify-center transition-colors"
                        >
                          <span className="text-xs font-medium line-through">{letter}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div> : (
            <div className="space-y-4 max-w-xl">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm font-display font-semibold text-foreground mb-2">Student-Produced Response</p>
                <p className="text-xs text-muted-foreground mb-4">정답을 직접 입력하세요.</p>
                <input
                  value={frqAnswer}
                  onChange={(e) => setFrqAnswer(e.target.value)}
                  placeholder="답 입력"
                  className="w-full h-12 rounded-lg border border-input bg-background px-4 text-base font-semibold outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                />
                <button
                  onClick={handleFrqSubmit}
                  disabled={submitting || !frqAnswer.trim()}
                  className="mt-3 inline-flex items-center justify-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  답 저장
                </button>
              </div>
            </div>
          )}
          {/* Explanation panel (only when explanations are released, hidden by default) */}
          {isAnswered && showExplanation && assignment.explanations_released && (
            <div className="mt-6 p-5 rounded-xl border border-border bg-muted/30 space-y-3">
              <h4 className="font-bold text-sm flex items-center gap-2">📖 해설</h4>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">정답: {currentQ.answer}</span>
                {isCorrect ? (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success font-semibold">✅ 정답</span>
                ) : (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive font-semibold">❌ 오답</span>
                )}
              </div>
              <div className="text-sm leading-relaxed">
                <FormattedExplanation text={currentQ.explanation} correctAnswer={currentQ.answer} />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ============= BOTTOM BAR ============= */}
      <footer className="border-t border-foreground/20 px-6 py-3 grid grid-cols-3 items-center relative">
        {/* Left: Student name */}
        <div className="text-[15px] font-bold text-foreground">{studentName}</div>

        {/* Center: Question navigator pill */}
        <div className="flex justify-center">
          <div className="relative">
            <button
              onClick={() => setShowNavigator(!showNavigator)}
              className="flex items-center gap-2 px-5 py-2 rounded-full bg-foreground text-background text-[14px] font-medium hover:opacity-90 transition-opacity"
            >
              Question {currentIndex + 1} of {questions.length}
              {showNavigator ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>

            {showNavigator && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setShowNavigator(false)} />
                <div className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-white dark:bg-card border border-border rounded-xl shadow-2xl w-[560px] z-40">
                  {/* Pointer triangle */}
                  <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-white dark:bg-card border-r border-b border-border rotate-45" />

                  <div className="px-6 pt-5 pb-4">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex-1" />
                      <h3 className="text-[15px] font-bold text-center">
                         {isMath ? "Section 2, Module 1: Math" : "Section 1, Module 1: Reading and Writing"}<br />Questions
                      </h3>
                      <div className="flex-1 flex justify-end">
                        <button onClick={() => setShowNavigator(false)} className="hover:opacity-70">
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div className="border-t border-border pt-3" />

                    {/* Legend */}
                    <div className="flex items-center justify-center gap-6 mb-4 text-[13px]">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 fill-foreground text-foreground" />
                        Current
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-4 h-4 border-2 border-dashed border-foreground/60 inline-block" />
                        Unanswered
                      </span>
                      <span className="flex items-center gap-1.5">
                        <Bookmark className="w-4 h-4 fill-destructive text-destructive" />
                        For Review
                      </span>
                    </div>

                    {/* Grid */}
                    <div className="grid grid-cols-10 gap-2 mb-4">
                      {questions.map((q, i) => {
                        const answered = answers.has(q.id);
                        const marked = markedForReview.has(q.id);
                        const current = i === currentIndex;
                        return (
                          <div key={q.id} className="relative pt-2">
                            {current && (
                              <MapPin className="absolute -top-1 left-1/2 -translate-x-1/2 w-4 h-4 fill-foreground text-foreground z-10" />
                            )}
                            <button
                              onClick={() => goToIndex(i)}
                              className={`relative w-full aspect-square flex items-center justify-center text-[13px] font-bold transition-all hover:scale-105 ${
                                answered
                                  ? "bg-primary text-primary-foreground border border-primary"
                                  : "border-2 border-dashed border-foreground/60 text-primary bg-card"
                              }`}
                            >
                              {marked && (
                                <Bookmark className="absolute -top-2 -right-1 w-3.5 h-3.5 fill-destructive text-destructive" />
                              )}
                              {i + 1}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-center pt-2 border-t border-border">
                      <button
                        onClick={handleFinish}
                        className="mt-3 px-6 py-2 rounded-full border-2 border-primary text-primary text-[14px] font-bold hover:bg-primary hover:text-primary-foreground transition-colors"
                      >
                        Go to Review Page
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: Back / Next */}
        <div className="flex items-center justify-end gap-2">
          {assignment.explanations_released && isAnswered && (
            <button
              onClick={() => setShowExplanation(s => !s)}
              className="px-4 py-2 rounded-full text-[13px] font-medium text-foreground hover:bg-muted transition-colors"
            >
              {showExplanation ? "해설 숨기기" : "해설 보기"}
            </button>
          )}
          <button
            onClick={handleBack}
            disabled={currentIndex === 0}
            className="px-5 py-2 rounded-full bg-primary text-primary-foreground text-[14px] font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Back
          </button>
          <button
            onClick={handleNext}
            className="px-5 py-2 rounded-full bg-primary text-primary-foreground text-[14px] font-bold hover:bg-primary/90 transition-colors"
          >
            Next
          </button>
        </div>
      </footer>

      {/* ============= DIRECTIONS MODAL ============= */}
      {showDirections && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowDirections(false)}>
          <div className="bg-white dark:bg-card max-w-2xl w-full rounded-xl p-6 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold">Directions</h2>
              <button onClick={() => setShowDirections(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-sm leading-relaxed">
              {isMath ? (
                <>
                  <p>Each question in this section either asks you to choose the best answer or to enter your own answer in the response box.</p>
                  <p>For multiple-choice questions, choose the best answer from the four options. For student-produced responses, solve the problem and enter your answer directly.</p>
                </>
              ) : (
                <>
                  <p>The questions in this section address a number of important reading and writing skills. Each question includes one or more passages, which may include a table or graph. Read each passage and question carefully, and then choose the best answer to the question based on the passage(s).</p>
                  <p>All questions in this section are multiple-choice with four answer choices. Each question has a single best answer.</p>
                </>
              )}
            </div>
            <button onClick={() => setShowDirections(false)} className="mt-6 w-full py-3 rounded-full bg-accent text-accent-foreground font-bold hover:opacity-90 transition-colors">
              Close
            </button>
          </div>
        </div>
      )}

      {/* ============= KEYBOARD SHORTCUTS MODAL ============= */}
      {showShortcuts && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowShortcuts(false)}>
          <div className="bg-white dark:bg-card max-w-3xl w-full rounded-xl p-6 max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-2xl font-bold">Keyboard Shortcuts</h2>
              <button onClick={() => setShowShortcuts(false)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-muted-foreground mb-4">For shortcuts including "F1", "F2", you may need to press "Fn" first.</p>

            <h3 className="text-lg font-bold mt-4 mb-2">Multiple-Choice Questions</h3>
            <table className="w-full text-sm border border-border">
              <thead className="bg-foreground text-background">
                <tr><th className="text-left p-2">Action</th><th className="text-left p-2">Shortcut</th></tr>
              </thead>
              <tbody>
                {[
                  ["Open/Close Keyboard Shortcuts", "F1"],
                  ["Back", "Cmd + Ctrl + B"],
                  ["Next", "Cmd + Ctrl + X"],
                  ["Mark for Review", "Cmd + Shift + V"],
                  ["Select/Deselect Option A", "Cmd + Ctrl + 1"],
                  ["Select/Deselect Option B", "Cmd + Ctrl + 2"],
                  ["Select/Deselect Option C", "Cmd + Ctrl + 3"],
                  ["Select/Deselect Option D", "Cmd + Ctrl + 4"],
                  ["Eliminate Option A", "Cmd + Option + 1"],
                  ["Eliminate Option B", "Cmd + Option + 2"],
                  ["Eliminate Option C", "Cmd + Option + 3"],
                  ["Eliminate Option D", "Cmd + Option + 4"],
                  ["Hide/Show Timer", "Cmd + Option + T"],
                ].map(([a, s]) => (
                  <tr key={a} className="border-t border-border">
                    <td className="p-2 font-semibold">{a}</td>
                    <td className="p-2">{s}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-center mt-6">
              <button onClick={() => setShowShortcuts(false)} className="px-8 py-2.5 rounded-full bg-accent text-accent-foreground font-bold hover:opacity-90 transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
