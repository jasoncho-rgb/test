import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { motion } from "framer-motion";
import { Flame, Zap, Coins, Trophy, BarChart3, BookOpen } from "lucide-react";

export default function Dashboard() {
  const { userName, streak, xp, coins, level, setScreen, resetGame } = useGame();

  const stats = [
    { icon: <Flame className="w-5 h-5" />, label: "Streak", value: streak, color: "text-streak" },
    { icon: <Zap className="w-5 h-5" />, label: "XP", value: xp, color: "text-xp" },
    { icon: <Coins className="w-5 h-5" />, label: "Coins", value: coins, color: "text-coin" },
    { icon: <Trophy className="w-5 h-5" />, label: "Level", value: level, color: "text-primary" },
  ];

  return (
    <ScreenWrapper className="justify-start pt-8">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center gap-4">
          <Mascot mood="happy" size="sm" />
          <div>
            <p className="text-sm text-muted-foreground font-body">Welcome back 👋</p>
            <h1 className="text-2xl font-display font-bold">{userName || "Student"}</h1>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {stats.map((s, i) => (
            <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }} className="card-game flex flex-col items-center gap-1 !p-3">
              <span className={s.color}>{s.icon}</span>
              <span className="font-display font-bold text-lg">{s.value}</span>
              <span className="text-xs text-muted-foreground font-body">{s.label}</span>
            </motion.div>
          ))}
        </div>

        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }}>
          <GameButton variant="primary" size="lg" fullWidth onClick={() => { resetGame(); setScreen("question"); }}>
            🎮 Start Today's Challenge
          </GameButton>
        </motion.div>

        <div className="grid grid-cols-2 gap-3">
          <GameButton variant="outline" size="md" fullWidth onClick={() => setScreen("questionBank")}>
            <BookOpen className="w-4 h-4 inline mr-1" /> Question Bank
          </GameButton>
          <GameButton variant="outline" size="md" fullWidth onClick={() => setScreen("progress")}>
            <BarChart3 className="w-4 h-4 inline mr-1" /> View Progress
          </GameButton>
        </div>
        <GameButton variant="muted" size="md" fullWidth onClick={() => setScreen("roleSelect")}>
          ← Back
        </GameButton>
      </div>
    </ScreenWrapper>
  );
}
