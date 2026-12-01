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
const FRAMES = 72; // fotogramas por secuencia de video
const HI = { w: 360, cols: 8, rows: 3 }; // sprites de alta: 24 fotogramas por hoja
const LO = { w: 96, cols: 12 }; // una sola hoja de baja con todos los fotogramas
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
    // Secuencia de video: fotogramas repartidos entre todos los clips, al tamaño del primero.
    const first = await probe(join(src, videos[0]));
    const fw = HI.w, fh = even((first.h * fw) / first.w);
    let k = 0;
    for (const [i, f] of videos.entries()) {
      const { dur } = await probe(join(src, f));
      const count = Math.round(FRAMES / videos.length) + (i < FRAMES % videos.length ? 1 : 0);
      await ff(['-i', join(src, f), '-vf', `fps=${count}/${Math.max(dur - 0.2, 1)},scale=${fw}:${fh}:force_original_aspect_ratio=increase,crop=${fw}:${fh}`,
        '-frames:v', String(count), '-start_number', String(k), join(tmp, '%03d.png')]);
      k += count;
    }
    const frames = k;
    await ff(['-framerate', '1', '-i', join(tmp, '%03d.png'), '-vf', `tile=${HI.cols}x${HI.rows}`, '-fps_mode', 'passthrough', '-c:v', 'libwebp', '-quality', '70', '-f', 'image2', join(out, 'seq-%d.webp')]);
    const sheets = Math.ceil(frames / (HI.cols * HI.rows));
    const lw = LO.w, lh = even((fh * lw) / fw), lrows = Math.ceil(frames / LO.cols);
    await ff(['-framerate', '1', '-i', join(tmp, '%03d.png'), '-vf', `scale=${lw}:${lh},tile=${LO.cols}x${lrows}`, '-frames:v', '1', '-quality', '60', join(out, 'seq-lo.webp')]);
    m.sequence = {
      type: 'sprite', frames, fw, fh, cols: HI.cols, rows: HI.rows,
      sheets: Array.from({ length: sheets }, (_, i) => `${url}/seq-${i + 1}.webp`),
      lo: { src: `${url}/seq-lo.webp`, fw: lw, fh: lh, cols: LO.cols },
    };
    m.still = [0.15, 0.5, 0.85].map((p) => join(tmp, `${String(Math.floor(p * frames)).padStart(3, '0')}.png`));
  } else {
    m.sequence = { type: 'images', frames: m.gallery.map((g) => g.src), w: m.gallery[0].w, h: m.gallery[0].h };
    m.still = images.slice(0, 3).map((f) => join(src, f));
  }
  m.cover = m.gallery[0] ?? { src: m.videos[0].poster, w: m.videos[0].w, h: m.videos[0].h };

  await mkdir('src/data/media', { recursive: true });
  const { still, ...pub } = m;
  await writeFile(manifest, JSON.stringify(pub, null, 1));
  console.log(`✓ ${slug}: ${m.gallery.length} imágenes, ${m.videos.length} videos, secuencia ${m.sequence.type} (${m.sequence.frames.length ?? m.sequence.frames})`);
  return { slug, order: fm.order, featured: !!fm.featured, still };
}

// Atlas de la tira 3D del hero: 3 fotogramas por proyecto destacado, recortados a 3:2.
async function strip(results) {
  const tmp = join(tmpdir(), 'mael-media', '_strip');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const stills = results.filter((r) => r?.featured).sort((a, b) => a.order - b.order).flatMap((r) => r.still).slice(0, 12);
  if (stills.length < 12) return console.log('· tira: faltan fotogramas (usa --force para regenerar todo)');
  for (const [i, s] of stills.entries()) {
    await ff(['-i', s, '-vf', 'scale=384:256:force_original_aspect_ratio=increase,crop=384:256', join(tmp, `${String(i).padStart(2, '0')}.png`)]);
  }
  await ff(['-framerate', '1', '-i', join(tmp, '%02d.png'), '-vf', 'tile=4x3', '-frames:v', '1', '-quality', '72', 'public/media/strip.webp']);
  console.log('✓ tira: public/media/strip.webp');
}

const list = (await readdir(PROJ)).filter((f) => extname(f) === '.md' && (!only.length || only.includes(basename(f, '.md'))));
const results = [];
for (const f of list) results.push(await project(f)); // en serie: ffmpeg ya usa todos los núcleos
if (results.some(Boolean)) await strip(results);
