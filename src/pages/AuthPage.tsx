import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { LogIn } from "lucide-react";

export default function AuthPage({ onAuth }: { onAuth: () => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") {
        onAuth();
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) onAuth();
    });

    return () => subscription.unsubscribe();
  }, [onAuth]);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
        extraParams: { prompt: "select_account" },
      });
      if (result.error) {
        setError("Login failed. Please try again.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm space-y-8 text-center">
        <Mascot mood="happy" size="lg" message="말랑프렙에 오신 걸 환영해요! 🧡" />

        <div className="space-y-2">
          <h1 className="text-3xl font-display font-bold text-foreground">말랑프렙</h1>
          <p className="text-muted-foreground font-body">SAT R&W를 게임처럼 배워요!</p>
        </div>

        <div className="space-y-3">
          <GameButton variant="primary" size="lg" fullWidth onClick={handleGoogleLogin} disabled={loading}>
            <LogIn className="w-5 h-5 inline mr-2" />
            {loading ? "로그인 중..." : "Google로 로그인 / 회원가입"}
          </GameButton>
        </div>

        {error && <p className="text-destructive text-sm font-body">{error}</p>}

        <p className="text-xs text-muted-foreground font-body">
          Google 계정으로 로그인하면 자동으로 가입됩니다.
        </p>
      </div>
    </ScreenWrapper>
  );
}
