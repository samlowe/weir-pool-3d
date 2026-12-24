/* The inside of the launch and barge locks: weathered walls, their coping, and the ladders and chains hung down them. */

/**
 * Line the chambers of the launch and barge locks, adding to the lock island's shared surfaces.
 * @param {object} kit Drawing helpers, surfaces and colours from createLockIslands.
 * @returns {THREE.Texture} The artwork for the "chambers" surface.
 */
WeirPool.addLockChambers = ({
  surfaces,
  addPanel,
  frameBetween,
  addBox,
  addRod,
  addLadder,
  COLOR,
}) => {
  const { world, util, lockIslandFrame } = WeirPool;
  const { LEVELS, lockPools, isGateway } = world;
  const { lerp, clamp, seededRandom, canvasTexture } = util;
  const { toWorld } = lockIslandFrame;
  const GROUND = LEVELS.ground;
  const random = seededRandom(173);

  const PANEL_WIDTH = 2.7;
  const PANELS_PAINTED = 4;
  const FOOTING = 1.2;
  const COPING = { rise: 0.2, drop: 0.12, breadth: 0.45, overhang: 0.05 };
  const TIMBER_REACH = { tidal: 9, middle: 4 };
  /** Heights up the artwork, for concrete and for timber: the foot of the wall, the waterline and the top. */
  const ARTWORK = { concrete: [0.502, 0.64, 0.998], timber: [0.002, 0.14, 0.498] };

  const [launch, lowerBarge, upperBarge] = lockPools;
  const chambers = [launch, lowerBarge, upperBarge];
  const tidalHeels = world.tidalGates.flatMap(([first, , last]) => [first, last]);
  const middleHeels = lowerBarge.outline.filter(
    (corner) => upperBarge.outline.includes(corner) && world.clearance(...corner) < -20,
  );

  const distanceBetween = ([ax, az], [bx, bz]) => Math.hypot(bx - ax, bz - az);
  const isNearAny = (point, places, reach) =>
    places.some((place) => distanceBetween(point, place) < reach);

  /** Tell whether a stretch of wall is close enough to a gate to be faced with timber. */
  const isTimbered = (point) =>
    isNearAny(point, tidalHeels, TIMBER_REACH.tidal) ||
    isNearAny(point, middleHeels, TIMBER_REACH.middle);

  /** List a chamber's walls, each in a frame whose across axis points out over the water. */
  function wallsOf({ outline, level }) {
    return outline.flatMap((start, i) => {
      const end = outline[(i + 1) % outline.length];
      if (isGateway(start, end)) return [];
      const frame = frameBetween(start, end);
      const [x, , z] = frame.at(frame.length / 2, 0, 0.05);
      const isWaterAcross = util.pointInPolygon(x, z, outline);
      return [{ level, frame: isWaterAcross ? frame : frameBetween(end, start), start, end }];
    });
  }

  /** Face a wall with panels from its top down past the waterline, with slim fenders over the joints in the concrete. */
  function addWall({ level, frame }) {
    const count = Math.max(1, Math.round(frame.length / PANEL_WIDTH));
    const width = frame.length / count;
    const heights = [level - FOOTING, level, GROUND + COPING.rise / 2].map((y) => y - GROUND);
    for (let panel = 0; panel < count; panel++) {
      const [from, to] = [panel * width, (panel + 1) * width];
      const [x, , z] = frame.at((from + to) / 2, 0, 0);
      const isTimber = isTimbered([x, z]);
      const rows = isTimber ? ARTWORK.timber : ARTWORK.concrete;
      const left = Math.floor(random() * PANELS_PAINTED) / PANELS_PAINTED;
      const right = left + Math.min(1, width / PANEL_WIDTH) / PANELS_PAINTED;
      const tint = new THREE.Color().setScalar(0.88 + random() * 0.12);
      for (const [low, high] of [
        [0, 1],
        [1, 2],
      ])
        addPanel(
          surfaces.chambers,
          [
            [from, heights[low]],
            [to, heights[low]],
            [to, heights[high]],
            [from, heights[high]],
          ].map(([along, y]) => frame.at(along, y, 0)),
          [
            [left, rows[low]],
            [right, rows[low]],
            [right, rows[high]],
            [left, rows[high]],
          ],
          tint,
        );
      if (isTimber && width > 1)
        addBox(frame, [width, 0.24, 0.1], [(from + to) / 2, -0.32, 0.04], COLOR.greyTimber);
      else if (panel) addFender(frame, from, level);
    }
  }

  /** Bolt a slim timber down a wall, darker towards the water. */
  function addFender(frame, along, level) {
    const [foot, damp, top] = [level - 0.4, level + 0.8, GROUND - 0.12].map((y) => y - GROUND);
    addBox(frame, [0.11, top - damp, 0.09], [along, (top + damp) / 2, 0.03], COLOR.wetTimber);
    addBox(frame, [0.11, damp - foot, 0.09], [along, (damp + foot) / 2, 0.03], COLOR.wetGate);
  }

  /** Lay a pale coping along the top of a chamber's walls, mitred at the corners. */
  function addCoping({ outline }) {
    const count = outline.length;
    const inside = (x, z) => util.pointInPolygon(x, z, outline);
    const edges = outline.map((start, i) => {
      const end = outline[(i + 1) % count];
      const length = distanceBetween(start, end);
      const [nx, nz] = [(end[1] - start[1]) / length, (start[0] - end[0]) / length];
      const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
      const sign = inside(middle[0] + nx * 0.05, middle[1] + nz * 0.05) ? -1 : 1;
      return { out: [nx * sign, nz * sign], length, isWall: !isGateway(start, end) };
    });
    /** Find the direction from a corner in which both neighbouring edges of the coping widen equally. */
    const mitreAt = (i, edge) => {
      const [before, after] = [edges[(i + count - 1) % count], edges[i % count]];
      if (!before.isWall || !after.isWall) return edge.out;
      const spread = 1 + before.out[0] * after.out[0] + before.out[1] * after.out[1];
      return [0, 1].map((axis) => (before.out[axis] + after.out[axis]) / Math.max(spread, 0.3));
    };
    edges.forEach((edge, i) => {
      if (!edge.isWall) return;
      const ends = [i, (i + 1) % count];
      const mitres = [mitreAt(i, edge), mitreAt(i + 1, edge)];
      const at = (end, outward, y) => {
        const [x, z] = outline[ends[end]];
        return [x + mitres[end][0] * outward, y, z + mitres[end][1] * outward];
      };
      const [inner, outer] = [-COPING.overhang, COPING.breadth];
      const [top, lip] = [GROUND + COPING.rise, GROUND - COPING.drop];
      const [outX, outZ] = edge.out;
      for (const [near, far, facing] of [
        [
          [inner, top],
          [outer, top],
          [0, 1, 0],
        ],
        [
          [inner, lip],
          [inner, top],
          [-outX, 0, -outZ],
        ],
        [
          [outer, GROUND],
          [outer, top],
          [outX, 0, outZ],
        ],
        [
          [inner, lip],
          [0, lip],
          [0, -1, 0],
        ],
      ])
        addFacingPanel(
          [at(0, ...near), at(1, ...near), at(1, ...far), at(0, ...far)],
          [
            [0, 0],
            [edge.length / 4, 0],
            [edge.length / 4, 0.13],
            [0, 0.13],
          ],
          facing,
        );
      ends.forEach((corner, end) => {
        const neighbour = edges[end ? corner : (corner + count - 1) % count];
        if (neighbour.isWall) return;
        const [a, b] = [outline[ends[end]], outline[ends[1 - end]]];
        addFacingPanel(
          [at(end, inner, lip), at(end, outer, lip), at(end, outer, top), at(end, inner, top)],
          [
            [0, 0],
            [0.14, 0],
            [0.14, 0.08],
            [0, 0.08],
          ],
          [a[0] - b[0], 0, a[1] - b[1]],
        );
      });
    });
  }

  /** Add a panel of coping, winding its corners so that it is seen from the side it faces. */
  function addFacingPanel(corners, uvs, facing) {
    const [a, b, , d] = corners.map((corner) => new THREE.Vector3(...corner));
    const isFacing =
      b
        .sub(a)
        .cross(d.sub(a))
        .dot(new THREE.Vector3(...facing)) > 0;
    addPanel(
      surfaces.concrete,
      isFacing ? corners : corners.slice().reverse(),
      isFacing ? uvs : uvs.slice().reverse(),
      0xe9e2d2,
    );
  }

  const walls = chambers.flatMap(wallsOf);

  /** Find the wall nearest to a map position, and how far along it that is. */
  function wallNear([x, z]) {
    const nearest = walls.reduce(
      (best, wall) => {
        const place = util.closestOnPolyline(x, z, [wall.start, wall.end]);
        return place.distance < best.distance ? { wall, distance: place.distance } : best;
      },
      { wall: walls[0], distance: Infinity },
    ).wall;
    const [startX, , startZ] = nearest.frame.at(0, 0, 0);
    const [aheadX, , aheadZ] = nearest.frame.at(1, 0, 0);
    const along = (x - startX) * (aheadX - startX) + (z - startZ) * (aheadZ - startZ);
    return { ...nearest, along: clamp(along, 0.5, nearest.frame.length - 0.5) };
  }

  /** Fix a ladder down the nearest wall in a shallow dark slot, with a yellow mark on the coping above it. */
  function addWallLadder(place) {
    const { frame, along, level } = wallNear(place);
    const depth = GROUND - level + 0.6;
    addBox(frame, [0.72, depth, 0.05], [along, -depth / 2 - 0.12, 0], COLOR.dark);
    addLadder(frame, along, 0.1, depth);
    addBox(frame, [1.6, 0.03, 0.3], [along, COPING.rise + 0.01, -0.2], COLOR.yellow);
  }

  /** Hang a slack chain along the nearest wall for a boat to hold on to. */
  function addChain(place) {
    const { frame, along, level } = wallNear(place);
    const [span, links, height] = [4.6, 8, level + 1.35 - GROUND];
    const linkAt = (link) => {
      const t = (link / links) * 2 - 1;
      return [along + (t * span) / 2, height - (1 - t * t) * 0.6, 0.1];
    };
    for (let link = 0; link < links; link++)
      addRod(frame, linkAt(link), linkAt(link + 1), 0.03, COLOR.rust, 4);
    for (const end of [linkAt(0), linkAt(links)])
      addBox(frame, [0.16, 0.2, 0.1], [end[0], end[1], 0.04], COLOR.dark);
  }

  /** Paint four panels of weathered concrete above four of upright planks, both dark and green towards the water. */
  const createWallTexture = () =>
    canvasTexture(
      1024,
      1024,
      (context, w, h) => {
        const half = h / 2;
        const panel = w / PANELS_PAINTED;
        const stain = (x, y, width, height, color, alpha) => {
          const streak = context.createLinearGradient(0, y, 0, y + height);
          streak.addColorStop(0, `rgba(${color},0)`);
          streak.addColorStop(0.3, `rgba(${color},${alpha})`);
          streak.addColorStop(1, `rgba(${color},0)`);
          context.fillStyle = streak;
          context.fillRect(x, y, width, height);
        };
        const soak = (top) => {
          const damp = context.createLinearGradient(0, top, 0, top + half);
          damp.addColorStop(0, "rgba(44,46,30,0)");
          damp.addColorStop(0.3, "rgba(44,46,30,0.12)");
          damp.addColorStop(0.52, "rgba(38,43,26,0.55)");
          damp.addColorStop(0.68, "rgba(30,37,21,0.85)");
          damp.addColorStop(1, "rgba(22,27,16,0.97)");
          context.fillStyle = damp;
          context.fillRect(0, top, w, half);
        };
        for (let i = 0; i < PANELS_PAINTED; i++) {
          const tone = lerp(0.86, 1.06, random());
          context.fillStyle = `rgb(${126 * tone},${118 * tone},${101 * tone})`;
          context.fillRect(i * panel, 0, panel, half);
        }
        for (let i = 0; i < 4200; i++) {
          context.fillStyle = `rgba(${["58,54,42", "176,166,144", "92,84,66", "78,84,54"][i % 4]},${0.05 + random() * 0.15})`;
          context.fillRect(random() * w, random() * half, 2 + random() * 15, 2 + random() * 9);
        }
        for (let i = 0; i < 90; i++)
          stain(
            random() * w,
            random() * half * 0.25,
            2 + random() * 9,
            90 + random() * 260,
            random() < 0.6 ? "40,37,28" : "162,154,134",
            0.12 + random() * 0.3,
          );
        for (const lift of [0.36, 0.67]) {
          context.fillStyle = "rgba(38,35,27,0.22)";
          context.fillRect(0, half * lift, w, 2);
        }
        const planks = 44;
        for (let i = 0; i < planks; i++) {
          const [x, width] = [(i * w) / planks, w / planks];
          const tone = lerp(0.72, 1.12, random());
          context.fillStyle = `rgb(${122 * tone},${105 * tone},${80 * tone})`;
          context.fillRect(x, half, width, half);
          for (let grain = 0; grain < 5; grain++) {
            context.fillStyle = `rgba(48,38,26,${0.1 + random() * 0.2})`;
            context.fillRect(x + random() * width, half + random() * 200, 1.5, half);
          }
          context.fillStyle = "rgba(18,15,10,0.75)";
          context.fillRect(x, half, 3, half);
        }
        soak(0);
        soak(half);
        context.fillStyle = "rgba(20,20,14,0.75)";
        for (let i = 0; i < PANELS_PAINTED; i++) context.fillRect(i * panel, 0, 3, half);
      },
      { repeat: true },
    );

  walls.forEach(addWall);
  chambers.forEach(addCoping);
  const alongBarge = (stations, across) => stations.map((along) => toWorld(along, across));
  [
    ...alongBarge([30, 72, 122, 166], -0.3),
    ...alongBarge([24, 56, 98], -8),
    [-275.5, -156.2],
    [-279.5, -149.9],
  ].forEach(addWallLadder);
  [
    ...alongBarge([22, 50, 84], -0.3),
    ...alongBarge([15, 48, 78], -8),
    [-269.5, -153.5],
    [-273.5, -147.1],
  ].forEach(addChain);
  return createWallTexture();
};
