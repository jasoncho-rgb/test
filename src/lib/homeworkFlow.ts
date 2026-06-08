import type { BankQuestion, QuestionStatus } from "@/data/questionBankTypes";

type StatusEntryLike = {
  status?: QuestionStatus | string | null;
  answer?: string | null;
};

type AssignmentLike = {
  status: string;
  explanations_released: boolean;
  problem_uids: string[];
};

export const REVIEW_COMPLETE_STATUSES = new Set<QuestionStatus>([
  "reviewed",
  "correct",
  "wrong",
  "confused",
  "explained",
]);

export const GRADED_STATUSES = new Set<QuestionStatus>([
  "correct",
  "wrong",
  "confused",
  "explained",
]);

export function isSolvedEntry(entry?: StatusEntryLike | null) {
  return entry?.answer != null && String(entry.answer).trim().length > 0;
}

export function isReviewCompleteStatus(status?: string | null) {
  return REVIEW_COMPLETE_STATUSES.has((status || "") as QuestionStatus);
}

export function getDisplayQuestionStatus(
  entry: StatusEntryLike | undefined,
  assignment: Pick<AssignmentLike, "status" | "explanations_released"> | null,
): QuestionStatus {
  const baseStatus = (entry?.status as QuestionStatus | undefined) || "unattempted";

  if (assignment && ["pending", "in_progress", "blind_review_ready"].includes(assignment.status)) {
    return "assigned";
  }

  if (
    assignment?.explanations_released &&
    (baseStatus === "wrong" || baseStatus === "confused" || baseStatus === "explained")
  ) {
    return "explained";
  }

  return baseStatus;
}

export function getAssignmentResultSummary(
  assignment: Pick<AssignmentLike, "problem_uids">,
  statuses: Map<string, StatusEntryLike>,
  questionMap: Map<string, BankQuestion>,
) {
  const total = assignment.problem_uids.length;
  let answered = 0;
  let correct = 0;

  for (const uid of assignment.problem_uids) {
    const entry = statuses.get(uid);
    const question = questionMap.get(uid);
    if (!isSolvedEntry(entry)) continue;

    answered += 1;
    if (question && String(entry?.answer).trim() === String(question.answer).trim()) {
      correct += 1;
    }
  }

  return {
    total,
    answered,
    correct,
    wrong: Math.max(answered - correct, 0),
  };
}