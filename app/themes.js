// Color themes and personality presets shared between setup, bar, and main.
const themes = {
  purple: {
    label: "Purple",
    accent: "#7c3aed",
    sky: "#a855f7",
    ice: "#e9d5ff",
    indigo: "#4f46e5",
    glow: "#a855f788",
    surfaceTop: "#24193ef7",
    surfaceBottom: "#110b22fa",
    surfaceSolid: "#1c1233",
    well: "#0d071ca6",
    text2: "#e8ddfad9",
    text3: "#d7c7f5b8",
  },
  pink: {
    label: "Pink",
    accent: "#db2777",
    sky: "#f472b6",
    ice: "#fbcfe8",
    indigo: "#9333ea",
    glow: "#f472b688",
    surfaceTop: "#33172af7",
    surfaceBottom: "#190b16fa",
    surfaceSolid: "#271021",
    well: "#140611a6",
    text2: "#fce0efd9",
    text3: "#f5c4deb8",
  },
  red: {
    label: "Red",
    accent: "#dc2626",
    sky: "#f87171",
    ice: "#fecaca",
    indigo: "#991b1b",
    glow: "#ef444488",
    surfaceTop: "#321618f7",
    surfaceBottom: "#180a0cfa",
    surfaceSolid: "#261012",
    well: "#130607a6",
    text2: "#fde0e0d9",
    text3: "#f5c2c2b8",
  },
  blue: {
    label: "Blue",
    accent: "#1763e6",
    sky: "#268bff",
    ice: "#66d7ff",
    indigo: "#3844df",
    glow: "#7cc4ff80",
    surfaceTop: "#22365ff7",
    surfaceBottom: "#101c3afa",
    surfaceSolid: "#1a2a4d",
    well: "#04102c99",
    text2: "#d3e3fad9",
    text3: "#c9dcf8b8",
  },
  green: {
    label: "Green",
    accent: "#059669",
    sky: "#34d399",
    ice: "#a7f3d0",
    indigo: "#0d9488",
    glow: "#34d39980",
    surfaceTop: "#132e26f7",
    surfaceBottom: "#091713fa",
    surfaceSolid: "#0f241e",
    well: "#05110da6",
    text2: "#d6f5ead9",
    text3: "#b9e8d7b8",
  },
  gold: {
    label: "Gold",
    accent: "#d97706",
    sky: "#fbbf24",
    ice: "#fde68a",
    indigo: "#b45309",
    glow: "#fbbf2480",
    surfaceTop: "#332512f7",
    surfaceBottom: "#191208fa",
    surfaceSolid: "#271c0d",
    well: "#130c04a6",
    text2: "#faecccd9",
    text3: "#eed9a8b8",
  },
};

const themeIds = Object.freeze(Object.keys(themes));
const defaultTheme = "purple";

const personas = {
  bold: {
    label: "Bold",
    theme: "red",
    defaultName: "Ultron",
    logo: "logo-bold.svg",
    prompt:
      "You are bold, sharp, confident, and witty with a playful edge. Keep replies punchy and direct.",
  },
  calm: {
    label: "Calm",
    theme: "blue",
    defaultName: "Jarvis",
    logo: "logo-calm.svg",
    prompt:
      "You are calm, polished, composed, and quietly witty like a trusted personal aide. Be concise and helpful.",
  },
  playful: {
    label: "Playful",
    theme: "pink",
    defaultName: "Nova",
    logo: "logo-playful.svg",
    prompt:
      "You are warm, cheerful, encouraging, and lightly humorous. Keep answers friendly and concise.",
  },
  minimal: {
    label: "Minimal",
    theme: "green",
    defaultName: "Cypher",
    logo: "logo-minimal.svg",
    prompt:
      "You are crisp, fast, and technical. Answer in the shortest clear phrase possible with zero fluff.",
  },
};

const defaultLogo = "logo-custom.svg";
const personaIds = Object.freeze(["custom", ...Object.keys(personas)]);

function logoForPersona(id, prefix = "../assets/") {
  const file =
    typeof id === "string" && Object.hasOwn(personas, id)
      ? personas[id].logo
      : defaultLogo;
  return prefix + file;
}

function validTheme(value) {
  return typeof value === "string" && Object.hasOwn(themes, value);
}

function validPersona(value) {
  return typeof value === "string" && personaIds.includes(value);
}

function applyTheme(
  id,
  root = typeof document !== "undefined" ? document.documentElement : null,
) {
  if (!root?.style) return defaultTheme;
  const key = validTheme(id) ? id : defaultTheme;
  const t = themes[key];
  root.dataset.theme = key;
  root.style.setProperty("--color-accent", t.accent);
  root.style.setProperty("--color-sky", t.sky);
  root.style.setProperty("--color-ice", t.ice);
  root.style.setProperty("--color-indigo", t.indigo);
  root.style.setProperty("--color-glow", t.glow);
  root.style.setProperty("--color-surface-top", t.surfaceTop);
  root.style.setProperty("--color-surface-bottom", t.surfaceBottom);
  root.style.setProperty("--color-surface-solid", t.surfaceSolid);
  root.style.setProperty("--color-well", t.well);
  root.style.setProperty("--color-text-2", t.text2);
  root.style.setProperty("--color-text-3", t.text3);
  return key;
}

if (typeof module !== "undefined") {
  module.exports = {
    themes,
    themeIds,
    defaultTheme,
    defaultLogo,
    personas,
    personaIds,
    validTheme,
    validPersona,
    logoForPersona,
    applyTheme,
  };
}
