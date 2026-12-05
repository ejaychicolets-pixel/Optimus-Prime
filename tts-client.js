/* Browser helper: speak(text) asks the server for audio and plays it.
   Usage:  await window.TTS.speak("Hello, I am Optimus Prime.");
   The API key and voice ID never reach the browser. */
(function () {
  if (window.TTS) return;

  var current = null;

  function stop() {
    if (current) {
      try { current.pause(); } catch (e) {}
      if (current.src && current.src.indexOf("blob:") === 0) URL.revokeObjectURL(current.src);
      current = null;
    }
  }

  async function speak(text) {
    text = String(text || "").trim();
    if (!text) return false;
    stop();
    try {
      var res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: text })
      });
      if (!res.ok) return false;
      var blob = await res.blob();
      var url = URL.createObjectURL(blob);
      var audio = new Audio(url);
      current = audio;
      audio.onended = function () { URL.revokeObjectURL(url); if (current === audio) current = null; };
      await audio.play();   // may be blocked until the user has tapped the page once
      return true;
    } catch (e) {
      return false;
    }
  }

  window.TTS = { speak: speak, stop: stop };
})();
