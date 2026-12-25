const test = require("node:test");
const assert = require("node:assert/strict");
const {
  local,
  searchOpenCommand,
  powerCommand,
  withoutCommandPrefix,
  validate,
} = require("../app/commands");
const { setOption, assistantNameOf } = require("../app/options");
const { listensOnOpen } = require("../app/providers");
const { drawScreen } = require("../app/screen-sample");
const { formatSystemInfo } = require("../app/system-info");
const {
  sanitizeAppQuery,
  openViaWindowsSearch,
} = require("../app/windows-apps");
const { Gemini } = require("../app/gemini");

test("sanitizeAppQuery allows clean app names and rejects unsafe input", () => {
  assert.equal(sanitizeAppQuery("Discord"), "Discord");
  assert.equal(sanitizeAppQuery("  OBS   Studio  "), "OBS Studio");
  assert.equal(sanitizeAppQuery("7-Zip"), "7-Zip");
  for (const bad of [
    "",
    "   ",
    "../secret",
    "C:\\Windows\\System32\\cmd.exe",
    "notepad; whoami",
    "https://example.com",
    "cmd:foo",
    'foo"bar',
  ])
    assert.equal(sanitizeAppQuery(bad), null, "should reject " + bad);
});

test("openViaWindowsSearch restores a matching taskbar window before searching", async () => {
  const restored = [];
  const keys = [];
  const typed = [];
  const result = await openViaWindowsSearch("Spotify", {
    driver: {
      key: (code, down) => keys.push([code, down]),
      type: (text) => typed.push(text),
    },
    findWindow: (q) =>
      q === "Spotify" ? { window: "hwnd-1", title: "Spotify Free" } : null,
    restoreWindow: (w) => restored.push(w),
    delay: async () => {},
  });
  assert.deepEqual(result, { method: "taskbar", title: "Spotify Free" });
  assert.deepEqual(restored, ["hwnd-1"]);
  assert.deepEqual(keys, []);
  assert.deepEqual(typed, []);
});

test("openViaWindowsSearch presses Win, types the name, and presses Enter", async () => {
  const events = [];
  const result = await openViaWindowsSearch("Discord", {
    driver: {
      key: (code, down) => events.push(["key", code, down]),
      type: (text) => events.push(["type", text]),
    },
    findWindow: () => null,
    restoreWindow: () => {},
    delay: async () => {},
  });
  assert.deepEqual(result, { method: "search", query: "Discord" });
  assert.deepEqual(events, [
    ["key", 0x5b, true],
    ["key", 0x5b, false],
    ["type", "Discord"],
    ["key", 0x0d, true],
    ["key", 0x0d, false],
  ]);
});

test("local open keeps listed apps exact and searchOpenCommand routes other Windows apps", () => {
  assert.deepEqual(local("open chrome", "en", "win32"), {
    action: "open",
    text: "chrome",
  });
  assert.deepEqual(local("open a new tab", "en", "win32"), {
    action: "press",
    text: "primary+t",
  });
  assert.equal(local("open constructor", "en", "win32"), undefined);
  assert.equal(searchOpenCommand("open constructor", "win32"), null);
  assert.equal(searchOpenCommand("open word and type hello", "win32"), null);
  assert.deepEqual(searchOpenCommand("open discord", "win32"), {
    action: "search_open",
    text: "discord",
  });
  assert.deepEqual(validate([{ action: "search_open", text: "OBS Studio" }]), [
    { action: "search_open", text: "OBS Studio" },
  ]);
  assert.throws(
    () => validate([{ action: "search_open", text: "a; rm -rf /" }]),
    /Unsupported app/,
  );
});

test("minimize window, minimize tab, and close tab parse as local commands", () => {
  for (const phrase of [
    "minimize window",
    "minimise this window",
    "minimize tab",
    "minimise the tab",
  ]) {
    assert.deepEqual(local(phrase, "en", "win32"), { action: "minimize" });
  }
  assert.deepEqual(local("close tab", "en", "win32"), {
    action: "press",
    text: "primary+w",
  });
  assert.deepEqual(validate([{ action: "minimize" }]), [
    { action: "minimize" },
  ]);
});

test("Gemini Live stays connected on a soft target-changed pause while streaming", async (t) => {
  let version = 1;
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
      this.closed = true;
    }
  }
  const errors = [];
  const bot = new Gemini(
    "test-key",
    {
      provider: "gemini",
      model: "gemini-4-live",
      displayVersion: () => version,
      frame: async () => "data:image/jpeg;base64,/9j/",
      act: async () => "ok",
      done: () => {},
      error: (m) => errors.push(m),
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
  version++;
  socket.emit(
    "message",
    JSON.stringify({
      toolCall: {
        functionCalls: [
          {
            id: "c1",
            name: "desktop",
            args: {
              steps: [{ action: "click", x: 100, y: 100, effect: "none" }],
            },
          },
        ],
      },
    }),
  );
  await new Promise((r) => setTimeout(r, 10));
  assert.match(errors[0], /target changed/i);
  assert.equal(Boolean(bot.closed), false);
  assert.equal(socket.closed, undefined);
});

test("assistantName can be personalized, validated, and used as a wake prefix", () => {
  assert.equal(assistantNameOf({}), "Ultron");
  const next = setOption({}, "assistantName", "  Jarvis  ");
  assert.equal(next.assistantName, "Jarvis");
  assert.equal(assistantNameOf(next), "Jarvis");
  assert.equal(
    withoutCommandPrefix("Hey Jarvis, open discord", "Jarvis"),
    "open discord",
  );
  assert.equal(
    withoutCommandPrefix("Jarvis, minimize window", "Jarvis"),
    "minimize window",
  );
  assert.throws(() => setOption({}, "assistantName", "bad\nname"));
  assert.throws(() => setOption({}, "assistantName", "a".repeat(40)));
  const reset = setOption(next, "assistantName", "   ");
  assert.equal(assistantNameOf(reset), "Ultron");
});

test("Ctrl+Space auto-listens with Gemini Live even without packaged Whisper", () => {
  assert.equal(listensOnOpen({}, { voiceHere: false, direct: true }), true);
  assert.equal(listensOnOpen({}, { voiceHere: false, direct: false }), false);
  assert.equal(
    listensOnOpen({ autoListen: false }, { voiceHere: true, direct: true }),
    false,
  );
});

test("drag validates start and end coordinates", () => {
  const valid = [{ action: "drag", x: 100, y: 200, toX: 600, toY: 400 }];
  assert.deepEqual(validate(valid), valid);
  assert.throws(
    () => validate([{ action: "drag", x: 100, y: 200 }]),
    /Invalid position/,
  );
  assert.throws(
    () => validate([{ action: "drag", x: 100, y: 200, toX: 1200, toY: 400 }]),
    /Invalid position/,
  );
});

test("screenGrid draws a 0-1000 offscreen ruler only when enabled", () => {
  const makeCanvas = () => {
    const strokes = [];
    const labels = [];
    const ctx = {
      save() {},
      restore() {},
      drawImage() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {
        strokes.push(1);
      },
      measureText: (s) => ({ width: s.length * 6 }),
      fillRect() {},
      fillText(s) {
        labels.push(s);
      },
    };
    return {
      width: 0,
      height: 0,
      strokes,
      labels,
      getContext: () => ctx,
      toDataURL: () => "data:image/jpeg;base64,/9j/",
    };
  };
  const rect = { x: 0, y: 0, width: 1600, height: 900 };
  const raw = makeCanvas();
  drawScreen(raw, {}, rect, false, false);
  assert.equal(raw.strokes.length, 0);
  assert.equal(raw.labels.length, 0);

  const gridded = makeCanvas();
  drawScreen(gridded, {}, rect, false, true);
  assert.equal(gridded.strokes.length, 28); // 10 tick batches + 9 vertical + 9 horizontal
  assert.equal(gridded.labels.length, 36); // 100..900 on all 4 edges

  const detail = makeCanvas();
  drawScreen(detail, {}, rect, true, true);
  assert.equal(detail.strokes.length, 0); // close-up crops stay clean

  assert.equal(setOption({}, "screenGrid", false).screenGrid, false);
});

test("powerCommand handles instant media, window, and safe https web shortcuts", () => {
  assert.deepEqual(powerCommand("maximize window", "win32"), {
    action: "maximize",
  });
  assert.deepEqual(powerCommand("volume up", "win32"), {
    action: "media",
    text: "volume_up",
  });
  assert.deepEqual(powerCommand("mute", "win32"), {
    action: "media",
    text: "mute",
  });
  assert.deepEqual(powerCommand("open youtube", "win32"), {
    action: "open_url",
    text: "https://www.youtube.com",
  });
  assert.deepEqual(powerCommand("search youtube for lo-fi beats", "win32"), {
    action: "open_url",
    text: "https://www.youtube.com/results?search_query=lo-fi%20beats",
  });
  assert.deepEqual(powerCommand("google opensky github", "win32"), {
    action: "open_url",
    text: "https://www.google.com/search?q=opensky%20github",
  });
  assert.deepEqual(powerCommand("refresh page", "win32"), {
    action: "press",
    text: "primary+r",
  });
  assert.throws(
    () => validate([{ action: "open_url", text: "javascript:alert(1)" }]),
    /Invalid URL/,
  );
  assert.throws(
    () => validate([{ action: "open_url", text: "http://example.com" }]),
    /Invalid URL/,
  );
  assert.throws(
    () => validate([{ action: "media", text: "format_disk" }]),
    /Unsupported media action/,
  );
  assert.deepEqual(powerCommand("snap left", "win32"), {
    action: "window",
    text: "snap_left",
  });
  assert.deepEqual(powerCommand("snap window right", "win32"), {
    action: "window",
    text: "snap_right",
  });
  assert.deepEqual(powerCommand("restore window", "win32"), {
    action: "window",
    text: "restore",
  });
  assert.deepEqual(powerCommand("show desktop", "win32"), {
    action: "window",
    text: "show_desktop",
  });
  assert.deepEqual(powerCommand("switch to chrome", "win32"), {
    action: "switch_window",
    text: "chrome",
  });
  assert.throws(
    () => validate([{ action: "window", text: "destroy" }]),
    /Unsupported window action/,
  );
  assert.throws(
    () => validate([{ action: "switch_window", text: "../bad" }]),
    /Unsupported window name/,
  );
  assert.deepEqual(powerCommand("what time is it", "win32"), {
    action: "system_info",
    text: "time",
  });
  assert.deepEqual(powerCommand("battery status", "win32"), {
    action: "system_info",
    text: "battery",
  });
  assert.deepEqual(powerCommand("disk space", "win32"), {
    action: "system_info",
    text: "disk",
  });
  assert.deepEqual(powerCommand("system status", "win32"), {
    action: "system_info",
    text: "status",
  });
  assert.throws(
    () => validate([{ action: "system_info", text: "secrets" }]),
    /Unsupported system info query/,
  );
});

test("formatSystemInfo returns instant local PC readouts", () => {
  const fixed = new Date("2026-12-23T14:15:00");
  const mocks = {
    now: fixed,
    battery: () => "Battery 84% (charging / plugged in)",
    memory: () => "Memory 6.0 / 16.0 GB used (38%)",
    disk: () => "C: 2.5 GB free of 242.0 GB",
  };
  assert.match(formatSystemInfo("time", mocks), /2:15|14:15/);
  assert.match(formatSystemInfo("date", mocks), /2026/);
  assert.equal(
    formatSystemInfo("battery", mocks),
    "Battery 84% (charging / plugged in)",
  );
  assert.equal(
    formatSystemInfo("memory", mocks),
    "Memory 6.0 / 16.0 GB used (38%)",
  );
  assert.equal(formatSystemInfo("disk", mocks), "C: 2.5 GB free of 242.0 GB");
  assert.match(formatSystemInfo("status", mocks), /Battery 84%.*C: 2\.5 GB/);
  assert.throws(
    () => formatSystemInfo("passwords", mocks),
    /Unsupported system info query/,
  );
});

test("typeWindowsText batches chunks for fast bulk writing and dictate/write this parse locally", async () => {
  const { typeWindowsText } = require("../app/input-guard");
  const chunks = [];
  const waits = [];
  const longText = "Hello fast world! ".repeat(5).trim();
  await typeWindowsText(
    longText,
    { active: () => 1n, type: (chunk) => chunks.push(chunk) },
    () => {},
    (ms) => waits.push(ms),
    1n,
    { chunkSize: 32, delayMs: 2 },
  );
  assert.equal(chunks.join(""), longText);
  assert.equal(chunks.length, Math.ceil([...longText].length / 32));
  assert.ok(waits.every((ms) => ms === 2));

  assert.deepEqual(local("dictate hello friend", "en", "win32"), {
    action: "type",
    text: "hello friend",
  });
  assert.deepEqual(local("write this: quick test", "en", "win32"), {
    action: "type",
    text: "quick test",
  });
  assert.equal(local("write an email to my boss", "en", "win32"), undefined);
});
