const { app, BrowserWindow, ipcMain, globalShortcut, dialog, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// ─── Globals ──────────────────────────────────────────────────────────────────

let mainWindow = null;
let helperProcess = null;
let recordedEvents = [];
let isRecording = false;
let isPlaying = false;
let settings = {
  playbackSpeed: 1.0,
  loopCount: 1,
};

const HELPER_PATH = path.join(__dirname, 'swift-helper', 'MacroHelper');
const MACROS_DIR = path.join(__dirname, 'macros');

// Ensure macros directory exists
if (!fs.existsSync(MACROS_DIR)) {
  fs.mkdirSync(MACROS_DIR, { recursive: true });
}

// ─── Window Creation ──────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 580,
    height: 200,
    minWidth: 480,
    minHeight: 150,
    maxHeight: 400,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: true,
    hasShadow: true,
    vibrancy: 'under-window',
    visualEffectState: 'active',
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: -100, y: -100 }, // Hide traffic lights
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile('index.html');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── Swift Helper Management ──────────────────────────────────────────────────

function checkHelperExists() {
  return fs.existsSync(HELPER_PATH);
}

function checkPermissions() {
  return new Promise((resolve, reject) => {
    if (!checkHelperExists()) {
      reject(new Error('Swift helper not built. Run: npm run build-helper'));
      return;
    }

    const proc = spawn(HELPER_PATH, ['--check-permissions']);
    let output = '';

    proc.stdout.on('data', (data) => {
      output += data.toString();
    });

    proc.stderr.on('data', (data) => {
      console.error('Permission check error:', data.toString());
    });

    proc.on('close', (code) => {
      try {
        const result = JSON.parse(output.trim());
        resolve(result.accessibilityEnabled === true);
      } catch (e) {
        reject(new Error('Failed to parse permission check result'));
      }
    });
  });
}

function startRecording() {
  if (isRecording || isPlaying) return;

  if (!checkHelperExists()) {
    mainWindow?.webContents.send('error', 'Swift helper not built. Run: npm run build-helper');
    return;
  }

  isRecording = true;
  recordedEvents = [];

  helperProcess = spawn(HELPER_PATH, ['--record']);

  let buffer = '';

  helperProcess.stdout.on('data', (data) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // Keep incomplete line in buffer

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const parsed = JSON.parse(trimmed);

        if (parsed.status === 'recording') {
          mainWindow?.webContents.send('recording-started');
        } else if (parsed.status === 'stopped') {
          mainWindow?.webContents.send('recording-stopped', recordedEvents.length);
        } else if (parsed.error) {
          mainWindow?.webContents.send('error', parsed.error);
          stopRecording();
        } else {
          // It's an event
          recordedEvents.push(parsed);
          mainWindow?.webContents.send('event-recorded', recordedEvents.length);
        }
      } catch (e) {
        // Skip unparseable lines
      }
    }
  });

  helperProcess.stderr.on('data', (data) => {
    console.error('Helper stderr:', data.toString());
    const errText = data.toString();
    try {
      const parsed = JSON.parse(errText);
      if (parsed.error) {
        mainWindow?.webContents.send('error', parsed.error);
      }
    } catch (e) {
      mainWindow?.webContents.send('error', errText);
    }
  });

  helperProcess.on('close', (code) => {
    isRecording = false;
    helperProcess = null;
    mainWindow?.webContents.send('state-changed', 'idle');
  });
}

function stopRecording() {
  if (!isRecording || !helperProcess) return;

  // Send STOP command to stdin
  try {
    helperProcess.stdin.write('STOP\n');
  } catch (e) {
    // If stdin write fails, kill the process
    helperProcess.kill('SIGTERM');
  }

  isRecording = false;
}

function startPlayback(speed, loopCount) {
  if (isRecording || isPlaying) return;
  if (recordedEvents.length === 0) {
    mainWindow?.webContents.send('error', 'No macro recorded. Record a macro first.');
    return;
  }

  if (!checkHelperExists()) {
    mainWindow?.webContents.send('error', 'Swift helper not built. Run: npm run build-helper');
    return;
  }

  isPlaying = true;
  const effectiveSpeed = speed || settings.playbackSpeed;
  const loops = loopCount || settings.loopCount;
  let currentLoop = 0;

  function playOnce() {
    currentLoop++;
    mainWindow?.webContents.send('playback-started', { loop: currentLoop, totalLoops: loops, totalEvents: recordedEvents.length });

    helperProcess = spawn(HELPER_PATH, ['--replay', effectiveSpeed.toString()]);

    let buffer = '';

    helperProcess.stdout.on('data', (data) => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        try {
          const parsed = JSON.parse(trimmed);

          if (parsed.status === 'playing') {
            // Playing started
          } else if (parsed.status === 'done') {
            // This loop is done
          } else if (parsed.progress) {
            mainWindow?.webContents.send('playback-progress', {
              current: parsed.progress,
              total: parsed.total,
              loop: currentLoop,
              totalLoops: loops,
            });
          } else if (parsed.error) {
            mainWindow?.webContents.send('error', parsed.error);
            isPlaying = false;
          }
        } catch (e) {
          // Skip
        }
      }
    });

    helperProcess.stderr.on('data', (data) => {
      console.error('Replay stderr:', data.toString());
    });

    // Send events to stdin
    for (const event of recordedEvents) {
      helperProcess.stdin.write(JSON.stringify(event) + '\n');
    }
    helperProcess.stdin.write('END\n');

    helperProcess.on('close', (code) => {
      helperProcess = null;

      if (isPlaying && currentLoop < loops) {
        // Small delay between loops
        setTimeout(playOnce, 300);
      } else {
        isPlaying = false;
        mainWindow?.webContents.send('playback-finished');
        mainWindow?.webContents.send('state-changed', 'idle');
      }
    });
  }

  playOnce();
}

function stopPlayback() {
  if (!isPlaying) return;
  isPlaying = false;

  if (helperProcess) {
    helperProcess.kill('SIGTERM');
    helperProcess = null;
  }

  mainWindow?.webContents.send('playback-finished');
  mainWindow?.webContents.send('state-changed', 'idle');
}

// ─── IPC Handlers ─────────────────────────────────────────────────────────────

ipcMain.handle('check-permissions', async () => {
  try {
    return await checkPermissions();
  } catch (e) {
    return { error: e.message };
  }
});

ipcMain.handle('check-helper', () => {
  return checkHelperExists();
});

ipcMain.on('start-recording', () => {
  startRecording();
});

ipcMain.on('stop-recording', () => {
  stopRecording();
});

ipcMain.on('start-playback', (event, options = {}) => {
  startPlayback(options.speed, options.loopCount);
});

ipcMain.on('stop-playback', () => {
  stopPlayback();
});

ipcMain.on('stop-all', () => {
  if (isRecording) stopRecording();
  if (isPlaying) stopPlayback();
});

ipcMain.handle('save-macro', async () => {
  if (recordedEvents.length === 0) {
    return { error: 'No events to save' };
  }

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Macro',
    defaultPath: path.join(MACROS_DIR, `macro_${Date.now()}.macro`),
    filters: [
      { name: 'Macro Files', extensions: ['macro'] },
      { name: 'JSON Files', extensions: ['json'] },
    ],
  });

  if (result.canceled) return { canceled: true };

  const macroData = {
    version: 1,
    name: path.basename(result.filePath, path.extname(result.filePath)),
    createdAt: new Date().toISOString(),
    eventCount: recordedEvents.length,
    events: recordedEvents,
  };

  fs.writeFileSync(result.filePath, JSON.stringify(macroData, null, 2));
  return { success: true, path: result.filePath, name: macroData.name };
});

ipcMain.handle('load-macro', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Macro',
    defaultPath: MACROS_DIR,
    filters: [
      { name: 'Macro Files', extensions: ['macro', 'json'] },
    ],
    properties: ['openFile'],
  });

  if (result.canceled) return { canceled: true };

  try {
    const content = fs.readFileSync(result.filePaths[0], 'utf8');
    const macroData = JSON.parse(content);

    if (macroData.events && Array.isArray(macroData.events)) {
      recordedEvents = macroData.events;
      return {
        success: true,
        name: macroData.name || 'Untitled',
        eventCount: recordedEvents.length,
      };
    } else {
      return { error: 'Invalid macro file format' };
    }
  } catch (e) {
    return { error: `Failed to load macro: ${e.message}` };
  }
});

ipcMain.handle('get-settings', () => {
  return settings;
});

ipcMain.on('set-settings', (event, newSettings) => {
  settings = { ...settings, ...newSettings };
});

ipcMain.handle('get-event-count', () => {
  return recordedEvents.length;
});

ipcMain.on('window-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.on('window-close', () => {
  app.quit();
});

// ─── App Lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  createWindow();

  // Register global shortcuts
  globalShortcut.register('CommandOrControl+Shift+R', () => {
    if (isRecording) {
      stopRecording();
    } else if (!isPlaying) {
      startRecording();
    }
  });

  globalShortcut.register('CommandOrControl+Shift+P', () => {
    if (isPlaying) {
      stopPlayback();
    } else if (!isRecording && recordedEvents.length > 0) {
      startPlayback();
    }
  });

  globalShortcut.register('Escape', () => {
    if (isRecording) stopRecording();
    if (isPlaying) stopPlayback();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (helperProcess) {
    helperProcess.kill('SIGTERM');
  }
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
