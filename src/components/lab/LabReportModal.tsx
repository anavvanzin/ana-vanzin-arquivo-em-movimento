import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import {
  CompiledLabDossier,
  generateLabPdfReport,
  LabReportOptions,
  sanitizeLabSvg,
} from '../../utils/labPdfReport';

interface LabReportModalProps {
  dossier: CompiledLabDossier;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function pct(val: number | undefined): string {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return `${Math.round(val * 100)}%`;
}

export function LabReportModal({ dossier, onClose, onNotify }: LabReportModalProps) {
  const [options, setOptions] = useState<LabReportOptions>({
    includeSlideText: true,
    includeSvgDiagrams: true,
    includeRubricDetails: true,
    includeAtlasPlates: true,
    includeSearchMatches: true,
  });
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const toggle = (key: keyof LabReportOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const hasSelectedContent =
    (options.includeSlideText && dossier.counts.slides > 0) ||
    (options.includeSvgDiagrams && dossier.counts.svgDiagrams > 0) ||
    (options.includeRubricDetails && dossier.counts.rubricAudits > 0) ||
    (options.includeAtlasPlates && dossier.counts.atlasPlates > 0) ||
    (options.includeSearchMatches && dossier.counts.searchMatches > 0);

  const handleDownloadPdf = async () => {
    if (!hasSelectedContent || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const filename = await generateLabPdfReport(dossier, options);
      onNotify(`PDF report downloaded (${filename}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build PDF report.');
    } finally {
      setExporting(false);
    }
  };

  const rubricEntries = dossier.slideEntries.filter((e) => e.rubrics.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lab-report-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#0d0d0d]/75 backdrop-blur-[3px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#f2efeb] dark:bg-[#141414] text-[#1c1c1c] dark:text-[#f2efeb] border-[1.5px] border-[#1c1c1c] dark:border-[#f2efeb]/45 shadow-2xl overflow-hidden">
        {/* Modal Top Header */}
        <div className="px-6 py-4 border-b border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 bg-white/60 dark:bg-[#1a1a1a] flex items-center justify-between gap-4 shrink-0">
          <div className="space-y-0.5 min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f] dark:text-[#e5988b]">
              Formatted A4 Monograph · Proof Preview
            </p>
            <h2
              id="lab-report-modal-title"
              className="font-serif text-2xl font-medium text-[#1c1c1c] dark:text-[#f2efeb] truncate"
            >
              Lab Analysis PDF Report
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close report preview"
            className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Inclusion Toolbar */}
        <div className="px-6 py-3.5 border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/18 bg-[#f2efeb] dark:bg-[#121212] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.1em]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeSlideText}
                onChange={() => toggle('includeSlideText')}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>Slide Text & Sources ({dossier.counts.slides})</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeSvgDiagrams}
                onChange={() => toggle('includeSvgDiagrams')}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>SVG Diagrams ({dossier.counts.svgDiagrams})</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeRubricDetails}
                onChange={() => toggle('includeRubricDetails')}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>Rubric Legends ({dossier.counts.rubricAudits})</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeAtlasPlates}
                onChange={() => toggle('includeAtlasPlates')}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>Atlas Plates ({dossier.counts.atlasPlates})</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={options.includeSearchMatches}
                onChange={() => toggle('includeSearchMatches')}
                className="accent-[#7e2a1f] dark:accent-[#e5988b]"
              />
              <span>Search Matches ({dossier.counts.searchMatches})</span>
            </label>
          </div>
        </div>

        {/* Scrollable Archival Proof Sheet (Print-Styled Light Paper Sheet) */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-8 bg-[#e7e2da] dark:bg-[#0d0d0d]">
          <div className="max-w-3xl mx-auto bg-white text-[#1c1c1c] border border-[#1c1c1c]/25 shadow-sm p-6 sm:p-10 space-y-8">
            {/* Sheet Cover Header */}
            <header className="pb-5 border-b-[1.5px] border-[#1c1c1c] space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#7e2a1f]">
                ICONOCRACIA · PPGD / UFSC · RESEARCH & SLIDE LAB
              </p>
              <h3 className="font-serif text-3xl font-medium tracking-tight text-[#1c1c1c]">
                Lab Analysis Dossier
              </h3>
              <p className="font-serif italic text-base text-[#1c1c1c]/70">
                Compiled non-destructive diagrams, calibrated rigor rubrics, source citations & archival plates
              </p>
              <p className="pt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/65 tabular-nums">
                {dossier.formattedDate} · {dossier.counts.slides} slides · {dossier.counts.svgDiagrams} SVG diagrams · {dossier.counts.rubricAudits} rubric audits · {dossier.counts.atlasPlates} Atlas plates
                {dossier.counts.searchMatches > 0 ? ` · ${dossier.counts.searchMatches} search matches` : ''}
              </p>
            </header>

            {!hasSelectedContent && (
              <div className="py-12 text-center border border-dashed border-[#1c1c1c]/25 space-y-2">
                <FileText className="w-6 h-6 mx-auto text-[#1c1c1c]/35" />
                <p className="font-serif text-lg text-[#1c1c1c]/80">
                  No sections with saved data are currently selected.
                </p>
                <p className="text-xs text-[#1c1c1c]/60">
                  Enable at least one populated section above to generate the PDF report.
                </p>
              </div>
            )}

            {/* Executive Rubric Matrix */}
            {options.includeRubricDetails && rubricEntries.length > 0 && (
              <section className="space-y-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f]">
                  Executive Rubric Matrix
                </p>
                <div className="overflow-x-auto border border-[#1c1c1c]/25">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f7f4ee] border-b border-[#1c1c1c]/30 font-mono text-[9px] uppercase tracking-wider text-[#1c1c1c]/80">
                        <th className="py-2 px-3">Slide</th>
                        <th className="py-2 px-2">Attr.</th>
                        <th className="py-2 px-2">Risk</th>
                        <th className="py-2 px-2">Function</th>
                        <th className="py-2 px-2">Ready</th>
                        <th className="py-2 px-2">Vis-Leg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1c1c1c]/15 font-mono text-[10px] tabular-nums">
                      {rubricEntries.map((entry) => {
                        const latest = entry.rubrics[0];
                        return (
                          <tr key={entry.slideKey}>
                            <td className="py-2 px-3">
                              <span className="text-[#7e2a1f] font-bold">
                                {entry.deckCode} · {entry.slideNumberLabel} ({entry.lang.toUpperCase()})
                              </span>
                              <div className="font-sans text-[11px] text-[#1c1c1c] truncate max-w-[240px]">
                                {entry.title}
                              </div>
                            </td>
                            <td className="py-2 px-2">{pct(latest.answers.source_attributed?.noul)}</td>
                            <td className="py-2 px-2">{pct(latest.answers.overclaim_risk?.noul)}</td>
                            <td className="py-2 px-2 capitalize">
                              {latest.answers.analytical_function?.choice || '—'}
                            </td>
                            <td className="py-2 px-2">
                              {typeof latest.answers.evidentiary_readiness?.score === 'number'
                                ? `${latest.answers.evidentiary_readiness.score}/4`
                                : '—'}
                            </td>
                            <td className="py-2 px-2">
                              {typeof latest.answers.visual_legal_link?.score === 'number'
                                ? `${latest.answers.visual_legal_link.score}/3`
                                : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Slide Folios */}
            {(options.includeSlideText || options.includeSvgDiagrams || options.includeRubricDetails) &&
              dossier.slideEntries.length > 0 && (
                <section className="space-y-6">
                  <div className="border-b border-[#1c1c1c] pb-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f]">
                      Section 01 · Slide Folios
                    </p>
                    <h4 className="font-serif text-2xl font-medium text-[#1c1c1c]">
                      Analyzed Slides, Diagrams & Rigor Audits
                    </h4>
                  </div>

                  {dossier.slideEntries.map((entry, idx) => (
                    <article
                      key={entry.slideKey}
                      className="space-y-4 pb-6 border-b border-[#1c1c1c]/15 last:border-b-0"
                    >
                      <div className="p-3.5 bg-[#f7f4ee] border border-[#1c1c1c]/30">
                        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7e2a1f] font-bold">
                          {entry.deckCode} · SLIDE {entry.slideNumberLabel} · {entry.lang.toUpperCase()}
                          {entry.svgDraft?.attachedToSlide ? ' · DRAFT SVG ATTACHED' : ''}
                        </p>
                        <h5 className="font-serif text-xl font-medium text-[#1c1c1c] mt-0.5">
                          {entry.title}
                        </h5>
                      </div>

                      {options.includeSlideText && entry.slide && (
                        <div className="space-y-2.5 text-xs leading-relaxed text-[#1c1c1c]/85">
                          {entry.slide.blocks.map((b, bIdx) => (
                            <div key={bIdx} className="space-y-0.5">
                              {b.label && (
                                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7e2a1f] font-bold">
                                  {b.label}
                                </p>
                              )}
                              <p className="whitespace-pre-line">{b.text}</p>
                            </div>
                          ))}
                          {entry.slide.footer && (
                            <p className="font-serif italic text-sm text-[#1c1c1c]/70 pt-1">
                              {entry.slide.footer}
                            </p>
                          )}
                          {entry.slide.source && (
                            <p className="font-mono text-[10px] text-[#7e2a1f] break-all">
                              Primary source: {entry.slide.source}
                            </p>
                          )}
                        </div>
                      )}

                      {options.includeSvgDiagrams && entry.svgDraft && (
                        <figure className="space-y-1.5">
                          <div className="w-full aspect-[16/9] bg-[#f7f4ee] border border-[#1c1c1c]/20 p-2 flex items-center justify-center overflow-hidden [&>svg]:w-full [&>svg]:h-full">
                            <div
                              className="w-full h-full flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
                              dangerouslySetInnerHTML={{
                                __html: sanitizeLabSvg(entry.svgDraft.editedSvg),
                              }}
                            />
                          </div>
                          <figcaption className="text-[11px] space-y-0.5">
                            <p className="font-serif italic text-xs text-[#1c1c1c]">
                              Fig. {String(idx + 1).padStart(2, '0')} — Draft SVG Diagram ({entry.deckCode}, Slide {entry.slideNumberLabel})
                            </p>
                            <p className="text-[#1c1c1c]/65 leading-snug">
                              Prompt: {entry.svgDraft.prompt}
                            </p>
                          </figcaption>
                        </figure>
                      )}

                      {options.includeRubricDetails && entry.rubrics.length > 0 && (
                        <div className="space-y-4">
                          {entry.rubrics.map((snap) => (
                            <div
                              key={snap.id}
                              className="p-4 bg-[#f7f4ee]/65 border border-[#1c1c1c]/20 space-y-3 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider">
                                <span className="text-[#7e2a1f] font-bold">Calibrated Rubric Audit</span>
                                <span className="text-[#1c1c1c]/60">
                                  {new Date(snap.evaluatedAt).toLocaleString()}
                                </span>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[11px] tabular-nums">
                                <div>
                                  <span className="text-[#1c1c1c]/65">Source Attribution: </span>
                                  <strong className="text-[#14532d]">
                                    {pct(snap.answers.source_attributed?.noul)}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-[#1c1c1c]/65">Overclaim Risk: </span>
                                  <strong className="text-[#7e2a1f]">
                                    {pct(snap.answers.overclaim_risk?.noul)}
                                  </strong>
                                </div>
                              </div>

                              {snap.answers.analytical_function && (
                                <div className="space-y-1">
                                  <p className="font-mono text-[10px] uppercase tracking-wider font-bold">
                                    Analytical Function: {snap.answers.analytical_function.choice}
                                  </p>
                                  <div className="space-y-1">
                                    {Object.entries(snap.answers.analytical_function.probabilities)
                                      .sort((a, b) => b[1] - a[1])
                                      .map(([k, p]) => (
                                        <div key={k} className="flex items-center justify-between text-[11px]">
                                          <span
                                            className={
                                              k === snap.answers.analytical_function?.choice
                                                ? 'font-mono font-bold text-[#7e2a1f]'
                                                : 'text-[#1c1c1c]/70'
                                            }
                                          >
                                            {k}
                                          </span>
                                          <span className="font-mono tabular-nums">{pct(p)}</span>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}

                              {snap.answers.evidentiary_readiness && (
                                <div className="space-y-1">
                                  <p className="font-mono text-[10px] uppercase tracking-wider font-bold">
                                    Evidentiary Readiness: {snap.answers.evidentiary_readiness.score} / 4
                                  </p>
                                  <div className="space-y-1">
                                    {Object.entries(snap.answers.evidentiary_readiness.probabilities)
                                      .sort((a, b) => Number(b[0]) - Number(a[0]))
                                      .map(([lvl, p]) => (
                                        <div key={lvl} className="flex items-baseline justify-between gap-3 text-[11px]">
                                          <span
                                            className={
                                              lvl === String(snap.answers.evidentiary_readiness?.score)
                                                ? 'font-medium text-[#7e2a1f]'
                                                : 'text-[#1c1c1c]/70'
                                            }
                                          >
                                            {lvl} — {snap.answers.evidentiary_readiness?.legend?.[lvl] || `Level ${lvl}`}
                                          </span>
                                          <span className="font-mono tabular-nums shrink-0">{pct(p)}</span>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}

                              {snap.answers.visual_legal_link && (
                                <div className="space-y-1">
                                  <p className="font-mono text-[10px] uppercase tracking-wider font-bold">
                                    Visual–Legal Distinction: {snap.answers.visual_legal_link.score} / 3
                                  </p>
                                  <div className="space-y-1">
                                    {Object.entries(snap.answers.visual_legal_link.probabilities)
                                      .sort((a, b) => Number(b[0]) - Number(a[0]))
                                      .map(([lvl, p]) => (
                                        <div key={lvl} className="flex items-baseline justify-between gap-3 text-[11px]">
                                          <span
                                            className={
                                              lvl === String(snap.answers.visual_legal_link?.score)
                                                ? 'font-medium text-[#7e2a1f]'
                                                : 'text-[#1c1c1c]/70'
                                            }
                                          >
                                            {lvl} — {snap.answers.visual_legal_link?.legend?.[lvl] || `Level ${lvl}`}
                                          </span>
                                          <span className="font-mono tabular-nums shrink-0">{pct(p)}</span>
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </section>
              )}

            {/* Linked Atlas Plates */}
            {options.includeAtlasPlates && dossier.linkedPlates.length > 0 && (
              <section className="space-y-5">
                <div className="border-b border-[#1c1c1c] pb-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f]">
                    Section 02 · Archival Apparatus
                  </p>
                  <h4 className="font-serif text-2xl font-medium text-[#1c1c1c]">
                    Linked Atlas Plates & Verification Notes
                  </h4>
                </div>

                <div className="space-y-5">
                  {dossier.linkedPlates.map((plate) => (
                    <div
                      key={plate.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-4 pb-5 border-b border-[#1c1c1c]/15 last:border-b-0"
                    >
                      <div className="sm:col-span-3">
                        <img
                          src={plate.imageSrc}
                          alt={plate.imageAlt}
                          referrerPolicy="no-referrer"
                          className="w-full h-32 sm:h-auto object-cover border border-[#1c1c1c]/20"
                        />
                      </div>
                      <div className="sm:col-span-9 space-y-1.5 text-xs">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] font-bold">
                          {plate.accessionCode} · {plate.year}
                        </p>
                        <h5 className="font-serif text-lg font-medium text-[#1c1c1c]">
                          {plate.title}
                        </h5>
                        <p className="text-[#1c1c1c]/70">
                          {plate.creator} — {plate.repositoryOrContext}
                        </p>
                        <p className="text-[#1c1c1c]/85">
                          <strong>Analytical function:</strong> {plate.analyticalFunction}
                        </p>
                        <p className="font-serif italic text-sm text-[#1c1c1c]/85">
                          {plate.juridicalQuestion}
                        </p>
                        <p className="text-[#1c1c1c]/70">
                          <strong>Verification notes:</strong> {plate.verificationNotes}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Latest Semantic Search Annex */}
            {options.includeSearchMatches &&
              dossier.latestSearch &&
              dossier.latestSearch.hits.length > 0 && (
                <section className="space-y-4">
                  <div className="border-b border-[#1c1c1c] pb-2">
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e2a1f]">
                      Section 03 · Conceptual Retrieval
                    </p>
                    <h4 className="font-serif text-2xl font-medium text-[#1c1c1c]">
                      Latest Semantic Search Matches
                    </h4>
                  </div>

                  <p className="text-xs text-[#1c1c1c]/75">
                    <strong>Query:</strong> {dossier.latestSearch.queryLabel || dossier.latestSearch.query} ·{' '}
                    <span className="font-mono text-[10px] uppercase">
                      {dossier.latestSearch.indexedCount} indexed
                    </span>
                  </p>

                  <ol className="divide-y divide-[#1c1c1c]/12 border border-[#1c1c1c]/20">
                    {dossier.latestSearch.hits.map((hit, idx) => (
                      <li key={hit.id} className="p-3 space-y-0.5 text-xs">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#7e2a1f] font-bold tabular-nums">
                          {String(idx + 1).padStart(2, '0')} · {hit.badge} ·{' '}
                          {Math.round(hit.similarity * 100)}% similarity
                        </p>
                        <p className="font-serif text-base font-medium text-[#1c1c1c]">
                          {hit.title}
                        </p>
                        <p className="text-[#1c1c1c]/70">{hit.excerpt}…</p>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
          </div>
        </div>

        {/* Modal Action Footer */}
        <div className="px-6 py-4 border-t border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 bg-white/70 dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            {error ? (
              <p role="alert" className="text-xs text-[#7e2a1f] dark:text-[#f3b8ad]">
                {error}
              </p>
            ) : (
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                A4 portrait · Selectable text & embedded high-DPI vector figures
              </p>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[40px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap"
            >
              Close
            </button>

            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={!hasSelectedContent || exporting}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] hover:opacity-90 disabled:opacity-40 font-mono text-[10px] uppercase tracking-[0.12em] font-bold transition-opacity whitespace-nowrap"
            >
              {exporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Building PDF…</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .pdf</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
