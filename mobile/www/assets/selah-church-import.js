/* Import public sermon links from an owner-supplied RSS/Atom feed in the browser.
   The server stores selected metadata and never fetches arbitrary submitted URLs. */
(() => {
  "use strict";
  function link(value, base) {
    try {
      if (!String(value || "").trim()) return "";
      const u = new URL(value, base || undefined);
      return ["https:","http:"].includes(u.protocol) && !u.username && !u.password && u.href.length <= 1000 ? u.href : "";
    } catch { return ""; }
  }
  function parseFeed(xml, base) {
    const doc = new DOMParser().parseFromString(xml,"application/xml");
    if (doc.querySelector("parsererror")) throw Error("올바른 RSS 또는 Atom 파일이 아니에요.");
    const nodes = [...doc.querySelectorAll("item, entry")];
    return nodes.slice(0,100).map(n => {
      const title = n.querySelector("title")?.textContent.trim().slice(0,80) || "";
      const links = [...n.querySelectorAll("link")];
      const l = links.find(x => !x.getAttribute("rel") || x.getAttribute("rel") === "alternate") || links[0];
      const sourceUrl = link(l?.getAttribute("href") || l?.textContent.trim() || "",base);
      const raw = n.querySelector("pubDate, published, updated")?.textContent || "";
      const d = new Date(raw);
      const date = Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0,10);
      const plain = value => {
        const page = new DOMParser().parseFromString(value || "", "text/html");
        page.querySelectorAll("script,style").forEach(x => x.remove());
        return (page.body.textContent || "").trim();
      };
      const encoded = n.getElementsByTagNameNS("*","encoded")[0] || n.querySelector("content");
      const transcript = encoded ? plain(encoded.textContent).slice(0,60000) : "";
      const summary = plain(n.querySelector("description, summary")?.textContent || "").slice(0,4000);
      return {title,sourceUrl,date,summary,transcript};
    }).filter(x => x.title && x.sourceUrl);
  }
  async function readRemote(value) {
    const url = link(value);
    if (!url) throw Error("올바른 홈페이지 또는 RSS 주소를 입력해 주세요.");
    let r;
    try { r = await fetch(url,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)}); }
    catch { throw Error("사이트가 브라우저 연결을 허용하지 않거나 주소가 이동했어요. 최종 RSS 주소를 쓰거나 RSS 파일을 올려 주세요."); }
    if (!r.ok) throw Error("사이트에서 자료를 가져오지 못했어요.");
    if (Number(r.headers.get("content-length")) > 2000000) throw Error("피드가 너무 커요.");
    const body = await r.text();
    if (body.length > 2000000) throw Error("피드가 너무 커요.");
    if (/<html[\s>]/i.test(body)) {
      const page = new DOMParser().parseFromString(body,"text/html");
      const feed = [...page.querySelectorAll('link[rel="alternate"]')].find(x => /rss|atom/i.test(x.type));
      if (!feed) throw Error("홈페이지에서 RSS/Atom 주소를 찾지 못했어요. 피드 주소나 파일을 사용해 주세요.");
      const next = link(feed.getAttribute("href"),url);
      if (!next || next === url) throw Error("피드 주소를 확인해 주세요.");
      let f;
      try { f = await fetch(next,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(15000)}); }
      catch { throw Error("피드 연결이 차단됐어요. RSS 파일을 올려 주세요."); }
      if (!f.ok || Number(f.headers.get("content-length")) > 2000000) throw Error("피드를 읽지 못했어요.");
      const xml = await f.text(); if (xml.length > 2000000) throw Error("피드가 너무 커요.");
      return parseFeed(xml,next);
    }
    return parseFeed(body,url);
  }
  function open({church, publish, onDone}) {
    const d = document.createElement("dialog"); d.className = "ss-import";
    d.innerHTML = '<h2>홈페이지 설교 가져오기</h2><p>관리하는 교회 홈페이지의 공개 RSS 또는 Atom을 연결해 주세요. 가져올 설교를 직접 선택합니다.</p>' +
      '<label>홈페이지 또는 피드 주소<input type="url" data-url></label><button type="button" data-load>설교 목록 불러오기</button>' +
      '<label>RSS·Atom 파일 직접 올리기<input type="file" data-file accept=".xml,.rss,.atom,application/xml,text/xml"></label>' +
      '<p role="status" data-status></p><div data-list></div><label><input type="checkbox" data-rights> 이 교회 자료를 연결할 권한이 있어요.</label>' +
      '<div class="ss-actions"><button type="button" data-publish disabled>선택한 설교 가져오기</button><button type="button" data-close>닫기</button></div>';
    document.body.append(d);
    const q = s => d.querySelector(s), status = s => { q("[data-status]").textContent = s; };
    q("[data-url]").value = church.website || "";
    let items = [], busy = false;
    function show(rows) {
      items = rows.filter(x => !church.sermons.some(s => s.sourceUrl === x.sourceUrl));
      items = [...new Map(items.map(x => [x.sourceUrl,x])).values()];
      const list = q("[data-list]"); list.replaceChildren();
      items.forEach((x,i) => {
        const label = document.createElement("label"), input = document.createElement("input");
        input.type = "checkbox"; input.value = String(i);
        label.append(input,document.createTextNode(" "+x.title+(x.date ? " · "+x.date : ""))); list.append(label);
      });
      q("[data-publish]").disabled = !items.length;
      status(items.length ? items.length+"개 설교를 찾았어요. 최대 20개씩 선택해 주세요." : "새로 가져올 설교가 없어요.");
    }
    q("[data-load]").onclick = async () => {
      if (busy) return; busy = true; status("목록을 불러오는 중이에요…");
      try { show(await readRemote(q("[data-url]").value)); } catch (e) { status(e.message); }
      finally { busy = false; }
    };
    q("[data-file]").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        if (f.size > 2000000) throw Error("파일이 너무 커요.");
        show(parseFeed(await f.text(),q("[data-url]").value));
      } catch (err) { status(err.message); }
      e.target.value = "";
    };
    q("[data-publish]").onclick = async () => {
      if (busy) return;
      if (!q("[data-rights]").checked) return status("자료를 연결할 권한을 확인해 주세요.");
      const selected = [...d.querySelectorAll("[data-list] input:checked")].map(x => items[Number(x.value)]);
      if (!selected.length || selected.length > 20) return status("1~20개를 선택해 주세요.");
      busy = true; q("[data-publish]").disabled = true;
      let done = 0; const warnings = [];
      try {
        for (const item of selected) {
          const updated = await publish(item); church = updated.church || updated;
          done++;
          if (updated.warning) warnings.push(updated.warning);
          status(done+" / "+selected.length+"개 가져왔어요.");
        }
      } catch (e) { status(done+"개 저장 후 중단했어요. "+e.message); }
      finally {
        busy = false;
        if (done) {
          onDone(church); show(items.filter(x => !church.sermons.some(s => s.sourceUrl === x.sourceUrl)));
          if (warnings.length) status(done+"개 저장했어요. "+warnings.join(" "));
        }
        else q("[data-publish]").disabled = false;
      }
    };
    const close = () => { if (busy) return; d.close(); d.remove(); };
    q("[data-close]").onclick = close;
    d.addEventListener("cancel",e => { e.preventDefault(); close(); });
    d.showModal();
  }
  window.SelahChurchImport = {open,parseFeed,link};
})();
