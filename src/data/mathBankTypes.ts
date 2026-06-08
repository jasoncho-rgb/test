export interface MathQuestion {
  id: string;
  fileTitle: "Foundation" | "Medium" | "Advanced";
  unit: string;
  topic: string;
  questionNumber: number;
  answer: string;
}

interface RawMathQuestion {
  q_id: string;
  file: string;
  unit: string;
  topic: string;
  q_num: number;
  answer: string;
}

const FILE_MAP: Record<string, "Foundation" | "Medium" | "Advanced"> = {
  foundation: "Foundation",
  medium: "Medium",
  advanced: "Advanced",
};

export function parseMathQuestions(raw: RawMathQuestion[]): MathQuestion[] {
  return raw.map((r) => ({
    id: r.q_id,
    fileTitle: FILE_MAP[r.file] || "Foundation",
    unit: r.unit,
    topic: r.topic,
    questionNumber: r.q_num,
    answer: r.answer,
  }));
}

export const MATH_FILE_TITLES = ["Foundation", "Medium", "Advanced"] as const;

export const MATH_UNITS = [
  "1. Algebra",
  "2. Problem Solving and Data Analysis",
  "3. Advanced Math",
  "4. Geometry & Trigonometry",
] as const;

export const MATH_UNIT_SHORT: Record<string, string> = {
  "1. Algebra": "Algebra",
  "2. Problem Solving and Data Analysis": "Problem Solving & Data",
  "3. Advanced Math": "Advanced Math",
  "4. Geometry & Trigonometry": "Geometry & Trig",
};

/** Pastel colors matching the original Excel sheet */
export const MATH_UNIT_COLORS: Record<string, { header: string; sub: string; cell: string; cellHover: string; ring: string; text: string }> = {
  "1. Algebra": {
    header: "bg-[#FF9900] text-white",
    sub: "bg-[#FCE5CD] text-[#7A3E00]",
    cell: "bg-[#F9CB9C]/40 hover:bg-[#F9CB9C]/70",
    cellHover: "",
    ring: "ring-[#FF9900]/50",
    text: "text-[#7A3E00]",
  },
  "2. Problem Solving and Data Analysis": {
    header: "bg-[#6AA84F] text-white",
    sub: "bg-[#D9EAD3] text-[#274E13]",
    cell: "bg-[#B6D7A8]/40 hover:bg-[#B6D7A8]/70",
    cellHover: "",
    ring: "ring-[#6AA84F]/50",
    text: "text-[#274E13]",
  },
  "3. Advanced Math": {
    header: "bg-[#3C78D8] text-white",
    sub: "bg-[#CFE2F3] text-[#1C4587]",
    cell: "bg-[#A4C2F4]/40 hover:bg-[#A4C2F4]/70",
    cellHover: "",
    ring: "ring-[#3C78D8]/50",
    text: "text-[#1C4587]",
  },
  "4. Geometry & Trigonometry": {
    header: "bg-[#9900FF] text-white",
    sub: "bg-[#EAD1DC] text-[#4C1130]",
    cell: "bg-[#D9D2E9]/50 hover:bg-[#D9D2E9]/80",
    cellHover: "",
    ring: "ring-[#9900FF]/50",
    text: "text-[#4C1130]",
  },
};
