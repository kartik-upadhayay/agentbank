// Every phone gets a random device id (stored only on that phone) and a callsign derived from
// it, like "Teal-Falcon-42". No names are ever asked for or shown. The server derives the same
// callsign from the device id itself, so nobody can put a real name on the projector.

import { hashObject } from "../crypto/sign.js";

const COLOURS = ["Teal", "Amber", "Crimson", "Indigo", "Saffron", "Jade", "Cobalt", "Ivory", "Onyx", "Coral", "Neon", "Ghost"];
const ANIMALS = ["Falcon", "Tiger", "Cobra", "Lynx", "Otter", "Kestrel", "Panther", "Mongoose", "Heron", "Gecko", "Bison", "Raven"];

export function deviceHash(deviceId: string): string {
  return hashObject({ arenaDevice: deviceId }).slice(0, 32);
}

export function callsignFor(deviceId: string): string {
  const h = deviceHash(deviceId);
  const n = (i: number) => parseInt(h.slice(i, i + 4), 16);
  return `${COLOURS[n(0) % COLOURS.length]}-${ANIMALS[n(4) % ANIMALS.length]}-${(n(8) % 90) + 10}`;
}
