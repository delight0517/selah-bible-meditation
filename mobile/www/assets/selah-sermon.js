// @moasis-feature:selah-sermon
// 설교 음성·자막 → 전체 대본과 정리본. 음성은 브라우저에서 16kHz 1분 조각으로 나눠 보낸다.
(() => {
  "use strict";
  if (window.SelahSermon) return;
  const RATE = 16000, CLIP = 60 * RATE, MAX_SECONDS = 90 * 60;

  function wav(samples) {
    const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
    const tag = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
    tag(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); tag(8, "WAVE"); tag(12, "fmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, RATE, true);
    view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); tag(36, "data"); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
    return new Blob([view.buffer], { type: "audio/wav" });
  }

  // 음성(또는 영상) 파일을 글로. send(wavBlob) 은 { text } 를 돌려준다. onText 는 조각마다 지금까지의 글을 받는다.
  async function transcribe(file, send, onProgress, onText) {
    const Context = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    let audio;
    try { audio = await new Context(1, 1, RATE).decodeAudioData(await file.arrayBuffer()); }
    catch { throw new Error("이 파일은 읽지 못했어요. mp3, m4a, wav 로 올려 주세요."); }
    if (audio.duration > MAX_SECONDS) throw new Error("한 번에 90분까지 받아써요. 파일을 나눠 주세요.");
    const left = audio.getChannelData(0), right = audio.numberOfChannels > 1 ? audio.getChannelData(1) : null;
    const total = Math.max(1, Math.ceil(left.length / CLIP)), texts = [];
    for (let i = 0; i < total; i++) {
      const samples = left.slice(i * CLIP, (i + 1) * CLIP);
      if (right) for (let j = 0; j < samples.length; j++) samples[j] = (samples[j] + right[i * CLIP + j]) / 2;
      if (samples.length < RATE / 5) continue;
      onProgress(i + 1, total);
      texts.push((await send(wav(samples))).text);
      onText(texts.filter(Boolean).join("\n"));
    }
    return texts.filter(Boolean).join("\n");
  }

  window.SelahSermon = { transcribe };
})();
