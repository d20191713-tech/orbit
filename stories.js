/* Orbit for phone — «Итоги»: the week, the month or the year as stories.
   Full screen, a bar per slide at the top; tap right — next, tap left — back, hold — pause, swipe down / × / «Назад» — close.
   Everything is counted on the phone from Orbit's own data: money (Summa), tasks (Today), focus, habits, cards, notes. */
const STORIES = (() => {
  const LS = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const DAY = 864e5;
  const d0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const keyOf = d => dayKey(d);
  const money = v => Math.round(v).toLocaleString("ru-RU") + " сум";
  const short = v => v >= 1e6 ? (Math.round(v / 1e5) / 10).toLocaleString("ru-RU") + " млн" : v >= 1e4 ? Math.round(v / 1e3) + "k" : String(Math.round(v));

  /* the period: this week (on Monday — the last one), this month (first 3 days — the last one), this year (first week of January — the last one) */
  function period(kind, now){
    now = now || new Date();
    const t = d0(now);
    if (kind === "week"){
      let mon = new Date(t.getTime() - ((t.getDay() + 6) % 7) * DAY);
      if (t.getDay() === 1) mon = new Date(mon.getTime() - 7 * DAY);
      const to = new Date(mon.getTime() + 7 * DAY);
      return { kind, from: mon, to, pFrom: new Date(mon.getTime() - 7 * DAY), pTo: mon, title: "Итоги недели", word: "неделю", prev: "прошлой неделе",
        range: dayTitle(mon) + " — " + dayTitle(new Date(to.getTime() - DAY)), buckets: 7, bucket: d => Math.floor((d0(d) - mon) / DAY), label: i => WD_SHORT[i] };
    }
    if (kind === "month"){
      let y = t.getFullYear(), m = t.getMonth(); if (t.getDate() <= 3){ m--; if (m < 0){ m = 11; y--; } }
      const from = new Date(y, m, 1), to = new Date(y, m + 1, 1), n = Math.round((to - from) / DAY);
      return { kind, from, to, pFrom: new Date(y, m - 1, 1), pTo: from, title: "Итоги месяца", word: "месяц", prev: "прошлом месяце",
        range: MONTHS[m] + " " + y, buckets: n, bucket: d => d.getDate() - 1, label: i => (i + 1) % 5 === 1 ? String(i + 1) : "" };
    }
    let y = t.getFullYear(); if (t.getMonth() === 0 && t.getDate() <= 7) y--;
    return { kind, from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), pFrom: new Date(y - 1, 0, 1), pTo: new Date(y, 0, 1), title: "Итоги года", word: "год", prev: "прошлом году",
      range: String(y), buckets: 12, bucket: d => d.getMonth(), label: i => MONTHS[i].slice(0, 3).toLowerCase() };
  }
  const inP = (ms, a, b) => ms >= a.getTime() && ms < b.getTime();
  const keyIn = (k, a, b) => { if (!k) return false; const p = String(k).slice(0, 10).split("-"); if (p.length < 3) return false; return inP(new Date(+p[0], +p[1] - 1, +p[2]).getTime(), a, b); };
  const keyDate = k => { const p = String(k).slice(0, 10).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };

  /* everything a story needs, counted from the phone's data */
  function stats(kind, now){
    const P = period(kind, now), S = { P };
    // money
    const sc = LS("summa.cache"), all = sc && sc.months ? Object.values(sc.months).flat() : [];
    const tx = all.filter(t => inP(t.t, P.from, P.to)), ptx = all.filter(t => inP(t.t, P.pFrom, P.pTo));
    const sp = tx.filter(t => !t.income), psp = ptx.filter(t => !t.income);
    S.spent = sp.reduce((a, t) => a + (t.amount || 0), 0); S.prevSpent = psp.reduce((a, t) => a + (t.amount || 0), 0);
    S.income = tx.filter(t => t.income).reduce((a, t) => a + (t.amount || 0), 0);
    const cats = {}; sp.forEach(t => cats[t.cat || "Другое"] = (cats[t.cat || "Другое"] || 0) + (t.amount || 0));
    S.cats = Object.keys(cats).map(k => ({ k, v: cats[k] })).sort((a, b) => b.v - a.v);
    S.biggest = sp.slice().sort((a, b) => (b.amount || 0) - (a.amount || 0))[0] || null;
    const freq = {}; sp.forEach(t => { const k = String(t.title || "").trim(); if (k) freq[k] = (freq[k] || 0) + 1; });
    S.often = Object.keys(freq).map(k => ({ k, n: freq[k] })).sort((a, b) => b.n - a.n)[0] || null;
    S.moneyBy = Array(P.buckets).fill(0); sp.forEach(t => { const i = P.bucket(new Date(t.t)); if (i >= 0 && i < P.buckets) S.moneyBy[i] += t.amount || 0; });
    S.txCount = sp.length;
    // tasks
    const td = LS("orbit.today"), tasks = td && td.tasks || [];
    const doneKeys = [];
    tasks.forEach(t => { if (t.repeat && t.doneDays) t.doneDays.forEach(k => keyIn(k, P.from, P.to) && doneKeys.push(k)); else if (t.done && keyIn(t.done, P.from, P.to)) doneKeys.push(t.done); });
    let pDone = 0; tasks.forEach(t => { if (t.repeat && t.doneDays) pDone += t.doneDays.filter(k => keyIn(k, P.pFrom, P.pTo)).length; else if (t.done && keyIn(t.done, P.pFrom, P.pTo)) pDone++; });
    S.done = doneKeys.length; S.prevDone = pDone;
    S.doneBy = Array(P.buckets).fill(0); doneKeys.forEach(k => { const i = P.bucket(keyDate(k)); if (i >= 0 && i < P.buckets) S.doneBy[i]++; });
    const bestI = S.doneBy.indexOf(Math.max(...S.doneBy)); S.bestTaskBucket = S.done ? bestI : -1;
    // focus
    const fo = LS("orbit.focus"), ses = (fo && fo.sessions || []).filter(s => (!s.mode || s.mode === "focus") && inP(s.start, P.from, P.to));
    S.focusMin = ses.reduce((a, s) => a + (s.min || 0), 0); S.sessions = ses.length;
    const ft = {}; ses.forEach(s => { if (s.task) ft[s.task] = (ft[s.task] || 0) + (s.min || 0); });
    S.focusTop = Object.keys(ft).map(k => ({ k, m: ft[k] })).sort((a, b) => b.m - a.m)[0] || null;
    S.focusBy = Array(P.buckets).fill(0); ses.forEach(s => { const i = P.bucket(new Date(s.start)); if (i >= 0 && i < P.buckets) S.focusBy[i] += s.min || 0; });
    // habits
    const gl = LS("orbit.goals"), habits = (gl && gl.habits || []).filter(x => !x.archived);
    S.habitMarks = 0; let bestH = null;
    habits.forEach(x => { const n = (x.done || []).filter(k => keyIn(k, P.from, P.to)).length; S.habitMarks += n; if (!bestH || n > bestH.n) bestH = { k: x.title, n }; });
    S.bestHabit = bestH && bestH.n ? bestH : null; S.habits = habits.length;
    const elapsed = Math.max(1, Math.round((Math.min(Date.now(), P.to.getTime()) - P.from.getTime()) / DAY));
    S.habitRate = habits.length ? Math.min(1, S.habitMarks / (habits.length * elapsed)) : 0;
    // cards, notes, goals
    const cd = LS("orbit.cards"); S.cardAnswers = 0; if (cd && cd.log) Object.keys(cd.log).forEach(k => { if (keyIn(k, P.from, P.to)) S.cardAnswers += cd.log[k] || 0; });
    const nt = LS("orbit.notes"); S.notes = (nt && nt.notes || []).filter(n => !n.trashed && inP(n.created || 0, P.from, P.to)).length;
    const ec = LS("orbit.echo"); S.voice = (ec && ec.notes || []).filter(n => inP(n.created || 0, P.from, P.to)).length;
    S.goalsDone = (gl && gl.goals || []).filter(g => g.done && keyIn(typeof g.done === "string" ? g.done : keyOf(new Date(g.done)), P.from, P.to)).length;
    try { S.streak = STREAK.calc(); } catch (e) { S.streak = { n: 0, best: 0 }; }
    return S;
  }

  /* ───────── slides ───────── */
  function countUp(el, to, fmt, delay){
    const t0 = performance.now() + (delay || 0), dur = 1100; let fin = false;
    const step = now => { if (fin) return; const k = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); else fin = true; };
    el.textContent = fmt(0); requestAnimationFrame(step);
    setTimeout(() => { fin = true; el.textContent = fmt(to); }, (delay || 0) + dur + 400);
  }
  const big = (cls) => h("div", { class: "st-big st-in " + (cls || "") });
  function bars(values, P, unit){
    const max = Math.max(1, ...values), w = h("div", { class: "st-bars st-in", style: "--n:" + values.length });
    values.forEach((v, i) => { const b = h("div", { class: "st-bar" }, h("i", { style: "--h:" + Math.max(v > 0 ? 4 : 0, v / max * 100) + "%;--d:" + (300 + i * (600 / values.length)) + "ms" + (v === max && v > 0 ? ";--c:var(--accent2)" : "") }), h("span", { text: P.label(i) })); w.append(b); });
    return w;
  }
  function delta(now, prev, lessGood, P){
    if (!prev) return null;
    const p = Math.round((now - prev) / prev * 100); if (!p) return h("div", { class: "st-chip st-in", text: "как и в " + P.prev });
    const good = lessGood ? p < 0 : p > 0;
    return h("div", { class: "st-chip st-in " + (good ? "good" : "bad"), text: (p > 0 ? "▲ на " + p + "% больше" : "▼ на " + (-p) + "% меньше") + ", чем в " + P.prev });
  }

  function slides(S){
    const P = S.P, out = [];
    // 1 — cover
    out.push(el => {
      el.classList.add("st-cover");
      el.append(h("div", { class: "st-kick st-in", text: P.range }), h("h2", { class: "st-title st-in", text: P.title }));
      const f = h("div", { class: "st-flame st-in" }); try { f.append(STREAK.badge({ size: "lg" })); } catch (e) {}
      el.append(f, h("p", { class: "st-sub st-in", text: S.streak.n ? "Серия — " + S.streak.n + " " + plural(S.streak.n, "день", "дня", "дней") + " подряд. Лучшая — " + S.streak.best + "." : "Листай — посмотрим, как прошла " + (P.kind === "week" ? "неделя" : P.kind === "month" ? "месяц" : "год") + "." }));
    });
    // 2 — money total
    if (S.spent > 0) out.push(el => {
      el.classList.add("st-money");
      el.append(h("div", { class: "st-kick st-in", text: "Деньги" }), h("p", { class: "st-sub st-in", text: "За " + P.word + " потрачено" }));
      const n = big(); el.append(n); countUp(n, S.spent, money, 250);
      const d = delta(S.spent, S.prevSpent, true, P); if (d) el.append(d);
      el.append(bars(S.moneyBy, P));
      el.append(h("p", { class: "st-note st-in", text: S.txCount + " " + plural(S.txCount, "покупка", "покупки", "покупок") + " · в среднем " + money(S.spent / Math.max(1, P.kind === "year" ? Math.min(12, new Date(Math.min(Date.now(), P.to - 1)).getMonth() + 1) : Math.ceil((Math.min(Date.now(), P.to.getTime()) - P.from.getTime()) / DAY))) + (P.kind === "year" ? " в месяц" : " в день") + (S.income ? " · доход " + money(S.income) : "") }));
    });
    // 3 — where it went
    if (S.cats.length) out.push(el => {
      el.classList.add("st-cats");
      el.append(h("div", { class: "st-kick st-in", text: "Куда ушли деньги" }), h("h3", { class: "st-h st-in", text: S.cats[0].k + " — " + Math.round(S.cats[0].v / S.spent * 100) + "% всех трат" }));
      const list = h("div", { class: "st-cl" });
      S.cats.slice(0, 5).forEach((c, i) => list.append(h("div", { class: "st-crow st-in", style: "--d:" + (200 + i * 120) + "ms" }, h("div", { class: "st-cl-t" }, h("span", { text: c.k }), h("b", { text: money(c.v) })), h("div", { class: "st-track" }, h("i", { style: "--w:" + (c.v / S.cats[0].v * 100) + "%;--d:" + (350 + i * 120) + "ms" })))));
      el.append(list);
      if (S.biggest) el.append(h("p", { class: "st-note st-in", text: "Самая крупная: " + S.biggest.title + " — " + money(S.biggest.amount) + ", " + dayTitle(new Date(S.biggest.t)) + (S.often && S.often.n > 2 ? ". Чаще всего — «" + S.often.k + "», " + S.often.n + " раз" : "") }));
    });
    // 4 — tasks
    if (S.done > 0) out.push(el => {
      el.classList.add("st-tasks");
      el.append(h("div", { class: "st-kick st-in", text: "Задачи" }), h("p", { class: "st-sub st-in", text: "Сделано за " + P.word }));
      const n = big(); el.append(n); countUp(n, S.done, v => String(Math.round(v)), 250);
      const d = delta(S.done, S.prevDone, false, P); if (d) el.append(d);
      el.append(bars(S.doneBy, P));
      if (S.bestTaskBucket >= 0) el.append(h("p", { class: "st-note st-in", text: "Самый продуктивный " + (P.kind === "year" ? "месяц — " + MONTHS[S.bestTaskBucket].toLowerCase() : P.kind === "week" ? "день — " + WD_FULL[S.bestTaskBucket] : "день — " + (S.bestTaskBucket + 1) + " " + MONTHS_GEN[P.from.getMonth()]) + ": " + S.doneBy[S.bestTaskBucket] + " " + plural(S.doneBy[S.bestTaskBucket], "задача", "задачи", "задач") }));
    });
    // 5 — focus
    if (S.focusMin > 0) out.push(el => {
      el.classList.add("st-focus");
      el.append(h("div", { class: "st-kick st-in", text: "Фокус" }), h("p", { class: "st-sub st-in", text: "В полном фокусе" }));
      const n = big(); el.append(n); countUp(n, S.focusMin, v => { v = Math.round(v); return v >= 60 ? Math.floor(v / 60) + " ч " + (v % 60) + " мин" : v + " мин"; }, 250);
      el.append(h("div", { class: "st-ring st-in", style: "--p:" + Math.min(1, S.focusMin / (P.kind === "week" ? 600 : P.kind === "month" ? 2400 : 24000)) }, h("span", { text: S.sessions + " " + plural(S.sessions, "сессия", "сессии", "сессий") })));
      if (S.focusTop) el.append(h("p", { class: "st-note st-in", text: "Больше всего — «" + S.focusTop.k + "»: " + S.focusTop.m + " мин" }));
    });
    // 6 — the small things
    const tiles = [];
    if (S.habits) tiles.push(["goals", Math.round(S.habitRate * 100) + "%", "привычек выполнено" + (S.bestHabit ? " · лучше всех «" + S.bestHabit.k + "»" : "")]);
    if (S.cardAnswers) tiles.push(["cards", String(S.cardAnswers), plural(S.cardAnswers, "ответ", "ответа", "ответов") + " в карточках"]);
    if (S.notes + S.voice) tiles.push(["notes", String(S.notes + S.voice), plural(S.notes + S.voice, "заметка", "заметки", "заметок") + (S.voice ? ", из них голосом — " + S.voice : "")]);
    if (S.goalsDone) tiles.push(["flame", String(S.goalsDone), plural(S.goalsDone, "цель достигнута", "цели достигнуты", "целей достигнуто")]);
    if (tiles.length) out.push(el => {
      el.classList.add("st-small");
      el.append(h("div", { class: "st-kick st-in", text: "И ещё" }), h("h3", { class: "st-h st-in", text: "Мелочи, из которых всё складывается" }));
      const g = h("div", { class: "st-tiles" });
      tiles.forEach((t, i) => g.append(h("div", { class: "st-tile st-in", style: "--d:" + (200 + i * 140) + "ms" }, icon(t[0]), h("b", { text: t[1] }), h("span", { text: t[2] }))));
      el.append(g);
    });
    // 7 — the end
    out.push(el => {
      el.classList.add("st-end");
      const lines = [];
      if (S.done) lines.push("✓ " + S.done + " " + plural(S.done, "задача", "задачи", "задач"));
      if (S.focusMin) lines.push("◎ " + (S.focusMin >= 60 ? Math.round(S.focusMin / 6) / 10 + " ч" : S.focusMin + " мин") + " фокуса");
      if (S.spent) lines.push("💸 " + short(S.spent) + " сум расходов");
      if (S.streak.n) lines.push("🔥 серия " + S.streak.n);
      const good = S.done + S.focusMin / 25 + S.habitMarks;
      el.append(h("div", { class: "st-kick st-in", text: P.range }), h("h2", { class: "st-title st-in", text: good >= (P.kind === "week" ? 15 : P.kind === "month" ? 50 : 400) ? "Сильно. Так держать!" : good > 0 ? "Хорошее начало" : "Новый " + (P.kind === "week" ? "старт — новая неделя" : P.kind === "month" ? "месяц — новый шанс" : "год — с чистого листа") }));
      const ul = h("div", { class: "st-sum" }); lines.forEach((l, i) => ul.append(h("div", { class: "st-in", style: "--d:" + (200 + i * 120) + "ms", text: l }))); el.append(ul);
      el.append(h("div", { class: "st-actions st-in" }, h("button", { class: "btn ghost", "data-nav": "1", onclick: e => { e.stopPropagation(); open(P.kind); } }, "Ещё раз"), h("button", { class: "btn primary", "data-nav": "1", onclick: e => { e.stopPropagation(); close(); } }, "Готово")));
    });
    return out;
  }

  /* ───────── the viewer ───────── */
  let ov = null, idx = 0, list = [], timer = 0, t0 = 0, left = 0, paused = false;
  const DUR = 6500;
  function open(kind, now){
    close(true);
    const S = stats(kind || "week", now);
    list = slides(S); idx = 0;
    ov = h("div", { class: "st-ov", role: "dialog", "aria-label": S.P.title });
    const segs = h("div", { class: "st-segs" }); list.forEach(() => segs.append(h("div", { class: "st-seg" }, h("i"))));
    const x = h("button", { class: "st-x", "aria-label": "Закрыть", "data-nav": "1", onclick: e => { e.stopPropagation(); close(); } }, icon("close"));
    const stage = h("div", { class: "st-stage" });
    ov.append(h("div", { class: "st-bg" }), segs, h("div", { class: "st-head" }, h("span", { class: "st-logo" }, icon("orbit")), h("b", { text: "Orbit · " + { week: "неделя", month: "месяц", year: "год" }[S.P.kind] }), x), stage);
    document.body.append(ov); document.body.classList.add("st-lock");
    void ov.offsetWidth; ov.classList.add("on");   // after a reflow, so it still fades in
    gestures(ov);
    show(0);
    try { localStorage.setItem("orbit.storySeen." + kind, keyOf(S.P.from)); } catch (e) {}
    if (window.OrbitAssist && OrbitAssist.hide) try { OrbitAssist.hide(); } catch (e) {}
  }
  function show(i){
    if (!ov) return;
    idx = Math.max(0, Math.min(list.length - 1, i));
    const stage = ov.querySelector(".st-stage"); stage.innerHTML = "";
    const el = h("div", { class: "st-slide" }); stage.append(el); list[idx](el);
    el.querySelectorAll(".st-in").forEach((x, k) => { if (!x.style.getPropertyValue("--d")) x.style.setProperty("--d", (80 + k * 110) + "ms"); });
    ov.querySelectorAll(".st-seg").forEach((s, k) => { s.classList.toggle("done", k < idx); s.classList.toggle("now", k === idx); const bar = s.firstChild; bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; });
    ov.classList.remove("paused"); paused = false; left = DUR; t0 = Date.now();
    clearTimeout(timer); timer = setTimeout(next, DUR);
  }
  function next(){ if (!ov) return; if (idx >= list.length - 1) { clearTimeout(timer); ov.querySelector(".st-seg.now") && ov.querySelector(".st-seg.now").classList.add("done"); return; } show(idx + 1); }
  function prev(){ show(idx - 1); }
  function pause(on){
    if (!ov || paused === on) return; paused = on; ov.classList.toggle("paused", on);
    if (on) { clearTimeout(timer); left -= Date.now() - t0; }
    else { t0 = Date.now(); timer = setTimeout(next, Math.max(300, left)); }
  }
  function close(now){
    if (!ov) return; clearTimeout(timer);
    const o = ov; ov = null; document.body.classList.remove("st-lock");
    if (now) { o.remove(); return; }
    o.classList.remove("on"); o.classList.add("off"); setTimeout(() => o.remove(), 260);
  }
  function gestures(o){
    let x0 = 0, y0 = 0, tDown = 0, holdT = 0, moved = false, dy = 0, held = false;
    o.addEventListener("pointerdown", e => {
      if (e.target.closest("[data-nav]")) return;
      x0 = e.clientX; y0 = e.clientY; tDown = Date.now(); moved = false; dy = 0; held = false;
      clearTimeout(holdT); holdT = setTimeout(() => { held = true; pause(true); }, 220);
    });
    o.addEventListener("pointermove", e => {
      if (!tDown) return;
      const ddx = e.clientX - x0, ddy = e.clientY - y0;
      if (Math.abs(ddx) > 10 || Math.abs(ddy) > 10) moved = true;
      if (ddy > 0 && Math.abs(ddy) > Math.abs(ddx)) { dy = ddy; o.querySelector(".st-stage").style.transform = "translateY(" + ddy * 0.6 + "px) scale(" + (1 - Math.min(0.08, ddy / 3000)) + ")"; o.style.setProperty("--fade", String(Math.max(0.3, 1 - ddy / 500))); }
    });
    const up = e => {
      if (!tDown) return; clearTimeout(holdT);
      const stage = o.querySelector(".st-stage"), quick = Date.now() - tDown < 260, ddx = e.clientX - x0; tDown = 0;
      if (dy > 110) { close(); return; }
      if (stage) stage.style.transform = ""; o.style.removeProperty("--fade");
      if (held) { pause(false); return; }
      if (moved && Math.abs(ddx) > 50) { ddx < 0 ? next() : prev(); return; }
      if (!moved && quick) { e.clientX < innerWidth * 0.33 ? prev() : next(); }
    };
    o.addEventListener("pointerup", up); o.addEventListener("pointercancel", () => { tDown = 0; clearTimeout(holdT); if (held) pause(false); const s = o.querySelector(".st-stage"); if (s) s.style.transform = ""; });
  }
  // «Назад» on Android and Esc close the stories first
  const back = window.orbitBack;
  window.orbitBack = () => { if (ov) { close(); return true; } return back ? back() : false; };
  addEventListener("keydown", e => { if (!ov) return; if (e.key === "Escape") close(); else if (e.key === "ArrowRight") next(); else if (e.key === "ArrowLeft") prev(); });
  document.addEventListener("visibilitychange", () => { if (ov) pause(document.hidden); });

  /* the entry on the home screen: a ring for the week (lit while not watched yet) and chips for month / year */
  function entry(){
    const P = period("week"), seen = localStorage.getItem("orbit.storySeen.week") === keyOf(P.from);
    const ring = h("button", { class: "st-ring-btn" + (seen ? " seen" : ""), "aria-label": "Итоги недели", onclick: () => open("week") }, h("span", {}, icon("flame")));
    const chip = (k, t) => h("button", { class: "chip", onclick: () => open(k) }, t);
    return h("div", { class: "card st-entry" }, ring, h("div", { class: "grow" }, h("b", { text: "Итоги" }), h("div", { class: "small muted", text: (seen ? "Неделя " : "Новые итоги недели · ") + P.range })),
      h("div", { class: "st-chips" }, chip("week", "Неделя"), chip("month", "Месяц"), chip("year", "Год")));
  }
  return { open, close, stats, period, entry, get isOpen(){ return !!ov; }, next, prev, pause };
})();
