/* Built structures: weir gates, sluice, footbridges, pontoons, moored boats and buildings. */
WeirPool.createStructures = () => {
  const { world, util } = WeirPool;
  const { LEVELS } = world;
  const {
    mergeParts,
    boxAt,
    rodBetween,
    walkPolyline,
    toPoints,
    canvasTexture,
    seededRandom,
    lerp,
  } = util;

  const COLORS = {
    concrete: 0x8b8574,
    cappedConcrete: 0xb5b0a2,
    wetConcrete: 0x55553f,
    timber: 0x6b5a45,
    weatheredTimber: 0x8b8271,
    gate: 0x64503a,
    rust: 0x8a4a2c,
    rail: 0x7c8c80,
    white: 0xdfe2dd,
    render: 0xd4d3ca,
    steel: 0x4a5355,
    blue: 0x1f4b9b,
    cable: 0xc18a45,
    deck: 0x77706a,
    pile: 0x3d3a35,
    brick: 0x7d6252,
    glass: 0x24343f,
  };
  const CRUISER_STYLES = 5;
  const DECK_DEPTH = 0.16;
  const group = new THREE.Group();
  const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  const random = seededRandom(23);

  /** Merge coloured parts into one shadowed mesh. */
  function addStructure(parts, material = painted) {
    const mesh = new THREE.Mesh(mergeParts(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  /** Return a function converting local (across, height, along) positions into world positions. */
  function frameBetween([ax, az], [bx, bz]) {
    const length = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / length;
    const dz = (bz - az) / length;
    return {
      length,
      dirX: dx,
      dirZ: dz,
      angle: Math.atan2(dx, dz),
      at: (across, y, along) => [ax + dx * along - dz * across, y, az + dz * along + dx * across],
    };
  }

  /** Add a box positioned in a local frame. */
  const framedBox = (frame, w, h, d, across, y, along) =>
    boxAt(w, h, d, ...frame.at(across, y, along), frame.angle);

  /** Shift a polyline sideways, mitring its corners; positive is the downstream side of the weir. */
  function offsetPolyline(points, distance) {
    const normals = points.slice(1).map(([x, z], i) => {
      const length = Math.hypot(x - points[i][0], z - points[i][1]);
      return [-(z - points[i][1]) / length, (x - points[i][0]) / length];
    });
    return points.map(([x, z], i) => {
      const [ax, az] = normals[Math.max(0, i - 1)];
      const [bx, bz] = normals[Math.min(normals.length - 1, i)];
      const scale = distance / Math.max(0.35, 1 + ax * bx + az * bz);
      return [x + (ax + bx) * scale, z + (az + bz) * scale];
    });
  }

  /** Extrude an (across, height) outline into a slab of the given thickness along a frame. */
  function crossSlab(frame, outline, thickness, along) {
    const shape = new THREE.Shape(outline.map(([across, y]) => new THREE.Vector2(across, y)));
    return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false })
      .translate(0, 0, -thickness / 2)
      .applyMatrix4(
        new THREE.Matrix4()
          .makeBasis(
            new THREE.Vector3(-frame.dirZ, 0, frame.dirX),
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(-frame.dirX, 0, -frame.dirZ),
          )
          .setPosition(...frame.at(0, 0, along)),
      );
  }

  /** Add horizontal rails and posts along a polyline at a constant height. */
  function addRailing(
    parts,
    points,
    y,
    { color, heights = [0.55, 1.1], spacing = 2, thickness = 0.06 },
  ) {
    for (let i = 1; i < points.length; i++) {
      const frame = frameBetween(points[i - 1], points[i]);
      for (const height of heights)
        parts.push({
          geometry: framedBox(
            frame,
            thickness,
            thickness,
            frame.length + thickness,
            0,
            y + height,
            frame.length / 2,
          ),
          color,
        });
      const bays = Math.max(1, Math.round(frame.length / spacing));
      for (let bay = i === 1 ? 0 : 1; bay <= bays; bay++) {
        parts.push({
          geometry: framedBox(
            frame,
            thickness * 1.3,
            heights[heights.length - 1],
            thickness * 1.3,
            0,
            y + heights[heights.length - 1] / 2,
            (bay / bays) * frame.length,
          ),
          color,
        });
      }
    }
  }

  /** Build the maintenance walkway that follows the weir on its upstream side. */
  function addWeirWalkway(parts, line) {
    const deckY = 3.0;
    const centre = offsetPolyline(line, -1.7);
    for (let i = 1; i < centre.length; i++) {
      const frame = frameBetween(centre[i - 1], centre[i]);
      parts.push({
        geometry: framedBox(
          frame,
          1.4,
          0.16,
          frame.length + 1.4,
          0,
          deckY - 0.08,
          frame.length / 2,
        ),
        color: COLORS.weatheredTimber,
      });
      for (const side of [-0.6, 0.6])
        parts.push({
          geometry: framedBox(frame, 0.12, 0.3, frame.length, side, deckY - 0.28, frame.length / 2),
          color: COLORS.rail,
        });
    }
    for (const offset of [-2.38, -1.02])
      addRailing(parts, offsetPolyline(line, offset), deckY, {
        color: COLORS.rail,
        heights: [0.4, 0.75, 1.12],
        spacing: 2.3,
        thickness: 0.07,
      });
  }

  /** Add one tall gate pier: a battered cutwater, a chunky upright and a pale cap. */
  function addGatePier(parts, frame, along) {
    const outline = [
      [-2.5, -1.5],
      [2.5, -1.5],
      [2.15, 0.9],
      [1.7, 2.3],
      [1.0, 2.7],
      [1.0, 4.35],
      [0.05, 4.35],
      [0.05, 2.82],
      [-2.5, 2.82],
    ];
    parts.push({ geometry: crossSlab(frame, outline, 1.0, along), color: COLORS.concrete });
    parts.push({
      geometry: crossSlab(
        frame,
        [
          [-2.55, -1.5],
          [2.56, -1.5],
          [2.22, 0.75],
          [-2.55, 0.75],
        ],
        1.1,
        along,
      ),
      color: COLORS.wetConcrete,
    });
    parts.push({
      geometry: framedBox(frame, 1.25, 0.32, 1.25, 0.52, 4.5, along),
      color: COLORS.cappedConcrete,
    });
  }

  /** Add a ribbed timber gate hung between two piers, with its rusty lifting arms. */
  function addGate(parts, frame, from, to, lift) {
    const width = to - from - 1.1;
    const middle = (from + to) / 2;
    const lean = 0.22;
    const panel = (across, y, w, h, d, offsetAlong, color) => {
      const geometry = boxAt(w, h, d, across, y, offsetAlong)
        .rotateZ(lean)
        .rotateY(frame.angle + Math.PI);
      parts.push({ geometry: geometry.translate(...frame.at(0.55, 2.95 + lift, middle)), color });
    };
    panel(0, 0, 0.14, 1.65, width, 0, COLORS.gate);
    const ribs = Math.max(3, Math.round(width / 0.62));
    for (let i = 0; i <= ribs; i++)
      panel(
        0.13,
        0,
        0.14,
        1.6,
        0.13,
        (i / ribs - 0.5) * (width - 0.14),
        i % 2 ? COLORS.timber : COLORS.gate,
      );
    for (const y of [-0.68, 0.72])
      panel(0.26, y, 0.16, 0.18, width, 0, y < 0 ? COLORS.rust : COLORS.timber);
    for (const side of [-1, 1]) {
      const along = middle + side * (width / 2 - 0.25);
      parts.push({
        geometry: rodBetween(
          frame.at(1.0, 2.35 + lift, along),
          frame.at(1.75, 1.25, along),
          0.06,
          4,
        ),
        color: COLORS.rust,
      });
      parts.push({
        geometry: rodBetween(
          frame.at(0.8, 3.5 + lift, along),
          frame.at(1.75, 1.25, along),
          0.05,
          4,
        ),
        color: COLORS.rust,
      });
    }
  }

  /** Build the concrete sill, gate piers, lifting gates and walkway of the weir. */
  function addWeir() {
    const parts = [];
    const lastGateNode = world.weir.length - 4;
    const line = world.weir.slice(0, lastGateNode + 1);
    const nodes = offsetPolyline(line, 1);
    let bay = 0;
    for (let i = 1; i < world.weir.length; i++) {
      const frame = frameBetween(world.weir[i - 1], world.weir[i]);
      parts.push({
        geometry: framedBox(frame, 1.3, 3.4, frame.length + 0.8, -0.35, 0.2, frame.length / 2),
        color: COLORS.wetConcrete,
      });
      if (i > lastGateNode) continue;
      if (i === 1) {
        for (let along = 4.6; along < frame.length - 2; along += 4.6) {
          parts.push({
            geometry: crossSlab(
              frame,
              [
                [-2.6, -1.5],
                [-0.7, -1.5],
                [-0.8, 2.72],
                [-2.4, 2.72],
              ],
              0.45,
              along,
            ),
            color: COLORS.concrete,
          });
        }
        continue;
      }
      const bays = frame.length > 7.5 ? 2 : 1;
      for (let k = 0; k < bays; k++) {
        const [from, to] = [(k / bays) * frame.length, ((k + 1) / bays) * frame.length];
        if (k) addGatePier(parts, frame, from);
        parts.push({
          geometry: framedBox(frame, 0.34, 0.3, to - from, 0.52, 4.12, (from + to) / 2),
          color: COLORS.rail,
        });
        const lift = [0.6, null, 0.1, 0.6, null][bay++ % 5];
        if (lift !== null) addGate(parts, frame, from, to, lift);
      }
    }
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i];
      const [outX, outZ] = [nodes[i][0] - x, nodes[i][1] - z];
      addGatePier(parts, frameBetween([x, z], [x + outZ, z - outX]), 0);
    }
    addWeirWalkway(parts, line);
    const island = frameBetween(line[0], line[1]);
    parts.push({
      geometry: framedBox(island, 7.5, 4.4, 4, -0.4, 0.75, -1.6),
      color: COLORS.concrete,
    });
    addStructure(parts);

    const signs = [28, 74].map((along) => ({
      geometry: new THREE.PlaneGeometry(2.6, 0.75)
        .rotateY(island.angle - Math.PI / 2)
        .translate(...island.at(-0.95, 3.7, along)),
    }));
    group.add(
      new THREE.Mesh(
        mergeParts(signs),
        new THREE.MeshStandardMaterial({
          map: createSign("DANGER  WEIR", "#c5161d", "#fff"),
          side: THREE.DoubleSide,
        }),
      ),
    );
  }

  /** Build the white arched sluice bridge at the Teddington end of the weir. */
  function addSluice() {
    const frame = frameBetween(
      world.weir[world.weir.length - 4],
      world.weir[world.weir.length - 1],
    );
    const parts = [];
    const spans = 3;
    const span = frame.length / spans;
    const deckY = 5.2;
    const shape = new THREE.Shape();
    shape.moveTo(-1.5, -1.5);
    shape.lineTo(-1.5, deckY);
    shape.lineTo(frame.length + 1.5, deckY);
    shape.lineTo(frame.length + 1.5, -1.5);
    for (let i = spans; i > 0; i--) {
      const right = i * span - 1.6;
      const left = (i - 1) * span + 1.6;
      shape.lineTo(right, -1.5);
      shape.lineTo(right, 2.5);
      shape.bezierCurveTo(right - 2, 4.9, left + 2, 4.9, left, 2.5);
      shape.lineTo(left, -1.5);
    }
    const arches = new THREE.ExtrudeGeometry(shape, {
      depth: 3.6,
      bevelEnabled: false,
      curveSegments: 18,
    })
      .rotateY(frame.angle - Math.PI / 2)
      .translate(...frame.at(-1.8, 0, 0));
    parts.push({ geometry: arches, color: COLORS.render });
    for (const side of [1.85, -1.85]) {
      parts.push({
        geometry: framedBox(
          frame,
          0.45,
          0.28,
          frame.length + 3.4,
          side,
          deckY - 0.1,
          frame.length / 2,
        ),
        color: COLORS.white,
      });
      addRailing(
        parts,
        [frame.at(side, 0, 0), frame.at(side, 0, frame.length)].map(([x, , z]) => [x, z]),
        deckY,
        { color: COLORS.white, heights: [0.4, 0.75, 1.1], spacing: 1.9 },
      );
    }
    for (let i = 0; i <= spans; i++) {
      for (const side of [-1.85, 1.85]) {
        parts.push({
          geometry: framedBox(frame, 0.55, 5.4, 1.9, side, 1.2, i * span),
          color: COLORS.render,
        });
        parts.push({
          geometry: framedBox(frame, 0.8, 1.5, 1.9, side, deckY + 0.6, i * span),
          color: COLORS.render,
        });
        parts.push({
          geometry: framedBox(frame, 1.0, 0.18, 2.2, side, deckY + 1.4, i * span),
          color: COLORS.white,
        });
        parts.push({
          geometry: framedBox(frame, 0.62, 1.8, 2.0, side, -0.2, i * span),
          color: COLORS.wetConcrete,
        });
      }
    }
    for (let i = 0; i < spans; i++) {
      const middle = (i + 0.5) * span;
      parts.push({
        geometry: framedBox(frame, 0.25, 1.7, span - 3.2, -1.2, 3.15, middle),
        color: COLORS.steel,
      });
      for (const y of [2.5, 3.1, 3.7])
        parts.push({
          geometry: framedBox(frame, 0.2, 0.16, span - 3.2, -0.98, y, middle),
          color: COLORS.rail,
        });
      parts.push({
        geometry: framedBox(frame, 1.5, 1.1, 2.2, -0.4, deckY + 0.55, middle),
        color: COLORS.render,
      });
      for (const along of [middle - 3.4, middle + 3.4]) {
        parts.push({
          geometry: rodBetween(
            frame.at(-1.7, deckY, along),
            frame.at(-1.7, deckY + 4.2, along),
            0.06,
            5,
          ),
          color: COLORS.rail,
        });
        parts.push({
          geometry: framedBox(frame, 0.7, 0.14, 0.25, -1.4, deckY + 4.2, along),
          color: COLORS.rail,
        });
      }
    }
    for (const [end, direction] of [
      [-1.4, -1],
      [frame.length + 1.4, 1],
    ]) {
      const steps = 9;
      for (let i = 0; i < steps; i++) {
        const top = deckY - ((i + 1) / (steps + 1)) * (deckY - 2.9);
        parts.push({
          geometry: framedBox(
            frame,
            2.4,
            top + 1,
            0.42,
            0,
            (top - 1) / 2,
            end + direction * (0.2 + i * 0.4),
          ),
          color: COLORS.render,
        });
      }
      for (const side of [-1.2, 1.2]) {
        parts.push({
          geometry: rodBetween(
            frame.at(side, deckY + 1.05, end),
            frame.at(side, 3.95, end + direction * 3.8),
            0.05,
            4,
          ),
          color: COLORS.white,
        });
        for (const [step, y] of [
          [1.9, 3.95],
          [3.8, 2.9],
        ])
          parts.push({
            geometry: framedBox(frame, 0.08, 1.2, 0.08, side, y + 0.5, end + direction * step),
            color: COLORS.white,
          });
      }
    }
    addStructure(parts);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(4, 0.9),
      new THREE.MeshStandardMaterial({
        map: createSign("DANGER  WEIR", "#c5161d", "#fff"),
        side: THREE.DoubleSide,
      }),
    );
    sign.position.set(...frame.at(2.02, deckY + 0.65, frame.length / 2));
    sign.rotation.y = frame.angle - Math.PI / 2;
    group.add(sign);
  }

  /** Paint a simple bordered sign. */
  function createSign(text, background, foreground) {
    return canvasTexture(512, 116, (context, width, height) => {
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);
      context.strokeStyle = context.fillStyle = foreground;
      context.lineWidth = 6;
      context.strokeRect(6, 6, width - 12, height - 12);
      context.font = "bold 62px Arial, Helvetica, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(text, width / 2, height * 0.54, width - 40);
    });
  }

  /** Count the bays that a truss deck is divided into between two points. */
  const countBays = (from, to) => Math.round((to - from) / 1.6);

  /** Add a lattice parapet and deck between two points of a bridge frame. */
  function addTrussDeck(parts, frame, from, to, heightAt, halfWidth, hasOutriggers) {
    const count = countBays(from, to);
    for (let i = 0; i < count; i++) {
      const a = lerp(from, to, i / count);
      const b = lerp(from, to, (i + 1) / count);
      const ya = heightAt(a);
      const yb = heightAt(b);
      const middle = (a + b) / 2;
      parts.push({
        geometry: framedBox(
          frame,
          halfWidth * 2,
          DECK_DEPTH,
          b - a + 0.02,
          0,
          (ya + yb) / 2,
          middle,
        ),
        color: COLORS.deck,
      });
      for (const side of [-halfWidth, halfWidth]) {
        const at = (y, along) => frame.at(side, y, along);
        parts.push({
          geometry: rodBetween(at(ya - 0.25, a), at(yb - 0.25, b), 0.07, 4),
          color: COLORS.blue,
        });
        parts.push({
          geometry: rodBetween(at(ya + 1.2, a), at(yb + 1.2, b), 0.065, 4),
          color: COLORS.blue,
        });
        parts.push({
          geometry: rodBetween(at(ya - 0.25, a), at(yb + 1.2, b), 0.035, 4),
          color: COLORS.blue,
        });
        parts.push({
          geometry: rodBetween(at(ya + 1.2, a), at(yb - 0.25, b), 0.035, 4),
          color: COLORS.blue,
        });
        parts.push({
          geometry: rodBetween(at(ya - 0.35, a), at(ya + 1.2, a), 0.05, 4),
          color: COLORS.blue,
        });
        if (hasOutriggers && i % 2) {
          const out = side * 1.32;
          parts.push({
            geometry: rodBetween(
              frame.at(out, ya - 0.7, a),
              frame.at(side * 1.06, ya + 0.75, a),
              0.09,
              4,
              0.05,
            ),
            color: COLORS.white,
          });
        }
      }
    }
  }

  /** Add a sloping approach with blue tubular railings, standing on brick piers unless they are left out. */
  function addRamp(parts, frame, from, to, startY, endY, hasPiers = true) {
    const slopeY = (along) => lerp(startY, endY, (along - from) / (to - from));
    const shape = new THREE.Shape(
      [
        [-1.35, -0.12],
        [1.35, -0.12],
        [1.35, 0.06],
        [-1.35, 0.06],
      ].map(([across, y]) => new THREE.Vector2(across, y)),
    );
    const [start, end] = [
      new THREE.Vector3(...frame.at(0, startY, from)),
      new THREE.Vector3(...frame.at(0, endY, to)),
    ];
    const forward = end.clone().sub(start);
    const across = new THREE.Vector3(-frame.dirZ, 0, frame.dirX).multiplyScalar(
      Math.sign(from - to),
    );
    const basis = new THREE.Matrix4()
      .makeBasis(across, new THREE.Vector3(0, 1, 0), forward.clone().normalize())
      .setPosition(start);
    parts.push({
      geometry: new THREE.ExtrudeGeometry(shape, {
        depth: forward.length(),
        bevelEnabled: false,
      }).applyMatrix4(basis),
      color: COLORS.deck,
    });
    for (const side of [-1.3, 1.3]) {
      for (const height of [0.45, 0.8, 1.15])
        parts.push({
          geometry: rodBetween(
            frame.at(side, startY + height, from),
            frame.at(side, endY + height, to),
            0.045,
            5,
          ),
          color: COLORS.blue,
        });
      const posts = Math.round(Math.abs(to - from) / 2);
      for (let i = 0; i <= posts; i++) {
        const along = lerp(from, to, i / posts);
        parts.push({
          geometry: framedBox(frame, 0.09, 1.25, 0.09, side, slopeY(along) + 0.55, along),
          color: COLORS.blue,
        });
        if (hasPiers && slopeY(along) > 3.2)
          parts.push({
            geometry: framedBox(
              frame,
              0.3,
              slopeY(along),
              0.3,
              side * 0.85,
              slopeY(along) / 2 - 0.1,
              along,
            ),
            color: COLORS.brick,
          });
      }
    }
  }

  /** Add an X-braced timber trestle standing in the river under a bridge deck. */
  function addTrestle(parts, frame, along, deckY) {
    for (const end of [-0.9, 0.9]) {
      for (const side of [-1.15, 1.15])
        parts.push({
          geometry: framedBox(frame, 0.32, deckY + 1.6, 0.32, side, (deckY - 1.8) / 2, along + end),
          color: COLORS.pile,
        });
      for (const side of [-1, 1])
        parts.push({
          geometry: rodBetween(
            frame.at(-1.15 * side, 0.7, along + end),
            frame.at(1.15 * side, deckY - 0.6, along + end),
            0.09,
            4,
          ),
          color: COLORS.pile,
        });
      parts.push({
        geometry: framedBox(frame, 3, 0.3, 0.3, 0, deckY - 0.4, along + end),
        color: COLORS.pile,
      });
    }
  }

  /** Add one white twin-legged suspension tower with its bracing, mouldings and finials. */
  function addBridgeTower(parts, frame, along, top, footY = -0.35) {
    for (const side of [-1, 1]) {
      const at = (y) => frame.at(side * 1.6, y, along);
      parts.push({
        geometry: rodBetween(frame.at(side * 2.2, -1.5, along), at(top), 0.44, 8, 0.27),
        color: COLORS.white,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.75, 0.85, 2.1, 10).translate(
          ...frame.at(side * 2.18, footY, along),
        ),
        color: COLORS.wetConcrete,
      });
      const mouldings = [
        [0.42, 0.34, 0.2, 0.0],
        [0.34, 0.42, 0.22, 0.22],
        [0.13, 0.3, 0.3, 0.48],
      ];
      for (const [upper, lower, height, y] of mouldings)
        parts.push({
          geometry: new THREE.CylinderGeometry(upper, lower, height, 8).translate(...at(top + y)),
          color: COLORS.white,
        });
      parts.push({
        geometry: new THREE.SphereGeometry(0.21, 8, 6).translate(...at(top + 0.78)),
        color: COLORS.white,
      });
      parts.push({
        geometry: new THREE.ConeGeometry(0.1, 0.95, 6).translate(...at(top + 1.4)),
        color: COLORS.white,
      });
      parts.push({
        geometry: rodBetween(
          frame.at(side * 1.68, top - 2.1, along),
          frame.at(-side * 1.62, top - 0.5, along),
          0.075,
          5,
        ),
        color: COLORS.white,
      });
    }
    for (const y of [top - 0.35, top - 2.25])
      parts.push({ geometry: framedBox(frame, 3.2, 0.34, 0.26, 0, y, along), color: COLORS.white });
  }

  /** Carry the footbridge round a bend at the tower and down to Ferry Road, on pale posts standing in the scrub. */
  function addFerryRoadApproach(parts, bridge, deckEnd, deckY) {
    const { bridgeFoot } = world.FERRY_SLIP;
    const [bendX, , bendZ] = bridge.at(0, 0, deckEnd - 0.5);
    const frame = frameBetween([bendX, bendZ], bridgeFoot);
    const footY = world.ferryForeshoreHeight(...bridgeFoot) + 0.04;
    const start = 0.5;
    const slopeY = (along) => lerp(deckY, footY, (along - start) / (frame.length - start));
    addRamp(parts, frame, start, frame.length, deckY, footY, false);
    parts.push({
      geometry: new THREE.CylinderGeometry(1.42, 1.42, 0.16, 18).translate(
        bendX,
        deckY - 0.02,
        bendZ,
      ),
      color: COLORS.deck,
    });
    for (const side of [-1, 1]) {
      for (const height of [0.45, 0.8, 1.15])
        parts.push({
          geometry: rodBetween(
            bridge.at(side * 1.35, deckY + height, deckEnd),
            frame.at(-side * 1.3, deckY + height, start),
            0.045,
            5,
          ),
          color: COLORS.blue,
        });
      for (const along of [2.4, 6.4, 10.4, 14.4, 18.4]) {
        const [x, , z] = frame.at(side * 1.05, 0, along);
        const [groundY, topY] = [world.ferryForeshoreHeight(x, z), slopeY(along) - 0.1];
        parts.push({
          geometry: framedBox(
            frame,
            0.26,
            topY - groundY,
            0.26,
            side * 1.05,
            (topY + groundY) / 2,
            along,
          ),
          color: COLORS.cappedConcrete,
        });
        parts.push({
          geometry: framedBox(frame, 0.5, 1.1, 0.5, side * 1.05, groundY + 0.15, along),
          color: COLORS.cappedConcrete,
        });
      }
    }
    for (const along of [2.4, 6.4, 10.4, 14.4, 18.4])
      parts.push({
        geometry: framedBox(frame, 2.6, 0.22, 0.24, 0, slopeY(along) - 0.22, along),
        color: COLORS.pile,
      });
    parts.push({
      geometry: framedBox(frame, 2.5, 1.2, 2.6, 0, footY - 0.55, frame.length - 1.4),
      color: COLORS.cappedConcrete,
    });
  }

  /**
   * Build the 1889 suspension footbridge across the weir stream.
   * @returns {{frame: object, parapetAt: number, footingAt: Function, parapetTopAt: Function}} Where people can stand:
   *   the bridge's frame, how far its parapets are to either side of its middle, and the heights of the walking surface and
   *   the top of the parapets at a distance along it.
   */
  function addSuspensionBridge() {
    const [south, north] = toPoints(MAP_DATA.suspensionBridge);
    const frame = frameBetween(south, north);
    const parts = [];
    const towers = [0.5, frame.length - 13];
    const span = towers[1] - towers[0];
    const landing = -1;
    const deckAt = (along) =>
      5.0 + 0.55 * Math.sin(Math.PI * util.clamp(along / frame.length, 0, 1));
    const halfWidth = 1.35;
    const towerTop = 12.6;
    addTrussDeck(parts, frame, landing, frame.length, deckAt, halfWidth, true);
    addFerryRoadApproach(parts, frame, landing, 5);
    addTrestle(parts, frame, frame.length - 7.5, deckAt(frame.length - 7.5));
    addBridgeTower(parts, frame, towers[0], towerTop, 0);
    addBridgeTower(parts, frame, towers[1], towerTop);

    const cableAt = (along) => {
      const t = (along - towers[0]) / span;
      return 6.7 + (towerTop - 6.7) * (2 * t - 1) ** 2;
    };
    for (const side of [-1, 1]) {
      const steps = 28;
      for (let i = 0; i < steps; i++) {
        const a = towers[0] + (span * i) / steps;
        const b = towers[0] + (span * (i + 1)) / steps;
        parts.push({
          geometry: rodBetween(
            frame.at(side * 1.6, cableAt(a), a),
            frame.at(side * 1.6, cableAt(b), b),
            0.085,
            6,
          ),
          color: COLORS.cable,
        });
        if (i)
          parts.push({
            geometry: rodBetween(
              frame.at(side * 1.45, deckAt(a) + 0.2, a),
              frame.at(side * 1.6, cableAt(a), a),
              0.028,
              4,
            ),
            color: i % 2 ? COLORS.cable : COLORS.white,
          });
      }
      const farAnchor = frame.length + 1.5;
      for (const [drop, foot] of [
        [0, farAnchor],
        [0.75, farAnchor - 1.8],
      ]) {
        parts.push({
          geometry: rodBetween(
            frame.at(side * 1.62, towerTop - drop, towers[1]),
            frame.at(side * 2.1, 2.7, foot),
            0.075,
            6,
          ),
          color: COLORS.cable,
        });
      }
      parts.push({
        geometry: framedBox(frame, 0.9, 1.1, 3, side * 2.1, 2.6, farAnchor - 0.8),
        color: COLORS.concrete,
      });
      for (const [drop, foot] of [
        [0, -16],
        [0.75, -8.5],
      ]) {
        const [x, , z] = frame.at(side * 2.1, 0, foot);
        const groundY = world.ferryForeshoreHeight(x, z);
        parts.push({
          geometry: rodBetween(
            frame.at(side * 1.62, towerTop - drop, towers[0]),
            [x, groundY, z],
            0.075,
            6,
          ),
          color: COLORS.cable,
        });
        parts.push({
          geometry: framedBox(frame, 0.6, 0.7, 1, side * 2.1, groundY - 0.2, foot),
          color: COLORS.concrete,
        });
      }
    }
    addStructure(parts);

    const bays = countBays(landing, frame.length);
    const bayLength = (frame.length - landing) / bays;
    const footingAt = (along) => {
      const from =
        landing + util.clamp(Math.floor((along - landing) / bayLength), 0, bays - 1) * bayLength;
      return (deckAt(from) + deckAt(from + bayLength)) / 2 + DECK_DEPTH / 2;
    };
    return {
      frame,
      parapetAt: halfWidth,
      footingAt,
      parapetTopAt: (along) => deckAt(along) + 1.25,
    };
  }

  /** Build the blue girder footbridge across the lock cut, joined to the suspension bridge by a landing with steps. */
  function addGirderBridge() {
    const points = toPoints(MAP_DATA.girderBridge);
    const [, suspensionEnd] = toPoints(MAP_DATA.suspensionBridge);
    const frame = frameBetween(points[0], points[points.length - 1]);
    const parts = [];
    const farBank = 36;
    const deckAt = (along) => 5.0 + 0.7 * Math.sin((Math.PI * along) / farBank);
    addTrussDeck(parts, frame, 0, farBank, deckAt, 1.35, false);
    addRamp(parts, frame, farBank, frame.length, 5, 2.76);
    for (const along of [0.4, farBank - 0.6])
      parts.push({ geometry: framedBox(frame, 3.2, 5.2, 1.5, 0, 2.2, along), color: COLORS.brick });

    const landing = frameBetween(suspensionEnd, points[0]);
    parts.push({
      geometry: framedBox(landing, 2.8, 0.2, landing.length + 1.6, 0, 4.98, landing.length / 2),
      color: COLORS.deck,
    });
    parts.push({
      geometry: framedBox(landing, 2.2, 3, landing.length - 0.4, 0, 3.4, landing.length / 2),
      color: COLORS.brick,
    });
    addRailing(
      parts,
      [landing.at(1.3, 0, -0.2), landing.at(1.3, 0, landing.length + 0.2)].map(([x, , z]) => [
        x,
        z,
      ]),
      5,
      { color: COLORS.blue, heights: [0.45, 0.8, 1.15], spacing: 1.5, thickness: 0.08 },
    );
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const top = 5 - ((i + 1) / (steps + 1)) * 2.3;
      parts.push({
        geometry: framedBox(landing, 0.42, 0.14, 1.7, -1.6 - i * 0.38, top, landing.length / 2),
        color: COLORS.concrete,
      });
    }
    for (const along of [-0.9, 0.9]) {
      const at = (across, y) => landing.at(across, y, landing.length / 2 + along);
      parts.push({
        geometry: rodBetween(at(-1.4, 4.75), at(-1.4 - steps * 0.38, 2.6), 0.13, 4),
        color: COLORS.white,
      });
      for (const height of [0.6, 1.1])
        parts.push({
          geometry: rodBetween(
            at(-1.4, 5 + height),
            at(-1.4 - steps * 0.38, 2.75 + height),
            0.045,
            5,
          ),
          color: COLORS.white,
        });
      for (const t of [0, 0.5, 1])
        parts.push({
          geometry: rodBetween(
            at(-1.4 - steps * 0.38 * t, lerp(4.8, 2.6, t)),
            at(-1.4 - steps * 0.38 * t, lerp(6.1, 3.85, t)),
            0.05,
            5,
          ),
          color: COLORS.white,
        });
    }
    addStructure(parts);
  }

  /** Stand a few people about to watch the lifeboat. */
  function addPeople(spots) {
    const parts = [];
    const coats = [0xa33a2c, 0x2b4f73, 0x4f6b3a, 0xd0b060, 0x6a4a70, 0xd8d8d2];
    spots.forEach(({ at: [x, y, z], facing }, i) => {
      parts.push({
        geometry: new THREE.CapsuleGeometry(0.2, 0.5, 3, 7)
          .scale(1.12, 1, 0.75)
          .rotateY(facing)
          .translate(x, y + 1.15, z),
        color: coats[i % coats.length],
      });
      for (const side of [-0.09, 0.09])
        parts.push({
          geometry: new THREE.CylinderGeometry(0.09, 0.07, 0.85, 6).translate(
            x + Math.cos(facing) * side,
            y + 0.43,
            z - Math.sin(facing) * side,
          ),
          color: i % 2 ? 0x2c3140 : 0x5a5348,
        });
      parts.push({
        geometry: new THREE.SphereGeometry(0.12, 8, 6).translate(x, y + 1.7, z),
        color: 0xd1a07e,
      });
      parts.push({
        geometry: new THREE.SphereGeometry(0.127, 7, 5, 0, 6.3, 0, 1.5).translate(x, y + 1.72, z),
        color: i % 3 ? 0x3a2a1e : 0x8d7a55,
      });
    });
    addStructure(parts);
  }

  /** Furnish the southern riverside walk with railings, lamps, benches and strollers. */
  function addPromenade() {
    const [weirX, weirZ] = world.weir[world.weir.length - 1];
    const from = world.tidalWater.findIndex(([x, z]) => Math.hypot(x - weirX, z - weirZ) < 0.5);
    const edge = world.tidalWater
      .slice(from)
      .filter(([x], i, rest) => rest.slice(0, i + 1).every(([px]) => px > -124) && x < 101);
    const parts = [];
    addRailing(parts, offsetPolyline(edge, -0.55), LEVELS.ground, {
      color: 0x3b4246,
      heights: [0.5, 1.05],
      spacing: 2.2,
    });
    const inland = offsetPolyline(edge, -4.4);
    for (const { x, z } of walkPolyline(inland, 27, 9)) {
      parts.push({
        geometry: new THREE.CylinderGeometry(0.05, 0.1, 4, 7).translate(x, LEVELS.ground + 2, z),
        color: 0x20282a,
      });
      parts.push({
        geometry: new THREE.CylinderGeometry(0.2, 0.12, 0.42, 6).translate(
          x,
          LEVELS.ground + 4.2,
          z,
        ),
        color: 0xf3ecd0,
      });
      parts.push({
        geometry: new THREE.ConeGeometry(0.27, 0.26, 6).translate(x, LEVELS.ground + 4.54, z),
        color: 0x20282a,
      });
    }
    for (const { x, z, angle } of walkPolyline(inland, 34, 20)) {
      const frame = frameBetween([x, z], [x + Math.sin(angle), z + Math.cos(angle)]);
      for (const [w, h, across, y] of [
        [0.5, 0.07, 0, 0.46],
        [0.07, 0.42, -0.27, 0.78],
      ])
        parts.push({
          geometry: framedBox(frame, w, h, 1.8, across, LEVELS.ground + y, 0),
          color: 0x7a5a3a,
        });
      for (const along of [-0.75, 0.75])
        parts.push({
          geometry: framedBox(frame, 0.45, 0.45, 0.07, 0, LEVELS.ground + 0.22, along),
          color: 0x20282a,
        });
    }
    addStructure(parts);
    addPeople(
      walkPolyline(offsetPolyline(edge, -2), 23, 12).flatMap(({ x, z, angle }, i) => {
        const person = { at: [x, LEVELS.ground, z], facing: angle + (i % 3) };
        return i % 3
          ? [person]
          : [person, { at: [x + 0.7, LEVELS.ground, z + 0.3], facing: angle + 1 }];
      }),
    );
  }

  /** Hinge a railed gangway from the bank wherever a pontoon's end meets it. */
  function addGangways(parts, pier, index, frame) {
    const closedEdge = [...world.tidalWater, world.tidalWater[0]];
    for (const [corner, along, inward] of [
      [index - 1, 0, 1],
      [index, frame.length, -1],
    ]) {
      if (
        (corner !== 0 && corner !== pier.length - 1) ||
        util.closestOnPolyline(...pier[corner], closedEdge).distance > 1.5
      )
        continue;
      const bank = along - inward * 1.2;
      const foot = along + inward * 4.6;
      for (const side of [-0.55, 0.55]) {
        for (const height of [0, 0.55, 1.05])
          parts.push({
            geometry: rodBetween(
              frame.at(side, 2.78 + height, bank),
              frame.at(side, 0.68 + height, foot),
              height ? 0.035 : 0.08,
              4,
            ),
            color: COLORS.white,
          });
        for (const t of [0.05, 0.5, 0.95])
          parts.push({
            geometry: framedBox(
              frame,
              0.06,
              1.05,
              0.06,
              side,
              lerp(2.78, 0.68, t) + 0.52,
              lerp(bank, foot, t),
            ),
            color: COLORS.white,
          });
      }
      for (const across of [-0.4, -0.2, 0, 0.2, 0.4])
        parts.push({
          geometry: rodBetween(frame.at(across, 2.78, bank), frame.at(across, 0.68, foot), 0.13, 4),
          color: COLORS.weatheredTimber,
        });
    }
  }

  /** Build floating pontoons, edge boards and their mooring piles, except the lock island's and the walkway below the barge lock, which are built with the island. */
  function addPontoons() {
    const parts = [];
    const builtApart = [world.LOCK_ISLAND_PONTOON.centre, world.LOCK_ENTRANCE.walkway.centre];
    for (const pier of world.piers) {
      if (builtApart.includes(pier)) continue;
      for (let i = 1; i < pier.length; i++) {
        const frame = frameBetween(pier[i - 1], pier[i]);
        parts.push({
          geometry: framedBox(frame, 1.9, 0.14, frame.length + 1, 0, 0.52, frame.length / 2),
          color: 0x9a9184,
        });
        parts.push({
          geometry: framedBox(frame, 1.7, 0.5, frame.length + 0.8, 0, 0.25, frame.length / 2),
          color: 0x4b4c49,
        });
        for (const side of [-0.95, 0.95])
          parts.push({
            geometry: framedBox(frame, 0.08, 0.2, frame.length + 1, side, 0.5, frame.length / 2),
            color: 0x6a6258,
          });
        for (let along = 4; along < frame.length; along += 19) {
          parts.push({
            geometry: new THREE.CylinderGeometry(0.2, 0.2, 6, 10).translate(
              ...frame.at(1.2, 0.8, along),
            ),
            color: COLORS.pile,
          });
          parts.push({
            geometry: new THREE.CylinderGeometry(0.215, 0.215, 0.45, 10).translate(
              ...frame.at(1.2, 3.62, along),
            ),
            color: COLORS.white,
          });
          parts.push({
            geometry: new THREE.ConeGeometry(0.24, 0.22, 10).translate(
              ...frame.at(1.2, 3.95, along),
            ),
            color: COLORS.white,
          });
          parts.push({
            geometry: framedBox(frame, 0.6, 0.14, 0.6, 1.1, 0.55, along),
            color: COLORS.steel,
          });
        }
        if (frame.length > 6) addGangways(parts, pier, i, frame);
      }
    }
    addStructure(parts);
  }

  /** Add a white truss-sided gangway between two raised points. */
  const addTrussGangway = (parts, start, end) => parts.push(...util.gangwayParts(start, end));

  /** Build the Wharf's gangway: up along the quay, high across the water, then down to the pontoon. */
  function addWharfGangway() {
    const { foot, corner, pile, pontoon, height } = world.WHARF_GANGWAY;
    const raised = ([x, z], y) => [x, y, z];
    const parts = [];
    addTrussGangway(parts, raised(foot, LEVELS.ground + 0.1), raised(corner, height));
    addTrussGangway(parts, raised(corner, height), raised(pile, height));
    addTrussGangway(parts, raised(pile, height), raised(pontoon, 0.66));
    parts.push({
      geometry: boxAt(2.1, 0.12, 2.1, corner[0], height, corner[1]),
      color: COLORS.deck,
    });
    parts.push({
      geometry: rodBetween(raised(corner, LEVELS.ground - 0.5), raised(corner, height), 0.16, 8),
      color: COLORS.white,
    });
    parts.push({
      geometry: rodBetween(raised(pile, -2), raised(pile, height - 0.2), 0.24, 12),
      color: 0xa08a5c,
    });
    parts.push({
      geometry: boxAt(
        2.2,
        0.2,
        0.35,
        pile[0],
        height - 0.2,
        pile[1],
        frameBetween(corner, pontoon).angle,
      ),
      color: COLORS.white,
    });
    addStructure(parts);
  }

  /** Close a gangway with a barred gate in a tall dark portal, with a white notice beside it. */
  function addGangwayGate(parts, frame, along, deckY) {
    const box = (w, h, d, across, rise, color, ahead = 0) =>
      parts.push({
        geometry: framedBox(frame, w, h, d, across, deckY + rise, along + ahead),
        color,
      });
    for (const side of [-1, 1]) box(0.09, 2.45, 0.09, side * 0.95, 1.15, COLORS.steel);
    for (const rise of [1.95, 2.15, 2.35]) box(1.98, 0.05, 0.05, 0, rise, COLORS.steel);
    for (let across = -0.9; across < 0.95; across += 0.2)
      box(0.03, 0.5, 0.03, across, 2.15, COLORS.steel);
    for (const rise of [0.15, 1, 1.85]) box(1.75, 0.05, 0.05, 0, rise, COLORS.white);
    for (let across = -0.84; across < 0.9; across += 0.14)
      box(0.025, 1.7, 0.025, across, 1, COLORS.white);
    box(0.62, 0.72, 0.03, 0.5, 1.32, 0xf1f1ec, -0.05);
    box(0.5, 0.1, 0.04, 0.5, 1.56, 0xb8201f, -0.05);
    for (const rise of [1.38, 1.26, 1.14]) box(0.46, 0.035, 0.04, 0.5, rise, COLORS.steel, -0.05);
  }

  /** Build the raised walkway beside the footbridge: up from the island, high over the water, then down to the pontoon. */
  function addIslandGangway() {
    const { ground, bank, gate, pile, pontoon, height } = world.ISLAND_GANGWAY;
    const raised = ([x, z], y) => [x, y, z];
    const parts = [];
    addTrussGangway(parts, raised(ground, LEVELS.ground + 0.08), raised(bank, height));
    addTrussGangway(parts, raised(bank, height), raised(pile, height));
    addTrussGangway(parts, raised(pile, height), raised(pontoon, 0.66));
    const span = frameBetween(bank, pile);
    for (let along = 1.25; along < span.length; along += 2.5)
      parts.push({
        geometry: framedBox(span, 1.75, 0.1, 0.1, 0, height - 0.1, along),
        color: COLORS.white,
      });
    for (const side of [-0.7, 0.7]) {
      const [x, , z] = span.at(side, 0, 0.2);
      const footY = WeirPool.footbridgeBeach.heightAt(x, z) - 0.5;
      parts.push({
        geometry: rodBetween([x, footY, z], [x, height - 0.1, z], 0.12, 8),
        color: COLORS.pile,
      });
    }
    for (const spot of [gate, pile]) {
      parts.push({
        geometry: rodBetween(raised(spot, -2), raised(spot, height - 0.2), 0.2, 12),
        color: 0x23272b,
      });
      parts.push({
        geometry: boxAt(2, 0.18, 0.3, spot[0], height - 0.2, spot[1], span.angle),
        color: COLORS.steel,
      });
    }
    const gateAt = Math.hypot(gate[0] - bank[0], gate[1] - bank[1]);
    addGangwayGate(parts, span, gateAt, height);
    parts.push({
      geometry: new THREE.TorusGeometry(0.29, 0.075, 6, 14)
        .rotateY(span.angle + Math.PI / 2)
        .translate(...span.at(0.76, height + 0.7, gateAt + 1.6)),
      color: 0xe2571d,
    });
    addStructure(parts);
  }

  /** Half-beam and gunwale height of a cruiser hull at a station from stern (-0.5) to bow (0.5). */
  function hullStation(z, beam) {
    const forward = Math.max(0, z + 0.05) / 0.55;
    return {
      half:
        beam *
        Math.pow(Math.max(0, 1 - Math.pow(forward, 2.6)), 0.72) *
        (1 - 0.1 * Math.pow(Math.max(0, -z) * 2, 2)),
      sheer: 0.135 + 0.075 * Math.pow(Math.max(0, z + 0.3) / 0.8, 2),
    };
  }

  /** Loft a band of both hull sides between two fractions of the height from waterline to gunwale. */
  function hullBand(beam, from, to, { proud = 0, rows = 1 } = {}) {
    return [-1, 1].map((side) => {
      const geometry = new THREE.PlaneGeometry(1, 1, 10, rows);
      const { position, uv } = geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const z = (uv.getX(i) - 0.5) * -side;
        const v = lerp(from, to, uv.getY(i));
        const { half, sheer } = hullStation(z, beam);
        const flare = lerp(0.6, 1, Math.pow(Math.max(0, v), 0.6));
        position.setXYZ(
          i,
          side * (half * flare + proud),
          lerp(-0.05, sheer, v),
          z * (z > 0 ? lerp(0.86, 1, v) : 1),
        );
      }
      geometry.computeVertexNormals();
      return geometry;
    });
  }

  /** Lay a deck across the hull between two stations, at the gunwale or at a fixed height. */
  function hullDeck(beam, from, to, height) {
    const geometry = new THREE.PlaneGeometry(1, 1, 2, 10);
    const { position, normal, uv } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const z = lerp(from, to, uv.getY(i));
      const across = uv.getX(i) * 2 - 1;
      const { half, sheer } = hullStation(z, beam);
      position.setXYZ(
        i,
        across * half * 0.985,
        height ?? sheer + 0.008 * (1 - Math.abs(across)),
        z,
      );
      normal.setXYZ(i, 0, 1, 0);
    }
    return geometry;
  }

  /** Extrude a side view of (along, height) points to a width across the boat, narrower at the top. */
  function sideProfile(points, width, tumblehome = 0.85) {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false })
      .translate(0, 0, -width / 2)
      .rotateY(Math.PI / 2);
    const heights = points.map(([, y]) => y);
    const [low, high] = [Math.min(...heights), Math.max(...heights)];
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++)
      position.setX(
        i,
        position.getX(i) * lerp(1, tumblehome, (position.getY(i) - low) / (high - low)),
      );
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Build an outboard motor hung on the transom. */
  function outboardParts() {
    return [
      { geometry: boxAt(0.042, 0.055, 0.062, 0, 0.17, -0.53), color: 0x24282c },
      { geometry: boxAt(0.044, 0.01, 0.064, 0, 0.16, -0.53), color: 0xc9cdd0 },
      { geometry: boxAt(0.022, 0.2, 0.03, 0, 0.06, -0.525), color: 0x33383c },
    ];
  }

  /**
   * Build one of five cruisers in units of its own length, with the bow along +Z: a day boat under
   * its cover, a small cabin cruiser, a larger wheelhouse cruiser, a varnished river launch and an
   * old maroon workboat with a low grey cabin and a tarpaulin over its stern.
   */
  function cruiserParts(style) {
    const { beam, hull, stripe, canvas, cockpit } = [
      { beam: 0.18, hull: 0xf2f2ee, stripe: 0x1c4a8c, canvas: 0x17594a, cockpit: 0.1 },
      { beam: 0.175, hull: 0xeeeee8, stripe: 0x8c1f2a, canvas: 0x1d3a6e, cockpit: -0.1 },
      { beam: 0.17, hull: 0xf4f3ee, stripe: 0x1a2c4a, canvas: 0x23355a, cockpit: -0.22 },
      { beam: 0.16, hull: 0x1f3b5e, stripe: 0xd9c9a0, canvas: 0xcfc6b0, cockpit: -0.16 },
      { beam: 0.145, hull: 0x5c1c26, stripe: 0x6d2a33, canvas: 0x7f9fc4, cockpit: -0.2 },
    ][style];
    const parts = [];
    const band = (from, to, color, options) =>
      hullBand(beam, from, to, options).forEach((geometry) => parts.push({ geometry, color }));
    band(-0.3, 0.3, 0x2b3036);
    band(0.3, 1, hull, { rows: 3 });
    band(0.66, 0.8, stripe, { proud: 0.002 });
    band(0.95, 1.04, style === 3 ? 0x7a4a24 : 0xb9bcbc, { proud: 0.004 });
    const deckColor = style === 3 ? 0x9a6a3a : 0xdedbd0;
    parts.push({ geometry: hullDeck(beam, cockpit, 0.49), color: deckColor });
    parts.push({ geometry: hullDeck(beam, -0.5, cockpit, 0.055), color: 0xa89f8c });
    const stern = hullStation(-0.5, beam);
    parts.push({
      geometry: boxAt(
        stern.half * 1.9,
        stern.sheer + 0.05,
        0.014,
        0,
        stern.sheer / 2 - 0.025,
        -0.495,
      ),
      color: hull,
    });
    const solid = (points, width, color, tumblehome) =>
      parts.push({ geometry: sideProfile(points, width, tumblehome), color });

    if (style === 0) {
      solid(
        [
          [0.17, 0.14],
          [0.08, 0.235],
          [0.06, 0.235],
          [0.1, 0.14],
        ],
        0.27,
        COLORS.glass,
        0.8,
      );
      solid(
        [
          [0.1, 0.13],
          [0.075, 0.24],
          [-0.05, 0.225],
          [-0.28, 0.17],
          [-0.49, 0.145],
          [-0.49, 0.12],
        ],
        0.33,
        canvas,
        0.72,
      );
      solid(
        [
          [0.36, 0.17],
          [0.3, 0.19],
          [0.2, 0.185],
          [0.18, 0.15],
          [0.34, 0.15],
        ],
        0.16,
        0xe9e7df,
        0.7,
      );
    } else if (style === 1) {
      solid(
        [
          [0.36, 0.16],
          [0.27, 0.225],
          [0.03, 0.24],
          [0.03, 0.13],
          [0.33, 0.13],
        ],
        0.25,
        0xf4f3ec,
        0.8,
      );
      solid(
        [
          [0.25, 0.185],
          [0.22, 0.216],
          [0.05, 0.224],
          [0.05, 0.185],
        ],
        0.256,
        COLORS.glass,
        0.87,
      );
      solid(
        [
          [0.05, 0.23],
          [-0.03, 0.33],
          [-0.045, 0.33],
          [-0.01, 0.23],
        ],
        0.24,
        COLORS.glass,
        0.85,
      );
      solid(
        [
          [-0.02, 0.14],
          [-0.035, 0.335],
          [-0.3, 0.32],
          [-0.44, 0.14],
        ],
        0.29,
        canvas,
        0.78,
      );
      solid(
        [
          [-0.07, 0.225],
          [-0.07, 0.3],
          [-0.26, 0.29],
          [-0.31, 0.225],
        ],
        0.283,
        0x9fb0b8,
        0.86,
      );
    } else if (style === 2) {
      solid(
        [
          [0.38, 0.17],
          [0.27, 0.225],
          [0.08, 0.235],
          [0.08, 0.14],
          [0.36, 0.14],
        ],
        0.24,
        0xf6f5f0,
        0.78,
      );
      solid(
        [
          [0.27, 0.185],
          [0.245, 0.212],
          [0.1, 0.22],
          [0.1, 0.185],
        ],
        0.245,
        COLORS.glass,
        0.87,
      );
      solid(
        [
          [0.13, 0.13],
          [0.13, 0.235],
          [0.05, 0.345],
          [-0.24, 0.345],
          [-0.24, 0.13],
        ],
        0.27,
        0xf6f5f0,
        0.84,
      );
      solid(
        [
          [0.115, 0.248],
          [0.056, 0.33],
          [-0.21, 0.33],
          [-0.21, 0.248],
        ],
        0.262,
        COLORS.glass,
        0.93,
      );
      solid(
        [
          [0.075, 0.342],
          [0.06, 0.358],
          [-0.27, 0.358],
          [-0.27, 0.342],
        ],
        0.27,
        0xffffff,
        0.97,
      );
      solid(
        [
          [-0.25, 0.13],
          [-0.25, 0.34],
          [-0.4, 0.32],
          [-0.47, 0.13],
        ],
        0.27,
        canvas,
        0.82,
      );
      parts.push({
        geometry: rodBetween([0, 0.355, -0.1], [0, 0.5, -0.12], 0.005, 4),
        color: 0xe5e5e5,
      });
      parts.push({ geometry: boxAt(0.12, 0.012, 0.03, 0, 0.42, -0.11), color: 0xe5e5e5 });
    } else if (style === 3) {
      solid(
        [
          [0.28, 0.16],
          [0.25, 0.25],
          [-0.14, 0.255],
          [-0.14, 0.13],
          [0.26, 0.13],
        ],
        0.23,
        0x8a5a2e,
        0.88,
      );
      solid(
        [
          [0.235, 0.195],
          [0.225, 0.237],
          [-0.12, 0.24],
          [-0.12, 0.195],
        ],
        0.236,
        COLORS.glass,
        0.92,
      );
      solid(
        [
          [0.29, 0.25],
          [0.26, 0.272],
          [-0.15, 0.275],
          [-0.16, 0.25],
        ],
        0.25,
        0xe9e0c8,
        0.85,
      );
      solid(
        [
          [-0.15, 0.255],
          [-0.16, 0.275],
          [-0.44, 0.27],
          [-0.45, 0.25],
        ],
        0.27,
        canvas,
        0.85,
      );
      for (const z of [-0.2, -0.43])
        for (const side of [-0.115, 0.115])
          parts.push({
            geometry: rodBetween([side, 0.12, z], [side, 0.26, z], 0.005, 4),
            color: 0xb08a4a,
          });
    } else {
      solid(
        [
          [0.12, 0.15],
          [0.09, 0.215],
          [-0.2, 0.225],
          [-0.2, 0.12],
          [0.1, 0.12],
        ],
        0.2,
        0x9a9c98,
        0.86,
      );
      solid(
        [
          [0.07, 0.17],
          [0.06, 0.2],
          [-0.17, 0.207],
          [-0.17, 0.17],
        ],
        0.207,
        COLORS.glass,
        0.92,
      );
      solid(
        [
          [-0.2, 0.12],
          [-0.22, 0.25],
          [-0.42, 0.23],
          [-0.48, 0.12],
        ],
        0.23,
        canvas,
        0.78,
      );
    }
    if (style < 2) parts.push(...outboardParts());
    if (style !== 3) {
      const rail = [0.2, 0.36, 0.47].map((z) => ({ z, ...hullStation(z, beam) }));
      for (const side of [-1, 1]) {
        for (let i = 1; i < rail.length; i++) {
          const point = ({ z, half, sheer }) => [side * half * 0.92, sheer + 0.07, z];
          parts.push({
            geometry: rodBetween(point(rail[i - 1]), point(rail[i]), 0.004, 4),
            color: 0xcdd2d4,
          });
          parts.push({
            geometry: rodBetween(
              [side * rail[i].half * 0.92, rail[i].sheer, rail[i].z],
              point(rail[i]),
              0.004,
              4,
            ),
            color: 0xcdd2d4,
          });
        }
      }
    }
    for (const side of [-1, 1]) {
      for (const z of [-0.33, 0.02]) {
        const { half, sheer } = hullStation(z, beam);
        parts.push({
          geometry: new THREE.CapsuleGeometry(0.013, 0.05, 2, 6).translate(
            side * (half + 0.012),
            sheer * 0.62,
            z,
          ),
          color: style % 2 ? 0x23406e : 0xf0efe9,
        });
      }
    }
    return parts;
  }

  /** Build a narrowboat moored at a spot, with a pointed bow, long cabin and row of windows. */
  function narrowboatParts({ x, z, angle }, color) {
    const plan = new THREE.Shape(
      [
        [-1, -7],
        [1, -7],
        [1, 5.2],
        [0.55, 6.6],
        [0, 7.2],
        [-0.55, 6.6],
        [-1, 5.2],
      ].map(([across, along]) => new THREE.Vector2(across, -along)),
    );
    const local = [
      {
        geometry: new THREE.ExtrudeGeometry(plan, { depth: 1.1, bevelEnabled: false })
          .rotateX(-Math.PI / 2)
          .translate(0, -0.4, 0),
        color: 0x23262a,
      },
      { geometry: boxAt(1.7, 0.95, 10, 0, 1.15, -0.6), color },
      { geometry: boxAt(1.8, 0.1, 10.3, 0, 1.66, -0.6), color: 0x8f2f2a },
      { geometry: boxAt(2.04, 0.1, 11.8, 0, 0.68, -0.9), color: 0xc9b88b },
    ];
    for (let along = -4.6; along < 4; along += 1.7)
      local.push({ geometry: boxAt(1.74, 0.42, 0.8, 0, 1.24, along), color: COLORS.glass });
    for (const { geometry } of local) geometry.rotateY(angle).translate(x, LEVELS.upper, z);
    return local;
  }

  /** Moor instanced cruisers along the pontoons, and narrowboats above the weir. */
  function addMooredBoats() {
    const doubleSided = painted.clone();
    doubleSided.side = THREE.DoubleSide;
    doubleSided.roughness = 0.4;
    const matrix = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let style = 0; style < CRUISER_STYLES; style++) {
      const boats = world.mooredBoats.filter((boat) => boat.style === style);
      const mesh = new THREE.InstancedMesh(
        mergeParts(cruiserParts(style)),
        doubleSided,
        boats.length,
      );
      boats.forEach((boat, i) => {
        turn.setFromAxisAngle(up, boat.angle);
        matrix.compose(
          new THREE.Vector3(boat.x, boat.level, boat.z),
          turn,
          new THREE.Vector3(boat.length, boat.length, boat.length),
        );
        mesh.setMatrixAt(i, matrix);
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    const hullColors = [0x1f4030, 0x6b1d22, 0x223a63];
    const hamBank = [
      [-62.9, -80.6],
      [-12.6, -61.8],
      [37.8, -42.1],
      [80, -25.8],
    ];
    addStructure(
      walkPolyline(hamBank, 21, 9).flatMap((spot, i) => narrowboatParts(spot, hullColors[i % 3])),
    );
  }

  /**
   * Paint a tiling facade of windows on brick or render: one tile is one bay by one storey.
   * Modern facades get tall balcony doors and a floor band in place of sash windows.
   */
  function createFacade(wall, mortar, frameColor, isModern = false) {
    return canvasTexture(
      256,
      256,
      (context, width, height) => {
        context.fillStyle = wall;
        context.fillRect(0, 0, width, height);
        context.fillStyle = mortar;
        for (let y = 0; y < height; y += 8) context.fillRect(0, y, width, 1.2);
        for (let i = 0; i < 900; i++) {
          context.fillStyle = `rgba(${random() < 0.5 ? "0,0,0" : "255,235,210"},${random() * 0.1})`;
          context.fillRect(Math.floor(random() * 16) * 16, Math.floor(random() * 32) * 8, 16, 7);
        }
        const [left, top, paneWidth, paneHeight, columns, rows] = isModern
          ? [44, 52, 52, 168, 3, 1]
          : [84, 66, 41, 54, 2, 2];
        const [openingWidth, openingHeight] = [
          columns * (paneWidth + 6) + 6,
          rows * (paneHeight + 6) + 6,
        ];
        context.fillStyle = "rgba(0,0,0,0.3)";
        context.fillRect(left - 8, top - 2, openingWidth + 4, openingHeight + 6);
        context.fillStyle = frameColor;
        context.fillRect(left - 6, top - 6, openingWidth, openingHeight);
        const glass = context.createLinearGradient(0, top, 0, top + openingHeight);
        glass.addColorStop(0, "#8fa9b9");
        glass.addColorStop(1, "#2a3842");
        context.fillStyle = glass;
        for (let column = 0; column < columns; column++) {
          for (let row = 0; row < rows; row++)
            context.fillRect(
              left + column * (paneWidth + 6),
              top + row * (paneHeight + 6),
              paneWidth,
              paneHeight,
            );
        }
        context.fillStyle = "#d9d4c8";
        if (isModern) context.fillRect(0, 236, width, 12);
        else context.fillRect(72, 186, 112, 8);
      },
      { repeat: true },
    );
  }

  /** Append a quad with a flat normal to raw geometry arrays. */
  function pushQuad(target, corners, uvs, tint) {
    const [a, b, c, d] = corners.map((corner) => new THREE.Vector3(...corner));
    const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), d.clone().sub(a));
    if (normal.lengthSq() < 1e-8) normal.crossVectors(c.clone().sub(b), d.clone().sub(b));
    normal.normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      target.positions.push(...corners[i]);
      target.normals.push(normal.x, normal.y, normal.z);
      target.uvs.push(...uvs[i]);
      target.colors.push(tint.r, tint.g, tint.b);
    }
  }

  /** Turn raw arrays into a buffer geometry. */
  function toGeometry({ positions, normals, uvs, colors }) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }

  /** Find a footprint's ridge: its longest wall direction, shortened for hipped ends. */
  function ridgeOf(points) {
    let longest = 0;
    let dir = [1, 0];
    points.forEach(([x, z], i) => {
      const [nx, nz] = points[(i + 1) % points.length];
      const length = Math.hypot(nx - x, nz - z);
      if (length > longest) {
        longest = length;
        dir = [(nx - x) / length, (nz - z) / length];
      }
    });
    const project = ([x, z]) => [x * dir[0] + z * dir[1], -x * dir[1] + z * dir[0]];
    const along = points.map((p) => project(p)[0]);
    const across = points.map((p) => project(p)[1]);
    const [minA, maxA, minB, maxB] = [
      Math.min(...along),
      Math.max(...along),
      Math.min(...across),
      Math.max(...across),
    ];
    const half = (maxB - minB) / 2;
    const inset = Math.min(half * 0.7, (maxA - minA) / 2 - 0.1);
    const middle = (minB + maxB) / 2;
    return {
      half,
      closest: (point) => {
        const a = util.clamp(project(point)[0], minA + inset, maxA - inset);
        return [a * dir[0] - middle * dir[1], a * dir[1] + middle * dir[0]];
      },
    };
  }

  /** Add slab balconies with glass and steel fronts to a long wall, on every storey above the ground. */
  function addBalconies(parts, [x, z], [nx, nz], storeys) {
    const frame = frameBetween([x, z], [nx, nz]);
    const outward = -1;
    const bays = Math.floor(frame.length / 3.2);
    const bayWidth = frame.length / bays;
    for (let bay = 1; bay < bays - 1; bay += 3) {
      const along = (bay + 1) * bayWidth;
      const width = bayWidth * 1.8;
      for (let storey = 1; storey < storeys; storey++) {
        const y = LEVELS.ground + storey * 2.9;
        parts.push({
          geometry: framedBox(frame, 1.5, 0.18, width, outward * 0.75, y, along),
          color: 0xd6d3c9,
        });
        parts.push({
          geometry: framedBox(frame, 0.05, 0.85, width, outward * 1.46, y + 0.55, along),
          color: 0x7f959c,
        });
        parts.push({
          geometry: framedBox(frame, 0.09, 0.08, width + 0.05, outward * 1.46, y + 1.02, along),
          color: 0x33393c,
        });
        for (const side of [-1, 1])
          parts.push({
            geometry: framedBox(
              frame,
              1.45,
              0.85,
              0.05,
              outward * 0.73,
              y + 0.55,
              along + (side * width) / 2,
            ),
            color: 0x7f959c,
          });
      }
    }
  }

  /** Cap a large block with a projecting parapet, a set-back glazed penthouse and roof plant. */
  function addFlatRoof(parts, points, eaves) {
    const [cx, cz] = points.reduce(
      ([sx, sz], [x, z]) => [sx + x / points.length, sz + z / points.length],
      [0, 0],
    );
    const slab = (scale, depth, y, color) => {
      const shape = new THREE.Shape(
        points.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * scale, -(cz + (z - cz) * scale))),
      );
      parts.push({
        geometry: new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
          .rotateX(-Math.PI / 2)
          .translate(0, y, 0),
        color,
      });
    };
    slab(1.012, 0.55, eaves - 0.1, 0xa9a59a);
    if (random() < 0.6) {
      slab(0.8, 2.6, eaves + 0.4, 0x59666c);
      slab(0.84, 0.25, eaves + 3, 0x8d8f8c);
    } else {
      parts.push({
        geometry: boxAt(5, 1.7, 3.2, cx, eaves + 1.2, cz, random() * 3),
        color: 0x8b8a86,
      });
    }
  }

  /** Extrude mapped footprints into houses with hipped roofs and flat-roofed riverside blocks. */
  function addBuildings() {
    const emptyMesh = () => ({ positions: [], normals: [], uvs: [], colors: [] });
    const facades = [
      createFacade("#8d5a43", "#a98a74", "#f0eee6"),
      createFacade("#d9cfbb", "#d0c5b0", "#f4f2ea"),
      createFacade("#b48f68", "#c7ab86", "#3c4246", true),
      createFacade("#dedbd2", "#d3cfc4", "#4a5054", true),
    ].map((map) => ({ map, raw: emptyMesh() }));
    const pitched = emptyMesh();
    const details = [];
    for (const building of MAP_DATA.buildings) {
      if (building.landmark || building.station) continue;
      let points = toPoints(building.points);
      const signedArea =
        points.reduce(
          (sum, [x, z], i) =>
            sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * z,
          0,
        ) / 2;
      if (signedArea < 0) points = points.reverse();
      const area = Math.abs(signedArea);
      const isLarge = area > 420;
      const storeys =
        building.levels ?? (isLarge ? 3 + Math.floor(random() * 3) : area < 45 ? 1 : 2);
      const base = LEVELS.ground - 0.6;
      const eaves = LEVELS.ground + storeys * 2.9;
      const facade = facades[(isLarge ? 2 : 0) + (random() < 0.5 ? 0 : 1)];
      const wallTint = new THREE.Color().setHSL(
        0.08 + random() * 0.04,
        random() * 0.25,
        0.86 + random() * 0.14,
      );
      const roofTint = new THREE.Color().setHSL(
        random() < 0.5 ? 0.05 : 0.58,
        0.12,
        0.7 + random() * 0.3,
      );
      const ridge = ridgeOf(points);
      const isRiverside = isLarge && points.some(([x, z]) => world.clearance(x, z) > -75);
      let around = 0;
      points.forEach(([x, z], i) => {
        const [nx, nz] = points[(i + 1) % points.length];
        const length = Math.hypot(nx - x, nz - z);
        const u0 = around / 3.2;
        const bays = Math.max(1, Math.round(length / 3.2));
        const u1 = u0 + (length < 1.6 ? length / 24 : bays);
        const v0 = -0.6 / 2.9;
        pushQuad(
          facade.raw,
          [
            [nx, base, nz],
            [x, base, z],
            [x, eaves, z],
            [nx, eaves, nz],
          ],
          [
            [u1, v0],
            [u0, v0],
            [u0, storeys],
            [u1, storeys],
          ],
          wallTint,
        );
        if (isRiverside && length > 13) addBalconies(details, [x, z], [nx, nz], storeys);
        if (!isLarge) {
          const [rx, rz] = ridge.closest([x, z]);
          const [sx, sz] = ridge.closest([nx, nz]);
          const top = eaves + Math.min(4, ridge.half * 0.75);
          pushQuad(
            pitched,
            [
              [nx, eaves, nz],
              [x, eaves, z],
              [rx, top, rz],
              [sx, top, sz],
            ],
            [
              [length / 2, 0],
              [0, 0],
              [0, 2],
              [length / 2, 2],
            ],
            roofTint,
          );
        }
        around += bays * 3.2;
      });
      if (isLarge) {
        addFlatRoof(details, points, eaves);
      } else if (area > 60) {
        const [x, z] = ridge.closest(points[0]);
        details.push({
          geometry: boxAt(
            0.7,
            2,
            1.1,
            x,
            eaves + Math.min(4, ridge.half * 0.75),
            z,
            random() * 0.2,
          ),
          color: COLORS.brick,
        });
      }
    }
    for (const { map, raw } of facades) {
      const mesh = new THREE.Mesh(
        toGeometry(raw),
        new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.85 }),
      );
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    const tiles = canvasTexture(
      128,
      128,
      (context, width, height) => {
        for (let y = 0; y < height; y += 16) {
          for (let x = 0; x < width; x += 16) {
            const shade = 92 + random() * 30;
            context.fillStyle = `rgb(${shade * 1.25},${shade * 0.95},${shade * 0.84})`;
            context.fillRect(x + (y % 32 ? 8 : 0), y, 16, 16);
          }
          context.fillStyle = "rgba(0,0,0,0.3)";
          context.fillRect(0, y, width, 2);
        }
      },
      { repeat: true },
    );
    const roof = new THREE.Mesh(
      toGeometry(pitched),
      new THREE.MeshStandardMaterial({
        map: tiles,
        vertexColors: true,
        roughness: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    roof.castShadow = roof.receiveShadow = true;
    group.add(roof);
    addStructure(details);
  }

  addWeir();
  addSluice();
  const footbridge = addSuspensionBridge();
  addGirderBridge();
  addPontoons();
  addWharfGangway();
  addIslandGangway();
  addPromenade();
  addMooredBoats();
  addBuildings();
  return { group, footbridge };
};
