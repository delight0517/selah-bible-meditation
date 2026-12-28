/* Personal recording is available without a church or account. Upload is explicit. */
(() => {
  "use strict";
  if (window.SelahSermonStudio) return;
  const API = "https://brainwire-games-edge.rogan2534.workers.dev/api/selah";
  const safeUrl = value => {
    try {
      const u = new URL(value);
      if (!["https:","http:"].includes(u.protocol) || u.username || u.password) return "";
      return u.href;
    } catch { return ""; }
  };
  let dialog, recorder, stream, blob, url, chunks = [], pending = false;
  const token = () => {
    try { return Function("return typeof token !== 'undefined' ? token : ''")() || ""; }
    catch { return ""; }
  };
  function stopTracks() { stream?.getTracks().forEach(t => t.stop()); stream = null; }
  function clearUrl() { if (url) URL.revokeObjectURL(url); url = null; }
  function mount() {
    const trigger = document.getElementById("selahSermonStudioOpen");
    if (!trigger) return;
    document.getElementById("selahChurchOpen")?.addEventListener("click", () => window.SelahChurch?.open());
    dialog = document.createElement("dialog"); dialog.id = "selahSermonStudio";
    dialog.setAttribute("aria-labelledby","ssTitle");
    dialog.innerHTML = '<div class="ss-head"><h2 id="ssTitle">설교 녹음</h2><button type="button" data-ss="close">닫기</button></div>' +
      '<p>교회 등록이나 로그인 없이 이 기기에서 녹음할 수 있어요.</p>' +
      '<div class="ss-actions"><button type="button" data-ss="record">녹음 시작</button><button type="button" data-ss="stop" disabled>녹음 종료</button></div>' +
      '<p role="status" id="ssStatus"></p><audio id="ssAudio" controls hidden></audio>' +
      '<div class="ss-actions"><a id="ssDownload" hidden>녹음 파일 저장</a><button type="button" data-ss="transcribe" disabled>글로 받아쓰기</button></div>' +
      '<p class="ss-help">받아쓰기는 로그인 후 음성을 서버로 전송합니다. 녹음 파일은 닫기 전에 저장해 주세요.</p>' +
      '<label>받아쓴 대본<textarea id="ssText" rows="8" placeholder="직접 작성하거나 받아쓰기를 실행하세요."></textarea></label>' +
      '<div class="ss-actions"><button type="button" data-ss="text">대본 파일 저장</button><button type="button" data-ss="church">교회 찾기·만들기</button><button type="button" data-ss="login">로그인</button></div>';
    document.body.append(dialog);
    const q = s => dialog.querySelector(s);
    const status = text => { q("#ssStatus").textContent = text; };
    const button = name => q('[data-ss="'+name+'"]');
    const resetRecording = () => {
      clearUrl(); blob = null; q("#ssAudio").removeAttribute("src"); q("#ssAudio").hidden = true;
      q("#ssDownload").hidden = true; q("#ssDownload").removeAttribute("href"); button("transcribe").disabled = true;
    };
    function close() {
      if (pending) { status("받아쓰기가 끝난 뒤 닫아 주세요."); return; }
      if (recorder?.state === "recording") { status("먼저 녹음을 종료하고 파일을 저장해 주세요."); return; }
      if (blob && !confirm("녹음 파일을 저장했나요? 창을 닫으면 이 녹음은 사라져요.")) return;
      stopTracks(); resetRecording(); q("#ssText").value = ""; dialog.close(); trigger.focus();
    }
    trigger.addEventListener("click", () => { dialog.showModal(); });
    dialog.addEventListener("cancel", e => { e.preventDefault(); close(); });
    dialog.addEventListener("click", async e => {
      const act = e.target.closest("[data-ss]")?.dataset.ss;
      if (!act) return;
      if (act === "close") return close();
      if (act === "login") { document.getElementById("accountBtn")?.click(); return; }
      if (act === "church") {
        if (blob && !confirm("녹음 파일을 저장한 뒤 교회 화면으로 이동할까요?")) return;
        close(); window.SelahChurch?.open(); return;
      }
      if (act === "record") {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return status("이 브라우저에서는 마이크 녹음을 지원하지 않아요.");
        if (blob && !confirm("기존 녹음을 새 녹음으로 바꿀까요?")) return;
        button("record").disabled = true;
        try {
          stream = await navigator.mediaDevices.getUserMedia({audio:true});
          if (!dialog.open) { stopTracks(); button("record").disabled = false; return; }
          const mimeType = ["audio/webm;codecs=opus","audio/mp4","audio/webm"].find(t => MediaRecorder.isTypeSupported(t));
          recorder = mimeType ? new MediaRecorder(stream,{mimeType}) : new MediaRecorder(stream);
          resetRecording(); chunks = [];
          recorder.ondataavailable = ev => { if (ev.data.size) chunks.push(ev.data); };
          recorder.onerror = () => { stopTracks(); status("녹음 중 오류가 발생했어요."); button("record").disabled = false; button("stop").disabled = true; };
          recorder.onstop = () => {
            stopTracks(); blob = new Blob(chunks,{type:recorder.mimeType || "audio/webm"}); url = URL.createObjectURL(blob);
            q("#ssAudio").src = url; q("#ssAudio").hidden = false;
            const a = q("#ssDownload"); a.href = url; a.download = "sermon-recording." + (blob.type.includes("mp4") ? "m4a" : "webm"); a.hidden = false;
            button("record").disabled = false; button("stop").disabled = true; button("transcribe").disabled = !blob.size;
            status("녹음이 끝났어요. 파일을 저장하거나 받아쓰기를 선택하세요.");
          };
          recorder.start(1000); button("stop").disabled = false; status("녹음 중이에요.");
        } catch { stopTracks(); button("record").disabled = false; status("마이크 권한과 장치를 확인해 주세요."); }
      }
      if (act === "stop" && recorder?.state === "recording") recorder.stop();
      if (act === "transcribe" && blob && !pending) {
        const auth = token();
        if (!auth) return status("받아쓰기를 쓰려면 로그인해 주세요. 녹음 파일은 로그인 없이 저장할 수 있어요.");
        if (!confirm("음성을 받아쓰기 서버로 전송할까요?")) return;
        pending = true; button("transcribe").disabled = true;
        const area = q("#ssText"), before = area.value.trim();
        try {
          await window.SelahSermon.transcribe(blob, async wav => {
            const res = await fetch(API+"/sermon-transcribe",{method:"POST",headers:{authorization:"Bearer "+auth,"content-type":"audio/wav"},body:wav});
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error === "stt_limit" ? "오늘 받아쓰기 한도에 도달했어요." : "받아쓰기 서버를 사용할 수 없어요.");
            return data;
          }, (i,n) => status("받아쓰는 중 "+i+" / "+n), text => { area.value = (before ? before+"\n" : "")+text; });
          status("받아쓰기가 끝났어요. 대본을 확인해 주세요.");
        } catch (err) { status(err.message || "받아쓰기에 실패했어요."); }
        finally { pending = false; button("transcribe").disabled = false; }
      }
      if (act === "text") {
        const text = q("#ssText").value.trim(); if (!text) return status("저장할 대본을 적어 주세요.");
        const link = document.createElement("a"), href = URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
        link.href = href; link.download = "sermon-transcript.txt"; link.click(); setTimeout(() => URL.revokeObjectURL(href),1000);
      }
    });
    window.addEventListener("pagehide",stopTracks);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",mount,{once:true}); else mount();
  window.SelahSermonStudio = {safeUrl};
})();
