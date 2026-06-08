import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { BankQuestion, parseBankQuestions } from "@/data/questionBankTypes";
import { ArrowLeft, ArrowRight, Timer } from "lucide-react";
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
}

interface ReviewData {
  question_id: string;
  student_answer: string | null;
  original_answer: string | null;
  confidence_level: number | null;
  review_note: string | null;
  status: string;
  time_spent_seconds?: number | null;
  review_time_spent_seconds?: number | null;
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

const confidenceLabels: Record<number, string> = {
  1: "✅ My original answer is correct, and I can explain the reason.",
  2: "🤔 My original answer is correct, but I don't know why.",
  3: "😐 I am not sure about the answer, but other options don't make sense.",
  4: "😵 I have no idea of the question, and I just randomly selected.",
};

export default function BlindReviewViewer({ profile, assignment, onExit }: Props) {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [reviewData, setReviewData] = useState<Map<string, ReviewData>>(new Map());
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    Promise.all([
      fetch("/questionBank.json").then(r => r.json()),
        supabase
          .from("question_statuses")
          .select("question_id, student_answer, original_answer, confidence_level, review_note, status, time_spent_seconds, review_time_spent_seconds, reason_wrong, passage_summary, option_explanations")
        .eq("student_id", profile.user_id)
        .in("question_id", assignment.problem_uids),
    ]).then(([allQRaw, statusRes]) => {
      const allQ = parseBankQuestions(allQRaw);
      const ordered = assignment.problem_uids
        .map(uid => allQ.find(q => q.id === uid))
        .filter(Boolean) as BankQuestion[];
      setQuestions(ordered);

      const dataMap = new Map<string, ReviewData>();
      if (statusRes.data) {
        for (const r of statusRes.data as ReviewData[]) {
          dataMap.set(r.question_id, r);
        }
      }
      setReviewData(dataMap);
      setLoading(false);
    });
  }, [assignment, profile.user_id]);

  const currentQ = questions[currentIndex];
  const currentData = currentQ ? reviewData.get(currentQ.id) : null;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!currentQ) return null;

  const displayAnswer = currentData?.student_answer || "—";
  const originalAnswer = currentData?.original_answer || displayAnswer;
  const answerChanged = currentData?.original_answer && currentData.student_answer !== currentData.original_answer;
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar */}
      <header className="border-b bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-sm">Blind Review</span>
          <span className="text-xs text-muted-foreground font-body">
            Question {currentIndex + 1} of {questions.length}
          </span>
        </div>
        <button onClick={onExit} className="text-sm text-muted-foreground hover:text-foreground underline">
          돌아가기
        </button>
      </header>

      {/* Progress bar */}
      <div className="h-1 bg-muted">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Content — split layout */}
      <ResizablePanelGroup direction="horizontal" className="flex-1 overflow-hidden">
        {/* LEFT: Question + Passage + Choices */}
        <ResizablePanel defaultSize={50} minSize={30} className="min-w-0 bg-background">
        <div className="h-full p-6 overflow-y-auto border-r border-border bg-background min-w-0">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground font-body">
                {currentQ.subject === "math" ? formatMathQuestionTag(currentQ) : `${currentQ.fileTitle} · Type ${currentQ.questionType} · ${currentQ.difficulty}`}
              </span>
            </div>

            <div className="space-y-4">
              <h2 className="font-display font-bold text-lg">Q{currentQ.questionNumber}</h2>
              {currentQ.passage && (
                <div className="bg-muted/30 border border-border rounded-xl p-4">
                  <div className="font-body text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                    <MathText text={currentQ.passage} />
                  </div>
                </div>
              )}

              <div className="font-body text-sm text-foreground leading-relaxed whitespace-pre-wrap font-semibold">
                <MathText text={currentQ.question} />
              </div>

               {/* Choices (read-only) */}
              <div className="space-y-2">
                {["A", "B", "C", "D"].map(letter => {
                  if (!currentQ.choices[letter]) return null;
                  const isMyAnswer = displayAnswer === letter;
                  const isOriginal = answerChanged && originalAnswer === letter;
                   const isCorrectChoice = currentQ.answer === letter;
                  return (
                    <div
                      key={letter}
                      className={`flex items-start gap-2 text-sm font-body p-2.5 rounded-lg border ${
                        isMyAnswer ? "border-foreground bg-muted/40" : isOriginal ? "border-border bg-muted/20" : "border-transparent"
                      }`}
                    >
                      <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 mt-0.5 ${
                         isMyAnswer ? "bg-foreground text-background" :
                        isOriginal ? "bg-muted text-foreground" :
                        "bg-muted text-muted-foreground"
                      }`}>
                        {letter}
                      </span>
                      <span className="text-foreground/80 flex-1"><MathText text={currentQ.choices[letter]} /></span>
                        {isMyAnswer && answerChanged && (
                         <span className="text-[10px] text-foreground font-display font-bold shrink-0">변경된 답</span>
                      )}
                      {isOriginal && (
                        <span className="text-[10px] text-muted-foreground font-display shrink-0">원래 답</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Answer info */}
              <div className="flex items-center gap-3 pt-2 text-sm font-body">
                <span>
                  내 답: <span className="font-display font-bold text-foreground">{displayAnswer}</span>
                </span>
                <span className="text-muted-foreground">
                  소요 시간: <span className="font-display font-bold text-foreground">{formatSecondsLabel(currentData?.time_spent_seconds)}</span>
                </span>
                <span className="text-muted-foreground">
                  리뷰 시간: <span className="font-display font-bold text-foreground">{formatSecondsLabel(currentData?.review_time_spent_seconds)}</span>
                </span>
                <span>
                  정답: <span className="font-display font-bold text-foreground">{currentQ.answer}</span>
                </span>
                {answerChanged && (
                  <span className="text-muted-foreground">
                    (원래: <span className="font-display font-bold">{originalAnswer}</span>)
                  </span>
                )}
              </div>

              {assignment.explanations_released && currentQ.explanation && (
                <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-2">
                  <p className="font-display font-bold text-sm text-success">해설</p>
                  <div className="text-sm font-body leading-relaxed text-foreground/90">
                    <FormattedExplanation text={currentQ.explanation} correctAnswer={currentQ.answer} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        </ResizablePanel>

        <ResizableHandle withHandle className="w-3 bg-border/80 hover:bg-primary/30 transition-colors cursor-col-resize after:w-3" />

        {/* RIGHT: Confidence + Note */}
        <ResizablePanel defaultSize={50} minSize={30} maxSize={70} className="min-w-[320px] bg-background">
        <div className="h-full p-6 overflow-y-auto bg-background">
          <div className="space-y-6">
            {/* Question number badge */}
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-muted text-foreground flex items-center justify-center text-sm font-display font-bold">
                {currentIndex + 1}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-display font-bold bg-muted text-muted-foreground">
                Type {currentQ.questionType} · {currentQ.difficulty}
              </span>
            </div>

            <div className="border-t" />

            {/* Confidence Level */}
            <div className="space-y-2">
              <p className="font-display font-bold text-sm">How confident were you?</p>
              {[1, 2, 3, 4].map(level => (
                <div
                  key={level}
                  className={`p-3 rounded-xl text-sm font-body border-2 ${
                    currentData?.confidence_level === level
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted-foreground opacity-50"
                  }`}
                >
                  {confidenceLabels[level]}
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="font-display font-bold text-sm">Text summary</p>
              <div className="rounded-xl border border-border bg-muted/20 px-3 py-2 text-sm font-body text-foreground">
                내 답: <span className="font-display font-bold text-foreground">{displayAnswer}</span>
              </div>
              {currentData?.passage_summary ? (
                <div className="p-3 rounded-xl border border-border bg-muted/30 text-sm font-body whitespace-pre-wrap">{currentData.passage_summary}</div>
              ) : <p className="text-sm text-muted-foreground font-body">기록 없음</p>}
            </div>

            <div className="space-y-2">
              <p className="font-display font-bold text-sm">각 선택지 이유</p>
              {currentData?.option_explanations && Object.values(currentData.option_explanations).some(Boolean) ? (
                <div className="space-y-2">
                  {Object.entries(currentData.option_explanations).map(([key, text]) => {
                    if (!text) return null;
                    const isMyChoice = displayAnswer === key;
                    return (
                      <div key={key} className="p-2.5 rounded-lg border border-border bg-muted/20 text-sm font-body">
                        <div className="mb-1 flex items-center gap-2 text-xs font-body text-muted-foreground">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center font-display font-bold ${isMyChoice ? "bg-foreground text-background" : "bg-muted text-foreground"}`}>{key}</span>
                          {isMyChoice && <span className="font-display font-bold text-foreground">내 답</span>}
                        </div>
                        <span className="text-foreground">{text}</span>
                      </div>
                    );
                  })}
                </div>
              ) : <p className="text-sm text-muted-foreground font-body">기록 없음</p>}
            </div>

            {/* Navigation */}
            <div className="flex gap-2 pt-4">
              <button
                onClick={() => currentIndex > 0 && setCurrentIndex(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="flex-1 py-3 rounded-xl border border-border text-foreground font-display font-semibold hover:bg-muted transition-colors disabled:opacity-30 flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" /> Prev
              </button>
              <button
                onClick={() => currentIndex < questions.length - 1 && setCurrentIndex(currentIndex + 1)}
                disabled={currentIndex === questions.length - 1}
                className="flex-1 py-3 rounded-xl bg-primary text-primary-foreground font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Question grid */}
            <div className="grid grid-cols-6 gap-1.5">
              {questions.map((q, i) => {
                const data = reviewData.get(q.id);
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(i)}
                    className={`w-full aspect-square rounded-lg text-[10px] font-display font-bold flex items-center justify-center transition-all ${
                      i === currentIndex
                        ? "bg-primary text-primary-foreground ring-2 ring-primary/30"
                        : data?.confidence_level
                        ? "bg-violet-500/20 text-violet-600 hover:bg-violet-500/30"
                        : "bg-muted text-muted-foreground hover:bg-muted/80"
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
