# Voice Cloning Setup

> **Consent:** Only clone voices you own or have explicit permission to use.
> Personal reference clips placed in `voice/samples/` are gitignored and never committed.

## Prepare a Reference Clip

Record **10–30 seconds** of clean, quiet speech (no music, echo, or background noise) and convert to mono `24 kHz` WAV/MP3:

```powershell
ffmpeg -i input.mp3 -af "highpass=f=80,afftdn=nf=-25,loudnorm=I=-16:TP=-1.5:LRA=11" -ac 1 -ar 24000 voice/samples/reference.wav
ffmpeg -i voice/samples/reference.wav -codec:a libmp3lame -q:a 2 voice/samples/reference.mp3
```

---

## Pick Your Backend

### 1. Fish Audio *(Free `$0` fair-use tier)*
1. Upload `voice/samples/reference.mp3` to Fish Audio Voice Cloning and copy the **Voice / Reference ID**.
2. Save your API key privately in your Windows User environment as `FISH_API_KEY`.
3. In **Settings → Voice → Voice output**:
   - **Speak replies:** On
   - **Output mode:** `Custom`
   - **Custom TTS URL:** `https://api.fish.audio/v1/tts?model=s2.1-pro-free` *(or `?model=s3-pro-free` / `?model=s3-pro`)*
   - **Voice ID:** `<your Voice ID>`
   - **API key variable name:** `FISH_API_KEY`
   - Click **Save**.

> Note: On Fish Audio's free plan, newly created voices are **public** in the library. For a fully private clone, use Option 3 (Google Colab T4).

### 2. Cartesia *(Sub-second — paid plan required for cloning)*
1. Upload `voice/samples/reference.mp3` to Cartesia Instant Voice Cloning and copy the **Voice ID**.
2. Save `CARTESIA_API_KEY` in your Windows User environment.
3. In **Settings → Voice → Voice output**:
   - **Custom TTS URL:** `https://api.cartesia.ai`
   - **Voice ID:** `<your Cartesia Voice ID>`
   - **API key variable name:** `CARTESIA_API_KEY`

### 3. Google Colab T4 *(Free & Private GPU)*
1. Open [ultron_voice_clone_colab.ipynb](ultron_voice_clone_colab.ipynb) in Google Colab (**Runtime → Change runtime type → T4 GPU**).
2. Run all cells and upload your `10–15 s` reference `.wav` clip when prompted.
3. Set Windows User env `ULTRON_TTS_TOKEN` to the printed token, then paste the printed `https://....trycloudflare.com/tts` URL into **Settings → Voice → Voice output → Custom**.
