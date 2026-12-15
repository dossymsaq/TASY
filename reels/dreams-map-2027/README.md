# Армандар картасы — 2027 · Reels

Дайын видео: `armandar-kartasy-2027-reels.mp4` (MP4 H.264 High, 1080×1920, 9:16, 30 fps, ~18 Mbps, AAC 320k, −14 LUFS).

Қайта рендер:

```bash
pip install opencv-python-headless pillow numpy
python3 build.py /path/to/source.mov out.mp4
# WhatsApp нөмірін CTA батырмасының астына қосу:
CTA_PHONE="+7 7XX XXX XX XX" python3 build.py source.mov out.mp4
```

- `build.py` — тұрақтандыру, түс түзеу, зум/пан кілт кадрлары (`CAM`), мәтін анимациялары, субтитрлер (`SUBS`), дыбыс миксі, экспорт.
- `audio_gen.py` — кодпен жасалған түпнұсқа фондық музыка және Whoosh / Pop / Click / Impact эффектілері (авторлық құқық мәселесі жоқ).
- `fonts/` — Montserrat (SIL Open Font License).
