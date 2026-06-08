import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BarChart3, Eye, EyeOff } from "lucide-react";
import {
  PastExamBank,
  PastExamTest,
  PastExamSheet,
  PAST_EXAM_SHEET_COLORS,
} from "@/data/pastExamBankTypes";

interface Props {
  sheet: PastExamSheet;
}

interface QStat {
  attempts: number;
  correct: number;
}

const moduleLabels: Record<number, string> = {
  1: "Eng M1",
  2: "Eng M2",
  3: "Math M1",
  4: "Math M2",
};

export default function AdminPastExamBank({ sheet }: Props) {
  const [bank, setBank] = useState<PastExamBank | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTestIdx, setActiveTestIdx] = useState(0);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<Record<string, QStat>>({});
  const [statsLoading, setStatsLoading] = useState(false);

  useEffect(() => {
    fetch("/pastExamBank.json")
      .then((r) => r.json())
      .then((data) => {
        setBank(data);
        setLoading(false);
      });
  }, []);

  // Reset selected test when switching sheet
  useEffect(() => setActiveTestIdx(0), [sheet]);

  const tests: PastExamTest[] = bank?.[sheet] ?? [];
  const colors = PAST_EXAM_SHEET_COLORS[sheet];
  const activeTest = tests[activeTestIdx];

  const maxQ = useMemo(() => {
    if (!activeTest) return 0;
    return Math.max(0, ...activeTest.modules.map((m) => Math.max(0, ...m.questions.map((q) => q.q))));
  }, [activeTest]);

  /** Build the list of past:{sheet}:{testIdx}:{module}:{q} UIDs for the active test */
  const activeUids = useMemo(() => {
    if (!activeTest) return [] as string[];
    const list: string[] = [];
    for (const m of activeTest.modules) {
      for (const q of m.questions) {
        list.push(`past:${sheet}:${activeTestIdx}:${m.module}:${q.q}`);
      }
    }
    return list;
  }, [activeTest, sheet, activeTestIdx]);

  // Load class-wide stats for the visible past-exam cells
  useEffect(() => {
    if (!showStats || activeUids.length === 0) return;
    let cancelled = false;
    (async () => {
      setStatsLoading(true);
      const { data } = await supabase
        .from("question_statuses")
        .select("question_id, status, original_answer, student_answer")
        .in("question_id", activeUids);
      const map: Record<string, QStat> = {};
      for (const row of (data || []) as any[]) {
        const k = row.question_id as string;
        if (!map[k]) map[k] = { attempts: 0, correct: 0 };
        // count an attempt only if student actually answered
        if (row.original_answer || row.student_answer || row.status === "correct" || row.status === "wrong") {
          map[k].attempts += 1;
          if (row.status === "correct") map[k].correct += 1;
        }
      }
      if (!cancelled) {
        setStats(map);
        setStatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showStats, activeUids]);

  // Aggregate stats across the active test
  const overall = useMemo(() => {
    let attempts = 0;
    let correct = 0;
    for (const uid of activeUids) {
      const s = stats[uid];
      if (s) {
        attempts += s.attempts;
        correct += s.correct;
      }
    }
    return { attempts, correct, accuracy: attempts ? Math.round((correct / attempts) * 100) : 0 };
  }, [stats, activeUids]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
        <p className="ml-3 font-body text-muted-foreground">기출 데이터 불러오는 중...</p>
      </div>
    );
  }

  if (!tests.length) {
    return (
      <div className="card-game p-12 text-center">
        <p className="font-body text-muted-foreground">이 시트에 등록된 기출 데이터가 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Test selector tabs + stats toggle */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-2 flex-1">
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

        <button
          onClick={() => setShowStats((s) => !s)}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-display font-semibold rounded-xl border transition-all whitespace-nowrap ${
            showStats
              ? "bg-primary text-primary-foreground border-transparent"
              : "bg-card text-muted-foreground border-border hover:text-foreground"
          }`}
        >
          {showStats ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          정답률 통계
        </button>
      </div>

      {/* Stats summary */}
      {showStats && activeTest && (
        <div className="card-game p-4 grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs font-body text-muted-foreground mb-1">총 응답 수</p>
            <p className="text-2xl font-display font-bold">
              {statsLoading ? "..." : overall.attempts}
            </p>
          </div>
          <div>
            <p className="text-xs font-body text-muted-foreground mb-1">총 정답 수</p>
            <p className="text-2xl font-display font-bold">
              {statsLoading ? "..." : overall.correct}
            </p>
          </div>
          <div>
            <p className="text-xs font-body text-muted-foreground mb-1">정답률</p>
            <p className="text-2xl font-display font-bold text-primary">
              {statsLoading ? "..." : `${overall.accuracy}%`}
            </p>
          </div>
        </div>
      )}

      {/* Answer Grid for active test */}
      {activeTest && (
        <div className="card-game overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr>
                <th className="sticky left-0 bg-card z-10 p-1.5 text-left font-display text-muted-foreground border-b border-r border-border w-10">
                  #
                </th>
                {activeTest.modules.map((m) => (
                  <th
                    key={m.module}
                    className={`p-1.5 text-center font-display font-semibold border-b border-border ${colors.text}`}
                  >
                    {moduleLabels[m.module] ?? `Module ${m.module}`}
                    <span className="text-[10px] opacity-70 ml-1">({m.questions.length})</span>
                  </th>
                ))}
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
                      if (!q) {
                        return (
                          <td
                            key={m.module}
                            className="p-0.5 text-center border-r border-border/30 last:border-r-0"
                          />
                        );
                      }
                      const uid = `past:${sheet}:${activeTestIdx}:${m.module}:${q.q}`;
                      const s = stats[uid];
                      const acc = s && s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : null;

                      // Determine cell appearance
                      let cellClass = colors.cell;
                      if (showStats && acc !== null) {
                        if (acc >= 80) cellClass = "bg-emerald-200/60";
                        else if (acc >= 50) cellClass = "bg-amber-200/60";
                        else cellClass = "bg-rose-200/60";
                      }

                      return (
                        <td
                          key={m.module}
                          className="p-0.5 text-center border-r border-border/30 last:border-r-0"
                        >
                          <div
                            className={`w-10 h-7 rounded-md mx-auto flex flex-col items-center justify-center transition-all ${cellClass} hover:ring-2 ${colors.ring}`}
                            title={
                              showStats && s
                                ? `${q.answer} · ${s.correct}/${s.attempts} (${acc}%)`
                                : q.answer
                            }
                          >
                            {showStats && acc !== null ? (
                              <span className="font-bold text-[10px] text-foreground leading-none">
                                {acc}%
                              </span>
                            ) : (
                              <span className={`font-bold text-xs ${colors.text}`}>{q.answer}</span>
                            )}
                          </div>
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

      {showStats && !statsLoading && overall.attempts === 0 && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-muted text-xs font-body text-muted-foreground">
          <BarChart3 className="w-4 h-4" />
          아직 학생 응답 데이터가 없습니다. 학생들이 기출 문제를 풀고 나면 정답률이 표시됩니다.
        </div>
      )}
    </div>
  );
}
