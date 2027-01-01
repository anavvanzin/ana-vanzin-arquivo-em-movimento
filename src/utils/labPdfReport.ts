import DOMPurify from 'dompurify';
import { jsPDF } from 'jspdf';
import { ATLAS_ENTRIES, getAtlasForSlide } from '../data/atlasCatalog';
import {
  DecisionChoiceAnswer,
  DecisionNoulAnswer,
  DecisionScoreAnswer,
  RubricSnapshot,
  SemanticSearchSnapshot,
  SvgDraftRecord,
} from '../hooks/useLabDraftStore';
import { AtlasEntry, DeckId, LangCode, SlideItem } from '../types';

export interface LabReportOptions {
  includeSlideText: boolean;
  includeSvgDiagrams: boolean;
  includeRubricDetails: boolean;
  includeAtlasPlates: boolean;
  includeSearchMatches: boolean;
}

export interface DossierSlideEntry {
  slideKey: string;
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  deckCode: string;
  slideNumberLabel: string;
  title: string;
  slide: SlideItem | null;
  svgDraft: SvgDraftRecord | null;
  rubrics: RubricSnapshot[];
  linkedPlates: AtlasEntry[];
}

export interface CompiledLabDossier {
  generatedAt: string;
  formattedDate: string;
  slideEntries: DossierSlideEntry[];
  linkedPlates: AtlasEntry[];
  latestSearch: SemanticSearchSnapshot | null;
  counts: {
    slides: number;
    svgDiagrams: number;
    rubricAudits: number;
    atlasPlates: number;
    searchMatches: number;
  };
}

export function sanitizeLabSvg(raw: string): string {
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true },
    ADD_ATTR: ['viewBox', 'preserveAspectRatio', 'xmlns', 'data-layer-hidden'],
  });
}

export function assembleLabDossier(params: {
  svgDrafts: Record<string, SvgDraftRecord>;
  rubricHistory: RubricSnapshot[];
  latestSearch: SemanticSearchSnapshot | null;
  getMergedSlides: (deck: DeckId, lang: LangCode) => SlideItem[];
}): CompiledLabDossier {
  const { svgDrafts, rubricHistory, latestSearch, getMergedSlides } = params;

  const entryMap = new Map<
    string,
    {
      slideKey: string;
      deck: DeckId;
      lang: LangCode;
      slideIndex: number;
      svgDraft: SvgDraftRecord | null;
      rubrics: RubricSnapshot[];
    }
  >();

  for (const draft of Object.values(svgDrafts)) {
    entryMap.set(draft.slideKey, {
      slideKey: draft.slideKey,
      deck: draft.deck,
      lang: draft.lang,
      slideIndex: draft.slideIndex,
      svgDraft: draft,
      rubrics: [],
    });
  }

  for (const snap of rubricHistory) {
    const existing = entryMap.get(snap.slideKey);
    if (existing) {
      existing.rubrics.push(snap);
    } else {
      entryMap.set(snap.slideKey, {
        slideKey: snap.slideKey,
        deck: snap.deck,
        lang: snap.lang,
        slideIndex: snap.slideIndex,
        svgDraft: null,
        rubrics: [snap],
      });
    }
  }

  const deckOrder: Record<DeckId, number> = { representacao: 0, trajeto: 1 };
  const sortedRaw = Array.from(entryMap.values()).sort((a, b) => {
    if (deckOrder[a.deck] !== deckOrder[b.deck]) {
      return deckOrder[a.deck] - deckOrder[b.deck];
    }
    if (a.slideIndex !== b.slideIndex) {
      return a.slideIndex - b.slideIndex;
    }
    return a.lang.localeCompare(b.lang);
  });

  const platesById = new Map<string, AtlasEntry>();
  const slideEntries: DossierSlideEntry[] = sortedRaw.map((raw) => {
    const deckSlides = getMergedSlides(raw.deck, raw.lang);
    const slide = deckSlides[raw.slideIndex] || null;
    const linkedPlates = getAtlasForSlide(raw.deck, raw.slideIndex);
    linkedPlates.forEach((p) => platesById.set(p.id, p));

    const fallbackTitle =
      raw.rubrics[0]?.slideTitle || `Slide ${String(raw.slideIndex + 1).padStart(2, '0')}`;
    const title = slide ? slide.title.replace(/\n/g, ' ') : fallbackTitle;

    return {
      slideKey: raw.slideKey,
      deck: raw.deck,
      lang: raw.lang,
      slideIndex: raw.slideIndex,
      deckCode: raw.deck === 'representacao' ? 'DOC. 01' : 'DOC. 02',
      slideNumberLabel: String(raw.slideIndex + 1).padStart(2, '0'),
      title,
      slide,
      svgDraft: raw.svgDraft,
      rubrics: raw.rubrics,
      linkedPlates,
    };
  });

  if (latestSearch) {
    latestSearch.hits.forEach((hit) => {
      if (hit.kind === 'plate' && hit.plateId) {
        const found = ATLAS_ENTRIES.find((e) => e.id === hit.plateId);
        if (found) platesById.set(found.id, found);
      }
    });
  }

  const linkedPlates = Array.from(platesById.values()).sort((a, b) => a.sortYear - b.sortYear);
  const now = new Date();
  const formattedDate = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return {
    generatedAt: now.toISOString(),
    formattedDate,
    slideEntries,
    linkedPlates,
    latestSearch,
    counts: {
      slides: slideEntries.length,
      svgDiagrams: Object.keys(svgDrafts).length,
      rubricAudits: rubricHistory.length,
      atlasPlates: linkedPlates.length,
      searchMatches: latestSearch?.hits.length || 0,
    },
  };
}

/**
 * Normalizes characters outside jsPDF's built-in WinAnsi (CP1252) font encoding
 * while preserving all Portuguese, French, Italian, and Dutch diacritics.
 */
function pdfText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' — ')
    .replace(/\u2013/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '·')
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF\u2014\u0152\u0153]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function pctLabel(val: number | undefined): string {
  if (typeof val !== 'number' || Number.isNaN(val)) return '—';
  return `${Math.round(val * 100)}%`;
}

interface EncodedBitmap {
  dataUrl: string;
  format: 'PNG' | 'JPEG';
  width: number;
  height: number;
}

async function encodeSvgToPng(
  rawSvg: string,
  fallbackPreviewUrl: string | null
): Promise<EncodedBitmap | null> {
  const clean = sanitizeLabSvg(rawSvg);
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (svgEl && !doc.querySelector('parsererror')) {
      if (!svgEl.getAttribute('xmlns')) {
        svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      }

      let vbW = 1280;
      let vbH = 720;
      const viewBox = svgEl.getAttribute('viewBox');
      if (viewBox) {
        const nums = viewBox
          .trim()
          .split(/[\s,]+/)
          .map(Number);
        if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
          vbW = nums[2];
          vbH = nums[3];
        }
      } else {
        const attrW = parseFloat(svgEl.getAttribute('width') || '');
        const attrH = parseFloat(svgEl.getAttribute('height') || '');
        if (attrW > 0 && attrH > 0) {
          vbW = attrW;
          vbH = attrH;
        }
        svgEl.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
      }

      const targetW = 1400;
      const targetH = Math.max(200, Math.round((targetW * vbH) / Math.max(1, vbW)));
      svgEl.setAttribute('width', String(targetW));
      svgEl.setAttribute('height', String(targetH));

      const serialized = new XMLSerializer().serializeToString(svgEl);
      const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);

      try {
        const bitmap = await new Promise<EncodedBitmap | null>((resolve) => {
          const img = new Image();
          img.onload = () => {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(null);
                return;
              }
              ctx.fillStyle = '#F7F4EE';
              ctx.fillRect(0, 0, targetW, targetH);
              ctx.drawImage(img, 0, 0, targetW, targetH);
              resolve({
                dataUrl: canvas.toDataURL('image/png'),
                format: 'PNG',
                width: targetW,
                height: targetH,
              });
            } catch {
              resolve(null);
            }
          };
          img.onerror = () => resolve(null);
          img.src = blobUrl;
        });
        if (bitmap) return bitmap;
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
    }
  } catch {
    // Fall through to raster preview fallback if present
  }

  if (fallbackPreviewUrl && fallbackPreviewUrl.startsWith('data:image/')) {
    return encodeImageUrlToBitmap(fallbackPreviewUrl, 'PNG');
  }
  return null;
}

async function encodeImageUrlToBitmap(
  src: string,
  format: 'PNG' | 'JPEG' = 'JPEG'
): Promise<EncodedBitmap | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxW = 720;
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
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const mime = format === 'PNG' ? 'image/png' : 'image/jpeg';
        const dataUrl = format === 'PNG' ? canvas.toDataURL(mime) : canvas.toDataURL(mime, 0.85);
        resolve({ dataUrl, format, width: w, height: h });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const INK = [28, 28, 28] as const;
const MUTED = [92, 87, 81] as const;
const ACCENT = [126, 42, 31] as const;
const VERIFIED = [20, 83, 45] as const;
const PAPER_TINT = [247, 244, 238] as const;
const RULE = [206, 199, 188] as const;
const BAR_TRACK = [232, 227, 219] as const;

export async function generateLabPdfReport(
  dossier: CompiledLabDossier,
  options: LabReportOptions
): Promise<string> {
  // Pre-encode all requested diagrams and Atlas plates in parallel
  const svgBitmaps = new Map<string, EncodedBitmap | null>();
  const plateBitmaps = new Map<string, EncodedBitmap | null>();

  const tasks: Promise<void>[] = [];

  if (options.includeSvgDiagrams) {
    for (const entry of dossier.slideEntries) {
      if (entry.svgDraft?.editedSvg) {
        tasks.push(
          encodeSvgToPng(entry.svgDraft.editedSvg, entry.svgDraft.previewUrl).then((bmp) => {
            svgBitmaps.set(entry.slideKey, bmp);
          })
        );
      }
    }
  }

  if (options.includeAtlasPlates) {
    for (const plate of dossier.linkedPlates) {
      tasks.push(
        encodeImageUrlToBitmap(plate.imageSrc, 'JPEG').then((bmp) => {
          plateBitmaps.set(plate.id, bmp);
        })
      );
    }
  }

  await Promise.all(tasks);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const marginX = 18;
  const topY = 20;
  const bottomLimit = pageH - 20;
  const contentW = pageW - marginX * 2; // 174

  let y = topY;

  const newPage = () => {
    doc.addPage();
    y = topY + 6;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      newPage();
    }
  };

  const drawHairline = (yPos: number, weight = 0.25, color: readonly [number, number, number] = RULE) => {
    doc.setDrawColor(color[0], color[1], color[2]);
    doc.setLineWidth(weight);
    doc.line(marginX, yPos, pageW - marginX, yPos);
  };

  const drawSectionKicker = (kicker: string, title: string) => {
    ensureSpace(22);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    doc.text(pdfText(kicker.toUpperCase()), marginX, y);
    y += 6;

    doc.setFont('times', 'bold');
    doc.setFontSize(17);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    const titleLines = doc.splitTextToSize(pdfText(title), contentW);
    doc.text(titleLines, marginX, y);
    y += titleLines.length * 6.5 + 1.5;

    drawHairline(y, 0.4, INK);
    y += 6;
  };

  const drawWrappedParagraph = (
    text: string,
    opts: {
      font?: 'helvetica' | 'times' | 'courier';
      style?: 'normal' | 'bold' | 'italic';
      size?: number;
      color?: readonly [number, number, number];
      lineHeight?: number;
      indent?: number;
      maxWidth?: number;
    } = {}
  ) => {
    const {
      font = 'helvetica',
      style = 'normal',
      size = 9.5,
      color = INK,
      lineHeight = 4.6,
      indent = 0,
      maxWidth = contentW - indent,
    } = opts;
    const clean = pdfText(text);
    if (!clean) return;
    doc.setFont(font, style);
    doc.setFontSize(size);
    doc.setTextColor(color[0], color[1], color[2]);
    const paragraphs = clean.split('\n');
    for (const para of paragraphs) {
      if (!para.trim()) {
        y += lineHeight * 0.5;
        continue;
      }
      const lines = doc.splitTextToSize(para, maxWidth);
      for (const line of lines) {
        ensureSpace(lineHeight + 1);
        doc.text(line, marginX + indent, y);
        y += lineHeight;
      }
    }
  };

  const drawProbBar = (
    label: string,
    prob: number,
    highlight: boolean,
    fillColor: readonly [number, number, number] = ACCENT
  ) => {
    const pctNum = Math.max(0, Math.min(100, Math.round(prob * 100)));
    const labelLines = doc.splitTextToSize(pdfText(label), contentW - 22);
    const blockH = labelLines.length * 3.8 + 4;
    ensureSpace(blockH);

    doc.setFont('helvetica', highlight ? 'bold' : 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(
      highlight ? fillColor[0] : MUTED[0],
      highlight ? fillColor[1] : MUTED[1],
      highlight ? fillColor[2] : MUTED[2]
    );
    doc.text(labelLines, marginX + 2, y);

    doc.setFont('courier', highlight ? 'bold' : 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text(`${pctNum}%`, pageW - marginX - 2, y, { align: 'right' });

    const barY = y + (labelLines.length - 1) * 3.8 + 1.5;
    const barW = contentW - 4;
    doc.setFillColor(BAR_TRACK[0], BAR_TRACK[1], BAR_TRACK[2]);
    doc.rect(marginX + 2, barY, barW, 1.8, 'F');
    if (pctNum > 0) {
      const c = highlight ? fillColor : [135, 130, 124];
      doc.setFillColor(c[0], c[1], c[2]);
      doc.rect(marginX + 2, barY, (barW * pctNum) / 100, 1.8, 'F');
    }

    y = barY + 4.4;
  };

  // =========================================================================
  // 1. COVER HEADER & EXECUTIVE SUMMARY
  // =========================================================================
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
  doc.text('ICONOCRACIA · PPGD / UFSC · RESEARCH & SLIDE LAB', marginX, y);
  y += 8;

  doc.setFont('times', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(INK[0], INK[1], INK[2]);
  doc.text('Lab Analysis Dossier', marginX, y);
  y += 7;

  doc.setFont('times', 'italic');
  doc.setFontSize(12);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  doc.text(
    'Compiled non-destructive diagrams, calibrated rigor rubrics, source citations & archival plates',
    marginX,
    y
  );
  y += 6;

  drawHairline(y, 0.6, INK);
  y += 5;

  // Compact unboxed metadata strip
  const inventoryBits = [
    `Generated: ${dossier.formattedDate}`,
    `${dossier.counts.slides} Analyzed Slide${dossier.counts.slides === 1 ? '' : 's'}`,
    `${dossier.counts.svgDiagrams} SVG Diagram${dossier.counts.svgDiagrams === 1 ? '' : 's'}`,
    `${dossier.counts.rubricAudits} Rubric Audit${dossier.counts.rubricAudits === 1 ? '' : 's'}`,
    `${dossier.counts.atlasPlates} Atlas Plate${dossier.counts.atlasPlates === 1 ? '' : 's'}`,
  ];
  if (dossier.counts.searchMatches > 0) {
    inventoryBits.push(`${dossier.counts.searchMatches} Search Matches`);
  }
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
  const metaLines = doc.splitTextToSize(pdfText(inventoryBits.join('  ·  ')), contentW);
  doc.text(metaLines, marginX, y);
  y += metaLines.length * 4.2 + 5;

  // Executive Rubric Summary Table (whenever rubric snapshots exist)
  const rubricEntries = dossier.slideEntries.filter((e) => e.rubrics.length > 0);
  if (options.includeRubricDetails && rubricEntries.length > 0) {
    ensureSpace(30);
    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
    doc.text('EXECUTIVE RUBRIC MATRIX', marginX, y);
    y += 4.5;

    // Table header
    doc.setFillColor(PAPER_TINT[0], PAPER_TINT[1], PAPER_TINT[2]);
    doc.rect(marginX, y, contentW, 7, 'F');
    drawHairline(y, 0.3, INK);
    drawHairline(y + 7, 0.3, INK);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(INK[0], INK[1], INK[2]);
    doc.text('SLIDE', marginX + 2, y + 4.7);
    doc.text('ATTR.', marginX + 86, y + 4.7);
    doc.text('RISK', marginX + 102, y + 4.7);
    doc.text('FUNCTION', marginX + 118, y + 4.7);
    doc.text('READY', marginX + 148, y + 4.7);
    doc.text('VIS-LEG', marginX + 161, y + 4.7);
    y += 7;

    for (const entry of rubricEntries) {
      const latest = entry.rubrics[0];
      ensureSpace(9);
      const slideLabel = pdfText(`${entry.deckCode} · ${entry.slideNumberLabel} (${entry.lang.toUpperCase()})`);
      const shortTitle = pdfText(entry.title).slice(0, 36);

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
      doc.text(slideLabel, marginX + 2, y + 3.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(INK[0], INK[1], INK[2]);
      doc.text(shortTitle, marginX + 2, y + 7.4);

      doc.setFont('courier', 'normal');
      doc.setFontSize(7.5);
      doc.text(pctLabel(latest.answers.source_attributed?.noul), marginX + 86, y + 5.5);
      doc.text(pctLabel(latest.answers.overclaim_risk?.noul), marginX + 102, y + 5.5);
      doc.text(
        pdfText((latest.answers.analytical_function?.choice || '—').slice(0, 14)),
        marginX + 118,
        y + 5.5
      );
      doc.text(
        typeof latest.answers.evidentiary_readiness?.score === 'number'
          ? `${latest.answers.evidentiary_readiness.score}/4`
          : '—',
        marginX + 148,
        y + 5.5
      );
      doc.text(
        typeof latest.answers.visual_legal_link?.score === 'number'
          ? `${latest.answers.visual_legal_link.score}/3`
          : '—',
        marginX + 161,
        y + 5.5
      );

      y += 9.2;
      drawHairline(y, 0.15, RULE);
    }
    y += 7;
  }

  // =========================================================================
  // 2. SLIDE-BY-SLIDE ANALYTICAL FOLIOS (TEXT + SVG + RUBRIC BREAKDOWNS)
  // =========================================================================
  const hasAnySlideContent =
    (options.includeSlideText || options.includeSvgDiagrams || options.includeRubricDetails) &&
    dossier.slideEntries.length > 0;

  let figCounter = 0;

  if (hasAnySlideContent) {
    drawSectionKicker('Section 01 · Slide Folios', 'Analyzed Slides, Diagrams & Rigor Audits');

    for (let idx = 0; idx < dossier.slideEntries.length; idx++) {
      const entry = dossier.slideEntries[idx];
      if (idx > 0) {
        ensureSpace(28);
        y += 3;
      }

      // Slide folio header bar
      doc.setFillColor(PAPER_TINT[0], PAPER_TINT[1], PAPER_TINT[2]);
      const titleLines = doc.splitTextToSize(pdfText(entry.title), contentW - 8);
      const headerH = 9 + titleLines.length * 5.8;
      ensureSpace(headerH + 12);

      doc.rect(marginX, y, contentW, headerH, 'F');
      doc.setDrawColor(INK[0], INK[1], INK[2]);
      doc.setLineWidth(0.35);
      doc.rect(marginX, y, contentW, headerH, 'S');

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
      const folioBadge = `${entry.deckCode} · SLIDE ${entry.slideNumberLabel} · ${entry.lang.toUpperCase()}${
        entry.svgDraft?.attachedToSlide ? ' · DRAFT SVG ATTACHED' : ''
      }`;
      doc.text(pdfText(folioBadge), marginX + 4, y + 5.2);

      doc.setFont('times', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(INK[0], INK[1], INK[2]);
      doc.text(titleLines, marginX + 4, y + 11.2);
      y += headerH + 5;

      // 2A. Slide Text & Primary Source Citations
      if (options.includeSlideText && entry.slide) {
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
        ensureSpace(8);
        doc.text('SLIDE CONTENT & PRIMARY SOURCES', marginX, y);
        y += 4.5;

        for (const block of entry.slide.blocks) {
          if (block.label) {
            ensureSpace(7);
            doc.setFont('courier', 'bold');
            doc.setFontSize(7.8);
            doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
            doc.text(pdfText(block.label.toUpperCase()), marginX, y);
            y += 4;
          }
          drawWrappedParagraph(block.text, { size: 9.2, lineHeight: 4.5 });
          y += 2;
        }

        if (entry.slide.footer) {
          drawWrappedParagraph(entry.slide.footer, {
            font: 'times',
            style: 'italic',
            size: 9.5,
            color: MUTED,
            lineHeight: 4.4,
          });
          y += 1.5;
        }

        if (entry.slide.source) {
          drawWrappedParagraph(`Primary source: ${entry.slide.source}`, {
            font: 'courier',
            size: 7.5,
            color: ACCENT,
            lineHeight: 4,
          });
          y += 2;
        }
        y += 2;
      }

      // 2B. Editable SVG Diagram Figure
      if (options.includeSvgDiagrams && entry.svgDraft) {
        figCounter += 1;
        const figLabel = `Fig. ${String(figCounter).padStart(2, '0')} — Draft SVG Diagram (${entry.deckCode}, Slide ${entry.slideNumberLabel})`;
        const bmp = svgBitmaps.get(entry.slideKey) || null;

        if (bmp) {
          const maxImgW = contentW - 4;
          const aspect = bmp.height / Math.max(1, bmp.width);
          let imgW = maxImgW;
          let imgH = imgW * aspect;
          const maxImgH = 98;
          if (imgH > maxImgH) {
            imgH = maxImgH;
            imgW = imgH / aspect;
          }
          ensureSpace(imgH + 18);

          const boxX = marginX + (contentW - imgW) / 2;
          doc.setFillColor(PAPER_TINT[0], PAPER_TINT[1], PAPER_TINT[2]);
          doc.rect(boxX - 1.5, y - 1.5, imgW + 3, imgH + 3, 'F');
          doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
          doc.setLineWidth(0.3);
          doc.rect(boxX - 1.5, y - 1.5, imgW + 3, imgH + 3, 'S');
          doc.addImage(bmp.dataUrl, bmp.format, boxX, y, imgW, imgH, undefined, 'FAST');
          y += imgH + 5;
        } else {
          ensureSpace(14);
          doc.setFillColor(PAPER_TINT[0], PAPER_TINT[1], PAPER_TINT[2]);
          doc.rect(marginX, y, contentW, 10, 'F');
          doc.setFont('courier', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
          doc.text('Vector preview unavailable for rasterization; original SVG saved in Lab draft.', marginX + 3, y + 6);
          y += 13;
        }

        drawWrappedParagraph(figLabel, {
          font: 'times',
          style: 'italic',
          size: 9,
          color: INK,
          lineHeight: 4.2,
        });
        drawWrappedParagraph(`Prompt specification: ${entry.svgDraft.prompt}`, {
          font: 'helvetica',
          size: 7.8,
          color: MUTED,
          lineHeight: 3.8,
        });
        y += 3;
      }

      // 2C. Calibrated Rubric Evaluations (Probability Breakdowns & Legends)
      if (options.includeRubricDetails && entry.rubrics.length > 0) {
        for (let rIdx = 0; rIdx < entry.rubrics.length; rIdx++) {
          const snap = entry.rubrics[rIdx];
          const evalDate = new Date(snap.evaluatedAt).toLocaleString('en-US', {
            dateStyle: 'medium',
            timeStyle: 'short',
          });
          ensureSpace(24);
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.8);
          doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
          doc.text(
            pdfText(
              `CALIBRATED RUBRIC AUDIT${entry.rubrics.length > 1 ? ` #${rIdx + 1}` : ''} · ${evalDate}`
            ),
            marginX,
            y
          );
          y += 4.5;

          const {
            source_attributed,
            overclaim_risk,
            analytical_function,
            evidentiary_readiness,
            visual_legal_link,
          } = snap.answers;

          const renderNoul = (
            title: string,
            ans: DecisionNoulAnswer | undefined,
            posText: string,
            negText: string,
            threshold: number,
            barColor: readonly [number, number, number]
          ) => {
            if (!ans) return;
            const status = ans.noul >= threshold ? posText : negText;
            drawProbBar(`${title} — ${status}`, ans.noul, true, barColor);
          };

          renderNoul(
            'Source Attribution (noul)',
            source_attributed,
            'Cited',
            'Needs locator',
            0.65,
            VERIFIED
          );
          renderNoul(
            'Overclaim Risk (noul)',
            overclaim_risk,
            'Review wording',
            'Appropriately hedged',
            0.55,
            ACCENT
          );

          const renderChoice = (ans: DecisionChoiceAnswer | undefined) => {
            if (!ans) return;
            ensureSpace(14);
            doc.setFont('courier', 'bold');
            doc.setFontSize(7.6);
            doc.setTextColor(INK[0], INK[1], INK[2]);
            doc.text(
              pdfText(`Analytical Function (choice): ${ans.choice.toUpperCase()}`),
              marginX,
              y + 1
            );
            y += 5;
            const sorted = Object.entries(ans.probabilities || {}).sort((a, b) => b[1] - a[1]);
            for (const [key, prob] of sorted) {
              drawProbBar(key, prob, key === ans.choice, ACCENT);
            }
          };

          const renderScore = (title: string, maxScore: number, ans: DecisionScoreAnswer | undefined) => {
            if (!ans) return;
            ensureSpace(16);
            doc.setFont('courier', 'bold');
            doc.setFontSize(7.6);
            doc.setTextColor(INK[0], INK[1], INK[2]);
            doc.text(pdfText(`${title}: ${ans.score} / ${maxScore}`), marginX, y + 1);
            y += 5;
            const sorted = Object.entries(ans.probabilities || {}).sort(
              (a, b) => Number(b[0]) - Number(a[0])
            );
            for (const [level, prob] of sorted) {
              const legendText = ans.legend?.[level] ? `${level} — ${ans.legend[level]}` : `Level ${level}`;
              drawProbBar(legendText, prob, level === String(ans.score), ACCENT);
            }
          };

          renderChoice(analytical_function);
          renderScore('Evidentiary Readiness (0-4)', 4, evidentiary_readiness);
          renderScore('Visual-Legal Distinction (0-3)', 3, visual_legal_link);
          y += 2;
        }
      }

      drawHairline(y, 0.25, RULE);
      y += 5;
    }
  }

  // =========================================================================
  // 3. LINKED ATLAS PLATES & VERIFICATION NOTES
  // =========================================================================
  if (options.includeAtlasPlates && dossier.linkedPlates.length > 0) {
    drawSectionKicker('Section 02 · Archival Apparatus', 'Linked Atlas Plates & Verification Notes');

    for (const plate of dossier.linkedPlates) {
      const bmp = plateBitmaps.get(plate.id) || null;
      ensureSpace(46);

      const startY = y;
      const thumbW = bmp ? 38 : 0;
      const textLeftOffset = bmp ? thumbW + 6 : 0;
      const textMaxW = contentW - textLeftOffset;

      let thumbH = 0;
      if (bmp) {
        thumbH = Math.min(44, (thumbW * bmp.height) / Math.max(1, bmp.width));
        doc.setDrawColor(RULE[0], RULE[1], RULE[2]);
        doc.setLineWidth(0.3);
        doc.rect(marginX, startY, thumbW, thumbH, 'S');
        doc.addImage(bmp.dataUrl, bmp.format, marginX, startY, thumbW, thumbH, undefined, 'FAST');
      }

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
      doc.text(pdfText(`${plate.accessionCode} · ${plate.year}`), marginX + textLeftOffset, y + 3);
      y += 6.5;

      drawWrappedParagraph(plate.title, {
        font: 'times',
        style: 'bold',
        size: 12,
        color: INK,
        lineHeight: 5,
        indent: textLeftOffset,
        maxWidth: textMaxW,
      });
      y += 1;

      drawWrappedParagraph(`${plate.creator} — ${plate.repositoryOrContext}`, {
        size: 8.2,
        color: MUTED,
        lineHeight: 4,
        indent: textLeftOffset,
        maxWidth: textMaxW,
      });
      y += 1.5;

      drawWrappedParagraph(`Analytical function: ${plate.analyticalFunction}`, {
        size: 8.5,
        color: INK,
        lineHeight: 4.1,
        indent: textLeftOffset,
        maxWidth: textMaxW,
      });

      drawWrappedParagraph(`Juridical question: ${plate.juridicalQuestion}`, {
        font: 'times',
        style: 'italic',
        size: 9,
        color: INK,
        lineHeight: 4.2,
        indent: textLeftOffset,
        maxWidth: textMaxW,
      });

      // Ensure full width below thumbnail for verification notes
      y = Math.max(y + 1, startY + thumbH + 3);

      drawWrappedParagraph(`Verification notes: ${plate.verificationNotes}`, {
        size: 8.2,
        color: MUTED,
        lineHeight: 4,
      });

      if (plate.primarySourceUrl) {
        drawWrappedParagraph(
          `Primary source: ${plate.primarySourceLabel || plate.primarySourceUrl} (${plate.primarySourceUrl})`,
          {
            font: 'courier',
            size: 7.2,
            color: ACCENT,
            lineHeight: 3.8,
          }
        );
      }

      y += 3;
      drawHairline(y, 0.2, RULE);
      y += 5;
    }
  }

  // =========================================================================
  // 4. LATEST SEMANTIC SEARCH ANNEX
  // =========================================================================
  if (
    options.includeSearchMatches &&
    dossier.latestSearch &&
    dossier.latestSearch.hits.length > 0
  ) {
    drawSectionKicker('Section 03 · Conceptual Retrieval', 'Latest Semantic Search Matches');

    const s = dossier.latestSearch;
    const searchedDate = new Date(s.searchedAt).toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    drawWrappedParagraph(`Query: "${s.queryLabel || s.query}"`, {
      font: 'times',
      style: 'bold',
      size: 11.5,
      color: INK,
      lineHeight: 5,
    });
    drawWrappedParagraph(
      `Indexed corpus: ${s.indexedCount} items · Language: ${s.lang.toUpperCase()} · Run at ${searchedDate}`,
      {
        font: 'courier',
        size: 7.6,
        color: MUTED,
        lineHeight: 4,
      }
    );
    y += 3;

    s.hits.forEach((hit, idx) => {
      ensureSpace(18);
      const simPct = Math.max(0, Math.min(100, Math.round(hit.similarity * 100)));
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(ACCENT[0], ACCENT[1], ACCENT[2]);
      doc.text(
        pdfText(`${String(idx + 1).padStart(2, '0')} · ${hit.badge} · ${simPct}% SIMILARITY`),
        marginX,
        y
      );
      y += 4.2;

      drawWrappedParagraph(hit.title, {
        font: 'times',
        style: 'bold',
        size: 10.8,
        color: INK,
        lineHeight: 4.6,
      });
      drawWrappedParagraph(`${hit.excerpt}...`, {
        size: 8.3,
        color: MUTED,
        lineHeight: 4,
      });
      y += 2;
      drawHairline(y, 0.15, RULE);
      y += 4;
    });
  }

  // =========================================================================
  // 5. RUNNING HEADERS (PAGES 2+) & PAGE NUMBERS (ALL PAGES)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
      doc.text('ICONOCRACIA · LAB ANALYSIS DOSSIER', marginX, 12);
      doc.text(pdfText(dossier.formattedDate), pageW - marginX, 12, { align: 'right' });
      drawHairline(14.5, 0.2, RULE);
    }

    drawHairline(pageH - 14.5, 0.2, RULE);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(MUTED[0], MUTED[1], MUTED[2]);
    doc.text('PPGD · UFSC · NON-DESTRUCTIVE LAB EXPORT', marginX, pageH - 10);
    doc.text(
      `Page ${String(p).padStart(2, '0')} of ${String(totalPages).padStart(2, '0')}`,
      pageW - marginX,
      pageH - 10,
      { align: 'right' }
    );
  }

  const dateStamp = dossier.generatedAt.slice(0, 10);
  const filename = `iconocracia-lab-report-${dateStamp}.pdf`;
  doc.save(filename);
  return filename;
}
