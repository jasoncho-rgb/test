import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, PlayCircle, Lock, BookOpen, Calculator } from "lucide-react";
import { LECTURE_COURSES, LectureCourse } from "@/data/lectureCurriculum";

/**
 * Shared 인강 (Online Lectures) view.
 * - List view: 4 course cards
 * - Detail view: clicked course shows its sub-topic list
 * Lectures themselves are placeholders ("준비 중").
 */
export default function LecturesView() {
  const [active, setActive] = useState<LectureCourse | null>(null);

  if (active) {
    const SubjectIcon = active.subject === "Math" ? Calculator : BookOpen;
    return (
      <div className="space-y-4">
        <button
          onClick={() => setActive(null)}
          className="flex items-center gap-1 text-sm font-body text-muted-foreground hover:text-foreground transition-colors"
        >
          <ChevronLeft className="w-4 h-4" /> 강좌 목록으로
        </button>

        <div className="card-game p-6">
          <div className="flex items-center gap-3 mb-1">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <SubjectIcon className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-display font-bold">{active.title}</h2>
              <p className="text-sm text-muted-foreground font-body">
                {active.subtitle} · 총 {active.topics.length}개 강의
              </p>
            </div>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid gap-2"
        >
          {active.topics.map((topic, i) => (
            <button
              key={topic}
              disabled
              className="card-game p-4 flex items-center gap-3 text-left opacity-70 cursor-not-allowed hover:opacity-80 transition-opacity"
            >
              <span className="w-8 h-8 rounded-xl bg-muted flex items-center justify-center text-xs font-display font-bold text-muted-foreground shrink-0">
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-display font-semibold truncate">{topic}</p>
                <p className="text-[11px] text-muted-foreground font-body">강의 준비 중</p>
              </div>
              <Lock className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>
          ))}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-display font-bold">인강</h2>
        <p className="text-sm text-muted-foreground font-body">강좌를 선택하면 세부 강의 목차가 열립니다.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <AnimatePresence>
          {LECTURE_COURSES.map((c, i) => {
            const SubjectIcon = c.subject === "Math" ? Calculator : BookOpen;
            const colorClass = c.subject === "Math"
              ? "bg-blue-500/10 text-blue-600"
              : "bg-amber-500/10 text-amber-600";
            return (
              <motion.button
                key={c.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                onClick={() => setActive(c)}
                className="card-game p-5 text-left hover:scale-[1.01] transition-transform"
              >
                <div className="flex items-start gap-4">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${colorClass}`}>
                    <SubjectIcon className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-body text-muted-foreground uppercase tracking-wider">
                      {i + 1}. {c.subject}
                    </p>
                    <h3 className="text-base font-display font-bold">{c.title}</h3>
                    <p className="text-xs text-muted-foreground font-body">{c.subtitle}</p>
                    <div className="flex items-center gap-1 mt-2 text-xs text-primary font-body font-semibold">
                      <PlayCircle className="w-3.5 h-3.5" />
                      <span>{c.topics.length}개 강의</span>
                    </div>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
