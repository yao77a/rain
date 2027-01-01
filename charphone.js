(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, escapeHtml, escapeAttr, toast, openModal, closeModal } = A;

  const charPhoneUnlocked = {};
  const charPhoneSessionBat = {};
  let charPhoneApp = 'home';
  let charPhoneChatPeerId = '';
  let charPhoneSmsThreadKey = '';
  let charPhoneMailKey = '';
  let charPhoneNoteKey = '';
  let charPhoneExpandMsgs = false;
  let charPhoneMissedOnly = false;
  let charPhoneLiveTimer = null;

  function cleanLegacyCharPhoneStubs(cpData) {
    if (!cpData || cpData._legacyAmbientCleanedV5) return;
    if (!Array.isArray(cpData.sms)) cpData.sms = [];
    if (!Array.isArray(cpData.calls)) cpData.calls = [];
    if (!Array.isArray(cpData.mail)) cpData.mail = [];
    if (!Array.isArray(cpData.memo)) cpData.memo = [];
    if (!Array.isArray(cpData.browser)) cpData.browser = [];
    if (!cpData.relThreads || typeof cpData.relThreads !== 'object') cpData.relThreads = {};

    const isSeededItem = (item, extraRe) => {
      if (!item || typeof item !== 'object') return true;
      if (item.fromAi) return false;
      const txt = [item.title, item.sender, item.subject, item.body, item.url].filter(Boolean).join(' ');
      if (extraRe && extraRe.test(txt)) return true;
      return !item.id;
    };

    cpData.sms = cpData.sms.filter((s) => !isSeededItem(s, /10086|中国移动|顺丰速运|丰巢柜|482910|招商银行|美团外卖/));
    cpData.mail = cpData.mail.filter((m) => !isSeededItem(m, /Apple Store|iCloud\+|MK90281374|航班与行程|登机牌|候机区|团队周报|系统例行/));
    cpData.calls = cpData.calls.filter((c) => !isSeededItem(c, /外卖|快递|物业|公司前台|未知号码/));
    cpData.memo = cpData.memo.filter((m) => !isSeededItem(m, /今日待办|购物清单|灵感碎片|周末计划|买牛奶/));
    cpData.browser = cpData.browser.filter((b) => !isSeededItem(b, /weather\.com|zhihu\.com|bilibili\.com|apple\.com|taobao\.com|github\.com|周末去哪儿/));

    delete cpData._legacyAmbientCleaned;
    delete cpData._legacyAmbientCleanedV2;
    delete cpData._legacyAmbientCleanedV3;
    delete cpData._legacyAmbientCleanedV4;
    cpData._legacyAmbientCleanedV5 = true;
    A.saveState();
  }

  function getCharRealData(ch) {
    if (!A.state.charPhoneData) A.state.charPhoneData = {};
    if (!A.state.charPhoneData[ch.id]) {
      A.state.charPhoneData[ch.id] = {
        memo: [],
        browser: [],
        album: [],
        sms: [],
        calls: [],
        mail: [],
        relThreads: {}
      };
    }
    const cpData = A.state.charPhoneData[ch.id];
    const u = A.getCurrentUser();

    const formatCharPhoneMsgPreview = (m) => {
      if (!m) return '';
      if (m.recalled) return '[对方撤回了一条消息]';
      const raw = String(m.content || '').trim();
      if (m.type === 'sticker' || /^\[STICKER(?::|：|\s|$)/i.test(raw)) {
        const sName = String(m.stickerName || raw.replace(/^\[?STICKER[:：\s]*/i, '').replace(/\]$/, '')).split(/[；;]/)[0].trim();
        return sName ? `[表情包：${sName}]` : '[表情包]';
      }
      if (/^\[(?:VOICE_CALL|CALL_END|语音通话)[^\]]*\]$/i.test(raw) || /语音通话结束|未接通语音|语音通话/.test(raw)) {
        const cTxt = raw.replace(/^\[?(?:VOICE_CALL|CALL_END|语音通话)(?:\s*[·:：]\s*|\s+)?/i, '').replace(/\]$/, '').trim();
        return cTxt ? `[语音聊天] ${cTxt}` : '[语音聊天]';
      }
      if (m.type === 'voicemsg' || m.type === 'voice' || /^\[(?:VOICEMSG|VOICE|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*[^\]]*\]$/i.test(raw)) {
        const vTxt = String(m.voiceText || raw).replace(/^\[?(?:VOICEMSG|VOICE|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*/i, '').replace(/\]$/, '').trim();
        return vTxt ? `[语音聊天] ${vTxt}` : '[语音聊天]';
      }
      if (m.role === 'system' || m.type === 'system') {
        if (/^\[PAT[:：]/i.test(raw)) return `[拍一拍] ${raw.replace(/^\[PAT[:：]\s*/i, '').replace(/\]$/, '').trim()}`;
        if (raw.includes('拍了拍') || /拍一拍/.test(raw)) return `[拍一拍] ${raw}`;
      }
      if (/^\[PAT[:：]/i.test(raw)) {
        return `[拍一拍] ${raw.replace(/^\[PAT[:：]\s*/i, '').replace(/\]$/, '').trim()}`;
      }
      if (m.type === 'image') return '[图片]';
      if (m.type === 'redpacket') return `[红包] ${m.note || m.amount || ''}`.trim();
      if (m.type === 'transfer') return `[转账] ${m.amount || ''}`.trim();
      if (m.type === 'share_feed') return `[分享] ${m.feedData?.title || raw.replace(/^\[SHARE_FEED[:：]\s*/i, '').replace(/\]$/, '')}`;
      return raw
        .replace(/\[STICKER[:：\s]*([^\]]+)\]/gi, (_, s) => `[表情包：${s.split(/[；;]/)[0].trim()}]`)
        .replace(/\[(?:VOICEMSG|VOICE)[:：\s]*([^\]]+)\]/gi, (_, v) => `[语音聊天] ${v.trim()}`)
        .replace(/\[PAT[:：\s]*([^\]]+)\]/gi, (_, p) => `[拍一拍] ${p.trim()}`)
        .replace(/\[CALLME[:：\s]*([^\]]*)\]/gi, (_, c) => `[语音聊天] ${c.trim()}`.trim());
    };

    const chats = (A.state.chats && A.state.chats[ch.id]) || [];
    const messagesMerged = chats.filter((m) => m && !m.hiddenFromUser).map((m) => ({
      isMeByChar: m.role !== 'user',
      sender: m.role === 'user' ? (u?.name || '你') : ch.name,
      body: formatCharPhoneMsgPreview(m) || '[消息]',
      time: m.time || ''
    }));
    const lastAssistantInner = [...chats].reverse().find((m) => m && m.role === 'assistant' && !m.recalled && m.innerData?.inner);
    const rawDraftLine = String(lastAssistantInner?.innerData?.inner || '').split('|').map((s) => s.trim()).filter(Boolean).pop() || '';
    const unsentDraft = rawDraftLine.replace(/^[（(]|[）)]$/g, '').trim();

    const smsListRaw = (A.state.smsMessages || []).filter((s) => s && s.type !== 'typing' && s.peerId === ch.id);
    const userSmsThread = smsListRaw.map((s) => ({
      isMeByChar: s.type ? s.type === 'received' : s.dir === 'in',
      body: s.content || s.body || '',
      time: s.time || ''
    }));
    const smsThreads = [];
    if (userSmsThread.length) {
      const lastU = userSmsThread[userSmsThread.length - 1];
      smsThreads.push({
        key: `user_${u?.id || 'me'}`,
        title: u?.name || '你',
        body: lastU.body || '',
        time: lastU.time || '',
        avatar: u?.avatar || '',
        thread: userSmsThread
      });
    }
    (cpData.sms || []).forEach((s, idx) => {
      const th = Array.isArray(s.thread) && s.thread.length
        ? s.thread
        : [{ isMeByChar: s.dir === 'out', body: s.body || '', time: s.time || '' }];
      smsThreads.push({
        key: s.id || `cpsms_${idx}_${s.title}`,
        title: s.title || '短信',
        body: th[th.length - 1]?.body || s.body || '',
        time: th[th.length - 1]?.time || s.time || '',
        avatar: '',
        thread: th
      });
    });

    const phoneCallsRaw = (A.state.phoneLogs || []).filter((l) => l.name === ch.name).map((l) => ({
      title: u?.name || '你',
      body: l.summary || '语音通话',
      time: l.time || '',
      missed: /未接|拒接/.test(l.summary || '')
    }));

    const lettersListRaw = (A.state.letters || []).filter((l) => l.toId === ch.id || l.fromId === ch.id || l.toName === ch.name || l.fromName === ch.name).map((l, idx) => ({
      key: `letter_${l.id || idx}`,
      title: l.type === 'received' ? `寄给 ${u?.name || '你'}` : `来自 ${u?.name || '你'}`,
      sender: l.type === 'received' ? ch.name : (u?.name || '你'),
      recipient: l.type === 'received' ? (u?.name || '你') : ch.name,
      subject: (l.content || '').split('\n')[0].slice(0, 24) || '一封信件',
      body: l.content || '',
      time: l.date || '',
      unread: l.type !== 'received' && !l.cpRead
    }));

    const diaries = (A.state.diaries || []).filter((d) => !d.author || d.author === ch.name).map((d, idx) => ({
      key: `dy_${d.id || idx}`,
      title: d.title || '私密日记',
      body: d.content || '',
      time: d.date || ''
    }));
    const memoNotes = (cpData.memo || []).map((m, idx) => ({
      key: `memo_${m.id || idx}`,
      title: m.title || '无标题备忘',
      body: m.body || '',
      time: m.time || ''
    }));

    const albumReal = [
      ...(A.state.polaroids || []).map((p) => ({
        title: p.caption || '拍立得',
        body: p.caption || '保存的相片',
        image: p.url || '',
        time: p.date || '相册'
      })),
      ...chats.filter((m) => m.type === 'image' && m.image).slice(-8).reverse().map((m) => ({
        title: '聊天图片',
        body: '对话相片',
        image: m.image,
        time: m.time || ''
      })),
      ...(cpData.album || [])
    ];

    const mapPins = (A.state.mapPins || []).map((p) => ({
      title: p.name || '足迹地点',
      body: p.desc || p.note || '曾去过的地点',
      time: p.city || ch.location || A.state.userCity || ''
    }));

    const cityWeather = typeof A.getCityWeatherSnapshot === 'function'
      ? A.getCityWeatherSnapshot(A.state.charLocations?.[ch.id]?.city || ch.location || A.state.userCity || '当前城市')
      : { city: ch.location || A.state.userCity || '当前城市', cond: '晴朗', temp: 22 };

    const relList = (A.state.relations || []).filter((r) => r && (r.fromId === ch.id || r.toId === ch.id));
    const allEntities = [
      ...(A.state.chars || []).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar || '', role: x.role || '好友' })),
      ...(A.state.userMasks || []).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar || '', role: x.role || '特别关心' })),
      ...(A.state.npcs || []).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar || '', role: x.role || '联系人' }))
    ];
    const relContactsPreview = relList.map((r) => {
      const peerId = r.fromId === ch.id ? r.toId : r.fromId;
      const peer = allEntities.find((e) => e.id === peerId);
      return peer ? { id: peer.id, name: peer.name, isActiveChat: peerId === (u?.id || '') } : null;
    }).filter(Boolean);
    cleanLegacyCharPhoneStubs(cpData);

    const smsList = smsThreads;
    const phoneCalls = [...(cpData.calls || []), ...phoneCallsRaw];
    const lettersList = [
      ...(cpData.mail || []).map((m, idx) => ({
        key: m.id || `cpmail_${idx}`,
        title: m.title || '邮件',
        sender: m.sender || m.title || '发件人',
        recipient: ch.name,
        subject: m.subject || m.title || '无主题',
        body: m.body || '',
        time: m.time || '',
        unread: !!m.unread
      })),
      ...lettersListRaw
    ];

    const relContacts = relList.map((r) => {
      const peerId = r.fromId === ch.id ? r.toId : r.fromId;
      const peer = allEntities.find((e) => e.id === peerId);
      if (!peer) return null;
      const peerChats = (A.state.chats && A.state.chats[peerId]) || [];
      const customThread = Array.isArray(cpData.relThreads?.[peerId]) ? cpData.relThreads[peerId] : null;
      const threadList = customThread && customThread.length
        ? customThread
        : (peerChats.length
          ? peerChats.slice(-14).map((m) => ({
              isMeByChar: m.role !== 'user',
              body: m.content || '[图片]',
              time: m.time || ''
            }))
          : []);
      const lastMsgObj = threadList[threadList.length - 1];
      return {
        id: peer.id,
        name: peer.name,
        avatar: peer.avatar,
        relLabel: r.label || peer.role,
        lastMsg: lastMsgObj?.body || '暂无聊天记录',
        time: lastMsgObj?.time || '',
        isActiveChat: peerId === (u?.id || ''),
        thread: threadList
      };
    }).filter(Boolean);

    const chatContacts = [
      {
        id: u?.id || 'user_me',
        name: u?.name || '你',
        avatar: u?.avatar || '',
        relLabel: '置顶对话',
        lastMsg: unsentDraft ? `[草稿] ${unsentDraft}` : (chats.length ? (formatCharPhoneMsgPreview(chats[chats.length - 1]) || '点击进入对话记录') : '点击进入对话记录'),
        time: chats[chats.length - 1]?.time || nowHM(),
        isActiveChat: true,
        draftText: unsentDraft,
        thread: messagesMerged
      },
      ...relContacts.filter((c) => c.id !== (u?.id || 'user_me'))
    ];

    return {
      cpData,
      cityWeather,
      chatContacts,
      messages: messagesMerged,
      sms: smsList,
      phone: phoneCalls,
      mail: lettersList,
      browser: cpData.browser || [],
      photos: albumReal,
      notes: [...diaries.slice(0, 12), ...memoNotes],
      maps: mapPins
    };
  }

  const IOS_APP_ICON_URLS = {
    settings: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/35/df/6a/35df6a7a-b5e0-9221-4a90-1dee835fe6ca/filesCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    messages: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/fc/8d/32/fc8d32a0-86a7-83d8-7045-57b4b3e71a0b/messagesCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    photos: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/72/6e/79/726e7943-4a7d-091d-3c55-1d46477cdf08/photosCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    notes: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/e8/53/65/e853659a-0888-7264-743e-0e3875d1505f/notesCalistoga-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg',
    maps: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/98/53/2e/98532ed4-879d-02f7-5021-84082f28593e/mapsCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    phone: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/a3/68/84/a36884f9-3c1d-7424-aa64-eb9523b99c33/phoneCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    mail: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/6e/20/b2/6e20b217-8f80-9b20-136f-50ee09e2937c/mailCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    weather: 'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/66/d6/cf/66d6cf2c-91a7-6c10-8bd6-54b2dc7b558e/weatherCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    health: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/37/14/87/3714873e-e70d-4bcf-0ff8-2904f45fc1d7/healthCalistoga-0-0-1x_U007epad-0-1-0-85-220.png/512x512bb.jpg',
    chatapp: 'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/05/ba/d6/05bad62f-35d7-1f7b-d03c-16caa11b98ea/basic_default-0-0-1x_U007epad-0-6-0-0-sRGB-0-85-220.png/512x512bb.jpg'
  };

  function iosGlyphSvg(kind) {
    if (IOS_APP_ICON_URLS[kind]) {
      return `<img class="ios-ic-full" src="${IOS_APP_ICON_URLS[kind]}" alt="" loading="eager">`;
    }
    const d = new Date();
    const wDay = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
    const dayNum = d.getDate();
    const map = {
      phone: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_ph" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#69f27d"/><stop offset="100%" stop-color="#1ec742"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_ph)"/>
        <path d="M21.4 15.2c1.2-.5 2.6-.1 3.3 1l2.8 4.4c.7 1 .5 2.4-.3 3.3l-1.9 2a22.5 22.5 0 0 0 8.8 8.8l2-1.9c.9-.8 2.3-1 3.3-.3l4.4 2.8c1.1.7 1.5 2.1 1 3.3l-1.2 3c-.6 1.5-2.1 2.4-3.7 2.2C27.1 42.3 17.7 32.9 16.2 20.1c-.2-1.6.7-3.1 2.2-3.7l3-1.2z" fill="#ffffff" opacity="0.96"/>
      </svg>`,
      safari: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs>
          <linearGradient id="ip_saf_bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fcfcfd"/><stop offset="100%" stop-color="#eef1f5"/></linearGradient>
          <radialGradient id="ip_saf_dial" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#3bc0ff"/><stop offset="60%" stop-color="#197ff5"/><stop offset="100%" stop-color="#0b5ed7"/></radialGradient>
        </defs>
        <rect width="60" height="60" fill="url(#ip_saf_bg)"/>
        <circle cx="30" cy="30" r="24.2" fill="url(#ip_saf_dial)" stroke="rgba(0,0,0,0.06)" stroke-width="0.6"/>
        <circle cx="30" cy="30" r="21.2" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-dasharray="0.9 2.43" opacity="0.82"/>
        <circle cx="30" cy="30" r="20.2" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-dasharray="1 5.34" opacity="0.98"/>
        <g transform="rotate(42 30 30)">
          <polygon points="30,9.5 34.4,30 30,30" fill="#ff3b30"/>
          <polygon points="30,9.5 25.6,30 30,30" fill="#ff6158"/>
          <polygon points="30,50.5 34.4,30 30,30" fill="#e5e7eb"/>
          <polygon points="30,50.5 25.6,30 30,30" fill="#ffffff"/>
        </g>
      </svg>`,
      messages: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_msg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#69f27d"/><stop offset="100%" stop-color="#1ec742"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_msg)"/>
        <path d="M30 13.5c-10.6 0-19.2 6.9-19.2 15.5 0 4.8 2.7 9.1 7 11.9-.7 2.5-2.1 4.8-3.6 6.2 3.3-.2 6.5-1.3 8.9-2.9 2.2.6 4.5.9 6.9.9 10.6 0 19.2-6.9 19.2-15.5S40.6 13.5 30 13.5z" fill="#ffffff" opacity="0.96"/>
      </svg>`,
      photos: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#ffffff"/>
        <g style="mix-blend-mode:multiply;">
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#ff9f0a" opacity="0.88"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#ffd60a" opacity="0.88" transform="rotate(45 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#34c759" opacity="0.88" transform="rotate(90 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#32ade6" opacity="0.88" transform="rotate(135 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#007aff" opacity="0.88" transform="rotate(180 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#af52de" opacity="0.88" transform="rotate(225 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#ff2d55" opacity="0.88" transform="rotate(270 30 30)"/>
          <rect x="24.6" y="7" width="10.8" height="19.6" rx="5.4" fill="#ff3b30" opacity="0.88" transform="rotate(315 30 30)"/>
        </g>
        <circle cx="30" cy="30" r="3.4" fill="#ffffff"/>
      </svg>`,
      ins: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><radialGradient id="ip_ins1" cx="25%" cy="95%" r="120%"><stop offset="0%" stop-color="#fdf497"/><stop offset="12%" stop-color="#fdf497"/><stop offset="45%" stop-color="#fd5949"/><stop offset="72%" stop-color="#d6249f"/><stop offset="100%" stop-color="#285aeb"/></radialGradient></defs>
        <rect width="60" height="60" fill="url(#ip_ins1)"/>
        <rect x="13" y="13" width="34" height="34" rx="9.5" fill="none" stroke="#ffffff" stroke-width="3.2"/>
        <circle cx="30" cy="30" r="8.2" fill="none" stroke="#ffffff" stroke-width="3.2"/>
        <circle cx="39.8" cy="20.2" r="2.2" fill="#ffffff"/>
      </svg>`,
      settings: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs>
          <linearGradient id="ip_st_bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c9ccd3"/><stop offset="100%" stop-color="#7a7d86"/></linearGradient>
          <linearGradient id="ip_st_ring" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5f5f7"/><stop offset="100%" stop-color="#a8acb5"/></linearGradient>
          <radialGradient id="ip_st_well" cx="50%" cy="50%" r="50%"><stop offset="55%" stop-color="#43464d"/><stop offset="100%" stop-color="#26282d"/></radialGradient>
        </defs>
        <rect width="60" height="60" fill="url(#ip_st_bg)"/>
        <circle cx="30" cy="30" r="24" fill="url(#ip_st_well)"/>
        <g fill="url(#ip_st_ring)">
          ${Array.from({ length: 24 }, (_, i) => `<rect x="28.6" y="7" width="2.8" height="5" rx="0.8" transform="rotate(${i * 15} 30 30)"/>`).join('')}
        </g>
        <circle cx="30" cy="30" r="19.2" fill="none" stroke="url(#ip_st_ring)" stroke-width="2.4"/>
        <circle cx="30" cy="30" r="15.8" fill="none" stroke="#8b8e97" stroke-width="2.2" stroke-dasharray="1.5 1.8"/>
        <circle cx="30" cy="30" r="12.2" fill="none" stroke="url(#ip_st_ring)" stroke-width="2.2"/>
        <g stroke="url(#ip_st_ring)" stroke-width="2.8" stroke-linecap="round">
          <line x1="30" y1="30" x2="30" y2="12"/>
          <line x1="30" y1="30" x2="45.6" y2="39"/>
          <line x1="30" y1="30" x2="14.4" y2="39"/>
        </g>
        <circle cx="30" cy="30" r="5.5" fill="url(#ip_st_ring)"/>
        <circle cx="30" cy="30" r="2.6" fill="#6f737d"/>
      </svg>`,
      notes: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_nt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffdc4e"/><stop offset="100%" stop-color="#f5ba00"/></linearGradient></defs>
        <rect width="60" height="60" fill="#ffffff"/>
        <rect width="60" height="17.5" fill="url(#ip_nt)"/>
        <line x1="3" y1="20.5" x2="57" y2="20.5" stroke="#c7c7cc" stroke-width="1.3" stroke-dasharray="1.8 2.6"/>
        <line x1="0" y1="31.5" x2="60" y2="31.5" stroke="#e5e5ea" stroke-width="1.2"/>
        <line x1="0" y1="42" x2="60" y2="42" stroke="#e5e5ea" stroke-width="1.2"/>
        <line x1="0" y1="52.5" x2="60" y2="52.5" stroke="#e5e5ea" stroke-width="1.2"/>
      </svg>`,
      maps: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#82dc7e"/>
        <path d="M0 0h26v24H0z" fill="#f6e7b8"/>
        <path d="M26 0h34v22H26z" fill="#6cb8ff"/>
        <path d="M0 24h26v36H0z" fill="#ebeef2"/>
        <rect x="23" y="0" width="6.5" height="60" fill="#ffffff"/>
        <rect x="0" y="21.5" width="60" height="6.5" fill="#ffffff"/>
        <circle cx="38" cy="38" r="11" fill="#007aff" stroke="#ffffff" stroke-width="2.5"/>
        <polygon points="38,31 42.5,43 38,40.5 33.5,43" fill="#ffffff"/>
      </svg>`,
      camera: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs>
          <linearGradient id="ip_cam" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e5e6ea"/><stop offset="100%" stop-color="#a7aab2"/></linearGradient>
          <radialGradient id="ip_lens" cx="42%" cy="38%" r="60%"><stop offset="0%" stop-color="#7eb8ff"/><stop offset="28%" stop-color="#1c2742"/><stop offset="70%" stop-color="#0a0d14"/><stop offset="100%" stop-color="#282c38"/></radialGradient>
        </defs>
        <rect width="60" height="60" fill="url(#ip_cam)"/>
        <circle cx="30" cy="30" r="20.5" fill="#18191d" stroke="#d5d7dc" stroke-width="1.5"/>
        <circle cx="30" cy="30" r="16.5" fill="#0f1014" stroke="#3a3d46" stroke-width="1.4"/>
        <circle cx="30" cy="30" r="12.6" fill="url(#ip_lens)"/>
        <circle cx="25.5" cy="25.5" r="3.2" fill="#ffffff" opacity="0.55"/>
        <circle cx="34.5" cy="34.5" r="1.8" fill="#ff9f43" opacity="0.45"/>
      </svg>`,
      mail: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_ml" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2296ff"/><stop offset="100%" stop-color="#53c8ff"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_ml)"/>
        <rect x="11" y="18.5" width="38" height="23" rx="3.2" fill="#ffffff"/>
        <path d="M12.5 20l17.5 13.5L47.5 20" fill="none" stroke="#1e88e5" stroke-width="2.4" stroke-linejoin="round"/>
      </svg>`,
      calendar: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#ffffff"/>
        <text x="30" y="17.5" text-anchor="middle" font-size="8.5" font-weight="700" fill="#ff3b30">${wDay}</text>
        <text x="30" y="47" text-anchor="middle" font-size="30" font-weight="300" fill="#1c1c1e">${dayNum}</text>
      </svg>`,
      files: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#ffffff"/>
        <path d="M10 19a4 4 0 0 1 4-4h10.5l3.8 4H46a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V19z" fill="#1e88ff"/>
        <rect x="10" y="23" width="40" height="23" rx="4" fill="#38a2ff"/>
      </svg>`,
      clock: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#1c1c1e"/>
        <circle cx="30" cy="30" r="23.5" fill="#ffffff"/>
        <line x1="30" y1="30" x2="22" y2="23" stroke="#1c1c1e" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="30" y1="30" x2="41" y2="21" stroke="#1c1c1e" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="30" y1="34" x2="30" y2="14" stroke="#ff9500" stroke-width="1.3" stroke-linecap="round"/>
      </svg>`,
      weather: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_wt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2e8bff"/><stop offset="100%" stop-color="#75c7ff"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_wt)"/>
        <circle cx="24" cy="24" r="8" fill="#ffd60a"/>
        <path d="M19 42h22a7.5 7.5 0 0 0 1-14.9A10.5 10.5 0 0 0 21.6 24a8.2 8.2 0 0 0-2.6 18z" fill="#ffffff"/>
      </svg>`,
      appstore: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_as" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2cc3ff"/><stop offset="100%" stop-color="#007aff"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_as)"/>
        <g stroke="#ffffff" stroke-width="4.4" stroke-linecap="round">
          <line x1="30" y1="14.5" x2="17.5" y2="39.5"/><line x1="30" y1="14.5" x2="42.5" y2="39.5"/><line x1="14" y1="35.5" x2="46" y2="35.5"/>
        </g>
      </svg>`,
      health: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <rect width="60" height="60" fill="#ffffff"/>
        <path d="M30 43.2c-7.5-5.6-16.5-11.6-16.5-18.8 0-4.9 3.6-8.6 8.3-8.6 3.5 0 6.4 2.1 8.2 5 1.8-2.9 4.7-5 8.2-5 4.7 0 8.3 3.7 8.3 8.6 0 7.2-9 13.2-16.5 18.8z" fill="#ff2d55"/>
      </svg>`,
      music: `<svg viewBox="0 0 60 60" class="ios-ic-full">
        <defs><linearGradient id="ip_mu" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fc5c7d"/><stop offset="45%" stop-color="#fa243c"/><stop offset="100%" stop-color="#d6002f"/></linearGradient></defs>
        <rect width="60" height="60" fill="url(#ip_mu)"/>
        <path d="M23.5 40.5V19.2c0-1.2.8-2.2 2-2.5l16-3.6c1.5-.3 2.8.8 2.8 2.3v20.6" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M23.5 23.8l20.8-4.7" stroke="#ffffff" stroke-width="3.6"/>
        <ellipse cx="19.8" cy="41.2" rx="5.5" ry="4.1" transform="rotate(-18 19.8 41.2)" fill="#ffffff"/>
        <ellipse cx="40.6" cy="36.6" rx="5.5" ry="4.1" transform="rotate(-18 40.6 36.6)" fill="#ffffff"/>
      </svg>`
    };
    return map[kind] || map.notes;
  }

  function cpDataWallpaper(ch) {
    return (A.state.charPhoneData && A.state.charPhoneData[ch.id]?.wallpaper) || '';
  }

  function renderCharphoneSubView() {
    const ch = A.getActiveChar();
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    const svTopbar = $('#svTopbar');

    if (!ch) {
      if (svTopbar) svTopbar.style.display = '';
      $('#svTitleMain').textContent = 'Char 的 iPhone';
      $('#svTitleSub').textContent = 'PRIVATE IPHONE';
      $('#svRightActions').innerHTML = '';
      svBody.classList.remove('chat-mode');
      svBody.innerHTML = '<div class="empty">请先在档案中创建角色</div>';
      return;
    }

    if (svTopbar) svTopbar.style.display = 'none';
    svBody.classList.add('chat-mode');
    if (svFooter) svFooter.innerHTML = '';

    if (charPhoneLiveTimer) {
      clearTimeout(charPhoneLiveTimer);
      charPhoneLiveTimer = null;
    }

    const passcode = String(ch.phonePasscode || '').replace(/\D/g, '').slice(0, 4);
    const hasPasscode = passcode.length === 4;
    const cpDataInit = getCharRealData(ch).cpData;
    const nowMs = Date.now();
    const lockUntil = Number(cpDataInit.caughtLockedUntil || 0);
    const isCaughtLocked = lockUntil > nowMs;
    const isUnlocked = !!charPhoneUnlocked[ch.id] && !isCaughtLocked;

    if (!cpDataInit.firstOpenedDone) {
      cpDataInit.firstOpenedDone = true;
      ch._charphoneRolledThisOpen = true;
      A.saveState();
    } else if (!isCaughtLocked && !charPhoneUnlocked[ch.id] && !ch._charphoneRolledThisOpen) {
      ch._charphoneRolledThisOpen = true;
      const pendingPeek = A.state.pendingHiddenPhonePeek;
      const forceCatch = pendingPeek && pendingPeek.charId === ch.id && pendingPeek.caught;
      if (forceCatch || Math.random() < 0.5) {
        const u = A.getCurrentUser();
        const scenarios = [
          {
            reason: `你刚摸起桌上的手机，${ch.name} 伸手按住了屏幕`,
            reply: `想看什么直接问我就好，先别乱翻。`
          },
          {
            reason: `${ch.name} 走过来刚好看见屏幕亮起`,
            reply: `被我抓到了，这几个小时不准偷看。`
          },
          {
            reason: pendingPeek?.title
              ? `${ch.name} 发现你正在看「${pendingPeek.title}」`
              : `${ch.name} 注意到你的视线正停在手机锁屏上`,
            reply: `连这也想偷看？先没收六小时查看权限。`
          }
        ];
        const picked = scenarios[Math.floor(Math.random() * scenarios.length)];
        cpDataInit.caughtStage = 'notice';
        cpDataInit.caughtLockDuration = 6 * 3600 * 1000;
        cpDataInit.caughtReason = picked.reason;
        cpDataInit.caughtReply = picked.reply;
        if (pendingPeek && pendingPeek.charId === ch.id) A.state.pendingHiddenPhonePeek = null;
        if (!Array.isArray(cpDataInit.memo)) cpDataInit.memo = [];
        cpDataInit.memo.unshift({
          id: uid('cpc'),
          title: '抓包记录',
          body: `${nowHM()} ${u?.name || '对方'}想看我的手机，我顺手把屏幕锁了。`,
          time: '刚刚'
        });
        A.saveState();
      }
    }

    const now = new Date();
    const wDays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const lockDateStr = `${now.getMonth() + 1}月${now.getDate()}日 ${wDays[now.getDay()]}`;
    const coverBg = cpDataWallpaper(ch) ? `background-image:url('${cpDataWallpaper(ch).replace(/'/g, "\\'")}')` : '';
    if (!charPhoneSessionBat[ch.id]) {
      charPhoneSessionBat[ch.id] = Math.floor(14 + Math.random() * 83);
    }
    const randBat = charPhoneSessionBat[ch.id];

    const finalLockUntil = Number(cpDataInit.caughtLockedUntil || 0);
    if (cpDataInit.caughtStage === 'notice') {
      svBody.innerHTML = `
        <div class="ios26-screen ios26-lock is-caught-transition ${cpDataWallpaper(ch) ? 'has-wp' : ''}" id="iosLockScreen" style="${coverBg}">
          <div class="ios26-wp-blur"></div>
          <div class="ios26-wp-overlay"></div>
          <div class="ios26-lock-main">
            <div class="ios26-lock-date-top">${escapeHtml(lockDateStr)}</div>
            <div class="ios26-lock-time-big">${nowHM()}</div>
            <div class="ios26-caught-card is-entering">
              <div class="ios26-cc-badge">已被 ${escapeHtml(ch.name)} 发现</div>
              <div class="ios26-cc-sub">${escapeHtml(cpDataInit.caughtReason || '')}</div>
              <div class="ios26-cc-quote">“${escapeHtml(cpDataInit.caughtReply || '先别偷看。')}”</div>
              <div class="ios26-cc-trans" id="iosCaughtTransTip">正在锁定屏幕…</div>
            </div>
          </div>
          <div class="ios26-lock-footer">
            <div class="ios26-lock-swipe-tip">屏幕即将锁上</div>
            <div class="ios26-lock-home-tap" id="cphoneCaughtExitTap"><div class="ios26-homebar"></div></div>
          </div>
        </div>
      `;
      if ($('#cphoneCaughtExitTap')) {
        $('#cphoneCaughtExitTap').onclick = () => {
          cpDataInit.caughtStage = '';
          cpDataInit.caughtLockedUntil = Date.now() + Number(cpDataInit.caughtLockDuration || 6 * 3600 * 1000);
          A.saveState();
          A.closeSubView();
        };
      }
      charPhoneLiveTimer = setTimeout(() => {
        cpDataInit.caughtStage = '';
        cpDataInit.caughtLockedUntil = Date.now() + Number(cpDataInit.caughtLockDuration || 6 * 3600 * 1000);
        A.saveState();
        const lockScreenEl = $('#iosLockScreen');
        if (lockScreenEl && lockScreenEl.classList.contains('is-caught-transition')) {
          renderCharphoneSubView();
        }
      }, 1800);
      return;
    }

    if (finalLockUntil > Date.now()) {
      const remMs = finalLockUntil - Date.now();
      const remH = Math.floor(remMs / 3600000);
      const remM = Math.max(1, Math.ceil((remMs % 3600000) / 60000));
      svBody.innerHTML = `
        <div class="ios26-screen ios26-lock is-caught-lock ${cpDataWallpaper(ch) ? 'has-wp' : ''}" id="iosLockScreen" style="${coverBg}">
          <div class="ios26-wp-blur"></div>
          <div class="ios26-wp-overlay"></div>
          <div class="ios26-lock-main">
            <div class="ios26-lock-date-top">${escapeHtml(lockDateStr)}</div>
            <div class="ios26-lock-time-big">${nowHM()}</div>
            <div class="ios26-caught-card">
              <div class="ios26-cc-title">手机已被 ${escapeHtml(ch.name)} 锁定</div>
              <div class="ios26-cc-sub">${escapeHtml(cpDataInit.caughtReason || `${ch.name} 发现了你的小动作`)}</div>
              ${cpDataInit.caughtReply ? `<div class="ios26-cc-quote">“${escapeHtml(cpDataInit.caughtReply)}”</div>` : ''}
              <div class="ios26-cc-cd">剩余解锁时间：${remH} 小时 ${remM} 分钟</div>
            </div>
          </div>
          <div class="ios26-lock-footer">
            <div class="ios26-lock-swipe-tip">已被发现，即将自动退出</div>
            <div class="ios26-lock-home-tap" id="cphoneCaughtExitTap"><div class="ios26-homebar"></div></div>
          </div>
        </div>
      `;
      if ($('#cphoneCaughtExitTap')) $('#cphoneCaughtExitTap').onclick = () => A.closeSubView();
      charPhoneLiveTimer = setTimeout(() => {
        if ($('#iosLockScreen')?.classList.contains('is-caught-lock')) {
          A.closeSubView();
        }
      }, 2800);
      return;
    }

    if (!isUnlocked) {
      let showKeypad = false;
      let typed = '';
      const charMood = String(ch.moodState || '');
      const isSleeping = /睡|休|困|晚安|眠/.test(charMood) || (new Date().getHours() >= 0 && new Date().getHours() < 7);
      const drawLock = () => {
        svBody.innerHTML = `
          <div class="ios26-screen ios26-lock ${cpDataWallpaper(ch) ? 'has-wp' : ''}" id="iosLockScreen" style="${coverBg}">
            <div class="ios26-wp-blur"></div>
            <div class="ios26-wp-overlay"></div>
            <div class="ios26-lock-main">
              <div class="ios26-lock-date-top">${escapeHtml(lockDateStr)}</div>
              <div class="ios26-lock-time-big">${nowHM()}</div>
              <div class="ios26-lock-widgets">
                <div class="ios26-lw-bat">
                  <div class="ios26-lw-bat-top">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="3" width="12" height="18" rx="2.5"/><line x1="10" y1="18" x2="14" y2="18"/></svg>
                    <strong>${randBat}%</strong>
                  </div>
                  <div class="ios26-lw-bat-sub">${escapeHtml(ch.name)} 的 iPhone</div>
                  <div class="ios26-lw-bat-bar"><i style="width:${randBat}%;"></i></div>
                </div>
                <div class="ios26-lw-heart">
                  <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor"><path d="M12 20.5s-7.5-4.7-7.5-10.2A4.5 4.5 0 0 1 12 7.2a4.5 4.5 0 0 1 7.5 3.1c0 5.5-7.5 10.2-7.5 10.2z"/></svg>
                </div>
              </div>
              <div class="ios26-lock-alarm">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.2 1.5M6 4.5L3.5 7M18 4.5L20.5 7"/></svg>
                <span>无闹钟</span>
              </div>
            </div>

            ${showKeypad ? `
              <div class="ios26-pass-area">
                <div class="ios26-pass-hint">${escapeHtml(ch.phonePassHint || '输入密码解锁')}</div>
                <div class="ios26-pin-dots">
                  ${[0, 1, 2, 3].map((i) => `<i class="ios26-pin-dot ${i < typed.length ? 'on' : ''}"></i>`).join('')}
                </div>
                <div class="ios26-keypad">
                  ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" class="ios26-key" data-cpk="${n}">${n}</button>`).join('')}
                  <span></span>
                  <button type="button" class="ios26-key" data-cpk="0">0</button>
                  <button type="button" class="ios26-key fn" data-cpk="del">⌫</button>
                </div>
                <button type="button" class="ios26-glass-pill" id="cpCancelKeyBtn" style="margin-top:12px;">取消</button>
              </div>
            ` : `
              <div class="ios26-lock-footer">
                ${isSleeping ? `
                  <div class="ios26-lock-sleep-tag">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M3 7a1 1 0 0 1 1 1v7h16v-3a3 3 0 0 0-3-3h-5v6H4V8a1 1 0 0 1-1-1zm5.5 1a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2 16h20v2h-2v-1H4v1H2v-2z"/></svg>
                    <span>睡眠</span>
                  </div>
                ` : '<div style="height:18px;"></div>'}
                <div class="ios26-lock-swipe-tip">${hasPasscode ? '轻触或向上轻扫解锁' : '向上轻扫以解锁'}</div>
                <div class="ios26-lock-home-tap" id="cphoneUnlockTap">
                  <div class="ios26-homebar"></div>
                </div>
              </div>
            `}
          </div>
        `;

        if ($('#cpCancelKeyBtn')) $('#cpCancelKeyBtn').onclick = () => { showKeypad = false; typed = ''; drawLock(); };
        const triggerUnlock = () => {
          if (!hasPasscode) {
            charPhoneUnlocked[ch.id] = true;
            charPhoneApp = 'home';
            renderCharphoneSubView();
          } else {
            showKeypad = true;
            drawLock();
          }
        };
      if ($('#cphoneUnlockTap')) $('#cphoneUnlockTap').onclick = () => { delete ch._charphoneRolledThisOpen; A.closeSubView(); };
      const lockEl = $('#iosLockScreen');
      if (lockEl) {
        let sy = 0;
        let dragging = false;
        let startOnBar = false;
        const onStart = (y, target) => {
          sy = y;
          dragging = true;
          startOnBar = !!target?.closest?.('#cphoneUnlockTap');
        };
        const onEnd = (y) => {
          if (!dragging) return;
          dragging = false;
          const dy = y - sy;
          if (startOnBar && dy < -28) {
            delete ch._charphoneRolledThisOpen;
            A.closeSubView();
            return;
          }
          if (dy < -42) {
            triggerUnlock();
          } else if (dy > 65) {
            delete ch._charphoneRolledThisOpen;
            A.closeSubView();
          }
        };
        lockEl.ontouchstart = (e) => { if (e.touches?.[0]) onStart(e.touches[0].clientY, e.target); };
        lockEl.ontouchend = (e) => { if (e.changedTouches?.[0]) onEnd(e.changedTouches[0].clientY); };
        lockEl.onpointerdown = (e) => { if (e.pointerType !== 'touch') onStart(e.clientY, e.target); };
        lockEl.onpointerup = (e) => { if (e.pointerType !== 'touch') onEnd(e.clientY); };
      }
        $$('[data-cpk]', svBody).forEach((b) => {
          b.onclick = () => {
            const k = b.dataset.cpk;
            if (k === 'del') typed = typed.slice(0, -1);
            else if (typed.length < 4) typed += k;
            if (typed.length === 4) {
              if (typed === passcode) {
                charPhoneUnlocked[ch.id] = true;
                charPhoneApp = 'home';
                renderCharphoneSubView();
                return;
              }
              typed = '';
              toast('密码不正确');
            }
            drawLock();
          };
        });
      };
      drawLock();
      return;
    }

    const real = getCharRealData(ch);
    const cpData = real.cpData;

    if (charPhoneApp === 'home') {
      const activeTrack = A.state.currentTrack;
      const customFrameImg = cpData.widgetPhoto || '';
      const customVinylImg = cpData.vinylPhoto || '';
      const smsUnreadCnt = (cpData.sms || []).filter((s) => s && s.unread).length
        + (A.state.smsMessages || []).filter((s) => s && s.type !== 'typing' && s.peerId === ch.id && (s.type === 'received' || s.dir === 'in') && !s.cpRead).length;
      const mailUnreadCnt = (real.mail || []).filter((m) => m && m.unread).length;
      const msgLast = (A.state.chats && A.state.chats[ch.id] || []).filter((m) => m && !m.hiddenFromUser);
      const chatUnreadCnt = (() => {
        let c = 0;
        for (let i = msgLast.length - 1; i >= 0; i--) {
          if (msgLast[i].role === 'user') {
            if (!msgLast[i].cpPeekRead) c++;
          } else if (msgLast[i].role === 'assistant') {
            break;
          }
        }
        return c;
      })();

      svBody.innerHTML = `
        <div class="ios26-screen ios26-home ${cpDataWallpaper(ch) ? 'has-wp' : ''}" style="${coverBg}">
          <div class="ios26-wp-blur"></div>
          <div class="ios26-wp-overlay"></div>

          <div class="ios26-single-page">
            <div class="ios26-hero-split">
              <div class="ios26-mini-2x2">
                <button type="button" class="ios26-app-tile" data-iosapp="notes">
                  <span class="ios26-app-icon">${iosGlyphSvg('notes')}</span>
                  <span class="ios26-app-lbl">备忘录</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="health">
                  <span class="ios26-app-icon">${iosGlyphSvg('health')}</span>
                  <span class="ios26-app-lbl">健康</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="messages">
                  <span class="ios26-app-icon-wrap" style="position:relative;display:inline-block;">
                    <span class="ios26-app-icon">${iosGlyphSvg('chatapp')}</span>
                    ${chatUnreadCnt ? `<span class="ios26-badge">${chatUnreadCnt > 99 ? '99+' : chatUnreadCnt}</span>` : ''}
                  </span>
                  <span class="ios26-app-lbl">信息</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="photos">
                  <span class="ios26-app-icon">${iosGlyphSvg('photos')}</span>
                  <span class="ios26-app-lbl">图片</span>
                </button>
              </div>

              <button type="button" class="ios26-photo-widget-wrap" id="iosWidgetPhotoBtn">
                <div class="ios26-photo-widget ${customFrameImg ? 'has-img' : ''}">
                  ${customFrameImg
                    ? `<img class="ios26-pw-img" src="${escapeAttr(customFrameImg)}" alt="">`
                    : `<div class="ios26-pw-empty"><span>+</span><small>点击设置图片</small></div>`}
                </div>
                <span class="ios26-app-lbl">照片</span>
              </button>
            </div>

            <div class="ios26-bottom-stack">
              <div class="ios26-app-grid">
                <button type="button" class="ios26-app-tile" data-iosapp="maps">
                  <span class="ios26-app-icon">${iosGlyphSvg('maps')}</span>
                  <span class="ios26-app-lbl">地图</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="settings">
                  <span class="ios26-app-icon">${iosGlyphSvg('settings')}</span>
                  <span class="ios26-app-lbl">壁纸</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="browser">
                  <span class="ios26-app-icon">${iosGlyphSvg('safari')}</span>
                  <span class="ios26-app-lbl">浏览器</span>
                </button>
                <button type="button" class="ios26-app-tile" data-iosapp="weather">
                  <span class="ios26-app-icon">${iosGlyphSvg('weather')}</span>
                  <span class="ios26-app-lbl">天气</span>
                </button>
              </div>

              <div class="ios26-music-widget-wrap">
                <div class="ios26-vinyl-card">
                  <button type="button" class="ios26-vinyl-disc" id="iosVinylPhotoBtn" title="点击更换唱片封面">
                    <div class="ios26-vinyl-art">
                      ${customVinylImg
                        ? `<img src="${escapeAttr(customVinylImg)}" alt="">`
                        : `<span class="ios26-vinyl-empty">+</span>`}
                    </div>
                  </button>
                  <div class="ios26-vinyl-meta">
                    <div class="ios26-vm-title">${escapeHtml(activeTrack ? activeTrack.title : `${ch.name} 的播放列表`)}</div>
                    <div class="ios26-vm-artist">${escapeHtml(activeTrack ? (activeTrack.artist || '未知歌手') : 'Apple Music')}</div>
                    <div class="ios26-vm-ctrl">
                      <button type="button" id="iosMcPrev" aria-label="上一首">
                        <svg viewBox="0 0 16 16"><rect x="3.2" y="3.4" width="2" height="9.2" rx="1" fill="currentColor"/><path d="M12.4 4.2a1 1 0 0 0-1.6-.8L5.8 7.2a1 1 0 0 0 0 1.6l5 3.8a1 1 0 0 0 1.6-.8V4.2z" fill="currentColor"/></svg>
                      </button>
                      <button type="button" id="iosMcPlay" aria-label="播放">
                        <svg viewBox="0 0 16 16"><rect x="4" y="3.2" width="2.8" height="9.6" rx="1.4" fill="currentColor"/><rect x="9.2" y="3.2" width="2.8" height="9.6" rx="1.4" fill="currentColor"/></svg>
                      </button>
                      <button type="button" id="iosMcNext" aria-label="下一首">
                        <svg viewBox="0 0 16 16"><rect x="10.8" y="3.4" width="2" height="9.2" rx="1" fill="currentColor"/><path d="M3.6 4.2a1 1 0 0 1 1.6-.8l5 3.8a1 1 0 0 1 0 1.6l-5 3.8a1 1 0 0 1-1.6-.8V4.2z" fill="currentColor"/></svg>
                      </button>
                      <button type="button" class="ios26-vm-heart" id="iosMcHeart" aria-label="喜欢">♥</button>
                    </div>
                  </div>
                </div>
                <span class="ios26-app-lbl">音乐</span>
              </div>
            </div>
            <input type="file" id="iosWidgetPhotoInp" accept="image/*" hidden>
            <input type="file" id="iosVinylPhotoInp" accept="image/*" hidden>
          </div>

          <div class="ios26-dock-spacer"></div>

          <div class="ios26-dock-glass ios26-dock-3">
            <button type="button" class="ios26-dock-btn" data-iosapp="phone" aria-label="通话">
              <span class="ios26-app-icon">${iosGlyphSvg('phone')}</span>
            </button>
            <button type="button" class="ios26-dock-btn" data-iosapp="sms" aria-label="短信">
              <span class="ios26-app-icon">${iosGlyphSvg('messages')}</span>
              ${smsUnreadCnt ? `<span class="ios26-badge">${smsUnreadCnt > 99 ? '99+' : smsUnreadCnt}</span>` : ''}
            </button>
            <button type="button" class="ios26-dock-btn" data-iosapp="mail" aria-label="邮箱">
              <span class="ios26-app-icon">${iosGlyphSvg('mail')}</span>
              ${mailUnreadCnt ? `<span class="ios26-badge">${mailUnreadCnt > 99 ? '99+' : mailUnreadCnt}</span>` : ''}
            </button>
          </div>

          <div class="ios26-homebar-foot" id="iosExitHomeTap" title="退出 Char 的 iPhone">
            <div class="ios26-homebar"></div>
          </div>
        </div>
      `;

      if ($('#iosWidgetPhotoBtn') && $('#iosWidgetPhotoInp')) {
        $('#iosWidgetPhotoBtn').onclick = () => $('#iosWidgetPhotoInp').click();
        $('#iosWidgetPhotoInp').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          cpData.widgetPhoto = await A.readAndCompressImage(f, 720, 0.85);
          A.saveState();
          renderCharphoneSubView();
        };
      }
      if ($('#iosVinylPhotoBtn') && $('#iosVinylPhotoInp')) {
        $('#iosVinylPhotoBtn').onclick = (e) => { e.stopPropagation(); $('#iosVinylPhotoInp').click(); };
        $('#iosVinylPhotoInp').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          cpData.vinylPhoto = await A.readAndCompressImage(f, 512, 0.85);
          A.saveState();
          renderCharphoneSubView();
        };
      }
      if ($('#iosExitHomeTap')) $('#iosExitHomeTap').onclick = () => { delete ch._charphoneRolledThisOpen; A.closeSubView(); };
      const exitBar = $('#iosExitHomeTap');
      if (exitBar) {
        let eSy = 0;
        let eDrag = false;
        const onExitStart = (y) => { eSy = y; eDrag = true; };
        const onExitEnd = (y) => {
          if (!eDrag) return;
          eDrag = false;
          if (y - eSy < -24) { delete ch._charphoneRolledThisOpen; A.closeSubView(); }
        };
        exitBar.ontouchstart = (e) => { if (e.touches?.[0]) onExitStart(e.touches[0].clientY); };
        exitBar.ontouchend = (e) => { if (e.changedTouches?.[0]) onExitEnd(e.changedTouches[0].clientY); };
        exitBar.onpointerdown = (e) => { if (e.pointerType !== 'touch') onExitStart(e.clientY); };
        exitBar.onpointerup = (e) => { if (e.pointerType !== 'touch') onExitEnd(e.clientY); };
      }
      const homeEl = $('.ios26-home');
      if (homeEl) {
        let hSy = 0;
        let hDrag = false;
        homeEl.onpointerdown = (e) => {
          if (e.target.closest('button')) return;
          hSy = e.clientY;
          hDrag = true;
        };
        homeEl.onpointerup = (e) => {
          if (!hDrag) return;
          hDrag = false;
          if (e.clientY - hSy > 85) {
            delete charPhoneUnlocked[ch.id];
            delete charPhoneSessionBat[ch.id];
            renderCharphoneSubView();
          }
        };
      }

      if (A.state.pendingHiddenPhonePeek && A.state.pendingHiddenPhonePeek.charId === ch.id && !A.state.pendingHiddenPhonePeek.autoApplied) {
        const hp = A.state.pendingHiddenPhonePeek;
        hp.autoApplied = true;
        A.saveState();
        charPhoneLiveTimer = setTimeout(() => {
          if (charPhoneApp === 'home' && !$('#subViewLayer')?.hidden) {
            toast(`${ch.name} 刚切进「${hp.title || hp.app}」`);
            charPhoneApp = hp.app || 'notes';
            renderCharphoneSubView();
          }
        }, 1100);
      }
      if ($('#iosMcPlay')) $('#iosMcPlay').onclick = (e) => { e.stopPropagation(); if (typeof A.togglePlayTrack === 'function') A.togglePlayTrack(); };
      if ($('#iosMcPrev')) {
        $('#iosMcPrev').onclick = (e) => {
          e.stopPropagation();
          const list = A.state.customTracks || [];
          if (!list.length) return toast('暂无曲目');
          const idx = Math.max(0, list.findIndex((t) => t.id === A.state.currentTrack?.id));
          A.togglePlayTrack(list[(idx - 1 + list.length) % list.length]);
          renderCharphoneSubView();
        };
      }
      if ($('#iosMcNext')) {
        $('#iosMcNext').onclick = (e) => {
          e.stopPropagation();
          const list = A.state.customTracks || [];
          if (!list.length) return toast('暂无曲目');
          const idx = Math.max(0, list.findIndex((t) => t.id === A.state.currentTrack?.id));
          A.togglePlayTrack(list[(idx + 1) % list.length]);
          renderCharphoneSubView();
        };
      }
      if ($('#iosMcHeart')) {
        $('#iosMcHeart').onclick = (e) => {
          e.stopPropagation();
          e.currentTarget.classList.toggle('liked');
        };
      }

      $$('[data-iosapp]', svBody).forEach((b) => {
        b.onclick = () => {
          const targetApp = b.dataset.iosapp;
          charPhoneApp = targetApp;
          charPhoneChatPeerId = '';
          charPhoneSmsThreadKey = '';
          charPhoneMailKey = '';
          charPhoneNoteKey = '';
          charPhoneExpandMsgs = false;
          let changed = false;
          if (targetApp === 'messages') {
            ((A.state.chats && A.state.chats[ch.id]) || []).forEach((m) => {
              if (m && m.role === 'user' && !m.cpPeekRead) { m.cpPeekRead = true; changed = true; }
            });
          } else if (targetApp === 'sms') {
            (cpData.sms || []).forEach((s) => { if (s && s.unread) { s.unread = false; changed = true; } });
            (A.state.smsMessages || []).forEach((s) => {
              if (s && s.peerId === ch.id && (s.type === 'received' || s.dir === 'in') && !s.cpRead) { s.cpRead = true; changed = true; }
            });
          }
          if (changed) A.saveState();
          renderCharphoneSubView();
        };
      });
      return;
    }

    const renderIosSubPage = () => {
      const renderInner = () => {
        if (charPhoneApp === 'settings') {
          const curWp = cpDataWallpaper(ch);
          return `
            <div class="ios26-wp-studio">
              <div class="ios26-wp-cards">
                <div class="ios26-wp-card-box">
                  <div class="ios26-wp-preview ${curWp ? 'has-img' : ''}" style="${curWp ? `background-image:url('${curWp.replace(/'/g, "\\'")}')` : ''}">
                    <div class="ios26-wp-prev-time">${nowHM()}</div>
                  </div>
                  <span>锁定屏幕</span>
                </div>
                <div class="ios26-wp-card-box">
                  <div class="ios26-wp-preview ${curWp ? 'has-img' : ''}" style="${curWp ? `background-image:url('${curWp.replace(/'/g, "\\'")}')` : ''}">
                    <div class="ios26-wp-prev-blur"></div>
                  </div>
                  <span>主屏幕</span>
                </div>
              </div>
              <div class="ios26-grouped">
                <button type="button" class="ios26-g-row action" id="iosWallpaperBtn"><span style="color:#007aff;font-weight:600;">选取新照片作为壁纸</span><span class="chev">›</span></button>
                <button type="button" class="ios26-g-row action" id="iosWallpaperResetBtn"><span>恢复默认壁纸</span><span class="chev">›</span></button>
              </div>
            </div>
            <input type="file" id="iosWallpaperFile" accept="image/*" hidden>
          `;
        }

        if (charPhoneApp === 'messages') {
          const contacts = real.chatContacts || [];
          const peer = contacts.find((c) => c.id === charPhoneChatPeerId);
          if (peer) {
            const fullList = peer.thread || [];
            const recentLimit = 5;
            const hasMore = peer.isActiveChat && fullList.length > recentLimit && !charPhoneExpandMsgs;
            const list = hasMore ? fullList.slice(-recentLimit) : (peer.isActiveChat ? fullList.slice(-24) : fullList);
            return `
              <div class="ios26-msg-native-head">
                <div class="ios26-msg-av">${peer.avatar ? `<img src="${escapeAttr(peer.avatar)}" alt="">` : escapeHtml((peer.name || '?').slice(0, 1))}</div>
                <div class="ios26-msg-name">${escapeHtml(peer.name)}</div>
                <div class="ios26-msg-sub">${escapeHtml(peer.relLabel || '联系人')}</div>
              </div>
              <div class="ios26-msg-thread ios26-readonly-thread">
                ${hasMore ? `<button type="button" class="ios26-msg-fold-btn" id="iosMsgExpandBtn">更早 ${fullList.length - recentLimit} 条消息已折叠 · 点击展开</button>` : ''}
                ${list.length ? list.map((m) => `
                  <div class="ios26-msg-row ${m.isMeByChar ? 'is-me' : 'is-other'}">
                    <div class="ios26-msg-bbl">${escapeHtml(m.body)}</div>
                  </div>
                `).join('') : `<div class="ios26-g-empty">${escapeHtml(peer.lastMsg || '暂无聊天记录')}</div>`}
              </div>
            `;
          }
          return `
            <div class="ios26-chatlist-native">
              <div class="ios26-notes-search">搜索联系人</div>
              <div class="ios26-grouped">
                ${contacts.length ? contacts.map((c) => `
                  <button type="button" class="ios26-chatlist-row" data-cppeer="${escapeAttr(c.id)}">
                    <div class="ios26-sms-av">${c.avatar ? `<img src="${escapeAttr(c.avatar)}" alt="">` : escapeHtml((c.name || '?').slice(0, 1))}</div>
                    <div class="ios26-sms-main">
                      <div class="ios26-sms-top">
                        <strong>${escapeHtml(c.name)} <em class="ios26-rel-tag">${escapeHtml(c.relLabel || '')}</em></strong>
                        <span>${escapeHtml(c.time || '')}</span>
                      </div>
                      <div class="ios26-sms-prev">${escapeHtml(c.lastMsg || '')}</div>
                    </div>
                  </button>
                `).join('') : '<div class="ios26-g-empty">暂无关系网联系人</div>'}
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'photos') {
          const imgs = real.photos.filter((p) => p.image);
          return imgs.length ? `
            <div class="ios26-photo-grid">
              ${imgs.map((p) => `<div class="ios26-pg-cell"><img src="${escapeAttr(p.image)}" alt=""></div>`).join('')}
            </div>
          ` : '<div class="ios26-g-empty">相册暂无照片</div>';
        }

        if (charPhoneApp === 'weather') {
          const cw = real.cityWeather || {};
          const city = cw.city || ch.location || A.state.userCity || '当前城市';
          const cond = cw.cond || '大部多云';
          const curT = Number.isFinite(cw.temp) ? cw.temp : 12;
          const hiT = curT + 10;
          const loT = curT - 1;
          const aqiVal = Math.max(25, Math.min(180, 42 + ((curT * 11 + city.charCodeAt(0) * 7) % 95)));
          const aqiLbl = aqiVal <= 50 ? '优' : (aqiVal <= 100 ? '良' : '轻度污染');
          const aqiPos = Math.round((aqiVal / 220) * 100);
          const baseH = new Date().getHours();
          const isNight = baseH >= 19 || baseH < 6;
          const hours = Array.from({ length: 6 }, (_, i) => i === 0 ? '现在' : `${(baseH + i) % 24}时`);
          const temps = [curT, curT, curT + 1, curT + 2, curT + 4, curT + 5].map((v) => `${v}°`);
          const cloudSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="#ffffff"><path d="M7 18h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.1 8.5 4.2 4.2 0 0 0 7 18z"/></svg>`;
          const sunSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="#ffd60a"><circle cx="12" cy="12" r="5"/></svg>`;
          const sunriseSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#ffd60a" stroke-width="2"><path d="M12 4v4M5.6 10.6l2.1 2.1M18.4 10.6l-2.1 2.1M3 17h18"/><path d="M8 17a4 4 0 0 1 8 0" fill="#ffd60a"/></svg>`;
          return `
            <div class="ios26-weather-native ${isNight ? 'is-night' : ''}">
              <div class="ios26-wn-hero">
                <div class="ios26-wn-city">${escapeHtml(city)}</div>
                <div class="ios26-wn-temp">${curT}°</div>
                <div class="ios26-wn-hl">最高 ${hiT}°　最低 ${loT}°</div>
                <div class="ios26-wn-cond">${escapeHtml(cond)}</div>
              </div>
              <div class="ios26-wn-card">
                <div class="ios26-wn-aqi-title">${aqiVal} - ${aqiLbl}</div>
                <div class="ios26-wn-aqi-bar"><i style="left:${aqiPos}%;"></i></div>
                <div class="ios26-wn-aqi-sub">当前 AQI (CN) 为 ${aqiVal}。</div>
              </div>
              <div class="ios26-wn-card">
                <div class="ios26-wn-summary">预计局部多云。微风阵风最高 6 米/秒。</div>
                <div class="ios26-wn-hours-7">
                  ${hours.slice(0, 3).map((h, i) => `
                    <div class="ios26-wn-hour">
                      <span>${h}</span>
                      ${cloudSvg}
                      <strong>${temps[i]}</strong>
                    </div>
                  `).join('')}
                  <div class="ios26-wn-hour">
                    <span>06:53</span>
                    ${sunriseSvg}
                    <strong>日出</strong>
                  </div>
                  ${hours.slice(3, 6).map((h, i) => `
                    <div class="ios26-wn-hour">
                      <span>${h}</span>
                      ${i === 2 ? sunSvg : cloudSvg}
                      <strong>${temps[i + 3]}</strong>
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="ios26-wn-card">
                <div class="ios26-wn-card-hd">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  <span>10日天气预报</span>
                </div>
                ${[
                  { d: '今天', icon: cloudSvg, pop: '', lo: loT, hi: hiT },
                  { d: '明天', icon: cloudSvg, pop: '50%', lo: loT - 2, hi: hiT - 4 },
                  { d: '后天', icon: sunSvg, pop: '', lo: loT - 4, hi: hiT - 8 },
                  { d: '周四', icon: sunSvg, pop: '', lo: loT - 3, hi: hiT - 6 },
                  { d: '周五', icon: cloudSvg, pop: '30%', lo: loT - 1, hi: hiT - 3 }
                ].map((r) => `
                  <div class="ios26-wn-day">
                    <span class="d-lbl">${r.d}</span>
                    <span class="d-ic">${r.icon}${r.pop ? `<small>${r.pop}</small>` : ''}</span>
                    <span class="d-lo">${r.lo}°</span>
                    <span class="ios26-wn-bar"><i style="width:${42 + ((r.hi - r.lo) * 2)}%;margin-left:${Math.max(8, (r.lo + 5) * 2)}%;"></i></span>
                    <span class="d-hi">${r.hi}°</span>
                  </div>
                `).join('')}
              </div>
              <div class="ios26-wn-bottom-bar">
                <button type="button" class="ios26-wn-pill-ic" id="iosWeatherBackHome">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6z"/><path d="M9 3v15M15 6v15"/></svg>
                </button>
                <div class="ios26-wn-dots"><i class="on"></i><i></i></div>
                <button type="button" class="ios26-wn-pill-ic" id="iosWeatherListBtn">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/></svg>
                </button>
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'browser') {
          return `
            <div class="ios26-safari-native">
              <div class="ios26-safari-top-search">
                <div class="ios26-safari-url-pill">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
                  <input id="iosSafariUrlInp" type="text" placeholder="搜索或输入网址" value="">
                </div>
              </div>
              <div class="ios26-sf-sec-title">最近浏览</div>
              <div class="ios26-grouped">
                ${real.browser.length ? real.browser.map((b) => `
                  <div class="ios26-g-col">
                    <div class="t"><span>${escapeHtml(b.url || 'apple.com')}</span><span>${escapeHtml(b.time || '')}</span></div>
                    <div class="b">${escapeHtml(b.body || b.title || '')}</div>
                  </div>
                `).join('') : '<div class="ios26-g-empty">暂无浏览记录</div>'}
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'notes') {
          const activeNote = charPhoneNoteKey ? real.notes.find((n) => n.key === charPhoneNoteKey) : null;
          if (activeNote) {
            return `
              <div class="ios26-note-detail">
                <div class="ios26-nd-time">${escapeHtml(activeNote.time || '今天')}</div>
                <div class="ios26-nd-title">${escapeHtml(activeNote.title || '无标题备忘')}</div>
                <div class="ios26-nd-body">${escapeHtml(activeNote.body || '（暂无正文内容）')}</div>
              </div>
            `;
          }
          return `
            <div class="ios26-notes-native">
              <div class="ios26-notes-search">搜索备忘录</div>
              <div class="ios26-notes-sec">全部备忘录 · ${real.notes.length}</div>
              <div class="ios26-grouped">
                ${real.notes.length ? real.notes.map((n) => `
                  <button type="button" class="ios26-note-row is-clickable" data-cpnote="${escapeAttr(n.key)}">
                    <div class="ios26-note-main">
                      <div class="ios26-note-title">${escapeHtml(n.title || '无标题备忘')}</div>
                      <div class="ios26-note-sub"><span>${escapeHtml(n.time || '今天')}</span><span>${escapeHtml((n.body || '').replace(/\s+/g, ' '))}</span></div>
                    </div>
                    <span class="ios26-note-chev">›</span>
                  </button>
                `).join('') : '<div class="ios26-g-empty">暂无备忘录</div>'}
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'health') {
          return `
            <div class="ios26-health-native">
              <div class="ios26-hn-title">摘要</div>
              <div class="ios26-hn-sub">个人收藏</div>
              <div class="ios26-hn-card">
                <div class="ios26-hn-row-hd"><span class="rose">步数</span><span>今天</span></div>
                <div class="ios26-hn-val">${Number.isFinite(Number(real.cpData?.steps)) ? Number(real.cpData.steps).toLocaleString() : '0'} <small>步</small></div>
              </div>
              <div class="ios26-hn-card">
                <div class="ios26-hn-row-hd"><span class="indigo">睡眠</span><span>过去7天</span></div>
                <div class="ios26-hn-val">${real.cpData?.sleepText ? escapeHtml(real.cpData.sleepText) : '--'}</div>
              </div>
              <div class="ios26-hn-card">
                <div class="ios26-hn-row-hd"><span class="teal">心理健康</span><span>状态记录</span></div>
                <div class="ios26-hn-val" style="font-size:16px;">${escapeHtml(ch.moodState || '暂无记录')}</div>
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'sms') {
          const list = real.sms;
          const activeSms = list.find((s) => s.key === charPhoneSmsThreadKey);
          if (activeSms) {
            const th = activeSms.thread || [];
            return `
              <div class="ios26-msg-native-head">
                <div class="ios26-msg-av">${activeSms.avatar ? `<img src="${escapeAttr(activeSms.avatar)}" alt="">` : escapeHtml((activeSms.title || 'T').slice(0, 1))}</div>
                <div class="ios26-msg-name">${escapeHtml(activeSms.title)}</div>
                <div class="ios26-msg-sub">短信会话</div>
              </div>
              <div class="ios26-msg-thread ios26-readonly">
                ${th.length ? th.map((m) => `
                  <div class="ios26-msg-row ${m.isMeByChar ? 'is-me is-sms-green' : 'is-other'}">
                    <div class="ios26-msg-bbl">${escapeHtml(m.body)}</div>
                  </div>
                `).join('') : '<div class="ios26-g-empty">暂无短信内容</div>'}
              </div>
            `;
          }
          return `
            <div class="ios26-sms-native">
              ${list.length ? list.map((s) => `
                <button type="button" class="ios26-sms-row" data-cpsms="${escapeAttr(s.key)}">
                  <div class="ios26-sms-av">${s.avatar ? `<img src="${escapeAttr(s.avatar)}" alt="">` : escapeHtml((s.title || 'T').slice(0, 1))}</div>
                  <div class="ios26-sms-main">
                    <div class="ios26-sms-top"><strong>${escapeHtml(s.title || ch.name)}</strong><span>${escapeHtml(s.time || '')} ›</span></div>
                    <div class="ios26-sms-prev">${escapeHtml(s.body || '')}</div>
                  </div>
                </button>
              `).join('') : '<div class="ios26-g-empty">暂无短信记录</div>'}
            </div>
          `;
        }

        if (charPhoneApp === 'phone') {
          const list = real.phone;
          return `
            <div class="ios26-phone-native">
              <div class="ios26-ph-seg"><span class="${charPhoneMissedOnly ? '' : 'on'}" data-phseg="all">所有通话</span><span class="${charPhoneMissedOnly ? 'on' : ''}" data-phseg="missed">未接来电</span></div>
              <div class="ios26-grouped">
                ${(() => {
                  const shown = charPhoneMissedOnly ? list.filter((p) => p.missed) : list;
                  return shown.length ? shown.map((p) => `
                  <div class="ios26-ph-row">
                    <div class="ios26-ph-ic ${p.missed ? 'is-missed' : ''}">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.2 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1l-2.2 1.9z"/></svg>
                    </div>
                    <div class="ios26-ph-main">
                      <strong class="${p.missed ? 'is-missed' : ''}">${escapeHtml(p.title || ch.name)}</strong>
                      <span>${escapeHtml(p.body || '语音通话')}</span>
                    </div>
                    <div class="ios26-ph-time">${escapeHtml(p.time || '')}</div>
                  </div>
                `).join('') : '<div class="ios26-g-empty">暂无通话记录</div>';
                })()}
              </div>
            </div>
          `;
        }

        if (charPhoneApp === 'mail') {
          const list = real.mail;
          const activeMail = list.find((m) => m.key === charPhoneMailKey);
          if (activeMail) {
            return `
              <div class="ios26-mail-detail">
                <div class="ios26-md-head">
                  <div class="ios26-md-av">${escapeHtml((activeMail.sender || activeMail.title || 'M').slice(0, 1))}</div>
                  <div class="ios26-md-meta">
                    <strong>${escapeHtml(activeMail.sender || activeMail.title)}</strong>
                    <span>收件人：${escapeHtml(activeMail.recipient || ch.name)}</span>
                  </div>
                  <span class="ios26-md-time">${escapeHtml(activeMail.time || '')}</span>
                </div>
                <div class="ios26-md-subj">${escapeHtml(activeMail.subject || activeMail.title || '无主题')}</div>
                <div class="ios26-md-body">${escapeHtml(activeMail.body || '')}</div>
              </div>
            `;
          }
          return `
            <div class="ios26-mail-list">
              ${list.length ? list.map((it) => `
                <button type="button" class="ios26-mail-row" data-cpmail="${escapeAttr(it.key)}">
                  <div class="ios26-mail-dot-col">${it.unread ? '<i class="ios26-unread-dot"></i>' : ''}</div>
                  <div class="ios26-mail-main">
                    <div class="ios26-mail-top">
                      <strong>${escapeHtml(it.title || '')}</strong>
                      <span>${escapeHtml(it.time || '')} ›</span>
                    </div>
                    <div class="ios26-mail-subj">${escapeHtml(it.subject || it.title || '')}</div>
                    <div class="ios26-mail-prev">${escapeHtml((it.body || '').replace(/\s+/g, ' '))}</div>
                  </div>
                </button>
              `).join('') : '<div class="ios26-g-empty">收件箱暂无信件</div>'}
            </div>
          `;
        }

        const list = real.maps || [];
        return `
          <div class="ios26-grouped">
            ${list.length ? list.map((it) => `
              <div class="ios26-g-col">
                <div class="t">
                  <span>${it.unread ? '<i class="ios26-unread-dot"></i>' : ''}${escapeHtml(it.title || '')}</span>
                  <span>${escapeHtml(it.time || '')}</span>
                </div>
                <div class="b">${escapeHtml(it.body || '')}</div>
              </div>
            `).join('') : '<div class="ios26-g-empty">暂无记录</div>'}
          </div>
        `;
      };

      const appTitles = {
        messages: ch.name,
        browser: 'Safari',
        photos: '图库',
        weather: '天气',
        settings: '壁纸',
        notes: '备忘录',
        maps: '地图',
        health: '健康',
        phone: '最近通话',
        sms: '信息',
        mail: '收件箱'
      };

      const renderBottomComposeDock = () => {
        if (charPhoneApp === 'messages' && charPhoneChatPeerId) {
          const peer = (real.chatContacts || []).find((c) => c.id === charPhoneChatPeerId);
          if (peer) {
            return `
              <div class="ios26-compose-dock">
                <div class="ios26-msg-draft-bar">
                  ${peer.draftText
                    ? `<span class="ios26-draft-tag">草稿</span><span class="ios26-draft-txt">${escapeHtml(peer.draftText)}</span>`
                    : `<span class="ios26-draft-placeholder">iMessage / 微信消息</span>`}
                </div>
              </div>
            `;
          }
        }
        if (charPhoneApp === 'sms' && charPhoneSmsThreadKey) {
          const activeSms = (real.sms || []).find((s) => s.key === charPhoneSmsThreadKey);
          if (activeSms) {
            return `
              <div class="ios26-compose-dock">
                <div class="ios26-sms-compose-readonly">
                  <span>短信</span>
                </div>
              </div>
            `;
          }
        }
        if (charPhoneApp === 'mail') {
          const activeMail = charPhoneMailKey ? (real.mail || []).find((m) => m.key === charPhoneMailKey) : null;
          return `
            <div class="ios26-compose-dock">
              <div class="ios26-mail-compose-readonly">
                <span>${activeMail ? `回复 ${escapeHtml(activeMail.sender || activeMail.title || '发件人')}…` : '撰写新邮件…'}</span>
              </div>
            </div>
          `;
        }
        return '';
      };

      svBody.innerHTML = `
        <div class="ios26-screen ios26-app-page ${charPhoneApp === 'weather' ? 'is-weather' : ''}">
          <div class="ios26-app-navbar">
            <button type="button" class="ios26-nav-back" id="iosAppBackBtn">‹ 返回</button>
            <div class="ios26-nav-title">${escapeHtml(appTitles[charPhoneApp] || '应用')}</div>
            <span style="width:48px;"></span>
          </div>
          <div class="ios26-app-scroll">
            <div id="cphoneLiveReplayHost"></div>
            ${renderInner()}
          </div>
          ${renderBottomComposeDock()}
          <div class="ios26-homebar-foot" id="iosAppHomeTap">
            <div class="ios26-homebar ${charPhoneApp === 'weather' ? '' : 'dark'}"></div>
          </div>
        </div>
      `;

      const replayHost = $('#cphoneLiveReplayHost');
      const livePeek = A.state.pendingHiddenPhonePeek;
      if (replayHost && livePeek && livePeek.charId === ch.id && !livePeek.replayed) {
        livePeek.replayed = true;
        A.state.pendingHiddenPhonePeek = null;
        A.saveState();
        const steps = Array.isArray(livePeek.steps) && livePeek.steps.length ? livePeek.steps : ['点开应用', '翻看屏幕记录'];
        replayHost.innerHTML = `
          <div class="cphone-live-box">
            <div class="cphone-live-head">
              <span><i class="cphone-live-dot"></i>${escapeHtml(ch.name)} 刚才在操作…</span>
              <span class="muted">LIVE</span>
            </div>
            <div class="cphone-live-steps">
              ${steps.map((st, idx) => `<div class="cphone-live-step" data-ls="${idx}"><span>○</span><span>${escapeHtml(st)}</span></div>`).join('')}
            </div>
          </div>
        `;
        const stepEls = $$('.cphone-live-step', replayHost);
        stepEls.forEach((el, idx) => {
          setTimeout(() => {
            el.classList.add('on');
            el.firstElementChild.textContent = '●';
            setTimeout(() => {
              el.classList.remove('on');
              el.classList.add('done');
              el.firstElementChild.textContent = '✓';
            }, 650);
          }, idx * 750);
        });
      }

      $('#iosAppBackBtn').onclick = () => {
        if (charPhoneApp === 'messages' && charPhoneChatPeerId) {
          charPhoneChatPeerId = '';
          charPhoneExpandMsgs = false;
          renderCharphoneSubView();
          return;
        }
        if (charPhoneApp === 'sms' && charPhoneSmsThreadKey) {
          charPhoneSmsThreadKey = '';
          renderCharphoneSubView();
          return;
        }
        if (charPhoneApp === 'mail' && charPhoneMailKey) {
          charPhoneMailKey = '';
          renderCharphoneSubView();
          return;
        }
        if (charPhoneApp === 'notes' && charPhoneNoteKey) {
          charPhoneNoteKey = '';
          renderCharphoneSubView();
          return;
        }
        charPhoneApp = 'home';
        renderCharphoneSubView();
      };
      if ($('#iosAppHomeTap')) $('#iosAppHomeTap').onclick = () => { charPhoneChatPeerId = ''; charPhoneSmsThreadKey = ''; charPhoneMailKey = ''; charPhoneNoteKey = ''; charPhoneExpandMsgs = false; charPhoneApp = 'home'; renderCharphoneSubView(); };
      $$('[data-cpnote]', svBody).forEach((row) => {
        row.onclick = () => {
          charPhoneNoteKey = row.dataset.cpnote || '';
          renderCharphoneSubView();
        };
      });
      $$('[data-cppeer]', svBody).forEach((row) => {
        row.onclick = () => {
          charPhoneChatPeerId = row.dataset.cppeer || '';
          charPhoneExpandMsgs = false;
          renderCharphoneSubView();
        };
      });
      $$('[data-cpsms]', svBody).forEach((row) => {
        row.onclick = () => {
          const sk = row.dataset.cpsms || '';
          charPhoneSmsThreadKey = sk;
          let changed = false;
          const targetCpSms = (cpData.sms || []).find((s, idx) => (s.id || `cpsms_${idx}_${s.title}`) === sk);
          if (targetCpSms && targetCpSms.unread) { targetCpSms.unread = false; changed = true; }
          if (sk === `user_${A.getCurrentUser()?.id || 'me'}`) {
            (A.state.smsMessages || []).forEach((s) => {
              if (s && s.peerId === ch.id && (s.type === 'received' || s.dir === 'in') && !s.cpRead) { s.cpRead = true; changed = true; }
            });
          }
          if (changed) A.saveState();
          renderCharphoneSubView();
        };
      });
      $$('[data-cpmail]', svBody).forEach((row) => {
        row.onclick = () => {
          const k = row.dataset.cpmail || '';
          charPhoneMailKey = k;
          let changed = false;
          const targetCp = (cpData.mail || []).find((m, idx) => (m.id || `cpmail_${idx}`) === k);
          if (targetCp && targetCp.unread) {
            targetCp.unread = false;
            changed = true;
          }
          const targetLt = (A.state.letters || []).find((l, idx) => `letter_${l.id || idx}` === k);
          if (targetLt && !targetLt.cpRead) {
            targetLt.cpRead = true;
            changed = true;
          }
          if (changed) A.saveState();
          renderCharphoneSubView();
        };
      });
      if ($('#iosMsgExpandBtn')) {
        $('#iosMsgExpandBtn').onclick = () => {
          charPhoneExpandMsgs = true;
          renderCharphoneSubView();
        };
      }
      $$('[data-phseg]', svBody).forEach((seg) => {
        seg.onclick = () => {
          charPhoneMissedOnly = seg.dataset.phseg === 'missed';
          renderCharphoneSubView();
        };
      });
      if ($('#iosWeatherBackHome')) $('#iosWeatherBackHome').onclick = () => { charPhoneApp = 'home'; renderCharphoneSubView(); };
      if ($('#iosWeatherListBtn')) $('#iosWeatherListBtn').onclick = () => { charPhoneApp = 'home'; renderCharphoneSubView(); };
      if ($('#iosSafariUrlInp')) {
        $('#iosSafariUrlInp').onkeydown = (e) => {
          if (e.key !== 'Enter') return;
          const q = e.currentTarget.value.trim();
          if (!q) return;
          cpData.browser = cpData.browser || [];
          cpData.browser.unshift({ id: uid('cpb'), title: '搜索记录', url: q.includes('.') ? q : 'search.apple.com', body: q, time: nowHM() });
          A.saveState();
          renderCharphoneSubView();
        };
      }
      if ($('#iosWallpaperBtn') && $('#iosWallpaperFile')) {
        $('#iosWallpaperBtn').onclick = () => $('#iosWallpaperFile').click();
        $('#iosWallpaperFile').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          cpData.wallpaper = await A.readAndCompressImage(f, 900, 0.86);
          A.saveState();
          toast('壁纸已更新');
          renderCharphoneSubView();
        };
      }
      if ($('#iosWallpaperResetBtn')) {
        $('#iosWallpaperResetBtn').onclick = () => {
          cpData.wallpaper = '';
          A.saveState();
          toast('已恢复默认壁纸');
          renderCharphoneSubView();
        };
      }
    };

    renderIosSubPage();
  }

  A.hasCharphoneBackTarget = () => charPhoneApp !== 'home' || !!(charPhoneApp === 'messages' && charPhoneChatPeerId);
  A.handleCharphoneBack = () => {
    if (charPhoneApp === 'messages' && charPhoneChatPeerId) {
      charPhoneChatPeerId = '';
      charPhoneExpandMsgs = false;
      renderCharphoneSubView();
      return true;
    }
    if (charPhoneApp === 'sms' && charPhoneSmsThreadKey) {
      charPhoneSmsThreadKey = '';
      renderCharphoneSubView();
      return true;
    }
    if (charPhoneApp === 'mail' && charPhoneMailKey) {
      charPhoneMailKey = '';
      renderCharphoneSubView();
      return true;
    }
    if (charPhoneApp === 'notes' && charPhoneNoteKey) {
      charPhoneNoteKey = '';
      renderCharphoneSubView();
      return true;
    }
    if (charPhoneApp !== 'home') {
      charPhoneApp = 'home';
      renderCharphoneSubView();
      return true;
    }
    const ch = A.getActiveChar();
    if (ch) delete ch._charphoneRolledThisOpen;
    return false;
  };

  A.registerSubView('charphone', renderCharphoneSubView);
})();
