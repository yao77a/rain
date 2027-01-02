(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal, askConfirm } = A;

  const PX_FX_SVG = {
    coin: '<svg viewBox="0 0 12 12" width="12" height="12"><rect x="3" y="1" width="6" height="2" fill="#f59e0b"/><rect x="2" y="3" width="8" height="6" fill="#fbbf24"/><rect x="3" y="9" width="6" height="2" fill="#d97706"/><rect x="5" y="4" width="2" height="4" fill="#fef3c7"/></svg>',
    food: '<svg viewBox="0 0 12 12" width="12" height="12"><rect x="2" y="4" width="8" height="5" fill="#fb7185"/><rect x="4" y="2" width="4" height="2" fill="#fda4af"/><rect x="5" y="1" width="2" height="2" fill="#4ade80"/><rect x="3" y="9" width="6" height="2" fill="#e11d48"/></svg>',
    walk: '<svg viewBox="0 0 12 12" width="12" height="12"><rect x="2" y="2" width="3" height="4" fill="currentColor"/><rect x="2" y="7" width="3" height="2" fill="currentColor"/><rect x="7" y="4" width="3" height="4" fill="currentColor"/><rect x="7" y="9" width="3" height="2" fill="currentColor"/></svg>',
    spark: '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="5" y="1" width="2" height="3" fill="var(--accent)"/><rect x="5" y="8" width="2" height="3" fill="var(--accent)"/><rect x="1" y="5" width="3" height="2" fill="var(--accent)"/><rect x="8" y="5" width="3" height="2" fill="var(--accent)"/></svg>',
    heart: '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="2" y="2" width="3" height="2" fill="#e05260"/><rect x="7" y="2" width="3" height="2" fill="#e05260"/><rect x="1" y="4" width="10" height="3" fill="#e05260"/><rect x="3" y="7" width="6" height="2" fill="#e05260"/><rect x="5" y="9" width="2" height="2" fill="#e05260"/></svg>',
    bubble: '<svg viewBox="0 0 12 12" width="11" height="11"><rect x="3" y="2" width="6" height="2" fill="#60a5fa"/><rect x="2" y="4" width="2" height="4" fill="#60a5fa"/><rect x="8" y="4" width="2" height="4" fill="#60a5fa"/><rect x="3" y="8" width="6" height="2" fill="#60a5fa"/><rect x="4" y="4" width="2" height="2" fill="#bfdbfe"/></svg>'
  };

  function spawnPixelFx(targetEl, kind = 'spark', text = '') {
    const host = $('#phoneScreen') || document.body;
    let layer = $('#pxFxLayer', host);
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'pxFxLayer';
      layer.className = 'px-fx-layer';
      host.appendChild(layer);
    }
    const hr = host.getBoundingClientRect();
    const tr = targetEl ? targetEl.getBoundingClientRect() : null;
    const cx = tr ? (tr.left - hr.left + tr.width * 0.5) : hr.width * 0.5;
    const cy = tr ? (tr.top - hr.top + tr.height * 0.35) : hr.height * 0.45;
    if (text || PX_FX_SVG[kind]) {
      const chip = document.createElement('div');
      chip.className = `px-fx-chip ${kind === 'coin' ? 'is-coin' : (kind === 'food' ? 'is-food' : (kind === 'walk' ? 'is-walk' : ''))}`;
      chip.style.left = `${Math.round(cx)}px`;
      chip.style.top = `${Math.round(cy)}px`;
      chip.innerHTML = `${PX_FX_SVG[kind] || PX_FX_SVG.spark}${text ? `<span>${escapeHtml(text)}</span>` : ''}`;
      layer.appendChild(chip);
      setTimeout(() => chip.remove(), 960);
    }
    const subIcon = kind === 'coin' ? PX_FX_SVG.coin : (kind === 'food' ? PX_FX_SVG.heart : (kind === 'bubble' ? PX_FX_SVG.bubble : PX_FX_SVG.spark));
    for (let i = 0; i < 4; i++) {
      const sp = document.createElement('div');
      sp.className = 'px-fx-spark';
      const angle = (Math.PI * 2 * i) / 4 + (Math.random() * 0.5 - 0.25);
      const dist = 24 + Math.random() * 20;
      sp.style.left = `${Math.round(cx + (Math.random() * 18 - 9))}px`;
      sp.style.top = `${Math.round(cy + (Math.random() * 10 - 5))}px`;
      sp.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      sp.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist - 18)}px`);
      sp.innerHTML = subIcon;
      layer.appendChild(sp);
      setTimeout(() => sp.remove(), 880);
    }
  }

  function ensurePetState() {
    if (!A.state.pet || typeof A.state.pet !== 'object') {
      A.state.pet = {
        name: '糯米团',
        species: '垂耳小兔',
        coCharId: '',
        hunger: 78,
        mood: 84,
        clean: 80,
        level: 1,
        exp: 20,
        coins: 120,
        snacks: 2,
        toys: 1,
        lastTickAt: Date.now(),
        lastFeedAt: Date.now(),
        lastPlayAt: Date.now(),
        lastCleanAt: Date.now(),
        isDead: false,
        isDepressed: false,
        logs: []
      };
    }
    const pet = A.state.pet;
    if (!Array.isArray(pet.logs)) pet.logs = [];
    if (!pet.lastTickAt) pet.lastTickAt = Date.now();
    if (!pet.lastFeedAt) pet.lastFeedAt = Date.now();
    if (!pet.lastPlayAt) pet.lastPlayAt = Date.now();
    if (!pet.lastCleanAt) pet.lastCleanAt = Date.now();
    if (pet.coins === undefined) pet.coins = 120;
    if (pet.snacks === undefined) pet.snacks = 2;
    if (pet.toys === undefined) pet.toys = 1;
    if (pet.isDead === undefined) pet.isDead = false;
    if (pet.isDepressed === undefined) pet.isDepressed = false;
    return pet;
  }

  function syncPetLifecycle(pet) {
    if (!pet || pet.isDead) return;
    const now = Date.now();
    const elapsedMs = Math.max(0, now - pet.lastTickAt);
    const hoursPassed = elapsedMs / 3600000;
    if (hoursPassed >= 0.25) {
      pet.hunger = Math.max(0, Math.round((pet.hunger ?? 78) - hoursPassed * 3.1));
      pet.mood = Math.max(0, Math.round((pet.mood ?? 84) - hoursPassed * 2.4));
      pet.clean = Math.max(0, Math.round((pet.clean ?? 80) - hoursPassed * 2.0));
      pet.lastTickAt = now;
    }
    const unfedDays = (now - pet.lastFeedAt) / 86400000;
    const unplayedHours = (now - pet.lastPlayAt) / 3600000;
    if (unfedDays >= 3 || (pet.hunger <= 0 && unfedDays >= 2)) {
      pet.hunger = 0;
      pet.isDead = true;
      pet.logs.unshift({ time: nowHM(), text: `${pet.name} 因为太久没吃到东西，闭上了眼睛…` });
    } else if (pet.mood <= 12 || unplayedHours >= 48) {
      if (!pet.isDepressed) {
        pet.isDepressed = true;
        pet.logs.unshift({ time: nowHM(), text: `${pet.name} 缩在角落有点想你了` });
      }
    } else if (pet.mood >= 45) {
      pet.isDepressed = false;
    }
  }

  function getPetStatusText(pet) {
    if (pet.isDead) return { headline: '需要唤醒', desc: '太久没有进食，点击下方重新唤醒它。' };
    const notes = [];
    if (pet.hunger < 40) notes.push('肚子有点饿了');
    if (pet.isDepressed || pet.mood < 40) notes.push('想让你陪它玩');
    if (pet.clean < 45) notes.push('毛毛需要梳理');
    return {
      headline: notes.length ? notes[0] : '心情很好',
      desc: notes.length ? notes.join('，') + '。' : '吃得饱饱的、毛发也干干净净，正软乎乎地趴在窗边。'
    };
  }

  let petSubTab = 'status';
  let _petSquishAt = 0;

  function renderPetSubView() {
    const pet = ensurePetState();
    syncPetLifecycle(pet);
    const stInfo = getPetStatusText(pet);
    const coChar = pet.coCharId ? A.getChar(pet.coCharId) : null;
    const user = A.getCurrentUser();
    const chars = (A.state.chars || []).filter((c) => !c.contactDeleted);
    const petKaomojis = {
      '垂耳小兔': { happy: '(՞˶>  ̫ <˶՞)♡', normal: '(՞╹  ̫ ╹՞)ᐝ', hungry: '(՞꩜  ̫ ꩜՞)ᐝ', depressed: '(՞_   ̫  _՞ ̥)', dirty: '(՞> ⌯ <՞)', dead: '(՞×  ̫ ×՞)' },
      '奶牛猫': { happy: 'ᨳ⁺˳⊹⩌⩊⩌✧', normal: '(=⩌  ̫ ⩌=)', hungry: '(=⩌ ﹃ ⩌=)', depressed: '(=^_   ̫  _ ̥^=)', dirty: '(=⩌⌯⩌=)', dead: '(=×  ̫ ×=)' },
      '小柴犬': { happy: 'ദ്ദി(˶ᵔ ワ ᵔ˶)✧', normal: '∪･ᴥ･∪', hungry: '∪･ ﹃ ･∪ಣ', depressed: '∪_   ̫  _ ̥∪', dirty: '∪> ⌯ <∪', dead: '∪×ᴥ×∪' }
    };
    const kSet = petKaomojis[pet.species] || petKaomojis['垂耳小兔'];
    let face = kSet.normal;
    if (pet.isDead) face = kSet.dead;
    else if (pet.isDepressed || pet.mood <= 15) face = kSet.depressed;
    else if (pet.hunger < 30) face = kSet.hungry;
    else if (pet.clean < 30) face = kSet.dirty;
    else if (pet.mood > 75 && pet.hunger >= 50) face = kSet.happy;
    const isRubbing = (Date.now() - _petSquishAt) < 620;
    if (isRubbing && !pet.isDead) face = kSet.happy;

    const filledHearts = Math.max(1, Math.min(5, Math.round((pet.mood ?? 80) / 20)));
    const heartsStr = `${'♥ '.repeat(filledHearts)}${'♡ '.repeat(5 - filledHearts)}`.trim();

    const svTopbar = $('#svTopbar');
    const svFooter = $('#svFooter');
    const svBody = $('#svBody');
    if (svTopbar) svTopbar.style.display = 'none';
    if (svFooter) svFooter.innerHTML = '';
    svBody.classList.add('chat-mode');

    svBody.innerHTML = `
      <div class="min-shell">
        <header class="min-topbar">
          <button type="button" class="min-back-btn" id="petBackBtn" aria-label="返回">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <div class="min-title-col">
            <strong>${escapeHtml(pet.name || '糯米团')}</strong>
            <span>Lv.${pet.level || 1} · ${escapeHtml(pet.species || '垂耳小兔')}</span>
          </div>
          <span style="width:34px;flex:none;"></span>
        </header>

        <div class="min-scroll">
          <div class="min-pet-hud">
            <span class="min-pet-coins">宠币 ${pet.coins} · 零食 ${pet.snacks} · 玩具 ${pet.toys}</span>
            <div class="ovo-pop-wrap">
              <button type="button" class="min-pill-act" id="petInviteBtn">${coChar ? `叫 ${escapeHtml(coChar.name)}` : '邀请 Char'}</button>
              <div class="ovo-pop-menu" id="petInvitePop" style="right:0;left:auto;min-width:130px;max-height:220px;overflow-y:auto;">
                ${chars.length ? chars.map((c) => `<button type="button" class="ovo-pop-item" data-copick="${escapeAttr(c.id)}">${escapeHtml(c.name)}</button>`).join('') : '<div class="ovo-pop-item" style="opacity:.6;">暂无角色</div>'}
              </div>
            </div>
          </div>

          <section class="min-pet-win">
            <div class="min-win-bar">
              <span class="min-win-stars">☆ ☆ ☆</span>
              <span class="min-win-ctrls">— □ ×</span>
            </div>
            <div class="min-win-stage">
              <div class="min-win-loading">
                <span>Love loading...</span>
                <b>${heartsStr}</b>
              </div>
              <div class="min-win-face ${isRubbing ? 'is-rubbing' : ''}" id="petFaceBox">${escapeHtml(face)}</div>
              <div class="min-win-sub">
                ${coChar ? `<span class="min-mini-av">${A.avatarHtml(coChar)}</span><span>和 ${escapeHtml(coChar.name)} 一起云养</span>` : `<span>${escapeHtml(stInfo.headline)}</span>`}
              </div>
            </div>
            <div class="min-win-bottom">
              <span class="min-win-stat">饱腹 ${pet.hunger}% · 心情 ${pet.mood}% · 清洁 ${pet.clean}%</span>
            </div>
          </section>

          ${pet.isDead ? `
            <button type="button" class="min-solid-pill" id="petReviveBtn" style="width:100%;padding:11px 0;">重新唤醒它</button>
          ` : `
            <div class="min-pet-acts">
              <button type="button" class="min-act-pill is-dark" id="petFeedBtn">喂零食</button>
              <button type="button" class="min-act-pill" id="petPlayBtn">玩玩具</button>
              <button type="button" class="min-act-pill" id="petCleanBtn">洗香香</button>
              <button type="button" class="min-act-pill" id="petWorkBtn">去打工</button>
            </div>
          `}

          <div class="min-seg-pill">
            <button type="button" class="${petSubTab === 'status' ? 'active' : ''}" data-ptab="status">状态</button>
            <button type="button" class="${petSubTab === 'shop' ? 'active' : ''}" data-ptab="shop">铺子</button>
            <button type="button" class="${petSubTab === 'diary' ? 'active' : ''}" data-ptab="diary">手记</button>
          </div>

          ${petSubTab === 'status' ? `
            <div class="min-list-stack">
              <div class="min-strip">
                <span class="min-strip-main">${escapeHtml(stInfo.desc)}</span>
              </div>
              <div class="min-strip">
                <span>饱腹度</span>
                <span class="min-strip-val">${pet.hunger}%</span>
              </div>
              <div class="min-strip">
                <span>心情值</span>
                <span class="min-strip-val">${pet.mood}%</span>
              </div>
              <div class="min-strip">
                <span>清洁度</span>
                <span class="min-strip-val">${pet.clean}%</span>
              </div>
              ${coChar ? `
                <button type="button" class="min-strip is-danger" id="petEndCoParentBtn">
                  <span>解除与 ${escapeHtml(coChar.name)} 的共同抚养</span>
                  <span>›</span>
                </button>
              ` : ''}
            </div>
          ` : petSubTab === 'shop' ? (() => {
            const gBag = ensureGachaBag();
            const shopMode = window._petShopMode === 'gacha' ? 'gacha' : 'supply';
            if (window._petGachaSelId && !gBag.some((x) => x.id === window._petGachaSelId)) window._petGachaSelId = '';
            const pickedG = gBag.find((x) => x.id === window._petGachaSelId) || gBag[0] || null;
            const lastG = window._petGachaLastId ? gBag.find((x) => x.id === window._petGachaLastId) : null;
            return `
              <div class="min-list-stack">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <button type="button" class="nb-opt-pill ${shopMode === 'supply' ? 'on' : ''}" data-pshopmode="supply">零食玩具</button>
                    <button type="button" class="nb-opt-pill ${shopMode === 'gacha' ? 'on' : ''}" data-pshopmode="gacha">像素扭蛋 (${gBag.length})</button>
                  </div>
                </div>
                ${shopMode === 'supply' ? `
                  <div class="min-strip" data-pshop="snack_milk" style="cursor:pointer;">
                    <div class="min-strip-col"><strong>小鱼干冻干</strong><small>零食 +2</small></div>
                    <span class="min-dark-chip">18 币</span>
                  </div>
                  <div class="min-strip" data-pshop="snack_cake" style="cursor:pointer;">
                    <div class="min-strip-col"><strong>草莓奶酪块</strong><small>零食 +3</small></div>
                    <span class="min-dark-chip">26 币</span>
                  </div>
                  <div class="min-strip" data-pshop="toy_ball" style="cursor:pointer;">
                    <div class="min-strip-col"><strong>毛绒铃铛球</strong><small>玩具 +2</small></div>
                    <span class="min-dark-chip">35 币</span>
                  </div>
                  <div class="min-strip" data-pshop="toy_wand" style="cursor:pointer;">
                    <div class="min-strip-col"><strong>羽毛逗宠棒</strong><small>玩具 +3</small></div>
                    <span class="min-dark-chip">48 币</span>
                  </div>
                ` : `
                  <div class="gacha-pull-bar">
                    <div class="gacha-pull-left">
                      <span class="px-chat-badge">${lastG ? lastG.svg : '<svg viewBox="0 0 16 16" width="20" height="20" shape-rendering="crispEdges"><rect x="3" y="5" width="10" height="8" fill="var(--accent-soft)"/><rect x="2" y="4" width="12" height="2" fill="var(--accent)"/><rect x="7" y="4" width="2" height="9" fill="var(--accent)"/><rect x="5" y="2" width="2" height="2" fill="var(--accent)"/><rect x="9" y="2" width="2" height="2" fill="var(--accent)"/></svg>'}</span>
                      <div class="min-strip-col">
                        <strong>${lastG ? `抽到了「${escapeHtml(lastG.name)}」` : '像素小盲盒'}</strong>
                        <small>${lastG ? `${lastG.rarity} · ${escapeHtml(lastG.desc)}` : '15 宠币抽一枚随机像素挂件，可送给 Char'}</small>
                      </div>
                    </div>
                    <button type="button" class="min-dark-chip" id="petGachaPullBtn">扭一发 · 15币</button>
                  </div>
                  ${gBag.length ? `
                    <div class="gacha-inv-grid">
                      ${gBag.map((it) => `
                        <button type="button" class="gacha-inv-item ${pickedG?.id === it.id ? 'selected' : ''}" data-pgbag="${escapeAttr(it.id)}">
                          ${it.svg || ''}
                          <strong>${escapeHtml(it.name)}</strong>
                          <span>${escapeHtml(it.rarity || 'N')}</span>
                        </button>
                      `).join('')}
                    </div>
                    ${pickedG ? `
                      <div class="gacha-send-bar">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                          <span class="gacha-send-name">${escapeHtml(pickedG.name)} · ${escapeHtml(pickedG.desc)}</span>
                          <button type="button" class="min-text-link" id="petGachaDropBtn" style="color:var(--danger);flex:none;">丢弃</button>
                        </div>
                        <div class="gacha-send-row">
                          <select id="petGachaTargetSel" class="gacha-char-sel">
                            ${chars.length ? chars.map((c) => `<option value="${escapeAttr(c.id)}" ${(coChar?.id || chars[0]?.id) === c.id ? 'selected' : ''}>送给 ${escapeHtml(c.name)}</option>`).join('') : '<option value="">暂无角色</option>'}
                          </select>
                          <button type="button" class="min-dark-chip" id="petGachaGiftBtn" ${chars.length ? '' : 'disabled'}>送进聊天</button>
                        </div>
                      </div>
                    ` : ''}
                  ` : '<div class="min-empty">盲盒柜还是空的，点右上角扭一发试试手气吧</div>'}
                `}
              </div>
            `;
          })() : `
            <div class="min-list-stack">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="display:flex;align-items:center;gap:12px;">
                  <button type="button" class="min-text-link" id="petRenameBtn">改名</button>
                  <button type="button" class="min-text-link" id="petChangeSpeciesBtn">换宠物</button>
                </div>
                ${(pet.logs || []).length ? '<button type="button" class="min-text-link" id="petLogsClearBtn">清空手记</button>' : ''}
              </div>
              ${(pet.logs || []).length ? `
                ${(pet.logs || []).slice(0, 18).map((l) => `
                  <div class="min-strip">
                    <span class="min-strip-main">${escapeHtml(l.text || '')}</span>
                    <span class="min-strip-time">${escapeHtml(l.time || '')}</span>
                  </div>
                `).join('')}
              ` : '<div class="min-empty">还没有养宠记录</div>'}
            </div>
          `}
        </div>
      </div>
    `;

    $('#petBackBtn').onclick = () => A.closeSubView();
    $$('[data-ptab]', svBody).forEach((b) => {
      b.onclick = () => { petSubTab = b.dataset.ptab; renderPetSubView(); };
    });
    $$('[data-pshopmode]', svBody).forEach((b) => {
      b.onclick = () => { window._petShopMode = b.dataset.pshopmode; renderPetSubView(); };
    });

    const gainExp = (msg, rewardCoins = 8) => {
      pet.exp = (pet.exp || 0) + 25;
      pet.coins = (pet.coins || 0) + rewardCoins;
      if (pet.exp >= 100) {
        pet.level = (pet.level || 1) + 1;
        pet.exp -= 100;
        pet.coins += 30;
        toast(`升到 Lv.${pet.level} 啦`);
      }
      pet.logs.unshift({ time: nowHM(), text: msg });
      if (pet.logs.length > 35) pet.logs.length = 35;
      A.saveState();
      A.syncAllUI();
      renderPetSubView();
    };

    $('#petFaceBox').onclick = () => {
      if (pet.isDead) return;
      _petSquishAt = Date.now();
      spawnPixelFx($('#petFaceBox'), 'heart', '+5 心情');
      pet.mood = Math.min(100, (pet.mood || 0) + 5);
      pet.isDepressed = false;
      pet.lastPlayAt = Date.now();
      gainExp(`${user?.name || '我'} 轻轻揉了揉 ${pet.name}`, 4);
    };

    if ($('#petGachaPullBtn')) {
      $('#petGachaPullBtn').onclick = () => {
        if ((pet.coins || 0) < 15) return toast('宠币不足 15，先点「去打工」赚一点吧');
        pet.coins -= 15;
        const bag = ensureGachaBag();
        const r = Math.random();
        const pool = r < 0.16 ? GACHA_POOL.filter((x) => x.rarity === 'SR')
          : (r < 0.52 ? GACHA_POOL.filter((x) => x.rarity === 'R') : GACHA_POOL.filter((x) => x.rarity === 'N'));
        const tpl = pool[Math.floor(Math.random() * pool.length)] || GACHA_POOL[0];
        const item = { id: uid('gc'), ...tpl, time: nowHM() };
        bag.unshift(item);
        if (bag.length > 40) bag.length = 40;
        window._petGachaLastId = item.id;
        window._petGachaSelId = item.id;
        spawnPixelFx($('#petGachaPullBtn'), 'coin', `${item.rarity} ${item.name}`);
        A.saveState();
        A.syncAllUI();
        renderPetSubView();
      };
    }
    $$('[data-pgbag]', svBody).forEach((b) => {
      b.onclick = () => {
        window._petGachaSelId = b.dataset.pgbag;
        renderPetSubView();
      };
    });
    if ($('#petGachaDropBtn')) {
      $('#petGachaDropBtn').onclick = () => {
        const bag = ensureGachaBag();
        const selId = window._petGachaSelId || bag[0]?.id;
        const item = bag.find((x) => x.id === selId);
        if (!item) return;
        askConfirm(`确定丢弃「${item.name}」吗？`, () => {
          A.state.gachaBag = bag.filter((x) => x.id !== item.id);
          if (window._petGachaLastId === item.id) window._petGachaLastId = '';
          window._petGachaSelId = A.state.gachaBag[0]?.id || '';
          A.saveState();
          renderPetSubView();
          toast(`已丢弃「${item.name}」`);
        }, '丢弃');
      };
    }
    if ($('#petGachaGiftBtn')) {
      $('#petGachaGiftBtn').onclick = () => {
        const bag = ensureGachaBag();
        const selId = window._petGachaSelId || bag[0]?.id;
        const item = bag.find((x) => x.id === selId);
        const targetId = $('#petGachaTargetSel')?.value || '';
        const targetCh = A.getChar(targetId);
        if (!item || !targetCh) return toast('请选择挂件和接收角色');
        if (!A.state.chats) A.state.chats = {};
        const list = A.state.chats[targetCh.id] || (A.state.chats[targetCh.id] = []);
        const idx = bag.findIndex((x) => x.id === item.id);
        if (idx >= 0) bag.splice(idx, 1);
        list.push({
          id: uid('m'),
          role: 'user',
          type: 'gacha_gift',
          itemName: item.name,
          rarity: item.rarity,
          itemSvg: item.svg,
          note: item.desc || '宠物扭蛋抽到的像素挂件',
          content: `[像素挂件] ${item.name}`,
          time: nowHM(),
          ts: Date.now()
        });
        window._petGachaLastId = '';
        window._petGachaSelId = bag[0]?.id || '';
        A.saveState();
        A.syncAllUI();
        renderPetSubView();
        toast(`已将「${item.name}」送给 ${targetCh.name}`);
      };
    }
    if ($('#petLogsClearBtn')) {
      $('#petLogsClearBtn').onclick = () => {
        askConfirm('确定清空全部养宠手记吗？', () => {
          pet.logs = [];
          A.saveState();
          renderPetSubView();
          toast('已清空');
        }, '清空');
      };
    }
    if ($('#petRenameBtn')) {
      $('#petRenameBtn').onclick = () => {
        openModal(`
          <h3>宠物改名</h3>
          <div class="field"><label>新名字</label><input id="petNameInp" value="${escapeAttr(pet.name || '糯米团')}" maxlength="16"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn accent" id="petSaveNameBtn">保存</button>
          </div>
        `);
        $('#petSaveNameBtn').onclick = () => {
          const nextName = ($('#petNameInp')?.value || '').trim();
          if (!nextName) return toast('请输入名字');
          pet.name = nextName;
          pet.logs.unshift({ time: nowHM(), text: `给宠物改名为 ${pet.name}` });
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderPetSubView();
          toast('已改名');
        };
      };
    }
    if ($('#petChangeSpeciesBtn')) {
      $('#petChangeSpeciesBtn').onclick = () => {
        const list = [
          { sp: '垂耳小兔', face: '(՞╹  ̫ ╹՞)ᐝ' },
          { sp: '奶牛猫', face: '(=⩌  ̫ ⩌=)' },
          { sp: '小柴犬', face: '∪･ᴥ･∪' }
        ];
        openModal(`
          <h3>选择宠物</h3>
          <div class="min-list-stack">
            ${list.map((it) => `
              <button type="button" class="min-strip ${pet.species === it.sp ? 'active' : ''}" data-picksp="${escapeAttr(it.sp)}" style="${pet.species === it.sp ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
                <span><strong>${escapeHtml(it.sp)}</strong></span>
                <span style="font-family:monospace;font-size:13px;">${escapeHtml(it.face)}</span>
              </button>
            `).join('')}
          </div>
        `);
        $$('[data-picksp]').forEach((btn) => {
          btn.onclick = () => {
            const sp = btn.dataset.picksp;
            if (!sp) return;
            pet.species = sp;
            pet.logs.unshift({ time: nowHM(), text: `把宠物换成了 ${pet.species}` });
            A.saveState();
            A.syncAllUI();
            closeModal();
            renderPetSubView();
            toast(`已换成 ${pet.species}`);
          };
        });
      };
    }
    if ($('#petEndCoParentBtn')) {
      $('#petEndCoParentBtn').onclick = () => {
        askConfirm(`确定解除与 ${coChar?.name || 'TA'} 的共同抚养吗？`, () => {
          pet.coCharId = '';
          pet.logs.unshift({ time: nowHM(), text: `${user?.name || '我'} 解除了与 ${coChar?.name || 'TA'} 的共同抚养` });
          A.saveState();
          A.syncAllUI();
          renderPetSubView();
          toast('已解除共同抚养');
        }, '解除');
      };
    }
    if ($('#petReviveBtn')) {
      $('#petReviveBtn').onclick = () => {
        const now = Date.now();
        pet.isDead = false;
        pet.isDepressed = false;
        pet.hunger = 60;
        pet.mood = 60;
        pet.clean = 70;
        pet.lastTickAt = now;
        pet.lastFeedAt = now;
        pet.lastPlayAt = now;
        pet.lastCleanAt = now;
        pet.logs.unshift({ time: nowHM(), text: `${user?.name || '我'} 重新唤醒了 ${pet.name}` });
        A.saveState();
        A.syncAllUI();
        renderPetSubView();
      };
    }
    if ($('#petFeedBtn')) {
      $('#petFeedBtn').onclick = () => {
        if ((pet.snacks || 0) <= 0) { petSubTab = 'shop'; renderPetSubView(); return toast('没有零食了，先去铺子买一点吧'); }
        spawnPixelFx($('#petFaceBox') || $('#petFeedBtn'), 'food', '+22 饱腹');
        pet.snacks -= 1;
        pet.hunger = Math.min(100, (pet.hunger || 0) + 22);
        pet.lastFeedAt = Date.now();
        pet.lastTickAt = Date.now();
        gainExp(`${user?.name || '我'} 给 ${pet.name} 喂了小零食`, 10);
      };
    }
    if ($('#petPlayBtn')) {
      $('#petPlayBtn').onclick = () => {
        if ((pet.toys || 0) <= 0) { petSubTab = 'shop'; renderPetSubView(); return toast('没有小玩具了，先去铺子买一个吧'); }
        spawnPixelFx($('#petFaceBox') || $('#petPlayBtn'), 'spark', '+24 心情');
        pet.toys -= 1;
        pet.mood = Math.min(100, (pet.mood || 0) + 24);
        pet.isDepressed = false;
        pet.lastPlayAt = Date.now();
        pet.lastTickAt = Date.now();
        gainExp(`${user?.name || '我'} 陪 ${pet.name} 玩了一会儿`, 12);
      };
    }
    if ($('#petCleanBtn')) {
      $('#petCleanBtn').onclick = () => {
        spawnPixelFx($('#petFaceBox') || $('#petCleanBtn'), 'bubble', '+28 清洁');
        pet.clean = Math.min(100, (pet.clean || 0) + 28);
        pet.mood = Math.min(100, (pet.mood || 0) + 8);
        pet.lastCleanAt = Date.now();
        pet.lastTickAt = Date.now();
        gainExp(`${user?.name || '我'} 帮 ${pet.name} 洗得香喷喷的`, 6);
      };
    }
    if ($('#petWorkBtn')) {
      $('#petWorkBtn').onclick = () => {
        if ((pet.hunger || 0) < 18) return toast('肚子太饿了，先喂点零食再去打工');
        const earn = 16 + Math.floor(Math.random() * 14);
        spawnPixelFx($('#petFaceBox') || $('#petWorkBtn'), 'coin', `+${earn} 币`);
        pet.hunger = Math.max(0, (pet.hunger || 0) - 10);
        pet.clean = Math.max(0, (pet.clean || 0) - 8);
        gainExp(`${pet.name} 出门跑腿赚回 ${earn} 宠币`, earn);
        toast(`赚到了 ${earn} 宠币`);
      };
    }
    $$('[data-pshop]', svBody).forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.pshop;
        const cfg = {
          snack_milk: { cost: 18, type: 'snacks', add: 2, name: '小鱼干冻干' },
          snack_cake: { cost: 26, type: 'snacks', add: 3, name: '草莓奶酪块' },
          toy_ball: { cost: 35, type: 'toys', add: 2, name: '毛绒铃铛球' },
          toy_wand: { cost: 48, type: 'toys', add: 3, name: '羽毛逗宠棒' }
        }[k];
        if (!cfg) return;
        if ((pet.coins || 0) < cfg.cost) return toast('宠币不够啦，点「去打工」就能赚宠币');
        spawnPixelFx(b, 'coin', `-${cfg.cost} 币`);
        pet.coins -= cfg.cost;
        pet[cfg.type] = (pet[cfg.type] || 0) + cfg.add;
        A.saveState();
        renderPetSubView();
        toast(`买到了 ${cfg.name}`);
      };
    });
    const triggerCoPetInteract = async (targetCh) => {
      if (!targetCh) return toast('请先创建一个角色');
      if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API');
      pet.coCharId = targetCh.id;
      const sys = A.buildCharSystemPrompt(targetCh, '你们正在一起云养一只电子宠物。请用第一人称写一句你此刻照看/逗玩这只宠物的真实短描写（45字内），并给出动作(feed/play/clean)。严格返回 JSON：{"act":"feed|play|clean","text":"描写"}', '', targetCh.id, { skipChatProtocol: true });
      const res = await A.callAI(sys, [{ role: 'user', content: `来看看你们共同照看的「${pet.name}」（${pet.species}，饱腹${pet.hunger}%、心情${pet.mood}%、清洁${pet.clean}%）` }], 160);
      if (res.ok && res.text) {
        let act = 'play';
        let txt = res.text.trim();
        try {
          const jm = txt.match(/\{[\s\S]*\}/);
          if (jm) {
            const obj = JSON.parse(jm[0]);
            act = obj.act || 'play';
            txt = obj.text || txt;
          }
        } catch (_) {}
        if (act === 'feed') { pet.hunger = Math.min(100, pet.hunger + 18); pet.lastFeedAt = Date.now(); }
        else if (act === 'clean') { pet.clean = Math.min(100, pet.clean + 20); pet.lastCleanAt = Date.now(); }
        else { pet.mood = Math.min(100, pet.mood + 20); pet.lastPlayAt = Date.now(); pet.isDepressed = false; }
        gainExp(`${targetCh.name}：${txt}`, 15);
      } else {
        toast(res.error || '互动失败');
      }
    };
    $('#petInviteBtn').onclick = (e) => {
      e.stopPropagation();
      if (coChar) { triggerCoPetInteract(coChar); return; }
      if (!chars.length) return toast('请先创建一个角色');
      if (chars.length === 1) { triggerCoPetInteract(chars[0]); return; }
      $('#petInvitePop')?.classList.toggle('show');
    };
    $$('[data-copick]', svBody).forEach((b) => {
      b.onclick = () => {
        $('#petInvitePop')?.classList.remove('show');
        const picked = A.getChar(b.dataset.copick);
        if (picked) triggerCoPetInteract(picked);
      };
    });
  }

  A.registerSubView('pet', renderPetSubView);

  let qaTab = 'quiz';
  let qaCharId = '';
  let qaQuizState = null;
  let qaAnonAlias = '路过的小猫';

  function ensureQaState() {
    if (!A.state.qaHub || typeof A.state.qaHub !== 'object') {
      A.state.qaHub = { quizBest: 0, quizPlayed: 0, quizHistory: [], anonBox: [], hundredList: [] };
    }
    const qh = A.state.qaHub;
    if (!Array.isArray(qh.quizHistory)) qh.quizHistory = [];
    if (!Array.isArray(qh.anonBox)) qh.anonBox = [];
    if (!Array.isArray(qh.hundredList)) qh.hundredList = [];
    return qh;
  }

  function renderQaHubSubView(opts = {}) {
    if (opts && opts.tab) qaTab = opts.tab;
    const qh = ensureQaState();
    const chars = (A.state.chars || []).filter((c) => !c.contactDeleted);
    if (!qaCharId || !chars.some((c) => c.id === qaCharId)) {
      qaCharId = (A.getActiveChar() || chars[0])?.id || '';
    }
    const curChar = A.getChar(qaCharId) || chars[0] || null;

    const svTopbar = $('#svTopbar');
    const svFooter = $('#svFooter');
    const svBody = $('#svBody');
    if (svTopbar) svTopbar.style.display = 'none';
    if (svFooter) svFooter.innerHTML = '';
    svBody.classList.add('chat-mode');

    svBody.innerHTML = `
      <div class="min-shell">
        <header class="min-topbar">
          <button type="button" class="min-back-btn" id="qaBackBtn" aria-label="返回">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <div class="min-title-col">
            <strong>问答手账</strong>
            <span>${escapeHtml(curChar ? curChar.name : '未选角色')}</span>
          </div>
          <div class="ovo-pop-wrap">
            <button type="button" class="min-av-btn" id="qaCharPickBtn" title="切换对象">${curChar ? A.avatarHtml(curChar) : '?'}</button>
            <div class="ovo-pop-menu" id="qaCharPickPop" style="right:0;left:auto;min-width:130px;max-height:220px;overflow-y:auto;">
              ${chars.length ? chars.map((c) => `<button type="button" class="ovo-pop-item" data-qacharpick="${escapeAttr(c.id)}">${escapeHtml(c.name)}</button>`).join('') : '<div class="ovo-pop-item" style="opacity:.6;">暂无角色</div>'}
            </div>
          </div>
        </header>

        <div class="min-scroll">
          <div class="min-seg-pill">
            <button type="button" class="${qaTab === 'quiz' ? 'active' : ''}" data-qatab="quiz">默契</button>
            <button type="button" class="${qaTab === 'anon' ? 'active' : ''}" data-qatab="anon">匿名箱</button>
            <button type="button" class="${qaTab === 'hundred' ? 'active' : ''}" data-qatab="hundred">百问</button>
          </div>
          <div id="qaBodyHost" class="min-qa-host"></div>
        </div>
      </div>
    `;

    $('#qaBackBtn').onclick = () => A.closeSubView();
    if ($('#qaCharPickBtn')) {
      $('#qaCharPickBtn').onclick = (e) => {
        e.stopPropagation();
        if (chars.length <= 1) return;
        $('#qaCharPickPop')?.classList.toggle('show');
      };
      $$('[data-qacharpick]', svBody).forEach((b) => {
        b.onclick = () => {
          $('#qaCharPickPop')?.classList.remove('show');
          qaCharId = b.dataset.qacharpick;
          if (qaQuizState && !qaQuizState.done) qaQuizState = null;
          renderQaHubSubView();
        };
      });
    }
    $$('[data-qatab]', svBody).forEach((b) => {
      b.onclick = () => { qaTab = b.dataset.qatab || 'quiz'; renderQaHubSubView(); };
    });

    const host = $('#qaBodyHost');

    if (qaTab === 'quiz') {
      if (!qaQuizState) {
        const themes = ['日常习惯', '恋爱观', '回忆片段', '饮食偏好'];
        const curTopic = window._qaQuizTopic || themes[0];
        const curCount = window._qaQuizCount || 5;
        host.innerHTML = `
          <div class="min-clean-card">
            <div class="min-qa-intro-av">${curChar ? A.avatarHtml(curChar) : '?'}</div>
            <div class="min-qa-intro-title">${escapeHtml(curChar ? `和 ${curChar.name} 测一测` : '请先创建角色')}</div>
            <div class="min-qa-intro-sub">最高默契 ${qh.quizBest || 0}/5 · 已测 ${qh.quizPlayed || 0} 次</div>
            <div class="min-chip-row">
              ${themes.map((t) => `<button type="button" class="min-chip ${curTopic === t ? 'active' : ''}" data-qatheme="${escapeAttr(t)}">${escapeHtml(t)}</button>`).join('')}
            </div>
            <div class="min-input-pill">
              <input id="qaQuizTopicInp" value="${escapeAttr(curTopic)}" placeholder="输入任意出题方向…">
              <button type="button" class="min-chip ${curCount === 8 ? 'active' : ''}" id="qaToggle8Btn">${curCount} 题</button>
            </div>
            <button type="button" class="min-solid-pill" id="qaQuizStartBtn" ${!curChar ? 'disabled' : ''}>开始测验</button>
          </div>
          ${qh.quizHistory.length ? `
            <div class="min-list-stack">
              ${qh.quizHistory.slice(0, 8).map((h) => `
                <div class="min-strip">
                  <div class="min-strip-col"><strong>${escapeHtml(h.charName)} · ${escapeHtml(h.topic || '综合')}</strong><small>${escapeHtml(h.verdict || '')} · ${escapeHtml(h.time || '')}</small></div>
                  <span class="min-strip-val">${h.score}/${h.total}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        `;
        $$('[data-qatheme]', host).forEach((b) => {
          b.onclick = () => {
            window._qaQuizTopic = b.dataset.qatheme;
            if ($('#qaQuizTopicInp')) $('#qaQuizTopicInp').value = window._qaQuizTopic;
            $$('[data-qatheme]', host).forEach((x) => x.classList.toggle('active', x === b));
          };
        });
        if ($('#qaToggle8Btn')) {
          $('#qaToggle8Btn').onclick = () => {
            window._qaQuizCount = curCount === 5 ? 8 : 5;
            renderQaHubSubView();
          };
        }
        if ($('#qaQuizStartBtn') && curChar) {
          $('#qaQuizStartBtn').onclick = async () => {
            if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
            const topic = ($('#qaQuizTopicInp')?.value || '').trim() || '日常习惯';
            window._qaQuizTopic = topic;
            const cnt = curCount;
            const sys = A.buildCharSystemPrompt(curChar, '请严格返回纯 JSON 数组，不要 markdown 代码块。', '', curChar.id, { skipChatProtocol: true });
            const prompt = `请围绕「${topic}」，结合你的人设、喜好与相处细节，出 ${cnt} 道关于你的默契选择题（每题 4 个选项）。严格返回 JSON 数组：[{"q":"问题","options":["选项1","选项2","选项3","选项4"],"answer":0,"comment":"选完后你的简短吐槽或回应(25字内)"}]`;
            const res = await A.callAI(sys, [{ role: 'user', content: prompt }], cnt > 5 ? 1400 : 950);
            if (!res.ok || !res.text) return toast(res.error || '出题失败');
            try {
              const jm = res.text.replace(/```json|```/gi, '').trim().match(/\[[\s\S]*\]/);
              const arr = JSON.parse(jm ? jm[0] : res.text);
              if (!Array.isArray(arr) || !arr.length) throw new Error('empty');
              qaQuizState = { charId: curChar.id, charName: curChar.name, topic, questions: arr.slice(0, cnt), idx: 0, score: 0, picks: [], picked: null, done: false };
              renderQaHubSubView();
            } catch (_) {
              toast('题目格式解析失败，请重试');
            }
          };
        }
        return;
      }

      if (qaQuizState.done) {
        const total = Math.max(1, qaQuizState.questions.length);
        const pct = Math.round((qaQuizState.score / total) * 100);
        const rank = pct >= 85 ? '灵魂共振' : (pct >= 60 ? '心照不宣' : (pct >= 40 ? '渐入佳境' : '再多聊聊'));
        const target = A.getChar(qaQuizState.charId) || curChar;
        const wrongList = qaQuizState.questions
          .map((q, i) => ({ q, pick: qaQuizState.picks?.[i], i }))
          .filter((x) => x.pick !== x.q.answer);
        host.innerHTML = `
          <div class="min-clean-card">
            <div class="min-pct-num">${pct}%</div>
            <div class="min-qa-intro-title">${rank}</div>
            <div class="min-qa-intro-sub">与 ${escapeHtml(qaQuizState.charName || 'TA')} · 答对 ${qaQuizState.score} / ${total} 题</div>
            <div class="min-two-acts">
              <button type="button" class="min-act-pill is-dark" id="qaQuizRestartBtn">再来一局</button>
              <button type="button" class="min-act-pill" id="qaQuizShareBtn">发给 TA</button>
            </div>
          </div>
          ${wrongList.length ? `
            <div class="min-list-stack">
              ${wrongList.map((w) => `
                <div class="min-strip" style="flex-direction:column;align-items:flex-start;gap:4px;">
                  <strong style="font-size:12px;">${escapeHtml(w.q.q)}</strong>
                  <small>答案：${escapeHtml(w.q.options?.[w.q.answer] || '')}</small>
                </div>
              `).join('')}
            </div>
          ` : ''}
        `;
        $('#qaQuizRestartBtn').onclick = () => { qaQuizState = null; renderQaHubSubView(); };
        $('#qaQuizShareBtn').onclick = () => {
          if (!target) return;
          if (!A.state.chats[target.id]) A.state.chats[target.id] = [];
          A.state.chats[target.id].push({
            id: uid('m'),
            role: 'user',
            content: `我刚做完关于你的「${qaQuizState.topic || '默契'}」测验，默契度 ${pct}%（${qaQuizState.score}/${total}）！`,
            time: nowHM(),
            ts: Date.now()
          });
          A.saveState();
          toast(`已发送到与 ${target.name} 的聊天`);
        };
        return;
      }

      const q = qaQuizState.questions[qaQuizState.idx];
      const hasPicked = qaQuizState.picked !== null;
      const peerObj = A.getChar(qaQuizState.charId) || curChar;
      host.innerHTML = `
        <div class="min-quiz-stage">
          <div class="min-quiz-dots">
            ${qaQuizState.questions.map((it, i) => {
              let cls = 'min-q-dot';
              if (i === qaQuizState.idx) cls += ' cur';
              else if (i < (qaQuizState.picks?.length || 0)) cls += qaQuizState.picks[i] === it.answer ? ' ok' : ' bad';
              return `<i class="${cls}"></i>`;
            }).join('')}
          </div>
          <div class="min-quiz-q">${escapeHtml(q.q)}</div>
          <div class="min-list-stack">
            ${(q.options || []).map((opt, i) => {
              let cls = 'min-strip is-opt';
              if (hasPicked) {
                if (i === q.answer) cls += ' is-right';
                else if (i === qaQuizState.picked) cls += ' is-wrong';
              }
              return `<button type="button" class="${cls}" data-qaopt="${i}" ${hasPicked ? 'disabled' : ''}><span>${escapeHtml(opt)}</span><span>›</span></button>`;
            }).join('')}
          </div>
          ${hasPicked ? `
            <div class="min-reply-toast">
              <div class="min-mini-av">${peerObj ? A.avatarHtml(peerObj) : 'TA'}</div>
              <span>${escapeHtml(q.comment || '')}</span>
            </div>
            <div class="min-two-acts" style="margin-top:4px;">
              <button type="button" class="min-act-pill" id="qaSendThisQBtn">发到聊天</button>
              <button type="button" class="min-act-pill is-dark" id="qaQuizNextBtn">${qaQuizState.idx + 1 >= qaQuizState.questions.length ? '看结果' : '下一题'}</button>
            </div>
          ` : ''}
        </div>
      `;
      $$('[data-qaopt]', host).forEach((b) => {
        b.onclick = () => {
          if (qaQuizState.picked !== null) return;
          const idx = Number(b.dataset.qaopt);
          qaQuizState.picked = idx;
          qaQuizState.picks[qaQuizState.idx] = idx;
          if (idx === q.answer) qaQuizState.score += 1;
          renderQaHubSubView();
        };
      });
      if ($('#qaSendThisQBtn') && peerObj) {
        $('#qaSendThisQBtn').onclick = () => {
          if (!A.state.chats[peerObj.id]) A.state.chats[peerObj.id] = [];
          A.state.chats[peerObj.id].push({ id: uid('m'), role: 'user', content: `刚才默契测验出到：「${q.q}」——我选了「${q.options?.[qaQuizState.picked] || ''}」`, time: nowHM(), ts: Date.now() });
          A.saveState();
          toast(`已发给 ${peerObj.name}`);
        };
      }
      if ($('#qaQuizNextBtn')) {
        $('#qaQuizNextBtn').onclick = () => {
          if (qaQuizState.idx + 1 >= qaQuizState.questions.length) {
            qaQuizState.done = true;
            qh.quizPlayed = (qh.quizPlayed || 0) + 1;
            const total = Math.max(1, qaQuizState.questions.length);
            const pct = Math.round((qaQuizState.score / total) * 100);
            if (total === 5) qh.quizBest = Math.max(qh.quizBest || 0, qaQuizState.score);
            qh.quizHistory.unshift({
              id: uid('qh'),
              charName: qaQuizState.charName,
              topic: qaQuizState.topic,
              score: qaQuizState.score,
              total,
              verdict: pct >= 85 ? '灵魂共振' : (pct >= 60 ? '心照不宣' : '再多聊聊'),
              time: nowHM()
            });
            if (qh.quizHistory.length > 20) qh.quizHistory.length = 20;
            A.saveState();
            A.syncAllUI();
          } else {
            qaQuizState.idx += 1;
            qaQuizState.picked = null;
          }
          renderQaHubSubView();
        };
      }
      return;
    }

    if (qaTab === 'anon') {
      const aliases = ['路过的小猫', '匿名朋友', '深夜树洞'];
      host.innerHTML = `
        <div class="min-clean-card" style="align-items:stretch;text-align:left;gap:10px;">
          ${curChar ? `
            <div class="min-chip-row" style="justify-content:flex-start;">
              ${aliases.map((al) => `<button type="button" class="min-chip ${qaAnonAlias === al ? 'active' : ''}" data-qaalias="${escapeAttr(al)}">${escapeHtml(al)}</button>`).join('')}
              <button type="button" class="min-text-link" id="qaAnonRandBtn" style="margin-left:auto;">自翻一条</button>
            </div>
            <div class="min-input-pill">
              <input id="qaAnonInp" placeholder="Send anonymous note to ${escapeAttr(curChar.name)}...">
              <button type="button" class="min-dark-chip" id="qaAnonSendBtn">投递</button>
            </div>
          ` : '<div class="min-empty">请先创建一个角色</div>'}
        </div>

        <div class="min-list-stack">
          ${qh.anonBox.length ? `
            <div style="display:flex;justify-content:flex-end;">
              <button type="button" class="min-text-link" id="qaAnonClrBtn">清空纸条</button>
            </div>
            ${qh.anonBox.map((it) => {
              const cObj = A.getChar(it.charId) || { name: it.charName || 'TA' };
              const fList = Array.isArray(it.followups) ? it.followups : [];
              return `
                <div class="min-note-card">
                  <div class="min-note-q">
                    <span class="min-note-tag">${escapeHtml(it.alias || '匿名')}</span>
                    <strong>${escapeHtml(it.question)}</strong>
                  </div>
                  <div class="min-note-a">
                    <div class="min-mini-av">${A.avatarHtml(cObj)}</div>
                    <div class="min-note-a-body">
                      <span>${escapeHtml(it.answer)}</span>
                      ${fList.length ? fList.map((f) => `<div class="min-note-fu"><em>${escapeHtml(f.who)}：</em>${escapeHtml(f.text)}</div>`).join('') : ''}
                    </div>
                  </div>
                  <div class="min-note-foot">
                    <span>${escapeHtml(it.time || '')}</span>
                    <div style="display:flex;gap:10px;">
                      <button type="button" class="min-text-link" data-anonfu="${escapeAttr(it.id)}">追问</button>
                      <button type="button" class="min-text-link" data-anondel="${escapeAttr(it.id)}">删除</button>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          ` : '<div class="min-empty">还没有投递过匿名纸条</div>'}
        </div>
      `;
      $$('[data-qaalias]', host).forEach((b) => {
        b.onclick = () => { qaAnonAlias = b.dataset.qaalias; renderQaHubSubView(); };
      });
      if ($('#qaAnonSendBtn') && curChar) {
        const doSend = async () => {
          const qTxt = $('#qaAnonInp').value.trim();
          if (!qTxt) return toast('请先写下问题');
          if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
          const sys = A.buildCharSystemPrompt(curChar, `你收到了一个署名为「${qaAnonAlias}」的匿名提问箱纸条（不确定对方是谁）。请完全按自己的人设真实回答（60~140字），不要输出标签。`, '', curChar.id, { skipChatProtocol: true });
          const res = await A.callAI(sys, [{ role: 'user', content: `匿名提问：${qTxt}` }], 280);
          if (!res.ok || !res.text) return toast(res.error || '回答失败');
          qh.anonBox.unshift({ id: uid('qa'), charId: curChar.id, charName: curChar.name, alias: qaAnonAlias, question: qTxt, answer: res.text.trim(), followups: [], time: nowHM() });
          if (qh.anonBox.length > 30) qh.anonBox.length = 30;
          A.saveState();
          A.syncAllUI();
          renderQaHubSubView();
        };
        $('#qaAnonSendBtn').onclick = doSend;
        $('#qaAnonInp').onkeydown = (e) => { if (e.key === 'Enter') doSend(); };
      }
      if ($('#qaAnonRandBtn') && curChar) {
        $('#qaAnonRandBtn').onclick = async () => {
          if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
          const sys = A.buildCharSystemPrompt(curChar, '你正在翻看自己的匿名提问箱，请自己编一个匿名网友可能会问你的问题并现场作答。严格返回 JSON：{"alias":"匿名马甲","q":"问题","a":"你的回答(60~120字)"}', '', curChar.id, { skipChatProtocol: true });
          const res = await A.callAI(sys, [{ role: 'user', content: '随机抽一条匿名提问箱纸条作答' }], 280);
          if (!res.ok || !res.text) return toast(res.error || '生成失败');
          let alias = '箱底网友';
          let q = '最近有没有什么特别在意的人？';
          let a = res.text.trim();
          try {
            const jm = res.text.replace(/```json|```/gi, '').trim().match(/\{[\s\S]*\}/);
            if (jm) {
              const o = JSON.parse(jm[0]);
              if (o.alias) alias = o.alias;
              if (o.q) q = o.q;
              if (o.a) a = o.a;
            }
          } catch (_) {}
          qh.anonBox.unshift({ id: uid('qa'), charId: curChar.id, charName: curChar.name, alias, question: q, answer: a, followups: [], time: nowHM() });
          A.saveState();
          A.syncAllUI();
          renderQaHubSubView();
        };
      }
      $$('[data-anonfu]', host).forEach((b) => {
        b.onclick = () => {
          const item = qh.anonBox.find((x) => x.id === b.dataset.anonfu);
          if (!item) return;
          openModal(`
            <h3>继续追问</h3>
            <div class="muted" style="margin-bottom:8px;">${escapeHtml(item.question)}</div>
            <div class="field"><textarea id="qaFuInp" rows="3" placeholder="输入追问的话…"></textarea></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn" id="qaFuCan">取消</button>
              <button type="button" class="btn accent" id="qaFuSend">发送</button>
            </div>
          `);
          $('#qaFuCan').onclick = closeModal;
          $('#qaFuSend').onclick = async () => {
            const fTxt = $('#qaFuInp').value.trim();
            if (!fTxt) return toast('请输入追问内容');
            const target = A.getChar(item.charId) || curChar;
            if (!target) return;
            if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
            closeModal();
            const sys = A.buildCharSystemPrompt(target, `你在匿名提问箱回复了「${item.question}」并回答「${item.answer}」，现在原提问者继续追问，请自然接茬回复（50~110字）。`, '', target.id, { skipChatProtocol: true });
            const res = await A.callAI(sys, [{ role: 'user', content: `继续追问：${fTxt}` }], 220);
            if (!res.ok || !res.text) return toast(res.error || '回复失败');
            if (!Array.isArray(item.followups)) item.followups = [];
            item.followups.push({ who: item.alias || '匿名', text: fTxt }, { who: target.name, text: res.text.trim() });
            A.saveState();
            renderQaHubSubView();
          };
        };
      });
      if ($('#qaAnonClrBtn')) {
        $('#qaAnonClrBtn').onclick = () => {
          askConfirm('确定清空全部匿名问答记录吗？', () => {
            qh.anonBox = [];
            A.saveState();
            A.syncAllUI();
            renderQaHubSubView();
          }, '清空');
        };
      }
      $$('[data-anondel]', host).forEach((b) => {
        b.onclick = () => {
          qh.anonBox = qh.anonBox.filter((x) => x.id !== b.dataset.anondel);
          A.saveState();
          A.syncAllUI();
          renderQaHubSubView();
        };
      });
      return;
    }

    const hundredCats = {
      '心动': ['第一次见面时，你对对方的第一印象是什么？', '对方做过哪件小事让你至今印象深刻？', '你最喜欢对方叫你什么称呼？', '有没有一瞬间觉得幸好认识了对方？'],
      '日常': ['如果一起去旅行，你最想带对方去哪里？', '两个人宅在家里一整天会怎么安排？', '对方身上哪个小毛病其实你觉得很可爱？', '如果今天必须一起吃一顿饭，你会点什么？'],
      '真心': ['吵架或闹别扭时，你心里通常在想什么？', '你最怕失去或错过关于对方的什么？', '有没有一直想对对方说却没说出口的话？', '如果明天是世界末日，今天想和对方做什么？']
    };
    const catKeys = Object.keys(hundredCats);
    const curCat = window._qaHundredCat && hundredCats[window._qaHundredCat] ? window._qaHundredCat : catKeys[0];
    host.innerHTML = `
      <div class="min-clean-card" style="align-items:stretch;text-align:left;gap:10px;">
        ${curChar ? `
          <div class="min-chip-row" style="justify-content:flex-start;">
            ${catKeys.map((k) => `<button type="button" class="min-chip ${curCat === k ? 'active' : ''}" data-qhcat="${escapeAttr(k)}">${escapeHtml(k)}</button>`).join('')}
            <span class="muted" style="margin-left:auto;">${qh.hundredList.length * 3}/100</span>
          </div>
          <div class="min-input-pill">
            <input id="qaHundredCustomInp" placeholder="自定义一题，或直接点右边抽取…">
            <button type="button" class="min-dark-chip" id="qaHundredGenBtn">抽取</button>
          </div>
        ` : '<div class="min-empty">请先创建一个角色</div>'}
      </div>

      <div class="min-list-stack">
        ${qh.hundredList.length ? `
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="min-text-link" id="qa100ClrBtn">清空归档</button>
          </div>
          ${qh.hundredList.map((it) => {
            const items = Array.isArray(it.items) ? it.items : [{ q: it.cat || '问答', a: it.body || '' }];
            return `
              <div class="min-note-card">
                <div class="min-note-foot" style="padding-top:0;border-top:none;">
                  <span>${escapeHtml(it.charName || 'TA')} · ${escapeHtml(it.cat || '百问')} #${it.no || 1}</span>
                  <button type="button" class="min-text-link" data-q100del="${escapeAttr(it.id)}">删除</button>
                </div>
                ${items.map((qa, qi) => `
                  <div class="min-100-row">
                    <div class="min-100-q">${escapeHtml(qa.q)}</div>
                    <div class="min-100-a">${escapeHtml(qa.a)}</div>
                    ${qa.myAns ? `<div class="min-100-me">我：${escapeHtml(qa.myAns)}</div>` : ''}
                    <div style="display:flex;justify-content:flex-end;">
                      <button type="button" class="min-text-link" data-q100me="${escapeAttr(it.id)}:${qi}">${qa.myAns ? '改我的回答' : '+ 我的回答'}</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `;
          }).join('')}
        ` : '<div class="min-empty">点上方「抽取」解锁百问百答</div>'}
      </div>
    `;
    $$('[data-qhcat]', host).forEach((b) => {
      b.onclick = () => { window._qaHundredCat = b.dataset.qhcat; renderQaHubSubView(); };
    });
    if ($('#qaHundredGenBtn') && curChar) {
      const doGen100 = async () => {
        if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
        const customQ = ($('#qaHundredCustomInp')?.value || '').trim();
        const pool = [...hundredCats[curCat]].sort(() => Math.random() - 0.5);
        const picked = customQ ? [customQ, pool[0], pool[1]] : pool.slice(0, 3);
        const sys = A.buildCharSystemPrompt(curChar, '你们正在玩情侣/挚友百问百答。请严格返回 JSON 数组：[{"q":"问题","a":"你的回答(25~80字)"}]，不要 markdown 代码块。', '', curChar.id, { skipChatProtocol: true });
        const prompt = `请真诚自然地回答这 3 个问题：\n1. ${picked[0]}\n2. ${picked[1]}\n3. ${picked[2]}`;
        const res = await A.callAI(sys, [{ role: 'user', content: prompt }], 640);
        if (!res.ok || !res.text) return toast(res.error || '生成失败');
        let items = null;
        try {
          const jm = res.text.replace(/```json|```/gi, '').trim().match(/\[[\s\S]*\]/);
          const arr = JSON.parse(jm ? jm[0] : res.text);
          if (Array.isArray(arr) && arr.length) {
            items = arr.slice(0, 3).map((x, idx) => ({ q: x.q || picked[idx] || '问题', a: String(x.a || '').trim(), myAns: '' }));
          }
        } catch (_) {}
        if (!items) items = [{ q: picked.join(' / '), a: res.text.trim(), myAns: '' }];
        qh.hundredList.unshift({ id: uid('q100'), no: qh.hundredList.length + 1, cat: curCat, charId: curChar.id, charName: curChar.name, items, time: nowHM() });
        if (qh.hundredList.length > 30) qh.hundredList.length = 30;
        A.saveState();
        A.syncAllUI();
        renderQaHubSubView();
      };
      $('#qaHundredGenBtn').onclick = doGen100;
      $('#qaHundredCustomInp').onkeydown = (e) => { if (e.key === 'Enter') doGen100(); };
    }
    $$('[data-q100me]', host).forEach((b) => {
      b.onclick = () => {
        const [eid, idxStr] = String(b.dataset.q100me || '').split(':');
        const entry = qh.hundredList.find((x) => x.id === eid);
        const qa = entry?.items?.[Number(idxStr)];
        if (!qa) return;
        openModal(`
          <h3>写下我的回答</h3>
          <div class="muted" style="margin-bottom:8px;">${escapeHtml(qa.q)}</div>
          <div class="field"><textarea id="qa100MyInp" rows="3" placeholder="写下你的答案…">${escapeHtml(qa.myAns || '')}</textarea></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="qa100MyCan">取消</button>
            <button type="button" class="btn accent" id="qa100MySave">保存</button>
          </div>
        `);
        $('#qa100MyCan').onclick = closeModal;
        $('#qa100MySave').onclick = () => {
          qa.myAns = $('#qa100MyInp').value.trim();
          A.saveState();
          closeModal();
          renderQaHubSubView();
        };
      };
    });
    if ($('#qa100ClrBtn')) {
      $('#qa100ClrBtn').onclick = () => {
        askConfirm('确定清空全部百问百答归档吗？', () => {
          qh.hundredList = [];
          A.saveState();
          A.syncAllUI();
          renderQaHubSubView();
        }, '清空');
      };
    }
    $$('[data-q100del]', host).forEach((b) => {
      b.onclick = () => {
        qh.hundredList = qh.hundredList.filter((x) => x.id !== b.dataset.q100del);
        A.saveState();
        A.syncAllUI();
        renderQaHubSubView();
      };
    });
  }

  A.registerSubView('qa_hub', renderQaHubSubView);

  let advTab = 'play';
  let advUseDice = true;
  let advBusy = false;

  const ADV_PX_ICONS = {
    sword: '<svg viewBox="0 0 16 16" width="13" height="13" shape-rendering="crispEdges" fill="currentColor"><rect x="11" y="1" width="3" height="3"/><rect x="9" y="3" width="3" height="3"/><rect x="7" y="5" width="3" height="3"/><rect x="5" y="7" width="3" height="3"/><rect x="2" y="8" width="2" height="2"/><rect x="6" y="12" width="2" height="2"/><rect x="3" y="9" width="4" height="4"/><rect x="1" y="13" width="2" height="2"/></svg>',
    heart: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="#e05260"><rect x="2" y="3" width="4" height="2"/><rect x="10" y="3" width="4" height="2"/><rect x="1" y="5" width="6" height="3"/><rect x="9" y="5" width="6" height="3"/><rect x="6" y="6" width="4" height="3"/><rect x="2" y="8" width="12" height="2"/><rect x="4" y="10" width="8" height="2"/><rect x="6" y="12" width="4" height="2"/></svg>',
    san: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="var(--accent)"><rect x="6" y="1" width="4" height="2"/><rect x="4" y="3" width="8" height="2"/><rect x="2" y="5" width="12" height="5"/><rect x="4" y="10" width="8" height="2"/><rect x="6" y="12" width="4" height="2"/></svg>',
    coin: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="#d97706"><rect x="5" y="2" width="6" height="2"/><rect x="3" y="4" width="10" height="8"/><rect x="5" y="12" width="6" height="2"/><rect x="7" y="5" width="2" height="6" fill="#fef3c7"/></svg>',
    compass: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="currentColor"><rect x="5" y="1" width="6" height="2"/><rect x="3" y="3" width="2" height="2"/><rect x="11" y="3" width="2" height="2"/><rect x="1" y="5" width="2" height="6"/><rect x="13" y="5" width="2" height="6"/><rect x="3" y="11" width="2" height="2"/><rect x="11" y="11" width="2" height="2"/><rect x="5" y="13" width="6" height="2"/><rect x="7" y="5" width="2" height="2" fill="var(--accent)"/><rect x="6" y="7" width="4" height="2"/><rect x="7" y="9" width="2" height="2"/></svg>',
    bag: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="currentColor"><rect x="5" y="2" width="6" height="2"/><rect x="4" y="4" width="2" height="2"/><rect x="10" y="4" width="2" height="2"/><rect x="2" y="6" width="12" height="8"/><rect x="4" y="8" width="8" height="4" fill="var(--card)"/><rect x="7" y="9" width="2" height="2"/></svg>',
    dice: '<svg viewBox="0 0 16 16" width="12" height="12" shape-rendering="crispEdges" fill="currentColor"><rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="4" width="2" height="2"/><rect x="10" y="4" width="2" height="2"/><rect x="7" y="7" width="2" height="2"/><rect x="4" y="10" width="2" height="2"/><rect x="10" y="10" width="2" height="2"/></svg>'
  };

  const ADV_WORLDS = [
    { key: '雾港奇谭', desc: '浓雾码头、灯塔与旧报纸上的失踪悬案', goal: '查明连续消失的渔船去向', starter: { name: '黄铜打火机', desc: '昏暗处能照亮一角，偶尔能吓退影子里的小东西', kind: 'tool' } },
    { key: '深夜食堂', desc: '只从零点营业到黎明的巷尾小馆，一碗热汤换一段往事', goal: '照料小馆生计、倾听夜归食客的心事并做出招牌料理', starter: { name: '铸铁小煎锅', desc: '养了十年的顺手老锅，热气一升就能安抚人心（SAN +10）', kind: 'consumable', san: 10 } },
    { key: '幽境书馆', desc: '深夜不打烊的回廊书库，书页会自己翻动', goal: '找回被撕走的那一页目录', starter: { name: '银质书签', desc: '夹进书里能让人保持清醒（SAN +10）', kind: 'consumable', san: 10 } },
    { key: '深空回响', desc: '偏离航线的休眠舱飞船，AI 广播断断续续', goal: '重启主引擎并确认信号来源', starter: { name: '应急营养膏', desc: '味道像薄荷牙膏，能恢复体力（HP +20）', kind: 'consumable', hp: 20 } },
    { key: '雪山木屋', desc: '暴风雪封山的森林旅店，壁炉与奇怪的住客', goal: '在暴雪停歇前平安渡过三夜', starter: { name: '热可可保温杯', desc: '喝一口能稳住体温与心神（HP +10, SAN +10）', kind: 'consumable', hp: 10, san: 10 } },
    { key: '像素勇者村', desc: '剑与魔法、史莱姆、酒馆悬赏栏的经典异世界', goal: '接取悬赏并揭开魔王城真正的秘密', starter: { name: '便携回复药', desc: '冒险者标配红药水（HP +25）', kind: 'consumable', hp: 25 } }
  ];

  function ensureAdvState() {
    if (!A.state.textAdventure || typeof A.state.textAdventure !== 'object') {
      A.state.textAdventure = { current: null, endings: [] };
    }
    const ta = A.state.textAdventure;
    if (!Array.isArray(ta.endings)) ta.endings = [];
    if (ta.current) {
      if (!Array.isArray(ta.current.history)) ta.current.history = [];
      if (!Array.isArray(ta.current.bag)) ta.current.bag = [];
      if (!Array.isArray(ta.current.clues)) ta.current.clues = [];
      if (!Array.isArray(ta.current.choices)) ta.current.choices = [];
    }
    return ta;
  }

  async function runAdvTurn(actionText, opts = {}) {
    if (advBusy) return;
    const adv = ensureAdvState();
    const cur = adv.current;
    if (!cur || cur.ended) return;
    if (!A.state.api?.url || !A.state.api?.key) {
      toast('请先在设置配置 API 接口');
      return;
    }

    let diceRoll = 0;
    let diceVerdict = '';
    if (advUseDice && !opts.isStart && !opts.skipDice) {
      diceRoll = 1 + Math.floor(Math.random() * 20);
      if (diceRoll === 20) diceVerdict = '大成功（极其顺利甚至触发惊喜收获）';
      else if (diceRoll >= 13) diceVerdict = '成功（顺利推进并占到上风）';
      else if (diceRoll >= 7) diceVerdict = '擦边（勉强过关或付出小代价）';
      else if (diceRoll >= 2) diceVerdict = '受阻（遇到麻烦、陷阱或消耗精力）';
      else diceVerdict = '大失败（状况急转直下，遭遇强敌或重创）';
    }

    const compChar = cur.companionId ? A.getChar(cur.companionId) : null;
    const bagText = cur.bag.length ? cur.bag.map((x) => `${x.name}(${x.desc || '道具'})`).join('、') : '空';
    const cluesText = cur.clues.length ? cur.clues.slice(-6).join('；') : '暂无';
    const recentHist = cur.history.slice(-4).map((n) => `${n.action ? `[行动:${n.action}] ` : ''}${n.prose}`).join('\n');

    const baseRole = compChar
      ? A.buildCharSystemPrompt(compChar, '你正作为冒险同行伙伴，与用户一起置身于高自由度文字冒险世界。', '', compChar.id, { skipChatProtocol: true })
      : '你是高自由度互动小说与桌面 RPG 主持人（DM）。';

    const sysPrompt =
      `${baseRole}\n\n` +
      `【冒险主持人规则】\n` +
      `1. 画面感强、细节鲜活、允许玩家干任何事（谈判、偷袭、瞎逛、整活、拆家、改变主线目标），不要强行按线性脚本走。\n` +
      `2. 根据 D20 骰子结果、玩家背包道具与当前状态决定后果与数值变化。\n` +
      `3. 严格只返回纯 JSON 对象，不要 markdown 代码块或多余文字：\n` +
      `{\n` +
      `  "location": "当前地点名(12字内)",\n` +
      `  "goal": "当前阶段目标(24字内，可随玩家行动演化)",\n` +
      `  "prose": "剧情正文(110~200字，第二人称，有环境声色与突发变化)",\n` +
      `  "companionLine": "${compChar ? `同行伙伴 ${compChar.name} 此刻的一句反应或悄悄话(35字内)` : ''}",\n` +
      `  "hpDelta": 0,\n` +
      `  "sanDelta": 0,\n` +
      `  "coinsDelta": 0,\n` +
      `  "addItem": {"name":"","desc":"","kind":"tool|consumable","hp":0,"san":0},\n` +
      `  "removeItem": "",\n` +
      `  "addClue": "新发现的关键线索或传闻(可选，18字内)",\n` +
      `  "choices": [{"text":"具体行动选项1"},{"text":"具体行动选项2"},{"text":"具体行动选项3"}],\n` +
      `  "ended": false,\n` +
      `  "endingTitle": "",\n` +
      `  "endingRank": "Good|Normal|Bad|Hidden"\n` +
      `}`;

    const userMsg = opts.isStart
      ? `【开局设定】\n世界观：${cur.worldDesc || cur.title}\n玩家身份：${cur.roleName || '旅人'}\n初始目标：${cur.goal}\n背包初始物品：${bagText}\n${compChar ? `同行伙伴：${compChar.name}（${compChar.role || '伙伴'}）\n` : ''}请写出极具代入感的开场第一幕，给出 3 个截然不同的行动方向（ended 必须为 false，addItem 留空或 null）。`
      : `【当前冒险状态】\n世界：${cur.title} | 地点：${cur.location} | 回合：${cur.turn}\nHP：${cur.hp}/100 | SAN：${cur.san}/100 | 金币：${cur.coins}\n阶段目标：${cur.goal}\n背包道具：${bagText}\n已掌握线索：${cluesText}\n\n【近期经过】\n${recentHist}\n\n【玩家本回合行动】\n${actionText}\n${diceRoll ? `【D20 骰子检定】：掷出 ${diceRoll} 点 → ${diceVerdict}\n` : ''}请推进下一幕剧情。如果 HP/SAN 归零或玩家达成/毁灭了终局，可将 ended 设为 true 并填写 endingTitle 与 endingRank；否则保持 ended=false 并给出 3 个高自由度行动选项。`;

    advBusy = true;
    spawnPixelFx($('#advStoryBox') || $('#advStartBtn'), 'walk', opts.isStart ? '启程中' : '赶路中');
    renderAdventureSubView();
    try {
      const res = await A.callAI(sysPrompt, [{ role: 'user', content: userMsg }], 780);
      if (!res.ok || !res.text) {
        toast(res.error || '生成失败');
        return;
      }
      let obj = null;
      try {
        const jm = res.text.replace(/```json|```/gi, '').trim().match(/\{[\s\S]*\}/);
        if (jm) obj = JSON.parse(jm[0]);
      } catch (_) {}
      if (!obj || !obj.prose) {
        toast('剧情解析失败，请重试');
        return;
      }

      if (obj.location) cur.location = String(obj.location).slice(0, 18);
      if (obj.goal) cur.goal = String(obj.goal).slice(0, 32);

      const deltas = [];
      const dh = Math.max(-50, Math.min(50, Math.round(Number(obj.hpDelta) || 0)));
      const ds = Math.max(-50, Math.min(50, Math.round(Number(obj.sanDelta) || 0)));
      const dc = Math.max(-200, Math.min(300, Math.round(Number(obj.coinsDelta) || 0)));
      if (dh) { cur.hp = Math.max(0, Math.min(100, cur.hp + dh)); deltas.push({ label: 'HP', val: dh }); }
      if (ds) { cur.san = Math.max(0, Math.min(100, cur.san + ds)); deltas.push({ label: 'SAN', val: ds }); }
      if (dc) { cur.coins = Math.max(0, cur.coins + dc); deltas.push({ label: '金币', val: dc }); }
      if (dc !== 0) spawnPixelFx($('.adv-coin-chip'), 'coin', `${dc > 0 ? '+' : ''}${dc} G`);
      else if (dh > 0) spawnPixelFx($('.adv-hud-bar'), 'food', `HP +${dh}`);
      else if (obj.location && obj.location !== cur.location) spawnPixelFx($('.adv-loc-pill'), 'walk', obj.location);

      if (obj.removeItem) {
        const rmName = String(obj.removeItem).trim();
        const rIdx = cur.bag.findIndex((x) => x.name === rmName || x.name.includes(rmName));
        if (rIdx >= 0) cur.bag.splice(rIdx, 1);
      }
      if (obj.addItem && obj.addItem.name) {
        const newName = String(obj.addItem.name).trim().slice(0, 14);
        if (newName && cur.bag.length < 12) {
          cur.bag.push({
            id: uid('it'),
            name: newName,
            desc: String(obj.addItem.desc || '旅途拾取的物件').slice(0, 42),
            kind: obj.addItem.kind === 'consumable' ? 'consumable' : 'tool',
            hp: Number(obj.addItem.hp) || 0,
            san: Number(obj.addItem.san) || 0
          });
          deltas.push({ label: `获得 ${newName}`, val: 1, isItem: true });
        }
      }
      if (obj.addClue && String(obj.addClue).trim()) {
        const clueStr = String(obj.addClue).trim().slice(0, 36);
        if (!cur.clues.includes(clueStr)) cur.clues.push(clueStr);
      }

      if (!opts.isStart) cur.turn = (cur.turn || 1) + 1;
      cur.history.push({
        id: uid('an'),
        action: opts.isStart ? '启程' : actionText,
        dice: diceRoll,
        prose: String(obj.prose).trim(),
        companionLine: String(obj.companionLine || '').trim(),
        deltas
      });
      if (cur.history.length > 40) cur.history = cur.history.slice(-40);

      cur.choices = Array.isArray(obj.choices)
        ? obj.choices.map((c) => (typeof c === 'string' ? { text: c } : c)).filter((c) => c && c.text).slice(0, 3)
        : [];

      const died = cur.hp <= 0 || cur.san <= 0;
      if (obj.ended || died) {
        cur.ended = true;
        cur.endingTitle = String(obj.endingTitle || (died ? '意识坠入黑暗' : '旅途的终点')).trim();
        cur.endingRank = String(obj.endingRank || (died ? 'Bad' : 'Normal'));
        adv.endings.unshift({
          id: uid('end'),
          world: cur.title,
          title: cur.endingTitle,
          rank: cur.endingRank,
          turns: cur.turn,
          summary: String(obj.prose).slice(0, 70),
          time: nowHM()
        });
        if (adv.endings.length > 30) adv.endings.length = 30;
      }

      A.saveState();
      A.syncAllUI();
    } finally {
      advBusy = false;
      renderAdventureSubView();
      const stEl = $('#advStoryBox');
      if (stEl) stEl.scrollTop = stEl.scrollHeight;
    }
  }

  function renderAdventureSubView() {
    const adv = ensureAdvState();
    const cur = adv.current;
    const chars = (A.state.chars || []).filter((c) => !c.contactDeleted);

    const svTopbar = $('#svTopbar');
    const svFooter = $('#svFooter');
    const svBody = $('#svBody');
    if (svTopbar) svTopbar.style.display = 'none';
    if (svFooter) svFooter.innerHTML = '';
    svBody.classList.add('chat-mode');

    if (!cur) {
      const selW = window._advPickWorld || ADV_WORLDS[0].key;
      const wInfo = ADV_WORLDS.find((w) => w.key === selW) || ADV_WORLDS[0];
      const selComp = window._advPickCharId || '';
      svBody.innerHTML = `
        <div class="min-shell">
          <header class="min-topbar">
            <button type="button" class="min-back-btn" id="advBackBtn" aria-label="返回">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="min-title-col">
              <strong>文字冒险</strong>
              <span>PIXEL QUEST · 高自由剧本</span>
            </div>
            <span class="qa-top-cnt">${adv.endings.length} 结局</span>
          </header>

          <div class="min-scroll">
            <div class="min-seg-pill" style="grid-template-columns:1fr 1fr;">
              <button type="button" class="${advTab !== 'codex' ? 'active' : ''}" data-advtab="play">新冒险</button>
              <button type="button" class="${advTab === 'codex' ? 'active' : ''}" data-advtab="codex">结局图鉴 (${adv.endings.length})</button>
            </div>

            ${advTab === 'codex' ? `
              <div class="min-list-stack">
                ${adv.endings.length ? adv.endings.map((ed) => `
                  <div class="min-note-card">
                    <div class="min-note-foot" style="padding-top:0;border-top:none;">
                      <span>${escapeHtml(ed.world)} · ${ed.turns || 1} 回合</span>
                      <span class="adv-ending-badge">${escapeHtml(ed.rank || 'END')}</span>
                    </div>
                    <strong style="font-size:13.5px;color:var(--ink);">${escapeHtml(ed.title)}</strong>
                    <div style="font-size:11.5px;color:var(--ink-2);line-height:1.55;">${escapeHtml(ed.summary || '')}</div>
                  </div>
                `).join('') : '<div class="min-empty">还没有解锁任何结局，开启一段冒险试试吧</div>'}
              </div>
            ` : `
              <div class="adv-card">
                <div class="qa-card-hd">
                  <h3 style="display:flex;align-items:center;gap:6px;">${ADV_PX_ICONS.compass} 选择世界舞台</h3>
                  <span class="hint">可改写</span>
                </div>
                <div class="adv-world-grid">
                  ${ADV_WORLDS.map((w) => `
                    <button type="button" class="adv-world-tile ${selW === w.key ? 'active' : ''}" data-advw="${escapeAttr(w.key)}">
                      <strong>${escapeHtml(w.key)}</strong>
                      <span>${escapeHtml(w.desc)}</span>
                    </button>
                  `).join('')}
                </div>
                <div class="field" style="margin:0;">
                  <label>自定义主题 / 世界观补充</label>
                  <input id="advCustomTitleInp" value="${escapeAttr(window._advCustomTitle !== undefined ? window._advCustomTitle : wInfo.key)}" placeholder="输入任意世界名称…">
                </div>
                <div class="field" style="margin:0;">
                  <label>开局身份与终极目标（高自由）</label>
                  <input id="advCustomRoleInp" value="${escapeAttr(window._advCustomRole || '')}" placeholder="如：失忆的钟表匠 / 摸鱼实习生（选填）" style="margin-bottom:6px;">
                  <input id="advCustomGoalInp" value="${escapeAttr(window._advCustomGoal !== undefined ? window._advCustomGoal : wInfo.goal)}" placeholder="你想达成的任意目标…">
                </div>
                ${chars.length ? `
                  <div class="field" style="margin:0;">
                    <label>同行伙伴</label>
                    <div class="min-chip-row" style="justify-content:flex-start;">
                      <button type="button" class="min-chip ${!selComp ? 'active' : ''}" data-advcomp="">独自一人</button>
                      ${chars.map((c) => `<button type="button" class="min-chip ${selComp === c.id ? 'active' : ''}" data-advcomp="${escapeAttr(c.id)}">${escapeHtml(c.name)}</button>`).join('')}
                    </div>
                  </div>
                ` : ''}
                <button type="button" class="min-solid-pill" id="advStartBtn" ${advBusy ? 'disabled' : ''}>${advBusy ? '世界生成中…' : '开启这段冒险'}</button>
              </div>
            `}
          </div>
        </div>
      `;

      $('#advBackBtn').onclick = () => A.closeSubView();
      $$('[data-advtab]', svBody).forEach((b) => {
        b.onclick = () => { advTab = b.dataset.advtab; renderAdventureSubView(); };
      });
      $$('[data-advw]', svBody).forEach((b) => {
        b.onclick = () => {
          const wk = b.dataset.advw;
          window._advPickWorld = wk;
          const found = ADV_WORLDS.find((x) => x.key === wk);
          window._advCustomTitle = wk;
          window._advCustomGoal = found ? found.goal : '';
          renderAdventureSubView();
        };
      });
      $$('[data-advcomp]', svBody).forEach((b) => {
        b.onclick = () => {
          window._advPickCharId = b.dataset.advcomp || '';
          renderAdventureSubView();
        };
      });
      if ($('#advStartBtn')) {
        $('#advStartBtn').onclick = async () => {
          const title = ($('#advCustomTitleInp')?.value || '').trim() || wInfo.key;
          const roleName = ($('#advCustomRoleInp')?.value || '').trim() || '旅人';
          const goal = ($('#advCustomGoalInp')?.value || '').trim() || wInfo.goal;
          window._advCustomTitle = title;
          window._advCustomRole = roleName;
          window._advCustomGoal = goal;
          const starter = wInfo.starter ? { id: uid('it'), ...wInfo.starter } : { id: uid('it'), name: '旧怀表', desc: '指针偶尔会倒着走', kind: 'tool' };
          adv.current = {
            title,
            worldDesc: wInfo.key === title ? wInfo.desc : title,
            roleName,
            location: '初始之地',
            goal,
            companionId: selComp,
            hp: 100,
            san: 100,
            coins: 20,
            turn: 1,
            bag: [starter],
            clues: [],
            history: [],
            choices: [],
            ended: false
          };
          advTab = 'play';
          A.saveState();
          A.syncAllUI();
          await runAdvTurn('启程', { isStart: true });
        };
      }
      return;
    }

    const compChar = cur.companionId ? A.getChar(cur.companionId) : null;
    svBody.innerHTML = `
      <div class="min-shell">
        <header class="min-topbar">
          <button type="button" class="min-back-btn" id="advBackBtn" aria-label="返回">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <div class="min-title-col">
            <strong>${escapeHtml(cur.title)}</strong>
            <span>${compChar ? `与 ${escapeHtml(compChar.name)} 同行` : escapeHtml(cur.roleName || '独自探索')}</span>
          </div>
          <button type="button" class="min-icon-btn" id="advResetBtn" title="新开一局" aria-label="新开一局">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
          </button>
        </header>

        <div class="min-scroll" style="gap:8px;padding-bottom:max(12px, env(safe-area-inset-bottom));">
          <div class="adv-hud-bar">
            <div class="adv-hud-top">
              <span class="adv-loc-pill">${ADV_PX_ICONS.compass} ${escapeHtml(cur.location || '未知地点')}</span>
              ${advBusy ? '<span class="adv-walk-badge"><span class="adv-walk-steps"><i></i><i></i><i></i></span>赶路中</span>' : `<span class="adv-turn-tag">TURN ${cur.turn || 1}</span>`}
            </div>
            <div class="adv-bars-row">
              <div class="adv-stat-box">${ADV_PX_ICONS.heart}<div class="adv-stat-meter is-hp"><i style="width:${cur.hp}%"></i></div><span class="adv-stat-num">${cur.hp}</span></div>
              <div class="adv-stat-box">${ADV_PX_ICONS.san}<div class="adv-stat-meter is-san"><i style="width:${cur.san}%"></i></div><span class="adv-stat-num">${cur.san}</span></div>
              <span class="adv-coin-chip">${ADV_PX_ICONS.coin} ${cur.coins || 0}</span>
            </div>
            <div class="adv-goal-strip"><em>GOAL</em><span>${escapeHtml(cur.goal || '自由探索')}</span></div>
          </div>

          <div class="min-seg-pill">
            <button type="button" class="${advTab === 'play' ? 'active' : ''}" data-advtab="play">剧情</button>
            <button type="button" class="${advTab === 'bag' ? 'active' : ''}" data-advtab="bag">行囊 (${cur.bag.length})</button>
            <button type="button" class="${advTab === 'clues' ? 'active' : ''}" data-advtab="clues">线索 (${cur.clues.length})</button>
          </div>

          ${advTab === 'play' ? `
            <div class="adv-story-card" id="advStoryBox">
              ${cur.history.length ? cur.history.map((n) => `
                <div class="adv-node">
                  ${n.action ? `
                    <div class="adv-act-line">
                      ${n.dice ? `<span class="adv-dice-tag">D20:${n.dice}</span>` : ''}
                      <span>${escapeHtml(n.action)}</span>
                    </div>
                  ` : ''}
                  <div class="adv-prose">${escapeHtml(n.prose)}</div>
                  ${Array.isArray(n.deltas) && n.deltas.length ? `
                    <div class="adv-delta-row">
                      ${n.deltas.map((d) => `<span class="adv-delta-pill ${d.val > 0 ? 'is-good' : 'is-bad'}">${escapeHtml(d.label)}${d.isItem ? '' : (d.val > 0 ? `+${d.val}` : d.val)}</span>`).join('')}
                    </div>
                  ` : ''}
                  ${n.companionLine ? `
                    <div class="adv-comp-say">
                      <i>${compChar ? A.avatarHtml(compChar) : 'TA'}</i>
                      <span>${escapeHtml(n.companionLine)}</span>
                    </div>
                  ` : ''}
                </div>
              `).join('') : '<div class="min-empty">正在展开世界画卷…</div>'}
            </div>

            ${cur.ended ? `
              <div class="adv-ending-card">
                <span class="adv-ending-badge">${escapeHtml(cur.endingRank || 'END')} ENDING</span>
                <strong style="font-size:15px;color:var(--ink);">${escapeHtml(cur.endingTitle || '旅程结束')}</strong>
                <span class="muted">共经历 ${cur.turn || 1} 回合 · 已收录至结局图鉴</span>
                <button type="button" class="min-solid-pill" id="advNewEndBtn" style="margin-top:4px;">开启新旅途</button>
              </div>
            ` : `
              ${cur.bag.length ? `
                <div class="adv-quick-bag">
                  ${cur.bag.map((it) => `
                    <button type="button" class="adv-bag-chip" data-advuse="${escapeAttr(it.id)}" ${advBusy ? 'disabled' : ''}>${ADV_PX_ICONS.bag}<span>${escapeHtml(it.name)}</span></button>
                  `).join('')}
                </div>
              ` : ''}
              <div class="adv-choice-list">
                ${(cur.choices || []).map((c, i) => `
                  <button type="button" class="adv-choice-btn" data-advopt="${i}" ${advBusy ? 'disabled' : ''}>
                    <span class="adv-choice-no">${i + 1}</span>
                    <span>${escapeHtml(c.text)}</span>
                  </button>
                `).join('')}
              </div>
              <div class="min-input-pill">
                <button type="button" class="adv-dice-toggle ${advUseDice ? 'on' : ''}" id="advDiceToggleBtn" title="开关 D20 骰子检定">${ADV_PX_ICONS.dice} ${advUseDice ? 'D20' : '无骰'}</button>
                <input id="advFreeInp" placeholder="${advBusy ? '世界运转中…' : '输入任何你想做的事…'}" ${advBusy ? 'disabled' : ''}>
                <button type="button" class="min-dark-chip" id="advFreeSendBtn" ${advBusy ? 'disabled' : ''}>${advBusy ? '…' : '行动'}</button>
              </div>
            `}
          ` : advTab === 'bag' ? `
            <div class="min-list-stack">
              ${cur.bag.length ? cur.bag.map((it) => `
                <div class="adv-item-card">
                  <div class="adv-item-main">
                    <strong>${escapeHtml(it.name)}</strong>
                    <span>${escapeHtml(it.desc || '')}</span>
                  </div>
                  <button type="button" class="min-dark-chip" data-advuse="${escapeAttr(it.id)}" ${advBusy || cur.ended ? 'disabled' : ''}>使用</button>
                </div>
              `).join('') : '<div class="min-empty">行囊里还没有东西</div>'}
            </div>
          ` : `
            <div class="min-list-stack">
              ${cur.clues.length ? cur.clues.map((cl, i) => `
                <div class="min-strip">
                  <span class="min-strip-main">${escapeHtml(cl)}</span>
                  <span class="min-strip-time">#${i + 1}</span>
                </div>
              `).join('') : '<div class="min-empty">暂未收集到关键线索，多探索或观察周围吧</div>'}
            </div>
          `}
        </div>
      </div>
    `;

    $('#advBackBtn').onclick = () => A.closeSubView();
    const doReset = () => {
      askConfirm('确定结束当前冒险并回到选世界界面吗？', () => {
        adv.current = null;
        advTab = 'play';
        A.saveState();
        A.syncAllUI();
        renderAdventureSubView();
      }, '重新开局');
    };
    $('#advResetBtn').onclick = doReset;
    if ($('#advNewEndBtn')) {
      $('#advNewEndBtn').onclick = () => {
        adv.current = null;
        advTab = 'play';
        A.saveState();
        A.syncAllUI();
        renderAdventureSubView();
      };
    }

    $$('[data-advtab]', svBody).forEach((b) => {
      b.onclick = () => { advTab = b.dataset.advtab; renderAdventureSubView(); };
    });

    if ($('#advDiceToggleBtn')) {
      $('#advDiceToggleBtn').onclick = () => {
        advUseDice = !advUseDice;
        renderAdventureSubView();
      };
    }

    $$('[data-advopt]', svBody).forEach((b) => {
      b.onclick = () => {
        const ch = cur.choices[Number(b.dataset.advopt)];
        if (ch && ch.text) runAdvTurn(ch.text);
      };
    });

    $$('[data-advuse]', svBody).forEach((b) => {
      b.onclick = () => {
        const it = cur.bag.find((x) => x.id === b.dataset.advuse);
        if (!it) return;
        if (it.kind === 'consumable' && (it.hp || it.san)) {
          spawnPixelFx(b, 'food', `${it.hp ? `HP+${it.hp} ` : ''}${it.san ? `SAN+${it.san}` : ''}`.trim());
          if (it.hp) cur.hp = Math.min(100, cur.hp + it.hp);
          if (it.san) cur.san = Math.min(100, cur.san + it.san);
          cur.bag = cur.bag.filter((x) => x.id !== it.id);
          cur.history.push({
            id: uid('an'),
            action: `使用「${it.name}」`,
            prose: `你使用了背包里的「${it.name}」（${it.desc}）。状态恢复了不少。`,
            deltas: [
              ...(it.hp ? [{ label: 'HP', val: it.hp }] : []),
              ...(it.san ? [{ label: 'SAN', val: it.san }] : [])
            ]
          });
          advTab = 'play';
          A.saveState();
          A.syncAllUI();
          renderAdventureSubView();
          return;
        }
        advTab = 'play';
        runAdvTurn(`拿出并使用随身物品「${it.name}」（${it.desc}）`);
      };
    });

    if ($('#advFreeSendBtn')) {
      const sendFree = () => {
        const txt = ($('#advFreeInp')?.value || '').trim();
        if (!txt) return toast('先输入你想采取的行动');
        runAdvTurn(txt);
      };
      $('#advFreeSendBtn').onclick = sendFree;
      $('#advFreeInp').onkeydown = (e) => { if (e.key === 'Enter') sendFree(); };
    }

    const stEl = $('#advStoryBox');
    if (stEl) stEl.scrollTop = stEl.scrollHeight;
  }

  A.registerSubView('adventure', renderAdventureSubView);

  const GACHA_POOL = [
    { key: 'cassette', name: '复古像素磁带', rarity: 'R', desc: '里面录着半首走音的晴天哼唱', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="2" y="4" width="12" height="8" fill="#3b82f6"/><rect x="3" y="5" width="10" height="4" fill="#eff6ff"/><rect x="5" y="6" width="2" height="2" fill="#1e293b"/><rect x="9" y="6" width="2" height="2" fill="#1e293b"/><rect x="4" y="10" width="8" height="2" fill="#1d4ed8"/></svg>' },
    { key: 'clover', name: '四叶草玻璃扣', rarity: 'N', desc: '晒过午后太阳的小小幸运', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="5" y="3" width="2" height="3" fill="#22c55e"/><rect x="9" y="3" width="2" height="3" fill="#22c55e"/><rect x="3" y="6" width="4" height="3" fill="#4ade80"/><rect x="9" y="6" width="4" height="3" fill="#4ade80"/><rect x="7" y="6" width="2" height="3" fill="#16a34a"/><rect x="7" y="9" width="2" height="5" fill="#15803d"/></svg>' },
    { key: 'star_jar', name: '碎星许愿瓶', rarity: 'SR', desc: '摇一摇会发出微弱的蓝光', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="6" y="2" width="4" height="2" fill="#b45309"/><rect x="4" y="4" width="8" height="9" fill="#bae6fd"/><rect x="5" y="5" width="6" height="7" fill="#e0f2fe"/><rect x="6" y="7" width="2" height="2" fill="#facc15"/><rect x="9" y="9" width="2" height="2" fill="#fde047"/></svg>' },
    { key: 'cat_bell', name: '小金铃项圈扣', rarity: 'R', desc: '走一步就会叮铃响一声', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="5" y="3" width="6" height="2" fill="#f59e0b"/><rect x="4" y="5" width="8" height="6" fill="#fbbf24"/><rect x="5" y="11" width="6" height="2" fill="#d97706"/><rect x="7" y="7" width="2" height="3" fill="#78350f"/></svg>' },
    { key: 'camera', name: '迷你胶片机', rarity: 'SR', desc: '还剩最后三张底片没有拍完', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="2" y="5" width="12" height="8" fill="#334155"/><rect x="4" y="3" width="4" height="2" fill="#64748b"/><rect x="6" y="6" width="4" height="5" fill="#94a3b8"/><rect x="7" y="7" width="2" height="3" fill="#0f172a"/><rect x="11" y="6" width="2" height="1" fill="#fb7185"/></svg>' },
    { key: 'pudding', name: '焦糖布丁徽章', rarity: 'N', desc: '软绵绵的甜味别针', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="5" y="4" width="6" height="2" fill="#78350f"/><rect x="4" y="6" width="8" height="5" fill="#fde047"/><rect x="3" y="11" width="10" height="2" fill="#e2e8f0"/></svg>' },
    { key: 'ticket', name: '旧电车单程票', rarity: 'N', desc: '印着褪色站名和打孔印记', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="2" y="5" width="12" height="6" fill="#fed7aa"/><rect x="4" y="6" width="5" height="1" fill="#ea580c"/><rect x="4" y="8" width="8" height="1" fill="#9a3412"/></svg>' },
    { key: 'moon_pin', name: '银月耳坠挂件', rarity: 'SR', desc: '只在深夜里稍微发烫的银饰', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="7" y="2" width="4" height="2" fill="#cbd5e1"/><rect x="5" y="4" width="4" height="2" fill="#e2e8f0"/><rect x="4" y="6" width="3" height="4" fill="#f8fafc"/><rect x="5" y="10" width="4" height="2" fill="#e2e8f0"/><rect x="7" y="12" width="4" height="2" fill="#cbd5e1"/></svg>' },
    { key: 'cactus', name: '桌面迷你仙人掌', rarity: 'N', desc: '不开花也很安静的小家伙', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="6" y="3" width="4" height="6" fill="#22c55e"/><rect x="4" y="5" width="2" height="3" fill="#4ade80"/><rect x="10" y="5" width="2" height="3" fill="#4ade80"/><rect x="5" y="9" width="6" height="4" fill="#d97706"/></svg>' },
    { key: 'gameboy', name: '掌机钥匙扣', rarity: 'R', desc: '按下去会亮起淡淡绿屏', svg: '<svg viewBox="0 0 16 16" width="22" height="22" shape-rendering="crispEdges"><rect x="4" y="2" width="8" height="12" fill="#cbd5e1"/><rect x="5" y="3" width="6" height="5" fill="#86efac"/><rect x="5" y="10" width="2" height="2" fill="#334155"/><rect x="9" y="10" width="2" height="1" fill="#ef4444"/></svg>' }
  ];

  function ensureGachaBag() {
    if (!Array.isArray(A.state.gachaBag)) A.state.gachaBag = [];
    return A.state.gachaBag;
  }

  const BAR_CATS = [
    { key: 'base', label: '茶咖基底' },
    { key: 'fruit', label: '果味小料' },
    { key: 'special', label: '微醺特调' }
  ];

  const BAR_INGREDIENTS = [
    { key: 'coffee', cat: 'base', name: '黑浓缩', color: '#78350f', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="7" fill="#78350f"/><rect x="3" y="2" width="6" height="2" fill="#b45309"/><rect x="4" y="4" width="4" height="1" fill="#fde68a"/></svg>' },
    { key: 'matcha', cat: 'base', name: '宇治抹茶', color: '#4ade80', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="4" width="8" height="6" fill="#22c55e"/><rect x="3" y="3" width="6" height="2" fill="#86efac"/><rect x="4" y="5" width="4" height="1" fill="#dcfce7"/></svg>' },
    { key: 'earlgrey', cat: 'base', name: '伯爵红茶', color: '#d97706', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="7" fill="#b45309"/><rect x="3" y="2" width="6" height="2" fill="#f59e0b"/><rect x="5" y="4" width="2" height="2" fill="#fef3c7"/></svg>' },
    { key: 'oolong', cat: 'base', name: '乌龙茶底', color: '#eab308', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="7" fill="#ca8a04"/><rect x="3" y="2" width="6" height="2" fill="#fde047"/></svg>' },
    { key: 'milk', cat: 'base', name: '厚牛乳', color: '#f8fafc', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="3" y="2" width="6" height="9" fill="#f1f5f9"/><rect x="4" y="1" width="4" height="1" fill="#60a5fa"/><rect x="3" y="5" width="6" height="2" fill="#93c5fd"/></svg>' },
    { key: 'soda', cat: 'base', name: '气泡水', color: '#60a5fa', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="3" y="2" width="6" height="9" fill="#93c5fd"/><rect x="4" y="4" width="1" height="1" fill="#ffffff"/><rect x="7" y="6" width="1" height="1" fill="#ffffff"/><rect x="5" y="8" width="1" height="1" fill="#ffffff"/></svg>' },

    { key: 'berry', cat: 'fruit', name: '鲜草莓', color: '#fb7185', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="4" y="1" width="4" height="2" fill="#4ade80"/><rect x="2" y="3" width="8" height="6" fill="#fb7185"/><rect x="4" y="9" width="4" height="2" fill="#e11d48"/><rect x="4" y="5" width="1" height="1" fill="#ffe4e6"/></svg>' },
    { key: 'peach', cat: 'fruit', name: '白桃果肉', color: '#fda4af', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="5" y="1" width="3" height="2" fill="#4ade80"/><rect x="2" y="3" width="8" height="6" fill="#fecdd3"/><rect x="4" y="9" width="4" height="2" fill="#fb7185"/></svg>' },
    { key: 'lemon', cat: 'fruit', name: '黄柠檬', color: '#facc15', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="3" y="3" width="6" height="6" fill="#facc15"/><rect x="2" y="5" width="8" height="2" fill="#fde047"/><rect x="5" y="5" width="2" height="2" fill="#fef9c3"/></svg>' },
    { key: 'grape', cat: 'fruit', name: '巨峰葡萄', color: '#a855f7', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#22c55e"/><rect x="3" y="3" width="6" height="4" fill="#a855f7"/><rect x="4" y="7" width="4" height="3" fill="#7e22ce"/></svg>' },
    { key: 'cheese', cat: 'fruit', name: '海盐奶盖', color: '#fef9c3', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="4" fill="#fffbeb"/><rect x="3" y="7" width="6" height="2" fill="#fde68a"/><rect x="4" y="4" width="1" height="1" fill="#38bdf8"/></svg>' },
    { key: 'boba', cat: 'fruit', name: '黑糖波波', color: '#57534e', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="6" width="3" height="3" fill="#292524"/><rect x="6" y="7" width="3" height="3" fill="#44403c"/><rect x="4" y="3" width="3" height="3" fill="#57534e"/></svg>' },
    { key: 'caramel', cat: 'fruit', name: '焦糖脆脆', color: '#f59e0b', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="3" width="8" height="6" fill="#f59e0b"/><rect x="4" y="5" width="4" height="2" fill="#fef3c7"/></svg>' },
    { key: 'honey', cat: 'fruit', name: '槐花蜜', color: '#fbbf24', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="4" y="2" width="4" height="2" fill="#b45309"/><rect x="3" y="4" width="6" height="6" fill="#fbbf24"/><rect x="4" y="5" width="2" height="2" fill="#fef3c7"/></svg>' },

    { key: 'ice', cat: 'special', name: '碎冰块', color: '#bae6fd', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="2" width="8" height="8" fill="#bae6fd"/><rect x="3" y="3" width="3" height="3" fill="#ffffff"/><rect x="7" y="7" width="2" height="2" fill="#7dd3fc"/></svg>' },
    { key: 'mint', cat: 'special', name: '薄荷叶', color: '#34d399', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="2" y="4" width="4" height="4" fill="#34d399"/><rect x="6" y="3" width="4" height="4" fill="#10b981"/><rect x="5" y="7" width="2" height="3" fill="#059669"/></svg>' },
    { key: 'rose', cat: 'special', name: '玫瑰干瓣', color: '#f43f5e', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="4" y="2" width="4" height="3" fill="#fb7185"/><rect x="2" y="4" width="4" height="4" fill="#f43f5e"/><rect x="6" y="5" width="4" height="4" fill="#e11d48"/></svg>' },
    { key: 'rum', cat: 'special', name: '微醺朗姆', color: '#c084fc', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="3" fill="#94a3b8"/><rect x="3" y="4" width="6" height="6" fill="#d97706"/><rect x="4" y="6" width="4" height="2" fill="#fde68a"/></svg>' },
    { key: 'cinnamon', cat: 'special', name: '肉桂香棒', color: '#9a3412', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="3" y="2" width="2" height="8" fill="#9a3412"/><rect x="6" y="3" width="2" height="7" fill="#c2410c"/></svg>' },
    { key: 'chili', cat: 'special', name: '地狱辣酱', color: '#ef4444', svg: '<svg viewBox="0 0 12 12" width="14" height="14" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#22c55e"/><rect x="4" y="3" width="4" height="6" fill="#ef4444"/><rect x="5" y="9" width="2" height="2" fill="#b91c1c"/></svg>' }
  ];

  const BAR_RECIPES = [
    { match: ['coffee', 'milk', 'ice'], name: '冰摇厚乳拿铁', note: '苦香浓缩与冰厚乳的分层碰撞' },
    { match: ['coffee', 'lemon'], name: '西西里微酸冷萃', note: '青柠柠檬的锐利果酸撞进黑咖' },
    { match: ['matcha', 'milk', 'boba'], name: '抹云黑糖波波乳', note: '茶香微苦裹着Q弹黑糖珍珠' },
    { match: ['oolong', 'peach', 'soda'], name: '白桃乌龙碎气泡', note: '桃汁果肉沉底，气泡一路向上冒泡' },
    { match: ['earlgrey', 'milk', 'caramel'], name: '焦糖伯爵烤奶茶', note: '佛手柑茶香里融化了焦糖脆壳' },
    { match: ['berry', 'milk', 'cheese'], name: '草莓芝士雪顶杯', note: '顶层厚咸奶盖沾在唇边像下了一场雪' },
    { match: ['grape', 'cheese', 'ice'], name: '多肉芝芝葡萄冰', note: '清冽沙冰配着咸甜绵密奶盖' },
    { match: ['soda', 'lemon', 'mint'], name: '零点青柠莫吉托', note: '薄荷拍出香气后和碎冰摇匀的清醒感' },
    { match: ['rum', 'rose', 'ice'], name: '玫瑰微醺夜色杯', note: '带一点点酒意的花香，喝完脸颊发烫' },
    { match: ['coffee', 'rum', 'cinnamon'], name: '爱尔兰暖夜咖啡', note: '微醺与肉桂暖香裹在热咖啡里' },
    { match: ['chili', 'milk'], name: '烈焰甜奶整蛊杯', note: '表面雪白无害，咽下去瞬间火烧喉咙' },
    { match: ['chili'], name: '纯狱级地狱特调', note: '冒着红光的液体，不知道谁敢喝第一口' }
  ];

  function getNightBarCupSvg(liquidColor = '#bae6fd', size = 28, temp = '加冰') {
    const isHot = temp === '热饮';
    const isIced = temp === '加冰';
    return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" shape-rendering="crispEdges">
      ${isHot ? '<rect x="5" y="1" width="1" height="2" fill="#94a3b8" opacity=".6"/><rect x="8" y="0" width="1" height="3" fill="#94a3b8" opacity=".6"/><rect x="11" y="1" width="1" height="2" fill="#94a3b8" opacity=".6"/>' : '<rect x="9" y="1" width="2" height="4" fill="#64748b"/><rect x="11" y="1" width="2" height="1" fill="#64748b"/>'}
      <rect x="3" y="5" width="10" height="1" fill="#94a3b8"/>
      <rect x="4" y="6" width="8" height="7" fill="${escapeAttr(liquidColor)}"/>
      <rect x="3" y="6" width="1" height="7" fill="#cbd5e1"/>
      <rect x="12" y="6" width="1" height="7" fill="#cbd5e1"/>
      <rect x="4" y="13" width="8" height="1" fill="#94a3b8"/>
      ${isIced ? '<rect x="5" y="7" width="2" height="2" fill="#ffffff" opacity=".8"/><rect x="8" y="9" width="2" height="2" fill="#ffffff" opacity=".65"/>' : '<rect x="5" y="7" width="2" height="2" fill="#ffffff" opacity=".45"/>'}
    </svg>`;
  }

  A.getNightBarCupSvg = getNightBarCupSvg;

  function ensureNightBarState() {
    if (!A.state.nightBar || typeof A.state.nightBar !== 'object') {
      A.state.nightBar = { picked: [], temp: '加冰', sweet: '半糖', method: '摇匀', customName: '', drinks: [], unlocked: [] };
    }
    const nb = A.state.nightBar;
    if (!Array.isArray(nb.picked)) nb.picked = [];
    if (!Array.isArray(nb.drinks)) nb.drinks = [];
    if (!Array.isArray(nb.unlocked)) nb.unlocked = [];
    if (!nb.temp) nb.temp = '加冰';
    if (!nb.sweet) nb.sweet = '半糖';
    if (!nb.method) nb.method = '摇匀';
    return nb;
  }

  function brewNightBarDrink(keys, opts = {}) {
    const items = keys.map((k) => BAR_INGREDIENTS.find((x) => x.key === k)).filter(Boolean);
    const temp = opts.temp || '加冰';
    const sweet = opts.sweet || '半糖';
    const method = opts.method || '摇匀';
    const foundRecipe = BAR_RECIPES.find((r) => r.match.every((m) => keys.includes(m)));
    let name = foundRecipe ? foundRecipe.name : '夜色实验特调';
    let note = foundRecipe ? foundRecipe.note : `${items.map((x) => x.name).join(' + ')} 调出的专属风味`;
    if (!foundRecipe && items.length === 1) {
      name = `纯粹·${items[0].name}`;
      note = '简简单单的一杯原味';
    } else if (!foundRecipe && items.length >= 2) {
      name = `${items[0].name.slice(0, 2)}${items[1].name.slice(0, 2)}特调`;
    }
    if (opts.customName && String(opts.customName).trim()) {
      name = String(opts.customName).trim();
    }
    const color = foundRecipe && keys.includes('chili')
      ? '#ef4444'
      : (items[items.length - 1]?.color || '#bae6fd');
    return {
      id: uid('drk'),
      name,
      note,
      recipeHit: foundRecipe ? foundRecipe.name : '',
      ingredients: items.map((x) => x.name),
      keys: [...keys],
      temp,
      sweet,
      method,
      color,
      svg: getNightBarCupSvg(color, 26, temp),
      time: nowHM()
    };
  }

  function openNightBarModal(ch, onSent) {
    if (!ch) return;
    const nb = ensureNightBarState();
    let barTab = 'mix';
    let barCat = 'base';
    const isGrp = !!ch.isGroup;
    const targetName = isGrp ? (ch.groupName || '群聊') : ch.name;

    const sendDrinkToChat = (drink, customWhisper = '') => {
      if (!A.state.chats) A.state.chats = {};
      const list = A.state.chats[ch.id] || (A.state.chats[ch.id] = []);
      const metaLine = `${drink.temp}·${drink.sweet}·${drink.method}`;
      list.push({
        id: uid('m'),
        role: 'user',
        type: 'drink_treat',
        drinkName: drink.name,
        drinkSvg: drink.svg,
        note: `${drink.ingredients.join(' + ')}（${metaLine}）${customWhisper ? `\n「${customWhisper}」` : ''}`,
        content: `[深夜特调] ${drink.name}（${drink.ingredients.join(' + ')} · ${metaLine}）${customWhisper ? `：${customWhisper}` : ''}`,
        time: nowHM(),
        ts: Date.now()
      });
      if (isGrp) ch.updatedAt = Date.now();
      drink.servedTo = targetName;
      nb.drinks.unshift(drink);
      if (nb.drinks.length > 35) nb.drinks.length = 35;
      if (drink.recipeHit && !nb.unlocked.includes(drink.recipeHit)) {
        nb.unlocked.push(drink.recipeHit);
        toast(`解锁隐藏配方「${drink.recipeHit}」`);
      } else {
        toast(`已把「${drink.name}」端给 ${targetName}`);
      }
      nb.picked = [];
      nb.customName = '';
      A.saveState();
      A.syncAllUI();
      closeModal();
      if (typeof onSent === 'function') onSent();
    };

    const drawBarModal = () => {
      const preview = nb.picked.length ? brewNightBarDrink(nb.picked, { temp: nb.temp, sweet: nb.sweet, method: nb.method, customName: nb.customName }) : null;
      const catIngs = BAR_INGREDIENTS.filter((x) => x.cat === barCat);
      openModal(`
        <div style="display:flex;align-items:flex-end;justify-content:flex-start;gap:8px;padding-right:30px;margin-bottom:8px;flex-wrap:wrap;">
          <h3 style="margin:0;line-height:1.2;">深夜水吧 · ${escapeHtml(targetName)}</h3>
          <span class="gacha-rarity" style="margin-bottom:1px;">配方 ${nb.unlocked.length}/${BAR_RECIPES.length}</span>
        </div>
        <div class="tabs" id="nbModalTabs" style="margin-bottom:10px;">
          <button type="button" class="tab ${barTab === 'mix' ? 'active' : ''}" data-nbt="mix">现场调制</button>
          <button type="button" class="tab ${barTab === 'menu' ? 'active' : ''}" data-nbt="menu">隐藏图鉴</button>
          <button type="button" class="tab ${barTab === 'history' ? 'active' : ''}" data-nbt="history">出杯 (${nb.drinks.length})</button>
        </div>
        ${barTab === 'mix' ? `
          <div class="nb-stage">
            <div class="nb-cup-box" id="nbCupBox">${getNightBarCupSvg(preview?.color || '#e2e8f0', 46, nb.temp)}</div>
            <div class="nb-stage-info">
              <div style="display:flex;align-items:center;gap:6px;">
                <strong>${escapeHtml(preview ? preview.name : '空摇摇杯')}</strong>
                ${preview?.recipeHit ? '<span class="gacha-rarity is-sr">隐藏配方</span>' : ''}
              </div>
              <span>${escapeHtml(preview ? preview.note : '自由组合最多 4 种材料，选择温度、甜度和手法')}</span>
              <div class="nb-picked-pills">
                ${nb.picked.length ? nb.picked.map((k) => {
                  const ing = BAR_INGREDIENTS.find((x) => x.key === k);
                  return ing ? `<button type="button" class="nb-pick-chip" data-nbunpick="${k}">${ing.svg}<span>${escapeHtml(ing.name)}</span> ×</button>` : '';
                }).join('') : '<span style="font-size:10px;color:var(--ink-3);">未放料（最多 4 种）</span>'}
              </div>
            </div>
          </div>

          <div class="nb-opts-grid">
            <div class="nb-opt-row">
              <span>温度</span>
              <div>${['加冰', '常温', '热饮'].map((t) => `<button type="button" class="nb-opt-pill ${nb.temp === t ? 'on' : ''}" data-nbtemp="${t}">${t}</button>`).join('')}</div>
            </div>
            <div class="nb-opt-row">
              <span>甜度</span>
              <div>${['无糖', '半糖', '全糖'].map((s) => `<button type="button" class="nb-opt-pill ${nb.sweet === s ? 'on' : ''}" data-nbsweet="${s}">${s}</button>`).join('')}</div>
            </div>
            <div class="nb-opt-row">
              <span>手法</span>
              <div>${['摇匀', '轻搅', '分层', '暴风瞎搅'].map((m) => `<button type="button" class="nb-opt-pill ${nb.method === m ? 'on' : ''}" data-nbmethod="${m}">${m}</button>`).join('')}</div>
            </div>
          </div>

          <div class="nb-cat-row">
            ${BAR_CATS.map((c) => `<button type="button" class="nb-cat-btn ${barCat === c.key ? 'on' : ''}" data-nbcat="${c.key}">${c.label}</button>`).join('')}
          </div>
          <div class="nb-ing-grid">
            ${catIngs.map((ing) => `
              <button type="button" class="nb-ing-btn ${nb.picked.includes(ing.key) ? 'on' : ''}" data-nbing="${ing.key}">
                ${ing.svg}<span>${escapeHtml(ing.name)}</span>
              </button>
            `).join('')}
          </div>

          <div style="display:flex;gap:6px;margin-top:8px;">
            <input id="nbCustomNameInp" value="${escapeAttr(nb.customName || '')}" placeholder="自定义饮品名（选填）" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card-2);border-radius:10px;padding:7px 10px;font-size:12px;color:var(--ink);outline:none;">
            <input id="nbWhisperInp" placeholder="便签附言（选填）" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card-2);border-radius:10px;padding:7px 10px;font-size:12px;color:var(--ink);outline:none;">
          </div>
          <div class="btn-row" style="margin-top:10px;justify-content:space-between;">
            <button type="button" class="btn" id="nbRandomBtn">随机盲调</button>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn" id="nbClearBtn">倒掉</button>
              <button type="button" class="btn accent" id="nbServeBtn">端给 ${escapeHtml(targetName)}</button>
            </div>
          </div>
        ` : barTab === 'menu' ? `
          <div class="nb-scroll-list">
            ${BAR_RECIPES.map((r) => {
              const unlocked = nb.unlocked.includes(r.name);
              const ingNames = r.match.map((k) => BAR_INGREDIENTS.find((x) => x.key === k)?.name || k).join(' + ');
              return `
                <div class="nb-hist-row">
                  <div class="nb-hist-main">
                    <strong>${escapeHtml(r.name)} ${unlocked ? '✓' : ''}</strong>
                    <span>${unlocked ? `${escapeHtml(ingNames)} · ${escapeHtml(r.note)}` : `配方线索：${escapeHtml(ingNames)}`}</span>
                  </div>
                  <button type="button" class="mini-btn accent" data-nbapply="${escapeAttr(r.match.join(','))}">照着调</button>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="nb-scroll-list">
            ${nb.drinks.length ? nb.drinks.slice(0, 20).map((d) => `
              <div class="nb-hist-row">
                <span class="px-chat-badge">${getNightBarCupSvg(d.color, 22, d.temp)}</span>
                <div class="nb-hist-main">
                  <strong>${escapeHtml(d.name)}</strong>
                  <span>${escapeHtml((d.ingredients || []).join('+'))} · ${escapeHtml(d.temp || '')} · 给 ${escapeHtml(d.servedTo || 'TA')}</span>
                </div>
                <button type="button" class="mini-btn accent" data-nbresend="${escapeAttr(d.id)}">再端一杯</button>
              </div>
            `).join('') : '<div class="empty" style="padding:20px 10px;">还没有端出去过特调，先去现场调制一杯吧</div>'}
          </div>
        `}
      `);

      $$('#nbModalTabs .tab', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => { barTab = b.dataset.nbt; drawBarModal(); };
      });
      if ($('#nbCustomNameInp')) {
        $('#nbCustomNameInp').oninput = (e) => { nb.customName = e.target.value; };
      }
      $$('[data-nbcat]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => { barCat = b.dataset.nbcat; drawBarModal(); };
      });
      $$('[data-nbtemp]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => { nb.temp = b.dataset.nbtemp; drawBarModal(); };
      });
      $$('[data-nbsweet]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => { nb.sweet = b.dataset.nbsweet; drawBarModal(); };
      });
      $$('[data-nbmethod]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => { nb.method = b.dataset.nbmethod; drawBarModal(); };
      });
      $$('[data-nbing]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.nbing;
          const pos = nb.picked.indexOf(k);
          if (pos >= 0) nb.picked.splice(pos, 1);
          else if (nb.picked.length < 4) nb.picked.push(k);
          else { nb.picked.shift(); nb.picked.push(k); }
          A.saveState();
          drawBarModal();
        };
      });
      $$('[data-nbunpick]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          nb.picked = nb.picked.filter((k) => k !== b.dataset.nbunpick);
          A.saveState();
          drawBarModal();
        };
      });
      if ($('#nbRandomBtn')) {
        $('#nbRandomBtn').onclick = () => {
          const pool = [...BAR_INGREDIENTS].sort(() => Math.random() - 0.5);
          const cnt = 2 + Math.floor(Math.random() * 2);
          nb.picked = pool.slice(0, cnt).map((x) => x.key);
          nb.temp = ['加冰', '常温', '热饮'][Math.floor(Math.random() * 3)];
          nb.sweet = ['无糖', '半糖', '全糖'][Math.floor(Math.random() * 3)];
          nb.method = ['摇匀', '轻搅', '分层', '暴风瞎搅'][Math.floor(Math.random() * 4)];
          A.saveState();
          drawBarModal();
        };
      }
      if ($('#nbClearBtn')) {
        $('#nbClearBtn').onclick = () => { nb.picked = []; nb.customName = ''; A.saveState(); drawBarModal(); };
      }
      if ($('#nbServeBtn')) {
        $('#nbServeBtn').onclick = () => {
          if (!nb.picked.length) return toast('先放 1~4 种材料进杯子里吧');
          const drink = brewNightBarDrink(nb.picked, {
            temp: nb.temp,
            sweet: nb.sweet,
            method: nb.method,
            customName: ($('#nbCustomNameInp')?.value || nb.customName || '').trim()
          });
          sendDrinkToChat(drink, ($('#nbWhisperInp')?.value || '').trim());
        };
      }
      $$('[data-nbapply]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          nb.picked = String(b.dataset.nbapply || '').split(',').filter(Boolean).slice(0, 4);
          barTab = 'mix';
          A.saveState();
          drawBarModal();
        };
      });
      $$('[data-nbresend]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          const found = nb.drinks.find((d) => d.id === b.dataset.nbresend);
          if (!found) return;
          sendDrinkToChat({ ...found, id: uid('drk'), time: nowHM() });
        };
      });
    };

    drawBarModal();
  }

  A.openNightBarModal = openNightBarModal;
})();

