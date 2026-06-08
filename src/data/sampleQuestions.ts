export interface SATQuestion {
  id: string;
  passage: string;
  question: string;
  choices: { label: string; text: string }[];
  answer: string;
  explanation: string;
  logicBreakdown: string;
  choiceExplanations: Record<string, string>;
  topic: string;
  difficulty: "E" | "M" | "H";
  questionLabel: string;
  questionType: number;
}

export const sampleQuestions: SATQuestion[] = [
  {
    id: "sq1",
    passage:
      "A recent study examined bicycle lane usage across several major cities. The data showed that cities investing in protected bike lanes saw a 47% increase in daily cyclists, while cities with only painted lanes saw a 12% increase. Researchers concluded that the type of infrastructure significantly influences adoption rates.",
    question: "Which finding, if true, would most directly support the researchers' conclusion?",
    choices: [
      { label: "A", text: "Cities with protected lanes also had lower accident rates for cyclists." },
      { label: "B", text: "The cost of building protected lanes was significantly higher than painted lanes." },
      { label: "C", text: "When painted lanes were upgraded to protected lanes, cyclist numbers increased by 35%." },
      { label: "D", text: "Some cities with no bike lanes had higher cycling rates than cities with painted lanes." },
    ],
    answer: "C",
    explanation:
      "Choice C directly supports the conclusion because it shows that changing only the infrastructure type (from painted to protected) led to increased cycling, isolating the variable.",
    logicBreakdown:
      "The claim is that infrastructure TYPE matters. We need evidence that directly links a change in type to a change in outcome. C does exactly this — same city, different lane type, different result.",
    choiceExplanations: {
      A: "Lower accident rates may be a benefit but don't directly show that infrastructure type drives adoption.",
      B: "Cost information is irrelevant to whether infrastructure type influences cycling rates.",
      C: "Correct — directly shows that upgrading the type of lane increased cyclists, supporting the causal claim.",
      D: "This would actually weaken the conclusion by suggesting other factors matter more than infrastructure.",
    },
    topic: "Data Interpretation",
    difficulty: "E",
    questionLabel: "Type 3 · E · #1",
    questionType: 3,
  },
  {
    id: "sq2",
    passage:
      'Booker T. Whatley, an innovative horticulturist, proposed a "clientele membership club" model for small farms. In this system, customers would pay an annual fee to pick their own produce. Whatley argued that this model would _______ the financial uncertainties that typically hinder small-scale farmers.',
    question: "Which choice completes the text with the most logical and precise word?",
    choices: [
      { label: "A", text: "hinder" },
      { label: "B", text: "alleviate" },
      { label: "C", text: "generate" },
      { label: "D", text: "disguise" },
    ],
    answer: "B",
    explanation:
      "The passage describes a model designed to help small farmers. 'Alleviate' means to reduce or lessen, which fits the context of reducing financial uncertainties.",
    logicBreakdown:
      "Context clue: the model is presented positively ('innovative') and involves prepayment. The blank needs a word meaning 'reduce/solve' the financial uncertainties.",
    choiceExplanations: {
      A: "'Hinder' means to obstruct — the sentence already uses it for what happens to farmers. Using it again would be circular.",
      B: "Correct — 'alleviate' means to make less severe, fitting the idea of reducing financial uncertainties through prepayment.",
      C: "'Generate' means to create — this would mean the model creates uncertainties, opposite of the intended meaning.",
      D: "'Disguise' means to hide — the model aims to solve problems, not hide them.",
    },
    topic: "Words in Context",
    difficulty: "E",
    questionLabel: "Type 4 · E · #5",
    questionType: 4,
  },
  {
    id: "sq3",
    passage:
      "After months of deliberation, the committee _______ announced its decision to restructure the department's budget allocation process, effective immediately.",
    question: "Which choice completes the text so that it conforms to the conventions of Standard English?",
    choices: [
      { label: "A", text: "have finally" },
      { label: "B", text: "has finally" },
      { label: "C", text: "are finally" },
      { label: "D", text: "finally have" },
    ],
    answer: "B",
    explanation:
      "'Committee' is a collective noun treated as singular in American English. Therefore, it takes the singular verb 'has.'",
    logicBreakdown:
      "Subject-verb agreement: 'committee' = singular collective noun → singular verb. 'Has finally' is the only option with correct singular agreement and proper adverb placement.",
    choiceExplanations: {
      A: "'Have' is plural — doesn't agree with singular 'committee.'",
      B: "Correct — 'has' agrees with singular 'committee,' and 'finally' is properly placed.",
      C: "'Are' is plural and wrong tense — 'announced' needs a helping verb for present perfect.",
      D: "'Have' is plural, and the adverb placement is awkward.",
    },
    topic: "Form & Structure",
    difficulty: "M",
    questionLabel: "Type 9 · M · #12",
    questionType: 9,
  },
];
