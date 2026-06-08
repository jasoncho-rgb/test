import { useState, useMemo, useEffect, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Play, Clock, Flame, Target, BookOpen, ChevronDown, Timer,
  Circle, ArrowRight, Sparkles, TrendingUp, AlertCircle, NotebookPen,
  Calculator, Languages, Loader2, BarChart3, ChevronRight, Trophy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { QUESTION_TYPE_NAMES, parseBankQuestions, BankQuestion, QuestionStatus } from "@/data/questionBankTypes";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import HomeworkSolver from "@/pages/HomeworkSolver";
import HomeworkBlindReview from "@/pages/HomeworkBlindReview";
import WrongAnswerReview from "@/pages/WrongAnswerReview";
import { toast } from "sonner";
import { getDisplayQuestionStatus } from "@/lib/homeworkFlow";

// ---------- Types ----------
type Subject = "english" | "math";
type Section = "today" | "analysis";

interface Topic {
  id: string;
  label: string;
  subLabel?: string;
  count: number;
  estMinutes: number;
  questionIds: string[];   // problem_uids belonging to this topic
}
interface Unit {
  id: string;
  title: string;
  subtitle: string;
  totalCount: number;
  topics: Topic[];
}

interface HomeworkAssignment {
  id: string;
  note: string | null;
  due_date: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  problem_uids: string[];
  created_at?: string;
}

type View =
  | { type: "main" }
  | { type: "solving"; assignment: HomeworkAssignment }
  | { type: "blind_review"; assignment: HomeworkAssignment }
  | { type: "wrong_answer_review"; questionId: string };

const MIN_PER_Q = { english: 1.2, math: 1.5 };
const CHUNK_SIZE = 10;

/** Split a topic's questions into sets of 10. */
function chunkTopic(
  baseId: string,
  baseLabel: string,
  ids: string[],
  subject: Subject,
): Topic[] {
  if (ids.length <= CHUNK_SIZE) {
    return [{
      id: baseId,
      label: baseLabel,
      count: ids.length,
      estMinutes: Math.max(5, Math.round(ids.length * MIN_PER_Q[subject])),
      questionIds: ids,
    }];
  }
  const chunks: Topic[] = [];
  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const slice = ids.slice(i, i + CHUNK_SIZE);
    const setNum = i / CHUNK_SIZE + 1;
    chunks.push({
      id: `${baseId}-set${setNum}`,
      label: `${baseLabel} · Set ${setNum}`,
      subLabel: `${slice.length}문제`,
      count: slice.length,
      estMinutes: Math.max(5, Math.round(slice.length * MIN_PER_Q[subject])),
      questionIds: slice,
    });
  }
  return chunks;
}

// ---------- Build units ----------
function buildEnglish(parsed: BankQuestion[]): Unit[] {
  const byType: Record<number, Record<string, BankQuestion[]>> = {};
  for (const q of parsed) {
    const n = q.questionType;
    const d = q.difficulty;
    byType[n] ??= { E: [], M: [], H: [] };
    byType[n][d].push(q);
  }
  return Object.keys(QUESTION_TYPE_NAMES).map((k) => {
    const n = Number(k);
    const buckets = byType[n] || { E: [], M: [], H: [] };
    const diffMap = { E: "Easy", M: "Medium", H: "Hard" } as const;
    const topics: Topic[] = (["E", "M", "H"] as const)
      .flatMap((d) =>
        chunkTopic(`eng-${n}-${d}`, diffMap[d], buckets[d].map((q) => q.id), "english"),
      );
    const total = topics.reduce((s, t) => s + t.count, 0);
    return {
      id: `eng-${n}`,
      title: `${n}. ${QUESTION_TYPE_NAMES[n]}`,
      subtitle: `총 ${total}문제 · 난이도 ${topics.length}단계`,
      totalCount: total,
      topics,
    };
  }).filter((u) => u.totalCount > 0);
}

function buildMath(parsed: BankQuestion[]): Unit[] {
  const byUnit: Record<string, Record<string, { title: string; qs: BankQuestion[] }>> = {};
  for (const q of parsed) {
    const u = q.unit || "Misc";
    const t = q.topic || "—";
    byUnit[u] ??= {};
    byUnit[u][t] ??= { title: q.topicTitle || "", qs: [] };
    byUnit[u][t].qs.push(q);
  }
  return Object.entries(byUnit)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([unitName, topicsObj]) => {
      const topics: Topic[] = Object.entries(topicsObj)
        .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
        .flatMap(([tid, info]) =>
          chunkTopic(
            `math-${tid}`,
            `${tid} ${info.title || "—"}`.trim(),
            info.qs.map((q) => q.id),
            "math",
          ),
        );
      const total = topics.reduce((s, t) => s + t.count, 0);
      return {
        id: `math-${unitName}`,
        title: unitName,
        subtitle: `${topics.length}개 토픽 · 총 ${total}문제`,
        totalCount: total,
        topics,
      };
    });
}

// ---------- Component ----------
export default function SelfStudyLanding() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [view, setView] = useState<View>({ type: "main" });
  const [section, setSection] = useState<Section>("today");

  const [subject, setSubject] = useState<Subject>("math");
  const [openUnit, setOpenUnit] = useState<string | null>(null);

  const [englishQs, setEnglishQs] = useState<BankQuestion[] | null>(null);
  const [mathQs, setMathQs] = useState<BankQuestion[] | null>(null);

  const [statuses, setStatuses] = useState<Map<string, { status: QuestionStatus; answer: string | null }>>(new Map());
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>([]);
  const [starting, setStarting] = useState<string | null>(null);

  // ---- Load profile ----
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setAuthLoading(false); return; }
      const { data } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
      setProfile(data as Profile);
      setAuthLoading(false);
    })();
  }, []);

  // ---- Load question banks ----
  useEffect(() => {
    fetch("/questionBank.json").then((r) => r.json()).then((raw) => setEnglishQs(parseBankQuestions(raw)));
    fetch("/mathQuestionBank.json").then((r) => r.json()).then((raw) => setMathQs(parseBankQuestions(raw)));
  }, []);

  // ---- Load statuses + assignments ----
  const reloadData = useCallback(async () => {
    if (!profile) return;
    const [stRes, hwRes, probRes] = await Promise.all([
      supabase.from("question_statuses")
        .select("question_id, status, student_answer")
        .eq("student_id", profile.user_id),
      supabase.from("homework_assignments")
        .select("id, note, due_date, status, blind_review, explanations_released, created_at")
        .eq("student_id", profile.user_id),
      supabase.from("homework_problems").select("problem_uid, assignment_id"),
    ]);
    const m = new Map<string, { status: QuestionStatus; answer: string | null }>();
    (stRes.data || []).forEach((r: any) => m.set(r.question_id, { status: r.status, answer: r.student_answer }));
    setStatuses(m);

    const probsByAssignment: Record<string, string[]> = {};
    (probRes.data || []).forEach((r: any) => {
      (probsByAssignment[r.assignment_id] ??= []).push(r.problem_uid);
    });
    setAssignments((hwRes.data || []).map((a: any) => ({ ...a, problem_uids: probsByAssignment[a.id] || [] })));
  }, [profile]);

  useEffect(() => { reloadData(); }, [reloadData]);

  // ---- Units ----
  const units = useMemo<Unit[]>(() => {
    if (subject === "english" && englishQs) return buildEnglish(englishQs);
    if (subject === "math" && mathQs) return buildMath(mathQs);
    return [];
  }, [subject, englishQs, mathQs]);

  const totalQ = units.reduce((s, u) => s + u.totalCount, 0);
  const totalTopics = units.reduce((s, u) => s + u.topics.length, 0);
  const loading = (subject === "english" && !englishQs) || (subject === "math" && !mathQs);

  useEffect(() => {
    if (units.length && !openUnit) setOpenUnit(units[0].id);
  }, [units, openUnit]);

  // ---- Aggregate progress (current subject) ----
  const allCurrentIds = useMemo(() => units.flatMap((u) => u.topics.flatMap((t) => t.questionIds)), [units]);
  const progress = useMemo(() => {
    let solved = 0, correct = 0, reviewed = 0;
    for (const id of allCurrentIds) {
      const s = statuses.get(id);
      if (!s) continue;
      if (s.answer) solved++;
      if (s.status === "correct") correct++;
      if (["reviewed", "correct", "wrong", "confused", "explained"].includes(s.status)) reviewed++;
    }
    const total = allCurrentIds.length;
    return {
      solved, correct, reviewed, total,
      solvedPct: total ? Math.round((solved / total) * 100) : 0,
      accuracy: solved ? Math.round((correct / solved) * 100) : 0,
    };
  }, [allCurrentIds, statuses]);

  // ---- Start a topic (self-assignment) ----
  const handleStartTopic = useCallback(async (topic: Topic) => {
    if (!profile) { toast.error("로그인이 필요해요"); return; }
    if (!topic.questionIds.length) return;
    setStarting(topic.id);
    try {
      const { data: assignmentData, error: aErr } = await supabase
        .from("homework_assignments")
        .insert({
          student_id: profile.user_id,
          assigned_by: profile.user_id,
          status: "pending",
          blind_review: true,
          explanations_released: false,
          note: `[자습] ${topic.label}`,
        })
        .select()
        .single();
      if (aErr || !assignmentData) throw aErr;

      const rows = topic.questionIds.map((uid, i) => ({
        assignment_id: assignmentData.id,
        problem_uid: uid,
        order_index: i,
      }));
      const { error: pErr } = await supabase.from("homework_problems").insert(rows);
      if (pErr) throw pErr;

      const assignment: HomeworkAssignment = {
        id: assignmentData.id,
        note: assignmentData.note,
        due_date: assignmentData.due_date,
        status: assignmentData.status,
        blind_review: assignmentData.blind_review,
        explanations_released: assignmentData.explanations_released,
        problem_uids: topic.questionIds,
        created_at: assignmentData.created_at,
      };
      setView({ type: "solving", assignment });
    } catch (e: any) {
      console.error(e);
      toast.error("세션 시작 실패: " + (e?.message || ""));
    } finally {
      setStarting(null);
    }
  }, [profile]);

  // ---- Sub-page rendering ----
  if (authLoading) {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  if (view.type === "solving" && profile) {
    return (
      <HomeworkSolver
        profile={profile}
        assignment={view.assignment}
        onExit={() => { setView({ type: "main" }); reloadData(); }}
        onComplete={(updated) => {
          reloadData();
          // After solving, go straight to blind review
          setView({ type: "blind_review", assignment: { ...view.assignment, ...updated, status: "blind_review_ready" } });
        }}
      />
    );
  }
  if (view.type === "blind_review" && profile) {
    return (
      <HomeworkBlindReview
        profile={profile}
        assignment={view.assignment}
        onExit={() => { setView({ type: "main" }); reloadData(); }}
        onComplete={() => { reloadData(); setView({ type: "main" }); }}
      />
    );
  }
  if (view.type === "wrong_answer_review" && profile) {
    return (
      <WrongAnswerReview
        profile={profile}
        questionId={view.questionId}
        assignments={assignments}
        onExit={() => setView({ type: "main" })}
      />
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* ───── Nav ───── */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/60">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground grid place-items-center font-bold">말</div>
            <span className="font-bold text-lg tracking-tight">말랑프렙 · 자습</span>
          </div>
          <nav className="hidden md:flex items-center gap-1 text-sm">
            {[
              { key: "today", label: "오늘의 자습" },
              { key: "analysis", label: "성적 분석" },
            ].map((l) => (
              <button
                key={l.key}
                onClick={() => setSection(l.key as Section)}
                className={cn(
                  "px-4 py-2 rounded-xl font-medium transition-colors",
                  section === l.key ? "bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-muted",
                )}
              >{l.label}</button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-50 text-orange-600 text-sm font-semibold">
              <Flame className="w-4 h-4" /> 18일
            </div>
            <div className="w-9 h-9 rounded-full bg-muted grid place-items-center text-sm">🐻</div>
          </div>
        </div>
      </header>

      {/* ───── Hero ───── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 pointer-events-none" />
        <div className="absolute -top-24 -right-24 w-[400px] h-[400px] bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-20 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-[1400px] mx-auto px-6 pt-14 pb-10 grid lg:grid-cols-[1fr_380px] gap-10 items-start">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/80 shadow-sm text-xs font-medium text-muted-foreground mb-5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              디지털 SAT · <span className="text-foreground font-semibold">총 4,353 문제</span> 커리큘럼 기반
            </div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1]">
              오늘은 어떤 <span className="text-accent">토픽</span>부터<br />정복해 볼까요?
            </h1>
            <p className="mt-5 text-lg text-muted-foreground max-w-2xl">
              문제 은행의 모든 단원/토픽을 자유롭게 골라 풀고, 블라인드 리뷰까지 한 번에.
            </p>

            {/* Subject switcher */}
            <div className="mt-7 inline-flex rounded-2xl bg-card border border-border/70 p-1 shadow-sm">
              {([
                { key: "math", label: "Math", icon: Calculator, count: 2699 },
                { key: "english", label: "English", icon: Languages, count: 1654 },
              ] as const).map((s) => (
                <button
                  key={s.key}
                  onClick={() => { setSubject(s.key); setOpenUnit(null); }}
                  className={cn(
                    "flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all",
                    subject === s.key ? "bg-primary text-primary-foreground shadow-md shadow-primary/20" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <s.icon className="w-4 h-4" /> {s.label}
                  <span className={cn(
                    "text-[11px] px-1.5 py-0.5 rounded-md tabular-nums",
                    subject === s.key ? "bg-white/15" : "bg-muted",
                  )}>{s.count.toLocaleString()}</span>
                </button>
              ))}
            </div>
          </motion.div>

          {/* ───── Hero RIGHT: Progress card ───── */}
          <motion.div
            initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, duration: 0.5 }}
            className="rounded-3xl bg-card border border-border/70 shadow-lg p-6"
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">내 진행 현황</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-muted text-muted-foreground">
                {subject === "math" ? "Math" : "English"}
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-4xl font-bold tabular-nums tracking-tight">{progress.solvedPct}%</span>
              <span className="text-sm text-muted-foreground">완료</span>
            </div>
            <div className="h-2.5 rounded-full bg-muted overflow-hidden mt-3">
              <motion.div
                className="h-full bg-gradient-to-r from-primary to-accent rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${progress.solvedPct}%` }}
                transition={{ duration: 0.8, ease: "easeOut" }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 mt-5">
              {[
                { v: progress.solved, l: "푼 문제", c: "text-primary" },
                { v: `${progress.accuracy}%`, l: "정답률", c: "text-emerald-600" },
                { v: progress.reviewed, l: "리뷰 완료", c: "text-violet-600" },
              ].map((s) => (
                <div key={s.l} className="rounded-2xl bg-muted/50 p-3">
                  <div className={cn("text-lg font-bold tabular-nums", s.c)}>{s.v}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">{s.l}</div>
                </div>
              ))}
            </div>
            <Button
              onClick={() => {
                setSection("analysis");
                setTimeout(() => document.getElementById("analysis-section")?.scrollIntoView({ behavior: "smooth" }), 50);
              }}
              className="w-full mt-5 rounded-2xl h-11 gap-2"
              variant="outline"
            >
              <BarChart3 className="w-4 h-4" /> 성적 분석 보기 <ChevronRight className="w-4 h-4 ml-auto" />
            </Button>
            <p className="text-[11px] text-center text-muted-foreground mt-3">
              풀이가 쌓일수록 분석 그리드가 채워져요 ✨
            </p>
          </motion.div>
        </div>

        {/* Quick stat cards */}
        <div className="relative max-w-[1400px] mx-auto px-6 pb-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: BookOpen, label: subject === "math" ? "단원" : "카테고리", value: units.length || "—", sub: `${totalTopics} 토픽`, color: "text-accent" },
            { icon: Target, label: "전체 문제", value: totalQ ? totalQ.toLocaleString() : "—", sub: subject === "math" ? "수학" : "영어", color: "text-emerald-600" },
            { icon: TrendingUp, label: "내 정답률", value: `${progress.accuracy}%`, sub: `${progress.solved}문제`, color: "text-violet-600" },
            { icon: Flame, label: "연속 학습", value: "18일", sub: "최장 24일", color: "text-orange-500" },
          ].map((s, i) => (
            <motion.div key={s.label}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }}
              className="rounded-2xl bg-card border border-border/70 p-5 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{s.label}</span>
                <s.icon className={cn("w-4 h-4", s.color)} />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold tracking-tight">{s.value}</span>
                <span className={cn("text-xs font-semibold", s.color)}>{s.sub}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* ───── Section: Today (Units) ───── */}
      {section === "today" && (
        <section className="max-w-[1400px] mx-auto px-6 pb-16">
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                {subject === "math" ? <Calculator className="w-6 h-6 text-primary" /> : <Languages className="w-6 h-6 text-primary" />}
                {subject === "math" ? "Math 커리큘럼" : "English 커리큘럼"}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">토픽을 누르면 자습 세션이 시작되고, 풀이 후 블라인드 리뷰로 이어져요</p>
            </div>
          </div>

          {loading && (
            <div className="rounded-3xl bg-card border border-border/70 p-12 grid place-items-center text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          )}

          <div className="space-y-4">
            {units.map((unit, ui) => {
              const isOpen = openUnit === unit.id;
              return (
                <motion.div key={unit.id}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(ui * 0.03, 0.3) }}
                  className="rounded-3xl bg-card border border-border/70 overflow-hidden shadow-sm"
                >
                  <button
                    onClick={() => setOpenUnit(isOpen ? null : unit.id)}
                    className="w-full p-5 flex items-center justify-between gap-4 hover:bg-muted/40 transition-colors text-left"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-accent/10 text-accent grid place-items-center font-bold shrink-0 tabular-nums">
                        {unit.totalCount}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-base truncate">{unit.title}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                          <Clock className="w-3 h-3" /> {unit.subtitle}
                        </p>
                      </div>
                    </div>
                    <ChevronDown className={cn("w-5 h-5 text-muted-foreground transition-transform shrink-0", isOpen && "rotate-180")} />
                  </button>

                  {isOpen && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="border-t border-border/60">
                      <div className="p-3 grid sm:grid-cols-2 gap-2">
                        {unit.topics.map((t) => {
                          const isStarting = starting === t.id;
                          return (
                            <button
                              key={t.id}
                              disabled={isStarting}
                              onClick={() => handleStartTopic(t)}
                              className="group flex items-center gap-3 p-3.5 rounded-2xl hover:bg-accent/5 hover:ring-1 hover:ring-accent/30 transition-all text-left disabled:opacity-60"
                            >
                              <div className="w-9 h-9 rounded-xl bg-muted text-muted-foreground grid place-items-center shrink-0 group-hover:bg-accent group-hover:text-accent-foreground transition-colors">
                                {isStarting
                                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  : <Play className="w-3.5 h-3.5 fill-current" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-sm truncate">{t.label}</p>
                                <div className="flex items-center gap-3 mt-0.5 text-xs text-muted-foreground">
                                  <span className="flex items-center gap-1"><Circle className="w-2.5 h-2.5 fill-current" />{t.count}문제</span>
                                  <span className="flex items-center gap-1"><Timer className="w-3 h-3" />~{t.estMinutes}분</span>
                                </div>
                              </div>
                              <ArrowRight className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </section>
      )}

      {/* ───── Section: Analysis (Progress grid, answers hidden) ───── */}
      {section === "analysis" && (
        <section id="analysis-section" className="max-w-[1400px] mx-auto px-6 pb-20">
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-primary" /> 성적 분석
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                풀이/리뷰 진행 상태만 표시돼요. 정답은 표시되지 않아요.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap justify-end">
              {[
                { c: "bg-cell-unattempted", l: "미풀이" },
                { c: "bg-cell-correct", l: "정답" },
                { c: "bg-cell-wrong", l: "오답" },
                { c: "bg-cell-confused", l: "헷갈림" },
                { c: "bg-cell-reviewed", l: "리뷰 완료" },
                { c: "bg-cell-explained", l: "해설 공개" },
              ].map((x) => (
                <span key={x.l} className="inline-flex items-center gap-1.5">
                  <span className={cn("w-3 h-3 rounded", x.c)} /> {x.l}
                </span>
              ))}
            </div>
          </div>

          {loading && (
            <div className="rounded-3xl bg-card border border-border/70 p-12 grid place-items-center text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          )}

          <div className="space-y-4">
            {units.map((unit) => {
              const unitSolved = unit.topics.flatMap((t) => t.questionIds)
                .filter((id) => statuses.get(id)?.answer).length;
              const pct = unit.totalCount ? Math.round((unitSolved / unit.totalCount) * 100) : 0;
              return (
                <div key={unit.id} className="rounded-3xl bg-card border border-border/70 p-5 shadow-sm">
                  <div className="flex items-center justify-between mb-3">
                    <div className="min-w-0">
                      <h3 className="font-bold text-base truncate">{unit.title}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {unitSolved} / {unit.totalCount} 풀이 완료 · {pct}%
                      </p>
                    </div>
                    <div className="w-32 h-2 rounded-full bg-muted overflow-hidden shrink-0">
                      <div className="h-full bg-gradient-to-r from-primary to-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="space-y-3">
                    {unit.topics.map((t) => {
                      const tSolved = t.questionIds.filter((id) => statuses.get(id)?.answer).length;
                      const tPct = t.count ? Math.round((tSolved / t.count) * 100) : 0;
                      return (
                        <div key={t.id} className="rounded-2xl bg-muted/30 p-3">
                          <div className="flex items-center justify-between mb-2 gap-3">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-semibold text-sm truncate">{t.label}</span>
                              <span className="text-[11px] text-muted-foreground tabular-nums">
                                {tSolved}/{t.count} · {tPct}%
                              </span>
                            </div>
                            <button
                              onClick={() => handleStartTopic(t)}
                              disabled={starting === t.id}
                              className="text-[11px] font-semibold text-primary hover:underline shrink-0 disabled:opacity-50"
                            >
                              {starting === t.id ? "시작 중..." : "이어 풀기 →"}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {t.questionIds.map((qid, idx) => {
                              const s = statuses.get(qid);
                              const releasedAssignment = assignments.find(
                                (a) => a.explanations_released && a.problem_uids.includes(qid),
                              );
                              const display = getDisplayQuestionStatus(
                                s ? { status: s.status, answer: s.answer } : undefined,
                                releasedAssignment
                                  ? { status: releasedAssignment.status, explanations_released: true }
                                  : null,
                              );
                              const colorMap: Record<QuestionStatus, string> = {
                                unattempted: "bg-cell-unattempted",
                                assigned: "bg-cell-assigned",
                                correct: "bg-cell-correct",
                                wrong: "bg-cell-wrong",
                                confused: "bg-cell-confused",
                                explained: "bg-cell-explained",
                                reviewed: "bg-cell-reviewed",
                              };
                              return (
                                <button
                                  key={qid}
                                  title={`#${idx + 1} — ${display}`}
                                  onClick={() => {
                                    if (display === "wrong" || display === "confused" || display === "explained") {
                                      setView({ type: "wrong_answer_review", questionId: qid });
                                    }
                                  }}
                                  className={cn(
                                    "w-6 h-6 rounded-md border border-border/40 transition hover:scale-110",
                                    colorMap[display],
                                  )}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <footer className="border-t border-border/60 bg-muted/30">
        <div className="max-w-[1400px] mx-auto px-6 py-8 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>© 2026 말랑프렙 · 자습 플랜</span>
          <div className="flex items-center gap-4">
            <button className="hover:text-foreground">학습 가이드</button>
            <button className="hover:text-foreground">고객 지원</button>
            <button className="hover:text-foreground">관리형으로 전환</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
