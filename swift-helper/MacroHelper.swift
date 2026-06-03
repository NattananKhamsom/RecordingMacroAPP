import Foundation
import CoreGraphics
import ApplicationServices

// MARK: - Data Structures

struct MacroEvent: Codable {
    let type: String      // mouseMove, mouseDown, mouseUp, keyDown, keyUp, scrollWheel, flagsChanged
    let x: Double?
    let y: Double?
    let button: String?   // left, right, other
    let key: UInt16?      // virtual key code
    let flags: UInt64?    // modifier flags
    let deltaY: Int64?    // scroll delta
    let dt: UInt64        // delta time in ms since last event
}

// MARK: - Globals

var recordedEvents: [MacroEvent] = []
var lastEventTime: UInt64 = 0
var isRecording = false
var shouldStop = false
let eventQueue = DispatchQueue(label: "com.macromate.events")

// Mouse move throttling
var lastMouseMoveTime: UInt64 = 0
let mouseMoveInterval: UInt64 = 16 // ~60Hz sampling

// MARK: - Helpers

func currentTimeMs() -> UInt64 {
    return UInt64(DispatchTime.now().uptimeNanoseconds / 1_000_000)
}

func deltaTime() -> UInt64 {
    let now = currentTimeMs()
    let dt: UInt64
    if lastEventTime == 0 {
        dt = 0
    } else {
        dt = now - lastEventTime
    }
    lastEventTime = now
    return dt
}

func buttonName(_ button: CGMouseButton) -> String {
    switch button {
    case .left: return "left"
    case .right: return "right"
    default: return "other"
    }
}

func emitEvent(_ event: MacroEvent) {
    let encoder = JSONEncoder()
    if let data = try? encoder.encode(event),
       let json = String(data: data, encoding: .utf8) {
        print(json)
        fflush(stdout)
    }
}

// MARK: - Permission Check

func checkPermissions() -> Bool {
    let trusted = AXIsProcessTrusted()
    return trusted
}

// MARK: - Recording

func eventCallback(proxy: CGEventTapProxy, type: CGEventType, event: CGEvent, userInfo: UnsafeMutableRawPointer?) -> Unmanaged<CGEvent>? {
    
    // Handle tap disabled (system can disable taps under heavy load)
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
        if let tap = userInfo?.assumingMemoryBound(to: CFMachPort?.self).pointee {
            CGEvent.tapEnable(tap: tap, enable: true)
        }
        return Unmanaged.passRetained(event)
    }
    
    let location = event.location
    let dt = deltaTime()
    
    var macroEvent: MacroEvent?
    
    switch type {
    case .mouseMoved, .leftMouseDragged, .rightMouseDragged, .otherMouseDragged:
        let now = currentTimeMs()
        if now - lastMouseMoveTime >= mouseMoveInterval {
            lastMouseMoveTime = now
            macroEvent = MacroEvent(type: "mouseMove", x: location.x, y: location.y, button: nil, key: nil, flags: nil, deltaY: nil, dt: dt)
        }
        
    case .leftMouseDown:
        macroEvent = MacroEvent(type: "mouseDown", x: location.x, y: location.y, button: "left", key: nil, flags: nil, deltaY: nil, dt: dt)
        
    case .leftMouseUp:
        macroEvent = MacroEvent(type: "mouseUp", x: location.x, y: location.y, button: "left", key: nil, flags: nil, deltaY: nil, dt: dt)
        
    case .rightMouseDown:
        macroEvent = MacroEvent(type: "mouseDown", x: location.x, y: location.y, button: "right", key: nil, flags: nil, deltaY: nil, dt: dt)
        
    case .rightMouseUp:
        macroEvent = MacroEvent(type: "mouseUp", x: location.x, y: location.y, button: "right", key: nil, flags: nil, deltaY: nil, dt: dt)
        
    case .keyDown:
        let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
        let flags = event.flags.rawValue
        macroEvent = MacroEvent(type: "keyDown", x: nil, y: nil, button: nil, key: keyCode, flags: flags, deltaY: nil, dt: dt)
        
    case .keyUp:
        let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
        let flags = event.flags.rawValue
        macroEvent = MacroEvent(type: "keyUp", x: nil, y: nil, button: nil, key: keyCode, flags: flags, deltaY: nil, dt: dt)
        
    case .scrollWheel:
        let deltaY = event.getIntegerValueField(.scrollWheelEventDeltaAxis1)
        macroEvent = MacroEvent(type: "scrollWheel", x: location.x, y: location.y, button: nil, key: nil, flags: nil, deltaY: deltaY, dt: dt)
        
    case .flagsChanged:
        let keyCode = UInt16(event.getIntegerValueField(.keyboardEventKeycode))
        let flags = event.flags.rawValue
        macroEvent = MacroEvent(type: "flagsChanged", x: nil, y: nil, button: nil, key: keyCode, flags: flags, deltaY: nil, dt: dt)
        
    default:
        break
    }
    
    if let me = macroEvent {
        emitEvent(me)
    }
    
    return Unmanaged.passRetained(event)
}

func startRecording() {
    let eventMask: CGEventMask = (
        (1 << CGEventType.mouseMoved.rawValue) |
        (1 << CGEventType.leftMouseDown.rawValue) |
        (1 << CGEventType.leftMouseUp.rawValue) |
        (1 << CGEventType.rightMouseDown.rawValue) |
        (1 << CGEventType.rightMouseUp.rawValue) |
        (1 << CGEventType.leftMouseDragged.rawValue) |
        (1 << CGEventType.rightMouseDragged.rawValue) |
        (1 << CGEventType.keyDown.rawValue) |
        (1 << CGEventType.keyUp.rawValue) |
        (1 << CGEventType.scrollWheel.rawValue) |
        (1 << CGEventType.flagsChanged.rawValue)
    )
    
    var tapRef: CFMachPort? = nil
    
    tapRef = CGEvent.tapCreate(
        tap: .cgSessionEventTap,
        place: .headInsertEventTap,
        options: .listenOnly,
        eventsOfInterest: eventMask,
        callback: eventCallback,
        userInfo: &tapRef
    )
    
    guard let eventTap = tapRef else {
        let errorMsg = "{\"error\": \"Failed to create event tap. Accessibility permissions may not be granted.\"}"
        FileHandle.standardError.write(errorMsg.data(using: .utf8)!)
        exit(1)
    }
    
    let runLoopSource = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, eventTap, 0)
    CFRunLoopAddSource(CFRunLoopGetCurrent(), runLoopSource, .commonModes)
    CGEvent.tapEnable(tap: eventTap, enable: true)
    
    // Signal ready
    let readyMsg = "{\"status\": \"recording\"}"
    print(readyMsg)
    fflush(stdout)
    
    lastEventTime = currentTimeMs()
    
    // Listen for stop command on stdin in background
    DispatchQueue.global().async {
        while let line = readLine() {
            if line.trimmingCharacters(in: .whitespacesAndNewlines) == "STOP" {
                DispatchQueue.main.async {
                    CFRunLoopStop(CFRunLoopGetCurrent())
                }
                break
            }
        }
    }
    
    CFRunLoopRun()
    
    let doneMsg = "{\"status\": \"stopped\"}"
    print(doneMsg)
    fflush(stdout)
}

// MARK: - Replay

func replayEvents(speedMultiplier: Double) {
    let decoder = JSONDecoder()
    
    // Read all events from stdin
    var events: [MacroEvent] = []
    while let line = readLine() {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed == "END" { break }
        if trimmed.isEmpty { continue }
        if let data = trimmed.data(using: .utf8),
           let event = try? decoder.decode(MacroEvent.self, from: data) {
            events.append(event)
        }
    }
    
    if events.isEmpty {
        let errorMsg = "{\"error\": \"No events to replay\"}"
        FileHandle.standardError.write(errorMsg.data(using: .utf8)!)
        exit(1)
    }
    
    let statusMsg = "{\"status\": \"playing\", \"totalEvents\": \(events.count)}"
    print(statusMsg)
    fflush(stdout)
    
    // Replay loop
    for (index, event) in events.enumerated() {
        // Apply speed multiplier to delay
        let delay = Double(event.dt) / speedMultiplier
        if delay > 0 {
            usleep(UInt32(delay * 1000)) // ms to us
        }
        
        switch event.type {
        case "mouseMove":
            guard let x = event.x, let y = event.y else { continue }
            let point = CGPoint(x: x, y: y)
            if let moveEvent = CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: point, mouseButton: .left) {
                moveEvent.post(tap: .cghidEventTap)
            }
            
        case "mouseDown":
            guard let x = event.x, let y = event.y else { continue }
            let point = CGPoint(x: x, y: y)
            let mouseType: CGEventType = event.button == "right" ? .rightMouseDown : .leftMouseDown
            let mouseButton: CGMouseButton = event.button == "right" ? .right : .left
            if let clickEvent = CGEvent(mouseEventSource: nil, mouseType: mouseType, mouseCursorPosition: point, mouseButton: mouseButton) {
                clickEvent.post(tap: .cghidEventTap)
            }
            
        case "mouseUp":
            guard let x = event.x, let y = event.y else { continue }
            let point = CGPoint(x: x, y: y)
            let mouseType: CGEventType = event.button == "right" ? .rightMouseUp : .leftMouseUp
            let mouseButton: CGMouseButton = event.button == "right" ? .right : .left
            if let clickEvent = CGEvent(mouseEventSource: nil, mouseType: mouseType, mouseCursorPosition: point, mouseButton: mouseButton) {
                clickEvent.post(tap: .cghidEventTap)
            }
            
        case "keyDown":
            guard let key = event.key else { continue }
            if let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(key), keyDown: true) {
                if let flags = event.flags {
                    keyEvent.flags = CGEventFlags(rawValue: flags)
                }
                keyEvent.post(tap: .cghidEventTap)
            }
            
        case "keyUp":
            guard let key = event.key else { continue }
            if let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(key), keyDown: false) {
                if let flags = event.flags {
                    keyEvent.flags = CGEventFlags(rawValue: flags)
                }
                keyEvent.post(tap: .cghidEventTap)
            }
            
        case "scrollWheel":
            guard let x = event.x, let y = event.y, let deltaY = event.deltaY else { continue }
            let point = CGPoint(x: x, y: y)
            if let scrollEvent = CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: Int32(deltaY), wheel2: 0, wheel3: 0) {
                scrollEvent.location = point
                scrollEvent.post(tap: .cghidEventTap)
            }
            
        case "flagsChanged":
            guard let key = event.key else { continue }
            if let keyEvent = CGEvent(keyboardEventSource: nil, virtualKey: CGKeyCode(key), keyDown: true) {
                if let flags = event.flags {
                    keyEvent.flags = CGEventFlags(rawValue: flags)
                }
                keyEvent.type = .flagsChanged
                keyEvent.post(tap: .cghidEventTap)
            }
            
        default:
            break
        }
        
        // Emit progress
        let progress = "{\"progress\": \(index + 1), \"total\": \(events.count)}"
        print(progress)
        fflush(stdout)
    }
    
    let doneMsg = "{\"status\": \"done\"}"
    print(doneMsg)
    fflush(stdout)
}

// MARK: - Main

let args = CommandLine.arguments

if args.count < 2 {
    let usage = """
    Usage: MacroHelper <command> [options]
    Commands:
      --record                Start recording events (send STOP to stdin to stop)
      --replay [speed]        Replay events from stdin (speed: 1.0 = normal)
      --check-permissions     Check if accessibility permissions are granted
    """
    FileHandle.standardError.write(usage.data(using: .utf8)!)
    exit(1)
}

let command = args[1]

switch command {
case "--check-permissions":
    let trusted = checkPermissions()
    let result = "{\"accessibilityEnabled\": \(trusted)}"
    print(result)
    fflush(stdout)
    
case "--record":
    if !checkPermissions() {
        let errorMsg = "{\"error\": \"Accessibility permissions not granted. Please enable in System Settings > Privacy & Security > Accessibility.\"}"
        print(errorMsg)
        fflush(stdout)
        exit(1)
    }
    startRecording()
    
case "--replay":
    if !checkPermissions() {
        let errorMsg = "{\"error\": \"Accessibility permissions not granted. Please enable in System Settings > Privacy & Security > Accessibility.\"}"
        print(errorMsg)
        fflush(stdout)
        exit(1)
    }
    let speed = args.count > 2 ? (Double(args[2]) ?? 1.0) : 1.0
    replayEvents(speedMultiplier: speed)
    
default:
    let errorMsg = "{\"error\": \"Unknown command: \(command)\"}"
    FileHandle.standardError.write(errorMsg.data(using: .utf8)!)
    exit(1)
}
