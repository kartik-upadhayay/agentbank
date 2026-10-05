// A random id for this phone, kept in its own browser storage. It is never linked to a name.

import { callsignFor } from "../core/arena/callsign";
import { randomString } from "../core/ids";

const KEY = "agentbank.deviceId";
let memoryFallback: string | null = null;

export function deviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved;
    const id = `dev_${randomString(20)}`;
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    // Private mode / storage blocked: still works, just not remembered.
    memoryFallback ??= `dev_${randomString(20)}`;
    return memoryFallback;
  }
}

export function myCallsign(): string {
  return callsignFor(deviceId());
}
