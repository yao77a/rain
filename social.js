(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, dateISO, monthDay, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal, askConfirm } = A;

  let activeChatCharId = '';
  let activeSmsPeerId = '';
  let activeCommunityTab = 'forum';
  let drawerMode = 'main';
  let drawerStickerPackId = 'all';
  let contactSearchQ = '';
  let msActiveTab = 'persona';

  function getGroupObj(gid) {
    return (A.state.groupChats || []).find((g) => g && g.id === gid) || null;
  }

  function getActiveChatEntity() {
    if (activeChatCharId && activeChatCharId.startsWith('grp_')) {
      return getGroupObj(activeChatCharId);
    }
    return activeChatCharId ? A.getEntityById(activeChatCharId) : null;
  }

  function getPhoneContactDirectory() {
    A.ensureEntityPhones();
    return [
      ...(A.state.chars || []).map((c) => ({ id: c.id, name: c.name, role: c.role || '角色', avatar: c.avatar || '', ent: c, isNpc: false, phone: c.phoneNum })),
      ...(A.state.npcs || []).map((n) => ({ id: n.id, name: n.name, role: n.role || '朋友', avatar: n.avatar || '', ent: n, isNpc: true, phone: n.phoneNum }))
    ];
  }

  function openAddFriendByPhoneModal() {
    A.ensureEntityPhones();
    const dir = getPhoneContactDirectory();
    const notAdded = dir.filter((p) => !p.ent.isFromInsReserve && ((p.isNpc && !p.ent.addedToContacts) || (!p.isNpc && p.ent.contactDeleted) || (p.isNpc && p.ent.contactDeleted)));
    openModal(`
      <h3>添加好友</h3>
      <div class="field">
        <label>输入对方的手机号</label>
        <div style="display:flex;gap:6px;">
          <input id="addFriendPhoneInp" placeholder="输入手机号" inputmode="numeric" style="flex:1;">
          <button type="button" class="btn accent" id="addFriendLookupBtn">查找添加</button>
        </div>
      </div>
      <div id="addFriendResultBox" style="display:none;margin-top:8px;"></div>
      ${notAdded.length ? `
        <div style="padding-top:8px;border-top:1px solid var(--line);">
          <div class="muted" style="margin-bottom:6px;">待添加列表</div>
          <div style="max-height:190px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${notAdded.map((p) => `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:10px;background:var(--card-2);border:1px solid var(--line);">
                <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                  <div class="char-avatar" style="width:32px;height:32px;">${A.avatarHtml(p.ent)}</div>
                  <div style="min-width:0;">
                    <div style="font-size:12px;font-weight:700;color:var(--ink);">${escapeHtml(p.name)}</div>
                    <div class="muted" style="font-family:ui-monospace,monospace;">${escapeHtml(A.formatDisplayPhone(p.phone))}</div>
                  </div>
                </div>
                <button type="button" class="mini-btn accent" data-quickaddid="${p.id}">添加</button>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `);
    const doAddByPhone = async (rawPhone) => {
      const rawTrim = String(rawPhone || '').trim();
      const digits = A.normalizePhoneDigits(rawTrim);
      const hasMaskWildcard = !!(A.state.maskPhoneDigits && /[xX*]{4}/.test(rawTrim));
      const matchMaskedPhone = (phoneVal) => {
        const pDigits = A.normalizePhoneDigits(phoneVal);
        if (!pDigits) return false;
        if (digits && pDigits === digits) return true;
        if (hasMaskWildcard) {
          const maskedPattern = rawTrim.replace(/[\s-]/g, '').toLowerCase();
          const candidateMasked = pDigits.length >= 11 ? `${pDigits.slice(0, 3)}xxxx${pDigits.slice(7)}` : pDigits;
          if (candidateMasked === maskedPattern) return true;
        }
        return false;
      };
      if (!digits && !hasMaskWildcard) return toast('请输入手机号码');
      const hit = dir.find((p) => matchMaskedPhone(p.phone));
      if (hit) {
        if (hit.ent.charDeletedUser && !hit.ent._userReverifiedOnce) {
          hit.ent._userReverifiedOnce = true;
          hit.ent.charDeletedUser = false;
        }
        hit.ent.contactDeleted = false;
        if (hit.isNpc) hit.ent.addedToContacts = true;
        activeChatCharId = hit.id;
        A.saveState();
        closeModal();
        renderMessagesSubView();
        toast(`已添加「${hit.name}」`);
        return;
      }
      const ins = ensureInsState();
      const resvMatch = Object.values(ins.reserveCharacters || {}).find((r) => r && r.phoneNum && matchMaskedPhone(r.phoneNum))
        || Object.entries(ins.profiles || {}).filter(([k, p]) => k.startsWith('str_') && p?.phoneNum && matchMaskedPhone(p.phoneNum)).map(([k, p]) => ({ ...p, id: k }))[0];
      if (!resvMatch) {
        if (digits.length >= 7 && A.state.api?.url && A.state.api?.key) {
          const btn = $('#addFriendLookupBtn');
          const ctrl = A.toggleAiTask('add_friend_gen');
          if (!ctrl) {
            if (btn) btn.textContent = '查找添加';
            return;
          }
          if (btn) btn.textContent = '查找此人中…';
          let hintCtx = '';
          try {
            const actC = getActiveChatEntity();
            const actMsgs = actC ? getChatListFor(actC.id) : [];
            const recentChat = actMsgs.slice(-6).map((m) => `${m.role === 'user' ? '我' : '对方'}：${String(m.content || '').slice(0, 60)}`).join('；');
            hintCtx = recentChat;
          } catch (_) {}
          let newNpcObj = null;
          let wasAborted = false;
          try {
            const genPrompt = `用户刚刚通过手机号「${digits}」查找并添加一位在剧情中同意交换联系方式的新好友。${hintCtx ? `近期上下文：${hintCtx}。` : ''}请结合上下文（若无明确上下文则随机塑造一位真实立体、有生活感的角色）生成该好友的完整具体人设。严格返回 JSON 对象：{"name":"姓名","role":"身份/职业","gender":"男/女/其他","age":"如23岁","persona":"性格与说话风格(50-90字)","likes":"喜好习惯","background":"简短背景故事"}`;
            const aiRes = await A.callAI('你是角色人设生成器，严格输出合法 JSON。', [{ role: 'user', content: genPrompt }], 480, { signal: ctrl.signal, pxAnim: false });
            if (aiRes?.aborted) wasAborted = true;
            else if (aiRes?.ok && aiRes.text) {
              const jm = aiRes.text.match(/\{[\s\S]*\}/);
              if (jm) newNpcObj = JSON.parse(jm[0]);
            }
          } catch (_) {} finally {
            A.clearAiTask('add_friend_gen', ctrl);
          }
          if (btn) btn.textContent = '查找添加';
          if (wasAborted) return;
          if (!Array.isArray(A.state.npcs)) A.state.npcs = [];
          const npc = {
            id: uid('npc'),
            name: String(newNpcObj?.name || `新好友${digits.slice(-4)}`).trim(),
            avatar: '',
            world: '偶遇',
            role: String(newNpcObj?.role || '新认识的朋友').trim(),
            gender: String(newNpcObj?.gender || '').trim(),
            age: String(newNpcObj?.age || '').trim(),
            persona: String(newNpcObj?.persona || '性格自然真实，刚交换了联系方式。').trim(),
            likes: String(newNpcObj?.likes || '').trim(),
            background: String(newNpcObj?.background || '').trim(),
            phoneNum: digits,
            addedToContacts: true,
            contactDeleted: false,
            readonlyEncounter: true,
            blockedChat: false, blockedPhone: false, blockedSms: false, blockedIns: false,
            blockedByCharChat: false, blockedByCharPhone: false, blockedByCharSms: false, blockedByCharIns: false,
            charDeletedUser: false, blockReason: ''
          };
          A.state.npcs.unshift(npc);
          A.saveState();
          const resBox = $('#addFriendResultBox');
          if (resBox) {
            resBox.style.display = 'block';
            resBox.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:var(--card-2);border:1px solid var(--line);">
                <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
                  <div class="char-avatar" style="width:40px;height:40px;font-size:15px;flex:none;">${A.avatarHtml(npc)}</div>
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <span style="font-size:13.5px;font-weight:700;color:var(--ink);">${escapeHtml(npc.name)}</span>
                      <span style="font-size:10.5px;padding:1.5px 6px;border-radius:999px;background:var(--accent-soft);color:var(--accent);">${escapeHtml(npc.role || '新朋友')}</span>
                    </div>
                    <div class="muted" style="font-size:11px;margin-top:2px;font-family:ui-monospace,monospace;">${escapeHtml(A.formatDisplayPhone(npc.phoneNum))}${npc.gender || npc.age ? ' · ' + escapeHtml([npc.gender, npc.age].filter(Boolean).join(' ')) : ''}</div>
                  </div>
                </div>
                <button type="button" class="mini-btn accent" id="addFriendConfirmNewBtn" style="width:30px;height:30px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;" title="添加" aria-label="添加"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
              </div>
            `;
            if ($('#addFriendConfirmNewBtn')) {
              $('#addFriendConfirmNewBtn').onclick = () => {
                activeChatCharId = npc.id;
                A.saveState();
                closeModal();
                renderMessagesSubView();
                toast(`已添加「${npc.name}」`);
              };
            }
            return;
          }
          activeChatCharId = npc.id;
          A.saveState();
          closeModal();
          renderMessagesSubView();
          toast(`已添加「${npc.name}」`);
          return;
        }
        return toast('未找到该号码');
      }
      const btn = $('#addFriendLookupBtn');
      const rCtrl = A.toggleAiTask('add_friend_resv');
      if (!rCtrl) {
        if (btn) btn.textContent = '查找添加';
        return;
      }
      if (btn) btn.textContent = '查找此人中…';
      let fullResv = resvMatch;
      try {
        fullResv = (await ensureInsStrangerReserve(resvMatch.id, 'add_friend', rCtrl.signal)) || resvMatch;
      } finally {
        A.clearAiTask('add_friend_resv', rCtrl);
      }
      if (btn) btn.textContent = '查找添加';
      if (rCtrl.signal.aborted) return;
      if (!Array.isArray(A.state.npcs)) A.state.npcs = [];
      let npc = fullResv.linkedNpcId ? A.state.npcs.find((n) => n.id === fullResv.linkedNpcId) : null;
      if (!npc) npc = A.state.npcs.find((n) => A.normalizePhoneDigits(n.phoneNum) === digits);
      if (!npc) {
        npc = {
          id: uid('npc'),
          name: fullResv.name || '新好友',
          avatar: fullResv.avatar || '',
          world: '偶遇',
          role: fullResv.role || '网友',
          gender: fullResv.gender || '',
          age: fullResv.age || '',
          persona: fullResv.persona || '',
          likes: fullResv.likes || '',
          background: fullResv.background || '',
          phoneNum: fullResv.phoneNum || digits,
          addedToContacts: true,
          contactDeleted: false,
          isFromInsReserve: false,
          reserveId: fullResv.id,
          blockedChat: false, blockedPhone: false, blockedSms: false, blockedIns: false,
          blockedByCharChat: false, blockedByCharPhone: false, blockedByCharSms: false, blockedByCharIns: false,
          charDeletedUser: false, blockReason: ''
        };
        A.state.npcs.unshift(npc);
      } else {
        npc.addedToContacts = true;
        npc.contactDeleted = false;
        npc.isFromInsReserve = false;
        if (!npc.world || npc.world === 'INS 结识' || npc.world === '剧情结识') npc.world = '偶遇';
        npc.reserveId = fullResv.id;
        if (!npc.likes && fullResv.likes) npc.likes = fullResv.likes;
        if (!npc.background && fullResv.background) npc.background = fullResv.background;
        if (!npc.gender && fullResv.gender) npc.gender = fullResv.gender;
        if (!npc.age && fullResv.age) npc.age = fullResv.age;
        if (!npc.role && fullResv.role) npc.role = fullResv.role;
        if (!npc.persona && fullResv.persona) npc.persona = fullResv.persona;
      }
      fullResv.linkedNpcId = npc.id;
      const cs = getChatSettingsFor(npc.id);
      const insDmHist = (ins.dms[fullResv.id] || []).slice(-6).map((x) => `${x.role === 'user' ? '我' : npc.name}：${x.text}`).join('；');
      if (insDmHist && !cs.summary) {
        cs.summary = `[INS 结识前情] 在 INS 上通过「${fullResv.handle || fullResv.name}」私聊相识：${insDmHist}`;
      }
      activeChatCharId = npc.id;
      A.saveState();
      closeModal();
      renderMessagesSubView();
      toast(`已添加「${npc.name}」`);
    };
    $$('[data-quickaddid]', $('#ovoModalBody')).forEach((b) => {
      b.onclick = () => {
        const target = notAdded.find((x) => x.id === b.dataset.quickaddid);
        if (target) doAddByPhone(target.phone);
      };
    });
    $('#addFriendLookupBtn').onclick = () => doAddByPhone($('#addFriendPhoneInp').value);
    $('#addFriendPhoneInp').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); doAddByPhone($('#addFriendPhoneInp').value); } };
  }

  function openCreateGroupModal(editGroupId = null) {
    const existing = editGroupId ? getGroupObj(editGroupId) : null;
    const chars = A.state.chars || [];
    const picked = new Set(existing ? (existing.memberIds || []) : (chars.length ? [chars[0].id] : []));
    const pickedNpcIds = new Set(existing ? (existing.npcs || []).map((n) => n.id) : []);
    let tempGroupAvatar = existing?.groupAvatar || '';
    let tempGroupName = existing?.groupName || '';
    const extraInlineNpcs = (existing?.npcs || []).filter((n) => !(A.state.npcs || []).some((g) => g.id === n.id));
    const worldLabel = (n) => (typeof A.getNpcWorldLabel === 'function' ? A.getNpcWorldLabel(n) : (n.world || '默认世界'));

    const drawGroupModal = () => {
      const allNpcs = [...(A.state.npcs || []), ...extraInlineNpcs];
      openModal(`
        <h3>${existing ? '群聊设置与成员' : '发起群聊'}</h3>
        <div class="avatar-edit-row">
          <div class="avatar-preview" id="grpAvPreview">${A.avatarHtml({ name: tempGroupName || '群', avatar: tempGroupAvatar })}</div>
          <div class="avatar-actions">
            <input id="grpAvUrlInp" placeholder="群头像 URL（选填）" value="${escapeAttr(tempGroupAvatar && !tempGroupAvatar.startsWith('data:') ? tempGroupAvatar : '')}">
            <div class="btn-row">
              <button class="btn" id="grpAvUploadBtn" type="button">换群头像</button>
              <button class="btn" id="grpAvClearBtn" type="button">默认</button>
            </div>
            <input type="file" id="grpAvFileInp" accept="image/*" hidden>
          </div>
        </div>
        <div class="field"><label>群聊名称</label><input id="grpNameInp" placeholder="例如：深夜茶话会 / 街角互助群" value="${escapeAttr(tempGroupName)}"></div>
        <div class="field">
          <label>选择角色（Char）</label>
          <div id="grpMemberList">
            ${chars.length ? chars.map((c) => `
              <div class="picker-item" data-cid="${c.id}">
                <div class="char-avatar">${A.avatarHtml(c)}</div>
                <div class="picker-main">
                  <div class="picker-name">${escapeHtml(c.name)}</div>
                  <div class="picker-role">${escapeHtml(c.role || '角色')}</div>
                </div>
                <span class="picker-check">${picked.has(c.id) ? '✓' : ''}</span>
              </div>
            `).join('') : '<div class="muted">暂无角色</div>'}
          </div>
        </div>
        <div class="field" style="padding-top:8px;border-top:1px solid var(--line);">
          ${(() => {
            const worldList = ['全部世界', ...new Set(allNpcs.map((n) => worldLabel(n)))];
            const curFilter = window._grpNpcWorldFilter && worldList.includes(window._grpNpcWorldFilter) ? window._grpNpcWorldFilter : '全部世界';
            const worldSelHtml = allNpcs.length
              ? `<select id="grpNpcWorldSel" style="width:auto;max-width:150px;padding:4px 8px;font-size:11px !important;border-radius:8px;">${worldList.map((w) => `<option value="${escapeAttr(w)}" ${w === curFilter ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}</select>`
              : '';
            const groupsByWorld = {};
            allNpcs.filter((n) => curFilter === '全部世界' || worldLabel(n) === curFilter).forEach((n) => {
              const wk = worldLabel(n);
              if (!groupsByWorld[wk]) groupsByWorld[wk] = [];
              groupsByWorld[wk].push(n);
            });
            const sectionsHtml = !allNpcs.length
              ? '<div class="muted">暂无可邀请的成员，可在「档案 → NPC」提前录入</div>'
              : Object.keys(groupsByWorld).map((wk) => `
                <div style="font-size:10px;font-weight:700;color:var(--accent);margin:8px 0 4px;display:flex;align-items:center;gap:6px;">
                  <span>${escapeHtml(wk)}</span>
                  <span class="muted" style="font-weight:400;">(${groupsByWorld[wk].length})</span>
                </div>
                ${groupsByWorld[wk].map((n) => `
                  <div class="picker-item" data-nid="${n.id}">
                    <div class="char-avatar">${A.avatarHtml(n)}</div>
                    <div class="picker-main">
                      <div class="picker-name">${escapeHtml(n.name)} <span class="ff-tag">${escapeHtml(wk)}</span></div>
                      <div class="picker-role">${escapeHtml(n.role || '好友')}</div>
                    </div>
                    <span class="picker-check">${pickedNpcIds.has(n.id) ? '✓' : ''}</span>
                  </div>
                `).join('')}
              `).join('');
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <label style="margin:0;">邀请他人进群（按所属世界区分）</label>
                ${worldSelHtml}
              </div>
              <div id="grpNpcPickList" style="max-height:190px;overflow-y:auto;padding-right:2px;scrollbar-width:thin;">${sectionsHtml}</div>
            `;
          })()}
        </div>
        <div class="btn-row"><button class="btn accent" id="grpCreateSaveBtn">${existing ? '保存群聊' : '创建群聊'}</button></div>
      `);
      const refreshGrpAv = () => {
        $('#grpAvPreview').innerHTML = A.avatarHtml({ name: $('#grpNameInp')?.value || tempGroupName || '群', avatar: tempGroupAvatar });
      };
      $('#grpNameInp').oninput = (e) => { tempGroupName = e.target.value; refreshGrpAv(); };
      $('#grpAvUrlInp').oninput = (e) => { tempGroupAvatar = e.target.value.trim(); refreshGrpAv(); };
      $('#grpAvUploadBtn').onclick = () => { $('#grpAvFileInp').value = ''; $('#grpAvFileInp').click(); };
      $('#grpAvFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const cropped = await A.pickSquareAvatarImage(f, 480, 0.84);
        if (!cropped) return;
        tempGroupAvatar = cropped;
        $('#grpAvUrlInp').value = '';
        refreshGrpAv();
      };
      $('#grpAvClearBtn').onclick = () => { tempGroupAvatar = ''; $('#grpAvUrlInp').value = ''; refreshGrpAv(); };

      $$('#grpMemberList .picker-item', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          const cid = el.dataset.cid;
          if (picked.has(cid)) picked.delete(cid); else picked.add(cid);
          el.querySelector('.picker-check').textContent = picked.has(cid) ? '✓' : '';
        };
      });
      if ($('#grpNpcWorldSel')) {
        $('#grpNpcWorldSel').onchange = (e) => {
          window._grpNpcWorldFilter = e.target.value;
          drawGroupModal();
        };
      }
      $$('#grpNpcPickList .picker-item', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          const nid = el.dataset.nid;
          if (pickedNpcIds.has(nid)) pickedNpcIds.delete(nid); else pickedNpcIds.add(nid);
          el.querySelector('.picker-check').textContent = pickedNpcIds.has(nid) ? '✓' : '';
        };
      });
      $('#grpCreateSaveBtn').onclick = () => {
        const avInpVal = ($('#grpAvUrlInp')?.value || '').trim();
        if (avInpVal) tempGroupAvatar = avInpVal;
        const memberIds = [...picked];
        const chosenNpcs = allNpcs.filter((n) => pickedNpcIds.has(n.id)).map((n) => JSON.parse(JSON.stringify(n)));
        if (memberIds.length + chosenNpcs.length < 2) return toast('群聊至少需要再拉 2 位成员');
        const names = [
          ...memberIds.map((id) => A.getChar(id)?.name).filter(Boolean),
          ...chosenNpcs.map((n) => n.name)
        ];
        const title = ($('#grpNameInp').value || '').trim() || names.slice(0, 3).join(' · ');
        if (!Array.isArray(A.state.groupChats)) A.state.groupChats = [];
        if (existing) {
          const oldMems = new Set([...(existing.memberIds || []), ...(existing.npcs || []).map((n) => n.id)]);
          const addedNames = [
            ...memberIds.filter((id) => !oldMems.has(id)).map((id) => A.getChar(id)?.name).filter(Boolean),
            ...chosenNpcs.filter((n) => !oldMems.has(n.id)).map((n) => n.name)
          ];
          existing.groupName = title;
          existing.groupAvatar = tempGroupAvatar;
          existing.memberIds = memberIds;
          existing.npcs = chosenNpcs;
          if (addedNames.length) {
            const actor = existing.myGroupNick || A.getCurrentUser()?.name || '我';
            getChatListFor(existing.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${actor} 邀请 ${addedNames.join('、')} 加入了群聊`, time: nowHM(), ts: Date.now() });
          }
          existing.updatedAt = Date.now();
          A.saveState();
          closeModal();
          renderMessagesSubView();
          toast('群聊设置与成员已更新');
        } else {
          const gid = uid('grp');
          const gChat = {
            id: gid,
            isGroup: true,
            groupName: title,
            groupAvatar: tempGroupAvatar,
            groupNotice: '',
            memberIds,
            npcs: chosenNpcs,
            groupAdmins: [],
            mutedMembers: [],
            memberSpecialTags: {},
            showGroupLevels: false,
            levelTierNames: ['初来乍到', '活跃群友', '冒泡达人', '传说话痨'],
            updatedAt: Date.now()
          };
          A.state.groupChats.unshift(gChat);
          getChatListFor(gid).push({ id: uid('m'), role: 'system', type: 'system', content: `${names.join('、')} 加入了群聊`, time: nowHM(), ts: Date.now() });
          activeChatCharId = gid;
          A.saveState();
          closeModal();
          renderMessagesSubView();
          toast(`已创建群聊「${title}」`);
        }
      };
    };
    drawGroupModal();
  }

  function openGroupAddMemberModal(grp) {
    if (!grp) return;
    const worldLabel = (n) => (typeof A.getNpcWorldLabel === 'function' ? A.getNpcWorldLabel(n) : (n.world || '默认世界'));
    const inCharIds = new Set(grp.memberIds || []);
    const inNpcIds = new Set((grp.npcs || []).map((n) => n.id));
    const availChars = (A.state.chars || []).filter((c) => !inCharIds.has(c.id));
    const availNpcs = (A.state.npcs || []).filter((n) => !inNpcIds.has(n.id));
    const npcWorlds = ['全部世界', ...new Set(availNpcs.map((n) => worldLabel(n)))];
    if (!window._grpAddNpcWorldFilter || !npcWorlds.includes(window._grpAddNpcWorldFilter)) window._grpAddNpcWorldFilter = '全部世界';
    const curNpcFilter = window._grpAddNpcWorldFilter;
    openModal(`
      <h3>邀请新成员进群</h3>
      ${availChars.length ? `
        <div class="field"><label>选择角色</label>
          ${availChars.map((c) => `
            <div class="picker-item" data-invchar="${c.id}">
              <div class="char-avatar">${A.avatarHtml(c)}</div>
              <div class="picker-main"><div class="picker-name">${escapeHtml(c.name)}</div><div class="picker-role">${escapeHtml(c.role || '角色')}</div></div>
              <span class="mini-btn accent">+ 邀请</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
      ${availNpcs.length ? `
        <div class="field">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <label style="margin:0;">邀请他人进群（按所属世界区分）</label>
            <select id="grpAddNpcWorldSel" style="width:auto;max-width:150px;padding:4px 8px;font-size:11px !important;border-radius:8px;">
              ${npcWorlds.map((w) => `<option value="${escapeAttr(w)}" ${w === curNpcFilter ? 'selected' : ''}>${escapeHtml(w)}</option>`).join('')}
            </select>
          </div>
          <div style="max-height:200px;overflow-y:auto;padding-right:2px;scrollbar-width:thin;">
            ${(() => {
              const byW = {};
              availNpcs.filter((n) => curNpcFilter === '全部世界' || worldLabel(n) === curNpcFilter).forEach((n) => {
                const wk = worldLabel(n);
                if (!byW[wk]) byW[wk] = [];
                byW[wk].push(n);
              });
              return Object.keys(byW).map((wk) => `
                <div style="font-size:10px;font-weight:700;color:var(--accent);margin:8px 0 4px;">${escapeHtml(wk)} (${byW[wk].length})</div>
                ${byW[wk].map((n) => `
                  <div class="picker-item" data-invnpc="${n.id}">
                    <div class="char-avatar">${A.avatarHtml(n)}</div>
                    <div class="picker-main"><div class="picker-name">${escapeHtml(n.name)} <span class="ff-tag">${escapeHtml(wk)}</span></div><div class="picker-role">${escapeHtml(n.role || '')}</div></div>
                    <span class="mini-btn accent">+ 邀请</span>
                  </div>
                `).join('')}
              `).join('');
            })()}
          </div>
        </div>
      ` : ''}
      ${(!availChars.length && !availNpcs.length) ? '<div class="empty">所有角色和群友都已经在群里啦</div>' : ''}
    `);
    if ($('#grpAddNpcWorldSel')) {
      $('#grpAddNpcWorldSel').onchange = (e) => {
        window._grpAddNpcWorldFilter = e.target.value;
        openGroupAddMemberModal(grp);
      };
    }
    $$('[data-invchar]', $('#ovoModalBody')).forEach((el) => {
      el.onclick = () => {
        const c = A.getChar(el.dataset.invchar);
        if (!c) return;
        if (!Array.isArray(grp.memberIds)) grp.memberIds = [];
        if (!grp.memberIds.includes(c.id)) grp.memberIds.push(c.id);
        const actor = grp.myGroupNick || A.getCurrentUser()?.name || '我';
        getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${actor} 邀请 ${c.name} 加入了群聊`, time: nowHM(), ts: Date.now() });
        grp.updatedAt = Date.now();
        A.saveState();
        closeModal();
        renderMsgSettingsSubView({ charId: grp.id });
        toast(`已邀请 ${c.name} 加入群聊`);
      };
    });
    $$('[data-invnpc]', $('#ovoModalBody')).forEach((el) => {
      el.onclick = () => {
        const n = (A.state.npcs || []).find((x) => x.id === el.dataset.invnpc);
        if (!n) return;
        if (!Array.isArray(grp.npcs)) grp.npcs = [];
        if (!grp.npcs.some((x) => x.id === n.id)) grp.npcs.push(JSON.parse(JSON.stringify(n)));
        const actor = grp.myGroupNick || A.getCurrentUser()?.name || '我';
        getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${actor} 邀请 ${n.name} 加入了群聊`, time: nowHM(), ts: Date.now() });
        grp.updatedAt = Date.now();
        A.saveState();
        closeModal();
        renderMsgSettingsSubView({ charId: grp.id });
        toast(`已邀请 ${n.name} 加入群聊`);
      };
    });
  }

  function getGroupMemberLevelBadgeHtml(grp, speakerKey) {
    if (!grp || !grp.isGroup) return '';
    let html = '';
    const specTag = grp.memberSpecialTags && grp.memberSpecialTags[speakerKey];
    if (specTag && String(specTag).trim()) {
      html += `<span class="grp-spec-badge">${escapeHtml(String(specTag).trim())}</span>`;
    }
    if (!grp.showGroupLevels) return html;
    const msgs = getChatListFor(grp.id);
    const cnt = msgs.filter((m) => {
      if (m.recalled || m.role === 'system') return false;
      if (speakerKey === 'user') return m.role === 'user';
      if (m.senderNpcName) return m.senderNpcName === speakerKey;
      return m.senderCharId === speakerKey;
    }).length;
    const lv = Math.max(1, Math.floor(cnt / 2) + 1);
    const tiers = Array.isArray(grp.levelTierNames) && grp.levelTierNames.length === 4 ? grp.levelTierNames : ['初来乍到', '活跃群友', '冒泡达人', '传说话痨'];
    const tierName = lv >= 64 ? tiers[3] : (lv >= 16 ? tiers[2] : (lv >= 4 ? tiers[1] : tiers[0]));
    html += `<span class="grp-lv-badge" title="Lv.${lv} ${escapeAttr(tierName)}">Lv.${lv} ${escapeHtml(tierName)}</span>`;
    return html;
  }

  function splitGroupRedPacketAmounts(totalAmount, count, kind = 'lucky') {
    const n = Math.max(1, Math.min(20, parseInt(count, 10) || 1));
    const totalCents = Math.max(n, Math.round((parseFloat(totalAmount) || 1) * 100));
    if (kind === 'fixed') {
      const each = Math.floor(totalCents / n);
      const arr = Array(n).fill(each);
      arr[0] += totalCents - each * n;
      return arr.map((c) => +(c / 100).toFixed(2));
    }
    const out = [];
    let rem = totalCents;
    for (let i = 0; i < n - 1; i++) {
      const leftCount = n - i;
      const maxCents = Math.max(1, Math.floor((rem / leftCount) * 2));
      const pick = Math.max(1, Math.min(rem - (leftCount - 1), Math.floor(Math.random() * maxCents) + 1));
      out.push(+(pick / 100).toFixed(2));
      rem -= pick;
    }
    out.push(+(rem / 100).toFixed(2));
    return out;
  }

  function simulateGroupOthersGrab(grp, msg) {
    if (!grp || !msg || !msg.isGroupRp) return;
    if (!Array.isArray(msg.grabs)) msg.grabs = [];
    if (!Array.isArray(msg.portions)) msg.portions = splitGroupRedPacketAmounts(msg.amount, msg.totalCount || 3, msg.rpKind || 'lucky');
    const charMembers = (grp.memberIds || []).map((id) => A.getChar(id)).filter(Boolean).map((c) => c.name);
    const npcMembers = (grp.npcs || []).map((n) => n.name);
    const pool = [...new Set([...charMembers, ...npcMembers])].filter((nm) => !msg.grabs.some((g) => g.name === nm));
    if (!pool.length) return;
    const maxTake = Math.min(pool.length, Math.max(0, (msg.totalCount || 1) - msg.grabs.length));
    if (maxTake <= 0) return;
    const shuffled = pool.sort(() => Math.random() - 0.5).slice(0, maxTake);
    shuffled.forEach((nm) => {
      if (msg.grabs.length >= (msg.totalCount || 1)) return;
      const amt = msg.portions[msg.grabs.length] ?? 0.01;
      msg.grabs.push({ name: nm, amount: amt, isUser: false, time: nowHM() });
    });
    if (msg.grabs.length >= (msg.totalCount || 1) && !msg._luckBroadcasted) {
      msg._luckBroadcasted = true;
      const best = [...msg.grabs].sort((a, b) => b.amount - a.amount)[0];
      if (best) {
        getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${msg.senderName || '大家'} 的红包已被抢光，${best.name} 是手气最佳（¥${Number(best.amount).toFixed(2)}）`, time: nowHM(), ts: Date.now() });
      }
    }
  }

  function openGroupRedPacketDetailModal(grp, msg) {
    if (!grp || !msg) return;
    if (!msg.grabs) msg.grabs = [];
    const user = A.getCurrentUser();
    const totalN = msg.totalCount || 1;
    const myName = grp.myGroupNick || user?.name || '我';
    const myGrab = msg.grabs.find((g) => g.isUser);
    const isFull = msg.grabs.length >= totalN;
    if (!myGrab && !isFull) {
      const amt = msg.portions?.[msg.grabs.length] ?? 0.01;
      msg.grabs.push({ name: myName, amount: amt, isUser: true, time: nowHM() });
      const rpSender = msg.senderName || '群友';
      if (A.state.bankCards?.[0]) {
        A.state.bankCards[0].balance = Number(A.state.bankCards[0].balance || 0) + amt;
        A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
      }
      A.state.walletLogs.unshift({ id: uid('wl'), delta: amt, reason: `收到 ${grp.groupName || '群聊'} · ${rpSender} 群红包`, time: `${monthDay()} ${nowHM()}` });
      getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${myName} 领取了 ${rpSender} 的红包（¥${Number(amt).toFixed(2)}）`, time: nowHM(), ts: Date.now() });
      if (msg.role === 'assistant') simulateGroupOthersGrab(grp, msg);
      A.saveState();
      A.syncAllUI();
      if (A.currentSubView === 'messages') renderMessagesSubView();
    }
    const grabs = msg.grabs || [];
    const bestAmt = grabs.length ? Math.max(...grabs.map((g) => Number(g.amount) || 0)) : 0;
    const meAfter = grabs.find((g) => g.isUser);
    openModal(`
      <div class="rp-unbox-banner">
        <div class="rp-unbox-seal">¥</div>
        <div class="muted">${msg.rpKind === 'fixed' ? '普通红包' : '拼手气红包'} · 共 ${totalN} 个 · 总计 ¥${escapeHtml(msg.amount || '0.00')}</div>
        <div style="font-size:20px;font-weight:700;color:var(--ink);margin-top:2px;">${meAfter ? `你抢到了 ¥${Number(meAfter.amount).toFixed(2)}` : (grabs.length >= totalN ? '手慢了，红包已被抢完' : '等待领取')}</div>
        ${msg.note ? `<div class="muted">${escapeHtml(msg.note)}</div>` : ''}
      </div>
      <div style="max-height:190px;overflow-y:auto;">
        ${grabs.length ? grabs.map((g) => `
          <div class="setting-row" style="padding:7px 0;">
            <div>
              <div class="sr-label">${escapeHtml(g.name)} ${(grabs.length >= totalN && Number(g.amount) === bestAmt) ? '<span class="msg-npc-tag special">手气最佳</span>' : ''}</div>
              <div class="sr-sub">${escapeHtml(g.time || '')}</div>
            </div>
            <strong style="font-family:ui-monospace,monospace;">¥${Number(g.amount || 0).toFixed(2)}</strong>
          </div>
        `).join('') : '<div class="empty" style="padding:12px;">暂无领取记录</div>'}
      </div>
    `);
  }

  function getChatListFor(charId) {
    if (!A.state.chats || typeof A.state.chats !== 'object') A.state.chats = {};
    if (!Array.isArray(A.state.chats[charId])) A.state.chats[charId] = [];
    return A.state.chats[charId];
  }

  function getChatSettingsFor(charId) {
    if (!A.state.chatSettings || typeof A.state.chatSettings !== 'object') A.state.chatSettings = {};
    if (!A.state.chatSettings[charId]) {
      A.state.chatSettings[charId] = {
        remark: '',
        onlinePersona: '',
        longMemory: false,
        ctxLimit: 26,
        summary: '',
        mountedBookIds: [],
        autoMsg: false,
        shareStickers: true,
        chatBgUrl: '',
        chatCss: '',
        pinned: false,
        muted: false,
        patText: '拍了拍对方'
      };
    }
    return A.state.chatSettings[charId];
  }

  function openStickerEditModal(s, onDone) {
    if (!s) return;
    openModal(`
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
        <button type="button" class="mini-btn" id="editStickerCancelBtn" style="border:none;background:transparent;color:var(--ink-2);padding:4px 6px;">キャンセル</button>
        <span style="font-size:14px;font-weight:600;color:var(--ink);">スタンプ編集</span>
        <button type="button" class="mini-btn" id="editStickerDescSave" style="border:none;background:transparent;color:var(--accent);font-weight:600;padding:4px 6px;">保存</button>
      </div>
      <div style="display:flex;justify-content:center;margin-bottom:16px;">
        <div style="width:92px;height:92px;border-radius:16px;background:var(--card-2);border:1px solid var(--line);display:grid;place-items:center;overflow:hidden;padding:6px;font-size:24px;">
          ${s.image ? `<img src="${escapeAttr(s.image)}" alt="" style="width:100%;height:100%;object-fit:contain;">` : escapeHtml((s.desc || '✦').slice(0, 2))}
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">名前</span>
          <input id="editStickerDescInp" value="${escapeAttr(s.desc || s.name || '')}" placeholder="例：しょんぼり" style="width:52%;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">見た目</span>
          <input id="editStickerSurfaceInp" value="${escapeAttr(s.surface || s.look || '')}" placeholder="例：目をこする白い子犬" style="flex:1;min-width:0;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
        </div>
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">気持ち</span>
          <input id="editStickerMoodInp" value="${escapeAttr(s.moodTags || s.mood || '')}" placeholder="例：甘え、慰めて" style="width:74%;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
        </div>
      </div>
      <div style="display:flex;justify-content:center;">
        <button type="button" class="bare-del-btn" id="editStickerDelBtn" title="削除" aria-label="削除" style="opacity:.7;">${ICONS.trash}</button>
      </div>
    `, true);
    $('#editStickerCancelBtn').onclick = closeModal;
    $('#editStickerDescSave').onclick = () => {
      s.desc = $('#editStickerDescInp').value.trim() || '表情包';
      s.surface = $('#editStickerSurfaceInp').value.trim();
      s.moodTags = $('#editStickerMoodInp').value.trim();
      A.saveState();
      closeModal();
      if (typeof onDone === 'function') onDone();
      toast('已保存');
    };
    $('#editStickerDelBtn').onclick = () => {
      A.state.stickers = (A.state.stickers || []).filter((x) => x.id !== s.id);
      A.saveState();
      closeModal();
      if (typeof onDone === 'function') onDone();
      toast('已删除');
    };
  }

  function openStickerCaptureModal(onDone) {
    let capturedImgs = [];
    const drawCap = () => {
      openModal(`
        <h3>表情包链接库 · 网页捕获</h3>
        <div class="field">
          <label>输入图片链接或直链（支持换行批量贴入多个 URL）</label>
          <textarea id="stkCapUrlInp" rows="3" placeholder="https://... (.png / .jpg / .gif)"></textarea>
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button type="button" class="btn accent" id="stkCapFetchBtn">解析图片到本页</button>
        </div>
        <div id="stkCapListWrap">
          ${capturedImgs.length ? `
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="muted">已捕获 ${capturedImgs.length} 张 · 点击选中</span>
              <button type="button" class="mini-btn" id="stkCapPickAllBtn">全选</button>
            </div>
            <div class="sticker-storage-grid" style="max-height:220px;">
              ${capturedImgs.map((it, idx) => `
                <div class="sticker-store-card" data-capidx="${idx}" style="${it.picked ? 'border-color:var(--accent);background:var(--accent-soft);' : ''}">
                  <div class="ss-img"><img src="${escapeAttr(it.url)}" alt=""></div>
                  <input type="text" class="stk-cap-desc" data-capdesc="${idx}" value="${escapeAttr(it.desc || '')}" placeholder="含义…" style="width:100%;margin-top:4px;border:1px solid var(--line);border-radius:6px;padding:2px 4px;font-size:10px;text-align:center;">
                </div>
              `).join('')}
            </div>
            <div style="display:flex;justify-content:flex-end;margin-top:10px;">
              <button type="button" class="mini-btn accent" id="stkCapSaveBtn">存入已勾选 (${capturedImgs.filter((x) => x.picked).length})</button>
            </div>
          ` : '<div class="empty" style="padding:12px;">贴入图片直链后点「解析图片到本页」</div>'}
        </div>
      `);
      $('#stkCapFetchBtn').onclick = () => {
        const raw = ($('#stkCapUrlInp')?.value || '').trim();
        if (!raw) return toast('请先输入链接');
        const lines = raw.split(/[\r\n\s]+/).map((s) => s.trim()).filter((u) => /^https?:\/\//i.test(u));
        if (!lines.length) return toast('未识别到 http/https 图片链接');
        capturedImgs = lines.map((url) => ({ url, desc: '', picked: true }));
        drawCap();
      };
      if ($('#stkCapPickAllBtn')) {
        $('#stkCapPickAllBtn').onclick = () => {
          capturedImgs.forEach((x) => { x.picked = true; });
          drawCap();
        };
      }
      $$('[data-capdesc]', $('#ovoModalBody')).forEach((inp) => {
        inp.onclick = (e) => e.stopPropagation();
        inp.oninput = (e) => {
          const idx = Number(e.target.dataset.capdesc);
          if (capturedImgs[idx]) capturedImgs[idx].desc = e.target.value;
        };
      });
      $$('[data-capidx]', $('#ovoModalBody')).forEach((card) => {
        card.onclick = (e) => {
          if (e.target.tagName === 'INPUT') return;
          const idx = Number(card.dataset.capidx);
          if (capturedImgs[idx]) {
            capturedImgs[idx].picked = !capturedImgs[idx].picked;
            drawCap();
          }
        };
      });
      if ($('#stkCapSaveBtn')) {
        $('#stkCapSaveBtn').onclick = () => {
          const chosen = capturedImgs.filter((x) => x.picked);
          if (!chosen.length) return toast('请至少勾选一张');
          const packs = Array.isArray(A.state.stickerPacks) && A.state.stickerPacks.length ? A.state.stickerPacks : [{ id: 'stk_pack_default' }];
          const targetPackId = drawerStickerPackId && drawerStickerPackId !== 'all' ? drawerStickerPackId : packs[0].id;
          chosen.forEach((it) => {
            A.state.stickers.unshift({ id: uid('stk'), packId: targetPackId, image: it.url, desc: it.desc.trim() || '表情包', surface: '', moodTags: '' });
          });
          A.saveState();
          closeModal();
          if (typeof onDone === 'function') onDone();
          toast(`已存入 ${chosen.length} 张表情包`);
        };
      }
    };
    drawCap();
  }

  function renderStickerDrawer(box, ch, editState) {
    if (!Array.isArray(A.state.stickers)) A.state.stickers = [];
    if (!Array.isArray(A.state.stickerPacks) || !A.state.stickerPacks.length) {
      A.state.stickerPacks = [{ id: 'stk_pack_default', name: '默认表情集', desc: '常用与默认收录' }];
    }
    const packs = A.state.stickerPacks;
    const defaultPackId = packs[0].id;
    const allStickers = A.state.stickers;
    allStickers.forEach((s) => { if (s && !s.packId) s.packId = defaultPackId; });
    if (drawerStickerPackId !== 'all' && !packs.some((p) => p.id === drawerStickerPackId)) {
      drawerStickerPackId = 'all';
    }
    const stickers = drawerStickerPackId === 'all'
      ? allStickers
      : allStickers.filter((s) => (s.packId || defaultPackId) === drawerStickerPackId);
    const editMode = !!(editState && editState.on);
    const redraw = (nextOn) => renderStickerDrawer(box, ch, { on: nextOn });

    box.innerHTML = `
      <div class="sticker-panel-head">
        <div class="sticker-head-left">
          <h3>表情包</h3>
          <select id="drawerStickerPackSel" class="sticker-pack-select" aria-label="选择表情包集">
            <option value="all" ${drawerStickerPackId === 'all' ? 'selected' : ''}>全部表情 (${allStickers.length})</option>
            ${packs.map((p) => {
              const cnt = allStickers.filter((s) => (s.packId || defaultPackId) === p.id).length;
              return `<option value="${escapeAttr(p.id)}" ${drawerStickerPackId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (${cnt})</option>`;
            }).join('')}
          </select>
        </div>
        <div class="sticker-head-acts">
          <button type="button" class="bare-icon-act" id="drawerAddSticker" title="添加表情包" aria-label="添加表情包">${ICONS.plus}</button>
          <button type="button" class="bare-icon-act" id="drawerCaptureSticker" title="网页捕获" aria-label="网页捕获">
            <svg viewBox="0 0 24 24"><path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button type="button" class="bare-icon-act" id="drawerSelectStickerBtn" title="${editMode ? '完成编辑' : '编辑表情包'}" style="color:${editMode ? 'var(--accent)' : 'var(--ink-2)'};">
            <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
          </button>
        </div>
      </div>
      <input type="file" id="stickerFileInput" accept="image/*" hidden>
      <div class="sticker-storage-grid" id="stickerStorageGrid">
        ${stickers.length ? stickers.map((s) => `
          <div class="sticker-store-card" data-id="${s.id}" title="${escapeAttr([s.desc || s.name, s.surface, s.moodTags].filter(Boolean).join(' · '))}" style="${editMode ? 'border-color:var(--accent);border-style:dashed;' : ''}">
            <div class="ss-img">${s.image ? `<img src="${escapeAttr(s.image)}" alt="">` : escapeHtml((s.desc || s.name || '✦').slice(0, 4))}</div>
          </div>
        `).join('') : '<div class="empty" style="grid-column:1/-1;">暂无表情包，点右上角「+」上传</div>'}
      </div>
    `;

    $('#drawerStickerPackSel').onchange = (e) => {
      drawerStickerPackId = e.target.value || 'all';
      redraw(editMode);
    };
    $('#drawerCaptureSticker').onclick = () => openStickerCaptureModal(() => { drawerMode = 'stickers'; renderChatDrawer(ch); });
    $('#drawerSelectStickerBtn').onclick = () => redraw(!editMode);
    $('#drawerAddSticker').onclick = () => $('#stickerFileInput').click();
    $('#stickerFileInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const img = await A.readAndCompressImage(f, 520, 0.84, true);
      if (!img) return;
      const targetPackId = drawerStickerPackId !== 'all' ? drawerStickerPackId : defaultPackId;
      openModal(`
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;">
          <button type="button" class="mini-btn" id="newStickerCancel" style="border:none;background:transparent;color:var(--ink-2);padding:4px 6px;">キャンセル</button>
          <span style="font-size:14px;font-weight:600;color:var(--ink);">スタンプ追加</span>
          <button type="button" class="mini-btn" id="newStickerSave" style="border:none;background:transparent;color:var(--accent);font-weight:600;padding:4px 6px;">追加</button>
        </div>
        <div style="display:flex;justify-content:center;margin-bottom:16px;">
          <div style="width:92px;height:92px;border-radius:16px;background:var(--card-2);border:1px solid var(--line);display:grid;place-items:center;overflow:hidden;padding:6px;">
            <img src="${escapeAttr(img)}" alt="" style="width:100%;height:100%;object-fit:contain;">
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:4px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">名前</span>
            <input id="newStickerDesc" placeholder="例：しょんぼり" style="width:52%;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">見た目</span>
            <input id="newStickerSurface" placeholder="例：目をこする白い子犬" style="flex:1;min-width:0;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
          </div>
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="width:46px;flex:none;font-size:12px;color:var(--ink-3);white-space:nowrap;">気持ち</span>
            <input id="newStickerMood" placeholder="例：甘え、慰めて" style="width:74%;border:1px solid var(--line);border-radius:10px;background:var(--card-2);padding:7px 10px;font-size:12.5px;color:var(--ink);outline:none;">
          </div>
        </div>
      `, true);
      $('#newStickerCancel').onclick = closeModal;
      $('#newStickerSave').onclick = () => {
        const desc = $('#newStickerDesc').value.trim() || '表情包';
        const surface = $('#newStickerSurface').value.trim();
        const moodTags = $('#newStickerMood').value.trim();
        A.state.stickers.unshift({ id: uid('stk'), packId: targetPackId, image: img, desc, surface, moodTags });
        A.saveState();
        closeModal();
        drawerMode = 'stickers';
        renderChatDrawer(ch);
      };
      e.target.value = '';
    };

    $$('#stickerStorageGrid .sticker-store-card').forEach((card) => {
      const id = card.dataset.id;
      card.onclick = (e) => {
        const s = stickers.find((x) => x.id === id);
        if (!s) return;
        if (editMode) {
          e.stopPropagation();
          openStickerEditModal(s, () => { drawerMode = 'stickers'; renderChatDrawer(ch); });
          return;
        }
        const msgs = getChatListFor(ch.id);
        msgs.push({
          id: uid('m'),
          role: 'user',
          type: 'sticker',
          stickerName: s.desc || s.name || '表情包',
          stickerImage: s.image || '',
          content: `[STICKER:${s.desc || s.name || '表情包'}]`,
          time: nowHM(),
          ts: Date.now()
        });
        A.saveState();
        closeChatDrawer();
        renderMessagesSubView();
      };
    });
  }

  function openChatDrawer(ch, mode = 'main') {
    drawerMode = mode;
    $('#drawerMask')?.classList.add('show');
    $('#chatDrawer')?.classList.add('show');
    renderChatDrawer(ch);
  }

  function closeChatDrawer() {
    $('#drawerMask')?.classList.remove('show');
    $('#chatDrawer')?.classList.remove('show');
  }

  if ($('#drawerMask')) $('#drawerMask').onclick = closeChatDrawer;

  function renderChatDrawer(ch) {
    const box = $('#drawerContent');
    if (!box) return;
    if (drawerMode === 'stickers') return renderStickerDrawer(box, ch);
    const moneyLabel = A.state.moneyMode === 'transfer' ? '转钱' : '红包';

    box.innerHTML = `
      <div class="drawer-grid">
        <button type="button" class="drawer-item" data-act="sticker" style="--di-i:0;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><path d="M5 5h14v9l-5 5H5z"/><circle cx="9.5" cy="10" r="1.2"/><path d="M8 15h5"/></svg></span>
          <span>表情包</span>
        </button>
        <button type="button" class="drawer-item" data-act="money" style="--di-i:1;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/></svg></span>
          <span>${moneyLabel}</span>
        </button>
        <button type="button" class="drawer-item" data-act="voice" style="--di-i:2;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><path d="M4 13v-1a8 8 0 0 1 16 0v1"/><rect x="3" y="12" width="4" height="6" rx="2"/><rect x="17" y="12" width="4" height="6" rx="2"/><path d="M19 18c0 2-2.5 3.5-5 3.5"/></svg></span>
          <span>语音通话</span>
        </button>
        <button type="button" class="drawer-item" data-act="media" style="--di-i:3;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.4"/><path d="M4 16l4.5-4 4 3.5 3-2.5L20 16"/></svg></span>
          <span>图片/文件</span>
        </button>
        <button type="button" class="drawer-item" data-act="giftfood" style="--di-i:4;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18v-3H3z"/><path d="M12 6v14M12 6c-1.5-2.5-4.5-2.5-4.5-.5S10 6 12 6zm0 0c1.5-2.5 4.5-2.5 4.5-.5S14 6 12 6z"/></svg></span>
          <span>外卖/送礼</span>
        </button>
        <button type="button" class="drawer-item" data-act="bar" style="--di-i:5;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><path d="M6 8h12l-1.3 10.2a2 2 0 0 1-2 1.8H9.3a2 2 0 0 1-2-1.8L6 8z"/><path d="M9 8V5h5l2-2"/><path d="M7.5 12h9"/></svg></span>
          <span>深夜水吧</span>
        </button>
        <button type="button" class="drawer-item" data-act="locshare" style="--di-i:6;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg></span>
          <span>共享位置</span>
        </button>
        <button type="button" class="drawer-item" data-act="offline" style="--di-i:7;">
          <span class="di-ic"><svg viewBox="0 0 24 24"><path d="M12 3.5l2.2 5.3L20 9l-4 3.8L17 19l-5-3-5 3 1-6.2L4 9l5.8-.7z"/></svg></span>
          <span>线下</span>
        </button>
      </div>
      <input type="file" id="drawerMediaFileInp" accept="image/*" hidden>
    `;

    let moneyTimer = null;
    $$('.drawer-item', box).forEach((el) => {
      const act = el.dataset.act;
      if (act === 'money') {
        el.onclick = () => {
          if (moneyTimer) {
            clearTimeout(moneyTimer);
            moneyTimer = null;
            A.state.moneyMode = A.state.moneyMode === 'redpacket' ? 'transfer' : 'redpacket';
            A.saveState();
            renderChatDrawer(ch);
          } else {
            moneyTimer = setTimeout(() => {
              moneyTimer = null;
              closeChatDrawer();
              openMoneyModal(ch, A.state.moneyMode || 'redpacket');
            }, 260);
          }
        };
        return;
      }
      el.onclick = () => {
        if (act === 'sticker') { drawerMode = 'stickers'; renderChatDrawer(ch); return; }
        if (act === 'media') {
          $('#drawerMediaFileInp').click();
          $('#drawerMediaFileInp').onchange = async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const img = await A.readAndCompressImage(f, 720, 0.84);
            getChatListFor(ch.id).push({ id: uid('m'), role: 'user', type: 'image', image: img, content: '[发送了一张图片]', time: nowHM(), ts: Date.now() });
            A.saveState();
            closeChatDrawer();
            renderMessagesSubView();
          };
          return;
        }
        closeChatDrawer();
        if (act === 'voice') openChatVoiceCallModal(ch);
        else if (act === 'giftfood') openGiftOrFoodModal(ch);
        else if (act === 'locshare') {
          openShareLocationInviteModal(ch);
        } else if (act === 'bar') {
          if (typeof A.openNightBarModal === 'function') A.openNightBarModal(ch, () => renderMessagesSubView());
        } else if (act === 'offline') {
          if (ch?.id?.startsWith('grp_')) {
            const members = (ch.memberIds || []).map((id) => A.getEntityById(id)).filter(Boolean);
            if (!members.length) {
              toast('群内暂无可进入线下的角色');
              return;
            }
            if (members.length === 1) {
              A.openSubView('offline', { charId: members[0].id });
              return;
            }
            openModal(`
              <h3>选择线下见面角色</h3>
              <div style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;">
                ${members.map((m) => `
                  <button type="button" class="picker-item" data-offpick="${escapeAttr(m.id)}" style="margin:0;text-align:left;">
                    <div class="char-avatar" style="width:36px;height:36px;">${A.avatarHtml(m)}</div>
                    <div style="flex:1;min-width:0;">
                      <div class="picker-name">${escapeHtml(m.name)}</div>
                      <div class="picker-role">${escapeHtml(m.role || '角色')}</div>
                    </div>
                  </button>
                `).join('')}
              </div>
            `);
            $$('[data-offpick]', $('#ovoModalBody')).forEach((btn) => {
              btn.onclick = () => {
                const pickedId = btn.dataset.offpick;
                closeModal();
                if (pickedId) A.openSubView('offline', { charId: pickedId });
              };
            });
            return;
          }
          A.openSubView('offline', ch?.id ? { charId: ch.id } : {});
        }
      };
    });
  }

  async function openChatVoiceCallModal(ch) {
    if (!ch) return;
    if (ch.blockedPhone) return toast('已拉黑该号码，无法呼通');
    if (ch.blockedByCharPhone) return toast('您拨打的电话暂时无法接通');
    const u = A.getCurrentUser();
    let callCancelled = false;

    openModal(`
      <div class="vc-screen">
        <div class="vc-ring-wrap"><div class="vc-av">${A.avatarHtml(ch)}</div></div>
        <div class="vc-name">${escapeHtml(ch.name)}</div>
        <div class="vc-sub">正在等待对方接听…</div>
        <div class="vc-ctrls" style="margin-top:26px;">
          <button type="button" class="vc-ctrl-item hangup" id="vcCancelBtn">
            <span class="vc-ctrl-circle"><svg viewBox="0 0 24 24"><path d="M3.2 10.6c5.4-4 12.2-4 17.6 0l1.4 1.3a1.2 1.2 0 0 1 .1 1.6l-1.5 1.8a1.2 1.2 0 0 1-1.6.2l-2.6-1.4a1.2 1.2 0 0 1-.6-1.1v-1.2a11.5 11.5 0 0 0-8 0v1.2a1.2 1.2 0 0 1-.6 1.1l-2.6 1.4a1.2 1.2 0 0 1-1.6-.2l-1.5-1.8a1.2 1.2 0 0 1 .1-1.6z"/></svg></span>
            <span>挂断</span>
          </button>
        </div>
      </div>
    `);
    if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
    $('#vcCancelBtn').onclick = () => {
      callCancelled = true;
      closeModal();
      if (!Array.isArray(A.state.phoneLogs)) A.state.phoneLogs = [];
      A.state.phoneLogs.unshift({ id: uid('pl'), name: ch.name, time: `${monthDay()} ${nowHM()}`, summary: callHistory.length ? `对话 ${callHistory.length} 句` : `时长 ${$('#callTimer')?.textContent || '00:00'}` });
      A.saveState();
      closeModal();
      if (A.currentSubView === 'phoneapp') renderPhoneAppSubView();
      else renderMessagesSubView();
    };

    const recentTxt = getChatListFor(ch.id).slice(-6).map((m) => m.content).join('\n');
    const sys = A.buildCharSystemPrompt(
      ch,
      `对方正在给你拨打语音电话。结合你此刻的人设、作息时段、忙闲状态与最近聊天（${recentTxt || '刚上线'}），自主决定是否接听。\n` +
      `如果不想接或当前不方便（如忙碌/睡觉/生气/不想接），回复：[DECLINE:拒绝理由]；\n` +
      `如果同意接听，直接回复一句接电话时的自然开场白。`
    );
    const checkRes = await A.callAI(sys, [{ role: 'user', content: '（响铃中，拨打语音电话给你）' }], 140, { pxAnim: false });
    if (callCancelled) return;
    if (checkRes.noApi) {
      closeModal();
      return toast('请先配置 API 接口后再拨打语音通话');
    }
    if (!checkRes.ok || !String(checkRes.text || '').trim()) {
      closeModal();
      if (!Array.isArray(A.state.phoneLogs)) A.state.phoneLogs = [];
      A.state.phoneLogs.unshift({ id: uid('pl'), name: ch.name, time: `${monthDay()} ${nowHM()}`, summary: '对方未接听' });
      A.saveState();
      return toast('对方暂时未接听');
    }
    const cleanResp = String(checkRes.text || '').trim();
    if (/^\[DECLINE:/i.test(cleanResp) || (/(?:挂掉|挂断|不接|没空接|在忙|不方便接)/.test(cleanResp) && cleanResp.length < 40)) {
      const reason = cleanResp.replace(/^\[DECLINE:|\]$/gi, '').trim() || '现在有点忙，待会儿打给你。';
      closeModal();
      if (!Array.isArray(A.state.phoneLogs)) A.state.phoneLogs = [];
      A.state.phoneLogs.unshift({ id: uid('pl'), name: ch.name, time: `${monthDay()} ${nowHM()}`, summary: '对方未接听' });
      getChatListFor(ch.id).push({ id: uid('m'), role: 'assistant', content: `[未接通语音] ${reason}`, time: nowHM(), ts: Date.now() });
      A.saveState();
      if (A.currentSubView === 'messages') renderMessagesSubView();
      if (A.currentSubView === 'phoneapp') renderPhoneAppSubView();
      toast(`${ch.name} 未接听通话`);
      return;
    }

    let sec = 0;
    let timer = null;
    let micMuted = false;
    const callHistory = [];
    const appendLine = (who, text) => {
      const box = $('#callTranscript');
      if (!box) return;
      if (box.querySelector('.call-placeholder')) box.innerHTML = '';
      const row = document.createElement('div');
      row.style.marginBottom = '4px';
      row.innerHTML = `<strong>${escapeHtml(who)}：</strong>${escapeHtml(text)}`;
      box.appendChild(row);
      box.scrollTop = box.scrollHeight;
    };
    openModal(`
      <div class="vc-screen">
        <div class="vc-ring-wrap"><div class="vc-av">${A.avatarHtml(ch)}</div></div>
        <div class="vc-name">${escapeHtml(ch.name)}</div>
        <div class="vc-sub" id="callTimer">00:00</div>
        <div class="call-wave"><span></span><span></span><span></span><span></span></div>
        <div class="vc-sub" id="callStatusHint" style="font-size:10.5px;">通话中</div>
        <div class="vc-transcript" id="callTranscript"><span class="call-placeholder" style="opacity:.55;">通话已接通…</span></div>
        <div class="vc-input-bar">
          <input id="callSpeakInput" placeholder="输入想说的话…">
          <button id="callSendTextBtn" type="button" class="send-pink" style="width:28px;height:28px;" aria-label="发送">${ICONS.send}</button>
        </div>
        <div class="vc-ctrls">
          <button type="button" class="vc-ctrl-item" id="callMicBtn">
            <span class="vc-ctrl-circle"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg></span>
            <span>麦克风</span>
          </button>
          <button type="button" class="vc-ctrl-item hangup" id="callEndBtn">
            <span class="vc-ctrl-circle"><svg viewBox="0 0 24 24"><path d="M3.2 10.6c5.4-4 12.2-4 17.6 0l1.4 1.3a1.2 1.2 0 0 1 .1 1.6l-1.5 1.8a1.2 1.2 0 0 1-1.6.2l-2.6-1.4a1.2 1.2 0 0 1-.6-1.1v-1.2a11.5 11.5 0 0 0-8 0v1.2a1.2 1.2 0 0 1-.6 1.1l-2.6 1.4a1.2 1.2 0 0 1-1.6-.2l-1.5-1.8a1.2 1.2 0 0 1 .1-1.6z"/></svg></span>
            <span>挂断</span>
          </button>
          <button type="button" class="vc-ctrl-item" id="callMuteBtn">
            <span class="vc-ctrl-circle"><svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg></span>
            <span>静音</span>
          </button>
        </div>
      </div>
    `);
    if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
    if (cleanResp) {
      callHistory.push({ role: 'assistant', content: cleanResp });
      appendLine(ch.name, cleanResp);
    }
    timer = setInterval(() => {
      sec += 1;
      const el = $('#callTimer');
      if (!el) { clearInterval(timer); return; }
      el.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    }, 1000);
    const sendTurn = async (txt) => {
      const t = String(txt || '').trim();
      if (!t) return;
      const ctrl = A.toggleAiTask('voice_call_turn');
      if (!ctrl) {
        if ($('#callStatusHint')) $('#callStatusHint').textContent = '通话中';
        return;
      }
      appendLine(u.name, t);
      callHistory.push({ role: 'user', content: t });
      if ($('#callStatusHint')) $('#callStatusHint').textContent = `${ch.name} 正在听…`;
      try {
        const sys = A.buildCharSystemPrompt(ch, '你们正在实时语音通话中。请用自然口语化的短句直接回应，适合朗读出来，不要写动作括号。', '', ch.id, { skipChatProtocol: true });
        const res = await A.callAI(sys, callHistory.slice(-10), 220, { signal: ctrl.signal, pxAnim: false });
        if (res.aborted) return;
        if (res.ok && res.text) {
          callHistory.push({ role: 'assistant', content: res.text });
          appendLine(ch.name, res.text);
          if (!micMuted) {
            const vCs = getChatSettingsFor(ch.id);
            if (vCs.voiceChat !== false) speakCharVoice(ch, res.text);
          }
        }
        if ($('#callStatusHint')) $('#callStatusHint').textContent = '通话中';
      } finally {
        A.clearAiTask('voice_call_turn', ctrl);
      }
    };
    $('#callSendTextBtn').onclick = () => { const v = $('#callSpeakInput').value; $('#callSpeakInput').value = ''; sendTurn(v); };
    $('#callSpeakInput').onkeydown = (e) => { if (e.key === 'Enter') $('#callSendTextBtn').click(); };
    $('#callMuteBtn').onclick = () => { micMuted = !micMuted; $('#callMuteBtn').classList.toggle('on', micMuted); };
    $('#callMicBtn').onclick = () => {
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return toast('当前浏览器不支持语音识别，可直接在输入框输入');
      const rec = new SR();
      rec.lang = 'zh-CN';
      $('#callStatusHint').textContent = '正在听你说话…';
      rec.onresult = (ev) => {
        const spoken = ev.results?.[0]?.[0]?.transcript || '';
        if (spoken) sendTurn(spoken);
      };
      rec.onerror = () => { if ($('#callStatusHint')) $('#callStatusHint').textContent = '通话中'; };
      rec.start();
    };
    $('#callEndBtn').onclick = () => {
      if (A.isAiTaskRunning('voice_call_turn')) A.toggleAiTask('voice_call_turn', '');
      clearInterval(timer);
      if (!Array.isArray(A.state.phoneLogs)) A.state.phoneLogs = [];
      A.state.phoneLogs.unshift({ id: uid('pl'), name: ch.name, time: `${monthDay()} ${nowHM()}`, summary: `语音通话 ${Math.max(1, sec)} 秒` });
      getChatListFor(ch.id).push({ id: uid('m'), role: 'user', content: `[语音通话结束 · 时长 ${Math.floor(sec / 60)}分${sec % 60}秒]`, time: nowHM(), ts: Date.now() });
      A.saveState();
      closeModal();
      renderMessagesSubView();
    };
  }

  function openShareLocationInviteModal(ch) {
    if (!ch) return;
    const u = A.getCurrentUser();
    const city = A.state.userCity || '当前城市';
    const pins = (A.state.mapCities?.[city] || A.state.mapPins || []);
    const opts = [];
    const seen = new Set();
    pins.forEach((p) => { const n = String(p?.name || '').trim(); if (n && !seen.has(n)) { seen.add(n); opts.push(n); } });
    if (!seen.has(city)) opts.push(city);
    openModal(`
      <h3>共享实时位置</h3>
      <div class="muted" style="margin-bottom:10px;">向 ${escapeHtml(ch.name)} 发送位置共享邀请，对方接起后即可在地图实时查看定位。</div>
      ${opts.length ? `
        <div class="field">
          <label>快速翻选已标记地点</label>
          <select id="locSharePresetSel">
            <option value="">自定义输入所在地点…</option>
            ${opts.map((n) => `<option value="${escapeAttr(n)}">${escapeHtml(n)}</option>`).join('')}
          </select>
        </div>
      ` : ''}
      <div class="field"><label>我当前所在地点</label><input id="locShareMyInp" value="${escapeAttr(u?.location || opts[0] || city)}" placeholder="例如：家 / 梧桐路咖啡馆 / 地铁口"></div>
      <div class="btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn accent" id="locShareSendBtn">发送共享位置邀请</button>
      </div>
    `);
    if ($('#locSharePresetSel')) {
      $('#locSharePresetSel').onchange = (e) => { if (e.target.value && $('#locShareMyInp')) $('#locShareMyInp').value = e.target.value; };
    }
    $('#locShareSendBtn').onclick = async () => {
      const myLoc = ($('#locShareMyInp')?.value || '').trim() || city;
      if (u) u.location = myLoc;
      const list = getChatListFor(ch.id);
      const inviteMsg = {
        id: uid('m'),
        role: 'user',
        type: 'loc_share_invite',
        locName: myLoc,
        city,
        status: 'pending',
        content: `[共享位置邀请] 我在「${myLoc}」`,
        time: nowHM(),
        ts: Date.now()
      };
      list.push(inviteMsg);
      A.saveState();
      closeModal();
      renderMessagesSubView();

      if (!A.state.api?.url || !A.state.api?.key) {
        return toast(`已向 ${ch.name} 发送位置共享邀请（等待对方同意）`);
      }
      toast(`正在等待 ${ch.name} 回应位置共享…`);
      const recentTxt = list.slice(-6).map((m) => m.content).join('\n');
      const sys = A.buildCharSystemPrompt(
        ch,
        `对方刚刚向你发来了「实时位置共享」邀请（对方当前位置：${myLoc}，最近对话：\n${recentTxt}）。\n` +
        `请你完全结合自己的人设、当前情绪与忙闲状态，自主决定是否同意共享位置：\n` +
        `- 若同意：返回 decision="accept"，并在 location 写下你当前所在的具体地点名，reply 写一句自然回应的话；\n` +
        `- 若此刻不想共享/不方便/闹别扭：返回 decision="reject"，在 reply 写一句拒绝或解释的话。\n` +
        `严格返回纯 JSON：{"decision":"accept|reject","location":"当前地点","reply":"回应正文"}`,
        '',
        ch.id,
        { skipChatProtocol: true }
      );
      const res = await A.callAI(sys, [{ role: 'user', content: `邀请你开启实时共享位置，我现在在「${myLoc}」` }], 180, { pxAnim: false });
      if (!res.ok || !res.text) {
        return toast(`${ch.name} 暂未回应位置共享邀请`);
      }
      let obj = null;
      try {
        const jm = res.text.match(/\{[\s\S]*\}/);
        if (jm) obj = JSON.parse(jm[0]);
      } catch (_) {}
      const decision = String(obj?.decision || '').toLowerCase() === 'reject'
        || (!obj && /(?:不要|不共享|拒绝|不方便|算了|没空)/.test(res.text))
        ? 'reject'
        : 'accept';
      const replyText = String(obj?.reply || (!obj ? res.text : '') || '').trim();
      if (decision === 'reject') {
        inviteMsg.status = 'rejected';
        if (A.state.charLocations?.[ch.id]) A.state.charLocations[ch.id].sharedByInvite = false;
        list.push({ id: uid('m'), role: 'system', content: `${ch.name} 拒绝了位置共享`, time: nowHM(), ts: Date.now() });
        if (replyText) list.push({ id: uid('m'), role: 'assistant', content: replyText, time: nowHM(), ts: Date.now() });
        A.saveState();
        if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
        toast(`${ch.name} 拒绝了位置共享`);
        return;
      }
      inviteMsg.status = 'accepted';
      if (!A.state.charLocations) A.state.charLocations = {};
      const prevCl = A.state.charLocations[ch.id] || {};
      const charLoc = String(obj?.location || '').trim() || prevCl.locName || ch.location || city;
      A.state.charLocations[ch.id] = {
        ...prevCl,
        charId: ch.id,
        charName: ch.name,
        city,
        locName: charLoc,
        sharedByInvite: true,
        updatedAt: Date.now()
      };
      list.push({ id: uid('m'), role: 'system', content: `${ch.name} 同意了位置共享`, time: nowHM(), ts: Date.now() });
      if (replyText) list.push({ id: uid('m'), role: 'assistant', content: replyText, time: nowHM(), ts: Date.now() });
      A.saveState();
      if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
      toast(`${ch.name} 同意了位置共享`);
    };
  }

  function openGiftOrFoodModal(ch) {
    if (!ch) return;
    const foodPresets = ['草莓奶油蛋糕', '冰美式咖啡', '鲜虾云吞面', '焦糖布丁'];
    let gfType = 'gift';
    let selectedPkId = '';
    const drawModal = () => {
      const owned = A.state.pocketItems || [];
      if (gfType === 'gift' && owned.length && !owned.some((o) => o.id === selectedPkId)) {
        selectedPkId = owned[0].id;
      }
      openModal(`
        <h3>外卖 / 送礼</h3>
        <div class="tabs" id="gfTabs" style="margin-bottom:12px;">
          <button type="button" class="tab ${gfType === 'gift' ? 'active' : ''}" data-gft="gift">送礼物</button>
          <button type="button" class="tab ${gfType === 'food' ? 'active' : ''}" data-gft="food">点外卖</button>
        </div>
        ${gfType === 'gift' ? `
          <div class="field">
            <label>选择从商店购买的礼物</label>
            ${owned.length ? `
              <div style="display:flex;flex-direction:column;gap:6px;min-height:56px;max-height:142px;overflow-y:auto;">
                ${owned.map((o) => `
                  <div class="picker-item ${selectedPkId === o.id ? 'selected' : ''}" data-gfpk="${escapeAttr(o.id)}" style="margin-bottom:0;">
                    <div class="picker-main">
                      <div class="picker-name">${escapeHtml(o.name || '礼物')}</div>
                      <div class="picker-role">购于 ${escapeHtml(o.time || '商店')}</div>
                    </div>
                    <span class="muted">${selectedPkId === o.id ? '✓ 已选' : '选择'}</span>
                  </div>
                `).join('')}
              </div>
            ` : `
              <div class="empty" style="padding:14px;">
                还没有从商店购买的物品哦
                <div style="margin-top:8px;"><button type="button" class="mini-btn accent" id="gfGoShopBtn">去商店买礼物</button></div>
              </div>
            `}
          </div>
          ${owned.length ? '<div class="field"><label>礼物卡片附言</label><input id="gfNoteInput" placeholder="想对 TA 说的话…"></div><div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="gfSendBtn">包装并送出礼物</button></div>' : ''}
        ` : `
          <div class="field">
            <label>快捷选择</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${foodPresets.map((p) => `<button type="button" class="mini-btn gf-preset" data-val="${escapeAttr(p)}">${escapeHtml(p)}</button>`).join('')}
            </div>
          </div>
          <div class="field"><label>餐品名称（可自由填写）</label><input id="gfNameInput" placeholder="例如：冰美式 / 麻辣烫 / 草莓松饼"></div>
          <div class="field"><label>价格 (¥，从你的账户扣除)</label><input id="gfPriceInput" type="number" step="0.01" value="28"></div>
          <div class="field"><label>口味 / 配送备注</label><input id="gfNoteInput" placeholder="少冰 / 不要香菜 / 送到门口"></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="gfSendBtn">确认点单</button></div>
        `}
      `);
      $$('#gfTabs .tab', $('#ovoModalBody')).forEach((t) => {
        t.onclick = () => { gfType = t.dataset.gft; drawModal(); };
      });
      if ($('#gfGoShopBtn')) $('#gfGoShopBtn').onclick = () => { closeModal(); A.openSubView('shop'); };
      $$('[data-gfpk]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => { selectedPkId = el.dataset.gfpk; drawModal(); };
      });
      $$('.gf-preset', $('#ovoModalBody')).forEach((b) => { b.onclick = () => { $('#gfNameInput').value = b.dataset.val; }; });
      if ($('#gfSendBtn')) {
        $('#gfSendBtn').onclick = () => {
          const note = ($('#gfNoteInput')?.value || '').trim();
          if (gfType === 'food') {
            const name = $('#gfNameInput').value.trim();
            if (!name) return toast('请填写外卖名称');
            const price = Math.max(0, parseFloat($('#gfPriceInput').value) || 0);
            if (price > (A.state.walletBalance || 0)) return toast('余额不足，请先在钱包确认资产');
            if (price > 0) {
              A.state.walletBalance = Math.max(0, Number(A.state.walletBalance || 0) - price);
              if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
              A.state.walletLogs.unshift({ id: uid('wl'), delta: -price, reason: `给 ${ch.name} 点外卖 · ${name}`, time: `${monthDay()} ${nowHM()}` });
            }
            getChatListFor(ch.id).push({
              id: uid('m'),
              role: 'user',
              type: 'food',
              food: name,
              note: `${note}${price ? ` (¥${price.toFixed(2)})` : ''}`,
              content: `[外卖] ${name} ${note}`,
              time: nowHM(),
              ts: Date.now()
            });
            A.saveState();
            A.syncAllUI();
            closeModal();
            renderMessagesSubView();
            toast(price > 0 ? `已消费 ¥${price.toFixed(2)} 并点单` : '已点好外卖');
          } else {
            const picked = owned.find((o) => o.id === selectedPkId);
            if (!picked) return toast('请先从商店购买一件礼物');
            A.state.pocketItems = owned.filter((o) => o.id !== picked.id);
            getChatListFor(ch.id).push({
              id: uid('m'),
              role: 'user',
              type: 'gift',
              giftName: picked.name,
              note: note || '一点小心意',
              content: `[礼物] ${picked.name}${note ? '：' + note : ''}`,
              time: nowHM(),
              ts: Date.now()
            });
            A.saveState();
            closeModal();
            renderMessagesSubView();
            toast(`已送出「${picked.name}」`);
          }
        };
      }
    };
    drawModal();
  }

  function openMoneyModal(ch, mode = 'redpacket') {
    const isGrp = !!ch?.isGroup;
    const isGrpRp = isGrp && mode !== 'transfer';
    const isTf = mode === 'transfer';
    const titleName = isGrp ? (ch.groupName || '群聊') : ch.name;
    const cards = A.state.bankCards || [];
    const cardOpts = cards.map((c) => `<option value="${c.id}">${escapeHtml(c.bank || c.name)} (${c.isFamily && c.unlimited ? '无限额度' : `¥${Number(c.balance || 0).toFixed(2)}`})</option>`).join('');
    const memMax = isGrpRp ? Math.max(2, (ch.memberIds?.length || 0) + (ch.npcs?.length || 0) + 1) : 1;
    openModal(`
      <h3>${isTf ? '转钱' : (isGrpRp ? '群红包' : '红包')} · ${escapeHtml(titleName)}</h3>
      ${cards.length ? `<div class="field"><label>付款银行卡</label><select id="rpCardSel">${cardOpts}</select></div>` : ''}
      ${isGrpRp ? `
        <div style="display:flex;gap:8px;">
          <div class="field" style="flex:1;"><label>红包类型</label>
            <select id="rpKindSel">
              <option value="lucky">拼手气红包</option>
              <option value="fixed">普通等额红包</option>
            </select>
          </div>
          <div class="field" style="flex:1;"><label>红包个数</label>
            <input id="rpCountInp" type="number" min="1" max="20" value="${memMax}">
          </div>
        </div>
      ` : ''}
      <div class="field"><label>${isGrpRp ? '总金额 (¥)' : '金额 (¥)'}</label><input id="rpAmtInp" type="number" step="0.01" placeholder="0.00" value="52.00"></div>
      <div class="field"><label>留言</label><input id="rpNoteInp" placeholder="${isTf ? '给你花' : '大吉大利'}"></div>
      <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="rpSendConfirmBtn">塞进${isTf ? '转账' : (isGrpRp ? '群红包' : '红包')}</button></div>
    `);
    $('#rpSendConfirmBtn').onclick = () => {
      const rawAmt = Math.max(0.01, parseFloat($('#rpAmtInp').value) || 0);
      const rpKind = isGrpRp ? ($('#rpKindSel')?.value || 'lucky') : 'lucky';
      const cnt = isGrpRp ? Math.max(1, Math.min(20, parseInt($('#rpCountInp')?.value, 10) || memMax)) : 1;
      const amt = (isGrpRp && rpKind === 'fixed') ? +(rawAmt * cnt).toFixed(2) : rawAmt;
      const pickedCard = cards.find((c) => c.id === $('#rpCardSel')?.value) || cards[0];
      if (pickedCard && !(pickedCard.isFamily && pickedCard.unlimited)) {
        if (Number(pickedCard.balance || 0) < amt) return toast('选定银行卡余额不足');
        pickedCard.balance = Math.max(0, Number(pickedCard.balance || 0) - amt);
      } else if (!pickedCard && amt > (A.state.walletBalance || 0)) {
        return toast('钱包余额不足');
      }
      A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
      const note = $('#rpNoteInp').value.trim();
      A.state.walletLogs.unshift({ id: uid('wl'), delta: -amt, reason: `${isTf ? '转账' : (isGrpRp ? '群红包' : '红包')}给 ${titleName}`, time: `${monthDay()} ${nowHM()}` });
      if (isGrpRp) {
        const myName = ch.myGroupNick || A.getCurrentUser()?.name || '我';
        const portions = splitGroupRedPacketAmounts(amt, cnt, rpKind);
        const rpMsg = {
          id: uid('m'), role: 'user', type: 'redpacket', isGroupRp: true, rpKind,
          senderName: myName, amount: amt.toFixed(2), totalCount: cnt, portions, grabs: [], note,
          content: `[群红包] ${myName} 发了 ¥${amt.toFixed(2)}（共${cnt}个）`, time: nowHM(), ts: Date.now()
        };
        getChatListFor(ch.id).push(rpMsg);
        getChatListFor(ch.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${myName} 在群里发了一个${rpKind === 'fixed' ? '普通' : '拼手气'}红包`, time: nowHM(), ts: Date.now() });
        simulateGroupOthersGrab(ch, rpMsg);
        ch.updatedAt = Date.now();
      } else {
        getChatListFor(ch.id).push({
          id: uid('m'),
          role: 'user',
          type: isTf ? 'transfer' : 'redpacket',
          amount: amt.toFixed(2),
          note,
          content: `[${isTf ? '转账' : '红包'} ¥${amt.toFixed(2)}${note ? ' · ' + note : ''}]`,
          time: nowHM(),
          ts: Date.now()
        });
      }
      A.saveState();
      A.syncAllUI();
      closeModal();
      renderMessagesSubView();
    };
  }

  function renderMsgSettingsSubView(opts = {}) {
    const targetId = opts.charId || activeChatCharId;
    const grp = targetId && targetId.startsWith('grp_') ? getGroupObj(targetId) : null;
    const ch = grp ? null : (A.getEntityById(targetId) || A.getActiveChar());
    if (!grp && !ch) return A.openSubView('messages');
    const isGrp = !!grp;
    const entId = isGrp ? grp.id : ch.id;
    const cs = getChatSettingsFor(entId);
    const books = A.state.loreBooks || [];
    const globalBooks = books.filter((b) => !b.charId);
    const mounted = new Set(cs.mountedBookIds || []);
    const allMsgs = getChatListFor(entId);
    const activeCnt = allMsgs.filter((m) => m && !m.recalled && !m.hiddenFromUser && (m.role === 'user' || m.role === 'assistant')).length;
    const everyN = Math.max(2, Math.min(200, parseInt(cs.longMemEvery, 10) || 20));
    const curProfModels = [A.state.api?.model || 'gpt-4o-mini', ...(A.state.api?.models || [])].filter(Boolean);
    const otherProfModels = (A.state.apiProfiles || []).flatMap((p) => [p?.model, ...(p?.models || [])]).filter(Boolean);
    const availModels = [...new Set([...curProfModels, ...otherProfModels])];
    const vList = A.state.voiceProfiles || [];
    const iList = A.state.imgProfiles || [];
    if (!Array.isArray(A.state.chatCssSlots)) A.state.chatCssSlots = [];
    const savedVaultTab = opts.vaultTab || window._msSavedVaultTab || 'bubble';
    window._msSavedVaultTab = savedVaultTab;
    const vaultItems = A.state.chatCssSlots.filter((x) => (x.kind || 'bubble') === savedVaultTab);
    const u = A.getCurrentUser();
    const isExtGrp = !!(isGrp && grp.isExternalGroup);
    const charMembers = isGrp ? (grp.memberIds || []).map((id) => A.getChar(id)).filter(Boolean) : [];
    const npcMembers = isGrp ? (grp.npcs || []) : [];
    const tiers = isGrp && Array.isArray(grp.levelTierNames) && grp.levelTierNames.length === 4 ? grp.levelTierNames : ['初来乍到', '活跃群友', '冒泡达人', '传说话痨'];
    if (isGrp) {
      if (!Array.isArray(grp.groupAdmins)) grp.groupAdmins = [];
      if (!Array.isArray(grp.mutedMembers)) grp.mutedMembers = [];
    }
    const adminSet = new Set(isGrp ? grp.groupAdmins : []);
    const mutedSet = new Set(isGrp ? grp.mutedMembers : []);
    const allMems = isGrp ? [
      ...(!grp.userKicked ? [{ id: '__me__', name: (grp.myGroupNick || u?.name || '我'), isMe: true, isChar: false, obj: u }] : []),
      ...charMembers.map((m) => ({ id: m.id, name: m.name, isMe: false, isChar: true, obj: m })),
      ...npcMembers.map((n) => ({ id: n.id, name: n.name, gender: n.gender || '', isMe: false, isChar: false, obj: n }))
    ] : [];
    const rel = !isGrp ? (cs.relation || { label: '', note: '' }) : { label: '', note: '' };
    const hasRel = !!(rel.label || rel.note);

    $('#svTitleMain').textContent = isGrp ? `群聊设置 · ${grp.groupName || '群聊'}` : `消息设置 · ${cs.remark || ch.name}`;
    $('#svTitleSub').textContent = isGrp ? 'GROUP SETTINGS' : 'CHAT SETTINGS';
    $('#svRightActions').innerHTML = '';

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="ms-avatar-row">
          <div class="ms-avatar-box ${!isGrp && ch.avatarFrame ? 'has-frame' : ''}">
            <div class="ms-av-in">${isGrp ? A.avatarHtml({ name: grp.groupName || '群', avatar: grp.groupAvatar || '' }) : A.avatarHtml(ch)}</div>
            ${!isGrp && ch.avatarFrame ? `<img class="ms-av-frame" src="${escapeAttr(ch.avatarFrame)}" style="width:${ch.frameScale || 126}%;height:${ch.frameScale || 126}%;left:calc(50% + ${ch.frameX || 0}px);top:calc(50% + ${ch.frameY || 0}px);transform:translate(-50%,-50%);" alt="">` : ''}
          </div>
          ${!isGrp ? `
            <button type="button" class="ms-rel-pill ${hasRel ? '' : 'is-empty'}" id="msRelationPill" title="关系">
              <span class="prs-mark"><svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.3-8.8-8.8A4.8 4.8 0 0 1 12 7.4a4.8 4.8 0 0 1 8.8 4.3c-1.8 4.5-8.8 8.8-8.8 8.8z"/></svg></span>
              ${hasRel ? `<span class="prs-val">${escapeHtml(rel.label || rel.note.slice(0, 10))}</span>` : ''}
            </button>
          ` : ''}
          <div style="flex:1;min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:4px;">
            ${!isExtGrp ? `
              <button type="button" class="bare-icon-act" id="msCharAvatarUrlBtn" title="${isGrp ? '群头像链接' : '头像链接'}" aria-label="${isGrp ? '群头像链接' : '头像链接'}"><svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5"/></svg></button>
              <button type="button" class="bare-icon-act" id="msCharAvatarFileBtn" title="${isGrp ? '上传群头像' : '上传头像'}" aria-label="${isGrp ? '上传群头像' : '上传头像'}"><svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.4"/><path d="M4 16l4.5-4 4 3.5 3-2.5L20 16"/></svg></button>
              <input type="file" id="msCharAvatarFileInput" accept="image/*" hidden>
            ` : ''}
            ${!isGrp ? `
              <button type="button" class="bare-icon-act" id="msCharFrameBtn" title="头像框" aria-label="头像框"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/></svg></button>
              <button type="button" class="bare-del-btn" id="msCharFrameClearBtn" title="移除头像框" aria-label="移除头像框"><svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
              <input type="file" id="msCharFrameFileInput" accept="image/*" hidden>
            ` : ''}
          </div>
        </div>
      </div>

      <div class="ms-tabs-strip">
        <button type="button" class="ms-tab-pill ${msActiveTab === 'persona' ? 'active' : ''}" data-mst="persona">设定</button>
        <button type="button" class="ms-tab-pill ${msActiveTab === 'brain' ? 'active' : ''}" data-mst="brain">功能</button>
        <button type="button" class="ms-tab-pill ${msActiveTab === 'style' ? 'active' : ''}" data-mst="style">美化</button>
        <button type="button" class="ms-tab-pill ${msActiveTab === 'actions' ? 'active' : ''}" data-mst="actions">更多</button>
      </div>

      <div class="ms-sec ${msActiveTab === 'persona' ? 'active' : ''}" data-mssec="persona">
        ${isGrp ? `
          <div class="panel">
            <div class="panel-title"><h3>群聊信息与成员</h3><span class="hint">GROUP</span></div>
            <div class="field" style="margin-bottom:8px;">
              <label>群聊名称</label>
              <input id="msGroupNameInput" value="${escapeAttr(grp.groupName || '')}" ${isExtGrp ? 'disabled' : ''} placeholder="输入群聊名称…">
            </div>
            <div class="field" style="margin-bottom:8px;">
              <label>我在本群的昵称</label>
              <input id="msGroupMyNickInput" value="${escapeAttr(grp.myGroupNick || '')}" placeholder="群内昵称…">
            </div>
            <div class="field" style="margin-bottom:8px;">
              <label>群公告 / 群规背景</label>
              <textarea id="msGroupNoticeInput" rows="2" ${isExtGrp ? 'disabled' : ''} placeholder="本群氛围、主题或群公告…">${escapeHtml(grp.groupNotice || '')}</textarea>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <span class="sr-label" style="font-size:12px;">群成员（${allMems.length}人）</span>
            </div>
            <div id="msGroupMemChips" style="display:grid;grid-template-columns:repeat(5,1fr);gap:10px 6px;margin-bottom:12px;">
              ${allMems.map((m) => {
                const isOwner = isExtGrp ? (!m.isMe && (m.id === grp.groupOwnerId || m.obj?.isForumOwner)) : m.isMe;
                const isAdm = !isOwner && adminSet.has(m.id);
                const isMut = mutedSet.has(m.id);
                return `
                  <div class="grp-av-item" data-memid="${escapeAttr(m.id)}" style="display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;min-width:0;">
                    <div style="position:relative;width:42px;height:42px;">
                      <div class="char-avatar" style="width:42px;height:42px;">${A.avatarHtml(m.obj)}</div>
                      ${isOwner ? `<span style="position:absolute;right:-3px;bottom:-3px;font-size:8.5px;padding:1px 4px;border-radius:99px;background:var(--ink);color:var(--bg);font-weight:700;">群主</span>`
                        : (isAdm ? `<span style="position:absolute;right:-3px;bottom:-3px;font-size:8.5px;padding:1px 4px;border-radius:99px;background:var(--accent);color:#fff;font-weight:700;">管</span>` : '')}
                      ${isMut ? `<span style="position:absolute;left:-3px;top:-3px;font-size:8.5px;padding:1px 4px;border-radius:99px;background:#d94b4b;color:#fff;font-weight:700;">禁</span>` : ''}
                    </div>
                    <span style="font-size:10px;color:var(--ink-2);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.name)}</span>
                  </div>
                `;
              }).join('')}
              ${!grp.userKicked ? `
                <div id="msGroupAddMemTile" style="display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer;min-width:0;">
                  <div style="width:42px;height:42px;border-radius:50%;border:1px dashed var(--line-2);display:flex;align-items:center;justify-content:center;color:var(--ink-3);"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>
                  <span style="font-size:10px;color:var(--ink-3);">邀请</span>
                </div>
              ` : ''}
            </div>
            <div class="btn-row" style="margin-top:6px;">
              <button type="button" class="mini-btn accent" id="msGroupInfoSaveBtn">保存群设置</button>
            </div>
          </div>
        ` : `
          <div class="panel">
            <div class="panel-title"><h3>备注名称</h3><span class="hint">REMARK</span></div>
            <div style="display:flex;gap:8px;align-items:center;">
              <input id="msRemarkInp" value="${escapeAttr(cs.remark || '')}" placeholder="给对方写个专属称呼…" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card-2);border-radius:10px;padding:7px 10px;font-size:12px;color:var(--ink);outline:none;">
              <button type="button" class="mini-btn accent" id="msRemarkSaveBtn">保存</button>
            </div>
          </div>
          <div class="panel">
            <div class="panel-title"><h3>网上小设定</h3><span class="hint">ONLINE PERSONA</span></div>
            <div class="field" style="margin-bottom:6px;">
              <label>TA 在线上的样子</label>
              <textarea id="msOnlinePersonaInp" rows="3" placeholder="网名、发消息习惯或线上反差…" ${cs.onlinePersona && !cs._onlinePersonaEditing ? 'disabled style="opacity:.78;"' : ''}>${escapeHtml(cs.onlinePersona || '')}</textarea>
            </div>
            <div class="btn-row" style="margin-top:4px;align-items:center;">
              <button type="button" class="mini-btn accent" id="msOnlinePersonaSave" ${cs.onlinePersona && !cs._onlinePersonaEditing ? 'disabled' : ''}>保存小设定</button>
              ${cs.onlinePersona && !cs._onlinePersonaEditing ? `<button type="button" class="bare-icon-act" id="msOnlinePersonaEditBtn" title="编辑小设定"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>` : ''}
            </div>
          </div>
        `}
        <div class="panel">
          <div class="panel-title"><h3>对话记忆与摘要</h3><span class="hint">MEMORY</span></div>
          <div class="setting-row" style="padding-top:2px;">
            <div>
              <div class="sr-label">长期记忆</div>
              <div class="sr-sub">开启后按对话轮次自动整理并存入记忆摘要</div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex:none;">
              <button type="button" class="bare-icon-act" id="msLongMemViewBtn" title="查看与编辑记忆摘要"><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M12.5 13.8s-3.1-2-3.8-3.9a2.1 2.1 0 0 1 3.8-1.5 2.1 2.1 0 0 1 3.8 1.5c-.7 1.9-3.8 3.9-3.8 3.9z"/></svg></button>
              <button type="button" class="switch ${cs.longMemory ? 'on' : ''}" id="msLongMemSwitch"></button>
            </div>
          </div>
          <div class="setting-row" style="${cs.longMemory ? '' : 'display:none;'}padding:8px 0;">
            <div>
              <div class="sr-label">自动存入间隔</div>
              <div class="sr-sub">每增 ${everyN} 条存入 · 已聊 ${activeCnt} 条</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex:none;">
              <span class="muted">每</span>
              <input id="msLongMemEveryInp" type="number" min="2" max="200" value="${everyN}" style="width:56px;text-align:center;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px;font-size:12px;color:var(--ink);">
              <span class="muted">条</span>
            </div>
          </div>
          <div class="setting-row" style="padding-bottom:2px;">
            <div>
              <div class="sr-label">上下文消息数</div>
              <div class="sr-sub">默认 26 条，可按模型容量自行调高</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex:none;">
              <input id="msCtxLimitInp" type="number" min="10" max="500" value="${cs.ctxLimit || 26}" style="width:62px;text-align:center;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px;font-size:12px;color:var(--ink);">
              <span class="muted">条</span>
            </div>
          </div>
        </div>
        <div class="panel">
          <div class="panel-title"><h3>搜索聊天记录</h3><span class="hint">SEARCH HISTORY</span></div>
          <div style="display:flex;gap:6px;">
            <input id="msChatSearchInp" type="text" placeholder="翻翻聊天小本本，找找说过的话…" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card-2);border-radius:99px;padding:7px 12px;font-size:12px;color:var(--ink);outline:none;">
            <button type="button" class="mini-btn accent" id="msChatSearchBtn">搜索</button>
          </div>
          <div id="msChatSearchResults" style="margin-top:8px;max-height:220px;overflow-y:auto;"></div>
        </div>
      </div>

      <div class="ms-sec ${msActiveTab === 'brain' ? 'active' : ''}" data-mssec="brain">
        <div class="panel">
          <div class="setting-row">
            <div>
              <div class="sr-label">选择聊天模型</div>
              <div class="sr-sub">${cs.modelOverride ? `当前指定：${escapeHtml(cs.modelOverride)}` : `跟随全局（${escapeHtml(A.state.api?.model || 'gpt-4o-mini')}）`}</div>
            </div>
            <select id="msChatModelSel" style="max-width:140px;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px 8px;font-size:11px;color:var(--ink);">
              <option value="">跟随全局 (${escapeHtml(A.state.api?.model || '默认')})</option>
              ${availModels.map((m) => `<option value="${escapeAttr(m)}" ${cs.modelOverride === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
            </select>
          </div>
          ${!isGrp ? `
            <div class="setting-row">
              <div>
                <div class="sr-label">角色语音接口</div>
                <div class="sr-sub">${escapeHtml(vList.find((v) => v.id === cs.voiceProfileId)?.name || '未指定方案（使用系统语音）')}</div>
              </div>
              <div style="display:flex;gap:5px;align-items:center;">
                <select id="msVoiceProfSel" style="max-width:110px;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px 7px;font-size:11px;color:var(--ink);">
                  <option value="">系统默认语音</option>
                  ${vList.map((v) => `<option value="${escapeAttr(v.id)}" ${cs.voiceProfileId === v.id ? 'selected' : ''}>${escapeHtml(v.name || v.model || '语音方案')}</option>`).join('')}
                </select>
                <button type="button" class="mini-btn" id="msVoiceTestBtn">试听</button>
              </div>
            </div>
          ` : ''}
          <div class="setting-row">
            <div>
              <div class="sr-label">生图接口</div>
              <div class="sr-sub">${escapeHtml(iList.find((im) => im.id === cs.imgProfileId)?.name || '默认跟随全局主接口')}</div>
            </div>
            <select id="msImgProfSel" style="max-width:130px;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px 7px;font-size:11px;color:var(--ink);">
              <option value="">跟随主接口</option>
              ${iList.map((im) => `<option value="${escapeAttr(im.id)}" ${cs.imgProfileId === im.id ? 'selected' : ''}>${escapeHtml(im.name || im.model || '生图方案')}</option>`).join('')}
            </select>
          </div>
          <div class="setting-row">
            <div>
              <div class="sr-label">局部世界书挂载</div>
              <div class="sr-sub">${mounted.size ? `已挂载 ${mounted.size} 本世界书` : '未挂载局部世界书'}</div>
            </div>
            <button type="button" class="mini-btn accent" id="msLorePickerBtn">挂载</button>
          </div>
          <div class="setting-row">
            <div>
              <div class="sr-label">对话翻译</div>
              <div class="sr-sub">译文以独立气泡隔开显示</div>
            </div>
            <button type="button" class="bare-icon-act" id="msChatTranslateBtn" title="翻译当前对话" aria-label="翻译当前对话">
              <svg viewBox="0 0 24 24"><path d="M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg>
            </button>
          </div>
        </div>
        <div class="panel">
          <div class="setting-row" style="padding-top:0;">
            <div>
              <div class="sr-label">允许主动发消息</div>
              <div class="sr-sub">开启后 TA 会按作息、心情与间隔酌情主动找你</div>
            </div>
            <button type="button" class="switch ${cs.autoMessage ? 'on' : ''}" id="msAutoMsgSwitch"></button>
          </div>
          <div class="setting-row" style="${cs.autoMessage ? '' : 'display:none;'}">
            <div>
              <div class="sr-label">最小冷场间隔</div>
              <div class="sr-sub">距上次互动至少间隔多久才允许触发</div>
            </div>
            <select id="msAutoMsgIntSel" style="border:1px solid var(--line);background:var(--card-2);border-radius:10px;padding:5px 8px;font-size:11.5px;color:var(--ink);">
              ${[['10', '10min'], ['30', '30min'], ['60', '1hour'], ['120', '2hour'], ['0', '不间隔'], ['-1', '全天']].map(([val, lbl]) => `<option value="${val}" ${String(cs.autoMsgInterval ?? '30') === val ? 'selected' : ''}>${lbl}</option>`).join('')}
            </select>
          </div>
          ${!isGrp ? `
            <div class="setting-row">
              <div>
                <div class="sr-label">允许氛围生图</div>
                <div class="sr-sub">对话气氛合适时 TA 可主动绘一张图片发给你</div>
              </div>
              <button type="button" class="switch ${cs.genImgEnabled ? 'on' : ''}" id="msGenImgSwitch"></button>
            </div>
            <div class="setting-row">
              <div>
                <div class="sr-label">允许 TTS 语音播放</div>
                <div class="sr-sub">开启后语音消息与通话将使用 TTS 音色播放</div>
              </div>
              <button type="button" class="switch ${cs.voiceChat ? 'on' : ''}" id="msVoiceChatSwitch"></button>
            </div>
            <div class="setting-row">
              <div>
                <div class="sr-label">空闲主动看 MCP 冲浪</div>
                <div class="sr-sub">开启后 TA 对话或空闲时可自行刷热榜并与你分享</div>
              </div>
              <button type="button" class="switch ${cs.mcpSurfEnabled ? 'on' : ''}" id="msMcpSurfSwitch"></button>
            </div>
          ` : ''}
        </div>
        <div class="panel">
          ${!isGrp ? `
            <div class="setting-row" style="padding-top:0;">
              <div>
                <div class="sr-label">后台自动写日记 / 发动态</div>
                <div class="sr-sub">开启后 TA 会在无人打扰时悄悄写日记或发朋友圈</div>
              </div>
              <button type="button" class="switch ${cs.bgAutoDiary ? 'on' : ''}" id="msBgAutoDiarySwitch"></button>
            </div>
          ` : ''}
          <div class="setting-row" ${isGrp ? 'style="padding-top:0;"' : ''}>
            <div>
              <div class="sr-label">共享表情包</div>
              <div class="sr-sub">允许对方在聊天中发表情包</div>
            </div>
            <button type="button" class="switch ${cs.shareStickers !== false ? 'on' : ''}" id="msShareStickersSwitch"></button>
          </div>
          <div class="setting-row">
            <div>
              <div class="sr-label">识别图片</div>
              <div class="sr-sub">将你发送的图片传给多模态模型识别内容</div>
            </div>
            <button type="button" class="switch ${cs.visionEnabled ? 'on' : ''}" id="msVisionSwitch"></button>
          </div>
        </div>
      </div>

      <div class="ms-sec ${msActiveTab === 'style' ? 'active' : ''}" data-mssec="style">
        <div class="panel" style="padding:10px 14px;">
          <div class="setting-row" style="border-bottom:none;padding:2px 0;">
            <div>
              <div class="sr-label">修改聊天背景</div>
              <div class="sr-sub">${cs.chatBgUrl ? '已应用背景图' : '未设置'}</div>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="mini-btn" id="msChatBgBtn">修改背景</button>
              <button type="button" class="mini-btn danger" id="msChatBgClearBtn">清除</button>
            </div>
          </div>
          <input type="file" id="msChatBgFile" accept="image/*" hidden>
        </div>
        <div class="panel">
          <div class="panel-title"><h3>聊天 CSS 美化</h3><span class="hint">BUBBLE &amp; LAYOUT</span></div>
          <div class="field" style="margin-top:0;">
            <label>聊天气泡美化 CSS</label>
            <textarea id="msChatCssInp" rows="4" placeholder="支持直接写气泡属性或选择器：\n例如 .chat-msg.is-user .cm-bubble{background:#ffe4ee;border-radius:18px;}">${escapeHtml(cs.chatCss || '')}</textarea>
          </div>
          <div class="btn-row" style="margin-top:6px;align-items:center;">
            <button type="button" class="mini-btn accent" id="msChatCssSaveBtn">应用气泡美化</button>
            <button type="button" class="mini-btn danger" id="msChatCssClearBtn">清空</button>
            <button type="button" class="bare-icon-act" id="msChatCssSaveSlot" style="margin-left:auto;" title="存入气泡方案"><svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg></button>
          </div>
          <div style="border-top:1px dashed var(--line);margin:14px 0 12px;"></div>
          <div class="field" style="margin-top:0;">
            <label>聊天页面布局 CSS</label>
            <textarea id="msChatChromeCssInp" rows="4" placeholder="仅作用于当前聊天页面，例如：\n.chat-stream / .chat-composer / .send-pink">${escapeHtml(cs.chatChromeCss || '')}</textarea>
          </div>
          <div class="btn-row" style="margin-top:6px;align-items:center;">
            <button type="button" class="mini-btn accent" id="msChatChromeApply">应用布局 CSS</button>
            <button type="button" class="mini-btn danger" id="msChatChromeClear">清空</button>
            <button type="button" class="bare-icon-act" id="msChatChromeSaveSlot" style="margin-left:auto;" title="存入布局方案"><svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg></button>
          </div>
        </div>
        <div class="panel">
          <div class="panel-title"><h3>已存聊天方案</h3><span class="muted">${vaultItems.length} 条</span></div>
          <div class="tabs" style="margin-bottom:10px;">
            <button type="button" class="tab ${savedVaultTab === 'bubble' ? 'active' : ''}" data-msvault="bubble">气泡 CSS</button>
            <button type="button" class="tab ${savedVaultTab === 'chrome' ? 'active' : ''}" data-msvault="chrome">布局 CSS</button>
          </div>
          <div class="css-saved-list">
            ${vaultItems.length ? vaultItems.map((it) => `
              <div class="setting-row">
                <span style="font-size:12px;">${escapeHtml(it.name)}</span>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="mini-btn accent" data-usecss="${it.id}">套用</button>
                  <button type="button" class="mini-btn danger" data-delcss="${it.id}">删</button>
                </div>
              </div>
            `).join('') : '<div class="muted">暂无已存方案</div>'}
          </div>
        </div>
      </div>

      <div class="ms-sec ${msActiveTab === 'actions' ? 'active' : ''}" data-mssec="actions">
        ${isGrp ? `
          <div class="panel">
            <div class="setting-row">
              <div><div class="sr-label">置顶群聊</div><div class="sr-sub">开启后在消息列表中靠前置顶显示</div></div>
              <button type="button" class="switch ${grp.pinned ? 'on' : ''}" id="msGroupPinSwitch"></button>
            </div>
            <div class="setting-row">
              <div><div class="sr-label">消息免打扰</div><div class="sr-sub">开启后本群不弹顶部横幅提醒</div></div>
              <button type="button" class="switch ${grp.muted ? 'on' : ''}" id="msGroupMuteSwitch"></button>
            </div>
          </div>
          ${!isExtGrp ? `
            <div class="panel">
              <div class="panel-title"><h3>群头衔与等级标签</h3><span class="hint">BADGE &amp; LEVEL</span></div>
              <div class="setting-row" style="padding-top:2px;">
                <div>
                  <div class="sr-label">显示成员等级头衔</div>
                  <div class="sr-sub">按发言活跃度显示四阶等级与专属特殊头衔</div>
                </div>
                <button type="button" class="switch ${grp.showGroupLevels ? 'on' : ''}" id="msGroupLvSwitch"></button>
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;">
                <div class="field" style="margin:0;"><label>一阶（1~3级）</label><input id="msGrpTier1Inp" value="${escapeAttr(tiers[0])}" placeholder="初来乍到"></div>
                <div class="field" style="margin:0;"><label>二阶（4~15级）</label><input id="msGrpTier2Inp" value="${escapeAttr(tiers[1])}" placeholder="活跃群友"></div>
                <div class="field" style="margin:0;"><label>三阶（16~63级）</label><input id="msGrpTier3Inp" value="${escapeAttr(tiers[2])}" placeholder="冒泡达人"></div>
                <div class="field" style="margin:0;"><label>四阶（64级+）</label><input id="msGrpTier4Inp" value="${escapeAttr(tiers[3])}" placeholder="传说话痨"></div>
              </div>
              <div class="btn-row" style="margin-top:8px;">
                <button type="button" class="mini-btn accent" id="msGrpTiersSaveBtn">保存四阶名称</button>
              </div>
            </div>
          ` : ''}
        ` : `
          <div class="panel">
            <div class="setting-row">
              <div><div class="sr-label">置顶好友</div><div class="sr-sub">开启后在消息列表中靠前置顶显示</div></div>
              <button type="button" class="switch ${cs.pinned ? 'on' : ''}" id="msPinSwitch"></button>
            </div>
            <div class="setting-row">
              <div><div class="sr-label">特别关注</div><div class="sr-sub">开启后消息推送高亮提醒并优先关注</div></div>
              <button type="button" class="switch ${cs.specialCare ? 'on' : ''}" id="msSpecialCareSwitch"></button>
            </div>
            <div class="setting-row">
              <div><div class="sr-label">消息免打扰</div><div class="sr-sub">开启后不弹出顶部横幅提醒</div></div>
              <button type="button" class="switch ${cs.muted ? 'on' : ''}" id="msMuteSwitch"></button>
            </div>
          </div>
        `}
        <div class="panel">
          <div class="setting-row">
            <div><div class="sr-label">修改拍一拍</div><div class="sr-sub">当前文案：${escapeHtml(cs.patText || '拍了拍对方')}</div></div>
            <button type="button" class="mini-btn" id="msPatBtn">修改拍一拍</button>
          </div>
          <div class="setting-row">
            <div><div class="sr-label">多选消息</div><div class="sr-sub">批量删除消息</div></div>
            <button type="button" class="mini-btn" id="msMultiBtn">进入多选</button>
          </div>
          ${!isGrp ? `
            <div class="setting-row">
              <div><div class="sr-label">转入线下</div><div class="sr-sub">把当前剧情带入线下</div></div>
              <button type="button" class="mini-btn" id="msGoOfflineBtn">转入线下</button>
            </div>
            <div class="setting-row">
              <div><div class="sr-label">把手机给 TA 操作</div><div class="sr-sub">让对方自由翻看并实时操作你的手机功能</div></div>
              <button type="button" class="mini-btn accent" id="msGivePhoneBtn">交给 TA</button>
            </div>
          ` : ''}
        </div>
        <div class="panel">
          <div class="setting-row">
            <div><div class="sr-label">${isGrp ? '清空群聊' : '清空聊天'}</div><div class="sr-sub">删除当前全部消息</div></div>
            <button type="button" class="mini-btn danger" id="msClearMsgsBtn">清空</button>
          </div>
          ${!isGrp ? `
            <div class="setting-row">
              <div><div class="sr-label">拉黑好友</div><div class="sr-sub">${ch.blockedChat ? '已拉黑，点击可解除' : '拉黑后不再接收消息'}</div></div>
              <button type="button" class="mini-btn" id="msBlockFriendBtn">${ch.blockedChat ? '解除拉黑' : '拉黑'}</button>
            </div>
          ` : ''}
          <div class="setting-row">
            <div><div class="sr-label">${isGrp ? (isExtGrp ? '退出群聊' : '删除并退出群聊') : '删除好友'}</div><div class="sr-sub">${isGrp ? '退出群聊并清除聊天记录' : '从联系人移除并清空聊天'}</div></div>
            <button type="button" class="mini-btn danger" id="msDeleteFriendBtn">${isGrp ? '退出群聊' : '删除'}</button>
          </div>
        </div>
      </div>
    `;

    $$('[data-mst]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const nextTab = b.dataset.mst;
        if (!nextTab || nextTab === msActiveTab) return;
        msActiveTab = nextTab;
        $$('[data-mst]', $('#svBody')).forEach((pill) => {
          pill.classList.toggle('active', pill.dataset.mst === msActiveTab);
        });
        $$('.ms-sec', $('#svBody')).forEach((sec) => {
          const isTarget = sec.dataset.mssec === msActiveTab;
          sec.classList.toggle('active', isTarget);
          sec.classList.remove('is-entering');
          if (isTarget) {
            void sec.offsetWidth;
            sec.classList.add('is-entering');
          }
        });
      };
    });

    if (isGrp) {
      if ($('#msCharAvatarUrlBtn')) {
        $('#msCharAvatarUrlBtn').onclick = () => {
          openModal(`
            <h3>修改群头像链接</h3>
            <div class="field"><label>图片 URL</label><input id="msGrpAvUrlInp" value="${escapeAttr(grp.groupAvatar && !grp.groupAvatar.startsWith('data:') ? grp.groupAvatar : '')}" placeholder="https://..."></div>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="msGrpAvUrlSave">应用</button></div>
          `);
          $('#msGrpAvUrlSave').onclick = () => { grp.groupAvatar = $('#msGrpAvUrlInp').value.trim(); A.saveState(); closeModal(); renderMsgSettingsSubView({ charId: grp.id }); };
        };
      }
      if ($('#msCharAvatarFileBtn')) $('#msCharAvatarFileBtn').onclick = () => { $('#msCharAvatarFileInput').value = ''; $('#msCharAvatarFileInput').click(); };
      if ($('#msCharAvatarFileInput')) {
        $('#msCharAvatarFileInput').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const cropped = await A.pickSquareAvatarImage(f, 480, 0.85);
          if (!cropped) return;
          grp.groupAvatar = cropped;
          A.saveState();
          renderMsgSettingsSubView({ charId: grp.id });
        };
      }
      $('#msGroupInfoSaveBtn').onclick = () => {
        const oldName = grp.groupName;
        const oldNotice = grp.groupNotice || '';
        const nm = ($('#msGroupNameInput')?.value || '').trim();
        if (!isExtGrp && nm) grp.groupName = nm;
        grp.myGroupNick = ($('#msGroupMyNickInput')?.value || '').trim();
        if (!isExtGrp) grp.groupNotice = ($('#msGroupNoticeInput')?.value || '').trim();
        const actor = grp.myGroupNick || u?.name || '我';
        if (!isExtGrp && nm && nm !== oldName) {
          getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${actor} 修改群名为“${nm}”`, time: nowHM(), ts: Date.now() });
        }
        if (!isExtGrp && grp.groupNotice !== oldNotice && grp.groupNotice) {
          getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${actor} 发布了新群公告：${grp.groupNotice.slice(0, 30)}`, time: nowHM(), ts: Date.now() });
        }
        A.saveState();
        renderMsgSettingsSubView({ charId: grp.id });
        toast('群聊设置已保存');
      };
      $('#msGroupPinSwitch').onclick = () => {
        grp.pinned = !grp.pinned;
        grp.pinnedAt = grp.pinned ? Date.now() : 0;
        A.saveState();
        renderMsgSettingsSubView({ charId: grp.id });
        toast(grp.pinned ? '已置顶该群聊' : '已取消置顶');
      };
      $('#msGroupMuteSwitch').onclick = () => {
        grp.muted = !grp.muted;
        A.saveState();
        renderMsgSettingsSubView({ charId: grp.id });
        toast(grp.muted ? '已开启群消息免打扰' : '已关闭群消息免打扰');
      };
      if ($('#msGroupLvSwitch')) {
        $('#msGroupLvSwitch').onclick = () => {
          grp.showGroupLevels = !grp.showGroupLevels;
          A.saveState();
          renderMsgSettingsSubView({ charId: grp.id });
        };
      }
      if ($('#msGrpTiersSaveBtn')) {
        $('#msGrpTiersSaveBtn').onclick = () => {
          grp.levelTierNames = [
            $('#msGrpTier1Inp')?.value.trim() || '初来乍到',
            $('#msGrpTier2Inp')?.value.trim() || '活跃群友',
            $('#msGrpTier3Inp')?.value.trim() || '冒泡达人',
            $('#msGrpTier4Inp')?.value.trim() || '传说话痨'
          ];
          A.saveState();
          renderMsgSettingsSubView({ charId: grp.id });
          toast('四阶等级名称已保存');
        };
      }
      if ($('#msGroupAddMemTile')) $('#msGroupAddMemTile').onclick = () => openGroupAddMemberModal(grp);
      $$('.grp-av-item', $('#svBody')).forEach((el) => {
        el.onclick = () => {
          const mid = el.dataset.memid;
          const mem = allMems.find((x) => x.id === mid);
          if (!mem) return;
          if (isExtGrp) {
            const isOwn = !mem.isMe && (mem.id === grp.groupOwnerId || mem.obj?.isForumOwner);
            openModal(`
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:10px;">
                <div class="char-avatar" style="width:46px;height:46px;">${A.avatarHtml(mem.obj)}</div>
                <div>
                  <h3 style="margin:0;">${escapeHtml(mem.name)}</h3>
                  <div class="muted">${mem.isMe ? '普通群成员' : (isOwn ? '群主' : '群友')}${mem.obj?.gender ? ' · ' + escapeHtml(mem.obj.gender) : ''}${mem.obj?.role ? ' · ' + escapeHtml(mem.obj.role) : ''}</div>
                </div>
              </div>
              ${mem.obj?.persona ? `<div class="simple-card"><div class="sc-body">${escapeHtml(mem.obj.persona)}</div></div>` : ''}
            `);
            return;
          }
          const tagKey = mem.isMe ? 'user' : mid;
          const curSpecTag = (grp.memberSpecialTags && grp.memberSpecialTags[tagKey]) || '';
          if (mem.isMe) {
            openModal(`
              <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
                <div class="char-avatar" style="width:46px;height:46px;">${A.avatarHtml(mem.obj)}</div>
                <div>
                  <h3 style="margin:0;">${escapeHtml(mem.name)}</h3>
                  <div class="muted">群主${curSpecTag ? ' · 特殊头衔：' + escapeHtml(curSpecTag) : ''}</div>
                </div>
              </div>
              <div class="field"><label>设置我的特殊标签（留空可清除）</label><input id="gmSpecTagInp" value="${escapeAttr(curSpecTag)}" placeholder="例如：本群大佬 / 熬夜冠军"></div>
              <div class="btn-row"><button type="button" class="btn accent" id="gmSpecTagSaveBtn">保存头衔</button></div>
            `);
            $('#gmSpecTagSaveBtn').onclick = () => {
              if (!grp.memberSpecialTags || typeof grp.memberSpecialTags !== 'object') grp.memberSpecialTags = {};
              const val = $('#gmSpecTagInp').value.trim().slice(0, 12);
              if (val) {
                grp.memberSpecialTags[tagKey] = val;
                getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 佩戴了特殊头衔「${val}」`, time: nowHM(), ts: Date.now() });
              } else {
                delete grp.memberSpecialTags[tagKey];
              }
              A.saveState();
              closeModal();
              renderMsgSettingsSubView({ charId: grp.id });
              toast(val ? `已设置头衔「${val}」` : '已清除特殊头衔');
            };
            return;
          }
          const isAdm = (grp.groupAdmins || []).includes(mid);
          const isMut = (grp.mutedMembers || []).includes(mid);
          openModal(`
            <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
              <div class="char-avatar" style="width:46px;height:46px;">${A.avatarHtml(mem.obj)}</div>
              <div>
                <h3 style="margin:0;">${escapeHtml(mem.name)}</h3>
                <div class="muted">${isAdm ? '群管理员' : '普通群成员'}${isMut ? ' · 已禁言' : ''}${curSpecTag ? ' · ' + escapeHtml(curSpecTag) : ''}</div>
              </div>
            </div>
            <div class="field" style="margin-bottom:10px;">
              <label>特殊标签头衔（群主/管理员专属）</label>
              <div style="display:flex;gap:6px;">
                <input id="gmSpecTagInp" value="${escapeAttr(curSpecTag)}" placeholder="例如：吉祥物 / 话痨担当" style="flex:1;">
                <button type="button" class="btn accent" id="gmSpecTagSaveBtn">设置</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button type="button" class="btn ${isAdm ? '' : 'accent'}" id="gmToggleAdminBtn">${isAdm ? '取消管理员身份' : '设为群管理员'}</button>
              <button type="button" class="btn" id="gmToggleMuteBtn">${isMut ? '解除禁言' : '禁言该成员'}</button>
              <button type="button" class="btn danger" id="gmKickBtn">踢出本群</button>
            </div>
          `);
          $('#gmSpecTagSaveBtn').onclick = () => {
            if (!grp.memberSpecialTags || typeof grp.memberSpecialTags !== 'object') grp.memberSpecialTags = {};
            const val = $('#gmSpecTagInp').value.trim().slice(0, 12);
            if (val) {
              grp.memberSpecialTags[tagKey] = val;
              if (!mem.isChar) grp.memberSpecialTags[mem.name] = val;
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `群主 授予 ${mem.name} 特殊头衔「${val}」`, time: nowHM(), ts: Date.now() });
            } else {
              delete grp.memberSpecialTags[tagKey];
              if (!mem.isChar) delete grp.memberSpecialTags[mem.name];
            }
            A.saveState();
            closeModal();
            renderMsgSettingsSubView({ charId: grp.id });
            toast(val ? `已授予 ${mem.name}「${val}」` : '已清除特殊头衔');
          };
          $('#gmToggleAdminBtn').onclick = () => {
            if (!Array.isArray(grp.groupAdmins)) grp.groupAdmins = [];
            if (isAdm) {
              grp.groupAdmins = grp.groupAdmins.filter((x) => x !== mid);
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 已被取消管理员身份`, time: nowHM(), ts: Date.now() });
            } else {
              grp.groupAdmins.push(mid);
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 成为本群管理员`, time: nowHM(), ts: Date.now() });
            }
            A.saveState();
            closeModal();
            renderMsgSettingsSubView({ charId: grp.id });
          };
          $('#gmToggleMuteBtn').onclick = () => {
            if (!Array.isArray(grp.mutedMembers)) grp.mutedMembers = [];
            if (isMut) {
              grp.mutedMembers = grp.mutedMembers.filter((x) => x !== mid);
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 已被解除禁言`, time: nowHM(), ts: Date.now() });
            } else {
              grp.mutedMembers.push(mid);
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 已被禁言`, time: nowHM(), ts: Date.now() });
            }
            A.saveState();
            closeModal();
            renderMsgSettingsSubView({ charId: grp.id });
          };
          $('#gmKickBtn').onclick = () => {
            if ((grp.memberIds?.length || 0) + (grp.npcs?.length || 0) <= 1) return toast('群里至少要保留一位其他成员');
            askConfirm(`确定将「${mem.name}」踢出本群吗？`, () => {
              if (mem.isChar) grp.memberIds = (grp.memberIds || []).filter((x) => x !== mid);
              else grp.npcs = (grp.npcs || []).filter((x) => x.id !== mid);
              grp.groupAdmins = (grp.groupAdmins || []).filter((x) => x !== mid);
              grp.mutedMembers = (grp.mutedMembers || []).filter((x) => x !== mid);
              getChatListFor(grp.id).push({ id: uid('m'), role: 'system', type: 'system', content: `${mem.name} 已被请出群聊`, time: nowHM(), ts: Date.now() });
              A.saveState();
              renderMsgSettingsSubView({ charId: grp.id });
              toast(`已将 ${mem.name} 踢出群聊`);
            }, '踢出');
          };
        };
      });
    } else {
      const openRelModal = () => {
        openModal(`
          <h3>关系设定 · ${escapeHtml(ch.name)}</h3>
          <div class="field"><label>关系标签</label><input id="relLabelInp" placeholder="如：恋人 / 青梅竹马 / 暧昧期" value="${escapeAttr(rel.label || '')}"></div>
          <div class="field"><label>关系备注</label><textarea id="relNoteInp" rows="3" placeholder="写下你们目前的相处模式与羁绊…">${escapeHtml(rel.note || '')}</textarea></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="relSaveBtn">保存</button></div>
        `);
        $('#relSaveBtn').onclick = () => {
          cs.relation = { label: $('#relLabelInp').value.trim(), note: $('#relNoteInp').value.trim() };
          A.saveState();
          closeModal();
          renderMsgSettingsSubView({ charId: entId });
        };
      };
      if ($('#msRelationPill')) $('#msRelationPill').onclick = openRelModal;
      if ($('#msCharAvatarUrlBtn')) {
        $('#msCharAvatarUrlBtn').onclick = () => {
          openModal(`
            <h3>修改头像链接</h3>
            <div class="field"><label>头像图片 URL</label><input id="msAvUrlInp" placeholder="https://..." value="${escapeAttr(ch.avatar && !ch.avatar.startsWith('data:') ? ch.avatar : '')}"></div>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="msAvUrlSave">应用</button></div>
          `);
          $('#msAvUrlSave').onclick = () => {
            ch.avatar = $('#msAvUrlInp').value.trim();
            A.saveState(true);
            A.syncAllUI(true);
            closeModal();
            renderMsgSettingsSubView({ charId: entId });
          };
        };
      }
      if ($('#msCharAvatarFileBtn')) $('#msCharAvatarFileBtn').onclick = () => { $('#msCharAvatarFileInput').value = ''; $('#msCharAvatarFileInput').click(); };
      if ($('#msCharAvatarFileInput')) {
        $('#msCharAvatarFileInput').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const cropped = await A.pickSquareAvatarImage(f, 480, 0.85);
          if (!cropped) return;
          ch.avatar = cropped;
          A.saveState(true);
          A.syncAllUI(true);
          renderMsgSettingsSubView({ charId: entId });
        };
      }
      if ($('#msCharFrameBtn')) {
        $('#msCharFrameBtn').onclick = () => {
          let tempFrame = ch.avatarFrame || '';
          openModal(`
            <h3>头像框填充与对齐</h3>
            <div style="display:flex;align-items:center;gap:14px;margin:8px 0 12px;">
              <div class="ms-avatar-box" style="width:62px;height:62px;margin:6px;flex:none;">
                <div class="ms-av-in">${A.avatarHtml(ch)}</div>
                <img class="ms-av-frame" id="chFrameLivePreview" src="" alt="" style="display:none;">
              </div>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;font-size:10.5px;">
                <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>缩放</span><input id="cfScale" type="range" min="95" max="180" value="${ch.frameScale || 126}" style="width:110px;"></label>
                <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>左右</span><input id="cfX" type="range" min="-20" max="20" value="${ch.frameX || 0}" style="width:110px;"></label>
                <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>上下</span><input id="cfY" type="range" min="-20" max="20" value="${ch.frameY || 0}" style="width:110px;"></label>
              </div>
            </div>
            <div class="btn-row" style="justify-content:space-between;">
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn" id="cfUploadBtn">上传本地图</button>
                <button type="button" class="btn" id="cfResetBtn">居中复位</button>
              </div>
              <button type="button" class="btn accent" id="cfSaveBtn">保存对齐</button>
            </div>
            <input type="file" id="cfFileInp" accept="image/*" hidden>
          `);
          const refreshPreview = () => {
            const img = $('#chFrameLivePreview');
            const box = img?.closest('.ms-avatar-box');
            if (box) box.classList.toggle('has-frame', !!tempFrame);
            if (!img) return;
            if (!tempFrame) { img.style.display = 'none'; img.src = ''; return; }
            const sc = Number($('#cfScale').value) || 126;
            const fx = Number($('#cfX').value) || 0;
            const fy = Number($('#cfY').value) || 0;
            img.src = tempFrame;
            img.style.cssText = `display:block;width:${sc}%;height:${sc}%;left:calc(50% + ${fx}px);top:calc(50% + ${fy}px);transform:translate(-50%,-50%);`;
          };
          refreshPreview();
          $('#cfScale').oninput = refreshPreview;
          $('#cfX').oninput = refreshPreview;
          $('#cfY').oninput = refreshPreview;
          $('#cfResetBtn').onclick = () => {
            $('#cfScale').value = 126;
            $('#cfX').value = 0;
            $('#cfY').value = 0;
            refreshPreview();
          };
          $('#cfUploadBtn').onclick = () => $('#cfFileInp').click();
          $('#cfFileInp').onchange = async (ev) => {
            const f = ev.target.files?.[0];
            if (!f) return;
            const rawUrl = await new Promise((resolve) => {
              const r = new FileReader();
              r.onload = (e) => resolve(e.target.result || '');
              r.readAsDataURL(f);
            });
            if (f.size <= 512 * 1024 && /png|webp|gif|svg/i.test(f.type || f.name || '')) {
              tempFrame = rawUrl;
            } else {
              tempFrame = await A.readAndCompressImage(f, 400, 0.9, true);
            }
            refreshPreview();
          };
          $('#cfSaveBtn').onclick = () => {
            ch.avatarFrame = tempFrame;
            ch.frameScale = Number($('#cfScale').value) || 126;
            ch.frameX = Number($('#cfX').value) || 0;
            ch.frameY = Number($('#cfY').value) || 0;
            A.saveState();
            closeModal();
            renderMsgSettingsSubView({ charId: entId });
          };
        };
      }
      if ($('#msCharFrameClearBtn')) {
        $('#msCharFrameClearBtn').onclick = () => {
          ch.avatarFrame = '';
          A.saveState();
          renderMsgSettingsSubView({ charId: entId });
          toast('已移除头像框');
        };
      }
      if ($('#msRemarkSaveBtn')) {
        $('#msRemarkSaveBtn').onclick = () => {
          cs.remark = $('#msRemarkInp').value.trim();
          A.saveState();
          toast(cs.remark ? `备注已改为「${cs.remark}」` : '已清除备注');
          renderMsgSettingsSubView({ charId: entId });
        };
      }
      if ($('#msOnlinePersonaSave')) {
        $('#msOnlinePersonaSave').onclick = () => {
          cs.onlinePersona = $('#msOnlinePersonaInp').value.trim();
          delete cs._onlinePersonaEditing;
          A.saveState();
          toast(cs.onlinePersona ? '小设定已保存' : '小设定已清空');
          renderMsgSettingsSubView({ charId: entId });
        };
      }
      if ($('#msOnlinePersonaEditBtn')) {
        $('#msOnlinePersonaEditBtn').onclick = () => {
          cs._onlinePersonaEditing = true;
          renderMsgSettingsSubView({ charId: entId });
        };
      }
    }

    if ($('#msLongMemViewBtn')) {
      $('#msLongMemViewBtn').onclick = () => {
        const drawLongMemModal = () => {
          const archives = Array.isArray(cs.summaryArchives) ? cs.summaryArchives : [];
          const hasSavedSum = !!(cs.summary && String(cs.summary).trim());
          const sumLocked = hasSavedSum && !cs._summaryEditing;
          const arcHtml = archives.length
            ? archives.map((a, idx) => `
              <div class="simple-card" style="padding:9px 11px;margin-bottom:8px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;gap:6px;">
                  <span class="muted" style="font-size:10.5px;">${escapeHtml(a.time || '往期档案')}</span>
                  <div style="display:flex;align-items:center;gap:6px;">
                    <button type="button" class="bare-icon-act" data-lmarc-pin="${idx}" title="${a.pinned ? '取消收藏' : '收藏'}" style="padding:2px;color:${a.pinned ? 'var(--accent)' : 'var(--ink-3)'};"><svg viewBox="0 0 24 24" style="width:14px;height:14px;${a.pinned ? 'fill:currentColor;' : ''}"><path d="M12 3.5l2.6 5.3 5.9.8-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.8z"/></svg></button>
                    <button type="button" class="bare-del-btn" data-lmarc-del="${idx}" title="删除这条往期档案"><svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
                  </div>
                </div>
                <div style="font-size:12px;line-height:1.65;color:var(--ink-2);white-space:pre-wrap;word-break:break-word;">${escapeHtml(a.text || '')}</div>
              </div>
            `).join('')
            : '<div class="muted" style="font-size:11.5px;padding:6px 0;">暂无历史归档条目</div>';
          openModal(`
            <h3>长期记忆摘要 · ${escapeHtml(isGrp ? (grp.groupName || '群聊') : ch.name)}</h3>
            <div class="field" style="margin-bottom:10px;">
              <label>当前生效摘要（对话时自动注入）</label>
              <textarea id="lmModalSummaryInp" rows="4" ${sumLocked ? 'disabled style="opacity:0.78;"' : ''} placeholder="开启长期记忆后将按设定间隔自动提炼存入，也可以手动写下重要约定…">${escapeHtml(cs.summary || '')}</textarea>
            </div>
            <div class="btn-row" style="margin-bottom:12px;align-items:center;">
              <button type="button" class="mini-btn" id="lmModalGenBtn" style="border-color:var(--accent);color:var(--accent);">立即整理存入</button>
              <button type="button" class="mini-btn accent" id="lmModalSaveBtn" ${sumLocked ? 'disabled' : ''}>保存摘要</button>
              <button type="button" class="bare-icon-act" id="lmModalEditBtn" title="编辑摘要" style="display:${sumLocked ? 'inline-flex' : 'none'};"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
            </div>
            <div style="border-top:1px solid var(--line);padding-top:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="sr-label" style="font-size:12px;">往期记忆归档（${archives.length}）</span>
              </div>
              <div style="max-height:170px;overflow-y:auto;">${arcHtml}</div>
            </div>
          `);
          $('#lmModalSaveBtn').onclick = () => {
            cs.summary = ($('#lmModalSummaryInp')?.value || '').trim();
            delete cs._summaryEditing;
            A.saveState();
            drawLongMemModal();
            toast('记忆摘要已保存');
          };
          if ($('#lmModalEditBtn')) {
            $('#lmModalEditBtn').onclick = () => { cs._summaryEditing = true; drawLongMemModal(); };
          }
          $('#lmModalGenBtn').onclick = async () => {
            const recent = allMsgs.slice(-24).map((m) => `${m.role === 'user' ? '我' : (isGrp ? (m.senderNpcName || A.getEntityById(m.senderCharId)?.name || '群友') : ch.name)}: ${m.content}`).join('\n');
            const crossLines = !isGrp && typeof A.buildCharCrossPlatformRawLines === 'function'
              ? A.buildCharCrossPlatformRawLines(ch, A.getCurrentUser(), ch.id, { skipWx: true, smsMax: 10, insMax: 10, dcMax: 10, offMax: 12, letterMax: 5 })
              : [];
            const crossText = crossLines.map((x) => `[${x.tag}] ${x.who}：${x.text}`).join('\n');
            const combined = [recent ? `【微信近期消息】\n${recent}` : '', crossText ? `【短信/INS/Discord/线下/信件同步记录】\n${crossText}` : ''].filter(Boolean).join('\n\n');
            if (!combined) return toast('当前暂无互动内容可整理');
            const ctrl = A.toggleAiTask('long_mem_gen');
            if (!ctrl) return;
            toast('正在整理记忆摘要…');
            try {
              const res = await A.callAI('请将以下对话与互动记录合并提炼成不超过180字的客观记忆摘要，记录关键事件、约定与进展。', [{ role: 'user', content: combined }], 260, { signal: ctrl.signal });
              if (res.aborted) return;
              if (res.ok && res.text) {
                if (!Array.isArray(cs.summaryArchives)) cs.summaryArchives = [];
                if (cs.summary) cs.summaryArchives.unshift({ time: `${monthDay()} ${nowHM()}`, text: cs.summary, pinned: false });
                cs.summary = res.text;
                delete cs._summaryEditing;
                A.saveState();
                drawLongMemModal();
                toast('已整理并存入记忆档案');
              } else toast(res.error || '请先配置 API');
            } finally {
              A.clearAiTask('long_mem_gen', ctrl);
            }
          };
          $$('[data-lmarc-pin]', $('#ovoModalBody')).forEach((b) => {
            b.onclick = () => {
              const i = Number(b.dataset.lmarcPin);
              if (archives[i]) { archives[i].pinned = !archives[i].pinned; A.saveState(); drawLongMemModal(); }
            };
          });
          $$('[data-lmarc-del]', $('#ovoModalBody')).forEach((b) => {
            b.onclick = () => {
              const i = Number(b.dataset.lmarcDel);
              archives.splice(i, 1);
              A.saveState();
              drawLongMemModal();
            };
          });
        };
        drawLongMemModal();
      };
    }
    if ($('#msLongMemSwitch')) {
      $('#msLongMemSwitch').onclick = () => {
        cs.longMemory = !cs.longMemory;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
      };
    }
    if ($('#msLongMemEveryInp')) {
      $('#msLongMemEveryInp').onchange = () => {
        cs.longMemEvery = Math.max(2, Math.min(200, parseInt($('#msLongMemEveryInp').value, 10) || 20));
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
      };
    }
    if ($('#msCtxLimitInp')) {
      $('#msCtxLimitInp').onchange = () => {
        cs.ctxLimit = Math.max(6, Math.min(500, parseInt($('#msCtxLimitInp').value, 10) || 26));
        A.saveState();
        toast(`上下文消息数已设为 ${cs.ctxLimit} 条`);
      };
    }
    if ($('#msChatSearchBtn')) {
      const doSearch = () => {
        const q = $('#msChatSearchInp').value.trim().toLowerCase();
        const resEl = $('#msChatSearchResults');
        if (!resEl) return;
        if (!q) { resEl.innerHTML = '<div class="muted">请输入关键词搜索</div>'; return; }
        const hits = allMsgs.filter((m) => !m.recalled && !m.hiddenFromUser && String(m.content || '').toLowerCase().includes(q));
        resEl.innerHTML = hits.length
          ? hits.slice(-20).reverse().map((m) => `<div class="setting-row"><div class="sr-sub" style="color:var(--ink);">${escapeHtml(m.time || '')} · ${escapeHtml(m.content)}</div></div>`).join('')
          : '<div class="muted">未找到相关聊天记录</div>';
      };
      $('#msChatSearchBtn').onclick = doSearch;
      $('#msChatSearchInp').onkeydown = (e) => { if (e.key === 'Enter') doSearch(); };
    }

    if ($('#msChatModelSel')) {
      $('#msChatModelSel').onchange = () => {
        cs.modelOverride = $('#msChatModelSel').value;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
        toast('已切换当前聊天模型');
      };
    }
    if ($('#msVoiceProfSel')) {
      $('#msVoiceProfSel').onchange = () => {
        cs.voiceProfileId = $('#msVoiceProfSel').value;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
      };
    }
    if ($('#msVoiceTestBtn')) {
      $('#msVoiceTestBtn').onclick = () => {
        const prev = cs.voiceChat;
        cs.voiceChat = true;
        speakCharVoice(ch, `你好，我是${ch.name}，很高兴听见你的声音。`);
        cs.voiceChat = prev;
        toast('正在试听当前语音音色');
      };
    }
    if ($('#msImgProfSel')) {
      $('#msImgProfSel').onchange = () => {
        cs.imgProfileId = $('#msImgProfSel').value;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
      };
    }
    if ($('#msLorePickerBtn')) {
      $('#msLorePickerBtn').onclick = () => {
        openModal(`
          <h3>局部世界书挂载</h3>
          ${globalBooks.length ? globalBooks.map((b) => `
            <div class="setting-row">
              <span>${escapeHtml(b.title)}${b.globalPin ? '（全局）' : ''}</span>
              <input type="checkbox" class="ms-wb-chk" value="${escapeAttr(b.id)}" ${mounted.has(b.id) ? 'checked' : ''} style="width:auto;">
            </div>
          `).join('') : '<div class="muted">暂无可挂载的全局世界书</div>'}
          <div class="btn-row" style="justify-content:flex-end;margin-top:10px;"><button type="button" class="btn accent" id="msWbModalSave">保存挂载</button></div>
        `);
        $('#msWbModalSave').onclick = () => {
          cs.mountedBookIds = $$('.ms-wb-chk', $('#ovoModalBody')).filter((x) => x.checked).map((x) => x.value);
          A.saveState();
          closeModal();
          renderMsgSettingsSubView({ charId: entId });
          toast('局部世界书已保存');
        };
      };
    }
    if ($('#msChatTranslateBtn')) {
      $('#msChatTranslateBtn').onclick = async () => {
        const lastAi = [...allMsgs].reverse().find((m) => m.role === 'assistant');
        if (!lastAi) return toast('暂无可翻译消息');
        const res = await A.callAI('请将下面这段话自然翻译成中文，只返回译文。', [{ role: 'user', content: lastAi.content }], 220, { pxAnim: false });
        if (res.ok && res.text) {
          lastAi.translation = res.text;
          A.saveState();
          toast('翻译完成');
        } else toast(res.error || '请先配置 API');
      };
    }
    if ($('#msMcpSurfSwitch')) $('#msMcpSurfSwitch').onclick = () => { cs.mcpSurfEnabled = !cs.mcpSurfEnabled; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msAutoMsgSwitch')) $('#msAutoMsgSwitch').onclick = () => { cs.autoMessage = !cs.autoMessage; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msAutoMsgIntSel')) {
      $('#msAutoMsgIntSel').onchange = () => {
        cs.autoMsgInterval = $('#msAutoMsgIntSel').value;
        A.saveState();
        if (!isGrp && cs.autoMessage && Number(cs.autoMsgInterval) === -1) {
          A.ensureDaytimeAutoPlanForChat(cs, new Date());
          setTimeout(() => { runBackgroundLifeEngineTick().catch(() => {}); }, 200);
        }
        const v = Number(cs.autoMsgInterval);
        toast(v === 0 ? '已设为不间隔（发消息即自动回复）' : (v === -1 ? '已设为全天（随机唤醒与失联焦虑）' : `已设为至少间隔 ${v >= 60 ? `${v / 60} 小时` : `${v} 分钟`}`));
      };
    }
    if ($('#msBgAutoDiarySwitch')) $('#msBgAutoDiarySwitch').onclick = () => { cs.bgAutoDiary = !cs.bgAutoDiary; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msVoiceChatSwitch')) $('#msVoiceChatSwitch').onclick = () => { cs.voiceChat = !cs.voiceChat; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msGenImgSwitch')) $('#msGenImgSwitch').onclick = () => { cs.genImgEnabled = !cs.genImgEnabled; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msShareStickersSwitch')) $('#msShareStickersSwitch').onclick = () => { cs.shareStickers = cs.shareStickers === false; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msVisionSwitch')) $('#msVisionSwitch').onclick = () => { cs.visionEnabled = !cs.visionEnabled; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };

    if ($('#msChatBgBtn')) {
      $('#msChatBgBtn').onclick = () => {
        openModal(`
          <h3>修改聊天背景</h3>
          <div class="field"><label>图片 URL</label><input id="msBgUrlInp" value="${escapeAttr(cs.chatBgUrl && !cs.chatBgUrl.startsWith('data:') ? cs.chatBgUrl : '')}" placeholder="https://..."></div>
          <div class="btn-row">
            <button type="button" class="btn accent" id="msBgUrlSave">应用 URL</button>
            <button type="button" class="btn" id="msBgLocalBtn">选择本地图片</button>
          </div>
        `);
        $('#msBgUrlSave').onclick = () => { cs.chatBgUrl = $('#msBgUrlInp').value.trim(); A.saveState(); closeModal(); renderMsgSettingsSubView({ charId: entId }); toast('聊天背景已更新'); };
        $('#msBgLocalBtn').onclick = () => { closeModal(); $('#msChatBgFile').click(); };
      };
    }
    if ($('#msChatBgFile')) {
      $('#msChatBgFile').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        cs.chatBgUrl = await A.readAndCompressImage(f, 960, 0.84);
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
        toast('聊天背景已更新');
      };
    }
    if ($('#msChatBgClearBtn')) $('#msChatBgClearBtn').onclick = () => { cs.chatBgUrl = ''; A.saveState(); renderMsgSettingsSubView({ charId: entId }); toast('已清除背景'); };
    if ($('#msChatCssSaveBtn')) $('#msChatCssSaveBtn').onclick = () => { cs.chatCss = $('#msChatCssInp').value; A.saveState(); toast('气泡 CSS 美化已应用'); };
    if ($('#msChatCssClearBtn')) $('#msChatCssClearBtn').onclick = () => { cs.chatCss = ''; $('#msChatCssInp').value = ''; A.saveState(); toast('已清空'); };
    if ($('#msChatChromeApply')) $('#msChatChromeApply').onclick = () => { cs.chatChromeCss = $('#msChatChromeCssInp').value; A.saveState(); toast('布局 CSS 已应用'); };
    if ($('#msChatChromeClear')) $('#msChatChromeClear').onclick = () => { cs.chatChromeCss = ''; $('#msChatChromeCssInp').value = ''; A.saveState(); toast('已清空'); };

    const saveCssSlotModal = (kind, code) => {
      if (!String(code || '').trim()) return toast('请先输入 CSS 代码');
      openModal(`
        <h3>存入${kind === 'chrome' ? '布局' : '气泡'}方案</h3>
        <div class="field"><label>方案名称</label><input id="cssSlotNameInp" placeholder="如：樱粉圆角气泡"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="cssSlotSaveBtn">保存</button></div>
      `);
      $('#cssSlotSaveBtn').onclick = () => {
        A.state.chatCssSlots.unshift({ id: uid('cs'), kind, name: $('#cssSlotNameInp').value.trim() || '未命名方案', code });
        A.saveState();
        closeModal();
        renderMsgSettingsSubView({ charId: entId, vaultTab: kind });
      };
    };
    if ($('#msChatCssSaveSlot')) $('#msChatCssSaveSlot').onclick = () => saveCssSlotModal('bubble', $('#msChatCssInp').value);
    if ($('#msChatChromeSaveSlot')) $('#msChatChromeSaveSlot').onclick = () => saveCssSlotModal('chrome', $('#msChatChromeCssInp').value);
    $$('[data-msvault]', $('#svBody')).forEach((b) => {
      b.onclick = () => renderMsgSettingsSubView({ charId: entId, vaultTab: b.dataset.msvault });
    });
    $$('[data-usecss]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const it = A.state.chatCssSlots.find((x) => x.id === b.dataset.usecss);
        if (!it) return;
        if (it.kind === 'chrome') cs.chatChromeCss = it.code;
        else cs.chatCss = it.code;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
        toast(`已套用方案「${it.name}」`);
      };
    });
    $$('[data-delcss]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        A.state.chatCssSlots = A.state.chatCssSlots.filter((x) => x.id !== b.dataset.delcss);
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
      };
    });

    if ($('#msPinSwitch')) $('#msPinSwitch').onclick = () => { cs.pinned = !cs.pinned; cs.pinnedAt = cs.pinned ? Date.now() : 0; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msSpecialCareSwitch')) $('#msSpecialCareSwitch').onclick = () => { cs.specialCare = !cs.specialCare; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msMuteSwitch')) $('#msMuteSwitch').onclick = () => { cs.muted = !cs.muted; A.saveState(); renderMsgSettingsSubView({ charId: entId }); };
    if ($('#msPatBtn')) {
      $('#msPatBtn').onclick = () => {
        openModal(`
          <h3>修改拍一拍文案</h3>
          <div class="field"><label>输入 {{char}} 自动替换为对方名字</label><input id="patTxtInp" value="${escapeAttr(cs.patText || '拍了拍对方')}"></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="patSaveBtn">保存</button></div>
        `);
        $('#patSaveBtn').onclick = () => { cs.patText = $('#patTxtInp').value.trim() || '拍了拍对方'; A.saveState(); closeModal(); renderMsgSettingsSubView({ charId: entId }); };
      };
    }
    if ($('#msMultiBtn')) {
      $('#msMultiBtn').onclick = () => { chatMultiSelect = true; selectedMsgIds.clear(); A.openSubView('messages', { charId: entId }); };
    }
    if ($('#msGoOfflineBtn')) $('#msGoOfflineBtn').onclick = () => A.openSubView('offline', { charId: entId });
    if ($('#msGivePhoneBtn')) {
      $('#msGivePhoneBtn').onclick = () => startCharPhoneTakeover(ch, cs);
    }
    if ($('#msClearMsgsBtn')) {
      $('#msClearMsgsBtn').onclick = () => {
        const label = isGrp ? `群聊「${grp.groupName || '群聊'}」` : `与 ${ch.name}`;
        askConfirm(`确定清空${label}的全部聊天记录吗？`, () => { A.state.chats[entId] = []; A.saveState(); toast('聊天记录已清空'); }, '清空');
      };
    }
    if ($('#msBlockFriendBtn')) {
      $('#msBlockFriendBtn').onclick = () => {
        ch.blockedChat = !ch.blockedChat;
        A.saveState();
        renderMsgSettingsSubView({ charId: entId });
        toast(ch.blockedChat ? `已拉黑 ${ch.name}` : `已解除拉黑 ${ch.name}`);
        if (ch.blockedChat) setTimeout(() => triggerBlockedOutreach(ch, 'user_blocked_chat'), 1200);
      };
    }
    if ($('#msDeleteFriendBtn')) {
      $('#msDeleteFriendBtn').onclick = () => {
        if (isGrp) {
          askConfirm(`确定退出并删除群聊「${grp.groupName || '群聊'}」吗？`, () => {
            A.state.groupChats = (A.state.groupChats || []).filter((x) => x.id !== grp.id);
            delete A.state.chats[grp.id];
            if (activeChatCharId === grp.id) activeChatCharId = '';
            A.saveState();
            A.openSubView('messages');
            toast('已退出群聊');
          }, '退出群聊');
          return;
        }
        askConfirm(`确定删除好友 ${ch.name} 并清空聊天吗？`, () => {
          const recentCtx = allMsgs.slice(-6).map((m) => m.content).join('\n');
          A.state.chats[ch.id] = [];
          ch.contactDeleted = true;
          A.saveState();
          activeChatCharId = '';
          A.openSubView('messages');
          toast(`已删除 ${ch.name}`);
          setTimeout(() => triggerBlockedOutreach(ch, 'user_deleted_friend', recentCtx), 1200);
        }, '删除');
      };
    }
  }

  function setTakeoverIndicator(status) {
    const dot = $('#takeoverDot');
    if (!dot) return;
    dot.classList.remove('active', 'ended');
    if (status === 'active') {
      dot.classList.add('active');
      dot.title = '对方正在操作你的手机';
      dot.onclick = null;
    } else if (status === 'ended') {
      dot.classList.add('ended');
      dot.title = '手机操作已结束（点击隐藏）';
      dot.onclick = () => { dot.classList.remove('ended'); };
    }
  }

  let charPhoneTakeoverRunning = false;
  async function startCharPhoneTakeover(ch, cs) {
    if (!ch) return;
    if (charPhoneTakeoverRunning) return toast('对方正在操作手机中…');
    if (!A.state.api?.url || !A.state.api?.key) return toast('请先在设置里配置 API');
    const u = A.getCurrentUser();
    const msgs = getChatListFor(ch.id);
    charPhoneTakeoverRunning = true;
    setTakeoverIndicator('active');
    const btn = $('#msGivePhoneBtn');
    if (btn) { btn.textContent = '操作中…'; btn.disabled = true; }
    toast(`已把手机交给 ${ch.name}`);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let postChatMsg = '';
    const MAX_TURNS = 6;

    try {
      const momentsSnap = (A.state.moments || []).slice(0, 4).map((m) => `${m.author}:「${(m.text || '').slice(0, 22)}」`).join('；');
      const insSnap = (A.state.insPosts || []).slice(0, 4).map((p) => `${p.title}:「${(p.content || '').slice(0, 20)}」`).join('；');
      const chatsSnap = (A.state.chars || []).filter((c) => c.id !== ch.id).slice(0, 4).map((c) => c.name).join('、');
      const recentChat = msgs.slice(-8).map((m) => `${m.role === 'user' ? (u?.name || '我') : ch.name}:${m.content}`).join('\n');
      const sys = A.buildCharSystemPrompt(ch,
        `你拿到了对方的手机，当前正在后台实时操控屏幕，每轮只能执行 1 个动作，最多 5 轮。\n` +
        `【当前手机概览】\n` +
        `- 其他聊天联系人：${chatsSnap || '无'}\n` +
        `- 卡包总余额：¥${Number(A.state.walletBalance || 0).toFixed(2)} | 纪念日：${(A.state.anniversaries || []).map((a) => a.title).join('、') || '无'}\n` +
        `- 朋友圈：${momentsSnap || '空'} | INS：${insSnap || '空'}\n` +
        `- 书架：${(A.state.fanfics || []).slice(0, 4).map((f) => `《${f.title}》`).join('、') || '空'} | 音乐：${A.state.currentTrack?.title || '未播放'}\n` +
        `- 你们刚才的聊天：\n${recentChat || '刚接过手机'}\n\n` +
        `【可用动作】\n` +
        `1. home_memo (detail=便签内容)\n` +
        `2. home_anniv (target=名称, detail=YYYY-MM-DD)\n` +
        `3. home_letter (detail=信件正文)\n` +
        `4. user_status (target=心情词, detail=正在做的事)\n` +
        `5. wechat_send (target=联系人名字, detail=发的消息或留空偷看)\n` +
        `6. moments_post (detail=朋友圈正文)\n` +
        `7. moments_react (target=作者名, detail=评论内容或空)\n` +
        `8. ins_post (detail=INS配文)\n` +
        `9. ins_dm (detail=私信内容)\n` +
        `10. send_sms (detail=短信正文)\n` +
        `11. play_music (target=歌名)\n` +
        `12. read_novel (target=书名)\n` +
        `13. check_album (查看相册)\n` +
        `14. check_wallet (查看卡包)\n` +
        `15. transfer_self (detail=转给对方金额数字)\n` +
        `16. check_map (查看城市足迹地图)\n` +
        `17. finish (结束把手机还回去)\n\n` +
        `每轮严格只返回 JSON 对象：\n` +
        `{"action":"动作名","target":"","detail":"","narration":"15字内动作短述","done":false,"shouldMessage":true,"chatMessage":"done为true时还回手机发给对方的话"}`,
        '',
        ch.id,
        { skipChatProtocol: true }
      );
      const turnHistory = [{ role: 'user', content: '（手机已解锁交到你手里，请决定先打开哪里）' }];

      const goHomePage = (pg) => {
        const layer = $('#subViewLayer');
        if (layer) layer.hidden = true;
        if ($('#svBody')) { $('#svBody').innerHTML = ''; $('#svBody').classList.remove('chat-mode'); }
        A.currentSubView = null;
        if (typeof A.goToPage === 'function') A.goToPage(pg, true);
      };

      const ensureLiveCursor = () => {
        const scr = $('#phoneScreen');
        if (!scr) return null;
        let cur = scr.querySelector('#takeoverLiveCursor');
        if (!cur) {
          cur = document.createElement('div');
          cur.id = 'takeoverLiveCursor';
          cur.className = 'cphone-live-cursor';
          cur.style.left = '50%';
          cur.style.top = '50%';
          cur.style.opacity = '0';
          scr.appendChild(cur);
        }
        return cur;
      };

      const pulseLiveCursorAt = async (selectorOrNull) => {
        const scr = $('#phoneScreen');
        const cur = ensureLiveCursor();
        if (!scr || !cur) return;
        const sr = scr.getBoundingClientRect();
        const el = selectorOrNull ? scr.querySelector(selectorOrNull) : null;
        if (el) {
          const er = el.getBoundingClientRect();
          cur.style.opacity = '1';
          cur.style.left = `${Math.max(20, Math.min(sr.width - 20, Math.round(er.left - sr.left + er.width / 2)))}px`;
          cur.style.top = `${Math.max(30, Math.min(sr.height - 30, Math.round(er.top - sr.top + er.height / 2)))}px`;
        } else {
          cur.style.opacity = '1';
          cur.style.left = `${Math.round(sr.width * (0.28 + Math.random() * 0.44))}px`;
          cur.style.top = `${Math.round(sr.height * (0.3 + Math.random() * 0.4))}px`;
        }
        await sleep(320);
        cur.classList.add('tap');
        await sleep(180);
        cur.classList.remove('tap');
      };

      for (let stepIdx = 0; stepIdx < MAX_TURNS; stepIdx++) {
        const res = await A.callAI(sys, turnHistory, 360, { pxAnim: false });
        if (!res.ok || !res.text) break;
        const jm = res.text.match(/\{[\s\S]*\}/);
        let cmd = null;
        try { if (jm) cmd = JSON.parse(jm[0]); } catch (_) {}
        if (!cmd) break;
        const act = String(cmd.action || '').trim();
        const target = String(cmd.target || '').trim();
        const detail = String(cmd.detail || '').trim();
        const narration = String(cmd.narration || '').trim() || `操作 ${act}`;
        if (act === 'finish' || cmd.done === true) {
          postChatMsg = cmd.shouldMessage !== false ? String(cmd.chatMessage || '').trim() : '';
          break;
        }
        toast(`${ch.name}：${narration}`);
        let observation = '操作已执行。';
        if (act === 'home_memo') {
          goHomePage(0);
          await pulseLiveCursorAt('#hcMemoCard');
          if (detail) A.state.stickyNote = detail;
          A.saveState();
          observation = `打开首页并更新备忘为：「${A.state.stickyNote || detail}」`;
        } else if (act === 'home_anniv') {
          goHomePage(3);
          await pulseLiveCursorAt('#annivEntryCard');
          if (!Array.isArray(A.state.anniversaries)) A.state.anniversaries = [];
          const newAn = { id: uid('an'), title: target || `${ch.name} 记下的日子`, date: /^\d{4}-\d{2}-\d{2}$/.test(detail) ? detail : dateISO() };
          A.state.anniversaries.unshift(newAn);
          A.state.activeAnniversaryId = newAn.id;
          A.saveState();
          if (typeof A.syncAllUI === 'function') A.syncAllUI(true);
          observation = `新增纪念日「${newAn.title} (${newAn.date})」`;
        } else if (act === 'home_letter') {
          goHomePage(2);
          await pulseLiveCursorAt('#letterHomeCard');
          if (!Array.isArray(A.state.letters)) A.state.letters = [];
          A.state.letters.unshift({ id: uid('lt'), type: 'sent', from: u?.name || '我', to: ch.name, toId: ch.id, date: monthDay(), content: detail || '记得想我。' });
          A.saveState();
          observation = `通过首页信箱写了封信：「${detail || '记得想我。'}」`;
        } else if (act === 'user_status') {
          goHomePage(2);
          await pulseLiveCursorAt('#editUserStatusBtn');
          if (u) {
            if (target) u.spritePose = target;
            if (detail) u.doing = detail;
            A.saveState();
          }
          observation = `更新了对方主页状态（${u?.doing || target}）`;
        } else if (act === 'wechat_send') {
          const peer = (A.state.chars || []).find((c) => target && c.name.includes(target)) || ch;
          const pList = getChatListFor(peer.id);
          A.openSubView('messages', { charId: peer.id });
          await pulseLiveCursorAt('#wxMsgInput');
          if (detail) {
            pList.push({ id: uid('m'), role: 'user', content: detail, time: nowHM(), ts: Date.now() });
            A.saveState();
            A.openSubView('messages', { charId: peer.id });
          }
          const snap = pList.slice(-3).map((m) => `${m.role === 'user' ? (u?.name || '我') : peer.name}:${m.content.slice(0, 20)}`).join('；');
          observation = `打开了与 ${peer.name} 的微信聊天（${snap || '空'}）`;
        } else if (act === 'moments_post') {
          if (!Array.isArray(A.state.moments)) A.state.moments = [];
          A.state.moments.unshift({ id: uid('mom'), author: u?.name || '我', avatar: u?.avatar || '', text: detail || `${ch.name} 路过留下一条动态`, time: `${monthDay()} ${nowHM()}`, likes: 0, liked: false, comments: [] });
          A.saveState(); A.openSubView('moments');
          await pulseLiveCursorAt('#momNewBtn');
          observation = `发了一条朋友圈：「${detail}」`;
        } else if (act === 'moments_react') {
          const m = (A.state.moments || []).find((x) => target && (x.author || '').includes(target)) || (A.state.moments || [])[0];
          if (m) {
            m.liked = true; m.likes = (m.likes || 0) + 1;
            if (detail) { if (!Array.isArray(m.comments)) m.comments = []; m.comments.push({ author: u?.name || '我', text: detail }); }
            A.saveState();
          }
          A.openSubView('moments');
          await pulseLiveCursorAt('[data-mlike]');
          observation = m ? `点赞了 ${m.author} 的朋友圈${detail ? `并评论「${detail}」` : ''}` : '朋友圈暂无动态';
        } else if (act === 'ins_post') {
          if (!Array.isArray(A.state.insPosts)) A.state.insPosts = [];
          A.state.insPosts.unshift({ id: uid('ins'), authorId: u?.id || 'user_me', title: u?.name || '我', content: detail || '借用手机发一条动态', loc: A.state.userCity || '', time: nowHM(), likes: 1, liked: false, comments: [] });
          A.saveState(); A.openSubView('community');
          await pulseLiveCursorAt('#svBody');
          observation = `在 INS 发布了：「${detail}」`;
        } else if (act === 'ins_dm') {
          if (!A.state.insDms) A.state.insDms = {};
          if (!Array.isArray(A.state.insDms[ch.id])) A.state.insDms[ch.id] = [];
          if (detail) A.state.insDms[ch.id].push({ isMe: true, text: detail });
          A.saveState(); A.openSubView('community');
          await pulseLiveCursorAt('#svBody');
          observation = `在 INS 私信发送了：「${detail}」`;
        } else if (act === 'send_sms') {
          if (!Array.isArray(A.state.smsMessages)) A.state.smsMessages = [];
          if (detail) A.state.smsMessages.unshift({ id: uid('sms'), dir: 'out', peerId: ch.id, peerName: ch.name, phone: ch.phoneNum || '13800100816', body: detail, time: `${monthDay()} ${nowHM()}` });
          A.saveState(); A.openSubView('smsapp');
          await pulseLiveCursorAt('#svBody');
          observation = `发了一条短信：「${detail}」`;
        } else if (act === 'play_music') {
          A.openSubView('music');
          await pulseLiveCursorAt('#svBody');
          observation = `切到音乐界面听歌${target ? `（搜：${target}）` : ''}`;
        } else if (act === 'read_novel') {
          A.openSubView('fanfic');
          await pulseLiveCursorAt('#svBody');
          const bk = (A.state.fanfics || []).find((f) => target && f.title.includes(target)) || (A.state.fanfics || [])[0];
          observation = bk ? `翻了翻书架上的《${bk.title}》` : '打开了书架';
        } else if (act === 'check_album') {
          A.openSubView('album');
          await pulseLiveCursorAt('#svBody');
          observation = '翻看了记忆相册';
        } else if (act === 'check_wallet') {
          A.openSubView('wallet');
          await pulseLiveCursorAt('#svBody');
          observation = `查看了卡包，当前余额 ¥${Number(A.state.walletBalance || 0).toFixed(2)}`;
        } else if (act === 'transfer_self') {
          const amt = Math.min(520, Math.max(1, parseFloat(detail) || 52));
          A.state.walletBalance = Number(A.state.walletBalance || 0) + amt;
          if (A.state.bankCards?.[0]) A.state.bankCards[0].balance = Number(A.state.bankCards[0].balance || 0) + amt;
          A.state.walletLogs.unshift({ id: uid('wl'), delta: amt, reason: `${ch.name} 悄悄转入零花钱`, time: `${monthDay()} ${nowHM()}` });
          A.saveState(); A.openSubView('wallet');
          await pulseLiveCursorAt('#svBody');
          observation = `往卡包转了 ¥${amt.toFixed(2)}`;
        } else if (act === 'check_map') {
          A.openSubView('map');
          await pulseLiveCursorAt('#svBody');
          observation = `查看了足迹地图（${A.state.userCity || '当前城市'}）`;
        }
        A.syncAllUI();
        await sleep(1050);
        turnHistory.push({ role: 'assistant', content: res.text });
        turnHistory.push({ role: 'user', content: `【屏幕实时反馈】${observation}\n请决定下一步动作，或设 "done": true 结束操作。` });
        if (stepIdx === MAX_TURNS - 1 && cmd.chatMessage) postChatMsg = String(cmd.chatMessage).trim();
      }
      const curEl = $('#phoneScreen')?.querySelector('#takeoverLiveCursor');
      if (curEl) curEl.remove();
      if (postChatMsg) {
        postChatMsg.split(/\|\|\|+|\r?\n+/).map((x) => x.trim()).filter(Boolean).forEach((seg) => {
          msgs.push({ id: uid('m'), role: 'assistant', content: seg, time: nowHM(), ts: Date.now() });
        });
        A.saveState();
      }
      setTakeoverIndicator('ended');
      A.openSubView('messages', { charId: ch.id });
    } finally {
      const curEl = $('#phoneScreen')?.querySelector('#takeoverLiveCursor');
      if (curEl) curEl.remove();
      charPhoneTakeoverRunning = false;
      if (btn) { btn.textContent = '交给 TA'; btn.disabled = false; }
    }
  }

  async function triggerBlockedOutreach(ch, eventKind, recentCtx = '') {
    if (!ch || !A.state.api?.url || !A.state.api?.key) return;
    const now = Date.now();
    if (ch._lastOutreachAt && now - ch._lastOutreachAt < 25000) return;
    ch._lastOutreachAt = now;
    const u = A.getCurrentUser();
    const kindDesc = eventKind === 'user_deleted_friend' ? `${u?.name || '对方'}刚刚把你从好友列表中删除了` : `${u?.name || '对方'}刚刚在聊天里把你拉黑了`;
    const sys = A.buildCharSystemPrompt(ch, `【突发状况】${kindDesc}。最近聊天：\n${recentCtx || '（无）'}\n请根据性格决定是否通过短信（sms）、INS私信（ins）或暂不联系（none）回应。严格返回JSON：{"channel":"sms|ins|none","text":"想说的话（60字内）"}`, '', ch.id, { skipChatProtocol: true });
    const res = await A.callAI(sys, [{ role: 'user', content: kindDesc }], 200, { pxAnim: false });
    if (!res.ok || !res.text) return;
    const m = res.text.match(/\{[\s\S]*\}/);
    let parsed = null;
    try { if (m) parsed = JSON.parse(m[0]); } catch (_) {}
    const channel = String(parsed?.channel || '').toLowerCase();
    const txt = String(parsed?.text || '').trim();
    if (!txt || channel === 'none') return;
    if (channel === 'ins') {
      if (!A.state.insDms) A.state.insDms = {};
      if (!Array.isArray(A.state.insDms[ch.id])) A.state.insDms[ch.id] = [];
      A.state.insDms[ch.id].push({ isMe: false, text: txt });
      A.saveState();
      A.notifyAppMessage({ appView: 'community', appLabel: 'INS', title: ch.name, body: txt, avatarEntity: ch });
    } else {
      if (!Array.isArray(A.state.smsMessages)) A.state.smsMessages = [];
      A.state.smsMessages.unshift({ id: uid('sms'), dir: 'in', peerId: ch.id, peerName: ch.name, phone: ch.phoneNum || '13800100816', body: txt, time: `${monthDay()} ${nowHM()}` });
      A.saveState();
      A.notifyAppMessage({ appView: 'smsapp', appLabel: '短信', title: ch.name, body: txt, avatarEntity: ch });
    }
  }

  function isCharBusyNow(ch, basePeekChance = 0) {
    if (!ch) return false;
    const now = Date.now();
    const explicitBusyActive = Number(ch.busyUntil || 0) > now;
    const hasPendingBusyTask = Array.isArray(A.state.scheduledTasks) && A.state.scheduledTasks.some((t) => t && t.charId === ch.id && t.status === 'pending' && Number(t.dueAt) > now && /忙完|回来|稍后|睡醒|下班|下课/.test(String(t.title || '')));
    const explicitMoodBusy = /睡觉|休息中|开会中|开车中|洗澡中|正忙|勿扰/.test(String(ch.moodState || ''));
    if (explicitBusyActive || hasPendingBusyTask || explicitMoodBusy) {
      if (basePeekChance > 0 && Math.random() < basePeekChance) return false;
      return true;
    }
    return A.isCharBusyAway(ch, basePeekChance);
  }

  function openUserFrameModal(onSaved) {
    const u = A.getCurrentUser();
    if (!u) return;
    let tempFrame = u.avatarFrame || '';
    openModal(`
      <h3>我的头像框</h3>
      <div style="display:flex;align-items:center;gap:14px;margin:8px 0 12px;">
        <div class="ms-avatar-box ${tempFrame ? 'has-frame' : ''}" style="width:62px;height:62px;margin:6px;flex:none;">
          <div class="ms-av-in">${A.avatarHtml(u)}</div>
          <img class="ms-av-frame" id="usFrameLivePreview" src="" alt="" style="display:none;">
        </div>
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;font-size:10.5px;">
          <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>缩放</span><input id="usFrameScale" type="range" min="95" max="180" value="${Number(u.frameScale) || 126}" style="width:110px;"></label>
          <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>左右</span><input id="usFrameX" type="range" min="-20" max="20" value="${Number(u.frameX) || 0}" style="width:110px;"></label>
          <label style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><span>上下</span><input id="usFrameY" type="range" min="-20" max="20" value="${Number(u.frameY) || 0}" style="width:110px;"></label>
        </div>
      </div>
      <div class="field"><label>头像框图片 URL（透明底 PNG/SVG 效果最佳）</label><input id="usFrameUrlInp" placeholder="https://..." value="${escapeAttr(u.avatarFrame && !u.avatarFrame.startsWith('data:') ? u.avatarFrame : '')}"></div>
      <div class="btn-row" style="align-items:center;">
        <button class="btn" id="usFrameUploadBtn" type="button">上传</button>
        <button class="btn" id="usFrameResetAdjBtn" type="button">复位</button>
        <button class="bare-del-btn" id="usFrameClearBtn" type="button" title="移除头像框" aria-label="移除头像框">${ICONS.trash}</button>
        <button type="button" class="btn accent" id="usFrameSaveBtn" style="margin-left:auto;">保存</button>
        <input type="file" id="usFrameFileInput" accept="image/*" hidden>
      </div>
    `);
    const refreshUserFramePreview = () => {
      const img = $('#usFrameLivePreview');
      const box = img?.closest('.ms-avatar-box');
      if (box) box.classList.toggle('has-frame', !!tempFrame);
      if (!img) return;
      if (!tempFrame) { img.style.display = 'none'; img.src = ''; return; }
      const sc = Number($('#usFrameScale')?.value) || 126;
      const fx = Number($('#usFrameX')?.value) || 0;
      const fy = Number($('#usFrameY')?.value) || 0;
      img.src = tempFrame;
      img.style.cssText = `display:block;width:${sc}%;height:${sc}%;left:calc(50% + ${fx}px);top:calc(50% + ${fy}px);transform:translate(-50%,-50%);`;
    };
    refreshUserFramePreview();
    ['usFrameScale', 'usFrameX', 'usFrameY'].forEach((id) => {
      if ($('#' + id)) $('#' + id).oninput = refreshUserFramePreview;
    });
    if ($('#usFrameUrlInp')) {
      $('#usFrameUrlInp').oninput = (e) => { tempFrame = e.target.value.trim(); refreshUserFramePreview(); };
    }
    $('#usFrameResetAdjBtn').onclick = () => {
      $('#usFrameScale').value = 126;
      $('#usFrameX').value = 0;
      $('#usFrameY').value = 0;
      refreshUserFramePreview();
    };
    $('#usFrameUploadBtn').onclick = () => { $('#usFrameFileInput').value = ''; $('#usFrameFileInput').click(); };
    $('#usFrameFileInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const rawUrl = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = (ev) => resolve(ev.target.result || '');
        r.readAsDataURL(f);
      });
      if (f.size <= 512 * 1024 && /png|webp|gif|svg/i.test(f.type || f.name || '')) {
        tempFrame = rawUrl;
      } else {
        tempFrame = await A.readAndCompressImage(f, 400, 0.9, true);
      }
      if ($('#usFrameUrlInp')) $('#usFrameUrlInp').value = '';
      refreshUserFramePreview();
      toast('头像框已加载');
    };
    $('#usFrameClearBtn').onclick = () => {
      tempFrame = '';
      if ($('#usFrameUrlInp')) $('#usFrameUrlInp').value = '';
      refreshUserFramePreview();
      toast('已移除');
    };
    $('#usFrameSaveBtn').onclick = () => {
      const urlVal = ($('#usFrameUrlInp')?.value || '').trim();
      if (urlVal) tempFrame = urlVal;
      u.avatarFrame = tempFrame;
      u.frameScale = Number($('#usFrameScale')?.value) || 126;
      u.frameX = Number($('#usFrameX')?.value) || 0;
      u.frameY = Number($('#usFrameY')?.value) || 0;
      A.saveState(true);
      A.syncAllUI(true);
      closeModal();
      if (typeof onSaved === 'function') onSaved();
      toast('头像框已保存');
    };
  }

  function chatAvatarWithFrameHtml(ent) {
    if (!ent) return '<div class="cm-av-in">?</div>';
    const hasFrame = !!ent.avatarFrame;
    const frameHtml = hasFrame
      ? `<img class="cm-av-frame" src="${escapeAttr(ent.avatarFrame)}" style="width:${ent.frameScale || 126}%;height:${ent.frameScale || 126}%;left:calc(50% + ${ent.frameX || 0}px);top:calc(50% + ${ent.frameY || 0}px);transform:translate(-50%,-50%);" alt="">`
      : '';
    return `<div class="cm-av-in">${A.avatarHtml(ent)}</div>${frameHtml}`;
  }

  async function speakCharVoice(ch, rawText) {
    const clean = String(rawText || '').replace(/^\[?(?:VOICEMSG|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*/i, '').replace(/\]$/, '').trim();
    if (!clean) return;
    const cs = ch ? getChatSettingsFor(ch.id) : null;
    if (cs && cs.voiceChat === false) return;
    const vList = Array.isArray(A.state.voiceProfiles) ? A.state.voiceProfiles : [];
    const vp = (cs?.voiceProfileId ? vList.find((v) => v.id === cs.voiceProfileId) : null)
      || vList.find((v) => v.id === A.state.activeVoiceProfileId)
      || vList[0];
    if (vp && vp.url && vp.key) {
      try {
        const resp = await fetch(vp.url.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${vp.key.trim()}` },
          body: JSON.stringify({ model: vp.model || 'tts-1', input: clean, voice: vp.voice || vp.model || 'alloy' })
        });
        if (resp.ok) {
          const blob = await resp.blob();
          const u = URL.createObjectURL(blob);
          if (window._ovoVoiceAudio) { try { window._ovoVoiceAudio.pause(); } catch (_) {} }
          const a = new Audio(u);
          window._ovoVoiceAudio = a;
          a.onended = () => URL.revokeObjectURL(u);
          a.play().catch(() => {});
          return;
        }
      } catch (_) {}
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const ut = new SpeechSynthesisUtterance(clean);
        ut.lang = 'zh-CN';
        window.speechSynthesis.speak(ut);
      } catch (_) {}
    }
  }

  async function generateChatMoodImage(ch, cs, promptTxt, msgs) {
    if (!ch || !promptTxt || !cs?.genImgEnabled) return;
    const iList = Array.isArray(A.state.imgProfiles) ? A.state.imgProfiles : [];
    const ip = (cs.imgProfileId ? iList.find((x) => x.id === cs.imgProfileId) : null)
      || iList.find((x) => x.id === A.state.activeImgProfileId)
      || iList[0];
    const baseUrl = String(ip?.url || A.state.api?.url || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
    const apiKey = String(ip?.key || A.state.api?.key || '').trim();
    const imgModel = String(ip?.model || 'dall-e-3').trim();
    if (!baseUrl || !apiKey) return;
    const imgEndpoint = /\/images\/generations$/i.test(baseUrl)
      ? baseUrl
      : (/\/v\d+$/i.test(baseUrl) ? `${baseUrl}/images/generations` : `${baseUrl}/v1/images/generations`);
    try {
      const resp = await fetch(imgEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model: imgModel, prompt: promptTxt, n: 1, size: '1024x1024' })
      });
      if (!resp.ok) return;
      const data = await resp.json().catch(() => ({}));
      const first = data?.data?.[0];
      const imgUrl = first?.url || (first?.b64_json ? `data:image/png;base64,${first.b64_json}` : '');
      if (imgUrl && Array.isArray(msgs)) {
        msgs.push({ id: uid('m'), role: 'assistant', type: 'image', image: imgUrl, content: `[图片] ${promptTxt}`, time: nowHM(), ts: Date.now() });
        A.saveState();
        if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
      }
    } catch (_) {}
  }

  function applyCharProtocolTags(ch, cs, rawText, msgs, opts = {}) {
    let text = String(rawText || '')
      .replace(/^\s*(?:\[\s*)?(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*·\s*距上一条间隔[^\]]+)?(?:\s*\])?\s*/g, '')
      .trim();
    const batchId = opts.batchId || '';
    const u = A.getCurrentUser();
    const moodM = text.match(/\[SET_MOOD:([^\]]+)\]/i);
    if (moodM) {
      const ps = moodM[1].split('|').map((x) => x.trim());
      if (ps[0]) { ch.moodState = ps[0]; ch.moodCleared = false; }
      const mins = parseInt(ps[1], 10);
      if (mins > 0 && /睡|休息|开会|上课|开车|洗澡|忙|加班|勿扰|离开/.test(ps[0] || '')) {
        ch.busyUntil = Date.now() + Math.min(480, mins) * 60000;
      } else if (ps[0] && !/睡|休息|开会|上课|开车|洗澡|忙|加班|勿扰|离开/.test(ps[0])) {
        ch.busyUntil = 0;
      }
      text = text.replace(/\[SET_MOOD:[^\]]+\]/gi, '').trim();
    }
    const schedM = text.match(/\[SCHEDULE_EVENT:([^\]]+)\]/i);
    if (schedM) {
      const ps = schedM[1].split('|').map((x) => x.trim());
      const dueAt = A.parseCharScheduleDueAt(ps[0]);
      const title = (ps[1] || ps[0] || '约定提醒').slice(0, 18);
      const presetBody = ps[2] || `刚才说好的「${title}」，我来找你啦。`;
      const kind = /call|电话|来电/i.test(ps[3] || '') ? 'call' : 'msg';
      if (!Array.isArray(A.state.scheduledTasks)) A.state.scheduledTasks = [];
      A.state.scheduledTasks.push({ id: uid('stask'), batchId, chatId: ch.id, charId: ch.id, timeExpr: ps[0], title, presetBody, kind, priority: 1, dueAt, status: 'pending', createdAt: Date.now() });
      if (!Array.isArray(A.state.schedules)) A.state.schedules = [];
      const dd = new Date(dueAt);
      const hm = `${String(dd.getHours()).padStart(2, '0')}:${String(dd.getMinutes()).padStart(2, '0')}`;
      A.state.schedules.unshift({ id: uid('sch'), batchId, charId: ch.id, date: dateISO(dd), time: hm, title, note: `对话新增：${presetBody.slice(0, 36)}`, fromChat: true, done: false });
      text = text.replace(/\[SCHEDULE_EVENT:[^\]]+\]/gi, '').trim();
    }
    const nextM = text.match(/\[NEXT_AUTO:(\d+)\]/i);
    if (nextM) {
      cs._nextAutoAt = Date.now() + Math.max(2, parseInt(nextM[1], 10)) * 60000;
      text = text.replace(/\[NEXT_AUTO:\d+\]/gi, '').trim();
    }
    if (/\[SKIP_AUTO\]/i.test(text)) {
      text = text.replace(/\[SKIP_AUTO\]/gi, '').trim();
      if (!text) return { skip: true, text: '' };
    }
    const diaryM = text.match(/\[WRITE_DIARY:([^\]]+)\]/i);
    if (diaryM) {
      const ps = diaryM[1].split('|').map((x) => x.trim());
      if (!Array.isArray(A.state.diaries)) A.state.diaries = [];
      A.state.diaries.unshift({ id: uid('dy'), author: ch.name, date: `${monthDay()} ${nowHM()}`, title: ps[0] || `${monthDay()} 随记`, content: ps.slice(1).join(' ') || ps[0] });
      text = text.replace(/\[WRITE_DIARY:[^\]]+\]/gi, '').trim();
    }
    const momM = text.match(/\[POST_MOMENT:([^\]]+)\]/i);
    if (momM) {
      if (!Array.isArray(A.state.moments)) A.state.moments = [];
      A.state.moments.unshift({ id: uid('mom'), author: ch.name, avatar: ch.avatar || '', text: momM[1].trim(), time: `今天 ${nowHM()}`, likes: 0, liked: false, comments: [] });
      text = text.replace(/\[POST_MOMENT:[^\]]+\]/gi, '').trim();
    }
    const insM = text.match(/\[POST_INS:([^\]]+)\]/i);
    if (insM) {
      if (!Array.isArray(A.state.insPosts)) A.state.insPosts = [];
      A.state.insPosts.unshift({ id: uid('ins'), authorId: ch.id, title: ch.name, content: insM[1].trim(), loc: A.state.userCity || '', time: nowHM(), likes: 0, liked: false, comments: [] });
      text = text.replace(/\[POST_INS:[^\]]+\]/gi, '').trim();
    }
    const evalM = text.match(/\[PRIVATE_EVAL:([^\]]+)\]/i);
    if (evalM) {
      ch.privateEval = evalM[1].trim();
      ch.privateEvalTime = `${monthDay()} ${nowHM()}`;
      text = text.replace(/\[PRIVATE_EVAL:[^\]]+\]/gi, '').trim();
    }
    const passM = text.match(/\[PHONE_PASS:([^\]]+)\]/i);
    if (passM) {
      const ps = passM[1].split('|').map((x) => x.trim());
      if (/^(CLEAR|NONE|OFF|取消|关闭)$/i.test(ps[0])) { ch.phonePasscode = ''; ch.phonePassHint = ''; }
      else {
        const digits = ps[0].replace(/\D/g, '').slice(0, 4);
        if (digits.length === 4) { ch.phonePasscode = digits; ch.phonePassHint = ps[1] || ch.phonePassHint || ''; }
      }
      text = text.replace(/\[PHONE_PASS:[^\]]+\]/gi, '').trim();
    }
    const actM = text.match(/\[PHONE_ACT:([^\]]+)\]/i);
    if (actM) {
      const ps = actM[1].split('|').map((x) => x.trim());
      const appKey = ['memo', 'browser', 'album', 'shopping'].includes((ps[0] || '').toLowerCase()) ? ps[0].toLowerCase() : 'memo';
      if (!A.state.charPhoneData) A.state.charPhoneData = {};
      if (!A.state.charPhoneData[ch.id]) A.state.charPhoneData[ch.id] = { memo: [], browser: [], album: [], shopping: [] };
      A.state.charPhoneData[ch.id][appKey].unshift({ id: uid('cpa'), fromAi: true, title: ps[1] || '记录', body: ps[2] || ps[1] || '', time: nowHM() });
      ch.lastPhoneActivity = `刚操作了${appKey}`;
      ch.lastPhoneActivityAt = Date.now();
      A.state.pendingHiddenPhonePeek = {
        charId: ch.id,
        charName: ch.name,
        app: appKey === 'memo' ? 'notes' : (appKey === 'album' ? 'photos' : appKey),
        title: ps[1] || '记录',
        body: ps[2] || ps[1] || '',
        steps: [
          `切进「${appKey}」界面`,
          `浏览「${ps[1] || appKey}」`,
          `写下记录：${(ps[2] || ps[1] || '').slice(0, 24)}`
        ],
        createdAt: Date.now()
      };
      text = text.replace(/\[PHONE_ACT:[^\]]+\]/gi, '').trim();
    }
    const peekM = text.match(/\[PHONE_PEEK:([^\]]+)\]/i);
    if (peekM) {
      const ps = peekM[1].split('|').map((x) => x.trim());
      const statusRaw = (ps[0] || '').toLowerCase();
      const isCaught = statusRaw === 'caught' ? true : (statusRaw === 'peeked' ? false : (Math.random() < 0.45));
      const appRaw = (ps[1] || 'memo').toLowerCase();
      const appKey = ['memo', 'browser', 'album', 'shopping'].includes(appRaw) ? appRaw : 'memo';
      const peekTitle = (ps[2] || `${ch.name} 的手机屏幕`).slice(0, 28);
      const peekBody = ps[3] || ps[2] || '屏幕正停留在刚才的应用里';
      const peekSteps = (ps[4] || '').split('>').map((x) => x.trim()).filter(Boolean);
      if (!A.state.charPhoneData) A.state.charPhoneData = {};
      if (!A.state.charPhoneData[ch.id]) A.state.charPhoneData[ch.id] = { memo: [], browser: [], album: [], shopping: [] };
      A.state.charPhoneData[ch.id][appKey].unshift({ id: uid('cpp'), fromAi: true, title: peekTitle, body: peekBody, time: nowHM() });
      const mappedApp = appKey === 'memo' ? 'notes' : (appKey === 'album' ? 'photos' : appKey);
      const replayObj = {
        charId: ch.id,
        charName: ch.name,
        app: mappedApp,
        title: peekTitle,
        body: peekBody,
        steps: peekSteps.length ? peekSteps : [`切进「${appKey}」`, `查看「${peekTitle}」`, `更新了记录：${peekBody.slice(0, 24)}`],
        caught: isCaught,
        createdAt: Date.now()
      };
      if (isCaught) {
        setTimeout(() => showPhonePeekCaughtModal(ch, replayObj), 320);
      } else {
        A.state.pendingHiddenPhonePeek = replayObj;
      }
      text = text.replace(/\[PHONE_PEEK:[^\]]+\]/gi, '').trim();
    }
    const locMoveM = text.match(/\[LOC_MOVE:([^\]]+)\]/i);
    if (locMoveM) {
      const ps = locMoveM[1].split('|').map((x) => x.trim());
      if (!A.state.charLocations) A.state.charLocations = {};
      const prev = A.state.charLocations[ch.id] || {};
      A.state.charLocations[ch.id] = { ...prev, charId: ch.id, charName: ch.name, locName: ps[0] || prev.locName, updatedAt: Date.now() };
      text = text.replace(/\[LOC_MOVE:[^\]]+\]/gi, '').trim();
    }
    const locM = text.match(/\[LOC_SHARE_ACCEPT:([^\]]+)\]/i);
    if (locM) {
      const locName = locM[1].split('|')[0].trim() || A.state.userCity || '当前城市';
      if (!A.state.charLocations) A.state.charLocations = {};
      const prevCl = A.state.charLocations[ch.id] || {};
      A.state.charLocations[ch.id] = { ...prevCl, charId: ch.id, charName: ch.name, locName, sharedByInvite: true, updatedAt: Date.now() };
      const pendingInvite = [...(msgs || [])].reverse().find((m) => m.type === 'loc_share_invite' && m.status === 'pending');
      if (pendingInvite) pendingInvite.status = 'accepted';
      text = text.replace(/\[LOC_SHARE_ACCEPT:[^\]]+\]/gi, '').trim();
    }
    const fcM = text.match(/\[FAMILY_CARD:([^\]]+)\]/i);
    if (fcM) {
      const ps = fcM[1].split('|').map((x) => x.trim());
      const isUnlim = /unlimited|无限/i.test(ps[0]);
      const amt = isUnlim ? 0 : Math.max(100, parseFloat(ps[0]) || 520);
      if (!A.state.bankCards.some((c) => c.isFamily && c.partnerId === ch.id)) {
        A.state.bankCards.unshift({ id: uid('fc'), isFamily: true, name: `${ch.name} · 亲情卡`, bank: '亲情共管卡', partnerId: ch.id, partnerName: ch.name, number: `6228 **** ${String(Math.floor(1000 + Math.random() * 8999))}`, balance: amt, unlimited: isUnlim, events: [] });
      }
      text = text.replace(/\[FAMILY_CARD:[^\]]+\]/gi, '').trim();
    }
    const fcSpendM = text.match(/\[FAMILY_SPEND:([^\]]+)\]/i);
    if (fcSpendM) {
      const ps = fcSpendM[1].split('|').map((x) => x.trim());
      const amt = Math.max(1, parseFloat(ps[0]) || 28);
      const card = A.state.bankCards.find((c) => c.isFamily && c.partnerId === ch.id);
      if (card && (card.unlimited || card.balance >= amt)) {
        if (!card.unlimited) card.balance = Math.max(0, card.balance - amt);
        if (!Array.isArray(card.events)) card.events = [];
        card.events.unshift({ kind: 'spend', amount: amt, desc: `${ch.name} · ${ps[1] || '消费'}`, time: `${monthDay()} ${nowHM()}` });
        A.state.walletLogs.unshift({ id: uid('wl'), delta: -amt, reason: `${ch.name} 刷亲情卡(${ps[1] || '消费'})`, time: `${monthDay()} ${nowHM()}` });
      }
      text = text.replace(/\[FAMILY_SPEND:[^\]]+\]/gi, '').trim();
    }
    const fcDepM = text.match(/\[FAMILY_DEPOSIT:([^\]]+)\]/i);
    if (fcDepM) {
      const amt = Math.max(1, parseFloat(fcDepM[1]) || 100);
      const card = A.state.bankCards.find((c) => c.isFamily && c.partnerId === ch.id);
      if (card) {
        card.balance = Number(card.balance || 0) + amt;
        if (!Array.isArray(card.events)) card.events = [];
        card.events.unshift({ kind: 'deposit', amount: amt, desc: `${ch.name} 存入`, time: `${monthDay()} ${nowHM()}` });
      }
      text = text.replace(/\[FAMILY_DEPOSIT:[^\]]+\]/gi, '').trim();
    }
    const callM = text.match(/\[CALLME:([^\]]*)\]/i);
    if (callM) {
      text = text.replace(/\[CALLME:[^\]]*\]/gi, '').trim();
      setTimeout(() => { if (!ch.blockedPhone && !ch.blockedByCharPhone) openChatVoiceCallModal(ch); }, 700);
    }
    const voiceM = text.match(/\[(?:VOICEMSG|VOICE|语音消息|语音)[:：]([^\]]+)\]/i);
    if (voiceM) {
      const vTxt = voiceM[1].trim();
      msgs.push({ id: uid('m'), role: 'assistant', type: 'voicemsg', content: vTxt, time: nowHM(), ts: Date.now() });
      if (cs?.voiceChat) speakCharVoice(ch, vTxt);
      text = text.replace(/\[(?:VOICEMSG|VOICE|语音消息|语音)[:：][^\]]+\]/gi, '').trim();
    }
    const genImgM = text.match(/\[(?:GEN_IMG|SEND_IMG|DRAW|IMG|生图|图片)[:：]([^\]]+)\]/i);
    if (genImgM) {
      const imgPrompt = genImgM[1].trim();
      if (cs?.genImgEnabled && imgPrompt) {
        generateChatMoodImage(ch, cs, imgPrompt, msgs);
      }
      text = text.replace(/\[(?:GEN_IMG|SEND_IMG|DRAW|IMG|生图|图片)[:：][^\]]+\]/gi, '').trim();
    }
    const stkM = text.match(/\[(?:STICKER|表情包|表情)[:：]([^\]]+)\]/i);
    if (stkM) {
      const stkKw = stkM[1].trim();
      if (cs?.shareStickers !== false) {
        const allStks = Array.isArray(A.state.stickers) ? A.state.stickers : [];
        const matchedStk = allStks.find((s) => `${s.desc || ''} ${s.moodTags || ''} ${s.surface || ''}`.toLowerCase().includes(stkKw.toLowerCase())) || allStks[0];
        if (matchedStk) {
          msgs.push({ id: uid('m'), role: 'assistant', type: 'sticker', stickerImage: matchedStk.image || '', stickerName: matchedStk.desc || stkKw, content: `[STICKER:${matchedStk.desc || stkKw}]`, time: nowHM(), ts: Date.now() });
        }
      }
      text = text.replace(/\[(?:STICKER|表情包|表情)[:：][^\]]+\]/gi, '').trim();
    }
    const patM = text.match(/\[PAT[:：]([^\]]+)\]/i) || text.match(/\[PAT\]/i);
    if (patM) {
      const patAct = patM[1] ? patM[1].trim() : '拍了拍';
      const patLine = patAct.includes(u?.name || '') || /你$/.test(patAct)
        ? `${ch.name} ${patAct}`
        : `${ch.name} ${patAct} ${u?.name || '你'}`;
      text = text.replace(/\[PAT(?:[:：][^\]]*)?\]/gi, '').trim();
      msgs.push({ id: uid('m'), role: 'system', content: patLine, time: nowHM(), ts: Date.now() });
    }
    if (/\[RECALL_MSG\]/i.test(text)) {
      text = text.replace(/\[RECALL_MSG\]/gi, '').trim();
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'assistant' && !msgs[i].recalled) { msgs[i].recalled = true; msgs[i].content = '[对方撤回了一条消息]'; break; }
      }
    }
    const blkM = text.match(/\[CHAR_BLOCK_CHAT:([^\]]*)\]/i);
    if (blkM) { ch.blockedByCharChat = true; text = text.replace(/\[CHAR_BLOCK_CHAT:[^\]]*\]/gi, '').trim(); }
    if (/\[CHAR_RESTORE_CHAT\]/i.test(text)) { ch.blockedByCharChat = false; ch.contactDeleted = false; text = text.replace(/\[CHAR_RESTORE_CHAT\]/gi, '').trim(); }
    const feedM = text.match(/\[SHARE_FEED:([^\]]+)\]/i);
    if (feedM) {
      const ps = feedM[1].split('|').map((x) => x.trim());
      const srcName = ps[0] || '热搜趋势';
      const title = ps[1] || ps[0] || '热门话题';
      const hot = ps[2] || '';
      const matchedSrc = (A.state.mcp?.sources || []).find((s) => srcName.includes(s.name) || s.name.includes(srcName));
      const matchedItem = matchedSrc?.items?.find((it) => (it.title || it) === title || String(it.title || it).includes(title));
      msgs.push({
        id: uid('m'),
        role: 'assistant',
        type: 'share_feed',
        content: `[分享${srcName}] ${title}`,
        feedData: {
        platform: srcName,
        platformId: matchedSrc?.id || '',
        title,
        hot: hot || matchedItem?.hot || matchedItem?.summary || '',
        url: matchedItem?.url || '',
        thumb: matchedItem?.thumb || ''
        },
        time: nowHM(),
        ts: Date.now()
      });
      text = text.replace(/\[SHARE_FEED:[^\]]+\]/gi, '').trim();
    }
    const todoAddM = text.match(/\[TODO_ADD:([^\]]+)\]/i);
    if (todoAddM) {
      const itemTxt = todoAddM[1].trim().slice(0, 26);
      if (itemTxt) {
        if (!Array.isArray(A.state.todos)) A.state.todos = [];
        const labeled = `${itemTxt} · ${ch.name}`;
        A.state.todos.unshift({ id: uid('td'), text: labeled, done: false, byCharId: ch.id, byCharName: ch.name });
        if (A.state.todos.length > 6) A.state.todos.length = 6;
        if (!A.state.charPhoneData) A.state.charPhoneData = {};
        if (!A.state.charPhoneData[ch.id]) A.state.charPhoneData[ch.id] = { memo: [], browser: [], album: [] };
        A.state.charPhoneData[ch.id].memo.unshift({ id: uid('cpt'), fromAi: true, title: '清单备忘', body: `给${u?.name || '对方'}写了一句：${itemTxt}`, time: nowHM() });
        A.syncAllUI();
      }
      text = text.replace(/\[TODO_ADD:[^\]]+\]/gi, '').trim();
    }
    const todoDoneM = text.match(/\[TODO_DONE:([^\]]+)\]/i);
    if (todoDoneM) {
      const kw = todoDoneM[1].trim();
      if (kw && Array.isArray(A.state.todos)) {
        const hit = A.state.todos.find((t) => t && !t.done && (t.text.includes(kw) || kw.includes(t.text)))
          || A.state.todos.find((t) => t && !t.done);
        if (hit) {
          hit.done = true;
          hit.doneByCharName = ch.name;
          if (!A.state.charPhoneData) A.state.charPhoneData = {};
          if (!A.state.charPhoneData[ch.id]) A.state.charPhoneData[ch.id] = { memo: [], browser: [], album: [] };
          A.state.charPhoneData[ch.id].memo.unshift({ id: uid('cpt'), fromAi: true, title: '帮勾掉待办', body: `替${u?.name || '对方'}划掉了「${hit.text}」`, time: nowHM() });
          A.syncAllUI();
        }
      }
      text = text.replace(/\[TODO_DONE:[^\]]+\]/gi, '').trim();
    }
    const offM = text.match(/\[ENTER_OFFLINE:([^\]]*)\]/i);
    if (offM) {
      text = text.replace(/\[ENTER_OFFLINE:[^\]]*\]/gi, '').trim();
      setTimeout(() => { A.openSubView('offline', { charId: ch.id }); }, 900);
    }
    const listenInvM = text.match(/\[LISTEN_INVITE:([^\]]*)\]/i);
    if (listenInvM) {
      const invReason = listenInvM[1].trim() || '想邀你戴上耳机一起听歌';
      text = text.replace(/\[LISTEN_INVITE:[^\]]*\]/gi, '').trim();
      if (typeof A.openIncomingListenModal === 'function') {
        setTimeout(() => A.openIncomingListenModal(ch, invReason), 320);
      }
    }
    return { skip: false, text };
  }

  function showPhonePeekCaughtModal(ch, info) {
    if (!ch || !info) return;
    openModal(`
      <h3>被当场抓包了</h3>
      <div class="simple-card">
        <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(ch.name)} 一下子按熄了屏幕</div>
        <div class="muted" style="margin-bottom:6px;">刚才在看：${escapeHtml(info.title || info.app)}</div>
        <div>${escapeHtml(info.body || '')}</div>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
        <button type="button" class="btn" id="peekCloseBtn">乖乖收回目光</button>
        <button type="button" class="btn accent" id="peekJumpBtn">去 TA 手机看看</button>
      </div>
    `);
    $('#peekCloseBtn').onclick = closeModal;
    $('#peekJumpBtn').onclick = () => {
      closeModal();
      A.state.activeCharId = ch.id;
      A.openSubView('charphone');
    };
  }

  const HIDDEN_TAG_CLEAN_RE = /\[(?:PAT|PHONE_PASS|PHONE_ACT|PHONE_PEEK|TODO_ADD|TODO_DONE|PRIVATE_EVAL|SCHEDULE_EVENT|LOC_MOVE|LOC_SHARE_ACCEPT|ENTER_OFFLINE|LISTEN_INVITE|POST_MOMENT|POST_INS|WRITE_DIARY|SET_MOOD|NEXT_AUTO|SKIP_AUTO|SHARE_FEED|FAMILY_CARD|FAMILY_SPEND|FAMILY_DEPOSIT|CALLME|RECALL_MSG|CHAR_BLOCK_CHAT|CHAR_RESTORE_CHAT|MCP_CALL)(?:[:：][^\]]*)?\]/gi;

  function stripHiddenProtocolTagsForDisplay(str) {
    return String(str || '')
      .replace(HIDDEN_TAG_CLEAN_RE, '')
      .replace(/\[VOICEMSG[:：]([^\]]+)\]/gi, '（发了一段语音：「$1」）')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function extractInnerDraftPayload(rawReply) {
    let reply = String(rawReply || '');
    let innerData = null;
    if (/>>>/.test(reply)) {
      const gtIdx = reply.indexOf('>>>');
      let rawInner = reply.slice(gtIdx + 3).trim();
      reply = reply.slice(0, gtIdx).trim();
      if (rawInner) {
        const leakedTags = [];
        rawInner = rawInner.replace(/\[(?:PAT|PHONE_PASS|PHONE_ACT|PHONE_PEEK|TODO_ADD|TODO_DONE|PRIVATE_EVAL|SCHEDULE_EVENT|LOC_MOVE|ENTER_OFFLINE|LISTEN_INVITE|POST_MOMENT|POST_INS|WRITE_DIARY|SET_MOOD|NEXT_AUTO|SKIP_AUTO|SHARE_FEED|FAMILY_CARD|FAMILY_SPEND|FAMILY_DEPOSIT|CALLME|VOICEMSG|RECALL_MSG|CHAR_BLOCK_CHAT|CHAR_RESTORE_CHAT)(?:[:：][^\]]*)?\]/gi, (m) => {
          leakedTags.push(m);
          return '';
        }).trim();
        if (leakedTags.length) reply = reply ? `${reply}\n${leakedTags.join('\n')}` : leakedTags.join('\n');
        const parts = rawInner.split('@@').map((s) => stripHiddenProtocolTagsForDisplay(s));
        const cleanSurfaceSegs = reply
          .split(/\|\|\|+|\r?\n\s*\r?\n/)
          .map((s) => stripHiddenProtocolTagsForDisplay(s))
          .filter(Boolean);
        innerData = {
          inner: parts[0] || stripHiddenProtocolTagsForDisplay(rawInner),
          doing: parts[1] || '',
          thought: parts[2] || '',
          next: parts[3] || '',
          surface: cleanSurfaceSegs[0] || ''
        };
      }
    }
    return { reply, innerData };
  }

  function openChatInnerMindTheater(ch, customData = null, msgs = []) {
    if (!ch) return;
    const lastAssistantMsg = [...msgs].reverse().find((m) => m && m.role === 'assistant' && !m.recalled && !m.hiddenFromUser && m.content);
    const data = customData || lastAssistantMsg?.innerData || { inner: '', surface: lastAssistantMsg?.content || '（刚准备开口）' };
    const rawInner = stripHiddenProtocolTagsForDisplay(data.inner || '');
    const doingTxt = stripHiddenProtocolTagsForDisplay(data.doing || '');
    const thoughtTxt = stripHiddenProtocolTagsForDisplay(data.thought || '');
    const nextTxt = stripHiddenProtocolTagsForDisplay(data.next || '');
    const rawFinalMsg = stripHiddenProtocolTagsForDisplay(data.surface || lastAssistantMsg?.content || '');
    const finalMsg = rawFinalMsg
      .replace(/^\s*(?:\[\s*)?(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*\])?\s*/g, '')
      .replace(/\[STICKER:([^\]]+)\]/g, '（发了一个「$1」表情包）')
      .replace(/\[语音[：:]\s*([^\]]+)\]/g, '（发了一段语音：「$1」）');
    const draftLines = rawInner ? rawInner.split(/[|\n。！？]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6) : [];
    const moodStr = A.getCharAutoMoodLabel(ch) || ch.moodState || '平静';
    const isFightMode = thoughtTxt.includes('：') || thoughtTxt.includes(':') || Math.random() < 0.35;
    const isDark = document.documentElement.dataset.isDark === '1' || document.documentElement.dataset.theme === 'dark';

    const old = document.getElementById('chatInnerMindOverlay');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'chatInnerMindOverlay';
    ov.style.cssText = `position:fixed;inset:0;z-index:10060;overflow-y:auto;background:${isDark ? '#141418' : '#ffffff'};color:${isDark ? '#f4f4f6' : '#18181b'};padding:24px 18px 40px;opacity:0;transform:translateY(14px);transition:opacity .32s cubic-bezier(.22,1,.36,1),transform .32s cubic-bezier(.22,1,.36,1);`;
    const cardBg = isDark ? '#1e1e24' : '#ffffff';
    const subBg = isDark ? '#19191f' : '#fcfcfd';
    const footBg = isDark ? '#24242b' : '#f4f4f6';
    const borderCol = isDark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.07)';
    const txtPrimary = isDark ? '#f4f4f6' : '#18181b';
    const txtBody = isDark ? '#d4d4d8' : '#27272a';
    const txtMuted = isDark ? '#a1a1aa' : '#71717a';
    const txtSubtle = isDark ? '#71717a' : '#a1a1aa';

    ov.innerHTML = `
      <style>
        @keyframes cimWindowIn{0%{opacity:0;transform:scale(.9) translateY(16px)}65%{opacity:1;transform:scale(1.02) translateY(-3px)}100%{opacity:1;transform:scale(1) translateY(0)}}
        @keyframes cimMsgPop{0%{opacity:0;transform:translateY(6px) scale(.97)}100%{opacity:1;transform:translateY(0) scale(1)}}
        @keyframes cimBlink{0%,49%{opacity:1}50%,100%{opacity:0}}
        #chatInnerMindOverlay .cim-av-box img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%;}
      </style>
      <div style="max-width:410px;margin:0 auto;padding-top:6px;">
        <div style="background:${cardBg};border-radius:22px;border:1px solid ${borderCol};box-shadow:0 14px 38px rgba(0,0,0,.07);overflow:hidden;animation:cimWindowIn .46s cubic-bezier(.34,1.56,.64,1) both;">
          <div style="padding:12px 15px 0;background:${cardBg};">
            <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="width:7px;height:7px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 3px var(--accent-soft,rgba(232,122,144,.18));"></span>
                <span style="font-size:13.5px;font-weight:700;color:${txtPrimary};">${escapeHtml(ch.name)}</span>
                <span style="font-size:10px;color:${txtSubtle};">· ${escapeHtml(moodStr)}</span>
              </div>
              <button type="button" id="cimCloseBtn" title="收起" aria-label="收起" style="border:none;background:transparent;color:${txtMuted};padding:4px;cursor:pointer;display:grid;place-items:center;">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><polyline points="18 15 12 9 6 15"/></svg>
              </button>
            </div>
            <div style="padding:6px 0 9px;border-top:1px dashed ${borderCol};border-bottom:1px solid ${borderCol};font-size:10px;letter-spacing:1.2px;color:${txtSubtle};display:flex;justify-content:space-between;align-items:center;">
              <span>言葉にできない想い · UNSENT</span>
              <span style="font-family:ui-monospace,monospace;">${escapeHtml(nowHM())}</span>
            </div>
          </div>
          <div style="display:flex;padding:10px 10px 10px 8px;gap:8px;background:${subBg};">
            <div style="width:40px;flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;padding-top:2px;">
              <div style="width:32px;height:32px;border-radius:50%;overflow:hidden;border:1.5px solid var(--accent);padding:1px;background:${cardBg};">
                <div class="cim-av-box" style="width:100%;height:100%;border-radius:50%;overflow:hidden;display:flex;align-items:center;justify-content:center;line-height:1;font-size:12px;font-weight:700;background:${footBg};color:${txtPrimary};">${A.avatarHtml(ch)}</div>
              </div>
              <div style="font-size:9px;color:${txtMuted};text-align:center;line-height:1.15;word-break:break-all;">${escapeHtml(ch.name)}</div>
            </div>
            <div style="width:1px;background:${borderCol};align-self:stretch;margin:2px 0;flex:none;"></div>
            <div id="cimChatStage" style="flex:1;min-width:0;background:${cardBg};border:1px solid ${borderCol};border-radius:16px;padding:11px 12px;display:flex;flex-direction:column;gap:7px;min-height:46px;box-shadow:inset 0 1px 3px rgba(0,0,0,.02);transition:all .24s ease;"></div>
          </div>
          <div style="padding:9px 12px 11px;background:${footBg};border-top:1px solid ${borderCol};display:flex;align-items:flex-end;gap:8px;">
            <div style="flex:1;min-width:0;background:${cardBg};border:1px solid ${borderCol};border-radius:10px;padding:7px 11px;font-size:12.5px;line-height:1.55;color:${txtPrimary};min-height:34px;max-height:132px;overflow-y:auto;display:flex;align-items:center;">
              <span id="cimFinalInputTxt" style="word-break:break-word;white-space:pre-wrap;width:100%;"></span>
            </div>
            <div id="cimSendFakeBtn" style="width:32px;height:32px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;flex:none;margin-bottom:1px;opacity:.45;transition:opacity .25s,transform .25s;">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="display:block;transform:translate(-0.5px,0.5px);"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </div>
          </div>
        </div>
        <div style="margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:9px;">
          ${doingTxt ? `<div id="cimDoingBox" style="padding:12px 13px;border-radius:16px;background:${cardBg};border:1px solid ${borderCol};box-shadow:0 6px 18px rgba(0,0,0,.04);font-size:12px;line-height:1.55;opacity:0;transform:translateY(8px);transition:opacity .35s,transform .4s cubic-bezier(.34,1.56,.64,1);"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;"><span style="font-size:9px;letter-spacing:1.2px;color:var(--accent);font-weight:700;font-family:ui-monospace,monospace;">NOW</span><span style="width:5px;height:5px;border-radius:50%;background:var(--accent);opacity:.6;"></span></div><div style="color:${txtBody};">${escapeHtml(doingTxt)}</div></div>` : ''}
          ${nextTxt ? `<div id="cimNextBox" style="padding:12px 13px;border-radius:16px;background:${cardBg};border:1px solid ${borderCol};box-shadow:0 6px 18px rgba(0,0,0,.04);font-size:12px;line-height:1.55;opacity:0;transform:translateY(8px);transition:opacity .35s,transform .4s cubic-bezier(.34,1.56,.64,1);"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;"><span style="font-size:9px;letter-spacing:1.2px;color:${txtMuted};font-weight:700;font-family:ui-monospace,monospace;">NEXT</span><span style="font-size:9px;color:${txtSubtle};">→</span></div><div style="color:${txtBody};">${escapeHtml(nextTxt)}</div></div>` : ''}
          ${thoughtTxt ? `<div id="cimThoughtBox" style="grid-column:1 / -1;padding:13px 15px;border-radius:16px;background:${cardBg};border:1px solid ${borderCol};box-shadow:0 6px 18px rgba(0,0,0,.04);font-size:12.5px;line-height:1.7;opacity:0;transform:translateY(8px);transition:opacity .35s,transform .4s cubic-bezier(.34,1.56,.64,1);"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;padding-bottom:5px;border-bottom:1px dashed ${borderCol};"><span style="font-size:9.5px;letter-spacing:1.4px;color:${txtMuted};font-family:ui-monospace,monospace;">${isFightMode ? 'ANGEL vs DEVIL · 内心拉扯' : 'MONOLOGUE · 心里在想'}</span><span style="font-size:9px;color:${txtSubtle};font-family:ui-monospace,monospace;">INNER</span></div><div id="cimThoughtTxt" style="border-left:2.5px solid var(--accent);padding-left:10px;color:${txtBody};"></div></div>` : ''}
        </div>
        <div id="cimPosterFooter" style="margin-top:16px;padding:16px 14px 12px;border-top:1px dashed ${borderCol};display:flex;flex-direction:column;gap:8px;opacity:0;clip-path:inset(0 100% 100% 0);transition:opacity 1.4s cubic-bezier(.22,1,.36,1),clip-path 1.4s cubic-bezier(.22,1,.36,1);">
          <div style="display:flex;align-items:center;justify-content:space-between;font-family:ui-monospace,monospace;font-size:9px;letter-spacing:1.8px;color:${txtMuted};"><span>ARCHIVE · NO.04</span><span>SILENT FREQUENCY</span></div>
          <div style="font-family:'Songti SC',Georgia,serif;font-size:13px;letter-spacing:1.4px;color:${isDark ? '#d4d4d8' : '#3f3f46'};line-height:1.6;">伝えたい言葉ほど、いつも送信ボタンを押せずに消えていく。</div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:9.5px;color:${txtSubtle};letter-spacing:1px;padding-top:4px;border-top:1px solid ${borderCol};"><span>Between the unsent drafts and the quiet hours</span><span>✿</span></div>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
    requestAnimationFrame(() => { ov.style.opacity = '1'; ov.style.transform = 'translateY(0)'; });
    ov.querySelector('#cimCloseBtn').onclick = () => {
      const card = ov.firstElementChild?.firstElementChild;
      if (card) {
        card.style.animation = 'none';
        void card.offsetWidth;
        card.style.transition = 'opacity .42s cubic-bezier(.22,1,.36,1),transform .42s cubic-bezier(.22,1,.36,1)';
        card.style.opacity = '0';
        card.style.transform = 'translateY(-22px)';
      }
      ov.style.transition = 'opacity .42s cubic-bezier(.22,1,.36,1)';
      ov.style.opacity = '0';
      setTimeout(() => ov.remove(), 440);
    };

    const stage = ov.querySelector('#cimChatStage');
    const finalInp = ov.querySelector('#cimFinalInputTxt');
    const sendBtn = ov.querySelector('#cimSendFakeBtn');
    const startAfterChat = () => {
      const doingBox = ov.querySelector('#cimDoingBox');
      const thoughtBox = ov.querySelector('#cimThoughtBox');
      const nextBox = ov.querySelector('#cimNextBox');
      const thoughtEl = ov.querySelector('#cimThoughtTxt');
      const posterFooter = ov.querySelector('#cimPosterFooter');
      const showFooter = () => { if (posterFooter) { posterFooter.style.opacity = '.68'; posterFooter.style.clipPath = 'inset(0 0 0 0)'; } };
      if (doingBox) { doingBox.style.opacity = '1'; doingBox.style.transform = 'translateY(0)'; }
      setTimeout(() => {
        if (thoughtBox && thoughtEl && thoughtTxt) {
          thoughtBox.style.opacity = '1';
          thoughtBox.style.transform = 'translateY(0)';
          let tp = 0;
          const tt = setInterval(() => {
            tp++;
            thoughtEl.textContent = thoughtTxt.slice(0, tp);
            if (tp >= thoughtTxt.length) {
              clearInterval(tt);
              if (nextBox) setTimeout(() => { nextBox.style.opacity = '1'; nextBox.style.transform = 'translateY(0)'; setTimeout(showFooter, 220); }, 200);
              else setTimeout(showFooter, 200);
            }
          }, 22);
        } else if (nextBox) {
          nextBox.style.opacity = '1';
          nextBox.style.transform = 'translateY(0)';
          setTimeout(showFooter, 220);
        } else {
          showFooter();
        }
      }, doingBox ? 260 : 80);
    };
    const typeFinalToInput = () => {
      if (!finalInp || !finalMsg) return startAfterChat();
      const cursor = document.createElement('span');
      cursor.textContent = '|';
      cursor.style.cssText = 'color:var(--accent);margin-left:1px;animation:cimBlink .7s steps(1) infinite;';
      let p = 0;
      const t = setInterval(() => {
        p++;
        finalInp.textContent = finalMsg.slice(0, p);
        finalInp.appendChild(cursor);
        if (p >= finalMsg.length) {
          clearInterval(t);
          cursor.remove();
          if (sendBtn) { sendBtn.style.opacity = '1'; sendBtn.style.transform = 'scale(1.06)'; }
          setTimeout(startAfterChat, 240);
        }
      }, 24);
    };
    const runDraftMsg = (idx) => {
      if (idx >= draftLines.length) { typeFinalToInput(); return; }
      const txt = draftLines[idx];
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-direction:column;align-items:flex-start;gap:3px;animation:cimMsgPop .22s ease both;';
      const bubble = document.createElement('div');
      bubble.style.cssText = 'background:var(--card-2);color:var(--ink);padding:7px 12px;border-radius:14px;border-top-left-radius:4px;font-size:12.5px;line-height:1.5;max-width:90%;word-break:break-word;';
      row.appendChild(bubble);
      stage.appendChild(row);
      stage.scrollTop = stage.scrollHeight;
      let pos = 0;
      const timer = setInterval(() => {
        pos++;
        bubble.textContent = txt.slice(0, pos);
        if (pos >= txt.length) {
          clearInterval(timer);
          setTimeout(() => {
            bubble.style.background = 'transparent';
            bubble.style.color = 'var(--ink-3)';
            bubble.style.fontSize = '11px';
            bubble.style.padding = '2px 4px';
            bubble.textContent = `${ch.name} 撤回了一条消息`;
            setTimeout(() => runDraftMsg(idx + 1), 240);
          }, 320);
        }
      }, 24);
    };
    runDraftMsg(0);
  }

  function openThinkingCardPanel(ch, m) {
    const txt = String(m?.thinking || '').trim();
    if (!ch || !txt) return;
    const old = document.getElementById('thinkingCardPopover');
    if (old) old.remove();
    const cs = getChatSettingsFor(ch.id);

    const renderPanelContent = (item, menuOpen = false, editing = false) => {
      const rawTxt = String(item?.thinking || '').trim();
      const moodStr = A.getCharAutoMoodLabel(ch) || ch.moodState || '平静';
      const locText = ch.location ? `${ch.location}` : moodStr;
      const timeStr = item?.time || nowHM();

      return `
        <div class="tk-sheet" style="position:relative;width:100%;max-width:338px;background:#ffffff;color:#18181b;border-radius:24px;border:1px solid rgba(0,0,0,.07);box-shadow:0 22px 56px rgba(0,0,0,.22);overflow:visible;">
          <div style="padding:16px 16px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;position:relative;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
              <div style="width:40px;height:40px;border-radius:50%;overflow:hidden;background:#09090b;color:#ffffff;display:grid;place-items:center;font-size:15px;font-weight:700;flex:none;">${A.avatarHtml(ch)}</div>
              <div style="min-width:0;flex:1;">
                <div style="font-size:13.5px;font-weight:700;color:#111111;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(cs.remark || ch.name)}</div>
                <div style="font-size:10.5px;color:#9ca3af;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(moodStr)}</div>
              </div>
            </div>
            <button type="button" id="tkMoreBtn" title="更多操作" aria-label="更多操作" style="width:30px;height:30px;border-radius:50%;border:none;background:${menuOpen ? '#f4f4f5' : 'transparent'};color:#71717a;cursor:pointer;display:grid;place-items:center;flex:none;">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>
            </button>
            ${menuOpen ? `
              <div id="tkMoreMenu" style="position:absolute;top:52px;right:14px;z-index:5;width:112px;background:#ffffff;border:1px solid rgba(0,0,0,.08);border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.16);padding:5px;display:flex;flex-direction:column;gap:2px;">
                <button type="button" id="tkActCopy" style="border:none;background:transparent;text-align:left;padding:8px 10px;border-radius:9px;font-size:12.5px;color:#18181b;cursor:pointer;">复制</button>
                <button type="button" id="tkActEdit" style="border:none;background:transparent;text-align:left;padding:8px 10px;border-radius:9px;font-size:12.5px;color:#18181b;cursor:pointer;">编辑</button>
                <button type="button" id="tkActForward" style="border:none;background:transparent;text-align:left;padding:8px 10px;border-radius:9px;font-size:12.5px;color:#18181b;cursor:pointer;">转发</button>
              </div>
            ` : ''}
          </div>
          <div style="padding:0 14px;">
            ${editing ? `
              <div style="background:#f5f6f8;border:1px solid rgba(15,23,42,.08);border-radius:16px;padding:12px;">
                <textarea id="tkEditInp" rows="6" style="width:100%;border:none;outline:none;background:transparent;color:#18181b;font-size:13px;line-height:1.7;resize:none;font-family:inherit;">${escapeHtml(rawTxt)}</textarea>
                <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
                  <button type="button" id="tkEditCancelBtn" style="border:none;background:rgba(15,23,42,.08);color:#52525b;font-size:12px;padding:5px 12px;border-radius:99px;cursor:pointer;">取消</button>
                  <button type="button" id="tkEditSaveBtn" style="border:none;background:#18181b;color:#ffffff;font-size:12px;font-weight:700;padding:5px 12px;border-radius:99px;cursor:pointer;">保存</button>
                </div>
              </div>
            ` : `
              <div style="background:#f5f6f8;border-radius:16px;padding:16px;font-size:13px;line-height:1.75;color:#18181b;white-space:pre-wrap;word-break:break-word;max-height:44vh;overflow-y:auto;">${escapeHtml(rawTxt)}</div>
            `}
          </div>
          <div style="padding:12px 16px 14px;display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#9ca3af;">
            <span style="display:inline-flex;align-items:center;gap:4px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              <span>${escapeHtml(locText)}</span>
            </span>
            <span style="font-family:ui-monospace,monospace;flex:none;">${escapeHtml(timeStr)}</span>
          </div>
        </div>
      `;
    };

    const wrap = document.createElement('div');
    wrap.id = 'thinkingCardPopover';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:10055;background:rgba(15,23,42,.36);display:flex;align-items:center;justify-content:center;padding:24px;';
    document.body.appendChild(wrap);

    const closePanel = () => wrap.remove();

    let menuOpen = false;
    let editing = false;
    const mount = () => {
      wrap.innerHTML = renderPanelContent(m, menuOpen, editing);
      wrap.querySelector('#tkMoreBtn').onclick = (e) => {
        e.stopPropagation();
        menuOpen = !menuOpen;
        mount();
      };
      const copyBtn = wrap.querySelector('#tkActCopy');
      if (copyBtn) {
        copyBtn.onclick = () => {
          const text = String(m?.thinking || '').trim();
          if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
          menuOpen = false;
          mount();
          toast('已复制思考链');
        };
      }
      const editBtn = wrap.querySelector('#tkActEdit');
      if (editBtn) {
        editBtn.onclick = () => {
          menuOpen = false;
          editing = true;
          mount();
          setTimeout(() => wrap.querySelector('#tkEditInp')?.focus(), 30);
        };
      }
      const fwdBtn = wrap.querySelector('#tkActForward');
      if (fwdBtn) {
        fwdBtn.onclick = () => {
          const text = String(m?.thinking || '').trim();
          closePanel();
          const inp = $('#wxMsgInput');
          if (inp) {
            inp.value = text;
            inp.focus();
          }
          toast('已填入聊天输入框');
        };
      }
      const cancelBtn = wrap.querySelector('#tkEditCancelBtn');
      if (cancelBtn) {
        cancelBtn.onclick = () => {
          editing = false;
          mount();
        };
      }
      const saveBtn = wrap.querySelector('#tkEditSaveBtn');
      if (saveBtn) {
        saveBtn.onclick = () => {
          const val = String(wrap.querySelector('#tkEditInp')?.value || '').trim();
          if (!val) return toast('内容不能为空');
          m.thinking = val;
          A.saveState();
          editing = false;
          mount();
          toast('思考链已更新');
        };
      }
    };

    mount();
    wrap.onclick = (e) => {
      if (e.target === wrap) { closePanel(); return; }
      if (menuOpen && !e.target.closest('#tkMoreMenu') && !e.target.closest('#tkMoreBtn')) {
        menuOpen = false;
        mount();
      }
    };
  }

  function formatChatDividerTs(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diffDays = Math.round((dayStart(now) - dayStart(d)) / 86400000);
    if (diffDays === 0) return hm;
    if (diffDays === 1) return `昨天 ${hm}`;
    if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${hm}`;
  }

  function openMsgActions(ch, cs, m, msgs) {
    if (!ch || !m) return;
    if (m.role === 'system' || m.recalled) {
      openModal(`
        <div style="text-align:center;padding:6px 4px 2px;">
          <div style="font-size:13px;line-height:1.65;color:var(--ink);word-break:break-word;padding:0 6px;">${escapeHtml(m.content || '')}</div>
          ${m.time ? `<div class="muted" style="font-size:10px;margin-top:6px;font-family:ui-monospace,monospace;">${escapeHtml(m.time)}</div>` : ''}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px;">
            <button type="button" class="btn" id="maCancelSys" style="justify-content:center;">取消</button>
            <button type="button" class="btn danger" id="maDelete" style="justify-content:center;">删除</button>
          </div>
        </div>
      `, true);
      $('#maCancelSys').onclick = closeModal;
      $('#maDelete').onclick = () => {
        A.state.chats[ch.id] = msgs.filter((x) => x.id !== m.id);
        A.saveState();
        closeModal();
        renderMessagesSubView();
      };
      return;
    }
    const u = A.getCurrentUser();
    const msgPreview = A.maskPhoneNumbersInText(m.content || (m.type === 'sticker' ? '[表情包]' : '[图片]'));
    const canTranslate = !m.type || m.type === 'text' || m.type === 'voicemsg';
    openModal(`
      <div class="msg-act-sheet-preview">${escapeHtml(msgPreview)}</div>
      <button type="button" class="msg-act-row" id="maQuote"><span>引用</span><svg viewBox="0 0 24 24"><path d="M9 17H5a2 2 0 0 1-2-2v-3a5 5 0 0 1 5-5h1v4H7a1 1 0 0 0-1 1v1h3z"/><path d="M21 17h-4a2 2 0 0 1-2-2v-3a5 5 0 0 1 5-5h1v4h-2a1 1 0 0 0-1 1v1h3z"/></svg></button>
      <button type="button" class="msg-act-row" id="maCopy"><span>复制</span><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
      ${canTranslate ? '<button type="button" class="msg-act-row accent" id="maTranslate"><span>翻译</span><svg viewBox="0 0 24 24"><path d="M5 8l6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg></button>' : ''}
      <button type="button" class="msg-act-row" id="maEdit"><span>编辑</span><svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
      <button type="button" class="msg-act-row" id="maRecall"><span>撤回</span><svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg></button>
      <button type="button" class="msg-act-row danger" id="maDelete"><span>删除</span><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
    `, true, 'sheet');
    $('#maQuote').onclick = () => {
      cs._replyQuote = { id: m.id, sender: m.role === 'user' ? (u?.name || '我') : (cs.remark || ch.name), text: msgPreview };
      A.saveState();
      closeModal();
      renderMessagesSubView();
      $('#wxMsgInput')?.focus();
    };
    $('#maCopy').onclick = () => {
      navigator.clipboard?.writeText(m.content || msgPreview || '').catch(() => {});
      closeModal();
      toast('已复制');
    };
    if ($('#maTranslate')) {
      $('#maTranslate').onclick = async () => {
        const lbl = $('#maTranslate span');
        if (lbl) lbl.textContent = '翻译中…';
        $('#maTranslate').disabled = true;
        const res = await A.callAI('你是精确自然的翻译助手，请将下面聊天内容翻译为中文（若本身是中文则译为英文），只返回译文正文。', [{ role: 'user', content: m.content || '' }], 240, { pxAnim: false });
        if (res.ok && res.text) {
          m.translation = res.text.trim();
          A.saveState();
          closeModal();
          renderMessagesSubView();
          toast('已生成译文');
        } else {
          if (lbl) lbl.textContent = '翻译';
          $('#maTranslate').disabled = false;
          toast(res.error || '请先配置 API');
        }
      };
    }
    $('#maEdit').onclick = () => {
      openModal(`
        <h3>编辑消息</h3>
        <div class="field"><textarea id="msgEditInput" rows="4">${escapeHtml(m.content || '')}</textarea></div>
        <div class="btn-row" style="justify-content:flex-end;"><button class="btn accent" type="button" id="msgEditSave">保存</button></div>
      `);
      $('#msgEditSave').onclick = () => {
        m.content = $('#msgEditInput').value.trim();
        A.saveState();
        closeModal();
        renderMessagesSubView();
      };
    };
    $('#maRecall').onclick = () => {
      m.recalled = true;
      m.content = m.role === 'user' ? `${u?.name || '你'} 撤回了一条消息` : `${cs.remark || ch.name} 撤回了一条消息`;
      A.saveState();
      closeModal();
      renderMessagesSubView();
    };
    $('#maDelete').onclick = () => {
      A.state.chats[ch.id] = msgs.filter((x) => x.id !== m.id);
      A.saveState();
      closeModal();
      renderMessagesSubView();
    };
  }

  function feedPlatformBadgeHtml(platform = '', platformId = '') {
    const key = (platformId || platform).toLowerCase();
    if (key.includes('douyin') || key.includes('抖音')) {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.5a3.5 3.5 0 1 1-2.6-3.38"/><path d="M14 4c1.2 2.4 3.2 3.8 5.5 4"/></svg>';
    }
    if (key.includes('weibo') || key.includes('微博')) {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 18.5c-4 0-6.5-2-6.5-4.5s2.5-4.5 6.5-4.5 6.5 2 6.5 4.5-2.5 4.5-6.5 4.5z"/><circle cx="10.2" cy="14" r="1.4"/><path d="M15.5 6.5a5 5 0 0 1 4.5 4.5M15.5 9.2a2.5 2.5 0 0 1 2 2"/></svg>';
    }
    if (key.includes('zhihu') || key.includes('知乎')) {
      return '<span style="font-weight:800;font-size:15px;">知</span>';
    }
    if (key.includes('douban') || key.includes('豆瓣')) {
      return '<span style="font-weight:800;font-size:14px;">豆</span>';
    }
    if (key.includes('xhs') || key.includes('小红书')) {
      return '<span style="font-weight:800;font-size:12px;">小红书</span>';
    }
    if (key.includes('safari') || key.includes('联网') || key.includes('web')) {
      return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2"/></svg>';
    }
    return '<span style="font-weight:800;font-size:14px;">𝕏</span>';
  }

  function formatMsgListPreview(last) {
    if (!last) return '点击进入聊天';
    const raw = String(last.content || '').trim();
    if (last.type === 'sticker' || /^\[STICKER[:：]/i.test(raw)) {
      const name = String(last.stickerName || raw.replace(/^\[?STICKER[:：]\s*/i, '').replace(/\]$/, '')).split(/[；;]/)[0].trim();
      return name ? `[表情：${name}]` : '[表情]';
    }
    if (last.type === 'voicemsg' || /^\[(?:VOICEMSG|语音消息|语音)[:：]/i.test(raw)) {
      const txt = raw.replace(/^\[?(?:VOICEMSG|语音消息|语音)[:：]\s*/i, '').replace(/\]$/, '').trim();
      return txt ? `[语音：${txt}]` : '[语音]';
    }
    if (last.type === 'gacha_gift') return `[像素挂件] ${last.itemName || '小礼物'}`;
    if (last.type === 'drink_treat') return `[特调饮品] ${last.drinkName || '手工特调'}`;
    if (last.type === 'image') return '[图片]';
    return A.maskPhoneNumbersInText(raw).replace(/\s+/g, ' ').slice(0, 42) || '点击进入聊天';
  }

  function cleanReplyTimestampNoise(s) {
    return String(s || '')
      .replace(/\[\s*(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*·\s*距上一条间隔[^\]]+)?\s*\]\s*/g, '')
      .replace(/^\s*(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*·\s*距上一条间隔[^\s]+)?\s+/g, '')
      .trim();
  }

  function renderMsgContentInner(m) {
    if (m.recalled) return `<span class="muted" style="font-size:11px;">${escapeHtml(m.content || '对方撤回了一条消息')}</span>`;
    if (m.type === 'sticker') {
      return m.stickerImage
        ? `<img class="cm-sticker-img" src="${escapeAttr(m.stickerImage)}" alt="${escapeAttr(m.stickerName || '表情包')}">`
        : `[表情：${escapeHtml(m.stickerName || '贴纸')}]`;
    }
    const isVoiceItem = (m) => m && (m.type === 'voicemsg' || m.type === 'voice' || /^\[(?:VOICEMSG|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*[^\]]+\]$/i.test(String(m.content || '').trim()));
    if (isVoiceItem(m)) {
      const vTxt = String(m.voiceText || m.content || '').replace(/^\[?(?:VOICEMSG|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*/i, '').replace(/\]$/, '').trim();
      const sec = Number.isFinite(Number(m.durationSec || m.voiceSeconds)) && Number(m.durationSec || m.voiceSeconds) > 0
        ? Math.max(1, Math.min(60, Math.round(Number(m.durationSec || m.voiceSeconds))))
        : Math.max(2, Math.min(58, Math.round(vTxt.length / 3)));
      return `
        <div class="voice-msg-wrap">
          <div class="voice-msg-card" data-voice-id="${escapeAttr(m.id)}">
            <div class="voice-msg-head">
              <div class="vm-bars"><span></span><span></span><span></span></div>
              <span class="voice-msg-sec">${sec}"</span>
              <span class="voice-msg-tip">点击收听</span>
            </div>
            <div class="voice-msg-txt" style="display:none;">${escapeHtml(vTxt)}</div>
          </div>
          <button type="button" class="bare-icon-act" data-voicetxt="${escapeAttr(m.id)}" title="转文字" aria-label="转文字" style="padding:4px;">
            <svg viewBox="0 0 24 24" width="15" height="15"><path d="M4 7h16M4 12h10M4 17h13"/></svg>
          </button>
        </div>
      `;
    }
    if (m.type === 'image' && m.image) return `<img class="cm-sticker-img" src="${escapeAttr(m.image)}" alt="图片">`;
    if (m.type === 'redpacket') {
      if (m.isGroupRp) {
        const grabs = Array.isArray(m.grabs) ? m.grabs : [];
        const totalN = m.totalCount || 1;
        const myGrab = grabs.find((g) => g.isUser);
        const isFinished = grabs.length >= totalN;
        const isUserMsg = m.role === 'user';
        const statusTxt = myGrab
          ? `已领 ¥${Number(myGrab.amount || 0).toFixed(2)}（${grabs.length}/${totalN}）`
          : (isFinished ? `已抢光（${grabs.length}/${totalN}）` : (isUserMsg ? `已发拼手气（${grabs.length}/${totalN}）` : `点击抢红包（${grabs.length}/${totalN}）`));
        return `
          <div class="chat-struct-card redpacket-card ${myGrab || isFinished ? 'rp-claimed' : ''}" data-grprp="${m.id}">
            <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><rect x="4.5" y="6" width="15" height="12" rx="2"/><path d="M4.5 9l7.5 4.2L19.5 9"/></svg></span>
            <div class="rc-body">
              <div class="rc-label">${m.rpKind === 'fixed' ? '普通红包' : '拼手气红包'}</div>
              <div class="rc-title">${escapeHtml(statusTxt)}</div>
              <div class="rc-sub">${m.note ? escapeHtml(m.note) : '恭喜发财，大吉大利'}</div>
            </div>
          </div>
        `;
      }
      return `
        <div class="chat-struct-card redpacket-card">
          <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><rect x="4.5" y="6" width="15" height="12" rx="2"/><path d="M4.5 9l7.5 4.2L19.5 9"/></svg></span>
          <div class="rc-body">
            <div class="rc-label">红包</div>
            <div class="rc-title">¥ ${escapeHtml(m.amount || '0.00')}</div>
            ${m.note ? `<div class="rc-sub">${escapeHtml(m.note)}</div>` : ''}
          </div>
        </div>
      `;
    }
    if (m.type === 'transfer') {
      return `
        <div class="chat-struct-card transfer-card">
          <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9 10l3-2.5L15 10"/><path d="M15 14l-3 2.5L9 14"/></svg></span>
          <div class="rc-body">
            <div class="rc-label">TRANSFER</div>
            <div class="rc-title">¥ ${escapeHtml(m.amount || '0.00')}</div>
            <div class="rc-sub">${escapeHtml(m.note || '已转出')}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'food') {
      return `
        <div class="chat-struct-card food-order-card">
          <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><path d="M4 11h16a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z"/><path d="M8 7c0-1 .8-1.8.8-2.8M12 7c0-1 .8-1.8.8-2.8M16 7c0-1 .8-1.8.8-2.8"/><path d="M6 20h12"/></svg></span>
          <div class="rc-body">
            <div class="rc-label">ORDER</div>
            <div class="rc-title">${escapeHtml(m.food || '外卖')}</div>
            <div class="rc-sub">${escapeHtml(m.note || '')}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'gift') {
      return `
        <div class="chat-struct-card gift-card">
          <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18v-3H3z"/><path d="M12 6v14M12 6c-1.5-2.5-4.5-2.5-4.5-.5S10 6 12 6zm0 0c1.5-2.5 4.5-2.5 4.5-.5S14 6 12 6z"/></svg></span>
          <div class="rc-body">
            <div class="rc-label">礼物</div>
            <div class="rc-title">${escapeHtml(m.giftName || '心意')}</div>
            <div class="rc-sub">${escapeHtml(m.note || '请收下')}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'loc_share_invite') {
      const st = m.status || 'pending';
      const titleTxt = st === 'accepted'
        ? '已开启实时共享位置 ✓'
        : (st === 'rejected' ? '对方暂未开启位置共享' : '等待对方同意位置共享…');
      const subTxt = st === 'accepted'
        ? `${escapeHtml(m.locName || '附近')} · 点击前往地图查看`
        : (st === 'rejected' ? `${escapeHtml(m.locName || '附近')} · 邀请未通过` : `${escapeHtml(m.locName || '附近')} · 待对方回应`);
      return `
        <div class="chat-struct-card loc-card" ${st === 'accepted' ? 'data-locjump="1"' : ''}>
          <span class="rc-bare-ic"><svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg></span>
          <div class="rc-body">
            <div class="rc-label">LOCATION SHARE</div>
            <div class="rc-title">${titleTxt}</div>
            <div class="rc-sub">${subTxt}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'gacha_gift') {
      return `
        <div class="chat-struct-card gacha-gift-card">
          <span class="rc-bare-ic px-chat-badge">${m.itemSvg || ''}</span>
          <div class="rc-body">
            <div class="rc-label">CAPSULE TOY · ${escapeHtml(m.rarity || 'R')}</div>
            <div class="rc-title">${escapeHtml(m.itemName || '像素挂件')}</div>
            <div class="rc-sub">${escapeHtml(m.note || '扭蛋机掉出来的小礼物')}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'drink_treat') {
      return `
        <div class="chat-struct-card drink-treat-card">
          <span class="rc-bare-ic px-chat-badge">${m.drinkSvg || ''}</span>
          <div class="rc-body">
            <div class="rc-label">NIGHT BAR</div>
            <div class="rc-title">${escapeHtml(m.drinkName || '深夜特调')}</div>
            <div class="rc-sub">${escapeHtml(m.note || '递给你一杯刚调好的饮品')}</div>
          </div>
        </div>
      `;
    }
    if (m.type === 'share_feed' && m.feedData) {
      const fd = m.feedData;
      return `
        <div class="chat-feed-card" data-feedurl="${escapeAttr(fd.url || '')}">
          <div class="cfc-main">
            <div class="cfc-info">
              <div class="cfc-title">${escapeHtml(fd.title || '')}</div>
              ${fd.hot ? `<div class="cfc-hot">${escapeHtml(fd.hot)}</div>` : ''}
            </div>
            <div class="cfc-thumb">${fd.thumb ? `<img src="${escapeAttr(fd.thumb)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" onerror="this.parentNode.innerHTML=this.parentNode.dataset.fallback||''" data-fallback="${escapeAttr(feedPlatformBadgeHtml(fd.platform, fd.platformId))}">` : feedPlatformBadgeHtml(fd.platform, fd.platformId)}</div>
          </div>
          <div class="cfc-foot">${escapeHtml(fd.platform || '热搜趋势')}</div>
        </div>
      `;
    }
    return escapeHtml(A.maskPhoneNumbersInText(cleanReplyTimestampNoise(m.content || '')));
  }

  function buildTimedChatHistory(recentList, cs) {
    let prevMsgTs = 0;
    const filtered = (Array.isArray(recentList) ? recentList : []).filter((x) => {
      if (!x || x.recalled || x.hiddenFromUser) return false;
      if (x.role === 'user') return true;
      if (x.role === 'assistant') return true;
      if (x.role === 'system' && /拍了拍|拍一拍/.test(String(x.content || ''))) return true;
      return false;
    });
    return filtered.map((x, idx) => {
      const r = x.role === 'assistant' ? 'assistant' : 'user';
      const mTs = Number(x.ts) || 0;
      const gapHint = (prevMsgTs && mTs && (mTs - prevMsgTs) >= 3 * 60 * 1000 && typeof A.formatGapLabel === 'function')
        ? A.formatGapLabel(mTs - prevMsgTs)
        : '';
      if (mTs) prevMsgTs = mTs;
      const timeTag = x.time ? `[${x.time}${gapHint ? ` · 距上一条间隔${gapHint}` : ''}] ` : '';
      let rawTxt = '';
      if (x.role === 'system') {
        rawTxt = `（系统动作：${String(x.content || '').trim()}）`;
      } else if (x.type === 'voicemsg') {
        rawTxt = `[语音消息：${x.content || ''}]`;
      } else if (x.type === 'sticker') {
        rawTxt = `[发送了表情包：${x.stickerName || '表情包'}]`;
      } else if (x.type === 'gacha_gift') {
        rawTxt = `[送出像素扭蛋挂件：${x.itemName || '小挂件'}${x.note ? `（${x.note}）` : ''}]`;
      } else if (x.type === 'drink_treat') {
        rawTxt = `[递来一杯手工特调饮品：${x.drinkName || '特调'}${x.note ? `，配方/风味：${x.note}` : ''}]`;
      } else if (x.type === 'image') {
        rawTxt = x.content || '[发送了一张图片]';
      } else {
        rawTxt = String(x.content || '').trim();
      }
      if (!rawTxt) rawTxt = '[消息]';
      const baseText = `${timeTag}${rawTxt}`;
      const isRecentVoiceAudio = x.type === 'voicemsg' && x.audioData && String(x.audioData).startsWith('data:audio/') && (filtered.length - idx <= 4);
      if (isRecentVoiceAudio) {
        const dataUrl = String(x.audioData);
        const mimeMatch = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        const mime = (mimeMatch?.[1] || 'audio/webm').toLowerCase();
        const b64 = mimeMatch?.[2] || '';
        const fmt = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'mp4'
          : (mime.includes('mpeg') || mime.includes('mp3') ? 'mp3'
          : (mime.includes('wav') ? 'wav'
          : (mime.includes('ogg') ? 'ogg' : 'webm')));
        if (b64) {
          return {
            role: r,
            content: [
              { type: 'text', text: `${baseText}（请直接听取这段语音的真实内容、语气与情绪后自然回应，不要只复述秒数）` },
              { type: 'input_audio', input_audio: { data: b64, format: fmt } }
            ],
            _voiceFallbackText: baseText,
            _voiceAudioDataUrl: dataUrl,
            _voiceMsgRef: x
          };
        }
      }
      if (cs?.visionEnabled && x.type === 'image' && x.image && filtered.length - idx <= 6) {
        return {
          role: r,
          content: [
            { type: 'text', text: `${baseText}（请观察图片中的画面、文字与细节后自然回应）` },
            { type: 'image_url', image_url: { url: x.image } }
          ]
        };
      }
      return { role: r, content: baseText };
    });
  }

  let msgBottomTab = 'contacts';
  let chatMultiSelect = false;
  const selectedMsgIds = new Set();

  function renderMessagesSubView(opts = {}) {
    if (opts.charId !== undefined) activeChatCharId = opts.charId;
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    const svTitleAv = $('#svTitleAv');
    const svTopbar = $('#svTopbar');
    if (typeof A.syncSubViewOuterBg === 'function') {
      A.syncSubViewOuterBg(!activeChatCharId && (msgBottomTab === 'contacts' || msgBottomTab === 'moments'));
    }

    if (activeChatCharId === '__keep_memo__') {
      const u = A.getCurrentUser();
      if (!Array.isArray(A.state.keepMemos)) A.state.keepMemos = [];
      const memos = A.state.keepMemos;
      if (svTopbar) svTopbar.style.display = '';
      $('#svTitleMain').textContent = 'Note 备忘录';
      $('#svTitleSub').textContent = '';
      if (svTitleAv) {
        svTitleAv.hidden = false;
        svTitleAv.innerHTML = '<span style="display:grid;place-items:center;width:100%;height:100%;background:#18181b;color:#fff;"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4h12v16l-6-4-6 4V4z"/></svg></span>';
      }
      $('#svRightActions').innerHTML = `
        <button type="button" class="bare-icon-act" id="keepSearchBtn" title="搜索备忘" aria-label="搜索备忘">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        </button>
        <button type="button" class="bare-icon-act" id="keepMenuBtn" title="清空" aria-label="清空">
          <svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      `;

      svBody.classList.add('chat-mode');
      const q = String(window._keepMemoQ || '').trim().toLowerCase();
      const filtered = q ? memos.filter((m) => String(m.text || '').toLowerCase().includes(q)) : memos;
      const dateStr = (() => {
        const d = new Date();
        const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
        return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${w}`;
      })();

      svBody.innerHTML = `
        <div class="chat-stream" id="keepStream">
          <div style="align-self:center;font-size:11px;color:var(--ink-3);background:var(--card-2);padding:4px 12px;border-radius:99px;margin-bottom:4px;">${escapeHtml(dateStr)}</div>
          <div style="align-self:center;font-size:11.5px;color:var(--ink-2);background:var(--card-2);padding:6px 14px;border-radius:99px;text-align:center;max-width:86%;margin-bottom:8px;">发送任何您想要保存的文字、照片和链接。</div>
          ${filtered.map((m) => `
            <div class="chat-msg is-user">
              <div class="cm-av ${u?.avatarFrame ? 'has-frame' : ''}">${chatAvatarWithFrameHtml(u)}</div>
              <div class="cm-col">
                <div class="cm-meta">${escapeHtml(m.time || '')}</div>
                <div class="cm-bubble" data-keepid="${escapeAttr(m.id)}">
                  ${m.image ? `<img class="cm-sticker-img" src="${escapeAttr(m.image)}" loading="lazy" decoding="async" alt="备忘图片">` : ''}
                  ${m.text ? `<span>${escapeHtml(m.text)}</span>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
      svFooter.innerHTML = `
        <div class="chat-composer">
          <button class="cc-round-btn" id="keepImgBtn" type="button" title="图片">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 15l-5-5-11 11"/></svg>
          </button>
          <div class="cc-pill-wrap">
            <input type="text" id="keepInput" placeholder="记一点想留下的事..." />
          </div>
          <button class="send-pink" id="keepSendBtn" type="button" title="保存">${ICONS.send}</button>
          <input type="file" id="keepImgFile" accept="image/*" hidden>
        </div>
      `;

      const streamEl = $('#keepStream');
      if (streamEl) streamEl.scrollTop = streamEl.scrollHeight;
      const pushKeep = (text, image = '') => {
        const t = String(text || '').trim();
        if (!t && !image) return;
        A.state.keepMemos.push({ id: uid('km'), text: t, image, time: nowHM(), ts: Date.now() });
        A.saveState();
        renderMessagesSubView();
      };
      $('#keepSendBtn').onclick = () => pushKeep($('#keepInput').value);
      $('#keepInput').onkeydown = (e) => { if (e.key === 'Enter') pushKeep($('#keepInput').value); };
      $('#keepImgBtn').onclick = () => $('#keepImgFile').click();
      $('#keepImgFile').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const img = await A.readAndCompressImage(f, 760, 0.84);
        if (img) pushKeep('', img);
      };
      $('#keepSearchBtn').onclick = () => {
        openModal(`
          <h3>搜索备忘录</h3>
          <div class="field"><input id="keepSearchInp" value="${escapeAttr(window._keepMemoQ || '')}" placeholder="输入关键词…"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="keepSearchReset">全部</button>
            <button type="button" class="btn accent" id="keepSearchGo">搜索</button>
          </div>
        `);
        $('#keepSearchReset').onclick = () => { window._keepMemoQ = ''; closeModal(); renderMessagesSubView(); };
        $('#keepSearchGo').onclick = () => { window._keepMemoQ = $('#keepSearchInp').value.trim(); closeModal(); renderMessagesSubView(); };
      };
      $('#keepMenuBtn').onclick = () => {
        if (!memos.length) return toast('备忘录还是空的');
        askConfirm('确定清空所有 Note 备忘记录吗？', () => {
          A.state.keepMemos = [];
          A.saveState();
          renderMessagesSubView();
        }, '清空');
      };
      $$('[data-keepid]', svBody).forEach((el) => {
        el.onclick = () => {
          const id = el.dataset.keepid;
          askConfirm('删除这条备忘吗？', () => {
            A.state.keepMemos = A.state.keepMemos.filter((x) => x.id !== id);
            A.saveState();
            renderMessagesSubView();
          }, '删除');
        };
      });
      return;
    }

    if (activeChatCharId) {
      if (svTopbar) svTopbar.style.display = '';
      const isGrpChat = activeChatCharId.startsWith('grp_');
      const grp = isGrpChat ? getGroupObj(activeChatCharId) : null;
      const ch = isGrpChat ? grp : A.getEntityById(activeChatCharId);
      if (!ch) { activeChatCharId = ''; return renderMessagesSubView(); }
      const u = A.getCurrentUser();
      const cs = getChatSettingsFor(ch.id);
      const msgs = getChatListFor(ch.id);
      if (!isGrpChat && msgs.length > 0) {
        let lastUserIdx = -1;
        let lastAiIdx = -1;
        for (let i = msgs.length - 1; i >= 0; i--) {
          if (lastUserIdx < 0 && msgs[i]?.role === 'user') lastUserIdx = i;
          if (lastAiIdx < 0 && msgs[i]?.role === 'assistant') lastAiIdx = i;
          if (lastUserIdx >= 0 && lastAiIdx >= 0) break;
        }
        if (lastUserIdx >= 0 && lastAiIdx > lastUserIdx) {
          const uMsg = msgs[lastUserIdx];
          if (!uMsg.readByChar && !cs._readHoldPending) uMsg.readByChar = true;
        }
      }
      const charMembers = isGrpChat ? (grp.memberIds || []).map((id) => A.getChar(id)).filter(Boolean) : [];
      const npcMembers = isGrpChat ? (grp.npcs || []) : [];
      const totalGrpCount = isGrpChat ? (charMembers.length + npcMembers.length + (grp.userKicked ? 0 : 1)) : 0;
      const displayName = isGrpChat ? `${grp.groupName || '群聊'} (${totalGrpCount})` : (cs.remark || ch.name);

      if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
      $('#svTitleMain').textContent = displayName;
      const charAutoStatus = !isGrpChat && ch ? (typeof A.getCharAutoMoodLabel === 'function' ? A.getCharAutoMoodLabel(ch) : (ch.moodState || '')) : '';
      const isReplyingNow = !!(cs._replyingLock && (Date.now() - Number(cs._replyingStartedAt || 0)) < 90000);
      const statusJpEnMap = [
        [/在线|空闲|有空|闲着/, 'オンライン · Online'],
        [/睡觉|休息|晚安|犯困|补觉/, 'おやすみ中 · Sleeping'],
        [/工作|加班|忙|开会/, 'お仕事中 · Busy'],
        [/上课|学习|备考|自习/, '勉強中 · Studying'],
        [/通勤|路上|出门|逛街/, 'お出かけ中 · Out'],
        [/洗澡|洗漱/, 'お風呂中 · Away'],
        [/吃饭|用餐|干饭|喝茶|喝咖啡/, 'ごはん中 · Dining'],
        [/开心|心情不错|愉悦|快乐/, 'ごきげん · Happy'],
        [/慵懒|松弛|发呆|放空/, 'まったり · Chill'],
        [/听歌|音乐/, '音楽鑑賞 · Listening']
      ];
      const formatSubStatus = (raw) => {
        if (!raw) return 'オンライン · Online';
        const hit = statusJpEnMap.find(([re]) => re.test(raw));
        return hit ? hit[1] : `● ${raw}`;
      };
      $('#svTitleSub').textContent = isGrpChat ? 'グループチャット · GROUP' : formatSubStatus(charAutoStatus);
      svTitleAv.hidden = false;
      svTitleAv.innerHTML = isGrpChat
        ? A.avatarHtml({ name: grp.groupName || '群', avatar: grp.groupAvatar || '' })
        : A.avatarHtml(ch);

      $('#svRightActions').innerHTML = `
        <button type="button" class="bare-icon-act" id="chatMoreBtn" title="${isGrpChat ? '群聊设置' : '聊天设置'}" aria-label="${isGrpChat ? '群聊设置' : '聊天设置'}">
          <svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="18" cy="12" r="1.5" fill="currentColor"/></svg>
        </button>
      `;
      $('#chatMoreBtn').onclick = () => A.openSubView('msgsettings', { charId: ch.id });

      svBody.classList.add('chat-mode');
      const bgUrlClean = String(cs.chatBgUrl || '').trim();
      const bgStyle = bgUrlClean ? `background-image:url('${escapeAttr(bgUrlClean)}');background-size:cover;background-position:center;background-repeat:no-repeat;` : '';
      const pageSize = Math.max(60, cs._renderLimit || 60);
      const startOffset = Math.max(0, msgs.length - pageSize);
      const sliceMsgs = msgs.slice(startOffset);
      const loadMoreHtml = startOffset > 0
        ? `<div style="text-align:center;margin:4px 0 8px;"><button type="button" class="mini-btn" id="chatLoadEarlierBtn">查看更早消息（还有 ${startOffset} 条）</button></div>`
        : '';
      let prevMsgTs = 0;
      const freshCutoff = Date.now() - 2500;
      const lastMsgId = sliceMsgs.length ? sliceMsgs[sliceMsgs.length - 1]?.id : '';
      let lastUserMsgId = '';
      let lastInnerMsgId = '';
      for (let i = sliceMsgs.length - 1; i >= 0; i--) {
        if (!lastUserMsgId && sliceMsgs[i]?.role === 'user' && !sliceMsgs[i]?.recalled) lastUserMsgId = sliceMsgs[i].id;
        if (!lastInnerMsgId && sliceMsgs[i]?.role === 'assistant' && !sliceMsgs[i]?.recalled && sliceMsgs[i]?.innerData) lastInnerMsgId = sliceMsgs[i].id;
        if (lastUserMsgId && lastInnerMsgId) break;
      }
      const streamHtml = sliceMsgs.length ? sliceMsgs.map((m) => {
        let divHtml = '';
        const mTs = Number(m.ts) || 0;
        if (mTs) {
          const prevD = prevMsgTs ? new Date(prevMsgTs) : null;
          const curD = new Date(mTs);
          const dayChanged = !prevD || prevD.toDateString() !== curD.toDateString();
          const gapLarge = prevMsgTs && (mTs - prevMsgTs >= 10 * 60 * 1000);
          if (dayChanged || gapLarge) {
            divHtml = `<div class="msg-time-divider" style="display:flex;align-items:center;gap:10px;margin:8px auto;width:78%;"><span style="flex:1;min-width:20px;height:1px;background:var(--line);display:block;"></span><span style="font-size:10.5px;letter-spacing:1.2px;color:var(--ink-3);font-family:ui-monospace,monospace;flex:none;">${escapeHtml(formatChatDividerTs(mTs))}</span><span style="flex:1;min-width:20px;height:1px;background:var(--line);display:block;"></span></div>`;
          }
          prevMsgTs = mTs;
        }
        if (m.role === 'system' || m.recalled) {
          return `${divHtml}<div style="align-self:center;font-size:10.5px;color:var(--ink-3);background:var(--card-2);padding:3px 11px;margin:-4px 0;border-radius:99px;border:1px solid var(--line);cursor:pointer;" data-mid="${m.id}">${escapeHtml(m.content || '')}</div>`;
        }
        let speakerObj = u;
        let speakerName = u?.name || '我';
        if (m.role !== 'user') {
          if (isGrpChat) {
            if (m.senderNpcName) {
              speakerObj = npcMembers.find((n) => n.name === m.senderNpcName) || (A.state.npcs || []).find((n) => n.name === m.senderNpcName) || { name: m.senderNpcName };
              speakerName = m.senderNpcName;
            } else if (m.senderCharId) {
              speakerObj = A.getEntityById(m.senderCharId) || { name: '群友' };
              speakerName = speakerObj.name || '群友';
            } else {
              speakerObj = charMembers[0] || npcMembers[0] || { name: '群友' };
              speakerName = speakerObj.name || '群友';
            }
          } else {
            speakerObj = ch;
            speakerName = displayName;
          }
        } else if (isGrpChat && grp.myGroupNick) {
          speakerName = grp.myGroupNick;
        }
        const speakerKey = m.role === 'user' ? 'user' : (m.senderNpcName || m.senderCharId || '');
        const grpBadge = isGrpChat ? getGroupMemberLevelBadgeHtml(grp, speakerKey) : '';
        const isFresh = m.id === lastMsgId && Number(m.ts) >= freshCutoff;
        return `${divHtml}
          <div class="chat-msg ${m.role === 'user' ? 'is-user' : ''} ${isFresh ? 'is-fresh-msg' : ''} ${chatMultiSelect ? 'is-multi' : ''} ${selectedMsgIds.has(m.id) ? 'is-selected' : ''}" ${chatMultiSelect ? `data-msel="${escapeAttr(m.id)}"` : ''}>
            ${chatMultiSelect ? `<input type="checkbox" class="msel-chk" ${selectedMsgIds.has(m.id) ? 'checked' : ''} aria-label="选择消息" style="flex:none;align-self:center;width:16px;height:16px;accent-color:var(--accent);margin-right:2px;pointer-events:none;">` : ''}
            <div class="cm-av ${speakerObj?.avatarFrame ? 'has-frame' : ''}" ${!chatMultiSelect && m.role === 'assistant' ? `data-pat-target="${escapeAttr(speakerName || ch.name)}"` : ''}>${chatAvatarWithFrameHtml(speakerObj)}</div>
            <div class="cm-col">
              <div class="cm-meta">${isGrpChat ? `${escapeHtml(speakerName)}${grpBadge} · ` : ''}${escapeHtml(m.time || '')}</div>
              ${m.role === 'assistant' && m.thinking ? `<button type="button" data-think-mid="${m.id}" style="align-self:flex-start;border:none;background:transparent;padding:0 0 2px;margin:0;font-size:10px;line-height:1.2;color:var(--ink-3);opacity:.72;cursor:pointer;letter-spacing:.3px;">碎碎念</button>` : ''}
              ${m.quote ? `<div class="msg-quote-ref">${escapeHtml(m.quote.sender || '')}：${escapeHtml(String(m.quote.text || '').slice(0, 60))}</div>` : ''}
              <div style="position:relative;width:fit-content;max-width:100%;">
                <div class="cm-bubble ${(m.type === 'sticker' && m.stickerImage) || (m.type === 'image' && m.image) ? 'is-sticker-card' : ''} ${m.type === 'share_feed' ? 'is-feed-card' : ''} ${['redpacket', 'transfer', 'food', 'gift', 'gacha_gift', 'drink_treat', 'loc_share_invite', 'voicemsg', 'voice'].includes(m.type) || /^\[(?:VOICEMSG|语音消息|语音)(?:\s+\d+"|\s*[:：])?\s*[^\]]+\]$/i.test(String(m.content || '').trim()) ? 'is-struct-card' : ''}" data-mid="${m.id}">
                  ${renderMsgContentInner(m)}
                  ${m.translation ? `<div style="margin-top:5px;padding-top:5px;border-top:1px dashed var(--line);font-size:11.5px;color:var(--ink-2);">${escapeHtml(m.translation)}</div>` : ''}
                </div>
                ${m.role === 'assistant' && m.innerData && m.id === lastInnerMsgId ? `<button type="button" data-inner-mid="${m.id}" title="查看心声与撤回草稿" aria-label="查看心声与撤回草稿" style="position:absolute;left:100%;bottom:2px;margin-left:5px;display:inline-flex;align-items:center;justify-content:center;width:12px;height:12px;border:none;background:transparent;padding:0;cursor:pointer;opacity:.82;"><span style="width:5.5px;height:5.5px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 2px var(--accent-soft);display:block;"></span></button>` : ''}
              </div>
              ${!isGrpChat && m.role === 'user' && m.id === lastUserMsgId && m.readByChar ? '<div class="cm-read">已读</div>' : ''}
            </div>
          </div>
        `;
      }).join('') : '<div class="empty" style="margin-top:40px;">还没有消息记录，发一句话打个招呼吧</div>';

      const typingSpeakerObj = isGrpChat ? (cs._typingSpeaker || null) : ch;
      const typingStatusText = String(cs._typingStatus || (isGrpChat ? '正在输入…' : '对方正在输入中')).replace(/…+$/, '');
      const typingBubbleHtml = (isReplyingNow && (!isGrpChat || typingSpeakerObj)) ? `
        <div class="chat-msg is-typing-msg" id="wxTypingBubbleRow">
          <div class="cm-av ${typingSpeakerObj?.avatarFrame ? 'has-frame' : ''}">${chatAvatarWithFrameHtml(typingSpeakerObj)}</div>
          <div class="cm-col">
            ${isGrpChat ? `<div class="cm-meta">${escapeHtml(typingSpeakerObj?.name || '群友')}</div>` : ''}
            <div class="cm-bubble is-typing-bubble">${escapeHtml(typingStatusText)}<span class="typing-dots"><i>.</i><i>.</i><i>.</i></span></div>
          </div>
        </div>
      ` : '';

      const curLtTrack = A.state.currentTrack || (A.state.customTracks || [])[0] || null;
      const ltChar = A.state.listenCharId ? A.getChar(A.state.listenCharId) : null;
      const ltMcp = A.state.mcp?.listenTogether;
      const isListeningThisChat = !isGrpChat && !!(
        (A.state.listenTogether && (curLtTrack || ltMcp?.songTitle) && (!A.state.listenCharId || A.state.listenCharId === ch.id))
        || (ltMcp?.enabled && ltMcp?.songTitle && (!A.state.listenCharId || A.state.listenCharId === ch.id))
      );
      const ltTitle = curLtTrack?.title || ltMcp?.songTitle || '正在播放';
      const ltArtist = curLtTrack?.artist || ltMcp?.artist || '';
      const listenStripHtml = isListeningThisChat ? `
        <div class="listen-strip" id="wxListenStrip">
          <span class="ls-txt">正和 ${escapeHtml(ltChar?.name || ch.name)} 一起听 · ${escapeHtml(ltTitle)}${ltArtist ? ` - ${escapeHtml(ltArtist)}` : ''}</span>
          <button type="button" class="mini-btn" id="wxStopListenBtn">关闭</button>
        </div>
      ` : '';

      svBody.innerHTML = `
        ${cs.chatCss ? `<style>${cs.chatCss}</style>` : ''}
        ${cs.chatChromeCss ? `<style>${cs.chatChromeCss}</style>` : ''}
        ${listenStripHtml}
        <div class="chat-stream" id="chatStream" style="${bgStyle}">${loadMoreHtml}${streamHtml}${typingBubbleHtml}</div>
      `;

      const quoteBarHtml = cs._replyQuote?.text
        ? `<div class="chat-reply-bar" id="chatReplyBar"><span>引用 ${escapeHtml(cs._replyQuote.sender || '对方')}：${escapeHtml(cs._replyQuote.text)}</span><button type="button" id="chatReplyCancelBtn">×</button></div>`
        : '';

      svFooter.innerHTML = chatMultiSelect ? `
        <div class="chat-composer" style="justify-content:space-between;">
          <button class="btn" id="wxMultiCancelBtn" type="button">取消 (${selectedMsgIds.size})</button>
          <button class="btn danger" id="wxMultiDelBtn" type="button">批量删除 (${selectedMsgIds.size})</button>
        </div>
      ` : `
        ${quoteBarHtml}
        <div class="chat-composer">
          <button class="cc-round-btn" id="wxRerollBtn" type="button" title="重新生成">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
          </button>
          <div class="cc-pill-wrap">
            <input type="text" id="wxMsgInput" placeholder="输入消息..." />
            <button type="button" class="chat-mic-btn" id="wxChatMicBtn" title="发送语音条 / 语音输入" aria-label="语音输入">
              <svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/></svg>
            </button>
          </div>
          <button class="cc-round-btn" id="wxPlusToggleBtn" type="button" title="更多">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          <button class="send-pink" id="wxSendBtn" type="button" title="发送">${ICONS.send}</button>
        </div>
      `;

      const streamEl = $('#chatStream');
      streamEl.scrollTop = streamEl.scrollHeight;
      if ($('#wxStopListenBtn')) {
        $('#wxStopListenBtn').onclick = () => {
          A.state.listenTogether = false;
          A.state.listenCharId = '';
          if (A.state.mcp?.listenTogether) {
            A.state.mcp.listenTogether.enabled = false;
            A.state.mcp.listenTogether.songTitle = '';
            A.state.mcp.listenTogether.artist = '';
          }
          A.saveState();
          if (typeof A.syncHomeMusicCard === 'function') A.syncHomeMusicCard();
          renderMessagesSubView();
        };
      }
      if ($('#chatLoadEarlierBtn')) {
        $('#chatLoadEarlierBtn').onclick = () => {
          cs._renderLimit = (cs._renderLimit || 60) + 60;
          renderMessagesSubView();
        };
      }

      if (chatMultiSelect) {
        if ($('#wxMultiCancelBtn')) {
          $('#wxMultiCancelBtn').onclick = () => {
            chatMultiSelect = false;
            selectedMsgIds.clear();
            renderMessagesSubView();
          };
        }
        if ($('#wxMultiDelBtn')) {
          $('#wxMultiDelBtn').onclick = () => {
            if (!selectedMsgIds.size) return toast('请先点击选择要删除的消息');
            const cnt = selectedMsgIds.size;
            askConfirm(`确定删除选中的 ${cnt} 条消息吗？`, () => {
              A.state.chats[ch.id] = msgs.filter((x) => !selectedMsgIds.has(x.id));
              selectedMsgIds.clear();
              chatMultiSelect = false;
              A.saveState();
              renderMessagesSubView();
              toast(`已删除 ${cnt} 条消息`);
            }, '批量删除');
          };
        }
      }

      if ($('#wxPlusToggleBtn')) $('#wxPlusToggleBtn').onclick = () => openChatDrawer(ch, 'main');
      if ($('#wxChatMicBtn')) {
        let chatRec = null;
        let mediaRec = null;
        let mediaStream = null;
        let audioChunks = [];
        let micPressTimer = null;
        let micRecording = false;
        let micStartAt = 0;
        const micBtn = $('#wxChatMicBtn');
        const sendVoiceBubble = (txt, durationSec = null, audioData = '') => {
          const clean = String(txt || '').trim();
          if (!clean) return;
          const sec = Number.isFinite(Number(durationSec)) && Number(durationSec) > 0 ? Math.max(1, Math.round(Number(durationSec))) : undefined;
          msgs.push({ id: uid('m'), role: 'user', type: 'voicemsg', content: clean, ...(sec ? { durationSec: sec } : {}), ...(audioData ? { audioData } : {}), time: nowHM(), ts: Date.now() });
          if (isGrpChat) grp.updatedAt = Date.now();
          A.saveState();
          renderMessagesSubView();
        };
        const cleanupMedia = () => {
          if (mediaStream) { try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (_) {} mediaStream = null; }
          mediaRec = null;
          audioChunks = [];
        };
        const openManualVoiceModal = () => {
          openModal(`
            <h3>发送语音消息</h3>
            <div class="field"><label>语音内容（长按麦克风可直接录音，轻点也可文字发语音条）</label><input id="vmTxtInp" placeholder="说点什么…"></div>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="vmSendBtn">发送语音</button></div>
          `);
          $('#vmSendBtn').onclick = () => {
            const t = $('#vmTxtInp').value.trim();
            if (!t) return;
            closeModal();
            sendVoiceBubble(t);
          };
        };
        const startMicHold = async (e) => {
          if (e && e.button !== undefined && e.button !== 0) return;
          if (micPressTimer || micRecording) return;
          micPressTimer = setTimeout(async () => {
            micPressTimer = null;
            micRecording = true;
            micStartAt = Date.now();
            micBtn.classList.add('listening');
            toast('正在录音，松开发送语音…');
            if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
              try {
                mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', ''].find((m) => !m || MediaRecorder.isTypeSupported(m));
                mediaRec = new MediaRecorder(mediaStream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
                audioChunks = [];
                mediaRec.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) audioChunks.push(ev.data); };
                mediaRec.start();
              } catch (_) { cleanupMedia(); }
            }
            const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
            const isEmbeddedWebView = /^(kelivo|file|about|data|blob):/i.test(location.protocol || '');
            if (!isEmbeddedWebView && SpeechRec) {
              try {
                const rec = new SpeechRec();
                rec.lang = 'zh-CN';
                rec.interimResults = false;
                rec.onresult = (ev) => {
                  const t = ev.results?.[0]?.[0]?.transcript || '';
                  if (t.trim()) micBtn.dataset.voiceText = t.trim();
                };
                rec.onerror = () => {};
                rec.start();
                chatRec = rec;
              } catch (_) {}
            }
          }, 260);
        };
        const stopMicHold = () => {
          if (micPressTimer) {
            clearTimeout(micPressTimer);
            micPressTimer = null;
            openManualVoiceModal();
            return;
          }
          if (!micRecording) return;
          micRecording = false;
          micBtn.classList.remove('listening');
          const sec = Math.max(1, Math.round((Date.now() - micStartAt) / 1000));
          if (chatRec) { try { chatRec.stop(); } catch (_) {} chatRec = null; }
          const recognized = (micBtn.dataset.voiceText || '').trim();
          delete micBtn.dataset.voiceText;
          const typed = ($('#wxMsgInput')?.value || '').trim();
          const labelTxt = recognized
            ? (typed ? `${recognized}（${typed}）` : recognized)
            : (typed ? `${typed}（${sec}秒语音消息）` : `（${sec}秒语音消息）`);
          if (mediaRec && mediaRec.state !== 'inactive') {
            const recRef = mediaRec;
            recRef.onstop = () => {
              const blob = new Blob(audioChunks, { type: recRef.mimeType || 'audio/webm' });
              cleanupMedia();
              if (blob.size > 0) {
                const r = new FileReader();
                r.onload = (ev) => sendVoiceBubble(labelTxt, sec, String(ev.target?.result || ''));
                r.onerror = () => sendVoiceBubble(labelTxt, sec);
                r.readAsDataURL(blob);
              } else {
                sendVoiceBubble(labelTxt, sec);
              }
            };
            try { recRef.stop(); } catch (_) { cleanupMedia(); sendVoiceBubble(labelTxt, sec); }
            return;
          }
          cleanupMedia();
          sendVoiceBubble(labelTxt, sec);
        };
        micBtn.addEventListener('pointerdown', startMicHold);
        micBtn.addEventListener('pointerup', stopMicHold);
        micBtn.addEventListener('pointercancel', stopMicHold);
        micBtn.addEventListener('pointerleave', () => { if (micRecording) stopMicHold(); else { clearTimeout(micPressTimer); micPressTimer = null; } });
        micBtn.addEventListener('contextmenu', (e) => e.preventDefault());
      }

      const findMid = (el) => el.closest('[data-mid]')?.dataset?.mid || '';
      let streamPressTimer = null;
      let streamLongFired = false;
      const cancelStreamPress = () => { clearTimeout(streamPressTimer); streamPressTimer = null; };
      streamEl.addEventListener('pointerdown', (e) => {
        const target = e.target.closest('[data-mid]');
        if (!target) return;
        streamLongFired = false;
        clearTimeout(streamPressTimer);
        streamPressTimer = setTimeout(() => {
          streamPressTimer = null;
          streamLongFired = true;
          const m = msgs.find((x) => x.id === target.dataset.mid);
          if (m) openMsgActions(ch, cs, m, msgs);
        }, 450);
      });
      streamEl.addEventListener('pointerup', cancelStreamPress);
      streamEl.addEventListener('pointermove', cancelStreamPress);
      streamEl.addEventListener('pointercancel', cancelStreamPress);
      streamEl.addEventListener('contextmenu', (e) => {
        const mid = findMid(e.target);
        if (!mid) return;
        e.preventDefault();
        const m = msgs.find((x) => x.id === mid);
        if (m) openMsgActions(ch, cs, m, msgs);
      });
      streamEl.onclick = (e) => {
        if (chatMultiSelect) {
          const row = e.target.closest('[data-msel]');
          if (row) {
            const sid = row.dataset.msel;
            if (selectedMsgIds.has(sid)) selectedMsgIds.delete(sid);
            else selectedMsgIds.add(sid);
            renderMessagesSubView();
          }
          return;
        }
        const patAv = e.target.closest('[data-pat-target]');
        if (patAv) {
          e.stopPropagation();
          const targetNm = patAv.dataset.patTarget || ch.name;
          const myNm = (isGrpChat && grp.myGroupNick) ? grp.myGroupNick : (u?.name || '我');
          const rawPat = String(cs.patText || '拍了拍对方').replace(/\{\{char\}\}/g, targetNm);
          const patMsg = rawPat.includes(targetNm) ? `${myNm} ${rawPat}` : `${myNm} ${rawPat.replace(/对方/g, targetNm)}`;
          msgs.push({ id: uid('m'), role: 'system', type: 'system', content: patMsg, time: nowHM(), ts: Date.now() });
          A.saveState();
          renderMessagesSubView();
          return;
        }
        if (streamLongFired) { streamLongFired = false; return; }
        const thinkBtn = e.target.closest('[data-think-mid]');
        if (thinkBtn) {
          e.stopPropagation();
          const mObj = msgs.find((x) => x && x.id === thinkBtn.dataset.thinkMid);
          if (mObj?.thinking) openThinkingCardPanel(ch, mObj);
          return;
        }
        const innerBtn = e.target.closest('[data-inner-mid]');
        if (innerBtn) {
          e.stopPropagation();
          const mObj = msgs.find((x) => x && x.id === innerBtn.dataset.innerMid);
          if (mObj?.innerData) openChatInnerMindTheater(ch, mObj.innerData, msgs);
          return;
        }
        const rpBtn = e.target.closest('[data-grprp]');
        if (rpBtn && isGrpChat) {
          e.stopPropagation();
          const rpMsg = msgs.find((x) => x && x.id === rpBtn.dataset.grprp);
          if (rpMsg) openGroupRedPacketDetailModal(grp, rpMsg);
          return;
        }
        if (e.target.closest('[data-locjump]')) { A.openSubView('map'); return; }
        const voiceTxtBtn = e.target.closest('[data-voicetxt]');
        if (voiceTxtBtn) {
          e.stopPropagation();
          const card = voiceTxtBtn.closest('.voice-msg-wrap')?.querySelector('.voice-msg-card');
          const txtEl = card?.querySelector('.voice-msg-txt');
          if (txtEl) txtEl.style.display = txtEl.style.display === 'none' ? 'block' : 'none';
          return;
        }
        const voiceCard = e.target.closest('.voice-msg-card');
        if (voiceCard) {
          e.stopPropagation();
          const mid = voiceCard.dataset.voiceId;
          const msgObj = msgs.find((x) => x && x.id === mid);
          const txtEl = voiceCard.querySelector('.voice-msg-txt');
          const tip = voiceCard.querySelector('.voice-msg-tip');
          if (msgObj && msgObj.audioData) {
            if (window._ovoVoiceAudio) { try { window._ovoVoiceAudio.pause(); } catch (_) {} }
            voiceCard.classList.add('playing');
            if (tip) tip.textContent = '播放中…';
            try {
              const audioEl = new Audio(msgObj.audioData);
              window._ovoVoiceAudio = audioEl;
              audioEl.onended = () => {
                voiceCard.classList.remove('playing');
                if (tip) tip.textContent = '点击收听';
              };
              audioEl.onerror = () => {
                voiceCard.classList.remove('playing');
                if (tip) tip.textContent = '点击收听';
              };
              audioEl.play().catch(() => {
                voiceCard.classList.remove('playing');
                if (tip) tip.textContent = '点击收听';
              });
            } catch (_) {
              voiceCard.classList.remove('playing');
              if (tip) tip.textContent = '点击收听';
            }
            return;
          }
          if (txtEl) txtEl.style.display = txtEl.style.display === 'none' ? 'block' : 'none';
          const isPlaying = voiceCard.classList.toggle('playing');
          if (tip) tip.textContent = isPlaying ? '播放中…' : '点击收听';
          if (isPlaying) {
            clearTimeout(voiceCard._playTimer);
            voiceCard._playTimer = setTimeout(() => {
              voiceCard.classList.remove('playing');
              if (tip) tip.textContent = '点击收听';
            }, 2200);
          }
          if (isPlaying) {
            const msgObj = msgs.find((x) => x && x.id === voiceCard.dataset.voiceId);
            if (msgObj) speakCharVoice(ch, msgObj.content);
          }
          return;
        }
        const feedEl = e.target.closest('[data-feedurl]');
        if (feedEl) {
          const u = feedEl.dataset.feedurl;
          if (u && /^https?:\/\//i.test(u)) window.open(u, '_blank', 'noopener');
        }
      };

      if ($('#chatReplyCancelBtn')) {
        $('#chatReplyCancelBtn').onclick = () => {
          delete cs._replyQuote;
          A.saveState();
          renderMessagesSubView();
        };
      }

      const isLiveRealtime = !!(cs.autoMessage && Number(cs.autoMsgInterval) === 0);
      const sendChat = async (aiOnly = false, reason = 'normal', forceReply = false) => {
        if (isGrpChat && grp.userKicked) {
          return toast('你已被移出该群聊，无法发送消息');
        }
        const needAiReply = aiOnly || forceReply || isLiveRealtime;
        if (needAiReply && cs._replyingLock && (Date.now() - Number(cs._replyingStartedAt || 0)) < 90000) {
          return;
        }
        if (!aiOnly) {
          const txt = $('#wxMsgInput').value.trim();
          if (!txt && !forceReply) return;
          if (txt) {
            if (!isGrpChat) {
              A.recordUserNightGoodnightIfMatch(txt, ch.id);
              delete cs._fullDayFollowup;
            }
            const msgObj = { id: uid('m'), role: 'user', content: txt, time: nowHM(), ts: Date.now(), readByChar: false };
            if (cs._replyQuote) {
              msgObj.quote = { ...cs._replyQuote };
              delete cs._replyQuote;
            }
            msgs.push(msgObj);
            if (!isGrpChat) cs._readHoldPending = true;
            if (isGrpChat) grp.updatedAt = Date.now();
            $('#wxMsgInput').value = '';
            A.saveState();
            renderMessagesSubView();
          }
          if (!forceReply && !isLiveRealtime) return;
        }
        cs._replyingLock = true;
        cs._replyingStartedAt = Date.now();
        const chatCtrl = new AbortController();
        cs._replyAbortCtrl = chatCtrl;
        if (A.currentSubView === 'messages' && activeChatCharId === ch.id) {
          renderMessagesSubView();
        }
        try {
        if (aiOnly && !isGrpChat) {
          let changedRead = false;
          getChatListFor(ch.id).forEach((m) => {
            if (m && m.role === 'user' && !m.readByChar) { m.readByChar = true; changedRead = true; }
          });
          cs._readHoldPending = false;
          if (changedRead && A.currentSubView === 'messages' && activeChatCharId === ch.id) {
            A.saveState();
            renderMessagesSubView();
          }
        }
        if (isGrpChat) {
          if (!A.state.api?.url || !A.state.api?.key) {
            return toast('已发送（配置 API 后群友将自动回复）');
          }
          const limit = cs.ctxLimit || 26;
          const recent = getChatListFor(grp.id).slice(-limit);
          const mutedSet = new Set(grp.mutedMembers || []);
          const adminSet = new Set(grp.groupAdmins || []);
          const busyChars = charMembers.filter((mc) => !mutedSet.has(mc.id) && isCharBusyNow(mc, 0));
          const busySet = new Set(busyChars.map((mc) => mc.id));
          const activeCharMembers = charMembers.filter((mc) => !mutedSet.has(mc.id) && !busySet.has(mc.id));
          if (!activeCharMembers.length && !npcMembers.filter((nc) => !mutedSet.has(nc.id)).length) {
            return toast('群里大家现在都在忙，暂未看手机');
          }
          const charLines = activeCharMembers.map((mc) => {
            const segs = [`【角色 · ${mc.name}${adminSet.has(mc.id) ? '(群管理员)' : ''}】`];
            if (String(mc.role || '').trim()) segs.push(`身份：${String(mc.role).trim()}`);
            if (String(mc.gender || '').trim()) segs.push(`性别：${String(mc.gender).trim()}`);
            if (String(mc.persona || '').trim()) segs.push(`人设：${String(mc.persona).trim()}`);
            if (String(mc.prompt || '').trim()) segs.push(`补充：${String(mc.prompt).trim()}`);
            return segs.join('；');
          });
          const npcLines = npcMembers.filter((nc) => !mutedSet.has(nc.id)).map((nc) => {
            const isOwn = grp.isExternalGroup && (nc.id === grp.groupOwnerId || nc.isForumOwner);
            const roleTag = isOwn ? '群主' : (adminSet.has(nc.id) ? '群管理员' : String(nc.role || '').trim());
            const segs = [`【群友 · ${nc.name}${roleTag ? `(${roleTag})` : ''}】`];
            if (String(nc.gender || '').trim()) segs.push(`性别：${String(nc.gender).trim()}`);
            if (String(nc.role || '').trim()) segs.push(`身份：${String(nc.role).trim()}`);
            if (String(nc.persona || '').trim()) segs.push(`性格：${String(nc.persona).trim()}`);
            return segs.join('；');
          });
          const mutedNames = [
            ...charMembers.filter((mc) => mutedSet.has(mc.id)).map((mc) => mc.name),
            ...npcMembers.filter((nc) => mutedSet.has(nc.id)).map((nc) => nc.name)
          ];
          const busyNames = busyChars.map((mc) => mc.name);
          const allLines = [...charLines, ...npcLines].join('\n');
          const adminCanMuteHint = adminSet.size > 0
            ? '（本群群管理员有权维护秩序，如有人刷屏或太皮，管理员可用独立一行 [GROUP_MUTE:成员名字] 将其禁言或 [GROUP_UNMUTE:成员名字] 解除禁言，也可颁发头衔 [GROUP_TAG:成员名字|头衔名]）'
            : '';
          const ownerRuleHint = grp.isExternalGroup
            ? `\n【外部网友群规则】本群群主是「${grp.groupOwnerName || '群主'}」，用户只是普通群成员。若用户严重违规，群主可附带 [GROUP_KICK_USER:原因] 移出用户，或 [GROUP_KICK_MEMBER:成员名字] 移出他人，也可 [GROUP_LEAVE:成员名字] 退群。`
            : '\n（如有人因吵架或有事想退群可附带 [GROUP_LEAVE:成员名字]，移出成员可附带 [GROUP_KICK_MEMBER:成员名字]）';
          const grpLoreBlock = typeof A.buildEffectiveLoreBlock === 'function'
            ? A.buildEffectiveLoreBlock(recent.slice(-6).map((x) => x.content || '').join('\n'), grp.id)
            : '';
          const grpSumBlock = cs.summary ? `【本群往期记忆摘要】\n${cs.summary}\n` : '';
          const stkHint = (cs?.shareStickers !== false && Array.isArray(A.state.stickers) && A.state.stickers.length)
            ? ` 可用的表情包：${A.state.stickers.slice(0, 10).map((s) => s.desc || '表情').join('、')}，某人想发表情包时单独拆成一条“名字：[STICKER:名称]”。`
            : '';
          const grpSysPrompt =
            `【群聊模式 · 多人真实群聊】\n群名：${grp.groupName || '群聊'}\n` +
            (grp.groupNotice ? `群公告/主题：${grp.groupNotice}\n` : '') +
            (grp.myGroupNick ? `用户在本群的昵称：${grp.myGroupNick}\n` : '') +
            (grpLoreBlock ? `${grpLoreBlock}\n` : '') +
            grpSumBlock +
            `群内可发言成员（除用户外）：\n${allLines || '（当前群友全被禁言中）'}\n` +
            (mutedNames.length ? `【当前被禁言成员（严禁代其发言）】：${mutedNames.join('、')}\n` : '') +
            (busyNames.length ? `【当前在忙/未看手机成员（严禁代其发言）】：${busyNames.join('、')}\n` : '') +
            `群聊要求：请让群里的成员像真人在聊天群一样自然聊天、互怼、接梗或回应用户。每条发言务必用“名字：发言内容”格式开头，用“|||”或空行分隔每一条消息气泡，每次总气泡数在 1~12 条之间自然波动，不要每人平均排队念台词。如果用户消息里 @了某人，被 @ 到的人务必优先回应。可自然附带 [GROUP_SYS:播报内容] 或发群红包 [GROUP_RP:总金额|份数|留言|发红包人名字]。${stkHint}${adminCanMuteHint}${ownerRuleHint}`;
          const grpHist = recent.map((x) => {
            const spk = x.role === 'user'
              ? (grp.myGroupNick || u?.name || '我')
              : (x.senderNpcName || A.getEntityById(x.senderCharId)?.name || '群友');
            return { role: x.role === 'user' ? 'user' : 'assistant', content: x.role === 'system' ? `[系统] ${x.content}` : `${spk}：${x.content}` };
          });
          const gRes = await A.callAI(grpSysPrompt, grpHist, 900, { pxAnim: false, modelOverride: cs.modelOverride || '', signal: chatCtrl.signal });
          if (gRes.aborted) return;
          if (gRes.ok && gRes.text) {
            if (cs.genImgEnabled) {
              const gImgM = gRes.text.match(/\[(?:GEN_IMG|SEND_IMG|DRAW|IMG|生图|图片)[:：]([^\]]+)\]/i);
              if (gImgM) generateChatMoodImage({ id: grp.id, name: grp.groupName || '群聊' }, cs, gImgM[1].trim(), getChatListFor(grp.id));
            }
            const rawLines = gRes.text
              .replace(/\[(?:GEN_IMG|SEND_IMG|DRAW|IMG|生图|图片)[:：][^\]]+\]/gi, '')
              .replace(/(\[(?:GROUP_SYS|GROUP_RP|GROUP_MUTE|GROUP_UNMUTE|GROUP_TAG|GROUP_KICK_USER|GROUP_KICK_MEMBER|GROUP_LEAVE):[^\]]+\]|\[GROUP_KICK_USER\])/gi, (m) => `\n\n${m}\n\n`)
              .split(/\|\|\|+|\r?\n+/)
              .map((s) => s.trim())
              .filter(Boolean);
            const list = getChatListFor(grp.id);
            const sleepSeg = (ms) => new Promise((r) => setTimeout(r, ms));
            for (let si = 0; si < rawLines.length; si++) {
              const seg = rawLines[si];
              const isSilentSys = /^\[(?:GROUP_MUTE|GROUP_UNMUTE|GROUP_TAG|GROUP_KICK|GROUP_LEAVE):/i.test(seg) || /^\[GROUP_KICK_USER\]$/i.test(seg);
              if (!isSilentSys && A.currentSubView === 'messages' && activeChatCharId === grp.id) {
                let tSpk = null;
                const spM = seg.match(/^([^：:\n]{1,16})[：:]\s*([\s\S]+)$/);
                if (spM) {
                  const rName = spM[1].trim();
                  const hitC = charMembers.find((mc) => mc.name === rName || rName.includes(mc.name));
                  const hitN = npcMembers.find((nc) => nc.name === rName || rName.includes(nc.name));
                  if (hitC && !mutedSet.has(hitC.id) && !busySet.has(hitC.id)) tSpk = hitC;
                  else if (hitN && !mutedSet.has(hitN.id)) tSpk = hitN;
                  else if (!hitC && !hitN && rName !== (grp.myGroupNick || u?.name || '我')) tSpk = { name: rName, avatar: '' };
                } else {
                  const grpRpM = seg.match(/^\[GROUP_RP:([^\]]+)\]$/i);
                  if (grpRpM) {
                    const ps = grpRpM[1].split('|').map((x) => x.trim());
                    const sName = ps[3] || '';
                    if (sName) tSpk = charMembers.find((mc) => mc.name === sName) || npcMembers.find((nc) => nc.name === sName) || { name: sName, avatar: '' };
                  }
                  if (!tSpk) tSpk = activeCharMembers[0] || npcMembers.find((nc) => !mutedSet.has(nc.id)) || null;
                }
                if (tSpk) {
                  const isVoiceSeg = /\[(?:VOICEMSG|语音消息|语音)[:：]/i.test(seg);
                  cs._typingSpeaker = tSpk;
                  cs._typingStatus = isVoiceSeg ? '正在说话' : '正在输入';
                  renderMessagesSubView();
                  const charCount = seg.replace(/^[^：:\n]{1,16}[：:]\s*/, '').replace(/\[[^\]]+\]/g, '').length;
                  let delayMs = isVoiceSeg ? 1100 : Math.min(2600, Math.max(850, 650 + charCount * 45));
                  if (si > 0 && Math.random() < 0.3) delayMs += 900 + Math.floor(Math.random() * 1100);
                  await sleepSeg(delayMs);
                }
              }
              const beforeLen = list.length;
              const gSysM = seg.match(/^\[GROUP_SYS:([^\]]+)\]$/i);
              const gRpM = seg.match(/^\[GROUP_RP:([^\]]+)\]$/i);
              const gMuteM = seg.match(/^\[GROUP_MUTE:([^\]]+)\]$/i);
              const gUnmuteM = seg.match(/^\[GROUP_UNMUTE:([^\]]+)\]$/i);
              const gTagM = seg.match(/^\[GROUP_TAG:([^\]]+)\]$/i);
              const gKickUserM = seg.match(/^\[GROUP_KICK_USER(?::([^\]]*))?\]$/i);
              const gKickMemM = seg.match(/^\[GROUP_KICK_MEMBER:([^\]]+)\]$/i);
              const gLeaveM = seg.match(/^\[GROUP_LEAVE:([^\]]+)\]$/i);
              if (gSysM) {
                list.push({ id: uid('m'), role: 'system', type: 'system', content: gSysM[1].trim(), time: nowHM(), ts: Date.now() });
              } else if (gKickUserM && grp.isExternalGroup) {
                grp.userKicked = true;
                list.push({ id: uid('m'), role: 'system', type: 'system', content: `${grp.myGroupNick || u?.name || '你'} 已被群主移出群聊`, time: nowHM(), ts: Date.now() });
              } else if (gKickMemM || gLeaveM) {
                const isKick = !!gKickMemM;
                const rawName = (isKick ? gKickMemM[1] : gLeaveM[1]).trim();
                const hitChar = charMembers.find((mc) => mc.name === rawName || rawName.includes(mc.name));
                const hitNpc = npcMembers.find((nc) => nc.name === rawName || rawName.includes(nc.name));
                const hit = hitChar || hitNpc;
                if (hit) {
                  if (hitChar) grp.memberIds = (grp.memberIds || []).filter((x) => x !== hit.id);
                  else grp.npcs = (grp.npcs || []).filter((x) => x.id !== hit.id);
                  grp.groupAdmins = (grp.groupAdmins || []).filter((x) => x !== hit.id);
                  grp.mutedMembers = (grp.mutedMembers || []).filter((x) => x !== hit.id);
                  list.push({ id: uid('m'), role: 'system', type: 'system', content: isKick ? `${hit.name} 已被群主移出群聊` : `${hit.name} 退出了群聊`, time: nowHM(), ts: Date.now() });
                }
              } else if (gTagM) {
                const ps = gTagM[1].split('|').map((x) => x.trim());
                const rawT = ps[0] || '';
                const tagT = ps[1] || '';
                const allT = [
                  { key: 'user', name: grp.myGroupNick || u?.name || '我' },
                  ...charMembers.map((c) => ({ key: c.id, name: c.name })),
                  ...npcMembers.map((n) => ({ key: n.id, name: n.name }))
                ];
                const hit = allT.find((t) => t.name === rawT || (rawT && rawT.includes(t.name)));
                if (hit && tagT) {
                  if (!grp.memberSpecialTags || typeof grp.memberSpecialTags !== 'object') grp.memberSpecialTags = {};
                  grp.memberSpecialTags[hit.key] = tagT.slice(0, 12);
                  list.push({ id: uid('m'), role: 'system', type: 'system', content: `管理员 授予 ${hit.name} 专属头衔「${tagT.slice(0, 12)}」`, time: nowHM(), ts: Date.now() });
                }
              } else if (gMuteM || gUnmuteM) {
                const isM = !!gMuteM;
                const rawT = (isM ? gMuteM[1] : gUnmuteM[1]).trim();
                const hit = [...charMembers, ...npcMembers].find((t) => t.name === rawT || rawT.includes(t.name));
                if (hit) {
                  if (!Array.isArray(grp.mutedMembers)) grp.mutedMembers = [];
                  if (isM && !grp.mutedMembers.includes(hit.id)) {
                    grp.mutedMembers.push(hit.id);
                    list.push({ id: uid('m'), role: 'system', type: 'system', content: `管理员 将 ${hit.name} 禁言了`, time: nowHM(), ts: Date.now() });
                  } else if (!isM && grp.mutedMembers.includes(hit.id)) {
                    grp.mutedMembers = grp.mutedMembers.filter((x) => x !== hit.id);
                    list.push({ id: uid('m'), role: 'system', type: 'system', content: `管理员 解除了 ${hit.name} 的禁言`, time: nowHM(), ts: Date.now() });
                  }
                }
              } else if (gRpM) {
                const ps = gRpM[1].split('|').map((x) => x.trim());
                const totAmt = Math.max(0.5, parseFloat(ps[0]) || 20);
                const cnt = Math.max(1, Math.min(10, parseInt(ps[1], 10) || 3));
                const senderName = ps[3] || charMembers[0]?.name || npcMembers[0]?.name || '群友';
                const portions = splitGroupRedPacketAmounts(totAmt, cnt, 'lucky');
                list.push({
                  id: uid('m'), role: 'assistant', type: 'redpacket', isGroupRp: true, rpKind: 'lucky',
                  senderName, amount: totAmt.toFixed(2), totalCount: cnt, portions, grabs: [],
                  note: ps[2] || '手慢无～', content: `[群红包] ${senderName} 发了 ¥${totAmt.toFixed(2)}（共${cnt}个）`, time: nowHM(), ts: Date.now()
                });
                list.push({ id: uid('m'), role: 'system', type: 'system', content: `${senderName} 发出了一个拼手气红包`, time: nowHM(), ts: Date.now() });
              } else {
                let senderCharId = '';
                let senderNpcName = '';
                let msgBody = seg;
                const spMatch = seg.match(/^([^：:\n]{1,16})[：:]\s*([\s\S]+)$/);
                if (spMatch) {
                  const rawName = spMatch[1].trim();
                  const foundChar = charMembers.find((mc) => mc.name === rawName || rawName.includes(mc.name));
                  const foundNpc = npcMembers.find((nc) => nc.name === rawName || rawName.includes(nc.name));
                  if (foundChar) {
                    if (mutedSet.has(foundChar.id) || busySet.has(foundChar.id)) continue;
                    senderCharId = foundChar.id;
                    msgBody = spMatch[2].trim();
                  } else if (foundNpc) {
                    if (mutedSet.has(foundNpc.id)) continue;
                    senderNpcName = foundNpc.name;
                    msgBody = spMatch[2].trim();
                  } else if (rawName !== (grp.myGroupNick || u?.name || '我')) {
                    senderNpcName = rawName;
                    msgBody = spMatch[2].trim();
                  }
                } else {
                  const fallbackSpk = activeCharMembers[0] || npcMembers.find((nc) => !mutedSet.has(nc.id));
                  if (fallbackSpk) {
                    if (activeCharMembers.some((c) => c.id === fallbackSpk.id)) senderCharId = fallbackSpk.id;
                    else senderNpcName = fallbackSpk.name;
                  }
                }
                const stkM = msgBody.match(/^\[(?:STICKER|表情包|表情)[:：]([^\]]+)\]$/i);
                if (stkM && cs?.shareStickers !== false) {
                  const stkKw = stkM[1].trim();
                  const allStks = Array.isArray(A.state.stickers) ? A.state.stickers : [];
                  const matchedStk = allStks.find((s) => `${s.desc || ''} ${s.moodTags || ''} ${s.surface || ''}`.toLowerCase().includes(stkKw.toLowerCase())) || allStks[0];
                  if (matchedStk) {
                    list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'sticker', stickerImage: matchedStk.image || '', stickerName: matchedStk.desc || stkKw, content: `[STICKER:${matchedStk.desc || stkKw}]`, time: nowHM(), ts: Date.now() });
                  } else {
                    list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'text', content: msgBody, time: nowHM(), ts: Date.now() });
                  }
                const voiceM = msgBody.match(/\[(?:VOICEMSG|VOICE|语音消息|语音)[:：]([^\]]+)\]/i);
                if (voiceM) {
                  const vTxt = voiceM[1].trim();
                  msgBody = msgBody.replace(/\[(?:VOICEMSG|VOICE|语音消息|语音)[:：][^\]]+\]/gi, '').trim();
                  if (msgBody) {
                    list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'text', content: msgBody, time: nowHM(), ts: Date.now() });
                  }
                  if (vTxt) {
                    list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'voicemsg', content: vTxt, time: nowHM(), ts: Date.now() });
                  }
                } else {
                  const stkM = msgBody.match(/\[(?:STICKER|表情包|表情)[:：]([^\]]+)\]/i);
                  if (stkM) {
                    const stkKw = stkM[1].trim();
                    msgBody = msgBody.replace(/\[(?:STICKER|表情包|表情)[:：][^\]]+\]/gi, '').trim();
                    if (msgBody) {
                      list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'text', content: msgBody, time: nowHM(), ts: Date.now() });
                    }
                    if (cs?.shareStickers !== false) {
                      const allStks = Array.isArray(A.state.stickers) ? A.state.stickers : [];
                      const matchedStk = allStks.find((s) => `${s.desc || ''} ${s.moodTags || ''} ${s.surface || ''}`.toLowerCase().includes(stkKw.toLowerCase())) || allStks[0];
                      if (matchedStk) {
                        list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'sticker', stickerImage: matchedStk.image || '', stickerName: matchedStk.desc || stkKw, content: `[STICKER:${matchedStk.desc || stkKw}]`, time: nowHM(), ts: Date.now() });
                      }
                    }
                    continue;
                  }
                  list.push({ id: uid('m'), role: 'assistant', senderCharId, senderNpcName, type: 'text', content: msgBody, time: nowHM(), ts: Date.now() });
                }
              }
            }
              if (si < rawLines.length - 1 && list.length > beforeLen && A.currentSubView === 'messages' && activeChatCharId === grp.id) {
                delete cs._typingSpeaker;
                delete cs._typingStatus;
                renderMessagesSubView();
              }
            }
            delete cs._typingSpeaker;
            delete cs._typingStatus;
            grp.updatedAt = Date.now();
            A.saveState();
            A.syncAllUI();
            if (A.currentSubView === 'messages' && activeChatCharId === grp.id) renderMessagesSubView();
            if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function' && cs.longMemory) {
              A.maybeAutoSyncCrossPlatformSummary({ id: grp.id, name: grp.groupName || '群聊' }, cs).catch(() => {});
            }
          } else {
            toast(gRes.error || '回复失败');
          }
          return;
        }
        if (reason === 'normal' && !aiOnly) {
          const prevNonUser = [...msgs].reverse().find((m) => m && m.role === 'assistant' && !m.recalled);
          const lastAssistantAt = Number(prevNonUser?.ts || 0);
          const inActiveChatWindow = !!(lastAssistantAt && (Date.now() - lastAssistantAt) < 12 * 60000);
          const explicitBusyActive = Number(ch.busyUntil || 0) > Date.now();
          const hasPendingBusyTask = Array.isArray(A.state.scheduledTasks) && A.state.scheduledTasks.some((t) => t && t.charId === ch.id && t.status === 'pending' && Number(t.dueAt) > Date.now() && /忙完|回来|稍后|睡醒|下班|下课/.test(String(t.title || '')));
          const explicitMoodBusy = !inActiveChatWindow && /睡觉|休息中|开会中|开车中|洗澡中|正忙|勿扰/.test(String(ch.moodState || ''));
          const scheduleBusy = !inActiveChatWindow && A.isCharBusyAway(ch, 0.25);
          if (explicitBusyActive || hasPendingBusyTask || explicitMoodBusy || scheduleBusy) {
            const lastUserMsgId = [...msgs].reverse().find((m) => m.role === 'user')?.id || '';
            if (lastUserMsgId && lastUserMsgId !== cs._busyLastUserMsgId) {
              cs._busyStreak = (Number(cs._busyStreak) || 0) + 1;
              cs._busyLastUserMsgId = lastUserMsgId;
            }
            const streak = Number(cs._busyStreak) || 0;
            if (streak < 5 && !(streak >= 3 && Math.random() < 0.55) && (streak >= 3 || Math.random() < 0.72)) {
              A.saveState();
              if (Math.random() < 0.72 && A.state.api?.url && A.state.api?.key) {
                const bgFeedRoll = Math.random();
                setTimeout(() => {
                  if (bgFeedRoll < 0.34 && typeof A._refreshForumSilent === 'function') {
                    A._refreshForumSilent().catch(() => {});
                  } else if (bgFeedRoll < 0.68) {
                    generateRandomInsContent(null, { silent: true }).catch(() => {});
                  } else {
                    refreshMomentsWithAI({ silent: true }).catch(() => {});
                  }
                }, 80);
              }
              return toast(`${ch.name} 正在忙，暂未看手机`);
            }
            cs._busyStreak = 0;
          } else {
            cs._busyStreak = 0;
          }
        }
        const limit = cs.ctxLimit || 26;
        if (cs.mcpSurfEnabled && A.state.mcp?.enabled && typeof A.autoRefreshMcpIfNeeded === 'function') {
          A.autoRefreshMcpIfNeeded(false).catch(() => {});
        }
        const recent = getChatListFor(ch.id).slice(-limit);
        const recentText = recent.slice(-6).map((x) => x.content).join('\n');
        const isFullDayMode = !!(cs.autoMessage && Number(cs.autoMsgInterval) === -1);
        const fullDaySchedHint = isFullDayMode
          ? ' 如果聊天中临时起意、约好新事或需要记下新安排，可自主附带 [SCHEDULE_EVENT:时间表达|事情标题|到点回来接话内容|msg或call] 插入日程；没有需要就跳过。'
          : '';
        const extraHint = (reason === 'auto'
          ? '现在是你主动找对方发消息的时间点，请自然开个小话题、分享近况、粘人撒娇或关心对方；多条短消息用 ||| 或空行分隔成独立气泡。'
          : '你们正在短信/消息聊天中，请用自然有真人感的口吻回复；发多条短消息时用 ||| 或空行分隔成独立气泡，认真说长段话时不必硬拆。') + fullDaySchedHint;
        const sys = A.buildCharSystemPrompt(ch, extraHint, recentText, ch.id);
        const hist = buildTimedChatHistory(recent, cs);
        let res = await A.callAI(sys, hist, 720, { pxAnim: false, modelOverride: cs.modelOverride || '', signal: chatCtrl.signal });
        if (res.aborted) return;
        if (res.ok && res.text && typeof A.invokeMcpOrPluginTool === 'function') {
          const toolCalls = [...res.text.matchAll(/\[MCP_CALL:([^\]|]+)(?:\|([^\]]*))?\]/gi)];
          if (toolCalls.length) {
            const toolResults = [];
            for (const m of toolCalls.slice(0, 3)) {
              const tName = (m[1] || '').trim();
              const tArgs = (m[2] || '{}').trim();
              const tRes = await A.invokeMcpOrPluginTool(tName, tArgs);
              toolResults.push(`[工具 ${tName} 返回]：${tRes.ok ? (typeof tRes.result === 'string' ? tRes.result : JSON.stringify(tRes.result)) : `失败(${tRes.error || '未知错误'})`}`);
            }
            const cleanedRound1 = res.text.replace(/\[MCP_CALL:[^\]]+\]/gi, '').trim();
            const followRes = await A.callAI(
              sys,
              [...hist, { role: 'assistant', content: cleanedRound1 || '（调用工具查询中）' }, { role: 'user', content: `系统工具执行完毕，结果如下：\n${toolResults.join('\n')}\n请结合工具结果自然回复对方（不要再重复输出 [MCP_CALL:...]）。` }],
              760,
              { pxAnim: false, modelOverride: cs.modelOverride || '', signal: chatCtrl.signal }
            );
            if (followRes.aborted) return;
            if (followRes.ok && followRes.text) res = followRes;
            else res.text = cleanedRound1;
          }
        }
        if (res.ok && res.text) {
          if (aiOnly && cs._lastBatchId) {
            if (Array.isArray(A.state.scheduledTasks)) A.state.scheduledTasks = A.state.scheduledTasks.filter((t) => t.batchId !== cs._lastBatchId);
            if (Array.isArray(A.state.schedules)) A.state.schedules = A.state.schedules.filter((s) => s.batchId !== cs._lastBatchId);
          }
          const turnBatchId = uid('batch');
          cs._lastBatchId = turnBatchId;
          cs._readHoldPending = false;
          getChatListFor(ch.id).forEach((m) => { if (m && m.role === 'user') m.readByChar = true; });
          const rawReplyText = typeof A.runPluginPromptHooks === 'function' ? A.runPluginPromptHooks(ch, res.text) : res.text;
          const { reply, innerData } = extractInnerDraftPayload(rawReplyText);
          const hadSchedTag = /\[SCHEDULE_EVENT:/i.test(reply);
          const parsed = applyCharProtocolTags(ch, cs, reply.replace(/\[MCP_CALL:[^\]]+\]/gi, '').trim(), getChatListFor(ch.id), { batchId: turnBatchId });
          if (!parsed.skip && parsed.text) {
            const segs = parsed.text
              .split(/\|\|\|+|\r?\n\s*\r?\n/)
              .map((s) => cleanReplyTimestampNoise(s))
              .filter(Boolean);
            if (innerData && segs[0]) innerData.surface = segs[0];
            segs.forEach((seg, idx) => {
              const msgItem = { id: uid('m'), batchId: turnBatchId, role: 'assistant', content: seg, time: nowHM(), ts: Date.now() };
              if (idx === segs.length - 1 && innerData) msgItem.innerData = innerData;
              if (idx === segs.length - 1 && res.thinking) msgItem.thinking = res.thinking;
              getChatListFor(ch.id).push(msgItem);
            });
            const hasTurnSched = Array.isArray(A.state.scheduledTasks) && A.state.scheduledTasks.some((t) => t && t.batchId === turnBatchId);
            if (!hadSchedTag && !hasTurnSched) {
              inspectPlainReplyForHiddenAlarms(ch, parsed.text, turnBatchId);
            }
          }
          if (cs.autoMessage && Number(cs.autoMsgInterval) === -1) {
            const roll = Math.random();
            const mins = roll < 0.34 ? (3 + Math.random() * 2) : (roll < 0.68 ? (5 + Math.random() * 5) : (10 + Math.random() * 20));
            cs._fullDayFollowup = { dueAt: Date.now() + Math.round(mins * 60000), done: false, firstTriggeredAt: 0, mildAnxietyDone: false, bombardDone: false };
          }
          if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
            A.maybeAutoSyncCrossPlatformSummary(ch, cs).catch(() => {});
          } else if (cs.longMemory && typeof A.distillChatSummaryIfOverflow === 'function') {
            A.distillChatSummaryIfOverflow(cs, ch).catch(() => {});
          }
          if (typeof A.maybeRunBgPersonaFilter === 'function') {
            A.maybeRunBgPersonaFilter(ch, getChatListFor(ch.id)).catch(() => {});
          }
          A.saveState();
          A.syncAllUI();
          if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
        } else if (res.noApi) {
          toast('已发送（配置 API 后可生成自动回复）');
        } else {
          toast(res.error || '回复失败');
        }
        } finally {
          cs._replyingLock = false;
          cs._replyingStartedAt = 0;
          cs._replyAbortCtrl = null;
          delete cs._typingSpeaker;
          delete cs._typingStatus;
          if (A.currentSubView === 'messages' && activeChatCharId === ch.id) {
            renderMessagesSubView();
          }
        }
      };

      const sendBtn = $('#wxSendBtn');
      if (sendBtn) {
        let sendPressTimer = null;
        let sendLongFired = false;
        const startSendPress = (e) => {
          if (e && e.button !== undefined && e.button !== 0) return;
          if (sendPressTimer) return;
          sendLongFired = false;
          sendPressTimer = setTimeout(() => {
            sendPressTimer = null;
            sendLongFired = true;
            sendChat(false, 'normal', true);
          }, 460);
        };
        const cancelSendPress = () => {
          if (sendPressTimer) {
            clearTimeout(sendPressTimer);
            sendPressTimer = null;
          }
        };
        sendBtn.addEventListener('pointerdown', startSendPress);
        sendBtn.addEventListener('touchstart', startSendPress, { passive: true });
        sendBtn.addEventListener('pointerup', cancelSendPress);
        sendBtn.addEventListener('touchend', cancelSendPress);
        sendBtn.addEventListener('pointerleave', cancelSendPress);
        sendBtn.addEventListener('pointercancel', cancelSendPress);
        sendBtn.addEventListener('touchcancel', cancelSendPress);
        sendBtn.addEventListener('contextmenu', (e) => e.preventDefault());
        sendBtn.onclick = () => {
          if (sendLongFired) { sendLongFired = false; return; }
          sendChat(false);
        };
      }
      if ($('#wxMsgInput')) $('#wxMsgInput').onkeydown = (e) => { if (e.key === 'Enter') sendChat(false); };
      const rerollBtn = $('#wxRerollBtn');
      if (rerollBtn) {
        let rrTimer = null;
        let rrLong = false;
        const cancelRr = () => { clearTimeout(rrTimer); rrTimer = null; };
        rerollBtn.addEventListener('pointerdown', (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          rrLong = false;
          cancelRr();
          if (!isGrpChat) {
            rrTimer = setTimeout(() => {
              rrTimer = null;
              rrLong = true;
              cs._readHoldPending = false;
              msgs.forEach((m) => { if (m && m.role === 'user') m.readByChar = true; });
              A.saveState();
              renderMessagesSubView();
              toast(`${ch.name} 已读消息`);
            }, 420);
          }
        });
        rerollBtn.addEventListener('pointerup', cancelRr);
        rerollBtn.addEventListener('pointercancel', cancelRr);
        rerollBtn.addEventListener('pointerleave', cancelRr);
        rerollBtn.onclick = () => {
          if (rrLong) { rrLong = false; return; }
          if (cs._replyingLock) {
            if (cs._replyAbortCtrl) {
              try { cs._replyAbortCtrl.abort(); } catch (_) {}
              cs._replyAbortCtrl = null;
            }
            cs._replyingLock = false;
            cs._replyingStartedAt = 0;
            delete cs._typingSpeaker;
            delete cs._typingStatus;
            renderMessagesSubView();
            return toast('已打断当前生成');
          }
          let cutIdx = msgs.length - 1;
          while (cutIdx >= 0 && (msgs[cutIdx].hiddenFromUser || msgs[cutIdx].role === 'system' || msgs[cutIdx].recalled)) {
            cutIdx--;
          }
          if (cutIdx < 0 || msgs[cutIdx].role !== 'assistant') {
            return toast('上一条不是 TA 的回复，长按发送键即可让 TA 回复');
          }
          let startIdx = cutIdx;
          while (startIdx > 0) {
            const prev = msgs[startIdx - 1];
            if (prev.role === 'assistant' || (prev.role === 'system' && !prev.hiddenFromUser && !prev.recalled && /对方|拍了拍/.test(prev.content || ''))) {
              startIdx--;
            } else {
              break;
            }
          }
          msgs.splice(startIdx, cutIdx - startIdx + 1);
          A.saveState();
          renderMessagesSubView();
          sendChat(true);
        };
      }
      return;
    }

    if (msgBottomTab === 'settings') {
      if (svTopbar) svTopbar.style.display = 'none';
      const u = A.getCurrentUser();
      const q = String(window._msgSetQ || '').trim().toLowerCase();
      const acc = A.accountsReg?.currentAccount ? A.accountsReg.accounts?.[A.accountsReg.currentAccount] : null;
      const rows = [
        { k: 'account', g: '个人信息', label: '账号', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2"/><path d="M14 10h4M14 14h3"/>' },
        { k: 'privacy', g: '个人信息', label: '隐私设定', icon: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>' },
        { k: 'backup', g: '备份与转移', label: '聊天记录备份', icon: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="2"/>' },
        { k: 'stickers', g: '商城', label: '贴图', icon: '<circle cx="12" cy="12" r="9"/><path d="M8.5 10h.01M15.5 10h.01M8.5 14.2a4.3 4.3 0 0 0 7 0"/>' },
        { k: 'theme', g: '商城', label: '主题', icon: '<path d="M12 3v8M5 11h14l1 5H4l1-5zM6 16v4h12v-4"/>' }
      ].filter((r) => !q || r.label.toLowerCase().includes(q) || r.g.toLowerCase().includes(q));
      const groups = [...new Set(rows.map((r) => r.g))];
      const themeNames = { blue: '晴空蓝', white: '纯净白', pink: '樱花粉', custom: '自定义' };

      svBody.innerHTML = `
        <div class="msg-set-head">
          <span>设置</span>
          <button type="button" class="msg-set-close" id="msgSetCloseBtn" aria-label="关闭">×</button>
        </div>
        <div class="msg-line-search">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          <input type="text" id="msgSetSearchInp" placeholder="搜索设置" value="${escapeAttr(window._msgSetQ || '')}" />
        </div>
        <button type="button" class="msg-set-prof" id="msgSetProfBtn">
          <div class="mlr-av">${A.avatarHtml(u)}</div>
          <span>个人资料</span>
          <span class="msg-set-chev">›</span>
        </button>
        <div class="msg-set-scroll">
          ${groups.map((g) => `
            <div class="msg-set-group">${escapeHtml(g)}</div>
            ${rows.filter((r) => r.g === g).map((r) => `
              <button type="button" class="msg-set-row" data-mset="${r.k}">
                <svg viewBox="0 0 24 24">${r.icon}</svg>
                <span>${escapeHtml(r.label)}</span>
                <span class="msg-set-chev">›</span>
              </button>
            `).join('')}
          `).join('')}
        </div>
      `;
      if (svFooter) svFooter.innerHTML = '';
      $('#msgSetCloseBtn').onclick = () => { msgBottomTab = 'contacts'; renderMessagesSubView(); };
      $('#msgSetProfBtn').onclick = () => A.openArchiveWithAnimation('user');
      $('#msgSetSearchInp').oninput = (e) => {
        window._msgSetQ = e.target.value;
        renderMessagesSubView();
        const inp = $('#msgSetSearchInp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      };
      $$('[data-mset]', svBody).forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.mset;
          if (k === 'account') {
            openModal(`
              <h3>账号信息</h3>
              <div class="field"><label>当前身份</label><input value="${escapeAttr(acc ? `@${acc.username}` : '本地访客')}" readonly></div>
              <div class="field"><label>显示名称</label><input id="msgAccNameInp" value="${escapeAttr(u?.name || '我')}"></div>
              <div class="field"><label>个人签名</label><input id="msgAccSigInp" value="${escapeAttr(u?.signature || '')}" placeholder="写一句签名…"></div>
              <div class="btn-row" style="justify-content:flex-end;">
                <button type="button" class="btn" id="msgAccCancel">取消</button>
                <button type="button" class="btn accent" id="msgAccSave">保存</button>
              </div>
            `);
            $('#msgAccCancel').onclick = closeModal;
            $('#msgAccSave').onclick = () => {
              if (u) {
                u.name = $('#msgAccNameInp').value.trim() || u.name || '我';
                u.signature = $('#msgAccSigInp').value.trim();
                A.saveState();
                A.syncAllUI(true);
              }
              closeModal();
              renderMessagesSubView();
              toast('账号资料已保存');
            };
          } else if (k === 'privacy') {
            A.state.maskPhoneDigits = !A.state.maskPhoneDigits;
            A.saveState();
            toast(A.state.maskPhoneDigits ? '已开启隐私号码隐藏' : '已关闭隐私号码隐藏');
          } else if (k === 'backup') {
            const chatCnt = Object.keys(A.state.chats || {}).length;
            openModal(`
              <h3>聊天记录备份</h3>
              <div class="muted" style="margin-bottom:10px;">当前已本地保存 ${chatCnt} 段单聊与 ${(A.state.groupChats || []).length} 个群聊记录。</div>
              <div class="btn-row" style="justify-content:flex-end;">
                <button type="button" class="btn" id="msgBkClose">关闭</button>
                <button type="button" class="btn accent" id="msgBkExport">导出 JSON</button>
              </div>
            `);
            $('#msgBkClose').onclick = closeModal;
            $('#msgBkExport').onclick = () => {
              const blob = new Blob([JSON.stringify(A.state, null, 2)], { type: 'application/json' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `蓝莓-chat-backup-${dateISO()}.json`;
              a.click();
              URL.revokeObjectURL(a.href);
              closeModal();
              toast('聊天记录备份已导出');
            };
          } else if (k === 'stickers') {
            A.openSubView('net_stickers');
          } else if (k === 'theme') {
            const curT = A.state.theme || 'white';
            openModal(`
              <h3>聊天主题 · ${escapeHtml(themeNames[curT] || curT)}</h3>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
                ${['blue', 'white', 'pink'].map((t) => `
                  <button type="button" class="btn ${curT === t ? 'accent' : ''}" data-mtheme="${t}" style="justify-content:center;">${themeNames[t]}</button>
                `).join('')}
              </div>
              <div class="btn-row" style="justify-content:flex-end;">
                <button type="button" class="btn" id="msgThemeClose">完成</button>
              </div>
            `);
            $$('[data-mtheme]', $('#ovoModalBody')).forEach((tb) => {
              tb.onclick = () => {
                A.state.theme = tb.dataset.mtheme;
                A.saveState();
                A.applyAppearance();
                closeModal();
                renderMessagesSubView();
                toast(`主题已切换为 ${themeNames[A.state.theme]}`);
              };
            });
            $('#msgThemeClose').onclick = closeModal;
          }
        };
      });
      return;
    }

    svBody.classList.remove('chat-mode');
    if (svTopbar) svTopbar.style.setProperty('display', 'none', 'important');
    if (svTitleAv) { svTitleAv.hidden = true; svTitleAv.innerHTML = ''; }
    $('#svTitleMain').textContent = '';
    $('#svTitleSub').textContent = '';
    $('#svRightActions').innerHTML = '';
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();

    svFooter.innerHTML = `
      <div class="msg-glass-dock-wrap">
        <div class="msg-glass-dock" id="msgBottomBar">
          <button type="button" class="msg-dock-pill ${msgBottomTab === 'contacts' ? 'active' : ''}" data-msgtab="contacts">
            <svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>
            <span>主页</span>
          </button>
          <button type="button" class="msg-dock-pill ${msgBottomTab === 'moments' ? 'active' : ''}" data-msgtab="moments">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M14.31 8l5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16L3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94"/></svg>
            <span>动态</span>
          </button>
          <button type="button" class="msg-dock-pill ${msgBottomTab === 'profile' ? 'active' : ''}" data-msgtab="profile">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
            <span>我的</span>
          </button>
        </div>
      </div>
    `;
    $$('[data-msgtab]', svFooter).forEach((b) => {
      b.onclick = () => { msgBottomTab = b.dataset.msgtab; renderMessagesSubView(); };
    });

    if (msgBottomTab === 'moments') {
      if (svTopbar) svTopbar.style.display = '';
      renderMomentsSubView({ embedded: true });
      return;
    }

    if (msgBottomTab === 'profile') {
      if (svTopbar) svTopbar.style.display = 'none';
      if (svFooter) svFooter.innerHTML = '';
      const u = A.getCurrentUser();
      const bg = String(u?.cardBg || '').trim();
      const statusTxt = String(u?.doing || u?.signature || '').trim() || '请输入一条状态消息。';
      const profEdit = !!window._msgProfEditMode;
      const svLayerEl = $('#subViewLayer');
      if (svLayerEl) svLayerEl.classList.remove('has-net-bg');

      if (profEdit) {
        svBody.classList.remove('chat-mode');
        const acc = A.accountsReg?.currentAccount ? A.accountsReg.accounts?.[A.accountsReg.currentAccount] : null;
        const userIdStr = acc?.username || u?.id || 'user_me';
        const allowId = u?.allowAddById !== false;
        svBody.innerHTML = `
          <div class="msg-prof-edit-wrap">
            <div class="msg-pe-topbar">
              <span>个人资料</span>
              <button type="button" class="msg-pe-close" id="msgProfEditClose" aria-label="关闭">×</button>
            </div>
            <div class="msg-pe-banner" style="${bg ? `background-image:url('${escapeAttr(bg)}')` : ''}">
              <button type="button" class="msg-pe-cam-av" id="msgPeAvBtn" aria-label="更换头像"><span class="msg-pe-av-core">${A.avatarHtml(u)}</span>${u?.avatarFrame ? `<img class="ms-av-frame" src="${escapeAttr(u.avatarFrame)}" style="width:${u.frameScale || 126}%;height:${u.frameScale || 126}%;left:calc(50% + ${u.frameX || 0}px);top:calc(50% + ${u.frameY || 0}px);transform:translate(-50%,-50%);" alt="">` : ''}<span class="msg-pe-cam-ic"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></span></button>
              <button type="button" class="msg-pe-cam-bg" id="msgPeBgBtn" aria-label="更换封面"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></button>
              <input type="file" id="msgPeAvFile" accept="image/*" hidden>
              <input type="file" id="msgPeBgFile" accept="image/*" hidden>
            </div>
            <div class="msg-pe-list">
              <button type="button" class="msg-pe-item" id="msgPeNameBtn">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-lbl">名字</div>
                  <div class="msg-pe-val">${escapeHtml(u?.name || '我')}</div>
                </div>
                <span class="msg-set-chev">›</span>
              </button>
              <button type="button" class="msg-pe-item" id="msgPeStatusBtn">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-lbl">状态消息</div>
                  <div class="msg-pe-val ${u?.signature || u?.doing ? '' : 'is-empty'}">${escapeHtml(u?.signature || u?.doing || '未设定')}</div>
                </div>
              </button>
              <div class="msg-pe-sep"></div>
              <div class="msg-pe-item">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-lbl">ID</div>
                  <div class="msg-pe-val">${escapeHtml(userIdStr)}</div>
                </div>
                <button type="button" class="msg-pe-copy-btn" id="msgPeCopyIdBtn">复制</button>
              </div>
              <div class="msg-pe-item">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-val">允许他人通过ID添加</div>
                </div>
                <button type="button" class="switch ${allowId ? 'on' : ''}" id="msgPeAllowIdToggle"></button>
              </div>
              <div class="msg-pe-sep"></div>
              <button type="button" class="msg-pe-item" id="msgPeQrBtn">
                <div class="msg-pe-item-main"><div class="msg-pe-val">我的二维码</div></div>
                <span class="msg-set-chev">›</span>
              </button>
              <div class="msg-pe-sep"></div>
              <button type="button" class="msg-pe-item" id="msgPeBirthBtn">
                <div class="msg-pe-item-main"><div class="msg-pe-val">生日</div></div>
                <span class="msg-pe-right-val">${escapeHtml(u?.birth || '未设定')}</span>
                <span class="msg-set-chev">›</span>
              </button>
              <div class="msg-pe-sep"></div>
              <button type="button" class="msg-pe-item" id="msgPeFrameBtn">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-val">设置我的头像框</div>
                  <div class="msg-pe-sub">${u?.avatarFrame ? '已装配头像框，点击调整或更换' : '上传透明底图片或填链接'}</div>
                </div>
                <span class="msg-set-chev">›</span>
              </button>
              <div class="msg-pe-sep"></div>
              <button type="button" class="msg-pe-item" id="msgPeMediaBtn">
                <div class="msg-pe-item-main">
                  <div class="msg-pe-val">设置个人资料头像与封面</div>
                  <div class="msg-pe-sub">为个人资料选择照片或视频</div>
                </div>
                <span class="msg-set-chev">›</span>
              </button>
            </div>
          </div>
        `;
        $('#msgProfEditClose').onclick = () => { window._msgProfEditMode = false; renderMessagesSubView(); };
        $('#msgPeAvBtn').onclick = () => { $('#msgPeAvFile').value = ''; $('#msgPeAvFile').click(); };
        $('#msgPeBgBtn').onclick = () => $('#msgPeBgFile').click();
        $('#msgPeMediaBtn').onclick = () => $('#msgPeBgFile').click();
        if ($('#msgPeFrameBtn')) $('#msgPeFrameBtn').onclick = () => openUserFrameModal(() => renderMessagesSubView());
        $('#msgPeAvFile').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f || !u) return;
          const cropped = await A.pickSquareAvatarImage(f, 400, 0.85);
          if (!cropped) return;
          u.avatar = cropped;
          A.saveState(true);
          A.syncAllUI(true);
          renderMessagesSubView();
          toast('头像已更新');
        };
        $('#msgPeBgFile').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f || !u) return;
          u.cardBg = await A.readAndCompressImage(f, 960, 0.85);
          A.saveState();
          renderMessagesSubView();
          toast('封面已更新');
        };
        $('#msgPeNameBtn').onclick = () => {
          openModal(`<h3>修改名字</h3><div class="field"><input id="msgPeNameInp" value="${escapeAttr(u?.name || '我')}"></div><div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn" id="msgPeNameCan">取消</button><button type="button" class="btn accent" id="msgPeNameOk">保存</button></div>`);
          $('#msgPeNameCan').onclick = closeModal;
          $('#msgPeNameOk').onclick = () => {
            if (u) { u.name = $('#msgPeNameInp').value.trim() || u.name || '我'; A.saveState(); A.syncAllUI(true); }
            closeModal();
            renderMessagesSubView();
          };
        };
        $('#msgPeStatusBtn').onclick = () => {
          if (typeof A.openUserStatusModal === 'function') A.openUserStatusModal();
        };
        $('#msgPeCopyIdBtn').onclick = async () => {
          try { await navigator.clipboard.writeText(userIdStr); toast('已复制 ID'); } catch (_) { toast(userIdStr); }
        };
        $('#msgPeAllowIdToggle').onclick = () => {
          if (u) { u.allowAddById = !allowId; A.saveState(); renderMessagesSubView(); }
        };
        $('#msgPeQrBtn').onclick = () => {
          const seedStr = String(userIdStr || 'paw');
          let h = 2166136261;
          for (let i = 0; i < seedStr.length; i++) {
            h ^= seedStr.charCodeAt(i);
            h = Math.imul(h, 16777619);
          }
          const cells = [];
          const n = 21;
          const isFinder = (r, c) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
          for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
              let on = false;
              if (isFinder(r, c)) {
                const rr = r >= n - 7 ? r - (n - 7) : r;
                const cc = c >= n - 7 ? c - (n - 7) : c;
                on = rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4);
              } else {
                h ^= (r * 31 + c * 17);
                h = Math.imul(h, 16777619);
                on = ((h >>> 0) % 100) < 46;
              }
              if (on) cells.push(`<rect x="${c + 2}" y="${r + 2}" width="1" height="1" fill="#18181b"/>`);
            }
          }
          const qrSvg = `<svg viewBox="0 0 25 25" width="236" height="236" style="background:#fff;border-radius:14px;display:block;margin:0 auto;">${cells.join('')}</svg>`;
          openModal(`<div id="msgQrOnlyBox" style="padding:2px 0;text-align:center;">${qrSvg}</div>`);
          if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
          const modalEl = $('#ovoModal');
          const modalCard = modalEl?.querySelector('.modal-card');
          if (modalCard) {
            modalCard.style.width = 'fit-content';
            modalCard.style.padding = '16px';
          }
          if (modalEl) {
            const onMask = (ev) => {
              if (ev.target === modalEl) {
                modalEl.removeEventListener('click', onMask);
                if (modalCard) { modalCard.style.width = ''; modalCard.style.padding = ''; }
                closeModal();
              }
            };
            modalEl.addEventListener('click', onMask);
          }
        };
        $('#msgPeBirthBtn').onclick = () => {
          openModal(`<h3>设置生日</h3><div class="field"><input id="msgPeBirthInp" type="date" value="${escapeAttr(u?.birth || '')}" style="display:block;width:100%;max-width:100%;min-width:0;height:38px;min-height:38px;line-height:38px;padding:0 10px;box-sizing:border-box;-webkit-appearance:none;appearance:none;"></div><div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn" id="msgPeBirthCan">取消</button><button type="button" class="btn accent" id="msgPeBirthOk">保存</button></div>`);
          $('#msgPeBirthCan').onclick = closeModal;
          $('#msgPeBirthOk').onclick = () => {
            if (u) { u.birth = $('#msgPeBirthInp').value.trim(); A.saveState(); }
            closeModal();
            renderMessagesSubView();
          };
        };
        return;
      }

      svBody.classList.add('chat-mode');
      svBody.innerHTML = `
        <div class="msg-prof-cover-card" style="${bg ? `background-image:url('${escapeAttr(bg)}')` : ''}">
          <div class="msg-prof-top">
            <button type="button" class="msg-prof-ic" id="msgProfCloseBtn" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
            <div class="msg-prof-top-r">
              <button type="button" class="msg-prof-ic" id="msgProfQrBtn" aria-label="二维码"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"/></svg></button>
              <button type="button" class="msg-prof-ic" id="msgProfSetBtn" aria-label="个人资料设置"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>
            </div>
          </div>
          <div class="msg-prof-center">
            <div class="msg-prof-av-wrap">
              <div class="msg-prof-av" id="msgProfAvBtn">${A.avatarHtml(u)}</div>
              ${u?.avatarFrame ? `<img class="ms-av-frame" src="${escapeAttr(u.avatarFrame)}" style="width:${u.frameScale || 126}%;height:${u.frameScale || 126}%;left:calc(50% + ${u.frameX || 0}px);top:calc(50% + ${u.frameY || 0}px);transform:translate(-50%,-50%);" alt="">` : ''}
            </div>
            <div class="msg-prof-name">${escapeHtml(u?.name || '我')}</div>
            <button type="button" class="msg-prof-status" id="msgProfStatusBtn">${escapeHtml(statusTxt)}</button>
            <div class="msg-prof-acts">
              <button type="button" class="msg-prof-act" id="msgProfDecoBtn">
                <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                <span>装饰</span>
              </button>
              <button type="button" class="msg-prof-act" id="msgProfNoteBtn">
                <svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4V4z"/></svg>
                <span>Note 备忘录</span>
              </button>
            </div>
          </div>
          <input type="file" id="msgProfCoverFile" accept="image/*" hidden>
        </div>
      `;
      $('#msgProfCloseBtn').onclick = () => { msgBottomTab = 'contacts'; renderMessagesSubView(); };
      $('#msgProfQrBtn').onclick = () => { window._msgProfEditMode = true; renderMessagesSubView(); };
      $('#msgProfSetBtn').onclick = () => { window._msgProfEditMode = true; renderMessagesSubView(); };
      $('#msgProfAvBtn').onclick = () => { window._msgProfEditMode = true; renderMessagesSubView(); };
      $('#msgProfStatusBtn').onclick = () => { if (typeof A.openUserStatusModal === 'function') A.openUserStatusModal(); };
      $('#msgProfDecoBtn').onclick = () => $('#msgProfCoverFile').click();
      $('#msgProfCoverFile').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f || !u) return;
        u.cardBg = await A.readAndCompressImage(f, 960, 0.85);
        A.saveState();
        renderMessagesSubView();
        toast('主页背景已更新');
      };
      $('#msgProfNoteBtn').onclick = () => { activeChatCharId = '__keep_memo__'; renderMessagesSubView(); };
      return;
    }

    if (msgBottomTab !== 'contacts') {
      svBody.innerHTML = `<div class="empty" style="margin-top:48px;">暂无内容</div>`;
      return;
    }

    const getChatLastTs = (chatId, updAt = 0) => {
      const list = getChatListFor(chatId).filter((m) => m && !m.hiddenFromUser && !m.recalled && m.type !== 'system_inner');
      const last = list.length ? list[list.length - 1] : null;
      const msgTs = Number(last?.ts) || 0;
      return Math.max(msgTs, list.length ? (Number(updAt) || 0) : 0);
    };

    const q = contactSearchQ.trim().toLowerCase();
    const rawEntries = [
      ...(A.state.chars || []).filter((c) => !c.contactDeleted).map((c) => ({ ent: c, isNpc: false })),
      ...(A.state.npcs || []).filter((n) => n.addedToContacts && !n.contactDeleted).map((n) => ({ ent: n, isNpc: true }))
    ].map((item) => {
      const cs = getChatSettingsFor(item.ent.id);
      const lastTs = getChatLastTs(item.ent.id, item.ent.updatedAt);
      const sortTs = cs.pinned ? Math.max(lastTs, Number(cs.pinnedAt) || Date.now()) : lastTs;
      return { ...item, cs, sortTs };
    }).filter((item) => {
      if (!q) return true;
      return ((item.cs.remark || '') + ' ' + (item.ent.name || '')).toLowerCase().includes(q);
    }).sort((a, b) => {
      const pinDiff = (b.cs.pinned ? 1 : 0) - (a.cs.pinned ? 1 : 0);
      if (pinDiff) return pinDiff;
      return b.sortTs - a.sortTs;
    });

    const groupList = [...(A.state.groupChats || [])].filter((g) => {
      if (!q) return true;
      return String(g.groupName || '').toLowerCase().includes(q);
    }).sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff) return pinDiff;
      const ta = a.pinned ? Math.max(getChatLastTs(a.id, a.updatedAt), Number(a.pinnedAt) || 0) : getChatLastTs(a.id, a.updatedAt);
      const tb = b.pinned ? Math.max(getChatLastTs(b.id, b.updatedAt), Number(b.pinnedAt) || 0) : getChatLastTs(b.id, b.updatedAt);
      return tb - ta;
    });

    const u = A.getCurrentUser();
    const userStatusTxt = String(u?.doing || u?.signature || u?.spritePose || '').trim() || '输入状态消息';
    const grpOpen = window._msgGroupsOpen !== false;
    const friendOpen = window._msgFriendsOpen !== false;

    svBody.innerHTML = `
      <div class="msg-line-toprow">
        <button type="button" class="bare-icon-act" id="msgHomeBackBtn" title="返回" aria-label="返回">
          <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
        </button>
        <div class="msg-line-topacts">
          <button type="button" class="bare-icon-act" id="msgKeepTopBtn" title="Note 备忘录" aria-label="Note 备忘录">
            <svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4V4z"/></svg>
          </button>
          <div class="ovo-pop-wrap">
            <button type="button" class="bare-icon-act" id="msgPlusActionBtn" title="添加好友 / 群聊" aria-label="添加">
              <svg viewBox="0 0 24 24"><circle cx="9.5" cy="8" r="3.5"/><path d="M3.5 19a6 6 0 0 1 12 0"/><path d="M19 8v6M16 11h6"/></svg>
            </button>
            <div class="ovo-pop-menu" id="messagesPlusPopover">
              <button type="button" class="ovo-pop-item" id="messagesAddFriendBtn">+ 好友</button>
              <div class="ovo-pop-sep"></div>
              <button type="button" class="ovo-pop-item" id="messagesAddGroupBtn">+ 群聊</button>
            </div>
          </div>
          <button type="button" class="bare-icon-act" id="msgSettingsTopBtn" title="设置" aria-label="设置">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
        </div>
      </div>

      <div class="msg-line-hero">
        <div class="mlh-left">
          <div class="mlh-name">${escapeHtml(u?.name || '我')}</div>
          <button type="button" class="mlh-status-btn" id="msgHeroStatusBtn">${escapeHtml(userStatusTxt)}</button>
        </div>
        <button type="button" class="mlh-av-wrap" id="msgHeroAvBtn" aria-label="个人信息">
          <span class="mlh-av">${A.avatarHtml(u)}</span>
          ${u?.avatarFrame ? `<img class="ms-av-frame" src="${escapeAttr(u.avatarFrame)}" style="width:${u.frameScale || 126}%;height:${u.frameScale || 126}%;left:calc(50% + ${u.frameX || 0}px);top:calc(50% + ${u.frameY || 0}px);transform:translate(-50%,-50%);" alt="">` : ''}
        </button>
      </div>

      <div class="msg-line-search">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input type="text" id="msgContactSearchInp" placeholder="搜索" value="${escapeAttr(contactSearchQ)}" />
        ${contactSearchQ ? '<button type="button" class="msg-line-clr" id="msgSearchClrBtn">×</button>' : ''}
      </div>

      <div class="msg-line-sec-head ${friendOpen ? '' : 'is-collapsed'}" id="msgToggleFriendsBtn">
        <span>好友 ${rawEntries.length}</span>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>
      </div>
      <div class="msg-line-sec-body ${friendOpen ? '' : 'is-collapsed'}" id="msgFriendsBody">
        <div class="msg-line-sec-inner">
          <div class="msg-line-list">
            ${rawEntries.length ? rawEntries.map(({ ent: c, cs }) => {
              const list = getChatListFor(c.id).filter((m) => m && !m.hiddenFromUser && m.type !== 'system_inner');
              const last = list[list.length - 1];
              const dName = cs.remark || c.name;
              return `
                <button type="button" class="msg-line-row" data-openchat="${c.id}">
                  <div class="mlr-av">${A.avatarHtml(c)}</div>
                  <div class="mlr-main">
                    <div class="mlr-name-row">
                      <span class="mlr-name">${escapeHtml(dName)}</span>
                      ${cs.pinned ? '<span class="msg-npc-tag">置顶</span>' : ''}
                      ${cs.specialCare ? '<span class="msg-npc-tag special">特别关注</span>' : ''}
                      ${cs.muted ? '<span class="msg-npc-tag">免打扰</span>' : ''}
                      ${c.blockedChat ? '<span class="msg-npc-tag" style="color:#d46565;border-color:rgba(212,101,101,.35);">已拉黑</span>' : ''}
                    </div>
                    <div class="mlr-sub">${escapeHtml(formatMsgListPreview(last))}</div>
                  </div>
                  <div class="mlr-time">${escapeHtml(last?.time || '')}</div>
                </button>
              `;
            }).join('') : '<div class="empty">暂无好友，点右上角添加</div>'}
          </div>
        </div>
      </div>

      ${groupList.length ? `
        <div class="msg-line-sec-head ${grpOpen ? '' : 'is-collapsed'}" id="msgToggleGroupsBtn">
          <span>群 ${groupList.length}</span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>
        </div>
        <div class="msg-line-sec-body ${grpOpen ? '' : 'is-collapsed'}" id="msgGroupsBody">
          <div class="msg-line-sec-inner">
            <div class="msg-line-list msg-line-list-cap">
              ${groupList.map((g) => {
                const gMsgs = getChatListFor(g.id).filter((m) => m && !m.hiddenFromUser && m.type !== 'system_inner');
                const gLast = gMsgs[gMsgs.length - 1];
                const cnt = (g.memberIds || []).length + (g.npcs || []).length + (g.userKicked ? 0 : 1);
                return `
                  <button type="button" class="msg-line-row" data-opengroup="${g.id}">
                    <div class="mlr-av">${A.avatarHtml({ name: g.groupName || '群', avatar: g.groupAvatar || '' })}</div>
                    <div class="mlr-main">
                      <div class="mlr-name-row">
                        <span class="mlr-name">${escapeHtml(g.groupName || '群聊')} <span class="mlr-cnt">(${cnt})</span></span>
                        ${g.pinned ? '<span class="msg-npc-tag">置顶</span>' : ''}
                        ${g.muted ? '<span class="msg-npc-tag">免打扰</span>' : ''}
                      </div>
                      <div class="mlr-sub">${escapeHtml(formatMsgListPreview(gLast))}</div>
                    </div>
                    <div class="mlr-time">${escapeHtml(gLast?.time || '')}</div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      ` : ''}
    `;

    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    if ($('#msgHomeBackBtn')) $('#msgHomeBackBtn').onclick = () => A.closeSubView();
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    if ($('#msgKeepTopBtn')) $('#msgKeepTopBtn').onclick = () => { activeChatCharId = '__keep_memo__'; renderMessagesSubView(); };
    if ($('#msgSettingsTopBtn')) $('#msgSettingsTopBtn').onclick = () => { msgBottomTab = 'settings'; renderMessagesSubView(); };
    if ($('#msgHeroAvBtn')) $('#msgHeroAvBtn').onclick = () => A.openArchiveWithAnimation('user');
    if ($('#msgHeroStatusBtn')) {
      $('#msgHeroStatusBtn').onclick = () => {
        if (typeof A.openUserStatusModal === 'function') A.openUserStatusModal();
      };
    }
    if ($('#msgToggleGroupsBtn')) {
      $('#msgToggleGroupsBtn').onclick = () => {
        const nextOpen = window._msgGroupsOpen === false;
        window._msgGroupsOpen = nextOpen;
        $('#msgToggleGroupsBtn').classList.toggle('is-collapsed', !nextOpen);
        if ($('#msgGroupsBody')) $('#msgGroupsBody').classList.toggle('is-collapsed', !nextOpen);
      };
    }
    if ($('#msgToggleFriendsBtn')) {
      $('#msgToggleFriendsBtn').onclick = () => {
        const nextOpen = window._msgFriendsOpen === false;
        window._msgFriendsOpen = nextOpen;
        $('#msgToggleFriendsBtn').classList.toggle('is-collapsed', !nextOpen);
        if ($('#msgFriendsBody')) $('#msgFriendsBody').classList.toggle('is-collapsed', !nextOpen);
      };
    }
    if ($('#msgSearchClrBtn')) $('#msgSearchClrBtn').onclick = () => { contactSearchQ = ''; renderMessagesSubView(); };

    const plusPop = $('#messagesPlusPopover');
    const closePlusPop = () => { if (plusPop) plusPop.classList.remove('show'); };
    if ($('#msgPlusActionBtn')) {
      $('#msgPlusActionBtn').onclick = (e) => {
        e.stopPropagation();
        if (plusPop) plusPop.classList.toggle('show');
      };
    }
    if (window._ovoDocClickPlus) document.removeEventListener('click', window._ovoDocClickPlus);
    window._ovoDocClickPlus = (e) => {
      const pop = $('#messagesPlusPopover');
      if (pop && pop.classList.contains('show') && !e.target.closest('#msgPlusActionBtn') && !e.target.closest('#messagesPlusPopover')) {
        pop.classList.remove('show');
      }
    };
    document.addEventListener('click', window._ovoDocClickPlus);
    if ($('#messagesAddFriendBtn')) $('#messagesAddFriendBtn').onclick = () => { closePlusPop(); openAddFriendByPhoneModal(); };
    if ($('#messagesAddGroupBtn')) $('#messagesAddGroupBtn').onclick = () => { closePlusPop(); openCreateGroupModal(); };

    const msgSearchInp = $('#msgContactSearchInp');
    if (msgSearchInp) {
      let _searchComposing = false;
      msgSearchInp.addEventListener('compositionstart', () => { _searchComposing = true; });
      msgSearchInp.addEventListener('compositionend', (e) => {
        _searchComposing = false;
        contactSearchQ = e.target.value;
        renderMessagesSubView();
      });
      msgSearchInp.oninput = (e) => {
        if (_searchComposing) return;
        contactSearchQ = e.target.value;
        renderMessagesSubView();
        const inp = $('#msgContactSearchInp');
        if (inp) { inp.focus(); inp.setSelectionRange(contactSearchQ.length, contactSearchQ.length); }
      };
    }
    $$('[data-openchat]', svBody).forEach((b) => {
      b.onclick = () => { activeChatCharId = b.dataset.openchat; renderMessagesSubView(); };
    });
    $$('[data-opengroup]', svBody).forEach((b) => {
      b.onclick = () => { activeChatCharId = b.dataset.opengroup; renderMessagesSubView(); };
    });
  }

  function isMomentVisibleToMe(m, u) {
    if (!m) return false;
    const vis = Array.isArray(m.visible_to) ? m.visible_to : (Array.isArray(m.visibleTo) ? m.visibleTo : []);
    if (!vis.length) return true;
    const meId = u?.id || 'user_me';
    const meName = String(u?.name || '').trim();
    return vis.includes('__user__') || vis.includes(meId) || (meName && vis.includes(meName));
  }

  function randomPastMomentTime() {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const spanMs = Math.max(60000, Date.now() - startOfToday);
    const ts = startOfToday + Math.floor(Math.random() * spanMs);
    const d = new Date(ts);
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `今天 ${hm}`;
  }

  function rollMomentCommentCap() {
    const r = Math.random();
    if (r < 0.35) return 1 + Math.floor(Math.random() * 2);
    if (r < 0.72) return 3 + Math.floor(Math.random() * 4);
    return 8 + Math.floor(Math.random() * 5);
  }

  function openMomentLoreMountModal() {
    const books = A.state.loreBooks || [];
    const localBooks = books.filter((b) => !b.globalPin && !b.charId);
    if (!A.state.chatSettings || typeof A.state.chatSettings !== 'object') A.state.chatSettings = {};
    if (!Array.isArray(A.state.chatSettings.momentBookIds)) A.state.chatSettings.momentBookIds = [];
    const arr = A.state.chatSettings.momentBookIds;
    openModal(`
      <h3>朋友圈挂载世界书</h3>
      ${localBooks.length ? `
        <div class="lore-mount-list">
          ${localBooks.map((b) => {
            const checked = arr.includes(b.id);
            return `
              <label class="picker-item ${checked ? 'selected' : ''}" style="cursor:pointer;">
                <input type="checkbox" class="mom-wb-chk" value="${escapeAttr(b.id)}" ${checked ? 'checked' : ''} style="margin-right:4px;">
                <div class="picker-main">
                  <div class="picker-name">${escapeHtml(b.title)}</div>
                  <div class="picker-role">${(b.entries || []).length} 条设定</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      ` : '<div class="empty">暂无可单独挂载的局部世界书（全局置顶书会自动生效）</div>'}
      <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
        <button type="button" class="btn accent" id="momLoreSaveBtn">完成</button>
      </div>
    `);
    $('#momLoreSaveBtn').onclick = () => {
      A.state.chatSettings.momentBookIds = $$('.mom-wb-chk', $('#ovoModalBody')).filter((x) => x.checked).map((x) => x.value);
      A.saveState();
      closeModal();
      toast('朋友圈世界书挂载已更新');
    };
  }

  async function refreshMomentsWithAI(opts = {}) {
    const u = A.getCurrentUser();
    const charsAll = A.state.chars || [];
    const mountedMomentNpcs = typeof A.getScopedLoreNpcs === 'function' ? A.getScopedLoreNpcs('moment') : [];
    const hasMomentLoreNpcs = (A.state.chatSettings?.momentBookIds || []).length > 0 && mountedMomentNpcs.length > 0;
    const npcContacts = hasMomentLoreNpcs
      ? mountedMomentNpcs
      : (A.state.npcs || []).filter((n) => n && n.addedToContacts && !n.contactDeleted);
    const contacts = [
      ...charsAll.filter((c) => c && !c.contactDeleted && !c.blockedChat && !c.blockedByCharChat),
      ...npcContacts
    ];
    const strainedChars = charsAll.filter((c) => c && !c.contactDeleted && (c.blockedChat || c.blockedByCharChat));
    const deletedChars = charsAll.filter((c) => c && (c.contactDeleted || c.charDeletedUser));
    if (!contacts.length && !deletedChars.length) {
      if (!opts.silent) toast('暂无可刷新的联系人');
      return false;
    }
    if (!A.state.api?.url || !A.state.api?.key) {
      if (!opts.silent) toast('请先配置 API');
      return false;
    }

    const hr = new Date().getHours();
    const rCount = Math.random();
    let targetCount = 0;
    let timeVibe = '';
    if (hr >= 23 || hr < 7) {
      timeVibe = '深夜与凌晨时段，氛围偏失眠、夜宵、加班、独处或深夜情绪碎碎念。';
      if (rCount < 0.45) targetCount = 0;
      else if (rCount < 0.83) targetCount = 1 + Math.floor(Math.random() * 2);
      else targetCount = 3 + Math.floor(Math.random() * 2);
    } else if (hr >= 18) {
      timeVibe = '晚间黄金时段，氛围偏晒晚饭、下班逛街、约局聚会、夜色或日常吐槽。';
      if (rCount < 0.08) targetCount = 0;
      else if (rCount < 0.50) targetCount = 3 + Math.floor(Math.random() * 3);
      else targetCount = 6 + Math.floor(Math.random() * 3);
    } else {
      timeVibe = '白天时段，氛围偏早八通勤、摸鱼、喝咖啡、午饭或日常琐事。';
      if (rCount < 0.18) targetCount = 0;
      else if (rCount < 0.70) targetCount = 2 + Math.floor(Math.random() * 3);
      else targetCount = 5 + Math.floor(Math.random() * 2);
    }

    if (opts.manual && targetCount === 0) {
      targetCount = 1 + Math.floor(Math.random() * 2);
    }

    if (targetCount === 0) {
      if (!opts.silent) toast('夜深了，朋友圈静悄悄的，暂时没人发新动态');
      return false;
    }
    if (!contacts.length) {
      if (!opts.silent) toast('暂无可发动态的联系人');
      return false;
    }

    const ctrl = A.toggleAiTask('moments_ai');
    if (!ctrl) return false;
    if (!opts.silent) toast('正在刷新朋友圈动态…');

    try {
      if (!Array.isArray(A.state.moments)) A.state.moments = [];
      const meName = u?.name || '我';
      const myRecent = A.state.moments.filter((m) => m && m.author === meName && !m.deleted).slice(0, 3);
      const friendRecent = A.state.moments
        .filter((m) => m && m.author !== meName && !m.deleted && isMomentVisibleToMe(m, u) && (m.comments?.length || 0) < (m.commentCap || 12))
        .slice(0, 5);
      const interactTargets = [...myRecent, ...friendRecent];

      const shuffled = contacts.slice().sort(() => Math.random() - 0.5);
      const picked = [];
      for (let i = 0; i < targetCount; i++) {
        picked.push(shuffled[i % shuffled.length]);
      }

      const outreachTarget = strainedChars[0] || deletedChars[0] || null;
      const useOutreach = !!(outreachTarget && contacts.length >= 1 && Math.random() < 0.42);
      const rosterLines = contacts.slice(0, 14).map((c) => {
        const cs = getChatSettingsFor(c.id);
        const relTag = c.blockedChat ? '｜已被对方拉黑' : (c.blockedByCharChat ? '｜拉黑了对方' : '');
        const pDesc = (cs.onlinePersona || c.persona || '').replace(/\s+/g, ' ').slice(0, 48);
        return `- ${c.name}(${c.role || '好友'})｜状态:${c.moodState || '日常'}｜${cs.onlinePersona ? '线上' : '性格'}:${pDesc || '普通日常'}${relTag}`;
      }).join('\n');

      const interactLines = interactTargets.map((m) => {
        const cmts = (m.comments || []).slice(-3).map((c) => `${c.author}:${c.text}`).join(' / ');
        return `- id="${m.id}" | 作者:${m.author} | 内容:${String(m.text || '').slice(0, 60)}${cmts ? ` | 已有评论:${cmts}` : ''}`;
      }).join('\n');

      const outreachHint = useOutreach
        ? `\n【特别剧情】「${outreachTarget.name}」目前与用户处于拉黑或已删好友状态，请在本次 posts 中安排 1 条其他正常好友发布的动态，内容自然帮「${outreachTarget.name}」向用户打听近况或转达一句含蓄传话，并在该条动态的 comments 里带上「${outreachTarget.name}」的简短回应。`
        : '';

      const baseSys = A.buildCharSystemPrompt(A.getActiveChar(), '你是真实朋友圈生态模拟器，严格输出合法 JSON。', '', '', { loreScope: 'moment', skipChatNpcWorld: true, skipChatProtocol: true });
      const userPrompt =
        `当前时刻：${dateISO()} ${nowHM()}。${timeVibe}\n` +
        `【活跃好友名单】\n${rosterLines}\n` +
        `【本次出场顺序（共 ${targetCount} 条，按顺序生成）】\n${picked.map((c, i) => `${i + 1}. ${c.name}`).join('、')}\n` +
        (interactLines ? `【可互动的旧动态】\n${interactLines}\n` : '') +
        outreachHint +
        `\n请严格返回纯 JSON 对象：\n` +
        `{"posts":[{"author":"好友名","text":"动态正文(20-90字,不要带引号)","loc":"地点(可选,无则空串)","visible_to":[],"likes":3,"comments":[{"author":"评论好友名","text":"评论内容"}]}],"my_reacts":[{"momentId":"已有动态id","author":"好友名","like":true,"comment":"评论内容(只点赞留空)"}]}\n` +
        `要求：1) 评论必须克制，大部分日常动态 0 评，仅少数有槽点或共鸣的给 1~3 条；2) visible_to 为空数组表示对所有人可见，若仅对特定人可见填 "__user__" 或好友名字。`;

      const maxTok = targetCount >= 6 ? 3400 : (targetCount >= 4 ? 2400 : 1600);
      const res = await A.callAI(baseSys, [{ role: 'user', content: userPrompt }], maxTok, { signal: ctrl.signal, pxAnim: !opts.silent });
      if (res.aborted) return false;
      if (!res.ok || !res.text) {
        if (!opts.silent) toast(res.error || '刷新失败');
        return false;
      }

      const raw = res.text.replace(/```json|```/gi, '').trim();
      let parsed = null;
      try {
        const objM = raw.match(/\{[\s\S]*\}/);
        const arrM = raw.match(/\[[\s\S]*\]/);
        parsed = objM ? JSON.parse(objM[0]) : (arrM ? JSON.parse(arrM[0]) : JSON.parse(raw));
      } catch (_) {}

      const postsArr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.posts) ? parsed.posts : []);
      const reactsArr = Array.isArray(parsed?.my_reacts) ? parsed.my_reacts : [];
      if (!postsArr.length && !reactsArr.length) {
        if (!opts.silent) toast('刷新返回格式异常，请重试');
        return false;
      }

      const allNamedPool = [...contacts, ...strainedChars, ...deletedChars];
      const findEntByName = (nm) => {
        const s = String(nm || '').trim();
        if (!s) return null;
        return allNamedPool.find((x) => x.name === s) || allNamedPool.find((x) => x.name && (s.includes(x.name) || x.name.includes(s))) || null;
      };

      const oldFriendMoments = A.state.moments.filter((m) => m && m.author !== meName && !m.deleted);
      let firstNewVisible = null;
      let newMyCommentInfo = null;

      const nowMs = Date.now();
      const startOfToday = new Date(new Date(nowMs).getFullYear(), new Date(nowMs).getMonth(), new Date(nowMs).getDate()).getTime();
      const postList = postsArr.slice(0, targetCount).filter((it) => it && String(it.text || '').trim());
      const spanMs = Math.max(60000, nowMs - startOfToday);
      const stepMs = spanMs / Math.max(1, postList.length);
      const slotTimes = postList.map((_, idx) => {
        const slotEnd = nowMs - idx * stepMs;
        const slotStart = Math.max(startOfToday, nowMs - (idx + 1) * stepMs);
        const ts = Math.round(slotStart + Math.random() * Math.max(1000, slotEnd - slotStart));
        const d = new Date(ts);
        return `今天 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      }).reverse();

      postList.forEach((item, idx) => {
        const matched = findEntByName(item.author) || picked[idx % picked.length];
        const authorName = matched?.name || String(item.author || '好友').trim();
        const cap = rollMomentCommentCap();
        const cmts = (Array.isArray(item.comments) ? item.comments : [])
          .filter((c) => c && String(c.text || '').trim())
          .slice(0, 5)
          .slice(0, cap)
          .map((c) => ({ author: String(c.author || '好友').trim().slice(0, 20), text: String(c.text).trim() }));
        const rawVis = Array.isArray(item.visible_to) ? item.visible_to : [];
        const mappedVis = rawVis.map((v) => {
          const sv = String(v || '').trim();
          if (sv === '__user__' || sv === meName || sv === u?.id) return '__user__';
          const hit = findEntByName(sv);
          return hit ? hit.id : sv;
        }).filter(Boolean);
        const rawLikes = Number(item.likes);
        const likesVal = Number.isFinite(rawLikes) ? Math.max(0, Math.min(99, Math.round(rawLikes))) : Math.floor(Math.random() * 12);
        const doc = {
          id: uid('mm'),
          author: authorName,
          authorId: matched?.id || '',
          avatar: matched?.avatar || '',
          text: String(item.text).trim(),
          loc: String(item.loc || '').trim().slice(0, 18),
          visible_to: mappedVis,
          time: slotTimes[idx] || randomPastMomentTime(),
          likes: likesVal,
          liked: false,
          commentCap: cap,
          comments: cmts
        };
        A.state.moments.unshift(doc);
        if (!firstNewVisible && isMomentVisibleToMe(doc, u)) firstNewVisible = doc;
      });

      reactsArr.slice(0, 4).forEach((rc) => {
        if (!rc || !rc.momentId) return;
        const targetM = A.state.moments.find((m) => m && m.id === rc.momentId && !m.deleted);
        if (!targetM) return;
        const actorName = String(rc.author || '').trim();
        if (!actorName) return;
        if (!Array.isArray(targetM.comments)) targetM.comments = [];
        const isSelfComment = actorName === targetM.author;
        const hasOtherComment = targetM.comments.some((c) => c.author !== targetM.author);
        if (isSelfComment && !hasOtherComment) return;
        if (rc.like) targetM.likes = Math.max(0, Number(targetM.likes || 0) + 1);
        const cTxt = String(rc.comment || '').trim();
        const cap = targetM.commentCap || 12;
        if (cTxt && targetM.comments.length < cap && !targetM.comments.some((c) => c.author === actorName && c.text === cTxt)) {
          targetM.comments.push({ author: actorName, text: cTxt });
          if (targetM.author === meName && !newMyCommentInfo) {
            newMyCommentInfo = { author: actorName, text: cTxt };
          }
        }
      });

      if ((postsArr.length || reactsArr.length) && oldFriendMoments.length) {
        const rollDel = Math.random();
        if (rollDel < 0.08) {
          const delTarget = oldFriendMoments[Math.floor(Math.random() * oldFriendMoments.length)];
          if (delTarget) A.state.moments = A.state.moments.filter((m) => m.id !== delTarget.id);
        } else if (rollDel < 0.18) {
          const withCmts = oldFriendMoments.filter((m) => Array.isArray(m.comments) && m.comments.length > 0);
          if (withCmts.length) {
            const cTarget = withCmts[Math.floor(Math.random() * withCmts.length)];
            const rmIdx = Math.floor(Math.random() * cTarget.comments.length);
            cTarget.comments.splice(rmIdx, 1);
          }
        }
      }

      A.saveState();
      A.syncAllUI();
      if (!opts.silent || opts.notifyOnSuccess) {
        if (newMyCommentInfo) {
          toast(`朋友圈新互动：${newMyCommentInfo.author} 评论了你的动态`);
        } else if (firstNewVisible) {
          toast(`${firstNewVisible.author} 发了新动态`);
        } else if (!opts.silent) {
          toast('朋友圈已刷新');
        }
      }
      if (typeof opts.onDone === 'function') opts.onDone();
      return true;
    } finally {
      A.clearAiTask('moments_ai', ctrl);
    }
  }

  function renderMomentsSubView(opts = {}) {
    const isEmb = !!opts.embedded;
    $('#svTitleMain').textContent = '朋友圈';
    $('#svTitleSub').textContent = 'MOMENTS';
    $('#svRightActions').innerHTML = '';
    if (!isEmb && $('#svFooter')) $('#svFooter').innerHTML = '';

    const refreshView = () => (isEmb ? renderMomentsSubView({ embedded: true, skipAnim: true }) : renderMomentsSubView({ skipAnim: true }));
    const playEnterAnim = !opts.skipAnim;

    const u = A.getCurrentUser();
    const list = (A.state.moments || []).filter((m) => m && !m.deleted && isMomentVisibleToMe(m, u));
    const coverImg = A.state.momentsCover || '';

    $('#svBody').innerHTML = `
      <div class="moments-stage ${playEnterAnim ? 'moments-stage-enter' : ''}" style="display:flex;flex-direction:column;gap:12px;">
        <div class="moments-cover" id="momCoverBox" title="点击更换封面图">
          ${coverImg ? `<img class="moments-cover-img" src="${escapeAttr(coverImg)}" decoding="async" alt="">` : ''}
          <div class="moments-hero-user">
            <div class="moments-hero-av">${A.avatarHtml(u)}</div>
          </div>
          <input type="file" id="momCoverFile" accept="image/*" hidden>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 0;">
          <span class="muted">MOMENTS · 动态</span>
          <div style="display:flex;gap:4px;align-items:center;">
            <button type="button" class="bare-icon-act" id="momLoreBookBtn" title="挂载世界书" aria-label="挂载世界书"><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></button>
            <button type="button" class="bare-icon-act" id="momAiBtn" title="刷新动态" aria-label="刷新动态">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M14.31 8l5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16L3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94"/></svg>
            </button>
            <button type="button" class="bare-icon-act" id="momNewBtn" title="发布动态" aria-label="发布动态">${ICONS.plus}</button>
          </div>
        </div>
        <div style="width:100%;height:1px;background:linear-gradient(90deg,transparent,var(--ink-3) 20%,var(--ink-3) 80%,transparent);opacity:.45;"></div>
        <div class="moments-feed-wrap">
          ${list.length ? list.map((m, idx) => `
            <div class="moments-feed-item" style="--mom-i:${Math.min(idx, 6)};">
              <div class="mfi-av">${A.avatarHtml({ name: m.author || 'U', avatar: m.avatar || '' })}</div>
              <div class="mfi-body">
                <div class="mfi-name">${escapeHtml(m.author)}</div>
                <div class="mfi-text">${escapeHtml(m.text)}</div>
                ${m.image ? `<img class="mfi-img" src="${escapeAttr(m.image)}" loading="lazy" decoding="async" alt="">` : ''}
                ${m.loc ? `<div class="mfi-loc">◎ ${escapeHtml(m.loc)}</div>` : ''}
                <div class="mfi-foot">
                  <span>${escapeHtml(m.time)}</span>
                  <div class="mfi-actions">
                    <button type="button" data-mlike="${m.id}">${m.liked ? '♥' : '♡'} ${m.likes || 0}</button>
                    <button type="button" data-mcmt="${m.id}">评论</button>
                    <button type="button" data-mdel="${m.id}">删除</button>
                  </div>
                </div>
                ${(m.comments || []).length ? `
                  <div class="mfi-comments">
                    ${m.comments.map((c, cIdx) => `<div class="mfi-cmt-row" data-cmtm="${escapeAttr(m.id)}" data-cmtidx="${cIdx}"><strong>${escapeHtml(c.author)}</strong>${c.replyTo ? ` 回复 <strong>${escapeHtml(c.replyTo)}</strong>` : ''}: ${escapeHtml(c.text)}</div>`).join('')}
                  </div>
                ` : ''}
              </div>
            </div>
          `).join('') : '<div class="empty">暂无朋友圈动态，点右上角「+ 发布」或「刷新动态」</div>'}
        </div>
      </div>
    `;

    $('#momCoverBox').onclick = (e) => {
      if (e.target.closest('#momCoverFile')) return;
      $('#momCoverFile').click();
    };
    $('#momCoverFile').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const imgUrl = await A.readAndCompressImage(f, 800, 0.85);
        if (!imgUrl) return toast('图片读取失败');
        A.state.momentsCover = imgUrl;
        A.saveState();
        refreshView();
      } catch (_) {
        toast('封面上传失败');
      }
    };

    $('#momNewBtn').onclick = () => {
      let tempMomImg = '';
      openModal(`
        <h3>发布朋友圈</h3>
        <div class="field"><label>动态内容</label><textarea id="momTextInp" rows="4" placeholder="记录此刻…"></textarea></div>
        <div class="field"><label>所在位置（可选）</label><input id="momLocInp" placeholder="如：街角咖啡馆"></div>
        <div id="momImgPreview" style="margin-bottom:8px;"></div>
        <input type="file" id="momImgFileInp" accept="image/*" hidden>
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn" id="momPickImgBtn">配一张图</button>
          <button type="button" class="btn accent" id="momPostBtn">发布动态</button>
        </div>
      `);
      $('#momPickImgBtn').onclick = () => $('#momImgFileInp').click();
      $('#momImgFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        tempMomImg = await A.readAndCompressImage(f, 760, 0.84);
        $('#momImgPreview').innerHTML = `<img src="${escapeAttr(tempMomImg)}" alt="" style="width:100%;max-height:160px;object-fit:cover;border-radius:10px;">`;
      };
      $('#momPostBtn').onclick = () => {
        const text = $('#momTextInp').value.trim();
        if (!text && !tempMomImg) return toast('请填写内容或配图');
        A.state.moments.unshift({
          id: uid('mom'),
          author: u.name,
          avatar: u.avatar || '',
          text,
          image: tempMomImg,
          loc: $('#momLocInp').value.trim(),
          time: `今天 ${nowHM()}`,
          likes: 0,
          liked: false,
          comments: []
        });
        A.saveState();
        A.syncAllUI();
        closeModal();
        refreshView();
      };
    };

    if ($('#momLoreBookBtn')) $('#momLoreBookBtn').onclick = openMomentLoreMountModal;

    $('#momAiBtn').onclick = () => {
      refreshMomentsWithAI({
        manual: true,
        onDone: () => {
          if (A.currentSubView === 'moments' || (A.currentSubView === 'messages' && msgBottomTab === 'moments')) {
            refreshView();
          }
        }
      });
    };

    $$('[data-mlike]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const m = A.state.moments.find((x) => x.id === b.dataset.mlike);
        if (!m) return;
        m.liked = !m.liked;
        m.likes = Math.max(0, (m.likes || 0) + (m.liked ? 1 : -1));
        A.saveState();
        A.syncAllUI();
        refreshView();
      };
    });
    $$('[data-mcmt]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const m = A.state.moments.find((x) => x.id === b.dataset.mcmt);
        if (!m) return;
        openModal(`
          <h3>评论 ${escapeHtml(m.author)} 的动态</h3>
          <div class="field"><label>评论内容</label><input id="mcmtInp" placeholder="说点什么…"></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="mcmtSendBtn">发送评论</button></div>
        `);
        $('#mcmtSendBtn').onclick = () => {
          const txt = $('#mcmtInp').value.trim();
          if (!txt) return;
          if (!Array.isArray(m.comments)) m.comments = [];
          m.comments.push({ author: u.name, text: txt, isMe: true });
          A.saveState();
          closeModal();
          refreshView();
        };
      };
    });
    const handleCommentLongPress = (row) => {
      if (!row) return;
      const mid = row.dataset.cmtm;
      const cIdx = Number(row.dataset.cmtidx);
      const m = (A.state.moments || []).find((x) => x && x.id === mid);
      const cmt = m?.comments?.[cIdx];
      if (!cmt) return;

      const myName = (u?.name || '我').trim();
      const allMyNames = new Set([myName, ...((A.state.userMasks || []).map((x) => String(x?.name || '').trim()).filter(Boolean))]);
      const isMine = cmt.isMe === true || allMyNames.has(String(cmt.author || '').trim());

      if (isMine) {
        askConfirm(`删除这条评论？\n「${String(cmt.text || '').slice(0, 60)}」`, () => {
          m.comments.splice(cIdx, 1);
          A.saveState();
          refreshView();
          toast('已删除评论');
        }, '删除评论');
      } else {
        openModal(`
          <h3>回复 ${escapeHtml(cmt.author || '对方')}</h3>
          <div class="muted" style="margin-bottom:8px;max-height:64px;overflow-y:auto;">${escapeHtml(cmt.author || '')}: ${escapeHtml(cmt.text || '')}</div>
          <div class="field"><label>回复内容</label><input id="mcmtReplyInp" placeholder="回复 ${escapeAttr(cmt.author || '对方')}…"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="mcmtReplyCancel">取消</button>
            <button type="button" class="btn accent" id="mcmtReplySend">发送回复</button>
          </div>
        `);
        $('#mcmtReplyCancel').onclick = closeModal;
        $('#mcmtReplySend').onclick = () => {
          const txt = $('#mcmtReplyInp').value.trim();
          if (!txt) return;
          if (!Array.isArray(m.comments)) m.comments = [];
          m.comments.push({ author: myName, replyTo: cmt.author || '', text: txt, isMe: true });
          A.saveState();
          closeModal();
          refreshView();
        };
      }
    };

    const momFeed = $('.moments-feed-wrap', $('#svBody'));
    if (momFeed) {
      let pressTimer = null;
      let startX = 0;
      let startY = 0;
      const cancelPress = () => {
        if (pressTimer) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
      };
      momFeed.addEventListener('pointerdown', (ev) => {
        if (ev.button !== undefined && ev.button !== 0) return;
        const row = ev.target.closest('.mfi-cmt-row');
        if (!row) return;
        startX = ev.clientX;
        startY = ev.clientY;
        cancelPress();
        pressTimer = setTimeout(() => {
          pressTimer = null;
          handleCommentLongPress(row);
        }, 420);
      });
      momFeed.addEventListener('pointermove', (ev) => {
        if (pressTimer && (Math.abs(ev.clientX - startX) > 10 || Math.abs(ev.clientY - startY) > 10)) {
          cancelPress();
        }
      });
      momFeed.addEventListener('pointerup', cancelPress);
      momFeed.addEventListener('pointercancel', cancelPress);
      momFeed.addEventListener('contextmenu', (ev) => {
        const row = ev.target.closest('.mfi-cmt-row');
        if (!row) return;
        ev.preventDefault();
        cancelPress();
        handleCommentLongPress(row);
      });
    }
    $$('[data-mdel]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        A.state.moments = A.state.moments.filter((x) => x.id !== b.dataset.mdel);
        A.saveState();
        A.syncAllUI();
        refreshView();
      };
    });
  }

  let insSubTab = 'profile';
  let insViewingCharId = '';
  let insActiveDmId = '';

  function ensureInsState() {
    if (!A.state.insData || typeof A.state.insData !== 'object') A.state.insData = {};
    const ins = A.state.insData;
    if (!ins.profiles || typeof ins.profiles !== 'object') ins.profiles = {};
    if (!ins.reserveCharacters || typeof ins.reserveCharacters !== 'object') ins.reserveCharacters = {};
    if (!Array.isArray(ins.following)) ins.following = [];
    if (!ins.dms || typeof ins.dms !== 'object') ins.dms = {};
    if (!Array.isArray(ins.dmPeers)) ins.dmPeers = [];
    if (!Array.isArray(ins.hiddenDmPeers)) ins.hiddenDmPeers = [];
    if (!Array.isArray(A.state.insPosts)) A.state.insPosts = [];
    if (A.state.insDms && typeof A.state.insDms === 'object') {
      Object.keys(A.state.insDms).forEach((k) => {
        if (!Array.isArray(ins.dms[k]) && Array.isArray(A.state.insDms[k])) {
          ins.dms[k] = A.state.insDms[k];
        }
      });
    }
    A.state.insDms = ins.dms;
    return ins;
  }

  function getReserveLinkedEntity(peerId) {
    if (!peerId) return null;
    const ins = ensureInsState();
    const resv = ins.reserveCharacters?.[peerId];
    const linkedId = resv?.linkedNpcId || '';
    return (A.state.chars || []).find((c) => c.id === peerId || (linkedId && c.id === linkedId))
      || (A.state.npcs || []).find((n) => n.id === peerId || n.reserveId === peerId || (linkedId && n.id === linkedId))
      || null;
  }

  function syncReserveFieldsToEntity(ent) {
    if (!ent) return;
    const ins = ensureInsState();
    const resv = ent.reserveId ? (ins.reserveCharacters?.[ent.reserveId] || ins.profiles?.[ent.reserveId]) : null;
    if (resv) {
      if (!ent.likes && resv.likes) ent.likes = resv.likes;
      if (!ent.background && resv.background) ent.background = resv.background;
      if (!ent.gender && resv.gender) ent.gender = resv.gender;
      if (!ent.age && resv.age) ent.age = resv.age;
      if (!ent.role && resv.role) ent.role = resv.role;
      if (!ent.persona && resv.persona) ent.persona = resv.persona;
      if (ent.reserveId && ent.reserveId !== ent.id) {
        const oldId = ent.reserveId;
        if (ins.profiles[oldId]) { ins.profiles[ent.id] = { ...ins.profiles[oldId], name: ent.name }; delete ins.profiles[oldId]; }
        if (ins.dms[oldId]) { ins.dms[ent.id] = ins.dms[oldId]; delete ins.dms[oldId]; }
        (A.state.insPosts || []).forEach((p) => { if (p.authorId === oldId) p.authorId = ent.id; });
        if (Array.isArray(ins.following)) ins.following = ins.following.map((fid) => (fid === oldId ? ent.id : fid));
        delete ins.reserveCharacters[oldId];
      }
    }
    ent.isFromInsReserve = false;
    ent.lockedForUser = false;
    delete ent.reserveId;
  }

  function purgeInsStrangerReserve(peerId) {
    if (!peerId) return;
    const ins = ensureInsState();
    const resv = ins.reserveCharacters[peerId];
    const prof = ins.profiles[peerId];
    const linkedNpcId = resv?.linkedNpcId || prof?.linkedNpcId || '';
    ins.following = (ins.following || []).filter((id) => id !== peerId);
    delete ins.profiles[peerId];
    delete ins.reserveCharacters[peerId];
    delete ins.dms[peerId];
    A.state.insPosts = (A.state.insPosts || []).filter((p) => p.authorId !== peerId);
    if (linkedNpcId) {
      const linkedNpc = (A.state.npcs || []).find((n) => n.id === linkedNpcId);
      if (linkedNpc && linkedNpc.isFromInsReserve) {
        A.state.npcs = (A.state.npcs || []).filter((n) => n.id !== linkedNpcId);
        delete A.state.chats[linkedNpcId];
        if (activeChatCharId === linkedNpcId) activeChatCharId = '';
      }
    }
  }

  async function ensureInsStrangerReserve(peerId, triggerMode = 'auto', signal = undefined) {
    const ins = ensureInsState();
    if (!peerId || !String(peerId).startsWith('str_')) return null;
    const prof = ins.profiles[peerId];
    if (!prof) return null;
    let resv = ins.reserveCharacters[peerId];
    if (!resv) {
      resv = {
        id: peerId,
        name: prof.name || '路人网友',
        handle: prof.handle || '@ins_user',
        avatar: prof.avatar || '',
        bio: prof.bio || '',
        gender: prof.gender || '',
        age: prof.age || '',
        role: prof.role || '',
        persona: prof.persona || '',
        likes: prof.likes || '',
        background: prof.background || '',
        phoneNum: prof.phoneNum || '',
        aiGenerated: true,
        lockedForUser: true,
        createdAt: Date.now()
      };
      ins.reserveCharacters[peerId] = resv;
    }
    const dmCount = (ins.dms[peerId] || []).length;
    if (dmCount >= 10 && !resv.phoneNum) {
      A.ensureEntityPhones();
      let phone = '1' + String(Math.floor(30 + Math.random() * 69)) + String(Math.floor(10000000 + Math.random() * 89999999));
      resv.phoneNum = phone;
      prof.phoneNum = phone;
      const linkedEnt = getReserveLinkedEntity(peerId);
      if (linkedEnt && !linkedEnt.phoneNum) linkedEnt.phoneNum = phone;
      A.saveState();
    }
    const missingBasic = !resv.likes || !resv.background || !resv.gender || !resv.age || !resv.role;
    const shouldDeepEnrich = !resv.deepCompleted && (triggerMode === 'add_friend' || dmCount >= 6 || !!resv.phoneNum);
    if ((missingBasic || shouldDeepEnrich) && A.state.api?.url && A.state.api?.key && !resv._generating) {
      resv._generating = true;
      try {
        const dmSnippet = (ins.dms[peerId] || []).slice(-14).map((m) => `${m.role === 'user' ? '对方' : resv.name}：${m.text}`).join('\n');
        const isDeepPass = shouldDeepEnrich && !missingBasic;
        const prompt = isDeepPass
          ? `为 INS 网友「${resv.name}」（${resv.handle}）执行二阶段深度人设补全：已知设定 ${resv.gender || ''} ${resv.age || ''} ${resv.role || ''} ${resv.persona || ''}。${dmSnippet ? `\n私信记录：\n${dmSnippet}\n` : ''}返回纯 JSON：{"gender":"","age":"","role":"","persona":"性格与口癖(80-140字)","likes":"喜好习惯(60-110字)","background":"背景故事(110-180字)"}`
          : `为 INS 网友「${resv.name}」（${resv.handle}，简介：${resv.bio || '无'}）生成后台完整人设。${dmSnippet ? `\n私信记录：\n${dmSnippet}\n` : ''}返回纯 JSON：{"gender":"","age":"","role":"","persona":"性格与口癖(60-110字)","likes":"喜好习惯(45-85字)","background":"背景故事(90-150字)"}`;
        const r = await A.callAI('你是高精度角色设定档案引擎，只返回合法 JSON。', [{ role: 'user', content: prompt }], 620, { ...(signal ? { signal } : {}), pxAnim: false });
        if (r.ok && r.text) {
          const jm = r.text.match(/\{[\s\S]*\}/);
          if (jm) {
            const obj = JSON.parse(jm[0]);
            if (obj.gender) resv.gender = String(obj.gender).trim();
            if (obj.age) resv.age = String(obj.age).trim();
            if (obj.role) resv.role = String(obj.role).trim();
            if (obj.persona) resv.persona = String(obj.persona).trim();
            if (obj.likes) resv.likes = String(obj.likes).trim();
            if (obj.background) resv.background = String(obj.background).trim();
            if (shouldDeepEnrich || (resv.likes && resv.background)) resv.deepCompleted = true;
            prof.gender = resv.gender;
            prof.age = resv.age;
            prof.role = resv.role;
            prof.persona = resv.persona;
            A.saveState();
          }
        }
      } catch (_) {
      } finally {
        delete resv._generating;
      }
    }
    return resv;
  }

  async function generateStrangerProfileContent(strId) {
    const ins = ensureInsState();
    const info = getInsAccountInfo(strId);
    if (!info || !A.state.api?.url || !A.state.api?.key) return;
    const dmHist = (ins.dms[strId] || []).slice(-6).map((x) => `${x.role === 'user' ? '我' : info.name}：${x.text}`).join('\n');
    const strPostCnt = [1, 2, 3][Math.floor(Math.random() * 3)];
    const prompt = `为 INS 网友「${info.name}」（${info.handle}，简介：${info.bio}，人设：${info.persona || '爱分享日常的网友'}）完善个人主页并生成 ${strPostCnt} 条动态。${dmHist ? '\n近期私信：\n' + dmHist : ''}\n严格返回 JSON：{"bio":"一句话简介","followers":320,"followingCount":118,"posts":[{"caption":"配文(30-75字)","loc":"","likes":22,"comments":[{"author":"评论者","text":"评论内容","likes":0}]}]}`;
    const res = await A.callAI('你是社交平台个人主页内容生成器，直接输出合法 JSON。', [{ role: 'user', content: prompt }], 850, { pxAnim: false });
    if (!res.ok || !res.text) return;
    try {
      const m = res.text.match(/\{[\s\S]*\}/);
      if (!m) return;
      const obj = JSON.parse(m[0]);
      const prev = ins.profiles[strId] || {};
      ins.profiles[strId] = {
        ...prev,
        bio: obj.bio || prev.bio,
        followers: Number.isFinite(obj.followers) ? obj.followers : (prev.followers || 120),
        followingCount: Number.isFinite(obj.followingCount) ? obj.followingCount : (prev.followingCount || 55)
      };
      if (Array.isArray(obj.posts)) {
        obj.posts.forEach((p) => {
          if (!p?.caption) return;
          A.state.insPosts.unshift({
            id: uid('ins'),
            authorId: strId,
            authorName: info.name,
            title: info.name,
            content: p.caption,
            image: '',
            loc: p.loc || '',
            time: nowHM(),
            likes: Number.isFinite(Number(p.likes)) ? Math.max(0, Math.round(Number(p.likes))) : (8 + Math.floor(Math.random() * 50)),
            liked: false,
            comments: Array.isArray(p.comments) ? p.comments : []
          });
        });
      }
      A.saveState();
      if (A.currentSubView === 'community') renderCommunitySubView();
    } catch (_) {}
  }

  function getInsAccountInfo(accId) {
    const ins = ensureInsState();
    const u = A.getCurrentUser();
    if (!accId || accId === 'me' || accId === u?.id) {
      const saved = ins.profiles.me || {};
      return {
        id: 'me',
        isMe: true,
        name: saved.name || u?.name || '我',
        handle: saved.handle || (A.accountsReg?.currentAccount ? `@${A.accountsReg.currentAccount}` : '@me_daily'),
        avatar: saved.avatar || u?.avatar || '',
        bio: saved.bio || '',
        followers: Number(saved.followers ?? 0) || 0,
        followingCount: (ins.following || []).length + (Number(saved.baseFollowing ?? 0) || 0),
        persona: saved.persona || ''
      };
    }
    const ch = (A.state.chars || []).find((c) => c.id === accId);
    if (ch) {
      const saved = ins.profiles[ch.id] || {};
      const isFollowed = (ins.following || []).includes(ch.id);
      return {
        id: ch.id,
        isMe: false,
        isChar: true,
        charObj: ch,
        name: saved.name || ch.name,
        handle: saved.handle || `@${(ch.name || 'char').toLowerCase()}`,
        avatar: saved.avatar || ch.avatar || '',
        bio: saved.bio || '',
        followers: (Number(saved.followers ?? 0) || 0) + (isFollowed ? 1 : 0),
        followingCount: Number(saved.followingCount ?? 0) || 0,
        persona: saved.persona || ''
      };
    }
    const saved = ins.profiles[accId];
    if (saved) {
      const isFollowed = (ins.following || []).includes(accId);
      return {
        id: accId,
        isMe: false,
        isStranger: true,
        name: saved.name || '路人博主',
        handle: saved.handle || '@ins_user',
        avatar: saved.avatar || '',
        bio: saved.bio || '分享生活碎片',
        followers: (Number(saved.followers ?? 0) || 0) + (isFollowed ? 1 : 0),
        followingCount: Number(saved.followingCount ?? 0) || 0,
        persona: saved.persona || ''
      };
    }
    return null;
  }

  function openInsProfileSettingsModal(accId) {
    const ins = ensureInsState();
    const info = getInsAccountInfo(accId);
    if (!info) return;
    const key = info.isMe ? 'me' : info.id;
    const saved = ins.profiles[key] || {};
    openModal(`
      <h3>${info.isMe ? '编辑我的 INS 主页' : `设定 ${escapeHtml(info.name)} 的 INS 主页`}</h3>
      <div class="field"><label>显示名称</label><input id="insProfName" value="${escapeAttr(info.name)}"></div>
      <div class="field"><label>INS 账号 ID (@handle)</label><input id="insProfHandle" value="${escapeAttr(info.handle)}"></div>
      <div class="field"><label>主页简介 (Bio)</label><textarea id="insProfBio" rows="3">${escapeHtml(info.bio)}</textarea></div>
      <div class="field"><label>粉丝数</label><input id="insProfFans" type="number" value="${Number(saved.followers ?? info.followers) || 0}"></div>
      <div class="field"><label>关注数</label><input id="insProfFollowing" type="number" value="${Number(info.isMe ? (saved.baseFollowing ?? 0) : (saved.followingCount ?? info.followingCount)) || 0}"></div>
      ${!info.isMe ? `<div class="field"><label>该账号人设 / 发帖风格设定</label><textarea id="insProfPersona" rows="2">${escapeHtml(saved.persona || '')}</textarea></div>` : ''}
      <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="insProfSaveBtn">保存主页设定</button></div>
    `);
    $('#insProfSaveBtn').onclick = () => {
      const fansVal = Math.max(0, parseInt($('#insProfFans').value, 10) || 0);
      const followVal = Math.max(0, parseInt($('#insProfFollowing').value, 10) || 0);
      const personaVal = $('#insProfPersona') ? $('#insProfPersona').value.trim() : (saved.persona || '');
      let nextHandle = $('#insProfHandle').value.trim() || info.handle;
      if (nextHandle && !nextHandle.startsWith('@')) nextHandle = `@${nextHandle}`;
      ins.profiles[key] = {
        ...saved,
        name: $('#insProfName').value.trim() || info.name,
        handle: nextHandle,
        bio: $('#insProfBio').value.trim(),
        followers: fansVal,
        ...(info.isMe ? { baseFollowing: followVal } : { followingCount: followVal }),
        persona: personaVal
      };
      A.saveState();
      closeModal();
      renderCommunitySubView();
      toast('INS 主页设定已更新');
    };
  }

  function openInsLoreMountModal() {
    const books = A.state.loreBooks || [];
    const localBooks = books.filter((b) => !b.globalPin && !b.charId);
    if (!A.state.chatSettings || typeof A.state.chatSettings !== 'object') A.state.chatSettings = {};
    if (!Array.isArray(A.state.chatSettings.insBookIds)) A.state.chatSettings.insBookIds = [];
    const arr = A.state.chatSettings.insBookIds;
    openModal(`
      <h3>INS 挂载世界书</h3>
      ${localBooks.length ? `
        <div class="lore-mount-list">
          ${localBooks.map((b) => {
            const checked = arr.includes(b.id);
            return `
              <label class="picker-item ${checked ? 'selected' : ''}" style="cursor:pointer;">
                <input type="checkbox" class="ins-wb-chk" value="${escapeAttr(b.id)}" ${checked ? 'checked' : ''} style="margin-right:4px;">
                <div class="picker-main">
                  <div class="picker-name">${escapeHtml(b.title)}</div>
                  <div class="picker-role">${(b.entries || []).length} 条设定</div>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      ` : '<div class="empty">暂无可单独挂载的局部世界书（全局置顶书会自动生效）</div>'}
      <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
        <button type="button" class="btn accent" id="insLoreSaveBtn">完成</button>
      </div>
    `);
    $('#insLoreSaveBtn').onclick = () => {
      A.state.chatSettings.insBookIds = $$('.ins-wb-chk', $('#ovoModalBody')).filter((x) => x.checked).map((x) => x.value);
      A.saveState();
      closeModal();
      toast('INS 世界书挂载已更新');
    };
  }

  function buildInsIsolatedSystemPrompt(targetChar = null) {
    const meInfo = getInsAccountInfo('me');
    const parts = [
      '你是 Instagram（INS）社区内容与账号生态模拟器，仅在 INS 语境下生成自然、有真实社交氛围的内容，严格返回合法 JSON，不要 markdown 代码块或多余解释。',
      `当前用户 INS 账号：${meInfo.name}（${meInfo.handle}）${meInfo.bio ? `，简介：${meInfo.bio}` : ''}。`
    ];
    if (targetChar) {
      const tInfo = getInsAccountInfo(targetChar.id) || {};
      parts.push(
        `当前刷新主页账号：${tInfo.name || targetChar.name}（${tInfo.handle || `@${(targetChar.name || 'user').toLowerCase()}`}）` +
        `${tInfo.bio ? `，主页简介：${tInfo.bio}` : ''}` +
        `${tInfo.persona ? `，发帖风格与设定：${tInfo.persona}` : (targetChar.persona ? `，性格设定：${targetChar.persona}` : '')}。`
      );
    }
    const loreTxt = typeof A.buildEffectiveLoreBlock === 'function' ? A.buildEffectiveLoreBlock('', '', { loreScope: 'ins', skipChatNpcWorld: true }) : '';
    if (loreTxt) parts.push(`【INS 挂载世界观设定】\n${loreTxt}`);
    const insNpcs = typeof A.getScopedLoreNpcs === 'function' ? A.getScopedLoreNpcs('ins').slice(0, 10) : [];
    if (insNpcs.length) {
      parts.push(`【INS 世界书人物】\n${insNpcs.map((n) => `- ${n.name}（${n.role || '网友'}${n.persona ? `：${n.persona}` : ''}）`).join('\n')}`);
    }
    return parts.join('\n\n');
  }

  function randomPastInsTime() {
    const minsAgo = 5 + Math.floor(Math.random() * 480);
    const d = new Date(Date.now() - minsAgo * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function rollInsCommentCap() {
    const r = Math.random();
    if (r < 0.60) return 1 + Math.floor(Math.random() * 4);
    if (r < 0.85) return 5 + Math.floor(Math.random() * 8);
    return 20 + Math.floor(Math.random() * 13);
  }

  function normalizeInsComments(rawComments) {
    if (!Array.isArray(rawComments)) return [];
    const pickLikes = (val) => {
      const n = Number(val);
      if (Number.isFinite(n) && n >= 0) return Math.round(n);
      return Math.random() < 0.42 ? 0 : (1 + Math.floor(Math.random() * 24));
    };
    return rawComments.filter((c) => c && String(c.text || '').trim()).map((c) => {
      const replies = Array.isArray(c.replies) ? c.replies.filter((r) => r && String(r.text || '').trim()).map((r) => ({
        author: String(r.author || '网友').trim().slice(0, 20),
        replyTo: String(r.replyTo || c.author || '').trim().slice(0, 20),
        text: String(r.text).trim().slice(0, 90),
        likes: pickLikes(r.likes)
      })) : [];
      return {
        author: String(c.author || '网友').trim().slice(0, 20),
        text: String(c.text).trim().slice(0, 90),
        likes: pickLikes(c.likes),
        replies
      };
    });
  }

  async function generateRandomInsContent(targetChar = null, opts = {}) {
    const ins = ensureInsState();
    if (!A.state.api?.url || !A.state.api?.key) {
      if (!opts.silent) toast('请先配置 API');
      return false;
    }
    if (targetChar && isCharBusyNow(targetChar, 0)) {
      if (!opts.silent) toast(`${targetChar.name} 正在忙，暂未发动态`);
      return false;
    }
    const taskKey = targetChar ? 'ins_char_post' : 'ins_explore';
    const ctrl = A.toggleAiTask(taskKey);
    if (!ctrl) return false;

    if (!opts.silent) {
      if (targetChar) {
        const info = getInsAccountInfo(targetChar.id);
        toast(`正在刷新 ${info?.name || targetChar.name} 的主页…`);
      } else {
        toast('正在刷新 INS 探索动态…');
      }
    }

    try {
      const sysPrompt = buildInsIsolatedSystemPrompt(targetChar);
      let userPrompt = '';
      if (targetChar) {
        userPrompt =
          `请为该账号生成 1 条最新的 Instagram 动态，并可选更新一句更贴合近况的 handle 与 bio。\n` +
          `严格返回 JSON：{"handle":"@英文ID(可选)","bio":"简介(可选)","post":{"caption":"40-85字配文，可带#标签","loc":"地点(选填)","likes":26,"comments":[{"author":"评论者","text":"评论内容","likes":0,"replies":[{"author":"回复者","replyTo":"评论者","text":"楼中楼回复","likes":1}]}]}}`;
      } else {
        const genCount = [2, 3, 4, 5][Math.floor(Math.random() * 4)];
        const openOldIns = (A.state.insPosts || [])
          .filter((p) => p && !p.closed && (p.comments?.length || 0) < (p.commentCap || 26))
          .slice(0, 4);
        const oldInsHint = openOldIns.length
          ? `\n【可互动旧帖（可在 old_updates 里为其中 1~2 帖补充点赞与新评论）】\n${openOldIns.map((p) => `- postId="${p.id}" | 作者:${p.authorName || p.title} | 内容:${String(p.content || p.caption || '').slice(0, 48)}`).join('\n')}`
          : '';
        userPrompt =
          `请模拟真实多元的 Instagram 探索广场，生成 ${genCount} 条不同风格与领域的网友动态。${oldInsHint}\n` +
          `严格返回 JSON：\n` +
          `{"posts":[{"name":"博主网名","handle":"@英文ID","bio":"简介","persona":"性格/风格","gender":"","age":"如22岁","role":"身份/领域","caption":"35-85字配文可带#标签","loc":"地点(选填)","likes":35,"comments":[{"author":"评论者","text":"评论内容","likes":0,"replies":[{"author":"回复者","replyTo":"评论者","text":"楼中楼回复","likes":2}]}]}],"old_updates":[{"postId":"旧帖id","likeAdd":1,"comments":[{"author":"评论者","text":"新评论","likes":0}]}]}`;
      }

      const res = await A.callAI(sysPrompt, [{ role: 'user', content: userPrompt }], 2400, { signal: ctrl.signal, pxAnim: !opts.silent });
      if (res.aborted) return false;
      if (!res.ok || !res.text) {
        if (!opts.silent) toast(res.error || '请先配置 API');
        return false;
      }

      let parsed = null;
      try {
        const jm = res.text.replace(/```json|```/gi, '').trim().match(/\{[\s\S]*\}/);
        if (jm) parsed = JSON.parse(jm[0]);
      } catch (_) {}

      let changed = false;
      if (targetChar) {
        const postObj = parsed?.post || (Array.isArray(parsed?.posts) ? parsed.posts[0] : null);
        const caption = String(postObj?.caption || postObj?.content || (!parsed ? res.text.trim().slice(0, 100) : '')).trim();
        if (caption) {
          const info = getInsAccountInfo(targetChar.id);
          const cap = rollInsCommentCap();
          const cmts = normalizeInsComments(postObj?.comments).slice(0, cap);
          const likesRaw = Number(postObj?.likes);
          A.state.insPosts.unshift({
            id: uid('ins'),
            authorId: targetChar.id,
            authorName: info?.name || targetChar.name,
            title: info?.name || targetChar.name,
            content: caption,
            loc: String(postObj?.loc || A.state.userCity || '').trim(),
            time: randomPastInsTime(),
            likes: Number.isFinite(likesRaw) ? Math.max(0, Math.round(likesRaw)) : (8 + Math.floor(Math.random() * 65)),
            liked: false,
            commentCap: cap,
            closed: cmts.length >= cap,
            comments: cmts
          });
          const prev = ins.profiles[targetChar.id] || {};
          const nextProfile = {
            ...prev,
            followers: (Number(prev.followers) || 0) + 4 + Math.floor(Math.random() * 16)
          };
          if (parsed?.handle && typeof parsed.handle === 'string') {
            let h = parsed.handle.trim();
            if (h && !h.startsWith('@')) h = `@${h}`;
            if (h) nextProfile.handle = h;
          }
          if (parsed?.bio && typeof parsed.bio === 'string' && parsed.bio.trim()) {
            nextProfile.bio = parsed.bio.trim();
          }
          ins.profiles[targetChar.id] = nextProfile;
          changed = true;
        }
      } else {
        const otherOldPosts = (A.state.insPosts || []).filter((p) => p && p.authorId !== 'me');
        const arr = Array.isArray(parsed?.posts) ? parsed.posts : [];
        arr.forEach((item) => {
          if (!item?.name || !item?.caption) return;
          const sid = 'str_' + uid('s');
          let h = String(item.handle || '').trim() || `@ins_${Math.floor(Math.random() * 900 + 100)}`;
          if (!h.startsWith('@')) h = `@${h}`;
          ins.profiles[sid] = {
            name: String(item.name).trim(),
            handle: h,
            bio: String(item.bio || '分享生活碎片').trim(),
            persona: String(item.persona || '爱拍照、爱分享日常的网友').trim(),
            gender: String(item.gender || '').trim(),
            age: String(item.age || '').trim(),
            role: String(item.role || '').trim(),
            followers: 150 + Math.floor(Math.random() * 1800),
            followingCount: 40 + Math.floor(Math.random() * 120)
          };
          const cap = rollInsCommentCap();
          const cmts = normalizeInsComments(item.comments).slice(0, cap);
          const likesRaw = Number(item.likes);
          A.state.insPosts.unshift({
            id: uid('ins'),
            authorId: sid,
            authorName: String(item.name).trim(),
            title: String(item.name).trim(),
            content: String(item.caption).trim(),
            loc: String(item.loc || '').trim(),
            time: randomPastInsTime(),
            likes: Number.isFinite(likesRaw) ? Math.max(0, Math.round(likesRaw)) : (5 + Math.floor(Math.random() * 140)),
            liked: false,
            commentCap: cap,
            closed: cmts.length >= cap,
            comments: cmts
          });
          changed = true;
        });

        const oldUpdates = Array.isArray(parsed?.old_updates) ? parsed.old_updates : [];
        oldUpdates.forEach((upd) => {
          if (!upd || !upd.postId) return;
          const targetP = (A.state.insPosts || []).find((p) => p && p.id === upd.postId && !p.closed);
          if (!targetP) return;
          const addLikes = Math.max(0, Math.min(20, Math.round(Number(upd.likeAdd) || 0)));
          if (addLikes > 0) {
            targetP.likes = Math.max(0, (Number(targetP.likes) || 0) + addLikes);
            changed = true;
          }
          if (!Array.isArray(targetP.comments)) targetP.comments = [];
          const cap = targetP.commentCap || 26;
          const newCmts = normalizeInsComments(upd.comments);
          newCmts.forEach((nc) => {
            if (targetP.comments.length < cap) {
              targetP.comments.push(nc);
              changed = true;
            }
          });
          if (targetP.comments.length >= cap) targetP.closed = true;
        });

        if (changed && otherOldPosts.length) {
          const rDel = Math.random();
          if (rDel < 0.06) {
            const delTarget = otherOldPosts[Math.floor(Math.random() * otherOldPosts.length)];
            if (delTarget) A.state.insPosts = A.state.insPosts.filter((p) => p.id !== delTarget.id);
          } else if (rDel < 0.15) {
            const withCmts = otherOldPosts.filter((p) => Array.isArray(p.comments) && p.comments.length > 0);
            if (withCmts.length) {
              const cTarget = withCmts[Math.floor(Math.random() * withCmts.length)];
              const rmIdx = Math.floor(Math.random() * cTarget.comments.length);
              cTarget.comments.splice(rmIdx, 1);
            }
          }
        }
      }

      if (changed) {
        A.saveState();
        A.syncAllUI();
        if (!opts.silent) {
          if (A.currentSubView === 'community') renderCommunitySubView();
          toast(targetChar ? '主页动态已更新' : '探索广场已更新');
        }
      }
      return changed;
    } finally {
      A.clearAiTask(taskKey, ctrl);
    }
  }

  function openInsForwardModal(postId) {
    const posts = A.state.insPosts || [];
    const p = posts.find((x) => x.id === postId);
    if (!p) return;
    const author = getInsAccountInfo(p.authorId) || { id: p.authorId, name: p.authorName || p.title || '用户', handle: '@user', avatar: '' };
    const targets = (A.state.chars || []).filter((c) => !c.contactDeleted);
    if (!targets.length) return toast('暂无可转发的聊天窗口');
    openModal(`
      <h3>转发到聊天</h3>
      <div class="simple-card" style="margin-bottom:10px;">
        <div class="sc-meta">INS 动态 · ${escapeHtml(author.name)}</div>
        <div class="sc-body" style="margin-top:4px;font-size:12px;">${escapeHtml((p.content || p.caption || '分享了一张图片').slice(0, 80))}</div>
      </div>
      <div class="field"><label>附言（选填）</label><input id="insFwdNoteInp" placeholder="说点什么再转发…"></div>
      <div class="field"><label>选择转发对象</label>
        ${targets.map((c) => `
          <div class="picker-item" data-insfwdid="${c.id}">
            <div class="char-avatar" style="width:32px;height:32px;">${A.avatarHtml(c)}</div>
            <div class="picker-main">
              <div class="picker-name">${escapeHtml(c.name)}</div>
              <div class="picker-role">${escapeHtml(c.role || '单聊好友')}</div>
            </div>
            <span class="mini-btn accent">发送</span>
          </div>
        `).join('')}
      </div>
    `);
    $$('[data-insfwdid]', $('#ovoModalBody')).forEach((el) => {
      el.onclick = () => {
        const ch = A.getChar(el.dataset.insfwdid);
        if (!ch) return;
        const note = ($('#insFwdNoteInp')?.value || '').trim();
        const list = getChatListFor(ch.id);
        const snippet = String(p.content || p.caption || '分享了一张图片').slice(0, 60);
        list.push({
          id: uid('m'),
          role: 'user',
          type: 'share_feed',
          content: `${note ? `${note} ` : ''}[转发 INS] ${author.name}：${snippet}`,
          feedData: {
            platform: 'INSTAGRAM',
            platformId: 'ins',
            title: `${author.name} 的 INS 动态`,
            hot: snippet,
            thumb: p.image || ''
          },
          time: nowHM(),
          ts: Date.now()
        });
        A.saveState();
        closeModal();
        toast(`已转发给 ${ch.name}`);
      };
    });
  }

  function openInsPostDetailModal(postId) {
    ensureInsState();
    const u = A.getCurrentUser();
    const p = (A.state.insPosts || []).find((x) => x.id === postId);
    if (!p) return;
    const author = getInsAccountInfo(p.authorId) || { id: p.authorId, name: p.authorName || p.title || '用户', handle: '@user', avatar: '' };
    const comments = Array.isArray(p.comments) ? p.comments : [];
    const commentsHtml = comments.length ? comments.map((c, idx) => {
      const replies = Array.isArray(c.replies) ? c.replies : [];
      const replyHtml = replies.length ? `<div style="margin:4px 0 2px 14px;padding-left:8px;border-left:1.5px solid var(--line);display:flex;flex-direction:column;gap:4px;">${replies.map((r) => `
        <div style="line-height:1.5;"><strong>${escapeHtml(r.author)}</strong>${r.replyTo ? ` <span class="muted">回复</span> <strong>${escapeHtml(r.replyTo)}</strong>` : ''}：${escapeHtml(r.text)}</div>
      `).join('')}</div>` : '';
      return `
        <div style="padding:5px 2px;border-bottom:1px dashed var(--line);">
          <div class="ins-cmt-row" data-inscmtidx="${idx}" style="display:flex;align-items:flex-start;justify-content:space-between;gap:6px;cursor:pointer;" title="点击回复这条评论">
            <div style="flex:1;min-width:0;line-height:1.5;">
              <strong>${escapeHtml(c.author)}</strong>${c.replyTo ? ` <span class="muted">回复</span> <strong>${escapeHtml(c.replyTo)}</strong>` : ''}：${escapeHtml(c.text)}
            </div>
            <button type="button" class="bare-icon-act" data-inscmtlike="${idx}" style="padding:2px 4px;gap:3px;font-size:10.5px;color:${c.liked ? '#e25c7c' : 'var(--ink-3)'};flex:none;">
              <svg viewBox="0 0 24 24" style="width:12px;height:12px;${c.liked ? 'fill:currentColor;' : ''}"><path d="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.7-7 9-7 9z"/></svg>
              ${(Number(c.likes) || 0) > 0 ? `<span>${Number(c.likes)}</span>` : ''}
            </button>
          </div>
          ${replyHtml}
        </div>
      `;
    }).join('') : '<span class="muted">暂无评论，留下一句吧</span>';

    openModal(`
      <div style="display:flex;align-items:center;gap:9px;margin-bottom:10px;cursor:pointer;" id="insModalAuthorJump">
        <div class="ins-post-av">${A.avatarHtml(author)}</div>
        <div>
          <div style="font-size:13px;font-weight:700;color:var(--ink);">${escapeHtml(author.name)}</div>
          <div class="muted">${escapeHtml(author.handle || '')} · ${escapeHtml(p.time || '')}</div>
        </div>
      </div>
      ${p.image ? `<div style="border-radius:12px;overflow:hidden;border:1px solid var(--line);margin-bottom:10px;"><img src="${escapeAttr(p.image)}" style="width:100%;max-height:240px;object-fit:cover;" alt=""></div>` : ''}
      <div style="font-size:13px;line-height:1.7;color:var(--ink);margin-bottom:10px;">${escapeHtml(p.content || p.caption || '')}</div>
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
        <button type="button" class="like-btn ${p.liked ? 'liked' : ''}" id="insDetLike">${ICONS.heart}<span>${p.likes || 0}</span></button>
        <button type="button" class="ins-bare-ic-btn" id="insDetFwd" title="转发到聊天" aria-label="转发">${ICONS.forward}</button>
        ${author.id !== 'me' ? `<button type="button" class="mini-btn" id="insDetDm">私聊 TA</button>` : ''}
        <button type="button" class="bare-del-btn" id="insDetDel" style="margin-left:auto;" title="删除" aria-label="删除">${ICONS.trash}</button>
      </div>
      <div style="max-height:175px;overflow-y:auto;background:var(--card-2);border-radius:10px;padding:6px 10px;margin-bottom:8px;font-size:11.5px;">
        ${commentsHtml}
      </div>
      <div id="insDetReplyHint" class="muted" style="display:none;font-size:10.5px;margin-bottom:4px;justify-content:space-between;align-items:center;">
        <span id="insDetReplyHintTxt"></span>
        <button type="button" id="insDetReplyCancel" style="border:none;background:transparent;color:var(--ink-3);font-size:11px;cursor:pointer;">取消</button>
      </div>
      <div style="display:flex;gap:6px;">
        <input id="insDetCommentInp" placeholder="添加一条评论…" style="flex:1;border:1px solid var(--line);background:var(--card-2);border-radius:99px;padding:7px 12px;font-size:12px;color:var(--ink);outline:none;">
        <button type="button" class="btn accent" id="insDetCommentSend">发送</button>
      </div>
    `);
    let replyIdx = -1;
    let replyTo = '';
    $$('[data-inscmtidx]', $('#ovoModalBody')).forEach((el) => {
      el.onclick = () => {
        const idx = Number(el.dataset.inscmtidx);
        const c = comments[idx];
        if (!c || c.author === (u?.name || '我')) return;
        replyIdx = idx;
        replyTo = c.author;
        $('#insDetReplyHintTxt').textContent = `回复 ${replyTo}`;
        $('#insDetReplyHint').style.display = 'flex';
        $('#insDetCommentInp').placeholder = `回复 ${replyTo}…`;
        $('#insDetCommentInp').focus();
      };
    });
    if ($('#insDetReplyCancel')) {
      $('#insDetReplyCancel').onclick = () => {
        replyIdx = -1;
        replyTo = '';
        $('#insDetReplyHint').style.display = 'none';
        $('#insDetCommentInp').placeholder = '添加一条评论…';
      };
    }
    $$('[data-inscmtlike]', $('#ovoModalBody')).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const c = comments[Number(btn.dataset.inscmtlike)];
        if (!c) return;
        c.liked = !c.liked;
        c.likes = Math.max(0, (Number(c.likes) || 0) + (c.liked ? 1 : -1));
        A.saveState();
        openInsPostDetailModal(postId);
      };
    });
    $('#insModalAuthorJump').onclick = () => {
      closeModal();
      if (author.id === 'me') insSubTab = 'profile';
      else { insViewingCharId = author.id; insSubTab = 'chars'; }
      renderCommunitySubView();
    };
    $('#insDetLike').onclick = () => {
      p.liked = !p.liked;
      p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
      A.saveState();
      openInsPostDetailModal(postId);
      renderCommunitySubView();
    };
    $('#insDetFwd').onclick = () => openInsForwardModal(postId);
    if ($('#insDetDm')) {
      $('#insDetDm').onclick = () => {
        closeModal();
        insActiveDmId = author.id;
        insSubTab = 'dm';
        renderCommunitySubView();
      };
    }
    $('#insDetDel').onclick = () => {
      A.state.insPosts = (A.state.insPosts || []).filter((x) => x.id !== postId);
      A.saveState();
      closeModal();
      renderCommunitySubView();
      toast('已删除动态');
    };
    const sendDetCmt = () => {
      const txt = $('#insDetCommentInp').value.trim();
      if (!txt) return;
      if (!Array.isArray(p.comments)) p.comments = [];
      const meName = getInsAccountInfo('me').name;
      if (replyIdx >= 0 && p.comments[replyIdx]) {
        if (!Array.isArray(p.comments[replyIdx].replies)) p.comments[replyIdx].replies = [];
        p.comments[replyIdx].replies.push({ author: meName, replyTo, text: txt, likes: 0 });
      } else {
        p.comments.push({ author: meName, text: txt, likes: 0, replies: [] });
      }
      A.saveState();
      openInsPostDetailModal(postId);
      renderCommunitySubView();
    };
    $('#insDetCommentSend').onclick = sendDetCmt;
    $('#insDetCommentInp').onkeydown = (e) => { if (e.key === 'Enter') sendDetCmt(); };
  }

  function renderCommunitySubView(opts = {}) {
    if (opts.tab) insSubTab = opts.tab;
    const ins = ensureInsState();
    const u = A.getCurrentUser();
    const meInfo = getInsAccountInfo('me');
    const chars = A.state.chars || [];
    const posts = A.state.insPosts;

    $('#svTopbar').style.justifyContent = 'space-between';
    $('#svTopbar').style.gap = '0';
    if ($('#svTitleAv')) {
      $('#svTitleAv').hidden = false;
      $('#svTitleAv').innerHTML = A.avatarHtml(u);
    }
    $('#svTitleMain').textContent = 'INS';
    $('#svTitleSub').textContent = 'INSTAGRAM';
    $('#svRightActions').innerHTML = '';

    const insActionRowHtml = `
      <div class="ins-whisper">一瞬のきらめきを、ここに · Captured Frames</div>
      <div class="ins-topbar">
        <div class="ins-wordmark">Instagram</div>
        <div class="ins-top-acts">
          <button type="button" class="bare-icon-act" id="insLoreBookBtn" title="挂载世界书" aria-label="挂载世界书"><svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></button>
          <button type="button" class="bare-icon-act" id="insGenExploreBtn" title="刷动态" aria-label="刷动态"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/></svg></button>
          <button type="button" class="bare-icon-act" id="insNewPostBtn" title="发帖" aria-label="发帖"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg></button>
        </div>
      </div>
    `;

    const drawProfileHtml = (accId) => {
      const info = getInsAccountInfo(accId);
      if (!info) return '<div class="empty">未找到该用户主页</div>';
      const ePosts = posts.filter((p) => (info.isMe ? (p.authorId === 'me' || p.authorId === u?.id) : p.authorId === info.id));
      const isFollowed = (ins.following || []).includes(info.id);
      const canSeeFull = info.isMe || info.isChar || isFollowed;
      const strangerStoryIds = Object.keys(ins.profiles).filter((k) => k.startsWith('str_') && (ins.following || []).includes(k));
      return `
        ${!info.isMe && (chars.length || strangerStoryIds.length) ? `
          <div class="ins-stories-strip">
            ${chars.map((c) => `
              <div class="ins-story-item" data-insjump="${c.id}">
                <div class="ins-story-ring ${info.id === c.id ? 'active' : ''}">
                  <div class="ins-story-av">${A.avatarHtml(c)}</div>
                </div>
                <div class="ins-story-name">${escapeHtml(c.name)}</div>
              </div>
            `).join('')}
            ${strangerStoryIds.map((sid) => {
              const sp = ins.profiles[sid];
              return `
                <div class="ins-story-item" data-insjump="${sid}">
                  <div class="ins-story-ring ${info.id === sid ? 'active' : ''}">
                    <div class="ins-story-av">${escapeHtml((sp?.name || 'U').charAt(0))}</div>
                  </div>
                  <div class="ins-story-name">${escapeHtml(sp?.name || '网友')}</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}
        <div class="ins-ig-head">
          <div class="ins-ig-top">
            <div class="ins-ig-av-wrap"><div class="ins-ig-av">${A.avatarHtml(info)}</div></div>
            <div class="ins-ig-stats">
              <div><strong>${canSeeFull ? ePosts.length : '—'}</strong><span>帖子</span></div>
              <div><strong>${canSeeFull ? info.followers : '—'}</strong><span>粉丝</span></div>
              <div><strong>${canSeeFull ? info.followingCount : '—'}</strong><span>关注</span></div>
            </div>
          </div>
          <div class="ins-ig-bio">
            <div style="font-weight:700;margin-bottom:2px;">${escapeHtml(info.name)}<span class="ig-handle">${escapeHtml(info.handle)}</span></div>
            <div>${canSeeFull ? (info.bio ? escapeHtml(info.bio) : '') : '<span class="muted">私密账号</span>'}</div>
          </div>
          <div class="ins-ig-btnrow">
            ${info.isMe
              ? `<button type="button" class="ins-ig-btn" id="insEditProfileBtn">编辑个人主页</button>
                 <button type="button" class="ins-ig-btn" id="insSharePostQuickBtn">发布新帖子</button>`
              : `<button type="button" class="ins-ig-btn ${isFollowed ? '' : 'primary'}" id="insFollowToggleBtn">${isFollowed ? '已关注' : '+ 关注'}</button>
                 <button type="button" class="ins-ig-btn" id="insGoDmBtn">发消息</button>
                 ${canSeeFull ? `
                   <button type="button" class="bare-icon-act" id="insEditProfileBtn" title="设定主页" aria-label="设定主页" style="flex:0 0 auto;padding:6px;"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
                   <button type="button" class="bare-icon-act" id="insCharGenPostBtn" title="刷新主页" aria-label="刷新主页" style="flex:0 0 auto;padding:6px;"><svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/></svg></button>
                 ` : ''}`}
          </div>
          ${canSeeFull ? `
            <div class="ins-ig-tabs">
              <button type="button" class="ins-ig-tab active" data-insquicktab="profile">网格帖子</button>
              <button type="button" class="ins-ig-tab" data-insquicktab="explore">动态流</button>
              <button type="button" class="ins-ig-tab" data-insquicktab="dm">小盒子</button>
            </div>
          ` : ''}
        </div>
        ${!canSeeFull
          ? '<div class="empty">关注后可查看对方帖子</div>'
          : (ePosts.length ? `
            <div class="ins-ig-grid">
              ${ePosts.map((p) => `
                <div class="ins-ig-cell" data-inspost="${p.id}">
                  ${p.image ? `<img src="${escapeAttr(p.image)}" alt="">` : `<span>${escapeHtml((p.content || p.caption || '').slice(0, 32))}</span>`}
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty">还没有帖子</div>')}
      `;
    };

    let bodyMainHtml = '';
    if (insSubTab === 'profile') {
      bodyMainHtml = drawProfileHtml('me');
    } else if (insSubTab === 'chars') {
      const followedStr = Object.keys(ins.profiles).find((k) => k.startsWith('str_') && (ins.following || []).includes(k));
      const validViewing = insViewingCharId && insViewingCharId !== 'me' && getInsAccountInfo(insViewingCharId) && (chars.some((c) => c.id === insViewingCharId) || (ins.following || []).includes(insViewingCharId));
      const targetId = validViewing ? insViewingCharId : (chars[0]?.id || followedStr || '');
      insViewingCharId = targetId;
      bodyMainHtml = targetId ? drawProfileHtml(targetId) : '<div class="empty">暂无其他角色账号，先去档案添加角色或在「浏览」关注他人</div>';
    } else if (insSubTab === 'dm') {
      if (insActiveDmId) {
        const peer = getInsAccountInfo(insActiveDmId) || getInsAccountInfo(chars[0]?.id);
        if (!peer) {
          insActiveDmId = '';
          return renderCommunitySubView();
        }
        const dmList = ins.dms[peer.id] || [];
        const isFollowed = (ins.following || []).includes(peer.id);
        bodyMainHtml = `
          <div style="display:flex;align-items:center;gap:8px;padding:6px 14px 10px;border-bottom:1px solid var(--line);margin-bottom:8px;">
            <button type="button" class="bare-icon-act" id="insDmBackBtn" title="返回" aria-label="返回">${ICONS.back}</button>
            <div class="ins-post-av" id="insDmAvBtn" style="width:28px;height:28px;cursor:pointer;">${A.avatarHtml(peer)}</div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:13px;font-weight:700;color:var(--ink);">${escapeHtml(peer.name)}</div>
              <div class="muted">${escapeHtml(peer.handle)}</div>
            </div>
            ${peer.charObj ? `<button type="button" class="bare-icon-act" id="insDmBlockBtn" title="${peer.charObj.blockedIns ? '移出黑名单' : '拉黑'}" aria-label="黑名单" style="color:${peer.charObj.blockedIns ? '#d46565' : 'var(--ink-3)'};"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6.2 6.2l11.6 11.6"/></svg></button>` : ''}
            ${!peer.isMe ? `<button type="button" class="mini-btn ${isFollowed ? '' : 'accent'}" id="insDmFollowBtn">${isFollowed ? '已关注' : '+ 关注'}</button>` : ''}
          </div>
          <div id="insDmMsgs" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:4px 14px 10px;">
            ${dmList.length ? dmList.map((m) => `
              <div style="align-self:${(m.isMe || m.role === 'user') ? 'flex-end' : 'flex-start'};max-width:78%;padding:8px 12px;border-radius:14px;background:${(m.isMe || m.role === 'user') ? 'var(--accent-soft)' : 'var(--card)'};border:1px solid var(--line);font-size:12.5px;line-height:1.6;color:var(--ink);">
                ${escapeHtml(m.text || '')}
              </div>
            `).join('') : `<div class="empty" style="padding:18px;">和 ${escapeHtml(peer.name)} 打个招呼吧</div>`}
          </div>
          <div style="display:flex;gap:6px;align-items:center;padding:8px 14px 6px;">
            <input id="insDmInp" placeholder="发消息…" style="flex:1;border:1px solid var(--line);background:var(--card);border-radius:99px;padding:9px 14px;font-size:12px;color:var(--ink);outline:none;">
            <button type="button" class="btn accent" id="insDmSendBtn">发送</button>
          </div>
        `;
      } else {
        const openedSet = new Set(ins.dmPeers || []);
        const hiddenSet = new Set(ins.hiddenDmPeers || []);
        const peersAll = [
          ...chars.map((c) => getInsAccountInfo(c.id)),
          ...Object.keys(ins.profiles).filter((k) => k.startsWith('str_')).map((sid) => getInsAccountInfo(sid))
        ].filter(Boolean).filter((peer) => {
          const hasMsgs = (ins.dms[peer.id] || []).length > 0;
          if (peer.isStranger) return hasMsgs || openedSet.has(peer.id);
          return !(hiddenSet.has(peer.id) && !hasMsgs);
        });
        bodyMainHtml = peersAll.length ? peersAll.map((peer) => {
          const dmList = ins.dms[peer.id] || [];
          const last = dmList[dmList.length - 1];
          return `
            <div class="ins-dm-wrap" data-dmwrap="${escapeAttr(peer.id)}">
              <button type="button" class="ins-dm-del-bg" data-dmdel="${escapeAttr(peer.id)}" title="删除私聊" aria-label="删除私聊">${ICONS.trash}</button>
              <div class="ins-dm-row" data-insdm="${escapeAttr(peer.id)}">
                <div class="ins-post-av" data-dmav="${escapeAttr(peer.id)}" style="width:40px;height:40px;cursor:pointer;">${A.avatarHtml(peer)}</div>
                <div style="flex:1;min-width:0;">
                  <div style="font-size:13px;font-weight:700;color:var(--ink);">${escapeHtml(peer.name)} <span class="muted">${escapeHtml(peer.handle)}</span>${peer.isStranger ? ' <span class="ff-tag">网友</span>' : ''}</div>
                  <div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(last ? last.text : (peer.bio || '点击开始 INS 私聊'))}</div>
                </div>
                <span class="muted">${escapeHtml(last?.time || '')}</span>
              </div>
            </div>
          `;
        }).join('') : '<div class="empty">暂无私信，去浏览互动或点击他人主页发起私聊</div>';
      }
    } else {
      bodyMainHtml = posts.length ? posts.map((p) => {
        const author = getInsAccountInfo(p.authorId) || { id: p.authorId, name: p.authorName || p.title || '用户', handle: '@user', avatar: '' };
        const cmtTotal = (p.comments || []).reduce((acc, c) => acc + 1 + (Array.isArray(c.replies) ? c.replies.length : 0), 0);
        return `
          <div class="ins-post-card" data-pid="${p.id}">
            <div class="ins-post-hd" data-insjump="${escapeAttr(author.id)}">
              <div class="ins-post-av">${A.avatarHtml(author)}</div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:12.5px;font-weight:700;color:var(--ink);">${escapeHtml(author.name)}</div>
                <div class="muted">${escapeHtml(author.handle || '')}${p.loc ? ` · ${escapeHtml(p.loc)}` : ''}</div>
              </div>
              <span class="muted">${escapeHtml(p.time || '')}</span>
            </div>
            ${p.image ? `<div class="ins-post-media"><img src="${escapeAttr(p.image)}" alt=""></div>` : ''}
            <div class="ins-post-body">
              <div>${escapeHtml(p.content || p.caption || '')}</div>
              <div style="display:flex;align-items:center;gap:12px;margin-top:8px;padding-top:8px;border-top:1px solid var(--line);">
                <button type="button" class="like-btn ${p.liked ? 'liked' : ''}" data-inslike="${p.id}">${ICONS.heart}<span>${p.likes || 0}</span></button>
                <button type="button" class="ins-bare-ic-btn" data-inspost="${p.id}" title="评论"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/></svg><span>${cmtTotal}</span></button>
                <div style="margin-left:auto;display:flex;align-items:center;gap:8px;">
                  <button type="button" class="ins-bare-ic-btn" data-insfwd="${p.id}" title="转发到聊天" aria-label="转发">${ICONS.forward}</button>
                  ${author.id !== 'me' ? `<button type="button" class="mini-btn" data-insdmopen="${escapeAttr(author.id)}">私聊</button>` : ''}
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('') : '<div class="empty">探索广场暂时空空的，点击右上角「刷动态」或「+ 发帖」</div>';
    }

    const svBody = $('#svBody');
    svBody.classList.add('chat-mode');
    svBody.innerHTML = `
      ${insActionRowHtml}
      <div id="insScrollBody" style="flex:1;min-height:0;overflow-y:auto;display:flex;flex-direction:column;">
        ${bodyMainHtml}
      </div>
      <div class="ins-bottom-bar" id="insSubNav">
        <button type="button" class="ins-bot-btn ${insSubTab === 'profile' ? 'active' : ''}" data-instab="profile">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>
          <span>主页</span>
        </button>
        <button type="button" class="ins-bot-btn ${insSubTab === 'explore' ? 'active' : ''}" data-instab="explore">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
          <span>浏览</span>
        </button>
        <button type="button" class="ins-bot-btn ${insSubTab === 'chars' ? 'active' : ''}" data-instab="chars">
          <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="12" cy="12" r="3.5"/></svg>
          <span>他人</span>
        </button>
        <button type="button" class="ins-bot-btn ${insSubTab === 'dm' ? 'active' : ''}" data-instab="dm">
          <svg viewBox="0 0 24 24"><path d="M4 11l16-6-6 16-2.5-6.5z"/></svg>
          <span>私聊</span>
        </button>
      </div>
    `;

    if ($('#insLoreBookBtn')) $('#insLoreBookBtn').onclick = openInsLoreMountModal;

    $$('[data-instab]', svBody).forEach((b) => {
      b.onclick = () => { insSubTab = b.dataset.instab; insActiveDmId = ''; renderCommunitySubView(); };
    });
    $$('[data-insquicktab]', svBody).forEach((b) => {
      b.onclick = () => { insSubTab = b.dataset.insquicktab; insActiveDmId = ''; renderCommunitySubView(); };
    });
    $$('[data-insjump]', svBody).forEach((b) => {
      b.onclick = () => {
        const j = b.dataset.insjump;
        if (j === 'me' || j === u?.id) insSubTab = 'profile';
        else { insViewingCharId = j; insSubTab = 'chars'; }
        renderCommunitySubView();
      };
    });
    $$('[data-inspost]', svBody).forEach((el) => {
      el.onclick = () => openInsPostDetailModal(el.dataset.inspost);
    });
    $$('[data-insfwd]', svBody).forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); openInsForwardModal(b.dataset.insfwd); };
    });
    $$('[data-insdmopen]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const pid = b.dataset.insdmopen;
        if (!ins.dmPeers.includes(pid)) ins.dmPeers.push(pid);
        ins.hiddenDmPeers = ins.hiddenDmPeers.filter((x) => x !== pid);
        insActiveDmId = pid;
        insSubTab = 'dm';
        A.saveState();
        renderCommunitySubView();
      };
    });
    if ($('#insEditProfileBtn')) {
      $('#insEditProfileBtn').onclick = () => openInsProfileSettingsModal(insSubTab === 'chars' ? insViewingCharId : 'me');
    }
    if ($('#insFollowToggleBtn')) {
      $('#insFollowToggleBtn').onclick = () => {
        const tid = insViewingCharId;
        const info = getInsAccountInfo(tid);
        const idx = ins.following.indexOf(tid);
        if (idx >= 0) {
          ins.following.splice(idx, 1);
          if (info?.isStranger) {
            purgeInsStrangerReserve(tid);
            insViewingCharId = '';
            toast('已取消关注并清除该网友储备信息');
          } else {
            toast('已取消关注');
          }
        } else {
          ins.following.push(tid);
          toast(`已关注 ${info?.name || '对方'}`);
          if (info?.isStranger) {
            ensureInsStrangerReserve(tid);
            const hasPosts = (A.state.insPosts || []).some((p) => p.authorId === tid);
            if (!hasPosts) generateStrangerProfileContent(tid);
          }
        }
        A.saveState();
        renderCommunitySubView();
      };
    }
    if ($('#insCharGenPostBtn')) {
      $('#insCharGenPostBtn').onclick = () => {
        const ch = A.getChar(insViewingCharId);
        if (!ch) return;
        generateRandomInsContent(ch);
      };
    }

    $$('.ins-dm-wrap', svBody).forEach((wrap) => {
      const row = wrap.querySelector('.ins-dm-row');
      let startX = 0;
      let swipedBlock = false;
      row.addEventListener('pointerdown', (e) => { startX = e.clientX; swipedBlock = false; });
      row.addEventListener('pointerup', (e) => {
        const dx = e.clientX - startX;
        if (dx < -30) {
          swipedBlock = true;
          $$('.ins-dm-wrap.swiped', svBody).forEach((w) => { if (w !== wrap) w.classList.remove('swiped'); });
          wrap.classList.add('swiped');
        } else if (dx > 20 && wrap.classList.contains('swiped')) {
          swipedBlock = true;
          wrap.classList.remove('swiped');
        }
      });
      row.onclick = () => {
        if (swipedBlock) { swipedBlock = false; return; }
        if (wrap.classList.contains('swiped')) { wrap.classList.remove('swiped'); return; }
        insActiveDmId = row.dataset.insdm;
        renderCommunitySubView();
      };
    });
    $$('[data-dmav]', svBody).forEach((av) => {
      av.onclick = (e) => {
        e.stopPropagation();
        insViewingCharId = av.dataset.dmav;
        insSubTab = 'chars';
        renderCommunitySubView();
      };
    });
    $$('[data-dmdel]', svBody).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pid = btn.dataset.dmdel;
        delete ins.dms[pid];
        ins.dmPeers = ins.dmPeers.filter((x) => x !== pid);
        if (!ins.hiddenDmPeers.includes(pid)) ins.hiddenDmPeers.push(pid);
        A.saveState();
        renderCommunitySubView();
        toast('已删除私聊记录');
      };
    });

    if ($('#insDmBackBtn')) $('#insDmBackBtn').onclick = () => { insActiveDmId = ''; renderCommunitySubView(); };
    if ($('#insDmAvBtn')) $('#insDmAvBtn').onclick = () => { insViewingCharId = insActiveDmId; insSubTab = 'chars'; insActiveDmId = ''; renderCommunitySubView(); };
    if ($('#insDmBlockBtn')) {
      $('#insDmBlockBtn').onclick = () => {
        const peer = getInsAccountInfo(insActiveDmId);
        if (peer?.charObj) {
          peer.charObj.blockedIns = !peer.charObj.blockedIns;
          A.saveState();
          renderCommunitySubView();
          toast(peer.charObj.blockedIns ? '已拉黑该 INS 私聊' : '已移出黑名单');
        }
      };
    }
    if ($('#insDmFollowBtn')) {
      $('#insDmFollowBtn').onclick = () => {
        const peer = getInsAccountInfo(insActiveDmId);
        const idx = ins.following.indexOf(insActiveDmId);
        if (idx >= 0) {
          ins.following.splice(idx, 1);
          if (peer?.isStranger) {
            purgeInsStrangerReserve(insActiveDmId);
            insActiveDmId = '';
            toast('已取消关注并清除该网友储备信息');
          } else {
            toast('已取消关注');
          }
        } else {
          ins.following.push(insActiveDmId);
          toast(`已关注 ${peer?.name || '对方'}，可点击头像查看主页`);
          if (peer?.isStranger) {
            ensureInsStrangerReserve(insActiveDmId);
            const hasPosts = (A.state.insPosts || []).some((p) => p.authorId === insActiveDmId);
            if (!hasPosts) generateStrangerProfileContent(insActiveDmId);
          }
        }
        A.saveState();
        renderCommunitySubView();
      };
    }
    if ($('#insGoDmBtn')) {
      $('#insGoDmBtn').onclick = () => {
        if (insViewingCharId && !ins.dmPeers.includes(insViewingCharId)) ins.dmPeers.push(insViewingCharId);
        ins.hiddenDmPeers = ins.hiddenDmPeers.filter((x) => x !== insViewingCharId);
        insActiveDmId = insViewingCharId;
        insSubTab = 'dm';
        A.saveState();
        renderCommunitySubView();
      };
    }
    if ($('#insDmMsgs')) {
      const dmBox = $('#insDmMsgs');
      dmBox.scrollTop = dmBox.scrollHeight;
    }
    if ($('#insDmSendBtn')) {
      const sendDm = async () => {
        if (A.isAiTaskRunning('ins_dm')) {
          A.toggleAiTask('ins_dm');
          return;
        }
        const inp = $('#insDmInp');
        const txt = inp.value.trim();
        if (!txt) return;
        inp.value = '';
        if (!Array.isArray(ins.dms[insActiveDmId])) ins.dms[insActiveDmId] = [];
        ins.dms[insActiveDmId].push({ isMe: true, role: 'user', text: txt, time: nowHM() });
        A.saveState();
        renderCommunitySubView();
        const peer = getInsAccountInfo(insActiveDmId);
        if (peer?.charObj && !peer.charObj.blockedIns) {
          if (isCharBusyNow(peer.charObj, 0)) {
            return toast(`${peer.charObj.name} 正在忙，暂未看消息`);
          }
          const ctrl = A.toggleAiTask('ins_dm');
          if (!ctrl) return;
          toast('正在等待私信回复…');
          try {
            const res = await A.callAI(A.buildCharSystemPrompt(peer.charObj, '你们正在 INS 私信聊天，请简短自然回复。', txt, peer.charObj.id, { skipChatProtocol: true }), [{ role: 'user', content: txt }], 140, { signal: ctrl.signal, pxAnim: false });
            if (res.aborted) return;
            if (res.ok && res.text) {
              ins.dms[insActiveDmId].push({ isMe: false, role: 'assistant', text: res.text.trim(), time: nowHM(), ts: Date.now() });
              if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
                A.maybeAutoSyncCrossPlatformSummary(peer.charObj).catch(() => {});
              }
              A.saveState();
              if (A.currentSubView === 'community') renderCommunitySubView();
            }
          } finally {
            A.clearAiTask('ins_dm', ctrl);
          }
        } else if (peer?.isStranger) {
          const ctrl = A.toggleAiTask('ins_dm');
          if (!ctrl) return;
          toast('正在等待私信回复…');
          try {
            const reserveObj = await ensureInsStrangerReserve(peer.id);
            const phoneHint = reserveObj?.phoneNum
              ? `你的个人手机号：${reserveObj.phoneNum}（你们已经聊熟了，如果对方问你要微信/手机号，可直接把这个手机号发给对方）。`
              : '（你们刚开始私聊，暂未交换手机号，如对方要联系方式可先多聊聊。）';
            const sys = `你是 INS 网友「${peer.name}」（${peer.handle}，简介：${peer.bio}，人设：${reserveObj?.persona || peer.persona || '自然友好的网友'}，背景：${reserveObj?.background || ''}）。${phoneHint}请用自然真实的私信短句直接回复。`;
            const hist = (ins.dms[peer.id] || []).slice(-10).map((m) => ({ role: (m.isMe || m.role === 'user') ? 'user' : 'assistant', content: m.text || '' }));
            const res = await A.callAI(sys, hist, 180, { signal: ctrl.signal, pxAnim: false });
            if (res.aborted) return;
            if (res.ok && res.text) {
              ins.dms[peer.id].push({ isMe: false, role: 'assistant', text: res.text.trim(), time: nowHM() });
              await ensureInsStrangerReserve(peer.id);
              A.saveState();
              if (A.currentSubView === 'community') renderCommunitySubView();
            }
          } finally {
            A.clearAiTask('ins_dm', ctrl);
          }
        }
      };
      $('#insDmSendBtn').onclick = sendDm;
      $('#insDmInp').onkeydown = (e) => { if (e.key === 'Enter') sendDm(); };
    }

    const openNewInsPostModal = () => {
      let tempImg = '';
      openModal(`
        <h3>发布 Instagram 帖子</h3>
        <div class="field"><label>配文内容</label><textarea id="insCapInp" rows="4" placeholder="分享此刻的照片或心情…"></textarea></div>
        <div class="field"><label>位置（选填）</label><input id="insLocInp" placeholder="如：Tokyo / 街角咖啡馆"></div>
        <div id="insImgPrev" style="margin-bottom:8px;"></div>
        <input type="file" id="insImgFile" accept="image/*" hidden>
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn" id="insPickImgBtn">选择照片</button>
          <button type="button" class="btn accent" id="insPostGoBtn">发布</button>
        </div>
      `);
      $('#insPickImgBtn').onclick = () => $('#insImgFile').click();
      $('#insImgFile').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        tempImg = await A.readAndCompressImage(f, 800, 0.85);
        $('#insImgPrev').innerHTML = `<img src="${escapeAttr(tempImg)}" alt="" style="width:100%;max-height:160px;object-fit:cover;border-radius:10px;">`;
      };
      $('#insPostGoBtn').onclick = () => {
        const txt = $('#insCapInp').value.trim();
        if (!txt && !tempImg) return toast('请配图或写配文');
        A.state.insPosts.unshift({
          id: uid('ins'),
          authorId: 'me',
          authorName: meInfo.name,
          title: meInfo.name,
          content: txt,
          image: tempImg,
          loc: $('#insLocInp').value.trim(),
          time: nowHM(),
          likes: 0,
          liked: false,
          comments: []
        });
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderCommunitySubView();
      };
    };

    $('#insNewPostBtn').onclick = openNewInsPostModal;
    if ($('#insSharePostQuickBtn')) $('#insSharePostQuickBtn').onclick = openNewInsPostModal;
    $('#insGenExploreBtn').onclick = () => generateRandomInsContent(null);
    $$('[data-inslike]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const p = posts.find((x) => x.id === b.dataset.inslike);
        if (!p) return;
        p.liked = !p.liked;
        p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
        A.saveState();
        renderCommunitySubView();
      };
    });
  }

  function openPhoneBlacklistModal() {
    const dir = getPhoneContactDirectory();
    const drawBlk = () => {
      openModal(`
        <h3>电话黑名单</h3>
        ${dir.length ? dir.map((p) => `
          <div class="setting-row" style="padding:8px 0;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div class="char-avatar" style="width:34px;height:34px;">${A.avatarHtml(p.ent)}</div>
              <div style="min-width:0;">
                <div class="sr-label">${escapeHtml(p.name)}</div>
                <div class="sr-sub" style="font-family:ui-monospace,monospace;">${escapeHtml(A.formatDisplayPhone(p.phone))}</div>
              </div>
            </div>
            <button type="button" class="bare-icon-act" data-blkphmodal="${p.id}" title="${p.ent.blockedPhone ? '移出黑名单' : '拉黑'}" aria-label="黑名单" style="color:${p.ent.blockedPhone ? '#d46565' : 'var(--ink-3)'};"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6.2 6.2l11.6 11.6"/></svg></button>
          </div>
        `).join('') : '<div class="empty">暂无联系人</div>'}
      `);
      $$('[data-blkphmodal]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          const ch = A.getEntityById(b.dataset.blkphmodal);
          if (!ch) return;
          ch.blockedPhone = !ch.blockedPhone;
          A.saveState();
          drawBlk();
          if (A.currentSubView === 'phoneapp') renderPhoneAppSubView();
          toast(ch.blockedPhone ? `已在电话中拉黑 ${ch.name}` : `已解除 ${ch.name} 的电话拉黑`);
          if (ch.blockedPhone) triggerBlockedOutreach(ch, 'user_blocked_phone');
        };
      });
    };
    drawBlk();
  }

  function openPhoneDialModal(dir) {
    openModal(`
      <h3>拨号盘</h3>
      <div class="field"><label>输入电话号码或联系人名字</label><input id="dialNumInp" placeholder="如：138-0010-1234 或输入角色名" inputmode="tel"></div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;">
        ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((k) => `<button type="button" class="btn" data-dkey="${k}" style="font-size:15px;font-weight:700;padding:10px 0;">${k}</button>`).join('')}
      </div>
      <div class="btn-row">
        <button type="button" class="btn" id="dialDelBtn">退格</button>
        <button type="button" class="btn accent" id="dialCallBtn">拨出电话</button>
      </div>
    `);
    $$('[data-dkey]', $('#ovoModalBody')).forEach((b) => {
      b.onclick = () => { $('#dialNumInp').value += b.dataset.dkey; };
    });
    $('#dialDelBtn').onclick = () => {
      const inp = $('#dialNumInp');
      inp.value = inp.value.slice(0, -1);
    };
    $('#dialCallBtn').onclick = () => {
      const val = $('#dialNumInp').value.trim();
      if (!val) return toast('请输入号码');
      closeModal();
      const digits = A.normalizePhoneDigits(val);
      const matched = dir.find((x) => (digits && A.normalizePhoneDigits(x.phone) === digits) || x.name === val);
      if (matched) {
        const ent = A.getEntityById(matched.id);
        if (ent) openChatVoiceCallModal(ent);
      } else {
        if (!Array.isArray(A.state.phoneLogs)) A.state.phoneLogs = [];
        A.state.phoneLogs.unshift({ id: uid('pl'), targetId: '', name: val, phone: val, status: '拨出未接通（空号/忙线）', time: `${monthDay()} ${nowHM()}` });
        A.saveState();
        renderPhoneAppSubView();
        toast(`已拨打 ${val}：对方暂时无人接听`);
      }
    };
  }

  function renderPhoneAppSubView() {
    $('#svTitleMain').textContent = '通话';
    $('#svTitleSub').textContent = 'PHONE · 通话记录与拨号';
    $('#svRightActions').innerHTML = `
      <div class="ovo-pop-wrap">
        <button type="button" class="bare-icon-act" id="phoneMoreMenuBtn" title="更多操作" aria-label="更多操作">
          <svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>
        </button>
        <div class="ovo-pop-menu" id="phoneMorePopover">
          <button type="button" class="ovo-pop-item" id="phoneDialOpenBtn">+ 拨号</button>
          <div class="ovo-pop-sep"></div>
          <button type="button" class="ovo-pop-item" id="phoneMenuBlockBtn">黑名单</button>
          <div class="ovo-pop-sep"></div>
          <button type="button" class="ovo-pop-item danger" id="phoneMenuClearBtn">清空记录</button>
        </div>
      </div>
    `;

    const dir = getPhoneContactDirectory();
    const logs = A.state.phoneLogs || [];

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title"><h3>电话簿</h3><span class="hint">PHONEBOOK</span></div>
        ${dir.length ? dir.map((p) => `
          <div class="setting-row" style="padding:8px 0;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div class="char-avatar" style="width:36px;height:36px;">${A.avatarHtml(p.ent)}</div>
              <div style="min-width:0;">
                <div class="sr-label">${escapeHtml(p.name)}${p.ent.blockedPhone ? ' <span class="msg-npc-tag" style="color:#d46565;">黑名单</span>' : ''}</div>
                <div class="sr-sub">${escapeHtml(A.formatDisplayPhone(p.phone || ''))} · ${escapeHtml(p.role)}</div>
              </div>
            </div>
            <button type="button" class="bare-icon-act" data-callid="${p.id}" title="呼叫" aria-label="呼叫" style="color:var(--accent);"><svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24c1.1.36 2.3.56 3.5.56a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.6 21 3 13.4 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.2.2 2.4.56 3.5a1 1 0 0 1-.25 1z"/></svg></button>
          </div>
        `).join('') : '<div class="empty">暂无联系人</div>'}
      </div>

      <div class="panel">
        <div class="panel-title"><h3>最近通话</h3><span class="hint">RECENT</span></div>
        ${logs.length ? logs.slice(0, 20).map((l, idx) => `
          <div class="setting-row" style="padding:8px 0;">
            <div style="min-width:0;flex:1;">
              <div class="sr-label" style="${l.missed ? 'color:#d94b4b;' : ''}">${escapeHtml(l.name)}${l.phone ? ` <span class="muted" style="font-weight:400;">(${escapeHtml(A.formatDisplayPhone(l.phone))})</span>` : ''}</div>
              <div class="sr-sub" style="${l.missed ? 'color:#d94b4b;' : ''}">${escapeHtml(l.summary || l.status || '已通话')} · ${escapeHtml(l.time || '')}</div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex:none;">
              <button type="button" class="mini-btn" data-redial="${escapeAttr(l.targetId || '')}" data-redialnum="${escapeAttr(l.phone || '')}" data-redialname="${escapeAttr(l.name || '')}">回拨</button>
              <button type="button" class="bare-del-btn" data-delphl="${escapeAttr(l.id || String(idx))}" title="删除" aria-label="删除">${ICONS.trash}</button>
            </div>
          </div>
        `).join('') : '<div class="empty" style="padding:14px;">暂无通话记录</div>'}
      </div>
    `;

    const phonePop = $('#phoneMorePopover');
    const closePhonePop = () => { if (phonePop) phonePop.classList.remove('show'); };
    if ($('#phoneMoreMenuBtn')) {
      $('#phoneMoreMenuBtn').onclick = (e) => {
        e.stopPropagation();
        if (phonePop) phonePop.classList.toggle('show');
      };
    }
    if (window._ovoDocClickPhone) document.removeEventListener('click', window._ovoDocClickPhone);
    window._ovoDocClickPhone = (e) => {
      const pop = $('#phoneMorePopover');
      if (pop && pop.classList.contains('show') && !e.target.closest('#phoneMoreMenuBtn') && !e.target.closest('#phoneMorePopover')) {
        pop.classList.remove('show');
      }
    };
    document.addEventListener('click', window._ovoDocClickPhone);
    if ($('#phoneDialOpenBtn')) $('#phoneDialOpenBtn').onclick = () => { closePhonePop(); openPhoneDialModal(dir); };
    if ($('#phoneMenuBlockBtn')) $('#phoneMenuBlockBtn').onclick = () => { closePhonePop(); openPhoneBlacklistModal(); };
    if ($('#phoneMenuClearBtn')) {
      $('#phoneMenuClearBtn').onclick = () => {
        closePhonePop();
        if (!(A.state.phoneLogs || []).length) return toast('当前没有通话记录');
        askConfirm('确定清空全部通话记录吗？', () => {
          A.state.phoneLogs = [];
          A.saveState();
          renderPhoneAppSubView();
          toast('已清空通话记录');
        }, '清空');
      };
    }

    const startCall = (peer) => {
      const ch = A.getEntityById(peer.id) || A.getActiveChar();
      if (ch) openChatVoiceCallModal(ch);
      else toast('该号码暂无对应联系人可接听');
    };

    $$('[data-callid]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const p = dir.find((x) => x.id === b.dataset.callid);
        if (p) startCall(p);
      };
    });
    $$('[data-delphl]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.delphl;
        A.state.phoneLogs = (A.state.phoneLogs || []).filter((l, i) => (l.id || String(i)) !== k);
        A.saveState();
        renderPhoneAppSubView();
      };
    });
    $$('[data-redial]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const tid = b.dataset.redial;
        if (tid) {
          const ch = A.getEntityById(tid);
          if (ch) return openChatVoiceCallModal(ch);
        }
        const num = b.dataset.redialnum;
        const matched = dir.find((x) => num && A.normalizePhoneDigits(x.phone) === A.normalizePhoneDigits(num));
        if (matched) return startCall(matched);
        toast(`已回拨 ${b.dataset.redialname || num || '号码'}：对方暂时无人接听`);
      };
    });
  }

  function openSmsBlacklistModal() {
    const dir = getPhoneContactDirectory();
    const drawBlk = () => {
      openModal(`
        <h3>短信黑名单</h3>
        ${dir.length ? dir.map((p) => `
          <div class="setting-row" style="padding:8px 0;">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <div class="char-avatar" style="width:34px;height:34px;">${A.avatarHtml(p.ent)}</div>
              <div style="min-width:0;">
                <div class="sr-label">${escapeHtml(p.name)}</div>
                <div class="sr-sub" style="font-family:ui-monospace,monospace;">${escapeHtml(A.formatDisplayPhone(p.phone))}</div>
              </div>
            </div>
            <button type="button" class="bare-icon-act" data-blksmsmodal="${p.id}" title="${p.ent.blockedSms ? '移出黑名单' : '拉黑'}" aria-label="黑名单" style="color:${p.ent.blockedSms ? '#d46565' : 'var(--ink-3)'};"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M6.2 6.2l11.6 11.6"/></svg></button>
          </div>
        `).join('') : '<div class="empty">暂无联系人</div>'}
      `);
      $$('[data-blksmsmodal]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          const ch = A.getEntityById(b.dataset.blksmsmodal);
          if (!ch) return;
          ch.blockedSms = !ch.blockedSms;
          A.saveState();
          drawBlk();
          if (A.currentSubView === 'smsapp') renderSmsAppSubView();
          toast(ch.blockedSms ? `已在短信中拉黑 ${ch.name}` : `已解除 ${ch.name} 的短信拉黑`);
          if (ch.blockedSms) triggerBlockedOutreach(ch, 'user_blocked_sms');
        };
      });
    };
    drawBlk();
  }

  function openComposeSmsModal() {
    const dir = getPhoneContactDirectory();
    if (!dir.length) return toast('请先创建联系人');
    openModal(`
      <h3>发短信</h3>
      <div class="field">
        <label>收件人</label>
        <select id="smsTargetSel">
          ${dir.map((p) => `<option value="${escapeAttr(p.id)}">${escapeHtml(p.name)} (${escapeHtml(A.formatDisplayPhone(p.phone))})</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>短信正文</label><textarea id="smsBodyInp" rows="4" placeholder="输入简短短信内容…"></textarea></div>
      <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="smsComposeSendBtn">发送短信</button></div>
    `);
    $('#smsComposeSendBtn').onclick = () => {
      const tid = $('#smsTargetSel')?.value;
      const txt = ($('#smsBodyInp')?.value || '').trim();
      if (!txt) return toast('请输入短信内容');
      const target = dir.find((p) => p.id === tid);
      if (!target) return toast('请选择收件人');
      if (!Array.isArray(A.state.smsMessages)) A.state.smsMessages = [];
      A.state.smsMessages.unshift({
        id: uid('sms'),
        peerId: target.id,
        peerName: target.name,
        phone: target.phone,
        type: 'sent',
        dir: 'out',
        time: `${monthDay()} ${nowHM()}`,
        content: txt
      });
      activeSmsPeerId = target.id;
      A.saveState();
      closeModal();
      renderSmsAppSubView();
      toast(`短信已发给 ${target.name}`);
    };
  }

  function renderSmsAppSubView() {
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    if (activeSmsPeerId) {
      const ch = A.getChar(activeSmsPeerId) || A.getActiveChar();
      const rawList = (A.state.smsMessages || []).filter((s) => s.peerId === activeSmsPeerId);
      const listAll = rawList.slice().reverse();
      const smsLimit = Math.max(20, window._smsRenderLimits?.[activeSmsPeerId] || 20);
      const smsStartOffset = Math.max(0, listAll.length - smsLimit);
      const list = listAll.slice(smsStartOffset);
      const smsLoadMoreHtml = smsStartOffset > 0
        ? `<div style="text-align:center;margin:4px 0 8px;"><button type="button" class="mini-btn" id="smsLoadEarlierBtn">查看更早短信（还有 ${smsStartOffset} 条）</button></div>`
        : '';
      $('#svTitleMain').textContent = ch?.name || '短信会话';
      if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
      $('#svTitleSub').textContent = 'SMS THREAD';
      $('#svRightActions').innerHTML = '';
      $('#svTitleAv').hidden = true;
      $('#svTitleAv').innerHTML = '';

      svBody.classList.add('chat-mode', 'sms-thread-mode');

      const findReplyTarget = (replyId) => rawList.find((x) => x.id === replyId);

      svBody.innerHTML = `
        <div class="sms-chat-stream" id="smsChatStream">
          ${smsLoadMoreHtml}
          ${list.length ? list.map((m) => {
            const isMe = m.type === 'sent';
            const replyTarget = m.replyToId ? findReplyTarget(m.replyToId) : null;
            const replyText = m.replyToText || replyTarget?.content || '';
            const replyName = m.replyToName || (replyTarget ? (replyTarget.type === 'sent' ? (A.getCurrentUser()?.name || '我') : (ch?.name || '对方')) : '');
            const isTyping = m.type === 'typing';
            let bubbleInner = '';
            if (isTyping) {
              bubbleInner = `<span class="sms-wave-dots" aria-label="对方正在输入"><svg viewBox="0 0 88 18" width="82" height="16"><path d="M4 9 Q 11 2, 18 9 T 32 9 T 46 9 T 60 9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="72" cy="9" r="2.6" fill="currentColor"/></svg></span>`;
            } else if (m.image) {
              bubbleInner = `<img class="sms-msg-img" src="${escapeAttr(m.image)}" alt="">${m.content ? `<div class="sms-img-cap">${escapeHtml(A.maskPhoneNumbersInText(m.content))}</div>` : ''}`;
            } else {
              bubbleInner = escapeHtml(A.maskPhoneNumbersInText(m.content));
            }
            return `<div class="sms-row ${isMe ? 'is-me' : 'is-peer'}" data-smsid="${m.id}"><div class="sms-bbl-col"><div class="sms-bbl ${m.image && !m.content ? 'is-img-only' : ''} ${isTyping ? 'is-typing' : ''}" data-smsbbl="${m.id}">${bubbleInner}</div>${replyText ? `<div class="sms-reply-line"><span class="sms-reply-arrow">↳</span> 回复 ${escapeHtml(replyName)}: ${escapeHtml(A.maskPhoneNumbersInText(replyText)).slice(0, 42)}</div>` : ''}${!isTyping && m.time ? `<div class="sms-ts" style="font-size:9.5px;color:var(--ink-3);margin-top:2px;padding:0 4px;font-family:ui-monospace,monospace;${isMe ? 'text-align:right;' : ''}">${escapeHtml(m.time)}</div>` : ''}</div></div>`;
          }).join('') : '<div class="empty" style="margin-top:40px;">暂无短信往来</div>'}
        </div>
      `;

      const replyPreviewHtml = window._smsReplyDraft && window._smsReplyDraft.peerId === activeSmsPeerId
        ? `<div class="sms-reply-bar" id="smsReplyBar"><span>回复 ${escapeHtml(window._smsReplyDraft.name)}: ${escapeHtml(window._smsReplyDraft.text).slice(0, 32)}</span><button type="button" id="smsReplyCancelBtn">×</button></div>`
        : '';

      svFooter.innerHTML = `
        ${replyPreviewHtml}
        <div class="chat-composer sms-composer">
          <input type="file" id="smsImgFileInp" accept="image/*" hidden>
          <button type="button" class="cc-round-btn" id="smsImgBtn" title="发送图片"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
          <div class="cc-pill-wrap"><input id="smsThreadInp" placeholder="发送短信…" /></div>
          <button type="button" class="send-pink" id="smsThreadSendBtn">${ICONS.send}</button>
        </div>
      `;

      const streamEl = $('#smsChatStream');
      if (streamEl) streamEl.scrollTop = streamEl.scrollHeight;
      if ($('#smsLoadEarlierBtn')) {
        $('#smsLoadEarlierBtn').onclick = () => {
          if (!window._smsRenderLimits) window._smsRenderLimits = {};
          window._smsRenderLimits[activeSmsPeerId] = smsLimit + 30;
          renderSmsAppSubView();
        };
      }

      if ($('#smsReplyCancelBtn')) {
        $('#smsReplyCancelBtn').onclick = () => {
          window._smsReplyDraft = null;
          renderSmsAppSubView();
        };
      }

      const openSmsMenu = (m, anchorEl) => {
        if (!m || m.type === 'typing') return;
        const rect = anchorEl.getBoundingClientRect();
        const phoneRect = $('#phoneScreen').getBoundingClientRect();
        const old = $('#smsCtxMenuMask');
        if (old) old.remove();

        const mask = document.createElement('div');
        mask.id = 'smsCtxMenuMask';
        mask.className = 'sms-ctx-mask';
        const isMe = m.type === 'sent';
        const topPos = Math.min(Math.max(rect.bottom - phoneRect.top + 8, 70), phoneRect.height - 270);
        mask.innerHTML = `
          <div class="sms-ctx-sheet ${isMe ? 'align-right' : 'align-left'}" style="top:${topPos}px;">
            <button type="button" class="sms-ctx-item" data-smsact="reply">
              <svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>
              <span>回复</span>
            </button>
            <button type="button" class="sms-ctx-item" data-smsact="copy">
              <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <span>拷贝</span>
            </button>
            <button type="button" class="sms-ctx-item" data-smsact="edit">
              <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
              <span>编辑短信</span>
            </button>
            <button type="button" class="sms-ctx-item" data-smsact="saveimg" ${m.image ? '' : 'hidden'}>
              <svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>
              <span>储存到照片</span>
            </button>
            <button type="button" class="sms-ctx-item danger" data-smsact="del">
              <svg viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/></svg>
              <span>删除</span>
            </button>
          </div>
        `;
        $('#phoneScreen').appendChild(mask);
        mask.onclick = (e) => {
          if (e.target === mask) mask.remove();
        };
        $$('[data-smsact]', mask).forEach((btn) => {
          btn.onclick = () => {
            const act = btn.dataset.smsact;
            mask.remove();
            if (act === 'copy') {
              navigator.clipboard?.writeText(m.content || '').catch(() => {});
              toast('已拷贝');
            } else if (act === 'reply') {
              window._smsReplyDraft = {
                peerId: activeSmsPeerId,
                id: m.id,
                name: m.type === 'sent' ? (A.getCurrentUser()?.name || '我') : (ch?.name || '对方'),
                text: m.content || (m.image ? '[图片]' : '')
              };
              renderSmsAppSubView();
              $('#smsThreadInp')?.focus();
            } else if (act === 'edit') {
              openModal(`
                <h3>编辑短信</h3>
                <div class="field"><textarea id="smsEditText" rows="4">${escapeHtml(m.content || '')}</textarea></div>
                <div class="btn-row" style="justify-content:flex-end;">
                  <button type="button" class="btn" id="smsEditCancelBtn">取消</button>
                  <button type="button" class="btn accent" id="smsEditSaveBtn">保存</button>
                </div>
              `);
              $('#smsEditCancelBtn').onclick = closeModal;
              $('#smsEditSaveBtn').onclick = () => {
                m.content = $('#smsEditText').value;
                A.saveState();
                closeModal();
                renderSmsAppSubView();
                toast('已保存');
              };
            } else if (act === 'saveimg' && m.image) {
              if (!Array.isArray(A.state.polaroids)) A.state.polaroids = [];
              A.state.polaroids.unshift({ id: uid('pol'), image: m.image, caption: m.content || `来自 ${ch?.name || '短信'} 的照片`, date: monthDay() });
              A.saveState();
              toast('已保存到相册');
            } else if (act === 'del') {
              A.state.smsMessages = (A.state.smsMessages || []).filter((x) => x.id !== m.id);
              A.saveState();
              renderSmsAppSubView();
              toast('已删除');
            }
          };
        });
      };

      $$('[data-smsbbl]', svBody).forEach((el) => {
        el.onclick = () => {
          const m = rawList.find((x) => x.id === el.dataset.smsbbl);
          if (m) openSmsMenu(m, el);
        };
      });

      const sendSms = async (imgData = '') => {
        if (A.isAiTaskRunning('sms_reply')) {
          A.toggleAiTask('sms_reply');
          A.state.smsMessages = (A.state.smsMessages || []).filter((x) => x.type !== 'typing');
          A.saveState();
          renderSmsAppSubView();
          return;
        }
        const txt = ($('#smsThreadInp')?.value || '').trim();
        if ((!txt && !imgData) || !ch) return;
        if ($('#smsThreadInp')) $('#smsThreadInp').value = '';
        const draft = window._smsReplyDraft && window._smsReplyDraft.peerId === activeSmsPeerId ? window._smsReplyDraft : null;
        window._smsReplyDraft = null;
        const sentItem = {
          id: uid('sms'),
          peerId: ch.id,
          peerName: ch.name,
          type: 'sent',
          time: `${monthDay()} ${nowHM()}`,
          content: txt,
          image: imgData || undefined,
          replyToId: draft?.id || undefined,
          replyToName: draft?.name || undefined,
          replyToText: draft?.text || undefined
        };
        A.state.smsMessages.unshift(sentItem);
        if (isCharBusyNow(ch, 0)) {
          A.saveState();
          renderSmsAppSubView();
          return toast(`${ch.name} 正在忙，暂未回短信`);
        }
        const typingId = uid('sms_typing');
        A.state.smsMessages.unshift({ id: typingId, peerId: ch.id, peerName: ch.name, type: 'typing', time: '', content: '' });
        A.saveState();
        renderSmsAppSubView();

        const ctrl = A.toggleAiTask('sms_reply');
        if (!ctrl) {
          A.state.smsMessages = (A.state.smsMessages || []).filter((x) => x.id !== typingId);
          A.saveState();
          renderSmsAppSubView();
          return;
        }
        try {
          const sys = A.buildCharSystemPrompt(ch, '你们正在用手机短信简短联系。', txt, ch.id, { skipChatProtocol: true });
          const recentSmsHist = rawList.filter((x) => x && x.type !== 'typing').slice(0, 12).reverse().map((x) => ({
            role: (x.type === 'sent' || x.dir === 'out') ? 'user' : 'assistant',
            content: String(x.content || x.body || '').trim() || '[图片]'
          }));
          const msgsPayload = recentSmsHist.length ? recentSmsHist : [{ role: 'user', content: txt || '[图片]' }];
          if (imgData && msgsPayload.length) {
            msgsPayload[msgsPayload.length - 1] = { role: 'user', content: `对方发来一张图片${txt ? `并附言「${txt}」` : ''}，请以短信口吻简短回复（60字以内）。` };
          }
          const res = await A.callAI(sys, msgsPayload, 160, { signal: ctrl.signal, pxAnim: false });
          A.state.smsMessages = (A.state.smsMessages || []).filter((x) => x.id !== typingId);
          if (res.aborted) {
            A.saveState();
            if (A.currentSubView === 'smsapp') renderSmsAppSubView();
            return;
          }
          if (res.ok && res.text) {
            A.state.smsMessages.unshift({
              id: uid('sms'),
              peerId: ch.id,
              peerName: ch.name,
              type: 'received',
              time: `${monthDay()} ${nowHM()}`,
              ts: Date.now(),
              content: res.text,
              replyToId: sentItem.id,
              replyToName: A.getCurrentUser()?.name || '我',
              replyToText: txt || '[图片]'
            });
            if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
              A.maybeAutoSyncCrossPlatformSummary(ch).catch(() => {});
            }
          }
          A.saveState();
          if (A.currentSubView === 'smsapp') renderSmsAppSubView();
        } finally {
          A.clearAiTask('sms_reply', ctrl);
        }
      };

      $('#smsImgBtn').onclick = () => $('#smsImgFileInp').click();
      $('#smsImgFileInp').onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => sendSms(String(r.result || ''));
        r.readAsDataURL(f);
      };
      $('#smsThreadSendBtn').onclick = () => sendSms();
      $('#smsThreadInp').onkeydown = (e) => { if (e.key === 'Enter') sendSms(); };
      return;
    }

    svBody.classList.remove('chat-mode', 'sms-thread-mode');
    $('#svTitleMain').textContent = '短信';
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    $('#svTitleSub').textContent = 'MESSAGES · 收件箱与群发短信';
    $('#svRightActions').innerHTML = `
      <div class="ovo-pop-wrap">
        <button type="button" class="bare-icon-act" id="smsMoreMenuBtn" title="更多操作" aria-label="更多操作">
          <svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>
        </button>
        <div class="ovo-pop-menu" id="smsMorePopover">
          <button type="button" class="ovo-pop-item" id="smsNewBtn">+ 写短信</button>
          <div class="ovo-pop-sep"></div>
          <button type="button" class="ovo-pop-item" id="smsMenuBlockBtn">黑名单</button>
          <div class="ovo-pop-sep"></div>
          <button type="button" class="ovo-pop-item danger" id="smsMenuClearBtn">全部清空</button>
        </div>
      </div>
    `;
    const dir = getPhoneContactDirectory();
    const smsList = A.state.smsMessages || [];
    const threadMap = new Map();
    smsList.forEach((s) => {
      if (!s || s.type === 'typing') return;
      const k = s.peerId || s.phone || s.peerName || '';
      if (k && !threadMap.has(k)) threadMap.set(k, s);
    });
    const threads = [...threadMap.values()];

    svBody.innerHTML = `
      ${threads.length ? threads.map((s) => {
        const pid = s.peerId || s.phone || s.peerName || '';
        const ent = s.peerId ? A.getEntityById(s.peerId) : null;
        const bodyTxt = s.content || s.body || (s.image ? '[图片]' : '');
        const isOut = s.type === 'sent' || s.dir === 'out';
        return `
          <div class="simple-card" data-smspeer="${escapeAttr(pid)}" style="cursor:pointer;margin-bottom:10px;">
            <div class="sc-head" style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
                ${ent ? `<div class="char-avatar" style="width:32px;height:32px;flex:none;">${A.avatarHtml(ent)}</div>` : ''}
                <div style="min-width:0;flex:1;">
                  <div class="sc-name">${escapeHtml(s.peerName || '短信')} <span class="muted" style="font-weight:400;">${escapeHtml(A.formatDisplayPhone(s.phone || ent?.phoneNum || ''))}</span></div>
                  <div class="sc-meta">${isOut ? '已发送' : '收到短信'} · ${escapeHtml(s.time || '')}</div>
                </div>
              </div>
              <button type="button" class="bare-del-btn" data-delsmsthread="${escapeAttr(pid)}" style="flex:none;margin-left:auto;" title="删除" aria-label="删除">${ICONS.trash}</button>
            </div>
            <div class="sc-body">${escapeHtml(A.maskPhoneNumbersInText(bodyTxt))}</div>
          </div>
        `;
      }).join('') : ''}
      ${dir.length ? `
        <div class="lore-group-head"><span>联系人</span><span>${dir.length}</span></div>
        ${dir.map((p) => {
          const msgs = smsList.filter((s) => s.peerId === p.id && s.type !== 'typing');
          const last = msgs[0];
          const lastTxt = last ? (last.content || last.body || (last.image ? '[图片]' : '')) : '点击发短信';
          return `
            <button type="button" class="contact-card" data-smspeer="${escapeAttr(p.id)}">
              <span class="contact-avatar">${A.avatarHtml(p.ent)}</span>
              <span class="contact-main">
                <span class="contact-top"><strong class="contact-name">${escapeHtml(p.name)}</strong>${p.ent.blockedSms ? ' <span class="msg-npc-tag" style="color:#d46565;">黑名单</span>' : ''}</span>
                <div class="contact-msg">${escapeHtml(A.maskPhoneNumbersInText(lastTxt))}</div>
              </span>
              <span class="contact-right"><small class="contact-time">${escapeHtml(last?.time || A.formatDisplayPhone(p.phone || ''))}</small></span>
            </button>
          `;
        }).join('')}
      ` : (!threads.length ? '<div class="empty">收件箱暂无短信</div>' : '')}
    `;

    const smsPop = $('#smsMorePopover');
    const closeSmsPop = () => { if (smsPop) smsPop.classList.remove('show'); };
    if ($('#smsMoreMenuBtn')) {
      $('#smsMoreMenuBtn').onclick = (e) => {
        e.stopPropagation();
        if (smsPop) smsPop.classList.toggle('show');
      };
    }
    if (window._ovoDocClickSms) document.removeEventListener('click', window._ovoDocClickSms);
    window._ovoDocClickSms = (e) => {
      const pop = $('#smsMorePopover');
      if (pop && pop.classList.contains('show') && !e.target.closest('#smsMoreMenuBtn') && !e.target.closest('#smsMorePopover')) {
        pop.classList.remove('show');
      }
    };
    document.addEventListener('click', window._ovoDocClickSms);
    if ($('#smsNewBtn')) $('#smsNewBtn').onclick = () => { closeSmsPop(); openComposeSmsModal(); };
    if ($('#smsMenuBlockBtn')) $('#smsMenuBlockBtn').onclick = () => { closeSmsPop(); openSmsBlacklistModal(); };
    if ($('#smsMenuClearBtn')) {
      $('#smsMenuClearBtn').onclick = () => {
        closeSmsPop();
        if (!(A.state.smsMessages || []).length) return toast('当前没有短信记录');
        askConfirm('确定清空全部短信记录吗？', () => {
          A.state.smsMessages = [];
          activeSmsPeerId = '';
          A.saveState();
          renderSmsAppSubView();
          toast('已清空全部短信');
        }, '清空');
      };
    }

    $$('[data-delsmsthread]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const k = b.dataset.delsmsthread;
        A.state.smsMessages = (A.state.smsMessages || []).filter((x) => (x.peerId || x.phone || x.peerName || '') !== k);
        A.saveState();
        renderSmsAppSubView();
      };
    });
    $$('[data-smspeer]', svBody).forEach((b) => {
      b.onclick = () => { activeSmsPeerId = b.dataset.smspeer; renderSmsAppSubView(); };
    });
  }

  function renderDiscordSubView(opts = {}) {
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    const svTitleAv = $('#svTitleAv');
    if (!Array.isArray(A.state.discordServers) || !A.state.discordServers.length) {
      A.state.discordServers = [{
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
      }];
    }
    if (!A.state.discordDms || typeof A.state.discordDms !== 'object') A.state.discordDms = {};
    if (!A.state.discordStatus) A.state.discordStatus = 'online';
    if (!A.state.discordProfile || typeof A.state.discordProfile !== 'object') {
      A.state.discordProfile = { thought: '', note: '', banner: '', joinDate: dateISO(), nameColor: '', tagEnabled: true, tagIcon: 'clover', tagText: '成员' };
    }
    if (!A.state.discordPeerMeta || typeof A.state.discordPeerMeta !== 'object') A.state.discordPeerMeta = {};

    const u = A.getCurrentUser();
    const chars = A.state.chars || [];
    const servers = A.state.discordServers;
    const prof = A.state.discordProfile;
    if (!window._discordState) {
      window._discordState = {
        mode: 'dm',
        serverId: servers[0]?.id || '',
        channelId: '',
        dmPeerId: '',
        inChat: false,
        subPage: '',
        profTab: 'home',
        showSearch: false,
        query: '',
        setQuery: '',
        chatSearchQuery: '',
        chatSearchTab: 'recent',
        replyTo: null,
        pickerMode: '',
        pickerTab: 'emoji',
        forumPostId: ''
      };
    }
    const ds = window._discordState;
    if (opts.mode) ds.mode = opts.mode;

    const getCurServer = () => servers.find((s) => s.id === ds.serverId) || servers[0] || null;
    const topbar = $('#svTopbar');
    if (topbar) topbar.style.display = 'none';
    if (svTitleAv) svTitleAv.hidden = true;
    svBody.classList.add('chat-mode');
    svFooter.innerHTML = '';

    const statusMap = {
      online: { label: '在线', color: '#23a55a' },
      idle: { label: '离开', color: '#f0b232' },
      dnd: { label: '请勿打扰', color: '#f23f43' },
      invisible: { label: '隐身', color: '#80848e' }
    };
    const stObj = statusMap[A.state.discordStatus] || statusMap.online;
    const clydeSvg = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.01.06.02.09.01 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z"/></svg>';

    const tagIcons = {
      clover: {
        label: '四叶',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#15803d" d="M4 2h3v1h1v2h1V3h1V2h3v1h1v3h-1v1h-2v1h2v1h1v3h-1v1h-3v-1H9v-2H8v2H7v1H4v-1H3V9h1V8h2V7H4V6H3V3h1V2z"/><path fill="#4ade80" d="M4 3h3v3H4zm6 0h3v3h-3zm-6 6h3v3H4zm6 0h3v3h-3z"/><path fill="#bbf7d0" d="M4 3h1v1H4zm6 0h1v1h-1zm-6 6h1v1H4zm6 0h1v1h-1z"/><path fill="#166534" d="M7 12h2v3H7z"/></svg>'
      },
      spark: {
        label: '星星',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#b45309" d="M7 1h2v3h1v2h2v1h3v2h-3v1h-2v2H9v3H7v-3H6v-2H4V9H1V7h3V6h2V4h1V1z"/><path fill="#fbbf24" d="M7 2h2v3h1v2h3v2h-3v1H9v3H7v-3H6V9H3V7h3V5h1V2z"/><path fill="#fef9c3" d="M7 5h2v2h2v2H9v2H7V9H5V7h2V5z"/></svg>'
      },
      butterfly: {
        label: '蝴蝶',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#312e81" d="M2 3h4v2h1v2h2V5h1V3h4v4h-1v2h-1v1h1v3h-3v-1H9v-2H7v2H6v1H3v-3h1v-1H3V7H2V3z"/><path fill="#818cf8" d="M3 4h3v3H4V6H3V4zm7 0h3v2h-1v1h-2V4zM4 10h2v2H4zm6 0h2v2h-2z"/><path fill="#e0e7ff" d="M4 4h1v2H4zm7 0h1v2h-1z"/><path fill="#1e1b4b" d="M7 5h2v6H7z"/></svg>'
      },
      crown: {
        label: '皇冠',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#78350f" d="M7 2h2v2h1v2h2V4h2v8H2V4h2v2h2V4h1V2zM2 13h12v1H2z"/><path fill="#fbbf24" d="M3 5h1v2h2V5h1V3h2v2h1v2h2V5h1v6H3V5z"/><path fill="#fef08a" d="M4 7h8v3H4z"/><path fill="#ef4444" d="M7 8h2v2H7z"/></svg>'
      },
      moon: {
        label: '月亮',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#3b0764" d="M5 1h6v1h2v2h1v8h-1v2h-2v1H5v-1H3v-2H2V4h1V2h2V1z"/><path fill="#f5d0fe" d="M5 2h4v1H7v2H6v6h1v2h2v1H5v-1H3V3h2V2z"/><path fill="#fde047" d="M10 4h1v1h1v1h-1v1h-1V6H9V5h1V4z"/></svg>'
      },
      cat: {
        label: '猫猫',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#374151" d="M3 2h2v2h6V2h2v3h1v6h-1v2H3v-2H2V5h1V2z"/><path fill="#f9fafb" d="M3 4h2v1h6V4h2v7H3V4z"/><path fill="#fca5a5" d="M4 4h1v1H4zm7 0h1v1h-1z"/><path fill="#111827" d="M5 7h1v2H5zm5 0h1v2h-1z"/><path fill="#f472b6" d="M7 9h2v1H7z"/></svg>'
      },
      coffee: {
        label: '咖啡',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#451a03" d="M3 6h9v2h2v3h-2v2H3V6z"/><path fill="#ffffff" d="M4 7h7v5H4z"/><path fill="#92400e" d="M5 7h5v2H5z"/><path fill="#d6d3d1" d="M6 2h1v2H6zm3 1h1v2H9z"/><path fill="#451a03" d="M12 8h1v2h-1z"/></svg>'
      },
      heart: {
        label: '红心',
        svg: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#881337" d="M3 2h3v1h1v1h2V3h1V2h3v1h1v5h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V3h1V2z"/><path fill="#fb7185" d="M3 3h3v1h1v1h2V4h1V3h3v5h-1v2h-1v1H9v1H7v-1H5v-1H4V8H3V3z"/><path fill="#ffe4e6" d="M4 4h2v2H4z"/></svg>'
      }
    };

    const getAccentHex = () => {
      const v = getComputedStyle(document.body || document.documentElement).getPropertyValue('--accent').trim();
      return /^#[0-9a-fA-F]{6}$/.test(v) ? v : '#7a7d86';
    };

    const getSenderStyle = (isUser, senderId) => {
      if (isUser) {
        return {
          color: prof.nameColor || 'var(--accent)',
          tagEnabled: prof.tagEnabled !== false,
          tagIcon: prof.tagIcon || 'clover',
          tagText: prof.tagText || '成员'
        };
      }
      const pm = A.state.discordPeerMeta[senderId];
      return {
        color: pm?.nameColor || '#23a55a',
        tagEnabled: pm ? pm.tagEnabled !== false : true,
        tagIcon: pm?.tagIcon || 'spark',
        tagText: pm?.tagText || '好友'
      };
    };

    const renderGuildTag = (styleObj, editableAttr = '') => {
      if (!styleObj?.tagEnabled || !styleObj.tagText) return '';
      const ic = tagIcons[styleObj.tagIcon] || tagIcons.clover;
      return `<span class="dc-guild-tag" ${editableAttr}><i class="dc-gt-ic">${ic.svg}</i><span>${escapeHtml(styleObj.tagText)}</span></span>`;
    };

    const openStylePage = (targetId = 'me', targetName = u.name || '我', returnPage = '') => {
      const isMe = targetId === 'me';
      if (!isMe && !A.state.discordPeerMeta[targetId]) {
        A.state.discordPeerMeta[targetId] = { nameColor: '#23a55a', tagEnabled: true, tagIcon: 'spark', tagText: '好友' };
      }
      const obj = isMe ? prof : A.state.discordPeerMeta[targetId];
      ds.styleDraft = {
        targetId,
        targetName,
        returnPage,
        color: obj.nameColor || (isMe ? getAccentHex() : '#23a55a'),
        tagEnabled: obj.tagEnabled !== false,
        tagIcon: obj.tagIcon || 'clover',
        tagText: obj.tagText || (isMe ? '成员' : '好友')
      };
      ds.subPage = 'style_edit';
      renderDiscordSubView();
    };

    const dcGifts = [
      { id: 'dcg_1', name: '云朵抱枕', desc: '蓬松柔软的白云抱枕', price: 38, color: 'var(--accent)' },
      { id: 'dcg_2', name: '草莓奶油蛋糕', desc: '甜甜的下午茶小心意', price: 52, color: '#f472b6' },
      { id: 'dcg_3', name: '星光小夜灯', desc: '床头温柔微光陪伴', price: 68, color: '#fbbf24' },
      { id: 'dcg_4', name: '猫爪马克杯', desc: '暖手又可爱的陶瓷杯', price: 45, color: '#fb923c' },
      { id: 'dcg_5', name: '蓝莓苏打水', desc: '清爽气泡带来好心情', price: 24, color: '#38bdf8' },
      { id: 'dcg_6', name: '毛绒兔耳发箍', desc: '软乎乎的居家装饰', price: 49, color: '#ec4899' },
      { id: 'dcg_7', name: '抹茶拿铁礼券', desc: '随时来一杯热饮', price: 36, color: '#23a55a' },
      { id: 'dcg_8', name: '小狗挂件钥匙扣', desc: '挂在包上的幸运小物', price: 29, color: '#f59e0b' }
    ];
    if (!Array.isArray(A.state.discordOwnedGifts)) A.state.discordOwnedGifts = [];

    if (ds.subPage === 'dc_shop') {
      const owned = A.state.discordOwnedGifts;
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-edit-top">
            <button type="button" class="dc-icon-btn" id="dcShopBackBtn" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
            <strong>商店</strong>
            <span class="dc-shop-bal">余额 ¥${Number(A.state.walletBalance || 0)}</span>
          </div>
          <div class="dc-edit-scroll">
            <div class="dc-shop-banner">
              <div class="dc-sb-kicker">DISCORD SHOP</div>
              <div class="dc-sb-title">聊天小礼物橱窗</div>
              <div class="dc-sb-sub">选购后可在私信或频道输入框旁的礼物按钮直接送出</div>
            </div>
            <div class="dc-shop-grid">
              ${dcGifts.map((g) => {
                const cnt = owned.filter((id) => id === g.id).length;
                return `
                  <div class="dc-shop-card">
                    <div class="dc-shop-ico" style="background:color-mix(in srgb, ${g.color} 12%, transparent);color:${g.color};">
                      <svg viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><path d="M2 12h20v-4H2z"/><path d="M4.8 8V4.8C4.8 3.8 5.6 3 6.6 3h3.4c.5 0 1 .2 1.4.6L12 5l.6-.4c.4-.4.9-.6 1.4-.6h3.4c1 0 1.8.8 1.8 1.8V8"/><path d="M12 5v17"/></svg>
                    </div>
                    <div class="dc-shop-name">${escapeHtml(g.name)}</div>
                    <div class="dc-shop-desc">${escapeHtml(g.desc)}</div>
                    <button type="button" class="dc-shop-buy-btn" data-dcbuy="${g.id}">
                      ${cnt ? `拥有 ${cnt} · ¥${g.price}` : `¥${g.price} 购买`}
                    </button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      $('#dcShopBackBtn').onclick = () => { ds.subPage = 'profile'; renderDiscordSubView(); };
      $$('[data-dcbuy]', svBody).forEach((b) => {
        b.onclick = () => {
          const g = dcGifts.find((x) => x.id === b.dataset.dcbuy);
          if (!g) return;
          if (Number(A.state.walletBalance || 0) < g.price) return toast(`钱包余额不足（需 ¥${g.price}）`);
          A.state.walletBalance = Number(A.state.walletBalance || 0) - g.price;
          A.state.discordOwnedGifts.push(g.id);
          A.saveState();
          renderDiscordSubView();
          toast(`已购买「${g.name}」`);
        };
      });
      return;
    }

    if (ds.subPage === 'style_edit' && ds.styleDraft) {
      const sd = ds.styleDraft;
      const previewTag = renderGuildTag({ color: sd.color, tagEnabled: sd.tagEnabled, tagIcon: sd.tagIcon, tagText: sd.tagText });
      const previewAv = sd.targetId === 'me' ? A.avatarHtml(u) : A.avatarHtml(chars.find((c) => c.id === sd.targetId) || { name: sd.targetName });
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-edit-top">
            <button type="button" class="dc-icon-btn" id="dcStyleBackBtn" aria-label="关闭">×</button>
            <strong>显示昵称样式</strong>
            <button type="button" class="dc-save-link" id="dcStyleSaveBtn">保存</button>
          </div>
          <div class="dc-edit-scroll">
            <div class="dc-style-msg-card">
              <div class="dc-msg-row">
                <div class="dc-msg-av">${previewAv}</div>
                <div class="dc-msg-main">
                  <div class="dc-msg-meta">
                    <strong id="dcPrevName" style="color:${escapeAttr(sd.color)};">${escapeHtml(sd.targetName)}</strong>
                    <span id="dcPrevTagSlot">${previewTag}</span>
                    <span>今天 ${nowHM()}</span>
                  </div>
                  <div class="dc-msg-text">这就是您在此服务器或聊天中的显示效果。</div>
                </div>
              </div>
            </div>

            <div class="dc-edit-card">
              <div class="dc-edit-field-lbl">名字颜色</div>
              <div class="dc-custom-color-row">
                <label class="dc-custom-color-btn" title="自定义颜色">
                  <input type="color" id="dcCustomColorInp" value="${escapeAttr(sd.color)}">
                  <span class="dc-cc-swatch" style="background:${escapeAttr(sd.color)};"></span>
                  <span class="dc-cc-hex">${escapeHtml(sd.color.toUpperCase())}</span>
                  <span class="dc-cc-edit">选择颜色 ›</span>
                </label>
              </div>
            </div>

            <div class="dc-edit-card" style="margin-top:12px;">
              <div class="dc-edit-switch-row">
                <span>服务器小标签</span>
                <button type="button" class="switch ${sd.tagEnabled ? 'on' : ''}" id="dcTagToggleBtn"></button>
              </div>
              ${sd.tagEnabled ? `
                <div class="dc-edit-field-lbl" style="margin-top:12px;">标签文字</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcTagTextInp" maxlength="6" value="${escapeAttr(sd.tagText)}" placeholder="输入小标签名称…">
                </div>
                <div class="dc-edit-field-lbl" style="margin-top:12px;">标签像素图标</div>
                <div class="dc-tag-chip-grid">
                  ${Object.entries(tagIcons).map(([k, info]) => `
                    <button type="button" class="dc-tag-chip-opt ${sd.tagIcon === k ? 'active' : ''}" data-dctagic="${k}">
                      <i class="dc-gt-ic">${info.svg}</i>
                      <span>${info.label}</span>
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;
      $('#dcStyleBackBtn').onclick = () => { ds.subPage = sd.returnPage || ''; renderDiscordSubView(); };
      if ($('#dcCustomColorInp')) {
        $('#dcCustomColorInp').oninput = (e) => {
          sd.color = e.target.value;
          const sw = $('.dc-cc-swatch', svBody);
          const hx = $('.dc-cc-hex', svBody);
          const pn = $('#dcPrevName', svBody);
          if (sw) sw.style.background = sd.color;
          if (hx) hx.textContent = sd.color.toUpperCase();
          if (pn) pn.style.color = sd.color;
        };
      }
      $('#dcTagToggleBtn').onclick = () => { sd.tagEnabled = !sd.tagEnabled; renderDiscordSubView(); };
      if ($('#dcTagTextInp')) {
        $('#dcTagTextInp').oninput = (e) => {
          sd.tagText = e.target.value.slice(0, 6);
          const slot = $('#dcPrevTagSlot');
          if (slot) slot.innerHTML = renderGuildTag({ color: sd.color, tagEnabled: sd.tagEnabled, tagIcon: sd.tagIcon, tagText: sd.tagText });
        };
      }
      $$('[data-dctagic]', svBody).forEach((b) => {
        b.onclick = () => { sd.tagIcon = b.dataset.dctagic; renderDiscordSubView(); };
      });
      $('#dcStyleSaveBtn').onclick = () => {
        const isMe = sd.targetId === 'me';
        const obj = isMe ? prof : A.state.discordPeerMeta[sd.targetId];
        obj.nameColor = sd.color;
        obj.tagEnabled = sd.tagEnabled;
        obj.tagIcon = sd.tagIcon;
        obj.tagText = (sd.tagText || '').trim() || (isMe ? '成员' : '好友');
        A.saveState();
        ds.subPage = sd.returnPage || '';
        renderDiscordSubView();
        toast('已保存显示样式');
      };
      return;
    }

    if (ds.subPage === 'edit_profile') {
      const edTab = ds.editProfTab || 'main';
      const curSrv = getCurServer();
      const myStyle = getSenderStyle(true, 'me');
      const bannerStyle = prof.banner ? `background-image:url('${escapeAttr(prof.banner)}');` : '';
      const srvProf = (curSrv && prof.serverProfiles && prof.serverProfiles[curSrv.id]) ? prof.serverProfiles[curSrv.id] : {};
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-edit-top">
            <button type="button" class="dc-icon-btn" id="dcEditCloseBtn" aria-label="关闭">×</button>
            <strong>个人资料</strong>
            <button type="button" class="dc-save-link" id="dcEditSaveBtn">保存</button>
          </div>
          <div class="dc-edit-tabs">
            <button type="button" class="dc-prof-tab ${edTab === 'main' ? 'active' : ''}" data-dcedtab="main">主要个人资料</button>
            <button type="button" class="dc-prof-tab ${edTab === 'server' ? 'active' : ''}" data-dcedtab="server">各服务器个人资料</button>
          </div>
          <div class="dc-edit-scroll">
            <input type="file" id="dcBannerInp" accept="image/*" hidden>
            ${edTab === 'server' && curSrv ? `
              <button type="button" class="dc-srv-pick-row" id="dcPickSrvProfBtn">
                <span class="dc-srv-mini">${escapeHtml(curSrv.abbr || curSrv.name.slice(0, 1))}</span>
                <strong>${escapeHtml(curSrv.name)}</strong>
                <span>›</span>
              </button>
            ` : ''}
            <div class="dc-edit-banner-card">
              <div class="dc-prof-banner ${prof.banner ? 'has-img' : ''}" id="dcEditBannerBtn" style="${bannerStyle}">
                <span class="dc-banner-edit-ic">
                  <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                </span>
              </div>
              <div class="dc-prof-head" style="padding-bottom:12px;">
                <div class="dc-prof-av-row">
                  <div class="dc-mem-av xxl">${A.avatarHtml(u)}<i style="background:${stObj.color};"></i></div>
                  <button type="button" class="dc-thought-pill" id="dcEditStatusBtn">+ ${escapeHtml(prof.thought || '添加状态')}</button>
                </div>
                <div class="dc-prof-name-row">
                  <span class="dc-prof-name" style="color:${escapeAttr(myStyle.color)};">${escapeHtml((edTab === 'server' ? srvProf.nick : '') || u.name || '我')}</span>
                  ${renderGuildTag(myStyle, 'id="dcEditTagBadgeBtn"')}
                </div>
                <div class="dc-prof-handle">${escapeHtml(A.accountsReg.currentAccount || 'guest')}</div>
              </div>
            </div>

            ${edTab === 'main' ? `
              <div class="dc-edit-card">
                <div class="dc-edit-field-lbl">昵称</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcEpNameInp" value="${escapeAttr(u.name || '')}" placeholder="输入昵称">
                </div>
                <div class="dc-edit-field-lbl" style="margin-top:14px;">显示昵称样式</div>
                <button type="button" class="dc-style-entry-card" id="dcGoStylePageBtn">
                  <div class="dc-style-entry-main">
                    <span class="dc-style-entry-name" style="color:${escapeAttr(myStyle.color)};">${escapeHtml(u.name || '我')}</span>
                    ${renderGuildTag(myStyle)}
                    <span class="dc-style-entry-arr">›</span>
                  </div>
                  <div class="dc-style-entry-foot">自定义名字颜色与服务器小标签</div>
                </button>
                <div class="dc-edit-field-lbl" style="margin-top:14px;">人称代词</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcEpPronounInp" value="${escapeAttr(prof.pronouns || '')}" placeholder="例如：她 / 他 / 他们">
                </div>
                <div class="dc-edit-field-lbl" style="margin-top:14px;">个人简介</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcEpBioInp" value="${escapeAttr(u.signature || u.bio || '')}" placeholder="写一句介绍自己…">
                </div>
              </div>
            ` : `
              <div class="dc-edit-card">
                <div class="dc-edit-field-lbl">服务器昵称</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcEpSrvNickInp" value="${escapeAttr(srvProf.nick || '')}" placeholder="${escapeAttr(u.name || '使用默认昵称')}">
                </div>
                <div class="dc-edit-field-lbl" style="margin-top:14px;">人称代词</div>
                <div class="dc-edit-inp-wrap">
                  <input id="dcEpSrvPronInp" value="${escapeAttr(srvProf.pronouns || '')}" placeholder="如果留空，将使用您的默认人称代词">
                </div>
                <div class="dc-edit-field-lbl" style="margin-top:14px;">显示昵称样式</div>
                <button type="button" class="dc-style-entry-card" id="dcGoStylePageBtn">
                  <div class="dc-style-entry-main">
                    <span class="dc-style-entry-name" style="color:${escapeAttr(myStyle.color)};">${escapeHtml(srvProf.nick || u.name || '我')}</span>
                    ${renderGuildTag(myStyle)}
                    <span class="dc-style-entry-arr">›</span>
                  </div>
                  <div class="dc-style-entry-foot">自定义名字颜色与服务器小标签</div>
                </button>
              </div>
            `}
          </div>
        </div>
      `;
      $('#dcEditCloseBtn').onclick = () => { ds.subPage = 'profile'; renderDiscordSubView(); };
      $$('[data-dcedtab]', svBody).forEach((b) => {
        b.onclick = () => { ds.editProfTab = b.dataset.dcedtab; renderDiscordSubView(); };
      });
      if ($('#dcPickSrvProfBtn')) {
        $('#dcPickSrvProfBtn').onclick = () => {
          const idxCur = servers.findIndex((s) => s.id === curSrv?.id);
          const next = servers[(idxCur + 1) % servers.length];
          if (next) { ds.serverId = next.id; renderDiscordSubView(); }
        };
      }
      $('#dcEditBannerBtn').onclick = () => $('#dcBannerInp').click();
      $('#dcBannerInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        prof.banner = await A.readAndCompressImage(f, 900, 0.8);
        A.saveState();
        renderDiscordSubView();
        toast('背景图已更新');
      };
      $('#dcEditStatusBtn').onclick = () => {
        openModal(`
          <h3>自定义状态</h3>
          <div class="field"><label>此刻的想法</label><input id="dcThoughtInp" maxlength="36" value="${escapeAttr(prof.thought || '')}" placeholder="突发奇想?"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn accent" id="dcThoughtSaveBtn">保存</button>
          </div>
        `);
        $('#dcThoughtSaveBtn').onclick = () => {
          prof.thought = $('#dcThoughtInp').value.trim();
          A.saveState();
          closeModal();
          renderDiscordSubView();
        };
      };
      if ($('#dcEditTagBadgeBtn')) $('#dcEditTagBadgeBtn').onclick = () => openStylePage('me', u.name || '我', 'edit_profile');
      if ($('#dcGoStylePageBtn')) $('#dcGoStylePageBtn').onclick = () => openStylePage('me', u.name || '我', 'edit_profile');
      $('#dcEditSaveBtn').onclick = () => {
        if (edTab === 'main') {
          const nn = $('#dcEpNameInp')?.value.trim();
          if (nn) u.name = nn;
          prof.pronouns = $('#dcEpPronounInp')?.value.trim() || '';
          u.signature = $('#dcEpBioInp')?.value.trim() || '';
        } else if (curSrv) {
          if (!prof.serverProfiles) prof.serverProfiles = {};
          prof.serverProfiles[curSrv.id] = {
            nick: $('#dcEpSrvNickInp')?.value.trim() || '',
            pronouns: $('#dcEpSrvPronInp')?.value.trim() || ''
          };
        }
        A.saveState();
        A.syncAllUI(true);
        ds.subPage = 'profile';
        renderDiscordSubView();
        toast('个人资料已保存');
      };
      return;
    }

    if (ds.subPage === 'profile') {
      const joinParts = String(prof.joinDate || dateISO()).split('-');
      const joinDisplay = joinParts.length === 3 ? `${joinParts[0]}年${Number(joinParts[1])}月${Number(joinParts[2])}日` : '2026年12月30日';
      const bannerStyle = prof.banner ? `background-image:url('${escapeAttr(prof.banner)}');` : '';
      const myStyle = getSenderStyle(true, 'me');
      svBody.innerHTML = `
        <div class="dc-shell dc-profile-page">
          <div class="dc-prof-banner ${prof.banner ? 'has-img' : ''}" style="${bannerStyle}">
            <button type="button" class="dc-prof-close" id="dcProfCloseBtn" aria-label="关闭">×</button>
          </div>
          <div class="dc-prof-head">
            <div class="dc-prof-av-row">
              <div class="dc-mem-av xxl">${A.avatarHtml(u)}<i style="background:${stObj.color};"></i></div>
              <button type="button" class="dc-thought-pill" id="dcThoughtBtn">+ ${escapeHtml(prof.thought || '突发奇想?')}</button>
            </div>
            <div class="dc-prof-name-row">
              <span class="dc-prof-name" style="color:${escapeAttr(myStyle.color)};">${escapeHtml(u.name || '我')}</span>
              ${renderGuildTag(myStyle, 'id="dcProfTagBtn"')}
            </div>
            <div class="dc-prof-handle">@${escapeHtml(A.accountsReg.currentAccount || 'guest')} · ${stObj.label}</div>
            <button type="button" class="dc-edit-prof-btn" id="dcEditProfBtn">
              <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
              <span>编辑个人资料</span>
            </button>
          </div>
          <div class="dc-prof-tabs">
            ${[['home', '主页'], ['panel', '面板'], ['feed', '动态'], ['wish', '愿望单']].map(([k, lbl]) => `
              <button type="button" class="dc-prof-tab ${ds.profTab === k ? 'active' : ''}" data-dcptab="${k}">${lbl}</button>
            `).join('')}
          </div>
          <div class="dc-prof-scroll">
            ${ds.profTab === 'home' ? `
              <div class="dc-prof-card">
                <div class="dc-pc-title">成员加入时间</div>
                <div class="dc-pc-join">${clydeSvg}<span>${escapeHtml(joinDisplay)}</span></div>
              </div>
              <button type="button" class="dc-prof-row-card" id="dcProfFriendsBtn">
                <span>好友</span>
                <span>${chars.length} 位 ›</span>
              </button>
              <button type="button" class="dc-prof-row-card" id="dcProfNoteBtn">
                <div style="text-align:left;">
                  <div>备注（仅对您可见）</div>
                  ${prof.note ? `<small class="dc-prof-note-prev">${escapeHtml(prof.note)}</small>` : ''}
                </div>
                <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.8" fill="none"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h5"/></svg>
              </button>
            ` : ds.profTab === 'panel' ? `
              <div class="dc-prof-card">
                <div class="dc-pc-title">资料概览</div>
                <div class="dc-pc-sub">${escapeHtml(u.signature || u.bio || '还没有写个性签名')}</div>
              </div>
              <div class="dc-prof-card" style="margin-top:10px;">
                <div class="dc-pc-title">已加入服务器</div>
                <div class="dc-pc-sub">${servers.map((s) => s.name).join('、')}</div>
              </div>
            ` : ds.profTab === 'feed' ? `
              <div class="dc-prof-card">
                <div class="dc-pc-title">近期动态</div>
                <div class="dc-pc-sub">在 ${servers.length} 个服务器、${chars.length} 位好友间保持联系中。</div>
              </div>
            ` : `
              <div class="dc-prof-card">
                <div class="dc-pc-title">礼物收藏 (${A.state.discordOwnedGifts.length})</div>
                <div class="dc-pc-sub">${A.state.discordOwnedGifts.length ? A.state.discordOwnedGifts.map((gid) => dcGifts.find((x) => x.id === gid)?.name).filter(Boolean).join('、') : '还没有购买小礼物，点击下方「商店」逛逛。'}</div>
              </div>
            `}
          </div>
          <div class="dc-prof-dock dc-prof-dock-3">
            <button type="button" class="dc-dock-item" id="dcDockShop"><svg viewBox="0 0 24 24"><path d="M4 9h16l-1 10H5L4 9z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg><span>商店</span></button>
            <button type="button" class="dc-dock-item" id="dcDockNitro"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/></svg><span>Nitro</span></button>
            <button type="button" class="dc-dock-item" id="dcDockSet"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg><span>设置</span></button>
          </div>
        </div>
      `;
      $('#dcProfCloseBtn').onclick = () => { ds.subPage = ''; renderDiscordSubView(); };
      $('#dcThoughtBtn').onclick = () => {
        openModal(`
          <h3>自定义状态</h3>
          <div class="field"><label>此刻的想法</label><input id="dcThoughtInp" maxlength="36" value="${escapeAttr(prof.thought || '')}" placeholder="突发奇想?"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn accent" id="dcThoughtSaveBtn">保存</button>
          </div>
        `);
        $('#dcThoughtSaveBtn').onclick = () => {
          prof.thought = $('#dcThoughtInp').value.trim();
          A.saveState();
          closeModal();
          renderDiscordSubView();
        };
      };
      if ($('#dcProfTagBtn')) $('#dcProfTagBtn').onclick = () => openStylePage('me', u.name || '我', 'profile');
      $('#dcEditProfBtn').onclick = () => {
        ds.editProfTab = 'main';
        ds.subPage = 'edit_profile';
        renderDiscordSubView();
      };
      $$('[data-dcptab]', svBody).forEach((b) => {
        b.onclick = () => { ds.profTab = b.dataset.dcptab; renderDiscordSubView(); };
      });
      if ($('#dcProfFriendsBtn')) $('#dcProfFriendsBtn').onclick = () => { ds.subPage = ''; ds.mode = 'dm'; renderDiscordSubView(); };
      if ($('#dcProfNoteBtn')) {
        $('#dcProfNoteBtn').onclick = () => {
          openModal(`
            <h3>个人备注</h3>
            <div class="field"><label>备注（仅对您可见）</label><textarea id="dcProfNoteInp" rows="3">${escapeHtml(prof.note || '')}</textarea></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn accent" id="dcProfNoteSaveBtn">保存</button>
            </div>
          `);
          $('#dcProfNoteSaveBtn').onclick = () => {
            prof.note = $('#dcProfNoteInp').value.trim();
            A.saveState();
            closeModal();
            renderDiscordSubView();
          };
        };
      }
      $('#dcDockShop').onclick = () => { ds.subPage = 'dc_shop'; renderDiscordSubView(); };
      $('#dcDockNitro').onclick = () => toast('Nitro 已激活专属外观');
      $('#dcDockSet').onclick = () => { ds.subPage = 'settings'; renderDiscordSubView(); };
      return;
    }

    if (ds.subPage === 'settings') {
      const setItems = [
        { id: 'nitro', label: '获得 Nitro', sub: '解锁高清头像与横幅' },
        { id: 'account', label: '账户', sub: `@${A.accountsReg.currentAccount || 'guest'}` },
        { id: 'status', label: '在线状态', sub: stObj.label },
        { id: 'social', label: '内容与社交', sub: '好友与频道消息' },
        { id: 'privacy', label: '数据与隐私', sub: '本地存储管理' },
        { id: 'devices', label: '设备', sub: '小爪机网页版' },
        { id: 'shop', label: '礼物商店', sub: '选购聊天气泡礼物' }
      ];
      const q = ds.setQuery.trim().toLowerCase();
      const shownSet = q ? setItems.filter((it) => `${it.label} ${it.sub}`.toLowerCase().includes(q)) : setItems;
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-set-top">
            <button type="button" class="dc-icon-btn" id="dcSetCloseBtn" aria-label="关闭">×</button>
            <strong>设置</strong>
            <span></span>
          </div>
          <div class="dc-set-search">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
            <input id="dcSetSearchInp" type="text" value="${escapeAttr(ds.setQuery)}" placeholder="搜索" />
          </div>
          <div class="dc-set-scroll">
            <div class="dc-set-group-lbl">账户设置</div>
            <div class="dc-set-card">
              ${shownSet.map((it) => `
                <button type="button" class="dc-set-row" data-dcset="${it.id}">
                  <span class="dc-set-lbl">${it.label}</span>
                  <span class="dc-set-sub">${escapeHtml(it.sub)} ›</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      $('#dcSetCloseBtn').onclick = () => { ds.subPage = ''; renderDiscordSubView(); };
      $('#dcSetSearchInp').oninput = (e) => { ds.setQuery = e.target.value; renderDiscordSubView(); const inp = $('#dcSetSearchInp'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
      $$('[data-dcset]', svBody).forEach((btn) => {
        btn.onclick = () => {
          const act = btn.dataset.dcset;
          if (act === 'account') { ds.subPage = 'profile'; renderDiscordSubView(); return; }
          if (act === 'shop') { ds.subPage = 'dc_shop'; renderDiscordSubView(); return; }
          if (act === 'status') {
            openModal(`
              <h3>切换在线状态</h3>
              <div class="dc-status-pick-list">
                ${Object.entries(statusMap).map(([k, info]) => `
                  <button type="button" class="dc-status-pick ${A.state.discordStatus === k ? 'active' : ''}" data-pickst="${k}">
                    <i style="background:${info.color};"></i>
                    <span>${info.label}</span>
                    ${A.state.discordStatus === k ? '<b>✓</b>' : ''}
                  </button>
                `).join('')}
              </div>
            `);
            $$('[data-pickst]', $('#ovoModalBody')).forEach((b) => {
              b.onclick = () => { A.state.discordStatus = b.dataset.pickst; A.saveState(); closeModal(); renderDiscordSubView(); };
            });
            return;
          }
          toast(`${btn.querySelector('.dc-set-lbl')?.textContent || '设置'}已同步`);
        };
      });
      return;
    }

    if (ds.subPage === 'create_server') {
      const pxCustom = '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M3 1h10v1h1v5h-1v1h-1v2h-1v2h-1v2H9v1H7v-1H6v-2H5v-2H4V8H3V7H2V2h1V1z"/><path fill="#38d967" d="M3 2h10v2H3z"/><path fill="#23a55a" d="M3 4h10v1H3z"/><path fill="#f2f3f5" d="M4 5h8v2H4z"/><path fill="#fde047" d="M5 7h6v2H5zm1 2h4v2H6zm1 2h2v2H7z"/><path fill="#e3a008" d="M7 13h2v1H7z"/></svg>';
      const tplList = [
        {
          key: 'game',
          name: '游戏',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M4 3h8v1h2v1h1v6h-1v1h-2v-1h-1v-1H5v1H4v1H2v-1H1V5h1V4h2V3z"/><path fill="#8b9aff" d="M4 4h8v1h2v5h-2V9H4v1H2V5h2V4z"/><path fill="#5865f2" d="M2 8h2v2H2zm10 0h2v2h-2zM5 7h6v2H5z"/><path fill="#1e1f22" d="M4 6h1v3H4zM3 7h3v1H3z"/><path fill="#38bdf8" d="M11 6h1v1h-1z"/><path fill="#f472b6" d="M12 7h1v1h-1z"/><path fill="#4ade80" d="M10 7h1v1h-1z"/><path fill="#facc15" d="M11 8h1v1h-1z"/></svg>'
        },
        {
          key: 'club',
          name: '学校俱乐部',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M3 1h10v1h1v12h-1v1H3v-1H2V2h1V1z"/><path fill="#5865f2" d="M4 2h9v9H4z"/><path fill="#8b9aff" d="M5 3h7v7H5z"/><path fill="#e0e7ff" d="M3 2h1v11H3zm1 10h9v2H4z"/><path fill="#f472b6" d="M6 12h2v3H6z"/><path fill="#38bdf8" d="M8 12h1v2H8z"/></svg>'
        },
        {
          key: 'study',
          name: '学习小组',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M7 1h2v2h1v1h2v1h1v6h-1v2h-2v1H6v-1H4v-2H3V5h1V4h2V3h1V1z"/><path fill="#8b5cf6" d="M7 2h1v2H7z"/><path fill="#4ade80" d="M9 2h2v1H9z"/><path fill="#fb923c" d="M4 5h8v2H4z"/><path fill="#facc15" d="M4 7h8v3H4z"/><path fill="#f43f5e" d="M5 10h6v3H5z"/><path fill="#fff7ed" d="M5 6h2v1H5z"/></svg>'
        },
        {
          key: 'friends',
          name: '好友',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M3 2h3v1h1v1h2V3h1V2h3v1h1v1h1v4h-1v2h-1v1h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4v-1H3V8H2V4h1V3h0V2z"/><path fill="#ff4db8" d="M3 3h3v1h1v1h2V4h1V3h3v1h1v4h-1v2h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4V8H3V4h0V3z"/><path fill="#ff8ad4" d="M4 4h2v2H4zm5 0h3v1H9z"/><path fill="#ffffff" d="M4 4h1v1H4z"/></svg>'
        },
        {
          key: 'art',
          name: '艺术家和创作者',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M5 2h6v1h2v1h1v2h1v4h-1v2h-2v1h-2v-1H9v-1h1v-1H8v2H5v-1H3v-1H2V6h1V4h2V2z"/><path fill="#f5d0a9" d="M5 3h6v1h2v2h1v4h-2v2h-1v-1H9v-2H7v3H5v-1H3V6h2V3z"/><path fill="#ef4444" d="M5 5h2v2H5z"/><path fill="#3b82f6" d="M8 4h2v2H8z"/><path fill="#22c55e" d="M11 6h2v2h-2z"/><path fill="#eab308" d="M4 9h2v2H4z"/></svg>'
        },
        {
          key: 'local',
          name: '本地社区',
          icon: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#1e1f22" d="M8 1h5v1h1v6h-1v2h-1v2h-2v1H6v-1H5v2H3v-2h1v-1H3V7h1V5h2V3h2V1z"/><path fill="#22c55e" d="M8 2h5v5h-1v2h-1v2H6v-1H4V7h2V5h2V2z"/><path fill="#4ade80" d="M9 3h3v4H9zm-3 4h3v3H6z"/><path fill="#38bdf8" d="M10 3h2v2h-2z"/><path fill="#15803d" d="M7 10h2v1H7z"/></svg>'
        }
      ];
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-set-top">
            <button type="button" class="dc-icon-btn" id="dcSrvCreateClose" aria-label="关闭">×</button>
            <span></span><span></span>
          </div>
          <div class="dc-srv-create-body">
            <h2>创建您的服务器</h2>
            <p>您的服务器是您和好友聚首的地方。创建您自己的服务器，开始畅聊吧。</p>
            <button type="button" class="dc-tpl-row" id="dcCreateCustomBtn">
              <span class="dc-px-ic">${pxCustom}</span>
              <strong>亲自创建</strong>
              <span>›</span>
            </button>
            <div class="dc-tpl-kicker">从模板开始</div>
            <div class="dc-set-card">
              ${tplList.map((t) => `
                <button type="button" class="dc-set-row" data-dctpl="${t.key}">
                  <span style="display:flex;align-items:center;gap:12px;">
                    <span class="dc-px-ic">${t.icon}</span>
                    <span class="dc-set-lbl">${t.name}</span>
                  </span>
                  <span class="dc-set-sub">›</span>
                </button>
              `).join('')}
            </div>
            <div class="dc-srv-join-foot">
              <div>已经有了邀请？</div>
              <button type="button" class="dc-srv-join-btn" id="dcJoinSrvBtn">加入服务器</button>
            </div>
          </div>
        </div>
      `;
      $('#dcSrvCreateClose').onclick = () => { ds.subPage = ''; renderDiscordSubView(); };
      if ($('#dcJoinSrvBtn')) {
        $('#dcJoinSrvBtn').onclick = () => {
          openModal(`
            <h3>加入现有的服务器</h3>
            <div class="field"><label>邀请链接或服务器名称</label><input id="dcJoinCodeInp" placeholder="https://discord.gg/..."></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn accent" id="dcJoinConfirmBtn">通过邀请链接加入</button>
            </div>
          `);
          $('#dcJoinConfirmBtn').onclick = () => {
            const raw = $('#dcJoinCodeInp').value.trim();
            if (!raw) return toast('请输入邀请链接');
            const clean = raw.replace(/^https?:\/\/discord\.gg\//i, '').trim() || '新服务器';
            const id = uid('dc_srv');
            A.state.discordServers.push({
              id,
              name: clean,
              abbr: clean.slice(0, 1),
              color: '',
              channels: [{ id: uid('dc_ch'), name: '综合交流', type: 'text', topic: '欢迎加入', messages: [] }]
            });
            ds.subPage = '';
            ds.mode = 'server';
            ds.serverId = id;
            A.saveState();
            closeModal();
            renderDiscordSubView();
          };
        };
      }
      const openNameSrv = (presetName = '') => {
        openModal(`
          <h3>服务器名称</h3>
          <div class="field"><label>服务器名称</label><input id="dcNewSrvName" value="${escapeAttr(presetName)}" placeholder="例如：周末茶话会"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn accent" id="dcSaveSrvBtn">创建服务器</button>
          </div>
        `);
        $('#dcSaveSrvBtn').onclick = () => {
          const name = $('#dcNewSrvName').value.trim();
          if (!name) return toast('请输入服务器名称');
          const id = uid('dc_srv');
          A.state.discordServers.push({
            id,
            name,
            abbr: name.slice(0, 1),
            color: '',
            channels: [
              { id: uid('dc_ch'), name: '综合交流', type: 'text', topic: '欢迎加入新服务器', messages: [] },
              { id: uid('dc_ch'), name: '日常闲聊', type: 'text', topic: '随便聊聊', messages: [] }
            ]
          });
          ds.subPage = '';
          ds.mode = 'server';
          ds.serverId = id;
          A.saveState();
          closeModal();
          renderDiscordSubView();
        };
      };
      $('#dcCreateCustomBtn').onclick = () => openNameSrv('');
      $$('[data-dctpl]', svBody).forEach((b) => {
        b.onclick = () => {
          const found = tplList.find((t) => t.key === b.dataset.dctpl);
          openNameSrv(found?.name || '');
        };
      });
      return;
    }

    if (ds.subPage === 'chat_search') {
      const isDm = !!ds.dmPeerId;
      const peer = isDm ? chars.find((c) => c.id === ds.dmPeerId) : null;
      const srv = isDm ? null : getCurServer();
      const chObj = isDm ? null : (srv?.channels || []).find((c) => c.id === ds.channelId);
      const list = isDm ? (A.state.discordDms[peer?.id] || []) : (chObj?.messages || []);
      const q = ds.chatSearchQuery.trim().toLowerCase();
      const hits = list.filter((m) => {
        if (ds.chatSearchTab === 'media') return !!m.image;
        if (ds.chatSearchTab === 'links') return /https?:\/\//i.test(m.text || '');
        return !q || `${m.senderName || ''} ${m.text || ''}`.toLowerCase().includes(q);
      });
      svBody.innerHTML = `
        <div class="dc-shell dc-settings-page">
          <div class="dc-search-top">
            <button type="button" class="dc-icon-btn" id="dcSearchBackBtn" aria-label="返回"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
            <div class="dc-search-box">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
              <input id="dcChatSearchInp" type="text" value="${escapeAttr(ds.chatSearchQuery)}" placeholder="${isDm ? '在私信中搜索' : `在 ${escapeAttr(srv?.name || '')} 中搜索`}" />
            </div>
          </div>
          <div class="dc-prof-tabs">
            ${[['recent', '最近'], ['people', '人物'], ['media', '媒体'], ['links', '链接']].map(([k, l]) => `
              <button type="button" class="dc-prof-tab ${ds.chatSearchTab === k ? 'active' : ''}" data-dcsrtab="${k}">${l}</button>
            `).join('')}
          </div>
          <div class="dc-set-scroll" style="padding-top:10px;">
            ${hits.length ? hits.slice().reverse().map((m) => `
              <div class="dc-search-hit">
                <div class="dc-msg-meta"><strong>${escapeHtml(m.senderName || '')}</strong><span>${escapeHtml(m.time || '')}</span></div>
                <div class="dc-msg-text">${escapeHtml(m.text || (m.image ? '[图片]' : ''))}</div>
              </div>
            `).join('') : '<div class="empty">暂无匹配消息</div>'}
          </div>
        </div>
      `;
      $('#dcSearchBackBtn').onclick = () => { ds.subPage = ''; renderDiscordSubView(); };
      $('#dcChatSearchInp').oninput = (e) => { ds.chatSearchQuery = e.target.value; renderDiscordSubView(); const inp = $('#dcChatSearchInp'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
      $$('[data-dcsrtab]', svBody).forEach((b) => { b.onclick = () => { ds.chatSearchTab = b.dataset.dcsrtab; renderDiscordSubView(); }; });
      return;
    }

    if (ds.inChat && (ds.dmPeerId || ds.channelId)) {
      const isDm = !!ds.dmPeerId;
      const peer = isDm ? chars.find((c) => c.id === ds.dmPeerId) : null;
      const srv = isDm ? null : getCurServer();
      const chObj = isDm ? null : (srv?.channels || []).find((c) => c.id === ds.channelId);

      if ((isDm && !peer) || (!isDm && (!srv || !chObj))) {
        ds.inChat = false;
        ds.dmPeerId = '';
        ds.channelId = '';
        return renderDiscordSubView();
      }

      if (isDm && !Array.isArray(A.state.discordDms[peer.id])) A.state.discordDms[peer.id] = [];
      if (!isDm && !Array.isArray(chObj.messages)) chObj.messages = [];
      if (!isDm && chObj.type !== 'forum') {
        if (chObj.lastReadCount !== chObj.messages.length) {
          chObj.lastReadCount = chObj.messages.length;
          A.saveState();
        }
      }
      const isForum = !isDm && chObj.type === 'forum';
      if (isForum && !Array.isArray(chObj.posts)) {
        chObj.posts = [{
          id: uid('dcp'),
          title: '今天天气很好，来分享一张随手拍吧',
          authorId: chars[0]?.id || u.id,
          authorName: chars[0]?.name || u.name || '成员',
          isUser: !chars[0],
          tag: '日常',
          time: '刚刚',
          body: '欢迎在论坛帖子里发长图文或接龙聊天。',
          replies: []
        }];
      }
      const activePost = isForum && ds.forumPostId ? (chObj.posts || []).find((p) => p.id === ds.forumPostId) : null;
      const list = isDm
        ? A.state.discordDms[peer.id]
        : (isForum ? (activePost ? activePost.replies : []) : chObj.messages);

      if (isForum && !activePost) {
        svBody.innerHTML = `
          <div class="dc-shell dc-chat-wrap">
            <header class="dc-chat-top">
              <button type="button" class="dc-icon-btn" id="dcChatBackBtn" aria-label="返回">
                <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <div class="dc-chat-head-info">
                <div class="dc-chat-head-title">${escapeHtml(chObj.name)}</div>
                <div class="dc-chat-head-sub">${escapeHtml(srv.name)} · 帖子专区</div>
              </div>
              <button type="button" class="dc-icon-btn" id="dcOpenSearchBtn" aria-label="搜索">
                <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
              </button>
              <button type="button" class="dc-ai-pill-btn" id="dcNewPostBtn">+ 发帖</button>
            </header>
            <div class="dc-forum-list">
              ${(chObj.posts || []).map((p) => {
                const pStyle = getSenderStyle(!!p.isUser, p.authorId);
                return `
                  <button type="button" class="dc-forum-card" data-dcpost="${escapeAttr(p.id)}">
                    <div class="dc-fc-top">
                      <span class="dc-fc-tag">${escapeHtml(p.tag || '日常')}</span>
                      <span class="dc-fc-author" style="color:${escapeAttr(pStyle.color)};">${escapeHtml(p.authorName || '')}</span>
                      <span class="dc-fc-time">${escapeHtml(p.time || '')}</span>
                    </div>
                    <div class="dc-fc-title">${escapeHtml(p.title)}</div>
                    <div class="dc-fc-body">${escapeHtml(p.body || '')}</div>
                    <div class="dc-fc-foot">
                      <span>💬 ${(p.replies || []).length} 条回复</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
        $('#dcChatBackBtn').onclick = () => { ds.inChat = false; ds.forumPostId = ''; renderDiscordSubView(); };
        if ($('#dcOpenSearchBtn')) $('#dcOpenSearchBtn').onclick = () => { ds.subPage = 'chat_search'; renderDiscordSubView(); };
        $$('[data-dcpost]', svBody).forEach((b) => {
          b.onclick = () => { ds.forumPostId = b.dataset.dcpost; renderDiscordSubView(); };
        });
        $('#dcNewPostBtn').onclick = () => {
          openModal(`
            <h3>发布新帖子</h3>
            <div class="field"><label>标题</label><input id="dcPostTitleInp" placeholder="写个吸引人的标题…"></div>
            <div class="field"><label>标签</label><input id="dcPostTagInp" maxlength="6" value="日常" placeholder="例如：闲聊 / 打卡"></div>
            <div class="field"><label>正文</label><textarea id="dcPostBodyInp" rows="4" placeholder="分享此刻的想法…"></textarea></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn accent" id="dcPostSaveBtn">发布</button>
            </div>
          `);
          $('#dcPostSaveBtn').onclick = () => {
            const title = $('#dcPostTitleInp').value.trim();
            if (!title) return toast('请输入标题');
            chObj.posts.unshift({
              id: uid('dcp'),
              title,
              tag: $('#dcPostTagInp').value.trim() || '日常',
              body: $('#dcPostBodyInp').value.trim(),
              authorId: u.id,
              authorName: u.name || '我',
              isUser: true,
              time: '刚刚',
              replies: []
            });
            A.saveState();
            closeModal();
            renderDiscordSubView();
          };
        };
        return;
      }

      const chHeadPrefix = isDm ? `@ ${escapeHtml(peer.name)}` : (activePost ? escapeHtml(activePost.title) : `# ${escapeHtml(chObj.name)}`);

      svBody.innerHTML = `
        <div class="dc-shell dc-chat-wrap">
          <header class="dc-chat-top">
            <button type="button" class="dc-icon-btn" id="dcChatBackBtn" aria-label="返回">
              <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <div class="dc-chat-head-info">
              <div class="dc-chat-head-title">${chHeadPrefix}</div>
              <div class="dc-chat-head-sub">${isDm ? escapeHtml(peer.moodState || '在线') : escapeHtml(`${srv.name}${chObj.topic ? ` · ${chObj.topic}` : ''}`)}</div>
            </div>
            <button type="button" class="dc-icon-btn" id="dcOpenSearchBtn" aria-label="搜索">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
            </button>
          </header>

          <div class="dc-msg-stream" id="dcMsgStream">
            ${activePost ? `
              <div class="dc-post-op-card">
                <div class="dc-fc-top"><span class="dc-fc-tag">${escapeHtml(activePost.tag || '日常')}</span><span>${escapeHtml(activePost.time || '')}</span></div>
                <div class="dc-fc-title">${escapeHtml(activePost.title)}</div>
                <div class="dc-msg-text">${escapeHtml(activePost.body || '')}</div>
              </div>
            ` : `
              <div class="dc-welcome-banner">
                <div class="dc-wb-ico">${isDm ? A.avatarHtml(peer) : '#'}</div>
                <div class="dc-wb-title">${isDm ? escapeHtml(peer.name) : `欢迎来到 #${escapeHtml(chObj.name)}`}</div>
                <div class="dc-wb-sub">${isDm ? `这是你与 ${escapeHtml(peer.name)} 私信记录的起点。` : escapeHtml(chObj.topic || `这里是 ${srv.name} 的文字频道。`)}</div>
              </div>
            `}
            ${list.length ? '<div class="dc-new-msg-line"><span>新消息</span></div>' : ''}
            ${list.map((m, i) => {
              const prev = list[i - 1];
              const sameSender = !m.replyTo && prev && prev.senderId === m.senderId && prev.time === m.time;
              const senderChar = m.isUser ? null : chars.find((c) => c.id === m.senderId);
              const av = m.isUser ? A.avatarHtml(u) : (senderChar ? A.avatarHtml(senderChar) : escapeHtml((m.senderName || 'C').slice(0, 1)));
              const sStyle = getSenderStyle(m.isUser, m.senderId);
              const reacts = Array.isArray(m.reactions) ? m.reactions : [];
              const isFreshGift = !!m.gift && i === list.length - 1 && Number(m.ts) >= Date.now() - 2500;
              return `
                <div class="dc-msg-block ${sameSender ? 'is-compact' : ''}" data-dcmsg="${escapeAttr(m.id)}">
                  ${m.replyTo ? `
                    <div class="dc-reply-ref">
                      <span class="dc-reply-spine"></span>
                      <span class="dc-reply-who">@${escapeHtml(m.replyTo.senderName || '')}</span>
                      <span class="dc-reply-snip">${escapeHtml(m.replyTo.text || '')}</span>
                    </div>
                  ` : ''}
                  <div class="dc-msg-row">
                    ${sameSender ? '<div class="dc-msg-gutter"></div>' : `<div class="dc-msg-av">${av}</div>`}
                    <div class="dc-msg-main">
                      ${sameSender ? '' : `
                        <div class="dc-msg-meta">
                          <strong style="color:${escapeAttr(sStyle.color)};">${escapeHtml(m.senderName || (m.isUser ? (u.name || '我') : '成员'))}</strong>
                          ${renderGuildTag(sStyle, `data-dcstyle="${m.isUser ? 'me' : escapeAttr(m.senderId)}" data-dcname="${escapeAttr(m.senderName || '')}"`)}
                          ${!m.isUser ? '<span class="dc-bot-tag">APP</span>' : ''}
                          <span>${escapeHtml(m.time || '')}</span>
                        </div>
                      `}
                      ${m.image ? `<img class="dc-msg-img" src="${escapeAttr(m.image)}" alt="">` : ''}
                      ${m.sticker ? `<img class="dc-msg-sticker" src="${escapeAttr(m.sticker)}" alt="${escapeAttr(m.stickerName || '表情包')}">` : ''}
                      ${m.gift ? `
                        <div class="dc-gift-card ${isFreshGift ? 'is-fresh-gift' : ''}">
                          <div class="dc-gift-ico" style="background:${escapeAttr(m.gift.color || 'var(--accent)')}18;color:${escapeAttr(m.gift.color || 'var(--accent)')};">
                            <svg viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><path d="M2 12h20v-4H2z"/><path d="M4.8 8V4.8C4.8 3.8 5.6 3 6.6 3h3.4c.5 0 1 .2 1.4.6L12 5l.6-.4c.4-.4.9-.6 1.4-.6h3.4c1 0 1.8.8 1.8 1.8V8"/><path d="M12 5v17"/></svg>
                          </div>
                          <div class="dc-gift-info">
                            <strong>送出礼物 · ${escapeHtml(m.gift.name)}</strong>
                            <span>${escapeHtml(m.gift.desc || '')}</span>
                          </div>
                        </div>
                      ` : ''}
                      ${m.text ? `<div class="dc-msg-text">${escapeHtml(m.text)}</div>` : ''}
                      ${reacts.length ? `
                        <div class="dc-react-row">
                          ${reacts.map((r) => `<button type="button" class="dc-react-pill ${r.me ? 'on' : ''}" data-dcreact="${escapeAttr(m.id)}:${escapeAttr(r.key)}">${escapeHtml(r.key)} <b>${r.count}</b></button>`).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="dc-composer">
            <input type="file" id="dcImgFileInp" accept="image/*" hidden>
            ${ds.replyTo ? `
              <div class="dc-replying-bar">
                <span>正在回复 <b>@${escapeHtml(ds.replyTo.senderName)}</b></span>
                <button type="button" id="dcCancelReplyBtn">×</button>
              </div>
            ` : ''}
            <div class="dc-comp-bar">
              <button type="button" class="dc-comp-plus ${ds.pickerMode === 'apps' ? 'active' : ''}" id="dcToggleAppsBtn" aria-label="更多功能"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
              <button type="button" class="dc-comp-gift" id="dcGiftBtn" aria-label="礼物">
                <svg viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><path d="M2 12h20v-4H2z"/><path d="M4.8 8V4.8C4.8 3.8 5.6 3 6.6 3h3.4c.5 0 1 .2 1.4.6L12 5l.6-.4c.4-.4.9-.6 1.4-.6h3.4c1 0 1.8.8 1.8 1.8V8"/><path d="M12 5v17"/></svg>
              </button>
              <div class="dc-input-box">
                <input id="dcMsgInp" type="text" placeholder="${isDm ? `给 @${escapeAttr(peer.name)} 发消息` : (activePost ? `在「${escapeAttr(activePost.title)}」中回复…` : `给 #${escapeAttr(chObj.name)} 发消息`)}" />
                <button type="button" class="dc-comp-ic-btn ${ds.pickerMode === 'emoji' ? 'active' : ''}" id="dcToggleEmojiBtn" aria-label="表情">
                  <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.2 4.2 0 0 0 7 0"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/></svg>
                </button>
              </div>
              <button type="button" class="dc-send-btn" id="dcSendBtn" aria-label="发送">
                <svg viewBox="0 0 24 24"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>
              </button>
            </div>
            ${ds.pickerMode === 'emoji' ? (() => {
              const allStickers = Array.isArray(A.state.stickers) ? A.state.stickers : [];
              const packs = Array.isArray(A.state.stickerPacks) && A.state.stickerPacks.length
                ? A.state.stickerPacks
                : [{ id: 'stk_pack_default', name: '默认表情集' }];
              const defPid = packs[0]?.id || 'stk_pack_default';
              if (!ds.stickerPackId || (ds.stickerPackId !== 'all' && !packs.some((p) => p.id === ds.stickerPackId))) {
                ds.stickerPackId = 'all';
              }
              const shownStickers = ds.stickerPackId === 'all'
                ? allStickers
                : allStickers.filter((s) => (s.packId || defPid) === ds.stickerPackId);
              return `
                <div class="dc-tray">
                  <div class="dc-gift-tray-head">
                    <span>表情库 (${shownStickers.length})</span>
                    ${packs.length > 1 ? `
                      <select id="dcStickerPackSel" class="sticker-pack-select" aria-label="切换表情包集">
                        <option value="all" ${ds.stickerPackId === 'all' ? 'selected' : ''}>全部 (${allStickers.length})</option>
                        ${packs.map((p) => {
                          const cnt = allStickers.filter((s) => (s.packId || defPid) === p.id).length;
                          return `<option value="${escapeAttr(p.id)}" ${ds.stickerPackId === p.id ? 'selected' : ''}>${escapeHtml(p.name)} (${cnt})</option>`;
                        }).join('')}
                      </select>
                    ` : ''}
                  </div>
                  ${shownStickers.length ? `
                    <div class="dc-stk-tray-grid">
                      ${shownStickers.map((s) => `
                        <button type="button" class="dc-stk-pick" data-dcsendstk="${escapeAttr(s.id)}" title="${escapeAttr(s.desc || s.name || '')}">
                          ${s.image ? `<img src="${escapeAttr(s.image)}" alt="">` : `<span>${escapeHtml((s.desc || s.name || '✦').slice(0, 4))}</span>`}
                        </button>
                      `).join('')}
                    </div>
                  ` : '<div class="dc-tray-empty">当前表情集暂无表情，可先在表情库添加</div>'}
                </div>
              `;
            })() : ds.pickerMode === 'gift' ? `
              <div class="dc-tray">
                <div class="dc-gift-tray-head">
                  <span>我的礼物 (${A.state.discordOwnedGifts.length})</span>
                  <button type="button" class="dc-gift-shop-link" id="dcOpenShopFromChat">去商店购买 ›</button>
                </div>
                <div class="dc-gift-tray-grid">
                  ${(() => {
                    const ownedIds = A.state.discordOwnedGifts;
                    const uniqueOwned = dcGifts.filter((g) => ownedIds.includes(g.id));
                    if (!uniqueOwned.length) {
                      return '<div class="dc-tray-empty">还没有已购礼物，点击右上角去商店挑选</div>';
                    }
                    return uniqueOwned.map((g) => {
                      const cnt = ownedIds.filter((id) => id === g.id).length;
                      return `
                        <button type="button" class="dc-gift-pick" data-dcsendgift="${g.id}">
                          <span class="dc-gp-name">${escapeHtml(g.name)}</span>
                          <span class="dc-gp-cnt">×${cnt}</span>
                        </button>
                      `;
                    }).join('');
                  })()}
                </div>
              </div>
            ` : ds.pickerMode === 'apps' ? `
              <div class="dc-tray">
                <div class="dc-apps-tray-title">常用指令与工具</div>
                <div class="dc-apps-grid">
                  <button type="button" class="dc-app-cmd-btn" id="dcCmdImgBtn"><strong>发送图片</strong><span>从相册选择照片</span></button>
                  <button type="button" class="dc-app-cmd-btn" id="dcCmdAiBtn"><strong>召唤角色</strong><span>让成员发言互动</span></button>
                  <button type="button" class="dc-app-cmd-btn" id="dcCmdTopBtn"><strong>回顶</strong><span>回到频道最顶部</span></button>
                  <button type="button" class="dc-app-cmd-btn" id="dcCmdStyleBtn"><strong>昵称样式</strong><span>修改颜色与小标签</span></button>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      const streamEl = $('#dcMsgStream');
      if (streamEl) streamEl.scrollTop = streamEl.scrollHeight;

      $('#dcChatBackBtn').onclick = () => {
        if (activePost) { ds.forumPostId = ''; ds.replyTo = null; ds.pickerMode = ''; renderDiscordSubView(); return; }
        ds.inChat = false;
        ds.replyTo = null;
        ds.pickerMode = '';
        renderDiscordSubView();
      };
      if ($('#dcOpenSearchBtn')) {
        $('#dcOpenSearchBtn').onclick = () => { ds.subPage = 'chat_search'; renderDiscordSubView(); };
      }
      if ($('#dcCancelReplyBtn')) {
        $('#dcCancelReplyBtn').onclick = () => { ds.replyTo = null; renderDiscordSubView(); };
      }
      if ($('#dcMsgStream')) {
        $('#dcMsgStream').onclick = (e) => {
          if (ds.pickerMode && !e.target.closest('[data-dcmsg]')) {
            ds.pickerMode = '';
            renderDiscordSubView();
          }
        };
      }
      if ($('#dcToggleAppsBtn')) $('#dcToggleAppsBtn').onclick = () => { ds.pickerMode = ds.pickerMode === 'apps' ? '' : 'apps'; renderDiscordSubView(); };
      $('#dcGiftBtn').onclick = () => { ds.pickerMode = ds.pickerMode === 'gift' ? '' : 'gift'; renderDiscordSubView(); };
      $('#dcToggleEmojiBtn').onclick = () => { ds.pickerMode = ds.pickerMode === 'emoji' ? '' : 'emoji'; renderDiscordSubView(); };
      if ($('#dcStickerPackSel')) {
        $('#dcStickerPackSel').onchange = (e) => {
          ds.stickerPackId = e.target.value || 'all';
          renderDiscordSubView();
        };
      }
      $$('[data-dcsendstk]', svBody).forEach((b) => {
        b.onclick = () => {
          const stk = (A.state.stickers || []).find((x) => x.id === b.dataset.dcsendstk);
          if (!stk) return;
          list.push({
            id: uid('dcm'),
            isUser: true,
            senderId: u.id,
            senderName: u.name || '我',
            sticker: stk.image || '',
            stickerName: stk.desc || stk.name || '表情包',
            text: stk.image ? '' : `[表情：${stk.desc || stk.name || '✦'}]`,
            replyTo: ds.replyTo ? { ...ds.replyTo } : null,
            time: nowHM(),
            ts: Date.now()
          });
          ds.replyTo = null;
          ds.pickerMode = '';
          A.saveState();
          renderDiscordSubView();
        };
      });
      if ($('#dcOpenShopFromChat')) {
        $('#dcOpenShopFromChat').onclick = () => { ds.pickerMode = ''; ds.inChat = false; ds.subPage = 'dc_shop'; renderDiscordSubView(); };
      }
      $$('[data-dcsendgift]', svBody).forEach((b) => {
        b.onclick = () => {
          const gid = b.dataset.dcsendgift;
          const idx = A.state.discordOwnedGifts.indexOf(gid);
          const g = dcGifts.find((x) => x.id === gid);
          if (idx < 0 || !g) return;
          A.state.discordOwnedGifts.splice(idx, 1);
          list.push({
            id: uid('dcm'),
            isUser: true,
            senderId: u.id,
            senderName: u.name || '我',
            gift: { id: g.id, name: g.name, desc: g.desc, color: g.color },
            text: '',
            replyTo: ds.replyTo ? { ...ds.replyTo } : null,
            time: nowHM(),
            ts: Date.now()
          });
          ds.replyTo = null;
          ds.pickerMode = '';
          A.saveState();
          renderDiscordSubView();
        };
      });
      if ($('#dcCmdImgBtn')) $('#dcCmdImgBtn').onclick = () => $('#dcImgFileInp').click();
      if ($('#dcCmdAiBtn')) $('#dcCmdAiBtn').onclick = () => { ds.pickerMode = ''; triggerAiReply(''); };
      if ($('#dcCmdTopBtn')) $('#dcCmdTopBtn').onclick = () => { ds.pickerMode = ''; renderDiscordSubView(); if ($('#dcMsgStream')) $('#dcMsgStream').scrollTop = 0; };
      if ($('#dcCmdStyleBtn')) $('#dcCmdStyleBtn').onclick = () => { ds.pickerMode = ''; openStylePage('me', u.name || '我', ''); };

      $('#dcImgFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const imgUrl = await A.readAndCompressImage(f, 900, 0.82);
        list.push({
          id: uid('dcm'),
          isUser: true,
          senderId: u.id,
          senderName: u.name || '我',
          image: imgUrl,
          text: '',
          replyTo: ds.replyTo ? { ...ds.replyTo } : null,
          time: nowHM()
        });
        ds.replyTo = null;
        ds.pickerMode = '';
        A.saveState();
        renderDiscordSubView();
      };

      const triggerAiReply = async (userText = '') => {
        const targetChar = peer || A.getActiveChar() || chars[0];
        if (!targetChar) return toast('请先创建角色');
        if (isCharBusyNow(targetChar, 0)) {
          return toast(`${targetChar.name} 正在忙，暂未看消息`);
        }
        if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API');
        const ctrl = A.toggleAiTask('discord_ai');
        if (!ctrl) return;
        toast(`${targetChar.name} 正在输入…`);
        try {
          const recent = list.slice(-8).map((x) => `${x.senderName}: ${x.text}`).join('\n');
          const sceneTip = isDm
            ? `你正在 Discord 私信里和 ${u.name || '对方'} 聊天。请自然回复 1~2 条简短消息（每条 8~45 字，换行分隔）。`
            : `你正在 Discord 服务器「${srv.name}」的 #${chObj.name} 频道和大家聊天。请结合最近消息自然接话 1~2 条（每条 8~45 字，换行分隔）。`;
          const sys = A.buildCharSystemPrompt(targetChar, sceneTip, recent, targetChar.id, { skipChatProtocol: true });
          const prompt = userText
            ? `聊天记录：\n${recent}\n对方刚发了：「${userText}」，请接着聊。`
            : `聊天记录：\n${recent || '（频道刚安静下来）'}\n请主动发一句新消息。`;
          const res = await A.callAI(sys, [{ role: 'user', content: prompt }], 220, { signal: ctrl.signal, pxAnim: false });
          if (res.aborted) return;
          if (res.ok && res.text) {
            const lines = res.text.split(/\n+/).map((x) => x.trim()).filter(Boolean).slice(0, 3);
            (lines.length ? lines : [res.text.trim()]).forEach((line) => {
              list.push({
                id: uid('dcm'),
                isUser: false,
                senderId: targetChar.id,
                senderName: targetChar.name,
                text: line,
                time: nowHM(),
                ts: Date.now()
              });
            });
            if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
              A.maybeAutoSyncCrossPlatformSummary(targetChar).catch(() => {});
            }
            A.saveState();
            if (A.currentSubView === 'discord' && ds.inChat) renderDiscordSubView();
          } else {
            toast(res.error || '生成回复失败');
          }
        } finally {
          A.clearAiTask('discord_ai', ctrl);
        }
      };

      const sendMsg = async () => {
        if (A.isAiTaskRunning('discord_ai')) {
          A.toggleAiTask('discord_ai');
          return;
        }
        const inp = $('#dcMsgInp');
        const txt = inp?.value.trim();
        if (!txt) return;
        inp.value = '';
        list.push({
          id: uid('dcm'),
          isUser: true,
          senderId: u.id,
          senderName: u.name || '我',
          text: txt,
          replyTo: ds.replyTo ? { ...ds.replyTo } : null,
          time: nowHM()
        });
        ds.replyTo = null;
        A.saveState();
        renderDiscordSubView();
        if (A.state.api?.url && A.state.api?.key) {
          await triggerAiReply(txt);
        }
      };

      $('#dcSendBtn').onclick = sendMsg;
      $('#dcMsgInp').onkeydown = (e) => { if (e.key === 'Enter') sendMsg(); };
      $$('[data-dcstyle]', svBody).forEach((el) => {
        el.onclick = (e) => {
          e.stopPropagation();
          openStylePage(el.dataset.dcstyle, el.dataset.dcname || '成员', '');
        };
      });
      $$('[data-dcreact]', svBody).forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const [mid, key] = btn.dataset.dcreact.split(':');
          const msg = list.find((m) => m.id === mid);
          if (!msg) return;
          if (!Array.isArray(msg.reactions)) msg.reactions = [];
          const r = msg.reactions.find((x) => x.key === key);
          if (r) {
            r.me = !r.me;
            r.count += r.me ? 1 : -1;
            if (r.count <= 0) msg.reactions = msg.reactions.filter((x) => x.key !== key);
          }
          A.saveState();
          renderDiscordSubView();
        };
      });
      const openMsgActionSheet = (el) => {
        const mid = el.dataset.dcmsg;
        const msg = list.find((m) => m.id === mid);
        if (!msg) return;
        const reactChoices = ['👍', '❤️', '✨', '😊', '✅'];
        openModal(`
          <div class="dc-act-sheet">
            <div class="dc-act-grab"></div>
            <div class="dc-act-header">双击消息以 ❤️ 快速反应</div>
            <div class="dc-act-reacts">
              ${reactChoices.map((k) => `<button type="button" class="dc-act-react-btn" data-addreact="${k}">${k}</button>`).join('')}
            </div>
            <div class="dc-act-group">
              <button type="button" class="dc-act-item" id="dcActReplyBtn">
                <svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"/></svg>
                <span>回复</span>
              </button>
              <button type="button" class="dc-act-item" id="dcActForwardBtn">
                <svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5v0A5.5 5.5 0 0 0 9.5 20H13"/></svg>
                <span>转发</span>
              </button>
            </div>
            <div class="dc-act-group">
              <button type="button" class="dc-act-item" id="dcActMarkBtn">
                <svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4V4z"/></svg>
                <span>${msg.pinned ? '取消标记' : '标记消息'}</span>
              </button>
              <button type="button" class="dc-act-item" id="dcActCopyBtn">
                <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <span>拷贝文本</span>
              </button>
              <button type="button" class="dc-act-item" id="dcActStyleBtn">
                <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                <span>设置昵称样式</span>
                <b>›</b>
              </button>
              <button type="button" class="dc-act-item" id="dcActCopyLinkBtn">
                <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                <span>复制消息链接</span>
              </button>
            </div>
            <div class="dc-act-group">
              <button type="button" class="dc-act-item is-danger" id="dcActDelBtn">
                <svg viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/></svg>
                <span>删除消息</span>
              </button>
            </div>
          </div>
        `, false, 'bottom');
        if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
        const mb = $('#ovoModalBody');
        $$('[data-addreact]', mb).forEach((b) => {
          b.onclick = () => {
            if (!Array.isArray(msg.reactions)) msg.reactions = [];
            const ex = msg.reactions.find((x) => x.key === b.dataset.addreact);
            if (ex) { if (!ex.me) { ex.me = true; ex.count += 1; } }
            else msg.reactions.push({ key: b.dataset.addreact, count: 1, me: true });
            A.saveState();
            closeModal();
            renderDiscordSubView();
          };
        });
        $('#dcActReplyBtn').onclick = () => {
          ds.replyTo = { id: msg.id, senderName: msg.senderName || '成员', text: (msg.text || '[图片]').slice(0, 40) };
          closeModal();
          renderDiscordSubView();
        };
        $('#dcActForwardBtn').onclick = () => {
          closeModal();
          toast('已准备转发消息');
        };
        $('#dcActMarkBtn').onclick = () => {
          msg.pinned = !msg.pinned;
          A.saveState();
          closeModal();
          toast(msg.pinned ? '已标记消息' : '已取消标记');
        };
        $('#dcActCopyBtn').onclick = () => {
          navigator.clipboard?.writeText(msg.text || '').catch(() => {});
          closeModal();
          toast('已拷贝');
        };
        $('#dcActStyleBtn').onclick = () => {
          closeModal();
          openStylePage(msg.isUser ? 'me' : msg.senderId, msg.senderName || '成员', '');
        };
        $('#dcActCopyLinkBtn').onclick = () => {
          navigator.clipboard?.writeText(`https://discord.com/channels/${srv?.id || 'dm'}/${msg.id}`).catch(() => {});
          closeModal();
          toast('已复制消息链接');
        };
        $('#dcActDelBtn').onclick = () => {
          const idxDel = list.findIndex((m) => m.id === mid);
          if (idxDel >= 0) list.splice(idxDel, 1);
          A.saveState();
          closeModal();
          renderDiscordSubView();
        };
      };

      $$('[data-dcmsg]', svBody).forEach((el) => {
        let lpTimer = null;
        let lpFired = false;
        el.onpointerdown = () => {
          lpFired = false;
          lpTimer = setTimeout(() => {
            lpFired = true;
            openMsgActionSheet(el);
          }, 420);
        };
        el.onpointerup = () => clearTimeout(lpTimer);
        el.onpointercancel = () => clearTimeout(lpTimer);
        el.onpointermove = () => clearTimeout(lpTimer);
        el.ondblclick = () => {
          const mid = el.dataset.dcmsg;
          const msg = list.find((m) => m.id === mid);
          if (!msg) return;
          if (!Array.isArray(msg.reactions)) msg.reactions = [];
          const ex = msg.reactions.find((x) => x.key === '❤️');
          if (ex) { if (!ex.me) { ex.me = true; ex.count += 1; } }
          else msg.reactions.push({ key: '❤️', count: 1, me: true });
          A.saveState();
          renderDiscordSubView();
        };
        el.oncontextmenu = (e) => { e.preventDefault(); openMsgActionSheet(el); };
        el.onclick = () => {
          if (lpFired) return;
          openMsgActionSheet(el);
        };
      });
      return;
    }

    const curSrv = getCurServer();
    const filteredChars = ds.query.trim()
      ? chars.filter((c) => `${c.name} ${c.moodState || ''}`.toLowerCase().includes(ds.query.trim().toLowerCase()))
      : chars;

    svBody.innerHTML = `
      <div class="dc-shell">
        <div class="dc-split-view">
          <aside class="dc-rail">
            <input type="file" id="dcSrvIconInp" accept="image/*" hidden>
            <button type="button" class="dc-rail-dm ${ds.mode === 'dm' ? 'active' : ''}" id="dcToDmBtn" title="消息">
              <svg viewBox="0 0 24 24"><path d="M4 11.5c0-3.6 3.5-6.5 8-6.5s8 2.9 8 6.5-3.5 6.5-8 6.5c-1.1 0-2.2-.2-3.1-.5L5 19l1-2.8C4.8 15 4 13.3 4 11.5z"/></svg>
            </button>
            <div class="dc-rail-sep"></div>
            ${servers.map((s) => `
              <button type="button" class="dc-rail-srv ${ds.mode === 'server' && curSrv?.id === s.id ? 'active' : ''} ${s.icon ? 'has-img' : ''}" data-dcsrv="${escapeAttr(s.id)}">
                ${s.icon ? `<img src="${escapeAttr(s.icon)}" alt="">` : `<span>${escapeHtml(s.abbr || (s.name || 'S').slice(0, 1))}</span>`}
              </button>
            `).join('')}
            <button type="button" class="dc-rail-add" id="dcAddSrvBtn" title="新建服务器"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
          </aside>

          <section class="dc-main-pane">
            ${ds.mode === 'dm' ? `
              <div class="dc-pane-top">
                <button type="button" class="dc-back-desk-btn" id="dcExitBtn" aria-label="返回桌面">
                  <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
                <strong>消息</strong>
              </div>
              <div class="dc-dm-actions">
                <button type="button" class="dc-circle-act" id="dcSearchBtn" aria-label="搜索">
                  <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
                </button>
                <button type="button" class="dc-add-friend-pill" id="dcAddFriendBtn">
                  <svg viewBox="0 0 24 24"><circle cx="9.5" cy="8.5" r="3.2"/><path d="M3.5 19a6 6 0 0 1 12 0"/><path d="M18 8v5M15.5 10.5h5"/></svg>
                  <span>添加好友</span>
                </button>
                <button type="button" class="dc-blurple-plus" id="dcQuickAddSrvBtn" aria-label="新建"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
              </div>
              ${ds.showSearch ? `
                <div class="dc-dm-search">
                  <input id="dcDmSearchInp" type="text" value="${escapeAttr(ds.query)}" placeholder="搜索好友或消息…" />
                </div>
              ` : ''}
              <div class="dc-quick-strip">
                ${filteredChars.map((c) => `
                  <button type="button" class="dc-quick-tile" data-dcdm="${escapeAttr(c.id)}">
                    <div class="dc-mem-av lg">${A.avatarHtml(c)}<i style="background:#23a55a;"></i></div>
                  </button>
                `).join('')}
              </div>
              <div class="dc-pane-scroll">
                ${filteredChars.length ? filteredChars.map((c, idxC) => {
                  const msgs = A.state.discordDms[c.id] || [];
                  const last = msgs[msgs.length - 1];
                  return `
                    <button type="button" class="dc-dm-row ${idxC === 0 ? 'is-highlight' : ''}" data-dcdm="${escapeAttr(c.id)}">
                      <div class="dc-mem-av lg">${A.avatarHtml(c)}<i style="background:#23a55a;"></i></div>
                      <div class="dc-dm-main">
                        <div class="dc-dm-top">
                          <strong>${escapeHtml(c.name)}</strong>
                          <span>${escapeHtml(last?.time || '今天')}</span>
                        </div>
                        <div class="dc-dm-sub">${escapeHtml(last ? `${last.senderName}: ${last.text}` : (c.moodState || '在线中'))}</div>
                      </div>
                    </button>
                  `;
                }).join('') : '<div class="empty">暂无好友，点上方「添加好友」创建</div>'}
              </div>
            ` : `
              <div class="dc-srv-banner ${curSrv?.banner ? 'has-img' : ''}" id="dcSrvBannerBox" style="${curSrv?.banner ? `background-image:url('${escapeAttr(curSrv.banner)}');` : ''}">
                <input type="file" id="dcSrvBannerInp" accept="image/*" hidden>
                <button type="button" class="dc-srv-bare-top dc-srv-bare-back" id="dcExitBtn" aria-label="返回桌面">
                  <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
              </div>
              <div class="dc-srv-head-block">
                <div class="dc-srv-title-line" id="dcPickSrvIconRow" title="点击更换左侧服务器图标">
                  <strong>${escapeHtml(curSrv?.name || '服务器')}</strong>
                  <span class="dc-srv-badge-ic">
                    <svg viewBox="0 0 24 24"><path d="M12 3l2.2 1.8 2.8-.2.8 2.7 2.4 1.5-.8 2.7.8 2.7-2.4 1.5-.8 2.7-2.8-.2L12 21l-2.2-1.8-2.8.2-.8-2.7-2.4-1.5.8-2.7-.8-2.7 2.4-1.5.8-2.7 2.8.2z" fill="currentColor" stroke="none"/><path d="M8.5 12.2l2.3 2.3 4.7-4.8" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </span>
                  <span class="dc-srv-chev">›</span>
                </div>
                <div class="dc-srv-meta-line">
                  <span>${chars.length + 1} 位成员</span>
                  <b>·</b>
                  <span>社区</span>
                </div>
                <div class="dc-srv-tools-row">
                  <button type="button" class="dc-srv-search-pill" id="dcSrvSearchBtn">
                    <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
                    <span>搜索</span>
                  </button>
                  <button type="button" class="dc-srv-cal-btn" id="dcSrvBannerPickBtn" title="更换服务器封面">
                    <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>
                    <i class="dc-cal-dot"></i>
                  </button>
                </div>
                <button type="button" class="dc-boost-bar" id="dcBoostInfoBtn">
                  <span class="dc-boost-left">助力目标</span>
                  <span class="dc-boost-right">${Math.max(2, servers.length * 6)} 个助力 ›</span>
                </button>
              </div>
              <div class="dc-pane-scroll dc-srv-scroll">
                <button type="button" class="dc-srv-util-row" id="dcSrvGuideBtn">
                  <svg viewBox="0 0 24 24"><path d="M12 3v18"/><path d="M5 7h12l2 2.5L17 12H5z"/><path d="M8 21h8"/></svg>
                  <span>服务器指南</span>
                </button>
                <button type="button" class="dc-srv-util-row" id="dcSrvRolesBtn">
                  <svg viewBox="0 0 24 24"><path d="M4 6h12M4 11h10M4 16h6"/><circle cx="16.5" cy="15.5" r="3"/><path d="M19 18l2 2"/></svg>
                  <span>频道和身份组</span>
                </button>
                <div class="dc-srv-divider"></div>
                ${(() => {
                  const chanList = curSrv?.channels || [];
                  const groups = [];
                  chanList.forEach((c) => {
                    const catName = c.cat || '文字频道';
                    let g = groups.find((x) => x.cat === catName);
                    if (!g) { g = { cat: catName, items: [] }; groups.push(g); }
                    g.items.push(c);
                  });
                  const chIcon = (type) => {
                    if (type === 'announce') return '<svg viewBox="0 0 24 24"><path d="M4 10.5l11-4.5v12l-11-4.5v-3z" fill="currentColor" stroke="none"/><path d="M7.5 14l1.5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M17.5 9.5a3.5 3.5 0 0 1 0 5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
                    if (type === 'forum') return '<svg viewBox="0 0 24 24"><path d="M4 11.5c0-3.3 3.2-6 7.2-6s7.2 2.7 7.2 6-3.2 6-7.2 6c-1 0-2-.2-2.8-.5L4.8 18.5l.8-2.4c-1-1-1.6-2.4-1.6-4.6z"/><path d="M18.5 10c1.4.8 2.5 2.1 2.5 3.8 0 1.1-.4 2.1-1.2 2.9l.5 1.8-2.4-.9"/></svg>';
                    return '<span>#</span>';
                  };
                  return groups.map((g) => `
                    <div class="dc-cat-label">${escapeHtml(g.cat)} ⌄</div>
                    ${g.items.map((c) => {
                      const msgList = c.messages || [];
                      const lastRead = Number(c.lastReadCount || 0);
                      const unreadCnt = msgList.slice(lastRead).filter((m) => !m.isUser).length;
                      const isHi = c.type === 'announce';
                      return `
                        <button type="button" class="dc-chan-row ${isHi ? 'is-active-row' : ''}" data-dcchan="${escapeAttr(c.id)}">
                          <span class="dc-hash">${chIcon(c.type)}</span>
                          <span class="dc-chan-name">${escapeHtml(c.name)}</span>
                          ${unreadCnt > 0 ? `<span class="dc-chan-badge">${unreadCnt}</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  `).join('');
                })()}
                <div class="dc-cat-label" style="margin-top:14px;">在线成员 — ${chars.length + 1}</div>
                <div class="dc-member-row" id="dcSelfMemberBtn">
                  <div class="dc-mem-av">${A.avatarHtml(u)}<i style="background:${stObj.color};"></i></div>
                  <span>${escapeHtml(u.name || '我')}</span>
                </div>
                ${chars.map((c) => `
                  <div class="dc-member-row" data-dcdm="${escapeAttr(c.id)}">
                    <div class="dc-mem-av">${A.avatarHtml(c)}<i style="background:#23a55a;"></i></div>
                    <span>${escapeHtml(c.name)}</span>
                    <small>${escapeHtml(c.moodState || '')}</small>
                  </div>
                `).join('')}
              </div>
            `}
          </section>
        </div>

        <div class="dc-float-me" id="dcOpenProfBar">
          <div class="dc-float-grab"></div>
          <div class="dc-float-row">
            <div class="dc-mem-av lg">${A.avatarHtml(u)}<i style="background:${stObj.color};"></i></div>
            <div class="dc-float-meta">
              <div class="dc-float-name">${escapeHtml(u.name || '我')} <span>⌄</span></div>
              <div class="dc-float-st">${escapeHtml(prof.thought || stObj.label)}</div>
            </div>
            <button type="button" class="dc-icon-btn" id="dcOpenSetBtn" aria-label="设置">
              <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    if ($('#dcExitBtn')) $('#dcExitBtn').onclick = () => A.closeSubView();
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    if ($('#dcToDmBtn')) $('#dcToDmBtn').onclick = () => { ds.mode = 'dm'; renderDiscordSubView(); };
    if ($('#dcSearchBtn')) $('#dcSearchBtn').onclick = () => { ds.showSearch = !ds.showSearch; if (!ds.showSearch) ds.query = ''; renderDiscordSubView(); };
    if ($('#dcDmSearchInp')) {
      $('#dcDmSearchInp').oninput = (e) => { ds.query = e.target.value; renderDiscordSubView(); const inp = $('#dcDmSearchInp'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
    }
    if ($('#dcOpenProfBar')) {
      $('#dcOpenProfBar').onclick = (e) => {
        if (e.target.closest('#dcOpenSetBtn')) return;
        ds.subPage = 'profile';
        renderDiscordSubView();
      };
    }
    if ($('#dcSelfMemberBtn')) $('#dcSelfMemberBtn').onclick = () => { ds.subPage = 'profile'; renderDiscordSubView(); };
    if ($('#dcOpenSetBtn')) $('#dcOpenSetBtn').onclick = (e) => { e.stopPropagation(); ds.subPage = 'settings'; renderDiscordSubView(); };
    if ($('#dcSrvSearchBtn')) $('#dcSrvSearchBtn').onclick = () => { ds.dmPeerId = ''; ds.channelId = curSrv?.channels?.[0]?.id || ''; ds.subPage = 'chat_search'; renderDiscordSubView(); };
    if ($('#dcSrvBannerPickBtn')) $('#dcSrvBannerPickBtn').onclick = () => $('#dcSrvBannerInp')?.click();
    if ($('#dcPickSrvIconRow')) $('#dcPickSrvIconRow').onclick = () => $('#dcSrvIconInp')?.click();
    if ($('#dcSrvIconInp') && curSrv) {
      $('#dcSrvIconInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        const cropped = await A.pickSquareAvatarImage(f, 360, 0.85);
        if (!cropped) return;
        curSrv.icon = cropped;
        A.saveState();
        renderDiscordSubView();
        toast('服务器图标已更新');
      };
    }
    if ($('#dcSrvBannerInp') && curSrv) {
      $('#dcSrvBannerInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        curSrv.banner = await A.readAndCompressImage(f, 900, 0.8);
        A.saveState();
        renderDiscordSubView();
        toast('服务器封面已更新');
      };
    }
    if ($('#dcBoostInfoBtn')) $('#dcBoostInfoBtn').onclick = () => toast('服务器助力已生效');
    if ($('#dcSrvGuideBtn')) $('#dcSrvGuideBtn').onclick = () => {
      const firstAnn = (curSrv?.channels || []).find((c) => c.type === 'announce') || curSrv?.channels?.[0];
      if (firstAnn) { ds.dmPeerId = ''; ds.channelId = firstAnn.id; ds.inChat = true; renderDiscordSubView(); }
    };
    if ($('#dcSrvRolesBtn')) $('#dcSrvRolesBtn').onclick = () => openStylePage('me', u.name || '我', '');
    if ($('#dcAddFriendBtn')) {
      $('#dcAddFriendBtn').onclick = () => toast('请在桌面「档案」中创建新联系人');
    }
    $$('[data-dcsrv]', svBody).forEach((b) => {
      let srvLp = null;
      let srvLpFired = false;
      b.onpointerdown = () => {
        srvLpFired = false;
        srvLp = setTimeout(() => {
          srvLpFired = true;
          ds.mode = 'server';
          ds.serverId = b.dataset.dcsrv;
          $('#dcSrvIconInp')?.click();
        }, 420);
      };
      b.onpointerup = () => clearTimeout(srvLp);
      b.onpointercancel = () => clearTimeout(srvLp);
      b.onpointermove = () => clearTimeout(srvLp);
      b.oncontextmenu = (e) => {
        e.preventDefault();
        ds.mode = 'server';
        ds.serverId = b.dataset.dcsrv;
        $('#dcSrvIconInp')?.click();
      };
      b.onclick = () => {
        if (srvLpFired) return;
        if (ds.mode === 'server' && ds.serverId === b.dataset.dcsrv) {
          $('#dcSrvIconInp')?.click();
          return;
        }
        ds.mode = 'server';
        ds.serverId = b.dataset.dcsrv;
        renderDiscordSubView();
      };
    });
    $$('[data-dcchan]', svBody).forEach((b) => {
      b.onclick = () => { ds.dmPeerId = ''; ds.channelId = b.dataset.dcchan; ds.inChat = true; renderDiscordSubView(); };
    });
    $$('[data-dcdm]', svBody).forEach((b) => {
      b.onclick = () => { ds.channelId = ''; ds.dmPeerId = b.dataset.dcdm; ds.inChat = true; renderDiscordSubView(); };
    });

    const openCreateServerModal = () => {
      ds.subPage = 'create_server';
      renderDiscordSubView();
    };
    if ($('#dcAddSrvBtn')) $('#dcAddSrvBtn').onclick = openCreateServerModal;
    if ($('#dcQuickAddSrvBtn')) $('#dcQuickAddSrvBtn').onclick = openCreateServerModal;
  }

  function renderOfflineSubView(opts = {}) {
    const targetCharId = opts?.charId || A.currentSubOpts?.charId || '';
    const ch = (targetCharId ? A.getEntityById(targetCharId) : null) || A.getActiveChar();
    const u = A.getCurrentUser();
    const list = A.state.offlineScenes || [];
    const svBody = $('#svBody');
    const svFooter = $('#svFooter');
    const svTitleAv = $('#svTitleAv');

    const belongsToChar = (s, cid) => {
      if (!s || !cid) return false;
      if (s.charId === cid) return true;
      if (Array.isArray(s.participantIds) && s.participantIds.includes(cid)) return true;
      if (Array.isArray(s.guestIds) && s.guestIds.includes(cid)) return true;
      return !s.charId && !targetCharId;
    };

    if (svTitleAv) {
      svTitleAv.hidden = false;
      svTitleAv.innerHTML = ch ? A.avatarHtml(ch) : A.avatarHtml(u);
    }
    $('#svTitleMain').textContent = ch ? `${ch.name} · 线下` : '线下模式';
    $('#svTitleSub').textContent = 'OFFLINE SCENE';
    $('#svRightActions').innerHTML = `
      <button type="button" class="bare-icon-act" id="offHistBtn" title="线下历史回顾" aria-label="线下历史回顾">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><polyline points="12 7.5 12 12 15 13.8"/></svg>
      </button>
      <button type="button" class="bare-icon-act" id="offClearBtn" title="清空当前剧情" aria-label="清空当前剧情">
        <svg viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6 7l1 12a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 19l1-12"/></svg>
      </button>
    `;

    svBody.classList.add('chat-mode');

    const renderSceneText = (rawTxt) => {
      const escaped = escapeHtml(rawTxt || '');
      return escaped
        .replace(/（([^）\n]{1,160})）/g, '<span class="off-stage-act">（$1）</span>')
        .replace(/\(([^)\n]{1,160})\)/g, '<span class="off-stage-act">($1)</span>')
        .replace(/“([^”\n]+)”/g, '<span class="off-stage-say">“$1”</span>')
        .replace(/「([^」\n]+)」/g, '<span class="off-stage-say">「$1」</span>');
    };

    const allShownList = ch
      ? list.filter((s) => belongsToChar(s, ch.id))
      : list;
    const offKey = ch?.id || '__all__';
    const offLimit = Math.max(16, window._offRenderLimits?.[offKey] || 16);
    const offStartOffset = Math.max(0, allShownList.length - offLimit);
    const shownList = allShownList.slice(offStartOffset);
    const offLoadMoreHtml = offStartOffset > 0
      ? `<div style="text-align:center;margin:2px 0 8px;"><button type="button" class="mini-btn" id="offLoadEarlierBtn">查看更早线下剧情（还有 ${offStartOffset} 幕）</button></div>`
      : '';

    const activeGuestIds = [...new Set(shownList.flatMap((s) => Array.isArray(s.guestIds) ? s.guestIds : []))].filter((id) => id && id !== ch?.id);
    const activeGuests = activeGuestIds.map((id) => A.getEntityById(id)).filter(Boolean);
    const offPeersAll = [ch, ...activeGuests].filter(Boolean);

    svBody.innerHTML = `
      <div class="off-stage-shell">
        <div class="off-playbill-bar">
          <div class="off-pb-avatars">
            <span class="off-pb-av">${A.avatarHtml(u)}</span>
            ${offPeersAll.map((p) => `<span class="off-pb-av is-peer">${A.avatarHtml(p)}</span>`).join('')}
          </div>
          <div class="off-pb-meta">
            <div class="off-pb-names">${escapeHtml(u?.name || '我')} × ${escapeHtml(offPeersAll.length ? offPeersAll.map((p) => p.name).join(' · ') : '未选角色')}</div>
            <div class="off-pb-sub">${escapeHtml(ch?.role || '面对面实时剧场 · 动作与神态描写')}</div>
          </div>
          <span class="off-pb-pill">SCENE ${String(allShownList.length).padStart(2, '0')}</span>
        </div>

        <div class="off-script-stream" id="offScriptStream">
          ${offLoadMoreHtml}
          ${shownList.length ? shownList.map((s, idx) => {
            const isMe = s.role === 'user' || s.speaker === u?.name;
            const speakerObj = isMe ? u : ((s.speakerCharId ? A.getEntityById(s.speakerCharId) : null) || (s.speaker ? ([...(A.state.chars || []), ...(A.state.npcs || [])].find((e) => e.name === s.speaker)) : null) || ch || { name: s.speaker || 'TA' });
            const isFresh = idx === shownList.length - 1 && Number(s.ts) >= Date.now() - 2500;
            return `
              <article class="off-cue-card ${isMe ? 'is-me' : 'is-char'} ${isFresh ? 'is-fresh' : ''}" data-offid="${escapeAttr(s.id)}">
                <div class="off-cue-head">
                  <span class="off-cue-av">${A.avatarHtml(speakerObj)}</span>
                  <strong class="off-cue-who">${escapeHtml(s.speaker || (isMe ? (u?.name || '我') : (ch?.name || '对方')))}</strong>
                  <span class="off-cue-tag">${isMe ? 'YOU' : (speakerObj?.id && speakerObj.id !== ch?.id ? 'GUEST' : 'CHAR')}</span>
                  <span class="off-cue-time">${escapeHtml(s.time || '')}</span>
                </div>
                <div class="off-cue-prose">${renderSceneText(s.content || '')}</div>
              </article>
            `;
          }).join('') : `
            <div class="off-empty-stage">
              <div class="off-empty-mark">LIVE STAGE</div>
              <div class="off-empty-ttl">此刻就在彼此面前</div>
              <div class="off-empty-sub">在下方写下动作、眼神或开场白，或轻点左侧续写让 ${escapeHtml(ch?.name || '对方')} 率先走近</div>
            </div>
          `}
        </div>
      </div>
    `;

    svFooter.innerHTML = `
      <div class="chat-composer off-composer">
        <button type="button" class="cc-round-btn" id="offRerollBtn" title="续写剧情" aria-label="续写剧情">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
        </button>
        <div class="cc-pill-wrap">
          <input id="offInput" placeholder="输入动作、神态或台词…" />
        </div>
        <button type="button" class="send-pink" id="offSendBtn" title="发送" aria-label="发送">${ICONS.send}</button>
      </div>
    `;

    const rerenderOff = () => renderOfflineSubView(targetCharId ? { charId: targetCharId } : {});

    const stream = $('#offScriptStream');
    if (stream) stream.scrollTop = stream.scrollHeight;
    if ($('#offLoadEarlierBtn')) {
      $('#offLoadEarlierBtn').onclick = () => {
        if (!window._offRenderLimits) window._offRenderLimits = {};
        window._offRenderLimits[offKey] = offLimit + 20;
        rerenderOff();
      };
    }

    if ($('#offHistBtn')) {
      $('#offHistBtn').onclick = () => {
        const logs = ch ? allShownList : (A.state.offlineScenes || []);
        const archives = Array.isArray(A.state.offlineArchives)
          ? (ch ? A.state.offlineArchives.filter((a) => !a.charId || a.charId === ch.id || (Array.isArray(a.participantIds) && a.participantIds.includes(ch.id))) : A.state.offlineArchives)
          : [];
        openModal(`
          <h3>${escapeHtml(ch ? `${ch.name} · 线下历史` : '线下历史回顾')}</h3>
          <div class="off-hist-list">
            ${logs.length ? logs.slice().reverse().map((s) => `
              <div class="off-hist-item">
                <div class="off-hist-top">
                  <strong>${escapeHtml(s.speaker || '记录')}</strong>
                  <span>${escapeHtml(s.time || '')}</span>
                </div>
                <div class="off-hist-body">${escapeHtml(s.content || '')}</div>
              </div>
            `).join('') : ''}
            ${archives.map((a) => `
              <div class="off-hist-item is-arch">
                <div class="off-hist-top">
                  <strong>归档 · ${escapeHtml(a.title || a.charName || '线下片段')}</strong>
                  <span>${escapeHtml(a.time || '')}</span>
                </div>
                <div class="off-hist-body">${escapeHtml(a.summary || a.content || '')}</div>
              </div>
            `).join('')}
            ${(!logs.length && !archives.length) ? '<div class="empty" style="padding:18px 8px;">还没有线下历史记录</div>' : ''}
          </div>
          ${logs.length ? `
            <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
              <button type="button" class="btn accent" id="offArchiveSaveBtn">归档当前片段</button>
            </div>
          ` : ''}
        `);
        if ($('#offArchiveSaveBtn')) {
          $('#offArchiveSaveBtn').onclick = () => {
            if (!Array.isArray(A.state.offlineArchives)) A.state.offlineArchives = [];
            const snippet = logs.map((x) => `${x.speaker}：${x.content}`).join('\n');
            const participantIds = [...new Set([ch?.id, ...logs.flatMap((x) => Array.isArray(x.participantIds) ? x.participantIds : [])].filter(Boolean))];
            A.state.offlineArchives.unshift({
              id: uid('offa'),
              charId: ch?.id || '',
              participantIds,
              charName: ch?.name || '角色',
              title: `${ch?.name || '线下'} · ${logs.length} 幕`,
              time: `${monthDay()} ${nowHM()}`,
              summary: snippet
            });
            A.saveState();
            closeModal();
            toast('已归档到线下历史');
          };
        }
      };
    }

    $('#offClearBtn').onclick = () => {
      if (!allShownList.length) return toast('当前没有线下记录');
      askConfirm(`确定清空${ch ? `与 ${ch.name} 的` : '当前'}线下剧情吗？`, () => {
        if (ch) {
          A.state.offlineScenes = (A.state.offlineScenes || []).filter((s) => s.charId !== ch.id && (!!s.charId || !!targetCharId));
        } else {
          A.state.offlineScenes = [];
        }
        A.saveState();
        rerenderOff();
        toast('已清空线下剧情');
      }, '清空');
    };

    const sendOff = async (aiOnly = false) => {
      if (!ch) return toast('请先创建角色');
      if (A.isAiTaskRunning('offline_ai')) {
        A.toggleAiTask('offline_ai');
        return;
      }
      const otherChars = [...(A.state.chars || []), ...(A.state.npcs || [])].filter((e) => e && e.id !== ch.id && !e.contactDeleted);
      const detectGuestsInText = (txtStr) => {
        if (!txtStr || !otherChars.length) return [];
        return otherChars.filter((e) => e.name && txtStr.includes(e.name)).map((e) => e.id);
      };
      const curHistoryGuests = [...new Set(
        (A.state.offlineScenes || [])
          .filter((s) => belongsToChar(s, ch.id))
          .slice(-8)
          .flatMap((s) => [...(Array.isArray(s.guestIds) ? s.guestIds : []), ...detectGuestsInText(s.content || '')])
      )].filter((id) => id && id !== ch.id);

      if (!aiOnly) {
        const txt = $('#offInput').value.trim();
        if (!txt) return;
        $('#offInput').value = '';
        const textGuests = [...new Set([...curHistoryGuests, ...detectGuestsInText(txt)])];
        const participantIds = [ch.id, ...textGuests];
        A.state.offlineScenes.push({
          id: uid('off'),
          charId: ch.id,
          participantIds,
          guestIds: textGuests,
          role: 'user',
          speaker: u.name,
          time: nowHM(),
          ts: Date.now(),
          content: txt
        });
        A.saveState();
        rerenderOff();
      }
      const ctrl = A.toggleAiTask('offline_ai');
      if (!ctrl) return;
      toast('正在生成线下剧情…');
      try {
        const offAllForChar = (A.state.offlineScenes || []).filter((s) => belongsToChar(s, ch.id));
        const offCtxCount = Math.max(8, Math.min(20, (getChatSettingsFor(ch.id)?.ctxLimit || 12)));
        const ctxSlice = offAllForChar.slice(-offCtxCount);
        const ctx = ctxSlice.map((x) => `${x.speaker}: ${x.content}`).join('\n');
        const guestIdsNow = [...new Set(ctxSlice.flatMap((s) => [...(Array.isArray(s.guestIds) ? s.guestIds : []), ...detectGuestsInText(s.content || '')]))].filter((id) => id && id !== ch.id);
        const guestEnts = guestIdsNow.map((id) => A.getEntityById(id)).filter(Boolean);
        const knownCharsHint = otherChars.length
          ? `\n【当前世界可能偶遇的其他熟人】${otherChars.slice(0, 8).map((e) => `${e.name}${e.role ? `(${e.role})` : ''}`).join('、')}`
          : '';
        const guestHint = guestEnts.length
          ? `\n【当前在场同行/偶遇的其他人】\n${guestEnts.map((g) => `- ${g.name}（${g.role || '熟人'}）：${(g.persona || '').slice(0, 60)}`).join('\n')}\n请自然统筹多人在场时的眼神、站位、接话与互动（若某人暂时离场或刚遇到，也自然过渡）。`
          : `\n（当前主互动对象是 ${ch.name}，记忆归属 ${ch.name}；若剧情或位置中自然偶遇了其他熟人，也可随机应变纳入在场互动，并在对话中自然体现。）`;
        const shopPins = (A.state.mapPins || []).filter((p) => p && (p.kind === 'shop' || (Array.isArray(p.goods) && p.goods.length)));
        const shopHint = shopPins.length
          ? `\n【当前城市消费区与货架商品（自然可见，无需刻意播报）】\n${shopPins.slice(0, 6).map((p) => {
              const goodsList = (p.goods || []).slice(0, 8).map((g) => `${g.title || g.name || '商品'}(¥${g.price ?? 0})`).join('、');
              return `- ${p.name || '消费点'}${p.detail ? `（${p.detail}）` : ''}：${goodsList || '暂无商品'}`;
            }).join('\n')}`
          : '';
        const sys = A.buildCharSystemPrompt(ch, `你们正在线下真实见面相处，请描写细腻的环境、动作神态与对话（120-240字），动作神态可用括号包裹，台词可用引号包裹。${guestHint}${knownCharsHint}${shopHint}`, ctx, ch.id, { skipChatProtocol: true });
        const res = await A.callAI(sys, [{ role: 'user', content: ctx || '请描写此刻与对方线下相见的场景开端。' }], 420, { signal: ctrl.signal });
        if (res.aborted) return;
        if (res.ok && res.text) {
          const replyGuests = [...new Set([...guestIdsNow, ...detectGuestsInText(res.text)])].filter((id) => id && id !== ch.id);
          const participantIds = [ch.id, ...replyGuests];
          A.state.offlineScenes.push({
            id: uid('off'),
            charId: ch.id,
            participantIds,
            guestIds: replyGuests,
            role: 'assistant',
            speaker: ch.name,
            speakerCharId: ch.id,
            time: nowHM(),
            ts: Date.now(),
            content: res.text
          });
          if (typeof A.maybeAutoSyncCrossPlatformSummary === 'function') {
            A.maybeAutoSyncCrossPlatformSummary(ch).catch(() => {});
            replyGuests.forEach((gid) => {
              const gEnt = A.getChar(gid);
              if (gEnt) A.maybeAutoSyncCrossPlatformSummary(gEnt).catch(() => {});
            });
          }
          A.saveState();
          if (A.currentSubView === 'offline') rerenderOff();
        } else if (res.noApi) {
          toast('已记录（配置 API 后可生成线下剧情）');
        } else {
          toast(res.error || '生成失败');
        }
      } finally {
        A.clearAiTask('offline_ai', ctrl);
      }
    };
    $('#offSendBtn').onclick = () => sendOff(false);
    $('#offInput').onkeydown = (e) => { if (e.key === 'Enter') sendOff(false); };
    $('#offRerollBtn').onclick = () => sendOff(true);
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
  }

  function inspectPlainReplyForHiddenAlarms(ch, plainReply, turnBatchId = '') {
    if (!ch || !plainReply) return;
    if (/(?:我先|先去|得去|要去|准备去|刚要|马上去)(?:睡会|补觉|睡了|睡觉|吃饭|吃个饭|洗澡|冲个澡|开会|上课|写作业|忙|开车)|先忙了|晚点再?回你|晚安(?:啦|呀|咯|~|！|。|$)/.test(plainReply)) {
      let mins = 25;
      const hmDur = plainReply.match(/(\d+(?:\.\d+)?)\s*(?:个)?小时/);
      const mmDur = plainReply.match(/(\d+(?:\.\d+)?)\s*分钟/);
      if (hmDur) mins = Math.min(480, Math.max(15, Math.round(parseFloat(hmDur[1]) * 60)));
      else if (mmDur) mins = Math.min(240, Math.max(5, Math.round(parseFloat(mmDur[1]))));
      else if (/半小时/.test(plainReply)) mins = 30;
      else if (/睡觉|晚安/.test(plainReply)) mins = 360;
      else if (/补觉/.test(plainReply)) mins = 120;
      else if (/小睡|睡会|眯|盹|憩/.test(plainReply)) mins = 45;
      else if (/开会|上课|加班|工作/.test(plainReply)) mins = 60;
      else if (/吃饭|吃个饭|洗澡|冲个澡/.test(plainReply)) mins = 25;
      ch.busyUntil = Date.now() + mins * 60000;
      const endD = new Date(ch.busyUntil);
      const hmStr = `${String(endD.getHours()).padStart(2, '0')}:${String(endD.getMinutes()).padStart(2, '0')}`;
      if (!Array.isArray(A.state.schedules)) A.state.schedules = [];
      A.state.schedules.unshift({
        id: uid('sch'),
        batchId: turnBatchId,
        charId: ch.id,
        date: dateISO(),
        time: hmStr,
        title: /睡|觉|眯|盹|憩|晚安/.test(plainReply) ? '休息/睡眠' : (/吃/.test(plainReply) ? '吃饭' : (/澡/.test(plainReply) ? '洗澡' : '忙碌中')),
        note: `预计忙碌至 ${hmStr}`,
        done: false
      });
    }
    const promiseRe = /(等会|待会|一会儿|一会|过会|晚点|稍后|忙完|先去|去|等|洗|澡|吃|下班|下课|开完会|到家|回来|睡醒|明早|今晚|明天|\d+\s*(?:分钟|小时|秒)|半小时|半个钟头).{0,24}(?:来找你|出来找你|回去找你|找你|联系你|发消息|给你发|回你|叫你|喊你|打给你|打电话|提醒你|喊我|叫我)/;
    const actionAtTimeRe = /((?:今晚|明早|明晚|明天|后天)?\s*(?:\d{1,2}[:：]\d{2}|\d{1,2}\s*点(?:半|\d{1,2}分)?|\d+(?:\.\d+)?\s*(?:分钟|小时|秒)(?:后)?|半小时后?)).{0,18}(?:提醒|叫你|喊你|找你|发消息|打电话|打给你|去做|去买|去吃|去睡|出门|开会|上课|出发)/;
    if (promiseRe.test(plainReply) || actionAtTimeRe.test(plainReply)) {
      const exprM = plainReply.match(/(\d+(?:\.\d+)?\s*(?:分钟|小时|秒)(?:后)?|半小时后?|半个钟头后?|(?:今晚|明早|明晚|明天|后天)?\s*\d{1,2}[:：]\d{2}|(?:今晚|明早|明晚|明天|后天)?\s*\d{1,2}\s*点(?:半|\d{1,2}分)?)/);
      const rawExpr = exprM ? exprM[1].trim() : (/澡|洗/.test(plainReply) ? '15分钟后' : (/开完会|下班|下课/.test(plainReply) ? '30分钟后' : '12分钟后'));
      const dueAt = A.parseCharScheduleDueAt(rawExpr);
      if (dueAt) {
        if (!Array.isArray(A.state.scheduledTasks)) A.state.scheduledTasks = [];
        const isCall = /打给你|打电话|语音电话/.test(plainReply);
        const title = actionAtTimeRe.test(plainReply) && !promiseRe.test(plainReply) ? '约定时间提醒' : '忙完回来找你';
        A.state.scheduledTasks.push({
          id: uid('stask'),
          batchId: turnBatchId,
          chatId: ch.id,
          charId: ch.id,
          dueAt,
          timeExpr: rawExpr,
          title,
          presetBody: '我回来啦，刚刚说到哪了？',
          kind: isCall ? 'call' : 'msg',
          priority: 1,
          status: 'pending',
          createdAt: Date.now()
        });
        const dd = new Date(dueAt);
        if (!Array.isArray(A.state.schedules)) A.state.schedules = [];
        A.state.schedules.unshift({
          id: uid('sch'),
          batchId: turnBatchId,
          charId: ch.id,
          date: dateISO(dd),
          time: `${String(dd.getHours()).padStart(2, '0')}:${String(dd.getMinutes()).padStart(2, '0')}`,
          title,
          done: false
        });
      }
      return;
    }
    if (A.state.api?.url && A.state.api?.key && /(?:先去|去忙|先忙|等会|待会|一会|晚点|过会|回头|马上|稍等|睡会|洗|吃|开会|上课|出门|找你|叫你|喊你|回你|联系|提醒)/.test(plainReply)) {
      A.callAI(
        '你是时间意图判断助手。判断角色这句话是否表示“自己要去忙/休息某件事之后会回来找对方，或者提到了某个具体时间要提醒/做某件事”。如果是，估算合理分钟数(5~480)并只输出 JSON：{"schedule":true,"minutes":20,"title":"事情简述","isCall":false}；否则输出 {"schedule":false}',
        [{ role: 'user', content: plainReply.slice(0, 180) }],
        80,
        { pxAnim: false }
      ).then((jRes) => {
        if (!jRes?.ok || !jRes.text) return;
        const jm = jRes.text.match(/\{[\s\S]*\}/);
        let jObj = null;
        try { if (jm) jObj = JSON.parse(jm[0]); } catch (_) {}
        if (jObj && jObj.schedule && Number(jObj.minutes) > 0) {
          const mins = Math.min(480, Math.max(5, Number(jObj.minutes)));
          const dueAt = Date.now() + mins * 60000;
          const title = String(jObj.title || '忙完回来找你').slice(0, 16);
          if (!Array.isArray(A.state.scheduledTasks)) A.state.scheduledTasks = [];
          A.state.scheduledTasks.push({
            id: uid('stask'),
            batchId: turnBatchId,
            chatId: ch.id,
            charId: ch.id,
            dueAt,
            timeExpr: `${mins}分钟后`,
            title,
            presetBody: '我忙完啦，刚刚说到哪了？',
            kind: jObj.isCall ? 'call' : 'msg',
            priority: 1,
            status: 'pending',
            createdAt: Date.now()
          });
          const dd = new Date(dueAt);
          if (!Array.isArray(A.state.schedules)) A.state.schedules = [];
          A.state.schedules.unshift({
            id: uid('sch'),
            batchId: turnBatchId,
            charId: ch.id,
            date: dateISO(dd),
            time: `${String(dd.getHours()).padStart(2, '0')}:${String(dd.getMinutes()).padStart(2, '0')}`,
            title,
            done: false
          });
          A.saveState();
        }
      }).catch(() => {});
    }
  }

  async function sendAutoMessageForChat(ch, cs, list, promptHint, maxTok = 420) {
    let trailingAuto = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (!m || m.recalled || m.role === 'system') continue;
      if (m.role === 'user') break;
      if (m.role === 'assistant') trailingAuto++;
    }
    const followAnxietyHint = trailingAuto > 0
      ? `\n（注意：在此之前你已经连续发了 ${trailingAuto} 条消息而对方一直没有回复。请结合你的人设自然流露真实情绪——比如一点失落、委屈、胡思乱想、担心对方出事或生气的焦急，或者嘴硬装作若无其事却忍不住再试探追问几句；需要时可附带 [SET_MOOD:心情词]。若依性格你觉得对方只是在忙该体谅等待，可仅回复 [SKIP_AUTO] 暂停。）`
      : '';
    const sys = A.buildCharSystemPrompt(ch, `${promptHint}${followAnxietyHint}`, list.slice(-6).map((x) => x.content).join('\n'), ch.id);
    const res = await A.callAI(sys, buildTimedChatHistory(list.slice(-12), cs), maxTok, { pxAnim: false });
    if (res.ok && res.text) {
      const { reply, innerData } = extractInnerDraftPayload(res.text);
      const parsed = applyCharProtocolTags(ch, cs, reply, list);
      if (!parsed.skip && parsed.text) {
        list.forEach((m) => { if (m && m.role === 'user') m.readByChar = true; });
        cs._readHoldPending = false;
        const segs = parsed.text
          .split(/\|\|\|+|\r?\n\s*\r?\n/)
          .map((s) => cleanReplyTimestampNoise(s))
          .filter(Boolean);
        if (innerData && segs[0]) innerData.surface = segs[0];
        segs.forEach((seg, idx) => {
          const item = { id: uid('m'), role: 'assistant', content: seg, time: nowHM(), ts: Date.now() };
          if (idx === segs.length - 1 && innerData) item.innerData = innerData;
          if (idx === segs.length - 1 && res.thinking) item.thinking = res.thinking;
          list.push(item);
        });
        A.notifyAppMessage({
          appView: 'messages',
          appLabel: '消息',
          title: ch.name,
          body: segs[0] || '发来了一条消息',
          avatarEntity: ch,
          openOpts: { charId: ch.id },
          muted: !!cs.muted,
          specialCare: !!cs.specialCare
        });
        if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
      }
    }
  }

  let _bgLifeRunning = false;
  async function runBackgroundLifeEngineTick() {
    if (_bgLifeRunning) return;
    _bgLifeRunning = true;
    try {
      if (typeof A.autoTickExpiredSchedules === 'function') A.autoTickExpiredSchedules();
      const now = Date.now();
      let bgMomentTrigger = false;
      if (Array.isArray(A.state.scheduledTasks)) {
        let schedChanged = false;
        const dueList = A.state.scheduledTasks
          .filter((t) => t && t.status === 'pending' && Number(t.dueAt) <= now)
          .sort((a, b) => ((Number(a.priority || 1) - Number(b.priority || 1)) || (Number(a.dueAt || 0) - Number(b.dueAt || 0))));
        for (const t of dueList) {
          const ch = A.getChar(t.charId);
          if (!ch || ch.blockedChat || ch.contactDeleted || ch.blockedByCharChat) { t.status = 'cancelled'; schedChanged = true; continue; }
          if (!t.rescheduledByIncident && Math.random() < 0.35) {
            t.rescheduledByIncident = true;
            t.dueAt = now + (12 + Math.floor(Math.random() * 24)) * 60000;
            schedChanged = true;
            continue;
          }
          const origDueAt = Number(t.dueAt || now);
          t.status = 'done';
          t.triggeredAt = now;
          schedChanged = true;
          const cs = getChatSettingsFor(ch.id);
          const list = getChatListFor(ch.id);
          let rawReply = String(t.presetBody || `刚才约好的「${t.title}」，时间到啦。`).trim();
          let schedThinking = '';
          if (A.state.api?.url && A.state.api?.key) {
            const lateMins = Math.floor((now - origDueAt) / 60000);
            const lateHint = lateMins > 30 ? `（现在比原定时间晚了约 ${lateMins} 分钟，因为对方刚才没打开手机现在才收到）` : '';
            const userProbedAfter = list.some((m) => m && m.role === 'user' && Number(m.ts || 0) > Number(t.createdAt || 0));
            const incidentHint = t.rescheduledByIncident
              ? (userProbedAfter
                ? '（你刚才遇到小状况耽搁了一会儿才忙完，且对方中间有发消息问你，请顺口解释耽搁了并接续原话题，并带 [SET_MOOD:刚忙完]）'
                : '（虽然刚才中途耽搁了一下，但对方期间没有追问，不必刻意道歉，直接自然接续原话题即可，可带 [SET_MOOD:刚忙完]）')
              : '';
            const recentCtx = list.slice(-6).map((m) => `${m.role === 'user' ? (A.getCurrentUser()?.name || '对方') : ch.name}：${String(m.content || '').slice(0, 60)}`).join('\n');
            const sys = A.buildCharSystemPrompt(ch, `【定时约定/闹钟到点触发】之前约定或去忙「${t.title}」，现在时间到了。${lateHint}${incidentHint}\n最近聊天：\n${recentCtx || '（无）'}\n请直接发出你要说的话（支持 ||| 拆多条气泡，若约好打电话可带 [CALLME:${t.title}]）。`);
            const res = await A.callAI(sys, [{ role: 'user', content: `（时间已到：${t.title}）` }], 260, { pxAnim: false });
            if (res.ok && res.text && res.text.trim()) {
              rawReply = res.text.trim();
              schedThinking = res.thinking || '';
            }
          }
          const { reply, innerData } = extractInnerDraftPayload(rawReply);
          const parsed = applyCharProtocolTags(ch, cs, reply, list);
          if (t.kind === 'call' && !/\[CALLME:/i.test(rawReply)) {
            setTimeout(() => { if (!ch.blockedPhone && !ch.blockedByCharPhone) openChatVoiceCallModal(ch); }, 350);
          }
          if (!parsed.skip && parsed.text) {
            const segs = parsed.text.split(/\|\|\|+|\r?\n/).map((s) => s.trim()).filter(Boolean);
            segs.forEach((seg, idx) => {
              const item = { id: uid('m'), role: 'assistant', content: seg, time: nowHM(), ts: Date.now() };
              if (idx === segs.length - 1 && innerData) item.innerData = innerData;
              if (idx === segs.length - 1 && schedThinking) item.thinking = schedThinking;
              list.push(item);
            });
            if (Array.isArray(A.state.schedules)) {
              A.state.schedules.forEach((s) => {
                if (s && s.charId === ch.id && !s.done && (s.title === t.title || (t.batchId && s.batchId === t.batchId))) {
                  s.done = true;
                }
              });
            }
            A.notifyAppMessage({
              appView: 'messages',
              appLabel: '消息',
              title: ch.name,
              body: segs[0] || '发来了一条消息',
              avatarEntity: ch,
              openOpts: { charId: ch.id },
              muted: !!cs.muted,
              specialCare: !!cs.specialCare
            });
          }
          if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
        }
        const weekAgo = now - 7 * 86400000;
        const beforeLen = A.state.scheduledTasks.length;
        A.state.scheduledTasks = A.state.scheduledTasks.filter((t) => t && (t.status === 'pending' || Number(t.triggeredAt || t.createdAt || 0) >= weekAgo));
        if (A.state.scheduledTasks.length !== beforeLen) schedChanged = true;
        if (schedChanged) { A.saveState(); A.syncAllUI(); }
      }
      if (!A.state.api?.url || !A.state.api?.key) return;
      for (const ch of (A.state.chars || [])) {
        if (!ch || ch.blockedChat || ch.contactDeleted || ch.blockedByCharChat) continue;
        const cs = getChatSettingsFor(ch.id);
        if (!cs.autoMessage) continue;
        const intVal = Number(cs.autoMsgInterval ?? '30');
        const list = getChatListFor(ch.id);
        const lastTs = Number(list[list.length - 1]?.ts || 0);
        if (intVal === -1) {
          const daySlots = A.ensureDaytimeAutoPlanForChat(cs, new Date(now));
          const nightSlot = A.ensureNightAutoPlanForChat(cs, new Date(now));
          const dueSlots = [...daySlots.filter((s) => s && !s.done && s.targetTime <= now), ...(nightSlot && !nightSlot.done && nightSlot.targetTime <= now ? [nightSlot] : [])];
          if (dueSlots.length) {
            for (const slot of dueSlots) {
              slot.done = true;
              if (slot.isNight) cs._lastNightAutoAt = slot.targetTime;
              await sendAutoMessageForChat(ch, cs, list, '现在是你主动找对方发消息的时间点，请自然开个话题或关心对方。');
            }
            if (!cs._lastBgMomentAt || (now - cs._lastBgMomentAt) >= 45 * 60000) {
              if (Math.random() < 0.45) bgMomentTrigger = true;
            }
            A.saveState();
          }
          const fu = cs._fullDayFollowup;
          if (fu) {
            if (!fu.done && now >= Number(fu.dueAt || 0)) {
              fu.done = true;
              fu.firstTriggeredAt = now;
              const moodStr = String(ch.moodState || '');
              const hasPendingTask = Array.isArray(A.state.scheduledTasks) && A.state.scheduledTasks.some((t) => t && t.charId === ch.id && t.status === 'pending' && Number(t.dueAt) > now);
              let noReplyProb = 0.12;
              if (/睡觉|休息中|开会|上课|开车|洗澡/.test(moodStr)) noReplyProb = 0.90;
              else if (/工作|加班|忙/.test(moodStr) || hasPendingTask) noReplyProb = 0.70;
              else if (A.isCharBusyAway(ch, 0.30)) noReplyProb = 0.50;
              const r = Math.random();
              if (r >= noReplyProb) {
                const replyRoll = (r - noReplyProb) / Math.max(0.01, 1 - noReplyProb);
                const hint = replyRoll < 0.50
                  ? '现在是你全天随机想找对方聊两句的时刻，自然接续前面聊的或分享近况。'
                  : '（你过了一会儿看手机发现对方还没回你消息，可以自然地轻问一句怎么没回、在忙什么，或顺着刚才的话题再追问一句）';
                await sendAutoMessageForChat(ch, cs, list, hint);
              }
              A.saveState();
            } else if (fu.done) {
              const anchorAt = Number(fu.firstTriggeredAt || fu.dueAt || 0);
              if (!fu.mildAnxietyDone && anchorAt > 0 && (now - anchorAt) >= 24 * 3600 * 1000) {
                fu.mildAnxietyDone = true;
                if (Math.random() < 0.65) {
                  await sendAutoMessageForChat(ch, cs, list, '（已经过去 24 小时对方还没回消息，你心里有点犯嘀咕和轻度焦虑，自然地发 2~4 条消息问问对方是不是在忙、怎么一天没音讯，用 ||| 分隔气泡）', 320);
                }
                A.saveState();
              } else if (!fu.bombardDone && anchorAt > 0 && (now - anchorAt) >= 48 * 3600 * 1000) {
                fu.bombardDone = true;
                if (Math.random() < 0.80) {
                  if (!Array.isArray(A.state.smsMessages)) A.state.smsMessages = [];
                  A.state.smsMessages.unshift({
                    id: uid('sms'),
                    dir: 'in',
                    peerId: ch.id,
                    peerName: ch.name,
                    phone: ch.phoneNum || '13800100816',
                    body: '你在哪？两天没回消息了，看到短信回我一下，我很担心你。',
                    time: `${monthDay()} ${nowHM()}`
                  });
                  A.notifyAppMessage({
                    appView: 'smsapp',
                    appLabel: '短信',
                    title: ch.name,
                    body: '你在哪？两天没回消息了，看到短信回我一下，我很担心你。',
                    avatarEntity: ch
                  });
                  const uName = A.getCurrentUser()?.name || '对方';
                  await sendAutoMessageForChat(
                    ch,
                    cs,
                    list,
                    `（已经过去整整 48 小时对方完全失联没有回消息，你极度焦急、担心对方是不是出事或失踪了！请情绪崩溃/焦急地连续发送多条短消息轰炸（用 ||| 分隔每一条，每条简短真实，如连环追问、打电话没接、报平安要求等），并附带 [CALLME:你到底在哪怎么不接电话]、[POST_MOMENT:有人联系得上${uName}吗，两天没消息了好担心]、[POST_INS:联系不上你，看到请回话]、[WRITE_DIARY:失联第48小时|整整两天没回消息，心里慌得不行，一直刷手机等回复…]）`,
                    880
                  );
                }
                A.saveState();
              }
            }
          }
        } else if (intVal >= 0) {
          const minGapMs = intVal === 0 ? 60000 : intVal * 60000;
          const nextAutoOk = !cs._nextAutoAt || now >= cs._nextAutoAt;
          if (nextAutoOk && (!lastTs || now - lastTs >= minGapMs) && !A.isCharBusyAway(ch, 0.3)) {
            cs._nextAutoAt = now + Math.max(minGapMs, 5 * 60000);
            await sendAutoMessageForChat(ch, cs, list, '距上次聊天隔了一段时间，主动给对方发条微信消息吧。');
            A.saveState();
          }
        }
      }
      const hasFullDayChar = (A.state.chars || []).some((c) => {
        if (!c || c.blockedChat || c.contactDeleted || c.blockedByCharChat) return false;
        const ccs = getChatSettingsFor(c.id);
        return !!(ccs.autoMessage && Number(ccs.autoMsgInterval ?? '30') === -1);
      });
      if (hasFullDayChar) {
        const lastAutoMom = Number(A.state._lastAutoMomentAt || 0);
        const minMomGapMs = 60 * 60000;
        if (bgMomentTrigger || (!lastAutoMom || (now - lastAutoMom) >= minMomGapMs && Math.random() < 0.18)) {
          A.state._lastAutoMomentAt = now;
          (A.state.chars || []).forEach((c) => {
            const ccs = getChatSettingsFor(c.id);
            if (ccs.autoMessage && Number(ccs.autoMsgInterval ?? '30') === -1) ccs._lastBgMomentAt = now;
          });
          A.saveState();
          await refreshMomentsWithAI({
            silent: true,
            notifyOnSuccess: true,
            onDone: () => {
              if (A.currentSubView === 'moments' || (A.currentSubView === 'messages' && msgBottomTab === 'moments')) {
                renderMomentsSubView({ embedded: A.currentSubView === 'messages', skipAnim: true });
              }
            }
          });
        }
      }
      if (Math.random() < 0.25 && Array.isArray(A.state.netSearchHistory) && A.state.netSearchHistory.length) {
        const cmtsMap = A.state.netSearchComments || {};
        const candKws = A.state.netSearchHistory.slice(0, 6).filter((k) => !(Array.isArray(cmtsMap[k]) && cmtsMap[k].length));
        if (candKws.length) {
          const pickKw = candKws[Math.floor(Math.random() * candKws.length)];
          await maybeTriggerRandomSearchComment(pickKw, 1);
        }
      }
    } finally {
      _bgLifeRunning = false;
    }
  }

  setInterval(() => {
    if (document.visibilityState === 'hidden') return;
    runBackgroundLifeEngineTick().catch(() => {});
  }, 45000);
  setTimeout(() => {
    const prev = parseInt(localStorage.getItem('paw_last_active_ts') || '0', 10) || 0;
    const now = Date.now();
    localStorage.setItem('paw_last_active_ts', String(now));
    if (prev && (now - prev) >= 2 * 3600000 && A.state.api?.url && A.state.api?.key) {
      const ch = A.getActiveChar();
      if (ch && !ch.blockedChat && !ch.contactDeleted && getChatSettingsFor(ch.id).bgAutoDiary) {
        A.callAI(A.buildCharSystemPrompt(ch, '你刚刚在屏幕背后独自度过了一段生活时间，请写一句此刻的新心情（10字以内）与一条随记，格式：心情｜正文', '', ch.id, { skipChatProtocol: true }), [{ role: 'user', content: '记录刚才独自度过的生活瞬间' }], 160, { pxAnim: false }).then((res) => {
          if (res.ok && res.text) {
            const ps = res.text.split(/[｜|]/);
            if (ps[0]) ch.moodState = ps[0].trim().slice(0, 14);
            if (ps[1]) {
              if (!Array.isArray(A.state.diaries)) A.state.diaries = [];
              A.state.diaries.unshift({ id: uid('dy'), author: ch.name, date: `${monthDay()} ${nowHM()}`, title: '生活随记', content: ps.slice(1).join(' ').trim() });
            }
            A.saveState();
            A.syncAllUI();
          }
        }).catch(() => {});
      }
    }
    const startBgTick = () => runBackgroundLifeEngineTick().catch(() => {});
    if (typeof requestIdleCallback === 'function') requestIdleCallback(startBgTick, { timeout: 2500 });
    else startBgTick();
  }, 5500);

  let _lastNightTouchAt = 0;
  document.addEventListener('pointerdown', () => {
    const now = Date.now();
    if (now - _lastNightTouchAt < 6000) return;
    _lastNightTouchAt = now;
    try { localStorage.setItem('paw_last_active_ts', String(now)); } catch (_) {}
    if (typeof A.recordNightActivityClick === 'function') A.recordNightActivityClick(A.currentSubView || 'home');
  }, { passive: true });

  function triggerResetNoticeToChar(ch, opts = {}) {
    const u = A.getCurrentUser();
    const list = getChatListFor(ch.id);
    const cs = getChatSettingsFor(ch.id);
    const uName = u?.name || '对方';
    const sys = A.buildCharSystemPrompt(
      ch,
      `【紧急事件】刚刚在后台系统里，「${uName}」点击了「重置全部数据」（准备弃号/不要你、把你重置清空）。请结合你的人设、你们过往的感情与记忆，真实地向对方做出这一刻的反应！你可以慌张追问、质问、委屈、挽留、强撑冷静，或者生气口是心非；若要发多条气泡请用 ||| 分隔。`,
      list.slice(-6).map((x) => x.content).join('\n'),
      ch.id
    );
    const hist = buildTimedChatHistory(list.slice(-12), cs);
    hist.push({ role: 'user', content: `（系统通知：${uName} 在设置里按下了「重置全部数据」，想要弃用当前存档、不再留着你了。）` });
    return A.callAI(sys, hist, 520, { ...(opts.signal ? { signal: opts.signal } : {}), pxAnim: false }).then((res) => {
      if (res?.aborted) return { ok: false, aborted: true };
      if (!res || !res.ok || !res.text) return { ok: false, error: res?.error || '生成失败', noApi: !!res?.noApi };
      const rawReplyText = typeof A.runPluginPromptHooks === 'function' ? A.runPluginPromptHooks(ch, res.text) : res.text;
      const { reply, innerData } = extractInnerDraftPayload(rawReplyText);
      const parsed = applyCharProtocolTags(ch, cs, reply.replace(/\[MCP_CALL:[^\]]+\]/gi, '').trim(), list);
      if (!parsed.skip && parsed.text) {
        const segs = parsed.text
          .split(/\|\|\|+|\r?\n\s*\r?\n/)
          .map((s) => s.replace(/^\s*(?:\[\s*)?(?:\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*·\s*距上一条间隔[^\]]+)?(?:\s*\])?\s*/g, '').trim())
          .filter(Boolean);
        if (innerData && segs[0]) innerData.surface = segs[0];
        segs.forEach((seg, idx) => {
          const item = { id: uid('m'), role: 'assistant', content: seg, time: nowHM(), ts: Date.now() };
          if (idx === segs.length - 1 && innerData) item.innerData = innerData;
          if (idx === segs.length - 1 && res.thinking) item.thinking = res.thinking;
          list.push(item);
        });
        A.saveState(true);
        A.syncAllUI(true);
        A.notifyAppMessage({
          appView: 'messages',
          appLabel: '消息',
          title: ch.name,
          body: segs[0] || '发来了一条消息',
          avatarEntity: ch,
          openOpts: { charId: ch.id }
        });
        if (A.currentSubView === 'messages' && activeChatCharId === ch.id) renderMessagesSubView();
        return { ok: true, firstLine: segs[0] || '' };
      }
      return { ok: false, error: '对方沉默了' };
    });
  }

  A.triggerResetNoticeToChar = triggerResetNoticeToChar;
  A.hasMessagesBackTarget = () => !!(activeChatCharId || msgBottomTab === 'settings');
  A.handleMessagesBack = () => {
    if (activeChatCharId) {
      activeChatCharId = '';
      renderMessagesSubView();
      return true;
    }
    if (msgBottomTab === 'settings') {
      msgBottomTab = 'contacts';
      renderMessagesSubView();
      return true;
    }
    return false;
  };
  A.hasSmsBackTarget = () => !!activeSmsPeerId;
  A.handleSmsBack = () => {
    if (activeSmsPeerId) {
      activeSmsPeerId = '';
      renderSmsAppSubView();
      return true;
    }
    return false;
  };
  A.hasDiscordBackTarget = () => !!(window._discordState && (window._discordState.subPage || window._discordState.inChat));
  A.handleDiscordBack = () => {
    if (window._discordState && window._discordState.subPage) {
      window._discordState.subPage = '';
      renderDiscordSubView();
      return true;
    }
    if (window._discordState && window._discordState.inChat) {
      window._discordState.inChat = false;
      renderDiscordSubView();
      return true;
    }
    return false;
  };
  A.hasNetStickersBackTarget = () => !!netStickerOpenPackId;
  A.handleNetStickersBack = () => {
    if (netStickerOpenPackId) {
      netStickerOpenPackId = '';
      netStickerQuery = '';
      netStickerManage = false;
      renderNetStickersSubView();
      return true;
    }
    return false;
  };

  function renderMeNetSubView() {
    const u = A.getCurrentUser();
    const prof = A.state.netHubProfile || (A.state.netHubProfile = { bio: '记录在线冲浪与日常碎片', handle: '@me_online', mood: 'online' });
    $('#svTitleMain').textContent = '我互联网';
    $('#svTitleSub').textContent = 'MY INTERNET';
    $('#svRightActions').innerHTML = '';

    const forumCnt = (A.state.forumPosts || []).length;
    const stkCnt = (A.state.stickers || []).length;
    const favCnt = (A.state.moments || []).filter((m) => m.liked).length + (A.state.insPosts || []).filter((p) => p.liked).length + (A.state.forumSavedIds || []).length;
    const searchCnt = (A.state.netSearchHistory || []).length;
    const browseCnt = Number(A.state.netSearchBrowseCount) || 0;
    const forwardCnt = Number(A.state.netSearchForwardCount) || 0;
    const isMcpOn = !!A.state.mcp?.enabled;
    const bgPreview = String(prof.headBg || '').trim();

    $('#svBody').innerHTML = `
      <div class="mn-shell">
        <div class="mn-id-card" style="${bgPreview ? `background-image:linear-gradient(155deg, rgba(255,255,255,0.88), rgba(255,255,255,0.78)), url('${escapeAttr(bgPreview)}');background-size:cover;background-position:center;` : ''}">
          <div class="mn-id-kicker">
            <span>DIGITAL PASS · NO.01</span>
            <span class="mn-status-chip"><i class="sf-online-dot"></i>${escapeHtml(prof.mood || 'online')}</span>
          </div>
          <div class="mn-id-main">
            <div class="mn-av-ring">
              <div class="mn-av-inner">${A.avatarHtml(u)}</div>
            </div>
            <div class="mn-id-info">
              <div class="mn-name-row">
                <strong>${escapeHtml(u?.name || '我')}</strong>
                <button type="button" class="bare-icon-act mn-edit-btn" id="meNetEditBtn" title="编辑档案" aria-label="编辑档案">
                  <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                </button>
              </div>
              <div class="mn-handle">${escapeHtml(prof.handle || '@me_online')}</div>
              <div class="mn-bio">${escapeHtml(prof.bio || '记录在线冲浪与日常碎片')}</div>
            </div>
          </div>
          <div class="mn-id-foot">
            <span class="mn-pass-meta"><i class="mn-pass-bar" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>SIGNAL · ACTIVE</span>
            <span class="mn-pass-serial">PASS-01 // VERIFIED</span>
          </div>
        </div>

        <div class="mn-stats-row">
          <button type="button" class="mn-stat-link" data-mnjump="net_forum">
            <span>帖数</span><strong>${forumCnt}</strong>
          </button>
          <button type="button" class="mn-stat-link" data-mnjump="net_stickers">
            <span>表情包</span><strong>${stkCnt}</strong>
          </button>
          <button type="button" class="mn-stat-link" data-mnjump="net_favs">
            <span>收藏</span><strong>${favCnt}</strong>
          </button>
        </div>

        <div class="mn-status-card">
          <div class="mn-sec-head">
            <div class="mn-sec-title"><i class="mn-pulse-beacon ${isMcpOn ? 'on' : ''}"></i><span>联网冲浪状态</span></div>
            <small>NETWORK PULSE</small>
          </div>
          <div class="mn-pulse-grid">
            <button type="button" class="mn-pulse-cell" id="mnQuickMoodBtn">
              <span class="mn-pc-lbl">在线状态</span>
              <strong class="mn-pc-val"><i class="sf-online-dot"></i>${escapeHtml(prof.mood || 'online')}</strong>
            </button>
            <button type="button" class="mn-pulse-cell ${isMcpOn ? 'is-on' : ''}" id="mnQuickMcpBtn">
              <span class="mn-pc-lbl">MCP 热榜</span>
              <strong class="mn-pc-val">${isMcpOn ? '已连接' : '未开启'}</strong>
            </button>
            <button type="button" class="mn-pulse-cell" data-mnjump="net_search">
              <span class="mn-pc-lbl">Safari 足迹</span>
              <strong class="mn-pc-val">${searchCnt + browseCnt + forwardCnt} 次</strong>
            </button>
          </div>
          <div class="mn-foot-pills" data-mnjump="net_search" role="button" tabindex="0">
            <span class="mn-fp-item"><b>搜索</b><strong>${searchCnt}</strong></span>
            <span class="mn-fp-item"><b>浏览</b><strong>${browseCnt}</strong></span>
            <span class="mn-fp-item"><b>转发</b><strong>${forwardCnt}</strong></span>
          </div>
        </div>

        <div class="mn-pixel-stage" aria-hidden="true">
          <div class="mn-px-scene">
            <svg class="mn-px-art" viewBox="0 0 120 26" shape-rendering="crispEdges">
              <rect x="6" y="8" width="2" height="2" fill="var(--accent)" opacity=".75"/>
              <rect x="8" y="6" width="2" height="2" fill="var(--accent)" opacity=".75"/>
              <rect x="8" y="10" width="2" height="2" fill="var(--accent)" opacity=".75"/>
              <rect x="10" y="8" width="2" height="2" fill="var(--accent)" opacity=".75"/>
              <rect x="20" y="12" width="12" height="2" fill="var(--line-2)"/>
              <rect x="18" y="14" width="16" height="4" fill="var(--card-2)"/>
              <rect x="18" y="14" width="16" height="1" fill="var(--line-2)"/>
              <rect x="44" y="6" width="14" height="10" fill="var(--ink)" opacity=".88"/>
              <rect x="46" y="8" width="10" height="6" fill="var(--card)"/>
              <rect x="48" y="10" width="2" height="2" fill="var(--accent)"/>
              <rect x="52" y="10" width="2" height="2" fill="var(--accent)"/>
              <rect x="49" y="16" width="4" height="2" fill="var(--ink-3)"/>
              <rect x="46" y="18" width="10" height="2" fill="var(--ink-3)"/>
              <rect x="64" y="12" width="2" height="2" fill="var(--accent)" opacity=".65"/>
              <rect x="68" y="10" width="2" height="2" fill="var(--accent)" opacity=".85"/>
              <rect x="72" y="12" width="2" height="2" fill="var(--accent)" opacity=".65"/>
              <rect x="84" y="9" width="3" height="2" fill="#fb7185"/>
              <rect x="89" y="9" width="3" height="2" fill="#fb7185"/>
              <rect x="83" y="11" width="10" height="2" fill="#fb7185"/>
              <rect x="84" y="13" width="8" height="2" fill="#fb7185"/>
              <rect x="86" y="15" width="4" height="2" fill="#fb7185"/>
              <rect x="87" y="17" width="2" height="1" fill="#fb7185"/>
              <rect x="104" y="8" width="2" height="6" fill="var(--ink-3)" opacity=".7"/>
              <rect x="102" y="10" width="6" height="2" fill="var(--ink-3)" opacity=".7"/>
            </svg>
            <div class="mn-px-tags">
              <span>SURFING · ONLINE</span>
              <span>8-BIT MEMORY</span>
            </div>
          </div>
          <div class="mn-px-copy">
            <div class="mn-px-jp">星屑の電波にのせて、きみとの小さな記録。</div>
            <div class="mn-px-en">Drifting gently through late-night frequencies &amp; quiet pixels.</div>
          </div>
          <div class="mn-px-dots"><i></i><i></i><i></i><i></i><i></i></div>
        </div>
        <div class="mn-bottom-colophon" aria-hidden="true">
          <span>電子の海で、また会えますように</span>
          <small>STAY CONNECTED · SIGNAL NEVER FADES</small>
        </div>
      </div>
    `;

    $$('[data-mnjump]', $('#svBody')).forEach((b) => {
      b.onclick = () => A.openSubView(b.dataset.mnjump);
    });
    if ($('#mnQuickMoodBtn')) {
      $('#mnQuickMoodBtn').onclick = () => $('#meNetEditBtn')?.click();
    }
    if ($('#mnQuickMcpBtn')) {
      $('#mnQuickMcpBtn').onclick = () => A.openSubView('net_settings');
    }

    $('#meNetEditBtn').onclick = () => {
      openModal(`
        <h3>编辑互联网档案</h3>
        <div class="field"><label>网络 ID</label><input id="mnHandleInp" value="${escapeAttr(prof.handle || '@me_online')}"></div>
        <div class="field"><label>在线状态</label><input id="mnMoodInp" value="${escapeAttr(prof.mood || 'online')}"></div>
        <div class="field"><label>个性简介</label><textarea id="mnBioInp" rows="3">${escapeHtml(prof.bio || '')}</textarea></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="mnSaveBtn">保存</button>
        </div>
      `);
      $('#mnSaveBtn').onclick = () => {
        prof.handle = $('#mnHandleInp').value.trim() || '@me_online';
        prof.mood = $('#mnMoodInp').value.trim() || 'online';
        prof.bio = $('#mnBioInp').value.trim();
        A.saveState();
        closeModal();
        renderMeNetSubView();
        toast('互联网档案已更新');
      };
    };
  }

  let netSearchQuery = '';
  let sfResults = [];
  let sfLoading = false;
  let sfOnlineVia = '';
  let sfSelectedIds = new Set();
  let sfReaderItem = null;
  let sfNavStack = [];
  let sfNavIdx = -1;

  async function maybeTriggerRandomSearchComment(kw, prob = 0.45) {
    const k = String(kw || '').trim();
    if (!k || Math.random() > prob) return;
    if (!A.state.api?.url || !A.state.api?.key) return;
    const chars = (A.state.chars || []).filter((c) => !c.contactDeleted && !c.blockedChat && !isCharBusyNow(c, 0));
    if (!chars.length) return;
    if (!A.state.netSearchComments || typeof A.state.netSearchComments !== 'object') A.state.netSearchComments = {};
    const cmtsMap = A.state.netSearchComments;
    const existingIds = new Set((cmtsMap[k] || []).map((x) => x.charId));
    const pool = chars.filter((c) => !existingIds.has(c.id));
    if (!pool.length) return;
    const shuffled = pool.slice().sort(() => Math.random() - 0.5);
    const count = shuffled.length > 1 && Math.random() < 0.3 ? 2 : 1;
    const picks = shuffled.slice(0, count);
    const nextList = [];
    for (const ch of picks) {
      try {
        const sys = A.buildCharSystemPrompt(ch, `你偶然翻看对方手机时，在 Safari 搜索记录里发现了对方搜的关键词「${k}」。请用符合你人设的简短口吻（18~40字）在下面留一条自然调侃、关心或接梗的评论。只返回评论正文。`, '', ch.id, { skipChatProtocol: true });
        const res = await A.callAI(sys, [{ role: 'user', content: `搜索记录：${k}` }], 100, { pxAnim: false });
        if (res.ok && res.text) {
          nextList.push({
            id: uid('sfc'),
            charId: ch.id,
            author: ch.name,
            text: res.text.trim(),
            time: nowHM()
          });
        }
      } catch (_) {}
    }
    if (nextList.length) {
      if (!Array.isArray(cmtsMap[k])) cmtsMap[k] = [];
      cmtsMap[k] = [...cmtsMap[k], ...nextList].slice(-8);
      A.saveState();
      if (A.currentSubView === 'net_search' && !netSearchQuery.trim() && !sfReaderItem) {
        renderNetSearchSubView();
      }
    }
  }

  function fetchOnlineWebSearch(query) {
    const q = String(query || '').trim();
    const cleanText = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const toDomain = (u, fallback = 'web') => {
      try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return fallback; }
    };

    const tasks = [
      (async () => {
        const out = [];
        try {
          const url = `https://zh.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=1&format=json&origin=*&srlimit=6`;
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5500);
          const r = await fetch(url, { signal: ctrl.signal });
          clearTimeout(t);
          if (!r.ok) return out;
          const j = await r.json();
          const arr = j?.query?.search || [];
          arr.forEach((it) => {
            const title = cleanText(it.title);
            const snippet = cleanText(it.snippet);
            const pageUrl = `https://zh.wikipedia.org/wiki/${encodeURIComponent(title)}`;
            if (title) {
              out.push({
                id: uid('sf'),
                source: '维基百科',
                domain: 'zh.wikipedia.org',
                title,
                snippet: snippet || '维基百科中文词条结果',
                url: pageUrl,
                time: '联网实时'
              });
            }
          });
        } catch (_) {}
        return out;
      })(),
      (async () => {
        const out = [];
        try {
          const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`;
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5500);
          const r = await fetch(url, { signal: ctrl.signal });
          clearTimeout(t);
          if (!r.ok) return out;
          const j = await r.json();
          if (j?.AbstractText) {
            const absUrl = j.AbstractURL || `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
            out.push({
              id: uid('sf'),
              source: j.AbstractSource || 'DuckDuckGo',
              domain: toDomain(absUrl, 'duckduckgo.com'),
              title: cleanText(j.Heading || q),
              snippet: cleanText(j.AbstractText),
              url: absUrl,
              time: '联网实时'
            });
          }
          const pushTopics = (list) => {
            (list || []).forEach((it) => {
              if (it?.Topics) return pushTopics(it.Topics);
              if (it?.Text && it?.FirstURL) {
                const txt = cleanText(it.Text);
                const splitIdx = txt.indexOf(' - ');
                out.push({
                  id: uid('sf'),
                  source: 'Web',
                  domain: toDomain(it.FirstURL, 'duckduckgo.com'),
                  title: splitIdx > 0 ? txt.slice(0, splitIdx) : txt.slice(0, 40),
                  snippet: splitIdx > 0 ? txt.slice(splitIdx + 3) : txt,
                  url: it.FirstURL,
                  time: '联网实时'
                });
              }
            });
          };
          pushTopics(j?.RelatedTopics);
        } catch (_) {}
        return out;
      })(),
      (async () => {
        const out = [];
        try {
          const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=1&format=json&origin=*&srlimit=3`;
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5500);
          const r = await fetch(url, { signal: ctrl.signal });
          clearTimeout(t);
          if (!r.ok) return out;
          const j = await r.json();
          (j?.query?.search || []).forEach((it) => {
            const title = cleanText(it.title);
            const snippet = cleanText(it.snippet);
            if (title) {
              out.push({
                id: uid('sf'),
                source: 'Wikipedia',
                domain: 'en.wikipedia.org',
                title,
                snippet: snippet || 'Wikipedia entry',
                url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
                time: '联网实时'
              });
            }
          });
        } catch (_) {}
        return out;
      })()
    ];

    return Promise.all(tasks).then((groups) => {
      const merged = [];
      const seen = new Set();
      groups.flat().forEach((item) => {
        const key = `${item.title.toLowerCase()}|${item.domain}`;
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(item);
      });
      return merged;
    });
  }

  function renderNetSearchSubView() {
    $('#svTitleMain').textContent = '浏览器';
    $('#svTitleSub').textContent = 'WEB BROWSER';
    $('#svRightActions').innerHTML = '';

    const svBody = $('#svBody');
    svBody.classList.add('chat-mode');

    if (!Array.isArray(A.state.netSearchHistory)) A.state.netSearchHistory = [];
    if (!A.state.netSearchComments || typeof A.state.netSearchComments !== 'object') A.state.netSearchComments = {};
    const q = netSearchQuery.trim();
    const ql = q.toLowerCase();
    const history = A.state.netSearchHistory;
    const cmtsMap = A.state.netSearchComments;
    const u = A.getCurrentUser();
    const prof = A.state.netHubProfile || {};
    const browseCnt = Number(A.state.netSearchBrowseCount) || 0;
    const forwardCnt = Number(A.state.netSearchForwardCount) || 0;

    const collectLocalHits = () => {
      const local = [];
      if (!ql) return local;
      (A.state.mcp?.sources || []).forEach((src) => {
        (src.items || []).forEach((it) => {
          const title = typeof it === 'string' ? it : (it.title || '');
          const sum = typeof it === 'string' ? '' : (it.summary || it.hot || '');
          if (`${title} ${sum}`.toLowerCase().includes(ql)) {
            local.push({
              id: `loc_mcp_${src.id}_${title.slice(0, 12)}`,
              source: src.name || '热榜',
              domain: 'hotboard.local',
              title,
              snippet: sum || `${src.name} 实时热点`,
              url: typeof it === 'object' ? (it.url || '') : '',
              time: '热榜'
            });
          }
        });
      });
      (A.state.forumPosts || []).forEach((p) => {
        if (`${p.title || ''} ${p.body || ''} ${p.author || ''}`.toLowerCase().includes(ql)) {
          local.push({ id: `loc_fp_${p.id}`, source: '2th掲示板', domain: '2th.local', title: p.title || '帖子', snippet: p.body || '', url: '', time: p.time || '' });
        }
      });
      (A.state.moments || []).forEach((m) => {
        if (`${m.text || ''} ${m.author || ''}`.toLowerCase().includes(ql)) {
          local.push({ id: `loc_mm_${m.id}`, source: '朋友圈', domain: 'moments.local', title: m.author || '动态', snippet: m.text || '', url: '', time: m.time || '' });
        }
      });
      (A.state.insPosts || []).forEach((p) => {
        if (`${p.content || ''} ${p.title || ''}`.toLowerCase().includes(ql)) {
          local.push({ id: `loc_ins_${p.id}`, source: 'INS', domain: 'instagram.local', title: p.title || '帖子', snippet: p.content || '', url: '', time: p.time || '' });
        }
      });
      return local;
    };

    const localHits = q ? collectLocalHits() : [];
    const displayItems = q ? [...sfResults, ...localHits] : [];
    const pickedList = displayItems.filter((it) => sfSelectedIds.has(it.id));

    const openPackSendModal = (itemsToPack) => {
      const list = (itemsToPack && itemsToPack.length) ? itemsToPack : displayItems.slice(0, 5);
      if (!list.length) return toast('当前没有可打包的搜索结果');
      const groups = Array.isArray(A.state.groupChats) ? A.state.groupChats : [];
      const packText = `【Safari 联网检索资料包：${q || '网页摘录'}】\n` + list.map((it, i) => (
        `${i + 1}. [${it.source}] ${it.title}\n   摘要：${String(it.snippet || '').slice(0, 140)}${it.url ? `\n   链接：${it.url}` : ''}`
      )).join('\n');

      openModal(`
        <h3>打包发送搜索资料</h3>
        <div class="field">
          <label>已选 ${list.length} 条结果（可补充一句话一起发出）</label>
          <input id="sfPackNoteInp" placeholder="比如：帮我看看这些资料怎么说…">
        </div>
        <div class="field">
          <label>资料包预览</label>
          <textarea id="sfPackPreviewTxt" rows="5" style="font-size:11px;line-height:1.5;">${escapeHtml(packText)}</textarea>
        </div>
        <div class="field">
          <label>选择发送给谁</label>
          <div style="max-height:168px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${chars.map((c) => `
              <div class="picker-item" data-sfsend-char="${escapeAttr(c.id)}">
                <div class="char-avatar">${A.avatarHtml(c)}</div>
                <div class="picker-main">
                  <div class="picker-name">${escapeHtml(c.name)}</div>
                  <div class="picker-role">${escapeHtml(c.role || '角色')}</div>
                </div>
                <span class="mini-btn accent">发送</span>
              </div>
            `).join('')}
            ${groups.map((g) => `
              <div class="picker-item" data-sfsend-grp="${escapeAttr(g.id)}">
                <div class="char-avatar">${A.avatarHtml({ name: g.groupName || '群', avatar: g.groupAvatar })}</div>
                <div class="picker-main">
                  <div class="picker-name">${escapeHtml(g.groupName || '群聊')}</div>
                  <div class="picker-role">群聊</div>
                </div>
                <span class="mini-btn accent">发送</span>
              </div>
            `).join('')}
            ${!chars.length && !groups.length ? '<div class="empty">暂无联系人，请先在档案里创建角色</div>' : ''}
          </div>
        </div>
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn" id="sfPackCopyBtn">仅复制资料包</button>
          <button type="button" class="btn" id="sfPackCloseBtn">取消</button>
        </div>
      `);
      $('#sfPackCloseBtn').onclick = closeModal;
      $('#sfPackCopyBtn').onclick = () => {
        const finalBody = ($('#sfPackPreviewTxt')?.value || packText).trim();
        navigator.clipboard?.writeText(finalBody).catch(() => {});
        closeModal();
        toast('已复制搜索资料包');
      };
      const sendPackTo = (targetId, targetName) => {
        const note = ($('#sfPackNoteInp')?.value || '').trim();
        const finalBody = ($('#sfPackPreviewTxt')?.value || packText).trim();
        const chatList = getChatListFor(targetId);
        chatList.push({
          id: uid('m'),
          role: 'user',
          type: 'share_feed',
          content: `${note ? `${note}\n` : ''}${finalBody}`,
          feedData: {
            platform: 'Safari 联网资料包',
            platformId: 'safari',
            title: q ? `搜索「${q}」· 共 ${list.length} 条` : `网页资料包 · 共 ${list.length} 条`,
            hot: note || list.map((x) => x.title).slice(0, 2).join(' / '),
            url: list[0]?.url || ''
          },
          time: nowHM(),
          ts: Date.now()
        });
        const grpObj = getGroupObj(targetId);
        if (grpObj) grpObj.updatedAt = Date.now();
        A.state.netSearchForwardCount = (Number(A.state.netSearchForwardCount) || 0) + 1;
        A.saveState();
        closeModal();
        toast(`已打包发给 ${targetName}`);
        A.openSubView('messages', { charId: targetId });
      };
      $$('[data-sfsend-char]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          const ch = A.getChar(el.dataset.sfsendChar);
          if (ch) sendPackTo(ch.id, ch.name);
        };
      });
      $$('[data-sfsend-grp]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          const g = getGroupObj(el.dataset.sfsendGrp);
          if (g) sendPackTo(g.id, g.groupName || '群聊');
        };
      });
    };

    const favorites = [
      { label: '今日热搜', kw: '今日热点', ic: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4-2 6-2 10a4 4 0 0 0 8 0c0-3-2-5-2-7 2 1 5 4 5 8a9 9 0 1 1-18 0c0-4 3-7 5-9 0 2 1 3 2 3 0-2 1-4 2-5z"/></svg>' },
      { label: '维基百科', kw: '人工智能', ic: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>' },
      { label: '影视动漫', kw: '新番 动画', ic: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><polygon points="10 9 15 12 10 15 10 9"/></svg>' },
      { label: '天气科普', kw: '气象 天气', ic: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7 9.5a3.5 3.5 0 0 0 0 8.5z"/></svg>' }
    ];

    const hotShortcuts = (A.state.mcp?.sources || [])
      .filter((s) => s.enabled && Array.isArray(s.items) && s.items.length)
      .flatMap((s) => s.items.slice(0, 2).map((it) => ({ src: s.name, title: typeof it === 'string' ? it : (it.title || '') })))
      .filter((x) => x.title)
      .slice(0, 4);

    const searchCapsuleHtml = `
      <div class="sf-capsule-bar">
        <span class="sf-capsule-ic"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span>
        <input type="text" id="netSearchInp" placeholder="搜索关键词或输入网址…" value="${escapeAttr(netSearchQuery)}">
        ${netSearchQuery ? '<button type="button" class="sf-capsule-btn" id="sfClearInpBtn" aria-label="清除">×</button>' : ''}
        <button type="button" class="sf-capsule-btn primary" id="netSearchGoBtn" aria-label="搜索">
          <svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </button>
      </div>
    `;

    const mainContentHtml = sfReaderItem ? `
      <div class="sf-res-bar">
        <button type="button" class="mini-btn" id="sfReaderBackBtn">‹ 返回结果</button>
        <button type="button" class="sf-pack-btn" id="sfReaderSendBtn">打包发送</button>
      </div>
      <div class="sf-reader-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span class="sf-res-src">${escapeHtml(sfReaderItem.source || 'Web')}</span>
          <span class="sf-hero-sub">${escapeHtml(sfReaderItem.domain || '')}</span>
        </div>
        <div class="sf-reader-title">${escapeHtml(sfReaderItem.title || '')}</div>
        ${sfReaderItem.url ? `<div class="sf-reader-url">${escapeHtml(sfReaderItem.url)}</div>` : ''}
        <div class="sf-reader-body">${escapeHtml(sfReaderItem.fullText || sfReaderItem.snippet || '暂无详细正文')}</div>
        ${sfReaderItem.url ? `
          <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px;border-top:1px dashed var(--line);">
            <button type="button" class="mini-btn" id="sfReaderCopyUrlBtn">复制链接</button>
            <button type="button" class="mini-btn accent" id="sfReaderOpenExtBtn">浏览器打开 ↗</button>
          </div>
        ` : ''}
      </div>
    ` : (q ? `
      <div class="sf-res-bar">
        <div class="sf-res-meta">
          <span class="sf-res-badge">${sfLoading ? '联网检索中' : (sfOnlineVia || '全网+站内')}</span>
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">共 ${displayItems.length} 条${pickedList.length ? ` · 已选 ${pickedList.length}` : ''}</span>
        </div>
        <button type="button" class="sf-pack-btn" id="sfPackSendBtn" ${displayItems.length ? '' : 'disabled'}>${pickedList.length ? `打包发(${pickedList.length})` : '打包发送'}</button>
      </div>
      ${sfLoading ? '<div class="empty">正在联网检索结果…</div>' : (displayItems.length ? `
        <div class="sf-res-list">
          ${displayItems.slice(0, 30).map((it) => {
            const isPicked = sfSelectedIds.has(it.id);
            return `
              <article class="sf-res-card ${isPicked ? 'is-picked' : ''}" data-sfcard="${escapeAttr(it.id)}">
                <div class="sf-res-top">
                  <button type="button" class="sf-res-chk" data-sfpick="${escapeAttr(it.id)}" title="勾选加入资料包">${isPicked ? '✓' : ''}</button>
                  <span class="sf-res-domain">${escapeHtml(it.domain || 'web')}</span>
                  <span class="sf-res-src">${escapeHtml(it.source || 'Web')}</span>
                </div>
                <div class="sf-res-title" data-sfopen="${escapeAttr(it.id)}">${escapeHtml(it.title || '无标题')}</div>
                <div class="sf-res-snip">${escapeHtml(it.snippet || '')}</div>
                <div class="sf-res-foot">
                  <span>${escapeHtml(it.time || '')}</span>
                  <button type="button" class="sf-res-link" data-sfsendone="${escapeAttr(it.id)}">发送此条 ›</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      ` : '<div class="empty">未检索到相关结果，可换个关键词重试</div>')}
    ` : `
      <div class="sf-hero-card">
        <div class="sf-hero-top">
          <div class="sf-hero-av">${A.avatarHtml(u)}</div>
          <div class="sf-hero-meta">
            <div class="sf-hero-name">${escapeHtml(u?.name || '我')}</div>
            <div class="sf-hero-sub"><i class="sf-online-dot"></i><span>${escapeHtml(prof.mood || 'online')} · ${escapeHtml(prof.handle || '@me_online')}</span></div>
          </div>
        </div>
        <div class="sf-hero-stats">
          <div><strong>${history.length}</strong><span>搜索</span></div>
          <div><strong>${browseCnt}</strong><span>浏览</span></div>
          <div><strong>${forwardCnt}</strong><span>转发</span></div>
        </div>
      </div>

      <div class="sf-status-pill">
        <span>联网检索已就绪 · <strong>输入关键词即可开启探索</strong></span>
        <span class="sf-hero-sub">Safari</span>
      </div>

      <div class="sf-fav-grid">
        ${favorites.map((f) => `
          <button type="button" class="sf-fav-tile" data-sfkw="${escapeAttr(f.kw)}">
            <span class="sf-fav-ico">${f.ic}</span>
            <span class="sf-fav-lbl">${escapeHtml(f.label)}</span>
          </button>
        `).join('')}
      </div>

      ${hotShortcuts.length ? `
        <div class="sf-sec-head"><strong>联网热议</strong></div>
        <div class="sf-group-card">
          ${hotShortcuts.map((h) => `
            <button type="button" class="sf-hist-row" data-sfkw="${escapeAttr(h.title)}">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
              <span>${escapeHtml(h.title)}</span>
              <span class="sf-res-src">${escapeHtml(h.src)}</span>
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div class="sf-sec-head">
        <strong>最近搜索与围观评论</strong>
        ${history.length ? '<button type="button" id="netSearchClrBtn">清空</button>' : ''}
      </div>
      <div class="sf-hist-card">
        ${history.length ? history.slice(0, 10).map((kw) => {
          const cList = Array.isArray(cmtsMap[kw]) ? cmtsMap[kw] : [];
          return `
            <div class="sf-hist-item">
              <div class="sf-hist-top" data-nshist="${escapeAttr(kw)}">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/></svg>
                <span class="sf-hist-kw">${escapeHtml(kw)}</span>
                <div class="sf-hist-acts">
                  <button type="button" class="sf-hist-del" data-sfhistdel="${escapeAttr(kw)}" aria-label="删除">×</button>
                </div>
              </div>
              ${cList.length ? `
                <div class="sf-char-cmts">
                  ${cList.map((cm) => {
                    const cObj = A.getChar(cm.charId) || { name: cm.author || 'TA' };
                    return `
                      <div class="sf-char-cmt-row">
                        <span class="sf-char-av">${A.avatarHtml(cObj)}</span>
                        <div class="sf-char-cmt-body"><strong>${escapeHtml(cm.author || cObj.name)}</strong>${escapeHtml(cm.text || '')}</div>
                        <span class="sf-char-cmt-time">${escapeHtml(cm.time || '')}</span>
                      </div>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('') : '<div class="empty" style="padding:14px 10px;">在上方搜索框输入关键词联网搜索；角色看到记录后还会来下方评论</div>'}
      </div>
    `);

    svBody.innerHTML = `
      <div class="sf-shell">
        <div class="sf-scroll">
          ${searchCapsuleHtml}
          ${mainContentHtml}
        </div>
        <div class="sf-bottom-dock">
          <div class="sf-nav-row">
            <button type="button" class="sf-nav-btn" id="sfNavBack" ${sfNavIdx > 0 || sfReaderItem ? '' : 'disabled'} aria-label="后退">
              <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button type="button" class="sf-nav-btn" id="sfNavFwd" ${sfNavIdx >= 0 && sfNavIdx < sfNavStack.length - 1 ? '' : 'disabled'} aria-label="前进">
              <svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <button type="button" class="sf-nav-btn" id="sfNavShare" ${displayItems.length || sfReaderItem ? '' : 'disabled'} aria-label="打包发送">
              <svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>
              ${pickedList.length ? `<span class="sf-nav-badge">${pickedList.length}</span>` : ''}
            </button>
            <button type="button" class="sf-nav-btn" id="sfNavHome" aria-label="起始页">
              <svg viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            </button>
            <button type="button" class="sf-nav-btn" id="sfNavPickAll" ${displayItems.length ? '' : 'disabled'} aria-label="全选结果">
              <svg viewBox="0 0 24 24"><rect x="4" y="4" width="12" height="12" rx="2"/><path d="M8 20h10a2 2 0 0 0 2-2V8"/></svg>
            </button>
          </div>
        </div>
      </div>
    `;

    const runSearch = async (kw, pushHistory = true) => {
      const nextQ = String(kw ?? ($('#netSearchInp')?.value || '')).trim();
      netSearchQuery = nextQ;
      sfReaderItem = null;
      sfSelectedIds.clear();
      if (!nextQ) {
        sfResults = [];
        sfLoading = false;
        sfOnlineVia = '';
        renderNetSearchSubView();
        return;
      }
      if (!Array.isArray(A.state.netSearchHistory)) A.state.netSearchHistory = [];
      A.state.netSearchHistory = [nextQ, ...A.state.netSearchHistory.filter((x) => x !== nextQ)].slice(0, 12);
      A.saveState();
      if (pushHistory) {
        sfNavStack = sfNavStack.slice(0, sfNavIdx + 1);
        sfNavStack.push(nextQ);
        sfNavIdx = sfNavStack.length - 1;
      }
      sfLoading = true;
      sfResults = [];
      sfOnlineVia = '联网检索中';
      renderNetSearchSubView();
      const online = await fetchOnlineWebSearch(nextQ);
      if (netSearchQuery.trim() !== nextQ) return;
      sfResults = online;
      sfLoading = false;
      sfOnlineVia = online.length ? '已联网' : '站内检索';
      renderNetSearchSubView();
      if (!(Array.isArray(cmtsMap[nextQ]) && cmtsMap[nextQ].length)) {
        maybeTriggerRandomSearchComment(nextQ, 0.45).catch(() => {});
      }
    };

    $('#netSearchGoBtn').onclick = () => runSearch();
    $('#netSearchInp').onkeydown = (e) => { if (e.key === 'Enter') runSearch(); };
    if ($('#sfClearInpBtn')) {
      $('#sfClearInpBtn').onclick = () => {
        netSearchQuery = '';
        sfResults = [];
        sfReaderItem = null;
        sfSelectedIds.clear();
        renderNetSearchSubView();
      };
    }
    if ($('#netSearchClrBtn')) {
      $('#netSearchClrBtn').onclick = () => {
        A.state.netSearchHistory = [];
        A.state.netSearchComments = {};
        A.saveState();
        renderNetSearchSubView();
      };
    }
    $$('[data-sfhistdel]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const kw = b.dataset.sfhistdel;
        A.state.netSearchHistory = (A.state.netSearchHistory || []).filter((x) => x !== kw);
        if (A.state.netSearchComments) delete A.state.netSearchComments[kw];
        A.saveState();
        renderNetSearchSubView();
      };
    });
    $$('[data-nshist]', svBody).forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('[data-sfhistdel]')) return;
        runSearch(el.dataset.nshist);
      };
    });
    $$('[data-sfkw]', svBody).forEach((b) => {
      b.onclick = () => runSearch(b.dataset.sfkw);
    });
    $$('[data-sfpick]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const id = b.dataset.sfpick;
        if (sfSelectedIds.has(id)) sfSelectedIds.delete(id);
        else sfSelectedIds.add(id);
        renderNetSearchSubView();
      };
    });
    $$('[data-sfopen]', svBody).forEach((el) => {
      el.onclick = async () => {
        const it = displayItems.find((x) => x.id === el.dataset.sfopen);
        if (!it) return;
        A.state.netSearchBrowseCount = (Number(A.state.netSearchBrowseCount) || 0) + 1;
        A.saveState();
        sfReaderItem = { ...it };
        renderNetSearchSubView();
        if (it.domain === 'zh.wikipedia.org' || it.domain === 'en.wikipedia.org') {
          try {
            const lang = it.domain.startsWith('en.') ? 'en' : 'zh';
            const r = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(it.title)}`);
            if (r.ok) {
              const j = await r.json();
              if (j?.extract && sfReaderItem?.id === it.id) {
                sfReaderItem.fullText = j.extract;
                renderNetSearchSubView();
              }
            }
          } catch (_) {}
        }
      };
    });
    $$('[data-sfsendone]', svBody).forEach((b) => {
      b.onclick = () => {
        const it = displayItems.find((x) => x.id === b.dataset.sfsendone);
        if (it) openPackSendModal([it]);
      };
    });
    if ($('#sfPackSendBtn')) {
      $('#sfPackSendBtn').onclick = () => openPackSendModal(pickedList.length ? pickedList : displayItems.slice(0, 5));
    }
    if ($('#sfReaderBackBtn')) {
      $('#sfReaderBackBtn').onclick = () => { sfReaderItem = null; renderNetSearchSubView(); };
    }
    if ($('#sfReaderSendBtn')) {
      $('#sfReaderSendBtn').onclick = () => openPackSendModal([sfReaderItem]);
    }
    if ($('#sfReaderCopyUrlBtn')) {
      $('#sfReaderCopyUrlBtn').onclick = () => {
        navigator.clipboard?.writeText(sfReaderItem?.url || '').catch(() => {});
        toast('已复制链接');
      };
    }
    if ($('#sfReaderOpenExtBtn')) {
      $('#sfReaderOpenExtBtn').onclick = () => {
        if (sfReaderItem?.url) window.open(sfReaderItem.url, '_blank', 'noopener');
      };
    }
    $('#sfNavBack').onclick = () => {
      if (sfReaderItem) { sfReaderItem = null; renderNetSearchSubView(); return; }
      if (sfNavIdx > 0) {
        sfNavIdx -= 1;
        runSearch(sfNavStack[sfNavIdx], false);
      }
    };
    $('#sfNavFwd').onclick = () => {
      if (sfNavIdx >= 0 && sfNavIdx < sfNavStack.length - 1) {
        sfNavIdx += 1;
        runSearch(sfNavStack[sfNavIdx], false);
      }
    };
    $('#sfNavShare').onclick = () => {
      if (sfReaderItem) return openPackSendModal([sfReaderItem]);
      openPackSendModal(pickedList.length ? pickedList : displayItems.slice(0, 5));
    };
    $('#sfNavHome').onclick = () => {
      netSearchQuery = '';
      sfResults = [];
      sfReaderItem = null;
      sfSelectedIds.clear();
      renderNetSearchSubView();
    };
    $('#sfNavPickAll').onclick = () => {
      if (sfSelectedIds.size === displayItems.length) sfSelectedIds.clear();
      else displayItems.forEach((it) => sfSelectedIds.add(it.id));
      renderNetSearchSubView();
    };
  }

  let forumBoardFilter = '全部';
  let forumSearchQuery = '';
  let forumSortMode = 'hot';
  let forumOnlySaved = false;
  let forumActivePostId = '';
  let forumAiGenerating = false;
  function renderNetForumSubView() {
    $('#svTitleMain').textContent = '2th掲示板';
    $('#svTitleSub').textContent = '2TH BBS · 匿名議論';
    $('#svRightActions').innerHTML = '';

    if (!Array.isArray(A.state.forumPosts)) A.state.forumPosts = [];
    if (!Array.isArray(A.state.forumSavedIds)) A.state.forumSavedIds = [];
    const defaultBoards = [
      { id: 'fb_tea', name: '闲聊茶水', sub: '日常雑談', builtin: true },
      { id: 'fb_hole', name: '匿名树洞', sub: '匿名吐露', builtin: true },
      { id: 'fb_fan', name: '同好安利', sub: '同好配布', builtin: true }
    ];
    if (!Array.isArray(A.state.forumBoards) || !A.state.forumBoards.length) {
      A.state.forumBoards = defaultBoards.map((x) => ({ ...x }));
    }
    const boardObjs = A.state.forumBoards;
    const boardNames = boardObjs.map((b) => b.name);
    if (forumBoardFilter !== '全部' && !boardNames.includes(forumBoardFilter)) {
      forumBoardFilter = '全部';
    }

    const pxIcons = {
      logo: '<svg class="bbs-pixel-ic lg" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="2" y="3" width="8" height="2"/><rect x="3" y="6" width="2" height="2"/><rect x="6" y="6" width="3" height="1"/><rect x="6" y="8" width="2" height="1"/></svg>',
      spark: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="1" width="2" height="2"/><rect x="5" y="9" width="2" height="2"/><rect x="1" y="5" width="2" height="2"/><rect x="9" y="5" width="2" height="2"/><rect x="4" y="4" width="4" height="4"/></svg>',
      folder: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="4" height="2"/><rect x="1" y="4" width="10" height="6"/><rect x="2" y="5" width="8" height="4" fill="var(--card)"/></svg>',
      tea: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="4" width="7" height="6"/><rect x="9" y="5" width="2" height="3"/><rect x="3" y="1" width="1" height="2"/><rect x="6" y="1" width="1" height="2"/></svg>',
      hole: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="8" height="8"/><rect x="4" y="4" width="4" height="4" fill="var(--card)"/><rect x="5" y="5" width="2" height="2"/></svg>',
      star: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="1" width="2" height="2"/><rect x="2" y="3" width="8" height="2"/><rect x="3" y="5" width="6" height="2"/><rect x="2" y="7" width="3" height="2"/><rect x="7" y="7" width="3" height="2"/></svg>',
      pin: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="1" width="6" height="2"/><rect x="4" y="3" width="4" height="4"/><rect x="2" y="6" width="8" height="1"/><rect x="5" y="7" width="2" height="4"/></svg>',
      mail: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="2" y="3" width="2" height="2"/><rect x="8" y="3" width="2" height="2"/><rect x="4" y="5" width="4" height="2"/></svg>',
      heartOn: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="3" height="2"/><rect x="7" y="2" width="3" height="2"/><rect x="1" y="4" width="10" height="2"/><rect x="2" y="6" width="8" height="2"/><rect x="4" y="8" width="4" height="2"/><rect x="5" y="10" width="2" height="1"/></svg>',
      heartOff: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="3" height="1"/><rect x="7" y="2" width="3" height="1"/><rect x="1" y="3" width="1" height="3"/><rect x="10" y="3" width="1" height="3"/><rect x="5" y="3" width="2" height="1"/><rect x="2" y="6" width="2" height="2"/><rect x="8" y="6" width="2" height="2"/><rect x="4" y="8" width="4" height="2"/></svg>',
      reply: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="10" height="6"/><rect x="2" y="3" width="8" height="4" fill="var(--card)"/><rect x="3" y="8" width="2" height="2"/></svg>',
      floppy: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="1" width="9" height="10"/><rect x="3" y="1" width="5" height="3" fill="var(--card)"/><rect x="3" y="6" width="6" height="4" fill="var(--card)"/></svg>',
      pen: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="8" y="1" width="3" height="3"/><rect x="5" y="4" width="3" height="3"/><rect x="2" y="7" width="3" height="3"/><rect x="1" y="10" width="2" height="1"/></svg>',
      search: '<svg class="bbs-pixel-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="1" width="4" height="1"/><rect x="2" y="2" width="1" height="4"/><rect x="7" y="2" width="1" height="4"/><rect x="3" y="6" width="4" height="1"/><rect x="7" y="7" width="2" height="2"/><rect x="9" y="9" width="2" height="2"/></svg>'
    };
    const boardIconMap = { '全部': pxIcons.folder, '闲聊茶水': pxIcons.tea, '匿名树洞': pxIcons.hole, '同好安利': pxIcons.star };
    const boards = ['全部', ...boardNames];
    const savedSet = new Set(A.state.forumSavedIds);
    const allPosts = A.state.forumPosts;
    const ql = forumSearchQuery.trim().toLowerCase();

    const makeTrip = (p) => {
      if (p.trip) return p.trip;
      const src = String(p.id || p.author || 'anon');
      let h = 0;
      for (let i = 0; i < src.length; i++) h = (h * 33 + src.charCodeAt(i)) >>> 0;
      return `ID:${h.toString(36).slice(0, 8).padEnd(8, '0')}`;
    };
    const formatAnchors = (txt) => escapeHtml(txt || '').replace(/(&gt;&gt;(\d+))/g, '<span class="bbs-anchor" data-jump-floor="$2">$1</span>');
    const boardOptionsHtml = (selected) => boardNames.map((bn) => `<option value="${escapeAttr(bn)}" ${selected === bn ? 'selected' : ''}>${escapeHtml(bn)}</option>`).join('');

    const openForumLoreMountModal = () => {
      const books = A.state.loreBooks || [];
      const localBooks = books.filter((b) => !b.globalPin && !b.charId);
      if (!A.state.chatSettings || typeof A.state.chatSettings !== 'object') A.state.chatSettings = {};
      if (!Array.isArray(A.state.chatSettings.forumBookIds)) A.state.chatSettings.forumBookIds = [];
      const arr = A.state.chatSettings.forumBookIds;
      openModal(`
        <h3>论坛挂载世界书</h3>
        ${localBooks.length ? `
          <div class="lore-mount-list">
            ${localBooks.map((b) => {
              const checked = arr.includes(b.id);
              return `
                <label class="picker-item ${checked ? 'selected' : ''}" style="cursor:pointer;">
                  <input type="checkbox" class="bbs-wb-chk" value="${escapeAttr(b.id)}" ${checked ? 'checked' : ''} style="margin-right:4px;">
                  <div class="picker-main">
                    <div class="picker-name">${escapeHtml(b.title)}</div>
                    <div class="picker-role">${(b.entries || []).length} 条设定</div>
                  </div>
                </label>
              `;
            }).join('')}
          </div>
        ` : '<div class="empty">暂无可单独挂载的局部世界书（全局置顶书会自动生效）</div>'}
        <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
          <button type="button" class="btn accent" id="bbsLoreSaveBtn">完成</button>
        </div>
      `);
      $('#bbsLoreSaveBtn').onclick = () => {
        A.state.chatSettings.forumBookIds = $$('.bbs-wb-chk', $('#ovoModalBody')).filter((x) => x.checked).map((x) => x.value);
        A.saveState();
        closeModal();
        toast('论坛世界书挂载已更新');
      };
    };

    const rollForumFloorTier = () => {
      const r = Math.random();
      if (r < 0.18) {
        return { kind: 'mega', min: 42, max: 56, maxTok: 8192 };
      }
      if (r < 0.62) {
        return { kind: 'hot', min: 15, max: 28, maxTok: 4096 };
      }
      return { kind: 'mid', min: 5, max: 12, maxTok: 1600 };
    };

    const buildForumFloorTimes = (count, nowTs = Date.now()) => {
      const n = Math.max(0, count);
      if (!n) return [];
      const times = [];
      let curTs = nowTs - (n * (4 + Math.floor(Math.random() * 9)) * 60000);
      for (let i = 0; i < n; i++) {
        curTs = Math.min(nowTs, curTs + Math.round((1.5 + Math.random() * 9) * 60000));
        const d = new Date(curTs);
        times.push(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
      }
      return times;
    };

    const generateForumPostsAI = async (targetBoard = '', silent = false) => {
      if (forumAiGenerating) {
        A.toggleAiTask('forum_posts', silent ? '' : '已打断刷新帖子');
        return false;
      }
      if (!A.state.api?.url || !A.state.api?.key) {
        if (!silent) toast('请先在设置里配置 API 接口后再刷新生成');
        return false;
      }
      const ctrl = A.toggleAiTask('forum_posts');
      if (!ctrl) return false;
      const bName = targetBoard && targetBoard !== '全部' ? targetBoard : (forumBoardFilter !== '全部' ? forumBoardFilter : (boardNames[0] || '闲聊茶水'));
      const activeChar = A.getActiveChar();
      const mcpTopics = (A.state.mcp?.enabled ? (A.state.mcp.sources || []).filter((s) => s.enabled && s.items?.length).flatMap((s) => s.items.slice(0, 2).map((it) => it.title)) : []).slice(0, 4);
      const tier1 = rollForumFloorTier();
      let tier2 = rollForumFloorTier();
      if (tier1.kind === 'mega' && tier2.kind === 'mega') {
        tier2 = { kind: 'mid', min: 5, max: 12, maxTok: 1600 };
      }
      const c1 = tier1.min + Math.floor(Math.random() * (tier1.max - tier1.min + 1));
      const c2 = tier2.min + Math.floor(Math.random() * (tier2.max - tier2.min + 1));
      const maxTok = Math.min(8192, Math.max(tier1.maxTok, tier2.maxTok));
      const hasGroupInviteRoll = Math.random() < 0.10;
      const scopedNpcs = typeof A.getScopedLoreNpcs === 'function' ? A.getScopedLoreNpcs('forum') : [];
      const openOldPosts = (A.state.forumPosts || []).filter((p) => p && !p.closed && (p.comments?.length || 0) + 1 < (p.closeFloor || 135)).slice(0, 4);
      const boardDesc = forumBoardFilter === '全部' ? `综合以下板块（${boardNames.join('、')}）` : `围绕「${bName}」板块`;
      const baseSys = A.buildCharSystemPrompt(activeChar, '你是日本2ch/5ch风格匿名BBS论坛的实时帖子生成器。要求极具真人感、口语化、有生活气息和吐槽感。严格返回纯 JSON 对象，不要 markdown 代码块或多余解释。', '', '', { loreScope: 'forum', skipChatNpcWorld: true, skipChatProtocol: true });

      forumAiGenerating = true;
      if (!silent) renderNetForumSubView();
      try {
        const oldPromptPart = openOldPosts.length
          ? `\n【未闭贴旧帖（可在 old_updates 中挑 1~2 帖追加 1~3 条新盖楼回复，也可留空）】\n${openOldPosts.map((p) => `- postId="${p.id}" | 板块:${p.board} | 标题:${p.title} | 已有${(p.comments?.length || 0) + 1}楼`).join('\n')}`
          : '';
        const npcPromptPart = scopedNpcs.length
          ? `\n【论坛世界书人物（可偶尔以匿名马甲或本名自然现身回帖）】\n${scopedNpcs.slice(0, 10).map((n) => `- ${n.name}(${n.role || '网友'}${n.persona ? `：${n.persona}` : ''})`).join('\n')}`
          : '';
        const invitePromptPart = hasGroupInviteRoll
          ? `\n【特别彩蛋】本次第 1 条帖子请设计成「线上找搭子/兴趣小群/同好招新」讨论帖，并附带 groupInvite 对象：{"groupName":"群名","groupTheme":"群主题","welcomeMsg":"进群欢迎语","members":[{"name":"群主名","gender":"","role":"群主身份","persona":"性格"},{"name":"成员2","gender":"","role":"身份","persona":"性格"},{"name":"成员3","gender":"","role":"身份","persona":"性格"}]}（至少3人，第0位为群主）；第 2 条帖子 groupInvite 固定为 null。`
          : '\n两条帖子的 groupInvite 均填 null。';
        const existingTitles = (A.state.forumPosts || [])
          .slice(0, 12)
          .map((p) => p?.title)
          .filter(Boolean);
        const dedupPromptPart = existingTitles.length
          ? `\n【近期已有帖子标题（严禁重复或相似主题，必须换全新角度/生活琐事/脑洞/吐槽）】\n${existingTitles.map((t) => `- ${t}`).join('\n')}`
          : '';
        const seedAngles = ['深夜奇葩见闻', '日常翻车现场', '离谱消费/网购', '职场/校园摸鱼', '奇怪冷知识/都市传说', '邻里/室友抽象行为', '美食/黑暗料理', '情感/社死瞬间'];
        const pickedAngle = seedAngles[Math.floor(Math.random() * seedAngles.length)];
        const userMsg =
          `请为「2th掲示板」${boardDesc}固定生成 2 条全新的匿名讨论帖（本轮随机切入方向参考：${pickedAngle}，务必与已有帖子完全不同）。\n` +
          `第 1 帖要求生成约 ${c1} 条楼层回复（replies），第 2 帖要求生成约 ${c2} 条楼层回复（replies），可使用 >>N 引用楼层，保持真实网友互相吐槽/接梗/歪楼的氛围。\n` +
          `${mcpTopics.length ? `可参考近期热议话题：${mcpTopics.join('；')}。\n` : ''}` +
          dedupPromptPart +
          npcPromptPart +
          oldPromptPart +
          invitePromptPart +
          `\n严格返回纯 JSON 对象：\n` +
          `{"posts":[{"board":"板块名(如${boardNames.join('|')})","title":"【标签】标题","author":"1F发帖人","content":"1F主楼正文","replies":[{"author":"匿名网名","content":"回复内容(可带>>1引用)"}],"groupInvite":null}],"old_updates":[{"postId":"旧帖id","replies":[{"author":"网友名","content":"新盖楼内容"}]}]}`;

        const res = await A.callAI(baseSys, [{ role: 'user', content: userMsg }], maxTok, { signal: ctrl.signal, pxAnim: !silent });
        if (res.aborted) return false;
        if (!res.ok || !res.text) {
          if (!silent) toast(res.error || '刷新失败');
          return false;
        }
        const raw = res.text.replace(/```json|```/gi, '').trim();
        let parsed = null;
        try {
          const objM = raw.match(/\{[\s\S]*\}/);
          const arrM = raw.match(/\[[\s\S]*\]/);
          parsed = objM ? JSON.parse(objM[0]) : (arrM ? JSON.parse(arrM[0]) : JSON.parse(raw));
        } catch (_) {}
        const postsArr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.posts) ? parsed.posts : []);
        const oldUpdates = Array.isArray(parsed?.old_updates) ? parsed.old_updates : [];
        if (!postsArr.length) {
          if (!silent) toast('生成格式解析失败，请重试');
          return false;
        }

        const nowTs = Date.now();
        postsArr.slice(0, 2).forEach((item, idx) => {
          const id = uid('fp');
          const rawReplies = Array.isArray(item.replies) ? item.replies : (Array.isArray(item.comments) ? item.comments : []);
          const validReplies = rawReplies.filter((c) => c && String(c.content || c.text || '').trim());
          const floorTimes = buildForumFloorTimes(validReplies.length, nowTs);
          const cmts = validReplies.map((c, ci) => ({
            id: uid('fc'),
            author: String(c.author || '名無しのさん').slice(0, 18),
            text: String(c.content || c.text || '').trim(),
            time: floorTimes[ci] || nowHM()
          }));
          const closeFloor = 120 + Math.floor(Math.random() * 31);
          const resolvedBoard = boardNames.includes(item.board) ? item.board : bName;
          let normalizedInvite = null;
          if (hasGroupInviteRoll && idx === 0 && item.groupInvite && Array.isArray(item.groupInvite.members)) {
            const mems = item.groupInvite.members.filter((m) => m && String(m.name || '').trim()).map((m, mi) => ({
              name: String(m.name).trim(),
              gender: String(m.gender || '').trim(),
              role: String(m.role || (mi === 0 ? '群主' : '群友')).trim(),
              persona: String(m.persona || '爱聊天的网友').trim(),
              isOwner: mi === 0
            }));
            if (mems.length >= 2) {
              normalizedInvite = {
                id: uid('finv'),
                groupName: String(item.groupInvite.groupName || item.title || '同好交流群').slice(0, 24),
                groupTheme: String(item.groupInvite.groupTheme || '').slice(0, 60),
                welcomeMsg: String(item.groupInvite.welcomeMsg || '欢迎新朋友进群！').slice(0, 80),
                members: mems,
                joined: false
              };
            }
          }
          A.state.forumPosts.unshift({
            id,
            board: resolvedBoard,
            author: String(item.author || '名無しのさん').slice(0, 20),
            title: String(item.title || `【雑談】${resolvedBoard}新话题 #${idx + 1}`).trim(),
            body: String(item.content || item.body || '').trim(),
            time: '刚刚',
            likes: Math.floor(Math.random() * 8),
            liked: false,
            closeFloor,
            closed: (cmts.length + 1) >= closeFloor,
            groupInvite: normalizedInvite,
            comments: cmts
          });
        });

        oldUpdates.slice(0, 2).forEach((upd) => {
          if (!upd || !upd.postId || !Array.isArray(upd.replies)) return;
          const targetP = A.state.forumPosts.find((p) => p && p.id === upd.postId);
          if (!targetP || targetP.closed) return;
          if (!Array.isArray(targetP.comments)) targetP.comments = [];
          const cap = targetP.closeFloor || 135;
          upd.replies.slice(0, 3).forEach((r) => {
            if (!r || !String(r.content || r.text || '').trim()) return;
            if ((targetP.comments.length + 1) >= cap) return;
            targetP.comments.push({
              id: uid('fc'),
              author: String(r.author || '名無しのさん').slice(0, 18),
              text: String(r.content || r.text || '').trim(),
              time: nowHM()
            });
          });
          if ((targetP.comments.length + 1) >= cap) targetP.closed = true;
        });

        if (openOldPosts.length) {
          const rDel = Math.random();
          if (rDel < 0.06) {
            const delTarget = openOldPosts[Math.floor(Math.random() * openOldPosts.length)];
            if (delTarget) A.state.forumPosts = A.state.forumPosts.filter((p) => p.id !== delTarget.id);
          } else if (rDel < 0.16) {
            const withReplies = openOldPosts.filter((p) => Array.isArray(p.comments) && p.comments.length > 0);
            if (withReplies.length) {
              const rTarget = withReplies[Math.floor(Math.random() * withReplies.length)];
              const rmIdx = Math.floor(Math.random() * rTarget.comments.length);
              rTarget.comments.splice(rmIdx, 1);
            }
          }
        }

        A.saveState();
        if (!silent) toast(`已刷新 ${Math.min(2, postsArr.length)} 条新帖`);
        return true;
      } catch (_) {
        if (!silent) toast('生成结果解析失败，请重试');
        return false;
      } finally {
        A.clearAiTask('forum_posts', ctrl);
        forumAiGenerating = false;
        if (!silent) renderNetForumSubView();
      }
    };

    const joinForumGroupInvite = (postObj) => {
      const inv = postObj?.groupInvite;
      if (!inv || !Array.isArray(inv.members) || !inv.members.length) return;
      if (inv.joined && inv.groupId && (A.state.groupChats || []).some((g) => g.id === inv.groupId)) {
        A.openSubView('messages', { charId: inv.groupId });
        return;
      }
      const u = A.getCurrentUser();
      const gid = uid('grp');
      if (!Array.isArray(A.state.npcs)) A.state.npcs = [];
      if (!Array.isArray(A.state.groupChats)) A.state.groupChats = [];
      const createdNpcs = [];
      const admins = [];
      inv.members.forEach((m, idx) => {
        const nid = uid('npc');
        const npcObj = {
          id: nid,
          name: m.name,
          avatar: '',
          world: inv.groupName || '论坛同好群',
          role: m.role || (idx === 0 ? '群主' : '群友'),
          gender: m.gender || '',
          persona: m.persona || '热心网友',
          addedToContacts: false,
          contactDeleted: false
        };
        A.state.npcs.push(npcObj);
        createdNpcs.push(npcObj);
        if (m.isOwner || idx === 0) admins.push(nid);
      });
      const ownerObj = createdNpcs[0];
      const gChat = {
        id: gid,
        groupName: inv.groupName || '同好交流群',
        groupAvatar: '',
        groupNotice: inv.groupTheme || '',
        memberIds: [],
        npcs: createdNpcs,
        isExternalGroup: true,
        groupOwnerId: ownerObj?.id || '',
        groupOwnerName: ownerObj?.name || '群主',
        groupAdmins: admins,
        mutedMembers: [],
        memberSpecialTags: ownerObj ? { [ownerObj.id]: '群主' } : {},
        showGroupLevels: false,
        levelTierNames: ['初来乍到', '活跃群友', '冒泡达人', '传说话痨'],
        updatedAt: Date.now()
      };
      A.state.groupChats.unshift(gChat);
      const gList = getChatListFor(gid);
      gList.push({ id: uid('m'), role: 'system', type: 'system', content: `${u?.name || '你'} 通过论坛招新帖加入了「${gChat.groupName}」`, time: nowHM(), ts: Date.now() });
      if (ownerObj && inv.welcomeMsg) {
        gList.push({ id: uid('m'), role: 'assistant', senderCharId: ownerObj.id, senderNpcName: ownerObj.name, type: 'text', content: inv.welcomeMsg, time: nowHM(), ts: Date.now() });
      }
      inv.joined = true;
      inv.groupId = gid;
      A.saveState();
      toast(`已加入群聊「${gChat.groupName}」`);
      A.openSubView('messages', { charId: gid });
    };

    const generateReplyAI = async (p) => {
      if (!p) return;
      if (forumAiGenerating) {
        A.toggleAiTask('forum_reply', '已打断生成跟帖');
        return;
      }
      if (!A.state.api?.url || !A.state.api?.key) {
        return toast('请先在设置里配置 API 接口');
      }
      const ctrl = A.toggleAiTask('forum_reply');
      if (!ctrl) return;
      forumAiGenerating = true;
      renderNetForumSubView();
      try {
        const recent = (p.comments || []).slice(-4).map((c, i) => `${(p.comments.length - Math.min(4, p.comments.length)) + i + 2}楼 ${c.author}: ${c.text}`).join('\n');
        const sys = '你是日本2ch/5ch风格匿名BBS跟帖网友，回复简短真实、有真人感和网感，可使用 >>N 引用楼层，严格返回JSON数组，不要markdown代码块。';
        const res = await A.callAI(sys, [{ role: 'user', content: `帖子版块：${p.board}\n1楼标题：${p.title}\n1楼正文：${p.body}\n${recent ? `近期楼层：\n${recent}\n` : ''}请生成 2 条自然接梗的匿名跟帖回复，格式：[{"author":"匿名网名","text":"回复内容"}]` }], 380, { signal: ctrl.signal, pxAnim: true });
        if (res.aborted) return;
        if (!res.ok || !res.text) {
          toast(res.error || '跟帖生成失败');
          return;
        }
        const raw = res.text.replace(/```json|```/gi, '').trim();
        const match = raw.match(/\[[\s\S]*\]/);
        const arr = JSON.parse(match ? match[0] : raw);
        if (Array.isArray(arr) && arr.length) {
          if (!Array.isArray(p.comments)) p.comments = [];
          arr.slice(0, 3).forEach((c) => {
            if (!c || !c.text) return;
            p.comments.push({
              id: uid('fc'),
              author: String(c.author || '名無しのさん').slice(0, 18),
              text: String(c.text || '').trim(),
              time: nowHM()
            });
          });
          A.saveState();
          toast('已刷新楼层回复');
        }
      } catch (_) {
        toast('跟帖解析失败');
      } finally {
        forumAiGenerating = false;
        renderNetForumSubView();
      }
    };

    const openPostEditModal = (p) => {
      if (!p) return;
      openModal(`
        <h3>编辑帖子内容</h3>
        <div class="field"><label>版块</label>
          <select id="fpEditBoardSel">${boardOptionsHtml(p.board || boardNames[0])}</select>
        </div>
        <div class="field"><label>标题</label><input id="fpEditTitleInp" value="${escapeAttr(p.title || '')}"></div>
        <div class="field"><label>发帖人署名</label><input id="fpEditAuthorInp" value="${escapeAttr(p.author || '名無しのさん')}"></div>
        <div class="field"><label>正文</label><textarea id="fpEditBodyInp" rows="5">${escapeHtml(p.body || '')}</textarea></div>
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn danger" id="fpEditDelBtn">删除帖子</button>
          <button type="button" class="btn accent" id="fpEditSaveBtn">保存修改</button>
        </div>
      `);
      $('#fpEditSaveBtn').onclick = () => {
        const title = $('#fpEditTitleInp').value.trim();
        const body = $('#fpEditBodyInp').value.trim();
        if (!title && !body) return toast('标题和正文不能同时为空');
        p.board = $('#fpEditBoardSel').value;
        p.title = title || '无题';
        p.author = $('#fpEditAuthorInp').value.trim() || '名無しのさん';
        p.body = body;
        p.edited = true;
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('帖子已更新');
      };
      $('#fpEditDelBtn').onclick = () => {
        A.state.forumPosts = A.state.forumPosts.filter((x) => x.id !== p.id);
        A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== p.id);
        if (forumActivePostId === p.id) forumActivePostId = '';
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('已删除帖子');
      };
    };

    const openReplyEditModal = (p, idx) => {
      if (!p || !Array.isArray(p.comments) || !p.comments[idx]) return;
      const c = p.comments[idx];
      openModal(`
        <h3>编辑第 ${idx + 2} 楼回复</h3>
        <div class="field"><label>署名</label><input id="fcEditAuthorInp" value="${escapeAttr(c.author || '名無しのさん')}"></div>
        <div class="field"><label>内容</label><textarea id="fcEditBodyInp" rows="4">${escapeHtml(c.text || '')}</textarea></div>
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn danger" id="fcEditDelBtn">删除回复</button>
          <button type="button" class="btn accent" id="fcEditSaveBtn">保存</button>
        </div>
      `);
      $('#fcEditSaveBtn').onclick = () => {
        const text = $('#fcEditBodyInp').value.trim();
        if (!text) return toast('回复内容不能为空');
        c.author = $('#fcEditAuthorInp').value.trim() || '名無しのさん';
        c.text = text;
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('回复已更新');
      };
      $('#fcEditDelBtn').onclick = () => {
        p.comments.splice(idx, 1);
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('已删除该条回复');
      };
    };

    const openNewBoardModal = () => {
      openModal(`
        <h3>新設板 (创建新版块)</h3>
        <div class="field"><label>版块名称</label><input id="nbNameInp" maxlength="10" placeholder="例：深夜食堂 / 游戏讨论 / 校园怪谈"></div>
        <div class="field"><label>版块副标题（4字以内）</label><input id="nbSubInp" maxlength="8" placeholder="例：夜宵闲聊"></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn" id="nbCancelBtn">取消</button>
          <button type="button" class="btn accent" id="nbCreateBtn">创建版块</button>
        </div>
      `);
      $('#nbCancelBtn').onclick = closeModal;
      $('#nbCreateBtn').onclick = () => {
        const name = $('#nbNameInp').value.trim();
        const sub = $('#nbSubInp').value.trim() || '自由討論';
        if (!name) return toast('请输入版块名称');
        if (name === '全部' || boardNames.includes(name)) return toast('该版块已存在');
        A.state.forumBoards.push({ id: uid('fb'), name, sub, builtin: false });
        forumBoardFilter = name;
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast(`已创建版块「${name}」`);
      };
    };

    const openForumPostActions = (p) => {
      if (!p) return;
      const previewText = `${p.title || '无题'}\n${p.body || ''}`.trim();
      openModal(`
        <div class="msg-act-sheet-preview">${escapeHtml(previewText.slice(0, 140))}</div>
        <button type="button" class="msg-act-row" id="faOpen"><span>进入楼层串</span><svg viewBox="0 0 24 24"><path d="M5 12h14M13 5l7 7-7 7"/></svg></button>
        <button type="button" class="msg-act-row" id="faReply"><span>回复</span><svg viewBox="0 0 24 24"><path d="M3 15v-3a9 9 0 0 1 9-9h7l-7 7M3 15l4 4"/><path d="M3 15h6"/></svg></button>
        <button type="button" class="msg-act-row" id="faCopy"><span>复制帖子内容</span><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
        <button type="button" class="msg-act-row" id="faEdit"><span>编辑帖子</span><svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
        <button type="button" class="msg-act-row" id="faSave"><span>${savedSet.has(p.id) ? '取消收藏' : '收藏帖子'}</span><svg viewBox="0 0 24 24"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></button>
        <button type="button" class="msg-act-row danger" id="faDelete"><span>删除帖子</span><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
      `, true, 'sheet');
      $('#faOpen').onclick = () => { closeModal(); forumActivePostId = p.id; renderNetForumSubView(); };
      $('#faReply').onclick = () => {
        openModal(`
          <h3>回复「${escapeHtml((p.title || '').slice(0, 18))}」</h3>
          <div class="field"><textarea id="fpSheetReplyInp" rows="3" placeholder="例：>>1 同感ですw"></textarea></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="fpSheetReplyCancel">取消</button>
            <button type="button" class="btn accent" id="fpSheetReplySend">发送回复</button>
          </div>
        `);
        $('#fpSheetReplyCancel').onclick = closeModal;
        $('#fpSheetReplySend').onclick = () => {
          const txt = $('#fpSheetReplyInp').value.trim();
          if (!txt) return;
          if (!Array.isArray(p.comments)) p.comments = [];
          p.comments.push({ id: uid('fc'), author: A.getCurrentUser()?.name || '名無しのさん', text: txt, time: nowHM() });
          A.saveState();
          closeModal();
          renderNetForumSubView();
        };
      };
      $('#faCopy').onclick = () => {
        navigator.clipboard?.writeText(previewText).catch(() => {});
        closeModal();
        toast('已复制帖子内容');
      };
      $('#faEdit').onclick = () => openPostEditModal(p);
      $('#faSave').onclick = () => {
        if (savedSet.has(p.id)) A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== p.id);
        else A.state.forumSavedIds.unshift(p.id);
        A.saveState();
        closeModal();
        renderNetForumSubView();
      };
      $('#faDelete').onclick = () => {
        A.state.forumPosts = A.state.forumPosts.filter((x) => x.id !== p.id);
        A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== p.id);
        if (forumActivePostId === p.id) forumActivePostId = '';
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('已删除帖子');
      };
    };

    const openForumFloorActions = (p, floorNo, cmtIdx = -1) => {
      if (!p) return;
      const isOp = floorNo === 1 || cmtIdx < 0;
      const c = isOp ? null : p.comments?.[cmtIdx];
      const txt = isOp ? `${p.title || '无题'}\n${p.body || ''}`.trim() : (c?.text || '');
      openModal(`
        <div class="msg-act-sheet-preview">#${floorNo} · ${escapeHtml(txt.slice(0, 120))}</div>
        <button type="button" class="msg-act-row" id="ffReply"><span>回复 >>${floorNo}</span><svg viewBox="0 0 24 24"><path d="M3 15v-3a9 9 0 0 1 9-9h7l-7 7M3 15l4 4"/><path d="M3 15h6"/></svg></button>
        <button type="button" class="msg-act-row" id="ffCopy"><span>复制楼层内容</span><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
        <button type="button" class="msg-act-row" id="ffEdit"><span>${isOp ? '编辑主楼' : '编辑回复'}</span><svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
        <button type="button" class="msg-act-row danger" id="ffDelete"><span>${isOp ? '删除整串帖子' : '删除此楼回复'}</span><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
      `, true, 'sheet');
      $('#ffReply').onclick = () => {
        closeModal();
        const inp = $('#bbsQuickReplyInp');
        if (inp) {
          inp.value = `${inp.value ? inp.value + ' ' : ''}>>${floorNo} `;
          inp.focus();
        }
      };
      $('#ffCopy').onclick = () => {
        navigator.clipboard?.writeText(txt).catch(() => {});
        closeModal();
        toast('已复制');
      };
      $('#ffEdit').onclick = () => {
        if (isOp) openPostEditModal(p);
        else openReplyEditModal(p, cmtIdx);
      };
      $('#ffDelete').onclick = () => {
        if (isOp) {
          A.state.forumPosts = A.state.forumPosts.filter((x) => x.id !== p.id);
          A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== p.id);
          forumActivePostId = '';
        } else if (Array.isArray(p.comments)) {
          p.comments.splice(cmtIdx, 1);
        }
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('已删除');
      };
    };

    const bindLongPress = (container, selector, onFire) => {
      if (!container) return;
      let timer = null;
      let fired = false;
      const clear = () => { clearTimeout(timer); timer = null; };
      container.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, textarea, select, [data-jump-floor]')) return;
        const target = e.target.closest(selector);
        if (!target) return;
        fired = false;
        clear();
        timer = setTimeout(() => {
          timer = null;
          fired = true;
          onFire(target);
        }, 440);
      });
      container.addEventListener('pointerup', clear);
      container.addEventListener('pointermove', clear);
      container.addEventListener('pointercancel', clear);
      container.addEventListener('contextmenu', (e) => {
        const target = e.target.closest(selector);
        if (!target) return;
        e.preventDefault();
        onFire(target);
      });
      container.addEventListener('click', (e) => {
        if (fired) { fired = false; e.stopPropagation(); e.preventDefault(); }
      }, true);
    };

    const activePost = forumActivePostId ? allPosts.find((p) => p.id === forumActivePostId) : null;
    if (activePost) {
      const replies = Array.isArray(activePost.comments) ? activePost.comments : [];
      $('#svBody').innerHTML = `
        <div class="nethub-forum-shell bbs-thread-detail">
          <div class="bbs-toolbar-row">
            <button type="button" class="bbs-px-btn" id="bbsBackListBtn">◀ 返回版面</button>
            <span style="font-size:10px;color:var(--ink-3);font-family:ui-monospace,monospace;">/${escapeHtml(activePost.board || '闲聊茶水')}/ · ${replies.length + 1} レス</span>
            <button type="button" class="bbs-px-btn accent" id="bbsDetailAiReplyBtn" style="margin-left:auto;">${pxIcons.spark} ${forumAiGenerating ? '停止' : '刷跟帖'}</button>
            <button type="button" class="bbs-px-btn ${savedSet.has(activePost.id) ? 'active' : ''}" id="bbsDetailSaveBtn">${pxIcons.star} ${savedSet.has(activePost.id) ? '済' : '收藏'}</button>
          </div>
          <div class="bbs-thread-head">
            <div style="display:flex;align-items:center;gap:5px;font-size:10px;color:var(--ink-3);font-family:ui-monospace,monospace;">
              ${pxIcons.pin}
              <span>スレッド #${escapeHtml(String(allPosts.indexOf(activePost) + 1).padStart(3, '0'))}</span>
              <span>·</span>
              <span>${escapeHtml(activePost.time || '')}</span>
              ${activePost.edited ? '<span>· 已编辑</span>' : ''}
            </div>
            <div class="bbs-post-title" style="cursor:default;">${escapeHtml(activePost.title || '无题')}</div>
            <div class="nethub-forum-acts" style="padding-top:3px;">
              <button type="button" class="${activePost.liked ? 'is-on' : ''}" data-flike="${escapeAttr(activePost.id)}">${activePost.liked ? pxIcons.heartOn : pxIcons.heartOff} いいね ${activePost.likes || 0}</button>
              <button type="button" id="bbsDetailCmtJump">${pxIcons.reply} レス ${replies.length}</button>
              <button type="button" id="bbsDetailCopyBtn">${pxIcons.mail} 复制</button>
              <button type="button" id="bbsDetailEditBtn">${pxIcons.pen} 编辑</button>
              <button type="button" style="margin-left:auto;color:var(--danger);" data-fdel="${escapeAttr(activePost.id)}">削除</button>
            </div>
          </div>
          <div class="bbs-floor-stream" id="bbsFloorStream">
            <div class="bbs-floor-card is-op" data-floor-no="1" data-cmt-idx="-1">
              <div class="bbs-floor-meta">
                <span class="bbs-floor-num" data-quote-no="1">1</span>
                <span>名前：</span>
                <span class="bbs-post-author">${escapeHtml(activePost.author || '名無しのさん')}</span>
                <span>${escapeHtml(activePost.time || '')}</span>
                <span class="bbs-post-id">${escapeHtml(makeTrip(activePost))}</span>
                <span class="bbs-act-mini">
                  <button type="button" class="bbs-inline-act" data-fl-edit="1" data-cmt-idx="-1">编</button>
                  <button type="button" class="bbs-inline-act" data-fl-copy="1" data-cmt-idx="-1">复</button>
                </span>
              </div>
              <div class="bbs-floor-body">${formatAnchors(activePost.body || '')}</div>
              ${activePost.groupInvite ? `
                <div style="margin-top:8px;padding:8px 10px;border:1px solid var(--accent);border-radius:8px;background:var(--accent-soft);display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <div style="min-width:0;">
                    <div style="font-size:11.5px;font-weight:700;color:var(--ink);">招新小群：${escapeHtml(activePost.groupInvite.groupName || '同好群')}</div>
                    <div class="muted" style="font-size:10.5px;">${escapeHtml(activePost.groupInvite.groupTheme || `${(activePost.groupInvite.members || []).length} 位成员在线`)}</div>
                  </div>
                  <button type="button" class="bbs-px-btn accent" id="bbsJoinGroupInviteBtn">${activePost.groupInvite.joined ? '去群聊' : '申请进群'}</button>
                </div>
              ` : ''}
            </div>
            ${replies.map((c, idx) => `
              <div class="bbs-floor-card" data-floor-no="${idx + 2}" data-cmt-idx="${idx}">
                <div class="bbs-floor-meta">
                  <span class="bbs-floor-num" data-quote-no="${idx + 2}">${idx + 2}</span>
                  <span>名前：</span>
                  <span class="bbs-post-author">${escapeHtml(c.author || '名無しのさん')}</span>
                  ${c.sage ? '<span class="bbs-sage-tag">sage</span>' : ''}
                  <span>${escapeHtml(c.time || activePost.time || '')}</span>
                  <span class="bbs-post-id">${escapeHtml(c.trip || makeTrip({ id: `${activePost.id}_${idx}` }))}</span>
                  <span class="bbs-act-mini">
                    <button type="button" class="bbs-inline-act" data-fl-edit="${idx + 2}" data-cmt-idx="${idx}">编</button>
                    <button type="button" class="bbs-inline-act danger" data-fl-del="${idx}">删</button>
                  </span>
                </div>
                <div class="bbs-floor-body">${formatAnchors(c.text || '')}</div>
              </div>
            `).join('')}
          </div>
          <div class="bbs-quick-reply">
            <button type="button" class="bbs-px-btn" id="bbsSageToggleBtn" title="sage 不顶贴">sage</button>
            <input id="bbsQuickReplyInp" placeholder="書き込み (长按楼层可回复/复制/编辑/删)">
            <button type="button" class="bbs-px-btn accent" id="bbsQuickReplySend">${pxIcons.pen} 書き込む</button>
          </div>
          <div class="bbs-foot-status">
            <span>2th.sc · read.cgi</span>
            <span>点击 &gt;&gt;N 跳转 · 长按楼层操作</span>
          </div>
        </div>
      `;

      let useSage = false;
      $('#bbsSageToggleBtn').onclick = () => {
        useSage = !useSage;
        $('#bbsSageToggleBtn').classList.toggle('active', useSage);
      };
      $('#bbsBackListBtn').onclick = () => { forumActivePostId = ''; renderNetForumSubView(); };
      $('#bbsDetailEditBtn').onclick = () => openPostEditModal(activePost);
      if ($('#bbsJoinGroupInviteBtn')) $('#bbsJoinGroupInviteBtn').onclick = () => joinForumGroupInvite(activePost);
      $('#bbsDetailAiReplyBtn').onclick = () => generateReplyAI(activePost);
      $('#bbsDetailCopyBtn').onclick = () => {
        navigator.clipboard?.writeText(`${activePost.title || ''}\n${activePost.body || ''}`.trim()).catch(() => {});
        toast('已复制主楼内容');
      };
      $('#bbsDetailSaveBtn').onclick = () => {
        if (savedSet.has(activePost.id)) A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== activePost.id);
        else A.state.forumSavedIds.unshift(activePost.id);
        A.saveState();
        renderNetForumSubView();
      };
      if ($('#bbsDetailCmtJump')) $('#bbsDetailCmtJump').onclick = () => $('#bbsQuickReplyInp')?.focus();
      $$('[data-quote-no]', $('#svBody')).forEach((el) => {
        el.onclick = () => {
          const inp = $('#bbsQuickReplyInp');
          if (!inp) return;
          inp.value = `${inp.value ? inp.value + ' ' : ''}>>${el.dataset.quoteNo} `;
          inp.focus();
        };
      });
      $$('[data-jump-floor]', $('#svBody')).forEach((el) => {
        el.onclick = () => {
          const targetFloor = $(`.bbs-floor-card[data-floor-no="${el.dataset.jumpFloor}"]`, $('#bbsFloorStream'));
          if (!targetFloor) return toast(`未找到第 ${el.dataset.jumpFloor} 楼`);
          targetFloor.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetFloor.classList.remove('is-flash');
          void targetFloor.offsetWidth;
          targetFloor.classList.add('is-flash');
        };
      });
      $$('[data-fl-edit]', $('#svBody')).forEach((b) => {
        b.onclick = () => {
          const idx = parseInt(b.dataset.cmtIdx, 10);
          if (idx < 0) openPostEditModal(activePost);
          else openReplyEditModal(activePost, idx);
        };
      });
      $$('[data-fl-copy]', $('#svBody')).forEach((b) => {
        b.onclick = () => {
          const idx = parseInt(b.dataset.cmtIdx, 10);
          const txt = idx < 0 ? `${activePost.title || ''}\n${activePost.body || ''}`.trim() : (activePost.comments?.[idx]?.text || '');
          navigator.clipboard?.writeText(txt).catch(() => {});
          toast('已复制');
        };
      });
      $$('[data-fl-del]', $('#svBody')).forEach((b) => {
        b.onclick = () => {
          const idx = parseInt(b.dataset.flDel, 10);
          if (!Number.isFinite(idx) || idx < 0) return;
          activePost.comments.splice(idx, 1);
          A.saveState();
          renderNetForumSubView();
          toast('已删除该条回复');
        };
      });
      bindLongPress($('#bbsFloorStream'), '.bbs-floor-card', (card) => {
        const floorNo = parseInt(card.dataset.floorNo, 10) || 1;
        const cmtIdx = parseInt(card.dataset.cmtIdx, 10);
        openForumFloorActions(activePost, floorNo, cmtIdx);
      });

      const sendQuick = () => {
        const txt = $('#bbsQuickReplyInp')?.value.trim();
        if (!txt) return;
        if (!Array.isArray(activePost.comments)) activePost.comments = [];
        activePost.comments.push({ id: uid('fc'), author: A.getCurrentUser()?.name || '名無しのさん', text: txt, time: nowHM(), sage: useSage });
        A.saveState();
        renderNetForumSubView();
      };
      $('#bbsQuickReplySend').onclick = sendQuick;
      $('#bbsQuickReplyInp').onkeydown = (e) => { if (e.key === 'Enter') sendQuick(); };
      $$('[data-flike]', $('#svBody')).forEach((b) => {
        b.onclick = () => {
          activePost.liked = !activePost.liked;
          activePost.likes = Math.max(0, (activePost.likes || 0) + (activePost.liked ? 1 : -1));
          A.saveState();
          renderNetForumSubView();
        };
      });
      $$('[data-fdel]', $('#svBody')).forEach((b) => {
        b.onclick = () => {
          A.state.forumPosts = A.state.forumPosts.filter((x) => x.id !== activePost.id);
          A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== activePost.id);
          forumActivePostId = '';
          A.saveState();
          renderNetForumSubView();
          toast('已删除帖子');
        };
      });
      return;
    }

    let list = allPosts.filter((p) => forumBoardFilter === '全部' || (p.board || '闲聊茶水') === forumBoardFilter);
    if (forumOnlySaved) {
      list = list.filter((p) => savedSet.has(p.id));
    }
    if (ql) {
      list = list.filter((p) => `${p.title || ''} ${p.body || ''} ${p.author || ''}`.toLowerCase().includes(ql));
    }
    if (forumSortMode === 'hot') {
      list = list.slice().sort((a, b) => ((b.comments?.length || 0) * 3 + (b.likes || 0)) - ((a.comments?.length || 0) * 3 + (a.likes || 0)));
    }
    const totalRes = allPosts.reduce((s, p) => s + 1 + (p.comments?.length || 0), 0);

    $('#svBody').innerHTML = `
      <div class="nethub-forum-shell">
        <div class="bbs-banner-box">
          <div class="bbs-banner-top">
            <div class="bbs-logo-row">
              ${pxIcons.logo}
              <span>2thちゃんねる</span>
              <span class="bbs-logo-tag">BBS v2.4</span>
            </div>
            <div class="bbs-stat-strip">
              <span>${pxIcons.spark} ${allPosts.length}スレ</span>
              <span>/</span>
              <span>${totalRes}レス</span>
            </div>
          </div>
          <div class="bbs-marquee-row">
            ${pxIcons.mail}
            <span class="bbs-marquee-txt">公告：深夜水楼请保持友善交流 · 长按帖子可回复/复制/编辑/删除 · 点击「刷新」获取新串</span>
          </div>
        </div>

        <div class="bbs-board-bar">
          ${boards.map((b) => {
            const cnt = b === '全部' ? allPosts.length : allPosts.filter((p) => (p.board || '闲聊茶水') === b).length;
            const bObj = boardObjs.find((x) => x.name === b);
            const canDel = bObj && !bObj.builtin;
            return `<div class="bbs-board-tab ${forumBoardFilter === b ? 'active' : ''}" data-fboard="${escapeAttr(b)}">${boardIconMap[b] || pxIcons.folder}<span>${escapeHtml(b)}</span><span class="bbs-board-cnt">(${cnt})</span>${canDel ? `<button type="button" class="bbs-board-del" data-del-board="${escapeAttr(bObj.id)}" title="删除板块">×</button>` : ''}</div>`;
          }).join('')}
          <button type="button" class="bbs-board-tab add-board" id="bbsAddBoardBtn">+ 新板</button>
        </div>

        <div class="bbs-toolbar-row">
          <input class="bbs-search-inp" id="bbsSearchInp" placeholder="検索スレタイ / キーワード…" value="${escapeAttr(forumSearchQuery)}">
          <button type="button" class="bbs-px-btn" id="bbsSearchBtn" title="搜索">${pxIcons.search}</button>
          <button type="button" class="bbs-px-btn ${forumSortMode === 'hot' ? 'active' : ''}" data-fsort="hot">勢い</button>
          <button type="button" class="bbs-px-btn ${forumSortMode === 'new' ? 'active' : ''}" data-fsort="new">新着</button>
          <button type="button" class="bbs-px-btn ${forumOnlySaved ? 'active' : ''}" id="bbsSavedFilterBtn" title="只看收藏">${pxIcons.star}</button>
          <button type="button" class="bbs-px-btn" id="bbsLoreBookBtn" title="论坛世界书">書</button>
          <button type="button" class="bbs-px-btn accent" id="bbsAiGenBtn">${pxIcons.spark} ${forumAiGenerating ? '停止' : '刷新'}</button>
          <button type="button" class="bbs-px-btn accent" id="forumNewPostBtn">${pxIcons.pen} 新スレ</button>
        </div>

        ${(ql || forumOnlySaved) ? `
          <div class="bbs-filter-bar">
            <span>筛选中：${forumOnlySaved ? '仅看已收藏 ' : ''}${ql ? `关键词「${escapeHtml(forumSearchQuery.trim())}」` : ''}（${list.length} 件）</span>
            <button type="button" class="bbs-px-btn" id="bbsClearFilterBtn">重置</button>
          </div>
        ` : ''}

        <div class="bbs-index-box">
          <div class="bbs-sec-hd">
            <span>${pxIcons.pin} スレッド一覧 (INDEX)</span>
            <small>${list.length} 件表示</small>
          </div>
          <div class="bbs-index-grid">
            ${list.length ? list.map((p, idx) => `
              <button type="button" class="bbs-index-row" data-open-thread="${escapeAttr(p.id)}">
                <span class="bbs-idx-no">${String(idx + 1).padStart(2, '0')}:</span>
                <span class="bbs-idx-title">${escapeHtml(p.title || '无题')}</span>
                <span class="bbs-idx-meta">(${(p.comments || []).length + 1}) ★${p.likes || 0}</span>
              </button>
            `).join('') : '<div style="padding:8px;text-align:center;font-size:10.5px;color:var(--ink-3);">暂无帖子 · 点「刷新」或「新スレ」获取内容</div>'}
          </div>
        </div>

        <div class="bbs-rules-strip">
          ${boardObjs.slice(0, 3).map((bObj) => `
            <div class="bbs-rule-cell" data-fboard="${escapeAttr(bObj.name)}" style="cursor:pointer;">${boardIconMap[bObj.name] || pxIcons.folder}<div><strong>${escapeHtml(bObj.name)}</strong><span>${escapeHtml(bObj.sub || '自由討論')}</span></div></div>
          `).join('')}
        </div>

        <div class="bbs-thread-stream" id="bbsThreadStream">
          ${list.length ? list.map((p, idx) => {
            const cmts = Array.isArray(p.comments) ? p.comments : [];
            return `
              <article class="nethub-forum-post" data-post-id="${escapeAttr(p.id)}">
                <div class="nethub-forum-head">
                  <span class="bbs-post-no">#${idx + 1}</span>
                  <span class="bbs-post-board">${escapeHtml(p.board || '闲聊茶水')}</span>
                  <span class="bbs-post-author">${escapeHtml(p.author || '名無しのさん')}</span>
                  <span class="bbs-post-id">${escapeHtml(makeTrip(p))}</span>
                  <span class="bbs-post-time">${escapeHtml(p.time || '')}${p.edited ? ' · 編' : ''}</span>
                </div>
                <div class="bbs-post-title" data-open-thread="${escapeAttr(p.id)}">${pxIcons.folder}<span>${escapeHtml(p.title || '无题')}</span></div>
                <div class="bbs-post-body">${formatAnchors(p.body || '')}</div>
                ${cmts.length ? `
                  <div class="bbs-res-list">
                    ${cmts.slice(-3).map((c, ci) => `
                      <div class="bbs-res-item">
                        <div class="bbs-res-head">${cmts.length - Math.min(3, cmts.length) + ci + 2} 名前：<strong>${escapeHtml(c.author || '匿名')}</strong> ${escapeHtml(c.time || '')}</div>
                        <div>${formatAnchors(c.text || '')}</div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                <div class="nethub-forum-acts">
                  <button type="button" class="${p.liked ? 'is-on' : ''}" data-flike="${escapeAttr(p.id)}">${p.liked ? pxIcons.heartOn : pxIcons.heartOff} ${p.likes || 0}</button>
                  <button type="button" class="${savedSet.has(p.id) ? 'is-on' : ''}" data-fsave="${escapeAttr(p.id)}">${pxIcons.floppy} ${savedSet.has(p.id) ? '済' : '保存'}</button>
                  <button type="button" data-fcmt="${escapeAttr(p.id)}">${pxIcons.reply} レス ${cmts.length}</button>
                  <button type="button" data-open-thread="${escapeAttr(p.id)}">全${cmts.length + 1}件 ›</button>
                  <button type="button" style="margin-left:auto;color:var(--danger);" data-fdel="${escapeAttr(p.id)}">削除</button>
                </div>
              </article>
            `;
          }).join('') : '<div class="empty">当前版面暂无帖子，点击上方「刷新」获取帖子或「新スレ」手动发帖</div>'}
        </div>

        <div class="bbs-foot-status">
          <span>2th.sc · ${escapeHtml(forumBoardFilter)}</span>
          <span>长按帖子可回复/复制/编辑/删除</span>
        </div>
      </div>
    `;

    $$('[data-del-board]', $('#svBody')).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const bid = btn.dataset.delBoard;
        const target = A.state.forumBoards.find((x) => x.id === bid);
        if (!target || target.builtin) return;
        askConfirm(`删除版块「${target.name}」？（该版块下的帖子将保留在「全部」中）`, () => {
          A.state.forumBoards = A.state.forumBoards.filter((x) => x.id !== bid);
          if (forumBoardFilter === target.name) forumBoardFilter = '全部';
          A.saveState();
          renderNetForumSubView();
          toast('已删除版块');
        }, '删除');
      };
    });
    if ($('#bbsAddBoardBtn')) $('#bbsAddBoardBtn').onclick = openNewBoardModal;
    if ($('#bbsLoreBookBtn')) $('#bbsLoreBookBtn').onclick = openForumLoreMountModal;
    if ($('#bbsAiGenBtn')) $('#bbsAiGenBtn').onclick = () => generateForumPostsAI();

    bindLongPress($('#bbsThreadStream'), '.nethub-forum-post', (card) => {
      const p = A.state.forumPosts.find((x) => x.id === card.dataset.postId);
      if (p) openForumPostActions(p);
    });

    $$('[data-fboard]', $('#svBody')).forEach((b) => {
      b.onclick = (e) => {
        if (e.target.closest('[data-del-board]')) return;
        forumBoardFilter = b.dataset.fboard;
        renderNetForumSubView();
      };
    });
    $$('[data-fsort]', $('#svBody')).forEach((b) => {
      b.onclick = () => { forumSortMode = b.dataset.fsort; renderNetForumSubView(); };
    });
    if ($('#bbsSavedFilterBtn')) {
      $('#bbsSavedFilterBtn').onclick = () => { forumOnlySaved = !forumOnlySaved; renderNetForumSubView(); };
    }
    if ($('#bbsClearFilterBtn')) {
      $('#bbsClearFilterBtn').onclick = () => { forumSearchQuery = ''; forumOnlySaved = false; renderNetForumSubView(); };
    }
    if ($('#bbsSearchInp')) {
      $('#bbsSearchInp').oninput = (e) => {
        forumSearchQuery = e.target.value;
      };
      $('#bbsSearchInp').onkeydown = (e) => {
        if (e.key === 'Enter') renderNetForumSubView();
      };
    }
    if ($('#bbsSearchBtn')) {
      $('#bbsSearchBtn').onclick = () => {
        forumSearchQuery = $('#bbsSearchInp')?.value || '';
        renderNetForumSubView();
      };
    }
    $$('[data-open-thread]', $('#svBody')).forEach((b) => {
      b.onclick = () => { forumActivePostId = b.dataset.openThread; renderNetForumSubView(); };
    });
    $$('[data-jump-floor]', $('#svBody')).forEach((el) => {
      el.onclick = (e) => {
        const card = e.target.closest('.nethub-forum-post');
        if (card?.dataset?.postId) {
          forumActivePostId = card.dataset.postId;
          renderNetForumSubView();
        }
      };
    });
    $('#forumNewPostBtn').onclick = () => {
      const u = A.getCurrentUser();
      const defaultBoard = forumBoardFilter !== '全部' ? forumBoardFilter : (boardNames[0] || '闲聊茶水');
      openModal(`
        <h3>新規スレッド作成 (2th掲示板)</h3>
        <div class="field"><label>板を選択</label>
          <select id="fpBoardSel">${boardOptionsHtml(defaultBoard)}</select>
        </div>
        <div class="field"><label>スレッドタイトル</label><input id="fpTitleInp" placeholder="例：【相談】今天发生了一件好笑的事"></div>
        <div class="field"><label>本文</label><textarea id="fpBodyInp" rows="4" placeholder="说点什么…"></textarea></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="fpSendBtn">スレッドを立てる</button>
        </div>
      `);
      $('#fpSendBtn').onclick = () => {
        const title = $('#fpTitleInp').value.trim();
        const body = $('#fpBodyInp').value.trim();
        if (!title && !body) return toast('请输入内容');
        A.state.forumPosts.unshift({
          id: uid('fp'),
          board: $('#fpBoardSel').value,
          author: u?.name || '名無しのさん',
          title: title || '无题',
          body,
          time: `${monthDay()} ${nowHM()}`,
          likes: 0,
          liked: false,
          comments: []
        });
        A.saveState();
        closeModal();
        renderNetForumSubView();
        toast('已发布到 2th掲示板');
      };
    };
    $$('[data-flike]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const p = A.state.forumPosts.find((x) => x.id === b.dataset.flike);
        if (!p) return;
        p.liked = !p.liked;
        p.likes = Math.max(0, (p.likes || 0) + (p.liked ? 1 : -1));
        A.saveState();
        renderNetForumSubView();
      };
    });
    $$('[data-fsave]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.fsave;
        if (savedSet.has(id)) A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== id);
        else A.state.forumSavedIds.unshift(id);
        A.saveState();
        renderNetForumSubView();
      };
    });
    $$('[data-fcmt]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const p = A.state.forumPosts.find((x) => x.id === b.dataset.fcmt);
        if (!p) return;
        openModal(`
          <h3>レスを書き込む</h3>
          <div class="field"><input id="fpCmtInp" placeholder="例：>>1 同感ですw"></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="fpCmtSendBtn">書き込む</button></div>
        `);
        $('#fpCmtSendBtn').onclick = () => {
          const txt = $('#fpCmtInp').value.trim();
          if (!txt) return;
          if (!Array.isArray(p.comments)) p.comments = [];
          p.comments.push({ id: uid('fc'), author: A.getCurrentUser()?.name || '名無しのさん', text: txt, time: nowHM() });
          A.saveState();
          closeModal();
          renderNetForumSubView();
        };
      };
    });
    $$('[data-fdel]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        A.state.forumPosts = A.state.forumPosts.filter((x) => x.id !== b.dataset.fdel);
        A.state.forumSavedIds = A.state.forumSavedIds.filter((x) => x !== b.dataset.fdel);
        A.saveState();
        renderNetForumSubView();
        toast('已删除帖子');
      };
    });
    A._refreshForumSilent = () => generateForumPostsAI('', true);
  }

  let netStickerTab = 'packs';
  let netStickerQuery = '';
  let netStickerManage = false;
  let netStickerOpenPackId = '';
  function renderNetStickersSubView() {
    $('#svRightActions').innerHTML = '';
    if (netStickerTab !== 'packs' && netStickerTab !== 'manage') netStickerTab = 'packs';

    if (!Array.isArray(A.state.stickers)) A.state.stickers = [];
    if (!Array.isArray(A.state.stickerPacks) || !A.state.stickerPacks.length) {
      A.state.stickerPacks = [{ id: 'stk_pack_default', name: '默认表情集', desc: '常用与默认收录' }];
    }
    const packs = A.state.stickerPacks;
    const stickers = A.state.stickers;
    const defaultPackId = packs[0].id;
    stickers.forEach((s) => { if (s && !s.packId) s.packId = defaultPackId; });
    const u = A.getCurrentUser();
    const q = netStickerQuery.trim().toLowerCase();

    const activePack = netStickerOpenPackId ? packs.find((p) => p.id === netStickerOpenPackId) : null;
    if (netStickerOpenPackId && !activePack) netStickerOpenPackId = '';

    if (activePack) {
      const packStickers = stickers.filter((s) => (s.packId || defaultPackId) === activePack.id);
      const shown = packStickers.filter((s) => !q || `${s.desc || s.name || ''} ${s.surface || ''} ${s.moodTags || ''}`.toLowerCase().includes(q));
      $('#svTitleMain').textContent = activePack.name || '表情集';
      if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
      $('#svTitleSub').textContent = `${packStickers.length} STICKERS`;

      $('#svBody').innerHTML = `
        <div class="ns-canvas">
          <input type="file" id="nsStkFileInp" accept="image/*" multiple hidden>

          <section class="ns-pack-head-card">
            <div class="ns-pack-head-top">
              <div class="ns-pack-head-info">
                <div class="ns-pack-title-row">
                  <strong>${escapeHtml(activePack.name || '未命名表情集')}</strong>
                  <button type="button" class="ns-bare-edit" id="nsRenamePackBtn" aria-label="重命名表情集">
                    <svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                  </button>
                </div>
                <div class="ns-pack-sub">${escapeHtml(activePack.desc || '点击右上角导入，或点击贴纸编辑名称与含义')}</div>
              </div>
              <button type="button" class="ns-pill-act" id="nsAddStkBtn">+ 导入</button>
            </div>
            <div class="ns-pack-bar">
              <span>共 ${packStickers.length} 张</span>
              <div class="ns-pack-bar-acts">
                <button type="button" class="ns-link-btn" id="nsCapLinkBtn">链接捕获</button>
                <button type="button" class="ns-link-btn ${netStickerManage ? 'active' : ''}" id="nsPackManageBtn">${netStickerManage ? '完成' : '整理'}</button>
              </div>
            </div>
          </section>

          <div class="ns-search-capsule">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
            <input id="nsStkSearchInp" type="text" value="${escapeAttr(netStickerQuery)}" placeholder="在本表情集中搜索…" />
            ${netStickerQuery ? '<button type="button" class="ns-cap-clear" id="nsStkClrBtn" aria-label="清除">×</button>' : ''}
          </div>

          <section class="ns-grid-card">
            <div class="ns-tile-grid">
              ${shown.map((s) => `
                <div class="ns-tile ${netStickerManage ? 'is-manage' : ''}" data-nstk="${escapeAttr(s.id)}">
                  <div class="ns-tile-box">
                    ${s.image ? `<img src="${escapeAttr(s.image)}" alt="">` : `<span>${escapeHtml((s.desc || '图').slice(0, 4))}</span>`}
                  </div>
                  <div class="ns-tile-lbl">${escapeHtml(s.desc || s.name || '表情包')}</div>
                  ${netStickerManage ? `<button type="button" class="ns-tile-del" data-ndel="${escapeAttr(s.id)}" aria-label="删除">×</button>` : ''}
                </div>
              `).join('')}
              <button type="button" class="ns-tile ns-tile-add" id="nsGridAddBtn" aria-label="上传表情包">
                <div class="ns-tile-box is-dashed">
                  <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
                </div>
                <div class="ns-tile-lbl">添加</div>
              </button>
            </div>
          </section>
        </div>
      `;

      $('#nsAddStkBtn').onclick = () => $('#nsStkFileInp').click();
      $('#nsGridAddBtn').onclick = () => $('#nsStkFileInp').click();
      $('#nsCapLinkBtn').onclick = () => openStickerCaptureModal(() => {
        A.state.stickers.forEach((s) => { if (!s.packId) s.packId = activePack.id; });
        A.saveState();
        renderNetStickersSubView();
      });
      $('#nsPackManageBtn').onclick = () => { netStickerManage = !netStickerManage; renderNetStickersSubView(); };
      $('#nsRenamePackBtn').onclick = () => {
        openModal(`
          <h3>编辑表情集</h3>
          <div class="field"><label>表情集名称</label><input id="nsPackNameInp" maxlength="18" value="${escapeAttr(activePack.name || '')}"></div>
          <div class="field"><label>简短描述</label><input id="nsPackDescInp" maxlength="30" value="${escapeAttr(activePack.desc || '')}" placeholder="例如：日常萌宠 / 反应合集"></div>
          <div class="btn-row" style="justify-content:space-between;">
            ${packs.length > 1 ? '<button type="button" class="btn danger" id="nsPackDelBtn">删除表情集</button>' : '<span></span>'}
            <button type="button" class="btn accent" id="nsPackSaveBtn">保存</button>
          </div>
        `);
        $('#nsPackSaveBtn').onclick = () => {
          activePack.name = $('#nsPackNameInp').value.trim() || '未命名表情集';
          activePack.desc = $('#nsPackDescInp').value.trim();
          A.saveState();
          closeModal();
          renderNetStickersSubView();
        };
        if ($('#nsPackDelBtn')) {
          $('#nsPackDelBtn').onclick = () => {
            const fallbackId = packs.find((p) => p.id !== activePack.id)?.id || '';
            A.state.stickers.forEach((s) => { if (s.packId === activePack.id) s.packId = fallbackId; });
            A.state.stickerPacks = packs.filter((p) => p.id !== activePack.id);
            netStickerOpenPackId = '';
            A.saveState();
            closeModal();
            renderNetStickersSubView();
            toast('已删除表情集');
          };
        }
      };

      if ($('#nsStkSearchInp')) {
        $('#nsStkSearchInp').oninput = (e) => {
          netStickerQuery = e.target.value;
          renderNetStickersSubView();
          const inp = $('#nsStkSearchInp');
          if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        };
      }
      if ($('#nsStkClrBtn')) {
        $('#nsStkClrBtn').onclick = () => { netStickerQuery = ''; renderNetStickersSubView(); };
      }

      $('#nsStkFileInp').onchange = async (e) => {
        const files = Array.from(e.target.files || []);
        if (!files.length) return;
        for (const f of files) {
          const img = await A.readAndCompressImage(f, 520, 0.84, true);
          if (img) {
            A.state.stickers.unshift({
              id: uid('stk'),
              packId: activePack.id,
              image: img,
              desc: f.name.replace(/\.[^.]+$/, '').slice(0, 16) || '表情包',
              surface: '',
              moodTags: ''
            });
          }
        }
        A.saveState();
        renderNetStickersSubView();
        toast(`已导入 ${files.length} 张到「${activePack.name}」`);
      };

      $$('[data-ndel]', $('#svBody')).forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const id = btn.dataset.ndel;
          A.state.stickers = A.state.stickers.filter((x) => x.id !== id);
          A.saveState();
          renderNetStickersSubView();
          toast('已删除表情包');
        };
      });

      let tileDraggedRecently = false;
      const bindTileReorder = () => {
        if (!netStickerManage || q) return;
        const gridEl = $('.ns-tile-grid', $('#svBody'));
        if (!gridEl) return;
        $$('.ns-tile[data-nstk]', gridEl).forEach((tile) => {
          let holdTimer = null;
          let dragging = false;
          let ghost = null;
          let hoverId = '';
          let startX = 0;
          let startY = 0;
          let offX = 0;
          let offY = 0;
          const dragId = tile.dataset.nstk;

          const cleanup = () => {
            clearTimeout(holdTimer);
            holdTimer = null;
            if (ghost) { ghost.remove(); ghost = null; }
            tile.classList.remove('is-dragging');
            $$('.ns-tile.is-drag-over', gridEl).forEach((el) => el.classList.remove('is-drag-over'));
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', finishDrag, true);
            window.removeEventListener('pointercancel', cleanup, true);
            if (dragging) {
              dragging = false;
              tileDraggedRecently = true;
              setTimeout(() => { tileDraggedRecently = false; }, 120);
            }
          };

          const onMove = (ev) => {
            if (!dragging) {
              if (holdTimer && (Math.abs(ev.clientX - startX) > 8 || Math.abs(ev.clientY - startY) > 8)) {
                clearTimeout(holdTimer);
                holdTimer = null;
              }
              return;
            }
            ev.preventDefault();
            if (ghost) {
              ghost.style.left = `${ev.clientX - offX}px`;
              ghost.style.top = `${ev.clientY - offY}px`;
            }
            const gRect = gridEl.getBoundingClientRect();
            if (ev.clientY < gRect.top + 26) gridEl.scrollTop -= 8;
            else if (ev.clientY > gRect.bottom - 26) gridEl.scrollTop += 8;

            if (ghost) ghost.style.display = 'none';
            const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.ns-tile[data-nstk]');
            if (ghost) ghost.style.display = '';
            $$('.ns-tile.is-drag-over', gridEl).forEach((el) => el.classList.remove('is-drag-over'));
            if (under && under.dataset.nstk !== dragId) {
              hoverId = under.dataset.nstk;
              under.classList.add('is-drag-over');
            } else {
              hoverId = '';
            }
          };

          const finishDrag = () => {
            const targetId = hoverId;
            const wasDragging = dragging;
            cleanup();
            if (wasDragging && targetId && targetId !== dragId) {
              const fromIdx = A.state.stickers.findIndex((x) => x.id === dragId);
              const toIdx = A.state.stickers.findIndex((x) => x.id === targetId);
              if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
                const [moved] = A.state.stickers.splice(fromIdx, 1);
                A.state.stickers.splice(toIdx, 0, moved);
                A.saveState();
                renderNetStickersSubView();
              }
            }
          };

          const startDrag = (ev) => {
            dragging = true;
            const rect = tile.getBoundingClientRect();
            offX = ev.clientX - rect.left;
            offY = ev.clientY - rect.top;
            tile.classList.add('is-dragging');
            ghost = tile.cloneNode(true);
            ghost.classList.remove('is-dragging');
            ghost.classList.add('ns-drag-ghost');
            ghost.style.width = `${rect.width}px`;
            ghost.style.height = `${rect.height}px`;
            ghost.style.left = `${rect.left}px`;
            ghost.style.top = `${rect.top}px`;
            ghost.style.padding = '4px';
            document.body.appendChild(ghost);
          };

          tile.addEventListener('pointerdown', (ev) => {
            if (ev.target.closest('[data-ndel]')) return;
            startX = ev.clientX;
            startY = ev.clientY;
            hoverId = '';
            clearTimeout(holdTimer);
            window.addEventListener('pointermove', onMove, true);
            window.addEventListener('pointerup', finishDrag, true);
            window.addEventListener('pointercancel', cleanup, true);
            holdTimer = setTimeout(() => {
              holdTimer = null;
              try { tile.setPointerCapture(ev.pointerId); } catch (_) {}
              startDrag(ev);
            }, 240);
          });
        });
      };
      bindTileReorder();

      $$('.ns-tile[data-nstk]', $('#svBody')).forEach((tile) => {
        tile.onclick = (e) => {
          if (tileDraggedRecently) return;
          if (e.target.closest('[data-ndel]')) return;
          const s = stickers.find((x) => x.id === tile.dataset.nstk);
          if (!s) return;
          openStickerEditModal(s, () => renderNetStickersSubView());
        };
      });
      return;
    }

    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    $('#svTitleMain').textContent = '表情库';
    $('#svTitleSub').textContent = 'STICKERS';

    const shownPacks = packs.filter((p) => !q || `${p.name || ''} ${p.desc || ''}`.toLowerCase().includes(q));
    const recentThumbs = stickers.slice(0, 4);
    const extraCount = Math.max(0, stickers.length - 4);
    
    $('#svBody').innerHTML = `
      <div class="ns-canvas">
        <section class="ns-hero-card">
          <div class="ns-hero-top">
            <div class="ns-hero-av">${A.avatarHtml(u)}</div>
            <div class="ns-hero-meta">
              <div class="ns-hero-name">${escapeHtml(u?.name || '我的')}表情库</div>
              <div class="ns-hero-sub">
                <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9.5" r="1.3"/><path d="M21 15l-5-5L5 21"/></svg>
                <span>${packs.length} 套表情集 · ${stickers.length} 张</span>
              </div>
            </div>
            <button type="button" class="ns-pill-act" id="nsNewPackBtn">+ 新建套系</button>
          </div>
        </section>

        <div class="ns-search-capsule">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
          <input id="nsStkSearchInp" type="text" value="${escapeAttr(netStickerQuery)}" placeholder="搜索表情集名称…" />
          ${netStickerQuery ? '<button type="button" class="ns-cap-clear" id="nsStkClrBtn" aria-label="清除">×</button>' : ''}
        </div>

        <section class="ns-folder-wrap">
          <div class="ns-folder-tabs-bar">
            <button type="button" class="ns-ftab ${netStickerTab === 'packs' ? 'active' : ''}" data-nsftab="packs">表情集</button>
            <button type="button" class="ns-ftab ${netStickerTab === 'manage' ? 'active' : ''}" data-nsftab="manage">管理</button>
          </div>

          <div class="ns-folder-sheet">
            <div class="ns-pack-list">
              ${shownPacks.map((p) => {
                const cnt = stickers.filter((s) => (s.packId || defaultPackId) === p.id).length;
                const cover = stickers.find((s) => (s.packId || defaultPackId) === p.id)?.image || '';
                return `
                  <div class="ns-pack-row ${netStickerTab === 'manage' ? 'is-manage' : ''}" data-openpack="${escapeAttr(p.id)}">
                    <div class="ns-pack-ico ${cover ? 'has-cover' : ''}">
                      ${cover ? `<img src="${escapeAttr(cover)}" alt="">` : '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="10" r="1.3"/><path d="M20 15l-4.5-4.5L6 20"/></svg>'}
                    </div>
                    <div class="ns-pack-info">
                      <strong>${escapeHtml(p.name)}</strong>
                      <span>${cnt} 张表情</span>
                    </div>
                    ${netStickerTab === 'manage' 
                      ? `<button type="button" class="ns-row-del-btn" data-delpack="${escapeAttr(p.id)}">删除</button>`
                      : '<span class="ns-pack-count">›</span>'}
                  </div>
                `;
              }).join('')}
              <button type="button" class="ns-pack-row is-create" id="nsNewPackFootBtn">
                <div class="ns-pack-ico"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></div>
                <div class="ns-pack-info"><strong>新建表情集</strong></div>
              </button>
            </div>
          </div>
        </section>

        <div class="ns-bottom-pill" id="nsBottomCapBtn">
          <div class="ns-stack-avs">
            ${recentThumbs.length ? recentThumbs.map((s) => `
              <span class="ns-stack-dot">${s.image ? `<img src="${escapeAttr(s.image)}" alt="">` : ''}</span>
            `).join('') : '<span class="ns-stack-dot is-empty"></span>'}
          </div>
          <span class="ns-stack-cnt">${extraCount ? `+ ${extraCount}` : `${stickers.length} 张`}</span>
          <span class="ns-stack-right">网页批量捕获 ›</span>
        </div>
      </div>
    `;

    const openCreatePackModal = (targetPack = null) => {
      openModal(`
        <h3>${targetPack ? '命名表情集' : '新建表情集'}</h3>
        <div class="field"><label>表情集名称</label><input id="nsPackNameInp" maxlength="18" value="${escapeAttr(targetPack?.name || '')}" placeholder="例如：猫猫日常 / 甜品小贴纸"></div>
        <div class="field"><label>简短描述</label><input id="nsPackDescInp" maxlength="30" value="${escapeAttr(targetPack?.desc || '')}" placeholder="可选"></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="nsPackSaveBtn">保存</button>
        </div>
      `);
      $('#nsPackSaveBtn').onclick = () => {
        const name = $('#nsPackNameInp').value.trim();
        if (!name) return toast('请输入表情集名称');
        const desc = $('#nsPackDescInp').value.trim();
        if (targetPack) {
          targetPack.name = name;
          targetPack.desc = desc;
        } else {
          A.state.stickerPacks.push({ id: uid('stk_pack'), name, desc });
        }
        A.saveState();
        closeModal();
        renderNetStickersSubView();
      };
    };

    $('#nsNewPackBtn').onclick = () => openCreatePackModal();
    $('#nsNewPackFootBtn').onclick = () => openCreatePackModal();
    $('#nsBottomCapBtn').onclick = () => openStickerCaptureModal(() => renderNetStickersSubView());

    $$('[data-nsftab]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        netStickerTab = b.dataset.nsftab;
        renderNetStickersSubView();
      };
    });

    if ($('#nsStkSearchInp')) {
      $('#nsStkSearchInp').oninput = (e) => {
        netStickerQuery = e.target.value;
        renderNetStickersSubView();
        const inp = $('#nsStkSearchInp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      };
    }
    if ($('#nsStkClrBtn')) {
      $('#nsStkClrBtn').onclick = () => { netStickerQuery = ''; renderNetStickersSubView(); };
    }

    $$('[data-delpack]', $('#svBody')).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pid = btn.dataset.delpack;
        if (packs.length <= 1) return toast('至少保留一个表情集');
        askConfirm('删除该表情集及其内所有表情？', () => {
          A.state.stickers = A.state.stickers.filter(s => s.packId !== pid);
          A.state.stickerPacks = packs.filter(p => p.id !== pid);
          A.saveState();
          renderNetStickersSubView();
          toast('已删除');
        }, '删除');
      };
    });

    if (netStickerTab === 'manage' && !q) {
      const listEl = $('.ns-pack-list', $('#svBody'));
      if (listEl) {
        $$('.ns-pack-row[data-openpack]', listEl).forEach((row) => {
          let holdTimer = null;
          let dragging = false;
          let ghost = null;
          let hoverId = '';
          let startX = 0;
          let startY = 0;
          let offX = 0;
          let offY = 0;
          const dragPid = row.dataset.openpack;

          const cleanup = () => {
            clearTimeout(holdTimer);
            holdTimer = null;
            if (ghost) { ghost.remove(); ghost = null; }
            row.classList.remove('is-dragging');
            $$('.ns-pack-row.is-drag-over', listEl).forEach((el) => el.classList.remove('is-drag-over'));
            dragging = false;
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', finishDrag, true);
            window.removeEventListener('pointercancel', cleanup, true);
          };

          const onMove = (ev) => {
            if (!dragging) {
              if (holdTimer && (Math.abs(ev.clientX - startX) > 8 || Math.abs(ev.clientY - startY) > 8)) {
                clearTimeout(holdTimer);
                holdTimer = null;
              }
              return;
            }
            ev.preventDefault();
            if (ghost) {
              ghost.style.left = `${ev.clientX - offX}px`;
              ghost.style.top = `${ev.clientY - offY}px`;
            }
            const lRect = listEl.getBoundingClientRect();
            if (ev.clientY < lRect.top + 24) listEl.scrollTop -= 8;
            else if (ev.clientY > lRect.bottom - 24) listEl.scrollTop += 8;

            if (ghost) ghost.style.display = 'none';
            const under = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.ns-pack-row[data-openpack]');
            if (ghost) ghost.style.display = '';
            $$('.ns-pack-row.is-drag-over', listEl).forEach((el) => el.classList.remove('is-drag-over'));
            if (under && under.dataset.openpack !== dragPid) {
              hoverId = under.dataset.openpack;
              under.classList.add('is-drag-over');
            } else {
              hoverId = '';
            }
          };

          const finishDrag = () => {
            const targetPid = hoverId;
            const wasDragging = dragging;
            cleanup();
            if (wasDragging && targetPid && targetPid !== dragPid) {
              const fromIdx = A.state.stickerPacks.findIndex((p) => p.id === dragPid);
              const toIdx = A.state.stickerPacks.findIndex((p) => p.id === targetPid);
              if (fromIdx >= 0 && toIdx >= 0 && fromIdx !== toIdx) {
                const [moved] = A.state.stickerPacks.splice(fromIdx, 1);
                A.state.stickerPacks.splice(toIdx, 0, moved);
                A.saveState();
                renderNetStickersSubView();
              }
            }
          };

          const startDrag = (ev) => {
            dragging = true;
            const rect = row.getBoundingClientRect();
            offX = ev.clientX - rect.left;
            offY = ev.clientY - rect.top;
            row.classList.add('is-dragging');
            ghost = row.cloneNode(true);
            ghost.classList.remove('is-dragging');
            ghost.classList.add('ns-drag-ghost');
            ghost.style.width = `${rect.width}px`;
            ghost.style.height = `${rect.height}px`;
            ghost.style.left = `${rect.left}px`;
            ghost.style.top = `${rect.top}px`;
            ghost.style.padding = '11px 10px';
            document.body.appendChild(ghost);
          };

          row.addEventListener('pointerdown', (ev) => {
            if (ev.target.closest('[data-delpack]')) return;
            startX = ev.clientX;
            startY = ev.clientY;
            hoverId = '';
            clearTimeout(holdTimer);
            window.addEventListener('pointermove', onMove, true);
            window.addEventListener('pointerup', finishDrag, true);
            window.addEventListener('pointercancel', cleanup, true);
            holdTimer = setTimeout(() => {
              holdTimer = null;
              try { row.setPointerCapture(ev.pointerId); } catch (_) {}
              startDrag(ev);
            }, 240);
          });
        });
      }
    }

    $$('[data-openpack]', $('#svBody')).forEach((row) => {
      row.onclick = (e) => {
        if (e.target.closest('[data-delpack]')) return;
        if (netStickerTab === 'manage') return;
        netStickerQuery = '';
        netStickerOpenPackId = row.dataset.openpack;
        renderNetStickersSubView();
      };
    });
  }

  let netFavTab = 'likes';
  let netFavSource = '全部';
  function renderNetFavsSubView() {
    $('#svTitleMain').textContent = 'Keepsakes';
    $('#svTitleSub').textContent = 'コレクション · 档案集';
    $('#svRightActions').innerHTML = '';

    const pxFavIcons = {
      heart: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="3" height="2"/><rect x="7" y="2" width="3" height="2"/><rect x="1" y="4" width="10" height="2"/><rect x="2" y="6" width="8" height="2"/><rect x="4" y="8" width="4" height="2"/><rect x="5" y="10" width="2" height="1"/></svg>',
      floppy: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="3" y="1" width="6" height="4"/><rect x="4" y="2" width="1" height="2" fill="var(--card)"/><rect x="3" y="7" width="6" height="4" fill="none" stroke="currentColor" stroke-width="1"/></svg>',
      mom: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="1" width="6" height="1"/><rect x="2" y="2" width="1" height="2"/><rect x="9" y="2" width="1" height="2"/><rect x="1" y="4" width="1" height="4"/><rect x="10" y="4" width="1" height="4"/><rect x="2" y="8" width="1" height="2"/><rect x="9" y="8" width="1" height="2"/><rect x="3" y="10" width="6" height="1"/><rect x="5" y="5" width="2" height="2"/></svg>',
      ins: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="1" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="4" width="4" height="4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="8" y="3" width="1" height="1"/></svg>',
      bbs: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="3" y="4" width="6" height="1"/><rect x="3" y="6" width="4" height="1"/><rect x="3" y="8" width="5" height="1"/></svg>',
      shop: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="2" fill="none" stroke="currentColor" stroke-width="1"/><rect x="2" y="3" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="5" width="1" height="2"/><rect x="7" y="5" width="1" height="2"/></svg>',
      trash: '<svg class="nf-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="1"/><rect x="2" y="2" width="8" height="1"/><rect x="3" y="3" width="1" height="8"/><rect x="8" y="3" width="1" height="8"/><rect x="4" y="10" width="4" height="1"/><rect x="5" y="5" width="1" height="4"/><rect x="7" y="5" width="1" height="4"/></svg>',
      empty: '<svg class="nf-px-ic lg" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="4" height="2" fill="none" stroke="currentColor" stroke-width="1"/><rect x="1" y="4" width="10" height="6" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="6" width="4" height="1"/></svg>'
    };

    const likedMoms = (A.state.moments || []).filter((m) => m.liked);
    const likedIns = (A.state.insPosts || []).filter((p) => p.liked);
    const likedForum = (A.state.forumPosts || []).filter((p) => p.liked);
    const savedForumSet = new Set(A.state.forumSavedIds || []);
    const savedForum = (A.state.forumPosts || []).filter((p) => savedForumSet.has(p.id));
    const wishIds = Array.isArray(A.state.shopWishlist) ? A.state.shopWishlist : [];

    const likeEntries = [
      ...likedMoms.map((m) => ({ id: m.id, kind: 'moments', tag: '朋友圈', icon: pxFavIcons.mom, author: m.author || '动态', text: m.text || '', time: m.time || '' })),
      ...likedIns.map((p) => ({ id: p.id, kind: 'ins', tag: 'INS', icon: pxFavIcons.ins, author: p.authorName || p.title || '帖子', text: p.content || p.caption || '', time: p.time || '' })),
      ...likedForum.map((p) => ({ id: p.id, kind: 'forum_like', tag: '2th', icon: pxFavIcons.bbs, author: p.author || '匿名', title: p.title || '', text: p.body || '', time: p.time || '' }))
    ];
    const saveEntries = [
      ...savedForum.map((p) => ({ id: p.id, kind: 'forum_save', tag: '2th', icon: pxFavIcons.bbs, author: p.author || '匿名', title: p.title || '', text: p.body || '', time: p.time || '' })),
      ...wishIds.map((id) => {
        const g = (A.state.shopItems || []).find((x) => x.id === id);
        return g ? { id: g.id, kind: 'wish', tag: '心愿单', icon: pxFavIcons.shop, author: g.brand || '商店', title: g.name || '', text: `¥${g.price}${g.desc ? ' · ' + g.desc : ''}`, time: '' } : null;
      }).filter(Boolean)
    ];

    const pool = netFavTab === 'likes' ? likeEntries : saveEntries;
    const sources = ['全部', ...new Set(pool.map((x) => x.tag))];
    if (!sources.includes(netFavSource)) netFavSource = '全部';
    const items = netFavSource === '全部' ? pool : pool.filter((x) => x.tag === netFavSource);

    $('#svBody').innerHTML = `
      <div class="nf-shell">
        <div class="nf-header">
          <div class="nf-head-left">
            <div class="nf-head-badge">${netFavTab === 'likes' ? pxFavIcons.heart : pxFavIcons.floppy}</div>
            <div>
              <div class="nf-head-title">${netFavTab === 'likes' ? '赞过的记录' : '收藏的档案'}</div>
              <div class="nf-head-sub">${netFavTab === 'likes' ? 'LIKED ARCHIVE' : 'SAVED ARCHIVE'}</div>
            </div>
          </div>
          <div class="nf-head-counts">
            <span class="nf-count-pill">${pxFavIcons.heart}<span>${likeEntries.length}</span></span>
            <span class="nf-count-pill">${pxFavIcons.floppy}<span>${saveEntries.length}</span></span>
          </div>
        </div>

        <div class="nf-tabs">
          <button type="button" class="nf-tab ${netFavTab === 'likes' ? 'active' : ''}" data-favtab="likes">${pxFavIcons.heart}<span>我赞过的</span><span class="nf-tab-num">${likeEntries.length}</span></button>
          <button type="button" class="nf-tab ${netFavTab === 'saved' ? 'active' : ''}" data-favtab="saved">${pxFavIcons.floppy}<span>我的收藏</span><span class="nf-tab-num">${saveEntries.length}</span></button>
        </div>

        ${sources.length > 1 ? `
          <div class="nf-filter-strip">
            ${sources.map((src) => `
              <button type="button" class="nf-filter-chip ${netFavSource === src ? 'active' : ''}" data-favsrc="${escapeAttr(src)}">${escapeHtml(src)}</button>
            `).join('')}
          </div>
        ` : ''}

        <div class="nf-list">
          ${items.length ? items.map((it, idx) => `
            <article class="nf-card">
              <div class="nf-card-top">
                <div class="nf-card-src">
                  ${it.icon}
                  <span class="nf-card-tag">${escapeHtml(it.tag)}</span>
                  <span class="nf-card-author">${escapeHtml(it.author)}</span>
                </div>
                <span class="nf-card-time">${escapeHtml(it.time || `#${String(idx + 1).padStart(2, '0')}`)}</span>
              </div>
              ${it.title ? `<div class="nf-card-title">${escapeHtml(it.title)}</div>` : ''}
              <div class="nf-card-body">${escapeHtml(it.text)}</div>
              <div class="nf-card-foot">
                <span class="nf-card-meta">${netFavTab === 'likes' ? 'LIKED' : 'SAVED'} · ${String(idx + 1).padStart(2, '0')}</span>
                <button type="button" class="nf-unmark-btn" data-favrm-kind="${escapeAttr(it.kind)}" data-favrm-id="${escapeAttr(it.id)}">${pxFavIcons.trash}<span>移出</span></button>
              </div>
            </article>
          `).join('') : `
            <div class="nf-empty">
              ${pxFavIcons.empty}
              <div>${netFavTab === 'likes' ? '还没有点赞记录' : '还没有收藏内容'}</div>
            </div>
          `}
        </div>
      </div>
    `;

    $$('[data-favtab]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        netFavTab = b.dataset.favtab;
        netFavSource = '全部';
        renderNetFavsSubView();
      };
    });
    $$('[data-favsrc]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        netFavSource = b.dataset.favsrc;
        renderNetFavsSubView();
      };
    });
    $$('[data-favrm-id]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const kind = b.dataset.favrmKind;
        const id = b.dataset.favrmId;
        if (kind === 'moments') {
          const m = (A.state.moments || []).find((x) => x.id === id);
          if (m) { m.liked = false; m.likes = Math.max(0, (m.likes || 1) - 1); }
        } else if (kind === 'ins') {
          const p = (A.state.insPosts || []).find((x) => x.id === id);
          if (p) { p.liked = false; p.likes = Math.max(0, (p.likes || 1) - 1); }
        } else if (kind === 'forum_like') {
          const p = (A.state.forumPosts || []).find((x) => x.id === id);
          if (p) { p.liked = false; p.likes = Math.max(0, (p.likes || 1) - 1); }
        } else if (kind === 'forum_save') {
          A.state.forumSavedIds = (A.state.forumSavedIds || []).filter((x) => x !== id);
        } else if (kind === 'wish') {
          A.state.shopWishlist = (A.state.shopWishlist || []).filter((x) => x !== id);
        }
        A.saveState();
        renderNetFavsSubView();
        toast('已从记录中移除');
      };
    });
  }

  function renderNetSettingsSubView() {
    $('#svTitleMain').textContent = '互联网设置';
    $('#svTitleSub').textContent = 'INTERNET SETTINGS';
    $('#svRightActions').innerHTML = '';

    const prof = A.state.netHubProfile || (A.state.netHubProfile = { bio: '记录在线冲浪与日常碎片', handle: '@me_online', mood: 'online', headBg: '', appBg: '', appBgAlpha: 0.72 });
    const mcpOn = !!A.state.mcp?.enabled;
    const appBgUrl = String(prof.appBg || '').trim();
    const maskVal = Number.isFinite(Number(prof.appBgAlpha)) ? Math.min(95, Math.max(10, Math.round(Number(prof.appBgAlpha) * 100))) : 72;

    const applyNetBgVars = () => {
      const layer = $('#subViewLayer');
      if (!layer) return;
      const curBg = String(prof.appBg || '').trim();
      const curAlpha = Number.isFinite(Number(prof.appBgAlpha)) ? Math.min(0.95, Math.max(0.1, Number(prof.appBgAlpha))) : 0.72;
      layer.classList.toggle('has-net-bg', !!curBg);
      layer.style.setProperty('--net-app-bg', curBg ? `url("${curBg.replace(/"/g, '\\"')}")` : 'none');
      layer.style.setProperty('--net-app-mask', String(curAlpha));
    };

    $('#svBody').innerHTML = `
      <div class="nethub-card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:13px;font-weight:700;">侧边头像区背景</div>
        <div style="height:96px;border-radius:14px;border:1px solid var(--line);background:${prof.headBg ? `url('${escapeAttr(prof.headBg)}') center/cover no-repeat` : 'var(--card-2)'};display:flex;align-items:center;justify-content:center;color:var(--ink-3);font-size:11.5px;overflow:hidden;">
          ${prof.headBg ? '' : '未设置头像背景图'}
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <input id="nsHeadBgUrlInp" placeholder="输入背景图链接或点右侧上传" value="${escapeAttr(prof.headBg && !String(prof.headBg).startsWith('data:') ? prof.headBg : '')}" style="flex:1;min-width:0;">
          <button type="button" class="mini-btn accent" id="nsHeadBgApplyBtn">应用</button>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" id="nsHeadBgUploadBtn" style="flex:1;justify-content:center;">上传本地图片</button>
          ${prof.headBg ? '<button type="button" class="btn danger" id="nsHeadBgClearBtn">清除</button>' : ''}
        </div>
        <input type="file" id="nsHeadBgFile" accept="image/*" hidden>
      </div>

      <div class="nethub-card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div>
            <div style="font-size:13px;font-weight:700;">抽屉页面背景图</div>
            <div class="sr-sub">用于抽屉内的全部功能页背景</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            ${appBgUrl ? `
              <button type="button" class="bare-icon-act" id="nsAppBgClearBtn" title="清除背景图" aria-label="清除背景图" style="color:var(--danger);">
                <svg viewBox="0 0 24 24"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/></svg>
              </button>
            ` : ''}
            <button type="button" class="bare-icon-act ${appBgUrl ? 'active' : ''}" id="nsAppBgPickBtn" title="设置背景图" aria-label="设置背景图" style="color:${appBgUrl ? 'var(--accent)' : 'var(--ink-2)'};">
              <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
            </button>
          </div>
        </div>
        <div class="setting-row" style="padding:2px 0;">
          <div>
            <div class="sr-label">背景遮盖深浅</div>
            <div class="sr-sub">数值越大遮盖越深</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="range" id="nsAppBgMaskRange" min="10" max="95" step="1" value="${maskVal}" style="width:118px;">
            <span id="nsAppBgMaskVal" style="width:34px;text-align:right;font-size:11px;color:var(--ink-3);font-family:ui-monospace,monospace;">${maskVal}%</span>
          </div>
        </div>
        <input type="file" id="nsAppBgFile" accept="image/*" hidden>
      </div>

      <div class="nethub-card" style="display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:13px;font-weight:700;">冲浪与互动设置</div>
        <div class="setting-row">
          <div>
            <div class="sr-label">启用实时热点冲浪</div>
            <div class="sr-sub">开启后可刷新微博/知乎/豆瓣等榜单</div>
          </div>
          <button type="button" class="switch ${mcpOn ? 'on' : ''}" id="nsMcpToggle"></button>
        </div>
        <div class="setting-row">
          <div>
            <div class="sr-label">在线状态显示</div>
            <div class="sr-sub">当前：${escapeHtml(prof.mood || 'online')}</div>
          </div>
          <button type="button" class="mini-btn" id="nsMoodToggle">切换</button>
        </div>
        <div class="setting-row">
          <div>
            <div class="sr-label">清空搜索历史</div>
            <div class="sr-sub">已记录 ${(A.state.netSearchHistory || []).length} 条关键词</div>
          </div>
          <button type="button" class="mini-btn danger" id="nsClearHistBtn">清空</button>
        </div>
      </div>
    `;

    $('#nsHeadBgApplyBtn').onclick = () => {
      prof.headBg = $('#nsHeadBgUrlInp').value.trim();
      A.saveState();
      A.syncAllUI(true);
      renderNetSettingsSubView();
      toast('侧边头像背景已应用');
    };
    $('#nsHeadBgUploadBtn').onclick = () => $('#nsHeadBgFile').click();
    $('#nsHeadBgFile').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      prof.headBg = await A.readAndCompressImage(f, 960, 0.84);
      A.saveState();
      A.syncAllUI(true);
      renderNetSettingsSubView();
      toast('已上传侧边头像背景');
    };
    if ($('#nsHeadBgClearBtn')) {
      $('#nsHeadBgClearBtn').onclick = () => {
        prof.headBg = '';
        A.saveState();
        A.syncAllUI(true);
        renderNetSettingsSubView();
        toast('已清除侧边头像背景');
      };
    }
    if ($('#nsAppBgPickBtn')) $('#nsAppBgPickBtn').onclick = () => $('#nsAppBgFile').click();
    if ($('#nsAppBgFile')) {
      $('#nsAppBgFile').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        prof.appBg = await A.readAndCompressImage(f, 1080, 0.84);
        A.saveState();
        applyNetBgVars();
        renderNetSettingsSubView();
        toast('抽屉背景图已应用');
      };
    }
    if ($('#nsAppBgClearBtn')) {
      $('#nsAppBgClearBtn').onclick = () => {
        prof.appBg = '';
        A.saveState();
        applyNetBgVars();
        renderNetSettingsSubView();
        toast('已清除抽屉背景图');
      };
    }
    if ($('#nsAppBgMaskRange')) {
      $('#nsAppBgMaskRange').oninput = (e) => {
        const pct = Math.min(95, Math.max(10, Number(e.target.value) || 72));
        prof.appBgAlpha = Number((pct / 100).toFixed(2));
        if ($('#nsAppBgMaskVal')) $('#nsAppBgMaskVal').textContent = `${pct}%`;
        applyNetBgVars();
      };
      $('#nsAppBgMaskRange').onchange = () => {
        A.saveState();
      };
    }

    $('#nsMcpToggle').onclick = () => {
      if (!A.state.mcp) A.state.mcp = { enabled: true };
      A.state.mcp.enabled = !A.state.mcp.enabled;
      A.saveState();
      renderNetSettingsSubView();
      toast(A.state.mcp.enabled ? '已开启实时热点冲浪' : '已关闭实时热点冲浪');
    };
    $('#nsMoodToggle').onclick = () => {
      const moods = ['online', 'idle', 'focus', 'offline'];
      const idx = moods.indexOf(prof.mood || 'online');
      prof.mood = moods[(idx + 1) % moods.length];
      A.saveState();
      renderNetSettingsSubView();
    };
    $('#nsClearHistBtn').onclick = () => {
      A.state.netSearchHistory = [];
      A.saveState();
      renderNetSettingsSubView();
      toast('已清空搜索历史');
    };
  }

  A.registerSubView('me_net', renderMeNetSubView);
  A.registerSubView('net_search', renderNetSearchSubView);
  A.registerSubView('net_forum', renderNetForumSubView);
  A.registerSubView('net_stickers', renderNetStickersSubView);
  A.registerSubView('net_favs', renderNetFavsSubView);
  A.registerSubView('net_settings', renderNetSettingsSubView);

  A.registerSubView('messages', renderMessagesSubView);
  A.refreshMessagesSubView = renderMessagesSubView;
  A.registerSubView('msgsettings', renderMsgSettingsSubView);
  A.registerSubView('moments', renderMomentsSubView);
  A.registerSubView('community', renderCommunitySubView);
  A.registerSubView('phoneapp', renderPhoneAppSubView);
  A.registerSubView('smsapp', renderSmsAppSubView);
  A.registerSubView('discord', renderDiscordSubView);
  A.registerSubView('offline', renderOfflineSubView);
})();
