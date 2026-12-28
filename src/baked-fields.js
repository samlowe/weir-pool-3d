/*
 * Pre-baked clearance and river-flow codec, canvas drawing recorder, per-reach fingerprinting, and manifest validation.
 * Encodes clearances as exact signed squares (moving zero trees) and currents in 1/1024 m/s steps using 2D delta prediction
 * and an 89-character printable ASCII alphabet that needs no escaping in JS string literals.
 */
WeirPool.bakedFields = (() => {
  const FORMAT = 1;
  const CURRENT_SCALE = 1024;
  /** 89 printable ASCII characters excluding quote, backslash, and backtick. */
  const ALPHABET =
    "!#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~";
  const CHAR_TO_CODE = new Int16Array(128).fill(-1);
  for (let i = 0; i < ALPHABET.length; i++) CHAR_TO_CODE[ALPHABET.charCodeAt(i)] = i;

  /** Start a fast 64-bit deterministic hash over numbers and strings. */
  function createHash() {
    let a = 0xdeadbeef;
    let b = 0x41c6ce57;
    const mix = (value) => {
      a = Math.imul(a ^ value, 2654435761);
      b = Math.imul(b ^ value, 1597334677);
      a ^= a >>> 15;
      b ^= b >>> 13;
    };
    const addNumber = (n) => {
      if (!Number.isFinite(n)) {
        mix(n > 0 ? 0x7f800001 : n < 0 ? 0x7f800002 : 0x7f800003);
        return;
      }
      const mm = Math.round(n * 1000);
      mix(mm | 0);
      mix(Math.floor(mm / 4294967296) | 0);
    };
    const addString = (text) => {
      mix(text.length);
      for (let i = 0; i < text.length; i++) mix(text.charCodeAt(i));
    };
    const addValue = (value) => {
      if (typeof value === "number") addNumber(value);
      else if (typeof value === "string") addString(value);
      else if (typeof value === "boolean") mix(value ? 1 : 0);
      else if (Array.isArray(value)) {
        mix(value.length);
        for (const item of value) addValue(item);
      } else if (value && typeof value === "object") {
        for (const key of Object.keys(value).sort()) {
          addString(key);
          addValue(value[key]);
        }
      } else {
        mix(0x12345678);
      }
    };
    return {
      add: addValue,
      hex: () =>
        `${(a >>> 0).toString(16).padStart(8, "0")}${(b >>> 0).toString(16).padStart(8, "0")}`,
    };
  }

  /** Zig-zag encode a signed integer into a non-negative integer. */
  const zigzag = (n) => (n >= 0 ? n * 2 : -n * 2 - 1);

  /** Zig-zag decode a non-negative integer back into a signed integer. */
  const unzigzag = (u) => (u % 2 === 0 ? u / 2 : -(u + 1) / 2);

  /**
   * Encode an array of integers using 2D west + north - north-west prediction and the 89-character alphabet.
   * @param {Int32Array} ints Integer grid values, row by row, interleaved by channels.
   * @param {number} width Cells per row.
   * @param {number} height Rows.
   * @param {number} [channels] Channels per cell; defaults to 1.
   * @returns {string} Compact ASCII encoding.
   */
  function encodeInts(ints, width, height, channels = 1) {
    const out = [];
    let zeroRun = 0;
    const flushZeros = () => {
      while (zeroRun > 0) {
        if (zeroRun === 1) {
          out.push(ALPHABET[0]);
          zeroRun = 0;
          break;
        }
        let bit = 11;
        while (bit > 0 && 1 << (bit + 1) > zeroRun) bit--;
        out.push(ALPHABET[64 + bit]);
        zeroRun -= 1 << (bit + 1);
      }
    };
    for (let ch = 0; ch < channels; ch++) {
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const i = (r * width + c) * channels + ch;
          const west = c > 0 ? ints[i - channels] : 0;
          const north = r > 0 ? ints[i - width * channels] : 0;
          const northWest = c > 0 && r > 0 ? ints[i - (width + 1) * channels] : 0;
          const error = ints[i] - (west + north - northWest);
          if (error === 0) {
            zeroRun++;
            continue;
          }
          flushZeros();
          const u = zigzag(error);
          if (u < 64) {
            out.push(ALPHABET[u]);
          } else {
            const digits = [];
            let rem = u;
            while (rem > 0) {
              digits.push(ALPHABET[rem % 64]);
              rem = Math.floor(rem / 64);
            }
            out.push(ALPHABET[75 + digits.length]);
            for (let d = digits.length - 1; d >= 0; d--) out.push(digits[d]);
          }
        }
      }
    }
    flushZeros();
    return out.join("");
  }

  /**
   * Decode an ASCII-encoded integer grid produced by encodeInts, throwing on truncated or malformed input.
   * @param {string} text Encoded string.
   * @param {number} width Cells per row.
   * @param {number} height Rows.
   * @param {number} [channels] Channels per cell; defaults to 1.
   * @returns {Int32Array} Decoded integers, interleaved by channels.
   */
  function decodeInts(text, width, height, channels = 1) {
    if (typeof text !== "string") throw new Error("Baked payload is not a string");
    const ints = new Int32Array(width * height * channels);
    let pos = 0;
    let zeroRun = 0;
    const readCode = () => {
      if (pos >= text.length) throw new Error("Truncated baked payload");
      const charCode = text.charCodeAt(pos++);
      const code = charCode < 128 ? CHAR_TO_CODE[charCode] : -1;
      if (code < 0) throw new Error(`Invalid character in baked payload at ${pos - 1}`);
      return code;
    };
    const nextError = () => {
      if (zeroRun > 0) {
        zeroRun--;
        return 0;
      }
      const code = readCode();
      if (code < 64) return unzigzag(code);
      if (code < 76) {
        zeroRun = (1 << (code - 63)) - 1;
        return 0;
      }
      const count = code - 75;
      let u = 0;
      for (let d = 0; d < count; d++) {
        const digit = readCode();
        if (digit >= 64) throw new Error("Invalid base-64 digit in baked payload");
        u = u * 64 + digit;
      }
      return unzigzag(u);
    };
    for (let ch = 0; ch < channels; ch++) {
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const i = (r * width + c) * channels + ch;
          const west = c > 0 ? ints[i - channels] : 0;
          const north = r > 0 ? ints[i - width * channels] : 0;
          const northWest = c > 0 && r > 0 ? ints[i - (width + 1) * channels] : 0;
          ints[i] = west + north - northWest + nextError();
        }
      }
    }
    if (zeroRun !== 0 || pos !== text.length) throw new Error("Baked payload length mismatch");
    return ints;
  }

  /** Encode a clearance Float32Array tile (or coarse grid) using exact signed squares. */
  function encodeClearance(values, width, height, cell = 1) {
    const ints = new Int32Array(values.length);
    for (let i = 0; i < values.length; i++) {
      const scaled = values[i] / cell;
      ints[i] = Math.sign(scaled) * Math.round(scaled * scaled);
    }
    return encodeInts(ints, width, height, 1);
  }

  /** Decode a clearance tile (or coarse grid) back into exact Float32Array values. */
  function decodeClearance(text, width, height, cell = 1) {
    const ints = decodeInts(text, width, height, 1);
    const values = new Float32Array(ints.length);
    for (let i = 0; i < ints.length; i++) {
      const sq = ints[i];
      values[i] = Math.fround(Math.sign(sq) * Math.sqrt(Math.abs(sq)) * cell);
    }
    return values;
  }

  /** Encode a 2-channel current Float32Array tile in 1/1024 m/s steps. */
  function encodeCurrent(values, width, height) {
    const ints = new Int32Array(values.length);
    for (let i = 0; i < values.length; i++) ints[i] = Math.round(values[i] * CURRENT_SCALE);
    return encodeInts(ints, width, height, 2);
  }

  /** Decode a 2-channel current tile back into Float32Array values in m/s. */
  function decodeCurrent(text, width, height) {
    const ints = decodeInts(text, width, height, 2);
    const values = new Float32Array(ints.length);
    for (let i = 0; i < ints.length; i++) values[i] = ints[i] / CURRENT_SCALE;
    return values;
  }

  /** Return whether an axis-aligned box intersects area, optionally expanded by pad metres. */
  function intersectsArea(bounds, area, pad = 0) {
    return (
      bounds.maxX + pad >= area.minX &&
      bounds.minX - pad <= area.maxX &&
      bounds.maxZ + pad >= area.minZ &&
      bounds.minZ - pad <= area.maxZ
    );
  }

  /** Compute the axis-aligned bounding box of a list of [x, z] points. */
  function boundsOfPoints(points) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of points) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    return { minX, maxX, minZ, maxZ };
  }

  /**
   * Hash every canvas drawing call made by drawWater and drawObstacles whose bounds intersect area.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} area Raster bounds to scope the fingerprint to.
   * @param {number} scale Pixels per metre.
   * @param {(sheet: object) => void} drawWater Water drawing callback.
   * @param {(sheet: object) => void} [drawObstacles] Obstacle drawing callback.
   * @param {object} [meta] Extra metadata (reach id, answersFor, tiles, join) included in the hash.
   * @returns {string} 64-bit hex fingerprint.
   */
  function fingerprintDrawing(area, scale, drawWater, drawObstacles, meta = {}) {
    const hash = createHash();
    hash.add({ area, scale, meta });
    const style = {
      fillStyle: "#000",
      strokeStyle: "#000",
      lineWidth: 1,
      lineCap: "butt",
      lineJoin: "miter",
    };
    let currentPoints = null;
    let currentBounds = null;
    let isClosed = false;
    const context = new Proxy(
      {},
      {
        get(_, prop) {
          if (prop === "closePath")
            return () => {
              isClosed = true;
            };
          if (prop === "fill") {
            return () => {
              if (currentPoints && currentBounds && intersectsArea(currentBounds, area)) {
                hash.add(["fill", style.fillStyle, isClosed, currentPoints]);
              }
            };
          }
          if (prop === "stroke") {
            return () => {
              const lw = Number(style.lineWidth) || 1;
              const pad = Math.max(lw, lw / scale) + 1;
              if (currentPoints && currentBounds && intersectsArea(currentBounds, area, pad)) {
                hash.add([
                  "stroke",
                  style.strokeStyle,
                  style.lineWidth,
                  style.lineCap,
                  style.lineJoin,
                  isClosed,
                  currentPoints,
                ]);
              }
            };
          }
          return (...args) => {
            hash.add(String(prop));
            hash.add(args);
          };
        },
        set(_, prop, value) {
          style[String(prop)] = value;
          return true;
        },
      },
    );
    const sheet = {
      context,
      trace(points) {
        currentPoints = points;
        currentBounds = points.length ? boundsOfPoints(points) : null;
        isClosed = false;
      },
      square(point, half) {
        const bounds = {
          minX: point[0] - half,
          maxX: point[0] + half,
          minZ: point[1] - half,
          maxZ: point[1] + half,
        };
        if (intersectsArea(bounds, area)) {
          hash.add(["square", style.fillStyle, point, half]);
        }
      },
    };
    drawWater(sheet);
    hash.add("|OBSTACLES|");
    drawObstacles?.(sheet);
    return hash.hex();
  }

  /** Hash a reach's flow-solver inputs (weir, constants, bounds, cuts) into a 64-bit hex fingerprint. */
  function fingerprintFlowInputs(reachId, info) {
    const hash = createHash();
    hash.add({ reachId, ...info });
    return hash.hex();
  }

  /** Hash a leaving-flow profile (Map<number, number> or Array<[number, number]>) into a 64-bit hex string. */
  function hashLeaving(leaving) {
    const hash = createHash();
    const entries = [...(leaving instanceof Map ? leaving.entries() : leaving)];
    entries.sort((a, b) => a[0] - b[0]);
    for (const [coord, flow] of entries) {
      hash.add(coord);
      hash.add(Math.round(flow * 1e6));
    }
    return hash.hex();
  }

  /** Validate structural shape and hash of a baked leaving-flow profile before using it as an inlet. */
  function isValidLeaving(leaving, expectedHash) {
    if (!Array.isArray(leaving)) return false;
    for (const entry of leaving) {
      if (
        !Array.isArray(entry) ||
        entry.length !== 2 ||
        !Number.isFinite(entry[0]) ||
        !Number.isFinite(entry[1])
      )
        return false;
    }
    return expectedHash ? hashLeaving(leaving) === expectedHash : true;
  }

  /** Combine clearance, flowInputs, and upstreamLeavingHash into a reach's current fingerprint. */
  function combineCurrentFingerprint(clearanceFp, flowInputsFp, upstreamLeavingHash) {
    const hash = createHash();
    hash.add([clearanceFp, flowInputsFp, upstreamLeavingHash ?? ""]);
    return hash.hex();
  }

  const sources = {};
  const liveClearance = new Map();
  const liveFlowInputs = new Map();
  let firstStaleIndex = Infinity;
  let manifestChecked = false;
  let keepRaw = false;

  /** Fingerprint a reach clearance descriptor, including any join drawing inputs (water + obstacles) scoped to its raster area. */
  function fingerprintReachClearance(desc) {
    const joinArea = desc.join
      ? WeirPool.tiles.grow(desc.join.area, WeirPool.clearanceField.JOIN_REACH)
      : null;
    const joinFp = desc.join
      ? fingerprintDrawing(joinArea, 1, desc.join.drawWater, desc.join.drawObstacles, {
          kind: "join",
          wanted: desc.join.area,
        })
      : null;
    return fingerprintDrawing(desc.area, 1, desc.drawWater, desc.drawObstacles, {
      id: desc.id,
      answersFor: desc.answersFor,
      tiles: desc.tiles,
      join: joinFp,
    });
  }

  /** Validate structural shape of a baked tiled-field section (columns, rows, minX, minZ, tiles array). */
  function isValidTileSection(section) {
    if (!section || typeof section !== "object") return false;
    if (
      !Number.isInteger(section.columns) ||
      !Number.isInteger(section.rows) ||
      section.columns <= 0 ||
      section.rows <= 0 ||
      !Number.isFinite(section.minX) ||
      !Number.isFinite(section.minZ) ||
      !Array.isArray(section.tiles)
    )
      return false;
    return section.tiles.every(
      (entry) =>
        Array.isArray(entry) &&
        entry.length === 3 &&
        Number.isInteger(entry[0]) &&
        Number.isInteger(entry[1]) &&
        typeof entry[2] === "string",
    );
  }

  /** Run the fast all-reach boot recorder scan against BAKED_MANIFEST (~6 ms total). */
  function scanManifest(reachDescriptors, flowInputsFor) {
    manifestChecked = true;
    firstStaleIndex = Infinity;
    const manifest = WeirPool.BAKED_MANIFEST;
    const isManifestValid = manifest && manifest.format === FORMAT && manifest.reaches;
    for (let i = 0; i < reachDescriptors.length; i++) {
      const desc = reachDescriptors[i];
      const cFp = fingerprintReachClearance(desc);
      liveClearance.set(desc.id, cFp);
      const fFp = fingerprintFlowInputs(desc.id, flowInputsFor(desc.id));
      liveFlowInputs.set(desc.id, fFp);
      const entry = isManifestValid ? manifest.reaches[desc.id] : null;
      if (!entry || entry.clearance !== cFp || entry.flowInputs !== fFp) {
        if (firstStaleIndex === Infinity) firstStaleIndex = i;
      }
    }
    return firstStaleIndex;
  }

  /** Check whether a reach's baked clearance matches FORMAT, bakeId, structure, and live clearance fingerprint. */
  function isClearanceValid(id, baked = WeirPool.BAKED_FIELDS?.[id]) {
    const manifest = WeirPool.BAKED_MANIFEST;
    if (!baked || !manifest || baked.format !== FORMAT || baked.bakeId !== manifest.bakeId)
      return false;
    const live = liveClearance.get(id);
    return Boolean(
      live && baked.fingerprints?.clearance === live && isValidTileSection(baked.clearance),
    );
  }

  /** Check whether a reach's baked current is valid, including structure and the full upstream clearance + flow-input chain. */
  function isCurrentValid(id, reachIndex, prevId, baked = WeirPool.BAKED_FIELDS?.[id]) {
    const manifest = WeirPool.BAKED_MANIFEST;
    if (!isClearanceValid(id, baked) || !isValidTileSection(baked.current)) return false;
    if (reachIndex >= firstStaleIndex) return false;
    const prevHash = prevId ? manifest.reaches[prevId]?.leavingHash : "";
    if (prevId && baked.upstreamLeavingHash !== prevHash) return false;
    const expected = combineCurrentFingerprint(
      liveClearance.get(id),
      liveFlowInputs.get(id),
      prevHash,
    );
    return baked.fingerprints?.current === expected;
  }

  /** Record a diagnostic source note for a reach field ("baked" or "worked out (...)"). */
  function recordSource(id, kind, status) {
    sources[id] ??= {};
    sources[id][kind] = status;
  }

  return {
    FORMAT,
    sources,
    get keepRaw() {
      return keepRaw;
    },
    set keepRaw(value) {
      keepRaw = Boolean(value);
    },
    get firstStaleIndex() {
      return firstStaleIndex;
    },
    get isScanned() {
      return manifestChecked;
    },
    createHash,
    encodeClearance,
    decodeClearance,
    encodeCurrent,
    decodeCurrent,
    fingerprintDrawing,
    fingerprintReachClearance,
    fingerprintFlowInputs,
    isValidTileSection,
    isValidLeaving,
    hashLeaving,
    combineCurrentFingerprint,
    scanManifest,
    isClearanceValid,
    isCurrentValid,
    liveClearanceFor: (id) => liveClearance.get(id),
    liveFlowInputsFor: (id) => liveFlowInputs.get(id),
    recordSource,
  };
})();
