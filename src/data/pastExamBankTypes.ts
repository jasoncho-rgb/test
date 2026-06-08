export interface PastExamQuestion {
  q: number;
  answer: string;
}

export interface PastExamModule {
  module: number;
  questions: PastExamQuestion[];
}

export interface PastExamTest {
  title: string;
  modules: PastExamModule[];
}

export type PastExamBank = Record<string, PastExamTest[]>;

export const PAST_EXAM_SHEETS = [
  "CB 11세트",
  "23년 기출",
  "24년 기출",
  "25년 기출",
  "26년 기출",
] as const;

export type PastExamSheet = (typeof PAST_EXAM_SHEETS)[number];

/** Color palette per sheet, applied to module headers/cells */
export const PAST_EXAM_SHEET_COLORS: Record<PastExamSheet, { header: string; cell: string; ring: string; text: string }> = {
  "CB 11세트": {
    header: "bg-[#4F46E5] text-white",
    cell: "bg-[#C7D2FE]/40 hover:bg-[#C7D2FE]/70",
    ring: "ring-[#4F46E5]/50",
    text: "text-[#3730A3]",
  },
  "23년 기출": {
    header: "bg-[#0EA5E9] text-white",
    cell: "bg-[#BAE6FD]/40 hover:bg-[#BAE6FD]/70",
    ring: "ring-[#0EA5E9]/50",
    text: "text-[#075985]",
  },
  "24년 기출": {
    header: "bg-[#10B981] text-white",
    cell: "bg-[#A7F3D0]/40 hover:bg-[#A7F3D0]/70",
    ring: "ring-[#10B981]/50",
    text: "text-[#065F46]",
  },
  "25년 기출": {
    header: "bg-[#F59E0B] text-white",
    cell: "bg-[#FDE68A]/40 hover:bg-[#FDE68A]/70",
    ring: "ring-[#F59E0B]/50",
    text: "text-[#92400E]",
  },
  "26년 기출": {
    header: "bg-[#EF4444] text-white",
    cell: "bg-[#FECACA]/40 hover:bg-[#FECACA]/70",
    ring: "ring-[#EF4444]/50",
    text: "text-[#991B1B]",
  },
};
