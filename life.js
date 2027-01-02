(() => {
  const A = window.APP;
  const { $, $$, uid, nowHM, dateISO, monthDay, escapeHtml, escapeAttr, ICONS, toast, openModal, closeModal, askConfirm } = A;

  const CITY_LATLNG = {
    '当前城市': [39.9042, 116.4074],
    '北京': [39.9042, 116.4074], '上海': [31.2304, 121.4737], '广州': [23.1291, 113.2644],
    '深圳': [22.5431, 114.0579], '杭州': [30.2741, 120.1551], '成都': [30.5728, 104.0668],
    '南京': [32.0603, 118.7969], '武汉': [30.5928, 114.3055], '重庆': [29.5630, 106.5516],
    '东京': [35.6762, 139.6503], '首尔': [37.5665, 126.9780], '伦敦': [51.5074, -0.1278],
    '纽约': [40.7128, -74.0060]
  };

  const MAP_ZONES = [
    { id: 'shop', label: '消费区', sub: '酒吧 · 咖啡 · 奶茶 · 商场', color: '#e285a5' },
    { id: 'life', label: '生活区', sub: '住宅 · 社区 · 便利店 · 地铁', color: '#8d72dd' },
    { id: 'work', label: '工作区', sub: '写字楼 · 校园 · 图书馆 · 工作室', color: '#5897d6' },
    { id: 'scenic', label: '休闲区', sub: '公园 · 江边 · 美术馆 · 天台', color: '#59a882' }
  ];

  function getCityWeatherSnapshot(cityInput = '') {
    const city = String(cityInput || A.state.userCity || '当前城市').trim() || '当前城市';
    const now = new Date();
    const slot = Math.floor(now.getHours() / 3);
    const m = now.getMonth() + 1;
    const seedStr = `${city}:${dateISO()}:${slot}`;
    let h = 17;
    for (const c of seedStr) h = (h * 33 + c.charCodeAt(0)) % 9973;
    const pool = (m >= 12 || m <= 2)
      ? ['晴冷', '多云', '微风', '阴天', '小雪', '雾蒙蒙']
      : ((m >= 6 && m <= 8)
        ? ['晴热', '多云', '阵雨', '闷热阴天', '晚风微凉']
        : ['晴朗', '多云', '微风', '小雨', '秋高气爽']);
    const cond = pool[h % pool.length];
    const baseTemp = (m >= 12 || m <= 2) ? 4 : ((m >= 6 && m <= 8) ? 29 : 19);
    const temp = baseTemp + ((h >> 3) % 9) - 3;
    return { city, cond, temp, label: `${city} · ${cond} ${temp}℃` };
  }

  function getCityLatLng(city) {
    const c = String(city || '').trim();
    for (const k of Object.keys(CITY_LATLNG)) {
      if (c.includes(k)) return CITY_LATLNG[k];
    }
    return [39.9042, 116.4074];
  }

  function getActiveMapCity() {
    return (A.state.userCity || '当前城市').trim() || '当前城市';
  }

  function getCurrentCityPins() {
    const city = getActiveMapCity();
    if (!A.state.mapCities || typeof A.state.mapCities !== 'object') A.state.mapCities = {};
    if (!Array.isArray(A.state.mapCities[city])) {
      A.state.mapCities[city] = Array.isArray(A.state.mapPins) ? [...A.state.mapPins] : [];
    }
    A.state.mapPins = A.state.mapCities[city];
    return A.state.mapPins;
  }

  function ensureLeafletLoaded(cb) {
    if (window.L) return cb();
    if (!$('#leafletCss')) {
      const link = document.createElement('link');
      link.id = 'leafletCss';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }
    if ($('#leafletJs')) {
      const t = setInterval(() => { if (window.L) { clearInterval(t); cb(); } }, 80);
      return;
    }
    const s = document.createElement('script');
    s.id = 'leafletJs';
    s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    s.onload = cb;
    document.head.appendChild(s);
  }

  function calcPinDistanceMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function getBackgroundCharCoords(ch, city, pins, baseLat, baseLng) {
    const cl = A.state.charLocations?.[ch.id];
    const matchedPin = (cl?.pinId && pins.find((p) => p.id === cl.pinId))
      || pins.find((p) => A.state.mapCharHomeByChar?.[ch.id]?.[p.id])
      || pins.find((p) => A.state.mapCharWorkByChar?.[ch.id]?.[p.id])
      || (cl?.locName ? pins.find((p) => p.name === cl.locName) : null)
      || (ch.location ? pins.find((p) => p.name === ch.location) : null);
    if (matchedPin && Number.isFinite(matchedPin.lat) && Number.isFinite(matchedPin.lng)) {
      return { lat: matchedPin.lat, lng: matchedPin.lng, locName: matchedPin.name };
    }
    if (cl && Number.isFinite(cl.lat) && Number.isFinite(cl.lng)) {
      return { lat: cl.lat, lng: cl.lng, locName: cl.locName || city };
    }
    let h = 23;
    const seed = `${ch.id}:${city}:${cl?.locName || ''}`;
    for (const c of seed) h = (h * 37 + c.charCodeAt(0)) % 10000;
    const dLat = ((h % 140) - 70) * 0.00022;
    const dLng = (((Math.floor(h / 13) % 140) - 70)) * 0.00025;
    return { lat: +(baseLat + dLat).toFixed(6), lng: +(baseLng + dLng).toFixed(6), locName: cl?.locName || ch.location || city };
  }

  let mapViewport = { lat: null, lng: null, zoom: 13 };
  let relocatePinId = null;
  let pickRelocateMode = false;

  function renderMapSubView() {
    $('#svTitleMain').textContent = '足迹地图';
    $('#svTitleSub').textContent = 'FOOTPRINT MAP';
    $('#svRightActions').innerHTML = '';

    const u = A.getCurrentUser();
    const ch = A.getActiveChar();
    const city = getActiveMapCity();
    const pins = getCurrentCityPins();
    const weather = getCityWeatherSnapshot(city);
    const uidKey = u?.id || 'user_me';
    if (!A.state.mapHomeByUser || typeof A.state.mapHomeByUser !== 'object') A.state.mapHomeByUser = {};
    if (!A.state.mapWorkByUser || typeof A.state.mapWorkByUser !== 'object') A.state.mapWorkByUser = {};
    if (!A.state.mapCharHomeByChar || typeof A.state.mapCharHomeByChar !== 'object') A.state.mapCharHomeByChar = {};
    if (!A.state.mapCharWorkByChar || typeof A.state.mapCharWorkByChar !== 'object') A.state.mapCharWorkByChar = {};
    if (!A.state.charLocations || typeof A.state.charLocations !== 'object') A.state.charLocations = {};

    const [baseLatInit, baseLngInit] = getCityLatLng(city);
    if (ch) {
      const bgCoord = getBackgroundCharCoords(ch, city, pins, baseLatInit, baseLngInit);
      const prevCl = A.state.charLocations[ch.id] || {};
      A.state.charLocations[ch.id] = {
        ...prevCl,
        charId: ch.id,
        charName: ch.name,
        city,
        locName: prevCl.locName || bgCoord.locName,
        lat: Number.isFinite(prevCl.lat) ? prevCl.lat : bgCoord.lat,
        lng: Number.isFinite(prevCl.lng) ? prevCl.lng : bgCoord.lng
      };
      const uHomePin = pins.find((p) => A.state.mapHomeByUser?.[uidKey]?.[p.id]);
      if (uHomePin && Number.isFinite(uHomePin.lat)) {
        A.state.charLocations[ch.id].distanceMeters = calcPinDistanceMeters(uHomePin.lat, uHomePin.lng, A.state.charLocations[ch.id].lat, A.state.charLocations[ch.id].lng);
      }
    }

    const openAddOrRelocateModal = (latlng = null, editPin = null) => {
      if (relocatePinId && latlng) {
        const target = pins.find((x) => x.id === relocatePinId);
        relocatePinId = null;
        if (target) {
          target.lat = +Number(latlng.lat).toFixed(6);
          target.lng = +Number(latlng.lng).toFixed(6);
          A.saveState();
          toast(`已将「${target.name}」移动到新位置`);
          renderMapSubView();
          return;
        }
      }
      const isEdit = !!editPin;
      const draftItems = isEdit && Array.isArray(editPin.shopItems) ? [...editPin.shopItems] : [];
      openModal(`
        <h3>${isEdit ? `编辑地点 · ${escapeHtml(editPin.name)}` : '标记新地点'}</h3>
        <div class="field">
          <label>所属区域</label>
          <select id="mapPinZoneSel">
            ${MAP_ZONES.map((z) => `<option value="${z.id}" ${(editPin?.zone || 'life') === z.id ? 'selected' : ''}>${z.label}（${z.sub}）</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>地点名称</label><input id="mapPinNameInp" placeholder="例如：街角旧书店 / 鹿鸣老宅" value="${escapeAttr(editPin?.name || '')}"></div>
        <div class="field"><label>详细位置 / 备注</label><input id="mapPinDetailInp" placeholder="例如：梧桐路 18 号 · 靠窗位置总有太阳" value="${escapeAttr(editPin?.detail || '')}"></div>
        <div id="mapShopGoodsBox" style="padding:10px;border-radius:10px;background:var(--card-2);border:1px solid var(--line);margin-bottom:10px;">
          <div style="font-size:11.5px;font-weight:700;color:var(--ink);margin-bottom:6px;">售卖物品（消费区可选填）</div>
          <div style="display:flex;gap:6px;margin-bottom:6px;">
            <input id="mapItemTitleInp" placeholder="物品名" style="flex:1;min-width:0;border:1px solid var(--line);border-radius:7px;padding:4px 7px;background:var(--card);font-size:11px;">
            <input id="mapItemPriceInp" type="number" step="0.01" placeholder="价格¥" style="width:72px;border:1px solid var(--line);border-radius:7px;padding:4px 7px;background:var(--card);font-size:11px;">
            <button type="button" class="mini-btn accent" id="mapItemAddBtn" style="flex:none;">添加</button>
          </div>
          <div id="mapItemsDraftList" style="font-size:11px;color:var(--ink-2);max-height:90px;overflow-y:auto;"></div>
        </div>
        <div class="btn-row" style="justify-content:space-between;">
          ${isEdit ? `<button type="button" class="btn danger" id="mapPinDelBtn">删除地点</button>` : '<span></span>'}
          <button type="button" class="btn accent" id="mapPinSaveBtn">保存坐标</button>
        </div>
      `);

      const drawDraft = () => {
        const listEl = $('#mapItemsDraftList');
        if (!listEl) return;
        listEl.innerHTML = draftItems.length
          ? draftItems.map((it, i) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:2px 0;"><span>${escapeHtml(it.title)} · ¥${Number(it.price).toFixed(2)}</span><button type="button" class="bare-del-btn" data-rmdi="${i}">×</button></div>`).join('')
          : '<span class="muted">暂未添加商品</span>';
        $$('[data-rmdi]', listEl).forEach((b) => {
          b.onclick = () => { draftItems.splice(Number(b.dataset.rmdi), 1); drawDraft(); };
        });
      };
      drawDraft();

      const syncShopBox = () => {
        $('#mapShopGoodsBox').style.display = $('#mapPinZoneSel').value === 'shop' ? '' : 'none';
      };
      syncShopBox();
      $('#mapPinZoneSel').onchange = syncShopBox;

      $('#mapItemAddBtn').onclick = () => {
        const t = $('#mapItemTitleInp').value.trim();
        const p = parseFloat($('#mapItemPriceInp').value) || 0;
        if (!t) return;
        draftItems.push({ title: t, price: p });
        $('#mapItemTitleInp').value = '';
        $('#mapItemPriceInp').value = '';
        drawDraft();
      };

      if ($('#mapPinDelBtn')) {
        $('#mapPinDelBtn').onclick = () => {
          A.state.mapCities[city] = pins.filter((x) => x.id !== editPin.id);
          A.state.mapPins = A.state.mapCities[city];
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderMapSubView();
        };
      }

      $('#mapPinSaveBtn').onclick = () => {
        const name = $('#mapPinNameInp').value.trim();
        if (!name) return toast('请填写地点名称');
        const zone = $('#mapPinZoneSel').value || 'life';
        const detail = $('#mapPinDetailInp').value.trim();
        if (isEdit) {
          editPin.name = name;
          editPin.zone = zone;
          editPin.detail = detail;
          editPin.shopItems = zone === 'shop' ? draftItems : [];
        } else {
          const base = getCityLatLng(city);
          pins.unshift({
            id: uid('pin'),
            name,
            zone,
            detail,
            city,
            shopItems: zone === 'shop' ? draftItems : [],
            lat: latlng ? +Number(latlng.lat).toFixed(6) : +(base[0] + (Math.random() - 0.5) * 0.015).toFixed(6),
            lng: latlng ? +Number(latlng.lng).toFixed(6) : +(base[1] + (Math.random() - 0.5) * 0.015).toFixed(6)
          });
        }
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderMapSubView();
      };
    };

    const openPinEditModal = (pin, onAfterSave) => {
      if (!pin) return;
      const modalCard = $('#ovoModal .modal-card');
      if (modalCard) modalCard.onclick = null;
      openModal(`
        <h3 style="margin-bottom:8px;">编辑地点</h3>
        <div class="field">
          <label>所属区域</label>
          <select id="mapPinZoneSel">
            ${MAP_ZONES.map((z) => `<option value="${z.id}" ${(pin.zone || 'life') === z.id ? 'selected' : ''}>${z.label}（${z.sub}）</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>地点名称</label><input id="editMapPinName" value="${escapeAttr(pin.name || '')}"></div>
        <div class="field"><label>地点简介 / 备注</label><textarea id="editMapPinDesc" rows="2">${escapeHtml(pin.detail || '')}</textarea></div>
        <div class="btn-row" style="justify-content:space-between;align-items:center;">
          <button type="button" class="bare-del-btn" id="mzDelPinBtn" title="删除地点" aria-label="删除地点">${ICONS.trash}</button>
          <button type="button" class="btn accent" id="saveMapPinEditBtn">保存</button>
        </div>
      `);
      $('#mzDelPinBtn').onclick = () => {
        A.state.mapCities[city] = pins.filter((x) => x.id !== pin.id);
        A.state.mapPins = A.state.mapCities[city];
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderMapSubView();
        toast('已删除地点');
      };
      $('#saveMapPinEditBtn').onclick = () => {
        const nm = ($('#editMapPinName')?.value || '').trim();
        if (!nm) return toast('请填写地点名称');
        pin.name = nm;
        pin.zone = $('#mapPinZoneSel').value || pin.zone;
        pin.detail = ($('#editMapPinDesc')?.value || '').trim();
        A.saveState();
        A.syncAllUI();
        closeModal();
        if (typeof onAfterSave === 'function') onAfterSave();
        else renderMapSubView();
        toast('已更新地点');
      };
    };

    const openShopVenueModal = (pin) => {
      if (!pin) return;
      if (!Array.isArray(pin.shopItems)) pin.shopItems = [];
      if (!pin._cart) pin._cart = {};
      const drawShelfEditor = () => {
        const draftItems = pin.shopItems.map((it) => ({ ...it }));
        const renderEditorModal = () => {
          openModal(`
            <h3>修改货架 · ${escapeHtml(pin.name)}</h3>
            <div style="display:flex;gap:6px;margin-bottom:10px;">
              <input id="svAddTitleInp" placeholder="新品名称" style="flex:1;min-width:0;">
              <input id="svAddPriceInp" type="number" step="0.01" placeholder="价格¥" style="width:78px;">
              <button type="button" class="mini-btn accent" id="svAddItemBtn" style="flex:none;">上架</button>
            </div>
            <div style="max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:12px;">
              ${draftItems.length ? draftItems.map((it, idx) => `
                <div style="display:flex;gap:6px;align-items:center;padding:6px 8px;border-radius:9px;background:var(--card-2);border:1px solid var(--line);">
                  <input data-svedit-title="${idx}" value="${escapeAttr(it.title || '')}" style="flex:1;min-width:0;font-size:12px;padding:4px 6px;">
                  <input data-svedit-price="${idx}" type="number" step="0.01" value="${Number(it.price || 0)}" style="width:72px;font-size:12px;padding:4px 6px;">
                  <button type="button" class="bare-del-btn" data-svdel="${idx}" title="下架" aria-label="下架">${ICONS.trash}</button>
                </div>
              `).join('') : '<div class="empty" style="padding:14px;">货架空空的，在上方添加商品吧</div>'}
            </div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn" id="svCancelBtn">返回</button>
              <button type="button" class="btn accent" id="svSaveShelfBtn">保存货架</button>
            </div>
          `);
          const syncDraft = () => {
            draftItems.forEach((it, idx) => {
              const tInp = $(`[data-svedit-title="${idx}"]`, $('#ovoModalBody'));
              const pInp = $(`[data-svedit-price="${idx}"]`, $('#ovoModalBody'));
              if (tInp) it.title = tInp.value.trim() || it.title;
              if (pInp) it.price = Math.max(0.01, Math.round((parseFloat(pInp.value) || 0) * 100) / 100);
            });
          };
          $('#svAddItemBtn').onclick = () => {
            syncDraft();
            const title = ($('#svAddTitleInp')?.value || '').trim();
            const price = Math.max(0.01, Math.round((parseFloat($('#svAddPriceInp')?.value) || 0) * 100) / 100);
            if (!title) return toast('请填写新品名称');
            draftItems.unshift({ title, price, desc: '' });
            renderEditorModal();
          };
          $$('[data-svdel]', $('#ovoModalBody')).forEach((b) => {
            b.onclick = () => { syncDraft(); draftItems.splice(Number(b.dataset.svdel), 1); renderEditorModal(); };
          });
          $('#svCancelBtn').onclick = drawVenue;
          $('#svSaveShelfBtn').onclick = () => {
            syncDraft();
            pin.shopItems = draftItems;
            A.saveState();
            drawVenue();
            toast('货架商品已更新');
          };
        };
        renderEditorModal();
      };

      const drawVenue = () => {
        const items = pin.shopItems || [];
        const totalQty = Object.entries(pin._cart).reduce((s, [i, q]) => s + (items[Number(i)] ? q : 0), 0);
        const totalAmt = Object.entries(pin._cart).reduce((s, [i, q]) => {
          const it = items[Number(i)];
          return (!it || !q) ? s : s + Number(it.price || 0) * q;
        }, 0);
        openModal(`
          <h3 style="margin:0 0 4px;">${escapeHtml(pin.name)}</h3>
          <div class="muted" style="margin-bottom:10px;">消费区 · ${escapeHtml(pin.detail || '点击空白处可上架或编辑商品')}</div>
          <div id="shopVenueShelfWrap" style="max-height:220px;min-height:84px;overflow-y:auto;cursor:pointer;padding-bottom:6px;">
            ${items.length ? items.map((it, idx) => {
              const p = Number(it.price || 0);
              const qty = pin._cart[idx] || 0;
              return `
                <div class="setting-row" style="gap:10px;">
                  <div style="min-width:0;flex:1;">
                    <div class="sr-label" style="display:flex;align-items:center;gap:6px;">
                      <span>${escapeHtml(it.title)}</span>
                      ${qty > 0 ? `<span style="font-size:11px;font-weight:700;color:var(--accent);">×${qty}</span><button type="button" class="mini-btn" data-vsub="${idx}" style="padding:0 6px;min-width:20px;height:20px;line-height:1;">-</button>` : ''}
                    </div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;flex:none;">
                    <strong style="font-size:12.5px;color:var(--accent);font-family:ui-monospace,monospace;">¥${p.toFixed(2)}</strong>
                    <button type="button" class="mini-btn accent" data-vbuy="${idx}">预订</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="empty" style="padding:16px;">店里暂时还没上架物品，点击空白处添加货架商品</div>'}
          </div>
          <div class="btn-row" style="margin-top:12px;justify-content:space-between;align-items:center;gap:8px;">
            <button type="button" class="bare-icon-act" id="venuePinManageBtn" title="编辑地点" aria-label="编辑地点"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
            <div style="display:flex;align-items:center;gap:8px;">
              ${ch ? `<button type="button" class="btn" id="venueInviteCharBtn">约 ${escapeHtml(ch.name)} 来这里</button>` : ''}
              <button type="button" class="bare-icon-act" id="venueCheckoutBillBtn" title="买单" aria-label="买单" style="position:relative;color:${totalQty > 0 ? 'var(--accent)' : 'var(--ink-3)'};">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3h16v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>
                ${totalQty > 0 ? `<span style="position:absolute;top:-4px;right:-4px;min-width:14px;height:14px;padding:0 3px;border-radius:99px;background:var(--accent);color:#fff;font-size:9px;display:grid;place-items:center;">${totalQty}</span>` : ''}
              </button>
            </div>
          </div>
        `);
        const modalCard = $('#ovoModal .modal-card');
        if (modalCard) {
          modalCard.onclick = (e) => {
            if (e.target.closest('button, input, select, textarea, a, .setting-row')) return;
            drawShelfEditor();
          };
        }
        $('#venuePinManageBtn').onclick = (e) => { e.stopPropagation(); openPinEditModal(pin, () => renderMapSubView()); };
        $$('[data-vbuy]', $('#ovoModalBody')).forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.vbuy);
            if (!items[idx]) return;
            pin._cart[idx] = (pin._cart[idx] || 0) + 1;
            drawVenue();
          };
        });
        $$('[data-vsub]', $('#ovoModalBody')).forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const idx = Number(btn.dataset.vsub);
            if ((pin._cart[idx] || 0) > 0) pin._cart[idx] -= 1;
            drawVenue();
          };
        });
        if ($('#venueInviteCharBtn')) {
          $('#venueInviteCharBtn').onclick = () => {
            if (!A.state.chats[ch.id]) A.state.chats[ch.id] = [];
            A.state.chats[ch.id].push({ id: uid('m'), role: 'user', content: `[约你一起来「${pin.name}」逛逛]`, time: nowHM() });
            A.saveState();
            closeModal();
            toast(`已发送邀约给 ${ch.name}`);
          };
        }
        $('#venueCheckoutBillBtn').onclick = (e) => {
          e.stopPropagation();
          const boughtList = Object.entries(pin._cart).filter(([, q]) => q > 0).map(([i, q]) => ({
            title: items[Number(i)].title,
            price: Number(items[Number(i)].price || 0),
            qty: q
          }));
          if (!boughtList.length) return toast('请先点击商品右侧「预订」');
          if ((A.state.walletBalance || 0) < totalAmt) return toast('余额不足，请先在卡包确认资产');
          A.state.walletBalance = Math.max(0, Number(A.state.walletBalance || 0) - totalAmt);
          if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
          const boughtNames = boughtList.map((b) => `${b.title}${b.qty > 1 ? `×${b.qty}` : ''}`).join('、');
          A.state.walletLogs.unshift({ id: uid('wl'), delta: -totalAmt, reason: `${pin.name} · ${boughtNames}`, time: `${monthDay()} ${nowHM()}` });
          boughtList.forEach((b) => {
            A.state.pocketItems.unshift({ id: uid('pk'), name: b.title, brand: pin.name || 'SELECT', time: `${monthDay()} ${nowHM()}` });
          });
          pin._cart = {};
          A.saveState();
          A.syncAllUI();
          if (modalCard) modalCard.onclick = null;
          openModal(`
            <div id="receiptMachineWrap" style="position:relative;max-width:300px;margin:28px auto 0;padding-bottom:36px;">
              <div id="receiptMachineBody" style="background:#ffffff;border-radius:26px;padding:24px 20px 38px;box-shadow:0 16px 40px rgba(0,0,0,.1);text-align:center;transform-origin:center center;">
                <div style="font-size:17px;font-weight:700;color:#111;margin-bottom:12px;">${escapeHtml(pin.name)}'s Bill</div>
                <div style="display:inline-block;background:#f0f0f2;color:#b4b4b8;font-size:12.5px;padding:7px 24px;border-radius:8px;margin-bottom:18px;">Detailed bill</div>
                <div id="receiptSlotBox" style="width:94%;margin:0 auto;height:6px;border-radius:99px;background:#e4e4e7;position:relative;z-index:2;animation:receiptSlotIn .24s ease-out both;"></div>
              </div>
              <div style="overflow:hidden;margin:-41px auto 0;width:78%;padding-bottom:36px;position:relative;z-index:3;">
                <div class="receipt-paper dark-bill" id="shopReceiptPaper" style="touch-action:none;margin:0 auto;width:100%;color:#f4f4f6;position:relative;text-align:left;animation:receiptSlideDown .92s cubic-bezier(.16,1,.3,1) .12s both;">
                  <div class="receipt-top-part">
                    ${boughtList.map((b) => `
                      <div style="display:flex;justify-content:space-between;font-size:13px;margin:9px 0;color:#e4e4e7;">
                        <span style="flex:1;padding-right:8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(b.title)}${b.qty > 1 ? ` ×${b.qty}` : ''}</span>
                        <span style="font-variant-numeric:tabular-nums;">¥${(b.price * b.qty).toFixed(2)}</span>
                      </div>
                    `).join('')}
                  </div>
                  <div id="receiptTearZone" class="receipt-tear-part" style="cursor:pointer;user-select:none;">
                    <div style="margin:-8px 0 14px;border-top:2.5px dotted rgba(255,255,255,.78);"></div>
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:13.5px;font-weight:600;color:#ffffff;">
                      <span>Total</span>
                      <span style="font-variant-numeric:tabular-nums;">¥${totalAmt.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          `);
          if ($('#ovoModalClose')) $('#ovoModalClose').hidden = true;
          const mc = $('#ovoModal .modal-card');
          if (mc) {
            mc.style.cssText = 'background:transparent !important;border:none !important;box-shadow:none !important;padding:0 !important;border-radius:0 !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;overflow:visible !important;';
          }
          const paper = $('#shopReceiptPaper');
          const tearZone = $('#receiptTearZone');
          const slotBox = $('#receiptSlotBox');
          const machineBody = $('#receiptMachineBody');
          const doTear = (ev) => {
            if (ev) ev.stopPropagation();
            if (!paper || paper.classList.contains('tearing')) return;
            paper.classList.add('tearing');
            if (slotBox) {
              slotBox.style.animation = 'none';
              void slotBox.offsetWidth;
              slotBox.classList.add('receipt-slot-closing');
            }
            setTimeout(() => {
              if (paper) {
                paper.style.animation = 'none';
                void paper.offsetWidth;
                paper.style.transition = 'opacity .16s ease-out';
                paper.style.opacity = '0';
              }
              if (machineBody) {
                machineBody.style.transition = 'transform .22s cubic-bezier(.4,0,1,1), opacity .22s ease-out';
                machineBody.style.transform = 'scaleY(0.04) scaleX(0.92)';
                machineBody.style.opacity = '0';
              }
            }, 260);
            setTimeout(() => {
              if (paper) paper.style.display = 'none';
              closeModal();
              renderMapSubView();
              toast(`消费小票已收好 · ¥${totalAmt.toFixed(2)}`);
            }, 500);
          };
          if (tearZone) {
            tearZone.onclick = doTear;
            tearZone.addEventListener('pointerup', doTear);
          }
          if (paper) {
            let ty = 0;
            paper.addEventListener('pointerdown', (ev) => { ty = ev.clientY; });
            paper.addEventListener('pointerup', (ev) => { if (ev.clientY - ty > 20) doTear(ev); });
          }
        };
      };
      drawVenue();
    };

    const openPinActionModal = (pin) => {
      if (!pin) return;
      if (pin.zone === 'shop') return openShopVenueModal(pin);
      const modalCard = $('#ovoModal .modal-card');
      if (modalCard) modalCard.onclick = null;
      const z = pin.zone || 'life';
      const zObj = MAP_ZONES.find((x) => x.id === z) || MAP_ZONES[1];
      const isMyHome = !!A.state.mapHomeByUser?.[uidKey]?.[pin.id];
      const isMyWork = !!A.state.mapWorkByUser?.[uidKey]?.[pin.id];
      const isCharHome = !!(ch && A.state.mapCharHomeByChar?.[ch.id]?.[pin.id]);
      const isCharWork = !!(ch && A.state.mapCharWorkByChar?.[ch.id]?.[pin.id]);

      const zActions = {
        life: [
          { key: 'stroll', label: isMyHome ? '在这里休息' : '逛逛周边', desc: isMyHome ? '放松休息，更新自己当前状态为在家小憩' : '在附近街区随便转转透气', doing: isMyHome ? `在「${pin.name}」小憩` : `在「${pin.name}」附近散步` },
          { key: 'commute', label: '打卡出发去地铁站', desc: '记录一条今日出门轨迹', doing: `从「${pin.name}」出发中` }
        ],
        work: [
          { key: 'focus', label: '开始专注学习 / 工作', desc: '更新状态并在日记留下一条打卡记录', doing: `正在「${pin.name}」专注做事` },
          { key: 'share_note', label: '给 TA 发一条摸鱼/打卡消息', desc: '告诉 TA 你正在这里忙着', doing: `在「${pin.name}」忙里偷闲` }
        ],
        scenic: [
          { key: 'walk', label: '散步吹风拍照打卡', desc: '记录此刻眼前的风景心情', doing: `在「${pin.name}」散步看风景` },
          { key: 'wish', label: '写下此刻心情便签', desc: '在日记中留下一句小感想', doing: `在「${pin.name}」写下心愿` }
        ]
      };
      const actions = zActions[z] || zActions.life;

      openModal(`
        <h3>${escapeHtml(pin.name)}</h3>
        <div class="muted" style="margin-bottom:10px;">${escapeHtml(zObj.label)} · ${escapeHtml(pin.detail || zObj.sub)}</div>
        ${actions.map((a, idx) => `
          <div class="setting-row" style="gap:10px;">
            <div style="min-width:0;flex:1;">
              <div class="sr-label">${escapeHtml(a.label)}</div>
              <div class="sr-sub">${escapeHtml(a.desc)}</div>
            </div>
            <button type="button" class="mini-btn accent" data-mzact="${idx}">执行</button>
          </div>
        `).join('')}
        <div class="btn-row" style="margin-top:12px;justify-content:flex-start;align-items:center;gap:6px;">
          <button type="button" class="bare-icon-act" id="mzEditPinBtn" title="编辑地点" aria-label="编辑地点"><svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></button>
          ${z === 'life' ? `<button type="button" class="mini-btn ${isMyHome ? 'accent' : ''}" id="mzToggleMyHome">${isMyHome ? `已设为 ${escapeHtml(u.name)} 的家` : `设为 ${escapeHtml(u.name)} 的家`}</button>` : ''}
          ${z === 'work' ? `<button type="button" class="mini-btn ${isMyWork ? 'accent' : ''}" id="mzToggleMyWork">${isMyWork ? `已设为 ${escapeHtml(u.name)} 的工位` : `设为 ${escapeHtml(u.name)} 的工位`}</button>` : ''}
          ${z === 'life' && ch ? `<button type="button" class="mini-btn ${isCharHome ? 'accent' : ''}" id="mzToggleCharHome">${isCharHome ? `已设为 ${escapeHtml(ch.name)} 的家` : `设为 ${escapeHtml(ch.name)} 的家`}</button>` : ''}
          ${z === 'work' && ch ? `<button type="button" class="mini-btn ${isCharWork ? 'accent' : ''}" id="mzToggleCharWork">${isCharWork ? `已设为 ${escapeHtml(ch.name)} 的工位` : `设为 ${escapeHtml(ch.name)} 的工位`}</button>` : ''}
        </div>
      `);

      $$('[data-mzact]', $('#ovoModalBody')).forEach((btn) => {
        btn.onclick = () => {
          const act = actions[Number(btn.dataset.mzact)];
          if (!act) return;
          u.location = pin.name;
          u.doing = act.doing;
          if (act.key === 'share_note' && ch) {
            if (!A.state.chats[ch.id]) A.state.chats[ch.id] = [];
            A.state.chats[ch.id].push({ id: uid('m'), role: 'user', content: `[正在「${pin.name}」摸鱼打卡]`, time: nowHM() });
          } else if (act.key === 'focus' || act.key === 'wish') {
            if (!Array.isArray(A.state.userDiaries)) A.state.userDiaries = [];
            A.state.userDiaries.unshift({ id: uid('udy'), author: u.name, date: `${monthDay()} ${nowHM()}`, title: `${pin.name} · 打卡`, content: act.doing });
          }
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderMapSubView();
          toast(act.doing);
        };
      });
      $('#mzEditPinBtn').onclick = () => openPinEditModal(pin);
      if ($('#mzToggleMyHome')) {
        $('#mzToggleMyHome').onclick = () => {
          A.state.mapHomeByUser[uidKey] = isMyHome ? {} : { [pin.id]: true };
          if (!isMyHome) u.location = pin.name;
          A.saveState();
          A.syncAllUI();
          renderMapSubView();
          openPinActionModal(pin);
        };
      }
      if ($('#mzToggleMyWork')) {
        $('#mzToggleMyWork').onclick = () => {
          A.state.mapWorkByUser[uidKey] = isMyWork ? {} : { [pin.id]: true };
          A.saveState();
          renderMapSubView();
          openPinActionModal(pin);
        };
      }
      if ($('#mzToggleCharHome') && ch) {
        $('#mzToggleCharHome').onclick = () => {
          A.state.mapCharHomeByChar[ch.id] = isCharHome ? {} : { [pin.id]: true };
          A.saveState();
          renderMapSubView();
          openPinActionModal(pin);
        };
      }
      if ($('#mzToggleCharWork') && ch) {
        $('#mzToggleCharWork').onclick = () => {
          A.state.mapCharWorkByChar[ch.id] = isCharWork ? {} : { [pin.id]: true };
          A.saveState();
          renderMapSubView();
          openPinActionModal(pin);
        };
      }
    };

    $('#svBody').innerHTML = `
      <div class="pill-dest-search">
        <svg viewBox="0 0 24 24" class="pds-ic"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
        <input id="mapDestSearchInp" placeholder="Search destination..." value="">
        <button type="button" class="pds-go" id="mapDestGoBtn" title="前往/切换" aria-label="前往">
          <svg viewBox="0 0 24 24"><path d="M3 6h12M3 12h10M3 18h12"/><path d="M17 9l4 3-4 3v-6z" fill="currentColor" stroke="none"/></svg>
        </button>
      </div>

      ${(pickRelocateMode || relocatePinId) ? `
        <div class="panel" style="padding:8px 12px;display:flex;align-items:center;justify-content:space-between;border-color:var(--accent);">
          <span style="font-size:11.5px;font-weight:600;color:var(--accent);">${pickRelocateMode ? '请点击下方或地图上要更换位置的地址' : `重设「${escapeHtml(pins.find((x) => x.id === relocatePinId)?.name || '地点')}」：点击地图新位置移动，或点其他地点切换`}</span>
          <button type="button" class="mini-btn" id="mapRelocateCancelBtn">取消</button>
        </div>
      ` : ''}

      <div class="panel" style="padding:10px;">
        <div class="map-canvas-wrap">
          <div id="mapRealTileBg"></div>
          <div class="map-top-corner">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>
            <span>${escapeHtml(weather.label)}</span>
          </div>
        </div>
      </div>

      ${(ch && A.state.charLocations?.[ch.id]?.sharedByInvite) ? `
        <div class="panel" style="padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <div style="min-width:0;flex:1;">
            <div style="font-size:12px;font-weight:700;color:var(--ink);">正在与 ${escapeHtml(ch.name)} 共享位置</div>
            <div class="muted" style="font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(A.state.charLocations[ch.id].locName || city)}</div>
          </div>
          <button type="button" class="mini-btn danger" id="mapStopShareBtn">关闭共享</button>
        </div>
      ` : ''}

      <div class="panel">
        <div class="panel-title">
          <h3>已标记地点 <small class="hint" style="margin-left:4px;">${pins.length}</small></h3>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="bare-icon-act" id="mapRelocateModeBtn" title="更换地址" aria-label="更换地址" style="color:${(pickRelocateMode || relocatePinId) ? 'var(--accent)' : 'var(--ink-secondary)'};">
              <svg viewBox="0 0 24 24"><path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>
            </button>
            <button type="button" class="mini-btn accent" id="mapAddPinBtn">+ 标记地点</button>
          </div>
        </div>
        ${pins.length ? pins.map((p) => {
          const zObj = MAP_ZONES.find((z) => z.id === p.zone);
          const isPicked = relocatePinId === p.id;
          const isRelocating = pickRelocateMode || !!relocatePinId;
          return `
            <div class="setting-row" style="gap:10px;${isPicked ? 'background:var(--accent-soft);border-radius:10px;padding:8px 6px;' : ''}">
              <div style="flex:1;min-width:0;cursor:pointer;" data-focuspin="${escapeAttr(p.id)}">
                <div class="sr-label" style="display:flex;align-items:center;gap:6px;">
                  ${zObj ? `<span style="font-size:9.5px;padding:1px 6px;border-radius:99px;background:${zObj.color}20;color:${zObj.color};font-weight:700;flex:none;">${zObj.label}</span>` : ''}
                  <span>${escapeHtml(p.name)}</span>
                </div>
                <div class="sr-sub">${escapeHtml(isRelocating ? (isPicked ? '已选中，点击地图新位置即可移动' : '点击切换改这个地址的位置') : (p.detail || '点击定位或右侧互动'))}</div>
              </div>
              <button type="button" class="mini-btn ${isPicked ? 'accent' : ''}" data-pinact="${escapeAttr(p.id)}">${isRelocating ? (isPicked ? '已选中' : '选这个') : '互动'}</button>
            </div>
          `;
        }).join('') : `<div class="empty" style="padding:14px;">来到「${escapeHtml(city)}」还没有标记地点，点击地图或右上角「+ 标记地点」添加</div>`}
      </div>
    `;

    if ($('#mapStopShareBtn') && ch) {
      $('#mapStopShareBtn').onclick = () => {
        if (A.state.charLocations?.[ch.id]) {
          A.state.charLocations[ch.id].sharedByInvite = false;
        }
        A.saveState();
        renderMapSubView();
        toast(`已结束与 ${ch.name} 的位置共享`);
      };
    }

    if ($('#mapRelocateCancelBtn')) {
      $('#mapRelocateCancelBtn').onclick = () => { relocatePinId = null; pickRelocateMode = false; renderMapSubView(); };
    }
    if ($('#mapRelocateModeBtn')) {
      $('#mapRelocateModeBtn').onclick = () => {
        if (!pins.length) return toast('当前还没有已标记地点');
        if (pickRelocateMode || relocatePinId) {
          pickRelocateMode = false;
          relocatePinId = null;
        } else {
          pickRelocateMode = true;
        }
        renderMapSubView();
      };
    }

    const switchCity = (val) => {
      const next = String(val || '').trim();
      if (!next) return toast('请输入城市名');
      A.state.userCity = next;
      mapViewport = { lat: null, lng: null, zoom: 13 };
      A.saveState();
      A.syncAllUI();
      renderMapSubView();
    };

    const quickGo = () => {
      const q = $('#mapDestSearchInp').value.trim();
      if (!q) return;
      const found = pins.find((p) => p.name.includes(q));
      if (found) {
        if (window._bbLeafletMap && Number.isFinite(found.lat)) {
          window._bbLeafletMap.flyTo([found.lat, found.lng], 15, { duration: 0.6 });
        }
        openPinActionModal(found);
      } else {
        switchCity(q);
      }
    };
    $('#mapDestGoBtn').onclick = quickGo;
    $('#mapDestSearchInp').onkeydown = (e) => { if (e.key === 'Enter') quickGo(); };

    $('#mapAddPinBtn').onclick = () => openAddOrRelocateModal(null, null);

    $$('[data-focuspin]', $('#svBody')).forEach((el) => {
      el.onclick = () => {
        const p = pins.find((x) => x.id === el.dataset.focuspin);
        if (!p) return;
        const draggingId = window._draggingMapPinId;
        if (draggingId && draggingId !== p.id && Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
          const dragPin = pins.find((x) => x.id === draggingId);
          if (dragPin) {
            dragPin.lat = +(p.lat + (Math.random() - 0.5) * 0.0008).toFixed(6);
            dragPin.lng = +(p.lng + (Math.random() - 0.5) * 0.0008).toFixed(6);
            window._draggingMapPinId = null;
            A.saveState();
            if (window._bbLeafletMap) window._bbLeafletMap.flyTo([dragPin.lat, dragPin.lng], 15, { duration: 0.45 });
            renderMapSubView();
            toast(`已将「${dragPin.name}」快速移动到「${p.name}」附近`);
            return;
          }
        }
        if (pickRelocateMode || relocatePinId) {
          pickRelocateMode = false;
          relocatePinId = p.id;
          renderMapSubView();
          toast(`已选中「${p.name}」，请点击地图新位置`);
          return;
        }
        if (window._bbLeafletMap && Number.isFinite(p.lat)) {
          window._bbLeafletMap.flyTo([p.lat, p.lng], 15, { duration: 0.6 });
        }
      };
    });
    $$('[data-pinact]', $('#svBody')).forEach((el) => {
      el.onclick = () => {
        const p = pins.find((x) => x.id === el.dataset.pinact);
        if (!p) return;
        if (pickRelocateMode || relocatePinId) {
          pickRelocateMode = false;
          relocatePinId = p.id;
          renderMapSubView();
          toast(`已选中「${p.name}」，请点击地图新位置`);
          return;
        }
        openPinActionModal(p);
      };
    });

    ensureLeafletLoaded(() => {
      const tileEl = $('#mapRealTileBg');
      if (!tileEl || !window.L) return;
      if (window._bbLeafletMap) { try { window._bbLeafletMap.remove(); } catch (_) {} }
      const [baseLat, baseLng] = getCityLatLng(city);
      const initLat = Number.isFinite(mapViewport.lat) ? mapViewport.lat : baseLat;
      const initLng = Number.isFinite(mapViewport.lng) ? mapViewport.lng : baseLng;
      const lmap = L.map(tileEl, { zoomControl: false, attributionControl: false, dragging: true, touchZoom: true, scrollWheelZoom: true }).setView([initLat, initLng], mapViewport.zoom || 13);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, minZoom: 3 }).addTo(lmap);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, minZoom: 3 }).addTo(lmap);
      window._bbLeafletMap = lmap;

      lmap.on('moveend zoomend', () => {
        const c = lmap.getCenter();
        mapViewport = { lat: c.lat, lng: c.lng, zoom: lmap.getZoom() };
      });

      const homePin = pins.find((p) => A.state.mapHomeByUser?.[uidKey]?.[p.id]) || null;
      let myLatLng = null;
      if (homePin && Number.isFinite(homePin.lat) && Number.isFinite(homePin.lng)) {
        myLatLng = [homePin.lat, homePin.lng];
        const uAvInner = u?.avatar
          ? `<img src="${escapeAttr(u.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
          : escapeHtml((u?.name || '我').slice(0, 1));
        const uIcon = L.divIcon({
          className: 'leaflet-custom-pin',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:none;">
            <span style="padding:2px 8px;border-radius:99px;background:var(--card);color:var(--ink);border:1px solid var(--line);font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.15);margin-bottom:4px;">${escapeHtml(u?.name || '我')}${u?.location ? ' · ' + escapeHtml(u.location.slice(0, 6)) : ''}</span>
            <span style="width:36px;height:36px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.18),0 0 0 2.5px var(--map-av-ring),0 4px 12px rgba(0,0,0,.22);overflow:hidden;background:var(--card);display:grid;place-items:center;font-size:14px;font-weight:700;color:var(--accent);">${uAvInner}</span>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        L.marker(myLatLng, { icon: uIcon, zIndexOffset: 950, interactive: false }).addTo(lmap);
      }

      const charLoc = ch ? A.state.charLocations?.[ch.id] : null;
      if (ch && charLoc?.sharedByInvite) {
        const bgPos = getBackgroundCharCoords(ch, city, pins, baseLat, baseLng);
        const clat = Number.isFinite(charLoc.lat) ? charLoc.lat : bgPos.lat;
        const clng = Number.isFinite(charLoc.lng) ? charLoc.lng : bgPos.lng;
        const charLatLng = [clat, clng];
        if (myLatLng) {
          L.polyline([myLatLng, charLatLng], { color: 'var(--map-av-ring)', weight: 2, dashArray: '2, 7', lineCap: 'round', opacity: 0.48 }).addTo(lmap);
        }
        const cAvInner = ch.avatar
          ? `<img src="${escapeAttr(ch.avatar)}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">`
          : escapeHtml((ch.name || 'T').slice(0, 1));
        const cLabelLoc = charLoc.locName || bgPos.locName || city;
        const cIcon = L.divIcon({
          className: 'leaflet-custom-pin leaflet-char-pin',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);pointer-events:none;">
            <span style="padding:2px 8px;border-radius:99px;background:var(--accent);color:#fff;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.22);margin-bottom:4px;">${escapeHtml(ch.name)} · ${escapeHtml(String(cLabelLoc).slice(0, 6))}</span>
            <span style="width:36px;height:36px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.18),0 0 0 2.5px var(--map-av-ring),0 4px 12px rgba(0,0,0,.28);overflow:hidden;background:var(--card);display:grid;place-items:center;font-size:14px;font-weight:700;color:var(--accent);">${cAvInner}</span>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        L.marker(charLatLng, { icon: cIcon, zIndexOffset: 1000, interactive: false }).addTo(lmap);
      }

      pins.forEach((p) => {
        if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return;
        const pIcon = L.divIcon({
          className: 'leaflet-custom-pin',
          html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
            <span style="padding:2px 7px;border-radius:99px;background:var(--card);border:1px solid var(--line);font-size:9.5px;color:var(--ink);white-space:nowrap;box-shadow:0 2px 6px var(--shadow);margin-bottom:2px;">${escapeHtml(p.name.slice(0, 8))}</span>
            <span style="width:10px;height:10px;border-radius:50%;background:var(--accent);border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.25);"></span>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        const mk = L.marker([p.lat, p.lng], { icon: pIcon, draggable: true }).addTo(lmap);
        mk.on('dragstart', () => { window._draggingMapPinId = p.id; });
        mk.on('click', () => {
          if (pickRelocateMode || relocatePinId) {
            pickRelocateMode = false;
            relocatePinId = p.id;
            renderMapSubView();
            toast(`已选中「${p.name}」，请点击地图新位置`);
            return;
          }
          openPinActionModal(p);
        });
        mk.on('dragend', () => {
          setTimeout(() => { window._draggingMapPinId = null; }, 120);
          const pos = mk.getLatLng();
          p.lat = +Number(pos.lat).toFixed(6);
          p.lng = +Number(pos.lng).toFixed(6);
          A.saveState();
          toast(`已更新「${p.name}」位置`);
        });
      });

      lmap.on('click', (ev) => {
        if (window._draggingMapPinId) return;
        if (ev.originalEvent?.target?.closest('.leaflet-marker-icon, .leaflet-custom-pin')) return;
        openAddOrRelocateModal(ev.latlng, null);
      });
      setTimeout(() => { try { lmap.invalidateSize(false); } catch (_) {} }, 180);
    });
  }

  function renderWalletSubView() {
    $('#svTitleMain').textContent = '钱包与卡包';
    $('#svTitleSub').textContent = 'WALLET · FAMILY CARD';
    $('#svRightActions').innerHTML = '';

    const cards = A.state.bankCards || [];
    const logs = A.state.walletLogs || [];

    $('#svBody').innerHTML = `
      <div class="panel">
        <div class="panel-title">
          <h3>总资产</h3>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="bare-icon-act" id="wAddCardBtn" title="添加银行卡" aria-label="添加银行卡">
              <svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M14 15h4M16 13v4"/></svg>
            </button>
            <button type="button" class="bare-icon-act" id="wAddFamilyBtn" title="赠送亲情卡" aria-label="赠送亲情卡" style="color:var(--accent);">
              <svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.5-8.5-8.8A4.6 4.6 0 0 1 12 7.5a4.6 4.6 0 0 1 8.5 4.2C19 16 12 20.5 12 20.5z"/></svg>
            </button>
          </div>
        </div>
        <div style="font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;">¥${Number(A.state.walletBalance || 0).toFixed(2)}</div>
      </div>

      <input type="file" id="wCardBgFileInp" accept="image/*" hidden>
      ${cards.map((c) => {
        const bgUrl = String(c.bgImage || '').trim();
        const cardStyle = bgUrl ? `background-image:linear-gradient(135deg, rgba(18,20,28,0.44), rgba(18,20,28,0.58)), url('${escapeAttr(bgUrl)}');` : '';
        return `
        <div class="bcv-swipe-wrap" data-cardwrap="${escapeAttr(c.id)}">
          <button type="button" class="bcv-del-bg" data-carddel="${escapeAttr(c.id)}" title="删除卡片" aria-label="删除卡片">删除</button>
          <div class="bank-card-visual ${c.isFamily ? 'is-family' : ''} ${bgUrl ? 'has-bg' : ''}" style="${cardStyle}">
            <div class="bcv-top">
              <span>${escapeHtml(c.bank || '蓝莓 Bank')} · ${c.isFamily ? '亲情卡' : '储蓄卡'}</span>
              <div style="display:flex;align-items:center;gap:6px;">
                <span>${escapeHtml(c.number || '')}</span>
                <button type="button" class="bare-icon-act bcv-bg-btn" data-cardbg="${escapeAttr(c.id)}" title="更换卡片背景" aria-label="更换卡片背景">
                  <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.4"/><path d="M21 15l-5-5L5 20"/></svg>
                </button>
              </div>
            </div>
            <div class="bcv-bal">${c.unlimited ? '∞ 无限额度' : `¥${Number(c.balance || 0).toFixed(2)}`}</div>
            <div class="bcv-foot">
              <span>${c.isFamily ? `共享对象：${escapeHtml(c.partnerName || '对方')}` : escapeHtml(c.name || '')}</span>
              ${c.isFamily ? `<button type="button" class="mini-btn" data-fmg="${escapeAttr(c.id)}" style="background:rgba(255,255,255,.22);color:#fff;border-color:rgba(255,255,255,.3);">管理亲情卡</button>` : ''}
            </div>
          </div>
        </div>
      `;
      }).join('')}

      <div class="panel">
        <div class="panel-title"><h3>账单流水</h3><span class="hint">${logs.length} 条</span></div>
        <div style="max-height:190px;overflow-y:auto;padding-right:2px;">
          ${logs.length ? logs.slice(0, 15).map((l) => `
            <div class="setting-row">
              <div>
                <div class="sr-label">${escapeHtml(l.reason)}</div>
                <div class="sr-sub">${escapeHtml(l.time)}</div>
              </div>
              <strong>${l.delta >= 0 ? '+' : ''}¥${Number(l.delta).toFixed(2)}</strong>
            </div>
          `).join('') : '<div class="muted">暂无动账记录</div>'}
        </div>
      </div>
    `;

    $('#wAddCardBtn').onclick = () => {
      openModal(`
        <h3>添加银行卡</h3>
        <div class="field"><label>卡名称</label><input id="bcNameInp" value="零花钱专卡"></div>
        <div class="field"><label>发卡行</label><input id="bcBankInp" value="蓝莓 Bank"></div>
        <div class="field"><label>初始余额 (¥)</label><input id="bcAmtInp" type="number" value="500"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="bcSaveBtn">添加</button></div>
      `);
      $('#bcSaveBtn').onclick = () => {
        const bal = Math.max(0, parseFloat($('#bcAmtInp').value) || 0);
        A.state.bankCards.push({
          id: uid('bc'),
          name: $('#bcNameInp').value.trim() || '银行卡',
          bank: $('#bcBankInp').value.trim() || '蓝莓 Bank',
          number: `6222 **** ${String(Math.floor(1000 + Math.random() * 8999))}`,
          balance: bal,
          isFamily: false
        });
        A.state.walletBalance = Number(A.state.walletBalance || 0) + bal;
        A.saveState();
        A.syncAllUI();
        closeModal();
        renderWalletSubView();
      };
    };

    $('#wAddFamilyBtn').onclick = () => {
      const normalBal = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
      if (normalBal <= 500) return toast('普通银行卡可用余额需大于 ¥500 才能开通亲情卡');
      const targets = (A.state.chars || []).filter((c) => !c.contactDeleted && !c.blockedChat);
      if (!targets.length) return toast('请先添加联系人再赠送亲情卡');
      openModal(`
        <h3>赠送亲情卡</h3>
        <div class="field"><label>选择联系人</label>
          <select id="fcTargetSel">${targets.map((c) => `<option value="${escapeAttr(c.id)}">${escapeHtml(c.name)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>附言</label><input id="fcNewNoteInp" placeholder="想买什么直接刷这张卡~"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="fcCreateBtn">送出亲情卡</button></div>
      `);
      $('#fcCreateBtn').onclick = () => {
        const curBal = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
        if (curBal <= 500) return toast('普通银行卡可用余额需大于 ¥500 才能开通亲情卡');
        const cid = $('#fcTargetSel').value;
        const ch = A.getChar(cid);
        if (!ch) return;
        const note = ($('#fcNewNoteInp').value || '').trim() || '想买什么直接刷这张卡~';
        let fc = A.state.bankCards.find((c) => c.isFamily && c.partnerId === ch.id);
        if (!fc) {
          fc = {
            id: uid('fc'),
            isFamily: true,
            name: `${ch.name} · 亲情卡`,
            bank: '亲情共管卡',
            partnerId: ch.id,
            partnerName: ch.name,
            number: `6228 **** ${String(Math.floor(1000 + Math.random() * 8999))}`,
            balance: 0,
            unlimited: false,
            events: []
          };
          A.state.bankCards.unshift(fc);
        } else {
          fc.unlimited = false;
        }
        if (!A.state.chats[ch.id]) A.state.chats[ch.id] = [];
        A.state.chats[ch.id].push({ id: uid('m'), role: 'user', type: 'family_card', content: `[亲情卡] 共管亲情卡 · ${note}`, time: nowHM(), ts: Date.now() });
        A.saveState();
        closeModal();
        renderWalletSubView();
        toast(`已向 ${ch.name} 送出亲情卡`);
      };
    };

    $$('[data-fmg]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const card = A.state.bankCards.find((x) => x.id === b.dataset.fmg);
        if (!card) return;
        const drawManage = () => {
          const normalCards = (A.state.bankCards || []).filter((c) => !c.isFamily);
          const events = Array.isArray(card.events) ? card.events.slice(0, 5) : [];
          openModal(`
            <h3>管理 · ${escapeHtml(card.name)}</h3>
            <div class="simple-card" style="margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span class="muted">共享对象：${escapeHtml(card.partnerName || 'TA')}</span>
                <strong>${card.unlimited ? '∞ 无限额度' : `¥${Number(card.balance || 0).toFixed(2)}`}</strong>
              </div>
            </div>
            <div class="field">
              <label>选择转出银行卡</label>
              ${normalCards.length ? `<select id="fcDepSrcSel">${normalCards.map((c) => `<option value="${escapeAttr(c.id)}">${escapeHtml(c.bank || '蓝莓 Bank')} · ${escapeHtml(c.name || '储蓄卡')}（¥${Number(c.balance || 0).toFixed(2)}）</option>`).join('')}</select>` : '<div class="muted">暂无可用普通储蓄卡</div>'}
            </div>
            <div class="field"><label>存入金额 (¥)</label><input id="fcDepInp" type="number" step="0.01" placeholder="输入金额"></div>
            ${events.length ? `<div style="max-height:110px;overflow-y:auto;margin-bottom:10px;">${events.map((ev) => `<div class="setting-row"><span class="sr-sub">${escapeHtml(ev.desc || '')} · ${escapeHtml(ev.time || '')}</span><strong>${ev.kind === 'spend' ? '-' : '+'}¥${Number(ev.amount || 0).toFixed(2)}</strong></div>`).join('')}</div>` : ''}
            <div class="btn-row" style="justify-content:space-between;">
              <button type="button" class="btn danger" id="fcReleaseBtn">解除亲情卡</button>
              <button type="button" class="btn accent" id="fcDepBtn">从选定卡存入</button>
            </div>
          `);
          $('#fcDepBtn').onclick = () => {
            const v = Math.max(0, Math.round((parseFloat($('#fcDepInp').value) || 0) * 100) / 100);
            if (!v) return toast('请输入存入金额');
            const srcCard = normalCards.find((c) => c.id === $('#fcDepSrcSel')?.value) || normalCards[0];
            if (!srcCard) return toast('请先添加普通储蓄卡');
            if (Number(srcCard.balance || 0) < v) return toast('选定储蓄卡余额不足');
            srcCard.balance = Math.max(0, Number(srcCard.balance || 0) - v);
            card.balance = (Number(card.balance) || 0) + v;
            A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
            if (!Array.isArray(card.events)) card.events = [];
            card.events.unshift({ kind: 'deposit', amount: v, desc: `从「${srcCard.name}」转入`, time: `${monthDay()} ${nowHM()}` });
            A.state.walletLogs.unshift({ id: uid('wl'), delta: -v, reason: `转入亲情卡(${card.partnerName})`, time: `${monthDay()} ${nowHM()}` });
            A.saveState();
            A.syncAllUI();
            drawManage();
            renderWalletSubView();
            toast(`已存入 ¥${v.toFixed(2)}`);
          };
          $('#fcReleaseBtn').onclick = () => {
            askConfirm(`确定解除与「${card.partnerName || '对方'}」的亲情卡吗？`, () => {
              const remain = Number(card.balance || 0);
              if (remain > 0 && normalCards[0]) {
                normalCards[0].balance = Number(normalCards[0].balance || 0) + remain;
                A.state.walletLogs.unshift({ id: uid('wl'), delta: remain, reason: `解除亲情卡退回(${card.partnerName || '对方'})`, time: `${monthDay()} ${nowHM()}` });
              }
              A.state.bankCards = (A.state.bankCards || []).filter((x) => x.id !== card.id);
              A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
              A.saveState();
              A.syncAllUI();
              closeModal();
              renderWalletSubView();
              toast(remain > 0 ? `已解除亲情卡，余额 ¥${remain.toFixed(2)} 已退回储蓄卡` : '已解除亲情卡');
            }, '解除');
          };
        };
        drawManage();
      };
    });

    let pickingBgCardId = '';
    $$('[data-cardbg]', $('#svBody')).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const cid = btn.dataset.cardbg;
        const card = (A.state.bankCards || []).find((x) => x.id === cid);
        if (!card) return;
        openModal(`
          <h3>设置卡片背景 · ${escapeHtml(card.name || (card.isFamily ? '亲情卡' : '储蓄卡'))}</h3>
          <div class="field"><label>图片链接 URL</label><input id="wCardBgUrlInp" placeholder="https://..." value="${escapeAttr(card.bgImage && !card.bgImage.startsWith('data:') ? card.bgImage : '')}"></div>
          <div class="btn-row" style="justify-content:space-between;">
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn" id="wCardBgFileBtn">本地上传</button>
              ${card.bgImage ? '<button type="button" class="btn danger" id="wCardBgClearBtn">恢复默认</button>' : ''}
            </div>
            <button type="button" class="btn accent" id="wCardBgSaveBtn">应用</button>
          </div>
        `);
        $('#wCardBgSaveBtn').onclick = () => {
          card.bgImage = ($('#wCardBgUrlInp').value || '').trim();
          A.saveState();
          closeModal();
          renderWalletSubView();
          toast('卡片背景已更新');
        };
        if ($('#wCardBgClearBtn')) {
          $('#wCardBgClearBtn').onclick = () => {
            delete card.bgImage;
            A.saveState();
            closeModal();
            renderWalletSubView();
            toast('已恢复默认背景');
          };
        }
        $('#wCardBgFileBtn').onclick = () => {
          pickingBgCardId = card.id;
          closeModal();
          const inp = $('#wCardBgFileInp');
          if (inp) { inp.value = ''; inp.click(); }
        };
      };
    });
    if ($('#wCardBgFileInp')) {
      $('#wCardBgFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f || !pickingBgCardId) return;
        const card = (A.state.bankCards || []).find((x) => x.id === pickingBgCardId);
        pickingBgCardId = '';
        if (!card) return;
        const imgUrl = await A.readAndCompressImage(f, 800, 0.85);
        if (!imgUrl) return toast('图片读取失败');
        card.bgImage = imgUrl;
        A.saveState();
        renderWalletSubView();
        toast('卡片背景已更新');
      };
    }

    $$('.bcv-swipe-wrap', $('#svBody')).forEach((wrap) => {
      const cardEl = wrap.querySelector('.bank-card-visual');
      if (!cardEl) return;
      let startX = 0;
      let startY = 0;
      let moved = false;
      cardEl.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        startX = e.clientX;
        startY = e.clientY;
        moved = false;
      });
      cardEl.addEventListener('pointerup', (e) => {
        if (e.target.closest('button')) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) < Math.abs(dy) * 1.2) return;
        if (dx < -34) {
          moved = true;
          $$('.bcv-swipe-wrap.swiped', $('#svBody')).forEach((w) => { if (w !== wrap) w.classList.remove('swiped'); });
          wrap.classList.add('swiped');
        } else if (dx > 22 && wrap.classList.contains('swiped')) {
          moved = true;
          wrap.classList.remove('swiped');
        }
      });
      cardEl.addEventListener('click', (e) => {
        if (moved) { moved = false; e.stopPropagation(); return; }
        if (wrap.classList.contains('swiped') && !e.target.closest('button')) {
          wrap.classList.remove('swiped');
        }
      });
    });

    $$('[data-carddel]', $('#svBody')).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const cid = btn.dataset.carddel;
        const card = (A.state.bankCards || []).find((x) => x.id === cid);
        if (!card) return;
        const remain = Number(card.balance || 0);
        const others = (A.state.bankCards || []).filter((x) => x.id !== cid && !x.isFamily);
        const cardLabel = `${card.bank || '蓝莓 Bank'} · ${card.name || (card.isFamily ? '亲情卡' : '储蓄卡')}`;
        if (!card.isFamily && others.length === 0) {
          return toast('至少保留一张普通储蓄卡');
        }
        if (remain > 0 && others.length > 0) {
          openModal(`
            <h3>删除卡片前转移余额</h3>
            <div class="muted" style="margin-bottom:10px;">「${escapeHtml(cardLabel)}」当前还有 <b>¥${remain.toFixed(2)}</b>，删除前请先将钱转入其他银行卡。</div>
            <div class="field">
              <label>选择转入目标银行卡</label>
              <select id="wDelTargetSel">
                ${others.map((o) => `<option value="${escapeAttr(o.id)}">${escapeHtml(o.bank || '蓝莓 Bank')} · ${escapeHtml(o.name || '储蓄卡')}（¥${Number(o.balance || 0).toFixed(2)}）</option>`).join('')}
              </select>
            </div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn" id="wDelCancelBtn">取消</button>
              <button type="button" class="btn danger" id="wDelConfirmBtn">转入并删除</button>
            </div>
          `);
          $('#wDelCancelBtn').onclick = () => {
            closeModal();
            const w = $(`[data-cardwrap="${cid}"]`, $('#svBody'));
            if (w) w.classList.remove('swiped');
          };
          $('#wDelConfirmBtn').onclick = () => {
            const targetId = $('#wDelTargetSel')?.value;
            const target = others.find((o) => o.id === targetId) || others[0];
            if (!target) return;
            target.balance = Number((Number(target.balance || 0) + remain).toFixed(2));
            A.state.walletLogs.unshift({
              id: uid('wl'),
              delta: 0,
              reason: `销卡余额转入「${target.name || target.bank}」(¥${remain.toFixed(2)})`,
              time: `${monthDay()} ${nowHM()}`
            });
            A.state.bankCards = (A.state.bankCards || []).filter((x) => x.id !== cid);
            A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
            A.saveState();
            A.syncAllUI();
            closeModal();
            renderWalletSubView();
            toast(`已将 ¥${remain.toFixed(2)} 转入「${target.name || target.bank}」并删除卡片`);
          };
          return;
        }
        askConfirm(`确定删除「${cardLabel}」吗？`, () => {
          A.state.bankCards = (A.state.bankCards || []).filter((x) => x.id !== cid);
          A.state.walletBalance = (A.state.bankCards || []).reduce((s, c) => s + (c.isFamily ? 0 : (parseFloat(c.balance) || 0)), 0);
          A.saveState();
          A.syncAllUI();
          renderWalletSubView();
          toast('已删除卡片');
        }, '删除');
      };
    });
  }

  let selectedScheduleISO = dateISO();

  function buildCharCalWeekHtml(selectedIso, ch) {
    const baseDate = selectedIso ? new Date(selectedIso + 'T00:00:00') : new Date();
    const y = baseDate.getFullYear();
    const m = baseDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const wNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    const now = new Date();
    const todayIso = dateISO(now);
    const allSched = A.state.schedules || [];
    const days = [];
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(y, m, dayNum);
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      const evtCnt = Math.min(3, allSched.filter((s) => (!ch || !s.charId || s.charId === ch.id) && (s.date || todayIso) === iso).length);
      days.push({
        iso,
        num: String(dayNum).padStart(2, '0'),
        lbl: wNames[d.getDay()],
        isToday: iso === todayIso,
        isSelected: iso === (selectedIso || todayIso),
        evtCnt
      });
    }
    const brandName = (ch?.name || 'Daily').slice(0, 8);
    return `
      <div class="char-cal-capsule-bar">
        <div class="char-cal-prefix">
          <span class="char-cal-handle">${escapeHtml(brandName)}@</span>
          <span class="char-cal-sub">Daily life</span>
        </div>
        <div class="char-cal-days-scroll" id="charWeekGrid">
          ${days.map((d) => `
            <button type="button" class="char-cal-day ${d.isSelected ? 'is-selected' : ''} ${d.isToday ? 'is-today' : ''}" data-week-iso="${d.iso}">
              <span class="ccd-lbl">${d.lbl}</span>
              <span class="ccd-num">${d.num}</span>
              ${d.evtCnt ? `<span class="ccd-dots">${'<i></i>'.repeat(d.evtCnt)}</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  let scheduleScrollLeft = 0;

  function renderScheduleSubView(opts = {}) {
    const ch = A.getActiveChar();
    $('#svTitleMain').textContent = ch ? `${ch.name} · 日程` : '角色日程';
    $('#svTitleSub').textContent = 'CHAR SCHEDULE';
    $('#svRightActions').innerHTML = '';

    if (opts.date) selectedScheduleISO = opts.date;
    const targetDate = selectedScheduleISO || dateISO();
    const todayStr = dateISO();
    if (typeof A.autoTickExpiredSchedules === 'function') A.autoTickExpiredSchedules(true);
    const rawList = (A.state.schedules || []).filter((s) => (!ch || !s.charId || s.charId === ch.id) && (s.date || todayStr) === targetDate);
    const list = [...rawList].sort((a, b) => {
      const ta = String(a.time || '').match(/(\d{1,2}):(\d{2})/);
      const tb = String(b.time || '').match(/(\d{1,2}):(\d{2})/);
      const va = ta ? (Number(ta[1]) * 60 + Number(ta[2])) : 9999;
      const vb = tb ? (Number(tb[1]) * 60 + Number(tb[2])) : 9999;
      return va - vb;
    });
    const isPastDay = targetDate < todayStr;
    const isFutureDay = targetDate > todayStr;
    const calActionLabel = isPastDay ? '回顾当日安排' : (isFutureDay ? '查看当日计划' : '查看今日安排');
    const calEmptySub = isPastDay ? '当日暂无记录' : (isFutureDay ? '当日暂无计划' : '今日暂无日程');

    $('#svBody').innerHTML = `
      <div class="char-cal-host char-cal-week-host" id="charCalWeekCard">
        ${buildCharCalWeekHtml(targetDate, ch)}
      </div>

      <div class="cal-selected-banner">
        <div>
          <div style="font-size:13px;font-weight:700;color:var(--ink);">${escapeHtml(targetDate)}${targetDate === todayStr ? ' · 今天' : ''}</div>
          <div class="muted">${list.length ? `共 ${list.length} 项安排` : calEmptySub}</div>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="mini-btn accent" id="schAiGenBtn">${calActionLabel}</button>
          <button type="button" class="mini-btn" id="schAddBtn">+ 手动添加</button>
        </div>
      </div>

      ${list.length ? `
        <div class="sched-timeline-list">
          ${list.map((s, sIdx) => `
            <div class="sched-tl-card" style="--sch-i:${Math.min(sIdx, 6)};">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                  <button type="button" class="sched-chk-pill ${s.done ? 'done' : ''}" data-schtog="${s.id}">${s.done ? '✓' : '○'}</button>
                  <span style="font-size:12px;font-weight:600;font-family:ui-monospace,monospace;">${escapeHtml(s.time || nowHM())}</span>
                </div>
                <div style="font-size:13px;font-weight:700;${s.done ? 'text-decoration:line-through;opacity:.55;' : ''}">${escapeHtml(s.title)}</div>
                ${s.note ? `<div class="muted" style="margin-top:2px;">${escapeHtml(s.note)}</div>` : ''}
              </div>
              <button type="button" class="bare-del-btn" data-schdel="${s.id}">${ICONS.trash}</button>
            </div>
          `).join('')}
        </div>
      ` : `<div class="empty">${calEmptySub}，可点击「${calActionLabel}」或「+ 手动添加」</div>`}
    `;

    const grid = $('#charWeekGrid');
    if (grid) {
      if (opts.preserveScroll && scheduleScrollLeft > 0) {
        grid.scrollLeft = scheduleScrollLeft;
      } else {
        const activeDay = grid.querySelector('.char-cal-day.is-selected');
        if (activeDay) {
          requestAnimationFrame(() => {
            const left = activeDay.offsetLeft - grid.clientWidth / 2 + activeDay.offsetWidth / 2;
            grid.scrollTo({ left: Math.max(0, left), behavior: 'auto' });
          });
        }
      }
      grid.onscroll = () => { scheduleScrollLeft = grid.scrollLeft; };
      $$('[data-week-iso]', grid).forEach((el) => {
        el.onclick = () => {
          scheduleScrollLeft = grid.scrollLeft;
          selectedScheduleISO = el.dataset.weekIso;
          renderScheduleSubView({ date: selectedScheduleISO, preserveScroll: true });
        };
      });
    }

    $('#schAddBtn').onclick = () => {
      openModal(`
        <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px;">
          <h3 style="margin:0;">添加日程</h3>
          <span class="muted" style="font-size:10.5px;font-family:ui-monospace,monospace;">${escapeHtml(targetDate)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;">
          <input id="schTimeInp" type="time" value="${nowHM()}" class="sched-time-compact" style="border:1px solid var(--line);background:var(--card-2);color:var(--ink);">
          <input id="schTitleInp" placeholder="行程内容" style="flex:1;min-width:0;height:28px;padding:0 8px;border:1px solid var(--line);border-radius:8px;background:var(--card-2);font-size:12px;">
        </div>
        <div class="field"><label>补充备注</label><input id="schNoteInp" placeholder="可选"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="schSaveBtn">添加</button></div>
      `);
      $('#schSaveBtn').onclick = () => {
        const title = $('#schTitleInp').value.trim();
        if (!title) return toast('请填写行程内容');
        A.state.schedules.unshift({
          id: uid('sch'),
          charId: ch?.id || '',
          date: targetDate,
          time: $('#schTimeInp').value || nowHM(),
          title,
          note: $('#schNoteInp').value.trim(),
          done: false
        });
        A.saveState();
        closeModal();
        renderScheduleSubView({ date: targetDate });
      };
    };

    $('#schAiGenBtn').onclick = async () => {
      if (!ch) return toast('请先创建角色');
      const ctrl = A.toggleAiTask('schedule_gen');
      if (!ctrl) return;
      toast('正在生成日程安排…');
      try {
        const curHm = nowHM();
        const isToday = targetDate === todayStr;
        const nightHint = Math.random() < 0.20 ? '（特别提示：今晚深夜/凌晨时段可自然安排 1~2 条偏私密、夜游、失眠或深夜独处的夜间行程。）' : '';
        const instruction = isToday
          ? `今天是 ${todayStr}，当前现实时间是 ${curHm}。请为 ${ch.name} 生成仅限今天（${todayStr}）当日从当前时间（${curHm}）往后到今晚睡前（23:59前）的日程安排（只生成今天 ${curHm} 及之后的安排，绝对不要生成明天、次日或任何跨天日程，也不要生成已经过去的旧时间段；按时间从早到晚严格递增排列 4~6 条）。${nightHint}严格返回 JSON 数组（不要 markdown 说明），每项包含 time（如 "15:30"，必须 >= ${curHm} 且 <= 23:59）、title（8字内）、note（25字内）：[{"time":"15:30","title":"事项标题","note":"简短备注"}]。`
          : `今天是 ${todayStr}，请结合 ${ch.name} 的人设与生活作息，为 ${targetDate} 构思 4~6 条从早到晚按时间递增排列的当日安排。严格返回 JSON 数组（不要 markdown 说明），每项包含 time（如 "09:30"）、title（8字内）、note（25字内）：[{"time":"09:30","title":"事项标题","note":"简短备注"}]。`;
        const sys = A.buildCharSystemPrompt(ch, instruction, '', ch.id, { skipChatProtocol: true });
        const res = await A.callAI(sys, [{ role: 'user', content: instruction }], 900, { signal: ctrl.signal });
        if (res.aborted) return;
        if (res.ok && res.text) {
          let parsedList = null;
          try {
            const jm = res.text.match(/\[[\s\S]*\]/);
            if (jm) {
              const arr = JSON.parse(jm[0]);
              if (Array.isArray(arr) && arr.length) parsedList = arr;
            }
          } catch (_) {}
          if (parsedList) {
            parsedList.slice(0, 6).reverse().forEach((it) => {
              const timeStr = String(it?.time || '').replace(/[^\d:：]/g, '').replace('：', ':').slice(0, 5) || curHm;
              const title = String(it?.title || '').trim() || '当日安排';
              const note = String(it?.note || '').trim();
              A.state.schedules.unshift({
                id: uid('sch'),
                charId: ch.id,
                date: targetDate,
                time: timeStr,
                title,
                note,
                done: false
              });
            });
          } else {
            res.text.split(/\n+/).forEach((line) => {
              const ps = line.split(/[｜|]/);
              if (ps.length >= 2) {
                A.state.schedules.unshift({
                  id: uid('sch'),
                  charId: ch.id,
                  date: targetDate,
                  time: ps[0].replace(/[^\d:]/g, '').slice(0, 5) || curHm,
                  title: ps[1].trim(),
                  note: (ps[2] || '').trim(),
                  done: false
                });
              }
            });
          }
          A.saveState();
          renderScheduleSubView({ date: targetDate });
        } else {
          toast(res.error || '请先配置 API');
        }
      } finally {
        A.clearAiTask('schedule_gen', ctrl);
      }
    };

    $$('[data-schtog]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        const s = A.state.schedules.find((x) => x.id === b.dataset.schtog);
        if (s) { s.done = !s.done; A.saveState(); renderScheduleSubView({ date: targetDate }); }
      };
    });
    $$('[data-schdel]', $('#svBody')).forEach((b) => {
      b.onclick = () => {
        A.state.schedules = A.state.schedules.filter((x) => x.id !== b.dataset.schdel);
        A.saveState();
        renderScheduleSubView({ date: targetDate });
      };
    });
  }

  function renderDiarySubView() {
    $('#svTitleMain').textContent = 'Char 日记';
    $('#svTitleSub').textContent = 'PRIVATE NOTEBOOK';
    $('#svRightActions').innerHTML = '';

    const ch = A.getActiveChar();
    const list = A.state.diaries || [];
    const authors = [...new Set(list.map((d) => d.author).filter(Boolean))];
    const curAuthor = window._diaryFilterAuthor || '全部';
    const shown = curAuthor === '全部' ? list : list.filter((d) => d.author === curAuthor);

    $('#svBody').innerHTML = `
      <div class="dy-notebook-shell">
        <div class="dy-cover-card">
          <div class="dy-cover-spine" aria-hidden="true"></div>
          <div class="dy-cover-main">
            <div class="dy-cover-kicker">PRIVATE NOTEBOOK · ${String(list.length).padStart(2, '0')} ENTRIES</div>
            <div class="dy-cover-title">${escapeHtml(ch ? `${ch.name} 的私密笔记` : '角色私密手记')}</div>
            <div class="dy-cover-sub">${escapeHtml(ch?.role || '不曾说出口的心事与日常碎片')}</div>
            <div class="dy-cover-foot">
              <span class="dy-cover-tag">${ch ? `@${escapeHtml(ch.name)}` : '未选角色'}</span>
              <button type="button" class="dy-gen-pill" id="dyGenBtn">翻看 TA 的小本本</button>
            </div>
          </div>
        </div>

        ${authors.length > 1 ? `
          <div class="dy-filter-bar">
            ${['全部', ...authors].map((a) => `<button type="button" class="dy-chip ${curAuthor === a ? 'active' : ''}" data-dyauthor="${escapeAttr(a)}">${escapeHtml(a)}</button>`).join('')}
          </div>
        ` : ''}

        <div class="dy-stream">
          ${shown.length ? shown.map((d, idx) => {
            const parts = String(d.date || '').trim().split(/\s+/);
            const datePart = parts[0] || monthDay();
            const timePart = parts[1] || '';
            const noStr = String(shown.length - idx).padStart(2, '0');
            return `
              <article class="dy-entry-sheet" data-dyopen="${escapeAttr(d.id)}" style="--dy-i:${Math.min(idx, 6)};cursor:pointer;">
                <div class="dy-sheet-head">
                  <div class="dy-sheet-meta">
                    <span class="dy-sheet-no">NO.${noStr}</span>
                    <span class="dy-sheet-date">${escapeHtml(datePart)}</span>
                    ${timePart ? `<span class="dy-sheet-time">${escapeHtml(timePart)}</span>` : ''}
                  </div>
                  <div class="dy-sheet-acts">
                    <span class="dy-sheet-author">${escapeHtml(d.author || ch?.name || 'TA')}</span>
                    <button type="button" class="bare-del-btn" data-dydel="${escapeAttr(d.id)}" aria-label="删除">${ICONS.trash}</button>
                  </div>
                </div>
                <div class="dy-sheet-title">${escapeHtml(d.title || '日常记录')}</div>
                <div class="dy-sheet-ruled">
                  <div class="dy-sheet-body">${escapeHtml(d.content || '')}</div>
                </div>
                <div class="dy-sheet-foot">
                  <span>PRIVATE ENTRY · 点击查看全文</span>
                  <span>${String(d.content || '').length} 字</span>
                </div>
              </article>
            `;
          }).join('') : `
            <div class="dy-empty-sheet">
              <div class="dy-empty-mark">NOTEBOOK</div>
              <div class="dy-empty-ttl">这一页还空着</div>
              <div class="dy-empty-sub">点击上方「翻看 TA 的小本本」，悄悄读一篇今天写下的心事</div>
            </div>
          `}
        </div>
      </div>
    `;

    $$('[data-dyauthor]', $('#svBody')).forEach((btn) => {
      btn.onclick = () => {
        window._diaryFilterAuthor = btn.dataset.dyauthor;
        renderDiarySubView();
      };
    });

    if ($('#dyGenBtn')) {
      $('#dyGenBtn').onclick = async () => {
        const targetChar = A.getActiveChar();
        if (!targetChar) return toast('请先创建角色');
        const ctrl = A.toggleAiTask('diary_gen');
        if (!ctrl) {
          const oldFlip = $('#dyFlipOverlay');
          if (oldFlip) oldFlip.remove();
          return;
        }
        const host = $('#phoneScreen') || document.body;
        const oldFlip = $('#dyFlipOverlay');
        if (oldFlip) oldFlip.remove();
        const flipOv = document.createElement('div');
        flipOv.id = 'dyFlipOverlay';
        flipOv.className = 'dy-flip-overlay';
        flipOv.innerHTML = `
          <div class="dy-flip-book">
            <div class="dy-flip-base">
              <div class="dy-flip-lines"><i></i><i></i><i></i><i></i></div>
              <div class="dy-flip-cap">${escapeHtml(targetChar.name)}</div>
            </div>
            <div class="dy-flip-leaf">
              <span>PRIVATE</span>
              <strong>${escapeHtml(targetChar.name)} 的日记</strong>
            </div>
          </div>
        `;
        host.appendChild(flipOv);
        setTimeout(() => { if (flipOv.parentNode) flipOv.remove(); }, 920);
        toast('正在翻看 TA 的小本本…');
        try {
          const u = A.getCurrentUser();
          const sys = A.buildCharSystemPrompt(targetChar, '请用第一人称写一篇今天的私密日记。只写日记标题与正文，不要输出任何微信格式（如 >>> / @@ / [标签]），也不要在标题或正文开头重复写日期或时间。', '', targetChar.id, { skipChatProtocol: true });
          let streamDiaryId = '';
          let streamStarted = false;
          const res = await A.callAI(sys, [{ role: 'user', content: `请用第一人称写一篇今天的私密日记：第1行只写简洁标题（不要带日期、时间、#号），空一行后写正文（120~260字，自然写完不要中途截断），可以提到和「${u.name}」相处的心情。` }], 900, {
            signal: ctrl.signal,
            pxAnim: false,
            onStream: (accText) => {
              const cleaned = String(accText || '').replace(/<thinking>[\s\S]*?<\/thinking>/gi, '').replace(/<thinking>[\s\S]*$/gi, '').trim();
              if (!cleaned) return;
              if (!streamStarted) {
                streamStarted = true;
                if (flipOv.parentNode) flipOv.remove();
                streamDiaryId = uid('dy');
                A.state.diaries.unshift({ id: streamDiaryId, author: targetChar.name, date: `${monthDay()} ${nowHM()}`, title: '正在落笔…', content: '' });
              }
              const parts = cleaned.split('\n').map((x) => x.trim()).filter(Boolean);
              const dObj = A.state.diaries.find((x) => x.id === streamDiaryId);
              if (dObj && parts.length) {
                dObj.title = parts.length > 1 ? parts[0].replace(/^[#*\s]+/, '') : `${monthDay()} 随记`;
                dObj.content = (parts.length > 1 ? parts.slice(1) : parts).join('\n');
                const bodyEl = $('#svBody .dy-paper-card .dy-paper-body');
                const titleEl = $('#svBody .dy-paper-card .dy-paper-title');
                if (bodyEl && titleEl) {
                  titleEl.textContent = dObj.title;
                  bodyEl.textContent = dObj.content;
                } else {
                  renderDiarySubView();
                }
              }
            }
          });
          if (res.aborted) return;
          if (res.ok && res.text) {
            const rawText = String(res.text || '')
              .replace(/>>>[\s\S]*$/g, '')
              .replace(/\[(?:WRITE_DIARY|SET_MOOD|POST_MOMENT|POST_INS|PRIVATE_EVAL|SCHEDULE_EVENT|PHONE_ACT|PHONE_PEEK|PAT|CALLME|VOICEMSG)(?::[^\]]*)?\]/gi, '')
              .trim();
            const lines = rawText.split('\n').map((x) => x.trim()).filter(Boolean);
            const cleanDatePrefix = (s) => String(s || '')
              .replace(/^[#*\s]+/, '')
              .replace(/^(?:\d{4}[-/年])?\d{1,2}[-/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2})?(?:\s*[·｜|\-—:：]\s*|\s+)/, '')
              .trim();
            let title = lines.length > 1 ? cleanDatePrefix(lines[0]) : `${monthDay()} 随记`;
            if (!title) title = `${monthDay()} 随记`;
            let bodyLines = lines.length > 1 ? lines.slice(1) : lines;
            if (bodyLines.length && /^(?:\d{4}[-/年])?\d{1,2}[-/月]\d{1,2}日?(?:\s+\d{1,2}:\d{2})?(?:\s+星期[一二三四五六日天])?$/i.test(bodyLines[0])) {
              bodyLines = bodyLines.slice(1);
            }
            const content = bodyLines.join('\n').trim() || rawText;
            const existing = streamDiaryId ? A.state.diaries.find((x) => x.id === streamDiaryId) : null;
            if (existing) {
              existing.title = title;
              existing.content = content;
            } else {
              A.state.diaries.unshift({ id: uid('dy'), author: targetChar.name, date: `${monthDay()} ${nowHM()}`, title, content });
            }
            A.saveState();
            renderDiarySubView();
          } else {
            if (streamDiaryId) A.state.diaries = A.state.diaries.filter((x) => x.id !== streamDiaryId);
            toast(res.error || '请先配置 API');
          }
        } finally {
          A.clearAiTask('diary_gen', ctrl);
        }
      };
    }

    $$('[data-dyopen]', $('#svBody')).forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest('[data-dydel]')) return;
        const d = (A.state.diaries || []).find((x) => x.id === card.dataset.dyopen);
        if (!d) return;
        const parts = String(d.date || '').trim().split(/\s+/);
        const datePart = parts[0] || monthDay();
        const timePart = parts[1] || '';
        const bodyTxt = String(d.content || '');
        openModal(`
          <div class="dy-modal-wrap">
            <div class="dy-modal-topbar">
              <div class="dy-modal-date-row">
                <span class="dy-sheet-no">PRIVATE</span>
                <span class="dy-modal-date">${escapeHtml(datePart)}${timePart ? ` · ${escapeHtml(timePart)}` : ''}</span>
              </div>
              <span class="dy-modal-author">${escapeHtml(d.author || ch?.name || 'TA')}</span>
            </div>
            <h3 class="dy-modal-title">${escapeHtml(d.title || '日常记录')}</h3>
            <div class="dy-modal-paper">
              <div class="dy-modal-content">${escapeHtml(bodyTxt)}</div>
            </div>
            <div class="dy-modal-foot">
              <span class="dy-modal-count">${bodyTxt.length} 字</span>
            </div>
          </div>
        `, false, 'diary');
      };
    });

    $$('[data-dydel]', $('#svBody')).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        A.state.diaries = A.state.diaries.filter((x) => x.id !== b.dataset.dydel);
        A.saveState();
        renderDiarySubView();
      };
    });
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
  }

  let memStudioTab = 'overview';

  function renderMemoryStudioSubView() {
    const ch = A.getActiveChar();
    const u = A.getCurrentUser();
    const svBody = $('#svBody');
    const svTopbar = $('#svTopbar');
    const svFooter = $('#svFooter');
    if (svTopbar) svTopbar.style.display = 'none';
    if (svFooter) svFooter.innerHTML = '';
    svBody.classList.add('chat-mode');

    const pxMemIcons = {
      chip: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="3" width="6" height="6" fill="none" stroke="currentColor" stroke-width="1"/><rect x="5" y="5" width="2" height="2"/><rect x="1" y="4" width="2" height="1"/><rect x="1" y="7" width="2" height="1"/><rect x="9" y="4" width="2" height="1"/><rect x="9" y="7" width="2" height="1"/><rect x="4" y="1" width="1" height="2"/><rect x="7" y="1" width="1" height="2"/><rect x="4" y="9" width="1" height="2"/><rect x="7" y="9" width="1" height="2"/></svg>',
      heart: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="2" width="3" height="2"/><rect x="7" y="2" width="3" height="2"/><rect x="1" y="4" width="10" height="2"/><rect x="2" y="6" width="8" height="2"/><rect x="4" y="8" width="4" height="2"/><rect x="5" y="10" width="2" height="1"/></svg>',
      floppy: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="1" width="9" height="10"/><rect x="3" y="1" width="5" height="3" fill="var(--card)"/><rect x="3" y="6" width="6" height="4" fill="var(--card)"/></svg>',
      spark: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="1" width="2" height="2"/><rect x="5" y="9" width="2" height="2"/><rect x="1" y="5" width="2" height="2"/><rect x="9" y="5" width="2" height="2"/><rect x="4" y="4" width="4" height="4"/></svg>',
      pin: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="1" width="6" height="2"/><rect x="4" y="3" width="4" height="4"/><rect x="2" y="6" width="8" height="1"/><rect x="5" y="7" width="2" height="4"/></svg>',
      book: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1" width="8" height="10" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="3" width="4" height="1"/><rect x="4" y="5" width="4" height="1"/><rect x="4" y="7" width="3" height="1"/></svg>',
      trash: '<svg class="mem-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="1"/><rect x="2" y="2" width="8" height="1"/><rect x="3" y="3" width="6" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="5" y="5" width="1" height="4"/><rect x="7" y="5" width="1" height="4"/></svg>'
    };

    if (!ch) {
      svBody.innerHTML = `<div class="mem-studio-page"><div class="mem-top-bar"><button type="button" class="mem-px-btn" id="memBackBtn">&lt; 返回</button><div class="mem-top-title">${pxMemIcons.chip} MEMORY.ROM</div><span></span></div><div class="empty">请先在档案中创建角色</div></div>`;
      if ($('#memBackBtn')) $('#memBackBtn').onclick = () => A.closeSubView();
      return;
    }

    if (!A.state.chatSettings) A.state.chatSettings = {};
    if (!A.state.chatSettings[ch.id]) {
      A.state.chatSettings[ch.id] = { longMemory: false, longMemEvery: 20, memoryDays: 30, summary: '', summaryArchives: [] };
    }
    if (!Array.isArray(A.state.memories)) A.state.memories = [];
    const cs = A.state.chatSettings[ch.id];
    if (!Array.isArray(cs.summaryArchives)) cs.summaryArchives = [];
    if (!['overview', 'fragments', 'archives', 'sync'].includes(memStudioTab)) memStudioTab = 'overview';

    const getCharMems = () => A.state.memories.filter((m) => !m.charId || m.charId === ch.id);
    const getCrossCounts = () => ({
      wx: (A.state.chats?.[ch.id] || []).filter((m) => m && !m.recalled && !m.hiddenFromUser && m.type !== 'system_inner').length,
      sms: (A.state.smsMessages || []).filter((s) => s && s.type !== 'typing' && s.peerId === ch.id).length,
      ins: (A.state.insDms?.[ch.id] || A.state.insData?.dms?.[ch.id] || []).length,
      dc: (A.state.discordDms?.[ch.id] || []).length,
      off: (A.state.offlineScenes || []).filter((s) => s && (s.charId === ch.id || (Array.isArray(s.participantIds) && s.participantIds.includes(ch.id)) || (Array.isArray(s.guestIds) && s.guestIds.includes(ch.id)))).length,
      lt: (A.state.letters || []).filter((l) => l && (l.fromId === ch.id || l.toId === ch.id)).length
    });

    const catList = ['全部', '约定', '喜好', '雷区', '心动', '日常'];
    let fragCat = window._memFragCat || '全部';
    let fragQ = window._memFragQ || '';

    const drawShell = () => {
      const charMems = getCharMems();
      const pinnedCnt = charMems.filter((m) => m.pinned).length;
      const counts = getCrossCounts();
      const totalEvents = counts.wx + counts.sms + counts.ins + counts.dc + counts.off + counts.lt;
      const sumTxt = String(cs.summary || '').trim();
      const maxMemCap = 40;
      const fillRatio = Math.min(10, Math.max(1, Math.round(((charMems.length + (sumTxt ? 4 : 0)) / maxMemCap) * 10)));
      const memSlots = Array.from({ length: 10 }, (_, i) => `<i class="${i < fillRatio ? 'on' : ''}"></i>`).join('');

      svBody.innerHTML = `
        <div class="mem-studio-page">
          <div class="mem-top-bar">
            <button type="button" class="mem-px-btn" id="memBackBtn" aria-label="返回">&lt; 返回</button>
            <div class="mem-top-title">${pxMemIcons.chip}<span>MEMORY.OS</span></div>
            <button type="button" class="mem-px-btn accent" id="memQuickSyncBtn">${pxMemIcons.spark} 同步记忆</button>
          </div>

          <div class="mem-rom-card">
            <div class="mem-rom-head">
              <div class="mem-rom-av">${A.avatarHtml(ch)}</div>
              <div class="mem-rom-meta">
                <div class="mem-rom-name">${escapeHtml(ch.name)} · 卡带档案</div>
                <div class="mem-rom-sub">刻痕 ${charMems.length} 条 · 置顶 ${pinnedCnt} · 归档 ${cs.summaryArchives.length}</div>
              </div>
              <span class="mem-rom-badge">${cs.longMemory ? 'AUTO ON' : 'MANUAL'}</span>
            </div>
            <div class="mem-rom-gauge">
              <span class="mem-gauge-lbl">RAM</span>
              <div class="mem-gauge-cells">${memSlots}</div>
              <span class="mem-gauge-val">${totalEvents} EVT</span>
            </div>
          </div>

          <div class="mem-px-tabs">
            <button type="button" class="mem-px-tab ${memStudioTab === 'overview' ? 'active' : ''}" data-memtab="overview">记忆手记</button>
            <button type="button" class="mem-px-tab ${memStudioTab === 'fragments' ? 'active' : ''}" data-memtab="fragments">刻痕记忆</button>
            <button type="button" class="mem-px-tab ${memStudioTab === 'archives' ? 'active' : ''}" data-memtab="archives">时间胶囊</button>
            <button type="button" class="mem-px-tab ${memStudioTab === 'sync' ? 'active' : ''}" data-memtab="sync">同步策略</button>
          </div>

          <div id="memStudioBody" class="mem-studio-body"></div>
        </div>
      `;

      $('#memBackBtn').onclick = () => A.closeSubView();
      $$('[data-memtab]', svBody).forEach((b) => {
        b.onclick = () => {
          memStudioTab = b.dataset.memtab;
          drawShell();
        };
      });
      $('#memQuickSyncBtn').onclick = async () => {
        if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API');
        toast('正在整理全平台记忆手记…');
        await A.maybeAutoSyncCrossPlatformSummary(ch, cs, { force: true });
        A.saveState();
        drawShell();
        toast('记忆手记已同步整理');
      };

      drawTabContent(charMems, counts, sumTxt);
    };

    const drawTabContent = (charMems, counts, sumTxt) => {
      const host = $('#memStudioBody', svBody);
      if (!host) return;

      if (memStudioTab === 'overview') {
        const previewCross = typeof A.buildCharCrossPlatformRawLines === 'function'
          ? A.buildCharCrossPlatformRawLines(ch, u, ch.id, { wxMax: 4, smsMax: 3, insMax: 3, dcMax: 3, offMax: 4, letterMax: 2 }).slice(-6)
          : [];
        host.innerHTML = `
          <div class="mem-px-box">
            <div class="mem-px-box-hd">
              <span>${pxMemIcons.floppy} 当前统一记忆摘要（角色实时读取）</span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="mem-px-btn" id="memEditSummaryBtn">编辑</button>
                <button type="button" class="mem-px-btn" id="memSealArcBtn">封存胶囊</button>
              </div>
            </div>
            <div class="mem-px-summary" id="memSummaryBox">${sumTxt ? escapeHtml(sumTxt) : '<span class="mem-px-empty">暂无记忆手记，点击右上角「同步记忆」可自动聚合微信/短信/INS/Discord/线下/信件记录生成。</span>'}</div>
            <div class="mem-px-statline">
              <span>字符 ${sumTxt.length}/520</span>
              <span>上次同步节点 ${Number(cs._lastCrossSyncTotal || 0)} 条互动</span>
            </div>
          </div>

          <div class="mem-px-box">
            <div class="mem-px-box-hd">
              <span>${pxMemIcons.chip} 全平台记忆采集源</span>
              <span class="mem-px-mono">6-CH SYNC</span>
            </div>
            <div class="mem-px-src-grid">
              <div class="mem-px-src-cell"><b>微信</b><span>${counts.wx}</span></div>
              <div class="mem-px-src-cell"><b>短信</b><span>${counts.sms}</span></div>
              <div class="mem-px-src-cell"><b>INS</b><span>${counts.ins}</span></div>
              <div class="mem-px-src-cell"><b>Discord</b><span>${counts.dc}</span></div>
              <div class="mem-px-src-cell"><b>线下</b><span>${counts.off}</span></div>
              <div class="mem-px-src-cell"><b>信件</b><span>${counts.lt}</span></div>
            </div>
            ${previewCross.length ? `
              <div class="mem-px-feed">
                ${previewCross.map((x) => `<div class="mem-px-feed-row"><i>[${escapeHtml(x.tag)}]</i><span>${escapeHtml(x.who)}：${escapeHtml(x.text)}</span></div>`).join('')}
              </div>
            ` : ''}
          </div>
        `;

        $('#memEditSummaryBtn').onclick = () => {
          openModal(`
            <h3>编辑记忆手记</h3>
            <div class="field"><textarea id="memEditSumArea" rows="6">${escapeHtml(cs.summary || '')}</textarea></div>
            <div class="btn-row" style="justify-content:flex-end;">
              <button type="button" class="btn accent" id="memEditSumSave">保存</button>
            </div>
          `);
          $('#memEditSumSave').onclick = () => {
            cs.summary = ($('#memEditSumArea')?.value || '').trim();
            A.saveState();
            closeModal();
            drawShell();
            toast('记忆手记已更新');
          };
        };

        $('#memSealArcBtn').onclick = () => {
          if (!sumTxt) return toast('当前摘要为空');
          cs.summaryArchives.unshift({ time: `${monthDay()} ${nowHM()}`, text: sumTxt, pinned: false, tag: '手动封存' });
          A.saveState();
          drawShell();
          toast('已封存到时间胶囊');
        };
        return;
      }

      if (memStudioTab === 'fragments') {
        const filtered = charMems.filter((m) => {
          const catOk = fragCat === '全部' || (m.cat || '日常') === fragCat;
          const q = fragQ.trim().toLowerCase();
          const qOk = !q || String(m.text || m.content || '').toLowerCase().includes(q) || String(m.cat || '').toLowerCase().includes(q);
          return catOk && qOk;
        });

        host.innerHTML = `
          <div class="mem-px-toolbar">
            <input type="text" class="mem-px-inp" id="memFragSearchInp" value="${escapeAttr(fragQ)}" placeholder="检索刻痕关键词…">
            <button type="button" class="mem-px-btn accent" id="memAddFragBtn">+ 刻录</button>
            <button type="button" class="mem-px-btn" id="memAiExtractFragBtn">${pxMemIcons.spark} 提炼</button>
          </div>
          <div class="mem-px-chips">
            ${catList.map((c) => `<button type="button" class="mem-px-chip ${fragCat === c ? 'active' : ''}" data-fragcat="${escapeAttr(c)}">${escapeHtml(c)}</button>`).join('')}
          </div>
          <div class="mem-px-list">
            ${filtered.length ? filtered.map((m) => `
              <div class="mem-px-item ${m.pinned ? 'is-pinned' : ''}">
                <div class="mem-px-item-hd">
                  <span class="mem-px-cat">${escapeHtml(m.cat || '日常')}</span>
                  <span class="mem-px-date">${escapeHtml(m.date || A.dateISO())}</span>
                  <div class="mem-px-item-acts">
                    <button type="button" class="mem-px-mini ${m.pinned ? 'on' : ''}" data-fragpin="${escapeAttr(m.id)}" title="置顶永不遗忘">${pxMemIcons.pin}</button>
                    <button type="button" class="mem-px-mini" data-fragedit="${escapeAttr(m.id)}" title="编辑">改</button>
                    <button type="button" class="mem-px-mini danger" data-fragdel="${escapeAttr(m.id)}" title="删除">×</button>
                  </div>
                </div>
                <div class="mem-px-item-body">${escapeHtml(m.text || m.content || '')}</div>
              </div>
            `).join('') : '<div class="mem-px-empty-box">暂无该分类刻痕记忆，可手动刻录或点「提炼」从近期全平台互动中提取。</div>'}
          </div>
        `;

        $('#memFragSearchInp').oninput = (e) => {
          fragQ = e.target.value;
          window._memFragQ = fragQ;
          drawTabContent(getCharMems(), counts, sumTxt);
          const inp = $('#memFragSearchInp', host);
          if (inp) { inp.focus(); inp.setSelectionRange(fragQ.length, fragQ.length); }
        };
        $$('[data-fragcat]', host).forEach((b) => {
          b.onclick = () => {
            fragCat = b.dataset.fragcat;
            window._memFragCat = fragCat;
            drawTabContent(getCharMems(), counts, sumTxt);
          };
        });
        $('#memAddFragBtn').onclick = () => {
          openModal(`
            <h3>刻录重要记忆</h3>
            <div class="field"><label>记忆标签</label><select id="memNewCatSel">${catList.slice(1).map((c) => `<option value="${escapeAttr(c)}">${escapeHtml(c)}</option>`).join('')}</select></div>
            <div class="field"><label>记忆内容</label><textarea id="memNewTextInp" rows="4" placeholder="例如：对方对芒果过敏 / 约好下周六一起去海边…"></textarea></div>
            <label style="display:flex;align-items:center;gap:6px;font-size:12px;margin-bottom:10px;"><input type="checkbox" id="memNewPinChk" checked> 置顶为永久核心刻痕（不受遗忘天数限制）</label>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="memNewSaveBtn">刻录</button></div>
          `);
          $('#memNewSaveBtn').onclick = () => {
            const text = ($('#memNewTextInp')?.value || '').trim();
            if (!text) return toast('请填写记忆内容');
            A.state.memories.unshift({
              id: uid('mem'),
              charId: ch.id,
              cat: $('#memNewCatSel')?.value || '日常',
              text,
              date: A.dateISO(),
              createdAt: Date.now(),
              pinned: !!$('#memNewPinChk')?.checked
            });
            A.saveState();
            closeModal();
            drawShell();
            toast('已刻录新记忆');
          };
        };
        $('#memAiExtractFragBtn').onclick = async () => {
          if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API');
          const rawLines = typeof A.buildCharCrossPlatformRawLines === 'function'
            ? A.buildCharCrossPlatformRawLines(ch, u, ch.id, { wxMax: 16, smsMax: 8, insMax: 8, dcMax: 8, offMax: 10, letterMax: 4 })
            : [];
          if (!rawLines.length) return toast('暂无足够互动可提炼');
          const ctrl = A.toggleAiTask('memory_extract');
          if (!ctrl) return;
          toast('正在从全平台互动提炼关键刻痕…');
          try {
            const res = await A.callAI(
              '请从以下全平台记录中提炼 2~4 条最值得角色长期记住的具体事实（约定、喜好、雷区、心动瞬间、重要日常）。严格返回JSON数组：[{"cat":"约定|喜好|雷区|心动|日常","text":"不超过45字的具体事实","pinned":true}]',
              [{ role: 'user', content: rawLines.slice(-28).map((x) => `[${x.tag}] ${x.who}：${x.text}`).join('\n') }],
              360,
              { signal: ctrl.signal }
            );
            if (res.aborted) return;
            if (res.ok && res.text) {
              try {
                const jm = res.text.match(/\[[\s\S]*\]/);
                const arr = JSON.parse(jm ? jm[0] : res.text);
                if (Array.isArray(arr) && arr.length) {
                  let added = 0;
                  arr.slice(0, 4).forEach((it) => {
                    const t = String(it?.text || '').trim();
                    if (!t) return;
                    A.state.memories.unshift({
                      id: uid('mem'),
                      charId: ch.id,
                      cat: catList.slice(1).includes(it.cat) ? it.cat : '日常',
                      text: t,
                      date: A.dateISO(),
                      createdAt: Date.now(),
                      pinned: !!it.pinned
                    });
                    added++;
                  });
                  A.saveState();
                  drawShell();
                  return toast(`已自动刻录 ${added} 条核心记忆`);
                }
              } catch (_) {}
            }
            toast(res.error || '提炼失败，请稍后重试');
          } finally {
            A.clearAiTask('memory_extract', ctrl);
          }
        };
        $$('[data-fragpin]', host).forEach((b) => {
          b.onclick = () => {
            const it = A.state.memories.find((x) => x.id === b.dataset.fragpin);
            if (!it) return;
            it.pinned = !it.pinned;
            A.saveState();
            drawShell();
          };
        });
        $$('[data-fragedit]', host).forEach((b) => {
          b.onclick = () => {
            const it = A.state.memories.find((x) => x.id === b.dataset.fragedit);
            if (!it) return;
            openModal(`
              <h3>编辑刻痕记忆</h3>
              <div class="field"><label>分类</label><select id="memEdCat">${catList.slice(1).map((c) => `<option value="${escapeAttr(c)}" ${(it.cat || '日常') === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}</select></div>
              <div class="field"><label>内容</label><textarea id="memEdTxt" rows="4">${escapeHtml(it.text || it.content || '')}</textarea></div>
              <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="memEdSave">保存</button></div>
            `);
            $('#memEdSave').onclick = () => {
              const t = ($('#memEdTxt')?.value || '').trim();
              if (!t) return;
              it.cat = $('#memEdCat')?.value || '日常';
              it.text = t;
              A.saveState();
              closeModal();
              drawShell();
            };
          };
        });
        $$('[data-fragdel]', host).forEach((b) => {
          b.onclick = () => {
            A.state.memories = A.state.memories.filter((x) => x.id !== b.dataset.fragdel);
            A.saveState();
            drawShell();
          };
        });
        return;
      }

      if (memStudioTab === 'archives') {
        const arcs = cs.summaryArchives;
        host.innerHTML = `
          <div class="mem-px-box">
            <div class="mem-px-box-hd">
              <span>${pxMemIcons.book} 历史记忆时间胶囊（${arcs.length}）</span>
              <span class="mem-px-mono">CAPSULE</span>
            </div>
            <div class="mem-px-list">
              ${arcs.length ? arcs.map((a, idx) => `
                <div class="mem-px-item ${a.pinned ? 'is-pinned' : ''}">
                  <div class="mem-px-item-hd">
                    <span class="mem-px-cat">${escapeHtml(a.tag || '归档')}</span>
                    <span class="mem-px-date">${escapeHtml(a.time || '')}</span>
                    <div class="mem-px-item-acts">
                      <button type="button" class="mem-px-mini ${a.pinned ? 'on' : ''}" data-arcpin="${idx}" title="置顶">${pxMemIcons.pin}</button>
                      <button type="button" class="mem-px-mini" data-arcrestore="${idx}" title="载入记忆手记">恢复</button>
                      <button type="button" class="mem-px-mini danger" data-arcdel="${idx}" title="删除">×</button>
                    </div>
                  </div>
                  <div class="mem-px-item-body">${escapeHtml(a.text || '')}</div>
                </div>
              `).join('') : '<div class="mem-px-empty-box">暂无封存胶囊。手记超长自动归档或手动「封存胶囊」后都会保存在这里。</div>'}
            </div>
          </div>
        `;
        $$('[data-arcpin]', host).forEach((b) => {
          b.onclick = () => {
            const i = Number(b.dataset.arcpin);
            if (arcs[i]) { arcs[i].pinned = !arcs[i].pinned; A.saveState(); drawShell(); }
          };
        });
        $$('[data-arcrestore]', host).forEach((b) => {
          b.onclick = () => {
            const i = Number(b.dataset.arcrestore);
            if (!arcs[i]) return;
            cs.summary = arcs[i].text;
            A.saveState();
            memStudioTab = 'overview';
            drawShell();
            toast('已将该胶囊恢复到记忆手记');
          };
        });
        $$('[data-arcdel]', host).forEach((b) => {
          b.onclick = () => {
            const i = Number(b.dataset.arcdel);
            arcs.splice(i, 1);
            A.saveState();
            drawShell();
          };
        });
        return;
      }

      const curMode = cs.memSyncMode || 'balanced';
      const curDays = Number.isFinite(Number(cs.memoryDays)) ? Number(cs.memoryDays) : 30;
      const curCtx = Math.max(6, Math.min(200, Number(cs.ctxLimit) || 26));
      const curEvery = Math.max(4, Math.min(200, Number(cs.longMemEvery) || 20));
      const modeMap = {
        instant: { label: '高频同步', every: 10, desc: '每 10 条跨平台互动触发一次整理归档，细节最完整' },
        balanced: { label: '日常均衡', every: 20, desc: '每 20 条互动自动汇总微信/短信/INS/Discord/线下/信件' },
        lite: { label: '省流长程', every: 40, desc: '每 40 条互动压缩一次，适合长对话节省 token' }
      };

      host.innerHTML = `
        <div class="mem-px-box">
          <div class="mem-px-box-hd">
            <span>${pxMemIcons.chip} 自动记忆整理与策略</span>
            <button type="button" class="mem-px-btn ${cs.longMemory ? 'accent' : ''}" id="memAutoToggleBtn">${cs.longMemory ? '已开启' : '未开启'}</button>
          </div>
          <div class="mem-px-mode-grid">
            ${Object.entries(modeMap).map(([k, v]) => `
              <button type="button" class="mem-px-mode-card ${curMode === k ? 'active' : ''}" data-memmode="${k}">
                <strong>${v.label}</strong>
                <span>每 ${v.every} 条</span>
              </button>
            `).join('')}
          </div>
          <div class="mem-px-hint">${escapeHtml(modeMap[curMode]?.desc || modeMap.balanced.desc)}</div>
        </div>

        <div class="mem-px-box">
          <div class="mem-px-box-hd">
            <span>${pxMemIcons.heart} 刻痕遗忘窗口</span>
            <span class="mem-px-mono">${curDays === 0 ? 'FOREVER' : `${curDays}D`}</span>
          </div>
          <div class="mem-px-chips">
            ${[7, 30, 90, 0].map((d) => `<button type="button" class="mem-px-chip ${curDays === d ? 'active' : ''}" data-memwin="${d}">${d === 0 ? '永久不过期' : `近 ${d} 天`}</button>`).join('')}
          </div>
          <div class="mem-px-hint">未置顶的刻痕记忆仅读取窗口期内的记录；置顶刻痕（${pxMemIcons.pin}）永久有效。</div>
        </div>

        <div class="mem-px-box">
          <div class="mem-px-box-hd">
            <span>${pxMemIcons.book} 短期原文窗口（上下文条数）</span>
            <span class="mem-px-mono">${curCtx} MSG</span>
          </div>
          <div class="mem-px-chips">
            ${[16, 26, 40, 60].map((n) => `<button type="button" class="mem-px-chip ${curCtx === n ? 'active' : ''}" data-memctx="${n}">${n} 条</button>`).join('')}
          </div>
          <div class="mem-px-hint">前端聊天记录全部保留；此项控制发给角色的原话条数，其余由记忆手记接管。</div>
        </div>
      `;

      $('#memAutoToggleBtn').onclick = () => {
        cs.longMemory = !cs.longMemory;
        A.saveState();
        drawShell();
      };
      $$('[data-memmode]', host).forEach((b) => {
        b.onclick = () => {
          const mk = b.dataset.memmode;
          cs.memSyncMode = mk;
          cs.longMemEvery = modeMap[mk]?.every || curEvery;
          cs.longMemory = true;
          A.saveState();
          drawShell();
          toast(`已切换为「${modeMap[mk].label}」`);
        };
      });
      $$('[data-memwin]', host).forEach((b) => {
        b.onclick = () => {
          cs.memoryDays = Number(b.dataset.memwin);
          A.saveState();
          drawShell();
        };
      });
      $$('[data-memctx]', host).forEach((b) => {
        b.onclick = () => {
          cs.ctxLimit = Number(b.dataset.memctx);
          A.saveState();
          drawShell();
        };
      });
    };

    drawShell();
  }

  let shopTab = 'home';
  let shopCat = '全部';
  let shopMarketMode = 'all';
  let shopQuery = '';
  let shopDetailId = '';
  let shopShowSearch = false;

  A.hasShopBackTarget = () => !!(shopDetailId || shopShowSearch || shopTab !== 'home');
  A.handleShopBack = () => {
    if (shopDetailId) {
      shopDetailId = '';
      renderShopSubView();
      return true;
    }
    if (shopShowSearch) {
      shopShowSearch = false;
      shopQuery = '';
      renderShopSubView();
      return true;
    }
    if (shopTab !== 'home') {
      shopTab = 'home';
      renderShopSubView();
      return true;
    }
    return false;
  };

  function getShopThumbSvg(item) {
    const map = {
      家居: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M22 17h20l-4.5 11h-11L22 17z"/><path d="M26.5 28L22 46a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2l-4.5-18"/><path d="M40.5 33H45a3 3 0 0 1 0 6h-3.2"/><path d="M25 39h14"/></svg>',
      香氛: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="27" width="20" height="22" rx="2"/><rect x="26" y="34" width="12" height="7" rx="0.5"/><path d="M32 23v3"/><path d="M32 20c2.2-2.2 1.8-5.2 0-7.5-1.8 2.3-2.2 5.3 0 7.5z"/></svg>',
      服饰: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="19" y="21" width="26" height="22" rx="2.5"/><path d="M19 31h26"/><path d="M22 43v4M26 43v4M30 43v4M34 43v4M38 43v4M42 43v4"/></svg>',
      甜点: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="18" y="25" width="28" height="21" rx="2.5"/><path d="M18 32h28"/><path d="M32 25v21"/><path d="M32 25c-2.5-3.5-6.5-2.5-6.5 0s4 1 6.5 0c2.5 1 6.5 2.5 6.5 0s-4-3.5-6.5 0z"/></svg>',
      器物: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="22" width="36" height="23" rx="3.5"/><circle cx="34" cy="34" r="6.8"/><circle cx="34" cy="34" r="2.8"/><path d="M20 22v-2.5h5V22"/><rect x="18.5" y="26.5" width="5" height="3.5" rx="0.8"/></svg>',
      纸品: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="15" y="21" width="34" height="22" rx="2"/><path d="M15 22l17 12 17-12"/><circle cx="32" cy="34" r="2.8"/></svg>'
    };
    if (item.image) return `<img src="${escapeAttr(item.image)}" alt="">`;
    return `<div class="ss-art-icon">${map[item.category] || map['器物']}</div>`;
  }

  function renderShopSubView() {
    const goods = A.state.shopItems || [];
    if (!Array.isArray(A.state.shopCart)) A.state.shopCart = [];
    if (!Array.isArray(A.state.shopWishlist)) A.state.shopWishlist = [];
    if (!Array.isArray(A.state.shopOrders)) A.state.shopOrders = [];
    if (!Array.isArray(A.state.pocketItems)) A.state.pocketItems = [];
    const cart = A.state.shopCart;
    const wish = A.state.shopWishlist;
    const orders = A.state.shopOrders;
    const pocket = A.state.pocketItems;
    const u = A.getCurrentUser();
    const cartCount = cart.reduce((s, c) => s + (c.qty || 1), 0);

    const openPublishShopModal = (preset = null) => {
      let draftImg = preset?.image || '';
      const isSecond = preset?.isSecondHand !== undefined ? !!preset.isSecondHand : true;
      openModal(`
        <h3>${preset ? '转卖二手物品' : '发布商品 / 闲置'}</h3>
        <input type="file" id="ssNewImgFileInp" accept="image/*" hidden>
        <div class="ss-new-img-pick" id="ssNewImgPickBox">${draftImg ? `<img src="${escapeAttr(draftImg)}" alt="">` : '点击上传商品图片（可选）'}</div>
        <div class="field">
          <label>交易类型</label>
          <select id="ssNewModeSel">
            <option value="secondhand" ${isSecond ? 'selected' : ''}>二手闲置</option>
            <option value="new" ${!isSecond ? 'selected' : ''}>全新好物</option>
          </select>
        </div>
        <div class="field" id="ssNewCondRow" ${isSecond ? '' : 'hidden'}>
          <label>成色</label>
          <select id="ssNewCondSel">
            <option value="99新">99新</option>
            <option value="95新" selected>95新</option>
            <option value="9成新">9成新</option>
            <option value="8成新">8成新</option>
          </select>
        </div>
        <div class="field"><label>商品名称</label><input id="ssNewCnInp" value="${escapeAttr(preset?.name || '')}" placeholder="如：复古随身听 / 羊绒围巾"></div>
        <div class="field"><label>品牌 / 来源</label><input id="ssNewBrandInp" value="${escapeAttr(preset?.brand || '')}" placeholder="如：个人闲置 / 原创手作"></div>
        <div class="field"><label>分类</label><select id="ssNewCatSel"><option value="器物">器物</option><option value="服饰">服饰</option><option value="香氛">香氛</option><option value="家居">家居</option><option value="甜点">甜点</option><option value="纸品">纸品</option></select></div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <div class="field"><label>售价 (¥)</label><input id="ssNewPriceInp" type="number" value="${escapeAttr(String(preset?.price ? Math.max(1, Math.round(preset.price * 0.7)) : 88))}"></div>
          <div class="field" id="ssNewOrigRow" ${isSecond ? '' : 'hidden'}><label>原价 (¥)</label><input id="ssNewOrigInp" type="number" value="${escapeAttr(String(preset?.price || 150))}"></div>
        </div>
        <div class="field"><label>商品描述</label><textarea id="ssNewDescInp" rows="2" placeholder="说明使用成色、细节或入手故事…">${escapeHtml(preset ? '来自我的包裹闲置转出，成色良好。' : '')}</textarea></div>
        <button type="button" class="ss-btn-solid ss-modal-submit" id="ssNewSaveBtn">确认发布</button>
      `);
      $('#ssNewModeSel').onchange = () => {
        const sec = $('#ssNewModeSel').value === 'secondhand';
        if ($('#ssNewCondRow')) $('#ssNewCondRow').hidden = !sec;
        if ($('#ssNewOrigRow')) $('#ssNewOrigRow').hidden = !sec;
      };
      $('#ssNewImgPickBox').onclick = () => $('#ssNewImgFileInp').click();
      $('#ssNewImgFileInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        draftImg = await A.readAndCompressImage(f, 720, 0.8);
        $('#ssNewImgPickBox').innerHTML = `<img src="${escapeAttr(draftImg)}" alt="">`;
      };
      $('#ssNewSaveBtn').onclick = () => {
        const cnName = $('#ssNewCnInp').value.trim();
        if (!cnName) return toast('请填写商品名称');
        const secondHand = $('#ssNewModeSel').value === 'secondhand';
        const condition = secondHand ? ($('#ssNewCondSel').value || '95新') : '全新';
        const brand = $('#ssNewBrandInp').value.trim() || (secondHand ? `${u?.name || '我'}的闲置` : '静物精选');
        const category = $('#ssNewCatSel').value || '器物';
        const price = Math.max(1, Number($('#ssNewPriceInp').value) || 68);
        const origPrice = secondHand ? Math.max(price, Number($('#ssNewOrigInp').value) || price) : 0;
        const desc = $('#ssNewDescInp').value.trim() || (secondHand ? '个人闲置好物，支持同城面交或邮寄。' : '精选好物');
        A.state.shopItems.unshift({
          id: uid('sp'),
          name: cnName,
          cnName,
          brand,
          category,
          price,
          origPrice,
          desc,
          badge: secondHand ? condition : '新品',
          condition,
          isSecondHand: secondHand,
          seller: secondHand ? (u?.name || '我') : brand,
          isMine: true,
          tone: secondHand ? '#ebe9e4' : '#edeae4',
          image: draftImg,
          comments: []
        });
        if (preset?.pocketId) {
          A.state.pocketItems = (A.state.pocketItems || []).filter((x) => x.id !== preset.pocketId);
        }
        A.saveState();
        closeModal();
        shopTab = 'home';
        shopMarketMode = secondHand ? 'secondhand' : 'all';
        renderShopSubView();
        toast(secondHand ? '已上架到二手市集' : '已发布新品');
      };
    };

    const settleSinglePurchase = (item) => {
      if (!item) return;
      const price = Number(item.price || 0);
      if ((A.state.walletBalance || 0) < price) return toast('余额不足，请先在钱包充值');
      A.state.walletBalance = Number((A.state.walletBalance - price).toFixed(2));
      if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
      A.state.walletLogs.unshift({ id: uid('wl'), delta: -price, reason: `${item.isSecondHand ? '二手购买' : '商店购买'} ${item.cnName || item.name}`, time: `${monthDay()} ${nowHM()}` });
      A.state.pocketItems.unshift({ id: uid('pk'), name: item.cnName || item.name, brand: item.brand || '', price, image: item.image || '', time: `${monthDay()} ${nowHM()}` });
      A.state.shopOrders.unshift({ id: uid('ord'), items: [{ name: item.cnName || item.name, brand: item.brand || '', qty: 1, price }], total: price, time: `${monthDay()} ${nowHM()}`, status: '已入库' });
      if (item.isSecondHand && item.isMine) {
        A.state.walletBalance = Number((A.state.walletBalance + price).toFixed(2));
        if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
        A.state.walletLogs.unshift({ id: uid('wl'), delta: price, reason: `二手卖出 ${item.cnName || item.name}`, time: `${monthDay()} ${nowHM()}` });
      }
      if (item.isSecondHand) {
        A.state.shopItems = (A.state.shopItems || []).filter((x) => x.id !== item.id);
        A.state.shopCart = (A.state.shopCart || []).filter((c) => c.itemId !== item.id);
      }
      A.saveState();
      A.syncAllUI();
      shopDetailId = '';
      shopTab = 'pocket';
      renderShopSubView();
      toast(item.isSecondHand ? '交易完成，二手宝贝已入库' : '购买成功，已存入我的包裹');
    };

    $('#svTopbar').style.display = 'none';
    const svBody = $('#svBody');
    svBody.style.padding = '0';

    const detailItem = shopDetailId ? goods.find((x) => x.id === shopDetailId) : null;
    if (detailItem) {
      if (!Array.isArray(detailItem.comments)) detailItem.comments = [];
      const inWish = wish.includes(detailItem.id);
      const cmts = detailItem.comments;
      svBody.innerHTML = `
        <div class="ss-wrap ss-detail-wrap">
          <div class="ss-topbar">
            <button type="button" class="ss-icon-btn" id="ssDetailBackBtn" aria-label="返回">
              <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <span class="ss-top-brand">${escapeHtml(detailItem.isSecondHand ? `二手 · ${detailItem.condition || '95新'}` : (detailItem.brand || 'SELECT'))}</span>
            <button type="button" class="ss-icon-btn" id="ssDetailBagBtn" aria-label="购物袋">
              <svg viewBox="0 0 24 24"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>
              ${cartCount ? `<span class="ss-badge-num">${cartCount}</span>` : ''}
            </button>
          </div>
          <div class="ss-detail-stage" style="background:${escapeAttr(detailItem.tone || '#f2f1ee')};">
            <input type="file" id="ssDetailImgInp" accept="image/*" hidden>
            ${getShopThumbSvg(detailItem)}
            <button type="button" class="ss-stage-photo-btn" id="ssDetailPhotoBtn" title="上传商品图片" aria-label="上传商品图片">
              <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
            </button>
            <button type="button" class="ss-wish-btn ${inWish ? 'on' : ''}" id="ssDetailWishBtn" aria-label="收藏">
              <svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10.5c0 5.4-7 10-7 10z"/></svg>
            </button>
          </div>
          <div class="ss-detail-body">
            <div class="ss-detail-kicker">
              ${escapeHtml(detailItem.brand || '精选')} · ${escapeHtml(detailItem.category || '器物')}
              ${detailItem.isSecondHand ? `<span class="ss-cond-tag">${escapeHtml(detailItem.condition || '95新')}</span>` : ''}
            </div>
            <div class="ss-detail-title">${escapeHtml(detailItem.cnName || detailItem.name)}</div>
            <div class="ss-detail-price-row">
              <span class="ss-detail-price">¥${Number(detailItem.price || 0).toFixed(2)}</span>
              ${detailItem.origPrice > detailItem.price ? `<span class="ss-orig-price">原价 ¥${Number(detailItem.origPrice).toFixed(0)}</span>` : ''}
              ${detailItem.isMine ? `<button type="button" class="ss-delist-btn" id="ssDelistBtn">下架</button>` : ''}
            </div>
            <div class="ss-detail-desc">${escapeHtml(detailItem.desc || '')}</div>
            <div class="ss-detail-meta">
              <div><span>交易性质</span><strong>${detailItem.isSecondHand ? `个人闲置 · 卖家 ${escapeHtml(detailItem.seller || '用户')}` : '官方全新 · 礼盒直发'}</strong></div>
              <div><span>成色说明</span><strong>${escapeHtml(detailItem.condition || '全新未拆')}</strong></div>
            </div>

            <div class="ss-cmt-section">
              <div class="ss-cmt-head">
                <span>商品留言与评价 (${cmts.length})</span>
                <button type="button" class="ss-cmt-ai-btn" id="ssAiCmtBtn">邀请 TA 评论</button>
              </div>
              <div class="ss-cmt-compose">
                <input id="ssCmtInp" type="text" maxlength="160" placeholder="写下使用感受、成色询问或砍价留言…">
                <button type="button" class="ss-cmt-send" id="ssCmtSendBtn">发送</button>
              </div>
              <div class="ss-cmt-list">
                ${cmts.length ? cmts.map((c) => `
                  <div class="ss-cmt-item">
                    <div class="ss-cmt-top">
                      <strong>${escapeHtml(c.author || '路人')}</strong>
                      <span>${escapeHtml(c.time || '刚刚')}</span>
                    </div>
                    <div class="ss-cmt-txt">${escapeHtml(c.text || '')}</div>
                  </div>
                `).join('') : '<div class="ss-cmt-empty">暂无留言，来写第一条评价或问价吧</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
      $('#svFooter').innerHTML = `
        <div class="ss-detail-foot">
          <button type="button" class="ss-btn-outline" id="ssBuyNowBtn">${detailItem.isSecondHand ? '拍下二手' : '立即购买'}</button>
          <button type="button" class="ss-btn-solid" id="ssAddBagBtn">加入购物袋</button>
        </div>
      `;
      $('#ssDetailBackBtn').onclick = () => { shopDetailId = ''; renderShopSubView(); };
      $('#ssDetailBagBtn').onclick = () => { shopDetailId = ''; shopTab = 'bag'; renderShopSubView(); };
      $('#ssDetailPhotoBtn').onclick = () => $('#ssDetailImgInp').click();
      $('#ssDetailImgInp').onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        detailItem.image = await A.readAndCompressImage(f, 720, 0.8);
        A.saveState();
        renderShopSubView();
        toast('商品图片已更新');
      };
      $('#ssDetailWishBtn').onclick = () => {
        if (inWish) A.state.shopWishlist = wish.filter((id) => id !== detailItem.id);
        else A.state.shopWishlist.unshift(detailItem.id);
        A.saveState();
        renderShopSubView();
      };
      if ($('#ssDelistBtn')) {
        $('#ssDelistBtn').onclick = () => {
          A.state.shopItems = (A.state.shopItems || []).filter((x) => x.id !== detailItem.id);
          A.saveState();
          shopDetailId = '';
          renderShopSubView();
          toast('已下架该商品');
        };
      }
      $('#ssCmtSendBtn').onclick = () => {
        const txt = String($('#ssCmtInp')?.value || '').trim();
        if (!txt) return toast('写点评论再发送吧');
        detailItem.comments.unshift({
          id: uid('sc'),
          author: u?.name || '我',
          text: txt,
          rating: 5,
          time: `${monthDay()} ${nowHM()}`
        });
        A.saveState();
        renderShopSubView();
        toast('评论已发布');
      };
      $('#ssCmtInp').onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          $('#ssCmtSendBtn').click();
        }
      };
      $('#ssAiCmtBtn').onclick = async () => {
        const ch = A.getActiveChar();
        if (!ch) return toast('请先创建角色');
        const btn = $('#ssAiCmtBtn');
        btn.disabled = true;
        btn.textContent = '生成中…';
        const sys = A.buildCharSystemPrompt(ch, `你在浏览商店商品「${detailItem.cnName || detailItem.name}」（${detailItem.isSecondHand ? `二手${detailItem.condition || ''}，¥${detailItem.price}` : `全新，¥${detailItem.price}`}，描述：${detailItem.desc || ''}）。请以你自己的口吻写一条简短真实的商品评论或买前问询（15~45字），只返回评论正文。`, '', ch.id, { skipChatProtocol: true });
        const res = await A.callAI(sys, [{ role: 'user', content: '对这件商品留一条评论' }], 120);
        btn.disabled = false;
        btn.textContent = '邀请 TA 评论';
        if (res.ok && res.text) {
          detailItem.comments.unshift({
            id: uid('sc'),
            author: ch.name,
            text: res.text.trim(),
            rating: 5,
            time: `${monthDay()} ${nowHM()}`
          });
          A.saveState();
          renderShopSubView();
          toast(`${ch.name} 留下了评论`);
        } else {
          toast(res.error || '请先配置 API');
        }
      };
      $('#ssAddBagBtn').onclick = () => {
        const ex = cart.find((c) => c.itemId === detailItem.id);
        if (ex) {
          if (detailItem.isSecondHand) return toast('二手孤品限购 1 件');
          ex.qty = (ex.qty || 1) + 1;
        } else {
          cart.unshift({ itemId: detailItem.id, qty: 1 });
        }
        A.saveState();
        renderShopSubView();
        const badge = $('#svBody .ss-badge-num');
        if (badge) {
          badge.classList.remove('is-pop');
          void badge.offsetWidth;
          badge.classList.add('is-pop');
        }
        toast('已加入购物袋');
      };
      $('#ssBuyNowBtn').onclick = () => settleSinglePurchase(detailItem);
      return;
    }

    const cats = ['全部', ...Array.from(new Set(goods.map((g) => g.category).filter(Boolean)))];
    const filteredGoods = goods.filter((g) => {
      const modeOk = shopMarketMode === 'all'
        || (shopMarketMode === 'new' && !g.isSecondHand)
        || (shopMarketMode === 'secondhand' && !!g.isSecondHand);
      const catOk = shopCat === '全部' || g.category === shopCat;
      const q = shopQuery.trim().toLowerCase();
      const qOk = !q || `${g.name} ${g.cnName || ''} ${g.brand || ''} ${g.desc || ''} ${g.seller || ''}`.toLowerCase().includes(q);
      return modeOk && catOk && qOk;
    });
    const secondCount = goods.filter((g) => !!g.isSecondHand).length;

    svBody.innerHTML = `
      <div class="ss-wrap">
        <div class="ss-topbar">
          <button type="button" class="ss-icon-btn" id="ssExitBtn" aria-label="返回桌面">
            <svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <span class="ss-logo">静物市集</span>
          <div class="ss-top-right">
            <button type="button" class="ss-add-pill-btn" id="ssAddItemBtn" aria-label="发布或转卖商品">
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
              <span>卖闲置</span>
            </button>
            <button type="button" class="ss-icon-btn" id="ssSearchToggleBtn" aria-label="搜索">
              <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>
            </button>
          </div>
        </div>

        ${shopShowSearch ? `
          <div class="ss-search-bar">
            <input id="ssSearchInp" type="text" value="${escapeAttr(shopQuery)}" placeholder="搜索好物、二手宝贝、卖家…">
            ${shopQuery ? '<button type="button" class="ss-search-clr" id="ssSearchClrBtn">清除</button>' : ''}
          </div>
        ` : ''}

        ${shopTab === 'home' ? `
          <div class="ss-bento-top">
            <div class="ss-hero-compact" data-ssopen="${escapeAttr(goods[0]?.id || '')}">
              <div class="ss-hero-kicker">精选商店 · 闲置市集</div>
              <div class="ss-hero-title">安静生活器物</div>
              <div class="ss-hero-foot">
                <span>余额 ¥${Number(A.state.walletBalance || 0).toFixed(0)}</span>
                <span class="ss-hero-cta">去逛逛 →</span>
              </div>
            </div>
            <div class="ss-side-stack">
              <button type="button" class="ss-side-tile ${shopMarketMode === 'secondhand' ? 'on' : ''}" id="ssJumpSecondBtn">
                <strong>二手市集</strong>
                <span>${secondCount} 件流转中</span>
              </button>
              <button type="button" class="ss-side-tile is-sell" id="ssQuickSellBtn">
                <strong>转卖回血</strong>
                <span>发布我的闲置</span>
              </button>
            </div>
          </div>

          <div class="ss-mode-bar">
            <button type="button" class="ss-mode-pill ${shopMarketMode === 'all' ? 'active' : ''}" data-ssmode="all">全部 (${goods.length})</button>
            <button type="button" class="ss-mode-pill ${shopMarketMode === 'new' ? 'active' : ''}" data-ssmode="new">全新精选 (${goods.length - secondCount})</button>
            <button type="button" class="ss-mode-pill ${shopMarketMode === 'secondhand' ? 'active' : ''}" data-ssmode="secondhand">二手流转 (${secondCount})</button>
          </div>

          <div class="ss-cats">
            ${cats.map((c) => `
              <button type="button" class="ss-cat-btn ${shopCat === c ? 'active' : ''}" data-sscat="${escapeAttr(c)}">${escapeHtml(c)}</button>
            `).join('')}
          </div>

          <div class="ss-sec-head">
            <span>${shopMarketMode === 'secondhand' ? '二手闲置市集' : '好物陈列'}</span>
            <small>共 ${filteredGoods.length} 件</small>
          </div>

          ${filteredGoods.length ? `
            <div class="ss-feed-list">
              ${filteredGoods.map((g) => {
                const inWish = wish.includes(g.id);
                const cmtCnt = Array.isArray(g.comments) ? g.comments.length : 0;
                return `
                  <article class="ss-row-card" data-ssopen="${escapeAttr(g.id)}">
                    <div class="ss-row-media" style="background:${escapeAttr(g.tone || '#f2f1ee')};">
                      ${g.isSecondHand ? `<span class="ss-row-tag is-2nd">${escapeHtml(g.condition || '95新')}</span>` : (g.badge ? `<span class="ss-row-tag">${escapeHtml(g.badge)}</span>` : '')}
                      ${getShopThumbSvg(g)}
                    </div>
                    <div class="ss-row-body">
                      <div class="ss-row-top">
                        <span class="ss-card-brand">${escapeHtml(g.isSecondHand ? `二手 · ${g.seller || '用户'}` : (g.brand || '精选'))}</span>
                        <button type="button" class="ss-row-wish ${inWish ? 'on' : ''}" data-sswish="${escapeAttr(g.id)}" aria-label="收藏">
                          <svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10.5c0 5.4-7 10-7 10z"/></svg>
                        </button>
                      </div>
                      <div class="ss-row-title">${escapeHtml(g.cnName || g.name)}</div>
                      <div class="ss-row-desc">${escapeHtml(g.desc || '')}</div>
                      <div class="ss-row-foot">
                        <div class="ss-row-price-wrap">
                          <span class="ss-card-price">¥${Number(g.price || 0)}</span>
                          ${g.origPrice > g.price ? `<span class="ss-orig-mini">¥${Number(g.origPrice).toFixed(0)}</span>` : ''}
                          <span class="ss-row-cmt-cnt">${cmtCnt} 评</span>
                        </div>
                        <button type="button" class="ss-card-add" data-ssadd="${escapeAttr(g.id)}">+ 购物袋</button>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          ` : '<div class="empty">没有找到相关商品</div>'}
        ` : shopTab === 'wish' ? `
          <div class="ss-sec-head"><span>心愿单</span><small>共 ${wish.length} 件</small></div>
          ${(() => {
            const wItems = goods.filter((g) => wish.includes(g.id));
            return wItems.length ? `<div class="ss-feed-list">${wItems.map((g) => `
              <article class="ss-row-card" data-ssopen="${escapeAttr(g.id)}">
                <div class="ss-row-media" style="background:${escapeAttr(g.tone || '#f2f1ee')};">
                  ${g.isSecondHand ? `<span class="ss-row-tag is-2nd">${escapeHtml(g.condition || '95新')}</span>` : ''}
                  ${getShopThumbSvg(g)}
                </div>
                <div class="ss-row-body">
                  <div class="ss-row-top">
                    <span class="ss-card-brand">${escapeHtml(g.brand || '精选')}</span>
                    <button type="button" class="ss-row-wish on" data-sswish="${escapeAttr(g.id)}" aria-label="取消收藏">
                      <svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10.5c0 5.4-7 10-7 10z"/></svg>
                    </button>
                  </div>
                  <div class="ss-row-title">${escapeHtml(g.cnName || g.name)}</div>
                  <div class="ss-row-desc">${escapeHtml(g.desc || '')}</div>
                  <div class="ss-row-foot">
                    <span class="ss-card-price">¥${Number(g.price || 0)}</span>
                    <button type="button" class="ss-card-add" data-ssadd="${escapeAttr(g.id)}">+ 购物袋</button>
                  </div>
                </div>
              </article>
            `).join('')}</div>` : '<div class="empty">心愿单是空的，点商品右上角爱心收藏</div>';
          })()}
        ` : shopTab === 'bag' ? `
          <div class="ss-sec-head"><span>购物袋</span><small>共 ${cartCount} 件</small></div>
          ${(() => {
            const bagEntries = cart.map((c) => ({ item: goods.find((g) => g.id === c.itemId), qty: c.qty || 1 })).filter((x) => x.item);
            if (!bagEntries.length) return '<div class="empty">购物袋空空如也，去商店挑一件心仪好物吧</div>';
            const total = bagEntries.reduce((s, e) => s + Number(e.item.price || 0) * e.qty, 0);
            return `
              <div class="ss-bag-list">
                ${bagEntries.map(({ item, qty }) => `
                  <div class="ss-bag-item">
                    <div class="ss-bag-thumb" style="background:${escapeAttr(item.tone || '#f2f1ee')};">${getShopThumbSvg(item)}</div>
                    <div class="ss-bag-info">
                      <div class="ss-card-brand">${escapeHtml(item.isSecondHand ? `二手 · ${item.condition || '95新'}` : (item.brand || '精选'))}</div>
                      <div class="ss-bag-title">${escapeHtml(item.cnName || item.name)}</div>
                      <div class="ss-bag-price">¥${(Number(item.price || 0) * qty).toFixed(2)}</div>
                    </div>
                    <div class="ss-qty-box">
                      <button type="button" data-ssqty="${escapeAttr(item.id)}:-1">−</button>
                      <span>${qty}</span>
                      <button type="button" data-ssqty="${escapeAttr(item.id)}:1">+</button>
                    </div>
                  </div>
                `).join('')}
              </div>
              <div class="ss-checkout-card">
                <div class="ss-chk-row"><span>可用余额</span><span>¥${Number(A.state.walletBalance || 0).toFixed(2)}</span></div>
                <div class="ss-chk-row is-total"><span>合计应付</span><strong>¥${total.toFixed(2)}</strong></div>
                <button type="button" class="ss-btn-solid" id="ssCheckoutBtn" style="width:100%;margin-top:8px;">结算并存入包裹</button>
              </div>
            `;
          })()}
        ` : `
          <div class="ss-sec-head"><span>我的包裹</span><small>共 ${pocket.length} 件</small></div>
          ${pocket.length ? `
            <div class="ss-parcel-list">
              ${pocket.map((p) => `
                <div class="ss-parcel-swipe" data-pswipe="${escapeAttr(p.id)}">
                  <div class="ss-parcel-acts">
                    <button type="button" class="bare-icon-act ss-p-use" data-puse="${escapeAttr(p.id)}" title="自己使用" aria-label="自己使用">
                      <svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>
                    </button>
                    <button type="button" class="bare-del-btn ss-p-del" data-pdel="${escapeAttr(p.id)}" title="丢弃" aria-label="丢弃">${ICONS.trash}</button>
                  </div>
                  <div class="ss-parcel-item">
                    <div class="ss-parcel-main">
                      <div class="ss-card-brand">${escapeHtml(p.brand || '精选包裹')}</div>
                      <div class="ss-bag-title">${escapeHtml(p.name)}</div>
                      <div class="ss-parcel-time">购于 ${escapeHtml(p.time || '刚刚')}</div>
                    </div>
                    <div class="ss-parcel-right">
                      <button type="button" class="ss-resell-btn" data-resell="${escapeAttr(p.id)}">卖二手</button>
                      <button type="button" class="ss-gift-btn" data-gift="${escapeAttr(p.id)}">送给角色</button>
                      <button type="button" class="bare-del-btn ss-p-del" data-pdel="${escapeAttr(p.id)}" title="丢弃" aria-label="丢弃">${ICONS.trash}</button>
                    </div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty">还没有已购物品</div>'}
          ${orders.length ? `
            <div class="ss-sec-head" style="margin-top:16px;"><span>订单记录</span><small>${orders.length}</small></div>
            <div class="ss-order-list">
              ${orders.slice(0, 8).map((o) => `
                <div class="ss-order-row">
                  <div>
                    <div class="ss-order-title">${escapeHtml((o.items || []).map((it) => `${it.name}×${it.qty}`).join('、'))}</div>
                    <div class="ss-parcel-time">${escapeHtml(o.time || '')} · ${escapeHtml(o.status || '已完成')}</div>
                  </div>
                  <strong>¥${Number(o.total || 0).toFixed(0)}</strong>
                </div>
              `).join('')}
            </div>
          ` : ''}
        `}
      </div>
    `;

    $('#svFooter').innerHTML = `
      <nav class="ss-tabbar">
        <button type="button" class="ss-tab-btn ${shopTab === 'home' ? 'active' : ''}" data-stab="home">
          <svg viewBox="0 0 24 24"><path d="M4 10.5L12 4l8 6.5V20H4v-9.5z"/></svg>
          <span>商店</span>
        </button>
        <button type="button" class="ss-tab-btn ${shopTab === 'wish' ? 'active' : ''}" data-stab="wish">
          <svg viewBox="0 0 24 24"><path d="M12 20.5s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10.5c0 5.4-7 10-7 10z"/></svg>
          <span>收藏</span>
        </button>
        <button type="button" class="ss-tab-btn ${shopTab === 'bag' ? 'active' : ''}" data-stab="bag">
          <svg viewBox="0 0 24 24"><path d="M6 7h12l1 13H5L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/></svg>
          <span>购物袋${cartCount ? `<i class="ss-tab-badge">${cartCount}</i>` : ''}</span>
        </button>
        <button type="button" class="ss-tab-btn ${shopTab === 'pocket' ? 'active' : ''}" data-stab="pocket">
          <svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="14" rx="2"/><path d="M4 10h16"/><path d="M10 14h4"/></svg>
          <span>包裹</span>
        </button>
      </nav>
    `;

    $('#ssExitBtn').onclick = () => A.closeSubView();
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    $('#ssSearchToggleBtn').onclick = () => { shopShowSearch = !shopShowSearch; if (!shopShowSearch) shopQuery = ''; renderShopSubView(); };
    if ($('#ssSearchInp')) {
      $('#ssSearchInp').oninput = (e) => { shopQuery = e.target.value; renderShopSubView(); const inp = $('#ssSearchInp'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } };
    }
    if ($('#ssSearchClrBtn')) $('#ssSearchClrBtn').onclick = () => { shopQuery = ''; renderShopSubView(); };
    $('#ssAddItemBtn').onclick = () => openPublishShopModal(null);
    if ($('#ssQuickSellBtn')) $('#ssQuickSellBtn').onclick = () => openPublishShopModal(null);
    if ($('#ssJumpSecondBtn')) {
      $('#ssJumpSecondBtn').onclick = () => {
        shopMarketMode = shopMarketMode === 'secondhand' ? 'all' : 'secondhand';
        renderShopSubView();
      };
    }
    $$('[data-ssmode]', svBody).forEach((b) => {
      b.onclick = () => { shopMarketMode = b.dataset.ssmode; renderShopSubView(); };
    });

    $$('.ss-row-media', svBody).forEach((el) => {
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const itemId = el.closest('[data-ssopen]').dataset.ssopen;
        const item = goods.find((i) => i.id === itemId);
        if (!item) return;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async (ev) => {
          const f = ev.target.files[0];
          if (!f) return;
          item.image = await A.readAndCompressImage(f, 300, 0.7);
          A.saveState();
          renderShopSubView();
          toast('图片已更新');
        };
        input.click();
      });
    });

    $$('[data-stab]', $('#svFooter')).forEach((b) => {
      b.onclick = () => { shopTab = b.dataset.stab; renderShopSubView(); };
    });
    $$('[data-sscat]', svBody).forEach((b) => {
      b.onclick = () => { shopCat = b.dataset.sscat; renderShopSubView(); };
    });
    $$('[data-ssopen]', svBody).forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('[data-sswish], [data-ssadd]')) return;
        const id = el.dataset.ssopen;
        if (id) { shopDetailId = id; renderShopSubView(); }
      };
    });
    $$('[data-sswish]', svBody).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.dataset.sswish;
        if (wish.includes(id)) A.state.shopWishlist = wish.filter((x) => x !== id);
        else A.state.shopWishlist.unshift(id);
        A.saveState();
        renderShopSubView();
      };
    });
    $$('[data-ssadd]', svBody).forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.dataset.ssadd;
        const target = goods.find((x) => x.id === id);
        const ex = cart.find((c) => c.itemId === id);
        if (ex) {
          if (target?.isSecondHand) return toast('二手孤品限购 1 件');
          ex.qty = (ex.qty || 1) + 1;
        } else {
          cart.unshift({ itemId: id, qty: 1 });
        }
        A.saveState();
        renderShopSubView();
        const badge = $('#svFooter [data-stab="bag"] .ss-tab-badge') || $('#svFooter [data-stab="bag"]');
        if (badge) {
          badge.classList.remove('is-pop');
          void badge.offsetWidth;
          badge.classList.add('is-pop');
        }
        toast('已加入购物袋');
      };
    });
    $$('[data-ssqty]', svBody).forEach((btn) => {
      btn.onclick = () => {
        const [id, dStr] = btn.dataset.ssqty.split(':');
        const delta = Number(dStr) || 0;
        const target = goods.find((x) => x.id === id);
        const ex = cart.find((c) => c.itemId === id);
        if (!ex) return;
        if (delta > 0 && target?.isSecondHand) return toast('二手孤品限购 1 件');
        ex.qty = (ex.qty || 1) + delta;
        if (ex.qty <= 0) A.state.shopCart = cart.filter((c) => c.itemId !== id);
        A.saveState();
        renderShopSubView();
      };
    });
    if ($('#ssCheckoutBtn')) {
      $('#ssCheckoutBtn').onclick = () => {
        const entries = cart.map((c) => ({ item: goods.find((g) => g.id === c.itemId), qty: c.qty || 1 })).filter((x) => x.item);
        const total = entries.reduce((s, e) => s + Number(e.item.price || 0) * e.qty, 0);
        if (!entries.length) return;
        if ((A.state.walletBalance || 0) < total) return toast('余额不足，请先在钱包充值');
        A.state.walletBalance = Number((A.state.walletBalance - total).toFixed(2));
        if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
        A.state.walletLogs.unshift({ id: uid('wl'), delta: -total, reason: `静物市集结算 (${entries.length}件)`, time: `${monthDay()} ${nowHM()}` });
        entries.forEach(({ item, qty }) => {
          for (let q = 0; q < qty; q++) {
            A.state.pocketItems.unshift({ id: uid('pk'), name: item.cnName || item.name, brand: item.brand || '', price: Number(item.price || 0), image: item.image || '', time: `${monthDay()} ${nowHM()}` });
          }
          if (item.isSecondHand && item.isMine) {
            const gain = Number(item.price || 0) * qty;
            A.state.walletBalance = Number((A.state.walletBalance + gain).toFixed(2));
            if (A.state.bankCards[0]) A.state.bankCards[0].balance = A.state.walletBalance;
            A.state.walletLogs.unshift({ id: uid('wl'), delta: gain, reason: `二手卖出 ${item.cnName || item.name}`, time: `${monthDay()} ${nowHM()}` });
          }
        });
        const soldSecondIds = new Set(entries.filter((e) => e.item.isSecondHand).map((e) => e.item.id));
        if (soldSecondIds.size) {
          A.state.shopItems = (A.state.shopItems || []).filter((x) => !soldSecondIds.has(x.id));
        }
        A.state.shopOrders.unshift({
          id: uid('ord'),
          items: entries.map(({ item, qty }) => ({ name: item.cnName || item.name, brand: item.brand || '', qty, price: Number(item.price || 0) })),
          total,
          time: `${monthDay()} ${nowHM()}`,
          status: '已入库'
        });
        A.state.shopCart = [];
        A.saveState();
        A.syncAllUI();
        shopTab = 'pocket';
        renderShopSubView();
        toast(`已结算 ¥${total.toFixed(2)}`);
      };
    }
    $$('[data-resell]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const pk = pocket.find((x) => x.id === b.dataset.resell);
        if (!pk) return;
        openPublishShopModal({
          pocketId: pk.id,
          name: pk.name,
          brand: pk.brand || `${u?.name || '我'}的闲置`,
          price: Number(pk.price || 100),
          image: pk.image || '',
          isSecondHand: true
        });
      };
    });
    $$('[data-gift]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const ch = A.getActiveChar();
        if (!ch) return toast('请先创建角色');
        const pk = pocket.find((x) => x.id === b.dataset.gift);
        if (!pk) return;
        A.state.pocketItems = A.state.pocketItems.filter((x) => x.id !== pk.id);
        if (!A.state.chats[ch.id]) A.state.chats[ch.id] = [];
        A.state.chats[ch.id].push({
          id: uid('m'),
          role: 'user',
          type: 'gift',
          giftName: pk.name,
          note: '一点小心意',
          content: `[礼物] ${pk.name}`,
          time: nowHM(),
          ts: Date.now()
        });
        A.saveState();
        renderShopSubView();
        toast(`已将 ${pk.name} 送给 ${ch.name}`);
      };
    });
    $$('[data-puse]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const pk = pocket.find((x) => x.id === b.dataset.puse);
        if (!pk) return;
        A.state.pocketItems = A.state.pocketItems.filter((x) => x.id !== pk.id);
        A.saveState();
        renderShopSubView();
        toast(`已使用「${pk.name}」`);
      };
    });
    $$('[data-pdel]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const pk = pocket.find((x) => x.id === b.dataset.pdel);
        if (!pk) return;
        A.state.pocketItems = A.state.pocketItems.filter((x) => x.id !== pk.id);
        A.saveState();
        renderShopSubView();
        toast(`已丢弃「${pk.name}」`);
      };
    });
    $$('[data-pswipe]', svBody).forEach((wrap) => {
      const card = $('.ss-parcel-item', wrap);
      if (!card) return;
      let sx = 0;
      let sy = 0;
      let tracking = false;
      const startTrack = (x, y) => { sx = x; sy = y; tracking = true; card.style.transition = 'none'; };
      const moveTrack = (x, y) => {
        if (!tracking) return;
        const dx = x - sx;
        const dy = y - sy;
        if (Math.abs(dy) > Math.abs(dx) + 8) return;
        const base = wrap.classList.contains('open') ? 74 : 0;
        const tx = Math.max(0, Math.min(82, base + dx));
        card.style.transform = `translateX(${tx}px)`;
        const acts = $('.ss-parcel-acts', wrap);
        if (acts) acts.style.opacity = String(Math.min(1, tx / 40));
      };
      const endTrack = (x, y) => {
        if (!tracking) return;
        tracking = false;
        card.style.transition = '';
        card.style.transform = '';
        const acts = $('.ss-parcel-acts', wrap);
        if (acts) acts.style.opacity = '';
        const dx = x - sx;
        const dy = y - sy;
        if (Math.abs(dx) < 20 || Math.abs(dx) < Math.abs(dy)) return;
        if (dx > 0) {
          $$('[data-pswipe].open', svBody).forEach((el) => { if (el !== wrap) el.classList.remove('open'); });
          wrap.classList.add('open');
        } else {
          wrap.classList.remove('open');
        }
      };
      card.addEventListener('touchstart', (ev) => {
        if (ev.touches?.[0]) startTrack(ev.touches[0].clientX, ev.touches[0].clientY);
      }, { passive: true });
      card.addEventListener('touchmove', (ev) => {
        if (ev.touches?.[0]) moveTrack(ev.touches[0].clientX, ev.touches[0].clientY);
      }, { passive: true });
      card.addEventListener('touchend', (ev) => {
        if (ev.changedTouches?.[0]) endTrack(ev.changedTouches[0].clientX, ev.changedTouches[0].clientY);
      }, { passive: true });
      card.addEventListener('pointerdown', (ev) => {
        if (ev.pointerType !== 'touch') startTrack(ev.clientX, ev.clientY);
      });
      card.addEventListener('pointermove', (ev) => {
        if (ev.pointerType !== 'touch') moveTrack(ev.clientX, ev.clientY);
      });
      card.addEventListener('pointerup', (ev) => {
        if (ev.pointerType !== 'touch') endTrack(ev.clientX, ev.clientY);
      });
      card.onclick = (ev) => {
        if (ev.target.closest('[data-gift], [data-pdel]')) return;
        if (wrap.classList.contains('open')) wrap.classList.remove('open');
      };
    });
  }

  let bookStudioIdx = 0;
  let bookReaderOpen = false;

  function clearReaderEvents() {
    const svB = $('#svBody');
    if (svB) {
      svB.onclick = null;
      svB.onscroll = null;
      svB.oncontextmenu = null;
      svB.onpointerdown = null;
      svB.onpointerup = null;
      svB.onpointermove = null;
      svB.onpointercancel = null;
      svB.ontouchstart = null;
      svB.ontouchmove = null;
      svB.ontouchend = null;
      svB.ontouchcancel = null;
      svB.style.cssText = '';
    }
    const svLayer = $('#subViewLayer');
    if (svLayer) svLayer.onclick = null;
    if ($('#svTopbar')) $('#svTopbar').classList.remove('ff-reader-hide');
    if ($('#svFooter')) {
      $('#svFooter').classList.remove('ff-reader-hide');
      $('#svFooter').innerHTML = '';
    }
    $('#rdTocPop')?.remove();
  }

  A.hasFanficBackTarget = () => !!bookReaderOpen;
  A.handleFanficBack = () => {
    if (bookReaderOpen) {
      bookReaderOpen = false;
      clearReaderEvents();
      renderFanficSubView();
      return true;
    }
    return false;
  };

  function openBookManageModal(books, initIdx = 0) {
    if (!books.length) return toast('书架暂无书籍');
    let mIdx = Math.max(0, Math.min(initIdx, books.length - 1));
    let activeSeg = 'settings';
    let noteQuery = '';
    const ch = A.getActiveChar();
    const u = A.getCurrentUser();
    const userName = u?.name || '我';
    const charName = ch?.name || 'TA';

    const drawManage = () => {
      const f = books[mIdx] || books[0];
      if (!f) { closeModal(); renderFanficSubView(); return; }
      const chaps = f.chapters || [];
      const curChapIdx = Math.min(Math.max(0, chaps.length - 1), Math.max(0, Number(f.lastReadIdx) || 0));
      const maxAllowed = Math.min(Math.max(1, chaps.length), Math.max(1, Number(f.allowedUpTo) || 1));
      const notes = f.charNotes || [];
      const uPct = chaps.length > 1 ? Math.min(100, Math.round(((curChapIdx + 1) / chaps.length) * 100)) : (f.readMinutes ? 12 : 0);
      const cPct = typeof f.charProgress === 'number' ? Math.min(100, Math.max(0, Math.round(f.charProgress))) : (notes.length ? Math.min(100, Math.max(12, Math.round((notes.length / Math.max(1, chaps.length)) * 100))) : 0);
      const readMins = Number(f.readMinutes) || (uPct > 0 ? Math.max(11, Math.round(uPct * 1.5)) : 0);
      const curStatus = f.readStatus || (f.finished ? 'read' : (uPct > 0 ? 'reading' : 'unread'));
      const filteredNotes = noteQuery.trim()
        ? notes.filter((n) => `${n.charName || ''} ${n.scope || ''} ${n.comment || ''}`.toLowerCase().includes(noteQuery.trim().toLowerCase()))
        : notes;

      openModal(`
        ${books.length > 1 ? `
          <div class="ff-mgr-books">
            ${books.map((bk, idx) => `
              <button type="button" class="ff-mgr-book-tab ${idx === mIdx ? 'active' : ''}" data-mgrbk="${idx}">${escapeHtml(bk.title)}</button>
            `).join('')}
          </div>
        ` : ''}

        <div class="books-detail-top">
          <div class="books-detail-cover" id="nvCoverUploadBox" title="点击上传/更换封面">
            ${f.cover ? `<img src="${escapeAttr(f.cover)}" alt="">` : `<div class="books-cover-art"><div class="books-cover-badge">BOOKS</div><div class="books-cover-name" style="font-size:12px;">${escapeHtml(f.title)}</div><div class="books-cover-author" style="font-size:9px;">${escapeHtml(f.author || '佚名')}</div></div>`}
            <input type="file" id="nvCoverFileInp" accept="image/*" hidden>
          </div>
          <div class="books-detail-info">
            <h3>${escapeHtml(f.title)}</h3>
            <div class="bdi-author">${escapeHtml(f.author || '佚名')} · 共 ${chaps.length} 篇</div>
            <div class="books-detail-actions">
              <button type="button" class="books-read-link" id="nvGoReadBtn">阅读</button>
              <select id="nvReadStatusSel" class="books-status-sel">
                <option value="reading" ${curStatus === 'reading' ? 'selected' : ''}>在读</option>
                <option value="unread" ${curStatus === 'unread' ? 'selected' : ''}>未读</option>
                <option value="read" ${curStatus === 'read' ? 'selected' : ''}>已读</option>
              </select>
            </div>
          </div>
        </div>

        <div class="books-coread-card">
          <div class="books-coread-title">我们的共读记录</div>
          <div class="books-coread-grid">
            <div class="books-coread-col">
              <div>${escapeHtml(userName)} · 上次读到 <span class="books-coread-pct">${uPct}%</span></div>
              <div class="books-coread-sub">上次 ${escapeHtml(f.time || '刚刚')}</div>
            </div>
            <div class="books-coread-col">
              <div>${escapeHtml(charName)} · 上次读到 <span class="books-coread-pct">${cPct}%</span></div>
              <div class="books-coread-sub">${notes.length ? `上次 ${escapeHtml(notes[0].time || '已读')}` : '上次 还没开始'}</div>
            </div>
          </div>
          <div class="books-coread-foot">
            <span>共读 ${readMins} 分钟</span>
            <span>最近翻开 ${escapeHtml(f.time || '今天')}</span>
          </div>
        </div>

        <div class="books-seg-tabs" style="grid-template-columns:1fr 1fr 1fr;">
          <button type="button" class="books-seg-tab ${activeSeg === 'bookmarks' ? 'active' : ''}" data-bseg="bookmarks">书签</button>
          <button type="button" class="books-seg-tab ${activeSeg === 'notes' ? 'active' : ''}" data-bseg="notes">批注 (${notes.length})</button>
          <button type="button" class="books-seg-tab ${activeSeg === 'settings' ? 'active' : ''}" data-bseg="settings">设置</button>
        </div>

        ${activeSeg === 'bookmarks' ? `
          ${(f.bookmarks || []).length ? (f.bookmarks || []).map((bm) => `
            <div class="simple-card" style="padding:10px 12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;" data-bmchap="${bm.chapIdx}">
              <div>
                <div style="font-size:12.5px;font-weight:600;color:var(--ink);">${escapeHtml(bm.chapTitle)}</div>
                <div class="muted" style="font-size:10.5px;">第 ${bm.chapIdx + 1} 章 · ${escapeHtml(bm.time || '')}</div>
              </div>
              <span style="font-size:11px;color:var(--accent);">继续读 →</span>
            </div>
          `).join('') : '<div class="empty" style="padding:18px 0;">暂无书签，在阅读器里点「书签」即可记录</div>'}
        ` : activeSeg === 'notes' ? `
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">
            <input type="text" class="books-note-search" id="nvNoteSearchInp" style="margin-bottom:0;flex:1;" value="${escapeAttr(noteQuery)}" placeholder="搜索批注、引文、回复…">
            <button type="button" class="bare-icon-act" id="nvAskCharReadBtn" title="让 ${escapeHtml(charName)} 读一章写心得" aria-label="让 TA 写心得"><svg viewBox="0 0 24 24"><path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"/><path d="M18.5 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z"/></svg></button>
          </div>
          ${filteredNotes.length ? `<div class="books-notes-scroll">${filteredNotes.map((n) => `
            <div class="books-note-card">
              <div class="books-note-head">
                <strong>${escapeHtml(n.charName)} · ${escapeHtml(n.scope || '')}</strong>
                <span class="muted">${escapeHtml(n.time || '')}</span>
              </div>
              <div class="books-note-body">${escapeHtml(n.comment || '')}</div>
            </div>
          `).join('')}</div>` : '<div class="empty" style="padding:18px 0;">暂无批注记录</div>'}
        ` : `
          <div class="simple-card" style="padding:12px 14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
              <span style="font-size:12.5px;font-weight:600;color:var(--ink);">限制 ${escapeHtml(charName)} 阅读章节</span>
              <button type="button" class="nr-link-btn ${f.restricted ? 'active' : ''}" id="nvRestrictToggle">${f.restricted ? '已开启' : '已关闭'}</button>
            </div>
            ${f.restricted ? `
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
                <span class="muted">开放至第</span>
                <input id="nvAllowedInp" type="number" min="1" max="${Math.max(1, chaps.length)}" value="${maxAllowed}" style="width:62px;border:1px solid var(--line);background:var(--card-2);border-radius:6px;padding:3px 6px;font-size:12px;color:var(--ink);">
                <span class="muted">/ ${Math.max(1, chaps.length)} 章</span>
                <button type="button" class="nr-link-btn active" id="nvApplyLimitBtn">应用</button>
              </div>
            ` : ''}
            <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px dashed var(--line);margin-bottom:10px;">
              <span style="font-size:12px;color:var(--ink-2);">全本锁住（角色不可见）</span>
              <button type="button" class="nr-link-btn ${f.lockedAll ? 'active' : ''}" id="nvLockAllBtn">${f.lockedAll ? '已全锁(点击解锁)' : '暂时全锁'}</button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px dashed var(--line);margin-bottom:10px;">
              <span style="font-size:12px;color:var(--ink-2);">上传 / 更换书籍封面</span>
              <button type="button" class="bare-icon-act" id="nvSetCoverBtn" title="更换封面" aria-label="更换封面"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg></button>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px dashed var(--line);">
              <span style="font-size:12px;color:var(--ink-2);">从书房删除这本书</span>
              <button type="button" class="bare-del-btn" id="nvDelBookBtn2" title="从书房删除" aria-label="删除">${ICONS.trash}</button>
            </div>
          </div>
        `}
      `);

      const mb = $('#ovoModalBody');
      $$('[data-mgrbk]', mb).forEach((btn) => {
        btn.onclick = () => { mIdx = Number(btn.dataset.mgrbk) || 0; drawManage(); };
      });
      const coverBox = $('#nvCoverUploadBox');
      const coverInp = $('#nvCoverFileInp');
      if (coverBox && coverInp) {
        coverBox.onclick = () => coverInp.click();
        coverInp.onchange = async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          f.cover = await A.readAndCompressImage(file, 720, 0.78);
          A.saveState();
          drawManage();
          renderFanficSubView();
          toast('封面已更新');
        };
      }
      if ($('#nvSetCoverBtn') && coverInp) $('#nvSetCoverBtn').onclick = () => coverInp.click();
      if ($('#nvGoReadBtn')) {
        $('#nvGoReadBtn').onclick = () => {
          bookStudioIdx = mIdx;
          closeModal();
          renderFanficSubView();
          $('#ffOpenReaderBtn')?.click();
        };
      }
      if ($('#nvReadStatusSel')) {
        $('#nvReadStatusSel').onchange = (e) => {
          f.readStatus = e.target.value;
          A.saveState();
          renderFanficSubView();
          toast('阅读状态已更新');
        };
      }
      $$('[data-bseg]', mb).forEach((btn) => {
        btn.onclick = () => { activeSeg = btn.dataset.bseg; drawManage(); };
      });
      if ($('#nvNoteSearchInp')) {
        $('#nvNoteSearchInp').oninput = (e) => { noteQuery = e.target.value; drawManage(); };
      }
      $$('[data-bmchap]', mb).forEach((el) => {
        el.onclick = () => {
          f.lastReadIdx = Number(el.dataset.bmchap) || 0;
          bookStudioIdx = mIdx;
          A.saveState();
          closeModal();
          renderFanficSubView();
          $('#ffOpenReaderBtn')?.click();
        };
      });
      if ($('#nvRestrictToggle')) {
        $('#nvRestrictToggle').onclick = () => {
          f.restricted = !f.restricted;
          if (f.restricted && !f.allowedUpTo) f.allowedUpTo = 1;
          A.saveState();
          drawManage();
          renderFanficSubView();
        };
      }
      if ($('#nvApplyLimitBtn')) {
        $('#nvApplyLimitBtn').onclick = () => {
          const val = Math.max(1, Math.min(Math.max(1, chaps.length), Number($('#nvAllowedInp').value) || 1));
          f.allowedUpTo = val;
          A.saveState();
          drawManage();
          renderFanficSubView();
          toast(`已开放至第 ${val} 章`);
        };
      }
      if ($('#nvLockAllBtn')) {
        $('#nvLockAllBtn').onclick = () => {
          f.lockedAll = !f.lockedAll;
          A.saveState();
          drawManage();
          renderFanficSubView();
        };
      }
      if ($('#nvAskCharReadBtn')) {
        $('#nvAskCharReadBtn').onclick = async () => {
          if (!ch) return toast('请先创建角色');
          if (!A.state.api?.url || !A.state.api?.key) return toast('请先配置 API');
          if (f.lockedAll) return toast('这本书目前设为全本锁住，角色无法翻阅');
          const openChaps = f.restricted ? chaps.slice(0, maxAllowed) : chaps;
          if (!openChaps.length) return toast('当前没有对角色开放的章节');
          const ctrl = A.toggleAiTask('fanfic_read');
          if (!ctrl) return;
          const readingParts = openChaps.slice(-2).map((c) => `【${c.title}】\n${(c.content || '').slice(0, 1200)}`).join('\n\n');
          toast(`${ch.name} 正在翻看《${f.title}》…`);
          try {
            const res = await A.callAI(
              A.buildCharSystemPrompt(ch, `你正在阅读《${f.title}》${f.restricted ? `（对方只对你开放到第${openChaps.length}章）` : ''}。请结合原文内容写一段80~150字的真实读后感。`, '', ch.id, { skipChatProtocol: true }),
              [{ role: 'user', content: `原文片段：\n${readingParts}` }],
              300,
              { signal: ctrl.signal }
            );
            if (res.aborted) return;
            if (res.ok && res.text) {
              if (!Array.isArray(f.charNotes)) f.charNotes = [];
              f.charNotes.unshift({
                id: uid('cn'),
                charId: ch.id,
                charName: ch.name,
                scope: f.restricted ? `读至第 ${openChaps.length}/${chaps.length} 章` : '读完开放全文',
                comment: res.text.trim(),
                time: nowHM()
              });
              A.saveState();
              drawManage();
              toast('已写下批注');
            } else toast(res.error || '生成失败');
          } finally {
            A.clearAiTask('fanfic_read', ctrl);
          }
        };
      }
      if ($('#nvDelBookBtn2')) {
        $('#nvDelBookBtn2').onclick = () => {
          askConfirm(`确定从书房删除《${f.title}》吗？`, () => {
            A.state.fanfics = (A.state.fanfics || []).filter((x) => x.id !== f.id);
            bookStudioIdx = Math.max(0, Math.min(bookStudioIdx, A.state.fanfics.length - 1));
            A.saveState();
            closeModal();
            renderFanficSubView();
            toast('已移除');
          }, '删除');
        };
      }
    };

    drawManage();
  }

  function renderFanficSubView() {
    bookReaderOpen = false;
    clearReaderEvents();
    $('#svTitleMain').textContent = '书店';
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    $('#svTitleSub').textContent = 'BOOKS STUDIO';
    $('#svRightActions').innerHTML = '';

    const books = A.state.fanfics || [];
    if (bookStudioIdx >= books.length) bookStudioIdx = Math.max(0, books.length - 1);
    const cur = books[bookStudioIdx] || null;

    $('#svBody').innerHTML = `
      <input type="file" id="ffTxtFileInp" accept=".txt,text/plain" hidden>
      ${cur ? `
        <div class="ff-lib-head">
          <span class="ff-lib-title">Library</span>
          <div class="ff-head-acts">
            <button type="button" class="ff-rect-btn" id="ffManageBtn">管理</button>
            <button type="button" class="ff-rect-btn is-accent" id="ffImportTxtBtn">导入 .txt</button>
          </div>
        </div>
        <div class="ff-continue-card" id="ffOpenReaderBtn">
          <div class="ff-cont-cover ${cur.cover ? 'has-cover' : ''}">
            ${cur.cover ? `<img src="${escapeAttr(cur.cover)}" alt="">` : ''}
            <span>${escapeHtml(cur.title)}</span>
            <small>${escapeHtml(cur.author || '佚名')}</small>
          </div>
          <div class="ff-cont-info">
            <div class="ff-cont-kicker">继续阅读</div>
            <div class="ff-cont-title">${escapeHtml(cur.title)}</div>
            <div class="ff-cont-chap">第 ${(cur.lastReadIdx || 0) + 1} 章 · 共 ${(cur.chapters || []).length} 章</div>
            <div class="ff-cont-bar"><i style="width:${Math.max(8, Math.round((((cur.lastReadIdx || 0) + 1) / Math.max(1, (cur.chapters || []).length)) * 100))}%"></i></div>
            <div class="ff-cont-meta">${Math.max(8, Math.round((((cur.lastReadIdx || 0) + 1) / Math.max(1, (cur.chapters || []).length)) * 100))}%</div>
          </div>
        </div>
        <div class="ff-shelf-head">
          <strong>书架</strong>
          <span>${books.length} 本</span>
        </div>
        <div class="ff-shelf-grid">
          ${books.map((b, i) => `
            <div class="ff-shelf-item ${i === bookStudioIdx ? 'active' : ''}" data-ffread="${i}">
              <div class="ff-chase-mini ${b.cover ? 'has-cover' : ''}">
                ${b.cover ? `<div class="ff-chase-bg-box"><img class="ff-chase-bg" src="${escapeAttr(b.cover)}" alt=""></div>` : ''}
                <div class="ff-chase-mini-main">
                  <div class="ff-chase-title">${escapeHtml(b.title)}</div>
                  <div class="ff-chase-sub">${escapeHtml(b.author || '佚名')}</div>
                </div>
                <div class="ff-chase-rail"></div>
              </div>
              <div class="ff-shelf-foot">
                <span>${escapeHtml(b.title)}</span>
                <small>${Math.max(8, Math.round((((b.lastReadIdx || 0) + 1) / Math.max(1, (b.chapters || []).length)) * 100))}%</small>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="ff-lib-head">
          <span class="ff-lib-title">Library</span>
          <div class="ff-head-acts">
            <button type="button" class="ff-rect-btn" id="ffManageBtn">管理</button>
            <button type="button" class="ff-rect-btn is-accent" id="ffImportTxtBtn">导入 .txt</button>
          </div>
        </div>
        <div class="empty">书架空空如也，点上方「导入 .txt」添加小说</div>
      `}
    `;

    $('#ffImportTxtBtn').onclick = () => $('#ffTxtFileInp').click();
    if ($('#ffManageBtn')) $('#ffManageBtn').onclick = () => openBookManageModal(books, bookStudioIdx);
    $('#ffTxtFileInp').onchange = (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = (ev) => {
        const text = String(ev.target.result || '');
        const chapters = splitNovelIntoChapters(text);
        A.state.fanfics.unshift({
          id: uid('bk'),
          title: f.name.replace(/\.txt$/i, ''),
          author: '本地导入',
          fandom: 'TXT',
          chapters: chapters,
          lastReadIdx: 0
        });
        bookStudioIdx = 0;
        A.saveState();
        renderFanficSubView();
        toast('已导入书籍');
      };
      r.readAsText(f);
    };

    const openReader = () => {
      if (!cur) return;
      bookReaderOpen = true;
      const chaps = cur.chapters || [];
      let idx = Math.min(cur.lastReadIdx || 0, Math.max(0, chaps.length - 1));
      let pageIdx = 0;
      let showSet = false;
      let showToc = false;
      let immersive = false;
      let fontSize = Number(cur.readerFontSize) || 16;
      let lineHeight = Number(cur.readerLineHeight) || 1.9;
      let bgTheme = cur.readerTheme || 'white';
      let readMode = cur.readerMode || 'scroll';

      const renderChapterBlock = (cIdx, viewParas, isFirstBlock) => {
        const chapObj = chaps[cIdx] || { title: `第 ${cIdx + 1} 章`, content: '' };
        const chapTitle = chapObj.title || `第 ${cIdx + 1} 章`;
        return `
          <div class="ff-chap-block" data-chapidx="${cIdx}">
            ${!isFirstBlock ? `<div class="ff-chap-divider"><span>${escapeHtml(chapTitle)}</span></div>` : `<div class="ff-reader-chap">${escapeHtml(chapTitle)}</div>`}
            <div class="ff-reader-prose" style="font-size:${fontSize}px;line-height:${lineHeight};">${viewParas.map(({ text: p, pIdx }) => {
              const matched = notesListFor(cIdx, pIdx);
              return `<p class="ff-rpara" data-cidx="${cIdx}" data-pidx="${pIdx}">${escapeHtml(p)}</p>${matched.map((n) => {
                const noteChar = (A.state.chars || []).find((c) => c.id === n.charId) || A.getActiveChar();
                const avSrc = n.charAvatar || noteChar?.avatar || '';
                return `<div class="ff-inline-note" data-noteid="${escapeAttr(n.id)}"><div class="ff-inline-note-head"><div class="ff-inline-note-user"><span class="ff-inline-note-av">${avSrc ? `<img src="${escapeAttr(avSrc)}" alt="">` : escapeHtml((n.charName || '评').slice(0, 1))}</span><span class="ff-inline-note-who">${escapeHtml(n.charName || '批注')}</span></div><button type="button" class="ff-inline-note-del" data-delnote="${escapeAttr(n.id)}" title="删除批注">×</button></div><div class="ff-inline-note-body">${escapeHtml(n.comment || n.note || '')}</div></div>`;
              }).join('')}`;
            }).join('')}</div>
          </div>
        `;
      };

      const notesListFor = (cIdx, pIdx) => (Array.isArray(cur.charNotes) ? cur.charNotes : []).filter((n) => n && n.chapIdx === cIdx && n.paraIdx === pIdx);
      const getParasFor = (cIdx) => {
        const raw = String(chaps[cIdx]?.content || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
        return (raw.length ? raw : ['']).map((text, pIdx) => ({ text, pIdx }));
      };

      const drawChapter = (preserveScrollTop = null) => {
        if (!bookReaderOpen) return;
        const cp = chaps[idx] || { title: '正文', content: '' };
        const isBookmarked = Array.isArray(cur.bookmarks) && cur.bookmarks.some((bm) => bm.chapIdx === idx);
        $('#svTitleMain').textContent = cur.title;
        $('#svTitleSub').textContent = cp.title || `第 ${idx + 1} 章`;
        $('#svRightActions').innerHTML = `
          <button type="button" class="bare-icon-act" id="rdBookmarkBtn" title="${isBookmarked ? '取消书签' : '存书签'}" aria-label="书签" style="color:${isBookmarked ? 'var(--accent)' : 'var(--ink-2)'};">
            <svg viewBox="0 0 24 24" style="${isBookmarked ? 'fill:var(--accent);stroke:var(--accent);' : ''}"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>
          </button>
        `;
        if ($('#svTopbar')) $('#svTopbar').classList.toggle('ff-reader-hide', immersive);
        if ($('#svFooter')) $('#svFooter').classList.toggle('ff-reader-hide', immersive);

        const svBody = $('#svBody');
        svBody.style.backgroundImage = cur.readerBg ? `url("${cur.readerBg}")` : '';
        svBody.style.backgroundSize = cur.readerBg ? 'cover' : '';
        svBody.style.backgroundPosition = cur.readerBg ? 'center' : '';
        svBody.style.overflowY = readMode === 'page' ? 'hidden' : 'auto';
        svBody.style.touchAction = readMode === 'page' ? 'pan-y' : 'auto';

        const paras = getParasFor(idx);
        const pages = [];
        if (readMode === 'page') {
          const maxCharsPerPage = Math.max(180, Math.round(340 * (16 / fontSize)));
          let curPage = [];
          let curLen = 0;
          paras.forEach((item) => {
            if (curPage.length && curLen + item.text.length > maxCharsPerPage) {
              pages.push(curPage);
              curPage = [];
              curLen = 0;
            }
            curPage.push(item);
            curLen += item.text.length;
          });
          if (curPage.length) pages.push(curPage);
        } else {
          pages.push(paras);
        }
        if (pageIdx >= pages.length) pageIdx = Math.max(0, pages.length - 1);
        const viewParas = pages[pageIdx] || [];

        const scrollEndInit = readMode === 'scroll' ? chaps.length - 1 : idx;
        svBody.innerHTML = `
          <div class="ff-reader-page is-${escapeAttr(bgTheme)} ${readMode === 'page' ? 'is-page-mode' : ''}" style="${cur.readerBg ? 'background:rgba(255,255,255,0.82);backdrop-filter:blur(2px);padding:12px;border-radius:10px;' : ''}">
            ${readMode === 'scroll'
              ? Array.from({ length: scrollEndInit - idx + 1 }, (_, k) => renderChapterBlock(idx + k, getParasFor(idx + k), k === 0)).join('')
              : `${pageIdx === 0 ? `<div class="ff-reader-chap">${escapeHtml(cp.title || `第 ${idx + 1} 章`)}</div>` : ''}
                 <div class="ff-reader-prose" style="font-size:${fontSize}px;line-height:${lineHeight};">${viewParas.map(({ text: p, pIdx }) => {
                   const matched = notesListFor(idx, pIdx);
                   return `<p class="ff-rpara" data-cidx="${idx}" data-pidx="${pIdx}">${escapeHtml(p)}</p>${matched.map((n) => {
                     const noteChar = (A.state.chars || []).find((c) => c.id === n.charId) || A.getActiveChar();
                     const avSrc = n.charAvatar || noteChar?.avatar || '';
                     return `<div class="ff-inline-note" data-noteid="${escapeAttr(n.id)}"><div class="ff-inline-note-head"><div class="ff-inline-note-user"><span class="ff-inline-note-av">${avSrc ? `<img src="${escapeAttr(avSrc)}" alt="">` : escapeHtml((n.charName || '评').slice(0, 1))}</span><span class="ff-inline-note-who">${escapeHtml(n.charName || '批注')}</span></div><button type="button" class="ff-inline-note-del" data-delnote="${escapeAttr(n.id)}" title="删除批注">×</button></div><div class="ff-inline-note-body">${escapeHtml(n.comment || n.note || '')}</div></div>`;
                   }).join('')}`;
                 }).join('')}</div>
                 <div class="ff-reader-page-ind">${pageIdx + 1} / ${pages.length}</div>`
            }
          </div>
        `;
        svBody.scrollTop = preserveScrollTop !== null ? preserveScrollTop : 0;

        if (readMode === 'scroll') {
          svBody.onscroll = () => {
            const blocks = $$('.ff-chap-block', svBody);
            const bodyTop = svBody.getBoundingClientRect().top;
            let activeChap = idx;
            blocks.forEach((blk) => {
              const r = blk.getBoundingClientRect();
              if (r.top <= bodyTop + 110 && r.bottom >= bodyTop + 40) {
                activeChap = Number(blk.dataset.chapidx) || 0;
              }
            });
            if (activeChap !== idx) {
              idx = activeChap;
              cur.lastReadIdx = idx;
              const acp = chaps[idx] || { title: `第 ${idx + 1} 章` };
              $('#svTitleSub').textContent = acp.title || `第 ${idx + 1} 章`;
              const progEl = $('.ff-rfoot-prog', $('#svFooter'));
              if (progEl) progEl.textContent = `${idx + 1} / ${Math.max(1, chaps.length)}`;
              if ($('#rdPrevBtn')) $('#rdPrevBtn').disabled = idx <= 0;
              if ($('#rdNextBtn')) $('#rdNextBtn').disabled = idx >= chaps.length - 1;
              A.saveState();
            }
          };
        } else {
          svBody.onscroll = null;
        }

        $('#rdTocPop')?.remove();
        if (showToc && !immersive) {
          const toc = document.createElement('div');
          toc.id = 'rdTocPop';
          toc.className = 'ff-toc-drawer';
          toc.innerHTML = chaps.map((c, cIdx) => `
            <div class="ff-toc-item ${cIdx === idx ? 'active' : ''}" data-tocidx="${cIdx}">${escapeHtml(c.title || `第 ${cIdx + 1} 章`)}</div>
          `).join('');
          $('#svTopbar')?.insertAdjacentElement('afterend', toc);
          $$('[data-tocidx]', toc).forEach((el) => {
            el.onclick = () => {
              idx = Number(el.dataset.tocidx) || 0;
              pageIdx = 0;
              cur.lastReadIdx = idx;
              showToc = false;
              A.saveState();
              drawChapter();
            };
          });
        }

        $('#svFooter').innerHTML = `
          ${showSet ? `
            <div class="ff-reader-settings" id="rdSettingsPanel">
              <input type="file" id="rdBgFileInp" accept="image/*" hidden>
              <div class="ff-rset-row">
                <span>翻页模式</span>
                <div class="ff-rset-right">
                  <div class="ff-seg-group cols-2">
                    <button type="button" class="ff-seg-item ${readMode === 'scroll' ? 'active' : ''}" data-rdmode="scroll">上下滚动</button>
                    <button type="button" class="ff-seg-item ${readMode === 'page' ? 'active' : ''}" data-rdmode="page">左右翻页</button>
                  </div>
                  <span class="ff-rset-icon" aria-hidden="true"></span>
                </div>
              </div>
              <div class="ff-rset-row">
                <span>背景主题</span>
                <div class="ff-rset-right">
                  <div class="ff-seg-group cols-3">
                    <button type="button" class="ff-seg-item ${bgTheme === 'white' ? 'active' : ''}" data-rdbgt="white">纯白</button>
                    <button type="button" class="ff-seg-item ${bgTheme === 'warm' ? 'active' : ''}" data-rdbgt="warm">护眼</button>
                    <button type="button" class="ff-seg-item ${bgTheme === 'dark' ? 'active' : ''}" data-rdbgt="dark">夜间</button>
                  </div>
                  <span class="ff-rset-icon" aria-hidden="true"></span>
                </div>
              </div>
              <div class="ff-rset-row">
                <span>字号</span>
                <div class="ff-rset-right">
                  <div class="ff-seg-group cols-3">
                    <button type="button" class="ff-seg-item" id="rdFontDecBtn">A-</button>
                    <span class="ff-seg-val">${fontSize}</span>
                    <button type="button" class="ff-seg-item" id="rdFontIncBtn">A+</button>
                  </div>
                  <button type="button" class="bare-icon-act ff-rset-icon ${cur.readerBg ? 'active' : ''}" id="rdBgUploadBtn" title="背景图" aria-label="背景图">
                    <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
                  </button>
                </div>
              </div>
            </div>
          ` : ''}
          <div class="ff-reader-foot">
            <button type="button" class="ff-rfoot-btn" id="rdPrevBtn" ${idx <= 0 && (readMode !== 'page' || pageIdx <= 0) ? 'disabled' : ''}>上一章</button>
            <button type="button" class="ff-rfoot-btn ${showToc ? 'active' : ''}" id="rdTocToggleBtn">目录</button>
            <span class="ff-rfoot-prog">${idx + 1} / ${Math.max(1, chaps.length)}</span>
            <button type="button" class="ff-rfoot-btn ${showSet ? 'active' : ''}" id="rdSetToggleBtn">设置</button>
            <button type="button" class="ff-rfoot-btn" id="rdNextBtn" ${idx >= chaps.length - 1 && (readMode !== 'page' || pageIdx >= pages.length - 1) ? 'disabled' : ''}>下一章</button>
          </div>
        `;

        $('#rdBookmarkBtn').onclick = () => {
          if (!Array.isArray(cur.bookmarks)) cur.bookmarks = [];
          const ex = cur.bookmarks.findIndex((bm) => bm.chapIdx === idx);
          if (ex >= 0) {
            cur.bookmarks.splice(ex, 1);
            toast('已取消书签');
          } else {
            cur.bookmarks.unshift({ id: uid('bm'), chapIdx: idx, chapTitle: cp.title || `第 ${idx + 1} 章` });
            toast('已加入书签');
          }
          A.saveState();
          drawChapter();
        };

        $('#rdTocToggleBtn').onclick = () => {
          const top = svBody.scrollTop;
          showToc = !showToc;
          showSet = false;
          drawChapter(top);
        };
        $('#rdSetToggleBtn').onclick = () => {
          const top = svBody.scrollTop;
          showSet = !showSet;
          showToc = false;
          drawChapter(top);
        };
        if ($('#rdPrevBtn')) {
          $('#rdPrevBtn').onclick = () => {
            if (readMode === 'page' && pageIdx > 0) { pageIdx -= 1; drawChapter(); return; }
            if (idx > 0) { idx -= 1; pageIdx = 0; cur.lastReadIdx = idx; A.saveState(); drawChapter(); }
          };
        }
        if ($('#rdNextBtn')) {
          $('#rdNextBtn').onclick = () => {
            if (readMode === 'page' && pageIdx < pages.length - 1) { pageIdx += 1; drawChapter(); return; }
            if (idx < chaps.length - 1) { idx += 1; pageIdx = 0; cur.lastReadIdx = idx; A.saveState(); drawChapter(); }
          };
        }

        $$('[data-delnote]', svBody).forEach((btn) => {
          btn.onclick = (e) => {
            e.stopPropagation();
            const nid = btn.dataset.delnote;
            cur.charNotes = (cur.charNotes || []).filter((n) => n.id !== nid);
            A.saveState();
            const prevTop = svBody.scrollTop;
            drawChapter();
            svBody.scrollTop = prevTop;
            toast('已删除批注');
          };
        });

        let lpTimer = null;
        let longPressed = false;
        let selPop = null;
        let activePara = null;
        const clearNotePop = () => {
          if (selPop) { selPop.remove(); selPop = null; }
          if (activePara) { activePara.classList.remove('is-selected'); activePara = null; }
        };

        let startX = 0;
        let startY = 0;
        let swiped = false;
        const turnPrevPage = () => {
          if (pageIdx > 0) { pageIdx -= 1; drawChapter(); }
          else if (idx > 0) { idx -= 1; pageIdx = 999; cur.lastReadIdx = idx; A.saveState(); drawChapter(); }
        };
        const turnNextPage = () => {
          if (pageIdx < pages.length - 1) { pageIdx += 1; drawChapter(); }
          else if (idx < chaps.length - 1) { idx += 1; pageIdx = 0; cur.lastReadIdx = idx; A.saveState(); drawChapter(); }
        };

        const startLongPress = (target, clientX, clientY) => {
          const pEl = target?.closest?.('.ff-rpara');
          if (!pEl) return;
          longPressed = false;
          clearTimeout(lpTimer);
          const cx = clientX || (window.innerWidth / 2);
          const cy = clientY || 160;
          lpTimer = setTimeout(() => {
            lpTimer = null;
            longPressed = true;
            clearNotePop();
            const ch = A.getActiveChar();
            const pText = (pEl.textContent || '').trim();
            if (!ch || !pText) return;
            activePara = pEl;
            pEl.classList.add('is-selected');
            selPop = document.createElement('button');
            selPop.type = 'button';
            selPop.className = 'ff-note-pop-btn';
            selPop.textContent = `让 ${ch.name} 批注`;
            selPop.style.left = `${Math.max(16, Math.min(window.innerWidth - 130, cx - 54))}px`;
            selPop.style.top = `${Math.max(60, cy - 44)}px`;
            document.body.appendChild(selPop);
            selPop.onclick = async (e2) => {
              e2.stopPropagation();
              const targetChapIdx = Number(pEl.dataset.cidx);
              const pChapIdx = Number.isFinite(targetChapIdx) ? targetChapIdx : idx;
              const pIdx = Number(pEl.dataset.pidx) || 0;
              if (!A.state.api?.url || !A.state.api?.key) { clearNotePop(); return toast('请先配置 API'); }
              const ctrl = A.toggleAiTask('fanfic_para_note');
              if (!ctrl) {
                clearNotePop();
                return;
              }
              selPop.textContent = '点此停止';
              toast(`正在请 ${ch.name} 写批注…`);
              try {
                const sys = A.buildCharSystemPrompt(ch, `你正在和对方共读小说《${cur.title}》。请针对选中的这段原文，以你自己的性格与口吻写一条真实、有感触的批注（30~80字，不要客套）。`, '', ch.id, { skipChatProtocol: true });
                const res = await A.callAI(sys, [{ role: 'user', content: `选中原文：\n“${pText.slice(0, 320)}”` }], 240, { signal: ctrl.signal });
                if (res.aborted) return;
                clearNotePop();
                const noteText = res.ok ? String(res.text || '').trim() : '';
                if (!noteText) return toast(res.error || '批注生成失败');
                if (!Array.isArray(cur.charNotes)) cur.charNotes = [];
                cur.charNotes.unshift({
                  id: uid('cn'),
                  chapIdx: pChapIdx,
                  paraIdx: pIdx,
                  charId: ch.id,
                  charName: ch.name,
                  charAvatar: ch.avatar || '',
                  scope: chaps[pChapIdx]?.title || `第 ${pChapIdx + 1} 章`,
                  quote: pText.slice(0, 80),
                  comment: noteText,
                  time: nowHM()
                });
                A.saveState();
                drawChapter(svBody.scrollTop);
              } finally {
                A.clearAiTask('fanfic_para_note', ctrl);
              }
            };
          }, 420);
        };
        const cancelLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };

        svBody.oncontextmenu = (ev) => {
          if (ev.target.closest('.ff-rpara')) ev.preventDefault();
        };
        svBody.onpointerdown = (ev) => {
          if (ev.pointerType === 'touch') return;
          if (ev.target.closest('#rdSettingsPanel, #rdTocPop, .ff-rfoot-btn, #rdBookmarkBtn')) return;
          startX = ev.clientX;
          startY = ev.clientY;
          swiped = false;
          longPressed = false;
          startLongPress(ev.target, ev.clientX, ev.clientY);
        };
        svBody.onpointermove = (ev) => {
          if (ev.pointerType === 'touch') return;
          if (Math.abs(ev.clientX - startX) > 12 || Math.abs(ev.clientY - startY) > 12) cancelLp();
        };
        svBody.onpointerup = (ev) => {
          if (ev.pointerType === 'touch') return;
          cancelLp();
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (readMode === 'page' && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
            swiped = true;
            if (dx > 0) turnPrevPage();
            else turnNextPage();
          }
        };
        svBody.onpointercancel = cancelLp;
        svBody.ontouchstart = (ev) => {
          if (!ev.touches?.[0]) return;
          startX = ev.touches[0].clientX;
          startY = ev.touches[0].clientY;
          swiped = false;
          longPressed = false;
          startLongPress(ev.target, startX, startY);
        };
        svBody.ontouchmove = (ev) => {
          if (!ev.touches?.[0]) return;
          if (Math.abs(ev.touches[0].clientX - startX) > 14 || Math.abs(ev.touches[0].clientY - startY) > 14) cancelLp();
        };
        svBody.ontouchend = (ev) => {
          cancelLp();
          if (!ev.changedTouches?.[0]) return;
          const dx = ev.changedTouches[0].clientX - startX;
          const dy = ev.changedTouches[0].clientY - startY;
          if (readMode === 'page' && Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
            swiped = true;
            if (dx > 0) turnPrevPage();
            else turnNextPage();
          }
        };
        svBody.ontouchcancel = cancelLp;

        const svLayer = $('#subViewLayer');
        if (svLayer) {
          svLayer.onclick = (e) => {
            if (!bookReaderOpen || (!showSet && !showToc)) return;
            if (e.target.closest('#rdSettingsPanel, #rdTocPop, #rdSetToggleBtn, #rdTocToggleBtn, #rdPrevBtn, #rdNextBtn, #rdBookmarkBtn, #svBackBtn')) return;
            showSet = false;
            showToc = false;
            drawChapter(svBody.scrollTop);
          };
        }

        svBody.onclick = (e) => {
          if (longPressed || swiped) { longPressed = false; swiped = false; return; }
          if (e.target.closest('.ff-inline-note')) return;
          if (selPop) { clearNotePop(); return; }
          if (showSet || showToc) {
            showSet = false;
            showToc = false;
            drawChapter(svBody.scrollTop);
            return;
          }
          if (readMode === 'page') {
            const rect = svBody.getBoundingClientRect();
            const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
            if (relX < 0.28) { turnPrevPage(); return; }
            if (relX > 0.72) { turnNextPage(); return; }
          }
          immersive = !immersive;
          if ($('#svTopbar')) $('#svTopbar').classList.toggle('ff-reader-hide', immersive);
          if ($('#svFooter')) $('#svFooter').classList.toggle('ff-reader-hide', immersive);
        };

        if (showSet) {
          $('#rdFontDecBtn').onclick = () => { fontSize = Math.max(12, fontSize - 1); pageIdx = 0; cur.readerFontSize = fontSize; A.saveState(); drawChapter(svBody.scrollTop); };
          $('#rdFontIncBtn').onclick = () => { fontSize = Math.min(26, fontSize + 1); pageIdx = 0; cur.readerFontSize = fontSize; A.saveState(); drawChapter(svBody.scrollTop); };
          $$('[data-rdmode]', $('#svFooter')).forEach((b) => {
            b.onclick = () => { readMode = b.dataset.rdmode; pageIdx = 0; cur.readerMode = readMode; A.saveState(); drawChapter(); };
          });
          $$('[data-rdbgt]', $('#svFooter')).forEach((b) => {
            b.onclick = () => { bgTheme = b.dataset.rdbgt; cur.readerTheme = bgTheme; A.saveState(); drawChapter(svBody.scrollTop); };
          });
          $('#rdBgUploadBtn').onclick = () => {
            if (cur.readerBg) {
              openModal(`
                <h3>阅读背景图</h3>
                <div class="btn-row" style="justify-content:space-between;">
                  <button type="button" class="ff-rect-btn" id="rdBgClearModalBtn">清除背景图</button>
                  <button type="button" class="ff-rect-btn is-accent" id="rdBgPickModalBtn">更换图片</button>
                </div>
              `);
              $('#rdBgClearModalBtn').onclick = () => {
                delete cur.readerBg;
                A.saveState();
                closeModal();
                drawChapter();
                toast('已清除背景图');
              };
              $('#rdBgPickModalBtn').onclick = () => { closeModal(); $('#rdBgFileInp').click(); };
              return;
            }
            $('#rdBgFileInp').click();
          };
          $('#rdBgFileInp').onchange = async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            cur.readerBg = await A.readAndCompressImage(f, 1080, 0.8);
            A.saveState();
            drawChapter();
            toast('阅读背景已更新');
          };
        }
      };
      drawChapter();
    };
    if ($('#ffOpenReaderBtn')) {
      $('#ffOpenReaderBtn').onclick = (e) => {
        e.stopPropagation();
        openReader();
      };
    }
    $$('[data-ffread]', $('#svBody')).forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        bookStudioIdx = Number(el.dataset.ffread) || 0;
        openReader();
      };
    });
  }

  let musicShuffle = false;
  let musicRepeat = false;
  let musicViewTab = 'player';
  let musicQueueFilter = 'all';
  let musicActivePlaylistId = '';
  let musicEqPreset = 'FLAT';
  let musicSleepTimer = null;
  let musicSleepMins = 0;
  let musicStageTab = 'vinyl';
  let isAudioPlaying = false;
  const audioEl = new Audio();
  let _mzSleepEndAt = 0;
  let _eqAudioCtx = null;
  let _eqSource = null;
  let _eqFilterLow = null;
  let _eqFilterMid = null;
  let _eqFilterHigh = null;

  function isSameOriginOrLocalAudio(src) {
    if (!src) return false;
    if (/^(data:|blob:)/i.test(src)) return true;
    try {
      return new URL(src, location.href).origin === location.origin;
    } catch (_) {
      return false;
    }
  }

  function applyMusicEqFilter(preset = musicEqPreset) {
    if (!audioEl) return;
    const src = audioEl.currentSrc || audioEl.src || '';
    if (!isSameOriginOrLocalAudio(src)) return;
    if (!_eqAudioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        _eqAudioCtx = new AC();
        _eqSource = _eqAudioCtx.createMediaElementSource(audioEl);
        _eqFilterLow = _eqAudioCtx.createBiquadFilter();
        _eqFilterLow.type = 'lowshelf';
        _eqFilterLow.frequency.value = 180;
        _eqFilterMid = _eqAudioCtx.createBiquadFilter();
        _eqFilterMid.type = 'peaking';
        _eqFilterMid.frequency.value = 1200;
        _eqFilterMid.Q.value = 1;
        _eqFilterHigh = _eqAudioCtx.createBiquadFilter();
        _eqFilterHigh.type = 'highshelf';
        _eqFilterHigh.frequency.value = 4500;
        _eqSource.connect(_eqFilterLow);
        _eqFilterLow.connect(_eqFilterMid);
        _eqFilterMid.connect(_eqFilterHigh);
        _eqFilterHigh.connect(_eqAudioCtx.destination);
      } catch (_) {
        _eqAudioCtx = null;
        return;
      }
    }
    if (_eqAudioCtx.state === 'suspended') {
      _eqAudioCtx.resume().catch(() => {});
    }
    const map = {
      FLAT: [0, 0, 0],
      'BASS+': [7, -1, 1],
      VOCAL: [-2, 6, 2],
      'LO-FI': [3, 1, -6],
      '8-BIT': [-4, 4, 7]
    };
    const gains = map[preset] || [0, 0, 0];
    if (_eqFilterLow) _eqFilterLow.gain.value = gains[0];
    if (_eqFilterMid) _eqFilterMid.gain.value = gains[1];
    if (_eqFilterHigh) _eqFilterHigh.gain.value = gains[2];
  }

  function ensureMusicCollections() {
    if (!Array.isArray(A.state.customTracks)) A.state.customTracks = [];
    if (!Array.isArray(A.state.likedTracks)) A.state.likedTracks = [];
    if (!Array.isArray(A.state.playlists)) A.state.playlists = [];
  }

  function isTrackLiked(id) {
    ensureMusicCollections();
    return !!id && A.state.likedTracks.includes(id);
  }

  function getActiveTrack() {
    ensureMusicCollections();
    const list = A.state.customTracks;
    if (A.state.currentTrack) {
      const hit = list.find((t) => t.id === A.state.currentTrack.id);
      return hit || A.state.currentTrack;
    }
    return list[0] || null;
  }

  function syncHomeMusicCard() {
    const tr = getActiveTrack();
    if ($('#trackTitle')) $('#trackTitle').textContent = tr ? tr.title : '暂无播放';
    if ($('#trackArtist')) $('#trackArtist').textContent = tr ? (tr.artist || '未知歌手') : '未选曲';
    if ($('#trackLyric')) $('#trackLyric').textContent = tr ? (tr.lyric || '正在播放中…') : '请在音乐 app 中选择曲目…';
    if ($('#playIcon')) {
      $('#playIcon').innerHTML = isAudioPlaying
        ? '<rect x="4" y="3.2" width="2.8" height="9.6" rx="1.4" fill="currentColor"/><rect x="9.2" y="3.2" width="2.8" height="9.6" rx="1.4" fill="currentColor"/>'
        : '<path d="M4.8 3.6a1 1 0 0 1 1.5-.85l6.2 4.4a1 1 0 0 1 0 1.7l-6.2 4.4A1 1 0 0 1 4.8 12.4V3.6z" fill="currentColor"/>';
    }
    const pill = $('#homeListenPill');
    if (pill) {
      pill.classList.toggle('on', !!A.state.listenTogether);
      if (!pill.dataset.bound) {
        pill.dataset.bound = '1';
        pill.onclick = (e) => {
          e.stopPropagation();
          toggleListenTogetherWithModal();
        };
      }
    }
  }

  function toggleListenTogetherWithModal() {
    const ch = (A.state.listenCharId ? A.getChar(A.state.listenCharId) : null) || A.getActiveChar() || (A.state.chars || [])[0];
    const t = getActiveTrack();
    const u = A.getCurrentUser();
    if (A.state.listenTogether) {
      openModal(`
        <div class="lt-stage">
          <div class="lt-stage-glow"></div>
          <div class="lt-duet-pair">
            <div class="lt-wave-ring"></div>
            <div class="lt-duet-av left">${A.avatarHtml(u || { name: '我' })}</div>
            <div class="lt-duet-av right">${A.avatarHtml(ch || { name: 'TA' })}</div>
          </div>
          <div class="lt-title">正与 ${escapeHtml(ch?.name || 'TA')} 同步听歌</div>
          <div class="lt-song-bar">
            <div class="lt-song-cover">${t && t.cover ? `<img src="${escapeAttr(t.cover)}" style="width:100%;height:100%;object-fit:cover;" alt="">` : (ICONS.music || '♪')}</div>
            <div class="lt-song-meta">
              <div class="lt-song-name">${escapeHtml(t ? t.title : '随心同听中')}</div>
              <div class="lt-song-artist">${escapeHtml(t ? (t.artist || '正在播放') : '点播任意歌曲即同步')}</div>
            </div>
            <div class="lt-eq"><span></span><span></span><span></span></div>
          </div>
        </div>
        <div class="lt-act-row">
          <button type="button" class="lt-act-btn" id="ltKeepBtn">继续听</button>
          <button type="button" class="lt-act-btn danger" id="ltStopBtn">结束</button>
        </div>
      `, true, 'listen');
      $('#ltKeepBtn').onclick = closeModal;
      $('#ltStopBtn').onclick = () => {
        A.state.listenTogether = false;
        A.state.listenCharId = '';
        if (A.state.mcp?.listenTogether) {
          A.state.mcp.listenTogether.enabled = false;
          A.state.mcp.listenTogether.songTitle = '';
          A.state.mcp.listenTogether.artist = '';
        }
        A.saveState();
        closeModal();
        syncHomeMusicCard();
        if (A.currentSubView === 'music') renderMusicSubView();
        if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
        toast('已关闭一起听歌');
      };
      return;
    }
    const targets = (A.state.chars || []).filter((c) => !c.contactDeleted && !c.blockedChat);
    if (!targets.length) return toast('先添加联系人再一起听歌吧');
    let pickedId = ch?.id || targets[0].id;
    const pickedChar = A.getChar(pickedId) || targets[0];
    openModal(`
      <div class="lt-stage">
        <div class="lt-stage-glow"></div>
        <div class="lt-duet-pair">
          <div class="lt-wave-ring"></div>
          <div class="lt-duet-av left">${A.avatarHtml(u || { name: '我' })}</div>
          <div class="lt-duet-av right${targets.length > 1 ? ' is-clickable' : ''}" id="ltHeroPeerAv" ${targets.length > 1 ? 'title="点击切换对象"' : ''}>${A.avatarHtml(pickedChar)}</div>
        </div>
        <div class="lt-title">
          <span>邀</span>
          ${targets.length > 1 ? `
            <button type="button" class="lt-peer-trigger" id="ltPeerTrigger">
              <span id="ltHeroPeerName">${escapeHtml(pickedChar.name)}</span>
              <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>
            </button>
            <div class="lt-peer-menu" id="ltPeerMenu" hidden>
              ${targets.map((c) => `
                <button type="button" class="lt-peer-opt ${c.id === pickedId ? 'on' : ''}" data-ltchar="${escapeAttr(c.id)}">
                  <span class="lt-peer-opt-av">${A.avatarHtml(c)}</span>
                  <span class="lt-peer-opt-name">${escapeHtml(c.name)}</span>
                  <span class="lt-peer-opt-check">${c.id === pickedId ? '✓' : ''}</span>
                </button>
              `).join('')}
            </div>
          ` : `<span id="ltHeroPeerName">${escapeHtml(pickedChar.name)}</span>`}
          <span>一起听</span>
        </div>
        <div class="lt-song-bar">
          <div class="lt-song-cover">${t && t.cover ? `<img src="${escapeAttr(t.cover)}" style="width:100%;height:100%;object-fit:cover;" alt="">` : (ICONS.music || '♪')}</div>
          <div class="lt-song-meta">
            <div class="lt-song-name">${escapeHtml(t ? t.title : '随心听歌')}</div>
            <div class="lt-song-artist">${escapeHtml(t ? (t.artist || '当前曲目') : '开启后点播任意歌曲同步')}</div>
          </div>
          <div class="lt-eq"><span></span><span></span><span></span></div>
        </div>
      </div>
      <div class="lt-act-row">
        <button type="button" class="lt-act-btn" id="ltCancelBtn">取消</button>
        <button type="button" class="lt-act-btn primary" id="ltSendInviteBtn">发出邀请</button>
      </div>
    `, true, 'listen');
    const applyPickedChar = (nextId) => {
      pickedId = nextId;
      const nextCh = A.getChar(pickedId);
      $$('[data-ltchar]', $('#ovoModalBody')).forEach((item) => {
        const active = item.dataset.ltchar === pickedId;
        item.classList.toggle('on', active);
        const ck = item.querySelector('.lt-peer-opt-check');
        if (ck) ck.textContent = active ? '✓' : '';
      });
      if (nextCh && $('#ltHeroPeerAv')) {
        const avEl = $('#ltHeroPeerAv');
        avEl.innerHTML = A.avatarHtml(nextCh);
        avEl.style.animation = 'none';
        void avEl.offsetWidth;
        avEl.style.animation = '';
      }
      if (nextCh && $('#ltHeroPeerName')) $('#ltHeroPeerName').textContent = nextCh.name;
    };
    const peerTrigger = $('#ltPeerTrigger');
    const peerMenu = $('#ltPeerMenu');
    const setPeerMenuOpen = (open) => {
      if (!peerMenu || !peerTrigger) return;
      peerMenu.hidden = !open;
      peerTrigger.classList.toggle('open', open);
    };
    if (peerTrigger && peerMenu) {
      peerTrigger.onclick = (e) => { e.stopPropagation(); setPeerMenuOpen(peerMenu.hidden); };
      $('#ltHeroPeerAv').onclick = (e) => { e.stopPropagation(); setPeerMenuOpen(peerMenu.hidden); };
      $('#ovoModal .modal-card').onclick = (e) => {
        if (!e.target.closest('#ltPeerMenu') && !e.target.closest('#ltPeerTrigger') && !e.target.closest('#ltHeroPeerAv')) {
          setPeerMenuOpen(false);
        }
      };
    }
    $$('[data-ltchar]', $('#ovoModalBody')).forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        applyPickedChar(el.dataset.ltchar);
        setPeerMenuOpen(false);
      };
    });
    $('#ltCancelBtn').onclick = () => {
      if (A.isAiTaskRunning('listen_invite')) A.toggleAiTask('listen_invite', '已取消邀请');
      closeModal();
    };
    $('#ltSendInviteBtn').onclick = async () => {
      const target = A.getChar(pickedId);
      if (!target) return;
      if (!A.state.api?.url || !A.state.api?.key) {
        closeModal();
        toast('请先在设置配置 API 接口');
        return;
      }
      const btn = $('#ltSendInviteBtn');
      const ctrl = A.toggleAiTask('listen_invite');
      if (!ctrl) {
        btn.textContent = '发出邀请';
        return;
      }
      btn.textContent = '邀请中…';
      try {
        if (!A.state.chats || typeof A.state.chats !== 'object') A.state.chats = {};
        if (!Array.isArray(A.state.chats[target.id])) A.state.chats[target.id] = [];
        const chatMsgs = A.state.chats[target.id];
        const trackLabel = t ? `《${t.title}》${t.artist ? ' - ' + t.artist : ''}` : '一起听歌';
        const userName = u?.name || '我';
        const sys = A.buildCharSystemPrompt(
          target,
          `对方刚刚通过音乐软件给你发来了「一起听歌」邀请（曲目：${trackLabel}）。\n` +
          `请你完全结合自己的人设、当下时段作息与心情，自主决定是否接受：\n` +
          `1) 若愿意一起听：返回 decision="accept"，可在 preMsg 或 postMsg 写一句自然回应的话（也可留空）；\n` +
          `2) 若此刻不方便/在忙/生气不想听：返回 decision="reject"，填写理由或留空。\n` +
          `严格返回纯 JSON：{"decision":"accept|reject","preMsg":"点确认/拒绝之前先发出的消息(可选，多条用|||分隔)","postMsg":"系统播报接受/拒绝之后再发出的消息(可选，多条用|||分隔)"}`,
          '',
          target.id,
          { skipChatProtocol: true }
        );
        const res = await A.callAI(sys, [{ role: 'user', content: `邀请你一起听：${trackLabel}` }], 240, { signal: ctrl.signal });
        if (res.aborted) {
          btn.textContent = '发出邀请';
          return;
        }
        if (!res.ok || !res.text) {
          btn.textContent = '发出邀请';
          toast(res.error || '对方暂时没响应，请检查接口状态');
          return;
        }
        let decision = 'accept';
        let preLines = [];
        let postLines = [];
        const raw = res.text.trim();
        let obj = null;
        try {
          const jm = raw.match(/\{[\s\S]*\}/);
          if (jm) obj = JSON.parse(jm[0]);
        } catch (_) {}
        const splitSegs = (s) => String(s || '').split(/\|\|\|+|\r?\n+/).map((x) => x.trim()).filter(Boolean);
        if (obj && typeof obj === 'object') {
          if (String(obj.decision || '').toLowerCase() === 'reject') decision = 'reject';
          preLines = splitSegs(obj.preMsg);
          postLines = splitSegs(obj.postMsg);
        } else if (/^\[DECLINE:/i.test(raw)) {
          decision = 'reject';
          const reason = raw.replace(/^\[DECLINE:|\]$/gi, '').trim();
          if (reason) postLines = [reason];
        } else if (raw) {
          if (/(?:不方便|不想听|拒绝|没空|正忙|挂了|改天|算了)/.test(raw) && !/(?:好啊|可以|行|同意|来吧|一起听)/.test(raw)) {
            decision = 'reject';
          }
          postLines = splitSegs(raw);
        } else {
          decision = 'reject';
        }
        chatMsgs.push({ id: uid('m'), role: 'system', content: `${userName} 邀请了 ${target.name} 一起听 ${trackLabel}`, time: nowHM(), ts: Date.now() });
        closeModal();
        preLines.forEach((line) => chatMsgs.push({ id: uid('m'), role: 'assistant', content: line, time: nowHM(), ts: Date.now() }));
        if (decision === 'reject') {
          chatMsgs.push({ id: uid('m'), role: 'system', content: `${target.name} 拒绝了一起听`, time: nowHM(), ts: Date.now() });
          postLines.forEach((line) => chatMsgs.push({ id: uid('m'), role: 'assistant', content: line, time: nowHM(), ts: Date.now() }));
          A.saveState();
          if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
          toast(`${target.name} 拒绝了一起听`);
          return;
        }
        A.state.listenTogether = true;
        A.state.listenCharId = target.id;
        if (A.state.mcp?.listenTogether) {
          A.state.mcp.listenTogether.enabled = true;
          A.state.mcp.listenTogether.songTitle = t ? t.title : '随心听歌';
          A.state.mcp.listenTogether.artist = t?.artist || '';
        }
        chatMsgs.push({ id: uid('m'), role: 'system', content: `${target.name} 接受了一起听`, time: nowHM(), ts: Date.now() });
        postLines.forEach((line) => chatMsgs.push({ id: uid('m'), role: 'assistant', content: line, time: nowHM(), ts: Date.now() }));
        A.saveState();
        syncHomeMusicCard();
        if (A.currentSubView === 'music') renderMusicSubView();
        if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
        toast(`已与 ${target.name} 开启一起听`);
      } finally {
        A.clearAiTask('listen_invite', ctrl);
      }
    };
  }

  function openIncomingListenModal(ch, reasonText) {
    if (!ch) return;
    const t = getActiveTrack();
    const u = A.getCurrentUser();
    const chatMsgs = A.state.chats?.[ch.id] || (A.state.chats ? (A.state.chats[ch.id] = []) : []);
    const trackLabel = t ? `《${t.title}》${t.artist ? ' - ' + t.artist : ''}` : '一起听歌';
    chatMsgs.push({
      id: uid('m'),
      role: 'system',
      content: `${ch.name} 邀请你一起听 ${trackLabel}`,
      time: nowHM(),
      ts: Date.now()
    });
    A.saveState();
    if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
    openModal(`
      <div class="lt-stage">
        <div class="lt-stage-glow"></div>
        <div class="lt-duet-pair">
          <div class="lt-wave-ring"></div>
          <div class="lt-duet-av left">${A.avatarHtml(ch)}</div>
          <div class="lt-duet-av right">${A.avatarHtml(u || { name: '我' })}</div>
        </div>
        <div class="lt-title">${escapeHtml(ch.name)} 邀你一起听</div>
        ${reasonText ? `<div class="lt-sub">${escapeHtml(reasonText)}</div>` : ''}
        <div class="lt-song-bar">
          <div class="lt-song-cover">${t && t.cover ? `<img src="${escapeAttr(t.cover)}" style="width:100%;height:100%;object-fit:cover;" alt="">` : (ICONS.music || '♪')}</div>
          <div class="lt-song-meta">
            <div class="lt-song-name">${escapeHtml(t ? t.title : '同步听歌邀请')}</div>
            <div class="lt-song-artist">${escapeHtml(t ? (t.artist || '正在播放') : '随时同步播放进度')}</div>
          </div>
          <div class="lt-eq"><span></span><span></span><span></span></div>
        </div>
      </div>
      <div class="lt-act-row">
        <button type="button" class="lt-act-btn" id="inLtRejectBtn">暂不听</button>
        <button type="button" class="lt-act-btn primary" id="inLtAcceptBtn">一起听</button>
      </div>
    `, false, 'listen');
    $('#ovoModalClose')?.remove();
    const userName = u?.name || '你';
    $('#inLtRejectBtn').onclick = () => {
      closeModal();
      chatMsgs.push({ id: uid('m'), role: 'system', content: `${userName} 拒绝了一起听`, time: nowHM(), ts: Date.now() });
      A.saveState();
      if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
    };
    $('#inLtAcceptBtn').onclick = () => {
      closeModal();
      A.state.listenTogether = true;
      A.state.listenCharId = ch.id;
      if (A.state.mcp?.listenTogether) {
        A.state.mcp.listenTogether.enabled = true;
        A.state.mcp.listenTogether.songTitle = t ? t.title : '随心听歌';
        A.state.mcp.listenTogether.artist = t?.artist || '';
      }
      chatMsgs.push({ id: uid('m'), role: 'system', content: `${userName} 接受了一起听`, time: nowHM(), ts: Date.now() });
      A.saveState();
      syncHomeMusicCard();
      if (A.currentSubView === 'music') renderMusicSubView();
      if (A.currentSubView === 'messages' && typeof A.refreshMessagesSubView === 'function') A.refreshMessagesSubView();
      toast(`已和 ${ch.name} 开启一起听歌`);
    };
  }

  function syncMusicDomState() {
    const cur = getActiveTrack();
    const isLiked = isTrackLiked(cur?.id);
    const titleEl = $('.pxm-title');
    const artistEl = $('.pxm-artist');
    if (titleEl) titleEl.textContent = cur?.title || 'NO TRACK LOADED';
    if (artistEl) artistEl.textContent = cur?.artist || 'TAP + TO IMPORT AUDIO';
    const deckEl = $('.pxm-deck-unit');
    if (deckEl) deckEl.classList.toggle('is-playing', isAudioPlaying);
    const playBtn = $('#amPlayBtn');
    if (playBtn) {
      playBtn.innerHTML = isAudioPlaying
        ? '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" width="16" height="16" fill="currentColor"><rect x="3" y="2" width="4" height="12"/><rect x="9" y="2" width="4" height="12"/></svg>'
        : '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" width="16" height="16" fill="currentColor"><rect x="4" y="2" width="2" height="12"/><rect x="6" y="3" width="2" height="10"/><rect x="8" y="4" width="2" height="8"/><rect x="10" y="5" width="2" height="6"/><rect x="12" y="7" width="2" height="2"/></svg>';
    }
    const likeBtn = $('#spLikeBtn');
    if (likeBtn) likeBtn.classList.toggle('on', isLiked);
    $$('.pxm-q-row').forEach((row) => {
      const id = row.dataset.trackId;
      const isCur = !!(cur && id === cur.id);
      row.classList.toggle('is-cur', isCur);
      const idxEl = row.querySelector('.pxm-q-idx');
      if (idxEl) {
        idxEl.innerHTML = isCur && isAudioPlaying
          ? '<span class="pxm-eq-bars"><i></i><i></i><i></i></span>'
          : String(Number(row.dataset.trackIdx || 0) + 1).padStart(2, '0');
      }
    });
  }

  audioEl.addEventListener('timeupdate', () => {
    if (!audioEl.duration) return;
    const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    const pct = `${Math.min(100, (audioEl.currentTime / audioEl.duration) * 100)}%`;
    if ($('#trackElapsed')) $('#trackElapsed').textContent = fmt(audioEl.currentTime);
    if ($('#trackDuration')) $('#trackDuration').textContent = fmt(audioEl.duration);
    if ($('#trackFill')) $('#trackFill').style.width = pct;
    if ($('#amElapsed')) $('#amElapsed').textContent = fmt(audioEl.currentTime);
    if ($('#amDur')) $('#amDur').textContent = fmt(audioEl.duration);
    if ($('#amProgFill')) $('#amProgFill').style.width = pct;
  });
  audioEl.addEventListener('ended', () => {
    ensureMusicCollections();
    const list = A.state.customTracks;
    if (musicRepeat) return;
    if (list.length > 1) {
      const cur = getActiveTrack();
      const idx = musicShuffle
        ? Math.floor(Math.random() * list.length)
        : (Math.max(0, list.findIndex((t) => t.id === cur?.id)) + 1) % list.length;
      togglePlayTrack(list[idx]);
      if (A.currentSubView === 'music') renderMusicSubView();
      return;
    }
    isAudioPlaying = false;
    syncHomeMusicCard();
    if (A.currentSubView === 'music') syncMusicDomState();
  });

  function togglePlayTrack(tr = null) {
    if (tr) {
      A.state.currentTrack = tr;
      A.saveState();
      if (tr.url) {
        audioEl.src = tr.url;
        applyMusicEqFilter(musicEqPreset);
        audioEl.play().then(() => {
          isAudioPlaying = true;
          syncHomeMusicCard();
          if (A.currentSubView === 'music') syncMusicDomState();
        }).catch(() => toast('音频链接无法播放'));
      } else {
        isAudioPlaying = !isAudioPlaying;
        syncHomeMusicCard();
        if (A.currentSubView === 'music') syncMusicDomState();
      }
      return;
    }
    const cur = getActiveTrack();
    if (!cur) return;
    if (cur.url) {
      if (isAudioPlaying) {
        audioEl.pause();
        isAudioPlaying = false;
      } else {
        if (audioEl.src !== cur.url) audioEl.src = cur.url;
        applyMusicEqFilter(musicEqPreset);
        audioEl.play().then(() => {
          isAudioPlaying = true;
          syncHomeMusicCard();
          if (A.currentSubView === 'music') syncMusicDomState();
        }).catch(() => toast('播放失败'));
      }
    } else {
      isAudioPlaying = !isAudioPlaying;
    }
    syncHomeMusicCard();
    if (A.currentSubView === 'music') syncMusicDomState();
  }

  function renderMusicSubView() {
    ensureMusicCollections();
    const svTopbar = $('#svTopbar');
    const svFooter = $('#svFooter');
    const svBody = $('#svBody');
    if (svTopbar) svTopbar.style.display = 'none';
    if (svFooter) svFooter.innerHTML = '';
    svBody.classList.add('chat-mode');

    const tracks = A.state.customTracks;
    const playlists = A.state.playlists;
    const likedIds = A.state.likedTracks;
    const cur = getActiveTrack();
    const elapsedTxt = $('#trackElapsed')?.textContent || '0:00';
    const durTxt = $('#trackDuration')?.textContent || '0:00';
    const fillW = $('#trackFill')?.style.width || '0%';
    const isLiked = isTrackLiked(cur?.id);
    const curIdx = cur ? tracks.findIndex((t) => t.id === cur.id) : -1;
    const trNo = curIdx >= 0 ? String(curIdx + 1).padStart(2, '0') : '00';
    const nextTrack = tracks.length > 1 && curIdx >= 0 ? tracks[(curIdx + 1) % tracks.length] : null;
    const ltChar = A.getChar(A.state.listenCharId) || A.getActiveChar() || { name: 'TA' };
    const ltUser = A.getCurrentUser() || { name: '我' };
    const remainSleep = _mzSleepEndAt > Date.now() ? Math.max(1, Math.ceil((_mzSleepEndAt - Date.now()) / 60000)) : 0;

    const pxIco = {
      back: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="7" y="2" width="2" height="2"/><rect x="5" y="4" width="2" height="2"/><rect x="3" y="6" width="2" height="2"/><rect x="5" y="8" width="2" height="2"/><rect x="7" y="10" width="2" height="2"/></svg>',
      plus: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="6" y="2" width="2" height="10"/><rect x="2" y="6" width="10" height="2"/></svg>',
      headset: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="4" y="2" width="6" height="2"/><rect x="2" y="4" width="2" height="6"/><rect x="10" y="4" width="2" height="6"/><rect x="3" y="6" width="2" height="4"/><rect x="9" y="6" width="2" height="4"/></svg>',
      heart: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="2" y="3" width="3" height="2"/><rect x="9" y="3" width="3" height="2"/><rect x="1" y="4" width="5" height="3"/><rect x="8" y="4" width="5" height="3"/><rect x="5" y="5" width="4" height="3"/><rect x="2" y="7" width="10" height="2"/><rect x="4" y="9" width="6" height="2"/><rect x="6" y="11" width="2" height="1"/></svg>',
      play: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="4" y="2" width="2" height="12"/><rect x="6" y="3" width="2" height="10"/><rect x="8" y="4" width="2" height="8"/><rect x="10" y="5" width="2" height="6"/><rect x="12" y="7" width="2" height="2"/></svg>',
      pause: '<svg viewBox="0 0 16 16" shape-rendering="crispEdges"><rect x="3" y="2" width="4" height="12"/><rect x="9" y="2" width="4" height="12"/></svg>',
      prev: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="2" y="2" width="2" height="10"/><rect x="10" y="2" width="2" height="10"/><rect x="8" y="3" width="2" height="8"/><rect x="6" y="5" width="2" height="4"/></svg>',
      next: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="10" y="2" width="2" height="10"/><rect x="2" y="2" width="2" height="10"/><rect x="4" y="3" width="2" height="8"/><rect x="6" y="5" width="2" height="4"/></svg>',
      shuffle: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="1" y="3" width="4" height="2"/><rect x="5" y="5" width="2" height="2"/><rect x="7" y="7" width="2" height="2"/><rect x="9" y="9" width="4" height="2"/><rect x="9" y="3" width="4" height="2"/><rect x="7" y="5" width="2" height="2"/><rect x="5" y="7" width="2" height="2"/><rect x="1" y="9" width="4" height="2"/></svg>',
      repeat: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="3" y="2" width="8" height="2"/><rect x="9" y="4" width="2" height="2"/><rect x="3" y="10" width="8" height="2"/><rect x="3" y="8" width="2" height="2"/><rect x="1" y="4" width="2" height="4"/><rect x="11" y="6" width="2" height="4"/></svg>',
      list: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="2" y="3" width="2" height="2"/><rect x="5" y="3" width="7" height="2"/><rect x="2" y="6" width="2" height="2"/><rect x="5" y="6" width="7" height="2"/><rect x="2" y="9" width="2" height="2"/><rect x="5" y="9" width="7" height="2"/></svg>',
      note: '<svg viewBox="0 0 14 14" shape-rendering="crispEdges"><rect x="6" y="2" width="6" height="2"/><rect x="6" y="4" width="2" height="7"/><rect x="10" y="4" width="2" height="6"/><rect x="3" y="9" width="4" height="3"/><rect x="8" y="8" width="4" height="3"/></svg>'
    };

    const filteredTracks = tracks.filter((t) => {
      if (musicQueueFilter === 'liked') return likedIds.includes(t.id);
      if (musicQueueFilter === 'pl' && musicActivePlaylistId) {
        const pl = playlists.find((p) => p.id === musicActivePlaylistId);
        return !!(pl && Array.isArray(pl.trackIds) && pl.trackIds.includes(t.id));
      }
      return true;
    });

    const lyricLines = String(cur?.lyric || '').split(/\n+/).map((s) => s.trim()).filter(Boolean);

    svBody.innerHTML = `
      <div class="pxm-shell">
        <div class="pxm-topbar">
          <button type="button" class="pxm-sq-btn" id="spBackBtn" aria-label="返回">${pxIco.back}</button>
          <div class="pxm-nav-tabs" role="tablist">
            <button type="button" class="pxm-tab-btn ${musicViewTab === 'player' ? 'on' : ''}" data-mztab="player">PLAY</button>
            <button type="button" class="pxm-tab-btn ${musicViewTab === 'queue' ? 'on' : ''}" data-mztab="queue">TRACKS ${tracks.length}</button>
            <button type="button" class="pxm-tab-btn ${musicViewTab === 'lists' ? 'on' : ''}" data-mztab="lists">LISTS ${playlists.length}</button>
          </div>
          <div class="pxm-top-acts">
            <button type="button" class="pxm-sq-btn ${A.state.listenTogether ? 'on' : ''}" id="mzListenBtn" title="一起听" aria-label="一起听">${pxIco.headset}</button>
            <button type="button" class="pxm-sq-btn accent" id="musAddBtn" title="导入曲目" aria-label="导入曲目">${pxIco.plus}</button>
          </div>
        </div>

        <div class="pxm-lcd-strip">
          <span class="pxm-lcd-tag">${isAudioPlaying ? 'PLAYING' : 'STANDBY'}</span>
          <span class="pxm-lcd-mid">CH.${trNo} · EQ:${escapeHtml(musicEqPreset)} · ${musicShuffle ? 'SHUF' : 'SEQ'}${musicRepeat ? '+REP' : ''}</span>
          <span class="pxm-lcd-right">${remainSleep ? `SLP ${remainSleep}M` : '8-BIT DAC'}</span>
        </div>

        ${A.state.listenTogether ? `
          <div class="pxm-duet-bar" id="mzLtBanner">
            <span class="pxm-duet-av">${A.avatarHtml(ltUser)}</span>
            <span class="pxm-duet-txt">SYNC · 与 ${escapeHtml(ltChar.name)} 一起听</span>
            <span class="pxm-duet-eq"><i></i><i></i><i></i></span>
            <span class="pxm-duet-av">${A.avatarHtml(ltChar)}</span>
          </div>
        ` : ''}

        ${musicViewTab === 'player' ? `
          <div class="pxm-deck-unit ${isAudioPlaying ? 'is-playing' : ''}">
            <div class="pxm-deck-head">
              <span>SIDE-A · TAPE DECK</span>
              <div class="pxm-stage-switch">
                <button type="button" class="${musicStageTab === 'vinyl' ? 'on' : ''}" data-pxstage="vinyl">碟片</button>
                <button type="button" class="${musicStageTab === 'lyric' ? 'on' : ''}" data-pxstage="lyric">词笺</button>
              </div>
            </div>

            ${musicStageTab === 'vinyl' ? `
              <div class="pxm-deck-body" id="spStagePlay">
                <div class="pxm-disc-box" id="spCoverBtn">
                  <div class="pxm-disc-spin">
                    ${cur?.cover ? `<img src="${escapeAttr(cur.cover)}" alt="">` : ''}
                    <span class="pxm-disc-core"><i></i></span>
                  </div>
                </div>
                <div class="pxm-vu-col">
                  <div class="pxm-vu-label">OUTPUT · LVL</div>
                  <div class="pxm-vu-bars">
                    <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
                  </div>
                  <div class="pxm-deck-badges">
                    <span>TRACK ${trNo}</span>
                    <span>${cur?.url ? 'AUDIO' : 'NOTE'}</span>
                  </div>
                </div>
              </div>
            ` : `
              <div class="pxm-lyric-box">
                ${lyricLines.length ? lyricLines.map((ln) => `<p>${escapeHtml(ln)}</p>`).join('') : `<div class="pxm-lyric-empty">暂无歌词备注，点下方「词笺」可随手记下歌词或心情</div>`}
              </div>
            `}
          </div>

          <div class="pxm-meta-card">
            <div class="pxm-meta-main">
              <div class="pxm-title">${escapeHtml(cur?.title || 'NO TRACK LOADED')}</div>
              <div class="pxm-artist">${escapeHtml(cur?.artist || 'TAP + TO IMPORT AUDIO')}</div>
            </div>
            <button type="button" class="pxm-sq-btn pxm-like-btn ${isLiked ? 'on' : ''}" id="spLikeBtn" aria-label="喜欢">${pxIco.heart}</button>
          </div>

          <div class="pxm-prog-card">
            <div class="pxm-prog-track" id="spProgTrack">
              <div class="pxm-prog-fill" id="amProgFill" style="width:${fillW};"></div>
            </div>
            <div class="pxm-prog-times">
              <span id="amElapsed">${elapsedTxt}</span>
              <span>${cur ? `NO.${trNo}` : '--:--'}</span>
              <span id="amDur">${durTxt}</span>
            </div>
          </div>

          <div class="pxm-ctrl-pad">
            <button type="button" class="pxm-key ${musicShuffle ? 'on' : ''}" id="spShuffleBtn" title="随机播放">${pxIco.shuffle}</button>
            <button type="button" class="pxm-key" id="amPrevBtn" title="上一首">${pxIco.prev}</button>
            <button type="button" class="pxm-key is-play" id="amPlayBtn" title="播放/暂停">${isAudioPlaying ? pxIco.pause : pxIco.play}</button>
            <button type="button" class="pxm-key" id="amNextBtn" title="下一首">${pxIco.next}</button>
            <button type="button" class="pxm-key ${musicRepeat ? 'on' : ''}" id="spRepeatBtn" title="单曲循环">${pxIco.repeat}</button>
          </div>

          <div class="pxm-tool-grid">
            <button type="button" class="pxm-tool-btn" id="pxmEqBtn"><span>EQ</span><b>${escapeHtml(musicEqPreset)}</b></button>
            <button type="button" class="pxm-tool-btn" id="pxmSleepBtn"><span>定时</span><b>${remainSleep ? `${remainSleep}m` : '关'}</b></button>
            <button type="button" class="pxm-tool-btn" id="pxmLyricEditBtn"><span>词笺</span><b>${lyricLines.length ? `${lyricLines.length}行` : '编辑'}</b></button>
            <button type="button" class="pxm-tool-btn" id="pxmAddToPlBtn"><span>歌单</span><b>收入</b></button>
          </div>

          <button type="button" class="pxm-next-bar" id="mzGoQueueBtn">
            <span class="pxm-next-tag">NEXT</span>
            <span class="pxm-next-txt">${nextTrack ? `${escapeHtml(nextTrack.title)} · ${escapeHtml(nextTrack.artist || '未知')}` : (tracks.length ? `曲库共 ${tracks.length} 首曲目` : '打开曲库导入歌曲')}</span>
            <span class="pxm-next-ic">${pxIco.list}</span>
          </button>
        ` : musicViewTab === 'queue' ? `
          <div class="pxm-filter-bar">
            <button type="button" class="pxm-fchip ${musicQueueFilter === 'all' ? 'on' : ''}" data-mqf="all">全部 (${tracks.length})</button>
            <button type="button" class="pxm-fchip ${musicQueueFilter === 'liked' ? 'on' : ''}" data-mqf="liked">红心 (${likedIds.length})</button>
            ${playlists.map((pl) => `<button type="button" class="pxm-fchip ${musicQueueFilter === 'pl' && musicActivePlaylistId === pl.id ? 'on' : ''}" data-mqf="pl" data-mpl="${escapeAttr(pl.id)}">${escapeHtml(pl.name)} (${(pl.trackIds || []).length})</button>`).join('')}
          </div>
          <div class="pxm-queue-box">
            <div class="pxm-queue-hd">
              <span>TRACK LIST · ${filteredTracks.length}</span>
              <button type="button" class="pxm-inline-act" id="mzQueueAddBtn">+ 导入新曲</button>
            </div>
            <div class="pxm-queue-list">
              ${filteredTracks.length ? filteredTracks.map((t, idx) => {
                const isCur = cur && t.id === cur.id;
                const tLiked = likedIds.includes(t.id);
                return `
                  <div class="pxm-q-row ${isCur ? 'is-cur' : ''}" data-track-id="${escapeAttr(t.id)}" data-track-idx="${idx}">
                    <div class="pxm-q-idx">${isCur && isAudioPlaying ? '<span class="pxm-eq-bars"><i></i><i></i><i></i></span>' : String(idx + 1).padStart(2, '0')}</div>
                    <div class="pxm-q-thumb">
                      ${t.cover ? `<img src="${escapeAttr(t.cover)}" alt="">` : pxIco.note}
                    </div>
                    <div class="pxm-q-main" data-mplay="${escapeAttr(t.id)}">
                      <strong>${escapeHtml(t.title)}</strong>
                      <span>${escapeHtml(t.artist || '未知歌手')}</span>
                    </div>
                    <button type="button" class="pxm-q-like ${tLiked ? 'on' : ''}" data-mlike="${escapeAttr(t.id)}" aria-label="喜欢">${pxIco.heart}</button>
                    <button type="button" class="pxm-q-del" data-mdeltrack="${escapeAttr(t.id)}" aria-label="删除">${ICONS.trash}</button>
                  </div>
                `;
              }).join('') : `
                <div class="pxm-empty">
                  <div class="pxm-empty-ic">${pxIco.note}</div>
                  <strong>曲库暂无曲目</strong>
                  <span>点击右上角「+」导入本地音频或链接</span>
                </div>
              `}
            </div>
          </div>
        ` : `
          <div class="pxm-queue-box">
            <div class="pxm-queue-hd">
              <span>PLAYLISTS · ${playlists.length}</span>
              <button type="button" class="pxm-inline-act" id="pxmNewPlBtn">+ 新建歌单</button>
            </div>
            <div class="pxm-queue-list">
              ${playlists.length ? playlists.map((pl) => `
                <div class="pxm-pl-row" data-openpl="${escapeAttr(pl.id)}">
                  <div class="pxm-q-thumb">${pxIco.list}</div>
                  <div class="pxm-q-main">
                    <strong>${escapeHtml(pl.name)}</strong>
                    <span>${(pl.trackIds || []).length} 首曲目 · ${escapeHtml(pl.note || '像素歌单')}</span>
                  </div>
                  <button type="button" class="pxm-q-del" data-delpl="${escapeAttr(pl.id)}" aria-label="删除">${ICONS.trash}</button>
                </div>
              `).join('') : `
                <div class="pxm-empty">
                  <div class="pxm-empty-ic">${pxIco.list}</div>
                  <strong>还没有自定义歌单</strong>
                  <span>点右上角「+ 新建歌单」，把喜欢的歌收进同一个盒子里</span>
                </div>
              `}
            </div>
          </div>
        `}
      </div>
    `;

    $$('[data-mztab]', svBody).forEach((b) => {
      b.onclick = () => {
        musicViewTab = b.dataset.mztab || 'player';
        renderMusicSubView();
      };
    });
    $$('[data-pxstage]', svBody).forEach((b) => {
      b.onclick = () => {
        musicStageTab = b.dataset.pxstage || 'vinyl';
        renderMusicSubView();
      };
    });
    $$('[data-mqf]', svBody).forEach((b) => {
      b.onclick = () => {
        musicQueueFilter = b.dataset.mqf || 'all';
        musicActivePlaylistId = b.dataset.mpl || '';
        renderMusicSubView();
      };
    });

    if ($('#mzGoQueueBtn')) $('#mzGoQueueBtn').onclick = () => { musicViewTab = 'queue'; renderMusicSubView(); };
    if ($('#mzQueueAddBtn')) $('#mzQueueAddBtn').onclick = () => $('#musAddBtn')?.click();
    if ($('#spBackBtn')) $('#spBackBtn').onclick = () => A.closeSubView();
    if (typeof A.syncTopBackVisibility === 'function') A.syncTopBackVisibility();
    if ($('#mzListenBtn')) $('#mzListenBtn').onclick = () => toggleListenTogetherWithModal();
    if ($('#mzLtBanner')) $('#mzLtBanner').onclick = () => toggleListenTogetherWithModal();
    if ($('#spStagePlay')) $('#spStagePlay').onclick = () => { if (cur) { togglePlayTrack(); renderMusicSubView(); } };
    if ($('#spLikeBtn')) {
      $('#spLikeBtn').onclick = () => {
        if (!cur) return toast('请先选一首曲目');
        const idx = likedIds.indexOf(cur.id);
        if (idx >= 0) likedIds.splice(idx, 1);
        else likedIds.unshift(cur.id);
        A.saveState();
        renderMusicSubView();
      };
    }
    if ($('#spShuffleBtn')) $('#spShuffleBtn').onclick = () => { musicShuffle = !musicShuffle; renderMusicSubView(); };
    if ($('#spRepeatBtn')) {
      $('#spRepeatBtn').onclick = () => {
        musicRepeat = !musicRepeat;
        audioEl.loop = musicRepeat;
        renderMusicSubView();
      };
    }
    if ($('#spProgTrack')) {
      $('#spProgTrack').onclick = (e) => {
        if (!audioEl.duration) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        audioEl.currentTime = ratio * audioEl.duration;
      };
    }
    if ($('#amPlayBtn')) $('#amPlayBtn').onclick = () => { togglePlayTrack(); renderMusicSubView(); };
    if ($('#amPrevBtn')) {
      $('#amPrevBtn').onclick = () => {
        if (!tracks.length) return toast('暂无曲目');
        const idx = Math.max(0, tracks.findIndex((t) => t.id === cur?.id));
        togglePlayTrack(tracks[(idx - 1 + tracks.length) % tracks.length]);
        renderMusicSubView();
      };
    }
    if ($('#amNextBtn')) {
      $('#amNextBtn').onclick = () => {
        if (!tracks.length) return toast('暂无曲目');
        const idx = musicShuffle && tracks.length > 1
          ? Math.floor(Math.random() * tracks.length)
          : (Math.max(0, tracks.findIndex((t) => t.id === cur?.id)) + 1) % tracks.length;
        togglePlayTrack(tracks[idx]);
        renderMusicSubView();
      };
    }

    if ($('#pxmEqBtn')) {
      $('#pxmEqBtn').onclick = () => {
        const presets = ['FLAT', 'BASS+', 'VOCAL', 'LO-FI', '8-BIT'];
        musicEqPreset = presets[(presets.indexOf(musicEqPreset) + 1) % presets.length];
        applyMusicEqFilter(musicEqPreset);
        toast(`音效模式：${musicEqPreset}`);
        renderMusicSubView();
      };
    }
    if ($('#pxmSleepBtn')) {
      $('#pxmSleepBtn').onclick = () => {
        const opts = [0, 15, 30, 60];
        musicSleepMins = opts[(opts.indexOf(musicSleepMins) + 1) % opts.length];
        clearTimeout(musicSleepTimer);
        if (musicSleepMins > 0) {
          _mzSleepEndAt = Date.now() + musicSleepMins * 60000;
          musicSleepTimer = setTimeout(() => {
            _mzSleepEndAt = 0;
            musicSleepMins = 0;
            if (isAudioPlaying) {
              audioEl.pause();
              isAudioPlaying = false;
              syncHomeMusicCard();
              if (A.currentSubView === 'music') syncMusicDomState();
            }
            toast('睡眠定时已到，音乐已暂停');
          }, musicSleepMins * 60000);
          toast(`已设置 ${musicSleepMins} 分钟后定时暂停`);
        } else {
          _mzSleepEndAt = 0;
          toast('已关闭定时暂停');
        }
        renderMusicSubView();
      };
    }
    if ($('#pxmLyricEditBtn')) {
      $('#pxmLyricEditBtn').onclick = () => {
        if (!cur) return toast('请先选择或导入一首曲目');
        openModal(`
          <h3>编辑词笺 · ${escapeHtml(cur.title)}</h3>
          <div class="field"><label>歌词 / 听歌随记（每行一句）</label><textarea id="pxmLyricInp" rows="5" placeholder="粘贴歌词或写下一句听歌时的心情…">${escapeHtml(cur.lyric || '')}</textarea></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="pxmLyricSave">保存词笺</button></div>
        `);
        $('#pxmLyricSave').onclick = () => {
          cur.lyric = $('#pxmLyricInp').value.trim();
          A.saveState();
          syncHomeMusicCard();
          closeModal();
          musicStageTab = 'lyric';
          renderMusicSubView();
        };
      };
    }
    if ($('#pxmAddToPlBtn')) {
      $('#pxmAddToPlBtn').onclick = () => {
        if (!cur) return toast('请先选择或导入一首曲目');
        openModal(`
          <h3>收入歌单 · ${escapeHtml(cur.title)}</h3>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:220px;overflow-y:auto;">
            ${playlists.length ? playlists.map((pl) => {
              const has = Array.isArray(pl.trackIds) && pl.trackIds.includes(cur.id);
              return `
                <button type="button" class="picker-item ${has ? 'selected' : ''}" data-pickpl="${escapeAttr(pl.id)}" style="width:100%;text-align:left;margin:0;">
                  <div class="picker-main">
                    <div class="picker-name">${escapeHtml(pl.name)}</div>
                    <div class="picker-role">${(pl.trackIds || []).length} 首曲目</div>
                  </div>
                  <span class="mini-btn ${has ? 'accent' : ''}">${has ? '已收入' : '+ 收入'}</span>
                </button>
              `;
            }).join('') : '<div class="empty" style="padding:14px;">还没有歌单，请先点下方新建</div>'}
          </div>
          <div class="btn-row" style="justify-content:flex-end;margin-top:10px;">
            <button type="button" class="btn accent" id="pxmQuickNewPlBtn">+ 新建歌单并收入</button>
          </div>
        `);
        $$('[data-pickpl]', $('#ovoModalBody')).forEach((b) => {
          b.onclick = () => {
            const pl = playlists.find((p) => p.id === b.dataset.pickpl);
            if (!pl) return;
            if (!Array.isArray(pl.trackIds)) pl.trackIds = [];
            const idx = pl.trackIds.indexOf(cur.id);
            if (idx >= 0) pl.trackIds.splice(idx, 1);
            else pl.trackIds.unshift(cur.id);
            A.saveState();
            closeModal();
            renderMusicSubView();
            toast(idx >= 0 ? `已从「${pl.name}」移除` : `已收入「${pl.name}」`);
          };
        });
        $('#pxmQuickNewPlBtn').onclick = () => {
          openModal(`
            <h3>新建歌单</h3>
            <div class="field"><label>歌单名称</label><input id="pxmPlNameInp" placeholder="如：深夜循环 / 通勤电台"></div>
            <div class="field"><label>备注</label><input id="pxmPlNoteInp" placeholder="可选"></div>
            <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="pxmPlSaveBtn">创建</button></div>
          `);
          $('#pxmPlSaveBtn').onclick = () => {
            const name = $('#pxmPlNameInp').value.trim();
            if (!name) return toast('请填写歌单名称');
            playlists.unshift({ id: uid('pl'), name, note: $('#pxmPlNoteInp').value.trim(), trackIds: cur ? [cur.id] : [] });
            A.saveState();
            closeModal();
            renderMusicSubView();
            toast(`已创建歌单「${name}」`);
          };
        };
      };
    }

    if ($('#pxmNewPlBtn')) {
      $('#pxmNewPlBtn').onclick = () => {
        openModal(`
          <h3>新建歌单</h3>
          <div class="field"><label>歌单名称</label><input id="pxmPlNameInp" placeholder="如：深夜循环 / 通勤电台"></div>
          <div class="field"><label>备注</label><input id="pxmPlNoteInp" placeholder="可选"></div>
          <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="pxmPlSaveBtn">创建</button></div>
        `);
        $('#pxmPlSaveBtn').onclick = () => {
          const name = $('#pxmPlNameInp').value.trim();
          if (!name) return toast('请填写歌单名称');
          playlists.unshift({ id: uid('pl'), name, note: $('#pxmPlNoteInp').value.trim(), trackIds: [] });
          A.saveState();
          closeModal();
          renderMusicSubView();
          toast(`已创建歌单「${name}」`);
        };
      };
    }

    $$('[data-openpl]', svBody).forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('[data-delpl]')) return;
        musicQueueFilter = 'pl';
        musicActivePlaylistId = el.dataset.openpl;
        musicViewTab = 'queue';
        renderMusicSubView();
      };
    });
    $$('[data-delpl]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        A.state.playlists = playlists.filter((p) => p.id !== b.dataset.delpl);
        if (musicActivePlaylistId === b.dataset.delpl) {
          musicActivePlaylistId = '';
          musicQueueFilter = 'all';
        }
        A.saveState();
        renderMusicSubView();
      };
    });
    $$('[data-mlike]', svBody).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const tid = b.dataset.mlike;
        const idx = likedIds.indexOf(tid);
        if (idx >= 0) likedIds.splice(idx, 1);
        else likedIds.unshift(tid);
        A.saveState();
        renderMusicSubView();
      };
    });

    $('#musAddBtn').onclick = () => {
      openModal(`
        <h3>添加自定义曲目</h3>
        <div class="field"><label>歌曲名</label><input id="musTitleInp" placeholder="歌名"></div>
        <div class="field"><label>歌手</label><input id="musArtistInp" placeholder="歌手"></div>
        <div class="field"><label>音频 URL（mp3 / m4a 等）</label><input id="musUrlInp" placeholder="https://..."></div>
        <div class="field">
          <label>封面图片 URL（可选）</label>
          <div style="display:flex;align-items:center;gap:8px;">
            <input id="musCoverInp" placeholder="https://..." style="flex:1;min-width:0;">
            <button type="button" class="bare-icon-act" id="musCoverPickBtn" title="上传封面图片" aria-label="上传封面图片" style="padding:4px;">
              <svg viewBox="0 0 24 24" width="18" height="18"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 15l-5-5-11 11"/></svg>
            </button>
          </div>
          <input type="file" id="musCoverFileInp" accept="image/*" hidden>
        </div>
        <div class="field"><label>或选择本地音频文件</label><input type="file" id="musFileInp" accept="audio/*"></div>
        <div class="btn-row" style="justify-content:flex-end;"><button type="button" class="btn accent" id="musSaveBtn">添加并播放</button></div>
        `);
        let localAudioUrl = '';
        $('#musCoverPickBtn').onclick = () => $('#musCoverFileInp').click();
        $('#musCoverFileInp').onchange = async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const dataUrl = await A.readAndCompressImage(f, 480, 0.84);
          if (dataUrl) {
            $('#musCoverInp').value = dataUrl;
            toast('已载入封面图片');
          }
        };
        $('#musFileInp').onchange = (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        localAudioUrl = URL.createObjectURL(f);
        if (!$('#musTitleInp').value.trim()) $('#musTitleInp').value = f.name.replace(/\.[^.]+$/, '');
        };
        $('#musSaveBtn').onclick = () => {
        const title = $('#musTitleInp').value.trim();
        if (!title) return toast('请填写歌曲名');
        const tr = {
          id: uid('trk'),
          title,
          artist: $('#musArtistInp').value.trim() || '自定义音乐',
          cover: $('#musCoverInp').value.trim(),
          url: localAudioUrl || $('#musUrlInp').value.trim()
        };
        A.state.customTracks.unshift(tr);
        A.saveState();
        closeModal();
        togglePlayTrack(tr);
        renderMusicSubView();
      };
    };

    $$('[data-mplay]', $('#svBody')).forEach((el) => {
      el.onclick = () => {
        const t = tracks.find((x) => x.id === el.dataset.mplay);
        if (t) {
          togglePlayTrack(t);
          musicViewTab = 'player';
          renderMusicSubView();
        }
      };
    });
    $$('[data-mdeltrack]', $('#svBody')).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        A.state.customTracks = tracks.filter((x) => x.id !== b.dataset.mdeltrack);
        A.saveState();
        syncHomeMusicCard();
        renderMusicSubView();
      };
    });
  }

  function renderAlbumSubView() {
    $('#svTitleMain').textContent = '拍立得相册';
    $('#svTitleSub').textContent = 'POLAROID · ALBUM';
    $('#svRightActions').innerHTML = '';
    const list = Array.isArray(A.state.polaroids) ? A.state.polaroids : [];
    const curCoverIdx = Math.min(Number(A.state.polaroidIndex || 0), Math.max(0, list.length - 1));

    const pxAlb = {
      cam: '<svg class="alb-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="1"/><rect x="1" y="2" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="4" y="4" width="4" height="4" fill="none" stroke="currentColor" stroke-width="1"/><rect x="5" y="5" width="2" height="2"/><rect x="9" y="3" width="1" height="1"/></svg>',
      spark: '<svg class="alb-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="1" width="2" height="2"/><rect x="5" y="9" width="2" height="2"/><rect x="1" y="5" width="2" height="2"/><rect x="9" y="5" width="2" height="2"/><rect x="4" y="4" width="4" height="4"/></svg>',
      film: '<svg class="alb-px-ic" viewBox="0 0 12 12" fill="currentColor"><rect x="1" y="2" width="10" height="8" fill="none" stroke="currentColor" stroke-width="1"/><rect x="2" y="3" width="1" height="1"/><rect x="2" y="5" width="1" height="1"/><rect x="2" y="7" width="1" height="1"/><rect x="9" y="3" width="1" height="1"/><rect x="9" y="5" width="1" height="1"/><rect x="9" y="7" width="1" height="1"/><rect x="4" y="4" width="4" height="4"/></svg>',
      pin: '<svg class="alb-px-ic sm" viewBox="0 0 12 12" fill="currentColor"><rect x="3" y="1" width="6" height="2"/><rect x="4" y="3" width="4" height="3"/><rect x="2" y="6" width="8" height="1"/><rect x="5" y="7" width="2" height="4"/></svg>',
      trash: '<svg class="alb-px-ic sm" viewBox="0 0 12 12" fill="currentColor"><rect x="4" y="1" width="4" height="1"/><rect x="2" y="2" width="8" height="1"/><rect x="3" y="3" width="1" height="8"/><rect x="8" y="3" width="1" height="8"/><rect x="4" y="10" width="4" height="1"/><rect x="5" y="5" width="1" height="4"/><rect x="7" y="5" width="1" height="4"/></svg>',
      plus: '<svg class="alb-px-ic sm" viewBox="0 0 12 12" fill="currentColor"><rect x="5" y="2" width="2" height="8"/><rect x="2" y="5" width="8" height="2"/></svg>'
    };

    const getSrc = (p) => p?.url || p?.image || '';

    $('#svBody').innerHTML = `
      <div class="alb-shell">
        <div class="alb-mat-head">
          <div class="alb-mat-top">
            <div class="alb-mat-brand">
              <span class="alb-cam-badge">${pxAlb.cam}</span>
              <div>
                <div class="alb-mat-title">INSTANT ARCHIVE</div>
                <div class="alb-mat-sub">记录光影与瞬间 · ${String(list.length).padStart(2, '0')} FRAMES</div>
              </div>
            </div>
            <button type="button" class="alb-add-btn" id="albAddBtn">${pxAlb.plus}<span>存照片</span></button>
          </div>
          <div class="alb-mat-rule"></div>
          <div class="alb-mat-meta">
            <span>${pxAlb.film}<span>INSTANT 600 · ARCHIVAL MAT</span></span>
            <span>${pxAlb.spark}<span>${list.length ? `COVER #${String(curCoverIdx + 1).padStart(2, '0')}` : 'READY'}</span></span>
          </div>
        </div>

        <input type="file" id="albFileInp" accept="image/*" multiple hidden>

        <div class="alb-desk-mat">
          ${list.length ? `
            <div class="alb-grid">
              ${list.map((p, idx) => {
                const src = getSrc(p);
                const isCover = idx === curCoverIdx;
                return `
                  <article class="alb-pol-card ${idx % 2 === 0 ? 'tilt-l' : 'tilt-r'} ${isCover ? 'is-cover' : ''}" data-albopen="${idx}">
                    <span class="alb-tape" aria-hidden="true"></span>
                    <div class="alb-pol-frame">
                      ${src ? `<img src="${escapeAttr(src)}" alt="">` : '<div class="alb-pol-blank"></div>'}
                      ${isCover ? `<span class="alb-cover-mark" title="首页展示中">${pxAlb.pin}</span>` : ''}
                    </div>
                    <div class="alb-pol-foot">
                      <div class="alb-pol-cap">${escapeHtml(p.caption || '瞬间')}</div>
                      <div class="alb-pol-meta">
                        <span>#${String(idx + 1).padStart(2, '0')}</span>
                        <button type="button" class="alb-pol-del" data-albdel="${idx}" title="删除" aria-label="删除">${pxAlb.trash}</button>
                      </div>
                    </div>
                  </article>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="alb-empty-stage">
              <div class="alb-empty-polaroid">
                <div class="alb-empty-window">
                  <span class="alb-empty-px">${pxAlb.cam}</span>
                  <small>EMPTY FRAME</small>
                </div>
                <div class="alb-empty-cap-lines">
                  <i></i><i></i>
                </div>
              </div>
              <div class="alb-empty-hint">
                <strong>还没有存入拍立得照片</strong>
                <span>把喜欢的瞬间放进相纸框里保存起来</span>
              </div>
              <button type="button" class="alb-empty-cta" id="albEmptyAddBtn">${pxAlb.plus}<span>存入第一张照片</span></button>
            </div>
          `}
        </div>
      </div>
    `;

    $('#albAddBtn').onclick = () => { $('#albFileInp').value = ''; $('#albFileInp').click(); };
    if ($('#albEmptyAddBtn')) $('#albEmptyAddBtn').onclick = () => $('#albAddBtn').click();

    $('#albFileInp').onchange = async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      if (!Array.isArray(A.state.polaroids)) A.state.polaroids = [];
      let added = 0;
      for (const f of files.reverse()) {
        const url = await A.readAndCompressImage(f, 720, 0.85);
        if (url) {
          A.state.polaroids.unshift({ id: uid('pol'), url, caption: monthDay() });
          added++;
        }
      }
      if (!added) return toast('图片读取失败');
      A.state.polaroidIndex = 0;
      A.saveState();
      A.syncAllUI();
      renderAlbumSubView();
      toast(`已存入 ${added} 张拍立得`);
    };

    $$('[data-albdel]', $('#svBody')).forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(b.dataset.albdel);
        A.state.polaroids.splice(idx, 1);
        A.state.polaroidIndex = 0;
        A.saveState();
        A.syncAllUI();
        renderAlbumSubView();
      };
    });

    $$('[data-albopen]', $('#svBody')).forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest('[data-albdel]')) return;
        const idx = Number(card.dataset.albopen);
        const item = list[idx];
        if (!item) return;
        const src = getSrc(item);
        const isCover = idx === curCoverIdx;
        openModal(`
          <div class="alb-modal-pol">
            <div class="alb-modal-img">${src ? `<img src="${escapeAttr(src)}" alt="">` : ''}</div>
            <div class="field" style="margin:10px 0 6px;">
              <label>手写注记</label>
              <input id="albCapInp" maxlength="24" value="${escapeAttr(item.caption || '')}" placeholder="写一句给这张照片的话…">
            </div>
            <div class="btn-row" style="justify-content:space-between;margin-top:10px;">
              <button type="button" class="btn ${isCover ? 'accent' : ''}" id="albSetCoverBtn">${isCover ? '首页展示中' : '设为首页封面'}</button>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn danger" id="albModalDelBtn">删除</button>
                <button type="button" class="btn accent" id="albCapSaveBtn">保存</button>
              </div>
            </div>
          </div>
        `);
        $('#albCapSaveBtn').onclick = () => {
          item.caption = $('#albCapInp').value.trim() || monthDay();
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderAlbumSubView();
          toast('注记已更新');
        };
        $('#albSetCoverBtn').onclick = () => {
          A.state.polaroidIndex = idx;
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderAlbumSubView();
          toast('已设为首页拍立得封面');
        };
        $('#albModalDelBtn').onclick = () => {
          A.state.polaroids.splice(idx, 1);
          A.state.polaroidIndex = 0;
          A.saveState();
          A.syncAllUI();
          closeModal();
          renderAlbumSubView();
        };
      };
    });
  }

  A.registerSubView('map', renderMapSubView);
  A.registerSubView('wallet', renderWalletSubView);
  A.registerSubView('schedule', renderScheduleSubView);
  A.registerSubView('diary', renderDiarySubView);
  A.registerSubView('memory_studio', renderMemoryStudioSubView);
  A.registerSubView('shop', renderShopSubView);
  A.registerSubView('fanfic', renderFanficSubView);
  A.registerSubView('music', renderMusicSubView);
  A.registerSubView('album', renderAlbumSubView);

  A.togglePlayTrack = togglePlayTrack;
  A.syncHomeMusicCard = syncHomeMusicCard;
  A.toggleListenTogetherWithModal = toggleListenTogetherWithModal;
  A.openIncomingListenModal = openIncomingListenModal;
  A.getCityWeatherSnapshot = getCityWeatherSnapshot;
})();
