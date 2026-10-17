/* ═══════════════════════════════════════════════════════════════════════════
   MacroMate — Renderer (UI & Interaction Logic)
   ═══════════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ─── Audio Feedback System (Native Web Audio API) ──────────────────────────

  const audio = {
    ctx: null,
    enabled: true,

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
    },

    playTone(freq, type = 'sine', duration = 0.1, delay = 0) {
      if (!this.enabled) return;
      try {
        this.init();
        if (!this.ctx) return;
        if (this.ctx.state === 'suspended') {
          this.ctx.resume();
        }
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const startTime = this.ctx.currentTime + delay;
        const endTime = startTime + duration;

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.14, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, endTime);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(startTime);
        osc.stop(endTime);
      } catch (e) {
        // Audio error silently ignored
      }
    },

    beepCountdown(step) {
      this.playTone(step === 1 ? 660 : 440, 'triangle', 0.12);
    },

    beepRecordStart() {
      this.playTone(587.33, 'sine', 0.08); // D5
      this.playTone(880, 'sine', 0.14, 0.08); // A5
    },

    beepRecordStop() {
      this.playTone(880, 'sine', 0.08); // A5
      this.playTone(587.33, 'sine', 0.12, 0.08); // D5
    },

    beepPlayStart() {
      this.playTone(523.25, 'triangle', 0.07); // C5
      this.playTone(659.25, 'triangle', 0.07, 0.07); // E5
      this.playTone(783.99, 'triangle', 0.14, 0.14); // G5
    },

    beepPlayFinish() {
      this.playTone(659.25, 'sine', 0.09); // E5
      this.playTone(880, 'sine', 0.18, 0.09); // A5
    },

    beepStop() {
      this.playTone(349.23, 'sawtooth', 0.12); // F4
    },
  };

  // ─── State ──────────────────────────────────────────────────────────────────

  const state = {
    mode: 'idle', // idle | recording | playing
    eventCount: 0,
    elapsedMs: 0,
    timerInterval: null,
    settingsOpen: false,
    recentOpen: false,
    helpOpen: false,
    countdownActive: false,
    countdownTimer: null,
    countdownRemaining: 3,
    playbackSpeed: 1.0,
    loopCount: 1,
    countdownEnabled: true,
    soundEnabled: true,
    hotkeyScheme: 'all', // all | chords | function
    hasEvents: false,
    currentLoop: 0,
    totalLoops: 0,
    macroName: null,
    alwaysOnTop: true,
  };

  // ─── DOM References ─────────────────────────────────────────────────────────

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    btnRecord: $('#btn-record'),
    btnPlay: $('#btn-play'),
    btnStop: $('#btn-stop'),
    btnClear: $('#btn-clear'),
    btnSave: $('#btn-save'),
    btnLoad: $('#btn-load'),
    btnRecent: $('#btn-recent'),
    btnCloseRecent: $('#btn-close-recent'),
    recentShelf: $('#recent-shelf'),
    recentList: $('#recent-list'),
    btnSettings: $('#btn-settings'),
    btnHelp: $('#btn-help'),
    btnCloseHelp: $('#btn-close-help'),
    btnDismissHelp: $('#btn-dismiss-help'),
    helpBackdrop: $('#help-backdrop'),
    helpModal: $('#help-modal'),
    btnPin: $('#btn-pin'),
    btnMinimize: $('#btn-minimize'),
    btnClose: $('#btn-close'),
    statusDot: $('#status-dot'),
    statusText: $('#status-text'),
    eventCount: $('#event-count'),
    elapsedTime: $('#elapsed-time'),
    loopInfo: $('#loop-info'),
    macroBadge: $('#macro-badge'),
    progressBar: $('#progress-bar'),
    progressFill: $('#progress-fill'),
    settingsPanel: $('#settings-panel'),
    speedControl: $('#speed-control'),
    loopControl: $('#loop-control'),
    customLoopInput: $('#custom-loop-input'),
    toggleCountdown: $('#toggle-countdown'),
    toggleSound: $('#toggle-sound'),
    hotkeySelect: $('#hotkey-select'),
    shortcutRec: $('#shortcut-rec'),
    shortcutPlay: $('#shortcut-play'),
    shortcutStop: $('#shortcut-stop'),
    countdownOverlay: $('#countdown-overlay'),
    countdownNumber: $('#countdown-number'),
    btnSkipCountdown: $('#btn-skip-countdown'),
    btnCancelCountdown: $('#btn-cancel-countdown'),
    permissionBanner: $('#permission-banner'),
    btnOpenSettings: $('#btn-open-settings'),
    btnCheckPermission: $('#btn-check-permission'),
    errorToast: $('#error-toast'),
  };

  // ─── Dynamic Window Resizing ────────────────────────────────────────────────

  function adjustWindowHeight() {
    let baseHeight = 230;
    if (dom.permissionBanner.classList.contains('visible')) {
      baseHeight += 60;
    }
    if (state.settingsOpen) {
      baseHeight += 160;
    }
    if (state.recentOpen) {
      baseHeight += 150;
    }
    if (state.helpOpen) {
      baseHeight = Math.max(baseHeight, 490);
    }
    window.macroAPI.setWindowSize(580, baseHeight);
  }

  // ─── Timer ──────────────────────────────────────────────────────────────────

  function startTimer() {
    state.elapsedMs = 0;
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      state.elapsedMs += 100;
      updateTimerDisplay();
    }, 100);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
  }

  function updateTimerDisplay() {
    const totalSeconds = Math.floor(state.elapsedMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    dom.elapsedTime.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  // ─── Hotkey Badges ──────────────────────────────────────────────────────────

  function updateHotkeyBadges() {
    const scheme = state.hotkeyScheme;
    if (scheme === 'function') {
      dom.shortcutRec.textContent = 'F8';
      dom.shortcutPlay.textContent = 'F12';
      dom.shortcutStop.textContent = 'F7';
    } else if (scheme === 'chords') {
      dom.shortcutRec.textContent = '⌘⇧R';
      dom.shortcutPlay.textContent = '⌘⇧P';
      dom.shortcutStop.textContent = 'Esc';
    } else {
      // all
      dom.shortcutRec.textContent = '⌘⇧R / F8';
      dom.shortcutPlay.textContent = '⌘⇧P / F12';
      dom.shortcutStop.textContent = 'Esc';
    }
  }

  // ─── State Transitions & UI Updates ─────────────────────────────────────────

  function setMode(mode) {
    state.mode = mode;
    updateUI();
  }

  function updateUI() {
    const { mode, hasEvents } = state;

    // Button states
    dom.btnRecord.disabled = mode === 'playing';
    dom.btnPlay.disabled = mode === 'recording' || !hasEvents;
    dom.btnStop.disabled = mode === 'idle';
    dom.btnClear.disabled = mode !== 'idle' || !hasEvents;
    dom.btnSave.disabled = !hasEvents || mode !== 'idle';
    dom.btnLoad.disabled = mode !== 'idle';
    dom.btnRecent.disabled = mode !== 'idle';

    // Active states
    dom.btnRecord.classList.toggle('active', mode === 'recording');
    dom.btnPlay.classList.toggle('active', mode === 'playing');

    // Record button label
    dom.btnRecord.querySelector('.btn-label').textContent =
      mode === 'recording' ? 'Stop' : 'Record';

    // Status dot
    dom.statusDot.className = 'status-dot';
    if (mode === 'recording') {
      dom.statusDot.classList.add('recording');
    } else if (mode === 'playing') {
      dom.statusDot.classList.add('playing');
    } else if (hasEvents) {
      dom.statusDot.classList.add('ready');
    }

    // Status text
    if (mode === 'recording') {
      dom.statusText.textContent = '● Recording... Press Stop or Esc to finish';
    } else if (mode === 'playing') {
      const loopStr = state.totalLoops >= 999 ? '∞ (Esc to stop)' : `${state.currentLoop}/${state.totalLoops}`;
      dom.statusText.textContent = `▶ Replaying macro (Loop ${loopStr})...`;
    } else if (hasEvents) {
      const name = state.macroName ? `"${state.macroName}"` : 'Macro';
      dom.statusText.textContent = `Ready — ${name} loaded (${state.eventCount} events). Press Play!`;
    } else {
      dom.statusText.textContent = 'Ready — Press Record (⌘⇧R / F8) to start';
    }

    // Macro badge in title bar
    if (state.macroName) {
      dom.macroBadge.style.display = '';
      dom.macroBadge.textContent = state.macroName;
    } else {
      dom.macroBadge.style.display = 'none';
    }

    // Progress bar
    dom.progressBar.classList.toggle('recording', mode === 'recording');
    if (mode === 'idle') {
      dom.progressFill.style.width = '0%';
    }

    // Loop info in status bar
    if (mode === 'playing') {
      dom.loopInfo.style.display = '';
      dom.loopInfo.textContent = state.totalLoops >= 999
        ? `Loop ${state.currentLoop} (∞)`
        : `Loop ${state.currentLoop}/${state.totalLoops}`;
    } else {
      dom.loopInfo.style.display = 'none';
    }
  }

  // ─── Toast Notifications ────────────────────────────────────────────────────

  let toastTimeout = null;

  function showToast(message, isSuccess = false) {
    dom.errorToast.textContent = message;
    dom.errorToast.classList.toggle('success', isSuccess);
    dom.errorToast.classList.add('visible');

    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      dom.errorToast.classList.remove('visible');
    }, 3500);
  }

  // ─── Countdown System ───────────────────────────────────────────────────────

  function triggerRecordWithCountdown() {
    if (state.mode === 'recording') {
      window.macroAPI.stopRecording();
      return;
    }
    if (state.mode !== 'idle') return;

    if (!state.countdownEnabled) {
      audio.beepRecordStart();
      window.macroAPI.startRecording();
      return;
    }

    startCountdown();
  }

  function startCountdown() {
    if (state.countdownActive) return;
    state.countdownActive = true;
    state.countdownRemaining = 3;
    dom.countdownNumber.textContent = '3';
    dom.countdownOverlay.classList.add('visible');
    audio.beepCountdown(3);

    state.countdownTimer = setInterval(() => {
      state.countdownRemaining--;
      if (state.countdownRemaining > 0) {
        dom.countdownNumber.textContent = state.countdownRemaining.toString();
        // Trigger CSS animation restart
        dom.countdownNumber.style.animation = 'none';
        void dom.countdownNumber.offsetHeight;
        dom.countdownNumber.style.animation = '';
        audio.beepCountdown(state.countdownRemaining);
      } else {
        cancelCountdown(false);
        audio.beepRecordStart();
        window.macroAPI.startRecording();
      }
    }, 1000);
  }

  function cancelCountdown(userCancelled = true) {
    if (state.countdownTimer) {
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
    }
    state.countdownActive = false;
    dom.countdownOverlay.classList.remove('visible');
    if (userCancelled) {
      audio.beepStop();
      showToast('Recording cancelled', false);
    }
  }

  // ─── Recent Macros Shelf ────────────────────────────────────────────────────

  async function loadRecentMacros() {
    try {
      const recents = await window.macroAPI.getRecentMacros();
      dom.recentList.innerHTML = '';
      if (!recents || recents.length === 0) {
        dom.recentList.innerHTML = '<div class="recent-empty">No saved macros yet. Click 💾 to save your current macro!</div>';
        return;
      }
      recents.forEach((m) => {
        const item = document.createElement('div');
        item.className = 'recent-item';
        const dateStr = new Date(m.mtime).toLocaleString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        item.innerHTML = `
          <div class="recent-item-info">
            <span class="recent-item-name">${m.name}</span>
            <span class="recent-item-meta">${dateStr}</span>
          </div>
          <button class="recent-item-load-btn">Load</button>
        `;
        item.addEventListener('click', async () => {
          const res = await window.macroAPI.loadMacroByPath(m.filePath);
          if (res.error) {
            showToast(res.error, false);
          } else if (res.success) {
            state.hasEvents = true;
            state.eventCount = res.eventCount;
            state.macroName = res.name;
            dom.eventCount.textContent = res.eventCount;
            updateUI();
            toggleRecent(false);
            audio.beepPlayStart();
            showToast(`Loaded "${res.name}" (${res.eventCount} events)`, true);
          }
        });
        dom.recentList.appendChild(item);
      });
    } catch (e) {
      dom.recentList.innerHTML = '<div class="recent-empty">Could not load recent macros</div>';
    }
  }

  function toggleRecent(force) {
    const next = force !== undefined ? force : !state.recentOpen;
    state.recentOpen = next;
    dom.recentShelf.classList.toggle('open', next);
    dom.btnRecent.classList.toggle('active', next);
    if (next) {
      if (state.settingsOpen) toggleSettings(false);
      loadRecentMacros();
    }
    adjustWindowHeight();
  }

  // ─── Settings Panel ─────────────────────────────────────────────────────────

  function toggleSettings(force) {
    const next = force !== undefined ? force : !state.settingsOpen;
    state.settingsOpen = next;
    dom.settingsPanel.classList.toggle('open', next);
    dom.btnSettings.classList.toggle('active', next);
    if (next && state.recentOpen) {
      toggleRecent(false);
    }
    adjustWindowHeight();
  }

  // ─── Help Modal ─────────────────────────────────────────────────────────────

  function toggleHelp(open) {
    state.helpOpen = open;
    dom.helpModal.classList.toggle('visible', open);
    adjustWindowHeight();
  }

  // ─── Event Handlers ─────────────────────────────────────────────────────────

  // Record button
  dom.btnRecord.addEventListener('click', () => {
    triggerRecordWithCountdown();
  });

  // Play button
  dom.btnPlay.addEventListener('click', () => {
    if (state.mode === 'idle' && state.hasEvents) {
      audio.beepPlayStart();
      window.macroAPI.startPlayback({
        speed: state.playbackSpeed,
        loopCount: state.loopCount,
      });
    }
  });

  // Stop button
  dom.btnStop.addEventListener('click', () => {
    audio.beepStop();
    if (state.countdownActive) {
      cancelCountdown(true);
      return;
    }
    window.macroAPI.stopAll();
  });

  // Clear button
  dom.btnClear.addEventListener('click', async () => {
    if (state.mode !== 'idle' || !state.hasEvents) return;
    const res = await window.macroAPI.clearEvents();
    if (res.success) {
      state.hasEvents = false;
      state.eventCount = 0;
      state.macroName = null;
      dom.eventCount.textContent = '0';
      dom.elapsedTime.textContent = '0:00';
      audio.beepStop();
      updateUI();
      showToast('Macro cleared. Ready for a new recording.', true);
    }
  });

  // Save button
  dom.btnSave.addEventListener('click', async () => {
    const result = await window.macroAPI.saveMacro();
    if (result.error) {
      showToast(result.error, false);
    } else if (result.success) {
      state.macroName = result.name;
      updateUI();
      audio.beepPlayFinish();
      showToast(`Saved macro as "${result.name}"`, true);
    }
  });

  // Load button
  dom.btnLoad.addEventListener('click', async () => {
    const result = await window.macroAPI.loadMacro();
    if (result.error) {
      showToast(result.error, false);
    } else if (result.success) {
      state.hasEvents = true;
      state.eventCount = result.eventCount;
      state.macroName = result.name;
      dom.eventCount.textContent = state.eventCount;
      updateUI();
      audio.beepPlayStart();
      showToast(`Loaded "${result.name}" (${result.eventCount} events)`, true);
    }
  });

  // Recent shelf buttons
  dom.btnRecent.addEventListener('click', () => toggleRecent());
  dom.btnCloseRecent.addEventListener('click', () => toggleRecent(false));

  // Settings button
  dom.btnSettings.addEventListener('click', () => toggleSettings());

  // Help buttons
  dom.btnHelp.addEventListener('click', () => toggleHelp(true));
  dom.btnCloseHelp.addEventListener('click', () => toggleHelp(false));
  dom.btnDismissHelp.addEventListener('click', () => toggleHelp(false));
  dom.helpBackdrop.addEventListener('click', () => toggleHelp(false));

  // Countdown action buttons
  dom.btnSkipCountdown.addEventListener('click', () => {
    cancelCountdown(false);
    audio.beepRecordStart();
    window.macroAPI.startRecording();
  });
  dom.btnCancelCountdown.addEventListener('click', () => {
    cancelCountdown(true);
  });

  // Pin (Always on top) button
  dom.btnPin.addEventListener('click', async () => {
    const isTop = await window.macroAPI.toggleAlwaysOnTop();
    state.alwaysOnTop = isTop;
    dom.btnPin.classList.toggle('active', isTop);
    dom.btnPin.dataset.tooltip = isTop ? 'Always on top: ON' : 'Always on top: OFF';
    showToast(isTop ? '📌 Always on top enabled' : '📌 Always on top disabled', true);
  });

  // Permission Banner buttons
  dom.btnOpenSettings.addEventListener('click', () => {
    window.macroAPI.openAccessibilitySettings();
    showToast('Opening macOS Accessibility settings...', true);
  });

  dom.btnCheckPermission.addEventListener('click', async () => {
    try {
      const granted = await window.macroAPI.checkPermissions();
      if (granted === true) {
        dom.permissionBanner.classList.remove('visible');
        adjustWindowHeight();
        audio.beepPlayFinish();
        showToast('✅ Accessibility permission granted! You are ready.', true);
      } else {
        showToast('⚠️ Permission not granted yet. Enable MacroHelper in Settings.', false);
      }
    } catch (e) {
      showToast('Could not verify permissions.', false);
    }
  });

  // Speed selector
  dom.speedControl.addEventListener('click', (e) => {
    const btn = e.target.closest('.setting-option');
    if (!btn) return;

    dom.speedControl.querySelectorAll('.setting-option').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    state.playbackSpeed = parseFloat(btn.dataset.speed);
    window.macroAPI.setSettings({ playbackSpeed: state.playbackSpeed });
    showToast(`Speed set to ${state.playbackSpeed}×`, true);
  });

  // Loop selector presets
  dom.loopControl.addEventListener('click', (e) => {
    const btn = e.target.closest('.setting-option');
    if (!btn) return;

    dom.loopControl.querySelectorAll('.setting-option').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    dom.customLoopInput.value = '';

    const loopVal = parseInt(btn.dataset.loop, 10);
    state.loopCount = loopVal === 0 ? 999999 : loopVal; // 0 = continuous
    window.macroAPI.setSettings({ loopCount: state.loopCount });
    showToast(loopVal === 0 ? 'Loop set to Continuous (∞)' : `Loop set to ${loopVal}×`, true);
  });

  // Custom Loop input
  dom.customLoopInput.addEventListener('input', (e) => {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val > 0) {
      dom.loopControl.querySelectorAll('.setting-option').forEach((b) => b.classList.remove('active'));
      state.loopCount = val;
      window.macroAPI.setSettings({ loopCount: state.loopCount });
    }
  });

  // Countdown toggle
  dom.toggleCountdown.addEventListener('change', (e) => {
    state.countdownEnabled = e.target.checked;
    window.macroAPI.setSettings({ countdownEnabled: state.countdownEnabled });
  });

  // Sound toggle
  dom.toggleSound.addEventListener('change', (e) => {
    state.soundEnabled = e.target.checked;
    audio.enabled = state.soundEnabled;
    window.macroAPI.setSettings({ soundEnabled: state.soundEnabled });
    if (state.soundEnabled) {
      audio.playTone(660, 'sine', 0.1);
    }
  });

  // Hotkey select
  dom.hotkeySelect.addEventListener('change', (e) => {
    state.hotkeyScheme = e.target.value;
    updateHotkeyBadges();
    window.macroAPI.setSettings({ hotkeyScheme: state.hotkeyScheme });
    showToast(`Hotkeys updated: ${dom.hotkeySelect.options[dom.hotkeySelect.selectedIndex].text}`, true);
  });

  // Window minimize / close
  dom.btnMinimize.addEventListener('click', () => window.macroAPI.minimize());
  dom.btnClose.addEventListener('click', () => window.macroAPI.close());

  // ─── IPC Listeners from Main ────────────────────────────────────────────────

  // Trigger record shortcut
  window.macroAPI.onTriggerRecord(() => {
    triggerRecordWithCountdown();
  });

  window.macroAPI.onRecordingStarted(() => {
    setMode('recording');
    state.eventCount = 0;
    dom.eventCount.textContent = '0';
    startTimer();
    audio.beepRecordStart();
  });

  window.macroAPI.onRecordingStopped((count) => {
    stopTimer();
    state.eventCount = count;
    state.hasEvents = count > 0;
    dom.eventCount.textContent = count;
    setMode('idle');
    audio.beepRecordStop();
    if (count > 0) {
      showToast(`✅ Recorded ${count} actions! Click Play to repeat.`, true);
    }
  });

  window.macroAPI.onEventRecorded((count) => {
    state.eventCount = count;
    state.hasEvents = true;
    dom.eventCount.textContent = count;

    if (count === 1) {
      updateUI();
    }
  });

  window.macroAPI.onPlaybackStarted((data) => {
    setMode('playing');
    state.currentLoop = data.loop;
    state.totalLoops = data.totalLoops;
    startTimer();
    updateUI();
  });

  window.macroAPI.onPlaybackProgress((data) => {
    const pct = (data.current / data.total) * 100;
    dom.progressFill.style.width = `${pct}%`;

    if (data.loop !== state.currentLoop) {
      state.currentLoop = data.loop;
      updateUI();
    }
  });

  window.macroAPI.onPlaybackFinished(() => {
    stopTimer();
    setMode('idle');
    dom.progressFill.style.width = '0%';
    audio.beepPlayFinish();
    showToast('🎉 Playback finished successfully!', true);
  });

  window.macroAPI.onStateChanged((newState) => {
    if (newState === 'idle') {
      stopTimer();
      setMode('idle');
    }
  });

  window.macroAPI.onError((msg) => {
    audio.beepStop();
    showToast(msg, false);
    if (state.mode !== 'idle') {
      stopTimer();
      setMode('idle');
    }
  });

  // ─── Initialization ────────────────────────────────────────────────────────

  async function init() {
    // Check Swift helper binary
    const helperExists = await window.macroAPI.checkHelper();
    if (!helperExists) {
      showToast('Swift helper not built. Run: npm run build-helper', false);
      dom.btnRecord.disabled = true;
      return;
    }

    // Check accessibility permissions
    try {
      const hasPermission = await window.macroAPI.checkPermissions();
      if (hasPermission === false || (hasPermission && hasPermission.error)) {
        dom.permissionBanner.classList.add('visible');
        adjustWindowHeight();
      }
    } catch (e) {
      console.warn('Permission check failed:', e);
    }

    // Check always on top
    try {
      const isTop = await window.macroAPI.getAlwaysOnTop();
      state.alwaysOnTop = isTop;
      dom.btnPin.classList.toggle('active', isTop);
      dom.btnPin.dataset.tooltip = isTop ? 'Always on top: ON' : 'Always on top: OFF';
    } catch (e) {}

    // Load persisted settings
    try {
      const settings = await window.macroAPI.getSettings();
      if (settings) {
        state.playbackSpeed = settings.playbackSpeed || 1.0;
        state.loopCount = settings.loopCount || 1;
        state.countdownEnabled = settings.countdownEnabled !== undefined ? settings.countdownEnabled : true;
        state.soundEnabled = settings.soundEnabled !== undefined ? settings.soundEnabled : true;
        state.hotkeyScheme = settings.hotkeyScheme || 'all';

        audio.enabled = state.soundEnabled;
        dom.toggleCountdown.checked = state.countdownEnabled;
        dom.toggleSound.checked = state.soundEnabled;
        dom.hotkeySelect.value = state.hotkeyScheme;

        // Sync Speed buttons
        dom.speedControl.querySelectorAll('.setting-option').forEach((btn) => {
          btn.classList.toggle('active', parseFloat(btn.dataset.speed) === state.playbackSpeed);
        });

        // Sync Loop buttons
        const isPreset = [1, 3, 5, 10, 999999].includes(state.loopCount);
        dom.loopControl.querySelectorAll('.setting-option').forEach((btn) => {
          const val = parseInt(btn.dataset.loop, 10);
          const matchVal = state.loopCount >= 999999 ? 0 : state.loopCount;
          btn.classList.toggle('active', val === matchVal);
        });
        if (!isPreset && state.loopCount > 0) {
          dom.customLoopInput.value = state.loopCount;
        }

        updateHotkeyBadges();
      }
    } catch (e) {
      console.warn('Failed to load settings:', e);
    }

    // Check if there are already recorded events
    try {
      const count = await window.macroAPI.getEventCount();
      if (count > 0) {
        state.hasEvents = true;
        state.eventCount = count;
        dom.eventCount.textContent = count;
      }
    } catch (e) {}

    updateUI();
  }

  init();
})();
