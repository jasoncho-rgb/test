import { useState, useEffect } from "react";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";
import { Coins, Lightbulb, ArrowLeft, ArrowRight } from "lucide-react";

export default function QuestionScreen() {
  const {
    questions, currentQuestionIndex, setCurrentQuestionIndex,
    addUserAnswer, setScreen, coins, spendCoins, hintsUsed, useHint,
  } = useGame();

  const q = questions[currentQuestionIndex];
  const [selected, setSelected] = useState<string | null>(null);
  const [timer, setTimer] = useState(0);
  const [showHintMenu, setShowHintMenu] = useState(false);

  const currentHints = hintsUsed[q?.id] || [];
  const eliminated = currentHints.includes("eliminate") ? getEliminatedChoices(q) : [];

  useEffect(() => {
    const interval = setInterval(() => setTimer((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setSelected(null);
  }, [currentQuestionIndex]);

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  const handleNext = () => {
    if (selected && q) {
      addUserAnswer({
        questionId: q.id,
        selected,
        isCorrect: selected === q.answer,
      });
    }

    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1);
    } else {
      setScreen("submission");
    }
  };

  const handleBack = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(currentQuestionIndex - 1);
    }
  };

  const buyHint = (type: string, cost: number) => {
    if (q && spendCoins(cost)) {
      useHint(q.id, type);
    }
    setShowHintMenu(false);
  };

  if (!q) return null;

  return (
    <ScreenWrapper className="justify-start pt-4">
      <div className="w-full max-w-4xl">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-4 card-game !py-3 !px-4">
          <span className="font-display font-semibold text-sm text-primary">
            Section 1 · Reading and Writing
          </span>
          <span className="font-display font-bold text-foreground">{formatTime(timer)}</span>
          <div className="flex items-center gap-3">
            <div className="relative">
              <button
                onClick={() => setShowHintMenu(!showHintMenu)}
                className="flex items-center gap-1 text-sm font-body text-coin hover:text-accent transition-colors"
              >
                <Lightbulb className="w-4 h-4" />
                Hint
              </button>
              {showHintMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="absolute right-0 top-8 bg-card border border-border rounded-xl p-3 shadow-lg z-10 space-y-2 min-w-[180px]"
                >
                  <button onClick={() => buyHint("light", 5)} className="w-full text-left text-sm hover:bg-muted p-2 rounded-lg font-body" disabled={currentHints.includes("light")}>
                    💡 Light Hint (5 coins)
                  </button>
                  <button onClick={() => buyHint("strong", 10)} className="w-full text-left text-sm hover:bg-muted p-2 rounded-lg font-body" disabled={currentHints.includes("strong")}>
                    🔦 Strong Hint (10 coins)
                  </button>
                  <button onClick={() => buyHint("eliminate", 15)} className="w-full text-left text-sm hover:bg-muted p-2 rounded-lg font-body" disabled={currentHints.includes("eliminate")}>
                    ✂️ Eliminate 2 (15 coins)
                  </button>
                </motion.div>
              )}
            </div>
            <span className="flex items-center gap-1 text-sm font-display font-bold text-coin">
              <Coins className="w-4 h-4" /> {coins}
            </span>
          </div>
        </div>

        {/* Split layout */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Passage */}
          <div className="card-game space-y-3 max-h-[60vh] overflow-y-auto">
            <span className="text-xs font-display text-muted-foreground">{q.questionLabel}</span>
            <p className="text-foreground font-body leading-relaxed">{q.passage}</p>
            {currentHints.includes("light") && (
              <div className="bg-coin/10 border border-coin/30 rounded-xl p-3 text-sm font-body">
                💡 Topic: {q.topic}
              </div>
            )}
            {currentHints.includes("strong") && (
              <div className="bg-coin/10 border border-coin/30 rounded-xl p-3 text-sm font-body">
                🔦 {q.logicBreakdown.substring(0, 100)}...
              </div>
            )}
          </div>

          {/* Right: Question + Choices */}
          <div className="card-game space-y-4">
            <p className="font-body font-semibold text-foreground">{q.question}</p>

            <div className="space-y-2">
              {q.choices.map((c) => {
                const isEliminated = eliminated.includes(c.label);
                return (
                  <motion.button
                    key={c.label}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => !isEliminated && setSelected(c.label)}
                    disabled={isEliminated}
                    className={`w-full flex items-start gap-3 p-3 rounded-xl border-2 text-left transition-all font-body ${
                      isEliminated
                        ? "opacity-30 cursor-not-allowed border-border"
                        : selected === c.label
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/40"
                    }`}
                  >
                    <span className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center font-display font-bold text-sm ${
                      selected === c.label ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    }`}>
                      {c.label}
                    </span>
                    <span className="text-sm pt-1">{c.text}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom nav */}
        <div className="flex justify-between items-center mt-4">
          <GameButton
            variant="muted"
            size="sm"
            onClick={handleBack}
            disabled={currentQuestionIndex === 0}
          >
            <ArrowLeft className="w-4 h-4 mr-1 inline" /> Back
          </GameButton>

          <span className="text-sm text-muted-foreground font-body">
            {currentQuestionIndex + 1} / {questions.length}
          </span>

          <GameButton
            variant="primary"
            size="sm"
            onClick={handleNext}
            disabled={!selected}
          >
            {currentQuestionIndex < questions.length - 1 ? "Next" : "Submit"} <ArrowRight className="w-4 h-4 ml-1 inline" />
          </GameButton>
        </div>
      </div>
    </ScreenWrapper>
  );
}

function getEliminatedChoices(q: any): string[] {
  if (!q) return [];
  const wrong = q.choices.filter((c: any) => c.label !== q.answer).map((c: any) => c.label);
  return wrong.slice(0, 2);
}
