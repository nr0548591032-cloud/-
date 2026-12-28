/* ======================================================================
   חוט הטיפול · סדר בחמש דקות · שאל את הבניין (דצמבר 2026) – למנהל בלבד
   - חוט הטיפול: קורא את המשימה, החשבונית, התשלום והקבלה של כל עניין ומראה איפה הוא נעצר.
     כל כפתור מפעיל פונקציה שכבר קיימת (jobAction / tkAction / pjOpen).
   - סדר בחמש דקות: שאלה אחת בכל פעם על פרט חסר. נשמר רק השדה שענית עליו, בדרך הרגילה (עם הגיבוי של כל שמירה).
     uiPrefs.tidy.ok = מה שסימנת "זה בסדר ככה".
   - שאל את הבניין: הסוכן (/api/ai, task=ask) מקבל שורות מתאימות מהנתונים ועונה. הוא לא משנה כלום.
     פרטי בנק, מספרי טלפון וקישורים לקבצים לא נשלחים אליו.
   ====================================================================== */
(function(){
  "use strict";
  /* global data, currentRole, dbAllowed, dbGo, fmtMoney, fmtDateHe, tkToday, tkDaysTo, tkStatus, tkCode, tkIsLate, tkAction, tkOpen, tkClose, tkLog, tkSave, renderTasks, goToTask, schoolYearLabel, currentSchoolYearStart,
     collectJobs, buildJob, findJob, jobNextAction, jobAction, openJobSource, jobToast, openFileViewer, findContactByName, formatPhoneForWhatsApp, openOutLink, acctStatusOf, acxPeriodLabel, vpIsPaid, taskVP,
     scRowsOf, scCheckRow, instCurrentIdx, saveInstallments, nextId, saveKeys, renderKeyCards, lcNoDate, lcRenewed, lcLog, lcSave, lcGoto, renderLic, scheduleSave, renderContacts, saveUiPrefs, openStaffCardFromTable,
     acxDrOpen, openKeyDetailModal, ctOpen, eqOpen, setJobsFilter, switchTab, SP */
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var admin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };
  var can = function(t){ try { return dbAllowed(t); } catch (e) { return false; } };
  var many = function(n, one, more){ return n === 1 ? one : n + " " + more; };
  var dt = function(d){ d = String(d || "").slice(0, 10); try { return /^\d{4}-/.test(d) ? fmtDateHe(d) : ""; } catch (e) { return ""; } };
  var ago = function(d){ var n = null; try { n = tkDaysTo(String(d || "").slice(0, 10)); } catch (e) {} return n === null || isNaN(n) ? null : -n; };
  var T = function(s){ return String(s == null ? "" : s).trim(); };
  var money = function(n){ return fmtMoney(Math.round((Number(n) || 0) * 100) / 100); };
  var P = { x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', thread: '<circle cx="12" cy="4.500" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19.500" r="2"/><path d="M12 6.500V10M12 14v3.500"/>',
    tidy: '<path d="M5 12.500l3 3 5-6M14 7h6M15 12h5M13 17h7"/>', ask: '<path d="M4 5h16v11H10l-4.500 4V16H4z"/><path d="M9 9.500h6M9 12.500h4"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>', send: '<path d="M20 12H5M11 6l-6 6 6 6"/>' };
  Object.keys(P).forEach(function(k){ P[k] = P[k].replace(/(\.\d)00\b/g, "$1"); });
  var ic = function(n, s){ s = s || 19; return '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + P[n] + '</svg>'; };

  /* ---------- מסגרת אחת לשלושת המסכים ---------- */
  var box = null, pill = null, mode = "", leaving = null;
  function frame(label){
    if (!box) { box = document.createElement("div"); box.className = "lx-focus lx-flow"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); document.body.appendChild(box);
      box.addEventListener("click", onClick); box.addEventListener("submit", onSubmit); box.addEventListener("input", onInput); box.addEventListener("keydown", onKey); }
    if (pill) { pill.remove(); pill = null; }
    box.setAttribute("aria-label", label); box.style.display = "flex"; document.body.classList.add("lx-lock");
  }
  var isOpen = function(){ return !!box && box.style.display === "flex"; };
  function hide(){ if (box) box.style.display = "none"; document.body.classList.remove("lx-lock"); }
  function close(){ stopMic(); hide(); if (pill) { pill.remove(); pill = null; } if (mode === "tidy") tidyDone(); mode = ""; if (window.shAlertsReset) window.shAlertsReset(); if (window.luxRedraw) window.luxRedraw(); }
  function leave(fn, txt){
    stopMic(); hide(); if (mode === "tidy") tidyDone(); leaving = mode;
    if (!pill) { pill = document.createElement("div"); pill.className = "lx-pill"; document.body.appendChild(pill);
      pill.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; var back = b.getAttribute("data-p") !== "x", m = leaving; pill.remove(); pill = null; if (back) reopen(m); }); }
    pill.innerHTML = '<button type="button" data-p="b">' + txt + '</button><button type="button" data-p="x" aria-label="סגירה">' + ic("x", 16) + '</button>';
    try { fn(); } catch (e) { console.warn("flow:", e); }
  }
  function reopen(m){ if (m === "thread") { TH = null; openThread(); } else if (m === "tidy") openTidy(TD.topic); else if (m === "ask") openAsk(); }
  var headH = function(t, s){ return '<header><b>' + esc(t) + '</b>' + (s ? '<span>' + esc(s) + '</span>' : '') + '<button type="button" class="lx-fx" data-w="close" aria-label="סגירה">' + ic("x", 20) + '</button></header>'; };

  /* ======================================================================
     1. חוט הטיפול
     ====================================================================== */
  var TH = null, U = { f: "all", q: "", open: "", done: false, n: 25 };
  var ST = { work: "ביצוע", invoice: "חשבונית", pay: "תשלום", receipt: "קבלה", quote: "הצעות", decide: "החלטה", exec: "ביצוע" };
  function fromJob(j, t){
    var vp = j.vp, S = [], who = j.pro || (t ? T(t.assignee) : ""), per = vp && vp.period ? vp.period : "", src = function(){ openJobSource(j.key); };
    var toPay = function(){ if (can("accountant") && vp) dbGo("accountant", function(){ acxDrOpen("v" + vp.id); })(); else src(); };
    if (t) {
      S.push({ t: "משימה", ok: true, s: [dt(t.created) ? "נפתחה ב-" + dt(t.created) : "נפתחה", who || "עוד לא שובץ איש מקצוע"].join(" · "), go: src });
      var late = tkIsLate(t), n = t.due ? tkDaysTo(t.due) : null;
      S.push({ k: "work", t: "ביצוע", ok: j.done, s: j.done ? (dt(t.doneAt) ? "הושלם ב-" + dt(t.doneAt) : "הושלם") : [tkStatus(t), t.sentAt ? "נשלחה הודעה ב-" + dt(t.sentAt) : who ? "עוד לא נשלחה הודעה" : "", late && n !== null ? "באיחור " + -n + " ימים" : ""].filter(Boolean).join(" · "), go: src });
    } else S.push({ t: j.proc ? "רכישה" : vp && vp.recurringId ? "הוצאה קבועה" : "תשלום", ok: true, s: j.proc ? "נרשמה ברכש" : "נרשם" + (per ? " · " + acxPeriodLabel(per) : ""), go: j.proc ? src : toPay });
    if (t && !vp && !j.docs.length && HOUSE[T(t.assignee)]) { /* איש צוות של הבניין: אין חשבונית ואין תשלום */ }
    else if (j.noCharge) S.push({ t: "תשלום", ok: true, s: j.noChargeNote || "ללא תשלום", go: src });
    else {
      var inv = j.docs.filter(function(d){ return !/קבלה$/.test(d.docType || "") || /חשבונית/.test(d.docType || ""); })[0], rec = j.docs.filter(function(d){ return /קבלה/.test(d.docType || ""); })[0];
      S.push({ k: "invoice", t: "חשבונית", ok: j.hasInvoice || j.paid, skip: !j.hasInvoice && j.paid, s: j.hasInvoice ? "התקבלה" + (inv && dt(inv.uploadedAt) ? " ב-" + dt(inv.uploadedAt) : "") + (j.missingAmount ? " · חסר סכום" : "") : j.paid ? "לא צורפה" : "עוד לא התקבלה", doc: j.hasInvoice && inv ? inv.fileUrl : "", go: function(){ dbGo("files", function(){ setJobsFilter("all"); })(); } });
      S.push({ k: "pay", t: "תשלום", ok: j.paid, s: j.paid ? "שולם" + (vp && dt(vp.paidAt) ? " ב-" + dt(vp.paidAt) : "") : j.approved ? "אושר, עוד לא שולם" : "מחכה לאישור שלך", go: vp ? toPay : src });
      S.push({ k: "receipt", t: "קבלה", ok: j.hasReceipt, s: j.hasReceipt ? "התקבלה" : "עוד לא התקבלה", doc: rec ? rec.fileUrl : "", go: function(){ dbGo("files", function(){ setJobsFilter("all"); })(); } });
    }
    var now = S.filter(function(x){ return !x.ok; })[0] || null, next = [];
    if (now) S.forEach(function(x, i){ if (!x.ok && i > S.indexOf(now) && !(x.k === "pay" && j.approved)) x.s = "בהמשך"; });
    if (now && now.k === "work") {
      if (!T(t.assignee)) next.push({ l: "שיבוץ איש מקצוע", go: function(){ goToTask(t.id); setTimeout(function(){ tkOpen(t.id, "assignee"); }, 80); }, away: 1 });
      else next.push(t.sentAt ? { l: "תזכורת ל" + who, go: function(){ tkAction("nudge", t.id); }, away: 1 } : { l: "הודעה ל" + who, go: function(){ tkAction("send", t.id); }, away: 1 });
      next.push({ l: "סימון שבוצע", go: function(){ tkAction("done", t.id); }, stay: 1 });
    } else if (now) {
      var a = jobNextAction(j);
      if (now.k === "receipt" && who) next.push({ l: "בקשת קבלה מ" + who, stay: 1, go: function(){ askReceipt(j, who); } });
      if (now.k === "invoice" && who && a && a.act === "addInvoice") next.push({ l: "בקשת חשבונית מ" + who, stay: 1, go: function(){ askInvoice(j, who); } });
      if (a) next.push({ l: a.label, go: function(){ jobAction(j.key, a.act); }, away: 1 });
      if (now.k === "invoice" && t) next.push({ l: "בלי תשלום? פתיחת המשימה", go: src, away: 1 });
    }
    var proj = null, pid = (t && t.projectId) || (vp && vp.projectId) || (j.proc && j.proc.projectId); try { proj = pid && window.pjName ? window.pjName(pid) : null; } catch (e) {}
    return { key: t ? "t" + t.id : j.key, h: j.title + (per && !t && j.title.indexOf(acxPeriodLabel(per)) === -1 ? ", " + acxPeriodLabel(per) : ""), who: who, amt: j.amount, S: S, now: now, next: next, date: String(j.date || ""), late: !!(t && now && now.k === "work" && tkIsLate(t)), old: j.year && Number(j.year) < currentSchoolYearStart(), proj: proj, txt: [j.title, who, j.topic, j.code, t && t.place].join(" ") };
  }
  function ask(who, txt){ var c = findContactByName(who); openOutLink("https://wa.me/" + (c && c.phone ? formatPhoneForWhatsApp(c.phone) : "") + "?text=" + encodeURIComponent(txt)); }
  function askReceipt(j, who){ ask(who, "שלום " + who + ",\nאשמח לקבל קבלה על התשלום שהועבר עבור " + j.title + (j.amount ? " (" + money(j.amount) + ")" : "") + ".\nתודה רבה"); }
  function askInvoice(j, who){ ask(who, "שלום " + who + ",\nאשמח לקבל חשבונית עבור " + j.title + ".\nתודה רבה"); }
  function projThread(p){
    var R = (p.quotes || []).filter(function(q){ return q && !q.declined && Number(q.price) > 0; }), W = (p.quotes || []).filter(function(q){ return q && q.requestedAt && !(Number(q.price) > 0) && !q.fileUrl && !q.declined; });
    var ch = (p.quotes || []).filter(function(q){ return q && String(q.id) === String(p.chosenQuoteId); })[0], ex = p.status === "בביצוע";
    var exp = !ch && !ex ? R.filter(function(q){ return q.validUntil && tkDaysTo(q.validUntil) < 0; }) : [];
    var go = function(t){ return function(){ dbGo("projects", function(){ window.pjOpen(p.id, t); })(); }; };
    var S = [{ t: "פרויקט", ok: true, s: "נפתח" + (dt(p.created) ? " ב-" + dt(p.created) : ""), go: go("over") },
      { k: "quote", t: "הצעות מחיר", ok: R.length > 0 || ex, skip: ex && !R.length, s: (R.length ? many(R.length, "הצעה אחת התקבלה", "הצעות התקבלו") : "עוד לא התקבלו") + (W.length && !ch && !ex ? " · " + many(W.length, "ספק אחד עוד לא ענה", "ספקים עוד לא ענו") : ""), go: go("quotes") },
      { k: "decide", t: "החלטה", ok: !!ch || ex, s: ch ? "נבחר " + (ch.vendor || "ספק") + " · " + money(ch.price) : ex ? "בביצוע" : exp.length ? "ההצעה של " + (exp[0].vendor || "ספק") + " פגה" : "עוד לא נבחרה הצעה", go: go("quotes") },
      { k: "exec", t: "ביצוע", ok: false, s: ex ? "בעבודה" : "אחרי ההחלטה", go: go("exec") }];
    var now = S.filter(function(x){ return !x.ok; })[0];
    return { key: "j" + p.id, h: p.name || "פרויקט", who: "פרויקט" + (p.category ? " · " + p.category : ""), amt: ch ? Number(ch.price) : 0, S: S, now: now, next: [{ l: now.k === "quote" ? "בקשת הצעות" : now.k === "decide" ? "השוואה והחלטה" : "פתיחת הפרויקט", go: now.go, away: 1 }], date: String(p.created || ""), late: exp.length > 0, txt: [p.name, p.category, p.location].concat((p.quotes || []).map(function(q){ return q && q.vendor; })).join(" ") };
  }
  /* מי שכבר סיים 3 עבודות או יותר ומעולם לא נרשם לו תשלום או חשבונית – עובד של הבניין, לא מחכים ממנו לחשבונית */
  var HOUSE = {};
  function house(J){
    var pay = {}, done = {}; HOUSE = {}; J.forEach(function(j){ if (j.pro) pay[j.pro] = 1; if (j.task) pay[ctMainName(j.task.assignee)] = 1; });
    (data.tasks || []).forEach(function(t){ var w = t && T(t.assignee); if (w && tkStatus(t) === "בוצע") done[w] = (done[w] || 0) + 1; });
    Object.keys(done).forEach(function(w){ if (done[w] >= 3 && !pay[ctMainName(w)]) HOUSE[w] = 1; });
  }
  function threads(){
    var out = [], has = {}, J = collectJobs(); house(J);
    J.forEach(function(j){ if (j.task) has[j.task.id] = 1; out.push(fromJob(j, j.task)); });
    (data.tasks || []).forEach(function(t){
      if (!t || has[t.id]) return; var j = buildJob(t, null, taskVP(t));
      if (j.done) { var n = ago(t.doneAt); if (j.noCharge || !T(t.assignee) || n === null || n > 60) return; }   /* בוצע מזמן ובלי מסמכים – לא מציפים */
      out.push(fromJob(j, t));
    });
    if (can("projects") && window.pjOpen) (data.projects || []).forEach(function(p){ if (p && p.status !== "הושלם" && p.status !== "בוטל") out.push(projThread(p)); });
    return out.sort(function(a, b){ return (!!b.now - !!a.now) || (b.late - a.late) || (!!a.old - !!b.old) || b.date.localeCompare(a.date); });
  }
  var stopOf = function(x){ return !x.now ? "done" : x.now.k === "exec" ? "work" : x.now.k === "quote" ? "decide" : x.now.k; };
  var FIL = [["all", "הכול"], ["work", "בביצוע"], ["decide", "החלטה"], ["invoice", "חשבונית"], ["pay", "תשלום"], ["receipt", "קבלה"], ["done", "הסתיימו"]];
  function thBody(){
    var q = U.q.toLowerCase().split(/\s+/).filter(Boolean), c = { all: 0 };
    var M = TH.filter(function(x){ var s = x.txt.toLowerCase(); return q.every(function(w){ return s.indexOf(w) !== -1; }); });
    M.forEach(function(x){ var k = stopOf(x); c[k] = (c[k] || 0) + 1; if (k !== "done") c.all++; });
    if (U.open && !M.some(function(x){ return x.key === U.open; })) U.open = "";
    var L = M.filter(function(x){ var k = stopOf(x); return x.key === U.open && U.pin ? true : U.f === "all" ? k !== "done" : k === U.f; });
    if (U.pin) L.sort(function(a, b){ return (b.key === U.open) - (a.key === U.open); });
    var sh = L.slice(0, U.n);
    return '<div class="lx-chips" role="group" aria-label="איפה העניין נעצר">' + FIL.filter(function(f){ return f[0] === "all" || c[f[0]] || U.f === f[0]; }).map(function(f){ return '<button type="button" data-w="f" data-v="' + f[0] + '" aria-pressed="' + (U.f === f[0]) + '">' + f[1] + ' <i>' + (c[f[0]] || 0) + '</i></button>'; }).join("") + '</div>' +
      (sh.length ? sh.map(thCard).join("") : '<div class="lx-rs"><p class="lx-mut">' + (U.q ? "לא נמצא עניין כזה." : "אין כאן עניינים פתוחים.") + '</p></div>') +
      (L.length > sh.length ? '<button type="button" class="lx-btn" data-w="more">הצגת עוד ' + Math.min(25, L.length - sh.length) + '</button>' : "");
  }
  function thCard(x){
    var on = U.open === x.key, n = x.S.length, ok = x.S.filter(function(s){ return s.ok; }).length;
    var h = '<article class="lx-th' + (on ? " on" : "") + '"><button type="button" class="lx-thh" data-w="open" data-v="' + esc(x.key) + '" aria-expanded="' + on + '"><span class="a"><b>' + esc(x.h) + '</b><small>' + esc([x.who, x.amt > 0 ? money(x.amt) : ""].filter(Boolean).join(" · ")) + '</small></span><span class="lx-dotz" aria-hidden="true">' + x.S.map(function(s){ return '<i class="' + (s === x.now ? "now" : s.skip ? "skip" : s.ok ? "ok" : "") + '"></i>'; }).join("") + '</span><span class="st' + (x.late ? " late" : "") + '">' + (x.now ? "נעצר ב" + esc(ST[x.now.k] || x.now.t) : "הסתיים") + ' · ' + ok + ' מתוך ' + n + '</span></button>';
    if (!on) return h + '</article>';
    return h + '<ol class="lx-line2">' + x.S.map(function(s, i){ return '<li class="' + (s === x.now ? "now" : s.skip ? "skip" : s.ok ? "ok" : "") + '"><span class="d">' + (s === x.now ? "!" : s.ok && !s.skip ? ic("ok", 15) : "") + '</span><div><b>' + esc(s.t) + '</b><small>' + esc(s.s) + '</small></div><span class="b">' + (s.doc ? '<button type="button" class="lx-lnk" data-w="doc" data-i="' + i + '">המסמך</button>' : "") + '<button type="button" class="lx-lnk" data-w="step" data-i="' + i + '">לפתוח</button></span></li>'; }).join("") + '</ol>' +
      (x.proj ? '<p class="lx-mut">חלק מהפרויקט ' + esc(x.proj) + '</p>' : "") +
      (x.next.length ? '<div class="lx-ta">' + x.next.map(function(a, i){ return '<button type="button" class="lx-btn' + (i ? "" : " p") + '" data-w="next" data-i="' + i + '">' + esc(a.l) + '</button>'; }).join("") + '</div>' : "") + '</article>';
  }
  function openThread(key){
    if (!admin()) return; mode = "thread"; frame("חוט הטיפול");
    if (!TH) try { TH = threads(); } catch (e) { console.warn("flow:", e); TH = []; }
    if (key) { U.open = key; U.pin = true; U.q = ""; U.f = "all"; } 
    box.innerHTML = '<div class="lx-fw rules">' + headH("חוט הטיפול", "כל עניין מתחילתו ועד סופו") + '<input type="search" class="lx-q" data-w-q="1" placeholder="חיפוש לפי עבודה, ספק או מקום" aria-label="חיפוש" value="' + esc(U.q) + '"><div id="lxThB"></div></div>';
    document.getElementById("lxThB").innerHTML = thBody(); box.scrollTop = 0;
  }
  function thPaint(fresh){ if (fresh) try { TH = threads(); } catch (e) {} var b = document.getElementById("lxThB"); if (b && mode === "thread") b.innerHTML = thBody(); }

  /* ======================================================================
     2. סדר בחמש דקות
     ====================================================================== */
  var TD = { topic: "", skip: {}, did: 0, last: null, dirty: {}, same: false };
  var okMap = function(){ return (data.uiPrefs && data.uiPrefs.tidy && data.uiPrefs.tidy.ok) || {}; };
  var opt = function(v, l, on){ return '<button type="button" class="lx-opt' + (on ? " on" : "") + '" data-w="pick" data-v="' + esc(v) + '">' + esc(l) + '</button>'; };
  var fld = function(n, l, x){ return '<label>' + l + '<input name="' + n + '" autocomplete="off" ' + (x || "") + '></label>'; };
  var GOODF = { "1": 1, "2": 1, "3": 1, "4": 1, "5": 1, "6": 1, "גג": 1 }, FL = [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"], ["גג", "גג"]];
  var word = function(s){ return T(s).replace(/["'״׳.,()\-–]/g, " ").split(/\s+/).filter(function(w){ return w.length > 3; }); };
  var TOP = {
    bank: { tab: "staff", l: "עובדים בלי פרטי בנק", one: "עובד בלי פרטי בנק", list: function(){
      var i = instCurrentIdx(); if (i < 0) return [];
      return scRowsOf(i).map(scCheckRow).filter(function(x){ return !x.paid && x.miss.indexOf("פרטי בנק") !== -1; }).map(function(x){
        return { id: T(x.r.name), h: x.r.name, s: [x.r.role, "פעימה " + (i + 1), money(x.amount)].filter(Boolean).join(" · "), q: "מה פרטי הבנק?", form: fld("bank", "בנק") + fld("branch", "סניף", 'inputmode="numeric"') + fld("account", "מספר חשבון", 'inputmode="numeric" required') + fld("holder", "בעל החשבון, אם זה לא העובד"), save: function(v){
          if (!/^[0-9\-\s/]+$/.test(v.account)) return "מספר החשבון יכול להכיל רק ספרות";
          data.bank = data.bank || []; var nm = x.r.name, r = data.bank.find(function(b){ return b && b.name && b.name === nm; }), isNew = !r, was = r ? Object.assign({}, r) : null;
          if (!r) { r = { id: nextId() + 8000, name: nm, bank: "", branch: "", account: "", holder: "" }; data.bank.push(r); }
          ["bank", "branch", "account", "holder"].forEach(function(k){ if (v[k]) r[k] = v[k]; }); saveInstallments();
          return function(){ if (isNew) data.bank = data.bank.filter(function(b){ return b !== r; }); else Object.assign(r, was); saveInstallments(); };
        }, open: function(){ dbGo("staff", function(){ openStaffCardFromTable(x.r.id); })(); } }; });
    } },
    expiry: { tab: "licensing", l: "אישורים בלי תאריך תפוגה", one: "אישור בלי תאריך תפוגה", list: function(){
      return (data.licensing || []).filter(function(r){ return lcNoDate(r); }).map(function(r){ return { id: String(r.id), h: r.type || "אישור", s: [r.inspector, r.last ? "נבדק " + dt(r.last) : ""].filter(Boolean).join(" · "), q: "עד מתי האישור בתוקף?", form: '<label>תאריך תפוגה<input type="date" name="d" required></label>', okl: "אין לו תפוגה", save: function(v){
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v.d)) return "צריך לבחור תאריך"; var was = r.expiry, log = (r.statusLog || []).slice(), rm = r.mtRemindFor;
        r.expiry = v.d; lcLog(r, "תאריך הבדיקה הבאה עודכן ל-" + fmtDateHe(v.d), true); r.mtRemindFor = ""; lcSave();
        return function(){ r.expiry = was; r.statusLog = log; r.mtRemindFor = rm; lcSave(); };
      }, open: function(){ dbGo("licensing", function(){ lcGoto(r.id); })(); } }; });
    } },
    place: { tab: "tasks", l: "עבודות פתוחות בלי מקום", one: "עבודה פתוחה בלי מקום", list: function(){
      return (data.tasks || []).filter(function(t){ return t && tkStatus(t) !== "בוצע" && !T(t.place) && Number(t.schoolYear || 0) >= currentSchoolYearStart(); }).map(function(t){ return { id: String(t.id), h: t.desc || "משימה", s: [tkCode(t), t.assignee].filter(Boolean).join(" · "), q: "באיזה מקום בבניין?", opts: FL.map(function(f){ return [f[1] === "גג" ? "גג" : "קומה " + f[0], f[1]]; }).concat([["כל הקומות", "כל הקומות"]]), save: function(v){
        var was = t.place; t.place = v; tkLog(t, "מקום: " + v); tkSave(); return function(){ t.place = was || ""; tkSave(); }; }, open: function(){ goToTask(t.id); } }; });
    } },
    phone: { tab: "contacts", l: "אנשי מקצוע בלי טלפון", one: "איש מקצוע בלי טלפון", list: function(){
      var use = {}; (data.tasks || []).forEach(function(t){ if (t && T(t.assignee) && tkStatus(t) !== "בוצע") use[T(t.assignee)] = (use[T(t.assignee)] || 0) + 1; });
      return (data.contacts || []).filter(function(c){ return c && !c.archived && T(c.name) && !T(c.phone) && use[T(c.name)]; }).map(function(c){ return { id: String(c.id), h: c.name, s: [c.specialty, many(use[T(c.name)], "עבודה אחת פתוחה", "עבודות פתוחות")].filter(Boolean).join(" · "), q: "מה הטלפון?", form: fld("p", "טלפון", 'type="tel" dir="ltr" required'), save: function(v){
        if (v.p.replace(/\D/g, "").length < 9) return "המספר קצר מדי"; var was = c.phone; c.phone = v.p; scheduleSave("contacts", "contactsSaved"); return function(){ c.phone = was || ""; scheduleSave("contacts", "contactsSaved"); }; }, open: function(){ dbGo("contacts", function(){ ctOpen(c.id); })(); } }; });
    } },
    dup: { tab: "accountant", l: "זוגות תשלומים שנראים כפולים", one: "זוג תשלומים שנראה כפול", list: function(){
      var V = (data.vendorPayments || []).filter(function(v){ return v && !v.noCharge && Number(v.amount) > 0; }), by = {}, out = [];
      V.forEach(function(v){ var k = Number(v.amount).toFixed(2); (by[k] = by[k] || []).push(v); });
      Object.keys(by).forEach(function(k){ var G = by[k]; for (var i = 0; i < G.length; i++) for (var j = i + 1; j < G.length; j++) { var a = G[i], b = G[j];
        if (a.period && b.period && a.period !== b.period) continue; if (a.recurringId && b.recurringId && (a.period || "") !== (b.period || "")) continue;
        var wa = word(a.vendor + " " + a.desc), wb = word(b.vendor + " " + b.desc); if (!(T(a.vendor) && T(a.vendor) === T(b.vendor)) && !wa.some(function(w){ return wb.indexOf(w) !== -1; })) continue;
        out.push(pair(a, b)); } });
      return out;
      function line(v){ return [v.vendor || "ספק", v.desc, vpIsPaid(v) ? "שולם" : v.approved ? "אושר" : "לא אושר"].filter(Boolean).join(" · "); }
      function pair(a, b){ return { id: [a.id, b.id].sort().join("-"), h: money(a.amount) + " פעמיים", s: "1. " + line(a) + "\n2. " + line(b), q: "זה אותו תשלום שנרשם פעמיים?", okl: "לא, אלה שני תשלומים", go: [["לפתוח את הראשון", a], ["לפתוח את השני", b]].map(function(x){ return { l: x[0], go: function(){ dbGo("accountant", function(){ acxDrOpen("v" + x[1].id); })(); } }; }) }; }
    } },
    receipt: { tab: "files", l: "קבלות חסרות", one: "קבלה חסרה", list: function(){
      return collectJobs().filter(function(j){ return j.missingReceipt; }).map(function(j){ return { id: j.key, h: j.title, s: [j.pro, money(j.amount)].filter(Boolean).join(" · "), q: "הקבלה אצלך?", go: [{ l: "כן, להעלות", go: function(){ jobAction(j.key, "addReceipt"); } }].concat(j.pro ? [{ l: "לבקש מ" + j.pro, stay: 1, go: function(){ askReceipt(j, j.pro); } }] : []), okl: "לא צריך קבלה" }; });
    } },
    floor: { tab: "keys", l: "מפתחות בלי קומה נכונה", one: "מפתח בלי קומה נכונה", list: function(){
      var L = (data.keysInventory || []).filter(function(k){ return k && !GOODF[T(k.floor)]; }), c = {}; L.forEach(function(k){ var f = T(k.floor); c[f] = (c[f] || 0) + 1; });
      return L.sort(function(a, b){ return T(a.floor).localeCompare(T(b.floor)) || T(a.location).localeCompare(T(b.location)); }).map(function(k){ var f = T(k.floor); return { id: String(k.id), h: [k.code, k.keyNum].filter(Boolean).join("-") + (k.location ? " · " + k.location : ""), s: f ? 'רשום עכשיו: קומה "' + f + '"' : "לא רשומה קומה", q: "באיזו קומה הדלת?", opts: FL, same: f && c[f] > 1 ? "לרשום כך את כל " + c[f] + ' המפתחות שרשומים בקומה "' + f + '"' : "", save: function(v, all){
        var G = all && f ? (data.keysInventory || []).filter(function(x){ return x && T(x.floor) === f; }) : [k], was = G.map(function(x){ return x.floor; }); G.forEach(function(x){ x.floor = v; }); saveKeys(); TD.n = G.length;
        return function(){ G.forEach(function(x, i){ x.floor = was[i]; }); saveKeys(); }; }, okl: "לא שייך לקומה", open: function(){ dbGo("keys", function(){ openKeyDetailModal(k.id); })(); } }; });
    } },
    dish: { tab: "procurement", l: "מנות ותוספות בלי כמויות", one: "מנה בלי כמויות", list: function(){
      if (!window.SP || !SP.S || typeof SP.dishNoQty !== "function") return []; var pm = SP.productMap();
      return (SP.S.dishes || []).filter(function(d){ return d && SP.dishNoQty(d, pm); }).map(function(d){ return { id: String(d.id), h: d.name, s: d.ings && d.ings.length ? many(d.ings.length, "מוצר אחד", "מוצרים") + " במנה" : "עוד אין מוצרים במנה", q: "להשלים כמויות במנה?", go: [{ l: "פתיחת המנה", go: function(){ dbGo("procurement", function(){ SP.go("menu"); SP.openDish(d.id); })(); } }] }; });
    } }
  };
  var ORDER = ["bank", "expiry", "dup", "receipt", "phone", "place", "floor", "dish"];
  function items(k){ var ok = okMap(); try { return can(TOP[k].tab) ? TOP[k].list().filter(function(x){ return !ok[k + ":" + x.id]; }) : []; } catch (e) { console.warn("tidy:", k, e); return []; } }
  function counts(){ var c = {}, n = 0; ORDER.forEach(function(k){ c[k] = items(k).length; n += c[k]; }); return { c: c, n: n }; }
  function tidyDone(){
    var d = TD.dirty; TD.dirty = {};
    try { if (d.floor) renderKeyCards(); if (d.expiry) renderLic(); if (d.place) renderTasks(); if (d.phone) renderContacts(); if (d.bank && typeof window.renderStaff === "function") window.renderStaff(); } catch (e) { console.warn("tidy:", e); }
  }
  function openTidy(k){
    if (!admin()) return; mode = "tidy"; frame("סדר בחמש דקות"); TD.topic = k || ""; if (!k) { TD.did = 0; TD.last = null; TD.skip = {}; } tdPaint();
  }
  function tdPaint(msg){
    var h;
    if (!TD.topic) {
      var C = counts(), L = ORDER.filter(function(k){ return C.c[k]; });
      h = headH("סדר בחמש דקות", C.n ? many(C.n, "פרט אחד חסר", "פרטים חסרים") + " בכל המערכת" : "") + (TD.did ? '<p class="lx-did">' + many(TD.did, "השלמת פרט אחד", "פרטים השלמת") + ' עכשיו</p>' : "") +
        (L.length ? '<div class="lx-rs lx-tl">' + L.map(function(k){ return '<button type="button" data-w="topic" data-v="' + k + '"><b>' + C.c[k] + '</b><span>' + (C.c[k] === 1 ? TOP[k].one : TOP[k].l) + '</span><em>להתחיל</em></button>'; }).join("") + '</div><p class="lx-mut">שאלה אחת בכל פעם, כמה שמתאים לך. אפשר להפסיק באמצע, מה שענית נשמר.</p>' : '<article class="lx-fc end"><h2>הכול מסודר</h2><p>אין פרטים חסרים.</p></article>');
    } else {
      var k = TD.topic, all = items(k), it = all.filter(function(x){ return !TD.skip[k + ":" + x.id]; })[0]; TD.it = it || null; TD.same = false;
      h = headH(TOP[k].l, all.length ? "נשארו " + all.length : "");
      if (!it) h += '<article class="lx-fc end"><h2>' + (all.length ? "עברת על הכול" : "הנושא הזה מסודר") + '</h2><p>' + (all.length ? many(all.length, "פרט אחד דילגת, והוא", "פרטים דילגת, והם") + " יחכו לפעם הבאה." : "אין כאן יותר פרטים חסרים.") + '</p><span class="sp"></span><button type="button" class="lx-btn p huge" data-w="topics">לנושא אחר</button></article>';
      else h += '<article class="lx-fc"><span class="ar">' + esc(it.q) + '</span><h2>' + esc(it.h) + '</h2><p style="white-space:pre-line">' + esc(it.s) + '</p>' +
        (it.opts ? '<div class="lx-opts">' + it.opts.map(function(o){ return opt(o[0], o[1]); }).join("") + '</div>' + (it.same ? '<label class="lx-ck"><input type="checkbox" data-w-same="1"> ' + esc(it.same) + '</label>' : "") : "") +
        (it.form ? '<form class="lx-rf">' + it.form + '<p class="lx-err" role="alert"></p><button type="submit" class="lx-btn p huge">שמירה</button></form>' : "") +
        (it.go ? it.go.map(function(g, i){ return '<button type="button" class="lx-btn' + (i || TOP[k] === TOP.dup ? "" : " p huge") + '" data-w="tgo" data-i="' + i + '">' + esc(g.l) + '</button>'; }).join("") : "") + '<span class="sp"></span>' +
        '<div class="lx-later"><button type="button" class="lx-btn" data-w="skip">דילוג</button>' + (it.okl ? '<button type="button" class="lx-btn" data-w="fine">' + esc(it.okl) + '</button>' : "") + (it.open ? '<button type="button" class="lx-btn" data-w="topen">לפתוח</button>' : "") + '</div></article>';
      h += '<div class="lx-pf2"><button type="button" class="lx-lnk" data-w="topics">כל הנושאים</button>' + (TD.last ? '<span>' + esc(TD.last.msg) + ' <button type="button" class="lx-lnk" data-w="undo">ביטול</button></span>' : "") + '</div>';
    }
    box.innerHTML = '<div class="lx-fw' + (TD.topic ? "" : " rules") + '">' + h + '</div>'; box.scrollTop = 0;
    var f = box.querySelector(".lx-rf input"); if (f && f.type !== "date" && window.innerWidth > 760) f.focus();
  }
  function saved(undo, msg){ var k = TD.topic; TD.dirty[k] = 1; TD.did += TD.n || 1; TD.last = { undo: undo, msg: msg, n: TD.n || 1, k: k }; TD.n = 0; tdPaint(); }

  /* ======================================================================
     3. שאל את הבניין
     ====================================================================== */
  var AK = { log: [], busy: false, rec: null };
  var STOP = {}; "של את על עם אם מה מי איך איפה מתי כמה האם זה זו זאת היה היתה הייתה יש אין לי לנו אני אנחנו כל או גם רק לא כן הוא היא הם הן עד אל ב ל ה ו מ ש כ שלי שלנו איזה אילו איזו צריך אפשר תגיד תראה יותר הכי היום עכשיו".split(" ").forEach(function(w){ STOP[w] = 1; });
  var clean = function(s){ return String(s || "").toLowerCase().replace(/[\u0591-\u05C7]/g, "").replace(/["'״׳`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); };
  function forms(w){
    var o = [w], b = w; for (var i = 0; i < 2 && b.length > 3 && "והבלמשכ".indexOf(b[0]) !== -1; i++) { b = b.slice(1); o.push(b); }
    o.slice().forEach(function(x){ if (x.length > 4) { if (/(ים|ות|יה)$/.test(x)) o.push(x.slice(0, -2)); else if (/[הית]$/.test(x)) o.push(x.slice(0, -1)); } });
    return o.filter(function(x){ return x.length > 1 || /\d/.test(x); });
  }
  var TOPIC = [["licensing", /אישור|רישוי|בטיחות|תוקף|פג|כבאות|בודק|בדיק|חידוש/], ["keys", /מפתח|מחזיק|השאל|דלת|צילינדר/], ["staff", /עובד|תורן|תורנ|פעימ|שכר|מדריך|צוות|בנק/], ["tasks", /משימ|עבוד|תקל|נזיל|תיקון|תיקנ|באיחור|פתוח|ביצוע|נעש|קומה|גג/], ["money", /שיל[םמ]|עלה|עלות|עלו|תשלום|חשבונית|קבל|כסף|הוצא|סכום|חייב|ספק|יקר|לאשר|לאישור/], ["contacts", /טלפון|איש קשר|אנשי|מספר של|מי עושה|מי מטפל|בעל מקצוע/], ["equipment", /אחריות|ציוד|מזגן|מקרר|מעלית|חוזה|תנור/], ["projects", /פרויקט|הצע|שיפוץ/], ["supply", /מלאי|מינימום|הזמנ|מחסן|מוצר|רכש/], ["my", /שלי|לי להיום|אישי/]];
  function docs(){
    var D = [], add = function(id, sec, tab, title, txt, go, hot){ D.push({ id: id, sec: sec, tab: tab, t: title, x: txt.filter(Boolean).join(" | "), go: go, hot: hot || 0 }); }, cy = currentSchoolYearStart(), yl = function(y){ return "שנת " + schoolYearLabel(Number(y) || cy); };
    if (can("tasks")) {
      (data.tasks || []).forEach(function(t){ if (!t) return; var j = buildJob(t, null, taskVP(t)), l = tkIsLate(t), open = tkStatus(t) !== "בוצע";
        add("t" + t.id, "tasks", "tasks", t.desc || "משימה", [tkCode(t), "סטטוס " + tkStatus(t), t.assignee ? "איש מקצוע " + t.assignee : "לא שובץ", t.category, t.place ? "מקום " + t.place : "", t.created ? "נפתחה " + dt(t.created) : "", t.due ? "יעד " + dt(t.due) : "", l ? "באיחור " + -tkDaysTo(t.due) + " ימים" : "", t.doneAt ? "בוצעה " + dt(t.doneAt) : "", t.sentAt ? "נשלחה הודעה " + dt(t.sentAt) : "", t.lastNudge ? "תזכורת אחרונה " + dt(t.lastNudge) : "", j.amount ? "סכום " + money(j.amount) + (j.paid ? " שולם" : j.approved ? " אושר, לא שולם" : " לא אושר") : j.noCharge ? "ללא תשלום" : "", j.missingReceipt ? "חסרה קבלה" : "", j.hasInvoice ? "יש חשבונית" : "", yl(t.schoolYear), T(t.notes).slice(0, 160), T(t.howto).slice(0, 160)], function(){ goToTask(t.id); }, l ? 2 : open ? 1 : 0); });
      (data.myTasks || []).forEach(function(m){ if (m && !m.done) add("m" + m.id, "my", "tasks", m.title || "משימה שלי", ["משימה אישית של המנהל", m.due ? "יעד " + dt(m.due) : "בלי תאריך", T(m.notes).slice(0, 120)], function(){ dbGo("tasks", function(){ window.mtSetMode && window.mtSetMode("mine"); })(); }, 1); });
    }
    if (can("accountant")) (data.vendorPayments || []).forEach(function(v){ if (!v || (data.tasks || []).some(function(t){ return t && t.vendorPayId === v.id; })) return; var p = vpIsPaid(v), j = buildJob(null, (data.procurement || []).find(function(x){ return x && x.vendorPayId === v.id; }) || null, v);
      add("v" + v.id, "money", "accountant", (v.vendor || "ספק") + (v.desc ? ": " + v.desc : ""), ["תשלום לספק", "סכום " + money(v.amount), v.noCharge ? "ללא תשלום" : p ? "שולם" + (v.paidAt ? " " + dt(v.paidAt) : "") : v.approved ? "אושר, עוד לא שולם" : "מחכה לאישור המנהל", v.period ? "תקופה " + acxPeriodLabel(v.period) : "", v.sourceType, j.missingReceipt ? "חסרה קבלה" : "", T(v.notes).slice(0, 100)], function(){ dbGo("accountant", function(){ acxDrOpen("v" + v.id); })(); }, p || v.noCharge ? 0 : 1); });
    if (can("finance")) (data.recurring || []).forEach(function(r){ if (r) add("r" + r.id, "money", "finance", r.name || r.vendor || "תשלום קבוע", ["הוצאה קבועה", r.vendor, r.freq, Number(r.amount) ? money(r.amount) : "סכום משתנה", r.nextDue ? "מועד הבא " + dt(window.recEffDue ? window.recEffDue(r) : r.nextDue) : ""], dbGo("finance")); });
    if (can("licensing")) (data.licensing || []).forEach(function(r){ if (!r) return; var n = r.expiry ? tkDaysTo(r.expiry) : null, rn = lcRenewed(r); add("l" + r.id, "licensing", "licensing", r.type || "אישור", [r.processStatus ? "מצב " + r.processStatus : "", r.expiry ? "בתוקף עד " + dt(r.expiry) + (n < 0 ? " (פג)" : " (עוד " + n + " ימים)") : "בלי תאריך תפוגה", rn ? "כבר חודש" : "", r.last ? "נבדק " + dt(r.last) : "", r.inspector ? "בודק " + r.inspector : "", r.freq, yl(r.schoolYear), T(r.notes).slice(0, 120)], function(){ dbGo("licensing", function(){ lcGoto(r.id); })(); }, rn ? 0 : n !== null && n < 90 ? 2 : 1); });
    if (can("equipment")) { (data.equipment || []).forEach(function(e){ if (e) add("e" + e.id, "equipment", "equipment", e.name || "ציוד", [e.category, e.place, e.brand, e.model, e.supplier ? "ספק " + e.supplier : "", e.warrantyEnd ? "אחריות עד " + dt(e.warrantyEnd) : "אין פרטי אחריות", e.installDate ? "הותקן " + dt(e.installDate) : "", T(e.howto).slice(0, 160)], function(){ dbGo("equipment", function(){ eqOpen("equip", e.id); })(); }); });
      (data.serviceContracts || []).forEach(function(c){ if (c) add("s" + c.id, "equipment", "equipment", c.name || c.supplier || "חוזה שירות", ["חוזה שירות", c.supplier, c.end ? "עד " + dt(c.end) : "", Number(c.annualCost) ? "עלות שנתית " + money(c.annualCost) : "", c.autoRenew ? "מתחדש לבד" : ""], function(){ dbGo("equipment", function(){ eqOpen("contract", c.id); })(); }); }); }
    if (can("contacts")) (data.contacts || []).forEach(function(c){ if (c && !c.archived) add("c" + c.id, "contacts", "contacts", c.name || "איש קשר", ["איש קשר", c.specialty, c.contactType, c.phone ? "הטלפון רשום ומוצג למנהל בכרטיס מתחת לתשובה" : "אין טלפון", T(c.notes).slice(0, 80)], function(){ dbGo("contacts", function(){ ctOpen(c.id); })(); }); });
    if (can("staff")) (data.installments || []).forEach(function(_, i){ var seen = {}; scRowsOf(i).map(scCheckRow).forEach(function(x){ var r = x.r; if (seen[r.id]) return; seen[r.id] = 1; add("w" + i + "-" + r.id, "staff", "staff", r.name, ["עובד/תורן", r.role, "פעימה " + (i + 1), "סכום " + money(x.amount), x.paid ? "שולם" : r.approved ? "אושר" : "עוד לא אושר", x.miss.length && !x.paid ? "חסר: " + x.miss.join(", ") : ""], function(){ dbGo("staff", function(){ var b = document.querySelectorAll("#installmentTabs button")[i]; if (b && !b.classList.contains("active")) b.click(); openStaffCardFromTable(r.id); })(); }, i === instCurrentIdx() ? 1 : 0); }); });
    if (can("keys")) { var by = {}; (data.keysLog || []).forEach(function(l){ if (l && !l.dateIn) (by[l.keyId] = by[l.keyId] || []).push(l); });
      (data.keysInventory || []).forEach(function(k){ if (!k) return; var o = by[k.id] || []; add("k" + k.id, "keys", "keys", "מפתח " + [k.code, k.keyNum].filter(Boolean).join("-"), [k.location, k.floor ? "קומה " + k.floor : "", "בארון " + (Number(k.qty) || 0), o.length ? "אצל " + o.map(function(l){ return l.holder + (l.dateOut ? " מ-" + dt(l.dateOut) : ""); }).join(", ") : "לא בהשאלה"], function(){ dbGo("keys", function(){ openKeyDetailModal(k.id); })(); }); }); }
    if (can("projects")) (data.projects || []).forEach(function(p){ if (p) add("p" + p.id, "projects", "projects", p.name || "פרויקט", ["פרויקט", "שלב " + (p.status || ""), p.category, p.location].concat((p.quotes || []).filter(Boolean).map(function(q){ return "הצעה של " + (q.vendor || "ספק") + (Number(q.price) ? " " + money(q.price) : " עוד לא התקבלה") + (q.validUntil ? " בתוקף עד " + dt(q.validUntil) : "") + (String(q.id) === String(p.chosenQuoteId) ? " (נבחרה)" : ""); })), function(){ dbGo("projects", function(){ window.pjOpen(p.id); })(); }, p.status === "הושלם" || p.status === "בוטל" ? 0 : 1); });
    if (can("procurement")) { (data.procurement || []).forEach(function(p){ if (p) add("q" + p.id, "supply", "procurement", p.item || "פריט רכש", ["רכש כללי", p.supplier, Number(p.price) ? "מחיר " + money(p.price) + " כמות " + (p.qty || 1) : "", p.status], dbGo("procurement")); });
      try { var pm = SP.productMap(); SP.belowMin().forEach(function(k, i){ var m = pm.get(k) || {}, r = SP.S.par[k] || {}; add("b" + i, "supply", "procurement", m.name || m.n || String(k), ["מתחת למינימום במחסן", "יש " + (r.current || 0), "מינימום " + (r.min || 0)], dbGo("procurement", function(){ SP.go("stock"); }), 1); }); } catch (e) {} }
    return D;
  }
  function facts(words){
    var F = ["היום " + dt(tkToday()) + ", " + schoolYearLabel(currentSchoolYearStart())], ven = {}, top = {}, cy = currentSchoolYearStart(), wait = 0, waitN = 0, rec = 0, recN = 0;
    collectJobs().forEach(function(j){ if (j.noCharge || !(j.amount > 0)) return; var y = Number(j.year) || 0; if (!y) { var d = (j.vp && (j.vp.paidAt || j.vp.period)) || j.date; if (/^\d{4}-\d{2}/.test(d)) { y = Number(d.slice(0, 4)); if (Number(d.slice(5, 7)) < 9) y--; } }
      var v = j.pro || "בלי שם ספק", k = y || "לא ידוע"; ven[v] = ven[v] || { paid: {}, open: 0, n: 0, all: 0 }; ven[v].n++; if (j.paid) { ven[v].paid[k] = (ven[v].paid[k] || 0) + j.amount; ven[v].all += j.amount; if (y === cy) top[j.topic] = (top[j.topic] || 0) + j.amount; } else { ven[v].open += j.amount; if (!j.approved) { wait += j.amount; waitN++; } } if (j.missingReceipt) { rec += j.amount; recN++; } });
    var vs = Object.keys(ven), hit = function(v){ var c = " " + clean(v) + " "; return words.some(function(w){ return w.some(function(f){ return f.length > 2 && c.indexOf(" " + f) !== -1; }); }); };
    vs.sort(function(a, b){ return hit(b) - hit(a) || ven[b].all - ven[a].all; }).slice(0, 25).forEach(function(v){ var o = ven[v]; F.push("סך תשלומים לספק " + v + ": " + (Object.keys(o.paid).map(function(y){ return (y === "לא ידוע" ? "שנה לא ידועה" : schoolYearLabel(Number(y))) + " שולם " + money(o.paid[y]); }).concat(o.open ? ["עוד לא שולם " + money(o.open)] : []).join(", "))); });
    Object.keys(top).sort(function(a, b){ return top[b] - top[a]; }).slice(0, 15).forEach(function(k){ F.push("שולם השנה בנושא " + k + ": " + money(top[k])); });
    F.push("מחכים לאישור המנהל: " + waitN + " תשלומים, " + money(wait), "קבלות חסרות: " + recN + ", " + money(rec));
    var op = (data.tasks || []).filter(function(t){ return t && tkStatus(t) !== "בוצע"; }); F.push("עבודות פתוחות: " + op.length + ", מתוכן באיחור " + op.filter(function(t){ return tkIsLate(t); }).length);
    if (can("staff")) (data.installments || []).forEach(function(_, i){ var L = scRowsOf(i).map(scCheckRow); if (L.length) F.push("פעימה " + (i + 1) + ": " + L.length + " שורות עובדים, סך " + money(L.reduce(function(a, x){ return a + (x.amount || 0); }, 0)) + ", שולמו " + L.filter(function(x){ return x.paid; }).length + ", חסרים פרטי בנק ל-" + L.filter(function(x){ return !x.paid && x.miss.indexOf("פרטי בנק") !== -1; }).length); });
    if (can("keys")) F.push("מפתחות: " + (data.keysInventory || []).length + " סוגים, " + (data.keysLog || []).filter(function(l){ return l && !l.dateIn; }).length + " השאלות פתוחות");
    return F;
  }
  function pick(q, prev, cap){
    var W = clean(q).split(" ").filter(function(w){ return w && !STOP[w]; }).map(forms), W2 = clean(prev).split(" ").filter(function(w){ return w && !STOP[w]; }).map(forms), sec = {};
    TOPIC.forEach(function(t){ if (t[1].test(q)) sec[t[0]] = 1; }); if (!Object.keys(sec).length && prev) TOPIC.forEach(function(t){ if (t[1].test(prev)) sec[t[0]] = .6; });
    var D = docs(), df = function(L){ return L.map(function(){ return 0; }); }, d1 = df(W), hay = D.map(function(d){ return [" " + clean(d.t) + " ", " " + clean(d.x) + " "]; });
    var m = function(h, fs){ for (var i = 0; i < fs.length; i++) { var f = fs[i]; if (/^\d+$/.test(f)) { if (h[0].indexOf(" " + f + " ") !== -1) return 2; if (h[1].indexOf(" " + f + " ") !== -1) return .8; continue; } if (h[0].indexOf(" " + f) !== -1) return 2 - i * .1; if (h[1].indexOf(" " + f) !== -1) return 1.2 - i * .1; if (f.length > 3 && (h[0] + h[1]).indexOf(f) !== -1) return .6; } return 0; };
    hay.forEach(function(h){ W.forEach(function(f, i){ if (m(h, f)) d1[i]++; }); });
    var idf = d1.map(function(n){ return Math.log(1 + D.length / (1 + n)); });
    D.forEach(function(d, k){ var s = 0; W.forEach(function(f, i){ s += m(hay[k], f) * idf[i]; }); W2.forEach(function(f){ s += m(hay[k], f) * .8; }); d.w = s; var b = sec[d.sec] || (sec.money && d.sec === "tasks" ? .3 : 0); d.s = s + b * (1 + d.hot); });
    var any = Object.keys(sec).length, L = D.filter(function(d){ return d.s > 0 || (!any && d.hot > 1); }).sort(function(a, b){ return b.s - a.s; }), out = [], n = 0;
    for (var i = 0; i < L.length; i++) { var row = L[i].id + " # " + L[i].t + " | " + L[i].x; n += row.length + 1; if (n > cap) break; L[i].row = row; out.push(L[i]); }
    return { rows: out, all: L.length, facts: facts(W), tabs: sec };
  }
  window.lxAskPick = pick;
  var phoneOf = function(id){ if (id[0] !== "c") return ""; var c = (data.contacts || []).find(function(x){ return x && "c" + x.id === id; }); return c && c.phone ? c.phone : ""; };
  function src(d){ var p = phoneOf(d.id), tl = ""; try { tl = tabLabels[d.tab] || ""; } catch (e) {}   // eslint-disable-line no-undef
    return '<div class="lx-src"><div><b>' + esc(d.t) + '</b><small>' + esc(tl) + (p ? ' · <a href="tel:' + esc(p.replace(/[^\d+]/g, "")) + '" dir="ltr">' + esc(p) + '</a>' : "") + '</small></div><button type="button" class="lx-btn" data-w="src" data-v="' + esc(d.id) + '">לפתוח</button></div>'; }
  function examples(){
    var L = ["אילו עבודות באיחור, ואצל מי?"], v = {}; try { collectJobs().forEach(function(j){ if (j.paid && j.pro) v[j.pro] = (v[j.pro] || 0) + j.amount; }); } catch (e) {}
    var t = Object.keys(v).sort(function(a, b){ return v[b] - v[a]; })[0]; if (t) L.push("כמה שילמנו ל" + t + "?");
    return L.concat(["איזה אישור פג ראשון?", "מה נעשה לאחרונה במטבח?", "מה מחכה לאישור שלי?"]);
  }
  function openAsk(q){ if (!admin()) return; mode = "ask"; frame("שאל את הבניין"); akPaint(); if (q) send(q); }
  function akPaint(){
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition, old = box.querySelector("#lxAskI"), val = old ? old.value : "";
    box.innerHTML = '<div class="lx-fw rules lx-ask">' + headH("שאל את הבניין", "כותבים או מדברים, ומקבלים תשובה") + '<div class="lx-log" aria-live="polite">' +
      (AK.log.length ? AK.log.map(function(m, i){ return '<p class="lx-mq">' + esc(m.q) + '</p><div class="lx-ma">' + (m.wait ? '<span class="lx-wait">מחפש בנתונים שלך…</span>' : (m.err ? '<p class="lx-err">' + esc(m.err) + '</p>' : '<p>' + esc(m.a) + '</p>') + (m.src && m.src.length ? (m.err ? '<small class="lx-mut">מה שמצאתי במערכת:</small>' : "") + m.src.map(src).join("") : "") + (m.err ? '<button type="button" class="lx-lnk" data-w="again" data-i="' + i + '">לנסות שוב</button>' : "")) + '</div>'; }).join("")
        : '<div class="lx-ex">' + examples().map(function(e){ return '<button type="button" class="lx-btn" data-w="ex">' + esc(e) + '</button>'; }).join("") + '</div>') + '</div>' +
      '<form class="lx-ai"><input id="lxAskI" name="q" maxlength="300" autocomplete="off" enterkeyhint="send" placeholder="מה רצית לדעת?" aria-label="השאלה שלך" value="' + esc(val) + '">' + (SR ? '<button type="button" class="lx-fx" data-w="mic" aria-label="דיבור">' + ic("mic") + '</button>' : "") + '<button type="submit" class="lx-fx go" aria-label="שליחה"' + (AK.busy ? " disabled" : "") + '>' + ic("send") + '</button></form>' +
      '<p class="lx-mut">הסוכן רק קורא, ולא משנה כלום. פרטי בנק וטלפונים לא נשלחים אליו.</p></div>';
    box.scrollTop = box.scrollHeight; var i = box.querySelector("#lxAskI"); if (window.innerWidth > 760) i.focus();
  }
  async function send(q){
    q = T(q); if (!q || AK.busy) return; stopMic(); var prev = AK.log.filter(function(x){ return x.a; }).slice(-2), m = { q: q, wait: true }; AK.log.push(m); AK.busy = true; var i0 = box.querySelector("#lxAskI"); if (i0) i0.value = ""; akPaint();
    var K = null;
    try {
      K = pick(q, prev.length ? prev[prev.length - 1].q : "", 24000);
      var hint = "השאלה: " + q + (prev.length ? "\n\nהשיחה עד עכשיו:\n" + prev.map(function(x){ return "שאלה: " + x.q + "\nתשובה: " + x.a.slice(0, 500); }).join("\n") : "");
      var r = window.aiCall ? await window.aiCall("ask", [{ type: "text", text: "סיכומים שחושבו באפליקציה:\n" + K.facts.join("\n") + "\n\nרשומות (" + K.rows.length + " מתוך " + K.all + " שמתאימות):\n" + K.rows.map(function(d){ return d.row; }).join("\n") }], hint) : { ok: false, error: "הסוכן לא זמין" };
      if (r && r.ok && r.data && T(r.data.answer)) { m.a = T(r.data.answer); var by = {}; docsById(K, by); m.src = (Array.isArray(r.data.sources) ? r.data.sources : []).map(function(id){ return by[T(id)]; }).filter(Boolean).filter(function(d, i, L){ return L.indexOf(d) === i; }).slice(0, 6); }
      else m.err = (r && r.error) || "לא התקבלה תשובה";
    } catch (e) { console.warn("ask:", e); m.err = navigator.onLine === false ? "אין חיבור לאינטרנט" : "לא הצלחתי להגיע לסוכן"; }
    if (m.err && K) m.src = K.rows.filter(function(d){ return d.w > 1.5; }).slice(0, 5);
    m.wait = false; AK.busy = false; if (mode === "ask" && isOpen()) akPaint();
  }
  function docsById(K, by){ K.rows.forEach(function(d){ by[d.id] = d; }); }
  function stopMic(){ var r = AK.rec; AK.rec = null; if (r) try { r.onend = r.onresult = r.onerror = null; r.abort(); } catch (e) {} }
  function mic(b){
    if (AK.rec) { stopMic(); b.classList.remove("rec"); return; }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition, r = new SR(), inp = box.querySelector("#lxAskI"); AK.rec = r; r.lang = "he-IL"; r.interimResults = true; b.classList.add("rec");
    r.onresult = function(e){ var t = ""; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; inp.value = t.slice(0, 300); if (e.results[e.results.length - 1].isFinal) { stopMic(); send(inp.value); } };
    r.onerror = r.onend = function(){ AK.rec = null; b.classList.remove("rec"); };
    try { r.start(); } catch (e) { stopMic(); b.classList.remove("rec"); }
  }

  /* ---------- אירועים ---------- */
  function onInput(e){
    var t = e.target; if (t.hasAttribute("data-w-q")) { U.q = t.value; U.pin = false; U.n = 25; thPaint(); } else if (t.hasAttribute("data-w-same")) TD.same = t.checked;
  }
  function onSubmit(e){
    e.preventDefault(); var f = e.target; if (f.classList.contains("lx-ai")) return send(f.elements.q.value);
    var v = {}; Array.prototype.forEach.call(f.elements, function(x){ if (x.name) v[x.name] = x.value.trim(); }); var it = TD.it; if (!it) return;
    var r = it.save(v); if (typeof r === "string") { f.querySelector(".lx-err").textContent = r; return; } saved(r, "נשמר: " + it.h);
  }
  function onKey(e){ if (e.key === "Tab") { var L = Array.prototype.filter.call(box.querySelectorAll("button,input,a[href]"), function(x){ return !x.disabled && x.offsetParent; }); if (!L.length) return; if (e.shiftKey && document.activeElement === L[0]) { e.preventDefault(); L[L.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === L[L.length - 1]) { e.preventDefault(); L[0].focus(); } } }
  function onClick(e){
    var b = e.target.closest("[data-w]"); if (!b) return; var w = b.getAttribute("data-w"), v = b.getAttribute("data-v"), i = Number(b.getAttribute("data-i")), it = TD.it, x, K;
    if (w === "close") return close();
    if (mode === "thread") {
      if (w === "f") { U.f = v; U.pin = false; U.open = ""; U.n = 25; return thPaint(); }
      if (w === "more") { U.n += 25; return thPaint(); }
      if (w === "open") { U.open = U.open === v ? "" : v; U.pin = false; thPaint(); var h = box.querySelector('[data-w="open"][aria-expanded="true"]'); if (h) h.focus({ preventScroll: true }); return; }
      x = TH.filter(function(t){ return t.key === U.open; })[0]; if (!x) return;
      if (w === "doc") return openFileViewerTop(x.S[i].doc, x.h);
      if (w === "step") return leave(x.S[i].go, "חזרה לחוט הטיפול");
      if (w === "next") { K = x.next[i]; if (K.stay) { K.go(); setTimeout(function(){ thPaint(true); }, 120); return; } return leave(K.go, "חזרה לחוט הטיפול"); }
    }
    if (mode === "tidy") {
      if (w === "topic") { TD.topic = v; TD.last = null; return tdPaint(); }
      if (w === "topics") { TD.topic = ""; return tdPaint(); }
      if (w === "undo" && TD.last) { var l = TD.last; TD.last = null; l.undo(); TD.did = Math.max(0, TD.did - l.n); return tdPaint(); }
      if (!it) return; var id = TD.topic + ":" + it.id;
      if (w === "pick") { var all = TD.same, r = it.save(v, all); return saved(r, TD.n > 1 ? "נרשמו " + TD.n + " מפתחות" : "נרשם: " + b.textContent); }
      if (w === "skip") { TD.skip[id] = 1; return tdPaint(); }
      if (w === "fine") { var pr = data.uiPrefs = data.uiPrefs || {}; pr.tidy = { ok: Object.assign({}, okMap()) }; pr.tidy.ok[id] = 1; saveUiPrefs(); return saved(function(){ var o = Object.assign({}, okMap()); delete o[id]; data.uiPrefs.tidy = { ok: o }; saveUiPrefs(); }, "סומן: " + b.textContent); }
      if (w === "topen") return leave(it.open, "חזרה לסדר בחמש דקות");
      if (w === "tgo") { K = it.go[i]; if (K.stay) { TD.skip[id] = 1; K.go(); return tdPaint(); } return leave(K.go, "חזרה לסדר בחמש דקות"); }
    }
    if (mode === "ask") {
      if (w === "ex") return send(b.textContent);
      if (w === "again") { var m = AK.log[i]; if (AK.busy || !m) return; AK.log.splice(i, 1); return send(m.q); }
      if (w === "mic") return mic(b);
      if (w === "src") { var d = null; AK.log.forEach(function(z){ (z.src || []).forEach(function(s){ if (s.id === v) d = s; }); }); if (d) leave(d.go, "חזרה לתשובה"); }
    }
  }
  function openFileViewerTop(u, t){ leave(function(){ openFileViewer(u, { title: t }); }, "חזרה לחוט הטיפול"); }
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  var fb = window.luxFocusBack; window.luxFocusBack = function(){ if (isOpen()) { close(); return true; } return fb ? fb() : false; };
  document.addEventListener("click", function(e){
    var b = e.target.closest && e.target.closest("[data-lx-flow]"); if (!b || !admin()) return; var k = b.getAttribute("data-lx-flow"), key = b.getAttribute("data-key");
    if (k === "thread") { if (b.closest("#tkDrawer")) try { tkClose(); } catch (er) {} TH = null; U.f = "all"; U.q = ""; U.pin = false; if (!key) U.open = ""; openThread(key); } else if (k === "tidy") openTidy(); else if (k === "ask") openAsk();
  });
  window.lxThread = function(key){ TH = null; openThread(key); }; window.lxTidy = openTidy; window.lxAsk = openAsk; window.lxThreads = threads; window.lxTidyCounts = counts;

  /* ---------- הכניסה במסך הבניין ---------- */
  var NUM = { t: 0, a: 0, b: 0 };
  window.lxFlowBar = function(){
    if (!admin()) return "";
    if (Date.now() - NUM.t > 15000) { NUM.t = Date.now(); try { NUM.a = threads().filter(function(x){ return x.now; }).length; } catch (e) {} try { NUM.b = counts().n; } catch (e) {} }
    var B = function(k, i, l, s){ return '<button type="button" data-lx-flow="' + k + '">' + ic(i, 21) + '<span><b>' + l + '</b><small>' + s + '</small></span></button>'; };
    return '<nav class="lx-bar3" aria-label="סדר ובהירות">' + B("ask", "ask", "שאל את הבניין", "שאלה ותשובה מהנתונים") + B("thread", "thread", "חוט הטיפול", NUM.a ? many(NUM.a, "עניין אחד פתוח", "עניינים פתוחים") : "הכול נסגר") + B("tidy", "tidy", "סדר בחמש דקות", NUM.b ? many(NUM.b, "פרט אחד חסר", "פרטים חסרים") : "אין פרטים חסרים") + '</nav>';
  };
})();
