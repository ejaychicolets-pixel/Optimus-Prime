# Sound effects

| Sound | File | Plays when |
|---|---|---|
| Futuristic transition sweep | sounds/sfx-wake.wav | "Wake up" boot sequence, finger tracking starts |
| Retro confirmation tone | sounds/sfx-confirm.wav | Mic starts listening, ALLOW on a permission notice, note / task / reminder saved |
| Sci-fi positive notification | sounds/sfx-notify.wav | The AI answers, a reminder is due (twice) |
| Technology computer calculations | sounds/sfx-thinking.wav | The AI is processing (starts after 0.4 s, loops, fades out when the answer arrives) |
| User interface zoom out | sounds/sfx-close.wav | Settings / panels close, mic stopped by you, DENY, STOP, REVOKE, finger tracking off |

Turn them off in Settings > "Sound effects". The code is in `sfx.js`; change the mapping or volumes at the top of that file.
Silence at the start and end of each original file was trimmed so the sound lines up with the action.
