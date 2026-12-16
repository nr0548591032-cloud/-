/* Organic design line — behaviour layer.
   Loaded from index.html end of <body>. Touches nothing in the app's own code. */

/* ---- כרטסת מתקפלת בפלאפון ---- */
(function(){
  var MQ = window.matchMedia("(max-width:720px)");

  function decorate(tr){
    if(tr.classList.contains("total-row")) return;
    var cell = tr.querySelector("td.primary-field");
    if(!cell || cell.querySelector(".mob-toggle")) return;
    var tog = document.createElement("button");
    tog.type = "button";
    tog.className = "mob-toggle";
    tog.setAttribute("aria-label","פתיחה וסגירה");
    tog.textContent = tr.classList.contains("mob-open") ? "\u25B4" : "\u25BE";
    cell.appendChild(tog);
  }

  function scan(){
    if(!MQ.matches) return;
    var rows = document.querySelectorAll("table tbody tr");
    for(var i=0;i<rows.length;i++) decorate(rows[i]);
  }

  document.addEventListener("click", function(e){
    var tog = e.target.closest && e.target.closest(".mob-toggle");
    if(!tog) return;
    e.preventDefault(); e.stopPropagation();
    var tr = tog.closest("tr");
    if(!tr) return;
    tog.textContent = tr.classList.toggle("mob-open") ? "\u25B4" : "\u25BE";
  }, true);

  var pending = null;
  var mo = new MutationObserver(function(){
    if(pending) return;
    pending = requestAnimationFrame(function(){ pending = null; scan(); });
  });

  function start(){
    scan();
    mo.observe(document.body, { childList:true, subtree:true });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  if(MQ.addEventListener) MQ.addEventListener("change", scan);
})();

/* ---- קבוצות ומספרים בסרגל הצד ---- */
(function(){
  /* סדר התפריט לפי תחום. טאב שלא ברשימה יופיע בסוף. */
  var GROUPS = [
    { title:"",            tabs:["dashboard","tasks"] },
    { title:"תפעול",       tabs:["licensing","equipment","keys","staff"] },
    { title:"רכש וספקים",  tabs:["procurement","contacts","projects"] },
    { title:"כספים",       tabs:["accountant","finance","files"] }
  ];

  /* אותם מספרים בדיוק כמו בטלפון ובלוח (מחושבים ב-shell.js) */
  function counts(){
    var out = {};
    try{
      var c = window.shCounts ? window.shCounts() : {};
      if(c.tasks) out.tasks = { n:c.tasks.n, urgent:false };
      if(c.licensing) out.licensing = { n:c.licensing.n, urgent:true };
    }catch(err){}
    return out;
  }

  function apply(){
    var nav = document.getElementById("navBar");
    if(!nav) return;
    var btns = nav.querySelectorAll("button[data-tab]");
    if(!btns.length) return;

    /* הסדר הרצוי. אם הוא כבר כזה – לא נוגעים (אחרת המעקב אחרי שינויים היה רץ בלי סוף) */
    var by = {}, left = [], want = [], i;
    for(i=0;i<btns.length;i++){ by[btns[i].dataset.tab] = btns[i]; left.push(btns[i].dataset.tab); }
    GROUPS.forEach(function(g){
      var mine = g.tabs.filter(function(t){ return by[t]; });
      if(!mine.length) return;
      if(g.title) want.push(g.title);
      mine.forEach(function(t){ want.push(by[t]); left.splice(left.indexOf(t), 1); });
    });
    left.forEach(function(t){ want.push(by[t]); });
    var now = [].slice.call(nav.children), same = now.length === want.length && want.every(function(w, j){
      return typeof w === "string" ? now[j].classList.contains("nav-group-title") && now[j].textContent === w : now[j] === w; });
    if(!same){
      [].slice.call(nav.querySelectorAll(".nav-group-title")).forEach(function(h){ h.remove(); });
      want.forEach(function(w){
        if(typeof w !== "string"){ nav.appendChild(w); return; }
        var h = document.createElement("div"); h.className = "nav-group-title"; h.textContent = w; nav.appendChild(h);
      });
    }

    var c = counts();
    btns.forEach(function(b){
      var old = b.querySelector(".nav-count");
      var info = c[b.dataset.tab];
      if(!info){ if(old) old.remove(); return; }
      var el = old || document.createElement("span");
      el.className = "nav-count" + (info.urgent ? " urgent" : "");
      if(el.textContent !== String(info.n)) el.textContent = info.n;
      if(!old) b.appendChild(el);
    });
  }

  var pending = null;
  function schedule(){
    if(pending) return;
    pending = requestAnimationFrame(function(){ pending = null; apply(); });
  }

  function start(){
    apply();
    var nav = document.getElementById("navBar");
    if(nav) new MutationObserver(schedule).observe(nav, { childList:true });
    setInterval(apply, 4000);
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
