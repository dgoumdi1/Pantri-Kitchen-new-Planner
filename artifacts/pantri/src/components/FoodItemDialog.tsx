import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Mic, Pause, PenLine, Play, ReceiptText, Square, X } from 'lucide-react';
import { useAnalyzeKitchenImage, useInterpretVoiceIngredientAudio, useInterpretVoiceIngredients, type KitchenImageAnalysis, type VoiceIngredientSuggestion } from '@workspace/api-client-react';
import type { FoodCategory, FoodItem, Location } from '../lib/types';

type Props = { item?: FoodItem; onClose: () => void; onSave: (item: Omit<FoodItem, 'id'>) => void | Promise<void>; onSaveMany?: (items: Omit<FoodItem, 'id'>[]) => void | Promise<void> };
type Values = { name: string; quantity: string; unit: string; location: Location; expirationDate: string };
type ReceiptDraft = KitchenImageAnalysis['items'][number];
type SpeechRecognitionEventLike = Event & { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

const categories: FoodCategory[] = ['Fruit', 'Vegetable', 'Dairy', 'Meat', 'Seafood', 'Grains', 'Bakery', 'Frozen', 'Condiment', 'Beverage', 'Snack', 'Other'];

export function FoodItemDialog({ item, onClose, onSave, onSaveMany }: Props) {
  const [values, setValues] = useState<Values>({
    name: item?.name ?? '',
    quantity: item ? String(item.quantity) : '',
    unit: item?.unit ?? 'pieces',
    location: item?.location ?? 'Pantry',
    expirationDate: item?.expirationDate ?? '',
  });
  const [error, setError] = useState('');
  const [manualSaving, setManualSaving] = useState(false);
  const [addMode, setAddMode] = useState<'choose' | 'voice' | 'manual' | 'receipt'>(item ? 'manual' : 'choose');
  const [receiptConsent, setReceiptConsent] = useState(false);
  const [scanMode, setScanMode] = useState<'receipt' | 'food_photo'>('receipt');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptDrafts, setReceiptDrafts] = useState<ReceiptDraft[]>([]);
  const [receiptError, setReceiptError] = useState('');
  const [receiptSaving, setReceiptSaving] = useState(false);
  const receiptFileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [liveSpeechSupported] = useState(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
  const [voiceSupported] = useState(() => Boolean(
    window.SpeechRecognition ||
    window.webkitSpeechRecognition ||
    (typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof window.MediaRecorder !== 'undefined'),
  ));
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'requesting' | 'listening' | 'stopped'>('idle');
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [suggestions, setSuggestions] = useState<(VoiceIngredientSuggestion & { id: string })[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [voiceSaving, setVoiceSaving] = useState(false);
  const [audioRecording, setAudioRecording] = useState<Blob | null>(null);
  const [recordingDurationSeconds, setRecordingDurationSeconds] = useState(0);
  const [playbackSeconds, setPlaybackSeconds] = useState(0);
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const [audioUrl, setAudioUrl] = useState('');
  const audioPlayerRef = useRef<HTMLAudioElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef<number | null>(null);
  const discardedRecordersRef = useRef(new WeakSet<MediaRecorder>());
  const interpretVoice = useInterpretVoiceIngredients();
  const interpretVoiceAudio = useInterpretVoiceIngredientAudio();
  const analyzeReceipt = useAnalyzeKitchenImage();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeAndStop(); };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopRecognition(false, true);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [onClose, audioUrl]);

  useEffect(() => {
    if (voiceStatus !== 'listening' || recorderRef.current?.state !== 'recording') return;
    const timer = window.setInterval(() => {
      const startedAt = recordingStartedAtRef.current;
      if (startedAt !== null) setRecordingDurationSeconds(Math.floor((performance.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [voiceStatus]);

  const stopRecognition = (updateStatus = true, discardRecording = false) => {
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    const recorder = recorderRef.current;
    if (recorder && discardRecording) discardedRecordersRef.current.add(recorder);
    if (recorder?.state === 'recording') {
      recorder.stop();
    } else {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (updateStatus) setVoiceStatus('stopped');
  };
  const closeAndStop = () => { stopRecognition(false, true); onClose(); };

  const startRecognition = async () => {
    if (!voiceSupported || voiceStatus === 'requesting' || voiceStatus === 'listening') return;
    setVoiceError('');
    setSuggestions([]);
    setConfirmed(false);
    setVoiceStatus('requesting');
    setAudioRecording(null);
    setRecordingDurationSeconds(0);
    setPlaybackSeconds(0);
    setAudioIsPlaying(false);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl('');
    setTranscript('');
    transcriptRef.current = '';

    if (navigator.mediaDevices?.getUserMedia && typeof window.MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        audioChunksRef.current = [];
        const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/wav'];
        const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type));
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        recorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) audioChunksRef.current.push(event.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          audioChunksRef.current = [];
          const startedAt = recordingStartedAtRef.current;
          recordingStartedAtRef.current = null;
          if (startedAt !== null) {
            setRecordingDurationSeconds(Math.max(1, Math.ceil((performance.now() - startedAt) / 1000)));
          }
          recorderRef.current = null;
          stream.getTracks().forEach((track) => track.stop());
          if (streamRef.current === stream) streamRef.current = null;
          if (discardedRecordersRef.current.has(recorder)) return;
          if (blob.size > 5 * 1024 * 1024) {
            setVoiceError('The recording is larger than 5 MB. Record a shorter ingredient list and try again.');
            setAudioRecording(null);
            return;
          }
          setAudioRecording(blob);
          setAudioUrl(URL.createObjectURL(blob));
        };
        recorder.start(1000);
        recordingStartedAtRef.current = performance.now();
        setVoiceStatus('listening');
      } catch (error) {
        const name = error instanceof DOMException ? error.name : '';
        const message = name === 'NotAllowedError' || name === 'SecurityError'
          ? 'Microphone permission was denied. Allow microphone access for this site, or use manual entry.'
          : name === 'NotFoundError' || name === 'DevicesNotFoundError'
            ? 'No microphone is available. Connect or enable a microphone, or use manual entry.'
            : 'Could not start microphone recording. Check microphone access and try again, or use manual entry.';
        setVoiceError(message);
        setVoiceStatus('idle');
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        // A failed MediaRecorder setup must not prevent SpeechRecognition from
        // starting. Some browsers expose speech recognition but deny or omit
        // MediaRecorder microphone capture.
        if (!liveSpeechSupported) return;
        setVoiceError('Audio recording could not start. Trying live browser transcription…');
      }
    }

    const Constructor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (Constructor) {
      const recognition = new Constructor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';
      recognition.onresult = (event) => {
        let next = '';
        for (let index = 0; index < event.results.length; index += 1) {
          next += `${event.results[index][0].transcript} `;
        }
        transcriptRef.current = next.trim();
        setTranscript(transcriptRef.current);
      };
      recognition.onerror = (event) => {
        const recording = recorderRef.current?.state === 'recording';
        const messages: Record<string, string> = {
          'not-allowed': 'Speech recognition permission was denied. The microphone recording can continue; the transcript is sent only if you choose Pantri AI.',
          'service-not-allowed': 'The browser transcript service is unavailable. The microphone recording can continue and be interpreted by Pantri AI when you choose.',
          'no-speech': 'No transcript was detected. The microphone recording can continue; stop it and choose Pantri AI to interpret the recording.',
          'audio-capture': 'Browser transcription could not access the microphone. Check microphone access; recording may still be available.',
          'network': 'Browser speech-to-text is unavailable here. Your microphone recording is still active; stop it, then choose “Interpret recording with Pantri AI.”',
          'aborted': 'Browser speech recognition stopped.',
        };
        setVoiceError(messages[event.error] ?? 'Browser speech recognition failed. If recording is active, stop it and send it to Pantri AI, or enter items manually.');
        recognitionRef.current = null;
        if (!recording) setVoiceStatus('idle');
      };
      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          if (recorderRef.current?.state !== 'recording') setVoiceStatus('stopped');
        }
      };
      recognitionRef.current = recognition;
      try {
        recognition.start();
        if (!recorderRef.current) setVoiceError('');
        if (!recorderRef.current) setVoiceStatus('listening');
      } catch {
        recognitionRef.current = null;
        if (recorderRef.current?.state === 'recording') {
          setVoiceError('Browser speech-to-text could not start, but the microphone recording is active. Stop it to send the recording to Pantri AI.');
        } else {
          setVoiceStatus('idle');
          setVoiceError('Speech recognition could not start. Use manual entry or try again.');
        }
      }
    } else if (!recorderRef.current) {
      setVoiceStatus('idle');
      setVoiceError('Voice recording is not supported in this browser. You can enter ingredients manually.');
    } else {
      setVoiceStatus('listening');
    }
  };

  const update = (key: keyof Values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!values.name.trim()) { setError('Please add a food name.'); return; }
    if (!values.quantity || Number(values.quantity) <= 0) { setError('Quantity must be greater than zero.'); return; }
    setManualSaving(true);
    setError('');
    try {
      await onSave({ name: values.name.trim(), quantity: Number(values.quantity), unit: values.unit, location: values.location, expirationDate: values.expirationDate });
    } catch (cause) {
      setError(cause instanceof Error ? `Could not save inventory: ${cause.message}` : 'Could not save this item. Please retry.');
    } finally {
      setManualSaving(false);
    }
  };

  const chooseImage = (mode: 'receipt' | 'food_photo', camera: boolean) => {
    setAddMode('receipt');
    setScanMode(mode);
    setReceiptError('');
    setReceiptFile(null);
    setReceiptDrafts([]);
    (camera ? cameraInput : receiptFileInput).current?.click();
  };
  const analyzeSelectedImage = () => {
    if (!receiptFile || !receiptConsent || analyzeReceipt.isPending) return;
    setReceiptError('');
    const reader = new FileReader();
    reader.onerror = () => setReceiptError('The receipt image could not be read. Try another image.');
    reader.onload = () => {
      const imageBase64 = String(reader.result).split(',')[1] ?? '';
      if (!imageBase64) { setReceiptError('The receipt image could not be read. Try another image.'); return; }
      analyzeReceipt.mutate({ data: { imageBase64, mimeType: receiptFile.type as 'image/jpeg' | 'image/png' | 'image/webp', mode: scanMode } }, {
        onSuccess: (analysis) => {
          setReceiptDrafts(analysis.items);
          if (!analysis.items.length) setReceiptError('No food items could be read. Try a clearer photo or enter items manually.');
        },
        onError: (cause) => setReceiptError(cause instanceof Error ? cause.message : 'The receipt could not be analyzed. Try again or enter items manually.'),
      });
    };
    reader.readAsDataURL(receiptFile);
  };
  const saveReceiptItems = async () => {
    if (!onSaveMany || !receiptDrafts.length || receiptSaving) return;
    setReceiptSaving(true);
    setReceiptError('');
    try {
      await onSaveMany(receiptDrafts.map((draft) => ({ name: draft.name.trim(), quantity: Number(draft.quantity) || 1, unit: draft.unit.trim() || 'package', location: draft.location as Location, expirationDate: '' })));
    } catch (cause) {
      setReceiptError(cause instanceof Error ? `Could not save inventory: ${cause.message}` : 'Could not save these items. Please retry.');
    } finally {
      setReceiptSaving(false);
    }
  };
  const saveVoiceSuggestions = async () => {
    if (!onSaveMany || !confirmed || !suggestions.length || voiceSaving) return;
    setVoiceSaving(true);
    setVoiceError('');
    try {
      await onSaveMany(suggestions.map((suggestion) => ({
        name: suggestion.name.trim(), quantity: suggestion.quantity ?? 0, unit: suggestion.unit?.trim() ?? '',
        location: suggestion.location, expirationDate: '', category: suggestion.category,
      })));
      setConfirmed(false);
    } catch (cause) {
      setVoiceError(cause instanceof Error ? `Could not save inventory: ${cause.message}` : 'Could not save these items. Please retry.');
    } finally {
      setVoiceSaving(false);
    }
  };

  const interpretTranscript = async () => {
    const reviewed = transcript.trim();
    if (!reviewed || interpretVoice.isPending) return;
    stopRecognition(true);
    setVoiceError('');
    setConfirmed(false);
    interpretVoice.mutate({ data: { transcript: reviewed } }, {
      onSuccess: (analysis) => setSuggestions(analysis.items.map((item) => ({ ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }))),
      onError: () => setVoiceError('Pantri AI could not interpret the transcript. Keep the text and use manual entry, or try again.'),
    });
  };

  const interpretRecording = () => {
    if (!audioRecording || interpretVoiceAudio.isPending) return;
    setVoiceError('');
    setConfirmed(false);
    const reader = new FileReader();
    reader.onerror = () => setVoiceError('The recording could not be read. Try recording again or enter items manually.');
    reader.onload = () => {
      const base64 = String(reader.result).split(',')[1] ?? '';
      const mimeType = audioRecording.type.split(';')[0] as 'audio/webm' | 'audio/mp4' | 'audio/ogg' | 'audio/wav';
      if (!base64 || !['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'].includes(mimeType)) {
        setVoiceError('This browser created an unsupported recording format. Use typed entry or browser speech recognition instead.');
        return;
      }
      interpretVoiceAudio.mutate({ data: { audioBase64: base64, mimeType } }, {
        onSuccess: (analysis) => setSuggestions(analysis.items.map((suggestion) => ({ ...suggestion, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }))),
        onError: (error) => setVoiceError(error instanceof Error ? `Pantri AI could not interpret this recording: ${error.message}` : 'Pantri AI could not interpret this recording. Keep the recording and retry, or enter items manually.'),
      });
    };
    reader.readAsDataURL(audioRecording);
  };

  const localFallback = () => {
    const text = transcript.trim();
    if (!text) { setVoiceError('Enter or speak an ingredient name before using the local suggestion.'); return; }
    const lower = text.toLowerCase();
    const known: [RegExp, string, FoodCategory, Location][] = [
      [/rice|grain|oats/, 'Rice', 'Grains', 'Pantry'],
      [/milk|yogurt|cheese/, 'Milk', 'Dairy', 'Fridge'],
      [/frozen peas|peas/, 'Peas', 'Vegetable', 'Freezer'],
      [/bread/, 'Bread', 'Bakery', 'Pantry'],
      [/egg/, 'Eggs', 'Dairy', 'Fridge'],
    ];
    const match = known.find(([pattern]) => pattern.test(lower));
    if (!match) { setSuggestions([]); setVoiceError('No local suggestion matched. The transcript is kept for manual review.'); return; }
    const [, name, category, location] = match;
    setSuggestions([{ id: `${Date.now()}-local`, name, quantity: null, unit: null, category, location, clarificationNeeded: 'Local lookup only. Confirm the name, quantity, unit, category, and storage location.' }]);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAndStop(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="food-dialog-title" data-testid="dialog-food-item">
        <div className="modal-head">
          <div>
            <div className="eyebrow">Your kitchen, in good order</div>
            <h2 id="food-dialog-title">{item ? 'Edit food item' : 'Add to your kitchen'}</h2>
          </div>
          <button className="icon-button" aria-label="Close" onClick={closeAndStop} data-testid="button-close-food-dialog"><X size={19} /></button>
        </div>
        {!item && addMode === 'choose' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <p className="field-hint" style={{ margin: '0 0 4px' }}>How would you like to add food to your inventory?</p>
            <button type="button" className="button button-outline" onClick={() => chooseImage('receipt', false)}><ReceiptText size={17} /> Scan a receipt</button>
            <button type="button" className="button button-outline" onClick={() => chooseImage('receipt', true)}><Camera size={17} /> Take a receipt photo</button>
            <button type="button" className="button button-outline" onClick={() => chooseImage('food_photo', false)}><ImagePlus size={17} /> Choose a photo of food</button>
            <button type="button" className="button button-outline" onClick={() => chooseImage('food_photo', true)}><Camera size={17} /> Take a photo of your fridge or food</button>
            <button type="button" className="button button-outline" onClick={() => setAddMode('voice')}><Mic size={17} /> Add by voice</button>
            <button type="button" className="button button-outline" onClick={() => setAddMode('manual')}><PenLine size={17} /> Write items manually</button>
            {receiptError && <p className="form-error" role="alert">{receiptError}</p>}
          </div>
        )}
        <input ref={receiptFileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => {
          const file = event.currentTarget.files?.[0] ?? null;
          event.currentTarget.value = '';
          setReceiptDrafts([]); setReceiptError(''); setReceiptFile(file);
          if (file && file.size > 5 * 1024 * 1024) { setReceiptFile(null); setReceiptError('Choose a receipt image no larger than 5 MB.'); }
        }} data-testid="input-receipt-file" />
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={(event) => {
          const file = event.currentTarget.files?.[0] ?? null;
          event.currentTarget.value = '';
          setReceiptDrafts([]); setReceiptError(''); setReceiptFile(file);
          if (file && file.size > 5 * 1024 * 1024) { setReceiptFile(null); setReceiptError('Choose a receipt image no larger than 5 MB.'); }
        }} data-testid="input-receipt-camera" />
        {!item && addMode === 'voice' && (
          <div style={{ marginBottom: 16, padding: 14, border: '1px solid #e5e2d6', borderRadius: 14, background: '#faf9f3' }}>
            <button type="button" className="button button-quiet button-small" onClick={() => { stopRecognition(false, true); setAddMode('choose'); }}>← Back to options</button>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button type="button" className="button button-outline" onClick={voiceStatus === 'listening' ? () => stopRecognition(true) : startRecognition} disabled={!voiceSupported || voiceStatus === 'requesting'} aria-label={voiceStatus === 'listening' ? 'Stop voice input' : 'Add by voice'} data-testid="button-add-by-voice">
                {voiceStatus === 'listening' ? <Square size={15} /> : <Mic size={15} />}
                {voiceStatus === 'requesting' ? 'Starting…' : voiceStatus === 'listening' ? 'Stop' : 'Add by voice'}
              </button>
              {voiceStatus === 'requesting' && <span className="field-hint" role="status">Requesting microphone access…</span>}
              {voiceStatus === 'listening' && <button type="button" className="button button-outline" onClick={() => { stopRecognition(false, true); setVoiceStatus('idle'); setTranscript(''); transcriptRef.current = ''; setAudioRecording(null); if (audioUrl) URL.revokeObjectURL(audioUrl); setAudioUrl(''); setSuggestions([]); setVoiceError('Voice input canceled. No items were added.'); }} data-testid="button-cancel-voice">Cancel</button>}
            {voiceStatus === 'listening' && <span className="form-error" role="status">{recorderRef.current?.state === 'recording' ? `Recording ${Math.floor(recordingDurationSeconds / 60)}:${String(recordingDurationSeconds % 60).padStart(2, '0')} · ${liveSpeechSupported && recognitionRef.current ? 'recognized words appear below' : 'live speech-to-text is unavailable here'}` : liveSpeechSupported && recognitionRef.current ? 'Listening for speech; transcript will appear below.' : 'Listening…'}</span>}
              {voiceStatus === 'stopped' && !transcript.trim() && <span className="field-hint" role="status">Stopped listening. If no transcript appears, the browser recognition provider may be unavailable.</span>}
            </div>
            {!voiceSupported && <p className="form-error" role="alert">Speech recognition is not supported in this browser. You can enter ingredients manually below.</p>}
            {voiceSupported && <p className="field-hint" style={{ marginTop: 10 }}>
              Browser speech recognition may send audio to its provider. Pantri also records locally while listening so recording can still work if browser speech-to-text is unavailable. Nothing is sent to Pantri AI unless you choose an Interpret button below; recordings are not saved to your account.
            </p>}
            {audioRecording && voiceStatus === 'stopped' && <div style={{ marginTop: 10, padding: 10, border: '1px solid #e5e2d6', borderRadius: 10 }}>
              <strong style={{ display: 'block', fontSize: 12 }}>Microphone recording ready · {Math.floor(recordingDurationSeconds / 60)}:{String(recordingDurationSeconds % 60).padStart(2, '0')} · {(audioRecording.size / 1024).toFixed(0)} KB</strong>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
                <audio
                  ref={audioPlayerRef}
                  src={audioUrl}
                  preload="metadata"
                  onTimeUpdate={(event) => setPlaybackSeconds(Math.floor(event.currentTarget.currentTime))}
                  onPlay={() => setAudioIsPlaying(true)}
                  onPause={() => setAudioIsPlaying(false)}
                  onEnded={() => setAudioIsPlaying(false)}
                  onError={() => setVoiceError('The recording could not be played in this browser. You can still send it to Pantri AI or use manual entry.')}
                />
                <button type="button" className="button button-outline button-small" aria-label={audioIsPlaying ? 'Pause recorded voice input' : 'Play recorded voice input'} onClick={() => {
                  const player = audioPlayerRef.current;
                  if (!player) return;
                  if (audioIsPlaying) player.pause();
                  else void player.play().catch(() => setVoiceError('The recording could not be played in this browser. You can still send it to Pantri AI or use manual entry.'));
                }}>
                  {audioIsPlaying ? <Pause size={14} /> : <Play size={14} />}
                  {audioIsPlaying ? 'Pause' : 'Play recording'}
                </button>
                <span className="field-hint" aria-label="Recording playback time">
                  {Math.floor(playbackSeconds / 60)}:{String(playbackSeconds % 60).padStart(2, '0')} / {Math.floor(recordingDurationSeconds / 60)}:{String(recordingDurationSeconds % 60).padStart(2, '0')}
                </span>
              </div>
              <p className="field-hint">This audio will be sent to Pantri AI only if you choose the button below.</p>
              <button type="button" className="button button-primary button-small" onClick={interpretRecording} disabled={interpretVoiceAudio.isPending || audioRecording.size === 0} data-testid="button-interpret-recording">{interpretVoiceAudio.isPending ? 'Interpreting recording…' : 'Interpret recording with Pantri AI'}</button>
            </div>}
            <label htmlFor="voice-transcript" style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 700 }}>Live transcript · edit anything that was misheard</label>
            <textarea id="voice-transcript" className="pa-textarea" value={transcript} onChange={(event) => { setTranscript(event.target.value); transcriptRef.current = event.target.value; }} placeholder={voiceStatus === 'listening' ? 'Listening for your words…' : 'Your spoken or typed ingredient list will appear here…'} maxLength={2000} aria-live="polite" data-testid="input-voice-transcript" style={{ width: '100%', minHeight: 100, marginTop: 6 }} />
            {voiceStatus === 'stopped' && audioRecording && !transcript.trim() && <p className="field-hint" role="status">The browser did not provide live speech-to-text. Your audio recording is ready; choose “Interpret recording with Pantri AI” to turn it into editable item suggestions.</p>}
            {transcript.trim() && <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="button button-primary button-small" onClick={() => void interpretTranscript()} disabled={interpretVoice.isPending} data-testid="button-interpret-voice">{interpretVoice.isPending ? 'Interpreting…' : 'Interpret with Pantri AI'}</button>
              <button type="button" className="button button-outline button-small" onClick={localFallback} data-testid="button-local-voice-fallback">Use local lookup</button>
            </div>}
            {voiceError && <p className="form-error" role="alert" data-testid="status-voice-error">{voiceError}</p>}
            {suggestions.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <strong style={{ fontSize: 13 }}>Review interpreted items</strong>
                {suggestions.map((suggestion, index) => (
                  <div key={suggestion.id} style={{ display: 'grid', gridTemplateColumns: '1.4fr .7fr .7fr 1fr 1fr auto', gap: 7, alignItems: 'end', marginTop: 8 }} data-testid={`row-voice-suggestion-${index}`}>
                    <label className="field"><span>Name</span><input value={suggestion.name} onChange={(event) => setSuggestions((current) => current.map((row) => row.id === suggestion.id ? { ...row, name: event.target.value } : row))} /></label>
                    <label className="field"><span>Quantity</span><input type="number" min="0" step="any" value={suggestion.quantity ?? ''} onChange={(event) => setSuggestions((current) => current.map((row) => row.id === suggestion.id ? { ...row, quantity: event.target.value === '' ? null : Number(event.target.value) } : row))} /></label>
                    <label className="field"><span>Unit</span><input value={suggestion.unit ?? ''} onChange={(event) => setSuggestions((current) => current.map((row) => row.id === suggestion.id ? { ...row, unit: event.target.value || null } : row))} /></label>
                    <label className="field"><span>Category</span><select value={suggestion.category} onChange={(event) => setSuggestions((current) => current.map((row) => row.id === suggestion.id ? { ...row, category: event.target.value as FoodCategory } : row))}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
                    <label className="field"><span>Location</span><select value={suggestion.location} onChange={(event) => setSuggestions((current) => current.map((row) => row.id === suggestion.id ? { ...row, location: event.target.value as Location } : row))}><option>Pantry</option><option>Fridge</option><option>Freezer</option></select></label>
                    <button type="button" className="icon-button" aria-label={`Remove ${suggestion.name}`} onClick={() => setSuggestions((current) => current.filter((row) => row.id !== suggestion.id))}><X size={15} /></button>
                    {suggestion.clarificationNeeded && <p className="field-hint" style={{ gridColumn: '1/-1', margin: 0 }}>{suggestion.clarificationNeeded}</p>}
                  </div>
                ))}
                <label style={{ display: 'flex', gap: 8, marginTop: 12, fontSize: 12 }}><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />I reviewed these items and locations before adding them.</label>
                <button type="button" className="button button-primary" style={{ marginTop: 12 }} disabled={voiceSaving || !confirmed || suggestions.length === 0 || suggestions.some((item) => !item.name.trim() || item.quantity == null || item.quantity <= 0 || !item.unit?.trim())} onClick={() => void saveVoiceSuggestions()} data-testid="button-confirm-voice-items">{voiceSaving ? 'Saving items…' : 'Confirm and add'}</button>
              </div>
            )}
          </div>
        )}
        {!item && addMode === 'receipt' && (
          <div>
            <button type="button" className="button button-quiet button-small" onClick={() => { setAddMode('choose'); setReceiptDrafts([]); setReceiptFile(null); setReceiptError(''); }}>← Back to options</button>
            <p className="field-hint">{scanMode === 'receipt' ? 'Choose a clear receipt image. Food and storage suggestions will be reviewed before anything is added.' : 'Choose a clear photo of food in your fridge, freezer, or on a table. Only visible foods are suggested; review quantities and storage locations before adding.'}</p>
            {!receiptDrafts.length && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
              <button type="button" className="button button-outline" onClick={() => chooseImage(scanMode, false)}><ReceiptText size={15} /> Choose {scanMode === 'receipt' ? 'receipt' : 'food'} image</button>
              <button type="button" className="button button-outline" onClick={() => chooseImage(scanMode, true)}><Camera size={15} /> Take {scanMode === 'receipt' ? 'receipt' : 'food'} photo</button>
            </div>}
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0', fontSize: 12 }}>
              <input type="checkbox" checked={receiptConsent} onChange={(event) => setReceiptConsent(event.target.checked)} />
              I agree to send this {scanMode === 'receipt' ? 'receipt' : 'food'} image to Google for analysis. Pantri does not retain the image.
            </label>
            {receiptFile && <p className="field-hint" role="status">{receiptFile.name} · {(receiptFile.size / 1024).toFixed(0)} KB</p>}
            {receiptFile && !receiptDrafts.length && <button type="button" className="button button-primary" onClick={analyzeSelectedImage} disabled={!receiptConsent || analyzeReceipt.isPending}>
              {analyzeReceipt.isPending ? 'Analyzing image…' : scanMode === 'receipt' ? 'Read receipt' : 'Find food in photo'}
            </button>}
            {receiptError && <p className="form-error" role="alert">{receiptError}</p>}
            {receiptDrafts.length > 0 && <div style={{ marginTop: 14 }}>
              <strong style={{ fontSize: 13 }}>Review {scanMode === 'receipt' ? 'receipt' : 'photo'} items</strong>
              <p className="field-hint">Check quantities and storage locations. Nothing is added until you confirm.</p>
              {receiptDrafts.map((draft, index) => <div key={`${draft.name}-${index}`} style={{ display: 'grid', gridTemplateColumns: '1.4fr .7fr .8fr 1fr auto', gap: 7, alignItems: 'end', marginTop: 8 }}>
                <label className="field"><span>Food</span><input value={draft.name} onChange={(event) => setReceiptDrafts((rows) => rows.map((row, i) => i === index ? { ...row, name: event.target.value } : row))} /></label>
                <label className="field"><span>Quantity</span><input type="number" min="0.01" step="any" value={draft.quantity} onChange={(event) => setReceiptDrafts((rows) => rows.map((row, i) => i === index ? { ...row, quantity: Number(event.target.value) } : row))} /></label>
                <label className="field"><span>Unit</span><input value={draft.unit} onChange={(event) => setReceiptDrafts((rows) => rows.map((row, i) => i === index ? { ...row, unit: event.target.value } : row))} /></label>
                <label className="field"><span>Store in</span><select value={draft.location} onChange={(event) => setReceiptDrafts((rows) => rows.map((row, i) => i === index ? { ...row, location: event.target.value } : row))}><option>Pantry</option><option>Fridge</option><option>Freezer</option></select></label>
                <button type="button" className="icon-button" aria-label={`Remove ${draft.name}`} onClick={() => setReceiptDrafts((rows) => rows.filter((_, i) => i !== index))}><X size={15} /></button>
                {(draft.confidence < 0.72 || draft.notes) && <p className="field-hint" style={{ gridColumn: '1/-1', margin: 0 }}>{draft.notes || 'Please check this uncertain receipt match.'}</p>}
              </div>)}
              <div className="modal-actions">
                <button type="button" className="button button-outline" onClick={() => { setReceiptDrafts([]); setReceiptFile(null); }}>Choose another image</button>
                <button type="button" className="button button-primary" disabled={receiptSaving || !receiptDrafts.length || receiptDrafts.some((draft) => !draft.name.trim() || !draft.quantity || draft.quantity <= 0 || !draft.unit.trim())} onClick={() => void saveReceiptItems()}>{receiptSaving ? 'Saving to inventory…' : 'Add to inventory'}</button>
              </div>
            </div>}
          </div>
        )}
        {(item || addMode === 'manual') && <form onSubmit={submit} noValidate>
          {!item && <button type="button" className="button button-quiet button-small" onClick={() => setAddMode('choose')}>← Back to options</button>}
          <div className="form-grid">
            <div className="field full">
              <label htmlFor="food-name">Food name *</label>
              <input id="food-name" value={values.name} onChange={(event) => update('name', event.target.value)} placeholder="e.g. Baby spinach" required data-testid="input-food-name" autoFocus />
            </div>
            <div className="field">
              <label htmlFor="food-quantity">Quantity *</label>
              <input id="food-quantity" type="number" min="0.01" step="any" value={values.quantity} onChange={(event) => update('quantity', event.target.value)} placeholder="1" required data-testid="input-food-quantity" />
            </div>
            <div className="field">
              <label htmlFor="food-unit">Unit</label>
              <select id="food-unit" value={values.unit} onChange={(event) => update('unit', event.target.value)} data-testid="select-food-unit">
                {['pieces', 'g', 'kg', 'ml', 'liters', 'bag', 'bunch', 'cans', 'pack'].map((unit) => <option key={unit}>{unit}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="food-location">Storage location</label>
              <select id="food-location" value={values.location} onChange={(event) => update('location', event.target.value as Location)} data-testid="select-food-location">
                <option>Pantry</option><option>Fridge</option><option>Freezer</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="food-expiration">Expiration date</label>
              <input id="food-expiration" type="date" value={values.expirationDate} onChange={(event) => update('expirationDate', event.target.value)} data-testid="input-food-expiration" />
            </div>
          </div>
          {error && <p className="form-error" role="alert" data-testid="status-food-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-outline" onClick={closeAndStop} data-testid="button-cancel-food">Cancel</button>
            <button type="submit" className="button button-primary" disabled={manualSaving} data-testid="button-save-food">{manualSaving ? 'Saving…' : item ? 'Save changes' : 'Add item'}</button>
          </div>
        </form>}
      </section>
    </div>
  );
}
