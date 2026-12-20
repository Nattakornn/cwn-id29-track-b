#!/usr/bin/env python3
"""D07 · turn every Playwright test video into evidence/gif/TC-<id>.gif

Usage: python3 -I make-gifs.py <results.json> <out-gif-dir> <plan.json-out>

Rules (README-final · D07 block):
  fps=10 · width 960 · palettegen max_colors=64 stats_mode=diff · paletteuse dither=none
  ≤ 20 s: if the source is longer, speed it up with setpts (factor written to plan.json)
  ≤ 3 MB: if larger, retry with max_colors 32 → 16 (fps stays 10)
Source: the `video` attachment of each test in results.json (main page). When the
test also recorded extra accounts (video-<user>/page@*.webm) and main + extras
together are ≤ 20 s, they are appended in order main → extras (alphabetical) so
the GIF shows every account's view; otherwise the GIF is the main video only.
"""
import json, os, re, subprocess, sys, glob, math

LIMIT = 19.5          # target length (s), leaves margin under 20 s
MAX_BYTES = 3 * 1024 * 1024


def dur(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                          '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip()
    return float(out)


def tests(results):
    d = json.load(open(results))
    def walk(s):
        for sp in s.get('specs', []):
            for t in sp['tests']:
                r = t['results'][-1]
                vids = [a['path'] for a in r.get('attachments', []) if a.get('contentType', '').startswith('video')]
                m = re.match(r'(TC-[A-Z0-9]+-\d+)', sp['title'])
                yield m.group(1), sp['title'], r['status'], r['duration'], vids
        for c in s.get('suites', []):
            yield from walk(c)
    for s in d['suites']:
        yield from walk(s)


def build(inputs, factor, out, colors):
    args = ['ffmpeg', '-v', 'error', '-y']
    for p in inputs:
        args += ['-i', p]
    parts = ''.join(f'[{i}:v]scale=960:540:flags=lanczos,setsar=1,setpts=(PTS-STARTPTS)/{factor:.3f}[v{i}];'
                    for i in range(len(inputs)))
    joined = ''.join(f'[v{i}]' for i in range(len(inputs)))
    fc = (parts + f'{joined}concat=n={len(inputs)}:v=1:a=0[c];'
          f'[c]fps=10,scale=960:-1:flags=lanczos,split[a][b];'
          f'[a]palettegen=max_colors={colors}:stats_mode=diff[p];[b][p]paletteuse=dither=none')
    args += ['-filter_complex', fc, '-loop', '0', out]
    subprocess.run(args, check=True)


def main():
    results, outdir, planfile = sys.argv[1:4]
    os.makedirs(outdir, exist_ok=True)
    plan = []
    for tc, title, status, ms, vids in tests(results):
        main_v = vids[0]
        extras = sorted(glob.glob(os.path.join(os.path.dirname(main_v), 'video-*', '*.webm')))
        d_main = dur(main_v)
        d_all = d_main + sum(dur(e) for e in extras)
        if extras and d_all <= LIMIT:
            inputs, src_len = [main_v] + extras, d_all
        else:
            inputs, src_len = [main_v], d_main
        factor = max(1.0, math.ceil(src_len / LIMIT * 100) / 100)
        out = os.path.join(outdir, f'{tc}.gif')
        for colors in (64, 32, 16):
            build(inputs, factor, out, colors)
            if os.path.getsize(out) <= MAX_BYTES:
                break
        plan.append({
            'tc': tc, 'title': title, 'status': status, 'duration_ms': ms,
            'sources': [os.path.relpath(p, os.path.dirname(os.path.dirname(main_v))) for p in inputs],
            'extras_skipped': [os.path.relpath(p, os.path.dirname(os.path.dirname(main_v)))
                               for p in extras if p not in inputs],
            'source_seconds': round(src_len, 2), 'speed': factor, 'max_colors': colors,
        })
        print(tc, len(inputs), round(src_len, 1), factor, colors, os.path.getsize(out), flush=True)
    json.dump(plan, open(planfile, 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
