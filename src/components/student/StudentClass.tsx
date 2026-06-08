import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { GraduationCap, ChevronRight } from "lucide-react";
import StudentClassDetail from "./StudentClassDetail";

interface Props {
  profile: Profile;
}

export default function StudentClass({ profile }: Props) {
  const [classes, setClasses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: memberships } = await supabase
        .from("class_members")
        .select("class_id")
        .eq("student_id", profile.user_id);

      if (memberships && memberships.length > 0) {
        const classIds = memberships.map((m) => m.class_id);
        const { data: classData } = await supabase
          .from("classes")
          .select("*")
          .in("id", classIds);
        setClasses(classData || []);
      }
      setLoading(false);
    }
    load();
  }, [profile.user_id]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (selectedClassId) {
    return <StudentClassDetail classId={selectedClassId} onBack={() => setSelectedClassId(null)} />;
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-display font-bold">클래스</h2>
      {classes.length === 0 ? (
        <div className="bg-card border rounded-xl p-8 text-center space-y-3">
          <GraduationCap className="w-10 h-10 mx-auto text-muted-foreground" />
          <p className="text-muted-foreground">아직 배정된 클래스가 없어요.</p>
          <p className="text-xs text-muted-foreground">선생님이 클래스에 초대하면 여기에 표시됩니다.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {classes.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedClassId(c.id)}
              className="w-full text-left bg-card border rounded-xl p-4 hover:border-primary transition-colors flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                {c.color && (
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                )}
                <div>
                  <h3 className="font-bold">{c.name}</h3>
                  {c.description && <p className="text-sm text-muted-foreground mt-0.5">{c.description}</p>}
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
