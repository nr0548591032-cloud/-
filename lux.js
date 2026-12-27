/* ======================================================================
   הבניין (דצמבר 2026) – מסך הבניין במחשב ובטלפון, ו"דבר אחד בכל פעם".
   שכבת תצוגה. כל פעולה כאן קוראת לפונקציה שכבר קיימת באפליקציה
   (tkAction / wtRemind / mtToggle / ההתראות של לוח הבקרה).
   שום הודעה לא נשלחת לבד: וואטסאפ נפתח עם הנוסח, והשליחה בידיים שלך.
   השמירה היחידה: uiPrefs.focus – מה נדחה ל"מחר" או ל"שבוע הבא" ב"דבר אחד בכל פעם".
   ====================================================================== */
(function(){
  "use strict";
  /* global data, dbCollect, dbAlerts, dbHealth, dbAllowed, dbGo, dbHebDate, dbGreeting, dbSpOpen, dbStaffOpen, dbAcctOpen, dbSafe, fmtMoney,
     tkStatus, tkIsLate, tkDaysTo, tkPrio, tkToday, tkAddDays, tkAction, tkOpen, tkNewTask, tkSave, tkFreshIds, tkOpenSlipForTasks, tkArchived, tkCode,
     mtToggle, mtOpenEdit, renderDashboard, renderTasks, switchTab, setJobsFilter, setKeysSubTab, renderKeyCards, currentRole, schoolYearLabel, currentSchoolYearStart, licUi, renderLic, saveUiPrefs, SP */

  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var admin = function(){ try { return currentRole === "admin"; } catch (e) { return false; } };
  var can = function(t){ try { return dbAllowed(t); } catch (e) { return false; } };
  var phone = function(){ return window.innerWidth <= 760; };
  var IC = {
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-5.8 6-5.8s6 2.3 6 5.8M15.5 5a3.2 3.2 0 010 6M17.5 14.5c2.1.9 3.5 2.9 3.5 5.5"/>',
    cart: '<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
    book: '<path d="M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0zM12 5v14"/>',
    file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
    tasks: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 9l1.5 1.500L12 8M8 15l1.5 1.500L12 14M14.5 9.500H17M14.5 15.500H17"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', focus: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.500l4.5 4.500L19 7.5"/>', back: '<path d="M9 6l6 6-6 6"/>'
  };
  var ic = function(n, s){ s = s || 19; return '<svg aria-hidden="true" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || "") + '</svg>'; };

  /* ---------- באיזו קומה המשימה ----------
     0 = גג, 1..6 = קומה 6..1 (מלמעלה למטה). ריק = בלי קומה מסוימת. הנתונים לא משתנים – רק קוראים את "מקום" ואת התיאור. */
  var NAMES = ["גג", "6", "5", "4", "3", "2", "1"];
  var WORDS = [["ראשונה", 1], ["שנייה", 2], ["שניה", 2], ["שלישית", 3], ["רביעית", 4], ["חמישית", 5], ["שישית", 6], ["ששית", 6]];
  var ROOF = /(^|[^א-ת])(?:[ומבל]?ה?)?גג(?:ות)?(?![א-ת])/;
  function floorsIn(txt, many){
    txt = String(txt || ""); var out = [];
    var add = function(n){ n = Number(n); if (n >= 1 && n <= 6 && out.indexOf(7 - n) === -1) out.push(7 - n); };
    var re = /קומ(?:ה|ות|ת)\s*((?:\d+)(?:\s*(?:,|ו-?|\+|\/|-|\s)\s*\d+)*)/g, m;
    while ((m = re.exec(txt))) { (m[1].match(/\d+/g) || []).slice(0, many ? 6 : 1).forEach(add); if (!many && out.length) break; }
    if (!out.length) WORDS.some(function(w){ if (new RegExp("קומה\\s+" + w[0]).test(txt)) { add(w[1]); return true; } return false; });
    if (!out.length && many && /^\s*[1-6]\s*$/.test(txt)) add(txt);
    if (ROOF.test(txt)) out.unshift(0);
    return out;
  }
  function floorsOf(t){ var a = floorsIn(t.place, true); return a.length ? a : floorsIn(t.desc, false).slice(0, 1); }
  window.luxFloorsOf = floorsOf;

  function openTasks(D){
    var old = (D.oldOpen || []);
    return (D.open || []).concat(old).filter(function(t){ return t && !old_arch(t); });
  }
  function old_arch(t){ try { return typeof tkArchived === "function" && tkArchived(t); } catch (e) { return false; } }
  function late(t){ try { return !!tkIsLate(t); } catch (e) { return false; } }
  function map(D){
    var F = NAMES.map(function(){ return []; }), G = [];
    openTasks(D).forEach(function(t){ var f = floorsOf(t); if (!f.length) G.push(t); f.forEach(function(i){ F[i].push(t); }); });
    var srt = function(a, b){ return (late(b) - late(a)) || (tkPrio(a) - tkPrio(b)) || String(a.due || "9999").localeCompare(String(b.due || "9999")); };
    F.forEach(function(l){ l.sort(srt); }); G.sort(srt);
    return { F: F, G: G, late: F.map(function(l){ return l.filter(late).length; }) };
  }

  /* ---------- ציור הבניין (החזית של הישיבת, לפי התמונה) ---------- */
  var FC = { L: [[150,205],[262,122],[262,1085],[150,1085]], A: [[262,122],[706,122],[706,1085],[262,1085]], B: [[706,122],[772,78],[772,1085],[706,1085]],
    C: [[772,78],[1034,78],[1034,1085],[772,1085]], E: [[1034,78],[1056,64],[1056,1085],[1034,1085]], D: [[1056,64],[1230,64],[1230,1085],[1056,1085]] };
  var WALL = { L: "st2", A: "st1", B: "st3", C: "st0", E: "rk2", D: "rk1" };
  function building(k, bh, ox, mini, M0, sel){
    var top = 52 * k + (mini ? 26 : 40), dy = top - 75 * k, r1 = function(n){ return Math.round(n * 10) / 10; }, o = "";
    var pt = function(x, y){ return [x * k + ox - 30 * k, y * k + dy]; };
    var M = function(f, u, v){ var q = FC[f], a = q[0], b = q[1], c = q[2], d = q[3];
      return pt((1 - v) * ((1 - u) * a[0] + u * b[0]) + v * ((1 - u) * d[0] + u * c[0]), (1 - v) * ((1 - u) * a[1] + u * b[1]) + v * ((1 - u) * d[1] + u * c[1])); };
    var P = function(L){ return L.map(function(p){ return r1(p[0]) + "," + r1(p[1]); }).join(" "); };
    var q = function(f, u0, v0, u1, v1){ return P([M(f, u0, v0), M(f, u1, v0), M(f, u1, v1), M(f, u0, v1)]); };
    var poly = function(pts, fill, x){ return '<polygon points="' + pts + '" fill="' + fill + '"' + (x || "") + '/>'; };
    var win = function(f, u0, v0, u1, v1, c){ return '<polygon class="w ' + (c || "") + '" points="' + q(f, u0, v0, u1, v1) + '"/>'; };
    var W = Math.round(1240 * k + 2 * ox), st = pt(0, 1085)[1], street = st + bh, Hh = Math.round(street + (mini ? 34 : 56)), x0 = pt(150, 0)[0], x1 = pt(1230, 0)[0];
    var cls = function(i){ return (M0.late[i] ? "hot " : M0.F[i].length ? "has " : "") + (sel === i ? "sel" : ""); };
    [[-70,105],[30,80],[1330,95],[1430,120]].forEach(function(t){ var c = pt(t[0], 1000); o += '<circle cx="' + r1(c[0]) + '" cy="' + r1(c[1]) + '" r="' + r1(t[1] * k * 1.25) + '" fill="var(--near2)"/>'; });
    o += poly(P([pt(62, 1090), pt(70, 930), pt(96, 850), pt(150, 828), pt(150, 1090)]), "var(--rk2)");
    "LABCED".split("").forEach(function(f){ o += poly(q(f, 0, 0, 1, 1), "var(--" + WALL[f] + ")"); });
    var d = ""; "LABCD".split("").forEach(function(f){ for (var j = 1; j < 40; j++) { if (j % 8 === 0) continue; var a = M(f, 0, j / 40), b = M(f, 1, j / 40); d += "M" + r1(a[0]) + " " + r1(a[1]) + "L" + r1(b[0]) + " " + r1(b[1]); } });
    o += '<path d="' + d + '" stroke="#7a5230" stroke-opacity="' + (mini ? .09 : .13) + '" fill="none"/>';
    for (var i = 0; i < 5; i++) {
      var v = i * .2, g = "";
      if (i < 4) {
        [[.06,.37],[.47,.78],[.9,1]].forEach(function(u){ var e = u[1] < 1 ? .07 : .02;
          g += poly(q("A", u[0], v + .028, u[1], v + .172), "var(--rk1)") + poly(q("A", u[0], v + .165, u[1], v + .178), "var(--rk3)") + win("A", u[0] + e, v + .04, u[1] - (u[1] < 1 ? e : 0), v + .083, "k"); });
        g += poly(q("L", .42, v + .02, .72, v + .17), "var(--rk2)") + win("L", .48, v + .03, .66, v + .08) + win("L", .14, v + .06, .26, v + .11);
      } else {
        [[.13,.35],[.52,.73],[.91,1]].forEach(function(u){
          g += poly(q("A", u[0] - .05, v + .015, Math.min(1, u[1] + .05), v + .2), "var(--rk1)") + win("A", u[0], v + .035, u[1], v + .2, "gl k");
          var m = (u[0] + u[1]) / 2, a = M("A", m, v + .035), b = M("A", m, v + .2), c = M("A", u[0], v + .09), e = M("A", u[1], v + .09);
          g += '<path d="M' + r1(a[0]) + " " + r1(a[1]) + "L" + r1(b[0]) + " " + r1(b[1]) + "M" + r1(c[0]) + " " + r1(c[1]) + "L" + r1(e[0]) + " " + r1(e[1]) + '" stroke="#2c5166" stroke-width="1.3"/>'; });
        g += win("L", .36, v + .05, .58, v + .2, "gl");
      }
      if (i < 2) g += win("B", .2, v + .06, .4, v + .125);
      var c3 = i === 3 ? .045 : 0; g += win("C", .38, v + .075 - c3, .57, v + .14 - c3, "k");
      if (i) [[.28,.365],[.585,.67]].forEach(function(u){ g += poly(q("C", u[0], v + .07 - c3, u[1], v + .15 - c3), "#fffaf0", ' stroke="#b79b78" stroke-width=".7"'); });
      g += win("D", .28, v + .07, .5, v + .125);
      var ring = [["L",0],["A",0],["B",0],["C",0],["E",0],["D",0],["D",1]].map(function(a){ return M(a[0], a[1], v); }).concat([["D",1],["D",0],["E",0],["C",0],["B",0],["A",0],["L",0]].map(function(a){ return M(a[0], a[1], v + .2); }));
      o += '<g data-lx-g="' + (i + 1) + '" class="' + cls(i + 1) + '" style="--d:' + (.9 - i * .15).toFixed(2) + 's">' + g + '<polygon class="ol" points="' + P(ring) + '"/></g>';
      if (i < 4) o += '<polyline points="' + P([["L",0],["A",0],["B",0],["C",0],["C",1]].map(function(a){ return M(a[0], a[1], v + .2); })) + '" fill="none" stroke="var(--cr)" stroke-width="' + (mini ? 2 : 3) + '"/>';
    }
    if (!mini && k > .33) { var s = M("C", .5, .72); [["ישיבת",0,10],["תומכי תמימים",14,16],["חב״ד ליובאוויטש",25,10],["בני ברק",35,9]].forEach(function(t){
      o += '<text x="' + r1(s[0]) + '" y="' + r1(s[1] + t[1] * k / .405) + '" text-anchor="middle" direction="rtl" font-size="' + r1(t[2] * k / .405) + '" class="sg">' + t[0] + '</text>'; }); }
    var cp = [["L",0],["A",0],["B",0],["C",0],["E",0],["D",0],["D",1]].map(function(a){ return M(a[0], a[1], 0); }), cw = 20 * k;
    var up = function(n){ return P(cp.map(function(p){ return [p[0], p[1] - cw * n]; })); };
    o += '<g fill="none" stroke-linejoin="round"><polyline points="' + P(cp) + '" stroke="var(--rk3)" stroke-width="' + r1(cw * 1.2) + '"/><polyline points="' + up(.8) + '" stroke="var(--gold)" stroke-width="' + r1(cw * .7) + '"/><polyline points="' + up(1.25) + '" stroke="#fffaf0" stroke-width="' + r1(cw * .5) + '"/></g>';
    o += '<g data-lx-g="0" class="roof ' + cls(0) + '"><polyline class="ol" points="' + up(.6) + '" style="fill:none;stroke-width:' + r1(cw * 1.9) + '"/></g>';
    /* קומה 1 – בגובה שתי הכניסות */
    var g1 = ""; "LABCED".split("").forEach(function(f){ var a = M(f, 0, 1), b = M(f, 1, 1); g1 += '<rect x="' + r1(a[0]) + '" y="' + r1(st) + '" width="' + r1(b[0] - a[0] + .6) + '" height="' + bh + '" fill="var(--' + WALL[f] + ')"/>'; });
    [["A",[[.06,.24],[.31,.49],[.56,.74],[.81,.95]]],["C",[[.12,.4],[.58,.86]]],["D",[[.25,.6]]]].forEach(function(x){ x[1].forEach(function(u, n){ var a = M(x[0], u[0], 1)[0], b = M(x[0], u[1], 1)[0];
      g1 += '<rect class="w ' + (n === 1 ? "k" : "") + '" x="' + r1(a) + '" y="' + r1(st + bh * .14) + '" width="' + r1(b - a) + '" height="' + r1(bh * .34) + '" rx="2"/>'; }); });
    o += '<g data-lx-g="6" class="' + cls(6) + '" style="--d:.1s">' + g1 + '<rect class="ol" x="' + r1(x0) + '" y="' + r1(st) + '" width="' + r1(x1 - x0) + '" height="' + bh + '"/></g><path d="M' + r1(x0) + " " + r1(st) + "H" + r1(x1) + '" stroke="var(--cr)" stroke-width="' + (mini ? 2 : 3) + '"/>';
    /* רחוב, מדרכה, אבן שפה */
    var pv = mini ? 8 : 13;
    o += '<rect x="-1500" y="' + r1(street) + '" width="4600" height="' + pv + '" fill="var(--pave)"/><rect x="-1500" y="' + r1(street + pv) + '" width="4600" height="600" fill="var(--road)"/><path d="M-1500 ' + r1(street + pv + 2) + 'H3100" stroke="#f4efe6" stroke-width="5"/><path d="M-1500 ' + r1(street + pv + 2) + 'H3100" stroke="#c4473a" stroke-width="5" stroke-dasharray="26 26"/>';
    /* חומה, שער חירום סגור באמצע, ושתי הכניסות הפתוחות */
    var wh = mini ? 30 : 50, lo = mini ? 16 : 26, wt = street - wh, gl = pt(20, 0)[0] - (mini ? 6 : 22), gr = pt(1290, 0)[0] + (mini ? 22 : 46), ge = pt(905, 0)[0], gw = mini ? 26 : 44;
    [[-1500, gl - gw / 2, wt], [gl + gw / 2, x0, wt], [x0, ge - gw * .4, street - lo], [ge + gw * .4, x1, street - lo], [x1, gr - gw / 2, wt], [gr + gw / 2, 3100, wt]].forEach(function(a){
      var h = street - a[2]; if (a[1] - a[0] < 3) return;
      o += '<rect x="' + r1(a[0]) + '" y="' + r1(a[2] + 5) + '" width="' + r1(a[1] - a[0]) + '" height="' + r1(h - 5) + '" fill="var(--wl)"/><path d="M' + r1(a[0]) + " " + r1(a[2] + 4) + "H" + r1(a[1]) + '" stroke="var(--wl2)" stroke-width="5"/><path d="M' + r1(a[0]) + " " + r1(a[2] + h * .45) + "H" + r1(a[1]) + "M" + r1(a[0]) + " " + r1(a[2] + h * .72) + "H" + r1(a[1]) + '" stroke="#7a3f22" stroke-opacity=".2"/>'; });
    [[gl - gw / 2, wt], [gl + gw / 2, wt], [gr - gw / 2, wt], [gr + gw / 2, wt], [ge - gw * .4, street - lo], [ge + gw * .4, street - lo]].forEach(function(a){
      o += '<rect x="' + r1(a[0] - 5) + '" y="' + r1(a[1] - 4) + '" width="10" height="' + r1(street - a[1] + 4) + '" fill="var(--wl2)"/><rect x="' + r1(a[0] - 7) + '" y="' + r1(a[1] - 8) + '" width="14" height="5" fill="var(--wl)"/>'; });
    var gy = street - lo - (mini ? 8 : 14), bars = ""; for (var z = 0; z < 5; z++) bars += "M" + r1(ge - gw * .4 + 6 + z * (gw * .8 - 12) / 4) + " " + r1(gy) + "V" + r1(street);
    o += '<rect x="' + r1(ge - gw * .4 + 5) + '" y="' + r1(gy) + '" width="' + r1(gw * .8 - 10) + '" height="' + r1(street - gy) + '" fill="#8c8a84" fill-opacity=".45"/><path d="' + bars + '" stroke="#f6f2e8" stroke-width="1.8"/>';
    [gl, gr].forEach(function(x){ o += '<path d="M' + r1(x - gw / 2 + 5) + " " + r1(street) + "V" + r1(wt + 2) + "h" + r1(gw - 10) + "V" + r1(street) + '" fill="#f6d88d" stroke="var(--gold)" stroke-width="2"/>'; });
    /* אזורי לחיצה על הקומות, ועיגולי הקומות */
    var hits = "", chips = "", cs = mini ? 34 : 36;
    for (var n = 0; n < 7; n++) {
      var ps; if (n === 0) ps = cp.map(function(p){ return [p[0], p[1] - (mini ? 30 : 42)]; }).concat(cp.slice().reverse().map(function(p){ return [p[0], p[1] - 4 * k]; }));
      else if (n < 6) { var vv = (n - 1) * .2; ps = ["L","A","B","C","D"].map(function(f){ return M(f, 0, vv); }).concat([M("D", 1, vv), M("D", 1, vv + .2)], ["D","C","B","A","L"].map(function(f){ return M(f, 0, vv + .2); })); }
      else ps = [[x0, st], [x1, st], [x1, street], [x0, street]];
      hits += '<button type="button" tabindex="-1" aria-hidden="true" class="lx-hit" data-lx-fl="' + n + '" style="clip-path:polygon(' + ps.map(function(p){ return Math.round(p[0]) + "px " + Math.round(p[1]) + "px"; }).join(",") + ')"></button>';
      var y = n === 0 ? M("D", 1, 0)[1] - cs * .7 : n < 6 ? M("D", 1, (n - .5) * .2)[1] : st + bh * (mini ? .4 : .3), L = M0.late[n], c = M0.F[n].length;
      chips += '<button type="button" class="lx-chip' + (sel === n ? " on" : "") + '" data-lx-fl="' + n + '" aria-pressed="' + (sel === n) + '" aria-label="' + (n ? "קומה " + NAMES[n] : "גג") + (c ? ", " + (c === 1 ? "עבודה אחת פתוחה" : c + " עבודות פתוחות") : ", רגועה") + '" style="left:' + Math.round(x1 + cs * .85 - cs / 2) + "px;top:" + Math.round(y - cs / 2) + "px;width:" + cs + "px;height:" + cs + 'px">' + NAMES[n] + (c ? '<i class="' + (L ? "late" : "") + '">' + c + '</i>' : "") + '</button>';
    }
    var gates = "";
    if (!mini) [[gl, "כניסת ספקים", "procurement"], [gr, "כניסה", "keys"]].forEach(function(a){ if (can(a[2])) gates += '<button type="button" class="lx-gate" data-lx="' + a[2] + '" title="' + (a[2] === "keys" ? "מפתחות" : "רכש ואספקה") + '" style="left:' + Math.round(a[0]) + "px;top:" + Math.round(street + pv + 8) + 'px">' + a[1] + '</button>'; });
    if (can("licensing")) gates += '<button type="button" class="lx-egate" data-lx="licensing" aria-label="שער חירום סגור – רישוי ובטיחות" title="שער חירום – רישוי ובטיחות" style="left:' + Math.round(ge - 22) + "px;top:" + Math.round(street - 44) + 'px"></button>';
    return '<div class="lx-b" dir="ltr" style="width:' + W + "px;height:" + Hh + 'px"><svg aria-hidden="true" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + " " + Hh + '">' + o + '</svg>' + hits + chips + gates + '</div>';
  }
  var FAR = '<svg class="lx-far" aria-hidden="true" preserveAspectRatio="xMidYMax slice" viewBox="0 0 1200 520"><path d="M0 330C160 270 300 300 440 280S760 240 900 280s210 10 300-20V520H0z" fill="var(--far)"/><path d="M0 380V350h40v-24h34v30h50v-44h22v-14h12v14h22v50h60v-30h44v36h70v-22h30v-30h60v30h34v30h90v-26h36v-30h40v40h66v20h80v-44h30v-20h26v50h60v-26h50v32h70v-40h36v-24h44v60h56v164H0z" fill="var(--mid)"/></svg>';
  var STARS = (function(){ var s = ""; for (var i = 0; i < 46; i++) s += '<circle cx="' + (i * 173 + 40) % 1000 + '" cy="' + (i * 97 + 20) % 300 + '" r="' + (1 + (i % 3) * .6) + '" opacity="' + (.5 + (i % 5) * .1).toFixed(1) + '"/>'; return '<svg class="lx-stars" aria-hidden="true" viewBox="0 0 1000 400" preserveAspectRatio="xMidYMin slice" fill="#f5e9c8">' + s + '</svg>'; })();
  function skyOf(h){ return h >= 5 && h < 10 ? "morn" : h >= 10 && h < 16 ? "noon" : h >= 16 && h < 18 ? "dusk" : "eve"; }

  /* ---------- הכרטיס של הקומה ---------- */
  var S = { sel: null, gen: false, all: false };
  function defFloor(M0){ var b = -1, best = -1; M0.F.forEach(function(l, i){ var s = M0.late[i] * 100 + l.length; if (s > best) { best = s; b = i; } }); return best > 0 ? b : 6; }
  function whenTxt(t){
    var n = null; try { n = t.due ? tkDaysTo(t.due) : null; } catch (e) {}
    if (n === null) return "בלי תאריך יעד";
    return n < 0 ? (n === -1 ? "באיחור יום" : "באיחור " + (-n) + " ימים") : n === 0 ? "להיום" : n === 1 ? "למחר" : "בעוד " + n + " ימים";
  }
  function taskRow(t){
    var isLate = late(t), who = String(t.assignee || "").trim(), b = "";
    if (admin()) {
      b = !who ? '<button type="button" class="lx-btn p" data-lx-act="assign" data-id="' + t.id + '">שיבוץ איש מקצוע</button>'
        : !t.sentAt ? '<button type="button" class="lx-btn p" data-lx-act="send" data-id="' + t.id + '">שליחת הודעה</button>'
        : '<button type="button" class="lx-btn p" data-lx-act="nudge" data-id="' + t.id + '">שליחת תזכורת</button>';
      b += '<button type="button" class="lx-btn" data-lx-act="done" data-id="' + t.id + '">בוצע</button>';
    }
    return '<div class="lx-t"><button type="button" class="lx-tt" data-lx-act="open" data-id="' + t.id + '"><b>' + esc(t.desc || "משימה בלי תיאור") + '</b><span>' + esc(who || "עוד לא שובץ") + ' · <em class="' + (isLate ? "late" : "") + '">' + whenTxt(t) + '</em></span></button><div class="lx-ta">' + b + '</div></div>';
  }
  function panel(M0, mini){
    var gen = S.gen && M0.G.length, i = S.sel, list = gen ? M0.G : M0.F[i], max = mini ? 2 : 3, shown = S.all ? list : list.slice(0, max);
    var keys = 0; if (!gen && i && can("keys")) (data.keysInventory || []).forEach(function(k){ if (k && String(k.floor).trim() === NAMES[i]) keys++; });
    return '<div class="lx-ph"><h2>' + (gen ? "כללי" : i ? "קומה " + NAMES[i] : "גג") + '</h2>' +
      (gen ? '<span>בלי קומה מסוימת</span>' : keys ? '<button type="button" class="lx-lnk" data-lx="floorkeys">' + keys + ' מפתחות</button>' : '') + '</div>' +
      (list.length ? shown.map(taskRow).join("") + (list.length > max ? '<button type="button" class="lx-lnk more" data-lx="all">' + (S.all ? "הצגת פחות" : "עוד " + (list.length - max) + " בקומה הזו") + '</button>' : "")
        : '<div class="lx-t calm"><b>הכול רגוע כאן</b><span>אין עבודות פתוחות</span></div>') +
      '<div class="lx-pf">' + (admin() && !gen ? '<button type="button" class="lx-lnk" data-lx="newhere">' + ic("plus", 15) + (i ? "משימה חדשה בקומה " + NAMES[i] : "משימה חדשה בגג") + '</button>' : '') +
      (M0.G.length && !gen ? '<button type="button" class="lx-lnk" data-lx="general">' + M0.G.length + (M0.G.length === 1 ? " עבודה" : " עבודות") + ' בלי קומה</button>' : '') + '</div>';
  }
  function lineOf(M0, alerts){
    var n = M0.late.filter(Boolean).length;
    if (n) return n === 1 ? "מקום אחד מחכה לך, שאר הבניין רגוע" : n + " מקומות מחכים לך, שאר הבניין רגוע";
    return M0.F.some(function(l){ return l.length; }) ? "אין עבודות באיחור, יש עבודות בדרך" : alerts.length ? "הקומות רגועות, ויש " + (alerts.length === 1 ? "דבר אחד" : alerts.length + " דברים") + " במשרד" : "כל הבניין מואר ורגוע";
  }
  function size(mini){
    if (mini) return Math.max(.17, Math.min(.232, (window.innerWidth - 20 - 76) / 1240));
    var sb = document.getElementById("sidebar"), w = Math.min(1180, window.innerWidth - (sb ? sb.offsetWidth : 240) - 60);
    return Math.max(.24, Math.min(.405, (w - 144 - 400) / 1240));
  }
  function tiles(D){
    var A = [], T = function(i, l, v, s, act){ A.push({ i: i, l: l, v: v, s: s, act: act }); };
    if (can("staff") && D.staff && D.staff.checks && D.staff.checks.length) { var c = D.staff.checks, ok = c.length - D.staff.missing.length;
      T("users", "פעימה " + (D.staff.idx + 1), ok + " מתוך " + c.length, "מוכנים לתשלום", dbGo("staff", function(){ dbStaffOpen(D.staff.idx); })); }
    if (can("procurement") && D.sp) T("cart", "מחסן", String(D.sp.below || 0), "מתחת למינימום", dbGo("procurement", function(){ dbSpOpen("stock"); }));
    if (can("accountant") && D.toApprove) T("book", "לאישור שלך", fmtMoney(D.toApprove.reduce(function(x, r){ return x + (parseFloat(r.amount) || 0); }, 0)), D.toApprove.length === 1 ? (D.toApprove[0].vendor || "תשלום אחד") : D.toApprove.length ? D.toApprove.length + " תשלומים" : "אין מה לאשר", dbGo("accountant", function(){ dbAcctOpen(D.toApprove.length === 1 ? "v" + D.toApprove[0].id : ""); }));
    if (can("files") && D.noReceipt != null) T("file", "קבלות חסרות", String(D.noReceipt || 0), "ששולמו ועוד בלי קבלה", dbGo("files", function(){ setJobsFilter(D.noReceipt ? "receipt" : "all"); }));
    if (D.my && D.my.st) { var dn = (data.myTasks || []).filter(function(x){ return x && x.done && x.doneAt === tkToday(); }).length, op = D.my.st.open.length;
      T("tasks", "המשימות שלי", dn + " מתוך " + (dn + op), "הושלמו היום", function(){ window.dbMyGo ? window.dbMyGo()() : switchTab("tasks"); }); }
    return A;
  }
  var TILE = [], LAST = null;
  function hero(D, H, alerts){
    if (!can("tasks")) return "";
    var M0 = map(D), now = new Date(), k = size(false), T = tiles(D);
    if (S.sel === null) S.sel = defFloor(M0);
    LAST = { M0: M0 }; TILE = T;
    return '<section class="lx-scene ' + skyOf(now.getHours()) + '" data-lx-scene="full">' + STARS + '<span class="lx-orb" aria-hidden="true"></span>' + FAR +
      '<div class="lx-side"><div class="lx-hi"><span>' + esc(new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "long" }).format(now)) + ' · ' + esc(dbHebDate(now)) + ' · <span id="dbClock">' + now.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" }) + '</span></span>' +
        '<h1>' + esc(dbGreeting(now.getHours())) + (admin() ? ", נפתלי" : "") + '</h1><p>' + lineOf(M0, alerts) + '</p></div>' +
        '<section class="lx-panel" aria-live="polite">' + panel(M0, false) + '</section>' +
        '<div class="lx-acts">' + (admin() ? '<button type="button" class="lx-btn p big" data-lx="focus">' + ic("focus", 18) + 'דבר אחד בכל פעם</button><button type="button" class="lx-btn big" data-sh="plus">' + ic("plus", 17) + 'חדש</button>' + (window.lxRulesBtn ? window.lxRulesBtn() : '') : '') +
          '<span class="lx-health ' + H.tone + '" title="' + esc(H.label) + '">מצב הבניין <b>' + H.s + '</b> מתוך 100</span></div></div>' +
      '<div class="lx-bw">' + building(k, Math.round(58 * k / .405), 72, false, M0, S.gen ? -1 : S.sel) + '</div></section>' +
      (window.lxFlowBar ? window.lxFlowBar() : '') + (window.lnHome ? window.lnHome(D) : '') +
      (T.length ? '<section class="lx-tiles">' + T.map(function(t, i){ return '<button type="button" class="lx-tile" data-lx-tile="' + i + '"><span>' + ic(t.i) + esc(t.l) + '</span><b>' + esc(t.v) + '</b><small>' + esc(t.s) + '</small></button>'; }).join("") + '</section>' : '');
  }
  window.luxHero = hero;
  window.luxBuilding = building;   // קו אחד: הבניין מופיע גם בכותרת של כל טאב
  /* בטלפון – בראש מסך הבית. shell.js משלב את זה מעל "מה מחכה לך היום" */
  window.luxPhone = function(D, alerts){
    if (!D || !can("tasks")) return "";
    var M0 = map(D), k = size(true);
    if (S.sel === null) S.sel = defFloor(M0);
    LAST = { M0: M0 };
    return '<div class="lx-mob"><section class="lx-scene mini ' + skyOf(new Date().getHours()) + '" data-lx-scene="mini">' + STARS + '<span class="lx-orb" aria-hidden="true"></span>' + FAR + '<p class="lx-line">' + lineOf(M0, alerts || []) + '</p><div class="lx-bw">' + building(k, 38, 38, true, M0, S.gen ? -1 : S.sel) + '</div></section>' +
      '<section class="lx-panel mini" aria-live="polite">' + panel(M0, true) + '</section></div>' +
      (admin() ? '<button type="button" class="lx-btn p big wide" data-lx="focus">' + ic("focus", 19) + 'דבר אחד בכל פעם</button>' + (window.lxRulesBtn ? window.lxRulesBtn(true) : '') : '') + (window.lxFlowBar ? window.lxFlowBar() : '') + (window.lnHome ? window.lnHome(D) : '');
  };
  window.luxSig = function(){ return [S.sel, S.gen, S.all, skyOf(new Date().getHours()), window.innerWidth].join("|"); };

  /* בחירת קומה: מחליפים רק את הסימון ואת הכרטיס, בלי לצייר את הבניין מחדש */
  function paint(){
    if (!LAST) return;
    document.querySelectorAll(".lx-scene").forEach(function(sc){
      var mini = sc.classList.contains("mini"), p = mini ? sc.parentNode.querySelector(".lx-panel.mini") : sc.querySelector(".lx-panel");
      sc.querySelectorAll("[data-lx-g]").forEach(function(g){ g.classList.toggle("sel", !S.gen && Number(g.getAttribute("data-lx-g")) === S.sel); });
      sc.querySelectorAll(".lx-chip").forEach(function(c){ var on = !S.gen && Number(c.getAttribute("data-lx-fl")) === S.sel; c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)); });
      if (p) { p.innerHTML = panel(LAST.M0, mini); p.classList.remove("in"); void p.offsetWidth; p.classList.add("in"); }
    });
  }
  function redraw(){
    try { if (document.getElementById("tab-dashboard").classList.contains("active")) renderDashboard(); } catch (e) { console.warn("lux:", e); }
    try { var h = document.getElementById("shHome"); if (h) { h.removeAttribute("data-sig"); if (window.shHomeRefresh && phone()) window.shHomeRefresh(); } } catch (e) {}
  }
  window.luxRedraw = redraw;
  var tab = function(t, after){ try { dbGo(t, after)(); } catch (e) { console.warn("lux:", e); } };
  function openTask(id, focus){
    tab("tasks", function(){
      var t = data.tasks.find(function(x){ return x.id === id; }); if (!t) return;
      var m = document.querySelector('[data-mt-mode="ops"]'); if (m && m.getAttribute("aria-selected") !== "true") m.click();
      tkOpen(id, focus);
    });
  }
  function act(a, id){
    if (a === "open") return openTask(id);
    if (!admin()) return;
    if (a === "assign") return openTask(id, "assignee");
    if (a === "send" || a === "nudge" || a === "done") { tkAction(a, id); setTimeout(redraw, 80); }
  }
  document.addEventListener("click", function(e){
    var b = e.target.closest && e.target.closest("[data-lx],[data-lx-fl],[data-lx-act],[data-lx-tile]"); if (!b) return;
    if (b.hasAttribute("data-lx-fl")) { S.sel = Number(b.getAttribute("data-lx-fl")); S.gen = false; S.all = false; paint(); return; }
    if (b.hasAttribute("data-lx-act")) { act(b.getAttribute("data-lx-act"), Number(b.getAttribute("data-id"))); return; }
    if (b.hasAttribute("data-lx-tile")) { var t = TILE[Number(b.getAttribute("data-lx-tile"))]; if (t) t.act(); return; }
    var k = b.getAttribute("data-lx");
    if (k === "all") { S.all = !S.all; paint(); }
    else if (k === "general") { S.gen = true; S.all = false; paint(); }
    else if (k === "focus") openFocus();
    else if (k === "procurement" || k === "keys" || k === "licensing") tab(k);
    else if (k === "floorkeys") { var f = NAMES[S.sel]; tab("keys", function(){ setKeysSubTab("inv"); var s = document.getElementById("keysFloorFilter"); if (s && Array.prototype.some.call(s.options, function(o){ return o.value === f; })) { s.value = f; renderKeyCards(); } }); }
    else if (k === "newhere" && admin()) {
      var place = S.sel ? "קומה " + NAMES[S.sel] : "גג";
      tab("tasks", function(){
        var m = document.querySelector('[data-mt-mode="ops"]'); if (m && m.getAttribute("aria-selected") !== "true") m.click();
        var t = tkNewTask({ schoolYear: currentSchoolYearStart(), place: place });
        t.log = [{ d: tkToday(), t: "נפתחה המשימה" }]; try { tkFreshIds.add(t.id); } catch (er) {}
        tkSave(); renderTasks(); tkOpen(t.id, "desc");
      });
    }
  });
  var rz = null, lastW = window.innerWidth;
  window.addEventListener("resize", function(){ if (Math.abs(window.innerWidth - lastW) < 8) return; clearTimeout(rz); rz = setTimeout(function(){ lastW = window.innerWidth; redraw(); }, 220); });

  /* ======================================================================
     דבר אחד בכל פעם – עד 5 דברים, אחד על המסך, פעולה אחת גדולה.
     ====================================================================== */
  var Q = null, box = null, pill = null;
  var MAXQ = 5, BTN = { licensing: "פתיחת האישור", accountant: "פתיחת התשלום", finance: "פתיחת התשלום", procurement: "פתיחת הרכש", equipment: "פתיחת הציוד", contacts: "פתיחת איש הקשר", keys: "פתיחת המפתחות", files: "פתיחת המסמכים", staff: "פתיחת הפעימה", projects: "פתיחת הפרויקט", tasks: "פתיחת המשימה" };
  var AREA = { licensing: "רישוי ובטיחות", accountant: "דוח למנהל חשבונות", finance: "כספים שוטפים", procurement: "רכש ואספקה", equipment: "ציוד ותחזוקה", contacts: "אנשי קשר", keys: "מפתחות", files: "חשבוניות וקבלות", staff: "צוות ותורנים", projects: "פרויקטים", tasks: "משימות" };
  function snoozed(){
    var m = (data.uiPrefs && data.uiPrefs.focus) || {}, t = tkToday(), out = {};
    Object.keys(m).forEach(function(k){ if (m[k] > t) out[k] = m[k]; });
    return out;
  }
  function putOff(key, days){
    var m = snoozed(); m[key] = tkAddDays(tkToday(), days);
    data.uiPrefs = data.uiPrefs || {}; data.uiPrefs.focus = m;
    saveUiPrefs();
  }
  function names(L){ var a = L.slice(0, 3).map(function(t){ return t.desc || "משימה"; }); return a.join(" · ") + (L.length > 3 ? " · ועוד " + (L.length - 3) : ""); }
  function queue(){
    var D = dbCollect(), al = dbAlerts(D), out = [], by = {}, inG = {};
    var lateT = (D.late || []).slice();
    lateT.forEach(function(t){ var w = String(t.assignee || "").trim(); (by[w] = by[w] || []).push(t); });
    Object.keys(by).forEach(function(w){
      var L = by[w], worst = Math.max.apply(null, L.map(function(t){ return -(tkDaysTo(t.due) || 0); }));
      L.forEach(function(t){ inG[t.id] = 1; });
      if (!w) { L.forEach(function(t){ out.push({ r: 1.4, key: "a:" + t.id, area: "משימות", h: t.desc || "משימה", p: "באיחור " + -(tkDaysTo(t.due) || 0) + " ימים, ועוד לא שובץ איש מקצוע.", b: "שיבוץ איש מקצוע", go: function(){ openTask(t.id, "assignee"); }, away: true }); }); return; }
      var sent = L.every(function(t){ return t.sentAt; });
      out.push({ r: 1.2 - Math.min(.1, worst / 1000), key: "p:" + w, area: "עבודות באיחור", h: w, p: (L.length === 1 ? "עבודה אחת באיחור" : L.length + " עבודות באיחור") + ", הוותיקה " + worst + " ימים. " + names(L),
        b: (sent ? "תזכורת" : "הודעה") + (L.length === 1 ? "" : " אחת על הכול") + " בוואטסאפ",
        go: function(){
          if (sent && window.wtRemind) {
            var have = {}; try { window.wtCollect().forEach(function(x){ have[x.key] = 1; }); } catch (e) {}
            var keys = L.map(function(t){ return "t" + t.id; });
            if (keys.every(function(k){ return have[k]; })) { window.wtRemind(keys); return; }
          }
          if (!tkOpenSlipForTasks(L)) openTask(L[0].id); },
        x: { l: "פתיחת המשימות", go: function(){ openTask(L[0].id); } } });
    });
    var lateKeys = {}; lateT.forEach(function(t){ lateKeys[t.desc || ""] = 1; });
    al.forEach(function(a){
      if (!a || typeof a.act !== "function") return;
      if (a.tab === "tasks" && lateKeys[a.title]) return;                         // כבר בקבוצה של איש המקצוע
      out.push({ r: a.lvl, key: "d:" + a.tab + ":" + String(a.title).replace(/[\d.,₪]+/g, "#"), area: AREA[a.tab] || "", h: a.title, p: a.sub || "", b: BTN[a.tab] || "פתיחה", go: a.act, away: true });
    });
    if (D.my && D.my.st) D.my.st.open.slice(0, 6).forEach(function(x, i){
      out.push({ r: 2.5 + i * .01, key: "m:" + x.id, area: "המשימות שלי", h: x.title, p: x.due ? (tkDaysTo(x.due) < 0 ? "מחכה " + -tkDaysTo(x.due) + " ימים." : "להיום.") : "", b: "סימון שבוצע", go: function(){ var y = (data.myTasks || []).find(function(z){ return z.id === x.id; }); if (y && !y.done) mtToggle(x.id); }, done: true,
        x: { l: "פתיחה", go: function(){ tab("tasks", function(){ var m = document.querySelector('[data-mt-mode="mine"]'); if (m && m.getAttribute("aria-selected") !== "true") m.click(); setTimeout(function(){ mtOpenEdit(x.id); }, 150); }); } } });
    });
    if (window.lxRulesQueue) try { out = out.concat(window.lxRulesQueue()); } catch (e) { console.warn("lux:", e); }
    var sz = snoozed();
    return out.filter(function(x){ return !sz[x.key]; }).sort(function(a, b){ return a.r - b.r; });
  }
  window.luxQueue = queue;
  function openFocus(){
    if (!admin()) return;
    var all; try { all = queue(); } catch (e) { console.warn("lux:", e); return; }
    Q = { L: all.slice(0, MAXQ), i: 0, did: 0, more: Math.max(0, all.length - MAXQ) };
    show();
  }
  function show(){
    if (pill) { pill.remove(); pill = null; }
    if (!box) { box = document.createElement("div"); box.className = "lx-focus"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "דבר אחד בכל פעם"); document.body.appendChild(box); box.addEventListener("click", onFocus); }
    document.body.classList.add("lx-lock");
    var n = Q.L.length, q = Q.L[Q.i], h = '<div class="lx-fw"><header><b>דבר אחד בכל פעם</b><span>' + (q ? (Q.i + 1) + " מתוך " + n : "") + '</span><button type="button" class="lx-fx" data-f="exit" aria-label="חזרה לבניין">' + ic("x", 20) + '</button></header><div class="lx-dots" aria-hidden="true">' + Q.L.map(function(_, i){ return '<i class="' + (i < Q.i ? "ok" : i === Q.i ? "on" : "") + '"></i>'; }).join("") + '</div>';
    if (q) h += '<article class="lx-fc"><span class="ar">' + esc(q.area) + '</span><h2>' + esc(q.h) + '</h2><p>' + esc(q.p) + '</p><span class="sp"></span><button type="button" class="lx-btn p huge" data-f="go">' + esc(q.b) + '</button>' +
      (q.x ? '<button type="button" class="lx-btn" data-f="x">' + esc(q.x.l) + '</button>' : '') +
      '<div class="lx-later"><span>לא עכשיו:</span><button type="button" class="lx-btn" data-f="1">מחר</button><button type="button" class="lx-btn" data-f="7">שבוע הבא</button><button type="button" class="lx-btn" data-f="skip">דילוג</button></div></article>';
    else h += '<article class="lx-fc end"><h2>' + (n ? "סיימת להיום" : "אין מה שמחכה לך") + '</h2><p>' + (Q.did ? (Q.did === 1 ? "עברת על דבר אחד. " : "עברת על " + Q.did + " דברים. ") : "") + (Q.more ? "יש עוד " + Q.more + " פחות דחופים, והם יכולים לחכות." : "כל השאר רגוע.") + '</p><span class="sp"></span><button type="button" class="lx-btn p huge" data-f="exit">חזרה לבניין</button>' + (Q.more ? '<button type="button" class="lx-btn" data-f="again">להמשיך לעוד ' + Math.min(MAXQ, Q.more) + '</button>' : '') + '</article>';
    box.innerHTML = h + '</div>'; box.style.display = "flex";
    var p = box.querySelector(".lx-btn.p"); if (p) try { p.focus({ preventScroll: true }); } catch (e) {}
  }
  function hide(){ if (box) box.style.display = "none"; document.body.classList.remove("lx-lock"); }
  function close(){ hide(); Q = null; if (pill) { pill.remove(); pill = null; } redraw(); }
  function leave(){                                                                 /* יצאנו לטאב כדי לטפל – כפתור קטן מחזיר לדבר הבא */
    hide();
    if (!pill) { pill = document.createElement("div"); pill.className = "lx-pill"; document.body.appendChild(pill);
      pill.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b || !Q) return; if (b.getAttribute("data-p") === "x") { Q = null; pill.remove(); pill = null; return; } show(); }); }
    var left = Q.L.length - Q.i;
    pill.innerHTML = '<button type="button" data-p="next">' + (left > 0 ? "לדבר הבא · נשארו " + left : "סיום") + '</button><button type="button" data-p="x" aria-label="סגירה">' + ic("x", 16) + '</button>';
  }
  function onFocus(e){
    var b = e.target.closest("[data-f]"); if (!b || !Q) return;
    var k = b.getAttribute("data-f"), q = Q.L[Q.i];
    if (k === "exit") return close();
    if (k === "again") { var seen = Q.seen || {}; Q.L.forEach(function(x){ seen[x.key] = 1; }); var r = queue().filter(function(x){ return !seen[x.key]; }); Q = { L: r.slice(0, MAXQ), i: 0, did: 0, more: Math.max(0, r.length - MAXQ), seen: seen }; return show(); }
    if (!q) return;
    if (k === "skip") { Q.i++; return show(); }
    if (k === "1" || k === "7") { putOff(q.key, Number(k)); Q.i++; return show(); }
    Q.i++;
    if (k === "x") { leave(); q.x.go(); return; }
    Q.did++;
    if (q.done) { q.go(); return show(); }
    leave(); try { q.go(); } catch (er) { console.warn("lux:", er); }
  }
  document.addEventListener("keydown", function(e){ if (e.key === "Escape" && box && box.style.display === "flex") { e.preventDefault(); e.stopPropagation(); close(); } }, true);
  window.luxFocus = openFocus;
  window.luxFocusBack = function(){ if (box && box.style.display === "flex") { close(); return true; } return false; };
})();
