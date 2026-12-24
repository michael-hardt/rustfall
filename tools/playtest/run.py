#!/usr/bin/env python3
"""Rustfall playtest bot runner.

Plays the real host simulation (src/sim*.js) headlessly with a scripted bot
(bot.js) and prints a pacing/economy report.

  python3 tools/playtest/run.py                      # 2 personas x 4 seeds x 10 day/night cycles
  python3 tools/playtest/run.py --seeds 7 --cycles 5 --personas engaged

Needs Firefox. Reports are written to tools/playtest/out/<persona>_<seed>.json.
"""
import argparse, collections, glob, http.server, json, os, re, subprocess, tempfile, threading

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(HERE, 'out')
PORT = 8765


def make_page():
    order = re.search(r"ORDER = \[(.*?)\]", open(os.path.join(ROOT, 'build.py')).read(), re.S).group(1)
    names = [n.strip().strip("'\"") for n in order.split(',') if n.strip()]
    sim = [n for n in names if n.startswith('defs') or n == 'common' or n.startswith('skills') or n.startswith('sim')]
    h = ['<html><body><pre id=o></pre><script>var TAU=Math.PI*2;'
         f'window.onerror=(m,f,l)=>fetch("http://127.0.0.1:{PORT}/error",{{method:"POST",mode:"no-cors",body:m+" @"+f+":"+l}});</script>']
    h += [f'<script src="../../src/{n}.js"></script>' for n in sim]
    h.append('<script src="bot.js"></script><script>'
             'const q=new URLSearchParams(location.search),per=q.get("p")||"casual",seed=+(q.get("seed")||7),cyc=+(q.get("c")||5);'
             'let out;const t0=performance.now();try{out=runPlaytest(per,seed,cyc);out.ms=Math.round(performance.now()-t0);}catch(e){out={error:e.message,stack:e.stack};}'
             f'fetch("http://127.0.0.1:{PORT}/"+per+"_"+seed,{{method:"POST",mode:"no-cors",body:JSON.stringify(out)}});'
             '</script></body></html>')
    open(os.path.join(HERE, 'play.html'), 'w').write('\n'.join(h))


class H(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length', 0)))
        open(os.path.join(OUT, (self.path.strip('/') or 'report') + '.json'), 'wb').write(body)
        self.send_response(200); self.send_header('Access-Control-Allow-Origin', '*'); self.end_headers()

    def log_message(self, *a): pass


def summarize(files):
    M = collections.defaultdict(list)
    for f in files:
        d = json.load(open(f))
        name = os.path.basename(f)
        if 'error' in d:
            print(name, 'ERROR', d['error'], d.get('stack', '')[:400]); continue
        T = d['final']['time'] / 60
        ups = d['ups']
        per = collections.Counter(u[3] for u in ups)
        rate = {k: round(per[k] / (d['task'][k] / 60), 1) for k in per if k and d['task'].get(k)}
        w = collections.Counter(int(u[0] // 300) for u in ups)
        inv = d['final']['inv']
        print(f"\n{name}: {T:.0f} min, nights {d['nights']}, deaths {d['deaths']}, ended early {T < d.get('planned', T)}, overloaded {d['overloadedPct']}% of the time")
        print('  skill-ups per 5 min ', [w[i] for i in range(int(T // 5) + 1)])
        print('  skill-ups per minute of activity', rate)
        print('  share of time %     ', {k: round(100 * v / d['final']['time']) for k, v in d['task'].items() if v > 20})
        print('  skills              ', {k: v for k, v in d['final']['sk'].items() if v})
        print('  worn                ', list(d['final']['eq'].values()))
        print('  hoard (>=15)        ', {k: v for k, v in inv.items() if v >= 15})
        if d.get('extra'): print('  extra               ', d['extra'])
        if d.get('deathWhy'): print('  deaths by          ', d['deathWhy']); print('  last deaths        ', d.get('deathCtx', [])[-5:])
        for k in d['final']['sk']:
            for lv in (20, 50, 100):
                t = next((u[0] for u in ups if u[1] == k and u[2] >= lv), None)
                M[(k, lv)].append(round(t / 60) if t else None)
    print('\nMinutes to reach skill milestones (one entry per run, - = not reached):')
    for (k, lv), v in sorted(M.items()):
        if any(v): print(f'  {k:13} {lv:3}: ' + ' '.join('-' if x is None else str(x) for x in sorted(v, key=lambda x: 999 if x is None else x)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--personas', default='casual,engaged')
    ap.add_argument('--seeds', default='3,11,29,47')
    ap.add_argument('--cycles', type=int, default=10)
    ap.add_argument('--nowx', action='store_true', help='mild clear weather all game (A/B against weather)')
    ap.add_argument('--season', default='', help='winter/spring/summer/autumn (default: the real date)')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    make_page()
    srv = http.server.HTTPServer(('127.0.0.1', PORT), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    prof = tempfile.mkdtemp(prefix='rf-ff-')
    files = []
    for per in a.personas.split(','):
        for seed in a.seeds.split(','):
            f = os.path.join(OUT, f'{per}_{seed}.json')
            if os.path.exists(f): os.remove(f)
            url = f'file://{HERE}/play.html?p={per}&seed={seed}&c={a.cycles}' + (f'&season={a.season}' if a.season else '') + ('&nowx' if a.nowx else '')
            subprocess.run(['timeout', '300', 'firefox', '--headless', '--no-remote', '--profile', prof,
                            '--window-size=400,300', '--screenshot', os.path.join(prof, 's.png'), url],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if os.path.exists(f): files.append(f)
            else: print('no report for', per, seed)
    err = os.path.join(OUT, 'error.json')
    if os.path.exists(err): print('PAGE ERROR:', open(err).read()); os.remove(err)
    srv.shutdown()
    summarize(files)


if __name__ == '__main__':
    main()
