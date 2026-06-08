import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ChevronLeft, Video, Calendar, Megaphone, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import GameButton from "@/components/GameButton";

interface ClassInfo {
  id: string;
  name: string;
  description: string | null;
  schedule_time: string | null;
  zoom_link: string | null;
  color: string | null;
}

interface ClassLog {
  id: string;
  session_date: string;
  session_number: number | null;
  content: string | null;
  homework_assigned: string | null;
  next_plan: string | null;
  notes: string | null;
}

interface Announcement {
  id: string;
  title: string;
  content: string | null;
  created_at: string;
}

interface Props {
  classId: string;
  onBack: () => void;
}

export default function StudentClassDetail({ classId, onBack }: Props) {
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null);
  const [logs, setLogs] = useState<ClassLog[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [classRes, logsRes, annRes] = await Promise.all([
        supabase.from("classes").select("id, name, description, schedule_time, zoom_link, color").eq("id", classId).single(),
        supabase.from("class_logs").select("*").eq("class_id", classId).order("session_date", { ascending: false }),
        supabase.from("class_announcements").select("*").eq("class_id", classId).order("created_at", { ascending: false }),
      ]);
      if (classRes.data) setClassInfo(classRes.data as ClassInfo);
      if (logsRes.data) setLogs(logsRes.data as ClassLog[]);
      if (annRes.data) setAnnouncements(annRes.data as Announcement[]);
      setLoading(false);
    }
    load();
  }, [classId]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  if (!classInfo) return null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl hover:bg-muted transition-colors">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-xl font-display font-bold flex items-center gap-2">
            {classInfo.color && (
              <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: classInfo.color }} />
            )}
            {classInfo.name}
          </h2>
          {classInfo.description && (
            <p className="text-sm text-muted-foreground">{classInfo.description}</p>
          )}
        </div>
      </div>

      {/* Quick Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {classInfo.schedule_time && (
          <div className="bg-card border rounded-xl p-4 flex items-center gap-3">
            <Calendar className="w-5 h-5 text-primary shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground font-semibold">수업 시간</p>
              <p className="text-sm font-medium">{classInfo.schedule_time}</p>
            </div>
          </div>
        )}
        {classInfo.zoom_link && (
          <a
            href={classInfo.zoom_link}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-card border rounded-xl p-4 flex items-center gap-3 hover:border-primary transition-colors"
          >
            <Video className="w-5 h-5 text-blue-500 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground font-semibold">Zoom 링크</p>
              <p className="text-sm font-medium text-primary truncate">수업 입장하기 →</p>
            </div>
          </a>
        )}
      </div>

      {/* Announcements */}
      <div className="space-y-3">
        <h3 className="font-display font-semibold text-base flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-muted-foreground" /> 공지사항
        </h3>
        {announcements.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">공지사항이 없습니다.</p>
        ) : (
          announcements.map((a) => (
            <div key={a.id} className="bg-card border rounded-xl p-4 space-y-1">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">{a.title}</h4>
                <span className="text-xs text-muted-foreground">
                  {new Date(a.created_at).toLocaleDateString("ko-KR")}
                </span>
              </div>
              {a.content && <p className="text-sm text-muted-foreground">{a.content}</p>}
            </div>
          ))
        )}
      </div>

      {/* Class Logs */}
      <div className="space-y-3">
        <h3 className="font-display font-semibold text-base flex items-center gap-2">
          <FileText className="w-4 h-4 text-muted-foreground" /> 수업 로그
        </h3>
        {logs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">수업 로그가 없습니다.</p>
        ) : (
          logs.map((log) => (
            <div key={log.id} className="bg-card border rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-muted-foreground" />
                <span className="font-display font-semibold text-sm">{log.session_date}</span>
                {log.session_number && <Badge variant="secondary" className="text-xs">#{log.session_number}</Badge>}
              </div>
              {log.content && <p className="text-sm">{log.content}</p>}
              {log.homework_assigned && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold">숙제:</span> {log.homework_assigned}
                </p>
              )}
              {log.next_plan && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold">다음 계획:</span> {log.next_plan}
                </p>
              )}
              {log.notes && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-semibold">메모:</span> {log.notes}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
