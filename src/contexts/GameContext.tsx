import React, { createContext, useContext, useState, ReactNode } from "react";
import { sampleQuestions, SATQuestion } from "@/data/sampleQuestions";

export type ScreenName =
  | "roleSelect"
  | "onboarding"
  | "dashboard"
  | "question"
  | "submission"
  | "blindReview"
  | "reveal"
  | "feedback"
  | "progress"
  | "questionBank";

export type UserRole = "student" | "tutor" | "academy" | null;

export interface UserAnswer {
  questionId: string;
  selected: string;
  isCorrect: boolean;
}

export interface BlindReviewMark {
  questionId: string;
  changedAnswer?: string;
  selfAssessment: "wrong" | "right" | null;
  confidence: number;
}

interface GameState {
  screen: ScreenName;
  role: UserRole;
  userName: string;
  targetScore: number;
  currentScore: number;
  testDate: string;
  onboarded: boolean;
  coins: number;
  xp: number;
  streak: number;
  level: number;
  questions: SATQuestion[];
  currentQuestionIndex: number;
  userAnswers: UserAnswer[];
  blindReviewMarks: BlindReviewMark[];
  reviewIndex: number;
  hintsUsed: Record<string, string[]>;
}

interface GameContextType extends GameState {
  setScreen: (screen: ScreenName) => void;
  setRole: (role: UserRole) => void;
  setUserName: (name: string) => void;
  setTargetScore: (s: number) => void;
  setCurrentScore: (s: number) => void;
  setTestDate: (d: string) => void;
  setOnboarded: (v: boolean) => void;
  addCoins: (n: number) => void;
  spendCoins: (n: number) => boolean;
  addXp: (n: number) => void;
  setCurrentQuestionIndex: (i: number) => void;
  addUserAnswer: (a: UserAnswer) => void;
  addBlindReviewMark: (m: BlindReviewMark) => void;
  setReviewIndex: (i: number) => void;
  useHint: (questionId: string, hintType: string) => void;
  resetGame: () => void;
}

const GameContext = createContext<GameContextType | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<ScreenName>("roleSelect");
  const [role, setRole] = useState<UserRole>(null);
  const [userName, setUserName] = useState("");
  const [targetScore, setTargetScore] = useState(1400);
  const [currentScore, setCurrentScore] = useState(1000);
  const [testDate, setTestDate] = useState("");
  const [onboarded, setOnboarded] = useState(false);
  const [coins, setCoins] = useState(100);
  const [xp, setXp] = useState(0);
  const [streak, setStreak] = useState(3);
  const [level, setLevel] = useState(2);
  const [questions] = useState<SATQuestion[]>(sampleQuestions);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState<UserAnswer[]>([]);
  const [blindReviewMarks, setBlindReviewMarks] = useState<BlindReviewMark[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [hintsUsed, setHintsUsed] = useState<Record<string, string[]>>({});

  const addCoins = (n: number) => setCoins((c) => c + n);
  const spendCoins = (n: number) => {
    if (coins < n) return false;
    setCoins((c) => c - n);
    return true;
  };
  const addXp = (n: number) => setXp((x) => x + n);
  const addUserAnswer = (a: UserAnswer) => setUserAnswers((prev) => [...prev, a]);
  const addBlindReviewMark = (m: BlindReviewMark) => setBlindReviewMarks((prev) => [...prev, m]);
  const useHint = (questionId: string, hintType: string) => {
    setHintsUsed((prev) => ({
      ...prev,
      [questionId]: [...(prev[questionId] || []), hintType],
    }));
  };
  const resetGame = () => {
    setUserAnswers([]);
    setBlindReviewMarks([]);
    setReviewIndex(0);
    setCurrentQuestionIndex(0);
    setHintsUsed({});
  };

  return (
    <GameContext.Provider
      value={{
        screen, setScreen,
        role, setRole,
        userName, setUserName,
        targetScore, setTargetScore,
        currentScore, setCurrentScore,
        testDate, setTestDate,
        onboarded, setOnboarded,
        coins, addCoins, spendCoins,
        xp, addXp,
        streak, level,
        questions,
        currentQuestionIndex, setCurrentQuestionIndex,
        userAnswers, addUserAnswer,
        blindReviewMarks, addBlindReviewMark,
        reviewIndex, setReviewIndex,
        hintsUsed, useHint,
        resetGame,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used within GameProvider");
  return ctx;
}
