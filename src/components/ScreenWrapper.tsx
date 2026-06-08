import { motion } from "framer-motion";
import { ReactNode } from "react";

export default function ScreenWrapper({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={`min-h-screen flex flex-col items-center justify-center px-4 py-8 ${className}`}
    >
      {children}
    </motion.div>
  );
}
