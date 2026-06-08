import { BookOpen, Calculator, FileText } from "lucide-react";
import StudentQuestionBank from "@/components/student/StudentQuestionBank";
import StudentMathBank from "@/components/student/StudentMathBank";
import StudentPastExamBank from "@/components/student/StudentPastExamBank";

interface Props {
  studentId: string;
}

const SUBSET_PANELS: Array<{ key: string; label: string; icon: typeof BookOpen }> = [
  { key: "eng", label: "English", icon: BookOpen },
  { key: "math", label: "Math", icon: Calculator },
  { key: "past", label: "기출", icon: FileText },
];

export default function StudentProgressSubsets({ studentId }: Props) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
      {SUBSET_PANELS.map((tab) => {
          const Icon = tab.icon;

          return (
            <section
              key={tab.key}
              className="rounded-2xl border border-border bg-card/70 overflow-hidden"
            >
              <div className="flex items-center gap-2 px-4 py-3 border-b border-border bg-muted/30">
                <Icon className="w-4 h-4 text-primary" />
                <span className="text-sm font-display font-semibold">{tab.label}</span>
              </div>

              <div className="p-3">
                {tab.key === "eng" && <StudentQuestionBank studentId={studentId} viewOnly />}
                {tab.key === "math" && <StudentMathBank studentId={studentId} viewOnly />}
                {tab.key === "past" && <StudentPastExamBank studentId={studentId} viewOnly />}
              </div>
            </section>
          );
        })}
    </div>
  );
}