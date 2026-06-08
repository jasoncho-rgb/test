import { useState, useEffect, useMemo } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import { BankQuestion, QUESTION_TYPE_NAMES, DIFFICULTIES, FILE_TITLES, QuestionStatus, STATUS_LABELS, STATUS_COLORS, STATUS_DOT_COLORS, parseBankQuestions } from "@/data/questionBankTypes";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, X, BookOpen, CheckCircle2, XCircle, Eye, EyeOff } from "lucide-react";
import { MathText } from "@/components/MathText";

export default function QuestionBankScreen() {
  const { role, userAnswers, blindReviewMarks, setScreen } = useGame();
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFileTab, setActiveFileTab] = useState<number>(0);
  const [selectedQ, setSelectedQ] = useState<BankQuestion | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  const isAdmin = role === "tutor" || role === "academy";

  useEffect(() => {
    fetch("/questionBank.json")
      .then((r) => r.json())
      .then((data) => {
        setQuestions(parseBankQuestions(data));
        setLoading(false);
      });
  }, []);

  const answeredIds = useMemo(() => new Set(userAnswers.map((a) => a.questionId)), [userAnswers]);

  const filtered = useMemo(
    () => questions.filter((q) => q.fileTitle === FILE_TITLES[activeFileTab]),
    [questions, activeFileTab]
  );

  // Group: typeId -> difficulty -> questions[]
  const grid = useMemo(() => {
    const map: Record<number, Record<string, BankQuestion[]>> = {};
    for (const q of filtered) {
      if (!map[q.questionType]) map[q.questionType] = { E: [], M: [], H: [] };
      map[q.questionType][q.difficulty].push(q);
    }
    // Sort each array by questionNumber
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

  // Determine question status
  const getQuestionStatus = (q: BankQuestion | undefined): QuestionStatus | null => {
    if (!q) return null;
    
    // For admin, show all as a neutral style
    if (isAdmin) return null;

    const ans = userAnswers.find((a) => a.questionId === q.id);
    const brMark = blindReviewMarks.find((m) => m.questionId === q.id);

    // TODO: These will come from DB later
    // For now, derive from local state
    // Purple: student completed error review (placeholder - check brMark selfAssessment)
    if (brMark?.selfAssessment === "wrong" && ans && !ans.isCorrect) {
      // If they marked themselves wrong and it was wrong, treat as "reviewed" for demo
      return "reviewed";
    }
    // Orange: was correct but changed answer in blind review and got it wrong
    if (ans?.isCorrect === true && brMark?.changedAnswer && brMark.changedAnswer !== ans.selected) {
      return "confused";
    }
    // Blue: correct
    if (ans?.isCorrect) return "correct";
    // Red: wrong
    if (ans && !ans.isCorrect) return "wrong";
    // Gray: not attempted
    return "unattempted";
  };

  const getCellColor = (q: BankQuestion | undefined) => {
    if (!q) return "";
    if (isAdmin) return "bg-primary/15 hover:bg-primary/30";
    const status = getQuestionStatus(q);
    if (!status) return "";
    return STATUS_COLORS[status];
  };

  const getCellContent = (q: BankQuestion | undefined) => {
    if (!q) return null;
    if (isAdmin) return <span className="font-semibold text-xs text-foreground">{q.answer}</span>;
    const status = getQuestionStatus(q);
    if (status === "unattempted") return <span className="text-white/60 text-[10px]">—</span>;
    return <span className="font-bold text-xs text-white">{q.answer}</span>;
  };

  const canClick = (q: BankQuestion | undefined) => {
    if (!q) return false;
    if (isAdmin) return true;
    const status = getQuestionStatus(q);
    return status !== "unattempted";
  };

  if (loading) {
    return (
      <ScreenWrapper className="items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full" />
        <p className="mt-3 font-body text-muted-foreground">Loading question bank...</p>
      </ScreenWrapper>
    );
  }

  return (
    <ScreenWrapper className="justify-start pt-4">
      <div className="w-full max-w-7xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setScreen("dashboard")} className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <BookOpen className="w-5 h-5 text-primary" />
          <h1 className="text-xl font-display font-bold">Question Bank</h1>
          <span className="text-xs font-body text-muted-foreground ml-auto">
            {filtered.length} questions
          </span>
        </div>

        {/* File Title Tabs */}
        <div className="flex gap-0 border-b border-border mb-4 overflow-x-auto">
          {FILE_TITLES.map((title, i) => {
            const count = questions.filter((q) => q.fileTitle === title).length;
            return (
              <button
                key={title}
                onClick={() => setActiveFileTab(i)}
                className={`px-5 py-2.5 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap ${
                  activeFileTab === i
                    ? "bg-card text-foreground border-border -mb-px"
                    : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
                }`}
              >
                {title}
                <span className="text-xs text-muted-foreground ml-1.5">({count})</span>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        {!isAdmin && (
          <div className="flex gap-3 mb-3 text-xs font-body flex-wrap">
            {(Object.keys(STATUS_LABELS) as QuestionStatus[]).map((status) => (
              <div key={status} className="flex items-center gap-1.5">
                <div className={`w-3 h-3 rounded ${STATUS_DOT_COLORS[status]}`} />
                <span className="text-muted-foreground">{STATUS_LABELS[status]}</span>
              </div>
            ))}
          </div>
        )}

        {/* Grid Table */}
        <div className="card-game overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 bg-card z-10 p-1.5 text-left font-display text-muted-foreground border-b border-r border-border w-8">#</th>
                {typeIds.map((typeId) => (
                  <th key={typeId} colSpan={3} className="p-1.5 text-center font-display font-semibold border-b border-border text-foreground">
                    <span className="hidden md:inline">{typeId}. {QUESTION_TYPE_NAMES[typeId]}</span>
                    <span className="md:hidden">{typeId}</span>
                  </th>
                ))}
              </tr>
              <tr>
                <th className="sticky left-0 bg-card z-10 p-1 border-b border-r border-border" />
                {typeIds.map((typeId) =>
                  DIFFICULTIES.map((d) => (
                    <th key={`${typeId}-${d}`} className={`p-1 text-center font-display text-[10px] border-b border-border ${d === "E" ? "text-success" : d === "M" ? "text-amber-500" : "text-destructive"}`}>
                      {d}
                    </th>
                  ))
                )}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: Math.min(maxRows, 80) }, (_, rowIdx) => (
                <tr key={rowIdx} className="border-b border-border/50">
                  <td className="sticky left-0 bg-card z-10 p-1 text-center font-body text-muted-foreground border-r border-border text-[10px]">
                    {rowIdx + 1}
                  </td>
                  {typeIds.map((typeId) =>
                    DIFFICULTIES.map((d) => {
                      const q = grid[typeId]?.[d]?.[rowIdx];
                      const clickable = canClick(q);
                      return (
                        <td key={`${typeId}-${d}-${rowIdx}`} className="p-0.5 text-center border-r border-border/30 last:border-r-0">
                          {q ? (
                            <button
                              onClick={() => clickable && (setSelectedQ(q), setShowAnswer(false))}
                              disabled={!clickable}
                              className={`w-7 h-7 rounded-md mx-auto flex items-center justify-center transition-all ${getCellColor(q)} ${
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
          {maxRows > 80 && (
            <p className="text-xs text-muted-foreground text-center mt-2 font-body">
              Showing first 80 rows of {maxRows}. Use filters to narrow down.
            </p>
          )}
        </div>

        {/* Back button */}
        <div className="mt-6 text-center">
          <button onClick={() => setScreen("dashboard")} className="btn-game-muted px-6 py-2 text-sm">
            ← Back to Dashboard
          </button>
        </div>
      </div>

      {/* Detail Modal */}
      <AnimatePresence>
        {selectedQ && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => setSelectedQ(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-card rounded-2xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6 border border-border"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-display font-bold ${
                    selectedQ.difficulty === "E" ? "bg-success/20 text-success" :
                    selectedQ.difficulty === "M" ? "bg-amber-500/20 text-amber-600" :
                    "bg-destructive/20 text-destructive"
                  }`}>
                    {selectedQ.difficulty === "E" ? "Easy" : selectedQ.difficulty === "M" ? "Medium" : "Hard"}
                  </span>
                  <span className="text-sm font-display font-semibold">
                    Type {selectedQ.questionType}: {QUESTION_TYPE_NAMES[selectedQ.questionType]}
                  </span>
                  <span className="text-xs text-muted-foreground font-body">#{selectedQ.questionNumber}</span>
                </div>
                <button onClick={() => setSelectedQ(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Passage */}
              {selectedQ.passage && (
                <div className="bg-muted/50 rounded-xl p-4 mb-4 text-sm font-body leading-relaxed max-h-40 overflow-y-auto">
                  {selectedQ.passage}
                </div>
              )}

              {/* Question */}
              <div className="font-body text-sm font-medium mb-3"><MathText text={selectedQ.question} /></div>

              {/* Choices */}
              <div className="space-y-2 mb-4">
                {["A", "B", "C", "D"].map((letter) => {
                  if (!selectedQ.choices[letter]) return null;
                  const isAnswer = selectedQ.answer === letter;
                  const studentAns = userAnswers.find((a) => a.questionId === selectedQ.id);
                  const isStudentPick = studentAns?.selected === letter;

                  return (
                    <div
                      key={letter}
                      className={`flex items-start gap-3 p-3 rounded-xl border transition-all ${
                        showAnswer && isAnswer
                          ? "border-success bg-success/10"
                          : showAnswer && isStudentPick && !isAnswer
                          ? "border-destructive bg-destructive/10"
                          : "border-border"
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 ${
                        showAnswer && isAnswer ? "bg-success text-white" :
                        showAnswer && isStudentPick && !isAnswer ? "bg-destructive text-white" :
                        "bg-muted text-muted-foreground"
                      }`}>
                        {letter}
                      </span>
                      <span className="text-sm font-body flex-1"><MathText text={selectedQ.choices[letter]} /></span>
                      {showAnswer && isAnswer && <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />}
                      {showAnswer && isStudentPick && !isAnswer && <XCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />}
                    </div>
                  );
                })}
              </div>

              {/* Show/Hide Answer Button */}
              <button
                onClick={() => setShowAnswer(!showAnswer)}
                className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl bg-primary/10 text-primary font-display font-semibold text-sm hover:bg-primary/20 transition-colors"
              >
                {showAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showAnswer ? "Hide Answer" : "Show Answer"}
              </button>

              {/* Explanation */}
              <AnimatePresence>
                {showAnswer && selectedQ.explanation && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 p-4 bg-primary/5 rounded-xl border border-primary/20">
                      <p className="text-xs font-display font-semibold text-primary mb-2">Explanation</p>
                      <p className="text-sm font-body leading-relaxed text-foreground/90"><FormattedExplanation text={selectedQ.explanation} correctAnswer={selectedQ.answer} /></p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ScreenWrapper>
  );
}
