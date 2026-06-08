import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ReactNode } from "react";

const variants = {
  primary: "bg-primary text-primary-foreground shadow-game active:translate-y-1 active:shadow-none",
  accent: "bg-accent text-accent-foreground shadow-game-accent active:translate-y-1 active:shadow-none",
  muted: "bg-muted text-muted-foreground hover:bg-muted/80",
  outline: "border-2 border-border bg-transparent text-foreground hover:bg-muted",
  destructive: "bg-destructive text-destructive-foreground active:translate-y-1",
};

const sizeClasses = {
  sm: "px-4 py-2 text-sm rounded-xl",
  md: "px-6 py-3 text-base rounded-xl",
  lg: "px-8 py-4 text-lg rounded-2xl",
};

interface GameButtonProps {
  variant?: keyof typeof variants;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  fullWidth?: boolean;
}

export default function GameButton({
  variant = "primary",
  size = "md",
  children,
  onClick,
  disabled = false,
  className = "",
  fullWidth = false,
}: GameButtonProps) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "font-display font-semibold transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant],
        sizeClasses[size],
        fullWidth && "w-full",
        className
      )}
    >
      {children}
    </motion.button>
  );
}
