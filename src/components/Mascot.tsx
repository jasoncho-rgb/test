import { motion } from "framer-motion";
import mascotMain from "@/assets/mascot-main.png";
import mascotHappy from "@/assets/mascot-happy.png";

const sizes = { sm: 64, md: 96, lg: 140 };

interface MascotProps {
  mood?: "happy" | "thinking" | "celebrate";
  size?: "sm" | "md" | "lg";
  message?: string;
  className?: string;
}

const moodImages: Record<string, string> = {
  happy: mascotHappy,
  thinking: mascotMain,
  celebrate: mascotHappy,
};

export default function Mascot({ mood = "happy", size = "md", message, className = "" }: MascotProps) {
  const px = sizes[size];
  const src = moodImages[mood] || mascotMain;

  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      {message && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative bg-card/80 backdrop-blur-sm border border-border rounded-2xl px-4 py-3 toss-shadow max-w-[260px] text-sm font-body text-foreground">
          {message}
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-4 h-4 bg-card/80 border-b border-r border-border rotate-45" />
        </motion.div>
      )}
      <motion.div
        className="animate-float"
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 20 }}
      >
        <img
          src={src}
          alt="말랑 선생님"
          width={px}
          height={px}
          className="object-contain drop-shadow-sm"
          style={{ width: px, height: px }}
        />
      </motion.div>
    </div>
  );
}
