# Compresión de videos (PWA)

`ffmpeg` no está instalado en este equipo. Cuando lo tengas:

```bash
cd frontend/public/videos
ffmpeg -i caminata.mp4 -vcodec libx264 -crf 28 -preset medium -acodec aac -b:a 96k caminata.min.mp4
```

Repite por cada MP4 y reemplaza el original cuando valides calidad.

Objetivo recomendado: **menos de 5–8 MB** por video para web.
