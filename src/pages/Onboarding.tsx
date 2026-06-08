import { useState } from "react";
import { useGame } from "@/contexts/GameContext";
import ScreenWrapper from "@/components/ScreenWrapper";
import Mascot from "@/components/Mascot";
import GameButton from "@/components/GameButton";
import { Input } from "@/components/ui/input";
import { motion, AnimatePresence } from "framer-motion";

const targetOptions = [1200, 1300, 1400, 1500, 1600];

export default function Onboarding() {
  const { setScreen, setUserName, setTargetScore, setCurrentScore, setTestDate, setOnboarded, userName } = useGame();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(userName);
  const [target, setTarget] = useState(1400);
  const [current, setCurrent] = useState(1000);
  const [date, setDate] = useState("");

  const next = () => {
    if (step === 0) { setUserName(name); setStep(1); }
    else if (step === 1) { setTargetScore(target); setStep(2); }
    else if (step === 2) { setCurrentScore(current); setStep(3); }
    else { setTestDate(date); setOnboarded(true); setScreen("dashboard"); }
  };

  return (
    <ScreenWrapper>
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`w-2.5 h-2.5 rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-border"}`} />
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="space-y-6">
            {step === 0 && (
              <>
                <Mascot mood="happy" size="md" message="What's your name? 🎉" />
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">Display Name</label>
                  <Input placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-xl h-12 font-body" />
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <Mascot mood="thinking" size="md" message="Pick your target SAT score! 🎯" />
                <div>
                  <label className="text-sm font-display font-semibold mb-3 block">Target Score</label>
                  <div className="grid grid-cols-3 gap-2">
                    {targetOptions.map((s) => (
                      <button key={s} onClick={() => setTarget(s)} className={`py-3 rounded-xl font-display font-bold text-lg transition-all ${target === s ? "bg-primary text-primary-foreground shadow-game" : "bg-muted text-foreground hover:bg-secondary"}`}>{s}</button>
                    ))}
                  </div>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <Mascot mood="thinking" size="md" message="Where are you at right now? 📊" />
                <div>
                  <label className="text-sm font-display font-semibold mb-3 block">Current Score (estimate)</label>
                  <input type="range" min={800} max={1600} step={10} value={current} onChange={(e) => setCurrent(Number(e.target.value))} className="w-full accent-primary" />
                  <div className="flex justify-between text-sm text-muted-foreground font-body mt-1">
                    <span>800</span>
                    <span className="font-display font-bold text-lg text-primary">{current}</span>
                    <span>1600</span>
                  </div>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <Mascot mood="celebrate" size="md" message="When's your test date? 📅" />
                <div>
                  <label className="text-sm font-display font-semibold mb-1.5 block">Test Date</label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-xl h-12 font-body" />
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
        <GameButton variant="primary" size="lg" fullWidth onClick={next} disabled={step === 0 && !name.trim()}>
          {step < 3 ? "Next →" : "Let's Go! 🚀"}
        </GameButton>
      </div>
    </ScreenWrapper>
  );
}
