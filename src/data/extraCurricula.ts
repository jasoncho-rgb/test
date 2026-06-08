import type { CurriculumSubTab } from "@/components/CurriculumPlaceholderView";
import { GRAMMAR_CHAPTERS } from "@/data/grammarChapters";

/* ── 영어 기초 ─────────────────────────────── */
export const ENG_BASICS_TABS: CurriculumSubTab[] = [
  {
    key: "grammar",
    label: "1. 문법",
    groups: [
      {
        heading: "▶ 기초·2학년 과정 (CH.1 ~ CH.19)",
        topics: GRAMMAR_CHAPTERS.filter((c) => c.num <= 19).map((c) => ({
          label: `CH.${c.num} ${c.title}`,
          content: c.content,
        })),
      },
      {
        heading: "▶ 3학년 심화 과정 (CH.20 ~ CH.29)",
        topics: GRAMMAR_CHAPTERS.filter((c) => c.num >= 20).map((c) => ({
          label: `CH.${c.num} ${c.title}`,
          content: c.content,
        })),
      },
    ],
  },
  { key: "syntax", label: "2. 구문 독해", topics: ["구문 독해 커리큘럼 준비 중"] },
  { key: "writing", label: "3. 영작", topics: ["영작 커리큘럼 준비 중"] },
];

/* ── TOEFL ─────────────────────────────────── */
export const TOEFL_TABS: CurriculumSubTab[] = [
  { key: "reading", label: "1. Reading", topics: ["TOEFL Reading 커리큘럼 준비 중"] },
  { key: "listening", label: "2. Listening", topics: ["TOEFL Listening 커리큘럼 준비 중"] },
  { key: "writing", label: "3. Writing", topics: ["TOEFL Writing 커리큘럼 준비 중"] },
  { key: "speaking", label: "4. Speaking", topics: ["TOEFL Speaking 커리큘럼 준비 중"] },
];

/* ── ACT ───────────────────────────────────── */
export const ACT_TABS: CurriculumSubTab[] = [
  { key: "english", label: "1. English", topics: ["ACT English 커리큘럼 준비 중"] },
  { key: "math", label: "2. Math", topics: ["ACT Math 커리큘럼 준비 중"] },
  { key: "reading", label: "3. Reading", topics: ["ACT Reading 커리큘럼 준비 중"] },
  { key: "science", label: "4. Science", topics: ["ACT Science 커리큘럼 준비 중"] },
  { key: "writing", label: "5. Writing", topics: ["ACT Writing 커리큘럼 준비 중"] },
];

/* ── AP ────────────────────────────────────── */
export const AP_TABS: CurriculumSubTab[] = [
  {
    key: "science",
    label: "🔬 Science",
    topics: [
      "AP Biology",
      "AP Chemistry",
      "AP Environmental Science",
      "AP Physics 1: Algebra-Based",
      "AP Physics 2: Algebra-Based",
      "AP Physics C: Electricity & Magnetism",
      "AP Physics C: Mechanics",
    ],
  },
  {
    key: "math-cs",
    label: "➕ Math & CS",
    topics: [
      "AP Calculus AB",
      "AP Calculus BC",
      "AP Precalculus (2024년 신설)",
      "AP Statistics",
      "AP Computer Science A",
      "AP Computer Science Principles",
    ],
  },
  {
    key: "english",
    label: "📖 English",
    topics: [
      "AP English Language and Composition",
      "AP English Literature and Composition",
    ],
  },
  {
    key: "history",
    label: "🌍 History & Social Studies",
    topics: [
      "AP African American Studies (2025년 신설)",
      "AP Comparative Government & Politics",
      "AP Economics: Macro",
      "AP Economics: Micro",
      "AP European History",
      "AP Human Geography",
      "AP Psychology",
      "AP U.S. Government & Politics",
      "AP U.S. History",
      "AP World History: Modern",
    ],
  },
  {
    key: "arts",
    label: "🎨 Arts",
    topics: [
      "AP Art History",
      "AP Music Theory",
      "AP Drawing",
      "AP 2-D Art & Design",
      "AP 3-D Art & Design",
    ],
  },
  {
    key: "world-languages",
    label: "🌐 World Languages",
    topics: [
      "AP Chinese Language & Culture",
      "AP French Language & Culture",
      "AP German Language & Culture",
      "AP Italian Language & Culture",
      "AP Japanese Language & Culture",
      "AP Latin",
      "AP Spanish Language & Culture",
      "AP Spanish Literature & Culture",
    ],
  },
];

