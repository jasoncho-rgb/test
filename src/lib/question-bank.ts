import { BankQuestion, parseBankQuestions } from "@/data/questionBankTypes";

export type QuestionBankSubject = "english" | "math" | "mixed";

export function inferQuestionSubject(questionId: string): Exclude<QuestionBankSubject, "mixed"> {
  return questionId.startsWith("math_") ? "math" : "english";
}

async function fetchJson(path: string) {
  const response = await fetch(path);
  return response.json();
}

export async function loadQuestionBank(subject: QuestionBankSubject = "english"): Promise<BankQuestion[]> {
  if (subject === "mixed") {
    const [englishRaw, mathRaw] = await Promise.all([
      fetchJson("/questionBank.json"),
      fetchJson("/mathQuestionBank.json"),
    ]);

    return [...parseBankQuestions(englishRaw), ...parseBankQuestions(mathRaw)];
  }

  const filePath = subject === "math" ? "/mathQuestionBank.json" : "/questionBank.json";
  return parseBankQuestions(await fetchJson(filePath));
}
