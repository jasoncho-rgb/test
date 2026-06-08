import { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type BankQuestion, parseBankQuestions } from "@/data/questionBankTypes";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  LogOut, CheckCircle, XCircle, Users, Plus, FolderOpen,
  UserPlus, ChevronLeft, ChevronDown, ChevronUp, BookOpen,
  ClipboardList, ChevronRight, Calendar, FileText, Search, Filter,
  Pencil, Trash2, BookMarked, PlayCircle, Sparkles, Calculator,
  GraduationCap, Globe, Beaker, Award, Shield, ShieldCheck, ShieldOff
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import type { Profile } from "@/hooks/useProfile";
import StudentQuestionBank from "@/components/student/StudentQuestionBank";
import StudentProgressSubsets from "@/components/student/StudentProgressSubsets";
import StudentSurveyDisplay from "@/components/StudentSurveyDisplay";
import AdminQuestionBank from "@/components/AdminQuestionBank";
import AdminMathBank from "@/components/AdminMathBank";
import AdminPastExamBank from "@/components/AdminPastExamBank";
import ClassHomeworkAssigner from "@/components/ClassHomeworkAssigner";
import StudentGoodnotesManager from "@/components/StudentGoodnotesManager";
import VocabBankView from "@/components/VocabBankView";
import LecturesView from "@/components/LecturesView";
import ConsultingView from "@/components/ConsultingView";
import CurriculumPlaceholderView from "@/components/CurriculumPlaceholderView";
import AdminProfileDialog from "@/components/AdminProfileDialog";
import { ENG_BASICS_TABS, TOEFL_TABS, ACT_TABS, AP_TABS } from "@/data/extraCurricula";

/* ── Types ─────────────────────────────────────────── */
interface ClassData {
  id: string; name: string; description: string | null;
  tutor_id: string; created_at: string;
  start_date: string | null; end_date: string | null;
  schedule_time: string | null; max_students: number | null;
  color: string | null;
}

const CLASS_COLORS = [
  "#4f46e5", "#0ea5e9", "#10b981", "#f59e0b",
  "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6",
];
interface ClassMember {
  id: string; class_id: string; student_id: string; joined_at: string;
}
interface ClassLog {
  id: string; class_id: string; session_date: string; session_number: number | null;
  content: string | null; homework_assigned: string | null;
  next_plan: string | null; notes: string | null;
}
interface HomeworkAssignment {
  id: string; student_id: string; class_id: string | null;
  due_date: string | null; status: string; note: string | null;
  blind_review: boolean; explanations_released: boolean; created_at: string;
}

interface HomeworkProblemStatus {
  assignment_id: string;
  problem_uid: string;
  status: string | null;
  confidence_level: number | null;
  review_note: string | null;
}

type Section = "admins" | "students" | "classes" | "homework" | "eng_basics" | "toefl" | "act" | "sat" | "ap" | "vocab" | "lectures" | "consulting";
type SatSubset = "eng" | "math" | "past_cb11" | "past_23" | "past_24" | "past_25" | "past_26";
const SAT_SUBSETS: { key: SatSubset; label: string }[] = [
  { key: "eng", label: "Eng" },
  { key: "math", label: "Math" },
  { key: "past_cb11", label: "CB 기출 11셋" },
  { key: "past_23", label: "23년 기출" },
  { key: "past_24", label: "24년 기출" },
  { key: "past_25", label: "25년 기출" },
  { key: "past_26", label: "26년 기출" },
];
type YearlySheet = "23년 기출" | "24년 기출" | "25년 기출" | "26년 기출";
const YEARLY_SHEETS: YearlySheet[] = ["23년 기출", "24년 기출", "25년 기출", "26년 기출"];
type SubView = "list" | "detail" | "create" | "editClass" | "studentDetail" | "classLog" | "createLog" | "classStudentDetail" | "assignHomework";

/* ── Sidebar Nav Item ──────────────────────────────── */
function NavItem({ icon: Icon, label, active, count, onClick }: {
  icon: React.ElementType; label: string; active: boolean; count?: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-left transition-all duration-200 font-body text-sm
        ${active
          ? "bg-primary/10 text-primary font-semibold toss-shadow-sm"
          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}
    >
      <Icon className="w-5 h-5 shrink-0" />
      <span className="flex-1">{label}</span>
      {count !== undefined && count > 0 && (
        <span className="text-[10px] font-bold bg-primary text-primary-foreground px-2 py-0.5 rounded-full min-w-[20px] text-center">{count}</span>
      )}
    </button>
  );
}

/* ── Summary Card ──────────────────────────────────── */
function SummaryCard({ icon: Icon, label, value, color, onClick }: {
  icon: React.ElementType; label: string; value: number | string; color: string;
  onClick?: () => void;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp onClick={onClick} className={`stat-card flex items-center gap-4 text-left ${onClick ? "cursor-pointer" : ""}`}>
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-2xl font-display font-bold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground font-body">{label}</p>
      </div>
    </Comp>
  );
}

/* ── Main Component ────────────────────────────────── */
export default function TutorDashboard({ onLogout, profile }: { onLogout: () => void; profile?: Profile | null }) {
  const isMasterAdmin = (profile?.email || "").toLowerCase() === "mallang@mallangprep.com";
  const [adminProfile, setAdminProfile] = useState<any>(profile);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  useEffect(() => { setAdminProfile(profile); }, [profile]);
  const refetchAdminProfile = async () => {
    if (!profile?.user_id) return;
    const { data } = await supabase.from("profiles").select("*").eq("user_id", profile.user_id).maybeSingle();
    if (data) setAdminProfile(data);
  };
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [classes, setClasses] = useState<ClassData[]>([]);
  const [classMembers, setClassMembers] = useState<ClassMember[]>([]);
  const [allClassMembers, setAllClassMembers] = useState<ClassMember[]>([]);
  const [classLogs, setClassLogs] = useState<ClassLog[]>([]);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [homework, setHomework] = useState<HomeworkAssignment[]>([]);
  const [hwProblems, setHwProblems] = useState<HomeworkProblemStatus[]>([]);

  const [section, setSection] = useState<Section>("students");
  const [subView, setSubView] = useState<SubView>("list");
  const [homeworkSubTab, setHomeworkSubTab] = useState("all");
  const [selectedClass, setSelectedClass] = useState<ClassData | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Profile | null>(null);

  const [newClassName, setNewClassName] = useState("");
  const [newClassDesc, setNewClassDesc] = useState("");
  const [newClassStartDate, setNewClassStartDate] = useState("");
  const [newClassEndDate, setNewClassEndDate] = useState("");
  const [newClassScheduleTime, setNewClassScheduleTime] = useState("");
  const [newClassMaxStudents, setNewClassMaxStudents] = useState(10);
  const [newClassSelectedStudents, setNewClassSelectedStudents] = useState<string[]>([]);
  const [newClassColor, setNewClassColor] = useState(CLASS_COLORS[0]);
  const [newClassStudentSearch, setNewClassStudentSearch] = useState("");
  const [newClassCategory, setNewClassCategory] = useState<"영어 기초" | "TOEFL Junior" | "SAT" | "ACT" | "AP">("SAT");
  const [newClassDays, setNewClassDays] = useState<number[]>([]);
  const [newClassStartTime, setNewClassStartTime] = useState("");
  const [newClassEndTime, setNewClassEndTime] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [classSearchQuery, setClassSearchQuery] = useState("");
  const [pendingExpanded, setPendingExpanded] = useState(true);
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [calendarFilter, setCalendarFilter] = useState<Set<string>>(new Set());
  const [studentDetailTab, setStudentDetailTab] = useState<"homework" | "progress" | "survey" | "goodnotes">("homework");
  const [classDetailTab, setClassDetailTab] = useState<"students" | "homework" | "logs">("students");

  // Edit class form
  const [editClassCategory, setEditClassCategory] = useState<"영어 기초" | "TOEFL Junior" | "SAT" | "ACT" | "AP">("SAT");
  const [editClassName, setEditClassName] = useState("");
  const [editClassDesc, setEditClassDesc] = useState("");
  const [editClassStartDate, setEditClassStartDate] = useState("");
  const [editClassEndDate, setEditClassEndDate] = useState("");
  const [editClassDays, setEditClassDays] = useState<number[]>([]);
  const [editClassStartTime, setEditClassStartTime] = useState("");
  const [editClassEndTime, setEditClassEndTime] = useState("");
  const [editClassMaxStudents, setEditClassMaxStudents] = useState(10);
  const [editClassColor, setEditClassColor] = useState(CLASS_COLORS[0]);
  const [editClassZoomLink, setEditClassZoomLink] = useState("");

  const [logDate, setLogDate] = useState(new Date().toISOString().split("T")[0]);
  const [logContent, setLogContent] = useState("");
  const [logHomework, setLogHomework] = useState("");
  const [logNextPlan, setLogNextPlan] = useState("");
  const [logNotes, setLogNotes] = useState("");

  const [loading, setLoading] = useState(true);
  const [tutorId, setTutorId] = useState<string | null>(null);
  const [questionMap, setQuestionMap] = useState<Record<string, BankQuestion>>({});
  const [expandedHwSession, setExpandedHwSession] = useState<string | null>(null);
  const [activeYearlySheet, setActiveYearlySheet] = useState<YearlySheet>("23년 기출");
  const [activeSatSubset, setActiveSatSubset] = useState<SatSubset>("eng");
  const [activeClassHomeworkSection, setActiveClassHomeworkSection] = useState<"eng" | "math" | "past">("eng");
  const [expandedCompletedHomeworkSections, setExpandedCompletedHomeworkSections] = useState<Record<string, boolean>>({});

  /* ── Data fetching ────────────────────────────────── */
  useEffect(() => {
    async function init() {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) setTutorId(session.user.id);
      await Promise.all([fetchStudents(), fetchClasses(), fetchHomework(), fetchAdmins()]);
      // Load question bank for readable labels
      try {
        const res = await fetch("/questionBank.json");
        const data = parseBankQuestions(await res.json());
        const map: Record<string, BankQuestion> = {};
        for (const q of data) map[q.id] = q;
        setQuestionMap(map);
      } catch (e) { console.error("Failed to load question bank", e); }
      setLoading(false);
    }
    init();
  }, []);

  const fetchStudents = async () => {
    const { data } = await supabase.from("profiles").select("*").eq("role", "student").order("created_at", { ascending: false });
    if (data) setStudents(data as Profile[]);
  };

  const fetchAdmins = async () => {
    const { data } = await supabase.from("profiles").select("*").eq("role", "tutor").order("created_at", { ascending: false });
    if (data) setAdmins(data as Profile[]);
  };

  const promoteToAdmin = async (userId: string) => {
    const { error } = await supabase.rpc("admin_set_user_role", { _target_user_id: userId, _role: "tutor", _approved: true });
    if (error) { toast.error(error.message); return; }
    toast.success("관리자로 승격되었습니다");
    await Promise.all([fetchStudents(), fetchAdmins()]);
  };

  const demoteToStudent = async (userId: string) => {
    if (!confirm("이 관리자를 학생으로 변경하시겠습니까?")) return;
    const { error } = await supabase.rpc("admin_set_user_role", { _target_user_id: userId, _role: "student", _approved: true });
    if (error) { toast.error(error.message); return; }
    toast.success("학생으로 변경되었습니다");
    await Promise.all([fetchStudents(), fetchAdmins()]);
  };

  const fetchClasses = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const { data } = await supabase.from("classes").select("*").eq("tutor_id", session.user.id).order("created_at", { ascending: false });
    if (data) setClasses(data as ClassData[]);
    // Also fetch all memberships across this tutor's classes
    const classIds = (data || []).map((c: any) => c.id);
    if (classIds.length > 0) {
      const { data: members } = await supabase.from("class_members").select("*").in("class_id", classIds);
      if (members) setAllClassMembers(members as ClassMember[]);
    } else {
      setAllClassMembers([]);
    }
  };

  const fetchClassMembers = async (classId: string) => {
    const { data } = await supabase.from("class_members").select("*").eq("class_id", classId);
    if (data) setClassMembers(data as ClassMember[]);
  };

  const fetchClassLogs = async (classId: string) => {
    const { data } = await supabase.from("class_logs").select("*").eq("class_id", classId).order("session_date", { ascending: false });
    if (data) setClassLogs(data as ClassLog[]);
  };

  const fetchHomework = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const [hwRes] = await Promise.all([
      supabase.from("homework_assignments").select("*").eq("assigned_by", session.user.id).order("created_at", { ascending: false }),
    ]);
    if (hwRes.data) setHomework(hwRes.data as HomeworkAssignment[]);

    // Fetch question statuses for all problems across all assignments
    if (hwRes.data && hwRes.data.length > 0) {
      const assignmentIds = hwRes.data.map((h: any) => h.id);
      const { data: probs } = await supabase.from("homework_problems").select("assignment_id, problem_uid").in("assignment_id", assignmentIds);

      if (probs && probs.length > 0) {
        // Get all student_ids from homework
        const studentIds = [...new Set(hwRes.data.map((h: any) => h.student_id))];
        const problemUids = [...new Set(probs.map((p: any) => p.problem_uid))];

        const { data: qStatuses } = await supabase
          .from("question_statuses")
          .select("question_id, student_id, status, updated_at, confidence_level, review_note")
          .in("student_id", studentIds)
          .in("question_id", problemUids);

        const statusMap = new Map<string, { status: string; updated_at: string; confidence_level: number | null; review_note: string | null }>();
        if (qStatuses) {
          for (const qs of qStatuses as any[]) {
            statusMap.set(`${qs.student_id}:${qs.question_id}`, { status: qs.status, updated_at: qs.updated_at, confidence_level: qs.confidence_level ?? null, review_note: qs.review_note ?? null });
          }
        }

        // Build per-assignment problem statuses
        const problemStatuses: HomeworkProblemStatus[] = [];
        for (const hw of hwRes.data as HomeworkAssignment[]) {
          const hwProbs = probs.filter((p: any) => p.assignment_id === hw.id);
          for (const p of hwProbs) {
            const entry = statusMap.get(`${hw.student_id}:${p.problem_uid}`);
            // Only count status if it was updated after the assignment was created
            const isRelevant = entry && new Date(entry.updated_at) >= new Date(hw.created_at);
            problemStatuses.push({
              assignment_id: hw.id,
              problem_uid: p.problem_uid,
              status: isRelevant ? entry.status : null,
              confidence_level: isRelevant ? entry.confidence_level : null,
              review_note: isRelevant ? entry.review_note : null,
            });
          }
        }
        setHwProblems(problemStatuses);
      }
    }
  };

  /* ── Computed ──────────────────────────────────────── */
  const pending = useMemo(() => students.filter(s => !s.approved), [students]);
  const approved = useMemo(() => students.filter(s => s.approved), [students]);
  const pendingHomework = useMemo(() => homework.filter(h => h.status === "pending"), [homework]);

  const classMemberIds = useMemo(() => classMembers.map(m => m.student_id), [classMembers]);
  const membersInClass = useMemo(() => approved.filter(s => classMemberIds.includes(s.user_id)), [approved, classMemberIds]);
  const membersNotInClass = useMemo(() => approved.filter(s => !classMemberIds.includes(s.user_id)), [approved, classMemberIds]);

  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase();
    return students.filter(s =>
      (s.display_name?.toLowerCase().includes(q)) || s.email.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const getHomeworkProblemLabel = useCallback((uid: string) => {
    if (uid.startsWith("past:")) {
      const [, sheet, testIdx, moduleNum, questionNum] = uid.split(":");
      return `${sheet} T${testIdx} M${moduleNum} Q${questionNum}`;
    }

    const q = questionMap[uid];
    if (!q) return uid.slice(-8);

    if (q.subject === "math") {
      const prefix = q.fileTitle === "Foundation" ? "F" : q.fileTitle === "Medium" ? "M" : "A";
      return `${prefix}_${q.topic}_Q${q.questionNumber}`;
    }

    return `${q.questionType}${q.difficulty} #${q.questionNumber}`;
  }, [questionMap]);

  const getHomeworkSessionFlags = useCallback((sessionHws: HomeworkAssignment[]) => {
    const isGraded = sessionHws.some(hw => {
      const probs = hwProblems.filter(p => p.assignment_id === hw.id);
      return probs.some(p => p.status === "correct" || p.status === "wrong" || p.status === "confused");
    });

    const allReleased = sessionHws.every(hw => hw.explanations_released);

    return {
      isGraded,
      allReleased,
      isCompleted: isGraded && allReleased,
    };
  }, [hwProblems]);

  const classHomeworkSections = useMemo(() => {
    if (!selectedClass) return [];

    const classHw = homework.filter(hw => hw.class_id === selectedClass.id);
    const sessionMap = new Map<string, HomeworkAssignment[]>();

    for (const hw of classHw) {
      const createdMin = hw.created_at.slice(0, 16);
      const key = `${hw.due_date || "no-due"}_${createdMin}`;
      if (!sessionMap.has(key)) sessionMap.set(key, []);
      sessionMap.get(key)!.push(hw);
    }

    const grouped: Record<"eng" | "math" | "past", Array<{
      sessionKey: string;
      sessionHws: HomeworkAssignment[];
      firstHw: HomeworkAssignment;
      problemUids: string[];
    }>> = {
      eng: [],
      math: [],
      past: [],
    };

    Array.from(sessionMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .forEach(([sessionKey, sessionHws]) => {
        const firstHw = sessionHws[0];
        const problemUids = hwProblems
          .filter(p => p.assignment_id === firstHw.id)
          .map(p => p.problem_uid);

        const bucket = problemUids.some(uid => uid.startsWith("past:"))
          ? "past"
          : problemUids.some(uid => questionMap[uid]?.subject === "math")
            ? "math"
            : "eng";

        grouped[bucket].push({ sessionKey, sessionHws, firstHw, problemUids });
      });

    return [
      { key: "eng" as const, label: "Eng", icon: BookOpen, emptyMessage: "배정된 Eng 숙제가 없습니다.", sessions: grouped.eng },
      { key: "math" as const, label: "Math", icon: Calculator, emptyMessage: "배정된 Math 숙제가 없습니다.", sessions: grouped.math },
      { key: "past" as const, label: "기출", icon: FileText, emptyMessage: "배정된 기출 숙제가 없습니다.", sessions: grouped.past },
    ];
  }, [selectedClass, homework, hwProblems, questionMap]);

  // Find classes for a student
  const getStudentClasses = useCallback((userId: string) => {
    const memberClassIds = allClassMembers.filter(m => m.student_id === userId).map(m => m.class_id);
    return classes.filter(c => memberClassIds.includes(c.id));
  }, [allClassMembers, classes]);

  /* ── Actions ───────────────────────────────────────── */
  const toggleApproval = async (userId: string, approved: boolean) => {
    await supabase.from("profiles").update({ approved }).eq("user_id", userId);
    fetchStudents();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    onLogout();
  };

  const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const DAY_BTN = ["M", "T", "W", "T", "F", "S", "S"];
  const formatSchedule = (days: number[], start: string, end: string) => {
    const sorted = [...days].sort((a, b) => a - b);
    const dayStr = sorted.map(i => DAY_LABELS[i]).join("/");
    const timeStr = start && end ? `${start} ~ ${end}` : start || end;
    return [dayStr, timeStr].filter(Boolean).join(" ");
  };
  const parseSchedule = (s: string | null | undefined): { days: number[]; start: string; end: string } => {
    if (!s) return { days: [], start: "", end: "" };
    const timeMatch = s.match(/(\d{2}:\d{2})\s*~\s*(\d{2}:\d{2})/);
    const start = timeMatch ? timeMatch[1] : "";
    const end = timeMatch ? timeMatch[2] : "";
    const dayPart = (timeMatch ? s.slice(0, timeMatch.index).trim() : s).trim();
    const tokens = dayPart.split(/[\/,\s]+/).filter(Boolean);
    const days: number[] = [];
    tokens.forEach(tok => {
      const idx = DAY_LABELS.findIndex(d => d.toLowerCase() === tok.toLowerCase());
      if (idx >= 0 && !days.includes(idx)) days.push(idx);
    });
    return { days, start, end };
  };

  const snapTo10Min = (val: string) => {
    if (!/^\d{2}:\d{2}$/.test(val)) return val;
    const [h, m] = val.split(":").map(Number);
    const snapped = Math.round(m / 10) * 10;
    const finalH = snapped === 60 ? (h + 1) % 24 : h;
    const finalM = snapped === 60 ? 0 : snapped;
    return `${String(finalH).padStart(2, "0")}:${String(finalM).padStart(2, "0")}`;
  };

  const validateForm = (vals: { name: string; startDate: string; endDate: string; days: number[]; startTime: string; endTime: string; maxStudents: number }) => {
    if (!vals.name.trim()) return "클래스명을 입력해 주세요.";
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRe.test(vals.startDate)) return "시작일을 YYYY-MM-DD 형식으로 입력해 주세요.";
    if (!dateRe.test(vals.endDate)) return "종료일을 YYYY-MM-DD 형식으로 입력해 주세요.";
    const start = new Date(vals.startDate);
    const end = new Date(vals.endDate);
    if (isNaN(start.getTime())) return "시작일이 올바르지 않습니다.";
    if (isNaN(end.getTime())) return "종료일이 올바르지 않습니다.";
    if (end < start) return "종료일은 시작일보다 같거나 이후여야 합니다.";
    if (vals.days.length === 0) return "수업 요일을 선택해 주세요.";
    const timeRe = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRe.test(vals.startTime)) return "시작 시간을 HH:MM 형식으로 입력해 주세요.";
    if (!timeRe.test(vals.endTime)) return "종료 시간을 HH:MM 형식으로 입력해 주세요.";
    const [sh, sm] = vals.startTime.split(":").map(Number);
    const [eh, em] = vals.endTime.split(":").map(Number);
    if (sm % 10 !== 0 || em % 10 !== 0) return "수업 시간은 10분 단위로 입력해 주세요.";
    if (eh * 60 + em <= sh * 60 + sm) return "종료 시간은 시작 시간보다 이후여야 합니다.";
    if (!vals.maxStudents || vals.maxStudents < 1) return "정원은 1명 이상이어야 합니다.";
    return null;
  };

  const validateClassForm = () => validateForm({
    name: newClassName, startDate: newClassStartDate, endDate: newClassEndDate,
    days: newClassDays, startTime: newClassStartTime, endTime: newClassEndTime, maxStudents: newClassMaxStudents,
  });
  const validateEditForm = () => validateForm({
    name: editClassName, startDate: editClassStartDate, endDate: editClassEndDate,
    days: editClassDays, startTime: editClassStartTime, endTime: editClassEndTime, maxStudents: editClassMaxStudents,
  });

  const createClass = async () => {
    if (!tutorId) return;
    const err = validateClassForm();
    if (err) { toast.error(err); return; }
    const insertData: Record<string, unknown> = {
      name: newClassName.trim(),
      description: newClassDesc.trim() || null,
      tutor_id: tutorId,
      start_date: newClassStartDate || null,
      end_date: newClassEndDate || null,
      schedule_time: formatSchedule(newClassDays, newClassStartTime, newClassEndTime) || null,
      max_students: newClassMaxStudents,
      color: newClassColor,
      category: newClassCategory,
    };
    const { data: newClass, error } = await supabase.from("classes").insert(insertData as any).select().single();
    if (error) { console.error("Class create error:", error); return; }

    // Add selected students to class
    if (newClass && newClassSelectedStudents.length > 0) {
      const members = newClassSelectedStudents.map(sid => ({ class_id: (newClass as any).id, student_id: sid }));
      await supabase.from("class_members").insert(members);
    }

    setNewClassName(""); setNewClassDesc("");
    setNewClassStartDate(""); setNewClassEndDate("");
    setNewClassScheduleTime(""); setNewClassMaxStudents(10);
    setNewClassDays([]); setNewClassStartTime(""); setNewClassEndTime("");
    setNewClassSelectedStudents([]); setNewClassColor(CLASS_COLORS[0]);
    setNewClassStudentSearch("");
    setNewClassCategory("SAT");
    await fetchClasses();
    setSubView("list");
  };

  const addStudentToClass = async (studentId: string) => {
    if (!selectedClass) return;
    await supabase.from("class_members").insert({ class_id: selectedClass.id, student_id: studentId });
    fetchClassMembers(selectedClass.id);
  };

  const removeStudentFromClass = async (studentId: string) => {
    if (!selectedClass) return;
    await supabase.from("class_members").delete().eq("class_id", selectedClass.id).eq("student_id", studentId);
    fetchClassMembers(selectedClass.id);
  };

  const openClassDetail = (cls: ClassData) => {
    setSelectedClass(cls);
    fetchClassMembers(cls.id);
    fetchClassLogs(cls.id);
    setSubView("detail");
  };

  const [studentSurveyInfo, setStudentSurveyInfo] = useState<{ grade: string | null; main_goal: string | null }>({ grade: null, main_goal: null });

  const openStudentDetail = (student: Profile) => {
    setSelectedStudent(student);
    setStudentDetailTab("progress");
    setStudentSurveyInfo({ grade: null, main_goal: null });
    setSubView("studentDetail");
    supabase
      .from("student_surveys")
      .select("grade, main_goal")
      .eq("student_id", student.user_id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setStudentSurveyInfo({ grade: data.grade ?? null, main_goal: data.main_goal ?? null });
      });
  };

  const createClassLog = async () => {
    if (!selectedClass || !tutorId) return;
    const nextNum = classLogs.length + 1;
    await supabase.from("class_logs").insert({
      class_id: selectedClass.id, tutor_id: tutorId,
      session_date: logDate, session_number: nextNum,
      content: logContent || null, homework_assigned: logHomework || null,
      next_plan: logNextPlan || null, notes: logNotes || null,
    });
    setLogContent(""); setLogHomework(""); setLogNextPlan(""); setLogNotes("");
    fetchClassLogs(selectedClass.id);
    setSubView("detail");
  };

  const openEditClass = (cls: ClassData) => {
    setEditClassCategory(((cls as any).category as any) || "SAT");
    setEditClassName(cls.name);
    setEditClassDesc(cls.description || "");
    setEditClassStartDate(cls.start_date || "");
    setEditClassEndDate(cls.end_date || "");
    const parsed = parseSchedule(cls.schedule_time);
    setEditClassDays(parsed.days);
    setEditClassStartTime(parsed.start);
    setEditClassEndTime(parsed.end);
    setEditClassMaxStudents(cls.max_students || 10);
    setEditClassColor(cls.color || CLASS_COLORS[0]);
    setEditClassZoomLink((cls as any).zoom_link || "");
    setSubView("editClass");
  };

  const updateClass = async () => {
    if (!selectedClass) return;
    const err = validateEditForm();
    if (err) { toast.error(err); return; }
    const updateData: Record<string, unknown> = {
      name: editClassName.trim(),
      description: editClassDesc.trim() || null,
      start_date: editClassStartDate || null,
      end_date: editClassEndDate || null,
      schedule_time: formatSchedule(editClassDays, editClassStartTime, editClassEndTime) || null,
      max_students: editClassMaxStudents,
      color: editClassColor,
      zoom_link: editClassZoomLink.trim() || null,
      category: editClassCategory,
    };
    await supabase.from("classes").update(updateData as any).eq("id", selectedClass.id);
    const updated = { ...selectedClass, ...updateData } as ClassData;
    setSelectedClass(updated);
    setClasses(prev => prev.map(c => c.id === selectedClass.id ? updated : c));
    setSubView("detail");
  };

  const deleteClass = async (classId: string) => {
    if (!confirm("정말 이 클래스를 삭제하시겠습니까? 관련 수업 로그와 학생 배정도 함께 삭제됩니다.")) return;
    await supabase.from("class_members").delete().eq("class_id", classId);
    await supabase.from("class_logs").delete().eq("class_id", classId);
    await supabase.from("classes").delete().eq("id", classId);
    setClasses(prev => prev.filter(c => c.id !== classId));
    setSelectedClass(null);
    setSubView("list");
  };

  const navigate = (sec: Section) => {
    setSection(sec);
    setSubView("list");
    setSelectedClass(null);
    setSelectedStudent(null);
    setActiveClassHomeworkSection("eng");
  };

  const goBack = () => {
    if (subView === "createLog" || subView === "classLog" || subView === "classStudentDetail" || subView === "assignHomework" || subView === "editClass") setSubView("detail");
    else if (subView === "detail" || subView === "create" || subView === "studentDetail") setSubView("list");
    else navigate("students");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  /* ── Render ────────────────────────────────────────── */
  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside className="w-64 glass-sidebar bg-card/80 backdrop-blur-2xl flex flex-col shrink-0">
        <div className="p-5 flex items-center gap-3 border-b border-border/40">
          <button
            onClick={() => setProfileDialogOpen(true)}
            className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-xl p-1 -m-1 hover:bg-primary/5 transition-colors"
            title="프로필 수정"
          >
            {adminProfile?.avatar_url ? (
              <img src={adminProfile.avatar_url} alt="avatar" className="w-10 h-10 rounded-full object-cover shrink-0" />
            ) : (
              <Mascot mood="happy" size="sm" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-display font-bold text-sm truncate">{adminProfile?.display_name || "말랑 선생님"}</p>
              <p className="text-[11px] text-muted-foreground font-body truncate">{adminProfile?.subject || "관리자"}</p>
            </div>
          </button>
          <button
            onClick={handleLogout}
            title="로그아웃"
            aria-label="로그아웃"
            className="shrink-0 p-2 rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {isMasterAdmin && (
            <NavItem icon={ShieldCheck} label="관리자 관리" active={section === "admins"} onClick={() => navigate("admins")} count={admins.length} />
          )}
          <NavItem icon={Users} label="학생 관리" active={section === "students"} onClick={() => navigate("students")} count={pending.length} />
          <NavItem icon={FolderOpen} label="클래스" active={section === "classes"} onClick={() => navigate("classes")} count={classes.length} />
          <NavItem icon={ClipboardList} label="숙제 관리" active={section === "homework"} onClick={() => navigate("homework")} count={pendingHomework.length} />
          <NavItem icon={GraduationCap} label="영어 기초" active={section === "eng_basics"} onClick={() => navigate("eng_basics")} />
          <NavItem icon={Globe} label="TOEFL" active={section === "toefl"} onClick={() => navigate("toefl")} />
          <NavItem icon={Beaker} label="ACT" active={section === "act"} onClick={() => navigate("act")} />
          <NavItem icon={BookOpen} label="SAT" active={section === "sat"} onClick={() => navigate("sat")} />
          <NavItem icon={Award} label="AP" active={section === "ap"} onClick={() => navigate("ap")} />
          <NavItem icon={BookMarked} label="단어장" active={section === "vocab"} onClick={() => navigate("vocab")} />
          <NavItem icon={PlayCircle} label="인강" active={section === "lectures"} onClick={() => navigate("lectures")} />
          <NavItem icon={Sparkles} label="학습/입시 컨설팅" active={section === "consulting"} onClick={() => navigate("consulting")} />
        </nav>

      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className={`mx-auto p-6 space-y-6 ${(section === "sat" || section === "vocab" || section === "lectures" || section === "eng_basics" || section === "toefl" || section === "act" || section === "ap" || subView === "assignHomework") ? "max-w-7xl" : "max-w-4xl"}`}>
          {/* Back button for sub-views */}
          {subView !== "list" && (
            <button onClick={goBack} className="flex items-center gap-1 text-muted-foreground hover:text-foreground text-sm font-body transition-colors mb-2">
              <ChevronLeft className="w-4 h-4" /> 뒤로
            </button>
          )}

          <AnimatePresence mode="wait">
            {/* ══════════ ADMINS (master only) ══════════ */}
            {section === "admins" && isMasterAdmin && (
              <motion.div key="admins" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
                <div className="flex items-center justify-between">
                  <h1 className="text-2xl font-display font-bold flex items-center gap-2">
                    <ShieldCheck className="w-6 h-6 text-primary" /> 관리자 관리
                  </h1>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                  <SummaryCard icon={ShieldCheck} label="전체 관리자" value={admins.length} color="bg-primary/10 text-primary" />
                  <SummaryCard icon={Users} label="전체 학생" value={approved.length} color="bg-success/10 text-success" />
                  <SummaryCard icon={UserPlus} label="승인 대기" value={pending.length} color="bg-accent/10 text-accent" />
                </div>

                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="이름 또는 이메일 검색..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                    className="pl-10 rounded-xl h-11 font-body" />
                </div>

                {/* Current admins */}
                <div className="space-y-2">
                  <h2 className="font-display font-semibold text-base flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-primary" /> 현재 관리자 ({admins.length})
                  </h2>
                  {admins
                    .filter(a => !searchQuery || a.display_name?.toLowerCase().includes(searchQuery.toLowerCase()) || a.email.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map(a => {
                      const isMaster = a.email.toLowerCase() === "mallang@mallangprep.com";
                      return (
                        <div key={a.id} className="card-game flex items-center justify-between !p-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-display font-semibold">{a.display_name || "이름 없음"}</p>
                              {isMaster && <Badge variant="default" className="text-[10px]">마스터</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground font-body">{a.email}</p>
                          </div>
                          {!isMaster && (
                            <button
                              onClick={() => demoteToStudent(a.user_id)}
                              className="p-2 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
                              title="학생으로 변경"
                            >
                              <ShieldOff className="w-5 h-5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>

                {/* Promote students */}
                <div className="space-y-2">
                  <h2 className="font-display font-semibold text-base flex items-center gap-2">
                    <Shield className="w-4 h-4 text-accent" /> 학생을 관리자로 승격
                  </h2>
                  <p className="text-xs text-muted-foreground font-body">승인된 학생을 클릭하면 관리자로 변경됩니다.</p>
                  {approved
                    .filter(s => !searchQuery || s.display_name?.toLowerCase().includes(searchQuery.toLowerCase()) || s.email.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map(s => (
                      <div key={s.id} className="card-game flex items-center justify-between !p-4">
                        <div>
                          <p className="font-display font-semibold">{s.display_name || "이름 없음"}</p>
                          <p className="text-xs text-muted-foreground font-body">{s.email}</p>
                        </div>
                        <button
                          onClick={() => promoteToAdmin(s.user_id)}
                          className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                          title="관리자로 승격"
                        >
                          <ShieldCheck className="w-5 h-5" />
                        </button>
                      </div>
                    ))}
                  {approved.length === 0 && (
                    <p className="text-sm text-muted-foreground font-body py-4 text-center">승격할 학생이 없습니다.</p>
                  )}
                </div>
              </motion.div>
            )}

            {/* ══════════ STUDENTS ══════════ */}
            {section === "students" && subView === "list" && (() => {
              const q = searchQuery.toLowerCase();
              const cq = classSearchQuery.toLowerCase();
              const matchesStudent = (s: Profile) =>
                !q || s.display_name?.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
              const filteredPending = pending.filter(matchesStudent);
              const filteredApproved = approved.filter(matchesStudent);
              const filteredClasses = classes.filter(c =>
                !cq || c.name.toLowerCase().includes(cq) || (c.description || "").toLowerCase().includes(cq)
              );

              return (
                <motion.div key="students" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-display font-bold">학생 관리</h1>
                  </div>

                  {/* Summary Cards */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <SummaryCard icon={Users} label="전체 학생" value={approved.length} color="bg-primary/10 text-primary" />
                    <SummaryCard icon={UserPlus} label="승인 대기" value={pending.length} color="bg-accent/10 text-accent" />
                    <SummaryCard icon={FolderOpen} label="클래스" value={classes.length} color="bg-success/10 text-success" onClick={() => { setSection("classes"); setSubView("list"); }} />
                    <SummaryCard icon={ClipboardList} label="숙제 대기" value={pendingHomework.length} color="bg-destructive/10 text-destructive" onClick={() => { setSection("homework"); setSubView("list"); }} />
                  </div>

                  {/* Two-panel: Students | Classes */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* ─── LEFT: Students ─── */}
                    <div className="space-y-3">
                      {/* Search */}
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input placeholder="이름 또는 이메일 검색..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                          className="pl-10 rounded-xl h-11 font-body" />
                      </div>

                      {/* Pending — collapsible */}
                      <div className="card-game !p-3 space-y-2">
                        <button
                          onClick={() => setPendingExpanded(v => !v)}
                          className="w-full flex items-center justify-between text-left"
                        >
                          <h2 className="font-display font-semibold text-sm text-accent flex items-center gap-2">
                            <UserPlus className="w-4 h-4" /> 승인 대기 ({filteredPending.length})
                          </h2>
                          {pendingExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </button>
                        {pendingExpanded && (
                          <div className="space-y-2 pt-1">
                            {filteredPending.length === 0 && (
                              <p className="text-xs text-muted-foreground font-body py-2 text-center">대기 중인 학생이 없습니다.</p>
                            )}
                            {filteredPending.map(s => (
                              <div key={s.id} className="rounded-xl border bg-background flex items-center justify-between p-3">
                                <div className="cursor-pointer min-w-0" onClick={() => openStudentDetail(s)}>
                                  <p className="font-display font-semibold truncate">{s.display_name || "이름 없음"}</p>
                                  <p className="text-xs text-muted-foreground font-body truncate">{s.email}</p>
                                </div>
                                <button onClick={() => toggleApproval(s.user_id, true)} className="p-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors shrink-0">
                                  <CheckCircle className="w-5 h-5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Approved */}
                      <div className="space-y-2">
                        <h2 className="font-display font-semibold text-base flex items-center gap-2 px-1">
                          <Users className="w-4 h-4 text-primary" /> 승인된 학생 ({filteredApproved.length})
                        </h2>
                        {filteredApproved.map(s => {
                          const studentClasses = getStudentClasses(s.user_id);
                          return (
                            <button key={s.id} onClick={() => openStudentDetail(s)}
                              className="card-game w-full text-left flex items-center justify-between !p-4 hover:border-primary transition-colors gap-3">
                              <div className="min-w-0 flex-1">
                                <p className="font-display font-semibold truncate">{s.display_name || "이름 없음"}</p>
                                <p className="text-xs text-muted-foreground font-body truncate">{s.email}</p>
                              </div>
                              {studentClasses.length > 0 && (
                                <div className="flex flex-wrap gap-1 justify-end max-w-[45%]">
                                  {studentClasses.map(cls => (
                                    <span key={cls.id}
                                      className="text-[10px] font-body font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
                                      style={{
                                        backgroundColor: (cls.color || "#4f46e5") + "20",
                                        color: cls.color || "#4f46e5",
                                      }}
                                      title={cls.name}
                                    >
                                      {cls.name}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                            </button>
                          );
                        })}
                        {filteredApproved.length === 0 && (
                          <p className="text-sm text-muted-foreground font-body py-4 text-center">검색 결과가 없습니다.</p>
                        )}
                      </div>
                    </div>

                    {/* ─── RIGHT: Classes ─── */}
                    <div className="space-y-3">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input placeholder="클래스 검색..." value={classSearchQuery} onChange={e => setClassSearchQuery(e.target.value)}
                          className="pl-10 rounded-xl h-11 font-body" />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-1">
                          <h2 className="font-display font-semibold text-base flex items-center gap-2">
                            <FolderOpen className="w-4 h-4 text-primary" /> 클래스 ({filteredClasses.length})
                          </h2>
                          <GameButton variant="primary" size="sm" onClick={() => { setSection("classes"); setSubView("create"); }}>
                            <Plus className="w-4 h-4 inline mr-1" /> 새 클래스
                          </GameButton>
                        </div>
                        {filteredClasses.map(cls => {
                          const memberCount = allClassMembers.filter(m => m.class_id === cls.id).length;
                          return (
                            <button key={cls.id} onClick={() => openClassDetail(cls)}
                              className="card-game w-full text-left !p-4 flex items-center gap-3 hover:border-primary transition-colors">
                              <div className="w-3 self-stretch min-h-[40px] rounded-full shrink-0" style={{ backgroundColor: cls.color || "#4f46e5" }} />
                              <div className="flex-1 min-w-0">
                                <p className="font-display font-bold truncate">{cls.name}</p>
                                {cls.description && <p className="text-xs text-muted-foreground font-body mt-0.5 truncate">{cls.description}</p>}
                                <p className="text-xs text-muted-foreground font-body mt-0.5">👥 {memberCount}명{cls.schedule_time ? ` · 🕐 ${cls.schedule_time}` : ""}</p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                            </button>
                          );
                        })}
                        {filteredClasses.length === 0 && (
                          <p className="text-sm text-muted-foreground font-body py-4 text-center">
                            {classes.length === 0 ? "아직 클래스가 없어요." : "검색 결과가 없습니다."}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })()}

            {/* ── Student Detail ── */}
            {section === "students" && subView === "studentDetail" && selectedStudent && (
              <motion.div key="studentDetail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div>
                    <h1 className="text-2xl font-display font-bold">{selectedStudent.display_name || "이름 없음"}</h1>
                    <p className="text-sm text-muted-foreground font-body">{selectedStudent.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={selectedStudent.approved ? "default" : "secondary"}>
                      {selectedStudent.approved ? "승인됨" : "대기 중"}
                    </Badge>
                    {!selectedStudent.approved ? (
                      <GameButton variant="primary" size="sm" onClick={() => { toggleApproval(selectedStudent.user_id, true); setSelectedStudent({ ...selectedStudent, approved: true }); }}>
                        <CheckCircle className="w-4 h-4 inline mr-1" /> 승인하기
                      </GameButton>
                    ) : (
                      <GameButton variant="muted" size="sm" onClick={() => { toggleApproval(selectedStudent.user_id, false); setSelectedStudent({ ...selectedStudent, approved: false }); }}>
                        승인 취소
                      </GameButton>
                    )}
                  </div>
                </div>

                {/* Info Cards */}
                {(() => {
                  const studentClasses = getStudentClasses(selectedStudent.user_id);
                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="card-game !p-4">
                        <p className="text-xs text-muted-foreground font-body mb-1">Grade (학년)</p>
                        <p className="font-display font-semibold text-sm">
                          {studentSurveyInfo.grade || <span className="text-muted-foreground">미입력</span>}
                        </p>
                      </div>
                      <div className="card-game !p-4">
                        <p className="text-xs text-muted-foreground font-body mb-1">수강 중인 클래스</p>
                        {studentClasses.length === 0 ? (
                          <p className="font-display font-semibold text-sm text-muted-foreground">없음</p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {studentClasses.map(cls => (
                              <span
                                key={cls.id}
                                className="px-2 py-0.5 rounded-md text-xs font-display font-semibold"
                                style={{ backgroundColor: `${cls.color || "#4f46e5"}20`, color: cls.color || "#4f46e5" }}
                              >
                                {cls.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="card-game !p-4">
                        <p className="text-xs text-muted-foreground font-body mb-1">점수 목표</p>
                        <p className="font-display font-semibold text-sm">
                          {studentSurveyInfo.main_goal || <span className="text-muted-foreground">미입력</span>}
                        </p>
                      </div>
                      <div className="card-game !p-4">
                        <p className="text-xs text-muted-foreground font-body mb-1">구독 플랜</p>
                        <p className="font-display font-semibold text-sm text-primary">Premium</p>
                        <p className="text-xs text-muted-foreground font-body mt-0.5">2026.04.12 ~ 2026.10.12</p>
                      </div>
                    </div>
                  );
                })()}

                {/* Tabs */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setStudentDetailTab("progress")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "progress" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    <BookOpen className="w-4 h-4 inline mr-1.5" />SAT 진도
                  </button>
                  <button
                    onClick={() => setStudentDetailTab("survey")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "survey" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    <FileText className="w-4 h-4 inline mr-1.5" />설문 조사
                  </button>
                  <button
                    onClick={() => setStudentDetailTab("goodnotes")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "goodnotes" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    📒 GoodNotes
                  </button>
                </div>

                {studentDetailTab === "progress" && <StudentProgressSubsets studentId={selectedStudent.user_id} />}
                {studentDetailTab === "survey" && (
                  <StudentSurveyDisplay studentId={selectedStudent.user_id} />
                )}
                {studentDetailTab === "goodnotes" && (
                  <StudentGoodnotesManager studentId={selectedStudent.user_id} />
                )}
              </motion.div>
            )}

            {/* ══════════ CLASSES ══════════ */}
            {section === "classes" && subView === "list" && (() => {
              const year = calendarMonth.getFullYear();
              const month = calendarMonth.getMonth();
              const firstDay = new Date(year, month, 1).getDay(); // 0=Sun
              const daysInMonth = new Date(year, month + 1, 0).getDate();
              const cells: (number | null)[] = Array(firstDay).fill(null);
              for (let d = 1; d <= daysInMonth; d++) cells.push(d);
              while (cells.length % 7 !== 0) cells.push(null);

              const visibleClasses = calendarFilter.size === 0
                ? classes
                : classes.filter(cls => calendarFilter.has(cls.id));

              const getClassesForDay = (day: number) => {
                const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                return visibleClasses.filter(cls => {
                  if (!cls.start_date || !cls.end_date) return false;
                  return dateStr >= cls.start_date && dateStr <= cls.end_date;
                });
              };

              const toggleClassFilter = (classId: string) => {
                setCalendarFilter(prev => {
                  const next = new Set(prev);
                  if (next.has(classId)) {
                    next.delete(classId);
                  } else {
                    next.add(classId);
                  }
                  return next;
                });
              };

              const monthNames = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월"];
              const dayNames = ["일", "월", "화", "수", "목", "금", "토"];

              return (
                <motion.div key="classList" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-display font-bold">클래스</h1>
                    <GameButton variant="primary" size="sm" onClick={() => setSubView("create")}>
                      <Plus className="w-4 h-4 inline mr-1" /> 새 클래스
                    </GameButton>
                  </div>

                  {classes.length === 0 && (
                    <div className="text-center py-12">
                      <Mascot mood="thinking" size="sm" message="아직 클래스가 없어요!" />
                    </div>
                  )}

                  {/* Calendar View */}
                  {classes.length > 0 && (
                    <div className="card-game !p-4 space-y-4">
                      {/* Month navigation */}
                      <div className="flex items-center justify-between">
                        <button onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                          className="p-2 rounded-lg hover:bg-muted transition-colors">
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <h2 className="font-display font-bold text-lg">{year}년 {monthNames[month]}</h2>
                        <button onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                          className="p-2 rounded-lg hover:bg-muted transition-colors">
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </div>

                      {/* Day headers */}
                      <div className="grid grid-cols-7 gap-1">
                        {dayNames.map(d => (
                          <div key={d} className="text-center text-xs font-display font-semibold text-muted-foreground py-1">{d}</div>
                        ))}

                        {/* Day cells */}
                        {cells.map((day, idx) => {
                          const dayClasses = day ? getClassesForDay(day) : [];
                          const isToday = day && year === new Date().getFullYear() && month === new Date().getMonth() && day === new Date().getDate();
                          return (
                            <div key={idx} className={`min-h-[72px] rounded-lg border p-1 text-xs transition-colors ${
                              day ? "border-border bg-card hover:bg-muted/50" : "border-transparent"
                            } ${isToday ? "ring-2 ring-primary/40" : ""}`}>
                              {day && (
                                <>
                                  <span className={`font-body block mb-0.5 ${isToday ? "font-bold text-primary" : "text-muted-foreground"}`}>{day}</span>
                                  <div className="space-y-0.5">
                                    {dayClasses.map(cls => (
                                      <button key={cls.id} onClick={() => openClassDetail(cls)}
                                        className="w-full text-left px-1 py-0.5 rounded text-[10px] font-body font-medium truncate hover:opacity-80 transition-opacity"
                                        style={{ backgroundColor: (cls.color || "#4f46e5") + "20", color: cls.color || "#4f46e5" }}>
                                        {cls.name}
                                      </button>
                                    ))}
                                  </div>
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Filter Legend */}
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border">
                        <div className="flex items-center gap-1 text-xs text-muted-foreground font-body mr-1">
                          <Filter className="w-3.5 h-3.5" /> 필터:
                        </div>
                        <button
                          onClick={() => setCalendarFilter(new Set())}
                          className={`px-2 py-1 rounded-full text-xs font-body transition-all ${
                            calendarFilter.size === 0
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          전체
                        </button>
                        {classes.map(cls => {
                          const isActive = calendarFilter.has(cls.id);
                          return (
                            <button key={cls.id} onClick={() => toggleClassFilter(cls.id)}
                              className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-body transition-all ${
                                isActive
                                  ? "font-semibold ring-2 ring-offset-1"
                                  : calendarFilter.size > 0
                                  ? "opacity-40 hover:opacity-70"
                                  : "hover:opacity-80"
                              }`}
                              style={{
                                backgroundColor: (cls.color || "#4f46e5") + (isActive ? "30" : "15"),
                                color: cls.color || "#4f46e5",
                                ...(isActive ? { ringColor: cls.color || "#4f46e5" } : {}),
                              }}
                            >
                              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cls.color || "#4f46e5" }} />
                              {cls.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Class list */}
                  {(calendarFilter.size === 0 ? classes : classes.filter(c => calendarFilter.has(c.id))).map((cls, i) => (
                    <motion.button key={cls.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                      onClick={() => openClassDetail(cls)}
                      className="card-game w-full text-left !p-4 flex items-center gap-3 hover:border-primary transition-colors">
                      <div className="w-3 h-full min-h-[40px] rounded-full shrink-0" style={{ backgroundColor: cls.color || "#4f46e5" }} />
                      <div className="flex-1 min-w-0">
                        <p className="font-display font-bold">{cls.name}</p>
                        {cls.description && <p className="text-xs text-muted-foreground font-body mt-0.5 truncate">{cls.description}</p>}
                        {cls.schedule_time && <p className="text-xs text-muted-foreground font-body mt-0.5">🕐 {cls.schedule_time}</p>}
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                    </motion.button>
                  ))}
                </motion.div>
              );
            })()}

            {/* ── Create Class ── */}
            {section === "classes" && subView === "create" && (
              <motion.div key="createClass" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-5 max-w-3xl">
                <h1 className="text-2xl font-display font-bold">새 클래스 만들기</h1>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">분류 <span className="text-destructive">*</span></label>
                  <div className="flex gap-2 flex-wrap">
                    {(["영어 기초", "TOEFL Junior", "SAT", "ACT", "AP"] as const).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewClassCategory(cat)}
                        className={`px-4 h-10 rounded-xl text-sm font-display font-semibold border-2 transition-all ${
                          newClassCategory === cat
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card text-foreground border-border hover:border-primary/50"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Class name + Capacity row */}
                <div className="grid grid-cols-[1fr_auto] gap-4 items-end">
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">클래스명 <span className="text-destructive">*</span></label>
                    <Input placeholder="예) SAT 기초 for 10학년" value={newClassName} onChange={e => setNewClassName(e.target.value)} className="rounded-xl h-12 font-body" />
                  </div>
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">정원 <span className="text-destructive">*</span></label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNewClassMaxStudents(n => Math.max(1, n - 1))}
                        className="w-10 h-12 rounded-xl border-2 border-border bg-card hover:border-primary/50 font-display font-bold text-lg"
                      >−</button>
                      <Input type="number" min={1} max={50} value={newClassMaxStudents} onChange={e => setNewClassMaxStudents(Number(e.target.value))} className="rounded-xl h-12 font-body w-16 text-center" />
                      <button
                        type="button"
                        onClick={() => setNewClassMaxStudents(n => Math.min(50, n + 1))}
                        className="w-10 h-12 rounded-xl border-2 border-border bg-card hover:border-primary/50 font-display font-bold text-lg"
                      >+</button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">설명</label>
                  <Input placeholder="예) SAT 를 처음 시작하는 10학년 학생들을 위한 기초 수업" value={newClassDesc} onChange={e => setNewClassDesc(e.target.value)} className="rounded-xl h-12 font-body" />
                </div>

                {/* Period */}
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">기간 <span className="text-destructive">*</span></label>
                  <div className="flex items-center gap-2 max-w-md">
                    <Input type="text" placeholder="YYYY-MM-DD" value={newClassStartDate} onChange={e => setNewClassStartDate(e.target.value)} className="rounded-xl h-12 font-body flex-1" />
                    <span className="text-lg font-display font-semibold text-muted-foreground">~</span>
                    <Input type="text" placeholder="YYYY-MM-DD" value={newClassEndDate} onChange={e => setNewClassEndDate(e.target.value)} className="rounded-xl h-12 font-body flex-1" />
                  </div>
                </div>

                {/* Days of week + Schedule Time row */}
                <div className="grid grid-cols-[auto_1fr] gap-6 items-end">
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">요일 <span className="text-destructive">*</span></label>
                    <div className="flex gap-2">
                      {["M", "T", "W", "T", "F", "S", "S"].map((label, idx) => {
                        const selected = newClassDays.includes(idx);
                        const isSat = idx === 5;
                        const isSun = idx === 6;
                        const colorClass = selected
                          ? isSat ? "bg-blue-500 text-white border-blue-500"
                          : isSun ? "bg-red-500 text-white border-red-500"
                          : "bg-primary text-primary-foreground border-primary"
                          : isSat ? "bg-card text-blue-500 border-blue-300 hover:border-blue-500"
                          : isSun ? "bg-card text-red-500 border-red-300 hover:border-red-500"
                          : "bg-card text-foreground border-border hover:border-primary/50";
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setNewClassDays(prev => prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx])}
                            className={`w-10 h-10 rounded-full border-2 text-sm font-display font-bold transition-all ${colorClass}`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">수업 시간 (KST, 24시간, 10분 단위) <span className="text-destructive">*</span></label>
                    <div className="flex items-center gap-2">
                      <Input type="time" step={600} value={newClassStartTime} onChange={e => setNewClassStartTime(snapTo10Min(e.target.value))} className="rounded-xl h-12 font-body flex-1" />
                      <span className="text-lg font-display font-semibold text-muted-foreground">~</span>
                      <Input type="time" step={600} value={newClassEndTime} onChange={e => setNewClassEndTime(snapTo10Min(e.target.value))} className="rounded-xl h-12 font-body flex-1" />
                    </div>
                  </div>
                </div>

                {/* Color */}
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">클래스 색상</label>
                  <div className="flex gap-2">
                    {CLASS_COLORS.map(c => (
                      <button key={c} type="button" onClick={() => setNewClassColor(c)}
                        className={`w-8 h-8 rounded-full transition-all ${newClassColor === c ? "ring-2 ring-offset-2 ring-primary scale-110" : "hover:scale-105"}`}
                        style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">학생 배정</label>
                  {approved.length === 0 ? (
                    <p className="text-sm text-muted-foreground font-body">승인된 학생이 없습니다.</p>
                  ) : (
                    <>
                      <Input
                        placeholder="이름 또는 이메일로 검색"
                        value={newClassStudentSearch}
                        onChange={e => setNewClassStudentSearch(e.target.value)}
                        className="rounded-xl h-10 font-body mb-2"
                      />
                      <div className="space-y-2 max-h-60 overflow-y-auto border border-border rounded-xl p-3">
                        {(() => {
                          const q = newClassStudentSearch.trim().toLowerCase();
                          const filtered = approved.filter(s => {
                            if (!q) return true;
                            return (
                              (s.display_name || "").toLowerCase().includes(q) ||
                              (s.email || "").toLowerCase().includes(q)
                            );
                          });
                          const sorted = [...filtered].sort((a, b) => {
                            const aSel = newClassSelectedStudents.includes(a.user_id) ? 0 : 1;
                            const bSel = newClassSelectedStudents.includes(b.user_id) ? 0 : 1;
                            return aSel - bSel;
                          });
                          if (sorted.length === 0) {
                            return <p className="text-sm text-muted-foreground font-body py-2 text-center">검색 결과가 없습니다.</p>;
                          }
                          return sorted.map(s => {
                            const isSelected = newClassSelectedStudents.includes(s.user_id);
                            return (
                              <button
                                key={s.user_id}
                                type="button"
                                onClick={() => setNewClassSelectedStudents(prev =>
                                  isSelected ? prev.filter(id => id !== s.user_id) : [...prev, s.user_id]
                                )}
                                className={`w-full flex items-center gap-3 p-2.5 rounded-lg text-left transition-all text-sm font-body ${
                                  isSelected ? "bg-primary/10 border border-primary/30" : "hover:bg-muted border border-transparent"
                                }`}
                              >
                                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${
                                  isSelected ? "bg-primary border-primary" : "border-border"
                                }`}>
                                  {isSelected && <CheckCircle className="w-3.5 h-3.5 text-primary-foreground" />}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-display font-semibold truncate">{s.display_name || "이름 없음"}</p>
                                  <p className="text-xs text-muted-foreground truncate">{s.email}</p>
                                </div>
                              </button>
                            );
                          });
                        })()}
                      </div>
                    </>
                  )}
                  {newClassSelectedStudents.length > 0 && (
                    <p className="text-xs text-primary font-body mt-1.5">{newClassSelectedStudents.length}명 선택됨</p>
                  )}
                </div>

                {validateClassForm() && (
                  <p className="text-xs text-destructive font-body">{validateClassForm()}</p>
                )}
                <GameButton variant="primary" size="lg" fullWidth onClick={createClass}>
                  클래스 생성
                </GameButton>
              </motion.div>
            )}

            {/* ── Class Detail ── */}
            {section === "classes" && subView === "detail" && selectedClass && (
              <motion.div key="classDetail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <div className="relative group">
                        <div className="w-5 h-5 rounded-full shrink-0 cursor-pointer ring-2 ring-transparent group-hover:ring-primary/40 transition-all"
                          style={{ backgroundColor: selectedClass.color || "#4f46e5" }} />
                        <div className="absolute left-0 top-7 hidden group-hover:flex gap-1 bg-card border border-border rounded-lg p-2 shadow-lg z-20">
                          {CLASS_COLORS.map(c => (
                            <button key={c} onClick={async () => {
                              await supabase.from("classes").update({ color: c } as any).eq("id", selectedClass.id);
                              setSelectedClass({ ...selectedClass, color: c });
                              setClasses(prev => prev.map(cl => cl.id === selectedClass.id ? { ...cl, color: c } : cl));
                            }}
                              className={`w-6 h-6 rounded-full transition-all hover:scale-110 ${(selectedClass.color || "#4f46e5") === c ? "ring-2 ring-offset-1 ring-primary" : ""}`}
                              style={{ backgroundColor: c }} />
                          ))}
                        </div>
                      </div>
                      <h1 className="text-2xl font-display font-bold">{selectedClass.name}</h1>
                    </div>
                    {selectedClass.description && <p className="text-sm text-muted-foreground font-body">{selectedClass.description}</p>}
                    <div className="flex flex-wrap gap-3 mt-2">
                      {selectedClass.start_date && selectedClass.end_date && (
                        <span className="text-xs bg-muted px-2.5 py-1 rounded-full font-body">
                          📅 {selectedClass.start_date} ~ {selectedClass.end_date}
                        </span>
                      )}
                      {selectedClass.schedule_time && (
                        <span className="text-xs bg-muted px-2.5 py-1 rounded-full font-body">
                          🕐 {selectedClass.schedule_time}
                        </span>
                      )}
                      {selectedClass.max_students && (
                        <span className="text-xs bg-muted px-2.5 py-1 rounded-full font-body">
                          👥 정원 {membersInClass.length}/{selectedClass.max_students}명
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => openEditClass(selectedClass)}
                      className="p-2 rounded-xl bg-muted hover:bg-muted/80 text-muted-foreground hover:text-foreground transition-colors" title="수정">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => deleteClass(selectedClass.id)}
                      className="p-2 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors" title="삭제">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-1 bg-muted p-1 rounded-xl">
                  {([
                    { key: "students" as const, label: "학생", icon: Users },
                    { key: "homework" as const, label: "숙제", icon: ClipboardList },
                    { key: "logs" as const, label: "수업 로그", icon: FileText },
                  ]).map(tab => (
                    <button
                      key={tab.key}
                      onClick={() => setClassDetailTab(tab.key)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm font-body transition-all ${
                        classDetailTab === tab.key
                          ? "bg-background text-foreground font-semibold shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <tab.icon className="w-4 h-4" />
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Tab: Students */}
                {classDetailTab === "students" && (
                  <div className="space-y-4">
                    <div className="space-y-3">
                      <h2 className="font-display font-semibold text-base flex items-center gap-2">
                        <Users className="w-4 h-4 text-primary" /> 클래스 학생 ({membersInClass.length})
                      </h2>
                      {membersInClass.length === 0 && (
                        <p className="text-sm text-muted-foreground font-body py-3 text-center">아직 학생이 없습니다.</p>
                      )}
                      {membersInClass.map(s => (
                        <div key={s.id} className="card-game flex items-center justify-between !p-3">
                          <button
                            onClick={() => { setSelectedStudent(s); setSubView("classStudentDetail"); }}
                            className="flex-1 text-left hover:opacity-80 transition-opacity"
                          >
                            <p className="font-display font-semibold text-sm">{s.display_name || "이름 없음"}</p>
                            <p className="text-xs text-muted-foreground font-body">{s.email}</p>
                          </button>
                          <div className="flex items-center gap-2">
                            <button onClick={() => { setSelectedStudent(s); setSubView("classStudentDetail"); }}
                              className="text-xs text-primary font-body hover:underline">상세</button>
                            <button onClick={() => removeStudentFromClass(s.user_id)} className="text-xs text-muted-foreground hover:text-destructive font-body">
                              제외
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {membersNotInClass.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="font-display font-semibold text-sm flex items-center gap-2 text-muted-foreground">
                          <UserPlus className="w-4 h-4" /> 추가 가능한 학생
                        </h3>
                        {membersNotInClass.map(s => (
                          <div key={s.id} className="card-game flex items-center justify-between !p-3 opacity-70">
                            <div>
                              <p className="font-display font-semibold text-sm">{s.display_name || "이름 없음"}</p>
                              <p className="text-xs text-muted-foreground font-body">{s.email}</p>
                            </div>
                            <button onClick={() => addStudentToClass(s.user_id)} className="p-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors">
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Homework */}
                {classDetailTab === "homework" && (
                  <div className="space-y-4">
                    {membersInClass.length > 0 && (
                      <GameButton variant="primary" size="sm" onClick={() => setSubView("assignHomework")}>
                        <ClipboardList className="w-4 h-4 inline mr-1" /> 숙제 배정하기
                      </GameButton>
                    )}

                    {classHomeworkSections.every(section => section.sessions.length === 0) ? (
                      <p className="text-sm text-muted-foreground font-body py-6 text-center">배정된 숙제가 없습니다.</p>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                          {classHomeworkSections.map(section => {
                            const SectionIcon = section.icon;
                            const active = activeClassHomeworkSection === section.key;

                            return (
                              <button
                                key={section.key}
                                onClick={() => {
                                  setActiveClassHomeworkSection(section.key);
                                  setExpandedHwSession(null);
                                }}
                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-body font-semibold transition-all ${
                                  active
                                    ? "bg-primary text-primary-foreground"
                                    : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                                }`}
                              >
                                <SectionIcon className="w-4 h-4" />
                                <span>{section.label}</span>
                                <span className={`text-xs ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>{section.sessions.length}</span>
                              </button>
                            );
                          })}
                        </div>

                        {classHomeworkSections
                          .filter(section => section.key === activeClassHomeworkSection)
                          .map(section => {
                            const activeSessions = section.sessions.filter(({ sessionHws }) => !getHomeworkSessionFlags(sessionHws).isCompleted);
                            const completedSessions = section.sessions.filter(({ sessionHws }) => getHomeworkSessionFlags(sessionHws).isCompleted);
                            const completedFolderOpen = expandedCompletedHomeworkSections[section.key] ?? false;

                            return (
                            <section key={section.key} className="space-y-3">
                              {section.sessions.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm text-muted-foreground font-body">
                                  {section.emptyMessage}
                                </div>
                              ) : (
                                <div className="space-y-4">
                                  <div className="space-y-3">
                                    <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-muted/20 px-4 py-3">
                                      <div>
                                        <p className="text-sm font-display font-semibold">진행 중인 숙제</p>
                                        <p className="text-xs text-muted-foreground font-body">현재 진행 중이거나 아직 공개/채점이 끝나지 않은 숙제</p>
                                      </div>
                                      <Badge variant="secondary" className="text-xs">{activeSessions.length}</Badge>
                                    </div>

                                    {activeSessions.length === 0 ? (
                                      <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm text-muted-foreground font-body">
                                        진행 중인 숙제가 없습니다.
                                      </div>
                                    ) : (
                                      activeSessions.map(({ sessionKey, sessionHws, firstHw, problemUids }) => {
                            const formatDueDate = (d: string | null) => {
                              if (!d) return "마감 없음";
                              const date = new Date(d);
                              return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
                            };

                            const isExpanded = expandedHwSession === sessionKey;
                            const totalStudents = sessionHws.length;
                            const completedStudents = sessionHws.filter(h => h.status === "completed").length;
                            const isOverdue = firstHw.due_date && new Date(firstHw.due_date).getTime() < Date.now() && completedStudents < totalStudents;
                            const createdDate = new Date(firstHw.created_at);
                            const sessionLabel = `${createdDate.getMonth() + 1}/${createdDate.getDate()} 배정`;

                            return (
                              <div key={sessionKey} className="card-game !p-0 overflow-hidden">
                                {/* Session Header */}
                                <button
                                  onClick={() => setExpandedHwSession(isExpanded ? null : sessionKey)}
                                  className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
                                >
                                  <div className="flex items-start justify-between">
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center gap-2 mb-1">
                                        <p className="font-display font-semibold text-sm">{sessionLabel} · {problemUids.length}문항</p>
                                        {completedStudents === totalStudents && (
                                          <Badge className="bg-success/10 text-success text-xs">전원 완료</Badge>
                                        )}
                                        {isOverdue && completedStudents < totalStudents && (
                                          <Badge variant="destructive" className="text-xs">기한 초과</Badge>
                                        )}
                                      </div>
                                      <p className="text-xs text-muted-foreground font-body">
                                        마감: {formatDueDate(firstHw.due_date)} · 완료 {completedStudents}/{totalStudents}명
                                      </p>
                                      {firstHw.note && <p className="text-xs text-muted-foreground font-body mt-1">📝 {firstHw.note}</p>}
                                    </div>
                                    <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                                  </div>
                                  {/* Problem labels */}
                                  <div className="flex flex-wrap gap-1.5 mt-2">
                                    {problemUids.map(uid => {
                                      const q = questionMap[uid];
                                      const diffColor = uid.startsWith("past:")
                                        ? "bg-primary/10 text-primary"
                                        : q?.difficulty === "E" ? "bg-success/15 text-success" :
                                          q?.difficulty === "H" ? "bg-destructive/15 text-destructive" :
                                          "bg-amber-500/15 text-amber-600";
                                      return (
                                        <span key={uid} className={`text-xs px-2 py-0.5 rounded-full font-body font-medium ${diffColor}`}>
                                          {getHomeworkProblemLabel(uid)}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </button>

                                {/* Expanded: per-student progress */}
                                {isExpanded && (
                                  <div className="border-t border-border divide-y divide-border">
                                    {sessionHws.map(hw => {
                                      const student = students.find(s => s.user_id === hw.student_id);
                                      const problems = hwProblems.filter(p => p.assignment_id === hw.id);
                                      const totalProblems = problems.length;
                                      const solvedProblems = problems.filter(p => p.status && p.status !== "unattempted").length;
                                      const reviewedProblems = problems.filter(p => p.status === "reviewed").length;
                                      const correctProblems = problems.filter(p => p.status === "correct").length;
                                      const wrongProblems = problems.filter(p => p.status === "wrong").length;
                                      const solvePct = totalProblems > 0 ? Math.round((solvedProblems / totalProblems) * 100) : 0;
                                      const reviewPct = totalProblems > 0 ? Math.round((reviewedProblems / totalProblems) * 100) : 0;
                                      const isCompleted = hw.status === "completed";

                                      return (
                                        <div key={hw.id} className={`p-4 space-y-2 ${isCompleted ? "opacity-60" : ""}`}>
                                          <div className="flex items-center justify-between">
                                            <p className="font-display font-semibold text-sm">{student?.display_name || "학생"}</p>
                                            <Badge variant={isCompleted ? "default" : "secondary"} className={isCompleted ? "bg-success text-white text-xs" : "text-xs"}>
                                              {isCompleted ? "✅ 완료" : "진행중"}
                                            </Badge>
                                          </div>
                                          {totalProblems > 0 && (
                                            <div className="space-y-1.5">
                                              <div>
                                                <div className="flex justify-between text-[10px] font-body text-muted-foreground mb-0.5">
                                                  <span>풀이 진행</span>
                                                  <span>{solvedProblems}/{totalProblems} ({solvePct}%)</span>
                                                </div>
                                                <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden flex">
                                                  {correctProblems > 0 && <div className="bg-success h-1.5 transition-all" style={{ width: `${(correctProblems / totalProblems) * 100}%` }} />}
                                                  {wrongProblems > 0 && <div className="bg-destructive h-1.5 transition-all" style={{ width: `${(wrongProblems / totalProblems) * 100}%` }} />}
                                                </div>
                                              </div>
                                              {hw.blind_review && (
                                                <div>
                                                  <div className="flex justify-between text-[10px] font-body text-muted-foreground mb-0.5">
                                                    <span>블라인드 리뷰</span>
                                                    <span>{reviewedProblems}/{totalProblems} ({reviewPct}%)</span>
                                                  </div>
                                                  <div className="w-full bg-muted rounded-full h-1.5">
                                                    <div className="bg-primary h-1.5 rounded-full transition-all" style={{ width: `${reviewPct}%` }} />
                                                  </div>
                                                </div>
                                              )}
                                            </div>
                                          )}
                                          {/* Per-student problem chips with readable labels */}
                                          <div className="flex flex-wrap gap-1">
                                            {problems.map(p => {
                                              const st = p.status || "unattempted";
                                              const colors: Record<string, string> = {
                                                correct: "bg-cell-correct/20 text-primary",
                                                wrong: "bg-cell-wrong/20 text-destructive",
                                                reviewed: "bg-cell-reviewed/20 text-violet-700",
                                                assigned: "bg-cell-assigned/20 text-amber-700",
                                                explained: "bg-cell-explained/20 text-success",
                                                confused: "bg-cell-confused/20 text-orange-700",
                                                unattempted: "bg-muted text-muted-foreground",
                                              };
                                              return (
                                                <span key={p.problem_uid} className={`text-[10px] px-1.5 py-0.5 rounded font-body font-medium ${colors[st] || colors.unattempted}`}>
                                                  {getHomeworkProblemLabel(p.problem_uid)}
                                                </span>
                                              );
                                            })}
                                          </div>
                                          {/* Blind review confidence & notes */}
                                          {(() => {
                                            const reviewedProbs = problems.filter(p => p.confidence_level !== null);
                                            if (reviewedProbs.length === 0) return null;
                                            const confidenceLabels: Record<number, string> = {
                                              1: "✅ 정답 확신 + 설명 가능",
                                              2: "🤔 정답 확신, 이유 모름",
                                              3: "😐 불확실, 소거법",
                                              4: "😵 모르고 랜덤 선택",
                                            };
                                            return (
                                              <div className="mt-2 space-y-1.5">
                                                <p className="text-[10px] font-display font-semibold text-muted-foreground">블라인드 리뷰 상세</p>
                                                <div className="space-y-1">
                                                  {reviewedProbs.map(p => (
                                                    <div key={`br-${p.problem_uid}`} className="flex items-start gap-2 text-[10px] font-body bg-muted/30 rounded px-2 py-1">
                                                      <span className="font-semibold text-foreground shrink-0 w-20">{getHomeworkProblemLabel(p.problem_uid)}</span>
                                                      <span className="text-muted-foreground">{confidenceLabels[p.confidence_level!] || `Level ${p.confidence_level}`}</span>
                                                      {p.review_note && <span className="text-primary ml-auto italic">"{p.review_note}"</span>}
                                                    </div>
                                                  ))}
                                                </div>
                                              </div>
                                            );
                                          })()}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Wrong Answer Statistics */}
                                {(() => {
                                  // Check if session is graded
                                  const isGraded = sessionHws.some(hw => {
                                    const probs = hwProblems.filter(p => p.assignment_id === hw.id);
                                    return probs.some(p => p.status === "correct" || p.status === "wrong" || p.status === "confused");
                                  });
                                  if (!isGraded) return null;

                                  // Build per-student wrong question map
                                  const studentWrongMap = new Map<string, string[]>(); // studentId -> wrongUids
                                  const wrongCountMap = new Map<string, string[]>(); // uid -> studentNames

                                  for (const hw of sessionHws) {
                                    const student = students.find(s => s.user_id === hw.student_id);
                                    const probs = hwProblems.filter(p => p.assignment_id === hw.id);
                                    const wrongUids = probs
                                      .filter(p => p.status === "wrong" || p.status === "confused")
                                      .map(p => p.problem_uid);
                                    
                                    if (wrongUids.length > 0) {
                                      studentWrongMap.set(hw.student_id, wrongUids);
                                      for (const uid of wrongUids) {
                                        if (!wrongCountMap.has(uid)) wrongCountMap.set(uid, []);
                                        wrongCountMap.get(uid)!.push(student?.display_name || "학생");
                                      }
                                    }
                                  }

                                  if (studentWrongMap.size === 0) return null;

                                  // Common wrong = wrong by 2+ students
                                  const commonWrong = [...wrongCountMap.entries()]
                                    .filter(([, names]) => names.length >= 2)
                                    .sort((a, b) => b[1].length - a[1].length);

                                  return (
                                    <div className="border-t border-border p-4 space-y-3 bg-destructive/5">
                                      <p className="text-xs font-display font-bold text-destructive flex items-center gap-1.5">
                                        📊 오답 통계
                                      </p>

                                      {/* Common wrong questions */}
                                      {commonWrong.length > 0 && (
                                        <div className="space-y-1.5">
                                          <p className="text-[11px] font-display font-semibold text-destructive/80">
                                            🔴 공통 오답 ({commonWrong.length}문제) — 수업 시간에 해설 필요!
                                          </p>
                                          <div className="space-y-1">
                                            {commonWrong.map(([uid, names]) => (
                                              <div key={uid} className="flex items-center gap-2 bg-destructive/10 rounded-lg px-3 py-1.5">
                                                <span className="text-xs font-display font-bold text-destructive">{getHomeworkProblemLabel(uid)}</span>
                                                <span className="text-[10px] text-destructive/70 font-body">
                                                  {names.length}/{sessionHws.length}명 오답
                                                </span>
                                                <span className="text-[10px] text-muted-foreground font-body ml-auto">
                                                  {names.join(", ")}
                                                </span>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      )}

                                      {/* Per-student wrong questions */}
                                      <div className="space-y-1.5">
                                        <p className="text-[11px] font-display font-semibold text-muted-foreground">
                                          👤 학생별 오답
                                        </p>
                                        {sessionHws.map(hw => {
                                          const student = students.find(s => s.user_id === hw.student_id);
                                          const wrongUids = studentWrongMap.get(hw.student_id);
                                          if (!wrongUids || wrongUids.length === 0) {
                                            return (
                                              <div key={hw.id} className="flex items-center gap-2 text-[11px] font-body px-2 py-1">
                                                <span className="font-semibold w-20 truncate">{student?.display_name || "학생"}</span>
                                                <span className="text-success">✅ 전문 정답</span>
                                              </div>
                                            );
                                          }
                                          const probs = hwProblems.filter(p => p.assignment_id === hw.id);
                                          const totalProbs = probs.length;
                                          return (
                                            <div key={hw.id} className="flex items-start gap-2 text-[11px] font-body px-2 py-1">
                                              <span className="font-semibold w-20 truncate shrink-0">{student?.display_name || "학생"}</span>
                                              <span className="text-destructive font-bold shrink-0">{wrongUids.length}/{totalProbs}</span>
                                              <div className="flex flex-wrap gap-1">
                                                {wrongUids.map(uid => {
                                                  const isCommon = (wrongCountMap.get(uid)?.length || 0) >= 2;
                                                  return (
                                                    <span key={uid} className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                                      isCommon
                                                        ? "bg-destructive/20 text-destructive ring-1 ring-destructive/30"
                                                        : "bg-muted text-muted-foreground"
                                                    }`}>
                                                      {getHomeworkProblemLabel(uid)}
                                                    </span>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })()}

                                {/* Grading & Explanation buttons */}
                                <div className="border-t border-border p-3 space-y-2">
                                  {/* 채점하기 button */}
                                  {(() => {
                                    const { isGraded } = getHomeworkSessionFlags(sessionHws);
                                    return (
                                      <button
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          if (isGraded && !confirm("이미 채점되었습니다. 다시 채점하시겠습니까?")) return;
                                          // Grade all students in this session
                                          for (const hw of sessionHws) {
                                            const probs = hwProblems.filter(p => p.assignment_id === hw.id);
                                            for (const prob of probs) {
                                              const q = questionMap[prob.problem_uid];
                                              if (!q) continue;
                                              // Fetch original_answer and student_answer
                                              const { data: statusData } = await supabase
                                                .from("question_statuses")
                                                .select("student_answer, original_answer")
                                                .eq("student_id", hw.student_id)
                                                .eq("question_id", prob.problem_uid)
                                                .maybeSingle();
                                              if (!statusData) continue;
                                              const originalAns = statusData.original_answer || statusData.student_answer;
                                              const finalAns = statusData.student_answer;
                                              let newStatus: string;
                                              if (originalAns === q.answer) {
                                                // Originally correct
                                                if (finalAns === q.answer) {
                                                  newStatus = "correct"; // blue
                                                } else {
                                                  newStatus = "confused"; // orange - changed from right to wrong
                                                }
                                              } else {
                                                newStatus = "wrong"; // red - originally wrong regardless of blind review
                                              }
                                              await supabase
                                                .from("question_statuses")
                                                .update({ status: newStatus })
                                                .eq("student_id", hw.student_id)
                                                .eq("question_id", prob.problem_uid);
                                            }
                                          }
                                          // Refresh homework data
                                          await fetchHomework();
                                          toast.success("채점이 완료되었습니다!");
                                        }}
                                        className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-display font-semibold transition-colors ${
                                          isGraded
                                            ? "bg-amber-500/10 text-amber-600 border border-amber-500/30"
                                            : "bg-amber-500 text-white hover:bg-amber-600"
                                        }`}
                                      >
                                        {isGraded ? "✅ 채점 완료 (재채점)" : "📝 채점하기"}
                                      </button>
                                    );
                                  })()}

                                  {/* 해설 공개하기 button */}
                                  {(() => {
                                    const { allReleased } = getHomeworkSessionFlags(sessionHws);
                                    return (
                                      <button
                                        onClick={async (e) => {
                                          e.stopPropagation();
                                          const newVal = !allReleased;
                                          const ids = sessionHws.map(h => h.id);
                                          await supabase
                                            .from("homework_assignments")
                                            .update({ explanations_released: newVal } as any)
                                            .in("id", ids);
                                          if (newVal) {
                                            await fetchHomework();
                                          }
                                          setHomework(prev =>
                                            prev.map(h => ids.includes(h.id) ? { ...h, explanations_released: newVal } : h)
                                          );
                                        }}
                                        className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-display font-semibold transition-colors ${
                                          allReleased
                                            ? "bg-success/10 text-success border border-success/30"
                                            : "bg-primary text-primary-foreground hover:bg-primary/90"
                                        }`}
                                      >
                                        {allReleased ? "✅ 해설 공개됨" : "📖 해설 공개하기"}
                                      </button>
                                    );
                                  })()}
                                </div>
                              </div>
                            );
                                      })
                                    )}
                                  </div>

                                  <div className="space-y-3">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedCompletedHomeworkSections(prev => ({
                                        ...prev,
                                        [section.key]: !completedFolderOpen,
                                      }))}
                                      className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-muted/30"
                                    >
                                      <div className="flex items-center gap-3">
                                        <FolderOpen className="w-4 h-4 text-primary" />
                                        <div>
                                          <p className="text-sm font-display font-semibold">진행 완료</p>
                                          <p className="text-xs text-muted-foreground font-body">채점 완료 + 해설 공개 완료된 숙제 히스토리</p>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Badge className="bg-success/10 text-success text-xs">{completedSessions.length}</Badge>
                                        <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${completedFolderOpen ? "rotate-90" : ""}`} />
                                      </div>
                                    </button>

                                    {completedFolderOpen && (
                                      completedSessions.length === 0 ? (
                                        <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-5 text-sm text-muted-foreground font-body">
                                          진행 완료된 숙제 히스토리가 없습니다.
                                        </div>
                                      ) : (
                                        <div className="space-y-3">
                                          {completedSessions.map(({ sessionKey, sessionHws, firstHw, problemUids }) => {
                                            const formatDueDate = (d: string | null) => {
                                              if (!d) return "마감 없음";
                                              const date = new Date(d);
                                              return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
                                            };

                                            const isExpanded = expandedHwSession === sessionKey;
                                            const totalStudents = sessionHws.length;
                                            const completedStudents = sessionHws.filter(h => h.status === "completed").length;
                                            const createdDate = new Date(firstHw.created_at);
                                            const sessionLabel = `${createdDate.getMonth() + 1}/${createdDate.getDate()} 배정`;

                                            return (
                                              <div key={sessionKey} className="card-game !p-0 overflow-hidden opacity-95">
                                                <button
                                                  onClick={() => setExpandedHwSession(isExpanded ? null : sessionKey)}
                                                  className="w-full text-left p-4 hover:bg-muted/50 transition-colors"
                                                >
                                                  <div className="flex items-start justify-between">
                                                    <div className="flex-1 min-w-0">
                                                      <div className="flex items-center gap-2 mb-1">
                                                        <p className="font-display font-semibold text-sm">{sessionLabel} · {problemUids.length}문항</p>
                                                        <Badge className="bg-success/10 text-success text-xs">진행 완료</Badge>
                                                      </div>
                                                      <p className="text-xs text-muted-foreground font-body">
                                                        마감: {formatDueDate(firstHw.due_date)} · 완료 {completedStudents}/{totalStudents}명
                                                      </p>
                                                    </div>
                                                    <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                                                  </div>
                                                  <div className="flex flex-wrap gap-1.5 mt-2">
                                                    {problemUids.map(uid => {
                                                      const q = questionMap[uid];
                                                      const diffColor = uid.startsWith("past:")
                                                        ? "bg-primary/10 text-primary"
                                                        : q?.difficulty === "E" ? "bg-success/15 text-success" :
                                                          q?.difficulty === "H" ? "bg-destructive/15 text-destructive" :
                                                          "bg-amber-500/15 text-amber-600";
                                                      return (
                                                        <span key={uid} className={`text-xs px-2 py-0.5 rounded-full font-body font-medium ${diffColor}`}>
                                                          {getHomeworkProblemLabel(uid)}
                                                        </span>
                                                      );
                                                    })}
                                                  </div>
                                                </button>

                                                {isExpanded && (
                                                  <div className="border-t border-border divide-y divide-border">
                                                    {sessionHws.map(hw => {
                                                      const student = students.find(s => s.user_id === hw.student_id);
                                                      const problems = hwProblems.filter(p => p.assignment_id === hw.id);
                                                      return (
                                                        <div key={hw.id} className="p-4 space-y-2">
                                                          <div className="flex items-center justify-between">
                                                            <p className="font-display font-semibold text-sm">{student?.display_name || "학생"}</p>
                                                            <Badge className="bg-success text-white text-xs">✅ 완료</Badge>
                                                          </div>
                                                          <div className="flex flex-wrap gap-1">
                                                            {problems.map(p => {
                                                              const st = p.status || "unattempted";
                                                              const colors: Record<string, string> = {
                                                                correct: "bg-cell-correct/20 text-primary",
                                                                wrong: "bg-cell-wrong/20 text-destructive",
                                                                reviewed: "bg-cell-reviewed/20 text-violet-700",
                                                                assigned: "bg-cell-assigned/20 text-amber-700",
                                                                explained: "bg-cell-explained/20 text-success",
                                                                confused: "bg-cell-confused/20 text-orange-700",
                                                                unattempted: "bg-muted text-muted-foreground",
                                                              };
                                                              return (
                                                                <span key={p.problem_uid} className={`text-[10px] px-1.5 py-0.5 rounded font-body font-medium ${colors[st] || colors.unattempted}`}>
                                                                  {getHomeworkProblemLabel(p.problem_uid)}
                                                                </span>
                                                              );
                                                            })}
                                                          </div>
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                            </section>
                          )})}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab: Logs */}
                {classDetailTab === "logs" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-semibold text-base flex items-center gap-2">
                        <FileText className="w-4 h-4 text-muted-foreground" /> 수업 로그
                      </h2>
                      <GameButton variant="primary" size="sm" onClick={() => setSubView("createLog")}>
                        <Plus className="w-4 h-4 inline mr-1" /> 새 로그
                      </GameButton>
                    </div>
                    {classLogs.length === 0 && (
                      <p className="text-sm text-muted-foreground font-body py-3 text-center">수업 로그가 없습니다.</p>
                    )}
                    {classLogs.map((log) => {
                      const isOpen = expandedLogId === log.id;
                      return (
                        <div
                          key={log.id}
                          className="card-game !p-4 space-y-2 cursor-pointer hover:border-primary/40 transition-colors"
                          onClick={() => setExpandedLogId(isOpen ? null : log.id)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="font-display font-semibold text-sm">{log.session_date}</span>
                              {log.session_number && <Badge variant="secondary" className="text-xs">#{log.session_number}</Badge>}
                            </div>
                            <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                          </div>
                          {log.content && <p className="text-sm font-body whitespace-pre-wrap">{log.content}</p>}
                          {isOpen && (
                            <div className="space-y-2 pt-2 border-t border-border">
                              {log.homework_assigned && (
                                <p className="text-xs font-body">
                                  <span className="font-semibold text-muted-foreground">숙제:</span> <span className="whitespace-pre-wrap">{log.homework_assigned}</span>
                                </p>
                              )}
                              {log.next_plan && (
                                <p className="text-xs font-body">
                                  <span className="font-semibold text-muted-foreground">다음 계획:</span> <span className="whitespace-pre-wrap">{log.next_plan}</span>
                                </p>
                              )}
                              {log.notes && (
                                <p className="text-xs font-body">
                                  <span className="font-semibold text-muted-foreground">메모:</span> <span className="whitespace-pre-wrap">{log.notes}</span>
                                </p>
                              )}
                              {!log.homework_assigned && !log.next_plan && !log.notes && (
                                <p className="text-xs text-muted-foreground font-body italic">추가 상세 내역이 없습니다.</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {/* ── Edit Class ── */}
            {section === "classes" && subView === "editClass" && selectedClass && (
              <motion.div key="editClass" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-5 max-w-3xl">
                <h1 className="text-2xl font-display font-bold">클래스 수정</h1>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">분류 <span className="text-destructive">*</span></label>
                  <div className="flex gap-2 flex-wrap">
                    {(["영어 기초", "TOEFL Junior", "SAT", "ACT", "AP"] as const).map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setEditClassCategory(cat)}
                        className={`px-4 h-10 rounded-xl text-sm font-display font-semibold border-2 transition-all ${
                          editClassCategory === cat
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-card text-foreground border-border hover:border-primary/50"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_auto] gap-4 items-end">
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">클래스명 <span className="text-destructive">*</span></label>
                    <Input placeholder="예) SAT 기초 for 10학년" value={editClassName} onChange={e => setEditClassName(e.target.value)} className="rounded-xl h-12 font-body" />
                  </div>
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">정원 <span className="text-destructive">*</span></label>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => setEditClassMaxStudents(n => Math.max(1, n - 1))} className="w-10 h-12 rounded-xl border-2 border-border bg-card hover:border-primary/50 font-display font-bold text-lg">−</button>
                      <Input type="number" min={1} max={50} value={editClassMaxStudents} onChange={e => setEditClassMaxStudents(Number(e.target.value))} className="rounded-xl h-12 font-body w-16 text-center" />
                      <button type="button" onClick={() => setEditClassMaxStudents(n => Math.min(50, n + 1))} className="w-10 h-12 rounded-xl border-2 border-border bg-card hover:border-primary/50 font-display font-bold text-lg">+</button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">설명</label>
                  <Input placeholder="예) SAT 를 처음 시작하는 10학년 학생들을 위한 기초 수업" value={editClassDesc} onChange={e => setEditClassDesc(e.target.value)} className="rounded-xl h-12 font-body" />
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">기간 <span className="text-destructive">*</span></label>
                  <div className="flex items-center gap-2 max-w-md">
                    <Input type="text" placeholder="YYYY-MM-DD" value={editClassStartDate} onChange={e => setEditClassStartDate(e.target.value)} className="rounded-xl h-12 font-body flex-1" />
                    <span className="text-lg font-display font-semibold text-muted-foreground">~</span>
                    <Input type="text" placeholder="YYYY-MM-DD" value={editClassEndDate} onChange={e => setEditClassEndDate(e.target.value)} className="rounded-xl h-12 font-body flex-1" />
                  </div>
                </div>

                <div className="grid grid-cols-[auto_1fr] gap-6 items-end">
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">요일 <span className="text-destructive">*</span></label>
                    <div className="flex gap-2">
                      {DAY_BTN.map((label, idx) => {
                        const selected = editClassDays.includes(idx);
                        const isSat = idx === 5;
                        const isSun = idx === 6;
                        const colorClass = selected
                          ? isSat ? "bg-blue-500 text-white border-blue-500"
                          : isSun ? "bg-red-500 text-white border-red-500"
                          : "bg-primary text-primary-foreground border-primary"
                          : isSat ? "bg-card text-blue-500 border-blue-300 hover:border-blue-500"
                          : isSun ? "bg-card text-red-500 border-red-300 hover:border-red-500"
                          : "bg-card text-foreground border-border hover:border-primary/50";
                        return (
                          <button key={idx} type="button"
                            onClick={() => setEditClassDays(prev => prev.includes(idx) ? prev.filter(d => d !== idx) : [...prev, idx])}
                            className={`w-10 h-10 rounded-full border-2 text-sm font-display font-bold transition-all ${colorClass}`}>
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-display font-semibold mb-1.5 block">수업 시간 (KST, 24시간, 10분 단위) <span className="text-destructive">*</span></label>
                    <div className="flex items-center gap-2">
                      <Input type="time" step={600} value={editClassStartTime} onChange={e => setEditClassStartTime(snapTo10Min(e.target.value))} className="rounded-xl h-12 font-body flex-1" />
                      <span className="text-lg font-display font-semibold text-muted-foreground">~</span>
                      <Input type="time" step={600} value={editClassEndTime} onChange={e => setEditClassEndTime(snapTo10Min(e.target.value))} className="rounded-xl h-12 font-body flex-1" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">Zoom 링크 (선택)</label>
                  <Input placeholder="https://zoom.us/j/..." value={editClassZoomLink} onChange={e => setEditClassZoomLink(e.target.value)} className="rounded-xl h-12 font-body" />
                </div>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">클래스 색상</label>
                  <div className="flex gap-2">
                    {CLASS_COLORS.map(c => (
                      <button key={c} type="button" onClick={() => setEditClassColor(c)}
                        className={`w-8 h-8 rounded-full transition-all ${editClassColor === c ? "ring-2 ring-offset-2 ring-primary scale-110" : "hover:scale-105"}`}
                        style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>

                {validateEditForm() && (
                  <p className="text-xs text-destructive font-body">{validateEditForm()}</p>
                )}
                <div className="flex gap-3">
                  <GameButton variant="primary" size="lg" fullWidth onClick={updateClass}>
                    저장
                  </GameButton>
                  <GameButton variant="muted" size="lg" onClick={() => setSubView("detail")}>
                    취소
                  </GameButton>
                </div>
              </motion.div>
            )}

            {section === "classes" && subView === "assignHomework" && selectedClass && tutorId && (
              <motion.div key="assignHw" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                <h1 className="text-xl font-display font-bold">숙제 배정 — {selectedClass.name}</h1>
                <p className="text-sm text-muted-foreground font-body">
                  전체 클래스 학생 {membersInClass.length}명에게 동일하게 배정됩니다.
                </p>
                <ClassHomeworkAssigner
                  classId={selectedClass.id}
                  studentIds={membersInClass.map(s => s.user_id)}
                  tutorId={tutorId}
                  onDone={() => { setSubView("detail"); fetchHomework(); }}
                />
              </motion.div>
            )}

            {/* ── Create Class Log ── */}
            {section === "classes" && subView === "createLog" && selectedClass && (
              <motion.div key="createLog" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-5 max-w-md">
                <h1 className="text-xl font-display font-bold">수업 로그 작성</h1>
                <p className="text-sm text-muted-foreground font-body">{selectedClass.name}</p>

                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">수업 날짜</label>
                  <Input type="date" value={logDate} onChange={e => setLogDate(e.target.value)} className="rounded-xl h-11 font-body" />
                </div>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">수업 내용</label>
                  <Textarea placeholder="오늘 다룬 내용..." value={logContent} onChange={e => setLogContent(e.target.value)} className="rounded-xl font-body min-h-[80px]" />
                </div>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">숙제</label>
                  <Input placeholder="숙제 내용..." value={logHomework} onChange={e => setLogHomework(e.target.value)} className="rounded-xl h-11 font-body" />
                </div>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">다음 수업 계획</label>
                  <Input placeholder="다음 시간에..." value={logNextPlan} onChange={e => setLogNextPlan(e.target.value)} className="rounded-xl h-11 font-body" />
                </div>
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">메모 (선택)</label>
                  <Textarea placeholder="기타 참고사항..." value={logNotes} onChange={e => setLogNotes(e.target.value)} className="rounded-xl font-body min-h-[60px]" />
                </div>
                <GameButton variant="primary" size="lg" fullWidth onClick={createClassLog}>
                  로그 저장
                </GameButton>
              </motion.div>
            )}

            {/* ── Class Student Detail ── */}
            {section === "classes" && subView === "classStudentDetail" && selectedClass && selectedStudent && (
              <motion.div key="classStudentDetail" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                    <span className="font-display font-bold text-primary text-lg">
                      {(selectedStudent.display_name || "?")[0]}
                    </span>
                  </div>
                  <div>
                    <h1 className="text-xl font-display font-bold">{selectedStudent.display_name || "이름 없음"}</h1>
                    <p className="text-xs text-muted-foreground font-body">{selectedStudent.email} · {selectedClass.name}</p>
                  </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setStudentDetailTab("homework")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "homework" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    <ClipboardList className="w-4 h-4 inline mr-1.5" />숙제
                  </button>
                  <button
                    onClick={() => setStudentDetailTab("progress")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "progress" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    <BookOpen className="w-4 h-4 inline mr-1.5" />진도 현황
                  </button>
                  <button
                    onClick={() => setStudentDetailTab("survey")}
                    className={`px-4 py-2 rounded-xl font-body text-sm font-semibold transition-all ${studentDetailTab === "survey" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80"}`}
                  >
                    <FileText className="w-4 h-4 inline mr-1.5" />설문 조사
                  </button>
                </div>

                {studentDetailTab === "homework" && (() => {
                  const studentHw = homework.filter(hw => hw.student_id === selectedStudent.user_id);
                  if (studentHw.length === 0) return (
                    <div className="text-center py-12">
                      <ClipboardList className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                      <p className="text-sm text-muted-foreground font-body">배정된 숙제가 없습니다.</p>
                    </div>
                  );
                  return (
                    <div className="space-y-3">
                      {studentHw.map(hw => {
                        const cls = classes.find(c => c.id === hw.class_id);
                        const problems = hwProblems.filter(p => p.assignment_id === hw.id);
                        const totalProblems = problems.length;
                        const solvedProblems = problems.filter(p => p.status && p.status !== "unattempted").length;
                        const reviewedProblems = problems.filter(p => p.status === "reviewed").length;
                        const correctProblems = problems.filter(p => p.status === "correct").length;
                        const wrongProblems = problems.filter(p => p.status === "wrong").length;
                        const solvePct = totalProblems > 0 ? Math.round((solvedProblems / totalProblems) * 100) : 0;
                        const reviewPct = totalProblems > 0 ? Math.round((reviewedProblems / totalProblems) * 100) : 0;
                        const isCompleted = hw.status === "completed";
                        const isOverdue = hw.due_date && new Date(hw.due_date).getTime() < Date.now() && !isCompleted;
                        const formatDueDate = (d: string | null) => {
                          if (!d) return "마감 없음";
                          const date = new Date(d);
                          return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
                        };
                        return (
                          <div key={hw.id} className={`card-game !p-4 space-y-3 ${isCompleted ? "opacity-70" : ""}`}>
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                  {cls && (
                                    <span className="text-xs px-2 py-0.5 rounded-full font-body text-white" style={{ backgroundColor: cls.color || "#4f46e5" }}>
                                      {cls.name}
                                    </span>
                                  )}
                                  {isCompleted && <Badge className="bg-green-500/10 text-green-600 text-xs">완료</Badge>}
                                  {isOverdue && <Badge variant="destructive" className="text-xs">기한 초과</Badge>}
                                </div>
                                <p className="text-xs text-muted-foreground font-body">마감: {formatDueDate(hw.due_date)} · 문항 {totalProblems}개</p>
                                {hw.note && <p className="text-xs text-muted-foreground font-body mt-1">📝 {hw.note}</p>}
                              </div>
                            </div>
                            {/* Solve progress */}
                            <div>
                              <div className="flex justify-between text-xs font-body mb-1">
                                <span>풀이 진행</span>
                                <span>{solvedProblems}/{totalProblems} ({solvePct}%)</span>
                              </div>
                              <div className="h-2 bg-muted rounded-full overflow-hidden flex">
                                {totalProblems > 0 && (
                                  <>
                                    <div className="bg-green-500 h-full transition-all" style={{ width: `${(correctProblems / totalProblems) * 100}%` }} />
                                    <div className="bg-red-400 h-full transition-all" style={{ width: `${(wrongProblems / totalProblems) * 100}%` }} />
                                  </>
                                )}
                              </div>
                            </div>
                            {/* Blind review progress */}
                            {hw.blind_review && (
                              <div>
                                <div className="flex justify-between text-xs font-body mb-1">
                                  <span>블라인드 리뷰</span>
                                  <span>{reviewedProblems}/{totalProblems} ({reviewPct}%)</span>
                                </div>
                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                  <div className="bg-primary h-full transition-all" style={{ width: `${reviewPct}%` }} />
                                </div>
                              </div>
                            )}
                            {/* Problem chips */}
                            <div className="flex flex-wrap gap-1.5">
                              {problems.map(p => {
                                const st = p.status || "unattempted";
                                const colors: Record<string, string> = {
                                  correct: "bg-green-500 text-white",
                                  wrong: "bg-red-400 text-white",
                                  reviewed: "bg-primary text-primary-foreground",
                                  assigned: "bg-yellow-400 text-yellow-900",
                                  explained: "bg-green-600 text-white",
                                  confused: "bg-orange-400 text-white",
                                  unattempted: "bg-muted text-muted-foreground",
                                };
                                return (
                                  <span key={p.problem_uid} className={`text-xs px-2 py-0.5 rounded-full font-mono ${colors[st] || colors.unattempted}`}>
                                    {p.problem_uid.split("-").pop()}
                                  </span>
                                );
                              })}
                            </div>
                            {/* Explanation release button */}
                            {hw.status === "completed" && (
                              <button
                                onClick={async () => {
                                  const newVal = !hw.explanations_released;
                                  await supabase
                                    .from("homework_assignments")
                                    .update({ explanations_released: newVal })
                                    .eq("id", hw.id);
                                  setHomework(prev =>
                                    prev.map(h => h.id === hw.id ? { ...h, explanations_released: newVal } : h)
                                  );
                                }}
                                className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-display font-semibold transition-colors ${
                                  hw.explanations_released
                                    ? "bg-success/10 text-success border border-success/30"
                                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                                }`}
                              >
                                {hw.explanations_released ? "✅ 해설 공개됨" : "📖 해설 공개하기"}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

                {studentDetailTab === "progress" && <StudentProgressSubsets studentId={selectedStudent.user_id} />}
                {studentDetailTab === "survey" && (
                  <StudentSurveyDisplay studentId={selectedStudent.user_id} />
                )}
              </motion.div>
            )}


            {section === "homework" && (
              <motion.div key="homework" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
                <div className="flex items-center justify-between">
                  <h1 className="text-2xl font-display font-bold">숙제 관리</h1>
                  <button onClick={fetchHomework} className="text-xs text-primary font-body hover:underline">새로고침</button>
                </div>

                {(() => {
                  // Categorize homework
                  const categorized = homework.map(hw => {
                    const problems = hwProblems.filter(p => p.assignment_id === hw.id);
                    const total = problems.length;
                    const solved = problems.filter(p => p.status && p.status !== "unattempted" && p.status !== "assigned").length;
                    const reviewed = problems.filter(p => p.status === "reviewed").length;
                    const solvePct = total > 0 ? Math.round((solved / total) * 100) : 0;
                    const reviewPct = total > 0 ? Math.round((reviewed / total) * 100) : 0;

                    let category: string;
                    if (solvePct === 100 && reviewPct === 100) category = "completed";
                    else if (solvePct === 100 && reviewPct > 0) category = "reviewing";
                    else if (solvePct > 0 && solvePct < 100) category = "solving";
                    else if (solvePct === 0 && reviewPct === 0) category = "notStarted";
                    else if (solvePct === 100 && reviewPct === 0) category = "reviewing";
                    else category = "notStarted";

                    return { ...hw, category, solvePct, reviewPct };
                  });

                  const tabs = [
                    { key: "all", label: "전체", count: homework.length },
                    { key: "notStarted", label: "시작 전", count: categorized.filter(h => h.category === "notStarted").length },
                    { key: "solving", label: "풀이 진행 중", count: categorized.filter(h => h.category === "solving").length },
                    { key: "reviewing", label: "블라인드 리뷰 중", count: categorized.filter(h => h.category === "reviewing").length },
                    { key: "completed", label: "숙제 완료", count: categorized.filter(h => h.category === "completed").length },
                  ];

                  const filtered = homeworkSubTab === "all" ? categorized : categorized.filter(h => h.category === homeworkSubTab);

                  return (
                    <>
                      <div className="flex gap-1 overflow-x-auto pb-1">
                        {tabs.map(tab => (
                          <button
                            key={tab.key}
                            onClick={() => setHomeworkSubTab(tab.key)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-body whitespace-nowrap transition-colors ${
                              homeworkSubTab === tab.key
                                ? "bg-primary text-primary-foreground font-semibold"
                                : "bg-muted text-muted-foreground hover:bg-muted/80"
                            }`}
                          >
                            {tab.label} ({tab.count})
                          </button>
                        ))}
                      </div>

                      {filtered.length === 0 ? (
                        <div className="text-center py-12">
                          <ClipboardList className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
                          <p className="text-sm text-muted-foreground font-body">해당 상태의 숙제가 없습니다.</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {filtered.map(hw => {
                            const student = students.find(s => s.user_id === hw.student_id);
                            const cls = classes.find(c => c.id === hw.class_id);
                            const problems = hwProblems.filter(p => p.assignment_id === hw.id);
                            const totalProblems = problems.length;
                            const solvedProblems = problems.filter(p => p.status && p.status !== "unattempted" && p.status !== "assigned").length;
                            const reviewedProblems = problems.filter(p => p.status === "reviewed").length;
                            const correctProblems = problems.filter(p => p.status === "correct").length;
                            const wrongProblems = problems.filter(p => p.status === "wrong").length;
                            const solvePct = totalProblems > 0 ? Math.round((solvedProblems / totalProblems) * 100) : 0;
                            const reviewPct = totalProblems > 0 ? Math.round((reviewedProblems / totalProblems) * 100) : 0;

                            const isCompleted = hw.category === "completed";
                            const isOverdue = hw.due_date && new Date(hw.due_date).getTime() < Date.now() && !isCompleted;

                            const formatDueDate = (d: string | null) => {
                              if (!d) return "마감 없음";
                              const date = new Date(d);
                              return `${date.getMonth() + 1}/${date.getDate()} ${date.getHours()}:${date.getMinutes().toString().padStart(2, "0")}`;
                            };

                            return (
                              <div key={hw.id} className={`card-game !p-4 space-y-3 ${isCompleted ? "opacity-70" : ""}`}>
                                <div className="flex items-start justify-between">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                      <p className="font-display font-semibold text-sm">{student?.display_name || "학생"}</p>
                                      {cls && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded-full font-body" style={{ backgroundColor: (cls.color || "#4f46e5") + "20", color: cls.color || "#4f46e5" }}>
                                          {cls.name}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground font-body">
                                      {hw.note || "숙제"} · {totalProblems}문제
                                    </p>
                                    <p className={`text-[10px] font-body mt-0.5 ${isOverdue ? "text-destructive font-semibold" : "text-muted-foreground"}`}>
                                      마감: {formatDueDate(hw.due_date)} {isOverdue ? "⚠️ 기한 초과" : ""}
                                    </p>
                                  </div>
                                  <Badge variant={isCompleted ? "default" : "secondary"}
                                    className={isCompleted ? "bg-success text-white" : ""}>
                                    {hw.category === "completed" ? "✅ 완료" : hw.category === "reviewing" ? "🔍 리뷰 중" : hw.category === "solving" ? "✏️ 풀이 중" : "⏳ 시작 전"}
                                  </Badge>
                                </div>

                                {totalProblems > 0 && (
                                  <div className="space-y-2">
                                    <div>
                                      <div className="flex justify-between text-[10px] font-body text-muted-foreground mb-0.5">
                                        <span>풀이 진행</span>
                                        <span>{solvedProblems}/{totalProblems} ({solvePct}%)</span>
                                      </div>
                                      <div className="w-full bg-muted rounded-full h-2 overflow-hidden flex">
                                        {correctProblems > 0 && (
                                          <div className="bg-success h-2 transition-all" style={{ width: `${(correctProblems / totalProblems) * 100}%` }} />
                                        )}
                                        {wrongProblems > 0 && (
                                          <div className="bg-destructive h-2 transition-all" style={{ width: `${(wrongProblems / totalProblems) * 100}%` }} />
                                        )}
                                      </div>
                                      <div className="flex gap-3 mt-0.5">
                                        {correctProblems > 0 && <span className="text-[10px] text-success font-body">✓ {correctProblems}개 정답</span>}
                                        {wrongProblems > 0 && <span className="text-[10px] text-destructive font-body">✗ {wrongProblems}개 오답</span>}
                                      </div>
                                    </div>

                                    {hw.blind_review && (
                                      <div>
                                        <div className="flex justify-between text-[10px] font-body text-muted-foreground mb-0.5">
                                          <span>블라인드 리뷰</span>
                                          <span>{reviewedProblems}/{totalProblems} ({reviewPct}%)</span>
                                        </div>
                                        <div className="w-full bg-muted rounded-full h-2">
                                          <div className="bg-primary h-2 rounded-full transition-all" style={{ width: `${reviewPct}%` }} />
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </motion.div>
            )}

            {/* ══════════ SAT (Eng / Math / Past Exams) ══════════ */}
            {section === "sat" && (
              <motion.div key="sat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <h1 className="text-2xl font-display font-bold mb-4">SAT 문제 은행</h1>
                {/* Folder-style sub-tabs */}
                <div className="flex gap-0 border-b border-border overflow-x-auto mb-4">
                  {SAT_SUBSETS.map((s) => {
                    const active = activeSatSubset === s.key;
                    return (
                      <button
                        key={s.key}
                        onClick={() => setActiveSatSubset(s.key)}
                        className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap ${
                          active
                            ? "bg-card text-foreground border-border -mb-px"
                            : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
                {activeSatSubset === "eng" && <AdminQuestionBank />}
                {activeSatSubset === "math" && <AdminMathBank />}
                {activeSatSubset === "past_cb11" && <AdminPastExamBank key="past_cb11" sheet="CB 11세트" />}
                {activeSatSubset === "past_23" && <AdminPastExamBank key="past_23" sheet="23년 기출" />}
                {activeSatSubset === "past_24" && <AdminPastExamBank key="past_24" sheet="24년 기출" />}
                {activeSatSubset === "past_25" && <AdminPastExamBank key="past_25" sheet="25년 기출" />}
                {activeSatSubset === "past_26" && <AdminPastExamBank key="past_26" sheet="26년 기출" />}
              </motion.div>
            )}
            {section === "eng_basics" && (
              <motion.div key="eng_basics" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CurriculumPlaceholderView title="영어 기초" description="기초 영어 커리큘럼 (준비 중)" subTabs={ENG_BASICS_TABS} />
              </motion.div>
            )}
            {section === "toefl" && (
              <motion.div key="toefl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CurriculumPlaceholderView title="TOEFL" description="TOEFL 4영역 커리큘럼 (준비 중)" subTabs={TOEFL_TABS} />
              </motion.div>
            )}
            {section === "act" && (
              <motion.div key="act" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CurriculumPlaceholderView title="ACT" description="ACT 5영역 커리큘럼 (준비 중)" subTabs={ACT_TABS} />
              </motion.div>
            )}
            {section === "ap" && (
              <motion.div key="ap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <CurriculumPlaceholderView title="AP" description="College Board AP 전 과목 (준비 중)" subTabs={AP_TABS} />
              </motion.div>
            )}
            {section === "vocab" && (
              <motion.div key="vocab" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <VocabBankView />
              </motion.div>
            )}
            {section === "lectures" && (
              <motion.div key="lectures" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <LecturesView />
              </motion.div>
            )}
            {section === "consulting" && (
              <motion.div key="consulting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ConsultingView />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
      {adminProfile && (
        <AdminProfileDialog
          open={profileDialogOpen}
          onOpenChange={setProfileDialogOpen}
          profile={adminProfile}
          onUpdated={refetchAdminProfile}
        />
      )}
    </div>
  );
}
