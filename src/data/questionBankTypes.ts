export interface BankQuestion {
  id: string;
  fileTitle: "Foundation" | "Medium" | "Advanced";
  questionType: number;
  difficulty: "E" | "M" | "H";
  questionNumber: number;
  passage: string;
  hasGraph: boolean;
  question: string;
  choices: Record<string, string>;
  answer: string;
  explanation: string;
  underlinedText: string | null;
  graphImage: string | null;
  subject?: "english" | "math";
  format?: "mcq" | "frq";
  unit?: string;
  topic?: string;
  topicTitle?: string;
}

/** Raw shape from the new questionBank.json */
interface RawBankQuestion {
  q_id: string;
  file: string;
  q_type: string;
  q_num: number;
  passage: string;
  has_graph_table: boolean;
  underlined_text: string | null;
  question: string;
  choices: Record<string, string>;
  answer: string;
  explanation: string;
  graph_image: string | null;
}

interface RawMathBankQuestion {
  q_id: string;
  file: string;
  file_title: "Foundation" | "Medium" | "Advanced";
  unit: string;
  topic: string;
  topic_title: string;
  q_num: number;
  format: "mcq" | "frq";
  prompt: string;
  choices: Record<string, string>;
  answer: string;
  explanation: string;
}

const FILE_MAP: Record<string, "Foundation" | "Advanced"> = {
  module1: "Foundation",
  module2: "Advanced",
};

/** Parse raw JSON into typed BankQuestion array */
export function parseBankQuestions(raw: Array<RawBankQuestion | RawMathBankQuestion>): BankQuestion[] {
  return raw.map((r) => {
    if ("prompt" in r) {
      return {
        id: r.q_id,
        fileTitle: r.file_title,
        questionType: 0,
        difficulty: "M",
        questionNumber: r.q_num,
        passage: "",
        hasGraph: r.prompt.includes("[Graph shown]"),
        question: r.prompt,
        choices: r.choices || {},
        answer: r.answer,
        explanation: r.explanation,
        underlinedText: null,
        graphImage: null,
        subject: "math",
        format: r.format,
        unit: r.unit,
        topic: r.topic,
        topicTitle: r.topic_title,
      };
    }

    const typeNum = parseInt(r.q_type, 10);
    const diff = r.q_type.replace(/\d+/g, "") as "E" | "M" | "H";
    return {
      id: r.q_id,
      fileTitle: FILE_MAP[r.file] || "Foundation",
      questionType: typeNum,
      difficulty: diff,
      questionNumber: r.q_num,
      passage: r.passage,
      hasGraph: r.has_graph_table,
      question: r.question,
      choices: r.choices,
      answer: r.answer,
      explanation: r.explanation,
      underlinedText: r.underlined_text,
      graphImage: r.graph_image,
      subject: "english",
      format: "mcq",
    };
  });
}

export const QUESTION_TYPE_NAMES: Record<number, string> = {
  1: "Command of Evidence",
  2: "Central Ideas",
  3: "Inferences",
  4: "Words in Context",
  5: "Structure & Purpose",
  6: "Cross-Text",
  7: "Transitions",
  8: "Rhetorical Synthesis",
  9: "Form & Structure",
  10: "Boundaries",
};

export const DIFFICULTIES = ["E", "M", "H"] as const;
export const FILE_TITLES = ["Foundation", "Advanced"] as const;

export type QuestionStatus =
  | "unattempted"
  | "assigned"
  | "correct"
  | "wrong"
  | "confused"
  | "explained"
  | "reviewed";

export const STATUS_LABELS: Record<QuestionStatus, string> = {
  unattempted: "Not attempted",
  assigned: "Assigned",
  correct: "Correct",
  wrong: "Wrong",
  confused: "Confused",
  explained: "Explained",
  reviewed: "Reviewed",
};

export const STATUS_COLORS: Record<QuestionStatus, string> = {
  unattempted: "bg-cell-unattempted",
  assigned: "bg-cell-assigned",
  correct: "bg-cell-correct",
  wrong: "bg-cell-wrong",
  confused: "bg-cell-confused",
  explained: "bg-cell-explained",
  reviewed: "bg-cell-reviewed",
};

export const STATUS_DOT_COLORS: Record<QuestionStatus, string> = {
  unattempted: "bg-cell-unattempted",
  assigned: "bg-cell-assigned",
  correct: "bg-cell-correct",
  wrong: "bg-cell-wrong",
  confused: "bg-cell-confused",
  explained: "bg-cell-explained",
  reviewed: "bg-cell-reviewed",
};
