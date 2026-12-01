/* ZAP LOTTO — 모든 계산은 브라우저에서만 이뤄집니다. 데이터: 동행복권 로또6/45 역대 당첨번호 (data.js) */
(function () {
    'use strict';
    const $ = id => document.getElementById(id);
    const tool = document.body.dataset.tool;

    /* ---------- 데이터 ---------- */
    const FIRST = Date.UTC(2002, 11, 7); // 1회 추첨일 (매주 토요일)
    const DRAWS = window.LOTTO_D.trim().split('|').map((s, i) => {
        const a = s.split(' ').map(Number);
        return { no: i + 1, t: FIRST + i * 7 * 864e5, n: a.slice(0, 6), b: a[6] };
    });
    const LAST = DRAWS[DRAWS.length - 1];
    const fmtDate = t => { const d = new Date(t); return d.getUTCFullYear() + '.' + String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + String(d.getUTCDate()).padStart(2, '0'); };
    const WIN_KEYS = new Set(DRAWS.map(d => d.n.join(',')));

    function stats(list) {
        const f = Array(46).fill(0), fb = Array(46).fill(0), last = Array(46).fill(0);
        for (const d of list) { for (const x of d.n) { f[x]++; last[x] = d.no; } fb[d.b]++; }
        return { f, fb, gap: last.map(l => LAST.no - l) };
    }
    const ALL = stats(DRAWS), RECENT = stats(DRAWS.slice(-52));

    /* ---------- 공통 UI ---------- */
    const color = n => n <= 10 ? 'y' : n <= 20 ? 'b' : n <= 30 ? 'r' : n <= 40 ? 'g' : 'gr';
    const ball = (n, cls = '') => '<span class="ball ' + color(n) + (cls ? ' ' + cls : '') + '">' + n + '</span>';
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function toast(msg) { const t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 1800); }
    function rnd() { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }

    function latestCard() {
        const el = $('latest'); if (!el) return;
        const next = new Date(LAST.t + 7 * 864e5); // 다음 토요일
        const nextKst = Date.UTC(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate(), 11, 35); // 20:35 KST
        el.innerHTML = '<div class="lt-h"><b>제' + LAST.no + '회</b><span>' + fmtDate(LAST.t) + ' 추첨</span></div><div class="balls">' + LAST.n.map(n => ball(n)).join('') + '<i class="plus">+</i>' + ball(LAST.b, 'bonus') + '</div><p class="lt-next" id="lt-next"></p>';
        function tick() {
            const ms = nextKst - Date.now();
            if (ms <= 0) { $('lt-next').textContent = '제' + (LAST.no + 1) + '회 추첨 결과가 곧 반영돼요.'; return; }
            const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
            $('lt-next').innerHTML = '다음 제' + (LAST.no + 1) + '회 추첨까지 <b>' + (d ? d + '일 ' : '') + h + '시간 ' + m + '분</b>';
        }
        tick(); setInterval(tick, 30000);
    }

    /* ---------- 조합 분석 ---------- */
    function analyze(c) {
        const sum = c.reduce((a, b) => a + b, 0), odd = c.filter(x => x % 2).length, low = c.filter(x => x <= 22).length;
        let consec = 0; for (let i = 1; i < 6; i++) if (c[i] === c[i - 1] + 1) consec++;
        const diffs = new Set(); for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) diffs.add(c[j] - c[i]);
        const ends = {}; c.forEach(x => ends[x % 10] = (ends[x % 10] || 0) + 1);
        return { sum, odd, low, consec, ac: diffs.size - 5, maxEnd: Math.max(...Object.values(ends)) };
    }
    function bestHistory(c) {
        const set = new Set(c); let best = { rank: 0, no: 0, m: 0 }; const cnt = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
        for (const d of DRAWS) {
            const m = d.n.filter(x => set.has(x)).length;
            const rank = m === 6 ? 1 : m === 5 && set.has(d.b) ? 2 : m === 5 ? 3 : m === 4 ? 4 : m === 3 ? 5 : 0;
            if (rank) { cnt[rank]++; if (!best.rank || rank < best.rank || (rank === best.rank && d.no > best.no)) best = { rank, no: d.no, m }; }
        }
        return { best, cnt };
    }
    function balanced(c) {
        const a = analyze(c);
        return a.odd >= 2 && a.odd <= 4 && a.low >= 2 && a.low <= 4 && a.sum >= 100 && a.sum <= 175 && a.consec <= 1 && a.maxEnd <= 2 && a.ac >= 7;
    }

    /* ---------- 생성기 ---------- */
    const MODES = {
        random: { w: () => 1 },
        weighted: { w: n => ALL.f[n] },
        hot: { w: n => Math.pow(RECENT.f[n] + 1, 1.6) },
        cold: { w: n => Math.pow(ALL.gap[n] + 1, 1.2) },
        mix: { mix: true },
        balanced: { w: () => 1, force: true }
    };
    function sample(weights, k, fixed, excl) {
        const pick = [...fixed];
        const pool = []; for (let n = 1; n <= 45; n++) if (!pick.includes(n) && !excl.has(n)) pool.push(n);
        while (pick.length < k) {
            const tot = pool.reduce((s, n) => s + weights(n), 0); let r = rnd() * tot, i = 0;
            for (; i < pool.length - 1; i++) { r -= weights(pool[i]); if (r <= 0) break; }
            pick.push(pool.splice(i, 1)[0]);
        }
        return pick.sort((a, b) => a - b);
    }
    function mixPick(fixed, excl) {
        const pick = [...fixed], used = n => pick.includes(n) || excl.has(n);
        const hot = [...Array(45)].map((_, i) => i + 1).filter(n => !used(n)).sort((a, b) => RECENT.f[b] - RECENT.f[a]).slice(0, 12);
        const cold = [...Array(45)].map((_, i) => i + 1).filter(n => !used(n)).sort((a, b) => ALL.gap[b] - ALL.gap[a]).slice(0, 12);
        const take = (arr, k) => { for (let t = 0; t < k && pick.length < 6; t++) { const c = arr.filter(n => !pick.includes(n)); if (!c.length) break; pick.push(c[Math.floor(rnd() * c.length)]); } };
        take(hot, 2); take(cold, 2);
        return sample(() => 1, 6, pick, excl);
    }
    function generate(mode, fixed, excl, filt) {
        const m = MODES[mode];
        for (let t = 0; t < 4000; t++) {
            const c = m.mix ? mixPick(fixed, excl) : sample(m.w, 6, fixed, excl);
            if (WIN_KEYS.has(c.join(','))) continue;
            if ((filt || m.force) && t < 3000 && !balanced(c)) continue;
            return c;
        }
        return sample(() => 1, 6, fixed, excl);
    }

    /* ---------- 번호 선택판 (고정/제외) ---------- */
    function picker(el, onChange, opt = {}) {
        const state = Array(46).fill(0); // 0 없음, 1 고정, 2 제외
        el.innerHTML = [...Array(45)].map((_, i) => '<button type="button" class="pk ' + color(i + 1) + '" data-n="' + (i + 1) + '">' + (i + 1) + '</button>').join('');
        el.addEventListener('click', e => {
            const b = e.target.closest('.pk'); if (!b) return; const n = +b.dataset.n;
            if (opt.single) { // 내 번호 확인: 선택/해제, 최대 6개
                if (!state[n] && state.filter(Boolean).length >= 6) { toast('번호는 6개까지 고를 수 있어요'); return; }
                state[n] = state[n] ? 0 : 1;
            } else {
                let s = (state[n] + 1) % 3;
                if (s === 1 && state.filter(x => x === 1).length >= 5) s = 2;
                state[n] = s;
            }
            b.classList.toggle('fix', state[n] === 1); b.classList.toggle('ex', state[n] === 2);
            onChange();
        });
        return {
            fixed: () => state.map((s, n) => s === 1 ? n : 0).filter(Boolean),
            excl: () => new Set(state.map((s, n) => s === 2 ? n : 0).filter(Boolean)),
            reset: () => { state.fill(0); el.querySelectorAll('.pk').forEach(b => b.classList.remove('fix', 'ex')); onChange(); },
            set: arr => { state.fill(0); arr.forEach(n => state[n] = 1); el.querySelectorAll('.pk').forEach(b => { b.classList.toggle('fix', !!state[+b.dataset.n]); b.classList.remove('ex'); }); onChange(); }
        };
    }

    const RANK_TXT = r => r ? r + '등' : '';
    function genTool() {
        latestCard();
        let mode = 'balanced';
        const pk = picker($('pk'), () => {
            const f = pk.fixed(), x = pk.excl();
            $('pk-info').innerHTML = '고정 <b>' + f.length + '</b>개' + (f.length ? ' (' + f.join(', ') + ')' : '') + ' · 제외 <b>' + x.size + '</b>개' + (x.size ? ' (' + [...x].sort((a, b) => a - b).join(', ') + ')' : '');
            if (45 - x.size < 6) { $('pk-info').innerHTML += ' · <span class="bad">남은 번호가 6개보다 적어요</span>'; }
        });
        document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
            mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === b));
            $('mode-desc').textContent = b.dataset.desc;
        }));
        $('pk-reset').addEventListener('click', () => pk.reset());
        let last = [];
        function run() {
            const x = pk.excl(); if (45 - x.size < 6) { toast('제외한 번호가 너무 많아요'); return; }
            const games = +$('games').value, filt = $('filt').checked;
            last = []; for (let g = 0; g < games; g++) { let c, t = 0; do { c = generate(mode, pk.fixed(), x, filt); } while (last.some(l => l.join() === c.join()) && ++t < 50); last.push(c); }
            $('out').classList.remove('empty');
            $('games-out').innerHTML = last.map((c, i) => {
                const a = analyze(c), h = bestHistory(c);
                const hist = h.best.rank ? '역대 최고 <b>' + RANK_TXT(h.best.rank) + '</b> (제' + h.best.no + '회)' + (h.cnt[5] ? ' · 5등 ' + h.cnt[5] + '번' : '') : '역대 5등 이상 기록 없음';
                return '<div class="game"><span class="gl">' + String.fromCharCode(65 + i) + '</span><div class="balls">' + c.map(n => ball(n, pk.fixed().includes(n) ? 'fixb' : '')).join('') + '</div><div class="gm"><span>합 <b>' + a.sum + '</b></span><span>홀짝 <b>' + a.odd + ':' + (6 - a.odd) + '</b></span><span>저고 <b>' + a.low + ':' + (6 - a.low) + '</b></span><span>AC <b>' + a.ac + '</b></span><span class="hist">' + hist + '</span></div></div>';
            }).join('');
            if (window.innerWidth < 860) $('out').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        $('go').addEventListener('click', run);
        $('copy').addEventListener('click', () => {
            if (!last.length) return;
            const txt = last.map((c, i) => String.fromCharCode(65 + i) + ': ' + c.map(n => String(n).padStart(2, '0')).join(' ')).join('\n');
            navigator.clipboard.writeText(txt).then(() => toast('번호를 복사했어요'), () => toast('복사하지 못했어요'));
        });
    }

    /* ---------- 통계 ---------- */
    function statsTool() {
        latestCard();
        let range = 0, bonus = false;
        function render() {
            const list = range ? DRAWS.slice(-range) : DRAWS, s = stats(list);
            const f = s.f.map((v, n) => v + (bonus ? s.fb[n] : 0)), max = Math.max(...f.slice(1)), min = Math.min(...f.slice(1)), base = Math.max(0, min - (max - min) * 0.6);
            $('freq').innerHTML = f.slice(1).map((v, i) => '<div class="fq"><span class="fn ' + color(i + 1) + '">' + (i + 1) + '</span><div class="fb"><i class="' + color(i + 1) + '" style="width:' + (max === base ? 100 : (v - base) / (max - base) * 100).toFixed(1) + '%"></i></div><b>' + v + '</b></div>').join('');
            const nums = [...Array(45)].map((_, i) => i + 1);
            const top = [...nums].sort((a, b) => f[b] - f[a] || a - b).slice(0, 6), low = [...nums].sort((a, b) => f[a] - f[b] || a - b).slice(0, 6);
            const gap = [...nums].sort((a, b) => ALL.gap[b] - ALL.gap[a]).slice(0, 6);
            $('rank-top').innerHTML = top.map(n => '<div>' + ball(n) + '<small>' + f[n] + '회</small></div>').join('');
            $('rank-low').innerHTML = low.map(n => '<div>' + ball(n) + '<small>' + f[n] + '회</small></div>').join('');
            $('rank-gap').innerHTML = gap.map(n => '<div>' + ball(n) + '<small>' + ALL.gap[n] + '주째</small></div>').join('');
            // 패턴 분포
            const odd = Array(7).fill(0), sums = {}, zone = Array(5).fill(0); let consec = 0;
            for (const d of list) {
                const a = analyze(d.n); odd[a.odd]++; if (a.consec) consec++;
                const k = a.sum < 100 ? '~99' : a.sum < 125 ? '100~124' : a.sum < 150 ? '125~149' : a.sum < 175 ? '150~174' : '175~'; sums[k] = (sums[k] || 0) + 1;
                d.n.forEach(x => zone[Math.min(4, Math.floor((x - 1) / 10))]++);
            }
            const pct = (v, t) => (v / t * 100).toFixed(1) + '%';
            const bars = rows => { const top = Math.max(...rows.map(r => r[1] / r[2])) || 1; return rows.map(([l, v, t]) => '<div class="pr"><span>' + l + '</span><div class="fb"><i style="width:' + (v / t / top * 100).toFixed(1) + '%"></i></div><b>' + pct(v, t) + '</b></div>').join(''); };
            const N = list.length;
            $('p-odd').innerHTML = bars([6, 5, 4, 3, 2, 1, 0].map(k => ['홀' + k + ':짝' + (6 - k), odd[k], N]));
            $('p-sum').innerHTML = bars(['~99', '100~124', '125~149', '150~174', '175~'].map(k => [k, sums[k] || 0, N]));
            $('p-zone').innerHTML = bars(['1~10', '11~20', '21~30', '31~40', '41~45'].map((k, i) => [k, zone[i], N * 6]));
            $('p-consec').innerHTML = '연속번호(예: 7·8)가 하나 이상 포함된 회차 <b>' + pct(consec, N) + '</b> · 분석 회차 <b>' + N + '</b>회';
        }
        document.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => { range = +b.dataset.range; document.querySelectorAll('[data-range]').forEach(x => x.classList.toggle('on', x === b)); render(); }));
        $('bonus').addEventListener('change', e => { bonus = e.target.checked; render(); });
        render();
    }

    /* ---------- 당첨 확인 ---------- */
    function checkTool() {
        latestCard();
        const pk = picker($('pk'), render, { single: true });
        $('pk-reset').addEventListener('click', () => pk.reset());
        $('pk-auto').addEventListener('click', () => pk.set(generate('random', [], new Set(), false)));
        function render() {
            const c = pk.fixed();
            $('pick').innerHTML = c.length ? c.map(n => ball(n)).join('') : '<span class="dim">아래 번호판에서 6개를 골라 주세요</span>';
            const out = $('out');
            if (c.length < 6) { out.classList.add('empty'); $('ck-sum').innerHTML = ''; $('ck-list').innerHTML = ''; $('ck-head').textContent = (6 - c.length) + '개 더 골라 주세요'; return; }
            out.classList.remove('empty');
            const set = new Set(c), hits = [], cnt = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
            for (const d of DRAWS) {
                const m = d.n.filter(x => set.has(x)).length;
                const rank = m === 6 ? 1 : m === 5 && set.has(d.b) ? 2 : m === 5 ? 3 : m === 4 ? 4 : m === 3 ? 5 : 0;
                if (rank) { cnt[rank]++; hits.push({ d, rank }); }
            }
            const best = hits.reduce((a, h) => !a || h.rank <= a.rank ? h : a, null);
            $('ck-head').textContent = best ? '역대 최고 성적: ' + best.rank + '등 (제' + best.d.no + '회)' : '1~5등에 한 번도 걸리지 않은 번호예요';
            $('ck-sum').innerHTML = [1, 2, 3, 4, 5].map(r => '<div><span>' + r + '등</span><b>' + cnt[r] + '</b></div>').join('');
            hits.sort((a, b) => a.rank - b.rank || b.d.no - a.d.no);
            $('ck-list').innerHTML = hits.slice(0, 30).map(h => '<div class="hit"><span class="hr r' + h.rank + '">' + h.rank + '등</span><span class="hn">제' + h.d.no + '회 <small>' + fmtDate(h.d.t) + '</small></span><div class="balls sm">' + h.d.n.map(n => ball(n, set.has(n) ? '' : 'off')).join('') + '<i class="plus">+</i>' + ball(h.d.b, 'bonus' + (set.has(h.d.b) ? '' : ' off')) + '</div></div>').join('') + (hits.length > 30 ? '<p class="note">상위 30건만 보여 드려요 (전체 ' + hits.length + '건)</p>' : '');
        }
        render();
        // 회차 조회
        const q = $('q-no'); q.max = LAST.no; q.placeholder = '1 ~ ' + LAST.no;
        function lookup() {
            const n = Math.round(+q.value); const d = DRAWS[n - 1];
            $('q-out').innerHTML = d ? '<div class="lt-h"><b>제' + d.no + '회</b><span>' + fmtDate(d.t) + ' 추첨</span></div><div class="balls">' + d.n.map(x => ball(x)).join('') + '<i class="plus">+</i>' + ball(d.b, 'bonus') + '</div>' : '<p class="note">1부터 ' + LAST.no + ' 사이의 회차를 넣어 주세요.</p>';
        }
        q.addEventListener('input', lookup); q.value = LAST.no; lookup();
    }

    if (tool === 'gen') genTool();
    if (tool === 'stats') statsTool();
    if (tool === 'check') checkTool();
    window.ZAPLOTTO = { DRAWS, analyze, bestHistory, generate, balanced, ALL };
})();

function applyThemeIcon() { const i = document.getElementById('theme-icon'); if (i) i.className = document.documentElement.classList.contains('light') ? 'fa-solid fa-moon' : 'fa-solid fa-sun'; }
function toggleTheme() { const r = document.documentElement; const l = !r.classList.contains('light'); r.classList.toggle('light', l); r.classList.toggle('dark', !l); try { localStorage.setItem('zapip-theme', l ? 'light' : 'dark'); } catch (e) { } applyThemeIcon(); }
applyThemeIcon();
