import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { BankQuestion } from "@/data/questionBankTypes";
import { loadQuestionBank } from "@/lib/question-bank";
import { ArrowRight, Copy, Edit3, Timer, Calculator, Bookmark } from "lucide-react";
import { toast } from "sonner";
import Mascot from "@/components/Mascot";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { MathText } from "@/components/MathText";
import { formatMathQuestionTag } from "@/lib/mathText";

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
  onComplete: () => void;
}

interface BlindReviewEntry {
  questionId: string;
  confidenceLevel: number | null;
  passageSummary: string;
  optionExplanations: Record<string, string>;
  changedAnswer: string | null;
  reviewTimeSpentSeconds: number;
}

interface SavedQuestionStatus {
  question_id: string;
  student_answer: string | null;
  original_answer: string | null;
  time_spent_seconds: number | null;
  review_time_spent_seconds: number | null;
  confidence_level: number | null;
  passage_summary: string | null;
  option_explanations: Record<string, string> | null;
}

const EMPTY_OPTION_EXPLANATIONS = { A: "", B: "", C: "", D: "" };

const formatSecondsLabel = (seconds: number | null | undefined) => {
  const value = seconds ?? 0;
  if (value < 60) return `${value}초`;
  const minutes = Math.floor(value / 60);
  const remain = value % 60;
  return remain === 0 ? `${minutes}분` : `${minutes}분 ${remain}초`;
};

const getMathWorkbookPage = (question: BankQuestion, allQuestions: BankQuestion[]) => {
  if (question.subject !== "math") return null;

  const ordered = allQuestions
    .filter((q) => q.subject === "math" && q.fileTitle === question.fileTitle)
    .sort((a, b) => {
      const topicA = Number(a.topic || 0) || 0;
      const topicB = Number(b.topic || 0) || 0;
      if (topicA !== topicB) return topicA - topicB;
      return a.questionNumber - b.questionNumber;
    });

  const index = ordered.findIndex((q) => q.id === question.id);
  return index >= 0 ? index + 1 : null;
};

const normalizeOptionExplanations = (value?: Record<string, string> | null) => ({
  A: value?.A ?? "",
  B: value?.B ?? "",
  C: value?.C ?? "",
  D: value?.D ?? "",
});

export default function HomeworkBlindReview({ profile, assignment, onExit, onComplete }: Props) {
  const isRevisitMode = assignment.status === "completed";

  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [answers, setAnswers] = useState<Map<string, string>>(new Map());
  const [solvingTimes, setSolvingTimes] = useState<Map<string, number>>(new Map());
  const [reviewTimes, setReviewTimes] = useState<Map<string, number>>(new Map());
  const [entryMap, setEntryMap] = useState<Record<string, BlindReviewEntry>>({});
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [confidenceLevel, setConfidenceLevel] = useState<number | null>(null);
  const [passageSummary, setPassageSummary] = useState("");
  const [optionExplanations, setOptionExplanations] = useState<Record<string, string>>(EMPTY_OPTION_EXPLANATIONS);
  const [changingAnswer, setChangingAnswer] = useState(false);
  const [newAnswer, setNewAnswer] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submittingFinal, setSubmittingFinal] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [reviewElapsed, setReviewElapsed] = useState(0);
  const reviewTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    Promise.all([
      loadQuestionBank("mixed"),
      supabase
        .from("question_statuses")
        .select("question_id, student_answer, original_answer, time_spent_seconds, review_time_spent_seconds, confidence_level, passage_summary, option_explanations")
        .eq("student_id", profile.user_id)
        .in("question_id", assignment.problem_uids),
    ]).then(([allQ, statusRes]) => {
      const ordered = assignment.problem_uids
        .map((uid) => allQ.find((q) => q.id === uid))
        .filter(Boolean) as BankQuestion[];
      setQuestions(ordered);

      const ansMap = new Map<string, string>();
      const timeMap = new Map<string, number>();
      const reviewTimeMap = new Map<string, number>();
      const loadedEntries: Record<string, BlindReviewEntry> = {};

      if (statusRes.data) {
        for (const row of statusRes.data as SavedQuestionStatus[]) {
          const original = row.original_answer || row.student_answer || "";
          if (original) ansMap.set(row.question_id, original);
          if (typeof row.time_spent_seconds === "number") timeMap.set(row.question_id, row.time_spent_seconds);
          if (typeof row.review_time_spent_seconds === "number") reviewTimeMap.set(row.question_id, row.review_time_spent_seconds);

          loadedEntries[row.question_id] = {
            questionId: row.question_id,
            confidenceLevel: row.confidence_level,
            passageSummary: row.passage_summary || "",
            optionExplanations: normalizeOptionExplanations(row.option_explanations),
            reviewTimeSpentSeconds: row.review_time_spent_seconds || 0,
            changedAnswer:
              row.original_answer && row.student_answer && row.student_answer !== row.original_answer
                ? row.student_answer
                : null,
          };
        }
      }

      setAnswers(ansMap);
      setSolvingTimes(timeMap);
      setReviewTimes(reviewTimeMap);
      setEntryMap(loadedEntries);
      setLoading(false);
    });
  }, [assignment.problem_uids, profile.user_id]);

  const currentQ = questions[currentIndex];
  const solvingTime = currentQ ? (solvingTimes.get(currentQ.id) || 0) : 0;

  useEffect(() => {
    if (!currentQ) return;

    const savedEntry = entryMap[currentQ.id];
    setConfidenceLevel(savedEntry?.confidenceLevel ?? null);
    setPassageSummary(savedEntry?.passageSummary ?? "");
    setOptionExplanations(savedEntry?.optionExplanations ?? { ...EMPTY_OPTION_EXPLANATIONS });
    setChangingAnswer(Boolean(savedEntry?.changedAnswer));
    setNewAnswer(savedEntry?.changedAnswer ?? null);
    setReviewElapsed(savedEntry?.reviewTimeSpentSeconds ?? reviewTimes.get(currentQ.id) ?? 0);
  }, [currentQ?.id, reviewTimes]);

  useEffect(() => {
    if (!currentQ) return;

    if (reviewTimerRef.current) clearInterval(reviewTimerRef.current);
    reviewTimerRef.current = setInterval(() => {
      setReviewElapsed((prev) => prev + 1);
    }, 1000);

    return () => {
      if (reviewTimerRef.current) clearInterval(reviewTimerRef.current);
    };
  }, [currentQ?.id]);

  const myAnswer = currentQ ? answers.get(currentQ.id) || "—" : "—";
  const workbookPage = currentQ ? getMathWorkbookPage(currentQ, questions) : null;

  const buildCurrentEntry = useCallback((): BlindReviewEntry | null => {
    if (!currentQ) return null;
    return {
      questionId: currentQ.id,
      confidenceLevel,
      passageSummary,
      optionExplanations: normalizeOptionExplanations(optionExplanations),
      changedAnswer: changingAnswer ? newAnswer : null,
      reviewTimeSpentSeconds: reviewElapsed,
    };
  }, [changingAnswer, confidenceLevel, currentQ, newAnswer, optionExplanations, passageSummary, reviewElapsed]);

  const saveCurrentDraft = useCallback(() => {
    const nextEntry = buildCurrentEntry();
    if (!nextEntry || !currentQ) return null;

    setEntryMap((prev) => ({
      ...prev,
      [currentQ.id]: nextEntry,
    }));

    setReviewTimes((prev) => {
      const next = new Map(prev);
      next.set(currentQ.id, nextEntry.reviewTimeSpentSeconds);
      return next;
    });

    setAnswers((prev) => {
      const next = new Map(prev);
      if (nextEntry.changedAnswer) {
        next.set(currentQ.id, next.get(currentQ.id) || myAnswer);
      }
      return next;
    });

    return nextEntry;
  }, [buildCurrentEntry, currentQ, myAnswer]);

  const handleNext = () => {
    if (!currentQ) return;
    saveCurrentDraft();

    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setShowResults(true);
    }
  };

  const handleFinalSubmit = async () => {
    const currentEntry = buildCurrentEntry();
    const finalEntries = {
      ...entryMap,
      ...(currentEntry && currentQ ? { [currentQ.id]: currentEntry } : {}),
    };

    setSubmittingFinal(true);
    try {
      for (const question of questions) {
        const entry = finalEntries[question.id];
        if (!entry) continue;

        const originalAnswer = answers.get(question.id) || null;
        const finalAnswer = entry.changedAnswer || originalAnswer;

        await supabase
          .from("question_statuses")
          .upsert({
            student_id: profile.user_id,
            question_id: question.id,
            status: "reviewed",
            student_answer: finalAnswer,
            confidence_level: entry.confidenceLevel,
            passage_summary: entry.passageSummary || null,
            option_explanations: normalizeOptionExplanations(entry.optionExplanations),
            review_time_spent_seconds: entry.reviewTimeSpentSeconds,
          } as never, { onConflict: "student_id,question_id" });
      }

      if (!isRevisitMode) {
        await supabase
          .from("homework_assignments")
          .update({ status: "completed" })
          .eq("id", assignment.id);
      }

      toast.success(isRevisitMode ? "블라인드 리뷰 수정사항을 저장했어요." : "숙제가 완료되었습니다! 🎉");
      setDone(true);
    } catch {
      toast.error("저장 중 오류가 발생했습니다.");
    } finally {
      setSubmittingFinal(false);
    }
  };

  const correctCount = useMemo(() => {
    return questions.filter((q) => {
      const entry = entryMap[q.id];
      const reviewedAnswer = entry?.changedAnswer || answers.get(q.id);
      return reviewedAnswer === q.answer;
    }).length;
  }, [answers, entryMap, questions]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!currentQ) return null;

  if (done) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-lg w-full space-y-6 text-center">
          <div className="text-5xl">🎉</div>
          <h1 className="text-2xl font-display font-bold">
            {isRevisitMode ? "블라인드 리뷰 저장 완료!" : "블라인드 리뷰 완료!"}
          </h1>
          <p className="text-sm text-muted-foreground font-body">
            {isRevisitMode
              ? "작성했던 블라인드 리뷰 기록을 다시 저장했어요."
              : `총 ${questions.length}문제의 블라인드 리뷰를 완료했어요.`}
            <br />
            수업에서 선생님이 채점 후 해설을 공개하면 확인할 수 있어요.
          </p>
          <button
            onClick={onComplete}
            className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-display font-semibold hover:bg-primary/90 transition-colors"
          >
            돌아가기
          </button>
        </div>
      </div>
    );
  }

  if (showResults) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl w-full items-center">
          <div className="flex flex-col items-center space-y-4">
            <Mascot
              mood="happy"
              size="lg"
              message={isRevisitMode ? "블라인드 리뷰 수정본을 저장할까요?" : "블라인드 리뷰를 모두 완료했어요! 제출해주세요 🎉"}
            />
          </div>
          <div className="space-y-6 text-center">
            <div>
              <span className="text-6xl font-display font-bold">{questions.length}</span>
              <span className="text-2xl text-muted-foreground font-display">문제</span>
              <p className="text-muted-foreground font-body mt-1">
                {isRevisitMode ? `${correctCount}/${questions.length} 문제 검토됨` : "블라인드 리뷰 완료"}
              </p>
            </div>
            <p className="text-sm text-muted-foreground font-body">
              {isRevisitMode ? "저장하면 기존 블라인드 리뷰 기록이 업데이트돼요." : "선생님이 채점 후 결과를 알려드릴게요."}
            </p>
            <button
              onClick={handleFinalSubmit}
              disabled={submittingFinal}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-display font-semibold text-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {submittingFinal ? "저장 중..." : isRevisitMode ? "💾 변경사항 저장" : "📤 제출하기"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-sm">Blind Review</span>
          <span className="text-xs text-muted-foreground font-body">
            Question {currentIndex + 1} of {questions.length}
          </span>
          {isRevisitMode && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-display font-bold">
              저장된 리뷰 수정
            </span>
          )}
        </div>
        <button onClick={onExit} className="text-sm text-muted-foreground hover:text-foreground underline">
          나가기
        </button>
      </header>

      <div className="h-1 bg-muted">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
        <ResizablePanel defaultSize={50} minSize={30} className="min-w-0 bg-white dark:bg-background">
          <div
            className="h-full overflow-y-auto border-r border-border"
            style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
          >
            {(() => {
              const isMath = currentQ.subject === "math";
              const mathHasPassage = Boolean(currentQ.passage?.trim());
              const useSplit = isMath; // English/RW always single column; Math keeps split
              const showSplit = useSplit && (!isMath || mathHasPassage);
              const activeAnswer = changingAnswer ? newAnswer : myAnswer;

              const headerStrip = (
                <div className="flex items-stretch mb-5 -mx-8 border-y border-foreground/20">
                  <div className="bg-foreground text-background w-11 h-11 flex items-center justify-center font-bold text-lg shrink-0 ml-8">
                    {currentIndex + 1}
                  </div>
                  <div className="flex-1 flex items-center justify-between px-3 mr-8">
                    <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      {isMath ? <Calculator className="w-4 h-4" /> : null}
                      <span className="font-semibold">
                        {isMath ? formatMathQuestionTag(currentQ) : `${currentQ.fileTitle} · Type ${currentQ.questionType} · ${currentQ.difficulty}`}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        if (changingAnswer) {
                          setChangingAnswer(false);
                          setNewAnswer(null);
                        } else {
                          setChangingAnswer(true);
                          setNewAnswer(myAnswer);
                        }
                      }}
                      className="flex items-center gap-1.5 text-[13px] hover:opacity-70 transition-opacity"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span className={`font-body ${changingAnswer ? "text-destructive font-medium" : ""}`}>
                        {changingAnswer ? "변경 취소" : "Change my answer"}
                      </span>
                    </button>
                  </div>
                </div>
              );

              const choicesBlock = (
                <div className="space-y-3">
                  {["A", "B", "C", "D"].map((letter) => {
                    if (!currentQ.choices[letter]) return null;
                    const isSelected = activeAnswer === letter;
                    const isOriginal = myAnswer === letter;
                    const interactive = changingAnswer;

                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => interactive && setNewAnswer(letter)}
                        disabled={!interactive}
                        className={`w-full flex items-center gap-4 px-5 py-3 rounded-lg border text-left transition-all ${
                          isSelected
                            ? "border-foreground border-2 bg-foreground/[0.03]"
                            : "border-foreground/40"
                        } ${interactive ? "hover:border-foreground/70 cursor-pointer" : "cursor-default"}`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full border flex items-center justify-center text-[14px] font-medium shrink-0 ${
                            isSelected
                              ? "border-foreground bg-foreground text-background"
                              : "border-foreground/60 text-foreground"
                          }`}
                        >
                          {letter}
                        </span>
                        <span className="text-[16px] flex-1">
                          <MathText text={currentQ.choices[letter]} />
                        </span>
                        {!changingAnswer && isOriginal && (
                          <span className="text-[11px] font-bold text-muted-foreground shrink-0 font-body">내 답</span>
                        )}
                        {changingAnswer && isOriginal && !isSelected && (
                          <span className="text-[11px] text-muted-foreground shrink-0 font-body">기존 답</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );

              const infoBlock = (
                <div className="flex items-center gap-4 pt-5 mt-5 border-t border-foreground/10 flex-wrap text-[13px] text-muted-foreground font-body">
                  <span>
                    내 답: <span className="font-bold text-foreground">{activeAnswer || "—"}</span>
                  </span>
                  <span>
                    소요 시간: <span className="font-bold text-foreground">{formatSecondsLabel(solvingTime)}</span>
                  </span>
                  <span>
                    리뷰 시간: <span className="font-bold text-foreground">{formatSecondsLabel(reviewElapsed)}</span>
                  </span>
                </div>
              );

              const explanationBlock = assignment.explanations_released && currentQ.explanation ? (
                <div className="mt-5 rounded-xl border border-success/30 bg-success/5 p-4 space-y-2">
                  <p className="font-bold text-sm text-success font-body">해설</p>
                  <div className="text-sm leading-relaxed text-foreground/90 font-body">
                    <FormattedExplanation text={currentQ.explanation} correctAnswer={currentQ.answer} />
                  </div>
                </div>
              ) : null;

              const workbookBlock = isMath && workbookPage ? (
                <div className="mt-5 flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border text-sm font-semibold text-muted-foreground font-body">
                  <Copy className="w-4 h-4" />
                  Math {currentQ.fileTitle} {workbookPage}쪽 확인하기
                </div>
              ) : null;

              const questionText = (
                <div className="text-[17px] leading-[1.5] text-foreground mb-5 whitespace-pre-line font-semibold">
                  <MathText text={currentQ.question} />
                </div>
              );

              const passageBlock = currentQ.passage ? (
                <div className="text-[17px] leading-[1.55] text-foreground whitespace-pre-line">
                  <MathText text={currentQ.passage} />
                </div>
              ) : null;

              if (useSplit) {
                // MATH: keep split (passage left, question/choices right) when applicable
                return (
                  <div className={`min-h-full ${showSplit ? "grid grid-cols-1 md:grid-cols-2" : "flex flex-col"} relative`}>
                    {showSplit && (
                      <div className="hidden md:block absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-foreground/30 pointer-events-none" />
                    )}
                    <div className={`px-8 py-6 ${isMath && !mathHasPassage ? "order-2 border-t border-foreground/20" : ""}`}>
                      {passageBlock}
                    </div>
                    <div className={`px-8 py-6 ${isMath && !mathHasPassage ? "order-1" : ""}`}>
                      {headerStrip}
                      {questionText}
                      {choicesBlock}
                      {infoBlock}
                      {explanationBlock}
                      {workbookBlock}
                    </div>
                  </div>
                );
              }

              // ENGLISH: single column — passage → question → choices → explanation
              return (
                <div className="px-8 py-6 max-w-3xl mx-auto">
                  {passageBlock && (
                    <div className="mb-6 pb-6 border-b border-foreground/15">
                      {passageBlock}
                    </div>
                  )}
                  {headerStrip}
                  {questionText}
                  {choicesBlock}
                  {infoBlock}
                  {explanationBlock}
                </div>
              );
            })()}
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle className="w-3 bg-border/80 hover:bg-primary/30 transition-colors cursor-col-resize after:w-3" />

        <ResizablePanel defaultSize={50} minSize={30} maxSize={70} className="min-w-[320px] bg-white dark:bg-background">
          <div
            className="h-full p-8 overflow-y-auto"
            style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
          >
            <div className="max-w-2xl mx-auto space-y-7">
              {/* Timer banner */}
              <div className="flex items-center justify-center gap-3 border-y border-foreground/20 py-3 -mx-8 px-8">
                <Timer className="w-4 h-4 text-foreground" />
                <span className="text-[13px] text-muted-foreground font-body">블라인드 리뷰</span>
                <span className="font-mono font-bold text-lg text-foreground tracking-wider">
                  {Math.floor(reviewElapsed / 60).toString().padStart(2, "0")}:{(reviewElapsed % 60).toString().padStart(2, "0")}
                </span>
              </div>

              {/* Question header strip — matches left */}
              <div className="flex items-stretch -mx-8 border-y border-foreground/20">
                <div className="bg-foreground text-background w-11 h-11 flex items-center justify-center font-bold text-lg shrink-0 ml-8">
                  {currentIndex + 1}
                </div>
                <div className="flex-1 flex items-center px-3 mr-8">
                  <span className="font-semibold text-[13px] text-muted-foreground">
                    Type {currentQ.questionType} · {currentQ.difficulty}
                  </span>
                </div>
              </div>

              {/* How confident */}
              <div className="space-y-3">
                <p className="font-bold text-[17px] text-foreground">How confident are you?</p>
                <div className="space-y-2.5">
                  {[
                    { level: 1, label: "My original answer is correct, and I can explain the reason.", emoji: "✅" },
                    { level: 2, label: "My original answer is correct, but I don't know why.", emoji: "🤔" },
                    { level: 3, label: "I am not sure about the answer, but other options don't make sense.", emoji: "😐" },
                    { level: 4, label: "I have no idea of the question, and I just randomly selected.", emoji: "😵" },
                  ].map((opt) => {
                    const selected = confidenceLevel === opt.level;
                    return (
                      <button
                        key={opt.level}
                        onClick={() => setConfidenceLevel(opt.level)}
                        className={`w-full text-left px-5 py-3 rounded-lg border text-[15px] transition-all flex items-start gap-3 ${
                          selected
                            ? "border-foreground border-2 bg-foreground/[0.03] text-foreground"
                            : "border-foreground/40 hover:border-foreground/70 text-foreground/80"
                        }`}
                      >
                        <span className="text-lg leading-none shrink-0">{opt.emoji}</span>
                        <span className="leading-snug">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Text summary */}
              <div className="space-y-3 pt-2 border-t border-foreground/10">
                <p className="font-bold text-[17px] text-foreground">Text summary</p>
                <div className="rounded-lg border border-foreground/30 bg-foreground/[0.02] px-4 py-2.5 text-[14px] text-foreground font-body">
                  내 답: <span className="font-bold text-foreground">{changingAnswer ? (newAnswer || "—") : myAnswer}</span>
                </div>
                <textarea
                  value={passageSummary}
                  onChange={(e) => setPassageSummary(e.target.value)}
                  placeholder="핵심 포인트를 짧게 정리해보세요..."
                  className="w-full min-h-[100px] p-3.5 rounded-lg border border-foreground/30 bg-background text-[15px] resize-none focus:outline-none focus:border-foreground transition-colors"
                  style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
                />
              </div>

              {/* Per-choice reasons */}
              <div className="space-y-4 pt-2 border-t border-foreground/10">
                <p className="font-bold text-[17px] text-foreground">각 선택지 이유</p>
                {["A", "B", "C", "D"].map((letter) => {
                  if (!currentQ.choices[letter]) return null;
                  const isMyChoice = (changingAnswer ? newAnswer : myAnswer) === letter;
                  const isCorrect = assignment.explanations_released && currentQ.answer === letter;
                  const accent = isCorrect ? "text-success" : "text-destructive";
                  return (
                    <div key={letter} className="space-y-2">
                      <div className="flex items-center gap-3 text-[14px]">
                        <span
                          className={`w-7 h-7 rounded-full border flex items-center justify-center text-[13px] font-bold shrink-0 ${
                            isMyChoice
                              ? "border-foreground bg-foreground text-background"
                              : "border-foreground/60 text-foreground"
                          }`}
                        >
                          {letter}
                        </span>
                        <span className={`flex-1 truncate text-[15px] ${assignment.explanations_released ? `${accent} font-bold` : "text-foreground"}`}>
                          <MathText text={currentQ.choices[letter]} />
                        </span>
                        {isMyChoice && (
                          <span className="text-[11px] font-bold text-muted-foreground shrink-0 font-body">내 답</span>
                        )}
                      </div>
                      <textarea
                        value={optionExplanations[letter] || ""}
                        onChange={(e) => setOptionExplanations((prev) => ({ ...prev, [letter]: e.target.value }))}
                        placeholder="왜 정답/오답인지"
                        className="w-full min-h-[68px] p-3 rounded-lg border border-foreground/30 bg-background text-[14px] resize-none focus:outline-none focus:border-foreground transition-colors"
                        style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
                      />
                    </div>
                  );
                })}
              </div>

              <button
                onClick={handleNext}
                disabled={confidenceLevel === null}
                className="w-full py-3.5 rounded-lg bg-foreground text-background font-bold text-[15px] hover:bg-foreground/90 transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
                style={{ fontFamily: "'Source Serif Pro', 'Noto Serif', Georgia, serif" }}
              >
                {currentIndex < questions.length - 1 ? (
                  <>
                    Next <ArrowRight className="w-4 h-4" />
                  </>
                ) : isRevisitMode ? (
                  "변경사항 확인하기"
                ) : (
                  "Complete Review 🎉"
                )}
              </button>
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
