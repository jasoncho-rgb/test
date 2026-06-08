import { useGame } from "@/contexts/GameContext";
import { Profile } from "@/hooks/useProfile";
import { motion } from "framer-motion";
import { Flame, Zap, Coins, Trophy } from "lucide-react";

interface Props {
  profile: Profile;
}

export default function StudentDashboardHome({ profile }: Props) {
  const { streak, xp, coins, level } = useGame();

  const stats = [
    { icon: <Flame className="w-5 h-5" />, label: "연속", value: streak, color: "text-streak" },
    { icon: <Zap className="w-5 h-5" />, label: "XP", value: xp, color: "text-xp" },
    { icon: <Coins className="w-5 h-5" />, label: "코인", value: coins, color: "text-coin" },
    { icon: <Trophy className="w-5 h-5" />, label: "레벨", value: level, color: "text-primary" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-3">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="stat-card flex flex-col items-center gap-1"
          >
            <span className={s.color}>{s.icon}</span>
            <span className="font-display font-bold text-lg">{s.value}</span>
            <span className="text-xs text-muted-foreground">{s.label}</span>
          </motion.div>
        ))}
      </div>

      <div className="stat-card text-center space-y-3 !p-6">
        <p className="text-muted-foreground text-sm">오늘의 학습을 시작해보세요!</p>
        <p className="text-4xl">🎯</p>
      </div>
    </div>
  );
}
