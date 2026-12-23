// Joins filmed frames with the sound of the film. node tools/join.mjs <film|cut|cut_tall> <from> <to> <out.mp4>
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [name, a, b, out] = process.argv.slice(2), dir = `${process.env.FRAMES ?? '.tmp/frames'}/${name}`, first = Math.round(a * 30), n = Math.round((b - a) * 30), wav = `.tmp/cache/${name === 'film' ? 'film' : 'cut'}.wav`;
for (let i = first; i < first + n; i++) if (!fs.existsSync(`${dir}/${String(i).padStart(5, '0')}.png`)) throw new Error(`Frame ${i} is missing`);
if (!fs.existsSync(wav)) throw new Error('Run node tools/bake.mjs first: it writes the full-quality sound');
fs.mkdirSync('videos', { recursive: true });
execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-start_number', String(first), '-i', `${dir}/%05d.png`, '-ss', String(a), '-i', wav, '-frames:v', String(n), '-t', String(n / 30),
  '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
  // 5 dB louder; the limiter keeps peaks at -2 dBFS; the sound fades over the last 1.5 seconds
  '-af', `aresample=192000,volume=5dB,alimiter=limit=0.794:attack=5:release=80:level=disabled:latency=1,aresample=48000,afade=t=out:st=${n / 30 - 1.5}:d=1.5`, '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', out], { stdio: 'inherit' });
console.log(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,nb_frames,duration:format=duration,size', '-of', 'compact', out]).toString());
