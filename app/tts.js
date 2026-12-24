// Voice output (TTS) settings and custom / cloned-voice synthesis.
// Only clone voices you own or have explicit permission to use.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const geminiVoices = [
  "Charon",
  "Orus",
  "Puck",
  "Kore",
  "Fenrir",
  "Aoede",
  "Zephyr",
];
const ttsModes = ["auto", "gemini", "windows", "custom", "off"];
const maxAudioBytes = 10 * 1024 * 1024;
const maxTtsChars = 1500;
const maxMemoryCacheEntries = 100;
const maxDiskCacheBytes = 20 * 1024 * 1024;
const maxDiskCacheFiles = 200;

const memoryCache = new Map();
const inFlight = new Map();
const warmedOrigins = new Map();

function normalizeSpeechText(rawText) {
  return typeof rawText === "string"
    ? rawText.trim().replace(/\s+/g, " ").slice(0, maxTtsChars)
    : "";
}
function cacheKeyFor(endpoint, voiceId, text) {
  return crypto
    .createHash("sha256")
    .update(endpoint.trim() + "\0" + voiceId.trim() + "\0" + text)
    .digest("hex");
}
function touchMemoryCache(key, value) {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, value);
  while (memoryCache.size > maxMemoryCacheEntries) {
    const oldest = memoryCache.keys().next().value;
    memoryCache.delete(oldest);
  }
}
function extForMime(mimeType) {
  if (/wav/i.test(mimeType)) return ".wav";
  if (/ogg/i.test(mimeType)) return ".ogg";
  return ".mp3";
}
function mimeForExt(ext) {
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  return "audio/mpeg";
}
function readDiskCache(cacheDir, key) {
  if (!cacheDir) return null;
  for (const ext of [".mp3", ".wav", ".ogg"]) {
    const file = path.join(cacheDir, key + ext);
    try {
      const bytes = fs.readFileSync(file);
      if (bytes.length > 0 && bytes.length <= maxAudioBytes) {
        const now = new Date();
        fs.utimesSync(file, now, now);
        return {
          mimeType: mimeForExt(ext),
          audioBase64: bytes.toString("base64"),
        };
      }
    } catch {}
  }
  return null;
}
function writeDiskCache(cacheDir, key, mimeType, bytes) {
  if (!cacheDir || !bytes?.length || bytes.length > maxAudioBytes) return;
  try {
    fs.mkdirSync(cacheDir, { recursive: true });
    const file = path.join(cacheDir, key + extForMime(mimeType));
    const tmp = file + "." + process.pid + ".tmp";
    fs.writeFileSync(tmp, bytes);
    fs.renameSync(tmp, file);
    pruneDiskCache(cacheDir);
  } catch {}
}
function pruneDiskCache(cacheDir) {
  try {
    const entries = fs
      .readdirSync(cacheDir)
      .filter((name) => /^[a-f0-9]{64}\.(?:mp3|wav|ogg)$/.test(name))
      .map((name) => {
        const full = path.join(cacheDir, name);
        const stat = fs.statSync(full);
        return { full, size: stat.size, mtime: stat.mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);
    let total = 0;
    for (let i = 0; i < entries.length; i++) {
      total += entries[i].size;
      if (i >= maxDiskCacheFiles || total > maxDiskCacheBytes) {
        try {
          fs.unlinkSync(entries[i].full);
        } catch {}
      }
    }
  } catch {}
}
function clearTtsCache() {
  memoryCache.clear();
  warmedOrigins.clear();
}
function splitSpeechChunks(rawText, { maxLen = 220, minLen = 14 } = {}) {
  const clean = normalizeSpeechText(rawText);
  if (!clean) return [];
  if (clean.length <= 80) return [clean];
  const parts = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length <= 1) return [clean];
  const chunks = [];
  for (const part of parts) {
    if (
      chunks.length &&
      (part.length < minLen || chunks.at(-1).length + 1 + part.length <= maxLen)
    ) {
      chunks[chunks.length - 1] += " " + part;
    } else {
      chunks.push(part);
    }
  }
  return chunks;
}
function firstCompleteSentence(rawText) {
  const text = typeof rawText === "string" ? rawText : "";
  const match = /^\s*([^.!?\n]{12,240}[.!?])(?:\s+|$)/.exec(text);
  return match ? normalizeSpeechText(match[1]) : null;
}
async function warmTtsEndpoint(endpoint, { request = fetch } = {}) {
  const url = typeof endpoint === "string" ? endpoint.trim() : "";
  if (!url || !validTtsEndpoint(url)) return false;
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return false;
  }
  const now = Date.now();
  if (now - (warmedOrigins.get(origin) || 0) < 60000) return false;
  warmedOrigins.set(origin, now);
  try {
    await request(origin, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(2000),
    });
    return true;
  } catch {
    return false;
  }
}

function validTtsMode(value) {
  return typeof value === "string" && ttsModes.includes(value);
}
function validTtsVoice(value) {
  return typeof value === "string" && geminiVoices.includes(value);
}
function isLoopbackHost(hostname) {
  return (
    hostname === "127.0.0.1" || hostname === "localhost" || hostname === "::1"
  );
}
function validTtsEndpoint(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === "https:") return true;
    return parsed.protocol === "http:" && isLoopbackHost(parsed.hostname);
  } catch {
    return false;
  }
}
function validTtsVoiceId(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed === "" || /^[a-zA-Z0-9._:-]{1,128}$/.test(trimmed);
}
function validTtsApiKeyEnv(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed === "" || /^[A-Z][A-Z0-9_]{0,63}$/.test(trimmed);
}

// Supports:
// - Local / Colab voice-cloning servers (e.g. XTTS-v2, F5-TTS, Chatterbox, Fish Speech)
//   accepting POST JSON { text, input, voice } and returning audio/* bytes.
// - OpenAI-compatible /v1/audio/speech endpoints.
// - Fish Audio /v1/tts (defaults to s2.1-pro-free for speed; override via ?model=s3-pro).
// - Cartesia /tts/bytes (sonic-3.6 ultra-low-latency cloning).
// - ElevenLabs /v1/text-to-speech/<voiceId> (using env var named in apiKeyEnv).
async function synthesizeCustomTts(
  rawText,
  { endpoint = "", voiceId = "", apiKeyEnv = "" } = {},
  {
    env = process.env,
    request = fetch,
    timeoutMs = 20000,
    cache = true,
    cacheDir = "",
    signal = undefined,
  } = {},
) {
  const text = normalizeSpeechText(rawText);
  if (!text) throw Error("Nothing to speak.");
  const url = endpoint.trim();
  if (!url || !validTtsEndpoint(url))
    throw Error("Add a valid HTTPS or localhost TTS URL in Settings.");
  const voice = voiceId.trim();
  if (!validTtsVoiceId(voice)) throw Error("Invalid voice ID.");
  const keyEnv = apiKeyEnv.trim();
  if (!validTtsApiKeyEnv(keyEnv)) throw Error("Invalid API key variable name.");
  const apiKey = keyEnv ? env[keyEnv] || "" : "";

  const cacheable = cache;
  const key = cacheKeyFor(url, voice, text);

  const parsed = new URL(url);
  const headers = { "Content-Type": "application/json" };
  let targetUrl = url;
  let body;

  if (parsed.hostname === "api.elevenlabs.io") {
    if (!voice) throw Error("Add your ElevenLabs Voice ID in Settings.");
    if (!apiKey)
      throw Error(
        keyEnv
          ? `Set ${keyEnv} in your Windows environment.`
          : "Set your ElevenLabs API key variable name in Settings.",
      );
    targetUrl =
      url.replace(/\/+$/, "") +
      (parsed.pathname.includes("/text-to-speech")
        ? ""
        : "/v1/text-to-speech/" + encodeURIComponent(voice));
    headers["xi-api-key"] = apiKey;
    body = {
      text,
      model_id: "eleven_turbo_v2_5",
    };
  } else if (parsed.hostname === "api.cartesia.ai") {
    if (!voice) throw Error("Add your Cartesia Voice ID in Settings.");
    if (!apiKey)
      throw Error(
        keyEnv
          ? `Set ${keyEnv} in your Windows environment.`
          : "Set your Cartesia API key variable name in Settings.",
      );
    const cleanBase = url.split("?")[0].replace(/\/+$/, "");
    targetUrl = parsed.pathname.includes("/tts/")
      ? cleanBase
      : cleanBase + "/tts/bytes";
    headers.Authorization = apiKey;
    headers["Cartesia-Version"] = "2026-08-14";
    body = {
      model_id: "sonic-3.6",
      transcript: text,
      voice,
      output_format: {
        container: "wav",
        encoding: "pcm_s16le",
        sample_rate: 44100,
      },
      normalization: "auto",
      generation_config: { volume: 1, speed: 1 },
    };
  } else if (parsed.hostname === "api.fish.audio") {
    if (!voice) throw Error("Add your Fish Audio Voice ID in Settings.");
    if (!apiKey)
      throw Error(
        keyEnv
          ? `Set ${keyEnv} in your Windows environment.`
          : "Set your Fish Audio API key variable name in Settings.",
      );
    const requestedModel = parsed.searchParams.get("model") || "s2.1-pro-free";
    if (!/^[a-zA-Z0-9._-]{1,40}$/.test(requestedModel))
      throw Error("Invalid Fish Audio model name.");
    const cleanBase = url.split("?")[0].replace(/\/+$/, "");
    targetUrl = parsed.pathname.includes("/v1/tts")
      ? cleanBase
      : cleanBase + "/v1/tts";
    headers.Authorization = "Bearer " + apiKey;
    headers.model = requestedModel;
    body = {
      text,
      reference_id: voice,
      format: "mp3",
    };
  } else {
    if (apiKey) headers.Authorization = "Bearer " + apiKey;
    body = {
      text,
      input: text,
      voice: voice || undefined,
      model: "tts-1",
      response_format: "mp3",
    };
  }

  if (cacheable && memoryCache.has(key)) {
    const hit = memoryCache.get(key);
    touchMemoryCache(key, hit);
    return hit;
  }
  if (cacheable && cacheDir) {
    const diskHit = readDiskCache(cacheDir, key);
    if (diskHit) {
      touchMemoryCache(key, diskHit);
      return diskHit;
    }
  }

  const run = async () => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const reqSignal = signal
      ? AbortSignal.any([timeoutSignal, signal])
      : timeoutSignal;
    let response;
    try {
      response = await request(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        redirect: "error",
        signal: reqSignal,
      });
    } catch (err) {
      if (signal?.aborted) {
        const abort = Error("TTS cancelled.");
        abort.code = "ABORTED";
        throw abort;
      }
      if (err?.name === "TimeoutError")
        throw Error("Custom TTS request timed out.");
      throw Error("Could not reach the custom TTS server.");
    }
    if (!response.ok) {
      const httpErr = Error(`Custom TTS returned HTTP ${response.status}.`);
      httpErr.status = response.status;
      throw httpErr;
    }
    const mimeType =
      (response.headers?.get?.("content-type") || "audio/mpeg").split(";")[0] ||
      "audio/mpeg";
    if (
      !/^audio\//i.test(mimeType) &&
      mimeType !== "application/octet-stream"
    ) {
      throw Error("Custom TTS did not return audio data.");
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length || bytes.length > maxAudioBytes) {
      throw Error("Custom TTS returned an invalid audio size.");
    }
    const finalMime =
      mimeType === "application/octet-stream" ? "audio/wav" : mimeType;
    const result = {
      mimeType: finalMime,
      audioBase64: bytes.toString("base64"),
    };
    if (cacheable) {
      touchMemoryCache(key, result);
      if (cacheDir) writeDiskCache(cacheDir, key, finalMime, bytes);
    }
    return result;
  };

  if (cacheable && inFlight.has(key)) {
    const shared = inFlight.get(key);
    if (!signal) return shared;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        const abort = Error("TTS cancelled.");
        abort.code = "ABORTED";
        reject(abort);
      };
      if (signal.aborted) return onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      shared.then(
        (v) => {
          signal.removeEventListener("abort", onAbort);
          resolve(v);
        },
        (e) => {
          signal.removeEventListener("abort", onAbort);
          reject(e);
        },
      );
    });
  }

  const promise = run();
  if (cacheable) {
    inFlight.set(key, promise);
    promise
      .finally(() => {
        if (inFlight.get(key) === promise) inFlight.delete(key);
      })
      .catch(() => {});
  }
  return promise;
}

module.exports = {
  geminiVoices,
  ttsModes,
  validTtsMode,
  validTtsVoice,
  validTtsEndpoint,
  validTtsVoiceId,
  validTtsApiKeyEnv,
  normalizeSpeechText,
  splitSpeechChunks,
  firstCompleteSentence,
  warmTtsEndpoint,
  clearTtsCache,
  synthesizeCustomTts,
};
