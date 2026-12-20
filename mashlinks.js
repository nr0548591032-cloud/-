/* ======================================================================
   בדיקת התורנויות אצל המשגיח (דצמבר 2026) – למנהל בלבד
   - למשגיח יש קישור קבוע אחד (mash.html#קוד). הוא רואה רק את התורנים:
     "יומן" – רישום במשך הפעימה (לא הגיע / עשה יפה), ו"בדיקת הפעימה" – בוצע / לעכב חלק / לעכב הכול לכל תורנות בנפרד.
   - mashLinks/{קוד}: עותק של התורנים + הסימונים והיומן. mashPub/{קוד אחר}: רק מצב הסימון (בלי סיבות) – לקישור של המנהל.
   - כל סימון נכנס מיד לכרטסת: row.mash (הסימון) ו-row.holds (העיכוב). הסכום והתעריפים לא משתנים;
     החלק המעוכב פשוט לא נכלל בהעברה (staffPayable) עד ש"משחררים". רק נפתלי משחרר.
   - תשלומים חד-פעמיים מופיעים אצל המשגיח כל אחד בשורה נפרדת (מפתח o1...).
   - "טיפול בתשלום" (לכל עובד): עיכוב מהצד של נפתלי, ערבון (dep – נשאר מעוכב אצל נפתלי, רק הוא והמשגיח רואים), לא לשלם (void).
     ערבון / אי-תשלום "סוגרים" קודם את בקשת העיכוב של המשגיח, כדי שאותו כסף לא יירד פעמיים.
   - שיחה: chat – הודעות של שני הצדדים, לפי שם התורן. adm – מה שנפתלי החליט, לתצוגה אצל המשגיח.
   - עדכון חי: כל שינוי בפעימה (תורן חדש, סכום) נכנס לבד לקישור של המשגיח ולקישור הפתוח של המנהל (mlAutoSync).
   ====================================================================== */
(function(){
  "use strict";
  if (window.mhOpen) return;
  /* eslint-disable no-undef */
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var isAdmin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };
  var ready = function(){ try { return isAdmin() && cloudReady === true && !anyLoadFailed(); } catch (e) { return false; } };
  var money = function(n){ try { return fmtMoney(n); } catch (e) { return "₪" + n; } };
  var r2 = function(n){ return Math.round((Number(n) || 0) * 100) / 100; };
  var COL = "mashLinks", PUB = "mashPub";
  var OK = false, LINK = null, unsub = null, CUR = -1, VIEW = "", PD = {}, busy = false, DR = { name: "", phone: "", toran: {} }, REL = {}, dirtyT = null, syncing = false;
  var WHY = ["התורנות לא הושלמה", "שיקול חינוכי", "אסביר בעל פה"];
  function rnd(n){ var a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", s = "", b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
  function canon(x){ if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]"; if (x && typeof x === "object") return "{" + Object.keys(x).sort().filter(function(k){ return x[k] !== undefined; }).map(function(k){ return k + ":" + canon(x[k]); }).join(",") + "}"; return JSON.stringify(x === undefined ? null : x); }
  function urlOf(){ return location.origin + "/mash.html#" + LINK._id; }
  function inst(idx){ return (data.installments || [])[idx] || []; }
  function rows(idx){ return inst(idx).filter(function(r){ return r && String(r.name || "").trim() && !r.heldFrom; }); }
  function label(idx){ var rg = ""; try { rg = instRangeLabel(idx); } catch (e) {} return "פעימה " + (idx + 1) + (rg ? " · " + rg : ""); }
  function toast(t, ms){ try { jobToast(t, ms); } catch (e) { try { showToast(t); } catch (x) {} } }
  function dtTxt(ms){ if (!ms) return ""; var d = new Date(ms); return d.toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric" }) + " · " + d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }); }
  function today(){ var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function dTxt(iso){ var p = String(iso || "").split("-"); return p.length === 3 ? Number(p[2]) + "." + Number(p[1]) + "." + p[0] : ""; }
  function due(h){ return !!h.until && h.until <= today(); }
  function cfg(){ return (LINK && LINK.cfg) || DR; }
  function isToran(name){ var t = (cfg().toran || {})[staffRoleKey(name)]; return t === undefined ? /תורן|תורנ/.test(String(name || "")) : !!t; }
  function belongs(l, idx){ return !!l && l.inst === idx && (l.workers || []).some(function(w){ return rows(idx).some(function(r){ return r.id === w.id && String(r.name).trim() === w.name; }); }); }
  function rowOf(idx, w){ return inst(idx).find(function(r){ return r && r.id === w.id && String(r.name || "").trim() === w.name; }); }

  /* ---------- עותק התורנים לקישור (רק תפקידי תורנות + יתרות מעוכבות מפעימה קודמת) ---------- */
  function nameKey(n){ return "n_" + staffRoleKey(n); }
  function opDate(d){ try { return d ? payDateLabel(d) : ""; } catch (e) { return ""; } }
  /* תורן = יש לו תפקיד שמסומן כתורנות. מי שאין לו תפקיד בכלל – רק אם סימנת אותו בשמו ב"מי תורן" */
  function rowToran(r){ var L = staffKeyedLines(r).filter(function(l){ return l.r; }); return L.length ? L.some(function(l){ return isToran(l.t); }) : !!(cfg().toran || {})[nameKey(r.name)]; }
  function build(idx){
    var same = belongs(LINK, idx), dec = same ? LINK.dec || {} : {};
    return rows(idx).map(function(r){
      var one = rowToran(r);
      var L = staffKeyedLines(r).filter(function(l){ return l.op || (l.one ? one : isToran(l.t)); });
      var pos = L.some(function(l){ return l.a > 0; });
      return { id: r.id, name: String(r.name).trim(), ini: staffInitials(r.name), roles: L.filter(function(l){ return !pos || l.a > 0 || (dec["w" + r.id + "_" + l.k] || {}).d; }).map(function(l){
        var c = ""; if (l.one) { var dt = opDate(l.one.date); c = "תשלום חד-פעמי" + (dt ? " · " + dt : ""); }
        else if (l.r) { var m = roleMonthCount(l.r); c = roleRaises(l.r).length ? m + " חודשים" : (m === 1 ? money(parseFloat(l.r.monthly) || 0) + " לחודש" : m + " חודשים × " + money(parseFloat(l.r.monthly) || 0)); }
        return { k: l.k, t: l.t, c: c, a: r2(l.a) };
      }) };
    }).filter(function(w){ return w.roles.length; });
  }
  /* שומר לכל תשלום חד-פעמי את המזהה שלו, כדי ששינוי התיאור או הסכום לא יאבד את הסימון של המשגיח */
  function fixPids(idx){ var ch = false; rows(idx).forEach(function(r){ staffOnePids(r).forEach(function(x){ if (!x.p.pid) { x.p.pid = x.id; ch = true; } }); }); return ch; }

  /* ---------- מה המשגיח רואה מההחלטות של נפתלי ---------- */
  function isAct(h){ return String(h.id).indexOf("a_") === 0; }
  function admOf(idx){
    var A = [], D = [];
    rows(idx).forEach(function(r){ if (!(LINK.workers || []).some(function(w){ return w.id === r.id; })) return;
      staffHolds(r).forEach(function(h){ if (!isAct(h)) return;
        var st = h.status === "void" ? "void" : h.status === "open" || h.status === "moved" ? (h.dep ? "dep" : "open") : "free";
        A.push({ w: r.id, st: st, t: h.key ? h.role || "" : "", a: r2(staffHoldAmt(r, h)), why: h.sm ? h.why || "" : "", until: st === "open" ? h.until || "" : "", at: h.at || 0 }); }); });
    (data.installments || []).forEach(function(a, i){ (a || []).forEach(function(r){ staffHolds(r).forEach(function(h){ if (!h.dep) return;
      D.push({ n: String(r.name || "").trim(), p: i + 1, a: r2(staffHoldAmt(r, h)), why: h.sm ? h.why || "" : "", at: h.at || 0, back: h.status === "open" ? 0 : h.freedAt || 1 }); }); }); });
    return { acts: A, deps: D };
  }
  function keysOf(W){ var o = []; (W || []).forEach(function(w){ w.roles.forEach(function(x){ o.push("w" + w.id + "_" + x.k); }); }); return o; }
  function cnt(l){ var K = keysOf(l.workers), n = 0, h = 0; K.forEach(function(k){ var d = ((l.dec || {})[k] || {}).d; if (d) n++; if (d === "part" || d === "all") h++; }); return { n: n, all: K.length, held: h }; }

  /* ---------- סימוני המשגיח → כרטסת. חוזר על עצמו בלי נזק: סימון שכבר נקלט (אותו זמן) לא נוגע בכלום ---------- */
  function apply(l){
    if (!l || !l.dec || !ready() || l.status === "log") return false;
    var ch = false, late = [];
    (l.workers || []).forEach(function(w){
      var row = rowOf(l.inst, w); if (!row) return;
      w.roles.forEach(function(x){
        var m = l.dec["w" + w.id + "_" + x.k]; if (!m || !m.at) return;
        var M = row.mash && typeof row.mash === "object" ? row.mash : {};
        if (M[x.k] && M[x.k].at >= m.at) return;
        var hold = m.d === "part" || m.d === "all";
        row.mash = M;
        M[x.k] = { d: m.d, at: m.at, role: x.t };
        ch = true;
        var H = Array.isArray(row.holds) ? row.holds : [], id = "h_" + x.k, h = H.find(function(y){ return y && y.id === id; });
        if (hold) {
          if (h && (h.status === "split" || h.status === "moved" || (h.status === "done" && h.cut))) { late.push(w.name); return; }
          if (isStaffFrozen(row) && !(h && h.status === "open" && h.cut)) { M[x.k].late = true; late.push(w.name); return; }
          if (!h) { h = { id: id, key: x.k }; H.push(h); row.holds = H; }
          h.role = x.t; h.status = "open"; h.why = String(m.why || "").slice(0, 200); h.note = String(m.note || "").slice(0, 1000); h.until = /^\d{4}-\d\d-\d\d$/.test(m.until || "") ? m.until : ""; h.at = m.at;
          if (!h.cut) {
            var mine = H.reduce(function(s, y){ if (!y || y === h || !isAct(y) || (y.status !== "open" && y.status !== "void")) return s; return s + (y.key === x.k ? staffHoldAmt(row, y) : y.key ? 0 : (y.took || []).reduce(function(q, t){ return q + (t.id === id ? t.t : 0); }, 0)); }, 0);
            h.all = m.d === "all" && !mine; h.amt = Math.max(0, r2(Math.min(m.d === "all" ? x.a : r2(m.amt), x.a - mine))); if (mine && !(h.amt > 0)) h.status = "done";
          }
          delete h.freedAt; delete h.freedBy; delete h.askFree;
        } else if (h && h.status === "open") {
          if (h.cut) { h.askFree = m.at; }                       /* שאר הסכום כבר שולם – השחרור (שורת יתרה) רק בלחיצה שלך */
          else { h.status = "freed"; h.freedAt = Date.now(); h.freedBy = "mash"; }
        }
      });
    });
    if (ch) saveInstallments();
    if (late.length) toast("המשגיח ביקש לעכב את " + late.join(", ") + " אחרי שהתשלום כבר סומן כשולם", 7000);
    return ch;
  }

  /* ---------- האזנה חיה לקישור ---------- */
  async function probe(){
    if (!isAdmin()) return;
    try {
      var ref = db.collection(COL).doc("_probe");
      var s = await ref.get(); if (!s.exists) await ref.set({ kind: "probe", active: true });
      var r = await fetch("https://firestore.googleapis.com/v1/projects/naftali-menael/databases/(default)/documents/" + COL + "/_probe?key=" + encodeURIComponent(firebase.app().options.apiKey));
      OK = r.ok;
    } catch (e) { OK = false; }
    window.MASH_LINKS_OK = OK;
    listen();
  }
  function listen(){
    if (unsub || !isAdmin()) return;
    unsub = db.collection(COL).where("kind", "==", "mash").onSnapshot(function(q){
      var best = null;
      q.forEach(function(d){ var v = d.data() || {}; v._id = d.id; if (v.active === true && (!best || (v.createdAt || 0) > (best.createdAt || 0))) best = v; });
      LINK = best;
      if (LINK && apply(LINK)) { rerender(); }
      refreshUi();
      dirty(1500);
    }, function(e){ console.warn("mashLinks:", e); unsub = null; setTimeout(listen, 60000); });
  }
  function rerender(){
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { try { cmRerenderSoon(); } catch (e) {} return; }
    try { withScrollPreserved(function(){ renderStaff(); renderPayment(); }); } catch (e) { console.error(e); }
    try { if (document.getElementById("tab-accountant").classList.contains("active")) withScrollPreserved(function(){ renderAccountantReport(); }); } catch (e) {}
  }
  function refreshUi(){
    try { renderStaffClose(); } catch (e) {}
    try { document.querySelectorAll("[data-mh-row]").forEach(function(b){ var n = unread(b.getAttribute("data-mh-nm")); b.classList.toggle("mh-new", n > 0); }); } catch (e) {}
    try { var ov = document.getElementById("mrOverlay"), t = document.activeElement; if (ov && ov.style.display === "flex" && !(t && t.tagName === "TEXTAREA")) mrRender(); } catch (e) {}
    var a = document.activeElement, box = document.getElementById("mhBox");
    if (CUR >= 0 && !busy && !(a && box && box.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox")) render();
  }

  /* ---------- עדכון חי לקישורים: מחכה שתסיים לערוך (הכרטסת סגורה), ואז מעדכן לבד ---------- */
  function dirty(ms){ clearTimeout(dirtyT); dirtyT = setTimeout(syncAll, ms || 4000); }
  window.mhDirty = function(){ dirty(4000); };
  async function syncAll(){
    if (!ready()) return;
    var editing = false; try { editing = scDrawerId !== null; } catch (e) {}
    if (editing || syncing || busy) { dirty(3000); return; }
    syncing = true;
    try {
      if (OK && LINK && belongs(LINK, LINK.inst)) {
        if (fixPids(LINK.inst)) saveInstallments();
        var W = build(LINK.inst), AD = admOf(LINK.inst);
        if (canon(AD) !== canon(LINK.adm || { acts: [], deps: [] })) { await db.collection(COL).doc(LINK._id).update({ adm: AD }); LINK.adm = AD; }
        if (W.length && canon(W) !== canon(LINK.workers || [])) {
          var up = { workers: W, label: label(LINK.inst), updatedAt: Date.now() };
          await db.collection(COL).doc(LINK._id).update(up); Object.assign(LINK, up);
        }
      }
      if (typeof window.mlAutoSync === "function") await window.mlAutoSync();
    } catch (e) { console.warn("עדכון חי של הקישורים נכשל – ינסה שוב בשינוי הבא", e); }
    syncing = false;
  }
  /* מה המנהל מקבל: אילו תורנויות נבדקות, מה כבר שוחרר, וסיבה – רק אם סימנת "להראות למנהל" */
  window.mhForMgr = function(idx){
    if (!LINK || LINK.status === "log" || !LINK.pub || !belongs(LINK, idx)) return null;
    var o = { pub: LINK.pub, keys: {}, free: {}, why: {} };
    (LINK.workers || []).forEach(function(w){
      o.keys["w" + w.id] = w.roles.map(function(x){ return { k: x.k, t: x.t, a: x.a }; });
      var row = rowOf(idx, w); if (!row) return;
      staffHolds(row).forEach(function(h){
        if (isAct(h)) return;
        var k = "w" + w.id + "_" + h.key;
        if (h.status !== "open" && h.status !== "moved" && h.status !== "done" && h.freedBy !== "mash") o.free[k] = h.at || 1;
        if (h.status === "open" && h.share) o.why[k] = [h.why, h.note].filter(Boolean).join(" – ").slice(0, 600);
      });
    });
    return o;
  };

  /* ---------- מעוכבים: שחרור, ביטול שחרור, מועד, העברה לפעימה הבאה ---------- */
  function find(i, id, hid){ var row = inst(i).find(function(r){ return r && r.id === id; }); return row ? { row: row, h: staffHolds(row).find(function(h){ return h.id === hid; }) } : {}; }
  function after(){ saveInstallments(); rerender(); refreshUi(); }
  function release(i, id, hid){
    var f = find(i, id, hid), row = f.row, h = f.h; if (!h || h.status !== "open") return;
    var amt = staffHoldAmt(row, h);
    if (isStaffFrozen(row) && h.cut) {
      var nr = { id: nextId() + 4000, name: row.name, role: "יתרה ששוחררה: " + (h.role || "תורנות"), monthly: 0, daily: 0, missing: 0, months: 0, link: "", notes: "", approved: true, heldFrom: h.id, heldRow: row.id,
        onePayments: [{ desc: "יתרה ששוחררה: " + (h.role || "תורנות"), amount: amt, date: "" }] };
      if (row.periodClosed) nr.periodClosed = row.periodClosed;
      inst(i).push(nr);
      h.status = "split"; h.splitRow = nr.id;
      toast(money(amt) + " של " + row.name + " מוכן לשליחה למנהל החשבונות כתשלום נפרד", 5000);
    } else {
      h.status = "freed";
      toast(row.sentAt ? money(amt) + " שוחררו. התשלום כבר נשלח למנהל החשבונות, והסכום אצלו מתעדכן. כדאי להודיע לו." : money(amt) + " של " + row.name + " שוחררו לתשלום", row.sentAt ? 7000 : 3500);
    }
    h.freedAt = Date.now(); h.freedBy = "admin"; delete h.askFree;
    REL[i + "|" + id + "|" + hid] = amt;
    after();
  }
  function unrelease(i, id, hid){
    var f = find(i, id, hid), row = f.row, h = f.h; if (!h) return;
    if (h.status === "split") {
      var nr = inst(i).find(function(r){ return r && r.id === h.splitRow; });
      if (nr && (nr.paid || nr.sentAt)) { toast("היתרה כבר נשלחה או שולמה – אי אפשר לבטל את השחרור", 5000); return; }
      if (nr) inst(i).splice(inst(i).indexOf(nr), 1);
      delete h.splitRow; h.cut = true;
    } else if (h.status === "freed") {
      if (isStaffFrozen(row)) { toast("התשלום כבר סומן כשולם – אי אפשר לבטל את השחרור", 5000); return; }
    } else return;
    h.status = "open"; delete h.freedAt; delete h.freedBy;
    delete REL[i + "|" + id + "|" + hid];
    after();
  }
  /* מה שלא שוחרר עד סגירת הפעימה: שורה נפרדת בפעימה הבאה, ועדיין מעוכב. הסכום יוצא מהפעימה הזו כדי שלא ייספר פעמיים */
  window.mhCarry = function(idx){
    var nx = idx + 1, n = 0; if (!(data.installments || [])[nx]) return 0;
    rows(idx).concat(inst(idx).filter(function(r){ return r && r.heldFrom; })).forEach(function(row){
      staffHolds(row).filter(function(h){ return h.status === "open" && !h.dep; }).forEach(function(h){
        var amt = r2(staffHoldAmt(row, h)); if (!(amt > 0)) return;
        var hid = "p" + idx + "w" + row.id + String(isAct(h) ? h.id : h.key).replace(/[^A-Za-z0-9]/g, ""), nm = String(row.name || "").trim();
        var t = rows(nx).find(function(r){ return String(r.name).trim() === nm && !isStaffFrozen(r); });
        if (!t) { t = { id: nextId() + 4000, name: row.name, role: "", monthly: 0, daily: 0, missing: 0, months: 0, link: "", notes: "", approved: false }; inst(nx).push(t); }
        if ((t.onePayments || []).some(function(p){ return p && p.holdId === hid; })) return;
        var role = String(h.role || "תורנות").replace(/^יתרה מעוכבת מפעימה \d+: /, ""), desc = "יתרה מעוכבת מפעימה " + (idx + 1) + ": " + role;
        t.onePayments = (t.onePayments || []).concat([{ desc: desc, amount: amt, date: "", holdId: hid }]);
        t.holds = staffHolds(t).concat([{ id: "h_op" + hid, key: "op" + hid, role: desc, all: true, amt: amt, why: h.why || "", note: h.note || "", until: h.until || "", at: h.at || Date.now(), status: "open", from: idx }]);
        h.amt = amt; h.status = "moved"; h.movedTo = nx; n++;
      });
    });
    return n;
  };
  function heldList(){
    var L = [];
    (data.installments || []).forEach(function(a, i){ (a || []).forEach(function(r){ staffHolds(r).forEach(function(h){
      var key = i + "|" + r.id + "|" + h.id, rel = REL[key];
      if (h.status === "open") L.push({ i: i, r: r, h: h, key: key, amt: staffHoldAmt(r, h), open: true });
      else if (rel !== undefined && (h.status === "freed" || h.status === "split")) L.push({ i: i, r: r, h: h, key: key, amt: rel, open: false });
    }); }); });
    return L.sort(function(a, b){ return (b.open - a.open) || (due(b.h) - due(a.h)) || String(a.h.until || "9").localeCompare(String(b.h.until || "9")); });
  }
  window.mhHeldRender = function(){
    var box = document.getElementById("staffHeld"); if (!box) return;
    if (box.contains(document.activeElement) && document.activeElement.type === "date") return;
    var all = heldList(), L = all.filter(function(x){ return !x.h.dep; }), dp = depHtml(all.filter(function(x){ return x.h.dep; })); if (!L.length) { box.innerHTML = cutsHtml() + dp; return; }
    var sum = L.filter(function(x){ return x.open; }).reduce(function(s, x){ return s + x.amt; }, 0);
    box.innerHTML = '<div class="mh-card"><div class="ml-rh"><b class="mh-t">תשלומים מעוכבים</b><b class="mh-sum">' + money(sum) + '</b></div>' + L.map(function(x){
      var h = x.h, d = due(h) && x.open, full = h.all ? "כל התורנות" : "חלק מהתורנות", at = 'data-mh-k="' + esc(x.key) + '"';
      return '<div class="mh-h' + (x.open ? (d ? " due" : "") : " ok") + '"><div class="ml-rh"><span><b>' + esc(x.r.name) + '</b><small>' + esc((h.role || "") + (isAct(h) ? " · עיכוב שלך" : "")) + ' · פעימה ' + (x.i + 1) + '</small></span><span class="mh-am"><b>' + money(x.amt) + '</b><small>' + full + '</small></span></div>' +
        (x.open ? '<div class="mh-s"><span><b>סיבה:</b> ' + esc([h.why, h.note].filter(Boolean).join(" – ") || "לא נכתבה") + '</span><span' + (d ? ' class="bad"' : '') + '><b>עד:</b> ' + esc(h.until ? dTxt(h.until) : isAct(h) ? "שתשחרר" : "המשגיח יודיע") + (d ? " · הגיע המועד" : "") + '</span></div>' +
          (h.askFree ? '<div class="ml-warn sm">המשגיח סימן עכשיו "בוצע". שאר הסכום כבר שולם, ולכן השחרור יצור תשלום נפרד.</div>' : '') +
          '<div class="ml-btns"><button type="button" class="ml-b green" data-mh="free" ' + at + '>לשחרר לתשלום</button><button type="button" class="ml-b" data-mh="row" data-i="' + x.i + '" data-id="' + x.r.id + '">טיפול ותגובה</button><label class="ml-b mh-date">מועד<input type="date" data-mh-until ' + at + ' value="' + esc(h.until || "") + '"></label>' +
          '<label class="mh-ck"><input type="checkbox" data-mh-share ' + at + (h.share ? " checked" : "") + '>להראות את הסיבה למנהל</label></div>'
        : '<div class="ml-rh"><b class="mh-ok">✓ שוחרר לתשלום</b><button type="button" class="ml-lnk" data-mh="unfree" ' + at + '>ביטול השחרור</button></div>') + '</div>';
    }).join("") + '<div class="ml-fine"><span>הסכום בכרטסת לא משתנה. החלק המעוכב לא נכנס להעברה עד שתשחרר. הסיבות לא מופיעות בדוח למנהל החשבונות ובקבצים.</span></div></div>' + cutsHtml() + dp;
  };
  function depHtml(L){
    if (!L.length) return "";
    var sum = L.reduce(function(s, x){ return s + (x.open ? x.amt : 0); }, 0);
    return '<div class="mh-card mh-dep"><div class="ml-rh"><b class="mh-t">ערבונות ששמורים אצלך</b><b class="mh-sum">' + money(sum) + '</b></div>' + L.map(function(x){
      var at = 'data-mh-k="' + esc(x.key) + '"';
      return '<div class="mh-h' + (x.open ? "" : " ok") + '"><div class="ml-rh"><span><b>' + esc(x.r.name) + '</b><small>' + esc(x.h.why || "לא נכתבה סיבה") + ' · פעימה ' + (x.i + 1) + (x.h.at ? " · נרשם " + new Date(x.h.at).toLocaleDateString("he-IL") : "") + '</small></span><b>' + money(x.amt) + '</b></div>' +
        (x.open ? '<div class="ml-btns"><button type="button" class="ml-b green" data-mh="free" ' + at + '>לשחרר לתשלום</button><button type="button" class="ml-b" data-mh="row" data-i="' + x.i + '" data-id="' + x.r.id + '">פרטים ושיחה</button></div>' : '<div class="ml-rh"><b class="mh-ok">✓ שוחרר לתשלום</b><button type="button" class="ml-lnk" data-mh="unfree" ' + at + '>ביטול השחרור</button></div>') + '</div>';
    }).join("") + '<div class="ml-fine"><span>הכסף לא יוצא לתשלום ומחכה עד שתשחרר. רק אתה והמשגיח רואים את הערבונות.</span></div></div>';
  }

  /* ---------- טיפול בתשלום של עובד: עיכוב / ערבון / לא לשלם ---------- */
  var KD = {
    hold: ["לעכב", "הסכום מחכה אצלך עד שתשחרר אותו.", "מעוכב", "לעכב את הסכום"],
    dep: ["ערבון", "הסכום לא יוצא לתשלום ונשמר אצלך כערבון עד שתשחרר. רק אתה והמשגיח רואים.", "ערבון ששמור אצלך", "לשמור כערבון"],
    no: ["הורדה", "הסכום יורד מהתשלום ולא ישולם. הסכום, התאריך, מי ביקש והסיבה נשמרים בכרטסת.", "הורדה", "לרשום הורדה"]
  };
  var WHO = ["המנהל", "המשגיח", "החלטה שלי"];
  function hsum(row, f){ return staffHolds(row).filter(f).reduce(function(s, h){ return s + staffHoldAmt(row, h); }, 0); }
  function reqs(row, key){ return staffHolds(row).filter(function(h){ return h.status === "open" && !isAct(h) && (!key || h.key === key); }); }
  /* כמה אפשר לרשום: ערבון ואי-תשלום יכולים "לקחת" גם ממה שהמשגיח ביקש לעכב. אחרי ששולם – רק ממה שמעוכב */
  function roomOf(row, kind, key){
    var rq = reqs(row, "").reduce(function(s, h){ return s + staffHoldAmt(row, h); }, 0), v;
    if (isStaffFrozen(row)) v = kind === "hold" ? 0 : key ? reqs(row, key).reduce(function(s, h){ return s + staffHoldAmt(row, h); }, 0) : rq;
    else {
      v = staffPayable(row) + (kind === "hold" ? 0 : Math.min(rq, staffHeld(row)));
      if (key) { var l = staffKeyedLines(row).find(function(x){ return x.k === key; }); v = Math.min(v, (l ? Math.max(0, l.a) : 0) - hsum(row, function(h){ return h.key === key && (h.status === "open" || h.status === "void" || h.status === "split" || h.status === "moved") && (kind === "hold" || isAct(h) || h.status !== "open"); })); }
    }
    return Math.max(0, r2(v));
  }
  function addAct(row, p){
    var amt = r2(p.amt), room = roomOf(row, p.kind, p.key);
    if (!(amt > 0)) return "צריך למלא סכום";
    if (amt > room + 0.005) return room > 0 ? "אפשר לרשום כאן עד " + money(room) : isStaffFrozen(row) ? "התשלום כבר סומן כשולם" : "לא נשאר סכום פנוי";
    var l = p.key && staffKeyedLines(row).find(function(x){ return x.k === p.key; }), fr = isStaffFrozen(row), took = [], left = amt;
    if (p.kind !== "hold") {
      /* קודם מהבקשה על אותה שורה, ואז מהשאר. בקשה שטופלה כולה נסגרת */
      var Q = reqs(row, p.key);
      Q.forEach(function(h){
        var a = staffHoldAmt(row, h), t = Math.min(a, left); if (a > 0 && !(t > 0)) return;
        took.push({ id: h.id, t: r2(t), all: !!h.all, amt: r2(h.amt) }); left = r2(left - t);
        h.amt = r2(a - t); h.all = false; if (!(h.amt > 0.005)) { h.amt = 0; h.status = "done"; }
      });
      /* שורה מסוימת בלי בקשה משלה, והסכום הפנוי לא מספיק: הבקשות האחרות מצטמצמות */
      if (left > 0.005 && !fr) { var over = r2(left - staffPayable(row)); if (over > 0.005) reqs(row, "").forEach(function(h){ if (over <= 0.005) return; var a = staffHoldAmt(row, h), t = Math.min(a, over); if (!(t > 0)) return; took.push({ id: h.id, t: r2(t), all: !!h.all, amt: r2(h.amt) }); over = r2(over - t); h.amt = r2(a - t); h.all = false; if (!(h.amt > 0.005)) { h.amt = 0; h.status = "done"; } }); }
    }
    var h = { id: "a_" + Date.now().toString(36) + rnd(4), key: p.key || "", role: l ? l.t : "חלק מהתשלום", all: false, amt: amt, why: String(p.why || "").trim().slice(0, 300), note: "", sm: !!p.sm, until: p.kind === "hold" ? p.until || "" : "", at: Date.now(), status: p.kind === "no" ? "void" : "open" };
    if (p.kind === "dep") h.dep = true;
    if (p.kind === "no" && p.who) h.who = p.who;
    if (fr) h.cut = true;
    if (took.length) h.took = took;
    row.holds = staffHolds(row).concat([h]);
    return "";
  }
  function undoAct(row, id){
    var h = staffHolds(row).find(function(x){ return x.id === id; }); if (!h || !isAct(h) || (h.status !== "open" && h.status !== "void")) return "";
    if (isStaffFrozen(row) && !(h.took || []).length) return "התשלום כבר סומן כשולם – אפשר רק לשחרר לתשלום נפרד";
    if (isStaffFrozen(row) && !h.cut) return "התשלום כבר סומן כשולם – אי אפשר לבטל";
    (h.took || []).forEach(function(t){
      var q = staffHolds(row).find(function(x){ return x.id === t.id; }); if (!q || (q.status !== "done" && q.status !== "open")) return;
      var full = q.status === "done" || r2(q.amt) === 0;
      q.status = "open"; q.amt = r2((Number(q.amt) || 0) + t.t); if (t.t === 0 || (full && t.all)) { q.amt = t.amt; q.all = t.all; }
      if (h.cut) q.cut = true;
    });
    row.holds = staffHolds(row).filter(function(x){ return x !== h; });
    return "";
  }

  /* ---------- שיחה עם המשגיח ---------- */
  function chatKey(n){ return staffRoleKey(n); }
  function msgsOf(name){
    var L = [], nm = String(name || "").trim(); if (!LINK) return L;
    Object.keys(LINK.chat || {}).forEach(function(id){ var m = LINK.chat[id]; if (m && m.w === nm) L.push({ me: m.me === "a", t: m.t, at: m.at || 0 }); });
    (LINK.workers || []).forEach(function(w){ if (w.name === nm) w.roles.forEach(function(x){ var m = (LINK.dec || {})["w" + w.id + "_" + x.k]; if (m && m.note) L.push({ me: false, t: m.note, at: m.at || 0, on: x.t }); }); });
    return L.sort(function(a, b){ return a.at - b.at; });
  }
  function unread(name){ var s = ((LINK && LINK.cseen) || {})[chatKey(name)] || 0, nm = String(name || "").trim(), n = 0; Object.keys((LINK && LINK.chat) || {}).forEach(function(id){ var m = LINK.chat[id]; if (m && m.me === "m" && m.w === nm && m.at > s) n++; }); return n; }
  function markSeen(name){ if (!LINK || !unread(name)) return; var u = {}, k = chatKey(name); u["cseen." + k] = Date.now(); LINK.cseen = Object.assign({}, LINK.cseen); LINK.cseen[k] = u["cseen." + k]; db.collection(COL).doc(LINK._id).update(u).catch(function(e){ console.warn(e); }); }
  function sendMsg(row){
    var t = String(PD.rep || "").trim(); if (!t || !LINK || PD.sending) return; if (t.length > 1000) { toast("ההודעה ארוכה מדי"); return; }
    var id = "c" + rnd(14), m = { w: String(row.name).trim(), me: "a", t: t, at: Date.now() }, u = { chatLast: id }; u["chat." + id] = m; PD.sending = true;
    db.collection(COL).doc(LINK._id).update(u).then(function(){ PD.sending = false; LINK.chat = Object.assign({}, LINK.chat); LINK.chat[id] = m; if (PD.rep && PD.rep.trim() === t) PD.rep = ""; PD.sent = true; render(); toast("התגובה מופיעה אצל המשגיח בקישור"); })
      .catch(function(e){ console.error(e); PD.sending = false; toast("התגובה לא נשלחה – בדוק אינטרנט ונסה שוב", 5000); });
  }
  function rowBy(id){ return rows(CUR).find(function(r){ return String(r.id) === String(id); }); }
  function openRow(i, id, kind){ if (CUR < 0) window.mhOpen(i); CUR = i; VIEW = "w:" + id; PD = { kind: kind || "no", who: "", key: "", amt: "", why: "", sm: true, until: "", rep: "", err: "" }; render(); var m = document.getElementById("mhModal"); if (m) m.scrollTop = 0; var r = rowBy(id); if (r) markSeen(r.name); }
  function rowHtml(row){
    var L = staffKeyedLines(row).filter(function(l){ return l.a > 0; }), P = PD, nm = String(row.name).trim(), inL = !!LINK && (belongs(LINK, CUR) && LINK.workers.some(function(w){ return w.id === row.id; }) || msgsOf(nm).length > 0), M = inL ? msgsOf(nm) : [];
    var h = '<div class="ml-sec"><div class="ml-rh"><button type="button" class="ml-lnk" data-mh="back">‹ לכל הרשימה</button></div><div class="ml-rh mh-big"><b>' + esc(nm) + '</b><b>' + money(staffFullTotal(row)) + '</b></div>' +
      L.map(function(l){ var d = (row.mash || {})[l.k]; return '<div class="ml-rh mh-r mh-ln"><span>' + esc(l.t) + (l.one ? '<small>תשלום חד-פעמי' + (l.one.date ? " · " + esc(opDate(l.one.date)) : "") + '</small>' : '') + '</span><span>' + (d ? '<span class="ml-chip ' + (d.d === "ok" ? "ok" : "q") + '">' + (d.d === "ok" ? "המשגיח: בוצע" : "המשגיח: לעכב") + '</span> ' : '') + '<b>' + money(l.a) + '</b></span></div>'; }).join("") + '</div>';
    if (inL) h += '<div class="ml-sec"><div class="ml-t">שיחה עם המשגיח</div>' + (M.length ? '<div class="mh-chat">' + M.map(function(m){ return '<div class="' + (m.me ? "me" : "") + '"><small>' + (m.me ? "אני" : "המשגיח") + (m.on ? " · " + esc(m.on) : "") + (m.at ? " · " + esc(dtTxt(m.at)) : "") + '</small>' + esc(m.t) + '</div>'; }).join("") + '</div>' : '<div class="ml-s">עוד לא כתבתם על התורן הזה.</div>') +
      '<label class="mh-fl">התגובה שלך<textarea id="mhRep" data-mh-pd="rep" rows="2" maxlength="1000">' + esc(P.rep) + '</textarea></label><div class="ml-btns"><button type="button" class="ml-b dark" data-mh="say">שליחת תגובה</button>' + (P.sent ? '<button type="button" class="ml-b" data-mh="tell">להודיע לו בוואטסאפ</button>' : '') + '</div><div class="ml-s">התגובה מופיעה אצלו בקישור הקבוע. המנהל לא רואה את השיחה.</div></div>';
    var K = P.kind, room = roomOf(row, K, P.key), chip = function(on, attr, t){ return '<button type="button" class="ml-b' + (on ? " dark" : "") + '" aria-pressed="' + on + '" ' + attr + '>' + esc(t) + '</button>'; };
    h += '<div class="ml-sec"><div class="ml-t">מה עושים עם התשלום</div><div class="ml-btns three mh-3">' + ["no", "hold", "dep"].map(function(k){ return chip(K === k, 'data-mh="kind" data-v="' + k + '"', KD[k][0]); }).join("") + '</div><div class="ml-s">' + KD[K][1] + '</div>' +
      '<div class="mh-fl">על מה</div><div class="ml-btns">' + chip(!P.key && !P.all, 'data-mh="scope" data-v=""', "חלק מהסכום") + chip(!!P.all, 'data-mh="scope" data-v="*"', "כל התשלום") + (L.length > 1 ? L.map(function(l){ return chip(P.key === l.k, 'data-mh="scope" data-v="' + esc(l.k) + '"', l.t); }).join("") : "") + '</div>' +
      '<div class="ml-g3 mh-g2"><label>סכום בש״ח<input id="mhAmt" data-mh-pd="amt" inputmode="decimal" value="' + esc(P.amt) + '" autocomplete="off"></label><label>סיבה<input id="mhWhy" data-mh-pd="why" maxlength="300" value="' + esc(P.why) + '" autocomplete="off"></label>' + (K === "hold" ? '<label>תזכורת בתאריך (לא חובה)<input type="date" id="mhUn" data-mh-pd="until" value="' + esc(P.until) + '"></label>' : '') + '</div>' +
      (K === "no" ? '<div class="mh-fl">מי ביקש (לא חובה)</div><div class="ml-btns">' + WHO.map(function(t){ return chip(P.who === t, 'data-mh="by" data-v="' + t + '"', t); }).join("") + '</div>' : '') +
      '<div class="ml-s">אפשר לרשום כאן עד ' + money(room) + '</div>' + (inL || K === "dep" ? '<label class="mh-ck"><input type="checkbox" data-mh-pd="sm"' + (P.sm ? " checked" : "") + '>להראות את הסיבה למשגיח</label>' : '') +
      (P.err ? '<div class="ml-warn sm" role="alert">' + esc(P.err) + '</div>' : '') + '<div class="ml-btns"><button type="button" class="ml-b green" data-mh="doact">' + KD[K][3] + '</button></div></div>';
    var rq = reqs(row, "").filter(function(x){ return staffHoldAmt(row, x) > 0; }), A = staffHolds(row).filter(function(x){ return isAct(x) && (x.status === "open" || x.status === "void"); }), mv = hsum(row, function(x){ return x.status === "split" || x.status === "moved"; });
    h += '<div class="ml-sec"><div class="ml-t">כמה יוצא בפועל</div><div class="ml-rh"><span>הסכום בכרטסת</span><b>' + money(staffFullTotal(row)) + '</b></div>' +
      rq.map(function(x){ return '<div class="ml-rh mh-ln"><span><b>מעוכב לבקשת המשגיח</b><small>' + esc([x.role, x.why].filter(Boolean).join(" · ")) + '</small></span><span><b>' + money(staffHoldAmt(row, x)) + '</b> <button type="button" class="ml-lnk" data-mh="free" data-mh-k="' + esc(CUR + "|" + row.id + "|" + x.id) + '">שחרור</button></span></div>'; }).join("") +
      A.map(function(x){ var k = x.status === "void" ? "no" : x.dep ? "dep" : "hold"; return '<div class="ml-rh mh-ln"><span><b class="mh-k-' + k + '">' + KD[k][2] + '</b><small>' + esc([x.key ? x.role : "", x.who ? "ביקש: " + x.who : "", x.why || "לא נכתבה סיבה", new Date(x.at).toLocaleDateString("he-IL"), x.sm ? "" : "הסיבה מוסתרת מהמשגיח"].filter(Boolean).join(" · ")) + '</small></span><span><b>' + money(staffHoldAmt(row, x)) + '</b> ' + (k === "hold" ? '<button type="button" class="ml-lnk" data-mh="todep" data-v="' + esc(x.id) + '">להפוך לערבון</button> ' : '') + (k !== "no" ? '<button type="button" class="ml-lnk" data-mh="free" data-mh-k="' + esc(CUR + "|" + row.id + "|" + x.id) + '">שחרור</button> ' : '') + '<button type="button" class="ml-lnk" data-mh="unact" data-v="' + esc(x.id) + '">ביטול</button></span></div>'; }).join("") +
      (mv > 0 ? '<div class="ml-rh mh-ln"><span>עבר לשורה אחרת</span><b>' + money(mv) + '</b></div>' : '') +
      '<div class="ml-rh mh-big mh-ln"><b>' + (isStaffFrozen(row) ? "שולם" : "להעברה עכשיו") + '</b><b class="mh-ok">' + money(staffPayable(row)) + '</b></div>' + (row.sentAt && !isStaffFrozen(row) ? '<div class="ml-warn sm">התשלום כבר נשלח למנהל החשבונות. שינוי כאן מעדכן את הסכום אצלו, וכדאי להודיע לו.</div>' : '') + '</div>';
    return h;
  }
  function cutTxt(x){ return [x.on, x.by ? "ביקש: " + x.by : "", x.why || "לא נכתבה סיבה", x.at ? new Date(x.at).toLocaleDateString("he-IL") : ""].filter(Boolean).join(" · "); }
  /* בתוך הכרטסת: ההורדות שנרשמו, וכפתור לרישום הורדה */
  window.mhCutsHtml = function(row){
    if (!isAdmin() || !String(row.name || "").trim()) return "";
    var L = staffCuts(row), add = '<button type="button" class="sc-link-btn" data-mh="row" data-kind="no" data-id="' + row.id + '">+ רישום הורדה</button>';
    return '<div class="sc-section"><div class="sc-section-title"><span>הורדות מהתשלום</span>' + (L.length ? '<b class="mh-k-no">−' + money(staffVoid(row)) + '</b>' : add) + '</div>' +
      L.map(function(x){ return '<div class="ml-rh mh-ln"><span>' + esc(cutTxt(x)) + '</span><b>−' + money(x.amount) + '</b></div>'; }).join("") + (L.length ? '<div style="margin-top:8px">' + add + '</div>' : '') + '</div>';
  };
  /* רשימה מרוכזת בטאב הצוות: כל ההורדות, מכל הפעימות */
  function cutsHtml(){
    var G = [], sum = 0;
    (data.installments || []).forEach(function(a, i){ (a || []).forEach(function(r){ if (r) staffCuts(r).forEach(function(x){ G.push({ i: i, r: r, x: x }); sum += x.amount; }); }); });
    if (!G.length) return "";
    G.sort(function(a, b){ return b.i - a.i || b.x.at - a.x.at; });
    return '<div class="mh-card mh-cuts"><div class="ml-rh"><b class="mh-t">הורדות מהתשלומים</b><b class="mh-sum">' + money(sum) + '</b></div>' + G.map(function(g){
      return '<div class="ml-rh mh-ln"><span><b>' + esc(g.r.name) + '</b><small>פעימה ' + (g.i + 1) + ' · ' + esc(cutTxt(g.x)) + '</small></span><span><b>' + money(g.x.amount) + '</b><button type="button" class="ml-lnk" data-mh="row" data-kind="no" data-i="' + g.i + '" data-id="' + g.r.id + '">פתיחה</button></span></div>';
    }).join("") + '<div class="ml-fine"><span>הסכום המקורי נשאר בכרטסת, וההורדה רשומה בנפרד. למנהל החשבונות מגיע רק הסכום אחרי ההורדה. לביטול: "פתיחה" ואז "ביטול".</span></div></div>';
  }
  window.mhRowBtn = function(row){ if (!isAdmin() || !row || !String(row.name || "").trim()) return ""; var n = unread(row.name); return '<button type="button" class="btn ghost' + (n ? " mh-new" : "") + '" data-mh="row" data-mh-row data-mh-nm="' + esc(row.name) + '" data-id="' + row.id + '">הורדה, עיכוב וערבון</button>'; };
  function pdIn(e){ var el = e.target, k = el.getAttribute && el.getAttribute("data-mh-pd"); if (!k) return; PD[k] = el.type === "checkbox" ? el.checked : el.value; if (k === "amt" && e.type === "input") { PD.all = false; PD.err = ""; } }
  document.addEventListener("input", pdIn); document.addEventListener("change", pdIn);
  function splitKey(k){ var p = String(k).split("|"); return [Number(p[0]), Number(p[1]), p.slice(2).join("|")]; }
  document.addEventListener("click", function(e){
    var b = e.target.closest && e.target.closest("[data-mh]"); if (!b || !isAdmin()) return;
    var a = b.getAttribute("data-mh");
    if (a === "free" || a === "unfree") { var k = splitKey(b.getAttribute("data-mh-k")); (a === "free" ? release : unrelease)(k[0], k[1], k[2]); if (CUR >= 0) render(); return; }
    act(a, b);
  });
  document.addEventListener("change", function(e){
    var el = e.target; if (!el.matches || !isAdmin()) return;
    if (el.matches("[data-mh-until],[data-mh-share]")) {
      var k = splitKey(el.getAttribute("data-mh-k")), f = find(k[0], k[1], k[2]); if (!f.h) return;
      if (el.matches("[data-mh-share]")) { f.h.share = el.checked; saveInstallments(); toast(el.checked ? "הסיבה תופיע אצל המנהל" : "הסיבה מוסתרת מהמנהל"); }
      else { f.h.until = el.value || ""; saveInstallments(); el.blur(); window.mhHeldRender(); toast(el.value ? "תקבל תזכורת ב-" + dTxt(el.value) : "בלי מועד – עד שהמשגיח יודיע"); }
      return;
    }
    if (el.matches("[data-mh-toran]")) { setCfg(function(c){ c.toran = Object.assign({}, c.toran || {}); c.toran[el.getAttribute("data-mh-toran")] = el.checked; }); if (!LINK) render(); return; }
    if (el.matches("[data-mh-cfg]")) { setCfg(function(c){ c[el.getAttribute("data-mh-cfg")] = el.value.trim().slice(0, 80); }); }
  });
  function setCfg(fn){
    var c = JSON.parse(JSON.stringify(cfg())); fn(c);
    if (!LINK) { DR = c; return; }
    LINK.cfg = c;
    db.collection(COL).doc(LINK._id).update({ cfg: c }).then(function(){ dirty(800); }).catch(function(e){ console.error(e); toast("ההגדרה לא נשמרה – בדוק אינטרנט ונסה שוב", 5000); });
  }

  /* ---------- שליחה ---------- */
  function hello(){ var n = cfg().name; return n ? "שלום " + n + "," : "שלום,"; }
  function msg(mode){
    if (mode === "log") return hello() + "\n\nזה הקישור הקבוע שלך ל*יומן התורנים*. במשך הפעימה אפשר לרשום בו בלחיצה מי לא הגיע לתורנות ומי עשה יפה, ולקראת התשלום זה יחכה לך מסודר.\n\n🔗 " + urlOf() + "\n\nתודה רבה,\nנפתלי";
    if (mode === "nudge") { var c = cnt(LINK), left = c.all - c.n; return hello() + "\nתזכורת: נשארו עוד *" + (left === 1 ? "תורנות אחת" : left + " תורנויות") + "* לבדיקה ב" + LINK.label + ". מה שסימנת נשמר:\n🔗 " + urlOf(); }
    return hello() + "\n\nלפני התשלום לתורנים ב*" + LINK.label + "* אשמח שתעבור על התורנויות.\n\nליד כל תורנות מסמנים *בוצע*, *לעכב חלק* או *לעכב הכול*. הסיבה מגיעה רק אליי. אפשר לעבור בכמה פעמים, וכל סימון נשמר.\n\n🔗 " + urlOf() + "\n\nתודה רבה,\nנפתלי";
  }
  function wa(t){ var ph = String(cfg().phone || "").replace(/\D/g, ""); if (ph.indexOf("0") === 0) ph = "972" + ph.slice(1); return "https://wa.me/" + (ph.length >= 11 ? ph : "") + "?text=" + encodeURIComponent(t); }
  function go(win, u){ if (win && !win.closed) { try { win.location.href = u; return; } catch (e) {} } try { openOutLink(u); } catch (e) { window.open(u, "_blank"); } }
  function copy(t){ try { navigator.clipboard.writeText(t).then(function(){ toast("הקישור הועתק"); }, function(){ toast("סמן והעתק את הקישור מהשדה"); }); } catch (e) { toast("סמן והעתק את הקישור מהשדה"); } }
  function pubDec(dec){ var o = {}; Object.keys(dec || {}).forEach(function(k){ var m = dec[k]; if (m && m.d) o[k] = { d: m.d, amt: r2(m.amt), until: m.until || "", at: m.at || 0 }; }); return o; }
  async function start(idx, mode, how){
    if (busy) return;
    var W = build(idx); if (!W.length) { toast("לא סומן אף תפקיד של תורן בפעימה הזו", 4500); return; }
    var win = null; if (how === "wa") { try { win = window.open("about:blank", "_blank"); } catch (e) {} }
    if (fixPids(idx)) saveInstallments();
    busy = true; render();
    try {
      var now = Date.now(), same = belongs(LINK, idx), dec = same ? (LINK.dec || {}) : {}, B = db.batch(), FV = firebase.firestore.FieldValue;
      var pub = same && LINK.pub ? LINK.pub : (mode === "open" ? rnd(24) : "");
      var up = { inst: idx, label: label(idx), workers: W, status: mode, pub: pub, updatedAt: now };
      if (mode === "open") up.sentAt = now;
      if (!LINK) {
        var id = rnd(24), doc = Object.assign({ kind: "mash", v: 1, active: true, from: "נפתלי רוזנברג", fromFirst: "נפתלי", createdAt: now, cfg: DR, dec: {}, log: {} }, up);
        B.set(db.collection(COL).doc(id), doc); doc._id = id; LINK = doc;
      } else {
        if (!same) {
          up.dec = {};
          if (LINK.pub) B.update(db.collection(PUB).doc(LINK.pub), { status: "submitted" });
          /* יומן ארוך במיוחד: הישן עובר לארכיון (רק המנהל רואה), שום רישום לא נמחק */
          if (Object.keys(LINK.log || {}).length > 800) { B.set(db.collection("mashArchive").doc(LINK._id + "_" + now), { log: LINK.log, inst: LINK.inst, label: LINK.label, at: now }); up.log = {}; }
          if (Object.keys(LINK.chat || {}).length > 500) { B.set(db.collection("mashArchive").doc(LINK._id + "_c" + now), { chat: LINK.chat, at: now }); up.chat = {}; }
        }
        B.update(db.collection(COL).doc(LINK._id), Object.assign({ submittedAt: FV.delete() }, up));
        if (up.log) LINK.log = {}; if (up.chat) LINK.chat = {};
        Object.assign(LINK, up, { dec: dec }); delete LINK.submittedAt;
      }
      if (mode === "open") B.set(db.collection(PUB).doc(pub), { kind: "mashpub", status: "open", inst: idx, dec: pubDec(dec), at: now });
      await B.commit();
      busy = false; VIEW = "";
      if (how === "wa") go(win, wa(msg(mode))); else copy(urlOf());
      render(); refreshUi(); dirty(500);
    } catch (e) {
      console.error(e); busy = false; if (win) { try { win.close(); } catch (x) {} }
      if (unsub) { unsub(); unsub = null; } LINK = null; listen();
      render(); toast("לא הצלחתי להכין את הקישור. בדוק אינטרנט ונסה שוב. שום נתון לא השתנה.", 6000);
    }
  }
  async function reopen(){
    try { var B = db.batch(); B.update(db.collection(COL).doc(LINK._id), { status: "open", submittedAt: firebase.firestore.FieldValue.delete() }); B.update(db.collection(PUB).doc(LINK.pub), { status: "open" }); await B.commit(); toast("המשגיח יכול להמשיך לסמן באותו קישור"); }
    catch (e) { console.error(e); toast("הפעולה לא הצליחה – נסה שוב", 5000); }
  }
  function replaceLink(){
    openConfirmModal("להחליף את הקישור של המשגיח? הקישור הישן יפסיק לעבוד מיד. הסימונים והיומן עוברים לקישור החדש.", async function(){
      try {
        var id = rnd(24), doc = Object.assign({}, LINK); delete doc._id; doc.createdAt = Date.now();
        var B = db.batch(); B.set(db.collection(COL).doc(id), doc); B.update(db.collection(COL).doc(LINK._id), { active: false }); await B.commit();
        toast("הקישור הוחלף. שלח למשגיח את החדש.", 5000);
      } catch (e) { console.error(e); toast("ההחלפה לא הצליחה – נסה שוב", 5000); }
    }, { icon: "link", yesLabel: "החלפה", noLabel: "ביטול" });
  }
  function act(a, b){
    if (a === "close") { close(); return; }
    if (a === "probe") { probe().then(render); return; }
    if (a === "start") { start(CUR, b.getAttribute("data-mode"), b.getAttribute("data-how")); return; }
    if (a === "row") { var ri = b.getAttribute("data-i"), rid = b.getAttribute("data-id"); if (ri === null) { ri = (data.installments || []).findIndex(function(x){ return (x || []).some(function(r){ return r && String(r.id) === rid; }); }); } if (Number(ri) >= 0) openRow(Number(ri), rid, b.getAttribute("data-kind")); return; }
    if (a === "back") { VIEW = ""; render(); return; }
    if (VIEW.indexOf("w:") === 0) {
      var wr = rowBy(VIEW.slice(2)); if (!wr) return;
      if (a === "kind" || a === "scope") {
        var v = b.getAttribute("data-v"); if (a === "kind") PD.kind = v; else { PD.all = v === "*"; PD.key = v === "*" ? "" : v; }
        if (PD.key || PD.all) PD.amt = String(roomOf(wr, PD.kind, PD.key)); else if (a === "scope") PD.amt = "";
        PD.err = ""; render(); return;
      }
      if (a === "todep") { var th = staffHolds(wr).find(function(x){ return x.id === b.getAttribute("data-v"); }); if (!th || !isAct(th) || th.status !== "open") return; th.dep = true; th.until = ""; after(); render(); toast("נרשם כערבון: " + money(staffHoldAmt(wr, th))); return; }
      if (a === "by") { PD.who = PD.who === b.getAttribute("data-v") ? "" : b.getAttribute("data-v"); render(); return; }
      if (a === "say") { sendMsg(wr); return; }
      if (a === "tell") { var tx = hello() + "\nהשבתי לך בקישור של התורנים:\n🔗 " + urlOf(); try { openOutLink(wa(tx)); } catch (e) { window.open(wa(tx), "_blank"); } return; }
      if (a === "doact" || a === "unact") {
        var er = a === "doact" ? addAct(wr, { kind: PD.kind, key: PD.key, amt: parseFloat(String(PD.amt).replace(/,/g, "")), why: PD.why, sm: PD.sm, until: PD.until, who: PD.who }) : undoAct(wr, b.getAttribute("data-v"));
        if (er) { if (a === "doact") { PD.err = er; render(); } else toast(er, 5000); return; }
        if (a === "doact") { PD.amt = ""; PD.why = ""; PD.key = ""; PD.all = false; PD.until = ""; PD.who = ""; } PD.err = "";
        after(); render(); toast(a === "doact" ? "נרשם. להעברה עכשיו: " + money(staffPayable(wr)) : "בוטל"); return;
      }
    }
    if (a === "who") { VIEW = VIEW === "who" ? "" : "who"; render(); return; }
    if (!LINK) return;
    if (a === "nudge") { try { openOutLink(wa(msg("nudge"))); } catch (e) { window.open(wa(msg("nudge")), "_blank"); } return; }
    if (a === "again") { try { openOutLink(wa(msg(LINK.status === "log" ? "log" : "open"))); } catch (e) { window.open(wa(msg("open")), "_blank"); } return; }
    if (a === "copy") { copy(urlOf()); return; }
    if (a === "page") { window.open(urlOf(), "_blank", "noopener"); return; }
    if (a === "reopen") { reopen(); return; }
    if (a === "replace") { replaceLink(); return; }
    if (a === "held") { close(); var h = document.getElementById("staffHeld"); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  }

  /* ---------- החלון ---------- */
  function modal(){
    var m = document.getElementById("mhModal");
    if (!m) { m = document.createElement("div"); m.id = "mhModal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-label", "בדיקת התורנויות אצל המשגיח"); m.innerHTML = '<div id="mhBox"></div>'; document.body.appendChild(m); m.addEventListener("click", function(e){ if (e.target === m) close(); }); }
    return m;
  }
  function close(){ var m = document.getElementById("mhModal"); if (m) m.style.display = "none"; CUR = -1; VIEW = ""; document.body.style.overflow = ""; }
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && CUR >= 0) { var c = document.getElementById("confirmModal"); if (!(c && c.style.display && c.style.display !== "none")) close(); } });
  window.mhOpen = function(idx){
    if (!isAdmin()) return;
    CUR = typeof idx === "number" ? idx : activeInstallment; VIEW = "";
    modal().style.display = "flex"; document.body.style.overflow = "hidden"; render();
  };
  function whoHtml(){
    var seen = {}, L = [];
    rows(CUR).forEach(function(r){ staffKeyedLines(r).forEach(function(l){ if (l.op || l.one) return; var k = staffRoleKey(l.t); if (!seen[k]) { seen[k] = { k: k, t: l.t, n: 0 }; L.push(seen[k]); } seen[k].n++; }); });
    var NR = rows(CUR).filter(function(r){ var K = staffKeyedLines(r); return K.some(function(l){ return l.one; }) && !K.some(function(l){ return l.r; }); });
    L.sort(function(a, b){ return (isToran(b.t) - isToran(a.t)) || a.t.localeCompare(b.t, "he"); });
    return '<div class="ml-sec"><div class="ml-t">מי תורן</div><div class="ml-s">רק תפקידים מסומנים עוברים למשגיח. מסמנים פעם אחת, וזה נשמר לפעימות הבאות.</div>' +
      L.map(function(x){ return '<label class="ml-ck"><span>' + esc(x.t) + '<small>' + (x.n === 1 ? "עובד אחד" : x.n + " עובדים") + '</small></span><input type="checkbox" data-mh-toran="' + x.k + '"' + (isToran(x.t) ? " checked" : "") + '></label>'; }).join("") +
      (NR.length ? '<div class="ml-s">בלי תפקיד, רק עם תשלום חד-פעמי. סמן את מי שהוא תורן:</div>' + NR.map(function(r){ return '<label class="ml-ck"><span>' + esc(r.name) + '<small>' + money(staffFullTotal(r)) + '</small></span><input type="checkbox" data-mh-toran="' + nameKey(r.name) + '"' + (rowToran(r) ? " checked" : "") + '></label>'; }).join("") : "") + '</div>';
  }
  function contactHtml(){
    var c = cfg();
    return '<div class="ml-sec"><div class="ml-t">למי שולחים</div><div class="ml-g3 mh-g2"><label>שם המשגיח<input data-mh-cfg="name" value="' + esc(c.name) + '" placeholder="לפתיחת ההודעה" autocomplete="off"></label><label>טלפון לוואטסאפ<input data-mh-cfg="phone" value="' + esc(c.phone) + '" inputmode="tel" autocomplete="off"></label></div></div>';
  }
  function logOf(i, w, k){ var L = []; Object.keys((LINK && LINK.log) || {}).forEach(function(id){ var x = LINK.log[id]; if (x && x.i === i && x.w === w.name && (!k || !x.k || x.k === k)) L.push(x); }); return L.sort(function(a, b){ return String(b.d).localeCompare(String(a.d)); }); }
  var LT = { miss: "לא הגיע", good: "עשה יפה", note: "הערה" };
  function render(){
    var box = document.getElementById("mhBox"); if (!box || CUR < 0) return;
    var h = '<div class="ml-h"><span class="ml-hi">' + svg('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M15.5 11.5l2 2 4-4"/>') + '</span><div><b>בדיקת התורנויות אצל המשגיח</b><small>' + esc(label(CUR)) + '</small></div><button type="button" class="ml-x" data-mh="close" aria-label="סגירה">' + svg('<path d="M6 6l12 12M18 6L6 18"/>') + '</button></div>';
    if (VIEW.indexOf("w:") === 0) { var vr = rowBy(VIEW.slice(2)); if (vr) { box.innerHTML = h.replace("בדיקת התורנויות אצל המשגיח", "טיפול בתשלום") + rowHtml(vr); return; } VIEW = ""; }
    if (!OK) { box.innerHTML = h + '<div class="ml-sec"><div class="ml-warn"><b>צריך צעד אחד לפני השימוש הראשון</b><br>הקישור למשגיח יעבוד אחרי פרסום חוקי האבטחה המעודכנים ב-Firebase (הקובץ firestore.rules ב-GitHub). עד אז שום דבר באפליקציה לא משתנה.</div><div class="ml-btns"><a class="ml-b dark" href="https://console.firebase.google.com/project/naftali-menael/firestore/rules" target="_blank" rel="noopener">לחוקים ב-Firebase</a><button type="button" class="ml-b" data-mh="probe">בדיקה שוב</button></div></div>'; return; }
    if (busy) { box.innerHTML = h + '<div class="ml-sec ml-c">מכין את הקישור…</div>'; return; }
    var mine = belongs(LINK, CUR), W = mine ? LINK.workers : build(CUR), K = keysOf(W).length;
    var warn = !mine && LINK && LINK.status === "open" && cnt(LINK).n < cnt(LINK).all ? '<div class="ml-warn sm">המשגיח עוד באמצע הבדיקה של ' + esc(LINK.label) + '. מעבר לפעימה הזו יסגור אותה. מה שכבר סימן נשמר אצלך.</div>' : "";
    if (!mine) {
      h += contactHtml() + whoHtml() + '<div class="ml-sec">' + warn + '<div class="ml-s">' + (K ? "יישלחו " + W.length + " תורנים, " + K + " תורנויות." : "סמן למעלה לפחות תפקיד אחד.") + (LINK ? " הקישור של המשגיח נשאר אותו קישור." : "") + '</div><div class="ml-btns">' +
        '<button type="button" class="ml-b green" data-mh="start" data-mode="open" data-how="wa">שליחה לבדיקה בוואטסאפ</button><button type="button" class="ml-b" data-mh="start" data-mode="open" data-how="copy">בדיקה · העתקת קישור</button><button type="button" class="ml-b" data-mh="start" data-mode="log" data-how="wa">בינתיים רק יומן</button></div>' +
        '<div class="ml-fine"><span>"רק יומן" מתאים לתחילת הפעימה: המשגיח רושם מי לא הגיע ומי עשה יפה, ובסוף שולחים לו את הבדיקה באותו קישור.</span></div></div>';
      box.innerHTML = h; return;
    }
    var c = cnt(LINK), st = LINK.status, sub = st === "submitted", lg = st === "log";
    var chip = lg ? '<span class="ml-chip">יומן פתוח</span>' : sub ? '<span class="ml-chip ok">הבדיקה הסתיימה</span>' : c.n ? '<span class="ml-chip q">באמצע · ' + c.n + '/' + c.all + '</span>' : '<span class="ml-chip">נשלח</span>';
    h += '<div class="ml-sec"><div class="ml-rh"><div class="ml-t">הקישור של המשגיח</div>' + chip + '</div>' +
      '<div class="ml-s">' + (LINK.seenAt ? "כניסה אחרונה: " + dtTxt(LINK.seenAt) : "המשגיח עוד לא פתח את הקישור") + (sub ? " · סיים " + dtTxt(LINK.submittedAt) : "") + '. כל סימון נכנס לכאן לבד, וכל שינוי שלך מופיע אצלו לבד.</div>' +
      '<div class="ml-url"><input readonly value="' + esc(urlOf()) + '" aria-label="הקישור" onclick="this.select()"><button type="button" class="ml-b sm" data-mh="copy">העתקה</button></div><div class="ml-btns">' +
      (lg ? '<button type="button" class="ml-b green" data-mh="start" data-mode="open" data-how="wa">שליחת הבדיקה בוואטסאפ</button>' : !sub && c.n < c.all ? '<button type="button" class="ml-b green" data-mh="nudge">תזכורת</button>' : "") +
      (sub ? '<button type="button" class="ml-b gold" data-mh="reopen">לפתוח לו שוב לסימון</button>' : "") +
      '<button type="button" class="ml-b" data-mh="again">שליחה שוב</button><button type="button" class="ml-b" data-mh="page">הדף של המשגיח</button><button type="button" class="ml-b" data-mh="who">מי תורן</button><button type="button" class="ml-b red" data-mh="replace">החלפת הקישור</button></div>' +
      (sub && c.n < c.all ? '<div class="ml-warn sm">נוספו תורנויות אחרי שהמשגיח סיים. אפשר לפתוח לו שוב לסימון.</div>' : "") + '</div>';
    if (VIEW === "who") h += contactHtml() + whoHtml();
    h += '<div class="ml-sec"><div class="ml-rh"><div class="ml-t">התורנים</div>' + (c.held ? '<button type="button" class="ml-lnk" data-mh="held">לרשימת המעוכבים ›</button>' : "") + '</div>' + W.map(function(w){
      var row = rowOf(CUR, w);
      var un = unread(w.name), dz = row ? staffDep(row) : 0, vz = row ? staffVoid(row) : 0;
      return '<div class="ml-w"><div class="ml-rh"><b>' + esc(w.name) + '</b><button type="button" class="ml-b sm' + (un ? " gold" : "") + '" data-mh="row" data-i="' + CUR + '" data-id="' + w.id + '">' + (un ? "הודעה חדשה" : "תגובה וטיפול") + '</button></div>' + (dz || vz ? '<div class="ml-s">' + [dz ? "ערבון " + money(dz) : "", vz ? "הורדה " + money(vz) : ""].filter(Boolean).join(" · ") + '</div>' : "") + w.roles.map(function(x){
        var m = (LINK.dec || {})["w" + w.id + "_" + x.k] || {}, hd = row && staffHolds(row).find(function(y){ return y.key === x.k; }), t = "טרם נבדק", cl = "";
        if (m.d === "ok") { t = "בוצע"; cl = "ok"; }
        else if (m.d) { t = hd && hd.status !== "open" ? (hd.status === "moved" ? "עבר לפעימה הבאה" : hd.status === "done" ? "טופל" : "שוחרר") : "לעכב " + money(hd ? staffHoldAmt(row, hd) : (m.d === "all" ? x.a : m.amt)); cl = hd && hd.status !== "open" ? "ok" : "q"; }
        return '<div class="ml-rh mh-r"><span>' + esc(x.t) + ' <small>' + money(x.a) + '</small></span><span class="ml-chip ' + cl + '">' + t + '</span></div>' + (m.d && m.d !== "ok" ? '<div class="ml-s">' + esc([m.why, m.note].filter(Boolean).join(" – ")) + '</div>' + (m.d === "part" && !(m.amt > 0) ? '<div class="ml-warn sm">המשגיח לא רשם סכום, ולכן העיכוב לא עוצר כסף. אפשר לרשום ב"תגובה וטיפול".</div>' : "") : "");
      }).join("") + (function(){ var L = logOf(CUR, w); return L.length ? '<details class="mh-log"><summary>יומן המשגיח: ' + ["miss", "good", "note"].map(function(t){ var n = L.filter(function(y){ return y.t === t; }).length; return n ? LT[t] + " " + n : ""; }).filter(Boolean).join(" · ") + '</summary>' + L.map(function(y){ return '<div>' + esc(dTxt(y.d)) + " · " + LT[y.t] + (y.r ? " · " + esc(y.r) : "") + (y.n ? " – " + esc(y.n) : "") + '</div>'; }).join("") + '</details>' : ""; })() + '</div>';
    }).join("") + '</div>';
    box.innerHTML = h;
  }
  function svg(p){ return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; }

  /* ---------- כפתור, תגיות בישיבת האישור, התראות ---------- */
  window.mhBtnHtml = function(idx, cls){
    if (!isAdmin()) return "";
    var t = "בדיקת המשגיח";
    if (belongs(LINK, idx)) { var c = cnt(LINK); t = LINK.status === "log" ? "יומן המשגיח פתוח" : LINK.status === "submitted" ? "המשגיח סיים ✓" : "המשגיח · " + c.n + "/" + c.all + " נבדקו"; }
    return '<button type="button" class="' + cls + '" onclick="mhOpen(' + Number(idx) + ')">' + svg('<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M15.5 11.5l2 2 4-4"/>').replace(/"20"/g, '"16"') + ' ' + esc(t) + '</button>';
  };
  window.mhChips = function(r){
    var o = [], M = r.mash || {}, held = staffHeldPlain(r), rq = Math.min(held, reqs(r, "").reduce(function(s, h){ return s + staffHoldAmt(r, h); }, 0));
    if (rq > 0) o.push(["warn", "המשגיח: לעכב " + money(rq)]);
    if (staffVoid(r) > 0) o.push(["warn", "הורדה " + money(staffVoid(r))]);
    if (held - rq > 0.005) o.push(["warn", "מעוכב " + money(held - rq)]);
    if (!(held > 0) && Object.keys(M).some(function(k){ return M[k].d === "ok"; })) o.push(["ok", "המשגיח: בוצע"]);
    if (Object.keys(M).some(function(k){ return M[k].late; })) o.push(["bad", "המשגיח ביקש לעכב אחרי התשלום"]);
    return o;
  };
  function hook(){
    try {
      if (typeof dbAlerts !== "function" || dbAlerts.__mh) return;
      var o = dbAlerts;
      dbAlerts = function(){
        var A = o.apply(this, arguments) || []; if (!isAdmin()) return A;
        var add = [], goto = function(i, f){ return function(){ try { switchTab("staff"); if (i !== activeInstallment) selectInstallment(i); } catch (e) {} if (f) setTimeout(f, 300); }; };
        var toHeld = function(){ var x = document.getElementById("staffHeld"); if (x) x.scrollIntoView({ behavior: "smooth", block: "start" }); };
        heldList().filter(function(x){ return x.open && (due(x.h) || x.h.askFree); }).forEach(function(x){ add.push({ lvl: 2, ico: "wallet", tab: "staff", n: null, title: (x.h.askFree ? "המשגיח אישר לשחרר: " : "הגיע המועד של תשלום מעוכב: ") + x.r.name, sub: (x.h.role || "") + " · " + money(x.amt), act: goto(x.i, toHeld) }); });
        if (LINK) { var sn = {}; Object.keys(LINK.chat || {}).forEach(function(id){ var m = LINK.chat[id]; if (!m || sn[m.w] || !unread(m.w)) return; sn[m.w] = 1; var i = LINK.inst, r = rows(i).find(function(x){ return String(x.name).trim() === m.w; }); if (!r) (data.installments || []).some(function(a, j){ r = rows(j).find(function(x){ return String(x.name).trim() === m.w; }); i = j; return !!r; });
          if (r) add.push({ lvl: 2, ico: "wallet", tab: "staff", n: null, title: "המשגיח כתב לך על " + m.w, sub: "לחיצה פותחת את השיחה", act: goto(i, function(){ openRow(i, r.id); }) }); }); }
        if (LINK && LINK.status === "submitted" && LINK.submittedAt !== LINK.adminSeen && belongs(LINK, LINK.inst)) { var c = cnt(LINK); add.push({ lvl: 2, ico: "done", tab: "staff", n: null, title: "המשגיח סיים לבדוק את " + LINK.label, sub: c.held ? c.held + " תורנויות עם עיכוב" : "אין עיכובים", act: goto(LINK.inst, function(){ window.mhOpen(LINK.inst); var s = LINK.submittedAt; LINK.adminSeen = s; db.collection(COL).doc(LINK._id).update({ adminSeen: s }).catch(function(){}); }) }); }
        return add.concat(A);
      };
      dbAlerts.__mh = true;
    } catch (e) { console.warn("mh hook:", e); }
  }
  var st = document.createElement("style");
  st.textContent = '#mhModal{position:fixed;inset:0;z-index:800;background:rgba(16,28,48,.5);display:none;align-items:flex-start;justify-content:center;padding:24px 14px;overflow-y:auto}#mhBox,#mhBox *{box-sizing:border-box}' +
    '#mhBox{background:#eaeff3;border-radius:22px;width:100%;max-width:620px;padding:14px;display:flex;flex-direction:column;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.3);margin:auto 0;font-size:14.5px;color:#101c30}' +
    '#mhBox input:not([type=checkbox]){font:inherit;font-size:15px;border:1.5px solid rgba(16,28,48,.15);border-radius:12px;padding:0 10px;height:44px;background:#fff;color:#101c30;width:100%;min-width:0}#mhBox input[type=checkbox]{width:22px;height:22px;accent-color:#155e4a;flex:0 0 auto}#mhBox a.ml-b{text-decoration:none}' +
    '.mh-g2{grid-template-columns:repeat(2,minmax(0,1fr))!important}.mh-r small,.ml-w small{color:#526078}.mh-log{font-size:13px;color:#4a443d;line-height:1.7}.mh-log summary{cursor:pointer;min-height:32px;display:flex;align-items:center;font-weight:600}' +
    '#staffHeld *{box-sizing:border-box}.mh-card{background:#ffffff;border:1.5px solid #f8edd2;border-radius:18px;padding:14px;margin:0 0 14px;display:flex;flex-direction:column;gap:10px;color:#101c30}.mh-t{font-size:16.5px}.mh-sum{font-size:17px;color:#785200}' +
    '.mh-h{background:#fff;border:2px solid transparent;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:9px}.mh-h.due{border-color:#b98f3c}.mh-h.ok{border-color:#155e4a}.mh-h small{display:block;font-size:12.5px;color:#526078}.mh-am{text-align:left}.mh-s{display:flex;flex-wrap:wrap;gap:4px 16px;font-size:13.5px;line-height:1.5}.mh-s .bad{color:#a8341d}.mh-ok{color:#14643a}' +
    '.mh-date{position:relative}.mh-date input{border:0;background:transparent;font:inherit;font-size:13.5px;min-height:40px;width:auto;padding:0}.mh-ck{display:inline-flex;align-items:center;gap:7px;min-height:44px;font-size:13.5px;cursor:pointer}.mh-ck input{width:20px;height:20px;accent-color:#101c30}' +
    '#mhBox textarea{font:inherit;font-size:16px;border:1.5px solid rgba(16,28,48,.15);border-radius:12px;padding:9px 11px;background:#fff;color:#101c30;width:100%;resize:vertical}.mh-fl{display:flex;flex-direction:column;gap:6px;font-size:13.5px;font-weight:600;color:#526078}.mh-big{font-size:19px}.mh-ln{border-top:1px solid #dbe3ea;padding-top:9px}.mh-ln small{display:block;color:#526078;font-size:13px}.mh-ln>span:first-child{flex:1;min-width:0}.mh-ln .ml-lnk{color:#0d4f5c;font-weight:700;text-decoration:underline;text-underline-offset:3px;min-height:44px;margin-inline-start:12px}' +
    '.mh-chat{display:flex;flex-direction:column;gap:7px}.mh-chat>div{max-width:88%;border-radius:12px;padding:8px 12px;align-self:flex-end;background:#edf1f5;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere}.mh-chat>div.me{align-self:flex-start;background:#e0f0ea}.mh-chat small{display:block;font-size:12.5px;color:#526078}.mh-k-hold{color:#785200}.mh-k-dep{color:#0d4f5c}.mh-k-no{color:#a8341d}.mh-dep{border-color:#c5dde3}.mh-dep .mh-sum{color:#0d4f5c}.mh-cuts{border-color:#f0d3ca}.mh-cuts .mh-sum{color:#a8341d}.mh-new{border-color:#b98f3c!important;background:#f8edd2!important}#mhBox .ml-btns.three.mh-3{grid-template-columns:repeat(3,minmax(0,1fr))}#mhBox .mh-3 .ml-b{padding:0 6px}' +
    '@media (max-width:560px){#mhModal{padding:0}#mhBox{border-radius:0;min-height:100%;padding:12px 10px}.mh-g2{grid-template-columns:1fr!important}}';
  document.head.appendChild(st);
  var tries = 0;
  (function wait(){ tries++; if (ready()) { hook(); probe(); return; } if (tries < 120) setTimeout(wait, 1000); })();
})();
