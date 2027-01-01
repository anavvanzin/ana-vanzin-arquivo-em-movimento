import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Compass, Expand, Loader2, Scale, Search } from 'lucide-react';
import { ATLAS_ENTRIES } from '../../data/atlasCatalog';
import { SemanticSearchSnapshot } from '../../hooks/useLabDraftStore';
import { AtlasEntry, DeckId, LangCode, SlideItem } from '../../types';

interface SearchCorpusItem {
  id: string;
  kind: 'slide' | 'plate';
  deck?: DeckId;
  slideIndex?: number;
  plate?: AtlasEntry;
  badge: string;
  title: string;
  excerpt: string;
  text: string;
}

interface SearchHit {
  item: SearchCorpusItem;
  similarity: number;
}

interface SemanticSearchPanelProps {
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  activeSlide: SlideItem;
  getMergedSlides: (deck: DeckId, lang: LangCode) => SlideItem[];
  latestSearch: SemanticSearchSnapshot | null;
  onSaveLatestSearch: (snapshot: SemanticSearchSnapshot) => void;
  onOpenSlide: (deck: DeckId, slideIndex: number) => void;
  onScoreSlide: (deck: DeckId, slideIndex: number) => void;
  onOpenPlate: (entry: AtlasEntry) => void;
}

const PRESET_QUERIES = [
  'Counterfeit gold coin and legal authority without sovereign approval',
  'Blindfolded Justice between satire, civic monument, and emblem book',
  'Overclaiming provenance or acquisition route from catalog attribution',
  'Female allegory juxtaposed with legal restrictions on women',
];

export function SemanticSearchPanel({
  deck,
  lang,
  slideIndex,
  activeSlide,
  getMergedSlides,
  latestSearch,
  onSaveLatestSearch,
  onOpenSlide,
  onScoreSlide,
  onOpenPlate,
}: SemanticSearchPanelProps) {
  const [query, setQuery] = useState(latestSearch?.query || '');
  const [includePlates, setIncludePlates] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hits, setHits] = useState<SearchHit[]>(() => {
    if (!latestSearch?.hits?.length) return [];
    return latestSearch.hits.map((h) => ({
      similarity: h.similarity,
      item: {
        id: h.id,
        kind: h.kind,
        deck: h.deck,
        slideIndex: h.slideIndex,
        plate: h.plateId ? ATLAS_ENTRIES.find((p) => p.id === h.plateId) : undefined,
        badge: h.badge,
        title: h.title,
        excerpt: h.excerpt,
        text: h.excerpt,
      },
    }));
  });
  const [stats, setStats] = useState<{ indexedCount: number; newlyEmbedded: number } | null>(
    latestSearch
      ? {
          indexedCount: latestSearch.indexedCount,
          newlyEmbedded: latestSearch.newlyEmbedded,
        }
      : null
  );
  const [lastQueryLabel, setLastQueryLabel] = useState(latestSearch?.queryLabel || '');

  useEffect(() => {
    if (!latestSearch && stats !== null) {
      setHits([]);
      setStats(null);
      setLastQueryLabel('');
    }
  }, [latestSearch, stats]);

  const corpusItems = useMemo<SearchCorpusItem[]>(() => {
    const items: SearchCorpusItem[] = [];
    (['representacao', 'trajeto'] as DeckId[]).forEach((d) => {
      const deckSlides = getMergedSlides(d, lang);
      deckSlides.forEach((s, idx) => {
        const blockText = s.blocks
          .map((b) => (b.label ? `${b.label}: ${b.text}` : b.text))
          .join('\n');
        const cleanTitle = s.title.replace(/\n/g, ' ');
        items.push({
          id: `slide:${d}:${lang}:${idx}`,
          kind: 'slide',
          deck: d,
          slideIndex: idx,
          badge: `${d === 'representacao' ? 'DOC. 01' : 'DOC. 02'} · ${String(idx + 1).padStart(2, '0')}`,
          title: cleanTitle,
          excerpt: blockText.replace(/\s+/g, ' ').slice(0, 180),
          text: [cleanTitle, blockText, s.footer || '', s.source || ''].filter(Boolean).join('\n'),
        });
      });
    });

    if (includePlates) {
      ATLAS_ENTRIES.forEach((entry) => {
        items.push({
          id: `plate:${entry.id}`,
          kind: 'plate',
          plate: entry,
          badge: `ATLAS · ${entry.year}`,
          title: entry.title,
          excerpt: `${entry.analyticalFunction}. ${entry.juridicalQuestion}`.slice(0, 180),
          text: [
            entry.title,
            entry.creator,
            entry.repositoryOrContext,
            entry.analyticalFunction,
            entry.juridicalQuestion,
            entry.verificationNotes,
          ].join('\n'),
        });
      });
    }

    return items;
  }, [getMergedSlides, includePlates, lang]);

  const runSearch = async (searchText: string, label?: string) => {
    const trimmed = searchText.trim();
    if (!trimmed || searching) return;
    setSearching(true);
    setError(null);
    setLastQueryLabel(label || trimmed);
    try {
      const resp = await fetch('/api/lab/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          topK: 12,
          items: corpusItems.map((i) => ({ id: i.id, text: i.text })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || `Search request failed (${resp.status}).`);
      }

      const byId = new Map(corpusItems.map((c) => [c.id, c]));
      const ranked: SearchHit[] = (Array.isArray(data.results) ? data.results : [])
        .map((r: { id: string; similarity: number }) => {
          const item = byId.get(r.id);
          if (!item) return null;
          return { item, similarity: Number(r.similarity) || 0 };
        })
        .filter((h: SearchHit | null): h is SearchHit => h !== null);

      const indexedCount = Number(data.indexedCount) || corpusItems.length;
      const newlyEmbedded = Number(data.newlyEmbedded) || 0;
      setHits(ranked);
      setStats({ indexedCount, newlyEmbedded });

      onSaveLatestSearch({
        query: trimmed,
        queryLabel: label || trimmed,
        lang,
        searchedAt: new Date().toISOString(),
        indexedCount,
        newlyEmbedded,
        hits: ranked.map(({ item, similarity }) => ({
          id: item.id,
          kind: item.kind,
          deck: item.deck,
          slideIndex: item.slideIndex,
          plateId: item.plate?.id,
          badge: item.badge,
          title: item.title,
          excerpt: item.excerpt,
          similarity,
        })),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const handleFindSimilarToActiveSlide = () => {
    const seed = [
      activeSlide.title.replace(/\n/g, ' '),
      ...activeSlide.blocks.map((b) => `${b.label ? b.label + ': ' : ''}${b.text}`),
    ]
      .join(' ')
      .slice(0, 1000);
    setQuery(activeSlide.title.replace(/\n/g, ' '));
    void runSearch(
      seed,
      `Similar to ${deck === 'representacao' ? 'DOC. 01' : 'DOC. 02'} · Slide ${String(slideIndex + 1).padStart(2, '0')}`
    );
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1c1c1c]/45 dark:text-[#f2efeb]/45"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search slides and archival plates by legal or iconographic concept…"
              className="w-full pl-10 pr-4 py-2.5 min-h-[42px] bg-white/85 dark:bg-[#1a1a1a] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/35 text-sm text-[#1c1c1c] dark:text-[#f2efeb] focus:outline-none focus:border-[#7e2a1f] dark:focus:border-[#e5988b]"
            />
          </div>

          <button
            type="submit"
            disabled={searching || !query.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] bg-[#1c1c1c] dark:bg-[#f2efeb] text-[#f2efeb] dark:text-[#0d0d0d] hover:bg-[#7e2a1f] dark:hover:bg-[#e5988b] disabled:opacity-40 font-mono text-[11px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
          >
            {searching ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Searching…</span>
              </>
            ) : (
              <span>Search</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleFindSimilarToActiveSlide}
            disabled={searching}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[42px] border border-[#1c1c1c]/40 dark:border-[#f2efeb]/45 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] disabled:opacity-40 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Similar to Active Slide</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_QUERIES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setQuery(preset);
                  void runSearch(preset);
                }}
                className="px-2.5 py-1.5 border border-[#1c1c1c]/20 dark:border-[#f2efeb]/20 bg-white/55 dark:bg-[#1a1a1a] hover:border-[#7e2a1f] dark:hover:border-[#e5988b] text-[11px] text-[#1c1c1c]/80 dark:text-[#f2efeb]/85 transition-colors text-left"
              >
                {preset}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={includePlates}
              onChange={(e) => setIncludePlates(e.target.checked)}
              className="accent-[#7e2a1f] dark:accent-[#e5988b]"
            />
            <span>Include Atlas plates ({ATLAS_ENTRIES.length})</span>
          </label>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="p-3.5 border border-[#7e2a1f] dark:border-[#e5988b] bg-[#7e2a1f]/5 dark:bg-[#e5988b]/10 text-xs text-[#7e2a1f] dark:text-[#f3b8ad]"
        >
          {error}
        </div>
      )}

      {stats && !searching && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1c1c1c]/15 dark:border-[#f2efeb]/20 font-mono text-[10px] uppercase tracking-[0.12em] text-[#1c1c1c]/60 dark:text-[#f2efeb]/65">
          <span className="truncate max-w-xl">
            Ranked matches for: <strong className="text-[#1c1c1c] dark:text-[#f2efeb]">{lastQueryLabel}</strong>
          </span>
          <span className="tabular-nums shrink-0">
            {stats.indexedCount} indexed · {stats.newlyEmbedded} newly embedded (gemini-embedding-2)
          </span>
        </div>
      )}

      {hits.length > 0 ? (
        <ol className="divide-y divide-[#1c1c1c]/15 dark:divide-[#f2efeb]/18 border border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 bg-white/60 dark:bg-[#1a1a1a]">
          {hits.map(({ item, similarity }, idx) => {
            const pct = Math.max(0, Math.min(100, Math.round(similarity * 100)));
            return (
              <li
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                    <span className="text-[#1c1c1c]/45 dark:text-[#f2efeb]/45 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[#7e2a1f] dark:text-[#e5988b] font-bold">
                      {item.badge}
                    </span>
                    <span aria-hidden="true" className="text-[#1c1c1c]/25 dark:text-[#f2efeb]/25">
                      ·
                    </span>
                    <span className="tabular-nums text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
                      {pct}% similarity
                    </span>
                  </div>
                  <h3 className="font-serif text-lg font-medium leading-snug text-[#1c1c1c] dark:text-[#f2efeb]">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#1c1c1c]/70 dark:text-[#f2efeb]/75 max-w-3xl">
                    {item.excerpt}…
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.kind === 'slide' && item.deck && typeof item.slideIndex === 'number' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenSlide(item.deck!, item.slideIndex!)}
                        className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-wider transition-colors whitespace-nowrap"
                      >
                        <span>Open in Reader</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onScoreSlide(item.deck!, item.slideIndex!)}
                        className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] border border-[#1c1c1c]/25 dark:border-[#f2efeb]/30 text-[#1c1c1c]/80 dark:text-[#f2efeb]/85 hover:border-[#7e2a1f] dark:hover:border-[#e5988b] hover:text-[#7e2a1f] dark:hover:text-[#e5988b] font-mono text-[10px] uppercase tracking-wider transition-colors whitespace-nowrap"
                      >
                        <Scale className="w-3 h-3" />
                        <span>Score</span>
                      </button>
                    </>
                  ) : item.plate ? (
                    <button
                      type="button"
                      onClick={() => onOpenPlate(item.plate!)}
                      className="inline-flex items-center gap-1 px-3 py-2 min-h-[38px] border border-[#1c1c1c]/35 dark:border-[#f2efeb]/40 text-[#1c1c1c] dark:text-[#f2efeb] hover:bg-[#1c1c1c] hover:text-[#f2efeb] dark:hover:bg-[#f2efeb] dark:hover:text-[#0d0d0d] font-mono text-[10px] uppercase tracking-wider transition-colors whitespace-nowrap"
                    >
                      <Expand className="w-3 h-3" />
                      <span>Inspect Plate</span>
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        !searching && (
          <div className="py-12 text-center border border-dashed border-[#1c1c1c]/25 dark:border-[#f2efeb]/25 space-y-2">
            <Search className="w-6 h-6 mx-auto text-[#1c1c1c]/30 dark:text-[#f2efeb]/35" />
            <p className="font-serif text-lg text-[#1c1c1c]/75 dark:text-[#f2efeb]/80">
              Search conceptually across {corpusItems.length} slides and archival plates
            </p>
            <p className="text-xs text-[#1c1c1c]/55 dark:text-[#f2efeb]/60 max-w-md mx-auto">
              Embeddings are computed via Gemini Embedding 2 and cached server-side across searches.
            </p>
          </div>
        )
      )}
    </div>
  );
}
