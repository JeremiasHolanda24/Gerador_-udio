import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedAi: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedAi;
}

const PROMPT_SYSTEM_INSTRUCTION = `Você é um produtor musical e designer de som especialista que traduz descrições livres em português para parâmetros exatos de um sintetizador multipista em tempo real.

Progressões harmônicas disponíveis (progressionIndex de 0 a 7):
0: Lá Menor Contemplativo (Am9 · Fmaj7 · Cmaj9 · Em7) - emotiva, versátil
1: Fá Maior Sonhador (Fmaj9 · Dm9 · Bbmaj7 · Csus4) - calorosa, aberta, relaxante
2: Dó Lídio Épico (Cmaj7#11 · D/C · Bm7 · Em9) - heroica, brilhante, cinematográfica
3: Ré Dórico Misterioso (Dm9 · G13 · Am7 · Cmaj7) - dramática, tensa, introspectiva
4: Mi Menor Rock & Synth (Em9 · Cmaj7 · G · D/F#) - energética, rock limpo, synthwave
5: Sol Maior Luminoso (Gmaj9 · D/F# · Em7 · Cadd9) - alegre, positiva, folk/pop
6: Si Menor Tenso / Ação (Bm7 · Gmaj7 · Em9 · F#m7) - batalha, chefe, adrenalina, sombria
7: Dó Menor Lo-Fi / Nostálgico (Cm9 · Abmaj7 · Fm9 · G7sus4) - lo-fi, nostálgica, suave

Timbres (synthTimbre): "analog-strings", "fm-bells", "space-organ", "orbital-bass".
Ritmos (rhythmStyle): "rock", "electronic", "lofi", "orchestral".
Acabamento (studioFinish): "clean-studio", "deep-space", "retro-lofi".
Estrutura (arrangementStructure): "crescendo", "steady", "epic-finale".
Densidade (melodyDensity): "minimal", "balanced", "rich".
Padrão de arpejo (arpPatternMode): "ascending", "pendulum", "cosmic-scatter".

Regras:
- Se o pedido excluir um instrumento (ex: "sem bateria", "só piano"), zere os instrumentos excluídos (0).
- Ajuste tempoBpm entre 48 e 140 conforme a energia desejada.
- Ajuste filterCutoff (180 a 4200 Hz) para som mais abafado/quente ou mais brilhante/metálico.
- Retorne um título curto e criativo em português em suggestedTitle e uma lista de 2 a 4 tópicos curtos em appliedSummary explicando as escolhas musicais.`;

interface CachedPromptResult {
  expiresAt: number;
  patch: Record<string, unknown>;
  suggestedTitle: string;
  recommendedMode: "seamless-loop" | "cinematic";
  appliedSummary: string[];
}

const PROMPT_CACHE_TTL_MS = 30 * 60 * 1000;
const PROMPT_CACHE_MAX_ENTRIES = 120;
const promptInterpretationCache = new Map<string, CachedPromptResult>();

function normalizeCacheKey(prompt: string): string {
  return prompt.trim().toLowerCase().replace(/\s+/g, " ");
}

function getCachedInterpretation(
  key: string
): CachedPromptResult | undefined {
  const entry = promptInterpretationCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    promptInterpretationCache.delete(key);
    return undefined;
  }
  return entry;
}

function setCachedInterpretation(key: string, value: CachedPromptResult) {
  if (promptInterpretationCache.size >= PROMPT_CACHE_MAX_ENTRIES) {
    const oldestKey = promptInterpretationCache.keys().next().value;
    if (oldestKey) promptInterpretationCache.delete(oldestKey);
  }
  promptInterpretationCache.set(key, value);
}

function isTransientGeminiError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return (
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("503") ||
    message.includes("UNAVAILABLE") ||
    message.includes("500") ||
    message.includes("DEADLINE_EXCEEDED")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generatePromptArrangementWithRetry(
  ai: GoogleGenAI,
  rawPrompt: string
) {
  const maxRetries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `Pedido musical do usuário: "${rawPrompt}"`,
        config: {
          systemInstruction: PROMPT_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            required: [
              "suggestedTitle",
              "recommendedMode",
              "appliedSummary",
              "tempoBpm",
              "progressionIndex",
              "synthTimbre",
              "arpPatternMode",
              "rhythmStyle",
              "studioFinish",
              "arrangementStructure",
              "melodyDensity",
              "filterCutoff",
              "reverbMix",
              "synthPadMix",
              "subDroneGain",
              "cosmicWindGain",
              "sonarPulseGain",
              "arpeggioGain",
              "guitarGain",
              "acousticGuitarGain",
              "pianoGain",
              "violinGain",
              "bassGain",
              "fluteGain",
              "drumsGain",
            ],
            properties: {
              suggestedTitle: { type: Type.STRING },
              recommendedMode: {
                type: Type.STRING,
                enum: ["seamless-loop", "cinematic"],
              },
              appliedSummary: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tempoBpm: { type: Type.NUMBER },
              progressionIndex: { type: Type.INTEGER },
              synthTimbre: {
                type: Type.STRING,
                enum: [
                  "analog-strings",
                  "fm-bells",
                  "space-organ",
                  "orbital-bass",
                ],
              },
              arpPatternMode: {
                type: Type.STRING,
                enum: ["ascending", "pendulum", "cosmic-scatter"],
              },
              rhythmStyle: {
                type: Type.STRING,
                enum: ["rock", "electronic", "lofi", "orchestral"],
              },
              studioFinish: {
                type: Type.STRING,
                enum: ["clean-studio", "deep-space", "retro-lofi"],
              },
              arrangementStructure: {
                type: Type.STRING,
                enum: ["crescendo", "steady", "epic-finale"],
              },
              melodyDensity: {
                type: Type.STRING,
                enum: ["minimal", "balanced", "rich"],
              },
              filterCutoff: { type: Type.NUMBER },
              reverbMix: { type: Type.NUMBER },
              synthPadMix: { type: Type.NUMBER },
              subDroneGain: { type: Type.NUMBER },
              cosmicWindGain: { type: Type.NUMBER },
              sonarPulseGain: { type: Type.NUMBER },
              arpeggioGain: { type: Type.NUMBER },
              guitarGain: { type: Type.NUMBER },
              acousticGuitarGain: { type: Type.NUMBER },
              pianoGain: { type: Type.NUMBER },
              violinGain: { type: Type.NUMBER },
              bassGain: { type: Type.NUMBER },
              fluteGain: { type: Type.NUMBER },
              drumsGain: { type: Type.NUMBER },
            },
          },
        },
      });
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientGeminiError(err)) {
        const baseMs = attempt === 0 ? 700 : 1800;
        const jitterMs = Math.floor(Math.random() * 250);
        await sleep(baseMs + jitterMs);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "64kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/interpret-prompt", async (req, res) => {
    const rawPrompt =
      typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    const currentSeed = Number.isFinite(Number(req.body?.currentSeed))
      ? Math.max(0, Math.floor(Number(req.body.currentSeed)))
      : 1;

    if (!rawPrompt) {
      res.status(400).json({
        error: "Descreva a música antes de interpretar com a IA.",
        code: "INVALID_INPUT",
      });
      return;
    }

    if (rawPrompt.length > 600) {
      res.status(400).json({
        error:
          "A descrição está muito longa. Tente resumir em até 600 caracteres.",
        code: "PROMPT_TOO_LONG",
      });
      return;
    }

    const cacheKey = normalizeCacheKey(rawPrompt);
    const cached = getCachedInterpretation(cacheKey);
    if (cached) {
      res.json({
        patch: {
          ...cached.patch,
          melodySeed: currentSeed + 1,
        },
        suggestedTitle: cached.suggestedTitle,
        recommendedMode: cached.recommendedMode,
        appliedSummary: cached.appliedSummary,
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "Chave GEMINI_API_KEY não configurada em Settings > Secrets. Você pode gerar sua música na hora clicando em \"Criar Música Agora\" (Motor Local sem limites).",
        code: "MISSING_API_KEY",
      });
      return;
    }

    try {
      const response = await generatePromptArrangementWithRetry(ai, rawPrompt);

      const rawText = response.text?.trim();
      if (!rawText) {
        res.status(502).json({
          error:
            "A IA não retornou uma resposta válida. Tente novamente ou use \"Criar Música Agora\" (Motor Local).",
          code: "EMPTY_RESPONSE",
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const clamp = (v: unknown, min: number, max: number, fb: number) => {
        const n = Number(v);
        return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
      };

      const patch = {
        tempoBpm: Math.round(clamp(parsed.tempoBpm, 48, 140, 82)),
        progressionIndex: Math.round(clamp(parsed.progressionIndex, 0, 7, 0)),
        synthTimbre: parsed.synthTimbre,
        arpPatternMode: parsed.arpPatternMode,
        rhythmStyle: parsed.rhythmStyle,
        studioFinish: parsed.studioFinish,
        arrangementStructure: parsed.arrangementStructure,
        melodyDensity: parsed.melodyDensity,
        filterCutoff: Math.round(clamp(parsed.filterCutoff, 180, 4200, 1400)),
        reverbMix: clamp(parsed.reverbMix, 0, 1, 0.55),
        synthPadMix: clamp(parsed.synthPadMix, 0, 1, 0.6),
        subDroneGain: clamp(parsed.subDroneGain, 0, 1, 0.45),
        cosmicWindGain: clamp(parsed.cosmicWindGain, 0, 1, 0.25),
        sonarPulseGain: clamp(parsed.sonarPulseGain, 0, 1, 0.3),
        arpeggioGain: clamp(parsed.arpeggioGain, 0, 1, 0.48),
        guitarGain: clamp(parsed.guitarGain, 0, 1, 0.4),
        acousticGuitarGain: clamp(parsed.acousticGuitarGain, 0, 1, 0.35),
        pianoGain: clamp(parsed.pianoGain, 0, 1, 0.55),
        violinGain: clamp(parsed.violinGain, 0, 1, 0.4),
        bassGain: clamp(parsed.bassGain, 0, 1, 0.52),
        fluteGain: clamp(parsed.fluteGain, 0, 1, 0.3),
        drumsGain: clamp(parsed.drumsGain, 0, 1, 0.5),
        melodySeed: currentSeed + 1,
        soloedInstruments: [],
        mutedInstruments: [],
      };

      const suggestedTitle =
        typeof parsed.suggestedTitle === "string" &&
        parsed.suggestedTitle.trim()
          ? parsed.suggestedTitle.trim().slice(0, 60)
          : "Criação Musical com IA";
      const recommendedMode =
        parsed.recommendedMode === "cinematic" ? "cinematic" : "seamless-loop";
      const appliedSummary = Array.isArray(parsed.appliedSummary)
        ? parsed.appliedSummary
            .filter(
              (s): s is string => typeof s === "string" && s.trim().length > 0
            )
            .slice(0, 5)
        : ["Arranjo personalizado pela IA"];

      setCachedInterpretation(cacheKey, {
        expiresAt: Date.now() + PROMPT_CACHE_TTL_MS,
        patch,
        suggestedTitle,
        recommendedMode,
        appliedSummary,
      });

      res.json({
        patch,
        suggestedTitle,
        recommendedMode,
        appliedSummary,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erro ao consultar o modelo de IA.";
      const status =
        message.includes("429") || message.includes("RESOURCE_EXHAUSTED")
          ? 429
          : message.includes("403") ||
              message.includes("400") ||
              message.includes("API_KEY")
            ? 403
            : 502;
      res.status(status).json({
        error:
          status === 429
            ? "O acesso à IA excedeu o limite temporário de requisições ou cota da chave (verifique Settings > Secrets). Você ainda pode criar músicas sem limite agora clicando em \"Criar Música Agora\"."
            : status === 403
              ? "Chave de API inválida ou sem permissão em Settings > Secrets. Você ainda pode criar músicas sem limite agora usando o Motor Local."
              : `Não foi possível interpretar com a IA (${message}). Você pode criar sua música normalmente usando o Motor Local.`,
        code: status === 429 ? "QUOTA_EXCEEDED" : "GEMINI_ERROR",
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Music Studio server listening on http://0.0.0.0:${port}`);
  });
}

createServer();
