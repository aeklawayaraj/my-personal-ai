// Persistent local memory for Personal AI.
// Saved strictly on this computer in memory.json (gitignored, never synced).
const fs = require("node:fs");
const path = require("node:path");

const MAX_HISTORY = 500;
const MAX_FACTS = 100;
const MAX_TEXT = 400;
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days (~6 months)

const SENSITIVE_PATTERN =
  /\b(?:AQ\.A[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{16,}|xi_[A-Za-z0-9_-]{16,}|(?:password|passwd|passcode|otp|pin|cvv|secret|api[ _-]?key|bearer|access[ _-]?token)\s*(?:is|=|:)\s*\S+|\d{13,19})\b/i;

function looksSensitive(text) {
  return typeof text === "string" && SENSITIVE_PATTERN.test(text);
}

function cleanText(raw, limit = MAX_TEXT) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, limit);
}

function emptyMemory() {
  return { version: 1, facts: [], history: [], habits: {} };
}

function relativeDate(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return "";
  const d = new Date(ts);
  const n = new Date(now);
  const dayDiff = Math.floor(
    (new Date(n.getFullYear(), n.getMonth(), n.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) /
      86400000,
  );
  const hm = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (dayDiff <= 0) return `Today ${hm}`;
  if (dayDiff === 1) return `Yesterday ${hm}`;
  if (dayDiff < 7) return `${dayDiff}d ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

class Memory {
  constructor(filePath, { now = () => Date.now() } = {}) {
    this.filePath = filePath;
    this.now = now;
    this.data = emptyMemory();
    this.load();
  }
  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (raw && typeof raw === "object") {
        this.data = {
          version: 1,
          facts: Array.isArray(raw.facts) ? raw.facts.slice(-MAX_FACTS) : [],
          history: Array.isArray(raw.history)
            ? raw.history.slice(-MAX_HISTORY)
            : [],
          habits:
            raw.habits && typeof raw.habits === "object" ? raw.habits : {},
        };
      }
      this.prune();
    } catch {
      this.data = emptyMemory();
    }
  }
  save() {
    if (!this.filePath) return;
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmp = this.filePath + "." + process.pid + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2) + "\n", "utf8");
      fs.renameSync(tmp, this.filePath);
    } catch {}
  }
  prune() {
    const cutoff = this.now() - MAX_AGE_MS;
    this.data.history = this.data.history
      .filter(
        (h) =>
          h &&
          typeof h.text === "string" &&
          h.text.trim() &&
          (!h.ts || h.ts >= cutoff),
      )
      .slice(-MAX_HISTORY);
    this.data.facts = this.data.facts
      .filter((f) => f && typeof f.text === "string" && f.text.trim())
      .slice(-MAX_FACTS);
  }
  addMessage(role, rawText, source = "chat") {
    const text = cleanText(rawText);
    if (!text || text.length < 2 || looksSensitive(text)) return false;
    if (
      /^(?:done|listening…?|stopped|paused\b|cancelled|ok)$/i.test(text) &&
      role === "assistant"
    )
      return false;
    const last = this.data.history.at(-1);
    if (
      last &&
      last.role === role &&
      last.text === text &&
      this.now() - (last.ts || 0) < 5000
    )
      return false;
    this.data.history.push({ ts: this.now(), role, text, source });
    if (this.data.history.length > MAX_HISTORY)
      this.data.history = this.data.history.slice(-MAX_HISTORY);
    this.save();
    return true;
  }
  recordHabit(rawName) {
    const key = cleanText(rawName, 64).toLowerCase();
    if (!key || looksSensitive(key)) return;
    this.data.habits[key] = (this.data.habits[key] || 0) + 1;
    const entries = Object.entries(this.data.habits)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40);
    this.data.habits = Object.fromEntries(entries);
    this.save();
  }
  addFact(rawText) {
    const text = cleanText(rawText, 240);
    if (!text) return { ok: false, reason: "empty" };
    if (looksSensitive(text)) return { ok: false, reason: "sensitive" };
    const lower = text.toLowerCase();
    const existing = this.data.facts.find(
      (f) => f.text.toLowerCase() === lower,
    );
    if (existing) {
      existing.ts = this.now();
    } else {
      this.data.facts.push({ ts: this.now(), text });
      if (this.data.facts.length > MAX_FACTS)
        this.data.facts = this.data.facts.slice(-MAX_FACTS);
    }
    this.save();
    return { ok: true, text };
  }
  forget(rawQuery) {
    const q = cleanText(rawQuery, 120).toLowerCase();
    if (!q) return 0;
    const beforeFacts = this.data.facts.length;
    this.data.facts = this.data.facts.filter(
      (f) => !f.text.toLowerCase().includes(q),
    );
    const beforeHist = this.data.history.length;
    this.data.history = this.data.history.filter(
      (h) => !h.text.toLowerCase().includes(q),
    );
    const removed =
      beforeFacts -
      this.data.facts.length +
      (beforeHist - this.data.history.length);
    if (removed > 0) this.save();
    return removed;
  }
  clear() {
    this.data = emptyMemory();
    this.save();
  }
  summary() {
    return {
      facts: this.data.facts.length,
      history: this.data.history.length,
      habits: Object.keys(this.data.habits).length,
    };
  }
  listFacts(limit = 10) {
    return this.data.facts.slice(-limit).reverse();
  }
  recentChats(limit = 8) {
    return this.data.history.slice(-limit);
  }
  contextPrompt({ maxChars = 1400, maxFacts = 15, maxHistory = 12 } = {}) {
    const parts = [];
    const facts = this.data.facts.slice(-maxFacts);
    if (facts.length) {
      parts.push("Saved facts about the user:");
      for (const f of facts) parts.push("- " + f.text);
    }
    const habits = Object.entries(this.data.habits)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    if (habits.length) {
      parts.push(
        "Frequently used apps/commands: " +
          habits.map(([k, n]) => `${k} (${n}x)`).join(", "),
      );
    }
    const recent = this.data.history.slice(-maxHistory);
    if (recent.length) {
      parts.push("Recent conversation memory (across sessions):");
      const now = this.now();
      for (const item of recent) {
        const who = item.role === "assistant" ? "Assistant" : "User";
        parts.push(
          `[${relativeDate(item.ts, now)}] ${who}: ${item.text.slice(0, 140)}`,
        );
      }
    }
    const joined = parts.join("\n");
    return joined.length <= maxChars
      ? joined
      : joined.slice(joined.length - maxChars);
  }
}

function handleMemoryCommand(rawInput, memory) {
  if (!memory || typeof rawInput !== "string") return null;
  const text = rawInput
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim();
  if (!text) return null;

  const rememberMatch =
    /^(?:remember(?: that)?|save to memory:?|note that)\s+([\s\S]+)$/i.exec(
      text,
    );
  if (rememberMatch) {
    const res = memory.addFact(rememberMatch[1]);
    if (!res.ok)
      return res.reason === "sensitive"
        ? "I don't store passwords, keys, or codes in memory."
        : null;
    return `Remembered: ${res.text}`;
  }

  if (
    /^(?:clear (?:all )?(?:memory|memories|chat history)|forget everything)$/i.test(
      text,
    )
  ) {
    memory.clear();
    return "Cleared all saved memory and past chats.";
  }

  const forgetMatch = /^(?:forget(?: about| that)?)\s+([\s\S]+)$/i.exec(text);
  if (forgetMatch) {
    const q = forgetMatch[1].trim();
    const count = memory.forget(q);
    return count > 0
      ? `Forgot ${count} matching ${count === 1 ? "item" : "items"}.`
      : `Nothing matching "${q}" was in memory.`;
  }

  if (
    /^(?:what do you remember(?: about me)?|show (?:my )?memor(?:y|ies)|list memor(?:y|ies))$/i.test(
      text,
    )
  ) {
    const facts = memory.listFacts(8);
    if (!facts.length) return "I don't have any saved memories yet.";
    return "I remember: " + facts.map((f) => f.text).join("; ");
  }

  if (
    /^(?:last command|previous command|what did i (?:just )?(?:say|ask)(?: before)?|previous chat|past chats?|recent chats?|what did we talk about)$/i.test(
      text,
    )
  ) {
    const items = memory.recentChats(6);
    if (!items.length) return "No previous chats saved yet.";
    const now = memory.now();
    return items
      .map(
        (m) =>
          `${relativeDate(m.ts, now)} — ${m.role === "assistant" ? "AI" : "You"}: ${m.text}`,
      )
      .join(" | ");
  }

  return null;
}

module.exports = {
  Memory,
  looksSensitive,
  relativeDate,
  handleMemoryCommand,
};
