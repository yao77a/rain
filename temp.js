let holdTimer = null;
const LONG_PRESS_DURATION = 500; // 长按时间，单位：毫秒

function startHold(e, inp) {
  holdTimer = setTimeout(() => {
    // 触发长按后的操作
    inp.value = A.state.coupleSince || dateISO();
    if (typeof inp.showPicker === 'function') {
      try { inp.showPicker(); } catch (_) { inp.focus(); inp.click(); }
    } else {
      inp.focus();
      inp.click();
    }
    holdTimer = null;
  }, LONG_PRESS_DURATION);
}

function cancelHold() {
  if (holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = null;
  }
}

// 修改原有的点击绑定
// 原有代码在 app.js:1105
// $('#hcCoupleCard').onclick = (e) => { ... }
// 需要将其改为监听 mousedown/touchstart 和 mouseup/touchend/mouseleave 来模拟长按
