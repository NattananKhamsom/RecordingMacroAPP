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

  // Settings
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setSettings: (settings) => ipcRenderer.send('set-settings', settings),

  // Status
  checkPermissions: () => ipcRenderer.invoke('check-permissions'),
  checkHelper: () => ipcRenderer.invoke('check-helper'),
  getEventCount: () => ipcRenderer.invoke('get-event-count'),

  // Window controls
  minimize: () => ipcRenderer.send('window-minimize'),
  close: () => ipcRenderer.send('window-close'),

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
});
