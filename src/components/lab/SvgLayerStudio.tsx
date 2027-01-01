import { useCallback, useEffect, useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  RotateCcw,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import { makeSlideKey, SvgDraftRecord } from '../../hooks/useLabDraftStore';
import { DeckId, LangCode, SlideItem } from '../../types';

interface SvgLayerStudioProps {
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  slide: SlideItem;
  existingDraft: SvgDraftRecord | null;
  onSaveDraft: (record: SvgDraftRecord) => void;
  onRemoveDraft: (slideKey: string) => void;
  onOpenInReader: () => void;
  onNotify: (msg: string) => void;
}

interface ParsedLayer {
  index: number;
  label: string;
  hidden: boolean;
  fill: string;
  stroke: string;
  textCount: number;
}

interface ParsedTextNode {
  index: number;
  text: string;
}

const SVG_PRESETS = [
  {
    id: 'matrix',
    label: 'Four-level iconocratic matrix',
    prompt:
      'Clean museum-editorial vector diagram on warm archival paper (#f2efeb) showing a 2x2 grid of four distinct analytical functions of political iconography: 1. Representation, 2. Legitimation, 3. Authentication, 4. Justification. Crisp charcoal (#1c1c1c) hairline rules, restrained iron-gall terracotta (#7e2a1f) accents, serif-inspired geometric typography, spacious margins, distinct labeled SVG layers for background, grid lines, headings, and annotations. Flat archival print aesthetic, no photorealism.',
  },
  {
    id: 'blindfold',
    label: '1494–1603 blindfold sequence',
    prompt:
      'Clean editorial horizontal comparison diagram on archival paper (#f2efeb) depicting three situated historical moments without implying linear evolution: 1494 Basel (Brant, satirical blindfolding), 1543 Bern (Gieng, civic fountain), 1603 Rome (Ripa, emblematic codification). Fine charcoal (#1c1c1c) frames, terracotta (#7e2a1f) date labels, dashed non-linear connectors, separated SVG layers for frames, arrows, dates, and captions. Minimal museum print style.',
  },
  {
    id: 'authentication',
    label: 'Legal validity vs material value',
    prompt:
      'Crisp archival diagram on warm cream paper (#f2efeb) contrasting two parallel columns linked to Article 239 of the 1890 Brazilian Penal Code: left column "Material Equivalence (Gold, Weight, Form)" and right column "Legal Authority (Decree, Mint Competence, Sovereign Seal)". Thin charcoal (#1c1c1c) hairlines, terracotta (#7e2a1f) verdict highlight, organized labeled SVG layers for background, boxes, connectors, and text.',
  },
  {
    id: 'circulation',
    label: 'France–Brazil circulation triad',
    prompt:
      'Museum-grade vector schematic on parchment cream (#f2efeb) mapping three separate archival circulation channels between France and Brazil (1822–1906): Repertoire (Ripa/Debret), Training (Décio Villares), and Material Objects (Val d\'Osne bust & gold coin). Charcoal (#1c1c1c) hairline geometry, terracotta (#7e2a1f) node markers, clearly separated SVG layers for map axes, nodes, paths, and labels.',
  },
];

function sanitizeSvg(raw: string): string {
  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true },
    ADD_ATTR: ['viewBox', 'preserveAspectRatio', 'xmlns', 'data-layer-hidden'],
  });
}

function normalizeColorForInput(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const v = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  }
  return fallback;
}

function parseSvgDocument(svgString: string): Document | null {
  try {
    const clean = sanitizeSvg(svgString);
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) return null;
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return null;
    return doc;
  } catch {
    return null;
  }
}

function serializeSvgDocument(doc: Document): string {
  const serializer = new XMLSerializer();
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return '';
  return sanitizeSvg(serializer.serializeToString(svgEl));
}

function extractLayersAndTexts(svgString: string): {
  layers: ParsedLayer[];
  texts: ParsedTextNode[];
} {
  const doc = parseSvgDocument(svgString);
  if (!doc) return { layers: [], texts: [] };
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return { layers: [], texts: [] };

  const groupNodes = Array.from(svgEl.children).filter(
    (el) => el.tagName.toLowerCase() === 'g'
  );
  const layers: ParsedLayer[] = groupNodes.map((g, index) => {
    const id = g.getAttribute('id') || '';
    const labelAttr = g.getAttribute('inkscape:label') || g.getAttribute('aria-label') || '';
    const label = labelAttr || id || `Layer ${String(index + 1).padStart(2, '0')}`;
    const style = g.getAttribute('style') || '';
    const hidden =
      g.getAttribute('data-layer-hidden') === 'true' ||
      g.getAttribute('display') === 'none' ||
      /display\s*:\s*none/i.test(style);
    const firstShape = g.querySelector('path, rect, circle, ellipse, polygon, polyline, line');
    const fill = normalizeColorForInput(
      g.getAttribute('fill') || firstShape?.getAttribute('fill'),
      '#1c1c1c'
    );
    const stroke = normalizeColorForInput(
      g.getAttribute('stroke') || firstShape?.getAttribute('stroke'),
      '#7e2a1f'
    );
    const textCount = g.querySelectorAll('text').length;
    return { index, label, hidden, fill, stroke, textCount };
  });

  const textEls = Array.from(svgEl.querySelectorAll('text'));
  const texts: ParsedTextNode[] = textEls.map((el, index) => ({
    index,
    text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
  }));

  return { layers, texts };
}

export function SvgLayerStudio({
  deck,
  lang,
  slideIndex,
  slide,
  existingDraft,
  onSaveDraft,
  onRemoveDraft,
  onOpenInReader,
  onNotify,
}: SvgLayerStudioProps) {
  const slideKey = useMemo(() => makeSlideKey(deck, lang, slideIndex), [deck, lang, slideIndex]);
  const [prompt, setPrompt] = useState<string>(
    existingDraft?.prompt ||
      `Clean museum-editorial layered vector diagram on warm archival paper (#f2efeb) illustrating the slide "${slide.title.replace(/\n/g, ' ')}". Fine charcoal (#1c1c1c) rules, iron-gall terracotta (#7e2a1f) highlights, crisp geometric typography, clearly separated SVG layers for background, structural frames, connectors, and text annotations.`
  );
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '4:3'>('16:9');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<string>('');
  const [viewMode, setViewMode] = useState<'svg' | 'preview'>('svg');
  const [originalSvg, setOriginalSvg] = useState<string>(existingDraft?.originalSvg || '');
  const [editedSvg, setEditedSvg] = useState<string>(existingDraft?.editedSvg || '');
  const [previewUrl, setPreviewUrl] = useState<string | null>(existingDraft?.previewUrl || null);
  const [editorTab, setEditorTab] = useState<'layers' | 'text'>('layers');

  useEffect(() => {
    setError(null);
    setNotes('');
    setViewMode('svg');
    if (existingDraft) {
      setPrompt(existingDraft.prompt);
      setOriginalSvg(existingDraft.originalSvg);
      setEditedSvg(existingDraft.editedSvg);
      setPreviewUrl(existingDraft.previewUrl);
    } else {
      setOriginalSvg('');
      setEditedSvg('');
      setPreviewUrl(null);
      setPrompt(
        `Clean museum-editorial layered vector diagram on warm archival paper (#f2efeb) illustrating the slide "${slide.title.replace(/\n/g, ' ')}". Fine charcoal (#1c1c1c) rules, iron-gall terracotta (#7e2a1f) highlights, crisp geometric typography, clearly separated SVG layers for background, structural frames, connectors, and text annotations.`
      );
    }
  }, [slideKey, existingDraft, slide.title]);

  const sanitizedDisplaySvg = useMemo(
    () => (editedSvg ? sanitizeSvg(editedSvg) : ''),
    [editedSvg]
  );

  const { layers, texts } = useMemo(
    () => (editedSvg ? extractLayersAndTexts(editedSvg) : { layers: [], texts: [] }),
    [editedSvg]
  );

  const mutateSvg = useCallback(
    (mutator: (doc: Document, svgEl: Element) => void) => {
      if (!editedSvg) return;
      const doc = parseSvgDocument(editedSvg);
      if (!doc) return;
      const svgEl = doc.querySelector('svg');
      if (!svgEl) return;
      mutator(doc, svgEl);
      setEditedSvg(serializeSvgDocument(doc));
    },
    [editedSvg]
  );

  const handleToggleLayerVisibility = (layerIndex: number) => {
    mutateSvg((_doc, svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIndex];
      if (!target) return;
      const currentlyHidden =
        target.getAttribute('data-layer-hidden') === 'true' ||
        target.getAttribute('display') === 'none';
      if (currentlyHidden) {
        target.removeAttribute('data-layer-hidden');
        target.removeAttribute('display');
      } else {
        target.setAttribute('data-layer-hidden', 'true');
        target.setAttribute('display', 'none');
      }
    });
  };

  const handleMoveLayer = (layerIndex: number, direction: 'up' | 'down') => {
    mutateSvg((_doc, svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIndex];
      if (!target) return;
      if (direction === 'up' && layerIndex < groups.length - 1) {
        const nextSibling = groups[layerIndex + 1];
        svgEl.insertBefore(nextSibling, target);
      } else if (direction === 'down' && layerIndex > 0) {
        const prevSibling = groups[layerIndex - 1];
        svgEl.insertBefore(target, prevSibling);
      }
    });
  };

  const handleLayerColor = (layerIndex: number, attr: 'fill' | 'stroke', color: string) => {
    mutateSvg((_doc, svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIndex];
      if (!target) return;
      target.setAttribute(attr, color);
      target
        .querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line')
        .forEach((shape) => {
          const existing = shape.getAttribute(attr);
          if (existing && existing !== 'none') {
            shape.setAttribute(attr, color);
          } else if (attr === 'fill' && !existing) {
            shape.setAttribute(attr, color);
          }
        });
    });
  };

  const handleTextChange = (textIndex: number, nextValue: string) => {
    mutateSvg((doc) => {
      const textEls = Array.from(doc.querySelectorAll('text'));
      const target = textEls[textIndex];
      if (!target) return;
      const tspan = target.querySelector('tspan');
      if (tspan && target.children.length === 1) {
        tspan.textContent = nextValue;
      } else {
        target.textContent = nextValue;
      }
    });
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || generating) return;
    setGenerating(true);
    setError(null);
    setNotes('');
    try {
      const resp = await fetch('/api/lab/svg-layer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        if (data?.previewUrl) setPreviewUrl(data.previewUrl);
        throw new Error(data?.error || `Request failed (${resp.status}).`);
      }
      const cleanSvg = sanitizeSvg(String(data.svg || ''));
      if (!cleanSvg.includes('<svg')) {
        throw new Error('Returned payload did not contain valid SVG markup.');
      }
      setOriginalSvg(cleanSvg);
      setEditedSvg(cleanSvg);
      setPreviewUrl(data.previewUrl || null);
      setNotes(data.notes || '');
      setViewMode('svg');
      onNotify('Editable SVG layers generated. Save to attach as a slide draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate layered SVG diagram.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToSlideDraft = () => {
    if (!editedSvg) return;
    const clean = sanitizeSvg(editedSvg);
    onSaveDraft({
      slideKey,
      deck,
      lang,
      slideIndex,
      prompt: prompt.trim(),
      originalSvg: originalSvg || clean,
      editedSvg: clean,
      previewUrl,
      attachedToSlide: true,
      updatedAt: new Date().toISOString(),
    });
    onNotify('Draft SVG attached non-destructively to this slide.');
  };

  const handleExportSvg = () => {
    if (!sanitizedDisplaySvg) return;
    const blob = new Blob([sanitizedDisplaySvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iconocracia-${deck}-${lang}-slide-${String(slideIndex + 1).padStart(2, '0')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetLayers = () => {
    if (!originalSvg) return;
    setEditedSvg(sanitizeSvg(originalSvg));
    onNotify('Layers restored to generated baseline.');
  };

  const handleDiscardDraft = () => {
    onRemoveDraft(slideKey);
    setOriginalSvg('');
    setEditedSvg('');
    setPreviewUrl(null);
    setError(null);
    onNotify('Draft SVG discarded.');
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="svg-diagram-prompt"
              className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/70 dark:text-[#f2efeb]/75"
            >
              Diagram specification (Nano Banana 3 · svg_layering)
            </label>
            <textarea
              id="svg-diagram-prompt"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-white/80 dark:bg-[#1a1a1a] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/35 text-sm leading-relaxed text-[#1c1c1c] dark:text-[#f2efeb] focus:outline-none focus:border-[#7e2a1f] dark:focus:border-[#e5988b]"
              placeholder="Describe the layered conceptual diagram..."
            />
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
              Curatorial presets
            </p>
            <div className="flex flex-wrap gap-2">
              {SVG_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPrompt(preset.prompt)}
                  className="px-3 py-1.5 min-h-[36px] border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/60 dark:bg-[#1a1a1a] hover:border-[#7e2a1f] dark:hover:border-[#e5988b] text-[11px] font-mono text-[#1c1c1c]/85 dark:text-[#f2efeb]/85 transition-colors text-left"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div
              role="group"
              aria-label="Aspect ratio"
              className="flex items-center border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 bg-white/60 dark:bg-[#1a1a1a] p-0.5 font-mono text-[10px] uppercase tracking-wider"
            >
              {(['16:9', '4:3'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-3 py-1.5 min-h-[36px] transition-colors ${
                    aspectRatio === ratio
                      ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                      : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 hover:text-[#1c1c1c] dark:hover:text-[#f2efeb]'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[40px] bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] hover:bg-[#7e2a1f] dark:hover:bg-[#e5988b] disabled:opacity-40 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating layers…</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>Generate SVG Layers</span>
                </>
              )}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 border border-[#7e2a1f] dark:border-[#e5988b] bg-[#7e2a1f]/5 dark:bg-[#e5988b]/10 text-xs text-[#7e2a1f] dark:text-[#f3b8ad] leading-relaxed"
            >
              {error}
            </div>
          )}

          {notes && (
            <p className="text-xs text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 leading-relaxed border-t border-[#1c1c1c]/15 dark:border-[#f2efeb]/15 pt-3">
              {notes}
            </p>
          )}

          {editedSvg && (
            <div className="pt-4 border-t border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 space-y-4">
              <div className="flex items-center justify-between border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/15">
                <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.12em]">
                  <button
                    type="button"
                    onClick={() => setEditorTab('layers')}
                    className={`py-2 border-b-2 transition-colors ${
                      editorTab === 'layers'
                        ? 'border-[#7e2a1f] dark:border-[#e5988b] text-[#7e2a1f] dark:text-[#e5988b] font-bold'
                        : 'border-transparent text-[#1c1c1c]/65 dark:text-[#f2efeb]/65'
                    }`}
                  >
                    Layers ({layers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('text')}
                    className={`py-2 border-b-2 transition-colors ${
                      editorTab === 'text'
                        ? 'border-[#7e2a1f] dark:border-[#e5988b] text-[#7e2a1f] dark:text-[#e5988b] font-bold'
                        : 'border-transparent text-[#1c1c1c]/65 dark:text-[#f2efeb]/65'
                    }`}
                  >
                    Text Nodes ({texts.length})
                  </button>
                </div>
              </div>

              {editorTab === 'layers' && (
                <div className="max-h-72 overflow-y-auto divide-y divide-[#1c1c1c]/12 dark:divide-[#f2efeb]/15 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 bg-white/55 dark:bg-[#1a1a1a]">
                  {layers.length === 0 ? (
                    <p className="p-4 text-xs text-[#1c1c1c]/65 dark:text-[#f2efeb]/70">
                      This SVG uses flat geometry without top-level {'<g>'} groups. You can still edit text nodes, attach to the slide draft, or export the file.
                    </p>
                  ) : (
                    layers.map((layer) => (
                      <div
                        key={`${layer.index}-${layer.label}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleLayerVisibility(layer.index)}
                            aria-label={layer.hidden ? `Show ${layer.label}` : `Hide ${layer.label}`}
                            className="p-1.5 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] transition-colors"
                          >
                            {layer.hidden ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`font-mono text-[11px] truncate ${
                                layer.hidden ? 'line-through opacity-50' : ''
                              }`}
                            >
                              {layer.label}
                            </p>
                            {layer.textCount > 0 && (
                              <p className="font-mono text-[9px] text-[#1c1c1c]/55 dark:text-[#f2efeb]/55">
                                {layer.textCount} text element{layer.textCount === 1 ? '' : 's'}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="sr-only" htmlFor={`layer-fill-${layer.index}`}>
                            Fill color for {layer.label}
                          </label>
                          <input
                            id={`layer-fill-${layer.index}`}
                            type="color"
                            value={layer.fill}
                            onChange={(e) => handleLayerColor(layer.index, 'fill', e.target.value)}
                            title="Fill color"
                            className="w-6 h-6 p-0 border border-[#1c1c1c]/30 dark:border-[#f2efeb]/30 bg-transparent cursor-pointer"
                          />
                          <label className="sr-only" htmlFor={`layer-stroke-${layer.index}`}>
                            Stroke color for {layer.label}
                          </label>
                          <input
                            id={`layer-stroke-${layer.index}`}
                            type="color"
                            value={layer.stroke}
                            onChange={(e) => handleLayerColor(layer.index, 'stroke', e.target.value)}
                            title="Stroke color"
                            className="w-6 h-6 p-0 border border-[#1c1c1c]/30 dark:border-[#f2efeb]/30 bg-transparent cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => handleMoveLayer(layer.index, 'up')}
                            disabled={layer.index >= layers.length - 1}
                            aria-label="Bring forward"
                            className="p-1 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 disabled:opacity-30 hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveLayer(layer.index, 'down')}
                            disabled={layer.index === 0}
                            aria-label="Send backward"
                            className="p-1 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 disabled:opacity-30 hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d]"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {editorTab === 'text' && (
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {texts.length === 0 ? (
                    <p className="p-4 text-xs text-[#1c1c1c]/65 dark:text-[#f2efeb]/70 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20">
                      No editable {'<text>'} nodes detected inside this SVG.
                    </p>
                  ) : (
                    texts.map((node) => (
                      <div key={node.index} className="flex items-center gap-2">
                        <span className="font-mono text-[10px] tabular-nums text-[#1c1c1c]/50 dark:text-[#f2efeb]/55 w-6 text-right shrink-0">
                          {node.index + 1}
                        </span>
                        <input
                          type="text"
                          value={node.text}
                          onChange={(e) => handleTextChange(node.index, e.target.value)}
                          className="flex-1 px-2.5 py-1.5 text-xs bg-white/80 dark:bg-[#1a1a1a] border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 text-[#1c1c1c] dark:text-[#f2efeb] focus:outline-none focus:border-[#7e2a1f] dark:focus:border-[#e5988b]"
                        />
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/70 dark:text-[#f2efeb]/75">
              <Layers className="w-3.5 h-3.5 text-[#7e2a1f] dark:text-[#e5988b]" />
              <span>
                {existingDraft?.attachedToSlide
                  ? 'Draft attached to slide'
                  : 'Sanitized SVG preview canvas'}
              </span>
            </div>

            {previewUrl && editedSvg && (
              <div className="flex items-center border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 bg-white/60 dark:bg-[#1a1a1a] p-0.5 font-mono text-[10px] uppercase tracking-wider">
                <button
                  type="button"
                  onClick={() => setViewMode('svg')}
                  className={`px-2.5 py-1 ${
                    viewMode === 'svg'
                      ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                      : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75'
                  }`}
                >
                  Vector SVG
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`px-2.5 py-1 ${
                    viewMode === 'preview'
                      ? 'bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] font-bold'
                      : 'text-[#1c1c1c]/70 dark:text-[#f2efeb]/75'
                  }`}
                >
                  PNG Reference
                </button>
              </div>
            )}
          </div>

          <div
            className={`w-full ${
              aspectRatio === '4:3' ? 'aspect-[4/3]' : 'aspect-[16/9]'
            } border border-[#1c1c1c]/35 dark:border-[#f2efeb]/35 bg-[#f2efeb] dark:bg-[#151515] flex items-center justify-center overflow-hidden`}
          >
            {generating ? (
              <div className="flex flex-col items-center gap-3 text-center px-6">
                <Loader2 className="w-6 h-6 animate-spin text-[#7e2a1f] dark:text-[#e5988b]" />
                <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
                  Synthesizing layered vector diagram…
                </p>
                <p className="text-xs text-[#1c1c1c]/55 dark:text-[#f2efeb]/60 max-w-sm">
                  Nano Banana 3 decomposes visual groups into editable SVG layers. This can take up to 30–60 seconds.
                </p>
              </div>
            ) : viewMode === 'preview' && previewUrl ? (
              <img
                src={previewUrl}
                alt="Raster reference from Nano Banana 3"
                className="w-full h-full object-contain"
              />
            ) : sanitizedDisplaySvg ? (
              <div
                className="w-full h-full p-2 flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:max-h-full"
                dangerouslySetInnerHTML={{ __html: sanitizedDisplaySvg }}
              />
            ) : (
              <div className="text-center px-8 max-w-md space-y-2">
                <Layers className="w-7 h-7 mx-auto text-[#1c1c1c]/30 dark:text-[#f2efeb]/35" />
                <p className="font-serif text-xl text-[#1c1c1c]/80 dark:text-[#f2efeb]/85">
                  No draft diagram yet for Slide {String(slideIndex + 1).padStart(2, '0')}
                </p>
                <p className="text-xs leading-relaxed text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
                  Generate an editable vector diagram from the specification on the left. Saved drafts stay in a non-destructive local layer until you export or reset them.
                </p>
              </div>
            )}
          </div>

          {editedSvg && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveToSlideDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] bg-[#7e2a1f] dark:bg-[#e5988b] text-[#f2efeb] dark:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-[0.1em] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save to Slide Draft</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .svg</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetLayers}
                  disabled={!originalSvg || originalSvg === editedSvg}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] border border-[#1c1c1c]/30 dark:border-[#f2efeb]/35 text-[#1c1c1c]/80 dark:text-[#f2efeb]/85 hover:border-[#1c1c1c] dark:hover:border-[#f2efeb] disabled:opacity-35 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Layers</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {existingDraft?.attachedToSlide && (
                  <button
                    type="button"
                    onClick={onOpenInReader}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] font-mono text-[10px] uppercase tracking-[0.1em] text-[#14532d] dark:text-[#6ee7b7] hover:underline whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>View in Reader</span>
                  </button>
                )}

                {existingDraft && (
                  <button
                    type="button"
                    onClick={handleDiscardDraft}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] font-mono text-[10px] uppercase tracking-[0.1em] text-[#7e2a1f] dark:text-[#e5988b] hover:underline whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Discard Draft</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
