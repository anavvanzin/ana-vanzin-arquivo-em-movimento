import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ALLOWED_ASPECT_RATIOS = new Set([
  '1:1',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '1:4',
  '4:1',
]);

const ALLOWED_IMAGE_SIZES = new Set(['1K', '2K', '4K']);

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface GroundingSource {
  title: string;
  uri: string;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  query: string,
  lang: string,
  context?: string
) {
  const maxAttempts = 2;
  let lastErr: unknown;

  const langLabel =
    lang === 'en'
      ? 'English'
      : lang === 'fr'
      ? 'French'
      : lang === 'it'
      ? 'Italian'
      : lang === 'nl'
      ? 'Dutch'
      : 'Portuguese (pt-BR)';

  const systemInstruction = [
    'You are a rigorous archival, iconographic, and legal-history research assistant supporting the doctoral dossier ICONOCRACIA (PPGD/UFSC).',
    `Respond in ${langLabel}.`,
    'Separate verified documentary data (repositories, shelfmarks/cotas, dates, official editions, digital facsimiles, legislation) from interpretive commentary.',
    'Keep the response concise (3 to 5 short paragraphs or structured bullet points) with precise institutional attributions.',
  ].join(' ');

  const fullPrompt = context
    ? `Contexto do dossiê: ${context}\n\nConsulta documental: ${query}`
    : query;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fullPrompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });
      return response;
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      if (attempt < maxAttempts && (status === 503 || status === 500)) {
        await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function stripDataUrlPrefix(rawBase64: string): { data: string; detectedMime?: string } {
  const trimmed = rawBase64.trim();
  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { detectedMime: match[1], data: match[2].trim() };
  }
  return { data: trimmed };
}

function getV1BetaClient(timeoutMs?: number): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      ...(timeoutMs ? { timeout: timeoutMs } : {}),
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function hashTextSig(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${text.length}:${(h >>> 0).toString(16)}`;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

const embeddingCache = new Map<string, { sig: string; vec: number[] }>();

function formatGeminiError(err: unknown, fallbackMessage: string): { status: number; error: string } {
  const rawStatus = (err as { status?: number })?.status;
  const status = typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  const rawMsg = err instanceof Error ? err.message : String(err);

  if (
    status === 403 ||
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('GEMINI_API_KEY environment variable is not configured')
  ) {
    return {
      status: status === 500 ? 403 : status,
      error: 'Unable to authenticate with Gemini. Please verify your API key in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'Rate limit or quota reached (429). Please wait or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  return {
    status,
    error: rawMsg || fallbackMessage,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '18mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/research/grounding', async (req, res) => {
    try {
      const { query, lang = 'pt', context = '' } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Informe uma consulta documental válida.' });
        return;
      }

      const ai = getGenAIClient();
      const response = await generateWithRetry(ai, query.trim(), String(lang), String(context));

      const synthesis = response.text ?? '';
      const groundingMetadata = response.candidates?.[0]?.groundingMetadata;
      const rawChunks = groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: GroundingSource[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk.web?.uri;
        const title = chunk.web?.title;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({
            uri,
            title: title || uri,
          });
        }
      }

      const searchQueries = groundingMetadata?.webSearchQueries ?? [];

      res.json({
        synthesis,
        sources,
        searchQueries,
      });
    } catch (err: unknown) {
      console.error('Research grounding error:', err);
      const status = (err as { status?: number })?.status || 500;
      const rawMsg = err instanceof Error ? err.message : String(err);

      if (
        status === 403 ||
        status === 400 ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('PERMISSION_DENIED')
      ) {
        res.status(status).json({
          error:
            'Não foi possível autenticar a consulta Gemini. Verifique a chave configurada em Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Limite de requisições atingido (429). Aguarde alguns instantes ou selecione uma chave com faturamento ativo em Settings > Secrets.',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: rawMsg || 'Falha ao consultar a pesquisa documental fundamentada.',
      });
    }
  });

  // Server-side Image Creation & Editing Atelier using gemini-nano-banana-2.1
  app.post('/api/atelier/image', async (req, res) => {
    try {
      const {
        prompt,
        base64Image,
        mimeType,
        aspectRatio = '4:3',
        imageSize = '1K',
        useWebGrounding = false,
      } = req.body || {};

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({
          error: 'Descreva a prancha iconográfica a criar ou a instrução de edição.',
        });
        return;
      }

      const safeAspect = ALLOWED_ASPECT_RATIOS.has(String(aspectRatio))
        ? String(aspectRatio)
        : '4:3';
      const safeSize = ALLOWED_IMAGE_SIZES.has(String(imageSize))
        ? (String(imageSize) as '1K' | '2K' | '4K')
        : '1K';

      const parts: Array<
        { text: string } | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (typeof base64Image === 'string' && base64Image.trim().length > 0) {
        const { data, detectedMime } = stripDataUrlPrefix(base64Image);
        const resolvedMime =
          typeof mimeType === 'string' && mimeType.startsWith('image/')
            ? mimeType
            : detectedMime || 'image/png';
        parts.push({
          inlineData: {
            data,
            mimeType: resolvedMime,
          },
        });
      }

      parts.push({ text: prompt.trim().slice(0, 2000) });

      const ai = getGenAIClient();

      let lastErr: unknown;
      let response;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: 'gemini-nano-banana-2.1',
            contents: { parts },
            config: {
              imageConfig: {
                aspectRatio: safeAspect,
                imageSize: safeSize,
              },
              ...(useWebGrounding
                ? {
                    tools: [
                      {
                        googleSearch: {
                          searchTypes: {
                            webSearch: {},
                            imageSearch: {},
                          },
                        },
                      },
                    ],
                  }
                : {}),
            },
          });
          break;
        } catch (err: unknown) {
          lastErr = err;
          const status = (err as { status?: number })?.status;
          if (attempt < 2 && (status === 500 || status === 503)) {
            await new Promise((r) => setTimeout(r, 800));
            continue;
          }
          throw err;
        }
      }

      if (!response) {
        throw lastErr || new Error('Sem resposta do modelo de imagem.');
      }

      let imageUrl: string | null = null;
      let outputMimeType = 'image/png';
      const textNotes: string[] = [];

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data && !imageUrl) {
          outputMimeType = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${outputMimeType};base64,${part.inlineData.data}`;
        } else if (part.text) {
          textNotes.push(part.text);
        }
      }

      if (!imageUrl) {
        res.status(422).json({
          error:
            textNotes.join(' ').trim() ||
            'O modelo não retornou uma prancha visual para esta instrução. Ajuste a descrição e tente novamente.',
        });
        return;
      }

      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: GroundingSource[] = [];
      const seen = new Set<string>();
      for (const chunk of groundingChunks) {
        const uri = chunk.web?.uri;
        if (uri && !seen.has(uri)) {
          seen.add(uri);
          sources.push({ uri, title: chunk.web?.title || uri });
        }
      }

      res.json({
        imageUrl,
        mimeType: outputMimeType,
        notes: textNotes.join('\n').trim(),
        aspectRatio: safeAspect,
        imageSize: safeSize,
        sources,
      });
    } catch (err: unknown) {
      console.error('Image atelier error:', err);
      const status = (err as { status?: number })?.status || 500;
      const rawMsg = err instanceof Error ? err.message : String(err);

      if (
        status === 403 ||
        status === 400 ||
        rawMsg.includes('API_KEY_INVALID') ||
        rawMsg.includes('PERMISSION_DENIED')
      ) {
        res.status(status).json({
          error:
            'Verifique a chave de API selecionada no painel Settings > Secrets para gerar ou editar pranchas em alta resolução.',
        });
        return;
      }

      if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error:
            'Cota de geração de imagens atingida (429). Verifique ou atualize sua chave com faturamento ativo em Settings > Secrets.',
        });
        return;
      }

      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: rawMsg || 'Falha ao processar a prancha iconográfica no servidor.',
      });
    }
  });

  // LAB 1: Editable Layered SVG Diagrams via Nano Banana 3 (v1beta, svg_layering)
  app.post('/api/lab/svg-layer', async (req, res) => {
    try {
      const { prompt, aspectRatio = '16:9' } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Provide a diagram prompt to generate editable SVG layers.' });
        return;
      }
      const safeAspect = ALLOWED_ASPECT_RATIOS.has(String(aspectRatio))
        ? String(aspectRatio)
        : '16:9';

      const imageBetaAi = getV1BetaClient(300_000);
      const interaction = await imageBetaAi.interactions.create({
        model: 'gemini-nano-banana-3',
        input: prompt.trim().slice(0, 2500),
        generation_config: {
          image_config: { task: 'svg_layering' },
          thinking_level: 'medium',
        },
        response_format: {
          type: 'image',
          aspect_ratio: safeAspect,
        },
        store: false,
      });

      let svgMarkup = '';
      let previewUrl = '';
      const notes: string[] = [];

      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'image' && block.data) {
              const mime = block.mime_type || 'image/png';
              if (mime === 'image/svg+xml' && !svgMarkup) {
                svgMarkup = Buffer.from(block.data, 'base64').toString('utf-8');
              } else if (!previewUrl) {
                previewUrl = `data:${mime};base64,${block.data}`;
              }
            } else if (block.type === 'text' && block.text) {
              notes.push(block.text);
            }
          }
        }
      }

      if (!svgMarkup && interaction.output_image?.data && interaction.output_image.mime_type === 'image/svg+xml') {
        svgMarkup = Buffer.from(interaction.output_image.data, 'base64').toString('utf-8');
      }

      if (!svgMarkup) {
        res.status(422).json({
          error:
            notes.join(' ').trim() ||
            'Nano Banana 3 did not return an image/svg+xml layer payload for this prompt.',
          previewUrl: previewUrl || null,
        });
        return;
      }

      res.json({
        svg: svgMarkup,
        previewUrl: previewUrl || null,
        notes: notes.join('\n').trim(),
        aspectRatio: safeAspect,
      });
    } catch (err: unknown) {
      console.error('Lab SVG layering error:', err);
      const formatted = formatGeminiError(err, 'Failed to generate layered SVG diagram.');
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // LAB 2: Slide Rigor & Sourcing Rubric via Gemini Decision 2 (v1beta, Decisions API)
  app.post('/api/lab/score', async (req, res) => {
    try {
      const { slide, deck, lang = 'pt', slideIndex = 0, plateImageBase64, plateMimeType } = req.body || {};
      if (!slide || typeof slide !== 'object') {
        res.status(400).json({ error: 'Provide a slide payload to evaluate.' });
        return;
      }

      const payload = JSON.stringify({
        deck: String(deck || 'representacao'),
        lang: String(lang),
        slideNumber: Number(slideIndex) + 1,
        title: String(slide.title || ''),
        blocks: Array.isArray(slide.blocks) ? slide.blocks : [],
        footer: String(slide.footer || ''),
        source: String(slide.source || ''),
      });

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; data: string; mime_type: string; resolution: 'low' }
      > = [
        {
          type: 'text',
          text: `Doctoral legal-history & iconography slide to audit:\n${payload}`,
        },
      ];

      if (typeof plateImageBase64 === 'string' && plateImageBase64.trim()) {
        const { data, detectedMime } = stripDataUrlPrefix(plateImageBase64);
        const resolvedMime =
          typeof plateMimeType === 'string' && plateMimeType.startsWith('image/')
            ? plateMimeType
            : detectedMime || 'image/jpeg';
        inputBlocks.push({
          type: 'image',
          data,
          mime_type: resolvedMime,
          resolution: 'low',
        });
      }

      const decisionsAi = getV1BetaClient();
      const result = await decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: inputBlocks,
        questions: {
          source_attributed: {
            type: 'noul',
            instructions:
              'Does this slide explicitly cite a primary legal norm, archival shelfmark, edition, or scholarly reference?',
            criteria: {
              true_description: 'Contains at least one concrete citation, decree, article, repository, author+year, or URL.',
              false_description: 'States claims with no identifiable primary or secondary citation.',
            },
          },
          overclaim_risk: {
            type: 'noul',
            instructions:
              'Does the slide state a causal claim, purchase route, or direct legal effect that goes beyond documented evidence without hedging?',
            criteria: {
              true_description: 'Presents an unverified attribution, assumed acquisition route, or unproven compensation theory as settled fact.',
              false_description: 'Carefully hedges hypotheses, flags pending locators, or keeps claims strictly tied to cited sources.',
            },
          },
          analytical_function: {
            type: 'choice',
            instructions:
              'Which iconocratic analytical function is most central to this slide?',
            criteria: {
              representation: 'Personifying the State, Republic, Constitution, or polity through allegory or emblem.',
              legitimation: 'Lending dignity, civic acceptance, or moral authority to a political order.',
              authentication: 'Legal criteria, seals, coinage weight/authority, or penal provisions verifying genuine objects/acts.',
              justification: 'Doctrinal, constitutional, or methodological reasoning defending the order or thesis.',
              other: 'Cover, bibliography, methodological meta-reflection, or closing slide.',
            },
          },
          evidentiary_readiness: {
            type: 'score',
            instructions:
              'Rate the evidentiary readiness of this slide for a peer-reviewed doctoral colloquium.',
            criteria: [
              'Draft placeholder: conceptual outline only, no verifiable source.',
              'Needs citations: clear claim, but primary or secondary references are missing.',
              'Provisional: references noted, but locators, editions, or distinctions remain pending.',
              'Solid working slide: clear framing with cited sources and explicit documentary limits.',
              'Publication-ready: verified primary source citation, hedged interpretation, and crisp legal-visual distinction.',
            ],
          },
          visual_legal_link: {
            type: 'score',
            instructions:
              'How clearly does this slide articulate the distinction between visual representation and legal authority?',
            criteria: [
              'Unclear or unrelated: visual and legal dimensions are not connected.',
              'Implicit only: juxtaposition is present, without analytical framing.',
              'Partial distinction: mentions both domains with limited methodological precision.',
              'Rigorous distinction: explicitly separates visual form from legal competence or validity.',
            ],
          },
        },
      });

      if (!result.answers) {
        res.status(422).json({
          error: 'Decision evaluation returned no answers.',
          promptFeedback: result.prompt_feedback ?? null,
        });
        return;
      }

      res.json({
        answers: result.answers,
        usage: result.usage ?? null,
      });
    } catch (err: unknown) {
      console.error('Lab Decisions API error:', err);
      const formatted = formatGeminiError(err, 'Failed to evaluate slide rigor rubric.');
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // LAB 3: Semantic Search & Similarity Matching via gemini-embedding-2
  app.post('/api/lab/search', async (req, res) => {
    try {
      const { query, items = [], topK = 10 } = req.body || {};
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Enter a search concept or select a seed item.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'No archive items supplied to search.' });
        return;
      }

      const ai = getGenAIClient();
      const normalizedQuery = query.trim().slice(0, 1200);

      // Embed query
      const queryRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [normalizedQuery],
      });
      const queryVec = queryRes.embeddings?.[0]?.values;
      if (!queryVec || queryVec.length === 0) {
        res.status(502).json({ error: 'Embedding model returned an empty query vector.' });
        return;
      }

      // Partition items into cached vs uncached
      const uncached: Array<{ id: string; text: string; sig: string }> = [];
      const vectorsById = new Map<string, number[]>();

      for (const item of items.slice(0, 80)) {
        const id = String(item?.id || '');
        const text = String(item?.text || '').trim().slice(0, 2000);
        if (!id || !text) continue;
        const sig = hashTextSig(text);
        const cached = embeddingCache.get(id);
        if (cached && cached.sig === sig) {
          vectorsById.set(id, cached.vec);
        } else {
          uncached.push({ id, text, sig });
        }
      }

      // Embed uncached items in small batches
      const BATCH_SIZE = 16;
      for (let i = 0; i < uncached.length; i += BATCH_SIZE) {
        const batch = uncached.slice(i, i + BATCH_SIZE);
        const batchRes = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: batch.map((b) => b.text),
        });
        const embeds = batchRes.embeddings ?? [];
        batch.forEach((b, idx) => {
          const vec = embeds[idx]?.values;
          if (vec && vec.length > 0) {
            embeddingCache.set(b.id, { sig: b.sig, vec });
            vectorsById.set(b.id, vec);
          }
        });
      }

      const ranked = items
        .map((item: { id?: string }) => {
          const id = String(item?.id || '');
          const vec = vectorsById.get(id);
          if (!vec) return null;
          return {
            id,
            similarity: cosineSimilarity(queryVec, vec),
          };
        })
        .filter((r): r is { id: string; similarity: number } => r !== null)
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, Math.max(1, Math.min(30, Number(topK) || 10)));

      res.json({
        results: ranked,
        indexedCount: vectorsById.size,
        newlyEmbedded: uncached.length,
      });
    } catch (err: unknown) {
      console.error('Lab semantic search error:', err);
      const formatted = formatGeminiError(err, 'Failed to compute semantic embeddings.');
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // LAB 4: Genie 4 Interactive World Session & Ephemeral Token (v1beta)
  app.post('/api/lab/genie/session', async (_req, res) => {
    try {
      const genieBetaAi = getV1BetaClient();
      const interaction = await genieBetaAi.interactions.create({
        model: 'models/genie-4',
        api_version: 'v1beta',
      });
      if (!interaction.id) {
        throw new Error('Genie 4 did not return an interaction ID.');
      }
      const tokenResp = await genieBetaAi.interactions.authTokens.create(
        interaction.id,
        { api_version: 'v1beta' }
      );
      if (!tokenResp.auth_token) {
        throw new Error('Genie 4 did not return an ephemeral auth token.');
      }
      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err: unknown) {
      console.error('Lab Genie 4 session error:', err);
      const formatted = formatGeminiError(err, 'Failed to initialize Genie 4 live session.');
      res.status(formatted.status).json({ error: formatted.error });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
