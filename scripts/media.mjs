// Genera los medios optimizados de cada proyecto a partir de su carpeta fuente (por defecto ../behance/<dir>).
// Uso: npm run media [-- --force] [-- slug]. Salida: public/media/<slug>/ + src/data/media/<slug>.json
import { readdir, readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpeg from 'ffmpeg-static';
import YAML from 'yaml';

const run = promisify(execFile);
const SRC = process.env.MEDIA_SRC ?? '../behance';
const PROJ = 'src/content/projects';
const CUT = 2.5; // segundos que aporta cada video al loop del capítulo
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

const ff = (a) => run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...a], { maxBuffer: 1 << 26 });

async function probe(file) {
  try { await run(ffmpeg, ['-hide_banner', '-i', file]); } catch (e) {
    const s = String(e.stderr);
    const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(s);
    const r = /Video:.*?, (\d{2,5})x(\d{2,5})/.exec(s);
    if (!r) throw new Error(`No pude leer ${file}`);
    return { dur: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, w: +r[1], h: +r[2] };
  }
  throw new Error('ffmpeg -i no falló: salida inesperada');
}

const even = (n) => Math.round(n / 2) * 2;
const isImg = (f) => /\.(png|jpe?g|webp)$/i.test(f) && !/-poster\./i.test(f);

async function project(file) {
  const slug = basename(file, '.md');
  const fm = YAML.parse((await readFile(join(PROJ, file), 'utf8')).split(/^---$/m)[1]);
  const manifest = `src/data/media/${slug}.json`;
  if (!fm.media?.dir || (existsSync(manifest) && !force)) return;
  const src = join(SRC, fm.media.dir);
  const out = `public/media/${slug}`;
  const url = `/media/${slug}`;
  const tmp = join(tmpdir(), 'mael-media', slug);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });

  const files = (await readdir(src)).sort();
  const images = files.filter(isImg);
  const videos = files.filter((f) => /-video\.mp4$/i.test(f));
  const m = { gallery: [], videos: [] };

  for (const [i, f] of images.entries()) {
    const { w, h } = await probe(join(src, f));
    const W = Math.min(1600, w);
    const name = `g${String(i + 1).padStart(2, '0')}.webp`;
    await ff(['-i', join(src, f), '-vf', `scale=${W}:-2`, '-quality', '78', join(out, name)]);
    m.gallery.push({ src: `${url}/${name}`, w: W, h: even((h * W) / w) });
  }

  for (const [i, f] of videos.entries()) {
    const { w, h, dur } = await probe(join(src, f));
    const n = String(i + 1).padStart(2, '0');
    const vertical = h > w;
    const scale = vertical ? 'scale=720:-2' : 'scale=1280:-2';
    await ff(['-i', join(src, f), '-vf', scale, '-c:v', 'libx264', '-crf', '27', '-preset', 'medium',
      '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', join(out, `v${n}.mp4`)]);
    await ff(['-ss', String(Math.min(1, dur / 2)), '-i', join(src, f), '-frames:v', '1', '-vf', vertical ? 'scale=540:-2' : 'scale=960:-2', '-quality', '75', join(out, `v${n}.webp`)]);
    const pw = vertical ? 540 : 960;
    m.videos.push({ src: `${url}/v${n}.mp4`, poster: `${url}/v${n}.webp`, w: pw, h: even((h * pw) / w), dur: Math.round(dur) });
  }

  if (videos.length) {
    // Loop mudo y liviano para el capítulo del inicio: un corte del medio de cada video, en la orientación del primero.
    const tall = m.videos[0].h > m.videos[0].w;
    const [W, H] = tall ? [360, 640] : [960, 540];
    const cuts = m.videos.filter((v) => v.h > v.w === tall).slice(0, 5);
    const list = [];
    for (const [i, v] of cuts.entries()) {
      const cut = join(tmp, `cut${i}.mp4`);
      await ff(['-ss', String(Math.max(0, v.dur / 2 - CUT / 2)), '-t', String(CUT), '-i', join('public', v.src), '-an',
        '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=30,setsar=1`, '-c:v', 'libx264', '-crf', '20', '-preset', 'fast', cut]);
      list.push(`file '${cut.replaceAll('\\', '/')}'`);
    }
    await writeFile(join(tmp, 'list.txt'), list.join('\n'));
    await ff(['-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-c:v', 'libx264', '-crf', '29', '-preset', 'slow',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, 'loop.mp4')]);
    await ff(['-ss', '0.3', '-i', join(out, 'loop.mp4'), '-frames:v', '1', '-quality', '70', join(out, 'loop.webp')]);
    m.loop = { src: `${url}/loop.mp4`, poster: `${url}/loop.webp`, w: W, h: H };
  } else {
    // Sin videos: las imágenes de la galería se funden solas en el capítulo.
    m.sequence = { frames: m.gallery.map((g) => g.src), w: m.gallery[0].w, h: m.gallery[0].h };
  }
  m.cover = m.gallery[0] ?? { src: m.videos[0].poster, w: m.videos[0].w, h: m.videos[0].h };

  await mkdir('src/data/media', { recursive: true });
  await writeFile(manifest, JSON.stringify(m, null, 1));
  console.log(`✓ ${slug}: ${m.gallery.length} imágenes, ${m.videos.length} videos${m.loop ? ', loop' : ''}`);
}

const list = (await readdir(PROJ)).filter((f) => extname(f) === '.md' && (!only.length || only.includes(basename(f, '.md'))));
for (const f of list) await project(f); // en serie: ffmpeg ya usa todos los núcleos
