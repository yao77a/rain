(() => {
  const A = window.APP;
  const { $, $$, uid, escapeHtml, escapeAttr, toast, openModal, closeModal } = A;

  const REL_PRESETS = [
    { label: '恋人', color: '#e8a8bf' },
    { label: '青梅竹马', color: '#8fb9e6' },
    { label: '暧昧', color: '#e8a8bf' },
    { label: '挚友', color: '#8cc7a6' },
    { label: '宿敌', color: '#18181c' },
    { label: '家人', color: '#b8bcc4' }
  ];

  const INK_SWATCHES = ['#8fb9e6', '#8cc7a6', '#e8a8bf', '#b8bcc4', '#18181c'];

  let codexPage = 'graph';
  let selectedEntityId = '';
  let filterKind = 'all';
  let webPanX = 0;
  let webPanY = 0;
  let webScale = 1;
  let nodeLayoutPos = {};

  function getAllEntities() {
    const chars = (A.state.chars || []).map((c, i) => ({
      id: c.id,
      kind: 'CHAR',
      kindLabel: 'Char',
      name: c.name || '未命名角色',
      avatar: c.avatar || '',
      role: c.role || '主要角色',
      gender: c.gender || '',
      age: c.age || '',
      birth: c.birth || '',
      persona: c.persona || '',
      likes: c.likes || '',
      background: c.background || '',
      prompt: c.prompt || '',
      code: `CH.${String(i + 1).padStart(2, '0')}`
    }));
    const users = (A.state.userMasks || []).map((u, i) => ({
      id: u.id,
      kind: 'USER',
      kindLabel: 'User',
      name: u.name || '我',
      avatar: u.avatar || '',
      role: u.role || 'User',
      gender: u.gender || '',
      age: u.age || '',
      birth: u.birth || '',
      persona: u.persona || '',
      likes: '',
      background: '',
      prompt: '',
      code: `US.${String(i + 1).padStart(2, '0')}`
    }));
    const npcs = (A.state.npcs || []).map((n, i) => ({
      id: n.id,
      kind: 'NPC',
      kindLabel: 'NPC',
      name: n.name || 'NPC',
      avatar: n.avatar || '',
      role: n.role || 'NPC',
      gender: '',
      age: '',
      birth: '',
      persona: n.persona || '',
      likes: '',
      background: n.world ? `所属世界：${n.world}` : '',
      prompt: '',
      code: `NP.${String(i + 1).padStart(2, '0')}`
    }));
    return [...chars, ...users, ...npcs];
  }

  function ensureRelationsReady(entities) {
    if (!Array.isArray(A.state.relations)) A.state.relations = [];
    if (!A.state.relationBookMeta || typeof A.state.relationBookMeta !== 'object') {
      A.state.relationBookMeta = { title: '人物关系设定集', subtitle: 'CHARACTER CODEX' };
    }
    if (!A.state.relationNodePositions || typeof A.state.relationNodePositions !== 'object') {
      A.state.relationNodePositions = {};
    }
    const validIds = new Set(entities.map((e) => e.id));
    A.state.relations = A.state.relations.filter((r) => r && validIds.has(r.fromId) && validIds.has(r.toId) && r.fromId !== r.toId);
  }

  function getRelationsFor(entityId) {
    return (A.state.relations || []).filter((r) => r.fromId === entityId || r.toId === entityId);
  }

  function openRelationEditModal(entities, existing = null, presetFromId = '', presetToId = '') {
    if (entities.length < 2) return toast('至少需要两位人物才能建立关系');
    const fromDef = existing?.fromId || presetFromId || entities[0].id;
    const toDef = existing?.toId || presetToId || (entities.find((e) => e.id !== fromDef)?.id || entities[0].id);
    let curDir = existing?.direction === 'oneway' ? 'oneway' : 'mutual';
    let curColor = existing?.color || INK_SWATCHES[0];

    const dirIconSvg = (dir) => dir === 'mutual'
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-3.5-3.5"/><path d="M20 15H4l3.5 3.5"/></svg>'
      : '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/><path d="M14 6l6 6-6 6"/></svg>';

    openModal(`
      <div class="rel-modal-head">
        <h3>${existing ? '编辑关系' : '建立关系'}</h3>
      </div>
      <div class="rel-pair-picker">
        <select id="relFromSel">
          ${entities.map((e) => `<option value="${escapeAttr(e.id)}" ${e.id === fromDef ? 'selected' : ''}>${escapeHtml(e.name)} (${e.kindLabel})</option>`).join('')}
        </select>
        <button type="button" class="rel-dir-toggle" id="relDirToggleBtn" title="点击切换单向/双向">${dirIconSvg(curDir)}</button>
        <select id="relToSel">
          ${entities.map((e) => `<option value="${escapeAttr(e.id)}" ${e.id === toDef ? 'selected' : ''}>${escapeHtml(e.name)} (${e.kindLabel})</option>`).join('')}
        </select>
      </div>
      <div class="rel-modal-block">
        <label>关系称谓</label>
        <input id="relLabelInp" class="rel-clean-inp" placeholder="如：青梅竹马 / 恋人 / 宿敌" value="${escapeAttr(existing?.label || '')}">
        <div class="rel-preset-strip">
          ${REL_PRESETS.map((p) => `<button type="button" class="rel-preset-chip" data-relpre="${escapeAttr(p.label)}" data-relcol="${escapeAttr(p.color)}">${escapeHtml(p.label)}</button>`).join('')}
        </div>
      </div>
      <div class="rel-modal-block">
        <label>简注（选填）</label>
        <textarea id="relNoteInp" class="rel-clean-inp" rows="2" placeholder="一句话记录关系契机或细节…">${escapeHtml(existing?.note || '')}</textarea>
      </div>
      <div class="rel-swatch-row">
        <span>连线色</span>
        <div class="rel-swatches">
          ${INK_SWATCHES.map((c) => `<button type="button" class="rel-swatch ${curColor === c ? 'active' : ''}" data-relswatch="${escapeAttr(c)}" style="background:${escapeAttr(c)};"></button>`).join('')}
          <input id="relColorInp" type="color" class="rel-color-custom" value="${escapeAttr(curColor)}" title="自定义颜色">
        </div>
      </div>
      <div class="rel-modal-foot">
        ${existing ? `<button type="button" class="rel-text-danger" id="relDelBtn">删除关系</button>` : '<span></span>'}
        <button type="button" class="rel-rect-btn primary" id="relSaveBtn">保存</button>
      </div>
    `);

    const modalBody = $('#ovoModalBody');
    $('#relDirToggleBtn').onclick = () => {
      curDir = curDir === 'mutual' ? 'oneway' : 'mutual';
      $('#relDirToggleBtn').innerHTML = dirIconSvg(curDir);
    };

    $$('[data-relpre]', modalBody).forEach((b) => {
      b.onclick = () => {
        $('#relLabelInp').value = b.dataset.relpre;
      };
    });

    $$('[data-relswatch]', modalBody).forEach((b) => {
      b.onclick = () => {
        curColor = b.dataset.relswatch;
        if ($('#relColorInp')) $('#relColorInp').value = curColor;
        $$('[data-relswatch]', modalBody).forEach((x) => x.classList.toggle('active', x === b));
      };
    });
    if ($('#relColorInp')) {
      $('#relColorInp').oninput = (e) => {
        curColor = e.target.value;
        $$('[data-relswatch]', modalBody).forEach((x) => x.classList.remove('active'));
      };
    }

    if ($('#relDelBtn')) {
      $('#relDelBtn').onclick = () => {
        A.state.relations = (A.state.relations || []).filter((r) => r.id !== existing.id);
        A.saveState();
        closeModal();
        renderRelationsSubView();
        toast('已移除关系');
      };
    }

    $('#relSaveBtn').onclick = () => {
      const fromId = $('#relFromSel').value;
      const toId = $('#relToSel').value;
      const label = $('#relLabelInp').value.trim();
      if (fromId === toId) return toast('请选择两个不同的人物');
      if (!label) return toast('请填写关系称谓');
      const payload = {
        id: existing?.id || uid('rel'),
        fromId,
        toId,
        label,
        direction: curDir,
        color: curColor,
        level: existing?.level || 3,
        note: $('#relNoteInp').value.trim(),
        updatedAt: Date.now()
      };
      if (existing) Object.assign(existing, payload);
      else A.state.relations.unshift(payload);
      A.saveState();
      closeModal();
      renderRelationsSubView();
      toast('已保存');
    };
  }

  function computeCanvasPositions(entities, centerId) {
    const saved = A.state.relationNodePositions || {};
    const centerW = 260;
    const centerH = 210;
    const result = {};

    const others = entities.filter((e) => e.id !== centerId);
    const centerEnt = entities.find((e) => e.id === centerId) || entities[0];
    if (centerEnt) {
      result[centerEnt.id] = saved[centerEnt.id]
        ? { ...saved[centerEnt.id] }
        : { x: centerW, y: centerH };
    }

    others.forEach((ent, idx) => {
      if (saved[ent.id] && Number.isFinite(saved[ent.id].x) && Number.isFinite(saved[ent.id].y)) {
        result[ent.id] = { x: saved[ent.id].x, y: saved[ent.id].y };
      } else {
        const ring = idx < 6 ? 1 : 2;
        const countInRing = ring === 1 ? Math.min(6, others.length) : Math.max(1, others.length - 6);
        const posIdx = ring === 1 ? idx : idx - 6;
        const angle = -Math.PI / 2 + (posIdx / countInRing) * Math.PI * 2 + (ring === 2 ? 0.3 : 0);
        const dist = ring === 1 ? 128 : 198;
        result[ent.id] = {
          x: Math.round(centerW + Math.cos(angle) * dist),
          y: Math.round(centerH + Math.sin(angle) * dist)
        };
      }
    });
    return result;
  }

  function renderGraphPage(entities, centerEntity) {
    const rels = A.state.relations || [];
    const activeRels = getRelationsFor(centerEntity.id);
    nodeLayoutPos = computeCanvasPositions(entities, centerEntity.id);

    const edgesHtml = rels.map((r) => {
      const p1 = nodeLayoutPos[r.fromId];
      const p2 = nodeLayoutPos[r.toId];
      if (!p1 || !p2) return '';
      const isFocus = r.fromId === centerEntity.id || r.toId === centerEntity.id;
      const col = r.color || '#18181c';
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const ax = p2.x - (dx / len) * 34;
      const ay = p2.y - (dy / len) * 34;
      return {
        rel: r,
        isFocus,
        lineSvg: `
          <g class="codex-edge-g ${isFocus ? 'is-focus' : 'is-dim'}">
            <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${escapeAttr(col)}" stroke-width="${isFocus ? 1.8 : 1}" stroke-opacity="${isFocus ? 0.72 : 0.2}" />
            ${r.direction === 'oneway' ? `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="${isFocus ? 3.2 : 2.2}" fill="${escapeAttr(col)}" fill-opacity="${isFocus ? 0.85 : 0.28}" />` : ''}
          </g>
        `,
        tagHtml: `
          <button type="button" class="codex-edge-tag ${isFocus ? 'is-focus' : 'is-dim'}" data-editrel="${escapeAttr(r.id)}" style="left:${mx}px;top:${my}px;--edge-col:${escapeAttr(col)};">
            ${escapeHtml(r.label)}
          </button>
        `
      };
    }).filter(Boolean);

    return `
      <div class="codex-board-card">
        <div class="codex-board-top">
          <div class="codex-board-meta">
            <strong>${escapeHtml(centerEntity.name)}</strong>
            <span class="cbm-role">${escapeHtml(centerEntity.role)}</span>
          </div>
          <div class="codex-board-tools">
            <button type="button" class="rel-rect-mini" id="codexResetWebBtn">复位</button>
            <button type="button" class="rel-rect-mini primary" id="codexQuickLinkBtn">+ 连线</button>
          </div>
        </div>

        <div class="codex-pan-viewport" id="codexPanViewport">
          <div class="codex-pan-stage" id="codexPanStage" style="transform:translate3d(${webPanX}px, ${webPanY}px, 0) scale(${webScale});">
            <svg class="codex-stage-svg" id="codexStageSvg" width="520" height="420" viewBox="0 0 520 420">
              ${edgesHtml.map((x) => x.lineSvg).join('')}
            </svg>
            ${edgesHtml.map((x) => x.tagHtml).join('')}
            ${entities.map((ent) => {
              const p = nodeLayoutPos[ent.id];
              const isCenter = ent.id === centerEntity.id;
              const isLinked = isCenter || rels.some((r) => (r.fromId === centerEntity.id && r.toId === ent.id) || (r.toId === centerEntity.id && r.fromId === ent.id));
              return `
                <div class="codex-drag-node ${isCenter ? 'is-center' : ''} ${isLinked ? 'is-linked' : 'is-dim'}" data-dragnode="${escapeAttr(ent.id)}" style="left:${p.x}px;top:${p.y}px;">
                  <div class="cdn-avatar">${A.avatarHtml(ent)}</div>
                  <div class="cdn-label">${escapeHtml(ent.name)}</div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="codex-zoom-bar">
            <button type="button" id="codexZoomOutBtn">－</button>
            <span>${Math.round(webScale * 100)}%</span>
            <button type="button" id="codexZoomInBtn">＋</button>
          </div>
        </div>
      </div>

      <div class="codex-dossier-list">
        <div class="codex-sec-line">
          <span>${escapeHtml(centerEntity.name)} 的羁绊</span>
          <span>${activeRels.length}</span>
        </div>
        ${activeRels.length ? activeRels.map((r) => {
          const isFrom = r.fromId === centerEntity.id;
          const other = entities.find((e) => e.id === (isFrom ? r.toId : r.fromId));
          if (!other) return '';
          const dirText = r.direction === 'oneway'
            ? (isFrom
                ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/><path d="M14 6l6 6-6 6"/></svg>'
                : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4"/><path d="M10 6l-6 6 6 6"/></svg>')
            : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-3.5-3.5"/><path d="M20 15H4l3.5 3.5"/></svg>';
          return `
            <div class="codex-dossier-row" data-editrel="${escapeAttr(r.id)}">
              <div class="cdr-av">${A.avatarHtml(other)}</div>
              <div class="cdr-main">
                <div class="cdr-top">
                  <strong>${escapeHtml(other.name)}</strong>
                  <span class="cdr-dir">${dirText}</span>
                  <span class="cdr-tag">${escapeHtml(r.label)}</span>
                </div>
                ${r.note ? `<div class="cdr-note">${escapeHtml(r.note)}</div>` : ''}
              </div>
            </div>
          `;
        }).join('') : `<div class="codex-empty-card">暂无关联，点右上「+ 连线」建立。</div>`}
      </div>
    `;
  }

  function renderProfileBookPage(entities, centerEntity) {
    const filtered = filterKind === 'all' ? entities : entities.filter((e) => e.kind.toLowerCase() === filterKind);
    if (!filtered.length) {
      const emptyLabel = filterKind === 'npc' ? 'NPC' : (filterKind === 'user' ? 'User' : (filterKind === 'char' ? 'Char' : '人物'));
      return `
        <div class="codex-quiet-filter">
          <button type="button" class="cqf-btn ${filterKind === 'all' ? 'active' : ''}" data-relkind="all">全部</button>
          <button type="button" class="cqf-btn ${filterKind === 'char' ? 'active' : ''}" data-relkind="char">Char</button>
          <button type="button" class="cqf-btn ${filterKind === 'user' ? 'active' : ''}" data-relkind="user">User</button>
          <button type="button" class="cqf-btn ${filterKind === 'npc' ? 'active' : ''}" data-relkind="npc">NPC</button>
        </div>
        <div class="codex-empty-card">暂无 ${emptyLabel} 档案</div>
      `;
    }
    const activeList = filtered;
    const ent = activeList.find((e) => e.id === centerEntity.id) || activeList[0];
    const entIdx = Math.max(0, activeList.findIndex((e) => e.id === ent.id));
    const rels = getRelationsFor(ent.id);

    const metaBits = [
      ent.gender,
      ent.age ? `${ent.age}岁` : '',
      ent.birth,
      `${rels.length} 条羁绊`
    ].filter(Boolean).join(' · ');

    return `
      <div class="codex-quiet-filter">
        <button type="button" class="cqf-btn ${filterKind === 'all' ? 'active' : ''}" data-relkind="all">全部</button>
        <button type="button" class="cqf-btn ${filterKind === 'char' ? 'active' : ''}" data-relkind="char">Char</button>
        <button type="button" class="cqf-btn ${filterKind === 'user' ? 'active' : ''}" data-relkind="user">User</button>
        <button type="button" class="cqf-btn ${filterKind === 'npc' ? 'active' : ''}" data-relkind="npc">NPC</button>
      </div>

      <article class="codex-zine-card" id="codexZineSwipeCard">
        <div class="cz-head">
          <span>${escapeHtml(ent.code)} · ${escapeHtml(ent.kindLabel)}</span>
          <span>${String(entIdx + 1).padStart(2, '0')} / ${String(activeList.length).padStart(2, '0')}</span>
        </div>

        <div class="cz-hero">
          <div class="cz-photo">${A.avatarHtml(ent)}</div>
          <div class="cz-info">
            <h2 class="cz-name">${escapeHtml(ent.name)}</h2>
            <div class="cz-role">${escapeHtml(ent.role || '未定义身份')}</div>
            <div class="cz-inline-meta">${escapeHtml(metaBits)}</div>
          </div>
        </div>

        <div class="cz-divider"></div>

        <div class="cz-section">
          <div class="cz-sec-label">人物小传</div>
          <p class="cz-prose">${escapeHtml(ent.persona || '尚未在档案页撰写性格设定。')}</p>
        </div>

        ${(ent.likes || ent.background || ent.prompt) ? `
          <div class="cz-sub-notes">
            ${ent.likes ? `<div><label>喜好</label><p>${escapeHtml(ent.likes)}</p></div>` : ''}
            ${ent.background ? `<div><label>经历</label><p>${escapeHtml(ent.background)}</p></div>` : ''}
            ${ent.prompt ? `<div><label>备注</label><p>${escapeHtml(ent.prompt)}</p></div>` : ''}
          </div>
        ` : ''}

        <div class="cz-divider"></div>

        <div class="cz-section">
          <div class="cz-sec-head">
            <span class="cz-sec-label">关联人物</span>
            <button type="button" class="cz-text-act" id="codexBookAddRelBtn">+ 添加</button>
          </div>
          ${rels.length ? `
            <div class="cz-rel-list">
              ${rels.map((r) => {
                const isFrom = r.fromId === ent.id;
                const other = entities.find((x) => x.id === (isFrom ? r.toId : r.fromId));
                if (!other) return '';
                return `
                  <div class="cz-rel-row" data-editrel="${escapeAttr(r.id)}">
                    <span class="cz-rel-av">${A.avatarHtml(other)}</span>
                    <div class="cz-rel-main">
                      <div><strong>${escapeHtml(other.name)}</strong><span>${escapeHtml(r.label)}</span></div>
                      ${r.note ? `<p>${escapeHtml(r.note)}</p>` : ''}
                    </div>
                    <button type="button" class="cz-jump-btn" data-jumpent="${escapeAttr(other.id)}" title="翻到对方">›</button>
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="cz-empty-line">暂无关联羁绊</div>'}
        </div>
      </article>
    `;
  }

  function renderProfilePagerHtml(entities, centerEntity) {
    const filtered = filterKind === 'all' ? entities : entities.filter((e) => e.kind.toLowerCase() === filterKind);
    if (!filtered.length) return '';
    const activeList = filtered;
    const ent = activeList.find((e) => e.id === centerEntity.id) || activeList[0];
    const curIdx = Math.max(0, activeList.findIndex((e) => e.id === ent.id));
    const winStart = Math.max(0, Math.min(curIdx - 1, Math.max(0, activeList.length - 3)));
    const visibleItems = activeList.slice(winStart, winStart + 3);
    return `
      <div class="cz-pager-bar is-fixed-foot">
        <button type="button" class="cz-nav-arrow" id="codexPrevPageBtn" aria-label="上一页">‹</button>
        <div class="cz-page-nums">
          ${visibleItems.map((x, idx) => `
            <button type="button" class="cz-num-btn ${x.id === ent.id ? 'active' : ''}" data-picknode="${escapeAttr(x.id)}">${winStart + idx + 1}</button>
          `).join('')}
        </div>
        <button type="button" class="cz-nav-arrow" id="codexNextPageBtn" aria-label="下一页">›</button>
      </div>
    `;
  }

  function renderMatrixBookPage(entities) {
    const rels = A.state.relations || [];
    const grouped = new Map();
    rels.forEach((r) => {
      const key = r.label || '未分类';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(r);
    });

    return `
      <div class="codex-zine-cover">
        <div class="czc-top">
          <span>CHRONICLE</span>
          <span>${entities.length} 人 · ${rels.length} 组</span>
        </div>
        <h2>${escapeHtml(A.state.relationBookMeta?.title || '人物关系设定集')}</h2>
        <div class="czc-actions">
          <button type="button" class="rel-rect-mini primary" id="codexAiSuggestBtn">梳理补全</button>
          <button type="button" class="rel-rect-mini" id="codexAddInChronicleBtn">+ 手动添加</button>
        </div>
      </div>

      ${rels.length ? Array.from(grouped.entries()).map(([label, list]) => `
        <div class="codex-index-group">
          <div class="cig-head">
            <strong>${escapeHtml(label)}</strong>
            <span>${list.length}</span>
          </div>
          <div class="cig-list">
            ${list.map((r) => {
              const a = entities.find((x) => x.id === r.fromId);
              const b = entities.find((x) => x.id === r.toId);
              if (!a || !b) return '';
              const arrow = r.direction === 'oneway'
                ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16"/><path d="M14 6l6 6-6 6"/></svg>'
                : '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-3.5-3.5"/><path d="M20 15H4l3.5 3.5"/></svg>';
              return `
                <div class="cig-row" data-editrel="${escapeAttr(r.id)}">
                  <div class="cig-pair">
                    <span class="cig-ent"><i>${A.avatarHtml(a)}</i><b>${escapeHtml(a.name)}</b></span>
                    <span class="cig-arrow">${arrow}</span>
                    <span class="cig-ent"><i>${A.avatarHtml(b)}</i><b>${escapeHtml(b.name)}</b></span>
                  </div>
                  ${r.note ? `<div class="cig-note">${escapeHtml(r.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `).join('') : '<div class="codex-empty-card">暂无关系归档，可手动添加或由 AI 从档案自动梳理。</div>'}
    `;
  }

  function bindInteractiveGraph(entities, centerEntity) {
    const viewport = $('#codexPanViewport');
    const stage = $('#codexPanStage');
    const svg = $('#codexStageSvg');
    if (!viewport || !stage) return;

    const applyTransform = () => {
      stage.style.transform = `translate3d(${webPanX}px, ${webPanY}px, 0) scale(${webScale})`;
      const lbl = viewport.querySelector('.codex-zoom-bar span');
      if (lbl) lbl.textContent = `${Math.round(webScale * 100)}%`;
    };

    const syncEdgesDom = () => {
      const rels = A.state.relations || [];
      const lines = [];
      rels.forEach((r) => {
        const p1 = nodeLayoutPos[r.fromId];
        const p2 = nodeLayoutPos[r.toId];
        if (!p1 || !p2) return;
        const isFocus = r.fromId === centerEntity.id || r.toId === centerEntity.id;
        const col = r.color || '#18181c';
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const ax = p2.x - (dx / len) * 34;
        const ay = p2.y - (dy / len) * 34;
        lines.push(`
          <g class="codex-edge-g ${isFocus ? 'is-focus' : 'is-dim'}">
            <line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${escapeAttr(col)}" stroke-width="${isFocus ? 1.8 : 1}" stroke-opacity="${isFocus ? 0.72 : 0.2}" />
            ${r.direction === 'oneway' ? `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="${isFocus ? 3.2 : 2.2}" fill="${escapeAttr(col)}" fill-opacity="${isFocus ? 0.85 : 0.28}" />` : ''}
          </g>
        `);
        const tag = stage.querySelector(`.codex-edge-tag[data-editrel="${CSS.escape(r.id)}"]`);
        if (tag) {
          tag.style.left = `${(p1.x + p2.x) / 2}px`;
          tag.style.top = `${(p1.y + p2.y) / 2}px`;
        }
      });
      if (svg) svg.innerHTML = lines.join('');
    };

    let dragState = null;
    const activePointers = new Map();
    let pinchState = null;

    const getPinchMetrics = () => {
      const pts = Array.from(activePointers.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      return {
        dist: Math.max(1, Math.hypot(dx, dy)),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2
      };
    };

    viewport.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.codex-zoom-bar, .codex-edge-tag')) return;
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      viewport.setPointerCapture?.(e.pointerId);

      if (activePointers.size === 2) {
        if (dragState?.mode === 'node') dragState.nodeEl.classList.remove('is-dragging');
        dragState = null;
        const m = getPinchMetrics();
        pinchState = {
          startDist: m.dist,
          startMidX: m.midX,
          startMidY: m.midY,
          startScale: webScale,
          startPanX: webPanX,
          startPanY: webPanY
        };
        return;
      }

      if (activePointers.size > 2) return;

      const nodeEl = e.target.closest('[data-dragnode]');
      if (nodeEl) {
        const id = nodeEl.dataset.dragnode;
        const cur = nodeLayoutPos[id] || { x: 260, y: 210 };
        dragState = {
          mode: 'node',
          id,
          nodeEl,
          startX: e.clientX,
          startY: e.clientY,
          origX: cur.x,
          origY: cur.y,
          moved: false
        };
        nodeEl.classList.add('is-dragging');
        e.stopPropagation();
        return;
      }
      dragState = {
        mode: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origPanX: webPanX,
        origPanY: webPanY,
        moved: false
      };
    });

    viewport.addEventListener('pointermove', (e) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (activePointers.size === 2 && pinchState) {
        const m = getPinchMetrics();
        const ratio = m.dist / pinchState.startDist;
        webScale = Math.max(0.5, Math.min(2.2, Number((pinchState.startScale * ratio).toFixed(3))));
        webPanX = Math.max(-260, Math.min(260, pinchState.startPanX + (m.midX - pinchState.startMidX)));
        webPanY = Math.max(-220, Math.min(220, pinchState.startPanY + (m.midY - pinchState.startMidY)));
        applyTransform();
        return;
      }

      if (!dragState || activePointers.size > 1) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (Math.hypot(dx, dy) > 4) dragState.moved = true;

      if (dragState.mode === 'node') {
        const nx = Math.max(38, Math.min(482, dragState.origX + dx / webScale));
        const ny = Math.max(38, Math.min(382, dragState.origY + dy / webScale));
        nodeLayoutPos[dragState.id] = { x: Math.round(nx), y: Math.round(ny) };
        dragState.nodeEl.style.left = `${Math.round(nx)}px`;
        dragState.nodeEl.style.top = `${Math.round(ny)}px`;
        syncEdgesDom();
      } else if (dragState.mode === 'pan') {
        webPanX = Math.max(-260, Math.min(260, dragState.origPanX + dx));
        webPanY = Math.max(-220, Math.min(220, dragState.origPanY + dy));
        applyTransform();
      }
    });

    const endDrag = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) pinchState = null;

      if (!dragState) return;
      if (dragState.mode === 'node') {
        dragState.nodeEl.classList.remove('is-dragging');
        if (dragState.moved) {
          A.state.relationNodePositions[dragState.id] = nodeLayoutPos[dragState.id];
          A.saveState();
        } else {
          selectedEntityId = dragState.id;
          dragState = null;
          renderRelationsSubView();
          return;
        }
      }
      dragState = null;
    };

    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);

    viewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      webScale = Math.max(0.5, Math.min(2.2, Number((webScale + delta).toFixed(2))));
      applyTransform();
    }, { passive: false });

    if ($('#codexZoomInBtn')) {
      $('#codexZoomInBtn').onclick = (e) => {
        e.stopPropagation();
        webScale = Math.min(2.2, Number((webScale + 0.15).toFixed(2)));
        applyTransform();
      };
    }
    if ($('#codexZoomOutBtn')) {
      $('#codexZoomOutBtn').onclick = (e) => {
        e.stopPropagation();
        webScale = Math.max(0.5, Number((webScale - 0.15).toFixed(2)));
        applyTransform();
      };
    }
    if ($('#codexResetWebBtn')) {
      $('#codexResetWebBtn').onclick = () => {
        webPanX = 0;
        webPanY = 0;
        webScale = 1;
        A.state.relationNodePositions = {};
        A.saveState();
        renderRelationsSubView();
      };
    }
  }

  function renderRelationsSubView(opts = {}) {
    if (opts.page) codexPage = opts.page;
    if (opts.entityId) selectedEntityId = opts.entityId;

    const entities = getAllEntities();
    ensureRelationsReady(entities);

    if (!selectedEntityId || !entities.some((e) => e.id === selectedEntityId)) {
      selectedEntityId = (A.getActiveChar()?.id) || entities[0]?.id || '';
    }
    const centerEntity = entities.find((e) => e.id === selectedEntityId) || entities[0];

    $('#svTitleMain').textContent = '关系设定集';
    $('#svTitleSub').textContent = 'RELATIONSHIP CODEX';
    $('#svRightActions').innerHTML = '';

    const svBody = $('#svBody');
    const svFooter = $('#svFooter');

    if (!entities.length) {
      svBody.innerHTML = '<div class="empty">暂无 Char / User / NPC 档案，请先到档案页创建人物。</div>';
      svFooter.innerHTML = '';
      return;
    }

    const tabsHtml = `
      <div class="codex-book-tabs">
        <button type="button" class="codex-tab-btn ${codexPage === 'graph' ? 'active' : ''}" data-cpage="graph">关系星图</button>
        <button type="button" class="codex-tab-btn ${codexPage === 'book' ? 'active' : ''}" data-cpage="book">人物画册</button>
        <button type="button" class="codex-tab-btn ${codexPage === 'chronicle' ? 'active' : ''}" data-cpage="chronicle">羁绊编年</button>
      </div>
    `;

    const selectorStrip = codexPage === 'graph' ? `
      <div class="codex-entity-strip">
        ${entities.map((e) => `
          <button type="button" class="codex-ent-tab ${e.id === centerEntity.id ? 'active' : ''}" data-picknode="${escapeAttr(e.id)}">
            ${escapeHtml(e.name)}
          </button>
        `).join('')}
      </div>
    ` : '';

    let pageContent = '';
    if (codexPage === 'graph') pageContent = renderGraphPage(entities, centerEntity);
    else if (codexPage === 'book') pageContent = renderProfileBookPage(entities, centerEntity);
    else pageContent = renderMatrixBookPage(entities);

    svBody.classList.toggle('codex-book-pad', codexPage === 'book');
    svBody.innerHTML = `
      <div class="codex-shell">
        ${tabsHtml}
        ${selectorStrip}
        ${pageContent}
      </div>
    `;
    svFooter.innerHTML = codexPage === 'book' ? renderProfilePagerHtml(entities, centerEntity) : '';

    $$('[data-cpage]', svBody).forEach((b) => {
      b.onclick = () => {
        codexPage = b.dataset.cpage;
        renderRelationsSubView();
      };
    });

    $$('[data-picknode]', svBody).forEach((b) => {
      b.onclick = () => {
        selectedEntityId = b.dataset.picknode;
        renderRelationsSubView();
      };
    });
    $$('[data-picknode]', svFooter).forEach((b) => {
      b.onclick = () => {
        selectedEntityId = b.dataset.picknode;
        renderRelationsSubView();
      };
    });

    $$('[data-editrel]', svBody).forEach((b) => {
      b.onclick = (e) => {
        if (e.target.closest('[data-jumpent]')) return;
        const rel = (A.state.relations || []).find((r) => r.id === b.dataset.editrel);
        if (rel) openRelationEditModal(entities, rel);
      };
    });

    $$('[data-jumpent]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        selectedEntityId = b.dataset.jumpent;
        codexPage = 'book';
        renderRelationsSubView();
      };
    });

    if (codexPage === 'graph') bindInteractiveGraph(entities, centerEntity);

    if ($('#codexQuickLinkBtn')) {
      $('#codexQuickLinkBtn').onclick = () => openRelationEditModal(entities, null, centerEntity.id);
    }
    if ($('#codexBookAddRelBtn')) {
      $('#codexBookAddRelBtn').onclick = () => openRelationEditModal(entities, null, centerEntity.id);
    }
    if ($('#codexAddInChronicleBtn')) {
      $('#codexAddInChronicleBtn').onclick = () => openRelationEditModal(entities, null, centerEntity?.id || '');
    }

    $$('[data-relkind]', svBody).forEach((b) => {
      b.onclick = () => {
        filterKind = b.dataset.relkind;
        const pool = filterKind === 'all' ? entities : entities.filter((e) => e.kind.toLowerCase() === filterKind);
        if (pool.length && !pool.some((e) => e.id === selectedEntityId)) selectedEntityId = pool[0].id;
        renderRelationsSubView();
      };
    });

    const pool = filterKind === 'all' ? entities : entities.filter((e) => e.kind.toLowerCase() === filterKind);
    const activeList = pool;
    const curIdx = activeList.length ? Math.max(0, activeList.findIndex((e) => e.id === centerEntity.id)) : 0;
    const goPrevBook = () => {
      if (!activeList.length) return;
      selectedEntityId = activeList[(curIdx - 1 + activeList.length) % activeList.length].id;
      renderRelationsSubView();
    };
    const goNextBook = () => {
      if (!activeList.length) return;
      selectedEntityId = activeList[(curIdx + 1) % activeList.length].id;
      renderRelationsSubView();
    };
    if ($('#codexPrevPageBtn')) $('#codexPrevPageBtn').onclick = goPrevBook;
    if ($('#codexNextPageBtn')) $('#codexNextPageBtn').onclick = goNextBook;

    const swipeCard = $('#codexZineSwipeCard');
    if (swipeCard) {
      let sx = 0;
      swipeCard.addEventListener('pointerdown', (e) => { sx = e.clientX; });
      swipeCard.addEventListener('pointerup', (e) => {
        const diff = e.clientX - sx;
        if (Math.abs(diff) > 58 && !e.target.closest('button')) {
          if (diff < 0) goNextBook();
          else goPrevBook();
        }
      });
    }

    if ($('#codexAiSuggestBtn')) {
      $('#codexAiSuggestBtn').onclick = async () => {
        if (entities.length < 2) return toast('人物不足两位，无法梳理关系');
        if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
        const ctrl = A.toggleAiTask('relations_suggest');
        if (!ctrl) return;
        toast('正在翻阅档案，梳理人物关系…');
        try {
          const roster = entities.map((e) => `${e.id} | [${e.kindLabel}] ${e.name} | 身份:${e.role} | 人设:${(e.persona || '').slice(0, 80)}`).join('\n');
          const sys = '你是严谨的角色设定集编辑。请根据提供的人物档案（Char/User/NPC），提炼合理的人物关系网。仅返回 JSON 数组，每项格式：{"fromId":"...","toId":"...","label":"简短关系名","direction":"mutual或oneway","note":"不超过36字的关系批注"}。';
          const res = await A.callAI(sys, [{ role: 'user', content: `人物名单如下：\n${roster}` }], 520, { signal: ctrl.signal });
          if (res.aborted) return;
          if (!res.ok || !res.text) return toast(res.error || '生成失败');
          try {
            const match = res.text.match(/\[[\s\S]*\]/);
            const arr = JSON.parse(match ? match[0] : res.text);
            if (!Array.isArray(arr)) throw new Error('format');
            const validIds = new Set(entities.map((e) => e.id));
            let added = 0;
            arr.forEach((item, idx) => {
              if (!item || !validIds.has(item.fromId) || !validIds.has(item.toId) || item.fromId === item.toId) return;
              const exists = A.state.relations.some((r) => (r.fromId === item.fromId && r.toId === item.toId) || (r.fromId === item.toId && r.toId === item.fromId));
              if (exists) return;
              const preset = REL_PRESETS[idx % REL_PRESETS.length];
              A.state.relations.push({
                id: uid('rel'),
                fromId: item.fromId,
                toId: item.toId,
                label: String(item.label || '羁绊').slice(0, 14),
                direction: item.direction === 'oneway' ? 'oneway' : 'mutual',
                color: preset.color,
                level: 3,
                note: String(item.note || '').slice(0, 80),
                updatedAt: Date.now()
              });
              added += 1;
            });
            A.saveState();
            renderRelationsSubView();
            toast(added ? `已补全 ${added} 条人物关系` : '未发现新的待补充关系');
          } catch (_) {
            toast('AI 返回格式无法解析，请重试');
          }
        } finally {
          A.clearAiTask('relations_suggest', ctrl);
        }
      };
    }
  }

  A.registerSubView('relations', renderRelationsSubView);
})();
