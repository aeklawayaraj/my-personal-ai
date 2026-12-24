const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  geminiVoices,
  validTtsEndpoint,
  validTtsVoiceId,
  validTtsApiKeyEnv,
  splitSpeechChunks,
  firstCompleteSentence,
  warmTtsEndpoint,
  clearTtsCache,
  synthesizeCustomTts,
} = require("../app/tts");
const { Gemini } = require("../app/gemini");
const { drawScreen } = require("../app/screen-sample");
const { setOption, assistantNameOf } = require("../app/options");
const { google } = require("../app/gemini-wire");

test("Ultron is the default assistant name and voice options validate strictly", () => {
  assert.equal(assistantNameOf({}), "Ultron");
  assert.equal(setOption({}, "voiceReply", false).voiceReply, false);
  assert.equal(setOption({}, "ttsMode", "custom").ttsMode, "custom");
  assert.throws(() => setOption({}, "ttsMode", "invalid"));
  assert.equal(setOption({}, "ttsVoice", geminiVoices[0]).ttsVoice, "Charon");
  assert.throws(() => setOption({}, "ttsVoice", "NotAVoice"));
  assert.equal(validTtsEndpoint("http://127.0.0.1:8000/v1/audio/speech"), true);
  assert.equal(validTtsEndpoint("https://api.elevenlabs.io"), true);
  assert.equal(validTtsEndpoint("http://evil.example.com/tts"), false);
  assert.equal(validTtsEndpoint("javascript:alert(1)"), false);
  assert.equal(validTtsEndpoint("https://user:pass@example.com/tts"), false);
  assert.equal(validTtsVoiceId("friend_voice-1"), true);
  assert.equal(validTtsVoiceId("bad/voice id"), false);
  assert.equal(validTtsApiKeyEnv("ELEVENLABS_API_KEY"), true);
  assert.equal(validTtsApiKeyEnv("sk-secret-key"), false);
});

test("gemini-wire sets prebuilt voiceName and reads incoming PCM audio chunks", () => {
  const wire = google("fake-key", "gemini-4-live", "", undefined, "Orus");
  const setup = wire.setup(null);
  assert.deepEqual(
    setup.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig,
    { voiceName: "Orus" },
  );
  const ev = wire.read({
    serverContent: {
      modelTurn: {
        parts: [
          {
            inlineData: {
              mimeType: "audio/pcm;rate=24000",
              data: "AAAA",
            },
          },
          { text: "Hello" },
        ],
      },
    },
  });
  assert.deepEqual(ev.audio, [
    { data: "AAAA", mimeType: "audio/pcm;rate=24000" },
  ]);
  assert.equal(ev.visible, "Hello");
});

test("synthesizeCustomTts supports local cloning servers and ElevenLabs without exposing keys", async () => {
  const seen = [];
  const fakeFetch = async (url, init) => {
    seen.push({ url, init });
    return {
      ok: true,
      status: 200,
      headers: { get: () => "audio/wav" },
      arrayBuffer: async () => Buffer.from("RIFFDATA"),
    };
  };
  const local = await synthesizeCustomTts(
    "Hello from Ultron",
    {
      endpoint: "http://127.0.0.1:8000/v1/audio/speech",
      voiceId: "custom-1",
    },
    { request: fakeFetch, env: {} },
  );
  assert.equal(local.mimeType, "audio/wav");
  assert.equal(Buffer.from(local.audioBase64, "base64").toString(), "RIFFDATA");
  assert.equal(seen[0].url, "http://127.0.0.1:8000/v1/audio/speech");
  assert.equal(seen[0].init.headers.Authorization, undefined);

  await synthesizeCustomTts(
    "Hi",
    {
      endpoint: "https://api.elevenlabs.io",
      voiceId: "voice123",
      apiKeyEnv: "ELEVENLABS_API_KEY",
    },
    { request: fakeFetch, env: { ELEVENLABS_API_KEY: "test-secret" } },
  );
  assert.equal(
    seen[1].url,
    "https://api.elevenlabs.io/v1/text-to-speech/voice123",
  );
  assert.equal(seen[1].init.headers["xi-api-key"], "test-secret");
  await assert.rejects(
    () =>
      synthesizeCustomTts(
        "Hi",
        {
          endpoint: "https://api.elevenlabs.io",
          voiceId: "voice123",
          apiKeyEnv: "ELEVENLABS_API_KEY",
        },
        { request: fakeFetch, env: {} },
      ),
    /ELEVENLABS_API_KEY/,
  );

  await synthesizeCustomTts(
    "Fast reply",
    {
      endpoint: "https://api.cartesia.ai",
      voiceId: "cartesia-voice-uuid",
      apiKeyEnv: "CARTESIA_API_KEY",
    },
    { request: fakeFetch, env: { CARTESIA_API_KEY: "cartesia-secret" } },
  );
  assert.equal(seen[2].url, "https://api.cartesia.ai/tts/bytes");
  assert.equal(seen[2].init.headers.Authorization, "cartesia-secret");
  assert.equal(seen[2].init.headers["Cartesia-Version"], "2026-08-14");
  const cartesiaBody = JSON.parse(seen[2].init.body);
  assert.equal(cartesiaBody.model_id, "sonic-3.6");
  assert.equal(cartesiaBody.transcript, "Fast reply");
  assert.equal(cartesiaBody.voice, "cartesia-voice-uuid");

  await synthesizeCustomTts(
    "Free clone reply",
    {
      endpoint: "https://api.fish.audio",
      voiceId: "fish-ref-123",
      apiKeyEnv: "FISH_API_KEY",
    },
    { request: fakeFetch, env: { FISH_API_KEY: "fish-secret" } },
  );
  assert.equal(seen[3].url, "https://api.fish.audio/v1/tts");
  assert.equal(seen[3].init.headers.Authorization, "Bearer fish-secret");
  assert.equal(seen[3].init.headers.model, "s2.1-pro-free");
  assert.deepEqual(JSON.parse(seen[3].init.body), {
    text: "Free clone reply",
    reference_id: "fish-ref-123",
    format: "mp3",
  });

  await synthesizeCustomTts(
    "Paid fast fish",
    {
      endpoint: "https://api.fish.audio/v1/tts?model=s3-pro",
      voiceId: "fish-ref-123",
      apiKeyEnv: "FISH_API_KEY",
    },
    { request: fakeFetch, env: { FISH_API_KEY: "fish-secret" } },
  );
  assert.equal(seen[4].url, "https://api.fish.audio/v1/tts");
  assert.equal(seen[4].init.headers.model, "s3-pro");
});

test("TTS cache, dedupe, sentence splitting, and abort cancellation work cleanly", async () => {
  clearTtsCache();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ultron-tts-test-"));
  let calls = 0;
  const fakeFetch = async (_url, init) => {
    calls++;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, 20);
      init.signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          const err = Error("aborted");
          err.name = "AbortError";
          reject(err);
        },
        { once: true },
      );
    });
    return {
      ok: true,
      status: 200,
      headers: { get: () => "audio/mpeg" },
      arrayBuffer: async () => Buffer.from("ID3TESTAUDIO"),
    };
  };
  try {
    const opts = {
      endpoint: "http://127.0.0.1:8000/tts",
      voiceId: "cache-voice",
    };
    const [a, b] = await Promise.all([
      synthesizeCustomTts("Done!", opts, { request: fakeFetch, cacheDir: dir }),
      synthesizeCustomTts("  Done!  ", opts, {
        request: fakeFetch,
        cacheDir: dir,
      }),
    ]);
    assert.equal(calls, 1);
    assert.equal(a.audioBase64, b.audioBase64);

    // Clear RAM cache and verify disk cache serves without network.
    clearTtsCache();
    const c = await synthesizeCustomTts("Done!", opts, {
      request: fakeFetch,
      cacheDir: dir,
    });
    assert.equal(calls, 1);
    assert.equal(c.audioBase64, a.audioBase64);

    // Verify AbortSignal cancels cleanly without caching.
    const ac = new AbortController();
    const cancelling = synthesizeCustomTts("Cancel me now", opts, {
      request: fakeFetch,
      cacheDir: dir,
      signal: ac.signal,
    });
    ac.abort();
    await assert.rejects(
      () => cancelling,
      (err) => err.code === "ABORTED",
    );

    // Verify sentence splitting and early first-sentence extraction.
    assert.deepEqual(
      splitSpeechChunks(
        "Opening Chrome right now. Let me know if you want me to search anything else on the page.",
      ),
      [
        "Opening Chrome right now. Let me know if you want me to search anything else on the page.",
      ],
    );
    const longReply =
      "First, I checked your system status and everything looks healthy today across your drives and memory. Second, I opened Visual Studio Code so you can jump straight back into your project without waiting for Windows Search to load all your apps. Third, let me know if you want anything else.";
    const chunks = splitSpeechChunks(longReply);
    assert.ok(chunks.length >= 2);
    assert.equal(
      firstCompleteSentence("Sure, I can do that right away. More text"),
      "Sure, I can do that right away.",
    );
    assert.equal(firstCompleteSentence("Still streaming without end"), null);

    // Verify warmTtsEndpoint throttles repeat HEAD requests.
    let warms = 0;
    const warmFetch = async () => {
      warms++;
      return { ok: true };
    };
    assert.equal(
      await warmTtsEndpoint("https://api.fish.audio/v1/tts", {
        request: warmFetch,
      }),
      true,
    );
    assert.equal(
      await warmTtsEndpoint("https://api.fish.audio/v1/tts", {
        request: warmFetch,
      }),
      false,
    );
    assert.equal(warms, 1);
  } finally {
    clearTtsCache();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Gemini triggers onFirstSentence once per turn and drawScreen uses adaptive quality", async (t) => {
  let socket;
  class FakeSocket {
    constructor() {
      socket = this;
      this.readyState = 1;
      this.handlers = {};
      queueMicrotask(() => this.emit("open"));
    }
    on(name, fn) {
      (this.handlers[name] ??= []).push(fn);
    }
    emit(name, ...args) {
      for (const fn of this.handlers[name] || []) fn(...args);
    }
    send() {}
    close() {
      this.readyState = 3;
    }
  }
  const prefetched = [];
  const bot = new Gemini(
    "test-key",
    {
      provider: "gemini",
      model: "gemini-4-live",
      onFirstSentence: (s) => prefetched.push(s),
      frame: async () => "data:image/jpeg;base64,/9j/",
      act: async () => "ok",
      done: () => {},
      error: () => {},
      status: () => {},
      cancel: () => {},
      arm: () => {},
    },
    FakeSocket,
  );
  t.after(() => bot.close());
  const connecting = bot.connect();
  await new Promise((r) => setTimeout(r, 5));
  socket.emit("message", JSON.stringify({ setupComplete: {} }));
  await connecting;
  bot.audio(Buffer.alloc(640));
  await new Promise((r) => setTimeout(r, 5));
  socket.emit(
    "message",
    JSON.stringify({ voiceActivity: { type: "ACTIVITY_END" } }),
  );
  socket.emit(
    "message",
    JSON.stringify({
      serverContent: {
        outputTranscription: { text: "Your battery is at eighty percent. " },
      },
    }),
  );
  socket.emit(
    "message",
    JSON.stringify({
      serverContent: {
        outputTranscription: { text: "Everything looks great today." },
      },
    }),
  );
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(prefetched, ["Your battery is at eighty percent."]);

  const seen = [];
  const makeCanvas = () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      save() {},
      restore() {},
      drawImage() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {},
      measureText: (s) => ({ width: s.length * 6 }),
      fillRect() {},
      fillText() {},
    }),
    toDataURL(type, q) {
      seen.push({ w: this.width, h: this.height, type, q });
      return "data:image/jpeg;base64,/9j/";
    },
  });
  drawScreen(
    makeCanvas(),
    {},
    { x: 0, y: 0, width: 1920, height: 1080 },
    false,
    false,
    true,
  );
  drawScreen(
    makeCanvas(),
    {},
    { x: 0, y: 0, width: 1920, height: 1080 },
    false,
    false,
    false,
  );
  drawScreen(
    makeCanvas(),
    {},
    { x: 0, y: 0, width: 1920, height: 1080 },
    true,
    false,
    false,
  );
  assert.deepEqual(seen, [
    { w: 1280, h: 720, type: "image/jpeg", q: 0.76 },
    { w: 1600, h: 900, type: "image/jpeg", q: 0.86 },
    { w: 1920, h: 1080, type: "image/jpeg", q: 0.92 },
  ]);
});
