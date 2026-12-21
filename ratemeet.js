/* ======================================================================
   ישיבת תעריפון עם המנהל (דצמבר 2026) – צוות ותורנים › תעריפון תפקידים
   - לכל תפקיד בתעריפון: תעריף מוצע, החלטה (מאושר / לדיון / ללא שינוי) והערות מהישיבה.
   - נשמר ב-staff-data בשדה roleMeeting בלבד. שום תעריף ושום סכום של עובד לא משתנה
     עד "אישור השינויים", ושם – רק אחרי חלון אישור:
       · התעריפון מתעדכן לתפקידים שסומנו "מאושר".
       · לעובדים קיימים שסימנת – "העלאת שכר" מהחודש שבחרת והלאה (כמו "+ העלאת שכר"
         בכרטיס): החודשים שלפניו לא משתנים, ושורה ששולמה לא נוגעים בה בכלל.
   - ייצוא: PDF מעוצב (עם קווים לכתיבה ביד ושורות חתימה) ו-Excel.
   - קישור למנהל (mgrRates/{קוד}, rates.html): המנהל מסמן ומעיר בלבד. ההחלטות שלו
     מוצגות כאן ליד כל תפקיד, ושום דבר לא משתנה מהן בלי לחיצה שלך.
   ====================================================================== */
(function(){
  "use strict";
  if (window.rmOpen) return;

  var COL = "mgrRates", DAY = 864e5;
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var money = function(n){ try { return fmtMoney(n); } catch (e) { return "₪" + Math.round(Number(n) || 0).toLocaleString("he-IL"); } };   // eslint-disable-line no-undef
  var signed = function(n){ return (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n)); };
  var toast = function(t, ms){ try { jobToast(t, ms); } catch (e) { try { showToast(t); } catch (x) {} } };   // eslint-disable-line no-undef
  var isAdmin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };   // eslint-disable-line no-undef
  var DB = function(){ try { return db; } catch (e) { return null; } };                              // eslint-disable-line no-undef
  /* תאריך עברי באותיות (Chrome כותב את השנה בספרות) */
  function gem(n){
    var o = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"], t = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"], h = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"];
    var s = h[Math.floor(n / 100)] || "", r = n % 100;
    s += r === 15 ? "טו" : r === 16 ? "טז" : t[Math.floor(r / 10)] + o[r % 10];
    return s.length > 1 ? s.slice(0, -1) + "״" + s.slice(-1) : s + "׳";
  }
  function heb(withDay){
    try {
      var P = {}; new Intl.DateTimeFormat("he-IL-u-ca-hebrew", { day: "numeric", month: "long", year: "numeric" }).formatToParts(new Date()).forEach(function(x){ P[x.type] = x.value; });
      var y = parseInt(String(P.year).replace(/\D/g, ""), 10), d = parseInt(String(P.day).replace(/\D/g, ""), 10);
      var mo = String(P.month || "").replace(/^ב/, "");
      if (!y || !mo) return "";
      return (withDay && d ? gem(d) + " " : "") + mo + " " + gem(y % 1000);
    } catch (e) { return ""; }
  }
  var norm = function(n){ return String(n || "").trim().replace(/\s+/g, " "); };
  var I = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 14h6M10 17h4"/>',
    xls: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    wa: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'
  };
  var ic = function(n, s){ return '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; };
  var ST = { ok: "מאושר", discuss: "לדיון", same: "ללא שינוי" };
  var MD = { ok: ["המנהל מאשר", "#e0f0ea", "#155e4a"], q: ["המנהל: לדיון", "#fbe6c8", "#7a4708"], no: ["המנהל לא מאשר", "#fae6df", "#a8341d"] };
  var TINTS = ["#fdf3e7", "#eaf3fb", "#eef7f2", "#f6eefa", "#fdf0f1", "#f0f4f8"];

  var UI = { filter: "all", q: "" };
  var LINK = null, unsub = null, OK = null, saveT = null;

  /* ---------- נתונים ---------- */
  function M(){
    if (!data.roleMeeting || typeof data.roleMeeting !== "object") data.roleMeeting = {};   // eslint-disable-line no-undef
    var m = data.roleMeeting;                                                                // eslint-disable-line no-undef
    if (!m.items || typeof m.items !== "object") m.items = {};
    if (!Array.isArray(m.history)) m.history = [];
    if (typeof m.general !== "string") m.general = "";
    return m;
  }
  function cat(){ try { return getRoleCatalog().filter(function(c){ return norm(c.name); }); } catch (e) { return []; } }   // eslint-disable-line no-undef
  function key(c){ return "r" + c.id; }
  function item(c){ var m = M(); var it = m.items[key(c)]; return Object.assign({ p: "", s: "same", n: "" }, it || {}); }
  function setItem(c, patch){
    var m = M(); m.items[key(c)] = Object.assign(item(c), patch, { at: Date.now() });
    m.updatedAt = Date.now();
    queueSave();
  }
  function num(v){ var x = parseFloat(String(v == null ? "" : v).replace(/[^\d.]/g, "")); return isFinite(x) ? x : NaN; }
  function propOf(c){ var it = item(c), v = num(it.p); return isNaN(v) ? null : v; }
  function curOf(c){ return parseFloat(c.monthly) || 0; }
  function inst(){ try { return activeInstallment; } catch (e) { return 0; } }   // eslint-disable-line no-undef
  function instRows(){ try { return (data.installments[inst()] || []).filter(function(r){ return r && norm(r.name); }); } catch (e) { return []; } }   // eslint-disable-line no-undef
  /* כל שורות התפקיד (תפקיד ראשי + נוספים) של עובדי הפעימה הפתוחה שתואמות לשם בתעריפון */
  function holders(c){
    var n = norm(c.name), out = [];
    instRows().forEach(function(row){
      if (norm(row.role) === n) out.push({ row: row, roleIdx: -1, r: row });
      (row.extraRoles || []).forEach(function(er, i){ if (er && norm(er.role) === n) out.push({ row: row, roleIdx: i, r: er }); });
    });
    return out;
  }
  function peopleCount(c){ var ids = {}; holders(c).forEach(function(h){ ids[h.row.id] = 1; }); return Object.keys(ids).length; }
  function queueSave(){
    clearTimeout(saveT);
    var el = document.getElementById("rmSaved"); if (el) { el.textContent = "שומר…"; el.className = "rm-saved"; }
    saveT = setTimeout(saveNow, 700);
  }
  function saveNow(){
    clearTimeout(saveT); saveT = null;
    try { saveInstallments(); } catch (e) { console.error(e); toast("השמירה לא הצליחה – נסה שוב", 4000); return; }   // eslint-disable-line no-undef
    var el = document.getElementById("rmSaved"); if (el) { el.textContent = "✓ נשמר"; el.className = "rm-saved ok"; }
  }

  /* ---------- סגנון ---------- */
  function css(){
    if (document.getElementById("rmCss")) return;
    var s = document.createElement("style"); s.id = "rmCss";
    s.textContent = [
      "#rmOv{position:fixed;inset:0;z-index:450;background:#eaeff3;display:none;overflow:auto;direction:rtl;font-family:Rubik,'Segoe UI',Arial,sans-serif;color:#101c30;-webkit-overflow-scrolling:touch}",
      "#rmOv.on{display:block}",
      ".rm-wrap{max-width:1100px;margin:0 auto;padding:18px clamp(12px,3vw,32px) 60px;display:flex;flex-direction:column;gap:16px}",
      ".rm-top{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between}",
      ".rm-crumb{font-size:13px;color:#526078}.rm-crumb b{color:#101c30;font-weight:500}",
      ".rm-h1{margin:4px 0 0;font-family:'Frank Ruhl Libre',Rubik,serif;font-weight:500;font-size:clamp(26px,4vw,34px);color:#0d1829}",
      ".rm-sub{margin:6px 0 0;font-size:14px;color:#526078;max-width:580px;line-height:1.55}",
      ".rm-bar{display:flex;justify-content:space-between;align-items:center;gap:10px}",
      ".rm-x{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:0;background:#fff;color:#0d1829;display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 2px rgba(13,24,41,.08),0 6px 16px rgba(13,24,41,.08)}",
      ".rm-acts{display:flex;flex-wrap:wrap;gap:8px}",
      ".rm-b{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(16,28,48,.18);background:#fff;color:#0d1829;font-size:14.5px;font-weight:500;cursor:pointer;font-family:inherit}",
      ".rm-b.dark{background:#0d1829;color:#f5e6c4;border-color:#0d1829}.rm-b.dark svg{color:#d9b566}",
      ".rm-b.gold{background:#f8edd2;color:#5f4409;border-color:#e6cf97}",
      ".rm-b.go{background:#d9b566;color:#0d1829;border:0;font-weight:600;box-shadow:0 1px 2px rgba(13,24,41,.1),0 6px 16px rgba(217,181,102,.45)}",
      ".rm-b[disabled]{opacity:.5;cursor:default}",
      ".rm-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}",
      ".rm-st{background:#fff;border-radius:16px;padding:13px 15px;box-shadow:0 1px 2px rgba(13,24,41,.06),0 8px 22px rgba(13,24,41,.07)}",
      ".rm-st small{display:block;font-size:12.5px;color:#526078}.rm-st b{display:block;font-family:'Frank Ruhl Libre',Rubik,serif;font-size:27px;font-weight:500;margin:3px 0 1px}",
      ".rm-st.dk{background:#0d1829;color:#f3ead6}.rm-st.dk small{color:#c9cfda}.rm-st.dk b{color:#ecd08d}",
      ".rm-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}",
      ".rm-pill{border-radius:999px;padding:4px 10px;font-size:12.5px;font-weight:500}",
      ".p-ok{background:#e0f0ea;color:#1f5c4a}.p-discuss{background:#fbe6c8;color:#7a4708}.p-same{background:#edf1f5;color:#3c4960}",
      ".rm-fbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}",
      ".rm-f{min-height:40px;padding:0 14px;border-radius:999px;font-size:13.5px;cursor:pointer;background:#fff;color:#3c4960;border:1px solid rgba(16,28,48,.16);font-family:inherit}",
      ".rm-f.on{background:#0d1829;color:#f5e6c4;border-color:#0d1829;font-weight:500}",
      ".rm-q{display:flex;align-items:center;gap:6px;background:#fff;border:1px solid rgba(16,28,48,.16);border-radius:999px;padding:0 6px 0 12px;min-height:40px;flex:1 1 180px;max-width:280px}",
      ".rm-q input{border:0;outline:0;background:transparent;font-size:14px;width:100%;font-family:inherit;color:#101c30}",
      ".rm-q button{border:0;background:transparent;color:#526078;cursor:pointer;width:30px;height:30px;display:flex;align-items:center;justify-content:center}",
      ".rm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(320px,100%),1fr));gap:14px}",
      ".rm-card{border-radius:18px;padding:15px;display:flex;flex-direction:column;gap:11px;box-shadow:0 1px 2px rgba(13,24,41,.06),0 8px 22px rgba(13,24,41,.08);border:1px solid rgba(16,28,48,.06);transition:transform .18s ease,box-shadow .18s ease}",
      ".rm-card:hover{transform:translateY(-2px);box-shadow:0 2px 4px rgba(13,24,41,.06),0 14px 30px rgba(13,24,41,.12)}",
      "@media (prefers-reduced-motion: reduce){.rm-card{transition:none}.rm-card:hover{transform:none}}",
      ".rm-ch{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}",
      ".rm-ch h3{margin:0;font-family:'Frank Ruhl Libre',Rubik,serif;font-weight:500;font-size:21px;color:#0d1829}",
      ".rm-ch small{display:block;font-size:12.5px;color:#526078;margin-top:3px}",
      ".rm-diff{white-space:nowrap;border-radius:999px;padding:5px 11px;font-size:12.5px;font-weight:600;background:rgba(255,255,255,.85);color:#526078;unicode-bidi:isolate}",
      ".rm-diff.up{background:#0d1829;color:#ecd08d}.rm-diff.down{background:#fae6df;color:#8a3a1f}",
      ".rm-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
      ".rm-cur{background:rgba(255,255,255,.7);border-radius:12px;padding:9px 12px}",
      ".rm-cur small,.rm-in small{display:block;font-size:12px;color:#526078}",
      ".rm-cur b{display:block;font-size:19px;font-weight:600;margin-top:2px}",
      ".rm-in{background:#fff;border-radius:12px;padding:9px 12px;border:1px solid rgba(16,28,48,.14);display:block;cursor:text}",
      ".rm-in input{width:100%;border:0;padding:0;margin-top:2px;font-size:19px;font-weight:600;color:#0d1829;background:transparent;font-family:inherit;outline:0}",
      ".rm-in:focus-within{outline:2px solid #d9b566;outline-offset:1px}",
      ".rm-dec{display:flex;gap:6px}",
      ".rm-dec button{flex:1;min-height:42px;border-radius:10px;font-size:13.5px;cursor:pointer;font-weight:500;background:rgba(255,255,255,.75);color:#3c4960;border:1px solid rgba(16,28,48,.14);font-family:inherit}",
      ".rm-dec button.on.ok{background:#2f7d66;border-color:#2f7d66;color:#fff}.rm-dec button.on.discuss{background:#c77712;border-color:#c77712;color:#fff}.rm-dec button.on.same{background:#526078;border-color:#526078;color:#fff}",
      ".rm-note small{display:block;font-size:12px;color:#526078;margin-bottom:4px}",
      ".rm-note textarea,.rm-gen textarea{width:100%;box-sizing:border-box;border:1px solid rgba(16,28,48,.14);border-radius:12px;padding:9px 12px;font-size:14px;line-height:1.5;resize:vertical;background:#fff;color:#101c30;font-family:inherit;min-height:58px}",
      ".rm-note textarea:focus,.rm-gen textarea:focus{outline:2px solid #d9b566;outline-offset:1px}",
      ".rm-foot{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12.5px;color:#526078}",
      ".rm-mgr{border-radius:12px;padding:9px 11px;font-size:13px;line-height:1.5;display:flex;flex-direction:column;gap:6px}",
      ".rm-mgr .t{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600}",
      ".rm-mgr button{border:0;background:rgba(255,255,255,.8);border-radius:9px;min-height:34px;padding:0 10px;font-size:12.5px;cursor:pointer;color:inherit;font-weight:500;font-family:inherit}",
      ".rm-add{align-self:flex-start;min-height:44px;padding:0 16px;border-radius:12px;border:1.5px dashed #b9a36e;background:transparent;color:#785711;font-size:14.5px;font-weight:500;cursor:pointer;font-family:inherit}",
      ".rm-box{background:#fff;border-radius:18px;padding:18px 20px;box-shadow:0 1px 2px rgba(13,24,41,.06),0 10px 26px rgba(13,24,41,.08);display:flex;flex-direction:column;gap:10px}",
      ".rm-box h2{margin:0;font-family:'Frank Ruhl Libre',Rubik,serif;font-weight:500;font-size:22px;color:#0d1829}",
      ".rm-box p{margin:0;font-size:14px;line-height:1.6;color:#3c4960}",
      ".rm-after{display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between}",
      ".rm-saved{font-size:12.5px;color:#526078;min-width:60px}.rm-saved.ok{color:#2f7d66}",
      ".rm-empty{background:#fff;border-radius:18px;padding:30px 20px;text-align:center;color:#526078;line-height:1.6}",
      ".rm-hist{font-size:13px;color:#3c4960;display:flex;flex-direction:column;gap:6px}",
      ".rm-hist div{background:#f4f7fa;border-radius:10px;padding:8px 11px}",
      ".rm-mask{position:fixed;inset:0;z-index:520;background:rgba(16,28,48,.45);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Rubik,'Segoe UI',Arial,sans-serif}",
      ".rm-dlg{background:#fff;border-radius:20px;max-width:620px;width:100%;max-height:90vh;overflow:auto;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 40px rgba(0,0,0,.25);color:#101c30}",
      ".rm-dlg h3{margin:0;font-family:'Frank Ruhl Libre',Rubik,serif;font-weight:500;font-size:22px}",
      ".rm-dlg .mut{font-size:13px;color:#526078;line-height:1.55}",
      ".rm-dlg label.fl{display:flex;flex-direction:column;gap:5px;font-size:13px;font-weight:500;color:#3c4960}",
      ".rm-dlg select,.rm-dlg input[type=text],.rm-dlg input[type=tel]{min-height:44px;border-radius:11px;border:1px solid rgba(16,28,48,.18);padding:0 10px;font-size:15px;font-family:inherit;background:#fff;color:#101c30}",
      ".rm-rg{border:1px solid rgba(16,28,48,.1);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}",
      ".rm-rg .h{display:flex;justify-content:space-between;gap:8px;font-weight:600}",
      ".rm-emp{display:flex;gap:9px;align-items:flex-start;font-size:13.5px;line-height:1.45;cursor:pointer}",
      ".rm-emp input{width:18px;height:18px;margin-top:2px;flex:0 0 auto}",
      ".rm-emp small{display:block;color:#526078;font-size:12px}",
      ".rm-emp.dis{cursor:default;color:#526078}",
      ".rm-warn{background:#fae6df;color:#7d2e16;border-radius:10px;padding:8px 10px;font-size:12.5px;line-height:1.5}",
      ".rm-info{background:#f4f7fa;border-radius:10px;padding:9px 11px;font-size:13px;line-height:1.55}",
      ".rm-lnk{display:flex;gap:8px;align-items:center;background:#f4f7fa;border-radius:11px;padding:8px 10px;font-size:12.5px;direction:ltr;word-break:break-all}",
      ".rm-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-start}",
      "@media (max-width:560px){.rm-b{flex:1 1 auto;justify-content:center}.rm-acts{width:100%}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  /* ---------- מסך הישיבה ---------- */
  function ov(){
    var el = document.getElementById("rmOv");
    if (!el) {
      el = document.createElement("div"); el.id = "rmOv"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "תעריפון תפקידים – ישיבה עם המנהל");
      document.body.appendChild(el);
      el.addEventListener("click", onClick);
      el.addEventListener("input", onInput);
      el.addEventListener("keydown", function(e){ if (e.key === "Escape" && !document.querySelector(".rm-mask")) close(); });
    }
    return el;
  }
  function open(){
    css(); M();
    var el = ov(); el.classList.add("on");
    try { document.body.style.overflow = "hidden"; } catch (e) {}
    render();
    el.scrollTop = 0;
    watchLink();
  }
  function close(){
    if (saveT) saveNow();
    var el = document.getElementById("rmOv"); if (el) el.classList.remove("on");
    try { document.body.style.overflow = ""; } catch (e) {}
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    try { renderStaff(); } catch (e) {}   // eslint-disable-line no-undef
  }

  function totals(){
    var C = cat(), cur = 0, nw = 0, c = { ok: 0, discuss: 0, same: 0 }, emp = 0;
    C.forEach(function(x){
      var n = peopleCount(x), p = propOf(x), st = item(x).s;
      emp += n; cur += curOf(x) * n; nw += (p == null ? curOf(x) : p) * n;
      if (c[st] !== undefined) c[st]++;
    });
    return { cur: cur, nw: nw, emp: emp, c: c, n: C.length };
  }
  function mgrDec(c){ return LINK && LINK.dec ? LINK.dec[key(c)] || null : null; }
  function cardHtml(c, i){
    var it = item(c), cur = curOf(c), p = propOf(c), n = peopleCount(c), d = p == null ? 0 : p - cur;
    var diff = (p == null || d === 0) ? '<span class="rm-diff">ללא שינוי</span>'
      : '<span class="rm-diff ' + (d > 0 ? "up" : "down") + '" dir="ltr">' + signed(d) + (cur ? " (" + (d > 0 ? "+" : "−") + Math.abs(Math.round(d / cur * 100)) + "%)" : "") + '</span>';
    var md = mgrDec(c), mh = "";
    if (md && (md.d || md.note || md.sug != null)) {
      var t = MD[md.d] || ["הערת המנהל", "#edf1f5", "#3c4960"];
      mh = '<div class="rm-mgr" style="background:' + t[1] + ';color:' + t[2] + '"><div class="t"><span>' + ic("user", 15) + ' ' + esc(t[0]) + (md.sug != null ? ' · מציע ' + money(md.sug) : '') + '</span>' +
        '<button type="button" data-a="adopt" data-k="' + esc(key(c)) + '">להעתיק אליי</button></div>' + (md.note ? '<div>' + esc(md.note) + '</div>' : '') + '</div>';
    }
    var dec = ["ok", "discuss", "same"].map(function(k){ return '<button type="button" class="' + k + (it.s === k ? " on" : "") + '" aria-pressed="' + (it.s === k) + '" data-a="st" data-v="' + k + '" data-k="' + esc(key(c)) + '">' + ST[k] + '</button>'; }).join("");
    return '<article class="rm-card" style="background:' + TINTS[i % TINTS.length] + '">' +
      '<div class="rm-ch"><div><h3>' + esc(norm(c.name)) + '</h3><small>' + (n ? n + (n === 1 ? " עובד" : " עובדים") + " · " + money(cur * n) + " בחודש" : "אין עובדים בתפקיד בפעימה הזו") + '</small></div>' + diff + '</div>' +
      '<div class="rm-two"><div class="rm-cur"><small>תעריף נוכחי</small><b>' + money(cur) + '</b></div>' +
      '<label class="rm-in"><small>תעריף מוצע (₪)</small><input type="text" inputmode="numeric" data-f="p" data-k="' + esc(key(c)) + '" value="' + esc(it.p) + '" placeholder="ללא שינוי" aria-label="תעריף מוצע ל' + esc(norm(c.name)) + '"></label></div>' +
      '<div class="rm-dec" role="group" aria-label="החלטה">' + dec + '</div>' + mh +
      '<label class="rm-note"><small>הערות מהישיבה</small><textarea rows="2" data-f="n" data-k="' + esc(key(c)) + '" placeholder="למשל: לבדוק שוב אחרי פסח">' + esc(it.n) + '</textarea></label>' +
      '<div class="rm-foot"><span>' + (c.from ? "בתוקף מ־ " + esc(c.from) : "לא נרשם ממתי בתוקף") + '</span>' + (it.at ? '<span>עודכן ' + esc(new Date(it.at).toLocaleDateString("he-IL")) + '</span>' : '') + '</div>' +
      '</article>';
  }
  function linkBar(){
    if (!LINK) return "";
    var sub = LINK.status === "submitted", seen = LINK.seenAt;
    var t = sub ? "המנהל שלח את ההערות שלו" + (LINK.approver ? " (" + esc(LINK.approver) + ")" : "") + " · " + new Date(LINK.submittedAt).toLocaleDateString("he-IL")
      : (Date.now() > (LINK.expiresAt || 0) ? "הקישור למנהל פג תוקף" : seen ? "המנהל פתח את הקישור · " + new Date(seen).toLocaleDateString("he-IL") : "נשלח קישור למנהל · עוד לא נפתח");
    return '<div class="rm-info" style="background:' + (sub ? "#e0f0ea" : "#f8edd2") + '">' + ic("link", 15) + ' ' + t + (LINK.general ? '<div style="margin-top:4px"><b>הערה כללית של המנהל:</b> ' + esc(LINK.general) + '</div>' : '') + '</div>';
  }
  function render(){
    var el = ov(), C = cat(), T = totals(), m = M();
    var q = norm(UI.q);
    var list = C.map(function(c, i){ return { c: c, i: i }; }).filter(function(x){
      if (UI.filter !== "all" && item(x.c).s !== UI.filter) return false;
      if (q && norm(x.c.name).indexOf(q) < 0) return false;
      return true;
    });
    var f = [["all", "הכל"], ["discuss", "לדיון"], ["ok", "מאושר"], ["same", "ללא שינוי"]].map(function(x){ return '<button type="button" class="rm-f' + (UI.filter === x[0] ? " on" : "") + '" data-a="flt" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join("");
    var okN = okList().length;
    var hist = m.history.slice(-3).reverse().map(function(h){ return '<div><b>' + esc(new Date(h.at).toLocaleDateString("he-IL")) + ':</b> ' + h.changes.map(function(x){ return esc(x.name) + " " + money(x.from) + " ← " + money(x.to); }).join(" · ") + (h.raised ? " · העלאת שכר ל-" + h.raised + " שורות עובד" : "") + '</div>'; }).join("");
    el.innerHTML = '<div class="rm-wrap">' +
      '<div class="rm-bar"><div class="rm-crumb">צוות ותורנים › <b>תעריפון תפקידים</b></div><button type="button" class="rm-x" data-a="close" aria-label="סגירה">' + ic("x", 20) + '</button></div>' +
      '<div class="rm-top"><div><h1 class="rm-h1">תעריפון תפקידים</h1>' +
      '<p class="rm-sub">מצב ישיבה עם המנהל: לכל תפקיד אפשר לרשום תעריף מוצע, לסמן החלטה ולכתוב הערה. שום סכום של עובד לא משתנה עד שלוחצים "אישור השינויים".</p></div>' +
      '<div class="rm-acts"><button type="button" class="rm-b dark" data-a="pdf">' + ic("pdf") + 'ייצוא PDF</button>' +
      '<button type="button" class="rm-b" data-a="xls"><span style="color:#2f7d66;display:flex">' + ic("xls") + '</span>ייצוא Excel</button>' +
      '<button type="button" class="rm-b gold" data-a="link">' + ic("link") + 'קישור למנהל</button></div></div>' +
      linkBar() +
      (C.length ? '<section class="rm-sum" aria-label="סיכום">' +
        '<div class="rm-st"><small>תפקידים בתעריפון</small><b>' + T.n + '</b><small>' + T.emp + ' עובדים משויכים בפעימה הפתוחה</small></div>' +
        '<div class="rm-st"><small>עלות חודשית היום</small><b>' + money(T.cur) + '</b><small>לפי התעריפים הנוכחיים</small></div>' +
        '<div class="rm-st dk"><small>עלות חודשית לפי ההצעות</small><b>' + money(T.nw) + '</b><small><span dir="ltr" style="unicode-bidi:isolate">' + signed(T.nw - T.cur) + '</span> בחודש</small></div>' +
        '<div class="rm-st"><small>מצב הישיבה</small><div class="rm-pills"><span class="rm-pill p-ok">' + T.c.ok + ' מאושר</span><span class="rm-pill p-discuss">' + T.c.discuss + ' לדיון</span><span class="rm-pill p-same">' + T.c.same + ' ללא שינוי</span></div></div>' +
        '</section>' +
        '<div class="rm-fbar" role="group" aria-label="סינון">' + f + '<label class="rm-q">' + ic("search", 16) + '<input type="search" data-f="q" value="' + esc(UI.q) + '" placeholder="חיפוש תפקיד" aria-label="חיפוש תפקיד">' + (UI.q ? '<button type="button" data-a="clrq" aria-label="ניקוי החיפוש">' + ic("x", 14) + '</button>' : '') + '</label></div>' +
        (list.length ? '<section class="rm-grid" aria-label="תפקידים">' + list.map(function(x){ return cardHtml(x.c, x.i); }).join("") + '</section>' : '<div class="rm-empty">אין תפקידים שמתאימים לסינון.</div>')
        : '<div class="rm-empty">התעריפון עוד ריק. מוסיפים תפקידים ב"עריכת התעריפון", ואז חוזרים לכאן לישיבה.</div>') +
      '<button type="button" class="rm-add" data-a="catalog">' + ic("edit", 16) + ' עריכת התעריפון / הוספת תפקיד</button>' +
      '<section class="rm-box rm-gen"><h2>הערות כלליות מהישיבה</h2><textarea rows="3" data-f="g" placeholder="דברים כלליים שעלו בישיבה">' + esc(m.general) + '</textarea></section>' +
      '<section class="rm-box"><div class="rm-after"><div style="flex:1 1 380px;display:flex;flex-direction:column;gap:6px"><h2>אחרי הישיבה</h2>' +
      '<p>"אישור השינויים" מעדכן את התעריפון רק לתפקידים שסומנו <b>מאושר</b>. עובדים חדשים יקבלו את התעריף החדש. לעובדים הקיימים נפתחת רשימה לבחירה, וכל מי שתסמן מקבל "העלאת שכר" מהחודש שנבחר בלבד, בלי לגעת בחודשים שכבר עברו. תפקידים שנשארו <b>לדיון</b> נשמרים עם ההערות לישיבה הבאה.</p></div>' +
      '<div class="rm-acts" style="align-items:center"><span class="rm-saved" id="rmSaved"></span><button type="button" class="rm-b" data-a="save">' + ic("save", 16) + 'שמירה</button>' +
      '<button type="button" class="rm-b go" data-a="apply"' + (okN ? "" : " disabled") + '>' + ic("check", 16) + 'אישור השינויים (' + okN + ')</button></div></div>' +
      (hist ? '<div class="rm-hist"><b style="font-size:13px">שינויים אחרונים שאושרו</b>' + hist + '</div>' : '') + '</section>' +
      '</div>';
  }
  function findC(k){ return cat().filter(function(c){ return key(c) === k; })[0] || null; }
  function onInput(e){
    var t = e.target, f = t.getAttribute && t.getAttribute("data-f");
    if (!f) return;
    if (f === "q") { UI.q = t.value; var pos = t.selectionStart; render(); var q = document.querySelector('#rmOv [data-f="q"]'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (x) {} } return; }
    if (f === "g") { M().general = t.value.slice(0, 3000); M().updatedAt = Date.now(); queueSave(); return; }
    var c = findC(t.getAttribute("data-k")); if (!c) return;
    if (f === "n") { setItem(c, { n: t.value.slice(0, 1500) }); return; }
    if (f === "p") {
      var it = item(c), v = t.value, p = num(v);
      var st = it.s;
      if (String(v).trim() === "") st = it.s === "ok" ? "same" : it.s;
      else if (it.s === "same" && !isNaN(p) && p !== curOf(c)) st = "discuss";
      setItem(c, { p: v.slice(0, 12), s: st });
      refreshCard(t, c);
    }
  }
  /* עדכון החלק העליון של הכרטיס והסיכום בלי לבנות מחדש את השדה שמקלידים בו */
  function refreshCard(input, c){
    var card = input.closest(".rm-card"); if (!card) return;
    var i = Array.prototype.indexOf.call(card.parentNode.children, card);
    var tmp = document.createElement("div"); tmp.innerHTML = cardHtml(c, 0);
    var nd = tmp.querySelector(".rm-diff"), od = card.querySelector(".rm-diff"); if (nd && od) od.replaceWith(nd);
    var nb = tmp.querySelector(".rm-dec"), ob = card.querySelector(".rm-dec"); if (nb && ob) ob.replaceWith(nb);
    var T = totals(), sum = document.querySelector("#rmOv .rm-sum");
    if (sum) {
      var tmp2 = document.createElement("div"); var keepQ = UI.q;
      tmp2.innerHTML = '<div class="rm-st dk"><small>עלות חודשית לפי ההצעות</small><b>' + money(T.nw) + '</b><small><span dir="ltr" style="unicode-bidi:isolate">' + signed(T.nw - T.cur) + '</span> בחודש</small></div>';
      var dk = sum.querySelector(".rm-st.dk"); if (dk) dk.replaceWith(tmp2.firstChild);
      var pills = sum.querySelector(".rm-pills"); if (pills) pills.innerHTML = '<span class="rm-pill p-ok">' + T.c.ok + ' מאושר</span><span class="rm-pill p-discuss">' + T.c.discuss + ' לדיון</span><span class="rm-pill p-same">' + T.c.same + ' ללא שינוי</span>';
      UI.q = keepQ;
    }
    var ab = document.querySelector('#rmOv [data-a="apply"]'); if (ab) { var n = okList().length; ab.disabled = !n; ab.innerHTML = ic("check", 16) + 'אישור השינויים (' + n + ')'; }
    void i;
  }
  function onClick(e){
    var b = e.target.closest("[data-a]"); if (!b || !document.getElementById("rmOv").contains(b)) return;
    var a = b.getAttribute("data-a");
    if (a === "close") return close();
    if (a === "flt") { UI.filter = b.getAttribute("data-v"); return render(); }
    if (a === "clrq") { UI.q = ""; return render(); }
    if (a === "st") { var c = findC(b.getAttribute("data-k")); if (!c) return; var v = b.getAttribute("data-v"); var it = item(c); var patch = { s: v }; if (v === "same") patch.p = ""; void it; setItem(c, patch); return render(); }
    if (a === "adopt") return adopt(b.getAttribute("data-k"));
    if (a === "save") { saveNow(); toast("נשמר"); return; }
    if (a === "pdf") return makePdf(b);
    if (a === "xls") return makeXls(b);
    if (a === "link") return linkDlg();
    if (a === "apply") return applyDlg();
    if (a === "catalog") { close(); try { openRoleCatalogModal(); } catch (x) {} return; }   // eslint-disable-line no-undef
  }
  function adopt(k){
    var c = findC(k), md = c && mgrDec(c); if (!md) return;
    var it = item(c), patch = {};
    if (md.sug != null) patch.p = String(md.sug);
    if (md.d === "ok") patch.s = "ok"; else if (md.d === "q") patch.s = "discuss"; else if (md.d === "no") { patch.s = "same"; patch.p = ""; }
    if (md.note && it.n.indexOf(md.note) < 0) patch.n = (it.n ? it.n + "\n" : "") + "המנהל: " + md.note;
    setItem(c, patch); render(); toast("הוכנס להחלטה שלך – אפשר לשנות");
  }

  /* ---------- אישור השינויים ---------- */
  function okList(){ return cat().filter(function(c){ var p = propOf(c); return item(c).s === "ok" && p != null && p >= 0 && p !== curOf(c); }); }
  function monthOpts(){
    var idx = inst(), meta = null, cnt = 0;
    try { meta = instMeta(idx); cnt = meta ? (parseInt(meta.count, 10) || 0) : 0; } catch (e) {}   // eslint-disable-line no-undef
    if (!cnt) { instRows().forEach(function(r){ [r].concat(r.extraRoles || []).forEach(function(x){ try { cnt = Math.max(cnt, roleStartMonth(x) + Math.ceil(roleMonthCount(x)) - 1); } catch (e) {} }); }); }   // eslint-disable-line no-undef
    var o = [];
    for (var m = 2; m <= cnt; m++) { var lb = ""; try { lb = instMonthLabel(idx, m); } catch (e) {} o.push({ v: String(m), t: (lb || "חודש " + m) + " (חודש " + m + " בפעימה)" }); }   // eslint-disable-line no-undef
    o.push({ v: "next", t: "מהפעימה הבאה (לא משנה את הפעימה הזו)" });
    return o;
  }
  /* מה יקרה לשורת תפקיד אחת אם ההעלאה מתחילה בחודש fm */
  function planFor(h, rate, fm){
    var r = h.r, st = 1, last = 1, cur = 0;
    try { st = roleStartMonth(r); last = st + Math.ceil(roleMonthCount(r)) - 1; cur = roleRateForMonth(r, last); } catch (e) { cur = parseFloat(r.monthly) || 0; }   // eslint-disable-line no-undef
    var frozen = false; try { frozen = isStaffFrozen(h.row) || !!h.row.paid; } catch (e) { frozen = !!h.row.paid; }   // eslint-disable-line no-undef
    var fut = []; try { fut = staffFutureMatches(h.row, h.roleIdx, inst()); } catch (e) {}   // eslint-disable-line no-undef
    var p = { h: h, cur: cur, rate: rate, frozen: frozen, fut: fut, from: null, txt: "" };
    if (frozen) { p.txt = "שולם – הסכום נעול ולא ישתנה"; return p; }
    if (fm !== "next") {
      var f = parseInt(fm, 10);
      if (f <= last) p.from = Math.max(f, st, 2);
    }
    var parts = [];
    if (p.from) { var lb = ""; try { lb = instMonthLabel(inst(), p.from); } catch (e) {} parts.push("מ" + (lb || "חודש " + p.from) + ": " + money(cur) + " ← " + money(rate)); }   // eslint-disable-line no-undef
    else if (fm !== "next") parts.push("בפעימה הזו אין חודש שמתאים – לא משתנה");
    if (fut.length) parts.push("ב" + (fut.length === 1 ? "פעימה הבאה" : fut.length + " פעימות הבאות") + " שעוד לא שולמו: " + money(rate));
    else if (fm === "next") parts.push("אין לו שורה בפעימה הבאה – יקבל את התעריף כשיתווסף מהתעריפון");
    p.txt = parts.join(" · ");
    return p;
  }
  var APPLY = null;
  function applyDlg(){
    var L = okList(); if (!L.length) return;
    var mo = monthOpts();
    APPLY = { fm: mo.length > 1 ? mo[0].v : "next", off: {} };
    drawApply();
  }
  function drawApply(){
    var L = okList(), mo = monthOpts(), fm = APPLY.fm;
    var groups = L.map(function(c){
      var rate = propOf(c), hs = holders(c);
      var rows = hs.map(function(h, j){
        var p = planFor(h, rate, fm), id = key(c) + "_" + h.row.id + "_" + h.roleIdx;
        var lower = !p.frozen && rate <= p.cur;
        var same = !p.frozen && rate === p.cur;
        var def = !p.frozen && !lower && !same;
        var on = APPLY.off[id] === undefined ? def : !APPLY.off[id];
        if (APPLY.off[id] === undefined) APPLY.off[id] = !def;
        return '<label class="rm-emp' + (p.frozen || same ? " dis" : "") + '"><input type="checkbox" data-emp="' + esc(id) + '"' + (on && !p.frozen && !same ? " checked" : "") + (p.frozen || same ? " disabled" : "") + '><span><b>' + esc(h.row.name) + '</b>' + (h.roleIdx >= 0 ? " (תפקיד נוסף)" : "") + ' · היום ' + money(p.cur) +
          '<small>' + (same ? "כבר בתעריף הזה" : esc(p.txt)) + '</small>' + (lower ? '<small style="color:#a8341d">התעריף החדש נמוך או שווה למה שהוא מקבל היום – לא מסומן</small>' : '') + '</span></label>';
        void j;
      }).join("");
      return '<div class="rm-rg"><div class="h"><span>' + esc(norm(c.name)) + '</span><span>' + money(curOf(c)) + ' ← ' + money(rate) + '</span></div>' +
        (rows || '<div class="mut">אין עובדים בתפקיד בפעימה הפתוחה. רק התעריפון יתעדכן.</div>') + '</div>';
    }).join("");
    dlg('<h3>אישור השינויים</h3>' +
      '<div class="mut">התעריפון יתעדכן ל-' + L.length + (L.length === 1 ? " תפקיד" : " תפקידים") + '. לעובדים הקיימים – רק מי שמסומן כאן מקבל העלאת שכר. חודשים שכבר עברו ושורות ששולמו לא משתנים.</div>' +
      '<label class="fl">ההעלאה לעובדים הקיימים מתחילה<select data-d="fm">' + mo.map(function(o){ return '<option value="' + o.v + '"' + (o.v === fm ? " selected" : "") + '>' + esc(o.t) + '</option>'; }).join("") + '</select></label>' +
      groups +
      '<div class="rm-row"><button type="button" class="rm-b go" data-d="do">' + ic("check", 16) + 'עדכון</button><button type="button" class="rm-b" data-d="x">ביטול</button></div>', function(t, root){
      var d = t.getAttribute("data-d");
      if (d === "x") return undlg();
      if (d === "do") return doApply();
      if (t.hasAttribute("data-emp")) { APPLY.off[t.getAttribute("data-emp")] = !t.checked; }
    }, function(t){
      if (t.getAttribute("data-d") === "fm") { APPLY.fm = t.value; drawApply(); }
      else if (t.hasAttribute("data-emp")) APPLY.off[t.getAttribute("data-emp")] = !t.checked;
    });
  }
  function doApply(){
    var L = okList(); if (!L.length) return undlg();
    var fm = APPLY.fm, changes = [], raised = 0, label = "";
    label = heb(false) || new Date().toLocaleDateString("he-IL");
    var plans = [];
    L.forEach(function(c){
      var rate = propOf(c);
      holders(c).forEach(function(h){
        var id = key(c) + "_" + h.row.id + "_" + h.roleIdx;
        if (APPLY.off[id]) return;
        var p = planFor(h, rate, fm);
        if (p.frozen || rate === p.cur) return;
        plans.push(p);
      });
    });
    var msg = "לעדכן את התעריפון ל-" + L.length + (L.length === 1 ? " תפקיד" : " תפקידים") + (plans.length ? " ולתת העלאת שכר ל-" + plans.length + (plans.length === 1 ? " שורת עובד" : " שורות עובד") : " (בלי שינוי לעובדים קיימים)") + "?";
    var run = function(){
      try {
        plans.forEach(function(p){
          var r = p.h.r;
          if (p.from) {
            r.raises = (r.raises || []).filter(function(x){ return x && x.fromMonth !== p.from; });
            r.raises.push({ fromMonth: p.from, monthly: p.rate });
            r.raises.sort(function(a, b){ return a.fromMonth - b.fromMonth; });
          }
          p.fut.forEach(function(f){ f.obj.monthly = p.rate; });
          if (p.from || p.fut.length) raised++;
        });
        var m = M();
        L.forEach(function(c){
          var rate = propOf(c), it = item(c);
          changes.push({ name: norm(c.name), from: curOf(c), to: rate, note: it.n || "" });
          c.monthly = rate; c.from = label;
          delete m.items[key(c)];
        });
        m.history.push({ at: Date.now(), changes: changes, raised: raised });
        if (m.history.length > 40) m.history = m.history.slice(-40);
        m.updatedAt = Date.now();
        saveNow();
        try { renderRoleCatalogDatalist(); } catch (e) {}   // eslint-disable-line no-undef
        try { renderPayment(); } catch (e) {}               // eslint-disable-line no-undef
        try { renderAccountantReport(); } catch (e) {}      // eslint-disable-line no-undef
        undlg(); render();
        toast("התעריפון עודכן" + (raised ? " · העלאת שכר ל-" + raised + " שורות עובד" : ""), 4000);
      } catch (e) { console.error(e); toast("משהו השתבש בעדכון – לא נשמר. נסה שוב", 5000); }
    };
    try { openConfirmModal(msg, run, { yesLabel: "עדכון", icon: "check" }); } catch (e) { run(); }   // eslint-disable-line no-undef
  }

  /* ---------- חלון קטן בתוך המסך ---------- */
  var DLG = null;
  function dlg(html, onclick, onchange){
    undlg();
    var m = document.createElement("div"); m.className = "rm-mask";
    m.innerHTML = '<div class="rm-dlg" role="dialog" aria-modal="true">' + html + '</div>';
    m.addEventListener("click", function(e){ if (e.target === m) return undlg(); var t = e.target.closest("[data-d],[data-emp]"); if (t && onclick) onclick(t, m); });
    m.addEventListener("change", function(e){ if (onchange) onchange(e.target, m); });
    m.addEventListener("keydown", function(e){ if (e.key === "Escape") { e.stopPropagation(); undlg(); } });
    document.body.appendChild(m); DLG = m;
    var f = m.querySelector("select,input,button"); if (f) try { f.focus(); } catch (e) {}
  }
  function undlg(){ if (DLG) { DLG.remove(); DLG = null; } }

  /* ---------- ייצוא ---------- */
  function fname(ext){ return "תעריפון תפקידים - ישיבה עם המנהל - " + new Date().toLocaleDateString("he-IL").replace(/[./]/g, "-") + "." + ext; }
  function hebDate(){ var h = heb(true); return (h ? h + " · " : "") + new Date().toLocaleDateString("he-IL"); }
  function rowsForExport(){
    return cat().map(function(c){
      var it = item(c), p = propOf(c), n = peopleCount(c), md = mgrDec(c);
      return { name: norm(c.name), n: n, cur: curOf(c), p: p, d: p == null ? 0 : p - curOf(c), s: it.s, note: it.n || "", mgr: md };
    });
  }
  function pdfHtml(){
    var R = rowsForExport(), T = totals(), m = M();
    var chip = function(s){ var c = { ok: ["#e0f0ea", "#1f5c4a"], discuss: ["#fbe6c8", "#7a4708"], same: ["#edf1f5", "#3c4960"] }[s] || ["#edf1f5", "#3c4960"]; return '<span style="background:' + c[0] + ';color:' + c[1] + ';border-radius:99px;padding:2px 9px;font-size:11px;font-weight:600;white-space:nowrap">' + ST[s] + '</span>'; };
    var line = '<div style="border-bottom:1px dotted #b8c1ce;height:16px"></div>';
    var th = function(t, w, al){ return '<th style="width:' + w + ';text-align:' + (al || "center") + ';padding:8px 6px;font-weight:500;background:#0d1829;color:#f5e6c4;font-size:12px">' + t + '</th>'; };
    var td = function(t, al, x){ return '<td style="text-align:' + (al || "center") + ';padding:8px 6px;border-bottom:1px solid #dfe4ea;vertical-align:middle;' + (x || "") + '">' + t + '</td>'; };
    var body = R.map(function(r, i){
      var bg = i % 2 ? "background:#fbf8f1;" : "";
      var note = esc(r.note).replace(/\n/g, "<br>");
      if (r.mgr && r.mgr.note) note += (note ? "<br>" : "") + '<span style="color:#785711">המנהל: ' + esc(r.mgr.note) + '</span>';
      return '<tr style="' + bg + 'page-break-inside:avoid">' + td('<b>' + esc(r.name) + '</b>', "right", bg) + td(r.n, "", bg) + td(money(r.cur), "", bg) +
        td(r.p == null || r.d === 0 ? '<span style="color:#526078">—</span>' : '<b>' + money(r.p) + '</b><div style="font-size:10.5px;color:#785711;font-weight:500" dir="ltr">' + signed(r.d) + '</div>', "", bg) +
        td(chip(r.s), "", bg) + td(note || line, "right", bg + "font-size:11.5px;color:#3c4960;line-height:1.45") + '</tr>';
    }).join("");
    var gen = m.general ? '<div style="font-size:12.5px;line-height:1.6;white-space:pre-wrap">' + esc(m.general) + '</div>' : line + line + line + line;
    var mgrGen = LINK && LINK.general ? '<div style="font-size:12px;color:#785711;margin-top:6px"><b>הערה כללית של המנהל:</b> ' + esc(LINK.general) + '</div>' : "";
    return '<div style="width:728px;padding:20px 22px;box-sizing:border-box;font-family:Rubik,\'Segoe UI\',Arial,sans-serif;color:#101c30;direction:rtl;background:#fff">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #d9b566;padding-bottom:12px;margin-bottom:16px">' +
      '<div><div style="font-size:11.5px;color:#785711;font-weight:500">צוות ותורנים</div><div style="font-family:\'Frank Ruhl Libre\',Rubik,serif;font-size:30px;font-weight:500;color:#0d1829;margin-top:2px">תעריפון תפקידים</div><div style="font-size:12.5px;color:#526078;margin-top:2px">לישיבה עם המנהל · ' + esc(hebDate()) + '</div></div>' +
      '<div style="display:flex;gap:8px"><div style="background:#f4f7fa;border-radius:10px;padding:7px 12px;text-align:center"><div style="font-size:10.5px;color:#526078">היום בחודש</div><div style="font-size:16px;font-weight:600">' + money(T.cur) + '</div></div>' +
      '<div style="background:#0d1829;border-radius:10px;padding:7px 12px;text-align:center"><div style="font-size:10.5px;color:#c9cfda">לפי ההצעות</div><div style="font-size:16px;font-weight:600;color:#ecd08d">' + money(T.nw) + '</div></div></div></div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>' + th("תפקיד", "20%", "right") + th("עובדים", "9%") + th("תעריף היום", "13%") + th("מוצע", "13%") + th("החלטה", "12%") + th("הערות", "33%", "right") + '</tr></thead><tbody>' + body + '</tbody>' +
      '<tfoot><tr><td style="text-align:right;padding:9px 6px;font-weight:700;border-top:2px solid #0d1829">סה״כ בחודש</td><td style="text-align:center;padding:9px 6px;font-weight:600;border-top:2px solid #0d1829">' + T.emp + '</td><td style="text-align:center;padding:9px 6px;font-weight:600;border-top:2px solid #0d1829">' + money(T.cur) + '</td><td style="text-align:center;padding:9px 6px;font-weight:700;border-top:2px solid #0d1829">' + money(T.nw) + '</td><td style="text-align:center;padding:9px 6px;font-weight:600;color:#785711;border-top:2px solid #0d1829" dir="ltr">' + signed(T.nw - T.cur) + '</td><td style="padding:9px 6px;font-size:11px;color:#526078;border-top:2px solid #0d1829">לפי תעריף × מספר העובדים בפעימה הפתוחה</td></tr></tfoot></table>' +
      '<div style="background:#f4f7fa;border-radius:12px;padding:12px 14px;margin-top:16px;page-break-inside:avoid"><div style="font-family:\'Frank Ruhl Libre\',Rubik,serif;font-size:16px;font-weight:500;margin-bottom:6px">הערות כלליות מהישיבה</div>' + gen + mgrGen + '</div>' +
      '<div style="font-size:11px;color:#526078;line-height:1.6;margin-top:10px">שינוי תעריף חל על עובדים חדשים. לעובד קיים השינוי נכנס כהעלאת שכר מהחודש שנקבע, בלי לשנות חודשים שכבר שולמו.</div>' +
      '<div style="display:flex;gap:40px;margin-top:38px;page-break-inside:avoid"><div style="flex:1"><div style="border-bottom:1px solid #101c30;height:34px"></div><div style="font-size:11.5px;color:#526078;margin-top:5px">מנהל המשק</div></div><div style="flex:1"><div style="border-bottom:1px solid #101c30;height:34px"></div><div style="font-size:11.5px;color:#526078;margin-top:5px">אישור המנהל · תאריך</div></div></div>' +
      '</div>';
  }
  async function makePdf(btn){
    if (!cat().length) { toast("התעריפון ריק"); return; }
    if (saveT) saveNow();
    var lbl = btn.innerHTML; btn.disabled = true; btn.textContent = "מכין PDF…";
    try {
      await lcLoadH2P();   // eslint-disable-line no-undef
      try { await document.fonts.ready; } catch (e) {}
      var blob = await html2pdf().set({   // eslint-disable-line no-undef
        margin: [8, 8, 8, 8], image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, backgroundColor: "#ffffff", useCORS: true, scrollX: 0, scrollY: 0 },
        jsPDF: { unit: "mm", format: "a4", orientation: "portrait" }, pagebreak: { mode: ["css", "legacy"] }
      }).from(docPdfPar(pdfHtml()), "string").outputPdf("blob");   // eslint-disable-line no-undef
      await offer(blob, fname("pdf"), "application/pdf");
    } catch (e) { console.error(e); toast("לא הצלחתי להכין את ה-PDF. בדוק חיבור לאינטרנט ונסה שוב", 5000); }
    finally { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = lbl; } }
  }
  async function makeXls(btn){
    if (!cat().length) { toast("התעריפון ריק"); return; }
    if (saveT) saveNow();
    var lbl = btn.innerHTML; btn.disabled = true; btn.textContent = "מכין Excel…";
    try {
      await loadStaffXLSX();   // eslint-disable-line no-undef
      var R = rowsForExport(), T = totals(), m = M();
      var aoa = [["תעריפון תפקידים – ישיבה עם המנהל"], [hebDate()], [],
        ["תפקיד", "עובדים", "תעריף היום", "תעריף מוצע", "הפרש", "החלטה", "הערות", "המנהל (בקישור)", "הערת המנהל"]];
      R.forEach(function(r){
        aoa.push([r.name, r.n, r.cur, r.p == null ? "" : r.p, r.p == null ? "" : r.d, ST[r.s], r.note,
          r.mgr && r.mgr.d ? MD[r.mgr.d][0].replace("המנהל ", "").replace("המנהל: ", "") + (r.mgr.sug != null ? " · מציע " + r.mgr.sug : "") : "", r.mgr && r.mgr.note ? r.mgr.note : ""]);
      });
      aoa.push([]); aoa.push(["סה״כ בחודש", T.emp, T.cur, T.nw, T.nw - T.cur]);
      if (m.general) { aoa.push([]); aoa.push(["הערות כלליות", m.general]); }
      var ws = XLSX.utils.aoa_to_sheet(aoa);   // eslint-disable-line no-undef
      ws["!cols"] = [{ wch: 20 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 11 }, { wch: 40 }, { wch: 16 }, { wch: 30 }];
      ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 6 } }];
      var wb = XLSX.utils.book_new();   // eslint-disable-line no-undef
      wb.Workbook = { Views: [{ RTL: true }] };
      XLSX.utils.book_append_sheet(wb, ws, "תעריפון");   // eslint-disable-line no-undef
      var out = XLSX.write(wb, { bookType: "xlsx", type: "array" });   // eslint-disable-line no-undef
      await offer(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fname("xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    } catch (e) { console.error(e); toast("לא הצלחתי להכין את קובץ ה-Excel. בדוק חיבור לאינטרנט ונסה שוב", 5000); }
    finally { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = lbl; } }
  }
  async function offer(blob, name, type){
    try {
      var file = new File([blob], name, { type: type });
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    var url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 8000);
    toast("הקובץ ירד");
  }

  /* ---------- קישור למנהל ---------- */
  function rnd(n){ var a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789", s = "", b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += a[b[i] % a.length]; return s; }
  function urlOf(id){ return location.origin + "/rates.html#" + id; }
  async function probe(){
    if (OK !== null) return OK;
    if (!isAdmin() || !DB()) return (OK = false);
    try {
      var ref = DB().collection(COL).doc("_probe");
      var s = await ref.get(); if (!s.exists) await ref.set({ probe: true });
      var r = await fetch("https://firestore.googleapis.com/v1/projects/naftali-menael/databases/(default)/documents/" + COL + "/_probe?key=" + encodeURIComponent(firebase.app().options.apiKey));   // eslint-disable-line no-undef
      OK = r.ok;
    } catch (e) { OK = false; }
    return OK;
  }
  function linkId(){ return (M().link && M().link.id) || ""; }
  function watchLink(){
    var id = linkId(); if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    if (!id || !isAdmin() || !DB()) { LINK = null; return; }
    try {
      unsub = DB().collection(COL).doc(id).onSnapshot(function(s){
        LINK = s.exists ? s.data() : null;
        var el = document.getElementById("rmOv"), ae = document.activeElement;
        var typing = ae && el && el.contains(ae) && /^(INPUT|TEXTAREA)$/.test(ae.tagName);
        if (el && el.classList.contains("on") && !typing && !DLG) render();
      }, function(e){ console.warn(e); });
    } catch (e) { console.warn(e); }
  }
  function snapshot(){
    return cat().map(function(c){ var it = item(c), p = propOf(c); return { k: key(c), name: norm(c.name), count: peopleCount(c), cur: curOf(c), p: p, s: it.s, n: String(it.n || "").slice(0, 1500) }; });
  }
  function prefs(){ try { var p = data.uiPrefs || {}; return Object.assign({ name: "", phone: "", email: "" }, p.mgrLink || {}); } catch (e) { return {}; } }   // eslint-disable-line no-undef
  async function linkDlg(){
    if (saveT) saveNow();
    if (!cat().length) { toast("התעריפון ריק"); return; }
    dlg('<h3>קישור למנהל</h3><div class="mut">בודק…</div>');
    var ok = await probe();
    if (!ok) {
      dlg('<h3>קישור למנהל</h3>' +
        '<div class="rm-info"><b>צריך צעד אחד לפני השימוש הראשון.</b> הקישור יעבוד אחרי פרסום חוקי האבטחה המעודכנים ב-Firebase (כמו בקישור לאישור הפעימה). הם מאפשרים למנהל לפתוח רק את התעריפון שנשלח לו ולעדכן בו רק את ההערות וההחלטות שלו.</div>' +
        '<ol class="mut" style="margin:0;padding-right:18px"><li>לחץ "העתקת החוקים".</li><li>פתח את <a href="https://console.firebase.google.com/project/naftali-menael/firestore/rules" target="_blank" rel="noopener">חוקי Firestore בקונסול</a>, מחק את מה שיש, הדבק ולחץ <b>Publish</b>.</li><li>חזור לכאן ולחץ "בדיקה שוב".</li></ol>' +
        '<div class="rm-row"><button type="button" class="rm-b dark" data-d="rules">' + ic("copy", 16) + 'העתקת החוקים</button><button type="button" class="rm-b" data-d="again">בדיקה שוב</button><button type="button" class="rm-b" data-d="x">סגירה</button></div>', async function(t){
        var d = t.getAttribute("data-d");
        if (d === "x") return undlg();
        if (d === "rules") { try { var tx = await (await fetch("/firestore.rules", { cache: "no-store" })).text(); await navigator.clipboard.writeText(tx); toast("החוקים הועתקו – הדבק אותם בקונסול של Firebase ולחץ Publish", 6000); } catch (e) { toast("לא הצלחתי להעתיק – פתח את הקובץ firestore.rules ב-GitHub והעתק משם", 6000); } }
        if (d === "again") { OK = null; linkDlg(); }
      });
      return;
    }
    drawLink();
  }
  function drawLink(){
    var id = linkId(), L = LINK, live = L && L.status === "open" && Date.now() < (L.expiresAt || 0), P = prefs();
    var u = id ? urlOf(id) : "";
    var msg = "שלום" + (P.name ? " " + P.name : "") + ",\nמצורף קישור לתעריפון התפקידים עם ההצעות לעדכון. אפשר לסמן לכל תפקיד מאשר / לדיון / לא מאשר ולכתוב הערה.\n" + u;
    var body = '<h3>קישור למנהל</h3>' +
      '<div class="mut">המנהל רואה רק את התעריפון: התפקידים, מספר העובדים, התעריף של היום, ההצעה וההערות שלך. הוא יכול לסמן ולהעיר בלבד – שום תעריף לא משתנה מהקישור. ההערות שלו יופיעו כאן ליד כל תפקיד.</div>';
    if (live) {
      body += '<div class="rm-lnk">' + esc(u) + '</div>' +
        '<div class="mut">' + (L.seenAt ? "נפתח לאחרונה " + new Date(L.seenAt).toLocaleString("he-IL") : "עוד לא נפתח") + ' · בתוקף עד ' + new Date(L.expiresAt).toLocaleDateString("he-IL") + '</div>' +
        '<label class="fl">שם המנהל (לפתיחת ההודעה)<input type="text" data-d="nm" value="' + esc(P.name) + '"></label>' +
        '<label class="fl">טלפון לוואטסאפ<input type="tel" data-d="ph" value="' + esc(P.phone) + '" dir="ltr"></label>' +
        '<div class="rm-row"><button type="button" class="rm-b" data-d="copy">' + ic("copy", 16) + 'העתקת הקישור</button>' +
        '<button type="button" class="rm-b" data-d="wa">' + ic("wa", 16) + 'וואטסאפ</button>' +
        '<button type="button" class="rm-b" data-d="gm">' + ic("mail", 16) + 'Gmail</button></div>' +
        '<div class="rm-row"><button type="button" class="rm-b dark" data-d="push">עדכון הקישור לפי מה שרשום עכשיו</button><button type="button" class="rm-b" data-d="stop">סגירת הקישור</button><button type="button" class="rm-b" data-d="x">סגירה</button></div>';
    } else {
      body += (L && L.status === "submitted" ? '<div class="rm-info" style="background:#e0f0ea">המנהל שלח את ההערות על הקישור הקודם. אפשר לפתוח קישור חדש אם צריך סבב נוסף.</div>' : '') +
        '<label class="fl">שם המנהל (לפתיחת ההודעה)<input type="text" data-d="nm" value="' + esc(P.name) + '"></label>' +
        '<div class="rm-row"><button type="button" class="rm-b go" data-d="new">' + ic("link", 16) + 'יצירת קישור (בתוקף 14 יום)</button><button type="button" class="rm-b" data-d="x">ביטול</button></div>';
    }
    dlg(body, async function(t){
      var d = t.getAttribute("data-d");
      if (d === "x") return undlg();
      if (d === "new") return createLink(t);
      if (d === "push") return pushLink(t);
      if (d === "stop") return stopLink();
      if (d === "copy") { try { await navigator.clipboard.writeText(u); toast("הקישור הועתק"); } catch (e) { toast("לא הצלחתי להעתיק"); } return; }
      if (d === "wa") { var ph = String(prefs().phone || "").replace(/\D/g, ""); if (ph.indexOf("0") === 0) ph = "972" + ph.slice(1); window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(msg), "_blank", "noopener"); return; }
      if (d === "gm") { window.open("https://mail.google.com/mail/?view=cm&fs=1" + (prefs().email ? "&to=" + encodeURIComponent(prefs().email) : "") + "&su=" + encodeURIComponent("תעריפון תפקידים – לעיון ואישור") + "&body=" + encodeURIComponent(msg), "_blank", "noopener"); return; }
    }, function(t){
      var d = t.getAttribute("data-d");
      if (d === "nm" || d === "ph") { try { var p = data.uiPrefs || (data.uiPrefs = {}); p.mgrLink = Object.assign({}, p.mgrLink || {}, d === "nm" ? { name: t.value.trim() } : { phone: t.value.trim() }); saveUiPrefs(); } catch (e) {} drawLink(); }   // eslint-disable-line no-undef
    });
  }
  async function createLink(btn){
    btn.disabled = true;
    try {
      var id = rnd(22), now = Date.now(), from = "";
      try { from = String(data.uiPrefs && data.uiPrefs.mgrLink && data.uiPrefs.mgrLink.fromName || "נפתלי"); } catch (e) { from = "נפתלי"; }   // eslint-disable-line no-undef
      await DB().collection(COL).doc(id).set({ kind: "rates", status: "open", createdAt: now, updatedAt: now, expiresAt: now + 14 * DAY, from: from, title: "תעריפון תפקידים", roles: snapshot(), myGeneral: String(M().general || "").slice(0, 3000), dec: {}, general: "" });
      M().link = { id: id, createdAt: now }; saveNow();
      watchLink();
      LINK = { status: "open", expiresAt: now + 14 * DAY, dec: {} };
      drawLink(); toast("הקישור מוכן – אפשר לשלוח");
    } catch (e) { console.error(e); btn.disabled = false; toast("לא הצלחתי ליצור קישור – בדוק אינטרנט ונסה שוב", 5000); }
  }
  async function pushLink(btn){
    btn.disabled = true;
    try { await DB().collection(COL).doc(linkId()).update({ roles: snapshot(), myGeneral: String(M().general || "").slice(0, 3000), updatedAt: Date.now() }); toast("הקישור עודכן – המנהל יראה את הנתונים החדשים"); }
    catch (e) { console.error(e); toast("העדכון לא הצליח – נסה שוב", 4000); }
    btn.disabled = false;
  }
  function stopLink(){
    try {
      openConfirmModal("לסגור את הקישור? המנהל לא יוכל לפתוח אותו יותר. ההערות שכבר כתב נשארות כאן.", async function(){   // eslint-disable-line no-undef
        try { await DB().collection(COL).doc(linkId()).update({ status: "cancelled", expiresAt: Date.now() }); toast("הקישור נסגר"); } catch (e) { toast("לא הצלחתי לסגור – נסה שוב"); }
        undlg();
      }, { yesLabel: "סגירת הקישור", icon: "lock" });
    } catch (e) {}
  }

  window.rmOpen = open;
  window.rmClose = close;
})();
