// KokoroWorker.js — Web Worker for Kokoro TTS
// Place in: public/KokoroWorker.js

import { KokoroTTS } from "kokoro-js"

let tts = null

async function load() {
  if (tts) return
  tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0", {
    dtype: "q8",
    device: "wasm",
  })
  self.postMessage({ type: "ready" })
}

load().catch(err => self.postMessage({ type: "error", message: err.message }))

self.onmessage = async ({ data: { id, text, voice } }) => {
  if (!tts) {
    self.postMessage({ type: "notready", id })
    return
  }
  try {
    const result = await tts.generate(text, { voice: voice || "am_adam" })
    self.postMessage(
      { type: "audio", id, audio: result.audio, sampleRate: result.sampling_rate },
      [result.audio.buffer]
    )
  } catch (e) {
    self.postMessage({ type: "error", id, message: e.message })
  }
}
