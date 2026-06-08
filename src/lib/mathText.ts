import type { BankQuestion } from "@/data/questionBankTypes";

type MathToken = {
  type: "text" | "math" | "graph";
  value: string;
  displayMode?: boolean;
};

const GRAPH_MARKER_REGEX = /(\[[^\]]*Graph shown[^\]]*\])/g;
const MATH_BOUNDARY_REGEX = /(?<=[0-9A-Za-z)\]≥≤])(?!\s)(?=[A-Z][a-z])/g;
const MATH_SEGMENT_REGEX = /\\begin\{cases\}[\s\S]*?\\end\{cases\}|cases[^\n]*?cases|[A-Za-z0-9().+\-/*^]+(?:\s*[=<>≤≥]\s*[A-Za-z0-9().+\-/*^]+)+|[A-Za-z0-9().+\-/*^]*[A-Za-z][A-Za-z0-9().+\-/*^]*(?:[+\-/*][A-Za-z0-9().+\-/*^]+)+|\d+(?:\.\d+)?\/\d+(?:\.\d+)?/g;

const MATH_TEXT_PREFIX: Record<BankQuestion["fileTitle"], string> = {
  Foundation: "F",
  Medium: "M",
  Advanced: "A",
};

export function formatMathQuestionTag(question?: Pick<BankQuestion, "fileTitle" | "topic" | "questionNumber" | "subject"> | null) {
  if (!question || question.subject !== "math") return "";
  const prefix = MATH_TEXT_PREFIX[question.fileTitle] ?? "F";
  return `${prefix}_${question.topic ?? "0.0"}_Q${question.questionNumber}`;
}

function isLikelyMathSegment(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("\\begin{cases}")) return true;
  if (/^[A-Za-z0-9().+\-/*^=<>≤≥\\\s]+$/.test(trimmed) && /[=<>≤≥+\-/*^]/.test(trimmed)) return true;
  if (/\d+\/\d+/.test(trimmed)) return true;
  return false;
}

function normalizeCases(value: string) {
  if (!/cases/.test(value)) return value;

  const rawInner = value
    .replace(/^cases\s*/, "")
    .replace(/\s*cases$/, "")
    .replace(/^\\begin\{cases\}\s*/, "")
    .replace(/\s*\\end\{cases\}$/, "")
    .trim();

  const equations = rawInner.match(/[A-Za-z0-9().+\-/*^]+\s*=\s*[A-Za-z0-9().+\-/*^]+/g);
  const inner = equations && equations.length > 0 ? equations.join(" \\\\ ") : rawInner;
  return `\\begin{cases} ${inner} \\end{cases}`;
}

function normalizeMathLatex(value: string) {
  let next = value.trim();
  if (!next) return next;

  next = next
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/≠/g, "\\ne ")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/π/g, "\\pi ");

  next = normalizeCases(next);
  next = next.replace(/([A-Za-z)\]])(\d+)(?=[+\-)=<>,\\\s]|$)/g, "$1^{$2}");
  next = next.replace(/(?<!\\frac\{)(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(?!\})/g, "\\frac{$1}{$2}");
  next = next.replace(/\\\\begin/g, "\\begin").replace(/\\\\end/g, "\\end");

  return next;
}

export function tokenizeMathText(text: string): MathToken[] {
  if (!text?.trim()) return [];

  const prepared = text.replace(MATH_BOUNDARY_REGEX, "§ ");
  const chunks = prepared.split(GRAPH_MARKER_REGEX).filter(Boolean);
  const tokens: MathToken[] = [];

  for (const chunk of chunks) {
    if (GRAPH_MARKER_REGEX.test(chunk)) {
      tokens.push({ type: "graph", value: chunk });
      GRAPH_MARKER_REGEX.lastIndex = 0;
      continue;
    }

    const parts = chunk.split("§");
    for (const part of parts) {
      if (!part) continue;

      let lastIndex = 0;
      for (const match of part.matchAll(MATH_SEGMENT_REGEX)) {
        const raw = match[0];
        const index = match.index ?? 0;

        if (index > lastIndex) {
          tokens.push({ type: "text", value: part.slice(lastIndex, index) });
        }

        const normalized = normalizeMathLatex(raw);
        tokens.push({
          type: isLikelyMathSegment(raw) ? "math" : "text",
          value: isLikelyMathSegment(raw) ? normalized : raw,
          displayMode: /\\begin\{cases\}/.test(normalized) || /\n/.test(raw),
        });

        lastIndex = index + raw.length;
      }

      if (lastIndex < part.length) {
        tokens.push({ type: "text", value: part.slice(lastIndex) });
      }
    }
  }

  return tokens.filter((token) => token.value.length > 0);
}