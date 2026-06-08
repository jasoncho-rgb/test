// Digital SAT R&W concordance table — linear interpolation from 0→200 to 54→800
const concordancePoints = [
  [0, 200],
  [10, 330],
  [20, 430],
  [30, 520],
  [40, 610],
  [47, 680],
  [54, 800],
];

export function rawToScaledScore(rawScore: number): number {
  if (rawScore <= 0) return 200;
  if (rawScore >= 54) return 800;

  for (let i = 0; i < concordancePoints.length - 1; i++) {
    const [x0, y0] = concordancePoints[i];
    const [x1, y1] = concordancePoints[i + 1];
    if (rawScore >= x0 && rawScore <= x1) {
      const t = (rawScore - x0) / (x1 - x0);
      return Math.round(y0 + t * (y1 - y0));
    }
  }
  return 200;
}

export const questionTypes = [
  { id: 1, name: "Evidence" },
  { id: 2, name: "Central Ideas" },
  { id: 3, name: "Inferences" },
  { id: 4, name: "Words in Context" },
  { id: 5, name: "Structure & Purpose" },
  { id: 6, name: "Cross-Text" },
  { id: 7, name: "Transitions" },
  { id: 8, name: "Rhetorical Synthesis" },
  { id: 9, name: "Form & Structure" },
  { id: 10, name: "Boundaries" },
];
