import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockDebugLog = vi.hoisted(() => vi.fn());

vi.mock('@/utils/logger', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/logger')>()),
  debugLog: (...args: unknown[]) => mockDebugLog(...args),
}));

import { __resetRoundSavedSoundForTests, useRoundSavedSound } from '../useRoundSavedSound';

const STORAGE_KEY = '717rec:live-scoring-sound';

const decodedSound = { duration: 0.4 };

type FakeGain = { gain: { value: number }; connect: ReturnType<typeof vi.fn> };
type FakeSource = {
  buffer: unknown;
  connect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
};

/** A stand-in for the browser's audio engine. It records what the hook asks of it. */
class FakeAudioContext {
  static created: FakeAudioContext[] = [];
  /** False plays a browser that refuses to start audio. */
  static allowAudio = true;
  state: 'suspended' | 'running' = 'suspended';
  destination = { name: 'speakers' };
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];
  resume = vi.fn(() => {
    if (!FakeAudioContext.allowAudio) return Promise.reject(new Error('NotAllowedError'));
    this.state = 'running';
    return Promise.resolve();
  });
  decodeAudioData = vi.fn(() => Promise.resolve(decodedSound));
  createGain = vi.fn(() => {
    const gain: FakeGain = { gain: { value: 1 }, connect: vi.fn() };
    this.gains.push(gain);
    return gain;
  });
  createBufferSource = vi.fn(() => {
    const source: FakeSource = { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
    this.sources.push(source);
    return source;
  });

  constructor() {
    FakeAudioContext.created.push(this);
  }
}

const okResponse = () =>
  Promise.resolve({
    ok: true,
    status: 200,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  });

const fetchMock = vi.fn(okResponse);

/** Lets every pending promise in the hook settle. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const onlyContext = () => {
  expect(FakeAudioContext.created).toHaveLength(1);
  return FakeAudioContext.created[0];
};

describe('useRoundSavedSound', () => {
  beforeEach(() => {
    localStorage.clear();
    FakeAudioContext.created = [];
    FakeAudioContext.allowAudio = true;
    fetchMock.mockImplementation(okResponse);
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    __resetRoundSavedSoundForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is off by default and makes no sound', async () => {
    const { result } = renderHook(() => useRoundSavedSound());

    expect(result.current.soundEnabled).toBe(false);

    act(() => result.current.playRoundSaved());
    await settle();

    expect(FakeAudioContext.created).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the saved choice from this device', () => {
    localStorage.setItem(STORAGE_KEY, 'true');

    const { result } = renderHook(() => useRoundSavedSound());

    expect(result.current.soundEnabled).toBe(true);
  });

  it('falls back to off when the saved value is not true or false', () => {
    localStorage.setItem(STORAGE_KEY, '"loud"');

    const { result } = renderHook(() => useRoundSavedSound());

    expect(result.current.soundEnabled).toBe(false);
  });

  it('saves the choice and plays the sound once when turned on', async () => {
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => result.current.setSoundEnabled(true));
    await settle();

    expect(result.current.soundEnabled).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('true');

    const context = onlyContext();
    // The tap that turned it on is the gesture phones need, so audio starts here.
    expect(context.resume).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('round-saved'));
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);

    const [gain] = context.gains;
    expect(gain.gain.value).toBe(0.6);
    expect(gain.connect).toHaveBeenCalledWith(context.destination);

    expect(context.sources).toHaveLength(1);
    const [source] = context.sources;
    expect(source.buffer).toBe(decodedSound);
    expect(source.connect).toHaveBeenCalledWith(gain);
    expect(source.start).toHaveBeenCalledTimes(1);
  });

  it('saves the choice without a sound when turned off', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => result.current.setSoundEnabled(false));
    await settle();

    expect(result.current.soundEnabled).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('false');
    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('plays on each saved round, restarting the sound and loading the file once', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => result.current.playRoundSaved());
    await settle();
    act(() => result.current.playRoundSaved());
    await settle();

    const context = onlyContext();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(context.decodeAudioData).toHaveBeenCalledTimes(1);
    expect(context.sources).toHaveLength(2);
    const [first, second] = context.sources;
    // A new round cuts off the old sound instead of playing over it.
    expect(first.stop).toHaveBeenCalledTimes(1);
    expect(second.start).toHaveBeenCalledTimes(1);
    expect(second.stop).not.toHaveBeenCalled();
  });

  it('starts audio on the first tap while the sound is on, then stops listening', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    renderHook(() => useRoundSavedSound());

    // Nothing is made until the scorer touches the page.
    expect(FakeAudioContext.created).toHaveLength(0);

    act(() => {
      document.dispatchEvent(new Event('touchend'));
    });
    await settle();

    const context = onlyContext();
    expect(context.resume).toHaveBeenCalledTimes(1);
    // The sound is fetched now, so the first saved round plays at once.
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new Event('click'));
      document.dispatchEvent(new Event('keydown'));
    });
    await settle();

    expect(context.resume).toHaveBeenCalledTimes(1);
    // Unlocking makes no sound by itself.
    expect(context.sources).toHaveLength(0);
  });

  it('keeps listening when the browser refuses to start audio, without an error', async () => {
    FakeAudioContext.allowAudio = false;
    localStorage.setItem(STORAGE_KEY, 'true');
    renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
    });
    await settle();

    const context = onlyContext();
    expect(context.state).toBe('suspended');

    FakeAudioContext.allowAudio = true;
    act(() => {
      document.dispatchEvent(new Event('keydown'));
    });
    await settle();

    expect(context.resume).toHaveBeenCalledTimes(2);
    expect(context.state).toBe('running');
  });

  it('does not listen for taps while the sound is off', async () => {
    renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
    });
    await settle();

    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('stops listening for taps when the panel closes', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    const { unmount } = renderHook(() => useRoundSavedSound());

    unmount();
    document.dispatchEvent(new Event('click'));
    await settle();

    expect(FakeAudioContext.created).toHaveLength(0);
  });

  it('does nothing when the browser has no audio engine', async () => {
    // jsdom has no audio engine. Taking the stand-in away puts that back.
    vi.unstubAllGlobals();
    vi.stubGlobal('fetch', fetchMock);
    expect(window).not.toHaveProperty('AudioContext');
    expect(window).not.toHaveProperty('webkitAudioContext');
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
      result.current.playRoundSaved();
      result.current.setSoundEnabled(true);
    });
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stays silent and stops listening when the browser refuses an audio engine', async () => {
    const refusal = new DOMException('Too many audio contexts', 'NotSupportedError');
    const RefusedAudioContext = vi.fn(function RefusedAudioContext() {
      throw refusal;
    });
    vi.stubGlobal('AudioContext', RefusedAudioContext);
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
    });
    await settle();

    expect(RefusedAudioContext).toHaveBeenCalledTimes(1);
    expect(mockDebugLog).toHaveBeenCalledWith('Round saved sound: no audio context', refusal);

    // A refused engine stops the tap listener, so later taps do not ask again.
    act(() => {
      document.dispatchEvent(new Event('click'));
      document.dispatchEvent(new Event('touchend'));
    });
    await settle();
    expect(RefusedAudioContext).toHaveBeenCalledTimes(1);

    // A saved round still tries once, stays silent and does not stop scoring.
    expect(() => act(() => result.current.playRoundSaved())).not.toThrow();
    await settle();
    expect(RefusedAudioContext).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('stays silent when the sound file cannot load, and tries again next time', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    fetchMock.mockImplementationOnce(() => Promise.reject(new TypeError('offline')));
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => result.current.playRoundSaved());
    await settle();

    const context = onlyContext();
    expect(context.sources).toHaveLength(0);

    act(() => result.current.playRoundSaved());
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(context.sources).toHaveLength(1);
  });

  it('stays silent when the server answers with an error', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({
        ok: false,
        status: 404,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
      })
    );
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => result.current.playRoundSaved());
    await settle();

    const context = onlyContext();
    expect(context.decodeAudioData).not.toHaveBeenCalled();
    expect(context.sources).toHaveLength(0);
  });

  it('stays silent when the sound cannot be decoded, started or resumed', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
    });
    const context = onlyContext();
    context.decodeAudioData.mockImplementationOnce(() =>
      Promise.reject(new DOMException('bad data', 'EncodingError'))
    );
    await settle();
    expect(context.sources).toHaveLength(0);

    context.state = 'suspended';
    context.resume.mockImplementationOnce(() => {
      throw new Error('resume is broken');
    });
    context.createBufferSource.mockImplementationOnce(() => {
      throw new Error('start is broken');
    });

    expect(() => act(() => result.current.playRoundSaved())).not.toThrow();
    await settle();

    expect(context.sources).toHaveLength(0);
  });

  it('logs and stays silent when the audio engine fails in a way the hook does not expect', async () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    const { result } = renderHook(() => useRoundSavedSound());

    act(() => {
      document.dispatchEvent(new Event('click'));
    });
    await settle();
    const context = onlyContext();

    // A broken engine whose resume() promise fails even after the hook catches it.
    const failure = new Error('engine crashed');
    context.state = 'suspended';
    context.resume.mockImplementationOnce(() =>
      Object.assign(Promise.resolve(), { catch: () => Promise.reject(failure) })
    );

    expect(() => act(() => result.current.playRoundSaved())).not.toThrow();
    await settle();

    expect(mockDebugLog).toHaveBeenCalledWith('Round saved sound: could not play', failure);
    expect(context.sources).toHaveLength(0);
  });

  it('still works when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    const { result } = renderHook(() => useRoundSavedSound());
    expect(result.current.soundEnabled).toBe(false);

    act(() => result.current.setSoundEnabled(true));
    await settle();

    expect(result.current.soundEnabled).toBe(true);
    expect(onlyContext().sources).toHaveLength(1);
  });
});
