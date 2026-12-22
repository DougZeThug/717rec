import { useCallback, useEffect } from 'react';

import roundSavedSound from '@/assets/sounds/round-saved.wav';
import { usePersistedState } from '@/hooks/usePersistedState';
import { debugLog } from '@/utils/logger';

const STORAGE_KEY = '717rec:live-scoring-sound';
const VOLUME = 0.6;
/** Phones play audio only after a tap or a key press. Any of these counts. */
const UNLOCK_EVENTS = ['touchend', 'click', 'keydown'] as const;

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

type AudioContextClass = typeof AudioContext;
type AudioWindow = {
  AudioContext?: AudioContextClass;
  webkitAudioContext?: AudioContextClass;
};

// One audio context for the page, made on first use. Browsers cap how many a
// page may open, and the scoring panel mounts again for every game.
let audioContext: AudioContext | null = null;
let volumeNode: GainNode | null = null;
let soundBuffer: Promise<AudioBuffer | null> | null = null;
let playingSource: AudioBufferSourceNode | null = null;

/** The browser's audio context class, or undefined when it has none. */
const getAudioContextClass = (): AudioContextClass | undefined => {
  const audioWindow = window as AudioWindow;
  return audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
};

/** The page's audio context, or null when the browser has none or refuses one. */
const getAudioContext = (): AudioContext | null => {
  if (audioContext) return audioContext;
  const AudioContextClass = getAudioContextClass();
  if (!AudioContextClass) return null;
  try {
    const context = new AudioContextClass();
    const gain = context.createGain();
    gain.gain.value = VOLUME;
    gain.connect(context.destination);
    audioContext = context;
    volumeNode = gain;
    return context;
  } catch (error) {
    debugLog('Round saved sound: no audio context', error);
    return null;
  }
};

/** Starts the audio if the browser allows it now. Never rejects. */
const resumeAudio = (context: AudioContext): Promise<void> => {
  if (context.state === 'running') return Promise.resolve();
  try {
    return context.resume().catch((error: unknown) => {
      debugLog('Round saved sound: the browser does not allow audio yet', error);
    });
  } catch (error) {
    debugLog('Round saved sound: the browser does not allow audio yet', error);
    return Promise.resolve();
  }
};

/**
 * Fetches and decodes the sound once, then keeps it. Resolves null on any
 * failure and forgets it, so the next play tries again.
 */
const loadSound = (context: AudioContext): Promise<AudioBuffer | null> => {
  soundBuffer ??= fetch(roundSavedSound)
    .then((response) => {
      if (!response.ok) throw new Error(`Sound file answered ${response.status}`);
      return response.arrayBuffer();
    })
    .then((data) => context.decodeAudioData(data))
    .catch((error: unknown) => {
      debugLog('Round saved sound: could not load the sound', error);
      soundBuffer = null;
      return null;
    });
  return soundBuffer;
};

/** Plays the sound from the start. A sound that is still playing stops first. */
const startSound = (context: AudioContext, buffer: AudioBuffer) => {
  if (!volumeNode) return;
  try {
    playingSource?.stop();
  } catch {
    // It had already stopped. Nothing to cut off.
  }
  try {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(volumeNode);
    source.start();
    playingSource = source;
  } catch (error) {
    debugLog('Round saved sound: could not play', error);
  }
};

/** Plays the sound once. Every refusal or failure is silent: a sound must never stop scoring. */
const playSound = () => {
  const context = getAudioContext();
  if (!context) return;
  Promise.all([resumeAudio(context), loadSound(context)])
    .then(([, buffer]) => {
      if (buffer) startSound(context, buffer);
    })
    .catch((error: unknown) => {
      debugLog('Round saved sound: could not play', error);
    });
};

/** Test only: forgets the page's audio context and sound, so each test starts fresh. */
export const __resetRoundSavedSoundForTests = (): void => {
  audioContext = null;
  volumeNode = null;
  soundBuffer = null;
  playingSource = null;
};

/**
 * The "round saved" sound for live scoring, plus the scorer's on/off choice.
 *
 * Off by default: scoring often happens in a loud room, or a quiet one, and
 * nobody asked for noise. The choice sticks to this device.
 */
export function useRoundSavedSound() {
  const [soundEnabled, setStoredSoundEnabled] = usePersistedState<boolean>(
    STORAGE_KEY,
    false,
    isBoolean
  );

  // Phones keep audio off until the user taps or types. While the sound is on,
  // the first tap or key press anywhere starts it, so a round saved later
  // (after a network reply, not a tap) can still be heard.
  useEffect(() => {
    if (!soundEnabled || !getAudioContextClass()) return undefined;

    function removeListeners() {
      UNLOCK_EVENTS.forEach((type) => document.removeEventListener(type, unlock, true));
    }

    function unlock() {
      const context = getAudioContext();
      if (!context) {
        removeListeners();
        return;
      }
      const stopOnceRunning = () => {
        if (context.state === 'running') removeListeners();
      };
      // Neither promise rejects. The empty handlers only keep the lint rule happy.
      resumeAudio(context).then(stopOnceRunning, () => undefined);
      loadSound(context).catch(() => undefined);
    }

    UNLOCK_EVENTS.forEach((type) => document.addEventListener(type, unlock, true));
    return removeListeners;
  }, [soundEnabled]);

  const playRoundSaved = useCallback(() => {
    if (soundEnabled) playSound();
  }, [soundEnabled]);

  /**
   * Turning the sound on plays it once, so the scorer hears what they chose.
   * That tap is also the user gesture phones need before they allow audio.
   */
  const setSoundEnabled = (enabled: boolean) => {
    setStoredSoundEnabled(enabled);
    if (enabled) playSound();
  };

  return { soundEnabled, setSoundEnabled, playRoundSaved };
}
