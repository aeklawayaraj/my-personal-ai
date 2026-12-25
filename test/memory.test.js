const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  Memory,
  looksSensitive,
  relativeDate,
  handleMemoryCommand,
} = require("../app/memory");

test("Memory persists facts, habits, and chats across restarts and months", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "personal-ai-mem-"));
  const file = path.join(dir, "memory.json");
  const day = 24 * 60 * 60 * 1000;
  let clock = new Date("2026-12-01T10:00:00").getTime();
  try {
    const m1 = new Memory(file, { now: () => clock });
    assert.equal(m1.addFact("My favorite editor is VS Code").ok, true);
    assert.equal(m1.addMessage("user", "Open VS Code", "voice"), true);
    assert.equal(m1.addMessage("assistant", "Opened VS Code", "local"), true);
    m1.recordHabit("vscode");
    m1.recordHabit("vscode");

    // Simulate closing and reopening 32 days later (next month).
    clock += 32 * day;
    const m2 = new Memory(file, { now: () => clock });
    assert.equal(m2.summary().facts, 1);
    assert.equal(m2.summary().history, 2);
    assert.equal(m2.summary().habits, 1);
    const prompt = m2.contextPrompt();
    assert.match(prompt, /VS Code/);
    assert.match(prompt, /vscode \(2x\)/);
    assert.match(prompt, /Open VS Code/);
    assert.match(prompt, /\b(?:Dec 1|1 Dec)\b/);

    // Messages older than 180 days are pruned; recent ones remain.
    clock += 200 * day;
    const m3 = new Memory(file, { now: () => clock });
    assert.equal(m3.summary().history, 0);
    assert.equal(m3.summary().facts, 1); // Saved facts never expire unless forgotten.
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("Memory blocks sensitive data and supports voice/text memory commands", () => {
  const mem = new Memory("");
  assert.equal(looksSensitive("my password is secret123"), true);
  assert.equal(looksSensitive("AIzaSyFakeKeyValue1234567890123456"), true);
  assert.equal(looksSensitive("sk-proj-fakekey123456789012345"), true);
  assert.equal(looksSensitive("my exam is on Friday"), false);

  assert.match(
    handleMemoryCommand("remember my password is 1234", mem),
    /don't store passwords/i,
  );
  assert.equal(mem.summary().facts, 0);

  assert.match(
    handleMemoryCommand("remember that my exam is on Friday", mem),
    /Remembered: my exam is on Friday/,
  );
  assert.match(
    handleMemoryCommand("what do you remember", mem),
    /my exam is on Friday/,
  );
  mem.addMessage("user", "Open YouTube", "voice");
  assert.match(handleMemoryCommand("last command", mem), /Open YouTube/);

  assert.match(handleMemoryCommand("forget exam", mem), /Forgot 1/);
  assert.equal(mem.summary().facts, 0);

  mem.addMessage("user", "Still here", "text");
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
