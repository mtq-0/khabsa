#!/usr/bin/env python3
"""
Generates the ten quick-chat voice clips in public/audio/quick-chat/ (see docs/QUIPS.md).

These are NEURAL TEXT-TO-SPEECH clips (Microsoft Edge "ar-JO-TaimNeural", Jordanian Arabic), shaped per phrase with rate / pitch /
volume, then trimmed, loudness-normalised (average speech level -19 dB, peaks limited to -1.4 dBFS) and encoded as small mono MP3. They are NOT recordings
of a human. To use real recordings, replace the ten files with the same names (mono, short, about -19 dB average); nothing else has to change.

Usage:  python3 -m venv .tmp/venv && .tmp/venv/bin/pip install edge-tts imageio-ffmpeg
        .tmp/venv/bin/python scripts/make-quick-chat-audio.py
"""
import asyncio, pathlib, subprocess, sys, tempfile
import edge_tts, imageio_ffmpeg

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'audio' / 'quick-chat'
VOICE = 'ar-JO-TaimNeural'
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

# file: (spoken text with Jordanian diacritics/punctuation, rate, pitch, volume, extra ffmpeg filter)
CLIPS = {
    'not-me':        ('مَش أَنا؟! مَش أَنا!',      '+22%', '+14Hz', '+0%',  'atempo=1.0'),   # nervous, funny panic
    'what-chaos':    ('شُو الخَبصَة هاي؟',         '-4%',  '+10Hz', '+0%',  'atempo=1.0'),   # confused, questioning
    'ya-zalameh':    ('يا زَلَمِة...',              '-18%', '-12Hz', '+0%',  'atempo=1.0'),   # exasperated
    'nice-cheat':    ('أَحلى غَـشّ!',              '+6%',  '+8Hz',  '+0%',  'atempo=1.0'),   # mischievous, playful
    'scandal':       ('فَضيحَة!!',                 '+8%',  '+6Hz',  '+30%', 'atempo=1.0'),   # loud, dramatic
    'chill':         ('عادي عادي',                 '-14%', '-6Hz',  '-5%',  'atempo=1.0'),   # calm, relaxed
    'respect':       ('كَفو واللّه!',              '+10%', '+12Hz', '+15%', 'atempo=1.0'),   # excited, congratulating
    'dont-believe':  ('لا تُصَدِّقوا!',            '+18%', '+4Hz',  '+20%', 'atempo=1.0'),   # urgent warning
    'gotcha':        ('تَعيش وتَوكُل غَيرها!',     '+4%',  '+16Hz', '+10%', 'atempo=1.0'),   # funny, triumphant
    'king':          ('أَنا المَلِك!',             '-8%',  '-8Hz',  '+25%', 'atempo=1.0'),   # confident, royal
}

TARGET_RMS_DB = -19.0   # average level of the speech in every clip
PEAK_LIMIT = 0.85       # about -1.4 dBFS

def measure(path):
    r = subprocess.run([FFMPEG, '-hide_banner', '-i', str(path), '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True)
    return float(next(l for l in r.stderr.splitlines() if 'mean_volume' in l).split('mean_volume:')[1].split()[0])

def run(*args):
    r = subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', *args], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, (text, rate, pitch, vol, extra) in CLIPS.items():
            raw = pathlib.Path(tmp) / f'{name}.mp3'
            await edge_tts.Communicate(text, VOICE, rate=rate, pitch=pitch, volume=vol).save(str(raw))
            # 1) trim leading/trailing silence, remove rumble, even out the dynamics -> wav
            wav = pathlib.Path(tmp) / f'{name}.wav'
            trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02'
            run('-i', str(raw), '-af', ','.join([trim, 'areverse', trim, 'areverse', 'highpass=f=80', 'acompressor=threshold=-20dB:ratio=3:attack=5:release=60']), '-ac', '1', '-ar', '24000', str(wav))
            # 2) measure the speech level and bring every clip to the same average level, then hard-limit the peaks (no clipping)
            mean = measure(wav)
            gain = TARGET_RMS_DB - mean
            final = ','.join([f'volume={gain:.2f}dB', f'alimiter=limit={PEAK_LIMIT}:level=disabled', 'afade=t=in:d=0.01', 'areverse', 'afade=t=in:d=0.06', 'areverse', 'apad=pad_dur=0.04'])
            run('-i', str(wav), '-af', final, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', str(OUT / f'{name}.mp3'))
            print('wrote', name)

asyncio.run(main())
