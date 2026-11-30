# ── SPEAK EVERY LINE ONCE, ON A MACHINE WITH A VOICE WORTH USING ─────────
#
# Reads tools/voice-lines.json, written by tools/voicelines.mjs, and writes
# one mp3 per line into public/voice/, named by the key in that file. The app
# computes the same key from the same words at runtime, so a recording is
# found or it is not and the browser's own voice takes over. Nothing breaks
# either way.
#
# WHY THIS RUNS ON YOUR MACHINE AND NOT IN THE LAB: the lab's network does
# not reach a speech service, so the one step that turns text into sound has
# to happen where there is one.
#
#   py -m pip install edge-tts
#   py tools\say.py
#
# It is resumable. A line whose file already exists is skipped, so if it
# stops, or you close the window, run it again and it carries on. Expect
# somewhere around half an hour for the whole set.
#
# THE VOICE. en-GB-RyanNeural is the modern British male voice, the same
# family as the "Microsoft George" you picked in the browser. Change VOICE
# below to try another: en-GB-ThomasNeural is a shade lighter, and
# en-GB-SoniaNeural is the female one.
import asyncio, json, os, sys

VOICE = "en-GB-RyanNeural"
RATE  = "-4%"      # a hair slower than default: Pi is explaining, not reading news
HERE  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT   = os.path.join(HERE, "public", "voice")

try:
    import edge_tts
except ImportError:
    print("edge-tts is not installed. Run:  py -m pip install edge-tts")
    sys.exit(1)

async def one(sem, line, n, total):
    path = os.path.join(OUT, line["key"] + ".mp3")
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return "skip"
    async with sem:
        for attempt in range(3):
            try:
                c = edge_tts.Communicate(line["text"], VOICE, rate=RATE)
                data = bytearray()
                async for chunk in c.stream():
                    if chunk["type"] == "audio":
                        data.extend(chunk["data"])
                if len(data) < 500:
                    raise RuntimeError("empty audio")
                # Written whole, so an interrupted run never leaves a half
                # file behind that the resume would then skip over.
                tmp = path + ".part"
                with open(tmp, "wb") as f:
                    f.write(data)
                os.replace(tmp, path)
                print(f"{n}/{total}  {len(data)//1024:>4} KB  {line['text'][:58]}")
                return "made"
            except Exception as e:
                if attempt == 2:
                    print(f"{n}/{total}  FAILED  {line['key']}  {e}")
                    return "fail"
                await asyncio.sleep(2 + attempt * 3)

async def main():
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(HERE, "tools", "voice-lines.json"), encoding="utf8") as f:
        lines = json.load(f)
    # Four at a time. More is not faster and starts getting refused.
    sem = asyncio.Semaphore(4)
    total = len(lines)
    res = await asyncio.gather(*[one(sem, l, i + 1, total) for i, l in enumerate(lines)])
    made = res.count("made"); skipped = res.count("skip"); failed = res.count("fail")
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith(".mp3"))
    print(f"\nmade {made}, already there {skipped}, failed {failed}")
    print(f"public/voice now holds {size/1048576:.1f} MB")
    if failed:
        print("Run it again: it only retries the ones that are missing.")

asyncio.run(main())
