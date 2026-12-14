/* A pretend speech recognizer, for trying voice practice without a microphone (tests/voice-sim.html).
   It replaces the browser's SpeechRecognition, and you drive it from the browser console:

     fakeSpeech.say('the quick brown fox')        speak these words: interim guesses, then final
     fakeSpeech.say('the quick', { final: false }) only an interim guess (it may change)
     fakeSpeech.say('quick', { wordsPerEvent: 1, gapMs: 300 })   one word at a time, 300 ms apart
     fakeSpeech.silence()                          the browser ends the session (like after a long silence)
     fakeSpeech.error('not-allowed')               the browser reports an error
     fakeSpeech.log                                what the app asked the recognizer to do

   Open voice-sim.html?nospeech to see the app in a browser without speech recognition (like Firefox).
   Open voice-sim.html?local=downloadable (or available, unavailable) for a browser that can recognize
   on the device (Private mode), with the speech model in that state. install() takes 1 s.
*/
(function () {
  if (location.search.includes('nospeech')) {
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;
    return;
  }
  const log = [];
  let current = null;
  const localParam = (location.search.match(/local=(\w+)/) || [])[1];
  let localState = localParam || null;

  class FakeRecognition {
    constructor() {
      this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
      this.results = [];   // like SpeechRecognitionResultList: [{ isFinal, 0: { transcript }, length: 1 }]
      this.running = false;
    }
    start() {
      if (this.running) throw new DOMException('already started', 'InvalidStateError');
      this.running = true; current = this;
      log.push(`start ${this.lang}${this.processLocally ? ' (on device)' : ''}`);
      // On the device without the speech model: the browser refuses
      if (this.processLocally && localState !== 'available') {
        setTimeout(() => { if (this.onerror) this.onerror({ error: 'service-not-allowed' }); this.finish(); }, 20);
        return;
      }
      setTimeout(() => this.onstart && this.onstart(), 20);
    }
    stop() {
      log.push('stop');
      // Like Chrome: the last interim guess becomes final, then the session ends
      const last = this.results[this.results.length - 1];
      if (last && !last.isFinal) { last.isFinal = true; this.emit(this.results.length - 1); }
      this.finish();
    }
    abort() { log.push('abort'); this.finish(); }
    finish() {
      if (!this.running) return;
      this.running = false;
      if (current === this) current = null;
      setTimeout(() => this.onend && this.onend(), 20);
    }
    emit(resultIndex) { if (this.onresult) this.onresult({ resultIndex, results: this.results }); }
    // Replace the trailing interim result with `text`, final or not
    set(text, isFinal) {
      const last = this.results[this.results.length - 1];
      const idx = last && !last.isFinal ? this.results.length - 1 : this.results.length;
      this.results[idx] = { isFinal, 0: { transcript: text }, length: 1 };
      this.emit(idx);
    }
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  if (localState) {
    FakeRecognition.available = async ({ langs }) => { log.push(`available ${langs}`); return localState; };
    FakeRecognition.install = async ({ langs }) => {
      log.push(`install ${langs}`);
      if (localState === 'unavailable') return false;
      await wait(1000);
      localState = 'available';
      return true;
    };
  }
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
  window.fakeSpeech = {
    log,
    get listening() { return !!current; },
    // Speak `text`: the words come in as growing interim guesses, then (by default) as one final result
    async say(text, { final = true, wordsPerEvent = 2, gapMs = 120 } = {}) {
      const words = text.split(/\s+/).filter(Boolean);
      for (let n = wordsPerEvent; n < words.length + wordsPerEvent; n += wordsPerEvent) {
        if (!current) return 'not listening';
        current.set(words.slice(0, Math.min(n, words.length)).join(' '), false);
        await wait(gapMs);
      }
      if (final && current) current.set(words.join(' '), true);
      return 'ok';
    },
    silence() { if (current) { log.push('session ended by the browser'); current.finish(); } },
    error(code) {
      if (!current) return;
      const rec = current;
      if (rec.onerror) rec.onerror({ error: code });
      rec.finish();
    },
  };
})();
