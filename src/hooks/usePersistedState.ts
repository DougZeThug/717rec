import { useEffect, useState } from 'react';

import { errorLog, warnLog } from '@/utils/logger';
import { parseStoredJson } from '@/utils/storage/parseStoredJson';
import type { StorageParseResult } from '@/utils/storage/types';

/**
 * Reads a stored string, or null when there is none or the browser blocks
 * storage. Blocked storage is a privacy setting, not a bug, so it must never
 * stop the screen that asked for a preference.
 */
const readStoredValue = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    warnLog('Storage is blocked. Using the default value for key "%s":', key, e);
    return null;
  }
};

/** Writes a stored string. When storage is blocked, the value stays in memory only. */
const writeStoredValue = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch (e) {
    warnLog('Storage is blocked. Not saving key "%s":', key, e);
  }
};

/**
 * Custom hook for managing state that persists to localStorage
 * @param key - localStorage key
 * @param defaultValue - default value if no stored value exists
 * @param validate - validator for the parsed JSON shape; required unless the
 *   default is a string, number or boolean
 * @returns tuple of [value, setValue] like useState
 */
export function usePersistedState<T extends string | number | boolean>(
  key: string,
  defaultValue: T
): [T, (value: T) => void];
export function usePersistedState<T>(
  key: string,
  defaultValue: T,
  validate: (v: unknown) => v is T
): [T, (value: T) => void];
export function usePersistedState<T>(
  key: string,
  defaultValue: T,
  validate?: (v: unknown) => v is T
): [T, (value: T) => void] {
  // Initialize state from localStorage or use default
  const [value, setValue] = useState<T>(() => {
    const savedValue = readStoredValue(key);

    if (!savedValue) {
      return defaultValue;
    }

    if (validate) {
      const parsedResult: StorageParseResult<T> = parseStoredJson(savedValue, validate);

      if (parsedResult.ok) {
        return parsedResult.value;
      }

      if (parsedResult.error !== 'missing') {
        errorLog(
          'Failed to parse persisted state for key "%s" with validator. Falling back to default value. Reason: %s',
          key,
          parsedResult.error
        );
      }

      return defaultValue;
    }

    // Without a validator the default is a primitive (see the overloads), so
    // a stored value that is not JSON is the raw string itself.
    try {
      return JSON.parse(savedValue) as T;
    } catch {
      return savedValue as T;
    }
  });

  // Persist to localStorage whenever value changes
  useEffect(() => {
    writeStoredValue(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}
