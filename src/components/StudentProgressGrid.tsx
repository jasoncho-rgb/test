import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  QUESTION_TYPE_NAMES,
  FILE_TITLES,
  STATUS_COLORS,
  STATUS_LABELS,
  type QuestionStatus,
  type BankQuestion,
  parseBankQuestions,
} from "@/data/questionBankTypes";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Eye, FileText, Brain, AlertTriangle, CheckCircle2 } from "lucide-react";
import { MathText } from "@/components/MathText";

interface FullStatusRecord {
  question_id: string;
  status: string;
  student_answer: string | null;
  original_answer: string | null;
  confidence_level: number | null;
  review_note: string | null;
  reason_wrong: string | null;
  passage_summary: string | null;
  option_explanations: any;
}

interface Props {
  studentId: string;
}

const STATUS_ORDER: QuestionStatus[] = [
  "correct", "wrong", "confused", "assigned", "explained", "reviewed", "unattempted",
];

const CONFIDENCE_LABELS: Record<number, string> = {
  1: "정답 확신 & 설명 가능",
  2: "정답 같지만 이유 불확실",
  3: "불확실 / 소거법",
  4: "완전 찍음",
};

export default function StudentProgressGrid({ studentId }: Props) {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [statusRecords, setStatusRecords] = useState<Map<string, FullStatusRecord>>(new Map());
  const [selectedLevel, setSelectedLevel] = useState<typeof FILE_TITLES[number]>("Foundation");
  const [loading, setLoading] = useState(true);
  const [selectedQuestion, setSelectedQuestion] = useState<BankQuestion | null>(null);

  useEffect(() => {
    async function load() {
      const [questionsRes, statusesRes] = await Promise.all([
        fetch("/questionBank.json").then(r => r.json()),
        supabase
          .from("question_statuses")
          .select("question_id, status, student_answer, original_answer, confidence_level, review_note, reason_wrong, passage_summary, option_explanations")
          .eq("student_id", studentId),
      ]);
      setQuestions(parseBankQuestions(questionsRes));
      const map = new Map<string, FullStatusRecord>();
      if (statusesRes.data) {
        for (const row of statusesRes.data as FullStatusRecord[]) {
          map.set(row.question_id, row);
        }
      }
      setStatusRecords(map);
      setLoading(false);
    }
    load();
  }, [studentId]);

  const getStatus = (qId: string): QuestionStatus => {
    return (statusRecords.get(qId)?.status as QuestionStatus) || "unattempted";
  };

  const levelQuestions = useMemo(
    () => questions.filter(q => q.fileTitle === selectedLevel),
    [questions, selectedLevel]
  );

  const groupedByType = useMemo(() => {
    const groups: Record<number, BankQuestion[]> = {};
    for (const q of levelQuestions) {
      if (!groups[q.questionType]) groups[q.questionType] = [];
      groups[q.questionType].push(q);
    }
    for (const key in groups) {
      groups[key].sort((a, b) => a.questionNumber - b.questionNumber);
    }
    return groups;
  }, [levelQuestions]);

  const summary = useMemo(() => {
    const counts: Record<QuestionStatus, number> = {
      unattempted: 0, assigned: 0, correct: 0, wrong: 0,
      confused: 0, explained: 0, reviewed: 0,
    };
    for (const q of levelQuestions) {
      counts[getStatus(q.id)]++;
    }
    return counts;
  }, [levelQuestions, statusRecords]);

  const totalQ = levelQuestions.length;
  const attempted = totalQ - summary.unattempted - summary.assigned;
  const correctRate = attempted > 0 ? Math.round((summary.correct / attempted) * 100) : 0;

  const isClickable = (status: QuestionStatus) => status !== "unattempted";

  const handleCellClick = (q: BankQuestion) => {
    const status = getStatus(q.id);
    if (!isClickable(status)) return;
    setSelectedQuestion(q);
  };

  const selectedRecord = selectedQuestion ? statusRecords.get(selectedQuestion.id) : null;
  const selectedStatus = selectedQuestion ? getStatus(selectedQuestion.id) : "unattempted";

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-6 h-6 border-3 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Level tabs */}
      <div className="flex gap-2">
        {FILE_TITLES.map(level => {
          const count = questions.filter(q => q.fileTitle === level).length;
          const done = questions.filter(q => q.fileTitle === level).filter(q => {
            const s = getStatus(q.id);
            return s !== "unattempted" && s !== "assigned";
          }).length;
          return (
            <button
              key={level}
              onClick={() => setSelectedLevel(level)}
              className={`px-4 py-2.5 rounded-xl text-sm font-display font-semibold transition-all
                ${selectedLevel === level
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
            >
              {level}
              <span className="ml-1.5 text-xs opacity-75">{done}/{count}</span>
            </button>
          );
        })}
      </div>

      {/* Summary bar */}
      <div className="card-game !p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="font-display font-bold text-sm">
            {selectedLevel} <span className="text-muted-foreground font-normal">({totalQ}문제)</span>
          </p>
          <p className="text-sm font-body">
            풀이 <span className="font-bold text-primary">{attempted}</span>문제
            {attempted > 0 && <> · 정답률 <span className="font-bold text-primary">{correctRate}%</span></>}
          </p>
        </div>

        <div className="h-3 rounded-full bg-muted overflow-hidden flex">
          {STATUS_ORDER.filter(s => summary[s] > 0).map(s => (
            <div
              key={s}
              className={`${STATUS_COLORS[s]} h-full transition-all duration-500`}
              style={{ width: `${(summary[s] / totalQ) * 100}%` }}
            />
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          {STATUS_ORDER.filter(s => summary[s] > 0).map(s => (
            <div key={s} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-sm ${STATUS_COLORS[s]}`} />
              <span className="text-xs font-body text-muted-foreground">
                {STATUS_LABELS[s]} ({summary[s]})
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Grid by question type */}
      {Object.entries(groupedByType)
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([typeNum, qs]) => (
          <div key={typeNum} className="space-y-2">
            <p className="font-display font-semibold text-sm">
              {QUESTION_TYPE_NAMES[Number(typeNum)] || `Type ${typeNum}`}
              <span className="text-muted-foreground font-normal ml-2 text-xs">{qs.length}문제</span>
            </p>
            <div className="flex flex-wrap gap-1">
              {qs.map(q => {
                const status = getStatus(q.id);
                const record = statusRecords.get(q.id);
                const clickable = isClickable(status);
                return (
                  <div
                    key={q.id}
                    onClick={() => handleCellClick(q)}
                    title={`#${q.questionNumber} (${q.difficulty}) - ${STATUS_LABELS[status]}`}
                    className={`w-6 h-6 rounded-md text-[9px] font-body flex items-center justify-center
                      ${STATUS_COLORS[status]} text-white/80 transition-transform hover:scale-125
                      ${clickable ? "cursor-pointer ring-offset-1 hover:ring-2 hover:ring-primary/40" : "cursor-default"}`}
                  >
                    {status === "unattempted"
                      ? <span className="text-foreground/40 text-[8px]">—</span>
                      : record?.student_answer
                        ? record.student_answer
                        : q.questionNumber}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

      {/* Detail Modal */}
      <Dialog open={!!selectedQuestion} onOpenChange={(open) => !open && setSelectedQuestion(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {selectedQuestion && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 font-display">
                  <span>#{selectedQuestion.questionNumber}</span>
                  <Badge variant="outline" className="text-xs">
                    {QUESTION_TYPE_NAMES[selectedQuestion.questionType]}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    난이도 {selectedQuestion.difficulty}
                  </Badge>
                  <Badge className={`${STATUS_COLORS[selectedStatus]} text-white text-xs border-0`}>
                    {STATUS_LABELS[selectedStatus]}
                  </Badge>
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4 mt-2">
                {/* Passage */}
                {selectedQuestion.passage && (
                  <div className="bg-muted/50 rounded-xl p-4 text-sm font-body leading-relaxed whitespace-pre-wrap max-h-48 overflow-y-auto">
                    <MathText text={selectedQuestion.passage} />
                  </div>
                )}

                {/* Question */}
                <div className="text-sm font-body font-medium"><MathText text={selectedQuestion.question} /></div>

                {/* Choices */}
                <div className="grid gap-2">
                  {Object.entries(selectedQuestion.choices).map(([key, val]) => {
                    const isCorrect = key === selectedQuestion.answer;
                    const isStudentAnswer = key === selectedRecord?.student_answer;
                    const isOriginalAnswer = selectedRecord?.original_answer && key === selectedRecord.original_answer;
                    return (
                      <div
                        key={key}
                        className={`px-3 py-2 rounded-lg text-sm font-body flex items-center gap-2 border
                          ${isCorrect ? "bg-emerald-50 border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-700" : ""}
                          ${isStudentAnswer && !isCorrect ? "bg-red-50 border-red-300 dark:bg-red-950/30 dark:border-red-700" : ""}
                          ${!isCorrect && !isStudentAnswer ? "border-border" : ""}`}
                      >
                        <span className="font-bold w-5">{key}.</span>
                        <span className="flex-1"><MathText text={String(val)} /></span>
                        {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                        {isStudentAnswer && !isCorrect && <span className="text-xs text-destructive font-bold shrink-0">학생 답</span>}
                        {isOriginalAnswer && selectedRecord?.original_answer !== selectedRecord?.student_answer && (
                          <span className="text-xs text-amber-600 font-bold shrink-0">최초 답</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Explanation */}
                <div className="bg-muted/30 rounded-xl p-4 space-y-1">
                  <p className="text-xs font-display font-bold text-muted-foreground flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> 정답 해설
                  </p>
                  <p className="text-sm font-body leading-relaxed">{selectedQuestion.explanation}</p>
                </div>

                {/* Student review data */}
                {selectedRecord && (
                  <div className="space-y-3 border-t pt-4">
                    <p className="text-xs font-display font-bold text-primary flex items-center gap-1">
                      <Brain className="w-3.5 h-3.5" /> 학생 리뷰 데이터
                    </p>

                    {/* Confidence */}
                    {selectedRecord.confidence_level != null && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-body text-muted-foreground">자신감:</span>
                        <Badge variant="secondary" className="text-xs">
                          Lv.{selectedRecord.confidence_level} — {CONFIDENCE_LABELS[selectedRecord.confidence_level] || ""}
                        </Badge>
                      </div>
                    )}

                    {/* Review note (blind review) */}
                    {selectedRecord.review_note && (
                      <div className="bg-purple-50 dark:bg-purple-950/20 rounded-lg p-3 space-y-1">
                        <p className="text-xs font-display font-bold text-purple-700 dark:text-purple-400 flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5" /> 블라인드 리뷰 메모
                        </p>
                        <p className="text-sm font-body whitespace-pre-wrap">{selectedRecord.review_note}</p>
                      </div>
                    )}

                    {/* Reason wrong */}
                    {selectedRecord.reason_wrong && (
                      <div className="bg-red-50 dark:bg-red-950/20 rounded-lg p-3 space-y-1">
                        <p className="text-xs font-display font-bold text-red-700 dark:text-red-400 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> 틀린 이유
                        </p>
                        <p className="text-sm font-body whitespace-pre-wrap">{selectedRecord.reason_wrong}</p>
                      </div>
                    )}

                    {/* Passage summary */}
                    {selectedRecord.passage_summary && (
                      <div className="bg-blue-50 dark:bg-blue-950/20 rounded-lg p-3 space-y-1">
                        <p className="text-xs font-display font-bold text-blue-700 dark:text-blue-400">지문 요약</p>
                        <p className="text-sm font-body whitespace-pre-wrap">{selectedRecord.passage_summary}</p>
                      </div>
                    )}

                    {/* Option explanations */}
                    {selectedRecord.option_explanations && typeof selectedRecord.option_explanations === "object" && (
                      <div className="bg-amber-50 dark:bg-amber-950/20 rounded-lg p-3 space-y-2">
                        <p className="text-xs font-display font-bold text-amber-700 dark:text-amber-400">선택지별 분석</p>
                        {Object.entries(selectedRecord.option_explanations as Record<string, string>).map(([key, text]) => (
                          text ? (
                            <div key={key} className="text-sm font-body">
                              <span className="font-bold">{key}.</span> {text}
                            </div>
                          ) : null
                        ))}
                      </div>
                    )}

                    {/* No review data */}
                    {!selectedRecord.review_note && !selectedRecord.reason_wrong && !selectedRecord.passage_summary && selectedRecord.confidence_level == null && (
                      <p className="text-xs text-muted-foreground font-body">아직 작성된 리뷰 데이터가 없습니다.</p>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
