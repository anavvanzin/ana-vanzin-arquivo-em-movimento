import { Expand, ExternalLink } from 'lucide-react';
import { getAtlasForSlide } from '../data/atlasCatalog';
import { AtlasEntry, DeckId, LangCode, SlideItem } from '../types';
import { ArchivalPlateImage } from './ArchivalPlateImage';

interface SlideStageCanvasProps {
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  totalSlides: number;
  slide: SlideItem;
  sourceLabel?: string;
  plates?: AtlasEntry[];
  /** Compact thumbnail/preview mode disables hover chrome and shrinks padding/type */
  variant?: 'stage' | 'compact' | 'thumb';
  onOpenPlate?: (plate: AtlasEntry, compareWithId?: string) => void;
  className?: string;
}

const SLIDE_UI_META: Record<
  LangCode,
  {
    deck01Header: string;
    deck02Header: string;
    runningAuthor: string;
    openLoupe: string;
    closingLine: string;
    compareAll: string;
    eventTag: string;
    colophonNote: string;
  }
> = {
  pt: {
    deck01Header: 'Entre representação e autenticação',
    deck02Header: 'O que a pesquisa me fez abandonar',
    runningAuthor: 'Ana Vanzin · Iconocracia',
    openLoupe: 'Ampliar prancha',
    closingLine: 'Obrigada · Merci · Thank you',
    compareAll: 'Comparar pranchas',
    eventTag: 'Saberes França–Brasil 2026 · PPGD / UFSC',
    colophonNote: 'Edição de trabalho · Iconocracia',
  },
  en: {
    deck01Header: 'Between Representation and Authentication',
    deck02Header: 'What Research Made Me Abandon',
    runningAuthor: 'Ana Vanzin · Iconocracia',
    openLoupe: 'Inspect plate',
    closingLine: 'Thank you · Obrigada · Merci',
    compareAll: 'Compare plates',
    eventTag: 'Saberes França–Brasil 2026 · PPGD / UFSC',
    colophonNote: 'Working edition · Iconocracia',
  },
  fr: {
    deck01Header: 'Entre représentation et authentification',
    deck02Header: 'Ce que la recherche m’a fait abandonner',
    runningAuthor: 'Ana Vanzin · Iconocracia',
    openLoupe: 'Examiner la planche',
    closingLine: 'Merci · Obrigada · Thank you',
    compareAll: 'Comparer les planches',
    eventTag: 'Saberes França–Brasil 2026 · PPGD / UFSC',
    colophonNote: 'Édition de travail · Iconocracia',
  },
  it: {
    deck01Header: 'Tra rappresentazione e autenticazione',
    deck02Header: 'Ciò che la ricerca mi ha fatto abbandonare',
    runningAuthor: 'Ana Vanzin · Iconocracia',
    openLoupe: 'Ispeziona tavola',
    closingLine: 'Grazie · Obrigada · Merci',
    compareAll: 'Confronta tavole',
    eventTag: 'Saberes França–Brasil 2026 · PPGD / UFSC',
    colophonNote: 'Edizione di lavoro · Iconocracia',
  },
  nl: {
    deck01Header: 'Tussen representatie en authenticatie',
    deck02Header: 'Wat het onderzoek mij deed loslaten',
    runningAuthor: 'Ana Vanzin · Iconocracia',
    openLoupe: 'Plaat inspecteren',
    closingLine: 'Dank u · Obrigada · Merci',
    compareAll: 'Platen vergelijken',
    eventTag: 'Saberes França–Brasil 2026 · PPGD / UFSC',
    colophonNote: 'Werkeditie · Iconocracia',
  },
};

type SlideArchetype =
  | 'cover'
  | 'question-dark'
  | 'four-matrix'
  | 'triptych'
  | 'plate-split'
  | 'legal-dark'
  | 'dialectic'
  | 'colophon'
  | 'ruled-list';

function resolveArchetype(deck: DeckId, slideIndex: number, slide: SlideItem): SlideArchetype {
  if (deck === 'representacao') {
    if (slideIndex === 0) return 'cover';
    if (slideIndex === 1) return 'plate-split';
    if (slideIndex === 2) return 'question-dark';
    if (slideIndex === 4) return 'four-matrix';
    if (slideIndex === 5) return 'triptych';
    if (slideIndex === 7) return 'plate-split';
    if (slideIndex === 8) return 'plate-split';
    if (slideIndex === 9) return 'legal-dark';
    if (slideIndex === 10) return 'plate-split';
    if (slideIndex === 12) return 'colophon';
    return 'ruled-list';
  }

  // DOC. 02 · Trajetória da Tese
  if (slideIndex === 0) return 'cover';
  if (slideIndex === 1 || slideIndex === 12 || slideIndex === 13) return 'question-dark';
  if (slideIndex === 9) return 'legal-dark';
  if (slide.blocks.length === 2 && slide.blocks.every((b) => Boolean(b.label.trim()))) {
    return 'dialectic';
  }
  return 'ruled-list';
}

function SlideRunningFooter({
  meta,
  deck,
  slideIndex,
  totalSlides,
  dark,
  sourceUrl,
  sourceLabel,
  variant,
}: {
  meta: (typeof SLIDE_UI_META)[LangCode];
  deck: DeckId;
  slideIndex: number;
  totalSlides: number;
  dark: boolean;
  sourceUrl?: string;
  sourceLabel?: string;
  variant: 'stage' | 'compact' | 'thumb';
}) {
  if (variant === 'thumb') {
    return (
      <div
        className={`flex items-center justify-between text-[6px] font-mono tracking-wider pt-1 ${
          dark ? 'text-[#f2efeb]/45' : 'text-[#1c1c1c]/45'
        }`}
      >
        <span className="truncate">{deck === 'representacao' ? 'DOC. 01' : 'DOC. 02'}</span>
        <span className="tabular-nums">{String(slideIndex + 1).padStart(2, '0')}</span>
      </div>
    );
  }

  const label = deck === 'representacao' ? meta.deck01Header : meta.deck02Header;

  return (
    <div
      className={`flex items-center justify-between gap-4 border-t pt-2.5 shrink-0 font-mono ${
        variant === 'compact' ? 'text-[8px] pt-2' : 'text-[10px]'
      } tracking-[0.08em] ${
        dark
          ? 'border-[#f2efeb]/15 text-[#f2efeb]/55'
          : 'border-[#1c1c1c]/12 text-[#1c1c1c]/55'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="truncate">
          {meta.runningAuthor} · {label}
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {variant === 'stage' && sourceUrl && /^https:\/\//.test(sourceUrl) && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1 hover:underline ${
              dark ? 'text-[#e5988b]' : 'text-[#7e2a1f]'
            }`}
          >
            <span>{sourceLabel || 'Fonte'}</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        )}
        <span className="tabular-nums font-medium">
          {String(slideIndex + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
        </span>
      </div>
    </div>
  );
}

function PlateFrame({
  plate,
  openLoupeLabel,
  dark,
  aspectClass = 'aspect-[4/3]',
  onClick,
  variant = 'stage',
  caption,
}: {
  plate: AtlasEntry;
  openLoupeLabel: string;
  dark: boolean;
  aspectClass?: string;
  onClick?: () => void;
  variant?: 'stage' | 'compact' | 'thumb';
  caption?: string;
}) {
  const interactive = Boolean(onClick) && variant !== 'thumb';

  const inner = (
    <>
      <div
        className={`relative w-full ${aspectClass} overflow-hidden ${
          dark
            ? 'bg-[#1a1816] border border-[#f2efeb]/18'
            : 'bg-[#e7e1d7] border border-[#1c1c1c]/18'
        }`}
      >
        <ArchivalPlateImage
          src={plate.imageSrc}
          alt={plate.imageAlt}
          accessionCode={plate.accessionCode}
          title={plate.title}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover/plate:scale-[1.03]"
        />
        {interactive && (
          <span
            className={`absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider opacity-0 group-hover/plate:opacity-100 group-focus-visible/plate:opacity-100 transition-opacity duration-150 ${
              dark
                ? 'bg-[#0d0d0d]/90 text-[#f2efeb] border border-[#f2efeb]/30'
                : 'bg-[#1c1c1c]/90 text-[#f2efeb]'
            }`}
          >
            <Expand className="w-2.5 h-2.5" />
            <span>{openLoupeLabel}</span>
          </span>
        )}
      </div>
      {variant !== 'thumb' && (
        <figcaption
          className={`mt-1.5 font-mono tabular-nums leading-snug ${
            variant === 'compact' ? 'text-[7px]' : 'text-[9px] sm:text-[10px]'
          } ${dark ? 'text-[#f2efeb]/60' : 'text-[#1c1c1c]/60'}`}
        >
          {caption || `${plate.year} · ${plate.accessionCode} · ${plate.title}`}
        </figcaption>
      )}
    </>
  );

  if (interactive) {
    return (
      <figure className="w-full min-w-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick?.();
          }}
          className="group/plate block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7e2a1f] dark:focus-visible:outline-[#e5988b]"
          title={`${openLoupeLabel}: ${plate.title}`}
        >
          {inner}
        </button>
      </figure>
    );
  }

  return <figure className="w-full min-w-0">{inner}</figure>;
}

export function SlideStageCanvas({
  deck,
  lang,
  slideIndex,
  totalSlides,
  slide,
  sourceLabel,
  plates,
  variant = 'stage',
  onOpenPlate,
  className = '',
}: SlideStageCanvasProps) {
  const meta = SLIDE_UI_META[lang] || SLIDE_UI_META.pt;
  const resolvedPlates = plates ?? getAtlasForSlide(deck, slideIndex);
  const archetype = resolveArchetype(deck, slideIndex, slide);
  const isDarkSlide = archetype === 'question-dark' || archetype === 'legal-dark';

  const padClass =
    variant === 'thumb'
      ? 'p-2.5'
      : variant === 'compact'
      ? 'p-4 sm:p-5'
      : 'p-5 sm:p-8 lg:p-11';

  const surfaceClass = isDarkSlide
    ? 'bg-[#171513] text-[#f2efeb]'
    : 'bg-[#f4efe7] text-[#1c1a17]';

  const accentText = isDarkSlide ? 'text-[#e5988b]' : 'text-[#7e2a1f]';
  const accentRule = isDarkSlide ? 'border-[#e5988b]/70' : 'border-[#7e2a1f]/70';
  const mutedText = isDarkSlide ? 'text-[#f2efeb]/65' : 'text-[#1c1a17]/60';
  const bodyText = isDarkSlide ? 'text-[#f2efeb]/88' : 'text-[#1c1a17]/88';
  const hairline = isDarkSlide ? 'border-[#f2efeb]/15' : 'border-[#1c1a17]/15';

  // Pick a signature primary plate for split/cover layouts
  const coverPlate =
    deck === 'representacao'
      ? resolvedPlates[0] || getAtlasForSlide('representacao', 1)[0]
      : getAtlasForSlide('representacao', 5)[0];

  const primaryPlate = resolvedPlates[0];

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between select-text ${surfaceClass} ${padClass} ${className}`}
    >
      {/* Subtle architectural hairline inner margin for full stage */}
      {variant === 'stage' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-3 sm:inset-4 border ${
            isDarkSlide ? 'border-[#f2efeb]/8' : 'border-[#1c1a17]/7'
          }`}
        />
      )}

      {/* Main Content Body */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col justify-center">
        {/* 1. COVER / TITLE FOLIO */}
        {archetype === 'cover' && (
          <div className="grid grid-cols-12 gap-4 sm:gap-8 h-full items-center">
            <div className={`${coverPlate ? 'col-span-7' : 'col-span-12'} flex flex-col justify-center space-y-3 sm:space-y-5 min-w-0`}>
              <p
                className={`font-mono uppercase tracking-[0.18em] ${accentText} ${
                  variant === 'thumb'
                    ? 'text-[5px]'
                    : variant === 'compact'
                    ? 'text-[7px]'
                    : 'text-[10px] sm:text-[11px]'
                }`}
              >
                {meta.eventTag}
              </p>

              <h2
                className={`font-serif font-light leading-[1.03] tracking-[-0.015em] whitespace-pre-line ${
                  variant === 'thumb'
                    ? 'text-[11px] leading-tight'
                    : variant === 'compact'
                    ? 'text-lg sm:text-xl'
                    : 'text-2xl sm:text-4xl lg:text-[3.35rem]'
                }`}
              >
                {slide.title}
              </h2>

              {slide.blocks[0] && variant !== 'thumb' && (
                <p
                  className={`font-serif italic ${bodyText} ${
                    variant === 'compact'
                      ? 'text-[9px] line-clamp-2'
                      : 'text-sm sm:text-lg lg:text-xl max-w-[38ch] leading-snug'
                  }`}
                >
                  {slide.blocks[0].text}
                </p>
              )}

              {variant !== 'thumb' && (
                <div className={`pt-3 sm:pt-4 border-t ${accentRule} max-w-md space-y-0.5`}>
                  {slide.blocks.slice(1).map((b, i) => (
                    <div key={i} className={variant === 'compact' ? 'text-[7px] leading-tight' : 'text-[11px] sm:text-xs leading-relaxed'}>
                      {b.label && (
                        <span className="font-medium mr-1.5">{b.label}</span>
                      )}
                      <span className={mutedText}>{b.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {coverPlate && (
              <div className="col-span-5 h-full flex items-center justify-end min-w-0">
                <div className="w-full max-w-[76%]">
                  <PlateFrame
                    plate={coverPlate}
                    openLoupeLabel={meta.openLoupe}
                    dark={isDarkSlide}
                    aspectClass={deck === 'trajeto' ? 'aspect-[4/5]' : 'aspect-[4/4]'}
                    variant={variant}
                    onClick={onOpenPlate ? () => onOpenPlate(coverPlate) : undefined}
                    caption={
                      variant === 'stage'
                        ? `${coverPlate.year} · ${coverPlate.repositoryOrContext.split('·')[0].trim()}`
                        : undefined
                    }
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. MONUMENTAL QUESTION (DARK PROSCENIUM) */}
        {archetype === 'question-dark' && (
          <div className="flex flex-col justify-center max-w-[68ch] space-y-4 sm:space-y-6 my-auto">
            <p
              className={`font-mono uppercase tracking-[0.2em] ${accentText} ${
                variant === 'thumb'
                  ? 'text-[5px]'
                  : variant === 'compact'
                  ? 'text-[7px]'
                  : 'text-[10px] sm:text-[11px]'
              }`}
            >
              {slide.blocks[0]?.label || slide.title.replace(/\n/g, ' ')}
            </p>

            <h2
              className={`font-serif font-light leading-[1.08] tracking-[-0.01em] whitespace-pre-line ${
                variant === 'thumb'
                  ? 'text-[10px] line-clamp-3'
                  : variant === 'compact'
                  ? 'text-base sm:text-xl line-clamp-3'
                  : 'text-xl sm:text-3xl lg:text-[2.75rem]'
              }`}
            >
              {slide.blocks[0]?.text || slide.title}
            </h2>

            {slide.blocks.length > 1 && variant !== 'thumb' && (
              <div className={`pt-4 sm:pt-5 border-t ${hairline} grid grid-cols-1 ${slide.blocks.length >= 3 ? 'sm:grid-cols-2' : ''} gap-4 sm:gap-8`}>
                {slide.blocks.slice(1).map((b, i) => (
                  <div key={i} className="space-y-1">
                    {b.label && (
                      <p
                        className={`font-mono uppercase tracking-[0.16em] ${accentText} ${
                          variant === 'compact' ? 'text-[7px]' : 'text-[9px] sm:text-[10px]'
                        }`}
                      >
                        {b.label}
                      </p>
                    )}
                    <p
                      className={`leading-relaxed whitespace-pre-line ${bodyText} ${
                        variant === 'compact' ? 'text-[8px] line-clamp-3' : 'text-xs sm:text-sm lg:text-[15px]'
                      }`}
                    >
                      {b.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {slide.footer && variant === 'stage' && (
              <p className={`font-serif italic text-sm sm:text-base pt-2 ${mutedText}`}>
                {slide.footer}
              </p>
            )}
          </div>
        )}

        {/* 3. FOUR-LEVEL ANALYTICAL MATRIX */}
        {archetype === 'four-matrix' && (
          <div className="flex flex-col justify-center space-y-4 sm:space-y-6 my-auto h-full">
            <div className="space-y-1">
              <p
                className={`font-mono uppercase tracking-[0.16em] ${accentText} ${
                  variant === 'thumb'
                    ? 'text-[5px]'
                    : variant === 'compact'
                    ? 'text-[7px]'
                    : 'text-[10px]'
                }`}
              >
                {meta.deck01Header}
              </p>
              <h2
                className={`font-serif font-light leading-tight ${
                  variant === 'thumb'
                    ? 'text-[10px]'
                    : variant === 'compact'
                    ? 'text-base sm:text-lg'
                    : 'text-xl sm:text-3xl lg:text-[2.35rem]'
                }`}
              >
                {slide.title}
              </h2>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:gap-3 items-stretch relative">
              {slide.blocks.slice(0, 4).map((b, i) => {
                const isAuthenticationHalf = i >= 2;
                return (
                  <div
                    key={i}
                    className={`flex flex-col justify-between transition-colors ${
                      variant === 'thumb'
                        ? 'p-1.5'
                        : variant === 'compact'
                        ? 'p-2.5'
                        : 'p-4 sm:p-5'
                    } ${
                      isAuthenticationHalf
                        ? 'bg-[#171513] text-[#f2efeb]'
                        : 'bg-[#e9e1d5] text-[#1c1a17]'
                    } ${i === 2 ? 'relative' : ''}`}
                  >
                    {/* Signature frontier rule between levels 2 and 3 */}
                    {i === 2 && (
                      <span
                        aria-hidden="true"
                        className={`hidden sm:block absolute -left-[7px] top-0 bottom-0 w-[2px] bg-[#7e2a1f]`}
                      />
                    )}
                    <div className="space-y-1 sm:space-y-2">
                      <span
                        className={`font-serif block tabular-nums leading-none ${
                          variant === 'thumb'
                            ? 'text-[10px]'
                            : variant === 'compact'
                            ? 'text-lg'
                            : 'text-2xl sm:text-4xl'
                        } ${isAuthenticationHalf ? 'text-[#e5988b]' : 'text-[#7e2a1f]'}`}
                      >
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <h3
                        className={`font-sans font-semibold leading-snug ${
                          variant === 'thumb'
                            ? 'text-[6px]'
                            : variant === 'compact'
                            ? 'text-[8px]'
                            : 'text-xs sm:text-sm lg:text-[15px]'
                        }`}
                      >
                        {b.label}
                      </h3>
                    </div>
                    {variant !== 'thumb' && (
                      <p
                        className={`mt-2 sm:mt-3 leading-relaxed ${
                          variant === 'compact'
                            ? 'text-[7px] line-clamp-3'
                            : 'text-[11px] sm:text-xs lg:text-[13px]'
                        } ${isAuthenticationHalf ? 'text-[#f2efeb]/82' : 'text-[#1c1a17]/80'}`}
                      >
                        {b.text}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {slide.footer && variant !== 'thumb' && (
              <p
                className={`font-serif italic ${mutedText} ${
                  variant === 'compact' ? 'text-[8px] line-clamp-1' : 'text-xs sm:text-sm lg:text-base max-w-[70ch]'
                }`}
              >
                {slide.footer}
              </p>
            )}
          </div>
        )}

        {/* 4. THREE-PLATE COMPARATIVE TRIPTYCH (1494 · 1543 · 1603) */}
        {archetype === 'triptych' && (
          <div className="flex flex-col justify-center space-y-3 sm:space-y-5 my-auto h-full">
            <div className="flex items-baseline justify-between gap-4 border-b border-[#1c1a17]/15 pb-2">
              <h2
                className={`font-serif font-light leading-tight ${
                  variant === 'thumb'
                    ? 'text-[10px]'
                    : variant === 'compact'
                    ? 'text-base sm:text-lg'
                    : 'text-xl sm:text-3xl lg:text-[2.25rem]'
                }`}
              >
                {slide.title}
              </h2>
              {variant === 'stage' && onOpenPlate && resolvedPlates.length >= 2 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPlate(resolvedPlates[0], resolvedPlates[1].id);
                  }}
                  className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7e2a1f] hover:underline whitespace-nowrap shrink-0"
                >
                  {meta.compareAll} ↗
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-5 items-start">
              {slide.blocks.slice(0, 3).map((b, i) => {
                const plate = resolvedPlates[i];
                return (
                  <div key={i} className="space-y-2 min-w-0">
                    {plate && (
                      <PlateFrame
                        plate={plate}
                        openLoupeLabel={meta.openLoupe}
                        dark={false}
                        aspectClass="aspect-[4/3]"
                        variant={variant}
                        onClick={onOpenPlate ? () => onOpenPlate(plate, resolvedPlates[(i + 1) % resolvedPlates.length]?.id) : undefined}
                        caption={variant === 'stage' ? plate.repositoryOrContext.split('·')[0].trim() : undefined}
                      />
                    )}
                    <div className="space-y-0.5 sm:space-y-1">
                      <p
                        className={`font-serif font-medium ${accentText} ${
                          variant === 'thumb'
                            ? 'text-[6px]'
                            : variant === 'compact'
                            ? 'text-[10px]'
                            : 'text-sm sm:text-lg lg:text-xl leading-tight'
                        }`}
                      >
                        {b.label}
                      </p>
                      {variant !== 'thumb' && (
                        <p
                          className={`leading-relaxed ${bodyText} ${
                            variant === 'compact'
                              ? 'text-[7px] line-clamp-3'
                              : 'text-[11px] sm:text-xs lg:text-[13px]'
                          }`}
                        >
                          {b.text}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {slide.footer && variant === 'stage' && (
              <p className={`font-serif italic text-xs sm:text-sm ${mutedText}`}>
                {slide.footer}
              </p>
            )}
          </div>
        )}

        {/* 5. ARCHIVAL PLATE SPLIT (MUSEUM RECORD + COMMENTARY) */}
        {archetype === 'plate-split' && (
          <div className="flex flex-col justify-center space-y-3 sm:space-y-5 my-auto h-full">
            <h2
              className={`font-serif font-light leading-tight ${
                variant === 'thumb'
                  ? 'text-[10px]'
                  : variant === 'compact'
                  ? 'text-base sm:text-lg'
                  : 'text-xl sm:text-3xl lg:text-[2.35rem]'
              }`}
            >
              {slide.title}
            </h2>

            <div className="grid grid-cols-12 gap-4 sm:gap-7 items-center min-h-0">
              {primaryPlate && (
                <div className="col-span-6 min-w-0">
                  <PlateFrame
                    plate={primaryPlate}
                    openLoupeLabel={meta.openLoupe}
                    dark={false}
                    aspectClass="aspect-[4/3]"
                    variant={variant}
                    onClick={
                      onOpenPlate
                        ? () => onOpenPlate(primaryPlate, resolvedPlates[1]?.id)
                        : undefined
                    }
                    caption={
                      variant === 'stage'
                        ? `${primaryPlate.year} · ${primaryPlate.accessionCode} · ${primaryPlate.creator}`
                        : undefined
                    }
                  />
                </div>
              )}

              <div className={`${primaryPlate ? 'col-span-6' : 'col-span-12'} space-y-2.5 sm:space-y-3.5 min-w-0`}>
                {slide.blocks.map((b, i) => (
                  <div
                    key={i}
                    className={`${i > 0 ? `pt-2 sm:pt-3 border-t ${hairline}` : ''} space-y-0.5`}
                  >
                    {b.label && (
                      <p
                        className={`font-mono uppercase tracking-[0.14em] ${accentText} ${
                          variant === 'thumb'
                            ? 'text-[5px]'
                            : variant === 'compact'
                            ? 'text-[7px]'
                            : 'text-[9px] sm:text-[10px]'
                        }`}
                      >
                        {b.label}
                      </p>
                    )}
                    {variant !== 'thumb' && (
                      <p
                        className={`leading-relaxed whitespace-pre-line ${bodyText} ${
                          variant === 'compact'
                            ? 'text-[7px] line-clamp-2'
                            : 'text-xs sm:text-[13px] lg:text-[14px]'
                        }`}
                      >
                        {b.text}
                      </p>
                    )}
                  </div>
                ))}

                {slide.footer && variant === 'stage' && (
                  <p className={`pt-2 border-t ${accentRule} font-serif italic text-xs sm:text-sm ${accentText}`}>
                    {slide.footer}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. LEGAL PIVOT / DARK PROSCENIUM WITH NUMISMATIC PLATE */}
        {archetype === 'legal-dark' && (
          <div className="flex flex-col justify-center space-y-3 sm:space-y-5 my-auto h-full">
            <div className="space-y-1">
              <p
                className={`font-mono uppercase tracking-[0.18em] ${accentText} ${
                  variant === 'thumb'
                    ? 'text-[5px]'
                    : variant === 'compact'
                    ? 'text-[7px]'
                    : 'text-[10px]'
                }`}
              >
                {slide.blocks[0]?.label || 'Art. 239 · 1890'}
              </p>
              <h2
                className={`font-serif font-light leading-tight ${
                  variant === 'thumb'
                    ? 'text-[10px]'
                    : variant === 'compact'
                    ? 'text-base sm:text-lg'
                    : 'text-xl sm:text-3xl lg:text-[2.4rem]'
                }`}
              >
                {slide.title}
              </h2>
            </div>

            <div className="grid grid-cols-12 gap-4 sm:gap-8 items-center">
              {primaryPlate && (
                <div className="col-span-5 min-w-0">
                  <PlateFrame
                    plate={primaryPlate}
                    openLoupeLabel={meta.openLoupe}
                    dark
                    aspectClass="aspect-[4/3]"
                    variant={variant}
                    onClick={onOpenPlate ? () => onOpenPlate(primaryPlate) : undefined}
                    caption={
                      variant === 'stage'
                        ? `${primaryPlate.accessionCode} · ${primaryPlate.year}`
                        : undefined
                    }
                  />
                </div>
              )}

              <div className={`${primaryPlate ? 'col-span-7' : 'col-span-12'} space-y-3 sm:space-y-4 min-w-0`}>
                {slide.blocks.map((b, i) => (
                  <div
                    key={i}
                    className={`${i > 0 ? `pt-2.5 sm:pt-3.5 border-t ${hairline}` : ''} space-y-1`}
                  >
                    {i > 0 && b.label && (
                      <p
                        className={`font-mono uppercase tracking-[0.14em] ${accentText} ${
                          variant === 'thumb'
                            ? 'text-[5px]'
                            : variant === 'compact'
                            ? 'text-[7px]'
                            : 'text-[9px] sm:text-[10px]'
                        }`}
                      >
                        {b.label}
                      </p>
                    )}
                    {variant !== 'thumb' && (
                      <p
                        className={`leading-relaxed whitespace-pre-line ${
                          i === 0
                            ? `font-serif italic ${
                                variant === 'compact'
                                  ? 'text-xs'
                                  : 'text-base sm:text-lg lg:text-[1.35rem] text-[#f2efeb]'
                              }`
                            : `${bodyText} ${
                                variant === 'compact'
                                  ? 'text-[8px] line-clamp-2'
                                  : 'text-xs sm:text-sm lg:text-[15px]'
                              }`
                        }`}
                      >
                        {b.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {slide.footer && variant === 'stage' && (
              <p className={`font-mono text-[10px] tracking-wider ${mutedText}`}>
                {slide.footer}
              </p>
            )}
          </div>
        )}

        {/* 7. TWO-COLUMN EDITORIAL DIALECTIC (DOC. 02 COMPARISON SLIDES) */}
        {archetype === 'dialectic' && (
          <div className="flex flex-col justify-center space-y-4 sm:space-y-7 my-auto h-full">
            <h2
              className={`font-serif font-light leading-tight max-w-4xl ${
                variant === 'thumb'
                  ? 'text-[10px]'
                  : variant === 'compact'
                  ? 'text-base sm:text-xl'
                  : 'text-xl sm:text-3xl lg:text-[2.6rem]'
              }`}
            >
              {slide.title}
            </h2>

            <div className={`grid grid-cols-2 gap-4 sm:gap-10 pt-3 sm:pt-5 border-t ${hairline} items-stretch`}>
              {slide.blocks.slice(0, 2).map((b, i) => (
                <div
                  key={i}
                  className={`flex flex-col justify-between space-y-2 sm:space-y-3 ${
                    i === 1 ? `pl-4 sm:pl-8 border-l ${hairline}` : ''
                  }`}
                >
                  <div className="space-y-1.5 sm:space-y-2">
                    <p
                      className={`font-mono uppercase tracking-[0.16em] ${
                        i === 1 ? accentText : mutedText
                      } ${
                        variant === 'thumb'
                          ? 'text-[5px]'
                          : variant === 'compact'
                          ? 'text-[7px]'
                          : 'text-[10px] sm:text-[11px]'
                      }`}
                    >
                      {b.label}
                    </p>
                    {variant !== 'thumb' && (
                      <p
                        className={`font-serif leading-[1.3] whitespace-pre-line ${
                          i === 1 ? 'text-[#1c1a17]' : 'text-[#1c1a17]/72'
                        } ${
                          variant === 'compact'
                            ? 'text-xs line-clamp-4'
                            : 'text-base sm:text-xl lg:text-[1.6rem]'
                        }`}
                      >
                        {b.text}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {slide.footer && variant !== 'thumb' && (
              <p
                className={`font-serif italic pt-2 ${mutedText} ${
                  variant === 'compact' ? 'text-[8px] line-clamp-1' : 'text-xs sm:text-base'
                }`}
              >
                {slide.footer}
              </p>
            )}
          </div>
        )}

        {/* 8. STRUCTURED COLOPHON / BIBLIOGRAPHY */}
        {archetype === 'colophon' && (
          <div className="flex flex-col justify-center space-y-4 sm:space-y-6 my-auto h-full">
            <h2
              className={`font-serif font-light leading-tight ${
                variant === 'thumb'
                  ? 'text-[10px]'
                  : variant === 'compact'
                  ? 'text-base sm:text-lg'
                  : 'text-xl sm:text-3xl lg:text-[2.4rem]'
              }`}
            >
              {slide.title}
            </h2>

            <div className={`grid grid-cols-12 gap-4 sm:gap-8 pt-3 sm:pt-4 border-t ${hairline} items-start`}>
              <div className="col-span-7 space-y-3 sm:space-y-4">
                {slide.blocks.slice(0, 2).map((b, i) => (
                  <div key={i} className="space-y-1">
                    <p
                      className={`font-mono uppercase tracking-[0.16em] ${accentText} ${
                        variant === 'thumb'
                          ? 'text-[5px]'
                          : variant === 'compact'
                          ? 'text-[7px]'
                          : 'text-[10px]'
                      }`}
                    >
                      {b.label}
                    </p>
                    {variant !== 'thumb' && (
                      <p
                        className={`leading-relaxed whitespace-pre-line ${bodyText} ${
                          variant === 'compact'
                            ? 'text-[7px] line-clamp-3'
                            : 'text-xs sm:text-[13px] lg:text-[14px]'
                        }`}
                      >
                        {b.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="col-span-5 space-y-3 sm:space-y-4">
                {slide.blocks[2] && variant !== 'thumb' && (
                  <div className={`pb-3 border-b ${hairline} space-y-1`}>
                    <p
                      className={`font-mono uppercase tracking-[0.14em] ${mutedText} ${
                        variant === 'compact' ? 'text-[7px]' : 'text-[9px] sm:text-[10px]'
                      }`}
                    >
                      {slide.blocks[2].label}
                    </p>
                    <p
                      className={`leading-relaxed ${mutedText} ${
                        variant === 'compact' ? 'text-[7px] line-clamp-3' : 'text-[11px] sm:text-xs'
                      }`}
                    >
                      {slide.blocks[2].text}
                    </p>
                  </div>
                )}

                <div
                  className={`bg-[#171513] text-[#f2efeb] ${
                    variant === 'thumb' ? 'p-1.5' : variant === 'compact' ? 'p-2.5' : 'p-5 sm:p-6'
                  } space-y-1.5`}
                >
                  <p
                    className={`font-serif font-light ${
                      variant === 'thumb'
                        ? 'text-[7px]'
                        : variant === 'compact'
                        ? 'text-xs'
                        : 'text-lg sm:text-2xl'
                    }`}
                  >
                    {meta.closingLine}
                  </p>
                  {variant !== 'thumb' && (
                    <p
                      className={`font-mono text-[#f2efeb]/65 leading-relaxed ${
                        variant === 'compact' ? 'text-[6px] truncate' : 'text-[10px]'
                      }`}
                    >
                      {slide.footer || meta.colophonNote}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 9. CLEAN RULED LIST (DEFAULT EDITORIAL LAYOUT) */}
        {archetype === 'ruled-list' && (
          <div className="flex flex-col justify-center space-y-4 sm:space-y-6 my-auto h-full">
            <div className="space-y-1">
              <p
                className={`font-mono uppercase tracking-[0.16em] ${accentText} ${
                  variant === 'thumb'
                    ? 'text-[5px]'
                    : variant === 'compact'
                    ? 'text-[7px]'
                    : 'text-[10px]'
                }`}
              >
                {deck === 'representacao' ? 'DOC. 01' : 'DOC. 02'} ·{' '}
                {String(slideIndex + 1).padStart(2, '0')}
              </p>
              <h2
                className={`font-serif font-light leading-tight max-w-4xl ${
                  variant === 'thumb'
                    ? 'text-[10px]'
                    : variant === 'compact'
                    ? 'text-base sm:text-lg'
                    : 'text-xl sm:text-3xl lg:text-[2.45rem]'
                }`}
              >
                {slide.title}
              </h2>
            </div>

            <div
              className={`grid gap-4 sm:gap-7 pt-3 sm:pt-4 border-t ${hairline} ${
                slide.blocks.length === 3 ? 'grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {slide.blocks.map((b, i) => (
                <div key={i} className="space-y-1.5 min-w-0">
                  {b.label && (
                    <p
                      className={`font-mono uppercase tracking-[0.14em] ${accentText} ${
                        variant === 'thumb'
                          ? 'text-[5px]'
                          : variant === 'compact'
                          ? 'text-[7px]'
                          : 'text-[9px] sm:text-[10px]'
                      }`}
                    >
                      {b.label}
                    </p>
                  )}
                  {variant !== 'thumb' && (
                    <p
                      className={`leading-relaxed whitespace-pre-line ${bodyText} ${
                        variant === 'compact'
                          ? 'text-[7px] line-clamp-4'
                          : 'text-xs sm:text-[13px] lg:text-[14.5px]'
                      }`}
                    >
                      {b.text}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {slide.footer && variant === 'stage' && (
              <p className={`font-serif italic text-xs sm:text-sm lg:text-base pt-2 ${mutedText} max-w-[68ch]`}>
                {slide.footer}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Running Folio Footer */}
      <div className="relative z-10 mt-2 sm:mt-3">
        <SlideRunningFooter
          meta={meta}
          deck={deck}
          slideIndex={slideIndex}
          totalSlides={totalSlides}
          dark={isDarkSlide}
          sourceUrl={slide.source}
          sourceLabel={sourceLabel}
          variant={variant}
        />
      </div>
    </div>
  );
}
