import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Save, ExternalLink } from "lucide-react";
import { toast } from "sonner";

const COURSES = ["Foundation", "Medium", "Advanced"] as const;

interface Props {
  studentId: string;
}

export default function StudentGoodnotesManager({ studentId }: Props) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("goodnotes_links")
      .select("course, link")
      .eq("student_id", studentId)
      .then(({ data }) => {
        if (data) {
          const map: Record<string, string> = {};
          for (const row of data) map[row.course] = row.link;
          setLinks(map);
        }
      });
  }, [studentId]);

  const handleSave = async (course: string) => {
    const link = links[course]?.trim();
    if (!link) return;
    setSaving(course);
    const { error } = await supabase
      .from("goodnotes_links")
      .upsert(
        { student_id: studentId, course, link },
        { onConflict: "student_id,course" }
      );
    setSaving(null);
    if (error) {
      toast.error("저장 실패");
    } else {
      toast.success(`${course} 링크가 저장되었습니다.`);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="font-display font-bold text-sm">📒 GoodNotes 링크 관리</h3>
      <p className="text-xs text-muted-foreground font-body">
        코스별 GoodNotes 링크를 설정하면 블라인드 리뷰 시 해당 코스의 노트가 표시됩니다.
      </p>
      {COURSES.map(course => (
        <div key={course} className="card-game !p-4 space-y-2">
          <label className="text-xs font-display font-semibold text-muted-foreground">{course}</label>
          <div className="flex gap-2">
            <Input
              value={links[course] || ""}
              onChange={e => setLinks(prev => ({ ...prev, [course]: e.target.value }))}
              placeholder="https://web.goodnotes.com/s/..."
              className="rounded-xl text-sm flex-1"
            />
            <button
              onClick={() => handleSave(course)}
              disabled={saving === course || !links[course]?.trim()}
              className="px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
            </button>
            {links[course] && (
              <a
                href={links[course]}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 flex items-center"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
