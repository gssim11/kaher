/* =====================================================================
   학술 브리핑 — PT 지식허브(pt-knowledge-hub.vercel.app) 자동 연동
   - 허브가 매일 아침 쌓는 manifest.json 을 읽어 목록(briefing.html)과
     메인 최신 3건(index.html #brief-latest)을 그립니다. 서버·추가 비용 없음.
   - 상세(briefing.html?id=…)는 허브 보고서 HTML 에서 '글자만' 뽑아
     협회 디자인으로 다시 그립니다. 외부 HTML 을 그대로 넣지 않으므로
     스크립트·스타일이 섞이지 않습니다.
   - 허브가 멈추면 메인 영역은 숨기고, 목록 페이지는 안내 문구를 보여 줍니다.
   ===================================================================== */
(function () {
  var HUB = "https://pt-knowledge-hub.vercel.app";
  var STREAMS = {
    CLINICAL: "임상 재활",
    NEURO: "신경·뇌과학",
    PILATES: "필라테스·운동",
    POLICY_EBP: "근거·정책"
  };
  var ORDER = ["ALL", "CLINICAL", "NEURO", "PILATES", "POLICY_EBP"];
  var PAGE = 12;
  var GENERIC_TAGS = ["#RCT저널브리핑"];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function streamName(s) { return STREAMS[s] || "학술 브리핑"; }
  function tagLabel(t) { return String(t).replace(/^#/, "").replace(/_/g, "·"); }
  function pubmed(pmid) { return "https://pubmed.ncbi.nlm.nih.gov/" + encodeURIComponent(pmid) + "/"; }
  function ext(href, text, cls) {
    var a = el("a", cls || null, text); a.href = href; a.target = "_blank"; a.rel = "noopener"; return a;
  }

  var manifestP = null;
  function loadManifest() {
    if (!manifestP) {
      manifestP = fetch(HUB + "/manifest.json")
        .then(function (r) { if (!r.ok) throw new Error("manifest " + r.status); return r.json(); })
        .then(function (list) {
          return (Array.isArray(list) ? list : [])
            .filter(function (r) { return r && r.id && r.title && r.path && /^reports\/[\w\-\/]+\.html$/.test(r.path); })
            .sort(function (a, b) { return a.date === b.date ? (a.id < b.id ? 1 : -1) : (a.date < b.date ? 1 : -1); });
        });
    }
    return manifestP;
  }

  // ---------- 카드 ----------
  function card(r) {
    var a = el("a", "brief-card");
    a.href = "briefing.html?id=" + encodeURIComponent(r.id);
    a.setAttribute("data-stream", r.stream || "");
    var top = el("div", "bc-top");
    top.appendChild(el("span", "bc-stream", streamName(r.stream)));
    top.appendChild(el("span", "bc-date", r.date || ""));
    a.appendChild(top);
    a.appendChild(el("h3", null, r.title));
    if (r.summary) a.appendChild(el("p", "bc-sum", r.summary));
    var tags = (r.tags || []).filter(function (t) { return GENERIC_TAGS.indexOf(t) < 0; }).slice(0, 3);
    if (tags.length) {
      var tg = el("div", "bc-tags");
      tags.forEach(function (t) { tg.appendChild(el("span", null, tagLabel(t))); });
      a.appendChild(tg);
    }
    a.appendChild(el("span", "arrow", "브리핑 읽기 →"));
    return a;
  }

  // ---------- 메인 최신 3건 ----------
  var home = document.getElementById("brief-latest");
  if (home) {
    var sec = document.getElementById("brief-section");
    loadManifest().then(function (list) {
      if (!list.length) throw new Error("empty");
      home.innerHTML = "";
      list.slice(0, 3).forEach(function (r) { home.appendChild(card(r)); });
    }).catch(function () { if (sec) sec.hidden = true; });
  }

  // ---------- 브리핑 페이지 ----------
  var app = document.getElementById("brief-app");
  if (!app) return;
  var params = new URLSearchParams(location.search);
  var id = params.get("id");
  if (id) reader(id); else listView();

  function failBox(msg) {
    app.innerHTML = "";
    var box = el("div", "brief-empty");
    box.appendChild(el("p", null, msg));
    box.appendChild(ext(HUB, "PT 논문 브리핑 원본 사이트 열기 ↗", "more-link"));
    app.appendChild(box);
  }

  function listView() {
    var state = { stream: params.get("s") && STREAMS[params.get("s")] ? params.get("s") : "ALL", q: "", shown: PAGE };
    app.innerHTML = '<div class="brief-empty"><span class="spin" aria-hidden="true"></span>학술 브리핑을 불러오는 중입니다…</div>';
    loadManifest().then(function (list) {
      app.innerHTML = "";
      var bar = el("div", "brief-toolbar");
      var tabs = el("div", "brief-tabs"); tabs.setAttribute("role", "group"); tabs.setAttribute("aria-label", "분야");
      var counts = { ALL: list.length };
      list.forEach(function (r) { counts[r.stream] = (counts[r.stream] || 0) + 1; });
      ORDER.forEach(function (k) {
        if (k !== "ALL" && !counts[k]) return;
        var b = el("button"); b.type = "button"; b.setAttribute("data-k", k);
        b.appendChild(document.createTextNode(k === "ALL" ? "전체" : streamName(k)));
        b.appendChild(el("span", "n", String(counts[k] || 0)));
        b.addEventListener("click", function () { state.stream = k; state.shown = PAGE; draw(); });
        tabs.appendChild(b);
      });
      var lab = el("label", "sr-only", "브리핑 검색"); lab.htmlFor = "brief-q";
      var q = el("input", "brief-search"); q.id = "brief-q"; q.type = "search"; q.placeholder = "제목·요약·주제어 검색";
      q.addEventListener("input", function () { state.q = q.value.trim(); state.shown = PAGE; draw(); });
      bar.appendChild(tabs); bar.appendChild(lab); bar.appendChild(q);
      var count = el("p", "brief-count"); count.setAttribute("aria-live", "polite");
      var grid = el("div", "brief-grid");
      var more = el("button", "brief-more", "더 보기"); more.type = "button";
      more.addEventListener("click", function () { state.shown += PAGE; draw(); });
      app.appendChild(bar); app.appendChild(count); app.appendChild(grid); app.appendChild(more);

      function draw() {
        tabs.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-k") === state.stream)); });
        var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
        var hits = list.filter(function (r) {
          if (state.stream !== "ALL" && r.stream !== state.stream) return false;
          if (!words.length) return true;
          var hay = (r.title + " " + (r.summary || "") + " " + (r.tags || []).join(" ")).toLowerCase();
          return words.every(function (w) { return hay.indexOf(w) >= 0; });
        });
        grid.innerHTML = "";
        hits.slice(0, state.shown).forEach(function (r) { grid.appendChild(card(r)); });
        if (!hits.length) grid.appendChild(el("p", "brief-empty", "조건에 맞는 브리핑이 없습니다."));
        count.textContent = "총 " + hits.length + "건" + (list[0] ? " · 최근 갱신 " + list[0].date : "") + " · 매일 오전 자동 갱신";
        more.hidden = hits.length <= state.shown;
      }
      draw();
    }).catch(function () { failBox("학술 브리핑을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요."); });
  }

  // ---------- 상세(리더) ----------
  function reader(id) {
    document.querySelectorAll(".brief-intro").forEach(function (e) { e.hidden = true; });
    app.innerHTML = '<div class="brief-empty"><span class="spin" aria-hidden="true"></span>브리핑을 불러오는 중입니다…</div>';
    loadManifest().then(function (list) {
      var idx = -1;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
      if (idx < 0) { failBox("해당 브리핑을 찾을 수 없습니다. 목록에서 다시 골라 주세요."); return; }
      var r = list[idx];
      document.title = r.title + " | 학술 브리핑 | 대한건강운동재활협회";
      var crumb = document.querySelector(".page-hero h1");
      if (crumb) crumb.textContent = "학술 브리핑";

      app.innerHTML = "";
      var art = el("article", "br"); art.setAttribute("data-stream", r.stream || "");
      var back = el("a", "br-back", "← 브리핑 목록"); back.href = "briefing.html" + (r.stream ? "?s=" + encodeURIComponent(r.stream) : "");
      art.appendChild(back);
      var meta = el("div", "br-meta");
      meta.appendChild(el("span", "bc-stream", streamName(r.stream)));
      meta.appendChild(el("span", null, r.date || ""));
      if (r.pmid) meta.appendChild(ext(pubmed(r.pmid), "PubMed 원문 (PMID " + r.pmid + ") ↗"));
      art.appendChild(meta);
      art.appendChild(el("h1", "br-title", r.title));
      if (r.summary) art.appendChild(el("p", "br-lead", r.summary));
      art.appendChild(el("p", "br-ai", "AI(Gemini)가 PubMed 초록만 읽고 만든 참고용 요약입니다. 초록에 없는 일반론이나 수치가 섞일 수 있으니 공부·실무에 쓰기 전에 반드시 PubMed 원문을 확인하세요. 협회의 공식 견해가 아니며, 진단·치료 등 의료적 판단의 근거로 쓸 수 없습니다."));
      var body = el("div", "br-body");
      body.innerHTML = '<p class="br-p"><span class="spin" aria-hidden="true"></span>본문을 불러오는 중입니다…</p>';
      art.appendChild(body);

      var foot = el("div", "br-foot");
      foot.appendChild(el("span", null, "출처: PT 논문 브리핑 (자동 아카이브)"));
      foot.appendChild(ext(HUB + "/" + r.path, "원 보고서 보기 ↗"));
      art.appendChild(foot);

      var nav = el("nav", "br-nav"); nav.setAttribute("aria-label", "다른 브리핑");
      [[idx - 1, "← 더 최신 브리핑"], [idx + 1, "이전 브리핑 →"]].forEach(function (p) {
        var o = list[p[0]];
        if (!o) { nav.appendChild(el("span")); return; }
        var a = el("a"); a.href = "briefing.html?id=" + encodeURIComponent(o.id);
        a.appendChild(el("small", null, p[1])); a.appendChild(el("b", null, o.title));
        nav.appendChild(a);
      });
      art.appendChild(nav);
      app.appendChild(art);

      fetch(HUB + "/" + r.path)
        .then(function (res) { if (!res.ok) throw new Error("report " + res.status); return res.text(); })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, "text/html");
          // 줄바꿈(<br>)으로만 나뉜 글자가 붙지 않도록 구분점으로 바꿈
          Array.prototype.forEach.call(doc.querySelectorAll("br"), function (b) { b.replaceWith(doc.createTextNode(" · ")); });
          var tokens = extract(doc);
          body.innerHTML = "";
          if (tokens.length < 3) throw new Error("structure");
          renderReport(tokens, body);
        })
        .catch(function () {
          body.innerHTML = "";
          body.appendChild(el("p", "br-p", "상세 본문을 불러오지 못했습니다. 아래 '원 보고서 보기'나 PubMed 원문에서 확인해 주세요."));
        });
    }).catch(function () { failBox("학술 브리핑을 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요."); });
  }

  // 보고서 HTML → 글자 토큰 (제목 h1 이후만, 스크립트·스타일 무시)
  var SKIP = /^[\d\s→↓↑·.\-–—>]*$/;
  function txt(e) {
    return (e.textContent || "").replace(/\s+/g, " ").replace(/^(\s*·\s*)+|(\s*·\s*)+$/g, "").replace(/(\s*·\s*){2,}/g, " · ").trim();
  }
  function extract(doc) {
    var h1 = doc.querySelector("h1");
    if (!h1 || !doc.body) return [];
    var all = Array.prototype.slice.call(doc.body.querySelectorAll("*"));
    var taken = new Set(), out = [];
    function inTaken(e) { for (var p = e; p; p = p.parentElement) if (taken.has(p)) return true; return false; }
    for (var i = all.indexOf(h1) + 1; i < all.length; i++) {
      var e = all[i], tag = e.tagName.toUpperCase();
      if (inTaken(e)) continue;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "SVG" || tag === "NOSCRIPT" || tag === "TEMPLATE") { taken.add(e); continue; }
      // 수치 막대: [라벨 span] + [폭(%) 스타일을 가진 막대] 로 된 줄
      if (e.children.length >= 2 && e.firstElementChild.tagName.toUpperCase() === "SPAN") {
        var fill = e.querySelector('[style*="width"]');
        var m = fill && /width\s*:\s*([\d.]+)\s*%/i.exec(fill.getAttribute("style") || "");
        if (m && !e.firstElementChild.contains(fill)) {
          var lb = txt(e.firstElementChild);
          out.push({ t: "bar", label: lb.replace(/[:：]\s*$/, ""), pct: Math.max(0, Math.min(100, parseFloat(m[1]) || 0)), value: txt(e).slice(lb.length).trim() });
          taken.add(e); continue;
        }
      }
      if (tag === "H2") { out.push({ t: "h2", x: txt(e) }); taken.add(e); continue; }
      if (tag === "H3" || tag === "H4" || tag === "H5") { out.push({ t: "h3", x: txt(e) }); taken.add(e); continue; }
      if (tag === "P") {
        var x = txt(e);
        if (x && !SKIP.test(x)) out.push(/^step\s*\d+$/i.test(x) ? { t: "step", x: x } : { t: "p", x: x });
        taken.add(e); continue;
      }
      if (tag === "LI") { var y = txt(e); if (y) out.push({ t: "li", x: y }); taken.add(e); continue; }
      if (tag === "TR") {
        var cells = Array.prototype.map.call(e.children, txt).filter(Boolean);
        if (cells.length) out.push({ t: "p", x: cells.join(" · ") });
        taken.add(e); continue;
      }
      if ((tag === "DIV" || tag === "SPAN" || tag === "STRONG" || tag === "B") && !e.querySelector("p,h1,h2,h3,h4,h5,li,div,table,ul,ol")) {
        var z = txt(e);
        if (z.length > 1 && !SKIP.test(z)) out.push({ t: "p", x: z });
        taken.add(e);
      }
    }
    return out;
  }

  // 토큰 → 협회 디자인
  function signalKind(h) {
    if (/🟢/.test(h)) return "ok";
    if (/🟡/.test(h)) return "warn";
    if (/🔴/.test(h)) return "bad";
    if (/결론/.test(h)) return "ok";
    if (/한계|해석 주의/.test(h)) return "warn";
    if (/이상반응|중단 기준/.test(h)) return "bad";
    return null;
  }
  function cleanHead(h) { return h.replace(/^[🟢🟡🔴⚠️✅❌\s]+/u, "").trim(); }

  function renderReport(tokens, mount) {
    var i = 0, n = tokens.length;
    var specs = el("div", "br-specs"), lead = [];
    while (i < n && tokens[i].t !== "h2") {
      var t = tokens[i];
      if (t.t === "h3") {
        var box = el("div", "br-spec"); box.appendChild(el("span", "k", cleanHead(t.x))); i++;
        var vals = [];
        while (i < n && (tokens[i].t === "p" || tokens[i].t === "li")) { vals.push(tokens[i].x); i++; }
        box.appendChild(el("p", "v", vals.join(" ") || "초록에 보고되지 않음"));
        specs.appendChild(box);
      } else { if (t.t === "p" || t.t === "li") lead.push(t.x); i++; }
    }
    lead.forEach(function (x) { mount.appendChild(el("p", "br-p", x)); });
    if (specs.children.length) mount.appendChild(specs);

    while (i < n) {
      if (tokens[i].t !== "h2") { i++; continue; }
      var title = tokens[i].x; i++;
      var items = [];
      while (i < n && tokens[i].t !== "h2") { items.push(tokens[i]); i++; }
      var sec = el("section", "br-sec");
      sec.appendChild(el("h2", null, title.replace(/\s*바\s*$/, "").replace(/\s*바\s*\(/, " (")));
      renderSection(sec, title, items);
      if (sec.children.length > 1) mount.appendChild(sec);
    }
  }

  function renderSection(sec, title, items) {
    var paras = [], steps = [], signals = [], lis = [], bars = [];
    var j = 0;
    while (j < items.length) {
      var t = items[j];
      if (t.t === "bar") { bars.push(t); j++; continue; }
      if (t.t === "h3" || t.t === "step") {
        var head = t.x, isStep = t.t === "step"; j++;
        var body = [];
        while (j < items.length && (items[j].t === "p" || items[j].t === "li")) { body.push(items[j].x); j++; }
        var sig = signalKind(head);
        if (sig && !isStep) signals.push({ k: sig, h: cleanHead(head), b: body });
        else steps.push({ h: isStep ? "" : cleanHead(head), b: body });
        continue;
      }
      if (t.t === "li") lis.push(t.x); else paras.push(t.x);
      j++;
    }
    // 기전·흐름 단원인데 단계 제목 없이 문단만 있으면 문단을 단계로 그림
    if (!steps.length && paras.length >= 2 && /기전|흐름|단계/.test(title)) {
      steps = paras.map(function (x) { return { h: "", b: [x.replace(/^step\s*\d+\s*[:.)\-–]\s*/i, "")] }; });
      paras = [];
    }
    paras.forEach(function (x) { sec.appendChild(el("p", "br-p", x)); });
    if (steps.length) {
      var ol = el("ol", "br-steps");
      steps.forEach(function (s) {
        var li = el("li");
        if (s.h) li.appendChild(el("b", null, s.h));
        if (s.b.length) li.appendChild(el("span", null, s.b.join(" ")));
        ol.appendChild(li);
      });
      sec.appendChild(ol);
    }
    if (lis.length) {
      var ul = el("ul", "br-list");
      lis.forEach(function (x) { ul.appendChild(el("li", null, x)); });
      sec.appendChild(ul);
    }
    if (signals.length) {
      if (!/신호등/.test(title)) sec.appendChild(el("h3", "br-subh", "임상 의사결정 신호등"));
      var g = el("div", "br-signals");
      signals.forEach(function (s) {
        var c = el("div", "br-sig " + s.k);
        c.appendChild(el("b", null, s.h));
        c.appendChild(el("p", null, s.b.join(" ") || "초록에 보고되지 않음"));
        g.appendChild(c);
      });
      sec.appendChild(g);
    }
    if (bars.length) {
      var bl = el("div", "br-bars");
      bars.forEach(function (b) {
        var row = el("div", "br-bar");
        row.appendChild(el("span", "lb", b.label));
        var tr = el("span", "tr"); var fill = el("i"); fill.style.width = b.pct + "%"; tr.appendChild(fill);
        row.appendChild(tr);
        row.appendChild(el("span", "vl", b.value || (b.pct + "%")));
        bl.appendChild(row);
      });
      sec.appendChild(bl);
    }
  }
})();
