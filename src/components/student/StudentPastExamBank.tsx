import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { STATUS_COLORS, STATUS_LABELS, type QuestionStatus } from "@/data/questionBankTypes";
import {
  PastExamBank,
  PastExamTest,
  PastExamSheet,
  PAST_EXAM_SHEETS,
  PAST_EXAM_SHEET_COLORS,
} from "@/data/pastExamBankTypes";

interface Props {
  studentId?: string;
  viewOnly?: boolean;
}

interface PastStatusEntry {
  status: QuestionStatus;
  answer: string | null;
}

export default function StudentPastExamBank({ studentId, viewOnly = false }: Props) {
  const [bank, setBank] = useState<PastExamBank | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSheet, setActiveSheet] = useState<PastExamSheet>(PAST_EXAM_SHEETS[0]);
  const [activeTestIdx, setActiveTestIdx] = useState(0);
  const [statuses, setStatuses] = useState<Map<string, PastStatusEntry>>(new Map());
  const [assignedSet, setAssignedSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function load() {
      const [bankRes, statusesRes, hwProblemsRes] = await Promise.all([
        fetch("/pastExamBank.json").then((r) => r.json()),
        studentId
          ? supabase
              .from("question_statuses")
              .select("question_id, status, student_answer")
              .eq("student_id", studentId)
              .like("question_id", "past:%")
          : Promise.resolve({ data: null }),
        studentId
          ? supabase
              .from("homework_problems")
              .select("problem_uid, homework_assignments!inner(student_id, status)")
              .eq("homework_assignments.student_id", studentId)
              .like("problem_uid", "past:%")
          : Promise.resolve({ data: null }),
      ]);

      setBank(bankRes);

      const statusMap = new Map<string, PastStatusEntry>();
      if (statusesRes.data) {
        for (const row of statusesRes.data as Array<{ question_id: string; status: QuestionStatus; student_answer: string | null }>) {
          statusMap.set(row.question_id, {
            status: row.status,
            answer: row.student_answer,
          });
        }
      }
      setStatuses(statusMap);

      const nextAssigned = new Set<string>();
      if (hwProblemsRes.data) {
        for (const row of hwProblemsRes.data as any[]) {
          const assignment = row.homework_assignments;
          if (assignment && (assignment.status === "pending" || assignment.status === "in_progress")) {
            nextAssigned.add(row.problem_uid);
          }
        }
      }
      setAssignedSet(nextAssigned);
      setLoading(false);
    }

    load();
  }, [studentId]);

  useEffect(() => setActiveTestIdx(0), [activeSheet]);

  const tests: PastExamTest[] = bank?.[activeSheet] ?? [];
  const colors = PAST_EXAM_SHEET_COLORS[activeSheet];
  const activeTest = tests[activeTestIdx];

  const maxQ = useMemo(() => {
    if (!activeTest) return 0;
    return Math.max(0, ...activeTest.modules.map((m) => Math.max(0, ...m.questions.map((q) => q.q))));
  }, [activeTest]);

  const activeUids = useMemo(() => {
    if (!activeTest) return [] as string[];
    return activeTest.modules.flatMap((module) =>
      module.questions.map((question) => `past:${activeSheet}:${activeTestIdx}:${module.module}:${question.q}`),
    );
  }, [activeSheet, activeTest, activeTestIdx]);

  const summary = useMemo(() => {
    const counts: Record<QuestionStatus, number> = {
      unattempted: 0,
      assigned: 0,
      correct: 0,
      wrong: 0,
      confused: 0,
      explained: 0,
      reviewed: 0,
    };

    activeUids.forEach((uid) => {
      const status = statuses.get(uid)?.status || (assignedSet.has(uid) ? "assigned" : "unattempted");
      counts[status] += 1;
    });

    return counts;
  }, [activeUids, statuses, assignedSet]);

  const attemptedCount = activeUids.filter((uid) => {
    const status = statuses.get(uid)?.status || (assignedSet.has(uid) ? "assigned" : "unattempted");
    return status !== "unattempted" && status !== "assigned";
  }).length;

  return (
    <div className="w-full space-y-4">
      {/* Sheet sub-tabs */}
      <div className="flex gap-0 border-b border-border overflow-x-auto">
        {PAST_EXAM_SHEETS.map((s) => {
          const sc = PAST_EXAM_SHEET_COLORS[s];
          const active = activeSheet === s;
          return (
            <button
              key={s}
              onClick={() => setActiveSheet(s)}
              className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap ${
                active
                  ? `${sc.header} border-transparent -mb-px`
                  : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>

      {viewOnly && activeUids.length > 0 && (
        <div className="card-game !p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="font-display font-bold text-sm">{activeSheet} · {activeTest?.title || `Test ${activeTestIdx + 1}`}</p>
            <p className="text-sm font-body text-muted-foreground">풀이 {attemptedCount}/{activeUids.length}</p>
          </div>
          <div className="h-3 rounded-full bg-muted overflow-hidden flex">
            {Object.entries(summary)
              .filter(([, count]) => count > 0)
              .map(([status, count]) => (
                <div
                  key={status}
                  className={`${STATUS_COLORS[status as QuestionStatus]} h-full transition-all duration-500`}
                  style={{ width: `${(count / activeUids.length) * 100}%` }}
                />
              ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {Object.entries(summary)
              .filter(([, count]) => count > 0)
              .map(([status, count]) => (
                <div key={status} className="flex items-center gap-1.5">
                  <div className={`w-2.5 h-2.5 rounded-sm ${STATUS_COLORS[status as QuestionStatus]}`} />
                  <span className="text-xs font-body text-muted-foreground">
                    {STATUS_LABELS[status as QuestionStatus]} ({count})
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
          <p className="ml-3 font-body text-muted-foreground">기출 데이터 불러오는 중...</p>
        </div>
      ) : !tests.length ? (
        <div className="card-game p-12 text-center">
          <p className="font-body text-muted-foreground">이 시트에 등록된 기출 데이터가 없습니다.</p>
        </div>
      ) : (
        <>
          {/* Test selector */}
          <div className="flex flex-wrap gap-2">
            {tests.map((t, i) => (
              <button
                key={t.title + i}
                onClick={() => setActiveTestIdx(i)}
                className={`px-3 py-1.5 text-xs font-display font-semibold rounded-xl border transition-all whitespace-nowrap ${
                  activeTestIdx === i
                    ? `${colors.header} border-transparent`
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                {t.title}
                <span className="text-[10px] opacity-70 ml-1">
                  ({t.modules.reduce((s, m) => s + m.questions.length, 0)})
                </span>
              </button>
            ))}
          </div>

          {/* Notice banner */}
          <div className="rounded-xl border border-dashed border-border bg-muted/40 px-3 py-2 text-xs font-body text-muted-foreground">
            지문/문항 데이터 준비 중입니다. 추후 셀을 클릭해 문제를 풀 수 있어요.
          </div>

          {/* Answer grid */}
          {activeTest && (
            <div className="card-game overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="sticky left-0 bg-card z-10 p-1.5 text-left font-display text-muted-foreground border-b border-r border-border w-10">
                      #
                    </th>
                    {activeTest.modules.map((m) => {
                      const moduleLabels: Record<number, string> = {
                        1: "Eng M1",
                        2: "Eng M2",
                        3: "Math M1",
                        4: "Math M2",
                      };
                      return (
                        <th
                          key={m.module}
                          className={`p-1.5 text-center font-display font-semibold border-b border-border ${colors.text}`}
                        >
                          {moduleLabels[m.module] ?? `Module ${m.module}`}
                          <span className="text-[10px] opacity-70 ml-1">({m.questions.length})</span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: maxQ }, (_, rowIdx) => {
                    const qNum = rowIdx + 1;
                    return (
                      <tr key={qNum} className="border-b border-border/50">
                        <td className="sticky left-0 bg-card z-10 p-1 text-center font-body text-muted-foreground border-r border-border text-[10px]">
                          {qNum}
                        </td>
                        {activeTest.modules.map((m) => {
                          const q = m.questions.find((x) => x.q === qNum);
                          return (
                            <td
                              key={m.module}
                              className="p-0.5 text-center border-r border-border/30 last:border-r-0"
                            >
                              {q ? (
                                (() => {
                                  const uid = `past:${activeSheet}:${activeTestIdx}:${m.module}:${q.q}`;
                                  const entry = statuses.get(uid);
                                  const status = entry?.status || (assignedSet.has(uid) ? "assigned" : "unattempted");

                                  return (
                                    <div
                                      className={`w-8 h-7 rounded-md mx-auto flex items-center justify-center border text-[10px] font-display transition-all ${STATUS_COLORS[status] || "bg-muted"} ${status === "unattempted" ? "text-foreground/40 border-dashed border-border" : "text-white border-transparent"}`}
                                      title={`Q${q.q} · ${STATUS_LABELS[status] || status}`}
                                    >
                                      {entry?.answer || (status === "unattempted" ? "·" : q.q)}
                                    </div>
                                  );
                                })()
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
