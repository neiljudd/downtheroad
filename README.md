# Down the Road

First-run web app: neighbourhood stories read aloud for older listeners, with a simple Family settings screen.

## Run

```bash
cd down-the-road
npm install
npm run dev
```

Open the URL Vite prints (default [http://localhost:5174](http://localhost:5174)).

## Text-to-speech (free)

This build uses the **browser Web Speech API** (`speechSynthesis`):

- Free, no API key, no server
- Voice quality depends on what the browser exposes
- **Microsoft Edge on Windows** usually has the best free “Natural” / neural voices
- The Listener screen includes a voice picker — choose a name containing **Natural** if you see one
- Stories are spoken sentence-by-sentence at a gentle pace

Chrome often only offers older robotic system voices. That is a browser/OS limit, not the app “sounding bad on purpose.”

### Later options (if you outgrow built-in voices)

| Service | Cost shape | Notes |
|---------|------------|--------|
| Web Speech API (current) | Free | Best for MVP |
| Google Cloud TTS | Free tier then pay | Needs API key; higher quality |
| Amazon Polly | Free tier then pay | Needs AWS account |
| OpenAI TTS / ElevenLabs | Paid / small free trial | Most natural; not free at scale |

For a subscription product, keep Web Speech for the free trial tier, and offer a “warmer voice” upgrade via a paid TTS provider later.
