import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";

export default function RevealScreen() {
  const { userAnswers, blindReviewMarks, setScreen } = useGame();

  const correct = userAnswers.filter((a) => a.isCorrect).length;
  const total = userAnswers.length;

  const selfAwareCount = blindReviewMarks.filter((m, i) => {
    const ans = userAnswers[i];
    if (!ans) return false;
    return (m.selfAssessment === "wrong" && !ans.isCorrect) || (m.selfAssessment === "right" && ans.isCorrect);
  }).length;
  const selfAwareness = total > 0 ? Math.round((selfAwareCount / total) * 100) : 0;

  const overconfident = blindReviewMarks.filter((m, i) => {
    const ans = userAnswers[i];
    return m.selfAssessment === "right" && ans && !ans.isCorrect;
  }).length;

  const lucky = blindReviewMarks.filter((m, i) => {
    const ans = userAnswers[i];
    return m.selfAssessment === "wrong" && ans && ans.isCorrect;
  }).length;

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm text-center space-y-6">
        <Mascot mood="celebrate" size="lg" message="Results are in! Let's take a look 🎯" />
        <h1 className="text-2xl font-display font-bold">Results Reveal</h1>
        <div className="space-y-3">
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="card-game flex items-center justify-between">
            <span className="font-body text-sm">Score</span>
            <span className="font-display font-bold text-lg text-primary">{correct}/{total}</span>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} className="card-game flex items-center justify-between">
            <span className="font-body text-sm">Self-Awareness</span>
            <span className="font-display font-bold text-lg text-confidence">{selfAwareness}%</span>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="card-game flex items-center justify-between">
            <span className="font-body text-sm">Overconfident 😅</span>
            <span className="font-display font-bold text-lg text-overconfidence">{overconfident}</span>
          </motion.div>
          <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }} className="card-game flex items-center justify-between">
            <span className="font-body text-sm">Lucky 🍀</span>
            <span className="font-display font-bold text-lg text-lucky">{lucky}</span>
          </motion.div>
        </div>
        <div className="space-y-3">
          <GameButton variant="primary" size="lg" fullWidth onClick={() => setScreen("feedback")}>📝 View Explanations</GameButton>
          <GameButton variant="muted" size="md" fullWidth onClick={() => setScreen("dashboard")}>Back to Dashboard</GameButton>
        </div>
      </div>
    </ScreenWrapper>
  );
}
