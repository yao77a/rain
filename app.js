(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, dateISO, monthDay, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal } = A;

  const phoneScreen = $('#phoneScreen');
  const pagesViewport = $('#pagesViewport');
  const pagesTrack = $('#pagesTrack');
  const pageDotBtns = $$('#pageIndicatorDots .pi-dot');
  const pulldownDrawer = $('#pulldownDrawer');
  const pulldownBackdrop = $('#pulldownBackdrop');
  const authOverlay = $('#authOverlay');

  let currentPage = A.state.page || 0;
  const TOTAL_PAGES = 4;
  let authUiMode = 'login';
  let pickedLockUsername = '';

  phoneScreen.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('input, textarea')) e.preventDefault();
  });
  phoneScreen.addEventListener('selectstart', (e) => {
    if (!e.target.closest('input, textarea')) e.preventDefault();
  });
  document.addEventListener('selectionchange', () => {
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable)) return;
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      sel.removeAllRanges();
    }
  });
  phoneScreen.addEventListener('click', (e) => {
    if (e.target.closest('button, [role="button"]')) A.playClickSound();
  });

  function renderSavedAccountsList() {
    const grid = $('#authLockGrid');
    const pwdBox = $('#authLockPwdBox');
    if (!grid) return;
    const list = Object.values(A.accountsReg.accounts || {}).sort((a, b) => (b.lastLoginAt || 0) - (a.lastLoginAt || 0));
    if (!list.length) {
      if (pwdBox) pwdBox.style.display = 'none';
      grid.innerHTML = '';
      return;
    }
    if (!pickedLockUsername || !A.accountsReg.accounts[pickedLockUsername]) {
      pickedLockUsername = list[0].username;
    }
    grid.innerHTML = list.map((a) => {
      const ch = (a.nickname || a.username || 'U').charAt(0).toUpperCase();
      return `
        <div class="auth-lock-user ${pickedLockUsername === a.username ? 'selected' : ''}" data-acc="${escapeAttr(a.username)}">
          <div class="auth-lock-av">${escapeHtml(ch)}</div>
          <button type="button" class="auth-lock-del" data-delacc="${escapeAttr(a.username)}" title="删除账号">×</button>
          <div class="auth-lock-name">${escapeHtml(a.nickname || a.username)}</div>
          <div class="auth-lock-sub">@${escapeHtml(a.username)}</div>
        </div>
      `;
    }).join('');

    const curAcc = A.accountsReg.accounts[pickedLockUsername];
    if (curAcc && pwdBox) {
      pwdBox.style.display = 'block';
      $('#authPickedAv').textContent = (curAcc.nickname || curAcc.username || 'U').charAt(0).toUpperCase();
      $('#authPickedName').textContent = curAcc.nickname || curAcc.username;
      $('#authPickedSub').textContent = curAcc.summary || `@${curAcc.username}`;
      $('#authLockErr').textContent = '';
    }

    $$('.auth-lock-user', grid).forEach((el) => {
      el.onclick = () => {
        pickedLockUsername = el.dataset.acc;
        renderSavedAccountsList();
      };
      const delBtn = el.querySelector('[data-delacc]');
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.stopPropagation();
          const uname = delBtn.dataset.delacc;
          delete A.accountsReg.accounts[uname];
          if (A.accountsReg.currentAccount === uname) A.accountsReg.currentAccount = null;
          localStorage.removeItem(`${A.LS_BASE_KEY}__acc__${encodeURIComponent(uname)}`);
          A.idbDel(`${A.LS_BASE_KEY}__acc__${encodeURIComponent(uname)}`);
          A.saveAccountsReg();
          if (!Object.keys(A.accountsReg.accounts).length) setAuthMode('register');
          else renderSavedAccountsList();
          toast(`已删除账号 ${uname}`);
        };
      }
    });
  }

  function setAuthMode(mode) {
    const hasAccounts = Object.keys(A.accountsReg.accounts || {}).length > 0;
    const lockView = $('#authLockView');
    const formView = $('#authFormView');
    const backBtn = $('#authBackToLockBtn');
    if (mode === 'lock' && hasAccounts) {
      lockView.style.display = 'flex';
      formView.style.display = 'none';
      $('#authBrandDesc').textContent = '点击头像即可解锁进入';
      renderSavedAccountsList();
      return;
    }
    lockView.style.display = 'none';
    formView.style.display = 'block';
    backBtn.style.display = hasAccounts ? '' : 'none';
    authUiMode = mode === 'register' ? 'register' : 'login';
    $('#authBrandDesc').textContent = authUiMode === 'register' ? '创建你的专属本地小爪机账号' : '点击头像进入，或创建专属账号';
    $$('.auth-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.amode === authUiMode));
    $('#authNickRow').style.display = authUiMode === 'register' ? 'block' : 'none';
    $('#authConfirmRow').style.display = authUiMode === 'register' ? 'block' : 'none';
    $('#authSubmitBtn').textContent = authUiMode === 'register' ? '创建我的 🐾小爪机' : '解锁进入 🐾小爪机';
    $('#authHintAction').textContent = authUiMode === 'register' ? '已有账号? 去登录' : '没有账号? 去注册';
    $('#authErrText').textContent = '';
  }

  function openAuthOverlay(defaultMode) {
    const hasAccounts = Object.keys(A.accountsReg.accounts || {}).length > 0;
    setAuthMode(defaultMode || (hasAccounts ? 'lock' : 'login'));
    if ($('#authLockPwdInput')) $('#authLockPwdInput').value = '';
    if ($('#authLockErr')) $('#authLockErr').textContent = '';
    if ($('#authPassword')) $('#authPassword').value = '';
    if ($('#authConfirmPwd')) $('#authConfirmPwd').value = '';
    if ($('#authErrText')) $('#authErrText').textContent = '';
    if (authOverlay) authOverlay.hidden = false;
  }

  async function finishAuthLogin(username) {
    A.saveState(true);
    A.accountsReg.currentAccount = username;
    A.accountsReg.guestMode = !username;
    if (username && A.accountsReg.accounts[username]) {
      A.accountsReg.accounts[username].lastLoginAt = Date.now();
    }
    A.saveAccountsReg();
    await A.reloadStateFromActiveAccount();
    if (authOverlay) authOverlay.hidden = true;
    A.applyAppearance();
    if (A.currentSubView && typeof A.resetSubViewLayer === 'function') {
      A.resetSubViewLayer();
    }
    restoreSavedHomeLayout();
    syncAllUI(true);
    goToPage(A.state.page || 0, false, true);
    setTimeout(() => { if (typeof A.checkAndOfferDraftRecovery === 'function') A.checkAndOfferDraftRecovery(false); }, 500);
  }

  if ($('#authGoFormLoginBtn')) $('#authGoFormLoginBtn').onclick = () => setAuthMode('login');
  if ($('#authGoRegisterBtn')) $('#authGoRegisterBtn').onclick = () => setAuthMode('register');
  if ($('#authLockImportBtn')) $('#authLockImportBtn').onclick = () => $('#authRestoreFileInput').click();
  if ($('#authLockDraftBtn')) $('#authLockDraftBtn').onclick = () => { if (typeof A.checkAndOfferDraftRecovery === 'function') A.checkAndOfferDraftRecovery(true); };
  if ($('#authFormDraftBtn')) $('#authFormDraftBtn').onclick = () => { if (typeof A.checkAndOfferDraftRecovery === 'function') A.checkAndOfferDraftRecovery(true); };
  if ($('#authRestoreBackupBtn')) $('#authRestoreBackupBtn').onclick = () => $('#authRestoreFileInput').click();
  if ($('#authBackToLockBtn')) $('#authBackToLockBtn').onclick = () => setAuthMode('lock');
  $$('.auth-mode-btn').forEach((b) => { b.onclick = () => setAuthMode(b.dataset.amode); });
  if ($('#authHintAction')) $('#authHintAction').onclick = () => setAuthMode(authUiMode === 'login' ? 'register' : 'login');
  if ($('#authGuestBtn')) $('#authGuestBtn').onclick = () => { finishAuthLogin(null); toast('已进入访客模式'); };
  if ($('#authTogglePwd')) {
    $('#authTogglePwd').onclick = () => {
      const p = $('#authPassword');
      const c = $('#authConfirmPwd');
      const show = p.type === 'password';
      p.type = show ? 'text' : 'password';
      if (c) c.type = show ? 'text' : 'password';
      $('#authTogglePwd').textContent = show ? '隐藏' : '显示';
    };
  }
  if ($('#authRestoreFileInput')) {
    $('#authRestoreFileInput').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          A.state = A.normalizeState(parsed);
          A.saveState(true);
          if (authOverlay) authOverlay.hidden = true;
          A.applyAppearance();
          restoreSavedHomeLayout();
          syncAllUI(true);
          toast('已导入本地备份 .json');
        } catch (_) {
          toast('备份文件 JSON 无效');
        }
      };
      r.readAsText(f);
      e.target.value = '';
    };
  }
  if ($('#authLockUnlockBtn')) {
    $('#authLockUnlockBtn').onclick = () => {
      const acc = A.accountsReg.accounts[pickedLockUsername];
      if (!acc) return;
      const pwd = $('#authLockPwdInput').value;
      if (acc.pwdHash !== A.simplePwdHash(pwd)) {
        $('#authLockErr').textContent = '密码错误，请重试';
        return;
      }
      A.accountsReg.autoLogin = !!$('#authLockRememberChk')?.checked;
      finishAuthLogin(acc.username);
      toast(`欢迎回来，${acc.nickname || acc.username}`);
    };
  }
  if ($('#authSubmitBtn')) {
    $('#authSubmitBtn').onclick = () => {
      const uname = $('#authUsername').value.trim();
      const pwd = $('#authPassword').value;
      const errEl = $('#authErrText');
      if (uname.length < 2) { errEl.textContent = '账号名至少需要 2 个字符'; return; }
      if (pwd.length < 4) { errEl.textContent = '密码至少需要 4 位'; return; }
      A.accountsReg.autoLogin = !!$('#authRememberChk')?.checked;

      if (authUiMode === 'register') {
        if (A.accountsReg.accounts[uname]) { errEl.textContent = '该账号名已存在，请直接登录'; return; }
        if (pwd !== $('#authConfirmPwd').value) { errEl.textContent = '两次输入的密码不一致'; return; }
        const nick = $('#authNickname').value.trim() || uname;
        A.accountsReg.accounts[uname] = {
          username: uname,
          nickname: nick,
          pwdHash: A.simplePwdHash(pwd),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          lastLoginAt: Date.now(),
          summary: '新账号'
        };
        A.saveAccountsReg();
        finishAuthLogin(uname);
        toast(`欢迎 ${nick}，已创建独立账号存档`);
      } else {
        const acc = A.accountsReg.accounts[uname];
        if (!acc) { errEl.textContent = '账号不存在，请先注册'; return; }
        if (acc.pwdHash !== A.simplePwdHash(pwd)) { errEl.textContent = '密码错误'; return; }
        finishAuthLogin(uname);
        toast(`欢迎回来，${acc.nickname || uname}`);
      }
    };
  }

  function setDrawerOpen(open) {
    pulldownDrawer.classList.toggle('is-open', open);
    pulldownDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (pulldownBackdrop) {
      pulldownBackdrop.classList.toggle('is-open', open);
      pulldownBackdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
  }

  if ($('#pdCloseBtn')) {
    $('#pdCloseBtn').onclick = (e) => {
      e.stopPropagation();
      setDrawerOpen(false);
    };
  }
  if (pulldownBackdrop) pulldownBackdrop.onclick = () => setDrawerOpen(false);
  pulldownDrawer.addEventListener('click', (e) => {
    if (e.target === pulldownDrawer) setDrawerOpen(false);
  });

  if ($('#pdArchiveEntry')) {
    $('#pdArchiveEntry').onclick = (e) => {
      if (e.target.closest('#pdCloseBtn')) return;
      setDrawerOpen(false);
      A.openArchiveWithAnimation('char');
    };
  }

  let pullStartY = 0;
  let pullStartX = 0;
  let pullTracking = false;
  phoneScreen.addEventListener('pointerdown', (e) => {
    if (layoutEditMode) return;
    if (!$('#ovoModal').hidden) return;
    if (authOverlay && !authOverlay.hidden) return;
    if (edgeSideDrawer?.classList.contains('is-open')) return;
    const topY = e.clientY - phoneScreen.getBoundingClientRect().top;
    if (topY < 46 || pulldownDrawer.classList.contains('is-open')) {
      pullTracking = true;
      pullStartY = e.clientY;
      pullStartX = e.clientX;
    }
  }, true);
  window.addEventListener('pointerup', (e) => {
    if (!pullTracking) return;
    pullTracking = false;
    const dy = e.clientY - pullStartY;
    const dx = e.clientX - pullStartX;
    if (Math.abs(dx) > Math.abs(dy) * 1.2) return;
    if (dy > 26) setDrawerOpen(true);
    else if (dy < -22) setDrawerOpen(false);
  });
  window.addEventListener('pointercancel', () => { pullTracking = false; });

  function applyTrackOffset(px, animate = true) {
    pagesTrack.style.transition = animate ? 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    pagesTrack.style.transform = `translate3d(${Math.round(px)}px, 0, 0)`;
  }

  function goToPage(index, animate = true, skipSave = false) {
    currentPage = Math.max(0, Math.min(TOTAL_PAGES - 1, index));
    A.state.page = currentPage;
    const pageW = pagesViewport.clientWidth || 392;
    pageDotBtns.forEach((d) => d.classList.toggle('active', d.dataset.goto !== undefined && Number(d.dataset.goto) === currentPage));
    applyTrackOffset(-(currentPage * pageW), animate);
    if (!skipSave) A.saveState();
    if (layoutEditMode && typeof renderLayoutEditSheet === 'function') renderLayoutEditSheet();
  }

  window.addEventListener('resize', () => goToPage(currentPage, false, true));
  $$('[data-goto]').forEach((el) => { el.onclick = () => goToPage(Number(el.dataset.goto), true); });

  let edgeDragTracking = false;
  let edgeDragStartX = 0;
  let edgeDragStartY = 0;
  let edgeDragMode = '';
  const edgeSideDrawer = $('#edgeSideDrawer');
  const edgeDrawerBackdrop = $('#edgeDrawerBackdrop');

  function setEdgeDrawerOpen(open) {
    if (!edgeSideDrawer) return;
    if (open) {
      const u = A.getCurrentUser();
      const prof = A.state.netHubProfile || {};
      if ($('#esdHeadBg')) {
        const bg = String(prof.headBg || '').trim();
        $('#esdHeadBg').style.backgroundImage = bg ? `url("${bg}")` : '';
        $('#esdHeadBg').classList.toggle('has-bg', !!bg);
      }
      if ($('#esdUserAv')) $('#esdUserAv').innerHTML = A.avatarHtml(u);
      if ($('#esdUserName')) $('#esdUserName').textContent = u?.name || '我';
      if ($('#esdUserMeta')) $('#esdUserMeta').textContent = `${prof.handle || '@me_online'} · ${prof.mood || 'online'}`;
    }
    edgeSideDrawer.classList.toggle('is-open', open);
    edgeSideDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (edgeDrawerBackdrop) {
      edgeDrawerBackdrop.classList.toggle('is-open', open);
      edgeDrawerBackdrop.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
  }
  A.setEdgeDrawerOpen = setEdgeDrawerOpen;
  if (edgeDrawerBackdrop) edgeDrawerBackdrop.onclick = () => setEdgeDrawerOpen(false);
  $$('[data-esd-tab]', edgeSideDrawer).forEach((btn) => {
    btn.onclick = () => {
      const tab = btn.dataset.esdTab;
      setEdgeDrawerOpen(false);
      if (tab) A.openSubView(tab);
    };
  });

  phoneScreen.addEventListener('pointerdown', (e) => {
    if (layoutEditMode) return;
    if (authOverlay && !authOverlay.hidden) return;
    if (!$('#ovoModal').hidden) return;
    const rect = phoneScreen.getBoundingClientRect();
    const relX = e.clientX - rect.left;
    const isOpen = !!edgeSideDrawer?.classList.contains('is-open');
    if (!isOpen && relX >= rect.width - 26) {
      edgeDragTracking = true;
      edgeDragMode = 'open';
      edgeDragStartX = e.clientX;
      edgeDragStartY = e.clientY;
    } else if (isOpen) {
      edgeDragTracking = true;
      edgeDragMode = 'close';
      edgeDragStartX = e.clientX;
      edgeDragStartY = e.clientY;
    }
  }, true);
  window.addEventListener('pointerup', (e) => {
    if (!edgeDragTracking) return;
    const dx = e.clientX - edgeDragStartX;
    const dy = e.clientY - edgeDragStartY;
    const mode = edgeDragMode;
    edgeDragTracking = false;
    edgeDragMode = '';
    if (Math.abs(dy) > Math.abs(dx) * 1.4 && Math.abs(dy) > 20) return;
    if (mode === 'open' && dx < -36) setEdgeDrawerOpen(true);
    else if (mode === 'close' && dx > 36) setEdgeDrawerOpen(false);
  });

  let dragStartX = 0;
  let dragStartY2 = 0;
  let dragDeltaX = 0;
  let isDragging = false;
  let dragLockedAxis = '';
  pagesViewport.addEventListener('pointerdown', (e) => {
    if (edgeDragTracking) return;
    if (layoutEditMode) {
      if (e.target.closest('.app-tile, .dock-sq-btn, .home-page > *, .block-minus-btn')) return;
    } else {
      if (e.target.closest('button, input, label, .todo-toggle, .flight-ticket-card, .meeting-card, .wallet-card')) return;
    }
    isDragging = true;
    dragLockedAxis = '';
    dragStartX = e.clientX;
    dragStartY2 = e.clientY;
    dragDeltaX = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY2;
    if (!dragLockedAxis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      dragLockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (dragLockedAxis === 'y') {
        isDragging = false;
        return;
      }
    }
    dragDeltaX = dx;
    const pageW = pagesViewport.clientWidth || 392;
    const nextX = Math.max(-((TOTAL_PAGES - 1) * pageW) - 24, Math.min(24, -(currentPage * pageW) + dx));
    applyTrackOffset(nextX, false);
  });
  const endDrag = () => {
    if (!isDragging) return;
    isDragging = false;
    if (Math.abs(dragDeltaX) > 46) {
      if (dragDeltaX < 0 && currentPage < TOTAL_PAGES - 1) return goToPage(currentPage + 1, true);
      if (dragDeltaX > 0 && currentPage > 0) return goToPage(currentPage - 1, true);
    }
    goToPage(currentPage, true, true);
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  let homeCalYear = new Date().getFullYear();
  let homeCalMonth = new Date().getMonth();
  let selectedCalISO = dateISO();

  function renderHomeCalendar() {
    const titleEl = $('#homeCalTitle');
    const gridEl = $('#homeCalGrid');
    const wkEl = $('#calSelWk');
    const dayEl = $('#calSelDay');
    const mdEl = $('#calSelMD');
    if (!titleEl || !gridEl) return;

    const monthAbbr = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const wkAbbr = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    titleEl.textContent = monthAbbr[homeCalMonth] || `${homeCalMonth + 1}`;

    const selParts = String(selectedCalISO || dateISO()).split('-').map((n) => parseInt(n, 10));
    const selDateObj = (selParts.length === 3 && selParts[0] && selParts[1] && selParts[2])
      ? new Date(selParts[0], selParts[1] - 1, selParts[2])
      : new Date();
    if (wkEl) wkEl.textContent = wkAbbr[selDateObj.getDay()] || '';
    if (dayEl) dayEl.textContent = String(selDateObj.getDate()).padStart(2, '0');
    if (mdEl) mdEl.textContent = `${String(selDateObj.getMonth() + 1).padStart(2, '0')}/${String(selDateObj.getDate()).padStart(2, '0')}`;

    const firstDay = new Date(homeCalYear, homeCalMonth, 1).getDay();
    const daysInMonth = new Date(homeCalYear, homeCalMonth + 1, 0).getDate();
    const prevDaysInMonth = new Date(homeCalYear, homeCalMonth, 0).getDate();
    const todayStr = dateISO();

    let cells = '';
    for (let i = firstDay - 1; i >= 0; i--) {
      const pd = prevDaysInMonth - i;
      cells += `<div class="cal-day other-month"><span>${pd}</span></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${homeCalYear}-${String(homeCalMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasAnniv = (A.state.anniversaries || []).some((an) => an.date === iso);
      const isActive = iso === selectedCalISO;
      const isToday = iso === todayStr;
      const cls = ['cal-day', isToday ? 'today' : '', isActive ? 'selected' : '', hasAnniv ? 'has-anniv' : ''].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-iso="${iso}"><span>${d}</span>${hasAnniv ? '<span class="cal-anniv-star">★</span>' : ''}</button>`;
    }
    const totalCells = firstDay + daysInMonth;
    const remain = (7 - (totalCells % 7)) % 7;
    for (let nd = 1; nd <= remain; nd++) {
      cells += `<div class="cal-day other-month"><span>${nd}</span></div>`;
    }
    gridEl.innerHTML = cells;
    $$('.cal-day[data-iso]', gridEl).forEach((btn) => {
      btn.onclick = () => {
        selectedCalISO = btn.dataset.iso;
        renderHomeCalendar();
      };
    });
  }

  if ($('#calPrevBtn')) {
    $('#calPrevBtn').onclick = () => {
      homeCalMonth -= 1;
      if (homeCalMonth < 0) { homeCalMonth = 11; homeCalYear -= 1; }
      renderHomeCalendar();
    };
  }
  if ($('#calNextBtn')) {
    $('#calNextBtn').onclick = () => {
      homeCalMonth += 1;
      if (homeCalMonth > 11) { homeCalMonth = 0; homeCalYear += 1; }
      renderHomeCalendar();
    };
  }

  function renderTodos() {
    const listEl = $('#todoList');
    if (!listEl) return;
    const todos = A.state.todos || [];
    const todoKey = todos.slice(0, 3).map((t) => `${t.text}:${t.done ? 1 : 0}:${t.doneByCharName || ''}`).join('|') + `@${monthDay()}`;
    if (listEl.dataset.appliedKey === todoKey) return;
    listEl.dataset.appliedKey = todoKey;
    let doneCount = 0;
    listEl.innerHTML = todos.slice(0, 3).map((t, i) => {
      if (t.done) doneCount += 1;
      const byTag = t.done && t.doneByCharName
        ? ` <em class="todo-by-tag">${escapeHtml(t.doneByCharName)} 帮勾</em>`
        : '';
      return `
        <li class="todo-item ${t.done ? 'is-done' : ''}">
          <button type="button" class="todo-toggle" data-tdidx="${i}">
            <span class="todo-box"></span>
            <span>${escapeHtml(t.text)}${byTag}</span>
          </button>
        </li>
      `;
    }).join('');
    if ($('#todoCountBadge')) $('#todoCountBadge').textContent = `${doneCount}/${todos.slice(0, 3).length}`;
    if ($('#todoDateLabel')) {
      const d = new Date();
      $('#todoDateLabel').textContent = `${d.getMonth() + 1}月${d.getDate()}日`;
    }
    $$('[data-tdidx]', listEl).forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.tdidx);
        if (todos[idx]) {
          todos[idx].done = !todos[idx].done;
          A.saveState();
          renderTodos();
        }
      };
    });
  }

  if ($('#todoEditBtn')) {
    $('#todoEditBtn').onclick = () => {
      const todos = A.state.todos || [];
      openModal(`
        <h3>编辑备忘清单</h3>
        ${[0, 1, 2].map((i) => `
          <div class="field"><label>待办 ${i + 1}</label><input id="tdInp${i}" value="${escapeAttr(todos[i]?.text || '')}"></div>
        `).join('')}
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="tdSaveBtn">保存</button></div>
      `);
      $('#tdSaveBtn').onclick = () => {
        [0, 1, 2].forEach((i) => {
          const val = $(`#tdInp${i}`).value.trim() || `待办事项 ${i + 1}`;
          if (!todos[i]) todos[i] = { id: uid('td'), text: val, done: false };
          else todos[i].text = val;
        });
        A.saveState();
        closeModal();
        renderTodos();
        const ch = A.getActiveChar();
        const customNotes = [0, 1, 2].map((i) => todos[i]?.text).filter((tx) => tx && !/^待办事项\s*\d+$/.test(tx));
        if (ch && customNotes.length) {
          if (!A.state.charPhoneData) A.state.charPhoneData = {};
          if (!A.state.charPhoneData[ch.id]) A.state.charPhoneData[ch.id] = { memo: [], browser: [], album: [] };
          if (!Array.isArray(A.state.charPhoneData[ch.id].memo)) A.state.charPhoneData[ch.id].memo = [];
          const latest = customNotes[0];
          const exists = A.state.charPhoneData[ch.id].memo.some((m) => m.body && m.body.includes(latest));
          if (!exists) {
            A.state.charPhoneData[ch.id].memo.unshift({
              id: uid('cpm'),
              title: '悄悄记住的事',
              body: `看到清单里写了「${latest}」，有空的时候记得留意一下。`,
              time: nowHM()
            });
            A.saveState();
          }
        }
      };
    };
  }

  function renderPolaroid() {
    const el = $('#polaroidPhoto');
    const cap = $('#polaroidCaption');
    if (!el) return;
    const list = A.state.polaroids || [];
    const idx = Math.min(A.state.polaroidIndex || 0, Math.max(0, list.length - 1));
    const item = list[idx];
    const polSrc = item?.url || item?.image || '';
    const key = item && polSrc ? `img:${polSrc}` : 'empty';
    if (el.dataset.appliedKey !== key) {
      el.dataset.appliedKey = key;
      if (item && polSrc) {
        el.innerHTML = `<img src="${escapeAttr(polSrc)}" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`;
      } else {
        el.innerHTML = `<svg viewBox="0 0 120 130" class="scene-svg" aria-hidden="true">
          <rect width="120" height="130" fill="#ececea"/>
          <circle cx="60" cy="58" r="14" fill="none" stroke="#b8b8b4" stroke-width="1.6" stroke-dasharray="3 3"/>
          <path d="M60 52v12M54 58h12" stroke="#9e9e99" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`;
      }
    }
    if (cap) cap.textContent = (item && polSrc) ? (item.caption || '瞬间') : '添加照片';
  }

  if ($('#polaroidBtn')) $('#polaroidBtn').onclick = () => A.openSubView('album');
  if ($('#playPauseBtn')) $('#playPauseBtn').onclick = () => A.togglePlayTrack();
  if ($('#prevTrackBtn')) {
    $('#prevTrackBtn').onclick = () => {
      const list = A.state.customTracks || [];
      if (!list.length) return;
      const idx = Math.max(0, list.findIndex((t) => t.id === A.state.currentTrack?.id));
      A.togglePlayTrack(list[(idx - 1 + list.length) % list.length]);
    };
  }
  if ($('#nextTrackBtn')) {
    $('#nextTrackBtn').onclick = () => {
      const list = A.state.customTracks || [];
      if (!list.length) return;
      const idx = Math.max(0, list.findIndex((t) => t.id === A.state.currentTrack?.id));
      A.togglePlayTrack(list[(idx + 1) % list.length]);
    };
  }

  function renderHomePolaroidHost() {
    const host = $('#homePolaroidHost');
    if (!host) return;
    const ch = A.getActiveChar();
    const u = A.getCurrentUser();
    if (!ch) {
      host.innerHTML = '';
      host.dataset.appliedKey = '';
      return;
    }
    const moodTxt = (typeof A.getCharAutoMoodLabel === 'function' ? A.getCharAutoMoodLabel(ch) : (ch.moodState || '')) || '已留空';
    const polKey = `${ch.id}|${ch.name || ''}|${ch.avatar || ''}|${ch.role || ''}|${moodTxt}|${u?.name || ''}`;
    if (host.dataset.appliedKey === polKey) return;
    host.dataset.appliedKey = polKey;
    const avHtml = ch.avatar
      ? `<img src="${escapeAttr(ch.avatar)}" decoding="async" alt="">`
      : `<span style="font-size:36px;font-family:'Songti SC',Georgia,serif;color:var(--ink-2);">${escapeHtml((ch.name || '?')[0])}</span>`;
    host.innerHTML = `
      <div class="home-polaroid-carousel" id="homePolaroidSwipe">
        <div class="hpc-side hpc-side-left">
          <div class="hpc-vtext polaroid-shimmer" style="position:absolute;left:0;top:0;font-size:11px;">月光と茉莉花の囁きが</div>
          <div class="hpc-vtext polaroid-shimmer" style="position:absolute;right:0;bottom:14px;font-size:9px;opacity:.68;">静かな夜に</div>
        </div>
        <div class="hpc-frame">
          <div class="hpc-photo" id="homePolaroidAv" title="点击查看连接档案">${avHtml}</div>
          <div class="hpc-cap">
            <div class="hpc-name">${escapeHtml(ch.name)}</div>
            <span class="hpc-mood" id="homePolaroidMood" title="点击设置 TA 的状态">${moodTxt === '已留空' ? '设状态' : `“${escapeHtml(moodTxt)}”`}</span>
          </div>
          <div class="hpc-poem">${escapeHtml(ch.role || '日常')} · whispers of lilies…</div>
        </div>
        <div class="hpc-side">
          <button type="button" class="hpc-add-box" id="homePolaroidMaskBtn" title="切换面具（当前：${escapeAttr(u?.name || '我')}）">${ICONS.plus}</button>
          <div class="hpc-vtext polaroid-shimmer" style="font-size:9px;">静かな記録</div>
        </div>
      </div>
    `;
    if ($('#homePolaroidAv')) $('#homePolaroidAv').onclick = () => openCharBondModal(ch);
    if ($('#homePolaroidMood')) {
      $('#homePolaroidMood').onclick = () => openCharMoodModal(ch);
    }
    if ($('#homePolaroidMaskBtn')) {
      $('#homePolaroidMaskBtn').onclick = () => openHomeCharWheelSwitcher();
    }
  }

  function openCharMoodModal(ch) {
    if (!ch) return;
    const presets = ['悠闲逛街 · 心情不错', '手头有点忙 · 抽空看手机', '懒洋洋犯困 · 想聊天', '下雨听歌 · 情绪温柔'];
    openModal(`
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
        <h3 style="margin:0;">${escapeHtml(ch.name)}</h3>
        <button type="button" class="bare-del-btn" id="cmClearBtn" title="清空" aria-label="清空">${ICONS.trash}</button>
      </div>
      <div class="field">
        <label>快捷状态</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${presets.map((p) => `<button type="button" class="mini-btn cm-preset" data-v="${escapeAttr(p)}">${escapeHtml(p)}</button>`).join('')}
        </div>
      </div>
      <div class="field"><label>自定义作息 / 心情</label><input id="cmMoodInp" value="${escapeAttr(ch.moodState || '')}" placeholder="留空则随真实时间自动波动"></div>
      <div class="btn-row">
        <button class="btn accent" id="cmSaveBtn" type="button">保存</button>
        <button class="btn" id="cmAutoBtn" type="button">随时间自动</button>
      </div>
    `);
    if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
    $$('.cm-preset', $('#ovoModalBody')).forEach((b) => { b.onclick = () => { $('#cmMoodInp').value = b.dataset.v; }; });
    $('#cmClearBtn').onclick = () => {
      ch.moodState = '';
      ch.moodCleared = true;
      A.saveState();
      closeModal();
      syncAllUI();
      toast('已清空状态');
    };
    $('#cmAutoBtn').onclick = () => {
      ch.moodState = '';
      ch.moodCleared = false;
      A.saveState();
      closeModal();
      syncAllUI();
      toast('已恢复随时间自动作息');
    };
    $('#cmSaveBtn').onclick = () => {
      const val = $('#cmMoodInp').value.trim();
      ch.moodState = val;
      ch.moodCleared = !val;
      A.saveState();
      closeModal();
      syncAllUI();
      toast(val ? '已更新 TA 的当前状态' : '已留空状态');
    };
  }

  function closeHomeCharWheelSwitcher() {
    const ov = $('#maskSwitchOverlay');
    if (!ov) return;
    ov.classList.remove('show');
    setTimeout(() => { ov.remove(); }, 260);
  }

  function openHomeCharWheelSwitcher() {
    const list = A.state.chars || [];
    const curId = A.state.activeCharId || list[0]?.id || '';
    let ov = $('#maskSwitchOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'maskSwitchOverlay';
      ov.className = 'mask-switch-overlay';
      ov.innerHTML = `
        <div class="mask-switch-stage">
          <div class="mask-switch-track" id="maskSwitchTrack"></div>
        </div>
      `;
      (phoneScreen || document.body).appendChild(ov);
      ov.addEventListener('click', (e) => {
        if (e.target === ov) closeHomeCharWheelSwitcher();
      });
    }
    const track = $('#maskSwitchTrack', ov);
    track.innerHTML = list.map((c) => `
      <div class="mask-switch-item" data-mask-id="${escapeAttr(c.id)}">
        <div class="mask-switch-av">${A.avatarHtml(c)}</div>
        <div class="mask-switch-name">${escapeHtml(c.name || '角色')}</div>
      </div>
    `).join('') + `
      <div class="mask-switch-item" data-add-entity="1">
        <div class="mask-switch-av mask-switch-add-av"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>
        <div class="mask-switch-name">添加</div>
      </div>
    `;
    const items = $$('.mask-switch-item', track);
    let itemCenters = [];
    const measureItems = () => {
      itemCenters = items.map((it) => it.offsetLeft + it.offsetWidth / 2);
    };
    const updateFocus = () => {
      if (!itemCenters.length) measureItems();
      const cx = track.scrollLeft + track.clientWidth / 2;
      let bestItem = null;
      let bestDist = Infinity;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const d = Math.abs(itemCenters[i] - cx);
        if (d < bestDist) { bestDist = d; bestItem = it; }
        const norm = Math.min(1, d / 130);
        const scale = 1.08 - norm * 0.34;
        const opacity = Math.max(0.22, 1 - Math.pow(norm, 1.35) * 0.78);
        it.style.transform = `translate3d(0,0,0) scale(${scale.toFixed(3)})`;
        it.style.opacity = opacity.toFixed(3);
        it.style.zIndex = String(Math.round(50 - norm * 40));
        it.classList.remove('is-center');
      }
      if (bestItem) bestItem.classList.add('is-center');
      return bestItem;
    };
    let scrollTimer = null;
    let lastAutoId = curId;
    const selectChar = (id, closeAfter) => {
      if (id && id !== A.state.activeCharId) {
        A.state.activeCharId = id;
        A.saveState();
        syncAllUI();
      }
      if (closeAfter) closeHomeCharWheelSwitcher();
    };
    track.onscroll = () => {
      requestAnimationFrame(updateFocus);
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const centered = updateFocus();
        if (centered) {
          const targetLeft = centered.offsetLeft - (track.clientWidth - centered.offsetWidth) / 2;
          if (Math.abs(track.scrollLeft - targetLeft) > 2) {
            track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
          }
          if (centered.dataset.maskId && centered.dataset.maskId !== lastAutoId) {
            lastAutoId = centered.dataset.maskId;
            selectChar(centered.dataset.maskId, false);
          }
        }
      }, 90);
    };
    items.forEach((it) => {
      it.onclick = (e) => {
        e.stopPropagation();
        if (it.dataset.addEntity === '1') {
          closeHomeCharWheelSwitcher();
          A.openArchiveWithAnimation('char');
          return;
        }
        const id = it.dataset.maskId;
        if (it.classList.contains('is-center')) {
          selectChar(id, true);
        } else {
          const targetLeft = it.offsetLeft - (track.clientWidth - it.offsetWidth) / 2;
          track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
          lastAutoId = id;
          selectChar(id, false);
        }
      };
    });
    ov.classList.add('show');
    requestAnimationFrame(() => {
      measureItems();
      const activeEl = items.find((it) => it.dataset.maskId === curId) || items[0];
      if (activeEl) {
        track.scrollLeft = Math.max(0, activeEl.offsetLeft - (track.clientWidth - activeEl.offsetWidth) / 2);
      }
      updateFocus();
    });
  }

  function openCharBondModal(ch) {
    if (!ch) return;
    const msgs = (A.state.chats && A.state.chats[ch.id]) || [];
    const sinceStr = A.state.coupleSince;
    const days = sinceStr
      ? Math.max(1, Math.floor((new Date(dateISO() + 'T00:00:00').getTime() - new Date(sinceStr + 'T00:00:00').getTime()) / 86400000) + 1)
      : 1;
    const letterCount = (A.state.letters || []).filter((l) => l.fromId === ch.id || l.toId === ch.id).length;
    const bonds = [ch.role || '陪伴对象'];
    openModal(`
      <div class="bond-poster">
        <div class="bond-kicker">CONNECTION · ARCHIVE</div>
        <div class="bond-hero">
          <div class="bond-av">${A.avatarHtml(ch)}</div>
          <div style="flex:1;min-width:0;">
            <div class="bond-title">${escapeHtml(ch.name)}</div>
            <div class="bond-sub">${escapeHtml((typeof A.getCharAutoMoodLabel === 'function' ? A.getCharAutoMoodLabel(ch) : ch.moodState) || '♡')}</div>
          </div>
        </div>
        <div class="bond-metrics">
          <div class="bond-stat"><strong>${days}</strong><span>相识天数</span></div>
          <div class="bond-stat"><strong>${msgs.length}</strong><span>往来消息</span></div>
          <div class="bond-stat"><strong>${letterCount}</strong><span>往来信件</span></div>
        </div>
        <div class="bond-line-label">BOND / 已建立的联系</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${bonds.map((b) => `<span class="bond-tag">${escapeHtml(b)}</span>`).join('')}
        </div>
        <div class="bond-quote">${escapeHtml(ch.persona ? ch.persona.slice(0, 96) : '还没有写下更多印象，去聊天里多相处吧')}</div>
      </div>
      <div class="btn-row" style="justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn accent" id="bondGoChatBtn">去聊天</button>
      </div>
    `);
    $('#bondGoChatBtn').onclick = () => {
      closeModal();
      A.openSubView('messages', { charId: ch.id });
    };
  }

  function openUserScheduleModal(onBack) {
    const u = A.getCurrentUser();
    if (!u) return;
    if (!Array.isArray(u.schedules)) u.schedules = [];
    const todayStr = dateISO();
    const backSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
    openModal(`
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:8px;">
          ${typeof onBack === 'function' ? `<button type="button" class="bare-icon-act" id="usSchedBackBtn" title="返回" aria-label="返回" style="padding:2px;">${backSvg}</button>` : ''}
          <h3 style="margin:0;">今日日程表 · 行程安排</h3>
        </div>
        <span class="muted" style="font-size:10px;font-family:ui-monospace,monospace;">${todayStr}</span>
      </div>
      <div style="display:flex;align-items:center;gap:4px;margin-bottom:10px;">
        <input id="usSchedStartInp" type="time" value="${nowHM()}" title="开始时间" aria-label="开始时间" style="width:52px;flex:none;height:26px;padding:0;font-size:10.5px;line-height:26px;text-align:center;font-family:ui-monospace,monospace;border-radius:6px;border:1px solid var(--line);background:var(--card-2);color:var(--ink);">
        <span class="muted" style="font-size:11px;flex:none;">-</span>
        <input id="usSchedEndInp" type="time" value="" title="截止时间(可空)" aria-label="截止时间" style="width:52px;flex:none;height:26px;padding:0;font-size:10.5px;line-height:26px;text-align:center;font-family:ui-monospace,monospace;border-radius:6px;border:1px solid var(--line);background:var(--card-2);color:var(--ink);">
        <input id="usSchedTitleInp" placeholder="行程内容" style="flex:1;min-width:0;height:26px;padding:0 8px;font-size:11px;border-radius:6px;border:1px solid var(--line);background:var(--card-2);color:var(--ink);">
        <button type="button" class="mini-btn accent" id="usSchedAddBtn" style="flex:none;height:26px;padding:0 9px;font-size:10.5px;">添加</button>
      </div>
      <div id="usSchedList" style="max-height:152px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;"></div>
    `);
    if (typeof onBack === 'function') {
      if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
      if ($('#usSchedBackBtn')) $('#usSchedBackBtn').onclick = () => onBack();
    }
    const drawUserSchedules = () => {
      const box = $('#usSchedList');
      if (!box) return;
      const list = (u.schedules || []).filter((s) => !s.date || s.date === todayStr);
      if (!list.length) {
        box.innerHTML = '<div class="muted" style="padding:18px 0;text-align:center;">今日暂无行程安排</div>';
        return;
      }
      box.innerHTML = list.map((s) => `
        <div class="picker-item" style="margin:0;padding:6px 9px;gap:8px;" data-usid="${escapeAttr(s.id)}">
          <input type="checkbox" class="us-sched-chk" ${s.done ? 'checked' : ''} style="width:15px;height:15px;flex:none;">
          <div style="flex:1;min-width:0;font-size:12px;${s.done ? 'text-decoration:line-through;opacity:.55;' : ''}">
            ${s.time ? `<span style="font-family:ui-monospace,monospace;color:var(--accent);font-weight:700;margin-right:6px;">${escapeHtml(s.time)}</span>` : ''}
            <span>${escapeHtml(s.title || '')}</span>
          </div>
          <button type="button" class="bare-del-btn us-sched-del" title="删除" aria-label="删除">${ICONS.trash}</button>
        </div>
      `).join('');
      $$('.us-sched-chk', box).forEach((chk) => {
        chk.onchange = () => {
          const sid = chk.closest('[data-usid]').dataset.usid;
          const item = (u.schedules || []).find((x) => x.id === sid);
          if (item) { item.done = chk.checked; A.saveState(); drawUserSchedules(); }
        };
      });
      $$('.us-sched-del', box).forEach((delBtn) => {
        delBtn.onclick = () => {
          const sid = delBtn.closest('[data-usid]').dataset.usid;
          u.schedules = (u.schedules || []).filter((x) => x.id !== sid);
          A.saveState();
          drawUserSchedules();
        };
      });
    };
    drawUserSchedules();
    const addSched = () => {
      const startT = ($('#usSchedStartInp')?.value || '').trim();
      const endT = ($('#usSchedEndInp')?.value || '').trim();
      const title = ($('#usSchedTitleInp')?.value || '').trim();
      if (!title) return toast('先填写行程内容');
      const timeLabel = startT ? (endT ? `${startT}~${endT}` : startT) : (endT ? `~${endT}` : '');
      u.schedules.unshift({ id: uid('usch'), date: todayStr, time: timeLabel, startTime: startT, endTime: endT, title, done: false });
      if ($('#usSchedEndInp')) $('#usSchedEndInp').value = '';
      if ($('#usSchedTitleInp')) $('#usSchedTitleInp').value = '';
      A.saveState();
      drawUserSchedules();
    };
    $('#usSchedAddBtn').onclick = addSched;
    $('#usSchedTitleInp').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addSched(); } };
  }

  function openUserStatusModal() {
    const u = A.getCurrentUser();
    if (!u) return;
    if (!Array.isArray(u.schedules)) u.schedules = [];
    const poses = [
      { key: '日常', svg: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.6"><circle cx="12" cy="8" r="3.5"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>', desc: '精神在线，自在状态' },
      { key: '忙碌', svg: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.6"><path d="M4 20h16M7 16l9.5-9.5 2.5 2.5L9.5 18.5H7z"/></svg>', desc: '专注手头事情中' },
      { key: '小憩', svg: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.6"><path d="M18 14.5A6.5 6.5 0 0 1 9.5 6a6.5 6.5 0 1 0 8.5 8.5z"/></svg>', desc: '有些困倦，正在休息' },
      { key: '开心', svg: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.6"><path d="M12 4v16M4 12h16M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>', desc: '心情明亮，活力满满' },
      { key: '不适', svg: '<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" stroke-width="1.6"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>', desc: '身体略微欠佳，需要照顾' }
    ];
    let chosenPose = u.spritePose || '日常';
    const curPose = poses.find((p) => p.key === chosenPose) || poses[0];
    openModal(`
      <div class="user-sprite-box">
        <div class="user-sprite-fig">
          <span id="usSpriteSvg">${curPose.svg}</span>
          <span class="user-sprite-badge" id="usSpriteBadge">${escapeHtml(curPose.key)}</span>
        </div>
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:700;color:var(--ink);">${escapeHtml(u.name || '我')} 的现状态</div>
          <div class="muted" id="usPoseDesc">${curPose.desc}</div>
        </div>
        <button type="button" class="bare-icon-act" id="usOpenSchedBtn" title="今日日程表" aria-label="今日日程表" style="flex:none;padding:6px;">
          <svg viewBox="0 0 24 24" style="width:20px;height:20px;"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 9.5h17"/><path d="M8 13.5h3M13 13.5h3M8 17h5"/></svg>
        </button>
      </div>
      <div class="field">
        <label>选择小人状态</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${poses.map((p) => `<button type="button" class="mini-btn us-pose-btn ${p.key === chosenPose ? 'accent' : ''}" data-pose="${p.key}" data-desc="${p.desc}">${p.key}</button>`).join('')}
        </div>
      </div>
      <div class="field"><label>此刻在做什么</label><input id="usDoingInp" placeholder="例如：在喝冰美式、刚洗完澡" value="${escapeAttr(u.doing || '')}"></div>
      <div class="field"><label>健康状态</label><input id="usHealthInp" placeholder="例如：良好 / 精力充沛" value="${escapeAttr(u.health || '良好')}"></div>
      <div class="field"><label>当前位置</label><input id="usLocInp" placeholder="例如：家里 / 咖啡馆" value="${escapeAttr(u.location || A.state.userCity || '')}"></div>
      <div class="btn-row" style="justify-content:flex-end;gap:8px;"><button type="button" class="btn" id="usCancelBtn">取消</button><button type="button" class="btn accent" id="usSaveBtn">保存</button></div>
      `);
      if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
      $('#usCancelBtn').onclick = closeModal;
      $('#usOpenSchedBtn').onclick = () => {
        u.spritePose = chosenPose;
        u.doing = $('#usDoingInp').value.trim();
        u.health = $('#usHealthInp').value.trim() || '良好';
        u.location = $('#usLocInp').value.trim();
        openUserScheduleModal(() => openUserStatusModal());
      };
    $$('.us-pose-btn', $('#ovoModalBody')).forEach((b) => {
      b.onclick = () => {
        chosenPose = b.dataset.pose;
        $$('.us-pose-btn', $('#ovoModalBody')).forEach((x) => x.classList.remove('accent'));
        b.classList.add('accent');
        const fp = poses.find((p) => p.key === chosenPose);
        if (fp) $('#usSpriteSvg').innerHTML = fp.svg;
        $('#usSpriteBadge').textContent = chosenPose;
        $('#usPoseDesc').textContent = b.dataset.desc;
      };
    });
    $('#usSaveBtn').onclick = () => {
      u.spritePose = chosenPose;
      u.doing = $('#usDoingInp').value.trim();
      u.health = $('#usHealthInp').value.trim() || '良好';
      u.location = $('#usLocInp').value.trim();
      A.saveState();
      closeModal();
      syncAllUI();
      toast('现状态已更新');
    };
  }

  function formatAnnivDiff(item) {
    if (!item || !item.date) return '点击添加纪念日';
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const t = new Date(item.date + 'T00:00:00');
    if (Number.isNaN(t.getTime())) return '日期格式无效';
    const diff = Math.round((t - today) / 86400000);
    if (diff === 0) return '就是今天 ♡';
    if (diff > 0) return `还有 ${diff} 天`;
    return `已过去 ${Math.abs(diff)} 天`;
  }

  function openAnnivModal() {
    if (!Array.isArray(A.state.anniversaries)) A.state.anniversaries = [];
    const draw = () => {
      const list = A.state.anniversaries;
      openModal(`
        <h3>纪念日管理</h3>
        <div class="field"><label>纪念日名称</label><input id="anTitleInp" placeholder="如：初遇 / 恋爱纪念 / 生日"></div>
        <div style="display:flex;gap:6px;align-items:center;margin-bottom:10px;">
          <input id="anDateInp" type="date" style="flex:1;height:34px;border:1px solid var(--line);border-radius:8px;padding:0 8px;background:var(--card-2);font-size:12px;">
          <button type="button" class="btn accent" id="anAddBtn">+ 存入</button>
        </div>
        <div style="max-height:132px;overflow-y:auto;padding-right:2px;">
          ${list.length ? list.map((it, i) => `
            <div class="setting-row">
              <div style="flex:1;min-width:0;cursor:pointer;" data-anpick="${it.id}">
                <div class="sr-label">${escapeHtml(it.title)}</div>
                <div class="sr-sub">${escapeHtml(it.date)} · ${escapeHtml(formatAnnivDiff(it))}</div>
              </div>
              <button type="button" class="bare-del-btn" data-andel="${i}">×</button>
            </div>
          `).join('') : '<div class="muted">暂无纪念日记录</div>'}
        </div>
      `);
      $('#anAddBtn').onclick = () => {
        const title = $('#anTitleInp').value.trim();
        const date = $('#anDateInp').value;
        if (!title || !date) return toast('请填写名称和日期');
        const item = { id: uid('an'), title, date };
        A.state.anniversaries.unshift(item);
        A.state.activeAnniversaryId = item.id;
        A.saveState();
        syncAllUI();
        draw();
      };
      $$('[data-anpick]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          A.state.activeAnniversaryId = el.dataset.anpick;
          A.saveState();
          closeModal();
          syncAllUI();
        };
      });
      $$('[data-andel]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          A.state.anniversaries.splice(Number(el.dataset.andel), 1);
          A.saveState();
          syncAllUI();
          draw();
        };
      });
    };
    draw();
  }

  if ($('#hcCoupleCard')) {
    const coupleCard = $('#hcCoupleCard');
    let holdTimer = null;
    let holdStartX = 0;
    let holdStartY = 0;
    const LONG_PRESS_DURATION = 520;

    const openDateModal = () => {
      const curDate = A.state.coupleSince || dateISO();
      openModal(`
        <h3>设置在一起的日期</h3>
        <div class="field">
          <label>开始日期</label>
          <input id="hcCoupleModalDateInp" type="date" value="${escapeAttr(curDate)}">
        </div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn" id="hcCoupleModalCancelBtn">取消</button>
          <button type="button" class="btn accent" id="hcCoupleModalSaveBtn">保存</button>
        </div>
      `, false, 'bottom');
      $('#hcCoupleModalCancelBtn').onclick = closeModal;
      $('#hcCoupleModalSaveBtn').onclick = () => {
        const val = $('#hcCoupleModalDateInp').value;
        if (val) {
          A.state.coupleSince = val;
          A.saveState();
          syncAllUI(true);
          closeModal();
          toast(`已设置在一起日期：${val.replace(/-/g, '.')}`);
        }
      };
    };

    const cancelHold = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
    };

    coupleCard.addEventListener('pointerdown', (e) => {
      if (layoutEditMode) return;
      holdStartX = e.clientX;
      holdStartY = e.clientY;
      cancelHold();
      holdTimer = setTimeout(() => {
        holdTimer = null;
        openDateModal();
      }, LONG_PRESS_DURATION);
    });

    coupleCard.addEventListener('pointermove', (e) => {
      if (!holdTimer) return;
      if (Math.abs(e.clientX - holdStartX) > 10 || Math.abs(e.clientY - holdStartY) > 10) {
        cancelHold();
      }
    });

    coupleCard.addEventListener('pointerup', cancelHold);
    coupleCard.addEventListener('pointerleave', cancelHold);
    coupleCard.addEventListener('pointercancel', cancelHold);
    coupleCard.addEventListener('contextmenu', (e) => e.preventDefault());

  }

  function openAnnivRemindModal() {
    openModal(`
      <h3>提示</h3>
      <p style="font-size:12.5px;line-height:1.65;color:var(--ink-2);margin:0 0 14px;">还没有纪念日，请先添加一个纪念日。</p>
      <div class="btn-row" style="justify-content:flex-end;">
        <button type="button" class="btn" id="anRemindCancelBtn">知道了</button>
        <button type="button" class="btn accent" id="anRemindAddBtn">去添加</button>
      </div>
    `, false, 'bottom');
    $('#anRemindCancelBtn').onclick = closeModal;
    $('#anRemindAddBtn').onclick = () => openAnnivModal();
  }

  if ($('#homePetWidget')) {
    $('#homePetWidget').onclick = () => A.openSubView('pet');
  }
  if ($('#homeQaWidget')) {
    $('#homeQaWidget').onclick = (e) => {
      const chip = e.target.closest('[data-qahub-jump]');
      A.openSubView('qa_hub', chip ? { tab: chip.dataset.qahubJump } : {});
    };
  }
  if ($('#homeAdvWidget')) {
    $('#homeAdvWidget').onclick = () => A.openSubView('adventure');
  }
  if ($('#mapEntryCard')) $('#mapEntryCard').onclick = () => A.openSubView('map');
  if ($('#annivEntryCard')) {
    $('#annivEntryCard').onclick = (e) => {
      if (e.target.closest('button')) return;
      openAnnivModal();
    };
  }
  if ($('#annivMoreBtn')) $('#annivMoreBtn').onclick = (e) => { e.stopPropagation(); openAnnivModal(); };
  if ($('#annivLoopBtn')) {
    $('#annivLoopBtn').onclick = (e) => {
      e.stopPropagation();
      const list = A.state.anniversaries || [];
      if (!list.length) return openAnnivRemindModal();
      A.state.annivAutoLoop = !A.state.annivAutoLoop;
      if (A.state.annivAutoLoop) {
        A.state.annivLoopDate = dateISO();
        if (list.length > 1) {
          const curIdx = list.findIndex((x) => x.id === A.state.activeAnniversaryId);
          A.state.activeAnniversaryId = list[(curIdx + 1) % list.length].id;
        }
      }
      A.saveState();
      syncAllUI();
      toast(A.state.annivAutoLoop ? '已开启纪念日每日轮播' : '已关闭纪念日每日轮播');
    };
  }
  if ($('#annivNextBtn')) {
    $('#annivNextBtn').onclick = (e) => {
      e.stopPropagation();
      const list = A.state.anniversaries || [];
      if (!list.length) return openAnnivRemindModal();
      openModal(`
        <h3>选择展示的纪念日</h3>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:148px;overflow-y:auto;padding-right:2px;">
          ${list.map((it) => `
            <div class="picker-item ${it.id === A.state.activeAnniversaryId ? 'selected' : ''}" data-anchoose="${it.id}">
              <div class="picker-main">
                <div class="picker-name">${escapeHtml(it.title)}</div>
                <div class="picker-role">${escapeHtml(it.date)} · ${escapeHtml(formatAnnivDiff(it))}</div>
              </div>
              ${it.id === A.state.activeAnniversaryId ? '<span style="color:var(--accent);font-weight:700;">✓</span>' : ''}
            </div>
          `).join('')}
        </div>
      `);
      $$('[data-anchoose]', $('#ovoModalBody')).forEach((el) => {
        el.onclick = () => {
          A.state.activeAnniversaryId = el.dataset.anchoose;
          A.saveState();
          closeModal();
          syncAllUI();
        };
      });
    };
  }
  if ($('#annivAiBtn')) {
    $('#annivAiBtn').onclick = async (e) => {
      e.stopPropagation();
      const ch = A.getActiveChar();
      if (!ch) return toast('请先创建角色');
      const ctrl = A.toggleAiTask('home_anniv');
      if (!ctrl) return;
      toast('正在生成纪念日寄语…');
      try {
        const res = await A.callAI(
          A.buildCharSystemPrompt(ch, '', '', ch.id, { skipChatProtocol: true }),
          [{ role: 'user', content: `今天是 ${dateISO()}。请直接只输出一行纪念日记录，不要输出思考过程、多余解释或其它符号，严格使用格式：标题｜YYYY-MM-DD（标题15字以内）` }],
          180,
          { signal: ctrl.signal }
        );
        if (res.aborted) return;
        if (res.ok) {
          const rawOut = String(res.text || '').trim().split(/\r?\n/).find((l) => l.trim()) || '';
          const cleanOut = rawOut.split('>>>')[0].replace(/\[[^\]]*\]/g, '').trim();
          const ps = cleanOut.split(/[｜|]/);
          const titleStr = (ps[0] || '').trim() || '特别的一天';
          const dateMatch = cleanOut.match(/\d{4}-\d{2}-\d{2}/);
          const item = { id: uid('an'), title: titleStr.slice(0, 24), date: dateMatch ? dateMatch[0] : dateISO() };
          if (!Array.isArray(A.state.anniversaries)) A.state.anniversaries = [];
          A.state.anniversaries.unshift(item);
          A.state.activeAnniversaryId = item.id;
          A.saveState();
          syncAllUI(true);
          toast(`已新增纪念日：${item.title}`);
        } else toast(res.error || '请先配置 API');
      } finally {
        A.clearAiTask('home_anniv', ctrl);
      }
    };
  }

  if ($('#walletEntryCard')) {
    $('#walletEntryCard').onclick = (e) => {
      if (e.target.closest('#walletTopUpBtn')) return;
      A.openSubView('wallet');
    };
  }
  if ($('#walletTopUpBtn')) {
    $('#walletTopUpBtn').onclick = (e) => {
      e.stopPropagation();
      A.state.walletBalance = Number(A.state.walletBalance || 0) + 100;
      if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
      A.state.walletLogs.unshift({ id: uid('wl'), delta: 100, reason: '首页快捷充值', time: `${monthDay()} ${nowHM()}` });
      A.saveState();
      syncAllUI();
      toast('钱包已充值 ¥100.00');
    };
  }

  A.openUserStatusModal = openUserStatusModal;
  if ($('#editUserStatusBtn')) $('#editUserStatusBtn').onclick = openUserStatusModal;
  if ($('#profileCharAv')) {
    $('#profileCharAv').onclick = () => openUserCardModal(A.getCurrentUser());
  }

  function openUserCardModal(u) {
    if (!u) return;
    const pocketCnt = (A.state.pocketItems || []).length;
    const albumCnt = (A.state.polaroids || []).length;
    const totalBal = Number(A.state.walletBalance || 0);
    const drawCard = () => {
      const bgStyle = u.cardBg ? `background-image:url('${escapeAttr(u.cardBg)}');` : '';
      openModal(`
        <div class="user-poster">
          <div class="up-cover-zone" style="${bgStyle}">
            <div class="up-top">
              <div style="flex:1;min-width:0;padding-right:16px;">
                <div class="up-issue">NO.${String(albumCnt + pocketCnt + 1).padStart(3, '0')} · PASSBOOK</div>
                <div class="up-big-name">${escapeHtml(u.name || '我')}</div>
                <div class="up-role-line">${escapeHtml(u.spritePose || '日常')}${u.doing ? ' · ' + escapeHtml(u.doing) : ''}</div>
              </div>
              <div class="up-sq-av">${A.avatarHtml(u)}</div>
            </div>
          </div>
          <div class="up-lower-zone">
            <div class="up-ledger">
              <div class="up-row"><span class="k">MOOD / HEALTH</span><span class="v">${escapeHtml(u.mood || '平静')} · ${escapeHtml(u.health || '良好')}</span></div>
              <div class="up-row"><span class="k">POCKET &amp; MEMORIES</span><span class="v">${pocketCnt} 件口袋物品 · ${albumCnt} 张拍立得</span></div>
              <div class="up-row"><span class="k">WALLET</span><span class="v">¥${totalBal.toFixed(2)}</span></div>
            </div>
            ${(u.role || u.persona) ? `<div class="up-persona-box">${escapeHtml((u.role ? u.role + ' — ' : '') + (u.persona || ''))}</div>` : ''}
            <div class="up-foot-bar">
              <span class="muted" style="font-style:italic;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(u.signature || u.bio || '暂无个性签名')}</span>
              <div style="display:flex;gap:6px;flex:none;">
                <button type="button" class="mini-btn" id="ucBgUploadBtn">换背景</button>
                ${u.cardBg ? `<button type="button" class="mini-btn danger" id="ucBgClearBtn">清背景</button>` : ''}
                <input type="file" id="ucBgFileInp" accept="image/*" hidden>
              </div>
            </div>
          </div>
        </div>
      `);
      $('#ucBgUploadBtn').onclick = () => $('#ucBgFileInp').click();
      $('#ucBgFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        u.cardBg = await A.readAndCompressImage(f, 800, 0.85);
        A.saveState();
        drawCard();
      };
      if ($('#ucBgClearBtn')) {
        $('#ucBgClearBtn').onclick = () => { u.cardBg = ''; A.saveState(); drawCard(); };
      }
    };
    drawCard();
  }

  if ($('#letterToBtn')) {
    $('#letterToBtn').onclick = (e) => {
      e.stopPropagation();
      A.openLetterToPicker();
    };
  }
  if ($('#openLettersBtn')) {
    $('#openLettersBtn').onclick = () => A.openSubView('letters', { reset: true });
  }

  $$('[data-open-view]').forEach((btn) => {
    btn.onclick = (e) => {
      if (layoutEditMode || justExitedDrag) {
        justExitedDrag = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      A.openSubView(btn.dataset.openView);
    };
  });

  if ($('#accSaveSnapshotBtn')) $('#accSaveSnapshotBtn').onclick = () => { A.saveState(true); toast('当前账号数据已保存'); };
  if ($('#accSwitchBtn')) {
    $('#accSwitchBtn').onclick = () => {
      const hasAccounts = Object.keys(A.accountsReg.accounts || {}).length > 0;
      openAuthOverlay(hasAccounts ? 'lock' : 'login');
    };
  }
  if ($('#accChangePwdBtn')) {
    $('#accChangePwdBtn').onclick = () => {
      const uname = A.accountsReg.currentAccount;
      const acc = uname && A.accountsReg.accounts[uname];
      if (!acc) return toast('请先登录账号');
      openModal(`
        <h3>修改账号密码</h3>
        <div class="field"><label>原密码</label><input id="cpOldPwd" type="password"></div>
        <div class="field"><label>新密码（至少4位）</label><input id="cpNewPwd" type="password"></div>
        <div class="field"><label>确认新密码</label><input id="cpConfirmPwd" type="password"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="cpSaveBtn">确认修改</button></div>
      `);
      $('#cpSaveBtn').onclick = () => {
        if (acc.pwdHash !== A.simplePwdHash($('#cpOldPwd').value)) return toast('原密码不正确');
        const np = $('#cpNewPwd').value;
        if (np.length < 4) return toast('新密码至少 4 位');
        if (np !== $('#cpConfirmPwd').value) return toast('两次输入的新密码不一致');
        acc.pwdHash = A.simplePwdHash(np);
        A.saveAccountsReg();
        closeModal();
        toast('密码修改成功');
      };
    };
  }
  if ($('#accLogoutBtn')) {
    $('#accLogoutBtn').onclick = () => {
      A.saveState(true);
      A.accountsReg.currentAccount = null;
      A.accountsReg.guestMode = false;
      A.saveAccountsReg();
      openAuthOverlay();
    };
  }

  if ($('#settingsMaskPhoneSwitch')) {
    $('#settingsMaskPhoneSwitch').onclick = () => {
      A.state.maskPhoneDigits = !A.state.maskPhoneDigits;
      A.saveState();
      syncAllUI();
    };
  }
  if ($('#settingsResetAllBtn')) {
    $('#settingsResetAllBtn').onclick = async () => {
      const ch = A.getActiveChar();
      if (!ch || typeof A.triggerResetNoticeToChar !== 'function') return;
      if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
      const res = await A.triggerResetNoticeToChar(ch);
      if (res?.ok) toast(`${ch.name} 发来消息：${(res.firstLine || '').slice(0, 22)}`);
    };
  }

  $$('#themeDotsWrap .theme-dot').forEach((d) => {
    d.onclick = () => {
      A.state.theme = d.dataset.t;
      A.saveState();
      A.applyAppearance();
    };
  });
  const bindCustomColor = (id, key) => {
    const el = $(id);
    if (!el) return;
    el.oninput = (e) => {
      if (!A.state.customColors) A.state.customColors = { bg: '#ffffff', ink: '#1b1b1b', pink: '#f3a6c0' };
      A.state.customColors[key] = e.target.value;
      A.state.theme = 'custom';
      A.applyAppearance();
    };
    el.onchange = () => A.saveState();
  };
  bindCustomColor('#ccBg', 'bg');
  bindCustomColor('#ccInk', 'ink');
  bindCustomColor('#ccPink', 'pink');

  if ($('#bgVeilRange')) {
    $('#bgVeilRange').oninput = (e) => {
      A.state.bgVeil = parseFloat(e.target.value);
      A.applyAppearance();
    };
    $('#bgVeilRange').onchange = () => A.saveState();
  }
  if ($('#glassSwitch')) {
    $('#glassSwitch').onchange = (e) => {
      A.state.glass = e.target.checked;
      A.saveState();
      A.applyAppearance();
    };
  }

  let _syncTimer = null;
  let _syncPending = false;
  function syncAllUI(immediate = false) {
    if (!immediate && A.currentSubView) {
      _syncPending = true;
      return;
    }
    if (!immediate) {
      if (_syncTimer) return;
      _syncTimer = requestAnimationFrame(() => {
        _syncTimer = null;
        _syncAllUINow();
      });
      return;
    }
    if (_syncTimer) {
      cancelAnimationFrame(_syncTimer);
      _syncTimer = null;
    }
    _syncAllUINow();
  }

  function flushHomeSync() {
    if (_syncPending) {
      _syncPending = false;
      syncAllUI(true);
    }
  }

  function _syncAllUINow() {
    if (typeof A.autoTickExpiredSchedules === 'function') A.autoTickExpiredSchedules();
    const ch = A.getActiveChar();
    const u = A.getCurrentUser();
    const toCh = A.getChar(A.state.letterToId) || ch;
    const acc = A.accountsReg.currentAccount ? A.accountsReg.accounts[A.accountsReg.currentAccount] : null;

    const nowD = new Date();
    const wDaysCn = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const wDaysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const mNamesEn = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.', 'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.'];
    if ($('#hcClockTime')) $('#hcClockTime').textContent = `${String(nowD.getHours()).padStart(2, '0')}:${String(nowD.getMinutes()).padStart(2, '0')}`;
    if ($('#hcDateStr')) $('#hcDateStr').textContent = `${nowD.getFullYear()}年${nowD.getMonth() + 1}月${nowD.getDate()}日`;
    if ($('#hcWeekStr')) $('#hcWeekStr').textContent = wDaysCn[nowD.getDay()];
    if ($('#hcMemoDateEn')) $('#hcMemoDateEn').textContent = `${nowD.getDate()} ${mNamesEn[nowD.getMonth()]} ${wDaysEn[nowD.getDay()]}`;
    if ($('#hcCityMini')) $('#hcCityMini').textContent = `◎ ${A.state.userCity || '当前城市'}`;
    if ($('#hcTrackMini')) $('#hcTrackMini').textContent = A.state.currentTrack?.title || 'Small Happiness';
    if ($('#hcCharMiniAv1')) {
      const k1 = ch ? `${ch.id}:${ch.avatar || ''}:${ch.name || ''}` : 'C';
      if ($('#hcCharMiniAv1').dataset.appliedKey !== k1) {
        $('#hcCharMiniAv1').dataset.appliedKey = k1;
        $('#hcCharMiniAv1').innerHTML = ch ? A.avatarHtml(ch) : 'C';
      }
    }
    if ($('#hcCharMiniAv2')) {
      const k2 = u ? `${u.id}:${u.avatar || ''}:${u.name || ''}` : 'U';
      if ($('#hcCharMiniAv2').dataset.appliedKey !== k2) {
        $('#hcCharMiniAv2').dataset.appliedKey = k2;
        $('#hcCharMiniAv2').innerHTML = u ? A.avatarHtml(u) : 'U';
      }
    }
    if ($('#hcCoupleUserAv')) {
      const ku = `${u?.avatar || ''}:${(u?.name || '我').slice(0, 1)}`;
      if ($('#hcCoupleUserAv').dataset.appliedKey !== ku) {
        $('#hcCoupleUserAv').dataset.appliedKey = ku;
        $('#hcCoupleUserAv').innerHTML = u?.avatar ? `<img src="${escapeAttr(u.avatar)}" decoding="async" alt="">` : escapeHtml((u?.name || '我').slice(0, 1));
      }
    }
    if ($('#hcCoupleCharAv')) {
      const kc = `${ch?.avatar || ''}:${(ch?.name || 'TA').slice(0, 1)}`;
      if ($('#hcCoupleCharAv').dataset.appliedKey !== kc) {
        $('#hcCoupleCharAv').dataset.appliedKey = kc;
        $('#hcCoupleCharAv').innerHTML = ch?.avatar ? `<img src="${escapeAttr(ch.avatar)}" decoding="async" alt="">` : escapeHtml((ch?.name || 'TA').slice(0, 1));
      }
    }
    const sinceStr = A.state.coupleSince || dateISO();
    if ($('#hcCoupleSince')) $('#hcCoupleSince').textContent = sinceStr.replace(/-/g, '.');
    const cDays = A.state.coupleSince
      ? Math.max(1, Math.floor((new Date(dateISO() + 'T00:00:00').getTime() - new Date(sinceStr + 'T00:00:00').getTime()) / 86400000) + 1)
      : 1;
    if ($('#hcCoupleDays')) $('#hcCoupleDays').textContent = String(Number.isFinite(cDays) ? cDays : 1);
    const firstPol = (A.state.polaroids || [])[0];
    if ($('#hcPhotoThumb')) {
      const thumbSrc = firstPol?.url || ch?.avatar || '';
      if ($('#hcPhotoThumb').dataset.appliedSrc !== thumbSrc) {
        $('#hcPhotoThumb').dataset.appliedSrc = thumbSrc;
        $('#hcPhotoThumb').innerHTML = thumbSrc ? `<img src="${escapeAttr(thumbSrc)}" decoding="async" alt="">` : '';
      }
    }

    if ($('#pdPillAv')) {
      const pillAvSrc = ch?.avatar || '';
      if ($('#pdPillAv').dataset.appliedSrc !== pillAvSrc) {
        $('#pdPillAv').dataset.appliedSrc = pillAvSrc;
        $('#pdPillAv').innerHTML = pillAvSrc ? `<img src="${escapeAttr(pillAvSrc)}" decoding="async" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">` : '';
      }
    }
    if ($('#pdPillLine1')) $('#pdPillLine1').textContent = ch ? `${ch.name.toUpperCase()}@` : 'ACCOUNT-NUMBER@';
    if ($('#pdPillLine2')) $('#pdPillLine2').textContent = `${u.name} · ARCHIVE`;

    renderPolaroid();
    renderHomePolaroidHost();
    if (typeof A.syncHomeMusicCard === 'function') A.syncHomeMusicCard();

    if ($('#walletAmount')) $('#walletAmount').textContent = `¥${Number(A.state.walletBalance || 0).toFixed(2)}`;
    if ($('#homeFlightCharAv')) {
      const fKey = ch ? `${ch.id}:${ch.avatar || ''}:${ch.name || ''}` : 'plane';
      if ($('#homeFlightCharAv').dataset.appliedKey !== fKey) {
        $('#homeFlightCharAv').dataset.appliedKey = fKey;
        $('#homeFlightCharAv').innerHTML = ch ? A.avatarHtml(ch) : '✈';
      }
    }
    if ($('#homeCityCode')) $('#homeCityCode').textContent = (A.state.userCity || 'LOC').slice(0, 4).toUpperCase();
    if ($('#homePinCountTag')) $('#homePinCountTag').textContent = `${(A.state.mapPins || []).length} 地点`;
    if ($('#homeUserPosLabel')) $('#homeUserPosLabel').textContent = A.state.userCity || '当前城市';
    if ($('#homeCharPosLabel')) $('#homeCharPosLabel').textContent = ch ? ch.name : '足迹地图';

    const calKey = `${selectedCalISO}|${homeCalYear}-${homeCalMonth}|${(A.state.anniversaries || []).map((x) => x.date).join(',')}|${dateISO()}`;
    if ($('#homeCalGrid')?.dataset.appliedKey !== calKey) {
      if ($('#homeCalGrid')) $('#homeCalGrid').dataset.appliedKey = calKey;
      renderHomeCalendar();
    }
    const qh = A.state.qaHub || {};
    const latestAnon = qh.anonBox?.[0];
    const qaTarget = (latestAnon?.charId ? A.getChar(latestAnon.charId) : null) || ch;
    if ($('#homeQaTitle')) {
      $('#homeQaTitle').textContent = qaTarget ? `${qaTarget.name} · 问答` : '问答手账';
    }
    if ($('#homeQaPreviewQ')) {
      $('#homeQaPreviewQ').textContent = latestAnon
        ? String(latestAnon.answer || latestAnon.question || '')
        : `最高默契 ${qh.quizBest || 0}/5 · 点击进入`;
    }
    if ($('#homeQaAv')) {
      const qaAvKey = qaTarget ? `${qaTarget.id}:${qaTarget.avatar || ''}:${qaTarget.name || ''}` : 'TA';
      if ($('#homeQaAv').dataset.appliedKey !== qaAvKey) {
        $('#homeQaAv').dataset.appliedKey = qaAvKey;
        $('#homeQaAv').innerHTML = qaTarget ? A.avatarHtml(qaTarget) : 'TA';
      }
    }
    const petObj = A.state.pet || {};
    const petSpecies = petObj.species || '垂耳小兔';
    const petFaces = {
      '垂耳小兔': '(՞╹  ̫ ╹՞)ᐝ',
      '奶牛猫': '(=⩌  ̫ ⩌=)',
      '小柴犬': '∪･ᴥ･∪'
    };
    if ($('#homePetLvl')) $('#homePetLvl').textContent = `Lv.${petObj.level || 1}`;
    if ($('#homePetName')) $('#homePetName').textContent = petObj.name || '糯米团';
    if ($('#homePetFace')) $('#homePetFace').textContent = petObj.isDead ? '(×_×)' : (petFaces[petSpecies] || '(՞╹  ̫ ╹՞)ᐝ');
    if ($('#homePetStatus')) {
      const stTxt = petObj.isDead ? '需要照顾' : ((petObj.hunger ?? 78) < 35 ? '有点饿了' : ((petObj.mood ?? 84) < 40 ? '想你陪它' : '元气满满'));
      $('#homePetStatus').textContent = stTxt;
    }
    if ($('#homePetHearts')) {
      const filled = Math.max(1, Math.min(5, Math.round((petObj.mood ?? 84) / 20)));
      $('#homePetHearts').textContent = `${'♥ '.repeat(filled)}${'♡ '.repeat(5 - filled)}`.trim();
    }
    const advObj = A.state.textAdventure?.current;
    if ($('#homeAdvTitle')) $('#homeAdvTitle').textContent = advObj ? (advObj.title || '冒险进行中') : '文字冒险';
    if ($('#homeAdvSub')) $('#homeAdvSub').textContent = advObj ? (advObj.location || advObj.goal || '探索中…') : '高自由异世界 · D20检定';
    if ($('#homeAdvTurn')) $('#homeAdvTurn').textContent = advObj ? `T.${advObj.turn || 1}` : 'NEW';
    if ($('#homeAdvHp')) $('#homeAdvHp').textContent = advObj ? `HP ${advObj.hp ?? 100}` : `${(A.state.textAdventure?.endings || []).length} 结局`;
    renderTodos();
    const anList = A.state.anniversaries || [];
    if (A.state.annivAutoLoop && anList.length > 1) {
      const todayKey = dateISO();
      if (A.state.annivLoopDate !== todayKey) {
        const curIdx = anList.findIndex((x) => x.id === A.state.activeAnniversaryId);
        A.state.activeAnniversaryId = anList[(curIdx + 1) % anList.length].id;
        A.state.annivLoopDate = todayKey;
        A.saveState();
      }
    }
    if ($('#annivLoopBtn')) {
      if (!anList.length && A.state.annivAutoLoop) {
        A.state.annivAutoLoop = false;
        A.saveState();
      }
      $('#annivLoopBtn').style.background = A.state.annivAutoLoop ? 'var(--accent)' : '';
      $('#annivLoopBtn').style.color = A.state.annivAutoLoop ? '#ffffff' : '';
    }
    if ($('#annivNextBtn')) {
      $('#annivNextBtn').hidden = !anList.length;
    }
    const activeAn = anList.find((x) => x.id === A.state.activeAnniversaryId) || anList[0];
    if ($('#annivTitleLabel')) $('#annivTitleLabel').textContent = activeAn ? activeAn.title : '纪念日';
    if ($('#annivCountLabel')) $('#annivCountLabel').textContent = activeAn ? formatAnnivDiff(activeAn) : '点击添加纪念日';
    if ($('#annivMoreBtn')) {
      $('#annivMoreBtn').textContent = anList.length > 1 ? `••• ${anList.length}` : '•••';
    }

    if ($('#profileCharAv')) {
      const pKey = `${u?.avatar || ''}:${(u?.name || '我').slice(0, 1)}`;
      if ($('#profileCharAv').dataset.appliedKey !== pKey) {
        $('#profileCharAv').dataset.appliedKey = pKey;
        $('#profileCharAv').innerHTML = u?.avatar ? `<img src="${escapeAttr(u.avatar)}" decoding="async" alt="">` : escapeHtml((u?.name || '我').slice(0, 1));
      }
    }
    if ($('#profileCharName')) $('#profileCharName').textContent = u ? u.name : '我';
    if ($('#profileUserSig')) {
      const sig = (u?.signature || u?.bio || '').trim();
      $('#profileUserSig').textContent = sig;
      $('#profileUserSig').style.display = sig ? '' : 'none';
    }
    if ($('#profileCharIdTag')) $('#profileCharIdTag').textContent = acc?.username || A.accountsReg.currentAccount || '访客';
    if ($('#profileCharRoleTag')) $('#profileCharRoleTag').textContent = u?.role || 'User';
    if ($('#profileBondDays')) {
      $('#profileBondDays').textContent = `${Number.isFinite(cDays) ? cDays : 1} Days`;
    }
    if ($('#editUserBioBtn') && !$('#editUserBioBtn').onclick) {
      $('#editUserBioBtn').onclick = (e) => {
        e.stopPropagation();
        const curU = A.getCurrentUser();
        if (!curU) return;
        openModal(`
          <h3>个性签名</h3>
          <div class="field"><label>签名内容</label><input id="userSigInp" maxlength="60" value="${escapeAttr(curU.signature || curU.bio || '')}" placeholder="写一句想留在名片上的话…"></div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn" id="userSigCancelBtn">取消</button>
            <button type="button" class="btn accent" id="userSigSaveBtn">保存</button>
          </div>
        `);
        $('#userSigCancelBtn').onclick = closeModal;
        $('#userSigSaveBtn').onclick = () => {
          curU.signature = $('#userSigInp').value.trim();
          A.saveState();
          closeModal();
          syncAllUI(true);
          toast('个性签名已更新');
        };
      };
    }

    if ($('#letterToBtn')) $('#letterToBtn').textContent = `给：${toCh ? toCh.name : '角色'}`;
    const latestLetter = (A.state.letters || [])[0];
    if ($('#homeLetterPreview')) {
      $('#homeLetterPreview').textContent = latestLetter
        ? `${latestLetter.date} · ${latestLetter.content.slice(0, 18)}…`
        : '暂无往来信件';
    }

    if ($('#accUserAv')) {
      const aKey = u ? `${u.id}:${u.avatar || ''}:${u.name || ''}` : 'U';
      if ($('#accUserAv').dataset.appliedKey !== aKey) {
        $('#accUserAv').dataset.appliedKey = aKey;
        $('#accUserAv').innerHTML = A.avatarHtml(u);
      }
    }
    if ($('#accPanelSub')) $('#accPanelSub').textContent = acc ? `@${acc.username}` : '本地访客';
    if ($('#accDisplayName')) $('#accDisplayName').textContent = acc ? (acc.nickname || acc.username) : '本地访客';
    if ($('#accSaveMeta')) $('#accSaveMeta').textContent = acc ? `已独立存档 · ${(A.state.chars || []).length} 角色` : '每个账号独立保存全部数据';
    if ($('#accChangePwdBtn')) $('#accChangePwdBtn').style.display = acc ? '' : 'none';
    if ($('#accLogoutBtn')) $('#accLogoutBtn').style.display = acc ? '' : 'none';

    if ($('#infraApiStatus')) $('#infraApiStatus').textContent = (A.state.api?.url && A.state.api?.key) ? (A.state.api.model || '已配置') : '未配置';
    if ($('#infraStorageSub')) {
      const curAcc = A.accountsReg.currentAccount;
      $('#infraStorageSub').textContent = `${curAcc ? `@${curAcc}` : '主槽位'} · ${(A.state.chars || []).length} 角色`;
    }
    if ($('#infraMcpSummary')) {
      const m = A.state.mcp || {};
      const liveCnt = (m.sources || []).filter((s) => s.enabled && !s.unavailable).length;
      const srvCnt = (m.servers || []).length;
      $('#infraMcpSummary').textContent = m.enabled ? `${liveCnt} 冲浪源 · ${srvCnt} 服务器` : '已关闭';
    }
    if ($('#infraPluginSummary')) {
      const plist = A.state.plugins || [];
      $('#infraPluginSummary').textContent = `${plist.filter((p) => p && p.enabled).length} / ${plist.length} 已启用`;
    }
    if ($('#settingsMaskPhoneSwitch')) {
      $('#settingsMaskPhoneSwitch').classList.toggle('on', !!A.state.maskPhoneDigits);
    }
    applyCustomAppIcons();
    applyCustomWidgetBgs();
    if (typeof applyHiddenHomeBlocks === 'function') applyHiddenHomeBlocks();
  }

  const WIDGET_BG_TARGETS = [
    { key: 'heroMusic', label: '音乐播放器', selector: '.hero-music-card' },
    { key: 'mapEntry', label: '地图', selector: '#mapEntryCard' },
    { key: 'walletEntry', label: '钱包', selector: '#walletEntryCard' },
    { key: 'letterHome', label: '发信', selector: '#letterHomeCard' },
    { key: 'homeTodo', label: '备忘清单', selector: '.folder-card .folder-body' },
    { key: 'homeAnniv', label: '纪念日', selector: '#annivEntryCard' }
  ];

  function applyCustomWidgetBgs() {
    const map = A.state.customWidgetBgs || {};
    WIDGET_BG_TARGETS.forEach(({ key, selector }) => {
      const el = $(selector);
      if (!el) return;
      const url = map[key] || '';
      if (el.dataset.appliedWidgetBg === url) return;
      el.dataset.appliedWidgetBg = url;
      if (url) {
        el.classList.add('has-custom-bg');
        el.style.setProperty('--widget-bg-url', `url("${url}")`);
      } else {
        el.classList.remove('has-custom-bg');
        el.style.removeProperty('--widget-bg-url');
      }
    });
  }

  function getWidgetBgItems() {
    const map = A.state.customWidgetBgs || {};
    return WIDGET_BG_TARGETS.map((item) => ({ ...item, url: map[item.key] || '' }));
  }

  let _cachedAppIconTiles = null;
  function getAppIconItems() {
    if (!_cachedAppIconTiles) {
      _cachedAppIconTiles = $$('.app-tile, .dock-sq-btn').map((tile, idx) => {
        const key = tile.dataset.tileKey || `${tile.dataset.openView || 'tile'}_${idx}`;
        const labelEl = tile.querySelector('.app-label');
        const label = (labelEl?.textContent || tile.getAttribute('title') || tile.getAttribute('aria-label') || key).trim();
        const box = tile.querySelector('.app-icon-box') || tile;
        const defaultHtml = box.dataset.defaultIconHtml || box.innerHTML;
        const isDark = box.classList.contains('icon-dark');
        return { key, label, tile, box, defaultHtml, isDark };
      });
    }
    return _cachedAppIconTiles;
  }

  function applyCustomAppIcons() {
    const map = A.state.customAppIcons || {};
    getAppIconItems().forEach(({ key, box, defaultHtml }) => {
      const url = map[key] || '';
      if (box.dataset.appliedCustomIcon === url) return;
      box.dataset.appliedCustomIcon = url;
      if (url) {
        box.classList.add('has-custom-icon');
        box.innerHTML = `<img class="custom-app-icon-img" src="${escapeAttr(url)}" decoding="async" alt="">`;
      } else {
        box.classList.remove('has-custom-icon');
        if (defaultHtml) box.innerHTML = defaultHtml;
      }
    });
  }

  function restoreSavedHomeLayout() {
    $$('.home-page').forEach((pageEl) => ensurePageGridPos(pageEl));
    applyAllGridPositions();
    if (typeof applyHiddenHomeBlocks === 'function') applyHiddenHomeBlocks();
  }

  A.getAppIconItems = getAppIconItems;
  A.applyCustomAppIcons = applyCustomAppIcons;
  A.getWidgetBgItems = getWidgetBgItems;
  A.applyCustomWidgetBgs = applyCustomWidgetBgs;
  A.syncAllUI = syncAllUI;
  A.flushHomeSync = flushHomeSync;
  A.restoreSavedHomeLayout = restoreSavedHomeLayout;
  A.openAuthOverlay = openAuthOverlay;
  A.goToPage = goToPage;

  let layoutEditMode = false;
  let blankHoldTimer = null;

  function getBlockSpan(el) {
    if (!el) return { w: 4, h: 1 };
    if (el.classList.contains('app-tile')) return { w: 1, h: 1 };
    if (el.classList.contains('hc-couple-card') || el.classList.contains('welcome-card')) return { w: 2, h: 2 };
    if (el.classList.contains('folder-card') || el.classList.contains('meeting-card') || el.classList.contains('pet-home-widget') || el.classList.contains('adv-home-widget')) return { w: 2, h: 1 };
    return { w: 4, h: 1 };
  }

  function clearAllGhostDragStyles() {
    if (dragGhostEl) {
      dragGhostEl.remove();
      dragGhostEl = null;
    }
    hideAlignGuides();
    document.body.classList.remove('is-layout-dragging');
    $$('.home-page > *, .app-tile, .dock-sq-btn').forEach((el) => el.classList.remove('is-dragging'));
    dragBlockEl = null;
    isBlockDragging = false;
  }

  function applyAllGridPositions() {
    const posMap = A.state.homeGridPos || {};
    const dockBar = $('.dock-ios-pill');
    const dockOrder = A.state.homeLayoutOrder?.dockOrder;
    if (dockBar && Array.isArray(dockOrder)) {
      dockOrder.forEach((k) => {
        const b = $$('.dock-sq-btn', dockBar).find((x) => x.dataset.tileKey === k);
        if (b) dockBar.appendChild(b);
      });
    }
    $$('.home-page').forEach((pageEl) => {
      const pIdx = Number(pageEl.dataset.page);
      Array.from(pageEl.children).forEach((el) => {
        const k = el.dataset.blockKey;
        const pos = k ? posMap[k] : null;
        if (pos && Number.isFinite(pos.pageIdx) && Number(pos.pageIdx) !== pIdx) {
          const targetPage = $(`.home-page[data-page="${Number(pos.pageIdx)}"]`);
          if (targetPage && el.parentElement !== targetPage) {
            targetPage.appendChild(el);
            return;
          }
        }
        if (el.hidden || el.style.display === 'none') return;
        const sp = getBlockSpan(el);
        if (pos && Number.isFinite(pos.col) && Number.isFinite(pos.row)) {
          const c = Math.max(1, Math.min(5 - sp.w, Math.round(pos.col)));
          const r = Math.max(1, Math.round(pos.row));
          el.style.gridColumn = `${c} / span ${sp.w}`;
          el.style.gridRow = `${r} / span ${sp.h}`;
        } else {
          el.style.gridColumn = '';
          el.style.gridRow = '';
        }
      });
    });
  }

  function ensurePageGridPos(pageEl) {
    if (!pageEl) return;
    if (!A.state.homeGridPos || typeof A.state.homeGridPos !== 'object') A.state.homeGridPos = {};
    const gp = A.state.homeGridPos;
    const pIdx = Number(pageEl.dataset.page);
    const occ = {};
    const isFree = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          if (occ[`${rr}_${cc}`]) return false;
        }
      }
      return true;
    };
    const mark = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          occ[`${rr}_${cc}`] = true;
        }
      }
    };
    const placedValid = new Set();
    Array.from(pageEl.children).forEach((el) => {
      if (el.hidden || el.style.display === 'none') return;
      const k = el.dataset.blockKey;
      const savedPos = k ? gp[k] : null;
      if (savedPos && Number.isFinite(savedPos.col) && Number.isFinite(savedPos.row) && Number(savedPos.pageIdx) === pIdx && savedPos.row >= 1 && savedPos.row <= 8) {
        const sp = getBlockSpan(el);
        const c = Math.max(1, Math.min(5 - sp.w, Math.round(savedPos.col)));
        const r = Math.max(1, Math.round(savedPos.row));
        if (isFree(c, r, sp.w, sp.h)) {
          mark(c, r, sp.w, sp.h);
          gp[k] = { pageIdx: pIdx, col: c, row: r };
          placedValid.add(k);
        }
      }
    });
    Array.from(pageEl.children).forEach((el) => {
      if (el.hidden || el.style.display === 'none') return;
      const k = el.dataset.blockKey;
      if (!k || placedValid.has(k)) return;
      const savedPos = gp[k];
      if (savedPos && Number.isFinite(savedPos.col) && Number.isFinite(savedPos.row) && Number(savedPos.pageIdx) !== pIdx) {
        const targetP = $(`.home-page[data-page="${Number(savedPos.pageIdx)}"]`);
        if (targetP && el.parentElement !== targetP) {
          targetP.appendChild(el);
          return;
        }
      }
      const sp = getBlockSpan(el);
      let placed = false;
      for (let r = 1; r <= 30 && !placed; r++) {
        for (let c = 1; c <= 5 - sp.w; c++) {
          if (isFree(c, r, sp.w, sp.h)) {
            mark(c, r, sp.w, sp.h);
            gp[k] = { pageIdx: pIdx, col: c, row: r };
            placed = true;
            break;
          }
        }
      }
    });
  }

  function collapseEmptyGridRows(pageEl) {
    if (!pageEl) return;
    const gp = A.state.homeGridPos || {};
    const items = Array.from(pageEl.children)
      .filter((el) => !el.hidden && el.style.display !== 'none' && el.dataset.blockKey && gp[el.dataset.blockKey]);
    if (!items.length) return;
    const usedRows = new Set();
    items.forEach((el) => {
      const pos = gp[el.dataset.blockKey];
      const sp = getBlockSpan(el);
      for (let rr = pos.row; rr < pos.row + sp.h; rr++) usedRows.add(rr);
    });
    const maxR = Math.max(...usedRows, 1);
    const rowShift = {};
    let shift = 0;
    for (let r = 1; r <= maxR; r++) {
      if (!usedRows.has(r)) shift++;
      else rowShift[r] = r - shift;
    }
    if (shift > 0) {
      items.forEach((el) => {
        const pos = gp[el.dataset.blockKey];
        if (rowShift[pos.row]) pos.row = rowShift[pos.row];
      });
    }
  }

  function compactPageGrid(pageEl, pinnedEl = null) {
    if (!pageEl) return;
    if (!A.state.homeGridPos || typeof A.state.homeGridPos !== 'object') A.state.homeGridPos = {};
    const gp = A.state.homeGridPos;
    const pIdx = Number(pageEl.dataset.page);
    const occ = {};
    const isFree = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          if (occ[`${rr}_${cc}`]) return false;
        }
      }
      return true;
    };
    const mark = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          occ[`${rr}_${cc}`] = true;
        }
      }
    };
    const unmark = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          delete occ[`${rr}_${cc}`];
        }
      }
    };
    let pinnedInfo = null;
    if (pinnedEl && pinnedEl.parentElement === pageEl && !pinnedEl.hidden && pinnedEl.style.display !== 'none' && pinnedEl.dataset.blockKey) {
      const pk = pinnedEl.dataset.blockKey;
      const pPos = gp[pk] || { col: 1, row: 1 };
      const pSp = getBlockSpan(pinnedEl);
      const pc = Math.max(1, Math.min(5 - pSp.w, Math.round(pPos.col)));
      const pr = Math.max(1, Math.round(pPos.row));
      mark(pc, pr, pSp.w, pSp.h);
      gp[pk] = { pageIdx: pIdx, col: pc, row: pr };
      pinnedInfo = { pk, pc, pr, pSp };
    }
    const items = Array.from(pageEl.children)
      .filter((el) => el !== pinnedEl && !el.hidden && el.style.display !== 'none' && el.dataset.blockKey)
      .map((el) => {
        const k = el.dataset.blockKey;
        const pos = gp[k] || { col: 1, row: 1 };
        const sp = getBlockSpan(el);
        return {
          el,
          k,
          col: Math.max(1, Math.min(5 - sp.w, Math.round(pos.col || 1))),
          row: Math.max(1, Math.round(pos.row || 1)),
          sp
        };
      })
      .sort((a, b) => (a.row - b.row) || (a.col - b.col));
    items.forEach((it) => {
      let r = it.row;
      while (r > 1 && isFree(it.col, r - 1, it.sp.w, it.sp.h)) r--;
      if (isFree(it.col, r, it.sp.w, it.sp.h)) {
        mark(it.col, r, it.sp.w, it.sp.h);
        gp[it.k] = { pageIdx: pIdx, col: it.col, row: r };
      } else {
        let placed = false;
        for (let rr = Math.max(1, it.row); rr <= 30 && !placed; rr++) {
          for (let c = 1; c <= 5 - it.sp.w; c++) {
            if (isFree(c, rr, it.sp.w, it.sp.h)) {
              mark(c, rr, it.sp.w, it.sp.h);
              gp[it.k] = { pageIdx: pIdx, col: c, row: rr };
              placed = true;
              break;
            }
          }
        }
        if (!placed) {
          for (let rr = 1; rr <= 30 && !placed; rr++) {
            for (let c = 1; c <= 5 - it.sp.w; c++) {
              if (isFree(c, rr, it.sp.w, it.sp.h)) {
                mark(c, rr, it.sp.w, it.sp.h);
                gp[it.k] = { pageIdx: pIdx, col: c, row: rr };
                placed = true;
                break;
              }
            }
          }
        }
      }
    });
    if (pinnedInfo) {
      const { pk, pc, pSp } = pinnedInfo;
      let pr = pinnedInfo.pr;
      unmark(pc, pr, pSp.w, pSp.h);
      while (pr > 1 && isFree(pc, pr - 1, pSp.w, pSp.h)) pr--;
      mark(pc, pr, pSp.w, pSp.h);
      gp[pk] = { pageIdx: pIdx, col: pc, row: pr };
    }
    collapseEmptyGridRows(pageEl);
    applyAllGridPositions();
  }

  function doesPageFitBounds(pageEl) {
    if (!pageEl) return true;
    const pRect = pageEl.getBoundingClientRect();
    const dotsEl = $('#pageIndicatorDots');
    const maxBottomLimit = dotsEl ? dotsEl.getBoundingClientRect().top - 6 : pRect.bottom - 116;
    const minTopLimit = pRect.top + 12;
    const boxes = [];
    for (const c of Array.from(pageEl.children)) {
      if (c.hidden || c.style.display === 'none') continue;
      const r = c.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.top < minTopLimit || r.bottom > maxBottomLimit) return false;
      for (const prev of boxes) {
        const ox = Math.min(r.right, prev.right) - Math.max(r.left, prev.left);
        const oy = Math.min(r.bottom, prev.bottom) - Math.max(r.top, prev.top);
        if (ox > 2 && oy > 2) return false;
      }
      boxes.push(r);
    }
    return true;
  }

  function initLayoutBlockIds() {
    $$('.home-page[data-page="0"], .home-page[data-page="1"], .home-page[data-page="2"], .home-page[data-page="3"]').forEach((pageEl) => {
      const pIdx = pageEl.dataset.page;
      Array.from(pageEl.children).forEach((child, i) => {
        if (!child.dataset.blockKey) child.dataset.blockKey = `p${pIdx}_b${i}`;
      });
      Array.from(pageEl.querySelectorAll('.apps-4x1, .apps-2x2')).forEach((grid) => {
        const tiles = Array.from(grid.querySelectorAll('.app-tile'));
        const nextEl = grid.nextElementSibling;
        if (grid.classList.contains('hc-apps-grid') && nextEl && nextEl.id === 'hcCoupleCard') {
          tiles.slice(0, 2).forEach((t) => pageEl.insertBefore(t, grid));
          tiles.slice(2).forEach((t) => pageEl.insertBefore(t, nextEl.nextSibling));
        } else {
          tiles.forEach((t) => pageEl.insertBefore(t, grid));
        }
        grid.remove();
      });
    });
    $$('.app-tile, .dock-sq-btn').forEach((tile, i) => {
      if (!tile.dataset.tileKey) tile.dataset.tileKey = (tile.dataset.openView || 'tile') + '_' + i;
      if (tile.classList.contains('app-tile') && !tile.dataset.blockKey) {
        tile.dataset.blockKey = `tile_${tile.dataset.tileKey}`;
      }
      const box = tile.querySelector('.app-icon-box') || tile;
      if (box && !box.dataset.defaultIconHtml) box.dataset.defaultIconHtml = box.innerHTML;
    });
    $$('.home-page').forEach((pageEl) => ensurePageGridPos(pageEl));
    const saved = A.state.homeLayoutOrder || {};
    const dockBar = $('.dock-ios-pill');
    if (dockBar && Array.isArray(saved.dockOrder)) {
      saved.dockOrder.forEach((k) => {
        const b = $$('.dock-sq-btn', dockBar).find((x) => x.dataset.tileKey === k);
        if (b) dockBar.appendChild(b);
      });
    }
    applyAllGridPositions();
  }

  const REMOVABLE_BLOCK_META = {
    p0_b0: { title: '时钟标题', desc: '时间与星期', icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
    p0_b1: { title: '近况便签', desc: '天气与动态', icon: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h6"/>' },
    p0_b3: { title: '恋爱天数', desc: '在一起纪念', icon: '<path d="M12 20.5s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10.5c0 5.4-7 10-7 10z"/>' },
    p1_b0: { title: '音乐相框', desc: '拍立得与播放', icon: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2"/>' },
    p1_b1: { title: '拍立得墙', desc: '角色写真画廊', icon: '<rect x="5" y="4" width="14" height="16" rx="2"/><circle cx="12" cy="10" r="2.2"/>' },
    p2_b0: { title: '个人名片', desc: '签名与档案', icon: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/>' },
    p2_b1: { title: '足迹机票', desc: '定位与城市', icon: '<path d="M3 12h18M12 5l6 7-6 7"/>' },
    p2_b2: { title: '钱包余额', desc: '卡包与余额', icon: '<rect x="4" y="6.5" width="16" height="11" rx="2.5"/><path d="M15 12h5"/>' },
    p2_b3: { title: '发送信件', desc: '写信与信箱', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>' },
    p2_b5: { title: '电子宠物', desc: '陪伴小窝', icon: '<circle cx="12" cy="14.2" r="3.6"/><circle cx="7.4" cy="9.4" r="1.5"/><circle cx="10.4" cy="7.2" r="1.5"/><circle cx="13.6" cy="7.2" r="1.5"/><circle cx="16.6" cy="9.4" r="1.5"/>' },
    p2_b6: { title: '文字冒险', desc: '异世界物语', icon: '<path d="M14.5 4.5l5 5-9.5 9.5H5v-5z"/><path d="M12 7l5 5"/>' },
    p3_b1: { title: '备忘清单', desc: '待办与记录', icon: '<path d="M9 11l2 2 4-4"/><rect x="4" y="4" width="16" height="16" rx="3"/>' },
    p3_b2: { title: '纪念日卡片', desc: '日程倒数', icon: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v3M16 3v3"/>' },
    p3_b3: { title: '问答盒子', desc: '默契与百问', icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.4-2.5 2-2.5 3.3"/><circle cx="12" cy="16.3" r=".7" fill="currentColor" stroke="none"/>' }
  };

  function getRemovableHomeBlocks() {
    return $$('.home-page > *').filter((el) => {
      if (!el || el.classList.contains('apps-4x1') || el.classList.contains('apps-2x2')) return false;
      if (el.classList.contains('cal-wrap')) return false;
      return !!REMOVABLE_BLOCK_META[el.dataset.blockKey];
    });
  }

  function applyHiddenHomeBlocks() {
    const hiddenSet = new Set(Array.isArray(A.state.hiddenHomeBlocks) ? A.state.hiddenHomeBlocks : []);
    getRemovableHomeBlocks().forEach((el) => {
      const k = el.dataset.blockKey;
      const isHidden = hiddenSet.has(k);
      el.hidden = isHidden;
      el.style.display = isHidden ? 'none' : '';
      let minusBtn = el.querySelector(':scope > .block-minus-btn');
      if (!minusBtn) {
        minusBtn = document.createElement('button');
        minusBtn.type = 'button';
        minusBtn.className = 'block-minus-btn';
        minusBtn.textContent = '−';
        minusBtn.setAttribute('aria-label', '移入小组件库');
        el.appendChild(minusBtn);
      }
      minusBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pageEl = el.closest('.home-page');
        const rect = el.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          el.dataset.origWidth = String(Math.round(rect.width));
          el.dataset.origHeight = String(Math.round(rect.height));
        }
        if (!Array.isArray(A.state.hiddenHomeBlocks)) A.state.hiddenHomeBlocks = [];
        if (!A.state.hiddenHomeBlocks.includes(k)) A.state.hiddenHomeBlocks.push(k);
        applyHiddenHomeBlocks();
        if (pageEl) compactPageGrid(pageEl);
        saveCurrentLayoutOrder(true);
        renderLayoutEditSheet();
        syncPageScrollLocks();
      };
    });
  }

  let widgetDrawerExpanded = false;

  function setWidgetDrawerExpanded(open) {
    widgetDrawerExpanded = !!open;
    const sheet = $('#layoutEditSheet');
    if (sheet) sheet.classList.toggle('is-open', widgetDrawerExpanded);
  }

  function renderLayoutEditSheet() {
    let sheet = $('#layoutEditSheet');
    let edgeZone = $('#layoutBottomPullZone');
    if (!layoutEditMode) {
      widgetDrawerExpanded = false;
      if (edgeZone) edgeZone.remove();
      if (sheet) {
        sheet.classList.remove('is-open');
        setTimeout(() => { if (!layoutEditMode && sheet.parentElement) sheet.remove(); }, 280);
      }
      return;
    }
    if (!edgeZone) {
      edgeZone = document.createElement('div');
      edgeZone.id = 'layoutBottomPullZone';
      edgeZone.className = 'layout-bottom-pull-zone';
      edgeZone.innerHTML = '<span class="lbpz-handle"></span>';
      phoneScreen.appendChild(edgeZone);
      let pullStartY = 0;
      let pulling = false;
      edgeZone.addEventListener('pointerdown', (e) => {
        pulling = true;
        pullStartY = e.clientY;
        e.stopPropagation();
      });
      const onPullMove = (e) => {
        if (!pulling) return;
        const dy = e.clientY - pullStartY;
        if (dy < -18) {
          pulling = false;
          setWidgetDrawerExpanded(true);
        }
      };
      const onPullEnd = () => { pulling = false; };
      edgeZone.addEventListener('pointermove', onPullMove);
      edgeZone.addEventListener('pointerup', onPullEnd);
      edgeZone.addEventListener('pointercancel', onPullEnd);
    }
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.id = 'layoutEditSheet';
      sheet.className = 'layout-edit-sheet';
      phoneScreen.appendChild(sheet);
    }
    const hiddenKeys = Array.isArray(A.state.hiddenHomeBlocks) ? A.state.hiddenHomeBlocks : [];
    const items = hiddenKeys.map((k) => {
      const meta = REMOVABLE_BLOCK_META[k] || { title: '小组件', desc: '', icon: '' };
      const el = $$('.home-page > *').find((x) => x.dataset.blockKey === k);
      return { key: k, el, ...meta };
    });
    sheet.innerHTML = `
      <div class="les-head">
        <div>
          <span class="les-title">小组件</span>
          <span class="les-sub" style="margin-left:6px;">${items.length ? '点击放回当前页' : '暂无已移除的组件'}</span>
        </div>
        <button type="button" class="les-done-btn" id="lesCloseSheetBtn">收起</button>
      </div>
      <div class="les-grid">
        ${items.length ? items.map((item) => `
          <button type="button" class="les-item" data-restoreblock="${escapeAttr(item.key)}">
            <div class="les-preview-wrap" data-prevkey="${escapeAttr(item.key)}"></div>
            <span class="les-name">${escapeHtml(item.title)}</span>
          </button>
        `).join('') : '<div class="les-empty">从桌面点右上角 − 删除的组件会收在这里</div>'}
      </div>
    `;
    items.forEach((item) => {
      const wrap = sheet.querySelector(`[data-prevkey="${CSS.escape(item.key)}"]`);
      if (!wrap || !item.el) return;
      const clone = item.el.cloneNode(true);
      clone.hidden = false;
      clone.style.display = '';
      clone.style.position = 'static';
      clone.style.left = '';
      clone.style.top = '';
      clone.classList.remove('is-editing', 'is-dragging', 'is-drop-dim');
      clone.querySelectorAll('.block-minus-btn, [id]').forEach((n) => {
        if (n.classList.contains('block-minus-btn')) n.remove();
        else n.removeAttribute('id');
      });
      clone.removeAttribute('id');
      const natW = Number(item.el.dataset.origWidth) || (item.el.matches('.hc-couple-card, .welcome-card, .folder-card, .meeting-card') ? 174 : 344);
      const natH = Number(item.el.dataset.origHeight) || 140;
      const scale = 0.44;
      clone.style.width = `${natW}px`;
      wrap.style.width = `${Math.round(natW * scale)}px`;
      wrap.style.height = `${Math.round(natH * scale)}px`;
      const stage = document.createElement('div');
      stage.className = 'les-preview-stage';
      stage.style.transform = `scale(${scale})`;
      stage.appendChild(clone);
      wrap.appendChild(stage);
    });
    let sheetStartY = 0;
    let sheetDragging = false;
    sheet.onpointerdown = (e) => {
      if (e.target.closest('button')) return;
      sheetDragging = true;
      sheetStartY = e.clientY;
    };
    sheet.onpointermove = (e) => {
      if (!sheetDragging) return;
      if (e.clientY - sheetStartY > 24) {
        sheetDragging = false;
        setWidgetDrawerExpanded(false);
      }
    };
    sheet.onpointerup = () => { sheetDragging = false; };
    sheet.classList.toggle('is-open', widgetDrawerExpanded);
    $('#lesCloseSheetBtn').onclick = (e) => {
      e.stopPropagation();
      setWidgetDrawerExpanded(false);
    };
    $$('[data-restoreblock]', sheet).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const k = btn.dataset.restoreblock;
        A.state.hiddenHomeBlocks = (A.state.hiddenHomeBlocks || []).filter((x) => x !== k);
        const blockEl = $$('.home-page > *').find((el) => el.dataset.blockKey === k);
        const curPageEl = $(`.home-page[data-page="${currentPage}"]`);
        if (blockEl && curPageEl) {
          applyHiddenHomeBlocks();
          const sp = getBlockSpan(blockEl);
          const baseline = capturePageGridBaseline(curPageEl);
          const occ = {};
          Object.values(baseline).forEach((pos) => {});
          Array.from(curPageEl.children).forEach((c) => {
            if (c === blockEl || c.hidden || c.style.display === 'none') return;
            const p = A.state.homeGridPos?.[c.dataset.blockKey];
            if (!p) return;
            const cs = getBlockSpan(c);
            for (let rr = p.row; rr < p.row + cs.h; rr++) {
              for (let cc = p.col; cc < p.col + cs.w; cc++) occ[`${rr}_${cc}`] = true;
            }
          });
          let tc = 1;
          let tr = 1;
          let found = false;
          for (let r = 1; r <= 30 && !found; r++) {
            for (let c = 1; c <= 5 - sp.w; c++) {
              let ok = true;
              for (let rr = r; rr < r + sp.h && ok; rr++) {
                for (let cc = c; cc < c + sp.w && ok; cc++) {
                  if (occ[`${rr}_${cc}`]) ok = false;
                }
              }
              if (ok) { tc = c; tr = r; found = true; break; }
            }
          }
          const prevSnapshot = JSON.parse(JSON.stringify(A.state.homeGridPos || {}));
          const prevParent = blockEl.parentElement;
          placeAndPushGrid(curPageEl, blockEl, tc, tr, baseline);
          if (!doesPageFitBounds(curPageEl)) {
            A.state.homeGridPos = prevSnapshot;
            if (!A.state.hiddenHomeBlocks.includes(k)) A.state.hiddenHomeBlocks.push(k);
            if (prevParent && prevParent !== curPageEl) prevParent.appendChild(blockEl);
            applyHiddenHomeBlocks();
            applyAllGridPositions();
            toast('当前页空间已满，请切到有空位的页面再放回');
            return;
          }
        } else {
          applyHiddenHomeBlocks();
        }
        saveCurrentLayoutOrder(true);
        renderLayoutEditSheet();
        syncPageScrollLocks();
      };
    });
  }

  function setLayoutEditMode(on) {
    layoutEditMode = !!on;
    if (!layoutEditMode) clearAllGhostDragStyles();
    const oldBar = $('#layoutDragDoneBar');
    if (oldBar) oldBar.remove();
    $$('.home-page > *, .app-tile, .dock-sq-btn').forEach((el) => {
      el.classList.toggle('is-editing', layoutEditMode);
      el.classList.remove('is-dragging', 'is-drop-dim');
    });
    if (layoutEditMode) {
      const bar = document.createElement('div');
      bar.id = 'layoutDragDoneBar';
      bar.className = 'layout-drag-done-bar';
      bar.innerHTML = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M12 2v20"/></svg><button type="button" class="mini-btn accent" id="layoutDoneBtn">完成</button>`;
      phoneScreen.appendChild(bar);
      $('#layoutDoneBtn').onclick = () => {
        setLayoutEditMode(false);
        justExitedDrag = false;
        suppressHomeClickUntil = 0;
        saveCurrentLayoutOrder(true);
      };
    }
    renderLayoutEditSheet();
  }

  let isBlockDragging = false;
  let dragBlockEl = null;
  let dragStartY = 0;
  let dragStartX2 = 0;
  let holdStartX = 0;
  let holdStartY = 0;
  let edgeFlipTimer = null;

  let dragGhostEl = null;
  let dragGhostOffsetX = 0;
  let dragGhostOffsetY = 0;
  let lastSwapTarget = null;
  let lastSwapAt = 0;

  const clearDropDims = () => $$('.is-drop-dim').forEach((el) => el.classList.remove('is-drop-dim'));
  const hideAlignGuides = () => {
    const gx = $('#layoutAlignGuideX');
    const gy = $('#layoutAlignGuideY');
    if (gx) gx.classList.remove('show');
    if (gy) gy.classList.remove('show');
  };
  const showAlignGuides = (x, y) => {
    let gx = $('#layoutAlignGuideX');
    let gy = $('#layoutAlignGuideY');
    const host = phoneScreen || document.body;
    const hRect = host.getBoundingClientRect();
    if (!gx) {
      gx = document.createElement('div');
      gx.id = 'layoutAlignGuideX';
      gx.className = 'layout-align-guide-x';
      host.appendChild(gx);
    }
    if (!gy) {
      gy = document.createElement('div');
      gy.id = 'layoutAlignGuideY';
      gy.className = 'layout-align-guide-y';
      host.appendChild(gy);
    }
    if (Number.isFinite(x)) { gx.style.left = `${Math.round(x - hRect.left)}px`; gx.classList.add('show'); }
    else gx.classList.remove('show');
    if (Number.isFinite(y)) { gy.style.top = `${Math.round(y - hRect.top)}px`; gy.classList.add('show'); }
    else gy.classList.remove('show');
  };
  const removeDragGhost = () => {
    if (dragGhostEl) {
      dragGhostEl.remove();
      dragGhostEl = null;
    }
    hideAlignGuides();
    document.body.classList.remove('is-layout-dragging');
  };

  let dragBaselinePos = null;

  function capturePageGridBaseline(pageEl) {
    const map = {};
    const gp = A.state.homeGridPos || {};
    Array.from(pageEl.children).forEach((el) => {
      if (el.hidden || el.style.display === 'none') return;
      const k = el.dataset.blockKey;
      const pos = k ? gp[k] : null;
      if (k && pos) map[k] = { col: pos.col, row: pos.row };
    });
    return map;
  }

  function placeAndPushGrid(pageEl, movedEl, wantCol, wantRow, baselineMap) {
    const pIdx = Number(pageEl.dataset.page);
    if (!A.state.homeGridPos || typeof A.state.homeGridPos !== 'object') A.state.homeGridPos = {};
    const gp = A.state.homeGridPos;
    const movedKey = movedEl.dataset.blockKey;
    const movedSp = getBlockSpan(movedEl);
    const tc = Math.max(1, Math.min(5 - movedSp.w, wantCol));
    const tr = Math.max(1, wantRow);

    const occ = {};
    const isFree = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          if (occ[`${rr}_${cc}`]) return false;
        }
      }
      return true;
    };
    const mark = (c, r, w, h) => {
      for (let rr = r; rr < r + h; rr++) {
        for (let cc = c; cc < c + w; cc++) {
          occ[`${rr}_${cc}`] = true;
        }
      }
    };

    if (movedEl.parentElement !== pageEl) pageEl.appendChild(movedEl);
    gp[movedKey] = { pageIdx: pIdx, col: tc, row: tr };
    mark(tc, tr, movedSp.w, movedSp.h);

    const others = Array.from(pageEl.children)
      .filter((el) => el !== movedEl && !el.hidden && el.style.display !== 'none' && el.dataset.blockKey)
      .map((el) => {
        const k = el.dataset.blockKey;
        const base = baselineMap?.[k] || gp[k] || { col: 1, row: 1 };
        return { el, k, col: base.col, row: base.row, sp: getBlockSpan(el) };
      })
      .sort((a, b) => (a.row - b.row) || (a.col - b.col));

    others.forEach((it) => {
      let placed = false;
      for (let r = 1; r < it.row && !placed; r++) {
        if (isFree(it.col, r, it.sp.w, it.sp.h)) {
          mark(it.col, r, it.sp.w, it.sp.h);
          gp[it.k] = { pageIdx: pIdx, col: it.col, row: r };
          placed = true;
        }
      }
      if (!placed && isFree(it.col, it.row, it.sp.w, it.sp.h)) {
        mark(it.col, it.row, it.sp.w, it.sp.h);
        gp[it.k] = { pageIdx: pIdx, col: it.col, row: it.row };
        placed = true;
      }
      if (!placed) {
        for (let r = Math.max(1, it.row); r <= 40 && !placed; r++) {
          for (let c = 1; c <= 5 - it.sp.w; c++) {
            if (isFree(c, r, it.sp.w, it.sp.h)) {
              mark(c, r, it.sp.w, it.sp.h);
              gp[it.k] = { pageIdx: pIdx, col: c, row: r };
              placed = true;
              break;
            }
          }
        }
        if (!placed) {
          for (let r = 1; r <= 40 && !placed; r++) {
            for (let c = 1; c <= 5 - it.sp.w; c++) {
              if (isFree(c, r, it.sp.w, it.sp.h)) {
                mark(c, r, it.sp.w, it.sp.h);
                gp[it.k] = { pageIdx: pIdx, col: c, row: r };
                placed = true;
                break;
              }
            }
          }
        }
      }
    });
    collapseEmptyGridRows(pageEl);
    applyAllGridPositions();
  }

  let justExitedDrag = false;
  let suppressHomeClickUntil = 0;

  phoneScreen.addEventListener('click', (e) => {
    if (e.target.closest('#layoutDragDoneBar, #layoutEditSheet, #layoutBottomPullZone, .block-minus-btn')) return;
    if (layoutEditMode || isBlockDragging || justExitedDrag || Date.now() < suppressHomeClickUntil) {
      if (e.target.closest('.home-page, .dock-ios-pill')) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    }
  }, true);

  phoneScreen.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.home-page .app-tile, .dock-ios-pill .dock-sq-btn') || layoutEditMode) {
      e.preventDefault();
    }
  });

  phoneScreen.addEventListener('pointerdown', (e) => {
    if (layoutEditMode) {
      if (e.target.closest('#layoutDragDoneBar, #layoutEditSheet, #layoutBottomPullZone')) return;
      const delBlock = e.target.closest('.block-minus-btn');
      if (delBlock) return;
      const tile = e.target.closest('.app-tile, .dock-sq-btn');
      const block = tile || e.target.closest('.home-page > *');
      if (block) {
        clearAllGhostDragStyles();
        isBlockDragging = true;
        dragBlockEl = block;
        lastSwapTarget = null;
        lastSwapAt = 0;
        const pEl = block.closest('.home-page');
        dragBaselinePos = pEl ? capturePageGridBaseline(pEl) : null;
        const rect = block.getBoundingClientRect();
        dragGhostOffsetX = e.clientX - rect.left;
        dragGhostOffsetY = e.clientY - rect.top;
        dragBlockEl.classList.add('is-dragging');
        const ghost = block.cloneNode(true);
        ghost.classList.remove('is-editing', 'is-dragging', 'is-drop-dim');
        ghost.classList.add('layout-drag-ghost');
        const psRect = phoneScreen.getBoundingClientRect();
        ghost.style.width = `${rect.width}px`;
        ghost.style.height = `${rect.height}px`;
        ghost.style.left = `${rect.left - psRect.left}px`;
        ghost.style.top = `${rect.top - psRect.top}px`;
        ghost.style.gridColumn = '';
        ghost.style.gridRow = '';
        phoneScreen.appendChild(ghost);
        dragGhostEl = ghost;
        document.body.classList.add('is-layout-dragging');
        dragStartY = e.clientY;
        dragStartX2 = e.clientX;
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (!$('#subViewLayer').hidden || !$('#ovoModal').hidden || (authOverlay && !authOverlay.hidden)) return;
    const tileHold = e.target.closest('.app-tile, .dock-sq-btn');
    const inInteractive = e.target.closest('button, input, textarea, select, a, .widget, .app-tile, .dock-sq-btn, .hpc-frame, .hpc-add-box');
    if (!inInteractive || tileHold) {
      holdStartX = e.clientX;
      holdStartY = e.clientY;
      clearTimeout(blankHoldTimer);
      blankHoldTimer = setTimeout(() => {
        suppressHomeClickUntil = Date.now() + 800;
        setLayoutEditMode(true);
        if (tileHold) {
          justExitedDrag = true;
          isBlockDragging = true;
          dragBlockEl = tileHold;
          lastSwapTarget = null;
          lastSwapAt = 0;
          const pEl = tileHold.closest('.home-page');
          dragBaselinePos = pEl ? capturePageGridBaseline(pEl) : null;
          const rect = tileHold.getBoundingClientRect();
          dragGhostOffsetX = holdStartX - rect.left;
          dragGhostOffsetY = holdStartY - rect.top;
          dragBlockEl.classList.add('is-dragging');
          const ghost = tileHold.cloneNode(true);
          ghost.classList.remove('is-editing', 'is-dragging', 'is-drop-dim');
          ghost.classList.add('layout-drag-ghost');
          const psRect = phoneScreen.getBoundingClientRect();
          ghost.style.width = `${rect.width}px`;
          ghost.style.height = `${rect.height}px`;
          ghost.style.left = `${rect.left - psRect.left}px`;
          ghost.style.top = `${rect.top - psRect.top}px`;
          ghost.style.gridColumn = '';
          ghost.style.gridRow = '';
          phoneScreen.appendChild(ghost);
          dragGhostEl = ghost;
          document.body.classList.add('is-layout-dragging');
        }
      }, 420);
    }
  }, true);

  window.addEventListener('pointermove', (e) => {
    if (blankHoldTimer && (Math.abs(e.clientX - holdStartX) > 10 || Math.abs(e.clientY - holdStartY) > 10)) {
      clearTimeout(blankHoldTimer);
      blankHoldTimer = null;
    }
    if (!layoutEditMode || !dragBlockEl) return;
    e.preventDefault();
    suppressHomeClickUntil = Date.now() + 800;

    if (dragGhostEl) {
      const psRect = phoneScreen.getBoundingClientRect();
      dragGhostEl.style.left = `${e.clientX - dragGhostOffsetX - psRect.left}px`;
      dragGhostEl.style.top = `${e.clientY - dragGhostOffsetY - psRect.top}px`;
    }

    clearDropDims();
    const screenRect = phoneScreen.getBoundingClientRect();
    const relX = e.clientX - screenRect.left;
    if ((relX < 28 || relX > screenRect.width - 28) && !edgeFlipTimer) {
      edgeFlipTimer = setTimeout(() => {
        edgeFlipTimer = null;
        if (!dragBlockEl) return;
        const nextPageIdx = relX < 28 ? currentPage - 1 : currentPage + 1;
        if (nextPageIdx >= 0 && nextPageIdx < TOTAL_PAGES) {
          const targetPage = $(`.home-page[data-page="${nextPageIdx}"]`);
          if (targetPage && !dragBlockEl.classList.contains('dock-sq-btn')) {
            const prevSnapshot = JSON.parse(JSON.stringify(A.state.homeGridPos || {}));
            const prevParent = dragBlockEl.parentElement;
            ensurePageGridPos(targetPage);
            const baseline = capturePageGridBaseline(targetPage);
            placeAndPushGrid(targetPage, dragBlockEl, 1, 1, baseline);
            if (!doesPageFitBounds(targetPage)) {
              A.state.homeGridPos = prevSnapshot;
              if (prevParent) prevParent.appendChild(dragBlockEl);
              applyAllGridPositions();
              toast('下一页空间已满，无法继续放入');
              return;
            }
            if (prevParent && prevParent !== targetPage) compactPageGrid(prevParent);
            dragBaselinePos = baseline;
          }
          goToPage(nextPageIdx, true);
          saveCurrentLayoutOrder();
        }
      }, 420);
    } else if (relX >= 28 && relX <= screenRect.width - 28 && edgeFlipTimer) {
      clearTimeout(edgeFlipTimer);
      edgeFlipTimer = null;
    }

    if (dragBlockEl.classList.contains('dock-sq-btn')) {
      dragBlockEl.style.pointerEvents = 'none';
      const hoverEl = document.elementFromPoint(e.clientX, e.clientY);
      dragBlockEl.style.pointerEvents = '';
      const targetDock = hoverEl?.closest('.dock-sq-btn');
      const nowTs = Date.now();
      if (targetDock && targetDock !== dragBlockEl && targetDock.parentElement === dragBlockEl.parentElement && (targetDock !== lastSwapTarget || nowTs - lastSwapAt > 180)) {
        const children = Array.from(targetDock.parentElement.children);
        if (children.indexOf(dragBlockEl) < children.indexOf(targetDock)) {
          targetDock.parentElement.insertBefore(targetDock, dragBlockEl);
        } else {
          targetDock.parentElement.insertBefore(dragBlockEl, targetDock);
        }
        lastSwapTarget = targetDock;
        lastSwapAt = nowTs;
        saveCurrentLayoutOrder();
      }
      return;
    }

    const curPageEl = $(`.home-page[data-page="${currentPage}"]`);
    if (curPageEl) {
      if (dragBlockEl.parentElement !== curPageEl) {
        dragBaselinePos = capturePageGridBaseline(curPageEl);
        curPageEl.appendChild(dragBlockEl);
      }
      const ghostRect = dragGhostEl ? dragGhostEl.getBoundingClientRect() : dragBlockEl.getBoundingClientRect();
      const pageRect = curPageEl.getBoundingClientRect();
      const dotsEl = $('#pageIndicatorDots');
      const dotsTopY = dotsEl ? dotsEl.getBoundingClientRect().top : (pageRect.bottom - 120);
      const cx = ghostRect.left + ghostRect.width / 2;
      const cy = ghostRect.top + ghostRect.height / 2;
      const sp = getBlockSpan(dragBlockEl);
      const innerLeft = pageRect.left + 18;
      const innerW = Math.max(120, pageRect.width - 36);
      const colStep = (innerW + 10) / 4;
      const rawCol = Math.floor((ghostRect.left + Math.min(ghostRect.width / 2, colStep * 0.5) - innerLeft) / colStep) + 1;
      const targetCol = Math.max(1, Math.min(5 - sp.w, rawCol));

      const siblings = Array.from(curPageEl.children).filter((c) => c !== dragBlockEl && !c.hidden && c.style.display !== 'none');
      ensurePageGridPos(curPageEl);
      let snapX = null;
      let snapY = null;
      let bestDx = 12;
      let bestDy = 12;
      const rowBands = {};
      const gp = A.state.homeGridPos || {};
      siblings.forEach((c) => {
        const cr = c.getBoundingClientRect();
        const ccx = cr.left + cr.width / 2;
        const ccy = cr.top + cr.height / 2;
        if (Math.abs(cx - ccx) < bestDx) { bestDx = Math.abs(cx - ccx); snapX = ccx; }
        if (Math.abs(cy - ccy) < bestDy) { bestDy = Math.abs(cy - ccy); snapY = ccy; }
        const pos = c.dataset.blockKey ? gp[c.dataset.blockKey] : null;
        if (pos && Number.isFinite(pos.row)) {
          const cs = getBlockSpan(c);
          const r = pos.row;
          if (cs.h <= 1) {
            if (!rowBands[r]) rowBands[r] = { top: cr.top, bottom: cr.bottom };
            else {
              rowBands[r].top = Math.min(rowBands[r].top, cr.top);
              rowBands[r].bottom = Math.max(rowBands[r].bottom, cr.bottom);
            }
          } else {
            const halfH = cr.height / cs.h;
            for (let off = 0; off < cs.h; off++) {
              const rr = r + off;
              const segTop = cr.top + off * halfH;
              const segBot = segTop + halfH;
              if (!rowBands[rr]) rowBands[rr] = { top: segTop, bottom: segBot };
              else {
                rowBands[rr].top = Math.min(rowBands[rr].top, segTop);
                rowBands[rr].bottom = Math.max(rowBands[rr].bottom, segBot);
              }
            }
          }
        }
      });
      const colGuideX = innerLeft + (targetCol - 1 + sp.w / 2) * colStep - 5;
      showAlignGuides(snapX !== null ? snapX : colGuideX, snapY);

      let targetRow = 1;
      const rowKeys = Object.keys(rowBands).map(Number).sort((a, b) => a - b);
      if (rowKeys.length) {
        let matched = false;
        for (const rk of rowKeys) {
          const b = rowBands[rk];
          const midY = (b.top + b.bottom) / 2;
          if (cy <= b.bottom + 4) {
            if (sp.w >= 4 && cy > midY && dragBlockEl.dataset.blockKey && gp[dragBlockEl.dataset.blockKey]?.row === rk) {
              continue;
            }
            targetRow = rk;
            matched = true;
            break;
          }
        }
        if (!matched) {
          const lastRk = rowKeys[rowKeys.length - 1];
          const lastEl = siblings.find((c) => gp[c.dataset.blockKey]?.row === lastRk);
          const lastSpanR = lastEl ? getBlockSpan(lastEl).h : 1;
          targetRow = lastRk + lastSpanR;
        }
      }

      const curPos = gp[dragBlockEl.dataset.blockKey];
      const nowTs = Date.now();
      if ((!curPos || curPos.col !== targetCol || curPos.row !== targetRow || curPos.pageIdx !== currentPage) && nowTs - lastSwapAt > 80) {
        const prevPosSnapshot = JSON.parse(JSON.stringify(gp));
        const prevParent = dragBlockEl.parentElement;
        placeAndPushGrid(curPageEl, dragBlockEl, targetCol, targetRow, dragBaselinePos);
        if (!doesPageFitBounds(curPageEl)) {
          A.state.homeGridPos = prevPosSnapshot;
          if (prevParent && prevParent !== curPageEl) prevParent.appendChild(dragBlockEl);
          applyAllGridPositions();
        } else {
          dragBaselinePos = capturePageGridBaseline(curPageEl);
        }
        lastSwapAt = nowTs;
        saveCurrentLayoutOrder();
      }
    }
  });

  function saveCurrentLayoutOrder(immediate = false) {
    if (!A.state.homeLayoutOrder) A.state.homeLayoutOrder = {};
    $$('.home-page').forEach((p) => {
      A.state.homeLayoutOrder[p.dataset.page] = Array.from(p.children).map((c) => c.dataset.blockKey).filter(Boolean);
    });
    const dockOrder = Array.from($$('.dock-ios-pill .dock-sq-btn')).map((b) => b.dataset.tileKey).filter(Boolean);
    A.state.homeLayoutOrder.dockOrder = dockOrder;
    A.saveState(immediate);
  }

  const finishLayoutDrag = () => {
    clearTimeout(blankHoldTimer);
    blankHoldTimer = null;
    clearTimeout(edgeFlipTimer);
    edgeFlipTimer = null;
    clearDropDims();
    const hadDraggedBlock = !!dragBlockEl || isBlockDragging;
    if (hadDraggedBlock) {
      justExitedDrag = true;
      suppressHomeClickUntil = Date.now() + 600;
    }
    if (dragBlockEl) {
      const pEl = dragBlockEl.closest('.home-page');
      dragBlockEl.classList.remove('is-dragging');
      if (pEl && !dragBlockEl.classList.contains('dock-sq-btn')) {
        compactPageGrid(pEl, dragBlockEl);
        if (!doesPageFitBounds(pEl) && dragBaselinePos) {
          const gp = A.state.homeGridPos || {};
          Object.entries(dragBaselinePos).forEach(([k, p]) => {
            gp[k] = { pageIdx: Number(pEl.dataset.page), col: p.col, row: p.row };
          });
          applyAllGridPositions();
        }
        saveCurrentLayoutOrder(true);
      } else if (dragBlockEl.classList.contains('dock-sq-btn')) {
        saveCurrentLayoutOrder(true);
      }
    }
    clearAllGhostDragStyles();
    dragBaselinePos = null;
    lastSwapTarget = null;
    setTimeout(() => { justExitedDrag = false; }, 350);
  };
  window.addEventListener('pointerup', finishLayoutDrag);
  window.addEventListener('pointercancel', finishLayoutDrag);
  window.addEventListener('blur', finishLayoutDrag);

  initLayoutBlockIds();

  function syncPageScrollLocks() {
    $$('.home-page').forEach((p) => {
      p.classList.add('no-scroll');
      p.scrollTop = 0;
    });
  }
  window.addEventListener('resize', syncPageScrollLocks);
  syncPageScrollLocks();

  const finishBootRender = () => {
    applyHiddenHomeBlocks();
    A.applyAppearance();
    restoreSavedHomeLayout();
    syncAllUI(true);
    goToPage(A.state.page || 0, false, true);
    syncPageScrollLocks();
    document.documentElement.classList.add('boot-ready');
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('anim-ready')));
    if (!A.accountsReg.currentAccount && !A.accountsReg.guestMode) {
      openAuthOverlay();
    } else {
      setTimeout(() => { if (typeof A.checkAndOfferDraftRecovery === 'function') A.checkAndOfferDraftRecovery(false); }, 600);
    }
  };

  if (typeof A.ensureHydrated === 'function') {
    A.ensureHydrated().then(finishBootRender);
  } else {
    finishBootRender();
  }
})();
