# AI Device Control

The AI can only act on a device after you have seen the **permission notice** and pressed **ALLOW**. Nothing runs before that. Open **AI CONTROL** in Quick Access (or say "device control") to see, change or revoke permissions. Say **"stop control"** to revoke everything.

## What the notice lets you choose
- Which powers to give: apps and links, screen control, system controls, clipboard and location (per device).
- How long: until you close the app, ask before every action, or always until you revoke.
- Every action is written to the Activity log.

## What works where

| Device | Works |
|---|---|
| Phone or PC, browser / installed PWA | Open apps and links, prepare calls and texts, flashlight, vibrate, keep awake, clipboard, location |
| Android with the Optimus Prime app (native bridge + Accessibility) | Everything above, plus tap, type, scroll, back / home / recents, read the screen, notifications, quick settings, lock, screenshot |
| Another computer running `agent/jarvis-agent.js` | Open apps and links, lock, volume, media, notices |
| Smart-home hub or any device with an HTTP endpoint | Link it with the same address + token contract below |

A web page cannot tap or type inside other apps, and iOS does not allow it at all. That is an operating system rule, not something this page can switch on.

## Voice and text commands
`open WhatsApp`, `go back`, `go home`, `scroll down`, `tap Send`, `type hello`, `open notifications`, `lock the screen`, `take a screenshot`, `flashlight on`, `copy <text>`, `call 0917...`
Other devices: `on laptop, open chrome`, `on laptop, lock`, `on laptop, volume down`
Let the AI plan it: `AI control: open YouTube and search for lo-fi music`. A red **STOP** bar shows while it works.
In normal chat the AI can also add actions to its reply. They go through the same permission notice.

## Android app: what the web page expects from `JarvisNative`
The page calls `JarvisNative.a11y(action, arg)` and expects the string `ok`, `off` (service not enabled), `unsupported`, or `fail`. For `read` it expects the screen text.

Already used by the page: `back`, `home`, `recents`, `up`, `down`, `click`, `type`.
New in this version: `longpress`, `notifications`, `quicksettings`, `lock`, `screenshot`, `power`, `read`.

```kotlin
// inside your AccessibilityService (accessibility_service_config.xml needs
// android:canRetrieveWindowContent="true" and android:canPerformGestures="true")
fun perform(action: String, arg: String): String {
    fun g(a: Int) = if (performGlobalAction(a)) "ok" else "fail"
    fun find(t: String) = rootInActiveWindow?.findAccessibilityNodeInfosByText(t)?.firstOrNull()
    fun up(n: AccessibilityNodeInfo?, ok: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
        var c = n; while (c != null && !ok(c)) c = c.parent; return c
    }
    return when (action) {
        "back" -> g(GLOBAL_ACTION_BACK)
        "home" -> g(GLOBAL_ACTION_HOME)
        "recents" -> g(GLOBAL_ACTION_RECENTS)
        "notifications" -> g(GLOBAL_ACTION_NOTIFICATIONS)
        "quicksettings" -> g(GLOBAL_ACTION_QUICK_SETTINGS)
        "power" -> g(GLOBAL_ACTION_POWER_DIALOG)
        "lock" -> if (Build.VERSION.SDK_INT >= 28) g(GLOBAL_ACTION_LOCK_SCREEN) else "unsupported"
        "screenshot" -> if (Build.VERSION.SDK_INT >= 28) g(GLOBAL_ACTION_TAKE_SCREENSHOT) else "unsupported"
        "click", "longpress" -> {
            val n = up(find(arg)) { it.isClickable }
            val act = if (action == "click") AccessibilityNodeInfo.ACTION_CLICK else AccessibilityNodeInfo.ACTION_LONG_CLICK
            if (n?.performAction(act) == true) "ok" else "fail"
        }
        "type" -> {
            val f = rootInActiveWindow?.findFocus(AccessibilityNodeInfo.FOCUS_INPUT)
            val b = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, arg) }
            if (f?.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b) == true) "ok" else "fail"
        }
        "up", "down" -> {
            val n = up(rootInActiveWindow) { it.isScrollable } ?: return "fail"
            val a = if (action == "down") AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
            if (n.performAction(a)) "ok" else "fail"
        }
        "read" -> {
            val sb = StringBuilder()
            fun walk(n: AccessibilityNodeInfo?) {
                if (n == null || sb.length > 2000) return
                n.text?.let { sb.append(it).append('\n') }
                for (i in 0 until n.childCount) walk(n.getChild(i))
            }
            walk(rootInActiveWindow); sb.toString().ifBlank { "fail" }
        }
        else -> "unsupported"
    }
}
// In your @JavascriptInterface: return if (service == null) "off" else service.perform(action, arg)
```

## Linking another computer
1. On that computer: `node agent/jarvis-agent.js` (Node 16+). It prints an address and a token.
2. In the app: AI CONTROL → + LINK ANOTHER DEVICE → enter name, address, token.
3. Press ALLOW on that device card. The agent will also ask for approval in its own window the first time.

The agent listens on your local network. A page served over `https://` cannot call an `http://` address; use the installed app or serve both over the same scheme. Apps the agent may open are listed in `~/.jarvis-agent.json` under `"apps"`.

### Contract for any other device (smart home, Tasker, a server)
`POST {address}/command` with header `Authorization: Bearer <token>` and body `{"action":"open_app|open_url|notify|lock|volume_up|volume_down|mute|play_pause|next|prev|ping","arg":"..."}`. Reply `{"ok":true|false,"msg":"..."}`. Answer `OPTIONS` with CORS headers.

## Minimise to a bubble while the AI works
When the AI starts using this device (a voice or typed command, or `AI control: ...`), the page fades out and a small pulsing **bubble** shows what it is doing. Tap the bubble for **STOP** or **OPEN OPTIMUS PRIME**; drag it anywhere. The page returns about 2 seconds after the last action. Turn it off in AI CONTROL → "Minimise this page to a bubble".

A web page cannot shrink its own window or float over other apps. In a browser or PWA the bubble sits on a blank page. For a real bubble over other apps, the Android wrapper can implement these optional calls, which the page invokes if they exist:
- `JarvisNative.minimize()` sends the app to the background (for example `moveTaskToBack(true)`).
- `JarvisNative.showBubble(label)` shows a floating overlay (needs the "display over other apps" permission and a `TYPE_APPLICATION_OVERLAY` window). Tapping it should call `window.JarvisDevice.open()` to come back.
- `JarvisNative.hideBubble()` removes the overlay.

## Finger control gestures
Press **FINGER CONTROL**, then **START**. A short animated tutorial shows first (tick "Huwag ipakita ulit" to skip it next time; **HOW?** in the panel replays it).

| Gesture | What it does |
|---|---|
| Thumb + index pinch | Select / press. Hold on a slider or the globe to drag. |
| Thumb + index + middle together | Grab a file or 3D design, move it, drop it on a folder to move the file. |
| Two open hands, spread or close | Zoom the workspace and the 3D stage. |
| Thumb + pinky pinch | Toggle voice mic. |
| Index + middle up | Scroll. |
| Four fingers, swipe | Back / apps. |
| Closed fist | Pause the cursor. |

Each hand grabs on its own, so two hands can move two different files into two different folders at once. The WORKSPACE button in the finger panel opens the folders and the 3D stage.
