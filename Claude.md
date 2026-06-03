# CLAUDE.md

## Project Overview

Create a macOS desktop application called **TinyTask Mac**.

The goal is to replicate the simplicity of TinyTask on Windows:

* Record mouse and keyboard actions.
* Save recordings.
* Play recordings back.
* Loop playback indefinitely or for a specified number of times.
* Global hotkeys for recording, playback, and emergency stop.
* Lightweight and beginner-friendly UI.
* Native macOS experience.

The application is intended for personal desktop automation tasks.

---

# Core Features

## Recording

The user can click:

* Record

The application should:

* Capture mouse movement.
* Capture left-click.
* Capture right-click.
* Capture keyboard key presses.
* Capture timing between actions.

Store actions in memory as an ordered timeline.

Example:

```json
[
  {
    "type": "left_click",
    "x": 500,
    "y": 400,
    "time": 0.2
  },
  {
    "type": "right_click",
    "x": 500,
    "y": 400,
    "time": 1.1
  },
  {
    "type": "key_press",
    "key": "5",
    "time": 1.8
  }
]
```

---

## Playback

The user can click:

* Play

The application should:

* Replay all recorded actions.
* Preserve timing.
* Move mouse if required.
* Perform clicks.
* Perform key presses.

---

## Loop Playback

User options:

* Play Once
* Loop Forever
* Loop N Times

Example:

```text
[ ] Play Once

[x] Loop Forever

Loop Count: [10]
```

---

## Emergency Stop

Must support an instant stop hotkey.

Default:

```text
F7 = Emergency Stop
```

Requirements:

* Stop playback immediately.
* Stop all loops immediately.
* Return application to idle state.
* Work even when another application is focused.

---

## Global Hotkeys

Default hotkeys:

```text
F6 = Start Playback
F7 = Stop Playback
F8 = Start Recording
F9 = Stop Recording
```

Users should be able to customize them later.

---

## Save & Load

Supported format:

```json
.tmacro
```

Example:

```json
{
  "version": 1,
  "name": "Example Macro",
  "actions": [...]
}
```

Functions:

* Save Macro
* Open Macro
* Recent Files

---

## User Interface

Keep UI extremely simple.

Window layout:

```text
--------------------------------
 TinyTask Mac
--------------------------------

[Record]
[Stop]
[Play]

Loop:
( ) Once
( ) Forever
( ) Custom

Count: [ 10 ]

Status:
Idle

--------------------------------
```

No complex workflow builders.

The application should feel like TinyTask.

---

## macOS Requirements

Target:

* macOS 13+
* Apple Silicon (M1/M2/M3/M4)
* Intel Macs if possible

Permissions:

* Accessibility Permission
* Input Monitoring Permission

The application should detect missing permissions and guide the user.

---

## Suggested Tech Stack

Preferred:

* Swift
* SwiftUI

Alternative:

* AppKit

Avoid:

* Electron
* WebView-based UI

Reason:

* Small memory footprint.
* Native macOS performance.
* Better keyboard and accessibility APIs.

---

## Recording Engine

Recommended APIs:

### Mouse Events

```swift
CGEventTap
```

### Keyboard Events

```swift
CGEventTap
```

### Playback

```swift
CGEvent
```

Record:

* Event type
* Position
* Key code
* Timestamp

Store relative timing.

---

## Architecture

```text
UI Layer
    ↓
MacroController
    ↓
Recorder
    ↓
PlaybackEngine
    ↓
EventStorage
```

Responsibilities:

### Recorder

* Start recording
* Stop recording
* Capture events

### PlaybackEngine

* Execute events
* Support loops
* Support emergency stop

### EventStorage

* Save
* Load
* Serialize JSON

---

## Future Features

Phase 2:

* Macro editor
* Delay editing
* Mouse path smoothing
* Macro library
* Scheduled execution

Phase 3:

* Screen image detection
* Conditional actions
* OCR integration

---

## Performance Requirements

* Startup under 1 second.
* Memory usage under 100 MB.
* Recording latency under 10 ms.
* Playback timing accuracy within ±20 ms.

---

## Deliverables

1. Complete SwiftUI application.
2. Clean architecture.
3. Buildable Xcode project.
4. README.
5. Example macro files.
6. Permission handling.
7. Global hotkey system.
8. Emergency stop implementation.
9. Save/load functionality.
10. Loop playback functionality.

The final product should feel as simple and lightweight as TinyTask while following macOS design guidelines.
