import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, Lock, BookOpen } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export interface CurriculumTopicObject {
  label: string;
  /** Markdown content. When provided, the topic becomes clickable and opens an in-place reader. */
  content?: string;
}

export type CurriculumTopic = string | CurriculumTopicObject;

export interface CurriculumGroup {
  /** Optional category heading (with emoji), e.g. "🔬 Science" */
  heading?: string;
  topics: CurriculumTopic[];
}

export interface CurriculumSubTab {
  key: string;
  label: string;
  /** When provided, the sub-tab opens into a list of (categorized) topics. */
  groups?: CurriculumGroup[];
  /** Simple flat topic list (alternative to groups). */
  topics?: CurriculumTopic[];
}

interface Props {
  title: string;
  description?: string;
  subTabs: CurriculumSubTab[];
}

function normalize(t: CurriculumTopic): CurriculumTopicObject {
  return typeof t === "string" ? { label: t } : t;
}

/**
 * Generic placeholder/curriculum view for: 영어 기초, 토플, ACT, AP …
 * If a topic includes `content`, the card becomes clickable and opens
 * an in-place markdown reader.
 */
export default function CurriculumPlaceholderView({ title, description, subTabs }: Props) {
  const [activeKey, setActiveKey] = useState<string>(subTabs[0]?.key ?? "");
  const [openTopic, setOpenTopic] = useState<CurriculumTopicObject | null>(null);
  const active = subTabs.find((t) => t.key === activeKey) ?? subTabs[0];

  if (!active) return null;

  const groups: CurriculumGroup[] =
    active.groups && active.groups.length > 0
      ? active.groups
      : [{ topics: active.topics ?? [] }];

  // Reader view
  if (openTopic && openTopic.content) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setOpenTopic(null)}
            className="inline-flex items-center gap-1.5 text-sm font-display font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="w-4 h-4" /> 목록으로
          </button>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <BookOpen className="w-3.5 h-3.5" />
            {title} · {active.label}
          </div>
        </div>

        <motion.article
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="card-game p-6 md:p-8"
        >
          <h2 className="text-xl md:text-2xl font-display font-bold mb-3">{openTopic.label}</h2>
          <div className="prose prose-sm md:prose-base max-w-none font-body
                          prose-headings:font-display prose-headings:text-foreground
                          prose-h1:text-xl prose-h2:text-lg prose-h3:text-base
                          prose-headings:mt-4 prose-headings:mb-2
                          prose-p:my-2 prose-p:leading-relaxed prose-p:text-foreground/90
                          prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5
                          prose-hr:my-3 prose-hr:border-border/40
                          prose-strong:text-foreground prose-strong:font-semibold
                          prose-blockquote:my-2 prose-blockquote:py-1 prose-blockquote:border-l-primary prose-blockquote:bg-muted/40 prose-blockquote:rounded-r-lg prose-blockquote:not-italic
                          prose-table:text-sm prose-th:bg-muted/40 prose-td:align-top
                          prose-code:bg-muted prose-code:px-1 prose-code:rounded">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                table: ({ node, children, ...props }: any) => {
                  const thead = node?.children?.find((c: any) => c.tagName === "thead");
                  const tbody = node?.children?.find((c: any) => c.tagName === "tbody");
                  const headRow = thead?.children?.find((c: any) => c.tagName === "tr");
                  const headCells = headRow?.children?.filter((c: any) => c.tagName === "th") ?? [];
                  const bodyRows = tbody?.children?.filter((c: any) => c.tagName === "tr") ?? [];
                  const maxBodyCols = bodyRows.reduce(
                    (m: number, r: any) =>
                      Math.max(m, (r.children?.filter((c: any) => c.tagName === "td") ?? []).length),
                    0
                  );
                  const totalCols = Math.max(headCells.length, maxBodyCols);

                  // Single-column table → "formula highlight" box
                  if (totalCols <= 1) {
                    const getText = (n: any): string => {
                      if (!n) return "";
                      if (n.type === "text") return n.value;
                      return (n.children || []).map(getText).join("");
                    };
                    const parts: string[] = [];
                    if (headCells[0]) {
                      const t = getText(headCells[0]).trim();
                      if (t) parts.push(t);
                    }
                    bodyRows.forEach((r: any) => {
                      const td = r.children?.find((c: any) => c.tagName === "td");
                      if (td) {
                        const t = getText(td).trim();
                        if (t) parts.push(t);
                      }
                    });
                    const text = parts.join("\n");
                    if (!text) return null;
                    return (
                      <div className="my-3 rounded-xl border-2 border-[hsl(0_60%_70%)] bg-muted/60 px-4 py-3">
                        <div className="font-display font-bold text-foreground text-[0.95rem] md:text-base leading-snug whitespace-pre-wrap">
                          <span className="bg-[hsl(48_95%_80%)] px-1 py-0.5 rounded box-decoration-clone">
                            {text}
                          </span>
                        </div>
                      </div>
                    );
                  }
                  return <table {...props}>{children}</table>;
                },
              }}
            >
              {openTopic.content}
            </ReactMarkdown>
          </div>
        </motion.article>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-display font-bold">{title}</h2>
        {description && (
          <p className="text-sm text-muted-foreground font-body">{description}</p>
        )}
      </div>

      {/* Folder-style sub-tabs */}
      <div className="flex gap-0 border-b border-border overflow-x-auto">
        {subTabs.map((t) => {
          const isActive = activeKey === t.key;
          return (
            <button
              key={t.key}
              onClick={() => { setActiveKey(t.key); setOpenTopic(null); }}
              className={`px-4 py-2 text-sm font-display font-semibold border border-b-0 rounded-t-xl transition-all whitespace-nowrap ${
                isActive
                  ? "bg-card text-foreground border-border -mb-px"
                  : "bg-muted text-muted-foreground border-transparent hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={active.key}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="space-y-6"
        >
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-2">
              {g.heading && (
                <h3 className="text-sm font-display font-bold text-foreground/80 mt-2">
                  {g.heading}
                </h3>
              )}
              <div className="grid gap-2">
                {g.topics.map((topic, i) => {
                  const t = normalize(topic);
                  const hasContent = !!t.content;
                  return (
                    <button
                      key={t.label}
                      disabled={!hasContent}
                      onClick={() => hasContent && setOpenTopic(t)}
                      className={`card-game p-4 flex items-center gap-3 text-left transition-all ${
                        hasContent
                          ? "hover:scale-[1.005] hover:shadow-md cursor-pointer"
                          : "opacity-70 cursor-not-allowed hover:opacity-80"
                      }`}
                    >
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-display font-bold shrink-0 ${
                        hasContent ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                      }`}>
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-display font-semibold truncate">{t.label}</p>
                        <p className="text-[11px] text-muted-foreground font-body">
                          {hasContent ? "탭하여 학습 시작" : "콘텐츠 준비 중"}
                        </p>
                      </div>
                      {hasContent ? (
                        <BookOpen className="w-4 h-4 text-primary shrink-0" />
                      ) : (
                        <Lock className="w-4 h-4 text-muted-foreground shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
