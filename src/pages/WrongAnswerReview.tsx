import { useState, useEffect } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { BankQuestion, parseBankQuestions } from "@/data/questionBankTypes";
import { Save, CheckCircle2, BookOpen } from "lucide-react";
import { toast } from "sonner";

interface HomeworkAssignment {
  id: string;
  explanations_released: boolean;
  problem_uids: string[];
}

interface Props {
  profile: Profile;
  questionId: string;
  assignments?: HomeworkAssignment[];
  onExit: () => void;
}

export default function WrongAnswerReview({ profile, questionId, assignments = [], onExit }: Props) {
  const [question, setQuestion] = useState<BankQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [studentAnswer, setStudentAnswer] = useState<string | null>(null);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number>(0);
  const [reasonWrong, setReasonWrong] = useState("");
  const [passageSummary, setPassageSummary] = useState("");
  const [optionExplanations, setOptionExplanations] = useState<Record<string, string>>({
    A: "", B: "", C: "", D: "",
  });

  // Check if explanations are released for this question
  const explanationsReleased = assignments.some(
    a => a.explanations_released && a.problem_uids.includes(questionId)
  );

  useEffect(() => {
    Promise.all([
      fetch("/questionBank.json").then(r => r.json()),
      supabase
        .from("question_statuses")
        .select("student_answer, reason_wrong, passage_summary, option_explanations, time_spent_seconds")
        .eq("student_id", profile.user_id)
        .eq("question_id", questionId)
        .maybeSingle(),
    ]).then(([allQRaw, statusRes]) => {
      const q = parseBankQuestions(allQRaw).find(q => q.id === questionId);
      setQuestion(q || null);

      if (statusRes.data) {
        const d = statusRes.data as any;
        setStudentAnswer(d.student_answer);
        setTimeSpentSeconds(typeof d.time_spent_seconds === "number" ? d.time_spent_seconds : 0);
        if (d.reason_wrong) setReasonWrong(d.reason_wrong);
        if (d.passage_summary) setPassageSummary(d.passage_summary);
        if (d.option_explanations && typeof d.option_explanations === "object") {
          setOptionExplanations(prev => ({ ...prev, ...d.option_explanations }));
        }
      }
      setLoading(false);
    });
  }, [questionId, profile.user_id]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("question_statuses")
      .update({
        reason_wrong: reasonWrong || null,
        passage_summary: passageSummary || null,
        option_explanations: optionExplanations,
      })
      .eq("student_id", profile.user_id)
      .eq("question_id", questionId);

    if (error) {
      toast.error("저장 실패");
    } else {
      toast.success("오답노트 저장 완료");
    }
    setSaving(false);
  };

  const handleConfirmExplanation = async () => {
    setConfirming(true);
    // Save current notes first, then update status to explained
    const { error } = await supabase
      .from("question_statuses")
      .update({
        reason_wrong: reasonWrong || null,
        passage_summary: passageSummary || null,
        option_explanations: optionExplanations,
        status: "explained",
      })
      .eq("student_id", profile.user_id)
      .eq("question_id", questionId);

    if (error) {
      toast.error("상태 변경 실패");
    } else {
      toast.success("해설 확인 완료!");
      onExit();
    }
    setConfirming(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!question) return null;

  const correctAnswer = question.answer;
  const formatSecondsLabel = (seconds: number) => {
    if (seconds < 60) return `${seconds}초`;
    const minutes = Math.floor(seconds / 60);
    const remain = seconds % 60;
    return remain === 0 ? `${minutes}분` : `${minutes}분 ${remain}초`;
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar */}
      <header className="border-b bg-card px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-display font-bold text-sm">📝 오답노트</span>
          <span className="text-xs text-muted-foreground font-body">
            {question.fileTitle} · Type {question.questionType} · {question.difficulty}
          </span>
          {explanationsReleased && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-success/20 text-success font-display font-bold">
              해설 공개됨
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? "저장 중..." : "저장"}
          </button>
          <button onClick={onExit} className="text-sm text-muted-foreground hover:text-foreground underline">
            돌아가기
          </button>
        </div>
      </header>

      {/* Content — split layout */}
      <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
        {/* LEFT: Question + Passage + Choices + Explanation */}
        <div className="flex-1 p-6 overflow-y-auto border-r border-border bg-background min-w-0">
          <div className="space-y-6">
            <h2 className="font-display font-bold text-lg">Q{question.questionNumber}</h2>

            {question.passage && (
              <div className="bg-muted/30 border border-border rounded-xl p-4">
                <p className="font-body text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                  {question.passage}
                </p>
              </div>
            )}

            <p className="font-body text-sm text-foreground leading-relaxed whitespace-pre-wrap font-semibold">
              {question.question}
            </p>

            {/* Choices */}
            <div className="space-y-2">
              {["A", "B", "C", "D"].map(letter => {
                if (!question.choices[letter]) return null;
                const isMyAnswer = studentAnswer === letter;
                const isCorrect = correctAnswer === letter;
                return (
                  <div
                    key={letter}
                    className={`flex items-start gap-2 text-sm font-body p-2.5 rounded-lg ${
                      isCorrect
                        ? "bg-primary/10 border border-primary/30"
                        : isMyAnswer
                        ? "bg-destructive/10 border border-destructive/30"
                        : ""
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 mt-0.5 ${
                      isCorrect
                        ? "bg-primary text-primary-foreground"
                        : isMyAnswer
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}>
                      {letter}
                    </span>
                    <span className="text-foreground/80 flex-1">{question.choices[letter]}</span>
                    {isCorrect && (
                      <span className="text-[10px] text-primary font-display font-bold shrink-0 flex items-center gap-0.5">
                        <CheckCircle2 className="w-3 h-3" /> 정답
                      </span>
                    )}
                    {isMyAnswer && !isCorrect && (
                      <span className="text-[10px] text-destructive font-display font-bold shrink-0">내 답</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Answer summary */}
            <div className="flex items-center gap-3 pt-2 text-sm font-body">
              <span>
                내 답: <span className="font-display font-bold text-destructive">{studentAnswer || "—"}</span>
              </span>
              <span className="text-muted-foreground">
                소요 시간: <span className="font-display font-bold text-foreground">{formatSecondsLabel(timeSpentSeconds)}</span>
              </span>
              <span>
                정답: <span className="font-display font-bold text-primary">{correctAnswer}</span>
              </span>
            </div>

            {/* Explanation section — shown when tutor released explanations */}
            {explanationsReleased && question.explanation && (
              <div className="mt-2 p-4 rounded-xl border border-success/30 bg-success/5 space-y-2">
                <h4 className="font-display font-bold text-sm flex items-center gap-2 text-success">
                  <BookOpen className="w-4 h-4" />
                  해설
                </h4>
                <p className="font-body text-sm leading-relaxed text-foreground/90">
                  <FormattedExplanation text={question.explanation} correctAnswer={question.answer} />
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: 오답노트 fields */}
        <div className="md:w-[420px] shrink-0 p-6 overflow-y-auto bg-background">
          <div className="space-y-6">
            {explanationsReleased && (
              <div className="space-y-2">
                <p className="font-display font-bold text-sm">✅ 정답</p>
                <div className="p-3 rounded-xl border border-primary/30 bg-primary/5 text-sm font-body">
                  <span className="font-display font-bold text-primary text-lg mr-2">{correctAnswer}</span>
                  {question.choices[correctAnswer] && (
                    <span className="text-foreground/70">{question.choices[correctAnswer]}</span>
                  )}
                </div>
              </div>
            )}

            {/* (2) 왜 틀렸는지 */}
            <div className="space-y-2">
              <p className="font-display font-bold text-sm">❌ 왜 틀렸는지</p>
              <textarea
                value={reasonWrong}
                onChange={e => setReasonWrong(e.target.value)}
                placeholder="내가 왜 이 문제를 틀렸는지 적어보세요..."
                rows={4}
                className="w-full p-3 rounded-xl border border-border bg-background text-sm font-body resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* (3) 지문 요약 */}
            <div className="space-y-2">
              <p className="font-display font-bold text-sm">📖 지문 요약</p>
              <textarea
                value={passageSummary}
                onChange={e => setPassageSummary(e.target.value)}
                placeholder="지문의 핵심 내용을 요약해보세요..."
                rows={3}
                className="w-full p-3 rounded-xl border border-border bg-background text-sm font-body resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            {/* (4) 각 선택지 설명 */}
            <div className="space-y-3">
              <p className="font-display font-bold text-sm">💡 각 선택지 분석</p>
              {["A", "B", "C", "D"].map(letter => {
                if (!question.choices[letter]) return null;
                const isCorrect = correctAnswer === letter;
                return (
                  <div key={letter} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-display font-bold ${
                        isCorrect
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground"
                      }`}>
                        {letter}
                      </span>
                      <span className="text-xs text-foreground/70 font-body truncate flex-1">
                        {question.choices[letter]?.slice(0, 50)}{(question.choices[letter]?.length || 0) > 50 ? "..." : ""}
                      </span>
                      {isCorrect && <span className="text-[9px] text-primary font-display font-bold">정답</span>}
                    </div>
                    <textarea
                      value={optionExplanations[letter] || ""}
                      onChange={e => setOptionExplanations(prev => ({ ...prev, [letter]: e.target.value }))}
                      placeholder={isCorrect ? "왜 이 선택지가 정답인지..." : "왜 이 선택지가 오답인지..."}
                      rows={2}
                      className="w-full p-2 rounded-lg border border-border bg-background text-xs font-body resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                );
              })}
            </div>

            {/* Save button */}
            <button
              onClick={handleSave}
              disabled={saving}
              className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? "저장 중..." : "오답노트 저장"}
            </button>

            {/* Confirm explanation button — only when explanations released */}
            {explanationsReleased && (
              <button
                onClick={handleConfirmExplanation}
                disabled={confirming}
                className="w-full py-3 rounded-xl bg-success text-white font-display font-semibold hover:bg-success/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {confirming ? "처리 중..." : "해설 확인 완료!"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
