/* ======================================================================
   בדיקת התורנויות אצל המשגיח (דצמבר 2026) – למנהל בלבד
   - למשגיח יש קישור קבוע אחד (mash.html#קוד). הוא רואה רק את התורנים:
     "יומן" – רישום במשך הפעימה (לא הגיע / עשה יפה), ו"בדיקת הפעימה" – בוצע / לעכב חלק / לעכב הכול לכל תורנות בנפרד.
   - mashLinks/{קוד}: עותק של התורנים + הסימונים והיומן. mashPub/{קוד אחר}: רק מצב הסימון (בלי סיבות) – לקישור של המנהל.
   - כל סימון נכנס מיד לכרטסת: row.mash (הסימון) ו-row.holds (העיכוב). הסכום והתעריפים לא משתנים;
     החלק המעוכב פשוט לא נכלל בהעברה (staffPayable) עד ש"משחררים". רק נפתלי משחרר.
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
  var OK = false, LINK = null, unsub = null, CUR = -1, VIEW = "", busy = false, DR = { name: "", phone: "", toran: {} }, REL = {}, dirtyT = null, syncing = false;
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
  function untilTxt(u){ return u ? dTxt(u) : "המשגיח יודיע"; }
  function due(h){ return !!h.until && h.until <= today(); }
  function cfg(){ return (LINK && LINK.cfg) || DR; }
  function isToran(name){ var t = (cfg().toran || {})[staffRoleKey(name)]; return t === undefined ? /תורן|תורנ/.test(String(name || "")) : !!t; }
  function belongs(l, idx){ return !!l && l.inst === idx && (l.workers || []).some(function(w){ return rows(idx).some(function(r){ return r.id === w.id && String(r.name).trim() === w.name; }); }); }
  function rowOf(idx, w){ return inst(idx).find(function(r){ return r && r.id === w.id && String(r.name || "").trim() === w.name; }); }

  /* ---------- עותק התורנים לקישור (רק תפקידי תורנות + יתרות מעוכבות מפעימה קודמת) ---------- */
  function build(idx){
    return rows(idx).map(function(r){
      return { id: r.id, name: String(r.name).trim(), ini: staffInitials(r.name), roles: staffKeyedLines(r).filter(function(l){ return l.op || isToran(l.t); }).map(function(l){
        var c = ""; if (l.r) { var m = roleMonthCount(l.r); c = roleRaises(l.r).length ? m + " חודשים" : (m === 1 ? money(parseFloat(l.r.monthly) || 0) + " לחודש" : m + " חודשים × " + money(parseFloat(l.r.monthly) || 0)); }
        return { k: l.k, t: l.t, c: c, a: r2(l.a) };
      }) };
    }).filter(function(w){ return w.roles.length; });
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
          if (h && (h.status === "split" || h.status === "moved")) { late.push(w.name); return; }
          if (isStaffFrozen(row) && !(h && h.status === "open" && h.cut)) { M[x.k].late = true; late.push(w.name); return; }
          if (!h) { h = { id: id, key: x.k }; H.push(h); row.holds = H; }
          h.role = x.t; h.status = "open"; h.why = String(m.why || "").slice(0, 200); h.note = String(m.note || "").slice(0, 1000); h.until = /^\d{4}-\d\d-\d\d$/.test(m.until || "") ? m.until : ""; h.at = m.at;
          if (!h.cut) { h.all = m.d === "all"; h.amt = m.d === "all" ? r2(x.a) : Math.max(0, Math.min(r2(x.a), r2(m.amt))); }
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
    try { var ov = document.getElementById("mrOverlay"), t = document.activeElement; if (ov && ov.style.display === "flex" && !(t && t.tagName === "TEXTAREA")) mrRender(); } catch (e) {}
    var a = document.activeElement, box = document.getElementById("mhBox");
    if (CUR >= 0 && !busy && !(a && box && box.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "checkbox")) render();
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
        var W = build(LINK.inst);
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
        var k = "w" + w.id + "_" + h.key;
        if (h.status !== "open" && h.status !== "moved" && h.freedBy !== "mash") o.free[k] = h.at || 1;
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
      staffHolds(row).filter(function(h){ return h.status === "open"; }).forEach(function(h){
        var amt = r2(staffHoldAmt(row, h)); if (!(amt > 0)) return;
        var hid = "p" + idx + "w" + row.id + String(h.key).replace(/[^A-Za-z0-9]/g, ""), nm = String(row.name || "").trim();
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
    var L = heldList(); if (!L.length) { box.innerHTML = ""; return; }
    var sum = L.filter(function(x){ return x.open; }).reduce(function(s, x){ return s + x.amt; }, 0);
    box.innerHTML = '<div class="mh-card"><div class="ml-rh"><b class="mh-t">תשלומים מעוכבים</b><b class="mh-sum">' + money(sum) + '</b></div>' + L.map(function(x){
      var h = x.h, d = due(h) && x.open, full = h.all ? "כל התורנות" : "חלק מהתורנות", at = 'data-mh-k="' + esc(x.key) + '"';
      return '<div class="mh-h' + (x.open ? (d ? " due" : "") : " ok") + '"><div class="ml-rh"><span><b>' + esc(x.r.name) + '</b><small>' + esc(h.role || "") + ' · פעימה ' + (x.i + 1) + '</small></span><span class="mh-am"><b>' + money(x.amt) + '</b><small>' + full + '</small></span></div>' +
        (x.open ? '<div class="mh-s"><span><b>סיבה:</b> ' + esc([h.why, h.note].filter(Boolean).join(" – ") || "לא נכתבה") + '</span><span' + (d ? ' class="bad"' : '') + '><b>עד:</b> ' + esc(untilTxt(h.until)) + (d ? " · הגיע המועד" : "") + '</span></div>' +
          (h.askFree ? '<div class="ml-warn sm">המשגיח סימן עכשיו "בוצע". שאר הסכום כבר שולם, ולכן השחרור יצור תשלום נפרד.</div>' : '') +
          '<div class="ml-btns"><button type="button" class="ml-b green" data-mh="free" ' + at + '>לשחרר לתשלום</button><label class="ml-b mh-date">מועד<input type="date" data-mh-until ' + at + ' value="' + esc(h.until || "") + '"></label>' +
          '<label class="mh-ck"><input type="checkbox" data-mh-share ' + at + (h.share ? " checked" : "") + '>להראות את הסיבה למנהל</label></div>'
        : '<div class="ml-rh"><b class="mh-ok">✓ שוחרר לתשלום</b><button type="button" class="ml-lnk" data-mh="unfree" ' + at + '>ביטול השחרור</button></div>') + '</div>';
    }).join("") + '<div class="ml-fine"><span>הסכום בכרטסת לא משתנה. החלק המעוכב לא נכנס להעברה עד שתשחרר. הסיבות לא מופיעות בדוח למנהל החשבונות ובקבצים.</span></div></div>';
  };
  function splitKey(k){ var p = String(k).split("|"); return [Number(p[0]), Number(p[1]), p.slice(2).join("|")]; }
  document.addEventListener("click", function(e){
    var b = e.target.closest && e.target.closest("[data-mh]"); if (!b || !isAdmin()) return;
    var a = b.getAttribute("data-mh");
    if (a === "free" || a === "unfree") { var k = splitKey(b.getAttribute("data-mh-k")); (a === "free" ? release : unrelease)(k[0], k[1], k[2]); return; }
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
        }
        B.update(db.collection(COL).doc(LINK._id), Object.assign({ submittedAt: FV.delete() }, up));
        if (up.log) LINK.log = {};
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
    rows(CUR).forEach(function(r){ staffKeyedLines(r).forEach(function(l){ if (l.op) return; var k = staffRoleKey(l.t); if (!seen[k]) { seen[k] = { k: k, t: l.t, n: 0 }; L.push(seen[k]); } seen[k].n++; }); });
    L.sort(function(a, b){ return (isToran(b.t) - isToran(a.t)) || a.t.localeCompare(b.t, "he"); });
    return '<div class="ml-sec"><div class="ml-t">מי תורן</div><div class="ml-s">רק תפקידים מסומנים עוברים למשגיח. מסמנים פעם אחת, וזה נשמר לפעימות הבאות.</div>' +
      L.map(function(x){ return '<label class="ml-ck"><span>' + esc(x.t) + '<small>' + (x.n === 1 ? "עובד אחד" : x.n + " עובדים") + '</small></span><input type="checkbox" data-mh-toran="' + x.k + '"' + (isToran(x.t) ? " checked" : "") + '></label>'; }).join("") + '</div>';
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
      return '<div class="ml-w"><b>' + esc(w.name) + '</b>' + w.roles.map(function(x){
        var m = (LINK.dec || {})["w" + w.id + "_" + x.k] || {}, hd = row && staffHolds(row).find(function(y){ return y.key === x.k; }), t = "טרם נבדק", cl = "";
        if (m.d === "ok") { t = "בוצע"; cl = "ok"; }
        else if (m.d) { t = hd && hd.status !== "open" ? (hd.status === "moved" ? "עבר לפעימה הבאה" : "שוחרר") : "לעכב " + money(hd ? staffHoldAmt(row, hd) : (m.d === "all" ? x.a : m.amt)); cl = hd && hd.status !== "open" ? "ok" : "q"; }
        return '<div class="ml-rh mh-r"><span>' + esc(x.t) + ' <small>' + money(x.a) + '</small></span><span class="ml-chip ' + cl + '">' + t + '</span></div>' + (m.d && m.d !== "ok" ? '<div class="ml-s">' + esc([m.why, m.note].filter(Boolean).join(" – ")) + '</div>' : "");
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
    var o = [], M = r.mash || {}, held = staffHeld(r);
    if (held > 0) o.push(["warn", "המשגיח: לעכב " + money(held)]);
    else if (Object.keys(M).some(function(k){ return M[k].d === "ok"; })) o.push(["ok", "המשגיח: בוצע"]);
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
    '@media (max-width:560px){#mhModal{padding:0}#mhBox{border-radius:0;min-height:100%;padding:12px 10px}.mh-g2{grid-template-columns:1fr!important}}';
  document.head.appendChild(st);
  var tries = 0;
  (function wait(){ tries++; if (ready()) { hook(); probe(); return; } if (tries < 120) setTimeout(wait, 1000); })();
})();
