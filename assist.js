/* Orbit Assistant for the phone: a bubble in the corner and a drawer from the right. It answers from everything Orbit keeps on this
   phone — money (Summa), tasks, reminders, calendar, notes, goals, habits, focus, cards, projects, EchoNote, the diary's moods —
   «сколько я потратил в декабре 2025?» → the total, where it went and why, as bars. It can also add a task, a reminder, an event
   or a note after you confirm. Gemini with the key from Orbit's settings. Self-contained: the Orbit pages and Summa both load it.
   Also here: OrbitVoice — speech to text (the system's own recognition where there is one, else a recording that Gemini writes out). */
(() => {
  if (window.OrbitAssist) return;
  const PAGE = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const NO_BUBBLE = PAGE === "assistant.html";
  const LS = { get(k){ try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
  const el = (tag, props, ...kids) => {
    const svg = tag === "svg" || tag === "path" || tag === "circle";
    const e = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
    for (const k in props || {}){ const v = props[k]; if (v == null || v === false) continue;
      if (k === "class") e.setAttribute("class", v); else if (k === "text") e.textContent = v; else if (k === "style") e.style.cssText = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); }
    kids.flat().forEach(c => { if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c))); });
    return e;
  };
  const ICON = {
    spark: "M12 3.5l1.9 4.9 4.9 1.9-4.9 1.9L12 17.1l-1.9-4.9-4.9-1.9 4.9-1.9zM18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z",
    close: "M6 6l12 12M18 6L6 18", send: "M4 12l16-8-6 16-2.5-6.5z", mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
    stop: "M7 7h10v10H7z", trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", check: "M5 12l5 5 9-10", plus: "M12 5v14M5 12h14"
  };
  const icon = (n, s) => { const v = el("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", width: s || 20, height: s || 20 }); v.append(el("path", { d: ICON[n] })); return v; };
  const pad = n => String(n).padStart(2, "0");
  const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const stamp = ms => { if (!ms) return ""; const d = new Date(+ms); return isNaN(d) ? "" : dkey(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  const WD = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const MON = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
  const MON_G = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const key = () => localStorage.getItem("summa.gemini") || "";

  /* ───────── Gemini ───────── */
  /* the newer flash models «think» before answering — seconds of waiting for these small jobs: asked not to (Gemini 3 takes
     a «minimal» level, Gemini 2.5 a budget of 0; a model that takes neither is asked as is). What worked is remembered per model. */
  async function gFetch(model, body, key, signal){
    const mk = "orbit.gthink." + model; let mode = +(localStorage.getItem(mk) || 0);
    for (; mode < 4; mode++){
      const b = JSON.parse(JSON.stringify(body)); b.generationConfig = b.generationConfig || {};
      if (mode === 0) b.generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
      if (mode === 1) b.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      if (mode === 2) b.generationConfig.thinkingConfig = { thinkingLevel: "low" };
      /* a busy model is left after 30 s and the next one is asked */
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 30000); if (signal) signal.addEventListener("abort", () => ac.abort());
      let r; try { r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(b), signal: ac.signal }); }
      catch (e) { clearTimeout(tm); if (signal && signal.aborted) throw e; return { ok: false, status: 504, text: async () => "", clone(){ return this; } }; }
      clearTimeout(tm);
      if (r.status === 400 && mode < 3){ const t = await r.clone().text(); if (!/API_KEY|API key|PERMISSION|location/i.test(t)) { try { localStorage.setItem(mk, String(mode + 1)); } catch (e) {} continue; } }
      return r;
    }
  }

  async function ask(contents, opts){
    opts = opts || {};
    if (!key()) { const e = new Error("nokey"); e.nokey = true; throw e; }
    const body = { contents, generationConfig: Object.assign({ temperature: opts.temperature == null ? 0.25 : opts.temperature }, opts.json ? { responseMimeType: "application/json" } : {}) };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
    let last = "";
    for (const model of opts.fast ? ["gemini-flash-lite-latest", "gemini-flash-latest"] : ["gemini-flash-latest", "gemini-flash-lite-latest"]){
      let r;
      try { r = await gFetch(model, body, key(), opts.signal); }
      catch (e) { if (e && e.name === "AbortError") throw e; throw new Error("Нет интернета — ассистенту нужен Gemini."); }
      if (r.status === 400 || r.status === 401 || r.status === 403){ const t = await r.text(); if (/API_KEY|API key|PERMISSION/i.test(t)) throw new Error("Gemini не принял ключ — проверь его в настройках Orbit."); last = "Gemini ответил ошибкой " + r.status + "."; continue; }
      if (!r.ok){ last = r.status === 429 ? "Gemini сейчас перегружен или дневной лимит исчерпан — попробуй чуть позже." : "Gemini ответил ошибкой " + r.status + "."; continue; }
      const j = await r.json();
      const text = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(x => x.text || "").join("").trim();
      if (!text){ last = "Gemini ничего не ответил."; continue; }
      if (!opts.json) return text;
      try { return JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()); } catch (e) { last = "Не получилось разобрать ответ."; }
    }
    throw new Error(last || "Gemini не ответил.");
  }

  /* ───────── voice: the system's recognition, or a recording written out by Gemini ───────── */
  const OrbitVoice = (() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const native = !!SR && !window.OrbitAndroid;
    let cur = null;
    async function start(h){   // h: { partial(text), final(text), state(s: "listening"|"thinking"|"idle", why) }
      if (cur) return stop();
      if (native){
        const r = new SR(); r.lang = "ru-RU"; r.interimResults = true; r.continuous = false;
        let text = "";
        r.onresult = e => { let fin = "", tmp = ""; for (const x of e.results) (x.isFinal ? (fin += x[0].transcript) : (tmp += x[0].transcript)); text = (fin + tmp).trim(); h.partial && h.partial(text); };
        r.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") { cur = null; h.state && h.state("idle", "Разреши микрофон и распознавание речи для Orbit в настройках телефона."); } };
        r.onend = () => { cur = null; h.state && h.state("idle"); if (text) h.final && h.final(text); };
        cur = { stop: () => { try { r.stop(); } catch (e) {} } };
        try { r.start(); h.state && h.state("listening"); } catch (e) { cur = null; h.state && h.state("idle", "Не получилось включить микрофон."); }
        return;
      }
      if (!navigator.mediaDevices || !window.MediaRecorder){ h.state && h.state("idle", "Этот браузер не умеет записывать звук — напиши текстом."); return; }
      if (!key()){ h.state && h.state("idle", "Для голоса нужен ключ Gemini — добавь его в настройках Orbit."); return; }
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { h.state && h.state("idle", "Разреши Orbit доступ к микрофону."); return; }
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg"].find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
      const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined), chunks = [];
      mr.ondataavailable = e => e.data && e.data.size && chunks.push(e.data);
      const auto = setTimeout(() => stop(), 30000);
      mr.onstop = async () => {
        clearTimeout(auto); stream.getTracks().forEach(t => t.stop()); cur = null;
        const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/webm" });
        if (blob.size < 1500){ h.state && h.state("idle"); return; }
        h.state && h.state("thinking");
        try {
          const b64 = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(",")[1]); fr.onerror = no; fr.readAsDataURL(blob); });
          const t = await ask([{ role: "user", parts: [{ inline_data: { mime_type: (blob.type || "audio/webm").split(";")[0], data: b64 } }, { text: "Запиши дословно, что сказано (русский, может быть узбекский или английский). Только текст, без пояснений и кавычек." }] }], { temperature: 0 });
          h.state && h.state("idle"); h.final && h.final(t.replace(/^["«]|["»]$/g, "").trim());
        } catch (e) { h.state && h.state("idle", e.nokey ? "Нужен ключ Gemini." : e.message); }
      };
      mr.start(); cur = { stop: () => { try { mr.stop(); } catch (e) {} } }; h.state && h.state("listening");
    }
    function stop(){ if (cur) cur.stop(); }
    return { start, stop, get busy(){ return !!cur; }, native };
  })();
  window.OrbitVoice = OrbitVoice;

  /* ───────── everything Orbit knows, as compact text for the model ───────── */
  function digest(){
    const out = [], now = new Date();
    const sc = LS.get("summa.cache");
    if (sc && sc.months){
      const st = sc.state || {}, cur = st.mainCur || "UZS";
      out.push("## Summa — деньги. Суммы в сумах (UZS); курс: 1 USD = " + (st.rate || 12000) + " сум, 1 KZT = " + (st.kzt || 26) + " сум. Основная валюта пользователя: " + cur + ".");
      out.push("Формат: дата время | расход/доход | категория | что | сумма в сумах | исходная сумма, если была в другой валюте");
      const yms = Object.keys(sc.months).sort().reverse();
      let lines = 0;
      yms.forEach((ym, i) => {
        const list = (sc.months[ym] || []).slice().sort((a, b) => (a.t || 0) - (b.t || 0));
        if (i < 18 && lines < 6000){
          out.push("### " + ym + " (" + MON[+ym.slice(5) - 1] + " " + ym.slice(0, 4) + ")");
          const tot = {}, cnt = {}; let sp = 0, inc2 = 0;
          list.forEach(t => { if (t.income) inc2 += t.amount || 0; else { const c = t.cat || "Другое"; sp += t.amount || 0; tot[c] = (tot[c] || 0) + (t.amount || 0); cnt[c] = (cnt[c] || 0) + 1; } });
          out.push("ТОЧНЫЕ ИТОГИ месяца (уже посчитаны): расход " + Math.round(sp) + ", доход " + Math.round(inc2) + "; по категориям: " + Object.keys(tot).sort((x, y) => tot[y] - tot[x]).map(k => k + " " + Math.round(tot[k]) + " (" + cnt[k] + " шт.)").join(", "));
          list.forEach(t => { lines++; out.push(stamp(t.t) + " | " + (t.income ? "доход" : "расход") + " | " + (t.cat || "") + " | " + (t.title || "") + " | " + Math.round(t.amount || 0) + (t.cur && t.cur !== "UZS" && t.orig ? " | " + t.orig + " " + t.cur : "")); });
        } else {
          const by = {}; let inc = 0;
          list.forEach(t => { if (t.income) inc += t.amount || 0; else by[t.cat || "Другое"] = (by[t.cat || "Другое"] || 0) + (t.amount || 0); });
          out.push("### " + ym + " итоги: " + Object.keys(by).map(k => k + " " + Math.round(by[k])).join("; ") + (inc ? "; доход " + Math.round(inc) : ""));
        }
      });
      const rest = {}; ["budgets", "subs", "incomes", "debts", "customExp", "customInc"].forEach(k => { if (st[k] && st[k].length) rest[k] = st[k]; });
      if (Object.keys(rest).length) out.push("Бюджеты, подписки, доходы, долги: " + JSON.stringify(rest));
    }
    const today = LS.get("orbit.today");
    if (today && today.tasks){
      out.push("## Today — задачи. day = на какой день, done = день выполнения, repeat = повтор (days: 1 пн … 7 вс), doneDays = дни выполнения повторяющейся");
      today.tasks.forEach(t => out.push(JSON.stringify({ title: t.title, day: t.day || "", time: t.time || undefined, done: t.done || undefined, doneAt: t.doneAt ? stamp(t.doneAt) : undefined, repeat: t.repeat || undefined, doneDays: t.doneDays && t.doneDays.length ? t.doneDays.slice(-60) : undefined, est: t.est || undefined, focus: t.focus || undefined, important: t.important || undefined, urgent: t.urgent || undefined, steps: t.steps && t.steps.length ? t.steps.map(s => (s.done ? "✓ " : "· ") + s.t) : undefined })));
    }
    const rem = LS.get("orbit.remind");
    if (rem && rem.items){ out.push("## Remind — напоминания"); rem.items.forEach(r => out.push(JSON.stringify({ title: r.title, at: stamp(r.at), repeat: r.repeat || undefined, done: r.done || undefined, series: r.series && r.series.length ? r.series.slice(-30) : undefined }))); }
    const cal = LS.get("orbit.calendar");
    if (cal && cal.events){ out.push("## Calendar — события"); cal.events.forEach(e => out.push(JSON.stringify({ title: e.title, start: e.allDay ? dkey(new Date(e.start)) : stamp(e.start), end: e.end ? stamp(e.end) : undefined, allDay: e.allDay || undefined, repeat: e.repeat || undefined, note: e.note || undefined }))); }
    const goals = LS.get("orbit.goals");
    if (goals){
      if (goals.goals && goals.goals.length){ out.push("## Goals — цели"); goals.goals.forEach(g => out.push(JSON.stringify({ title: g.title, why: g.why || undefined, kind: g.kind, current: g.current, target: g.target, start: g.start, unit: g.unit || undefined, deadline: g.deadline || undefined, done: g.done || undefined, steps: g.steps && g.steps.length ? g.steps.map(s => (s.done ? "✓ " : "· ") + s.t) : undefined }))); }
      if (goals.habits && goals.habits.length){ out.push("## Привычки (done = дни выполнения)"); goals.habits.forEach(x => out.push(JSON.stringify({ title: x.title, days: x.days, done: (x.done || []).slice(-90), archived: x.archived || undefined }))); }
    }
    const focus = LS.get("orbit.focus");
    if (focus && focus.sessions && focus.sessions.length){
      const by = {}; focus.sessions.filter(s => !s.mode || s.mode === "focus").forEach(s => { const k = dkey(new Date(s.start)); by[k] = by[k] || { min: 0, tasks: {} }; by[k].min += s.min || 0; if (s.task) by[k].tasks[s.task] = (by[k].tasks[s.task] || 0) + (s.min || 0); });
      out.push("## Focus — минуты фокуса по дням"); Object.keys(by).sort().slice(-180).forEach(k => out.push(k + ": " + by[k].min + " мин" + (Object.keys(by[k].tasks).length ? " (" + Object.keys(by[k].tasks).map(t => t + " " + by[k].tasks[t]).join(", ") + ")" : "")));
    }
    const notes = LS.get("orbit.notes");
    if (notes && notes.notes){ out.push("## Notes — заметки"); notes.notes.filter(n => !n.trashed).slice(-200).forEach(n => out.push(JSON.stringify({ title: n.title || undefined, text: String(n.text || "").slice(0, 700), labels: n.labels && n.labels.length ? n.labels : undefined, updated: stamp(n.updated) }))); }
    const echo = LS.get("orbit.echo");
    if (echo && echo.notes){ out.push("## EchoNote — голосовые заметки"); echo.notes.slice(-120).forEach(n => out.push(JSON.stringify({ when: stamp(n.created), title: n.title, summary: n.summary && n.summary.length ? n.summary : String(n.text || "").slice(0, 400), tasks: n.tasks && n.tasks.length ? n.tasks.map(t => (t.done ? "✓ " : "· ") + t.t) : undefined }))); }
    const cards = LS.get("orbit.cards");
    if (cards && cards.decks){ out.push("## Cards — колоды карточек"); cards.decks.forEach(d => { const cs = (cards.cards || []).filter(c => c.deck === d.id); out.push(d.name + ": карточек " + cs.length + ", к повторению сегодня " + cs.filter(c => !c.due || c.due <= dkey(now)).length + "; примеры: " + cs.slice(0, 12).map(c => c.front + " — " + c.back).join("; ")); }); }
    const pr = LS.get("orbit.projects");
    if (pr && pr.projects){ out.push("## Projects — проекты (col: 0 надо, 1 в работе, 2 готово)"); pr.projects.filter(p => !p.archived).forEach(p => out.push(JSON.stringify({ name: p.name, desc: p.desc || undefined, cards: (p.cards || []).map(c => [c.col, c.t].join(" ")).slice(0, 60), hours: Math.round((p.log || []).reduce((a, l) => a + Math.max(0, (l.end || 0) - (l.start || 0)), 0) / 36e5 * 10) / 10 }))); }
    const diary = LS.get("orbit.diary");
    if (diary && diary.entries && diary.mode !== "pass"){ out.push("## Diary — только дата, настроение (1–5), заголовок и теги; текст дневника не передаётся"); diary.entries.slice(-120).forEach(e => out.push(e.day + " | настроение " + (e.mood || "—") + " | " + (e.title || "") + (e.tags && e.tags.length ? " | " + e.tags.join(", ") : ""))); }
    let text = out.join("\n");
    if (text.length > 350000) text = text.slice(0, 350000) + "\n…(часть старых данных не поместилась)";
    return text;
  }

  function system(){
    const d = new Date(), name = (LS.get("orbit.settings") || {}).name || "";
    return "Ты — ассистент Orbit, встроенный в личное приложение пользователя" + (name ? " (его зовут " + name + ")" : "") + ". У тебя есть все его данные из Orbit ниже. " +
      "Сегодня " + dkey(d) + ", " + WD[d.getDay()] + ", " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ". Отвечай по-русски, тепло и по делу, коротко (обычно 1–5 предложений), опираясь только на эти данные. " +
      "Итоги месяца и категорий бери из строк «ТОЧНЫЕ ИТОГИ месяца» — они уже посчитаны; другие периоды складывай аккуратно по строкам; деньги пиши с пробелами между тысячами и словом «сум» (или $ если спрашивают в долларах). Если данных нет — честно скажи и подскажи, где их завести. " +
      "Когда вопрос про деньги или время по категориям/дням/проектам — верни разбивку breakdown (3–8 пунктов, по убыванию, value — число, display — как показать, share — доля 0..1, detail — пара примеров «что именно»). " +
      "Когда пользователь просит что-то добавить или это явно полезно — предложи actions: type today|remind|event|note, title, when (ISO «YYYY-MM-DDTHH:MM» или «YYYY-MM-DD», можно пусто). Сам ничего не добавляй — только предлагай. " +
      "Ответ — строго JSON: {\"answer\": \"текст, можно **жирный** и списки «- »\", \"breakdown\": [...], \"actions\": [...]}. Пустые массивы, если не нужно.\n\n=== ДАННЫЕ ORBIT ===\n" + digest();
  }

  /* ───────── adding what the assistant suggested ───────── */
  const PAGE_OF = { today: "today.html", remind: "remind.html", event: "calendar.html", note: "notes.html" };
  function parseWhen(w){
    if (!w) return null; const m = String(w).match(/^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d))?/); if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0); return { d, time: !!m[4] };
  }
  function save(name, data){ if (window.store && window.store.save) return window.store.save(name, data); return LS.set("orbit." + name, data); }
  function load(name, def){ return Object.assign(def, LS.get("orbit." + name) || {}); }
  function doAction(a){
    const w = parseWhen(a.when), title = String(a.title || "").trim(); if (!title) return "";
    if (a.type === "remind"){
      let at = w && w.time ? w.d : null; if (!at){ at = new Date(); at.setHours(at.getHours() + 1, 0, 0, 0); if (w) { at = new Date(w.d); at.setHours(9, 0, 0, 0); } }
      const d = load("remind", { items: [] }); d.items.push({ id: uid(), title, at: at.getTime(), repeat: null, done: false, created: Date.now(), start: Date.now() }); save("remind", d);
      try { window.syncAlarms && window.syncAlarms(); } catch (e) {}
      return "Напомню " + at.getDate() + " " + MON_G[at.getMonth()] + " в " + pad(at.getHours()) + ":" + pad(at.getMinutes());
    }
    if (a.type === "event"){
      const s = w ? w.d : new Date(); const d = load("calendar", { events: [] });
      d.events.push({ id: uid(), title, start: s.getTime(), end: w && w.time ? s.getTime() + 36e5 : null, allDay: !(w && w.time), color: "#8C6EFF", repeat: null, alarm: w && w.time ? 15 : null, created: Date.now() }); save("calendar", d);
      try { window.syncAlarms && window.syncAlarms(); } catch (e) {}
      return "В календаре: " + s.getDate() + " " + MON_G[s.getMonth()];
    }
    if (a.type === "note"){ const d = load("notes", { notes: [] }); d.notes.push({ id: uid(), title: "", text: title, color: "", pinned: false, created: Date.now(), updated: Date.now() }); save("notes", d); return "Заметка сохранена"; }
    const d = load("today", { tasks: [] }); d.tasks.push({ id: uid(), title, day: w ? dkey(w.d) : dkey(new Date()), time: w && w.time ? pad(w.d.getHours()) + ":" + pad(w.d.getMinutes()) : undefined, est: 0, urgent: false, important: false, done: null, steps: [], created: Date.now() }); save("today", d);
    return "В Today" + (w ? " на " + w.d.getDate() + " " + MON_G[w.d.getMonth()] : "");
  }
  const ACT = { today: "В Today", remind: "Напомнить", event: "В календарь", note: "Заметка" };

  /* ───────── the drawer ───────── */
  let root, scrim, drawer, list, input, micBtn, sendBtn, bubble, busy = false, abort = null, open = false;
  const hist = () => (LS.get("orbit.ai") || { msgs: [] }).msgs || [];
  const keep = msgs => LS.set("orbit.ai", { msgs: msgs.slice(-40) });

  function mdInto(box, text){
    const lines = String(text || "").split(/\n/); let ul = null;
    const inline = (parent, s) => s.split(/(\*\*[^*]+\*\*)/).forEach(part => { if (/^\*\*[^*]+\*\*$/.test(part)) parent.append(el("b", { text: part.slice(2, -2) })); else if (part) parent.append(document.createTextNode(part)); });
    lines.forEach(line => {
      const m = line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)/);
      if (m){ if (!ul){ ul = el("ul"); box.append(ul); } const li = el("li"); inline(li, m[1]); ul.append(li); return; }
      ul = null; if (!line.trim()) return; const p = el("p"); inline(p, line); box.append(p);
    });
  }
  function bars(items){
    const max = Math.max(1, ...items.map(x => +x.value || 0));
    const wrap = el("div", { class: "oa-bars" });
    items.slice(0, 10).forEach((x, i) => {
      const row = el("button", { type: "button", class: "oa-bar", "aria-expanded": "false" },
        el("div", { class: "oa-bl" }, el("span", { text: x.label || "" }), el("b", { text: x.display || String(x.value || "") })),
        el("div", { class: "oa-bt" }, el("i", { style: "--w:" + Math.max(3, Math.round((+x.value || 0) / max * 100)) + "%;--d:" + (i * 70) + "ms" })),
        x.detail ? el("div", { class: "oa-bd", text: x.detail }) : null);
      row.addEventListener("click", () => row.setAttribute("aria-expanded", row.getAttribute("aria-expanded") === "true" ? "false" : "true"));
      wrap.append(row);
    });
    return wrap;
  }
  function msgView(m, idx){
    if (m.role === "user") return el("div", { class: "oa-m oa-u" }, el("div", { class: "oa-b", text: m.text }));
    const b = el("div", { class: "oa-b" }); mdInto(b, m.text);
    if (m.breakdown && m.breakdown.length) b.append(bars(m.breakdown));
    if (m.actions && m.actions.length){
      const acts = el("div", { class: "oa-acts" });
      m.actions.slice(0, 4).forEach((a, ai) => {
        const done = (m.done || []).includes(ai);
        const w = parseWhen(a.when);
        const btn = el("button", { type: "button", class: "oa-act" + (done ? " done" : ""), disabled: done },
          icon(done ? "check" : "plus", 16), el("span", { text: (ACT[a.type] || "Добавить") + ": " + a.title + (w ? " · " + w.d.getDate() + " " + MON_G[w.d.getMonth()] + (w.time ? " " + pad(w.d.getHours()) + ":" + pad(w.d.getMinutes()) : "") : "") }));
        btn.addEventListener("click", () => {
          const said = doAction(a); if (!said) return;
          const msgs = hist(); if (msgs[idx]){ msgs[idx].done = (msgs[idx].done || []).concat([ai]); keep(msgs); }
          btn.classList.add("done"); btn.disabled = true; btn.firstChild.replaceWith(icon("check", 16)); note(said);
          if (PAGE === PAGE_OF[a.type] || (PAGE_OF[a.type] && PAGE === "index.html")) setTimeout(() => location.reload(), 700);   // the page shows it at once
        });
        acts.append(btn);
      });
      b.append(acts);
    }
    return el("div", { class: "oa-m oa-a" + (m.error ? " oa-err" : "") }, b);
  }
  function note(text){ const t = el("div", { class: "oa-note", text }); drawer.append(t); setTimeout(() => t.classList.add("out"), 1800); setTimeout(() => t.remove(), 2200); }
  function suggestions(){
    const d = new Date(), prev = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    return ["Сколько я потратил в " + MON[d.getMonth()].replace(/ь$/, "е").replace(/й$/, "е").replace(/т$/, "те") + "?", "На что ушло больше всего денег в " + MON[prev.getMonth()].replace(/ь$/, "е").replace(/й$/, "е").replace(/т$/, "те") + " " + prev.getFullYear() + "?",
      "Что у меня сегодня?", "Как мои привычки на этой неделе?", "Сколько часов я был в фокусе за неделю?", "Напомни завтра в 9 позвонить в банк"];
  }
  function renderList(){
    list.innerHTML = "";
    const msgs = hist();
    if (!msgs.length){
      list.append(el("div", { class: "oa-hello" }, el("div", { class: "oa-orb" }, icon("spark", 30)), el("b", { text: "Спроси что угодно" }),
        el("p", { text: "Я вижу твои деньги, задачи, напоминания, календарь, заметки, цели, привычки и фокус — на этом телефоне." }),
        el("div", { class: "oa-sugg" }, suggestions().map(s => el("button", { type: "button", class: "oa-chip", text: s, onclick: () => send(s) })))));
    } else msgs.forEach((m, i) => list.append(msgView(m, i)));
    if (busy) list.append(el("div", { class: "oa-m oa-a" }, el("div", { class: "oa-b oa-typing" }, el("i"), el("i"), el("i"))));
    requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }
  async function send(text){
    text = String(text || input.value).trim(); if (!text || busy) return;
    input.value = ""; autosize();
    const msgs = hist(); msgs.push({ role: "user", text, at: Date.now() }); keep(msgs);
    busy = true; renderList(); sendBtn.disabled = true;
    try {
      abort = window.AbortController ? new AbortController() : null;
      const turns = hist().slice(-8).filter(m => !m.error).map(m => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.role === "user" ? m.text : JSON.stringify({ answer: m.text }) }] }));
      const r = await ask(turns, { json: true, fast: true, system: system(), signal: abort && abort.signal });
      const ms = hist(); ms.push({ role: "model", text: String(r.answer || "Не нашёл ответа."), breakdown: Array.isArray(r.breakdown) ? r.breakdown.filter(x => x && x.label) : [], actions: Array.isArray(r.actions) ? r.actions.filter(a => a && a.title && ACT[a.type]) : [], at: Date.now() }); keep(ms);
    } catch (e) {
      if (e && e.name === "AbortError") { busy = false; renderList(); sendBtn.disabled = false; return; }
      const ms = hist(); ms.push({ role: "model", error: true, text: e.nokey ? "Чтобы я заработал, нужен ключ Gemini (бесплатный). Открой **Настройки Orbit → Gemini** и вставь ключ." : e.message, at: Date.now() }); keep(ms);
    }
    busy = false; abort = null; sendBtn.disabled = false; renderList();
  }
  function autosize(){ input.style.height = "auto"; input.style.height = Math.min(120, input.scrollHeight) + "px"; }

  function build(){
    const css = el("style", { id: "oa-css" }); css.textContent = CSS; document.head.append(css);
    list = el("div", { class: "oa-list", role: "log", "aria-live": "polite" });
    input = el("textarea", { class: "oa-in", rows: "1", placeholder: "Спроси что угодно…", enterkeyhint: "send", "aria-label": "Вопрос ассистенту" });
    input.addEventListener("input", autosize);
    input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); send(); } });
    micBtn = el("button", { type: "button", class: "oa-ib", "aria-label": "Сказать голосом" }, icon("mic"));
    micBtn.addEventListener("click", () => {
      if (OrbitVoice.busy){ OrbitVoice.stop(); return; }
      const before = input.value;
      OrbitVoice.start({
        partial: t => { input.value = (before ? before + " " : "") + t; autosize(); },
        final: t => { input.value = (before ? before + " " : "") + t; autosize(); if (t) send(); },
        state: (s, why) => { micBtn.classList.toggle("rec", s === "listening"); micBtn.classList.toggle("wait", s === "thinking"); micBtn.replaceChildren(icon(s === "listening" ? "stop" : "mic")); if (why) note(why); }
      });
    });
    sendBtn = el("button", { type: "button", class: "oa-send", "aria-label": "Отправить", onclick: () => send() }, icon("send"));
    const clear = el("button", { type: "button", class: "oa-ib sm", "aria-label": "Очистить разговор", title: "Очистить разговор", onclick: () => { if (abort) abort.abort(); keep([]); busy = false; renderList(); } }, icon("trash", 18));
    const x = el("button", { type: "button", class: "oa-ib", "aria-label": "Закрыть", onclick: () => hide() }, icon("close"));
    drawer = el("aside", { class: "oa-drawer", role: "dialog", "aria-modal": "true", "aria-label": "Ассистент Orbit" },
      el("div", { class: "oa-head" }, el("div", { class: "oa-logo" }, icon("spark", 20)), el("div", { class: "oa-t" }, el("b", { text: "Ассистент" }), el("span", { text: "знает всё, что есть в Orbit" })), clear, x),
      list, el("div", { class: "oa-comp" }, micBtn, input, sendBtn));
    scrim = el("div", { class: "oa-scrim", onclick: () => hide() });
    root = el("div", { class: "oa-root" }, scrim, drawer);
    document.body.append(root);
    if (!NO_BUBBLE){
      bubble = el("button", { type: "button", class: "oa-bubble", "aria-label": "Ассистент Orbit", onclick: () => show() }, el("span", { class: "oa-glow" }), icon("spark", 26));
      document.body.append(bubble);
      if (!localStorage.getItem("orbit.aiHint")){
        const tip = el("div", { class: "oa-tip", text: "Спроси меня про деньги и дела" }); document.body.append(tip);
        const place = () => { tip.style.bottom = "calc(" + (bubble.style.bottom || "18px") + " + 66px)"; };
        setTimeout(() => { place(); tip.classList.add("on"); }, 900); setTimeout(() => { tip.classList.remove("on"); setTimeout(() => tip.remove(), 400); }, 6500);
        bubble.addEventListener("click", () => tip.remove(), { once: true });
        try { localStorage.setItem("orbit.aiHint", "1"); } catch (e) {}
      }
      lift(); addEventListener("resize", lift);
      new MutationObserver(() => { if (!lift.q){ lift.q = true; const go = () => { if (lift.q) { lift.q = false; lift(); } }; requestAnimationFrame(go); setTimeout(go, 150); } }).observe(document.body, { childList: true, subtree: true });
    }
    gestures();
    const back = window.orbitBack;
    window.orbitBack = () => { if (open){ hide(); return true; } return back ? back() : false; };
    document.addEventListener("keydown", e => { if (e.key === "Escape" && open){ e.stopPropagation(); hide(); } }, true);
  }
  /* the bubble stays above the tab bar, the + button and the composer of whatever page it is on */
  function lift(){
    if (!bubble) return;
    let b = 18; const vh = innerHeight;
    document.querySelectorAll(".tabs, .fab, .composer, .qfab").forEach(x => { const r = x.getBoundingClientRect(); if (r.height && r.top < vh && r.bottom > vh - 260 && r.right > innerWidth - 90) b = Math.max(b, vh - r.top + 12); });
    bubble.style.bottom = "calc(" + Math.round(b) + "px + " + (b === 18 ? "env(safe-area-inset-bottom,0px)" : "0px") + ")";
    bubble.hidden = !!document.querySelector(".scrim, .celebrate, .qa-ov.on, .st-ov");
  }
  function show(){
    if (open) return; open = true; root.classList.add("on"); renderList();
    if (bubble) bubble.classList.add("away");
    setTimeout(() => { if (!matchMedia("(pointer: coarse)").matches) input.focus(); }, 280);
  }
  function hide(){
    if (!open) return; open = false; root.classList.remove("on"); drawer.style.transform = ""; scrim.style.opacity = "";
    if (bubble) bubble.classList.remove("away");
    OrbitVoice.stop(); const a = document.activeElement; if (a && drawer.contains(a)) a.blur();
  }
  /* swipe: from the right edge to the left opens it; the drawer to the right closes it */
  function gestures(){
    let x0 = 0, y0 = 0, mode = "", dx = 0, t0 = 0;
    addEventListener("touchstart", e => {
      if (e.touches.length !== 1) return; const t = e.touches[0];
      if (open && drawer.contains(e.target) && !(e.target.closest && e.target.closest(".oa-in, .oa-sugg, .oa-bars"))){ mode = "close?"; }
      else if (!open && !NO_BUBBLE && t.clientX > innerWidth - 20 && !document.querySelector(".scrim, .celebrate, .st-ov")) mode = "open?";
      else { mode = ""; return; }
      x0 = t.clientX; y0 = t.clientY; dx = 0; t0 = Date.now();
    }, { passive: true });
    addEventListener("touchmove", e => {
      if (!mode) return; const t = e.touches[0], ddx = t.clientX - x0, ddy = t.clientY - y0;
      if (mode.endsWith("?")){ if (Math.abs(ddx) < 10 && Math.abs(ddy) < 10) return; if (Math.abs(ddy) > Math.abs(ddx)) { mode = ""; return; } mode = mode.slice(0, -1); if (mode === "open"){ root.classList.add("on", "drag"); open = true; renderList(); } else root.classList.add("drag"); }
      e.preventDefault();
      const w = drawer.offsetWidth;
      dx = mode === "open" ? Math.max(0, w + ddx) : Math.max(0, ddx);   // how far the drawer is from fully open
      drawer.style.transform = "translateX(" + dx + "px)"; scrim.style.opacity = String(Math.max(0, 1 - dx / w));
    }, { passive: false });
    addEventListener("touchend", () => {
      if (!mode || mode.endsWith("?")) { mode = ""; return; }
      const w = drawer.offsetWidth, fast = Date.now() - t0 < 250;
      root.classList.remove("drag"); drawer.style.transform = ""; scrim.style.opacity = "";
      if (mode === "open"){ if (dx < w * 0.6 || fast) { open = false; show(); } else { open = true; hide(); } }
      else if (dx > Math.min(110, w * 0.3) || (fast && dx > 30)) hide();
      mode = "";
    });
  }

  const CSS = `
.oa-bubble{position:fixed;right:max(16px,env(safe-area-inset-right,0px));bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:15;width:54px;height:54px;border-radius:50%;border:0;padding:0;display:grid;place-items:center;color:#fff;
  background:linear-gradient(140deg,var(--accent,#7C5CFF),var(--accent2,#22D3EE));box-shadow:0 8px 24px rgba(0,0,0,.28),0 0 0 1px rgba(255,255,255,.12) inset;cursor:pointer;transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .2s,bottom .25s ease;animation:oa-in .5s cubic-bezier(.2,1.4,.4,1) both;-webkit-tap-highlight-color:transparent}
.oa-bubble svg{position:relative;z-index:1;animation:oa-tw 4.5s ease-in-out infinite}
.oa-bubble:active{transform:scale(.9)}
.oa-bubble.away{transform:scale(.4);opacity:0;pointer-events:none}
.oa-glow{position:absolute;inset:-6px;border-radius:50%;background:radial-gradient(closest-side,var(--accent,#7C5CFF),transparent);opacity:.45;animation:oa-br 3.2s ease-in-out infinite;z-index:0}
@keyframes oa-in{from{transform:scale(0) rotate(-40deg)}to{transform:scale(1) rotate(0)}}
@keyframes oa-br{0%,100%{transform:scale(.9);opacity:.3}50%{transform:scale(1.15);opacity:.55}}
@keyframes oa-tw{0%,86%,100%{transform:rotate(0) scale(1)}90%{transform:rotate(18deg) scale(1.15)}95%{transform:rotate(-8deg) scale(.95)}}
.oa-tip{position:fixed;right:16px;z-index:16;background:var(--fg,#111);color:var(--bg,#fff);font:600 13px/1.3 var(--f-body,system-ui);padding:9px 12px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;transform:translateY(6px);transition:.3s;pointer-events:none}
.oa-tip.on{opacity:1;transform:none}
.oa-root{position:fixed;inset:0;z-index:40;pointer-events:none}
.oa-root.on{pointer-events:auto}
.oa-scrim{position:absolute;inset:0;background:rgba(6,8,18,.5);opacity:0;transition:opacity .3s}
.oa-root.on .oa-scrim{opacity:1}
.oa-drawer{position:absolute;top:0;right:0;bottom:0;width:min(92vw,430px);background:var(--sheet,var(--surface,#fff));color:var(--fg,#111);display:flex;flex-direction:column;
  box-shadow:-12px 0 40px rgba(0,0,0,.3);transform:translateX(105%);transition:transform .38s cubic-bezier(.2,.9,.25,1);border-left:1px solid var(--line,#ddd);
  padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);font-family:var(--f-body,system-ui);overscroll-behavior:contain}
.oa-root.on .oa-drawer{transform:none}
.oa-root.drag .oa-drawer,.oa-root.drag .oa-scrim{transition:none}
.oa-head{display:flex;align-items:center;gap:10px;padding:12px 10px 10px 14px;border-bottom:1px solid var(--line,#ddd)}
.oa-logo{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(140deg,var(--accent,#7C5CFF),var(--accent2,#22D3EE));flex:none}
.oa-t{flex:1;min-width:0;display:flex;flex-direction:column}.oa-t b{font-family:var(--f-display,system-ui);font-size:17px}.oa-t span{font-size:12px;color:var(--muted,#666)}
.oa-ib{width:40px;height:40px;border-radius:12px;border:0;background:var(--surface2,#eee);color:var(--muted,#666);display:grid;place-items:center;flex:none;cursor:pointer}
.oa-ib.sm{background:none}
.oa-ib.rec{background:var(--bad,#e33);color:#fff;animation:oa-rec 1.2s ease-in-out infinite}
.oa-ib.wait{opacity:.6}
@keyframes oa-rec{0%,100%{box-shadow:0 0 0 0 rgba(255,80,100,.5)}50%{box-shadow:0 0 0 8px rgba(255,80,100,0)}}
.oa-list{flex:1;overflow-y:auto;padding:14px 12px;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch}
.oa-m{display:flex}.oa-u{justify-content:flex-end}
.oa-b{max-width:88%;padding:10px 13px;border-radius:16px;font-size:14.5px;line-height:1.45;animation:oa-pop .28s cubic-bezier(.2,1.2,.4,1) both}
.oa-u .oa-b{background:var(--accent,#7C5CFF);color:var(--on-accent,#fff);border-bottom-right-radius:6px;white-space:pre-wrap}
.oa-a .oa-b{background:var(--surface2,#eee);border-bottom-left-radius:6px;max-width:94%}
.oa-err .oa-b{background:color-mix(in srgb,var(--bad,#e33) 14%,var(--surface2,#eee))}
.oa-b p{margin:0 0 6px}.oa-b p:last-child{margin:0}.oa-b ul{margin:4px 0 6px;padding-left:18px}.oa-b li{margin:2px 0}
@keyframes oa-pop{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
.oa-typing{display:flex;gap:5px;padding:14px 16px}.oa-typing i{width:7px;height:7px;border-radius:50%;background:var(--muted,#888);animation:oa-dot 1.1s ease-in-out infinite}
.oa-typing i:nth-child(2){animation-delay:.15s}.oa-typing i:nth-child(3){animation-delay:.3s}
@keyframes oa-dot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-5px);opacity:1}}
.oa-bars{display:flex;flex-direction:column;gap:7px;margin-top:10px}
.oa-bar{all:unset;display:block;cursor:pointer;-webkit-tap-highlight-color:transparent}
.oa-bl{display:flex;justify-content:space-between;gap:8px;font-size:13px}.oa-bl span{color:var(--muted,#666);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.oa-bl b{white-space:nowrap}
.oa-bt{height:7px;border-radius:4px;background:color-mix(in srgb,var(--fg,#000) 8%,transparent);overflow:hidden;margin-top:4px}
.oa-bt i{display:block;height:100%;width:var(--w);border-radius:4px;background:linear-gradient(90deg,var(--accent,#7C5CFF),var(--accent2,#22D3EE));transform-origin:left;animation:oa-grow .7s cubic-bezier(.2,.9,.3,1) var(--d) both}
@keyframes oa-grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.oa-bd{display:none;font-size:12px;color:var(--muted,#666);margin-top:4px}
.oa-bar[aria-expanded="true"] .oa-bd{display:block}
.oa-acts{display:flex;flex-direction:column;gap:6px;margin-top:10px}
.oa-act{display:flex;align-items:center;gap:8px;text-align:left;border:1px solid var(--line,#ddd);background:var(--surface,#fff);color:var(--fg,#111);border-radius:12px;padding:9px 11px;font:600 13px/1.3 var(--f-body,system-ui);cursor:pointer}
.oa-act svg{color:var(--accent,#7C5CFF);flex:none}
.oa-act.done{opacity:.6}.oa-act.done svg{color:var(--good,#2a8)}
.oa-hello{margin:auto 0;text-align:center;padding:10px 8px;display:flex;flex-direction:column;align-items:center;gap:6px}
.oa-orb{width:64px;height:64px;border-radius:22px;display:grid;place-items:center;color:#fff;background:linear-gradient(140deg,var(--accent,#7C5CFF),var(--accent2,#22D3EE));box-shadow:0 10px 30px color-mix(in srgb,var(--accent,#7C5CFF) 40%,transparent);animation:oa-float 4s ease-in-out infinite}
@keyframes oa-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
.oa-hello b{font-family:var(--f-display,system-ui);font-size:19px;margin-top:6px}.oa-hello p{margin:0 0 8px;color:var(--muted,#666);font-size:13.5px}
.oa-sugg{display:flex;flex-direction:column;gap:7px;width:100%}
.oa-chip{border:1px solid var(--line,#ddd);background:var(--surface,#fff);color:var(--fg,#111);border-radius:14px;padding:10px 12px;text-align:left;font:500 13.5px/1.3 var(--f-body,system-ui);cursor:pointer}
.oa-chip:active{transform:scale(.98)}
.oa-comp{display:flex;align-items:flex-end;gap:8px;padding:10px 10px 12px;border-top:1px solid var(--line,#ddd)}
.oa-in{flex:1;min-height:40px;max-height:120px;resize:none;border:1px solid var(--line,#ddd);background:var(--surface2,#eee);color:var(--fg,#111);border-radius:14px;padding:9px 12px;font:15px/1.35 var(--f-body,system-ui);outline:none;scrollbar-width:none;overflow-y:auto}
.oa-in::-webkit-scrollbar{display:none}
.oa-in:focus{border-color:var(--accent,#7C5CFF)}
.oa-send{width:40px;height:40px;border-radius:12px;border:0;display:grid;place-items:center;color:var(--on-accent,#fff);background:var(--accent,#7C5CFF);flex:none;cursor:pointer}
.oa-send:disabled{opacity:.5}
.oa-note{position:absolute;left:50%;bottom:76px;transform:translateX(-50%);background:var(--fg,#111);color:var(--bg,#fff);padding:8px 12px;border-radius:12px;font:600 13px var(--f-body,system-ui);white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis;transition:opacity .3s;animation:oa-pop .25s both}
.oa-note.out{opacity:0}
@media (prefers-reduced-motion: reduce){.oa-root *,.oa-bubble,.oa-bubble *{animation:none!important;transition:none!important}}
`;
  window.OrbitAssist = { show, hide, ask, digest, send: t => { show(); send(t); }, get open(){ return open; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();
