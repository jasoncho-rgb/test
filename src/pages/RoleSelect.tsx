import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { GraduationCap, BookOpen } from "lucide-react";

export default function RoleSelect() {
  const { setRole, setScreen } = useGame();

  const selectRole = (role: "student" | "tutor") => {
    setRole(role);
    setScreen("onboarding");
  };

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm space-y-8 text-center">
        <Mascot mood="happy" size="lg" message="Hi! I'm Mallang Teacher 🧡 Which role would you like?" />

        <div className="space-y-2">
          <h1 className="text-3xl font-display font-bold text-foreground">SAT Quest</h1>
          <p className="text-muted-foreground font-body">Learn SAT R&W like a game!</p>
        </div>

        <div className="space-y-3">
          <GameButton variant="primary" size="lg" fullWidth onClick={() => selectRole("student")}>
            <GraduationCap className="w-5 h-5 inline mr-2" />
            Start as Student
          </GameButton>
          <GameButton variant="outline" size="lg" fullWidth onClick={() => selectRole("tutor")}>
            <BookOpen className="w-5 h-5 inline mr-2" />
            Start as Tutor
          </GameButton>
        </div>

        <button onClick={() => { setRole("student"); setScreen("dashboard"); }} className="text-sm text-primary hover:underline font-body">
          Try the demo without signing up →
        </button>
      </div>
    </ScreenWrapper>
  );
}
