(() => {
  const bridge = window.SelahTogetherBridge;
  if (!bridge) return;
  const endpoint = 'https://selah-together.imdisablebutgodisable.workers.dev';
  const legacyEndpoint = 'https://selah-together.rogan2534.workers.dev';
  const $ = id => document.getElementById(id);
  const texts = {
    ko: ['함께 읽기', '친구와 함께 동시에 성경 읽기 초대', '이 URL을 보내면 같은 말씀 페이지에서 함께 읽어요. 상대의 읽는 위치가 옅게 표시되고, 시간 묵상은 같은 종료 시각을 사용해요.', '링크 복사', '닫기', '함께 읽기 나가기', '상대 참여를 기다리는 중', '함께 읽는 중', '연결을 다시 확인하는 중…', '초대 링크를 만들지 못했어요. 연결을 확인하고 다시 눌러 주세요.', '링크를 가진 사람은 본문과 읽는 위치를 볼 수 있어요. 묵상·기도·계정 정보는 공유하지 않으며 방은 24시간 후 만료돼요.', '상대', '읽는 위치', '공유 시간이 끝났어요.', '초대 링크가 만료됐거나 방에 연결할 수 없어요.'],
    en: ['Read together', 'Invite a friend to read Scripture together', 'Send this URL to open the same Scripture page. Faint markers show where others are reading. Timed meditation uses one shared end time.', 'Copy link', 'Close', 'Leave together reading', 'Waiting for someone to join', 'Reading together', 'Reconnecting…', 'Could not create a link. Check your connection and try again.', 'Anyone with this link can see the passage and reading positions. Notes, prayers and account details stay private. Rooms expire after 24 hours.', 'Reader', 'Reading position', 'The shared timer has ended.', 'This invitation expired or the room could not be reached.'],
    ja: ['一緒に読む', '友だちとの共同朗読に招待', 'URLを送ると同じ聖書ページが開きます。相手の読んでいる位置を薄く表示し、時間黙想は終了時刻を共有します。', 'リンクをコピー', '閉じる', '共同朗読を退出', '参加を待っています', '一緒に読んでいます', '再接続中…', 'リンクを作成できません。接続を確認してください。', 'リンクを持つ人は聖書箇所と読書位置を確認できます。黙想・祈り・アカウント情報は共有しません。24時間で期限切れです。', '参加者', '読書位置', '共有時間が終了しました。', '招待が期限切れか、接続できません。'],
    'zh-CN': ['一起阅读', '邀请朋友一起读圣经', '发送URL即可打开同一经文页面。淡色标记显示对方阅读的位置，定时默想使用相同结束时间。', '复制链接', '关闭', '退出一起阅读', '等待对方加入', '正在一起阅读', '重新连接中…', '无法创建链接，请检查网络。', '持有链接的人可以看到经文和阅读位置。默想、祷告和账户信息不会共享。房间24小时后到期。', '读者', '阅读位置', '共同计时已结束。', '邀请已过期或无法连接。'],
    'zh-TW': ['一起閱讀', '邀請朋友一起讀聖經', '傳送URL即可開啟同一經文頁面。淡色標記顯示對方閱讀的位置，定時默想使用相同結束時間。', '複製連結', '關閉', '退出一起閱讀', '等待對方加入', '正在一起閱讀', '重新連線中…', '無法建立連結，請檢查網路。', '持有連結的人可以看到經文和閱讀位置。默想、禱告和帳戶資訊不會共享。房間24小時後到期。', '讀者', '閱讀位置', '共同計時已結束。', '邀請已到期或無法連線。']
  };
  const t = i => (texts[bridge.locale()] || texts.en)[i];
  const labels = bridge.locale() === 'ko' ? {
    start: '초대 링크 만들기', intro: '로그인 없이 링크를 보내 같은 말씀을 읽을 수 있어요.',
    privacy: '공유 버튼으로 보낸 밑줄과 노트는 링크로 들어온 사람에게 보입니다. 방은 24시간 후 만료됩니다.',
    share: '링크 보내기', url: '초대 링크', verse: '구절', underline: '밑줄 공유', notes: '함께 나눈 묵상',
    note: '짧은 묵상', send: '노트 공유', empty: '아직 공유된 노트나 밑줄이 없어요.',
    chapter: '같이 읽는 장으로 이동', timer: '함께 묵상 타이머 열기', finish: '마치기',
    done: '함께 읽기를 마쳤어요', saved: '내 묵상과 밑줄을 이 기기에 보관했어요.',
    account: 'Google·BlueCloud로 기록 이어가기', local: '이 기기에만 보관',
    problem: '공유하지 못했어요. 연결을 확인하고 다시 눌러 주세요.',
    pending: '보내는 중이에요. 잠시 후 다시 마쳐 주세요.', oldServer: '지금은 링크로 함께 읽을 수 있어요. 밑줄과 노트 공유는 서버 업데이트 후 열립니다.',
    you: '나', peer: '상대', copied: '링크를 복사했어요.'
  } : {
    start: 'Create invite link', intro: 'Send a link to read the same passage without an account.',
    privacy: 'Anyone who joins with the link can see the underlines and notes you share. Rooms expire after 24 hours.',
    share: 'Share link', url: 'Invite link', verse: 'Verse', underline: 'Share underline', notes: 'Shared reflections',
    note: 'Short reflection', send: 'Share note', empty: 'No notes or underlines shared yet.',
    chapter: 'Open the shared chapter', timer: 'Open the shared meditation timer', finish: 'Finish',
    done: 'Finished reading together', saved: 'Your reflections and underlines are saved on this device.',
    account: 'Continue with Google or BlueCloud', local: 'Keep on this device',
    problem: 'Could not share. Check your connection and try again.',
    pending: 'An update is being sent. Try finishing again in a moment.', oldServer: 'You can read together by link now. Sharing notes and underlines requires the server update.',
    you: 'You', peer: 'Reader', copied: 'Link copied.'
  };
  let session = null, snapshot = null, polling = 0, offset = 0, busy = false, working = false;
  let revision = 0, renderedRevision = -1, panelOpener = null, localDraft = null, mirrorTimer = false, finishedRoom = null;
  const annotations = new Map();
  const entries = [];
  const hex = bytes => [...crypto.getRandomValues(new Uint8Array(bytes))].map(n => n.toString(16).padStart(2, '0')).join('');
  const samePassage = (a, b) => Boolean(a && b && a.book === b.book && a.chapter === b.chapter &&
    a.translation === b.translation && (a.language || 'ko') === (b.language || 'ko'));
  const activeCount = room => room.participants.filter(row => row.active).length;

  const modal = document.createElement('dialog');
  modal.className = 'together-panel'; modal.id = 'togetherInviteModal';
  modal.setAttribute('aria-labelledby', 'togetherInviteTitle');
  modal.innerHTML = `
    <header class="together-panel-head">
      <h2 id="togetherInviteTitle"></h2><button id="closeTogetherInvite" type="button" class="btn ghost"></button>
    </header>
    <p id="togetherInviteResult" role="status" hidden></p>
    <div id="togetherStart"><p id="togetherStartHelp"></p><button id="createTogetherInvite" type="button" class="btn"></button></div>
    <div id="togetherActive" hidden>
      <p id="togetherState" class="small"></p>
      <div class="together-actions"><button id="openTogetherChapter" type="button" class="btn ghost" hidden></button><button id="openTogetherTimer" type="button" class="btn ghost" hidden></button></div>
      <details id="togetherLinkDetails">
        <summary id="togetherLinkTitle"></summary>
        <label id="togetherLinkLabel" for="togetherInviteUrl"></label><input id="togetherInviteUrl" readonly>
        <a id="openTogetherInApp" class="small" hidden></a>
        <div class="together-actions"><button id="sendTogetherInvite" type="button" class="btn"></button><button id="copyTogetherInvite" type="button" class="btn secondary"></button></div>
      </details>
      <section id="togetherAnnotations" aria-labelledby="togetherNotesTitle">
        <h3 id="togetherNotesTitle"></h3>
        <p id="togetherInvitePrivacy" class="small"></p>
        <ol id="togetherNotesList" class="together-notes"></ol>
        <div class="together-actions">
          <label id="togetherVerseLabel" for="togetherVerse"></label><input id="togetherVerse" type="number" min="1" max="176" required>
          <button id="addTogetherUnderline" type="button" class="btn secondary"></button>
        </div>
        <form id="togetherNoteForm">
          <label id="togetherNoteLabel" for="togetherNote"></label>
          <textarea id="togetherNote" maxlength="240" rows="2"></textarea>
          <button id="sendTogetherNote" type="submit" class="btn"></button>
        </form>
      </section>
      <p id="togetherWorkerUnavailable" class="small" hidden></p>
      <button id="finishTogether" type="button" class="btn ghost"></button>
    </div>
    <div id="togetherFinished" hidden>
      <p id="togetherSaved"></p>
      <div class="together-actions"><button id="saveTogetherAccount" type="button" class="btn"></button><button id="keepTogetherLocal" type="button" class="btn secondary"></button></div>
    </div>`;
  document.body.append(modal);
  for (const [id, label] of Object.entries({
    closeTogetherInvite:t(4), togetherStartHelp:labels.intro, createTogetherInvite:labels.start,
    openTogetherChapter:labels.chapter, openTogetherTimer:labels.timer, togetherLinkTitle:t(1),
    togetherLinkLabel:labels.url, sendTogetherInvite:labels.share, copyTogetherInvite:t(3),
    togetherNotesTitle:labels.notes, togetherInvitePrivacy:labels.privacy, togetherVerseLabel:labels.verse,
    addTogetherUnderline:labels.underline, togetherNoteLabel:labels.note, sendTogetherNote:labels.send,
    finishTogether:labels.finish, togetherWorkerUnavailable:labels.oldServer, togetherSaved:labels.saved,
    saveTogetherAccount:labels.account, keepTogetherLocal:labels.local
  })) $(id).textContent=label;
  for (const [id, target] of [['startTogetherReading','sharePassageMenu'],['startTogetherMeditation','toggleMeditationTools']]) {
    const button=document.createElement('button'); button.className='btn ghost together-entry';
    button.type='button'; button.id=id; button.textContent=t(0); button.setAttribute('aria-haspopup','dialog');
    button.onclick=()=>showPanel(button);
    if(target==='sharePassageMenu') document.querySelector('.passage-picker').append(button);
    else $(target).before(button);
    entries.push(button);
  }
  $('shareTogether').onclick=()=>createRoom($('shareTogether'));
  $('createTogetherInvite').onclick=()=>createRoom(panelOpener);
  $('closeTogetherInvite').onclick=$('keepTogetherLocal').onclick=()=>modal.close();
  modal.addEventListener('close',()=>panelOpener?.focus());
  $('saveTogetherAccount').onclick=async()=>{
    try{
      await bridge.signIn?.(finishedRoom?.event,finishedRoom?.entries);
      modal.close();
    }catch{message(labels.problem);}
  };
  $('sendTogetherInvite').hidden=!navigator.share;
  $('sendTogetherInvite').onclick=async()=>{
    try{await navigator.share({title:t(0),url:$('togetherInviteUrl').value})}
    catch(error){if(error.name!=='AbortError') message(t(9))}
  };
  $('copyTogetherInvite').onclick=async()=>{
    try{await navigator.clipboard.writeText($('togetherInviteUrl').value);message(labels.copied)}
    catch{$('togetherInviteUrl').focus();$('togetherInviteUrl').select()}
  };
  $('openTogetherChapter').onclick=async()=>{
    if(snapshot) {await bridge.open(snapshot.passage);render();}
  };
  $('openTogetherTimer').onclick=async()=>{
    if(!snapshot?.timer || !session)return;
    mirrorTimer=true;
    await bridge.timer(snapshot.timer,offset,session.roomId);
    modal.close();
  };
  $('togetherNoteForm').onsubmit=event=>{event.preventDefault();return addAnnotation('note')};
  $('addTogetherUnderline').onclick=()=>addAnnotation('underline');
  $('finishTogether').onclick=()=>leaveRoom();
  $('togetherNote').oninput=()=>{
    if(!session)return;
    localDraft={id:localDraft?.id||hex(16),text:$('togetherNote').value};
    sessionStorage.setItem('selah.together.draft.'+session.roomId,JSON.stringify(localDraft));
  };

  function message(text='') {
    const target=$('togetherInviteResult');target.textContent=text;target.hidden=!text;
  }
  function inviteUrl() {
    const shared=new URL(window.SelahReadingLinks.web(snapshot?.passage||bridge.current().passage,session.roomId,position().verse));
    if(new URLSearchParams(location.search).get('selah_qa')==='1')shared.searchParams.set('selah_qa','1');
    return shared.href;
  }
  function showPanel(opener, finished=false) {
    if(opener?.focus)panelOpener=opener;
    $('togetherInviteTitle').textContent=finished?labels.done:t(0);
    $('togetherStart').hidden=Boolean(session)||finished;
    $('togetherActive').hidden=!session||finished;
    $('togetherFinished').hidden=!finished;
    const signedIn=Boolean(bridge.signedIn?.());
    $('saveTogetherAccount').hidden=signedIn;
    $('keepTogetherLocal').textContent=signedIn?t(4):labels.local;
    if(session){
      const url=inviteUrl(),native=$('openTogetherInApp');
      native.hidden=Boolean(session.hostToken||window.Capacitor?.isNativePlatform?.()||window.webkit?.messageHandlers?.selahNative);
      if(!native.hidden){native.href=window.SelahReadingLinks.native(url);native.textContent=bridge.locale()==='ko'?'셀라 앱에서 열기':'Open in Selah';}
      $('togetherInviteUrl').value=url;$('togetherVerse').value=String(position().verse);render();
    }
    if(!modal.open) modal.showModal();
  }
  async function request(path,method='GET',data,key,legacy=session?.legacy) {
    const headers={'content-type':'application/json'};
    if(key)headers.authorization='Bearer '+key;
    const response=await fetch((legacy?legacyEndpoint:endpoint)+path,{method,headers,body:data?JSON.stringify(data):undefined,cache:'no-store',signal:AbortSignal.timeout(10000)});
    const result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error||'Room unavailable'),{status:response.status});
    return result;
  }
  const route = (room,suffix='')=>'/rooms/'+room.roomId+suffix;
  async function createRoom(opener) {
    if(session){showPanel(opener);return;}
    if(working)return;working=true;message();
    $('createTogetherInvite').disabled=true;
    try{
      const current=bridge.current();
      if(!current.passage||current.custom)throw Error('custom');
      const room=await request('/rooms','POST',{passage:current.passage,timer:current.timer?{durationMs:Math.max(1000,Math.round(current.timer.endsAt-Date.now()))}:null});
      session={roomId:room.roomId,hostToken:room.hostToken,participantId:hex(16),writeKey:hex(16)};
      mirrorTimer=Boolean(current.timer);
      await join(true);
      $('sharePassageModal').style.display='none';
      $('togetherLinkDetails').open=true;
      showPanel(opener);
    }catch{session=null;message(t(9));if(!modal.open)bridge.toast(t(9));}
    finally{working=false;$('createTogetherInvite').disabled=false;}
  }
  async function join(initial=false) {
    const active=session,start=Date.now();
    const room=await request(route(active,'/join'),'POST',{participantId:active.participantId,writeKey:active.writeKey,since:revision});
    if(session!==active)return;
    offset=room.serverNow-(start+Date.now())/2;
    sessionStorage.setItem('selah.together.'+active.roomId,JSON.stringify(active));
    await apply(room,initial);
    const url=new URL(location.href);
    url.searchParams.delete('selahRoom');
    url.hash=new URL(inviteUrl()).hash;
    history.replaceState(null,'',url);
    clearInterval(polling);polling=setInterval(()=>void tick(),8000);
  }
  async function apply(room,initial=false) {
    const previous=snapshot;
    for(const record of room.annotations||[])annotations.set(record.id,record);
    if(previous&&(Number(room.revision)<Number(previous.revision)||room.serverNow<previous.serverNow)){
      if(Number.isInteger(room.annotationRevision))revision=Math.max(revision,room.annotationRevision);
      render();
      return;
    }
    snapshot=room;
    if(Number.isInteger(room.annotationRevision))revision=Math.max(revision,room.annotationRevision);
    if(initial&&!samePassage(room.passage,bridge.current().passage))await bridge.open(room.passage);
    if(mirrorTimer&&previous?.timer?.endsAt!==room.timer?.endsAt){
      if(room.timer&&room.timer.endsAt>room.serverNow&&!bridge.current().timer)await bridge.timer(room.timer,offset,session.roomId);
      if(previous?.timer&&!room.timer)await bridge.read();
    }
    render();
    if(!previous||!samePassage(previous.passage,room.passage)||activeCount(previous)!==activeCount(room)){
      await bridge.recordRoom?.({roomId:session.roomId,passage:room.passage,participantCount:activeCount(room)});
    }
  }
  function position() {
    const reader=bridge.reader(),rect=reader.getBoundingClientRect();
    const top=Math.max(0,rect.top)+Math.min(160,Math.max(30,reader.clientHeight*.25));
    const verses=[...reader.querySelectorAll('.bible-verse')];
    const verse=verses.find(node=>node.getBoundingClientRect().bottom>top)||verses.at(-1);
    return {verse:Number(verse?.dataset.verse||verse?.querySelector('.bible-verse-num')?.textContent)||1,progress:Math.max(0,Math.min(1,reader.scrollTop/Math.max(1,reader.scrollHeight-reader.clientHeight))),active:document.visibilityState==='visible'};
  }
  function render() {
    if(!snapshot||!session)return;
    const peers=snapshot.participants.filter(row=>row.participantId!==session.participantId&&row.active);
    const state=peers.length?t(7)+' · '+(peers.length+1):t(6);
    $('togetherState').textContent=state;
    for(const entry of entries)entry.setAttribute('aria-label',t(0)+' · '+state);
    const here=bridge.current().passage;
    $('openTogetherChapter').hidden=samePassage(here,snapshot.passage);
    $('openTogetherTimer').hidden=!(snapshot.timer&&snapshot.timer.endsAt>Date.now()+offset);
    const supported=Number.isInteger(snapshot.annotationRevision);
    $('togetherAnnotations').hidden=!supported;
    $('togetherWorkerUnavailable').hidden=supported;
    const all=[...annotations.values()];
    if(renderedRevision!==revision){
      renderedRevision=revision;
      const list=$('togetherNotesList');list.replaceChildren();
      for(const record of all){
        const item=document.createElement('li');
        item.textContent=`${record.mine?labels.you:labels.peer} · ${record.passage.book} ${record.passage.chapter}:${record.verse} · ${record.kind==='note'?record.text:labels.underline}`;
        list.append(item);
      }
      if(!all.length){const item=document.createElement('li');item.className='small';item.textContent=labels.empty;list.append(item);}
    }
    const same=samePassage(here,snapshot.passage);
    for(const id of ['verseText','meditationVerse']){
      for(const node of $(id).querySelectorAll('.bible-verse')){
        node.classList.remove('together-peer-verse');node.classList.remove('together-underline');
        const verse=Number(node.dataset.verse||node.querySelector('.bible-verse-num')?.textContent);
        if(same&&peers.some(peer=>peer.verse===verse))node.classList.add('together-peer-verse');
        if(all.some(record=>record.kind==='underline'&&record.verse===verse&&samePassage(record.passage,here)))node.classList.add('together-underline');
      }
    }
  }
  async function addAnnotation(kind) {
    if(!session||working||!Number.isInteger(snapshot?.annotationRevision))return;
    const active=session,verse=Number($('togetherVerse').value),passage=bridge.current().passage;
    const text=kind==='note'?$('togetherNote').value.trim():'';
    if(!passage||!Number.isInteger(verse)||verse<1||verse>176||kind==='note'&&!text){message(labels.problem);return;}
    working=true;message();$('togetherNote').disabled=true;
    const id=kind==='note'?(localDraft?.id||hex(16)):hex(16);
    try{
      const room=await request(route(active,'/annotations'),'POST',{id,kind,verse,passage,text,participantId:active.participantId,since:revision},active.writeKey);
      if(session!==active)return;
      if(kind==='note'){$('togetherNote').value='';localDraft=null;sessionStorage.removeItem('selah.together.draft.'+active.roomId);}
      await apply(room);
    }catch{message(labels.problem);}
    finally{working=false;$('togetherNote').disabled=false;}
  }
  async function tick(includingHidden=false) {
    if(!session||busy||working||(!includingHidden&&document.visibilityState!=='visible'))return;
    busy=true;
    const active=session,path=route(active);
    try{
      const current=bridge.current(),changes={};
      if(active.hostToken&&current.timer&&!snapshot?.timer)changes.timer={durationMs:Math.max(1000,Math.round(current.timer.endsAt-Date.now()))};
      if(active.hostToken&&current.passage&&!current.custom&&!samePassage(current.passage,snapshot?.passage))changes.passage=current.passage;
      if(Object.keys(changes).length)await request(path,'PATCH',changes,active.hostToken);
      const start=Date.now(),room=await request(path+'/presence','POST',{participantId:active.participantId,...position(),since:revision},active.writeKey);
      if(session!==active)return;
      offset=room.serverNow-(start+Date.now())/2;
      await apply(room);
    }catch(error){
      if(error.status===403&&session===active){try{await join();}catch{}}
      if(session===active)$('togetherState').textContent=t(8);
    }finally{busy=false;}
  }
  async function leaveRoom() {
    const old=session;if(!old)return;
    if(working){message(labels.pending);return;}
    working=true;
    try{
      const myEntries=[...annotations.values()].filter(record=>record.mine);
      const text=$('togetherNote').value.trim(),passage=bridge.current().passage;
      if(text&&passage)myEntries.push({id:localDraft?.id||hex(16),kind:'note',verse:Number($('togetherVerse').value)||position().verse,passage,text});
      const event={roomId:old.roomId,passage:snapshot?.passage,participantCount:snapshot?activeCount(snapshot):1,endedAt:Date.now(),saveLocal:true};
      await bridge.saveRoom?.(event,myEntries);
      await bridge.recordRoom?.(event);
      finishedRoom={event,entries:myEntries};
      clearInterval(polling);session=null;snapshot=null;revision=0;renderedRevision=-1;mirrorTimer=false;annotations.clear();
      sessionStorage.removeItem('selah.together.'+old.roomId);
      sessionStorage.removeItem('selah.together.draft.'+old.roomId);
      $('togetherNote').value='';localDraft=null;
      for(const node of document.querySelectorAll('.bible-verse')){
        node.classList.remove('together-peer-verse');node.classList.remove('together-underline');
      }
      for(const entry of entries)entry.setAttribute('aria-label',t(0));
      const url=new URL(location.href),hash=new URLSearchParams(url.hash.slice(1));
      hash.delete('selahRoom');url.hash=hash.toString();url.searchParams.delete('selahRoom');
      history.replaceState(null,'',url);
      showPanel(null,true);
      void request(route(old,'/leave'),'POST',{participantId:old.participantId},old.writeKey,old.legacy).catch(()=>{});
    }catch{message(labels.problem);}
    finally{working=false;}
  }
  async function boot() {
    const query=new URLSearchParams(location.search),roomId=query.get('selahRoom')||new URLSearchParams(location.hash.slice(1)).get('selahRoom');
    if(!/^[a-f0-9]{32}$/.test(roomId||'')){
      if(query.get('homeAction')==='together')showPanel($('startTogetherReading'));
      return;
    }
    try{
      const saved=JSON.parse(sessionStorage.getItem('selah.together.'+roomId)||'null');
      session=saved?.roomId===roomId?{...saved,writeKey:saved.writeKey||hex(16)}:{roomId,participantId:hex(16),writeKey:hex(16)};
      localDraft=JSON.parse(sessionStorage.getItem('selah.together.draft.'+roomId)||'null');
      $('togetherNote').value=localDraft?.text||'';
      try { await join(true); }
      catch(error) {
        if(error.status!==410||session.legacy||session.hostToken)throw error;
        session.legacy=true;
        await join(true);
      }
      const linked=window.SelahReadingLinks.parse(location.href);
      if(linked&&snapshot?.passage.book===linked.book&&snapshot?.passage.chapter===linked.chapter)bridge.goToVerse?.(linked.verse);
    }catch{session=null;bridge.toast(t(14));}
  }
  document.addEventListener('visibilitychange',()=>void tick(true));
  window.addEventListener('online',()=>void tick());
  window.SelahTogether={create:createRoom,leave:leaveRoom,current:()=>session&&snapshot?{roomId:session.roomId,passage:snapshot.passage,participantCount:activeCount(snapshot)}:null};
  void boot();
})();
