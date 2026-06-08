import { useState } from "react";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";

export default function BlindReview() {
  const { questions, userAnswers, reviewIndex, setReviewIndex, addBlindReviewMark, setScreen } = useGame();
  const [selfAssessment, setSelfAssessment] = useState<"wrong" | "right" | null>(null);
  const [confidence, setConfidence] = useState(50);
  const [done, setDone] = useState(false);

  const q = questions[reviewIndex];
  const answer = userAnswers[reviewIndex];

  const handleSubmitReview = () => {
    if (q) {
      addBlindReviewMark({ questionId: q.id, selfAssessment, confidence });
    }
    if (reviewIndex < questions.length - 1) {
      setReviewIndex(reviewIndex + 1);
      setSelfAssessment(null);
      setConfidence(50);
    } else {
      setDone(true);
    }
  };

  if (done) {
    return (
      <ScreenWrapper>
        <div className="text-center space-y-6">
          <Mascot mood="celebrate" size="lg" message="Great job! Let's check the results 🎉" />
          <h1 className="text-2xl font-display font-bold">Blind Review Complete!</h1>
          <GameButton variant="primary" size="lg" onClick={() => setScreen("reveal")}>
            View Results →
          </GameButton>
        </div>
      </ScreenWrapper>
    );
  }

  if (!q) return null;

  return (
    <ScreenWrapper className="justify-start pt-4">
      <div className="w-full max-w-4xl">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setScreen("dashboard")} className="text-muted-foreground hover:text-foreground"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="text-xl font-display font-bold">👀 Blind Review</h1>
          <span className="ml-auto text-sm text-muted-foreground font-body">{reviewIndex + 1}/{questions.length}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-4">
            <div className="card-game space-y-3">
              <p className="text-xs font-display text-muted-foreground">{q.questionLabel}</p>
              <p className="font-body text-sm text-foreground leading-relaxed">{q.passage.substring(0, 200)}...</p>
              <p className="font-body font-semibold text-foreground">{q.question}</p>
              {answer && (
                <p className="text-sm font-body text-muted-foreground">
                  Your answer: <span className="font-display font-bold text-primary">{answer.selected}</span>
                </p>
              )}
            </div>
            <div className="card-game space-y-3">
              <p className="font-display font-semibold text-sm">Self Assessment</p>
              <div className="flex gap-2">
                <GameButton variant={selfAssessment === "wrong" ? "destructive" : "outline"} size="sm" onClick={() => setSelfAssessment("wrong")}>
                  😬 Yes, wrong
                </GameButton>
                <GameButton variant={selfAssessment === "right" ? "primary" : "outline"} size="sm" onClick={() => setSelfAssessment("right")}>
                  😊 Nope, right
                </GameButton>
              </div>
              <div>
                <label className="text-sm font-display font-semibold mb-2 block">Confidence: {confidence}%</label>
                <input type="range" min={0} max={100} value={confidence} onChange={(e) => setConfidence(Number(e.target.value))} className="w-full accent-confidence" />
              </div>
              <GameButton variant="primary" size="md" fullWidth onClick={handleSubmitReview} disabled={selfAssessment === null}>
                {reviewIndex < questions.length - 1 ? "Next →" : "Complete Review 🎉"}
              </GameButton>
            </div>
          </div>
          <div className="card-game space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <Mascot mood="thinking" size="sm" />
              <span className="font-display font-semibold text-sm">Mallang Teacher 💬</span>
            </div>
            <div className="bg-muted rounded-2xl p-4 toss-shadow">
              <p className="font-body text-sm text-foreground">
                What were you thinking on this one? Tell me why you picked that answer — or if you weren't sure 🤔
              </p>
            </div>
            <div className="text-center text-xs text-muted-foreground font-body py-8">
              AI feedback available after Cloud integration
            </div>
          </div>
        </div>
      </div>
    </ScreenWrapper>
  );
}
