// Loops mudos y livianos para los capítulos del inicio: cortes de 2.5 s del medio de cada video del proyecto,
// en la orientación del primer video. Uso: npm run chapter-loops. Salida: public/media/<slug>/loop.mp4 + loop.webp
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import ffmpeg from 'ffmpeg-static';

const ff = (a) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
for (const f of readdirSync('src/data/media')) {
  const slug = f.replace(/\.json$/, '');
  const { videos } = JSON.parse(readFileSync(join('src/data/media', f), 'utf8'));
  if (!videos?.length) continue;
  const tall = videos[0].h > videos[0].w;
  const [W, H] = tall ? [360, 640] : [960, 540];
  const picks = videos.filter((v) => v.h > v.w === tall).slice(0, 5);
  const tmp = join(tmpdir(), `mael-loop-${slug}`);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const list = picks.map((v, i) => {
    const out = join(tmp, `${i}.mp4`);
    const start = Math.max(0, v.dur / 2 - 1.25);
    ff(['-ss', String(start), '-t', '2.5', '-i', join('public', v.src), '-an', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=30,setsar=1`,
      '-c:v', 'libx264', '-crf', '20', '-preset', 'fast', out]);
    return `file '${out.split('\\').join('/')}'`;
  });
  writeFileSync(join(tmp, 'list.txt'), list.join('\n'));
  const dst = `public/media/${slug}/loop.mp4`;
  ff(['-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-c:v', 'libx264', '-crf', '29', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', dst]);
  ff(['-ss', '0.3', '-i', dst, '-frames:v', '1', '-quality', '70', `public/media/${slug}/loop.webp`]);
  console.log('✓', dst);
}
