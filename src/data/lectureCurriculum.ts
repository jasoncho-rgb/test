/**
 * 인강 (Online Lecture) curriculum structure.
 * 4 courses, each with sub-topics. Lectures themselves are coming soon.
 */

export interface LectureCourse {
  id: string;
  title: string;
  subtitle: string;
  language: "Eng" | "Kor";
  subject: "English" | "Math";
  topics: string[];
}

const ENG_TOPICS = [
  "Command of Evidence",
  "Main Ideas and Detail",
  "Inference",
  "Word in Contexts",
  "Structure and Purpose",
  "Text Connection",
  "Transitions",
  "Research Notes",
  "Grammar 1 (Form, Structure, and Sense)",
  "Grammar 2 (Punctuation)",
];

const MATH_TOPICS = [
  // Unit 1: Algebra (8)
  "1.1 Solving linear equations and inequalities",
  "1.2 Linear equation word problems",
  "1.3 Linear relationship word problems",
  "1.4 Graphs of linear equations and functions",
  "1.5 Solving systems of linear equations",
  "1.6 Systems of linear equations word problems",
  "1.7 Linear inequality word problems",
  "1.8 Graphs of linear systems and inequalities",
  // Unit 2: Problem Solving and Data Analysis (10)
  "2.1 Ratios, rates, and proportions",
  "2.2 Unit conversion",
  "2.3 Percentages",
  "2.4 Center, spread, and shape of distributions",
  "2.5 Data representations",
  "2.6 Scatterplots",
  "2.7 Linear and exponential growth",
  "2.8 Probability and relative frequency",
  "2.9 Data inferences",
  "2.10 Evaluating statistical claims",
  // Unit 3: Advanced Math (13)
  "3.1 Factoring quadratic and polynomial expressions",
  "3.2 Radicals and rational exponents",
  "3.3 Operations with polynomials",
  "3.4 Operations with rational expressions",
  "3.5 Nonlinear functions",
  "3.6 Isolating quantities",
  "3.7 Solving quadratic equations",
  "3.8 Linear and quadratic systems",
  "3.9 Radical, rational, and absolute value equations",
  "3.10 Quadratic and exponential word problems",
  "3.11 Quadratic graphs",
  "3.12 Exponential graphs",
  "3.13 Polynomial and other nonlinear graphs",
  // Unit 4: Geometry and Trigonometry (6)
  "4.1 Area and volume",
  "4.2 Congruence, similarity, and angle relationships",
  "4.3 Right triangle trigonometry",
  "4.4 Circle theorems",
  "4.5 Unit circle trigonometry",
  "4.6 Circle equations",
];

export const LECTURE_COURSES: LectureCourse[] = [
  {
    id: "dsat-eng-en",
    title: "DSAT English",
    subtitle: "English ver.",
    language: "Eng",
    subject: "English",
    topics: ENG_TOPICS,
  },
  {
    id: "dsat-eng-ko",
    title: "DSAT English",
    subtitle: "Korean ver.",
    language: "Kor",
    subject: "English",
    topics: ENG_TOPICS,
  },
  {
    id: "dsat-math-en",
    title: "DSAT Math",
    subtitle: "English ver.",
    language: "Eng",
    subject: "Math",
    topics: MATH_TOPICS,
  },
  {
    id: "dsat-math-ko",
    title: "DSAT Math",
    subtitle: "Korean ver.",
    language: "Kor",
    subject: "Math",
    topics: MATH_TOPICS,
  },
];
