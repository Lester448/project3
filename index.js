// minimal rich-media player: 2s skips, captions panel, comments, cue overlay/themes
(() => {
  const $ = id => document.getElementById(id);
  const on = (el, ev, fn) => el && el.addEventListener(ev, fn);
  const fmt = s => { s = Math.max(0, s|0); return `${(s/60|0)}:${String(s%60).padStart(2,'0')}`; };

  const media = $('video');
  const playPause = $('playPause'), stopBtn = $('stop'), rw = $('rewind'), fw = $('forward');
  const rate = $('rate'), muteBtn = $('mute'), volume = $('volume');
  const cur = $('currentTime'), dur = $('duration'), bar = $('progressFill');
  const tabSubs = $('tab-subs'), tabComments = $('tab-comments'), panelSubs = $('panel-subs'), panelComments = $('panel-comments');
  const overlay = $('overlay'), resumeBtn = $('resumeBtn'), badge = $('statusBadge');
  const captionsPanel = $('captions'), commentsList = $('commentsList'), commentForm = $('commentForm');
  const filePicker = $('filePicker'), status = $('status');

  if (!media) return;

  const setStatus = m => { status && (status.textContent = m); badge && (badge.textContent = m); };
  const syncPlayBtn = () => playPause && (playPause.textContent = media.paused ? '▶︎' : '⏸');
  const syncMute = () => { const m = media.muted || media.volume === 0; muteBtn?.setAttribute('aria-pressed', m); if (muteBtn) muteBtn.textContent = m ? '🔈' : '🔊'; };
  const activateTab = which => {
    const isC = which === 'comments';
    tabSubs.classList.toggle('is-active', !isC); tabSubs.setAttribute('aria-selected', String(!isC));
    tabComments.classList.toggle('is-active', isC); tabComments.setAttribute('aria-selected', String(isC));
    panelSubs.hidden = isC; panelComments.hidden = !isC;
  };

  media.controls = false;

  on(media, 'loadedmetadata', () => {
    if (dur) dur.textContent = fmt(media.duration);
    bindCaptions();
  });

  on(playPause, 'click', () => media.paused ? media.play() : media.pause());
  on(media, 'play', syncPlayBtn);
  on(media, 'pause', syncPlayBtn);
  on(stopBtn, 'click', () => { media.pause(); media.currentTime = 0; });
  on(rw, 'click', () => media.currentTime = Math.max(0, media.currentTime - 2));
  on(fw, 'click', () => media.currentTime = Math.min(media.duration || 0, media.currentTime + 2));
  on(rate, 'change', () => media.playbackRate = +rate.value || 1);
  on(muteBtn, 'click', () => { media.muted = !media.muted; syncMute(); });
  on(volume, 'input', () => { media.volume = Math.max(0, Math.min(1, +volume.value)); if (media.volume > 0 && media.muted) media.muted = false; syncMute(); });

  on(media, 'timeupdate', () => {
    if (cur) cur.textContent = fmt(media.currentTime);
    if (bar) { const d = media.duration || 0; bar.style.width = ((d ? media.currentTime / d : 0) * 100) + '%'; }
    tickCues(media.currentTime);
  });

  on(media, 'ended', () => { setStatus('Media ended.'); syncPlayBtn(); });

  on(tabSubs, 'click', () => activateTab('subs'));
  on(tabComments, 'click', () => activateTab('comments'));

  on(commentForm, 'submit', e => {
    e.preventDefault();
    const input = commentForm.querySelector('input[name="comment"]');
    const stamp = commentForm.querySelector('input[name="stamp"]')?.checked;
    const text = (input?.value || '').trim(); if (!text) return;
    const t = media.currentTime | 0;
    const li = document.createElement('li');
    li.innerHTML = `${stamp ? `<span class="at" data-t="${t}">${fmt(t)}</span>` : ''}<strong>You</strong> — ${text}`;
    commentsList.appendChild(li);
    input.value = '';
    li.querySelector('.at')?.addEventListener('click', ev => { media.currentTime = +ev.currentTarget.dataset.t; media.play().catch(()=>{}); });
  });

  on(filePicker, 'change', () => {
    const f = filePicker.files?.[0]; if (!f) return;
    const url = URL.createObjectURL(f);
    while (media.firstChild) media.removeChild(media.firstChild);
    const s = document.createElement('source');
    s.src = url; s.type = f.type.startsWith('audio/') ? 'audio/mpeg' : 'video/mp4';
    media.appendChild(s);
    media.load(); media.play().catch(()=>{});
    setStatus(`Loaded ${f.type || 'media'}: ${f.name}`);
  });

  function bindCaptions(){
    const track = findTrack('captions'); if (!track || !captionsPanel) return;
    track.mode = 'hidden';
    const draw = () => {
      captionsPanel.innerHTML = '';
      const cues = track.cues || [];
      for (let i = 0; i < cues.length; i++){
        const c = cues[i];
        const row = document.createElement('div');
        row.className = 'cue';
        row.dataset.start = c.startTime;
        row.innerHTML = `<span class="t">${fmt(c.startTime)}</span> ${c.text}`;
        row.onclick = () => { media.currentTime = c.startTime; media.play().catch(()=>{}); };
        captionsPanel.appendChild(row);
      }
    };
    const highlight = () => {
      captionsPanel.querySelectorAll('.cue').forEach(el => el.classList.remove('is-current'));
      const a = track.activeCues; if (a && a.length){
        const el = captionsPanel.querySelector(`.cue[data-start="${a[0].startTime}"]`);
        if (el){ el.classList.add('is-current'); el.scrollIntoView({ block:'nearest', behavior:'smooth' }); }
      }
    };
    (track.cues && track.cues.length) ? draw() : (setTimeout(draw,300), setTimeout(draw,1000));
    track.addEventListener('cuechange', highlight);
  }

  function findTrack(kind){
    const ts = media.textTracks;
    for (let i = 0; i < ts.length; i++) if (ts[i].kind === kind) return ts[i];
    return null;
  }

  function showOverlay(text){
    if (!overlay) return;
    if (badge) badge.textContent = text;
    overlay.hidden = false;
    resumeBtn?.addEventListener('click', () => { overlay.hidden = true; media.play().catch(()=>{}); }, { once:true });
  }

  function tickCues(t){
    document.body.classList.remove('theme--dawn','theme--noon','theme--dusk');
    if (t < 5) document.body.classList.add('theme--dawn');
    else if (t < 10) document.body.classList.add('theme--noon');
    else document.body.classList.add('theme--dusk');

    if (!tickCues._2 && t >= 2){ tickCues._2 = true; showOverlay('Welcome! Watch the UI react.'); media.pause(); }
    if (!tickCues._8 && t >= 8){ tickCues._8 = true; setStatus('Reaching the reveal…'); flash(); }
    if (!tickCues._12 && t >= 12){ tickCues._12 = true; activateTab('comments'); setStatus('What do you think?'); }
  }

  function flash(){
    const p = document.querySelector('.player');
    p?.animate([{transform:'scale(1)'},{transform:'scale(1.01)'},{transform:'scale(1)'}], { duration:380, easing:'ease-out' });
  }
})();
