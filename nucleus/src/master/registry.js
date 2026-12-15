// Beacon proximity: verified acceptors (businesses and services that take
// koins) register a physical beacon; a member's phone reports which beacons
// it can hear, and the registry answers "who near me accepts koins?"
//
// This is the software half only — no real hardware. A "sighting" is just a
// beacon id plus a signal strength (RSSI, dBm; closer to zero is nearer),
// which is exactly what a phone BLE scan produces. Only verified acceptors
// can register beacons or appear in nearby results.
export class BeaconRegistry {
  // onChange, when provided, is called with serialize() after every
  // mutation so the caller can persist the registry (see store/jsonStore.js).
  constructor({ onChange = null } = {}) {
    this.onChange = onChange;
    this.acceptors = new Map(); // id -> acceptor
    this.beacons = new Map(); // beaconId -> { beaconId, acceptorId, label, active }
  }

  serialize() {
    return {
      version: 1,
      acceptors: [...this.acceptors.values()],
      beacons: [...this.beacons.values()],
    };
  }

  // Rebuild a registry from serialize() output (restart recovery). The
  // verified-only rules live in the registry methods, so a restored
  // registry enforces them exactly like a fresh one.
  static restore(doc, opts = {}) {
    if (!doc || doc.version !== 1) throw new Error("unsupported beacon-registry state document");
    const reg = new BeaconRegistry(opts);
    for (const acceptor of doc.acceptors || []) reg.acceptors.set(acceptor.id, acceptor);
    for (const beacon of doc.beacons || []) reg.beacons.set(beacon.beaconId, beacon);
    return reg;
  }

  #changed() {
    if (this.onChange) this.onChange(this.serialize());
  }

  registerAcceptor({ id, name, wallet = "", categories = [], acceptsKoins = ["AFK", "GDK"], verified = false }) {
    if (!id) throw new Error("acceptor id required");
    if (!name) throw new Error("acceptor name required");
    const acceptor = { id, name, wallet, categories, acceptsKoins, verified: Boolean(verified) };
    this.acceptors.set(id, acceptor);
    this.#changed();
    return { ...acceptor };
  }

  setVerified(id, verified) {
    const acceptor = this.acceptors.get(id);
    if (!acceptor) throw new Error(`unknown acceptor ${id}`);
    acceptor.verified = Boolean(verified);
    this.#changed();
    return { ...acceptor };
  }

  registerBeacon({ beaconId, acceptorId, label = "" }) {
    if (!beaconId) throw new Error("beaconId required");
    const acceptor = this.acceptors.get(acceptorId);
    if (!acceptor) throw new Error(`unknown acceptor ${acceptorId}`);
    if (!acceptor.verified) {
      throw new Error(`acceptor ${acceptorId} is not verified: only verified acceptors can register beacons`);
    }
    const beacon = { beaconId, acceptorId, label, active: true };
    this.beacons.set(beaconId, beacon);
    this.#changed();
    return { ...beacon };
  }

  deactivateBeacon(beaconId) {
    const beacon = this.beacons.get(beaconId);
    if (!beacon) throw new Error(`unknown beacon ${beaconId}`);
    beacon.active = false;
    this.#changed();
    return { ...beacon };
  }

  listAcceptors({ verifiedOnly = false } = {}) {
    return [...this.acceptors.values()]
      .filter((a) => !verifiedOnly || a.verified)
      .map((a) => ({ ...a }));
  }

  // sightings: [{ beaconId, rssi }] as reported by a phone scan.
  // Unknown or deactivated beacons are ignored; unverified acceptors never
  // appear. One entry per acceptor, strongest signal wins, nearest first.
  nearby(sightings = []) {
    const best = new Map(); // acceptorId -> result
    for (const s of sightings) {
      const beacon = this.beacons.get(s.beaconId);
      if (!beacon || !beacon.active) continue;
      const acceptor = this.acceptors.get(beacon.acceptorId);
      if (!acceptor || !acceptor.verified) continue;
      const rssi = Number(s.rssi ?? -100);
      const prev = best.get(acceptor.id);
      if (prev && prev.rssi >= rssi) continue;
      best.set(acceptor.id, {
        acceptorId: acceptor.id,
        name: acceptor.name,
        categories: acceptor.categories,
        acceptsKoins: acceptor.acceptsKoins,
        beaconId: beacon.beaconId,
        rssi,
        proximity: rssi >= -55 ? "here" : rssi >= -70 ? "nearby" : "in range",
      });
    }
    return [...best.values()].sort((a, b) => b.rssi - a.rssi);
  }
}
