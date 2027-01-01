import { useCallback, useEffect, useState } from 'react';
import { DeckId, LangCode } from '../types';

export interface SvgDraftRecord {
  slideKey: string;
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  prompt: string;
  originalSvg: string;
  editedSvg: string;
  previewUrl: string | null;
  attachedToSlide: boolean;
  updatedAt: string;
}

export interface DecisionNoulAnswer {
  type: 'noul';
  noul: number;
  confidence: number;
}

export interface DecisionChoiceAnswer {
  type: 'choice';
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface DecisionScoreAnswer {
  type: 'score';
  score: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface RubricSnapshot {
  id: string;
  slideKey: string;
  deck: DeckId;
  lang: LangCode;
  slideIndex: number;
  slideTitle: string;
  evaluatedAt: string;
  answers: {
    source_attributed?: DecisionNoulAnswer;
    overclaim_risk?: DecisionNoulAnswer;
    analytical_function?: DecisionChoiceAnswer;
    evidentiary_readiness?: DecisionScoreAnswer;
    visual_legal_link?: DecisionScoreAnswer;
  };
}

export interface SemanticSearchHitItem {
  id: string;
  kind: 'slide' | 'plate';
  deck?: DeckId;
  slideIndex?: number;
  plateId?: string;
  badge: string;
  title: string;
  excerpt: string;
  similarity: number;
}

export interface SemanticSearchSnapshot {
  query: string;
  queryLabel: string;
  lang: LangCode;
  searchedAt: string;
  indexedCount: number;
  newlyEmbedded: number;
  hits: SemanticSearchHitItem[];
}

interface LabDraftState {
  svgDrafts: Record<string, SvgDraftRecord>;
  rubricHistory: RubricSnapshot[];
  latestSearch: SemanticSearchSnapshot | null;
}

const STORAGE_KEY = 'iconocracia-lab-drafts-v1';

const EMPTY_STATE: LabDraftState = {
  svgDrafts: {},
  rubricHistory: [],
  latestSearch: null,
};

export function makeSlideKey(deck: DeckId, lang: LangCode, slideIndex: number): string {
  return `${deck}:${lang}:${slideIndex}`;
}

function loadDraftState(): LabDraftState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<LabDraftState>;
    return {
      svgDrafts: parsed.svgDrafts && typeof parsed.svgDrafts === 'object' ? parsed.svgDrafts : {},
      rubricHistory: Array.isArray(parsed.rubricHistory) ? parsed.rubricHistory : [],
      latestSearch:
        parsed.latestSearch && typeof parsed.latestSearch === 'object' && Array.isArray(parsed.latestSearch.hits)
          ? parsed.latestSearch
          : null,
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function useLabDraftStore() {
  const [state, setState] = useState<LabDraftState>(() => loadDraftState());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [state]);

  const saveSvgDraft = useCallback((record: SvgDraftRecord) => {
    setState((prev) => ({
      ...prev,
      svgDrafts: {
        ...prev.svgDrafts,
        [record.slideKey]: record,
      },
    }));
  }, []);

  const setDraftAttached = useCallback((slideKey: string, attached: boolean) => {
    setState((prev) => {
      const existing = prev.svgDrafts[slideKey];
      if (!existing) return prev;
      return {
        ...prev,
        svgDrafts: {
          ...prev.svgDrafts,
          [slideKey]: {
            ...existing,
            attachedToSlide: attached,
            updatedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const removeSvgDraft = useCallback((slideKey: string) => {
    setState((prev) => {
      const next = { ...prev.svgDrafts };
      delete next[slideKey];
      return { ...prev, svgDrafts: next };
    });
  }, []);

  const addRubricSnapshot = useCallback((snapshot: RubricSnapshot) => {
    setState((prev) => ({
      ...prev,
      rubricHistory: [snapshot, ...prev.rubricHistory].slice(0, 30),
    }));
  }, []);

  const removeRubricSnapshot = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      rubricHistory: prev.rubricHistory.filter((item) => item.id !== id),
    }));
  }, []);

  const saveLatestSearch = useCallback((snapshot: SemanticSearchSnapshot) => {
    setState((prev) => ({
      ...prev,
      latestSearch: snapshot,
    }));
  }, []);

  const resetAllDrafts = useCallback(() => {
    setState(EMPTY_STATE);
  }, []);

  const getAttachedSvgDraft = useCallback(
    (deck: DeckId, lang: LangCode, slideIndex: number): SvgDraftRecord | null => {
      const rec = state.svgDrafts[makeSlideKey(deck, lang, slideIndex)];
      return rec && rec.attachedToSlide ? rec : null;
    },
    [state.svgDrafts]
  );

  const getSvgDraft = useCallback(
    (deck: DeckId, lang: LangCode, slideIndex: number): SvgDraftRecord | null => {
      return state.svgDrafts[makeSlideKey(deck, lang, slideIndex)] || null;
    },
    [state.svgDrafts]
  );

  return {
    svgDrafts: state.svgDrafts,
    rubricHistory: state.rubricHistory,
    latestSearch: state.latestSearch,
    totalDraftCount:
      Object.keys(state.svgDrafts).length +
      state.rubricHistory.length +
      (state.latestSearch && state.latestSearch.hits.length > 0 ? 1 : 0),
    saveSvgDraft,
    setDraftAttached,
    removeSvgDraft,
    addRubricSnapshot,
    removeRubricSnapshot,
    saveLatestSearch,
    resetAllDrafts,
    getAttachedSvgDraft,
    getSvgDraft,
  };
}
