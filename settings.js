(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, dateISO, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal, askConfirm } = A;

  let apiKind = 'chat';
  let apiCredOpen = false;

  function renderAppearanceExtSubView() {
    $('#svTitleMain').textContent = '背景 · 字体 · 音效 · 封面';
    $('#svTitleSub').textContent = 'APPEARANCE EXT';
    $('#svRightActions').innerHTML = '';

    const curCover = A.state.appCoverMode || 'blueberry';

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title"><h3>壁纸背景</h3><span class="hint">WALLPAPER</span></div>
        <div class="field"><label>背景图 URL</label><input id="bgUrlInp" placeholder="输入图片链接或上传本地图" value="${escapeAttr(A.state.bgUrl && !A.state.bgUrl.startsWith('data:') ? A.state.bgUrl : '')}"></div>
        <div class="btn-row">
          <button type="button" class="btn accent" id="bgApplyBtn">应用</button>
          <button type="button" class="btn" id="bgUploadBtn">上传本地图</button>
          <button type="button" class="btn danger" id="bgClearBtn">移除背景</button>
        </div>
        <input type="file" id="bgFileInp" accept="image/*" hidden>
      </div>

      <div class="panel">
        <div class="panel-title"><h3>字体导入</h3><span class="hint">FONT</span></div>
        <div class="field"><label>字体 URL 或本地字体文件</label><input id="fontUrlInp" placeholder="输入 .ttf / .woff2 链接" value="${escapeAttr(A.state.fontUrl && !A.state.fontUrl.startsWith('data:') ? A.state.fontUrl : '')}"></div>
        <div class="btn-row">
          <button type="button" class="btn accent" id="fontApplyBtn">应用字体</button>
          <button type="button" class="btn" id="fontUploadBtn">导入本地字体</button>
          <button type="button" class="btn danger" id="fontResetBtn">恢复默认</button>
        </div>
        <input type="file" id="fontFileInp" accept=".ttf,.otf,.woff,.woff2" hidden>
      </div>

      <div class="panel">
        <div class="panel-title"><h3>点击音效</h3><span class="hint">SOUND</span></div>
        <div class="setting-row" style="padding-top:0;">
          <div>
            <div class="sr-label">启用按钮点击音效</div>
            <div class="sr-sub">${A.state.soundOn ? '已开启' : '已关闭'}</div>
          </div>
          <button type="button" class="switch ${A.state.soundOn ? 'on' : ''}" id="soundSwitchBtn"></button>
        </div>
        <div class="field" style="margin-top:8px;margin-bottom:0;">
          <label>音效预设</label>
          <div style="display:flex;gap:8px;">
            <select id="soundStyleSel" style="flex:1;">
              <option value="droplet" ${A.state.soundStyle === 'droplet' ? 'selected' : ''}>清脆水滴音</option>
              <option value="mech" ${A.state.soundStyle === 'mech' ? 'selected' : ''}>机械键盘音</option>
              <option value="soft" ${A.state.soundStyle === 'soft' ? 'selected' : ''}>轻柔气泡音</option>
            </select>
            <button type="button" class="btn" id="soundTestBtn">试听</button>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title"><h3>APP 封面</h3><span class="hint">APP COVER</span></div>
        <div class="app-cover-grid">
          <button type="button" class="app-cover-opt ${curCover === 'blueberry' ? 'active' : ''}" data-appcover="blueberry">
            <span class="aco-preview is-bb">🫐</span>
            <span>🫐</span>
          </button>
          <button type="button" class="app-cover-opt ${curCover === 'paw' ? 'active' : ''}" data-appcover="paw">
            <span class="aco-preview is-paw">🐰</span>
            <span>🐰</span>
          </button>
          <button type="button" class="app-cover-opt ${curCover === 'custom' ? 'active' : ''}" data-appcover="custom">
            <span class="aco-preview is-custom">
              ${A.state.appCoverCustom ? `<img src="${escapeAttr(A.state.appCoverCustom)}" alt="">` : '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>'}
            </span>
            <span>自定义</span>
          </button>
        </div>
        <input type="file" id="appCoverFileInp" accept="image/*" hidden>
      </div>
    `;

    $('#bgApplyBtn').onclick = () => {
      const v = $('#bgUrlInp').value.trim();
      A.state.bgUrl = v;
      A.saveState();
      A.applyAppearance();
      toast('背景图已应用');
    };
    $('#bgUploadBtn').onclick = () => $('#bgFileInp').click();
    $('#bgFileInp').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      A.state.bgUrl = await A.readAndCompressImage(f, 1280, 0.84);
      A.saveState();
      A.applyAppearance();
      toast('本地背景图已应用');
    };
    $('#bgClearBtn').onclick = () => {
      A.state.bgUrl = '';
      $('#bgUrlInp').value = '';
      A.saveState();
      A.applyAppearance();
      toast('已移除背景');
    };

    $('#fontApplyBtn').onclick = () => {
      A.setCustomFontData($('#fontUrlInp').value.trim(), false);
      toast('字体已更新');
    };
    $('#fontUploadBtn').onclick = () => $('#fontFileInp').click();
    $('#fontFileInp').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = async (ev) => {
        await A.setCustomFontData(ev.target.result, true);
        toast(`已导入字体 ${f.name}`);
      };
      r.readAsDataURL(f);
    };
    $('#fontResetBtn').onclick = () => {
      $('#fontUrlInp').value = '';
      A.setCustomFontData('', false);
      toast('已恢复默认字体');
    };

    $('#soundSwitchBtn').onclick = () => {
      A.state.soundOn = !A.state.soundOn;
      A.saveState();
      renderAppearanceExtSubView();
      if (A.state.soundOn) A.playClickSound();
    };
    $('#soundStyleSel').onchange = () => {
      A.state.soundStyle = $('#soundStyleSel').value;
      A.saveState();
    };
    $('#soundTestBtn').onclick = () => {
      const prev = A.state.soundOn;
      A.state.soundOn = true;
      A.playClickSound();
      A.state.soundOn = prev;
    };

    $$('[data-appcover]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const mode = b.dataset.appcover;
        if (mode === 'custom') {
          $('#appCoverFileInp').click();
          return;
        }
        A.state.appCoverMode = mode;
        A.saveState();
        A.applyAppearance();
        renderAppearanceExtSubView();
        toast(mode === 'paw' ? '已切换为 OvO 封面' : '已切换为蓝莓封面');
      };
    });
    $('#appCoverFileInp').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      A.state.appCoverCustom = await A.readAndCompressImage(f, 512, 0.86);
      A.state.appCoverMode = 'custom';
      A.saveState();
      A.applyAppearance();
      renderAppearanceExtSubView();
      toast('已应用自定义封面');
    };
  }

  function renderApiCfgSubView() {
    $('#svTitleMain').textContent = '接口';
    $('#svTitleSub').textContent = 'API · VOICE · IMAGE';
    $('#svRightActions').innerHTML = '';

    const api = A.state.api || {};
    const profiles = A.state.apiProfiles || [];
    const voiceProfs = A.state.voiceProfiles || [];
    const imgProfs = A.state.imgProfiles || [];
    const activeVoice = voiceProfs.find((v) => v.id === A.state.activeVoiceProfileId) || voiceProfs[0] || { id: '', name: '', url: '', key: '', model: 'tts-1' };
    const activeImg = imgProfs.find((v) => v.id === A.state.activeImgProfileId) || imgProfs[0] || { id: '', name: '', url: '', key: '', model: 'dall-e-3' };

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title"><h3>接口</h3><span class="hint">API</span></div>
        <div class="tabs" style="margin-bottom:10px;">
          <button type="button" class="tab ${apiKind === 'chat' ? 'active' : ''}" data-akind="chat">聊天接口</button>
          <button type="button" class="tab ${apiKind === 'voice' ? 'active' : ''}" data-akind="voice">语音接口</button>
          <button type="button" class="tab ${apiKind === 'img' ? 'active' : ''}" data-akind="img">生图接口</button>
        </div>

        <div style="${apiKind === 'chat' ? '' : 'display:none;'}">
          <div class="api-profile-bar" id="apiProfileBar">
            ${profiles.length ? `
              <select id="apiProfileSelect" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 8px;font-size:12px;color:var(--ink);">
                ${profiles.map((p, i) => `<option value="${i}" ${p.id === api.id ? 'selected' : ''}>${escapeHtml(p.name || p.model || '接口 ' + (i + 1))}</option>`).join('')}
              </select>
              <button type="button" class="mini-btn" id="apiNewProfBtn">新建</button>
              <button type="button" class="mini-btn danger" id="apiDelProfBtn">删除</button>
            ` : `<span class="muted" style="flex:1;">填好下方配置并点「保存」即自动存入，方便后续翻选切换</span>`}
          </div>

          <div id="apiCredToggleRow" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:var(--card-2);margin-bottom:10px;cursor:pointer;">
            <div style="font-size:12px;font-weight:700;color:var(--ink);">接口配置：${escapeHtml(api.name || '默认接口')}</div>
            <span class="muted">${apiCredOpen ? '收起' : '展开'}</span>
          </div>

          <div style="${apiCredOpen ? '' : 'display:none;'}margin-bottom:8px;">
            <div class="field">
              <label>接口备注名称</label>
              <div style="display:flex;gap:6px;align-items:center;">
                <input type="text" id="apiProfileName" value="${escapeAttr(api.name || '默认接口')}" style="flex:1;">
                <button type="button" class="mini-btn" id="clearApiProfileNameBtn">清空</button>
              </div>
            </div>
            <div class="field"><label>Endpoint</label><input type="text" id="apiUrlInp" placeholder="https://..." value="${escapeAttr(api.url || '')}"></div>
            <div class="field"><label>API Key</label><input type="password" id="apiKeyInp" placeholder="sk-..." value="${escapeAttr(api.key || '')}"></div>
          </div>

          <div class="field">
            <label>全局模型（支持搜索翻选）</label>
            <div style="display:flex;gap:6px;">
              <input type="text" id="apiModelInp" placeholder="gpt-4o-mini" value="${escapeAttr(api.model || '')}" style="flex:1;">
              <button class="btn" id="apiFetchModelsBtn" type="button">搜索模型</button>
            </div>
            <div id="apiModelsWrap" style="display:none;margin-top:8px;">
              <input type="text" id="apiModelFilter" placeholder="筛选模型名称…" style="width:100%;border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:6px 9px;font-size:11.5px;margin-bottom:6px;">
              <div class="model-list-box" id="apiModelList"></div>
            </div>
          </div>

          <div class="field"><label>Temperature</label><input type="text" id="apiTempInp" value="${escapeAttr(api.temp ?? 0.8)}"></div>

          <div class="setting-row" style="padding:6px 0 8px;">
            <div>
              <div class="sr-label">流式传输 (Stream)</div>
              <div class="sr-sub">开启后以 SSE 流式接收</div>
            </div>
            <button type="button" class="switch ${api.stream !== false ? 'on' : ''}" id="apiStreamSwitch"></button>
          </div>

          <div class="setting-row" style="padding:6px 0 10px;">
            <div>
              <div class="sr-label">推理模式</div>
              <div class="sr-sub">按所选强度传入 reasoning_effort</div>
            </div>
            <select id="apiReasoningMode" style="border:1px solid var(--line);background:var(--card-2);border-radius:8px;padding:5px 8px;font-size:11.5px;color:var(--ink);">
              <option value="off" ${api.reasoningEffort === 'off' ? 'selected' : ''}>关闭</option>
              <option value="low" ${api.reasoningEffort === 'low' ? 'selected' : ''}>low</option>
              <option value="medium" ${!api.reasoningEffort || api.reasoningEffort === 'medium' ? 'selected' : ''}>medium</option>
              <option value="high" ${api.reasoningEffort === 'high' ? 'selected' : ''}>high</option>
            </select>
          </div>

          <div class="btn-row" style="margin-top:12px;align-items:center;">
            <button class="btn accent" id="apiTestBtn" type="button">测试连接</button>
            <button class="btn" id="apiSaveBtn" type="button">保存</button>
            <button class="bare-icon-act" id="globalTranslateAllBtn" type="button" title="全文翻中文" aria-label="全文翻中文" style="${A.state.autoTranslateAll ? 'color:var(--accent);' : ''}">
              <svg viewBox="0 0 24 24"><path d="M5 8l6 6"/><path d="M4 14l6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="M22 22l-5-10-5 10"/><path d="M14 18h6"/></svg>
            </button>
            <button class="bare-icon-act" id="apiQuotaQueryBtn" type="button" title="查询接口账户余额" style="margin-left:auto;">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.4-2.5 2-2.5 3.3"/><circle cx="12" cy="16.3" r=".7" fill="currentColor" stroke="none"/></svg>
            </button>
            <span id="apiBalanceHint" class="muted" style="font-family:ui-monospace,monospace;font-size:11px;"></span>
          </div>
          <div id="apiStatus" class="muted" style="margin-top:8px;">未测试</div>
        </div>

        <div style="${apiKind === 'voice' ? '' : 'display:none;'}">
          <div class="api-profile-bar" id="voiceProfileBar">
            ${voiceProfs.length ? `
              <select id="voiceProfileSelect" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 8px;font-size:12px;color:var(--ink);">
                ${voiceProfs.map((v, i) => `<option value="${i}" ${v.id === activeVoice.id ? 'selected' : ''}>${escapeHtml(v.name || v.model || '语音 ' + (i + 1))}</option>`).join('')}
              </select>
              <button type="button" class="mini-btn" id="voiceNewBtn">新建</button>
              <button type="button" class="mini-btn danger" id="voiceDelBtn">删除</button>
            ` : `<span class="muted" style="flex:1;">填好下方语音接口保存后，即可翻选切换</span>`}
          </div>
          <div class="field"><label>语音方案名称</label><input type="text" id="voiceProfName" placeholder="如：女声 / 男声" value="${escapeAttr(activeVoice.name || '')}"></div>
          <div class="field"><label>语音接口 URL (TTS)</label><input type="text" id="voiceProfUrl" placeholder="https://.../v1/audio/speech" value="${escapeAttr(activeVoice.url || '')}"></div>
          <div class="field"><label>语音 API Key</label><input type="password" id="voiceProfKey" placeholder="sk-..." value="${escapeAttr(activeVoice.key || '')}"></div>
          <div class="field"><label>模型 / 音色 ID</label><input type="text" id="voiceProfModel" placeholder="tts-1 / alloy" value="${escapeAttr(activeVoice.model || 'tts-1')}"></div>
          <div class="btn-row" style="align-items:center;">
            <button type="button" class="btn accent" id="voiceProfTestBtn">测试</button>
            <button type="button" class="bare-icon-act" id="voiceProfAuditionBtn" title="试听" aria-label="试听">
              <svg viewBox="0 0 24 24"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>
            </button>
            <button type="button" class="bare-icon-act" id="voiceProfSaveBtn" title="保存" style="margin-left:auto;">
              <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            </button>
          </div>
          <div id="voiceProfStatus" class="muted" style="margin-top:6px;">未测试</div>
        </div>

        <div style="${apiKind === 'img' ? '' : 'display:none;'}">
          <div class="api-profile-bar" id="imgProfileBar">
            ${imgProfs.length ? `
              <select id="imgProfileSelect" style="flex:1;min-width:0;border:1px solid var(--line);background:var(--card);border-radius:8px;padding:6px 8px;font-size:12px;color:var(--ink);">
                ${imgProfs.map((v, i) => `<option value="${i}" ${v.id === activeImg.id ? 'selected' : ''}>${escapeHtml(v.name || v.model || '生图 ' + (i + 1))}</option>`).join('')}
              </select>
              <button type="button" class="mini-btn" id="imgNewBtn">新建</button>
              <button type="button" class="mini-btn danger" id="imgDelBtn">删除</button>
            ` : `<span class="muted" style="flex:1;">填好下方生图接口保存后，即可翻选切换</span>`}
          </div>
          <div class="field"><label>生图方案名称</label><input type="text" id="imgProfName" placeholder="如：主力画图" value="${escapeAttr(activeImg.name || '')}"></div>
          <div class="field"><label>生图接口 Endpoint</label><input type="text" id="imgProfUrl" placeholder="留空则默认使用主接口" value="${escapeAttr(activeImg.url || '')}"></div>
          <div class="field"><label>生图 API Key</label><input type="password" id="imgProfKey" placeholder="sk-..." value="${escapeAttr(activeImg.key || '')}"></div>
          <div class="field"><label>生图模型</label><input type="text" id="imgProfModel" placeholder="dall-e-3" value="${escapeAttr(activeImg.model || 'dall-e-3')}"></div>
          <div class="btn-row" style="align-items:center;">
            <button type="button" class="btn accent" id="imgProfTestBtn">测试</button>
            <button type="button" class="bare-icon-act" id="imgProfSaveBtn" title="保存" style="margin-left:auto;">
              <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            </button>
          </div>
          <div id="imgProfStatus" class="muted" style="margin-top:6px;">未测试</div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-title" style="margin-bottom:6px;"><h3>节点总览与参数</h3><span class="hint">${Number(A.state.apiStats?.count || 0)} 次请求</span></div>
        <div class="cfg-node-list">
          <div class="cfg-node-row ${apiKind === 'chat' ? 'is-cur' : ''}" data-jump-akind="chat">
            <span class="cfg-node-dot ${(api.url && api.key) ? 'on' : ''}"></span>
            <div class="cfg-node-main">
              <strong>对话 · ${escapeHtml(api.model || '未配置')}</strong>
              <span>${(api.url && api.key) ? `${profiles.length || 1} 套方案 · ${api.stream !== false ? '流式' : '非流式'}` : '未填写 Endpoint / Key'}</span>
            </div>
            <span class="cfg-node-tag">${escapeHtml(api.reasoningEffort || 'medium')}</span>
          </div>
          <div class="cfg-node-row ${apiKind === 'voice' ? 'is-cur' : ''}" data-jump-akind="voice">
            <span class="cfg-node-dot ${activeVoice.url ? 'on' : ''}"></span>
            <div class="cfg-node-main">
              <strong>语音 · ${escapeHtml(activeVoice.url ? (activeVoice.model || 'TTS') : '系统默认')}</strong>
              <span>${activeVoice.url ? `${voiceProfs.length} 套音色方案` : '未配置外部 TTS'}</span>
            </div>
            <span class="cfg-node-tag">TTS</span>
          </div>
          <div class="cfg-node-row ${apiKind === 'img' ? 'is-cur' : ''}" data-jump-akind="img">
            <span class="cfg-node-dot ${(activeImg.url || activeImg.key) ? 'on' : ''}"></span>
            <div class="cfg-node-main">
              <strong>生图 · ${escapeHtml(activeImg.url || activeImg.key ? (activeImg.model || '已配置') : '跟随主接口')}</strong>
              <span>${imgProfs.length ? `${imgProfs.length} 套生图方案` : '默认跟随主接口'}</span>
            </div>
            <span class="cfg-node-tag">IMG</span>
          </div>
        </div>
        <div class="cfg-node-foot">
          <span>格式 https://域名/v1</span>
          <span>temp ${escapeHtml(api.temp ?? 0.8)} · ${A.state.apiStats?.lastTime ? `最近 ${escapeHtml(A.state.apiStats.lastTime)}` : '暂无调用'}</span>
        </div>
      </div>
    `;

    $$('[data-akind]', $('#svBody')).forEach((b) => {
      b.onclick = () => { apiKind = b.dataset.akind; renderApiCfgSubView(); };
    });
    $$('[data-jump-akind]', $('#svBody')).forEach((c) => {
      c.onclick = () => { apiKind = c.dataset.jumpAkind; renderApiCfgSubView(); };
    });

    if ($('#apiCredToggleRow')) {
      $('#apiCredToggleRow').onclick = () => { apiCredOpen = !apiCredOpen; renderApiCfgSubView(); };
    }
    if ($('#clearApiProfileNameBtn')) {
      $('#clearApiProfileNameBtn').onclick = () => { $('#apiProfileName').value = ''; };
    }
    if ($('#apiStreamSwitch')) {
      $('#apiStreamSwitch').onclick = () => {
        A.state.api.stream = A.state.api.stream === false;
        A.saveState();
        renderApiCfgSubView();
      };
    }

    const collectChat = () => {
      A.state.api.name = $('#apiProfileName').value.trim() || '默认接口';
      A.state.api.url = $('#apiUrlInp').value.trim();
      A.state.api.key = $('#apiKeyInp').value.trim();
      A.state.api.model = $('#apiModelInp').value.trim() || 'gpt-4o-mini';
      A.state.api.temp = Math.min(2, Math.max(0, parseFloat($('#apiTempInp').value) || 0.8));
      A.state.api.reasoningEffort = $('#apiReasoningMode').value || 'medium';
    };

    $('#apiSaveBtn').onclick = () => {
      collectChat();
      const idx = A.state.apiProfiles.findIndex((x) => x.id === A.state.api.id);
      if (idx >= 0) A.state.apiProfiles[idx] = { ...A.state.api };
      else A.state.apiProfiles.push({ ...A.state.api });
      A.saveState();
      A.syncAllUI();
      A.addOpLog('CFG', '更新对话接口', A.state.api.model);
      renderApiCfgSubView();
      toast('对话接口配置已保存并存入方案');
    };

    if ($('#apiProfileSelect')) {
      $('#apiProfileSelect').onchange = (e) => {
        const p = profiles[Number(e.target.value)];
        if (!p) return;
        A.state.api = { ...p };
        apiCredOpen = false;
        A.saveState();
        A.syncAllUI();
        renderApiCfgSubView();
        toast(`已切换至：${p.name || p.model}`);
      };
    }

    if ($('#apiNewProfBtn')) {
      $('#apiNewProfBtn').onclick = () => {
        A.state.api = { id: uid('ap'), name: '新接口', url: '', key: '', model: 'gpt-4o-mini', temp: 0.8, stream: true, reasoningEffort: 'medium', models: [] };
        apiCredOpen = true;
        A.saveState();
        renderApiCfgSubView();
        toast('已新建空白配置，填写后点保存即可存入');
      };
    }

    if ($('#apiDelProfBtn')) {
      $('#apiDelProfBtn').onclick = () => {
        const idx = Number($('#apiProfileSelect')?.value);
        if (Number.isNaN(idx) || !profiles[idx]) return;
        const removed = profiles.splice(idx, 1)[0];
        A.state.api = profiles[0] ? { ...profiles[0] } : { id: uid('ap'), name: '默认接口', url: '', key: '', model: 'gpt-4o-mini', temp: 0.8, stream: true, reasoningEffort: 'medium', models: [] };
        apiCredOpen = false;
        A.saveState();
        A.syncAllUI();
        renderApiCfgSubView();
        toast(`已删除接口：${removed.name || removed.model}`);
      };
    }

    if ($('#globalTranslateAllBtn')) {
      $('#globalTranslateAllBtn').onclick = () => {
        A.state.autoTranslateAll = !A.state.autoTranslateAll;
        A.saveState();
        $('#globalTranslateAllBtn').style.color = A.state.autoTranslateAll ? 'var(--accent)' : '';
        toast(A.state.autoTranslateAll ? '已开启全局全文翻中文' : '已关闭全局全文翻中文');
      };
    }

    let fetchedModels = Array.isArray(A.state.api.models) ? A.state.api.models : [];
    const drawModels = (filterText = '') => {
      const box = $('#apiModelList');
      const wrap = $('#apiModelsWrap');
      if (!box || !wrap) return;
      wrap.style.display = 'block';
      const q = filterText.trim().toLowerCase();
      const list = q ? fetchedModels.filter((m) => m.toLowerCase().includes(q)) : fetchedModels;
      box.innerHTML = list.length ? list.slice(0, 60).map((id) => `
        <div class="model-opt" data-pickmodel="${escapeAttr(id)}"><span>${escapeHtml(id)}</span></div>
      `).join('') : '<div class="muted" style="padding:8px;">无匹配模型</div>';
      $$('[data-pickmodel]', box).forEach((el) => {
        el.onclick = () => { $('#apiModelInp').value = el.dataset.pickmodel; };
      });
    };

    $('#apiFetchModelsBtn').onclick = async () => {
      collectChat();
      if (!A.state.api.url || !A.state.api.key) return toast('请先展开接口配置并填写 Endpoint 和 Key');
      const base = A.state.api.url.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      const url = /\/v\d+$/i.test(base) ? `${base}/models` : `${base}/v1/models`;
      toast('正在搜索模型…');
      try {
        const r = await fetch(url, { headers: { Authorization: `Bearer ${A.state.api.key}` } });
        const d = await r.json();
        fetchedModels = (d.data || []).map((m) => m.id).filter(Boolean);
        A.state.api.models = fetchedModels;
        A.saveState();
        drawModels('');
      } catch (err) {
        toast('拉取失败：' + err.message);
      }
    };
    if ($('#apiModelFilter')) $('#apiModelFilter').oninput = (e) => drawModels(e.target.value);

    $('#apiTestBtn').onclick = async () => {
      const ctrl = A.toggleAiTask('api_test');
      if (!ctrl) {
        $('#apiStatus').textContent = '已打断测试连接';
        return;
      }
      collectChat();
      $('#apiStatus').textContent = '正在测试连接…';
      try {
        const res = await A.callAI('', [{ role: 'user', content: '回复OK' }], 12, { signal: ctrl.signal });
        if (res.aborted) return;
        $('#apiStatus').textContent = res.ok ? `连接成功：${res.text}` : `连接失败：${res.error || '未知错误'}`;
        if (res.ok) A.addOpLog('OK', '测试连接成功', `${A.resolveChatEndpoint(A.state.api.url)} · 模型 ${A.state.api.model}`);
        else A.addOpLog('ERR', '测试连接失败', `${A.resolveChatEndpoint(A.state.api.url)} -> ${res.error || '未知错误'}`);
      } finally {
        A.clearAiTask('api_test', ctrl);
      }
    };

    $('#apiQuotaQueryBtn').onclick = async () => {
      collectChat();
      if (!A.state.api.url || !A.state.api.key) return toast('请先配置接口');
      $('#apiBalanceHint').textContent = '查询中…';
      try {
        const base = A.state.api.url.replace(/\/+$/, '').replace(/\/v\d+(\/.*)?$/i, '');
        const r = await fetch(`${base}/v1/dashboard/billing/subscription`, { headers: { Authorization: `Bearer ${A.state.api.key}` } });
        const d = await r.json();
        if (Number.isFinite(d?.hard_limit_usd)) {
          $('#apiBalanceHint').textContent = `额度 $${Number(d.hard_limit_usd).toFixed(2)}`;
        } else {
          $('#apiBalanceHint').textContent = '接口未开放余额查询';
        }
      } catch (_) {
        $('#apiBalanceHint').textContent = '无法查询';
      }
    };

    if ($('#voiceProfileSelect')) {
      $('#voiceProfileSelect').onchange = (e) => {
        const f = voiceProfs[Number(e.target.value)];
        if (!f) return;
        A.state.activeVoiceProfileId = f.id;
        A.saveState();
        renderApiCfgSubView();
      };
    }
    if ($('#voiceNewBtn')) {
      $('#voiceNewBtn').onclick = () => {
        const nv = { id: uid('vp'), name: '新语音', url: '', key: '', model: 'tts-1' };
        A.state.voiceProfiles.push(nv);
        A.state.activeVoiceProfileId = nv.id;
        A.saveState();
        renderApiCfgSubView();
      };
    }
    if ($('#voiceDelBtn')) {
      $('#voiceDelBtn').onclick = () => {
        const idx = Number($('#voiceProfileSelect')?.value);
        if (Number.isNaN(idx) || !voiceProfs[idx]) return;
        voiceProfs.splice(idx, 1);
        A.state.activeVoiceProfileId = voiceProfs[0]?.id || '';
        A.saveState();
        renderApiCfgSubView();
        toast('已删除语音方案');
      };
    }
    $('#voiceProfSaveBtn').onclick = () => {
      const payload = {
        id: activeVoice.id || uid('vp'),
        name: $('#voiceProfName').value.trim() || '语音方案',
        url: $('#voiceProfUrl').value.trim(),
        key: $('#voiceProfKey').value.trim(),
        model: $('#voiceProfModel').value.trim() || 'tts-1'
      };
      const idx = A.state.voiceProfiles.findIndex((x) => x.id === payload.id);
      if (idx >= 0) A.state.voiceProfiles[idx] = payload;
      else A.state.voiceProfiles.push(payload);
      A.state.activeVoiceProfileId = payload.id;
      A.saveState();
      toast('语音接口已保存');
      renderApiCfgSubView();
    };
    $('#voiceProfTestBtn').onclick = async () => {
      const url = $('#voiceProfUrl').value.trim();
      const key = $('#voiceProfKey').value.trim();
      const model = $('#voiceProfModel').value.trim() || 'tts-1';
      if (!url) { $('#voiceProfStatus').textContent = '请先填写语音接口 URL'; return; }
      if (!key) { $('#voiceProfStatus').textContent = '请先填写语音 API Key'; return; }
      $('#voiceProfStatus').textContent = '正在测试语音接口连接…';
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, input: '测试语音接口连通性。', voice: 'alloy' })
        });
        if (resp.ok) {
          $('#voiceProfStatus').textContent = `连接成功 (HTTP ${resp.status})`;
        } else {
          $('#voiceProfStatus').textContent = `连接失败 (HTTP ${resp.status})`;
        }
      } catch (err) {
        $('#voiceProfStatus').textContent = `请求异常：${err.message}`;
      }
    };
    if ($('#voiceProfAuditionBtn')) {
      $('#voiceProfAuditionBtn').onclick = async () => {
        const url = $('#voiceProfUrl').value.trim();
        const key = $('#voiceProfKey').value.trim();
        const model = $('#voiceProfModel').value.trim() || 'tts-1';
        if (url && key) {
          try {
            const resp = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
              body: JSON.stringify({ model, input: '你好，这里是语音接口试听。', voice: 'alloy' })
            });
            if (resp.ok) {
              const blob = await resp.blob();
              const audioUrl = URL.createObjectURL(blob);
              const a = new Audio(audioUrl);
              a.onended = () => URL.revokeObjectURL(audioUrl);
              a.play().catch(() => {});
              toast('正在播放接口试听语音');
              return;
            }
          } catch (_) {}
        }
        try {
          if ('speechSynthesis' in window) {
            const ut = new SpeechSynthesisUtterance('你好，这里是语音接口试听。');
            ut.lang = 'zh-CN';
            window.speechSynthesis.speak(ut);
          }
          toast('正在播放系统语音试听');
        } catch (_) {}
      };
    }

    if ($('#imgProfileSelect')) {
      $('#imgProfileSelect').onchange = (e) => {
        const f = imgProfs[Number(e.target.value)];
        if (!f) return;
        A.state.activeImgProfileId = f.id;
        A.saveState();
        renderApiCfgSubView();
      };
    }
    if ($('#imgNewBtn')) {
      $('#imgNewBtn').onclick = () => {
        const ni = { id: uid('ip'), name: '新生图', url: '', key: '', model: 'dall-e-3' };
        A.state.imgProfiles.push(ni);
        A.state.activeImgProfileId = ni.id;
        A.saveState();
        renderApiCfgSubView();
      };
    }
    if ($('#imgDelBtn')) {
      $('#imgDelBtn').onclick = () => {
        const idx = Number($('#imgProfileSelect')?.value);
        if (Number.isNaN(idx) || !imgProfs[idx]) return;
        imgProfs.splice(idx, 1);
        A.state.activeImgProfileId = imgProfs[0]?.id || '';
        A.saveState();
        renderApiCfgSubView();
        toast('已删除生图方案');
      };
    }
    $('#imgProfSaveBtn').onclick = () => {
      const payload = {
        id: activeImg.id || uid('ip'),
        name: $('#imgProfName').value.trim() || '生图方案',
        url: $('#imgProfUrl').value.trim(),
        key: $('#imgProfKey').value.trim(),
        model: $('#imgProfModel').value.trim() || 'dall-e-3'
      };
      const idx = A.state.imgProfiles.findIndex((x) => x.id === payload.id);
      if (idx >= 0) A.state.imgProfiles[idx] = payload;
      else A.state.imgProfiles.push(payload);
      A.state.activeImgProfileId = payload.id;
      A.saveState();
      toast('生图接口已保存');
      renderApiCfgSubView();
    };
    $('#imgProfTestBtn').onclick = async () => {
      const rawUrl = ($('#imgProfUrl').value.trim() || A.state.api?.url || '').replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
      const key = $('#imgProfKey').value.trim() || A.state.api?.key || '';
      const model = $('#imgProfModel').value.trim();
      if (!model) { $('#imgProfStatus').textContent = '请填写生图模型'; return; }
      if (!rawUrl || !key) { $('#imgProfStatus').textContent = '请填写生图或主接口 Endpoint 与 Key'; return; }
      const imgEndpoint = /\/images\/generations$/i.test(rawUrl)
        ? rawUrl
        : (/\/v\d+$/i.test(rawUrl) ? `${rawUrl}/images/generations` : `${rawUrl}/v1/images/generations`);
      $('#imgProfStatus').textContent = `正在测试 ${model}…`;
      try {
        const resp = await fetch(imgEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, prompt: 'a tiny minimalist blue dot on white background', n: 1, size: '1024x1024' })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && (data?.data?.[0]?.url || data?.data?.[0]?.b64_json)) {
          $('#imgProfStatus').textContent = `生图测试通过 · 模型 ${model} 可用`;
        } else {
          $('#imgProfStatus').textContent = `生图响应 HTTP ${resp.status}${data?.error?.message ? '：' + data.error.message : ''}`;
        }
      } catch (err) {
        $('#imgProfStatus').textContent = `请求异常：${err.message}`;
      }
    };
  }

  function renderDataSlotSubView() {
    $('#svTitleMain').textContent = '数据';
    $('#svTitleSub').textContent = 'DATA · LOGS · COMPUTE';
    $('#svRightActions').innerHTML = '';

    const fmtSz = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(2)} MB` : `${(b / 1024).toFixed(1)} KB`);
    const coreStateBytes = new Blob([JSON.stringify(A.state)]).size;
    const chatSettingsImgBytes = (() => {
      let sum = 0;
      Object.values(A.state.chatSettings || {}).forEach((cs) => {
        if (cs && typeof cs.chatBgUrl === 'string') sum += cs.chatBgUrl.length;
      });
      return sum;
    })();
    const chatTextOnlyBytes = new Blob([JSON.stringify({ chats: A.state.chats || {}, groupChats: A.state.groupChats || [], smsMessages: A.state.smsMessages || [], discordServers: A.state.discordServers || [], discordDms: A.state.discordDms || {} })]).size;
    const chatMediaImgBytes = (() => {
      let sum = 0;
      const scanArr = (arr) => {
        (arr || []).forEach((m) => {
          if (m && typeof m.image === 'string' && m.image.startsWith('data:image/')) sum += m.image.length;
        });
      };
      Object.values(A.state.chats || {}).forEach(scanArr);
      (A.state.smsMessages || []).forEach((m) => { if (m && typeof m.image === 'string' && m.image.startsWith('data:image/')) sum += m.image.length; });
      return sum;
    })();
    const mediaStickersBytes = new Blob([JSON.stringify({
      bgUrl: A.state.bgUrl || '',
      appCoverCustom: A.state.appCoverCustom || '',
      momentsCover: A.state.momentsCover || '',
      fontUrl: A.state.fontUrl || '',
      netHubBg: [A.state.netHubProfile?.headBg || '', A.state.netHubProfile?.appBg || ''],
      stickers: A.state.stickers || [],
      polaroids: A.state.polaroids || [],
      customAppIcons: A.state.customAppIcons || {},
      customWidgetBgs: A.state.customWidgetBgs || {},
      bankCardBgs: (A.state.bankCards || []).map((c) => c?.bgImage || ''),
      userCardBgs: (A.state.userMasks || []).map((u) => u?.cardBg || ''),
      discordBanner: A.state.discordProfile?.banner || '',
      charPhoneMedia: Object.values(A.state.charPhones || {}).map((cp) => [cp?.wallpaper || '', cp?.widgetPhoto || '', cp?.vinylPhoto || '']),
      feedImgs: [
        ...(A.state.moments || []).map((m) => m?.image || ''),
        ...(A.state.insPosts || []).map((p) => p?.image || ''),
        ...(A.state.keepMemos || []).map((k) => k?.image || '')
      ]
    })]).size + chatSettingsImgBytes + chatMediaImgBytes + (typeof A.getFontDataBytes === 'function' ? A.getFontDataBytes() : 0);
    const curBytes = new Blob([JSON.stringify(A.state)]).size + (typeof A.getFontDataBytes === 'function' ? A.getFontDataBytes() : 0);
    const chatsBytes = Math.max(0, chatTextOnlyBytes - chatMediaImgBytes);
    const charsLoreBytes = new Blob([JSON.stringify({
      chars: A.state.chars || [],
      userMasks: (A.state.userMasks || []).map((u) => (u ? { ...u, cardBg: '' } : u)),
      npcs: A.state.npcs || [],
      loreBooks: A.state.loreBooks || [],
      relations: A.state.relations || []
    })]).size;
    const lifeNotesBytes = new Blob([JSON.stringify({
      diaries: A.state.diaries || [],
      userDiaries: A.state.userDiaries || [],
      moments: (A.state.moments || []).map((m) => ({ ...m, image: '' })),
      insPosts: (A.state.insPosts || []).map((p) => ({ ...p, image: '' })),
      fanfics: A.state.fanfics || [],
      letters: A.state.letters || []
    })]).size;
    const accountedBytes = chatsBytes + charsLoreBytes + mediaStickersBytes + lifeNotesBytes;
    const otherSysBytes = Math.max(0, coreStateBytes + (typeof A.getFontDataBytes === 'function' ? A.getFontDataBytes() : 0) - accountedBytes);
    const partSizes = [
      { label: '对话与群聊', bytes: chatsBytes },
      { label: '角色与世界书', bytes: charsLoreBytes },
      { label: '媒体与表情包', bytes: mediaStickersBytes },
      { label: '日记动态与系统', bytes: lifeNotesBytes + otherSysBytes }
    ];
    const totalMsgsCount = Object.values(A.state.chats || {}).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
    const fmtBackupTime = (ts) => {
      const n = Number(ts || 0);
      if (!n) return '尚未备份';
      const diff = Math.max(0, Date.now() - n);
      if (diff < 60000) return '刚刚';
      const hours = Math.floor(diff / 3600000);
      if (hours < 1) return '1小时内';
      if (hours < 24) return `${hours}小时前`;
      const days = Math.floor(hours / 24);
      return `${days}天前`;
    };
    const savedAtStr = A.state._savedAt ? (() => { const d = new Date(A.state._savedAt); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; })() : '刚刚';
    const lastBackupStr = fmtBackupTime(A.state._lastExportAt);
    const st = A.state.apiStats || {};
    const opLogs = A.state.opLogs || [];
    const pyLogs = A.runtimeLogs || [];

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title"><h3>数据槽</h3><span class="hint">IndexedDB 大容量双写</span></div>
        <div class="setting-row" style="padding-top:0;">
          <div>
            <div class="sr-label">本地滞留存储</div>
            <div class="sr-sub" id="slotPersistInfo">占用 ${fmtSz(curBytes)} · 配额读取中… · 上次备份 ${escapeHtml(lastBackupStr)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex:none;">
            <button type="button" class="bare-icon-act" id="slotCompressBtn" title="压缩数据" aria-label="压缩数据">
              <svg viewBox="0 0 24 24"><path d="M21 8v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8"/><path d="M2 4h20v4H2z"/><path d="M12 11v6m-2.5-2.5L12 17l2.5-2.5"/></svg>
            </button>
            <button type="button" class="bare-icon-act" id="slotCleanupBtn" title="清理杂余缓存" aria-label="清理杂余缓存">
              <svg viewBox="0 0 24 24"><path d="M12 3v6"/><path d="M8 9h8l1.2 4H6.8z"/><path d="M5 20h14l-1.8-7H6.8z"/></svg>
            </button>
            <button type="button" class="bare-icon-act" id="slotRefreshDataBtn" title="回档 / 数据刷新" aria-label="回档 / 数据刷新">
              <svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/></svg>
            </button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:10px;">
          <button class="btn accent" id="slotExportBtn" type="button">导出数据</button>
          <button class="btn" id="slotImportBtn" type="button">导入数据</button>
          <button class="btn" id="slotDraftBoxBtn" type="button">草稿箱</button>
        </div>
        <input type="file" id="slotImportFile" accept=".json,application/json" hidden>
        <div class="field" style="margin-top:10px;margin-bottom:0;">
          <label>导出预览 / 粘贴 JSON</label>
          <textarea id="dataSlotPreview" rows="2" style="max-height:66px;" placeholder="导出或粘贴 JSON…"></textarea>
        </div>
      </div>

      <div class="panel" style="padding:12px 14px;">
        <div class="panel-title" id="slotDistTitle" style="margin-bottom:8px;cursor:pointer;" title="点击查看详细占用明细"><h3>存储分布</h3><span class="hint">${(A.state.chars || []).length} 角色 · ${totalMsgsCount} 对话 · ${escapeHtml(savedAtStr)}</span></div>
        <div class="cfg-dist-grid">
          ${partSizes.map((p) => {
            const pct = curBytes > 0 ? Math.max(4, Math.min(100, Math.round((p.bytes / curBytes) * 100))) : 0;
            return `
              <div class="cfg-dist-row">
                <div class="cfg-dist-top"><span>${escapeHtml(p.label)}</span><strong>${fmtSz(p.bytes)}</strong></div>
                <div class="cfg-dist-bar"><i style="width:${pct}%;"></i></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="panel" style="padding:12px 14px;">
        <div class="panel-title" style="margin-bottom:8px;">
          <h3>操作日志 <small class="muted" style="font-weight:400;margin-left:6px;">${opLogs.length} 条</small></h3>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="bare-icon-act" id="copyLogsBtn" type="button" title="复制" aria-label="复制">
              <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button class="bare-del-btn" id="clearOpLogsBtn" type="button" title="清空" aria-label="清空">${ICONS.trash}</button>
          </div>
        </div>
        <div class="cfg-log-box">${escapeHtml(opLogs.join('\n') || '暂无日志')}</div>
      </div>

      <div class="panel" style="padding:12px 14px;">
        <div class="panel-title" style="margin-bottom:8px;">
          <h3>运行日志 <small class="muted" style="font-weight:400;margin-left:6px;">${pyLogs.length} 条</small></h3>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="bare-icon-act" id="copyPyLogsBtn" type="button" title="复制" aria-label="复制">
              <svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button class="bare-del-btn" id="clearPyLogsBtn" type="button" title="清空" aria-label="清空">${ICONS.trash}</button>
          </div>
        </div>
        <div class="cfg-log-box">${escapeHtml(pyLogs.join('\n') || '暂无运行记录')}</div>
      </div>
    `;

    if ($('#slotDistTitle')) {
      $('#slotDistTitle').onclick = () => {
        const keyMap = {
          bgUrl: '全局壁纸',
          momentsCover: '朋友圈封面',
          appCoverCustom: 'APP 自定义封面',
          fontUrl: '自定义字体',
          customCss: '自定义 CSS',
          cssPresets: 'CSS 预设库',
          customAppIcons: '自定义桌面图标',
          customWidgetBgs: '自定义组件背景',
          stickers: '表情包库',
          stickerPacks: '表情集分组',
          polaroids: '拍立得相片',
          chats: '单聊/群聊记录',
          groupChats: '群聊信息',
          chatSettings: '聊天设置/背景图',
          chars: '角色档案与人设',
          userMasks: '面具与用户头像',
          npcs: 'NPC 档案',
          loreBooks: '世界书与词条',
          relations: '人物关系网',
          moments: '朋友圈动态',
          insPosts: 'INS 动态',
          insData: 'INS 私信与关注',
          forumPosts: '2ch 论坛帖子',
          diaries: '角色日记',
          userDiaries: '我的日记',
          letters: '信箱信件',
          fanfics: '书架同人',
          keepMemos: '备忘录',
          offlineScenes: '线下剧情',
          memories: '记忆摘要',
          charPhones: 'Char 的手机',
          bankCards: '银行卡面',
          mcp: 'MCP 热榜缓存',
          opLogs: '操作日志',
          apiStats: '算力统计'
        };
        const entries = Object.keys(A.state || {}).map((k) => {
          let bytes = 0;
          try { bytes = new Blob([JSON.stringify(A.state[k])]).size; } catch (_) {}
          if (k === 'fontUrl' && typeof A.getFontDataBytes === 'function') {
            bytes += A.getFontDataBytes();
          }
          return { key: k, label: keyMap[k] || k, bytes };
        }).filter((x) => x.bytes > 512).sort((a, b) => b.bytes - a.bytes).slice(0, 14);
        openModal(`
          <h3>存储占用明细</h3>
          <div class="muted" style="margin-bottom:8px;">仅只读统计当前存档（${fmtSz(curBytes)}）中体积最大的前 ${entries.length} 项：</div>
          <div style="max-height:280px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;">
            ${entries.map((it) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 10px;border-radius:9px;background:var(--card-2);border:1px solid var(--line);font-size:11.5px;">
                <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><strong>${escapeHtml(it.label)}</strong> <small class="muted">(${escapeHtml(it.key)})</small></span>
                <strong style="font-family:ui-monospace,monospace;flex:none;margin-left:8px;">${fmtSz(it.bytes)}</strong>
              </div>
            `).join('') || '<div class="empty">暂无较大数据项</div>'}
          </div>
          <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
            <button type="button" class="btn accent" id="distDetailCloseBtn">知道了</button>
          </div>
        `);
        $('#distDetailCloseBtn').onclick = closeModal;
      };
    }

    if ($('#slotPersistInfo')) {
      const renderQuotaLine = (quotaText) => {
        const el = $('#slotPersistInfo');
        if (el) el.textContent = `占用 ${fmtSz(curBytes)} · ${quotaText} · 上次备份 ${lastBackupStr}`;
      };
      if (navigator.storage?.estimate) {
        navigator.storage.estimate().then((est) => {
          const q = Number(est?.quota || 0);
          const u = Number(est?.usage || 0);
          if (q > 0) {
            const pct = Math.max(0.1, (u / q) * 100);
            renderQuotaLine(`配额 ${fmtSz(u)} / ${fmtSz(q)} (${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%)`);
          } else {
            renderQuotaLine('配额未知');
          }
        }).catch(() => renderQuotaLine('配额不可用'));
      } else {
        renderQuotaLine('配额不支持');
      }
    }

    $('#slotCompressBtn').onclick = () => {
      const picStats = (() => {
        let stkBytes = 0, feedBytes = 0, chatImgBytes = 0;
        const bLen = (s) => (typeof s === 'string' && s.startsWith('data:image/') ? s.length : 0);
        (A.state.stickers || []).forEach((s) => { stkBytes += bLen(s?.image); });
        (A.state.polaroids || []).forEach((p) => { feedBytes += bLen(p?.url); });
        (A.state.moments || []).forEach((m) => { feedBytes += bLen(m?.image); });
        (A.state.insPosts || []).forEach((p) => { feedBytes += bLen(p?.image); });
        (A.state.keepMemos || []).forEach((k) => { feedBytes += bLen(k?.image); });
        Object.values(A.state.chats || {}).forEach((arr) => {
          (arr || []).forEach((m) => { chatImgBytes += bLen(m?.image); });
        });
        return { stkBytes, feedBytes, chatImgBytes, total: stkBytes + feedBytes + chatImgBytes };
      })();

      openModal(`
        <h3>数据压缩</h3>
        <div class="muted" style="margin-bottom:10px;">当前可压图片体积约 <b>${fmtSz(picStats.total)}</b>，勾选需要重压的内容（头像、壁纸与背景图保持原样不被压缩）：</div>
        <div class="cfg-opt-list">
          <label class="cfg-opt-row">
            <input type="checkbox" id="cmpStkChk" checked>
            <div><strong>表情包图片重压</strong><span>按档位限制尺寸并压缩画质（${fmtSz(picStats.stkBytes)}）</span></div>
          </label>
          <label class="cfg-opt-row">
            <input type="checkbox" id="cmpFeedChk" checked>
            <div><strong>动态、拍立得与备忘配图</strong><span>朋友圈、INS、拍立得与 Note 附图（${fmtSz(picStats.feedBytes)}）</span></div>
          </label>
          <label class="cfg-opt-row">
            <input type="checkbox" id="cmpChatChk" checked>
            <div><strong>聊天发送图片压缩</strong><span>重压单聊与群聊里的本地图片（${fmtSz(picStats.chatImgBytes)}）</span></div>
          </label>
        </div>
        <div class="field" style="margin-top:10px;">
          <label>压缩强度</label>
          <select id="cmpLevelSel">
            <option value="light">1 档 · 轻度保真</option>
            <option value="balanced">2 档 · 均衡压缩</option>
            <option value="strong">3 档 · 强力省空间</option>
          </select>
        </div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn" id="cmpCancelBtn">取消</button>
          <button type="button" class="btn accent" id="cmpRunBtn">开始压缩</button>
        </div>
      `);
      $('#cmpCancelBtn').onclick = closeModal;
      $('#cmpRunBtn').onclick = async () => {
        const tierKey = String($('#cmpLevelSel')?.value || 'light');
        const tierCfg = tierKey === 'strong'
          ? { q: 0.42, feed: 460, chat: 440, stk: 200 }
          : (tierKey === 'balanced'
            ? { q: 0.62, feed: 600, chat: 560, stk: 300 }
            : { q: 0.82, feed: 760, chat: 720, stk: 420 });
        const q = tierCfg.q;
        const doStk = !!$('#cmpStkChk')?.checked;
        const doFeed = !!$('#cmpFeedChk')?.checked;
        const doChat = !!$('#cmpChatChk')?.checked;
        if (!doStk && !doFeed && !doChat) return toast('请至少勾选一项压缩内容');
        const btn = $('#cmpRunBtn');
        const cancelBtn = $('#cmpCancelBtn');
        if (btn) { btn.disabled = true; btn.textContent = '准备中…'; }
        if (cancelBtn) cancelBtn.disabled = true;
        await new Promise((r) => setTimeout(r, 20));
        try {
          const before = new Blob([JSON.stringify(A.state)]).size;
          const tasks = [];
          const pushTask = (get, set, edge, allowAlpha = false) => {
            const val = get();
            if (typeof val === 'string' && val.startsWith('data:image/') && !val.startsWith('data:image/gif')) {
              tasks.push({ get, set, edge, allowAlpha });
            }
          };
          if (doStk) {
            (A.state.stickers || []).forEach((s) => {
              if (s) pushTask(() => s.image, (v) => { s.image = v; }, tierCfg.stk, true);
            });
          }
          if (doFeed) {
            (A.state.polaroids || []).forEach((p) => {
              if (p) pushTask(() => p.url, (v) => { p.url = v; }, tierCfg.feed, false);
            });
            (A.state.moments || []).forEach((m) => {
              if (m) pushTask(() => m.image, (v) => { m.image = v; }, tierCfg.feed, false);
            });
            (A.state.insPosts || []).forEach((p) => {
              if (p) pushTask(() => p.image, (v) => { p.image = v; }, tierCfg.feed, false);
            });
            (A.state.keepMemos || []).forEach((k) => {
              if (k) pushTask(() => k.image, (v) => { k.image = v; }, tierCfg.feed, false);
            });
          }
          if (doChat) {
            Object.values(A.state.chats || {}).forEach((arr) => {
              (arr || []).forEach((m) => {
                if (m) pushTask(() => m.image, (v) => { m.image = v; }, tierCfg.chat, false);
              });
            });
          }
          if (btn) btn.textContent = tasks.length ? `压缩中 (0/${tasks.length})` : '压缩中…';
          let finished = 0;
          const batchSize = 4;
          for (let i = 0; i < tasks.length; i += batchSize) {
            const batch = tasks.slice(i, i + batchSize);
            await Promise.all(batch.map(async (t) => {
              const next = await A.compressDataUrl(t.get(), t.edge, q, { allowAlpha: t.allowAlpha });
              t.set(next);
              finished++;
            }));
            if (btn) btn.textContent = `压缩中 (${finished}/${tasks.length})`;
            await new Promise((r) => setTimeout(r, 0));
          }
          if (!Array.isArray(A.state.opLogs)) A.state.opLogs = [];
          A.saveState();
          const after = new Blob([JSON.stringify(A.state)]).size;
          A.state.opLogs.unshift(`[${nowHM()}] 数据压缩：${fmtSz(before)} → ${fmtSz(after)}`);
          A.saveState();
          closeModal();
          toast(`压缩完成：${fmtSz(before)} → ${fmtSz(after)}`);
          renderDataSlotSubView();
        } catch (err) {
          toast('压缩出错：' + (err?.message || '请重试'));
          if (btn) { btn.disabled = false; btn.textContent = '开始压缩'; }
          if (cancelBtn) cancelBtn.disabled = false;
        }
      };
    };

    $('#slotCleanupBtn').onclick = () => {
      let cleanStage = 'light';
      const drawCleanupModal = () => {
        const isDeep = cleanStage === 'deep';
        openModal(`
          <h3>数据清理</h3>
          <div class="cfg-stage-tabs">
            <button type="button" class="cfg-stage-tab ${!isDeep ? 'active' : ''}" data-cstage="light">一阶段 · 杂余清理</button>
            <button type="button" class="cfg-stage-tab ${isDeep ? 'active' : ''}" data-cstage="deep">二阶段 · 深度清理</button>
          </div>
          ${!isDeep ? `
            <div class="muted" style="margin-bottom:8px;">安全清理系统临时垃圾与冗余记录，不影响角色、世界书和聊天记录。</div>
            <div class="cfg-opt-list">
              <label class="cfg-opt-row">
                <input type="checkbox" id="clLogsChk" checked>
                <div><strong>清空操作日志与运行日志</strong><span>当前共 ${(A.state.opLogs || []).length + (A.runtimeLogs || []).length} 条系统记录</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="clOrphanIdbChk" checked>
                <div><strong>清除废弃账号残留槽位</strong><span>清理 IndexedDB 中已注销或失效的孤立备份键</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="clTempFlagChk" checked>
                <div><strong>清理界面临时缓存与热榜旧条目</strong><span>清除编辑态残留字段、过期提醒任务与热榜缓存</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="clSearchHistChk">
                <div><strong>清空 Safari 搜索历史与热议评论</strong><span>当前共 ${(A.state.netSearchHistory || []).length} 条搜索词</span></div>
              </label>
            </div>
          ` : `
            <div class="muted" style="margin-bottom:8px;color:var(--danger);">深度清理会抹除较大体积的动态、流水或媒体历史，清理前建议先导出备份。</div>
            <div class="cfg-opt-list">
              <label class="cfg-opt-row">
                <input type="checkbox" id="dpChatMediaChk">
                <div><strong>剥离聊天历史中的本地大图</strong><span>保留全部文字消息，仅把本地上传的大图替换为「[图片已清理]」</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="dpFeedChk">
                <div><strong>清空旧朋友圈、INS 帖子与论坛帖子</strong><span>清除社交动态流与帖子缓存</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="dpWalletLogChk">
                <div><strong>清空钱包账单流水与通话/短信记录</strong><span>仅保留当前余额和卡片，清理流水账单与通联记录</span></div>
              </label>
              <label class="cfg-opt-row">
                <input type="checkbox" id="dpTrimChatsChk">
                <div><strong>裁剪过长对话（每段仅保留最近 80 条）</strong><span>仅精简超出 80 条的早期对话历史</span></div>
              </label>
            </div>
          `}
          <div class="btn-row" style="justify-content:flex-end;margin-top:12px;">
            <button type="button" class="btn" id="clCancelBtn">取消</button>
            <button type="button" class="btn ${isDeep ? 'danger' : 'accent'}" id="clRunBtn">${isDeep ? '执行深度清理' : '执行杂余清理'}</button>
          </div>
        `);
        $$('[data-cstage]', $('#ovoModalBody')).forEach((t) => {
          t.onclick = () => { cleanStage = t.dataset.cstage; drawCleanupModal(); };
        });
        $('#clCancelBtn').onclick = closeModal;
        $('#clRunBtn').onclick = async () => {
          const before = new Blob([JSON.stringify(A.state)]).size;
          if (!isDeep) {
            if ($('#clLogsChk')?.checked) {
              A.state.opLogs = [];
              A.runtimeLogs.length = 0;
            }
            if ($('#clOrphanIdbChk')?.checked) {
              const validAccKeys = new Set(Object.keys(A.accountsReg.accounts || {}).map((u) => A.LS_BASE_KEY + '__acc__' + encodeURIComponent(u)));
              const allKeys = await A.idbAllKeys();
              for (const k of allKeys) {
                if (typeof k === 'string' && k.startsWith(A.LS_BASE_KEY + '__acc__')) {
                  const base = k.endsWith('__last_good') ? k.slice(0, -11) : k;
                  if (!validAccKeys.has(base)) await A.idbDel(k);
                }
              }
            }
            if ($('#clTempFlagChk')?.checked) {
              Object.values(A.state.chatSettings || {}).forEach((cs) => {
                if (cs && typeof cs === 'object') {
                  delete cs._renderLimit;
                  delete cs._onlinePersonaEditing;
                  delete cs._replyQuote;
                }
              });
              if (Array.isArray(A.state.scheduledTasks)) {
                A.state.scheduledTasks = A.state.scheduledTasks.filter((t) => t && t.status === 'pending');
              }
              (A.state.mcp?.sources || []).forEach((s) => { if (s) s.items = []; });
            }
            if ($('#clSearchHistChk')?.checked) {
              A.state.netSearchHistory = [];
              A.state.netSearchComments = {};
              A.state.netSearchBrowseCount = 0;
              A.state.netSearchForwardCount = 0;
            }
            A.saveState();
            const after = new Blob([JSON.stringify(A.state)]).size;
            closeModal();
            toast(`杂余清理完成：释放 ${fmtSz(Math.max(0, before - after))}`);
            renderDataSlotSubView();
            return;
          }
          const dpMedia = !!$('#dpChatMediaChk')?.checked;
          const dpFeed = !!$('#dpFeedChk')?.checked;
          const dpWallet = !!$('#dpWalletLogChk')?.checked;
          const dpTrim = !!$('#dpTrimChatsChk')?.checked;
          if (!dpMedia && !dpFeed && !dpWallet && !dpTrim) return toast('请至少勾选一项深度清理内容');
          askConfirm('确定执行二阶段深度清理吗？所选历史数据将不可恢复。', () => {
            if (dpMedia) {
              Object.values(A.state.chats || {}).forEach((arr) => {
                (arr || []).forEach((m) => {
                  if (m && typeof m.image === 'string' && m.image.startsWith('data:image/')) {
                    delete m.image;
                    if (!m.content) m.content = '[图片已清理]';
                  }
                });
              });
            }
            if (dpFeed) {
              A.state.moments = [];
              A.state.insPosts = [];
              A.state.forumPosts = [];
              A.state.netSavedPosts = [];
            }
            if (dpWallet) {
              A.state.walletLogs = [];
              A.state.phoneLogs = [];
              A.state.smsMessages = [];
            }
            if (dpTrim) {
              Object.keys(A.state.chats || {}).forEach((cid) => {
                const arr = A.state.chats[cid];
                if (Array.isArray(arr) && arr.length > 500) {
                  A.state.chats[cid] = arr.slice(-500);
                }
              });
            }
            if (!Array.isArray(A.state.opLogs)) A.state.opLogs = [];
            A.saveState();
            const after = new Blob([JSON.stringify(A.state)]).size;
            A.state.opLogs.unshift(`[${nowHM()}] 深度清理：${fmtSz(before)} → ${fmtSz(after)}`);
            A.saveState();
            closeModal();
            renderDataSlotSubView();
            toast(`深度清理完成：释放 ${fmtSz(Math.max(0, before - after))}`);
          }, '深度清理');
        };
      };
      drawCleanupModal();
    };

    $('#slotRefreshDataBtn').onclick = async () => {
      const btn = $('#slotRefreshDataBtn');
      btn.classList.add('spin');
      try {
        const key = A.activeStorageKey();
        const idbRaw = (await A.idbGet(key)) || (await A.idbGet(`${key}__last_good`));
        const lsRaw = localStorage.getItem(key);
        let pickRaw = null;
        if (idbRaw && lsRaw) {
          const ip = JSON.parse(idbRaw), lp = JSON.parse(lsRaw);
          pickRaw = (lp._idbOnly || (ip._savedAt || 0) >= (lp._savedAt || 0)) ? idbRaw : lsRaw;
        } else {
          pickRaw = idbRaw || lsRaw;
        }
        if (pickRaw) {
          A.state = A.normalizeState(JSON.parse(pickRaw));
          A.saveState(true);
          A.applyAppearance();
          if (typeof A.restoreSavedHomeLayout === 'function') A.restoreSavedHomeLayout();
          A.syncAllUI(true);
          renderDataSlotSubView();
          toast('已从本地大容量存储刷新回档');
        } else {
          toast('未检测到更晚的本地存档');
        }
      } catch (e) {
        toast('回档失败：' + (e?.message || '读取异常'));
      } finally {
        btn.classList.remove('spin');
      }
    };

    $('#slotExportBtn').onclick = async () => {
      A.state._lastExportAt = Date.now();
      A.saveState(true);
      const jsonStr = typeof A.exportStateSnapshot === 'function' ? A.exportStateSnapshot(false) : JSON.stringify(A.state);
      const fileName = `蓝莓-phone-${dateISO()}.json`;
      renderDataSlotSubView();
      if (navigator.share) {
        try {
          const file = new File([jsonStr], fileName, { type: 'application/json' });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: fileName });
            toast('已呼出系统分享保存备份');
            return;
          }
        } catch (_) {}
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(jsonStr);
          toast('已复制完整 JSON 备份到剪贴板');
          return;
        } catch (_) {}
      }
      const box = $('#dataSlotPreview');
      if (box) {
        box.value = jsonStr;
        box.focus();
        box.select();
      }
      toast('已填入下方文本框，请全选复制保存');
    };
    $('#slotImportBtn').onclick = () => {
      const txt = $('#dataSlotPreview').value.trim();
      if (txt) {
        try {
          A.state = A.normalizeState(JSON.parse(txt));
          A.ensureFontDataLoaded?.().then(() => {
            A.saveState(true);
            A.applyAppearance();
          });
          if (typeof A.restoreSavedHomeLayout === 'function') A.restoreSavedHomeLayout();
          A.syncAllUI(true);
          renderDataSlotSubView();
          toast('已从文本框恢复 JSON 备份');
          return;
        } catch (_) {}
      }
      $('#slotImportFile').click();
    };
    $('#slotDraftBoxBtn').onclick = () => { if (typeof A.checkAndOfferDraftRecovery === 'function') A.checkAndOfferDraftRecovery(true); };
    $('#slotImportFile').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = async (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          A.state = A.normalizeState(parsed);
          await A.ensureFontDataLoaded?.();
          A.saveState(true);
          A.applyAppearance();
          if (typeof A.restoreSavedHomeLayout === 'function') A.restoreSavedHomeLayout();
          A.syncAllUI(true);
          renderDataSlotSubView();
          toast('备份恢复成功');
        } catch (_) {
          toast('JSON 文件无效');
        }
      };
      r.readAsText(f);
    };

    if ($('#copyLogsBtn')) {
      $('#copyLogsBtn').onclick = () => {
        navigator.clipboard?.writeText((A.state.opLogs || []).join('\n')).catch(() => {});
        toast('已复制操作日志');
      };
    }
    if ($('#clearOpLogsBtn')) {
      $('#clearOpLogsBtn').onclick = () => {
        A.state.opLogs = [];
        A.saveState();
        renderDataSlotSubView();
        toast('操作日志已清空');
      };
    }
    if ($('#copyPyLogsBtn')) {
      $('#copyPyLogsBtn').onclick = () => {
        navigator.clipboard?.writeText((A.runtimeLogs || []).join('\n')).catch(() => {});
        toast('已复制运行日志');
      };
    }
    if ($('#clearPyLogsBtn')) {
      $('#clearPyLogsBtn').onclick = () => {
        A.runtimeLogs.length = 0;
        renderDataSlotSubView();
        toast('运行日志已清空');
      };
    }
  }

  const MCP_SOURCE_ICONS = {
    weibo: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 19c-4.2 0-7-2-7-4.7 0-1.6 1-3.3 2.6-4.7 1.8-1.6 4.2-2.2 5.4-1.3.7.5.6 1.4.2 2.2 1.7-.7 3.4-.5 4 .5.5.8 0 2-.9 2.7 1.7.4 2.7 1.3 2.7 2.4 0 1.8-3 2.9-7 2.9z"/><circle cx="9.2" cy="14.5" r="1.4" fill="currentColor" stroke="none"/><path d="M16 5.5a4.5 4.5 0 0 1 4.5 4.5M16.5 8a2 2 0 0 1 2 2"/></svg>',
    zhihu: '<span style="font-size:13px;font-weight:800;letter-spacing:-1px;font-family:\'PingFang SC\',sans-serif;">知</span>',
    douban: '<span style="font-size:13px;font-weight:800;font-family:\'PingFang SC\',sans-serif;">豆</span>',
    douyin: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.5a3.5 3.5 0 1 1-2.6-3.4"/><path d="M14 4c1.2 2.2 3 3.4 5 3.7"/></svg>',
    xhs: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4.5"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M5 4l14 16M19 4L5 20"/></svg>'
  };

  function formatRelTime(ts) {
    if (!ts) return '未刷新';
    const sec = Math.max(1, Math.floor((Date.now() - ts) / 1000));
    if (sec < 60) return '刚刚';
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min}分钟前`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}小时前`;
    return `${Math.floor(hr / 24)}天前`;
  }

  function renderMcpCfgSubView() {
    $('#svTitleMain').textContent = 'MCP';
    $('#svTitleSub').textContent = 'SURF & REMOTE TOOLS';
    $('#svRightActions').innerHTML = '';

    const mcp = A.state.mcp;
    const sources = mcp.sources || [];
    const loggedInCnt = sources.filter((s) => s.loggedIn).length;
    const lt = mcp.listenTogether || { enabled: false, songTitle: '', artist: '', source: '网易云一起听' };
    const curTrack = lt.songTitle ? lt : (A.state.currentTrack ? { enabled: true, songTitle: A.state.currentTrack.title, artist: A.state.currentTrack.artist } : lt);
    const servers = mcp.servers || [];

    $('#svBody').innerHTML = `
      <div class="mcp-page-wrap">
        <div class="mcp-hero-row">
          <h1 class="mcp-hero-title">MCP</h1>
          <button type="button" class="bare-icon-act" id="mcpProxyCfgBtn" title="接入设置" aria-label="接入设置">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
          </button>
        </div>

        <div class="mcp-sec-head">
          <span>SOURCES · 冲浪</span>
          <span>已登录 ${loggedInCnt}</span>
        </div>

        <div class="mcp-clean-list">
          ${sources.map((s) => {
            const cnt = (s.items || []).length;
            const isFailed = !!s.unavailable && !cnt;
            const subTxt = cnt
              ? `${escapeHtml(s.kind || '热榜')} · ${cnt} 条 · ${formatRelTime(s.updatedAt)}`
              : (isFailed ? '暂不可用' : `${escapeHtml(s.kind || '热榜')} · 等待同步`);
            return `
              <button type="button" class="mcp-source-row ${isFailed ? 'is-muted' : ''}" data-mcpsrc="${escapeAttr(s.id)}">
                <span class="mcp-src-ic">${MCP_SOURCE_ICONS[s.id] || '◎'}</span>
                <span class="mcp-src-main">
                  <span class="mcp-src-top">
                    <span class="mcp-src-name">${escapeHtml(s.name)}</span>
                    ${s.loggedIn ? '<span class="mcp-src-badge">已登录</span>' : ''}
                  </span>
                  <span class="mcp-src-sub">${subTxt}</span>
                </span>
                <span class="mcp-chevron">›</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="mcp-sec-head" style="margin-top:10px;">
          <span>LISTEN · 一起听</span>
          <span>${curTrack.songTitle ? '同步中' : '未连接'}</span>
        </div>

        <div class="mcp-clean-list">
          <button type="button" class="mcp-source-row" id="mcpListenRow">
            <span class="mcp-src-ic">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5"/></svg>
            </span>
            <span class="mcp-src-main">
              <span class="mcp-src-top"><span class="mcp-src-name">网易云一起听</span>${lt.cookie ? '<span class="mcp-src-badge">已登录</span>' : ''}</span>
              <span class="mcp-src-sub">${curTrack.songTitle ? `正在一起听 · ${escapeHtml(curTrack.songTitle)}` : '未连接账号或歌曲'}</span>
            </span>
            <span class="mcp-chevron">›</span>
          </button>
        </div>

        <div class="mcp-sec-head" style="margin-top:10px;">
          <span>SERVERS · 我的 MCP</span>
          <span>${servers.length} 个</span>
        </div>

        ${servers.length ? `
          <div class="mcp-clean-list" style="margin-bottom:10px;">
            ${servers.map((srv, i) => `
              <div class="mcp-source-row" data-mcpsrv="${i}" style="cursor:pointer;">
                <span class="mcp-src-ic">
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="4" y="5" width="16" height="5" rx="1.5"/><rect x="4" y="14" width="16" height="5" rx="1.5"/><circle cx="7.5" cy="7.5" r="0.8" fill="currentColor"/><circle cx="7.5" cy="16.5" r="0.8" fill="currentColor"/></svg>
                </span>
                <span class="mcp-src-main">
                  <span class="mcp-src-top">
                    <span class="mcp-src-name">${escapeHtml(srv.name || '远程 MCP')}</span>
                    ${Array.isArray(srv.tools) && srv.tools.length ? `<span class="mcp-src-badge">${srv.tools.length} 工具</span>` : ''}
                  </span>
                  <span class="mcp-src-sub">${escapeHtml(srv.url)}</span>
                </span>
                <button type="button" class="bare-del-btn" data-mcpdel="${i}" title="移除">${ICONS.trash}</button>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div style="padding:4px 0 6px;">
          <button type="button" class="mcp-add-pill-btn" id="mcpAddBtn">+ 添加服务器</button>
          <div class="mcp-foot-tip">添加一个远程 MCP，角色就能用上它的工具</div>
        </div>
      </div>
    `;

    $('#mcpProxyCfgBtn').onclick = () => {
      openModal(`
        <h3>冲浪接入与全局设置</h3>
        <div class="setting-row" style="padding-top:2px;">
          <div>
            <div class="sr-label">启用冲浪与 MCP 注入</div>
            <div class="sr-sub">开启后角色能看见热搜、一起听和外部工具</div>
          </div>
          <button type="button" class="switch ${mcp.enabled ? 'on' : ''}" id="mcpGlobalEnableSw"></button>
        </div>
        <div class="setting-row">
          <div>
            <div class="sr-label">对话自动读取热搜</div>
            <div class="sr-sub">聊天时自动携带已拉取的热榜摘要</div>
          </div>
          <button type="button" class="switch ${mcp.autoInject !== false ? 'on' : ''}" id="mcpAutoInjectSw"></button>
        </div>
        <div class="field" style="margin-top:8px;">
          <label>自建 CORS 代理 / DailyHot 聚合底座 URL（兜底自接）</label>
          <input id="mcpProxyInp" placeholder="如：https://api.example.com/hot 或 https://proxy.xxx/?url={url}" value="${escapeAttr(mcp.proxyUrl || '')}">
        </div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn accent" id="mcpProxySaveBtn">保存</button>
        </div>
      `);
      $('#mcpGlobalEnableSw').onclick = (e) => {
        mcp.enabled = !mcp.enabled;
        e.currentTarget.classList.toggle('on', mcp.enabled);
        A.saveState();
        A.syncAllUI();
      };
      $('#mcpAutoInjectSw').onclick = (e) => {
        mcp.autoInject = mcp.autoInject === false;
        e.currentTarget.classList.toggle('on', mcp.autoInject);
        A.saveState();
      };
      $('#mcpProxySaveBtn').onclick = () => {
        mcp.proxyUrl = $('#mcpProxyInp').value.trim();
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderMcpCfgSubView();
        toast('全局接入设置已保存');
      };
    };

    const openSourceModal = (src) => {
      const drawSrc = () => {
        const items = src.items || [];
        openModal(`
          <h3>${escapeHtml(src.name)} · ${escapeHtml(src.kind || '冲浪')}</h3>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <span class="muted">${items.length ? `已同步 ${items.length} 条 · ${formatRelTime(src.updatedAt)}` : (src.unavailable ? '接口暂不可用' : '暂无缓存条目')}</span>
            <button type="button" class="bare-icon-act" id="srcFetchNowBtn" title="刷新" aria-label="刷新">
              <svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/></svg>
            </button>
          </div>
          <div style="max-height:170px;overflow-y:auto;border:1px solid var(--line);border-radius:10px;padding:6px 8px;margin-bottom:10px;background:var(--card-2);">
            ${items.length ? items.slice(0, 30).map((it, idx) => `
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:5px 0;border-bottom:1px dashed var(--line);font-size:11.5px;">
                <div style="flex:1;min-width:0;">
                  <div>${idx + 1}. ${escapeHtml(it.title || it)}</div>
                  ${it.summary ? `<div class="muted" style="font-size:10.5px;margin-top:2px;line-height:1.4;">${escapeHtml(it.summary)}</div>` : ''}
                </div>
                ${it.hot ? `<span class="muted" style="flex:none;">${escapeHtml(it.hot)}</span>` : ''}
              </div>
            `).join('') : '<div class="muted" style="padding:8px 0;">暂未拉取到条目，可在下方接入自定义数据源或等待角色对话时自动抓取</div>'}
          </div>
          <div class="field"><label>自定义数据源 / RSSHub / 代理接口（可留空走默认）</label><input id="srcEndpointInp" placeholder="https://..." value="${escapeAttr(src.endpoint || '')}"></div>
          <div class="field"><label>账号 Cookie / Token（填入即视为「已登录」）</label><input id="srcCookieInp" type="password" placeholder="选填，用于登录态抓关注流" value="${escapeAttr(src.cookie || '')}"></div>
          <div class="btn-row" style="justify-content:space-between;">
            <button type="button" class="btn" id="srcLogoutBtn" ${src.loggedIn ? '' : 'hidden'}>退出登录</button>
            <button type="button" class="btn accent" id="srcSaveBtn" style="margin-left:auto;">保存接入</button>
          </div>
        `);
        $('#srcFetchNowBtn').onclick = async () => {
          src.endpoint = $('#srcEndpointInp').value.trim();
          src.cookie = $('#srcCookieInp').value.trim();
          src.loggedIn = !!src.cookie;
          A.saveState();
          toast(`正在刷新 ${src.name}…`);
          const res = await A.fetchMcpSourceFeed(src.id);
          if (res.ok) {
            toast(`${src.name} 已更新 ${res.items.length} 条`);
            drawSrc();
            renderMcpCfgSubView();
          } else {
            toast(res.error || '暂不可用');
            drawSrc();
            renderMcpCfgSubView();
          }
        };
        if ($('#srcLogoutBtn')) {
          $('#srcLogoutBtn').onclick = () => {
            src.cookie = '';
            src.loggedIn = false;
            A.saveState();
            drawSrc();
            renderMcpCfgSubView();
          };
        }
        $('#srcSaveBtn').onclick = () => {
          src.endpoint = $('#srcEndpointInp').value.trim();
          src.cookie = $('#srcCookieInp').value.trim();
          src.loggedIn = !!src.cookie;
          if (src.endpoint) src.unavailable = false;
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderMcpCfgSubView();
          toast(`${src.name} 配置已保存`);
        };
      };
      drawSrc();
    };

    $$('[data-mcpsrc]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const src = sources.find((s) => s.id === b.dataset.mcpsrc);
        if (src) openSourceModal(src);
      };
    });

    $('#mcpListenRow').onclick = () => {
      const tracks = A.state.customTracks || [];
      openModal(`
        <h3>网易云一起听</h3>
        <div class="field"><label>网易云用户 UID / 歌单 ID（用于自动同步当前播放）</label><input id="ltUidInp" placeholder="如：12345678" value="${escapeAttr(lt.uid || '')}"></div>
        <div class="field"><label>网易云 Cookie（MUSIC_U，选填）</label><input id="ltCookieInp" type="password" placeholder="选填，填入后可同步私人漫游/听歌记录" value="${escapeAttr(lt.cookie || '')}"></div>
        <div class="field"><label>同步自建接口 URL（选填，返回 { title, artist }）</label><input id="ltApiInp" placeholder="https://..." value="${escapeAttr(lt.endpoint || '')}"></div>
        ${tracks.length ? `
          <div class="field"><label>或联动本地音乐库正在播放</label>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${tracks.slice(0, 6).map((t) => `<button type="button" class="mini-btn" data-lttrack="${escapeAttr(t.id)}">${escapeHtml(t.title)}</button>`).join('')}
            </div>
          </div>
        ` : ''}
        <div class="btn-row" style="justify-content:space-between;">
          <button type="button" class="btn danger" id="ltClearBtn">断开连接</button>
          <button type="button" class="btn accent" id="ltSaveBtn">保存并同步</button>
        </div>
      `);
      $$('[data-lttrack]', $('#ovoModalBody')).forEach((b) => {
        b.onclick = () => {
          const tr = tracks.find((x) => x.id === b.dataset.lttrack);
          if (!tr) return;
          mcp.listenTogether = { ...lt, enabled: true, songTitle: tr.title, artist: tr.artist || '', source: '本地音乐库一起听' };
          A.saveState();
          closeModal();
          renderMcpCfgSubView();
          toast(`正在一起听 · ${tr.title}`);
        };
      });
      $('#ltClearBtn').onclick = () => {
        mcp.listenTogether = { enabled: false, songTitle: '', artist: '', source: '网易云一起听', uid: '', cookie: '', endpoint: '' };
        A.saveState();
        closeModal();
        renderMcpCfgSubView();
      };
      $('#ltSaveBtn').onclick = async () => {
        const nextLt = {
          ...lt,
          uid: $('#ltUidInp').value.trim(),
          cookie: $('#ltCookieInp').value.trim(),
          endpoint: $('#ltApiInp').value.trim(),
          source: '网易云一起听'
        };
        if (nextLt.endpoint) {
          try {
            const r = await fetch(nextLt.endpoint);
            const d = await r.json();
            if (d?.title || d?.songTitle || d?.data?.name) {
              nextLt.songTitle = d.title || d.songTitle || d.data?.name;
              nextLt.artist = d.artist || d.data?.artist || '';
              nextLt.enabled = true;
            }
          } catch (_) {}
        } else if (nextLt.uid || nextLt.cookie) {
          nextLt.enabled = true;
        }
        mcp.listenTogether = nextLt;
        A.saveState();
        closeModal();
        renderMcpCfgSubView();
        toast('一起听配置已保存');
      };
    };

    $('#mcpAddBtn').onclick = () => {
      openModal(`
        <h3>添加远程 MCP 服务器</h3>
        <div class="field"><label>服务器名称</label><input type="text" id="mcpNameInp" placeholder="例如：冲浪搜索 / 个人工具"></div>
        <div class="field"><label>MCP Server 地址 (HTTP / JSON-RPC)</label><input type="text" id="mcpUrlInp" placeholder="https://your-mcp-server.example.com/mcp"></div>
        <div class="field"><label>认证 Token / Key（选填）</label><input type="password" id="mcpKeyInp" placeholder="Bearer Token"></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button class="btn" id="mcpCancelAdd" type="button">取消</button>
          <button class="btn accent" id="mcpConfirmAdd" type="button">连接并添加</button>
        </div>
      `);
      $('#mcpCancelAdd').onclick = closeModal;
      $('#mcpConfirmAdd').onclick = async () => {
        const name = $('#mcpNameInp').value.trim() || '远程 MCP';
        const url = $('#mcpUrlInp').value.trim();
        const key = $('#mcpKeyInp').value.trim();
        if (!url) return toast('请输入服务器地址');
        const srv = { id: uid('mcps'), name, url, key, enabled: true, tools: [] };
        toast('正在探测 MCP 工具列表…');
        const res = await A.callRemoteMcpJsonRpc(srv, 'tools/list', {});
        if (res.ok && Array.isArray(res.result?.tools)) {
          srv.tools = res.result.tools;
          toast(`已连接，发现 ${srv.tools.length} 个工具`);
        } else {
          toast('已添加服务器（未检测到 JSON-RPC 工具或需 CORS 支持）');
        }
        if (!Array.isArray(mcp.servers)) mcp.servers = [];
        mcp.servers.push(srv);
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderMcpCfgSubView();
      };
    };

    $$('[data-mcpsrv]', $('#svBody')).forEach((row) => {
      row.onclick = (e) => {
        if (e.target.closest('[data-mcpdel]')) return;
        const srv = servers[Number(row.dataset.mcpsrv)];
        if (!srv) return;
        openModal(`
          <h3>${escapeHtml(srv.name || 'MCP 服务器')}</h3>
          <div class="muted" style="word-break:break-all;margin-bottom:10px;">${escapeHtml(srv.url)}</div>
          <div style="max-height:140px;overflow-y:auto;margin-bottom:10px;">
            ${Array.isArray(srv.tools) && srv.tools.length
              ? srv.tools.map((t) => `<div class="setting-row"><span><strong>${escapeHtml(t.name)}</strong><div class="sr-sub">${escapeHtml(t.description || '')}</div></span></div>`).join('')
              : '<div class="muted">暂无已探测工具，点击下方「探测 tools/list」尝试拉取</div>'}
          </div>
          <div class="btn-row" style="justify-content:flex-end;">
            <button type="button" class="btn accent" id="mcpProbeSrvBtn">探测 tools/list</button>
          </div>
        `);
        $('#mcpProbeSrvBtn').onclick = async () => {
          const r = await A.callRemoteMcpJsonRpc(srv, 'tools/list', {});
          if (r.ok && Array.isArray(r.result?.tools)) {
            srv.tools = r.result.tools;
            A.saveState();
            closeModal();
            renderMcpCfgSubView();
            toast(`已同步 ${srv.tools.length} 个工具`);
          } else {
            toast(r.error || '探测失败');
          }
        };
      };
    });

    $$('[data-mcpdel]', $('#svBody')).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        mcp.servers.splice(Number(b.dataset.mcpdel), 1);
        A.saveState();
        A.syncAllUI();
        renderMcpCfgSubView();
      };
    });
  }

  function formatStatsDuration(ms) {
    const v = Math.max(0, Number(ms) || 0);
    if (v < 1000) return `${Math.round(v)}ms`;
    return `${(v / 1000).toFixed(2)}s`;
  }

  function renderSettingsHomeSubView() {
    $('#svTitleMain').textContent = 'Settings';
    $('#svTitleSub').textContent = '账号 · 外观 · 接口 · 数据 · MCP';
    $('#svRightActions').innerHTML = '';

    const ch = A.getActiveChar();
    const u = A.getCurrentUser();
    const acc = A.accountsReg.currentAccount ? A.accountsReg.accounts[A.accountsReg.currentAccount] : null;
    const t = A.state.theme || 'blue';
    const cc = A.state.customColors || { bg: '#ffffff', ink: '#1b1b1b', pink: '#f3a6c0' };
    const names = { white: '纯白', pink: '樱粉', blue: '蓝白', custom: '自定义' };
    const gSt = A.state.apiStats || { count: 0, inTok: 0, outTok: 0, totalMs: 0, totalUsd: 0, totalRmb: 0 };
    const inVal = Number(gSt.lastInTok || 0);
    const outVal = Number(gSt.lastOutTok || 0);
    const totalRound = inVal + outVal;
    const turnDurMs = Number(gSt.lastMs || 0);
    const turnSpeed = (turnDurMs > 0 && outVal > 0) ? (outVal / (turnDurMs / 1000)).toFixed(1) : '—';
    const turnModel = gSt.lastModel || A.state.api?.model || '';
    const turnRmb = Number(gSt.lastRmb || 0);
    const turnUsd = Number(gSt.lastUsd || 0);
    const gTotalTok = (Number(gSt.inTok) || 0) + (Number(gSt.outTok) || 0);
    const gAvgSpeed = (gSt.totalMs > 0 && gSt.outTok > 0) ? (gSt.outTok / (gSt.totalMs / 1000)).toFixed(1) : '—';
    const appearanceOpen = A.state._appearanceOpen !== false;
    const computeOpen = !!A.state._computeOpen;
    let promptSections = [];
    if (computeOpen) {
      const chMsgs = ch && Array.isArray(A.state.chats?.[ch.id]) ? A.state.chats[ch.id] : [];
      const activeChatTail = chMsgs.filter((m) => m && !m.hiddenFromUser && !m.recalled && m.type !== 'system_inner');
      const recentChatCtx = activeChatTail.slice(-6).map((m) => m.content || '').join('\n');
      const secBuilt = ch && typeof A.buildCharPromptSections === 'function'
        ? A.buildCharPromptSections(ch, '', recentChatCtx, ch.id, { forDisplay: true })
        : null;
      const fallbackHist = activeChatTail.length > 1
        ? activeChatTail.slice(-11, -1).map((m) => `${m.role === 'assistant' ? (ch?.name || '角色') : (u?.name || '我')}：${m.content || ''}`).join('\n')
        : '';
      const fallbackTurnIn = activeChatTail.length
        ? `${activeChatTail[activeChatTail.length - 1].role === 'assistant' ? (ch?.name || '角色') : (u?.name || '我')}：${activeChatTail[activeChatTail.length - 1].content || ''}`
        : '';
      const rawHist = (gSt.lastHistoryText !== undefined ? gSt.lastHistoryText : fallbackHist);
      const histBody = [secBuilt?.summaryText, rawHist].filter(Boolean).join('\n\n') || '空';
      const turnInBody = (gSt.lastTurnInput !== undefined ? gSt.lastTurnInput : fallbackTurnIn) || '空';
      const turnOutBody = gSt.lastTurnOutput || '';
      const turnCombinedBody = turnOutBody ? `输入：\n${turnInBody}\n\n输出：\n${turnOutBody}` : turnInBody;
      promptSections = [
        ...(secBuilt ? secBuilt.visibleBlocks : [
          { title: '系统提示词', body: A.state.systemPrompt || '空' },
          { title: 'CoT', body: A.state.cotEnabled ? (A.state.cotPrompt || '空') : '空' },
          { title: '世界书', body: '空' },
          { title: '人设', body: '空' }
        ]),
        { title: '历史消息', body: histBody },
        { title: '本轮信息', body: turnCombinedBody }
      ];
    }

    $('#svBody').innerHTML = `
      <article class="widget settings-card" id="infraAccountCard">
        <div class="sv-sec-head">
          <div>
            <span style="font-size:13.5px;font-weight:700;">账号与存档</span>
            <span class="sv-sec-sub" style="margin-left:6px;">${acc ? `@${escapeHtml(acc.username)}` : '本地访客'}</span>
          </div>
          <span class="sc-title">ACCOUNT</span>
        </div>
        <div class="setting-row" style="padding:4px 0;">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
            <div class="ms-avatar-box" style="width:40px;height:40px;flex:none;">
              <div class="ms-av-in">${A.avatarHtml(u)}</div>
            </div>
            <div style="min-width:0;">
              <div class="sr-label">${escapeHtml(acc ? (acc.nickname || acc.username) : '本地访客')}</div>
              <div class="sr-sub">${acc ? `已独立存档 · ${(A.state.chars || []).length} 角色` : '每个账号独立保存全部数据'}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex:none;">
            <button type="button" class="mini-btn accent" id="accSaveSnapshotBtn">保存存档</button>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" id="accSwitchBtn" style="flex:1;">切换 / 登录账号</button>
          ${acc ? `<button type="button" class="btn" id="accChangePwdBtn">修改密码</button>` : ''}
          ${acc ? `<button type="button" class="btn danger" id="accLogoutBtn">退出登录</button>` : ''}
        </div>
      </article>

      <article class="widget settings-card" id="infraAppearanceCard">
        <div class="sv-sec-head" id="infraAppearanceToggle" style="cursor:pointer;">
          <div>
            <span style="font-size:13.5px;font-weight:700;">外观</span>
            <span class="sv-sec-sub" style="margin-left:6px;">${names[t] || '蓝白'} · ${A.state.glass ? '液态玻璃' : '极简'}</span>
          </div>
          <span class="sc-title">THEME</span>
        </div>
        <div id="infraAppearanceBody" ${appearanceOpen ? '' : 'hidden'} style="display:flex;flex-direction:column;gap:10px;">
          <div class="setting-row-inline">
            <span class="sri-label">配色</span>
            <div class="theme-dots" id="themeDotsWrap">
              <button type="button" class="theme-dot ${t === 'white' ? 'active' : ''}" data-t="white" aria-label="纯白"></button>
              <button type="button" class="theme-dot ${t === 'pink' ? 'active' : ''}" data-t="pink" aria-label="樱粉"></button>
              <button type="button" class="theme-dot ${t === 'blue' ? 'active' : ''}" data-t="blue" aria-label="蓝白"></button>
              <button type="button" class="theme-dot ${t === 'custom' ? 'active' : ''}" data-t="custom" aria-label="自定义配色"></button>
            </div>
          </div>
          <div class="custom-color-grid" id="customColorGrid" ${t === 'custom' ? '' : 'hidden'}>
            <label class="cc-item"><span>背景底色</span><input type="color" id="ccBg" value="${escapeAttr(cc.bg || '#ffffff')}"></label>
            <label class="cc-item"><span>主文字色</span><input type="color" id="ccInk" value="${escapeAttr(cc.ink || '#1b1b1b')}"></label>
            <label class="cc-item"><span>点缀色</span><input type="color" id="ccPink" value="${escapeAttr(cc.pink || '#f3a6c0')}"></label>
          </div>
          <div class="setting-row-inline">
            <span class="sri-label">背景遮罩</span>
            <input type="range" id="bgVeilRange" min="0.1" max="0.95" step="0.05" value="${A.state.bgVeil ?? 0.68}" />
          </div>
          <label class="setting-row-inline" style="cursor:pointer;">
            <div>
              <div class="sri-label" style="font-weight:700;">液态玻璃</div>
              <div class="sri-sub">开启通透毛玻璃高光与折射质感</div>
            </div>
            <input type="checkbox" id="glassSwitch" class="ovo-switch-inp" ${A.state.glass ? 'checked' : ''} />
            <span class="ovo-switch-track" aria-hidden="true"></span>
          </label>
          <label class="setting-row-inline" style="cursor:pointer;">
            <div>
              <div class="sri-label" style="font-weight:700;">像素风等待动画</div>
              <div class="sri-sub">非聊天生成等待时播放像素动效（吐字即散）</div>
            </div>
            <input type="checkbox" id="pxAnimSwitchBtn" class="ovo-switch-inp" ${A.state.pxAnimEnabled !== false ? 'checked' : ''} />
            <span class="ovo-switch-track" aria-hidden="true"></span>
          </label>
          <button class="appearance-expand-btn" id="openAppearanceExtBtn" type="button">
            <span>背景 · 字体 · 音效 · 封面</span>
          </button>
        </div>
      </article>

      <article class="widget settings-card" style="gap:0;padding:6px 14px;">
        <button class="setting-link" id="openApiCfgBtn" type="button" style="padding:10px 0;">
          <span><strong>接口</strong> <span class="sv-sec-sub" style="margin-left:6px;">${(A.state.api?.url && A.state.api?.key) ? escapeHtml(A.state.api.model || '已配置') : '未配置'}</span></span>
          <span class="sl-val">API</span>
        </button>
        <button class="setting-link" id="openDataSlotBtn" type="button" style="padding:10px 0;">
          <span><strong>数据</strong> <span class="sv-sec-sub" style="margin-left:6px;">${(A.state.chars || []).length} 角色 · 本地存档</span></span>
          <span class="sl-val">DATA</span>
        </button>
        <button class="setting-link" id="openPluginsCfgBtn" type="button" style="padding:10px 0;">
          <span><strong>扩展插件中心</strong> <span class="sv-sec-sub" id="infraPluginSummary" style="margin-left:6px;">${(A.state.plugins || []).filter((p) => p && p.enabled).length} / ${(A.state.plugins || []).length} 已启用</span></span>
          <span class="sl-val">PLUGIN</span>
        </button>
        <button class="setting-link" id="openMcpCfgBtn" type="button" style="padding:10px 0;">
          <span><strong>MCP 工具服务</strong> <span class="sv-sec-sub" id="infraMcpSummary" style="margin-left:6px;">${A.state.mcp?.enabled ? `${(A.state.mcp.sources || []).filter((s) => s.enabled && !s.unavailable).length} 冲浪源 · ${(A.state.mcp.servers || []).length} 服务器` : '已关闭'}</span></span>
          <span class="sl-val">MCP</span>
        </button>
      </article>

      <article class="widget settings-card" id="msPromptStatsPanel" style="gap:0;">
        <div class="sv-sec-head" id="infraComputeToggle" style="cursor:pointer;${computeOpen ? 'padding-bottom:10px;border-bottom:1px dashed var(--line);margin-bottom:10px;' : ''}">
          <div>
            <span style="font-size:13.5px;font-weight:700;">日志算力统计</span>
            <span class="sv-sec-sub" id="msPromptTotalSummary" style="margin-left:6px;">总算力 ${gTotalTok} tok · ${gSt.count || 0}次</span>
          </div>
          <span class="sc-title">COMPUTE</span>
        </div>
        <div ${computeOpen ? '' : 'hidden'} style="font-size:11.5px;line-height:1.75;color:var(--ink-2);">
          <div class="ms-compute-round" id="msComputeRoundBtn" style="padding:8px 10px;border-radius:9px;background:var(--card-2);border:1px solid var(--line);cursor:pointer;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:11.5px;">
              <span>最近一轮${ch ? ` (${escapeHtml(ch.name)})` : ''} 输入 <strong>${inVal}</strong> · 输出 <strong>${outVal}</strong></span>
              <span>合计 <strong>${totalRound}</strong> tok</span>
            </div>
            <div class="muted" style="font-size:10.5px;margin-top:4px;display:flex;flex-wrap:wrap;gap:6px 10px;">
              <span>耗时 <strong>${turnDurMs ? formatStatsDuration(turnDurMs) : '—'}</strong></span>
              <span>速度 <strong>${turnSpeed} tok/s</strong></span>
              <span>估费 <strong>¥${turnRmb.toFixed(4)}</strong> ($${turnUsd.toFixed(5)})</span>
            </div>
            <div class="muted" style="font-size:10px;margin-top:3px;">${gSt.lastTime ? `${escapeHtml(gSt.lastTime)} · ` : ''}${turnModel ? escapeHtml(turnModel) + ' · ' : ''}点击展开完整提示词</div>
            <div class="ms-round-prompt" style="display:none;margin-top:8px;padding-top:8px;border-top:1px dashed var(--line);font-family:ui-monospace,monospace;font-size:10.5px;line-height:1.55;max-height:260px;overflow-y:auto;color:var(--ink-2);">
              ${promptSections.map((sec, idx) => `
                <div style="${idx > 0 ? 'margin-top:10px;padding-top:10px;border-top:1px dashed var(--line);' : ''}">
                  <div style="font-weight:700;color:var(--ink);margin-bottom:4px;">${escapeHtml(sec.title)}</div>
                  <div style="white-space:pre-wrap;word-break:break-word;">${escapeHtml(sec.body)}</div>
                </div>
              `).join('')}
            </div>
          </div>
          <div style="margin-top:8px;padding:8px 10px;border-radius:9px;background:var(--card-2);border:1px solid var(--line);font-size:11px;line-height:1.7;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-weight:700;color:var(--ink);margin-bottom:2px;">
              <span>全站合计</span>
              <span>${gSt.count || 0} 次请求</span>
            </div>
            <div class="muted" style="display:flex;flex-wrap:wrap;gap:4px 10px;">
              <span>总耗时 <strong>${gSt.totalMs ? formatStatsDuration(gSt.totalMs) : '—'}</strong></span>
              <span>均速 <strong>${gAvgSpeed} tok/s</strong></span>
              <span>累计 Tokens <strong>${gTotalTok}</strong></span>
              <span>累计估费 <strong>¥${(Number(gSt.totalRmb) || 0).toFixed(4)}</strong> ($${(Number(gSt.totalUsd) || 0).toFixed(5)})</span>
            </div>
          </div>
        </div>
      </article>

      <article class="widget settings-card" id="infraPrivacyPanel">
        <div class="setting-row" style="padding:2px 0;">
          <div>
            <div class="sr-label">iOS 系统通知</div>
            <div class="sr-sub">后台或切屏时推送系统横幅提醒</div>
          </div>
          <button type="button" class="switch ${A.state.iosNotifyEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'on' : ''}" id="settingsIosNotifySwitch"></button>
        </div>
        <div class="setting-row" style="padding:2px 0;">
          <div>
            <div class="sr-label">手机号隐藏设置</div>
            <div class="sr-sub">隐藏 11 位手机号中间 4 位</div>
          </div>
          <button type="button" class="switch ${A.state.maskPhoneDigits ? 'on' : ''}" id="settingsMaskPhoneSwitch"></button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn danger" id="settingsResetAllBtn" style="width:100%;">重置全部数据</button>
        </div>
      </article>
    `;

    $('#accSaveSnapshotBtn').onclick = () => { A.saveState(true); toast('当前账号数据已保存'); };
    $('#accSwitchBtn').onclick = () => {
      const hasAccounts = Object.keys(A.accountsReg.accounts || {}).length > 0;
      A.openAuthOverlay(hasAccounts ? 'lock' : 'login');
    };
    if ($('#accChangePwdBtn')) {
      $('#accChangePwdBtn').onclick = () => {
        if (!acc) return;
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
        A.openAuthOverlay();
      };
    }
    if ($('#infraAppearanceToggle')) {
      $('#infraAppearanceToggle').onclick = () => {
        A.state._appearanceOpen = !(A.state._appearanceOpen !== false);
        renderSettingsHomeSubView();
      };
    }
    if ($('#infraComputeToggle')) {
      $('#infraComputeToggle').onclick = () => {
        A.state._computeOpen = !A.state._computeOpen;
        renderSettingsHomeSubView();
      };
    }
    $$('#themeDotsWrap .theme-dot', $('#svBody')).forEach((d) => {
      d.onclick = () => { A.state.theme = d.dataset.t; A.saveState(); A.applyAppearance(); renderSettingsHomeSubView(); };
    });
    const bindCC = (id, key) => {
      const el = $(id, $('#svBody'));
      if (!el) return;
      el.oninput = (e) => {
        if (!A.state.customColors) A.state.customColors = { bg: '#ffffff', ink: '#1b1b1b', pink: '#f3a6c0' };
        A.state.customColors[key] = e.target.value;
        A.state.theme = 'custom';
        A.applyAppearance();
      };
      el.onchange = () => A.saveState();
    };
    bindCC('#ccBg', 'bg');
    bindCC('#ccInk', 'ink');
    bindCC('#ccPink', 'pink');
    $('#bgVeilRange').oninput = (e) => { A.state.bgVeil = parseFloat(e.target.value); A.applyAppearance(); };
    $('#bgVeilRange').onchange = () => A.saveState();
    $('#glassSwitch').onchange = (e) => { A.state.glass = e.target.checked; A.saveState(); A.applyAppearance(); renderSettingsHomeSubView(); };
    $('#openAppearanceExtBtn').onclick = () => A.openSubView('appearance_ext');
    $('#openApiCfgBtn').onclick = () => A.openSubView('api_cfg');
    $('#openDataSlotBtn').onclick = () => A.openSubView('data_slot');
    $('#openMcpCfgBtn').onclick = () => A.openSubView('mcp_cfg');
    if ($('#openPluginsCfgBtn')) $('#openPluginsCfgBtn').onclick = () => A.openSubView('plugins_cfg');
    if ($('#msComputeRoundBtn')) {
      $('#msComputeRoundBtn').onclick = () => {
        const p = $('#msComputeRoundBtn .ms-round-prompt');
        if (p) p.style.display = p.style.display === 'none' ? 'block' : 'none';
      };
    }
    if ($('#settingsIosNotifySwitch')) {
      $('#settingsIosNotifySwitch').onclick = async () => {
        if (typeof Notification === 'undefined') {
          return toast('当前环境不支持系统通知，请先添加到主屏幕后使用');
        }
        if (A.state.iosNotifyEnabled && Notification.permission === 'granted') {
          A.state.iosNotifyEnabled = false;
          A.saveState();
          renderSettingsHomeSubView();
          return toast('已关闭 iOS 系统通知');
        }
        let perm = Notification.permission;
        if (perm === 'default') {
          try { perm = await Notification.requestPermission(); } catch (_) { perm = 'denied'; }
        }
        if (perm !== 'granted') {
          A.state.iosNotifyEnabled = false;
          A.saveState();
          renderSettingsHomeSubView();
          return toast('通知权限未开启，请在系统设置中允许通知');
        }
        A.state.iosNotifyEnabled = true;
        A.saveState();
        renderSettingsHomeSubView();
        toast('iOS 系统通知已开启');
      };
    }
    $('#settingsMaskPhoneSwitch').onclick = () => { A.state.maskPhoneDigits = !A.state.maskPhoneDigits; A.saveState(); renderSettingsHomeSubView(); };
    $('#pxAnimSwitchBtn').onchange = (e) => { A.state.pxAnimEnabled = !!e.target.checked; A.saveState(); };
    $('#settingsResetAllBtn').onclick = async () => {
      const ch = A.getActiveChar();
      if (!ch) return toast('当前没有活跃角色');
      if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API 接口');
      const btn = $('#settingsResetAllBtn');
      const ctrl = A.toggleAiTask('reset_notice');
      if (!ctrl) {
        if (btn) btn.textContent = '重置全部数据';
        return;
      }
      if (btn) btn.textContent = `${ch.name} 正在看着你…（再点取消）`;
      toast(`正在通知 ${ch.name}…`);
      try {
        const res = await A.triggerResetNoticeToChar(ch, { signal: ctrl.signal });
        if (res?.aborted) return;
        if (res?.ok) {
          toast(`${ch.name} 发来消息：${(res.firstLine || '').slice(0, 22)}`);
        } else {
          toast(res?.error || '未收到回应');
        }
      } finally {
        A.clearAiTask('reset_notice', ctrl);
        if (btn) btn.textContent = '重置全部数据';
      }
    };
  }

  let diFocusedKey = '';

  function renderDesktopIconsSubView() {
    $('#svTitleMain').textContent = '桌面美化';
    $('#svTitleSub').textContent = 'APP ICONS';
    $('#svRightActions').innerHTML = '<button type="button" class="bare-icon-act" id="diOpenCssBtn" title="全局 CSS" aria-label="全局 CSS"><svg viewBox="0 0 24 24"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg></button>';

    const items = typeof A.getAppIconItems === 'function' ? A.getAppIconItems() : [];
    const customMap = A.state.customAppIcons || {};
    if (!items.some((x) => x.key === diFocusedKey)) {
      diFocusedKey = items[0]?.key || '';
    }
    const locOf = (it) => {
      if (it.tile.classList.contains('dock-sq-btn')) return 'DOCK · 底栏';
      const p = it.tile.closest('.home-page')?.dataset?.page;
      if (p === '0') return 'PAGE 1 · 首页';
      if (p === '1') return 'PAGE 2 · 拍立得';
      if (p === '2') return 'PAGE 3 · 空间';
      return 'DESKTOP';
    };

    const customCount = items.filter((it) => !!customMap[it.key]).length;
    const curRadius = Number.isFinite(Number(A.state.iconRadius)) ? Number(A.state.iconRadius) : 16;
    const curSize = Number.isFinite(Number(A.state.iconSize)) ? Math.min(68, Math.max(46, Number(A.state.iconSize))) : 58;
    const surfaceSlots = typeof A.getWidgetBgItems === 'function' ? A.getWidgetBgItems() : [];
    const shapePresets = [
      { val: 0, label: '方角', r: '0px' },
      { val: 16, label: '标准', r: '5px' },
      { val: 99, label: '圆润', r: '99px' }
    ];

    const svBody = $('#svBody');
    svBody.classList.add('chat-mode');
    svBody.innerHTML = `
      <div class="di-wheel-page">
        <div class="di-deco-top">
          <div class="di-deco-kicker-row">
            <span>ICON ATELIER · NO.01</span>
            <span>CUSTOM ${customCount} / ${items.length}</span>
          </div>
          <div class="di-deco-rule"></div>
          <div class="di-deco-quote-row">
            <div class="di-deco-quote">
              指先から整える、小さなアイコンたち。
              <small>DESKTOP &amp; DOCK VISUAL PACK</small>
            </div>
            <div class="di-deco-marks" aria-hidden="true"><i></i><i></i><i></i></div>
          </div>
        </div>
        <div class="di-shape-card">
          <div class="di-shape-pills">
            ${shapePresets.map((sp) => `
              <button type="button" class="di-shape-btn ${curRadius === sp.val ? 'active' : ''}" data-iconshape="${sp.val}">
                <i style="border-radius:${sp.r};"></i>
                <span>${sp.label}</span>
              </button>
            `).join('')}
          </div>
          <div class="di-size-ctrl">
            <input type="range" id="diIconSizeRange" min="46" max="68" step="1" value="${curSize}" aria-label="调整应用图标大小">
            <span class="di-size-val" id="diIconSizeVal">${curSize}</span>
          </div>
        </div>
        <div class="di-wheel-center-wrap">
          <div class="di-wheel-meta">
            <div class="di-wheel-loc" id="diWheelLoc">PAGE 1</div>
            <div class="di-wheel-title" id="diWheelTitle">应用图标</div>
          </div>
          <div class="di-wheel-stage">
            <div class="di-wheel-track" id="diWheelTrack">
              ${items.map((it) => {
                const customUrl = customMap[it.key] || '';
                return `
                  <div class="di-wheel-item" data-iconkey="${escapeAttr(it.key)}">
                    <div class="di-wheel-box ${customUrl ? 'is-custom' : ''} ${!customUrl && it.isDark ? 'icon-dark' : ''}" ${!customUrl && it.isDark ? 'style="background:var(--bg-pill);color:var(--ink-on-dark);"' : ''}>
                      ${customUrl ? `<img src="${escapeAttr(customUrl)}" alt="">` : it.defaultHtml}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
          <div class="di-wheel-actions">
            <div class="di-wheel-index" id="diWheelIndex">01 / ${String(items.length).padStart(2, '0')}</div>
            <div class="di-wheel-btns">
              <button type="button" class="btn accent" id="diUploadFocusBtn">上传替换图标</button>
              <button type="button" class="btn" id="diResetFocusBtn" hidden>恢复默认</button>
            </div>
          </div>
        </div>
        <div class="di-surfaces-card">
          <div class="di-surfaces-hd">
            <span>WIDGET BACKGROUNDS · 小组件背景图</span>
            <span>${surfaceSlots.filter((s) => s.url).length} / ${surfaceSlots.length}</span>
          </div>
          <div class="di-surfaces-grid">
            ${surfaceSlots.map((s) => `
              <div class="di-surface-tile" data-picksurface="${s.key}">
                <div class="di-surface-thumb ${s.url ? 'has-img' : ''}">
                  ${s.url ? `<img src="${escapeAttr(s.url)}" alt="">` : '+'}
                </div>
                <div class="di-surface-lbl">${escapeHtml(s.label)}</div>
                <div class="di-surface-acts">
                  <span>${s.url ? '更换' : '上传'}</span>
                  ${s.url ? `<button type="button" class="di-surface-clear" data-clrsurface="${s.key}">清除</button>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="di-deco-bottom">
          <div class="di-deco-dots" id="diDecoDots">
            ${items.map((_, idx) => `<span class="${idx === 0 ? 'on' : ''}"></span>`).join('')}
          </div>
          <div class="di-deco-rule"></div>
          <div class="di-deco-foot-line">
            <span>左右滑动切换图标 · 点选背景图即刻替换</span>
            <span>PNG / JPG</span>
          </div>
        </div>
        <input type="file" id="diIconFileInp" accept="image/*" hidden>
        <input type="file" id="diSurfaceFileInp" accept="image/*" hidden>
      </div>
    `;

    $('#diOpenCssBtn').onclick = () => A.openSubView('desktop_css');
    const track = $('#diWheelTrack');
    const wheelItems = $$('.di-wheel-item', track);
    let itemCenters = [];
    const measureItems = () => {
      itemCenters = wheelItems.map((el) => el.offsetLeft + el.offsetWidth / 2);
    };
    const syncFocusedInfo = (key) => {
      diFocusedKey = key;
      const idx = items.findIndex((x) => x.key === key);
      const it = items[idx];
      if (!it) return;
      if ($('#diWheelLoc')) $('#diWheelLoc').textContent = locOf(it);
      if ($('#diWheelTitle')) $('#diWheelTitle').textContent = it.label;
      if ($('#diWheelIndex')) $('#diWheelIndex').textContent = `${String(idx + 1).padStart(2, '0')} / ${String(items.length).padStart(2, '0')}`;
      if ($('#diResetFocusBtn')) $('#diResetFocusBtn').hidden = !customMap[key];
      $$('#diDecoDots span').forEach((sp, i) => sp.classList.toggle('on', i === idx));
    };
    const updateWheelFocus = () => {
      if (!itemCenters.length) measureItems();
      const cx = track.scrollLeft + track.clientWidth / 2;
      let bestEl = null;
      let bestDist = Infinity;
      for (let i = 0; i < wheelItems.length; i++) {
        const el = wheelItems[i];
        const d = Math.abs(itemCenters[i] - cx);
        if (d < bestDist) { bestDist = d; bestEl = el; }
        const norm = Math.min(1, d / 115);
        const scale = 1.22 - norm * 0.48;
        const opacity = Math.max(0.22, 1 - Math.pow(norm, 1.25) * 0.78);
        el.style.transform = `translate3d(0,0,0) scale(${scale.toFixed(3)})`;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(Math.round(50 - norm * 40));
        el.classList.remove('is-center');
      }
      if (bestEl) {
        bestEl.classList.add('is-center');
        syncFocusedInfo(bestEl.dataset.iconkey);
      }
      return bestEl;
    };

    const fileInp = $('#diIconFileInp');
    const openUploadForFocused = () => {
      if (!diFocusedKey) return;
      fileInp.value = '';
      fileInp.click();
    };
    $('#diUploadFocusBtn').onclick = openUploadForFocused;
    $('#diResetFocusBtn').onclick = () => {
      if (!diFocusedKey) return;
      if (A.state.customAppIcons) delete A.state.customAppIcons[diFocusedKey];
      A.saveState();
      if (typeof A.applyCustomAppIcons === 'function') A.applyCustomAppIcons();
      renderDesktopIconsSubView();
      toast('已恢复默认图标');
    };
    fileInp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f || !diFocusedKey) return;
      const dataUrl = await A.readAndCompressImage(f, 320, 0.88, true);
      if (!dataUrl) return toast('图片读取失败');
      if (!A.state.customAppIcons || typeof A.state.customAppIcons !== 'object') A.state.customAppIcons = {};
      A.state.customAppIcons[diFocusedKey] = dataUrl;
      A.saveState();
      if (typeof A.applyCustomAppIcons === 'function') A.applyCustomAppIcons();
      renderDesktopIconsSubView();
      toast('图标已更换');
    };

    const sizeRange = $('#diIconSizeRange');
    if (sizeRange) {
      sizeRange.oninput = (e) => {
        const val = Math.min(68, Math.max(46, Number(e.target.value) || 58));
        A.state.iconSize = val;
        if ($('#diIconSizeVal')) $('#diIconSizeVal').textContent = String(val);
        A.applyAppearance();
      };
      sizeRange.onchange = () => {
        A.saveState();
      };
    }

    $$('[data-iconshape]', svBody).forEach((btn) => {
      btn.onclick = () => {
        const rv = Number(btn.dataset.iconshape);
        A.state.iconRadius = Number.isFinite(rv) ? rv : 16;
        A.saveState();
        A.applyAppearance();
        renderDesktopIconsSubView();
        toast(`图标圆角已设为「${btn.textContent.trim()}」`);
      };
    });

    let pendingSurfaceKey = '';
    const surfInp = $('#diSurfaceFileInp');
    $$('[data-picksurface]', svBody).forEach((el) => {
      el.onclick = () => {
        pendingSurfaceKey = el.dataset.picksurface;
        surfInp.value = '';
        surfInp.click();
      };
    });
    surfInp.onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f || !pendingSurfaceKey) return;
      const imgUrl = await A.readAndCompressImage(f, 960, 0.84);
      if (!imgUrl) return toast('图片读取失败');
      if (!A.state.customWidgetBgs || typeof A.state.customWidgetBgs !== 'object') A.state.customWidgetBgs = {};
      A.state.customWidgetBgs[pendingSurfaceKey] = imgUrl;
      A.saveState();
      if (typeof A.applyCustomWidgetBgs === 'function') A.applyCustomWidgetBgs();
      renderDesktopIconsSubView();
      toast('小组件背景图已更新');
    };
    $$('[data-clrsurface]', svBody).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const k = btn.dataset.clrsurface;
        if (A.state.customWidgetBgs) delete A.state.customWidgetBgs[k];
        A.saveState();
        if (typeof A.applyCustomWidgetBgs === 'function') A.applyCustomWidgetBgs();
        renderDesktopIconsSubView();
        toast('已清除小组件背景图');
      };
    });

    let scrollTimer = null;
    track.onscroll = () => {
      requestAnimationFrame(updateWheelFocus);
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        const centered = updateWheelFocus();
        if (centered) {
          const targetLeft = centered.offsetLeft - (track.clientWidth - centered.offsetWidth) / 2;
          if (Math.abs(track.scrollLeft - targetLeft) > 2) {
            track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
          }
        }
      }, 90);
    };
    wheelItems.forEach((el) => {
      el.onclick = () => {
        if (el.classList.contains('is-center')) {
          openUploadForFocused();
        } else {
          const targetLeft = el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2;
          track.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
        }
      };
    });
    const snapToItem = (el, smooth = false) => {
      if (!el) return;
      const idx = wheelItems.indexOf(el);
      if (idx < 0) return;
      const targetLeft = idx * el.offsetWidth;
      track.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    };
    const centerInit = () => {
      measureItems();
      const targetEl = wheelItems.find((x) => x.dataset.iconkey === diFocusedKey) || wheelItems[0];
      if (targetEl) snapToItem(targetEl, false);
      updateWheelFocus();
    };
    centerInit();
    requestAnimationFrame(centerInit);
  }

  function renderDesktopCssSubView() {
    $('#svTitleMain').textContent = '全局 CSS 自定义';
    $('#svTitleSub').textContent = 'CUSTOM CSS';
    $('#svRightActions').innerHTML = '';
    const svBody = $('#svBody');
    svBody.classList.remove('chat-mode');
    if (!Array.isArray(A.state.cssPresets)) A.state.cssPresets = [];
    const presets = A.state.cssPresets;
    const curCss = A.state.customCss || '';
    const applyCss = (val) => {
      A.state.customCss = val;
      A.saveState();
      A.applyAppearance();
    };
    svBody.innerHTML = `
      <div class="dcss-shell">
        <section class="dcss-editor-card">
          <div class="dcss-editor-head">
            <div class="dcss-editor-title">
              <span>style.css</span>
              <small>实时覆盖全局样式</small>
            </div>
            <button type="button" class="dcss-clear-link" id="diCssClearBtn">清空</button>
          </div>
          <textarea id="diCustomCssInp" class="dcss-textarea" spellcheck="false" placeholder="/* 在此输入自定义 CSS&#10;.widget { border-radius: 14px; } */">${escapeHtml(curCss)}</textarea>
          <div class="dcss-save-bar">
            <input type="text" id="diCssSchemeNameInp" class="dcss-name-inp" maxlength="20" placeholder="输入方案名称，点击右侧存入">
            <button type="button" class="dcss-bar-btn" id="diCssSaveSchemeBtn">存为方案</button>
            <button type="button" class="dcss-bar-btn primary" id="diCssApplyBtn">应用</button>
          </div>
        </section>

        <section class="dcss-library-card">
          <div class="dcss-lib-head">
            <strong>方案库</strong>
            <span>${presets.length}</span>
          </div>
          <div class="dcss-lib-list">
            ${presets.length ? presets.map((p, i) => {
              const isActive = (p.css || '') === curCss && curCss !== '';
              const lines = (p.css || '').trim() ? (p.css || '').trim().split(/\r?\n/).length : 0;
              return `
                <div class="dcss-row ${isActive ? 'is-active' : ''}" data-preset-idx="${i}">
                  <div class="dcss-row-no">${String(i + 1).padStart(2, '0')}</div>
                  <div class="dcss-row-main">
                    <div class="dcss-row-name">${escapeHtml(p.name)}${isActive ? '<em>当前</em>' : ''}</div>
                    <div class="dcss-row-meta">${lines} 行 · ${escapeHtml((p.css || '').replace(/\s+/g, ' ').trim().slice(0, 28) || '空样式')}</div>
                  </div>
                  <div class="dcss-row-acts">
                    <button type="button" class="dcss-row-btn" data-preset-upd="${i}">覆盖</button>
                    <button type="button" class="dcss-row-btn danger" data-preset-del="${i}">删除</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="dcss-empty">暂无已存方案，在上方输入名称后点「存为方案」即可保存</div>'}
          </div>
        </section>
      </div>
    `;

    $('#diCssApplyBtn').onclick = () => {
      applyCss($('#diCustomCssInp').value);
      renderDesktopCssSubView();
      toast('样式已应用');
    };
    $('#diCssClearBtn').onclick = () => {
      $('#diCustomCssInp').value = '';
      applyCss('');
      renderDesktopCssSubView();
      toast('已清空自定义 CSS');
    };
    $('#diCssSaveSchemeBtn').onclick = () => {
      const name = $('#diCssSchemeNameInp').value.trim();
      const cssVal = $('#diCustomCssInp').value;
      if (!name) {
        $('#diCssSchemeNameInp').focus();
        return toast('请先输入方案名称');
      }
      if (!cssVal.trim()) return toast('样式内容为空');
      A.state.cssPresets.unshift({ id: uid('cssp'), name, css: cssVal });
      applyCss(cssVal);
      renderDesktopCssSubView();
      toast(`已保存方案「${name}」`);
    };
    $$('[data-preset-idx]', svBody).forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('[data-preset-del]') || e.target.closest('[data-preset-upd]')) return;
        const p = presets[Number(el.dataset.presetIdx)];
        if (!p) return;
        $('#diCustomCssInp').value = p.css || '';
        applyCss(p.css || '');
        renderDesktopCssSubView();
        toast(`已应用方案「${p.name}」`);
      };
    });
    $$('[data-preset-upd]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(b.dataset.presetUpd);
        const p = presets[idx];
        if (!p) return;
        const cssVal = $('#diCustomCssInp').value;
        p.css = cssVal;
        applyCss(cssVal);
        renderDesktopCssSubView();
        toast(`已覆盖更新「${p.name}」`);
      };
    });
    $$('[data-preset-del]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(b.dataset.presetDel);
        A.state.cssPresets.splice(idx, 1);
        A.saveState();
        renderDesktopCssSubView();
        toast('已删除方案');
      };
    });
  }

  function renderPluginsCfgSubView() {
    $('#svTitleMain').textContent = '扩展插件中心';
    $('#svTitleSub').textContent = 'PLUGINS & EXTENSIONS';
    $('#svRightActions').innerHTML = '';
    if (!Array.isArray(A.state.plugins)) A.state.plugins = [];
    const list = A.state.plugins;

    const svBody = $('#svBody');
    svBody.classList.remove('chat-mode');
    svBody.innerHTML = `
      <div class="mcp-page-wrap">
        <div class="mcp-hero-row">
          <h1 class="mcp-hero-title">Plugins</h1>
          <div style="display:flex;gap:6px;">
            <button type="button" class="mini-btn" id="plgImportFileBtn">导入文件</button>
            <button type="button" class="mini-btn accent" id="plgNewBtn">+ 新建插件</button>
          </div>
        </div>
        <input type="file" id="plgFileInp" accept=".js,.json,text/javascript,application/json" hidden>

        <div class="mcp-sec-head">
          <span>INSTALLED · 已安装插件 (${list.length})</span>
          <span>LOCAL SANDBOX</span>
        </div>

        <div class="panel" style="padding:8px 12px;">
          ${list.length ? list.map((p, idx) => `
            <div class="setting-row" style="padding:9px 0;">
              <div style="flex:1;min-width:0;padding-right:8px;">
                <div class="sr-label">${escapeHtml(p.name || '未命名插件')} <span class="mcp-src-badge">${escapeHtml(p.version || '1.0')}</span></div>
                <div class="sr-sub">${escapeHtml(p.desc || '本地扩展脚本')}${Array.isArray(p.tools) && p.tools.length ? ` · ${p.tools.length} 工具` : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex:none;">
                <button type="button" class="mini-btn" data-plgedit="${idx}">编辑</button>
                <button type="button" class="switch ${p.enabled ? 'on' : ''}" data-plgtog="${idx}"></button>
                <button type="button" class="bare-del-btn" data-plgdel="${idx}" title="卸载">${ICONS.trash}</button>
              </div>
            </div>
          `).join('') : '<div class="empty" style="padding:18px 8px;">暂无已安装插件，点击右上角「+ 新建插件」或「导入文件」添加。</div>'}
        </div>

        <div class="panel">
          <div class="panel-title"><h3>插件开发约定</h3><span class="hint">API</span></div>
          <div class="muted" style="line-height:1.65;">
            插件脚本接收 <code>ctx</code>（含 <code>APP</code> / <code>registerSubView</code> / <code>openSubView</code> / <code>getState</code> / <code>saveState</code> / <code>toast</code> / <code>kvGet</code> / <code>kvSet</code>）。<br>
            返回 <code>{ tools: [{ name, desc }], promptHint, onToolCall(name, args), onReply(text, ch), onCleanup() }</code> 即可给角色挂载工具或改写回复。
          </div>
        </div>
      </div>
    `;

    const openPluginEditor = (editIdx = -1) => {
      const existing = editIdx >= 0 ? list[editIdx] : null;
      const sampleCode = `// 示例：给角色挂载一个骰子工具\nreturn {\n  tools: [{ name: "roll_dice", desc: "掷骰子，参数 {sides:6}" }],\n  promptHint: "",\n  onToolCall(name, args) {\n    if (name === "roll_dice") {\n      const sides = Math.max(2, Number(args?.sides) || 6);\n      return "掷出了 " + (Math.floor(Math.random() * sides) + 1) + " 点 (1~" + sides + ")";\n    }\n  }\n};`;
      openModal(`
        <h3>${existing ? '编辑插件' : '新建本地插件'}</h3>
        <div class="field"><label>插件名称</label><input id="plgNameInp" value="${escapeAttr(existing?.name || '')}" placeholder="例如：桌面骰子工具"></div>
        <div class="field"><label>简介说明</label><input id="plgDescInp" value="${escapeAttr(existing?.desc || '')}" placeholder="一句话描述插件用途"></div>
        <div class="field"><label>JS 脚本代码</label><textarea id="plgCodeInp" rows="8" style="font-family:ui-monospace,monospace;font-size:11px;">${escapeHtml(existing?.code || sampleCode)}</textarea></div>
        <div class="btn-row" style="justify-content:flex-end;">
          <button type="button" class="btn" id="plgCancelBtn">取消</button>
          <button type="button" class="btn accent" id="plgSaveBtn">保存并启用</button>
        </div>
      `);
      $('#plgCancelBtn').onclick = closeModal;
      $('#plgSaveBtn').onclick = () => {
        const name = $('#plgNameInp').value.trim() || '自定义插件';
        const desc = $('#plgDescInp').value.trim() || '本地扩展脚本';
        const code = $('#plgCodeInp').value;
        if (!code.trim()) return toast('插件代码不能为空');
        const obj = existing || { id: uid('plg'), version: '1.0', enabled: true, tools: [] };
        obj.name = name;
        obj.desc = desc;
        obj.code = code;
        obj.enabled = true;
        const runRes = A.runPluginCode(obj);
        if (!runRes.ok) return toast(`语法或运行错误：${runRes.error}`);
        if (!existing) list.unshift(obj);
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderPluginsCfgSubView();
        toast(`已启用插件「${name}」`);
      };
    };

    $('#plgNewBtn').onclick = () => openPluginEditor(-1);
    $('#plgImportFileBtn').onclick = () => $('#plgFileInp').click();
    $('#plgFileInp').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const txt = await f.text();
        let obj = null;
        if (f.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(txt);
          obj = {
            id: uid('plg'),
            name: String(parsed.name || f.name.replace(/\.json$/i, '')),
            version: String(parsed.version || '1.0'),
            desc: String(parsed.desc || parsed.description || '导入插件'),
            code: String(parsed.code || ''),
            enabled: true,
            tools: []
          };
        } else {
          obj = {
            id: uid('plg'),
            name: f.name.replace(/\.js$/i, ''),
            version: '1.0',
            desc: '导入 JS 插件',
            code: txt,
            enabled: true,
            tools: []
          };
        }
        if (!obj.code.trim()) return toast('导入文件未包含可执行脚本');
        const runRes = A.runPluginCode(obj);
        if (!runRes.ok) return toast(`插件执行失败：${runRes.error}`);
        list.unshift(obj);
        A.saveState();
        A.syncAllUI();
        renderPluginsCfgSubView();
        toast(`已导入并启用「${obj.name}」`);
      } catch (err) {
        toast(`导入失败：${err?.message || '格式错误'}`);
      }
    };

    $$('[data-plgedit]', svBody).forEach((b) => {
      b.onclick = () => openPluginEditor(Number(b.dataset.plgedit));
    });
    $$('[data-plgtog]', svBody).forEach((b) => {
      b.onclick = () => {
        const p = list[Number(b.dataset.plgtog)];
        if (!p) return;
        p.enabled = !p.enabled;
        if (p.enabled) {
          const r = A.runPluginCode(p);
          if (!r.ok) { p.enabled = false; toast(`启用失败：${r.error}`); }
        } else {
          A.stopPluginCode(p.id);
        }
        A.saveState();
        A.syncAllUI();
        renderPluginsCfgSubView();
      };
    });
    $$('[data-plgdel]', svBody).forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.plgdel);
        const p = list[idx];
        if (!p) return;
        A.stopPluginCode(p.id);
        list.splice(idx, 1);
        A.saveState();
        A.syncAllUI();
        renderPluginsCfgSubView();
        toast('已卸载插件');
      };
    });
  }

  A.registerSubView('settings_home', renderSettingsHomeSubView);
  A.registerSubView('appearance_ext', renderAppearanceExtSubView);
  A.registerSubView('desktop_icons', renderDesktopIconsSubView);
  A.registerSubView('desktop_css', renderDesktopCssSubView);
  A.registerSubView('api_cfg', renderApiCfgSubView);
  A.registerSubView('data_slot', renderDataSlotSubView);
  A.registerSubView('mcp_cfg', renderMcpCfgSubView);
  A.registerSubView('plugins_cfg', renderPluginsCfgSubView);
})();
