/* ======================================================================
   אישור המנהל בקישור (דצמבר 2026) – למנהל בלבד
   - "ישיבת אישור" בלי לשבת ביחד: נשלח למנהל קישור אישי (mgr.html#קוד) לפעימה אחת.
   - בקישור יש רק עותק של הפעימה (mgrApprovals/{קוד}): שמות, תפקידים, סכומים ופירוט.
     המנהל לא מקבל גישה לשום נתון אחר באפליקציה. פרטי בנק – רק אם סימנת.
   - המנהל מסמן מאשר / שאלה / לא מאשר, כותב הערה ויכול להציע סכום אחר.
     כל סימון נשמר מיד, ואפשר לפתוח את הקישור כמה פעמים עד "שליחת האישור".
   - כשהמנהל שולח: ההחלטות נכנסות לישיבת האישור (שדה mgrReview בלבד).
     שום סכום, תעריף או סימון "אושר לתשלום" לא משתנה. הצעת סכום נשמרת כהערה בלבד.
   - הקישורים פעילים רק אחרי שחוקי האבטחה פורסמו (בדיקה אוטומטית, כמו בקישור לאיש מקצוע).
   ====================================================================== */
(function(){
  "use strict";
  if (window.mlOpen) return;

  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var isAdmin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };   // eslint-disable-line no-undef
  var DB = function(){ try { return db; } catch (e) { return null; } };                              // eslint-disable-line no-undef
  var money = function(n){ try { return fmtMoney(n); } catch (e) { return "₪" + (Math.round((n || 0) * 100) / 100).toLocaleString("he-IL"); } };   // eslint-disable-line no-undef
  var r2 = function(n){ return Math.round((Number(n) || 0) * 100) / 100; };
  var COL = "mgrApprovals";
  var OK = false, LINKS = [], loadedAt = 0, CUR = -1, VIEW = "", R2FROM = null, unsub = null, busy = false, SUPP = null, SUPP_TAGS = {};
  var DAY = 864e5;

  function rnd(n){ var a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", s = "", b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
  function urlOf(id){ return location.origin + "/mgr.html#" + id; }
  /* שורת "יתרה ששוחררה" היא חלק מסכום שהמנהל כבר ראה – לא עובד חדש */
  function rows(idx){ try { return scRowsOf(idx).filter(function(r){ return !r.heldFrom; }); } catch (e) { return []; } }   // eslint-disable-line no-undef
  function label(idx){ var rg = ""; try { rg = instRangeLabel(idx); } catch (e) {} return "פעימה " + (idx + 1) + (rg ? " · " + rg : ""); }   // eslint-disable-line no-undef
  function P(){ try { var p = data.uiPrefs || (data.uiPrefs = {}); return Object.assign({ name: "", phone: "", email: "", days: 7, opts: { detail: true, one: true, notes: true, cmp: true, bank: false } }, p.mgrLink || {}); } catch (e) { return { opts: {} }; } }   // eslint-disable-line no-undef
  function setP(patch){ try { var p = data.uiPrefs || (data.uiPrefs = {}); p.mgrLink = Object.assign({}, P(), patch); saveUiPrefs(); } catch (e) { console.warn(e); } }   // eslint-disable-line no-undef
  function toast(t, ms){ try { jobToast(t, ms); } catch (e) { try { showToast(t); } catch (x) {} } }   // eslint-disable-line no-undef
  function dateTxt(ms){ try { return new Date(ms).toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "numeric" }); } catch (e) { return ""; } }
  function dtTxt(ms){ if (!ms) return ""; try { var d = new Date(ms); return d.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" }) + " · " + d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function first(n){ return String(n || "").trim().split(/\s+/)[0] || ""; }
  function decOf(l, w){ return ((l && l.dec) || {})["w" + w.id] || {}; }
  function cnt(l){ var c = { ok: 0, q: 0, no: 0, n: 0, all: (l.workers || []).length }; (l.workers || []).forEach(function(w){ var d = decOf(l, w).d; if (c[d] !== undefined) { c[d]++; c.n++; } }); return c; }
  function expired(l){ return l.status === "open" && l.expiresAt && Date.now() > l.expiresAt; }
  /* קישור שייך לפעימה רק אם לפחות עובד אחד בו קיים בה עכשיו (אותו מזהה ואותו שם) – כך קישור משנה קודמת לא יופיע בפעימה חדשה עם אותו מספר */
  function belongs(l, idx){ var R = rows(idx); return (l.workers || []).some(function(w){ return R.some(function(r){ return r.id === w.id && String(r.name || "").trim() === String(w.name || "").trim(); }); }); }
  function linksOf(idx){ return LINKS.filter(function(l){ return l.inst === idx && l.status !== "cancelled" && belongs(l, idx); }).sort(function(a, b){ return (b.createdAt || 0) - (a.createdAt || 0); }); }
  function latest(idx){ return linksOf(idx)[0] || null; }

  /* ---------- האם הקישורים פעילים? (קריאה בלי התחברות – מצליחה רק אחרי שהחוקים פורסמו) ---------- */
  async function probe(){
    if (!isAdmin() || !DB()) return;
    try {
      var ref = DB().collection(COL).doc("_probe");
      var s = await ref.get(); if (!s.exists) await ref.set({ probe: true });
      var r = await fetch("https://firestore.googleapis.com/v1/projects/naftali-menael/databases/(default)/documents/" + COL + "/_probe?key=" + encodeURIComponent(firebase.app().options.apiKey));   // eslint-disable-line no-undef
      OK = r.ok;
    } catch (e) { OK = false; }
    window.MGR_LINKS_OK = OK;
    await load();
  }
  async function load(){
    if (!isAdmin() || !DB()) return;
    loadedAt = Date.now();
    try {
      var snap = await DB().collection(COL).where("kind", "==", "pay").get();
      var L = []; snap.forEach(function(d){ var v = d.data() || {}; if (v.sub) return; v._id = d.id; L.push(v); });   /* sub="pulse" = דופק למנהל (luxcare.js) */
      LINKS = L;
    } catch (e) { console.warn("mgrApprovals:", e); }
    var changed = false;
    LINKS.forEach(function(l){ if (apply(l)) changed = true; });
    if (changed) { try { withScrollPreserved(function(){ renderStaff(); }); } catch (e) {} }   // eslint-disable-line no-undef
    refreshUi();
  }
  function refreshUi(){
    try { renderStaffClose(); } catch (e) {}                                  // eslint-disable-line no-undef
    try { var ov = document.getElementById("mrOverlay"); if (ov && ov.style.display === "flex") mrRender(); } catch (e) {}   // eslint-disable-line no-undef
    if (CUR >= 0 && modalEl().style.display === "flex" && !busy) render();
  }

  /* ---------- העברת ההחלטות לישיבת האישור (רק mgrReview – בלי לגעת בסכומים) ---------- */
  function apply(l){
    if (!l || l.status !== "submitted" || l.appliedAt) return false;
    var cloudOk = false; try { cloudOk = cloudReady === true; } catch (e) {}                     // eslint-disable-line no-undef
    if (!cloudOk) return false;
    var R = (data.installments || [])[l.inst] || [], n = 0;                                      // eslint-disable-line no-undef
    (l.workers || []).forEach(function(w){
      var d = decOf(l, w); if (!d.d) return;
      var r = R.find(function(x){ return x && x.id === w.id && String(x.name || "").trim() === String(w.name || "").trim(); });
      if (!r || r.periodClosed) return;
      var hasSug = d.sug !== null && d.sug !== undefined && d.sug !== "";
      var txt = "המנהל בקישור" + (d.d === "no" ? ": לא מאשר" : d.d === "q" ? ": שאלה" : ": מאשר") + (d.note ? " – " + String(d.note).trim() : "") + (hasSug ? " · הצעת סכום " + money(d.sug) + " (הסכום לא שונה)" : "");
      var old = r.mgrReview || {}, parts = [];
      if (old.note && old.src !== "link") parts.push(old.note);
      if (d.d !== "ok" || d.note || hasSug) parts.push(txt);
      r.mgrReview = { s: d.d === "ok" ? "ok" : "check", note: parts.join(" · "), at: new Date(l.submittedAt || Date.now()).toISOString(), src: "link", link: l._id };
      if (hasSug) r.mgrReview.sug = r2(d.sug);
      n++;
    });
    if (n) { try { saveInstallments(); } catch (e) { console.error(e); return false; } }          // eslint-disable-line no-undef
    l.appliedAt = Date.now(); l.appliedCount = n;
    DB().collection(COL).doc(l._id).update({ appliedAt: l.appliedAt, appliedCount: n }).catch(function(e){ console.warn(e); });
    if (n) toast("המנהל שלח את האישור בקישור – ההחלטות נכנסו לישיבת האישור (" + label(l.inst) + ")", 6000);
    return n > 0;
  }

  /* ---------- עותק הפעימה לקישור ---------- */
  function build(idx, o, only, prev, replies){
    var R = rows(idx).filter(function(r){ return !only || only.indexOf(r.id) >= 0; });
    var workers = R.map(function(r){
      var d = payDetail(r, idx), lines = [];                                                      // eslint-disable-line no-undef
      d.lines.forEach(function(l){
        var m = l.monthsEmpty ? 1 : l.monthCount, c = "";
        if (o.detail) c = l.raises.length ? m + " חודשים · מתחיל ב-" + money(l.monthly) + " לחודש" : (m === 1 ? money(l.monthly) + " לחודש" : m + " חודשים × " + money(l.monthly));
        lines.push({ k: "role", t: l.role + (o.detail && l.start ? " (" + l.start + ")" : ""), c: c, a: r2(l.base), sub: o.detail ? l.raises.map(function(x){ return "העלאה מ" + x.from + ": " + money(x.monthly) + " לחודש"; }) : [] });
      });
      if (o.one) d.one.forEach(function(p){ var dt = ""; try { dt = p.date ? payDateLabel(p.date) : ""; } catch (e) {} lines.push({ k: "one", t: "חד-פעמי: " + p.desc, c: dt, a: r2(p.amount), sub: [] }); });   // eslint-disable-line no-undef
      else if (d.one.length) lines.push({ k: "one", t: "תשלומים חד-פעמיים", c: "", a: r2(d.one.reduce(function(s, p){ return s + p.amount; }, 0)), sub: [] });
      d.lines.filter(function(l){ return l.deduct > 0.005; }).forEach(function(l){ lines.push({ k: "ded", t: "ניכוי ימים חסרים", c: l.missing + " ימים ב" + l.role, a: -r2(l.deduct), sub: [] }); });
      var w = { id: r.id, name: String(r.name || "").trim(), ini: (function(){ try { return staffInitials(r.name); } catch (e) { return ""; } })(),   // eslint-disable-line no-undef
        roles: payRoleList(r).map(function(x){ return String(x.role || "").trim(); }).filter(Boolean).join(" · "), total: r2(staffFullTotal(r)), lines: lines };   // eslint-disable-line no-undef
      if (d.mismatch) w.frozen = "הסכום ננעל ברגע התשלום (" + money(d.total) + "). הפירוט לפי התעריפים של היום ולכן יכול להיות שונה.";
      if (o.cmp && idx > 0) {
        try {
          var ch = payChanges(r, idx);                                                             // eslint-disable-line no-undef
          if (ch.prev) { w.prevTxt = "פעימה " + idx + ": " + money(ch.prevTotal) + (Math.abs(ch.diff) > 0.005 ? " · " + payDiffText(ch.diff) : " · ללא שינוי"); if (ch.notes.length) w.changes = ch.notes.slice(0, 8); }   // eslint-disable-line no-undef
          else if (!ch.first) w.changes = ["חדש – לא היה בפעימה " + idx];
        } catch (e) {}
      }
      if (o.notes && String(r.notes || "").trim()) w.note = String(r.notes).trim().slice(0, 600);
      if (o.bank) { try { var b = acxBankFor("s", r); w.bank = b.account ? "בנק " + b.bank + " · סניף " + b.branch + " · חשבון " + b.account + (b.holder ? " · " + b.holder : "") : "פרטי בנק: חסרים"; } catch (e) {} }   // eslint-disable-line no-undef
      if (prev) { var pd = decOf(prev, w); if (pd.d) w.prev = { d: pd.d, note: String(pd.note || ""), sug: (pd.sug === undefined || pd.sug === "") ? null : pd.sug }; }
      if (replies && String(replies[r.id] || "").trim()) w.reply = String(replies[r.id]).trim().slice(0, 800);
      return w;
    });
    return workers;
  }

  /* ---------- הודעות ---------- */
  function hello(){ var n = String(P().name || "").trim(); return n ? "שלום " + n + "," : "שלום,"; }
  function msgMain(l){
    return hello() + "\n\nמצורף קישור לאישור *תשלומי הצוות והתורנים – " + l.label + "*.\n\n" +
      "👥 *" + l.workers.length + " מקבלים* · סה״כ *" + money(l.total) + "*\n\n" +
      "בקישור מופיע כל עובד עם התפקיד, הסכום ופירוט מדויק של מה הוא מקבל. אפשר לסמן ליד כל עובד *מאשר*, *שאלה* או *לא מאשר*, ולכתוב הערה.\n\n" +
      "אפשר לעבור על זה בכמה פעמים. כל מה שמסמנים נשמר, ובפעם הבאה ממשיכים מאיפה שעצרו. בסוף לוחצים \"שליחת האישור\".\n\n" +
      "🔗 " + urlOf(l._id) + "\n\nהקישור בתוקף עד " + dateTxt(l.expiresAt) + ".\n\nתודה רבה,\nנפתלי";
  }
  function msgRound2(l){
    return hello() + "\n\nעברתי על מה שסימנת ב" + l.label + ". מצורף סבב שני " + (l.workers.length === 1 ? "רק עם *העובד שנשאר פתוח*, עם התשובה שלי" : "רק עם *" + l.workers.length + " העובדים שנשארו פתוחים*, עם התשובות שלי") + ".\n\n" +
      "🔗 " + urlOf(l._id) + "\n\nהקישור בתוקף עד " + dateTxt(l.expiresAt) + ".\n\nתודה רבה,\nנפתלי";
  }
  function msgSupp(l){
    return hello() + "\n\nמאז שאישרת את " + l.label + (l.workers.length === 1 ? " נוסף או עודכן *עובד אחד*" : " נוספו או עודכנו *" + l.workers.length + " עובדים*") + ". מצורף קישור קצר רק " + (l.workers.length === 1 ? "איתו" : "איתם") + ".\n\n" +
      "🔗 " + urlOf(l._id) + "\n\nהקישור בתוקף עד " + dateTxt(l.expiresAt) + ".\n\nתודה רבה,\nנפתלי";
  }
  function msgUpdated(l, n){
    return hello() + "\nעדכנתי את הקישור ל" + l.label + ": " + (n === 1 ? "נוסף או עודכן *עובד אחד*" : "נוספו או עודכנו *" + n + " עובדים*") + ". מה שכבר סימנת נשמר, ואפשר להמשיך באותו קישור:\n🔗 " + urlOf(l._id) + "\n\nהקישור בתוקף עד " + dateTxt(l.expiresAt) + ".";
  }

  /* ---------- מה השתנה בפעימה מאז שהקישור נשלח ---------- */
  function linkOpts(l){ var o = Object.assign({ detail: true, one: true, notes: true, cmp: true }, (l && l.opts) || (P().opts || {})); o.bank = l && l.opts ? !!l.opts.bank : !!(l && l.hasBank); return o; }
  function totalNow(r){ try { return r2(staffFullTotal(r)); } catch (e) { return null; } }   // eslint-disable-line no-undef
  function diffOf(l){
    /* לכל עובד – העותק האחרון שנשלח עליו בכל הקישורים של הפעימה (קישור ראשון, סבב שני, השלמה) */
    var R = rows(l.inst), key = function(w){ return w.id + "|" + String(w.name || "").trim(); }, snap = {};
    LINKS.filter(function(x){ return x.inst === l.inst && x.status !== "cancelled" && belongs(x, l.inst); })
      .sort(function(a, b){ return (a.createdAt || 0) - (b.createdAt || 0); })
      .forEach(function(x){ (x.workers || []).forEach(function(w){ snap[key(w)] = w; }); });
    var d = { added: [], changed: [], removed: [] };
    R.forEach(function(r){
      var w = snap[key(r)];
      if (!w) { d.added.push(r); return; }
      var t = totalNow(r); if (t !== null && Math.abs(t - w.total) > 0.005) d.changed.push({ r: r, w: w, from: w.total, to: t });
    });
    (l.workers || []).forEach(function(w){ if (!R.some(function(r){ return key(r) === key(w); })) d.removed.push(w); });
    d.n = d.added.length + d.changed.length;
    return d;
  }
  function suppIds(l){ var d = diffOf(l); SUPP_TAGS = {}; d.added.forEach(function(r){ SUPP_TAGS[r.id] = "חדש – לא היה בקישור הקודם"; }); d.changed.forEach(function(c){ SUPP_TAGS[c.r.id] = "הסכום עודכן מ-" + money(c.from) + " ל-" + money(c.to); }); return d.added.map(function(r){ return r.id; }).concat(d.changed.map(function(c){ return c.r.id; })); }

  /* עדכון קישור פתוח: עובדים חדשים וסכומים מעודכנים נכנסים, מה שהמנהל כבר סימן נשמר.
     עובד שהסכום שלו השתנה חוזר ל"טרם נבדק" (הסימון הקודם שלו נמחק) – כדי שהמנהל יאשר את הסכום החדש. */
  async function refreshLink(l, quiet){
    if (busy) return;
    var d = diffOf(l); if (!d.n && !d.removed.length) { if (!quiet) toast("אין שינויים לעדכן"); return; }
    busy = true; if (!quiet) render();
    try {
      var keep = (l.workers || []).map(function(w){ return w.id; });
      var only = (l.round > 1 || l.supp) ? keep.concat(d.added.map(function(r){ return r.id; }), d.changed.map(function(c){ return c.r.id; })) : null;
      var nw = build(l.inst, linkOpts(l), only, null, null);
      var tags = {}; d.added.forEach(function(r){ tags[r.id] = "חדש – נוסף אחרי השליחה"; }); d.changed.forEach(function(c){ tags[c.r.id] = "הסכום עודכן מ-" + money(c.from) + " ל-" + money(c.to); });
      nw.forEach(function(w){
        var old = (l.workers || []).find(function(x){ return x.id === w.id; });
        if (old) { if (old.prev) w.prev = old.prev; if (old.reply) w.reply = old.reply; if (old.upd && !tags[w.id]) w.upd = old.upd; }
        if (tags[w.id]) w.upd = tags[w.id];
      });
      var upd = { workers: nw, count: nw.length, total: r2(nw.reduce(function(s, w){ return s + w.total; }, 0)), updatedAt: Date.now(), opts: linkOpts(l) };
      /* מחיקה שדה-שדה (לא דריסה של כל ההחלטות) – כדי לא לאבד סימון שהמנהל עושה ממש עכשיו */
      d.changed.forEach(function(c){ upd["dec.w" + c.r.id] = firebase.firestore.FieldValue.delete(); });   // eslint-disable-line no-undef
      d.removed.forEach(function(w){ upd["dec.w" + w.id] = firebase.firestore.FieldValue.delete(); });     // eslint-disable-line no-undef
      await DB().collection(COL).doc(l._id).update(upd);
      l.workers = nw; l.count = upd.count; l.total = upd.total; l.updatedAt = upd.updatedAt; l.opts = upd.opts;
      if (l.dec) { d.changed.forEach(function(c){ delete l.dec["w" + c.r.id]; }); d.removed.forEach(function(w){ delete l.dec["w" + w.id]; }); }
      l._lastUpd = d.n;
      busy = false; render(); refreshUi();
      if (!quiet) toast("הקישור עודכן – מה שהמנהל כבר סימן נשמר");
    } catch (e) {
      console.error(e); busy = false; render();
      if (quiet) return;
      if (window.shNote) window.shNote("לא הצלחתי לעדכן את הקישור: " + (e.message || e) + "\nשום נתון לא השתנה."); else toast("העדכון לא הצליח – נסה שוב", 5000);
    }
  }

  /* ---------- עדכון חי: שינוי בפעימה וסימוני המשגיח נכנסים לבד לקישור הפתוח (נקרא מ-mashlinks.js אחרי שמירה) ---------- */
  function canon(x){ if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]"; if (x && typeof x === "object") return "{" + Object.keys(x).sort().map(function(k){ return k + ":" + canon(x[k]); }).join(",") + "}"; return JSON.stringify(x === undefined ? null : x); }
  window.mlAutoSync = async function(){
    if (!isAdmin() || !OK || busy || !DB()) return;
    var n = (data.installments || []).length;                                                     // eslint-disable-line no-undef
    for (var i = 0; i < n; i++) {
      var l = latest(i); if (!l || l.status !== "open" || expired(l)) continue;
      /* מצב עדכני מהענן לפני שמשווים – אולי המנהל בדיוק שלח */
      var d = diffOf(l), m = window.mhForMgr ? window.mhForMgr(i) : null, mch = m && canon(m) !== canon(l.mash || {});
      if (!d.n && !d.removed.length && !mch) continue;
      var s = await DB().collection(COL).doc(l._id).get({ source: "server" }); if (!s.exists) continue;
      var v = s.data() || {}; Object.keys(v).forEach(function(k){ l[k] = v[k]; });
      if (l.status !== "open") { if (apply(l)) { try { renderStaff(); } catch (e) {} } refreshUi(); continue; }   // eslint-disable-line no-undef
      if (mch) { await DB().collection(COL).doc(l._id).update({ mash: m }); l.mash = m; }
      d = diffOf(l);
      /* הסרה של יותר מחצי מהעובדים בבת אחת לא נשלחת לבד – רק בלחיצה על "עדכון הקישור" */
      if ((d.n || d.removed.length) && d.removed.length * 2 <= (l.workers || []).length) await refreshLink(l, true);
    }
  };

  function msgNudge(l){
    var c = cnt(l), left = c.all - c.n;
    return hello() + "\n" + (c.n ? "תזכורת: נשארו עוד *" + left + (left === 1 ? " עובד" : " עובדים") + "* לאישור ב" + l.label + ". אפשר להמשיך מאיפה שעצרת בקישור:"
      : "תזכורת לגבי אישור התשלומים ב" + l.label + " (" + c.all + " עובדים). הקישור:") + "\n🔗 " + urlOf(l._id) + "\n\nהקישור בתוקף עד " + dateTxt(l.expiresAt) + ".";
  }
  function waUrl(text){
    var ph = String(P().phone || "").replace(/\D/g, "");
    if (ph.indexOf("0") === 0) ph = "972" + ph.slice(1);
    return "https://wa.me/" + (ph.length >= 11 ? ph : "") + "?text=" + encodeURIComponent(text);
  }
  function gmailUrl(l, text){
    return "https://mail.google.com/mail/?view=cm&fs=1" + (P().email ? "&to=" + encodeURIComponent(P().email) : "") + "&su=" + encodeURIComponent("אישור תשלומי צוות ותורנים – " + l.label) + "&body=" + encodeURIComponent(text.replace(/\*/g, ""));
  }
  function go(win, url){
    if (win && !win.closed) { try { win.location.href = url; return; } catch (e) {} }
    try { openOutLink(url); } catch (e) { window.open(url, "_blank"); }   // eslint-disable-line no-undef
  }

  /* ---------- יצירת קישור ---------- */
  async function create(how){
    if (busy) return;
    var idx = CUR, o = readOpts(), only = null, prev = null, replies = null;
    if (SUPP) { o = linkOpts(SUPP); only = suppIds(SUPP); }
    else if (R2FROM) {
      prev = R2FROM;
      only = (prev.workers || []).filter(function(w){ var d = decOf(prev, w).d; return d === "q" || d === "no"; }).map(function(w){ return w.id; });
      replies = {}; document.querySelectorAll("#mlBox [data-reply]").forEach(function(t){ replies[Number(t.getAttribute("data-reply"))] = t.value; });
    }
    var workers = build(idx, o, only, prev, replies);
    if (!workers.length) { toast(R2FROM ? "העובדים מהסבב הקודם כבר לא בפעימה" : "אין עובדים בפעימה הזו"); return; }
    var win = null;
    if (how === "wa" || how === "gmail") { try { win = window.open("about:blank", "_blank"); } catch (e) {} }
    busy = true; render();
    try {
      var id = rnd(24), now = Date.now(), days = Number(o.days) || 7;
      var doc = { kind: "pay", v: 1, inst: idx, instNoTxt: "פעימה " + (idx + 1), label: label(idx), title: "אישור תשלומי צוות ותורנים",
        from: "נפתלי רוזנברג", fromFirst: "נפתלי", mgrName: P().name || "", createdAt: now, expiresAt: now + days * DAY, status: "open",
        round: prev ? (prev.round || 1) + 1 : 1, parent: prev ? prev._id : "", workers: workers, count: workers.length,
        total: r2(workers.reduce(function(s, w){ return s + w.total; }, 0)), hasBank: !!o.bank, opts: { detail: !!o.detail, one: !!o.one, notes: !!o.notes, cmp: !!o.cmp, bank: !!o.bank }, dec: {} };
      var mh = window.mhForMgr ? window.mhForMgr(idx) : null; if (mh) doc.mash = mh;
      if (SUPP) { doc.supp = true; doc.parent = SUPP._id; doc.round = (SUPP.round || 1) + 1; workers.forEach(function(w){ var t = SUPP_TAGS[w.id]; if (t) w.upd = t; }); }
      /* קישור פתוח קודם לאותה פעימה – מבוטל, כדי שלא יהיו שני קישורים פעילים */
      var olds = LINKS.filter(function(l){ return l.inst === idx && l.status === "open" && belongs(l, idx); });
      for (var i = 0; i < olds.length; i++) { await DB().collection(COL).doc(olds[i]._id).update({ status: "cancelled", cancelledAt: now }); olds[i].status = "cancelled"; }
      var me = window.selfWa ? window.selfWa() : ""; if (me) doc.fromPhone = me;
      await DB().collection(COL).doc(id).set(doc);
      doc._id = id; LINKS.push(doc);
      R2FROM = null; VIEW = ""; SUPP = null; SUPP_TAGS = {};
      var text = doc.supp ? msgSupp(doc) : doc.round > 1 ? msgRound2(doc) : msgMain(doc);
      if (how === "wa") go(win, waUrl(text));
      else if (how === "gmail") go(win, gmailUrl(doc, text));
      else copy(urlOf(id), true);
      busy = false; render(); watch(); refreshUi();
    } catch (e) {
      console.error(e); busy = false; SUPP = null; SUPP_TAGS = {}; if (win) { try { win.close(); } catch (x) {} }
      render();
      if (window.shNote) window.shNote("לא הצלחתי ליצור את הקישור: " + (e.message || e) + "\nשום נתון לא השתנה."); else toast("לא הצלחתי ליצור את הקישור – נסה שוב", 5000);
    }
  }
  function readOpts(){
    var p = P(), o = Object.assign({}, p.opts || {});
    document.querySelectorAll("#mlBox [data-opt]").forEach(function(c){ o[c.getAttribute("data-opt")] = !!c.checked; });
    var d = document.querySelector("#mlBox [data-days]"); o.days = d ? Number(d.value) || 7 : (p.days || 7);
    var f = function(k){ var e = document.querySelector('#mlBox [data-pf="' + k + '"]'); return e ? e.value.trim() : p[k]; };
    setP({ name: f("name"), phone: f("phone"), email: f("email"), days: o.days, opts: { detail: !!o.detail, one: !!o.one, notes: !!o.notes, cmp: !!o.cmp, bank: false } });
    return o;   /* פרטי בנק לא נשמרים כברירת מחדל – בכל שליחה מחליטים מחדש */
  }
  function copy(t, created){
    var done = function(){ toast(created ? "הקישור נוצר והועתק – אפשר להדביק בהודעה" : "הקישור הועתק"); };
    try { navigator.clipboard.writeText(t).then(done, function(){ toast("הקישור מוכן – סמן והעתק אותו מהשדה"); }); } catch (e) { toast("הקישור מוכן – סמן והעתק אותו מהשדה"); }
  }

  /* ---------- פעולות על קישור קיים ---------- */
  function upd(l, patch, msg){
    DB().collection(COL).doc(l._id).update(patch).then(function(){ Object.assign(l, patch); render(); refreshUi(); if (msg) toast(msg); })
      .catch(function(e){ console.error(e); toast("הפעולה לא הצליחה – נסה שוב", 5000); });
  }
  function act(a, l, el){
    if (a === "nudge") { openOutLinkSafe(waUrl(msgNudge(l))); return; }
    if (a === "extend") { var base = Math.max(Date.now(), l.expiresAt || 0); upd(l, { expiresAt: base + 7 * DAY }, "התוקף הוארך עד " + dateTxt(base + 7 * DAY)); return; }
    if (a === "cancel") {
      try { openConfirmModal("לבטל את הקישור של " + l.label + "? המנהל לא יוכל להמשיך בו. מה שכבר סימן נשאר שמור כאן.", function(){ upd(l, { status: "cancelled", cancelledAt: Date.now() }, "הקישור בוטל"); }, { icon: "x", yesLabel: "ביטול הקישור", noLabel: "השארה" }); } catch (e) {}   // eslint-disable-line no-undef
      return;
    }
    if (a === "page") { window.open(urlOf(l._id), "_blank", "noopener"); return; }
    if (a === "pdf") { window.open(location.origin + "/mgr.html?pdf=1#" + l._id, "_blank", "noopener"); return; }
    if (a === "copy") { copy(urlOf(l._id)); return; }
    if (a === "round2") { R2FROM = l; VIEW = "new"; render(); return; }
    if (a === "new") { R2FROM = null; VIEW = "new"; render(); return; }
    if (a === "back") { R2FROM = null; VIEW = ""; render(); return; }
    if (a === "meeting") { close(); try { if (activeInstallment !== l.inst) { toast("ישיבת האישור נפתחת לפעימה הפעילה – עבור ל" + l.label); return; } mrOpen(); } catch (e) {} return; }   // eslint-disable-line no-undef
    if (a === "card") { var id = Number(el.getAttribute("data-id")); close(); try { var ov = document.getElementById("mrOverlay"); if (ov && ov.style.display === "flex") mrToCard(id); else scDrawerOpen(id); } catch (e) {} return; }   // eslint-disable-line no-undef
    if (a === "reload") { load(); return; }
    if (a === "refresh") { refreshLink(l); return; }
    if (a === "notifyupd") { openOutLinkSafe(waUrl(msgUpdated(l, l._lastUpd || 1))); return; }
    if (a === "supp") { SUPP = l; create(el.getAttribute("data-how") || "wa"); return; }
  }
  function openOutLinkSafe(u){ try { openOutLink(u); } catch (e) { window.open(u, "_blank"); } }   // eslint-disable-line no-undef

  /* ---------- מעקב חי כשהחלון פתוח ---------- */
  function watch(){
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    var l = latest(CUR); if (!l || l.status !== "open" || !OK) return;
    unsub = DB().collection(COL).doc(l._id).onSnapshot(function(s){
      if (!s.exists) return;
      var v = s.data() || {}; v._id = s.id;
      var i = LINKS.findIndex(function(x){ return x._id === s.id; });
      if (i >= 0) { Object.keys(v).forEach(function(k){ LINKS[i][k] = v[k]; }); v = LINKS[i]; } else LINKS.push(v);
      if (v.status === "submitted") { if (apply(v)) { try { withScrollPreserved(function(){ renderStaff(); }); } catch (e) {} } markSeen(v); }   // eslint-disable-line no-undef
      if (!busy && VIEW !== "new") render();
      try { renderStaffClose(); } catch (e) {}   // eslint-disable-line no-undef
    }, function(e){ console.warn(e); });
  }
  function markSeen(l){ if (l && l.status === "submitted" && !l.adminSeenAt) { l.adminSeenAt = Date.now(); DB().collection(COL).doc(l._id).update({ adminSeenAt: l.adminSeenAt }).catch(function(){}); } }

  /* ---------- החלון ---------- */
  function modalEl(){
    var m = document.getElementById("mlModal");
    if (!m) {
      m = document.createElement("div"); m.id = "mlModal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "אישור המנהל בקישור");
      m.innerHTML = '<div id="mlBox"></div>'; document.body.appendChild(m);
      m.addEventListener("click", function(e){
        if (e.target === m) { close(); return; }
        var b = e.target.closest("[data-ml]"); if (!b) return;
        var a = b.getAttribute("data-ml");
        if (a === "close") { close(); return; }
        if (a === "wa" || a === "gmail" || a === "copynew") { create(a === "copynew" ? "copy" : a); return; }
        if (a === "rules") { rulesCopy(); return; }
        if (a === "probe") { probe().then(render); return; }
        var l = LINKS.find(function(x){ return x._id === b.getAttribute("data-id"); }) || latest(CUR);
        if (a === "card") { act("card", l, b); return; }
        if (l) act(a, l, b);
      });
      m.addEventListener("change", function(e){ if (e.target.matches("[data-opt],[data-days],[data-pf]")) readOpts(); });
    }
    return m;
  }
  function close(){
    var m = document.getElementById("mlModal"); if (m) m.style.display = "none";
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    VIEW = ""; R2FROM = null; CUR = -1; SUPP = null; SUPP_TAGS = {};
    try { if (!document.getElementById("mrOverlay") || document.getElementById("mrOverlay").style.display !== "flex") document.body.style.overflow = ""; } catch (e) {}
  }
  window.mlOpen = function(idx){
    if (!isAdmin()) return;
    try { CUR = typeof idx === "number" ? idx : activeInstallment; } catch (e) { CUR = 0; }   // eslint-disable-line no-undef
    VIEW = ""; R2FROM = null;
    var m = modalEl(); m.style.display = "flex"; document.body.style.overflow = "hidden";
    render(); watch();
    var l = latest(CUR); if (l) markSeen(l);
    if (Date.now() - loadedAt > 15000) load();
  };
  async function rulesCopy(){
    try { var t = await (await fetch("/firestore.rules", { cache: "no-store" })).text(); await navigator.clipboard.writeText(t); toast("החוקים הועתקו – הדבק אותם בקונסול של Firebase ולחץ Publish", 6000); }
    catch (e) { toast("לא הצלחתי להעתיק – פתח את הקובץ firestore.rules ב-GitHub והעתק משם", 6000); }
  }

  var IC = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    wa: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21h4"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', redo: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/>'
  };
  var ic = function(n, s){ return '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; };
  var DCH = { ok: ["אושר", "ok"], q: ["שאלה", "q"], no: ["לא אושר", "no"] };

  function render(){
    var box = document.getElementById("mlBox"); if (!box || CUR < 0) return;
    var R = rows(CUR), l = latest(CUR);
    var h = '<div class="ml-h"><span class="ml-hi">' + ic("link", 20) + '</span><div><b>אישור המנהל בקישור</b><small>' + esc(label(CUR)) + ' · ' + R.length + ' עובדים · ' + money(R.reduce(function(s, r){ try { return s + staffFullTotal(r); } catch (e) { return s; } }, 0)) + '</small></div>' +   // eslint-disable-line no-undef
      '<button type="button" class="ml-x" data-ml="close" aria-label="סגירה">' + ic("x", 20) + '</button></div>';
    if (!OK) {
      h += '<div class="ml-sec"><div class="ml-warn"><b>צריך צעד אחד לפני השימוש הראשון</b><br>הקישור למנהל יעבוד אחרי פרסום חוקי האבטחה המעודכנים ב-Firebase (כמו שעשית בקישור לאיש מקצוע). הם מאפשרים למנהל לפתוח רק את הפעימה שנשלחה לו ולעדכן בה רק את ההחלטות.</div>' +
        '<ol class="ml-ol"><li>לחץ "העתקת החוקים".</li><li>פתח את <a href="https://console.firebase.google.com/project/naftali-menael/firestore/rules" target="_blank" rel="noopener">חוקי Firestore בקונסול</a>, מחק את מה שיש, הדבק ולחץ <b>Publish</b>.</li><li>חזור לכאן ולחץ "בדיקה שוב".</li></ol>' +
        '<div class="ml-btns"><button type="button" class="ml-b dark" data-ml="rules">' + ic("copy") + 'העתקת החוקים</button><button type="button" class="ml-b" data-ml="probe">' + ic("redo") + 'בדיקה שוב</button></div></div>';
      box.innerHTML = h; return;
    }
    if (busy) { box.innerHTML = h + '<div class="ml-sec ml-c">יוצר את הקישור…</div>'; return; }
    if (VIEW === "new" || !l) h += formHtml(R, l);
    else h += statusHtml(l);
    box.innerHTML = h;
  }

  function formHtml(R, l){
    var p = P(), o = p.opts || {}, h = "";
    var openOld = LINKS.some(function(x){ return x.inst === CUR && x.status === "open" && belongs(x, CUR); });
    if (R2FROM) {
      var open = (R2FROM.workers || []).filter(function(w){ var d = decOf(R2FROM, w).d; return d === "q" || d === "no"; });
      h += '<div class="ml-sec"><div class="ml-t">סבב שני · ' + open.length + (open.length === 1 ? ' עובד' : ' עובדים') + ' שנשארו פתוחים</div><div class="ml-s">המנהל יראה מה סימן בסבב הקודם ואת התשובה שלך. אם תיקנת סכום בכרטסת – הסכום החדש ייכנס לקישור.</div>' +
        open.map(function(w){
          var d = decOf(R2FROM, w), cur = R.find(function(r){ return r.id === w.id; });
          return '<div class="ml-r2"><div class="ml-rh"><b>' + esc(w.name) + '</b><span class="ml-chip ' + DCH[d.d][1] + '">' + DCH[d.d][0] + '</span></div>' +
            (d.note ? '<div class="ml-q">"' + esc(d.note) + '"</div>' : '') + (d.sug !== null && d.sug !== undefined && d.sug !== "" ? '<div class="ml-s">הצעת המנהל ' + money(d.sug) + ' · בפעימה ' + money(cur ? staffFullTotal(cur) : w.total) + '</div>' : '') +   // eslint-disable-line no-undef
            (cur ? '' : '<div class="ml-warn sm">העובד כבר לא בפעימה – לא ייכלל</div>') +
            '<textarea data-reply="' + w.id + '" rows="2" placeholder="התשובה שלך למנהל (לא חובה)"></textarea></div>';
        }).join("") + '</div>';
    }
    h += '<div class="ml-sec"><div class="ml-t">למי שולחים</div><div class="ml-g3">' +
      '<label>שם המנהל<input data-pf="name" value="' + esc(p.name) + '" placeholder="לפתיחת ההודעה" autocomplete="off"></label>' +
      '<label>טלפון לוואטסאפ<input data-pf="phone" value="' + esc(p.phone) + '" inputmode="tel" placeholder="לא חובה" autocomplete="off"></label>' +
      '<label>מייל<input data-pf="email" value="' + esc(p.email) + '" inputmode="email" placeholder="לא חובה" autocomplete="off"></label></div></div>';
    var ck = function(k, t, sub, def){ var v = k === "bank" ? false : (o[k] === undefined ? def : o[k]); return '<label class="ml-ck"><span>' + t + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" data-opt="' + k + '"' + (v ? " checked" : "") + '></label>'; };
    h += '<div class="ml-sec"><div class="ml-t">מה ייכלל בקישור</div>' +
      ck("detail", "פירוט החישוב לכל עובד", "תעריף, חודשים והעלאות", true) + ck("one", "פירוט תשלומים חד-פעמיים", "", true) + ck("notes", "ההערות שלי מהכרטסת", "", true) +
      (CUR > 0 ? ck("cmp", "השוואה לפעימה הקודמת", "מה השתנה אצל כל עובד", true) : "") + ck("bank", "פרטי בנק", "כבוי כברירת מחדל – המנהל לא צריך אותם לאישור", false) +
      '<label class="ml-ck"><span>תוקף הקישור</span><select data-days>' + [3, 7, 14].map(function(d){ return '<option value="' + d + '"' + (Number(p.days || 7) === d ? " selected" : "") + '>' + d + ' ימים</option>'; }).join("") + '</select></label></div>';
    if (openOld) h += '<div class="ml-sec"><div class="ml-warn sm">יש כבר קישור פתוח לפעימה הזו. שליחה עכשיו תבטל אותו, והמנהל יעבוד בקישור החדש.</div></div>';
    h += '<div class="ml-sec"><div class="ml-btns three"><button type="button" class="ml-b green" data-ml="wa">' + ic("wa") + 'וואטסאפ</button><button type="button" class="ml-b dark" data-ml="gmail">' + ic("mail") + 'Gmail</button><button type="button" class="ml-b" data-ml="copynew">' + ic("copy") + 'העתקת קישור</button></div>' +
      '<div class="ml-fine">' + ic("lock", 14) + '<span>המנהל רואה רק את הפעימה הזו. הוא יכול לסמן, להעיר ולהציע סכום – שום סכום אצלך לא משתנה.</span></div>' +
      (l ? '<button type="button" class="ml-lnk" data-ml="back">‹ חזרה למצב הקישור</button>' : '') + '</div>';
    return h;
  }

  function statusHtml(l){
    var c = cnt(l), ex = expired(l), sub = l.status === "submitted", h = "", df = diffOf(l);
    if (df.n || (!sub && df.removed.length)) {
      var parts = []; if (df.added.length) parts.push("נוספו " + df.added.length + " (" + df.added.map(function(r){ return String(r.name || "").trim(); }).join(", ") + ")");
      if (df.changed.length) parts.push("השתנה הסכום ל-" + df.changed.length + " (" + df.changed.map(function(x){ return String(x.r.name || "").trim(); }).join(", ") + ")");
      if (!sub && df.removed.length) parts.push("הוסרו " + df.removed.length);
      h += '<div class="ml-sec ml-upd"><div class="ml-t">יש שינויים בפעימה מאז השליחה</div><div class="ml-s" style="color:#785200">' + esc(parts.join(" · ")) + '</div>';
      if (!sub) h += '<div class="ml-s">הקישור מתעדכן לבד כמה שניות אחרי שסוגרים את הכרטסת. אפשר גם לעדכן עכשיו. מה שהמנהל כבר סימן נשמר; עובד שהסכום שלו השתנה יחזור ל"טרם נבדק".</div>' +
        '<div class="ml-btns"><button type="button" class="ml-b gold" data-ml="refresh" data-id="' + esc(l._id) + '">' + ic("redo") + 'עדכון הקישור</button></div>';
      else if (df.n) h += '<div class="ml-s">המנהל כבר אישר, אז הם יישלחו בקישור השלמה קצר רק איתם. ההחלטות ייכנסו לישיבת האישור כרגיל.</div>' +
        '<div class="ml-btns three"><button type="button" class="ml-b green" data-ml="supp" data-how="wa" data-id="' + esc(l._id) + '">' + ic("wa") + 'השלמה בוואטסאפ</button><button type="button" class="ml-b dark" data-ml="supp" data-how="gmail" data-id="' + esc(l._id) + '">' + ic("mail") + 'Gmail</button><button type="button" class="ml-b" data-ml="supp" data-how="copy" data-id="' + esc(l._id) + '">' + ic("copy") + 'העתקת קישור</button></div>';
      h += '</div>';
    } else if (!sub && l._lastUpd) {
      h += '<div class="ml-sec ml-upd"><div class="ml-done">✓ הקישור עודכן. מה שהמנהל כבר סימן נשמר.</div><div class="ml-btns"><button type="button" class="ml-b green" data-ml="notifyupd" data-id="' + esc(l._id) + '">' + ic("wa") + 'הודעה למנהל על העדכון</button></div></div>';
    }
    var chip = sub ? '<span class="ml-chip ok">האישור התקבל</span>' : ex ? '<span class="ml-chip no">פג תוקף</span>' : c.n ? '<span class="ml-chip q">המנהל באמצע · ' + c.n + '/' + c.all + '</span>' : l.firstSeenAt ? '<span class="ml-chip">נפתח</span>' : '<span class="ml-chip">נשלח</span>';
    var step = function(on, t, s){ return '<div class="ml-st' + (on ? " on" : "") + '"><i></i><b>' + t + '</b><span>' + esc(s || "") + '</span></div>'; };
    h += '<div class="ml-sec"><div class="ml-rh"><div class="ml-t">מצב הקישור' + (l.round > 1 ? " · סבב " + l.round : "") + '</div>' + chip + '</div>' +
      step(true, "נשלח", dtTxt(l.createdAt)) +
      step(!!l.firstSeenAt, l.firstSeenAt ? "המנהל פתח" : "המנהל עוד לא פתח", l.firstSeenAt ? dtTxt(l.firstSeenAt) : "") +
      (!sub && c.n ? step(true, "המנהל באמצע: " + c.n + " מתוך " + c.all, l.seenAt ? "עדכון אחרון " + dtTxt(l.seenAt) : "") : "") +
      step(sub, sub ? "האישור התקבל" + (l.approver ? " · " + l.approver : "") : "ממתין לשליחת האישור", sub ? dtTxt(l.submittedAt) + " · הקישור ננעל" : (ex ? "התוקף הסתיים ב" + dateTxt(l.expiresAt) : "בתוקף עד " + dateTxt(l.expiresAt))) +
      '<div class="ml-url"><input readonly value="' + esc(urlOf(l._id)) + '" aria-label="הקישור" onclick="this.select()"><button type="button" class="ml-b sm" data-ml="copy" data-id="' + esc(l._id) + '">' + ic("copy", 16) + 'העתקה</button></div>';
    if (!sub) h += '<div class="ml-btns">' + (ex ? '' : '<button type="button" class="ml-b green" data-ml="nudge" data-id="' + esc(l._id) + '">' + ic("bell") + 'תזכורת למנהל</button>') +
      '<button type="button" class="ml-b" data-ml="extend" data-id="' + esc(l._id) + '">' + ic("clock") + (ex ? 'חידוש ל-7 ימים' : 'הארכת תוקף ב-7 ימים') + '</button>' +
      '<button type="button" class="ml-b" data-ml="page" data-id="' + esc(l._id) + '">' + ic("eye") + 'הדף של המנהל</button>' +
      '<button type="button" class="ml-b red" data-ml="cancel" data-id="' + esc(l._id) + '">' + ic("x") + 'ביטול הקישור</button></div>';
    h += '</div>';

    /* תשובות לפי עובד */
    var R = rows(l.inst);
    h += '<div class="ml-sec"><div class="ml-rh"><div class="ml-t">' + (sub ? "תשובת המנהל" : "מה המנהל סימן עד עכשיו") + '</div><span class="ml-s">' + c.ok + ' אושרו' + (c.q ? ' · ' + c.q + ' שאלה' : '') + (c.no ? ' · ' + c.no + ' לא אושרו' : '') + (c.all - c.n ? ' · ' + (c.all - c.n) + ' ממתינים' : '') + '</span></div>';
    var order = (l.workers || []).slice().sort(function(a, b){ var o = { no: 0, q: 1, "": 2, ok: 3 }; return o[decOf(l, a).d || ""] - o[decOf(l, b).d || ""]; });
    h += order.map(function(w){
      var d = decOf(l, w), cur = R.find(function(r){ return r.id === w.id; }), now = null;
      try { now = cur ? staffFullTotal(cur) : null; } catch (e) {}   // eslint-disable-line no-undef
      var hasSug = d.sug !== null && d.sug !== undefined && d.sug !== "";
      var cls = d.d === "ok" ? "ok" : d.d === "q" ? "q" : d.d === "no" ? "no" : "";
      var x = '<div class="ml-w ' + cls + '"><div class="ml-rh"><span><b>' + esc(w.name) + '</b>' + (w.roles ? ' <small>' + esc(w.roles) + '</small>' : '') + '</span><span class="ml-rt"><b>' + money(w.total) + '</b>' + (d.d ? '<span class="ml-chip ' + cls + '">' + DCH[d.d][0] + '</span>' : '<span class="ml-chip">ממתין</span>') + '</span></div>';
      if (d.note) x += '<div class="ml-q"><b>המנהל כתב:</b> ' + esc(d.note) + '</div>';
      if (hasSug) x += '<div class="ml-cmp"><div><small>הסכום בפעימה</small><b>' + money(now !== null ? now : w.total) + '</b></div><div class="sg"><small>הצעת המנהל</small><b>' + money(d.sug) + '</b></div></div><div class="ml-fine">' + ic("lock", 14) + '<span>ההצעה נשמרת כהערה בלבד. אם תחליט לשנות – עושים את זה בכרטסת, כמו היום.</span></div>';
      if (now !== null && Math.abs(now - w.total) > 0.005) x += '<div class="ml-warn sm">הסכום שונה מאז השליחה: עכשיו ' + money(now) + ' (בקישור ' + money(w.total) + ')</div>';
      if (!cur) x += '<div class="ml-warn sm">העובד כבר לא בפעימה</div>';
      if (cur && (d.d === "q" || d.d === "no" || hasSug)) x += '<button type="button" class="ml-lnk" data-ml="card" data-id="' + w.id + '">פתיחת הכרטסת של ' + esc(first(w.name)) + ' ›</button>';
      return x + '</div>';
    }).join("") + '</div>';

    h += '<div class="ml-sec">';
    if (sub) {
      if (l.appliedAt) h += '<div class="ml-done">✓ ההחלטות נכנסו לישיבת האישור' + (l.appliedCount ? " (" + l.appliedCount + " עובדים)" : "") + '. הסכומים לא השתנו.</div>';
      var openN = c.q + c.no;
      h += '<div class="ml-btns">' + (openN ? '<button type="button" class="ml-b gold" data-ml="round2" data-id="' + esc(l._id) + '">' + ic("redo") + 'שליחת סבב שני (' + openN + (openN === 1 ? ' עובד' : ' עובדים') + ')</button>' : '') +
        '<button type="button" class="ml-b" data-ml="pdf" data-id="' + esc(l._id) + '">' + ic("pdf") + 'מסמך האישור החתום (PDF)</button>' +
        '<button type="button" class="ml-b" data-ml="meeting" data-id="' + esc(l._id) + '">ישיבת האישור</button>' +
        '<button type="button" class="ml-b" data-ml="new">' + ic("link") + 'קישור חדש לכל הפעימה</button></div>';
    } else {
      h += '<div class="ml-btns"><button type="button" class="ml-b" data-ml="new">' + ic("link") + 'שליחת קישור חדש במקום</button><button type="button" class="ml-b" data-ml="reload">' + ic("redo") + 'רענון</button></div>';
    }
    return h + '</div>';
  }

  /* ---------- כפתור בטאב צוות ותורנים + בסיכום הישיבה ---------- */
  window.mlBtnHtml = function(idx, cls){
    if (!isAdmin()) return "";
    var l = latest(idx), t = "שליחה לאישור בקישור";
    if (l) { var c = cnt(l), dn = diffOf(l).n; t = l.status === "submitted" ? "המנהל אישר בקישור ✓" : expired(l) ? "קישור למנהל · פג תוקף" : c.n ? "קישור למנהל · " + c.n + "/" + c.all + " סומנו" : l.firstSeenAt ? "קישור למנהל · נפתח" : "קישור למנהל · נשלח"; if (dn) t += " · יש " + dn + " לעדכון"; }
    return '<button type="button" class="' + (cls || "scc-btn soft") + '" onclick="mlOpen(' + Number(idx) + ')"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC.link + '</svg> ' + esc(t) + '</button>';
  };

  /* ---------- התראה בלוח הבקרה ---------- */
  function hook(){
    try {
      if (typeof dbAlerts === "function" && !dbAlerts.__ml) {                                       // eslint-disable-line no-undef
        var o3 = dbAlerts;                                                                           // eslint-disable-line no-undef
        dbAlerts = function(){                                                                       // eslint-disable-line no-global-assign, no-undef
          var A = o3.apply(this, arguments) || [];
          if (!isAdmin()) return A;
          var add = LINKS.filter(function(l){ return l.status === "submitted" && !l.adminSeenAt; }).map(function(l){
            var c = cnt(l);
            return { lvl: 2, ico: "done", tab: "staff", n: null, title: "המנהל אישר בקישור את " + l.label, sub: c.ok + " אושרו" + (c.q + c.no ? " · " + (c.q + c.no) + " עם שאלה או לא אושרו" : ""),
              act: function(){ try { switchTab("staff"); } catch (e) {} setTimeout(function(){ window.mlOpen(l.inst); }, 300); } };   // eslint-disable-line no-undef
          });
          return add.concat(A);
        };
        dbAlerts.__ml = true;                                                                        // eslint-disable-line no-undef
      }
    } catch (e) { console.warn("ml hook:", e); }
  }

  var st = document.createElement("style");
  st.textContent =
    '#mlModal{position:fixed;inset:0;z-index:800;background:rgba(16,28,48,.5);display:none;align-items:flex-start;justify-content:center;padding:24px 14px;overflow-y:auto}' +
    '#mlBox,#mlBox *{box-sizing:border-box}#mlBox{background:#eaeff3;border-radius:22px;width:100%;max-width:620px;padding:14px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.3);margin:auto 0;font-size:14.5px;color:#101c30}' +
    '.ml-h{display:flex;align-items:center;gap:10px}.ml-h b{display:block;font-size:17px}.ml-h small{display:block;font-size:12.5px;color:#526078}.ml-h>div{flex:1;min-width:0}' +
    '.ml-hi{width:40px;height:40px;border-radius:13px;background:#d9b566;color:#101c30;display:flex;align-items:center;justify-content:center;flex:0 0 auto}' +
    '.ml-x{width:44px;height:44px;border:0;border-radius:13px;background:#edf1f5;color:#101c30;cursor:pointer;display:flex;align-items:center;justify-content:center}' +
    '.ml-sec{background:#ffffff;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 1px 2px rgba(16,28,48,.10),0 6px 18px rgba(16,28,48,.07)}.ml-c{text-align:center;color:#526078;padding:30px}' +
    '.ml-t{font-size:15px;font-weight:700}.ml-s{font-size:12.5px;color:#526078}' +
    '.ml-g3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.ml-g3 label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:600;color:#526078;min-width:0}' +
    '#mlBox input,#mlBox select,#mlBox textarea{font:inherit;font-size:15px;border:1.5px solid rgba(16,28,48,.15);border-radius:12px;padding:0 10px;height:44px;background:#fff;color:#101c30;width:100%;min-width:0}#mlBox textarea{height:auto;min-height:56px;padding:8px 10px;resize:vertical}' +
    '.ml-ck{display:flex;justify-content:space-between;align-items:center;gap:10px;background:#dbe3ea;border-radius:12px;padding:9px 12px;cursor:pointer}.ml-ck small{display:block;font-size:12px;color:#526078}' +
    '.ml-ck input[type=checkbox]{width:22px!important;height:22px!important;flex:0 0 auto;accent-color:#155e4a}.ml-ck select{width:auto!important}' +
    '.ml-btns{display:flex;flex-wrap:wrap;gap:8px}.ml-btns.three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}' +
    '.ml-b{min-height:46px;border:1.5px solid rgba(16,28,48,.14);border-radius:13px;background:#fff;color:#101c30;font:inherit;font-size:14px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 14px;cursor:pointer}' +
    '.ml-b.green{background:#155e4a;border-color:#155e4a;color:#fff}.ml-b.dark{background:#101c30;border-color:#101c30;color:#fff}.ml-b.gold{background:#d9b566;border-color:#d9b566;color:#101c30}.ml-b.red{color:#a8341d;border-color:#fae6df}.ml-b.sm{min-height:44px;padding:0 12px}' +
    '.ml-fine{display:flex;gap:6px;align-items:flex-start;font-size:12px;color:#526078;line-height:1.45}.ml-fine svg{flex:0 0 auto;margin-top:2px}' +
    '.ml-warn{background:#f8edd2;color:#785200;border-radius:12px;padding:10px 12px;line-height:1.55}.ml-warn.sm{font-size:12.5px;padding:7px 10px}' +
    '.ml-done{background:#e6f4ea;color:#14643a;border-radius:12px;padding:10px 12px;font-weight:600}' +
    '.ml-ol{margin:0;padding-inline-start:20px;line-height:1.7}' +
    '.ml-rh{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.ml-rh small{color:#526078;font-size:12px}.ml-rt{display:flex;align-items:center;gap:8px}' +
    '.ml-chip{font-size:12px;font-weight:700;padding:3px 10px;border-radius:99px;background:#edf1f5;color:#4a443d;white-space:nowrap}.ml-chip.ok{background:#e6f4ea;color:#14643a}.ml-chip.q{background:#f8edd2;color:#785200}.ml-chip.no{background:#fae6df;color:#a8341d}' +
    '.ml-st{display:flex;align-items:center;gap:10px;font-size:13.5px;padding:3px 0}.ml-st i{width:12px;height:12px;border-radius:50%;background:#cbd3e1;flex:0 0 auto}.ml-st.on i{background:#155e4a}.ml-st span{color:#526078;font-size:12.5px}' +
    '.ml-url{display:flex;gap:8px}.ml-url input{direction:ltr;text-align:left;font-size:13px!important}' +
    '.ml-w{border-radius:14px;padding:10px 12px;background:#dbe3ea;display:flex;flex-direction:column;gap:6px;border:2px solid transparent}.ml-w.ok{background:#eef8f1}.ml-w.q{background:#f4f7fa;border-color:#b98f3c}.ml-w.no{background:#fae6df;border-color:#a8341d}' +
    '.ml-q{background:#fff;border-radius:10px;padding:7px 10px;font-size:13.5px;line-height:1.5}' +
    '.ml-cmp{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.ml-cmp div{background:#fff;border-radius:10px;padding:7px 10px}.ml-cmp small{display:block;font-size:11.5px;color:#526078}.ml-cmp b{font-size:17px}.ml-cmp .sg{border:1.5px dashed #b98f3c}.ml-cmp .sg b{color:#785200}' +
    '.ml-lnk{align-self:flex-start;background:none;border:0;color:#101c30;font:inherit;font-weight:600;font-size:13.5px;cursor:pointer;padding:6px 0;min-height:32px}' +
    '.ml-upd{border:2px solid #d9b566}.ml-r2{background:#dbe3ea;border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}' +
    '@media (max-width:560px){#mlModal{padding:0}#mlBox{border-radius:0;min-height:100%;padding:12px 10px}.ml-g3{grid-template-columns:1fr}.ml-btns.three{grid-template-columns:1fr}.ml-btns .ml-b{flex:1 1 100%}}';
  document.head.appendChild(st);

  /* הפעלה אחרי שהאפליקציה נטענה */
  var tries = 0;
  (function wait(){
    tries++;
    var ready = false; try { ready = isAdmin() && typeof cloudReady !== "undefined" && cloudReady; } catch (e) {}   // eslint-disable-line no-undef
    if (ready) { hook(); probe(); return; }
    if (tries < 120) setTimeout(wait, 1000);
  })();
  setInterval(function(){ if (isAdmin() && document.visibilityState === "visible" && Date.now() - loadedAt > 120000) load(); }, 30000);
  document.addEventListener("visibilitychange", function(){ if (isAdmin() && document.visibilityState === "visible" && Date.now() - loadedAt > 20000) load(); });
})();
