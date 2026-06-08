import { useState, useEffect, useMemo } from "react";
import { BankQuestion } from "@/data/questionBankTypes";
import { MATH_FILE_TITLES, MATH_UNITS, MATH_UNIT_SHORT, MATH_UNIT_COLORS } from "@/data/mathBankTypes";
import { loadQuestionBank } from "@/lib/question-bank";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { MathText } from "@/components/MathText";
import { formatMathQuestionTag } from "@/lib/mathText";

export default function AdminMathBank() {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFileTab, setActiveFileTab] = useState<number>(0);
  const [selectedQ, setSelectedQ] = useState<BankQuestion | null>(null);

  useEffect(() => {
    loadQuestionBank("math")
      .then((data) => {
        setQuestions(data.filter((q) => q.subject === "math"));
        setLoading(false);
      });
  }, []);

  const filtered = useMemo(
    () => questions.filter((q) => q.fileTitle === MATH_FILE_TITLES[activeFileTab]),
    [questions, activeFileTab]
  );

  // Build grid: rows = question number, cols = topic (within unit)
  // Group columns by unit so we can render unit headers spanning their topics
  const unitTopics = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const u of MATH_UNITS) map[u] = [];
    for (const q of filtered) {
      if (!map[q.unit]) map[q.unit] = [];
      if (!map[q.unit].includes(q.topic)) map[q.unit].push(q.topic);
    }
    for (const u of Object.keys(map)) {
      map[u].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    return map;
  }, [filtered]);

  // grid[topic][qnum] = question
  const grid = useMemo(() => {
    const map: Record<string, Record<number, BankQuestion>> = {};
    for (const q of filtered) {
      if (!map[q.topic]) map[q.topic] = {};
      map[q.topic][q.questionNumber] = q;
    }
    return map;
  }, [filtered]);

  const maxRows = useMemo(() => {
    let max = 0;
    for (const q of filtered) max = Math.max(max, q.questionNumber);
    return max;
  }, [filtered]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
        <p className="ml-3 font-body text-muted-foreground">문제 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Difficulty (file) tabs */}
      <div className="flex gap-0 border-b border-border">
        {MATH_FILE_TITLES.map((title, i) => {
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

      {/* Grid */}
      <div className="card-game overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr>
              <th className="sticky left-0 bg-card z-10 p-1.5 text-left font-display text-muted-foreground border-b border-r border-border w-8">#</th>
              {MATH_UNITS.map((unit) => {
                const topics = unitTopics[unit] || [];
                if (topics.length === 0) return null;
                const c = MATH_UNIT_COLORS[unit];
                return (
                  <th
                    key={unit}
                    colSpan={topics.length}
                    className={`p-1.5 text-center font-display font-semibold border-b border-r border-border ${c.header}`}
                  >
                    <span className="hidden md:inline">{MATH_UNIT_SHORT[unit] || unit}</span>
                    <span className="md:hidden">{unit.split(".")[0]}</span>
                  </th>
                );
              })}
            </tr>
            <tr>
              <th className="sticky left-0 bg-card z-10 p-1 border-b border-r border-border" />
              {MATH_UNITS.flatMap((unit) => {
                const c = MATH_UNIT_COLORS[unit];
                return (unitTopics[unit] || []).map((topic, idx, arr) => (
                  <th
                    key={`${unit}-${topic}`}
                    className={`p-1 text-center font-display text-[10px] border-b border-border ${c.sub} ${
                      idx === arr.length - 1 ? "border-r" : ""
                    }`}
                  >
                    {topic}
                  </th>
                ));
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.min(maxRows, 80) }, (_, rowIdx) => {
              const qnum = rowIdx + 1;
              return (
                <tr key={qnum} className="border-b border-border/50">
                  <td className="sticky left-0 bg-card z-10 p-1 text-center font-body text-muted-foreground border-r border-border text-[10px]">
                    {qnum}
                  </td>
                  {MATH_UNITS.flatMap((unit) => {
                    const c = MATH_UNIT_COLORS[unit];
                    return (unitTopics[unit] || []).map((topic, idx, arr) => {
                      const q = grid[topic]?.[qnum];
                      return (
                        <td
                          key={`${topic}-${qnum}`}
                          className={`p-0.5 text-center border-r border-border/30 ${
                            idx === arr.length - 1 ? "border-r-border" : ""
                          }`}
                        >
                          {q ? (
                            <button
                              onClick={() => setSelectedQ(q)}
                              className={`min-w-[28px] h-7 px-1.5 rounded-md mx-auto flex items-center justify-center transition-all cursor-pointer hover:ring-2 hover:scale-110 ${c.cell} ${c.ring}`}
                            >
                              <span className={`font-semibold text-[11px] whitespace-nowrap ${c.text}`}>{q.answer}</span>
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
        {maxRows > 80 && (
          <p className="text-xs text-muted-foreground text-center mt-2 font-body">
            전체 {maxRows}개 중 80개 표시
          </p>
        )}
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
              className="bg-card rounded-2xl shadow-xl max-w-md w-full p-6 border border-border"
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs text-muted-foreground font-body">{selectedQ.fileTitle}</p>
                  <h3 className="text-lg font-display font-bold">
                    {selectedQ.unit}
                  </h3>
                  <p className="text-sm text-muted-foreground font-body mt-0.5">
                    {formatMathQuestionTag(selectedQ)}
                  </p>
                </div>
                <button onClick={() => setSelectedQ(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-muted/50 rounded-xl p-4 mb-4 text-center">
                <p className="text-xs font-display text-muted-foreground mb-1">정답</p>
                <p className="text-2xl font-display font-bold text-primary">{selectedQ.answer}</p>
              </div>

              <div className="mb-4 rounded-xl border border-border bg-muted/20 p-4 text-sm font-body leading-relaxed">
                <MathText text={selectedQ.question} />
              </div>

              <div className="flex items-start gap-2 p-3 rounded-xl bg-muted border border-border">
                {selectedQ.format === "frq" ? (
                  <div className="space-y-3 w-full">
                    <p className="text-xs font-display text-muted-foreground">Free Response</p>
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                      <p className="text-xs font-display text-muted-foreground mb-1">정답</p>
                      <p className="text-2xl font-display font-bold text-primary">{selectedQ.answer}</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 w-full">
                    {Object.entries(selectedQ.choices).map(([letter, text]) => (
                      <div key={letter} className={`flex items-start gap-3 p-3 rounded-xl border ${letter === selectedQ.answer ? "border-success bg-success/10" : "border-border"}`}>
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 ${letter === selectedQ.answer ? "bg-success text-white" : "bg-muted text-muted-foreground"}`}>{letter}</span>
                        <span className="text-sm font-body flex-1"><MathText text={text} /></span>
                      </div>
                    ))}
                  </div>
                )}
                {selectedQ.explanation && (
                  <div className="w-full rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <p className="text-xs font-display text-primary mb-2">해설</p>
                    <div className="text-sm font-body leading-relaxed"><FormattedExplanation text={selectedQ.explanation} correctAnswer={selectedQ.answer} /></div>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
