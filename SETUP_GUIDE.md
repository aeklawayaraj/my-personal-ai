# Personal AI — Complete Setup & User Guide

Welcome! This guide walks you through installing **Personal AI**, connecting a **free API key**, adding your own **personalized/cloned voice**, customizing its **name, theme, personality, and logo**, using **permanent memory**, and keeping your private data safe.

---

## Table of Contents

1. [What You Need](#1-what-you-need)
2. [Install & First Launch](#2-install--first-launch)
3. [Get & Add Your Free AI API Key](#3-get--add-your-free-ai-api-key)
4. [Customize Name, Color Theme, Personality & Logo](#4-customize-name-color-theme-personality--logo)
5. [Add a Personalized or Cloned Voice](#5-add-a-personalized-or-cloned-voice)
6. [Permanent Important Memory](#6-permanent-important-memory)
7. [Useful Voice & Typed Commands](#7-useful-voice--typed-commands)
8. [Troubleshooting](#8-troubleshooting)
9. [Privacy & Safety Checklist](#9-privacy--safety-checklist)

---

## 1. What You Need

- **Windows 10/11** (primary target; macOS and Linux also have partial support from upstream Opensky)
- **Node.js 20+** — verify with `node -v`
- **Git** — verify with `git --version`
- **Microphone** (for voice commands; you can also type everything)
- **One free AI key** (no credit card needed):
  - **Google Gemini API key** _(recommended — free tier, supports live voice + screen)_, or
  - **OpenRouter API key** _(optional alternative)_, or
  - **Local LLM** (`Ollama` or `LM Studio`) for fully offline use.

> **Cost:** $0 required. Everything works on free tiers or local models.

---

## 2. Install & First Launch

Open **PowerShell** and run:

```powershell
git clone https://github.com/aeklawayaraj/my-personal-ai.git
cd my-personal-ai
npm install
npm start
```

Wait a few seconds for the **Personal AI** setup window to open.

---

## 3. Get & Add Your Free AI API Key

### Option A — Free Gemini API Key _(Recommended)_

1. Go to **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google account and click **Create API key**.
3. Copy the key.

You can add it in **either** of these two safe ways:

#### Method 1: Paste directly in the Personal AI Setup Screen

1. Launch `npm start`.
2. Paste your key into the **API Key** box on the first screen.
3. Click **Continue**.
   _(The key is stored encrypted on your computer — never in the repository.)_

#### Method 2: Save as a Windows Environment Variable _(Recommended for Developers)_

Run this in PowerShell so the key stays hidden while you paste it:

```powershell
$k = Read-Host "Paste GEMINI_API_KEY" -AsSecureString
[Environment]::SetEnvironmentVariable("GEMINI_API_KEY", [Net.NetworkCredential]::new("", $k).Password, "User")
$k = $null
```

Then restart your terminal (or Personal AI). The setup screen automatically detects `GEMINI_API_KEY` with a green badge — just click **Continue**.

### Option B — OpenRouter Key

1. Create a key at https://openrouter.ai/keys (`sk-or-...`).
2. Paste it into the setup screen **or** set `OPENROUTER_API_KEY` in your Windows User environment the same way as above.

### Option C — Local AI (Offline, No Key)

Install **Ollama** or **LM Studio** and pick it inside **Settings → Your AI → Switch**.

---

## 4. Customize Name, Color Theme, Personality & Logo

On first launch (and anytime in **Settings**), you can make the assistant yours:

- **AI Name:** Pick any name (e.g., `Jarvis`, `Nova`, `Friday`, `Cypher`, `Ultron`). Change it later in **Settings → Assistant name**.
- **Color Themes:** `Purple`, `Pink`, `Red`, `Blue`, `Green`, or `Gold`.
- **Personalities & Matching Logos:** Each personality automatically sets a unique SVG emblem across the floating bar, setup screen, and tray popup menu:

| Personality | Default Color | Emblem File               | Style                                |
| ----------- | ------------- | ------------------------- | ------------------------------------ |
| **Bold**    | Red           | `assets/logo-bold.svg`    | Sharp angular crest & glowing visor  |
| **Calm**    | Blue          | `assets/logo-calm.svg`    | Concentric HUD reactor rings         |
| **Playful** | Pink          | `assets/logo-playful.svg` | Bright 4-point star sparkle & pips   |
| **Minimal** | Green         | `assets/logo-minimal.svg` | Crisp terminal `>_` badge            |
| **Custom**  | Purple        | `assets/logo-custom.svg`  | Orbital rings around a diamond spark |

- **Cursor:** Personal AI keeps a small themed pointer parked calmly in the bottom-right corner. When it clicks something for you, it glides smoothly to the target, taps, and returns home.

---

## 5. Add a Personalized or Cloned Voice

> **Consent & Safety:** Only clone voices you own or have explicit permission to use. Never upload or commit personal audio clips, Voice IDs, or API keys to GitHub.

### Choice 1 — Built-in Gemini Voices _(Easiest, Free, Lowest Latency)_

1. Open **Settings → Voice → Voice output**.
2. Keep **Speak replies** **On**.
3. Pick **Gemini** (or **Auto**).
4. Choose a voice: `Charon`, `Orus`, `Puck`, `Kore`, `Fenrir`, `Aoede`, or `Zephyr`.

### Choice 2 — Windows Offline Voice _(Free, Works Offline)_

1. Open **Settings → Voice → Voice output**.
2. Pick **Windows**.

### Choice 3 — Fish Audio Cloned Voice _(Free Fair-Use Tier)_

#### Step 1: Prepare a Clean Voice Sample

Record **10–30 seconds** of clear speech (quiet room, no background music or echo). Optional cleanup with `ffmpeg`:

```powershell
ffmpeg -i input.mp3 -af "highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11" -ac 1 -ar 24000 voice/samples/reference.wav
ffmpeg -i voice/samples/reference.wav -codec:a libmp3lame -q:a 2 voice/samples/reference.mp3
```

_(Everything in `voice/samples/` is gitignored and stays only on your PC.)_

#### Step 2: Create the Voice & Copy Your Voice ID

1. Create a free account at **Fish Audio**: https://fish.audio
2. Go to **Voice Cloning** and upload your `reference.mp3` (10–30 seconds).
3. After it finishes analyzing, open your voice page and copy its **Voice / Model ID** (the hex string in the voice page URL or ID field).

> **Important privacy note:** On Fish Audio's free plan, created voices are **public** in their library. If you want a **100% private** clone for free, use **Choice 4 (Google Colab T4)** below instead.

#### Step 3: Save Your Fish Audio API Key Privately

1. In Fish Audio dashboard, create an API key.
2. Run this in **PowerShell** (hidden input — never stored in `preferences.json` or Git):

```powershell
$k = Read-Host "Paste FISH_API_KEY" -AsSecureString
[Environment]::SetEnvironmentVariable("FISH_API_KEY", [Net.NetworkCredential]::new("", $k).Password, "User")
$k = $null
```

#### Step 4: Connect Fish Audio Inside Personal AI

1. Restart Personal AI (`npm start`).
2. Open **Settings → Voice → Voice output**.
3. Keep **Speak replies** **On**.
4. Set **Output mode** to **Custom**.
   _(Settings stays open even when you click Chrome to copy/paste!)_
5. Enter these exact values:
   - **Custom TTS URL:**
     - Fast (recommended): `https://api.fish.audio` _(uses `s2.1-pro-free`)_
     - Higher quality (slower): `https://api.fish.audio?model=s3-pro-free`
   - **Voice ID:** paste your Fish Audio Voice ID
   - **API key variable name:** `FISH_API_KEY`
     _(Type the **variable name** `FISH_API_KEY` — do **not** paste your raw secret API key here!)_
6. Click **Save**.

### Choice 4 — Private Voice Clone on Free Google Colab T4 GPU

If you want your voice sample to stay **completely private** without paying:

1. Open [`voice/ultron_voice_clone_colab.ipynb`](voice/ultron_voice_clone_colab.ipynb) in Google Colab.
2. Set **Runtime → Change runtime type → T4 GPU**.
3. Run all cells and upload your 10–15 s `.wav` clip when prompted.
4. Save the printed token in Windows env:
   ```powershell
   $k = Read-Host "Paste ULTRON_TTS_TOKEN" -AsSecureString
   [Environment]::SetEnvironmentVariable("ULTRON_TTS_TOKEN", [Net.NetworkCredential]::new("", $k).Password, "User")
   $k = $null
   ```
5. In **Settings → Voice → Voice output → Custom**:
   - **Custom TTS URL:** paste the printed `https://....trycloudflare.com/tts` URL
   - **Voice ID:** `default`
   - **API key variable name:** `ULTRON_TTS_TOKEN`
   - Click **Save**.

See [`voice/README.md`](voice/README.md) for extra backend options (Cartesia, ElevenLabs, local XTTS-v2 / F5-TTS / Chatterbox).

---

## 6. Permanent Important Memory

Personal AI stores your important info locally at:
`%APPDATA%\Personal AI\memory.json` _(gitignored, never uploaded, never expires)_.

- **Capacity:** Up to **2,000** permanently saved items (`1,000` chars each), placed at the top of every AI session with an 8,000-character protected budget.
- **No useless clutter:** Greetings and filler (`hi`, `ok`, `thanks`, `done`, `how are you`, `bye`, etc.) are automatically skipped and never pushed into the AI prompt.
- **Sensitive info blocked:** Passwords, API keys, OTPs, PINs, CVVs, tokens, and card-length numbers are refused automatically.

### Memory Commands (Voice or Typed)

| What to Say or Type                              | What It Does                                 |
| ------------------------------------------------ | -------------------------------------------- |
| `save this important info: my exam is on May 10` | Saves permanently                            |
| `save this important info` _(no extra text)_     | Saves the previous meaningful message/answer |
| `remember that my favorite editor is VS Code`    | Saves permanently                            |
| `don't forget: dentist on Tuesday`               | Saves permanently                            |
| `what do you remember`                           | Lists your saved important items             |
| `forget dentist`                                 | Deletes matching saved items                 |
| `clear memory`                                   | Wipes all saved memory                       |

_(Normal file commands like `"save this file"` or `"save this document"` are never intercepted.)_

---

## 7. Useful Voice & Typed Commands

- **Listen / Stop:** Press **`Ctrl+Space`** to open and start continuous listening; press **`Ctrl+Space`** again (or say `"stop"` / press `Esc` twice) to stop.
- **Open Apps:** `"open chrome"`, `"open notepad"`, `"open spotify"`, or any installed Windows app.
- **Window & Tab Shortcuts (instant, 0 ms):**
  - `"close tab"` (`Ctrl+W`), `"new tab"` (`Ctrl+T`), `"reopen tab"` (`Ctrl+Shift+T`)
  - `"close window"` (`Alt+F4`), `"new window"` (`Ctrl+N`)
  - `"minimize"`, `"maximize"`, `"snap left"`, `"snap right"`, `"show desktop"`
  - `"fullscreen"` (`F11`), `"task manager"` (`Ctrl+Shift+Esc`), and all `F1–F12` keys
- **Fast Writing & Dictation:** `"type hello world"` or `"write this: <your text>"` uses batched Windows `SendInput` for fast typing.
- **Mouse Actions:** Click, double-click, right-click, scroll, and click-and-drag.
- **Instant System Info:** `"what time is it"`, `"battery"`, `"memory"`, `"disk"`, `"status"`.

---

## 8. Troubleshooting

| Problem                                                            | Fix                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Not listening or speaking after launch**                         | Check **Settings → More → One window only** — turn it **Off** for full-screen voice mode (when On, it requires typing `use this window` first and disables live mic).                                             |
| **Fish Audio isn't speaking / wrong voice**                        | Confirm `ttsMode` is `Custom`, URL is `https://api.fish.audio`, **Voice ID** is filled, **API key variable name** is `FISH_API_KEY`, and `FISH_API_KEY` is set in Windows User env. Then **restart** Personal AI. |
| **Settings closed while copying from Chrome**                      | Fixed in this version — Settings stays open when you switch apps and preserves unsaved fields until you press **Save**, `×`, or Back.                                                                             |
| **`WhisperUnavailable` at `127.0.0.1:8178`**                       | Only applies to non-live models. Select **Gemini Live** (free Gemini key) so it hears your voice directly with no local Whisper server needed.                                                                    |
| **`Cannot find module '@electron/get'`**                           | Delete `node_modules\electron` and run `npm install` again.                                                                                                                                                       |
| **Voice cloning on Fish Audio asks to upgrade for private voices** | Free Fish Audio voices must be **public**. Use **Choice 4 (Google Colab T4)** for a free private clone.                                                                                                           |

---

## 9. Privacy & Safety Checklist

Before pushing your own fork or copy to GitHub:

- Never commit `.env`, `preferences.json`, `memory.json`, `tts-cache/`, `voice/samples/`, `*.wav`, `*.mp3`, API keys, or Voice IDs (all are listed in [`.gitignore`](.gitignore)).
- Run a quick check:
  ```powershell
  git status
  git ls-files | Select-String "preferences|memory\.json|tts-cache|samples|\.env|\.mp3|\.wav"
  ```
  It should return **nothing**.
- Keep the original MIT [`LICENSE`](LICENSE) notice crediting Opensky contributors.
