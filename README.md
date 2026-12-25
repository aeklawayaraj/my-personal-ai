# Personal AI

A fast, customizable, free-first Windows voice-and-screen desktop AI assistant built on Electron, Gemini Live (or local LLMs like Ollama/LM Studio), and Win32 automation.

> Based on [Opensky](https://github.com/saadkamal/opensky) (MIT License — original copyright notice preserved in [LICENSE](LICENSE)).
>
> **New here?** Read the step-by-step **[SETUP_GUIDE.md](SETUP_GUIDE.md)** for installation, free API keys, personalized/cloned voices, themes/logos, memory commands, and troubleshooting.

## Highlights

- **100% Free-First:** Works with a free **Gemini API key** (Google AI Studio) or local **Ollama / LM Studio**, plus built-in Gemini voices, offline Windows TTS, or an optional free **Fish Audio** (`s2.1-pro-free`) cloned voice.
- **Privacy-First:** API keys are read from environment variables or stored encrypted on-device — never committed to git. Personal audio clips (`voice/samples/`), TTS caches (`tts-cache/`), settings (`preferences.json`), and memory (`memory.json`) are gitignored.
- **Low-Latency Voice Pipeline:**
  - **Persistent RAM + disk LRU TTS cache** (~0.1 ms RAM / ~3 ms disk for repeated replies).
  - **Overlapped Gemini → TTS prefetch** (starts synthesizing sentence 1 while sentence 2 streams).
  - **Sentence-first playback** with parallel next-sentence prefetch & instant barge-in cancellation (`ttsCancel`).
  - **TLS/DNS pre-warming** for both Gemini Live and custom TTS endpoints.
- **Adaptive Screen Capture:** Consistent active/background frames (`1600` max, JPEG `0.82`) for accurate clicking, crisp zoom crops (`1920` max, `0.92`), and toggleable offscreen `0–1000` coordinate grid.
- **Continuous `Ctrl+Space` Listening:** Press `Ctrl+Space` to summon and start listening immediately across commands until you press it again.
- **Customizable Name, Theme, Personality & Logo:** Change your assistant's name in **Settings → Assistant name**, pick from 6 themes (`Purple`, `Pink`, `Red`, `Blue`, `Green`, `Gold`), and get a matching SVG emblem for each personality (`Bold`, `Calm`, `Playful`, `Minimal`, `Custom`).
- **Permanent Important Memory:** Say `"save this important info: ..."` (or just `"save this important info"` after a reply) to store up to 2,000 important facts locally in `memory.json` (gitignored) while skipping useless chats and blocking passwords/keys.
- **Instant Local Windows Commands (0 ms AI latency):**
  - App launching (`open <app>` via taskbar restore or Windows Search), window & tab shortcuts (`close tab`, `close window`/`Alt+F4`, `new window`/`Ctrl+N`, `F1–F12`, `minimize`/`maximize`/`snap left`/`snap right`/`show desktop`), fast batched typing (`type ...` / `write this: ...`), media & volume keys, safe `https://` web shortcuts, click-and-drag, and instant local system info (`time`, `date`, `battery`, `memory`, `disk`, `status`).

## Voice Cloning & Custom Voices

Go to **Settings → Voice → Voice output → Custom** to connect:

- **Fish Audio** (`https://api.fish.audio/v1/tts?model=s2.1-pro-free`, env var `FISH_API_KEY`) — free tier under fair-use limits.
- **Cartesia** (`https://api.cartesia.ai`, env var `CARTESIA_API_KEY`) — ultra-low-latency cloning (paid plan required for cloning).
- **ElevenLabs** (`https://api.elevenlabs.io`, env var `ELEVENLABS_API_KEY`).
- **Google Colab T4 / local server** — see [voice/README.md](voice/README.md) and [voice/ultron_voice_clone_colab.ipynb](voice/ultron_voice_clone_colab.ipynb).

> **Consent required:** Only clone voices that you own or have explicit permission to use. Never commit personal audio clips, Voice IDs, or API keys.

## Run Locally

```powershell
git clone https://github.com/aeklawayaraj/my-personal-ai.git
cd my-personal-ai
npm install
npm start
```

Set your API keys privately in Windows User environment variables (or configure Gemini in Settings):

```powershell
$k = Read-Host "Paste FISH_API_KEY" -AsSecureString
[Environment]::SetEnvironmentVariable("FISH_API_KEY", [Net.NetworkCredential]::new("", $k).Password, "User")
$k = $null
```

### Tests & Formatting

```powershell
npm run check
# or targeted:
node --test test/ultron-voice.test.js test/windows-jarvis.test.js
```

## License

MIT — see [LICENSE](LICENSE). Built with gratitude on top of [Opensky](https://github.com/saadkamal/opensky) by Saad Kamal and contributors.
