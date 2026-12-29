/*
 * The slipway before the brick boathouse on Eel Pie Island, after a photograph from the Embankment: broad worn slabs that spread out
 * before the grey boathouses next door as they go down into the water, with rails and timber cradles on them and a boat under a blue
 * cover drawn up at the top. Where it lies is in src/eel-pie-moorings.js, as boats have to be kept off it.
 */
WeirPool.eelPieSlipway = (() => {
  const { util, houseboats, eelPieMoorings } = WeirPool;
  const { lerp, rodBetween } = util;
  const { SLIPWAY } = eelPieMoorings;
  const { origin, right, width, back, out, level, spread } = SLIPWAY;
  const [TIMBER, WEATHERED, TARPAULIN, RUST] = [0x4d4136, 0x77695a, 0x2f6fb0, 0x6b4a38];
  /** Metres back from the quay's line that the part before the grey boathouses starts. */
  const SIDE_BACK = 1.6;

  /** Find how wide the slabs are at a place down the slope: as wide as the slip's head, then spreading over the water. */
  const widthAt = (v) =>
    v >= SIDE_BACK ? width : lerp(width, spread, Math.min(1, (SIDE_BACK - v) / 5));

  /** Find the height of the slabs at metres along and back from the quay's line. */
  function heightAt(u, v) {
    const slope = v > 0 ? lerp(level, 2.65, v / back) : level + v * 0.27;
    return slope - Math.max(0, u - width) * 0.075;
  }

  /** Find a place on the slabs on the map, so high above them. */
  const at = (u, v, rise = 0) => [
    origin[0] + right[0] * u + right[1] * v,
    heightAt(u, v) + rise,
    origin[1] + right[1] * u - right[0] * v,
  ];

  /** Lay a flat piece between four corners that run anticlockwise as seen from above. */
  function piece([a, b, c, d], color) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3),
    );
    geometry.computeVertexNormals();
    return { geometry, color };
  }

  /** Choose a slab's colour: pale and dry at the top, stained green below, and dark where the tide leaves it wet. */
  function slabColor(v, random) {
    const dry = new THREE.Color([0x9d978a, 0x8f897c, 0xa7a092][Math.floor(random() * 3)]);
    const stained = new THREE.Color(random() < 0.4 ? 0x6d7056 : 0x757162);
    const wet = new THREE.Color(0x55533f);
    const color = dry.lerp(stained, Math.min(1, Math.max(0, (4.5 - v) / 7) + random() * 0.25));
    return color.lerp(wet, v < -2.6 ? 0.7 : 0).getHex();
  }

  /** Lay the slabs in rows, with dark joints between them and a few that have sunk. */
  function slabParts() {
    const random = util.seededRandom(1855);
    const rows = 11;
    const parts = [];
    for (let row = 0; row < rows; row++) {
      const [high, low] = [0, 1].map((step) => lerp(back, -out, (row + step) / rows));
      const [wideHigh, wideLow] = [widthAt(high), widthAt(low)];
      const count = Math.round((wideHigh + wideLow) / 2 / 1.9);
      const joint = 0.045;
      const corners = (from, to, inset, rise) => [
        at(from * wideLow + inset, low + inset, rise),
        at(from * wideHigh + inset, high - inset, rise),
        at(to * wideHigh - inset, high - inset, rise),
        at(to * wideLow - inset, low + inset, rise),
      ];
      parts.push(piece(corners(0, 1, 0, -0.05).reverse(), 0x3d3c30));
      for (let i = 0; i < count; i++) {
        const shift = row % 2 ? 0.4 / count : 0;
        const [from, to] = [i ? i / count + shift : 0, i < count - 1 ? (i + 1) / count + shift : 1];
        const rise = random() < 0.12 ? -0.03 : random() * 0.02;
        parts.push(piece(corners(from, to, joint, rise).reverse(), slabColor(low, random)));
      }
      parts.push(
        piece(
          [
            at(wideLow, low),
            at(wideHigh, high),
            at(wideHigh, high, -3),
            at(wideLow, low, -3),
          ].reverse(),
          0x5b584a,
        ),
      );
    }
    return parts;
  }

  /** Lay a squared timber or a rail between two places on the slabs, each as [along, back, rise]. */
  const timber = (from, to, thick = 0.1, color = TIMBER) => ({
    geometry: rodBetween(at(...from), at(...to), thick, 4),
    color,
  });

  /** Lay two old rails down the slip on sleepers, with loose timbers beside them. */
  function railParts() {
    const sleepers = Array.from({ length: 7 }, (_, i) => 6.6 - i * 1.5);
    return [
      ...[2, 3.7].map((u) => timber([u, 7.2, 0.12], [u, -4.2, 0.12], 0.06, RUST)),
      ...sleepers.map((v) => timber([1.5, v, 0.03], [4.2, v, 0.03], 0.1)),
      timber([5.2, 1.2, 0.08], [6.4, -2.2, 0.08], 0.09, WEATHERED),
      timber([5.7, 1.4, 0.08], [6.7, -1.9, 0.08], 0.09, WEATHERED),
      timber([0.7, 5.8, 0.1], [1, 1.6, 0.1], 0.12, WEATHERED),
      timber([12, -0.4, 0.1], [15.2, 0.6, 0.1], 0.12, WEATHERED),
    ];
  }

  /** Build a timber cradle round a boat, by the middle of it and half its width and length. */
  const cradleParts = ([u, v], half, long) =>
    [-long, long].flatMap((end) => [
      timber([u - half, v + end, 0.25], [u + half, v + end, 0.25], 0.12),
      ...[-1, 1].flatMap((side) => [
        timber([u + side * half, v + end, 0], [u + side * half, v + end, 1.25], 0.09, WEATHERED),
        timber([u + side * half, v + end, 0.1], [u + side * half * 0.4, v + end, 0.7], 0.08),
      ]),
    ]);

  /** Draw a boat up on the slabs with its bow to the water, so high above them. */
  function boatParts(boat, [u, v], rise) {
    const place = at(u, v, rise);
    const [topX, topY, topZ] = at(u, v + 1);
    const [footX, footY, footZ] = at(u, v);
    const tilt = Math.atan2(topY - footY, 1);
    const angle = Math.atan2(footX - topX, footZ - topZ);
    return houseboats.partsOf(boat).map(({ geometry, color }) => ({
      geometry: geometry
        .rotateX(tilt)
        .rotateY(angle)
        .translate(...place),
      color,
    }));
  }

  /** List all of it as parts to merge. */
  function listParts() {
    const covered = { kind: "covered", length: 6.6, color: 0xe9e7df, roof: TARPAULIN };
    const tender = { kind: "dinghy", length: 3.8, color: 0x8d949a, roof: 0x8a7452 };
    return [
      ...slabParts(),
      ...railParts(),
      ...cradleParts([8.1, 4.4], 1.35, 1.5),
      ...boatParts(covered, [8.1, 4.4], 0.75),
      ...cradleParts([2.85, 5], 0.8, 1),
      ...boatParts(tender, [2.85, 5], 0.6),
    ];
  }

  return { listParts };
})();
