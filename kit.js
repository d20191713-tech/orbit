/* Orbit for the phone — the shared kit every page loads: helpers, storage, dates in plain Russian, sheets, icons,
   reminders (Android: real alarms through the app; iPhone: while Orbit is open + «в календарь телефона»), Gemini. */
"use strict";

/* ───────── DOM ───────── */
const $ = id => document.getElementById(id);
function h(tag, props, ...kids){
  const e = tag === "svg" || tag === "path" || tag === "circle" ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  if (props) for (const k in props){
    const v = props[k]; if (v == null || v === false) continue;
    if (k === "class") e.setAttribute("class", v); else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "style") e.style.cssText = v;
    else if (k === "value" && "value" in e && tag !== "option") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()){ if (c == null || c === false) continue; e.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return e;
}
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s == null ? "" : s);

/* ───────── dates ───────── */
const pad = n => String(n).padStart(2, "0");
const dayKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const todayKey = () => dayKey(new Date());
const fromKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
const wd = d => (d.getDay() + 6) % 7 + 1;   // Monday 1 … Sunday 7
const MONTHS = ["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const MONTHS_GEN = ["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
const WD_SHORT = ["пн","вт","ср","чт","пт","сб","вс"];
const WD_FULL = ["понедельник","вторник","среда","четверг","пятница","суббота","воскресенье"];
const timeStr = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
const dayTitle = d => d.getDate() + " " + MONTHS_GEN[d.getMonth()];
function whenWord(d){
  const k = daysBetween(new Date(), d);
  if (k === 0) return "сегодня"; if (k === 1) return "завтра"; if (k === -1) return "вчера"; if (k === 2) return "послезавтра";
  if (k > 2 && k < 7) return WD_FULL[wd(d) - 1];
  return dayTitle(d) + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "");
}
function longDate(d){ return WD_FULL[wd(d) - 1].replace(/^./, c => c.toUpperCase()) + ", " + dayTitle(d); }
function hello(){ const hr = new Date().getHours(); return hr < 5 ? "Доброй ночи" : hr < 12 ? "Доброе утро" : hr < 18 ? "Добрый день" : "Добрый вечер"; }
function plural(n, one, few, many){ const a = Math.abs(n) % 100, b = a % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b >= 2 && b <= 4 ? few : many; }
function mins(m){ m = Math.round(m); if (m < 60) return m + " мин"; const hh = Math.floor(m / 60), mm = m % 60; return hh + " ч" + (mm ? " " + mm + " мин" : ""); }

/* «завтра в 9», «в пятницу в 18:30», «через 20 минут», «12 марта», «каждый день в 8», «по будням», «каждую пятницу».
   Returns { date, time (a time was said), repeat: null | { kind: "daily"|"weekly", days: [1..7] }, rest (the words left) }. */
function parseWhen(text, now){
  now = now || new Date();
  let s = " " + String(text || "").replace(/\s+/g, " ").trim() + " ";
  const low = () => s.toLowerCase();
  let date = null, time = false, hh = null, mm = 0, repeat = null;
  const cut = re => { const m = low().match(re); if (!m) return null; s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); return m; };
  const WD = { "понедельник": 1, "пн": 1, "вторник": 2, "вт": 2, "сред": 3, "ср": 3, "четверг": 4, "чт": 4, "пятниц": 5, "пт": 5, "суббот": 6, "сб": 6, "воскресен": 7, "вс": 7 };
  const wdOf = w => { for (const k in WD) if (w.startsWith(k)) return WD[k]; return 0; };
  const WDRE = "(понедельник|вторник|сред[ау]|четверг|пятниц[ау]|суббот[ау]|воскресенье|пн|вт|ср|чт|пт|сб|вс)";
  let m;
  // repeats
  if (cut(/\s(?:каждый|каждое)\s(?:день|утро|вечер)\s|\sежедневно\s/)) repeat = { kind: "daily", days: [1, 2, 3, 4, 5, 6, 7] };
  else if (cut(/\sпо\sбудн(?:ям|ям\sдням|и)\s|\sв\sбудни\s/)) repeat = { kind: "weekly", days: [1, 2, 3, 4, 5] };
  else if (cut(/\sпо\sвыходным\s|\sв\sвыходные\s/)) repeat = { kind: "weekly", days: [6, 7] };
  else if ((m = cut(new RegExp("\\s(?:кажд(?:ый|ую|ое)|по)\\s" + WDRE + "(?:ам|м)?(?:\\s(?:и|,)\\s?" + WDRE + "(?:ам|м)?)*\\s")))){
    const days = []; (m[0].match(new RegExp(WDRE, "g")) || []).forEach(w => { const d = wdOf(w); if (d && !days.includes(d)) days.push(d); });
    repeat = { kind: "weekly", days: days.sort() };
  }
  // in N minutes / hours / days
  if ((m = cut(/\sчерез\s(\d+|полчаса|час|пару)\s?(минут[уы]?|мин|час(?:а|ов)?|ч|д(?:ня|ней|ень)|недел[юи]|)\s/))){
    let n = m[1] === "полчаса" ? 30 : m[1] === "час" ? 1 : m[1] === "пару" ? 2 : Number(m[1]);
    let unit = m[1] === "полчаса" ? "мин" : m[1] === "час" && !m[2] ? "час" : m[2] || "мин";
    if (unit.startsWith("мин")) { date = new Date(now.getTime() + n * 6e4); time = true; }
    else if (unit.startsWith("ч")) { date = new Date(now.getTime() + n * 36e5); time = true; }
    else if (unit.startsWith("д")) date = addDays(now, n);
    else if (unit.startsWith("недел")) date = addDays(now, 7 * n);
  }
  // day words
  if (!date){
    if (cut(/\sпослезавтра\s/)) date = addDays(now, 2);
    else if (cut(/\sзавтра\s/)) date = addDays(now, 1);
    else if (cut(/\sсегодня\s/)) date = new Date(now);
    else if ((m = cut(new RegExp("\\s(?:во?\\s)?" + WDRE + "\\s")))){
      const want = wdOf(m[1]); let k = (want - wd(now) + 7) % 7; if (k === 0) k = 7; date = addDays(now, k);
    }
    else if ((m = cut(/\s(\d{1,2})\s(январ[яь]|феврал[яь]|март[а]?|апрел[яь]|ма[яй]|июн[яь]|июл[яь]|август[а]?|сентябр[яь]|октябр[яь]|ноябр[яь]|декабр[яь])\s/))){
      const mi = ["янв","фев","мар","апр","ма","июн","июл","авг","сен","окт","ноя","дек"].findIndex(p => m[2].startsWith(p));
      date = new Date(now.getFullYear(), mi, Number(m[1])); if (startOfDay(date) < startOfDay(now) && !repeat) date.setFullYear(date.getFullYear() + 1);
    }
    else if ((m = cut(/\s(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?\s/))){
      let y = m[3] ? Number(m[3].length === 2 ? "20" + m[3] : m[3]) : now.getFullYear();
      date = new Date(y, Number(m[2]) - 1, Number(m[1])); if (!m[3] && startOfDay(date) < startOfDay(now)) date.setFullYear(y + 1);
    }
  }
  // time of day
  if (!time){
    if ((m = cut(/\s(?:в|к|на)\s(\d{1,2})(?:[:.](\d{2}))?\s?(утра|дня|вечера|ночи|ч(?:ас(?:а|ов)?)?)?\s/)) || (m = cut(/\s(\d{1,2})[:.](\d{2})\s/))){
      hh = Number(m[1]); mm = m[2] ? Number(m[2]) : 0; const part = m[3] || "";
      if ((part === "дня" || part === "вечера") && hh < 12) hh += 12; if (part === "ночи" && hh === 12) hh = 0;
      if (hh < 24 && mm < 60) time = true; else hh = null;
    }
    else if (cut(/\sутром\s/)) { hh = 9; time = true; }
    else if (cut(/\sднём\s|\sднем\s/)) { hh = 13; time = true; }
    else if (cut(/\sвечером\s/)) { hh = 19; time = true; }
    if (time && hh != null){
      if (!date){
        date = new Date(now); date.setHours(hh, mm, 0, 0);
        if (date <= now && !repeat) date = addDays(date, 1);   // «в 9» said at 10:00 means tomorrow
      } else { date = new Date(date); date.setHours(hh, mm, 0, 0); }
    }
  }
  if (repeat && !date){ date = new Date(now); date.setHours(9, 0, 0, 0); }
  if (repeat){   // the first time it happens
    let d = new Date(date); if (!time) d.setHours(9, 0, 0, 0);
    for (let i = 0; i < 8 && (!repeat.days.includes(wd(d)) || d <= now); i++) d = addDays(d, 1);
    date = d; time = true;
  }
  if (date && !time) date.setHours(0, 0, 0, 0);
  const rest = s.replace(/\s+/g, " ").replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "").trim();
  return { date, time, repeat, rest: rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : "" };
}
/* «15 мин», «1 ч», «1,5 часа», «полчаса» → minutes */
function parseDuration(text){
  let s = " " + String(text || "") + " ", min = 0, m;
  if ((m = s.match(/\s(\d+(?:[.,]\d+)?)\s?(?:ч|час(?:а|ов)?)\s(?:(\d+)\s?(?:м|мин(?:ут[аы]?)?)\s)?/i))){ min = Math.round(parseFloat(m[1].replace(",", ".")) * 60) + (m[2] ? Number(m[2]) : 0); s = s.replace(m[0], " "); }
  else if ((m = s.match(/\s(\d+)\s?(?:м|мин(?:ут[аы]?)?)\s/i))){ min = Number(m[1]); s = s.replace(m[0], " "); }
  else if ((m = s.match(/\sполчаса\s/i))){ min = 30; s = s.replace(m[0], " "); }
  return { min, rest: s.replace(/\s+/g, " ").trim() };
}
function repeatText(r){
  if (!r) return "";
  if (r.kind === "monthly") return "каждый месяц";
  if (r.kind === "yearly") return "каждый год";
  if (r.kind === "daily" || r.days.length === 7) return "каждый день";
  if (r.days.join() === "1,2,3,4,5") return "по будням";
  if (r.days.join() === "6,7") return "по выходным";
  return "по " + r.days.map(d => WD_SHORT[d - 1]).join(", ");
}
/* the next time a repeat happens at or after a moment (keeps the time of day of «at») */
function nextRepeat(at, repeat, after){
  let d = new Date(at); if (!repeat) return d;
  const t = [d.getHours(), d.getMinutes()];
  if (repeat.kind === "monthly" || repeat.kind === "yearly"){   // from the PC's Calendar: the same day of the month / of the year
    const day = d.getDate(), mon = d.getMonth(); let y = new Date(after).getFullYear(), m = repeat.kind === "yearly" ? mon : new Date(after).getMonth();
    for (let i = 0; i < 30; i++){
      const last = new Date(y, m + 1, 0).getDate(), c = new Date(y, m, Math.min(day, last), t[0], t[1], 0, 0);
      if (c >= after) return c;
      if (repeat.kind === "yearly") y++; else { m++; if (m > 11){ m = 0; y++; } }
    }
    return new Date(after);
  }
  d = new Date(after); d.setHours(t[0], t[1], 0, 0);
  for (let i = 0; i < 9; i++){ if (d >= after && repeat.days.includes(wd(d))) return d; d = addDays(d, 1); d.setHours(t[0], t[1], 0, 0); }
  return d;
}

/* ───────── storage ───────── */
const store = {
  load(name, defaults){ try { const v = JSON.parse(localStorage.getItem("orbit." + name) || "null"); return v ? Object.assign(JSON.parse(JSON.stringify(defaults)), v) : JSON.parse(JSON.stringify(defaults)); } catch (e) { return JSON.parse(JSON.stringify(defaults)); } },
  save(name, data){ try { localStorage.setItem("orbit." + name, JSON.stringify(data)); return true; } catch (e) { toast("Память телефона для Orbit заполнена — сохрани резервную копию и удали лишнее."); return false; } },
  raw(name){ try { return JSON.parse(localStorage.getItem(name) || "null"); } catch (e) { return null; } }
};
const settings = store.load("settings", { theme: "neon", name: "" });
/* The nine styles of Orbit on the PC; the chosen one is synchronized between the PC and phones. */
const THEMES = [
  { id: "neon",     name: "Неон-ночь", bg: "#0B0F22", c: ["#121731", "#7C5CFF", "#22D3EE", "#E7EAF6"] },
  { id: "graphite", name: "Графит",    bg: "#16181D", c: ["#1D2027", "#6EA8FE", "#8C9CFF", "#E9EBEF"] },
  { id: "paper",    name: "Бумага",    bg: "#E9E7E1", c: ["#F6F5F1", "#355F96", "#4F82BE", "#22201C"], light: true },
  { id: "black",    name: "Кинозал",   bg: "#050505", c: ["#111111", "#F3F3F3", "#BDBDBD", "#F3F3F3"] },
  { id: "glass",    name: "Стекло",    bg: "#1D2B4F", c: ["#33426A", "#8AB4FF", "#C7A6FF", "#FFFFFF"] },
  { id: "crt",      name: "Терминал",  bg: "#120C02", c: ["#1C1405", "#FFBE4D", "#FF8A1F", "#FFBE4D"] },
  { id: "brutal",   name: "Брутал",    bg: "#FFF6D6", c: ["#FFFFFF", "#111111", "#FF4D2E", "#111111"], light: true },
  { id: "aurora",   name: "Аврора",    bg: "#E9E3F3", c: ["#F8F6FC", "#7A4FE0", "#C2508A", "#1F1830"], light: true },
  { id: "cyber",    name: "Кибер",     bg: "#0A0A12", c: ["#131322", "#F3E600", "#00E5FF", "#F2F2F2"] }
];
function themeId(t){
  t = t || settings.theme;
  if (t === "auto") return matchMedia("(prefers-color-scheme: dark)").matches ? "neon" : "aurora";
  if (t === "dark") return "neon";
  if (t === "light") return "aurora";
  return THEMES.some(x => x.id === t) ? t : "neon";
}
function applyTheme(t){
  const id = themeId(t), th = THEMES.find(x => x.id === id);
  document.documentElement.setAttribute("data-theme", id);
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = th.bg;
}
/* Choose a style: remember it, show it at once and send it to the other devices. */
function setTheme(id){
  const at = Date.now();
  settings.theme = id; settings.themeAt = at;
  settings.prefs = (settings.prefs || []).filter(p => p && p.id !== "theme").concat([{ id: "theme", value: id, at }]);
  store.save("settings", settings); applyTheme();
}
applyTheme();
if (matchMedia) try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (settings.theme === "auto") applyTheme(); }); } catch (e) {}
/* The style carousel: a live miniature of each style; a tap switches Orbit to it at once (on every page and device). */
function themeCarousel(){
  const R = { neon: 9, graphite: 8, paper: 8, black: 5, glass: 11, crt: 0, brutal: 0, aurora: 11, cyber: 2 };
  const row = h("div", { class: "tcar noswipe", role: "radiogroup", "aria-label": "Стиль" });
  const mini = th => {
    const [sf, ac, ac2, fg] = th.c, r = R[th.id] + "px", hard = th.id === "brutal";
    const line = (w, o) => h("i", { style: "width:" + w + "%;background:" + fg + ";opacity:" + o });
    return h("div", { class: "tmini", style: "background:" + th.bg + (th.id === "glass" ? ";background-image:radial-gradient(70% 50% at 0 0,rgba(108,123,255,.6),transparent 70%),radial-gradient(70% 50% at 100% 100%,rgba(255,143,208,.5),transparent 70%)" : th.id === "neon" ? ";background-image:radial-gradient(70% 45% at 0 0,rgba(124,92,255,.35),transparent 70%)" : "") },
      h("div", { class: "tm-card", style: "background:" + sf + ";border-radius:" + r + (hard ? ";border:2px solid #111;box-shadow:3px 3px 0 #111" : th.id === "glass" ? ";background:rgba(255,255,255,.18)" : "") },
        line(70, .9), line(45, .45),
        h("div", { class: "tm-row" }, h("b", { style: "background:" + ac + ";border-radius:" + r }), h("b", { style: "background:" + ac2 + ";border-radius:" + r + ";opacity:.85" }))),
      h("div", { class: "tm-dots" }, ...[ac, ac2, fg].map(c => h("span", { style: "background:" + c }))));
  };
  const cur = () => settings.theme === "auto" ? "auto" : themeId();
  const items = THEMES.map(th => ({ id: th.id, name: th.name, el: mini(th) }));
  const half = h("div", { class: "tmini tm-auto" }, mini(THEMES.find(t => t.id === "neon")), mini(THEMES.find(t => t.id === "aurora")));
  items.push({ id: "auto", name: "Как в телефоне", el: half });
  const btns = items.map(it => {
    const b = h("button", { type: "button", class: "titem", role: "radio", "data-id": it.id, onclick: () => { setTheme(it.id); mark(); b.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); } },
      it.el, h("span", { class: "tname", text: it.name }), h("span", { class: "tcheck", "aria-hidden": "true" }, icon("check")));
    return b;
  });
  function mark(){ const c = cur(); btns.forEach(b => { const on = b.dataset.id === c; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); }); }
  btns.forEach(b => row.append(b)); mark();
  requestAnimationFrame(() => { const on = row.querySelector(".titem.on"); if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; });
  return row;
}

/* ───────── icons (24×24 line icons) ───────── */
const ICONS = {
  orbit: "M7 6.5a7 7 0 0 1 10.5 0M19.4 9.5a7 7 0 0 1-2.4 8.6M13 19.4a7 7 0 0 1-7.9-4.6",
  today: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  remind: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  notes: "M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h5",
  goals: "M5 21V4M5 4h11l-2 4 2 4H5",
  focus: "M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 10v4l2.5 2.5M10 2h4M18.5 5.5l1.5-1.5",
  cards: "M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 8h6M9 12h6",
  calendar: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4M8 14h2M13 14h2M8 17h2",
  projects: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z",
  diary: "M5 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z",
  echo: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  assistant: "M8 9h8a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3zM12 9V5M10 4h4M9.5 13.5h.01M14.5 13.5h.01",
  summa: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18M7 15h4",
  powerdeck: "M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0",
  keystrokes: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM7 9h.01M11 9h.01M15 9h.01M7 13h.01M17 13h.01M8 16h8",
  pulse: "M3 12h4l2-5 4 10 2-5h6",
  library: "M6 12h4M8 10v4M15 11h.01M18 13h.01M7 6h10a5 5 0 0 1 5 5v1a5 5 0 0 1-9 3h-2a5 5 0 0 1-9-3v-1a5 5 0 0 1 5-5z",
  back: "M15 5l-7 7 7 7", copy: "M9 9h11v11H9zM5 15H4V4h11v1", plus: "M12 5v14M5 12h14", check: "M5 12.5l4.5 4.5L19 7.5", close: "M6 6l12 12M18 6L6 18",
  gear: "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.8 1.2V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.2-2.8H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.8-1.2V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.8 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.2 2.8H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1.2z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4", trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4", play: "M7 4l13 8-13 8z", pause: "M7 4h3v16H7zM14 4h3v16h-3z", stop: "M6 6h12v12H6z",
  mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  camera: "M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0", share: "M12 15V3M8 7l4-4 4 4M5 12v8h14v-8",
  pin: "M9 4h6l-1 6 3 3H7l3-3zM12 13v8", lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3", star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  arrow: "M9 5l7 7-7 7", clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 3", grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", chart: "M5 20V10M12 20V4M19 20v-7", sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z", download: "M12 3v12M7 10l5 5 5-5M5 21h14", upload: "M12 21V9M7 14l5-5 5 5M5 3h14",
  repeat: "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4", flame: "M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8a7 7 0 0 0 7 7z",
  volume: "M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11", swap: "M7 7h13l-3-3M17 17H4l3 3",
  calplus: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4M12 13v5M9.5 15.5h5"
};
function icon(name, size){
  const s = h("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
  if (size) { s.setAttribute("width", size); s.setAttribute("height", size); }
  s.append(h("path", { d: ICONS[name] || ICONS.orbit })); return s;
}

/* ───────── the programs ───────── */
const APPS = [
  { id: "today", name: "Today", what: "задачи на день", file: "today.html", grad: ["#7C5CFF", "#38BDF8"] },
  { id: "remind", name: "Remind", what: "напоминания", file: "remind.html", grad: ["#F472B6", "#FB923C"] },
  { id: "summa", name: "Summa", what: "деньги", file: "summa.html", grad: ["#7C5CFF", "#22D3EE"] },
  { id: "calendar", name: "Calendar", what: "всё в одной сетке", file: "calendar.html", grad: ["#38BDF8", "#34D399"] },
  { id: "notes", name: "Notes", what: "заметки", file: "notes.html", grad: ["#FBBF24", "#F97316"] },
  { id: "goals", name: "Goals", what: "цели и привычки", file: "goals.html", grad: ["#34D399", "#22D3EE"] },
  { id: "focus", name: "Focus", what: "таймер фокуса", file: "focus.html", grad: ["#F43F5E", "#F59E0B"] },
  { id: "cards", name: "Cards", what: "карточки", file: "cards.html", grad: ["#A78BFA", "#F472B6"] },
  { id: "projects", name: "Projects", what: "проекты", file: "projects.html", grad: ["#6366F1", "#22D3EE"] },
  { id: "diary", name: "Diary", what: "дневник", file: "diary.html", grad: ["#EC4899", "#8B5CF6"] },
  { id: "echo", name: "EchoNote", what: "голосовые заметки", file: "echo.html", grad: ["#06B6D4", "#6366F1"] },
  { id: "assistant", name: "Assistant", what: "помощник Gemini", file: "assistant.html", grad: ["#8B5CF6", "#06B6D4"] }
];
const PC_ONLY = [
  { id: "powerdeck", name: "PowerDeck", why: "управляет монитором, звуком и питанием компьютера" },
  { id: "keystrokes", name: "KeyStrokes", why: "переназначает клавиши клавиатуры ПК" },
  { id: "pulse", name: "Pulse", why: "показывает нагрузку процессора и видеокарты ПК" },
  { id: "library", name: "Library", why: "запускает игры и программы на ПК" }
];
const appById = id => APPS.find(a => a.id === id);
function appIcon(id, size){
  const a = appById(id); const b = h("div", { class: "ic", style: a ? "background:linear-gradient(135deg," + a.grad[0] + "," + a.grad[1] + ")" : "" }, icon(id));
  if (size) { b.style.width = b.style.height = size + "px"; b.style.borderRadius = Math.round(size * 0.3) + "px"; }
  return b;
}

/* ───────── page frame ───────── */
const IS_HOME = /(^|\/)(index\.html)?$/.test(location.pathname) || /index\.html$/.test(location.pathname);
function header(opts){
  const t = h("header", { class: "top" });
  if (opts.back !== false && !IS_HOME) t.append(h("a", { class: "back", href: "index.html", "aria-label": "Назад в Orbit" }, icon("back")));
  if (opts.app){ const a = appById(opts.app); t.append(h("div", { class: "logo", style: a ? "background:linear-gradient(135deg," + a.grad[0] + "," + a.grad[1] + ")" : "" }, icon(opts.app))); }
  const brand = h("div", { class: "brand" }, h("b", { text: opts.title }), h("span", { text: opts.sub || "" }));
  t.append(brand);
  (opts.actions || []).forEach(a => t.append(h("button", { class: "iconbtn", "aria-label": a.label, title: a.label, onclick: a.on }, icon(a.icon))));
  t.setSub = s => { brand.lastChild.textContent = s; };
  return t;
}
function tabbar(items, current, onPick){
  const nav = h("nav");
  items.forEach(it => nav.append(h("button", { "aria-current": it.id === current ? "page" : null, onclick: () => onPick(it.id) }, icon(it.icon), h("span", { text: it.text }))));
  return h("div", { class: "tabs" }, nav);
}

/* ───────── toast, sheets, fields ───────── */
let toastTimer;
function toast(text, undo, undoText){
  document.querySelectorAll(".toast").forEach(t => t.remove());
  const t = h("div", { class: "toast", role: "status" }, h("span", { text }));
  if (undo) t.append(h("button", { text: undoText || "Отменить", onclick: () => { t.remove(); undo(); } }));
  document.body.append(t);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), undo ? 6000 : 3200);
}
const openSheets = [];
/* a bottom sheet goes away like on any phone: swiped down (from its top bar, or anywhere once its content is scrolled to
   the top), the × in its corner, a tap on the dimmed page, Android «Назад» or Esc */
function sheetGestures(scrim, box, close){
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, mode = "", lastY = 0, lastT = 0, speed = 0;
  const reset = () => { box.style.transition = "transform .22s cubic-bezier(.2,.8,.2,1)"; box.style.transform = ""; scrim.style.background = ""; };
  box.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) { mode = ""; return; }
    const t = e.touches[0], el = e.target, head = el.closest && el.closest(".shead");
    if (!head && (box.scrollTop > 0 || (el.closest && el.closest("input[type=range],.noswipe")))) { mode = ""; return; }
    y0 = lastY = t.clientY; x0 = t.clientX; t0 = lastT = Date.now(); dy = 0; speed = 0; mode = "wait"; box.style.transition = "none";
  }, { passive: true });
  box.addEventListener("touchmove", e => {
    if (!mode) return;
    const t = e.touches[0], ddy = t.clientY - y0, ddx = t.clientX - x0;
    if (mode === "wait"){
      if (Math.abs(ddy) < 8 && Math.abs(ddx) < 8) return;
      if (ddy <= 0 || Math.abs(ddx) > Math.abs(ddy)) { mode = ""; return; }   // scrolling up or sideways: not a dismiss
      mode = "drag"; const a = document.activeElement; if (a && a.blur && box.contains(a)) a.blur();
    }
    e.preventDefault();
    dy = Math.max(0, ddy); const now = Date.now(); speed = (t.clientY - lastY) / Math.max(1, now - lastT); lastY = t.clientY; lastT = now;
    box.style.transform = "translateY(" + dy + "px)";
    scrim.style.background = "rgba(6,8,18," + (0.55 * Math.max(0, 1 - dy / Math.max(240, box.offsetHeight))).toFixed(3) + ")";
  }, { passive: false });
  const end = () => {
    if (mode !== "drag") { mode = ""; return; }
    mode = "";
    if (dy > Math.min(140, box.offsetHeight * 0.3) || speed > 0.6){
      box.style.transition = "transform .2s ease-in"; box.style.transform = "translateY(" + (box.offsetHeight + 40) + "px)"; scrim.style.transition = "background .2s"; scrim.style.background = "rgba(6,8,18,0)";
      setTimeout(close, 190);
    } else reset();
  };
  box.addEventListener("touchend", end); box.addEventListener("touchcancel", end);
}
function sheet(title, build, onSave, opts){
  opts = opts || {};
  const err = h("div", { class: "err" });
  const body = h("div");
  let closed = false;
  const close = () => { if (closed) return; closed = true; scrim.remove(); const i = openSheets.indexOf(close); if (i >= 0) openSheets.splice(i, 1); if (opts.onClose) opts.onClose(); };
  const acts = h("div", { class: "acts" });
  if (opts.onDelete) acts.append(h("button", { class: "btn danger", type: "button", text: opts.deleteText || "Удалить", onclick: () => { close(); opts.onDelete(); } }));
  if (onSave) acts.append(h("button", { class: "btn primary", type: "submit", text: opts.saveText || "Сохранить" }));
  else if (!opts.noClose) acts.append(h("button", { class: "btn ghost", type: "button", text: opts.closeText || "Закрыть", onclick: close }));
  const form = h("form", { onsubmit: e => { e.preventDefault(); if (!onSave) return close(); const p = onSave(); if (p){ err.textContent = p; return; } close(); } }, body, err, acts);
  const shead = h("div", { class: "shead" }, h("div", { class: "grab" }), title ? h("h3", { text: title }) : null,
    h("button", { class: "sx", type: "button", "aria-label": "Закрыть", onclick: close }, icon("close")));
  const box = h("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title }, shead, form);
  const scrim = h("div", { class: "scrim", onclick: e => { if (e.target === scrim) close(); } }, box);
  build(body, close);
  document.body.append(scrim); openSheets.push(close);
  sheetGestures(scrim, box, close);
  const first = body.querySelector("input:not([type=hidden]):not([type=checkbox]),textarea"); if (first && opts.focus) setTimeout(() => first.focus(), 60);
  return close;
}
function menu(title, items){
  sheet(title, (body, close) => {
    const m = h("div", { class: "menu" });
    items.filter(Boolean).forEach(it => m.append(h("button", { type: "button", class: it.bad ? "bad" : "", onclick: () => { close(); it.on(); } }, it.icon ? icon(it.icon) : null, h("span", { text: it.text }))));
    body.append(m);
  }, null, { closeText: "Отмена" });
}
function confirmSheet(title, text, yes, onYes){
  sheet(title, body => body.append(h("p", { class: "muted", style: "margin:0", text })), () => { onYes(); return null; }, { saveText: yes });
}
function field(host, label, value, placeholder, attrs){
  const id = "f" + uid(); if (label) host.append(h("label", { for: id, text: label }));
  const inp = h("input", Object.assign({ class: "field", id, value: value == null ? "" : value, placeholder: placeholder || "" }, attrs || {}));
  host.append(inp); return inp;
}
function area(host, label, value, placeholder, rows){
  const id = "f" + uid(); if (label) host.append(h("label", { for: id, text: label }));
  const t = h("textarea", { class: "field", id, placeholder: placeholder || "", rows: rows || 5 }); t.value = value || "";
  host.append(t); return t;
}
function picker(host, label, options, value){
  const id = "f" + uid(); if (label) host.append(h("label", { for: id, text: label }));
  const sel = h("select", { class: "field", id }, options.map(o => { const v = typeof o === "string" ? o : o.value, t = typeof o === "string" ? o : o.text; return h("option", { value: v, selected: v === value, text: t }); }));
  host.append(sel); return sel;
}
function toggle(host, label, items, index, onPick){
  if (label) host.append(h("label", { text: label }));
  const wrap = h("div", { class: "toggle" });
  const btns = items.map((t, i) => h("button", { type: "button", "aria-pressed": String(i === index), text: t, onclick: () => { btns.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i))); onPick(i); } }));
  wrap.append(...btns); if (host) host.append(wrap); return wrap;
}
function dayChips(host, label, days, onChange){
  if (label) host.append(h("label", { text: label }));
  const wrap = h("div", { class: "chips" }); const set = new Set(days || []);
  WD_SHORT.forEach((w, i) => { const b = h("button", { type: "button", class: "chip", "aria-pressed": String(set.has(i + 1)), text: w, onclick: () => { set.has(i + 1) ? set.delete(i + 1) : set.add(i + 1); b.setAttribute("aria-pressed", String(set.has(i + 1))); onChange([...set].sort()); } }); wrap.append(b); });
  host.append(wrap); return wrap;
}
function emptyState(title, text){ return h("div", { class: "empty" }, h("b", { text: title }), text); }
function checkBtn(on, onclick, extra){ return h("button", { class: "check" + (on ? " on" : "") + (extra ? " " + extra : ""), "aria-label": on ? "Отметить невыполненным" : "Отметить выполненным", onclick: e => { e.stopPropagation(); onclick(); } }, icon("check")); }
/* <input type=datetime-local> value ↔ Date */
const toLocalInput = d => d ? d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()) : "";
const fromLocalInput = s => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };

/* ───────── sound, vibration, wake ───────── */
let audioCtx;
function chime(times){
  try { navigator.vibrate && navigator.vibrate([180, 90, 180]); } catch (e) {}
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audioCtx.currentTime; [0, 1, 2].slice(0, times || 3).forEach(i => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = "sine"; o.frequency.value = [880, 1175, 1568][i];
      g.gain.setValueAtTime(0.0001, t0 + i * 0.22); g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.22 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.5);
      o.connect(g).connect(audioCtx.destination); o.start(t0 + i * 0.22); o.stop(t0 + i * 0.22 + 0.55);
    });
  } catch (e) {}
}
let wakeLock = null;
async function keepAwake(on){ try { if (on && "wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) {} }

/* ───────── reminders (shared by Remind, Today, Focus, Calendar and the home screen) ───────── */
const IS_ANDROID_APP = !!window.OrbitAndroid;
function remindData(){ return store.load("remind", { items: [] }); }
/* the moments between two times: a repeat gives several */
function occurrences(item, from, to){
  const out = []; if (!item.at) return out;
  if (!item.repeat){ const d = new Date(item.at); if (d >= from && d < to) out.push(d); return out; }
  let d = nextRepeat(item.at, item.repeat, new Date(Math.max(from, item.start || 0)));
  for (let i = 0; i < 400 && d < to; i++){
    if (item.until && dayKey(d) > item.until) break;
    if (d >= from && !(item.skip || []).includes(dayKey(d))) out.push(new Date(d));
    d = nextRepeat(item.at, item.repeat, new Date(d.getTime() + 6e4));
  }
  return out;
}
/* every alarm of the next week: reminders, the Focus timer end, Today tasks with a time */
/* a repeating one is sent once with its weekdays: the Android app moves it to the next day itself, so it keeps ringing even if Orbit isn't opened for weeks */
function upcomingAlarms(){
  const now = new Date(), to = addDays(now, 21), list = [];
  remindData().items.filter(i => !i.done).forEach(i => {
    if (i.repeat) { const d = occurrences(i, now, addDays(now, 8))[0]; if (d) list.push({ id: "r-" + i.id, at: d.getTime(), title: i.title, text: repeatText(i.repeat), days: i.repeat.days, page: "remind.html" }); }
    else occurrences(i, now, to).forEach(d => list.push({ id: "r-" + i.id, at: d.getTime(), title: i.title, text: "Напоминание", page: "remind.html" }));
  });
  const f = store.load("focus", {}).timer; if (f && f.endAt && f.endAt > now) list.push({ id: "focus-end", at: f.endAt, title: f.mode === "focus" ? "Фокус закончен — перерыв" : "Перерыв закончился", text: "Focus", page: "focus.html" });
  store.load("calendar", { events: [] }).events.forEach(e => { if (e.alarm == null || e.allDay) return;
    const item = { at: e.start - e.alarm * 6e4, repeat: e.repeat, start: e.created, until: e.until, skip: e.skip }, text = "Событие" + (e.alarm ? " через " + mins(e.alarm) : "");
    if (e.repeat && e.repeat.days && e.repeat.days.length && !e.until && !(e.skip || []).length) { const d = occurrences(item, now, addDays(now, 8))[0]; if (d) list.push({ id: "c-" + e.id, at: d.getTime(), title: e.title, text, days: e.repeat.days, page: "calendar.html" }); }
    else occurrences(item, now, to).forEach(d => list.push({ id: "c-" + e.id, at: d.getTime(), title: e.title, text, page: "calendar.html" })); });
  return list.sort((a, b) => a.at - b.at).slice(0, 100);
}
/* Android: hand every alarm to the system (it rings even when the app is closed) */
function syncAlarms(){ if (IS_ANDROID_APP) try { window.OrbitAndroid.setAlarms(JSON.stringify(upcomingAlarms())); } catch (e) {} }
/* while any Orbit page is open: a due reminder shows a banner, rings and (where allowed) a system notification */
function watchAlarms(){
  if (IS_ANDROID_APP) return;   // the app's own alarms do it
  const seen = store.load("seen", { ids: [] });
  const check = () => {
    const now = Date.now(), from = new Date(now - 10 * 6e4), due = [];
    remindData().items.filter(i => !i.done).forEach(i => occurrences(i, from, new Date(now + 1000)).forEach(d => { const id = "r-" + i.id + "-" + d.getTime(); if (!seen.ids.includes(id)) due.push({ id, title: i.title }); }));
    const f = store.load("focus", {}).timer; if (f && f.endAt && f.endAt <= now && !seen.ids.includes("f-" + f.endAt) && !/focus\.html$/.test(location.pathname)) due.push({ id: "f-" + f.endAt, title: "Focus: время вышло" });
    if (!due.length) return;
    due.forEach(d => seen.ids.push(d.id)); seen.ids = seen.ids.slice(-300); store.save("seen", seen);
    chime(); toast("🔔 " + due.map(d => d.title).join(" · "));
    try { if (window.Notification && Notification.permission === "granted" && navigator.serviceWorker) navigator.serviceWorker.ready.then(r => due.forEach(d => r.showNotification(d.title, { body: "Orbit", tag: d.id, icon: "icon-192.png" }))); } catch (e) {}
  };
  check(); setInterval(check, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
}
/* «в календарь телефона»: an .ics file — the phone's own calendar then reminds even when Orbit is closed */
function addToPhoneCalendar(title, start, minutes, alarmMin, repeat){
  const z = d => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + "00Z";
  const end = new Date(start.getTime() + (minutes || 30) * 6e4);
  const rr = repeat ? "RRULE:FREQ=WEEKLY;BYDAY=" + repeat.days.map(d => ["MO","TU","WE","TH","FR","SA","SU"][d - 1]).join(",") + "\r\n" : "";
  const ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Orbit//RU\r\nBEGIN:VEVENT\r\nUID:" + uid() + "@orbit\r\nDTSTAMP:" + z(new Date()) + "\r\nDTSTART:" + z(start) + "\r\nDTEND:" + z(end) + "\r\n" + rr +
    "SUMMARY:" + String(title).replace(/[,;\\]/g, m => "\\" + m).replace(/\n/g, " ") + "\r\nBEGIN:VALARM\r\nTRIGGER:-PT" + (alarmMin || 0) + "M\r\nACTION:DISPLAY\r\nDESCRIPTION:" + String(title).replace(/[,;\\]/g, m => "\\" + m) + "\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";
  if (IS_ANDROID_APP) { try { window.OrbitAndroid.openCalendar(title, start.getTime(), end.getTime()); return; } catch (e) {} }
  const a = h("a", { href: "data:text/calendar;charset=utf-8," + encodeURIComponent(ics), download: "orbit.ics" }); document.body.append(a); a.click(); a.remove();
}
async function askNotifications(){
  if (IS_ANDROID_APP) { try { window.OrbitAndroid.askPermission(); } catch (e) {} return true; }
  if (!window.Notification) return false;
  if (Notification.permission === "granted") return true;
  try { return (await Notification.requestPermission()) === "granted"; } catch (e) { return false; }
}

/* ───────── Gemini (the same key as Summa's receipts, kept only on this phone) ───────── */
const geminiKey = () => { try { return localStorage.getItem("summa.gemini") || ""; } catch (e) { return ""; } };
function setGeminiKey(k){ try { if (k) localStorage.setItem("summa.gemini", k); else localStorage.removeItem("summa.gemini"); } catch (e) {} }
function keyForm(then){
  let key;
  sheet("Ключ Gemini", body => {
    body.append(h("p", { class: "small muted", style: "margin:0", text: "EchoNote, Assistant и фото чеков в Summa работают через Gemini от Google. Нужен ключ — тот же, что в Summa на компьютере, или новый: aistudio.google.com → Get API key. Бесплатно." }));
    key = field(body, "Ключ", "", geminiKey() ? "ключ сохранён — вставь новый, чтобы заменить" : "вставь ключ одной строкой", { type: "password", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    body.append(h("p", { class: "hint", text: "Ключ хранится только на этом телефоне и никуда, кроме Google, не отправляется." }));
  }, () => {
    const k = key.value.trim();
    if (!k && geminiKey()) return null;
    if (k.length < 20 || /\s/.test(k)) return "Похоже, ключ скопирован не полностью.";
    setGeminiKey(k); toast("Ключ сохранён"); if (then) setTimeout(then, 60); return null;
  }, { saveText: "Сохранить", onDelete: geminiKey() ? () => { setGeminiKey(""); toast("Ключ удалён"); } : null, deleteText: "Удалить ключ" });
}
/* parts: [{ text }] or [{ inline_data: { mime_type, data } }] */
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
async function gemini(parts, opts){
  opts = opts || {};
  if (!geminiKey()) throw new Error("Нужен ключ Gemini — Настройки Orbit → «Ключ Gemini».");
  const body = { contents: [{ parts }], generationConfig: Object.assign({ temperature: opts.temperature == null ? 0.3 : opts.temperature }, opts.json ? { responseMimeType: "application/json" } : {}) };
  let lastErr = "";
  for (const model of opts.fast ? ["gemini-flash-lite-latest", "gemini-flash-latest"] : ["gemini-flash-latest", "gemini-flash-lite-latest"]){
    let r;
    try { r = await gFetch(model, body, geminiKey()); }
    catch (e) { throw new Error("Нет интернета — Gemini недоступен."); }
    if (r.status === 400 || r.status === 401 || r.status === 403){ const t = await r.text(); if (/API_KEY|API key|PERMISSION/i.test(t)) throw new Error("Gemini не принял ключ — проверь его в настройках."); lastErr = "Gemini ответил ошибкой " + r.status + "."; continue; }
    if (!r.ok){ lastErr = r.status === 429 ? "Gemini сейчас перегружен или дневной лимит исчерпан — попробуй позже." : "Gemini ответил ошибкой " + r.status + "."; continue; }
    const j = await r.json();
    const text = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(x => x.text || "").join("").trim();
    if (!text){ lastErr = "Gemini ничего не ответил."; continue; }
    if (!opts.json) return text;
    try { return JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()); } catch (e) { lastErr = "Не получилось разобрать ответ Gemini."; }
  }
  throw new Error(lastErr || "Gemini не ответил.");
}
/* «Разбить на шаги»: one way for Today, Goals and the rest. Any answer shape is understood (an object, a bare list, strings,
   other key names, plain lines). Returns [{ t, day }]. */
async function aiSteps(what, ctx, have, deadline){
  const today = new Date(), dk = dayKey(today);
  const prompt = "Раздели дело на 3–7 конкретных маленьких шагов. Каждый шаг — одно действие на один подход. Начинай с глагола, коротко (до 8 слов), на языке дела, по порядку. " +
    "Для каждого шага day — через сколько дней от сегодня его сделать (0 — сегодня)" + (deadline ? ", все до " + deadline : ", не дальше 14 дней") + ". Сегодня " + dk + ".\n" +
    "Дело: " + what + "\n" + (ctx ? "Подробности: " + ctx + "\n" : "") + (have && have.length ? "Уже есть шаги (не повторяй): " + have.join("; ") + "\n" : "") +
    'Ответ — только JSON: {"steps":[{"text":"Купить коробки","day":0}]}';
  const r = await gemini([{ text: prompt }], { json: true, temperature: 0.4 });
  const list = Array.isArray(r) ? r : r && typeof r === "object" ? (r.steps || r["шаги"] || r.items || r.tasks || Object.values(r).find(Array.isArray) || []) : [];
  const clean = x => String(x || "").replace(/^\s*(?:[-*•]|\d+[.)]|шаг\s*\d+[:.)]?)\s*/i, "").trim();
  const out = list.map(x => typeof x === "string" ? { t: clean(x), day: 0 } : { t: clean(x && (x.text || x.step || x.title || x.name || x.task || x["шаг"])), day: Math.max(0, Math.min(365, parseInt(x && x.day, 10) || 0)) })
    .filter(x => x.t.length > 1);
  if (!out.length) throw new Error("Gemini не предложил шагов — сформулируй дело чуть конкретнее.");
  return out;
}
/* the button for it: shows «думает…», adds what came, says what went wrong */
function stepsButton(get, add){
  const b = h("button", { class: "btn sm ghost", type: "button", style: "margin:4px 0 8px" }, icon("list"), "Разбить на шаги с Gemini");
  b.onclick = async () => {
    const q = get(); if (!q.what) { toast("Сначала напиши, что нужно сделать"); return; }
    if (!geminiKey()) { toast("Нужен ключ Gemini — Настройки Orbit → «Ключ Gemini»"); return; }
    b.disabled = true; const old = b.lastChild.textContent; b.lastChild.textContent = "Gemini думает…";
    try { const st = await aiSteps(q.what, q.ctx, q.have, q.deadline); add(st); toast("Шагов: " + st.length + " — лишние можно убрать"); }
    catch (e) { toast("Не получилось: " + (e.message || e)); }
    b.disabled = false; b.lastChild.textContent = old;
  };
  return b;
}
/* a phone photo is 3–12 MB: shrink it before sending or keeping */
function shrinkImage(file, max){
  max = max || 1600;
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.85).split(",")[1]);
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("Не получилось открыть фото.")); };
    img.src = url;
  });
}
const blobToB64 = b => new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = () => fail(r.error); r.readAsDataURL(b); });

/* ───────── links between programs ───────── */
/* a Today task from anywhere (EchoNote, Notes, the home screen) */
function addTodayTask(title, opts){
  const d = store.load("today", { tasks: [] });
  const t = Object.assign({ id: uid(), title, day: todayKey(), est: 0, urgent: false, important: false, done: null, steps: [], created: Date.now() }, opts || {});
  d.tasks.push(t); store.save("today", d); return t;
}
function addReminder(title, at, repeat){
  const d = remindData(); const r = { id: uid(), title, at: at.getTime(), repeat: repeat || null, done: false, created: Date.now(), start: Date.now() };
  d.items.push(r); store.save("remind", d); syncAlarms(); return r;
}

/* ───────── the streak: days in a row with at least one Today task done ─────────
   A flame next to the number. In the first days of a streak it lights up (a spark, then the flame); afterwards it simply burns,
   and the number rolls on to the next one on every finished day. On round days (7, 14, 30, 100…) it blazes all day and the
   first visit shows a celebration. Before today's first task it waits, dimmed: the streak still holds from yesterday. */
const STREAK = (() => {
  const JUB = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365, 500, 730, 1000];
  const KEY = /^\d{4}-\d\d-\d\d$/;
  let uidN = 0;
  function days(){
    const set = new Set();
    (store.load("today", { tasks: [] }).tasks || []).forEach(t => {
      (t.doneDays || []).forEach(k => { if (KEY.test(k)) set.add(k); });
      if (typeof t.done === "string" && KEY.test(t.done)) set.add(t.done);
      else if (t.done && t.doneAt) set.add(dayKey(new Date(t.doneAt)));
    });
    return set;
  }
  function calc(){
    const set = days(), now = new Date(), tk = todayKey(), today = set.has(tk);
    let n = 0, d = today ? now : addDays(now, -1);
    while (set.has(dayKey(d)) && n < 5000){ n++; d = addDays(d, -1); }
    let best = 0, run = 0, prev = null;
    Array.from(set).sort().forEach(k => { const dd = fromKey(k); run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1; prev = dd; if (run > best) best = run; });
    const next = JUB.find(j => j > n) || null;
    return { n, today, best: Math.max(best, n), set, jubilee: today && JUB.includes(n), next };
  }
  const seenGet = () => { try { return Object.assign({ n: 0, day: "", ign: "", jub: 0 }, JSON.parse(localStorage.getItem("orbit.streakSeen") || "{}")); } catch (e) { return { n: 0, day: "", ign: "", jub: 0 }; } };
  const seenPut = s => { try { localStorage.setItem("orbit.streakSeen", JSON.stringify(s)); } catch (e) {} };
  const reduced = () => matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs, kids){ const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); (kids || []).forEach(c => e.append(c)); return e; }
  /* the flame: three layered tongues, each flickering at its own pace, a glow behind, sparks for the blaze */
  function flameSvg(){
    const id = "fl" + (++uidN);
    const grad = (gid, a, b) => svgEl("linearGradient", { id: gid, x1: "0", y1: "1", x2: "0", y2: "0" }, [svgEl("stop", { offset: "0", "stop-color": a }), svgEl("stop", { offset: "1", "stop-color": b })]);
    return svgEl("svg", { viewBox: "0 0 32 40", class: "fsvg", "aria-hidden": "true" }, [
      svgEl("defs", {}, [grad(id + "a", "#FF3D1F", "#FF9A1F"), grad(id + "b", "#FF9A1F", "#FFD54A"), grad(id + "c", "#FFE58A", "#FFFBEA")]),
      svgEl("g", { class: "fgrp" }, [
        svgEl("path", { class: "f1", fill: "url(#" + id + "a)", d: "M16 1.5c2 7.5 10.5 11.5 10.5 23a10.5 10.5 0 0 1-21 0c0-5.5 3.2-8.8 5.4-10.8 0 3.2 1 5.4 3.1 6.6C13 14 13.8 7.5 16 1.5z" }),
        svgEl("path", { class: "f2", fill: "url(#" + id + "b)", d: "M16.4 12c1.2 4.3 6.4 7.3 6.4 13.6a6.8 6.8 0 0 1-13.6 0c0-3.4 2.1-5.6 3.3-6.6 0 2.1.8 3.4 2.1 3.6-.9-4 .3-7.6 1.8-10.6z" }),
        svgEl("path", { class: "f3", fill: "url(#" + id + "c)", d: "M16.2 22.5c1 2.1 3.4 3.4 3.4 6.4a3.6 3.6 0 0 1-7.2 0c0-2 1.2-3.3 2.2-4 .1 1 .5 1.6 1 1.7-.3-1.4 0-2.8.6-4.1z" })
      ])
    ]);
  }
  /* the number: rolls from the old value to the new one */
  function setNum(el, from, to, delay){
    const tok = el._tok = (el._tok || 0) + 1;   // a newer number wins over a roll still under way
    el.innerHTML = "";
    if (from === to || reduced()){ el.append(h("span", { class: "nr", text: String(to) })); return; }
    const roll = h("span", { class: "nroll" + (to < from ? " down" : "") }, h("span", { text: String(to < from ? to : from) }), h("span", { text: String(to < from ? from : to) }));
    el.append(roll);
    setTimeout(() => { if (el._tok === tok) roll.classList.add("go"); }, delay || 0);
    setTimeout(() => { if (el._tok !== tok) return; el.innerHTML = ""; el.append(h("span", { class: "nr", text: String(to) })); }, (delay || 0) + 900);
  }
  /* the flame and its number, ready for a page header (sm) or the home screen (lg) */
  function badge(opts){
    opts = opts || {};
    const fl = h("span", { class: "flame" }, h("span", { class: "fglow" }), flameSvg(), h("span", { class: "fspark" }), h("span", { class: "fring" }),
      ...[0, 1, 2, 3, 4].map(i => h("span", { class: "fember e" + i })));
    const num = h("span", { class: "snum" });
    const cap = opts.size === "lg" ? h("span", { class: "scap" }) : null;
    const el = h("button", { type: "button", class: "streak " + (opts.size || "sm"), onclick: () => details() }, fl, h("span", { class: "stext" }, num, cap));
    let shown = null;
    el.update = () => {
      const c = calc(), seen = seenGet(), tk = todayKey();
      const from = shown == null ? (seen.n > c.n || !c.today ? c.n : seen.n) : shown;
      const state = c.n === 0 ? "out" : !c.today ? "wait" : c.jubilee ? "blaze" : "lit";
      el.className = "streak " + (opts.size || "sm") + " s-" + state;
      el.setAttribute("aria-label", "Серия: " + c.n + " " + plural(c.n, "день", "дня", "дней") + " подряд" + (state === "wait" ? ", сегодня ещё нет выполненных задач" : ""));
      const grew = c.today && c.n > from;
      const ignite = c.today && c.n > 0 && c.n <= 3 && (grew || seen.ign !== tk) && !reduced();
      if (ignite){ fl.classList.remove("ignite"); void fl.offsetWidth; fl.classList.add("ignite"); setTimeout(() => fl.classList.remove("ignite"), 1700); }
      setNum(num, from, c.n, ignite ? 750 : 150);
      if (cap) cap.textContent = state === "out" ? "начни серию сегодня" : plural(c.n, "день", "дня", "дней") + " подряд" + (state === "wait" ? " · сделай задачу" : "");
      shown = c.n;
      seenPut({ n: c.n, day: tk, ign: ignite ? tk : seen.ign, jub: seen.jub });
      if (c.jubilee && seen.jub !== c.n && opts.celebrate !== false) setTimeout(() => celebrate(c.n), ignite ? 1500 : grew ? 900 : 350);
      return c;
    };
    el.update();
    return el;
  }
  const WORDS = { 3: "Три дня — привычка пускает корни", 7: "Целая неделя без пропусков", 14: "Две недели подряд!", 21: "21 день — привычка сформирована", 30: "Месяц без единого пропуска", 50: "Полсотни дней в огне",
    75: "75 дней — это уже характер", 100: "Сотня! Легендарная серия", 150: "150 дней — неудержимо", 200: "200 дней подряд", 250: "250 дней — четверть тысячи", 300: "300 дней огня", 365: "Целый год каждый день!", 500: "500 дней. Невероятно", 730: "Два года подряд", 1000: "Тысяча дней!" };
  /* a round day: the flame blazes over the whole screen, the number counts up, embers rise */
  function celebrate(n){
    const s = seenGet(); if (s.jub === n) return; s.jub = n; seenPut(s);
    const big = h("span", { class: "flame" }, h("span", { class: "fglow" }), flameSvg(), h("span", { class: "fring" }), ...[0, 1, 2, 3, 4].map(i => h("span", { class: "fember e" + i })));
    const count = h("b", { class: "cnum", text: "0" });
    const ov = h("div", { class: "celebrate", role: "dialog", "aria-modal": "true", "aria-label": n + " дней подряд" },
      h("div", { class: "cembers" }, ...Array.from({ length: 18 }, (_, i) => h("i", { style: "left:" + (4 + (i * 53) % 92) + "%;animation-delay:" + ((i * 0.37) % 2.4).toFixed(2) + "s;animation-duration:" + (2.4 + (i % 5) * 0.35).toFixed(2) + "s" }))),
      h("div", { class: "cbox" }, h("div", { class: "streak lg s-blaze cflame" }, big), count,
        h("div", { class: "ctitle", text: plural(n, "день", "дня", "дней") + " подряд" }), h("p", { text: WORDS[n] || "Серия продолжается" }),
        h("button", { class: "btn primary", type: "button", text: "Так держать" })));
    const close = () => { ov.classList.add("out"); setTimeout(() => ov.remove(), 260); const i = openSheets.indexOf(close); if (i >= 0) openSheets.splice(i, 1); };
    ov.addEventListener("click", close);
    document.body.append(ov); openSheets.push(close);
    try { navigator.vibrate && navigator.vibrate([18, 40, 28]); } catch (e) {}
    const t0 = performance.now(), dur = Math.min(1400, 500 + n * 12);
    const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); count.textContent = String(Math.round(n * e)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    setTimeout(() => { count.textContent = String(n); }, dur + 80);   // a throttled tab still ends on the right number
  }
  /* tap on the flame: the streak, the best one, the last five weeks and the next round day */
  function details(){
    const c = calc();
    sheet("Серия", body => {
      body.append(h("div", { class: "sdet" },
        h("div", {}, h("b", { text: String(c.n) }), h("span", { text: plural(c.n, "день", "дня", "дней") + " подряд" })),
        h("div", {}, h("b", { text: String(c.best) }), h("span", { text: "лучшая серия" })),
        h("div", {}, h("b", { text: c.next ? String(c.next - c.n) : "—" }), h("span", { text: c.next ? "до " + c.next + " " + plural(c.next, "дня", "дней", "дней") : "все рубежи взяты" }))));
      const grid = h("div", { class: "sgrid" }), start = addDays(startOfDay(new Date()), -34);
      ["пн", "вт", "ср", "чт", "пт", "сб", "вс"].forEach(w => grid.append(h("span", { class: "sw", text: w })));
      const off = (wd(start) + 6) % 7; for (let i = 0; i < off; i++) grid.append(h("span"));
      for (let i = 0; i < 35; i++){ const d = addDays(start, i), k = dayKey(d); grid.append(h("span", { class: "sd" + (c.set.has(k) ? " on" : "") + (k === todayKey() ? " now" : ""), title: k, text: String(d.getDate()) })); }
      body.append(grid);
      body.append(h("p", { class: "hint", text: c.n === 0 ? "Выполни любую задачу в Today — и огонёк загорится." : !c.today ? "Сегодня ещё нет выполненных задач — сделай хотя бы одну, чтобы серия не прервалась." : "Сегодня засчитано. Возвращайся завтра — огонёк ждёт." }));
    }, null, { closeText: "Понятно" });
  }
  return { calc, badge, celebrate, details, JUB };
})();

/* ───────── back button (Android) and offline (iPhone) ───────── */
window.orbitBack = () => {
  if (openSheets.length){ openSheets[openSheets.length - 1](); return true; }
  if (window.pageBack && window.pageBack()) return true;
  if (!IS_HOME){ location.href = "index.html"; return true; }
  return false;
};
document.addEventListener("keydown", e => { if (e.key === "Escape" && openSheets.length) openSheets[openSheets.length - 1](); });
if (location.protocol === "https:" && !IS_ANDROID_APP && "serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
addEventListener("load", () => { syncAlarms(); watchAlarms(); });

/* ───────── sync with the PC: every program, through the same secret gist and password as Summa ─────────
   One file per program in the user's gist (orbit-<app>.enc), encrypted like Summa's (PBKDF2-SHA256 → AES-CBC + HMAC).
   Records use these pages' field names; the PC maps them to its programs. Each device keeps what the gist looked like
   after its last sync (the base) and merges three ways per record: additions, edits, deletions from everywhere are kept. */
const SYNC = (() => {
  const ITER = 200000, DESC = "Orbit sync (зашифровано)";
  const s = v => v == null ? "" : String(v), n = (v, d) => { const x = +v; return isFinite(x) ? x : (d || 0); }, b = v => !!v, nul = v => v == null || v === "" ? null : v;
  const strs = a => Array.isArray(a) ? a.filter(x => x != null).map(String) : [];
  const ints = a => Array.isArray(a) ? a.map(Number).filter(x => isFinite(x)) : [];
  const rep = r => r && (Array.isArray(r.days) && r.days.length || r.kind === "monthly" || r.kind === "yearly") ? { kind: s(r.kind) || "weekly", days: ints(r.days) } : null;
  const steps = a => (Array.isArray(a) ? a : []).map(x => ({ t: s(x && x.t), done: b(x && x.done) }));
  const r2 = (v, k) => { const f = Math.pow(10, k); return Math.round(n(v) * f) / f; };
  /* app → its key in storage and its collections: where the list lives, a record's id, the record (canon) */
  const APPS = {
    today: { cols: { tasks: { list: d => d.tasks = d.tasks || [], canon: t => ({ id: s(t.id), title: s(t.title), note: s(t.note), day: nul(t.day), time: s(t.time), est: Math.max(0, n(t.est)), important: b(t.important), urgent: b(t.urgent),
      done: nul(t.done), doneAt: t.done ? (n(t.doneAt) || null) : null, doneDays: strs(t.doneDays), skip: strs(t.skip), repeat: rep(t.repeat), steps: steps(t.steps), focus: Math.max(0, n(t.focus)), created: n(t.created), order: n(t.order) }) } } },
    remind: { cols: { items: { list: d => d.items = d.items || [], canon: r => ({ id: s(r.id), title: s(r.title), at: n(r.at), repeat: rep(r.repeat), start: n(r.start), done: b(r.done), doneAt: r.doneAt ? n(r.doneAt) : null,
      series: strs(r.series), created: n(r.created), group: s(r.group) }) } } },
    notes: { cols: { notes: { list: d => d.notes = d.notes || [], canon: x => ({ id: s(x.id), title: s(x.title), text: s(x.text), color: s(x.color), pinned: b(x.pinned), labels: strs(x.labels), folder: s(x.folder),
      created: n(x.created), updated: n(x.updated), trashed: x.trashed ? n(x.trashed) : null }) } } },
    goals: { cols: {
      goals: { list: d => d.goals = d.goals || [], canon: g => ({ id: s(g.id), title: s(g.title), why: s(g.why), kind: s(g.kind) || ((g.steps || []).length ? "steps" : "number"), target: r2(g.target, 4), current: r2(g.current, 4), start: r2(g.start, 4),
        unit: s(g.unit), deadline: s(g.deadline), color: s(g.color), done: b(g.done), steps: steps(g.steps), created: n(g.created) }) },
      habits: { list: d => d.habits = d.habits || [], canon: x => { const days = ints(x.days).length ? ints(x.days) : [1, 2, 3, 4, 5, 6, 7];
        return { id: s(x.id), title: s(x.title), days, perWeek: x.perWeek != null ? n(x.perWeek) : days.length, done: strs(x.done), archived: b(x.archived), created: n(x.created) }; } } } },
    focus: { cols: {
      tasks: { list: d => d.tasks = d.tasks || [], canon: t => ({ id: s(t.id), title: s(t.title), done: b(t.done), pomos: Math.max(0, n(t.pomos)), created: n(t.created) }) },
      sessions: { list: d => d.sessions = d.sessions || [], id: x => s(Math.round(n(x.start))), keep: x => x.mode && x.mode !== "focus", make: () => ({ mode: "focus" }),
        canon: x => ({ id: s(Math.round(n(x.start))), start: Math.round(n(x.start)), min: Math.max(0, n(x.min)), task: s(x.task) }) } } },
    cards: { cols: {
      decks: { list: d => d.decks = d.decks || [], canon: x => ({ id: s(x.id), name: s(x.name), color: s(x.color), lang: s(x.lang), reverse: b(x.reverse) }) },
      cards: { list: d => d.cards = d.cards || [], canon: c => ({ id: s(c.id), deck: s(c.deck), front: s(c.front), back: s(c.back), due: s(c.due), interval: r2(c.interval, 2), ease: r2(c.ease != null ? c.ease : 2.5, 3),
        reps: n(c.reps), lapses: n(c.lapses), created: n(c.created) }) } } },
    calendar: { cols: { events: { list: d => d.events = d.events || [], canon: e => ({ id: s(e.id), title: s(e.title), start: n(e.start), end: e.allDay || e.end == null ? null : n(e.end), allDay: b(e.allDay), color: s(e.color), sphere: s(e.sphere),
      repeat: rep(e.repeat), alarm: e.allDay || e.alarm == null ? null : n(e.alarm), until: nul(e.until), skip: strs(e.skip), note: s(e.note), created: n(e.created) }) } } },
    projects: { cols: { projects: { list: d => d.projects = d.projects || [], canon: p => ({ id: s(p.id), name: s(p.name), desc: s(p.desc), color: s(p.color), archived: b(p.archived), created: n(p.created), timer: p.timer ? n(p.timer) : null,
      cards: (p.cards || []).map(c => ({ id: s(c.id), t: s(c.t), text: s(c.text), col: Math.max(0, Math.min(2, n(c.col))), created: n(c.created), doneAt: c.doneAt ? n(c.doneAt) : null })),
      log: (p.log || []).map(l => ({ start: n(l.start), end: n(l.end) })) }) } } },
    diary: { skip: d => d.mode === "pass", cols: { entries: { list: d => d.entries = d.entries || [], canon: e => ({ id: s(e.id), day: s(e.day), title: s(e.title), text: s(e.text), mood: n(e.mood), tags: strs(e.tags), created: n(e.created), updated: n(e.updated) }) } } },
    echo: { cols: { notes: { list: d => d.notes = d.notes || [], canon: x => ({ id: s(x.id), created: n(x.created), title: s(x.title), text: s(x.text), summary: strs(x.summary),
      tasks: (x.tasks || []).map(t => ({ t: s(t && t.t), done: b(t && t.done) })), dur: Math.round(n(x.dur)), tags: strs(x.tags), pinned: b(x.pinned) }) },
      /* own styles for speech cleaning — the same on every device */
      styles: { list: d => d.styles = d.styles || [], canon: x => ({ id: s(x.id), name: s(x.name), hint: s(x.hint), instruction: s(x.instruction),
        tone: Math.max(0, Math.min(4, Math.round(n(x.tone, 2)))), length: Math.max(0, Math.min(4, Math.round(n(x.length, 2)))), form: Math.max(0, Math.min(2, Math.round(n(x.form)))), created: n(x.created) }) } } },
    /* the chosen style: one record, so a change on any device reaches the others (the PC keeps it in core settings) */
    settings: { cols: { prefs: { list: d => { d.prefs = d.prefs || []; if (d.themeAt && !d.prefs.some(p => p && p.id === "theme")) d.prefs.push({ id: "theme", value: d.theme, at: d.themeAt }); return d.prefs; },
      canon: p => ({ id: s(p.id), value: s(p.value), at: n(p.at) }) } } },
    assistant: { cols: { history: { list: d => d.history = d.history || [], id: x => s(x.id || Math.round(n(x.at))), keep: x => !!x.error,
      canon: x => ({ id: s(x.id || Math.round(n(x.at))), q: s(x.q), a: s(x.a), mode: s(x.mode), kind: s(x.kind) || "analyze", subject: s(x.subject) || "auto", at: Math.round(n(x.at)), hadImage: b(x.photo || x.hadImage) }) } } }
  };
  /* Summa: the same file and form as Summa's own sync (summa-sync.enc, boxed as "summa"), so money syncs from every Orbit page,
     not only while Summa is open. These functions are Summa's own, copied from summa-mobile.html. */
  const SUMMA = (() => {
    const GH_COLS = ["tx", "subs", "incomes", "debts", "jars", "budgets", "learned"], GH_SCAL = ["rate", "kzt", "rateDate", "customExp", "customInc", "balance"];
    const ymOf = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const uid8 = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    const ghR = (x, n) => { const f = Math.pow(10, n); return Math.round((+x || 0) * f) / f; };
    const ghEmpty = () => { const c = {}; GH_COLS.forEach(k => c[k] = {}); return { c, s: {} }; };

    /* the shared form: the same field names as on the PC */
    function ghCanonOf(st, ms){
      const d = ghEmpty(), c = d.c;
      ["subs", "incomes", "debts", "jars"].forEach(k => (st[k] || []).forEach(x => { if (x && !x.id) x.id = uid8(); }));
      Object.values(ms).flat().forEach(t => { if (t && t.id) c.tx[t.id] = { id: t.id, t: Math.round(+t.t), title: t.title || "", cat: t.cat || "", amount: ghR(t.amount, 2), orig: ghR(t.orig != null ? t.orig : t.amount, 4), cur: t.cur || "UZS", income: !!t.income, src: t.src || "" }; });
      (st.subs || []).forEach(s => c.subs[s.id] = { id: s.id, name: s.name || "", cat: s.cat || "", orig: ghR(s.orig, 4), cur: s.cur || "UZS", day: +s.day || 0, lastPaid: s.lastPaid || null, remind: s.remind == null || s.remind === "" ? null : +s.remind, snooze: s.snooze || null });
      (st.incomes || []).forEach(i => c.incomes[i.id] = { id: i.id, name: i.name || "", cat: i.cat || "", orig: ghR(i.orig, 4), cur: i.cur || "UZS", day: +i.day || 0, lastGot: i.lastGot || null, snooze: i.snooze || null });
      (st.debts || []).forEach(x => c.debts[x.id] = { id: x.id, person: x.person || "", note: x.note || "", orig: ghR(x.orig, 4), cur: x.cur || "UZS", iOwe: !!x.iOwe, due: x.due || null, closed: !!x.closed, created: Math.round(+x.created || 0) });
      (st.jars || []).forEach(j => c.jars[j.id] = { id: j.id, name: j.name || "", target: ghR(j.target, 2), saved: ghR(j.saved, 2), deadline: j.deadline || null });
      (st.budgets || []).forEach(b => { if (b && b.cat) c.budgets[b.cat] = { cat: b.cat, limit: ghR(b.limit, 2) }; });
      Object.keys(st.learned || {}).forEach(k => c.learned[k] = String(st.learned[k]));
      d.s = { rate: ghR(st.rate, 4), kzt: ghR(st.kzt, 4), rateDate: st.rateDate || "", customExp: (st.customExp || []).map(String), customInc: (st.customInc || []).map(String) };
      if (st.balance && st.balance.at) d.s.balance = { amount: Math.round(+st.balance.amount || 0), at: Math.round(+st.balance.at) };
      return d;
    }
    function ghApplyTo(doc, cur){
      const st = Object.assign({}, JSON.parse(JSON.stringify(cur || {})));
      const by = k => { const m = {}; (st[k] || []).forEach(x => { if (x && x.id) m[x.id] = x; }); return m; };
      const vals = k => Object.values((doc.c || {})[k] || {});
      ["subs", "incomes", "debts"].forEach(k => { const old = by(k); st[k] = vals(k).map(o => Object.assign({}, old[o.id] || {}, o)); });
      st.jars = vals("jars").map(o => Object.assign({}, o));
      st.budgets = vals("budgets").map(o => ({ cat: o.cat, limit: +o.limit || 0 }));
      st.learned = Object.assign({}, (doc.c || {}).learned || {});
      const s = doc.s || {};
      if (+s.rate > 100) st.rate = +s.rate;
      if (+s.kzt > 0) st.kzt = +s.kzt;
      if ("rateDate" in s) st.rateDate = s.rateDate || "";
      if (Array.isArray(s.customExp)) st.customExp = s.customExp.map(String);
      if (Array.isArray(s.customInc)) st.customInc = s.customInc.map(String);
      if (s.balance && +s.balance.at > 0) st.balance = { amount: +s.balance.amount || 0, at: +s.balance.at };
      const ms = {};
      vals("tx").sort((a, b) => a.t - b.t).forEach(o => { const ym = ymOf(new Date(+o.t)); (ms[ym] = ms[ym] || []).push({ id: o.id, t: +o.t, title: o.title || "", cat: o.cat || "", amount: +o.amount || 0, orig: +o.orig || 0, cur: o.cur || "UZS", income: !!o.income, src: o.src || "" }); });
      return { st, ms };
    }
    const ghNormalize = doc => { const r = ghApplyTo(doc, {}); return ghCanonOf(r.st, r.ms); };
    function ghJson(d){
      const c = {}; GH_COLS.forEach(k => { const o = {}; Object.keys(d.c[k] || {}).sort().forEach(id => o[id] = d.c[k][id]); c[k] = o; });
      const s = {}; GH_SCAL.forEach(k => { if (d.s && k in d.s) s[k] = d.s[k]; });
      return JSON.stringify({ v: 1, c, s });
    }
    function ghParse(json){ const o = JSON.parse(json || "{}"), d = ghEmpty(); GH_COLS.forEach(k => Object.assign(d.c[k], (o.c || {})[k] || {})); d.s = Object.assign({}, o.s || {}); return d; }

    /* not changed here since the last sync → theirs wins (deletions too); changed only here → ours; changed on both → ours */
    function ghMerge(b, l, r){
      const m = ghEmpty(), H = o => o === undefined ? null : JSON.stringify(o);
      GH_COLS.forEach(col => {
        // this phone's list came back empty while the last sync had several records (data lost or reset): nothing is deleted
        const bc = !Object.keys(l.c[col] || {}).length && Object.keys(b.c[col] || {}).length >= 3 ? {} : (b.c[col] || {});
        const keys = new Set([...Object.keys(bc), ...Object.keys(l.c[col] || {}), ...Object.keys(r.c[col] || {})]);
        keys.forEach(k => {
          const bo = bc[k], lo = (l.c[col] || {})[k], ro = (r.c[col] || {})[k];
          const hb = H(bo), hl = H(lo), hr = H(ro);
          const pick = hl === hb ? ro : hr === hb ? lo : (lo !== undefined ? lo : ro);
          if (pick !== undefined) m.c[col][k] = pick;
        });
      });
      GH_SCAL.forEach(k => {
        const bo = (b.s || {})[k], lo = (l.s || {})[k], ro = (r.s || {})[k];
        let pick;
        if (bo === undefined && ro !== undefined) pick = Array.isArray(lo) && Array.isArray(ro) ? [...new Set([...ro, ...lo].map(String))] : ro;   // first sync here: the shared copy wins, lists joined
        else pick = H(lo) === H(bo) ? (ro !== undefined ? ro : lo) : lo;
        if (pick !== undefined) m.s[k] = pick;
      });
      return m;
    }
    return { empty: ghEmpty, canon: ghCanonOf, apply: ghApplyTo, normalize: ghNormalize, json: ghJson, parse: ghParse, merge: ghMerge };
  })();
  const summaCache = () => { try { const c = JSON.parse(localStorage.getItem("summa.cache") || "null"); return c && typeof c === "object" ? c : null; } catch (e) { return null; } };
  /* a page can hand over data it keeps itself — the diary with a password gives its entries while it is unlocked */
  const providers = {};
  const loadOf = app => providers[app] ? providers[app].load() : store.load(app, {});
  const MISMATCH = "Пароль синхронизации не подходит к данным в облаке. На ПК и на телефоне должен быть один и тот же пароль — введи здесь тот, что на компьютере";
  const colsOf = app => Object.keys(APPS[app].cols);
  const empty = app => { const c = {}; colsOf(app).forEach(k => c[k] = {}); return c; };
  const idOf = (col, x) => col.id ? col.id(x) : s(x.id);
  function canonOf(app, data){
    const c = empty(app);
    colsOf(app).forEach(k => { const col = APPS[app].cols[k]; col.list(data).forEach(x => { if (!x || col.keep && col.keep(x)) return; const id = idOf(col, x); if (id) c[k][id] = col.canon(x); }); });
    return c;
  }
  const normalize = (app, c) => { const o = empty(app); colsOf(app).forEach(k => Object.keys(c[k] || {}).forEach(id => { const r = c[k][id]; if (r && typeof r === "object") o[k][id] = APPS[app].cols[k].canon(r); })); return o; };
  function applyTo(app, c, data){
    colsOf(app).forEach(k => {
      const col = APPS[app].cols[k], list = col.list(data), recs = c[k] || {}, by = {};
      list.forEach(x => { if (x && !(col.keep && col.keep(x))) by[idOf(col, x)] = x; });
      const out = list.filter(x => !x || col.keep && col.keep(x) || recs[idOf(col, x)]);   // kept order; gone ones removed
      out.forEach(x => { if (x && !(col.keep && col.keep(x))) Object.assign(x, JSON.parse(JSON.stringify(recs[idOf(col, x)]))); });
      Object.keys(recs).forEach(id => { if (!by[id]) out.push(Object.assign(col.make ? col.make() : {}, JSON.parse(JSON.stringify(recs[id])))); });
      list.length = 0; out.forEach(x => list.push(x));
    });
    if (app === "focus" && data.sessions) data.sessions.sort((a, b2) => n(a.start) - n(b2.start));
    if (app === "settings"){ const t = (data.prefs || []).find(p => p && p.id === "theme"); if (t && t.value){ data.theme = t.value; data.themeAt = t.at; } }
    if (app === "assistant" && data.history) data.history.sort((a, b2) => n(b2.at) - n(a.at));
  }
  const stable = o => Array.isArray(o) ? o.map(stable) : o && typeof o === "object" ? Object.keys(o).sort().reduce((r, k) => (r[k] = stable(o[k]), r), {}) : o;
  const H = o => o === undefined || o === null ? null : JSON.stringify(stable(o));
  const toJson = c => JSON.stringify({ v: 1, c: stable(c) });
  const parse = (app, json) => { const o = JSON.parse(json || "{}"), c = empty(app); colsOf(app).forEach(k => Object.assign(c[k], (o.c || {})[k] || {})); return c; };
  function merge(app, bs, l, r){
    const m = empty(app);
    colsOf(app).forEach(col => {
      // this phone's list came back empty while the last sync had several records (data lost or reset): nothing is deleted
      const bc = !Object.keys(l[col] || {}).length && Object.keys(bs[col] || {}).length >= 3 ? {} : (bs[col] || {});
      new Set([...Object.keys(bc), ...Object.keys(l[col] || {}), ...Object.keys(r[col] || {})]).forEach(k => {
        const bo = bc[k], lo = (l[col] || {})[k], ro = (r[col] || {})[k], hb = H(bo), hl = H(lo), hr = H(ro);
        const pick = hl === hb ? ro : hr === hb ? lo : (lo !== undefined ? lo : ro);
        if (pick !== undefined && pick !== null) m[col][k] = pick;
      });
    });
    return m;
  }
  /* settings: Summa's (one key, one password) */
  const cfgDef = () => ({ token: "", pass: "", gist: "", last: "", error: "", on: false });
  const cfg = () => { try { return Object.assign(cfgDef(), JSON.parse(localStorage.getItem("summa.gh") || "{}")); } catch (e) { return cfgDef(); } };
  const saveCfg = c => { try { localStorage.setItem("summa.gh", JSON.stringify(c)); } catch (e) {} };
  const API = () => localStorage.getItem("orbit.syncApi") || "https://api.github.com";
  /* crypto */
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = u8 => { let x = ""; for (let i = 0; i < u8.length; i += 0x8000) x += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(x); };
  const unb64 = x => Uint8Array.from(atob(x), ch => ch.charCodeAt(0));
  const join = (a, c) => { const x = new Uint8Array(a.length + c.length); x.set(a); x.set(c, a.length); return x; };
  const keyCache = {};
  async function keys(pass, salt, iter){
    const id = b64(salt) + "|" + iter + "|" + pass;
    if (keyCache[id]) return keyCache[id];
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, 512));
    return keyCache[id] = { enc: await crypto.subtle.importKey("raw", bits.slice(0, 32), { name: "AES-CBC" }, false, ["encrypt", "decrypt"]), mac: await crypto.subtle.importKey("raw", bits.slice(32), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]) };
  }
  async function encrypt(plain, pass, salt, app){
    const k = await keys(pass, salt, ITER), iv = crypto.getRandomValues(new Uint8Array(16));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, k.enc, te.encode(plain)));
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k.mac, join(iv, ct)));
    return JSON.stringify({ app: app || "orbit", v: 1, kdf: "pbkdf2-sha256", iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct), mac: b64(mac) });
  }
  async function decrypt(box, pass){
    const o = JSON.parse(box); if (o.app !== "orbit" && o.app !== "summa") throw new Error("В gist лежит чужой файл");
    const iv = unb64(o.iv), ct = unb64(o.ct), k = await keys(pass, unb64(o.salt), +o.iter || ITER);
    if (!await crypto.subtle.verify("HMAC", k.mac, unb64(o.mac), join(iv, ct))) { const e = new Error("Неверный пароль синхронизации"); e.wrong = true; throw e; }
    return td.decode(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, k.enc, ct));
  }
  /* how many bytes of data a box holds (no password needed): an empty program file is tiny — not even one record fits in 64 */
  const cipherLen = box => { try { return unb64(JSON.parse(box).ct).length; } catch (e) { return Infinity; } };
  async function opens(files, pass, except, dataOnly){
    for (const name of Object.keys(files)) if (ours(name) && name !== except && (!dataOnly || cipherLen(files[name]) > 64)) { try { await decrypt(files[name], pass); return true; } catch (e) {} }
    return false;
  }
  /* a file this password can't open: an EMPTY one left from an old password is replaced (when this password opens the real data);
     anything else means the passwords on the devices differ */
  async function staleOr(files, pass, name, box){
    if (cipherLen(box) <= 64 && await opens(files, pass, name, true)) return true;
    throw new Error(MISMATCH);
  }
  const saltOf = box => { try { const o = JSON.parse(box); return o && o.salt ? unb64(o.salt) : null; } catch (e) { return null; } };
  const ours = name => name === "summa-sync.enc" || /^orbit-.*\.enc$/.test(name);
  /* GitHub */
  async function api(c, method, path, body){
    let r;
    const headers = { "Authorization": "Bearer " + c.token, "Accept": "application/vnd.github+json" };
    if (body) headers["Content-Type"] = "application/json";
    try { r = await fetch(API() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: "no-store" }); }
    catch (e) { throw new Error("Нет связи с GitHub"); }
    if (r.status === 401) throw new Error("GitHub не принял ключ доступа — создай новый");
    if (r.status === 403 || r.status === 404) throw new Error("У ключа нет доступа к gist — при создании отметь «gist»");
    if (!r.ok) throw new Error("GitHub ответил ошибкой " + r.status);
    return r.status === 204 ? null : r.json();
  }
  async function find(c){
    for (let page = 1; page <= 5; page++){
      const list = await api(c, "GET", "/gists?per_page=100&page=" + page);
      if (!list || !list.length) return "";
      const g = list.find(x => x.files && Object.keys(x.files).some(ours)); if (g) return g.id;
    }
    return "";
  }
  async function readAll(c, id){
    const g = await api(c, "GET", "/gists/" + id), out = {};
    for (const [name, f] of Object.entries((g && g.files) || {})){
      if (f.truncated){ const r = await fetch(f.raw_url, { cache: "no-store" }); out[name] = await r.text(); } else out[name] = f.content;
    }
    return out;
  }
  /* one sync of every program */
  let busy = false, lastRun = 0, soonTimer = null, applying = false;
  async function run(manual){
    const c = cfg();
    if (!c.on || busy) return null;
    if (!window.crypto || !crypto.subtle){ c.error = "Этот браузер не умеет шифровать — открой Orbit по адресу https://"; saveCfg(c); return { error: c.error }; }
    if (!manual && openSheets.length) return null;   // never under an open form: it would save over what came in
    busy = true; lastRun = Date.now();
    const res = { changed: [], added: 0, removed: 0, edited: 0, error: null };
    try {
      if (!c.gist) c.gist = await find(c);
      let done = false;
      for (let attempt = 0; attempt < 3 && !done; attempt++){
        const files = c.gist ? await readAll(c, c.gist) : {};
        let salt = null;
        for (const name of Object.keys(files)) if (/^orbit-/.test(name) && (salt = saltOf(files[name]))) break;
        if (!salt && files["summa-sync.enc"]) salt = saltOf(files["summa-sync.enc"]);
        if (!salt) salt = crypto.getRandomValues(new Uint8Array(16));
        const puts = {}, todo = []; let decOk = 0;
        if (Object.keys(files).some(ours) && !await opens(files, c.pass, null, false)) throw new Error(MISMATCH);
        for (const app of Object.keys(APPS)){
          const data = loadOf(app);
          if (APPS[app].skip && APPS[app].skip(data)) continue;
          const file = "orbit-" + app + ".enc", box = files[file];
          let remote = empty(app), stale = false;
          if (box){
            try { remote = normalize(app, parse(app, await decrypt(box, c.pass))); decOk++; }
            catch (e) { if (!e.wrong) throw e; if (!(app === "settings" && decOk > 0)) stale = await staleOr(files, c.pass, file, box); else stale = true; }
          }
          let base; try { base = parse(app, localStorage.getItem("orbit.syncbase." + app)); } catch (e) { base = empty(app); }
          const snap = canonOf(app, data), merged = merge(app, base, snap, remote), mj = toJson(merged);
          if (mj !== toJson(snap)) todo.push({ app, snap, merged });
          if (!box || stale || mj !== toJson(remote)) puts[file] = { content: await encrypt(mj, c.pass, salt) };
          todo.push({ app, base: mj });
        }
        /* Summa's money, in Summa's own file */
        const sbox = files["summa-sync.enc"], scache = summaCache();
        if (sbox || scache){
          let sremote = SUMMA.empty(), sstale = false;
          if (sbox){
            try { sremote = SUMMA.normalize(JSON.parse(await decrypt(sbox, c.pass))); }
            catch (e) { if (!e.wrong) throw e; sstale = await staleOr(files, c.pass, "summa-sync.enc", sbox); }
          }
          let sbase; try { sbase = SUMMA.parse(localStorage.getItem("summa.ghbase")); } catch (e) { sbase = SUMMA.empty(); }
          const cur = scache || {}, ssnap = SUMMA.canon(cur.state || {}, cur.months || {}), smerged = SUMMA.merge(sbase, ssnap, sremote), smj = SUMMA.json(smerged);
          if (smj !== SUMMA.json(ssnap)) todo.push({ summa: true, snap: ssnap, merged: smerged });
          if (!sbox || sstale || smj !== SUMMA.json(sremote)) puts["summa-sync.enc"] = { content: await encrypt(smj, c.pass, salt, "summa") };
          todo.push({ summa: true, base: smj });
        }
        if (Object.keys(puts).length){
          if (c.gist){ const chk = await readAll(c, c.gist); if (Object.keys(puts).some(f => chk[f] !== files[f])) continue; }   // another device wrote meanwhile: start over
          if (!c.gist){ const g = await api(c, "POST", "/gists", { description: DESC, public: false, files: puts }); c.gist = g.id; }
          else await api(c, "PATCH", "/gists/" + c.gist, { files: puts });
        }
        applying = true;
        for (const t of todo){
          if (t.summa){
            if (t.base !== undefined){ localStorage.setItem("summa.ghbase", t.base); continue; }
            const sc = summaCache() || {}, now = SUMMA.canon(sc.state || {}, sc.months || {});
            const put = SUMMA.json(now) !== SUMMA.json(t.snap) ? SUMMA.merge(t.snap, now, t.merged) : t.merged;   // typed meanwhile: kept, sent next time
            res.added += Object.keys(put.c.tx).filter(k => !(k in now.c.tx)).length;
            res.removed += Object.keys(now.c.tx).filter(k => !(k in put.c.tx)).length;
            res.edited += Object.keys(put.c.tx).filter(k => k in now.c.tx && H(now.c.tx[k]) !== H(put.c.tx[k])).length;
            const r = SUMMA.apply(put, sc.state || {});
            localStorage.setItem("summa.cache", JSON.stringify(Object.assign({}, sc, { state: r.st, months: r.ms }))); res.changed.push("summa");
            continue;
          }
          if (t.base !== undefined){ localStorage.setItem("orbit.syncbase." + t.app, t.base); continue; }
          const data = loadOf(t.app), now = canonOf(t.app, data);
          const put = toJson(now) !== toJson(t.snap) ? merge(t.app, t.snap, now, t.merged) : t.merged;   // changed during the sync: kept, sent next time
          Object.keys(put).forEach(col => {
            res.added += Object.keys(put[col]).filter(k => !(k in now[col])).length;
            res.removed += Object.keys(now[col]).filter(k => !(k in put[col])).length;
            res.edited += Object.keys(put[col]).filter(k => k in now[col] && H(now[col][k]) !== H(put[col][k])).length;
          });
          applyTo(t.app, put, data);
          if (providers[t.app]) await providers[t.app].save(data); else store.save(t.app, data);
          res.changed.push(t.app);
        }
        applying = false;
        c.last = new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); c.error = "";
        done = true;
      }
      if (!done) throw new Error("Другое устройство как раз синхронизируется — попробую позже");
    } catch (e) { applying = false; res.error = (e && e.message) || "ошибка"; c.error = res.error; }
    busy = false; saveCfg(c);
    if (res.changed.length){ try { syncAlarms(); } catch (e) {} }
    return res;
  }
  function describe(r){
    const p = []; if (r.added) p.push("новых " + r.added); if (r.edited) p.push("изменено " + r.edited); if (r.removed) p.push("удалено " + r.removed);
    return p.length ? p.join(", ") : "изменения с другого устройства";
  }
  /* automatic: on opening a page, a few seconds after a change, every 2 minutes, when Orbit comes back to the screen */
  async function auto(){
    const r = await run(false);
    if (r && !r.error && r.changed.length){
      try { sessionStorage.setItem("orbit.syncToast", "Синхронизировано: " + describe(r)); } catch (e) {}
      if (!openSheets.length) location.reload(); else pendingReload = true;
    }
  }
  let pendingReload = false;
  function soon(){ if (applying || !cfg().on) return; clearTimeout(soonTimer); soonTimer = setTimeout(auto, 4000); }
  function start(){
    try { const t = sessionStorage.getItem("orbit.syncToast"); if (t){ sessionStorage.removeItem("orbit.syncToast"); setTimeout(() => toast(t), 300); } } catch (e) {}
    if (!cfg().on) return;
    setTimeout(auto, 1500);
    setInterval(() => { if (!document.hidden) auto(); }, 120000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastRun > 30000) auto(); });
    setInterval(() => { if (pendingReload && !openSheets.length && !busy) location.reload(); }, 1000);
  }
  const synced = name => name in APPS;
  const provide = (app, p) => { if (p) providers[app] = p; else delete providers[app]; };
  return { run, soon, start, describe, cfg, saveCfg, synced, provide, get busy(){ return busy; }, _canon: canonOf, _apps: APPS, _summa: SUMMA };
})();
(() => { const save = store.save; store.save = (name, data) => { const ok = save(name, data); if (SYNC.synced(name)) SYNC.soon(); return ok; }; })();
addEventListener("load", () => SYNC.start());

function syncForm(){
  const c = SYNC.cfg();
  let token, pass;
  sheet("Синхронизация с ПК", body => {
    body.append(h("p", { class: "muted", style: "margin:0 0 6px", text: "Все программы Orbit и Summa одинаковые на телефоне и на компьютере. Данные лежат в скрытом gist на твоём GitHub, зашифрованные паролем синхронизации: без пароля их не прочитать даже GitHub." }));
    if (c.on){
      body.append(h("p", { class: c.error ? "bad" : "good", style: "margin:8px 0", text: c.error ? "Последняя попытка: " + c.error : "Включена" + (c.last ? " · последняя синхронизация " + c.last : "") }));
      body.append(h("p", { class: "hint", text: "Идёт сама: при открытии Orbit, после изменений и раз в 2 минуты — все программы и Summa. Дневник с паролем синхронизируется, пока он открыт." }));
      body.append(h("button", { class: "btn ghost", type: "button", style: "width:100%;margin-top:8px", onclick: async e => {
        e.target.disabled = true; e.target.textContent = "Синхронизирую…";
        const r = await SYNC.run(true);
        if (r && r.error) toast("Синхронизация: " + r.error);
        else if (r && r.changed.length){ try { sessionStorage.setItem("orbit.syncToast", "Синхронизировано: " + SYNC.describe(r)); } catch (x) {} location.reload(); }
        else toast("Всё уже синхронизировано");
        e.target.disabled = false; e.target.textContent = "Синхронизировать сейчас";
      } }, "Синхронизировать сейчас"));
      /* the password here differs from the computer's: type it again without setting everything up anew */
      const passBox = h("div", { hidden: !c.error });
      const np = h("input", { class: "field", type: "text", placeholder: "пароль синхронизации, как на компьютере", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
      passBox.append(h("label", { text: "Пароль синхронизации" }), np, h("button", { class: "btn primary", type: "button", style: "width:100%;margin-top:8px", onclick: async e => {
        const v = np.value.trim(); if (v.length < 6) { toast("Пароль — не короче 6 символов"); return; }
        const cc = SYNC.cfg(); cc.pass = v; cc.error = ""; SYNC.saveCfg(cc);
        e.target.disabled = true; e.target.textContent = "Проверяю…";
        const r = await SYNC.run(true);
        e.target.disabled = false; e.target.textContent = "Сохранить и синхронизировать";
        if (r && r.error) { toast("Синхронизация: " + r.error); return; }
        try { sessionStorage.setItem("orbit.syncToast", r && r.changed.length ? "Синхронизировано: " + SYNC.describe(r) : "Пароль подошёл — всё синхронизировано"); } catch (x) {}
        location.reload();
      } }, "Сохранить и синхронизировать"));
      body.append(passBox);
      if (!c.error) body.append(h("button", { class: "btn ghost", type: "button", style: "width:100%;margin-top:8px", onclick: e => { passBox.hidden = false; e.target.remove(); np.focus(); } }, "Ввести пароль заново"));
      body.append(h("button", { class: "btn ghost", type: "button", style: "width:100%;margin-top:8px", onclick: () => {
        SYNC.saveCfg({ token: "", pass: "", gist: "", last: "", error: "", on: false });
        Object.keys(SYNC._apps).forEach(a => localStorage.removeItem("orbit.syncbase." + a)); localStorage.removeItem("summa.ghbase");
        openSheets[openSheets.length - 1](); toast("Синхронизация отключена. Данные на телефоне остались.");
      } }, "Отключить на этом телефоне"));
      return;
    }
    body.append(h("label", { text: "1. Ключ GitHub" }));
    body.append(h("p", { class: "hint", style: "margin-top:0", text: "Тот же, что на компьютере (Orbit → Настройки → Общее → «Синхронизация»). Если ещё нет — создай на компьютере, там всё по шагам." }));
    token = field(body, "", "", "ghp_…", { autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    body.append(h("label", { text: "2. Пароль синхронизации" }));
    pass = field(body, "", "", "тот же, что на компьютере", { autocomplete: "off", autocapitalize: "off" });
    body.append(h("p", { class: "hint", text: "Уже синхронизировал Summa на этом телефоне? Здесь тот же ключ и пароль." }));
  }, c.on ? null : () => {
    const tk = token.value.trim(), pw = pass.value;
    if (tk.length < 20 || /\s/.test(tk)) return "Вставь ключ GitHub целиком (ghp_…).";
    if (pw.length < 6) return "Пароль синхронизации — не короче 6 символов.";
    SYNC.saveCfg({ token: tk, pass: pw, gist: "", last: "", error: "", on: true });
    toast("Подключаю синхронизацию…");
    SYNC.run(true).then(r => {
      if (r && r.error){ SYNC.saveCfg({ token: "", pass: "", gist: "", last: "", error: "", on: false }); toast("Не подключилось: " + r.error); return; }
      try { sessionStorage.setItem("orbit.syncToast", "Синхронизация включена" + (r && r.changed.length ? ": " + SYNC.describe(r) : "")); } catch (x) {}
      location.reload();
    });
    return null;
  }, { saveText: "Подключить" });
}
