import "katex/dist/katex.min.css";

import { Fragment } from "react";
import { BlockMath, InlineMath } from "react-katex";

import { tokenizeMathText } from "@/lib/mathText";

interface MathTextProps {
  text?: string | null;
  className?: string;
}

export function MathText({ text, className }: MathTextProps) {
  const tokens = tokenizeMathText(text || "");

  if (!tokens.length) {
    return text ? <span className={className}>{text}</span> : null;
  }

  return (
    <span className={className}>
      {tokens.map((token, index) => {
        if (token.type === "graph") {
          return (
            <span key={`${token.type}-${index}`} className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-display font-semibold text-muted-foreground">
              {token.value}
            </span>
          );
        }

        if (token.type === "math") {
          return token.displayMode ? (
            <span key={`${token.type}-${index}`} className="my-2 block overflow-x-auto">
              <BlockMath math={token.value} errorColor="hsl(var(--destructive))" />
            </span>
          ) : (
            <InlineMath key={`${token.type}-${index}`} math={token.value} errorColor="hsl(var(--destructive))" />
          );
        }

        return <Fragment key={`${token.type}-${index}`}>{token.value}</Fragment>;
      })}
    </span>
  );
}