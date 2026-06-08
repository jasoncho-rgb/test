import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Save, User } from "lucide-react";
import { toast } from "sonner";

interface Props {
  profile: Profile;
  onBack: () => void;
  onProfileUpdate: () => void;
}

interface SurveyData {
  grade: string;
  sat_experience: string;
  recent_sat_score: string | null;
  rw_approach: string;
  hardest_part_rw: string;
  wrong_answer_behavior: string;
  explain_wrong: string;
  explain_abcd_confidence: string;
  blind_review_experience: string;
  hardest_digital_sat: string;
  time_management: string;
  harder_section_behavior: string;
  learning_style: string;
  writing_homework_pref: string;
  weekly_study_hours: string;
  main_goal: string;
  frustrations: string;
}

const SURVEY_LABELS: Record<keyof SurveyData, string> = {
  grade: "학년",
  sat_experience: "SAT 경험",
  recent_sat_score: "최근 SAT 점수",
  rw_approach: "R&W 접근 방식",
  hardest_part_rw: "R&W 어려운 점",
  wrong_answer_behavior: "오답 후 행동",
  explain_wrong: "오답 설명 능력",
  explain_abcd_confidence: "ABCD 설명 자신감",
  blind_review_experience: "블라인드 리뷰 경험",
  hardest_digital_sat: "디지털 SAT 어려운 점",
  time_management: "시간 관리 전략",
  harder_section_behavior: "어려운 섹션 반응",
  learning_style: "학습 스타일",
  writing_homework_pref: "작문 숙제 선호",
  weekly_study_hours: "주간 학습 시간",
  main_goal: "주요 목표",
  frustrations: "고민/불만",
};

export default function StudentProfile({ profile, onBack, onProfileUpdate }: Props) {
  const [displayName, setDisplayName] = useState(profile.display_name || "");
  const [saving, setSaving] = useState(false);
  const [survey, setSurvey] = useState<SurveyData | null>(null);
  const [loadingSurvey, setLoadingSurvey] = useState(true);

  useEffect(() => {
    supabase
      .from("student_surveys")
      .select("*")
      .eq("student_id", profile.user_id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          const { id, student_id, created_at, updated_at, ...rest } = data;
          setSurvey(rest as SurveyData);
        }
        setLoadingSurvey(false);
      });
  }, [profile.user_id]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName })
      .eq("user_id", profile.user_id);
    setSaving(false);
    if (error) {
      toast.error("저장 실패");
    } else {
      toast.success("프로필이 저장되었습니다.");
      onProfileUpdate();
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card px-4 py-3 flex items-center gap-3">
        <button onClick={onBack} className="text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-display font-bold">프로필</h1>
      </header>

      <div className="max-w-lg mx-auto p-4 space-y-6">
        {/* Profile Edit */}
        <div className="bg-card border rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">{profile.email}</p>
              <p className="text-xs text-muted-foreground">
                가입일: {new Date(profile.created_at || "").toLocaleDateString("ko-KR")}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-display font-semibold">이름</label>
            <Input
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="이름을 입력하세요"
              className="rounded-xl"
            />
          </div>

          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>

        {/* Survey Results */}
        <div className="bg-card border rounded-xl p-5 space-y-4">
          <h2 className="text-base font-display font-bold">📝 설문 조사 결과</h2>
          {loadingSurvey ? (
            <div className="flex justify-center py-6">
              <div className="animate-spin w-5 h-5 border-2 border-primary border-t-transparent rounded-full" />
            </div>
          ) : survey ? (
            <div className="space-y-3">
              {(Object.keys(SURVEY_LABELS) as (keyof SurveyData)[]).map(key => {
                const value = survey[key];
                if (!value) return null;
                return (
                  <div key={key} className="space-y-0.5">
                    <p className="text-xs font-display font-semibold text-muted-foreground">
                      {SURVEY_LABELS[key]}
                    </p>
                    <p className="text-sm font-body">{value}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">설문 데이터가 없습니다.</p>
          )}
        </div>
      </div>
    </div>
  );
}
