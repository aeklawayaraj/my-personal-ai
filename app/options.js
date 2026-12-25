const { languageCode } = require("./languages");
const { pointerMode } = require("./input-guard");
const {
  validTtsMode,
  validTtsVoice,
  validTtsEndpoint,
  validTtsVoiceId,
  validTtsApiKeyEnv,
} = require("./tts");
const { validTheme, validPersona } = require("./themes");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const safeAssistantName = /^[a-zA-Z0-9][a-zA-Z0-9 .'-]{0,31}$/;
function validAssistantName(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed === "" || safeAssistantName.test(trimmed);
}
function assistantNameOf(config) {
  const trimmed =
    typeof config?.assistantName === "string"
      ? config.assistantName.trim()
      : "";
  return trimmed && safeAssistantName.test(trimmed) ? trimmed : "Ultron";
}
const options = {
  voice: flag,
  voiceReply: flag,
  ttsMode: validTtsMode,
  ttsVoice: validTtsVoice,
  ttsEndpoint: validTtsEndpoint,
  ttsVoiceId: validTtsVoiceId,
  ttsApiKeyEnv: validTtsApiKeyEnv,
  autoListen: flag,
  localVoice: flag,
  slow: flag,
  shareControls: flag,
  screenGrid: flag,
  oneWindow: flag,
  automaticUpdates: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  language: (value) =>
    typeof value === "string" && languageCode(value) === value,
  assistantName: validAssistantName,
  accentTheme: validTheme,
  persona: validPersona,
  memoryEnabled: flag,
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  show: (value) => ["bar", "dock", "both"].includes(value),
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = {
    ...config,
    [name]: name === "assistantName" ? value.trim() : value,
  };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption, assistantNameOf, validAssistantName };
