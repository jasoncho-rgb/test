import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import type { VocabBank, VocabWord } from "@/data/vocabBankTypes";
import { supabase } from "@/integrations/supabase/client";

/* ──────────────────────────────────────────────────────────────
 * 말랑단어장 — Toss-style flashcard / quiz / list UX
 * Ported from malang_new_2.html and merged with public/vocabBank.json.
 *
 * Data adapter:
 *   - JSON sheet name "1. 중학 기초"  →  level="중학 기초", group="중학"
 *   - Status persisted in localStorage under `mp_status_v3`.
 * ────────────────────────────────────────────────────────────── */

type Status = "o" | "d" | "x";
type Mode = "list" | "grid" | "filter" | "quiz";

interface FlatWord extends VocabWord {
  level: string;
  group: string; // 중학 | 고등 | 토플 | DSAT | 기타
  synonym?: string;
}

const LEVEL_META: Record<string, { emoji: string; color: string; soft: string; grad: string }> = {
  "중학 기초": { emoji: "🌱", color: "#05C072", soft: "#E0FBF0", grad: "#03A660" },
  "중학 필수": { emoji: "📗", color: "#00BF7A", soft: "#DAFAF0", grad: "#009960" },
  "중학 고난도": { emoji: "🌿", color: "#00A86B", soft: "#D4F7E8", grad: "#00855A" },
  "중학 숙어": { emoji: "🔗", color: "#0DBF8A", soft: "#D0FAF1", grad: "#00956B" },
  "고등 어원": { emoji: "🔬", color: "#3182F6", soft: "#EBF2FF", grad: "#1B64DA" },
  "고등 기본": { emoji: "📘", color: "#2F80ED", soft: "#E8F1FE", grad: "#1A6ACC" },
  "고등 필수": { emoji: "⚡", color: "#7C3AED", soft: "#F3EEFF", grad: "#5B21B6" },
  "고등 완성": { emoji: "🎯", color: "#8B5CF6", soft: "#F5F0FF", grad: "#6D28D9" },
  "고등 심화": { emoji: "💎", color: "#A855F7", soft: "#FAF0FF", grad: "#7C3AED" },
  "고등 숙어": { emoji: "🧩", color: "#9333EA", soft: "#F8F0FF", grad: "#7E22CE" },
  "토플 APEX": { emoji: "🚀", color: "#F59E0B", soft: "#FFFBEB", grad: "#D97706" },
  "강성태": { emoji: "🧬", color: "#FF7B1C", soft: "#FFF0E5", grad: "#EA580C" },
  "토플 초록이": { emoji: "🌟", color: "#EAB308", soft: "#FEFCE8", grad: "#CA8A04" },
  "DSAT Com": { emoji: "📝", color: "#F04452", soft: "#FEF0F1", grad: "#DC2626" },
  "DSAT Adv": { emoji: "🔥", color: "#E11D48", soft: "#FFF0F3", grad: "#BE123C" },
  "Adv 7500": { emoji: "🏆", color: "#BE185D", soft: "#FFF0F5", grad: "#9D174D" },
};

const SHEET_TABS = [
  { key: "전체", label: "전체" },
  { key: "중학", label: "📗 중학" },
  { key: "고등", label: "📘 고등" },
  { key: "토플", label: "🚀 토플" },
  { key: "DSAT", label: "🔥 DSAT" },
  { key: "Adv", label: "🏆 Adv" },
];

const STORAGE_KEY_BASE = "mp_status_v3";
const LEGACY_STORAGE_KEY = "mp_status_v3";

function inferGroup(level: string): string {
  if (level.startsWith("중학")) return "중학";
  if (level.startsWith("고등")) return "고등";
  if (level.startsWith("토플") || level === "강성태") return "토플";
  if (level.startsWith("DSAT")) return "DSAT";
  if (level.startsWith("Adv")) return "Adv";
  return "기타";
}

function normalizeLevel(rawSheet: string): string {
  // "1. 중학 기초" → "중학 기초"; "12. 강성태" → "강성태"
  return rawSheet.replace(/^\s*\d+\.\s*/, "").trim();
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function highlight(text: string, word: string): string {
  if (!text || !word) return text || "";
  try {
    const safe = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return text.replace(new RegExp("\\b" + safe + "\\b", "gi"), (m) => `<strong>${m}</strong>`);
  } catch {
    return text;
  }
}

const POS_MAP: Record<string, string> = {
  "명": "pos-n", "동": "pos-v", "형": "pos-adj", "부": "pos-adv",
  n: "pos-n", v: "pos-v", adj: "pos-adj", adv: "pos-adv",
};

export default function VocabBankView() {
  const [userId, setUserId] = useState<string | null>(null);
  const storageKey = useMemo(
    () => (userId ? `${STORAGE_KEY_BASE}__${userId}` : null),
    [userId],
  );
  const sentenceKey = useMemo(
    () => (userId ? `mp_sentences_v1__${userId}` : null),
    [userId],
  );
  const [words, setWords] = useState<FlatWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMap, setStatusMap] = useState<Record<string, Status>>({});
  const [sentenceMap, setSentenceMap] = useState<Record<string, string>>({});

  // Home state
  const [sheetFilter, setSheetFilter] = useState<string>("전체");

  // Study state
  const [studyLevel, setStudyLevel] = useState<string | null>(null);
  const [isReview, setIsReview] = useState(false);
  const [deck, setDeck] = useState<FlatWord[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mode, setMode] = useState<Mode>("grid");

  // Quiz state — typing-based (en→ko keyword match, ko→en exact spelling)
  const [qWords, setQWords] = useState<FlatWord[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [qScore, setQScore] = useState(0);
  const [qAnswered, setQAnswered] = useState(false);
  const [qUpgraded, setQUpgraded] = useState(0);
  const [qDir, setQDir] = useState<"en2ko" | "ko2en">("en2ko");
  const [qInput, setQInput] = useState("");
  const [qIsRight, setQIsRight] = useState(false);

  // List state
  const [listFilter, setListFilter] = useState<"all" | Status | "none">("all");
  const [openListIdx, setOpenListIdx] = useState<number | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  // ── Load data ──────────────────────────────────────────────
  useEffect(() => {
    fetch("/vocabBank.json")
      .then((r) => r.json())
      .then((data: VocabBank) => {
        const flat: FlatWord[] = [];
        for (const sheet of data) {
          const level = normalizeLevel(sheet.sheet);
          const group = inferGroup(level);
          for (const w of sheet.words) {
            flat.push({ ...w, level, group });
          }
        }
        setWords(flat);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  // ── Resolve current user (per-user storage) ───────────────
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      setUserId(session?.user?.id ?? "anon");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserId(session?.user?.id ?? "anon");
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  // ── Load status when storage key (user) changes ───────────
  useEffect(() => {
    if (!storageKey) return;
    try {
      let raw = localStorage.getItem(storageKey);
      // One-time migration from legacy shared key (only for first user that loads it)
      if (raw === null) {
        const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacy) {
          localStorage.setItem(storageKey, legacy);
          // Remove legacy to prevent cross-account leakage
          localStorage.removeItem(LEGACY_STORAGE_KEY);
          raw = legacy;
        }
      }
      const saved = JSON.parse(raw || "{}") as Record<string, Status>;
      setStatusMap(saved);
    } catch {
      setStatusMap({});
    }
  }, [storageKey]);

  const persistStatus = useCallback((next: Record<string, Status>) => {
    setStatusMap(next);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, [storageKey]);

  const wkey = (w: FlatWord) => w.word + "|" + w.level + "|" + (w.day || "");
  const getSt = useCallback(
    (w: FlatWord): Status | null => statusMap[wkey(w)] || null,
    [statusMap],
  );
  const setSt = useCallback(
    (w: FlatWord, st: Status) => {
      const next = { ...statusMap, [wkey(w)]: st };
      persistStatus(next);
    },
    [statusMap, persistStatus],
  );

  // ── Sentences (per-user, per-word user-written sentences) ──
  useEffect(() => {
    if (!sentenceKey) return;
    try {
      const raw = localStorage.getItem(sentenceKey);
      setSentenceMap(JSON.parse(raw || "{}"));
    } catch {
      setSentenceMap({});
    }
  }, [sentenceKey]);

  const getSentence = useCallback(
    (w: FlatWord): string => sentenceMap[wkey(w)] || "",
    [sentenceMap],
  );
  const setSentence = useCallback(
    (w: FlatWord, text: string) => {
      const next = { ...sentenceMap, [wkey(w)]: text };
      setSentenceMap(next);
      if (!sentenceKey) return;
      try {
        localStorage.setItem(sentenceKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    [sentenceMap, sentenceKey],
  );
  const totals = useMemo(() => {
    let o = 0, d = 0, x = 0;
    for (const w of words) {
      const s = statusMap[wkey(w)];
      if (s === "o") o++;
      else if (s === "d") d++;
      else if (s === "x") x++;
    }
    return { o, d, x, review: d + x };
  }, [words, statusMap]);

  const levelOrder = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const w of words) {
      if (!seen.has(w.level)) {
        seen.add(w.level);
        list.push(w.level);
      }
    }
    return list;
  }, [words]);

  const visibleLevels = useMemo(() => {
    if (sheetFilter === "전체") return levelOrder;
    return levelOrder.filter((lv) => inferGroup(lv) === sheetFilter);
  }, [sheetFilter, levelOrder]);

  // ── Toast helper ───────────────────────────────────────────
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 1400);
  }, []);

  // ── Start study (level or review) ──────────────────────────
  const startStudy = useCallback(
    (level: string | null, review: boolean) => {
      let pool: FlatWord[];
      if (review) {
        pool = words.filter((w) => {
          const s = statusMap[wkey(w)];
          return s === "d" || s === "x";
        });
      } else if (level) {
        pool = words.filter((w) => w.level === level);
        const ord = ["", "x", "d", "o"];
        pool.sort((a, b) => ord.indexOf(statusMap[wkey(a)] || "") - ord.indexOf(statusMap[wkey(b)] || ""));
      } else {
        pool = [];
      }
      setDeck(pool);
      setStudyLevel(level || (review ? "전체 복습" : null));
      setIsReview(review);
      setIdx(0);
      setFlipped(false);
      setMode("list");
    },
    [words, statusMap],
  );

  const goHome = () => {
    // Auto-save (already persisted on every change, but force-write current map)
    if (storageKey) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(statusMap));
      } catch {
        /* ignore */
      }
    }
    setStudyLevel(null);
    setDeck([]);
    setMode("list");
  };

  const saveNow = useCallback(() => {
    if (!storageKey) {
      showToast("⚠️ 로그인이 필요해요");
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(statusMap));
      showToast("💾 저장되었어요");
    } catch {
      showToast("⚠️ 저장 실패");
    }
  }, [statusMap, storageKey, showToast]);

  // ── Filter mode: apply status (auto-advance) ──────────────
  const applyStatus = useCallback(
    (st: Status) => {
      const w = deck[idx];
      if (!w) return;
      setSt(w, st);
      if (idx < deck.length - 1) {
        setIdx((i) => i + 1);
        setFlipped(false);
      } else {
        // done — handled by render below
        setIdx(deck.length);
      }
    },
    [deck, idx, setSt],
  );

  // ── Quiz construction (typing-based) ──────────────────────
  const buildQuiz = useCallback(() => {
    let pool = deck.filter((w) => {
      const s = statusMap[wkey(w)];
      return s === "d" || s === "x";
    });
    if (!pool.length) pool = [...deck];
    const picked = shuffle(pool).slice(0, Math.min(10, pool.length));
    setQWords(picked);
    setQIdx(0);
    setQScore(0);
    setQAnswered(false);
    setQUpgraded(0);
    setQInput("");
    setQIsRight(false);
    setQDir(Math.random() > 0.5 ? "en2ko" : "ko2en");
  }, [deck, statusMap]);

  const buildQuestion = useCallback((_i: number) => {
    setQAnswered(false);
    setQInput("");
    setQIsRight(false);
    setQDir(Math.random() > 0.5 ? "en2ko" : "ko2en");
  }, []);

  const upgradeOnCorrect = (w: FlatWord, correct: boolean) => {
    const cur = (statusMap[wkey(w)] || "x") as Status;
    if (!correct) {
      setSt(w, "x");
      return;
    }
    const next: Status = cur === "x" ? "d" : cur === "d" ? "o" : "o";
    if (next !== cur) setQUpgraded((u) => u + 1);
    setSt(w, next);
  };

  // EN→KO: keyword (substring) match against any sub-meaning token
  // KO→EN: exact spelling (case-insensitive, trim) match
  const gradeAnswer = (w: FlatWord, input: string, dir: "en2ko" | "ko2en"): boolean => {
    const ans = (input || "").trim();
    if (!ans) return false;
    if (dir === "ko2en") {
      const target = (w.word || "").trim().toLowerCase();
      return ans.toLowerCase() === target;
    }
    const meaning = (w.meaning || "").trim();
    if (!meaning) return false;
    const tokens = meaning
      .split(/[,;،、·/()\[\]{}~∼∽…\s]+/)
      .map((t) => t.replace(/^[\d).]+\s*/, "").trim())
      .filter((t) => t.length >= 1);
    const userNorm = ans.replace(/\s+/g, "");
    for (const t of tokens) {
      const tn = t.replace(/\s+/g, "");
      if (!tn) continue;
      if (userNorm.includes(tn) || tn.includes(userNorm)) return true;
    }
    return meaning.replace(/\s+/g, "").includes(userNorm) && userNorm.length >= 2;
  };

  const submitAnswer = () => {
    if (qAnswered) return;
    const w = qWords[qIdx];
    if (!w) return;
    const right = gradeAnswer(w, qInput, qDir);
    setQAnswered(true);
    setQIsRight(right);
    if (right) setQScore((s) => s + 1);
    upgradeOnCorrect(w, right);
  };

  const nextQ = () => {
    const ni = qIdx + 1;
    setQIdx(ni);
    if (ni < qWords.length) buildQuestion(ni);
  };

  // ── Mode change ────────────────────────────────────────────
  const switchMode = (m: Mode) => {
    setMode(m);
    setFlipped(false);
    if (m === "quiz") buildQuiz();
    if (m === "list") setOpenListIdx(null);
  };



  // ── Keyboard shortcuts (filter mode auto-handles its own; this is just Ctrl/Cmd+S) ──
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveNow();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [saveNow]);

  // ── Render ─────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="vocab-shell">
        <p className="vocab-loading">단어장을 불러오는 중...</p>
        <VocabStyles />
      </div>
    );
  }

  return (
    <div className="vocab-shell">
      {!studyLevel ? (
        <HomeScreen
          totals={totals}
          sheetFilter={sheetFilter}
          setSheetFilter={setSheetFilter}
          visibleLevels={visibleLevels}
          words={words}
          statusMap={statusMap}
          onPickLevel={(lv) => startStudy(lv, false)}
          onReview={() => startStudy(null, true)}
        />
      ) : (
        <StudyScreen
          level={studyLevel}
          isReview={isReview}
          deck={deck}
          idx={idx}
          flipped={flipped}
          setFlipped={setFlipped}
          mode={mode}
          switchMode={switchMode}
          getSt={getSt}
          setSt={setSt}
          applyStatus={applyStatus}
          onBack={goHome}
          onGoIdx={(n) => {
            setIdx(n);
            setFlipped(false);
          }}
          // Quiz (typing-based)
          qWords={qWords}
          qIdx={qIdx}
          qScore={qScore}
          qUpgraded={qUpgraded}
          qAnswered={qAnswered}
          qDir={qDir}
          qInput={qInput}
          qIsRight={qIsRight}
          setQInput={setQInput}
          submitAnswer={submitAnswer}
          nextQ={nextQ}
          retryQuiz={buildQuiz}
          // List
          listFilter={listFilter}
          setListFilter={setListFilter}
          openListIdx={openListIdx}
          setOpenListIdx={setOpenListIdx}
          showToast={showToast}
          saveNow={saveNow}
          getSentence={getSentence}
          setSentence={setSentence}
        />
      )}

      {toastMsg && <div className="vocab-toast">{toastMsg}</div>}

      <VocabStyles />
    </div>
  );
}

/* ──────────── Home Screen ──────────── */
function HomeScreen(props: {
  totals: { o: number; d: number; x: number; review: number };
  sheetFilter: string;
  setSheetFilter: (s: string) => void;
  visibleLevels: string[];
  words: FlatWord[];
  statusMap: Record<string, Status>;
  onPickLevel: (lv: string) => void;
  onReview: () => void;
}) {
  const { totals, sheetFilter, setSheetFilter, visibleLevels, words, statusMap, onPickLevel, onReview } = props;
  const [statusModal, setStatusModal] = useState<Status | null>(null);

  const modalWords = useMemo(() => {
    if (!statusModal) return [] as FlatWord[];
    return words.filter((w) => statusMap[w.word + "|" + w.level + "|" + (w.day || "")] === statusModal);
  }, [statusModal, words, statusMap]);

  return (
    <div className="vocab-wrap">
      <div className="home-hero anim-up">
        <h1>📚 말랑단어장</h1>
        <p>중학 · 고등 · 토플 · DSAT · {words.length.toLocaleString()} 단어</p>
        <div className="home-stats-row">
          <button type="button" className="home-stat home-stat-btn hs-o" onClick={() => setStatusModal("o")}>
            <span className="home-stat-n">{totals.o.toLocaleString()}</span>
            <span className="home-stat-l">✅ 알아요</span>
            <span className="home-stat-arrow">›</span>
          </button>
          <button type="button" className="home-stat home-stat-btn hs-d" onClick={() => setStatusModal("d")}>
            <span className="home-stat-n">{totals.d.toLocaleString()}</span>
            <span className="home-stat-l">△ 애매해요</span>
            <span className="home-stat-arrow">›</span>
          </button>
          <button type="button" className="home-stat home-stat-btn hs-x" onClick={() => setStatusModal("x")}>
            <span className="home-stat-n">{totals.x.toLocaleString()}</span>
            <span className="home-stat-l">❌ 몰라요</span>
            <span className="home-stat-arrow">›</span>
          </button>
        </div>
      </div>

      {statusModal && (
        <StatusListModal
          status={statusModal}
          words={modalWords}
          onClose={() => setStatusModal(null)}
        />
      )}

      {totals.review > 0 && (
        <div className="review-banner show" onClick={onReview}>
          <div className="review-banner-left">
            <div className="rb-emoji">🔥</div>
            <div>
              <div className="rb-title">복습 필요!</div>
              <div className="rb-sub">△ 애매 + ❌ 모름 모아서 다시</div>
            </div>
          </div>
          <div className="rb-count">{totals.review.toLocaleString()}개</div>
        </div>
      )}

      <div className="sheet-tabs">
        {SHEET_TABS.map((t) => (
          <button
            key={t.key}
            className={"stab" + (sheetFilter === t.key ? " active" : "")}
            onClick={() => setSheetFilter(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="sec-title">{sheetFilter === "전체" ? "전체 단계" : sheetFilter + " 단계"}</div>

      <div className="level-grid">
        {visibleLevels.map((lv) => {
          const meta = LEVEL_META[lv] || { emoji: "📖", color: "#3182F6", soft: "#EBF2FF", grad: "#1B64DA" };
          let o = 0, d = 0, x = 0, total = 0;
          for (const w of words) {
            if (w.level !== lv) continue;
            total++;
            const s = statusMap[w.word + "|" + w.level + "|" + (w.day || "")];
            if (s === "o") o++;
            else if (s === "d") d++;
            else if (s === "x") x++;
          }
          const pO = total ? (o / total) * 100 : 0;
          const pD = total ? (d / total) * 100 : 0;
          const pX = total ? (x / total) * 100 : 0;
          return (
            <div key={lv} className="lv-card anim-pop" onClick={() => onPickLevel(lv)}>
              <div
                className="lv-card-accent"
                style={{ background: `linear-gradient(90deg,${meta.color},${meta.grad})` }}
              />
              <div className="lv-emoji">{meta.emoji}</div>
              <div className="lv-name" style={{ color: meta.color }}>
                {lv}
              </div>
              <div className="lv-count">{total.toLocaleString()}개</div>
              <div className="tri-bar">
                <div className="tri-seg tri-seg-o" style={{ width: `${pO}%` }} />
                <div className="tri-seg tri-seg-d" style={{ width: `${pD}%` }} />
                <div className="tri-seg tri-seg-x" style={{ width: `${pX}%` }} />
              </div>
              <div className="tri-legend">
                {o > 0 && <span className="tl-o">O {o}</span>}
                {d > 0 && <span className="tl-d">△ {d}</span>}
                {x > 0 && <span className="tl-x">X {x}</span>}
                {o + d + x === 0 && <span className="tl-none">미분류</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ──────────── Status List Modal (clicked from hero stats) ──────────── */
function StatusListModal({ status, words, onClose }: { status: Status; words: FlatWord[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<string>("전체");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const w of words) set.add(w.group);
    return ["전체", ...Array.from(set)];
  }, [words]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return words.filter((w) => {
      if (groupFilter !== "전체" && w.group !== groupFilter) return false;
      if (!q) return true;
      return w.word.toLowerCase().includes(q) || (w.meaning || "").toLowerCase().includes(q);
    });
  }, [words, query, groupFilter]);

  const meta =
    status === "o" ? { icon: "✅", label: "알아요", color: "var(--mp-green)", soft: "var(--mp-green-soft)" } :
    status === "d" ? { icon: "△", label: "애매해요", color: "var(--mp-yellow-dark)", soft: "var(--mp-yellow-soft)" } :
    { icon: "❌", label: "몰라요", color: "var(--mp-red)", soft: "var(--mp-red-soft)" };

  return (
    <div className="status-modal-backdrop" onClick={onClose}>
      <div className="status-modal" onClick={(e) => e.stopPropagation()}>
        <div className="status-modal-head" style={{ background: meta.soft }}>
          <div>
            <div className="smh-title" style={{ color: meta.color }}>
              {meta.icon} {meta.label} <span className="smh-count">{words.length.toLocaleString()}개</span>
            </div>
            <div className="smh-sub">단어와 뜻을 모아 한 번에 확인하세요</div>
          </div>
          <button className="smh-close" onClick={onClose}>✕</button>
        </div>

        <div className="status-modal-toolbar">
          <input
            className="sm-search"
            placeholder="단어 또는 뜻 검색…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="sm-group-tabs">
            {groups.map((g) => (
              <button
                key={g}
                className={"sm-group-tab" + (groupFilter === g ? " active" : "")}
                onClick={() => setGroupFilter(g)}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div className="status-modal-body">
          {filtered.length === 0 ? (
            <div className="vocab-empty">해당 단어가 없어요</div>
          ) : (
            <div className="sm-list">
              {filtered.slice(0, 1000).map((w, i) => (
                <div key={i} className="sm-row">
                  <div className="sm-row-left">
                    <div className="sm-word">{w.word}</div>
                    {w.pron && <div className="sm-pron">{w.pron}</div>}
                  </div>
                  <div className="sm-meaning">{w.meaning}</div>
                  <div className="sm-level" style={{ color: meta.color }}>{w.level}{w.day ? ` · ${w.day}` : ""}</div>
                </div>
              ))}
              {filtered.length > 1000 && (
                <p className="vocab-empty">상위 1000개만 표시됩니다. 검색/그룹으로 좁혀주세요.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ──────────── Study Screen (filter / quiz / list) ──────────── */
interface StudyProps {
  level: string;
  isReview: boolean;
  deck: FlatWord[];
  idx: number;
  flipped: boolean;
  setFlipped: (f: boolean | ((p: boolean) => boolean)) => void;
  mode: Mode;
  switchMode: (m: Mode) => void;
  getSt: (w: FlatWord) => Status | null;
  setSt: (w: FlatWord, st: Status) => void;
  applyStatus: (st: Status) => void;
  onBack: () => void;
  onGoIdx: (n: number) => void;
  // quiz (typing-based)
  qWords: FlatWord[];
  qIdx: number;
  qScore: number;
  qUpgraded: number;
  qAnswered: boolean;
  qDir: "en2ko" | "ko2en";
  qInput: string;
  qIsRight: boolean;
  setQInput: (s: string) => void;
  submitAnswer: () => void;
  nextQ: () => void;
  retryQuiz: () => void;
  // list
  listFilter: "all" | Status | "none";
  setListFilter: (s: "all" | Status | "none") => void;
  openListIdx: number | null;
  setOpenListIdx: (n: number | null) => void;
  showToast: (m: string) => void;
  saveNow: () => void;
  getSentence: (w: FlatWord) => string;
  setSentence: (w: FlatWord, text: string) => void;
}

function StudyScreen(p: StudyProps) {
  const meta = LEVEL_META[p.level] || { emoji: "📖", color: "#3182F6", soft: "#EBF2FF", grad: "#1B64DA" };

  // bar counts
  let bo = 0, bd = 0, bx = 0;
  for (const w of p.deck) {
    const s = p.getSt(w);
    if (s === "o") bo++;
    else if (s === "d") bd++;
    else if (s === "x") bx++;
  }
  const total = p.deck.length;
  const pBO = total ? (bo / total) * 100 : 0;
  const pBD = total ? (bd / total) * 100 : 0;
  const pBX = total ? (bx / total) * 100 : 0;

  const titleByMode: Record<Mode, string> = {
    list: "단어 목록",
    grid: "빠른 분류 (그리드)",
    filter: "플래시카드 학습 (△+X)",
    quiz: "퀴즈 (△+X 단어)",
  };

  return (
    <>
      <div className="study-header">
        <button className="back-btn" onClick={p.onBack} title="뒤로 (자동 저장)">
          ←
        </button>
        <div className="sh-info">
          <div className="sh-level">{p.isReview ? "🔥 복습 모드" : meta.emoji + " " + p.level}</div>
          <div className="sh-title">{titleByMode[p.mode]}</div>
          <div className="sh-tri-bar">
            <div className="sh-tri-seg" style={{ width: `${pBO}%`, background: "var(--mp-green)" }} />
            <div className="sh-tri-seg" style={{ width: `${pBD}%`, background: "var(--mp-yellow)" }} />
            <div className="sh-tri-seg" style={{ width: `${pBX}%`, background: "var(--mp-red)" }} />
          </div>
        </div>
        <button className="save-btn" onClick={p.saveNow} title="저장 (Ctrl/⌘+S)">💾 저장</button>
        <div className="sh-count">
          {p.mode === "quiz" && p.qWords.length
            ? `${Math.min(p.qIdx + 1, p.qWords.length)} / ${p.qWords.length}`
            : `${(bo + bd + bx).toLocaleString()} / ${total.toLocaleString()} 분류`}
        </div>
      </div>

      <div className="mode-tabs">
        {(["list", "grid", "filter", "quiz"] as Mode[]).map((m) => (
          <button
            key={m}
            className={"mode-tab" + (p.mode === m ? " active" : "")}
            onClick={() => p.switchMode(m)}
          >
            {m === "list"
              ? "📋 목록"
              : m === "grid"
              ? "⚡ 빠른 분류"
              : m === "filter"
              ? "🗂 플래시카드 학습"
              : "🎯 퀴즈"}
          </button>
        ))}
      </div>

      <div className="study-body">
        {p.mode === "grid" && <GridMode p={p} meta={meta} />}
        {p.mode === "filter" && <FilterMode p={p} meta={meta} />}
        {p.mode === "quiz" && <QuizMode p={p} />}
        {p.mode === "list" && <ListMode p={p} />}
      </div>
    </>
  );
}

/* ──────────── Filter (Flashcard Study Mode — d+x only) ──────────── */
function FilterMode({ p, meta }: { p: StudyProps; meta: { emoji: string; color: string; soft: string; grad: string } }) {
  const [vh, setVh] = useState<number>(typeof window !== "undefined" ? window.innerHeight : 800);
  useEffect(() => {
    const onResize = () => setVh(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const cardH = Math.max(260, Math.min(vh * 0.5, 480));

  // Only show 애매(d) + 몰라요(x) — words that need learning
  const studyDeck = useMemo(
    () => p.deck.filter((w) => {
      const s = p.getSt(w);
      return s === "d" || s === "x";
    }),
    [p.deck, p.getSt],
  );

  const [sIdx, setSIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Clamp when studyDeck changes (e.g., user marks word as 알아요)
  useEffect(() => {
    if (sIdx >= studyDeck.length) setSIdx(Math.max(0, studyDeck.length - 1));
  }, [studyDeck.length, sIdx]);

  // Keyboard
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === " " || e.key === "ArrowDown") { e.preventDefault(); setFlipped((f) => !f); }
      else if (e.key === "ArrowRight") { e.preventDefault(); setSIdx((i) => Math.min(studyDeck.length - 1, i + 1)); setFlipped(false); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); setSIdx((i) => Math.max(0, i - 1)); setFlipped(false); }
      else if (e.key === "1") { const w = studyDeck[sIdx]; if (w) p.setSt(w, "o"); }
      else if (e.key === "2") { const w = studyDeck[sIdx]; if (w) p.setSt(w, "d"); }
      else if (e.key === "3") { const w = studyDeck[sIdx]; if (w) p.setSt(w, "x"); }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [studyDeck, sIdx, p]);

  if (studyDeck.length === 0) {
    return (
      <div className="result anim-pop show" style={{ marginTop: 8 }}>
        <span className="res-emoji">🎉</span>
        <div className="res-title">학습할 단어가 없어요!</div>
        <div className="res-sub">먼저 ⚡ 빠른 분류에서 모르는 단어를 골라주세요</div>
        <div className="res-btns">
          <button className="btn-retry" onClick={() => p.switchMode("grid")}>⚡ 빠른 분류로 가기</button>
          <button className="btn-secondary" onClick={p.onBack}>← 홈으로</button>
        </div>
      </div>
    );
  }

  const w = studyDeck[sIdx];
  const curSt = p.getSt(w);
  const stBorder = curSt === "d" ? "var(--mp-yellow)" : curSt === "x" ? "var(--mp-red)" : "rgba(49,130,246,.1)";
  const stIcon = curSt === "d" ? "△ 애매" : curSt === "x" ? "❌ 몰라요" : "";
  const pc = w.pos ? POS_MAP[w.pos] || POS_MAP[w.pos.toLowerCase()] || "pos-etc" : "";
  const exHL = w.ex_en ? highlight(w.ex_en, w.word) : "";

  return (
    <>
      <div className="filter-info">
        <div className="filter-info-icon">📚</div>
        <div className="filter-info-text">
          <b>학습 모드</b> — 빠른 분류에서 △·X로 표시한 단어만 보여드려요.
          <br />익히면 <b>1번(알아요)</b>으로 졸업시켜 주세요!
        </div>
      </div>
      <div className="fc-wrap anim-pop" onClick={() => setFlipped((f) => !f)} style={{ height: cardH }}>
        <div className={"fc-inner" + (flipped ? " flipped" : "")} style={{ height: cardH }}>
          <div className="fc-face" style={{ borderColor: stBorder }}>
            <div className="fc-front-inner">
              {stIcon && <div style={{ fontSize: 14, marginBottom: 6, fontWeight: 700, color: curSt === "d" ? "var(--mp-yellow-dark)" : "var(--mp-red)" }}>{stIcon}</div>}
              <div className="fc-badge" style={{ background: meta.soft, color: meta.color }}>
                {w.day || p.level}
              </div>
              <div className="fc-word" style={{ color: meta.color }}>
                {w.word}
              </div>
              {w.pron && <div className="fc-pron">{w.pron}</div>}
              {w.pos && (
                <div className="fc-pos-row">
                  <span className={"pos-tag " + pc}>{w.pos}</span>
                </div>
              )}
              <div className="fc-tap">↓ 탭해서 뜻 확인 (Space)</div>
            </div>
          </div>
          <div className="fc-face fc-back">
            <div style={{ fontSize: 13, fontWeight: 700, color: meta.color, marginBottom: 10 }}>{w.word}</div>
            <div className="fc-meaning-big">{w.meaning}</div>
            {w.ex_en && (
              <div className="fc-ex">
                <span dangerouslySetInnerHTML={{ __html: exHL }} />
                {w.ex_ko && <div className="fc-ex-ko">{w.ex_ko}</div>}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="fc-nav">
        <button
          className="nav-btn"
          disabled={sIdx === 0}
          onClick={() => { setSIdx((i) => Math.max(0, i - 1)); setFlipped(false); }}
        >
          ◀
        </button>
        <div className="fc-counter">
          <span>{sIdx + 1}</span> / {studyDeck.length}
        </div>
        <button
          className="nav-btn"
          disabled={sIdx >= studyDeck.length - 1}
          onClick={() => { setSIdx((i) => Math.min(studyDeck.length - 1, i + 1)); setFlipped(false); }}
        >
          ▶
        </button>
      </div>

      <SentenceBuilder word={w} getSentence={p.getSentence} setSentence={p.setSentence} showToast={p.showToast} />

      <div className="filter-btns">

        <button className="filter-btn fb-o" onClick={() => p.setSt(w, "o")}>
          <div className="filter-btn-icon">✅</div>
          <div className="filter-btn-label">알아요 (졸업)</div>
          <div className="filter-btn-sub">1</div>
        </button>
        <button className="filter-btn fb-d" onClick={() => p.setSt(w, "d")}>
          <div className="filter-btn-icon">△</div>
          <div className="filter-btn-label">애매해요</div>
          <div className="filter-btn-sub">2</div>
        </button>
        <button className="filter-btn fb-x" onClick={() => p.setSt(w, "x")}>
          <div className="filter-btn-icon">❌</div>
          <div className="filter-btn-label">몰라요</div>
          <div className="filter-btn-sub">3</div>
        </button>
      </div>
    </>
  );
}

/* ──────────── Sentence Builder (write your own sentence) ──────────── */
function SentenceBuilder({
  word,
  getSentence,
  setSentence,
  showToast,
}: {
  word: FlatWord;
  getSentence: (w: FlatWord) => string;
  setSentence: (w: FlatWord, text: string) => void;
  showToast: (m: string) => void;
}) {
  const saved = getSentence(word);
  const [text, setText] = useState(saved);
  const [editing, setEditing] = useState(!saved);

  useEffect(() => {
    const s = getSentence(word);
    setText(s);
    setEditing(!s);
  }, [word.word, word.level, word.day]); // eslint-disable-line react-hooks/exhaustive-deps

  const wordRe = useMemo(() => {
    try {
      const safe = word.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp("\\b" + safe + "\\b", "i");
    } catch {
      return null;
    }
  }, [word.word]);

  const containsWord = wordRe ? wordRe.test(text) : text.toLowerCase().includes(word.word.toLowerCase());
  const trimmed = text.trim();

  const onSave = () => {
    if (!trimmed) {
      showToast("문장을 입력해 주세요");
      return;
    }
    setSentence(word, trimmed);
    setEditing(false);
    showToast(containsWord ? "✍️ 저장되었어요!" : "💾 저장 (단어 미포함)");
  };

  return (
    <div className="sb-card anim-pop">
      <div className="sb-head">
        <div className="sb-title">✍️ 이 단어로 문장 만들어보기</div>
        <div className="sb-sub">
          <strong style={{ color: "var(--mp-blue)" }}>{word.word}</strong>를(을) 사용해 직접 영어 문장을 만들어 보세요
        </div>
      </div>
      {editing ? (
        <>
          <textarea
            className="sb-textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`예: I tried to ${word.word} the problem...`}
            rows={3}
            spellCheck={false}
          />
          <div className="sb-row">
            <div className={"sb-flag " + (containsWord ? "sb-flag-ok" : "sb-flag-warn")}>
              {containsWord ? `✅ "${word.word}" 사용됨` : `⚠️ "${word.word}" 단어가 아직 없어요`}
            </div>
            <div className="sb-actions">
              {saved && (
                <button className="sb-btn sb-btn-ghost" onClick={() => { setText(saved); setEditing(false); }}>취소</button>
              )}
              <button className="sb-btn sb-btn-primary" onClick={onSave} disabled={!trimmed}>저장</button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="sb-saved">
            <span dangerouslySetInnerHTML={{ __html: highlight(saved, word.word) }} />
          </div>
          <div className="sb-row">
            <div className="sb-flag sb-flag-ok">💾 저장된 문장</div>
            <div className="sb-actions">
              <button className="sb-btn sb-btn-ghost" onClick={() => setEditing(true)}>수정</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ──────────── Quiz ──────────── */
function QuizMode({ p }: { p: StudyProps }) {
  if (!p.qWords.length) {
    return <div className="vocab-empty">퀴즈를 만들 단어가 없어요.</div>;
  }

  if (p.qIdx >= p.qWords.length) {
    const pct = Math.round((p.qScore / p.qWords.length) * 100);
    let emoji = "😢", title = "다시 도전!";
    if (pct >= 90) { emoji = "🏆"; title = "완벽해요!"; }
    else if (pct >= 70) { emoji = "🎉"; title = "잘했어요!"; }
    else if (pct >= 50) { emoji = "😊"; title = "조금만 더!"; }
    return (
      <div className="result show">
        <span className="res-emoji">{emoji}</span>
        <div className="res-title">{title}</div>
        <div className="res-sub">퀴즈 완료</div>
        <div className="res-score">{p.qScore}</div>
        <div className="res-score-l">/ {p.qWords.length} 정답</div>
        {p.qUpgraded > 0 && (
          <div className="res-upgrade-row">
            <div className="res-upgrade-title">⬆️ 승급된 단어</div>
            <div className="res-upgrade-val">{p.qUpgraded}개</div>
            <div className="res-upgrade-sub">X→△ 또는 △→O로 올라갔어요!</div>
          </div>
        )}
        <div className="res-btns">
          <button className="btn-retry" onClick={p.retryQuiz}>다시 풀기</button>
          <button className="btn-secondary" onClick={() => p.switchMode("filter")}>🗂 분류 계속하기</button>
          <button className="btn-secondary" onClick={p.onBack}>← 홈으로</button>
        </div>
      </div>
    );
  }

  const w = p.qWords[p.qIdx];
  const curSt = p.getSt(w);
  const flag =
    curSt === "d" ? <div className="q-flag q-flag-d">△ 애매한 단어</div> :
    curSt === "x" ? <div className="q-flag q-flag-x">❌ 몰랐던 단어</div> : null;

  const isEnToKo = p.qDir === "en2ko";
  const prompt = isEnToKo ? w.word : w.meaning;
  const promptSub = isEnToKo ? (w.pron || "") : (w.pos || "");
  const instruct = isEnToKo
    ? "이 단어의 뜻을 한국어로 입력하세요 (키워드만 맞으면 정답)"
    : "이 뜻에 해당하는 영어 단어를 정확한 철자로 입력하세요";
  const placeholder = isEnToKo ? "예: 의미, 뜻..." : "Type English word...";

  return (
    <>
      <div className="q-card anim-pop">
        <div className="q-meta">
          <div className="q-num">{p.qIdx + 1} / {p.qWords.length}</div>
          <div className={"q-type-badge " + (isEnToKo ? "q-type-m" : "q-type-c")}>
            {isEnToKo ? "🇬🇧 → 🇰🇷 영→한" : "🇰🇷 → 🇬🇧 한→영"}
          </div>
        </div>
        {flag}
        <div className="q-word" style={isEnToKo ? undefined : { fontSize: "clamp(20px,5vw,30px)", lineHeight: 1.25 }}>
          {prompt}
        </div>
        {promptSub && <div className="q-pron">{promptSub}</div>}
        <div className="q-instruct">{instruct}</div>

        <div className="q-typing">
          <input
            className={"q-input " + (p.qAnswered ? (p.qIsRight ? "q-input-ok" : "q-input-bad") : "")}
            value={p.qInput}
            onChange={(e) => p.setQInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (!p.qAnswered) p.submitAnswer();
                else p.nextQ();
              }
            }}
            placeholder={placeholder}
            autoFocus
            disabled={p.qAnswered}
            spellCheck={false}
            autoComplete="off"
          />
          {!p.qAnswered ? (
            <button
              className="q-submit"
              onClick={p.submitAnswer}
              disabled={!p.qInput.trim()}
            >
              확인
            </button>
          ) : (
            <button className="q-submit q-submit-next" onClick={p.nextQ}>다음 →</button>
          )}
        </div>
      </div>

      {p.qAnswered && (
        <div className={"fb show " + (p.qIsRight ? "ok" : "bad")}>
          <div className="fb-top">
            <div className="fb-emoji">{p.qIsRight ? "🎉" : "😅"}</div>
            <div className="fb-title">
              {p.qIsRight ? "정답!" : "아쉽다!"} {!p.qIsRight && (
                <span style={{ fontWeight: 700, fontSize: 12, color: "var(--mp-sub)", marginLeft: 6 }}>
                  정답: {isEnToKo ? w.meaning : w.word}
                </span>
              )}
            </div>
          </div>
          <div className="fb-body">
            <strong>{w.word}</strong>: {w.meaning}
            {w.ex_en && (
              <>
                <br />
                <em style={{ fontSize: 11, color: "var(--mp-sub)" }}>{w.ex_en.slice(0, 120)}</em>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* ──────────── List ──────────── */
const PAGE_SIZE = 20;
function ListMode({ p }: { p: StudyProps }) {
  const filtered = p.deck.filter((w) => {
    if (p.listFilter === "all") return true;
    if (p.listFilter === "none") return !p.getSt(w);
    return p.getSt(w) === p.listFilter;
  });

  const [page, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  useEffect(() => {
    setPage(0);
    p.setOpenListIdx(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.listFilter, p.deck.length]);

  useEffect(() => {
    if (page >= totalPages) setPage(totalPages - 1);
  }, [page, totalPages]);

  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const start = safePage * PAGE_SIZE;
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  const goPrev = () => { setPage((n) => Math.max(0, n - 1)); p.setOpenListIdx(null); };
  const goNext = () => { setPage((n) => Math.min(totalPages - 1, n + 1)); p.setOpenListIdx(null); };

  return (
    <>
      <div className="list-filter-row">
        <button className={"lf-btn " + (p.listFilter === "all" ? "active-all" : "")} onClick={() => p.setListFilter("all")}>전체</button>
        <button className={"lf-btn " + (p.listFilter === "o" ? "active-o" : "")} onClick={() => p.setListFilter("o")}>✅ 알아요</button>
        <button className={"lf-btn " + (p.listFilter === "d" ? "active-d" : "")} onClick={() => p.setListFilter("d")}>△ 애매</button>
        <button className={"lf-btn " + (p.listFilter === "x" ? "active-x" : "")} onClick={() => p.setListFilter("x")}>❌ 몰라요</button>
        <button className={"lf-btn " + (p.listFilter === "none" ? "active-none" : "")} onClick={() => p.setListFilter("none")}>미분류</button>
      </div>

      {filtered.length === 0 ? (
        <div className="vocab-empty">해당 단어가 없어요</div>
      ) : (
        <>
          <div className="word-list">
            {pageItems.map((w, i) => {
              const idx = start + i;
              const st = p.getSt(w);
              const stCls = st === "o" ? "wi-o" : st === "d" ? "wi-d" : st === "x" ? "wi-x" : "";
              const stStatus = st === "o" ? "wi-status-o" : st === "d" ? "wi-status-d" : st === "x" ? "wi-status-x" : "wi-status-none";
              const stIcon = st === "o" ? "✅" : st === "d" ? "△" : st === "x" ? "❌" : "?";
              const open = p.openListIdx === idx;
              return (
                <div key={idx} className={"wi " + stCls + (open ? " open" : "")}>
                  <div className="wi-head" onClick={() => p.setOpenListIdx(open ? null : idx)}>
                    <div className={"wi-status " + stStatus}>{stIcon}</div>
                    <div className="wi-main">
                      <div className="wi-word">{w.word}</div>
                      <div className="wi-preview">{w.meaning}</div>
                    </div>
                    <div className="wi-chevron">▾</div>
                  </div>
                  <div className="wi-body">
                    <div className="wi-body-inner">
                      {w.pron && <div style={{ fontSize: 12, color: "var(--mp-sub)", marginBottom: 6 }}>{w.pron}</div>}
                      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, lineHeight: 1.3 }}>
                        {w.meaning}
                      </div>
                      {w.ex_en && (
                        <div className="wi-ex-box">
                          <span dangerouslySetInnerHTML={{ __html: highlight(w.ex_en, w.word) }} />
                          {w.ex_ko && <div style={{ marginTop: 4, fontSize: 11 }}>{w.ex_ko}</div>}
                        </div>
                      )}
                      <div className="wi-action-row">
                        {(["o", "d", "x"] as Status[]).map((st2) => (
                          <button
                            key={st2}
                            className={"wi-action-btn wa-" + st2}
                            onClick={(e) => {
                              e.stopPropagation();
                              p.setSt(w, st2);
                              p.showToast({ o: "✅ 알아요!", d: "△ 애매해요", x: "❌ 몰라요" }[st2]);
                            }}
                          >
                            {st2 === "o" ? "✅ 알아요" : st2 === "d" ? "△ 애매" : "❌ 몰라요"}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="vb-pager">
            <button className="vb-pager-btn" onClick={goPrev} disabled={safePage === 0}>← 이전</button>
            <div className="vb-pager-info">
              <span className="vb-pager-page">{safePage + 1} / {totalPages}</span>
              <span className="vb-pager-range">{start + 1}–{Math.min(start + PAGE_SIZE, filtered.length)} · 총 {filtered.length.toLocaleString()}개</span>
            </div>
            <button className="vb-pager-btn" onClick={goNext} disabled={safePage >= totalPages - 1}>다음 →</button>
          </div>
        </>
      )}
    </>
  );
}

/* ──────────── Grid (Batch Quick Classifier) ──────────── */
function GridMode({ p, meta }: { p: StudyProps; meta: { emoji: string; color: string; soft: string; grad: string } }) {
  const [cursor, setCursor] = useState(0);
  const [revealAll, setRevealAll] = useState(false);
  const [showHelp, setShowHelp] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset cursor when deck changes
  useEffect(() => {
    setCursor(0);
  }, [p.deck.length, p.level]);

  // Clamp cursor
  useEffect(() => {
    if (cursor >= p.deck.length) setCursor(Math.max(0, p.deck.length - 1));
  }, [cursor, p.deck.length]);

  // Compute columns dynamically based on container width
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const compute = () => {
      const w = containerRef.current?.clientWidth || 800;
      // target ~120px per cell
      const c = Math.max(3, Math.min(10, Math.floor(w / 130)));
      setCols(c);
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  const setStatusAt = useCallback(
    (i: number, st: Status, advance = true) => {
      const w = p.deck[i];
      if (!w) return;
      p.setSt(w, st);
      if (advance && i === cursor && cursor < p.deck.length - 1) {
        setCursor((c) => Math.min(p.deck.length - 1, c + 1));
      }
    },
    [p, cursor],
  );

  // Bulk: mark all unclassified as "o" (알아요)
  const markAllUnknownAsKnown = () => {
    p.deck.forEach((w) => {
      if (!p.getSt(w)) p.setSt(w, "o");
    });
  };
  // Bulk: clear all status in this deck
  const clearAll = () => {
    if (!confirm("이 단계의 분류를 모두 초기화할까요?")) return;
    p.deck.forEach((w) => p.setSt(w, "" as Status));
    // Note: setting to empty string mimics "unset"; status map will store falsy for it
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const total = p.deck.length;
      if (!total) return;

      if (e.key === "ArrowRight") {
        e.preventDefault();
        setCursor((c) => Math.min(total - 1, c + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - 1));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setCursor((c) => Math.min(total - 1, c + cols));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setCursor((c) => Math.max(0, c - cols));
      } else if (e.key === "o" || e.key === "O" || e.key === "1") {
        e.preventDefault();
        setStatusAt(cursor, "o");
      } else if (e.key === "d" || e.key === "D" || e.key === "2") {
        e.preventDefault();
        setStatusAt(cursor, "d");
      } else if (e.key === "x" || e.key === "X" || e.key === "3") {
        e.preventDefault();
        setStatusAt(cursor, "x");
      } else if (e.key === " ") {
        e.preventDefault();
        setRevealAll((v) => !v);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const w = p.deck[cursor];
        const cur = p.getSt(w);
        // Toggle: unset → o, o → unset
        if (cur === "o") p.setSt(w, "" as Status);
        else p.setSt(w, "o");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cursor, cols, p, setStatusAt]);

  // Scroll active cell into view
  useEffect(() => {
    const el = containerRef.current?.querySelector<HTMLElement>(`[data-grid-idx="${cursor}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [cursor]);

  if (!p.deck.length) {
    return <div className="vocab-empty">단어가 없어요</div>;
  }

  return (
    <>
      {showHelp && (
        <div className="grid-help">
          <div className="grid-help-row">
            <span className="grid-help-title">⚡ 빠른 분류 모드</span>
            <button className="grid-help-close" onClick={() => setShowHelp(false)}>✕</button>
          </div>
          <div className="grid-help-body">
            대부분 아는 단어일 때 최적! 모르는 것만 클릭/단축키로 빠르게 분류하세요.
            <div className="grid-help-keys">
              <kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> 이동 ·
              <kbd>1</kbd> 알아요 · <kbd>2</kbd> 애매 · <kbd>3</kbd> 몰라요 ·
              <kbd>Space</kbd> 뜻 보기 · 선택 시 자동으로 다음 칸으로 이동
            </div>
          </div>
        </div>
      )}

      <div className="grid-toolbar">
        <button className="gt-btn gt-btn-primary" onClick={markAllUnknownAsKnown}>
          ✅ 미분류 전부 "알아요"
        </button>
        <button className="gt-btn" onClick={() => setRevealAll((v) => !v)}>
          {revealAll ? "🙈 뜻 숨기기" : "👀 모든 뜻 보기"}
        </button>
        <button className="gt-btn gt-btn-danger" onClick={clearAll}>
          🗑 초기화
        </button>
      </div>

      <div className="grid-current-card">
        <div className="gcc-left">
          <div className="gcc-word">{p.deck[cursor]?.word}</div>
          {p.deck[cursor]?.pron && <div className="gcc-pron">{p.deck[cursor].pron}</div>}
          <div className="gcc-meaning">{p.deck[cursor]?.meaning}</div>
        </div>
        <div className="gcc-actions">
          <button className="gcc-btn gcc-o" onClick={() => setStatusAt(cursor, "o")}>✅ 알아요 (1)</button>
          <button className="gcc-btn gcc-d" onClick={() => setStatusAt(cursor, "d")}>△ 애매 (2)</button>
          <button className="gcc-btn gcc-x" onClick={() => setStatusAt(cursor, "x")}>❌ 몰라요 (3)</button>
        </div>
      </div>

      <div
        className="grid-board"
        ref={containerRef}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {p.deck.map((w, i) => {
          const st = p.getSt(w);
          const cls =
            "g-cell " +
            (st === "o" ? "g-o" : st === "d" ? "g-d" : st === "x" ? "g-x" : "g-none") +
            (i === cursor ? " g-active" : "");
          const icon = st === "o" ? "✅" : st === "d" ? "△" : st === "x" ? "❌" : "";
          return (
            <div
              key={i}
              data-grid-idx={i}
              className={cls}
              onClick={() => setCursor(i)}
              onContextMenu={(e) => {
                e.preventDefault();
                setStatusAt(i, "x", false);
              }}
              onDoubleClick={() => setStatusAt(i, "o", false)}
              title="클릭=선택 · 더블클릭=알아요 · 우클릭=몰라요"
            >
              <div className="g-word">{w.word}</div>
              {revealAll && <div className="g-meaning">{w.meaning}</div>}
              {icon && <div className="g-status-badge">{icon}</div>}
            </div>
          );
        })}
      </div>

      <div className="grid-footer-hint">
        💡 셀 <b>더블클릭</b> = 알아요 · <b>우클릭</b> = 몰라요 · <b>한 번 클릭</b> = 선택
      </div>
    </>
  );
}

/* ──────────── Inline scoped styles ──────────── */
function VocabStyles() {
  return (
    <style>{`
      .vocab-shell {
        --mp-bg:#F4F6FA;--mp-card:#fff;--mp-navy:#252F4A;--mp-navy-dark:#1A2238;
        --mp-blue:#3182F6;--mp-blue-dark:#1B64DA;--mp-blue-soft:#EBF2FF;--mp-blue-mid:#C2D8FF;
        --mp-green:#05C072;--mp-green-soft:#E0FBF0;--mp-green-dark:#03A660;
        --mp-red:#F04452;--mp-red-soft:#FEF0F1;
        --mp-yellow:#F59E0B;--mp-yellow-soft:#FFFBEB;--mp-yellow-dark:#D97706;
        --mp-orange:#FF7B1C;--mp-orange-soft:#FFF0E5;
        --mp-purple:#7C3AED;--mp-purple-soft:#F3EEFF;
        --mp-text:#191F28;--mp-text2:#4E5968;--mp-sub:#8B95A1;--mp-line:#E5E8EB;
        --mp-r:20px;--mp-r-sm:12px;
        --mp-shadow:0 2px 12px rgba(0,0,0,.06);--mp-shadow-lg:0 8px 32px rgba(0,0,0,.10);
        background:var(--mp-bg);color:var(--mp-text);
        border-radius:var(--mp-r);overflow:hidden;
        font-family:'Pretendard Variable','Pretendard',-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif;
        min-height:600px;
      }
      .vocab-shell *,.vocab-shell *::before,.vocab-shell *::after{box-sizing:border-box}
      .vocab-loading{padding:80px 20px;text-align:center;color:var(--mp-sub);font-weight:600}
      .vocab-empty{text-align:center;padding:32px 0;color:var(--mp-sub);font-size:13px;font-weight:600}

      /* NAV */
      .vocab-nav{background:var(--mp-card);height:58px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;border-bottom:1px solid var(--mp-line);position:sticky;top:0;z-index:30}
      .nav-logo{font-size:17px;font-weight:900;letter-spacing:-.5px;color:var(--mp-blue);cursor:pointer}
      .nav-logo span{color:var(--mp-text)}
      .nav-known{font-size:12px;font-weight:700;color:var(--mp-green);background:var(--mp-green-soft);padding:4px 10px;border-radius:99px}

      .vocab-wrap{width:100%;max-width:min(96vw,1200px);margin:0 auto;padding:16px clamp(12px,2vw,32px) 40px}

      /* HOME HERO */
      .home-hero{background:linear-gradient(135deg,var(--mp-navy),var(--mp-navy-dark));border-radius:var(--mp-r);padding:24px 20px;color:#fff;margin-bottom:20px;position:relative;overflow:hidden;box-shadow:0 8px 32px rgba(37,47,74,.15)}
      .home-hero::after{content:'';position:absolute;right:-20px;top:-20px;width:160px;height:160px;background:rgba(255,255,255,.07);border-radius:50%}
      .home-hero::before{content:'';position:absolute;right:60px;bottom:-60px;width:130px;height:130px;background:rgba(255,255,255,.05);border-radius:50%}
      .home-hero h1{font-size:22px;font-weight:900;letter-spacing:-.5px;margin:0 0 4px;position:relative}
      .home-hero p{font-size:13px;opacity:.85;position:relative;margin:0 0 16px}
      .home-stats-row{display:flex;gap:10px;position:relative}
      .home-stat{background:#fff;border-radius:14px;padding:14px 16px;flex:1;display:flex;align-items:center;gap:10px;border:2px solid #e5e7eb;color:#1f2937}
      .home-stat-btn{font:inherit;cursor:pointer;transition:all .15s;position:relative}
      .home-stat-btn:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(0,0,0,.12)}
      .home-stat-n{font-size:18px;font-weight:900;letter-spacing:-.5px}
      .home-stat-l{font-size:18px;font-weight:800}
      .home-stat-arrow{margin-left:auto;font-size:22px;font-weight:700;opacity:.6;line-height:1}
      .hs-o{border-color:#22c55e;color:#15803d}
      .hs-d{border-color:#f59e0b;color:#b45309}
      .hs-x{border-color:#ef4444;color:#b91c1c}

      /* Status list modal */
      .status-modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(6px);z-index:100;display:flex;align-items:center;justify-content:center;padding:16px;animation:smFadeIn .15s ease-out}
      @keyframes smFadeIn{from{opacity:0}to{opacity:1}}
      .status-modal{background:var(--mp-card);border-radius:20px;width:100%;max-width:780px;max-height:85vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.3);animation:smPop .2s cubic-bezier(.18,.89,.32,1.28)}
      @keyframes smPop{from{transform:scale(.95);opacity:0}to{transform:scale(1);opacity:1}}
      .status-modal-head{padding:20px 24px;display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid var(--mp-line)}
      .smh-title{font-size:18px;font-weight:900;letter-spacing:-.5px}
      .smh-count{font-size:13px;font-weight:700;margin-left:6px;opacity:.8}
      .smh-sub{font-size:12px;color:var(--mp-sub);margin-top:4px;font-weight:600}
      .smh-close{width:32px;height:32px;border-radius:10px;border:0;background:rgba(0,0,0,.06);font-size:14px;cursor:pointer;color:var(--mp-text2)}
      .smh-close:hover{background:rgba(0,0,0,.12)}
      .status-modal-toolbar{padding:14px 24px;border-bottom:1px solid var(--mp-line);display:flex;flex-direction:column;gap:10px}
      .sm-search{width:100%;padding:10px 14px;border-radius:12px;border:1.5px solid var(--mp-line);font:inherit;font-size:13px;font-weight:600;background:var(--mp-bg);outline:none;transition:all .15s}
      .sm-search:focus{border-color:var(--mp-blue);background:#fff;box-shadow:0 0 0 3px rgba(49,130,246,.15)}
      .sm-group-tabs{display:flex;gap:6px;flex-wrap:wrap}
      .sm-group-tab{padding:5px 12px;border-radius:99px;border:1.5px solid var(--mp-line);background:#fff;font:inherit;font-size:11px;font-weight:700;color:var(--mp-sub);cursor:pointer;transition:all .15s}
      .sm-group-tab.active{background:var(--mp-blue);border-color:var(--mp-blue);color:#fff}
      .status-modal-body{flex:1;overflow-y:auto;padding:8px 12px 16px}
      .sm-list{display:flex;flex-direction:column}
      .sm-row{display:grid;grid-template-columns:minmax(120px,1.2fr) 2fr auto;gap:14px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--mp-line);transition:background .12s}
      .sm-row:hover{background:var(--mp-bg)}
      .sm-row:last-child{border-bottom:0}
      .sm-row-left{min-width:0}
      .sm-word{font-size:14px;font-weight:800;color:var(--mp-text);letter-spacing:-.3px}
      .sm-pron{font-size:11px;color:var(--mp-sub);margin-top:2px;font-weight:600}
      .sm-meaning{font-size:13px;color:var(--mp-text2);font-weight:600;line-height:1.4}
      .sm-level{font-size:10px;font-weight:800;white-space:nowrap;background:var(--mp-bg);padding:4px 8px;border-radius:99px}
      @media(max-width:600px){
        .sm-row{grid-template-columns:1fr;gap:4px}
        .sm-level{justify-self:start}
      }

      /* REVIEW BANNER */
      .review-banner{background:linear-gradient(135deg,#F04452,#C0392B);border-radius:var(--mp-r-sm);padding:14px 16px;color:#fff;margin-bottom:16px;display:none;align-items:center;justify-content:space-between;cursor:pointer;box-shadow:0 4px 16px rgba(240,68,82,.25)}
      .review-banner.show{display:flex}
      .review-banner-left{display:flex;align-items:center;gap:10px}
      .rb-emoji{font-size:24px}
      .rb-title{font-size:14px;font-weight:800}
      .rb-sub{font-size:11px;opacity:.85;margin-top:2px}
      .rb-count{font-size:22px;font-weight:900;letter-spacing:-.5px}

      /* SHEET TABS */
      .sheet-tabs{display:flex;gap:6px;margin-bottom:16px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
      .sheet-tabs::-webkit-scrollbar{display:none}
      .stab{flex-shrink:0;padding:7px 16px;border-radius:99px;border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:12px;font-weight:700;color:var(--mp-sub);cursor:pointer;transition:all .15s}
      .stab.active{background:var(--mp-blue);border-color:var(--mp-blue);color:#fff;box-shadow:0 2px 10px rgba(49,130,246,.3)}

      /* LEVEL GRID */
      .sec-title{font-size:11px;font-weight:800;color:var(--mp-sub);letter-spacing:.8px;text-transform:uppercase;margin-bottom:12px}
      .level-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:24px}
      @media(min-width:640px){.level-grid{grid-template-columns:repeat(3,1fr)}}
      @media(min-width:900px){.level-grid{grid-template-columns:repeat(4,1fr)}}
      @media(min-width:1200px){.level-grid{grid-template-columns:repeat(5,1fr)}}
      .lv-card{background:var(--mp-card);border-radius:var(--mp-r-sm);box-shadow:var(--mp-shadow);padding:16px;cursor:pointer;border:2px solid transparent;transition:transform .18s,box-shadow .18s;position:relative;overflow:hidden}
      .lv-card:hover{transform:translateY(-3px);box-shadow:var(--mp-shadow-lg)}
      .lv-card-accent{position:absolute;top:0;left:0;right:0;height:3px}
      .lv-emoji{font-size:22px;margin-bottom:8px}
      .lv-name{font-size:13px;font-weight:800;letter-spacing:-.3px;margin-bottom:3px}
      .lv-count{font-size:11px;color:var(--mp-sub);font-weight:600;margin-bottom:8px}
      .tri-bar{height:6px;border-radius:99px;background:var(--mp-line);overflow:hidden;display:flex;margin-bottom:5px}
      .tri-seg{height:100%;transition:width .8s cubic-bezier(.4,0,.2,1);min-width:0}
      .tri-seg-o{background:var(--mp-green)}.tri-seg-d{background:var(--mp-yellow)}.tri-seg-x{background:var(--mp-red)}
      .tri-legend{display:flex;gap:6px;font-size:9px;font-weight:700}
      .tl-o{color:var(--mp-green)}.tl-d{color:var(--mp-yellow-dark)}.tl-x{color:var(--mp-red)}.tl-none{color:var(--mp-sub)}

      /* STUDY HEADER */
      .study-header{background:var(--mp-card);padding:12px 16px;border-bottom:1px solid var(--mp-line);display:flex;align-items:center;gap:12px}
      .back-btn{width:36px;height:36px;border-radius:10px;border:1.5px solid var(--mp-line);background:transparent;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .back-btn:hover{background:var(--mp-bg)}
      .save-btn{padding:8px 14px;border-radius:10px;border:1.5px solid var(--mp-blue);background:var(--mp-blue);color:#fff;font-size:12px;font-weight:800;cursor:pointer;flex-shrink:0;transition:all .15s;white-space:nowrap}
      .save-btn:hover{background:var(--mp-blue-dark);border-color:var(--mp-blue-dark);transform:translateY(-1px);box-shadow:0 4px 12px rgba(49,130,246,.3)}
      .sh-info{flex:1;min-width:0}
      .sh-level{font-size:11px;font-weight:700;color:var(--mp-sub)}
      .sh-title{font-size:14px;font-weight:800;letter-spacing:-.3px}
      .sh-tri-bar{height:5px;background:var(--mp-line);border-radius:99px;margin-top:5px;overflow:hidden;display:flex}
      .sh-tri-seg{height:100%;transition:width .5s cubic-bezier(.4,0,.2,1)}
      .sh-count{font-size:12px;font-weight:700;color:var(--mp-sub);white-space:nowrap;font-variant-numeric:tabular-nums}

      /* MODE TABS */
      .mode-tabs{display:flex;background:var(--mp-card);padding:4px;gap:3px;border-bottom:1px solid var(--mp-line)}
      .mode-tab{flex:1;padding:9px 4px;border-radius:9px;border:none;background:transparent;font:inherit;font-size:11px;font-weight:700;color:var(--mp-sub);cursor:pointer;transition:all .15s;display:flex;align-items:center;justify-content:center;gap:3px}
      .mode-tab.active{background:var(--mp-blue);color:#fff;box-shadow:0 2px 8px rgba(49,130,246,.3)}
      .study-body{padding:14px clamp(12px,2vw,32px) 40px;width:100%;max-width:min(96vw,900px);margin:0 auto}

      /* FILTER INFO */
      .filter-info{background:var(--mp-blue-soft);border-radius:var(--mp-r-sm);padding:12px 14px;margin-bottom:14px;display:flex;align-items:flex-start;gap:10px}
      .filter-info-icon{font-size:18px;flex-shrink:0}
      .filter-info-text{font-size:12px;color:var(--mp-blue-dark);line-height:1.6;font-weight:600}

      /* FLASHCARD */
      .fc-wrap{perspective:1400px;cursor:pointer;user-select:none;margin-bottom:14px}
      .fc-inner{position:relative;width:100%;transform-style:preserve-3d;transition:transform .55s cubic-bezier(.4,0,.2,1)}
      .fc-inner.flipped{transform:rotateY(180deg)}
      .fc-face{position:absolute;inset:0;background:var(--mp-card);border-radius:var(--mp-r);box-shadow:var(--mp-shadow-lg);backface-visibility:hidden;display:flex;flex-direction:column;padding:26px;border:2px solid transparent}
      .fc-back{transform:rotateY(180deg);overflow-y:auto}
      .fc-front-inner{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;text-align:center}
      .fc-badge{font-size:11px;font-weight:700;padding:3px 12px;border-radius:99px;margin-bottom:14px;display:inline-block}
      .fc-word{font-size:clamp(30px,8vw,50px);font-weight:900;letter-spacing:-2px;line-height:1;margin-bottom:10px}
      .fc-pron{font-size:13px;color:var(--mp-sub);margin-bottom:8px}
      .fc-pos-row{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}
      .pos-tag{font-size:10px;font-weight:700;padding:2px 8px;border-radius:99px}
      .pos-n{background:#E8F4FD;color:#1677CC}.pos-v{background:#E8FDF0;color:#059652}
      .pos-adj{background:#FDF2E8;color:#B85800}.pos-adv{background:#F3EEFF;color:#6D28D9}.pos-etc{background:#F0F3F8;color:#4E5968}
      .fc-tap{font-size:12px;color:var(--mp-sub);display:flex;align-items:center;gap:5px;animation:mpBreathe 2.2s ease-in-out infinite}
      @keyframes mpBreathe{0%,100%{opacity:.4}50%{opacity:1}}
      .fc-meaning-big{font-size:clamp(20px,5vw,30px);font-weight:900;letter-spacing:-.5px;margin-bottom:8px;line-height:1.2}
      .fc-ex{font-size:12px;color:var(--mp-text2);font-style:italic;line-height:1.65;background:var(--mp-bg);padding:9px 12px;border-radius:10px;border-left:3px solid var(--mp-blue-mid);margin-bottom:8px}
      .fc-ex strong{color:var(--mp-blue);font-style:normal;font-weight:700}
      .fc-ex-ko{font-size:11px;color:var(--mp-sub);margin-top:4px;font-style:normal;line-height:1.5}

      /* FILTER BUTTONS */
      .swipe-hint{display:flex;justify-content:space-between;font-size:10px;color:var(--mp-sub);margin-bottom:8px;padding:0 4px;opacity:.55}
      .filter-btns{display:flex;gap:8px;margin-bottom:20px}
      .filter-btn{flex:1;padding:14px 8px;border-radius:14px;border:2.5px solid var(--mp-line);background:var(--mp-card);font:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;transition:all .16s}
      .filter-btn-icon{font-size:22px;line-height:1}
      .filter-btn-label{font-size:12px;font-weight:800}
      .filter-btn-sub{font-size:10px;font-weight:600;opacity:.7}
      .fb-o{border-color:var(--mp-green);background:var(--mp-green-soft)}
      .fb-o .filter-btn-label{color:var(--mp-green)}
      .fb-d{border-color:var(--mp-yellow);background:var(--mp-yellow-soft)}
      .fb-d .filter-btn-label{color:var(--mp-yellow-dark)}
      .fb-x{border-color:var(--mp-red);background:var(--mp-red-soft)}
      .fb-x .filter-btn-label{color:var(--mp-red)}

      /* CARD NAV */
      .fc-nav{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
      .nav-btn{width:46px;height:46px;border-radius:50%;border:none;background:var(--mp-card);box-shadow:var(--mp-shadow);font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .nav-btn:disabled{opacity:.3;cursor:default}
      .fc-counter{font-size:14px;font-weight:700;color:var(--mp-sub);text-align:center}
      .fc-counter span{color:var(--mp-text);font-size:16px}

      /* QUIZ */
      .q-card{background:var(--mp-card);border-radius:var(--mp-r);box-shadow:var(--mp-shadow-lg);padding:24px 20px 20px;margin-bottom:14px}
      .q-meta{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
      .q-num{font-size:12px;font-weight:700;color:var(--mp-sub)}
      .q-type-badge{font-size:10px;font-weight:700;padding:3px 9px;border-radius:99px}
      .q-type-m{background:var(--mp-blue-soft);color:var(--mp-blue)}.q-type-c{background:var(--mp-orange-soft);color:var(--mp-orange)}
      .q-flag{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:700;padding:2px 9px;border-radius:99px;margin-bottom:8px}
      .q-flag-d{background:var(--mp-yellow-soft);color:var(--mp-yellow-dark)}.q-flag-x{background:var(--mp-red-soft);color:var(--mp-red)}
      .q-word{font-size:clamp(26px,7vw,40px);font-weight:900;letter-spacing:-1.5px;margin-bottom:5px}
      .q-pron{font-size:13px;color:var(--mp-sub);margin-bottom:4px}
      .q-sentence{font-size:13px;color:var(--mp-text2);line-height:1.65;font-style:italic;background:var(--mp-bg);padding:10px 13px;border-radius:10px;margin-bottom:4px}
      .q-sentence strong{color:var(--mp-text);font-style:normal;font-weight:900;text-decoration:underline;text-decoration-color:var(--mp-blue);text-underline-offset:2px}
      .q-instruct{font-size:11px;color:var(--mp-sub);margin-top:6px}

      .opts{display:flex;flex-direction:column;gap:8px;margin-bottom:14px}
      .opt{background:var(--mp-card);border:2px solid var(--mp-line);border-radius:var(--mp-r-sm);padding:13px 16px;font:inherit;font-size:13px;font-weight:600;color:var(--mp-text);cursor:pointer;text-align:left;transition:all .14s;box-shadow:var(--mp-shadow);display:flex;align-items:center;gap:10px}
      .opt:hover:not(:disabled){border-color:var(--mp-blue);color:var(--mp-blue);transform:translateX(4px)}
      .opt-letter{width:26px;height:26px;border-radius:50%;background:var(--mp-bg);font-size:11px;font-weight:800;color:var(--mp-sub);display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .opt:hover:not(:disabled) .opt-letter{background:var(--mp-blue-soft);color:var(--mp-blue)}
      .opt.correct{background:var(--mp-green-soft);border-color:var(--mp-green);color:var(--mp-green-dark)}
      .opt.correct .opt-letter{background:var(--mp-green);color:#fff}
      .opt.wrong{background:var(--mp-red-soft);border-color:var(--mp-red);color:var(--mp-red)}
      .opt.wrong .opt-letter{background:var(--mp-red);color:#fff}
      .opt:disabled{cursor:default}
      .ctx-opts{display:flex;gap:10px;margin-bottom:14px}
      .ctx-opt{flex:1;padding:14px;border-radius:var(--mp-r-sm);border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:14px;font-weight:800;color:var(--mp-text);cursor:pointer;text-align:center;box-shadow:var(--mp-shadow);transition:all .14s}
      .ctx-opt.correct{background:var(--mp-green-soft);border-color:var(--mp-green);color:var(--mp-green-dark)}
      .ctx-opt.wrong{background:var(--mp-red-soft);border-color:var(--mp-red);color:var(--mp-red)}

      /* FEEDBACK */
      .fb{border-radius:var(--mp-r-sm);padding:14px 16px;margin-bottom:14px;opacity:0;transform:translateY(8px);transition:opacity .25s,transform .25s;pointer-events:none}
      .fb.show{opacity:1;transform:translateY(0);pointer-events:auto}
      .fb.ok{background:var(--mp-green-soft);border-left:4px solid var(--mp-green)}
      .fb.bad{background:var(--mp-red-soft);border-left:4px solid var(--mp-red)}
      .fb-top{display:flex;align-items:center;gap:8px;margin-bottom:6px}
      .fb-emoji{font-size:20px}.fb-title{font-size:14px;font-weight:800}
      .fb-body{font-size:12px;color:var(--mp-text2);line-height:1.6}
      .fb-body strong{color:var(--mp-blue)}

      .btn-next{width:100%;padding:15px;border-radius:var(--mp-r-sm);border:none;background:var(--mp-blue);color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(49,130,246,.3);opacity:0;pointer-events:none;transition:all .22s;transform:translateY(6px)}
      .btn-next.show{opacity:1;pointer-events:auto;transform:translateY(0)}

      /* RESULT */
      .result{background:var(--mp-card);border-radius:var(--mp-r);padding:40px 24px;text-align:center;box-shadow:var(--mp-shadow-lg);opacity:0;transform:scale(.95);transition:opacity .3s,transform .3s}
      .result.show{opacity:1;transform:scale(1)}
      .res-emoji{font-size:64px;margin-bottom:16px;display:block}
      .res-title{font-size:24px;font-weight:900;margin-bottom:4px}
      .res-sub{font-size:13px;color:var(--mp-sub);margin-bottom:20px}
      .res-score{font-size:56px;font-weight:900;color:var(--mp-blue);letter-spacing:-3px;line-height:1}
      .res-score-l{font-size:12px;color:var(--mp-sub);margin-bottom:20px}
      .res-summary{background:var(--mp-bg);border-radius:var(--mp-r-sm);padding:16px;margin:16px 0;display:flex;flex-direction:column;gap:10px;text-align:left}
      .res-summary .row{display:flex;justify-content:space-between;align-items:center}
      .res-summary .lbl{font-size:13px;font-weight:700}
      .res-summary .val{font-size:18px;font-weight:900}
      .res-summary .o{color:var(--mp-green)}.res-summary .d{color:var(--mp-yellow-dark)}.res-summary .x{color:var(--mp-red)}
      .res-upgrade-row{background:var(--mp-green-soft);border-radius:var(--mp-r-sm);padding:12px 16px;margin-bottom:20px;text-align:left}
      .res-upgrade-title{font-size:11px;font-weight:800;color:var(--mp-green);margin-bottom:4px}
      .res-upgrade-val{font-size:20px;font-weight:900;color:var(--mp-green)}
      .res-upgrade-sub{font-size:11px;color:var(--mp-sub);margin-top:2px}
      .res-btns{display:flex;flex-direction:column;gap:8px}
      .btn-retry{padding:15px;border-radius:var(--mp-r-sm);border:none;background:var(--mp-blue);color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 14px rgba(49,130,246,.3)}
      .btn-secondary{padding:13px;border-radius:var(--mp-r-sm);border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:14px;font-weight:700;cursor:pointer;color:var(--mp-text2)}

      /* LIST */
      .list-filter-row{display:flex;gap:6px;margin-bottom:12px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}
      .list-filter-row::-webkit-scrollbar{display:none}
      .lf-btn{flex-shrink:0;padding:6px 12px;border-radius:99px;border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:11px;font-weight:700;color:var(--mp-sub);cursor:pointer;transition:all .14s}
      .lf-btn.active-all{border-color:var(--mp-blue);background:var(--mp-blue-soft);color:var(--mp-blue)}
      .lf-btn.active-o{border-color:var(--mp-green);background:var(--mp-green-soft);color:var(--mp-green)}
      .lf-btn.active-d{border-color:var(--mp-yellow);background:var(--mp-yellow-soft);color:var(--mp-yellow-dark)}
      .lf-btn.active-x{border-color:var(--mp-red);background:var(--mp-red-soft);color:var(--mp-red)}
      .lf-btn.active-none{border-color:var(--mp-sub);background:var(--mp-bg);color:var(--mp-sub)}
      .word-list{display:flex;flex-direction:column;gap:8px}
      .wi{background:var(--mp-card);border-radius:var(--mp-r-sm);box-shadow:var(--mp-shadow);overflow:hidden;border:2px solid transparent;transition:border-color .15s,box-shadow .15s}
      .wi.wi-o{border-color:var(--mp-green)}.wi.wi-d{border-color:var(--mp-yellow)}.wi.wi-x{border-color:var(--mp-red)}
      .wi-head{display:flex;align-items:center;gap:10px;padding:12px 14px;cursor:pointer}
      .wi-head:hover{background:var(--mp-bg)}
      .wi-status{width:28px;height:28px;border-radius:50%;font-size:13px;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      .wi-status-o{background:var(--mp-green-soft);color:var(--mp-green)}
      .wi-status-d{background:var(--mp-yellow-soft);color:var(--mp-yellow-dark)}
      .wi-status-x{background:var(--mp-red-soft);color:var(--mp-red)}
      .wi-status-none{background:var(--mp-bg);color:var(--mp-sub)}
      .wi-main{flex:1;min-width:0}
      .wi-word{font-size:15px;font-weight:800;letter-spacing:-.3px}
      .wi-preview{font-size:11px;color:var(--mp-sub);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .wi-chevron{font-size:12px;color:var(--mp-line);transition:transform .22s;flex-shrink:0}
      .wi.open .wi-chevron{transform:rotate(180deg);color:var(--mp-sub)}
      .wi-body{max-height:0;overflow:hidden;transition:max-height .3s cubic-bezier(.4,0,.2,1)}
      .wi.open .wi-body{max-height:520px}
      .wi-body-inner{padding:0 14px 14px}
      .wi-ex-box{font-size:12px;color:var(--mp-sub);font-style:italic;line-height:1.55;background:var(--mp-bg);padding:7px 10px;border-radius:8px;margin-top:6px}
      .wi-ex-box strong{color:var(--mp-blue);font-style:normal}
      .wi-action-row{display:flex;gap:6px;margin-top:10px}
      .wi-action-btn{flex:1;padding:8px 4px;border-radius:8px;border:2px solid transparent;font:inherit;font-size:11px;font-weight:800;cursor:pointer;transition:all .14s;display:flex;align-items:center;justify-content:center;gap:3px}
      .wa-o{background:var(--mp-green-soft);color:var(--mp-green);border-color:var(--mp-green)}
      .wa-d{background:var(--mp-yellow-soft);color:var(--mp-yellow-dark);border-color:var(--mp-yellow)}
      .wa-x{background:var(--mp-red-soft);color:var(--mp-red);border-color:var(--mp-red)}

      /* ANIMATIONS */
      @keyframes mpSlideUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
      @keyframes mpPop{0%{transform:scale(.88);opacity:0}65%{transform:scale(1.05)}100%{transform:scale(1);opacity:1}}
      .anim-up{animation:mpSlideUp .28s ease forwards}
      .anim-pop{animation:mpPop .3s ease forwards}

      /* PAGER */
      .vb-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px;padding:12px 14px;background:var(--mp-card);border:1.5px solid var(--mp-line);border-radius:14px;box-shadow:var(--mp-shadow)}
      .vb-pager-btn{padding:8px 16px;border-radius:10px;border:1.5px solid var(--mp-line);background:var(--mp-bg);font:inherit;font-size:13px;font-weight:700;color:var(--mp-text);cursor:pointer;transition:all .15s}
      .vb-pager-btn:hover:not(:disabled){background:var(--mp-blue-soft);border-color:var(--mp-blue-mid);color:var(--mp-blue-dark);transform:translateY(-1px)}
      .vb-pager-btn:disabled{opacity:.4;cursor:not-allowed}
      .vb-pager-info{display:flex;flex-direction:column;align-items:center;gap:2px;flex:1;text-align:center}
      .vb-pager-page{font-size:14px;font-weight:800;color:var(--mp-text)}
      .vb-pager-range{font-size:11px;color:var(--mp-sub);font-weight:600}

      /* TYPING QUIZ */
      .q-typing{display:flex;gap:8px;margin-top:14px}
      .q-input{flex:1;min-width:0;padding:14px 16px;border-radius:var(--mp-r-sm);border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:16px;font-weight:700;color:var(--mp-text);outline:none;transition:border-color .15s,box-shadow .15s}
      .q-input:focus{border-color:var(--mp-blue);box-shadow:0 0 0 4px rgba(49,130,246,.14)}
      .q-input.q-input-ok{border-color:var(--mp-green);background:var(--mp-green-soft);color:var(--mp-green-dark)}
      .q-input.q-input-bad{border-color:var(--mp-red);background:var(--mp-red-soft);color:var(--mp-red)}
      .q-submit{flex-shrink:0;padding:0 22px;border-radius:var(--mp-r-sm);border:none;background:var(--mp-blue);color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(49,130,246,.3);transition:transform .12s,opacity .15s}
      .q-submit:hover:not(:disabled){transform:translateY(-1px)}
      .q-submit:disabled{opacity:.4;cursor:not-allowed;box-shadow:none}
      .q-submit-next{background:var(--mp-text)}

      /* SENTENCE BUILDER */
      .sb-card{background:linear-gradient(135deg,#fff,var(--mp-blue-soft));border:1.5px solid var(--mp-blue-mid);border-radius:14px;padding:14px 16px;margin-bottom:12px;box-shadow:var(--mp-shadow)}
      .sb-head{margin-bottom:10px}
      .sb-title{font-size:13px;font-weight:800;color:var(--mp-blue-dark);margin-bottom:2px}
      .sb-sub{font-size:11px;color:var(--mp-sub);font-weight:600}
      .sb-textarea{width:100%;border-radius:10px;border:1.5px solid var(--mp-line);background:var(--mp-card);padding:10px 12px;font:inherit;font-size:14px;line-height:1.5;color:var(--mp-text);resize:vertical;min-height:64px;outline:none;transition:border-color .15s,box-shadow .15s}
      .sb-textarea:focus{border-color:var(--mp-blue);box-shadow:0 0 0 3px rgba(49,130,246,.12)}
      .sb-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}
      .sb-flag{font-size:11px;font-weight:700;padding:4px 10px;border-radius:99px}
      .sb-flag-ok{background:var(--mp-green-soft);color:var(--mp-green-dark)}
      .sb-flag-warn{background:var(--mp-yellow-soft);color:var(--mp-yellow-dark)}
      .sb-actions{display:flex;gap:6px}
      .sb-btn{padding:7px 14px;border-radius:10px;border:1.5px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:12px;font-weight:800;cursor:pointer;transition:all .14s}
      .sb-btn:disabled{opacity:.4;cursor:not-allowed}
      .sb-btn-ghost{color:var(--mp-sub)}
      .sb-btn-ghost:hover{background:var(--mp-bg)}
      .sb-btn-primary{background:var(--mp-blue);border-color:var(--mp-blue);color:#fff;box-shadow:0 2px 8px rgba(49,130,246,.25)}
      .sb-btn-primary:hover:not(:disabled){background:var(--mp-blue-dark);transform:translateY(-1px)}
      .sb-saved{font-size:14px;line-height:1.5;color:var(--mp-text);background:var(--mp-card);border-radius:10px;padding:10px 12px;border:1.5px dashed var(--mp-blue-mid);font-style:italic}
      .sb-saved strong{color:var(--mp-blue);font-style:normal;font-weight:900}

      /* TOAST */
      .vocab-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--mp-text);color:#fff;padding:10px 20px;border-radius:99px;font-size:13px;font-weight:700;z-index:999;white-space:nowrap;box-shadow:0 4px 16px rgba(0,0,0,.18)}

      /* ===== GRID MODE ===== */
      .grid-help{background:linear-gradient(135deg,var(--mp-blue-soft),#fff);border:1.5px solid var(--mp-blue-mid);border-radius:14px;padding:12px 14px;margin-bottom:12px}
      .grid-help-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
      .grid-help-title{font-size:13px;font-weight:800;color:var(--mp-blue-dark)}
      .grid-help-close{background:transparent;border:none;color:var(--mp-sub);cursor:pointer;font-size:14px;padding:2px 6px;border-radius:6px}
      .grid-help-close:hover{background:var(--mp-bg)}
      .grid-help-body{font-size:12px;color:var(--mp-text2);line-height:1.65;font-weight:600}
      .grid-help-keys{margin-top:6px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:11px;color:var(--mp-sub)}
      .grid-help-keys kbd{background:#fff;border:1px solid var(--mp-line);border-bottom-width:2px;border-radius:5px;padding:1px 6px;font-family:inherit;font-size:10px;font-weight:700;color:var(--mp-text);margin:0 2px}

      .grid-toolbar{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
      .gt-btn{flex:0 0 auto;padding:8px 14px;border-radius:10px;border:1.5px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:12px;font-weight:700;color:var(--mp-text2);cursor:pointer;transition:all .15s}
      .gt-btn:hover{background:var(--mp-bg);transform:translateY(-1px)}
      .gt-btn-primary{background:var(--mp-green);border-color:var(--mp-green);color:#fff}
      .gt-btn-primary:hover{background:var(--mp-green-dark);border-color:var(--mp-green-dark)}
      .gt-btn-danger{color:var(--mp-red);border-color:var(--mp-red-soft)}
      .gt-btn-danger:hover{background:var(--mp-red-soft)}

      .grid-current-card{background:var(--mp-card);border-radius:14px;box-shadow:var(--mp-shadow);padding:14px 18px;margin-bottom:12px;display:flex;align-items:center;justify-content:space-between;gap:14px;border:2px solid var(--mp-blue-soft);flex-wrap:wrap}
      .gcc-left{flex:1;min-width:200px}
      .gcc-word{font-size:24px;font-weight:900;letter-spacing:-1px;color:var(--mp-blue-dark);line-height:1.1}
      .gcc-pron{font-size:11px;color:var(--mp-sub);margin-top:2px}
      .gcc-meaning{font-size:14px;font-weight:700;color:var(--mp-text);margin-top:6px;line-height:1.4}
      .gcc-actions{display:flex;gap:6px;flex-wrap:wrap}
      .gcc-btn{padding:9px 14px;border-radius:10px;border:2px solid var(--mp-line);background:var(--mp-card);font:inherit;font-size:12px;font-weight:800;cursor:pointer;transition:all .15s;white-space:nowrap}
      .gcc-btn:hover{transform:translateY(-1px)}
      .gcc-o{border-color:var(--mp-green);color:var(--mp-green);background:var(--mp-green-soft)}
      .gcc-o:hover{background:var(--mp-green);color:#fff}
      .gcc-d{border-color:var(--mp-yellow);color:var(--mp-yellow-dark);background:var(--mp-yellow-soft)}
      .gcc-d:hover{background:var(--mp-yellow);color:#fff}
      .gcc-x{border-color:var(--mp-red);color:var(--mp-red);background:var(--mp-red-soft)}
      .gcc-x:hover{background:var(--mp-red);color:#fff}

      .grid-board{display:grid;gap:6px;margin-bottom:10px}
      .g-cell{position:relative;background:var(--mp-card);border:2px solid var(--mp-line);border-radius:10px;padding:10px 8px;cursor:pointer;transition:transform .12s,border-color .15s,background .15s;user-select:none;min-height:54px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;overflow:hidden}
      .g-cell:hover{transform:translateY(-2px);box-shadow:var(--mp-shadow)}
      .g-word{font-size:13px;font-weight:800;letter-spacing:-.3px;color:var(--mp-text);line-height:1.15;word-break:break-word}
      .g-meaning{font-size:10px;color:var(--mp-sub);font-weight:600;margin-top:3px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
      .g-status-badge{position:absolute;top:2px;right:4px;font-size:10px;line-height:1}
      .g-none{background:var(--mp-card)}
      .g-o{background:var(--mp-green-soft);border-color:var(--mp-green)}
      .g-o .g-word{color:var(--mp-green-dark)}
      .g-d{background:var(--mp-yellow-soft);border-color:var(--mp-yellow)}
      .g-d .g-word{color:var(--mp-yellow-dark)}
      .g-x{background:var(--mp-red-soft);border-color:var(--mp-red)}
      .g-x .g-word{color:var(--mp-red)}
      .g-active{outline:3px solid var(--mp-blue);outline-offset:1px;box-shadow:0 0 0 4px rgba(49,130,246,.18)}

      .grid-footer-hint{text-align:center;font-size:11px;color:var(--mp-sub);font-weight:600;padding:6px 0 10px}
    `}</style>
  );
}
