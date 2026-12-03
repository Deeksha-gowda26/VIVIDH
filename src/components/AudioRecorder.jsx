import React, { useState, useEffect, useRef } from 'react';
import { Mic, Square, Loader, AlertCircle } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Page language -> browser speech code + translation code
const LANG_CONFIG = {
  kannada: { speech: 'kn-IN', code: 'kn', label: 'Kannada' },
  tamil:   { speech: 'ta-IN', code: 'ta', label: 'Tamil' }
};

// Browser speech-to-text (works in Chrome / Edge, needs internet)
const SpeechRecognition = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

// Build a short title + full description from the English text
const buildListing = (english) => {
  const clean = english.replace(/\s+/g, ' ').trim();
  const firstSentence = clean.split(/(?<=[.!?])\s/)[0];
  let title = firstSentence.split(' ').slice(0, 8).join(' ').replace(/[.,!?;:]+$/, '');
  title = title.replace(/\b\w/g, c => c.toUpperCase());
  let description = clean.charAt(0).toUpperCase() + clean.slice(1);
  if (!/[.!?]$/.test(description)) description += '.';
  return { title, description };
};

export default function AudioRecorder({ onRecordingComplete, language = 'kannada' }) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [liveText, setLiveText] = useState('');
  const [error, setError] = useState('');

  const recognitionRef = useRef(null);
  const committedTextRef = useRef('');    // text from earlier listening sessions (Chrome restarts after pauses)
  const sessionTextRef = useRef('');      // text of the current session (final + not-yet-final words)
  const keepListeningRef = useRef(false); // true while the user hasn't pressed stop
  const stopResolverRef = useRef(null);   // lets "stop" wait until Chrome has delivered the last words

  const lang = LANG_CONFIG[language] || LANG_CONFIG.kannada;

  useEffect(() => {
    let interval;
    if (isRecording) {
      interval = setInterval(() => setRecordingTime(prev => prev + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  // Stop the mic if the user leaves the page
  useEffect(() => () => {
    keepListeningRef.current = false;
    recognitionRef.current?.abort();
  }, []);

  const fullText = () => (committedTextRef.current + ' ' + sessionTextRef.current).replace(/\s+/g, ' ').trim();

  const handleStartRecording = () => {
    setError('');
    if (!SpeechRecognition) {
      setError('Voice input is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = lang.speech;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      // Rebuild this session's text from ALL results, including words Chrome hasn't finalised yet.
      let text = '';
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript + ' ';
      }
      sessionTextRef.current = text;
      setLiveText(fullText());
    };

    recognition.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return; // silence: keep going
      const messages = {
        'not-allowed': 'Microphone permission was blocked. Click the 🔒 icon in the address bar, allow Microphone, and try again.',
        'audio-capture': 'No microphone found. Please connect a microphone.',
        'network': 'Speech service needs internet. Please check your connection.',
        'language-not-supported': `${lang.label} speech is not supported in this browser.`
      };
      setError(messages[event.error] || `Speech recognition error: ${event.error}`);
      keepListeningRef.current = false;
      setIsRecording(false);
    };

    recognition.onend = () => {
      // Session finished: keep everything heard so far, including unfinished words
      committedTextRef.current = fullText();
      sessionTextRef.current = '';

      if (keepListeningRef.current) {
        // Chrome stops by itself after a pause - restart so long descriptions keep recording
        try { recognition.start(); } catch { /* already started */ }
      } else if (stopResolverRef.current) {
        stopResolverRef.current();
        stopResolverRef.current = null;
      }
    };

    committedTextRef.current = '';
    sessionTextRef.current = '';
    setLiveText('');
    setRecordingTime(0);
    keepListeningRef.current = true;
    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const handleStopRecording = async () => {
    keepListeningRef.current = false;
    setIsRecording(false);

    // Copy of exactly what the user saw on screen at the moment they pressed stop
    const seenBeforeStop = fullText();

    // Wait until Chrome sends the last words (onend), max 3 seconds
    await new Promise(resolve => {
      stopResolverRef.current = resolve;
      recognitionRef.current?.stop();
      setTimeout(resolve, 3000);
    });

    // When stopped, Chrome often sends a SHORTER "final" version of the last sentence.
    // Use whichever is longer so no words that were shown on screen get lost.
    const afterStop = fullText();
    const spoken = afterStop.length >= seenBeforeStop.length ? afterStop : seenBeforeStop;

    if (!spoken) {
      setError(`We couldn't hear anything. Please tap the mic and speak in ${lang.label} again.`);
      return;
    }

    setIsProcessing(true);
    try {
      const response = await fetch(`${API_BASE_URL}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: spoken, source: lang.code })
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message);

      const { title, description } = buildListing(data.translated);
      onRecordingComplete({
        title,
        description,
        originalText: spoken,
        originalLanguage: lang.label,
        originalAudioLength: recordingTime
      });
    } catch (err) {
      console.error('Translation error:', err);
      setError('Could not translate to English: ' + (err.message || 'server not reachable') +
        '. Make sure the backend (node server.js) is running.');
    } finally {
      setIsProcessing(false);
    }
  };

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (isProcessing) {
    return (
      <div className="flex-col items-center justify-center" style={{ padding: '2rem', textAlign: 'center', background: 'var(--color-surface)', borderRadius: 'var(--radius-lg)', border: '2px dashed var(--color-primary)' }}>
        <Loader size={48} className="spin" color="var(--color-primary)" style={{ marginBottom: '1rem' }} />
        <h3 style={{ color: 'var(--color-primary)' }}>GenAI is transcribing...</h3>
        <p className="text-muted">Translating your local language into an English listing.</p>
        <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{
      padding: '2rem',
      background: isRecording ? 'rgba(230, 57, 70, 0.05)' : 'var(--color-surface)',
      borderRadius: 'var(--radius-lg)',
      border: `2px dashed ${isRecording ? 'var(--color-danger)' : '#cbd5e1'}`,
      textAlign: 'center',
      transition: 'all var(--transition-normal)'
    }}>
      {!isRecording ? (
        <>
          <div className="animated-border" style={{ width: '100px', height: '100px', margin: '0 auto 1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }}>
            <button
              onClick={handleStartRecording}
              style={{ background: 'var(--color-danger)', color: 'white', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 30px rgba(230, 57, 70, 0.6)', position: 'relative', zIndex: 10 }}
            >
              <Mic size={36} />
            </button>
          </div>
          <h3 style={{ marginBottom: '0.5rem' }}>Speak to Describe</h3>
          <p className="text-muted">Tap to record your product details in {lang.label}.</p>
        </>
      ) : (
        <>
          <button
            onClick={handleStopRecording}
            style={{ background: 'var(--color-text-dark)', color: 'white', width: '80px', height: '80px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', animation: 'pulse 1.5s infinite' }}
          >
            <Square size={32} fill="white" />
          </button>
          <h3 style={{ marginBottom: '0.5rem', color: 'var(--color-danger)' }}>Recording...</h3>
          <p style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>{formatTime(recordingTime)}</p>
          <p style={{ marginTop: '1rem', fontSize: '1.1rem', minHeight: '1.5rem' }}>
            {liveText || <span className="text-muted">Start speaking...</span>}
          </p>
          <style>{`
            @keyframes pulse {
              0% { box-shadow: 0 0 0 0 rgba(230, 57, 70, 0.7); }
              70% { box-shadow: 0 0 0 20px rgba(230, 57, 70, 0); }
              100% { box-shadow: 0 0 0 0 rgba(230, 57, 70, 0); }
            }
          `}</style>
        </>
      )}

      {error && (
        <div style={{ marginTop: '1.5rem', padding: '0.75rem 1rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', color: '#dc2626', display: 'flex', gap: '0.5rem', alignItems: 'flex-start', textAlign: 'left' }}>
          <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} /> <span>{error}</span>
        </div>
      )}
    </div>
  );
}