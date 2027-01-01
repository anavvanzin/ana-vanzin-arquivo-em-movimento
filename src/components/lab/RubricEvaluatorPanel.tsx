import { useMemo, useState } from 'react';
import { ArrowUpRight, Loader2, PenLine, Save, Scale, Trash2 } from 'lucide-react';
import { getAtlasForSlide } from '../../data/atlasCatalog';
import {
  DecisionChoiceAnswer,
  DecisionNoulAnswer,
  DecisionScoreAnswer,
  makeSlideKey,
  RubricSnapshot,
} from '../../hooks/useLabDraftStore';
import { DeckId, LangCode, SlideItem } from '../../types';

interface RubricEvaluatorPanelProps {
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  slide: SlideItem;
  rubricHistory: RubricSnapshot[];
  onSaveSnapshot: (snapshot: RubricSnapshot) => void;
  onRemoveSnapshot: (id: string) => void;
  onOpenInReader: (deck: DeckId, slideIndex: number) => void;
  onOpenInStudio: (deck: DeckId, slideIndex: number) => void;
  onNotify: (msg: string) => void;
}

interface RubricAnswers {
  source_attributed?: DecisionNoulAnswer;
  overclaim_risk?: DecisionNoulAnswer;
  analytical_function?: DecisionChoiceAnswer;
  evidentiary_readiness?: DecisionScoreAnswer;
  visual_legal_link?: DecisionScoreAnswer;
}

async function encodeImageAsSmallJpeg(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxW = 512;
        const scale = Math.min(1, maxW / Math.max(1, img.width));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve(dataUrl);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function pct(val: number | undefined): string {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return `${Math.round(val * 100)}%`;
}

export function RubricEvaluatorPanel({
  deck,
  lang,
  slideIndex,
  slide,
  rubricHistory,
  onSaveSnapshot,
  onRemoveSnapshot,
  onOpenInReader,
  onOpenInStudio,
  onNotify,
}: RubricEvaluatorPanelProps) {
  const linkedPlates = useMemo(() => getAtlasForSlide(deck, slideIndex), [deck, slideIndex]);
  const [attachPlate, setAttachPlate] = useState<boolean>(linkedPlates.length > 0);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<RubricAnswers | null>(null);
  const [evaluatedFor, setEvaluatedFor] = useState<string>('');

  const handleEvaluate = async () => {
    if (evaluating) return;
    setEvaluating(true);
    setError(null);
    try {
      let plateImageBase64: string | undefined;
      if (attachPlate && linkedPlates[0]) {
        const encoded = await encodeImageAsSmallJpeg(linkedPlates[0].imageSrc);
        if (encoded) plateImageBase64 = encoded;
      }

      const resp = await fetch('/api/lab/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deck,
          lang,
          slideIndex,
          slide: {
            title: slide.title,
            blocks: slide.blocks,
            footer: slide.footer || '',
            source: slide.source || '',
          },
          ...(plateImageBase64 ? { plateImageBase64, plateMimeType: 'image/jpeg' } : {}),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `Evaluation failed (${resp.status}).`);
      }
      setAnswers(data.answers as RubricAnswers);
      setEvaluatedFor(
        `${deck === 'representacao' ? 'DOC. 01' : 'DOC. 02'} · ${lang.toUpperCase()} · Slide ${String(slideIndex + 1).padStart(2, '0')}`
      );
      onNotify('Calibrated rigor rubric completed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to score slide.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleSaveSnapshot = () => {
    if (!answers) return;
    const snap: RubricSnapshot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      slideKey: makeSlideKey(deck, lang, slideIndex),
      deck,
      lang,
      slideIndex,
      slideTitle: slide.title.replace(/\n/g, ' '),
      evaluatedAt: new Date().toISOString(),
      answers,
    };
    onSaveSnapshot(snap);
    onNotify('Rubric snapshot saved to local lab history.');
  };

  const renderProbBars = (
    probabilities: Record<string, number> | undefined,
    legend?: Record<string, string>,
    selectedKey?: string
  ) => {
    if (!probabilities) return null;
    const entries = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
    return (
      <div className="space-y-2 pt-2">
        {entries.map(([key, prob]) => {
          const isSelected = selectedKey === key;
          const pctVal = Math.max(0, Math.min(100, Math.round(prob * 100)));
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-[11px]">
                <span
                  className={
                    isSelected
                      ? 'font-mono font-bold text-[#7e2a1f] dark:text-[#e5988b]'
                      : 'text-[#1c1c1c]/75 dark:text-[#f2efeb]/80'
                  }
                >
                  {legend?.[key] ? `${key} — ${legend[key]}` : key}
                </span>
                <span className="font-mono tabular-nums text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 shrink-0">
                  {pctVal}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#1c1c1c]/12 dark:bg-[#f2efeb]/15 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    isSelected
                      ? 'bg-[#7e2a1f] dark:bg-[#e5988b]'
                      : 'bg-[#1c1c1c]/35 dark:bg-[#f2efeb]/40'
                  }`}
                  style={{ width: `${pctVal}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/20">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f] dark:text-[#e5988b]">
            Gemini Decision 2 · Zero-token calibrated evaluation
          </p>
          <p className="text-sm text-[#1c1c1c]/80 dark:text-[#f2efeb]/85">
            Audits source attribution, overclaim risk, iconocratic analytical function, evidentiary readiness (0–4), and legal-visual distinction (0–3).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {linkedPlates.length > 0 && (
            <label className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 cursor-pointer">
              <input
                type="checkbox"
                checked={attachPlate}
                onChange={(e) => setAttachPlate(e.target.checked)}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>Include linked plate</span>
            </label>
          )}

          <button
            type="button"
            onClick={handleEvaluate}
            disabled={evaluating}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[40px] bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] hover:bg-[#7e2a1f] dark:hover:bg-[#e5988b] disabled:opacity-40 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap"
          >
            {evaluating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Scoring…</span>
              </>
            ) : (
              <>
                <Scale className="w-3.5 h-3.5" />
                <span>Run Rubric Check</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 border border-[#7e2a1f] dark:border-[#e5988b] bg-[#7e2a1f]/5 dark:bg-[#e5988b]/10 text-xs text-[#7e2a1f] dark:text-[#f3b8ad]"
        >
          {error}
        </div>
      )}

      {answers ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
              Latest evaluation: <strong className="text-[#1c1c1c] dark:text-[#f2efeb]">{evaluatedFor}</strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-[0.1em] hover:opacity-90"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Snapshot</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInStudio(deck, slideIndex)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 font-mono text-[10px] uppercase tracking-[0.1em] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Revise in Studio</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/65 dark:bg-[#1a1a1a] space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                Source Attribution (noul)
              </p>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-3xl tabular-nums text-[#1c1c1c] dark:text-[#f2efeb]">
                  {pct(answers.source_attributed?.noul)}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                  {typeof answers.source_attributed?.noul === 'number'
                    ? answers.source_attributed.noul >= 0.65
                      ? 'Cited'
                      : 'Needs locator'
                    : '—'}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#1c1c1c]/12 dark:bg-[#f2efeb]/15 overflow-hidden">
                <div
                  className="h-full bg-[#14532d] dark:bg-[#6ee7b7]"
                  style={{ width: `${Math.round((answers.source_attributed?.noul || 0) * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70 pt-1">
                Probability that the slide explicitly cites a primary norm, shelfmark, edition, or reference.
              </p>
            </div>

            <div className="p-5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/65 dark:bg-[#1a1a1a] space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                Overclaim Risk (noul)
              </p>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-3xl tabular-nums text-[#1c1c1c] dark:text-[#f2efeb]">
                  {pct(answers.overclaim_risk?.noul)}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] dark:text-[#e5988b]">
                  {typeof answers.overclaim_risk?.noul === 'number'
                    ? answers.overclaim_risk.noul >= 0.55
                      ? 'Review wording'
                      : 'Appropriately hedged'
                    : '—'}
                </span>
              </div>
              <div className="w-full h-1.5 bg-[#1c1c1c]/12 dark:bg-[#f2efeb]/15 overflow-hidden">
                <div
                  className="h-full bg-[#7e2a1f] dark:bg-[#e5988b]"
                  style={{ width: `${Math.round((answers.overclaim_risk?.noul || 0) * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70 pt-1">
                Probability of an unverified causal claim, purchase route, or compensation thesis stated as fact.
              </p>
            </div>

            <div className="p-5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/65 dark:bg-[#1a1a1a] space-y-2 md:col-span-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                  Analytical Function (choice)
                </p>
                <span className="font-serif text-xl font-medium capitalize text-[#7e2a1f] dark:text-[#e5988b]">
                  {answers.analytical_function?.choice || '—'}
                </span>
              </div>
              {renderProbBars(
                answers.analytical_function?.probabilities,
                undefined,
                answers.analytical_function?.choice
              )}
            </div>

            <div className="p-5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/65 dark:bg-[#1a1a1a] space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                  Evidentiary Readiness (0–4)
                </p>
                <span className="font-serif text-3xl tabular-nums text-[#1c1c1c] dark:text-[#f2efeb]">
                  {typeof answers.evidentiary_readiness?.score === 'number'
                    ? `${answers.evidentiary_readiness.score} / 4`
                    : '—'}
                </span>
              </div>
              {renderProbBars(
                answers.evidentiary_readiness?.probabilities,
                answers.evidentiary_readiness?.legend,
                answers.evidentiary_readiness
                  ? String(answers.evidentiary_readiness.score)
                  : undefined
              )}
            </div>

            <div className="p-5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/65 dark:bg-[#1a1a1a] space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                  Visual–Legal Distinction (0–3)
                </p>
                <span className="font-serif text-3xl tabular-nums text-[#1c1c1c] dark:text-[#f2efeb]">
                  {typeof answers.visual_legal_link?.score === 'number'
                    ? `${answers.visual_legal_link.score} / 3`
                    : '—'}
                </span>
              </div>
              {renderProbBars(
                answers.visual_legal_link?.probabilities,
                answers.visual_legal_link?.legend,
                answers.visual_legal_link ? String(answers.visual_legal_link.score) : undefined
              )}
            </div>
          </div>
        </div>
      ) : (
        !evaluating && (
          <div className="py-12 text-center border border-dashed border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 space-y-2">
            <Scale className="w-6 h-6 mx-auto text-[#1c1c1c]/30 dark:text-[#f2efeb]/35" />
            <p className="font-serif text-lg text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
              Ready to score Slide {String(slideIndex + 1).padStart(2, '0')}
            </p>
            <p className="text-xs text-[#1c1c1c]/55 dark:text-[#f2efeb]/60 max-w-md mx-auto">
              Run a calibrated Decision 2 check to inspect evidentiary readiness and overclaim risk before saving a snapshot.
            </p>
          </div>
        )
      )}

      {rubricHistory.length > 0 && (
        <section className="pt-6 border-t border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 space-y-3">
          <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
            Saved snapshots ({rubricHistory.length})
          </h3>
          <div className="divide-y divide-[#1c1c1c]/12 dark:divide-[#f2efeb]/15 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 bg-white/55 dark:bg-[#1a1a1a]">
            {rubricHistory.map((snap) => (
              <div
                key={snap.id}
                className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] dark:text-[#e5988b]">
                    {snap.deck === 'representacao' ? 'DOC. 01' : 'DOC. 02'} · {snap.lang.toUpperCase()} · Slide{' '}
                    {String(snap.slideIndex + 1).padStart(2, '0')}
                  </p>
                  <p className="font-serif text-base text-[#1c1c1c] dark:text-[#f2efeb] truncate max-w-md">
                    {snap.slideTitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 font-mono text-[10px] tabular-nums text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
                  <span>Attr: {pct(snap.answers.source_attributed?.noul)}</span>
                  <span>Risk: {pct(snap.answers.overclaim_risk?.noul)}</span>
                  <span>
                    Ready:{' '}
                    {typeof snap.answers.evidentiary_readiness?.score === 'number'
                      ? `${snap.answers.evidentiary_readiness.score}/4`
                      : '—'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenInReader(snap.deck, snap.slideIndex)}
                    className="inline-flex items-center gap-1 hover:text-[#7e2a1f] dark:hover:text-[#e5988b] hover:underline"
                  >
                    <span>Open</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveSnapshot(snap.id)}
                    aria-label="Remove snapshot"
                    className="p-1 text-[#1c1c1c]/50 dark:text-[#f2efeb]/50 hover:text-[#7e2a1f] dark:hover:text-[#e5988b]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
