// Persistent local memory for Personal AI.
// Saved strictly on this computer in memory.json (gitignored, never synced).
// Only explicitly saved important info is kept permanently and sent to the AI.
const fs = require("node:fs");
const path = require("node:path");

const MAX_HISTORY = 50;
const MAX_FACTS = 2000;
const MAX_FACT_TEXT = 1000;
const MAX_TEXT = 400;
const MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000; // 180 days for short recent buffer only

const SENSITIVE_PATTERN =
  /\b(?:AQ\.A[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{16,}|xi_[A-Za-z0-9_-]{16,}|(?:password|passwd|passcode|otp|pin|cvv|secret|api[ _-]?key|bearer|access[ _-]?token)\s*(?:is|=|:)\s*\S+|\d{13,19})\b/i;

const USELESS_CHAT_PATTERN =
  /^(?:hi+|he+y+|hello+|yo+|hola|sup|hii+|thanks?|thank you|thx|ty|ok(?:ay)?|kk|k|yes|yeah|yep|yup|no|nope|nah|sure|alright|cool|nice|great|good|fine|awesome|got it|understood|sounds good|no problem|you'?re welcome|bye+|goodbye|see ya|good morning|good afternoon|good evening|good night|how are you(?: doing)?|what'?s up|whats up|test(?:ing)?|hello there|hey there|done|listening…?|stopped|paused\b.*|cancelled|opened|closed|minimized|maximized|dragged|scrolled|clicked|copied|pasted|saved|please|sorry|never ?mind|hmm+|uh+|um+|oh+|ah+)[.!?…]*$/i;

const IMPORTANT_SAVE_RE =
  /^(?:(?:always\s+)?remember(?:\s+(?:this|that)(?:\s+(?:very\s+)?important(?:\s+(?:info|information|fact|note|detail))?)?)?|(?:save|store|keep)\s+(?:this|that|it)(?:\s+as)?(?:\s+(?:very\s+)?important(?:\s+(?:info|information|fact|note|detail))?|\s+(?:info|information|fact|note|detail)|\s+(?:to|in)\s+memory)|(?:save|store)\s+(?:very\s+)?important(?:\s+(?:info|information|fact|note|detail))?|save\s+to\s+memory|note\s+(?:that|this(?:\s+down)?)|keep\s+(?:this|that)\s+in\s+mind|don'?t\s+forget|do\s+not\s+forget|mark\s+(?:this|that)\s+as\s+important|important(?:\s+info|\s+information|\s+note|\s+fact)?\s*:)(?:(?:\s+that\b|\s*[:,-]\s*|\s+)([\s\S]*)|(\s*))$/i;

const CLEAR_RE =
  /^(?:clear (?:all )?(?:memory|memories|chat history|important info)|forget everything)$/i;

const FORGET_RE = /^(?:forget(?: about| that)?)\s+([\s\S]+)$/i;

const LIST_RE =
  /^(?:what do you remember(?: about me)?|show (?:my )?(?:memor(?:y|ies)|saved (?:info|information|facts)|important (?:info|information|facts))|list (?:my )?(?:memor(?:y|ies)|saved (?:info|information|facts)|important (?:info|information|facts)))$/i;

const LAST_CHAT_RE =
  /^(?:last command|previous command|what did i (?:just )?(?:say|ask)(?: before)?|previous chat|past chats?|recent chats?|what did we talk about)$/i;

function looksSensitive(text) {
  return typeof text === "string" && SENSITIVE_PATTERN.test(text);
}

function cleanText(raw, limit = MAX_TEXT) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, limit);
}

function isUselessChat(rawText) {
  const text = cleanText(rawText, MAX_FACT_TEXT);
  if (!text || text.length < 3) return true;
  if (USELESS_CHAT_PATTERN.test(text)) return true;
  return false;
}

function isMemoryCommand(rawText) {
  const text = cleanText(rawText, MAX_FACT_TEXT)
    .replace(/[.!?]+$/g, "")
    .trim();
  if (!text) return false;
  return (
    IMPORTANT_SAVE_RE.test(text) ||
    CLEAR_RE.test(text) ||
    FORGET_RE.test(text) ||
    LIST_RE.test(text) ||
    LAST_CHAT_RE.test(text)
  );
}

function emptyMemory() {
  return { version: 2, facts: [], history: [], habits: {} };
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
    this.lastUser = "";
    this.lastAssistant = "";
    this.load();
  }
  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
      if (raw && typeof raw === "object") {
        this.data = {
          version: 2,
          facts: Array.isArray(raw.facts) ? raw.facts.slice(-MAX_FACTS) : [],
          history: Array.isArray(raw.history)
            ? raw.history.slice(-MAX_HISTORY)
            : [],
          habits:
            raw.habits && typeof raw.habits === "object" ? raw.habits : {},
        };
      }
      const before = this.data.history.length;
      this.prune();
      if (this.data.history.length !== before) this.save();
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
          !isUselessChat(h.text) &&
          !isMemoryCommand(h.text) &&
          (!h.ts || h.ts >= cutoff),
      )
      .slice(-MAX_HISTORY);
    // Important saved facts never expire automatically.
    this.data.facts = this.data.facts
      .filter((f) => f && typeof f.text === "string" && f.text.trim())
      .slice(-MAX_FACTS);
  }
  addMessage(role, rawText, source = "chat") {
    const text = cleanText(rawText, MAX_TEXT);
    if (
      !text ||
      looksSensitive(text) ||
      isUselessChat(text) ||
      isMemoryCommand(text)
    )
      return false;
    if (role === "user") this.lastUser = text;
    else if (role === "assistant") this.lastAssistant = text;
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
  lastImportantCandidate() {
    const userText =
      this.lastUser ||
      [...this.data.history].reverse().find((h) => h.role === "user")?.text ||
      "";
    const assistantText =
      this.lastAssistant ||
      [...this.data.history].reverse().find((h) => h.role === "assistant")
        ?.text ||
      "";
    if (userText && !userText.endsWith("?") && !isUselessChat(userText))
      return userText;
    if (assistantText && assistantText.length >= 16) return assistantText;
    if (userText && !isUselessChat(userText)) return userText;
    return "";
  }
  addFact(rawText, source = "user") {
    const text = cleanText(rawText, MAX_FACT_TEXT);
    if (!text) return { ok: false, reason: "empty" };
    if (looksSensitive(text)) return { ok: false, reason: "sensitive" };
    const lower = text.toLowerCase();
    const existing = this.data.facts.find(
      (f) => f.text.toLowerCase() === lower,
    );
    if (existing) {
      existing.ts = this.now();
    } else {
      this.data.facts.push({ ts: this.now(), text, important: true, source });
      if (this.data.facts.length > MAX_FACTS)
        this.data.facts = this.data.facts.slice(-MAX_FACTS);
    }
    this.save();
    return { ok: true, text, total: this.data.facts.length };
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
    this.lastUser = "";
    this.lastAssistant = "";
    this.save();
  }
  summary() {
    return {
      facts: this.data.facts.length,
      history: this.data.history.length,
      habits: Object.keys(this.data.habits).length,
    };
  }
  listFacts(limit = 50) {
    return this.data.facts.slice(-limit).reverse();
  }
  recentChats(limit = 8) {
    return this.data.history.slice(-limit);
  }
  contextPrompt({
    maxChars = 8000,
    maxFacts = MAX_FACTS,
    includeHistory = false,
    maxHistory = 6,
  } = {}) {
    const blocks = [];
    let used = 0;

    // Saved important info always goes first and is never pushed out by chats.
    const facts = this.data.facts.slice(-maxFacts);
    if (facts.length) {
      const header = "Important saved info (always remember permanently):";
      const lines = [];
      let budget = Math.max(0, maxChars - header.length - 1);
      for (let i = facts.length - 1; i >= 0; i--) {
        const line = "- " + facts[i].text;
        const cost = line.length + 1;
        if (lines.length > 0 && cost > budget) break;
        if (cost <= budget || lines.length === 0) {
          lines.push(line.slice(0, Math.max(0, budget || maxChars)));
          budget -= Math.min(cost, budget);
        }
      }
      lines.reverse();
      const factBlock = header + "\n" + lines.join("\n");
      blocks.push(factBlock);
      used += factBlock.length;
    }

    const habits = Object.entries(this.data.habits)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    if (habits.length) {
      const habitBlock =
        "Frequently used apps/commands: " +
        habits.map(([k, n]) => `${k} (${n}x)`).join(", ");
      if (used + habitBlock.length + 1 <= maxChars) {
        blocks.push(habitBlock);
        used += habitBlock.length + 1;
      }
    }

    if (includeHistory && this.data.history.length) {
      const recent = this.data.history.slice(-maxHistory);
      const now = this.now();
      const header = "Recent conversation memory:";
      const lines = recent.map((item) => {
        const who = item.role === "assistant" ? "Assistant" : "User";
        return `[${relativeDate(item.ts, now)}] ${who}: ${item.text.slice(0, 140)}`;
      });
      const histBlock = header + "\n" + lines.join("\n");
      if (used + histBlock.length + 1 <= maxChars) blocks.push(histBlock);
    }

    return blocks.join("\n");
  }
}

function handleMemoryCommand(
  rawInput,
  memory,
  { onlyWrite = false, source = "user" } = {},
) {
  if (!memory || typeof rawInput !== "string") return null;
  const text = rawInput
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim();
  if (!text) return null;

  const saveMatch = IMPORTANT_SAVE_RE.exec(text);
  if (saveMatch) {
    let payload = (saveMatch[1] || "").trim();
    if (/^please$/i.test(payload)) payload = "";
    else payload = payload.replace(/\s+please$/i, "").trim();
    if (!payload) payload = memory.lastImportantCandidate();
    if (!payload)
      return onlyWrite
        ? null
        : "Tell me what important info to save, like: save this important info: ...";
    const res = memory.addFact(payload, source);
    if (!res.ok)
      return res.reason === "sensitive"
        ? "I don't store passwords, keys, or codes in memory."
        : null;
    return `Saved permanently: ${res.text}`;
  }

  if (CLEAR_RE.test(text)) {
    memory.clear();
    return "Cleared all saved memory and past chats.";
  }

  const forgetMatch = FORGET_RE.exec(text);
  if (forgetMatch) {
    const q = forgetMatch[1].trim();
    const count = memory.forget(q);
    return count > 0
      ? `Forgot ${count} matching ${count === 1 ? "item" : "items"}.`
      : `Nothing matching "${q}" was in memory.`;
  }

  if (onlyWrite) return null;

  if (LIST_RE.test(text)) {
    const total = memory.summary().facts;
    const facts = memory.listFacts(20);
    if (!facts.length) return "I don't have any saved important info yet.";
    const shown = facts.map((f) => f.text).join("; ");
    return total > facts.length
      ? `I have ${total} saved items (showing latest ${facts.length}): ${shown}`
      : `I remember (${total}): ${shown}`;
  }

  if (LAST_CHAT_RE.test(text)) {
    const items = memory.recentChats(6);
    if (!items.length) return "No previous commands saved yet.";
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
  MAX_FACTS,
  looksSensitive,
  isUselessChat,
  isMemoryCommand,
  relativeDate,
  handleMemoryCommand,
};
