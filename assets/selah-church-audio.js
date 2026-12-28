/* Member-only sermon audio. Record locally, then explicitly upload in resumable chunks. */
(() => {
  "use strict";
  const API = "https://brainwire-games-edge.rogan2534.workers.dev/api/selah";
  function open({church, auth, refresh}) {
    const d = document.createElement("dialog"); d.className = "ss-import"; d.setAttribute("aria-label","교회 설교 녹음");
    d.innerHTML = '<h2>교회 설교 녹음</h2><p>교회 구성원만 듣고 올릴 수 있어요. 녹음한 파일은 교회 구성원에게 공유됩니다.</p>' +
      '<label>설교 제목<input data-title maxlength="80" placeholder="예: 주일 예배 설교"></label>' +
      '<div class="ss-actions"><button type="button" data-record>녹음 시작</button><button type="button" data-stop disabled>녹음 종료</button></div>' +
      '<label>기존 녹음 파일<input type="file" data-file accept="audio/*"></label>' +
      '<audio controls data-preview hidden></audio><button type="button" data-upload disabled>교회에 녹음 올리기</button>' +
      '<p data-status role="status"></p><h3>교회 녹음 목록</h3><div data-list></div><button type="button" data-close>닫기</button>';
    document.body.append(d); d.showModal();
    const q = x => d.querySelector(x), status = x => { q("[data-status]").textContent = x; };
    const base = API + "/churches/" + encodeURIComponent(church.id) + "/audio-uploads";
    let file, recorder, stream, previewUrl, playUrl, clientId, busy = false, chunks = [];
    const tracks = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
    const clearPreview = () => { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = null; };
    const headers = () => ({authorization:"Bearer "+auth()});
    async function request(path, method="GET", body, type) {
      const r = await fetch(base+path,{method,headers:{...headers(),...(type?{"content-type":type}:{})},body});
      if (!r.ok) { const err = await r.json().catch(()=>({})); throw Error(err.error === "members_only" ? "교회 구성원만 사용할 수 있어요." : "요청에 실패했어요. 다시 시도해 주세요."); }
      return r;
    }
    function setFile(f) {
      if (!f || f.size > 64*1024*1024 || !f.size) { status("64MB 이하의 오디오 파일을 선택해 주세요."); return; }
      clearPreview(); file = f; clientId = crypto.randomUUID ? crypto.randomUUID() : Date.now()+"-"+Math.random();
      previewUrl = URL.createObjectURL(f); q("[data-preview]").src = previewUrl; q("[data-preview]").hidden = false;
      q("[data-upload]").disabled = false; status("미리 듣고 제목을 적은 뒤 올려 주세요.");
    }
    async function list() {
      const res = await (await request("")).json(), box = q("[data-list]"); box.replaceChildren();
      if (!res.recordings.length) { box.textContent = "아직 올라온 녹음이 없어요."; return; }
      for (const row of res.recordings) {
        const item = document.createElement("article"), title = document.createElement("p");
        title.textContent = row.title+" · "+row.username; item.append(title);
        const play = document.createElement("button"); play.type = "button"; play.textContent = "듣기";
        play.onclick = async () => {
          play.disabled = true;
          try {
            const data = await (await request("/"+row.id+"/audio")).blob();
            if (playUrl) URL.revokeObjectURL(playUrl);
            playUrl = URL.createObjectURL(data);
            box.querySelectorAll("audio").forEach(a => a.remove());
            const audio = document.createElement("audio"); audio.controls = true; audio.src = playUrl; item.append(audio);
            audio.play().catch(()=>{});
          } catch (e) { status(e.message); } finally { play.disabled = false; }
        };
        item.append(play);
        if (row.canDelete) {
          const del = document.createElement("button"); del.type = "button"; del.textContent = "삭제";
          del.onclick = async () => {
            if (!confirm("이 교회 녹음을 삭제할까요?")) return;
            try { await request("/"+row.id,"DELETE"); await list(); } catch(e) { status(e.message); }
          }; item.append(del);
        }
        box.append(item);
      }
    }
    q("[data-file]").onchange = e => setFile(e.target.files[0]);
    q("[data-record]").onclick = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return status("이 브라우저는 마이크 녹음을 지원하지 않아요.");
      if (file && !confirm("현재 선택한 파일을 새 녹음으로 바꿀까요?")) return;
      q("[data-record]").disabled = true;
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio:true});
        if (!d.open) { tracks(); return; }
        const mimeType = ["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t => MediaRecorder.isTypeSupported(t));
        recorder = mimeType ? new MediaRecorder(stream,{mimeType}) : new MediaRecorder(stream);
        chunks = []; recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => {
          tracks(); setFile(new Blob(chunks,{type:recorder.mimeType || "audio/webm"}));
          q("[data-record]").disabled = false; q("[data-stop]").disabled = true;
        };
        recorder.onerror = () => { tracks(); status("녹음 중 오류가 발생했어요."); q("[data-record]").disabled = false; q("[data-stop]").disabled = true; };
        recorder.start(1000); q("[data-stop]").disabled = false; status("녹음 중이에요.");
      } catch { tracks(); q("[data-record]").disabled = false; status("마이크 권한을 확인해 주세요."); }
    };
    q("[data-stop]").onclick = () => { if (recorder?.state === "recording") recorder.stop(); };
    q("[data-upload]").onclick = async () => {
      const title = q("[data-title]").value.trim();
      if (!title || !file || busy) return status("제목과 녹음 파일을 확인해 주세요.");
      if (!auth()) return status("교회에 올리려면 로그인해 주세요.");
      if (!confirm("이 녹음을 교회 구성원과 공유할까요?")) return;
      busy = true; q("[data-upload]").disabled = true;
      try {
        const byExt = {mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",webm:"audio/webm",ogg:"audio/ogg",aac:"audio/aac"};
        const mime = /^audio\/(mp4|webm|ogg|mpeg|aac|wav|x-wav)(;|$)/i.test(file.type) ? file.type :
          byExt[file.name?.split(".").pop()?.toLowerCase()] || "";
        const init = await (await request("","POST",JSON.stringify({title,size:file.size,mime,clientId}),"application/json")).json();
        if (!init.complete) {
          for (let i=0; i<init.parts; i++) {
            const part = file.slice(i*init.chunk,Math.min(file.size,(i+1)*init.chunk));
            await request("/"+init.id+"/part/"+i,"PUT",part,"application/octet-stream");
            status("올리는 중 "+(i+1)+" / "+init.parts);
          }
          await request("/"+init.id+"/finish","POST");
        }
        file = null; clientId = null; clearPreview(); q("[data-preview]").removeAttribute("src");
        q("[data-preview]").hidden = true; q("[data-file]").value = ""; q("[data-title]").value = "";
        status("교회에 녹음을 올렸어요."); await list(); refresh?.();
      } catch (e) { status(e.message+" 파일을 유지한 채 다시 누르면 재시도해요."); q("[data-upload]").disabled = false; }
      finally { busy = false; }
    };
    const close = () => {
      if (busy || recorder?.state === "recording") return status("녹음 또는 업로드를 먼저 마쳐 주세요.");
      if (file && !confirm("아직 올리지 않은 녹음을 닫을까요?")) return;
      tracks(); clearPreview(); if (playUrl) URL.revokeObjectURL(playUrl);
      d.close(); d.remove();
    };
    q("[data-close]").onclick = close; d.addEventListener("cancel",e => { e.preventDefault(); close(); });
    list().catch(e => status(e.message));
  }
  window.SelahChurchAudio = {open};
})();
