/* ═══════════════════════════════════════════════════════════════════════════
   MacroMate — Renderer (UI Logic)
   ═══════════════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  // ─── State ──────────────────────────────────────────────────────────────────

  const state = {
    mode: 'idle', // idle | recording | playing
    eventCount: 0,
    elapsedMs: 0,
    timerInterval: null,
    settingsOpen: false,
    playbackSpeed: 1.0,
    loopCount: 1,
    hasEvents: false,
    currentLoop: 0,
    totalLoops: 0,
    macroName: null,
  };

  // ─── DOM References ─────────────────────────────────────────────────────────

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const dom = {
    btnRecord: $('#btn-record'),
    btnPlay: $('#btn-play'),
    btnStop: $('#btn-stop'),
    btnSave: $('#btn-save'),
    btnLoad: $('#btn-load'),
    btnSettings: $('#btn-settings'),
    btnMinimize: $('#btn-minimize'),
    btnClose: $('#btn-close'),
    statusDot: $('#status-dot'),
    statusText: $('#status-text'),
    eventCount: $('#event-count'),
    elapsedTime: $('#elapsed-time'),
    loopInfo: $('#loop-info'),
    progressBar: $('#progress-bar'),
    progressFill: $('#progress-fill'),
    settingsPanel: $('#settings-panel'),
    speedControl: $('#speed-control'),
    loopControl: $('#loop-control'),
    errorToast: $('#error-toast'),
    permissionBanner: $('#permission-banner'),
  };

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

  // ─── State Transitions ─────────────────────────────────────────────────────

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
    dom.btnSave.disabled = !hasEvents;
    dom.btnLoad.disabled = mode !== 'idle';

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
      dom.statusText.textContent = 'Recording...';
    } else if (mode === 'playing') {
      dom.statusText.textContent = 'Playing...';
    } else if (hasEvents) {
      const name = state.macroName ? `"${state.macroName}"` : '';
      dom.statusText.textContent = `Ready ${name}`.trim();
    } else {
      dom.statusText.textContent = 'Ready';
    }

    // Progress bar
    dom.progressBar.classList.toggle('recording', mode === 'recording');
    if (mode === 'idle') {
      dom.progressFill.style.width = '0%';
    }

    // Loop info
    if (mode === 'playing' && state.totalLoops > 1) {
      dom.loopInfo.style.display = '';
      dom.loopInfo.textContent = `Loop ${state.currentLoop}/${state.totalLoops}`;
    } else {
      dom.loopInfo.style.display = 'none';
    }
  }

  // ─── Error Handling ─────────────────────────────────────────────────────────

  let errorTimeout = null;

  function showError(message) {
    dom.errorToast.textContent = message;
    dom.errorToast.classList.add('visible');

    if (errorTimeout) clearTimeout(errorTimeout);
    errorTimeout = setTimeout(() => {
      dom.errorToast.classList.remove('visible');
    }, 4000);
  }

  // ─── Event Handlers ─────────────────────────────────────────────────────────

  // Record
  dom.btnRecord.addEventListener('click', () => {
    if (state.mode === 'recording') {
      window.macroAPI.stopRecording();
    } else if (state.mode === 'idle') {
      window.macroAPI.startRecording();
    }
  });

  // Play
  dom.btnPlay.addEventListener('click', () => {
    if (state.mode === 'idle' && state.hasEvents) {
      window.macroAPI.startPlayback({
        speed: state.playbackSpeed,
        loopCount: state.loopCount,
      });
    }
  });

  // Stop
  dom.btnStop.addEventListener('click', () => {
    window.macroAPI.stopAll();
  });

  // Save
  dom.btnSave.addEventListener('click', async () => {
    const result = await window.macroAPI.saveMacro();
    if (result.error) {
      showError(result.error);
    } else if (result.success) {
      state.macroName = result.name;
      updateUI();
    }
  });

  // Load
  dom.btnLoad.addEventListener('click', async () => {
    const result = await window.macroAPI.loadMacro();
    if (result.error) {
      showError(result.error);
    } else if (result.success) {
      state.hasEvents = true;
      state.eventCount = result.eventCount;
      state.macroName = result.name;
      dom.eventCount.textContent = state.eventCount;
      updateUI();
    }
  });

  // Settings toggle
  dom.btnSettings.addEventListener('click', () => {
    state.settingsOpen = !state.settingsOpen;
    dom.settingsPanel.classList.toggle('open', state.settingsOpen);
    dom.btnSettings.classList.toggle('active', state.settingsOpen);
  });

  // Speed selector
  dom.speedControl.addEventListener('click', (e) => {
    const btn = e.target.closest('.setting-option');
    if (!btn) return;

    dom.speedControl.querySelectorAll('.setting-option').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    state.playbackSpeed = parseFloat(btn.dataset.speed);
    window.macroAPI.setSettings({ playbackSpeed: state.playbackSpeed });
  });

  // Loop selector
  dom.loopControl.addEventListener('click', (e) => {
    const btn = e.target.closest('.setting-option');
    if (!btn) return;

    dom.loopControl.querySelectorAll('.setting-option').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');

    const loopVal = parseInt(btn.dataset.loop, 10);
    state.loopCount = loopVal === 0 ? 999 : loopVal; // 0 = infinity → 999 loops
    window.macroAPI.setSettings({ loopCount: state.loopCount });
  });

  // Window controls
  dom.btnMinimize.addEventListener('click', () => window.macroAPI.minimize());
  dom.btnClose.addEventListener('click', () => window.macroAPI.close());

  // ─── IPC Listeners ──────────────────────────────────────────────────────────

  window.macroAPI.onRecordingStarted(() => {
    setMode('recording');
    state.eventCount = 0;
    dom.eventCount.textContent = '0';
    startTimer();
  });

  window.macroAPI.onRecordingStopped((count) => {
    stopTimer();
    state.eventCount = count;
    state.hasEvents = count > 0;
    dom.eventCount.textContent = count;
    setMode('idle');
  });

  window.macroAPI.onEventRecorded((count) => {
    state.eventCount = count;
    state.hasEvents = true;
    dom.eventCount.textContent = count;

    // Enable play/save if first event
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
  });

  window.macroAPI.onStateChanged((newState) => {
    if (newState === 'idle') {
      stopTimer();
      setMode('idle');
    }
  });

  window.macroAPI.onError((msg) => {
    showError(msg);
    if (state.mode !== 'idle') {
      stopTimer();
      setMode('idle');
    }
  });

  // ─── Initialization ────────────────────────────────────────────────────────

  async function init() {
    // Check if Swift helper is built
    const helperExists = await window.macroAPI.checkHelper();
    if (!helperExists) {
      showError('Swift helper not built. Run: npm run build-helper');
      dom.btnRecord.disabled = true;
      return;
    }

    // Check accessibility permissions
    try {
      const hasPermission = await window.macroAPI.checkPermissions();
      if (hasPermission === false || (hasPermission && hasPermission.error)) {
        dom.permissionBanner.classList.add('visible');
      }
    } catch (e) {
      console.warn('Permission check failed:', e);
    }

    // Load settings
    try {
      const settings = await window.macroAPI.getSettings();
      if (settings) {
        state.playbackSpeed = settings.playbackSpeed || 1.0;
        state.loopCount = settings.loopCount || 1;

        // Sync UI
        dom.speedControl.querySelectorAll('.setting-option').forEach((btn) => {
          btn.classList.toggle('active', parseFloat(btn.dataset.speed) === state.playbackSpeed);
        });
        dom.loopControl.querySelectorAll('.setting-option').forEach((btn) => {
          const val = parseInt(btn.dataset.loop, 10);
          const matchVal = state.loopCount >= 999 ? 0 : state.loopCount;
          btn.classList.toggle('active', val === matchVal);
        });
      }
    } catch (e) {
      console.warn('Failed to load settings:', e);
    }

    // Check if there are already loaded events
    try {
      const count = await window.macroAPI.getEventCount();
      if (count > 0) {
        state.hasEvents = true;
        state.eventCount = count;
        dom.eventCount.textContent = count;
      }
    } catch (e) {
      // ignore
    }

    updateUI();
  }

  init();
})();
