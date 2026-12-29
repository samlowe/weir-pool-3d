/* The shingle at Petersham Draw Dock and the grassy, locally undercut towpath bank upstream.
 * Use one surface across the two returns of the beach: both sides rise continuously out of the slip. */
WeirPool.riverLaneBank = (() => {
  const { util, world, shapedBanks } = WeirPool;
  const { seededRandom, lerp, smoothstep } = util;
  const { heightOn, patchiness, createMesh } = shapedBanks;
  const top = world.LEVELS.ground;
  const angle = Math.atan2(3, 4.3);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  /** Metres across and up the lane from the last point of the mapped road. */
  const local = ([x, z]) => [
    (x - 981.5) * cos - (z + 2064.3) * sin,
    (x - 981.5) * sin + (z + 2064.3) * cos,
  ];
  const at = (s, d) => [981.5 + s * cos + d * sin, -2064.3 - s * sin + d * cos];
  const map = WeirPool.reaches.find("petersham")?.map;
  if (!map) return undefined;
  const cutIndex = map.cuts.find((cut) => cut.direction === "downstream").edge;
  const edge = map.water
    .slice(cutIndex + 1)
    .filter(([x, z]) => x >= 708 && x <= 995 && z >= -2103 && z < -1900)
    .map(local)
    .toReversed();
  const shore = (s) => heightOn(edge, s);
  /** Select whole bank steps between mapped corners; leave the opposite bank alone. */
  function isBuiltAt(x, z) {
    const [s, d] = local([x, z]);
    return s > -258.5 && s < 12.8 && Math.abs(d - shore(s)) < 1;
  }
  const tidalProfile = world.BANK_PROFILES.tidal.toReversed();
  /** Broader remnants of gravel alternate with exposed earth and low turf shelves. */
  function section(s) {
    const foot = shore(s);
    const bend = patchiness(s, 14, 0.12);
    const gravel = patchiness(s, 3, 0.059);
    const endBlend = Math.min(smoothstep(-258.5, -242, s), 1 - smoothstep(9.5, 12.8, s));
    const toe = lerp(0.4, 0.18 + gravel * 1.36, endBlend);
    const crest = lerp(2.4, 4.5 + bend * 2.5 + gravel * 1.5, endBlend);
    const width = 1 - smoothstep(4.5, 10.5, Math.abs(s));
    const profile = [
      [-3, -1.2],
      [0, 0],
      [toe, 0.23 + 0.22 * bend],
      [toe + 0.42, 0.6 + 0.67 * bend],
      [crest - 1.55, 1.78 + 0.37 * gravel],
      [crest, top + 0.025],
      [crest + 1, top + 0.025],
    ];
    const apron = 1 - smoothstep(10.5, 14, Math.abs(s));
    const back = lerp(crest + 1.5, 23 - foot, apron);
    return { s, foot, width, profile, crest, back, endBlend };
  }
  /** The road meets the level apron at 20 m. The low shoulders blend into the natural bank at either side. */
  function height({ s, foot, width, profile, crest, endBlend }, d) {
    const rough = patchiness(s, d, 1.5) - 0.5;
    const natural =
      heightOn(profile, d) +
      rough * 0.25 * smoothstep(0, 0.6, d) * (1 - smoothstep(crest - 1, crest, d));
    const standard = heightOn(tidalProfile, d);
    const tuck = smoothstep(12.8, 14.5, s) * 0.18;
    const bank = lerp(standard, natural, endBlend) - tuck * (1 - smoothstep(2.2, 3.2, d));
    const ramp = d < 0 ? d * 0.32 : Math.min(top + 0.025, (d * (top + 0.025)) / (20 - foot));
    return lerp(bank, ramp, width);
  }
  /** Match the standard tidal bank gradient so the ends of the shaped bank meet it without a colour step. */
  function standardTint(y) {
    const stops = [
      [-1.1, 0x443d2e],
      [0.2, 0x675b41],
      [1.15, 0x79744d],
      [2.35, 0x67783d],
      [2.75, 0x6d8442],
    ];
    for (let i = 1; i < stops.length; i++) {
      const [y0, c0] = stops[i - 1],
        [y1, c1] = stops[i];
      if (y <= y1 || i === stops.length - 1) {
        const t = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
        return new THREE.Color(c0).lerp(new THREE.Color(c1), t).multiplyScalar(1.14);
      }
    }
    return new THREE.Color(0x6d8442).multiplyScalar(1.14);
  }
  /** Vary the shingle, wet silt and grass by exposure and elevation, not in parallel stripes. */
  function tint({ s, foot, width, endBlend }, d, y) {
    const patch = patchiness(s, d, 0.75);
    const grass =
      smoothstep(0.5, 1.7, y + 0.95 * patch) * (1 - smoothstep(0.24, 0.84, width + 0.22 * patch));
    const soil = new THREE.Color(0x78664f).lerp(new THREE.Color(0x494032), patch);
    const turf = new THREE.Color(0x445c2d).lerp(new THREE.Color(0x81904b), patch);
    const lane = new THREE.Color(0xa38d74).lerp(
      new THREE.Color(0x655e59),
      smoothstep(2.5, 8, d + patch),
    );
    const towpath = 1 - smoothstep(1.05, 1.55, Math.abs(d + foot - 6.4));
    if (Math.abs(s) < 14) turf.lerp(new THREE.Color(0xb9ac90), towpath);
    const natural = soil
      .lerp(lane, width)
      .lerp(turf, grass)
      .multiplyScalar(0.51 + 0.49 * smoothstep(-0.08, 0.35, y));
    return standardTint(y).lerp(natural, endBlend);
  }
  /** Sample the same surface for the scattered gravel at the foot of the slip. */
  function heightAt(s, inland) {
    const p = section(s);
    return height(p, inland - p.foot);
  }
  /** Sample the sharp bends beside the beach more closely than the long towpath. */
  function sections() {
    const samples = [
      -262,
      -32,
      -15,
      19.5,
      ...edge.map(([s]) => s).filter((s) => s > -262 && s < 19.5),
    ].sort((a, b) => a - b);
    const rows = [];
    for (let i = 1; i < samples.length; i++) {
      const start = samples[i - 1],
        end = samples[i];
      const count = Math.ceil((end - start) / (start < -15 ? 0.85 : 0.25));
      for (let j = 0; j < count; j++) rows.push(section(lerp(start, end, j / count)));
    }
    rows.push(section(samples.at(-1)));
    return rows;
  }
  const sectionsAlongBank = sections();
  /** Cut only beneath the new mesh, with an overlap on the flat ground at the crest. */
  const cutRows = sectionsAlongBank.filter(({ s }) => s >= -258.5 && s <= 12.8);
  const cut = [
    ...cutRows.map(({ s, foot }) => at(s, foot - 1.4)),
    ...cutRows
      .toReversed()
      .map(({ s, foot, back }) =>
        at(s, foot + (Math.abs(s) < 10.5 ? back - 1.2 : Math.min(back - 0.8, 8))),
      ),
  ];
  /** Build a smooth vertex-coloured surface over rows of points so the towpath and seam blends have no stair-steps. */
  function smoothSurface(rows, colorAt, size) {
    const columns = rows[0].length;
    const positions = [],
      uvs = [],
      colors = [],
      index = [];
    for (let i = 0; i < rows.length; i++) {
      for (let j = 0; j < columns; j++) {
        const [x, y, z] = rows[i][j];
        const color = colorAt(i, j);
        positions.push(x, y, z);
        uvs.push(x / size, z / size);
        colors.push(color.r, color.g, color.b);
        if (i < rows.length - 1 && j < columns - 1) {
          const here = i * columns + j,
            next = (i + 1) * columns + j;
          index.push(here, here + 1, next, next, here + 1, next + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }
  /** Build the beach and exposed bank with a shared, fine-grained surface. */
  function buildSlip(map) {
    const rows = sectionsAlongBank.map((p) => {
      const distances = [
        -3,
        -0.5,
        0,
        ...Array.from({ length: 12 }, (_, i) => ((i + 1) * p.crest) / 12),
        ...Array.from({ length: 18 }, (_, i) => lerp(p.crest, p.back, (i + 1) / 18)),
      ];
      return distances.map((d) => {
        const [x, z] = at(p.s, p.foot + d);
        return [x, height(p, d), z];
      });
    });
    const colorAt = (i, j) => {
      const [x, y, z] = rows[i][j];
      const p = sectionsAlongBank[i];
      return tint(p, local([x, z])[1] - p.foot, y);
    };
    return createMesh(smoothSurface(rows, colorAt, 4), { map });
  }
  /** Scatter low leafy drifts along the lip, with sedges at the toe and bare gaps between colonies. */
  function plants() {
    const random = seededRandom(1712),
      result = [];
    for (let s = -258; s < 12; s += 0.27) {
      if (Math.abs(s) < 7) continue;
      const p = section(s);
      const colony = patchiness(s, 2, 0.16);
      for (const band of [0, 1, 2]) {
        const wet = band === 0;
        if (random() > (wet ? 1.9 * (colony - 0.38) : 0.22 + colony)) continue;
        const d = wet ? random() * 0.85 : lerp(0.33, 1.08, (random() + band - 1) / 2) * p.crest;
        const [x, z] = at(s, p.foot + d);
        const size = (wet ? 1.22 : 0.75) * (0.36 + random() * 0.7) * (0.45 + colony);
        const straw = wet && random() < 0.26;
        result.push({
          species: wet ? "reeds" : "shrub",
          x,
          z,
          y: height(p, d) - size * 0.19,
          height: size,
          breadth: size * (wet ? 1 : 1.95),
          tint: straw ? [0.12, 0.36, 0.44] : [0.21 + 0.08 * random(), 0.38, 0.15 + random() * 0.17],
          staysGreen: true,
        });
      }
    }
    return result;
  }
  return { at, angle, isBuiltAt, cut, buildSlip, plants, heightAt, shore };
})();
