import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";
import { CheckCircle2, XCircle } from "lucide-react";

export default function SubmissionScreen() {
  const { userAnswers, setScreen } = useGame();

  const correct = userAnswers.filter((a) => a.isCorrect).length;
  const wrong = userAnswers.length - correct;
  const xpEarned = correct * 20;
  const coinsEarned = correct * 5;

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm text-center space-y-6">
        <Mascot mood={correct > wrong ? "celebrate" : "thinking"} size="lg" />
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <h1 className="text-3xl font-display font-bold">Challenge Complete!</h1>
          <div className="grid grid-cols-2 gap-3">
            <div className="card-game text-center">
              <CheckCircle2 className="w-8 h-8 text-success mx-auto mb-1" />
              <p className="font-display font-bold text-2xl text-success">{correct}</p>
              <p className="text-sm text-muted-foreground font-body">Correct</p>
            </div>
            <div className="card-game text-center">
              <XCircle className="w-8 h-8 text-destructive mx-auto mb-1" />
              <p className="font-display font-bold text-2xl text-destructive">{wrong}</p>
              <p className="text-sm text-muted-foreground font-body">Wrong</p>
            </div>
          </div>
          <div className="card-game !bg-primary/5 flex justify-around">
            <div className="text-center">
              <p className="font-display font-bold text-xp text-lg">+{xpEarned}</p>
              <p className="text-xs text-muted-foreground font-body">XP</p>
            </div>
            <div className="text-center">
              <p className="font-display font-bold text-coin text-lg">+{coinsEarned}</p>
              <p className="text-xs text-muted-foreground font-body">Coins</p>
            </div>
          </div>
        </motion.div>
        <div className="space-y-3">
          <GameButton variant="primary" size="lg" fullWidth onClick={() => setScreen("blindReview")}>
            🔍 Find Your Mistakes
          </GameButton>
          <GameButton variant="muted" size="md" fullWidth onClick={() => setScreen("dashboard")}>
            Back to Dashboard
          </GameButton>
        </div>
      </div>
    </ScreenWrapper>
  );
}
