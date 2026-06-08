import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { motion } from "framer-motion";
import { ChevronRight, ChevronLeft } from "lucide-react";

interface Props {
  studentId: string;
  onComplete: () => void;
}

interface SurveyData {
  grade: string;
  sat_experience: string;
  recent_sat_score: string;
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

interface Question {
  key: keyof SurveyData;
  question: string;
  type: "radio" | "text" | "textarea";
  options?: string[];
  required: boolean;
  placeholder?: string;
  subtitle?: string;
}

const QUESTIONS: Question[] = [
  {
    key: "grade", question: "1. What grade are you in right now?",
    type: "radio", options: ["9th", "10th", "11th", "12th", "Others"], required: true,
  },
  {
    key: "sat_experience", question: "2. Have you taken the SAT before?",
    type: "radio", options: ["No, this is my first time", "Yes, once", "Yes, more than once"], required: true,
  },
  {
    key: "recent_sat_score", question: "3. If yes, what was your most recent SAT score?",
    type: "text", required: false, placeholder: "e.g. 1200", subtitle: "If not, you can write down the recent mock exam score.",
  },
  {
    key: "rw_approach", question: "4. When you solve a Reading & Writing question, what do you usually do first?",
    type: "radio", required: true,
    options: [
      "Read the passage carefully from the beginning",
      "Read the question first, then the passage",
      "Look at the answer choices first",
      "Honestly… I just kind of read everything and hope it makes sense",
    ],
  },
  {
    key: "hardest_part_rw", question: "5. Which part feels the hardest for you in Reading & Writing?",
    type: "radio", required: true,
    options: [
      "Understanding the passage",
      "Understanding what the question is asking",
      "Choosing between similar answer choices",
      "Running out of time",
      "I'm not really sure — something just feels off",
    ],
  },
  {
    key: "wrong_answer_behavior", question: "6. When you get a question wrong, what do you usually do? (After the exam)",
    type: "radio", required: true,
    options: [
      "Check the correct answer and move on",
      "Read the explanation briefly",
      "Try to understand why my answer was wrong",
      "I usually don't really review it",
    ],
  },
  {
    key: "explain_wrong", question: "7. Can you usually explain why your answer was wrong?",
    type: "radio", required: true,
    options: ["Yes, clearly", "Sometimes", "Not really", 'I usually just say "I made a mistake"'],
  },
  {
    key: "explain_abcd_confidence", question: "8. If I asked you to explain why A, B, C, and D are wrong/right, how confident would you feel?",
    type: "radio", required: true,
    options: ["Very confident", "Somewhat confident", "A little nervous", "I would have no idea 😅"],
  },
  {
    key: "blind_review_experience", question: '9. Have you ever done something called "Blind Review" (reviewing without checking answers first)?',
    type: "radio", required: true,
    options: ["Yes, and I know how it works", "I've heard of it, but never really done it", "No, this is new to me"],
  },
  {
    key: "hardest_digital_sat", question: "10. What feels hardest about the Digital SAT?",
    type: "radio", required: true,
    options: ["Reading on a screen", "Staying focused", "Time pressure", "Using highlighting / notes digitally", "Nothing in particular"],
  },
  {
    key: "time_management", question: "11. Do you have a fixed strategy for time management (like problem order or pacing)?",
    type: "radio", required: true,
    options: ["Yes, I already have one", "I kind of have one, but it's not consistent", "No, I just go in order"],
  },
  {
    key: "harder_section_behavior", question: "12. In harder sections (like Module 2), what usually happens?",
    type: "radio", required: true,
    options: [
      "I stay calm and keep my strategy",
      "I start rushing",
      "I get confused about what the question is asking",
      "I feel like everything suddenly gets harder",
    ],
  },
  {
    key: "learning_style", question: "13. Which statement sounds most like you?",
    type: "radio", required: true,
    options: [
      "I want to raise my score as fast as possible",
      "I want to really understand how SAT questions work",
      "I want both, but I don't know how to balance them",
      "I'm not sure yet",
    ],
  },
  {
    key: "writing_homework_pref", question: "14. How do you feel about writing explanations or analysis as homework?",
    type: "radio", required: true,
    options: [
      "If it helps my score, I'm in",
      "I'm okay with it, but not too much",
      "I prefer solving more problems instead",
      "I don't like writing at all 😭",
    ],
  },
  {
    key: "weekly_study_hours",
    question: "15. How many hours do you have for SAT assignments in a week? (Vocab, English, Math)",
    type: "text", required: true, placeholder: "e.g. 5-10 hours",
    subtitle: "Write minimum hours to maximum hours!",
  },
  {
    key: "main_goal", question: "16. What is your main goal for the SAT or this class? What do you want to learn from me?",
    type: "textarea", required: true, placeholder: "Your answer...",
  },
  {
    key: "frustrations", question: "17. Is there anything about the SAT that really frustrates you or confuses you?",
    type: "textarea", required: true, placeholder: "Your answer...",
  },
];

const ITEMS_PER_PAGE = 4;
const TOTAL_PAGES = Math.ceil(QUESTIONS.length / ITEMS_PER_PAGE);

export default function StudentSurveyForm({ studentId, onComplete }: Props) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState<SurveyData>({
    grade: "", sat_experience: "", recent_sat_score: "", rw_approach: "",
    hardest_part_rw: "", wrong_answer_behavior: "", explain_wrong: "",
    explain_abcd_confidence: "", blind_review_experience: "", hardest_digital_sat: "",
    time_management: "", harder_section_behavior: "", learning_style: "",
    writing_homework_pref: "", weekly_study_hours: "", main_goal: "", frustrations: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pageQuestions = QUESTIONS.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);

  const canAdvance = pageQuestions.every(q =>
    !q.required || data[q.key].trim() !== ""
  );

  const isLastPage = page === TOTAL_PAGES - 1;

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    const { error: err } = await supabase.from("student_surveys").insert({
      student_id: studentId,
      ...data,
    });
    if (err) {
      setError("제출 중 오류가 발생했습니다. 다시 시도해주세요.");
      setSubmitting(false);
    } else {
      onComplete();
    }
  };

  const setValue = (key: keyof SurveyData, value: string) => {
    setData(prev => ({ ...prev, [key]: value }));
  };

  return (
    <ScreenWrapper className="justify-start pt-6">
      <div className="w-full max-w-lg space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <Mascot mood="happy" size="sm" message="수업 전에 간단한 설문을 작성해주세요! 📝" />
          <h1 className="text-xl font-display font-bold">Tutoring Student Survey</h1>
          <p className="text-xs text-muted-foreground font-body">
            This is not a test. There are no right or wrong answers. 😊
          </p>
        </div>

        {/* Progress */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground font-body">
            <span>Page {page + 1} of {TOTAL_PAGES}</span>
            <span>{Math.round(((page + 1) / TOTAL_PAGES) * 100)}%</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <motion.div
              className="h-full bg-primary rounded-full"
              animate={{ width: `${((page + 1) / TOTAL_PAGES) * 100}%` }}
              transition={{ duration: 0.3 }}
            />
          </div>
        </div>

        {/* Questions */}
        <motion.div
          key={page}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="space-y-6"
        >
          {pageQuestions.map(q => (
            <div key={q.key} className="card-game !p-5 space-y-3">
              <p className="font-display font-semibold text-sm">
                {q.question}
                {q.required && <span className="text-destructive ml-1">*</span>}
              </p>
              {q.subtitle && (
                <p className="text-xs text-muted-foreground font-body">{q.subtitle}</p>
              )}

              {q.type === "radio" && q.options && (
                <div className="space-y-2">
                  {q.options.map(opt => (
                    <button
                      key={opt}
                      onClick={() => setValue(q.key, opt)}
                      className={`w-full text-left px-4 py-3 rounded-xl text-sm font-body transition-all border
                        ${data[q.key] === opt
                          ? "bg-primary/10 border-primary text-foreground font-semibold"
                          : "bg-background border-border hover:border-primary/40"
                        }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              )}

              {q.type === "text" && (
                <Input
                  placeholder={q.placeholder}
                  value={data[q.key]}
                  onChange={e => setValue(q.key, e.target.value)}
                  className="rounded-xl h-11 font-body"
                  maxLength={200}
                />
              )}

              {q.type === "textarea" && (
                <Textarea
                  placeholder={q.placeholder}
                  value={data[q.key]}
                  onChange={e => setValue(q.key, e.target.value)}
                  className="rounded-xl font-body min-h-[80px]"
                  maxLength={1000}
                />
              )}
            </div>
          ))}
        </motion.div>

        {/* Navigation */}
        <div className="flex gap-3">
          {page > 0 && (
            <GameButton variant="muted" size="md" onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="w-4 h-4 inline mr-1" /> 이전
            </GameButton>
          )}
          <div className="flex-1" />
          {!isLastPage ? (
            <GameButton variant="primary" size="md" onClick={() => setPage(p => p + 1)} disabled={!canAdvance}>
              다음 <ChevronRight className="w-4 h-4 inline ml-1" />
            </GameButton>
          ) : (
            <GameButton variant="primary" size="md" onClick={handleSubmit} disabled={!canAdvance || submitting}>
              {submitting ? "제출 중..." : "설문 제출하기 ✨"}
            </GameButton>
          )}
        </div>

        {error && <p className="text-destructive text-sm text-center font-body">{error}</p>}
      </div>
    </ScreenWrapper>
  );
}
