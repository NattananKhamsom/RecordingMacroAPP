const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('macroAPI', {
  // Recording
  startRecording: () => ipcRenderer.send('start-recording'),
  stopRecording: () => ipcRenderer.send('stop-recording'),

  // Playback
  startPlayback: (options) => ipcRenderer.send('start-playback', options),
  stopPlayback: () => ipcRenderer.send('stop-playback'),
  stopAll: () => ipcRenderer.send('stop-all'),

  // Files
  saveMacro: () => ipcRenderer.invoke('save-macro'),
  loadMacro: () => ipcRenderer.invoke('load-macro'),
  quickSaveMacro: (name) => ipcRenderer.invoke('quick-save-macro', name),
  getRecentMacros: () => ipcRenderer.invoke('get-recent-macros'),
  loadMacroByPath: (path) => ipcRenderer.invoke('load-macro-by-path', path),
  clearEvents: () => ipcRenderer.invoke('clear-events'),

  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setSettings: (settings) => ipcRenderer.send('set-settings', settings),
  setHotkeyScheme: (scheme) => ipcRenderer.send('set-hotkey-scheme', scheme),

  // Status & System
  checkPermissions: () => ipcRenderer.invoke('check-permissions'),
  openAccessibilitySettings: () => ipcRenderer.send('open-accessibility-settings'),
  checkHelper: () => ipcRenderer.invoke('check-helper'),
  getEventCount: () => ipcRenderer.invoke('get-event-count'),

  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  close: () => ipcRenderer.send('window-close'),
  toggleAlwaysOnTop: () => ipcRenderer.invoke('toggle-always-on-top'),
  getAlwaysOnTop: () => ipcRenderer.invoke('get-always-on-top'),
  setWindowSize: (width, height) => ipcRenderer.send('set-window-size', { width, height }),

  // Event listeners
  onRecordingStarted: (cb) => {
    ipcRenderer.on('recording-started', cb);
    return () => ipcRenderer.removeListener('recording-started', cb);
  },
  onRecordingStopped: (cb) => {
    ipcRenderer.on('recording-stopped', (_, count) => cb(count));
    return () => ipcRenderer.removeListener('recording-stopped', cb);
  },
  onEventRecorded: (cb) => {
    ipcRenderer.on('event-recorded', (_, count) => cb(count));
    return () => ipcRenderer.removeListener('event-recorded', cb);
  },
  onPlaybackStarted: (cb) => {
    ipcRenderer.on('playback-started', (_, data) => cb(data));
    return () => ipcRenderer.removeListener('playback-started', cb);
  },
  onPlaybackProgress: (cb) => {
    ipcRenderer.on('playback-progress', (_, data) => cb(data));
    return () => ipcRenderer.removeListener('playback-progress', cb);
  },
  onPlaybackFinished: (cb) => {
    ipcRenderer.on('playback-finished', cb);
    return () => ipcRenderer.removeListener('playback-finished', cb);
  },
  onStateChanged: (cb) => {
    ipcRenderer.on('state-changed', (_, state) => cb(state));
    return () => ipcRenderer.removeListener('state-changed', cb);
  },
  onError: (cb) => {
    ipcRenderer.on('error', (_, msg) => cb(msg));
    return () => ipcRenderer.removeListener('error', cb);
  },
  onTriggerRecord: (cb) => {
    ipcRenderer.on('trigger-record', cb);
    return () => ipcRenderer.removeListener('trigger-record', cb);
  },
});
