import { useState, useEffect, useMemo } from "react";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import GameButton from "@/components/GameButton";
import { rawToScaledScore, questionTypes } from "@/data/scoring";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Flame, Zap, Coins, Trophy, Lock, X, Eye, EyeOff, CheckCircle2, XCircle } from "lucide-react";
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

const courseTabs = [
  { name: "Foundation", count: null },
  { name: "Advanced", count: null },
  { name: "Mock '24", count: null, locked: true },
  { name: "Mock '25", count: null, locked: true },
  { name: "Mock '26", count: null, locked: true },
];

export default function ProgressScreen() {
  const { role, userAnswers, questions, streak, xp, coins, level, blindReviewMarks, setScreen } = useGame();
  const [activeTab, setActiveTab] = useState(0);
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedQ, setSelectedQ] = useState<BankQuestion | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  const isAdmin = role === "tutor" || role === "academy";

  useEffect(() => {
    fetch("/questionBank.json")
      .then((r) => r.json())
      .then((data) => {
        setBankQuestions(parseBankQuestions(data));
        setLoading(false);
      });
  }, []);

  const correct = userAnswers.filter((a) => a.isCorrect).length;
  const scaledScore = rawToScaledScore(correct);

  const calibrated = blindReviewMarks.filter((m, i) => {
    const ans = userAnswers[i];
    if (!ans) return false;
    return (m.selfAssessment === "wrong" && !ans.isCorrect) || (m.selfAssessment === "right" && ans.isCorrect);
  }).length;
  const calibrationPct = blindReviewMarks.length > 0 ? Math.round((calibrated / blindReviewMarks.length) * 100) : 0;

  const typeAccuracy = questionTypes.map((type) => {
    const typeQs = questions.filter((q) => q.questionType === type.id);
    const typeAnswers = userAnswers.filter((a) => typeQs.some((q) => q.id === a.questionId));
    const typeCorrect = typeAnswers.filter((a) => a.isCorrect).length;
    return { ...type, correct: typeCorrect, total: typeAnswers.length, pct: typeAnswers.length > 0 ? Math.round((typeCorrect / typeAnswers.length) * 100) : 0 };
  });

  // Get the active file title from tab
  const activeFileTitle = courseTabs[activeTab]?.name as typeof FILE_TITLES[number] | undefined;

  const filtered = useMemo(
    () => bankQuestions.filter((q) => q.fileTitle === activeFileTitle),
    [bankQuestions, activeFileTitle]
  );

  // Group: typeId -> difficulty -> questions[]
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

  const getQuestionStatus = (q: BankQuestion | undefined): QuestionStatus | null => {
    if (!q) return null;
    if (isAdmin) return null;
    const ans = userAnswers.find((a) => a.questionId === q.id);
    const brMark = blindReviewMarks.find((m) => m.questionId === q.id);
    if (brMark?.selfAssessment === "wrong" && ans && !ans.isCorrect) return "reviewed";
    if (ans?.isCorrect === true && brMark?.changedAnswer && brMark.changedAnswer !== ans.selected) return "confused";
    if (ans?.isCorrect) return "correct";
    if (ans && !ans.isCorrect) return "wrong";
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
    if (status === "unattempted") return <span className="text-foreground/40 text-[10px]">—</span>;
    return <span className="font-bold text-xs text-white">{q.answer}</span>;
  };

  const canClick = (q: BankQuestion | undefined) => {
    if (!q) return false;
    if (isAdmin) return true;
    const status = getQuestionStatus(q);
    return status !== "unattempted";
  };

  return (
    <ScreenWrapper className="justify-start pt-4">
      <div className="w-full max-w-7xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setScreen("dashboard")} className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl font-display font-bold">📊 Progress</h1>
        </div>

        {/* Tabs */}
        <div className="flex gap-0 border-b border-border mb-4 overflow-x-auto">
          {courseTabs.map((tab, i) => (
            <button
              key={tab.name}
              onClick={() => !tab.locked && setActiveTab(i)}
              className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-1 ${
                activeTab === i
                  ? "bg-card text-foreground border-border -mb-px"
                  : tab.locked
                  ? "bg-muted/50 text-muted-foreground border-transparent cursor-not-allowed"
                  : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
              }`}
            >
              {tab.name}
              {tab.locked && <Lock className="w-3 h-3" />}
              {tab.count && <span className="text-xs text-muted-foreground ml-1">({tab.count})</span>}
            </button>
          ))}
        </div>

        {/* Main Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Left Stats Column */}
          <div className="space-y-4">
            <div className="card-game text-center">
              <p className="text-xs font-display text-muted-foreground mb-1">Estimated R&W Score</p>
              <p className="font-display font-bold text-3xl text-primary">{scaledScore}</p>
              <p className="text-xs text-muted-foreground font-body">out of 800</p>
            </div>
            <div className="card-game space-y-2">
              <StatRow icon={<Flame className="w-4 h-4 text-streak" />} label="Streak" value={streak} />
              <StatRow icon={<Zap className="w-4 h-4 text-xp" />} label="XP" value={xp} />
              <StatRow icon={<Coins className="w-4 h-4 text-coin" />} label="Coins" value={coins} />
              <StatRow icon={<Trophy className="w-4 h-4 text-primary" />} label="Level" value={level} />
            </div>
            <div className="card-game text-center">
              <p className="text-xs font-display text-muted-foreground mb-1">Confidence Calibration</p>
              <p className="font-display font-bold text-2xl text-confidence">{calibrationPct}%</p>
            </div>
            <div className="card-game space-y-2">
              <p className="text-xs font-display font-semibold mb-2">Type Accuracy</p>
              {typeAccuracy.map((t) => (
                <div key={t.id} className="space-y-0.5">
                  <div className="flex justify-between text-xs font-body">
                    <span className="truncate">{t.id}. {t.name}</span>
                    <span className="text-muted-foreground">{t.pct}%</span>
                  </div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${t.pct}%` }} transition={{ delay: 0.2 + t.id * 0.05 }} className="h-full bg-primary rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Question Bank Grid */}
          <div className="lg:col-span-3 card-game overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }} className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
                <span className="ml-2 text-sm text-muted-foreground font-body">Loading...</span>
              </div>
            ) : (
              <>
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
                    Showing first 80 rows of {maxRows}.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mt-6 text-center">
          <GameButton variant="muted" size="md" onClick={() => setScreen("dashboard")}>← Back to Dashboard</GameButton>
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

              {selectedQ.passage && (
                <div className="bg-muted/50 rounded-xl p-4 mb-4 text-sm font-body leading-relaxed max-h-40 overflow-y-auto">
                  {selectedQ.passage}
                </div>
              )}

              <p className="font-body text-sm font-medium mb-3">{selectedQ.question}</p>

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
                        showAnswer && isAnswer ? "border-success bg-success/10" :
                        showAnswer && isStudentPick && !isAnswer ? "border-destructive bg-destructive/10" :
                        "border-border"
                      }`}
                    >
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 ${
                        showAnswer && isAnswer ? "bg-success text-white" :
                        showAnswer && isStudentPick && !isAnswer ? "bg-destructive text-white" :
                        "bg-muted text-muted-foreground"
                      }`}>{letter}</span>
                      <span className="text-sm font-body flex-1">{selectedQ.choices[letter]}</span>
                      {showAnswer && isAnswer && <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />}
                      {showAnswer && isStudentPick && !isAnswer && <XCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />}
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => setShowAnswer(!showAnswer)}
                className="flex items-center gap-2 mx-auto px-4 py-2 rounded-xl bg-primary/10 text-primary font-display font-semibold text-sm hover:bg-primary/20 transition-colors"
              >
                {showAnswer ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {showAnswer ? "Hide Answer" : "Show Answer"}
              </button>

              <AnimatePresence>
                {showAnswer && selectedQ.explanation && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-4 p-4 bg-primary/5 rounded-xl border border-primary/20">
                      <p className="text-xs font-display font-semibold text-primary mb-2">Explanation</p>
                      <p className="text-sm font-body leading-relaxed text-foreground/90">{selectedQ.explanation}</p>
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

function StatRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">{icon}<span className="text-sm font-body">{label}</span></div>
      <span className="font-display font-bold">{value}</span>
    </div>
  );
}
