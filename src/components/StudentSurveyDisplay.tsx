import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FileText } from "lucide-react";

interface SurveyResponse {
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
  created_at: string;
}

const LABELS: Record<string, string> = {
  grade: "학년 (Grade)",
  sat_experience: "SAT 경험",
  recent_sat_score: "최근 SAT 점수",
  rw_approach: "R&W 접근 방식",
  hardest_part_rw: "R&W에서 가장 어려운 부분",
  wrong_answer_behavior: "오답 후 행동",
  explain_wrong: "오답 설명 능력",
  explain_abcd_confidence: "ABCD 설명 자신감",
  blind_review_experience: "블라인드 리뷰 경험",
  hardest_digital_sat: "디지털 SAT 어려움",
  time_management: "시간 관리 전략",
  harder_section_behavior: "어려운 섹션 행동",
  learning_style: "학습 스타일",
  writing_homework_pref: "작문 숙제 선호",
  weekly_study_hours: "주당 학습 시간",
  main_goal: "학습 목표",
  frustrations: "불만/혼란 사항",
};

const FIELD_ORDER = [
  "grade", "sat_experience", "recent_sat_score", "rw_approach",
  "hardest_part_rw", "wrong_answer_behavior", "explain_wrong",
  "explain_abcd_confidence", "blind_review_experience", "hardest_digital_sat",
  "time_management", "harder_section_behavior", "learning_style",
  "writing_homework_pref", "weekly_study_hours", "main_goal", "frustrations",
];

export default function StudentSurveyDisplay({ studentId }: { studentId: string }) {
  const [survey, setSurvey] = useState<SurveyResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from("student_surveys")
      .select("*")
      .eq("student_id", studentId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setSurvey(data as unknown as SurveyResponse);
        setLoading(false);
      });
  }, [studentId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin w-5 h-5 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="card-game !p-6 text-center">
        <FileText className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
        <p className="text-sm text-muted-foreground font-body">아직 설문을 완료하지 않았습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground font-body">
        제출일: {new Date(survey.created_at).toLocaleDateString("ko-KR")}
      </p>
      {FIELD_ORDER.map(key => {
        const value = survey[key as keyof SurveyResponse];
        if (!value) return null;
        return (
          <div key={key} className="card-game !p-4 space-y-1">
            <p className="text-xs text-muted-foreground font-body font-semibold">
              {LABELS[key] || key}
            </p>
            <p className="text-sm font-body">{String(value)}</p>
          </div>
        );
      })}
    </div>
  );
}
