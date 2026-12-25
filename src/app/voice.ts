"use client";
// Voice ordering with the browser's own speech: Web Speech recognition in, speech synthesis out.
// Nothing leaves the browser except the recognised text, which goes to Genie like a typed message.
// Chrome, Edge and Safari support recognition; elsewhere the mic button is hidden and typing still works.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useRef, useState } from "react";

// Indian English understands Indian dish names and Hinglish written in English letters.
const LANG = "en-IN";

function recognizer(): any {
  if (typeof window === "undefined") return null;
  const R = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  return R ? new R() : null;
}

// Speech reads markdown and emoji aloud literally, so keep only the words.
export function speakable(text: string) {
  return text
    .replace(/\[ids for tool calls:[^\]]*\]/g, "")
    .replace(/[*_`#>|]/g, "")
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/₹\s?(\d+)/g, "$1 rupees")
    .replace(/\s+/g, " ")
    .trim();
}

// listen(): fills the box with words as they are heard (onWords), then sends the final sentence (onDone).
export function useVoice(onWords: (text: string) => void, onDone: (text: string) => void) {
  const [canListen, setCanListen] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const rec = useRef<any>(null);
  const done = useRef(onDone);
  const words = useRef(onWords);
  done.current = onDone; words.current = onWords;

  useEffect(() => {
    setCanListen(!!recognizer());
    setSpeakReplies(localStorage.getItem("genie-voice") === "on");
    return () => { rec.current?.abort(); window.speechSynthesis?.cancel(); };
  }, []);

  const toggleSpeak = useCallback(() => setSpeakReplies((on) => {
    localStorage.setItem("genie-voice", on ? "off" : "on");
    if (on) window.speechSynthesis?.cancel();
    return !on;
  }), []);

  const speak = useCallback((text: string) => {
    const synth = window.speechSynthesis;
    const words = speakable(text);
    if (!synth || !words) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(words);
    const hindi = /[\u0900-\u097F]/.test(words);
    u.lang = hindi ? "hi-IN" : LANG;
    u.voice = synth.getVoices().find((v) => v.lang === u.lang) ?? null;
    u.onstart = () => setSpeaking(true);
    u.onend = u.onerror = () => setSpeaking(false);
    synth.speak(u);
  }, []);

  const stopSpeaking = useCallback(() => { window.speechSynthesis?.cancel(); setSpeaking(false); }, []);

  const listen = useCallback(() => {
    if (listening) { rec.current?.stop(); return; }
    const r = recognizer();
    if (!r) return;
    stopSpeaking();
    // Talking to Genie means they want to hear it back.
    setSpeakReplies(true); localStorage.setItem("genie-voice", "on");
    r.lang = LANG; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let heard = "";
    r.onresult = (e: any) => {
      // "2,450" → "2450", so a spoken "yes 2450" confirms a high-value order like the typed form.
      heard = Array.from(e.results as ArrayLike<any>).map((x) => x[0].transcript).join(" ").replace(/(\d),(?=\d)/g, "$1").trim();
      words.current(heard);
    };
    r.onend = () => { setListening(false); rec.current = null; if (heard) done.current(heard); };
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }, [listening, stopSpeaking]);

  return { canListen, listening, listen, speaking, speak, stopSpeaking, speakReplies, toggleSpeak };
}
