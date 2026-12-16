/* ======================================================================
   כללים קבועים, מבט הפעימה, וקומות במפתחות (דצמבר 2026).
   כלל רק מכין: הוא מוצא מתי צריך לפעול, מנסח, ומחכה לאישור שלך.
   שום הודעה, משימה או חיוב לא נוצרים בלי לחיצה על "אישור".
   נשמר ב-uiPrefs.rules בלבד: { on:{סוג:true/false}, n:{סוג:ימים}, done:{מפתח:עד תאריך}, own:[כללים שכתבת] }
   ====================================================================== */
(function(){
  "use strict";
  /* global data, currentRole, tkToday, tkAddDays, tkDaysTo, tkStatus, tkIsLate, tkOpenSlipForTasks, tkCreateFromLic, tkCode, goToTask, tkOpen, lcRenewed, lcNoDate, acxRecDue, acxBillRecurring, acxRecPeriodKey, acxPeriodLabel,
     recEffDue, instCurrentIdx, instEndedDays, instMeta, scRowsOf, scCheckRow, snOpen, collectJobs, findContactByName, formatPhoneForWhatsApp, openOutLink, holderByName, mtAdd, dbGo, dbSpOpen, dbAllowed, fmtMoney, fmtDateHe,
     saveUiPrefs, jobToast, openConfirmModal, activeInstallment, renderStaff, openStaffCardFromTable, renderKeyCards, setKeysSubTab, SP */
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var admin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };
  var can = function(t){ try { return dbAllowed(t); } catch (e) { return false; } };
  var many = function(n, one, more){ return n === 1 ? one : n + " " + more; };
  var since = function(d){ var n = null; try { n = tkDaysTo(String(d || "").slice(0, 10)); } catch (e) {} return n === null || isNaN(n) ? null : -n; };
  var list3 = function(L){ return L.slice(0, 3).join(" · ") + (L.length > 3 ? " · ועוד " + (L.length - 3) : ""); };
  var group = function(L, f){ var m = {}; L.forEach(function(x){ var k = f(x); if (k) (m[k] = m[k] || []).push(x); }); return m; };
  var DAYN = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

  function wa(phone, txt){ openOutLink("https://wa.me/" + (phone ? formatPhoneForWhatsApp(phone) : "") + "?text=" + encodeURIComponent(txt)); }

  /* כל סוג: tab, שם הכלל (N = מספר הימים), מה ברירת המחדל, ומה הוא מכין. rest = כמה ימים להניח אחרי אישור */
  var T = {
    late: { tab: "tasks", on: true, n: 3, min: 1, l: ["כשעבודה באיחור של", "ימים, להכין תזכורת אחת לאיש המקצוע"], rest: 3, run: function(n){
      var L = data.tasks.filter(function(t){ return t && t.assignee && tkStatus(t) !== "בוצע" && tkIsLate(t) && since(t.due) >= n && !(typeof tkArchived === "function" && tkArchived(t)) && !(t.lastNudge && since(t.lastNudge) < 3); }); // eslint-disable-line no-undef
      var g = group(L, function(t){ return String(t.assignee).trim(); });
      return Object.keys(g).map(function(w){ return { key: w, h: "תזכורת ל" + w, p: many(g[w].length, "עבודה אחת באיחור", "עבודות באיחור") + ": " + list3(g[w].map(function(t){ return t.desc || "משימה"; })), b: "הכנת ההודעה", go: function(){
        var keys = g[w].map(function(t){ return "t" + t.id; }), have = {};
        try { window.wtCollect().forEach(function(x){ have[x.key] = 1; }); } catch (e) {}
        if (window.wtRemind && keys.every(function(k){ return have[k]; })) return window.wtRemind(keys);
        if (!tkOpenSlipForTasks(g[w])) goToTask(g[w][0].id); } }; });
    } },
    assign: { tab: "tasks", on: false, n: 5, min: 1, l: ["כשעבודה פתוחה כבר", "ימים בלי איש מקצוע, להזכיר לי לשבץ"], rest: 3, run: function(n){
      return data.tasks.filter(function(t){ return t && !String(t.assignee || "").trim() && tkStatus(t) !== "בוצע" && since(t.created) >= n && !(typeof tkArchived === "function" && tkArchived(t)); }).map(function(t){ // eslint-disable-line no-undef
        return { key: String(t.id), h: "לשבץ איש מקצוע: " + (t.desc || "משימה"), p: tkCode(t) + " · פתוחה " + since(t.created) + " ימים", b: "שיבוץ", go: function(){ goToTask(t.id); setTimeout(function(){ tkOpen(t.id, "assignee"); }, 80); } }; });
    } },
    renew: { tab: "licensing", on: true, n: 45, min: 7, l: ["כשאישור פג בעוד", "ימים, להכין משימת חידוש"], rest: 30, run: function(n){
      return (data.licensing || []).filter(function(r){ if (!r || !r.expiry || lcRenewed(r)) return false; var d = tkDaysTo(r.expiry); return d !== null && d <= n && d > -60 && !data.tasks.some(function(t){ return t && Number(t.licId) === r.id && tkStatus(t) !== "בוצע"; }); }).map(function(r){
        var d = tkDaysTo(r.expiry); return { key: String(r.id), h: "משימת חידוש: " + (r.type || "אישור"), p: (d < 0 ? "פג לפני " + -d + " ימים" : "פג בעוד " + many(d, "יום", "ימים")) + (r.inspector ? " · " + r.inspector : ""), b: "פתיחת המשימה", go: function(){ tkCreateFromLic(r.id); } }; });
    } },
    bill: { tab: "finance", on: true, n: 7, min: 1, l: ["כשתשלום קבוע צפוי בעוד", "ימים, להכין אותו לאישור בדוח"], rest: 20, run: function(n){
      return acxRecDue().filter(function(r){ var d = r.nextDue ? tkDaysTo(recEffDue(r)) : 0; return d !== null && d <= n; }).map(function(r){
        var p = acxRecPeriodKey(r); return { late: !!r.nextDue && tkDaysTo(recEffDue(r)) < 0, key: r.id + "-" + p, h: "חיוב " + (r.name || r.vendor) + " ל" + acxPeriodLabel(p), p: (r.vendor || "") + (parseFloat(r.amount) ? " · " + fmtMoney(r.amount) : " · סכום משתנה, משלימים בדוח"), b: "יצירת החיוב", go: function(){ acxBillRecurring(r.id, { open: !(parseFloat(r.amount) > 0) }); } }; });
    } },
    bank: { tab: "staff", on: false, n: 0, l: ["כשפעימה בחודש האחרון שלה ולעובדים חסרים פרטי בנק, להכין מודעה וטופס", ""], rest: 5, run: function(){
      var i = instCurrentIdx(); if (i < 0) return [];
      var left = scRowsOf(i).map(scCheckRow).filter(function(x){ return !x.paid && x.miss.indexOf("פרטי בנק") !== -1; });
      if (!left.length || !(instEndedDays(i) || lastMonth(i))) return [];
      return [{ key: "p" + i, h: "בקשת פרטי בנק לפעימה " + (i + 1), p: many(left.length, "עובד אחד", "עובדים") + ": " + list3(left.map(function(x){ return x.r.name; })), b: "הכנת המודעה", go: function(){ dbGo("staff", function(){ snOpen(); })(); } }];
    } },
    receipt: { tab: "files", on: false, n: 7, min: 1, l: ["כשעברו", "ימים מתשלום ואין קבלה, להכין בקשת קבלה"], rest: 7, run: function(n){
      var J = collectJobs().filter(function(j){ var d = since((j.vp && (j.vp.paidAt || j.vp.paidDate)) || j.date); return j.missingReceipt && j.pro && (d === null || d >= n); });
      var g = group(J, function(j){ return String(j.pro).trim(); });
      return Object.keys(g).map(function(w){ var c = findContactByName(w), sum = g[w].reduce(function(x, j){ return x + (j.amount || 0); }, 0);
        return { key: w, h: "בקשת קבלה מ" + w, p: many(g[w].length, "קבלה אחת", "קבלות") + " · " + fmtMoney(sum) + (c && c.phone ? "" : " · אין טלפון באנשי קשר, בוחרים נמען בוואטסאפ"), b: "הכנת ההודעה", go: function(){
          wa(c && c.phone, "שלום " + w + ",\nאשמח לקבל " + (g[w].length === 1 ? "קבלה על התשלום שהועבר" : "קבלות על התשלומים שהועברו") + ":\n" + g[w].map(function(j){ return "• " + (j.title || "עבודה") + (j.amount ? " – " + fmtMoney(j.amount) : ""); }).join("\n") + "\nתודה רבה"); } }; });
    } },
    keys: { tab: "keys", on: false, n: 30, min: 1, l: ["כשמפתח אצל מי שכבר לא פעיל, או מוחזק מעל", "ימים אחרי מועד ההחזרה, להכין בקשת החזרה"], rest: 7, run: function(n){
      var L = (data.keysLog || []).filter(function(l){ if (!l || l.dateIn) return false; var h = holderByName(l.holder); return (h && h.active === false) || (l.dueBack && since(l.dueBack) >= n); });
      var g = group(L, function(l){ return String(l.holder || "").trim(); });
      var nm = function(l){ var k = (data.keysInventory || []).find(function(x){ return x.id === l.keyId; }); return k ? [k.code, k.keyNum].filter(Boolean).join("-") + (k.location ? " " + k.location : "") : (l.keyDesc || "מפתח"); };
      return Object.keys(g).map(function(w){ var h = holderByName(w); return { key: w, h: "בקשת החזרה מ" + w, p: many(g[w].length, "מפתח אחד", "מפתחות") + ": " + list3(g[w].map(nm)), b: "הכנת ההודעה", go: function(){
        wa(h && h.phone, "שלום " + w + ",\nנשאר" + (g[w].length === 1 ? " אצלך מפתח של הבניין" : "ו אצלך מפתחות של הבניין") + ":\n" + g[w].map(function(l){ return "• " + nm(l); }).join("\n") + "\nאשמח לתאם החזרה. תודה"); } }; });
    } },
    stock: { tab: "procurement", on: false, n: 2, week: true, l: ["בכל יום", "לבדוק מה מתחת למינימום ולהכין הזמנה"], rest: 6, run: function(n){
      if (new Date().getDay() !== n || !window.SP || !SP.belowMin) return [];
      var b = SP.belowMin() || []; var c = Array.isArray(b) ? b.length : Number(b) || 0;
      return c ? [{ key: "w", h: "הזמנה: " + many(c, "מוצר אחד מתחת למינימום", "מוצרים מתחת למינימום"), p: "רכש ואספקה", b: "פתיחת ההזמנה", go: dbGo("procurement", function(){ SP.go ? SP.go("basket") : dbSpOpen("basket"); }) }] : [];
    } }
  };
  function lastMonth(i){
    var m = instMeta(i); if (!m || !m.start) return false;
    try { var L = m.leap ? HEB_MONTHS_LEAP : HEB_MONTHS, end = L[L.indexOf(m.start) + Number(m.count) - 1];   // eslint-disable-line no-undef
      return !!end && INST_HEB_EN[new Intl.DateTimeFormat("en-u-ca-hebrew", { month: "long" }).format(new Date())] === end; } catch (e) { return false; }   // eslint-disable-line no-undef
  }
  var P = function(){ var r = (data.uiPrefs && data.uiPrefs.rules) || {}; return { on: r.on || {}, n: r.n || {}, done: r.done || {}, own: Array.isArray(r.own) ? r.own : [] }; };
  function save(p){
    var t = tkToday(), d = {}; Object.keys(p.done).forEach(function(k){ if (p.done[k] > t) d[k] = p.done[k]; }); p.done = d;
    data.uiPrefs = data.uiPrefs || {}; data.uiPrefs.rules = p; CACHE = null; saveUiPrefs();
  }
  var isOn = function(k, p){ return p.on[k] === undefined ? T[k].on : !!p.on[k]; };
  var num = function(k, p){ return p.n[k] === undefined ? T[k].n : Number(p.n[k]); };

  /* כלל שכתבת: מתי הוא צריך לקפוץ היום */
  function ownDue(o){
    var d = new Date();
    return o.every === "day" ? true : o.every === "week" ? d.getDay() === Number(o.day) : d.getDate() === Math.min(Number(o.day) || 1, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate());
  }
  var ownTxt = function(o){ return o.every === "day" ? "בכל יום" : o.every === "week" ? "בכל יום " + DAYN[o.day] : "ב-" + o.day + " בכל חודש"; };

  var CACHE = null, CAT = 0;
  function ready(force){
    if (!admin()) return [];
    if (!force && CACHE && Date.now() - CAT < 4000) return CACHE;
    var p = P(), t = tkToday(), out = [];
    Object.keys(T).forEach(function(k){
      if (!isOn(k, p) || !can(T[k].tab)) return;
      try { T[k].run(num(k, p)).forEach(function(x){ var key = k + ":" + x.key; if (p.done[key] > t) return; x.id = key; x.k = k; x.tab = T[k].tab; x.rest = T[k].rest; out.push(x); }); } catch (e) { console.warn("rules:", k, e); }
    });
    p.own.forEach(function(o){ var key = "own:" + o.id; if (o.off || !ownDue(o) || p.done[key] > t) return;
      out.push({ id: key, k: "own", tab: "tasks", rest: 1, h: o.t, p: "כלל שלך, " + ownTxt(o), b: "הוספה למשימות שלי", go: function(){ mtAdd({ title: o.t, due: tkToday() }); jobToast("נוסף למשימות שלי להיום"); } }); });
    CACHE = out; CAT = Date.now(); return out;
  }
  window.lxRulesReady = ready;
  window.lxRulesCount = function(t){ var any = Object.keys(T).some(function(k){ return T[k].tab === t; }); return any ? ready().filter(function(x){ return x.tab === t; }).length : null; };
  window.lxRulesBtn = function(wide){ var n = ready().length; return '<button type="button" class="lx-btn big' + (wide ? " wide" : "") + '" data-lx-rules="">כללים קבועים' + (n ? ' <i class="lx-n">' + n + '</i>' : '') + '</button>'; };
  /* ל"דבר אחד בכל פעם": רק מה שלא מופיע שם כבר ממקור אחר */
  window.lxRulesQueue = function(){ return ready().filter(function(x){ return x.k !== "late" && x.k !== "assign" && x.k !== "bank" && !(x.k === "bill" && x.late); }).map(function(x){ return { r: 2.2, key: "r:" + x.id, area: "לפי כלל קבוע", h: x.h, p: x.p, b: x.b, go: function(){ approve(x); }, away: true }; }); };
  function rest(x, days){ var p = P(); p.done[x.id] = tkAddDays(tkToday(), days); save(p); }
  function approve(x){ rest(x, x.rest); x.go(); }

  /* ---------- החלון ---------- */
  var box = null, only = "", adding = false, LIST = [];
  var X = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function row(k, p){
    var r = T[k], on = isOn(k, p), v = num(k, p);
    var inp = r.week ? '<select data-r-n="' + k + '" aria-label="יום בשבוע">' + DAYN.map(function(d, i){ return '<option value="' + i + '"' + (i === v ? " selected" : "") + '>' + d + '</option>'; }).join("") + '</select>' : r.n ? '<input type="number" inputmode="numeric" min="' + (r.min || 1) + '" max="365" data-r-n="' + k + '" value="' + v + '" aria-label="מספר ימים">' : "";
    return '<div class="lx-rr' + (on ? "" : " off") + '"><span>' + r.l[0] + " " + inp + " " + r.l[1] + '</span>' + sw('data-r-on="' + k + '"', on, r.l[0]) + '</div>';
  }
  var sw = function(a, on, l){ return '<button type="button" role="switch" class="lx-sw" ' + a + ' aria-checked="' + on + '" aria-label="' + esc(l) + '"><i></i></button>'; };
  function draw(){
    var p = P(), ks = Object.keys(T).filter(function(k){ return can(T[k].tab); });
    LIST = ready(true).slice(); if (only) LIST.sort(function(a, b){ return (b.tab === only) - (a.tab === only); });
    if (only) ks.sort(function(a, b){ return (T[b].tab === only) - (T[a].tab === only); });
    var sc = box.scrollTop;
    box.innerHTML = '<div class="lx-fw rules"><header><b>כללים קבועים</b><button type="button" class="lx-fx" data-r="x" aria-label="סגירה">' + X + '</button></header>' +
      '<section class="lx-rs"><h2>מוכן לאישור שלך</h2>' + (LIST.length ? LIST.map(function(x, i){ return '<div class="lx-ra"><div><b>' + esc(x.h) + '</b><span>' + esc(x.p) + '</span></div><div class="lx-ta"><button type="button" class="lx-btn p" data-r-ok="' + i + '">' + esc(x.b) + '</button><button type="button" class="lx-btn" data-r-no="' + i + '">לא הפעם</button></div></div>'; }).join("") : '<p class="lx-mut">אין כרגע שום דבר שמחכה לאישור.</p>') + '</section>' +
      '<section class="lx-rs"><h2>הכללים</h2><p class="lx-mut">כלל רק מכין. ההודעה, המשימה או החיוב נוצרים רק אחרי שאתה מאשר.</p>' + ks.map(function(k){ return row(k, p); }).join("") +
        p.own.map(function(o){ return '<div class="lx-rr' + (o.off ? " off" : "") + '"><span>' + ownTxt(o) + ', להזכיר לי: <b>' + esc(o.t) + '</b> <button type="button" class="lx-lnk" data-r-del="' + o.id + '">מחיקה</button></span>' + sw('data-r-own="' + o.id + '"', !o.off, o.t) + '</div>'; }).join("") +
        (adding ? '<form class="lx-rf"><label>מה להזכיר<input name="t" maxlength="120" required placeholder="לדוגמה: לבדוק את לוח החשמל"></label><label>מתי<select name="e"><option value="week">פעם בשבוע</option><option value="month">פעם בחודש</option><option value="day">כל יום</option></select></label><label class="w">באיזה יום<select name="w">' + DAYN.map(function(d, i){ return '<option value="' + i + '">' + d + '</option>'; }).join("") + '</select></label><label class="m" hidden>באיזה תאריך בחודש<input name="m" type="number" inputmode="numeric" min="1" max="31" value="1"></label><div class="lx-ta"><button type="submit" class="lx-btn p">שמירת הכלל</button><button type="button" class="lx-btn" data-r="cancel">ביטול</button></div></form>'
          : '<button type="button" class="lx-btn" data-r="add" style="margin-top:12px">כלל חדש שלי</button>') + '</section></div>';
    box.scrollTop = sc;
  }
  function open(t){
    if (!admin()) return; only = t || ""; adding = false;
    if (!box) { box = document.createElement("div"); box.className = "lx-focus lx-rules"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "כללים קבועים"); document.body.appendChild(box);
      box.addEventListener("click", click); box.addEventListener("change", change); box.addEventListener("submit", submit); }
    draw(); box.style.display = "flex"; box.scrollTop = 0; document.body.classList.add("lx-lock"); box.querySelector(".lx-fx").focus();
  }
  function close(){ if (!box) return; box.style.display = "none"; document.body.classList.remove("lx-lock"); if (window.shAlertsReset) window.shAlertsReset(); if (window.luxRedraw) window.luxRedraw(); }
  function click(e){
    var b = e.target.closest("button"); if (!b) return; var p = P(), a = function(n){ return b.getAttribute(n); };
    if (a("data-r") === "x") return close();
    if (a("data-r") === "add") { adding = true; draw(); box.querySelector('[name="t"]').focus(); return; }
    if (a("data-r") === "cancel") { adding = false; return draw(); }
    if (b.hasAttribute("data-r-ok")) { var x = LIST[Number(a("data-r-ok"))]; if (!x) return; close(); approve(x); return; }
    if (b.hasAttribute("data-r-no")) { var y = LIST[Number(a("data-r-no"))]; if (y) rest(y, Math.max(7, y.k === "own" ? 1 : 7)); return draw(); }
    if (b.hasAttribute("data-r-on")) { var k = a("data-r-on"); p.on[k] = !isOn(k, p); save(p); return draw(); }
    if (b.hasAttribute("data-r-own")) { p.own = p.own.map(function(o){ return String(o.id) === a("data-r-own") ? Object.assign({}, o, { off: !o.off }) : o; }); save(p); return draw(); }
    if (b.hasAttribute("data-r-del")) { var id = a("data-r-del"); openConfirmModal("למחוק את הכלל?", function(){ var q = P(); q.own = q.own.filter(function(o){ return String(o.id) !== id; }); save(q); draw(); }); }
  }
  function change(e){
    var t = e.target; if (t.hasAttribute("data-r-n")) { var p = P(), k = t.getAttribute("data-r-n"), v = Math.round(Number(t.value)); if (!T[k].week) v = Math.max(T[k].min || 1, Math.min(365, v || T[k].n)); p.n[k] = v; save(p); draw(); return; }
    if (t.name === "e") { box.querySelector(".w").hidden = t.value !== "week"; box.querySelector(".m").hidden = t.value !== "month"; }
  }
  function submit(e){
    e.preventDefault(); var f = e.target, t = f.elements.t.value.trim(); if (!t) return;
    var ev = f.elements.e.value, p = P(); p.own = p.own.concat([{ id: Date.now(), t: t, every: ev, day: ev === "week" ? Number(f.elements.w.value) : ev === "month" ? Math.max(1, Math.min(31, Number(f.elements.m.value) || 1)) : 0 }]);
    adding = false; save(p); draw();
  }
  document.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest("[data-lx-rules]"); if (b) open(b.getAttribute("data-lx-rules")); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && box && box.style.display === "flex") { var c = document.getElementById("confirmModal"); if (c && c.style.display && c.style.display !== "none") return; e.preventDefault(); e.stopPropagation(); close(); } }, true);
  var fb = window.luxFocusBack; window.luxFocusBack = function(){ if (box && box.style.display === "flex") { close(); return true; } return fb ? fb() : false; };

  /* ---------- מבט הפעימה: עיגול לכל עובד, לפי הסכום ---------- */
  function bubbles(){
    var at = document.getElementById("staffClose"); if (!at) return;
    var el = document.getElementById("lxBub"); if (!el) { el = document.createElement("div"); el.id = "lxBub"; at.parentNode.insertBefore(el, at); }
    if (!admin()) { el.innerHTML = ""; return; }
    var L; try { L = scRowsOf(activeInstallment).map(scCheckRow); } catch (e) { L = []; }
    if (L.length < 2) { el.innerHTML = ""; return; }
    var mx = Math.max.apply(null, L.map(function(x){ return x.amount || 0; })) || 1, ph = window.innerWidth <= 760, lo = ph ? 62 : 74, hi = ph ? 88 : 116;
    var miss = L.filter(function(x){ return x.miss.length && !x.paid; }).length, shut = false; try { shut = localStorage.getItem("lx-bub") === "0"; } catch (e) {}
    el.innerHTML = '<details class="lx-bub"' + (shut ? "" : " open") + '><summary><b>מבט על הפעימה</b><span>' + (miss ? "עיגול מקווקו = חסרים פרטים (" + miss + ")" : "לכולם יש את כל הפרטים") + '</span></summary><div>' + L.map(function(x){
      var d = Math.round(lo + (hi - lo) * Math.sqrt((x.amount || 0) / mx)), bad = x.miss.length && !x.paid;
      return '<button type="button" class="' + (x.paid ? "paid" : bad ? "miss" : "ok") + '" data-lx-emp="' + x.r.id + '" style="width:' + d + "px;height:" + d + 'px" title="' + esc(x.paid ? "שולם" : bad ? "חסר: " + x.miss.join(", ") : "מוכן לתשלום") + '"><b>' + esc(x.r.name) + '</b><span>' + (x.paid ? "שולם" : fmtMoney(Math.round(x.amount || 0))) + '</span></button>'; }).join("") + '</div></details>';
    el.firstChild.addEventListener("toggle", function(){ try { localStorage.setItem("lx-bub", this.open ? "1" : "0"); } catch (e) {} });
  }
  document.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest("[data-lx-emp]"); if (b) openStaffCardFromTable(Number(b.getAttribute("data-lx-emp"))); });

  /* ---------- קומות מעל רשימת המפתחות ---------- */
  function floors(){
    var g = document.getElementById("keysGrid"), s = document.getElementById("keysFloorFilter"); if (!g || !s) return;
    var el = document.getElementById("lxFloors"); if (!el) { el = document.createElement("div"); el.id = "lxFloors"; el.className = "lx-floors"; g.parentNode.insertBefore(el, g);
      el.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; s.value = b.getAttribute("data-fl"); s.dispatchEvent(new Event("change", { bubbles: true })); }); }
    var c = {}, none = 0; (data.keysInventory || []).forEach(function(k){ var f = String((k && k.floor) || "").trim(); if (f) c[f] = (c[f] || 0) + 1; else none++; });
    var opts = Array.prototype.map.call(s.options, function(o){ return o.value; }), good = ["1", "2", "3", "4", "5", "6"], bad = Object.keys(c).filter(function(f){ return good.indexOf(f) === -1 && opts.indexOf(f) !== -1; });
    var B = function(v, t, n, x){ return '<button type="button" data-fl="' + esc(v) + '" class="' + (x || "") + (s.value === v ? " on" : "") + '" aria-pressed="' + (s.value === v) + '"><b>' + esc(t) + '</b><span>' + n + '</span></button>'; };
    el.innerHTML = B("", "הכול", (data.keysInventory || []).length) + good.filter(function(f){ return opts.indexOf(f) !== -1; }).map(function(f){ return B(f, "קומה " + f, c[f]); }).join("") + bad.map(function(f){ return B(f, f, c[f], "odd"); }).join("") + (bad.length || none ? '<small>' + (bad.length ? "המסומנים במקווקו רשומים בקומה שלא קיימת בבניין" : "") + (bad.length && none ? ". " : "") + (none ? many(none, "מפתח אחד", "מפתחות") + " בלי קומה" : "") + '</small>' : "");
  }
  function wrap(name, after){ var o = window[name]; if (typeof o !== "function" || o._lx) return; var f = function(){ var r = o.apply(this, arguments); try { after(); } catch (e) { console.warn("lux:", e); } return r; }; f._lx = 1; window[name] = f; }
  wrap("renderStaff", bubbles); wrap("renderKeyCards", floors); wrap("populateKeyFilters", floors);
})();
