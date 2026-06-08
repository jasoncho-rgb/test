import { useState } from "react";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";
import { ArrowLeft, ChevronDown, ChevronUp, CheckCircle2, XCircle } from "lucide-react";

export default function FeedbackScreen() {
  const { questions, userAnswers, setScreen } = useGame();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const wrongTopics = userAnswers.filter((a) => !a.isCorrect).map((a) => questions.find((q) => q.id === a.questionId)?.topic).filter(Boolean);
  const uniqueTopics = [...new Set(wrongTopics)];

  return (
    <ScreenWrapper className="justify-start pt-4">
      <div className="w-full max-w-4xl">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => setScreen("reveal")} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-xl font-display font-bold">📝 Detailed Feedback</h1>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card-game space-y-3">
            <h2 className="font-display font-bold text-sm">🎯 Focus Areas</h2>
            {uniqueTopics.length > 0 ? uniqueTopics.map((topic) => (
              <div key={topic} className="bg-destructive/10 text-destructive rounded-xl px-3 py-2 text-sm font-body">{topic}</div>
            )) : <p className="text-sm text-success font-body">Perfect! No wrong answers 🎉</p>}
          </div>
          <div className="md:col-span-2 space-y-3">
            {questions.map((q) => {
              const answer = userAnswers.find((a) => a.questionId === q.id);
              const isCorrect = answer?.isCorrect;
              const isExpanded = expandedId === q.id;
              return (
                <motion.div key={q.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card-game">
                  <button onClick={() => setExpandedId(isExpanded ? null : q.id)} className="w-full flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {isCorrect ? <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" /> : <XCircle className="w-5 h-5 text-destructive flex-shrink-0" />}
                      <div className="text-left">
                        <p className="font-display font-semibold text-sm">{q.questionLabel}</p>
                        <p className="text-xs text-muted-foreground font-body">{q.topic}</p>
                      </div>
                    </div>
                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {isExpanded && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="mt-4 space-y-3 border-t border-border pt-4">
                      <div>
                        <p className="text-xs font-display font-semibold text-muted-foreground mb-1">Logic Breakdown</p>
                        <p className="text-sm font-body text-foreground">{q.logicBreakdown}</p>
                      </div>
                      <div>
                        <p className="text-xs font-display font-semibold text-muted-foreground mb-1">Answer: {q.answer}</p>
                        <p className="text-sm font-body text-foreground">{q.explanation}</p>
                      </div>
                      <div className="space-y-1.5">
                        <p className="text-xs font-display font-semibold text-muted-foreground">Choice Analysis</p>
                        {q.choices.map((c) => (
                          <div key={c.label} className={`text-sm font-body p-2 rounded-lg ${c.label === q.answer ? "bg-success/10 text-success" : c.label === answer?.selected ? "bg-destructive/10 text-destructive" : "text-muted-foreground"}`}>
                            <span className="font-display font-bold">{c.label}:</span> {q.choiceExplanations[c.label]}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
        <div className="mt-6 flex gap-3 justify-center">
          <GameButton variant="primary" size="md" onClick={() => setScreen("progress")}>📊 View Progress</GameButton>
          <GameButton variant="muted" size="md" onClick={() => setScreen("dashboard")}>Dashboard</GameButton>
        </div>
      </div>
    </ScreenWrapper>
  );
}
