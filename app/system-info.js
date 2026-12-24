const os = require("node:os");
const fs = require("node:fs");

const systemInfoKinds = new Set([
  "time",
  "date",
  "battery",
  "memory",
  "disk",
  "status",
]);

let powerStatusFn;
function readBatteryWindows() {
  try {
    powerStatusFn ??= require("koffi")
      .load("kernel32.dll")
      .func("int GetSystemPowerStatus(void *)");
    // SYSTEM_POWER_STATUS: ACLineStatus (0), BatteryFlag (1), BatteryLifePercent (2)
    const buf = Buffer.alloc(12);
    if (!powerStatusFn(buf)) return null;
    const ac = buf.readUInt8(0);
    const flag = buf.readUInt8(1);
    const pct = buf.readUInt8(2);
    if (flag === 128 || pct > 100) return "No battery detected (plugged in)";
    const state =
      ac === 1 ? "charging / plugged in" : ac === 0 ? "on battery" : "unknown";
    return `Battery ${pct}% (${state})`;
  } catch {
    return null;
  }
}

function readDisk(target = process.platform === "win32" ? "C:\\" : "/") {
  try {
    const stat = fs.statfsSync(target);
    const freeGB = (stat.bavail * stat.bsize) / 1024 ** 3;
    const totalGB = (stat.blocks * stat.bsize) / 1024 ** 3;
    const label = target.replace(/\\$/, "");
    return `${label} ${freeGB.toFixed(1)} GB free of ${totalGB.toFixed(1)} GB`;
  } catch {
    return null;
  }
}

function readMemory() {
  const total = os.totalmem();
  const used = total - os.freemem();
  const pct = total > 0 ? Math.round((used / total) * 100) : 0;
  const gb = (bytes) => (bytes / 1024 ** 3).toFixed(1);
  return `Memory ${gb(used)} / ${gb(total)} GB used (${pct}%)`;
}

function formatSystemInfo(
  kind,
  {
    now = new Date(),
    battery = () =>
      process.platform === "win32" ? readBatteryWindows() : null,
    disk = readDisk,
    memory = readMemory,
  } = {},
) {
  if (!systemInfoKinds.has(kind)) throw Error("Unsupported system info query");
  if (kind === "time") {
    return now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  if (kind === "date") {
    return now.toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }
  if (kind === "battery") {
    return battery() || "Battery status unavailable";
  }
  if (kind === "memory") return memory();
  if (kind === "disk") return disk() || "Disk status unavailable";
  const parts = [
    now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
    battery(),
    memory(),
    disk(),
  ].filter(Boolean);
  return parts.join(" · ");
}

module.exports = { systemInfoKinds, formatSystemInfo };
