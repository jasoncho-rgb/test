import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Profile } from "@/hooks/useProfile";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Camera, Save } from "lucide-react";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile & { subject?: string | null };
  onUpdated: () => void;
}

export default function AdminProfileDialog({ open, onOpenChange, profile, onUpdated }: Props) {
  const [displayName, setDisplayName] = useState(profile.display_name || "");
  const [subject, setSubject] = useState((profile as any).subject || "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatar_url || "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${profile.user_id}/avatar-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      setAvatarUrl(data.publicUrl);
      toast.success("사진이 업로드되었습니다");
    } catch (err: any) {
      toast.error("업로드 실패: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: displayName, subject, avatar_url: avatarUrl } as any)
      .eq("user_id", profile.user_id);
    setSaving(false);
    if (error) {
      toast.error("저장 실패");
    } else {
      toast.success("프로필이 저장되었습니다");
      onUpdated();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display">관리자 프로필 수정</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          {/* Avatar */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <div className="w-24 h-24 rounded-full overflow-hidden bg-primary/10 flex items-center justify-center">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-3xl font-display font-bold text-primary">
                    {(displayName || "?")[0]}
                  </span>
                )}
              </div>
              <label className="absolute bottom-0 right-0 p-2 rounded-full bg-primary text-primary-foreground cursor-pointer hover:bg-primary/90 transition-colors shadow-md">
                <Camera className="w-4 h-4" />
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} disabled={uploading} />
              </label>
            </div>
            {uploading && <p className="text-xs text-muted-foreground">업로드 중...</p>}
          </div>

          {/* Name */}
          <div className="space-y-2">
            <Label className="text-sm font-display font-semibold">이름</Label>
            <Input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="이름" className="rounded-xl" />
          </div>

          {/* Subject */}
          <div className="space-y-2">
            <Label className="text-sm font-display font-semibold">담당 과목</Label>
            <Input value={subject} onChange={e => setSubject(e.target.value)} placeholder="예: SAT R&W, 영어 기초" className="rounded-xl" />
          </div>

          <button
            onClick={handleSave}
            disabled={saving || uploading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-display font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "저장 중..." : "저장"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
