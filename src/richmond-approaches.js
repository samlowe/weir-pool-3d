/*
 * The land approaches to Richmond Railway Bridge and Twickenham Bridge, and what runs over their decks. Each bank has an arch over
 * the towpath; past it the railway runs on brick arches and then an embankment, and the road on an embankment that falls to the
 * ground. Heights and lengths past the river spans are estimated, not surveyed.
 */
WeirPool.richmondApproaches = (() => {
  const { util, world, richmondCrossings: crossings } = WeirPool;
  const { ground } = world.LEVELS;
  const PIER_FACE = 45;
  const TOWPATH_ARCH = { from: 47, to: 55, spring: ground + 2.2, crown: ground + 4.6 };
  /** Where the masonry ends and the earth begins, by crossing and by the sign of its bank: 1 for Surrey. */
  const MASONRY_END = { rail: { 1: 111, "-1": 59 }, road: { 1: 67, "-1": 67 } };
  /** The railway's brick arches over Old Deer Park. */
  const VIADUCT = { pier: 2, span: 7, spring: ground + 2.4, crown: ground + 4.9 };
  const EMBANKMENT = { step: 8, batter: 1.5 };
  const COLOR = {
    precast: 0xc6b496,
    shade: 0x8d8069,
    brick: 0x96705a,
    brickShade: 0x6d5243,
    coping: 0xcdc4ad,
    grass: 0x587238,
    asphalt: 0x57585b,
    pavement: 0xaaa59a,
    marking: 0xe8e6da,
    ballast: 0x6c6259,
    rail: 0x3d4245,
  };

  /** Lay out one crossing's faces in metres towards Surrey (s), upstream (t) and height (y). */
  function createBuilder(kit, { kind, frame, width }) {
    const half = width / 2;
    const at = (s, t, y) => frame.at(t, y, s);
    const isRail = kind === "rail";
    const masonry = isRail ? kit.surfaces.brick : kit.surfaces.render;
    const color = isRail ? COLOR.brick : COLOR.precast;
    const shade = isRail ? COLOR.brickShade : COLOR.shade;

    /** Add a flat convex face given as [s, t, y] corners in either order, turned to face the given [s, t, y] way. */
    function face(corners, way, paint, surface = kit.surfaces.plain) {
      const points = corners.map((corner) => at(...corner));
      const [a, b, c] = points.map((point) => new THREE.Vector3(...point));
      const normal = b.sub(a).cross(c.sub(a));
      const outward = new THREE.Vector3(...at(...way)).sub(new THREE.Vector3(...at(0, 0, 0)));
      const uvs = corners.map(([s, t, y]) => (way[2] ? [s, t] : [s + t, y]));
      if (normal.dot(outward) < 0) {
        points.reverse();
        uvs.reverse();
      }
      kit.addPanel(surface, points, uvs, paint);
    }

    /** Clad both sides between two places along the bridge, from a lower [from, to] pair of heights to an upper one. */
    function sides([from, to], lows, highs, paint = color, surface = masonry, out = 0) {
      for (const side of [-1, 1]) {
        const t = side * (half + out);
        const corners = [
          [from, t, lows[0]],
          [to, t, lows[1]],
          [to, t, highs[1]],
          [from, t, highs[0]],
        ];
        face(corners, [0, side, 0], paint, surface);
      }
    }

    /** Close the width of the bridge with an upright face at one place along it. */
    function end(s, [low, high], facing) {
      const corners = [
        [s, -half, low],
        [s, half, low],
        [s, half, high],
        [s, -half, high],
      ];
      face(corners, [facing, 0, 0], color, masonry);
    }

    /** Raise solid masonry under the deck. */
    function mass(from, to, top) {
      sides([from, to], [-1, -1], [top, top]);
      end(from, [-1, top], -1);
      end(to, [-1, top], 1);
    }

    /** Span an opening with a segmental arch, with its spandrels, its underside and a ring of darker voussoirs. */
    function arch(from, to, { spring, crown }, top) {
      const steps = 14;
      const soffit = (i) => spring + (crown - spring) * Math.sqrt(1 - (i / (steps / 2) - 1) ** 2);
      const place = (i) => util.lerp(from, to, i / steps);
      for (let i = 0; i < steps; i++) {
        const along = [place(i), place(i + 1)];
        const lows = [soffit(i), soffit(i + 1)];
        sides(along, lows, [top, top]);
        sides(along, lows, [lows[0] + 0.4, lows[1] + 0.4], shade, kit.surfaces.plain, 0.05);
        face(
          [
            [along[0], -half, lows[0]],
            [along[1], -half, lows[1]],
            [along[1], half, lows[1]],
            [along[0], half, lows[0]],
          ],
          [0, 0, -1],
          shade,
          masonry,
        );
      }
    }

    /** Heap a grassed embankment along the bridge, with a wing wall holding it at its river end. */
    function embankment(from, to, sign, heightAt) {
      const count = Math.ceil((to - from) / EMBANKMENT.step);
      const spread = (u) => half + EMBANKMENT.batter * (heightAt(u) - ground);
      for (let i = 0; i < count; i++) {
        const [a, b] = [i, i + 1].map((j) => util.lerp(from, to, j / count));
        for (const side of [-1, 1]) {
          const corners = [
            [sign * a, side * half, heightAt(a)],
            [sign * b, side * half, heightAt(b)],
            [sign * b, side * spread(b), ground - 0.1],
            [sign * a, side * spread(a), ground - 0.1],
          ];
          face(corners, [0, side, 1], COLOR.grass);
        }
      }
      for (const side of [-1, 1]) {
        const corners = [
          [sign * from, side * half, ground - 0.1],
          [sign * from, side * spread(from), ground - 0.1],
          [sign * from, side * half, heightAt(from)],
        ];
        face(corners, [-sign, 0, 0], color, masonry);
      }
    }

    /** Lay a level or sloping strip on the deck, between two offsets upstream. */
    function strip([from, to], [near, far], [fromHeight, toHeight], paint) {
      const corners = [
        [from, near, fromHeight],
        [to, near, toHeight],
        [to, far, toHeight],
        [from, far, fromHeight],
      ];
      face(corners, [0, 0, 1], paint);
    }

    /** Surface the deck: a carriageway between pavements with its centre line, or ballast and rails. */
    function deckTop(along, heights) {
      const [from, to] = along;
      if (isRail) {
        strip(along, [-half, half], heights, COLOR.ballast);
        for (const t of [-3.05, -1.61, 1.61, 3.05]) {
          const top = heights.map((y) => y + 0.19);
          strip(along, [t - 0.07, t + 0.07], top, COLOR.rail);
        }
        return;
      }
      const kerb = half - 3.2;
      const raised = (by) => heights.map((y) => y + by);
      strip(along, [-kerb, kerb], raised(0.02), COLOR.asphalt);
      for (const side of [-1, 1])
        strip(along, [side * kerb, side * half], raised(0.04), COLOR.pavement);
      const step = 6;
      for (let s = Math.ceil(from / step) * step; s + step / 2 <= to; s += step) {
        const heightAt = (x) => util.lerp(...heights, (x - from) / (to - from)) + 0.05;
        strip(
          [s, s + step / 2],
          [-0.08, 0.08],
          [heightAt(s), heightAt(s + step / 2)],
          COLOR.marking,
        );
      }
    }

    /** Carry the deck along an approach, with a slab under it and a solid parapet at each side. */
    function deck(from, to, sign, heightAt) {
      const count = Math.ceil((to - from) / EMBANKMENT.step);
      for (let i = 0; i < count; i++) {
        const us = [i, i + 1].map((j) => util.lerp(from, to, j / count));
        const along = us.map((u) => sign * u);
        const heights = us.map(heightAt);
        const lift = (by) => heights.map((y) => y + by);
        sides(along, lift(-0.6), heights, COLOR.coping, kit.surfaces.render, 0.2);
        sides(along, heights, lift(1.05), color, masonry, 0.2);
        sides(along, heights, lift(1.05), color, masonry, -0.15);
        for (const side of [-1, 1])
          strip(along, [side * (half - 0.15), side * (half + 0.2)], lift(1.05), COLOR.coping);
        if (sign > 0) deckTop(along, heights);
        else deckTop([along[1], along[0]], [heights[1], heights[0]]);
      }
    }

    /** Run a flight of steps down the side of the road bridge's abutment to the towpath. */
    function stairs(sign, from, to, top) {
      const steps = 40;
      const rise = (top - ground) / steps;
      const run = (to - from) / steps;
      for (const side of [-1, 1]) {
        const [near, far] = [side * (half + 0.2), side * (half + 2.2)];
        for (let i = 0; i < steps; i++) {
          const [a, b] = [i, i + 1].map((j) => sign * (from + j * run));
          const y = ground + (i + 1) * rise;
          strip([a, b], [near, far], [y, y], COLOR.coping);
          face(
            [
              [a, near, y - rise],
              [a, far, y - rise],
              [a, far, y],
              [a, near, y],
            ],
            [-sign, 0, 0],
            COLOR.shade,
          );
          const wall = [
            [a, far, ground - 0.2],
            [b, far, ground - 0.2],
            [b, far, y + 0.9],
            [a, far, y + 0.9 - rise],
          ];
          for (const way of [side, -side]) face(wall, [0, way, 0], color, masonry);
        }
      }
    }

    /** Stand square brick pylons with stone caps at the ends of the river spans. */
    function pylons(sign, top) {
      const sizes = [
        [-1, top + 1.5, 2.3, color, masonry],
        [top + 1.5, top + 1.85, 2.7, COLOR.coping, kit.surfaces.render],
      ];
      for (const side of [-1, 1]) {
        const corner = kit.createFrame([0, 0], [1, 0]);
        for (const [low, high, size, paint, surface] of sizes) {
          const [x, , z] = at(sign * (PIER_FACE + 1), side * (half + 0.3), 0);
          const rect = [x - size / 2, x + size / 2, -z - size / 2, -z + size / 2];
          kit.addMass(corner, rect, [low - ground, high - ground], surface, paint);
        }
      }
    }

    return { arch, deck, deckTop, embankment, mass, pylons, sides, stairs };
  }

  /** Build the approach on one bank, from the end pier of the river spans outwards. */
  function approach(builder, { kind, deck, end }, sign) {
    const isRail = kind === "rail";
    const masonryEnd = MASONRY_END[kind][sign];
    const fallFrom = isRail ? end - 50 : masonryEnd;
    const fall = deck - ground - 0.25;
    const heightAt = (u) => deck - fall * util.clamp((u - fallFrom) / (end - fallFrom), 0, 1);
    const along = (from, to) => (sign > 0 ? [from, to] : [-to, -from]);
    const slabFoot = deck - 0.6;
    const { from, to } = TOWPATH_ARCH;

    builder.mass(...along(PIER_FACE, from), slabFoot);
    builder.arch(...along(from, to), TOWPATH_ARCH, slabFoot);
    let built = to;
    const { pier, span } = VIADUCT;
    while (isRail && built + 2 * pier + span <= masonryEnd) {
      builder.mass(...along(built, built + pier), slabFoot);
      builder.arch(...along(built + pier, built + pier + span), VIADUCT, slabFoot);
      built += pier + span;
    }
    builder.mass(...along(built, masonryEnd), slabFoot);
    builder.deck(to, end, sign, heightAt);
    builder.embankment(masonryEnd, end, sign, heightAt);
    if (isRail) builder.pylons(sign, deck);
    else builder.stairs(sign, to, masonryEnd, deck);
  }

  /** Add both bridges' approaches and deck surfaces to the riverside's material batches. */
  function build(kit) {
    for (const crossing of crossings.all) {
      if (crossing.kind === "lock") continue;
      const builder = createBuilder(kit, crossing);
      for (const sign of [-1, 1]) approach(builder, crossing, sign);
      const { deck } = crossing;
      builder.deckTop([-TOWPATH_ARCH.to, TOWPATH_ARCH.to], [deck, deck]);
    }
  }

  /** Scatter scrub over the sides of the embankments. */
  function listPlants() {
    const random = util.seededRandom(1933);
    const plants = [];
    for (const { kind, frame, width, deck, end } of crossings.all) {
      if (kind === "lock") continue;
      for (const sign of [-1, 1]) {
        for (let u = MASONRY_END[kind][sign] + 5; u < end - 55; u += 2.5) {
          for (const side of [-1, 1]) {
            const down = 0.25 + random() * 0.75;
            const out = width / 2 + down * EMBANKMENT.batter * (deck - ground);
            const [x, , z] = frame.at(side * out, 0, sign * u);
            const y = deck - down * (deck - ground) - 0.3;
            const size = 1.6 + random() * 2.4;
            plants.push(WeirPool.eelPieGreenery.grow(["shrub", x, z, size, size * 1.3, y]));
          }
        }
      }
    }
    return plants;
  }

  return { build, listPlants, riverEnd: TOWPATH_ARCH.to };
})();
