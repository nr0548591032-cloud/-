/* ======================================================================
   קו אחד לכל האפליקציה (דצמבר 2026) – למנהל בלבד
   1. כותרת אחידה בכל טאב: משפט מצב, פעולה אחת זהובה, "עוד פעולות".
   2. פס שלבים שמסנן (חשבוניות, דוח מנה״ח, משימות, צוות, פרויקטים, רישוי).
   3. חשבוניות וקבלות: חשבוניות / לפי ספק / סגירת חודש / מלאי ציוד.
   4. "חשבונית הגיעה": צילום -> שדות ומוצרים מלאים -> שמירה אחת שמטפלת בהכול.
   שום פעולה לא נשלחת לאף אחד מכאן, ושום רשומה לא נמחקת בלי אישור.
   ====================================================================== */
/* eslint-disable no-undef */
(function(){
  "use strict";
  if (window.lnInvoice) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const admin = () => { try { return currentRole === "admin"; } catch (e) { return false; } };
  const $ = id => document.getElementById(id);
  const safe = (f, d) => { try { return f(); } catch (e) { console.warn("line:", e); return d; } };
  const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.\-]/g, "")); return isFinite(n) ? n : 0; };
  const money = n => fmtMoney(Math.round((n || 0) * 100) / 100);
  const cnt = (n, one, many) => n === 1 ? one : n + " " + many;
  const ico = (n, s) => jobIcon(n, s || 17);
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/בע["״'׳]*מ/g, " ").replace(/[֑-ׇ"'״׳`.,\-–()]/g, " ").replace(/\s+/g, " ").trim();
  const today = () => tkToday();
  const isoOk = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));

  /* ---------- שלבים ---------- */
  const STAGES = ["אצלי", "אצל מנהל החשבונות", "שולם, חסרה קבלה", "סגור"];
  window.lnStage = j => j.noCharge || j.closed ? 3 : j.paid ? 2 : j.approved ? 1 : 0;
  window.lnAccStage = it => it.stage === "paid" ? 3 : it.stage === "sent" ? 2 : it.stage === "ready" ? 1 : 0;
  window.lnMonth = j => {
    const d = (j.vp && j.vp.docDate) || (j.docs.find(x => x.uploadedAt) || {}).uploadedAt || j.date || (j.vp && j.vp.paidAt) || "";
    return String(d).slice(0, 7);
  };
  const lacks = vp => (vp && vp.lines || []).filter(l => l && num(l.got) < num(l.qty));

  window.lnTrack = j => {
    if (j.noCharge) return "";
    const s = lnStage(j), L = ["אצלי", "מנהל החשבונות", "שולם", "קבלה"];
    const vp = j.vp, lines = (vp && vp.lines) || [], miss = lacks(vp);
    return `<div class="ln-tr" role="img" aria-label="שלב: ${STAGES[s]}">${L.map((x, i) => `<span class="${i < s || s === 3 ? "d" : i === s ? "c" : ""}">${x}</span>`).join("")}</div>` +
      (lines.length ? `<div class="ln-bl"><span>${lines.slice(0, 3).map(l => esc((num(l.qty) > 1 ? num(l.qty) + " " : "") + l.name)).join(", ")}${lines.length > 3 ? ` ועוד ${lines.length - 3}` : ""}</span></div>` : "") +
      miss.map(l => `<div class="ln-miss"><span>לא הגיע: ${esc(l.name)} (${num(l.qty) - num(l.got)})</span><button type="button" data-ln="got" data-k="${vp.id}" data-i="${vp.lines.indexOf(l)}">הגיע עכשיו</button></div>`).join("");
  };

  /* ---------- הבניין בכותרת (מצויר פעם אחת) ---------- */
  let ART = null;
  window.lnArt = () => {
    if (!admin() || !window.luxBuilding) return "";
    if (ART === null) ART = safe(() => {
      const M0 = { F: [[], [], [], [], [], [], []], G: [], late: [0, 0, 0, 0, 0, 0, 0] };
      return '<div class="lx-bw ln-art" aria-hidden="true">' + luxBuilding(.2, 30, 60, true, M0, -1).replace(/<button[\s\S]*?<\/button>/g, "").replace(/ data-lx-g="\d"/g, "") + "</div>";
    }, "");
    return ART;
  };

  /* ---------- משפט המצב ---------- */
  const em = x => `<em>${x}</em>`;
  const staffRows = () => safe(() => scRowsOf(activeInstallment).map(scCheckRow), []);
  const staffStage = x => x.paid || x.sent ? 3 : x.miss.length ? 0 : x.r.approved ? 2 : 1;
  window.lnSay = (t, D) => safe(() => {
    if (!D) return "";
    if (t === "tasks") return D.late.length ? `${em(cnt(D.late.length, "עבודה אחת", "עבודות"))} באיחור מתוך ${D.open.length} פתוחות` : D.open.length ? `${em(cnt(D.open.length, "עבודה אחת", "עבודות"))} פתוחות, אין איחורים` : "אין עבודות פתוחות בבניין";
    if (t === "files") {
      const J = collectJobs(), a = J.filter(j => lnStage(j) === 0), sum = a.reduce((s, j) => s + j.amount, 0), r = J.filter(j => lnStage(j) === 2).length;
      return a.length ? `${em(cnt(a.length, "חשבונית אחת", "חשבוניות"))} עוד אצלך${sum ? ", " + money(sum) : ""}` : r ? `${em(cnt(r, "קבלה אחת", "קבלות"))} עוד ${r === 1 ? "חסרה" : "חסרות"}` : "הכול הועבר, אין קבלות חסרות";
    }
    if (t === "accountant") return D.toApprove.length ? `${em(cnt(D.toApprove.length, "תשלום אחד", "תשלומים"))} ${D.toApprove.length === 1 ? "מחכה" : "מחכים"} לאישור שלך` : "אין תשלומים שמחכים לאישור שלך";
    if (t === "licensing") return D.licExpired.length ? `${em(cnt(D.licExpired.length, "אישור אחד", "אישורים"))} ${D.licExpired.length === 1 ? "פג" : "פגו"}` : D.licSoon && D.licSoon.length ? `כל האישורים בתוקף, ${em(D.licSoon.length)} ${D.licSoon.length === 1 ? "מתקרב" : "מתקרבים"}` : "כל האישורים בתוקף";
    if (t === "staff") { const R = staffRows(), m = R.filter(x => staffStage(x) === 0).length; return !R.length ? `פעימה ${activeInstallment + 1}` : m ? `פעימה ${activeInstallment + 1}: ${em(m === 1 ? "לעובד אחד" : "ל-" + m + " עובדים")} חסרים פרטים` : `פעימה ${activeInstallment + 1}: כל הפרטים מלאים`; }
    if (t === "keys") return D.keysLoaned.length ? `${em(cnt(D.keysLoaned.length, "מפתח אחד", "מפתחות"))} בחוץ מתוך ${(data.keysInventory || []).length}` : "כל המפתחות בארון";
    if (t === "procurement") return D.sp && D.sp.below ? `${em(cnt(D.sp.below, "מוצר אחד", "מוצרים"))} מתחת למינימום` : "אין מוצרים מתחת למינימום";
    if (t === "contacts") return `${em((data.contacts || []).filter(c => c && !c.archived).length)} אנשי קשר וספקים`;
    if (t === "equipment") return `${em((data.equipment || []).length)} פריטי ציוד, ${money(D.costTotal)} תחזוקה השנה`;
    if (t === "projects") { const n = (data.projects || []).filter(p => p && p.status !== "הושלם" && p.status !== "בוטל").length; return n ? `${em(cnt(n, "פרויקט אחד", "פרויקטים"))} בעבודה` : "אין פרויקטים פתוחים"; }
    if (t === "finance") return `${em(money(D.recMonthly))} בחודש בהתחייבויות קבועות`;
    return "";
  }, "");

  /* ---------- "עוד פעולות": כל כפתורי הסרגל של הטאב ---------- */
  const TOOLS = {
    tasks: "#tab-tasks .tk-head-actions button:not(.tk-more-toggle)",
    files: "#tab-files .fx-head-a button",
    accountant: "#acxAdmin .acx-head-a button:not(#acxMenuBtn)",
    staff: "#tab-staff .sc-instbar button",
    contacts: "#ctRoot .ct-head button",
    licensing: "#licRoot .lc-top button",
    projects: "#pjRoot .ct-head button",
    equipment: "#eqActions button",
    keys: "#keysSubInv .toolbar-push button"
  };
  const txt = b => String(b.textContent || b.getAttribute("aria-label") || "").replace(/^[+\s]+/, "").replace(/\s+/g, " ").trim();
  window.lnTools = t => !TOOLS[t] ? [] : [...document.querySelectorAll(TOOLS[t])].filter(b => b.style.display !== "none" && !b.disabled && txt(b))
    .map(b => { const l = txt(b), id = b.id; return { l, run: () => { if (t === "files" && S.view !== "inv") { S.view = "inv"; files(); } const x = b.isConnected ? b : [...document.querySelectorAll(TOOLS[t])].find(y => (id && y.id === id) || txt(y) === l); if (x) x.click(); } }; });

  /* ---------- פס השלבים ---------- */
  const S = { view: "inv", staff: -1, month: "", q: "" };
  const PATHS = {
    files(){
      if (S.view !== "inv") return null;
      const J = jobsBase().base, m = [0, 1, 2, 3].map(i => J.filter(j => lnStage(j) === i)), f = jobsUi.filter;
      return m.map((L, i) => ({ l: STAGES[i], n: L.length, s: money(L.reduce((s, j) => s + j.amount, 0)), on: f === "s" + i || (i === 2 && f === "receipt"), go: on => { setJobsFilter(on ? "all" : "s" + i); } }));
    },
    accountant(){
      const all = acctCollect(), m = [0, 1, 2, 3].map(i => all.filter(it => lnAccStage(it) === i && (i < 3 || acxSameMonth(it.row.paidAt, 0)))), nm = ["לאישור או חסר פרט", "מאושר, לפני הודעה", "אצל מנהל החשבונות", "שולם החודש"];
      return m.map((L, i) => ({ l: nm[i], n: L.length, s: money(L.reduce((s, x) => s + (x.amount || 0), 0)), on: acctUi.stage === i, go: on => { acctUi.stage = on ? -1 : i; if (!on && i < 3 && acctUi.period !== "all") { acctUi.period = "open"; const p = $("acxPeriod"); if (p) p.value = "open"; } renderAccountantReport(); } }));
    },
    tasks(){
      const mt = $("mtRoot"); if (mt && mt.style.display !== "none") return null;
      const base = tkYearBase(), st = tkPrefs().statuses || [];
      return TK_STATUSES.map(k => { const L = base.filter(t => tkStatus(t) === k), late = L.filter(t => safe(() => tkIsLate(t), false)).length;
        return { l: k, n: L.length, s: late ? cnt(late, "אחת באיחור", "באיחור") : k === "בוצע" ? "השנה" : "בלי איחורים", warn: !!late, on: st.length === 1 && st[0] === k, go: on => { tkSetPref("tasksStatuses", on ? [] : [k]); tkRenderStatusBar(); tkRenderList(); } }; });
    },
    staff(){
      const R = staffRows(), nm = ["חסרים פרטים", "לאישור שלך", "אושר, לפני שליחה", "נשלח או שולם"];
      return nm.map((l, i) => { const L = R.filter(x => staffStage(x) === i); return { l, n: L.length, s: money(L.reduce((s, x) => s + (x.pay || 0), 0)), on: S.staff === i, go: on => { S.staff = on ? -1 : i; if (S.staff >= 0 && staffView === "table") setStaffView("cards"); staffFilter(); } }; });
    },
    projects(){
      const B = [...document.querySelectorAll('#pjRoot .ct-bar [data-pj="view"]')], act = B.find(b => b.dataset.v === "active");
      return B.filter(b => b !== act).map(b => { const n = (b.querySelector(".cnt") || {}).textContent || "0"; return { l: b.childNodes[0].textContent.trim(), n: num(n), s: "", on: b.classList.contains("on"), go: on => { (on && act ? act : b).click(); } }; });
    },
    licensing(){
      const nm = { bad: "פג תוקף", warn: "מתקרב", proc: "בתהליך", done: "סגור" }, all = document.querySelector('#lcPills [data-f="all"]');
      return Object.keys(nm).map(k => { const b = document.querySelector(`#lcPills [data-f="${k}"]`); return b ? { l: nm[k], n: num((b.querySelector("b") || b).textContent), s: "", warn: k === "bad", on: b.classList.contains("on"), go: on => { (on && all ? all : b).click(); } } : null; }).filter(Boolean);
    }
  };
  const ANCHOR = { files: "#lnSeg", tasks: "#tab-tasks .tk-head", accountant: "#acxAdmin .acx-head", staff: "#installmentTabs", projects: "#tab-projects > .sh-wait", licensing: "#tab-licensing > .sh-wait" };
  function staffFilter(){
    const by = {}; if (S.staff >= 0) staffRows().forEach(x => { by[x.r.id] = staffStage(x); });
    document.querySelectorAll("#staffBody > tr[data-row-id]").forEach(tr => tr.classList.toggle("ln-off", S.staff >= 0 && by[tr.dataset.rowId] !== S.staff));
  }
  function path(t){
    if (!admin() || !PATHS[t]) return;
    const a = document.querySelector(ANCHOR[t]); if (!a) return;
    let el = $("lnPath-" + t);
    const L = safe(() => PATHS[t](), null);
    if (!L || !L.length) { if (el) el.hidden = true; return; }
    if (!el || el.previousElementSibling !== a) { if (!el) { el = document.createElement("div"); el.id = "lnPath-" + t; el.className = "ln-path"; el.setAttribute("role", "group"); el.setAttribute("aria-label", "שלבים"); } a.insertAdjacentElement("afterend", el); }
    el.hidden = false;
    const html = L.map((x, i) => `<button type="button" data-ln-p="${t}" data-i="${i}" class="${x.on ? "on" : ""}${x.n ? "" : " z"}${x.warn && x.n ? " w" : ""}" aria-pressed="${!!x.on}"><span>${esc(x.l)}</span><b>${x.n}</b>${x.s ? `<small>${esc(x.s)}</small>` : ""}</button>`).join("");
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
    el._L = L;
    if (t === "staff") staffFilter();
  }
  const curTab = () => { const s = document.querySelector("main .tab.active"); return s ? s.id.replace("tab-", "") : ""; };
  let tm = null;
  const soon = ms => { clearTimeout(tm); tm = setTimeout(() => { const t = curTab(); if (t) path(t); }, ms || 50); };

  /* ---------- חשבוניות וקבלות: תצוגות ---------- */
  const VIEWS = [["inv", "חשבוניות"], ["sup", "לפי ספק"], ["month", "סגירת חודש"], ["stock", "מלאי ציוד"]];
  const readyJobs = L => L.filter(j => lnStage(j) === 0 && j.hasInvoice && j.amount > 0);
  function shell(){
    const fx = document.querySelector("#tab-files .fx"); if (!fx) return null;
    if (!$("lnSeg")) {
      const seg = document.createElement("div"); seg.id = "lnSeg"; seg.className = "ln-seg"; seg.setAttribute("role", "tablist");
      fx.insertBefore(seg, fx.querySelector(".fx-head").nextSibling);
      const bulk = document.createElement("div"); bulk.id = "lnBulk"; fx.insertBefore(bulk, $("filesBody"));
      const v = document.createElement("div"); v.id = "lnView"; fx.appendChild(v);
    }
    return fx;
  }
  function files(){
    if (!admin()) return;
    const fx = shell(); if (!fx) return;
    const low = stock().filter(isLow).length;
    $("lnSeg").innerHTML = VIEWS.map(v => `<button type="button" role="tab" data-ln="view" data-k="${v[0]}" class="${S.view === v[0] ? "on" : ""}" aria-selected="${S.view === v[0]}">${v[1]}${v[0] === "stock" && low ? ` <i>${low}</i>` : ""}</button>`).join("") + '<span class="saved-flag" id="lnSaved">נשמר</span>';
    fx.classList.toggle("ln-other", S.view !== "inv");
    const b = $("lnBulk");
    if (b) {
      const L = S.view === "inv" && (jobsUi.filter === "all" || jobsUi.filter === "s0") ? readyJobs(jobsBase().base) : [];
      b.innerHTML = L.length > 1 ? `<div class="ln-bulk"><span><b>${L.length} חשבוניות מוכנות</b>${money(L.reduce((s, j) => s + j.amount, 0))}</span><button type="button" class="ln-b" data-ln="bulk">להעביר את כולן יחד</button></div>` : "";
    }
    const v = $("lnView");
    if (S.view === "inv") v.innerHTML = "";
    else { const f = document.activeElement, keep = f && f.id === "lnQ" ? f.selectionStart : null; v.innerHTML = safe(() => ({ sup: supView, month: monthView, stock: stockView })[S.view](), "") || ""; if (keep !== null && $("lnQ")) { $("lnQ").focus(); safe(() => $("lnQ").setSelectionRange(keep, keep)); } }
    path("files");
  }
  /* העברה למנהל החשבונות = אישור לתשלום: מופיע מיד במסך שלו. הודעה אליו – רק בלחיצה נפרדת */
  function transfer(L, after){
    if (!L.length) return;
    openConfirmModal(`להעביר ${cnt(L.length, "חשבונית אחת", "חשבוניות")} (${money(L.reduce((s, j) => s + j.amount, 0))}) למסך של מנהל החשבונות? לא נשלחת אליו הודעה.`, () => {
      let n = 0, tasks = false;
      L.forEach(j => { const f = findJob(j.key); if (!f || f.paid || f.approved) return; let vp = f.vp; if (!vp && f.task) { vp = ensureTaskVendorPay(f.task); tasks = true; } if (!vp) return; vp.approved = true; n++; });
      if (n) { scheduleSave("vendorPayments", "vendorPaySaved"); if (tasks) scheduleSave("tasks", "tasksSaved"); }
      refreshJobViews(); jobToast(n === 1 ? "החשבונית אצל מנהל החשבונות" : n + " חשבוניות אצל מנהל החשבונות"); if (after) after();
    }, { yesLabel: "להעביר", icon: "check" });
  }

  const vpDate = vp => String(vp.docDate || ((vp.docs || []).find(d => d && d.uploadedAt) || {}).uploadedAt || vp.paidAt || "").slice(0, 10);
  const he = d => isoOk(d) ? fmtDateHe(d) : "";
  function contactOf(name){
    const n = norm(name); if (!n) return null;
    const C = (data.contacts || []).filter(c => c && !c.archived);
    return C.find(c => ctMatchName(c, name)) || C.find(c => norm(c.name) === n) || (n.length > 2 ? C.find(c => { const m = norm(c.name); return m.length > 2 && (" " + n + " ").includes(" " + m + " ") || (" " + m + " ").includes(" " + n + " "); }) : null) || null;
  }
  /* אותו איש קשר בכמה שמות = מפתח אחד */
  const key = n => safe(() => ctKey(n), norm(n));
  /* הספק שנבחר בחשבונית: מי שנבחר בשאלה "חדש או קיים", ואם לא נבחר – לפי השם */
  const whoOf = R => (R.who && R.who !== "new" && (data.contacts || []).find(c => c && String(c.id) === String(R.who))) || contactOf(R.supplier);
  const supOf = R => { const c = whoOf(R); return c ? c.name : R.supplier; };
  function whoHtml(R){
    const w = n => norm(n).split(" ").filter(x => x.length > 1), W = w(R.supplier), tid = R.target.charAt(0) === "t" ? Number(R.target.slice(1)) : 0, tk = tid && (data.tasks || []).find(t => t.id === tid), as = tk ? key(tk.assignee) : "";
    const C = (data.contacts || []).filter(c => c && !c.archived && c.name).sort((a, b) => String(a.name).localeCompare(String(b.name), "he")), near1 = C.filter(c => (as && norm(c.name) === as) || w(c.name).some(x => W.includes(x)));
    const op = c => `<option value="${c.id}"${String(R.who) === String(c.id) ? " selected" : ""}>${esc([c.name, c.specialty].filter(Boolean).join(" · "))}</option>`;
    return `<label class="ln-f ln-who"><span>השם הזה עוד לא באנשי הקשר. מי זה?</span><select data-f="who"><option value="">צריך לבחור</option><option value="new"${R.who === "new" ? " selected" : ""}>ספק חדש, לפתוח לו כרטיס</option>${near1.length ? `<optgroup label="אולי אחד מאלה">${near1.map(op).join("")}</optgroup>` : ""}<optgroup label="מישהו שכבר קיים">${C.filter(c => !near1.includes(c)).map(op).join("")}</optgroup></select></label>${R.who && R.who !== "new" ? `<p class="ln-h">יירשם בכרטיס של ${esc(supOf(R))}, והשם שבחשבונית יישמר אצלו כשם נוסף.</p>` : ""}`;
  }
  /* מה קנינו: לפי שמות שהוא נתן */
  function products(vps){
    const M = new Map();
    vps.slice().sort((a, b) => vpDate(a).localeCompare(vpDate(b)) || a.id - b.id).forEach(vp => (vp.lines || []).forEach(l => {
      if (!l || !l.name) return; const k = norm(l.name), p = M.get(k) || { name: l.name, n: 0, qty: 0 };
      p.n++; p.qty += num(l.qty); p.last = vpDate(vp); if (num(l.price)) { if (p.price && p.price !== num(l.price)) p.prev = p.price; p.price = num(l.price); } p.name = l.name; M.set(k, p);
    }));
    return [...M.values()].reverse();
  }
  const prodRow = p => { const st = stock().find(x => norm(x.name) === norm(p.name)); return `<div class="ln-row"><span><b>${esc(p.name)}</b><small>${esc([p.n > 1 ? "נקנה " + p.n + " פעמים" : "", p.last ? "לאחרונה " + he(p.last) : "", st ? "במלאי " + num(st.qty) : ""].filter(Boolean).join(" · "))}</small></span><span class="ln-pr">${p.price ? money(p.price) : ""}${p.prev ? `<small>${p.prev < p.price ? "היה זול יותר: " : "היה "}${money(p.prev)}</small>` : ""}</span></div>`; };
  function supView(){
    const G = new Map(), q = norm(S.q);
    collectJobs().forEach(j => { const k = norm(j.pro); if (!k) return; const g = G.get(k) || { name: j.pro, J: [] }; g.J.push(j); G.set(k, g); });
    const L = [...G.values()].map(g => { g.vps = g.J.map(j => j.vp).filter(Boolean); g.sum = g.J.reduce((s, j) => s + j.amount, 0); g.open = g.J.filter(j => !j.closed && !j.paid).reduce((s, j) => s + j.amount, 0); g.noRec = g.J.filter(j => lnStage(j) === 2).length; g.P = products(g.vps); return g; })
      .filter(g => !q || norm(g.name).includes(q) || g.P.some(p => norm(p.name).includes(q))).sort((a, b) => b.sum - a.sum);
    return `<label class="ln-s">${ico("cart", 18)}<input id="lnQ" type="search" value="${esc(S.q)}" placeholder="חיפוש ספק או מוצר" aria-label="חיפוש ספק או מוצר"></label><div class="ln-cs">` + (L.map(g => {
      const c = contactOf(g.name);
      return `<article class="ln-c"><div class="ln-ch"><div><h3>${esc(g.name)}</h3><p>${esc([cnt(g.J.length, "מסמך אחד", "מסמכים"), g.open ? money(g.open) + " עוד לא שולם" : "", g.noRec ? cnt(g.noRec, "קבלה אחת חסרה", "קבלות חסרות") : ""].filter(Boolean).join(" · "))}</p></div><strong>${money(g.sum)}</strong></div>
        ${g.P.length ? `<div class="ln-rows">${g.P.slice(0, 4).map(prodRow).join("")}</div>${g.P.length > 4 ? `<p>ועוד ${g.P.length - 4} מוצרים בכרטיס הספק</p>` : ""}` : ""}
        <div class="ln-cb"><button type="button" class="ln-b gh" data-ln="supinv" data-k="${esc(g.name)}">החשבוניות שלו</button>${c ? `<button type="button" class="ln-b gh" data-ln="card" data-k="${c.id}">כרטיס הספק</button>` : ""}</div></article>`;
    }).join("") || '<div class="ln-e">לא נמצאו ספקים.</div>') + "</div>";
  }
  const monthName = m => { const d = new Date(m + "-15T12:00:00"); return isNaN(d) ? m : d.toLocaleDateString("he-IL", { month: "long", year: "numeric" }); };
  function monthView(){
    const all = collectJobs(), ms = [...new Set(all.map(lnMonth).filter(m => /^\d{4}-\d{2}$/.test(m)).concat(today().slice(0, 7)))].sort().reverse();
    if (!ms.includes(S.month)) S.month = ms.includes(today().slice(0, 7)) ? today().slice(0, 7) : ms[0];
    const L = all.filter(j => lnMonth(j) === S.month), st = i => L.filter(j => lnStage(j) === i), sum = x => money(x.reduce((s, j) => s + j.amount, 0));
    const mine = st(0), rec = st(2), rd = readyJobs(L), short = L.filter(j => lacks(j.vp).length);
    const row = (j, b) => `<div class="ln-row"><span><b>${esc(j.pro || j.title)}</b><small>${esc(j.pro ? j.title : j.topic)}</small></span><span class="ln-pr">${j.amount ? money(j.amount) : "חסר סכום"}</span>${b}</div>`;
    const box = (h, x, body, ok) => `<article class="ln-c"><div class="ln-ch"><h3>${h}</h3><strong>${x}</strong></div>${body || `<p class="ok">${ok}</p>`}</article>`;
    return `<div class="ln-mh"><select id="lnMonthSel" aria-label="חודש">${ms.map(m => `<option value="${m}"${m === S.month ? " selected" : ""}>${monthName(m)}</option>`).join("")}</select><button type="button" class="ln-b" data-ln="mpdf"${L.length ? "" : " disabled"}>${ico("doc")}סיכום החודש PDF</button></div>
      <div class="ln-sum"><div><span>סה״כ בחודש</span><b>${sum(L)}</b></div><div><span>עוד אצלך</span><b>${sum(mine)}</b></div><div><span>אצל מנהל החשבונות</span><b>${sum(st(1))}</b></div><div><span>שולם</span><b>${sum(L.filter(j => j.paid))}</b></div></div>
      <div class="ln-cs">${box("1. להעביר", mine.length, mine.length ? `<div class="ln-rows">${mine.map(j => { const n = jobNextAction(j); return row(j, n ? `<button type="button" class="ln-mini" data-job-act="${n.act}" data-job-key="${j.key}">${n.act === "approve" ? "להעביר" : esc(n.label)}</button>` : ""); }).join("")}</div>${rd.length > 1 ? `<button type="button" class="ln-b" data-ln="mbulk">להעביר ${rd.length} יחד</button>` : ""}` : "", "כל החשבוניות של החודש הועברו")}
      ${box("2. קבלות חסרות", rec.length, rec.length ? `<div class="ln-rows">${rec.map(j => row(j, `<button type="button" class="ln-mini" data-job-act="addReceipt" data-job-key="${j.key}">לצרף</button>`)).join("")}</div>` : "", "אין קבלות חסרות")}
      ${box("3. סחורה שלא הגיעה", short.length, short.length ? `<div class="ln-rows">${short.map(j => row(j, "") + lacks(j.vp).map(l => `<div class="ln-miss"><span>${esc(l.name)} (${num(l.qty) - num(l.got)})</span><button type="button" data-ln="got" data-k="${j.vp.id}" data-i="${j.vp.lines.indexOf(l)}">הגיע עכשיו</button></div>`).join("")).join("")}</div>` : "", "כל מה שנרשם הגיע")}</div>`;
  }

  /* ---------- מלאי ציוד ---------- */
  const stock = () => { if (!Array.isArray(data.officeStock)) data.officeStock = []; return data.officeStock.filter(x => x && x.name); };
  const isLow = x => num(x.min) > 0 && num(x.qty) <= num(x.min);
  const canStock = () => { if (window.lnStockBlocked) { jobToast("מלאי הציוד לא נטען מהענן, ולכן הוא לא נשמר כרגע. צריך לרענן את הדף", 5000); return false; } return true; };
  const saveStock = () => scheduleSave("officeStock", "lnSaved");
  function stockAdd(name, n, why, price){
    let x = stock().find(s => norm(s.name) === norm(name));
    if (!x) { x = { id: nextId() + 15000 + data.officeStock.length, name: String(name).trim(), qty: 0, min: 0, log: [] }; data.officeStock.push(x); }
    x.qty = Math.max(0, Math.round((num(x.qty) + n) * 100) / 100); x.log = (x.log || []).concat({ d: today(), n, why }).slice(-20); if (price) x.price = price;
    return x;
  }
  function stockView(){
    const q = norm(S.q), L = stock().filter(x => !q || norm(x.name).includes(q)).sort((a, b) => isLow(b) - isLow(a) || String(a.name).localeCompare(String(b.name), "he"));
    return `<div class="ln-mh"><label class="ln-s">${ico("cart", 18)}<input id="lnQ" type="search" value="${esc(S.q)}" placeholder="חיפוש במלאי" aria-label="חיפוש במלאי"></label><button type="button" class="ln-b" data-ln="snew">${ico("edit")}מוצר חדש</button></div>
      <div class="ln-cs">${L.map(x => { const g = (x.log || []).slice(-1)[0]; return `<article class="ln-c${isLow(x) ? " low" : ""}"><div class="ln-ch"><div><h3>${esc(x.name)}</h3><p>${isLow(x) ? "צריך להזמין" : g ? esc((g.n > 0 ? "נכנסו " : "יצאו ") + Math.abs(g.n) + " · " + he(g.d)) : "עוד לא היו תנועות"}</p></div><button type="button" class="ln-lk" data-ln="sedit" data-k="${x.id}">עריכה</button></div>
        <div class="ln-st"><button type="button" data-ln="st" data-k="${x.id}" data-i="-1" aria-label="יצא אחד" ${num(x.qty) <= 0 ? "disabled" : ""}>−</button><b>${num(x.qty)}</b><button type="button" data-ln="st" data-k="${x.id}" data-i="1" aria-label="נכנס אחד">+</button><span>${num(x.min) ? "להתריע כשנשארים " + num(x.min) : "בלי התראה"}</span></div></article>`; }).join("") || `<div class="ln-e">${q ? "לא נמצא מוצר כזה." : "המלאי עוד ריק. מוצרים נכנסים לכאן לבד כששומרים חשבונית, או בלחיצה על מוצר חדש."}</div>`}</div>`;
  }
  function stockEdit(id){
    const x = id ? stock().find(s => s.id === id) : null;
    const o = overlay(`<div class="ln-dl sm" role="dialog" aria-modal="true" aria-label="מוצר במלאי"><div class="ln-dh"><h2>${x ? "עריכת מוצר" : "מוצר חדש במלאי"}</h2><button type="button" class="ln-x" data-close aria-label="סגירה">${ico("close", 20)}</button></div>
      <div class="ln-db"><label class="ln-f">שם המוצר<input id="lsN" value="${esc(x ? x.name : "")}" autocomplete="off"></label><div class="ln-2"><label class="ln-f">כמה יש עכשיו<input id="lsQ" inputmode="decimal" value="${x ? num(x.qty) : ""}"></label><label class="ln-f">להתריע כשנשארים<input id="lsM" inputmode="decimal" value="${x && num(x.min) ? num(x.min) : ""}" placeholder="בלי התראה"></label></div>
      ${x && (x.log || []).length ? `<div class="ln-rows">${x.log.slice(-6).reverse().map(g => `<div class="ln-row"><span>${esc(g.why || "עדכון ידני")}</span><span class="ln-pr">${g.n > 0 ? "+" : ""}${g.n}<small>${he(g.d)}</small></span></div>`).join("")}</div>` : ""}<div class="ln-er" id="lsE" role="alert"></div></div>
      <div class="ln-df"><button type="button" class="ln-b go" data-a="save">לשמור</button>${x ? '<button type="button" class="ln-b gh" data-a="del">הסרה מהמלאי</button>' : ""}</div></div>`);
    o.addEventListener("click", e => {
      const b = e.target.closest("[data-a]"); if (!b || !canStock()) return;
      if (b.dataset.a === "del") { openConfirmModal(`להסיר את "${x.name}" מהמלאי? החשבוניות לא משתנות.`, () => { data.officeStock = data.officeStock.filter(s => s !== x && !(s && s.id === x.id)); saveStock(); o.remove(); files(); }); return; }
      const n = $("lsN").value.trim(), same = stock().find(s => norm(s.name) === norm(n) && (!x || s.id !== x.id));
      if (!n || same) { $("lsE").textContent = n ? "כבר יש מוצר בשם הזה" : "צריך לכתוב שם"; return; }
      const cur = x ? data.officeStock.find(s => s && s.id === x.id) || x : null, q = Math.max(0, num($("lsQ").value)), m = Math.max(0, num($("lsM").value));
      if (cur) { const d = Math.round((q - num(cur.qty)) * 100) / 100; cur.name = n; if (d) stockAdd(n, d, "ספירה"); cur.min = m; }
      else { const y = stockAdd(n, q, "ספירה ראשונה"); y.min = m; }
      saveStock(); o.remove(); files();
    });
    if (!x) $("lsN").focus();
  }

  /* ---------- חלון ---------- */
  function overlay(html, guard){
    const o = document.createElement("div"); o.className = "modal-overlay ln-ov"; o.style.display = "flex"; o.innerHTML = html; document.body.appendChild(o);
    o.addEventListener("click", e => { if (e.target.closest("[data-close]")) { if (guard && guard()) openConfirmModal("לסגור בלי לשמור את החשבונית?", () => o.remove(), { yesLabel: "לסגור בלי לשמור", icon: "receipt" }); else o.remove(); } });
    o.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); const x = o.querySelector("[data-close]"); if (x) x.click(); } });
    return o;
  }

  /* ---------- חשבונית הגיעה ---------- */
  const NOT_PRODUCT = /משלוח|הובלה|הנחה|מע["״']?מ|עיגול|פיקדון|דמי טיפול|סה["״']?כ/;
  function known(){ const m = new Map(); stock().forEach(x => m.set(norm(x.name), x.name)); (data.vendorPayments || []).forEach(v => (v.lines || []).forEach(l => { if (l && l.name) m.set(norm(l.name), l.name); })); return [...m.values()]; }
  window.lnHint = () => { const k = known().slice(0, 60).join(", ").slice(0, 900); return k ? "שמות המוצרים שהמשתמש כבר רגיל אליהם: " + k : ""; };
  function memory(raw, name){
    const r = norm(raw); let hit = "";
    (data.vendorPayments || []).forEach(v => (v.lines || []).forEach(l => { if (l && l.raw && norm(l.raw) === r) hit = l.name; }));
    return hit || String(name || raw || "").trim();
  }
  const SPSUP = n => safe(() => !!norm(n) && !!window.SP && SP.suppliers().some(s => norm(s) === norm(n)), false);
  function make(d, file){
    d = d || {};
    const c = contactOf(d.supplier), prev = (data.vendorPayments || []).filter(v => v && key(v.vendor) === key(c ? c.name : d.supplier)).slice(-1)[0];
    const isRec = d.doc_type === "receipt" || d.doc_type === "invoice_receipt";
    const R = { file: file || null, url: file ? URL.createObjectURL(file) : "", supplier: c ? c.name : String(d.supplier || "").trim(), total: d.total != null && num(d.total) > 0 ? num(d.total) : "", docNo: String(d.doc_number || "").trim(), docDate: isoOk(d.date) ? d.date : "", paid: isRec, desc: "",
      topic: (prev && prev.jobTopic) || (c && DOC_TOPICS.includes(c.specialty) ? c.specialty : "") || "רכוש כללי", target: "new", unc: (d.uncertain_fields || []).map(String), dirty: !!file, lines: [] };
    (Array.isArray(d.line_items) ? d.line_items : []).forEach(x => {
      if (!x || !x.text) return; const q = num(x.quantity) > 0 ? num(x.quantity) : 1, amt = num(x.amount), pr = num(x.unit_price) || (amt ? Math.round(amt / q * 100) / 100 : 0);
      R.lines.push({ raw: String(x.text), name: memory(x.text, x.short_name), qty: q, got: q, price: pr, skip: NOT_PRODUCT.test(x.text) });
    });
    R.lines = R.lines.filter(l => !l.skip); R.stockTouched = false; defStock(R);
    pickTarget(R); return R;
  }
  function defStock(R){ if (R.stockTouched) return; const inv = known().map(norm), st = stock().map(x => norm(x.name)); R.lines.forEach(l => { if (l.touched) return; l.stock = R.topic !== "מטבח" && !SPSUP(R.supplier) && (st.includes(norm(l.name)) || (R.topic === "רכוש כללי" && !(inv.includes(norm(l.name)) && !st.includes(norm(l.name))))); }); }
  function targets(R){
    const n = key(supOf(R)), like = s => { const m = key(s); return !!m && !!n && (m === n || m.includes(n) || n.includes(m)); }, J = collectJobs();
    const pay = J.filter(j => j.vp && !j.noCharge && !(j.proc) && (R.paid ? !j.hasReceipt && (!j.closed) : !j.hasInvoice && !j.paid)).map(j => ({ v: "v" + j.vp.id, j, like: like(j.pro), l: [j.pro, j.title, j.amount ? money(j.amount) : ""].filter(Boolean).join(" · ") }));
    const used = new Set(pay.filter(p => p.j.task).map(p => p.j.task.id));
    const tk = (data.tasks || []).filter(t => t && !used.has(t.id) && !t.noCharge && !finDocs(t.docs).length && !(taskVP(t) && vpIsPaid(taskVP(t)))).filter(t => t.status !== "בוצע" || like(t.assignee)).map(t => ({ v: "t" + t.id, like: like(t.assignee), l: ["משימה", t.desc || "", t.assignee || ""].filter(Boolean).join(" · ") }));
    const s = (a, b) => b.like - a.like; return { pay: pay.sort(s), tasks: tk.sort(s) };
  }
  function pickTarget(R){
    if (R.manualTarget) return; R.target = "new"; const T = targets(R), amt = num(R.total);
    const P = T.pay.filter(p => p.like), ex = P.filter(p => amt && Math.abs(p.j.amount - amt) < .02);
    if (ex.length === 1) R.target = ex[0].v;
  }
  function dup(R){
    const n = key(supOf(R)); if (!n) return null; const own = R.target.charAt(0) === "v" ? Number(R.target.slice(1)) : R.target.charAt(0) === "t" ? ((data.tasks || []).find(t => t.id === Number(R.target.slice(1))) || {}).vendorPayId : null;
    return (data.vendorPayments || []).find(v => v && v.id !== own && key(v.vendor) === n && (R.docNo ? norm(v.docNo) === norm(R.docNo) || (!v.docNo && num(R.total) && Math.abs(num(v.amount) - num(R.total)) < .02 && near(v, R)) : num(R.total) && Math.abs(num(v.amount) - num(R.total)) < .02 && near(v, R))) || null;
  }
  function near(v, R){ const a = Date.parse(vpDate(v)), b = Date.parse(R.docDate || today()); return !isNaN(a) && Math.abs(a - b) < 40 * 864e5; }

  function form(R, other){
    const isImg = R.file && /^image\//.test(R.file.type || "");
    const o = overlay("", () => R.dirty && !R.done);
    const u = k => R.unc.includes(k) ? ' <i class="ln-ck">לבדוק</i>' : "";
    const line = (l, i) => `<div class="ln-li" data-i="${i}"><input class="nm" data-l="name" value="${esc(l.name)}" list="lnKnown" placeholder="שם המוצר" aria-label="שם המוצר" autocomplete="off"><label>נקנו<input data-l="qty" inputmode="decimal" value="${l.qty}"></label><label>הגיעו<input data-l="got" inputmode="decimal" value="${l.got}" class="${num(l.got) < num(l.qty) ? "bad" : ""}"></label><label>מחיר ליחידה<input data-l="price" inputmode="decimal" value="${l.price || ""}"></label><label class="ln-sw"><input type="checkbox" data-l="stock" ${l.stock ? "checked" : ""}><span>למלאי</span></label><button type="button" class="ln-x" data-a="rm" data-i="${i}" aria-label="הסרת השורה">${ico("close", 16)}</button></div>`;
    const draw = () => {
      const T = targets(R), opt = p => `<option value="${p.v}"${R.target === p.v ? " selected" : ""}>${esc(p.l.slice(0, 90))}</option>`;
      const C = (data.contacts || []).filter(c => c && !c.archived);
      o.innerHTML = `<div class="ln-dl${R.file ? "" : " nf"}" role="dialog" aria-modal="true" aria-label="חשבונית הגיעה"><div class="ln-dh"><h2>${R.file ? "לבדוק ולשמור" : "חשבונית בלי קובץ"}</h2><button type="button" class="ln-x" data-close aria-label="סגירה">${ico("close", 20)}</button></div>
        <div class="ln-db">${R.err ? `<div class="ln-n w">הקריאה האוטומטית לא הצליחה. אפשר למלא ידנית, והקובץ יישמר. <small>${esc(R.err)}</small></div>` : ""}<div id="lnDup"></div>${R.file ? `<a class="ln-mo" href="${R.url}" target="_blank" rel="noopener">לראות את המסמך</a>` : ""}
        <div class="ln-2"><label class="ln-f"><span>ספק${u("supplier")}</span><input data-f="supplier" value="${esc(R.supplier)}" list="lnSup" autocomplete="off"></label><label class="ln-f"><span>סכום כולל מע״מ${u("total")}</span><input data-f="total" inputmode="decimal" value="${esc(R.total)}"></label></div>
        <div id="lnNew"></div>
        <div class="ln-ch2" role="group" aria-label="מצב תשלום"><button type="button" data-a="pay" data-v="0" class="${R.paid ? "" : "on"}" aria-pressed="${!R.paid}">חשבונית לתשלום</button><button type="button" data-a="pay" data-v="1" class="${R.paid ? "on" : ""}" aria-pressed="${!!R.paid}">קבלה, כבר שולם</button></div>
        <h3>מה קנינו</h3><div class="ln-ls">${R.lines.map(line).join("") || '<p class="ln-h">אפשר לשמור גם בלי לפרט מוצרים.</p>'}</div><button type="button" class="ln-lk" data-a="add">להוסיף מוצר</button>
        <h3>פרטים</h3><div class="ln-2"><label class="ln-f">נושא<select data-f="topic">${DOC_TOPICS.concat(DOC_TOPICS.includes(R.topic) ? [] : [R.topic]).map(t => `<option${t === R.topic ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label><label class="ln-f">שייך ל<select data-f="target"><option value="new">קנייה חדשה</option>${T.pay.length ? `<optgroup label="${R.paid ? "תשלומים שמחכים לקבלה" : "תשלומים שמחכים לחשבונית"}">${T.pay.map(opt).join("")}</optgroup>` : ""}${T.tasks.length ? `<optgroup label="משימות">${T.tasks.map(opt).join("")}</optgroup>` : ""}</select></label>
        <label class="ln-f"><span>מספר מסמך${u("doc_number")}</span><input data-f="docNo" value="${esc(R.docNo)}" autocomplete="off"></label><label class="ln-f"><span>תאריך המסמך${u("date")}</span><input type="date" data-f="docDate" value="${esc(R.docDate)}"></label></div>
        ${other && R.file ? '<button type="button" class="ln-lk" data-a="other">זו לא חשבונית? לשמור כמסמך אחר</button>' : ""}<div class="ln-er" id="lnErr" role="alert"></div></div>
        ${R.file ? `<div class="ln-pv">${isImg ? `<img src="${R.url}" alt="המסמך שצולם">` : `<iframe src="${R.url}" title="המסמך"></iframe>`}<a href="${R.url}" target="_blank" rel="noopener">פתיחת המסמך</a></div>` : ""}
        <div class="ln-df"><button type="button" class="ln-b go" data-a="save">${"לשמור ולהעביר למנהל החשבונות"}</button>${R.paid ? "" : '<button type="button" class="ln-b gh" data-a="keep">לשמור, עוד לא להעביר</button>'}</div>
        <datalist id="lnKnown">${known().map(n => `<option value="${esc(n)}">`).join("")}</datalist><datalist id="lnSup">${C.map(c => `<option value="${esc(c.name)}">`).join("")}</datalist></div>`;
      notes();
    };
    const notes = () => {
      const d = dup(R), c = contactOf(R.supplier), n = $("lnNew");
      if ($("lnDup")) $("lnDup").innerHTML = d ? `<div class="ln-n w">נראה שהחשבונית הזו כבר קיימת: ${esc(d.vendor)}, ${money(num(d.amount))}${vpDate(d) ? ", " + he(vpDate(d)) : ""}. לשמור רק אם זו חשבונית אחרת.</div>` : "";
      if (n) n.innerHTML = !R.supplier.trim() ? "" : c ? (norm(c.name) === norm(R.supplier) ? "" : `<p class="ln-h">יירשם בכרטיס של ${esc(c.name)}</p>`) : whoHtml(R);
    };
    draw();
    o.addEventListener("input", e => {
      const f = e.target.dataset.f, l = e.target.dataset.l; R.dirty = true;
      if (f && f !== "topic" && f !== "target") { R[f] = e.target.value; if (f === "supplier") R.who = ""; if (f === "supplier" || f === "total" || f === "docNo") notes(); }
      if (l) { const x = R.lines[Number(e.target.closest("[data-i]").dataset.i)]; if (!x) return;
        if (l === "stock") { x.stock = e.target.checked; x.touched = true; }
        else if (l === "name") x.name = e.target.value;
        else { const same = num(x.got) === num(x.qty); x[l] = Math.max(0, num(e.target.value)); if (l === "qty" && same) { x.got = x.qty; e.target.closest(".ln-li").querySelector('[data-l="got"]').value = x.got; } e.target.closest(".ln-li").querySelector('[data-l="got"]').classList.toggle("bad", num(x.got) < num(x.qty)); } }
    });
    o.addEventListener("change", e => {
      const f = e.target.dataset.f; if (!f) return;
      if (f === "topic") { R.topic = e.target.value; defStock(R); draw(); }
      else if (f === "target") { R.target = e.target.value; R.manualTarget = true; if (R.target !== "new" && !num(R.total)) { const j = findJob(R.target); if (j && j.amount) { R.total = j.amount; } if (j && !R.supplier && j.pro) R.supplier = j.pro; draw(); } else notes(); }
      else if (f === "who") { R.who = e.target.value; const er = $("lnErr"); if (er) er.textContent = ""; pickTarget(R); draw(); const w = o.querySelector('[data-f="who"]'); if (w) w.focus(); }
      else if (f === "supplier" || f === "total") { const b = R.target; pickTarget(R); if (b !== R.target) draw(); }
    });
    o.addEventListener("click", e => {
      const b = e.target.closest("[data-a]"); if (!b || R.busy) return; const a = b.dataset.a;
      if (a === "pay") { R.paid = b.dataset.v === "1"; R.dirty = true; if (R.target !== "new" && !targets(R).pay.concat(targets(R).tasks).some(p => p.v === R.target)) R.manualTarget = false; pickTarget(R); draw(); }
      else if (a === "add") { R.lines.push({ raw: "", name: "", qty: 1, got: 1, price: 0, stock: R.topic !== "מטבח" }); draw(); const n = o.querySelectorAll(".ln-li .nm"); n[n.length - 1].focus(); }
      else if (a === "rm") { R.lines.splice(Number(b.dataset.i), 1); draw(); }
      else if (a === "other") { o.remove(); other(); }
      else if (a === "save" || a === "keep") save(R, o, a === "save");
      else if (a === "msg") { o.remove(); acxOpenSend(["v" + R.vpId]); }
      else if (a === "again") { o.remove(); lnInvoice(); }
    });
    return o;
  }

  async function save(R, o, send){
    const err = m => { const e = $("lnErr"); if (e) { e.textContent = m; e.scrollIntoView({ block: "nearest" }); } };
    const sup = R.supplier.trim(), tot = Math.round(num(R.total) * 100) / 100;
    if (!sup) return err("צריך לכתוב שם ספק"); if (!(tot > 0) && (send || R.paid)) return err("צריך לכתוב סכום כדי להעביר למנהל החשבונות");
    if (!whoOf(R) && R.who !== "new") { err("צריך לבחור: ספק חדש, או מישהו שכבר קיים באנשי הקשר"); const w = o.querySelector('[data-f="who"]'); if (w) w.focus(); return; }
    const lines = R.lines.filter(l => String(l.name).trim()), addStock = lines.filter(l => l.stock && num(l.got) > 0);
    if (addStock.length && !canStock()) return;
    R.busy = true; const btns = o.querySelectorAll(".ln-df button"); btns.forEach(b => { b.disabled = true; }); const t0 = btns[0].textContent; btns[0].textContent = "שומר…";
    let url = "";
    try { if (R.file) { const ref = storage.ref().child(`uploads/vendor-invoices/${Date.now()}_${R.file.name || "invoice.jpg"}`); await ref.put(R.file); url = await ref.getDownloadURL(); } }
    catch (e) { console.error(e); R.busy = false; btns.forEach(b => { b.disabled = false; }); btns[0].textContent = t0; return err("הקובץ לא עלה, ולכן שום דבר לא נשמר. אפשר ללחוץ שוב. (" + (e.message || "שגיאה") + ")"); }
    const did = [], now = new Date().toISOString(), docType = R.paid ? "קבלה" : "חשבונית";
    const c = whoOf(R), vendor = c ? c.name : sup, alias = !!c && !contactOf(sup);
    if (alias) { c.aliases = [...new Set((Array.isArray(c.aliases) ? c.aliases : []).concat(sup))]; scheduleSave("contacts", "contactsSaved"); }
    const doc = url ? { name: docType, topic: DOC_TOPICS.includes(R.topic) ? R.topic : "", docType, fileUrl: url, uploadedAt: today() } : null;
    const desc = lines.length ? lines.slice(0, 3).map(l => String(l.name).trim()).join(", ") + (lines.length > 3 ? " ועוד" : "") : docType + (R.docNo ? " " + R.docNo : "");
    let vp = null, task = null, where = "";
    if (R.target.charAt(0) === "t") { task = data.tasks.find(t => t.id === Number(R.target.slice(1))) || null; }
    else if (R.target.charAt(0) === "v") { vp = data.vendorPayments.find(v => v.id === Number(R.target.slice(1))) || null; if (vp) task = data.tasks.find(t => t.vendorPayId === vp.id) || null; }
    if (task) { if (doc) { task.docs = task.docs || []; task.docs.push(Object.assign({}, doc)); } if (!vp) vp = ensureTaskVendorPay(task); where = "נוסף למשימה: " + (task.desc || ""); scheduleSave("tasks", "tasksSaved"); if (doc && !(vp.docs || []).some(d => d && d.fileUrl === url)) { vp.docs = vp.docs || []; vp.docs.push(Object.assign({}, doc)); } }
    else if (vp) { if (doc) { vp.docs = vp.docs || []; vp.docs.push(doc); } where = "נוסף לתשלום הקיים: " + (vp.desc || vp.vendor || ""); }
    else {
      vp = { id: nextId() + 7000, vendor, desc, amount: tot, approved: false, paid: false, bank: "", branch: "", account: "", holder: "", sourceType: "רכש/ספק", docs: doc ? [doc] : [], notes: "מקור: חשבוניות וקבלות", jobTopic: R.topic };
      data.vendorPayments.push(vp);
    }
    if (!vp.vendor) vp.vendor = vendor;
    if (tot > 0 && num(vp.amount) !== tot) { if (num(vp.amount) > 0) did.push(`הסכום עודכן מ-${money(num(vp.amount))} ל-${money(tot)}`); vp.amount = tot; }
    if (R.docNo.trim()) vp.docNo = R.docNo.trim(); if (isoOk(R.docDate)) vp.docDate = R.docDate; else if (!vp.docDate) vp.docDate = today();
    if (lines.length) vp.lines = (vp.lines || []).concat(lines.map(l => ({ name: String(l.name).trim(), raw: l.raw || "", qty: num(l.qty), got: num(l.got), price: num(l.price), stock: !!l.stock })));
    if (send || R.paid) vp.approved = true;
    if (R.paid && !vpIsPaid(vp)) { vp.paid = true; vp.paymentStatus = "שולם"; vp.paidAt = isoOk(R.docDate) && R.docDate <= today() ? new Date(R.docDate + "T12:00:00").toISOString() : now; }
    scheduleSave("vendorPayments", "vendorPaySaved");
    if (!c) { data.contacts.push({ id: nextId() + 6000, name: vendor, contactType: "ספק", specialty: R.topic === "אחר" ? "" : R.topic, phone: "", email: "", priceType: "", cost: "", notes: "", createdAt: today(), fromInvoice: true }); scheduleSave("contacts", "contactsSaved"); }
    if (addStock.length) { addStock.forEach(l => stockAdd(l.name, num(l.got), "קנייה מ" + vendor, num(l.price))); saveStock(); }
    did.unshift(R.paid ? "נרשם כתשלום ששולם, ומופיע אצל מנהל החשבונות" : send ? "מופיע במסך של מנהל החשבונות, לתשלום" : "נשמר אצלך. עוד לא הועבר למנהל החשבונות");
    if (where) did.push(where); if (!c) did.push(`נפתח כרטיס ספק חדש: ${vendor}`); if (alias) did.push(`השם "${sup}" נשמר בכרטיס של ${vendor}. בפעם הבאה הוא יזוהה לבד`);
    if (addStock.length) did.push("נכנס למלאי: " + addStock.map(l => num(l.got) + " " + l.name).join(", "));
    const ms = lines.filter(l => num(l.got) < num(l.qty)); if (ms.length) did.push("סומן שעוד לא הגיע: " + ms.map(l => (num(l.qty) - num(l.got)) + " " + l.name).join(", "));
    R.done = true; R.busy = false; R.vpId = vp.id;
    safe(refreshJobViews); safe(() => renderContacts());
    if (send && !R.paid && !String(acxBankFor("v", vp).account || "").trim()) did.push("לספק הזה עוד אין פרטי בנק. אפשר להשלים אותם בדוח למנהל החשבונות");
    if (o.isConnected) o.innerHTML = `<div class="ln-dl sm" role="dialog" aria-modal="true" aria-label="נשמר"><div class="ln-dh"><h2>נשמר: ${esc(vendor)}${tot ? ", " + money(tot) : ""}</h2><button type="button" class="ln-x" data-close aria-label="סגירה">${ico("close", 20)}</button></div><div class="ln-db"><ul class="ln-did">${did.map(x => `<li>${ico("check", 17)}<span>${esc(x)}</span></li>`).join("")}</ul></div>
      <div class="ln-df"><button type="button" class="ln-b go" data-close>סיימתי</button><button type="button" class="ln-b gh" data-a="again">עוד חשבונית</button>${send && !R.paid ? '<button type="button" class="ln-b gh" data-a="msg">הודעה למנהל החשבונות</button>' : ""}</div></div>`;
    if (R.url) setTimeout(() => URL.revokeObjectURL(R.url), 5000);
    if (window.shAlertsReset) shAlertsReset();
  }

  window.lnReview = x => { if (!admin()) return; const R = make(x.d, x.file); R.err = x.err || ""; return form(R, x.other); };
  window.lnInvoice = () => {
    if (!admin()) return;
    const o = overlay(`<div class="ln-dl sm" role="dialog" aria-modal="true" aria-label="חשבונית הגיעה"><div class="ln-dh"><h2>חשבונית הגיעה</h2><button type="button" class="ln-x" data-close aria-label="סגירה">${ico("close", 20)}</button></div>
      <div class="ln-db" id="lnPick"><label class="ln-drop">${ico("upload", 30)}<b>לצלם או לבחור קובץ</b><span>הפרטים והמוצרים יתמלאו לבד, ואתה רק בודק</span><input type="file" accept="image/*,application/pdf" id="lnFile"></label><button type="button" class="ln-lk" id="lnMan">בלי קובץ, למלא ידנית</button></div></div>`);
    $("lnMan").onclick = () => { o.remove(); const f = form(make(null, null), null); const i = f.querySelector('[data-f="supplier"]'); if (i) i.focus(); };
    $("lnFile").onchange = async e => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      $("lnPick").innerHTML = '<div class="ln-rd"><i></i><b id="lnStep">מכין את הקובץ</b></div>';
      let res = null; try { res = await aiRead({ task: "document", file, hint: lnHint(), onStep: t => { const s = $("lnStep"); if (s) s.textContent = t; } }); } catch (er) { res = { ok: false, error: er.message }; }
      if (!o.isConnected) return; o.remove();
      const d = res && res.ok ? res.data : null;
      const R = lnReview({ d, file, err: d ? "" : (res && res.error) || "שגיאה", other: window.shAIReview ? () => shAIReview(d || {}, file, "files") : null });
      if (d && !["invoice", "receipt", "invoice_receipt"].includes(d.doc_type) && R) { const n = R.querySelector("#lnDup"); if (n) n.insertAdjacentHTML("beforebegin", `<div class="ln-n w">המסמך נקרא כ${esc(d.doc_type_he || "מסמך אחר")}, לא כחשבונית. למטה אפשר לשמור אותו כמסמך אחר.</div>`); }
    };
  };

  /* ---------- כרטיס ספק: מה קניתי ממנו ---------- */
  window.lnBoughtHtml = c => safe(() => {
    if (!admin()) return ""; const V = (data.vendorPayments || []).filter(v => v && v.vendor && (ctMatchName(c, v.vendor) || norm(v.vendor) === norm(c.name))), P = products(V);
    if (!P.length) return "";
    return `<div class="ct-box"><h4>מה קניתי ממנו</h4><div class="ln-rows">${P.slice(0, 12).map(prodRow).join("")}</div>${P.length > 12 ? `<div class="ct-soft">מוצגים 12 האחרונים מתוך ${P.length}</div>` : ""}</div>`;
  }, "");

  /* ---------- בית: שורה לכל טאב ---------- */
  const HOME = ["tasks", "files", "accountant", "procurement", "licensing", "staff", "keys", "equipment", "projects", "finance"];
  window.lnHome = D => !admin() || !D ? "" : safe(() => `<section class="ln-home"><div class="ln-hh"><h2>איפה כל דבר עומד</h2><button type="button" class="ln-b go" data-ln="inv">${ico("upload")}חשבונית הגיעה</button></div><div class="ln-hl">${HOME.filter(t => canOpenTab(t)).map(t => `<button type="button" data-ln="tab" data-k="${t}"><b>${esc(tabLabels[t] || t)}</b><span>${lnSay(t, D)}</span></button>`).join("")}</div></section>`, "");

  /* ---------- אירועים ---------- */
  document.addEventListener("click", e => {
    if (!e.target.closest) return;
    const p = e.target.closest("[data-ln-p]");
    if (p) { const el = p.parentNode, x = (el._L || [])[Number(p.dataset.i)]; if (x) safe(() => x.go(x.on)); soon(30); return; }
    const b = e.target.closest("[data-ln]");
    if (!b) { soon(80); return; }
    if (!admin()) return;
    const a = b.dataset.ln, k = b.dataset.k;
    if (a === "view") { S.view = k; S.q = ""; files(); }
    else if (a === "inv") lnInvoice();
    else if (a === "tab") switchTab(k);
    else if (a === "bulk") transfer(readyJobs(jobsBase().base));
    else if (a === "mbulk") transfer(readyJobs(collectJobs().filter(j => lnMonth(j) === S.month)));
    else if (a === "msg") acxOpenSend(["v" + k]);
    else if (a === "card") { switchTab("contacts"); setTimeout(() => ctOpen(Number(k)), 80); }
    else if (a === "supinv") { S.view = "inv"; jobsUi.filter = "all"; jobsUi.topic = ""; jobsUi.q = k; const s = $("jobsSearch"); if (s) s.value = k; renderFiles(); }
    else if (a === "mpdf") { const o = { f: jobsUi.filter, t: jobsUi.topic, q: jobsUi.q }; jobsUi.month = S.month; jobsUi.filter = "all"; jobsUi.topic = ""; jobsUi.q = ""; try { printJobsSummary(); } finally { jobsUi.month = ""; jobsUi.filter = o.f; jobsUi.topic = o.t; jobsUi.q = o.q; } }
    else if (a === "snew") { if (canStock()) stockEdit(0); }
    else if (a === "sedit") stockEdit(Number(k));
    else if (a === "st") { const x = stock().find(s => s.id === Number(k)); if (x && canStock()) { stockAdd(x.name, Number(b.dataset.i), "עדכון ידני"); saveStock(); files(); } }
    else if (a === "got") {
      const vp = data.vendorPayments.find(v => v.id === Number(k)), l = vp && vp.lines && vp.lines[Number(b.dataset.i)]; if (!l) return;
      const n = num(l.qty) - num(l.got); if (!(n > 0) || (l.stock && !canStock())) return;
      l.got = num(l.qty); scheduleSave("vendorPayments", "vendorPaySaved");
      if (l.stock) { stockAdd(l.name, n, "הגיע מאוחר, " + (vp.vendor || "")); saveStock(); }
      renderFiles(); jobToast(l.stock ? `${l.name}: נרשם שהגיע ונכנס למלאי` : `${l.name}: נרשם שהגיע`);
    }
  });
  document.addEventListener("input", e => { if (e.target.id === "lnQ") { S.q = e.target.value; clearTimeout(S.tm); S.tm = setTimeout(files, 180); } });
  document.addEventListener("change", e => { if (e.target.id === "lnMonthSel") { S.month = e.target.value; files(); } else soon(80); });

  const oldFiles = window.renderFiles;
  window.renderFiles = function(){ const r = oldFiles.apply(this, arguments); safe(files); return r; };
  const oldAcx = window.renderAccountantReport;
  window.renderAccountantReport = function(){ const r = oldAcx.apply(this, arguments); soon(40); return r; };
  const oldStaff = window.renderStaff;
  window.renderStaff = function(){ const r = oldStaff.apply(this, arguments); safe(() => path("staff")); return r; };
  const main = document.querySelector("main");
  if (main) new MutationObserver(ms => { if (ms.some(m => m.target.classList && m.target.classList.contains("tab"))) soon(60); }).observe(main, { attributes: true, subtree: true, attributeFilter: ["class"] });
  setInterval(() => { if (document.visibilityState !== "hidden" && admin()) soon(1); }, 2500);
  soon(300);
})();
