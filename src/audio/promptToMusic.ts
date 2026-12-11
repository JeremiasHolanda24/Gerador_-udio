import {
  ArrangementStructure,
  RhythmStyle,
  StudioFinish,
  SynthParams,
  SynthTimbreId,
} from "../types/solaris";

export interface PromptInterpretation {
  patch: Partial<SynthParams>;
  suggestedTitle: string;
  appliedSummary: string[];
  recommendedMode: "seamless-loop" | "cinematic";
}

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function hasAny(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => text.includes(kw));
}

export function interpretMusicPrompt(
  rawPrompt: string,
  currentSeed: number
): PromptInterpretation {
  const text = normalizeText(rawPrompt.trim());

  const isFrenetic = hasAny(text, [
    "frenetic",
    "frenesi",
    "frenetico",
    "frenetica",
    "rapid",
    "veloz",
    "acelerad",
    "agitad",
    "louc",
    "caotic",
    "boss",
    "batalha",
    "corrida",
    "adrenalina",
    "alucinant",
    "intensa",
    "intenso",
  ]);
  const isUpbeat = hasAny(text, [
    "animad",
    "alegre",
    "empolgant",
    "vibrant",
    "feliz",
    "energia",
    "energet",
    "festiv",
    "upbeat",
    "happy",
    "epic",
    "epica",
    "epico",
    "grandios",
  ]);
  const isCalm = hasAny(text, [
    "calm",
    "lent",
    "suave",
    "relax",
    "paz",
    "tranquil",
    "dormir",
    "medit",
    "silenci",
    "ambiente",
    "ambient",
    "flutuant",
    "leve",
    "chill",
  ]);
  const isSadOrDark = hasAny(text, [
    "triste",
    "melancol",
    "sombri",
    "escur",
    "nostalg",
    "solitar",
    "dramatic",
    "misteri",
    "suspense",
    "tens",
  ]);
  const isMetallic = hasAny(text, [
    "metalic",
    "sino",
    "cristal",
    "aço",
    "aco",
    "ferro",
    "robot",
    "maquina",
    "industrial",
    "cyber",
    "futurist",
    "laser",
    "brilhant",
    "agud",
  ]);
  const isElectronic = hasAny(text, [
    "eletronic",
    "synthwave",
    "synth",
    "cyber",
    "neon",
    "danc",
    "disco",
    "futurist",
    "techno",
    "electro",
  ]);
  const isLofi = hasAny(text, [
    "lofi",
    "lo-fi",
    "vinil",
    "fita",
    "cassete",
    "retro",
    "chill",
  ]);
  const isOrchestral = hasAny(text, [
    "orquestr",
    "sinfonic",
    "epic",
    "epica",
    "epico",
    "cinematograf",
    "timpano",
    "aventura",
    "trilha",
  ]);
  const isHeavyRock =
    hasAny(text, ["rock", "pesad", "guitarra", "punk", "hard"]) ||
    /\bmetal\b/.test(text);
  const isSpacey = hasAny(text, [
    "espac",
    "cosmic",
    "galax",
    "nebul",
    "orbital",
    "estrel",
    "universo",
    "vento",
    "sonar",
    "etere",
  ]);
  const wantsCleanStudio = hasAny(text, [
    "limp",
    "estudio",
    "nitid",
    "cristalin",
    "puro",
    "claro",
  ]);
  const wantsSteadyStructure = hasAny(text, [
    "constante",
    "sem parar",
    "energia cheia",
    "direto",
    "do comeco ao fim",
    "do inicio ao fim",
    "mesmo ritmo",
    "batalha",
    "corrida",
  ]);
  const wantsEpicFinale = hasAny(text, [
    "final epico",
    "climax",
    "explos",
    "grandioso final",
    "crescendo final",
    "apoteose",
    "heroic",
  ]);
  const wantsCrescendo = hasAny(text, [
    "crescent",
    "aos poucos",
    "comeca devagar",
    "gradual",
  ]);

  // Base defaults tailored to prompt direction
  let tempoBpm = 76;
  let progressionIndex = 0; // Am9 contemplative
  let synthTimbre: SynthTimbreId = "analog-strings";
  let arpPatternMode: SynthParams["arpPatternMode"] = "pendulum";
  let rhythmStyle: RhythmStyle = "rock";
  let studioFinish: StudioFinish = "clean-studio";
  let arrangementStructure: ArrangementStructure = "crescendo";
  let filterCutoff = 1400;
  let reverbMix = 0.58;
  let synthPadMix = 0.65;
  let subDroneGain = 0.5;
  let cosmicWindGain = 0.4;
  let sonarPulseGain = 0.38;
  let arpeggioGain = 0.48;
  let guitarGain = 0.48;
  let acousticGuitarGain = 0.35;
  let pianoGain = 0.5;
  let violinGain = 0.42;
  let bassGain = 0.52;
  let fluteGain = 0.34;
  let drumsGain = 0.5;
  let recommendedMode: "seamless-loop" | "cinematic" = "seamless-loop";

  const summary: string[] = [];

  if (isSadOrDark) {
    progressionIndex = 3; // Dm9 Dorian moody
    tempoBpm = 64;
    filterCutoff = 920;
    reverbMix = 0.76;
    violinGain = 0.72;
    pianoGain = 0.66;
    bassGain = 0.58;
    fluteGain = 0.48;
    subDroneGain = 0.68;
    synthTimbre = "orbital-bass";
    studioFinish = "deep-space";
    summary.push("Harmonia dramática e profunda");
  }

  if (isCalm && !isFrenetic) {
    progressionIndex = isSadOrDark ? 3 : 1; // Fmaj9 warm/suspended
    tempoBpm = 58;
    filterCutoff = 880;
    reverbMix = 0.8;
    drumsGain = 0.14;
    guitarGain = 0.14;
    acousticGuitarGain = 0.68;
    pianoGain = 0.7;
    violinGain = 0.56;
    fluteGain = 0.62;
    bassGain = 0.38;
    cosmicWindGain = 0.58;
    rhythmStyle = isLofi ? "lofi" : "orchestral";
    studioFinish = isLofi ? "retro-lofi" : "deep-space";
    arpPatternMode = "cosmic-scatter";
    summary.push("Andamento bem calmo e suave");
  }

  if (isUpbeat) {
    progressionIndex = 2; // C Lydian bright & heroic
    tempoBpm = Math.max(tempoBpm, 96);
    filterCutoff = Math.max(filterCutoff, 2450);
    reverbMix = 0.5;
    pianoGain = 0.64;
    drumsGain = 0.72;
    guitarGain = 0.68;
    bassGain = 0.66;
    arpeggioGain = 0.66;
    arpPatternMode = "ascending";
    recommendedMode = "cinematic";
    summary.push("Clima animado e brilhante");
  }

  if (isMetallic) {
    synthTimbre = "fm-bells";
    filterCutoff = Math.max(filterCutoff, 3300);
    sonarPulseGain = 0.76;
    arpeggioGain = Math.max(arpeggioGain, 0.74);
    reverbMix = isFrenetic ? 0.46 : 0.66;
    rhythmStyle = isHeavyRock ? "rock" : "electronic";
    summary.push("Timbre metálico cristalino (Sinos FM + Sonar)");
  }

  if (isElectronic) {
    rhythmStyle = "electronic";
    bassGain = Math.max(bassGain, 0.74);
    arpeggioGain = Math.max(arpeggioGain, 0.72);
    drumsGain = Math.max(drumsGain, 0.74);
    tempoBpm = Math.max(tempoBpm, 108);
    if (!isMetallic) synthTimbre = "analog-strings";
    summary.push("Batida Eletrônica / Synthwave 4x4");
  }

  if (isLofi) {
    rhythmStyle = "lofi";
    studioFinish = "retro-lofi";
    tempoBpm = Math.min(tempoBpm, 74);
    pianoGain = Math.max(pianoGain, 0.68);
    acousticGuitarGain = Math.max(acousticGuitarGain, 0.54);
    bassGain = Math.max(bassGain, 0.56);
    guitarGain = Math.min(guitarGain, 0.25);
    summary.push("Ritmo Lo-Fi com textura retrô de fita");
  }

  if (isOrchestral && !isHeavyRock && !isElectronic) {
    rhythmStyle = "orchestral";
    violinGain = Math.max(violinGain, 0.78);
    fluteGain = Math.max(fluteGain, 0.62);
    pianoGain = Math.max(pianoGain, 0.68);
    drumsGain = Math.max(drumsGain, 0.62);
    recommendedMode = "cinematic";
    summary.push("Arranjo orquestral com tímpanos, violino e flauta");
  }

  if (isFrenetic) {
    tempoBpm = isUpbeat ? 128 : 122;
    progressionIndex = isSadOrDark ? 0 : 2;
    filterCutoff = Math.max(filterCutoff, 3200);
    reverbMix = 0.36;
    arpeggioGain = 0.86;
    arpPatternMode = "cosmic-scatter";
    drumsGain = 0.88;
    bassGain = Math.max(bassGain, 0.76);
    guitarGain = Math.max(guitarGain, 0.78);
    acousticGuitarGain = 0.1;
    violinGain = isMetallic ? 0.28 : 0.48;
    recommendedMode = "cinematic";
    summary.push(`Ritmo frenético (${tempoBpm} BPM) com arpejos intensos`);
  }

  if (isHeavyRock) {
    rhythmStyle = "rock";
    guitarGain = 0.84;
    bassGain = Math.max(bassGain, 0.76);
    drumsGain = Math.max(drumsGain, 0.84);
    subDroneGain = Math.max(subDroneGain, 0.66);
    filterCutoff = Math.max(filterCutoff, 2400);
    if (!isMetallic) {
      synthTimbre = "space-organ";
    }
    summary.push("Guitarra limpa estilo rock, baixo e bateria marcante");
  }

  if (isSpacey) {
    cosmicWindGain = Math.max(cosmicWindGain, 0.74);
    sonarPulseGain = Math.max(sonarPulseGain, 0.68);
    reverbMix = Math.max(reverbMix, 0.74);
    synthPadMix = Math.max(synthPadMix, 0.78);
    fluteGain = Math.max(fluteGain, 0.48);
    if (!isLofi) studioFinish = "deep-space";
    summary.push("Ambiência espacial profunda com vento solar");
  }

  if (wantsCleanStudio) {
    studioFinish = "clean-studio";
    summary.push("Acabamento Estúdio Limpo");
  }

  // Handle explicit instrument inclusions / exclusions ("sem bateria", "sem baixo", "só piano", etc.)
  const noDrums = hasAny(text, ["sem bateria", "sem batida", "sem percuss"]);
  const noGuitar = hasAny(text, ["sem guitarra", "sem rock"]);
  const noViolin = hasAny(text, ["sem violino"]);
  const noPiano = hasAny(text, ["sem piano"]);
  const noAcoustic = hasAny(text, ["sem violao"]);
  const noBass = hasAny(text, ["sem baixo", "sem grave"]);
  const noFlute = hasAny(text, ["sem flauta"]);

  if (hasAny(text, ["bateria", "batida", "percuss"]) && !noDrums) {
    drumsGain = Math.max(drumsGain, 0.82);
    summary.push("Bateria reforçada");
  }
  if (hasAny(text, ["guitarra"]) && !noGuitar) {
    guitarGain = Math.max(guitarGain, 0.82);
    summary.push("Guitarra em destaque");
  }
  if (hasAny(text, ["baixo", "groove"]) && !noBass) {
    bassGain = Math.max(bassGain, 0.82);
    summary.push("Baixo elétrico em destaque");
  }
  if (hasAny(text, ["flauta", "sopro"]) && !noFlute) {
    fluteGain = Math.max(fluteGain, 0.76);
    summary.push("Flauta etérea em destaque");
  }
  if (hasAny(text, ["piano", "teclado"]) && !noPiano) {
    pianoGain = Math.max(pianoGain, 0.78);
    summary.push("Piano em destaque");
  }
  if (hasAny(text, ["violino", "orquestr"]) && !noViolin) {
    violinGain = Math.max(violinGain, 0.78);
    summary.push("Violino solo em destaque");
  }
  if (hasAny(text, ["violao", "acustic", "folk"]) && !noAcoustic) {
    acousticGuitarGain = Math.max(acousticGuitarGain, 0.78);
    summary.push("Violão acústico em destaque");
  }

  if (noDrums) {
    drumsGain = 0;
    summary.push("Sem bateria");
  }
  if (noGuitar) {
    guitarGain = 0;
    summary.push("Sem guitarra");
  }
  if (noBass) {
    bassGain = 0;
    summary.push("Sem baixo");
  }
  if (noFlute) {
    fluteGain = 0;
    summary.push("Sem flauta");
  }
  if (noViolin) {
    violinGain = 0;
    summary.push("Sem violino");
  }
  if (noPiano) {
    pianoGain = 0;
    summary.push("Sem piano");
  }
  if (noAcoustic) {
    acousticGuitarGain = 0;
    summary.push("Sem violão");
  }

  // Support "só piano e violino" / "apenas violão" / "só flauta"
  if (hasAny(text, ["so piano", "apenas piano"])) {
    drumsGain = 0;
    guitarGain = 0;
    bassGain = 0;
    acousticGuitarGain = hasAny(text, ["violao"]) ? 0.72 : 0;
    violinGain = hasAny(text, ["violino"]) ? 0.74 : 0;
    fluteGain = hasAny(text, ["flauta"]) ? 0.68 : 0;
    pianoGain = 0.88;
    synthPadMix = 0.35;
    arpeggioGain = 0.18;
    summary.push("Foco intimista no piano");
  } else if (hasAny(text, ["so violao", "apenas violao"])) {
    drumsGain = 0;
    guitarGain = 0;
    bassGain = 0;
    pianoGain = hasAny(text, ["piano"]) ? 0.65 : 0;
    violinGain = hasAny(text, ["violino"]) ? 0.68 : 0;
    fluteGain = hasAny(text, ["flauta"]) ? 0.68 : 0;
    acousticGuitarGain = 0.88;
    synthPadMix = 0.32;
    arpeggioGain = 0.16;
    summary.push("Foco acústico no violão");
  }

  if (wantsSteadyStructure && !wantsEpicFinale) {
    arrangementStructure = "steady";
    summary.push("Estrutura Constante com energia firme");
  } else if (wantsEpicFinale || (isOrchestral && !wantsCrescendo)) {
    arrangementStructure = "epic-finale";
    summary.push("Estrutura Final Épico com clímax intenso");
  } else if (wantsCrescendo) {
    arrangementStructure = "crescendo";
    summary.push("Estrutura Crescente gradual");
  }

  if (summary.length === 0) {
    summary.push("Arranjo espacial equilibrado com banda completa");
  }

  // Generate clean readable track title from prompt
  const cleanedWords = rawPrompt
    .trim()
    .replace(
      /^(quero|crie|faca|faça|gere|uma|um|musica|música|som|tema|com|de|para)\s+/gi,
      ""
    )
    .slice(0, 38)
    .trim();
  const suggestedTitle = cleanedWords
    ? `Solaris — ${cleanedWords.charAt(0).toUpperCase()}${cleanedWords.slice(1)}`
    : "Solaris — Criação Personalizada";

  return {
    patch: {
      tempoBpm,
      progressionIndex,
      synthTimbre,
      arpPatternMode,
      rhythmStyle,
      studioFinish,
      arrangementStructure,
      filterCutoff,
      reverbMix,
      synthPadMix,
      subDroneGain,
      cosmicWindGain,
      sonarPulseGain,
      arpeggioGain,
      guitarGain,
      acousticGuitarGain,
      pianoGain,
      violinGain,
      bassGain,
      fluteGain,
      drumsGain,
      melodySeed: currentSeed + 1,
      soloedInstruments: [],
      mutedInstruments: [],
    },
    suggestedTitle,
    appliedSummary: Array.from(new Set(summary)),
    recommendedMode,
  };
}

