import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { FormattedExplanation } from "@/components/FormattedExplanation";
import { supabase } from "@/integrations/supabase/client";
import { BankQuestion, QUESTION_TYPE_NAMES, DIFFICULTIES, FILE_TITLES } from "@/data/questionBankTypes";
import {
  PastExamBank,
  PastExamSheet,
  PastExamTest,
  PAST_EXAM_SHEETS,
  PAST_EXAM_SHEET_COLORS,
} from "@/data/pastExamBankTypes";
import { MATH_FILE_TITLES, MATH_UNITS, MATH_UNIT_COLORS, MATH_UNIT_SHORT } from "@/data/mathBankTypes";
import { loadQuestionBank } from "@/lib/question-bank";
import { motion, AnimatePresence } from "framer-motion";
import { X, CheckCircle2, GripVertical, Trash2, Send, Eye, Calculator } from "lucide-react";
import GameButton from "@/components/GameButton";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { MathText } from "@/components/MathText";
import { formatMathQuestionTag } from "@/lib/mathText";

interface Props {
  classId: string;
  studentIds: string[];
  tutorId: string;
  onDone: () => void;
}

type AssignerMode = "eng" | "math" | "past";

interface PastSelection {
  uid: string;
  label: string;
  sheet: PastExamSheet;
  answer: string;
}

function buildPastUid(sheet: PastExamSheet, testIdx: number, moduleNum: number, q: number) {
  return `past:${sheet}:${testIdx}:${moduleNum}:${q}`;
}

const MODULE_LABELS: Record<number, string> = {
  1: "Eng M1",
  2: "Eng M2",
  3: "Math M1",
  4: "Math M2",
};

export default function ClassHomeworkAssigner({ classId, studentIds, tutorId, onDone }: Props) {
  const [mode, setMode] = useState<AssignerMode>("eng");
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFileTab, setActiveFileTab] = useState(0);
  const [activeMathTab, setActiveMathTab] = useState(0);
  const [selectedProblems, setSelectedProblems] = useState<BankQuestion[]>([]);
  const [selectedPast, setSelectedPast] = useState<PastSelection[]>([]);
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [previewQ, setPreviewQ] = useState<BankQuestion | null>(null);

  const [alreadyAssignedUids, setAlreadyAssignedUids] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const dragAddedRef = useRef<Set<string>>(new Set());
  const isDraggingRef = useRef(false);
  const selectedProblemsRef = useRef<BankQuestion[]>([]);
  const wasAddedOnMouseDownRef = useRef(false);

  const visibleEngTabs = FILE_TITLES;

  useEffect(() => {
    Promise.all([
      loadQuestionBank("mixed"),
      (async () => {
        const { data: hwData } = await supabase
          .from("homework_assignments")
          .select("id")
          .eq("class_id", classId);
        if (!hwData || hwData.length === 0) return new Set<string>();
        const assignmentIds = hwData.map((h: any) => h.id);
        const { data: probData } = await supabase
          .from("homework_problems")
          .select("problem_uid")
          .in("assignment_id", assignmentIds);
        return new Set<string>((probData || []).map((p: any) => p.problem_uid));
      })(),
    ])
      .then(([questionData, assignedSet]) => {
        setQuestions(questionData);
        setAlreadyAssignedUids(assignedSet);
      })
      .finally(() => setLoading(false));
  }, [classId]);

  const engQuestions = useMemo(() => questions.filter((q) => q.subject !== "math"), [questions]);
  const mathQuestions = useMemo(() => questions.filter((q) => q.subject === "math"), [questions]);

  const filteredEng = useMemo(
    () => engQuestions.filter((q) => q.fileTitle === visibleEngTabs[activeFileTab]),
    [engQuestions, activeFileTab],
  );

  const engGrid = useMemo(() => {
    const map: Record<number, Record<string, BankQuestion[]>> = {};
    for (const q of filteredEng) {
      if (!map[q.questionType]) map[q.questionType] = { E: [], M: [], H: [] };
      map[q.questionType][q.difficulty].push(q);
    }
    for (const typeId in map) {
      for (const diff of DIFFICULTIES) {
        map[Number(typeId)][diff].sort((a, b) => a.questionNumber - b.questionNumber);
      }
    }
    return map;
  }, [filteredEng]);

  const engMaxRows = useMemo(() => {
    let max = 0;
    for (const typeId in engGrid) {
      for (const diff of DIFFICULTIES) {
        max = Math.max(max, engGrid[Number(typeId)][diff]?.length || 0);
      }
    }
    return max;
  }, [engGrid]);

  const filteredMath = useMemo(
    () => mathQuestions.filter((q) => q.fileTitle === MATH_FILE_TITLES[activeMathTab]),
    [mathQuestions, activeMathTab],
  );

  const mathUnitTopics = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const unit of MATH_UNITS) map[unit] = [];
    for (const q of filteredMath) {
      if (!q.unit || !q.topic) continue;
      if (!map[q.unit]) map[q.unit] = [];
      if (!map[q.unit].includes(q.topic)) map[q.unit].push(q.topic);
    }
    for (const unit of Object.keys(map)) {
      map[unit].sort((a, b) => parseFloat(a) - parseFloat(b));
    }
    return map;
  }, [filteredMath]);

  const mathGrid = useMemo(() => {
    const map: Record<string, Record<number, BankQuestion>> = {};
    for (const q of filteredMath) {
      if (!q.topic) continue;
      if (!map[q.topic]) map[q.topic] = {};
      map[q.topic][q.questionNumber] = q;
    }
    return map;
  }, [filteredMath]);

  const mathMaxRows = useMemo(() => {
    let max = 0;
    for (const q of filteredMath) max = Math.max(max, q.questionNumber);
    return max;
  }, [filteredMath]);

  const typeIds = Object.keys(QUESTION_TYPE_NAMES).map(Number);
  const selectedIds = useMemo(() => new Set(selectedProblems.map((q) => q.id)), [selectedProblems]);

  const getSelectableForType = useCallback((typeId: number) => {
    const typeQuestions: BankQuestion[] = [];
    for (const d of DIFFICULTIES) {
      const qs = engGrid[typeId]?.[d] || [];
      for (const q of qs) {
        if (!alreadyAssignedUids.has(q.id)) typeQuestions.push(q);
      }
    }
    return typeQuestions;
  }, [engGrid, alreadyAssignedUids]);

  const toggleTypeAll = useCallback((typeId: number) => {
    const selectable = getSelectableForType(typeId);
    const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
    if (allSelected) {
      const typeSet = new Set(selectable.map((q) => q.id));
      setSelectedProblems((prev) => prev.filter((p) => !typeSet.has(p.id)));
      return;
    }
    const toAdd = selectable.filter((q) => !selectedIds.has(q.id));
    setSelectedProblems((prev) => [...prev, ...toAdd]);
  }, [getSelectableForType, selectedIds]);

  const toggleDiffAll = useCallback((typeId: number, diff: string) => {
    const qs = (engGrid[typeId]?.[diff] || []).filter((q: BankQuestion) => !alreadyAssignedUids.has(q.id));
    const allSelected = qs.length > 0 && qs.every((q: BankQuestion) => selectedIds.has(q.id));
    if (allSelected) {
      const diffSet = new Set(qs.map((q: BankQuestion) => q.id));
      setSelectedProblems((prev) => prev.filter((p) => !diffSet.has(p.id)));
      return;
    }
    const toAdd = qs.filter((q: BankQuestion) => !selectedIds.has(q.id));
    setSelectedProblems((prev) => [...prev, ...toAdd]);
  }, [engGrid, selectedIds, alreadyAssignedUids]);

  const getSelectableForMathUnit = useCallback((unit: string) => {
    return filteredMath.filter((q) => q.unit === unit && !alreadyAssignedUids.has(q.id));
  }, [filteredMath, alreadyAssignedUids]);

  const toggleMathUnitAll = useCallback((unit: string) => {
    const selectable = getSelectableForMathUnit(unit);
    const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
    if (allSelected) {
      const unitSet = new Set(selectable.map((q) => q.id));
      setSelectedProblems((prev) => prev.filter((p) => !unitSet.has(p.id)));
      return;
    }
    const toAdd = selectable.filter((q) => !selectedIds.has(q.id));
    setSelectedProblems((prev) => [...prev, ...toAdd]);
  }, [getSelectableForMathUnit, selectedIds]);

  const getSelectableForMathTopic = useCallback((topic: string) => {
    return filteredMath.filter((q) => q.topic === topic && !alreadyAssignedUids.has(q.id));
  }, [filteredMath, alreadyAssignedUids]);

  const toggleMathTopicAll = useCallback((topic: string) => {
    const selectable = getSelectableForMathTopic(topic);
    const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
    if (allSelected) {
      const topicSet = new Set(selectable.map((q) => q.id));
      setSelectedProblems((prev) => prev.filter((p) => !topicSet.has(p.id)));
      return;
    }
    const toAdd = selectable.filter((q) => !selectedIds.has(q.id));
    setSelectedProblems((prev) => [...prev, ...toAdd]);
  }, [getSelectableForMathTopic, selectedIds]);

  useEffect(() => {
    selectedProblemsRef.current = selectedProblems;
  }, [selectedProblems]);

  const toggleProblem = useCallback((q: BankQuestion) => {
    if (alreadyAssignedUids.has(q.id)) return;
    setSelectedProblems((prev) =>
      prev.some((p) => p.id === q.id) ? prev.filter((p) => p.id !== q.id) : [...prev, q],
    );
  }, [alreadyAssignedUids]);

  const handleCellMouseDown = useCallback((e: React.MouseEvent, q: BankQuestion) => {
    e.preventDefault();
    if (alreadyAssignedUids.has(q.id)) return;
    isDraggingRef.current = true;
    setIsDragging(true);
    dragAddedRef.current = new Set();

    const alreadySelected = selectedProblemsRef.current.some((p) => p.id === q.id);
    if (!alreadySelected) {
      dragAddedRef.current.add(q.id);
      wasAddedOnMouseDownRef.current = true;
      setSelectedProblems((prev) => [...prev, q]);
    } else {
      wasAddedOnMouseDownRef.current = false;
    }
  }, [alreadyAssignedUids]);

  const handleCellMouseEnter = useCallback((q: BankQuestion) => {
    if (!isDraggingRef.current) return;
    if (alreadyAssignedUids.has(q.id)) return;
    if (dragAddedRef.current.has(q.id)) return;
    if (selectedProblemsRef.current.some((p) => p.id === q.id)) return;
    dragAddedRef.current.add(q.id);
    setSelectedProblems((prev) => [...prev, q]);
  }, [alreadyAssignedUids]);

  useEffect(() => {
    const handleMouseUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        setIsDragging(false);
        dragAddedRef.current = new Set();
      }
    };
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, []);

  const totalSelected = selectedProblems.length + selectedPast.length;

  const handleSubmit = async () => {
    if (totalSelected === 0 || studentIds.length === 0) return;
    if (!dueDate) {
      toast.error("마감일시를 설정해주세요.");
      return;
    }
    setSubmitting(true);
    try {
      for (const studentId of studentIds) {
        const dueDateISO: string = dueDate + ":00+09:00";

        const { data: assignment, error } = await supabase.from("homework_assignments").insert({
          student_id: studentId,
          assigned_by: tutorId,
          class_id: classId,
          due_date: dueDateISO,
          note: note.trim() || null,
          blind_review: true,
          status: "pending",
        } as any).select().single();

        if (error) {
          console.error("Assignment error:", error);
          continue;
        }

        const bankProblems = selectedProblems.map((q) => q.id);
        const pastProblems = selectedPast.map((p) => p.uid);
        const allUids = [...bankProblems, ...pastProblems];

        const problems = allUids.map((uid, i) => ({
          assignment_id: (assignment as any).id,
          problem_uid: uid,
          order_index: i,
        }));
        await supabase.from("homework_problems").insert(problems);
      }
      toast.success(`${studentIds.length}명에게 ${totalSelected}문제 배정 완료!`);
      onDone();
    } catch (err) {
      console.error(err);
      toast.error("숙제 배정 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-6 h-6 border-3 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <span className="text-xs font-display font-semibold text-muted-foreground">소스:</span>
        {[
          { key: "eng" as const, label: "Eng 문제 은행" },
          { key: "math" as const, label: "Math 문제 은행" },
          { key: "past" as const, label: "기출" },
        ].map((m) => (
          <button
            key={m.key}
            onClick={() => setMode(m.key)}
            className={`px-3 py-1 text-xs font-display font-semibold rounded-lg transition-all ${
              mode === m.key
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="flex items-start gap-6">
        <div className="flex-1 min-w-0 space-y-3">
          <h3 className="font-display font-bold text-base">문제 선택</h3>
          <p className="text-xs text-muted-foreground font-body">
            셀을 클릭하거나 드래그해서 오른쪽에 추가하세요{isDragging ? " · 드래그 선택 중" : ""}
          </p>

          {mode === "eng" && (
            <>
              <div className="flex gap-0 border-b border-border">
                {visibleEngTabs.map((title, i) => (
                  <button
                    key={title}
                    onClick={() => setActiveFileTab(i)}
                    className={`px-4 py-2 text-xs font-display font-semibold border border-b-0 rounded-t-lg transition-all ${
                      activeFileTab === i
                        ? "bg-card text-foreground border-border -mb-px"
                        : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>

              <div className="card-game overflow-x-auto !p-2 max-h-[50vh] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-card z-10">
                    <tr>
                      <th className="p-1 text-left font-display text-muted-foreground border-b border-r border-border w-6">#</th>
                      {typeIds.map((typeId) => {
                        const selectable = getSelectableForType(typeId);
                        const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
                        const someSelected = selectable.some((q) => selectedIds.has(q.id));
                        return (
                          <th key={typeId} colSpan={3} className="p-1 text-center border-b border-border">
                            <button
                              onClick={() => toggleTypeAll(typeId)}
                              className={`text-[10px] font-display font-semibold px-1.5 py-0.5 rounded transition-all ${
                                allSelected
                                  ? "bg-primary text-primary-foreground"
                                  : someSelected
                                    ? "bg-primary/20 text-primary hover:bg-primary/30"
                                    : "text-foreground hover:bg-muted"
                              }`}
                              title={allSelected ? `Type ${typeId} 전체 해제` : `Type ${typeId} 전체 선택`}
                            >
                              {typeId}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                    <tr>
                      <th className="p-0.5 border-b border-r border-border" />
                      {typeIds.map((typeId) =>
                        DIFFICULTIES.map((d) => {
                          const qs = (engGrid[typeId]?.[d] || []).filter((q: BankQuestion) => !alreadyAssignedUids.has(q.id));
                          const allSel = qs.length > 0 && qs.every((q: BankQuestion) => selectedIds.has(q.id));
                          const colorBase = d === "E" ? "text-success" : d === "M" ? "text-amber-500" : "text-destructive";
                          const bgActive = d === "E" ? "bg-success text-primary-foreground" : d === "M" ? "bg-amber-500 text-primary-foreground" : "bg-destructive text-primary-foreground";
                          return (
                            <th key={`${typeId}-${d}`} className="p-0.5 text-center border-b border-border">
                              <button
                                onClick={() => toggleDiffAll(typeId, d)}
                                className={`text-[9px] font-display font-bold px-1 py-0.5 rounded transition-all ${
                                  allSel ? bgActive : `${colorBase} hover:opacity-70`
                                }`}
                                title={allSel ? `${d} 전체 해제` : `${d} 전체 선택`}
                              >
                                {d}
                              </button>
                            </th>
                          );
                        }),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.min(engMaxRows, 60) }, (_, rowIdx) => (
                      <tr key={rowIdx} className="border-b border-border/30">
                        <td className="p-0.5 text-center text-muted-foreground border-r border-border text-[9px]">{rowIdx + 1}</td>
                        {typeIds.map((typeId) =>
                          DIFFICULTIES.map((d) => {
                            const q = engGrid[typeId]?.[d]?.[rowIdx];
                            if (!q) return <td key={`${typeId}-${d}-${rowIdx}`} className="p-0.5 border-r border-border/20" />;
                            const isSelected = selectedIds.has(q.id);
                            const isAlreadyAssigned = alreadyAssignedUids.has(q.id);
                            return (
                              <td key={`${typeId}-${d}-${rowIdx}`} className="p-0.5 text-center border-r border-border/20">
                                {isAlreadyAssigned ? (
                                  <div
                                    className="w-6 h-6 rounded text-[10px] font-semibold mx-auto flex items-center justify-center bg-muted text-muted-foreground/40 cursor-not-allowed line-through"
                                    title="이미 배정된 문제"
                                  >
                                    {q.answer}
                                  </div>
                                ) : (
                                  <div
                                    onMouseDown={(e) => handleCellMouseDown(e, q)}
                                    onMouseEnter={() => handleCellMouseEnter(q)}
                                    onClick={() => {
                                      if (wasAddedOnMouseDownRef.current) {
                                        wasAddedOnMouseDownRef.current = false;
                                        return;
                                      }
                                      toggleProblem(q);
                                    }}
                                    className={`w-6 h-6 rounded text-[10px] font-semibold mx-auto flex items-center justify-center transition-all select-none ${
                                      isSelected
                                        ? "bg-primary text-primary-foreground ring-2 ring-primary/40 scale-110 cursor-pointer"
                                        : "bg-primary/10 hover:bg-primary/25 text-foreground hover:scale-110 cursor-crosshair"
                                    }`}
                                  >
                                    {q.answer}
                                  </div>
                                )}
                              </td>
                            );
                          }),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {mode === "math" && (
            <>
              <div className="flex gap-0 border-b border-border overflow-x-auto">
                {MATH_FILE_TITLES.map((title, i) => (
                  <button
                    key={title}
                    onClick={() => setActiveMathTab(i)}
                    className={`px-4 py-2 text-xs font-display font-semibold border border-b-0 rounded-t-lg transition-all whitespace-nowrap ${
                      activeMathTab === i
                        ? "bg-card text-foreground border-border -mb-px"
                        : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>

              <div className="card-game overflow-x-auto !p-2 max-h-[50vh] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-card z-10">
                    <tr>
                      <th className="sticky left-0 bg-card z-20 p-1 text-left font-display text-muted-foreground border-b border-r border-border w-8">#</th>
                      {MATH_UNITS.map((unit) => {
                        const topics = mathUnitTopics[unit] || [];
                        if (topics.length === 0) return null;
                        const colors = MATH_UNIT_COLORS[unit];
                        const selectable = getSelectableForMathUnit(unit);
                        const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
                        const someSelected = selectable.some((q) => selectedIds.has(q.id));
                        return (
                          <th key={unit} colSpan={topics.length} className={`p-1 text-center border-b border-border ${colors.header}`}>
                            <button
                              onClick={() => toggleMathUnitAll(unit)}
                              className={`w-full rounded px-1 py-0.5 text-[10px] font-display font-semibold transition-all ${
                                allSelected
                                  ? "bg-background/20 text-current"
                                  : someSelected
                                    ? "bg-background/15 text-current"
                                    : "hover:bg-background/10"
                              }`}
                              title={allSelected ? `${unit} 전체 해제` : `${unit} 전체 선택`}
                            >
                              {MATH_UNIT_SHORT[unit] || unit}
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                    <tr>
                      <th className="sticky left-0 bg-card z-20 p-0.5 border-b border-r border-border" />
                      {MATH_UNITS.flatMap((unit) => {
                        const colors = MATH_UNIT_COLORS[unit];
                        return (mathUnitTopics[unit] || []).map((topic, idx, arr) => {
                          const selectable = getSelectableForMathTopic(topic);
                          const allSelected = selectable.length > 0 && selectable.every((q) => selectedIds.has(q.id));
                          const someSelected = selectable.some((q) => selectedIds.has(q.id));
                          return (
                            <th
                              key={`${unit}-${topic}`}
                              className={`p-0.5 text-center border-b border-border ${colors.sub} ${idx === arr.length - 1 ? "border-r" : ""}`}
                            >
                              <button
                                onClick={() => toggleMathTopicAll(topic)}
                                className={`w-full rounded px-1 py-0.5 text-[9px] font-display font-bold transition-all ${
                                  allSelected
                                    ? "bg-background/20 text-current"
                                    : someSelected
                                      ? "bg-background/10 text-current"
                                      : "hover:bg-background/10"
                                }`}
                                title={allSelected ? `Topic ${topic} 전체 해제` : `Topic ${topic} 전체 선택`}
                              >
                                {topic}
                              </button>
                            </th>
                          );
                        });
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: Math.min(mathMaxRows, 80) }, (_, rowIdx) => {
                      const qNum = rowIdx + 1;
                      return (
                        <tr key={qNum} className="border-b border-border/40">
                          <td className="sticky left-0 bg-card z-10 p-0.5 text-center text-muted-foreground border-r border-border text-[9px]">
                            {qNum}
                          </td>
                          {MATH_UNITS.flatMap((unit) => {
                            const colors = MATH_UNIT_COLORS[unit];
                            return (mathUnitTopics[unit] || []).map((topic, idx, arr) => {
                              const q = mathGrid[topic]?.[qNum];
                              if (!q) {
                                return <td key={`${topic}-${qNum}`} className={`p-0.5 border-border/20 ${idx === arr.length - 1 ? "border-r" : ""}`} />;
                              }
                              const isSelected = selectedIds.has(q.id);
                              const isAlreadyAssigned = alreadyAssignedUids.has(q.id);
                              return (
                                <td key={`${topic}-${qNum}`} className={`p-0.5 text-center border-border/20 ${idx === arr.length - 1 ? "border-r" : ""}`}>
                                  {isAlreadyAssigned ? (
                                    <div
                                      className="min-w-[28px] h-6 px-1 rounded text-[10px] font-semibold mx-auto flex items-center justify-center bg-muted text-muted-foreground/40 cursor-not-allowed line-through"
                                      title="이미 배정된 문제"
                                    >
                                      {q.answer}
                                    </div>
                                  ) : (
                                    <div
                                      onMouseDown={(e) => handleCellMouseDown(e, q)}
                                      onMouseEnter={() => handleCellMouseEnter(q)}
                                      onClick={() => {
                                        if (wasAddedOnMouseDownRef.current) {
                                          wasAddedOnMouseDownRef.current = false;
                                          return;
                                        }
                                        toggleProblem(q);
                                      }}
                                      className={`min-w-[28px] h-6 px-1 rounded text-[10px] font-semibold mx-auto flex items-center justify-center transition-all select-none ${
                                        isSelected
                                          ? "bg-primary text-primary-foreground ring-2 ring-primary/40 scale-110 cursor-pointer"
                                          : `${colors.cell} ${colors.text} hover:scale-110 cursor-crosshair`
                                      }`}
                                    >
                                      {q.format === "frq" ? q.answer : q.answer}
                                    </div>
                                  )}
                                </td>
                              );
                            });
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {mode === "past" && (
            <PastExamSelectorPanel
              selectedPast={selectedPast}
              setSelectedPast={setSelectedPast}
              alreadyAssignedUids={alreadyAssignedUids}
            />
          )}
        </div>

        <div className="w-72 shrink-0 space-y-3 sticky top-0 transition-colors rounded-2xl border-2 border-dashed p-4 min-h-[300px] border-border">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm">배정할 문제 ({totalSelected})</h3>
            {totalSelected > 0 && (
              <button
                onClick={() => {
                  setSelectedProblems([]);
                  setSelectedPast([]);
                }}
                className="text-xs text-destructive hover:underline font-body"
              >
                초기화
              </button>
            )}
          </div>

          {totalSelected === 0 ? (
            <div className="text-center py-8">
              <GripVertical className="w-8 h-8 text-muted-foreground/30 mx-auto mb-2" />
              <p className="text-xs text-muted-foreground font-body">
                왼쪽에서 셀을 클릭하거나<br />드래그해서 선택하세요
              </p>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[30vh] overflow-y-auto">
              {selectedProblems.map((q, i) => (
                <div key={q.id} className="flex items-center gap-2 bg-card rounded-lg p-2 border border-border text-xs">
                  <span className="text-muted-foreground font-body w-4 text-center">{i + 1}</span>
                  {q.subject === "math" ? (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary/15 text-primary">
                      {q.format === "frq" ? "FRQ" : "Math"}
                    </span>
                  ) : (
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      q.difficulty === "E" ? "bg-success/20 text-success" :
                      q.difficulty === "M" ? "bg-amber-500/20 text-amber-600" : "bg-destructive/20 text-destructive"
                    }`}>{q.difficulty}</span>
                  )}
                    <span className="font-display font-semibold flex-1 truncate" title={q.subject === "math" ? formatMathQuestionTag(q) : `T${q.questionType}-${q.questionNumber}`}>
                      {q.subject === "math" ? formatMathQuestionTag(q) : `T${q.questionType}-${q.questionNumber}`}
                  </span>
                  <button onClick={() => setPreviewQ(q)} className="text-muted-foreground hover:text-primary">
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setSelectedProblems((prev) => prev.filter((p) => p.id !== q.id))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {selectedPast.map((p, i) => (
                <div key={p.uid} className="flex items-center gap-2 bg-card rounded-lg p-2 border border-border text-xs">
                  <span className="text-muted-foreground font-body w-4 text-center">{selectedProblems.length + i + 1}</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary/15 text-primary">기출</span>
                  <span className="font-display font-semibold flex-1 truncate" title={p.label}>{p.label}</span>
                  <span className="text-[10px] font-bold text-muted-foreground">{p.answer}</span>
                  <button
                    onClick={() => setSelectedPast((prev) => prev.filter((x) => x.uid !== p.uid))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {totalSelected > 0 && (
            <>
              <div className="border-t border-border pt-3 space-y-2">
                <div>
                  <label className="text-xs font-display font-semibold mb-1 block">
                    마감일시 (KST) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="datetime-local"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={`rounded-lg h-9 text-xs font-body ${!dueDate ? "border-red-300" : ""}`}
                  />
                  {!dueDate && (
                    <p className="text-[10px] text-red-500 mt-1">배정하려면 마감일시를 설정해주세요</p>
                  )}
                </div>
                <div>
                  <label className="text-xs font-display font-semibold mb-1 block">메모 (선택)</label>
                  <Input placeholder="숙제 안내..." value={note} onChange={(e) => setNote(e.target.value)} className="rounded-lg h-9 text-xs font-body" />
                </div>
              </div>
              <GameButton
                variant="primary"
                size="sm"
                fullWidth
                onClick={handleSubmit}
                disabled={submitting || !dueDate}
              >
                <Send className="w-4 h-4 inline mr-1" />
                {submitting ? "배정 중..." : `${studentIds.length}명에게 ${totalSelected}문제 배정`}
              </GameButton>
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {previewQ && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
            onClick={() => setPreviewQ(null)}
          >
            <motion.div
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-card rounded-2xl shadow-xl max-w-lg w-full max-h-[70vh] overflow-y-auto p-5 border border-border"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 flex-wrap">
                  {previewQ.subject === "math" ? (
                    <>
                      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-primary/10 text-primary flex items-center gap-1">
                        <Calculator className="w-3 h-3" />
                        {previewQ.format === "frq" ? "Math FRQ" : "Math MCQ"}
                      </span>
                      <span className="text-sm font-display font-semibold">{formatMathQuestionTag(previewQ)}</span>
                    </>
                  ) : (
                    <>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        previewQ.difficulty === "E" ? "bg-success/20 text-success" :
                        previewQ.difficulty === "M" ? "bg-amber-500/20 text-amber-600" : "bg-destructive/20 text-destructive"
                      }`}>
                        {previewQ.difficulty === "E" ? "Easy" : previewQ.difficulty === "M" ? "Medium" : "Hard"}
                      </span>
                      <span className="text-sm font-display font-semibold">
                        Type {previewQ.questionType} #{previewQ.questionNumber}
                      </span>
                    </>
                  )}
                </div>
                <button onClick={() => setPreviewQ(null)} className="text-muted-foreground hover:text-foreground">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {previewQ.passage && (
                <div className="bg-muted/50 rounded-xl p-3 mb-3 text-xs font-body leading-relaxed max-h-32 overflow-y-auto">
                  {previewQ.passage}
                </div>
              )}

              <div className="font-body text-sm mb-3"><MathText text={previewQ.question} /></div>

              {previewQ.passage && (
                <div className="bg-muted/50 rounded-xl p-3 mb-3 text-xs font-body leading-relaxed max-h-32 overflow-y-auto">
                  <MathText text={previewQ.passage} />
                </div>
              )}

              {previewQ.subject === "math" && previewQ.format === "frq" ? (
                <div className="space-y-3 mb-3">
                  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-center">
                    <p className="text-xs font-display text-muted-foreground mb-1">정답</p>
                    <p className="text-2xl font-display font-bold text-primary">{previewQ.answer}</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5 mb-3">
                  {Object.entries(previewQ.choices).map(([letter, text]) => {
                    const isAnswer = previewQ.answer === letter;
                    return (
                      <div key={letter} className={`flex items-center gap-2 p-2 rounded-lg border ${isAnswer ? "border-success bg-success/10" : "border-border"}`}>
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${isAnswer ? "bg-success text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{letter}</span>
                        <span className="text-xs font-body flex-1"><MathText text={text} /></span>
                        {isAnswer && <CheckCircle2 className="w-3.5 h-3.5 text-success" />}
                      </div>
                    );
                  })}
                </div>
              )}

              {previewQ.explanation && (
                <div className="p-3 bg-primary/5 rounded-xl border border-primary/20">
                  <p className="text-xs font-display font-semibold text-primary mb-1">해설</p>
                  <p className="text-xs font-body leading-relaxed">
                    <FormattedExplanation text={previewQ.explanation} correctAnswer={previewQ.answer} />
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface PastPanelProps {
  selectedPast: PastSelection[];
  setSelectedPast: React.Dispatch<React.SetStateAction<PastSelection[]>>;
  alreadyAssignedUids: Set<string>;
}

function PastExamSelectorPanel({ selectedPast, setSelectedPast, alreadyAssignedUids }: PastPanelProps) {
  const [bank, setBank] = useState<PastExamBank | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSheet, setActiveSheet] = useState<PastExamSheet>(PAST_EXAM_SHEETS[0]);
  const [activeTestIdx, setActiveTestIdx] = useState(0);

  useEffect(() => {
    fetch("/pastExamBank.json").then((r) => r.json()).then((d) => { setBank(d); setLoading(false); });
  }, []);

  useEffect(() => setActiveTestIdx(0), [activeSheet]);

  const tests: PastExamTest[] = bank?.[activeSheet] ?? [];
  const colors = PAST_EXAM_SHEET_COLORS[activeSheet];
  const activeTest = tests[activeTestIdx];

  const selectedUidSet = useMemo(() => new Set(selectedPast.map((p) => p.uid)), [selectedPast]);

  const activeTestSelectable = useMemo(() => {
    if (!activeTest) return [] as PastSelection[];

    return activeTest.modules.flatMap((module) =>
      module.questions
        .map((question) => {
          const uid = buildPastUid(activeSheet, activeTestIdx, module.module, question.q);
          return {
            uid,
            label: `${activeTest.title} · ${MODULE_LABELS[module.module] ?? `M${module.module}`} #${question.q}`,
            sheet: activeSheet,
            answer: question.answer,
          };
        })
        .filter((entry) => !alreadyAssignedUids.has(entry.uid)),
    );
  }, [activeSheet, activeTest, activeTestIdx, alreadyAssignedUids]);

  const allActiveTestSelected = activeTestSelectable.length > 0 && activeTestSelectable.every((entry) => selectedUidSet.has(entry.uid));

  const toggleEntireTest = () => {
    if (!activeTestSelectable.length) return;

    setSelectedPast((prev) => {
      if (allActiveTestSelected) {
        const activeUidSet = new Set(activeTestSelectable.map((entry) => entry.uid));
        return prev.filter((entry) => !activeUidSet.has(entry.uid));
      }

      const prevUidSet = new Set(prev.map((entry) => entry.uid));
      const additions = activeTestSelectable.filter((entry) => !prevUidSet.has(entry.uid));
      return [...prev, ...additions];
    });
  };

  const maxQ = useMemo(() => {
    if (!activeTest) return 0;
    return Math.max(0, ...activeTest.modules.map((m) => Math.max(0, ...m.questions.map((q) => q.q))));
  }, [activeTest]);

  const toggleCell = (moduleNum: number, qNum: number, answer: string) => {
    if (!activeTest) return;
    const uid = buildPastUid(activeSheet, activeTestIdx, moduleNum, qNum);
    const label = `${activeTest.title} · ${MODULE_LABELS[moduleNum] ?? `M${moduleNum}`} #${qNum}`;
    setSelectedPast((prev) =>
      prev.some((p) => p.uid === uid)
        ? prev.filter((p) => p.uid !== uid)
        : [...prev, { uid, label, sheet: activeSheet, answer }],
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin w-6 h-6 border-3 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {PAST_EXAM_SHEETS.map((s) => {
          const sc = PAST_EXAM_SHEET_COLORS[s];
          const active = activeSheet === s;
          return (
            <button
              key={s}
              onClick={() => setActiveSheet(s)}
              className={`px-3 py-1 text-xs font-display font-semibold rounded-lg transition-all ${
                active ? sc.header : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>

      {!tests.length ? (
        <div className="card-game p-8 text-center">
          <p className="text-xs font-body text-muted-foreground">이 시트에 등록된 기출 데이터가 없습니다.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {tests.map((t, i) => (
              <button
                key={t.title + i}
                onClick={() => setActiveTestIdx(i)}
                className={`px-2.5 py-1 text-[11px] font-display font-semibold rounded-lg border transition-all ${
                  activeTestIdx === i
                    ? `${colors.header} border-transparent`
                    : "bg-card text-muted-foreground border-border hover:text-foreground"
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>

          {activeTest && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2">
              <div>
                <p className="text-xs font-display font-semibold">{activeTest.title}</p>
                <p className="text-[11px] font-body text-muted-foreground">
                  세트 전체 {activeTestSelectable.length}문항 선택 가능
                </p>
              </div>
              <button
                onClick={toggleEntireTest}
                disabled={activeTestSelectable.length === 0}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-display font-semibold transition-all ${
                  allActiveTestSelected
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-foreground hover:bg-card/80"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {allActiveTestSelected ? "세트 전체 해제" : "세트 전체 선택"}
              </button>
            </div>
          )}

          {activeTest && (
            <div className="card-game !p-2 overflow-x-auto max-h-[55vh] overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-card z-10">
                  <tr>
                    <th className="p-1 text-left font-display text-muted-foreground border-b border-r border-border w-8">#</th>
                    {activeTest.modules.map((m) => (
                      <th
                        key={m.module}
                        className={`p-1 text-center font-display font-semibold border-b border-border ${colors.text}`}
                      >
                        {MODULE_LABELS[m.module] ?? `M${m.module}`}
                        <span className="text-[9px] opacity-70 ml-1">({m.questions.length})</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: maxQ }, (_, rowIdx) => {
                    const qNum = rowIdx + 1;
                    return (
                      <tr key={qNum} className="border-b border-border/40">
                        <td className="p-0.5 text-center text-muted-foreground border-r border-border text-[9px]">
                          {qNum}
                        </td>
                        {activeTest.modules.map((m) => {
                          const q = m.questions.find((x) => x.q === qNum);
                          if (!q) return <td key={m.module} className="p-0.5 border-r border-border/20" />;
                          const uid = buildPastUid(activeSheet, activeTestIdx, m.module, qNum);
                          const isSelected = selectedUidSet.has(uid);
                          const isAlreadyAssigned = alreadyAssignedUids.has(uid);
                          return (
                            <td key={m.module} className="p-0.5 text-center border-r border-border/20">
                              {isAlreadyAssigned ? (
                                <div
                                  className="w-7 h-6 rounded text-[10px] font-semibold mx-auto flex items-center justify-center bg-muted text-muted-foreground/40 cursor-not-allowed line-through"
                                  title="이미 배정된 문제"
                                >
                                  {q.answer}
                                </div>
                              ) : (
                                <button
                                  onClick={() => toggleCell(m.module, qNum, q.answer)}
                                  className={`w-7 h-6 rounded text-[10px] font-semibold mx-auto flex items-center justify-center transition-all ${
                                    isSelected
                                      ? "bg-primary text-primary-foreground ring-2 ring-primary/40 scale-110"
                                      : `${colors.cell} hover:ring-2 ${colors.ring}`
                                  }`}
                                >
                                  <span className={isSelected ? "" : colors.text}>{q.answer}</span>
                                </button>
                              )}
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
