import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { supabase } from "@/integrations/supabase/client";
import { LogOut, RefreshCw, Clock, CheckCircle2, XCircle } from "lucide-react";

type ApprovalStatus = "pending" | "approved" | "rejected";

interface Props {
  status: ApprovalStatus;
  onRefresh: () => void;
  onLogout: () => void;
  onContinue?: () => void;
}

const statusConfig = {
  pending: {
    mood: "thinking" as const,
    mascotMsg: "선생님의 승인을 기다리고 있어요! 🐻",
    icon: <Clock className="w-8 h-8 text-amber-500" />,
    title: "가입 승인 대기 중",
    description: "말랑 선생님이 가입을 확인하고 승인해 드릴 거예요. 조금만 기다려 주세요!",
    badgeColor: "bg-amber-100 text-amber-700 border-amber-200",
    badgeText: "승인 대기",
  },
  approved: {
    mood: "happy" as const,
    mascotMsg: "승인되었어요! 학습을 시작해볼까요? 🎉",
    icon: <CheckCircle2 className="w-8 h-8 text-emerald-500" />,
    title: "가입 승인 완료!",
    description: "축하해요! 이제 학습을 시작할 수 있어요.",
    badgeColor: "bg-emerald-100 text-emerald-700 border-emerald-200",
    badgeText: "승인 완료",
  },
  rejected: {
    mood: "thinking" as const,
    mascotMsg: "아쉽지만 승인이 거절되었어요 😢",
    icon: <XCircle className="w-8 h-8 text-red-500" />,
    title: "가입이 거절되었습니다",
    description: "선생님에게 직접 문의해 주세요.",
    badgeColor: "bg-red-100 text-red-700 border-red-200",
    badgeText: "거절됨",
  },
};

export default function PendingApproval({ status, onRefresh, onLogout, onContinue }: Props) {
  const handleLogout = async () => {
    await supabase.auth.signOut();
    onLogout();
  };

  const cfg = statusConfig[status];

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm space-y-8 text-center">
        <Mascot mood={cfg.mood} size="lg" message={cfg.mascotMsg} />

        <div className="space-y-3">
          <div className="flex justify-center">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${cfg.badgeColor}`}>
              {cfg.icon && <span className="w-4 h-4">{cfg.icon}</span>}
              {cfg.badgeText}
            </span>
          </div>
          <h1 className="text-2xl font-display font-bold text-foreground">{cfg.title}</h1>
          <p className="text-muted-foreground font-body text-sm">{cfg.description}</p>
        </div>

        <div className="space-y-3">
          {status === "approved" && onContinue ? (
            <GameButton variant="primary" size="md" fullWidth onClick={onContinue}>
              🎯 학습 시작하기
            </GameButton>
          ) : (
            <GameButton variant="primary" size="md" fullWidth onClick={onRefresh}>
              <RefreshCw className="w-4 h-4 inline mr-2" />
              승인 상태 확인하기
            </GameButton>
          )}
          <GameButton variant="muted" size="md" fullWidth onClick={handleLogout}>
            <LogOut className="w-4 h-4 inline mr-2" />
            로그아웃
          </GameButton>
        </div>
      </div>
    </ScreenWrapper>
  );
}
