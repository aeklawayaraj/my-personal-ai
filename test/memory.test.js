const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  Memory,
  MAX_FACTS,
  looksSensitive,
  isUselessChat,
  isMemoryCommand,
  relativeDate,
  handleMemoryCommand,
} = require("../app/memory");

test("Memory saves important info permanently past 100 items and ignores useless chats", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "personal-ai-mem-"));
  const file = path.join(dir, "memory.json");
  const day = 24 * 60 * 60 * 1000;
  let clock = new Date("2026-12-01T10:00:00").getTime();
  try {
    const m1 = new Memory(file, { now: () => clock });
    assert.ok(MAX_FACTS >= 1000);
    for (let i = 1; i <= 150; i++) {
      assert.equal(m1.addFact(`Important item ${i}`).ok, true);
    }
    // Useless chatter is ignored and never stored or injected.
    for (const junk of ["hi", "hello", "ok", "thanks", "how are you", "bye"]) {
      assert.equal(isUselessChat(junk), true);
      assert.equal(m1.addMessage("user", junk, "voice"), false);
    }
    // Non-trivial chat stays in short buffer only, not in default contextPrompt.
    assert.equal(
      m1.addMessage("user", "What is the weather in Tokyo?", "voice"),
      true,
    );
    m1.recordHabit("vscode");
    m1.recordHabit("vscode");

    // Simulate closing and reopening 200 days later (next year).
    clock += 200 * day;
    const m2 = new Memory(file, { now: () => clock });
    assert.equal(m2.summary().facts, 150); // All 150 preserved forever (old cap was 100).
    assert.equal(m2.summary().history, 0); // Old recent buffer expires.
    const prompt = m2.contextPrompt();
    assert.match(prompt, /^Important saved info/);
    assert.match(prompt, /Important item 1\b/);
    assert.match(prompt, /Important item 150\b/);
    assert.match(prompt, /vscode \(2x\)/);
    assert.doesNotMatch(prompt, /weather in Tokyo/);

    // Even when history is present, default contextPrompt omits chats and never drops facts.
    m2.addMessage(
      "user",
      "Random long chat message that should never push out saved facts ".repeat(
        6,
      ),
      "voice",
    );
    const promptAfterChat = m2.contextPrompt();
    assert.match(promptAfterChat, /^Important saved info/);
    assert.match(promptAfterChat, /Important item 150\b/);
    assert.doesNotMatch(promptAfterChat, /Random long chat/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Memory prunes pre-existing useless chats from older memory.json on load", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "personal-ai-mem-"));
  const file = path.join(dir, "memory.json");
  try {
    fs.writeFileSync(
      file,
      JSON.stringify({
        version: 1,
        facts: [{ ts: 1000, text: "My birthday is June 3" }],
        history: [
          { ts: Date.now(), role: "user", text: "hi" },
          { ts: Date.now(), role: "assistant", text: "Done" },
          { ts: Date.now(), role: "user", text: "save this important info" },
        ],
        habits: {},
      }),
    );
    const mem = new Memory(file);
    assert.equal(mem.summary().facts, 1);
    assert.equal(mem.summary().history, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Memory handles 'save this important info' inline, retroactively, and safely", () => {
  const mem = new Memory("");
  assert.equal(looksSensitive("my password is secret123"), true);
  assert.equal(looksSensitive("AIzaSyFakeKeyValue1234567890123456"), true);
  assert.equal(looksSensitive("sk-proj-fakekey123456789012345"), true);
  assert.equal(looksSensitive("my exam is on Friday"), false);

  // Regular file commands must NOT be intercepted as memory.
  assert.equal(handleMemoryCommand("save this file", mem), null);
  assert.equal(handleMemoryCommand("save this document", mem), null);
  assert.equal(isMemoryCommand("save this important info"), true);

  // Sensitive info is refused.
  assert.match(
    handleMemoryCommand("save this important info: my password is 1234", mem),
    /don't store passwords/i,
  );
  assert.equal(mem.summary().facts, 0);

  // Explicit inline important info phrasings.
  assert.match(
    handleMemoryCommand("save this important info: my exam is on May 10", mem),
    /Saved permanently: my exam is on May 10/,
  );
  assert.match(
    handleMemoryCommand(
      "save this important information that my roll number is 42",
      mem,
    ),
    /Saved permanently: my roll number is 42/,
  );
  assert.match(
    handleMemoryCommand("don't forget: dentist on Tuesday", mem),
    /Saved permanently: dentist on Tuesday/,
  );
  assert.match(
    handleMemoryCommand("remember that my favorite editor is VS Code", mem),
    /Saved permanently: my favorite editor is VS Code/,
  );

  // Retroactive save promotes previous meaningful statement or answer.
  mem.addMessage("user", "My Wi-Fi router is on the second floor", "voice");
  assert.match(
    handleMemoryCommand("save this important info", mem),
    /Saved permanently: My Wi-Fi router is on the second floor/,
  );
  mem.addMessage("user", "What is the boiling point of ethanol?", "voice");
  mem.addMessage(
    "assistant",
    "Ethanol boils at 78.37 degrees Celsius at standard pressure.",
    "ai",
  );
  assert.match(
    handleMemoryCommand("save this important info please", mem),
    /Saved permanently: Ethanol boils at 78\.37/,
  );

  // onlyWrite ignores read queries (used for Gemini Live post-turn hook).
  assert.equal(
    handleMemoryCommand("what do you remember", mem, { onlyWrite: true }),
    null,
  );
  assert.match(
    handleMemoryCommand("what do you remember", mem),
    /my exam is on May 10/,
  );
  assert.match(handleMemoryCommand("forget dentist", mem), /Forgot 1/);
  assert.match(handleMemoryCommand("clear memory", mem), /Cleared all/);
  assert.deepEqual(mem.summary(), { facts: 0, history: 0, habits: 0 });
});

test("relativeDate formats today, yesterday, days ago, and older dates cleanly", () => {
  const now = new Date("2026-12-25T12:00:00").getTime();
  assert.match(relativeDate(now - 3600000, now), /^Today /);
  assert.match(
    relativeDate(new Date("2026-12-24T09:00:00").getTime(), now),
    /^Yesterday /,
  );
  assert.equal(
    relativeDate(new Date("2026-12-22T09:00:00").getTime(), now),
    "3d ago",
  );
  assert.match(
    relativeDate(new Date("2026-11-20T09:00:00").getTime(), now),
    /\b(?:Nov 20|20 Nov)\b/,
  );
});
