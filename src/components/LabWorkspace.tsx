import { useMemo, useState } from 'react';
import { Compass, FileDown, Layers, RotateCcw, Scale, Search } from 'lucide-react';
import {
  RubricSnapshot,
  SemanticSearchSnapshot,
  SvgDraftRecord,
} from '../hooks/useLabDraftStore';
import { AtlasEntry, DeckId, LabTabId, LangCode, SlideItem } from '../types';
import { assembleLabDossier } from '../utils/labPdfReport';
import { GenieHallSimulation } from './lab/GenieHallSimulation';
import { LabReportModal } from './lab/LabReportModal';
import { RubricEvaluatorPanel } from './lab/RubricEvaluatorPanel';
import { SemanticSearchPanel } from './lab/SemanticSearchPanel';
import { SvgLayerStudio } from './lab/SvgLayerStudio';

interface LabWorkspaceProps {
  activeTab: LabTabId;
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  getMergedSlides: (deck: DeckId, lang: LangCode) => SlideItem[];
  totalDraftCount: number;
  svgDrafts: Record<string, SvgDraftRecord>;
  getSvgDraft: (deck: DeckId, lang: LangCode, slideIndex: number) => SvgDraftRecord | null;
  rubricHistory: RubricSnapshot[];
  latestSearch: SemanticSearchSnapshot | null;
  onChangeTab: (tab: LabTabId) => void;
  onChangeDeck: (deck: DeckId) => void;
  onChangeSlide: (slideIndex: number) => void;
  onSaveSvgDraft: (record: SvgDraftRecord) => void;
  onRemoveSvgDraft: (slideKey: string) => void;
  onSaveRubricSnapshot: (snapshot: RubricSnapshot) => void;
  onRemoveRubricSnapshot: (id: string) => void;
  onSaveLatestSearch: (snapshot: SemanticSearchSnapshot) => void;
  onResetAllDrafts: () => void;
  onOpenSlideInReader: (deck: DeckId, slideIndex: number) => void;
  onOpenSlideInStudio: (deck: DeckId, slideIndex: number) => void;
  onOpenLightbox: (entry: AtlasEntry) => void;
  onNotify: (msg: string) => void;
}

const LAB_TABS: Array<{ id: LabTabId; label: string; icon: typeof Layers }> = [
  { id: 'svg', label: 'SVG Layers', icon: Layers },
  { id: 'search', label: 'Semantic Search', icon: Search },
  { id: 'rubric', label: 'Rigor Rubric', icon: Scale },
  { id: 'hall', label: 'Historical Hall', icon: Compass },
];

export function LabWorkspace({
  activeTab,
  deck,
  lang,
  slideIndex,
  getMergedSlides,
  totalDraftCount,
  svgDrafts,
  getSvgDraft,
  rubricHistory,
  latestSearch,
  onChangeTab,
  onChangeDeck,
  onChangeSlide,
  onSaveSvgDraft,
  onRemoveSvgDraft,
  onSaveRubricSnapshot,
  onRemoveRubricSnapshot,
  onSaveLatestSearch,
  onResetAllDrafts,
  onOpenSlideInReader,
  onOpenSlideInStudio,
  onOpenLightbox,
  onNotify,
}: LabWorkspaceProps) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const deckSlides = getMergedSlides(deck, lang);
  const safeIndex = Math.max(0, Math.min(deckSlides.length - 1, slideIndex));
  const currentSlide = deckSlides[safeIndex];
  const existingSvgDraft = getSvgDraft(deck, lang, safeIndex);

  const compiledDossier = useMemo(
    () =>
      assembleLabDossier({
        svgDrafts,
        rubricHistory,
        latestSearch,
        getMergedSlides,
      }),
    [getMergedSlides, latestSearch, rubricHistory, svgDrafts]
  );

  const canExportPdf =
    compiledDossier.counts.svgDiagrams > 0 ||
    compiledDossier.counts.rubricAudits > 0 ||
    compiledDossier.counts.searchMatches > 0;

  if (!currentSlide) return null;

  return (
    <div className="max-w-[1360px] mx-auto px-6 sm:px-10 py-8 lg:py-10 space-y-8">
      <header className="pb-6 border-b-[1.5px] border-[#1c1c1c] dark:border-[#f2efeb]/35 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7e2a1f] dark:text-[#e5988b]">
            Experimental Testbench · Non-Destructive Draft Layer
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#1c1c1c] dark:text-[#f2efeb]">
            Research & Slide Lab
          </h1>
          <p className="text-sm leading-relaxed text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
            Test editable vector diagrams, conceptual similarity search, calibrated source-rigor rubrics, and a walkable Palácio Cruz e Sousa hall without altering canonical slides or archival records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] tabular-nums text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
            {totalDraftCount} saved item{totalDraftCount === 1 ? '' : 's'}
          </span>

          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            disabled={!canExportPdf}
            title={
              canExportPdf
                ? 'Preview and download formatted A4 PDF dossier'
                : 'Save an SVG draft, rubric snapshot, or search result to export a PDF report'
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] hover:bg-[#7e2a1f] dark:hover:bg-[#e5988b] disabled:opacity-40 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>

          {totalDraftCount > 0 && !confirmResetOpen && (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#7e2a1f] hover:text-[#7e2a1f] dark:hover:border-[#e5988b] dark:hover:text-[#e5988b] font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Drafts</span>
            </button>
          )}

          {confirmResetOpen && (
            <div className="flex items-center gap-2 border border-[#7e2a1f] dark:border-[#e5988b] px-3 py-1.5 bg-[#7e2a1f]/5 dark:bg-[#e5988b]/10">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] dark:text-[#e5988b]">
                Clear all?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetAllDrafts();
                  setConfirmResetOpen(false);
                  onNotify('All lab drafts cleared.');
                }}
                className="px-2.5 py-1 bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-wider"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 hover:underline"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 pb-4">
        <div role="tablist" aria-label="Lab tools" className="flex flex-wrap items-center gap-2">
          {LAB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] border font-mono text-[10px] uppercase tracking-[0.12em] transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] border-[#1c1c1c] dark:border-[#f2efeb] font-bold'
                    : 'border-[#1c1c1c]/30 dark:border-[#f2efeb]/30 text-[#1c1c1c]/75 dark:text-[#f2efeb]/80 hover:border-[#1c1c1c] dark:hover:border-[#f2efeb]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab !== 'hall' && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Active deck"
              value={deck}
              onChange={(e) => onChangeDeck(e.target.value as DeckId)}
              className="px-3 py-2 min-h-[40px] bg-white/80 dark:bg-[#1a1a1a] border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 font-mono text-[10px] uppercase tracking-wider text-[#1c1c1c] dark:text-[#f2efeb]"
            >
              <option value="representacao">DOC. 01 · Paper</option>
              <option value="trajeto">DOC. 02 · Trajectory</option>
            </select>

            <select
              aria-label="Active slide"
              value={safeIndex}
              onChange={(e) => onChangeSlide(Number(e.target.value))}
              className="px-3 py-2 min-h-[40px] max-w-[260px] bg-white/80 dark:bg-[#1a1a1a] border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 font-mono text-[10px] text-[#1c1c1c] dark:text-[#f2efeb]"
            >
              {deckSlides.map((s, idx) => (
                <option key={idx} value={idx}>
                  {String(idx + 1).padStart(2, '0')} · {s.title.replace(/\n/g, ' ').slice(0, 44)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <section className="p-5 sm:p-8 bg-white/75 dark:bg-[#161616] backdrop-blur-[4px] border border-[#1c1c1c]/30 dark:border-[#f2efeb]/30">
        {activeTab === 'svg' && (
          <SvgLayerStudio
            deck={deck}
            lang={lang}
            slideIndex={safeIndex}
            slide={currentSlide}
            existingDraft={existingSvgDraft}
            onSaveDraft={onSaveSvgDraft}
            onRemoveDraft={onRemoveSvgDraft}
            onOpenInReader={() => onOpenSlideInReader(deck, safeIndex)}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'search' && (
          <SemanticSearchPanel
            deck={deck}
            lang={lang}
            slideIndex={safeIndex}
            activeSlide={currentSlide}
            getMergedSlides={getMergedSlides}
            latestSearch={latestSearch}
            onSaveLatestSearch={onSaveLatestSearch}
            onOpenSlide={onOpenSlideInReader}
            onScoreSlide={(targetDeck, targetSlideIndex) => {
              onChangeDeck(targetDeck);
              onChangeSlide(targetSlideIndex);
              onChangeTab('rubric');
            }}
            onOpenPlate={onOpenLightbox}
          />
        )}

        {activeTab === 'rubric' && (
          <RubricEvaluatorPanel
            deck={deck}
            lang={lang}
            slideIndex={safeIndex}
            slide={currentSlide}
            rubricHistory={rubricHistory}
            onSaveSnapshot={onSaveRubricSnapshot}
            onRemoveSnapshot={onRemoveRubricSnapshot}
            onOpenInReader={onOpenSlideInReader}
            onOpenInStudio={onOpenSlideInStudio}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'hall' && <GenieHallSimulation onNotify={onNotify} />}
      </section>

      {reportModalOpen && (
        <LabReportModal
          dossier={compiledDossier}
          onClose={() => setReportModalOpen(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
