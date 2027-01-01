(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, monthDay, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal, askConfirm } = A;

  function getNpcWorldLabel(n) {
    const books = A.state.loreBooks || [];
    if (n?.worldBookId) {
      const b = books.find((x) => x.id === n.worldBookId);
      if (b) return b.title || '未命名世界';
    }
    return (n?.world || '').trim() || '默认世界';
  }
  A.getNpcWorldLabel = getNpcWorldLabel;

  function generatePhone11() {
    const prefixes = ['135', '136', '138', '139', '158', '159', '186', '188', '199'];
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    let tail = '';
    for (let i = 0; i < 8; i++) tail += String(Math.floor(Math.random() * 10));
    return p + tail;
  }

  function openArchiveWithAnimation(tab = 'char') {
    const phoneScreen = $('#phoneScreen');
    if (!phoneScreen) return;
    const oldOv = $('#archiveEnterOverlay');
    if (oldOv) oldOv.remove();

    const curCh = A.getActiveChar();
    const curU = A.getCurrentUser();
    const ov = document.createElement('div');
    ov.id = 'archiveEnterOverlay';
    ov.className = 'archive-enter-overlay';
    ov.innerHTML = `
      <div class="archive-enter-card">
        <div class="archive-enter-top">
          <div style="display:flex;align-items:center;gap:8px;position:relative;">
            <div class="archive-enter-user-mini">${A.avatarHtml(curU)}</div>
            <span class="archive-enter-petal" style="top:-8px;left:22px;animation-delay:.2s;font-size:8px;">✦</span>
            <span class="archive-enter-petal" style="bottom:-6px;left:-8px;animation-delay:.9s;font-size:8px;">·</span>
            <span>ISSUE NO.01 // ARCHIVE</span>
          </div>
          <span class="archive-enter-stamp">INDEXING</span>
        </div>
        <div style="font-family:ui-monospace,monospace;font-size:9.5px;color:#9ea2ad;letter-spacing:.8px;margin-top:6px;">
          <span class="archive-enter-type">&gt; Loading character &amp; world files...</span>
        </div>
        <div class="archive-enter-poster" style="overflow:visible;">
          <span style="position:absolute;right:-10px;bottom:-14px;font-size:112px;line-height:1;color:var(--ink-2);opacity:0.08;pointer-events:none;transform:rotate(18deg);user-select:none;">★</span>
          <span style="position:absolute;right:104px;top:4px;font-size:52px;line-height:1;color:var(--ink-3);opacity:0.045;pointer-events:none;transform:rotate(-24deg);user-select:none;">★</span>
          <div>
            <div class="archive-enter-big">档案 <span style="font-size:12px;color:var(--ink-3);letter-spacing:2px;">···</span></div>
            <div class="archive-enter-sub">正在翻开角色与世界记录…</div>
          </div>
          <div class="archive-enter-emblem">
            ${A.avatarHtml(curCh || { name: '档' })}
            <span class="archive-enter-petal" style="top:-12px;left:-14px;animation-delay:0s;font-size:12px;">★</span>
            <span class="archive-enter-petal" style="bottom:-10px;right:-14px;animation-delay:.7s;font-size:9px;">✦</span>
            <span class="archive-enter-petal" style="top:-8px;right:-12px;animation-delay:1.2s;font-size:9px;">·</span>
          </div>
        </div>
        <div style="width:100%;">
          <div class="archive-enter-bar"><i></i></div>
          <div class="archive-enter-foot">
            <span>CHAR · USER · NPC</span>
            <span>LOADING <span class="archive-ld-dots"><i>·</i><i>·</i><i>·</i></span></span>
          </div>
        </div>
      </div>
    `;
    phoneScreen.appendChild(ov);

    A.state.archiveTab = tab || 'char';
    A.saveState();
    A.openSubView('archive');

    setTimeout(() => {
      ov.classList.add('closing');
      setTimeout(() => ov.remove(), 280);
    }, 950);
  }

  function openEntityModal(type, id) {
    const isChar = type === 'char';
    const list = isChar ? A.state.chars : A.state.userMasks;
    const item = id ? list.find((x) => x.id === id) : null;
    let tempAvatar = item?.avatar || '';
    let entFullPhone = item?.phoneNum || generatePhone11();
    const shownPhone = (v) => (A.state.maskPhoneDigits ? A.formatDisplayPhone(v) : v);

    openModal(`
      <h3>${item ? '编辑' : '添加'}${isChar ? ' Char' : ' User 面具'}</h3>
      <div class="avatar-edit-row">
        <div class="avatar-preview" id="avatarPreview">${A.avatarHtml(item || { name: '?' })}</div>
        <div class="avatar-actions">
          <input id="avatarUrlInput" placeholder="头像 URL" value="${escapeAttr(item?.avatar && !item.avatar.startsWith('data:') ? item.avatar : '')}">
          <div class="btn-row">
            <button class="btn" id="avatarUploadBtn" type="button">上传本地图</button>
            <button class="btn" id="avatarClearBtn" type="button">清除</button>
          </div>
          <input type="file" id="avatarFileInput" accept="image/*" hidden>
        </div>
      </div>
      <div class="field"><label>名字</label><input id="entityName" value="${escapeAttr(item?.name || '')}"></div>
      <div class="field"><label>身份 / 关系</label><input id="entityRole" value="${escapeAttr(item?.role || '')}"></div>
      <div class="field"><label>人设</label><textarea id="entityPersona" rows="3">${escapeHtml(item?.persona || '')}</textarea></div>
      <div class="field"><label>补充</label><textarea id="entityPrompt" rows="2">${escapeHtml(item?.prompt || '')}</textarea></div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
        <div class="field"><label>性别</label><input id="entityGender" value="${escapeAttr(item?.gender || '')}"></div>
        <div class="field"><label>生日</label><input id="entityBirth" value="${escapeAttr(item?.birth || '')}"></div>
        <div class="field"><label>年龄</label><input id="entityAge" value="${escapeAttr(item?.age || '')}"></div>
      </div>
      ${isChar ? `
        <div class="field">
          <label>手机号</label>
          <div style="display:flex;gap:6px;">
            <input id="entityPhone" value="${escapeAttr(shownPhone(entFullPhone))}" style="flex:1;font-family:ui-monospace,monospace;">
            <button type="button" class="btn" id="entitySpinPhoneBtn">摇号</button>
          </div>
        </div>
      ` : ''}
      <div class="btn-row" style="justify-content:space-between;margin-top:14px;">
        ${(item && list.length > 1) ? `<button class="btn danger" id="entityDelBtn" type="button">删除${isChar ? '角色' : '面具'}</button>` : '<span></span>'}
        <button class="btn accent" id="entitySaveBtn" type="button">保存</button>
      </div>
    `);

    const refreshPreview = () => {
      $('#avatarPreview').innerHTML = A.avatarHtml({ name: $('#entityName').value || '?', avatar: tempAvatar });
    };
    $('#avatarUrlInput').oninput = (e) => { tempAvatar = e.target.value.trim(); refreshPreview(); };
    $('#entityName').oninput = refreshPreview;
    $('#avatarUploadBtn').onclick = () => { $('#avatarFileInput').value = ''; $('#avatarFileInput').click(); };
    $('#avatarFileInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const cropped = await A.pickSquareAvatarImage(f, 480, 0.84);
      if (!cropped) return;
      tempAvatar = cropped;
      $('#avatarUrlInput').value = '';
      refreshPreview();
    };
    $('#avatarClearBtn').onclick = () => { tempAvatar = ''; $('#avatarUrlInput').value = ''; refreshPreview(); };

    if (isChar && $('#entityPhone')) {
      $('#entityPhone').oninput = (e) => {
        const v = String(e.target.value || '').trim();
        if (!/x/i.test(v)) entFullPhone = v.replace(/\D/g, '') || entFullPhone;
      };
      $('#entitySpinPhoneBtn').onclick = () => {
        entFullPhone = generatePhone11();
        $('#entityPhone').value = shownPhone(entFullPhone);
      };
    }

    if ($('#entityDelBtn')) {
      $('#entityDelBtn').onclick = () => {
        askConfirm(`确定删除「${item.name}」吗？`, () => {
          if (isChar) {
            A.state.chars = A.state.chars.filter((x) => x.id !== item.id);
            if (A.state.activeCharId === item.id) A.state.activeCharId = A.state.chars[0]?.id || '';
          } else {
            A.state.userMasks = A.state.userMasks.filter((x) => x.id !== item.id);
            if (A.state.currentUserMaskId === item.id) A.state.currentUserMaskId = A.state.userMasks[0]?.id || '';
          }
          A.saveState();
          A.syncAllUI();
          renderArchiveSubView();
          toast('已删除');
        }, '删除');
      };
    }

    $('#entitySaveBtn').onclick = () => {
      const name = $('#entityName').value.trim();
      if (!name) return toast('请填写名字');
      if (typeof A.clearInputDraftByIds === 'function') {
        A.clearInputDraftByIds(['entityName', 'entityRole', 'entityPersona', 'entityPrompt', 'entityGender', 'entityBirth', 'entityAge']);
      }
      const payload = {
        id: item?.id || uid(isChar ? 'char' : 'user'),
        name,
        avatar: tempAvatar,
        role: $('#entityRole').value.trim(),
        persona: $('#entityPersona').value.trim(),
        prompt: $('#entityPrompt').value.trim(),
        gender: $('#entityGender').value.trim(),
        birth: $('#entityBirth').value.trim(),
        age: $('#entityAge').value.trim(),
        createdAt: item?.createdAt || Date.now()
      };
      if (isChar) {
        payload.phoneNum = entFullPhone;
        payload.moodState = item?.moodState || '平静';
        if (item) Object.assign(item, payload);
        else A.state.chars.push(payload);
        A.state.activeCharId = payload.id;
      } else {
        if (item) Object.assign(item, payload);
        else A.state.userMasks.push(payload);
        A.state.currentUserMaskId = payload.id;
      }
      A.saveState(true);
      A.syncAllUI(true);
      closeModal();
      renderArchiveSubView();
      toast('档案已保存');
    };
  }

  function openNpcModal(npcId = null) {
    const item = npcId ? (A.state.npcs || []).find((n) => n.id === npcId) : null;
    let tempNpcAv = item?.avatar || '';
    let npcFullPhone = item?.phoneNum || generatePhone11();
    const shownPhone = (v) => (A.state.maskPhoneDigits ? A.formatDisplayPhone(v) : v);
    const books = A.state.loreBooks || [];

    openModal(`
      <h3>${item ? '编辑 NPC' : '新建 NPC'}</h3>
      <div class="avatar-edit-row">
        <div class="avatar-preview" id="npcAvPreview">${A.avatarHtml(item || { name: '?' })}</div>
        <div class="avatar-actions">
          <input id="npcAvUrlInp" placeholder="头像 URL（选填）" value="${escapeAttr(item?.avatar && !item.avatar.startsWith('data:') ? item.avatar : '')}">
          <div class="btn-row">
            <button class="btn" id="npcAvUploadBtn" type="button">上传本地图</button>
            <button class="btn" id="npcAvClearBtn" type="button">清除</button>
          </div>
          <input type="file" id="npcAvFileInp" accept="image/*" hidden>
        </div>
      </div>
      <div class="field"><label>昵称</label><input id="npcModalName" placeholder="例如：便利店店员" value="${escapeAttr(item?.name || '')}"></div>
      <div class="field">
        <label>所属世界书</label>
        <select id="npcModalWorldBook">
          <option value="">默认世界</option>
          ${books.map((b) => `<option value="${escapeAttr(b.id)}" ${item?.worldBookId === b.id ? 'selected' : ''}>${escapeHtml(b.title)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>身份 / 关系</label><input id="npcModalRole" value="${escapeAttr(item?.role || '')}"></div>
      <div class="field">
        <label>手机号</label>
        <div style="display:flex;gap:6px;">
          <input id="npcModalPhone" value="${escapeAttr(shownPhone(npcFullPhone))}" style="flex:1;font-family:ui-monospace,monospace;">
          <button type="button" class="btn" id="npcSpinPhoneBtn">摇号</button>
        </div>
      </div>
      <div class="field"><label>人设 / 性格</label><textarea id="npcModalPersona" rows="3">${escapeHtml(item?.persona || '')}</textarea></div>
      <div class="btn-row" style="justify-content:space-between;">
        ${item ? `<button class="btn danger" id="npcModalDel" type="button">删除 NPC</button>` : '<span></span>'}
        <button class="btn accent" id="npcModalSave" type="button">保存 NPC</button>
      </div>
    `);

    const refreshAv = () => {
      $('#npcAvPreview').innerHTML = A.avatarHtml({ name: $('#npcModalName').value || '?', avatar: tempNpcAv });
    };
    $('#npcAvUrlInp').oninput = (e) => { tempNpcAv = e.target.value.trim(); refreshAv(); };
    $('#npcModalName').oninput = refreshAv;
    $('#npcAvUploadBtn').onclick = () => { $('#npcAvFileInp').value = ''; $('#npcAvFileInp').click(); };
    $('#npcAvFileInp').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const cropped = await A.pickSquareAvatarImage(f, 480, 0.84);
      if (!cropped) return;
      tempNpcAv = cropped;
      $('#npcAvUrlInp').value = '';
      refreshAv();
    };
    $('#npcAvClearBtn').onclick = () => { tempNpcAv = ''; $('#npcAvUrlInp').value = ''; refreshAv(); };
    $('#npcSpinPhoneBtn').onclick = () => {
      npcFullPhone = generatePhone11();
      $('#npcModalPhone').value = shownPhone(npcFullPhone);
    };

    if ($('#npcModalDel')) {
      $('#npcModalDel').onclick = () => {
        A.state.npcs = (A.state.npcs || []).filter((x) => x.id !== item.id);
        A.saveState();
        closeModal();
        renderArchiveSubView();
        toast('已删除 NPC');
      };
    }

    $('#npcModalSave').onclick = () => {
      const name = $('#npcModalName').value.trim();
      if (!name) return toast('请填写 NPC 昵称');
      if (typeof A.clearInputDraftByIds === 'function') {
        A.clearInputDraftByIds(['npcModalName', 'npcModalRole', 'npcModalPersona']);
      }
      const wbId = $('#npcModalWorldBook').value;
      const wb = books.find((b) => b.id === wbId);
      const payload = {
        id: item?.id || uid('npc'),
        name,
        avatar: tempNpcAv,
        worldBookId: wbId,
        world: wb ? wb.title : '默认世界',
        role: $('#npcModalRole').value.trim() || 'NPC',
        phoneNum: npcFullPhone,
        persona: $('#npcModalPersona').value.trim()
      };
      if (!Array.isArray(A.state.npcs)) A.state.npcs = [];
      if (item) Object.assign(item, payload);
      else A.state.npcs.push(payload);
      A.saveState();
      closeModal();
      renderArchiveSubView();
      toast('NPC 已保存');
    };
  }

  function openCharImportModal() {
    openModal(`
      <h3>导入角色文件 (.json)</h3>
      <div class="field"><label>选择 JSON 文件（支持酒馆 Character Card V2）</label><input type="file" id="charImportFileInp" accept=".json,application/json"></div>
      <div class="field"><label>或粘贴角色 JSON</label><textarea id="charImportTxt" rows="6" placeholder="粘贴角色卡 JSON…"></textarea></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button class="btn accent" id="charImportConfirmBtn" type="button">解析并导入</button>
      </div>
    `);
    const parseAndAdd = (rawText) => {
      try {
        const obj = JSON.parse(rawText);
        const d = obj.data || obj;
        const name = String(d.name || '').trim();
        if (!name) throw new Error('未识别到角色名');
        const newChar = {
          id: uid('char'),
          name,
          avatar: '',
          role: String(d.creator_notes || d.tags?.[0] || '导入角色').slice(0, 24),
          persona: String(d.description || d.personality || '').trim(),
          likes: '',
          background: String(d.scenario || '').trim(),
          prompt: String(d.system_prompt || d.first_mes || '').trim(),
          gender: '',
          birth: '',
          age: '',
          moodState: '平静',
          phoneNum: generatePhone11(),
          createdAt: Date.now()
        };
        A.state.chars.push(newChar);
        A.state.activeCharId = newChar.id;
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderArchiveSubView();
        toast(`已导入角色「${name}」`);
      } catch (err) {
        toast('导入失败：' + (err.message || 'JSON 格式错误'));
      }
    };
    $('#charImportFileInp').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => { $('#charImportTxt').value = ev.target.result || ''; };
      r.readAsText(f);
    };
    $('#charImportConfirmBtn').onclick = () => {
      const txt = $('#charImportTxt').value.trim();
      if (!txt) return toast('请先选择文件或粘贴 JSON');
      parseAndAdd(txt);
    };
  }

  function renderArchiveSubView() {
    $('#svTitleMain').textContent = '档案';
    $('#svTitleSub').textContent = 'CHAR / USER ARCHIVE';
    $('#svRightActions').innerHTML = '';
    const svBody = $('#svBody');
    const tab = A.state.archiveTab || 'char';
    const isNpc = tab === 'npc';

    const curChar = A.getActiveChar();
    const curUser = A.getCurrentUser();

    let bodyHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div class="archive-rect-tabs" id="archiveTabs">
          <button class="archive-rect-tab ${tab === 'char' ? 'active' : ''}" data-tab="char" type="button">Char</button>
          <button class="archive-rect-tab ${tab === 'user' ? 'active' : ''}" data-tab="user" type="button">User</button>
          <button class="archive-rect-tab ${tab === 'npc' ? 'active' : ''}" data-tab="npc" type="button">NPC</button>
        </div>
        ${isNpc
          ? `<button type="button" class="btn accent" id="archiveAddNpcBtn">+ 新建 NPC</button>`
          : `<button type="button" class="bare-icon-act" id="charImportBtn" title="导入角色文件" aria-label="导入角色文件">${ICONS.upload}</button>`}
      </div>
    `;

    if (isNpc) {
      const allNpcs = (A.state.npcs || []).filter(Boolean);
      const worlds = ['全部世界', ...new Set(allNpcs.map((n) => getNpcWorldLabel(n)))];
      if (!worlds.includes(A.state.archiveNpcWorld)) A.state.archiveNpcWorld = '全部世界';
      const npcs = A.state.archiveNpcWorld === '全部世界' ? allNpcs : allNpcs.filter((n) => getNpcWorldLabel(n) === A.state.archiveNpcWorld);

      bodyHtml += `
        <div class="caps" id="archiveCaps">
          ${worlds.map((w) => `<button type="button" class="cap ${A.state.archiveNpcWorld === w ? 'active' : ''}" data-nw="${escapeAttr(w)}">${escapeHtml(w)}</button>`).join('')}
        </div>
        <div id="archiveNpcList">
          ${npcs.length ? npcs.map((n) => `
            <div class="simple-card" style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
              <div class="char-avatar">${A.avatarHtml(n)}</div>
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="sc-name">${escapeHtml(n.name)}</span>
                  <span class="ff-tag">${escapeHtml(getNpcWorldLabel(n))}</span>
                </div>
                <div class="muted">${escapeHtml(n.role || 'NPC')}${n.phoneNum ? ' · ' + escapeHtml(A.formatDisplayPhone(n.phoneNum)) : ''}</div>
              </div>
              <button type="button" class="mini-btn" data-editnpc="${n.id}">编辑</button>
            </div>
          `).join('') : '<div class="empty">暂无 NPC，点右上角「+ 新建 NPC」添加</div>'}
        </div>
      `;
      svBody.innerHTML = bodyHtml;

      if ($('#archiveAddNpcBtn')) $('#archiveAddNpcBtn').onclick = () => openNpcModal(null);
      $$('#archiveTabs .archive-rect-tab', svBody).forEach((b) => {
        b.onclick = () => { A.state.archiveTab = b.dataset.tab; A.saveState(); renderArchiveSubView(); };
      });
      $$('[data-nw]', svBody).forEach((b) => {
        b.onclick = () => { A.state.archiveNpcWorld = b.dataset.nw; renderArchiveSubView(); };
      });
      $$('[data-editnpc]', svBody).forEach((b) => {
        b.onclick = () => openNpcModal(b.dataset.editnpc);
      });
      return;
    }

    const list = tab === 'char' ? A.state.chars : A.state.userMasks;
    const entity = tab === 'char' ? curChar : curUser;
    const isUser = tab === 'user';

    bodyHtml += `
      <div class="caps" id="archiveCaps">
        ${list.map((x) => `<button type="button" class="cap ${x.id === entity?.id ? 'active' : ''}" data-eid="${x.id}">${escapeHtml(x.name)}</button>`).join('')}
        <button type="button" class="cap" id="archiveCapPlusBtn" title="新建设定" style="display:inline-flex;align-items:center;justify-content:center;"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
      </div>
      ${entity ? `
        <div class="archive-box">
          <div class="archive-top">
            <div>
              <div class="archive-code">AUTHORITY LEVEL: S</div>
              <div class="archive-name">${escapeHtml(A.applyMacros(entity.name || '', curChar, curUser))}</div>
              <div class="archive-code">ARCHIVE 094 · ${isUser ? 'USER' : 'CHAR'}</div>
            </div>
            <div class="archive-avatar" id="archTopAvatarBtn" style="cursor:pointer;" title="点击编辑档案">${A.avatarHtml(entity)}</div>
          </div>
          <div class="archive-grid">
            <div class="archive-cell"><label>GENDER</label><span>${escapeHtml(entity.gender || '未填')}</span></div>
            <div class="archive-cell"><label>BIRTHDAY</label><span>${escapeHtml(entity.birth || '未填')}</span></div>
            <div class="archive-cell"><label>ROLE</label><span>${escapeHtml(entity.role || '未填')}</span></div>
            <div class="archive-cell"><label>AGE</label><span>${escapeHtml(entity.age || '未填')}</span></div>
          </div>
          <div class="archive-conf">
            <div class="conf-head"><span>CONFIDENTIAL</span><span>REC</span></div>
            <p>${escapeHtml(A.applyMacros(entity.persona || '点击右上角方框头像编辑档案设定…', curChar, curUser))}</p>
            ${!isUser && entity.likes ? `<p><strong>喜好与习惯：</strong>${escapeHtml(A.applyMacros(entity.likes, curChar, curUser))}</p>` : ''}
            ${!isUser && entity.background ? `<p><strong>生长经历：</strong>${escapeHtml(A.applyMacros(entity.background, curChar, curUser))}</p>` : ''}
            ${entity.prompt ? `<p>${escapeHtml(A.applyMacros(entity.prompt, curChar, curUser))}</p>` : ''}
          </div>
          ${!isUser ? `
            <div style="display:flex;align-items:center;margin-bottom:10px;">
              <span class="muted">手机号：<strong style="font-family:ui-monospace,monospace;color:var(--ink);letter-spacing:.5px;">${escapeHtml(A.formatDisplayPhone(entity.phoneNum || ''))}</strong></span>
            </div>
          ` : ''}
          ${(() => {
            const charCard = `
              <div class="avatar-collage-card ${A.state.archiveCollageSwapped ? 'right' : 'left'}" data-collage-swap="1" title="点击切换左右位置">
                <div class="acc-img">${A.avatarHtml(curChar || { name: '?' })}</div>
                <div class="acc-label">CHAR · ${escapeHtml(curChar?.name || '')}</div>
              </div>
            `;
            const userCard = `
              <div class="avatar-collage-card ${A.state.archiveCollageSwapped ? 'left' : 'right'}" data-collage-swap="1" title="点击切换左右位置">
                <div class="acc-img">${A.avatarHtml(curUser || { name: '?' })}</div>
                <div class="acc-label">USER · ${escapeHtml(curUser?.name || '')}</div>
              </div>
            `;
            return `
              <div class="avatar-collage-row" id="archiveCollageRow">
                ${A.state.archiveCollageSwapped ? `${userCard}${charCard}` : `${charCard}${userCard}`}
              </div>
            `;
          })()}
        </div>
      ` : '<div class="empty">暂无档案</div>'}
    `;

    svBody.innerHTML = bodyHtml;

    if ($('#charImportBtn')) $('#charImportBtn').onclick = openCharImportModal;
    $$('#archiveTabs .archive-rect-tab', svBody).forEach((b) => {
      b.onclick = () => { A.state.archiveTab = b.dataset.tab; A.saveState(); renderArchiveSubView(); };
    });
    $$('[data-eid]', svBody).forEach((b) => {
      b.onclick = () => {
        if (tab === 'char') A.state.activeCharId = b.dataset.eid;
        else A.state.currentUserMaskId = b.dataset.eid;
        A.saveState();
        A.syncAllUI();
        renderArchiveSubView();
      };
    });
    if ($('#archiveCapPlusBtn')) $('#archiveCapPlusBtn').onclick = () => openEntityModal(isUser ? 'user' : 'char', null);
    if ($('#archTopAvatarBtn') && entity) $('#archTopAvatarBtn').onclick = () => openEntityModal(isUser ? 'user' : 'char', entity.id);
    if ($('#archiveCollageRow')) {
      $('#archiveCollageRow').onclick = () => {
        A.state.archiveCollageSwapped = !A.state.archiveCollageSwapped;
        A.saveState();
        const cards = $$('.avatar-collage-card', $('#archiveCollageRow'));
        cards.forEach((c) => {
          const isLeft = c.classList.contains('left');
          c.classList.toggle('left', !isLeft);
          c.classList.toggle('right', isLeft);
        });
      };
    }
  }

  const exportLoreBookJson = (book) => {
    if (!book) return;
    const entriesObj = {};
    (book.entries || []).forEach((e, idx) => {
      const keysArr = String(e.keys || '').split(/[,，]/).map((k) => k.trim()).filter(Boolean);
      entriesObj[String(idx)] = {
        uid: idx,
        key: keysArr,
        keysecondary: [],
        comment: e.title || `词条 ${idx + 1}`,
        content: e.body || '',
        constant: !keysArr.length,
        selective: !!keysArr.length,
        order: 100 + idx,
        position: 0,
        disable: e.active === false,
        displayIndex: idx
      };
    });
    const payload = {
      name: book.title || '世界书',
      entries: entriesObj
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    const safeName = String(book.title || 'lorebook').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'lorebook';
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast(`已导出「${book.title || '世界书'}」`);
  };

  let loreLayer = 'list';
  let loreCurCharId = '';

  function renderLoreSubView(opts = {}) {
    if (opts && typeof opts.layer === 'string') loreLayer = opts.layer;
    const chars = A.state.chars || [];
    if (opts && opts.charId) loreCurCharId = opts.charId;
    if (!Array.isArray(A.state.loreBooks)) A.state.loreBooks = [];

    const ensureCharLoreBook = (charObj) => {
      if (!charObj) return null;
      let book = A.state.loreBooks.find((b) => b.charId === charObj.id);
      if (!book) {
        book = {
          id: uid('lb'),
          title: `${charObj.name} 专属世界书`,
          charId: charObj.id,
          globalPin: false,
          _expanded: true,
          entries: []
        };
        A.state.loreBooks.push(book);
        A.saveState();
      }
      return book;
    };

    const openEntryModal = (book, eIdx) => {
      if (!book) return;
      const item = eIdx >= 0 ? book.entries[eIdx] : null;
      openModal(`
        <h3>${item ? '编辑词条' : '新增词条'}</h3>
        <div class="field"><label>所属世界书</label><input disabled value="${escapeAttr(book.title)}"></div>
        <div class="field"><label>词条标题</label><input id="loreTitleInp" value="${escapeAttr(item?.title || '')}"></div>
        <div class="field"><label>触发词（逗号分隔，留空则随世界书生效）</label><input id="loreKeysInp" value="${escapeAttr(item?.keys || '')}"></div>
        <div class="field"><label>设定内容</label><textarea id="loreBodyInp" rows="5">${escapeHtml(item?.body || '')}</textarea></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="loreEntrySaveBtn">保存词条</button>
        </div>
      `);
      $('#loreEntrySaveBtn').onclick = () => {
        const title = $('#loreTitleInp').value.trim();
        if (!title) return toast('请填写词条标题');
        const keys = $('#loreKeysInp').value.trim();
        const body = $('#loreBodyInp').value.trim();
        if (item) { item.title = title; item.keys = keys; item.body = body; }
        else { book._expanded = true; book.entries.push({ id: uid('le'), title, keys, body, active: true, _expanded: true }); }
        if (typeof A.clearInputDraftByIds === 'function') A.clearInputDraftByIds(['loreTitleInp', 'loreKeysInp', 'loreBodyInp']);
        A.saveState();
        closeModal();
        renderLoreSubView();
        toast('词条已保存');
      };
    };

    const openImportLoreModal = (targetCharId = '') => {
      openModal(`
        <h3>导入词条 (JSON)</h3>
        <div class="field"><label>选择 JSON 文件</label><input type="file" id="loreImpFile" accept=".json,application/json"></div>
        <div class="field"><label>或粘贴 JSON 内容</label><textarea id="loreImpTxt" rows="5" placeholder="支持酒馆 character_book / entries 格式…"></textarea></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="loreImpConfirmBtn">解析导入</button>
        </div>
      `);
      $('#loreImpFile').onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = (ev) => { $('#loreImpTxt').value = ev.target.result || ''; };
        r.readAsText(f);
      };
      $('#loreImpConfirmBtn').onclick = () => {
        try {
          const rawObj = JSON.parse($('#loreImpTxt').value.trim());
          let arr = [];
          if (Array.isArray(rawObj)) arr = rawObj;
          else if (Array.isArray(rawObj.entries)) arr = rawObj.entries;
          else if (rawObj.entries && typeof rawObj.entries === 'object') arr = Object.values(rawObj.entries);
          else if (rawObj.data?.character_book?.entries) arr = Object.values(rawObj.data.character_book.entries);
          else if (rawObj.character_book?.entries) arr = Object.values(rawObj.character_book.entries);
          const entries = arr.map((it) => {
            if (!it || typeof it !== 'object') return null;
            const keys = Array.isArray(it.keys) ? it.keys.join(', ') : (Array.isArray(it.key) ? it.key.join(', ') : (it.keys || it.key || ''));
            const body = it.body || it.content || it.description || it.text || '';
            const title = it.title || it.comment || it.name || (keys ? keys.split(',')[0] : '导入词条');
            if (!body && !title) return null;
            return { id: uid('le'), title: String(title), keys: String(keys), body: String(body), active: it.enabled !== false && !it.disable };
          }).filter(Boolean);
          if (!entries.length) throw new Error('未识别到有效词条');
          if (targetCharId) {
            const c = chars.find((x) => x.id === targetCharId);
            const targetBook = ensureCharLoreBook(c);
            targetBook.entries.push(...entries);
          } else {
            A.state.loreBooks.push({
              id: uid('lb'),
              title: rawObj.name || rawObj.title || '导入世界书',
              charId: '',
              globalPin: true,
              _expanded: true,
              entries
            });
          }
          A.saveState();
          closeModal();
          renderLoreSubView();
          toast(`已导入 ${entries.length} 条词条`);
        } catch (err) {
          toast('导入失败：' + (err.message || 'JSON 无效'));
        }
      };
    };

    const openNewBookModal = () => {
      openModal(`
        <h3>新建全局世界书</h3>
        <div class="field"><label>世界书名称</label><input id="newLbTitleInp" placeholder="如：通用世界观规则"></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="newLbSaveBtn">创建</button>
        </div>
      `);
      $('#newLbSaveBtn').onclick = () => {
        const title = $('#newLbTitleInp').value.trim();
        if (!title) return toast('请填写名称');
        A.state.loreBooks.push({
          id: uid('lb'),
          title,
          charId: '',
          globalPin: true,
          _expanded: true,
          entries: []
        });
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderLoreSubView();
      };
    };

    if (loreLayer === 'global') {
      $('#svTitleMain').textContent = '全局词条';
      $('#svTitleSub').textContent = 'GLOBAL LOREBOOK';
      $('#svRightActions').innerHTML = '';

      const globalBooks = A.state.loreBooks.filter((b) => !b.charId);

      $('#svBody').innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <button type="button" class="lore-back-pill" id="loreBackOuterBtn">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
            <span>返回世界书</span>
          </button>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="mini-btn" id="loreImportBtn">导入</button>
            <button type="button" class="mini-btn accent" id="loreNewBookBtn">+ 新建全局书</button>
          </div>
        </div>

        ${globalBooks.length ? globalBooks.map((book) => {
          const entries = book.entries || [];
          return `
            <div class="lore-book-card ${book._expanded ? 'open' : ''}" data-bid="${escapeAttr(book.id)}">
              <div class="lb-head" data-bact="toggleBook">
                <div class="lb-head-top">
                  <div class="lb-name-wrap">
                    <span class="lb-grip" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></span>
                    <span class="lb-title">${escapeHtml(book.title || '未命名全局书')}</span>
                    <span class="lb-count">${entries.length}</span>
                  </div>
                  <div class="lb-head-actions">
                    <button type="button" class="lb-pill-btn lb-pin-btn ${book.globalPin ? 'is-pin' : ''}" data-bact="pin"><span class="lb-pin-dot"></span>全局</button>
                    <button type="button" class="lb-pill-btn" data-bact="addEntry">+ 词条</button>
                    <button type="button" class="lb-pill-btn lb-rename-btn" data-bact="rename">改名</button>
                    <button type="button" class="bare-del-btn" data-bact="delBook" title="删除">${ICONS.trash}</button>
                  </div>
                </div>
              </div>
              <div class="lb-entries">
                ${entries.length ? entries.map((e, eIdx) => `
                  <div class="lore-card" data-bid="${escapeAttr(book.id)}" data-eidx="${eIdx}">
                    <div class="lore-top" data-eact="fold" style="cursor:pointer;">
                      <div class="lore-title-wrap">
                        <span class="lb-grip" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></span>
                        <span class="lore-title">${escapeHtml(e.title || '未命名词条')}</span>
                      </div>
                      <button type="button" class="switch ${e.active !== false ? 'on' : ''}" data-eact="toggle"></button>
                    </div>
                    ${e._expanded ? `
                      <div class="lore-body-box">${e.keys ? `<div class="muted" style="margin-bottom:5px;">触发词：${escapeHtml(e.keys)}</div>` : ''}${escapeHtml(e.body || '（暂无内容）')}</div>
                      <div class="lore-entry-actions">
                        <button type="button" class="lore-act-pill" data-eact="copy">复制词条</button>
                        <button type="button" class="lore-act-pill" data-eact="edit">编辑</button>
                        <button type="button" class="lore-act-pill danger" data-eact="del" style="margin-left:auto;">删除</button>
                      </div>
                    ` : ''}
                  </div>
                `).join('') : '<div class="empty" style="padding:10px;">暂无词条，点「+ 词条」添加</div>'}
              </div>
            </div>
          `;
        }).join('') : '<div class="empty">暂无全局世界书，点击右上角「+ 新建全局书」创建</div>'}
      `;

      $('#loreBackOuterBtn').onclick = () => { loreLayer = 'list'; renderLoreSubView(); };
      $('#loreNewBookBtn').onclick = openNewBookModal;
      $('#loreImportBtn').onclick = () => openImportLoreModal('');
    } else if (loreLayer === 'char_detail') {
      const ch = chars.find((c) => c.id === loreCurCharId) || chars[0];
      if (!ch) { loreLayer = 'list'; return renderLoreSubView(); }
      const book = ensureCharLoreBook(ch);
      const entries = book?.entries || [];
      const activeCnt = entries.filter((e) => e.active !== false).length;

      $('#svTitleMain').textContent = ch.name;
      $('#svTitleSub').textContent = 'EXCLUSIVE LOREBOOK';
      $('#svRightActions').innerHTML = '';

      $('#svBody').innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <button type="button" class="lore-back-pill" id="loreDetailBackBtn">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
            <span>返回</span>
          </button>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="mini-btn" id="loreCharImpBtn">导入</button>
            <button type="button" class="mini-btn accent" id="loreCharAddEntryBtn">+ 新增词条</button>
          </div>
        </div>

        <div class="lec-hero-card">
          <div class="lec-hero-av">${A.avatarHtml(ch)}</div>
          <div class="lec-hero-main">
            <div class="lec-hero-name">${escapeHtml(ch.name)}</div>
            <div class="lec-hero-sub">${escapeHtml(ch.role || '角色专属档案')} · 共 ${entries.length} 条 · 已启用 ${activeCnt} 条</div>
          </div>
        </div>

        <div class="lec-entry-list">
          ${entries.length ? entries.map((e, eIdx) => {
            const keys = String(e.keys || '').split(/[,，]/).map((k) => k.trim()).filter(Boolean);
            return `
              <div class="lec-entry-card ${e.active === false ? 'is-off' : ''}" data-bid="${escapeAttr(book.id)}" data-eidx="${eIdx}">
                <div class="lec-entry-head" data-eact="fold">
                  <div class="lec-entry-title-wrap">
                    <span class="lec-entry-idx">${String(eIdx + 1).padStart(2, '0')}</span>
                    <span class="lec-entry-title">${escapeHtml(e.title || '未命名词条')}</span>
                  </div>
                  <button type="button" class="switch ${e.active !== false ? 'on' : ''}" data-eact="toggle"></button>
                </div>
                ${keys.length ? `
                  <div class="lec-key-row">
                    ${keys.map((k) => `<span class="lec-key-tag">${escapeHtml(k)}</span>`).join('')}
                  </div>
                ` : '<div class="lec-always-tag">随对话常驻生效</div>'}
                <div class="lec-entry-body">${escapeHtml(e.body || '（暂无内容）')}</div>
                <div class="lec-entry-foot">
                  <button type="button" class="lore-act-pill" data-eact="copy">复制词条</button>
                  <button type="button" class="lore-act-pill" data-eact="edit">编辑</button>
                  <button type="button" class="lore-act-pill danger" data-eact="del" style="margin-left:auto;">删除</button>
                </div>
              </div>
            `;
          }).join('') : '<div class="empty">还没有专属词条，点右上角「+ 新增词条」开始写设定</div>'}
        </div>
      `;

      $('#loreDetailBackBtn').onclick = () => { loreLayer = 'list'; renderLoreSubView(); };
      $('#loreCharAddEntryBtn').onclick = () => openEntryModal(book, -1);
      $('#loreCharImpBtn').onclick = () => openImportLoreModal(ch.id);
    } else {
      $('#svTitleMain').textContent = '世界书';
      $('#svTitleSub').textContent = 'LOREBOOK';
      $('#svRightActions').innerHTML = `
        <button type="button" class="bare-icon-act" id="loreAllExportBtn" title="导出世界书" aria-label="导出世界书">
          <svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"/></svg>
        </button>
      `;

      const spRaw = String(A.state.systemPrompt || '').replace(/\s+/g, ' ').trim();
      const spShort = spRaw ? (spRaw.length > 68 ? spRaw.slice(0, 68) + '…' : spRaw) : '—';
      const globalBooks = A.state.loreBooks.filter((b) => !b.charId);
      const globalEntryCount = globalBooks.reduce((s, b) => s + (b.entries?.length || 0), 0);

      $('#svBody').innerHTML = `
        <div class="lore-sys-card" id="loreOpenSysPromptCard">
          <div class="lore-sys-top">
            <span class="lore-sys-badge"><span class="lore-sys-dot"></span>CORE PERSONA · 00</span>
            <span class="hint" style="font-size:13px;">›</span>
          </div>
          <div class="lore-sys-title">核心设定 · 灵魂与思维准则</div>
          <div class="lore-sys-preview">${escapeHtml(spShort)}${A.state.cotEnabled ? '  [CoT 已开启]' : ''}</div>
        </div>

        <button type="button" class="lore-global-pill-bar" id="loreGlobalPillBtn">
          <span>全局词条 · ${globalBooks.length} 本 / ${globalEntryCount} 条</span>
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>

        <div class="lore-twin-wrap">
          ${chars.length ? chars.map((c) => {
            const cBooks = A.state.loreBooks.filter((b) => b.charId === c.id);
            const entryCount = cBooks.reduce((s, b) => s + (b.entries?.length || 0), 0);
            return `
              <div class="lore-twin-card" data-opencharpage="${escapeAttr(c.id)}">
                <div class="ltw-av">${A.avatarHtml(c)}</div>
                <div class="ltw-info">
                  <div class="ltw-name">${escapeHtml(c.name)}</div>
                  <div class="ltw-sub">${entryCount ? `${entryCount} 条专属词条` : '点击编辑专属词条'}</div>
                </div>
                <span class="ltw-play" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                </span>
              </div>
            `;
          }).join('') : `
            <div class="lore-twin-card">
              <div class="ltw-av"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>
              <div class="ltw-info">
                <div class="ltw-name">暂无角色</div>
                <div class="ltw-sub">请先在档案里创建角色</div>
              </div>
            </div>
          `}
        </div>
      `;

      $('#loreOpenSysPromptCard').onclick = () => A.openSubView('sysprompt');
      $('#loreGlobalPillBtn').onclick = () => { loreLayer = 'global'; renderLoreSubView(); };
      if ($('#loreAllExportBtn')) {
        $('#loreAllExportBtn').onclick = () => {
          const books = (A.state.loreBooks || []).filter((b) => b && Array.isArray(b.entries));
          if (!books.length) return toast('当前还没有世界书内容可导出');
          const pickedIds = new Set();
          openModal(`
            <h3>选择要下载的世界书</h3>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:200px;overflow-y:auto;padding-right:2px;overscroll-behavior:contain;">
              ${books.map((b) => {
                const owner = b.charId ? chars.find((c) => c.id === b.charId)?.name : '';
                const tag = owner ? `${owner} 专属` : (b.globalPin ? '全局生效' : '全局书');
                return `
                  <label class="picker-item" data-pickexpbid="${escapeAttr(b.id)}" style="margin-bottom:0;justify-content:space-between;">
                    <span class="picker-main">
                      <div class="picker-name">${escapeHtml(b.title || '未命名世界书')}</div>
                      <div class="picker-role">${escapeHtml(tag)} · ${(b.entries || []).length} 条词条</div>
                    </span>
                    <input type="checkbox" class="lore-exp-chk" value="${escapeAttr(b.id)}" style="width:16px;height:16px;accent-color:var(--accent);flex:none;cursor:pointer;">
                  </label>
                `;
              }).join('')}
            </div>
            <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
              <button type="button" class="btn" id="loreExpCancelBtn">取消</button>
              <button type="button" class="btn accent" id="loreExpConfirmBtn">确定下载</button>
            </div>
          `);
          const mc = $('#ovoModal .modal-card');
          if (mc) mc.style.maxHeight = '360px';
          const body = $('#ovoModalBody');
          $$('.lore-exp-chk', body).forEach((chk) => {
            chk.onchange = () => {
              if (chk.checked) pickedIds.add(chk.value);
              else pickedIds.delete(chk.value);
              chk.closest('.picker-item')?.classList.toggle('selected', chk.checked);
            };
          });
          $('#loreExpCancelBtn').onclick = closeModal;
          $('#loreExpConfirmBtn').onclick = () => {
            const targets = books.filter((x) => pickedIds.has(x.id));
            if (!targets.length) return toast('请先勾选要下载的世界书');
            targets.forEach((b, idx) => {
              setTimeout(() => exportLoreBookJson(b), idx * 120);
            });
            closeModal();
          };
        };
      }
      $$('[data-opencharpage]', $('#svBody')).forEach((el) => {
        el.onclick = () => {
          loreCurCharId = el.dataset.opencharpage;
          loreLayer = 'char_detail';
          renderLoreSubView();
        };
      });
    }

    $$('[data-bact]', $('#svBody')).forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        const card = el.closest('.lore-book-card');
        const bid = card?.dataset.bid;
        const bIdx = A.state.loreBooks.findIndex((x) => x.id === bid);
        const book = A.state.loreBooks[bIdx];
        if (!book) return;
        const act = el.dataset.bact;
        if (act === 'toggleBook') { book._expanded = !book._expanded; renderLoreSubView(); }
        else if (act === 'pin') { book.globalPin = !book.globalPin; A.saveState(); renderLoreSubView(); toast(book.globalPin ? '已设为全局生效' : '已取消全局生效'); }
        else if (act === 'addEntry') openEntryModal(book, -1);
        else if (act === 'rename') {
          openModal(`
            <h3>重命名世界书</h3>
            <div class="field"><label>新名称</label><input id="renameLbInp" value="${escapeAttr(book.title)}"></div>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="renameLbBtn">保存</button></div>
          `);
          $('#renameLbBtn').onclick = () => {
            const t = $('#renameLbInp').value.trim();
            if (!t) return;
            book.title = t;
            A.saveState();
            closeModal();
            renderLoreSubView();
          };
        } else if (act === 'delBook') {
          askConfirm(`确定删除世界书「${book.title}」吗？`, () => {
            A.state.loreBooks.splice(bIdx, 1);
            A.saveState();
            renderLoreSubView();
          }, '删除');
        }
      };
    });

    $$('[data-eact]', $('#svBody')).forEach((el) => {
      el.onclick = (ev) => {
        ev.stopPropagation();
        const card = el.closest('.lore-card, .lec-entry-card');
        const bid = card?.dataset.bid;
        const eIdx = Number(card?.dataset.eidx);
        const book = A.state.loreBooks.find((x) => x.id === bid);
        const entry = book?.entries?.[eIdx];
        if (!entry) return;
        const act = el.dataset.eact;
        if (act === 'fold') { entry._expanded = !entry._expanded; renderLoreSubView(); }
        else if (act === 'toggle') { entry.active = entry.active === false; A.saveState(); renderLoreSubView(); }
        else if (act === 'copy') {
          const cloned = {
            id: uid('le'),
            title: `${entry.title || '未命名词条'} (副本)`,
            keys: entry.keys || '',
            body: entry.body || '',
            active: entry.active !== false,
            _expanded: true
          };
          book.entries.splice(eIdx + 1, 0, cloned);
          A.saveState();
          renderLoreSubView();
          toast('已复制词条');
        }
        else if (act === 'edit') openEntryModal(book, eIdx);
        else if (act === 'del') {
          book.entries.splice(eIdx, 1);
          A.saveState();
          renderLoreSubView();
        }
      };
    });
  }

  function renderSysPromptSubView() {
    $('#svTitleMain').textContent = '灵魂与思维准则';
    $('#svTitleSub').textContent = 'CORE PERSONA · SYSTEM & COT';
    $('#svRightActions').innerHTML = '';

    const slots = A.state.cotSlots || [];
    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title"><h3>系统提示词 (System Prompt)</h3><button type="button" class="mini-btn accent" id="spPageSaveBtn">保存</button></div>
        <div class="field" style="margin-bottom:0;">
          <label>全局基础人设、语言风格与核心规范</label>
          <textarea id="spMainInput" rows="6" placeholder="输入系统提示词…">${escapeHtml(A.state.systemPrompt || '')}</textarea>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title"><h3>CoT 思维链引导 (Chain of Thought)</h3><span class="hint">COT</span></div>
        <div class="setting-row" style="padding-top:0;">
          <div>
            <div class="sr-label">启用 CoT 思维引导</div>
            <div class="sr-sub">发送消息时注入思维链要求（自动过滤思考标签）</div>
          </div>
          <button type="button" class="switch ${A.state.cotEnabled ? 'on' : ''}" id="spCotSwitch"></button>
        </div>
        <div class="field" style="margin-top:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">
            <label style="margin:0;">CoT 思维链指令内容</label>
            <div style="display:flex;gap:10px;">
              <button type="button" class="cphone-link-btn" id="spCotSaveSlotBtn">+ 存档</button>
              <button type="button" class="cphone-link-btn" id="spCotClearBtn" style="color:#d94b4b;border-bottom-color:rgba(217,75,75,.45);">清空内容</button>
            </div>
          </div>
          <textarea id="spCotInput" rows="5" placeholder="例如：在回复前，先在 <thinking>...</thinking> 内梳理情绪与潜台词，再输出正文…">${escapeHtml(A.state.cotPrompt || '')}</textarea>
        </div>
        <div style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--line);">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
            <span class="muted" style="font-weight:700;">CoT 存档槽位</span>
            <span class="muted">${slots.length} 条</span>
          </div>
          ${slots.length ? slots.map((s) => `
            <div class="setting-row">
              <span style="font-size:12px;">${escapeHtml(s.name)}</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="mini-btn" data-cotuse="${s.id}">应用</button>
                <button type="button" class="mini-btn danger" data-cotdel="${s.id}">删</button>
              </div>
            </div>
          `).join('') : '<div class="muted">暂无存档槽位</div>'}
        </div>
      </div>
    `;

    $('#spCotSwitch').onclick = () => {
      A.state.cotEnabled = !A.state.cotEnabled;
      A.saveState();
      renderSysPromptSubView();
    };
    $('#spCotClearBtn').onclick = () => { $('#spCotInput').value = ''; };
    $('#spCotSaveSlotBtn').onclick = () => {
      const content = $('#spCotInput').value.trim();
      if (!content) return toast('请先输入 CoT 内容');
      openModal(`
        <h3>保存 CoT 槽位</h3>
        <div class="field"><label>槽位名称</label><input id="cotSlotNameInp" placeholder="如：细腻日常思考"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="cotSlotConfirmBtn">保存</button></div>
      `);
      $('#cotSlotConfirmBtn').onclick = () => {
        const name = $('#cotSlotNameInp').value.trim() || 'CoT 存档';
        if (!Array.isArray(A.state.cotSlots)) A.state.cotSlots = [];
        A.state.cotSlots.unshift({ id: uid('cot'), name, content });
        A.saveState();
        closeModal();
        renderSysPromptSubView();
        toast('已存档 CoT');
      };
    };
    $$('[data-cotuse]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const sl = (A.state.cotSlots || []).find((x) => x.id === b.dataset.cotuse);
        if (sl) {
          $('#spCotInput').value = sl.content;
          A.state.cotPrompt = String(sl.content || '').trim();
          A.saveState();
          toast(A.state.cotEnabled ? '已应用并保存 CoT' : '已填入并保存（请记得开启上方 CoT 开关）');
        }
      };
    });
    $$('[data-cotdel]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        A.state.cotSlots = (A.state.cotSlots || []).filter((x) => x.id !== b.dataset.cotdel);
        A.saveState();
        renderSysPromptSubView();
      };
    });
    $('#spPageSaveBtn').onclick = () => {
      A.state.systemPrompt = $('#spMainInput').value.trim();
      A.state.cotPrompt = $('#spCotInput').value.trim();
      if (typeof A.clearInputDraftByIds === 'function') A.clearInputDraftByIds(['spMainInput', 'spCotInput']);
      A.saveState();
      toast('核心设定已保存');
      A.openSubView('lorebook');
    };
  }

  async function playLetterSendOpeningFx(toName = '') {
    const host = $('#phoneScreen') || document.body;
    const old = $('#letterOpeningFx');
    if (old) old.remove();

    const now = new Date();
    const monAbbr = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][now.getMonth()] || 'DEC';
    const stampDate = `${monAbbr} ${String(now.getDate()).padStart(2, '0')}`;
    const toCode = makeLetterCode(toName || 'TO', 'TO');

    const ov = document.createElement('div');
    ov.id = 'letterOpeningFx';
    ov.className = 'lt-dispatch-fx';
    ov.innerHTML = `
      <div class="lt-dfx-stage">
        <div class="lt-dfx-wrap">
          <div class="lt-dfx-card">
            <div class="lt-dfx-flap" aria-hidden="true"></div>
            <div class="lt-dfx-head">
              <span class="lt-dfx-kicker">AIRMAIL · DISPATCH</span>
              <span class="lt-dfx-code">${escapeHtml(toCode)}</span>
            </div>
            <div class="lt-dfx-route">
              <span class="lt-dfx-dot start"></span>
              <div class="lt-dfx-track">
                <span class="lt-dfx-dash"></span>
                <span class="lt-dfx-fill"></span>
                <span class="lt-dfx-plane">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>
                </span>
              </div>
              <span class="lt-dfx-dot end"></span>
            </div>
            <div class="lt-dfx-to">致 · ${escapeHtml(toName || '远方')}</div>
            <div class="lt-dfx-sep"></div>
            <div class="lt-dfx-foot">
              <span class="lt-dfx-stamp-wrap">
                <i class="lt-dfx-ring" aria-hidden="true"></i>
                <span class="lt-dfx-stamp">POSTED · ${escapeHtml(stampDate)}</span>
              </span>
              <span class="lt-dfx-bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
            </div>
          </div>
        </div>
        <div class="lt-dfx-caption">正在封缄 · 寄往 ${escapeHtml(toName || '远方')}…</div>
      </div>
    `;

    host.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add('is-playing'));
    const capEl = $('.lt-dfx-caption', ov);
    setTimeout(() => { if (capEl) capEl.textContent = '已盖邮戳 · 航空寄出'; }, 750);

    await new Promise((r) => setTimeout(r, 1950));
    ov.classList.add('is-leaving');
    await new Promise((r) => setTimeout(r, 420));
    if (ov.parentNode) ov.remove();
  }

  function openLetterToPicker() {
    if (!(A.state.chars || []).length) return toast('请先在顶部下拉栏档案中创建角色');
    openModal(`
      <h3>选择收信人</h3>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto;padding-right:2px;">
        ${A.state.chars.map((c) => `
          <button type="button" class="picker-item ${A.state.letterToId === c.id ? 'selected' : ''}" data-pickto="${c.id}" style="width:100%;text-align:left;margin-bottom:0;">
            <span class="contact-avatar" style="width:38px;height:38px;flex:none;">${A.avatarHtml(c)}</span>
            <span class="picker-main">
              <div class="picker-name">${escapeHtml(c.name)}</div>
              <div class="picker-role">${escapeHtml(c.role || '角色')}</div>
            </span>
          </button>
        `).join('')}
      </div>
    `);
    $$('[data-pickto]', $('#ovoModalBody')).forEach((b) => {
      b.onclick = () => {
        A.state.letterToId = b.dataset.pickto;
        A.saveState();
        A.syncAllUI();
        closeModal();
        if (A.currentSubView === 'letters') renderLettersSubView();
      };
    });
  }

  async function dispatchLetter(toChar, content) {
    if (!toChar) return toast('请先选择收信人');
    const u = A.getCurrentUser();
    const now = new Date();
    const hmStr = nowHM();
    const dayNum = String(now.getDate());
    const monAbbr = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][now.getMonth()] || 'Dec';
    A.state.letterToId = toChar.id;
    A.state.letters.unshift({
      id: uid('lt'),
      type: 'sent',
      fromId: u.id,
      toId: toChar.id,
      fromName: u.name,
      toName: toChar.name,
      date: monthDay(),
      hm: hmStr,
      dayNum,
      monAbbr,
      content
    });
    A.saveState();
    A.syncAllUI();
    if (A.currentSubView === 'letters') renderLettersSubView();

    const ctrl = A.toggleAiTask('letter_reply');
    if (!ctrl) return;
    await playLetterSendOpeningFx(toChar.name);

    try {
      const sys = A.buildCharSystemPrompt(toChar, '你们正在通过纸质信件往来。', content, toChar.id, { skipChatProtocol: true });
      const res = await A.callAI(sys, [{
        role: 'user',
        content: `请以「${toChar.name}」的口吻给「${u.name}」回一封信，温柔自然地回应这封来信（80-150字）：\n${content}`
      }], 340, { signal: ctrl.signal, pxAnim: false });
      if (res.aborted) return;

      if (res.ok && res.text) {
        const rNow = new Date();
        A.state.letters.unshift({
          id: uid('lt'),
          type: 'received',
          fromId: toChar.id,
          toId: u.id,
          fromName: toChar.name,
          toName: u.name,
          date: monthDay(),
          hm: nowHM(),
          dayNum: String(rNow.getDate()),
          monAbbr: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][rNow.getMonth()] || 'Dec',
          content: res.text
        });
        if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
          A.maybeAutoSyncCrossPlatformSummary(toChar).catch(() => {});
        }
        A.saveState();
        A.syncAllUI();
        if (A.currentSubView === 'letters') renderLettersSubView();
        A.notifyAppMessage({
          appView: 'letters',
          appLabel: '信箱',
          title: toChar.name,
          body: String(res.text || '').replace(/\s+/g, ' ').slice(0, 40) || '收到一封回信',
          avatarEntity: toChar
        });
      } else if (res.noApi) {
        toast('信件已寄出（在设置配置 API 后可收到回信）');
      } else {
        toast(res.error || '回信生成失败');
      }
    } finally {
      A.clearAiTask('letter_reply', ctrl);
    }
  }

  let letterFilterMode = 'all';
  let letterTabKind = 'both';
  let letterViewMode = 'list';
  let letterOpenId = '';
  let letterDropOpen = false;

  function parseLetterMetaParts(l) {
    const monArr = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    let dayNum = l.dayNum || '';
    let monAbbr = l.monAbbr || '';
    if (!dayNum || !monAbbr) {
      const m = String(l.date || '').match(/(\d{1,2})\D+(\d{1,2})/);
      if (m) {
        const mo = Math.min(12, Math.max(1, parseInt(m[1], 10)));
        monAbbr = monArr[mo - 1] || 'Dec';
        dayNum = String(parseInt(m[2], 10));
      } else {
        const d = new Date();
        monAbbr = monArr[d.getMonth()] || 'Dec';
        dayNum = String(d.getDate());
      }
    }
    const hm = l.hm || l.time || '';
    return { dayNum, monAbbr, hm };
  }

  function makeLetterCode(name, fallback) {
    const s = String(name || '').replace(/[^\w\u4e00-\u9fa5]/g, '');
    if (/^[A-Za-z0-9]{2,}/.test(s)) return s.slice(0, 2).toUpperCase();
    return fallback;
  }

  function buildLetterBarcodeSvg() {
    const pattern = [
      2,1,1,2,1,4, 1,2,2,1,3,2, 1,1,1,3,2,3, 2,2,1,1,2,3, 1,3,1,2,2,2,
      3,1,1,2,1,3, 1,1,3,1,2,3, 2,1,1,1,3,3, 1,2,2,2,1,3, 2,1,3,1,1,3,
      1,2,1,1,3,3, 3,1,2,1,1,3, 1,1,2,2,3,2, 2,3,1,1,1,3, 1,3,2,1,1,3,
      2,1,1,3,2,2, 2,3,3,1,1,1,2
    ];
    let x = 0;
    const rects = [];
    for (let i = 0; i < pattern.length; i++) {
      const w = pattern[i] * 1.45;
      if (i % 2 === 0) {
        rects.push(`<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="38" fill="#141519"/>`);
      }
      x += w;
    }
    const totalW = x.toFixed(2);
    return `<svg viewBox="0 0 ${totalW} 38" shape-rendering="crispEdges">${rects.join('')}</svg>`;
  }

  function syncTicketCardShape(card) {
    if (!card) return;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    if (!w || !h) return;
    const route = card.querySelector('.lt-tk-route');
    const dash = card.querySelector('.lt-tk-dash-sep');
    const y1 = route ? (route.offsetTop + route.offsetHeight) : 67;
    const y2 = dash ? dash.offsetTop : Math.round(h - 72);
    const c = 20;
    const r = 8;
    const d = [
      `M${c},0`,
      `H${w - c}`,
      `A${c},${c} 0 0,1 ${w},${c}`,
      `V${Math.max(c + 2, y1 - r)}`,
      `A${r},${r} 0 0,0 ${w},${y1 + r}`,
      `V${Math.max(y1 + r + 2, y2 - r)}`,
      `A${r},${r} 0 0,0 ${w},${y2 + r}`,
      `V${h - c}`,
      `A${c},${c} 0 0,1 ${w - c},${h}`,
      `H${c}`,
      `A${c},${c} 0 0,1 0,${h - c}`,
      `V${y2 + r}`,
      `A${r},${r} 0 0,0 0,${y2 - r}`,
      `V${y1 + r}`,
      `A${r},${r} 0 0,0 0,${y1 - r}`,
      `V${c}`,
      `A${c},${c} 0 0,1 ${c},0`,
      'Z'
    ].join(' ');
    const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path fill="#000" d="${d}"/></svg>`;
    const maskUrl = `url("data:image/svg+xml;utf8,${encodeURIComponent(maskSvg)}")`;
    card.style.webkitMaskImage = maskUrl;
    card.style.maskImage = maskUrl;
    card.style.webkitMaskSize = `${w}px ${h}px`;
    card.style.maskSize = `${w}px ${h}px`;
    card.style.webkitMaskRepeat = 'no-repeat';
    card.style.maskRepeat = 'no-repeat';
  }

  function renderLettersSubView(opts = {}) {
    if (opts && opts.reset) {
      letterViewMode = 'list';
      letterOpenId = '';
      letterDropOpen = false;
    }
    const topbar = $('#svTopbar');
    if (topbar) topbar.style.display = 'none';
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    svBody.classList.add('chat-mode');
    svFooter.innerHTML = '';

    const u = A.getCurrentUser();
    const chars = A.state.chars || [];
    const ch = A.getChar(A.state.letterToId) || A.getActiveChar() || chars[0];
    const allLetters = A.state.letters || [];

    if (letterViewMode === 'compose') {
      const targetChar = ch;
      const uCode = makeLetterCode(u?.name, 'ME');
      const cCode = makeLetterCode(targetChar?.name, 'TA');
      svBody.innerHTML = `
        <div class="lt-ticket-page">
          <header class="lt-tk-top">
            <button type="button" class="lt-tk-close" id="ltComposeBackBtn" aria-label="返回">×</button>
            <div class="lt-tk-peer">
              <div class="lt-tk-peer-av">${A.avatarHtml(targetChar || { name: 'TA' })}</div>
              <div class="lt-tk-peer-txt">
                <strong>写给 ${escapeHtml(targetChar?.name || '对方')}</strong>
                <span>${escapeHtml(targetChar?.role || '纸质信笺')}</span>
              </div>
            </div>
            <span class="lt-tk-pager">NEW</span>
            <button type="button" class="lt-tk-act-top" id="ltComposeClearBtn" title="清空内容" aria-label="清空">↺</button>
          </header>

          <div class="lt-tk-scroll">
            <div class="lt-ticket-card">
              <div class="lt-tk-route">
                <div class="lt-tk-code">
                  <strong>${escapeHtml(uCode)}</strong>
                  <span>(${escapeHtml(nowHM())})</span>
                </div>
                <div class="lt-tk-arc">
                  <svg viewBox="0 0 120 26" fill="none">
                    <path d="M4 20 Q 60 2 116 20" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 3"/>
                    <path d="M56 7 L64 11 L56 15 L58 11 Z" fill="currentColor"/>
                  </svg>
                </div>
                <div class="lt-tk-code">
                  <strong>${escapeHtml(cCode)}</strong>
                  <span>(${escapeHtml(monthDay())})</span>
                </div>
              </div>

              <div class="lt-tk-from-row">
                <span class="lt-tk-mail-ic"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></span>
                <div class="lt-tk-from-main">
                  <div class="lt-tk-from-top">
                    <strong>To — ${escapeHtml(targetChar?.name || '未选收信人')}</strong>
                    <span>${escapeHtml(nowHM())}</span>
                  </div>
                  <div class="lt-tk-from-sub">请在上方信箱右上角下拉面板切换收信人</div>
                </div>
              </div>

              <textarea id="ltComposePageInp" class="lt-tk-compose-area" placeholder="写下想寄给 ${escapeAttr(targetChar?.name || '对方')} 的话…"></textarea>

              <div class="lt-tk-dash-sep"></div>
              <div class="lt-tk-barcode">${buildLetterBarcodeSvg()}</div>
            </div>
          </div>

          <div class="lt-tk-foot">
            <div class="lt-tk-foot-pill">
              <button type="button" class="lt-tk-foot-btn" id="ltComposeFootBack" title="返回信箱">
                <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <span style="font-size:11.5px;font-weight:600;color:#4a4e57;padding:0 6px;">收信：${escapeHtml(targetChar?.name || '未选')}</span>
            </div>
            <button type="button" class="lt-tk-sq-act" id="ltComposeSendSq" title="寄出信件">
              <svg viewBox="0 0 24 24"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>
            </button>
          </div>
        </div>
      `;
      const goBackList = () => { letterViewMode = 'list'; renderLettersSubView(); };
      const doSend = () => {
        if (!targetChar) return toast('请先在档案中创建角色');
        const txt = $('#ltComposePageInp')?.value.trim();
        if (!txt) return toast('请写点内容再寄出');
        if (typeof A.clearInputDraftByIds === 'function') A.clearInputDraftByIds(['ltComposePageInp']);
        letterViewMode = 'list';
        dispatchLetter(targetChar, txt);
      };
      $('#ltComposeBackBtn').onclick = goBackList;
      $('#ltComposeFootBack').onclick = goBackList;
      $('#ltComposeClearBtn').onclick = () => { if ($('#ltComposePageInp')) $('#ltComposePageInp').value = ''; };
      $('#ltComposeSendSq').onclick = doSend;
      syncTicketCardShape($('.lt-ticket-card', svBody));
      return;
    }

    if (letterViewMode === 'detail' && letterOpenId) {
      const idx = allLetters.findIndex((x) => x.id === letterOpenId);
      const letter = idx >= 0 ? allLetters[idx] : null;
      if (!letter) {
        letterViewMode = 'list';
      } else {
        const isRecv = letter.type === 'received';
        const peerChar = A.getChar(isRecv ? letter.fromId : letter.toId) || ch;
        const peerName = isRecv ? (letter.fromName || letter.from || peerChar?.name || '对方') : (letter.toName || letter.to || peerChar?.name || '对方');
        const metaParts = parseLetterMetaParts(letter);
        const fromCode = makeLetterCode(isRecv ? peerName : u?.name, isRecv ? 'FR' : 'ME');
        const toCode = makeLetterCode(isRecv ? u?.name : peerName, isRecv ? 'ME' : 'TO');
        const bodyText = A.applyMacros(letter.content || '', peerChar);
        const nearby = allLetters.filter((x) => x.id !== letter.id).slice(0, 2);
        const cardIndexStr = `${idx + 1}/${Math.max(1, allLetters.length)}`;

        svBody.innerHTML = `
          <div class="lt-ticket-page">
            <header class="lt-tk-top">
              <button type="button" class="lt-tk-close" id="ltDetailBackBtn" aria-label="返回">×</button>
              <div class="lt-tk-peer">
                <div class="lt-tk-peer-av">${A.avatarHtml(peerChar || { name: peerName })}</div>
                <div class="lt-tk-peer-txt">
                  <strong>${escapeHtml(peerName)}</strong>
                  <span>${escapeHtml(isRecv ? '收到的来信' : '寄出的信件')}</span>
                </div>
              </div>
              <span class="lt-tk-pager">${escapeHtml(cardIndexStr)}</span>
              <span style="width:32px;flex:none;"></span>
            </header>

            <div class="lt-tk-scroll">
              <div class="lt-ticket-card is-entering">
                <div class="lt-tk-route">
                  <div class="lt-tk-code">
                    <strong>${escapeHtml(fromCode)}</strong>
                    <span>(${escapeHtml(metaParts.hm || letter.date || '--:--')})</span>
                  </div>
                  <div class="lt-tk-arc">
                    <svg viewBox="0 0 120 26" fill="none">
                      <path d="M4 20 Q 60 2 116 20" stroke="currentColor" stroke-width="1.3" stroke-dasharray="3 3"/>
                      <path d="M56 7 L64 11 L56 15 L58 11 Z" fill="currentColor"/>
                    </svg>
                  </div>
                  <div class="lt-tk-code">
                    <strong>${escapeHtml(toCode)}</strong>
                    <span>(${escapeHtml(`${metaParts.dayNum} ${metaParts.monAbbr}`)})</span>
                  </div>
                </div>

                <div class="lt-tk-from-row">
                  <span class="lt-tk-mail-ic"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></span>
                  <div class="lt-tk-from-main">
                    <div class="lt-tk-from-top">
                      <strong>${isRecv ? `From — ${escapeHtml(peerName)}` : `To — ${escapeHtml(peerName)}`}</strong>
                      <span>${escapeHtml(metaParts.hm || letter.date || '')}</span>
                    </div>
                    <div class="lt-tk-from-sub">${escapeHtml(letter.date || `${metaParts.dayNum} ${metaParts.monAbbr}`)} · ${isRecv ? '已收到回信' : '已寄出'}</div>
                  </div>
                </div>

                <div class="lt-tk-quote-grid">
                  <div class="lt-tk-quote-body">
                    <div class="lt-tk-quote-kicker">${isRecv ? 'RECEIVED' : 'SENT'} LETTER · ${String(idx + 1).padStart(3, '0')}</div>
                    <div class="lt-tk-quote-text">${escapeHtml(bodyText)}</div>
                  </div>
                  <div class="lt-tk-quote-art">${A.avatarHtml(peerChar || { name: peerName })}</div>
                </div>

                ${nearby.length ? `
                  <div class="lt-tk-meta-rows">
                    ${nearby.map((nb) => {
                      const nbRecv = nb.type === 'received';
                      const nbPeer = A.getChar(nbRecv ? nb.fromId : nb.toId) || peerChar;
                      const nbTitle = nbRecv ? (nb.fromName || nb.from || nbPeer?.name || '来信') : (nb.toName || nb.to || nbPeer?.name || '寄信');
                      const nbSnip = A.applyMacros(nb.content || '', nbPeer).replace(/\s+/g, ' ').trim();
                      return `
                        <button type="button" class="lt-tk-meta-row" data-ltjump="${escapeAttr(nb.id)}">
                          <span class="lt-tk-dot-sq"></span>
                          <div class="lt-tk-meta-txt">
                            <strong>${escapeHtml(nbTitle)}</strong>
                            <span>${escapeHtml(nbSnip)}</span>
                          </div>
                          <span class="lt-tk-tag-pill">${nbRecv ? 'RECV' : 'SENT'}</span>
                        </button>
                      `;
                    }).join('')}
                  </div>
                ` : ''}

                <div class="lt-tk-mid-head">
                  <strong>往来记录 (${allLetters.length})</strong>
                  <span>${escapeHtml(letter.date || '')} ${escapeHtml(metaParts.hm || '')}</span>
                </div>
                <div class="lt-tk-mid-sub">${isRecv ? `来自 ${escapeHtml(peerName)} 的回信` : `寄往 ${escapeHtml(peerName)}`}</div>

                <div class="lt-tk-glass-card">
                  <div class="lt-tk-glass-avs">
                    <div class="lt-tk-glass-main-av">${A.avatarHtml(peerChar || { name: peerName })}</div>
                    <div class="lt-av-stack">
                      <span class="lt-av-stack-item">${A.avatarHtml(u)}</span>
                      <span class="lt-av-stack-item">${A.avatarHtml(peerChar || { name: peerName })}</span>
                    </div>
                  </div>
                  <div class="lt-tk-glass-info">
                    <span class="lt-tk-glass-pill">${isRecv ? 'Reply' : 'Delivered'}</span>
                    <div class="lt-tk-glass-note">${escapeHtml(peerChar?.role || '纸短情长 · 留存这一刻的回声')}</div>
                  </div>
                </div>

                <div class="lt-tk-dash-sep"></div>
                <div class="lt-tk-barcode">${buildLetterBarcodeSvg()}</div>
              </div>
            </div>

            <div class="lt-tk-foot">
              <div class="lt-tk-foot-pill">
                <button type="button" class="lt-tk-foot-btn" id="ltDetailPrevBtn" title="上一封">
                  <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
                <button type="button" class="lt-tk-foot-btn" id="ltDetailCopyBtn" title="复制全文">
                  <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <button type="button" class="lt-tk-foot-btn" id="ltDetailNextBtn" title="下一封">
                  <svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
                </button>
                <button type="button" class="lt-tk-foot-btn danger" id="ltDetailDelBtn" title="删除信件">
                  ${ICONS.trash}
                </button>
              </div>
              <button type="button" class="lt-tk-sq-act" id="ltDetailReplySqBtn" title="${isRecv ? '回一封信' : '再写一封'}">
                <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
              </button>
            </div>
          </div>
        `;

        $('#ltDetailBackBtn').onclick = () => { letterViewMode = 'list'; letterOpenId = ''; renderLettersSubView(); };
        $('#ltDetailReplySqBtn').onclick = () => {
          if (peerChar?.id) {
            A.state.letterToId = peerChar.id;
            A.saveState();
          }
          letterViewMode = 'compose';
          renderLettersSubView();
        };
        $('#ltDetailCopyBtn').onclick = () => {
          navigator.clipboard?.writeText(bodyText).catch(() => {});
          toast('已复制信件内容');
        };
        $('#ltDetailPrevBtn').onclick = () => {
          if (idx > 0) { letterOpenId = allLetters[idx - 1].id; renderLettersSubView(); }
          else toast('已经是最新一封了');
        };
        $('#ltDetailNextBtn').onclick = () => {
          if (idx < allLetters.length - 1) { letterOpenId = allLetters[idx + 1].id; renderLettersSubView(); }
          else toast('已经是最后一封了');
        };
        $('#ltDetailDelBtn').onclick = () => {
          askConfirm('确定要删除这封信吗？', () => {
            A.state.letters = (A.state.letters || []).filter((x) => x.id !== letter.id);
            A.saveState();
            A.syncAllUI();
            letterViewMode = 'list';
            letterOpenId = '';
            renderLettersSubView();
          }, '删除');
        };
        $$('[data-ltjump]', svBody).forEach((btn) => {
          btn.onclick = () => {
            letterOpenId = btn.dataset.ltjump;
            renderLettersSubView();
          };
        });
        syncTicketCardShape($('.lt-ticket-card', svBody));
        return;
      }
    }

    const scopedLetters = letterFilterMode === 'peer' && ch
      ? allLetters.filter((l) => l.fromId === ch.id || l.toId === ch.id || l.fromName === ch.name || l.toName === ch.name || l.from === ch.name || l.to === ch.name)
      : allLetters;
    const allSent = scopedLetters.filter((l) => l.type !== 'received');
    const allRecv = scopedLetters.filter((l) => l.type === 'received');
    const sentList = letterTabKind === 'recv' ? [] : (letterTabKind === 'sent' ? allSent : allSent.slice(0, 2));
    const recvList = letterTabKind === 'sent' ? [] : allRecv;
    const stackPeers = chars.slice(0, 3);

    svBody.innerHTML = `
      <div class="lt-page-shell">
        <header class="lt-head-bar">
          <div class="lt-head-left">
            <button type="button" class="lt-back-btn" id="ltBackBtn" aria-label="返回">
              <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="lt-title-mark">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3l8 6-8 6-8-6 8-6z"/><path d="M4 14l8 6 8-6"/></svg>
              <span>Note</span>
            </div>
          </div>
          <div class="lt-head-right">
            <button type="button" class="lt-peer-drop-trigger ${letterDropOpen ? 'open' : ''}" id="ltPickPeerBtn" title="选择收信人" aria-label="选择收信人">
              ${stackPeers.length ? `
                <div class="lt-av-stack">
                  ${stackPeers.map((c) => `<span class="lt-av-stack-item">${A.avatarHtml(c)}</span>`).join('')}
                </div>
              ` : ''}
              <span class="lt-head-chev">
                <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>
              </span>
            </button>
            <button type="button" class="lt-clip-btn" id="ltComposeBtn" title="写新信" aria-label="写新信">
              <svg viewBox="0 0 24 24"><path d="M21.44 11.05l-8.49 8.49a5.5 5.5 0 0 1-7.78-7.78l8.49-8.49a3.5 3.5 0 0 1 4.95 4.95l-8.5 8.49a1.5 1.5 0 0 1-2.12-2.12l7.78-7.78"/></svg>
            </button>
            <div class="lt-peer-dropdown" id="ltPeerDropdown" ${letterDropOpen ? '' : 'hidden'}>
              <div class="lt-peer-drop-hd">选择收信人</div>
              ${chars.length ? chars.map((c) => `
                <button type="button" class="lt-peer-drop-item ${ch && ch.id === c.id ? 'active' : ''}" data-ltdrop="${escapeAttr(c.id)}">
                  <span class="lt-peer-drop-av">${A.avatarHtml(c)}</span>
                  <span class="lt-peer-drop-meta">
                    <div class="lt-peer-drop-name">${escapeHtml(c.name)}</div>
                    <div class="lt-peer-drop-role">${escapeHtml(c.role || '角色')}</div>
                  </span>
                  ${ch && ch.id === c.id ? '<span>✓</span>' : ''}
                </button>
              `).join('') : '<div class="lt-empty-mini">请先创建角色</div>'}
            </div>
          </div>
        </header>

        <div class="lt-film-stage">
          <aside class="lt-film-rail" aria-hidden="true">
            <span class="lt-rail-code">2131-NC10</span>
            <span class="lt-rail-dots"><i></i><i></i><i></i></span>
            <span class="lt-rail-tri"></span>
            <span class="lt-rail-code">SLXE FILM</span>
            <span class="lt-rail-tri"></span>
            <span style="font-weight:700;">2</span>
          </aside>

          <div class="lt-paper-col">
            <div class="lt-paper-top">
              <div class="lt-paper-top-l">
                <div class="lt-paper-av">${A.avatarHtml(u)}</div>
                <span class="lt-paper-count-chip">收信：${escapeHtml(ch?.name || '未选')}</span>
              </div>
              <button type="button" class="lt-paper-menu-pill" id="ltToggleScopeBtn" title="切换显示全部或当前对象">
                <span>${letterFilterMode === 'peer' && ch ? escapeHtml(ch.name) : '全部'}</span>
                <span>···</span>
              </button>
            </div>

            ${letterTabKind !== 'recv' ? `
              <div class="lt-sec-head">
                <div class="lt-sec-title">已寄出</div>
                <div class="lt-sec-sub">${letterTabKind === 'sent' ? `全部寄出 (${allSent.length})` : '最近寄出的 2 封信件'}</div>
              </div>

              <div class="lt-sent-list">
                ${sentList.length ? sentList.map((l) => {
                  const toC = A.getChar(l.toId) || ch;
                  const toLabel = l.toName || l.to || toC?.name || '对方';
                  const bodyTxt = A.applyMacros(l.content || '', toC).replace(/\s+/g, ' ').trim();
                  const firstLine = bodyTxt.slice(0, 26) + (bodyTxt.length > 26 ? '…' : '');
                  const meta = parseLetterMetaParts(l);
                  return `
                    <button type="button" class="lt-sent-row" data-lopen="${escapeAttr(l.id)}">
                      <div class="lt-sent-av">${A.avatarHtml(toC || { name: toLabel })}</div>
                      <div class="lt-sent-main">
                        <div class="lt-sent-top">
                          <strong>${escapeHtml(toLabel)}</strong>
                          <span>${escapeHtml(meta.hm || l.date || '')}</span>
                        </div>
                        <div class="lt-sent-to-line">
                          <span class="lt-to-tag">To</span>
                          <span>${escapeHtml(firstLine || '寄出一封信')}</span>
                        </div>
                        <div class="lt-sent-prev">${escapeHtml(bodyTxt)}</div>
                      </div>
                    </button>
                  `;
                }).join('') : '<div class="lt-empty-mini">还没有寄出信件，点右上角回形针写信</div>'}
              </div>
            ` : ''}

            ${letterTabKind !== 'sent' ? `
              <div class="lt-recv-scroll" style="${letterTabKind === 'recv' ? 'max-height:none;' : ''}">
                ${recvList.length ? recvList.map((l) => {
                  const fromC = A.getChar(l.fromId) || ch;
                  const fromLabel = l.fromName || l.from || fromC?.name || '来信';
                  const bodyTxt = A.applyMacros(l.content || '', fromC).replace(/\s+/g, ' ').trim();
                  const meta = parseLetterMetaParts(l);
                  return `
                    <button type="button" class="lt-recv-row" data-lopen="${escapeAttr(l.id)}">
                      <div class="lt-recv-thumb">${A.avatarHtml(fromC || { name: fromLabel })}</div>
                      <div class="lt-recv-mid">
                        <div class="lt-recv-title">${escapeHtml(fromLabel)}</div>
                        <div class="lt-recv-badge"><span>Send</span><i>↗</i></div>
                        <div class="lt-recv-snip">${escapeHtml(bodyTxt)}</div>
                      </div>
                      <div class="lt-recv-right">
                        <span class="lt-recv-time">${escapeHtml(meta.hm || l.date || '')}</span>
                        <span class="lt-recv-date"><strong>${escapeHtml(meta.dayNum)}</strong><span>${escapeHtml(meta.monAbbr)}</span></span>
                      </div>
                    </button>
                  `;
                }).join('') : '<div class="lt-empty-mini">暂无收到的回信，寄出信件后对方会回信给你</div>'}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="lt-bottom-float">
          <div class="lt-dock-pill">
            <button type="button" class="lt-dock-btn ${letterTabKind === 'both' ? 'active' : ''}" id="ltKindBothBtn" title="默认视图">
              <svg viewBox="0 0 24 24"><path d="M12 4C7.58 4 4 7.13 4 11c0 2.02.98 3.84 2.55 5.12L5.5 19.5l3.6-1.44c.91.29 1.89.44 2.9.44 4.42 0 8-3.13 8-7s-3.58-7.5-8-7.5z"/></svg>
            </button>
            <button type="button" class="lt-dock-btn ${letterTabKind === 'sent' ? 'active' : ''}" id="ltKindSentBtn" title="全部寄出">
              <svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/></svg>
            </button>
            <button type="button" class="lt-dock-btn ${letterTabKind === 'recv' ? 'active' : ''}" id="ltKindRecvBtn" title="全部收到">
              <svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4V4z"/></svg>
            </button>
            <button type="button" class="lt-dock-btn" id="ltScrollTopBtn" title="回到顶部">
              <svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>
            </button>
          </div>
          <div class="lt-stat-cards">
            <div class="lt-stat-sq">
              <strong>${allSent.length}</strong>
              <span>寄出</span>
            </div>
            <div class="lt-stat-sq">
              <strong>${allRecv.length}</strong>
              <span>收到</span>
            </div>
          </div>
        </div>
      </div>
    `;

    $('#ltBackBtn').onclick = () => A.closeSubView();
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    $('#ltPickPeerBtn').onclick = (e) => {
      e.stopPropagation();
      letterDropOpen = !letterDropOpen;
      renderLettersSubView();
    };
    const shell = $('.lt-page-shell', svBody);
    if (shell) {
      shell.onclick = (e) => {
        if (letterDropOpen && !e.target.closest('#ltPeerDropdown') && !e.target.closest('#ltPickPeerBtn')) {
          letterDropOpen = false;
          renderLettersSubView();
        }
      };
    }
    $$('[data-ltdrop]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        A.state.letterToId = b.dataset.ltdrop;
        letterDropOpen = false;
        A.saveState();
        A.syncAllUI();
        renderLettersSubView();
      };
    });
    $('#ltComposeBtn').onclick = () => {
      letterDropOpen = false;
      letterViewMode = 'compose';
      renderLettersSubView();
    };
    $('#ltToggleScopeBtn').onclick = () => {
      letterFilterMode = letterFilterMode === 'all' ? 'peer' : 'all';
      renderLettersSubView();
    };
    $('#ltKindBothBtn').onclick = () => { letterTabKind = 'both'; renderLettersSubView(); };
    $('#ltKindSentBtn').onclick = () => { letterTabKind = 'sent'; renderLettersSubView(); };
    $('#ltKindRecvBtn').onclick = () => { letterTabKind = 'recv'; renderLettersSubView(); };
    $('#ltScrollTopBtn').onclick = () => {
      const col = $('.lt-paper-col', svBody);
      const rs = $('.lt-recv-scroll', svBody);
      if (col) col.scrollTop = 0;
      if (rs) rs.scrollTop = 0;
    };
    $$('[data-lopen]', svBody).forEach((b) => {
      b.onclick = () => {
        letterOpenId = b.dataset.lopen;
        letterViewMode = 'detail';
        letterDropOpen = false;
        renderLettersSubView();
      };
    });
  }

  A.registerSubView('archive', renderArchiveSubView);
  A.registerSubView('lorebook', renderLoreSubView);
  A.registerSubView('sysprompt', renderSysPromptSubView);
  A.registerSubView('letters', renderLettersSubView);

  A.openArchiveWithAnimation = openArchiveWithAnimation;
  A.openLetterToPicker = openLetterToPicker;
})();
