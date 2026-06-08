import React from "react";

/**
 * Formats explanation text:
 * - **Choice X** for correct answer → bold + blue (primary)
 * - **Choice X** for wrong answers → bold + red (destructive)
 * - Line breaks between each "**Choice X**" block
 */
export function FormattedExplanation({
  text,
  correctAnswer,
  className = "",
}: {
  text: string;
  correctAnswer?: string;
  className?: string;
}) {
  if (!text) return null;

  // Split on **Choice X** patterns, keeping the delimiter
  const parts = text.split(/(\*\*Choice [A-D]\*\*)/g);

  const elements: React.ReactNode[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const choiceMatch = part.match(/^\*\*Choice ([A-D])\*\*$/);

    if (choiceMatch) {
      const letter = choiceMatch[1];
      // Determine if correct: use correctAnswer prop, or check the text after this match
      let isCorrect = false;
      if (correctAnswer) {
        isCorrect = letter === correctAnswer;
      } else {
        // Fallback: check if next text part says "best answer" vs "incorrect"
        const nextPart = parts[i + 1] || "";
        isCorrect = /is the best/.test(nextPart);
      }

      // Add line break before each choice block (except at very start of text)
      const prevContent = parts.slice(0, i).join("").trim();
      if (prevContent.length > 0) {
        elements.push(<br key={`br-${i}`} />);
        elements.push(<br key={`br2-${i}`} />);
      }

      elements.push(
        <span
          key={`choice-${i}`}
          className={`font-bold ${isCorrect ? "text-primary" : "text-destructive"}`}
        >
          Choice {letter}
        </span>
      );
    } else if (part) {
      elements.push(<span key={`text-${i}`}>{part}</span>);
    }
  }

  return <span className={className}>{elements}</span>;
}
