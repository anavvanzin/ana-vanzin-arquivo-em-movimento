import { useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Columns2,
  Expand,
  ExternalLink,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Maximize2,
  PenLine,
  Presentation,
  Printer,
  Scale,
  Search,
  Trash2,
} from 'lucide-react';
import { getAtlasForSlide, LANGUAGES } from '../data/atlasCatalog';
import { PORTAL_COPY } from '../data/portalCopy';
import { SvgDraftRecord } from '../hooks/useLabDraftStore';
import { AtlasEntry, DeckId, LabTabId, LangCode, ReviewStatus, SlideItem, UIStrings } from '../types';
import { ArchivalPlateImage } from './ArchivalPlateImage';
import { SlideStageCanvas } from './SlideStageCanvas';

const READER_LABELS: Record<
  LangCode,
  {
    editorialView: string;
    originalPptx: string;
    filmstrip: string;
    originalNotice: string;
    notesHeading: string;
  }
> = {
  pt: {
    editorialView: 'Composição',
    originalPptx: 'Original PPTX',
    filmstrip: 'Miniaturas',
    originalNotice: 'Captura original em inglês (exportação PPTX)',
    notesHeading: 'Notas e leitura analítica',
  },
  en: {
    editorialView: 'Editorial',
    originalPptx: 'Original PPTX',
    filmstrip: 'Filmstrip',
    originalNotice: 'Original English export (PPTX capture)',
    notesHeading: 'Analytical reading notes',
  },
  fr: {
    editorialView: 'Composition',
    originalPptx: 'Original PPTX',
    filmstrip: 'Vignettes',
    originalNotice: 'Capture originale en anglais (export PPTX)',
    notesHeading: 'Notes de lecture analytique',
  },
  it: {
    editorialView: 'Composizione',
    originalPptx: 'Originale PPTX',
    filmstrip: 'Miniature',
    originalNotice: 'Cattura originale in inglese (export PPTX)',
    notesHeading: 'Note di lettura analitica',
  },
  nl: {
    editorialView: 'Compositie',
    originalPptx: 'Origineel PPTX',
    filmstrip: 'Miniaturen',
    originalNotice: 'Originele Engelse export (PPTX-opname)',
    notesHeading: 'Analytische leesnotities',
  },
};

interface SlideReaderProps {
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  slides: SlideItem[];
  ui: UIStrings;
  slideStatus?: ReviewStatus;
  isModified: boolean;
  onChangeSlide: (index: number) => void;
  onChangeLang: (lang: LangCode) => void;
  onChangeDeck: (deck: DeckId) => void;
  onOpenLightbox: (entry: AtlasEntry, compareWithId?: string) => void;
  onOpenPresenter: () => void;
  onOpenStudioForSlide: () => void;
  onOpenSources: () => void;
  attachedSvgDraft?: SvgDraftRecord | null;
  onDiscardSvgDraft?: (slideKey: string) => void;
  onOpenLab?: (tab: LabTabId) => void;
  onNotify: (msg: string) => void;
}

export function SlideReader({
  deck,
  lang,
  slideIndex,
  slides,
  ui,
  slideStatus,
  isModified,
  onChangeSlide,
  onChangeLang,
  onChangeDeck,
  onOpenLightbox,
  onOpenPresenter,
  onOpenStudioForSlide,
  onOpenSources,
  attachedSvgDraft = null,
  onDiscardSvgDraft,
  onOpenLab,
  onNotify,
}: SlideReaderProps) {
  const [tocOpen, setTocOpen] = useState(false);
  const [filmstripOpen, setFilmstripOpen] = useState(false);
  const [stageView, setStageView] = useState<'editorial' | 'original' | 'draft'>('editorial');

  const safeIndex = Math.max(0, Math.min(slides.length - 1, slideIndex));
  const current = slides[safeIndex];
  const linkedAtlas = getAtlasForSlide(deck, safeIndex);
  const copy = PORTAL_COPY[lang] || PORTAL_COPY.pt;
  const rLabels = READER_LABELS[lang] || READER_LABELS.pt;

  const sanitizedDraftSvg = useMemo(() => {
    if (!attachedSvgDraft?.editedSvg) return '';
    return DOMPurify.sanitize(attachedSvgDraft.editedSvg, {
      USE_PROFILES: { svg: true },
      ADD_ATTR: ['viewBox', 'preserveAspectRatio', 'xmlns', 'data-layer-hidden'],
    });
  }, [attachedSvgDraft]);

  useEffect(() => {
    if (!attachedSvgDraft && stageView === 'draft') {
      setStageView('editorial');
    }
  }, [attachedSvgDraft, stageView]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        if (safeIndex < slides.length - 1) onChangeSlide(safeIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        if (safeIndex > 0) onChangeSlide(safeIndex - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        onChangeSlide(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        onChangeSlide(slides.length - 1);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setTocOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        onOpenPresenter();
      } else if (e.key.toLowerCase() === 'z' && linkedAtlas.length > 0) {
        e.preventDefault();
        onOpenLightbox(
          linkedAtlas[0],
          linkedAtlas.length > 1 ? linkedAtlas[1].id : undefined
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [linkedAtlas, onChangeSlide, onOpenLightbox, onOpenPresenter, safeIndex, slides.length]);

  if (!current) return null;

  const isTwoColumnComparison =
    current.blocks.length === 2 && current.blocks.every((b) => Boolean(b.label.trim()));
  const isFourFunctionsGrid =
    current.blocks.length === 4 && current.blocks.every((b) => Boolean(b.label.trim()));

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      onNotify(ui.copied);
    } catch {
      onNotify(ui.copyError);
    }
  };

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      onNotify(ui.fullscreenError);
    }
  };

  const progressPct = ((safeIndex + 1) / slides.length) * 100;

  return (
    <div>
      {/* Interactive Reader View (Hidden on Print) */}
      <div className="no-print max-w-[1360px] mx-auto px-6 sm:px-10 py-8 lg:py-10 space-y-8">
        {/* Workspace Utility Sub-bar */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="group"
                aria-label="Alternar dossiê"
                className="flex items-center border border-[#1c1c1c] dark:border-[#f2efeb]/65 bg-white/50 dark:bg-[#1a1a1a]"
              >
                <button
                  type="button"
                  onClick={() => onChangeDeck('representacao')}
                  className={`px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0 ${
                    deck === 'representacao'
                      ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d]'
                      : 'text-[#1c1c1c]/75 dark:text-[#f2efeb]/80 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                  }`}
                >
                  {copy.deck01Short}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeDeck('trajeto')}
                  className={`px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border-l border-[#1c1c1c] dark:border-[#f2efeb]/65 transition-colors whitespace-nowrap shrink-0 ${
                    deck === 'trajeto'
                      ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d]'
                      : 'text-[#1c1c1c]/75 dark:text-[#f2efeb]/80 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                  }`}
                >
                  {copy.deck02Short}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                aria-expanded={tocOpen}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border transition-colors whitespace-nowrap shrink-0 ${
                  tocOpen
                    ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] border-[#1c1c1c] dark:border-[#f2efeb]'
                    : 'border-[#1c1c1c] dark:border-[#f2efeb]/65 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>{ui.toc}</span>
              </button>

              <button
                type="button"
                onClick={() => setFilmstripOpen((v) => !v)}
                aria-expanded={filmstripOpen}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border transition-colors whitespace-nowrap shrink-0 ${
                  filmstripOpen
                    ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] border-[#1c1c1c] dark:border-[#f2efeb]'
                    : 'border-[#1c1c1c]/45 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{rLabels.filmstrip}</span>
              </button>
            </div>

            {/* 5-Language Synced Selector */}
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/70 hidden sm:inline">
                {ui.lang}:
              </span>
              <div
                role="navigation"
                aria-label={ui.lang}
                className="flex items-center border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 bg-white/50 dark:bg-[#1a1a1a] p-0.5"
              >
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => onChangeLang(l.code)}
                    title={l.nativeLabel}
                    aria-current={l.code === lang ? 'true' : undefined}
                    className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                      l.code === lang
                        ? 'bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                        : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2px Continuous Reading Depth Rail */}
          <div
            role="progressbar"
            aria-label={ui.toc}
            aria-valuemin={1}
            aria-valuemax={slides.length}
            aria-valuenow={safeIndex + 1}
            className="w-full h-[2px] bg-[#1c1c1c]/15 dark:bg-[#f2efeb]/20 overflow-hidden"
          >
            <div
              className="h-full bg-[#7e2a1f] dark:bg-[#e5988b] transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>

        {/* Collapsible Table of Contents Drawer */}
        {tocOpen && (
          <nav
            aria-label={ui.toc}
            className="p-6 bg-white/75 dark:bg-[#161616] backdrop-blur-[4px] border-[1.5px] border-[#1c1c1c] dark:border-[#f2efeb]/65"
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/20">
              <h2 className="font-serif text-2xl font-medium text-[#1c1c1c] dark:text-[#f2efeb]">
                {ui.toc} — {deck === 'trajeto' ? ui.trajeto : ui.representacao}
              </h2>
              <button
                type="button"
                onClick={() => setTocOpen(false)}
                className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7e2a1f] dark:text-[#e5988b] hover:underline"
              >
                {ui.close}
              </button>
            </div>
            <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
              {slides.map((s, idx) => {
                const active = idx === safeIndex;
                return (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeSlide(idx);
                        setTocOpen(false);
                      }}
                      className={`w-full flex items-baseline gap-2.5 py-1.5 px-2.5 text-left text-xs border transition-colors ${
                        active
                          ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] border-[#1c1c1c] dark:border-[#f2efeb] font-medium'
                          : 'border-transparent text-[#1c1c1c]/80 dark:text-[#f2efeb]/85 hover:border-[#1c1c1c]/30 dark:hover:border-[#f2efeb]/40 hover:bg-white dark:hover:bg-[#222222]'
                      }`}
                    >
                      <span className="font-mono text-[10px] tabular-nums opacity-75 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate">{s.title.replace(/\n/g, ' ')}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
        )}

        {/* Collapsible Visual Thumbnail Filmstrip */}
        {filmstripOpen && (
          <div
            aria-label={rLabels.filmstrip}
            className="p-4 sm:p-5 bg-white/75 dark:bg-[#161616] backdrop-blur-[4px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/35 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/70 dark:text-[#f2efeb]/75">
                {rLabels.filmstrip} · {slides.length} {deck === 'trajeto' ? ui.trajeto : ui.representacao}
              </p>
              <button
                type="button"
                onClick={() => setFilmstripOpen(false)}
                className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7e2a1f] dark:text-[#e5988b] hover:underline"
              >
                {ui.close}
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {slides.map((s, idx) => {
                const active = idx === safeIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onChangeSlide(idx)}
                    aria-current={active ? 'true' : undefined}
                    className={`group shrink-0 w-40 sm:w-44 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7e2a1f] dark:focus-visible:outline-[#e5988b] ${
                      active
                        ? 'ring-2 ring-[#7e2a1f] dark:ring-[#e5988b]'
                        : 'opacity-80 hover:opacity-100 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20'
                    }`}
                  >
                    <div className="w-full aspect-[16/9] overflow-hidden bg-[#171513]">
                      <SlideStageCanvas
                        deck={deck}
                        lang={lang}
                        slideIndex={idx}
                        totalSlides={slides.length}
                        slide={s}
                        variant="thumb"
                      />
                    </div>
                    <p
                      className={`px-2 py-1.5 font-mono text-[9px] truncate ${
                        active
                          ? 'bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                          : 'bg-[#f2efeb] dark:bg-[#1e1e1e] text-[#1c1c1c]/80 dark:text-[#f2efeb]/80'
                      }`}
                    >
                      {String(idx + 1).padStart(2, '0')} · {s.title.replace(/\n/g, ' ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Asymmetric Two-Column Museum Folio Canvas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start min-h-[460px]">
          {/* Left Margin Rail (Folio Number + Linked Study Plates) */}
          <aside className="lg:col-span-3 space-y-6 lg:sticky lg:top-8">
            <div className="pb-5 border-b border-[#1c1c1c]/20 dark:border-[#f2efeb]/25">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f] dark:text-[#e5988b] mb-1.5">
                {deck === 'trajeto' ? ui.trajeto : ui.representacao}
              </p>
              <div className="flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-3xl sm:text-4xl font-bold text-[#1c1c1c] dark:text-[#f2efeb]">
                  {String(safeIndex + 1).padStart(2, '0')}
                </span>
                <span className="text-xs text-[#1c1c1c]/60 dark:text-[#f2efeb]/70">
                  {ui.of} {String(slides.length).padStart(2, '0')}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
                {slideStatus === 'approved' ? (
                  <span className="inline-flex items-center gap-1 text-[#14532d] dark:text-[#6ee7b7] font-bold">
                    <Check className="w-3 h-3" />
                    {copy.translationReviewed}
                  </span>
                ) : (
                  <span>{copy.reviewPending}</span>
                )}
                {isModified && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#7e2a1f] dark:text-[#e5988b]">{copy.authorialEditActive}</span>
                  </>
                )}
              </div>
            </div>

            {/* Linked Iconographic Study Plates for This Slide */}
            {linkedAtlas.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
                    {copy.platesHeading(linkedAtlas.length)}
                  </p>
                  {linkedAtlas.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => onOpenLightbox(linkedAtlas[0], linkedAtlas[1].id)}
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] dark:text-[#e5988b] hover:underline"
                    >
                      <Columns2 className="w-3 h-3" />
                      <span>{copy.compareBtn}</span>
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {linkedAtlas.map((plate) => (
                    <button
                      key={plate.id}
                      type="button"
                      onClick={() => onOpenLightbox(plate)}
                      className="group w-full text-left bg-white/70 dark:bg-[#1a1a1a] border border-[#1c1c1c]/25 dark:border-[#f2efeb]/30 hover:border-[#1c1c1c] dark:hover:border-[#f2efeb] overflow-hidden transition-colors"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#e7e2da] dark:bg-[#121212] border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/15">
                        <ArchivalPlateImage
                          src={plate.imageSrc}
                          alt={plate.imageAlt}
                          accessionCode={plate.accessionCode}
                          title={plate.title}
                          className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.04]"
                        />
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-[#1c1c1c] text-[#f2efeb] font-mono text-[10px] uppercase tracking-wider border border-white/20">
                          <Expand className="w-2.5 h-2.5" />
                          <span>{copy.loupeBadge}</span>
                        </span>
                      </div>
                      <div className="p-3 space-y-0.5">
                        <p className="font-mono text-[10px] text-[#7e2a1f] dark:text-[#e5988b] tabular-nums">
                          {plate.year} · {plate.accessionCode}
                        </p>
                        <p className="font-serif text-sm font-medium leading-snug text-[#1c1c1c] dark:text-[#f2efeb] line-clamp-2">
                          {plate.title}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Main Slide Reading Folio */}
          <article
            id={`slide-${String(safeIndex + 1).padStart(2, '0')}`}
            className="lg:col-span-9 p-5 sm:p-8 lg:p-10 bg-white/75 dark:bg-[#161616] backdrop-blur-[4px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/35 space-y-7"
          >
            {/* Stage Toolbar: Composition / Original PPTX Switch + Quick Presenter */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
                <span className="tabular-nums text-[#7e2a1f] dark:text-[#e5988b] font-bold">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[260px] sm:max-w-md">{current.title.replace(/\n/g, ' ')}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(current.slideImage || attachedSvgDraft) && (
                  <div
                    role="group"
                    aria-label="Visualização da lâmina"
                    className="flex items-center border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 bg-[#f2efeb] dark:bg-[#121212] p-0.5 font-mono text-[10px] uppercase tracking-wider"
                  >
                    <button
                      type="button"
                      onClick={() => setStageView('editorial')}
                      className={`px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                        stageView === 'editorial'
                          ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                          : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                      }`}
                    >
                      {rLabels.editorialView}
                    </button>
                    {current.slideImage && (
                      <button
                        type="button"
                        onClick={() => setStageView('original')}
                        className={`px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                          stageView === 'original'
                            ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                            : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                        }`}
                      >
                        {rLabels.originalPptx}
                      </button>
                    )}
                    {attachedSvgDraft && (
                      <button
                        type="button"
                        onClick={() => setStageView('draft')}
                        className={`px-2.5 py-1 transition-colors whitespace-nowrap shrink-0 ${
                          stageView === 'draft'
                            ? 'bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                            : 'text-[#7e2a1f] dark:text-[#e5988b] hover:opacity-80'
                        }`}
                      >
                        Draft SVG
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onOpenPresenter}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-wider transition-colors whitespace-nowrap shrink-0"
                  title={`${copy.presenterShortBtn} (P)`}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span className="hidden sm:inline">{copy.presenterShortBtn}</span>
                </button>
              </div>
            </div>

            {attachedSvgDraft && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#7e2a1f]/25 dark:border-[#e5988b]/30 font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] dark:text-[#e5988b]">
                <span>Non-destructive Draft SVG attached</span>
                <div className="flex items-center gap-3">
                  {onOpenLab && (
                    <button
                      type="button"
                      onClick={() => onOpenLab('svg')}
                      className="hover:underline"
                    >
                      Edit layers
                    </button>
                  )}
                  {onDiscardSvgDraft && (
                    <button
                      type="button"
                      onClick={() => onDiscardSvgDraft(attachedSvgDraft.slideKey)}
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Discard draft</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Primary 16:9 Live Editorial Slide Stage (or Original PPTX Capture / Draft SVG) */}
            <div className="relative group w-full border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 shadow-sm overflow-hidden bg-[#171513]">
              <div className="relative aspect-[16/9] w-full flex items-center justify-center">
                {stageView === 'draft' && sanitizedDraftSvg ? (
                  <div
                    key={`${deck}-${lang}-${safeIndex}-draft`}
                    className="w-full h-full bg-[#f2efeb] dark:bg-[#151515] p-3 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full animate-slide-enter"
                    dangerouslySetInnerHTML={{ __html: sanitizedDraftSvg }}
                  />
                ) : stageView === 'original' && current.slideImage ? (
                  <div
                    key={`${deck}-${safeIndex}-orig`}
                    className="relative w-full h-full flex items-center justify-center bg-[#151515] animate-slide-enter"
                  >
                    <img
                      src={current.slideImage}
                      alt={current.title.replace(/\n/g, ' ')}
                      className="w-full h-full object-contain"
                      loading="eager"
                    />
                    <div className="absolute top-3 left-3 bg-[#1c1c1c]/90 text-[#f2efeb] px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider border border-[#f2efeb]/20 pointer-events-none">
                      {rLabels.originalNotice}
                    </div>
                  </div>
                ) : (
                  <div
                    key={`${deck}-${lang}-${safeIndex}-ed`}
                    className="w-full h-full animate-slide-enter"
                  >
                    <SlideStageCanvas
                      deck={deck}
                      lang={lang}
                      slideIndex={safeIndex}
                      totalSlides={slides.length}
                      slide={current}
                      sourceLabel={ui.source}
                      plates={linkedAtlas}
                      onOpenPlate={(plate, compareId) => onOpenLightbox(plate, compareId)}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Structured Analytical Reading Notes Below Stage */}
            <section aria-label={rLabels.notesHeading} className="pt-6 border-t border-[#1c1c1c]/15 dark:border-[#f2efeb]/20 space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#1c1c1c]/55 dark:text-[#f2efeb]/65">
                  {rLabels.notesHeading}
                </p>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/50 dark:text-[#f2efeb]/55">
                  {lang.toUpperCase()}
                </span>
              </div>

              <div
                className={
                  isTwoColumnComparison || isFourFunctionsGrid
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5 items-start'
                    : 'space-y-5 max-w-[68ch]'
                }
              >
                {current.blocks.map((block, bIdx) => (
                  <div
                    key={bIdx}
                    className={
                      isTwoColumnComparison || isFourFunctionsGrid
                        ? 'pt-3 border-t border-[#1c1c1c]/15 dark:border-[#f2efeb]/18 space-y-1.5'
                        : block.label
                        ? 'pt-4 border-t border-[#1c1c1c]/12 dark:border-[#f2efeb]/15 first:pt-0 first:border-t-0 space-y-1.5'
                        : 'space-y-1.5'
                    }
                  >
                    {block.label && (
                      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7e2a1f] dark:text-[#e5988b]">
                        {block.label}
                      </p>
                    )}
                    <p className="text-[0.95rem] sm:text-base leading-[1.7] text-[#1c1c1c]/90 dark:text-[#f2efeb]/88 whitespace-pre-line">
                      {block.text}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Methodological Footnote & Primary Source */}
            {(current.footer || current.source) && (
              <footer className="pt-6 border-t border-[#1c1c1c]/15 dark:border-[#f2efeb]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                {current.footer ? (
                  <p className="font-serif italic text-lg text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 max-w-2xl">
                    {current.footer}
                  </p>
                ) : (
                  <span />
                )}

                {current.source && /^https:\/\//.test(current.source) && (
                  <a
                    href={current.source}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#7e2a1f] dark:text-[#e5988b] hover:underline shrink-0"
                  >
                    <span>{ui.source}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </footer>
            )}
          </article>
        </div>

        {/* Bottom Navigation & Tools Bar */}
        <div className="pt-5 border-t border-[#1c1c1c]/20 dark:border-[#f2efeb]/25 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-start">
            <button
              type="button"
              onClick={() => onChangeSlide(safeIndex - 1)}
              disabled={safeIndex === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c] dark:border-[#f2efeb]/70 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{ui.previous}</span>
            </button>

            <span className="font-mono text-xs tabular-nums text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 px-2">
              {String(safeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
            </span>

            <button
              type="button"
              onClick={() => onChangeSlide(safeIndex + 1)}
              disabled={safeIndex === slides.length - 1}
              className="inline-flex items-center gap-2 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c] dark:border-[#f2efeb] bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] hover:bg-[#7e2a1f] hover:border-[#7e2a1f] dark:hover:bg-[#e5988b] dark:hover:border-[#e5988b] disabled:opacity-30 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <span>{ui.next}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {onOpenLab && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLab('svg')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#7e2a1f] hover:text-[#7e2a1f] dark:hover:border-[#e5988b] dark:hover:text-[#e5988b] transition-colors whitespace-nowrap shrink-0"
                  title="Open slide in SVG Layers Lab"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>SVG Layers</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLab('rubric')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#7e2a1f] hover:text-[#7e2a1f] dark:hover:border-[#e5988b] dark:hover:text-[#e5988b] transition-colors whitespace-nowrap shrink-0"
                  title="Score slide rigor and sourcing in Lab"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>Score</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLab('search')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#7e2a1f] hover:text-[#7e2a1f] dark:hover:border-[#e5988b] dark:hover:text-[#e5988b] transition-colors whitespace-nowrap shrink-0"
                  title="Find semantically similar slides and plates"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Similar</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onOpenStudioForSlide}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors whitespace-nowrap shrink-0"
              title={copy.reviewSlideBtn}
            >
              <PenLine className="w-3.5 h-3.5" />
              <span>{copy.reviewSlideBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPresenter}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors whitespace-nowrap shrink-0"
              title={`${copy.presenterShortBtn} (P)`}
            >
              <Presentation className="w-3.5 h-3.5" />
              <span>{copy.presenterShortBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="p-2 border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors"
              title={ui.copy}
              aria-label={ui.copy}
            >
              <Link2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-2 border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors"
              title={ui.fullscreen}
              aria-label={ui.fullscreen}
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="p-2 border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:border-[#1c1c1c] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:border-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors"
              title={ui.print}
              aria-label={ui.print}
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#1c1c1c]/60 dark:text-[#f2efeb]/70">
          <span>
            {ui.keys} · {copy.shortcutsSuffix(linkedAtlas.length > 0)}
          </span>
          <button
            type="button"
            onClick={onOpenSources}
            className="hover:text-[#7e2a1f] dark:hover:text-[#e5988b] hover:underline"
          >
            {ui.work} · {ui.sources}
          </button>
        </div>
      </div>

      {/* Clean Paginated Print Deck (@media print only) */}
      <div className="hidden print-only">
        {slides.map((s, idx) => (
          <section key={idx} className="print-slide-page">
            <p className="font-mono text-[10pt] text-neutral-500 mb-6">
              ICONOCRACIA · {deck === 'trajeto' ? ui.trajeto : ui.representacao} ·{' '}
              {lang.toUpperCase()} · {idx + 1}/{slides.length} · {ui.printNote}
            </p>
            <h1 className="font-serif text-[24pt] leading-tight mb-6 whitespace-pre-line">
              {s.title}
            </h1>
            <div className="space-y-4">
              {s.blocks.map((b, bIdx) => (
                <div key={bIdx}>
                  {b.label && (
                    <p className="font-mono text-[9pt] uppercase tracking-wider text-neutral-600 mb-1">
                      {b.label}
                    </p>
                  )}
                  <p className="text-[12pt] leading-relaxed whitespace-pre-line">{b.text}</p>
                </div>
              ))}
            </div>
            {s.footer && (
              <p className="mt-8 pt-3 border-t border-neutral-300 font-serif italic text-[10.5pt] text-neutral-600">
                {s.footer}
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
