const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { statSync, realpathSync } = require("node:fs");
const { win32: path } = require("node:path");

const office = (exe) => [
  "Microsoft Office/root/Office16/" + exe,
  "Microsoft Office/Office16/" + exe,
];
const chrome = "Google/Chrome/Application/chrome.exe";
const apps = {
  chrome: { label: "Google Chrome", paths: [chrome], user: chrome },
  edge: {
    label: "Microsoft Edge",
    paths: ["Microsoft/Edge/Application/msedge.exe"],
  },
  word: { label: "Word", paths: office("WINWORD.EXE") },
  excel: { label: "Excel", paths: office("EXCEL.EXE") },
  vscode: {
    label: "VS Code",
    paths: ["Microsoft VS Code/Code.exe"],
    user: "Programs/Microsoft VS Code/Code.exe",
  },
  whatsapp: {
    label: "WhatsApp",
    id: "5319275A.WhatsAppDesktop_cv1g1gvanyjgm!App",
  },
  teams: { label: "Teams", id: "MSTeams_8wekyb3d8bbwe!MSTeams" },
};
const windowsApps = Object.freeze(Object.keys(apps));

function isFile(file) {
  try {
    // Do not follow an install directory or executable redirected elsewhere.
    return (
      statSync(file).isFile() &&
      realpathSync.native(file).toLowerCase() === file.toLowerCase()
    );
  } catch {
    return false;
  }
}

let getPackages;
function registered(family) {
  // A size query checks registration for this user without listing their apps.
  getPackages ??= require("koffi")
    .load("kernel32.dll")
    .func(
      "int GetPackagesByPackageFamily(const char16_t *, void *, void *, void *, void *)",
    );
  const count = Buffer.alloc(4);
  const result = getPackages(family, count, null, Buffer.alloc(4), null);
  return result === 122 && count.readUInt32LE() > 0; // ERROR_INSUFFICIENT_BUFFER
}

// No PATH search. Only fixed locations or an exact packaged app ID can launch.
async function openWindowsApp(
  name,
  {
    env = process.env,
    exists = isFile,
    installed = registered,
    run = spawn,
  } = {},
) {
  if (!windowsApps.includes(name)) throw Error("Unsupported app");
  const app = apps[name];
  const candidates = [];
  const add = (root, relative) => {
    if (/^[a-z]:[\\/]/i.test(root) && !root.split(/[\\/]/).includes(".."))
      candidates.push(path.join(root, relative));
  };
  const args = [];
  if (app.id) {
    try {
      if (installed(app.id.split("!")[0])) add(env.SystemRoot, "explorer.exe");
    } catch {
      throw Error("Could not check whether " + app.label + " is installed.");
    }
    args.push("shell:AppsFolder\\" + app.id);
  } else {
    for (const root of new Set([
      env.ProgramFiles,
      env.ProgramW6432,
      env["ProgramFiles(x86)"],
    ]))
      for (const relative of app.paths) add(root, relative);
    if (app.user) add(env.LOCALAPPDATA, app.user);
  }
  const file = candidates.find(exists);
  if (!file)
    throw Error(
      app.label + " was not found in a standard Windows installation.",
    );
  try {
    const child = run(file, args, {
      detached: true,
      stdio: "ignore",
      shell: false,
    });
    await once(child, "spawn");
    child.unref();
    // Store apps use Explorer to launch. It isn't the app that should get input.
    if (!app.id) return path.basename(file);
  } catch {
    // A spawn error can contain the user's full installation path.
    throw Error("Could not open " + app.label + ".");
  }
}

const safeAppQuery = /^[a-zA-Z0-9][a-zA-Z0-9 ._+&-]{0,63}$/;
function sanitizeAppQuery(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (
    !cleaned ||
    cleaned.includes("..") ||
    !safeAppQuery.test(cleaned) ||
    /^(?:https?|file|ms-|cmd|powershell|pwsh):/i.test(cleaned)
  )
    return null;
  return cleaned;
}

// First bring a matching taskbar/open window to the front; otherwise open
// Windows Search (Win key), type the sanitized name (SendInput, no shell),
// and press Enter to launch the first result.
async function openViaWindowsSearch(
  rawQuery,
  {
    driver,
    delay = (ms) => require("node:timers/promises").setTimeout(ms),
    findWindow = driver?.findWindowByTitle,
    restoreWindow = driver?.restore,
  } = {},
) {
  const query = sanitizeAppQuery(rawQuery);
  if (!query) throw Error("Unsupported app name.");
  if (typeof findWindow === "function" && typeof restoreWindow === "function") {
    const match = findWindow(query);
    if (match?.window) {
      restoreWindow(match.window);
      return { method: "taskbar", title: match.title || query };
    }
  }
  if (!driver?.key || !driver?.type)
    throw Error("Windows Search launch is unavailable.");
  // VK_LWIN (0x5B) opens Start/Search cleanly without a shell process.
  driver.key(0x5b, true);
  driver.key(0x5b, false);
  await delay(200);
  driver.type(query);
  await delay(360);
  // VK_RETURN (0x0D) launches the first Search result.
  driver.key(0x0d, true);
  driver.key(0x0d, false);
  return { method: "search", query };
}

module.exports = {
  windowsApps,
  openWindowsApp,
  sanitizeAppQuery,
  openViaWindowsSearch,
};
