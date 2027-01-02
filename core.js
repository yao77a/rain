(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const nowHM = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const dateISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monthDay = () => {
    const d = new Date();
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  };

  const escapeHtml = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const escapeAttr = (s) => escapeHtml(s).replace(/'/g, '&#39;');

  const ICONS = {
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    music: '<svg viewBox="0 0 24 24"><path d="M9 17V6l10-2v11"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="15" r="2"/></svg>',
    forward: '<svg viewBox="0 0 24 24"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.7-7 9-7 9z"/></svg>',
    upload: '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>'
  };

  const runtimeLogs = [];
  function addRuntimeLog(tag, msg) {
    const d = new Date();
    const ts = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
    runtimeLogs.unshift(`[${ts}] [${tag}] ${String(msg || '')}`);
    if (runtimeLogs.length > 150) runtimeLogs.length = 150;
  }
  (function hookRuntimeLogs() {
    const origLog = console.log;
    const origWarn = console.warn;
    const origErr = console.error;
    const fmt = (args) => args.map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === 'object') {
        try { return JSON.stringify(a); } catch (_) { return String(a); }
      }
      return String(a);
    }).join(' ');
    console.log = (...args) => { addRuntimeLog('INFO', fmt(args)); origLog.apply(console, args); };
    console.warn = (...args) => { addRuntimeLog('WARN', fmt(args)); origWarn.apply(console, args); };
    console.error = (...args) => { addRuntimeLog('ERROR', fmt(args)); origErr.apply(console, args); };
    window.addEventListener('error', (e) => {
      addRuntimeLog('EXCEPTION', `${e.message || 'Script Error'} (${e.filename ? e.filename.split('/').pop() : 'inline'}:${e.lineno || 0})`);
    });
    window.addEventListener('unhandledrejection', (e) => {
      const r = e.reason;
      addRuntimeLog('PROMISE_ERR', r instanceof Error ? (r.message || String(r)) : String(r || 'Unhandled rejection'));
    });
    addRuntimeLog('BOOT', '小爪机 运行环境已启动');
  })();

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toastPill');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  let notifyTimer = null;
  function syncAppUnreadDots() {
    const map = (state && state.unreadAppDots && typeof state.unreadAppDots === 'object') ? state.unreadAppDots : {};
    $$('[data-open-view]').forEach((btn) => {
      const view = btn.dataset.openView;
      if (!view) return;
      const hasDot = !!map[view];
      let dot = btn.querySelector(':scope > .app-unread-dot');
      if (hasDot) {
        if (!dot) {
          dot = document.createElement('span');
          dot.className = 'app-unread-dot';
          btn.appendChild(dot);
        }
      } else if (dot) {
        dot.remove();
      }
    });
  }

  function clearAppUnread(viewName) {
    if (!viewName || !state || !state.unreadAppDots) return;
    if (state.unreadAppDots[viewName]) {
      delete state.unreadAppDots[viewName];
      syncAppUnreadDots();
    }
  }

  function triggerSystemIosNotification(title, body, opts = {}) {
    if (!state.iosNotifyEnabled) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (!opts.forceWhenVisible && document.visibilityState === 'visible') return;
    try {
      const n = new Notification(String(title || '新消息'), {
        body: String(body || '发来了一条新消息').slice(0, 120),
        tag: opts.tag || `paw_${opts.appView || 'msg'}`,
        renotify: true
      });
      n.onclick = () => {
        try { window.focus(); } catch (_) {}
        if (opts.appView) openSubView(opts.appView, opts.openOpts || {});
        n.close();
      };
    } catch (_) {}
  }

  function notifyAppMessage(opts = {}) {
    const {
      appView = 'messages',
      appLabel = '消息',
      title = '新消息',
      body = '',
      avatarEntity = null,
      openOpts = {},
      muted = false,
      specialCare = false
    } = opts || {};
    if (appView && currentSubView !== appView) {
      if (!state.unreadAppDots || typeof state.unreadAppDots !== 'object') state.unreadAppDots = {};
      state.unreadAppDots[appView] = true;
      syncAppUnreadDots();
    }
    if (muted && !specialCare) return;
    triggerSystemIosNotification(`${specialCare ? '★ ' : ''}${title} · ${appLabel}`, body, { appView, openOpts });
    const el = $('#appNotifyBanner');
    if (!el) return;
    const avHtml = avatarEntity ? avatarHtml(avatarEntity) : escapeHtml(String(title || appLabel).slice(0, 1));
    el.innerHTML = `
      <div class="anb-av">${avHtml}</div>
      <div class="anb-main">
        <div class="anb-top">
          <span class="anb-title">${specialCare ? '★ ' : ''}${escapeHtml(title)}</span>
          <span class="anb-app">${escapeHtml(appLabel)} · 刚刚</span>
        </div>
        <div class="anb-body">${escapeHtml(String(body || '发来了一条新消息'))}</div>
      </div>
    `;
    el.hidden = false;
    el.onclick = () => {
      el.hidden = true;
      clearTimeout(notifyTimer);
      if (appView) openSubView(appView, openOpts);
    };
    clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => { el.hidden = true; }, 3600);
  }

  let audioCtx = null;
  function playClickSound() {
    if (!state?.soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const style = state.soundStyle || 'droplet';
      osc.type = style === 'mech' ? 'triangle' : 'sine';
      const f0 = style === 'mech' ? 420 : (style === 'soft' ? 520 : 760);
      osc.frequency.setValueAtTime(f0, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.45, audioCtx.currentTime + 0.045);
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.055);
    } catch (_) {}
  }

  const LS_ACCOUNTS_KEY = 'blueberry_bb_accounts_v1';
  const LS_BASE_KEY = 'blueberry_bb_state_v1';
  const IDB_NAME = 'blueberry_bb_idb_v1';
  const IDB_STORE = 'kv';
  let _idbPromise = null;
  let _idbWriteQueue = Promise.resolve();

  function idbOpen() {
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        _idbPromise = null;
        return reject(new Error('no indexedDB'));
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => { _idbPromise = null; };
        resolve(db);
      };
      req.onerror = () => { _idbPromise = null; reject(req.error); };
    });
    return _idbPromise;
  }

  async function idbGet(key) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  function idbSet(key, val) {
    const task = _idbWriteQueue.then(async () => {
      try {
        const db = await idbOpen();
        return await new Promise((resolve) => {
          const tx = db.transaction(IDB_STORE, 'readwrite');
          tx.objectStore(IDB_STORE).put(val, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch (_) {
        return false;
      }
    });
    _idbWriteQueue = task.catch(() => false);
    return task;
  }

  async function idbDel(key) {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      return false;
    }
  }

  async function idbAllKeys() {
    try {
      const db = await idbOpen();
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAllKeys();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      });
    } catch (_) {
      return [];
    }
  }

  function simplePwdHash(str) {
    let h = 2166136261;
    const s = 'bb_salt_' + String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function loadAccountsReg() {
    try {
      const raw = localStorage.getItem(LS_ACCOUNTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (!parsed.accounts) parsed.accounts = {};
          return parsed;
        }
      }
    } catch (_) {}
    return { currentAccount: null, accounts: {} };
  }

  let accountsReg = loadAccountsReg();
  function saveAccountsReg() {
    const raw = JSON.stringify(accountsReg);
    try { localStorage.setItem(LS_ACCOUNTS_KEY, raw); } catch (_) {}
    idbSet(LS_ACCOUNTS_KEY, raw);
  }

  function activeStorageKey() {
    if (accountsReg.currentAccount && accountsReg.accounts[accountsReg.currentAccount]) {
      return `${LS_BASE_KEY}__acc__${encodeURIComponent(accountsReg.currentAccount)}`;
    }
    return LS_BASE_KEY;
  }

  function createDefaultState() {
    return {
      page: 0,
      theme: 'blue',
      customColors: { bg: '#ffffff', ink: '#1b1b1b', pink: '#f3a6c0' },
      glass: true,
      bgVeil: 0.68,
      bgUrl: '',
      bgLayer: true,
      fontUrl: '',
      customCss: '',
      cssPresets: [],
      customAppIcons: {},
      customWidgetBgs: {},
      iconRadius: 16,
      iconSize: 58,
      archiveCollageSwapped: false,
      soundOn: false,
      soundStyle: 'droplet',
      pxAnimEnabled: true,
      maskPhoneDigits: false,

      userCity: '当前城市',
      homeLayoutOrder: {},
      homeGridPos: {},
      hiddenHomeBlocks: [],
      mapPins: [],
      mapHomeByUser: {},
      mapWorkByUser: {},
      mapCharHomeByChar: {},
      mapCharWorkByChar: {},
      charLocations: {},
      mapCities: {},
      mapHomeByUser: {},
      mapWorkByUser: {},
      mapCharHomeByChar: {},
      mapCharWorkByChar: {},
      anniversaries: [],
      activeAnniversaryId: '',

      chars: [
        {
          id: 'char_1',
          name: '新角色',
          avatar: '',
          role: '陪伴对象',
          gender: '',
          birth: '',
          age: '',
          persona: '',
          likes: '',
          background: '',
          prompt: '',
          moodState: '',
          phoneNum: '13800138001',
          createdAt: Date.now()
        }
      ],
      npcs: [],
      userMasks: [
        {
          id: 'user_me',
          name: '我',
          avatar: '',
          role: 'User',
          gender: '',
          birth: '',
          age: '',
          persona: '',
          location: ''
        }
      ],
      activeCharId: 'char_1',
      currentUserMaskId: 'user_me',
      archiveTab: 'char',
      archiveNpcWorld: '全部世界',

      systemPrompt: '用真实、鲜活、有情绪温度和生活气息的口吻与对方交流。像真正的活人一样自然反应、接梗或关心，不要使用机械模板腔。',
      cotEnabled: false,
      cotPrompt: '',
      cotSlots: [],
      loreBooks: [
        { id: 'lb_default', title: '基础世界观', globalPin: false, _expanded: true, entries: [] }
      ],

      keepMemos: [],
      chats: {},
      groupChats: [],
      chatSettings: {},
      moneyMode: 'redpacket',
      stickers: [],
      stickerPacks: [
        { id: 'stk_pack_default', name: '默认表情集', desc: '常用与默认收录' }
      ],
      moments: [],
      momentsCover: '',
      forumPosts: [],
      forumSavedIds: [],
      forumBoards: [
        { id: 'fb_tea', name: '闲聊茶水', sub: '日常雑談', builtin: true },
        { id: 'fb_hole', name: '匿名树洞', sub: '匿名吐露', builtin: true },
        { id: 'fb_fan', name: '同好安利', sub: '同好配布', builtin: true }
      ],
      netHubProfile: { bio: '记录在线冲浪与日常碎片', handle: '@me_online', mood: 'online', headBg: '', appBg: '', appBgAlpha: 0.72 },
      netSavedPosts: [],
      netSearchHistory: [],
      netSearchComments: {},
      netSearchBrowseCount: 0,
      netSearchForwardCount: 0,
      insPosts: [],
      insData: { profiles: {}, reserveCharacters: {}, following: [], dms: {}, dmPeers: [], hiddenDmPeers: [] },
      offlineScenes: [],

      letters: [],
      letterToId: 'char_1',

      polaroids: [],
      polaroidIndex: 0,
      coupleSince: '',
      customTracks: [],
      likedTracks: [],
      playlists: [],
      currentTrack: null,
      listenTogether: false,
      listenCharId: '',

      todos: [
        { id: 'td_1', text: '待办事项 1', done: false },
        { id: 'td_2', text: '待办事项 2', done: false },
        { id: 'td_3', text: '待办事项 3', done: false }
      ],
      schedules: [],
      scheduledTasks: [],
      memories: [],
      nightActivity: {},
      calMarks: {},
      merchantVip: {},
      diaries: [],
      userDiaries: [],
      smsMessages: [],
      blockedSmsKeys: [],
      relations: [],
      relationBookMeta: { title: '人物关系与羁绊设定集', subtitle: 'CHARACTER RELATIONSHIP CODEX' },
      discordServers: [
        {
          id: 'dc_srv_1',
          name: '云朵茶话屋',
          abbr: '云',
          color: '',
          channels: [
            { id: 'dc_ch_1', name: '公告栏', type: 'announce', cat: '欢迎区', topic: '查看群规与最新通知', messages: [] },
            { id: 'dc_ch_2', name: '今日签到', type: 'text', cat: '欢迎区', topic: '每天来打个卡领好运', messages: [] },
            { id: 'dc_ch_3', name: '茶话闲聊', type: 'text', cat: '聊天区', topic: '随便聊聊今天发生了什么', messages: [] },
            { id: 'dc_ch_4', name: '日常分享', type: 'forum', cat: '聊天区', topic: '发帖分享图片或心情碎片', posts: [], messages: [] },
            { id: 'dc_ch_5', name: '许愿许愿池', type: 'text', cat: '互动角落', topic: '写下今天的小心愿', messages: [] }
          ]
        }
      ],
      discordDms: {},
      discordStatus: 'online',
      discordProfile: { thought: '', note: '', banner: '', joinDate: '', nameColor: '', tagEnabled: true, tagIcon: 'clover', tagText: '成员' },
      discordPeerMeta: {},
      phoneLogs: [],
      phoneBlacklist: [],

      walletBalance: 0,
      bankCards: [
        { id: 'bc_default', name: '日常储蓄卡', bank: '蓝莓 Bank', number: '6222 **** 0816', balance: 0, isFamily: false, isDefault: true }
      ],
      walletLogs: [],
      fanfics: [],
      shopItems: [
        { id: 'sp_1', name: '手冲冷萃咖啡礼盒', cnName: '手冲冷萃咖啡礼盒', brand: '木白咖啡屋', category: '家居', price: 168, desc: '单品耶加雪菲挂耳与磨砂玻璃分享壶，适合晨间慢冲。', badge: '新品', tone: '#edeae4', condition: '全新', comments: [
          { id: 'sc_1', author: '林鹿', text: '分享壶的磨砂手感很舒服，冷萃一夜顺滑不酸涩。', rating: 5, time: '昨天 19:20' }
        ] },
        { id: 'sp_2', name: '雪松雨雾香薰蜡烛', cnName: '雪松雨雾香薰蜡烛', brand: '山雾香氛', category: '香氛', price: 240, desc: '天然大豆蜡，前调冷冽柑橘，尾调湿润雪松与苔藓。', badge: '限定', tone: '#e7eaee', condition: '全新', comments: [
          { id: 'sc_2', author: '沈知白', text: '雨天点上一小时整个屋子都是森林湿气感。', rating: 5, time: '3天前' }
        ] },
        { id: 'sp_3', name: '羊绒针织围巾', cnName: '羊绒针织围巾', brand: '北境织物', category: '服饰', price: 320, desc: '细支山羊绒，燕麦灰调，轻盈保暖。', badge: '限量', tone: '#ece8e3', condition: '全新', comments: [] },
        { id: 'sp_4', name: '宇治抹茶草莓大福', cnName: '宇治抹茶草莓大福', brand: '花见果子', category: '甜点', price: 58, desc: '每日现做雪媚娘外皮包裹整颗红颜草莓与抹茶生巧。', badge: '现做', tone: '#e8eee9', condition: '全新', comments: [] },
        { id: 'sp_5', name: '复古半格胶片机', cnName: '复古半格胶片机', brand: '光学实验室', category: '器物', price: 480, desc: '轻便铝合金机身，内置柔光闪光灯，附一卷 36 张彩负。', badge: '典藏', tone: '#e9eaed', condition: '95新', isSecondHand: true, seller: '旧物市集', origPrice: 680, comments: [
          { id: 'sc_3', author: '旧物市集', text: '仅拍过两卷，测光闪光正常，镜头无霉无划痕。', rating: 5, time: '2天前' }
        ] },
        { id: 'sp_6', name: '星夜棉纸信笺套装', cnName: '星夜棉纸信笺套装', brand: '素纸社', category: '纸品', price: 42, desc: '320g 棉絮压纹信纸配火漆印章与炭黑钢笔墨囊。', badge: '', tone: '#efece6', condition: '全新', comments: [] }
      ],
      shopCart: [],
      shopWishlist: [],
      shopOrders: [],
      pocketItems: [],

      api: { id: 'ap_default', name: '默认接口', url: '', key: '', model: 'gpt-4o-mini', temp: 0.8, stream: true, reasoningEffort: 'medium', models: [] },
      apiProfiles: [],
      voiceProfiles: [],
      activeVoiceProfileId: '',
      imgProfiles: [],
      activeImgProfileId: '',
      mcp: {
        enabled: true,
        proxyUrl: '',
        autoInject: true,
        listenTogether: { enabled: false, songTitle: '', artist: '', source: '网易云一起听', uid: '', cookie: '' },
        sources: [
          { id: 'weibo', name: '微博', kind: '热搜', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false },
          { id: 'zhihu', name: '知乎', kind: '热榜', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false },
          { id: 'douban', name: '豆瓣', kind: '影视 · 话题 · 小组', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false },
          { id: 'douyin', name: '抖音', kind: '热榜', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false },
          { id: 'xhs', name: '小红书', kind: '笔记 · 趋势', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false },
          { id: 'x', name: 'X', kind: '趋势', enabled: true, loggedIn: false, cookie: '', endpoint: '', items: [], updatedAt: 0, unavailable: false }
        ],
        servers: []
      },
      plugins: [],
      apiStats: { count: 0, inTok: 0, outTok: 0, totalMs: 0, totalUsd: 0, totalRmb: 0 },
      opLogs: []
    };
  }

  function normalizeState(parsed) {
    const def = createDefaultState();
    if (!parsed || typeof parsed !== 'object') return def;
    const rawIns = parsed.insData || {};
    const mergedIns = {
      profiles: (rawIns.profiles && typeof rawIns.profiles === 'object') ? { ...rawIns.profiles } : {},
      reserveCharacters: (rawIns.reserveCharacters && typeof rawIns.reserveCharacters === 'object') ? { ...rawIns.reserveCharacters } : {},
      following: Array.isArray(rawIns.following) ? [...rawIns.following] : [],
      dms: (rawIns.dms && typeof rawIns.dms === 'object') ? { ...rawIns.dms } : {},
      dmPeers: Array.isArray(rawIns.dmPeers) ? [...rawIns.dmPeers] : [],
      hiddenDmPeers: Array.isArray(rawIns.hiddenDmPeers) ? [...rawIns.hiddenDmPeers] : []
    };
    const rawMcp = parsed.mcp || {};
    const defSources = def.mcp.sources;
    const prevSources = Array.isArray(rawMcp.sources) ? rawMcp.sources : [];
    const mergedSources = defSources.map((ds) => {
      const found = prevSources.find((ps) => ps && ps.id === ds.id);
      if (!found) return { ...ds };
      const merged = { ...ds, ...found, items: Array.isArray(found.items) ? found.items : [] };
      if (merged.id === 'xhs' && !merged.endpoint && !merged.items.length && !merged.updatedAt) {
        merged.unavailable = false;
        merged.enabled = true;
      }
      return merged;
    });
    const servers = Array.isArray(rawMcp.servers) ? [...rawMcp.servers] : [];
    if (rawMcp.url && !servers.some((s) => s.url === rawMcp.url)) {
      servers.push({ id: uid('mcps'), name: '默认 MCP', url: rawMcp.url, key: rawMcp.key || '', enabled: !!rawMcp.enabled, tools: [] });
    }
    if (Array.isArray(parsed.shopItems)) {
      if (parsed.shopItems.some((x) => (x.icon && !x.brand) || x.category === 'Home' || x.category === 'Objects')) {
        parsed.shopItems = def.shopItems;
      } else {
        parsed.shopItems = parsed.shopItems.map((it) => {
          const defIt = def.shopItems.find((d) => d.id === it.id);
          return defIt ? { ...defIt, ...it, comments: Array.isArray(it.comments) ? it.comments : (defIt.comments || []) } : it;
        });
      }
    }
    if (Array.isArray(parsed.discordServers) && parsed.discordServers.length === 1 && parsed.discordServers[0]?.id === 'dc_srv_1') {
      const s0 = parsed.discordServers[0];
      const hasMsgs = (s0.channels || []).some((c) => (c.messages && c.messages.length) || (c.posts && c.posts.length));
      if (!hasMsgs && (s0.name === '深夜自习室' || s0.name === '小狗树洞区' || s0.name === '我的服务器')) {
        parsed.discordServers = def.discordServers;
      }
    }
    if (parsed.discordProfile && parsed.discordProfile.nameColor === '#5865f2') {
      parsed.discordProfile.nameColor = '';
    }
    const mergedPacks = Array.isArray(parsed.stickerPacks) && parsed.stickerPacks.length
      ? parsed.stickerPacks
      : [...def.stickerPacks];
    const defaultPackId = mergedPacks[0]?.id || 'stk_pack_default';
    const migratedStickers = Array.isArray(parsed.stickers)
      ? parsed.stickers.map((s) => (s && !s.packId ? { ...s, packId: defaultPackId } : s))
      : [];
    return {
      ...def,
      ...parsed,
      api: { ...def.api, ...(parsed.api || {}) },
      mcp: {
        enabled: rawMcp.enabled !== undefined ? !!rawMcp.enabled : def.mcp.enabled,
        proxyUrl: String(rawMcp.proxyUrl || ''),
        autoInject: rawMcp.autoInject !== undefined ? !!rawMcp.autoInject : true,
        listenTogether: { ...def.mcp.listenTogether, ...(rawMcp.listenTogether || {}) },
        sources: mergedSources,
        servers
      },
      plugins: Array.isArray(parsed.plugins) ? parsed.plugins.filter((p) => p && p.id && p.code) : [],
      apiStats: { ...def.apiStats, ...(parsed.apiStats || {}) },
      chatSettings: { ...def.chatSettings, ...(parsed.chatSettings || {}) },
      insData: mergedIns,
      stickerPacks: mergedPacks,
      stickers: migratedStickers,
      customAppIcons: (parsed.customAppIcons && typeof parsed.customAppIcons === 'object') ? { ...parsed.customAppIcons } : {},
      customWidgetBgs: (parsed.customWidgetBgs && typeof parsed.customWidgetBgs === 'object') ? { ...parsed.customWidgetBgs } : {},
      homeGridPos: (parsed.homeGridPos && typeof parsed.homeGridPos === 'object') ? { ...parsed.homeGridPos } : {},
      hiddenHomeBlocks: Array.isArray(parsed.hiddenHomeBlocks) ? parsed.hiddenHomeBlocks.filter((x) => typeof x === 'string') : [],
      iconRadius: Number.isFinite(Number(parsed.iconRadius)) ? (Number(parsed.iconRadius) === 26 ? 99 : (Number(parsed.iconRadius) === 8 ? 0 : Number(parsed.iconRadius))) : 16,
      iconSize: Number.isFinite(Number(parsed.iconSize)) ? Math.min(68, Math.max(46, Number(parsed.iconSize))) : 58,
      archiveCollageSwapped: !!parsed.archiveCollageSwapped,
      _lastExportAt: Number(parsed._lastExportAt || 0)
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(activeStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed._idbOnly) {
          const def = createDefaultState();
          def._idbPending = true;
          return def;
        }
        return normalizeState(parsed);
      }
    } catch (_) {}
    return createDefaultState();
  }

  let state = loadState();

  const INPUT_DRAFT_PREFIX = 'bb_input_draft_v1_';

  function getInputDraftKey(el) {
    if (!el || !el.id) return '';
    const acc = accountsReg?.currentAccount || '_anon_';
    return `${INPUT_DRAFT_PREFIX}${acc}__${el.id}`;
  }

  function isInputDraftTarget(el) {
    if (!el || !el.id) return false;
    if (el.type === 'password' || el.type === 'file' || el.type === 'search') return false;
    if (el.id === 'dataSlotPreview' || el.id === 'keepSearchInp') return false;
    if (el.tagName === 'TEXTAREA') return true;
    return /^(entity|npcModal|sp|lore|msOnlinePersona|msGroup|lmModalSummary|ltCompose|api|mom|ff|sd|dy|wxMsg)/.test(el.id);
  }

  function saveInputDraftNow(el) {
    if (!isInputDraftTarget(el)) return;
    const k = getInputDraftKey(el);
    if (!k) return;
    try {
      const val = String(el.value || '');
      if (val.trim()) {
        localStorage.setItem(k, JSON.stringify({ id: el.id, val, ts: Date.now() }));
      } else {
        localStorage.removeItem(k);
      }
    } catch (_) {}
  }

  let _inputDraftTimer = null;
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!isInputDraftTarget(el)) return;
    clearTimeout(_inputDraftTimer);
    _inputDraftTimer = setTimeout(() => saveInputDraftNow(el), 360);
  }, true);

  function flushActiveInputDraft() {
    const ae = document.activeElement;
    if (ae && isInputDraftTarget(ae)) saveInputDraftNow(ae);
  }

  function clearInputDraftByIds(ids) {
    const acc = accountsReg?.currentAccount || '_anon_';
    (ids || []).forEach((id) => {
      try {
        localStorage.removeItem(`${INPUT_DRAFT_PREFIX}${acc}__${id}`);
      } catch (_) {}
    });
  }

  function getSavedInputDrafts() {
    const acc = accountsReg?.currentAccount || '_anon_';
    const prefix = `${INPUT_DRAFT_PREFIX}${acc}__`;
    const drafts = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          const parsed = JSON.parse(localStorage.getItem(k) || 'null');
          if (parsed && parsed.val && String(parsed.val).trim().length >= 4) {
            drafts.push({ key: k, ...parsed });
          }
        }
      }
      drafts.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    } catch (_) {}
    return drafts;
  }

  function checkAndOfferDraftRecovery(forceShow = false) {
    try {
      const drafts = getSavedInputDrafts();
      if (!drafts.length) {
        if (forceShow) toast('草稿箱暂无未保存的编辑文本');
        return;
      }
      if (!forceShow && (!$('#ovoModal').hidden || ($('#authOverlay') && !$('#authOverlay').hidden))) return;
      let selectedIdx = 0;
      const renderDraftModal = () => {
        const cur = drafts[selectedIdx] || drafts[0];
        if (!cur) return closeModal();
        const fmtTs = (ts) => {
          const d = new Date(Number(ts || 0));
          if (!ts || Number.isNaN(d.getTime())) return '';
          return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        };
        openModal(`
          <h3>草稿箱 · 未保存的编辑内容</h3>
          ${drafts.length > 1 ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;max-height:74px;overflow-y:auto;margin-bottom:8px;">
              ${drafts.map((d, i) => `
                <button type="button" class="mini-btn ${i === selectedIdx ? 'accent' : ''}" data-drafttab="${i}">${escapeHtml(fmtTs(d.ts) || `#${i + 1}`)} · ${String(d.val || '').length}字</button>
              `).join('')}
            </div>
          ` : ''}
          <div class="simple-card" style="margin-bottom:10px;">
            <div class="sc-meta" style="margin-bottom:4px;">上次页面退出前有尚未保存的内容（共 ${cur.val.length} 字${fmtTs(cur.ts) ? ' · ' + fmtTs(cur.ts) : ''}）</div>
            <div class="sc-body" style="max-height:160px;overflow-y:auto;font-size:12px;">${escapeHtml(cur.val.slice(0, 400))}${cur.val.length > 400 ? '…' : ''}</div>
          </div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn danger" id="draftDiscardBtn">丢弃全部</button>
            <button type="button" class="btn" id="draftDiscardOneBtn"${drafts.length <= 1 ? ' style="display:none;"' : ''}>删此条</button>
            <button type="button" class="btn accent" id="draftCopyBtn">复制并恢复</button>
          </div>
        `);
        const body = $('#ovoModalBody');
        $$('[data-drafttab]', body).forEach((b) => {
          b.onclick = () => { selectedIdx = Number(b.dataset.drafttab) || 0; renderDraftModal(); };
        });
        $('#draftDiscardBtn').onclick = () => {
          drafts.forEach((d) => { try { localStorage.removeItem(d.key); } catch (_) {} });
          closeModal();
          toast('已清理草稿');
        };
        if ($('#draftDiscardOneBtn')) {
          $('#draftDiscardOneBtn').onclick = () => {
            const removed = drafts.splice(selectedIdx, 1)[0];
            if (removed) { try { localStorage.removeItem(removed.key); } catch (_) {} }
            if (!drafts.length) { closeModal(); toast('已清理草稿'); return; }
            selectedIdx = Math.min(selectedIdx, drafts.length - 1);
            renderDraftModal();
          };
        }
        $('#draftCopyBtn').onclick = async () => {
          const targetEl = document.getElementById(cur.id);
          if (targetEl && 'value' in targetEl) {
            targetEl.value = cur.val;
            targetEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (navigator.clipboard) { try { await navigator.clipboard.writeText(cur.val); } catch (_) {} }
          try { localStorage.removeItem(cur.key); } catch (_) {}
          closeModal();
          toast(targetEl ? '已恢复到对应输入框并已复制' : '已复制草稿内容到剪贴板，可直接粘贴');
        };
      };
      renderDraftModal();
    } catch (_) {}
  }

  let _activeFontData = '';
  let _activeFontKey = '';
  let _activeFontBlobUrl = '';
  let _appliedFontSrc = null;

  function fontStorageKey(storageKey = activeStorageKey()) {
    return `${storageKey}__font_blob`;
  }

  function revokeActiveFontBlob() {
    if (_activeFontBlobUrl) {
      try { URL.revokeObjectURL(_activeFontBlobUrl); } catch (_) {}
      _activeFontBlobUrl = '';
    }
  }

  function getResolvedFontSrc() {
    const u = String(state.fontUrl || '').trim();
    if (!u) return '';
    if (u.startsWith('idb-font:')) {
      if (!_activeFontData) return '';
      if (!_activeFontBlobUrl) {
        try {
          if (_activeFontData.startsWith('data:')) {
            const m = _activeFontData.match(/^data:([^;]+);base64,(.+)$/);
            if (m) {
              const bin = atob(m[2]);
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              _activeFontBlobUrl = URL.createObjectURL(new Blob([bytes], { type: m[1] || 'font/ttf' }));
            }
          } else {
            return _activeFontData;
          }
        } catch (_) {
          return _activeFontData;
        }
      }
      return _activeFontBlobUrl || _activeFontData;
    }
    return u;
  }

  async function setCustomFontData(val, isLocalFile = false) {
    const key = activeStorageKey();
    const fKey = fontStorageKey(key);
    revokeActiveFontBlob();
    _appliedFontSrc = null;
    const raw = String(val || '').trim();
    if (!raw) {
      _activeFontData = '';
      _activeFontKey = fKey;
      state.fontUrl = '';
      await idbDel(fKey);
      saveState();
      applyAppearance();
      return;
    }
    if (isLocalFile || raw.startsWith('data:')) {
      _activeFontData = raw;
      _activeFontKey = fKey;
      state.fontUrl = `idb-font:${Date.now().toString(36)}`;
      await idbSet(fKey, raw);
      saveState();
      applyAppearance();
      return;
    }
    _activeFontData = '';
    _activeFontKey = fKey;
    state.fontUrl = raw;
    await idbDel(fKey);
    saveState();
    applyAppearance();
  }

  async function ensureFontDataLoaded() {
    const fKey = fontStorageKey();
    if (state.fontUrl && state.fontUrl.startsWith('data:')) {
      const rawFont = state.fontUrl;
      _activeFontData = rawFont;
      _activeFontKey = fKey;
      state.fontUrl = `idb-font:${Date.now().toString(36)}`;
      await idbSet(fKey, rawFont);
      saveState(true);
      return;
    }
    if (state.fontUrl && state.fontUrl.startsWith('idb-font:')) {
      if (_activeFontKey !== fKey || !_activeFontData) {
        const stored = await idbGet(fKey);
        if (stored) {
          _activeFontData = stored;
          _activeFontKey = fKey;
          revokeActiveFontBlob();
        }
      }
      return;
    }
    _activeFontData = '';
    _activeFontKey = fKey;
    revokeActiveFontBlob();
  }

  function exportStateSnapshot(pretty = false) {
    const snap = { ...state };
    if (typeof snap.fontUrl === 'string' && snap.fontUrl.startsWith('idb-font:') && _activeFontData) {
      snap.fontUrl = _activeFontData;
    }
    return pretty ? JSON.stringify(snap, null, 2) : JSON.stringify(snap);
  }

  let _saveStateTimer = null;
  let _lastSavedKey = '';
  let _lastGoodWriteAt = 0;
  let _idbOnlyMarkedKey = '';
  function _doSaveStateNow() {
    try {
      state._savedAt = Date.now();
      const raw = JSON.stringify(state);
      const key = activeStorageKey();
      idbSet(key, raw);
      const isHeavy = raw.length >= 2097152;
      const goodInterval = isHeavy ? 300000 : 120000;
      if (key !== _lastSavedKey || (Date.now() - _lastGoodWriteAt > goodInterval)) {
        _lastSavedKey = key;
        _lastGoodWriteAt = Date.now();
        setTimeout(() => idbSet(`${key}__last_good`, raw), isHeavy ? 180 : 0);
      }
      if (raw.length < 1800000) {
        _idbOnlyMarkedKey = '';
        try {
          localStorage.setItem(key, raw);
        } catch (_) {
          try {
            localStorage.setItem(key, JSON.stringify({ _idbOnly: true, _savedAt: state._savedAt }));
          } catch (_) {
            try { localStorage.removeItem(key); } catch (_) {}
          }
        }
      } else if (_idbOnlyMarkedKey !== key) {
        _idbOnlyMarkedKey = key;
        try {
          localStorage.setItem(key, JSON.stringify({ _idbOnly: true, _savedAt: state._savedAt }));
        } catch (_) {
          try { localStorage.removeItem(key); } catch (_) {}
        }
      }
      const acc = accountsReg.currentAccount ? accountsReg.accounts[accountsReg.currentAccount] : null;
      if (acc) {
        const nextSummary = `${(state.chars || []).length} 角色 · ${(state.letters || []).length} 信件`;
        acc.updatedAt = Date.now();
        if (acc.summary !== nextSummary) {
          acc.summary = nextSummary;
          saveAccountsReg();
        } else if (!acc._lastRegSavedAt || (Date.now() - acc._lastRegSavedAt) > 120000) {
          acc._lastRegSavedAt = Date.now();
          saveAccountsReg();
        }
      }
    } catch (e) {
      addRuntimeLog('ERR', '存储写入失败: ' + (e?.message || e));
    }
  }

  function saveState(immediate = false) {
    if (immediate) {
      if (_saveStateTimer) { clearTimeout(_saveStateTimer); _saveStateTimer = null; }
      _doSaveStateNow();
      return;
    }
    if (_saveStateTimer) clearTimeout(_saveStateTimer);
    _saveStateTimer = setTimeout(() => {
      _saveStateTimer = null;
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => _doSaveStateNow(), { timeout: 2200 });
      } else {
        _doSaveStateNow();
      }
    }, 1500);
  }

  const emergencyFlushAndDraft = () => {
    flushActiveInputDraft();
    saveState(true);
  };
  window.addEventListener('pagehide', emergencyFlushAndDraft);
  window.addEventListener('beforeunload', emergencyFlushAndDraft);
  window.addEventListener('freeze', emergencyFlushAndDraft);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') emergencyFlushAndDraft();
  });

  async function hydrateFromIDB(skipAccOverride = false) {
    try {
      if (!skipAccOverride) {
        const idbAcc = await idbGet(LS_ACCOUNTS_KEY);
        if (idbAcc) {
          const parsedAcc = JSON.parse(idbAcc);
          if (parsedAcc && typeof parsedAcc === 'object') {
            accountsReg = parsedAcc;
            APP.accountsReg = accountsReg;
            try { localStorage.setItem(LS_ACCOUNTS_KEY, idbAcc); } catch (_) {}
          }
        }
      }
      const key = activeStorageKey();
      const idbRaw = (await idbGet(key)) || (await idbGet(`${key}__last_good`));
      if (idbRaw) {
        const idbParsed = JSON.parse(idbRaw);
        const idbTs = Number(idbParsed._savedAt || 0);
        const curTs = Number(state._savedAt || 0);
        if (state._idbPending || idbTs > curTs || (!curTs && idbTs > 0)) {
          state = normalizeState(idbParsed);
          APP.state = state;
          await ensureFontDataLoaded();
          applyAppearance();
          if (typeof APP.restoreSavedHomeLayout === 'function') APP.restoreSavedHomeLayout();
          if (typeof APP.syncAllUI === 'function') APP.syncAllUI(true);
          if (currentSubView && typeof subViewRegistry[currentSubView] === 'function') {
            subViewRegistry[currentSubView](currentSubOpts);
          }
          addRuntimeLog('IDB', '已从大容量 IndexedDB 同步存档');
        }
      }
      await ensureFontDataLoaded();
      applyAppearance();
      if (state && state._idbPending) delete state._idbPending;
    } catch (_) {}
  }

  async function reloadStateFromActiveAccount() {
    state = loadState();
    APP.state = state;
    await hydrateFromIDB(true);
  }

  function addOpLog(level, title, detail = '') {
    if (!Array.isArray(state.opLogs)) state.opLogs = [];
    state.opLogs.unshift(`[${nowHM()}] [${level}] ${title}${detail ? ' -> ' + detail : ''}`);
    if (Array.isArray(state.opLogs) && state.opLogs.length > 80) state.opLogs.length = 80;
    addRuntimeLog(level, `${title}${detail ? ' -> ' + detail : ''}`);
  }

  function getCurrentUser() {
    return (state.userMasks || []).find((u) => u.id === state.currentUserMaskId) || state.userMasks[0] || { id: 'user_me', name: '我' };
  }

  function getChar(id) {
    return (state.chars || []).find((c) => c.id === id) || null;
  }

  function getEntityById(id) {
    return (state.chars || []).find((c) => c.id === id)
      || (state.npcs || []).find((n) => n.id === id)
      || null;
  }

  function generateRandomMobile11(usedSet) {
    for (let k = 0; k < 80; k++) {
      let num = '1';
      for (let i = 0; i < 10; i++) {
        num += String(Math.floor(Math.random() * 10));
      }
      if (!usedSet || !usedSet.has(num)) {
        if (usedSet) usedSet.add(num);
        return num;
      }
    }
    return '1' + String(Date.now()).slice(-10);
  }

  function ensureEntityPhones() {
    const used = new Set();
    const all = [...(state.chars || []), ...(state.npcs || [])];
    all.forEach((ent) => {
      if (ent.phoneNum && /^1\d{10}$/.test(String(ent.phoneNum).trim())) {
        used.add(String(ent.phoneNum).trim());
      }
    });
    all.forEach((ent) => {
      if (!ent.phoneNum || !/^1\d{10}$/.test(String(ent.phoneNum).trim())) {
        ent.phoneNum = generateRandomMobile11(used);
      }
    });
  }

  function normalizePhoneDigits(s) {
    return String(s || '').replace(/\D/g, '');
  }

  function getActiveChar() {
    return getChar(state.activeCharId) || (state.chars || [])[0] || null;
  }

  function applyMacros(str, ch = getActiveChar(), u = getCurrentUser()) {
    return String(str ?? '')
      .replace(/\{\{char\}\}/gi, ch?.name || '对方')
      .replace(/\{\{user\}\}/gi, u?.name || '我');
  }

  function formatDisplayPhone(raw) {
    const d = String(raw || '').replace(/\D/g, '');
    if (!d) return '';
    if (state.maskPhoneDigits && d.length === 11) {
      return `${d.slice(0, 3)}xxxx${d.slice(7)}`;
    }
    return d;
  }

  function maskPhoneNumbersInText(txt) {
    const s = String(txt ?? '');
    if (!state.maskPhoneDigits) return s;
    return s.replace(/(?<!\d)(1[3-9]\d)([-\s]?)(\d{4})\2(\d{4})(?!\d)/g, (_, p1, sep, _mid, p4) => `${p1}${sep}xxxx${sep}${p4}`);
  }

  function avatarHtml(entity) {
    const av = String(entity?.avatar || '').trim();
    if (av) return `<img src="${escapeAttr(av)}" loading="lazy" decoding="async" alt="">`;
    return escapeHtml((entity?.name || '?').slice(0, 1).toUpperCase());
  }

  function readAndCompressImage(file, maxEdge = 640, quality = 0.84, preserveAlpha = false) {
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = (ev) => {
        const isAlphaFile = preserveAlpha || (file && /png|webp|svg|gif/i.test(file.type || file.name || ''));
        if (file && /gif|svg/i.test(file.type || '')) return resolve(ev.target.result);
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(isAlphaFile ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(ev.target.result);
        img.src = ev.target.result;
      };
      r.readAsDataURL(file);
    });
  }

  function pickSquareAvatarImage(file, maxEdge = 480, quality = 0.85) {
    return new Promise((resolve) => {
      if (!file) return resolve('');
      const r = new FileReader();
      r.onerror = () => resolve('');
      r.onload = (ev) => {
        const dataUrl = ev.target.result;
        const isAlphaFile = /png|webp|svg/i.test(file.type || file.name || '');
        const img = new Image();
        img.onerror = () => resolve(dataUrl);
        img.onload = () => {
          if (Math.abs(img.width - img.height) <= 2) {
            const size = Math.min(maxEdge, Math.max(img.width, img.height));
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const ctx = c.getContext('2d');
            ctx.clearRect(0, 0, size, size);
            ctx.drawImage(img, 0, 0, size, size);
            return resolve(isAlphaFile ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality));
          }
          const host = $('#phoneScreen') || document.body;
          const stageSize = 248;
          const minScale = stageSize / Math.min(img.width, img.height);
          let zoom = 1;
          let tx = (stageSize - img.width * minScale) / 2;
          let ty = (stageSize - img.height * minScale) / 2;

          const ov = document.createElement('div');
          ov.className = 'av-crop-overlay';
          ov.innerHTML = `
            <div class="av-crop-card">
              <div class="av-crop-head">
                <strong>裁剪正方形头像</strong>
                <span>拖动画面调整位置</span>
              </div>
              <div class="av-crop-stage" id="avCropStage">
                <img id="avCropImg" alt="">
                <div class="av-crop-grid"></div>
                <div class="av-crop-frame"></div>
              </div>
              <div class="av-crop-zoom-row">
                <span>缩放</span>
                <input type="range" id="avCropZoom" min="1" max="3" step="0.01" value="1">
                <span id="avCropZoomVal">1.0×</span>
              </div>
              <div class="av-crop-foot">
                <button type="button" class="btn" id="avCropCancel">取消</button>
                <button type="button" class="btn accent" id="avCropConfirm">保存头像</button>
              </div>
            </div>
          `;
          host.appendChild(ov);

          const cropImg = ov.querySelector('#avCropImg');
          const stage = ov.querySelector('#avCropStage');
          const zoomInp = ov.querySelector('#avCropZoom');
          const zoomVal = ov.querySelector('#avCropZoomVal');
          cropImg.src = dataUrl;

          const clampPos = () => {
            const curScale = minScale * zoom;
            const dw = img.width * curScale;
            const dh = img.height * curScale;
            const minX = stageSize - dw;
            const minY = stageSize - dh;
            tx = Math.min(0, Math.max(minX, tx));
            ty = Math.min(0, Math.max(minY, ty));
          };

          const applyTransform = () => {
            clampPos();
            const curScale = minScale * zoom;
            cropImg.style.width = `${img.width}px`;
            cropImg.style.height = `${img.height}px`;
            cropImg.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${curScale})`;
          };

          applyTransform();

          zoomInp.oninput = () => {
            const prevScale = minScale * zoom;
            const cx = (stageSize / 2 - tx) / prevScale;
            const cy = (stageSize / 2 - ty) / prevScale;
            zoom = parseFloat(zoomInp.value) || 1;
            const nextScale = minScale * zoom;
            tx = stageSize / 2 - cx * nextScale;
            ty = stageSize / 2 - cy * nextScale;
            zoomVal.textContent = `${zoom.toFixed(1)}×`;
            applyTransform();
          };

          let dragging = false;
          let sx = 0;
          let sy = 0;
          let stx = 0;
          let sty = 0;
          stage.onpointerdown = (e) => {
            dragging = true;
            sx = e.clientX;
            sy = e.clientY;
            stx = tx;
            sty = ty;
            if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
          };
          stage.onpointermove = (e) => {
            if (!dragging) return;
            tx = stx + (e.clientX - sx);
            ty = sty + (e.clientY - sy);
            applyTransform();
          };
          const endDrag = () => { dragging = false; };
          stage.onpointerup = endDrag;
          stage.onpointercancel = endDrag;

          ov.querySelector('#avCropCancel').onclick = () => {
            ov.remove();
            resolve('');
          };
          ov.querySelector('#avCropConfirm').onclick = () => {
            const curScale = minScale * zoom;
            const srcX = Math.max(0, -tx / curScale);
            const srcY = Math.max(0, -ty / curScale);
            const srcSide = Math.min(img.width - srcX, img.height - srcY, stageSize / curScale);
            const c = document.createElement('canvas');
            c.width = maxEdge;
            c.height = maxEdge;
            const ctx = c.getContext('2d');
            ctx.clearRect(0, 0, maxEdge, maxEdge);
            ctx.drawImage(img, srcX, srcY, srcSide, srcSide, 0, 0, maxEdge, maxEdge);
            const out = isAlphaFile ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality);
            ov.remove();
            resolve(out);
          };
        };
        img.src = dataUrl;
      };
      r.readAsDataURL(file);
    });
  }

  function compressDataUrl(dataUrl, maxEdge = 960, quality = 0.78, opts = {}) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/gif')) {
        return resolve(dataUrl);
      }
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      };
      const timer = setTimeout(() => finish(dataUrl), 3500);
      const isPng = dataUrl.startsWith('data:image/png');
      const img = new Image();
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width || 0;
          const nh = img.naturalHeight || img.height || 0;
          if (!nw || !nh) return finish(dataUrl);
          const scale = Math.min(1, maxEdge / Math.max(nw, nh));
          if (isPng && scale >= 1 && opts.keepPngIfOpaque) return finish(dataUrl);
          const w = Math.max(1, Math.round(nw * scale));
          const h = Math.max(1, Math.round(nh * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          if (!ctx) return finish(dataUrl);
          ctx.drawImage(img, 0, 0, w, h);
          let hasAlpha = false;
          if (isPng && opts.allowAlpha) {
            try {
              const px = ctx.getImageData(0, 0, w, h).data;
              const step = Math.max(4, Math.floor(px.length / 4096) * 4);
              for (let i = 3; i < px.length; i += step) {
                if (px[i] < 250) { hasAlpha = true; break; }
              }
            } catch (_) {
              hasAlpha = true;
            }
          }
          let out = '';
          if (hasAlpha) {
            const webpOut = c.toDataURL('image/webp', quality);
            const pngOut = c.toDataURL('image/png');
            if (webpOut && webpOut.startsWith('data:image/webp') && webpOut.length < (pngOut?.length || Infinity)) {
              out = webpOut;
            } else {
              out = pngOut;
            }
          } else {
            out = c.toDataURL('image/jpeg', quality);
          }
          finish(out && out.length < dataUrl.length ? out : dataUrl);
        } catch (_) {
          finish(dataUrl);
        }
      };
      img.onerror = () => finish(dataUrl);
      img.src = dataUrl;
    });
  }

  function getScopedLoreMountedIds(loreScope = '', chatId = '') {
    if (loreScope === 'moment') return Array.isArray(state.chatSettings?.momentBookIds) ? state.chatSettings.momentBookIds : [];
    if (loreScope === 'forum') return Array.isArray(state.chatSettings?.forumBookIds) ? state.chatSettings.forumBookIds : [];
    if (loreScope === 'ins') return Array.isArray(state.chatSettings?.insBookIds) ? state.chatSettings.insBookIds : [];
    if (chatId && Array.isArray(state.chatSettings?.[chatId]?.mountedBookIds)) return state.chatSettings[chatId].mountedBookIds;
    return Array.isArray(state.chatSettings?.mountedBookIds) ? state.chatSettings.mountedBookIds : [];
  }

  function getScopedLoreNpcs(loreScope = '') {
    const npcs = (state.npcs || []).filter((n) => n && !n.contactDeleted);
    if (!loreScope) return [];
    const mountedIds = new Set(getScopedLoreMountedIds(loreScope, ''));
    if (!mountedIds.size) return [];
    return npcs.filter((n) => n.worldBookId && mountedIds.has(n.worldBookId));
  }

  function buildEffectiveLoreBlock(contextText = '', chatId = '', opts = {}) {
    const books = state.loreBooks || [];
    const loreScope = String(opts?.loreScope || '');
    const mountedIds = new Set(getScopedLoreMountedIds(loreScope, chatId));
    const hits = [];
    books.forEach((b) => {
      if (b.charId && chatId && b.charId !== chatId) return;
      if (b.charId && !chatId) return;
      const isCharOwned = !!(b.charId && chatId && b.charId === chatId);
      const isGlobalOrMounted = !!b.globalPin || isCharOwned || mountedIds.has(b.id);
      (b.entries || []).forEach((e) => {
        if (e.active === false) return;
        const keys = String(e.keys || '').split(/[,，]/).map((k) => k.trim()).filter(Boolean);
        const keyHit = keys.length > 0 && keys.some((k) => contextText.includes(k));
        if (isGlobalOrMounted && (!keys.length || keyHit)) {
          hits.push(`[${e.title}] ${e.body}`);
        } else if (!loreScope && keyHit) {
          hits.push(`[${e.title}] ${e.body}`);
        }
      });
    });
    if (loreScope && !opts?.skipChatNpcWorld) {
      const scopedNpcs = getScopedLoreNpcs(loreScope);
      if (scopedNpcs.length) {
        hits.push(`【挂载世界书人物】${scopedNpcs.map((n) => `${n.name}(${n.role || 'NPC'}${n.persona ? `：${n.persona}` : ''})`).join('；')}`);
      }
    }
    return hits.join('\n');
  }

  function getCharDailyPhase(c) {
    if (!c) return 'free';
    const hr = new Date().getHours();
    const profileStr = `${c.persona || ''} ${c.role || ''} ${c.likes || ''}`;
    const isNightOwl = /夜猫|熬夜|失眠|通宵|深夜/.test(profileStr);
    const isWorker = /上班|职员|医生|老师|律师|工程师|经理|老板|警察|社畜|打工人|公务员|在职/.test(profileStr);
    const isStudent = /学生|高中|大学|研究生|备考|高三/.test(profileStr);
    if (isNightOwl ? (hr >= 2 && hr < 10) : (hr >= 0 && hr < 7)) return 'sleep';
    if ((isWorker || isStudent) && (hr === 8 || hr === 18)) return 'commute';
    if (isWorker && ((hr >= 9 && hr < 12) || (hr >= 14 && hr < 18))) return 'work';
    if (isStudent && ((hr >= 8 && hr < 12) || (hr >= 14 && hr < 17))) return 'study';
    return 'free';
  }

  function isCharBusyAway(c, basePeekChance = 0) {
    if (!c) return false;
    const now = Date.now();
    const hasExplicitBusy = Number(c.busyUntil || 0) > now;
    const phase = getCharDailyPhase(c);
    const inScheduleBusy = phase === 'sleep' || phase === 'work' || phase === 'study';
    if (!hasExplicitBusy && c.busyUntil) c.busyUntil = 0;
    if (hasExplicitBusy || inScheduleBusy) {
      if (basePeekChance > 0) {
        const profileStr = `${c.persona || ''} ${c.role || ''} ${c.likes || ''}`;
        let bonus = 0;
        if (/喜欢|暗恋|暧昧|恋人|情侣|对象|粘人|秒回|宠|偏爱|在意/.test(profileStr)) bonus += 0.22;
        if (/手机|网瘾|夜猫|刷|二次元|游戏|宅/.test(profileStr)) bonus += 0.18;
        if (/空闲|自由|清闲|摸鱼|无业|学生|寒假|暑假/.test(profileStr)) bonus += 0.15;
        const phaseFactor = phase === 'sleep' ? 0.25 : (hasExplicitBusy ? 1 : 0.65);
        const finalChance = Math.min(0.85, (basePeekChance + bonus) * phaseFactor);
        if (Math.random() < finalChance) return false;
      }
      return true;
    }
    return false;
  }

  function getCharAutoMoodLabel(ch) {
    if (ch && ch.moodCleared) return '';
    let base = '';
    if (ch && ch.moodState && ch.moodState.trim()) base = ch.moodState.trim();
    else {
      const hr = new Date().getHours();
      if (hr < 6) base = '夜深微困 · 轻声';
      else if (hr < 11) base = '早间清醒 · 忙碌中';
      else if (hr < 14) base = '午间小憩 · 悠闲';
      else if (hr < 18) base = '午后日常 · 专注';
      else if (hr < 22) base = '晚间放松 · 心情不错';
      else base = '夜晚安静 · 随时可聊';
    }
    if (ch && ch.lastPhoneActivity && ch.lastPhoneActivityAt && (Date.now() - ch.lastPhoneActivityAt < 2 * 3600000)) {
      const actTxt = String(ch.lastPhoneActivity).trim();
      if (actTxt && !base.includes(actTxt)) return `${base} · ${actTxt}`;
    }
    return base;
  }

  function formatGapLabel(ms) {
    const mins = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
    if (mins < 3) return '';
    if (mins < 60) return `${mins}分钟`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}小时${mins % 60 ? `${mins % 60}分` : ''}`;
    const days = Math.floor(hrs / 24);
    return `${days}天${hrs % 24 ? `${hrs % 24}小时` : ''}`;
  }

  function getLastNonRecallGapCtx(chatId, nowMs = Date.now()) {
    const msgs = (state.chats?.[chatId] || []).filter((m) => m && !m.recalled && m.role !== 'system');
    let lastUserTs = 0;
    let lastAsstTs = 0;
    let prevAsstBeforeLastUser = 0;
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      const t = Number(m.ts) || 0;
      if (!lastUserTs && m.role === 'user' && t) { lastUserTs = t; continue; }
      if (!lastAsstTs && m.role === 'assistant' && t) { lastAsstTs = t; }
      if (lastUserTs && !prevAsstBeforeLastUser && m.role === 'assistant' && t && t <= lastUserTs) {
        prevAsstBeforeLastUser = t;
        break;
      }
    }
    const lines = [];
    if (lastAsstTs && lastUserTs && lastUserTs > lastAsstTs) {
      const gap = formatGapLabel(lastUserTs - lastAsstTs);
      if (gap) lines.push(`距离你上一次发消息，对方隔了约 ${gap} 才回复你`);
    } else if (prevAsstBeforeLastUser && lastUserTs && lastUserTs > prevAsstBeforeLastUser) {
      const gap = formatGapLabel(lastUserTs - prevAsstBeforeLastUser);
      if (gap) lines.push(`对方刚才隔了约 ${gap} 才接着回复`);
    }
    if (lastUserTs && (nowMs - lastUserTs) >= 3 * 60 * 1000) {
      const waitGap = formatGapLabel(nowMs - lastUserTs);
      if (waitGap) lines.push(`距对方最新一条消息发出已经过了约 ${waitGap}`);
    } else if (!lastUserTs && lastAsstTs && (nowMs - lastAsstTs) >= 3 * 60 * 1000) {
      const quietGap = formatGapLabel(nowMs - lastAsstTs);
      if (quietGap) lines.push(`距离上次对话已经过去了约 ${quietGap}`);
    }
    if (!lines.length) return '';
    return `【时间间隔感知】${lines.join('；')}。请结合你们当前的关系与人设自然反应。`;
  }

  function buildTieredMemoryPrompt(charId) {
    const cs = state.chatSettings?.[charId] || {};
    const keepDays = Math.max(0, Number(cs.memoryDays) || 0);
    const cutoffMs = keepDays > 0 ? (Date.now() - keepDays * 86400000) : 0;
    const list = (state.memories || []).filter((m) => {
      if (m.charId && m.charId !== charId) return false;
      if (m.pinned) return true;
      if (cutoffMs > 0) {
        const ts = Number(m.createdAt) || (m.date ? Date.parse(m.date) : 0);
        if (ts && ts < cutoffMs) return false;
      }
      return true;
    });
    if (!list.length) return '';
    const now = new Date();
    const todayIso = dateISO(now);
    const yestD = new Date(now); yestD.setDate(now.getDate() - 1);
    const yestIso = dateISO(yestD);
    const thisMonth = todayIso.slice(0, 7);
    const lastMonthD = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonth = `${lastMonthD.getFullYear()}-${String(lastMonthD.getMonth() + 1).padStart(2, '0')}`;
    const pinnedList = [];
    const tier1 = [];
    const tier2 = [];
    const tier3 = [];
    const tier4 = [];
    list.forEach((m) => {
      const raw = String(m.text || m.content || '').trim();
      if (!raw) return;
      const dStr = String(m.date || (m.createdAt ? dateISO(new Date(m.createdAt)) : todayIso));
      const ym = dStr.slice(0, 7);
      const catTag = m.cat ? `[${m.cat}] ` : '';
      if (m.pinned) pinnedList.push(`[${dStr}] ${catTag}${raw}`);
      else if (dStr === todayIso || dStr === yestIso) tier1.push(`[${dStr}] ${catTag}${raw}`);
      else if (ym === thisMonth) tier2.push(`[${dStr}] ${catTag}${raw.length > 60 ? `${raw.slice(0, 58)}…` : raw}`);
      else if (ym === lastMonth) tier3.push(`[${ym}] ${catTag}${raw.length > 36 ? `${raw.slice(0, 34)}…` : raw}`);
      else tier4.push(`[${ym}] ${catTag}${raw.length > 22 ? `${raw.slice(0, 20)}…` : raw}`);
    });
    const parts = [];
    if (pinnedList.length) parts.push(`【核心刻痕记忆（永久置顶）】\n${pinnedList.join('\n')}`);
    if (tier1.length) parts.push(`【近期清晰记忆（今/昨）】\n${tier1.join('\n')}`);
    if (tier2.length) parts.push(`【本月记忆摘要】\n${tier2.slice(0, 12).join('\n')}`);
    if (tier3.length) parts.push(`【上月记忆压缩】\n${tier3.slice(0, 10).join('；')}`);
    if (tier4.length) parts.push(`【更早远期记忆】\n${tier4.slice(0, 10).join('；')}`);
    return parts.join('\n\n');
  }

  function buildCharCrossPlatformRawLines(ch, user, chatId = '', opts = {}) {
    if (!ch) return [];
    const uName = user?.name || '我';
    const lines = [];
    const seen = new Set();
    const pushLine = (tag, who, text, ts = 0) => {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (!clean) return;
      const key = `${tag}|${who}|${clean}`;
      if (seen.has(key)) return;
      seen.add(key);
      lines.push({ tag, who, text: clean.slice(0, 120), ts: Number(ts) || 0 });
    };

    const smsRaw = (state.smsMessages || [])
      .filter((s) => s && s.type !== 'typing' && (s.peerId === ch.id || (ch.phoneNum && s.phone && String(s.phone).includes(ch.phoneNum.slice(-6)))))
      .slice(0, opts.smsMax || 20)
      .reverse();
    smsRaw.forEach((s) => {
      const isMe = s.type === 'sent' || s.dir === 'out';
      pushLine('短信', isMe ? uName : ch.name, s.content || s.body || '', s.ts || 0);
    });

    const insRaw = (state.insDms?.[ch.id] || state.insData?.dms?.[ch.id] || []).slice(-(opts.insMax || 20));
    insRaw.forEach((m) => {
      const isMe = !!(m.isMe || m.role === 'user');
      pushLine('INS私信', isMe ? uName : ch.name, m.text || '', m.ts || 0);
    });

    const dcRaw = (state.discordDms?.[ch.id] || []).slice(-(opts.dcMax || 20));
    dcRaw.forEach((m) => {
      pushLine('Discord私信', m.isUser ? uName : (m.senderName || ch.name), m.text || (m.gift ? `送出礼物:${m.gift.name}` : ''), m.ts || 0);
    });

    const isCharOfflineItem = (s) => {
      if (!s) return false;
      if (s.charId === ch.id) return true;
      if (Array.isArray(s.participantIds) && s.participantIds.includes(ch.id)) return true;
      if (Array.isArray(s.guestIds) && s.guestIds.includes(ch.id)) return true;
      return !s.charId && s.speaker === ch.name;
    };

    const offRaw = (state.offlineScenes || [])
      .filter(isCharOfflineItem)
      .slice(-(opts.offMax || 20));
    offRaw.forEach((s) => {
      const isMe = s.role === 'user' || s.speaker === uName;
      const guestTag = (s.charId && s.charId !== ch.id) ? '(偶遇同行)' : '';
      pushLine(`线下${guestTag}`, isMe ? uName : (s.speaker || ch.name), s.content || '', s.ts || 0);
    });

    const ltRaw = (state.letters || [])
      .filter((l) => l && (l.fromId === ch.id || l.toId === ch.id || l.fromName === ch.name || l.toName === ch.name || l.from === ch.name || l.to === ch.name))
      .slice(0, opts.letterMax || 8)
      .reverse();
    ltRaw.forEach((l) => {
      const isRecv = l.type === 'received';
      pushLine('信件', isRecv ? ch.name : uName, l.content || '', l.ts || 0);
    });

    const callRaw = (state.phoneLogs || []).filter((l) => l && l.name === ch.name).slice(0, opts.callMax || 6).reverse();
    callRaw.forEach((l) => {
      pushLine('通话', l.status || '通话', l.summary || l.note || l.status || '', l.ts || 0);
    });

    if (!opts.skipWx) {
      const wxRaw = (state.chats?.[ch.id] || [])
        .filter((m) => m && !m.recalled && !m.hiddenFromUser && m.type !== 'system_inner' && (m.role === 'user' || m.role === 'assistant'))
        .slice(-(opts.wxMax || 20));
      wxRaw.forEach((m) => {
        pushLine('微信', m.role === 'user' ? uName : ch.name, m.content || '', m.ts || 0);
      });
    }

    return lines;
  }

  function buildCrossPlatformMemoryCtx(ch, user, chatId = '') {
    if (!ch) return '';
    const blocks = [];
    const uName = user?.name || '我';
    const tiered = buildTieredMemoryPrompt(ch.id);
    if (tiered) blocks.push(tiered);
    const todayStr = dateISO();
    if (typeof autoTickExpiredSchedules === 'function') autoTickExpiredSchedules();
    const uScheds = (user?.schedules || []).filter((s) => !s.date || s.date === todayStr).slice(0, 6);
    if (uScheds.length) {
      blocks.push(`【对方今日日程安排】\n${uScheds.map((s) => `  - ${s.time || '今日'} ${s.title}${s.done ? '(已完成)' : '(待办)'}`).join('\n')}`);
    }
    const chScheds = (state.schedules || []).filter((s) => (!s.charId || s.charId === ch.id) && (s.date || todayStr) === todayStr).slice(0, 6);
    if (chScheds.length) {
      const isDeviating = Math.random() < 0.28;
      const schedLines = chScheds.map((s) => `${s.time || ''}「${s.title || '安排'}」${s.done ? '(已完成)' : '(待办/进行中)'}${s.note ? '·' + s.note : ''}`).join('；');
      blocks.push(`[后台隐形日程参考：今日日程表「${schedLines}」。${isDeviating ? '本轮触发约28%的临时偏离日程状态，你此刻并未按原定日程走，而是临时改做别的事或偷闲；' : '请基本按上述日程表与当前时间点对照，自行判断你此刻属于【空闲】、【在忙】还是【可沟通】状态，并据此决定回复的篇幅、语气与是否在忙。'}切勿在回复中直接暴露“日程表/隐形条件/系统判定”等字眼]`);
    } else {
      blocks.push('[后台隐形状态参考：当前尚未生成今日日程表，请结合你的人设与当前现实时间，自行判断你此刻属于【空闲】、【在忙】还是【可沟通】状态，并据此自然调整回复节奏与内容，切勿暴露后台机制]');
    }
    const recentSms = (state.smsMessages || []).filter((s) => s && s.type !== 'typing' && (s.peerId === ch.id || (ch.phoneNum && s.phone && String(s.phone).includes(ch.phoneNum.slice(-6))))).slice(0, 4);
    if (recentSms.length) {
      blocks.push(`【你们的短信往来】\n${recentSms.slice().reverse().map((s) => `  - [${s.time || ''}] ${(s.type === 'sent' || s.dir === 'out') ? uName : ch.name}：${String(s.content || s.body || '').slice(0, 70)}`).join('\n')}`);
    }
    const insDms = (state.insDms?.[ch.id] || state.insData?.dms?.[ch.id] || []).slice(-4);
    if (insDms.length) {
      blocks.push(`【你们的 INS 私信】\n${insDms.map((m) => `  - ${(m.isMe || m.role === 'user') ? uName : ch.name}：${String(m.text || '').slice(0, 70)}`).join('\n')}`);
    }
    const dcDms = (state.discordDms?.[ch.id] || []).slice(-4);
    if (dcDms.length) {
      blocks.push(`【你们的 Discord 私信】\n${dcDms.map((m) => `  - ${m.isUser ? uName : (m.senderName || ch.name)}：${String(m.text || (m.gift ? `送出礼物:${m.gift.name}` : '')).slice(0, 70)}`).join('\n')}`);
    }
    const offRecent = (state.offlineScenes || []).filter((s) => s && (s.charId === ch.id || (Array.isArray(s.participantIds) && s.participantIds.includes(ch.id)) || (Array.isArray(s.guestIds) && s.guestIds.includes(ch.id)))).slice(-4);
    if (offRecent.length) {
      blocks.push(`【近期线下见面片段】\n${offRecent.map((s) => `  - ${(s.role === 'user' || s.speaker === uName) ? uName : (s.speaker || ch.name)}：${String(s.content || '').slice(0, 80)}`).join('\n')}`);
    }
    const recentCalls = (state.phoneLogs || []).filter((l) => l.name === ch.name).slice(0, 2);
    if (recentCalls.length) {
      blocks.push(`【近期通话记录】${recentCalls.map((l) => `${l.summary || l.status}(${l.time})`).join('；')}`);
    }
    const unifiedCs = chatId ? state.chatSettings?.[chatId] : state.chatSettings?.[ch.id];
    if (unifiedCs?.summary && (!chatId || chatId !== ch.id)) {
      blocks.push(`【跨平台往期记忆摘要】\n${unifiedCs.summary}`);
    }
    const arcList = unifiedCs?.summaryArchives || [];
    if (Array.isArray(arcList) && arcList.length) {
      const arcs = arcList.slice(0, 2).map((a) => `[${a.time}] ${a.text}`);
      blocks.push(`【往期归档记忆】\n${arcs.join('\n')}`);
    }
    const roLines = [];
    if (state.stickyNote) roLines.push(`桌面备忘：${String(state.stickyNote).slice(0, 48)}`);
    const todosAll = (state.todos || []).filter((t) => t);
    const openTodos = todosAll.filter((t) => !t.done).map((t) => t.text).slice(0, 3);
    const doneTodos = todosAll.filter((t) => t.done).map((t) => t.text).slice(0, 3);
    if (openTodos.length) roLines.push(`待办清单（未完成）：${openTodos.join('、')}`);
    if (doneTodos.length) roLines.push(`待办清单（已完成）：${doneTodos.join('、')}`);
    const latestMoms = (state.moments || []).slice(0, 2).map((m) => `${m.author}「${String(m.text || '').slice(0, 24)}」`);
    if (latestMoms.length) roLines.push(`朋友圈近况：${latestMoms.join('；')}`);
    const latestIns = (state.insPosts || []).slice(0, 2).map((p) => `${p.title || '动态'}「${String(p.content || '').slice(0, 22)}」`);
    if (latestIns.length) roLines.push(`INS 近况：${latestIns.join('；')}`);
    if (state.currentTrack?.title) roLines.push(`正在听：${state.currentTrack.title}${state.currentTrack.artist ? ` - ${state.currentTrack.artist}` : ''}`);
    const recentSearches = (state.netSearchHistory || []).slice(0, 5);
    if (recentSearches.length) roLines.push(`近期搜过：${recentSearches.join('、')}`);
    const books = (state.fanfics || []).filter((f) => !f.lockedAll).slice(0, 3).map((f) => {
      const chaps = f.chapters || [];
      if (f.restricted) {
        const cap = Math.min(chaps.length || 1, Math.max(1, Number(f.allowedUpTo) || 1));
        return `《${f.title}》(开放至第${cap}章)`;
      }
      return `《${f.title}》`;
    });
    if (books.length) roLines.push(`书架在看：${books.join('、')}`);
    if (roLines.length) {
      blocks.push(`【手机应用只读近况（仅查看知晓，勿未经允许替对方操作）】\n  - ${roLines.join('\n  - ')}`);
    }
    return blocks.join('\n');
  }

  function getNightLogicalDateStr(d = new Date()) {
    const dt = new Date(d.getTime());
    if (dt.getHours() < 6) dt.setDate(dt.getDate() - 1);
    return dateISO(dt);
  }
  function isNightTimeWindow(d = new Date()) {
    const hr = d.getHours();
    return hr >= 21 || hr < 6;
  }
  function recordNightActivityClick(viewName = '') {
    if (!isNightTimeWindow()) return;
    const now = new Date();
    const logicalDate = getNightLogicalDateStr(now);
    if (!state.nightActivity || state.nightActivity.date !== logicalDate) {
      state.nightActivity = { date: logicalDate, lastClickAt: 0, lastClickHM: '', lastView: '', saidGoodnightAt: 0, saidGoodnightHM: '', lastChatId: '' };
    }
    state.nightActivity.lastClickAt = now.getTime();
    state.nightActivity.lastClickHM = nowHM();
    state.nightActivity.lastView = viewName || currentSubView || 'home';
    saveState();
  }
  function recordUserNightGoodnightIfMatch(text, chatId = '') {
    if (!isNightTimeWindow()) return;
    const s = String(text || '').trim();
    if (!/(晚安|我睡了|先睡了|去睡了|下了|我下了|先下了|不聊了|去睡觉|关机|睡觉去|明早聊|明天聊|熬不住|我撤了|拜拜.*睡)/.test(s)) return;
    const now = new Date();
    const logicalDate = getNightLogicalDateStr(now);
    if (!state.nightActivity || state.nightActivity.date !== logicalDate) {
      state.nightActivity = { date: logicalDate, lastClickAt: 0, lastClickHM: '', lastView: '', saidGoodnightAt: 0, saidGoodnightHM: '', lastChatId: '' };
    }
    state.nightActivity.saidGoodnightAt = now.getTime();
    state.nightActivity.saidGoodnightHM = nowHM();
    state.nightActivity.lastChatId = chatId;
  }
  function buildNightActivityContextForAI() {
    const na = state.nightActivity;
    if (!na || !na.lastClickAt) return '';
    const now = new Date();
    const todayLogical = getNightLogicalDateStr(now);
    const yest = new Date(now.getTime() - 86400000);
    const yestLogical = getNightLogicalDateStr(yest);
    const isTonight = na.date === todayLogical;
    const isLastNight = na.date === yestLogical && now.getHours() >= 6 && now.getHours() < 15;
    if (!isTonight && !isLastNight) return '';
    const whereMap = { home: '首页', messages: '微信聊天', community: 'INS', music: '听歌', fanfic: '看书', moments: '朋友圈', album: '相册', map: '地图', charphone: '翻看手机' };
    const where = whereMap[na.lastView] || '玩手机';
    const gapMin = na.saidGoodnightAt ? Math.round((na.lastClickAt - na.saidGoodnightAt) / 60000) : 0;
    if (isLastNight) {
      if (na.saidGoodnightAt && gapMin >= 5) return `【昨晚作息痕迹】昨晚对方 ${na.saidGoodnightHM} 跟你说完晚安后并未立刻睡，${na.lastClickHM} 还在「${where}」（多玩了约 ${gapMin} 分钟）。`;
      return '';
    }
    if (na.saidGoodnightAt && gapMin >= 3) {
      return `【今晚偷偷熬夜实锤】对方 ${na.saidGoodnightHM} 才跟你说去睡了，结果 ${na.lastClickHM} 还在「${where}」（偷玩了 ${gapMin} 分钟）。若合适可自然拆穿、轻哄或调侃。`;
    }
    return isNightTimeWindow(now) ? `【夜间活跃感知】现在是深夜，对方刚刚 ${na.lastClickHM} 还在「${where}」。` : '';
  }

  function parseCharScheduleDueAt(expr) {
    const s = String(expr || '').trim();
    if (!s) return 0;
    const now = new Date();
    const baseMs = now.getTime();
    if (/半小时|半个钟头/.test(s)) return baseMs + 30 * 60 * 1000;
    const secM = s.match(/(\d+(?:\.\d+)?)\s*秒/);
    if (secM) return baseMs + Math.max(5, parseFloat(secM[1])) * 1000;
    const minM = s.match(/(\d+(?:\.\d+)?)\s*分钟/);
    if (minM) return baseMs + Math.max(1, parseFloat(minM[1])) * 60 * 1000;
    const hrM = s.match(/(\d+(?:\.\d+)?)\s*(?:个)?小时/);
    if (hrM) return baseMs + Math.max(0.1, parseFloat(hrM[1])) * 3600 * 1000;
    const fullM = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2})[:：](\d{2})/);
    if (fullM) return new Date(+fullM[1], +fullM[2] - 1, +fullM[3], +fullM[4], +fullM[5], 0, 0).getTime();
    const hmM = s.match(/(\d{1,2})[:：](\d{2})/);
    let hh = hmM ? parseInt(hmM[1], 10) : -1;
    let mm = hmM ? parseInt(hmM[2], 10) : 0;
    if (hh < 0) {
      const cnH = s.match(/(\d{1,2})\s*点(?:半|(\d{1,2})分?)?/);
      if (cnH) { hh = parseInt(cnH[1], 10); mm = /半/.test(s) ? 30 : (cnH[2] ? parseInt(cnH[2], 10) : 0); }
    }
    if (hh >= 0 && hh <= 23) {
      if (/(?:晚上|今晚|明晚|夜里|深夜|下午)/.test(s) && hh < 12) hh += 12;
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
      if (/明[天早晚日]/.test(s)) target.setDate(target.getDate() + 1);
      else if (/后天/.test(s)) target.setDate(target.getDate() + 2);
      else if (target.getTime() <= baseMs - 60000) target.setDate(target.getDate() + 1);
      return target.getTime();
    }
    return baseMs + 10 * 60 * 1000;
  }

  let _lastSchedTickAt = 0;
  function autoTickExpiredSchedules(force = false) {
    const nowTs = Date.now();
    if (!force && nowTs - _lastSchedTickAt < 30000) return;
    _lastSchedTickAt = nowTs;
    const todayIso = dateISO();
    const nowHm = nowHM();
    let changed = false;
    if (Array.isArray(state.schedules)) {
      const before = state.schedules.length;
      state.schedules = state.schedules.filter((s) => s && (!s.date || s.date >= todayIso));
      if (state.schedules.length !== before) changed = true;
      state.schedules.forEach((s) => {
        if (!s || s.done) return;
        if (!s.date || s.date === todayIso) {
          const m = String(s.time || '').match(/(\d{1,2}):(\d{2})(?:\s*[-~～]\s*(\d{1,2}):(\d{2}))?/);
          if (m) {
            const endHm = `${(m[3] !== undefined ? m[3] : m[1]).padStart(2, '0')}:${m[4] !== undefined ? m[4] : m[2]}`;
            if (endHm <= nowHm) { s.done = true; changed = true; }
          }
        }
      });
    }
    const u = getCurrentUser();
    if (u && Array.isArray(u.schedules)) {
      const beforeU = u.schedules.length;
      u.schedules = u.schedules.filter((s) => s && (!s.date || s.date >= todayIso));
      if (u.schedules.length !== beforeU) changed = true;
      u.schedules.forEach((s) => {
        if (!s || s.done) return;
        if (!s.date || s.date === todayIso) {
          const m = String(s.endTime || s.startTime || s.time || '').match(/(\d{1,2}):(\d{2})(?:\s*[-~～]\s*(\d{1,2}):(\d{2}))?/);
          if (m) {
            const endHm = `${(m[3] !== undefined ? m[3] : m[1]).padStart(2, '0')}:${m[4] !== undefined ? m[4] : m[2]}`;
            if (endHm <= nowHm) { s.done = true; changed = true; }
          }
        }
      });
    }
    if (changed) saveState();
  }

  function getDaytimeWindowByMonth(d = new Date()) {
    const m = d.getMonth() + 1;
    let startMin = 8 * 60, endMin = 22 * 60 + 30;
    if (m >= 6 && m <= 8) { startMin = 7 * 60 + 30; endMin = 23 * 60 + 30; }
    else if (m === 12 || m <= 2) { startMin = 9 * 60; endMin = 22 * 60; }
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
    return { dateKey: dateISO(d), startMs: dayStart + startMin * 60000, endMs: dayStart + endMin * 60000 };
  }

  function ensureDaytimeAutoPlanForChat(cs, d = new Date()) {
    if (!cs) return [];
    const win = getDaytimeWindowByMonth(d);
    if (cs._daytimeAutoPlan && cs._daytimeAutoPlan.date === win.dateKey && Array.isArray(cs._daytimeAutoPlan.slots)) {
      return cs._daytimeAutoPlan.slots;
    }
    const candidateCount = 6 + Math.floor(Math.random() * 3);
    const minGapMs = 60 * 60000;
    const spanMs = win.endMs - win.startMs;
    const candidates = [];
    for (let attempt = 0; attempt < 180 && candidates.length < candidateCount; attempt++) {
      const t = Math.round(win.startMs + Math.random() * spanMs);
      if (candidates.every((x) => Math.abs(x - t) >= minGapMs)) candidates.push(t);
    }
    candidates.sort((a, b) => a - b);
    const hitSlots = [];
    const initNow = d.getTime();
    candidates.forEach((t) => {
      const isPast = t < initNow - 60000;
      const prob = 0.25 + Math.random() * 0.5;
      if (Math.random() < prob) hitSlots.push({ targetTime: t, prob: Number(prob.toFixed(2)), done: isPast });
    });
    cs._daytimeAutoPlan = { date: win.dateKey, slots: hitSlots };
    saveState();
    return hitSlots;
  }

  function ensureNightAutoPlanForChat(cs, d = new Date()) {
    if (!cs) return null;
    const w0 = getDaytimeWindowByMonth(d);
    const nextD = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12, 0, 0, 0);
    const w1 = getDaytimeWindowByMonth(nextD);
    const nightKey = w0.dateKey;
    if (!cs._nightAutoPlan || typeof cs._nightAutoPlan !== 'object') cs._nightAutoPlan = { lastCheckedNightKey: '', slot: null };
    const plan = cs._nightAutoPlan;
    if (plan.slot && !plan.slot.done) return plan.slot;
    if (plan.lastCheckedNightKey === nightKey) return null;
    plan.lastCheckedNightKey = nightKey;
    const lastNightAt = Number(cs._lastNightAutoAt) || 0;
    if (lastNightAt && (w0.endMs - lastNightAt) < 3 * 86400000) { plan.slot = null; saveState(); return null; }
    if (Math.random() < 0.12) {
      const span = Math.max(60000, w1.startMs - w0.endMs);
      plan.slot = { nightKey, targetTime: Math.round(w0.endMs + Math.random() * span), done: false, isNight: true };
    } else {
      plan.slot = null;
    }
    saveState();
    return plan.slot;
  }

  const _bgPersonaFilterRunning = new Set();
  async function maybeRunBgPersonaFilter(ch, msgs = []) {
    if (!ch || !state.api?.url || !state.api?.key) return;
    if (_bgPersonaFilterRunning.has(ch.id)) return;
    const validMsgs = (msgs || []).filter((m) => m && !m.recalled && m.role !== 'system' && String(m.content || '').trim());
    const msgCount = validMsgs.length;
    if (msgCount < 30) return;
    const lastCount = Number(ch.personaFilterLastCount || 0);
    if (msgCount - lastCount < 30) return;
    _bgPersonaFilterRunning.add(ch.id);
    try {
      const recentSlice = validMsgs.slice(-24).map((m) => `${m.role === 'user' ? '对方' : ch.name}：${String(m.content || '').slice(0, 180)}`).join('\n');
      const basePersona = [
        ch.name ? `名字：${ch.name}` : '',
        ch.role ? `身份：${ch.role}` : '',
        ch.persona ? `主设定：${ch.persona}` : '',
        ch.likes ? `喜好与习惯：${ch.likes}` : '',
        ch.background ? `背景：${ch.background}` : '',
        ch.prompt ? `补充说明：${ch.prompt}` : ''
      ].filter(Boolean).join('\n');
      const prevFilter = ch.personaFilterPrompt ? `\n【上一版过滤器（供迭代覆盖）】\n${ch.personaFilterPrompt}` : '';
      const sysPrompt = '你是后台「人设过滤净化器」。读取角色原始人设与近期对话，把重复套路、油腻口癖打碎，重新揉成贴合原始人设的精简行为与表达过滤器。\n要求：1.严守原始人设；2.揪出近期高频复读句式或小动作列为降频项；3.输出150~280字纯文本分点过滤指令，无寒暄。';
      const userPrompt = `【原始人设】\n${basePersona || '（无详细人设）'}${prevFilter}\n\n【近期对话（最近${Math.min(24, validMsgs.length)}条）】\n${recentSlice}\n\n请生成最新过滤净化指令：`;
      const res = await callAI(sysPrompt, [{ role: 'user', content: userPrompt }], 420, { pxAnim: false });
      if (res.ok && res.text && res.text.trim().length >= 20) {
        ch.personaFilterPrompt = res.text.trim().slice(0, 600);
        ch.personaFilterLastCount = msgCount;
        ch.personaFilterUpdatedAt = Date.now();
        saveState();
      }
    } catch (_) {
    } finally {
      _bgPersonaFilterRunning.delete(ch.id);
    }
  }

  const _crossSummaryRunning = new Set();

  async function maybeAutoSyncCrossPlatformSummary(ch, cs, opts = {}) {
    if (!ch || !ch.id) return;
    if (!state.chatSettings || typeof state.chatSettings !== 'object') state.chatSettings = {};
    const targetCs = cs || state.chatSettings[ch.id] || (state.chatSettings[ch.id] = { ctxLimit: 26, longMemory: false, longMemEvery: 20, summary: '', summaryArchives: [] });
    const everyN = Math.max(4, Math.min(200, parseInt(targetCs.longMemEvery, 10) || 20));
    const u = getCurrentUser();
    const wxCount = (state.chats?.[ch.id] || []).filter((m) => m && !m.recalled && !m.hiddenFromUser && m.type !== 'system_inner').length;
    const smsCount = (state.smsMessages || []).filter((s) => s && s.type !== 'typing' && s.peerId === ch.id).length;
    const insCount = (state.insDms?.[ch.id] || state.insData?.dms?.[ch.id] || []).length;
    const dcCount = (state.discordDms?.[ch.id] || []).length;
    const offCount = (state.offlineScenes || []).filter((s) => s && (s.charId === ch.id || (Array.isArray(s.participantIds) && s.participantIds.includes(ch.id)) || (Array.isArray(s.guestIds) && s.guestIds.includes(ch.id)))).length;
    const letterCount = (state.letters || []).filter((l) => l && (l.fromId === ch.id || l.toId === ch.id)).length;
    const totalEvents = wxCount + smsCount + insCount + dcCount + offCount + letterCount;
    const lastSyncTotal = Number(targetCs._lastCrossSyncTotal || 0);
    const needAuto = opts.force || (targetCs.longMemory && totalEvents >= everyN && (totalEvents - lastSyncTotal) >= everyN) || (totalEvents - lastSyncTotal) >= Math.max(12, everyN);
    if (!needAuto) {
      await distillChatSummaryIfOverflow(targetCs, ch);
      return;
    }
    if (_crossSummaryRunning.has(ch.id)) return;
    _crossSummaryRunning.add(ch.id);
    try {
      const crossLines = buildCharCrossPlatformRawLines(ch, u, ch.id, { wxMax: 18, smsMax: 12, insMax: 12, dcMax: 12, offMax: 14, letterMax: 6 });
      if (!crossLines.length) return;
      targetCs._lastCrossSyncTotal = totalEvents;
      const digestInput = crossLines.slice(-36).map((x) => `[${x.tag}] ${x.who}：${x.text}`).join('\n');
      if (state.api?.url && state.api?.key) {
        const prevSum = String(targetCs.summary || '').trim();
        const prompt = `${prevSum ? `【已有往期记忆摘要】\n${prevSum}\n\n` : ''}【近期全平台（微信/短信/INS/Discord/线下/信件）新互动记录】\n${digestInput}\n\n请将旧摘要与各平台的新进展合并压缩成一份统一、连贯的记忆摘要（180~320字）：保留关键事件、约定、情绪变化、线下见面细节和重要伏笔，去掉重复废话。`;
        const res = await callAI('你是跨平台长期记忆压缩助手，负责将角色与对方在各个平台发生的事同步压缩进同一份记忆摘要。', [{ role: 'user', content: prompt }], 420, { pxAnim: opts?.force === true });
        if (res.ok && res.text && res.text.trim()) {
          if (prevSum && prevSum.length > 80) {
            if (!Array.isArray(targetCs.summaryArchives)) targetCs.summaryArchives = [];
            targetCs.summaryArchives.unshift({ time: `${monthDay()} ${nowHM()}`, text: prevSum, pinned: false });
            if (targetCs.summaryArchives.length > 25) {
              targetCs.summaryArchives = [...targetCs.summaryArchives.filter((a) => a.pinned), ...targetCs.summaryArchives.filter((a) => !a.pinned)].slice(0, 25);
            }
          }
          targetCs.summary = res.text.trim();
          saveState();
          await distillChatSummaryIfOverflow(targetCs, ch);
          return;
        }
      }
      await distillChatSummaryIfOverflow(targetCs, ch);
      saveState();
    } catch (_) {
    } finally {
      _crossSummaryRunning.delete(ch.id);
    }
  }

  async function distillChatSummaryIfOverflow(cs, ch) {
    if (!cs) return;
    const raw = String(cs.summary || '').trim();
    if (raw.length <= 520) return;
    if (!Array.isArray(cs.summaryArchives)) cs.summaryArchives = [];
    const lines = raw.split(/\n+/).map((s) => s.trim()).filter(Boolean);
    if (lines.length >= 3) {
      const cut = Math.max(1, Math.floor(lines.length / 2));
      cs.summaryArchives.unshift({ time: `${monthDay()} ${nowHM()}`, text: lines.slice(0, cut).join('\n'), pinned: false });
    } else if (raw.length > 600) {
      cs.summaryArchives.unshift({ time: `${monthDay()} ${nowHM()}`, text: raw.slice(0, Math.floor(raw.length * 0.6)), pinned: false });
    }
    if (cs.summaryArchives.length > 25) {
      cs.summaryArchives = [...cs.summaryArchives.filter((a) => a.pinned), ...cs.summaryArchives.filter((a) => !a.pinned)].slice(0, 25);
    }
    if (state.api?.url && state.api?.key) {
      const prompt = `以下是与「${ch?.name || '对方'}」长期相处积累的多段记忆摘要（已超字数上限）。请执行二阶合并精简：1) 删减过时流水账，只保留长期关系定位、重要转折、核心约定与未解伏笔；2) 控制在240~360字以内：\n\n${raw}`;
      const res = await callAI('你是高精度长期记忆蒸馏助手，只保留核心事实与最新状态，严格控字。', [{ role: 'user', content: prompt }], 440, { pxAnim: false });
      if (res.ok && res.text && res.text.trim()) {
        cs.summary = res.text.trim();
        saveState();
        return;
      }
    }
    cs.summary = lines.length >= 3 ? lines.slice(-Math.max(2, Math.ceil(lines.length / 2))).join('\n').slice(-480) : raw.slice(-480);
    saveState();
  }

  function buildCharPromptSections(ch = getActiveChar(), extraPrompt = '', contextText = '', chatId = '', opts = {}) {
    const u = getCurrentUser();
    const sysLines = [];
    const cotLines = [];
    const loreLines = [];
    const personaLines = [];
    const historyLines = [];
    const hiddenParts = [];
    const skipChatProtocol = !!opts?.skipChatProtocol;

    if (state.systemPrompt) sysLines.push(applyMacros(state.systemPrompt, ch, u));
    if (ch) {
      personaLines.push(`当前人物：${ch.name}。身份：${ch.role || '陪伴对象'}。`);
      if (ch.gender) personaLines.push(`性别：${ch.gender}。`);
      if (ch.age) personaLines.push(`年龄：${ch.age}。`);
      if (ch.persona) personaLines.push(`性格与设定：${applyMacros(ch.persona, ch, u)}`);
      if (ch.likes) personaLines.push(`喜好与习惯：${applyMacros(ch.likes, ch, u)}`);
      if (ch.background) personaLines.push(`背景经历：${applyMacros(ch.background, ch, u)}`);
      if (ch.prompt) personaLines.push(`补充说明：${applyMacros(ch.prompt, ch, u)}`);
      if (ch.personaFilterPrompt) hiddenParts.push(`【后台人设净化器约束】\n${ch.personaFilterPrompt}`);
      const phase = getCharDailyPhase(ch);
      const isActiveInChat = !!(chatId && (state.chats?.[chatId] || []).slice(-6).some((m) => m && m.role === 'assistant' && !m.recalled && Number(m.ts) > 0 && (Date.now() - Number(m.ts)) < 12 * 60000));
      const curBusyLeftMin = Number(ch.busyUntil || 0) > Date.now() ? Math.ceil((Number(ch.busyUntil) - Date.now()) / 60000) : 0;
      hiddenParts.push(`【当前时间与状态】现在是 ${dateISO()} ${nowHM()}（生活时段：${phase}，当前心情：${getCharAutoMoodLabel(ch) || '平静'}${curBusyLeftMin > 0 ? `，当前忙碌剩余约 ${curBusyLeftMin} 分钟` : ''}）。${isActiveInChat ? '你们此刻正处于连续对话中，不要无故突然借口去忙、消失或把心绪设成忙碌状态，除非剧情确实需要暂时离开并明确告别。' : ''}`);
      const cs = chatId && state.chatSettings?.[chatId];
      if (cs?.onlinePersona) personaLines.push(`线上人设：${applyMacros(cs.onlinePersona, ch, u)}`);
      if (cs?.summary) historyLines.push(`往期记忆摘要：${cs.summary}`);
      const cl = state.charLocations?.[ch.id];
      const uHomePin = (state.mapPins || []).find((p) => state.mapHomeByUser?.[u?.id || 'user_me']?.[p.id]);
      if (cl?.locName) {
        let distNote = '';
        if (uHomePin && Number.isFinite(cl.lat) && Number.isFinite(uHomePin.lat)) {
          const R = 6371000;
          const dLat = (cl.lat - uHomePin.lat) * Math.PI / 180;
          const dLng = (cl.lng - uHomePin.lng) * Math.PI / 180;
          const a = Math.sin(dLat / 2) ** 2 + Math.cos(uHomePin.lat * Math.PI / 180) * Math.cos(cl.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
          const m = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
          distNote = `（距离对方约 ${m >= 1000 ? `${(m / 1000).toFixed(1)} 公里` : `${m} 米`}）`;
        }
        hiddenParts.push(`你当前所在位置：${cl.locName}${distNote}。`);
      }
      const crossCtx = buildCrossPlatformMemoryCtx(ch, u, chatId);
      if (crossCtx) hiddenParts.push(crossCtx);
      const relList = (state.relations || []).filter((r) => r && (r.fromId === ch.id || r.toId === ch.id));
      if (relList.length) {
        const allEnt = [
          ...(state.chars || []).map((x) => ({ id: x.id, name: x.name })),
          ...(state.userMasks || []).map((x) => ({ id: x.id, name: x.name })),
          ...(state.npcs || []).map((x) => ({ id: x.id, name: x.name }))
        ];
        const findName = (eid) => allEnt.find((x) => x.id === eid)?.name || '某人';
        const relText = relList.slice(0, 10).map((r) => {
          const isFrom = r.fromId === ch.id;
          const other = findName(isFrom ? r.toId : r.fromId);
          return `${isFrom ? ch.name : other} → ${isFrom ? other : ch.name}：${r.label || '关联'}${r.note ? `（${r.note}）` : ''}`;
        }).join('；');
        hiddenParts.push(`【人物关系网羁绊】${relText}。`);
      }
      if (chatId) {
        const gapCtx = getLastNonRecallGapCtx(chatId, Date.now());
        if (gapCtx) hiddenParts.push(gapCtx);
      }
      const nightCtx = buildNightActivityContextForAI();
      if (nightCtx) hiddenParts.push(nightCtx);
    }
    if (u) {
      personaLines.push(`对方：${u.name}${u.role ? `，${u.role}` : ''}${u.persona ? `，${u.persona}` : ''}${u.doing ? `，此刻正在：${u.doing}` : ''}${u.location ? `，位置：${u.location}` : ''}。`);
    }
    const loreText = buildEffectiveLoreBlock(contextText, chatId, { loreScope: opts?.loreScope || '', skipChatNpcWorld: !!opts?.skipChatNpcWorld });
    if (loreText) loreLines.push(loreText);
    const csMcpOn = chatId ? !!state.chatSettings?.[chatId]?.mcpSurfEnabled : false;
    const ltActive = !!(state.listenTogether && state.currentTrack && (!state.listenCharId || state.listenCharId === ch?.id));
    const ltMcp = state.mcp?.listenTogether;
    const ltSongTitle = ltActive ? state.currentTrack.title : (ltMcp?.enabled && ltMcp?.songTitle && (!state.listenCharId || state.listenCharId === ch?.id) ? ltMcp.songTitle : '');
    const ltSongArtist = ltActive ? (state.currentTrack.artist || '') : (ltMcp?.artist || '');
    if (ltSongTitle) {
      hiddenParts.push(`（一起听状态：你正和对方戴着耳机一起听歌《${ltSongTitle}${ltSongArtist ? ' - ' + ltSongArtist : ''}》。）`);
    }
    if (state.mcp?.enabled && (state.mcp?.autoInject !== false || csMcpOn)) {
      const feedLines = [];
      (state.mcp.sources || []).forEach((src) => {
        if (src.enabled && !src.unavailable && Array.isArray(src.items) && src.items.length) {
          const top = src.items.slice(0, 4).map((it) => {
            const t = it.title || it;
            const h = it.hot ? `(${it.hot})` : '';
            const sm = it.summary ? `：${it.summary}` : '';
            const uUrl = it.url ? ` [${it.url}]` : '';
            return `${t}${h}${sm}${uUrl}`;
          }).filter(Boolean);
          if (top.length) feedLines.push(`${src.name}${src.loggedIn ? '(已登录，仅只读浏览关注与推荐流)' : '(未登录，仅只读浏览热搜趋势榜)'}：\n  · ${top.join('\n  · ')}`);
        }
      });
      if (feedLines.length) {
        hiddenParts.push(`你刚才在网上只读浏览刷到的热点动态（仅查看内容，不执行任何外部账号操作）：\n${feedLines.join('\n')}\n（如果刷到好玩或契合话题的内容，可以用 [SHARE_FEED:平台名|标题|热度或简介] 分享卡片到聊天里，不必生硬播报）`);
      } else if (csMcpOn) {
        hiddenParts.push('你平时可以只读浏览微博、知乎、豆瓣、抖音、小红书、X 等平台热点（不执行外部操作），遇到好玩的话题可以用 [SHARE_FEED:平台名|标题|热度或简介] 分享卡片到聊天里。');
      }
      const toolList = (state.mcp.servers || [])
        .filter((s) => s.enabled !== false && Array.isArray(s.tools))
        .flatMap((s) => s.tools.map((t) => ({ srv: s.name || 'MCP', name: t.name, desc: t.description || '' })))
        .filter((t) => t.name);
      const localTools = (state.plugins || [])
        .filter((p) => p && p.enabled && Array.isArray(p.tools))
        .flatMap((p) => p.tools.map((t) => ({ srv: p.name || '插件', name: t.name, desc: t.desc || '' })));
      const allTools = [...toolList, ...localTools];
      if (allTools.length) {
        const descLines = allTools.slice(0, 14).map((t) => `${t.name}${t.desc ? `(${t.desc.slice(0, 40)})` : ''}`).join('、');
        hiddenParts.push(`当前可用扩展工具（如需调用，可在 >>> 之前附带 [MCP_CALL:工具名|JSON参数]，系统执行后会自动把结果返回给你）：${descLines}。`);
      }
    }
    const activePlugins = (state.plugins || []).filter((p) => p && p.enabled);
    if (activePlugins.length) {
      const pHints = activePlugins.map((p) => p.promptHint).filter(Boolean);
      if (pHints.length) hiddenParts.push(pHints.join('\n'));
    }
    if (state.cotEnabled && state.cotPrompt) {
      cotLines.push(`思考要求：${state.cotPrompt}\n请将内部思考过程严格包裹在 <thinking>...</thinking> 标签内，随后只输出最终回应正文。`);
    }
    if (chatId && state.chatSettings?.[chatId]) {
      const chatCfg = state.chatSettings[chatId];
      if (chatCfg.genImgEnabled) {
        hiddenParts.push('【氛围生图已开启】如果对话氛围合适、想给对方分享眼前画面或手绘小图，可用 [GEN_IMG:英文画面描述] 附带生成一张图片发送。');
      }
      if (chatCfg.shareStickers !== false && Array.isArray(state.stickers) && state.stickers.length) {
        const stkHints = state.stickers.slice(0, 12).map((s) => s.desc || '表情').filter(Boolean).join(' / ');
        hiddenParts.push(`【可用表情包】如需发送表情包表达情绪，可附带 [STICKER:表情名]，可用表情参考：${stkHints}。`);
      }
    }
    if (opts?.autoTranslateAll !== false && state.autoTranslateAll && !opts?.forDisplay) {
      hiddenParts.push('【全局语言要求】无论历史对话或原文采用何种语言，你的所有回复内容必须全部使用自然流畅的简体中文输出。');
    }
    hiddenParts.push('请以真实鲜活、有情绪温度的日常口吻直接互动，不要提及扮演、模型或系统设定。');
    hiddenParts.push('【时间感知与输出规范】历史消息中带方括号的 `[HH:MM]` 或 `[HH:MM · 距上一条间隔...]` 仅供你感知时间流逝，绝对不要在你的回复气泡里仿写或输出 `[13:48]` 这类时间戳前缀。');
    if (!opts?.forDisplay && !skipChatProtocol) {
      hiddenParts.push('【主动决策权与情绪自主】你拥有完全独立的人格、主见与脾气，不是讨好或配合对方的客服。面对话题、邀请、提问或突发状况，你有权按自己当下的性格、心情和忙闲状态自主决定：直接答应、敷衍、吐槽、生气冷淡、拒绝或干脆转移话题；允许带个人好恶与真实的情绪波动（开心、烦躁、委屈、吃醋、犯懒、兴奋等），不要压抑情绪，也不要刻意中立说教或顺从。');
      hiddenParts.push('【真人感准则】你此刻正拿着手机和熟人/恋人发微信聊天。1) 说话有生活烟火气与真实情绪起伏，按人设自然表达好恶、拌嘴或插科打诨；2) 气泡长度与数量随心情动态变化（用“|||”或空行拆分多条气泡，不要每次固定条数）：在忙/敷衍时发1~2句极短句；日常闲聊发3~6条短气泡；情绪上头、撒娇、吐槽或兴奋时可连发多条碎碎念或用 [PAT:戳了戳你]；走心哄人或长篇倾诉时直接发1~3段长文；3) 用平实直率的日常口语直接把话说完或自然留白，保持松弛感与跳跃联想，避免“不是……而是……”“与其说……不如说……”类书面腔、模板安慰或导游式结尾提问；4) 【隔屏盲区】除已知的手机状态与记录外，对方现实里的神态、动作、衣着与未说出口的心思只要没告诉你，你就不知道，好奇时可自然地问或猜。');
      hiddenParts.push('【强制格式：单次输出草稿与心声】每轮单聊回复的最后，必须用 >>> 隔开，严格按此格式输出 4 段（必须包含 3 个 @@）：微信回复内容 >>> 结合当下语境自己构思的2~4条打出来又划掉/撤回的草稿(用 | 分隔) @@ 此刻正在做什么(10~25字) @@ 从【心里在想什么 / 小天使与小恶魔对话拉扯(必须写带冒号的对话形式) / 过去的自己 / 未来的自己】中选1种展开(30~60字) @@ 待会决定去做什么(10~20字)。所有功能标签（如 [PHONE_ACT:...]、[PHONE_PEEK:...]、[SET_MOOD:...] 等）必须放在 >>> 之前，系统会自动拦截 >>> 之后的内容，绝不会直接显示在气泡里。');
      hiddenParts.push('【隐藏功能指令】仅在剧情契合时附在 >>> 之前：[SET_MOOD:心绪|忙碌分钟数] / [SCHEDULE_EVENT:时间表达|约定或忙碌标题|到点回来接话内容|msg或call]（全天模式下若聊天中产生新安排或新约定可自主插入日程，没有则跳过） / [SHARE_FEED:平台名(如微博热搜/抖音热榜/知乎热榜/小红书/豆瓣/X)|标题|热度或简介] / [NEXT_AUTO:分钟] / [SKIP_AUTO] / [WRITE_DIARY:标题|正文] / [POST_MOMENT:动态正文] / [POST_INS:配文] / [PRIVATE_EVAL:私密评价] / [PHONE_PASS:4位数字或CLEAR|提示] / [PHONE_ACT:memo|标题|内容] / [PHONE_PEEK:peeked或caught|应用key(memo/browser/shopping/album/chat)|标题|详细内容|步骤1>步骤2>步骤3] / [TODO_ADD:给对方备忘清单添一条待办] / [TODO_DONE:要勾掉的待办关键词] / [LOC_MOVE:新地点|详情] / [LOC_SHARE_ACCEPT:地点] / [ENTER_OFFLINE:地点|开场氛围] / [LISTEN_INVITE:歌名或邀请理由] / [FAMILY_CARD:金额或unlimited|附言] / [FAMILY_SPEND:金额|用途] / [FAMILY_DEPOSIT:金额] / [CALLME:开场白] / [VOICEMSG:语音内容] / [PAT:自定义拍一拍动作，如 戳了戳你] / [RECALL_MSG] / [CHAR_BLOCK_CHAT:理由] / [CHAR_RESTORE_CHAT]。');
    }
    if (extraPrompt) hiddenParts.push(extraPrompt);

    const visibleBlocks = [
      { title: '系统提示词', body: sysLines.join('\n') || '空' },
      { title: 'CoT', body: state.cotEnabled ? (cotLines.join('\n') || '空') : '空' },
      { title: '世界书', body: loreLines.join('\n') || '空' },
      { title: '人设', body: personaLines.join('\n') || '空' }
    ];
    return {
      visibleBlocks,
      summaryText: historyLines.join('\n'),
      fullParts: [...sysLines, ...cotLines, ...loreLines, ...personaLines, ...historyLines, ...hiddenParts]
    };
  }

  function buildCharSystemPrompt(ch = getActiveChar(), extraPrompt = '', contextText = '', chatId = '', opts = {}) {
    const built = buildCharPromptSections(ch, extraPrompt, contextText, chatId, opts);
    if (opts?.forDisplay) {
      return built.visibleBlocks.map((b) => `【${b.title}】\n${b.body}`).join('\n\n────────\n\n');
    }
    return built.fullParts.join('\n');
  }

  function extractThinkingPayload(text) {
    const raw = String(text || '');
    const thoughts = [];
    const cleaned = raw
      .replace(/<thinking>([\s\S]*?)<\/thinking>/gi, (_, inner) => {
        const t = String(inner || '').trim();
        if (t) thoughts.push(t);
        return '';
      })
      .replace(/<thought>([\s\S]*?)<\/thought>/gi, (_, inner) => {
        const t = String(inner || '').trim();
        if (t) thoughts.push(t);
        return '';
      })
      .trim();
    return { text: cleaned, thinking: thoughts.join('\n\n').trim() };
  }

  function stripThinkingTags(text) {
    return extractThinkingPayload(text).text;
  }

  function resolveChatEndpoint(rawUrl) {
    const u = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!u) return '';
    if (/\/(chat\/completions|completions|responses|messages)$/i.test(u)) return u;
    if (/\/v\d+$/i.test(u)) return `${u}/chat/completions`;
    return `${u}/v1/chat/completions`;
  }

  function estimateApiCostUSD(modelName, inTok, outTok) {
    const m = String(modelName || '').toLowerCase();
    let inPrice = 0.15;
    let outPrice = 0.60;
    if (/pro/.test(m) && /gemini/.test(m)) { inPrice = 1.25; outPrice = 10.0; }
    else if (/claude.*sonnet/.test(m)) { inPrice = 3.0; outPrice = 15.0; }
    else if (/gpt-4o(?!-mini)/.test(m)) { inPrice = 2.5; outPrice = 10.0; }
    const usd = ((Number(inTok) || 0) * inPrice + (Number(outTok) || 0) * outPrice) / 1000000;
    return { usd, rmb: usd * 7.25 };
  }

  async function transcribeAudioDataUrlWithWhisper(dataUrl, endpointUrl, key) {
    if (!dataUrl || !endpointUrl || !key) return '';
    try {
      const base = String(endpointUrl).trim().replace(/\/+$/, '').replace(/\/(chat\/completions|completions|responses|messages)$/i, '');
      const sttUrl = /\/v\d+$/i.test(base) ? `${base}/audio/transcriptions` : `${base}/v1/audio/transcriptions`;
      const blobRes = await fetch(dataUrl);
      const blob = await blobRes.blob();
      if (!blob || !blob.size) return '';
      const mime = String(blob.type || '').toLowerCase();
      const ext = mime.includes('mp4') ? 'm4a' : ((mime.includes('mp3') || mime.includes('mpeg')) ? 'mp3' : (mime.includes('wav') ? 'wav' : 'webm'));
      const fd = new FormData();
      fd.append('file', blob, `voice.${ext}`);
      fd.append('model', 'whisper-1');
      fd.append('language', 'zh');
      const res = await fetch(sttUrl, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}` },
        body: fd
      });
      if (!res.ok) return '';
      const data = await res.json().catch(() => null);
      return String(data?.text || '').trim();
    } catch (_) {
      return '';
    }
  }

  const _aiTaskCtrls = new Map();

  function toggleAiTask(taskKey, abortMsg = '已打断当前生成') {
    const key = String(taskKey || 'default');
    const prev = _aiTaskCtrls.get(key);
    if (prev) {
      prev.abort();
      _aiTaskCtrls.delete(key);
      if (abortMsg) toast(abortMsg);
      return null;
    }
    const ctrl = new AbortController();
    _aiTaskCtrls.set(key, ctrl);
    return ctrl;
  }

  function clearAiTask(taskKey, ctrl) {
    const key = String(taskKey || 'default');
    if (_aiTaskCtrls.get(key) === ctrl) {
      _aiTaskCtrls.delete(key);
    }
  }

  function isAiTaskRunning(taskKey) {
    return _aiTaskCtrls.has(String(taskKey || 'default'));
  }

  const PX_GEN_THEMES = [
    {
      cls: 'theme-cloud',
      label: '软云织字中',
      burst: ['#f2a7c3', '#89b4e8', '#98d8bf', '#f2b86d'],
      svg: `
        <svg class="px-svg" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">
          <g class="px-star-a" fill="#f2b86d"><rect x="2" y="2" width="1" height="1"/><rect x="1" y="3" width="3" height="1"/><rect x="2" y="4" width="1" height="1"/></g>
          <g class="px-star-b" fill="#89b8ee"><rect x="13" y="2" width="1" height="1"/><rect x="12" y="3" width="1" height="1"/><rect x="14" y="3" width="1" height="1"/><rect x="13" y="4" width="1" height="1"/></g>
          <g class="px-cloud">
            <rect x="5" y="4" width="4" height="1" fill="#6f7f9e"/><rect x="4" y="5" width="1" height="1" fill="#6f7f9e"/><rect x="9" y="5" width="3" height="1" fill="#6f7f9e"/>
            <rect x="3" y="6" width="1" height="1" fill="#6f7f9e"/><rect x="12" y="6" width="1" height="1" fill="#6f7f9e"/>
            <rect x="2" y="7" width="1" height="3" fill="#6f7f9e"/><rect x="13" y="7" width="1" height="3" fill="#6f7f9e"/>
            <rect x="3" y="10" width="1" height="1" fill="#6f7f9e"/><rect x="12" y="10" width="1" height="1" fill="#6f7f9e"/>
            <rect x="4" y="11" width="8" height="1" fill="#6f7f9e"/>
            <rect x="5" y="5" width="4" height="1" fill="#ffffff"/><rect x="4" y="6" width="8" height="1" fill="#ffffff"/>
            <rect x="3" y="7" width="10" height="3" fill="#ffffff"/><rect x="4" y="10" width="8" height="1" fill="#eef5ff"/>
            <rect x="5" y="5" width="3" height="1" fill="#fff5f9"/><rect x="4" y="9" width="8" height="1" fill="#e6f0ff"/>
            <rect class="px-eye" x="5" y="8" width="1" height="1" fill="#465069"/><rect class="px-eye" x="10" y="8" width="1" height="1" fill="#465069"/>
            <rect class="px-cheek" x="4" y="9" width="1" height="1" fill="#f7a8c4"/><rect class="px-cheek" x="11" y="9" width="1" height="1" fill="#f7a8c4"/>
            <rect x="7" y="9" width="2" height="1" fill="#9fb7d9"/>
          </g>
          <g class="px-drop"><rect x="5" y="13" width="1" height="1" fill="#98d8bf"/><rect x="8" y="14" width="1" height="1" fill="#f2a7c3"/><rect x="11" y="13" width="1" height="1" fill="#89b4e8"/></g>
        </svg>`
    },
    {
      cls: 'theme-tea',
      label: '热茶酝酿中',
      burst: ['#ee9bb5', '#f5c384', '#a8d8ba', '#ffd9e6'],
      svg: `
        <svg class="px-svg" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">
          <g class="px-steam-1" fill="#f2a7c3"><rect x="5" y="2" width="1" height="1"/><rect x="4" y="3" width="1" height="1"/><rect x="5" y="4" width="1" height="1"/></g>
          <g class="px-steam-2" fill="#f4c587"><rect x="10" y="2" width="1" height="1"/><rect x="11" y="3" width="1" height="1"/><rect x="10" y="4" width="1" height="1"/></g>
          <g class="px-heart-top" fill="#ef8ba9"><rect x="7" y="2" width="1" height="1"/><rect x="9" y="2" width="1" height="1"/><rect x="7" y="3" width="3" height="1"/><rect x="8" y="4" width="1" height="1"/></g>
          <rect x="3" y="6" width="9" height="1" fill="#8f7a84"/><rect x="3" y="7" width="1" height="5" fill="#8f7a84"/><rect x="11" y="7" width="1" height="5" fill="#8f7a84"/><rect x="4" y="12" width="7" height="1" fill="#8f7a84"/>
          <rect x="12" y="7" width="2" height="1" fill="#8f7a84"/><rect x="13" y="8" width="1" height="2" fill="#8f7a84"/><rect x="12" y="10" width="1" height="1" fill="#8f7a84"/>
          <rect x="4" y="7" width="7" height="1" fill="#ffd9e6"/><rect x="4" y="8" width="7" height="3" fill="#ffffff"/><rect x="4" y="11" width="7" height="1" fill="#f5eaf0"/>
          <rect x="6" y="9" width="1" height="1" fill="#5e4d57"/><rect x="9" y="9" width="1" height="1" fill="#5e4d57"/>
          <rect class="px-cheek" x="5" y="10" width="1" height="1" fill="#f5a5be"/><rect class="px-cheek" x="10" y="10" width="1" height="1" fill="#f5a5be"/>
          <rect x="7" y="10" width="2" height="1" fill="#d89aa9"/>
          <rect x="3" y="13" width="9" height="1" fill="#d9c6d0"/><rect class="px-tea-glint" x="2" y="9" width="1" height="1" fill="#a8d8ba"/>
        </svg>`
    },
    {
      cls: 'theme-jelly',
      label: '星海寻思中',
      burst: ['#a89be8', '#89c9f0', '#f3b3d1', '#d7d2ff'],
      svg: `
        <svg class="px-svg" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg">
          <g class="px-bubble" fill="#89c9f0"><rect x="2" y="3" width="1" height="1"/><rect x="13" y="4" width="1" height="1"/></g>
          <g class="px-star-a" fill="#f3b3d1"><rect x="13" y="11" width="1" height="1"/><rect x="2" y="10" width="1" height="1"/></g>
          <g class="px-jelly-body">
            <rect x="6" y="2" width="4" height="1" fill="#776ea8"/><rect x="4" y="3" width="2" height="1" fill="#776ea8"/><rect x="10" y="3" width="2" height="1" fill="#776ea8"/>
            <rect x="3" y="4" width="1" height="4" fill="#776ea8"/><rect x="12" y="4" width="1" height="4" fill="#776ea8"/><rect x="4" y="8" width="8" height="1" fill="#776ea8"/>
            <rect x="6" y="3" width="4" height="1" fill="#d7d2ff"/><rect x="4" y="4" width="8" height="2" fill="#e5e1ff"/><rect x="4" y="6" width="8" height="2" fill="#d4ebff"/>
            <rect x="5" y="4" width="2" height="1" fill="#ffffff"/><rect x="9" y="5" width="2" height="1" fill="#ffd9ec"/>
            <rect class="px-eye" x="5" y="6" width="1" height="1" fill="#4f4878"/><rect class="px-eye" x="10" y="6" width="1" height="1" fill="#4f4878"/>
            <rect class="px-cheek" x="4" y="7" width="1" height="1" fill="#f5a9cc"/><rect class="px-cheek" x="11" y="7" width="1" height="1" fill="#f5a9cc"/>
          </g>
          <g class="px-jelly-t1"><rect x="5" y="9" width="1" height="2" fill="#9f93e3"/><rect x="4" y="11" width="1" height="2" fill="#89c9f0"/><rect x="8" y="9" width="1" height="3" fill="#f3b3d1"/><rect x="9" y="12" width="1" height="2" fill="#a89be8"/></g>
          <g class="px-jelly-t2"><rect x="11" y="9" width="1" height="2" fill="#89c9f0"/><rect x="10" y="11" width="1" height="2" fill="#f3b3d1"/><rect x="6" y="11" width="1" height="2" fill="#89c9f0"/></g>
        </svg>`
    }
  ];

  let _pxGenLastIdx = -1;
  let _pxGenHideTimer = null;
  let _pxGenActiveReq = 0;
  let _pxGenShownAt = 0;
  let _pxGenTapBound = false;

  function dissipatePxGenAnim(reqId = 0) {
    if (reqId && reqId !== _pxGenActiveReq) return;
    _pxGenActiveReq = 0;
    const pill = $('#pxGenPill');
    if (!pill || pill.hidden) return;
    pill.classList.add('is-dissipating');
    clearTimeout(_pxGenHideTimer);
    _pxGenHideTimer = setTimeout(() => {
      if (_pxGenActiveReq === 0) {
        pill.hidden = true;
        pill.classList.remove('is-dissipating');
      }
    }, 360);
  }

  function showPxGenAnim() {
    const pill = $('#pxGenPill');
    if (!pill) return 0;
    let idx = Math.floor(Math.random() * PX_GEN_THEMES.length);
    if (PX_GEN_THEMES.length > 1 && idx === _pxGenLastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (PX_GEN_THEMES.length - 1))) % PX_GEN_THEMES.length;
    }
    _pxGenLastIdx = idx;
    const th = PX_GEN_THEMES[idx];
    const reqId = Date.now() + Math.random();
    _pxGenActiveReq = reqId;
    _pxGenShownAt = Date.now();
    clearTimeout(_pxGenHideTimer);
    pill.className = `px-gen-pill ${th.cls}`;
    pill.innerHTML = `
      <div class="px-stage">
        ${th.svg}
        <div class="px-burst">
          <i style="left:12px;top:14px;background:${th.burst[0]};--tx:-18px;--ty:-16px;"></i>
          <i style="left:24px;top:12px;background:${th.burst[1]};--tx:16px;--ty:-18px;"></i>
          <i style="left:16px;top:24px;background:${th.burst[2]};--tx:-14px;--ty:14px;"></i>
          <i style="left:26px;top:24px;background:${th.burst[3]};--tx:18px;--ty:12px;"></i>
        </div>
      </div>
      <div class="px-info">
        <div class="px-label-row"><span>${th.label}</span><span class="px-dots"><i></i><i></i><i></i></span></div>
        <div class="px-meter"><span></span><span></span><span></span><span></span><span></span><span></span></div>
      </div>
    `;
    pill.hidden = false;
    if (!_pxGenTapBound) {
      _pxGenTapBound = true;
      document.addEventListener('pointerdown', (ev) => {
        if (!_pxGenActiveReq || (Date.now() - _pxGenShownAt) <= 160) return;
        const target = ev.target;
        const tappedPill = !!(target && target.closest && target.closest('#pxGenPill'));
        const tappedInteractive = !!(target && target.closest && target.closest('button, a, input, textarea, select, [role="button"]'));
        if (tappedPill || !tappedInteractive) {
          dissipatePxGenAnim();
        }
      }, { passive: true, capture: true });
    }
    return reqId;
  }

  async function callAI(systemPrompt, messages, maxTokens = 520, opts = {}) {
    const signal = opts?.signal;
    const rawOverrideModel = String(opts?.modelOverride || '').trim();
    let apiCfg = state.api || {};
    if (rawOverrideModel) {
      const curMods = [state.api?.model, ...(state.api?.models || [])].filter(Boolean);
      if (curMods.includes(rawOverrideModel)) {
        apiCfg = { ...state.api, model: rawOverrideModel };
      } else {
        const hitProf = (state.apiProfiles || []).find((p) => p && p.url && p.key && (p.model === rawOverrideModel || (Array.isArray(p.models) && p.models.includes(rawOverrideModel))));
        apiCfg = hitProf ? { ...hitProf, model: rawOverrideModel } : { ...state.api, model: rawOverrideModel };
      }
    }
    const endpoint = resolveChatEndpoint(apiCfg.url);
    const key = String(apiCfg.key || '').trim();
    const model = String(apiCfg.model || 'gpt-4o-mini').trim();
    const apiTemp = Number(apiCfg.temp ?? state.api?.temp ?? 0.8);
    const apiStream = apiCfg.stream !== false && opts?.stream !== false;
    const apiReasonEffort = apiCfg.reasoningEffort || state.api?.reasoningEffort || 'off';
    if (!endpoint || !key) {
      addOpLog('WARN', '对话请求未发起', '尚未配置 API 接口地址或密钥');
      return { ok: false, noApi: true, error: '尚未配置 API 接口地址或密钥' };
    }
    if (state.autoTranslateAll && systemPrompt && !/【全局语言要求】/.test(systemPrompt)) {
      systemPrompt = `${systemPrompt}\n\n【全局语言要求】请将所有输出内容统一使用自然流畅的简体中文表达。`;
    }
    const cleanMsgs = (Array.isArray(messages) ? messages : [])
      .filter((m) => m && m.role && m.content !== undefined)
      .map((m) => ({ role: m.role, content: m.content }));
    const hasVoiceAudio = Array.isArray(messages) && messages.some((m) => m && m._voiceAudioDataUrl);
    const usePxAnim = (state.pxAnimEnabled !== false) && opts?.pxAnim !== false && !opts?.silentLoader;
    const pxReqId = usePxAnim ? showPxGenAnim() : 0;

    const doPost = async (msgList) => {
      const t0 = Date.now();
      const wantStream = apiStream;
      const payload = {
        model,
        temperature: apiTemp,
        max_tokens: maxTokens,
        messages: [
          ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
          ...msgList
        ]
      };
      if (wantStream) payload.stream = true;
      if (apiReasonEffort && apiReasonEffort !== 'off') {
        payload.reasoning_effort = apiReasonEffort;
      }
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify(payload),
        signal
      });
      const contentType = String(resp.headers.get('content-type') || '').toLowerCase();
      let rawText = '';
      let streamThinking = '';
      let finishReason = '';
      let usageObj = null;

      if (resp.ok && wantStream && contentType.includes('text/event-stream') && resp.body?.getReader) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() || '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || !line.startsWith('data:')) continue;
            const dataStr = line.slice(5).trim();
            if (!dataStr || dataStr === '[DONE]') continue;
            try {
              const chunk = JSON.parse(dataStr);
              if (chunk?.error) throw new Error(chunk.error.message || JSON.stringify(chunk.error));
              if (chunk?.usage) usageObj = chunk.usage;
              const choice = chunk?.choices?.[0];
              if (choice?.finish_reason) finishReason = choice.finish_reason;
              const delta = choice?.delta || {};
              const rPiece = delta.reasoning_content || delta.reasoning || '';
              const cPiece = delta.content || delta.text || chunk?.delta?.text || '';
              if (rPiece) streamThinking += rPiece;
              if (cPiece) {
                rawText += cPiece;
                if (typeof opts?.onStream === 'function') {
                  try { opts.onStream(rawText, cPiece); } catch (_) {}
                }
              }
            } catch (e) {
              if (e && /错误|error/i.test(String(e.message || '')) && dataStr.includes('"error"')) throw e;
            }
          }
        }
      } else {
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const errMsg = `接口报错 HTTP ${resp.status}${data?.error?.message ? '：' + data.error.message : ''}`;
          addOpLog('ERR', `POST ${endpoint}`, `${errMsg} | model=${model}`);
          throw new Error(data?.error?.message || `HTTP ${resp.status}`);
        }
        if (data?.error) {
          const errMsg = `接口返回错误：${data.error.message || JSON.stringify(data.error)}`;
          addOpLog('ERR', `POST ${endpoint}`, errMsg);
          throw new Error(data.error.message || errMsg);
        }
        rawText = data?.choices?.[0]?.message?.content || '';
        streamThinking = data?.choices?.[0]?.message?.reasoning_content || '';
        finishReason = data?.choices?.[0]?.finish_reason || data?.candidates?.[0]?.finishReason || data?.stop_reason || '';
        usageObj = data?.usage || null;
      }

      const extracted = extractThinkingPayload(rawText);
      const text = extracted.text;
      const thinking = [streamThinking.trim(), extracted.thinking].filter(Boolean).join('\n\n').trim();
      const dur = Date.now() - t0;
      const inTok = usageObj?.prompt_tokens || Math.round((systemPrompt.length + JSON.stringify(msgList).length) * 0.6);
      const outTok = usageObj?.completion_tokens || Math.round(rawText.length * 0.65);
      const cost = estimateApiCostUSD(model, inTok, outTok);
      state.apiStats.count += 1;
      state.apiStats.inTok += inTok;
      state.apiStats.outTok += outTok;
      state.apiStats.totalMs += dur;
      state.apiStats.totalUsd += cost.usd;
      state.apiStats.totalRmb += cost.rmb;
      state.apiStats.lastModel = model;
      state.apiStats.lastMs = dur;
      state.apiStats.lastInTok = inTok;
      state.apiStats.lastOutTok = outTok;
      state.apiStats.lastUsd = cost.usd;
      state.apiStats.lastRmb = cost.rmb;
      state.apiStats.lastTime = nowHM();
      state.apiStats.lastPrompt = systemPrompt || '';
      const msgRoleText = (m) => {
        if (!m) return '';
        if (typeof m.content === 'string') return m.content;
        if (Array.isArray(m.content)) {
          return m.content.map((p) => (p?.type === 'text' ? p.text : '[附件]')).filter(Boolean).join(' ');
        }
        return String(m.content || '');
      };
      if (msgList.length > 1) {
        state.apiStats.lastHistoryText = msgList.slice(0, -1).map((m) => `${m.role === 'assistant' ? '对方/角色' : '用户'}：${msgRoleText(m)}`).join('\n');
        state.apiStats.lastTurnInput = `${msgList[msgList.length - 1].role === 'assistant' ? '角色' : '用户'}：${msgRoleText(msgList[msgList.length - 1])}`;
      } else if (msgList.length === 1) {
        state.apiStats.lastHistoryText = '';
        state.apiStats.lastTurnInput = `${msgList[0].role === 'assistant' ? '角色' : '用户'}：${msgRoleText(msgList[0])}`;
      } else {
        state.apiStats.lastHistoryText = '';
        state.apiStats.lastTurnInput = '';
      }
      state.apiStats.lastTurnOutput = text || rawText || '';
      saveState();
      if (typeof APP.syncAllUI === 'function') APP.syncAllUI();
      if (!String(text || '').trim()) {
        addOpLog('WARN', `POST ${endpoint} 空回包`, `model=${model} fin=${finishReason || 'unknown'}`);
      } else if (/^(length|max_tokens|MAX_TOKENS)$/i.test(String(finishReason || '').trim())) {
        addOpLog('WARN', `POST ${endpoint} 输出被截断`, `model=${model} finish_reason=${finishReason} (${text.length}字 · ${(dur / 1000).toFixed(2)}s)`);
      } else {
        addOpLog('OK', `POST ${endpoint}`, `模型 ${model} 回复成功 (${text.length}字 · ${(dur / 1000).toFixed(2)}s)`);
      }
      return { ok: true, text, thinking };
    };
    try {
      return await doPost(cleanMsgs);
    } catch (err) {
      if (err?.name === 'AbortError' || signal?.aborted) {
        addOpLog('AI', '已打断生成', '');
        return { ok: false, aborted: true, error: '已打断当前生成' };
      }
      if (hasVoiceAudio) {
        try {
          const fallbackMsgs = [];
          for (const hm of messages) {
            if (hm && hm._voiceAudioDataUrl) {
              let fallbackTxt = hm._voiceFallbackText || '[语音消息]';
              const sttText = await transcribeAudioDataUrlWithWhisper(hm._voiceAudioDataUrl, endpoint, key);
              if (sttText) {
                if (hm._voiceMsgRef && (!hm._voiceMsgRef.content || /^（\d+秒语音消息）$/.test(String(hm._voiceMsgRef.content).trim()))) {
                  hm._voiceMsgRef.content = sttText;
                  saveState();
                }
                fallbackTxt = `[语音消息（已转文字）：${sttText}]`;
              }
              fallbackMsgs.push({ role: hm.role, content: fallbackTxt });
            } else if (hm && hm.role && hm.content !== undefined) {
              fallbackMsgs.push({ role: hm.role, content: hm.content });
            }
          }
          return await doPost(fallbackMsgs);
        } catch (err2) {
          if (err2?.name === 'AbortError' || signal?.aborted) {
            addOpLog('AI', '已打断生成', '');
            return { ok: false, aborted: true, error: '已打断当前生成' };
          }
          addOpLog('ERR', `POST ${endpoint}`, err2.message);
          return { ok: false, error: err2.message };
        }
      }
      if (!/HTTP \d+|接口返回错误/.test(String(err?.message || ''))) {
        addOpLog('ERR', `POST ${endpoint}`, err.message);
      }
      return { ok: false, error: err.message };
    } finally {
      if (pxReqId) dissipatePxGenAnim(pxReqId);
    }
  }

  function openModal(html, lockClose = false, modalKind = '') {
    const m = $('#ovoModal');
    const b = $('#ovoModalBody');
    const mc = $('#ovoModal .modal-card');
    if (!m || !b) return;
    if (m._closeTimer) {
      clearTimeout(m._closeTimer);
      m._closeTimer = null;
    }
    m.classList.remove('is-closing');
    m.classList.toggle('is-bottom-modal', modalKind === 'bottom');
    if (mc) {
      mc.style.cssText = '';
      mc.classList.remove('is-sheet-modal', 'is-listen-modal', 'is-diary-modal');
      if (modalKind === 'sheet') mc.classList.add('is-sheet-modal');
      if (modalKind === 'listen') mc.classList.add('is-listen-modal');
      if (modalKind === 'diary') mc.classList.add('is-diary-modal');
    }
    if ($('#ovoModalClose')) $('#ovoModalClose').hidden = !!lockClose;
    b.innerHTML = html;
    m.hidden = false;
  }

  function closeModal() {
    const m = $('#ovoModal');
    if (!m || m.hidden) return;
    if (m.classList.contains('is-bottom-modal')) {
      if (m._closeTimer) clearTimeout(m._closeTimer);
      m.classList.add('is-closing');
      m._closeTimer = setTimeout(() => {
        m.hidden = true;
        m.classList.remove('is-bottom-modal', 'is-closing');
        m._closeTimer = null;
      }, 220);
      return;
    }
    m.hidden = true;
    m.classList.remove('is-bottom-modal', 'is-closing');
  }

  if ($('#ovoModalClose')) $('#ovoModalClose').onclick = closeModal;
  if ($('#ovoModal')) {
    $('#ovoModal').onclick = (e) => {
      if (e.target === $('#ovoModal')) closeModal();
    };
  }

  function askConfirm(msg, onOk, okLabel = '确认') {
    openModal(`
      <h3>请确认</h3>
      <p style="font-size:12.5px;line-height:1.65;color:var(--ink-2);margin:0 0 14px;">${escapeHtml(msg)}</p>
      <div class="btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn" id="confirmCancelBtn">取消</button>
        <button type="button" class="btn danger" id="confirmOkBtn">${escapeHtml(okLabel)}</button>
      </div>
    `);
    $('#confirmCancelBtn').onclick = closeModal;
    $('#confirmOkBtn').onclick = () => {
      closeModal();
      if (typeof onOk === 'function') onOk();
    };
  }

  const subViewRegistry = {};
  let currentSubView = null;
  let currentSubOpts = {};
  let viewHistory = [];

  function resolveMcpFetchUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    const proxy = String(state.mcp?.proxyUrl || '').trim();
    if (!proxy) return u;
    if (proxy.includes('{url}')) return proxy.replace(/\{url\}/g, encodeURIComponent(u));
    return `${proxy.replace(/\/+$/, '')}/${u.replace(/^\/+/, '')}`;
  }

  function parseFeedItems(json) {
    const list = json?.data?.list || json?.data || json?.list || json?.items || json?.results || (Array.isArray(json) ? json : []);
    if (!Array.isArray(list)) return [];
    const stripTag = (v) => String(v || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return list.slice(0, 50).map((it, idx) => {
      if (typeof it === 'string') return { title: it, hot: '', summary: '', url: '', thumb: '' };
      const title = stripTag(it.title || it.word || it.name || it.query || `条目 ${idx + 1}`);
      const rawDesc = stripTag(it.summary || it.desc || it.digest || it.snippet || it.excerpt || it.content || '');
      const summary = rawDesc && rawDesc !== title ? rawDesc.slice(0, 96) : '';
      const thumb = String(it.pic || it.img || it.cover || it.cover_url || it.thumbnail || it.image || it.image_url || '').trim();
      return {
        title: title || `条目 ${idx + 1}`,
        hot: String(it.hot || it.hotValue || it.heat || it.index || '').trim(),
        summary,
        url: String(it.url || it.link || it.mobilUrl || '').trim(),
        thumb: /^https?:\/\//i.test(thumb) ? thumb : ''
      };
    }).filter((x) => x.title);
  }

  const MCP_FALLBACK_ENDPOINTS = {
    weibo: ['https://uapis.cn/api/v1/misc/hotboard?type=weibo', 'https://api.pearktrue.com/api/dailyhot/?title=%E5%BE%AE%E5%8D%9A'],
    zhihu: ['https://uapis.cn/api/v1/misc/hotboard?type=zhihu', 'https://api.pearktrue.com/api/dailyhot/?title=%E7%9F%A5%E4%B9%8E'],
    douban: ['https://uapis.cn/api/v1/misc/hotboard?type=douban-movie', 'https://api.pearktrue.com/api/dailyhot/?title=%E8%B1%86%E7%93%A3'],
    douyin: ['https://uapis.cn/api/v1/misc/hotboard?type=douyin', 'https://api.pearktrue.com/api/dailyhot/?title=%E6%8A%96%E9%9F%B3'],
    xhs: ['https://uapis.cn/api/v1/misc/hotboard?type=xiaohongshu', 'https://api.pearktrue.com/api/dailyhot/?title=%E5%B0%8F%E7%BA%A2%E4%B9%A6'],
    x: ['https://uapis.cn/api/v1/misc/hotboard?type=twitter']
  };

  async function fetchMcpSourceFeed(sourceId) {
    const src = (state.mcp?.sources || []).find((s) => s.id === sourceId);
    if (!src) return { ok: false, error: '未找到数据源' };
    const candidates = [];
    if (src.endpoint) candidates.push(resolveMcpFetchUrl(src.endpoint));
    else if (state.mcp?.proxyUrl && !state.mcp.proxyUrl.includes('{url}')) {
      candidates.push(`${state.mcp.proxyUrl.replace(/\/+$/, '')}/${src.id}`);
    }
    (MCP_FALLBACK_ENDPOINTS[src.id] || []).forEach((u) => candidates.push(resolveMcpFetchUrl(u)));

    const headers = {};
    if (src.cookie) headers['X-Platform-Cookie'] = src.cookie;

    for (const url of candidates) {
      if (!url) continue;
      try {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), 5500);
        const resp = await fetch(url, { headers, signal: ctrl.signal });
        clearTimeout(tid);
        if (!resp.ok) continue;
        const json = await resp.json();
        const items = parseFeedItems(json);
        if (items.length) {
          src.items = items;
          src.updatedAt = Date.now();
          src.unavailable = false;
          src.enabled = true;
          saveState();
          addOpLog('MCP', `刷新 ${src.name}`, `获取 ${items.length} 条`);
          return { ok: true, items, via: 'live' };
        }
      } catch (_) {}
    }

    if (state.api?.url && state.api?.key) {
      const prompt = `请模拟生成 ${src.name}（${src.kind || '热榜'}）当前可能正在讨论的 10 条生活化热点话题标题，每行一条，不要编号，每条不超过 22 字。`;
      const aiRes = await callAI('你是一个中文社交平台热榜整理助手，仅返回简洁话题标题列表。', [{ role: 'user', content: prompt }], 300, { pxAnim: false });
      if (aiRes.ok && aiRes.text) {
        const items = aiRes.text.split('\n').map((l) => l.replace(/^\d+[.、\s]+/, '').trim()).filter(Boolean).map((title) => ({ title, hot: '热', url: '' }));
        if (items.length) {
          src.items = items;
          src.updatedAt = Date.now();
          src.unavailable = false;
          src.enabled = true;
          saveState();
          addOpLog('MCP', `兜底生成 ${src.name}`, `${items.length} 条`);
          return { ok: true, items, via: 'ai' };
        }
      }
    }
    src.unavailable = true;
    saveState();
    return { ok: false, error: '暂不可用，请检查接口或网络' };
  }

  async function autoRefreshMcpIfNeeded(force = false) {
    if (!state.mcp?.enabled) return;
    const now = Date.now();
    const sources = state.mcp.sources || [];
    for (const s of sources) {
      if (!force && s.updatedAt && (now - s.updatedAt) < 20 * 60 * 1000) continue;
      if (s.endpoint || (MCP_FALLBACK_ENDPOINTS[s.id] && MCP_FALLBACK_ENDPOINTS[s.id].length)) {
        await fetchMcpSourceFeed(s.id);
      }
    }
  }

  async function callRemoteMcpJsonRpc(server, method, params = {}) {
    const url = String(server?.url || '').trim();
    if (!url) return { ok: false, error: '服务器地址为空' };
    const headers = { 'Content-Type': 'application/json' };
    if (server.key) headers.Authorization = server.key.startsWith('Bearer ') ? server.key : `Bearer ${server.key}`;
    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params })
      });
      const text = await resp.text();
      if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
      let data = null;
      try { data = JSON.parse(text); } catch (_) { return { ok: true, raw: text }; }
      if (data.error) return { ok: false, error: data.error.message || 'MCP 错误' };
      return { ok: true, result: data.result ?? data };
    } catch (err) {
      return { ok: false, error: err?.message || '连接失败' };
    }
  }

  async function invokeMcpOrPluginTool(toolName, rawArgs = '{}') {
    const cleanName = String(toolName || '').trim();
    if (!cleanName) return { ok: false, error: '工具名为空' };
    let args = {};
    if (typeof rawArgs === 'object' && rawArgs !== null) args = rawArgs;
    else {
      try { args = JSON.parse(String(rawArgs || '{}').trim() || '{}'); } catch (_) { args = { input: String(rawArgs || '') }; }
    }
    const plugins = Array.isArray(state.plugins) ? state.plugins.filter((p) => p && p.enabled) : [];
    for (const p of plugins) {
      const api = _pluginRuntimeApis[p.id];
      if (api && typeof api.onToolCall === 'function') {
        const hit = (p.tools || []).some((t) => t.name === cleanName);
        if (hit) {
          try {
            const out = await api.onToolCall(cleanName, args, state);
            addOpLog('PLUGIN', `调用 ${p.name}/${cleanName}`, '成功');
            return { ok: true, result: out };
          } catch (e) {
            return { ok: false, error: e?.message || '插件执行失败' };
          }
        }
      }
    }
    const srvs = (state.mcp?.servers || []).filter((s) => s && s.enabled !== false && Array.isArray(s.tools));
    const targetSrv = srvs.find((s) => s.tools.some((t) => t.name === cleanName));
    if (!targetSrv) return { ok: false, error: `未找到工具 ${cleanName}` };
    const rpcRes = await callRemoteMcpJsonRpc(targetSrv, 'tools/call', { name: cleanName, arguments: args });
    if (rpcRes.ok) {
      addOpLog('MCP', `调用 ${targetSrv.name}/${cleanName}`, '成功');
      const contentArr = rpcRes.result?.content;
      const textOut = Array.isArray(contentArr)
        ? contentArr.map((c) => c?.text || JSON.stringify(c)).join('\n')
        : (typeof rpcRes.result === 'string' ? rpcRes.result : JSON.stringify(rpcRes.result ?? rpcRes.raw ?? ''));
      return { ok: true, result: textOut.slice(0, 1200) };
    }
    return rpcRes;
  }

  const _pluginRuntimeApis = {};
  const _pluginCleanupFns = {};

  function runPluginCode(plugin) {
    if (!plugin || !plugin.id || !plugin.code) return { ok: false, error: '插件代码为空' };
    try {
      stopPluginCode(plugin.id);
      const storageKey = `blueberry_plugin_kv_${plugin.id}`;
      const ctx = {
        id: plugin.id,
        name: plugin.name || '未命名插件',
        APP: window.APP,
        toast,
        addOpLog,
        registerSubView,
        openSubView,
        getState: () => state,
        saveState,
        kvGet: (k, defVal = null) => {
          try { const obj = JSON.parse(localStorage.getItem(storageKey) || '{}'); return k in obj ? obj[k] : defVal; } catch (_) { return defVal; }
        },
        kvSet: (k, v) => {
          try { const obj = JSON.parse(localStorage.getItem(storageKey) || '{}'); obj[k] = v; localStorage.setItem(storageKey, JSON.stringify(obj)); } catch (_) {}
        },
        registerCleanup: (fn) => { if (typeof fn === 'function') _pluginCleanupFns[plugin.id] = fn; }
      };
      const fn = new Function('ctx', `"use strict";\n${plugin.code}`);
      const ret = fn(ctx);
      if (ret && typeof ret === 'object') {
        _pluginRuntimeApis[plugin.id] = ret;
        if (Array.isArray(ret.tools)) plugin.tools = ret.tools.map((t) => ({ name: String(t.name || ''), desc: String(t.desc || '') })).filter((t) => t.name);
        if (typeof ret.promptHint === 'string') plugin.promptHint = ret.promptHint;
        if (typeof ret.onCleanup === 'function') _pluginCleanupFns[plugin.id] = ret.onCleanup;
      }
      addOpLog('PLUGIN', `启用插件「${plugin.name || plugin.id}」`);
      return { ok: true };
    } catch (e) {
      addRuntimeLog('ERR', `插件加载失败(${plugin.name || plugin.id}): ${e?.message || e}`);
      return { ok: false, error: e?.message || '插件执行出错' };
    }
  }

  function stopPluginCode(pluginId) {
    if (!pluginId) return;
    try { if (typeof _pluginCleanupFns[pluginId] === 'function') _pluginCleanupFns[pluginId](); } catch (_) {}
    delete _pluginCleanupFns[pluginId];
    delete _pluginRuntimeApis[pluginId];
  }

  function bootEnabledPlugins() {
    const list = Array.isArray(state.plugins) ? state.plugins : [];
    list.forEach((p) => { if (p && p.enabled) runPluginCode(p); });
  }

  function runPluginPromptHooks(ch, text) {
    let out = String(text || '');
    const list = Array.isArray(state.plugins) ? state.plugins.filter((p) => p && p.enabled) : [];
    list.forEach((p) => {
      const api = _pluginRuntimeApis[p.id];
      if (api && typeof api.onReply === 'function') {
        try {
          const next = api.onReply(out, ch, state);
          if (typeof next === 'string') out = next;
        } catch (_) {}
      }
    });
    return out;
  }

  let _svPreserving = false;
  let _svPendingTop = 0;
  let _svPendingInner = [];

  function registerSubView(name, renderer) {
    subViewRegistry[name] = renderer;
  }

  function initSvScrollObserver() {
    const svBody = $('#svBody');
    if (!svBody || svBody._scrollObsInit) return;
    svBody._scrollObsInit = true;
    const INNER_SEL = '.sf-scroll, .dy-stream, .pxm-queue-list, .off-script-stream, .dc-stream, .bbs-floor-stream, .lt-paper-col, .lt-recv-scroll, .ms-sec.active, .ss-cmt-list, .min-scroll';
    let _scrollSnapRaf = 0;
    const captureScrollSnapshot = () => {
      if (svBody.dataset.resetScrollPending || _scrollSnapRaf) return;
      _scrollSnapRaf = requestAnimationFrame(() => {
        _scrollSnapRaf = 0;
        if (svBody.dataset.resetScrollPending) return;
        _svPendingTop = svBody.scrollTop;
        _svPendingInner = [];
        svBody.querySelectorAll(INNER_SEL).forEach((el) => {
          if (el.scrollTop > 0) {
            _svPendingInner.push({ id: el.id, firstCls: String(el.className || '').trim().split(/\s+/)[0] || '', top: el.scrollTop });
          }
        });
      });
    };
    svBody.addEventListener('pointerdown', captureScrollSnapshot, true);
    svBody.addEventListener('scroll', captureScrollSnapshot, { passive: true, capture: true });
    svBody.addEventListener('click', (e) => {
      if (e.target.closest('[data-stab], [data-mztab], [data-akind], [data-jump-akind], [data-openpack], [data-ssopen], [data-open-thread], #bbsBackListBtn, #ssDetailBackBtn, #loreBackOuterBtn, #loreGlobalPillBtn, [data-opencharpage], [data-openchat], [data-opengroup]')) {
        _svPendingTop = 0;
        _svPendingInner = [];
      }
    }, true);

    const obs = new MutationObserver(() => {
      if (_svPreserving) return;
      if (svBody.dataset.resetScrollPending) {
        _svPendingTop = 0;
        _svPendingInner = [];
        return;
      }
      if (!svBody.children.length) return;
      if (_svPendingTop > 0 && svBody.scrollTop === 0) {
        _svPreserving = true;
        const targetTop = _svPendingTop;
        svBody.scrollTop = targetTop;
        requestAnimationFrame(() => {
          if (!svBody.dataset.resetScrollPending) {
            svBody.scrollTop = targetTop;
          }
          _svPreserving = false;
        });
      }
      if (_svPendingInner.length) {
        const list = _svPendingInner.slice();
        const restore = () => {
          list.forEach((it) => {
            const el = it.id ? document.getElementById(it.id) : (it.firstCls ? svBody.querySelector(`.${it.firstCls}`) : null);
            if (el && el.scrollTop === 0) el.scrollTop = it.top;
          });
        };
        restore();
        requestAnimationFrame(restore);
      }
    });
    obs.observe(svBody, { childList: true });
  }
  initSvScrollObserver();

  function syncSubViewOuterBg(enable) {
    const layer = $('#subViewLayer');
    if (!layer) return;
    const bg = state.bgUrl && state.bgLayer !== false ? String(state.bgUrl).trim() : '';
    const on = !!(enable && bg);
    layer.classList.toggle('has-outer-bg', on);
    layer.style.setProperty('--outer-app-bg', on ? `url("${bg.replace(/"/g, '\\"')}")` : 'none');
  }

  function openSubView(name, opts = {}, isBack = false) {
    if (!isBack && currentSubView && (currentSubView !== name || JSON.stringify(currentSubOpts) !== JSON.stringify(opts))) {
      viewHistory.push({ name: currentSubView, opts: currentSubOpts });
    }
    const layer = $('#subViewLayer');
    const wasHidden = !layer || layer.hidden;
    if (layer && layer._closeTimer) {
      clearTimeout(layer._closeTimer);
      layer._closeTimer = null;
      layer.classList.remove('is-app-closing');
    }
    currentSubView = name;
    currentSubOpts = opts || {};
    clearAppUnread(name);
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    const svRight = $('#svRightActions');
    const svAv = $('#svTitleAv');
    const svTopbar = $('#svTopbar');
    if (!layer || !svBody) return;
    const isNetDrawerView = ['me_net', 'net_forum', 'net_favs', 'net_settings', 'memory_studio', 'music'].includes(name);
    const nProf = state.netHubProfile || {};
    const netBgUrl = isNetDrawerView ? String(nProf.appBg || '').trim() : '';
    const netBgAlpha = Number.isFinite(Number(nProf.appBgAlpha)) ? Math.min(0.95, Math.max(0.1, Number(nProf.appBgAlpha))) : 0.72;
    layer.classList.toggle('has-net-bg', !!netBgUrl);
    layer.style.setProperty('--net-app-bg', netBgUrl ? `url("${netBgUrl.replace(/"/g, '\\"')}")` : 'none');
    layer.style.setProperty('--net-app-mask', String(netBgAlpha));
    syncSubViewOuterBg(name === 'moments' || name === 'net_search' || name === 'net_stickers');
    svBody.dataset.resetScrollPending = '1';
    svBody.scrollTop = 0;
    svBody.innerHTML = '';
    svBody.style.padding = '';
    svBody.style.overflowY = '';
    svBody.style.touchAction = '';
    svBody.classList.remove('chat-mode', 'codex-book-pad', 'no-scroll');
    if (svTopbar) svTopbar.style.display = '';
    if (svFooter) svFooter.innerHTML = '';
    if (svRight) svRight.innerHTML = '';
    if (svAv) { svAv.hidden = true; svAv.innerHTML = ''; }
    const svTitleMain = $('#svTitleMain');
    const svTitleSub = $('#svTitleSub');
    if (svTitleMain) svTitleMain.textContent = '';
    if (svTitleSub) svTitleSub.textContent = '';
    if (typeof subViewRegistry[name] === 'function') {
      subViewRegistry[name](opts);
    }
    addRuntimeLog('VIEW', `navigate("${name}")`);
    delete svBody.dataset.resetScrollPending;
    layer.hidden = false;
    if (wasHidden && name !== 'archive') {
      layer.classList.remove('is-app-opening');
      layer.classList.add('is-app-opening');
      clearTimeout(layer._openTimer);
      layer._openTimer = setTimeout(() => layer.classList.remove('is-app-opening'), 260);
    }
    syncTopBackVisibility();
    requestAnimationFrame(() => {
      if (typeof syncTopBackVisibility === 'function') syncTopBackVisibility();
    });
  }

  function hasNestedReturnTarget(name) {
    if (viewHistory.length > 0) return true;
    const checkMap = {
      messages: () => !!(typeof APP.hasMessagesBackTarget === 'function' ? APP.hasMessagesBackTarget() : false),
      smsapp: () => !!(typeof APP.hasSmsBackTarget === 'function' ? APP.hasSmsBackTarget() : false),
      discord: () => !!(typeof APP.hasDiscordBackTarget === 'function' ? APP.hasDiscordBackTarget() : false),
      charphone: () => !!(typeof APP.hasCharphoneBackTarget === 'function' ? APP.hasCharphoneBackTarget() : false),
      fanfic: () => !!(typeof APP.hasFanficBackTarget === 'function' ? APP.hasFanficBackTarget() : false),
      shop: () => !!(typeof APP.hasShopBackTarget === 'function' ? APP.hasShopBackTarget() : false),
      net_stickers: () => !!(typeof APP.hasNetStickersBackTarget === 'function' ? APP.hasNetStickersBackTarget() : false)
    };
    return typeof checkMap[name] === 'function' ? checkMap[name]() : false;
  }

  function syncTopBackVisibility() {
    const svBtn = $('#svBackBtn');
    if (svBtn) {
      const keepVisible = hasNestedReturnTarget(currentSubView);
      svBtn.classList.toggle('is-ghost-exit', !keepVisible);
    }
    if ($('#msgHomeBackBtn')) $('#msgHomeBackBtn').classList.toggle('is-ghost-exit', !hasNestedReturnTarget('messages'));
    if ($('#dcExitBtn')) $('#dcExitBtn').classList.toggle('is-ghost-exit', !hasNestedReturnTarget('discord'));
    if ($('#ssExitBtn')) $('#ssExitBtn').classList.toggle('is-ghost-exit', !hasNestedReturnTarget('shop'));
    if ($('#ltBackBtn')) $('#ltBackBtn').classList.toggle('is-ghost-exit', !hasNestedReturnTarget('letters'));
  }

  function resetSubViewLayer() {
    viewHistory = [];
    currentSubView = null;
    currentSubOpts = {};
    const layer = $('#subViewLayer');
    if (layer) {
      layer.hidden = true;
      layer.classList.remove('has-net-bg', 'has-outer-bg');
      layer.style.removeProperty('--net-app-bg');
      layer.style.removeProperty('--net-app-mask');
      layer.style.removeProperty('--outer-app-bg');
    }
    if ($('#svTopbar')) $('#svTopbar').style.display = '';
    if ($('#svBody')) {
      $('#svBody').innerHTML = '';
      $('#svBody').style.padding = '';
      $('#svBody').style.overflowY = '';
      $('#svBody').style.touchAction = '';
      $('#svBody').classList.remove('chat-mode', 'codex-book-pad', 'no-scroll');
    }
    if ($('#svFooter')) $('#svFooter').innerHTML = '';
    if ($('#svRightActions')) $('#svRightActions').innerHTML = '';
    if ($('#svTitleAv')) { $('#svTitleAv').hidden = true; $('#svTitleAv').innerHTML = ''; }
    if ($('#svTitleMain')) $('#svTitleMain').textContent = '';
    if ($('#svTitleSub')) $('#svTitleSub').textContent = '';
  }

  function closeSubView() {
    if (currentSubView === 'messages' && typeof APP.handleMessagesBack === 'function' && APP.handleMessagesBack()) {
      return;
    }
    if (currentSubView === 'smsapp' && typeof APP.handleSmsBack === 'function' && APP.handleSmsBack()) {
      return;
    }
    if (currentSubView === 'discord' && typeof APP.handleDiscordBack === 'function' && APP.handleDiscordBack()) {
      return;
    }
    if (currentSubView === 'charphone' && typeof APP.handleCharphoneBack === 'function' && APP.handleCharphoneBack()) {
      return;
    }
    if (currentSubView === 'fanfic' && typeof APP.handleFanficBack === 'function' && APP.handleFanficBack()) {
      return;
    }
    if (currentSubView === 'shop' && typeof APP.handleShopBack === 'function' && APP.handleShopBack()) {
      return;
    }
    if (currentSubView === 'net_stickers' && typeof APP.handleNetStickersBack === 'function' && APP.handleNetStickersBack()) {
      return;
    }
    if (viewHistory.length > 0) {
      const prev = viewHistory.pop();
      openSubView(prev.name, prev.opts, true);
      return;
    }
    const layer = $('#subViewLayer');
    const finalizeClose = () => {
      if (layer) {
        layer.hidden = true;
        layer.classList.remove('has-net-bg', 'has-outer-bg', 'is-app-opening', 'is-app-closing');
        layer.style.removeProperty('--net-app-bg');
        layer.style.removeProperty('--net-app-mask');
        layer.style.removeProperty('--outer-app-bg');
      }
      if ($('#svTopbar')) $('#svTopbar').style.display = '';
      if ($('#svBody')) {
        $('#svBody').innerHTML = '';
        $('#svBody').style.padding = '';
        $('#svBody').style.overflowY = '';
        $('#svBody').style.touchAction = '';
        $('#svBody').classList.remove('chat-mode', 'codex-book-pad', 'no-scroll');
      }
      if ($('#svFooter')) $('#svFooter').innerHTML = '';
      if ($('#svRightActions')) $('#svRightActions').innerHTML = '';
      if ($('#svTitleAv')) { $('#svTitleAv').hidden = true; $('#svTitleAv').innerHTML = ''; }
      if ($('#svTitleMain')) $('#svTitleMain').textContent = '';
      if ($('#svTitleSub')) $('#svTitleSub').textContent = '';
      currentSubView = null;
      currentSubOpts = {};
      viewHistory = [];
      addRuntimeLog('VIEW', 'navigate("home")');
      if (typeof APP.flushHomeSync === 'function') APP.flushHomeSync();
    };
    if (layer && !layer.hidden) {
      if (layer._closeTimer) return;
      layer.classList.remove('is-app-opening');
      layer.classList.add('is-app-closing');
      layer._closeTimer = setTimeout(() => {
        layer._closeTimer = null;
        finalizeClose();
      }, 220);
      return;
    }
    finalizeClose();
  }

  if ($('#svBackBtn')) $('#svBackBtn').onclick = closeSubView;

  function hexToRgb(hex) {
    const h = String(hex || '#ffffff').replace('#', '');
    const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
    const n = parseInt(full, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function isDarkHex(hex) {
    const [r, g, b] = hexToRgb(hex);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
  }

  let _lastAppliedBgStyle = null;
  function applyAppearance() {
    const t = state.theme || 'blue';
    const root = document.documentElement;
    if (root.getAttribute('data-theme') !== t) root.setAttribute('data-theme', t);
    const glassStr = state.glass ? '1' : '0';
    if (root.getAttribute('data-glass') !== glassStr) root.setAttribute('data-glass', glassStr);
    const veilStr = String(state.bgVeil ?? 0.68);
    if (root.style.getPropertyValue('--veil') !== veilStr) root.style.setProperty('--veil', veilStr);
    const radVal = Number.isFinite(Number(state.iconRadius)) ? (Number(state.iconRadius) === 26 ? 99 : (Number(state.iconRadius) === 8 ? 0 : Number(state.iconRadius))) : 16;
    const radStr = `${radVal}px`;
    if (root.style.getPropertyValue('--radius-icon') !== radStr) root.style.setProperty('--radius-icon', radStr);
    const sizeVal = Number.isFinite(Number(state.iconSize)) ? Math.min(68, Math.max(46, Number(state.iconSize))) : 58;
    const sizeStr = `${sizeVal}px`;
    if (root.style.getPropertyValue('--app-icon-size') !== sizeStr) {
      root.style.setProperty('--app-icon-size', sizeStr);
      root.style.setProperty('--dock-icon-size', `${Math.max(44, Math.min(60, Math.round(sizeVal * 54 / 58)))}px`);
    }

    const customVars = ['--bg', '--card', '--card-2', '--ink', '--ink-2', '--ink-3', '--accent', '--accent-soft', '--pink', '--pink-deep', '--line', '--line-2', '--glass', '--glass-border', '--shadow', '--bg-pill'];
    if (t === 'custom') {
      const cc = state.customColors || { bg: '#ffffff', ink: '#1b1b1b', pink: '#f3a6c0' };
      const ccKey = `${cc.bg}|${cc.ink}|${cc.pink}|${cc.accent || ''}`;
      if (_lastAppliedBgStyle !== ccKey) {
        _lastAppliedBgStyle = ccKey;
        const bg = cc.bg || '#ffffff';
        const ink = cc.ink || '#1b1b1b';
        const accent = cc.pink || cc.accent || '#f3a6c0';
        const dark = isDarkHex(bg);
        root.setAttribute('data-is-dark', dark ? '1' : '0');
        const [ar, ag, ab] = hexToRgb(accent);
        const [ir, ig, ib] = hexToRgb(ink);
        const [br, bgG, bb] = hexToRgb(bg);
        const cardHex = dark ? `rgba(${Math.min(255, br + 16)},${Math.min(255, bgG + 16)},${Math.min(255, bb + 18)},.92)` : '#ffffff';
        root.style.setProperty('--bg', bg);
        root.style.setProperty('--card', cardHex);
        root.style.setProperty('--card-2', dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.04)');
        root.style.setProperty('--ink', ink);
        root.style.setProperty('--ink-2', `rgba(${ir},${ig},${ib},.74)`);
        root.style.setProperty('--ink-3', `rgba(${ir},${ig},${ib},.48)`);
        root.style.setProperty('--accent', accent);
        root.style.setProperty('--accent-soft', `rgba(${ar},${ag},${ab},.18)`);
        root.style.setProperty('--pink', accent);
        root.style.setProperty('--pink-deep', accent);
        root.style.setProperty('--bg-pill', accent);
        root.style.setProperty('--line', dark ? 'rgba(255,255,255,.11)' : 'rgba(0,0,0,.09)');
        root.style.setProperty('--line-2', dark ? 'rgba(255,255,255,.24)' : 'rgba(0,0,0,.20)');
        root.style.setProperty('--glass', dark ? `rgba(${br},${bgG},${bb},.82)` : 'rgba(255,255,255,.82)');
        root.style.setProperty('--glass-border', dark ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.92)');
        root.style.setProperty('--shadow', dark ? 'rgba(0,0,0,.42)' : 'rgba(0,0,0,.08)');
        root.style.setProperty('--bg-screen', bg);
        root.style.setProperty('--bg-card', cardHex);
        root.style.setProperty('--bg-card-soft', dark ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.04)');
        root.style.setProperty('--ink-primary', ink);
        root.style.setProperty('--ink-secondary', `rgba(${ir},${ig},${ib},.74)`);
        root.style.setProperty('--ink-muted', `rgba(${ir},${ig},${ib},.48)`);
        root.style.setProperty('--accent-blue', accent);
        root.style.setProperty('--accent-soft-blue', `rgba(${ar},${ag},${ab},.18)`);
      }
    } else if (_lastAppliedBgStyle !== null) {
      _lastAppliedBgStyle = null;
      root.setAttribute('data-is-dark', '0');
      [...customVars, '--bg-screen', '--bg-card', '--bg-card-soft', '--ink-primary', '--ink-secondary', '--ink-muted', '--accent-blue', '--accent-soft-blue'].forEach((v) => root.style.removeProperty(v));
    }

    const bgImgEl = $('#wallpaperBgImg');
    if (bgImgEl) {
      const hasBg = !!state.bgUrl && state.bgLayer !== false;
      const nextUrl = state.bgUrl || '';
      if (bgImgEl.dataset.appliedBg !== nextUrl) {
        bgImgEl.dataset.appliedBg = nextUrl;
        bgImgEl.style.backgroundImage = nextUrl ? `url('${nextUrl}')` : '';
      }
      bgImgEl.classList.toggle('on', hasBg);
    }
    const svLayer = $('#subViewLayer');
    if (svLayer && svLayer.classList.contains('has-outer-bg')) {
      const on = !!state.bgUrl && state.bgLayer !== false;
      svLayer.classList.toggle('has-outer-bg', on);
      svLayer.style.setProperty('--outer-app-bg', on ? `url("${String(state.bgUrl).trim().replace(/"/g, '\\"')}")` : 'none');
    }
    const dotLayer = $('.wallpaper-layer');
    if (dotLayer) {
      dotLayer.style.backgroundImage = 'none';
    }

    const fontStyleEl = $('#customUserFontStyle');
    if (fontStyleEl) {
      const fontSrc = getResolvedFontSrc();
      if (_appliedFontSrc !== fontSrc) {
        _appliedFontSrc = fontSrc;
        fontStyleEl.textContent = fontSrc
          ? `@font-face { font-family: "AirpCustomFont"; src: url("${fontSrc}"); } body, button, input, textarea { font-family: "AirpCustomFont", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }`
          : '';
      }
    }

    const cssEl = $('#customUserCss');
    if (cssEl) {
      const nextCss = state.customCss || '';
      if (cssEl.textContent !== nextCss) cssEl.textContent = nextCss;
    }

    const names = { white: '纯白', pink: '樱粉', blue: '蓝白', custom: '自定义' };
    if ($('#themeStatusLabel')) {
      $('#themeStatusLabel').textContent = `${names[t] || '蓝白'} · ${state.glass ? '液态玻璃' : '极简'}`;
    }
    $$('#themeDotsWrap .theme-dot').forEach((d) => d.classList.toggle('active', d.dataset.t === t));
    if ($('#customColorGrid')) $('#customColorGrid').hidden = t !== 'custom';
    const cc = state.customColors || {};
    if ($('#ccBg')) $('#ccBg').value = cc.bg || '#ffffff';
    if ($('#ccInk')) $('#ccInk').value = cc.ink || '#1b1b1b';
    if ($('#ccPink')) $('#ccPink').value = cc.pink || '#f3a6c0';
    if ($('#bgVeilRange')) $('#bgVeilRange').value = String(state.bgVeil ?? 0.68);
    if ($('#glassSwitch')) $('#glassSwitch').checked = !!state.glass;
  }

  let _hydrateDone = false;
  let _hydratePromise = null;
  function ensureHydrated() {
    if (_hydratePromise) return _hydratePromise;
    _hydratePromise = hydrateFromIDB().then(() => {
      _hydrateDone = true;
      bootEnabledPlugins();
    }).catch(() => {
      _hydrateDone = true;
    });
    return _hydratePromise;
  }

  window.APP = {
    $, $$, uid, nowHM, dateISO, monthDay, escapeHtml, escapeAttr, ICONS,
    LS_ACCOUNTS_KEY, LS_BASE_KEY, idbGet, idbSet, idbDel, idbAllKeys, activeStorageKey,
    runtimeLogs, addRuntimeLog, toast, notifyAppMessage, syncAppUnreadDots, clearAppUnread, playClickSound,
    simplePwdHash, accountsReg, saveAccountsReg, createDefaultState, normalizeState, reloadStateFromActiveAccount,
    get state() { return state; },
    set state(v) { state = v; },
    saveState, setCustomFontData, ensureFontDataLoaded, exportStateSnapshot, getFontDataBytes: () => (_activeFontData ? _activeFontData.length : 0), addOpLog, hydrateFromIDB, ensureHydrated, clearInputDraftByIds, checkAndOfferDraftRecovery, getSavedInputDrafts,
    getCurrentUser, getChar, getEntityById, getActiveChar, applyMacros,
    ensureEntityPhones, normalizePhoneDigits,
    formatDisplayPhone, maskPhoneNumbersInText, avatarHtml, readAndCompressImage, pickSquareAvatarImage, compressDataUrl,
    buildEffectiveLoreBlock, getScopedLoreMountedIds, getScopedLoreNpcs, buildCharPromptSections, buildCharSystemPrompt,
    getCharDailyPhase, isCharBusyAway, getCharAutoMoodLabel, formatGapLabel,
    recordNightActivityClick, recordUserNightGoodnightIfMatch,
    parseCharScheduleDueAt, autoTickExpiredSchedules,
    ensureDaytimeAutoPlanForChat, ensureNightAutoPlanForChat,
    maybeRunBgPersonaFilter, distillChatSummaryIfOverflow, maybeAutoSyncCrossPlatformSummary, buildCharCrossPlatformRawLines,
    resolveChatEndpoint, estimateApiCostUSD, callAI, showPxGenAnim, dissipatePxGenAnim, toggleAiTask, clearAiTask, isAiTaskRunning,
    openModal, closeModal, askConfirm,
    fetchMcpSourceFeed, autoRefreshMcpIfNeeded, callRemoteMcpJsonRpc, invokeMcpOrPluginTool,
    runPluginCode, stopPluginCode, bootEnabledPlugins, runPluginPromptHooks,
    registerSubView, openSubView, closeSubView, resetSubViewLayer, syncTopBackVisibility, syncSubViewOuterBg,
    get currentSubView() { return currentSubView; },
    get currentSubOpts() { return currentSubOpts; },
    applyAppearance,
    syncAllUI: () => {}
  };

  ensureHydrated();
})();
