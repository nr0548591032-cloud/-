/* ======================================================================
   סיור קומות · לקראת שבת · זיכרון הבניין · דופק למנהל (דצמבר 2026) – למנהל המערכת בלבד
   - סיור קומות: רשימת בדיקה לכל קומה. "ראית משהו?" פותח משימה רגילה (tkNewTask) עם הקומה ועם תמונה.
   - לקראת שבת: רשימה שחלק ממנה נבדק לבד מהנתונים (תפריט, מלאי, עבודות). וואטסאפ נפתח עם הנוסח, השליחה בידיים שלך.
   - זיכרון הבניין: קורא עבודות ותשלומים לפי נושא וקומה. לא משנה כלום.
   - דופק למנהל: עמוד אחד בקישור (pulse.html). נוצר רק בלחיצה, ורק עם מה שסומן. התשובות של המנהל מוצגות כאן,
     ושום דבר לא מאושר לבד באפליקציה. נשמר ב-mgrApprovals (אותם חוקי אבטחה של אישור הפעימה) עם sub="pulse".
   נשמר: uiPrefs.care = { tour:{marks,last,own,off}, shab:{marks,host,own,off}, pulse:{word,phone,off,last,seen} }
   ====================================================================== */
(function(){
  "use strict";
  /* global data, db, storage, currentRole, dbAllowed, dbGo, dbHebDate, fmtMoney, fmtDateHe, tkToday, tkDaysTo, tkAddDays, tkStatus, tkIsLate, tkCode, tkNewTask, tkSave, tkLog, renderTasks, goToTask,
     currentSchoolYearStart, schoolYearLabel, collectJobs, jobToast, lcUploadFile, openOutLink, formatPhoneForWhatsApp, saveUiPrefs, instCurrentIdx, instRangeLabel, scRowsOf, staffFullTotal, acctStatusOf, vpIsPaid,
     acxDrOpen, openJobSource, openKeyDetailModal, SP, lcGoto, jobForVendorPayment */
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var admin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };
  var can = function(t){ try { return dbAllowed(t); } catch (e) { return false; } };
  var safe = function(f, d){ try { return f(); } catch (e) { console.warn("care:", e); return d; } };
  var many = function(n, one, more){ return n === 1 ? one : n + " " + more; };
  var T = function(s){ return String(s == null ? "" : s).trim(); };
  var money = function(n){ return fmtMoney(Math.round((Number(n) || 0) * 100) / 100); };
  var toast = function(t, ms){ safe(function(){ jobToast(t, ms); }); };
  var P = { x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12.5l4.5 4.5L19 7.500"/>', tour: '<path d="M4 20h4v-4h4v-4h4V8h4"/><circle cx="7" cy="7" r="2.500"/>', shab: '<path d="M8 21v-9M16 21v-9M5 21h14M8 9c-1.500-1.500-1-3 0-4.500 1 1.500 1.500 3 0 4.500zM16 9c-1.500-1.500-1-3 0-4.500 1 1.500 1.500 3 0 4.500z"/>',
    mem: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11M9 8h6"/>', pulse: '<path d="M3 12h4l2.500-6 4 12 2.500-6H21"/>', cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>' };
  Object.keys(P).forEach(function(k){ P[k] = P[k].replace(/(\.\d)00/g, "$1"); });
  var ic = function(n, s){ s = s || 19; return '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + P[n] + '</svg>'; };
  var sd = function(d){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || "")); return m ? Number(m[3]) + "." + Number(m[2]) : ""; };

  /* ---------- העדפות ---------- */
  function pref(k){ var c = (data.uiPrefs && data.uiPrefs.care) || {}; return Object.assign({}, c[k] || {}); }
  function setPref(k, v){ var u = data.uiPrefs = data.uiPrefs || {}; u.care = Object.assign({}, u.care || {}); u.care[k] = v; saveUiPrefs(); }

  /* ---------- מסגרת ---------- */
  var box = null, pill = null, mode = "", EDIT = false;
  var NAME = { tour: "סיור קומות", shab: "לקראת שבת", mem: "זיכרון הבניין", pulse: "דופק למנהל" };
  function frame(m){
    if (!box) { box = document.createElement("div"); box.className = "lx-focus lx-flow lx-care"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); document.body.appendChild(box);
      box.addEventListener("click", onClick); box.addEventListener("submit", onSubmit); box.addEventListener("change", onChange); box.addEventListener("keydown", trap); }
    if (pill) { pill.remove(); pill = null; }
    mode = m; box.setAttribute("aria-label", NAME[m]); box.style.display = "flex"; document.body.classList.add("lx-lock");
  }
  var isOpen = function(){ return !!box && box.style.display === "flex"; };
  function hide(){ if (box) box.style.display = "none"; document.body.classList.remove("lx-lock"); }
  function close(){ hide(); if (pill) { pill.remove(); pill = null; } EDIT = false; if (window.shAlertsReset) window.shAlertsReset(); if (window.luxRedraw) window.luxRedraw(); }
  function leave(fn){
    if (typeof fn !== "function") return; hide(); var back = mode;
    if (pill) pill.remove(); pill = document.createElement("div"); pill.className = "lx-pill"; document.body.appendChild(pill);
    pill.innerHTML = '<button type="button" data-p="b">חזרה ל' + NAME[back] + '</button><button type="button" data-p="x" aria-label="סגירה">' + ic("x", 16) + '</button>';
    pill.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; pill.remove(); pill = null; if (b.getAttribute("data-p") === "b") OPEN[back](true); });
    safe(fn);
  }
  function trap(e){ if (e.key !== "Tab") return; var L = Array.prototype.filter.call(box.querySelectorAll("button,input,textarea,a[href]"), function(x){ return !x.disabled && x.offsetParent; }); if (!L.length) return; if (e.shiftKey && document.activeElement === L[0]) { e.preventDefault(); L[L.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === L[L.length - 1]) { e.preventDefault(); L[0].focus(); } }
  var head = function(t, s){ return '<header><b>' + esc(t) + '</b>' + (s ? '<span>' + esc(s) + '</span>' : '') + '<button type="button" class="lx-fx" data-c="close" aria-label="סגירה">' + ic("x", 20) + '</button></header>'; };
  function put(h, keep){ var y = box.scrollTop; box.innerHTML = '<div class="lx-fw rules">' + h + '</div>'; box.scrollTop = keep ? y : 0; }
  function refocus(sel){ var b = box.querySelector(sel); if (b) b.focus({ preventScroll: true }); }
  var btn = function(l, c, x, p){ return '<button type="button" class="lx-btn' + (p ? " p" : "") + '" data-c="' + c + '"' + (x || "") + '>' + l + '</button>'; };
  /* שורת בדיקה: r = { id, t, s, on, auto, go, own } */
  function checkRow(r, extra){
    if (EDIT) return '<div class="lx-cr"><div class="m"><b>' + esc(r.t) + '</b><small>' + esc(r.own ? "הוספת בעצמך" : "") + '</small></div><button type="button" class="lx-lnk" data-c="drop" data-v="' + esc(r.id) + '">הסרה</button></div>';
    return '<div class="lx-cr' + (r.on ? " on" : "") + '"><button type="button" class="k" role="checkbox" aria-checked="' + !!r.on + '" data-c="tick" data-v="' + esc(r.id) + '"><span class="bx">' + ic("ok", 17) + '</span><span class="m"><b>' + esc(r.t) + '</b>' + (r.s ? '<small' + (r.warn && !r.on ? ' class="w"' : '') + '>' + esc(r.s) + '</small>' : '') + '</span></button>' + (r.go ? '<button type="button" class="lx-lnk" data-c="go" data-v="' + esc(r.id) + '">לפתוח</button>' : "") + (extra || "") + '</div>';
  }
  var editBar = function(off){ return EDIT ? '<form class="lx-add" data-f="add"><input name="t" maxlength="80" autocomplete="off" required placeholder="מה להוסיף לרשימה?" aria-label="מה להוסיף לרשימה"><button type="submit" class="lx-btn p">הוספה</button></form><div class="lx-ta">' + btn("סיום עריכה", "edit", "", 1) + (off ? btn("החזרת " + many(off, "השורה שהוסרה", "השורות שהוסרו"), "restore") : "") + '</div>' : '<button type="button" class="lx-lnk" data-c="edit">עריכת הרשימה</button>'; };
  var newId = function(){ return "o" + Date.now().toString(36) + Math.floor(Math.random() * 1e3); };
  function listOf(def, p){ var off = p.off || {}; return def.filter(function(x){ return !off[x.id]; }).concat((p.own || []).map(function(x){ return Object.assign({ own: 1 }, x); })); }
  function dropItem(k, id){ var p = pref(k); if ((p.own || []).some(function(x){ return x.id === id; })) p.own = p.own.filter(function(x){ return x.id !== id; }); else { p.off = Object.assign({}, p.off); p.off[id] = 1; } setPref(k, p); }

  /* ======================================================================
     1. סיור קומות
     ====================================================================== */
  var FLR = ["גג", "6", "5", "4", "3", "2", "1"];
  var TDEF = [{ id: "light", t: "תאורה במסדרונות", s: "כל הגופים דולקים" }, { id: "wc", t: "שירותים", s: "נזילות, אסלות, ברזים" }, { id: "wash", f: "6", t: "חדר כביסה", s: "מכונות, ניקוז, ריח" }, { id: "fire", t: "מטפים ושילוט יציאה", s: "במקום, ונקי מחסימות" },
    { id: "stairs", t: "מדרגות חירום", s: "פנויות, והדלת נסגרת" }, { id: "wall", t: "קירות ותקרה", s: "רטיבות, סדקים, פלטות חסרות" }, { id: "gate", f: "1", t: "הכניסות ושער החירום", s: "פנויים, ונסגרים כמו שצריך" },
    { id: "drain", f: "גג", t: "ניקוזים ומרזבים", s: "נקיים מעלים ומפסולת" }, { id: "rdoor", f: "גג", t: "דלת הגג", s: "נסגרת כמו שצריך" }, { id: "rmach", f: "גג", t: "מתקנים על הגג", s: "רעש חריג, נזילה, כיסוי חסר" }];
  var TR = { f: "6", photo: null, txt: "", made: [], busy: false };
  var flName = function(f){ return f === "גג" ? "גג" : "קומה " + f; };
  var tItems = function(f){ return listOf(TDEF, pref("tour")).filter(function(x){ return x.f ? x.f === f : f !== "גג"; }); };
  function tMarks(f){ var m = (pref("tour").marks || {})[f]; return m && m.d === tkToday() ? m.x || {} : {}; }
  var tDone = function(f){ return (pref("tour").last || {})[f] === tkToday(); };
  function tOpen(f){ var i = FLR.indexOf(f); return (data.tasks || []).filter(function(t){ return t && tkStatus(t) !== "בוצע" && window.luxFloorsOf && window.luxFloorsOf(t).indexOf(i) !== -1; }); }
  function tNext(f){ var L = FLR.slice(FLR.indexOf(f) + 1).concat(FLR.slice(0, FLR.indexOf(f))); return L.filter(function(x){ return !tDone(x); })[0] || ""; }
  function drawTour(keep){
    var f = TR.f, p = pref("tour"), M = tMarks(f), I = tItems(f), O = tOpen(f), n = FLR.filter(tDone).length, last = (p.last || {})[f], d = last ? -tkDaysTo(last) : null, off = TDEF.filter(function(x){ return (p.off || {})[x.id]; }).length, nx = tNext(f);
    var h = head("סיור קומות", n ? n + " מתוך 7 הושלמו היום" : "עוברים קומה אחר קומה") +
      '<div class="lx-flr" role="group" aria-label="קומה">' + FLR.map(function(x){ return '<button type="button" data-c="fl" data-v="' + x + '" aria-pressed="' + (x === f) + '" aria-label="' + flName(x) + (tDone(x) ? ", הושלמה" : "") + '" class="' + (tDone(x) ? "ok" : "") + '">' + x + '</button>'; }).join("") + '</div>' +
      '<section class="lx-rs"><h2>' + flName(f) + '</h2><p class="lx-mut">' + (d === 0 ? "הסיור כאן הושלם היום" : d > 0 ? "עברת כאן לאחרונה " + (d === 1 ? "אתמול" : "לפני " + d + " ימים") : "עוד לא נרשם כאן סיור") + '</p>' +
        I.map(function(x){ return checkRow({ id: x.id, t: x.t, s: x.s, own: x.own, on: M[x.id] }, M[x.id] ? "" : '<button type="button" class="lx-lnk" data-c="bad" data-v="' + esc(x.id) + '">יש בעיה</button>'); }).join("") + editBar(off) + '</section>';
    if (!EDIT) {
      if (O.length) h += '<section class="lx-rs"><h2>כבר פתוח כאן</h2>' + O.map(function(t){ return '<div class="lx-cr"><div class="m"><b>' + esc(t.desc || "משימה") + '</b><small' + (tkIsLate(t) ? ' class="w"' : '') + '>' + esc([T(t.assignee) || "עוד לא שובץ", tkIsLate(t) ? "באיחור " + -tkDaysTo(t.due) + " ימים" : tkStatus(t)].join(" · ")) + '</small></div><button type="button" class="lx-lnk" data-c="task" data-v="' + t.id + '">לפתוח</button></div>'; }).join("") + '</section>';
      h += '<form class="lx-rs lx-see" data-f="see"><h2>ראית משהו?</h2><input name="t" maxlength="200" autocomplete="off" placeholder="מה צריך לתקן ב' + flName(f) + '?" aria-label="מה צריך לתקן" value="' + esc(TR.txt) + '"><p class="lx-err" role="alert"></p><div class="lx-ta"><label class="lx-btn lx-cam">' + ic("cam", 18) + '<span>' + (TR.photo ? "התמונה צורפה" : "צילום") + '</span><input type="file" accept="image/*" capture="environment" data-ph="1"></label><button type="submit" class="lx-btn p">פתיחת משימה</button></div>' +
        (TR.made.length ? '<p class="lx-did" role="status">' + (TR.made.length === 1 ? "נפתחה משימה אחת" : "נפתחו " + TR.made.length + " משימות") + ' בסיור: ' + esc(TR.made.join(", ")) + '</p>' : "") + '</form>' +
        '<button type="button" class="lx-btn p huge" data-c="fdone">' + (nx ? "סיום " + flName(f) + ", ממשיכים ל" + (nx === "גג" ? "גג" : flName(nx)) : "סיום הסיור") + '</button>';
    }
    put(h, keep);
  }
  function openTour(back){ if (!admin() || !can("tasks")) return; frame("tour"); EDIT = false; if (back !== true) { TR.made = []; TR.txt = ""; TR.photo = null; TR.f = FLR.filter(function(x){ return x !== "גג" && !tDone(x); })[0] || "6"; } drawTour(); }
  function tickTour(id, v){ var p = pref("tour"), f = TR.f, x = Object.assign({}, tMarks(f)); if (v) x[id] = 1; else delete x[id]; p.marks = Object.assign({}, p.marks); p.marks[f] = { d: tkToday(), x: x }; setPref("tour", p); }
  function shrink(file){
    return new Promise(function(res){
      var u = URL.createObjectURL(file), im = new Image(), end = function(b){ URL.revokeObjectURL(u); res(b || file); };
      im.onload = function(){ try { var k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        c.toBlob(function(b){ end(b && b.size < file.size ? new File([b], "tour.jpg", { type: "image/jpeg" }) : null); }, "image/jpeg", .82); } catch (e) { end(); } };
      im.onerror = function(){ end(); }; im.src = u;
    });
  }
  async function seeTask(txt){
    var f = TR.f, ph = TR.photo, t = tkNewTask({ desc: txt, place: flName(f), schoolYear: currentSchoolYearStart() });
    t.log = [{ d: tkToday(), t: "נפתחה בסיור קומות, " + flName(f) }]; tkSave(); safe(renderTasks);
    TR.made.push(safe(function(){ return tkCode(t); }, "") || txt); TR.txt = ""; TR.photo = null; drawTour(true);
    if (!ph) return;
    try {
      var url = await lcUploadFile(await shrink(ph), "tasks-photos"), live = (data.tasks || []).find(function(x){ return x.id === t.id; }); if (!live) return;
      live.docs = live.docs || []; live.docs.push({ name: "תמונה מהסיור (לפני)", topic: "", docType: "תמונת ביצוע", fileUrl: url, uploadedAt: tkToday() }); tkSave(); safe(renderTasks); toast("התמונה נשמרה במשימה");
    } catch (e) { console.error(e); toast("המשימה נפתחה, אבל התמונה לא עלתה. אפשר לצרף אותה מתוך המשימה.", 7000); }
  }

  /* ======================================================================
     2. לקראת שבת
     ====================================================================== */
  var SDEF = [{ id: "ac", t: "מיזוג ושעון שבת", s: "זאל, חדר אוכל, כיתות" }, { id: "warm", t: "ארון החימום לשבת" }, { id: "duty", t: "תורני שבת", s: "תורן עזר, מצעים, קורא בתורה" },
    { id: "h1", host: 1, t: "חדרי האורחים", s: "מיטות, ניקיון, מיזוג" }, { id: "h2", host: 1, t: "מצעים ומגבות" }, { id: "h3", host: 1, t: "מפתחות לאורחים" }, { id: "h4", host: 1, t: "סגירת כספים עם השוכר", mine: 1 }];
  function shabDate(){ var d = new Date(); d.setHours(12, 0, 0, 0); var n = 6 - d.getDay(); return { n: n, iso: tkAddDays(tkToday(), n), d: new Date(d.getTime() + n * 864e5) }; }
  function shabRows(){
    var sh = shabDate(), p = pref("shab"), M = (p.marks || {})[sh.iso] || {}, host = !!(p.host || {})[sh.iso], off = p.off || {}, R = [];
    var add = function(r){ if (off[r.id] && !r.own) return; r.on = M[r.id] === 1 || (r.auto && M[r.id] !== 0); R.push(r); };
    if (can("procurement") && window.SP && SP.S) {
      safe(function(){
        var w = SP.weekNumOf(sh.iso), L = w ? SP.mealsOf(w, 6).filter(function(m){ return (m.dishes || []).length || (m.prods || []).length; }) : [], miss = SP.MEALS_SHABBAT.filter(function(n){ return !L.some(function(m){ return m.meal === n; }); });
        add({ id: "menu", t: "תפריט שבת", s: !w ? "השבוע מסומן בלי ארוחות" : !L.length ? "עוד אין תפריט לשבת הזו" : !miss.length ? "כל סעודות השבת בתפריט" : "חסר: " + miss.join(", "), warn: 1, auto: !!L.length && !miss.length, go: dbGo("procurement", function(){ SP.go("menu"); }) });
      });
      safe(function(){
        var b = (SP.belowMin() || []).length, o = (SP.S.orders || []).filter(function(x){ return x && x.status === "sent"; }).length;
        add({ id: "stock", t: "הזמנה מהספקים", s: [b ? many(b, "מוצר אחד מתחת למינימום", "מוצרים מתחת למינימום") : "אין מוצרים מתחת למינימום", o ? many(o, "הזמנה אחת בדרך", "הזמנות בדרך") : ""].filter(Boolean).join(" · "), warn: b, auto: !b, go: dbGo("procurement", function(){ SP.go(b ? "stock" : "order"); }) });
      });
    }
    if (can("tasks")) {
      var L2 = (data.tasks || []).filter(function(t){ if (!t || tkStatus(t) === "בוצע" || !t.due) return false; var n = tkDaysTo(t.due); return n !== null && n >= 0 && n <= sh.n; });
      if (L2.length) add({ id: "due", t: many(L2.length, "עבודה אחת שצריכה להסתיים עד שבת", "עבודות שצריכות להסתיים עד שבת"), s: L2.slice(0, 3).map(function(t){ return t.desc; }).join(", "), warn: 1, go: function(){ goToTask(L2[0].id); } });
      (data.myTasks || []).forEach(function(m){ if (m && !m.done && /שבת/.test(m.title || "") && (!m.due || tkDaysTo(m.due) <= sh.n)) add({ id: "m" + m.id, mine: 1, t: m.title, s: "מהמשימות שלך" + (m.due ? " · ל-" + sd(m.due) : ""), go: dbGo("tasks", function(){ if (window.mtSetMode) window.mtSetMode("mine"); }) }); });
    }
    listOf(SDEF, p).forEach(function(x){
      if (x.host && !host && !EDIT) return; var r = Object.assign({}, x);
      if (x.id === "warm" && can("keys")) { var k = (data.keysInventory || []).filter(function(k){ return k && /חימום/.test(k.location || ""); })[0]; if (k) { r.s = [T(k.floor) ? "קומה " + T(k.floor) : "", "מפתח " + [k.code, k.keyNum].filter(Boolean).join("-")].filter(Boolean).join(" · "); r.go = dbGo("keys", function(){ openKeyDetailModal(k.id); }); } }
      if (x.id === "duty" && can("staff")) { var nm = safe(function(){ return scRowsOf(instCurrentIdx()).filter(function(e){ return /שבת/.test([e.role].concat((e.extraRoles || []).map(function(z){ return z && z.role; })).join(" ")); }).map(function(e){ return T(e.name); }); }, []); if (nm.length) r.s = nm.slice(0, 5).join(", ") + (nm.length > 5 ? " ועוד " + (nm.length - 5) : ""); }
      add(r);
    });
    return { sh: sh, R: R, host: host };
  }
  function shabLeft(n){ return n === 0 ? "היום שבת" : n === 1 ? "מחר שבת" : n === 2 ? "נשארו יומיים" : "נשארו " + n + " ימים"; }
  var SR = null;
  function drawShab(keep){
    SR = shabRows(); var R = SR.R, n = R.filter(function(r){ return r.on; }).length, off = Object.keys(pref("shab").off || {}).length, main = R.filter(function(r){ return !r.host; }), hs = R.filter(function(r){ return r.host; });
    put(head("לקראת שבת", shabLeft(SR.sh.n)) + '<section class="lx-rs"><h2>' + esc(new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long" }).format(SR.sh.d)) + '</h2><p class="lx-mut">' + esc([safe(function(){ return dbHebDate(SR.sh.d); }, ""), n === R.length ? "הכול מוכן" : n + " מתוך " + R.length + " מוכנים"].filter(Boolean).join(" · ")) + '</p>' + main.map(function(r){ return checkRow(r); }).join("") + editBar(off) + '</section>' +
      '<section class="lx-rs"><label class="lx-hsw"><span><b>שבת אירוח</b><small>חדרים, מצעים, מפתחות לאורחים וסגירת כספים</small></span><input type="checkbox" data-host="1"' + (SR.host ? " checked" : "") + '></label>' + hs.map(function(r){ return checkRow(r); }).join("") + '</section>' +
      (EDIT ? "" : '<button type="button" class="lx-btn p huge" data-c="shsend">שליחת הרשימה לצוות</button><p class="lx-mut">וואטסאפ ייפתח עם מה שעוד לא סומן, ואתה בוחר למי לשלוח. כספים ומשימות אישיות לא נכנסים להודעה.</p>'), keep);
  }
  function openShab(){ if (!admin()) return; frame("shab"); EDIT = false; drawShab(); }
  function setShab(key, id, v){ var p = pref("shab"), d = shabDate().iso, o = {}, all = p[key] || {}; Object.keys(all).sort().slice(-4).forEach(function(k){ o[k] = all[k]; }); if (key === "host") o[d] = v ? 1 : 0; else { o[d] = Object.assign({}, o[d]); o[d][id] = v ? 1 : 0; } p[key] = o; setPref("shab", p); }
  function shabSend(){
    var L = SR.R.filter(function(r){ return !r.on && !r.mine; }); if (!L.length) return toast("הכול כבר מסומן, אין מה לשלוח");
    openOutLink("https://wa.me/?text=" + encodeURIComponent("*לקראת שבת, " + sd(SR.sh.iso) + "*\nמה עוד צריך להכין:\n" + L.map(function(r){ return "▫️ " + r.t + (r.s ? " (" + r.s + ")" : ""); }).join("\n") + "\n\nתודה רבה"));
  }

  /* ======================================================================
     3. זיכרון הבניין
     ====================================================================== */
  var B0 = "(?:^|[^א-ת])[ומבלהש]{0,2}", B1 = "(?![א-ת])", W = function(s){ return new RegExp(B0 + "(?:" + s + ")" + B1); };
  var TOPICS = [
    { id: "water", l: "מים ואינסטלציה", one: "עבודת מים ואינסטלציה אחת", many: "עבודות מים ואינסטלציה", re: /נזיל|ברז(?!ל)|סיפונ|סיפון|צנרת|אסל|אינסטל|ניקוז|ביוב|רטיבות|מרזב|סתימ/, tip: "להזמין בדיקת צנרת אחת לכל הקומות, ולקבל הצעת מחיר במקום עוד תיקון נקודתי", pj: "בדיקת צנרת בכל הקומות" },
    { id: "lift", l: "מעליות", one: "עבודת מעלית אחת", many: "עבודות מעליות", re: /מעלי(?:ת|ות)/, tip: "לבדוק מול חברת המעליות מה כלול בדמי האחזקה, ולבקש סקירה אחת של כל התקלות", pj: "סקירת תקלות במעלית" },
    { id: "fire", l: "בטיחות אש", one: "עבודת בטיחות אש אחת", many: "עבודות בטיחות אש", re: new RegExp(W("אש").source + "|מטפ|ספרינקלר|כריז|כיבוי"), tip: "לתאם את כל הבדיקות השנתיות לביקור אחד אצל אותו ספק", pj: "ריכוז בדיקות בטיחות אש" },
    { id: "ac", l: "מיזוג", one: "עבודת מיזוג אחת", many: "עבודות מיזוג", re: /מזג[ןנ]|מיזוג/, tip: "לסגור שירות עונתי אחד לכל המזגנים, לפני הקיץ ולפני החורף", pj: "שירות עונתי למזגנים" },
    { id: "elec", l: "חשמל ותאורה", one: "עבודת חשמל ותאורה אחת", many: "עבודות חשמל ותאורה", re: /תאור|נור(?:ה|ות)|חשמל|זמזם|זמזמם|שקע/, tip: "להזמין חשמלאי לסבב אחד בכל הקומות במקום קריאה לכל תקלה", pj: "סבב חשמל ותאורה" },
    { id: "door", l: "דלתות ומנעולים", one: "עבודת דלתות ומנעולים אחת", many: "עבודות דלתות ומנעולים", re: /דלת|מנעול|צילינדר|בריח|פותחן/, tip: "לעבור על כל הדלתות בסיור אחד, ולהזמין את כל התיקונים ביחד", pj: "סבב דלתות ומנעולים" },
    { id: "net", l: "תקשורת ומצלמות", one: "עבודת תקשורת אחת", many: "עבודות תקשורת", re: /אינטרנט|מצלמ|מחשב|תקשורת/, tip: "לבקש מהטכנאי בדיקה אחת של כל הרשת במקום תיקון בכל פעם", pj: "בדיקת רשת ותקשורת" },
    { id: "furn", l: "ריהוט", one: "עבודת ריהוט אחת", many: "עבודות ריהוט", re: /שולחן|כיסא|ארונ|ארון|פלט|מיט(?:ה|ות)|ריהוט/, tip: "לרכז את כל תיקוני הריהוט ולבקש הצעה אחת מנגר", pj: "תיקוני ריהוט" },
    { id: "wall", l: "קירות ותקרות", one: "עבודת קירות ותקרות אחת", many: "עבודות קירות ותקרות", re: /תקרה|קיר|צביע|ריצוף|אריח|פולימר|איטום/, tip: "לרכז את התיקונים לעבודה אחת בזמן חופשה, כשהחדרים פנויים", pj: "תיקוני קירות ותקרות" },
    { id: "kit", l: "ציוד מטבח", one: "עבודת מטבח אחת", many: "עבודות מטבח", re: /מטבח|שמן|תנור|מקרר|מדיח|כיריים|מנדף/, tip: "להזמין טכנאי לבדיקה אחת של כל ציוד המטבח", pj: "בדיקת ציוד מטבח" }];
  var MM = { f: "", open: "", G: [] };
  function memory(){
    var A = [], has = {}, pay = {}, fl = window.luxFloorsOf || function(){ return []; };
    safe(function(){ collectJobs().forEach(function(j){
      if (j.vp && j.vp.recurringId) return; if (j.task) has[j.task.id] = 1;
      var t = j.task, amt = j.noCharge ? 0 : Number(j.amount) || 0, k = T(j.pro) + "|" + amt, dup = amt && pay[k]; if (amt) pay[k] = 1;
      A.push({ h: j.title, txt: [j.title, t && t.desc, j.vp && j.vp.desc].join(" "), who: j.pro || (t && T(t.assignee)) || "", f: fl({ place: t && t.place, desc: (t && t.desc) || j.title }), amt: dup ? 0 : amt, dup: !!dup, open: t ? tkStatus(t) !== "בוצע" : !j.done && !j.paid, task: t && t.id, key: j.key, d: String((t && (t.doneAt || t.created)) || j.date || ""), y: Number((t && t.schoolYear) || j.year) || 0 });
    }); });
    (data.tasks || []).forEach(function(t){ if (t && !has[t.id]) A.push({ h: t.desc || "משימה", txt: t.desc || "", who: T(t.assignee), f: fl(t), amt: 0, open: tkStatus(t) !== "בוצע", task: t.id, d: String(t.doneAt || t.created || ""), y: Number(t.schoolYear) || 0 }); });
    return TOPICS.map(function(tp){
      var L = A.filter(function(a){ return !a._t && (tp.re.test(a.txt) || (tp.id === "lift" || tp.id === "fire") && tp.re.test(a.who)); }); L.forEach(function(a){ a._t = tp.id; }); return { tp: tp, L: L };
    }).filter(function(g){ return g.L.length; });
  }
  function drawMem(keep){
    var cy = currentSchoolYearStart(), f = MM.f === "" ? -1 : FLR.indexOf(MM.f), seen = {};
    MM.G.forEach(function(g){ g.L.forEach(function(a){ a.f.forEach(function(i){ seen[i] = 1; }); }); });
    var G = MM.G.map(function(g){ return { tp: g.tp, L: f === -1 ? g.L : g.L.filter(function(a){ return a.f.indexOf(f) !== -1; }) }; }).filter(function(g){ return g.L.length; }).sort(function(a, b){ return b.L.length - a.L.length; });
    put(head("זיכרון הבניין", "דפוסים שחוזרים על עצמם") + '<div class="lx-chips" role="group" aria-label="קומה"><button type="button" data-c="mf" data-v="" aria-pressed="' + (f === -1) + '">כל הבניין</button>' + FLR.map(function(x, i){ return seen[i] ? '<button type="button" data-c="mf" data-v="' + x + '" aria-pressed="' + (f === i) + '">' + flName(x) + '</button>' : ""; }).join("") + '</div>' +
      (G.length ? G.map(function(g){
        var on = MM.open === g.tp.id, L = g.L.slice().sort(function(a, b){ return (b.open - a.open) || b.d.localeCompare(a.d); }), paid = L.filter(function(a){ return a.amt > 0; }), sum = paid.reduce(function(s, a){ return s + a.amt; }, 0), op = L.filter(function(a){ return a.open; }).length, y = Math.min.apply(null, L.map(function(a){ return a.y || cy; })), rec = L.filter(function(a){ return (a.y || cy) >= cy - 1; }).length;
        return '<article class="lx-th' + (on ? " on" : "") + '"><button type="button" class="lx-thh" data-c="mo" data-v="' + g.tp.id + '" aria-expanded="' + on + '"><span class="a"><b>' + (L.length === 1 ? g.tp.one : L.length + " " + g.tp.many) + '</b><small>' + esc(["מאז " + T(schoolYearLabel(y)).split(" ")[0], sum ? money(sum) + " רשומים" + (paid.length < L.length ? " על " + (paid.length === 1 ? "אחת" : paid.length) + " מהן" : "") : "לא רשומים סכומים"].join(" · ")) + '</small></span><span class="st' + (op ? " late" : "") + '">' + (op ? many(op, "אחת פתוחה", "פתוחות") : "הכול נסגר") + '</span></button>' +
          (on ? '<div class="lx-ml">' + L.map(function(a){ return '<button type="button" data-c="mt" data-v="' + esc(a.task ? "t" + a.task : a.key) + '"><i>' + (a.f.length ? a.f.length > 3 ? "כולן" : a.f.map(function(i){ return FLR[i]; }).join(", ") : "") + '</i><span><b>' + esc(a.h) + '</b><small>' + esc([a.who, sd(a.d)].filter(Boolean).join(" · ")) + '</small></span><em class="' + (a.open ? "w" : "") + '">' + (a.amt ? money(a.amt) : a.dup ? "סכום כפול" : a.open ? "פתוח" : "נסגר") + '</em></button>'; }).join("") + '</div>' + (L.some(function(a){ return a.dup; }) ? '<p class="lx-mut">אותו סכום אצל אותו ספק נרשם יותר מפעם אחת, ולכן נספר כאן פעם אחת.</p>' : "") +
            (rec >= 3 && f === -1 ? '<div class="lx-tip"><b>הצעה</b><p>' + g.tp.tip + '</p>' + (can("projects") && window.pjNew ? btn("פתיחת פרויקט בדיקה", "mp", ' data-v="' + g.tp.id + '"', 1) : "") + '</div>' : "") : "") + '</article>';
      }).join("") : '<section class="lx-rs"><p class="lx-mut">אין עדיין עבודות רשומות כאן.</p></section>'), keep);
  }
  function openMem(back){ if (!admin() || !can("tasks")) return; frame("mem"); MM.G = safe(memory, []); if (back !== true) { MM.f = ""; MM.open = (MM.G.slice().sort(function(a, b){ return b.L.length - a.L.length; })[0] || { tp: {} }).tp.id || ""; } drawMem(); }

  /* ======================================================================
     4. דופק למנהל
     ====================================================================== */
  var COL = "mgrApprovals", PU = { off: {}, free: [], list: null, link: null, busy: false, err: "" };
  var ANS = { ok: "מאשר", q: "שאלה", later: "לא עכשיו" };
  function pulseData(){
    var D = { ask: [], secs: [] }, today = tkToday(), last = pref("pulse").last, from = last && tkDaysTo(last) < -6 ? last : tkAddDays(today, -30);
    if (can("projects")) (data.projects || []).forEach(function(p){
      if (!p || /הושלם|בוטל|בביצוע/.test(p.status || "")) return; var Q = (p.quotes || []).filter(function(q){ return q && !q.declined && Number(q.price) > 0; }); if (!Q.length) return;
      var ch = Q.filter(function(q){ return String(q.id) === String(p.chosenQuoteId); })[0], lo = ch || Q.slice().sort(function(a, b){ return a.price - b.price; })[0];
      D.ask.push({ id: "j" + p.id, t: p.name || "פרויקט", a: Number(lo.price), s: ch || Q.length === 1 ? "הצעה של " + (lo.vendor || "ספק") : Q.length + " הצעות, הזולה של " + (lo.vendor || "ספק") });
    });
    if (can("accountant")) (data.vendorPayments || []).forEach(function(v){
      if (!v || v.approved || v.noCharge || v.paid || !(Number(v.amount) > 0) || safe(function(){ var j = jobForVendorPayment(v); return j && j.noCharge; }, false)) return;
      D.ask.push({ id: "v" + v.id, t: v.recurringId ? "תשלום קבוע, " + (v.vendor || "ספק") : v.desc || v.vendor || "תשלום", a: Number(v.amount), s: v.recurringId ? T(v.desc) : T(v.vendor), def: v.recurringId ? 0 : 1 });
    });
    PU.free.forEach(function(x){ D.ask.push(Object.assign({ own: 1 }, x)); });
    if (can("tasks")) {
      var dn = (data.tasks || []).filter(function(t){ return t && tkStatus(t) === "בוצע" && String(t.doneAt || "") >= from && !/^תשלום בדיקה/.test(t.desc || ""); }).sort(function(a, b){ return String(b.doneAt).localeCompare(String(a.doneAt)); });
      if (dn.length) D.secs.push({ id: "done", t: "מה נעשה", rows: dn.slice(0, 14).map(function(t){ return T(t.desc) + (T(t.place) && T(t.desc).indexOf(T(t.place)) === -1 ? " (" + T(t.place) + ")" : ""); }) });
      var op = (data.tasks || []).filter(function(t){ return t && tkStatus(t) !== "בוצע"; }), lt = op.filter(function(t){ return tkIsLate(t); }).sort(function(a, b){ return (Number(a.prio) || 2) - (Number(b.prio) || 2) || String(a.due).localeCompare(String(b.due)); });
      D.secs.push({ id: "open", t: "מה פתוח", rows: op.length ? [many(op.length, "עבודה אחת פתוחה", "עבודות פתוחות") + (lt.length ? ", " + many(lt.length, "אחת מהן באיחור", "מהן באיחור") : "")].concat(lt.slice(0, 5).map(function(t){ return T(t.desc) + ", באיחור " + many(-tkDaysTo(t.due), "יום", "ימים"); })) : ["אין עבודות פתוחות"] });
    }
    if (can("staff")) safe(function(){ var i = instCurrentIdx(), R = scRowsOf(i).filter(function(r){ return !r.heldFrom; }); if (!R.length) return; var ok = R.filter(function(r){ return r.approved; }).length, pd = R.filter(function(r){ return acctStatusOf(r) === "שולם"; }).length, rg = instRangeLabel(i);
      D.secs.push({ id: "staff", t: "צוות ותורנים", rows: ["פעימה " + (i + 1) + (rg ? " (" + rg + ")" : "") + ": " + money(R.reduce(function(s, r){ return s + (Number(staffFullTotal(r)) || 0); }, 0)) + " ל-" + many(R.length, "מקבל אחד", "מקבלים"), pd === R.length ? "הכול שולם" : ok + " אושרו, " + pd + " שולמו"] }); });
    if (can("licensing")) { var E = (data.licensing || []).filter(function(r){ return r && r.expiry && !r.renewedBy; }), ex = E.filter(function(r){ return tkDaysTo(r.expiry) < 0; }), sn = E.filter(function(r){ var n = tkDaysTo(r.expiry); return n >= 0 && n <= 60; });
      if (typeof window.lcRenewed === "function") ex = ex.filter(function(r){ return !safe(function(){ return window.lcRenewed(r); }, false); });
      D.secs.push({ id: "lic", t: "בטיחות", rows: (ex.length ? ["פג תוקף: " + ex.map(function(r){ return r.type; }).join(", ")] : ["אין אישור שפג תוקפו"]).concat(sn.length ? ["מתחדשים בחודשיים הקרובים: " + sn.map(function(r){ return r.type + " (" + sd(r.expiry) + ")"; }).join(", ")] : []) }); }
    return D;
  }
  var inc = function(x){ return PU.off[x.id] === undefined ? x.def !== 0 : !PU.off[x.id]; };
  var monthL = function(){ return new Intl.DateTimeFormat("he-IL", { month: "long", year: "numeric" }).format(new Date()); };
  var urlOf = function(l){ return location.origin + "/pulse.html#" + l._id; };
  function pMsg(l){ var n = T(safe(function(){ return data.uiPrefs.mgrLink.name; }, "")), k = (l.ask || []).length; return "שלום" + (n ? " " + n : "") + ",\nמצורף עמוד קצר על מה שקורה בבניין, " + l.label + "." + (k ? "\n" + (k === 1 ? "יש בו דבר אחד שמחכה" : "יש בו " + k + " דברים שמחכים") + " להחלטה שלך, ואפשר לסמן תשובה ישר בעמוד." : "") + "\n\n" + urlOf(l) + "\n\nתודה רבה,\nנפתלי"; }
  function answers(l){ return (l.ask || []).map(function(a){ return { a: a, d: (l.dec || {})[a.id] || {} }; }).filter(function(x){ return x.d.d || T(x.d.note); }); }
  function fresh(){ var s = Number(pref("pulse").seen) || 0, n = 0; (PU.list || []).forEach(function(l){ answers(l).forEach(function(x){ if ((x.d.at || 0) > s) n++; }); }); return n; }
  var fdt = function(ms){ return ms ? new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)) : ""; };
  async function loadPulse(){
    if (!admin()) return; var s = await db.collection(COL).where("sub", "==", "pulse").get(), L = []; s.forEach(function(d){ var v = d.data() || {}; if (v.status !== "cancelled") L.push(Object.assign(v, { _id: d.id })); });
    PU.list = L.sort(function(a, b){ return (b.createdAt || 0) - (a.createdAt || 0); });
  }
  function linkCard(l, first){
    var A = answers(l), old = l.expiresAt < Date.now();
    return '<section class="lx-rs"><h2>' + esc(l.label) + '</h2><p class="lx-mut">' + esc(["נוצר ב-" + fdt(l.createdAt), l.firstSeenAt ? "המנהל פתח ב-" + fdt(l.seenAt || l.firstSeenAt) : "עוד לא נפתח", old ? "התוקף הסתיים" : ""].filter(Boolean).join(" · ")) + '</p>' +
      (A.length ? A.map(function(x){ return '<div class="lx-cr"><div class="m"><b>' + esc(x.a.t) + (x.a.a ? " · " + money(x.a.a) : "") + '</b><small class="' + (x.d.d === "ok" ? "g" : "w") + '">' + esc((ANS[x.d.d] || "הערה") + (T(x.d.note) ? ": " + T(x.d.note) : "")) + '</small></div>' + (/^[jv]\d/.test(x.a.id) ? '<button type="button" class="lx-lnk" data-c="pgo" data-v="' + esc(x.a.id) + '">לפתוח</button>' : "") + '</div>'; }).join("") + '<p class="lx-mut">התשובות לא משנות כלום לבד. את האישור או הבחירה עושים בטאב עצמו.</p>' : (l.ask || []).length ? '<p class="lx-mut">עוד לא התקבלו תשובות.</p>' : "") +
      (first && !old ? '<div class="lx-ta">' + btn("שליחה בוואטסאפ", "pwa", ' data-v="' + esc(l._id) + '"', 1) + btn("העתקת הקישור", "pcopy", ' data-v="' + esc(l._id) + '"') + '<a class="lx-btn" target="_blank" rel="noopener" href="/pulse.html?view=1#' + esc(l._id) + '">תצוגה</a>' + btn("ביטול הקישור", "pcancel", ' data-v="' + esc(l._id) + '"') + '</div>' : "") + '</section>';
  }
  function drawPulse(keep){
    var D = pulseData(), p = pref("pulse"), ck = function(x, l, s){ return '<label class="lx-pk"><input type="checkbox" data-pk="' + esc(x.id) + '"' + (inc(x) ? " checked" : "") + '><span><b>' + l + '</b>' + (s ? '<small>' + s + '</small>' : "") + '</span></label>'; }; PU.D = D;
    var L = PU.list || [], h = head("דופק למנהל", "עמוד אחד בקישור");
    if (PU.err) h += '<p class="lx-err" role="alert">' + esc(PU.err) + '</p>';
    if (PU.list === null && !PU.err) h += '<p class="lx-mut">בודק אם יש תשובות מהמנהל…</p>';
    if (L[0]) h += linkCard(L[0], true);
    h += '<section class="lx-rs"><h2>' + (L[0] ? "עמוד חדש, " : "") + esc(monthL()) + '</h2><p class="lx-mut">הכול נאסף לבד מהטאבים. מה שלא מסומן לא נכנס לעמוד.</p><h3>מחכה להחלטה שלו</h3>' +
      (D.ask.length ? D.ask.map(function(a){ return ck(a, esc(a.t) + (a.a ? " · " + money(a.a) : ""), esc(a.s || "")); }).join("") : '<p class="lx-mut">אין כרגע הצעות או תשלומים שמחכים להחלטה.</p>') +
      '<form class="lx-add" data-f="ask"><input name="t" maxlength="160" autocomplete="off" required placeholder="שאלה נוספת למנהל" aria-label="שאלה נוספת למנהל"><button type="submit" class="lx-btn">הוספה</button></form>' +
      D.secs.map(function(s){ return ck(s, s.t, s.rows.map(esc).join("<br>")); }).join("") +
      '<label class="lx-word">מילה ממך (לא חובה)<textarea rows="3" maxlength="800" data-word="1">' + esc(PU.word !== undefined ? PU.word : p.word || "") + '</textarea></label></section>' +
      '<button type="button" class="lx-btn p huge" data-c="pmake"' + (PU.busy ? " disabled" : "") + '>' + (PU.busy ? "יוצר את העמוד…" : "יצירת העמוד") + '</button><p class="lx-mut">העמוד לא נשלח לבד. אחרי היצירה אפשר לראות אותו, ואז לשלוח למנהל בוואטסאפ.</p>' +
      (L.length > 1 ? '<details class="lx-old"><summary>עמודים קודמים (' + (L.length - 1) + ')</summary>' + L.slice(1, 7).map(function(l){ return linkCard(l); }).join("") + '</details>' : "");
    put(h, keep);
  }
  async function openPulse(back){
    if (!admin()) return; frame("pulse"); if (back !== true) { PU.off = {}; PU.free = []; PU.word = undefined; } PU.err = ""; drawPulse();
    try { await loadPulse(); } catch (e) { console.warn("pulse:", e); PU.err = "לא הצלחתי לבדוק תשובות מהמנהל. כדאי לבדוק את החיבור לאינטרנט."; }
    if (mode === "pulse" && isOpen()) { drawPulse(true); if (fresh()) { var p = pref("pulse"); p.seen = Date.now(); setPref("pulse", p); } }
  }
  function rnd(n){ var a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", s = "", b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
  async function makePulse(){
    if (PU.busy) return; var D = PU.D, word = T(PU.word !== undefined ? PU.word : pref("pulse").word || ""), id = rnd(22), m = safe(function(){ return data.uiPrefs.mgrLink || {}; }, {});
    var l = { kind: "pay", sub: "pulse", label: monthL(), from: "נפתלי רוזנברג", fromFirst: "נפתלי", mgrName: T(m && m.name), word: word, workers: [], dec: {}, status: "open", createdAt: Date.now(), expiresAt: Date.now() + 30 * 864e5,
      ask: D.ask.filter(inc).map(function(a){ return { id: a.id, t: a.t, a: a.a || 0, s: a.s || "" }; }), secs: D.secs.filter(inc).map(function(s){ return { t: s.t, rows: s.rows }; }) };
    if (!l.ask.length && !l.secs.length && !word) { PU.err = "העמוד ריק. צריך לסמן לפחות דבר אחד."; return drawPulse(); }
    PU.busy = true; PU.err = ""; drawPulse(true);
    try { await db.collection(COL).doc(id).set(l); PU.list = [Object.assign({ _id: id }, l)].concat(PU.list || []); var p = pref("pulse"); p.last = tkToday(); delete p.word; setPref("pulse", p); PU.word = undefined; PU.free = []; toast("העמוד מוכן. אפשר לראות אותו ולשלוח"); }
    catch (e) { console.error(e); PU.err = "העמוד לא נוצר. כדאי לבדוק את החיבור לאינטרנט ולנסות שוב."; }
    PU.busy = false; if (mode === "pulse" && isOpen()) drawPulse();
  }

  /* ---------- אירועים ---------- */
  var OPEN = { tour: openTour, shab: openShab, mem: openMem, pulse: openPulse };
  function onChange(e){
    var t = e.target;
    if (t.hasAttribute("data-ph")) { TR.photo = t.files && t.files[0] || null; var s = t.parentNode.querySelector("span"); if (s) s.textContent = TR.photo ? "התמונה צורפה" : "צילום"; }
    else if (t.hasAttribute("data-host")) { setShab("host", "", t.checked); drawShab(true); refocus("[data-host]"); }
    else if (t.hasAttribute("data-pk")) PU.off[t.getAttribute("data-pk")] = !t.checked;
    else if (t.hasAttribute("data-word")) PU.word = t.value;
  }
  function onSubmit(e){
    e.preventDefault(); var f = e.target, k = f.getAttribute("data-f"), v = T(f.elements.t.value);
    if (k === "see") { if (!v) { f.querySelector(".lx-err").textContent = "צריך לכתוב מה ראית"; f.elements.t.focus(); return; } seeTask(v); return; }
    if (!v) return;
    if (k === "add") { var p = pref(mode); p.own = (p.own || []).concat([mode === "tour" ? { id: newId(), t: v, f: TR.f } : { id: newId(), t: v }]); setPref(mode, p); (mode === "tour" ? drawTour : drawShab)(true); refocus("[data-f=add] input"); }
    if (k === "ask") { PU.free.push({ id: newId(), t: v, a: 0, s: "" }); drawPulse(true); refocus("[data-f=ask] input"); }
  }
  function onClick(e){
    var b = e.target.closest("[data-c]"); if (!b) return; var c = b.getAttribute("data-c"), v = b.getAttribute("data-v"), draw = mode === "tour" ? drawTour : drawShab, see = box.querySelector('[data-f="see"] input[name=t]'), l, a, p;
    if (see) TR.txt = see.value;
    if (c === "close") return close();
    if (c === "edit") { EDIT = !EDIT; return draw(true); }
    if (c === "drop") { dropItem(mode, v); return draw(true); }
    if (c === "restore") { p = pref(mode); p.off = {}; setPref(mode, p); return draw(true); }
    if (c === "tick") { var on = b.getAttribute("aria-checked") !== "true"; if (mode === "tour") tickTour(v, on); else setShab("marks", v, on); draw(true); return refocus('[data-c=tick][data-v="' + v + '"]'); }
    if (c === "go") { a = SR.R.filter(function(r){ return r.id === v; })[0]; return a && leave(a.go); }
    if (c === "fl") { TR.f = v; return drawTour(true); }
    if (c === "bad") { a = tItems(TR.f).filter(function(x){ return x.id === v; })[0]; TR.txt = a.t + ": "; drawTour(true); see = box.querySelector('[data-f="see"] input[name=t]'); see.focus(); see.setSelectionRange(TR.txt.length, TR.txt.length); return see.scrollIntoView({ block: "center" }); }
    if (c === "task") return leave(function(){ goToTask(Number(v)); });
    if (c === "fdone") { var nx; p = pref("tour"); p.last = Object.assign({}, p.last); p.last[TR.f] = tkToday(); setPref("tour", p); nx = tNext(TR.f); if (nx) { TR.f = nx; return drawTour(); }
      return put(head("סיור קומות") + '<article class="lx-fc end"><h2>עברת על כל הבניין</h2><p>' + (TR.made.length ? "משימות שנפתחו בסיור: " + esc(TR.made.join(", ")) : "לא נפתחו משימות חדשות בסיור הזה.") + '</p><span class="sp"></span><button type="button" class="lx-btn p huge" data-c="close">סיום</button></article>'); }
    if (c === "shsend") return shabSend();
    if (c === "mf") { MM.f = v; return drawMem(true); }
    if (c === "mo") { MM.open = MM.open === v ? "" : v; drawMem(true); return refocus('[data-c=mo][data-v="' + v + '"]'); }
    if (c === "mt") return leave(/^t\d/.test(v) ? function(){ goToTask(Number(v.slice(1))); } : function(){ openJobSource(v); });
    if (c === "mp") { a = MM.G.filter(function(g){ return g.tp.id === v; })[0]; return leave(dbGo("projects", function(){ window.pjNew({ name: a.tp.pj, category: "תחזוקה", location: "כל הבניין", desc: a.tp.tip + ".\nעבודות קודמות:\n" + a.L.slice(0, 12).map(function(x){ return "- " + x.h; }).join("\n") }); })); }
    if (c === "pmake") return makePulse();
    if (c === "pgo") return leave(v[0] === "j" ? dbGo("projects", function(){ window.pjOpen(Number(v.slice(1)), "quotes"); }) : dbGo("accountant", function(){ acxDrOpen(v); }));
    l = (PU.list || []).filter(function(x){ return x._id === v; })[0]; if (!l) return;
    if (c === "pwa") { var ph = T(safe(function(){ return data.uiPrefs.mgrLink.phone; }, "")); return openOutLink("https://wa.me/" + (ph ? formatPhoneForWhatsApp(ph) : "") + "?text=" + encodeURIComponent(pMsg(l))); }
    if (c === "pcopy") return navigator.clipboard.writeText(urlOf(l)).then(function(){ toast("הקישור הועתק"); }, function(){ toast("לא הצלחתי להעתיק"); });
    if (c === "pcancel") { if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "לבטל? לחיצה נוספת"; return; }
      return db.collection(COL).doc(l._id).update({ status: "cancelled" }).then(function(){ PU.list = PU.list.filter(function(x){ return x !== l; }); if (mode === "pulse") drawPulse(); toast("הקישור בוטל"); }, function(er){ console.error(er); toast("הביטול לא נשמר, כדאי לנסות שוב"); }); }
  }
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  var fb = window.luxFocusBack; window.luxFocusBack = function(){ if (isOpen()) { close(); return true; } return fb ? fb() : false; };
  document.addEventListener("click", function(e){ var b = e.target.closest && e.target.closest("[data-lx-care]"); if (b && admin()) OPEN[b.getAttribute("data-lx-care")](); });
  window.lxTour = openTour; window.lxShabbat = openShab; window.lxMemory = openMem; window.lxPulse = openPulse; window.lxPulseData = pulseData; window.lxMemoryData = memory;

  /* ---------- הכניסה: שורה דקה מתחת ל"סדר ובהירות" ---------- */
  var asked = 0, base = window.lxFlowBar;
  window.lxFlowBar = function(){
    var h = base ? base() : ""; if (!admin()) return h;
    /* בדיקת תשובות פעם אחת בכניסה, ורק אם כבר נוצר עמוד */
    if (!asked && pref("pulse").last) { asked = 1; loadPulse().then(function(){ if (fresh() && window.luxRedraw) window.luxRedraw(); }).catch(function(e){ console.warn("pulse:", e); }); }
    var sh = shabDate(), nw = fresh(), B = function(k, s, hot){ return '<button type="button" data-lx-care="' + k + '"' + (hot ? ' class="hot"' : "") + '>' + ic(k, 19) + '<b>' + NAME[k] + '</b>' + (s ? '<small>' + s + '</small>' : "") + '</button>'; };
    return h + '<nav class="lx-bar4" aria-label="עוד כלים לניהול">' + (can("tasks") ? B("tour", "") : "") + B("shab", sh.n === 0 ? "" : sh.n === 1 ? "מחר" : sh.n === 2 ? "עוד יומיים" : "", sh.n > 0 && sh.n < 3) + (can("tasks") ? B("mem", "") : "") + B("pulse", nw ? many(nw, "תשובה חדשה", "תשובות חדשות") : "", nw) + '</nav>';
  };
})();
