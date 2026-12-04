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
#   py tools\say.py           (English and Italian)
#   py tools\say.py it        (only the Italian)
#   py tools\say.py en        (only the English)
#
# It is resumable. A line whose file already exists is skipped, so if it
# stops, or you close the window, run it again and it carries on. Expect
# somewhere around half an hour for the whole set.
#
# THE VOICE. en-GB-RyanNeural is the modern British male voice, the same
# family as the "Microsoft George" you picked in the browser. Change VOICE
# below to try another: en-GB-ThomasNeural is a shade lighter, and
# en-GB-SoniaNeural is the female one.
#
# PI IN ITALIAN. Simone: "la voce di Pi in italiano almeno da pc fa schifo,
# nemmeno sembra italiana". It was the browser's own Italian voice, which on
# Windows is a desktop voice from ten years ago. So the Italian lines are
# recorded too, from tools/voice-lines-it.json (written by
# tools/voicelines-it.mjs), into public/voice/it/, by it-IT-DiegoNeural: the
# modern Italian male voice, the same family as Ryan. it-IT-GiuseppeNeural is
# a little deeper, it-IT-IsabellaNeural is the female one. The first Italian
# run is about as long as the English one was, around half an hour.
import asyncio, json, os, sys

HERE  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = [
  # (name, list of lines, folder, voice, rate)
  ("en", "voice-lines.json",    os.path.join(HERE, "public", "voice"),       "en-GB-RyanNeural",  "-4%"),
  ("it", "voice-lines-it.json", os.path.join(HERE, "public", "voice", "it"), "it-IT-DiegoNeural", "-2%"),
]

try:
    import edge_tts
except ImportError:
    print("edge-tts is not installed. Run:  py -m pip install edge-tts")
    sys.exit(1)

async def one(sem, line, n, total, OUT, VOICE, RATE):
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

async def run_set(name, list_file, OUT, VOICE, RATE):
    src = os.path.join(HERE, "tools", list_file)
    if not os.path.exists(src):
        print(f"[{name}] tools/{list_file} is missing, skipped")
        return
    print(f"\n[{name}] {VOICE} into {os.path.relpath(OUT, HERE)}")
    os.makedirs(OUT, exist_ok=True)
    with open(src, encoding="utf8") as f:
        lines = json.load(f)
    # Four at a time. More is not faster and starts getting refused.
    sem = asyncio.Semaphore(4)
    total = len(lines)
    res = await asyncio.gather(*[one(sem, l, i + 1, total, OUT, VOICE, RATE) for i, l in enumerate(lines)])
    made = res.count("made"); skipped = res.count("skip"); failed = res.count("fail")
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith(".mp3"))
    print(f"\nmade {made}, already there {skipped}, failed {failed}")
    print(f"{os.path.relpath(OUT, HERE)} now holds {size/1048576:.1f} MB")
    if failed:
        print("Run it again: it only retries the ones that are missing.")

    # ── THE MARKER THAT SAYS PI HAS A VOICE IN THIS BUILD ─────────────────
    # The app asks for this file once a session, and the answer decides what
    # happens to a line that has no recording: with the marker it is left
    # silent, without it the browser's own engine reads it. Two voices in one
    # chapter is the thing Simone could not stand, and this is how the app
    # tells the difference between "this line was not recorded" and "nothing
    # here was recorded at all".
    # It is written HERE, by the thing that makes the audio, and not kept in
    # the repository by hand: a checkout where nobody has run this script has
    # no audio, and must not claim otherwise, or Pi goes mute on it.
    # It ships with the mp3s, so the two always travel together.
    n_files = len([f for f in os.listdir(OUT) if f.endswith(".mp3")])
    if n_files:
        with open(os.path.join(OUT, "present.txt"), "w", encoding="utf8") as f:
            f.write(f"{n_files} recordings\n")
        print(f"wrote {os.path.relpath(OUT, HERE)}/present.txt ({n_files} recordings)")

async def main():
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for name, list_file, out, voice, rate in SETS:
        if only and only != name:
            continue
        await run_set(name, list_file, out, voice, rate)

asyncio.run(main())
