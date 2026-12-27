(function () {
  'use strict';

  if (!window.LyPondScene) document.body.classList.remove('ly-opening');
  var SLUG = 'liyuxuan';
  var view = document.getElementById('kzView');
  var lightboxDialog = document.getElementById('lightboxDialog');
  var lbTitle = document.getElementById('lbTitle');
  var lbBody = document.getElementById('lbBody');
  var toastEl = document.getElementById('kzToast');
  var playerEl = document.getElementById('lyGlobalPlayer');
  var audioEl = document.getElementById('lyGlobalAudio');
  var playerTitle = document.getElementById('lyPlayerTitle');
  var playerArtist = document.getElementById('lyPlayerArtist');
  var playerQueue = document.getElementById('lySongQueue');
  var toastTimer = null;
  var refreshTimer = null;
  var reflectionTimer = null;
  var photoTowAnimation = null;
  var photoTowObserver = null;
  var towMotion = null;
  var photoTowGeneration = 0;
  var photoTowHost = null;
  var photoTowReadyHandler = null;
  var photoTowTimerStartedAt = 0;
  var photoTowRemaining = 0;
  var photoTowCallback = null;
  var photoTowPaused = false;
  let pondController = null;
  document.addEventListener('ly-pond-activity', (e) => {
    if (e.detail) pondController?.clearWater();
    else pondController?.releaseWater();
  });
  var photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: false, box: false };
  var songState = { songs: [], activeId: '', ready: false, error: '', serverActiveId: '' };
  var ui = { clipPlat: 'all', galFilter: null, memeQ: '', memeCat: 'all', openMemeId: 0, submitKind: 'clip', selectedNoteId: 0, wallPage: 0 };
  var state = { data: null, route: 'home', realLoaded: false };
  var avatarUrl = document.querySelector('.ly-brand-mark').getAttribute('src');
  var galleryLabels = { desktop: '横屏壁纸', mobile: '竖屏写真', fanart: '粉丝二创', stickers: '表情包' };
  var PHOTO_TOW_CONFIG_KEY = 'ly-photo-tow-config-v1';
  var PHOTO_TOW_DEFAULTS = { speed: 1, enter: 6, hold: 7, exit: 5.5 };
  var photoTowConfig = loadPhotoTowConfig();

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function fmtDur(sec) { var s = Math.max(0, Math.round(Number(sec) || 0)); if (s <= 0) return '未开播'; if (s < 60) return '1 分钟'; var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h > 0 ? (m > 0 ? h + '小时' + m + '分' : h + '小时') : (m + ' 分钟'); }
  function fmtInt(n) { return (Number(n) || 0).toLocaleString('zh-CN'); }
  function toast(msg) { if (!toastEl) return; toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.hidden = true; }, 3200); }
  function clampPhotoTow(value, min, max, fallback) { var n = Number(value); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback; }
  function normalizePhotoTowConfig(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return {
      speed: clampPhotoTow(raw.speed, .5, 2, PHOTO_TOW_DEFAULTS.speed),
      enter: clampPhotoTow(raw.enter, .5, 12, PHOTO_TOW_DEFAULTS.enter),
      hold: clampPhotoTow(raw.hold, 1, 30, PHOTO_TOW_DEFAULTS.hold),
      exit: clampPhotoTow(raw.exit, .5, 12, PHOTO_TOW_DEFAULTS.exit),
    };
  }
  function loadPhotoTowConfig() {
    try { return normalizePhotoTowConfig(JSON.parse(localStorage.getItem(PHOTO_TOW_CONFIG_KEY) || 'null')); }
    catch (_) { return normalizePhotoTowConfig(PHOTO_TOW_DEFAULTS); }
  }
  function savePhotoTowConfig() {
    try { localStorage.setItem(PHOTO_TOW_CONFIG_KEY, JSON.stringify(photoTowConfig)); } catch (_) { /* Private browsing may disable local storage. */ }
  }
  function photoTowDuration(key) { return Math.max(200, Number(photoTowConfig[key]) * 1000 / photoTowConfig.speed); }
  function fallbackData() { return { star: { slug: SLUG, name: '鲤鱼炫', role: '牛牛传媒主播', badge_name: '电饭煲', room_id: '25294100', huya_url: 'https://www.huya.com/25294100', cover_url: '/stars/liyuxuan/cover.jpg', avatar_proxy: avatarUrl, bio: '把直播间的高光、鱼塘里的水纹和水友写下的信，放进一座会呼吸的蓝色鱼塘。', live: { live_status: 'OFF', live_seconds: 0, chats: 0 } }, wallpapers: [], fanart: [], clips: [], stickers: [], memes: [], notes: [], notices: [], milestones: [], persona: [] }; }
  function normalizeData(d) { var base = fallbackData(); d = d && typeof d === 'object' ? d : {}; d.star = Object.assign(base.star, d.star || {}); d.star.avatar_proxy = avatarUrl; ['wallpapers', 'fanart', 'clips', 'stickers', 'memes', 'notes', 'notices', 'milestones', 'persona'].forEach(function (key) { d[key] = Array.isArray(d[key]) ? d[key] : []; }); return d; }
  function parseRoute() {
    var parts = location.hash.replace(/^#\/?/, '').split('?');
    var h = parts[0].toLowerCase();
    var params = new URLSearchParams(parts[1]);
    if (h === 'memes') return 'archive';
    if (h === 'gallery' || h === 'stickers') {
      var tab = h === 'stickers' ? 'stickers' : params.get('tab');
      ui.galFilter = ['all','desktop', 'mobile', 'fanart', 'stickers'].includes(tab) ? tab : null;
      return 'gallery';
    }
    if (h === 'submit') {
      var kind = params.get('kind');
      ui.submitKind = ['sticker', 'gallery', 'meme'].includes(kind) ? kind : 'clip';
      ui.submitTab = ['desktop', 'mobile', 'fanart'].includes(params.get('tab')) ? params.get('tab') : 'desktop';
      ui.submitCategory = params.get('category');
    }
    return ['home', 'archive', 'clips', 'wall', 'submit', 'song-admin'].includes(h) ? h : 'home';
  }
  function syncNav() { document.querySelectorAll('[data-route]').forEach(function (a) { a.classList.toggle('is-on', a.getAttribute('data-route') === state.route); }); }
  function syncTopbar() { var topbar = document.getElementById('lyTopbar'); if (topbar) topbar.classList.toggle('is-scrolled', window.scrollY > 22); }
  function activeSong() { return songState.songs.find(function (s) { return String(s.id) === String(songState.activeId); }) || songState.songs[0] || null; }
  function songSrc(song) { return song && (song.audio_url || song.url) ? (song.audio_url || song.url) : ''; }
  function songApi() { return '/api/cosmos/star/' + encodeURIComponent(SLUG) + '/songs'; }
  function adminSongApi(id, action) { return '/api/admin/star/' + encodeURIComponent(SLUG) + '/songs' + (id ? '/' + encodeURIComponent(id) : '') + (action ? '/' + action : ''); }

  function renderSongQueue() {
    if (!playerQueue) return;
    if (!songState.songs.length) {
      playerQueue.innerHTML = '<p class="ly-player-empty">曲库还没有歌曲</p>';
      return;
    }
    playerQueue.innerHTML = songState.songs.map(function (song) {
      return '<button type="button" class="ly-player-song' + (String(song.id) === String(songState.activeId) ? ' is-active' : '') + '" data-song-select="' + esc(song.id) + '"><b>' + esc(song.title || '未命名歌曲') + '</b><span>' + esc(song.artist || '鲤鱼炫鱼塘曲单') + '</span></button>';
    }).join('');
  }

  function syncPlayer(playNow) {
    if (!playerEl) return;
    playerEl.querySelector(".ly-player-main").hidden = !activeSong();
    var song = activeSong();
    if (!song) {
      playerTitle.textContent = songState.error ? '歌曲库暂时不可用' : '今天的鱼塘还很安静';
      playerArtist.textContent = songState.error || '等一首新的歌，陪你在池边坐坐。';
      if (audioEl && audioEl.hasAttribute('src')) { audioEl.pause(); audioEl.removeAttribute('src'); }
      renderSongQueue();
      return;
    }
    playerTitle.textContent = song.title || '未命名歌曲';
    playerArtist.textContent = song.artist || '鲤鱼炫鱼塘曲单';
    var src = songSrc(song);
    // Render the queue without attaching media until playback is requested.
    if (audioEl && src && (playNow || !audioEl.paused)) {
      var changed = audioEl.getAttribute('src') !== src;
      if (changed) audioEl.src = src;
      if (playNow || changed) audioEl.play().catch(function () {});
    }
    renderSongQueue();
  }

  function allowedUrl(value) {
    return typeof value === 'string' && /^(?:https?:\/\/|\/(?![\/\\]))/i.test(value) && !/[\s\\]/.test(value);
  }

  // The gallery remains the source of truth. Titles only decorate the pond.
  function reflectionPhotos(d) {
    var seen = new Set();
    var legacyFanart = typeof fanartFiles !== 'undefined' ? fanartFiles : new Set();
    return (Array.isArray(d.wallpapers) ? d.wallpapers : []).filter(function (photo) {
      if (!photo || !allowedUrl(photo.image_url) || (photo.kind && photo.kind !== 'wallpaper')) return false;
      if (photo.tags !== galleryLabels.desktop && photo.tags !== galleryLabels.mobile) return false;
      var filename = String(photo.image_url).split(/[?#]/)[0].split('/').pop();
      if (legacyFanart.has(filename) || seen.has(photo.image_url)) return false;
      seen.add(photo.image_url);
      return true;
    });
  }

  function reflectionScenes(d, cycleIndex) {
    const photos = reflectionPhotos(d);
    const landscape = photos.filter(p => p.tags === galleryLabels.desktop);
    const portrait = photos.filter(p => p.tags === galleryLabels.mobile);
    // For an odd portrait count, rotate the omitted photo on each pass.
    if (portrait.length > 1 && portrait.length % 2) portrait.splice(cycleIndex % portrait.length, 1);
    var scenes = [],
      portraitIndex = 0,
      landscapeIndex = 0;
    while (landscapeIndex < landscape.length || portraitIndex + 1 < portrait.length) {
      if (landscapeIndex < landscape.length) {
        scenes.push({ orientation: 'landscape', photos: [landscape[landscapeIndex++]] });
      }
      if (portraitIndex + 1 < portrait.length) {
        var first = portrait[portraitIndex++];
        var second = portrait[portraitIndex++];
        scenes.push({ orientation: 'portrait', photos: [first, second] });
      }
    }
    if (portrait.length === 1) scenes.push({ orientation: 'portrait', photos: portrait });
    return scenes;
  }

  // 按公开图库 ID 配置，未配置的照片留白。两张照片标题相同时只在左侧题字。
  const byPhotoId = {
    94: ['以下犯上', 'Rebel'],
    98: ['蓝调回眸', 'Blue Hour'],
    99: ['长廊听雪', 'Hushed Snow'],
    100: ['雪落眉间', 'Snowfall'],
    102: ['掌心微光', 'A Little Light'],
    110: ['白纱夜曲', 'Veil of Night'],
    111: ['粉色约定', 'Pink Promise'],
    113: ['一曲未央', 'Mid Song'],
    118: ['圣诞限定', 'Christmas Special'],
    119: ['圣诞限定', 'Christmas Special'],
    120: ['流光加冕', 'Crowned in Light'],
    121: ['春日', 'Spring'],
    122: ['春日', 'Spring'],
    123: ['朱檐飞白', 'Under the Eaves'],
    124: ['簪花小像', 'Floral Portrait'],
    125: ['簪花小像', 'Floral Portrait'],
    126: ['风捎来的温柔', 'A Gentle Breeze'],
    129: ['夏日', 'Summer'],
    130: ['夏日', 'Summer'],
    133: ['暮色临江', 'River at Dusk'],
    134: ['江畔星火', 'River Sparks'],
    135: ['魔法少女', 'Magical Girl'],
    136: ['学生时代', 'School Days'],
    139: ['街灯初上', 'First Lights'],
    140: ['领结心事', 'Tied in a Bow'],
    141: ['灯下红裙', 'Scarlet Night'],
    142: ['千金大小姐', 'The Heiress'],
    143: ['人间花火', 'Wild Sparks'],
    144: ['人间花火', 'Wild Sparks'],
    145: ['琥珀灯影', 'Amber Light'],
    152: ['花笺寄愿', 'A Paper Wish'],
    153: ['炭火正暖', 'Warm Embers'],
    155: ['小厨娘', 'Little Chef'],
    156: ['蓝裙夜游', 'A Night in Blue'],
    157: ['晴天来信', 'Dear Summer'],
    158: ['午后玩伴', 'Playmates'],
    164: ['雪场初晴', 'Winter Sun'],
    167: ['为长公主献出心脏！', 'My Heart for the Princess Royal!'],
    168: ['发梢微光', 'Rim Light'],
    170: ['鲤鱼鼓腮', 'Puffed Cheeks'],
    171: ['逆光侧影', 'In Silhouette'],
    179: ['绒绒冬日', 'Soft Winter'],
    181: ['财神爷', 'God of Wealth'],
    183: ['黑天鹅', 'Black Swan'],
    185: ['灯市回眸', 'City Lights'],
    186: ['日落之后', 'Afterglow'],
  };
  function inscription(photo) {
    const pair = byPhotoId[photo.id];
    return pair ? { title: pair[0], english: pair[1] } : null;
  }
  function decorate(scene) {
    const titles = scene.photos.map(inscription);
    const same = titles.length === 2 && titles[0] && titles[0].title === titles[1]?.title;
    if (same) titles[1] = null;
    return {
      ...scene,
      titles,
      title: titles
        .filter(Boolean)
        .map(x => x.title)
        .join(' · '),
      theme: scene.orientation,
      shared: !!same,
    };
  }
  // 选集沿用轮播分组及原始序号。打开后才创建缩略图，筛选不改变轮播顺序。
  let thumbObserver;
  function installIndex(scenes, selectedIndex) {
    const modal = byId('sequence'),
      list = byId('sequenceList'),
      indexButton = byId('indexTrigger');
    const choices = [...modal.querySelectorAll('[data-layout]')];
    thumbObserver?.disconnect();
    list.replaceChildren();
    let built = false;
    byId('sequenceCount').textContent =
      scenes.length + ' 组 · ' + scenes.reduce((n, s) => n + s.photos.length, 0) + ' 张';
    function loadThumb(img) {
      if (img.hasAttribute('src')) return;
      const sources = [
        ...new Set([img.dataset.thumb, img.dataset.preview, img.dataset.original].filter(allowedUrl)),
      ];
      img.onload = () => img.classList.add('ready');
      img.onerror = () => {
        if (sources.length) img.src = sources.shift();
        else {
          img.alt = '图片暂不可用';
          img.classList.add('missing');
        }
      };
      if (sources.length) img.src = sources.shift();
    }
    thumbObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (modal.open && entry.isIntersecting) {
            thumbObserver.unobserve(entry.target);
            loadThumb(entry.target);
          }
      },
      { root: list, rootMargin: '85px 0px' }
    );
    modal.onclose = () => thumbObserver?.disconnect();
    function showLayout(layout, locate) {
      for (const c of choices) c.setAttribute('aria-pressed', String(c.dataset.layout === layout));
      const current = selectedIndex();
      [...list.children].forEach((b, i) => {
        b.hidden = layout !== 'all' && b.dataset.count !== layout;
        b.setAttribute('aria-current', String(i === current));
      });
      list.scrollTop = 0;
      const active = list.children[current];
      if (locate && active) {
        const rect = active.getBoundingClientRect();
        list.scrollTop = rect.top - list.getBoundingClientRect().top - (list.clientHeight - rect.height) / 2;
      }
      thumbObserver.disconnect();
      for (const img of list.querySelectorAll('button:not([hidden]) img:not([src])'))
        thumbObserver.observe(img);
    }
    for (const c of choices) c.onclick = () => showLayout(c.dataset.layout, false);
    byId('locateFrame').onclick = () => {
      showLayout('all', true);
      list.children[selectedIndex()]?.focus({ preventScroll: true });
    };
    function buildIndex() {
      scenes.forEach((scene, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.scene = String(i + 1);
        b.dataset.count = String(scene.photos.length);
        b.setAttribute(
          'aria-label',
          '第 ' +
            (i + 1) +
            ' 组，' +
            (scene.photos.length === 2 ? '双幅' : '单幅') +
            (scene.title ? '，' + scene.title : '')
        );
        const strip = document.createElement('div');
        strip.className = 'proof-strip';
        for (const photo of scene.photos) {
          const img = new Image();
          img.alt = '';
          img.decoding = 'async';
          img.draggable = false;
          img.dataset.thumb = photo.thumb_url || '';
          img.dataset.preview = photo.preview_url || '';
          img.dataset.original = photo.image_url || '';
          strip.append(img);
        }
        const label = document.createElement('div');
        label.className = 'proof-caption';
        const n = document.createElement('b');
        n.textContent = String(i + 1).padStart(2, '0');
        label.append(n);
        if (scene.title) {
          const t = document.createElement('span');
          t.textContent = scene.title;
          label.append(t);
        }
        b.append(strip, label);
        b.onclick = () => {
          modal.close();
          jump?.(i - selectedIndex(), i);
        };
        list.append(b);
      });
      built = true;
    }
    indexButton.onclick = () => {
      if (!built) buildIndex();
      if (!modal.open) modal.showModal();
      showLayout('all', true);
    };
    if (modal.open) indexButton.onclick();
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay = !reduced.matches,
    jump = null,
    clockAnim = null;
  // 组号始终对应选集。只打乱播放路径，保留竖图配对、题字和组号深链。
  let chosen = null, playOrder = [];
  function preparePhotoOrder(scenes) {
    const count = scenes.length;
    if (!count || playOrder.length === count) return;
    playOrder = scenes.map((_, i) => i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [playOrder[i], playOrder[j]] = [playOrder[j], playOrder[i]];
    }

    // 重新进入池面、修改轮播设置时，继续当前组。首次打开优先使用指定组号。
    const requested = Number(new URLSearchParams(location.search).get('group'));
    if (chosen !== null) chosen %= count;
    else if (Number.isInteger(requested) && requested >= 1 && requested <= count) chosen = requested - 1;
    else {
      // 同一标签页刷新时尽量换一组开场，不存整份播放记录。
      const key = 'ly-photo-first';
      const firstId = () => String(scenes[playOrder[0]].photos[0].id);
      try {
        if (count > 1 && sessionStorage.getItem(key) === firstId()) {
          const j = 1 + Math.floor(Math.random() * (count - 1));
          [playOrder[0], playOrder[j]] = [playOrder[j], playOrder[0]];
        }
        sessionStorage.setItem(key, firstId());
      } catch (_) { /* 禁用存储时仍使用本次的随机顺序。 */ }
      chosen = playOrder[0];
    }
    const start = playOrder.indexOf(chosen);
    [playOrder[0], playOrder[start]] = [playOrder[start], playOrder[0]];
  }
  const rail = document.querySelector('.folio');
  const progressFill = rail.querySelector('.folio-progress > span');
  const photoStatus = document.getElementById('photoStatus');
  function galleryMessage(text) {
    rail.hidden = true;
    photoStatus.hidden = false;
    photoStatus.querySelector('span').textContent = text;
  }
  const switcher = document.getElementById('toggle');
  function displaySwitch() {
    switcher.classList.toggle('paused', !autoplay);
    switcher.setAttribute('aria-label', autoplay ? '暂停自动轮播' : '继续自动轮播');
    switcher.title = switcher.getAttribute('aria-label');
  }
  let railTimer;
  function wakeRail() {
    clearTimeout(railTimer);
    rail.classList.add('awake');
    railTimer = setTimeout(() => rail.classList.remove('awake'), 1800);
  }
  rail.addEventListener('pointerdown', wakeRail, { passive: true });

  function step(delta) {
    if (!lake.dataset.waterScene && jump && state.route === 'home' && !document.querySelector('dialog[open]')) jump(delta);
  }
  displaySwitch();
  switcher.onclick = () => {
    autoplay = !autoplay;
    displaySwitch();
    step(0);
  };
  document.getElementById('previous').onclick = () => step(-1);
  document.getElementById('next').onclick = () => step(1);
  window.addEventListener('keydown', e => {
    if (
      state.route !== 'home' ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.repeat ||
      document.querySelector('dialog[open]')
    )
      return;
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      wakeRail();
      step(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  let gesture = null,
    noTapUntil = 0;
  const lake = document.getElementById('lake');
  lake.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.target.closest('.folio')) return;
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointercancel', () => (gesture = null));
  window.addEventListener('pointerup', e => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x,
      dy = e.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
      noTapUntil = performance.now() + 380;
      step(Math.sign(dx));
    }
  });
  lake.addEventListener(
    'click',
    e => {
      if (performance.now() < noTapUntil && e.target.closest('.ly-tow-photo')) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
  function clearReflectionTimer() {
    if (reflectionTimer) window.clearTimeout(reflectionTimer);
    reflectionTimer = null;
    photoTowCallback = null;
    photoTowRemaining = 0;
  }

  function stopReflectionCarousel() {
    pondController?.cancelVisit();
    pondController = null;
    thumbObserver?.disconnect();
    byId('sequenceList').replaceChildren();
    jump = null;
    clockAnim?.cancel();
    clockAnim = null;
    photoTowGeneration++;
    rail.hidden = true;
    if (photoTowReadyHandler) {
      document.removeEventListener('ly-pond-ready', photoTowReadyHandler);
      photoTowReadyHandler = null;
    }
    clearReflectionTimer();
    if (photoTowAnimation) {
      try {
        photoTowAnimation.cancel();
      } catch (_) {
        /* The browser may already have finished it. */
      }
    }
    photoTowAnimation = null;
    detachTow();
    if (photoTowHost) photoTowHost.replaceChildren();
    photoTowHost = null;
    photoTowPaused = false;
    photoTowPauseReasons = { hover: false, focus: false, dialog: false, hidden: !!document.hidden, box: false };
  }

  function schedulePhotoTow(callback, delay, generation) {
    clearReflectionTimer();
    photoTowCallback = callback;
    photoTowRemaining = delay;
    if (photoTowPaused || generation !== photoTowGeneration) return;
    photoTowTimerStartedAt = performance.now();
    reflectionTimer = window.setTimeout(function () {
      reflectionTimer = null;
      photoTowCallback = null;
      photoTowRemaining = 0;
      if (generation === photoTowGeneration && !photoTowPaused) callback();
    }, delay);
  }

  function pauseHoldTimer() {
    if (!reflectionTimer) return;
    photoTowRemaining = Math.max(0, photoTowRemaining - (performance.now() - photoTowTimerStartedAt));
    window.clearTimeout(reflectionTimer);
    reflectionTimer = null;
  }

  function syncPhotoTowPause() {
    var shouldPause = Object.keys(photoTowPauseReasons).some(function (key) {
      return photoTowPauseReasons[key];
    });
    if (shouldPause === photoTowPaused) return;
    photoTowPaused = shouldPause;
    if (towMotion) towMotion.paused = shouldPause;
    if (clockAnim && clockAnim.playState !== 'idle') {
      if (shouldPause) clockAnim.pause();
      else if (autoplay && !lake.dataset.waterScene) clockAnim.play();
    }
    if (shouldPause) {
      pauseHoldTimer();
      if (photoTowAnimation && photoTowAnimation.playState === 'running') photoTowAnimation.pause();
      return;
    }
    if (photoTowAnimation && photoTowAnimation.playState === 'paused') photoTowAnimation.play();
    if (!lake.dataset.waterScene && autoplay && photoTowCallback) schedulePhotoTow(photoTowCallback, photoTowRemaining, photoTowGeneration);
  }

  function setPhotoTowPause(reason, paused) {
    if (!(reason in photoTowPauseReasons)) return;
    photoTowPauseReasons[reason] = paused;
    syncPhotoTowPause();
  }

  function preloadPhoto(photo) {
    return new Promise(function (resolve) {
      var image = new Image();
      image.decoding = 'async';
      image.onload = async function () {
        if (image.decode) await image.decode().catch(function () {});
        resolve(image.naturalHeight ? image : null);
      };
      var primary = [photo.preview_url, photo.thumb_url, photo.image_url].find(allowedUrl);
      var triedFallback = false;
      image.onerror = function () {
        if (!triedFallback && primary !== photo.image_url && photo.image_url) {
          triedFallback = true;
          image.src = photo.image_url;
          return;
        }
        resolve(null);
      };
      image.src = primary;
    });
  }

  function detachTow() {
    if (photoTowObserver) photoTowObserver.disconnect();
    photoTowObserver = null;
    if (window.LyPondScene && window.LyPondScene.setTow) window.LyPondScene.setTow(null);
    towMotion = null;
  }

  // 只在照片入场时采样题字下方的 12 × 6 个像素，跨域照片保留默认渐变。
  function setCaptionShade(ink, src, id) {
    try {
      const probe = document.createElement('canvas');
      probe.width = 12;
      probe.height = 6;
      const ctx = probe.getContext('2d');
      const right = [98, 94, 103].includes(Number(id));
      ctx.drawImage(
        src,
        src.naturalWidth * (right ? 0.4 : 0.02),
        src.naturalHeight * 0.66,
        src.naturalWidth * 0.58,
        src.naturalHeight * 0.32,
        0,
        0,
        12,
        6
      );
      const pixels = ctx.getImageData(0, 0, 12, 6).data;
      let sum = 0;
      for (let i = 0; i < pixels.length; i += 4)
        sum += pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
      const light = sum / (probe.width * probe.height);
      ink.style.setProperty('--shade', (0.28 + 0.49 * Math.min(1, light / 192)).toFixed(2));
    } catch {
      /* 采样失败不影响看图。 */
    }
  }

  function buildTowTrack(host, scene, images) {
    var track = document.createElement('div');
    track.className = 'ly-tow-track';
    var board = document.createElement('div');
    board.className = 'ly-tow-board';
    board.setAttribute('role', 'group');
    board.setAttribute('aria-label', scene.title || '鱼塘写真');
    scene.photos.forEach(function (photo, index) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ly-tow-photo';
      button.setAttribute('aria-label', '查看原图 ' + (photo.title || index + 1));
      images[index].alt = '';
      images[index].draggable = false;
      button.appendChild(images[index]);
      button.addEventListener('click', function () {
        openLightbox(photo);
      });
      board.appendChild(button);
    });
    board.dataset.theme = scene.theme;
    board.classList.toggle('pair', images.length === 2);
    board.classList.toggle('shared', scene.shared);
    scene.photos.forEach((photo, i) => {
      const button = board.children[i],
        copy = scene.titles[i];
      button.dataset.photo = String(photo.id);
      if (!copy) return;
      const ink = document.createElement('span');
      setCaptionShade(ink, images[i], photo.id);
      ink.className = 'imprint';
      ink.setAttribute('aria-hidden', 'true');
      const han = document.createElement('span');
      han.className = 'han';
      han.textContent = copy.title;
      if (copy.english) {
        const en = document.createElement('span');
        en.className = 'eng';
        en.textContent = copy.english;
        ink.append(en);
      }
      ink.append(han);
      button.append(ink);
    });
    var school = document.createElement('canvas');
    school.className = 'ly-tow-koi';
    school.setAttribute('aria-hidden', 'true');
    track.append(school, board);
    host.replaceChildren(track);

    // Keep the board centered. The school's canvas extends beyond all four edges.
    var ratios = images.map(function (img) {
      return img.naturalWidth / img.naturalHeight;
    });
    var combinedRatio = ratios.reduce(function (sum, ratio) {
      return sum + ratio;
    }, 0);
    var motion = {
      paused: photoTowPaused,
      sway: (Math.random() < .5 ? -1 : 1) * (.78 + Math.random() * .22),
      get moving() { return !!photoTowAnimation && !photoTowPaused; },
      // Start the push a little before the photo gains speed.
      get thrust() {
        if (!photoTowAnimation) return 0;
        const { duration, frequency, phase } = motion.run;
        const t = (photoTowAnimation.currentTime || 0) / duration;
        return Math.cos(frequency * t + phase + .9) * Math.sin(Math.PI * t) ** 2;
      },
      get velocity() {
        if (!photoTowAnimation) return 0;
        // Sample the same path as the compositor, including changes of pace.
        const { path, duration, direction, origin } = motion.run;
        const i = Math.min(path.length - 2, Math.floor((photoTowAnimation.currentTime || 0) * (path.length - 1) / duration));
        const travel = direction * motion.distance - origin;
        return travel * (path[i + 1] - path[i]) * (path.length - 1) * 1000 / duration;
      },
    };
    towMotion = motion;
    function layout() {
      if (!track.isConnected || motion !== towMotion) return;
      var style = getComputedStyle(board);
      const pair = images.length === 2,
        frameRatios = ratios;
      board.classList.toggle('single', !pair);
      var gaps = pair ? parseFloat(style.columnGap) : 0;
      var width = host.clientWidth - 2 * parseFloat(style.paddingLeft) - gaps;
      var height = host.clientHeight - 2 * parseFloat(style.paddingTop);
      var imageHeight = Math.max(1, Math.min(height, width / combinedRatio));
      // On phones keep wide photographs clear of the floating companion.
      const spot = document.getElementById('buddy');
      let delta = 0;
      if (spot && !spot.hidden && innerWidth < 960 && innerHeight > 500) {
        const r = spot.getBoundingClientRect(),
          box = host.getBoundingClientRect();
        const extra = Math.min(box.height * 0.27, Math.max(0, r.bottom + 9 - box.top));
        if (
          r.top < box.top + box.height * 0.18 &&
          r.left > innerWidth * 0.58 &&
          (innerWidth + imageHeight * combinedRatio) * 0.5 > r.left + 5
        ) {
          imageHeight = Math.min(imageHeight, height - extra);
          delta = Math.max(0, extra - (height - imageHeight) / 2);
        }
      }
      track.style.top = Math.round(delta) + 'px';
      images.forEach(function (img, index) {
        img.style.width = imageHeight * frameRatios[index] + 'px';
        img.style.height = imageHeight + 'px';
      });
      board.style.setProperty('--unit', Math.min(imageHeight * 0.01, combinedRatio * imageHeight * 0.009) + 'px');
      board.style.setProperty('--iw', combinedRatio * imageHeight + 'px');
      for (const b of board.querySelectorAll('.ly-tow-photo')) {
        const ink = b.querySelector('.imprint');
        if (!ink) continue;
        const w = b.offsetWidth,
          h = b.offsetHeight;
        const sz = Math.min(
          (w * 0.84) / (ink.querySelector('.han').textContent.length * 1.12),
          h * (pair ? 0.084 : 0.105),
          w * (pair ? 0.128 : 0.087),
          pair ? 44 : 65
        );
        ink.style.setProperty('--cn', Math.max(11, sz) + 'px');
        ink.style.setProperty('--en', Math.max(11, Math.min(24, sz * 0.48)) + 'px');
        ink.classList.toggle('compact', h < 146 || w < 139 || sz < 15);
        ink.classList.toggle('narrow', w < 92 || h < 79);
      }
      const room = Math.max(0, (host.clientHeight - board.offsetHeight) / 2);
      rail.style.setProperty('--near', Math.round(Math.min(innerHeight * .085, room * .79)) + 'px');
      // Use the unrotated canvas bounds, including on a mid-glide resize.
      // Only one of the two margins travels past the bank. The outer
      // margin is for fish peeling away from the stationary frame.
      motion.distance = window.innerWidth / 2 + (track.offsetWidth + school.offsetWidth) / 4 + 24;
      if (window.LyPondScene && window.LyPondScene.setTow) window.LyPondScene.setTow(school, motion);
    }
    layout();
    photoTowObserver = new ResizeObserver(layout);
    photoTowObserver.observe(host);
    return track;
  }

  function driftFrames(entering, direction, from, duration, startSlope, endSlope) {
    const height = Math.min(26, innerHeight * .028, innerWidth * .038);
    const roll = Math.min(2.2, 1.85 * innerHeight / innerWidth * 1.6);
    const strength = towMotion.sway * Math.min(1, duration / 1900);
    const steps = Math.max(24, Math.min(144, Math.ceil(duration / 65)));
    const phase = Math.random() * Math.PI * 2;
    const frequency = 2 * Math.PI * Math.max(1, duration / (1550 + Math.random() * 500));
    const frames = [], path = [];
    // Vary the rate along the cubic. The envelope and its derivative vanish
    // at both ends, so a redirect keeps its momentum and a landing stays level.
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const swell = Math.sin(Math.PI * t) ** 2;
      const beat = frequency * t + phase;
      const pulse = Math.sin(beat) * swell * Math.min(.15, duration / 19000) / frequency;
      const u = t + pulse, v = 1 - u;
      const progress = u * (v * v * startSlope + u * v * (3 - endSlope) + u * u);
      path.push(progress);
      const coast = 1 - t * t * (3 - 2 * t);
      const lift = (entering ? -.66 : .52) * Math.sin(2 * Math.PI * t) + .16 * Math.sin(beat - .8);
      const lean = direction * ((entering ? -.88 : .78) * Math.cos(1.35 * Math.PI * t) + .12 * Math.sin(beat));
      const y = (from?.y ?? 0) * coast + height * strength * swell * lift;
      const angle = (from?.angle ?? 0) * coast + roll * strength * swell * lean;
      const edge = direction * (entering ? (from ? 0 : progress - 1) : progress);
      const x = (from?.x ?? 0) * (1 - progress);
      frames.push({
        translate: 'calc((50vw + 50% + var(--school) + 24px) * ' + edge + ' + ' + x + 'px)',
        transform: 'translateY(' + y + 'px) rotate(' + angle + 'deg)',
      });
    }
    towMotion.run = { path, duration, frequency, phase, direction: entering && from ? 0 : direction, origin: from?.x ?? 0 };
    return frames;
  }

  function animatePhotoTow(track, phase, generation, direction = 1, manual = false, from = null, water = false) {
    if (generation !== photoTowGeneration || !track.isConnected) return Promise.resolve(false);
    var entering = phase === 'enter';
    track.dataset.phase = phase;
    track.dataset.direction = String(direction);
    const pace = Math.max(0.74, Math.min(1.6, Math.sqrt(window.innerWidth / 1440)));
    let duration = photoTowDuration(phase) * pace;
    let startSlope = entering ? 1.2 : 0, endSlope = entering ? 0 : 1.2;
    if (manual && !water) {
      const distance = towMotion.distance;
      const travel = from ? (entering ? 0 : direction * distance) - from.x : direction * distance;
      // Short course corrections need time to turn, even close to the center.
      const scale = Math.max(0.88, Math.min(1.16, pace));
      duration = Math.max(200, (entering ? 1050 : 790) * scale * Math.sqrt(Math.abs(travel) / distance));
      // Carry momentum through a redirect. Limit overshoot near either bank.
      startSlope = from
        ? Math.max(-0.85, Math.min(1.6, travel ? from.velocity * duration / (1000 * travel) : 0))
        : 1.25;
      endSlope = entering ? 0 : 1.1;
    }
    if (water) {
      const span = Math.max(1, towMotion.distance);
      const travel = (entering ? 0 : direction * span) - (from?.x ?? -direction * span);
      const full = entering ? 1460 : 1230;
      duration = Math.max(
        210,
        Math.min(
          entering ? 1580 : 1280,
          full * Math.sqrt(Math.abs(travel) / span) * Math.max(0.9, Math.min(1.06, pace)),
        ),
      );
      startSlope = from
        ? Math.max(-0.52, Math.min(1.52, (from.velocity * duration) / (1000 * (travel || 1))))
        : 1.34;
      endSlope = entering ? 0 : 1.22;
    }
    const frames = driftFrames(entering, direction, from, duration, startSlope, endSlope);
    const animation = track.animate(frames, {
      duration,
      fill: 'forwards',
    });
    photoTowAnimation = animation;
    if (photoTowPaused) animation.pause();
    return animation.finished
      .then(function () {
        if (photoTowAnimation !== animation || generation !== photoTowGeneration) return false;
        photoTowAnimation = null;
        track.style.translate = entering ? '' : frames[frames.length - 1].translate;
        animation.cancel();
        return true;
      })
      .catch(function () {
        if (photoTowAnimation === animation) photoTowAnimation = null;
        return false;
      });
  }

  function startReflectionCarousel(d, firstGroup) {
    stopReflectionCarousel();
    if (state.route !== 'home') return;
    const initial = reflectionScenes(d, 0);
    preparePhotoOrder(initial);
    if (document.body.classList.contains('ly-opening')) {
      // Download and decode only the selected group during the opening. The
      // original ready event still controls when the board may enter.
      const first = initial[chosen];
      const pending = first && Promise.all(first.photos.map(preloadPhoto));
      var openingGeneration = photoTowGeneration;
      photoTowReadyHandler = function () {
        photoTowReadyHandler = null;
        if (openingGeneration === photoTowGeneration) startReflectionCarousel(d, pending);
      };
      document.addEventListener('ly-pond-ready', photoTowReadyHandler, { once: true });
      return;
    }
    var host = document.querySelector('[data-photo-tow-layer]');
    if (!host) return;
    photoTowHost = host;
    var generation = photoTowGeneration;

    photoTowPauseReasons.hidden = !!document.hidden;
    photoTowPauseReasons.box = !!document.querySelector('dialog[open]');
    syncPhotoTowPause();
    if (!host.dataset.towEventsBound) {
      // A stationary pointer crossed by a passing board must not strand it half offscreen.
      host.addEventListener('pointermove', function (event) {
        if (event.pointerType === 'mouse' && event.target.closest('[data-phase=rest][data-caption=on]'))
          setPhotoTowPause('hover', true);
      });
      host.addEventListener('pointerleave', function () {
        setPhotoTowPause('hover', false);
      });
      host.addEventListener('focusin', function (event) {
        if (!event.target.matches(':focus-visible') || !event.target.closest('[data-phase=rest][data-caption=on]'))
          return;
        // Keep keyboard focus visible even if the board is between the banks.
        if (photoTowAnimation) {
          if (event.target.closest('[data-phase="enter"]')) photoTowAnimation.finish();
          else photoTowAnimation.currentTime = 0;
        }
        setPhotoTowPause('focus', true);
      });
      host.addEventListener('focusout', function () {
        window.setTimeout(function () {
          if (host.isConnected && !host.contains(document.activeElement) && !(lightboxDialog && lightboxDialog.open))
            setPhotoTowPause('focus', false);
        }, 0);
      });
      host.dataset.towEventsBound = 'true';
    }
    if (lightboxDialog && !lightboxDialog.dataset.towEventsBound) {
      lightboxDialog.addEventListener('close', function () {
        var target = document.activeElement;
        setPhotoTowPause(
          'focus',
          !!(photoTowHost && photoTowHost.contains(target) && target.matches(':focus-visible'))
        );
        setPhotoTowPause('dialog', false);
      });
      lightboxDialog.dataset.towEventsBound = 'true';
    }
    if (!document.documentElement.dataset.towVisibilityBound) {
      document.addEventListener('visibilitychange', function () {
        setPhotoTowPause('hidden', !!document.hidden);
      });
      document.documentElement.dataset.towVisibilityBound = 'true';
    }

    let cycle = 0;
    let scenes = initial.map(decorate);
    if (!scenes.length) {
      photoTowHost = null;
      galleryMessage('暂无可展示的写真');
      return;
    }
    const portraitCount = reflectionPhotos(d).filter(p => p.tags === galleryLabels.mobile).length;
    const rotateOdd = portraitCount > 1 && portraitCount % 2 === 1;
    const order = playOrder;
    const atPosition = position => order[(position + order.length) % order.length];
    let active = null, pending = null;
    // Automatic departure still belongs to the visible group. Repeated manual
    // steps, on the other hand, are relative to the last requested destination.
    const selectedIndex = () => pending?.manual ? pending.index : chosen;
    installIndex(scenes, selectedIndex);
    let queued = firstGroup ? { index: chosen, groups: scenes, ready: firstGroup } : null;
    const loadGroup = (index, groups = scenes) => Promise.all(groups[index].photos.map(preloadPhoto));
    async function getGroup(index, dir, groups = scenes, move = null) {
      for (let n = 0; n < scenes.length; n++) {
        const loaded = await (queued?.index === index && queued.groups === groups
          ? queued.ready
          : loadGroup(index, groups));
        if (!alive() || (pending !== move && visit?.waiting !== move)) return null;
        if (loaded.every(Boolean)) return { index, loaded };
        index = atPosition(order.indexOf(index) + dir);
      }
      return null;
    }
    function updateIndexLabel(index = chosen) {
      byId('indexTrigger').setAttribute(
        'aria-label',
        '写真选集，当前第 ' + (index + 1) + ' 组，共 ' + scenes.length + ' 组'
      );
    }
    const alive = () => generation === photoTowGeneration && host.isConnected;
    // Keep this carousel and its original decoded frame alive throughout a pond visit.
    let visit = null,
      settleTimer;
    function setWaterPhase(phase) {
      if (phase) lake.dataset.waterScene = phase;
      else delete lake.dataset.waterScene;
      host.inert = rail.inert = !!phase;
      if (towMotion) towMotion.moored = phase === 'clear';
    }
    // Recheck once the book or the radial menu closes, without polling an idle tab.
    const waitForWater = new MutationObserver(resumeIfReady);
    function cancelReturn() {
      clearTimeout(settleTimer);
      waitForWater.disconnect();
      document.removeEventListener('visibilitychange', resumeIfReady);
    }
    function resumeIfReady() {
      cancelReturn();
      returnPrint();
    }
    function cancelVisit() {
      cancelReturn();
      visit = null;
      setWaterPhase('');
    }
    function clearWater() {
      cancelReturn();
      if (visit && !visit.returning) {
        visit.busy = true;
        return;
      }
      const previous = visit;
      const job = {
        busy: true,
        returning: false,
        waiting: previous?.waiting || pending,
        continueHold: previous ? previous.continueHold : active?.dataset.phase === 'rest' && !pending,
      };
      visit = job;
      pending = null;
      pauseHoldTimer();
      clockAnim?.pause();
      gesture = null;
      setWaterPhase('leaving');
      setPhotoTowPause('hover', false);
      setPhotoTowPause('focus', false);
      const pet = document.querySelector('#buddy')?.getBoundingClientRect();
      const bank = pet && pet.x + pet.width * 0.5 < innerWidth * 0.5 ? 1 : -1;
      job.edge = bank;
      if (!active) {
        setWaterPhase('clear');
        return;
      }
      const from = interrupt();
      active.dataset.caption = 'off';
      const sign = Math.sign(from.x);
      // If a print is already near a bank, coast there instead of crossing the pool twice.
      if (Math.abs(from.x) > towMotion.distance * 0.23) job.edge = sign;
      else if (Math.abs(from.velocity) > 90) job.edge = Math.sign(from.velocity);
      const moor = () => {
        if (!alive() || visit !== job || job.returning) return;
        setWaterPhase('clear');
        active.dataset.phase = 'moored';
      };
      if (reduced.matches || Math.abs(from.x) >= towMotion.distance - 2) return moor();
      animatePhotoTow(active, 'exit', generation, job.edge, true, from, true).then((ok) => {
        if (ok) moor();
      });
    }
    function releaseWater() {
      if (!visit || visit.returning) return;
      visit.busy = false;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(returnPrint, reduced.matches ? 0 : 800);
    }
    async function returnPrint() {
      const job = visit;
      if (!job || job.busy || job.returning || !alive()) return;
      if (document.hidden) {
        document.addEventListener('visibilitychange', resumeIfReady, { once: true });
        return;
      }
      const panel = document.querySelector('#fin-book[open],#friend:not([hidden])');
      if (panel) {
        waitForWater.observe(panel, { attributes: true, attributeFilter: ['open', 'hidden'] });
        return;
      }
      if (job.waiting) {
        const move = job.waiting;
        const result = await move.ready;
        if (!alive() || job !== visit || job.busy) return;
        job.waiting = null;
        if (result) {
          if (cycle !== move.cycle) {
            cycle = move.cycle;
            scenes = move.groups;
            installIndex(scenes, selectedIndex);
          }
          detachTow();
          active.remove();
          show(result.index, result.loaded);
        } else updateIndexLabel();
      }
      if (!active) return cancelVisit();
      job.returning = true;
      const midway = !!photoTowAnimation;
      const from = midway ? interrupt() : null;
      setWaterPhase('returning');
      if (!reduced.matches) {
        const ok = await animatePhotoTow(active, 'enter', generation, -job.edge, true, from, true);
        if (!ok || !alive() || visit !== job) return;
      } else active.style.translate = '';
      setWaterPhase('');
      visit = null;
      active.dataset.phase = 'rest';
      active.dataset.caption = 'on';
      if (!job.continueHold || !clockAnim) return hold();
      if (autoplay && !photoTowPaused) {
        clockAnim.play();
        if (photoTowCallback) schedulePhotoTow(photoTowCallback, photoTowRemaining, generation);
      }
    }
    pondController = { clearWater, releaseWater, cancelVisit };
    if (document.querySelector('#buddy[data-play],.tackle')) clearWater();
    function hold() {
      if (!alive() || !active || pending || visit) return;
      active.dataset.phase = 'rest';
      active.dataset.caption = 'on';
      const duration = photoTowDuration('hold');
      clearReflectionTimer();
      clockAnim?.cancel();
      clockAnim = progressFill.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration, fill: 'forwards' }
      );
      if (!autoplay || photoTowPaused) clockAnim.pause();
      if (autoplay && (scenes.length > 1 || rotateOdd)) schedulePhotoTow(() => change(1, false), duration, generation);
    }
    function interrupt() {
      const rect = active.getBoundingClientRect();
      const bounds = host.getBoundingClientRect();
      const x = rect.left + rect.width / 2 - bounds.left - bounds.width / 2;
      const transform = getComputedStyle(active).transform;
      const matrix = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
      const angle = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
      const velocity = towMotion.velocity;
      photoTowAnimation?.cancel();
      photoTowAnimation = null;
      active.style.translate = '';
      return { x, y: matrix.f, angle, velocity };
    }
    function enter(direction, manual, from = null) {
      if (reduced.matches || from?.x === 0) return hold();
      animatePhotoTow(active, 'enter', generation, direction, manual, from).then(ok => {
        if (ok) hold();
      });
    }
    function restoreCurrent() {
      pending = null;
      photoStatus.hidden = true;
      updateIndexLabel();
      const from = interrupt();
      enter(-Math.sign(from.x), true, from);
    }
    function togglePlayback() {
      if (pending || active.dataset.phase !== 'rest') {
        // Pausing cancels automatic departure, but honors an explicit selection.
        if (!autoplay && !pending?.manual) restoreCurrent();
        return;
      }
      if (!autoplay) {
        pauseHoldTimer();
        clockAnim?.pause();
      } else if (photoTowCallback) {
        if (!photoTowPaused) {
          clockAnim?.play();
          schedulePhotoTow(photoTowCallback, photoTowRemaining, generation);
        }
      } else hold();
    }
    async function change(delta, manual, target) {
      if (!alive() || !active || visit) return;
      if (!delta && target === undefined) return togglePlayback();
      const base = selectedIndex();
      const prior = pending?.manual ? pending : null;
      const position = order.indexOf(base) + delta;
      const index = target ?? atPosition(position);
      const wraps = rotateOdd && target === undefined && (position < 0 || position >= order.length);
      const nextCycle = (prior?.cycle ?? cycle) + (wraps ? Math.sign(delta) : 0);
      if (manual) {
        setPhotoTowPause('hover', false);
        setPhotoTowPause('focus', false);
        if (index === chosen && nextCycle === cycle) {
          if (pending || active.dataset.phase !== 'rest') restoreCurrent();
          return;
        }
        if (prior && !delta) return;
        updateIndexLabel(index);
      }
      clearReflectionTimer();
      clockAnim?.cancel();
      active.dataset.caption = 'off';
      let groups = scenes;
      if (nextCycle !== cycle) {
        if (prior?.cycle === nextCycle) groups = prior.groups;
        else if (nextCycle === cycle + 1 && queued.index === order[0]) groups = queued.groups;
        else groups = reflectionScenes(d, nextCycle).map(decorate);
      }
      const move = { index, cycle: nextCycle, groups, manual };
      pending = move;
      // 下一组统一向右推进，上一组向左。自动播放、箭头与手势共用方向。
      const direction = Math.sign(delta);
      const ready = getGroup(index, direction, groups, move);
      move.ready = ready;
      if (manual) {
        // Share one exit across rapid taps. A superseded load cannot replace
        // the latest selection, even if it finishes after the board has left.
        if (prior) move.exit = prior.exit;
        else {
          const from = interrupt();
          // 进场中继续翻组时顺着指定方向走，只有已经退场的照片才沿原岸离开。
          const leaving = active.dataset.phase === 'exit' && Math.abs(from.x) > towMotion.distance * 0.2;
          const edge = leaving ? Math.sign(from.x) : direction;
          move.exit = reduced.matches || animatePhotoTow(active, 'exit', generation, edge, true, from);
        }
        if (!(await move.exit) || !alive() || pending !== move) return;
        photoStatus.hidden = false;
      } else {
        await new Promise(ok => setTimeout(ok, reduced.matches ? 0 : scenes[chosen].title ? 360 : 60));
      }
      const result = await ready;
      if (!alive() || pending !== move) return;
      if (!result) return restoreCurrent();
      if (!manual && !reduced.matches && !(await animatePhotoTow(active, 'exit', generation, direction))) return;
      if (!alive() || pending !== move) return;
      pending = null;
      if (cycle !== nextCycle) {
        cycle = nextCycle;
        scenes = groups;
        installIndex(scenes, selectedIndex);
      }
      detachTow();
      active.remove();
      show(result.index, result.loaded, direction, manual);
    }
    function show(index, loaded, direction = 1, manual = false) {
      if (!alive()) return;
      chosen = index;
      updateIndexLabel();
      const ahead = atPosition(order.indexOf(index) + 1);
      // Only preload the next group, including the first frame of the next pass.
      const groups = rotateOdd && ahead === order[0] ? reflectionScenes(d, cycle + 1).map(decorate) : scenes;
      queued = { index: ahead, groups, ready: loadGroup(ahead, groups) };
      photoStatus.hidden = true;
      rail.hidden = scenes.length < 2 && !rotateOdd;
      active = buildTowTrack(host, scenes[index], loaded);
      if (visit) {
        active.dataset.phase='moored';
        active.dataset.caption='off';
        setWaterPhase('clear');
        return;
      }
      enter(direction, manual);
    }
    jump = (delta, target) => change(delta, true, target);
    getGroup(chosen, 1).then(result => {
      if (!alive()) return;
      if (result) show(result.index, result.loaded);
      else {
        photoTowHost = null;
        galleryMessage('写真加载失败，稍后自动重试');
      }
    });
  }

  function rotationControlElements() {
    return {
      dialog: document.getElementById('lyRotationDialog'),
      form: document.getElementById('lyRotationForm'),
      speed: document.getElementById('lyRotationSpeed'),
      enter: document.getElementById('lyRotationEnter'),
      hold: document.getElementById('lyRotationHold'),
      exit: document.getElementById('lyRotationExit'),
      speedOutput: document.getElementById('lyRotationSpeedOutput'),
      enterOutput: document.getElementById('lyRotationEnterOutput'),
      holdOutput: document.getElementById('lyRotationHoldOutput'),
      exitOutput: document.getElementById('lyRotationExitOutput'),
      summary: document.getElementById('lyRotationSummary'),
    };
  }
  function syncRotationControls(config) {
    var controls = rotationControlElements();
    if (!controls.form) return;
    config = normalizePhotoTowConfig(config);
    controls.speed.value = String(config.speed);
    controls.enter.value = String(config.enter);
    controls.hold.value = String(config.hold);
    controls.exit.value = String(config.exit);
    controls.speedOutput.textContent = config.speed.toFixed(1) + '×';
    controls.enterOutput.textContent = config.enter.toFixed(1) + ' 秒';
    controls.holdOutput.textContent = config.hold.toFixed(1) + ' 秒';
    controls.exitOutput.textContent = config.exit.toFixed(1) + ' 秒';
    controls.summary.hidden = config.speed === 1;
    controls.summary.textContent = '实际入场 ' + (config.enter / config.speed).toFixed(1) + ' 秒 · 停留 ' + (config.hold / config.speed).toFixed(1) + ' 秒 · 出场 ' + (config.exit / config.speed).toFixed(1) + ' 秒';
  }
  function readRotationControls() {
    var controls = rotationControlElements();
    return normalizePhotoTowConfig({ speed: controls.speed.value, enter: controls.enter.value, hold: controls.hold.value, exit: controls.exit.value });
  }
  function applyRotationControls() {
    photoTowConfig = readRotationControls();
    savePhotoTowConfig();
    var controls = rotationControlElements();
    syncRotationControls(photoTowConfig);
    if (controls.dialog && controls.dialog.open) controls.dialog.close();
    if (state.route === 'home' && state.data) {
      startReflectionCarousel(state.data);
      toast('照片轮换已更新');
    }
  }
  function bindRotationControls() {
    var controls = rotationControlElements();
    var trigger = document.getElementById('lyRotationTrigger');
    var close = document.getElementById('lyRotationClose');
    var reset = document.getElementById('lyRotationReset');
    var apply = document.getElementById('lyRotationApply');
    if (!controls.dialog || !controls.form || !trigger) return;
    syncRotationControls(photoTowConfig);
    [controls.speed, controls.enter, controls.hold, controls.exit].forEach(function (input) {
      input.addEventListener('input', function () { syncRotationControls(readRotationControls()); });
    });
    trigger.addEventListener('click', function () { syncRotationControls(photoTowConfig); controls.dialog.showModal(); });
    if (close) close.addEventListener('click', function () { controls.dialog.close(); });
    if (reset) reset.addEventListener('click', function () { syncRotationControls(PHOTO_TOW_DEFAULTS); });
    if (apply) apply.addEventListener('click', applyRotationControls);
    controls.form.addEventListener('submit', function (event) { event.preventDefault(); applyRotationControls(); });
    controls.dialog.addEventListener('click', function (event) { if (event.target === controls.dialog) controls.dialog.close(); });
  }

  let songRequest;
  // 只控制弹窗入口可见性，管理操作仍由原接口鉴权。
  async function updateSongLink() {
    const link = byId('songManageLink');
    link.hidden = true;
    try {
      const response = await fetch('/api/admin/me', { cache: 'no-store' });
      if (response.ok) link.hidden = (await response.json()).admin?.role !== 'super_admin';
    } catch { /* 游客保留播放功能。 */ }
  }

  function ensureSongs() {
    if (songState.ready || songRequest) return;
    songRequest = loadSongs().then(() => {
      if (state.route === 'song-admin') render();
    }).finally(() => { songRequest = null; });
  }
  function loadSongs() {
    return fetch(songApi(), { cache: 'no-store' }).then(function (r) {
      return r.json().then(function (body) { if (!r.ok) throw new Error(body.error || '歌曲库读取失败'); return body; });
    }).then(function (body) {
      songState.songs = Array.isArray(body.songs) ? body.songs : [];
      songState.serverActiveId = body.active_id || (songState.songs[0] && songState.songs[0].id) || '';
      songState.activeId = songState.serverActiveId;
      songState.ready = true;
      songState.error = '';
      syncPlayer(false);
      return songState.songs;
    }).catch(function (err) {
      songState.ready = true;
      songState.error = err.message || '歌曲库不可用';
      syncPlayer(false);
      return [];
    });
  }

  function setPlayerSong(id, autoplay) {
    var song = songState.songs.find(function (s) { return String(s.id) === String(id); });
    if (!song) return;
    songState.activeId = song.id;
    syncPlayer(autoplay);
  }

  function stepPlayer(delta) {
    if (!songState.songs.length) return;
    var index = songState.songs.findIndex(function (s) { return String(s.id) === String(songState.activeId); });
    if (index < 0) index = 0;
    index = (index + delta + songState.songs.length) % songState.songs.length;
    setPlayerSong(songState.songs[index].id, true);
  }

  // Keep these cards local: the shared homepage shows at most five notices.
  function homeIcon(name) {
    var paths = {
      notice: 'M3 7h5l12-4v16L8 15H3zM8 7v8m-3 0 2 6h4l-2-5',
      arrow: 'M4 12h15m-6-6 6 6-6 6'
    };
    return '<svg class="ly-home-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }

  function homeHeading(icon, title, extra) {
    return '<div class="ly-home-heading">' + homeIcon(icon) + '<h2>' + title + '</h2>' + (extra || '') + '</div>';
  }

  function renderHomeNotices(star) {
    var notices = Array.isArray(star.notices) ? star.notices : [];
    return '<section class="ly-pool-card ly-notice-card">' +
      homeHeading('notice', '鱼塘近况', '<small>' + notices.length + ' 条记录</small>') +
      '<div class="sm-notice-list">' + (notices.map(function (n) {
        var kind = n.kind === '请假' ? ' is-leave' : (n.kind === '活动' ? ' is-act' : '');
        var link = /^(?:https?:\/\/|#|\/(?!\/))/i.test(n.link || '') ?
          '<a class="sm-n-link" href="' + esc(n.link) + '">' + esc(n.link_text || '去看看') + homeIcon('arrow') + '</a>' : '';
        return '<div class="sm-notice-row"><span class="sm-n-kind' + kind + '">' + esc(n.kind || '公告') + '</span>' +
          '<span class="sm-n-date">' + esc(n.date || '最新') + '</span><div class="sm-n-txt">' + esc(n.text) + '</div>' + link + '</div>';
      }).join('') || '<p>暂无最新公告，欢迎随时逛逛切片、画廊与留言墙。</p>') + '</div></section>';
  }

  var BOTTLES_PER_PAGE = 12;
  var bottleArt = '<span class="ly-bottle-float" aria-hidden="true">' +
    '<span class="ly-bottle-cap"></span><span class="ly-bottle-glass">' +
    '<span class="ly-bottle-paper"></span><span class="ly-bottle-shine"></span></span></span>';
  function bottlePosition(index) { var positions = [[11, 18], [30, 11], [50, 19], [70, 12], [86, 26], [17, 47], [38, 43], [60, 42], [82, 52], [12, 73], [36, 72], [65, 71]]; return positions[index % positions.length]; }
  function noteDetail(note) { if (!note) return '<div class="ly-wall-detail-empty"><span class="ly-bottle-big">◌</span><h3>捞起一只漂流瓶</h3><p>每一只瓶子里，都有水友写给鲤鱼炫的一句话。</p></div>'; var vBadge = Number(note.member_verified) === 1 ? ' <span class="ly-verified-badge">✓ 已认证虎牙</span>' : ''; return '<div class="ly-wall-detail-note"><div class="ly-detail-kicker">第 ' + String(note.id).padStart(2, '0') + ' 号漂流瓶</div><h3>@' + esc(note.nick || '水友') + vBadge + '</h3><p>' + esc(note.content || '') + '</p><div class="ly-detail-foot"><span>' + esc(note.created_at ? new Date(note.created_at).toLocaleDateString('zh-CN') : '刚刚') + '</span><button type="button" class="ly-like-btn" data-sm-like="' + esc(note.id) + '">♥ ' + fmtInt(note.likes) + '</button></div></div>'; }
  function bottlePage(d) {
    var notes = Array.isArray(d.notes) ? d.notes : [];
    var totalPages = Math.max(1, Math.ceil(notes.length / BOTTLES_PER_PAGE));
    ui.wallPage = Math.max(0, Math.min(totalPages - 1, Number(ui.wallPage) || 0));
    var start = ui.wallPage * BOTTLES_PER_PAGE;
    var pageNotes = notes.slice(start, start + BOTTLES_PER_PAGE);

    var bottles = pageNotes.map(function (n, i) {
      var pos = bottlePosition(i);
      var nick = n.nick || '水友', content = n.content || '', mark = Number(n.member_verified) === 1 ? ' ✓' : '';
      var edge = (pos[0] <= 14 ? ' is-edge-left' : (pos[0] >= 80 ? ' is-edge-right' : '')) + (pos[1] <= 26 ? ' is-edge-top' : '');
      var placement = '--x:' + pos[0] + '%;--y:' + pos[1] + '%;--phase:-' + (i * 1370) + 'ms';
      return '<button type="button" class="ly-drift-bottle' + edge + '" data-ly-bottle="' + esc(n.id) + '" style="' + placement + '" aria-label="查看 @' + esc(nick) + ' 的漂流瓶">' +
        bottleArt + '<span class="ly-bottle-nick">@' + esc(nick + mark) + '</span><span class="ly-bottle-tooltip"><span>' + esc('@' + nick + mark + '：' + content) + '</span></span></button>';
    }).join('');
    if (!bottles) bottles = '<button type="button" class="ly-drift-bottle is-empty" data-ly-empty-bottle aria-label="写下第一只漂流瓶">' + bottleArt + '<span class="ly-bottle-nick">第一只漂流瓶</span></button>';
    return { notes, bottles, totalPages };
  }

  function renderWall(d) {
    const pager = '<div class="ly-wall-pager" role="navigation" aria-label="漂流瓶翻页">' +
      '<button type="button" class="ly-pager-btn" data-wall-prev>‹ 上一批</button>' +
      '<span class="ly-pager-info" aria-live="polite"></span>' +
      '<button type="button" class="ly-pager-btn" data-wall-next>下一批 ›</button>' +
      '<button type="button" class="ly-pager-btn is-rand" data-wall-rand>随机捞取</button></div>';
    var cleanName = String((d.star && d.star.name) || '鲤鱼炫').replace(/【牛牛】/g, '');
    return '<section class="ly-page ly-wall-page" data-route-page="wall"><div class="ly-page-head"><div><div class="ly-kicker">DRIFT BOTTLE BAY · 漂流瓶湾</div><h1>把一句话，放进池心</h1><p>每池展示 12 只漂流瓶，点击瓶子查看完整留言，翻页可看全部。</p></div><span class="ly-count-badge">' + String(d.notes.length).padStart(2, '0') + ' 瓶</span></div><div class="ly-wall-grid"><div class="ly-wall-pond"><div class="ly-wall-water-label">' + esc(cleanName) + ' 的水友留言湾</div>' + '<div class="ly-bottles"></div>' + pager + '<div class="ly-wall-pond-hint">点一只瓶子查看留言</div>' + '</div><aside class="ly-wall-side"><div class="ly-wall-detail" id="lyWallDetail" aria-live="polite"></div><form class="ly-wall-form" id="smWallForm"><div class="ly-card-kicker">THROW A BOTTLE · 投放一只新瓶</div><input class="ly-input sm-inp" name="nick" required maxlength="24" placeholder="你的昵称"><textarea class="ly-textarea sm-ta" name="content" required maxlength="240" placeholder="写下一句给 ' + esc(cleanName) + ' 的话"></textarea><button type="submit" class="ly-btn ly-btn-primary">放入漂流瓶 <span>↗</span></button></form></aside></div></section>';
  }
  function renderInner(route, content) { var names = { archive: '鱼塘档案', clips: '水下切片', gallery: '倒影图库', submit: '投放投稿' }, english = { archive: 'ARCHIVE', clips: 'CLIPS', gallery: 'GALLERY', submit: 'SUBMIT' }; return '<section class="ly-page ly-inner-page" data-route-page="' + route + '"><div class="ly-page-head"><div><div class="ly-kicker">' + english[route] + ' · 鲤鱼炫鱼塘</div><h1>' + names[route] + '</h1><p>从池面往下看，直播档案、切片、写真和水友投稿都在这里沉着光。</p></div><span class="ly-watermark">LIYUXUAN / POND</span></div><div class="ly-inner-content">' + content + '</div></section>'; }

  function renderSongAdmin() {
    var list = songState.songs.map(function (s) { return '<article class="ly-song-admin-item"><div><b>' + esc(s.title) + '</b><span>' + esc(s.artist || '鲤鱼炫鱼塘曲单') + ' · ' + esc(s.date || '未标日期') + '</span></div><div class="ly-song-admin-actions"><button type="button" class="ly-mini-btn" data-song-set="' + esc(s.id) + '">' + (String(songState.serverActiveId) === String(s.id) ? '今日播放中' : '设为今日') + '</button><button type="button" class="ly-mini-btn is-danger" data-song-delete="' + esc(s.id) + '">删除</button></div></article>'; }).join('');
    var authHint = songState.error && /401|登录|管理员/.test(songState.error) ? '<p class="ly-error">请先登录 <a href="/admin">后台管理员账号</a>，再上传或管理歌曲。</p>' : '';
    return '<section class="ly-page ly-song-admin-page" data-route-page="song-admin"><div class="ly-page-head"><div><div class="ly-kicker">SONG ROOM · 每日一曲</div><h1>管理鱼塘里的歌</h1><p>上传 MP3（≤ 8MB）到服务器，选择今天播放的声音。</p></div><a class="ly-btn ly-btn-ghost" href="#/home">返回池面 <span>→</span></a></div><div class="ly-song-admin-grid"><form class="ly-song-form" id="lySongForm"><div class="ly-card-kicker">UPLOAD A TRACK</div><label>歌曲标题<input class="ly-input" name="title" required maxlength="80" placeholder="例如：晴天的鱼鳞"></label><label>演唱者 / 来源<input class="ly-input" name="artist" maxlength="60" placeholder="可填写歌手或曲目来源"></label><label>展示日期<input class="ly-input" name="date" type="date"></label><label>MP3 音源（≤ 8MB）<input class="ly-file" name="file" type="file" accept="audio/mpeg,.mp3" required></label><button type="submit" class="ly-btn ly-btn-primary">上传到服务器 <span>↗</span></button><p class="ly-form-note">仅总站长可上传 MP3（二进制流直写磁盘，上限 8MB）。为保护音乐版权，请仅上传原创、无版权或已获授权音频，勿上传翻唱或商用歌曲。上传前请先登录 <a href="/admin">后台管理员</a>。</p>' + authHint + '</form><div class="ly-song-list"><div class="ly-card-kicker">SERVER PLAYLIST · 服务器曲库</div>' + (songState.error && !authHint ? '<p class="ly-error">' + esc(songState.error) + '</p>' : '') + (list || '<p class="ly-muted">还没有歌曲，先上传一首 MP3。</p>') + '</div></div></section>';
  }

  var canManageMemes = false;
  var permissionCheck = 0;
  var deletingMemes = new Set();

  // 只在档案页查看当前管理员可管理的主播。实际删除仍由服务端按词条归属鉴权。
  async function checkMemeAccess() {
    var check = ++permissionCheck;
    canManageMemes = false;
    if (state.route !== 'archive') return;
    syncMemeActions();
    try {
      var response = await fetch('/api/admin/me', { cache: 'no-store' });
      if (!response.ok) return;
      var me = await response.json();
      if (check !== permissionCheck || state.route !== 'archive') return;
      canManageMemes = Array.isArray(me.manageable_stars) &&
        me.manageable_stars.some(function (star) { return star.slug === SLUG; });
      syncMemeActions();
    } catch { /* 无法确认权限时保持只读。 */ }
  }

  function syncMemeActions() {
    view.querySelectorAll('.ly-meme-actions').forEach(function (row) { row.remove(); });
    if (!canManageMemes || state.route !== 'archive') return;
    view.querySelectorAll('[data-sm-acc]').forEach(function (entry) {
      var id = Number(entry.dataset.smAcc);
      var body = entry.querySelector('.sm-acc-body');
      if (!body || !Number.isSafeInteger(id) || id <= 0) return;
      var row = document.createElement('div');
      row.className = 'ly-meme-actions';
      row.textContent = '词条 #' + id;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'ly-mini-btn is-danger';
      button.disabled = deletingMemes.has(id);
      button.textContent = button.disabled ? '删除中…' : '删除词条';
      button.addEventListener('click', function () { deleteMeme(id); });
      row.append(button);
      body.append(row);
    });
  }

  async function deleteMeme(id) {
    if (!canManageMemes || state.route !== 'archive' || deletingMemes.has(id)) return;
    var meme = state.data.memes.find(function (item) { return Number(item.id) === id; });
    if (!meme) { render(); toast('词条列表已更新，请重新查看。'); return; }
    var message = '永久删除词条 #' + id + '「' + meme.term + '」？\n' +
      '整理人：@' + (meme.author_nick || '水友分享') + '\n' + meme.meaning +
      '\n\n仅删除这一条，操作无法撤销。';
    if (!window.confirm(message)) return;
    deletingMemes.add(id);
    syncMemeActions();
    try {
      var response = await fetch('/api/admin/moderate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'meme', id: id, action: 'delete' })
      });
      if (response.status === 401 || response.status === 403) {
        permissionCheck++;
        canManageMemes = false;
        toast(response.status === 401 ? '管理员登录已过期，请重新登录。' : '没有管理该词条的权限。');
        return;
      }
      var result = await response.json();
      if (!response.ok || !result.ok) {
        toast(result.error || '删除失败，请稍后重试。');
        return;
      }
      state.data.memes = state.data.memes.filter(function (item) { return Number(item.id) !== id; });
      if (Number(ui.openMemeId) === id) ui.openMemeId = 0;
      if (!state.data.memes.some(function (item) { return item.category === ui.memeCat; })) ui.memeCat = 'all';
      if (state.route === 'archive') render();
      toast('已删除词条 #' + id + '「' + meme.term + '」');
    } catch {
      toast('未能确认删除结果，请刷新后核对。');
    } finally {
      deletingMemes.delete(id);
      syncMemeActions();
    }
  }

  const archiveIcons = {
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    outward: '<path d="M6 18 18 6M6 6h12v12"/>',
    live: '<rect x="2.5" y="5.5" width="19" height="15" rx="4"/><path d="m8 2 4 3.5L16 2M10 10l5 3-5 3z"/>',
    time: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    play: '<path d="m8 5 11 7L8 19z" fill="currentColor"/>',
    find: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    focus: '<path d="M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6"/>',
  };
  const archiveIcon = (name) =>
    '<svg viewBox="0 0 24 24" class="arch-svg" aria-hidden="true">' + archiveIcons[name] + '</svg>';
  const turns = (prefix, subject) => `
    <button class="arch-turn back" data-${prefix}="-1" aria-label="上一${subject}">${archiveIcon('arrow')}</button>
    <button class="arch-turn" data-${prefix}="1" aria-label="下一${subject}">${archiveIcon('arrow')}</button>`;
  const titleMark = (label) => '<h2 class="chapter-name"><i></i><span>' + label + '</span><i></i></h2>';
  const archiveCaption = (id) => byPhotoId[id]?.[0] || '';
  // 只从当前公开列表中选取档案图片和切片，素材撤下后不再引用。
  const heroIds = [100, 133, 186];
  const archiveMilestones = [
    [134, '加入牛牛传媒', '在虎牙开启户外直播。'],
    [121, '电饭煲', '鲤鱼炫的专属粉丝牌。'],
    [157, '蓝色鱼塘上线', '鲤鱼炫个人站正式上线。'],
  ];
  const archiveHighlights = [
    [550, '满月纪念 · One Month, Not One Last Kiss'],
    [695, '下雪天'],
    [697, '看水友们做的网站'],
    [711, '满月直播，写给粉丝们的信'],
    [699, '下播前的每日一亲'],
    [660, '这个冬天'],
  ];
  function archiveReel(clip, title) {
    if (!clip || !allowedUrl(clip.url) || !allowedUrl(clip.cover_url)) return '';
    let url = clip.url;
    if (clip.platform === 'douyin') {
      const videoId = url.match(/[?&]modal_id=(\d+)(?:&|$)/)?.[1];
      if (videoId) url = 'https://www.douyin.com/video/' + videoId;
    }
    const duration = clip.duration || ({ douyin: '抖音', bilibili: '哔哩哔哩' }[clip.platform] || '');
    return `<a class="reel" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(clip.title)}">
        <div class="film"><img src="${esc(clip.cover_url)}" loading="lazy" alt="">
          <span>${archiveIcon('play')}</span><small>${esc(duration)}</small>
        </div><h3>${esc(title)}</h3><p>@${esc(clip.author_nick || '水友分享')}</p></a>`;
  }

  function archiveDictionary(d, modules) {
    // 保留公共模块的词条、署名和认证标记，筛选和展开仍由本站局部更新。
    const template = document.createElement('template');
    template.innerHTML = modules.renderArchivePage(d, { ...ui, memeQ: '', memeCat: 'all' });
    const search = template.content.querySelector('#smMemeSearch');
    const section = search.closest('.sm-sec');
    search.placeholder = '搜索梗或解释';
    search.setAttribute('aria-label', search.placeholder);
    search.setAttribute('value', ui.memeQ);
    search.insertAdjacentHTML('beforebegin', `<span class="search-icon">${archiveIcon('find')}</span>`);
    section.querySelector('.sm-sec-head')?.remove();
    section.querySelector('.sm-empty a')?.remove();
    return section.outerHTML;
  }

  function renderArchive(d, modules) {
    if (!state.realLoaded) return '<p class="arch-loading" role="status">正在翻开鱼塘档案…</p>';
    const photos = new Map(d.wallpapers.map((photo) => [Number(photo.id), photo]));
    const src = (id) => {
      const photo = photos.get(id);
      return esc([photo?.preview_url, photo?.image_url].find(allowedUrl) || '');
    };
    const covers = heroIds.filter((id) => src(id));
    const portraits = covers
      .map(
        (id, i) =>
          `<img data-cover="${id}" ${i ? 'loading="lazy"' : 'class="show" fetchpriority="high"'} src="${src(id)}" alt="${esc(archiveCaption(id))}">`,
      )
      .join('');
    const coverControl = covers.length
      ? `<div class="cover-control">
        <button class="cover-title" data-enlarge="${covers[0]}">${archiveIcon('focus')}<span>${esc(archiveCaption(covers[0]))}</span></button>
        ${covers.length > 1 ? `<div class="cover-count"><span>01</span><i></i>${String(covers.length).padStart(2, '0')}</div>${turns('portrait', '张写真')}` : ''}
      </div>`
      : '';
    const memories = archiveMilestones
      .map(([id, title, desc], i) => {
        const image = src(id);
        const photo = image
          ? `<button data-enlarge="${id}" aria-label="放大写真 ${esc(archiveCaption(id) || title)}">
          <img loading="lazy" src="${image}" alt="${esc(archiveCaption(id) || title)}">${archiveIcon('focus')}
        </button>`
          : '';
        return `<article class="memory"><div class="mem-photo">${photo}</div><div class="mem-dot"><b></b></div>
          <div class="mem-text"><div class="mem-index"><i>0${i + 1}</i><span></span></div>
          <h3>${esc(title)}</h3><p>${esc(desc)}</p></div></article>`;
      })
      .join('');
    const clips = new Map(d.clips.map((clip) => [Number(clip.id), clip]));
    const reels = archiveHighlights.map(([id, title]) => archiveReel(clips.get(id), title)).join('');
    const chapters = [
      ['storyIntro', '关于她'],
      ['journey', '一路走来'],
      ['moments', '名场面'],
      ['lexicon', '梗百科'],
    ];
    const nav = chapters
      .map(([id, label]) => `<button type="button" data-jump="${id}">${label}</button>`)
      .join('');
    const lights = Array.from(
      { length: 21 },
      (_, i) =>
        `<i style="--x:${(i * 37 + 16) % 99}%;--y:${(i * 29 + 3) % 95}%;--t:${(i % 5) + 6}s;--wait:${-i * 0.91}s"></i>`,
    ).join('');
    return `<div class="story-page">
        <section class="chapter hero" id="storyIntro" aria-label="关于她">
          <div class="portrait-layer">${portraits}</div>
          <div class="glimmer" aria-hidden="true">${lights}</div>
          <div class="arch-limit hero-inner">
            <div class="identity">
              <h2 class="hero-name" aria-label="鲤鱼炫">${document.querySelector('.brandline .autograph').outerHTML}</h2>
              <div class="roman" lang="en">Li Yuxuan<span></span></div>
              <div class="story-meta"><span>${archiveIcon('live')}虎牙 ${esc(d.star.room_id)}</span>
                <span>${archiveIcon('time')}${esc(d.star.schedule_text || '晚间不定期开播')}</span></div>
              <div class="story-act"><a href="https://www.huya.com/25294100" target="_blank" rel="noopener noreferrer">去直播间 ${archiveIcon('outward')}</a></div>
            </div>${coverControl}
          </div>
          <svg class="tide" viewBox="0 0 1400 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M-30 45C230 109 423 14 735 58S1160 57 1450 21"/><path d="M-10 49Q198 92 421 52T854 62T1410 28"/><path d="M-10 55Q220 83 521 42T1010 55T1410 48"/>
          </svg>
        </section>
        <nav class="chapter-nav" aria-label="档案章节">${nav}</nav>
        <section class="chapter arch-limit" id="journey">${titleMark('一路走来')}
          <div class="timeline"><div class="river"><div></div></div>${memories}</div>
        </section>
        <section class="chapter arch-limit" id="moments">${titleMark('名场面')}
          ${reels ? `<div class="reels">${reels}</div>` : ''}
          <div class="reel-foot">
            ${reels ? `<div class="reel-bar"><i></i></div>${turns('reel', '组切片')}` : ''}
            <a href="#/clips">全部切片 ${archiveIcon('arrow')}</a>
          </div>
        </section>
        <section class="chapter arch-limit" id="lexicon">
          <div class="lexicon-heading">
            ${titleMark('梗百科')}
            <a id="memeSubmit" href="${submitUrl('meme')}"><span aria-hidden="true">+</span>补充新梗</a>
          </div>
          ${archiveDictionary(d, modules)}
          <div class="story-end"><button data-jump="storyIntro" title="回到开头" aria-label="回到开头">${archiveIcon('arrow')}</button></div>
        </section>
      </div>`;
  }
  let archiveController;
  function bindArchive(d) {
    const root = view.querySelector('.story-page');
    if (!root) return;
    archiveController = new AbortController();
    const opts = { signal: archiveController.signal };
    const pageBar = detail.querySelector('.pageBar');
    const nav = root.querySelector('.chapter-nav'),
      sections = [...root.querySelectorAll('.chapter')],
      pictures = [...root.querySelectorAll('[data-cover]')];
    let current = 0,
      frame,
      selected,
      begin;
    const snap = root.querySelector('.reels'),
      bar = root.querySelector('.reel-bar i');
    const behavior = () => (reduced.matches ? 'instant' : 'smooth');

    const coverLabel = root.querySelector('.cover-title');
    function advance(by) {
      if (pictures.length < 2) return;
      pictures[current].classList.remove('show');
      current = (current + by + pictures.length) % pictures.length;
      const img = pictures[current];
      img.loading = 'eager';
      img.classList.add('show');
      coverLabel.dataset.enlarge = img.dataset.cover;
      coverLabel.querySelector('span').textContent = img.alt;
      root.querySelector('.cover-count span').textContent = String(current + 1).padStart(2, '0');
    }
    root.addEventListener(
      'click',
      (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.jump) {
          const y =
            b.dataset.jump === 'storyIntro'
              ? 0
              : document.getElementById(b.dataset.jump).getBoundingClientRect().top +
                scrollY -
                nav.offsetHeight -
                pageBar.offsetHeight +
                5;
          window.scrollTo({ top: y, behavior: behavior() });
        } else if (b.dataset.portrait) advance(+b.dataset.portrait);
        else if (b.dataset.enlarge) {
          const x = d.wallpapers.find((w) => Number(w.id) === +b.dataset.enlarge);
          if (x)
            openLightbox({
              ...x,
              image_url: allowedUrl(x.image_url) ? x.image_url : x.preview_url,
              title: archiveCaption(x.id) || x.title,
            });
        } else if (b.dataset.reel) {
          if (snap.children.length < 2) return;
          const step = snap.children[1].offsetLeft - snap.children[0].offsetLeft;
          snap.scrollBy({
            left: Math.max(1, Math.round(snap.clientWidth / step)) * step * Number(b.dataset.reel),
            behavior: behavior(),
          });
        }
      },
      opts,
    );
    const hero = root.querySelector('.hero');
    hero.addEventListener(
      'pointerdown',
      (e) => {
        if (!e.isPrimary || e.button !== 0 || e.target.closest('a,button')) return;
        begin = [e.clientX, e.clientY];
        hero.setPointerCapture(e.pointerId);
      },
      opts,
    );
    hero.addEventListener(
      'pointerup',
      (e) => {
        if (!begin || !e.isPrimary) return;
        const dx = e.clientX - begin[0],
          dy = e.clientY - begin[1];
        begin = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) advance(dx < 0 ? 1 : -1);
      },
      opts,
    );
    hero.addEventListener('pointercancel', () => (begin = null), opts);
    function updateFilm() {
      if (!bar) return;
      const limit = snap.scrollWidth - snap.clientWidth;
      bar.parentElement.hidden = limit <= 1;
      for (const b of root.querySelectorAll('[data-reel]')) b.hidden = limit <= 1;
      root.querySelector('[data-reel="-1"]').disabled = snap.scrollLeft < 2;
      root.querySelector('[data-reel="1"]').disabled = snap.scrollLeft >= limit - 2;
      bar.style.width = (100 * (snap.clientWidth + snap.scrollLeft)) / snap.scrollWidth + '%';
    }
    snap?.addEventListener('scroll', updateFilm, opts);
    const river = root.querySelector('.river');
    function check() {
      frame = 0;
      if (!root.isConnected) return;
      const line = Math.max(
        nav.offsetHeight + pageBar.offsetHeight + 1,
        Math.min(innerHeight * 0.47, 340),
      );
      let index = 0;
      sections.forEach((s, i) => {
        if (s.getBoundingClientRect().top < line) index = i;
      });
      if (scrollY + innerHeight >= document.documentElement.scrollHeight - 15) index = sections.length - 1;
      if (selected !== index) {
        [...nav.children].forEach((el, i) => el.setAttribute('aria-current', String(i === index)));
        selected = index;
      }
      const r = river.getBoundingClientRect();
      river.firstElementChild.style.transform =
        'scaleY(' + Math.max(0, Math.min(1, (innerHeight * 0.64 - r.top) / r.height)) + ')';
      for (const m of root.querySelectorAll('.memory:not(.arrived)'))
        if (m.getBoundingClientRect().top < innerHeight * 0.91) m.classList.add('arrived');
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', schedule, { ...opts, passive: true });
    window.addEventListener(
      'resize',
      () => {
        schedule();
        updateFilm();
      },
      opts,
    );
    opts.signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
    check();
    updateFilm();
  }

  function syncChoices(selector, key, value) {
    for (const button of view.querySelectorAll(selector)) {
      const selected = button.dataset[key] === value;
      button.classList.toggle('is-on', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
  }

  function setMemeOpen(row, open) {
    row.classList.toggle('is-open', open);
    row.querySelector('.sm-acc-head').setAttribute('aria-expanded', String(open));
    row.querySelector('.ly-meme-panel').inert = !open;
  }

  function prepareDictionary() {
    const list = view.querySelector('.sm-acc-list');
    if (!list) return;
    const empty = document.createElement('div');
    empty.className = 'sm-empty';
    empty.innerHTML = '<h3>暂无匹配的梗词条</h3><p>试试其他关键词或分类。</p>';
    list.after(empty);
    for (const row of list.children) {
      const body = row.querySelector('.sm-acc-body');
      const panel = document.createElement('div');
      panel.id = 'lyMeme-' + row.dataset.smAcc;
      panel.className = 'ly-meme-panel';
      body.before(panel);
      const clip = document.createElement('div');
      clip.append(body);
      panel.append(clip);
      row.querySelector('.sm-acc-head').setAttribute('aria-controls', panel.id);
    }
    filterDictionary();
  }

  function filterDictionary() {
    cancelAnimationFrame(memeFrame);
    syncChoices('[data-sm-mcat]', 'smMcat', ui.memeCat);
    byId('memeSubmit').href = submitUrl('meme', ui.memeCat === 'all' ? null : ui.memeCat);
    const list = view.querySelector('.sm-acc-list');
    if (!list) return;
    list.classList.remove('ly-toggling');
    const query = ui.memeQ.trim().toLowerCase();
    const records = new Map(state.data.memes.map(m => [String(m.id), m]));
    let count = 0;
    for (const row of list.children) {
      const m = records.get(row.dataset.smAcc);
      row.hidden = !m || (ui.memeCat !== 'all' && m.category !== ui.memeCat) ||
        ![m.term, m.meaning, m.example].join(' ').toLowerCase().includes(query);
      if (row.hidden) {
        if (row.classList.contains('is-open')) setMemeOpen(row, false);
        continue;
      }
      row.querySelector('.sm-acc-no').textContent = 'NO.' + String(++count).padStart(2, '0');
      setMemeOpen(row, ui.openMemeId ? Number(m.id) === ui.openMemeId : count === 1);
    }
    list.hidden = !count;
    list.nextElementSibling.hidden = !!count;
  }

  let memeFrame;
  function toggleMeme(button) {
    const row = button.closest('.sm-acc-item');
    const open = !row.classList.contains('is-open');
    ui.openMemeId = open ? Number(row.dataset.smAcc) : -1;
    // 上方的词条逐渐收起时，只补偿版面高度差，保留用户主动滚动的距离。
    cancelAnimationFrame(memeFrame);
    row.parentElement.classList.add('ly-toggling');
    let top = button.getBoundingClientRect().top;
    let scroll = window.scrollY;
    for (const other of view.querySelectorAll('.sm-acc-item.is-open')) {
      if (other !== row) setMemeOpen(other, false);
    }
    setMemeOpen(row, open);
    const until = performance.now() + (reduced.matches ? 0 : 300);
    function anchor() {
      if (!button.isConnected || row.hidden) return;
      top -= window.scrollY - scroll;
      const shift = button.getBoundingClientRect().top - top;
      if (Math.abs(shift) > 0.5) window.scrollBy({ top: shift, behavior: 'instant' });
      scroll = window.scrollY;
      if (performance.now() < until) memeFrame = requestAnimationFrame(anchor);
    }
    anchor();
  }

  function searchMemes(input) {
    if (ui.memeQ === input.value) return;
    ui.memeQ = input.value;
    filterDictionary();
  }

  // 这三份二创在接口中归为壁纸。按文件名识别，兼容相对路径和预览域名。
  var fanartFiles = new Set([
    'mxu5p1g3-934daa1d62d0.jpg',
    'mxtt0fo9-04fea0d04c2c.jpg',
    'mxtfm05y-2b9002d5dd2f.jpg'
  ]);

  // 旧投稿的方向可能是接口默认值。新投稿有对应的分类标签，优先尊重投稿人的选择。
  var photoDirections = new Map();
  var galleryFrame = 0;
  function checkPhotoDirections(photos) {
    photos.forEach(function (photo) {
      var url = photo.image_url;
      if (photoDirections.has(url)) return;
      if (['desktop', 'mobile'].includes(photo.aspect) && photo.tags === galleryLabels[photo.aspect]) {
        photoDirections.set(url, photo.aspect);
        return;
      }
      photoDirections.set(url, null);
      var img = new Image();
      function finish(direction) {
        photoDirections.set(url, direction);
        if (galleryFrame || state.route !== 'gallery') return;
        galleryFrame = requestAnimationFrame(function () {
          galleryFrame = 0;
          if (state.route === 'gallery') updateMedia(true);
        });
      }
      img.onload = function () { finish(img.naturalHeight > img.naturalWidth ? 'mobile' : 'desktop'); };
      img.onerror = function () { finish(photo.aspect === 'mobile' ? 'mobile' : 'desktop'); };
      img.src = photo.thumb_url || photo.preview_url || url;
    });
  }

  // Keep only the depth of each list, so browser Back can restore its scroll
  // position without retaining detached cards or observers.
  const mediaDepth = new Map();
  let mediaObserver;
  function stopMedia() {
    mediaObserver?.disconnect();
    mediaObserver = null;
  }

  function labelLocalClips(root) {
    root.querySelectorAll('[data-sm-cplat="local"], .sm-clip-badge').forEach(el => {
      if (el.textContent === '站内直放') el.textContent = '站内播放';
    });
  }

  function mediaPage(template, key, items, renderCards) {
    const gallery = key.startsWith('gallery:');
    const size = innerWidth <= 700 ? 12 : gallery ? 16 : 18;
    const limit = scrollY || positions.get('#/' + state.route) ? mediaDepth.get(key) || size : size;
    let shown = Math.min(size, items.length);
    template.innerHTML = renderCards(items.slice(0, shown));
    if (gallery) prepareGallery(template.content, items.slice(0, shown));
    else labelLocalClips(template.content);
    if (shown === items.length) return;

    const selector = gallery ? '.sm-gal-masonry' : '.sm-bili-grid';
    // Independent column groups keep earlier photos in place on append.
    // Clips share a single grid, with the scroll marker outside that grid.
    const grid = template.content.querySelector(selector);
    const batches = document.createElement('div');
    grid.replaceWith(batches);
    batches.append(grid);
    function append(container) {
      const next = items.slice(shown, shown + size);
      const part = document.createElement('template');
      part.innerHTML = renderCards(next);
      const cards = part.content.querySelector(selector);
      if (gallery) {
        prepareGallery(cards, next);
        container.append(cards);
      } else {
        labelLocalClips(cards);
        cards.firstElementChild?.classList.remove('is-featured');
        container.firstElementChild.append(...cards.children);
      }
      shown += next.length;
      mediaDepth.set(key, shown);
    }
    while (shown < limit && shown < items.length) append(batches);
    if (shown === items.length) return;
    batches.dataset.moreMedia = '';
    template.mount = function () {
      const container = view.querySelector('[data-more-media]');
      const marker = document.createElement('div');
      marker.style.height = '1px';
      marker.setAttribute('aria-hidden', 'true');
      container.append(marker);
      const observer = new IntersectionObserver(entries => {
        if (observer !== mediaObserver || !marker.isConnected || !entries.some(entry => entry.isIntersecting)) return;
        observer.unobserve(marker);
        marker.remove();
        append(container);
        if (shown < items.length) {
          container.append(marker);
          observer.observe(marker);
        } else stopMedia();
      }, { rootMargin: '480px 0px' });
      mediaObserver = observer;
      observer.observe(marker);
    };
  }

  // 公共切片页自带独立表情包区，本站统一使用图库的展品卡片。
  function mediaTemplate(route, d, modules) {
    var template = document.createElement('template');
    if (route === 'clips') {
      const clips = ui.clipPlat === 'all' ? d.clips : d.clips.filter(c => c.platform === ui.clipPlat);
      mediaPage(template, 'clips:' + ui.clipPlat, clips,
        batch => modules.renderClipsPage({ ...d, clips: batch, stickers: [] }, ui));
      template.content.querySelector('#smStickersSec')?.remove();
      return template;
    }

    var groups = { desktop: [], mobile: [], fanart: d.fanart.slice(), stickers: d.stickers };
    var photos = [];
    d.wallpapers.forEach(function (item) {
      var filename = String(item.image_url || '').split(/[?#]/)[0].split('/').pop();
      if (fanartFiles.has(filename)) groups.fanart.push({ ...item, kind: 'fanart' });
      else photos.push(item);
    });
    checkPhotoDirections(photos);
    var loadingPhotos = false;
    photos.forEach(function (photo) {
      var direction = photoDirections.get(photo.image_url);
      if (direction) groups[direction].push(photo);
      else loadingPhotos = true;
    });

    groups = { all: photos, ...groups };
    var activeTab = ui.galFilter || 'all';
    var onlyStickers = activeTab === 'stickers';
    // 只把选中分类传给公共组件，避免按接口的默认方向重复筛选。
    mediaPage(template, 'gallery:' + activeTab, groups[activeTab],
      batch => modules.renderGalleryPage({ ...d, wallpapers: batch, fanart: [] }, { ...ui, galFilter: 'all' }));
    var gallery = template.content;
    var filters = gallery.querySelector('.sm-lex-bar');
    gallery.querySelector('.sm-sec-h2').textContent = '写真、二创与表情包';
    var labels = {all:'全部写真',...galleryLabels};
    filters.replaceChildren();
    Object.keys(groups).forEach(function (key) {
      if (!groups[key].length && !loadingPhotos && key !== activeTab) return;
      var tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'sm-fpill' + (key === activeTab ? ' is-on' : '');
      tab.dataset.smGfilt = key;
      tab.setAttribute('aria-pressed', String(key === activeTab));
      var loading = loadingPhotos && (key === 'desktop' || key === 'mobile');
      tab.textContent = labels[key] + ' (' + (loading ? '…' : groups[key].length) + ')';
      filters.append(tab);
    });
    if (!groups[activeTab].length) {
      var empty = gallery.querySelector('.sm-empty');
      if (loadingPhotos && (activeTab === 'desktop' || activeTab === 'mobile')) {
        empty.textContent = '正在整理图库…';
      } else {
        empty.querySelector('h3').textContent = '还没有' + labels[activeTab];
        empty.querySelector('p').textContent = '欢迎投递第一张' + labels[activeTab] + '！';
      }
    }
    gallery.querySelectorAll('a[href="#/submit"]').forEach(function (link) {
      link.href = onlyStickers ? submitUrl('sticker') : submitUrl('gallery', activeTab==='all'?'desktop':activeTab);
      link.textContent = '+ 投递' + labels[activeTab];
    });
    return template;
  }

  function prepareGallery(root, items) {
    const photos = new Map(items.map(p => [String(p.id), p]));
    for (const img of root.querySelectorAll('[data-sm-lb]')) {
      img.setAttribute('role', 'button');
      img.tabIndex = 0;
      const photo = photos.get(img.dataset.smLb);
      if (!photo) continue;
      // Reserve space before insertion. The intrinsic ratio takes over on load.
      const estimate = photo.aspect === 'mobile' ? '3 / 4' : photo.aspect === 'desktop' ? '16 / 9' : '1';
      img.style.aspectRatio = 'auto ' + (photo.ratio || estimate);
    }
    if (ui.galFilter !== 'stickers') return;
    root.querySelectorAll('[data-sm-dl]').forEach(function (save) {
      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'sm-gal-dl';
      copy.dataset.smCopy = save.getAttribute('href');
      copy.textContent = '复制';
      save.firstChild.textContent = '保存';
      save.before(copy);
    });
  }

  function revealResults(element) {
    if (!reduced.matches) element.animate([{ opacity: 0.72 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
  }

  // 复用公共卡片模板，仅将新结果放进当前栏目。保留筛选栏及其键盘焦点。
  function updateMedia(countsOnly = false) {
    const route = state.route;
    const gallery = route === 'gallery';
    const template = mediaTemplate(route, state.data, window.NiuniuStarModules);
    const filters = view.querySelector('.sm-lex-bar');
    const incoming = template.content.querySelector('.sm-lex-bar');
    const results = incoming.nextElementSibling;
    if (gallery) {
      const action = byId('pageAction');
      action.href = template.content.querySelector('.sm-sec-head a').getAttribute('href');
      action.textContent = ui.galFilter === 'stickers' ? '投表情包' : '投稿美图';
      const buttons = new Map(Array.from(incoming.children, b => [b.dataset.smGfilt, b]));
      for (const button of filters.children) {
        const next = buttons.get(button.dataset.smGfilt);
        button.hidden = !next;
        if (next && button.textContent !== next.textContent) button.textContent = next.textContent;
        buttons.delete(button.dataset.smGfilt);
      }
      filters.append(...buttons.values());
      syncChoices('[data-sm-gfilt]', 'smGfilt', ui.galFilter || 'all');
      if (countsOnly) {
        if (!['desktop', 'mobile'].includes(ui.galFilter)) return;
        const before = filters.nextElementSibling;
        const ids = grid => Array.from(grid.querySelectorAll('[data-sm-lb]'), img => img.dataset.smLb).join(',');
        if (ids(before) === ids(results) && before.textContent === results.textContent) return;
      }
    } else {
      syncChoices('[data-sm-cplat]', 'smCplat', ui.clipPlat);
    }
    stopMedia();
    filters.nextElementSibling.replaceWith(results);
    template.mount?.();
    revealResults(results);
  }

  function submitUrl(kind, selection) {
    var params = new URLSearchParams({ kind: kind });
    if (selection != null) params.set(kind === 'meme' ? 'category' : 'tab', selection);
    return '#/submit?' + params;
  }

  function populateMemeCategories(form, memes) {
    var select = form.querySelector('select');
    var custom = form.querySelector('.ly-new-category');
    var categories = new Set(memes.map(function (m) { return m.category; }).filter(Boolean));
    select.replaceChildren();
    categories.forEach(function (name) { select.add(new Option(name, name)); });
    select.add(new Option('自定义分类', ''));
    if (custom.value || ui.submitCategory === '' || categories.has(ui.submitCategory)) {
      select.value = custom.value ? '' : ui.submitCategory;
    }
    select.dispatchEvent(new Event('change'));
  }

  function bindMemeForm(form, memes) {
    var custom = form.elements.category;
    var select = document.createElement('select');
    select.className = 'sm-sel';
    custom.before(select);
    custom.value = custom.defaultValue = '';
    custom.placeholder = '填写新分类，最多 20 个字';
    custom.setAttribute('aria-label', '自定义分类名称');
    custom.classList.add('ly-new-category');
    select.addEventListener('change', function () {
      var isCustom = !select.value;
      select.name = isCustom ? '' : 'category';
      custom.name = isCustom ? 'category' : '';
      custom.hidden = custom.disabled = !isCustom;
      custom.required = isCustom;
      if (state.realLoaded && form.isConnected) {
        ui.submitCategory = select.value;
        history.replaceState(history.state, '', submitUrl('meme', select.value));
      }
    });
    custom.addEventListener('input', function () {
      var name = custom.value.trim();
      custom.setCustomValidity(!name ? '请填写分类名称' : name === 'all' || name === '全部' ? '请使用具体的分类名称' : '');
    });
    populateMemeCategories(form, memes);
  }

  function bindGalleryForm(form) {
    var select = form.elements.kind;
    var sticker = ui.submitKind === 'sticker';
    form.elements.title.placeholder = sticker ? '给这张表情包起个名字' : '给这幅作品起个名字';
    if (sticker) {
      select.replaceChildren(new Option(galleryLabels.stickers, 'sticker', true, true));
      select.disabled = true;
      // 禁用的选择框不会进入 FormData，显式保留接口需要的作品类型。
      form.addEventListener('formdata', function (event) {
        event.formData.set('kind', 'sticker');
      });
      return;
    }
    var file = form.elements.file;
    var hint = document.createElement('small');
    hint.className = 'ly-submit-hint';
    hint.setAttribute('role', 'status');
    select.after(hint);
    select.replaceChildren();
    ['desktop', 'mobile', 'fanart'].forEach(function (tab) {
      select.add(new Option(galleryLabels[tab], tab));
    });
    select.value = ui.submitTab;
    function isPhoto() { return ['desktop', 'mobile'].includes(select.value); }
    function sync() {
      if (!form.isConnected) return;
      ui.submitTab = select.value;
      hint.textContent = isPhoto() ? '选择图片后自动识别横竖屏，也可以手动调整。' : '';
      history.replaceState(history.state, '', submitUrl('gallery', select.value));
    }
    var detection = 0;
    form.addEventListener('reset', () => { detection++; });
    select.addEventListener('change', function () {
      detection++;
      file.setCustomValidity('');
      sync();
    });
    file.addEventListener('change', async function () {
      var id = ++detection;
      var image = file.files[0];
      file.setCustomValidity('');
      if (!isPhoto() || !image || image.size > 8 * 1024 * 1024) return;
      var bitmap;
      try {
        file.setCustomValidity('正在识别图片方向，请稍候');
        bitmap = await createImageBitmap(image);
        if (id !== detection) return;
        select.value = bitmap.height > bitmap.width ? 'mobile' : 'desktop';
        sync();
        hint.textContent = '已识别为' + galleryLabels[select.value] + '，可手动调整。';
      } catch {
        if (id === detection) hint.textContent = '无法识别图片方向，请手动选择类别。';
      } finally {
        if (bitmap) bitmap.close();
        if (id === detection) file.setCustomValidity('');
      }
    });
    // 横屏和竖屏共用 wallpaper 类型，方向单独提交。
    form.addEventListener('formdata', function (event) {
      if (!isPhoto()) return;
      event.formData.set('kind', 'wallpaper');
      event.formData.set('aspect', select.value);
      event.formData.set('tags', galleryLabels[select.value]);
    });
    sync();
  }

  function bindClipForm(form) {
    var url = form.elements.url;
    var hint = document.createElement('small');
    hint.className = 'ly-submit-hint';
    hint.setAttribute('role', 'status');
    url.after(hint);
    url.addEventListener('input', function () {
      var host = '';
      try { host = new URL(url.value).hostname; } catch { /* 输入中的地址可能不完整。 */ }
      var platform = /(^|\.)(bilibili\.com|b23\.tv)$/.test(host) ? 'B站'
        : /(^|\.)(douyin\.com|iesdouyin\.com)$/.test(host) ? '抖音'
        : /(^|\.)huya\.com$/.test(host) ? '虎牙'
        : /(^|\.)(xiaohongshu\.com|xhslink\.com)$/.test(host) ? '小红书' : '其他平台';
      hint.textContent = host ? '识别平台 · ' + platform : '';
    });
    url.parentElement.insertAdjacentHTML('afterend',
      '<div class="sm-field"><label>视频时长（选填）</label>' +
      '<input class="sm-inp" name="duration" maxlength="16" placeholder="例如 03:25 或 1:02:30" ' +
      'pattern="([0-9]+:)?[0-5]?[0-9]:[0-5][0-9]" title="请填写分:秒或时:分:秒"></div>');
  }

  function bindSubmission(d) {
    var form = view.querySelector('#smSubmitForm');
    // 公共投稿处理器在请求结束时还原默认文案，保留其发布中状态。
    const publish = form.querySelector('#smSubmitBtn');
    if (publish) {
      publish.textContent = '发布投稿';
      new MutationObserver(() => {
        if (!publish.disabled) publish.textContent = '发布投稿';
      }).observe(publish, { attributes: true, attributeFilter: ['disabled'] });
    }
    if (ui.submitKind === 'clip') form.elements.title.placeholder = '例如：鲤鱼炫满月纪念';
    if (ui.submitKind === 'meme') bindMemeForm(form, d.memes);
    else if (ui.submitKind === 'clip') bindClipForm(form);
    else bindGalleryForm(form);
    form.querySelectorAll('.sm-field').forEach(function (field, i) {
      var control = field.querySelector('input, select, textarea');
      control.id = 'lySubmitField' + i;
      field.querySelector('label').htmlFor = control.id;
    });
    // 公共模块提交成功后只重置已提交的表单，即使期间用户切走了标签。
    form.addEventListener('reset', () => {
      queueMicrotask(() => {
        for (const field of form.querySelectorAll('input')) field.setCustomValidity('');
        const hint = form.querySelector('.ly-submit-hint');
        if (hint) hint.textContent = '';
        form.querySelector('select')?.dispatchEvent(new Event('change'));
      });
    });
  }

  // 同一投稿页内保留原生表单，文件、校验状态与分类随各自的草稿一起切换。
  const submissionForms = new Map();
  function switchSubmission(kind) {
    const previous = byId('smSubmitForm');
    submissionForms.set(ui.submitKind, previous);
    ui.submitKind = kind;
    let form = submissionForms.get(kind);
    const saved = !!form;
    submissionForms.delete(kind);
    if (!form) {
      const template = document.createElement('template');
      template.innerHTML = window.NiuniuStarModules.renderSubmitPage(state.data, ui);
      form = template.content.querySelector('form');
    }
    previous.replaceWith(form);
    syncChoices('[data-sm-skind]', 'smSkind', kind);
    ui.submitTab = 'desktop';
    ui.submitCategory = null;
    history.replaceState(history.state, '', submitUrl(kind));
    if (!saved) bindSubmission(state.data);
    else if (kind === 'gallery') {
      ui.submitTab = form.elements.kind.value;
      history.replaceState(history.state, '', submitUrl(kind, ui.submitTab));
    } else if (kind === 'meme') {
      form.querySelector('select').dispatchEvent(new Event('change'));
    }
    revealResults(form);
  }

  let noticeRead = false;
  try {
    noticeRead = sessionStorage.getItem('ly-notice-read') === '1';
  } catch {}
  const wallDraft = {};
  const detail = document.getElementById('detail');
  const byId = id => document.getElementById(id);
  byId('detailAvatar').src = avatarUrl;
  function boxPause() {
    setPhotoTowPause('box', state.route !== 'home' || !!document.querySelector('dialog[open]'));
  }
  new MutationObserver(boxPause).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  for (const panel of document.querySelectorAll('.floatbox')) {
    panel.querySelector('.dismiss').onclick = () => panel.close();
    panel.addEventListener('click', e => {
      if (e.target === panel) {
        let r = panel.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
      }
    });
    panel.addEventListener('close', () => {
      document.querySelectorAll('#dock .chosen').forEach(x => x.classList.remove('chosen'));
    });
  }
  for (const b of document.querySelectorAll('[data-panel]'))
    b.onclick = () => {
      if (b.dataset.panel === 'companion' && window.LyCompanion) {
        window.LyCompanion.open();
        return;
      }
      b.classList.add('chosen');
      const panel = byId(b.dataset.panel === 'companion' ? 'song' : b.dataset.panel);
      if (panel.id === 'song') {
        ensureSongs();
        updateSongLink();
      }
      panel.showModal();
      panel.scrollTop = 0;
      if (panel.id === 'more') {
        if (window.LyCompanion) {
          const adminLink = byId('songManageLink');
          panel.querySelector('.tools').append(adminLink);
          updateSongLink();
        }
        noticeRead = true;
        try {
          sessionStorage.setItem('ly-notice-read', '1');
        } catch {}
        b.classList.remove('new');
      }
    };
  window.LyWeather?.bind(document.querySelector('#climate'));
  function updateLive(d) {
    byId('news').innerHTML = renderHomeNotices(d.star);
    const room = d.star?.live || {};
    const status = !state.realLoaded
      ? '连接中'
      : room.live_status === 'ON'
        ? '直播中'
        : room.live_status === 'REPLAY'
          ? '回放中'
          : '休息中';
    const metric = n => (Number.isFinite(n) ? n.toLocaleString('en-US') : '—');
    byId('liveWord').textContent = byId('liveText').textContent = status;
    byId('signal').dataset.mode = room.live_status;
    byId('chatNum').textContent = byId('detailChat').textContent = metric(room.chats);
    byId('fanNum').textContent = byId('detailFans').textContent = metric(room.fans);
    byId('broadcast').title = '直播现场 · 查看主播介绍与直播数据';
    document.querySelector('[data-panel=more]').classList.toggle('new', !!d.star.notices?.length && !noticeRead);
    byId('detailDuration').parentElement.hidden = room.live_status !== 'ON';
    byId('detailDuration').textContent = room.live_status === 'ON' ? fmtDur(room.live_seconds) : '—';
  }
  function render() {
    if (!state.data || !window.NiuniuStarModules || !view) return;
    const d = state.data,
      M = window.NiuniuStarModules;
    syncNav();
    updateLive(d);
    stopMedia();
    archiveController?.abort();
    archiveController = null;
    if (state.route !== 'submit') submissionForms.clear();
    // Mount the same companion across home data refreshes. Keep the old wall
    // available as a fallback if the optional scene script fails to load.
    window.LyCompanion?.render(state.route, d);
    if (state.route === 'wall' && window.LyCompanion) {
      if (photoTowHost || photoTowReadyHandler) stopReflectionCarousel();
      view.replaceChildren();
      detail.hidden = true;
      document.body.classList.remove('readingPage');
      window.LyPondScene?.setMode('wall');
      boxPause();
      return;
    }
    if (state.route === 'home') {
      detail.hidden = true;
      document.body.classList.remove('readingPage');
      byId('lake').inert = byId('dock').inert = byId('lyTopbar').inert = false;
      document.title = '鲤鱼炫 · 蓝色鱼塘';
      boxPause();
      view.replaceChildren();
      window.LyPondScene?.setMode('home');
      if (!photoTowHost && !photoTowReadyHandler && state.realLoaded) startReflectionCarousel(d);
      return;
    }
    if (byId('more').open) byId('more').close();
    if (photoTowHost || photoTowReadyHandler) stopReflectionCarousel();
    let media, html = '';
    if (state.route === 'song-admin') {
      ensureSongs();
      html = renderSongAdmin();
    }
    else if (state.route === 'wall') html = renderWall(d);
    else if (state.route === 'archive') html = renderInner('archive', renderArchive(d, M));
    else if (state.route === 'clips' || state.route === 'gallery') {
      media = mediaTemplate(state.route, d, M);
      html = renderInner(state.route, media.innerHTML);
    }
    else if (state.route === 'submit') html = renderInner('submit', M.renderSubmitPage(d, ui));
    view.innerHTML = html;

    if (state.route === 'submit') {
      bindSubmission(d);
      const tabs = { clip: '视频切片', gallery: '美图与二创', meme: '直播间新梗', sticker: '表情包' };
      view.querySelectorAll('[data-sm-skind]').forEach(e => (e.textContent = tabs[e.dataset.smSkind]));
      syncChoices('[data-sm-skind]', 'smSkind', ui.submitKind);
    }
    media?.mount?.();
    if (state.route === 'clips') syncChoices('[data-sm-cplat]', 'smCplat', ui.clipPlat);
    if (state.route === 'archive') syncMemeActions();
    if (state.route === 'wall') updateBottles(ui.wallPage);

    const names = {
      archive: '鱼塘档案',
      gallery: '倒影图库',
      wall: '漂流瓶',
      clips: '水下切片',
      submit: '水友投稿',
      'song-admin': '每日一曲管理',
    };
    const route = state.route,
      title = names[route],
      action = byId('pageAction'),
      back = byId('returnLake');
    const changed = detail.hidden || detail.dataset.section !== route;
    if (changed) {
      document.body.classList.add('readingPage');
      byId('lake').inert = byId('dock').inert = byId('lyTopbar').inert = true;
      detail.hidden = false;
      detail.dataset.section = route;
      window.LyPondScene?.setMode(route === 'wall' ? 'wall' : 'ambient');
      boxPause();
    }
    document.title = title + ' · 鲤鱼炫';
    byId('pageTitle').textContent = title;
    back.href = history.state?.from?.startsWith('#/') ? history.state.from : '#/home';
    back.lastElementChild.textContent =
      route === 'submit' && history.state?.from && !history.state.from.startsWith('#/home') ? '返回上页' : '返回鱼塘';
    view.querySelector('.ly-page-head')?.remove();
    action.hidden = false;
    if (route === 'archive') {
      action.hidden = true;
      prepareDictionary();
      bindArchive(d);
    } else if (route === 'gallery' || route === 'clips') {
      const link = view.querySelector('.sm-sec-head a[href^="#/submit"]');
      action.href = link?.getAttribute('href') || '#/submit';
      action.textContent = { gallery: '投稿美图', clips: '投稿切片' }[route];
      if (route === 'gallery' && ui.galFilter === 'stickers') action.textContent = '投表情包';
      link?.remove();
      view.querySelector('.sm-sec-head')?.remove();
    } else if (route === 'wall') {
      action.textContent = '写漂流瓶';
      action.href = '#write';
      view.querySelector('.ly-card-kicker').textContent = '写一只漂流瓶';
      const note = view.querySelector('#smWallForm');
      note.addEventListener('reset', () => {
        for (const k of Object.keys(wallDraft)) delete wallDraft[k];
      });
      for (const field of note.querySelectorAll('input,textarea')) {
        field.value = wallDraft[field.name] || '';
        field.addEventListener('input', () => (wallDraft[field.name] = field.value));
      }
    } else {
      action.hidden = true;
      view.querySelector('.sm-sec-head')?.remove();
    }
    if (changed) byId('pageTitle').focus({ preventScroll: true });
  }

  function updateBottles(page) {
    ui.wallPage = page;
    ui.selectedNoteId = 0;
    const { notes, bottles, totalPages } = bottlePage(state.data);
    const pond = view.querySelector('.ly-wall-pond');
    pond.querySelector('.ly-wall-water-label').textContent = notes.length + ' 只漂流瓶 · 点开查看留言';
    pond.querySelector('.ly-bottles').innerHTML = bottles;
    byId('lyWallDetail').innerHTML = noteDetail(null);
    pond.querySelector('.ly-wall-pager').hidden = totalPages === 1;
    pond.querySelector('.ly-wall-pond-hint').hidden = totalPages > 1;
    pond.querySelector('.ly-pager-info').textContent = (ui.wallPage + 1) + ' / ' + totalPages + ' 池';
    pond.querySelector('[data-wall-prev]').disabled = !ui.wallPage;
    pond.querySelector('[data-wall-next]').disabled = ui.wallPage >= totalPages - 1;
  }

  function handleWallClick(button) {
    if (button.hasAttribute('data-ly-empty-bottle')) {
      view.querySelector('[name="nick"]').focus();
    } else if (button.hasAttribute('data-ly-bottle')) {
      const id = Number(button.dataset.lyBottle);
      if (ui.selectedNoteId === id) return;
      ui.selectedNoteId = id;
      for (const other of view.querySelectorAll('[data-ly-bottle]')) {
        other.classList.toggle('is-selected', other === button);
      }
      const panel = byId('lyWallDetail');
      panel.innerHTML = noteDetail(state.data.notes.find(n => Number(n.id) === id));
      revealResults(panel);
      if (innerWidth <= 960) panel.scrollIntoView({behavior: reduced.matches ? 'instant' : 'smooth', block: 'nearest'});
    } else {
      const count = Math.ceil(state.data.notes.length / BOTTLES_PER_PAGE);
      if (count < 2) return;
      const step = button.hasAttribute('data-wall-rand') ? 1 + Math.floor(Math.random() * (count - 1))
        : button.hasAttribute('data-wall-prev') ? -1 : 1;
      updateBottles((ui.wallPage + step + count) % count);
    }
  }

  function refreshStarData() {
    return fetch('/api/cosmos/star/' + encodeURIComponent(SLUG), { cache: 'no-store' })
      .then(function (r) {
        return r.json();
      })
      .then(function (fresh) {
        if (fresh && fresh.star) {
          var firstLoad = !state.realLoaded;
          state.realLoaded = true;
          const updated = normalizeData(fresh);
          const galleryKey = data => JSON.stringify(reflectionPhotos(data).map(p => [p.id, p.image_url, p.tags]));
          const galleryChanged = !firstLoad && state.route === 'home' && galleryKey(state.data) !== galleryKey(updated);
          state.data = updated;
          updateLive(state.data);

          // 接口返回时只补齐分类，保留用户已填写的内容和已选择的文件。
          if (state.route === 'submit') {
            if (firstLoad) {
              const meme = ui.submitKind === 'meme' ? byId('smSubmitForm') : submissionForms.get('meme');
              if (meme) populateMemeCategories(meme, state.data.memes);
            }
          } else if (firstLoad) render();
          else if (state.route === 'home' && (galleryChanged || (!photoTowHost && !photoTowReadyHandler)))
            startReflectionCarousel(state.data);
        }
        if (!state.realLoaded) throw new Error('Missing profile');
        return state.data;
      })
      .catch(function () {
        if (!state.realLoaded) {
          const loading = view.querySelector('.arch-loading');
          if (loading) loading.textContent = '暂时无法读取档案，稍后自动重试';
          galleryMessage('暂时无法读取写真，稍后自动重试');
          byId('liveWord').textContent = byId('liveText').textContent = '暂无数据';
        }
        return state.data;
      });
  }
  function openLightbox(item) {
    if (!lightboxDialog || !item || !allowedUrl(item.image_url)) return;
    setPhotoTowPause('dialog', true);
    lbTitle.textContent = item.title || '倒影原图';
    lbBody.innerHTML =
      '<img src="' +
      esc(item.image_url) +
      '" alt="' +
      esc(item.title) +
      '"><div style="margin-top:14px"><a class="ly-btn ly-btn-primary" href="' +
      esc(item.image_url) +
      '" download>下载原图</a></div>';
    lightboxDialog.showModal();
  }

  function bindDockEffects() {
    const dock = byId('dock');
    const items = [...dock.querySelectorAll(':scope > [data-route], :scope > [data-panel]')];
    const order = ['wall', 'clips', 'more', 'archive', 'gallery', 'companion']
      .map((name) => items.find((item) => (item.dataset.route || item.dataset.panel) === name))
      .filter(Boolean);
    let active,
      cleanup,
      timer,
      index = 0;

    function spark(item) {
      if (
        reduced.matches ||
        document.hidden ||
        dock.inert ||
        document.querySelector('dialog[open]') ||
        document.body.classList.contains('ly-opening') ||
        active === item
      )
        return;
      clearTimeout(cleanup);
      active?.classList.remove('glint');
      item.classList.add('glint');
      active = item;
      cleanup = setTimeout(() => {
        item.classList.remove('glint');
        active = null;
      }, 1520);
    }

    for (const item of items) {
      const icon = item.querySelector('i');
      for (const name of ['water-seat', 'highlight']) {
        const part = document.createElement('span');
        part.className = name;
        part.setAttribute('aria-hidden', 'true');
        icon.append(part);
      }
      item.addEventListener('pointerenter', () => spark(item));
      item.addEventListener('pointerdown', () => spark(item), { passive: true });
    }

    // 随机错开静置提示，离开池面、隐藏页面或减少动画时停止调度。
    function schedule(delay = 6500) {
      clearTimeout(timer);
      if (!order.length || reduced.matches || document.hidden || dock.inert) return;
      timer = setTimeout(() => {
        if (!active && !dock.matches(':hover,:focus-within')) {
          spark(order[index]);
          index = (index + 1) % order.length;
        }
        schedule(4100 + Math.random() * 3200);
      }, delay);
    }
    const refresh = () => schedule();
    document.addEventListener('visibilitychange', refresh);
    reduced.addEventListener('change', refresh);
    new MutationObserver(refresh).observe(dock, { attributes: true, attributeFilter: ['inert'] });
    schedule();
  }

  function bindSongEvents() {
    if (document._lySongBound) return;
    document._lySongBound = true;
    document.addEventListener('submit', function (e) {
      if (!e.target || e.target.id !== 'lySongForm') return;
      e.preventDefault();
      var form = e.target, fd = new FormData(form), file = fd.get('file');
      if (!file || !file.name || !/\.mp3$/i.test(file.name)) { toast('请选择 MP3 文件'); return; }
      if (file.size > 8 * 1024 * 1024) { toast('MP3 文件不能超过 8MB'); return; }
      var qs = new URLSearchParams({
        title: String(fd.get('title') || '').trim(),
        artist: String(fd.get('artist') || '').trim(),
        date: String(fd.get('date') || '').trim(),
      });
      toast('正在流式上传 MP3 到服务器…');
      fetch(adminSongApi() + '?' + qs.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'audio/mpeg' },
        body: file,
      }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '歌曲上传失败'); return j; }); }).then(function () { form.reset(); toast('歌曲已上传'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '歌曲上传失败'); });
    });
    document.addEventListener('click', function (e) {
      var toggle = e.target.closest('[data-song-toggle]');
      if (toggle && audioEl) { if (audioEl.paused) syncPlayer(true); else audioEl.pause(); return; }
      var prev = e.target.closest('[data-song-prev]'); if (prev) { stepPlayer(-1); return; }
      var next = e.target.closest('[data-song-next]'); if (next) { stepPlayer(1); return; }
      var queue = e.target.closest('[data-song-queue]'); if (queue && playerQueue) { playerQueue.hidden = !playerQueue.hidden;queue.setAttribute('aria-expanded',String(!playerQueue.hidden)); return; }
      var select = e.target.closest('[data-song-select]'); if (select) { setPlayerSong(select.getAttribute('data-song-select'), true); if (playerQueue) {playerQueue.hidden = true;playerEl.querySelector('[data-song-queue]').setAttribute('aria-expanded','false')} return; }
      var set = e.target.closest('[data-song-set]');
      if (set) {
        fetch(adminSongApi(set.getAttribute('data-song-set'), 'active'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '切换失败'); return j; }); }).then(function () { toast('已切换今日歌曲'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '切换失败'); });
        return;
      }
      var del = e.target.closest('[data-song-delete]');
      if (del) {
        fetch(adminSongApi(del.getAttribute('data-song-delete')), { method: 'DELETE' }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || '删除失败'); return j; }); }).then(function () { toast('歌曲已删除'); return loadSongs(); }).then(render).catch(function (err) { toast(err.message || '删除失败'); });
      }
    });
    if (audioEl) {
      function showPlayback(){
        const playing=!audioEl.paused;
        const control=playerEl.querySelector('[data-song-toggle]');
        control.textContent=playing?'Ⅱ':'▶';
        control.setAttribute('aria-pressed',String(playing));
        control.setAttribute('aria-label',playing?'暂停':'播放');
      }
      const record = document.querySelector('#dock [data-panel="companion"]');
      for (const event of ['playing', 'ended', 'pause', 'emptied', 'waiting', 'error']) {
        audioEl.addEventListener(event, () => record.classList.toggle('spinning', event === 'playing'));
      }
      audioEl.addEventListener('play',showPlayback);
      audioEl.addEventListener('pause',showPlayback);
      audioEl.addEventListener('ended', function () { stepPlayer(1); });
    }
  }

  if (document.getElementById('lbClose')) document.getElementById('lbClose').onclick = function () { lightboxDialog.close(); };
  var thanksDialog = document.getElementById('lyThanks');
  document.getElementById('lyThanksTrigger').addEventListener('click', function () {
    thanksDialog.showModal();
    thanksDialog.querySelector('.ly-thanks-content').scrollTop = 0;
  });
  thanksDialog.querySelector('.ly-thanks-close').addEventListener('click', function () { thanksDialog.close(); });
  thanksDialog.addEventListener('click', function (event) {
    if (event.target === thanksDialog) thanksDialog.close();
  });
  bindRotationControls();
  window.addEventListener('hashchange', function () { if (thanksDialog.open) thanksDialog.close(); });
  // 先于公共委托处理本站的局部交互。原图、点赞、下载、投稿仍由公共模块处理。
  view.addEventListener('input', event => {
    if (event.target.id !== 'smMemeSearch') return;
    event.stopImmediatePropagation();
    if (!event.isComposing) searchMemes(event.target);
  });
  view.addEventListener('compositionend', event => {
    if (event.target.id === 'smMemeSearch') searchMemes(event.target);
  });
  view.addEventListener('keydown', event => {
    if (!event.target.matches('[data-sm-lb]') || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    event.target.click();
  });
  view.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-ly-bottle], [data-ly-empty-bottle], [data-wall-prev], [data-wall-next], [data-wall-rand]')) {
      handleWallClick(button);
      return;
    }
    if (!button.matches('[data-sm-acc-toggle], [data-sm-mcat], [data-sm-cplat], [data-sm-gfilt], [data-sm-skind]')) return;
    event.stopImmediatePropagation();
    const {smAccToggle, smMcat, smCplat, smGfilt, smSkind} = button.dataset;
    if (smAccToggle !== undefined) {
      toggleMeme(button);
    } else if (smMcat !== undefined && ui.memeCat !== smMcat) {
      ui.memeCat = smMcat;
      filterDictionary();
    } else if (smCplat && ui.clipPlat !== smCplat) {
      ui.clipPlat = smCplat;
      updateMedia();
    } else if (smGfilt && (ui.galFilter || 'all') !== smGfilt) {
      ui.galFilter = smGfilt;
      history.replaceState(history.state, '', '#/gallery?tab=' + encodeURIComponent(smGfilt));
      updateMedia();
    } else if (smSkind && ui.submitKind !== smSkind) {
      switchSubmission(smSkind);
    }
  });

  function refreshAfterSubmission() {
    if (state.route === 'wall' && window.LyCompanion) window.LyCompanion.refreshWall(state.data);
    else if (state.route === 'wall') updateBottles(0);
    else if (state.route !== 'submit') render();
  }

  window.NiuniuStarModules.bindInteractions({ root: view, slug: SLUG, getData: function () { return state.data; }, ui: ui, rerender: refreshAfterSubmission, toast: toast, openLightbox: openLightbox });
  // The letter dialog is outside the page view. Reuse the shared moderated
  // wall submission and refresh path, including the server's success message.
  if (window.LyCompanion) {
    window.NiuniuStarModules.bindInteractions({
      root: byId('sheet'), slug: SLUG, getData: () => state.data, ui,
      rerender: refreshAfterSubmission, toast: window.LyCompanion.notice, openLightbox
    });
  }
  bindDockEffects();
  bindSongEvents();

  const positions = new Map();
  history.scrollRestoration = 'manual';
  function navigate() {
    for (const p of document.querySelectorAll('dialog[open]')) p.close();
    state.route = parseRoute();
    checkMemeAccess();
    render();
    const key = location.hash.split('?')[0];
    const saved = positions.get(key) || 0;
    window.scrollTo(0, saved);
    if (state.route === 'home' && lastRoute)
      document.querySelector('[data-route="' + lastRoute + '"]')?.focus({ preventScroll: true });
    lastRoute = state.route;
  }
  let lastRoute = parseRoute();
  window.addEventListener(
    'scroll',
    () => {
      if (!detail.hidden) positions.set('#/' + state.route, scrollY);
    },
    { passive: true }
  );
  window.addEventListener('hashchange', navigate);
  document.addEventListener('click', event => {
    const a = event.target.closest('a[href^="#"]');
    if (
      !a ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    const hash = a.getAttribute('href');
    if (hash === '#write') {
      event.preventDefault();
      const el = view.querySelector('[name=nick]');
      el?.focus({ preventScroll: true });
      el?.closest('form').scrollIntoView({ block: 'center' });
      return;
    }
    if (!hash.startsWith('#/')) return;
    event.preventDefault();
    if (a === byId('returnLake') && history.state?.from?.startsWith('#/')) {
      history.back();
      return;
    }
    if (hash === location.hash) {
      document.querySelector('dialog[open]')?.close();
      return;
    }
    if (!detail.hidden) positions.set('#/' + state.route, scrollY);
    positions.delete(hash.split('?')[0]);
    if (a === byId('returnLake')) history.replaceState(null, '', '#/home');
    else history.pushState({ from: location.hash || '#/home' }, '', hash);
    navigate();
  });
  if (!location.hash) history.replaceState(null, '', '#/home');

  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkMemeAccess(); });
  window.addEventListener('scroll', syncTopbar, { passive: true });
  state.route = parseRoute(); state.data = normalizeData(fallbackData()); render();
  checkMemeAccess();
  refreshStarData();
  refreshTimer = setInterval(function () { if (!document.hidden) refreshStarData(); }, 60000);
  document.fonts && document.fonts.ready ? document.fonts.ready.then(function () { document.body.classList.remove('ly-font-pending'); document.body.classList.add('ly-font-ready'); }) : document.body.classList.add('ly-font-ready');
  window.addEventListener('beforeunload', function () { clearInterval(refreshTimer); stopReflectionCarousel(); });
})();

(() => {
  const choices = Array.from(document.querySelectorAll('[data-cap]'));
  function choose(value) {
    document.documentElement.dataset.captions = value;
    choices.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cap === value)));
  }
  const initial = new URLSearchParams(location.search).get('caption');
  choose(['cn', 'off'].includes(initial) ? initial : 'both');
  for (let b of choices)
    b.addEventListener('click', () => {
      choose(b.dataset.cap);
      document.getElementById('more').close();
    });
})();
