import { useEffect, useMemo, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Users, ClipboardList, BarChart3, Sparkles, Search, Plus, ChevronRight,
  Flame, TrendingUp, AlertTriangle, CheckCircle2, Clock, BookOpen,
  Bell, ArrowUpRight, Eye, Send, ArrowLeft, Loader2, Calendar,
  GraduationCap, FileText, Filter, MoreHorizontal, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import ClassHomeworkAssigner from "@/components/ClassHomeworkAssigner";

// ---------- Types ----------
interface Profile {
  user_id: string;
  display_name: string | null;
  email: string;
  role: string;
  plan: string;
  approved: boolean;
  avatar_url: string | null;
}
interface ClassRow {
  id: string;
  name: string;
  category: string | null;
  color: string | null;
  schedule_time: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string | null;
  tutor_id: string;
}
interface Membership { class_id: string; student_id: string }
interface Assignment {
  id: string;
  student_id: string;
  class_id: string | null;
  note: string | null;
  status: string;
  blind_review: boolean;
  explanations_released: boolean;
  due_date: string | null;
  created_at: string;
}
interface QStatus {
  question_id: string;
  student_id: string;
  status: string;
  student_answer: string | null;
  updated_at: string;
}

type View =
  | { type: "classes" }
  | { type: "class"; classId: string }
  | { type: "student"; classId: string; studentId: string };

// ---------- Helpers ----------
function timeAgo(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  return `${d}일 전`;
}

const EMOJI_POOL = ["🦊", "🐰", "🐻", "🐼", "🐯", "🐨", "🐸", "🐵", "🦁", "🐶", "🐱", "🐹"];
const emojiFor = (id: string) => EMOJI_POOL[Math.abs(id.split("").reduce((a, c) => a + c.charCodeAt(0), 0)) % EMOJI_POOL.length];

// ---------- Page ----------
export default function ManageDraft() {
  const [me, setMe] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [statuses, setStatuses] = useState<QStatus[]>([]);

  const [view, setView] = useState<View>({ type: "classes" });
  const [query, setQuery] = useState("");

  // Modal state
  const [creatingClass, setCreatingClass] = useState(false);
  const [assigning, setAssigning] = useState<{ classId: string; studentIds: string[]; title: string } | null>(null);

  // ---- Load ----
  const reload = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const { data: prof } = await supabase.from("profiles").select("*").eq("user_id", user.id).maybeSingle();
    setMe(prof as Profile);
    if (!prof || prof.role !== "tutor") { setLoading(false); return; }

    const [clsRes, stuRes, hwRes] = await Promise.all([
      supabase.from("classes").select("*").eq("tutor_id", user.id).order("created_at", { ascending: false }),
      supabase.from("profiles").select("*").eq("role", "student"),
      supabase.from("homework_assignments").select("*").eq("assigned_by", user.id).order("created_at", { ascending: false }),
    ]);
    const classRows = (clsRes.data || []) as ClassRow[];
    const studentRows = (stuRes.data || []) as Profile[];
    const hwRows = (hwRes.data || []) as Assignment[];
    setClasses(classRows);
    setStudents(studentRows);
    setAssignments(hwRows);

    if (classRows.length) {
      const { data: mems } = await supabase.from("class_members").select("*").in("class_id", classRows.map(c => c.id));
      setMembers((mems || []) as Membership[]);
    }

    // Pull statuses for visible students (limited)
    const stuIds = studentRows.map(s => s.user_id);
    if (stuIds.length) {
      const { data: stRes } = await supabase
        .from("question_statuses")
        .select("question_id, student_id, status, student_answer, updated_at")
        .in("student_id", stuIds)
        .order("updated_at", { ascending: false })
        .limit(1000);
      setStatuses((stRes || []) as QStatus[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // ---- Derived ----
  const membersByClass = useMemo(() => {
    const m: Record<string, string[]> = {};
    members.forEach(r => { (m[r.class_id] ??= []).push(r.student_id); });
    return m;
  }, [members]);

  const studentMap = useMemo(() => {
    const m: Record<string, Profile> = {};
    students.forEach(s => { m[s.user_id] = s; });
    return m;
  }, [students]);

  const statusByStudent = useMemo(() => {
    const m: Record<string, QStatus[]> = {};
    statuses.forEach(s => { (m[s.student_id] ??= []).push(s); });
    return m;
  }, [statuses]);

  const assignmentsByStudent = useMemo(() => {
    const m: Record<string, Assignment[]> = {};
    assignments.forEach(a => { (m[a.student_id] ??= []).push(a); });
    return m;
  }, [assignments]);

  function studentStats(studentId: string) {
    const sts = statusByStudent[studentId] || [];
    const solved = sts.filter(s => s.student_answer).length;
    const correct = sts.filter(s => s.status === "correct").length;
    const accuracy = solved ? Math.round((correct / solved) * 100) : 0;
    const last = sts[0]?.updated_at || null;
    const open = (assignmentsByStudent[studentId] || []).filter(a => a.status !== "complete").length;
    const pendingReveal = (assignmentsByStudent[studentId] || []).filter(a => a.status === "blind_review_complete" && !a.explanations_released).length;
    return { solved, correct, accuracy, last, open, pendingReveal };
  }

  function classStats(classId: string) {
    const ids = membersByClass[classId] || [];
    let totalSolved = 0, totalCorrect = 0, totalOpen = 0, pendingReveal = 0;
    ids.forEach(sid => {
      const st = studentStats(sid);
      totalSolved += st.solved;
      totalCorrect += st.correct;
      totalOpen += st.open;
      pendingReveal += st.pendingReveal;
    });
    const accuracy = totalSolved ? Math.round((totalCorrect / totalSolved) * 100) : 0;
    return { count: ids.length, totalSolved, accuracy, totalOpen, pendingReveal };
  }

  const totalKPI = useMemo(() => {
    const totalStudents = new Set(Object.values(membersByClass).flat()).size;
    const totalOpen = assignments.filter(a => a.status !== "complete").length;
    const totalReveal = assignments.filter(a => a.status === "blind_review_complete" && !a.explanations_released).length;
    const recentlyActive = students.filter(s => {
      const last = statusByStudent[s.user_id]?.[0]?.updated_at;
      if (!last) return false;
      return Date.now() - new Date(last).getTime() < 24 * 3600 * 1000;
    }).length;
    return { totalStudents, totalOpen, totalReveal, recentlyActive };
  }, [membersByClass, assignments, students, statusByStudent]);

  // ---- Render ----
  if (loading) {
    return <div className="min-h-screen grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }
  if (!me || me.role !== "tutor") {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">튜터 계정으로 로그인해주세요.</div>;
  }

  const currentClass = view.type !== "classes" ? classes.find(c => c.id === view.classId) : null;
  const currentStudent = view.type === "student" ? studentMap[view.studentId] : null;

  return (
    <div className="min-h-screen bg-background">
      {/* ───── Nav ───── */}
      <header className="sticky top-0 z-50 backdrop-blur-xl bg-background/70 border-b border-border/60">
        <div className="max-w-[1400px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button onClick={() => setView({ type: "classes" })} className="flex items-center gap-2.5 hover:opacity-80">
              <div className="w-9 h-9 rounded-xl bg-primary text-primary-foreground grid place-items-center font-bold shrink-0">말</div>
              <div className="flex flex-col leading-tight">
                <span className="font-bold text-base tracking-tight">말랑프렙 · 관리</span>
                <span className="text-[10px] text-muted-foreground font-medium">Tutor Console (Draft)</span>
              </div>
            </button>
            {/* Breadcrumb */}
            {view.type !== "classes" && (
              <div className="hidden md:flex items-center gap-1.5 ml-4 text-sm min-w-0">
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                <button onClick={() => setView({ type: "class", classId: view.classId })} className="font-semibold hover:text-primary truncate">{currentClass?.name || "—"}</button>
                {view.type === "student" && (
                  <>
                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="font-semibold truncate">{currentStudent?.display_name || currentStudent?.email || "학생"}</span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="검색"
                className="h-9 pl-8 pr-3 rounded-xl bg-muted/50 border border-border/40 text-sm w-48 focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <button className="relative w-9 h-9 rounded-xl grid place-items-center hover:bg-muted">
              <Bell className="w-4 h-4 text-muted-foreground" />
              {totalKPI.totalReveal > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500" />}
            </button>
            <div className="w-9 h-9 rounded-full bg-muted grid place-items-center text-sm">👩‍🏫</div>
          </div>
        </div>
      </header>

      {/* ============================================================
         VIEW: CLASSES (top level)
         ============================================================ */}
      {view.type === "classes" && (
        <ClassesView
          me={me}
          classes={classes}
          totalKPI={totalKPI}
          membersByClass={membersByClass}
          classStats={classStats}
          onOpenClass={(id) => setView({ type: "class", classId: id })}
          onCreateClass={() => setCreatingClass(true)}
          query={query}
        />
      )}

      {/* ============================================================
         VIEW: CLASS DETAIL (students in class)
         ============================================================ */}
      {view.type === "class" && currentClass && (
        <ClassDetailView
          klass={currentClass}
          studentIds={membersByClass[currentClass.id] || []}
          studentMap={studentMap}
          studentStats={studentStats}
          classStats={classStats(currentClass.id)}
          onBack={() => setView({ type: "classes" })}
          onOpenStudent={(sid) => setView({ type: "student", classId: currentClass.id, studentId: sid })}
          onAssign={() => setAssigning({
            classId: currentClass.id,
            studentIds: membersByClass[currentClass.id] || [],
            title: `${currentClass.name} 전체 과제 배포`,
          })}
          assignmentsByStudent={assignmentsByStudent}
          onReload={reload}
          query={query}
        />
      )}

      {/* ============================================================
         VIEW: STUDENT DETAIL (homework list)
         ============================================================ */}
      {view.type === "student" && currentStudent && currentClass && (
        <StudentDetailView
          student={currentStudent}
          klass={currentClass}
          assignments={assignmentsByStudent[currentStudent.user_id] || []}
          stats={studentStats(currentStudent.user_id)}
          onBack={() => setView({ type: "class", classId: view.classId })}
          onReload={reload}
          onAssign={() => setAssigning({
            classId: currentClass.id,
            studentIds: [currentStudent.user_id],
            title: `${currentStudent.display_name || currentStudent.email} · 개인 과제 배포`,
          })}
        />
      )}

      {/* ───── Modals ───── */}
      <CreateClassDialog
        open={creatingClass}
        onClose={() => setCreatingClass(false)}
        tutorId={me.user_id}
        students={students}
        onCreated={() => { setCreatingClass(false); reload(); }}
      />

      <Dialog open={!!assigning} onOpenChange={(o) => !o && setAssigning(null)}>
        <DialogContent className="max-w-[1760px] w-[98vw] h-[94vh] p-0 overflow-hidden flex flex-col sm:rounded-2xl">
          <DialogHeader className="px-6 py-4 border-b border-border/60 shrink-0">
            <DialogTitle className="flex items-center gap-2"><Send className="w-4 h-4 text-primary" /> {assigning?.title}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto px-10 py-6">
            {assigning && (
              <ClassHomeworkAssigner
                classId={assigning.classId}
                studentIds={assigning.studentIds}
                tutorId={me.user_id}
                onDone={() => { setAssigning(null); reload(); }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <footer className="border-t border-border/60 bg-muted/30 mt-10">
        <div className="max-w-[1400px] mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>© 2026 말랑프렙 · Tutor Console Draft (실데이터 연결)</span>
          <span className="flex items-center gap-3">
            <button onClick={reload} className="hover:text-foreground">새로고침</button>
            <a href="/" className="hover:text-foreground">홈으로</a>
          </span>
        </div>
      </footer>
    </div>
  );
}

// ============================================================
// Subcomponent: Classes View
// ============================================================
function ClassesView({
  me, classes, totalKPI, membersByClass, classStats, onOpenClass, onCreateClass, query,
}: {
  me: Profile;
  classes: ClassRow[];
  totalKPI: { totalStudents: number; totalOpen: number; totalReveal: number; recentlyActive: number };
  membersByClass: Record<string, string[]>;
  classStats: (id: string) => { count: number; totalSolved: number; accuracy: number; totalOpen: number; pendingReveal: number };
  onOpenClass: (id: string) => void;
  onCreateClass: () => void;
  query: string;
}) {
  const filtered = classes.filter(c => !query || c.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5 pointer-events-none" />
        <div className="absolute -top-24 -right-24 w-[400px] h-[400px] bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -left-20 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-[1400px] mx-auto px-6 pt-14 pb-10">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-card border border-border/80 shadow-sm text-xs font-medium text-muted-foreground mb-5">
              <Sparkles className="w-3.5 h-3.5 text-accent" />
              오늘 활동 학생 <span className="text-foreground font-semibold">{totalKPI.recentlyActive}</span> · 리뷰 공개 대기 <span className="text-orange-600 font-semibold">{totalKPI.totalReveal}건</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-[1.1]">
              안녕하세요, <span className="text-accent">{me.display_name || "말랑쌤"}</span> 👋<br />
              어떤 <span className="text-primary">클래스</span>부터 살펴볼까요?
            </h1>
            <p className="mt-5 text-lg text-muted-foreground max-w-2xl">
              클래스 → 학생 → 과제까지 단계별로 들어가서 관리해요. 위험 신호와 리뷰 공개 대기가 한눈에 보여요.
            </p>
          </motion.div>

          {/* KPI cards */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: GraduationCap, label: "총 클래스", value: classes.length, sub: "운영 중", color: "text-accent" },
              { icon: Users, label: "총 학생", value: totalKPI.totalStudents, sub: `${totalKPI.recentlyActive} 활동`, color: "text-primary" },
              { icon: ClipboardList, label: "진행 중 과제", value: totalKPI.totalOpen, sub: "미완료", color: "text-emerald-600" },
              { icon: AlertTriangle, label: "리뷰 공개 대기", value: totalKPI.totalReveal, sub: "튜터 액션", color: "text-orange-500" },
            ].map((s, i) => (
              <motion.div key={s.label}
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}
                className="rounded-2xl bg-card border border-border/70 p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">{s.label}</span>
                  <s.icon className={cn("w-4 h-4", s.color)} />
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-3xl font-bold tracking-tight tabular-nums">{s.value}</span>
                  <span className={cn("text-xs font-semibold", s.color)}>{s.sub}</span>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Class grid */}
      <section className="max-w-[1400px] mx-auto px-6 pb-16">
        <div className="flex items-end justify-between mb-5">
          <div>
            <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <GraduationCap className="w-6 h-6 text-primary" /> 내 클래스
            </h2>
            <p className="text-sm text-muted-foreground mt-1">카드를 누르면 클래스 학생/과제 관리로 이동해요</p>
          </div>
          <Button size="sm" onClick={onCreateClass} className="rounded-xl gap-1"><Plus className="w-3.5 h-3.5" /> 새 클래스</Button>
        </div>

        {filtered.length === 0 && (
          <div className="rounded-3xl border-2 border-dashed border-border bg-muted/20 p-16 text-center">
            <GraduationCap className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">{query ? "검색 결과가 없어요" : "아직 클래스가 없어요. 새 클래스를 만들어보세요."}</p>
          </div>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((c, i) => {
            const st = classStats(c.id);
            const color = c.color || "#4f46e5";
            return (
              <motion.button key={c.id}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                onClick={() => onOpenClass(c.id)}
                className="text-left rounded-3xl bg-card border border-border/70 overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all group"
              >
                <div className="h-2" style={{ background: `linear-gradient(90deg, ${color}, ${color}aa)` }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{c.category || "Class"}</span>
                      <h3 className="font-bold text-lg mt-0.5 truncate">{c.name}</h3>
                      {c.schedule_time && (
                        <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {c.schedule_time}
                        </p>
                      )}
                    </div>
                    {st.pendingReveal > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-600 shrink-0">
                        리뷰 {st.pendingReveal}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid grid-cols-3 gap-2">
                    <Stat label="학생" value={st.count} color="text-primary" />
                    <Stat label="정답률" value={`${st.accuracy}%`} color="text-emerald-600" />
                    <Stat label="진행중" value={st.totalOpen} color="text-violet-600" />
                  </div>

                  <div className="mt-4 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{st.totalSolved.toLocaleString()} 풀이 누적</span>
                    <span className="font-semibold text-primary inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                      관리하기 <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="rounded-xl bg-muted/40 px-3 py-2">
      <div className={cn("text-base font-bold tabular-nums", color)}>{value}</div>
      <div className="text-[10px] text-muted-foreground mt-0.5">{label}</div>
    </div>
  );
}

// ============================================================
// Subcomponent: Class Detail
// ============================================================
function ClassDetailView({
  klass, studentIds, studentMap, studentStats, classStats, onBack, onOpenStudent, onAssign,
  assignmentsByStudent, onReload, query,
}: {
  klass: ClassRow;
  studentIds: string[];
  studentMap: Record<string, Profile>;
  studentStats: (id: string) => ReturnType<typeof makeStatStub>;
  classStats: ReturnType<typeof makeClassStatStub>;
  onBack: () => void;
  onOpenStudent: (id: string) => void;
  onAssign: () => void;
  assignmentsByStudent: Record<string, Assignment[]>;
  onReload: () => void | Promise<void>;
  query: string;
}) {
  const color = klass.color || "#4f46e5";
  const [busyStudent, setBusyStudent] = useState<string | null>(null);

  const studentRows = studentIds
    .map(id => studentMap[id])
    .filter(Boolean)
    .filter(s => !query || (s.display_name || s.email).toLowerCase().includes(query.toLowerCase()));

  // Grade all of a student's assignments in this class
  const handleGradeStudent = async (studentId: string) => {
    setBusyStudent(studentId + ":grade");
    try {
      const studentAssignments = (assignmentsByStudent[studentId] || []).filter(a => a.class_id === klass.id);
      if (studentAssignments.length === 0) { toast.info("이 클래스에 배포된 과제가 없어요"); return; }
      const ids = studentAssignments.map(a => a.id);
      const { data: probs } = await supabase
        .from("homework_problems")
        .select("assignment_id, problem_uid")
        .in("assignment_id", ids);
      if (!probs?.length) { toast.info("채점할 문제가 없어요"); return; }

      const { loadQuestionBank } = await import("@/lib/question-bank");
      const [eng, math] = await Promise.all([loadQuestionBank("english"), loadQuestionBank("math")]);
      const qMap: Record<string, { answer: string }> = {};
      [...eng, ...math].forEach((q: any) => { qMap[q.uid || q.id] = { answer: q.answer }; });

      const uids = Array.from(new Set(probs.map(p => p.problem_uid)));
      const { data: stRows } = await supabase
        .from("question_statuses")
        .select("question_id, student_answer, original_answer")
        .eq("student_id", studentId)
        .in("question_id", uids);
      const stMap: Record<string, { student_answer: string | null; original_answer: string | null }> = {};
      (stRows || []).forEach(r => { stMap[r.question_id] = { student_answer: r.student_answer, original_answer: r.original_answer }; });

      let graded = 0;
      for (const uid of uids) {
        const q = qMap[uid]; const s = stMap[uid];
        if (!q || !s) continue;
        const originalAns = s.original_answer || s.student_answer;
        const finalAns = s.student_answer;
        let newStatus: string;
        if (originalAns === q.answer) {
          newStatus = finalAns === q.answer ? "correct" : "confused";
        } else {
          newStatus = "wrong";
        }
        await supabase.from("question_statuses")
          .update({ status: newStatus })
          .eq("student_id", studentId)
          .eq("question_id", uid);
        graded++;
      }
      await onReload();
      toast.success(`채점 완료 (${graded}문제)`);
    } catch (e: any) {
      toast.error("채점 중 오류: " + (e?.message || "알 수 없음"));
    } finally {
      setBusyStudent(null);
    }
  };

  const handleReleaseStudent = async (studentId: string) => {
    setBusyStudent(studentId + ":release");
    try {
      const studentAssignments = (assignmentsByStudent[studentId] || []).filter(a => a.class_id === klass.id);
      const ids = studentAssignments.map(a => a.id);
      if (ids.length === 0) { toast.info("배포된 과제가 없어요"); return; }
      const { error } = await supabase
        .from("homework_assignments")
        .update({ explanations_released: true })
        .in("id", ids);
      if (error) throw error;
      await onReload();
      toast.success(`해설 공개 (${ids.length}건)`);
    } catch (e: any) {
      toast.error("해설 공개 실패: " + (e?.message || ""));
    } finally {
      setBusyStudent(null);
    }
  };


  return (
    <>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${color}10, transparent 60%)` }} />
        <div className="relative max-w-[1400px] mx-auto px-6 pt-10 pb-8">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1 -ml-2 mb-4">
            <ArrowLeft className="w-4 h-4" /> 모든 클래스
          </Button>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full" style={{ background: `${color}20`, color }}>
                {klass.category || "Class"}
              </span>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight mt-3">{klass.name}</h1>
              {klass.description && <p className="text-muted-foreground mt-2 max-w-2xl">{klass.description}</p>}
              <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-muted-foreground">
                {klass.schedule_time && <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {klass.schedule_time}</span>}
                {klass.start_date && <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> {klass.start_date} ~ {klass.end_date || "—"}</span>}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" className="rounded-xl gap-1"><Plus className="w-3.5 h-3.5" /> 학생 추가</Button>
              <Button onClick={onAssign} className="rounded-xl gap-1"><Send className="w-3.5 h-3.5" /> 과제 배포</Button>
            </div>
          </div>

          {/* Class KPI */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="학생" value={classStats.count} color="text-primary" />
            <Stat label="평균 정답률" value={`${classStats.accuracy}%`} color="text-emerald-600" />
            <Stat label="진행중 과제" value={classStats.totalOpen} color="text-violet-600" />
            <Stat label="리뷰 공개 대기" value={classStats.pendingReveal} color="text-orange-500" />
          </div>
        </div>
      </section>

      {/* Students */}
      <section className="max-w-[1400px] mx-auto px-6 pb-16">
        <div className="flex items-end justify-between mb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" /> 학생 ({studentRows.length})
            </h2>
            <p className="text-xs text-muted-foreground mt-1">학생을 누르면 개인 과제 목록을 볼 수 있어요</p>
          </div>
          <Button size="sm" variant="ghost" className="gap-1"><Filter className="w-3.5 h-3.5" /> 정렬</Button>
        </div>

        {studentRows.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-border bg-muted/20 p-16 text-center">
            <Users className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
            <p className="text-muted-foreground">아직 등록된 학생이 없어요.</p>
          </div>
        ) : (
          <div className="rounded-3xl bg-card border border-border/70 overflow-hidden shadow-sm">
            <div className="grid grid-cols-[1.5fr_1fr_1fr_1fr_auto_auto] gap-4 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/60 bg-muted/30">
              <span>학생</span><span>최근 활동</span><span>정답률</span><span>진행중 / 리뷰</span><span className="text-center">일괄 작업</span><span></span>
            </div>
            {studentRows.map((s) => {
              const st = studentStats(s.user_id);
              const isGrading = busyStudent === s.user_id + ":grade";
              const isReleasing = busyStudent === s.user_id + ":release";
              return (
                <div key={s.user_id}
                  onClick={() => onOpenStudent(s.user_id)}
                  className="cursor-pointer w-full text-left grid grid-cols-[1.5fr_1fr_1fr_1fr_auto_auto] gap-4 px-5 py-4 items-center border-b border-border/40 last:border-0 hover:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-muted grid place-items-center text-xl shrink-0">{emojiFor(s.user_id)}</div>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{s.display_name || s.email.split("@")[0]}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{s.email}</div>
                    </div>
                  </div>
                  <div className="text-sm">
                    <div className="text-foreground">{timeAgo(st.last)}</div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">{st.solved} 풀이</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 rounded-full bg-muted overflow-hidden">
                      <div className={cn("h-full", st.accuracy >= 80 ? "bg-emerald-500" : st.accuracy >= 65 ? "bg-amber-500" : "bg-red-500")} style={{ width: `${st.accuracy}%` }} />
                    </div>
                    <span className="text-sm tabular-nums">{st.accuracy}%</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {st.open > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-violet-50 text-violet-600">{st.open} 진행</span>}
                    {st.pendingReveal > 0 && <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-600">{st.pendingReveal} 대기</span>}
                    {st.open === 0 && st.pendingReveal === 0 && <span className="text-[11px] text-muted-foreground">—</span>}
                  </div>
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <Button
                      size="sm" variant="outline"
                      disabled={isGrading || isReleasing}
                      onClick={(e) => { e.stopPropagation(); handleGradeStudent(s.user_id); }}
                      className="h-8 rounded-lg text-xs gap-1 border-amber-300 text-amber-700 hover:bg-amber-50"
                    >
                      {isGrading ? <Loader2 className="w-3 h-3 animate-spin" /> : "📝"} 채점
                    </Button>
                    <Button
                      size="sm"
                      disabled={isGrading || isReleasing}
                      onClick={(e) => { e.stopPropagation(); handleReleaseStudent(s.user_id); }}
                      className="h-8 rounded-lg text-xs gap-1"
                    >
                      {isReleasing ? <Loader2 className="w-3 h-3 animate-spin" /> : "📖"} 해설 공개
                    </Button>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

// stat type helpers
function makeStatStub() { return { solved: 0, correct: 0, accuracy: 0, last: null as string | null, open: 0, pendingReveal: 0 }; }
function makeClassStatStub() { return { count: 0, totalSolved: 0, accuracy: 0, totalOpen: 0, pendingReveal: 0 }; }

// ============================================================
// Subcomponent: Student Detail
// ============================================================
function StudentDetailView({
  student, klass, assignments, stats, onBack, onReload, onAssign,
}: {
  student: Profile;
  klass: ClassRow;
  assignments: Assignment[];
  stats: ReturnType<typeof makeStatStub>;
  onBack: () => void;
  onReload: () => void;
  onAssign: () => void;
}) {
  const color = klass.color || "#4f46e5";
  const [releasing, setReleasing] = useState<string | null>(null);

  async function releaseExplanations(a: Assignment) {
    setReleasing(a.id);
    const { error } = await supabase
      .from("homework_assignments")
      .update({ explanations_released: true })
      .eq("id", a.id);
    setReleasing(null);
    if (error) { toast.error("공개 실패: " + error.message); return; }
    toast.success("해설을 공개했어요");
    onReload();
  }

  const byStatus = {
    pending: assignments.filter(a => a.status === "pending"),
    inProgress: assignments.filter(a => a.status === "in_progress" || a.status === "blind_review_ready"),
    awaitingReveal: assignments.filter(a => a.status === "blind_review_complete" && !a.explanations_released),
    complete: assignments.filter(a => a.status === "complete" || a.explanations_released),
  };

  return (
    <section className="relative">
      <div className="absolute inset-0 h-64" style={{ background: `linear-gradient(135deg, ${color}10, transparent 60%)` }} />
      <div className="relative max-w-[1400px] mx-auto px-6 pt-10 pb-16">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1 -ml-2 mb-4">
          <ArrowLeft className="w-4 h-4" /> {klass.name}
        </Button>

        {/* Profile header */}
        <div className="rounded-3xl bg-card border border-border/70 p-6 shadow-sm flex flex-col lg:flex-row gap-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-3xl bg-muted grid place-items-center text-4xl shrink-0">{emojiFor(student.user_id)}</div>
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight">{student.display_name || student.email.split("@")[0]}</h1>
              <p className="text-sm text-muted-foreground truncate">{student.email}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted">{student.plan === "self_study" ? "자습" : "관리형"}</span>
                <span className="text-[11px] text-muted-foreground">최근 활동 {timeAgo(stats.last)}</span>
              </div>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3 lg:border-l lg:border-border/60 lg:pl-6">
            <Stat label="총 풀이" value={stats.solved} color="text-primary" />
            <Stat label="정답률" value={`${stats.accuracy}%`} color="text-emerald-600" />
            <Stat label="진행중" value={stats.open} color="text-violet-600" />
            <Stat label="공개 대기" value={stats.pendingReveal} color="text-orange-500" />
          </div>

          <div className="flex lg:flex-col gap-2 lg:border-l lg:border-border/60 lg:pl-6">
            <Button onClick={onAssign} className="rounded-xl gap-1 flex-1"><Plus className="w-3.5 h-3.5" /> 과제 배포</Button>
            <Button variant="outline" className="rounded-xl gap-1 flex-1"><FileText className="w-3.5 h-3.5" /> 노트</Button>
          </div>
        </div>

        {/* Homework groups */}
        <div className="mt-8 grid lg:grid-cols-2 gap-6">
          <HomeworkColumn
            title="공개 대기"
            icon={<Eye className="w-4 h-4 text-orange-500" />}
            items={byStatus.awaitingReveal}
            empty="공개 대기 중인 과제가 없어요"
            actionLabel="해설 공개"
            onAction={releaseExplanations}
            actionLoadingId={releasing}
            actionVariant="primary"
          />
          <HomeworkColumn
            title="진행 중"
            icon={<ClipboardList className="w-4 h-4 text-violet-600" />}
            items={[...byStatus.pending, ...byStatus.inProgress]}
            empty="진행 중인 과제가 없어요"
          />
          <HomeworkColumn
            title="완료"
            icon={<CheckCircle2 className="w-4 h-4 text-emerald-500" />}
            items={byStatus.complete}
            empty="완료된 과제가 아직 없어요"
            compact
          />
          <div className="rounded-3xl bg-card border border-border/70 p-5 shadow-sm">
            <h3 className="font-bold flex items-center gap-2 mb-4"><BarChart3 className="w-4 h-4 text-primary" /> 활동 요약</h3>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">총 과제</span>
                <span className="font-bold tabular-nums">{assignments.length}건</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">완료율</span>
                <span className="font-bold tabular-nums">
                  {assignments.length ? Math.round((byStatus.complete.length / assignments.length) * 100) : 0}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">평균 정답률</span>
                <span className="font-bold tabular-nums">{stats.accuracy}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden mt-2">
                <div className="h-full bg-gradient-to-r from-primary to-accent" style={{ width: `${assignments.length ? (byStatus.complete.length / assignments.length) * 100 : 0}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HomeworkColumn({
  title, icon, items, empty, actionLabel, onAction, actionLoadingId, actionVariant, compact,
}: {
  title: string;
  icon: React.ReactNode;
  items: Assignment[];
  empty: string;
  actionLabel?: string;
  onAction?: (a: Assignment) => void;
  actionLoadingId?: string | null;
  actionVariant?: "primary" | "outline";
  compact?: boolean;
}) {
  return (
    <div className="rounded-3xl bg-card border border-border/70 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold flex items-center gap-2">{icon} {title}</h3>
        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-muted-foreground tabular-nums">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8 text-center">{empty}</p>
      ) : (
        <div className="space-y-2">
          {items.map(a => (
            <div key={a.id} className={cn("rounded-2xl border border-border/40 p-3 hover:bg-muted/30 transition-colors", compact && "py-2")}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{a.note || "과제"}</p>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-muted-foreground">
                    <span>{timeAgo(a.created_at)}</span>
                    <span className="px-1.5 py-0.5 rounded bg-muted">{statusLabel(a)}</span>
                    {a.due_date && <span className="inline-flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" /> ~{new Date(a.due_date).toLocaleDateString()}</span>}
                  </div>
                </div>
                {actionLabel && onAction && (
                  <Button
                    size="sm"
                    variant={actionVariant === "primary" ? "default" : "outline"}
                    onClick={() => onAction(a)}
                    disabled={actionLoadingId === a.id}
                    className="rounded-xl h-8 text-xs shrink-0"
                  >
                    {actionLoadingId === a.id ? <Loader2 className="w-3 h-3 animate-spin" /> : actionLabel}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function statusLabel(a: Assignment): string {
  if (a.explanations_released) return "해설 공개됨";
  switch (a.status) {
    case "pending": return "대기";
    case "in_progress": return "풀이 중";
    case "blind_review_ready": return "리뷰 준비";
    case "blind_review_complete": return "리뷰 완료";
    case "complete": return "완료";
    default: return a.status;
  }
}

// ============================================================
// CreateClassDialog
// ============================================================
const CLASS_COLORS = ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#14b8a6"];
const CATEGORIES = ["SAT", "ACT", "AP", "Other"];

function CreateClassDialog({
  open, onClose, tutorId, students, onCreated,
}: {
  open: boolean;
  onClose: () => void;
  tutorId: string;
  students: Profile[];
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("SAT");
  const [color, setColor] = useState(CLASS_COLORS[0]);
  const [scheduleTime, setScheduleTime] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [description, setDescription] = useState("");
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setName(""); setCategory("SAT"); setColor(CLASS_COLORS[0]);
      setScheduleTime(""); setStartDate(""); setEndDate("");
      setDescription(""); setSelectedStudents([]); setStudentSearch("");
    }
  }, [open]);

  const filteredStudents = students.filter(s =>
    !studentSearch || (s.display_name || s.email).toLowerCase().includes(studentSearch.toLowerCase())
  );

  async function submit() {
    if (!name.trim()) { toast.error("클래스 이름을 입력해주세요"); return; }
    setSubmitting(true);
    try {
      const { data: newClass, error } = await supabase.from("classes").insert({
        name: name.trim(),
        description: description.trim() || null,
        tutor_id: tutorId,
        category,
        color,
        schedule_time: scheduleTime || null,
        start_date: startDate || null,
        end_date: endDate || null,
      } as any).select().single();
      if (error || !newClass) throw error;

      if (selectedStudents.length > 0) {
        const members = selectedStudents.map(sid => ({ class_id: (newClass as any).id, student_id: sid }));
        const { error: mErr } = await supabase.from("class_members").insert(members);
        if (mErr) throw mErr;
      }
      toast.success("클래스를 생성했어요");
      onCreated();
    } catch (e: any) {
      toast.error("생성 실패: " + (e?.message || ""));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-primary" /> 새 클래스 만들기
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-2">
          <div className="space-y-2">
            <Label>클래스 이름 *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: SAT 정규반 A" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>카테고리</Label>
              <div className="flex gap-1.5 flex-wrap">
                {CATEGORIES.map(c => (
                  <button key={c} type="button" onClick={() => setCategory(c)}
                    className={cn("px-3 py-1.5 rounded-xl text-sm font-semibold transition",
                      category === c ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70")}
                  >{c}</button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>색상</Label>
              <div className="flex gap-1.5 flex-wrap">
                {CLASS_COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setColor(c)}
                    className={cn("w-8 h-8 rounded-xl border-2 transition",
                      color === c ? "border-foreground scale-110" : "border-transparent")}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>시작일</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>종료일</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>스케줄 (선택)</Label>
            <Input value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} placeholder="예: 화/목 19:00-21:00" />
          </div>

          <div className="space-y-2">
            <Label>설명 (선택)</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="클래스 목표 / 메모" />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>학생 추가 <span className="text-muted-foreground text-xs">({selectedStudents.length}명 선택)</span></Label>
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="검색"
                className="h-8 w-40 text-xs"
              />
            </div>
            <div className="max-h-48 overflow-auto rounded-xl border border-border/60 p-1">
              {filteredStudents.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground py-6">학생이 없어요</p>
              ) : filteredStudents.map(s => {
                const sel = selectedStudents.includes(s.user_id);
                return (
                  <button key={s.user_id} type="button"
                    onClick={() => setSelectedStudents(p => sel ? p.filter(x => x !== s.user_id) : [...p, s.user_id])}
                    className={cn("w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition",
                      sel ? "bg-primary/10" : "hover:bg-muted/50")}
                  >
                    <div className={cn("w-5 h-5 rounded border-2 grid place-items-center shrink-0",
                      sel ? "bg-primary border-primary text-primary-foreground" : "border-border")}>
                      {sel && <CheckCircle2 className="w-3 h-3" />}
                    </div>
                    <div className="text-xl">{emojiFor(s.user_id)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{s.display_name || s.email.split("@")[0]}</div>
                      <div className="text-[11px] text-muted-foreground truncate">{s.email}</div>
                    </div>
                    {!s.approved && <span className="text-[10px] px-1.5 py-0.5 rounded bg-orange-50 text-orange-600">미승인</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>취소</Button>
          <Button onClick={submit} disabled={submitting || !name.trim()} className="gap-2">
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />} 클래스 생성
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
