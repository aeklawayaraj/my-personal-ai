const { quickCommand, withoutTrailingPunctuation } = require("./languages");
const { shortcut } = require("./shortcuts");
const { windowsApps, sanitizeAppQuery } = require("./windows-apps");
const { systemInfoKinds } = require("./system-info");
const folders = ["desktop", "downloads", "documents", "pictures", "videos"];
const programs = {
  calendar: ["Calendar", "outlookcal:"],
  mail: ["Mail", "mailto:"],
  calculator: ["Calculator", "calc.exe"],
  notes: ["Notes", "notepad.exe"],
  files: ["Finder", "explorer.exe"],
  browser: ["Safari", "https://www.google.com"],
  settings: ["System Settings", "ms-settings:"],
  music: ["Music", "spotify:"],
  camera: ["Photo Booth", "microsoft.windows.camera:"],
  spotify: ["Spotify", "spotify:"],
  chrome: ["Google Chrome"],
  slack: ["Slack", "slack:"],
  textedit: ["TextEdit", "notepad.exe"],
  notepad: ["TextEdit", "notepad.exe"],
};
const appNames = [...Object.keys(programs), ...folders];
if (process.platform === "win32")
  for (const name of windowsApps)
    if (!appNames.includes(name)) appNames.push(name);
// Names models often use for the same programs.
const aliases = {
  safari: "browser",
  "web browser": "browser",
  "default browser": "browser",
  "google chrome": "chrome",
  "microsoft edge": "edge",
  "microsoft word": "word",
  "microsoft excel": "excel",
  "microsoft teams": "teams",
  "visual studio code": "vscode",
  "vs code": "vscode",
  finder: "files",
  "file explorer": "files",
  "system settings": "settings",
  "system preferences": "settings",
  "photo booth": "camera",
  "apple music": "music",
};
// "Chrome", "Google Chrome.app" and "Safari" mean listed programs.
function appName(text) {
  const name = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\.app$/, "");
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}
// Keep the initial instructions and first-call correction in sync.
const openHint =
  "Use open only for listed app and folder names. It cannot search. For an unlisted app on Windows, use search_open with the app name — Opensky checks open/taskbar windows first, then launches it through Windows Search. Never substitute a different app.";
const shortcutHint =
  "Use press for one key or chord such as down, enter, alt+f4, primary+w, primary+n, primary+t, f5, f11, primary+l or primary+c. Modifiers (primary for Cmd or Ctrl, ctrl, alt, shift, meta) cannot be pressed alone.";

// Every desktop driver accepts these chords.
const chordPattern =
  "(?:(?:primary|ctrl|alt|shift|meta)\\s*\\+\\s*){0,4}(?:f(?:1[0-2]|[1-9])|[a-z0-9,./=[\\]-]|space|enter|tab|escape|backspace|delete|home|end|left|right|up|down|pageup|pagedown)";
const chordOnly = new RegExp("^" + chordPattern + "$", "i");
// Models and people spell the same keys many ways. Map every alias onto a
// canonical chord the drivers and chordPattern already accept.
const aliasKeys = {
  control: "ctrl",
  ctl: "ctrl",
  cmd: "primary",
  command: "primary",
  win: "meta",
  windows: "meta",
  super: "meta",
  os: "meta",
  gui: "meta",
  option: "alt",
  opt: "alt",
  return: "enter",
  cr: "enter",
  esc: "escape",
  del: "delete",
  bs: "backspace",
  spacebar: "space",
  "space bar": "space",
  arrowup: "up",
  arrow_up: "up",
  "arrow up": "up",
  arrowdown: "down",
  arrow_down: "down",
  "arrow down": "down",
  arrowleft: "left",
  arrow_left: "left",
  "arrow left": "left",
  arrowright: "right",
  arrow_right: "right",
  "arrow right": "right",
  pgup: "pageup",
  page_up: "pageup",
  "page up": "pageup",
  prior: "pageup",
  pgdn: "pagedown",
  page_down: "pagedown",
  "page down": "pagedown",
  next: "pagedown",
  equal: "=",
  equals: "=",
  minus: "-",
  dash: "-",
  hyphen: "-",
  comma: ",",
  period: ".",
  dot: ".",
  slash: "/",
  forwardslash: "/",
  bracketleft: "[",
  leftbracket: "[",
  bracketright: "]",
  rightbracket: "]",
};
// Empty components stay in the result so chordOnly and the drivers reject
// "+delete", "ctrl++a" and "ctrl+enter+" instead of dropping them. A literal
// plus stays unsupported: unshifted "=" types "=" on a US layout.
function normalizeShortcut(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*\+\s*/g, "+")
    .split("+")
    .map((part) => (Object.hasOwn(aliasKeys, part) ? aliasKeys[part] : part))
    .join("+");
}

// Workflows also accept these prefixes but their values are case-sensitive.
function withoutCommandPrefix(input, assistantName = "") {
  let out = input.replace(/^(?:hey,?\s+)?open\s*sky,?\s+/i, "");
  const custom = typeof assistantName === "string" ? assistantName.trim() : "";
  if (custom && custom.toLowerCase() !== "opensky") {
    const escaped = custom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(
      new RegExp("^(?:hey,?\\s+)?" + escaped + ",?\\s+", "i"),
      "",
    );
  }
  return out
    .replace(/^(?:please,?\s+)?(?:can|could)\s+you\s+/i, "")
    .replace(/^please,?\s+/i, "");
}
function spoken(input) {
  const text = withoutTrailingPunctuation(input.trim().toLowerCase())
    .trim()
    .replace(/\s+/g, " ");
  return withoutCommandPrefix(text).replace(/,? please$/, "");
}
function cleanTranscript(input, language) {
  const line = input.trim();
  // A literal period can be the key in an otherwise complete shortcut.
  if (/[+\s]\.$/.test(line)) {
    const step = local(line, language);
    if (step?.action === "press" && step.text.endsWith(".")) return line;
  }
  const cleaned = line.replace(/[.!?。]+$/u, "").trimEnd();
  // Dropping the entire input in "run workflow note with ..." would
  // turn the argument marker into part of a different name, "note-with".
  if (
    /\swith$/i.test(cleaned) &&
    /^run\s+workflow\s+/i.test(withoutCommandPrefix(cleaned))
  )
    return line;
  return cleaned;
}
const chineseCommands = (language = "auto") =>
  ["auto", "zh", "zh-Hans", "zh-Hant"].includes(language);
const arrows = { 左: "left", 右: "right", 上: "up", 下: "down" };

function local(input, language, platform = process.platform) {
  const typed = /^(?:type|dictate|write this:?) ([\s\S]+)$/i.exec(
    input.trimStart(),
  );
  if (typed && typed[1].trim()) return { action: "type", text: typed[1] };
  const label = /^label ([\s\S]+)$/i.exec(input.trim());
  if (label) return { action: "label", text: label[1], x: 500, y: 400 };
  if (chineseCommands(language)) {
    if (
      /^(?:打开|打開|开启|開啟) *(?:Google +)?Chrome[。！.!]?$/i.test(
        input.trim(),
      )
    )
      return { action: "open", text: "chrome" };
    const arrow = /^按下?向([左右上下])[键鍵][。！.!]?$/.exec(input.trim());
    if (arrow) return { action: "press", text: arrows[arrow[1]] };
  }
  const text = spoken(input);
  // "Open up Safari", "open the calculator app" and "open my pictures folder".
  const open =
    /^open (?:up )?(?:(?:my|the) )?([a-z ]+?)(?: (app|folder))?$/.exec(text);
  if (open) {
    const name = appName(open[1]);
    const kind = open[2];
    if (
      (kind !== "app" && folders.includes(name)) ||
      (kind !== "folder" &&
        (Object.hasOwn(programs, name) ||
          (platform === "win32" && windowsApps.includes(name))))
    )
      return { action: "open", text: name };
  }
  const step = shortcut(text, platform);
  if (step) return step;
  // Keep punctuation keys (press primary+.) intact and accept key aliases.
  // Normalize and validate each candidate in order: the raw text, then
  // prefixes stripped with the literal period kept, then the spoken form.
  // An invalid candidate falls through, so negations and added actions that
  // merely contain "press ..." stay rejected.
  const key = /^press ([\s\S]+)$/i;
  const spaced = input.trim().replace(/\s+/g, " ");
  for (const candidate of [input.trim(), withoutCommandPrefix(spaced), text]) {
    const chord = key.exec(candidate);
    if (!chord) continue;
    // Speech often omits the plus signs. Only split leading modifiers,
    // leaving names like "page down" and the model's grammar intact.
    let press = normalizeShortcut(chord[1]);
    if (!press.includes("+") && press.includes(" ")) {
      const words = press.split(" ");
      const modifiers = [];
      while (modifiers.length < 4 && words.length > 1) {
        const key = normalizeShortcut(words[0]);
        if (!/^(primary|ctrl|alt|shift|meta)$/.test(key)) break;
        modifiers.push(key);
        words.shift();
      }
      press = [...modifiers, normalizeShortcut(words.join(" "))].join("+");
    }
    if (chordOnly.test(press)) return { action: "press", text: press };
  }
  if (text === "click") return { action: "click" };
  const record = /^record (\d+)(?: seconds?)?$/.exec(text);
  if (record) return { action: "record", seconds: +record[1] };
  return quickCommand(input, language);
}

// Exact navigation commands can run locally after a short pause.
function navigation(step) {
  return (
    step?.action === "scroll" ||
    step?.action === "open" ||
    step?.action === "search_open" ||
    step?.action === "open_url" ||
    step?.action === "minimize" ||
    step?.action === "maximize" ||
    step?.action === "window" ||
    step?.action === "switch_window" ||
    step?.action === "system_info" ||
    step?.action === "media" ||
    (step?.action === "press" &&
      /^(?:primary\+(?:[0-9tflwnrzxyshjdp=\-]|shift\+[tnrzof])|alt\+(?:f4|tab|left|right)|meta\+(?:e|tab|d|\.)|ctrl\+(?:shift\+)?(?:tab|escape)|ctrl\+meta\+(?:d|f4)|f(?:1[0-2]|[1-9])|pageup|pagedown|left|right|up|down)$/.test(
        step.text,
      ))
  );
}

// Resolve a short follow-up only after a successful local scroll. Never infer
// clicks, target coordinates, or a direction from a model's previous actions.
const reservedNames = new Set([
  "constructor",
  "prototype",
  "__proto__",
  "tostring",
  "valueof",
  "hasownproperty",
  "a new tab",
  "new tab",
  "tab",
  "window",
]);
function searchOpenCommand(input, platform = process.platform) {
  if (platform !== "win32" || typeof input !== "string") return null;
  const text = spoken(input);
  const open =
    /^open (?:up )?(?:(?:my|the) )?([a-z0-9][a-z0-9 ._+&-]{0,63}?)(?: app)?$/.exec(
      text,
    );
  if (!open) return null;
  const raw = open[1].trim();
  if (
    reservedNames.has(raw) ||
    /\b(?:and|then|folder|tab|link|page|url|file|settings? for|with)\b/i.test(
      raw,
    )
  )
    return null;
  const query = sanitizeAppQuery(raw);
  return query ? { action: "search_open", text: query } : null;
}

const quickSites = {
  youtube: "https://www.youtube.com",
  github: "https://github.com",
  gmail: "https://mail.google.com",
  chatgpt: "https://chatgpt.com",
  reddit: "https://www.reddit.com",
  google: "https://www.google.com",
};
const mediaPhrases = {
  "volume up": "volume_up",
  "turn up the volume": "volume_up",
  "increase volume": "volume_up",
  louder: "volume_up",
  "volume down": "volume_down",
  "turn down the volume": "volume_down",
  "decrease volume": "volume_down",
  quieter: "volume_down",
  mute: "mute",
  unmute: "mute",
  "toggle mute": "mute",
  "mute audio": "mute",
  "mute volume": "mute",
  "play pause": "play_pause",
  "pause music": "play_pause",
  "resume music": "play_pause",
  "play music": "play_pause",
  "pause video": "play_pause",
  "resume video": "play_pause",
  "next track": "next_track",
  "next song": "next_track",
  "skip song": "next_track",
  "skip track": "next_track",
  "previous track": "prev_track",
  "previous song": "prev_track",
};
const maximizePhrases = new Set([
  "maximize",
  "maximise",
  "maximize window",
  "maximise window",
  "maximize this window",
  "maximise this window",
  "maximize the window",
  "maximise the window",
]);
const windowPhrases = {
  "snap left": "snap_left",
  "snap window left": "snap_left",
  "move window left": "snap_left",
  "dock left": "snap_left",
  "snap right": "snap_right",
  "snap window right": "snap_right",
  "move window right": "snap_right",
  "dock right": "snap_right",
  "restore window": "restore",
  "restore this window": "restore",
  unmaximize: "restore",
  unmaximise: "restore",
  "show desktop": "show_desktop",
  "minimize all": "show_desktop",
  "minimise all": "show_desktop",
  "minimize all windows": "show_desktop",
  "minimise all windows": "show_desktop",
};
const windowActions = new Set([
  "snap_left",
  "snap_right",
  "restore",
  "show_desktop",
]);
const systemInfoPhrases = {
  time: "time",
  "what time is it": "time",
  "what's the time": "time",
  "whats the time": "time",
  "current time": "time",
  date: "date",
  "what is the date": "date",
  "what's the date": "date",
  "whats the date": "date",
  "today's date": "date",
  "todays date": "date",
  "what day is it": "date",
  battery: "battery",
  "battery level": "battery",
  "battery status": "battery",
  "battery percentage": "battery",
  "check battery": "battery",
  memory: "memory",
  ram: "memory",
  "ram usage": "memory",
  "memory usage": "memory",
  "check memory": "memory",
  "disk space": "disk",
  "free space": "disk",
  storage: "disk",
  "check disk": "disk",
  "check storage": "disk",
  "system status": "status",
  "pc status": "status",
  "computer status": "status",
  "system info": "status",
};
function validHttpsUrl(raw) {
  if (typeof raw !== "string" || raw.length > 500) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    return parsed.href;
  } catch {
    return null;
  }
}
function powerCommand(input, platform = process.platform) {
  if (platform !== "win32" || typeof input !== "string") return null;
  const text = spoken(input);
  if (maximizePhrases.has(text)) return { action: "maximize" };
  if (Object.hasOwn(systemInfoPhrases, text))
    return { action: "system_info", text: systemInfoPhrases[text] };
  if (Object.hasOwn(windowPhrases, text))
    return { action: "window", text: windowPhrases[text] };
  const sw =
    /^(?:switch to|focus|go to|bring up) (?:the )?([a-z0-9][a-z0-9 ._+&-]{0,63}?)(?: window| app)?$/.exec(
      text,
    );
  if (
    sw &&
    !reservedNames.has(sw[1].trim()) &&
    !/\b(?:tab|next|previous|last|first|page|and|then)\b/i.test(sw[1])
  ) {
    const query = sanitizeAppQuery(sw[1]);
    if (query) return { action: "switch_window", text: query };
  }
  if (Object.hasOwn(mediaPhrases, text))
    return { action: "media", text: mediaPhrases[text] };
  const refresh = /^(?:refresh|reload)(?: (?:the )?page)?$/.test(text);
  if (refresh) return { action: "press", text: "primary+r" };
  const site = /^open (?:the )?([a-z]+)$/.exec(text);
  if (site && Object.hasOwn(quickSites, site[1]))
    return { action: "open_url", text: quickSites[site[1]] };
  const yt = /^(?:search youtube for|youtube search) (.{1,120})$/.exec(text);
  if (yt)
    return {
      action: "open_url",
      text:
        "https://www.youtube.com/results?search_query=" +
        encodeURIComponent(yt[1].trim()),
    };
  const web =
    /^(?:search google for|google|search for|web search) (.{1,120})$/.exec(
      text,
    );
  if (web)
    return {
      action: "open_url",
      text:
        "https://www.google.com/search?q=" + encodeURIComponent(web[1].trim()),
    };
  return null;
}

class LocalCommands {
  constructor(now = () => performance.now()) {
    this.now = now;
  }
  reset() {
    this.previous = null;
  }
  match(input, language) {
    const step = this.peek(input, language);
    this.reset();
    return step;
  }
  // The same answer, without using up the follow-up.
  peek(input, language = "auto") {
    const { previous } = this;
    if (
      previous &&
      this.now() - previous.at < 15000 &&
      (/^(?:a little more|a bit more|scroll a little more)$/.test(
        spoken(input),
      ) ||
        (chineseCommands(language) &&
          /^(?:再滚动一点|再滾動一點|再捲動一點)[。！？.!?]?$/.test(
            input.trim(),
          )))
    )
      return { action: "scroll", dy: previous.direction * 200 };
    return local(input, language);
  }
  completed(step) {
    if (step.action === "scroll" && step.dy)
      this.previous = { at: this.now(), direction: Math.sign(step.dy) };
  }
}
const actions = [
  "open",
  "search_open",
  "open_url",
  "minimize",
  "maximize",
  "window",
  "switch_window",
  "system_info",
  "media",
  "move",
  "click",
  "double_click",
  "right_click",
  "drag",
  "scroll",
  "press",
  "type",
  "label",
  "box",
  "line",
  "copy_region",
  "record",
  "wait",
];
const { effects } = require("./controls/cost");
const number = { type: "number", minimum: 0, maximum: 1000 };
const maxSteps = 8;
const tool = {
  type: "function",
  name: "desktop",
  description: `Perform 1–${maxSteps} ordered actions per call, including waits. All positions and dimensions use 0 to 1000 on each axis. For copy_region give x, y, w and h of the requested image. To copy text, use the app's Copy command. Inspect the new screen before the next batch.`,
  parameters: {
    type: "object",
    required: ["steps"],
    properties: {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: maxSteps,
        items: {
          type: "object",
          required: ["action", "effect"],
          properties: {
            action: { type: "string", enum: actions },
            x: number,
            y: number,
            toX: {
              ...number,
              description: "End X coordinate (0–1000) for drag.",
            },
            toY: {
              ...number,
              description: "End Y coordinate (0–1000) for drag.",
            },
            w: number,
            h: number,
            text: {
              type: "string",
              description:
                "Literal typing, label, shortcut or app name: " +
                appNames.join(", "),
            },
            dy: {
              type: "integer",
              minimum: -3000,
              maximum: 3000,
              description:
                "Scroll by an integer from -3000 to 3000. Positive scrolls down.",
            },
            seconds: {
              type: "number",
              description: "Recording length, 1–15 seconds",
            },
            effect: {
              type: "string",
              enum: effects,
              description:
                "What this step itself causes. pay: buys, books or orders. delete: removes anything. send: sends, posts, publishes or shares. move: moves or renames files. run: runs a command. agree: accepts terms, installs or grants access. Otherwise none. Opensky asks the person first.",
            },
          },
        },
      },
    },
  },
};
// Only these validation errors may request a new plan before dispatch.
// A view boundary or driver failure must never request another click.
class InvalidPosition extends Error {}
class InvalidStepCount extends Error {}
class InvalidEffect extends Error {}
class UnsupportedCommand extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint;
  }
}

// Only a client with the person's permission and a one-use observation can
// resolve a reference. Raw references must never reach the input executor.
const supportsReferences = (client) =>
  client?.controlRefs === true &&
  typeof client.observe === "function" &&
  typeof client.bind === "function";
const usesReference = (s) =>
  s?.action === "click_control" || (s != null && Object.hasOwn(s, "ref"));
function referenceStep(steps) {
  // A misplaced reference isn't an ordinary batch-size mistake. It must
  // never trigger the provider's automatic correction of malformed lists.
  if (usesReference(steps)) throw Error("Unsupported action");
  if (!Array.isArray(steps) || !steps.some(usesReference)) return null;
  const [step] = steps;
  if (
    steps.length !== 1 ||
    step?.action !== "click_control" ||
    typeof step.ref !== "string" ||
    !/^c[0-9a-f]{12}-[1-9][0-9]?$/.test(step.ref) ||
    !effects.includes(step.effect) ||
    Object.keys(step).some((k) => !["action", "ref", "effect"].includes(k))
  )
    throw Error("Unsupported action");
  return step;
}
function modelSteps(steps, client, binding) {
  if (!referenceStep(steps)) return validateModel(steps);
  if (!supportsReferences(client) || typeof binding !== "function")
    throw Error("Unsupported action");
  return steps;
}
function modelTool(client, zoomInstructions = "") {
  const refs = supportsReferences(client);
  if (!refs && !zoomInstructions) return tool;
  const { steps } = tool.parameters.properties;
  const { action } = steps.items.properties;
  const properties = {
    ...steps.items.properties,
    action: { ...action, enum: [...action.enum] },
  };
  if (zoomInstructions) properties.action.enum.push("zoom");
  if (refs) {
    properties.action.enum.push("click_control");
    properties.ref = {
      type: "string",
      description:
        "Only for click_control. Copy the exact ref from the latest full view. Use that step alone with effect and no coordinates.",
    };
  }
  return {
    ...tool,
    description: tool.description + zoomInstructions,
    parameters: {
      ...tool.parameters,
      properties: {
        steps: { ...steps, items: { ...steps.items, properties } },
      },
    },
  };
}
function validate(steps) {
  if (!Array.isArray(steps) || !steps.length || steps.length > maxSteps)
    throw new InvalidStepCount(`Expected 1–${maxSteps} actions`);
  for (const s of steps) {
    if (!s || usesReference(s) || !actions.includes(s.action))
      throw Error("Unsupported action");
    const { action: a, x, y, w, h } = s;
    if (
      [
        "open",
        "search_open",
        "open_url",
        "window",
        "switch_window",
        "system_info",
        "media",
        "type",
        "press",
        "label",
      ].includes(a) &&
      (typeof s.text !== "string" || !s.text || s.text.length > 5000)
    )
      throw Error("Invalid text");
    if (a === "open") {
      const name = appName(s.text);
      if (!appNames.includes(name))
        throw new UnsupportedCommand("Unsupported app", openHint);
      s.text = name;
    }
    if (a === "search_open") {
      const query = sanitizeAppQuery(s.text);
      if (!query) throw new UnsupportedCommand("Unsupported app", openHint);
      s.text = query;
    }
    if (a === "open_url") {
      const href = validHttpsUrl(s.text);
      if (!href) throw Error("Invalid URL");
      s.text = href;
    }
    if (a === "media") {
      if (!Object.values(mediaPhrases).includes(s.text))
        throw Error("Unsupported media action");
    }
    if (a === "window") {
      if (!windowActions.has(s.text)) throw Error("Unsupported window action");
    }
    if (a === "switch_window") {
      const query = sanitizeAppQuery(s.text);
      if (!query) throw Error("Unsupported window name");
      s.text = query;
    }
    if (a === "system_info") {
      if (!systemInfoKinds.has(s.text))
        throw Error("Unsupported system info query");
    }
    if (a === "press") {
      s.text = normalizeShortcut(s.text);
      if (!chordOnly.test(s.text))
        throw new UnsupportedCommand("Unsupported shortcut", shortcutHint);
    }
    if (a === "scroll" && (!Number.isInteger(s.dy) || Math.abs(s.dy) > 3000))
      throw Error("Invalid scroll amount");
    if (
      a === "record" &&
      (!Number.isInteger(s.seconds) || s.seconds < 1 || s.seconds > 15)
    )
      throw Error("Record 1–15 seconds");
    if (
      ["move", "drag", "label", "line", "box", "copy_region"].includes(a) ||
      x != null ||
      y != null
    ) {
      if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000))
        throw new InvalidPosition("Invalid position");
    }
    if (a === "drag") {
      if (
        ![s.toX, s.toY].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)
      )
        throw new InvalidPosition("Invalid position");
    }
    if (
      ["box", "line", "copy_region"].includes(a) &&
      (![w, h].every((n) => Number.isFinite(n) && n > 0) ||
        x + w > 1000 ||
        y + h > 1000)
    ) {
      if (a === "copy_region" && (w == null || h == null))
        throw new InvalidPosition("Invalid region");
      throw Error("Invalid region");
    }
  }
  return steps;
}
// Only model tool calls must declare an effect. Opensky's own commands
// are checked locally without a model supplying their consequences.
function validateModel(steps) {
  validate(steps);
  if (steps.some((step) => !effects.includes(step.effect)))
    throw new InvalidEffect("The model sent an invalid response.");
  return steps;
}
module.exports = {
  chineseCommands,
  cleanTranscript,
  spoken,
  withoutCommandPrefix,
  local,
  searchOpenCommand,
  powerCommand,
  validHttpsUrl,
  navigation,
  normalizeShortcut,
  LocalCommands,
  programs,
  folders,
  InvalidPosition,
  InvalidStepCount,
  InvalidEffect,
  UnsupportedCommand,
  openHint,
  shortcutHint,
  supportsReferences,
  usesReference,
  referenceStep,
  modelSteps,
  modelTool,
  validate,
  validateModel,
  tool,
  maxSteps,
};
