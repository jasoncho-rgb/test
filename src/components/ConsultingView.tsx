import { Sparkles } from "lucide-react";

/**
 * 학습/입시 컨설팅 placeholder view (shared between student & tutor).
 */
export default function ConsultingView() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-display font-bold">학습 / 입시 컨설팅</h2>
        <p className="text-sm text-muted-foreground font-body">
          학생별 맞춤 학습 전략과 입시 컨설팅을 제공합니다.
        </p>
      </div>

      <div className="card-game p-12 flex flex-col items-center justify-center text-center space-y-3">
        <div className="w-16 h-16 rounded-3xl bg-primary/10 flex items-center justify-center">
          <Sparkles className="w-8 h-8 text-primary" />
        </div>
        <p className="text-lg font-display font-bold">준비 중입니다</p>
        <p className="text-sm font-body text-muted-foreground max-w-md">
          곧 만나뵐 수 있도록 정성껏 준비하고 있어요. 조금만 기다려 주세요!
        </p>
      </div>
    </div>
  );
}
