// Loop mudo del hero (va dentro de las letras): cortes de 1 s de los videos de los proyectos destacados, 960x540.
// Uso: npm run hero-reel. Salida: public/media/hero-reel.mp4 + hero-reel.webp
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import ffmpeg from 'ffmpeg-static';

const SRC = process.env.MEDIA_SRC ?? '../behance';
// [archivo, segundo de inicio]: elegidos a mano para alternar color y movimiento.
const CUTS = [
  ['edicion-video/03-video.mp4', 1], ['ecoxfera/02-video.mp4', 3], ['edicion-video/01-video.mp4', 8],
  ['ecoxfera/05-video.mp4', 2], ['edicion-video/02-video.mp4', 5], ['ecoxfera/08-video.mp4', 4],
  ['edicion-video/04-video.mp4', 6], ['ecoxfera/03-video.mp4', 6], ['edicion-video/03-video.mp4', 12],
  ['ecoxfera/09-video.mp4', 2], ['edicion-video/01-video.mp4', 30], ['ecoxfera/06-video.mp4', 3],
];
const tmp = join(tmpdir(), 'mael-hero');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const ff = (a) => execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', ...a]);
const list = CUTS.map(([f, s], i) => {
  const out = join(tmp, `${i}.mp4`);
  ff(['-ss', String(s), '-t', '1', '-i', join(SRC, f), '-an', '-vf', 'scale=960:540:force_original_aspect_ratio=increase,crop=960:540,fps=30,setsar=1',
    '-c:v', 'libx264', '-crf', '20', '-preset', 'fast', out]);
  return `file '${out.split('\\').join('/')}'`;
});
writeFileSync(join(tmp, 'list.txt'), list.join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'public/media/hero-reel.mp4']);
ff(['-ss', '0.5', '-i', 'public/media/hero-reel.mp4', '-frames:v', '1', '-quality', '70', 'public/media/hero-reel.webp']);
console.log('✓ public/media/hero-reel.mp4');
