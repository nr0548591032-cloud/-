/* ======================================================================
   קישור לבעלי מקצוע (נובמבר 2026) – למנהל בלבד
   - בהודעה לאיש מקצוע נוסף קישור אישי למשימה אחת (pro.html#קוד). בלי סיסמה.
   - הקישור מציג רק את פרטי המשימה הזו (עותק ב-proLinks/{קוד}), לא שום נתון אחר.
   - איש המקצוע מדווח: נפתח / התחלתי / בוצע + תמונה / הערה (נשמר ב-proUpdates).
   - כאן המנהל רואה את הדיווחים ומחליט: "אשר וסגור" (התמונה נשמרת כתמונת ביצוע והמשימה נסגרת)
     או "החזר" (הודעה בוואטסאפ). שום דבר לא משתנה במשימה בלי לחיצה של המנהל.
   - הקישורים נכנסים להודעות רק אחרי שחוקי האבטחה פורסמו (בדיקה אוטומטית).
   ====================================================================== */
(function(){
  "use strict";
  if (window.proLinkFor) return;

  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var isAdmin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };   // eslint-disable-line no-undef
  var DB = function(){ try { return db; } catch (e) { return null; } };                              // eslint-disable-line no-undef
  var ORIGIN = location.origin;
  var OK = false, updates = [], opened = {}, lastLoad = 0;

  function rnd(n){ var a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", s = "", b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
  function taskByToken(tok){ try { return data.tasks.find(function(t){ return t && t.proToken === tok; }) || null; } catch (e) { return null; } }   // eslint-disable-line no-undef

  /* האם הקישורים פעילים? קריאה של מסמך בדיקה בלי התחברות – מצליחה רק אחרי שהחוקים פורסמו */
  async function probe(){
    if (!isAdmin() || !DB()) return;
    try {
      var ref = DB().collection("proLinks").doc("_probe");
      var s = await ref.get(); if (!s.exists) await ref.set({ probe: true });
      var r = await fetch("https://firestore.googleapis.com/v1/projects/naftali-menael/databases/(default)/documents/proLinks/_probe?key=" + encodeURIComponent(firebase.app().options.apiKey));   // eslint-disable-line no-undef
      OK = r.ok;
    } catch (e) { OK = false; }
    window.PRO_LINKS_OK = OK;
    if (OK) loadUpdates();
  }

  /* הטלפון שלי, מאנשי הקשר – לכפתור "הודעה לנפתלי" בדפי הקישור. אין איש קשר כזה = אין כפתור */
  window.selfWa = function(){ try { var c = data.contacts.find(function(x){ return x && x.phone && String(x.name || "").replace(/\s+/g, " ").trim() === "נפתלי רוזנברג"; }); return c && c.phone ? String(formatPhoneForWhatsApp(c.phone)).replace(/\D/g, "") : ""; } catch (e) { return ""; } };   // eslint-disable-line no-undef
  var isInv = function(u){ return u.kind === "note" && /^\[חשבונית\]/.test(u.note || ""); };

  /* יצירת/עדכון הקישור למשימה. מחזיר כתובת, או "" אם הקישורים עוד לא פעילים */
  window.proLinkFor = function(t){
    if (!OK || !t || !isAdmin()) return "";
    if (!t.proToken) { t.proToken = rnd(20); try { tkSave(); } catch (e) {} }                       // eslint-disable-line no-undef
    var photos = (t.docs || []).filter(function(d){ return d && d.fileUrl && /\.(jpe?g|png|webp|heic)(\?|$)/i.test(d.fileUrl + "") && (d.docType !== "תמונת ביצוע" || /לפני/.test(d.name || "")); }).map(function(d){ return d.fileUrl; }).slice(0, 4);
    var doc = { taskId: t.id, code: (function(){ try { return tkCode(t); } catch (e) { return ""; } })(), title: t.desc || "", place: t.place || "",   // eslint-disable-line no-undef
      notes: t.notes || "", due: t.due || "", dueHe: (function(){ try { return t.due ? fmtDateHe(t.due) : ""; } catch (e) { return t.due || ""; } })(),   // eslint-disable-line no-undef
      assignee: t.assignee || "", photos: photos, from: "נפתלי רוזנברג", updatedAt: Date.now(), closed: tkStatus(t) === "בוצע" };   // eslint-disable-line no-undef
    var me = window.selfWa(); if (me) doc.fromPhone = me;
    DB().collection("proLinks").doc(t.proToken).set(doc).catch(function(e){ console.warn("proLink:", e); });
    return ORIGIN + "/pro.html#" + t.proToken;
  };

  /* הודעה קצרה לאיש מקצוע: כותרת המשימה, מקום, תאריך יעד וקישור. בלי שורת "תכתוב לי בוצע" (הקישור מחליף אותה) */
  function code(r){ try { return tkCode(r); } catch (e) { return ""; } }   // eslint-disable-line no-undef
  function cfg(){ try { return proMsgCfg(); } catch (e) { return { open: "שלום {שם} 👋😊", bye: "🙏 תודה רבה ובהצלחה! 💪" }; } }   // eslint-disable-line no-undef
  function fill(str, who){ return String(str || "").replace(/\{שם\}/g, who || "").trim(); }
  function dueTxt(r){ if (!r.due) return ""; try { return dueDateHeb(r.due) || r.due; } catch (e) { return r.due; } }   // eslint-disable-line no-undef
  function placeTxt(r){ return r.place && String(r.place).trim() ? String(r.place).trim() : ""; }
  var ACT = "לעדכון \"התחלתי\" / \"בוצע\" עם תמונה";
  function shortMsg(L, urls, who){
    var c = cfg(), nums = ["1️⃣","2️⃣","3️⃣","4️⃣","5️⃣","6️⃣","7️⃣","8️⃣","9️⃣","🔟"];
    var m = "🏢 *תיק ניהול בניין*\n";
    var open = fill(c.open, who); if (open) m += open + "\n";
    if (L.length === 1) {
      var r = L[0];
      m += "יש לי משימה בשבילך:\n\n📌 *" + (r.desc || "—") + "*\n";
      if (placeTxt(r)) m += "📍 " + placeTxt(r) + "\n";
      if (dueTxt(r)) m += "⏰ עד " + dueTxt(r) + "\n";
      m += "\n👇 כל הפרטים, ו" + ACT + ":\n" + urls[0] + "\n";
    } else {
      m += "יש לי " + L.length + " משימות בשבילך:\n\n";
      L.forEach(function(r, i){
        m += (nums[i] || "▪️") + " *" + (r.desc || "—") + "*\n";
        if (placeTxt(r)) m += "📍 " + placeTxt(r) + "\n";
        if (dueTxt(r)) m += "⏰ עד " + dueTxt(r) + "\n";
        m += urls[i] + "\n\n";
      });
      m += "👆 בכל קישור – כל הפרטים, ו" + ACT + "\n";
    }
    var bye = fill(c.bye, who); if (bye) m += "\n" + bye;
    return m.replace(/\n+$/, "");
  }
  function shortNudge(t, url){
    var m = "שלום " + String(t.assignee || "").split(/\s+/)[0] + " 👋\nרציתי לבדוק לגבי: *" + (t.desc || "") + "*";
    if (placeTxt(t)) m += "\n📍 " + placeTxt(t);
    if (t.waitFor) m += "\n⏳ מחכה ל: " + t.waitFor;
    return m + "\n\n👇 " + ACT + ":\n" + url;
  }

  /* הוספת הקישור להודעות לאיש מקצוע (ההודעה הרגילה + תזכורת) */
  function hook(){
    try {
      if (typeof buildProMessage === "function" && !buildProMessage.__pro) {                        // eslint-disable-line no-undef
        var o1 = buildProMessage;                                                                    // eslint-disable-line no-undef
        buildProMessage = function(list, who){                                                       // eslint-disable-line no-global-assign, no-undef
          if (!OK) return o1.apply(this, arguments);
          var L = (list || []).filter(function(r){ return r && data.tasks.indexOf(r) >= 0; });     // eslint-disable-line no-undef
          if (!L.length) return o1.apply(this, arguments);
          var urls = L.map(function(r){ return window.proLinkFor(r); });
          if (urls.some(function(u){ return !u; })) return o1.apply(this, arguments);
          // ברירת מחדל: הודעה קצרה – הפרטים המלאים נמצאים בדף שנפתח מהקישור
          if (!window.proMsgFullMode || !window.proMsgFullMode()) return shortMsg(L, urls, who);
          // הודעה מלאה (לפי בחירה בחלון השליחה): כל הפרטים + הקישורים בסוף
          var m = o1.apply(this, arguments);
          var links = L.map(function(r, i){ return (L.length > 1 ? "🔖 " + code(r) + ": " : "") + urls[i]; });
          return m + "\n\n📲 לעדכון \"בוצע\" ושליחת תמונה:\n" + links.join("\n");
        };
        buildProMessage.__pro = true;                                                                // eslint-disable-line no-undef
      }
      if (typeof proNudgeText === "function" && !proNudgeText.__pro) {                              // eslint-disable-line no-undef
        var o2 = proNudgeText;                                                                       // eslint-disable-line no-undef
        proNudgeText = function(t){ var u = OK ? window.proLinkFor(t) : ""; return u ? shortNudge(t, u) : o2.apply(this, arguments); };   // eslint-disable-line no-global-assign, no-undef
        proNudgeText.__pro = true;                                                                   // eslint-disable-line no-undef
      }
      if (typeof dbAlerts === "function" && !dbAlerts.__pro) {                                      // eslint-disable-line no-undef
        var o3 = dbAlerts;                                                                           // eslint-disable-line no-undef
        dbAlerts = function(){                                                                       // eslint-disable-line no-global-assign, no-undef
          var A = o3.apply(this, arguments) || [];
          if (!isAdmin()) return A;
          var add = reports().filter(function(u){ return u.kind === "done" || u.kind === "note"; }).map(function(u){
            return { lvl: 2, ico: "tasks", tab: "tasks", n: null, title: (u.t.assignee || "איש המקצוע") + (u.kind === "done" ? " דיווח: בוצע" : isInv(u) ? " שלח חשבונית" : " שלח הערה"), sub: (function(){ try { return tkCode(u.t); } catch (e) { return ""; } })() + " " + (u.t.desc || ""),   // eslint-disable-line no-undef
              act: function(){ try { switchTab("tasks"); } catch (e) {} setTimeout(function(){ var b = document.getElementById("proInbox"); if (b) b.scrollIntoView({ behavior: "smooth", block: "start" }); }, 250); } };   // eslint-disable-line no-undef
          });
          return add.concat(A);
        };
        dbAlerts.__pro = true;                                                                       // eslint-disable-line no-undef
      }
    } catch (e) { console.warn("pro hook:", e); }
  }

  /* ---------- דיווחים שהגיעו ---------- */
  async function loadUpdates(){
    if (!OK || !isAdmin()) return;
    lastLoad = Date.now();
    try {
      var snap = await DB().collection("proUpdates").orderBy("at", "desc").limit(150).get();
      var list = []; opened = {};
      snap.forEach(function(d){ var v = d.data() || {}; v._id = d.id; if (v.kind === "open") { if (!opened[v.token] || opened[v.token] < v.at) opened[v.token] = v.at; } if (!v.handled && v.kind !== "open") list.push(v); });
      updates = list;
    } catch (e) { console.warn("proUpdates:", e); }
    render();
  }
  function reports(){
    return updates.map(function(u){ var t = taskByToken(u.token); return t ? Object.assign({ t: t }, u) : null; }).filter(Boolean);
  }
  function ago(ms){
    var m = Math.round((Date.now() - ms) / 60000);
    if (m < 2) return "עכשיו"; if (m < 60) return "לפני " + m + " דקות";
    var h = Math.round(m / 60); if (h < 24) return h === 1 ? "לפני שעה" : "לפני " + h + " שעות";
    var d = Math.round(h / 24); return d === 1 ? "אתמול" : "לפני " + d + " ימים";
  }
  function beforePhoto(t){ var d = (t.docs || []).find(function(x){ return x && x.fileUrl && x.docType !== "תמונת ביצוע" && /\.(jpe?g|png|webp)(\?|$)/i.test(x.fileUrl); }); return d ? d.fileUrl : ""; }

  function render(){
    var sec = document.getElementById("tab-tasks"); if (!sec || !isAdmin()) return;
    var box = document.getElementById("proInbox");
    if (!box) { box = document.createElement("div"); box.id = "proInbox"; var w = sec.querySelector(".sh-wait"); sec.insertBefore(box, w ? w.nextSibling : sec.firstChild); }
    var R = reports();
    var waiting = [];
    try {
      waiting = data.tasks.filter(function(t){ return t && t.proToken && tkStatus(t) !== "בוצע"; }).map(function(t){   // eslint-disable-line no-undef
        var o = opened[t.proToken], sentDays = t.sentAt ? Math.max(0, Math.round((Date.now() - new Date(t.sentAt).getTime()) / 864e5)) : null;
        return { t: t, o: o, days: sentDays };
      });
    } catch (e) {}
    if (!R.length && !waiting.length) { box.innerHTML = ""; return; }
    var code = function(t){ try { return tkCode(t); } catch (e) { return ""; } };   // eslint-disable-line no-undef
    var first = function(n){ return String(n || "").split(/\s+/)[0] || "איש המקצוע"; };
    box.innerHTML = R.map(function(u, i){
      var t = u.t, bp = beforePhoto(t);
      var inv = isInv(u), pdf = /^data:application\/pdf/.test(u.photo || ""), head = u.kind === "done" ? " דיווח: בוצע" : u.kind === "start" ? " התחיל לעבוד" : inv ? " שלח חשבונית" : " שלח הערה";
      return '<div class="pi-card ' + u.kind + '"><div class="pi-h"><span class="pi-i">' + (u.kind === "done" ? "✓" : u.kind === "start" ? "▶" : "✎") + '</span><div><b>' + esc((t.assignee || "איש המקצוע") + head) + '</b><small>' + esc(code(t) + " " + (t.desc || "") + " · " + ago(u.at)) + '</small></div></div>' +
        (inv && u.photo ? (pdf ? "" : '<div class="pi-ph"><a href="' + esc(u.photo) + '" target="_blank" rel="noopener"><img src="' + esc(u.photo) + '" alt="החשבונית"></a></div>') : u.photo ? '<div class="pi-ph">' + (bp ? '<a href="' + esc(bp) + '" target="_blank" rel="noopener"><img src="' + esc(bp) + '" alt=""><span>לפני</span></a>' : '') + '<a href="' + esc(u.photo) + '" target="_blank" rel="noopener"><img src="' + esc(u.photo) + '" alt=""><span>אחרי – מהטלפון של ' + esc(first(t.assignee)) + '</span></a></div>' : '') +
        (inv ? '<div class="pi-note">' + (pdf ? "קובץ PDF: " : "") + esc(u.note.replace(/^\[חשבונית\]\s*/, "")) + '</div>' : u.note ? '<div class="pi-note">"' + esc(u.note) + '"</div>' : '') +
        '<div class="pi-a">' + (u.kind === "done" ? '<button type="button" class="ok" data-pi="ok" data-i="' + i + '">✓ אשר וסגור</button><button type="button" data-pi="back" data-i="' + i + '">החזר ל' + esc(first(t.assignee)) + '</button>'
          : u.kind === "start" ? '<button type="button" class="ok" data-pi="start" data-i="' + i + '">סמן "בביצוע"</button><button type="button" data-pi="dismiss" data-i="' + i + '">הבנתי</button>'
          : inv ? '<button type="button" class="ok" data-pi="inv" data-i="' + i + '">שמירת החשבונית במשימה</button><button type="button" data-pi="dismiss" data-i="' + i + '">לא צריך</button>'
          : '<button type="button" data-pi="open" data-i="' + i + '">פתח משימה</button><button type="button" data-pi="dismiss" data-i="' + i + '">הבנתי</button>') + '</div>' +
        (u.kind === "done" ? '<div class="pi-sub">אחרי אישור: המשימה נסגרת, התמונה נשמרת בה' + ((t.docs || []).some(function(d){ return d && d.docType && /חשבונית/.test(d.docType); }) ? "" : ", ונפתחת תזכורת לחשבונית") + '</div>' : '') + '</div>';
    }).join("") +
    (waiting.length ? '<div class="pi-wait"><div class="pi-wh">משימות ששלחת בקישור ומחכות לאיש מקצוע</div>' + waiting.slice(0, 8).map(function(w){
      var p = w.o ? '<span class="pill open">פתח את הקישור ' + esc(ago(w.o)) + '</span>' : (w.days !== null && w.days >= 2 ? '<span class="pill late">לא פתח ' + w.days + ' ימים</span>' : '<span class="pill">עוד לא פתח</span>');
      return '<div class="pi-wr"><span>' + esc(code(w.t) + " " + (w.t.desc || "")) + '</span>' + p + '</div>';
    }).join("") + '</div>' : '');
    box._R = R;
  }
  document.addEventListener("click", async function(e){
    var b = e.target.closest && e.target.closest("#proInbox [data-pi]"); if (!b) return;
    var box = document.getElementById("proInbox"), u = box._R[Number(b.getAttribute("data-i"))]; if (!u) return;
    var k = b.getAttribute("data-pi"), t = u.t;
    var handled = function(){ updates = updates.filter(function(x){ return x._id !== u._id; }); DB().collection("proUpdates").doc(u._id).update({ handled: true, photo: firebase.firestore.FieldValue.delete() }).catch(function(er){ console.warn(er); }); render(); };   // eslint-disable-line no-undef
    try {
      if (k === "ok") {
        b.disabled = true; b.textContent = "שומר…";
        if (u.photo) {
          var blob = await (await fetch(u.photo)).blob();
          var path = "uploads/tasks-photos/" + t.id + "_" + Date.now() + "_pro.jpg";
          var ref = storage.ref().child(path); await ref.put(blob, { contentType: "image/jpeg" });   // eslint-disable-line no-undef
          var url = await ref.getDownloadURL();
          t.docs = t.docs || []; var n = t.docs.filter(function(d){ return d && d.docType === "תמונת ביצוע"; }).length;
          t.docs.push({ name: n ? "תמונת ביצוע " + (n + 1) : "תמונת ביצוע", topic: "", docType: "תמונת ביצוע", fileUrl: url, uploadedAt: new Date().toISOString().slice(0, 10) });
        }
        try { tkLog(t, (t.assignee || "איש המקצוע") + " דיווח בוצע בקישור" + (u.note ? ": " + u.note : "")); } catch (er) {}   // eslint-disable-line no-undef
        tkSetStatus(t, "בוצע");                                                                      // eslint-disable-line no-undef
        try { tkSave(); renderTasks(); } catch (er) {}                                              // eslint-disable-line no-undef
        if (!(t.docs || []).some(function(d){ return d && d.docType && /חשבונית/.test(d.docType); })) { try { mtAdd({ title: "לקבל חשבונית מ" + (t.assignee || "איש המקצוע") + " – " + (t.desc || ""), type: "doc", due: "" }); } catch (er) {} }   // eslint-disable-line no-undef
        DB().collection("proLinks").doc(t.proToken).update({ closed: true }).catch(function(){});
        handled();
      } else if (k === "back") {
        var text = "שלום " + (String(t.assignee || "").split(/\s+/)[0]) + ", לגבי " + (function(){ try { return tkCode(t); } catch (er) { return ""; } })() + " " + (t.desc || "") + " – זה עוד לא סגור אצלנו. אפשר לבדוק שוב? 🙏";   // eslint-disable-line no-undef
        var link = window.proLinkFor(t); if (link) text += "\n📲 " + link;
        if (tkWhatsApp(t, text, "הוחזר ל" + (t.assignee || "איש המקצוע") + " אחרי הדיווח בקישור")) handled();   // eslint-disable-line no-undef
      } else if (k === "inv") {
        b.disabled = true; b.textContent = "שומר…";
        var isPdf = /^data:application\/pdf/.test(u.photo || ""), bl = await (await fetch(u.photo)).blob();
        var rf = storage.ref().child("uploads/tasks-photos/" + t.id + "_" + Date.now() + "_invoice." + (isPdf ? "pdf" : "jpg")); await rf.put(bl, { contentType: isPdf ? "application/pdf" : "image/jpeg" });   // eslint-disable-line no-undef
        var link2 = await rf.getDownloadURL(), live = data.tasks.find(function(x){ return x && x.id === t.id; }) || t;   // eslint-disable-line no-undef
        live.docs = live.docs || []; live.docs.push({ name: "חשבונית " + (t.assignee || "").trim(), topic: "", docType: "חשבונית", fileUrl: link2, uploadedAt: new Date().toISOString().slice(0, 10) });
        try { tkLog(live, "חשבונית התקבלה בקישור מ" + (t.assignee || "איש המקצוע")); } catch (er) {}   // eslint-disable-line no-undef
        tkSave(); try { renderTasks(); } catch (er) {} handled(); try { jobToast("החשבונית נשמרה במשימה"); } catch (er) {}   // eslint-disable-line no-undef
      } else if (k === "start") {
        tkSetStatus(t, "בביצוע"); try { tkSave(); renderTasks(); } catch (er) {} handled();          // eslint-disable-line no-undef
      } else if (k === "open") {
        try { tkOpen(t.id); } catch (er) {} handled();                                              // eslint-disable-line no-undef
      } else handled();
    } catch (er) {
      console.error(er); b.disabled = false;
      if (window.shNote) window.shNote("הפעולה לא הצליחה: " + (er.message || er) + "\nשום דבר לא השתנה במשימה.");
    }
  });

  var st = document.createElement("style");
  st.textContent = '#proInbox{display:flex;flex-direction:column;gap:10px;margin-bottom:12px}#proInbox:empty{display:none}' +
    '.pi-card{background:#ffffff;border-radius:18px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;box-shadow:0 1px 2px rgba(16,28,48,.10),0 8px 22px rgba(16,28,48,.08);border:2px solid #edf1f5}.pi-card.done{border-color:#155e4a}' +
    '.pi-h{display:flex;align-items:center;gap:10px}.pi-h b{display:block;font-size:15px}.pi-h small{display:block;font-size:12px;color:#526078}' +
    '.pi-i{width:38px;height:38px;border-radius:12px;background:#101c30;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;flex:0 0 auto}.done .pi-i{background:#155e4a}' +
    '.pi-ph{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.pi-ph a{position:relative;display:block}.pi-ph img{width:100%;height:120px;object-fit:cover;border-radius:12px;background:#dbe3ea;display:block}.pi-ph span{position:absolute;bottom:6px;right:6px;background:#ffffffd9;border-radius:8px;padding:2px 7px;font-size:11px;font-weight:700;color:#155e4a}' +
    '.pi-note{font-size:13.5px;background:#fff;border-radius:10px;padding:8px 10px}' +
    '.pi-a{display:flex;gap:8px}.pi-a button{flex:0 0 auto;height:44px;border:none;border-radius:13px;background:#edf1f5;color:#101c30;font-family:inherit;font-size:14px;font-weight:700;padding:0 14px;cursor:pointer}.pi-a button.ok{flex:1;background:#155e4a;color:#fff}' +
    '.pi-sub{font-size:12px;color:#526078}' +
    '.pi-wait{background:#ffffff;border-radius:18px;padding:10px 14px;box-shadow:0 1px 2px rgba(16,28,48,.10)}.pi-wh{font-size:12.5px;font-weight:700;color:#526078;margin-bottom:4px}' +
    '.pi-wr{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid rgba(16,28,48,.08);font-size:13.5px;font-weight:600}.pi-wr:nth-child(2){border-top:none}.pi-wr span:first-child{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.pi-wr .pill{font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:#edf1f5;color:#526078;white-space:nowrap}.pi-wr .pill.open{background:#e3eff3;color:#0d4f5c}.pi-wr .pill.late{background:#fae6df;color:#a8341d}';
  document.head.appendChild(st);

  /* הפעלה אחרי שהאפליקציה נטענה */
  var tries = 0;
  (function wait(){
    tries++;
    var ready = false; try { ready = isAdmin() && typeof cloudReady !== "undefined" && cloudReady; } catch (e) {}   // eslint-disable-line no-undef
    if (ready) { hook(); probe(); return; }
    if (tries < 120) setTimeout(wait, 1000);
  })();
  setInterval(function(){ if (OK && document.visibilityState === "visible" && Date.now() - lastLoad > 90000) loadUpdates(); }, 30000);
  document.addEventListener("visibilitychange", function(){ if (OK && document.visibilityState === "visible" && Date.now() - lastLoad > 20000) loadUpdates(); });
  /* כל פעם שהמשימות מצוירות מחדש – לצייר גם את התיבה */
  setInterval(function(){ if (OK) { var b = document.getElementById("proInbox"); if (!b || !b.isConnected) render(); } }, 3000);
})();
