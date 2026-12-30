/* Ordinary buildings: houses and blocks of flats, extruded from their mapped footprints. */
WeirPool.createOrdinaryBuildings = (() => {
  const { world, util } = WeirPool;
  const { LEVELS } = world;
  const { boxAt, canvasTexture, framedBox, frameBetween, mergeParts, toPoints } = util;
  const { settingsFor } = WeirPool.surfaceEffects;
  const CHIMNEY = 0x7d6252;
  /** Kinds of wall: colours of the wall, mortar and window frames, and whether modern. The first two are for houses, the rest for blocks. */
  const FACADES = [
    ["#8d5a43", "#a98a74", "#f0eee6", false],
    ["#d9cfbb", "#d0c5b0", "#f4f2ea", false],
    ["#b48f68", "#c7ab86", "#3c4246", true],
    ["#dedbd2", "#d3cfc4", "#4a5054", true],
  ];

  /**
   * Paint a tiling facade of windows on brick or render: one tile is one bay by one storey.
   * Modern facades get tall balcony doors and a floor band in place of sash windows.
   */
  function createFacade(wall, mortar, frameColor, isModern, chance) {
    return canvasTexture(
      256,
      256,
      (context, width, height) => {
        context.fillStyle = wall;
        context.fillRect(0, 0, width, height);
        context.fillStyle = mortar;
        for (let y = 0; y < height; y += 8) context.fillRect(0, y, width, 1.2);
        for (let i = 0; i < 900; i++) {
          context.fillStyle = `rgba(${chance() < 0.5 ? "0,0,0" : "255,235,210"},${chance() * 0.1})`;
          context.fillRect(Math.floor(chance() * 16) * 16, Math.floor(chance() * 32) * 8, 16, 7);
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

  /** Paint tiling roof tiles. */
  function createRoofTexture(chance) {
    return canvasTexture(
      128,
      128,
      (context, width, height) => {
        for (let y = 0; y < height; y += 16) {
          for (let x = 0; x < width; x += 16) {
            const shade = 92 + chance() * 30;
            context.fillStyle = `rgb(${shade * 1.25},${shade * 0.95},${shade * 0.84})`;
            context.fillRect(x + (y % 32 ? 8 : 0), y, 16, 16);
          }
          context.fillStyle = "rgba(0,0,0,0.3)";
          context.fillRect(0, y, width, 2);
        }
      },
      { repeat: true },
    );
  }

  /** Create the materials of the walls, one for each kind of facade. */
  const createWallMaterials = (chance) =>
    FACADES.map(
      (facade) =>
        new THREE.MeshStandardMaterial({
          map: createFacade(...facade, chance),
          vertexColors: true,
          roughness: 0.85,
          ...settingsFor("facade"),
        }),
    );

  /** Create the material of pitched roofs. */
  const createRoofMaterial = (chance) =>
    new THREE.MeshStandardMaterial({
      map: createRoofTexture(chance),
      vertexColors: true,
      roughness: 0.9,
      side: THREE.DoubleSide,
      ...settingsFor("tiles"),
    });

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
  function addFlatRoof(parts, points, eaves, chance) {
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
    if (chance() < 0.6) {
      slab(0.8, 2.6, eaves + 0.4, 0x59666c);
      slab(0.84, 0.25, eaves + 3, 0x8d8f8c);
    } else {
      parts.push({
        geometry: boxAt(5, 1.7, 3.2, cx, eaves + 1.2, cz, chance() * 3),
        color: 0x8b8a86,
      });
    }
  }

  /** Create a mesh that casts and receives shadows. */
  function createShadowedMesh(geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  /**
   * Extrude mapped footprints into houses with hipped roofs and flat-roofed riverside blocks.
   * @param {object[]} buildings From the map data: each with flat points, levels if known, builtLevels to build it to another height
   *   without changing the looks that chance gives the rest, hasBalconies if it is false for a large one by the river, isOld if a large
   *   one has the walls and windows of a house, isRendered if whether it has pale walls is known, and roofTint, the red, green and blue
   *   that its roof tiles are multiplied by, and isBuiltElsewhere to leave it out without changing the looks of the rest. Those marked as
   *   a landmark or a station are also left out, as they are built one by one.
   * @param {() => number} chance Random numbers from 0 to 1, for their looks.
   * @param {object} [materials] What an earlier call returned, to share its textures instead of painting more.
   * @returns {{group: THREE.Group, materials: object}} The buildings, and what they are made of.
   */
  return (buildings, chance, materials) => {
    const wallMaterials = materials?.walls ?? createWallMaterials(chance);
    const emptyMesh = () => ({ positions: [], normals: [], uvs: [], colors: [] });
    const emptyParts = () => ({
      facades: FACADES.map(emptyMesh),
      pitched: emptyMesh(),
      details: [],
    });
    const shown = emptyParts();
    const leftOut = emptyParts();
    for (const building of buildings) {
      if (building.landmark || building.station) continue;
      const { facades, pitched, details } = building.isBuiltElsewhere ? leftOut : shown;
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
      const likelyStoreys =
        building.levels ?? (isLarge ? 3 + Math.floor(chance() * 3) : area < 45 ? 1 : 2);
      const storeys = building.builtLevels ?? likelyStoreys;
      const base = LEVELS.ground - 0.6;
      const eaves = LEVELS.ground + storeys * 2.9;
      const isPale = chance() >= 0.5;
      const facade =
        facades[(isLarge && !building.isOld ? 2 : 0) + ((building.isRendered ?? isPale) ? 1 : 0)];
      const wallTint = new THREE.Color().setHSL(
        0.08 + chance() * 0.04,
        chance() * 0.25,
        0.86 + chance() * 0.14,
      );
      const roofTint = new THREE.Color().setHSL(
        chance() < 0.5 ? 0.05 : 0.58,
        0.12,
        0.7 + chance() * 0.3,
      );
      if (building.roofTint) roofTint.setRGB(...building.roofTint);
      const ridge = ridgeOf(points);
      const isRiverside =
        isLarge &&
        building.hasBalconies !== false &&
        points.some(([x, z]) => world.clearance(x, z) > -75);
      let around = 0;
      points.forEach(([x, z], i) => {
        const [nx, nz] = points[(i + 1) % points.length];
        const length = Math.hypot(nx - x, nz - z);
        const u0 = around / 3.2;
        const bays = Math.max(1, Math.round(length / 3.2));
        const u1 = u0 + (length < 1.6 ? length / 24 : bays);
        const v0 = -0.6 / 2.9;
        pushQuad(
          facade,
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
        addFlatRoof(details, points, eaves, chance);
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
            chance() * 0.2,
          ),
          color: CHIMNEY,
        });
      }
    }
    const { facades, pitched, details } = shown;
    const roofMaterial = materials?.roof ?? createRoofMaterial(chance);
    const detailMaterial =
      materials?.detail ??
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.75,
        ...settingsFor("plain"),
      });
    const group = new THREE.Group();
    facades.forEach((raw, i) => {
      if (raw.positions.length) group.add(createShadowedMesh(toGeometry(raw), wallMaterials[i]));
    });
    if (pitched.positions.length) group.add(createShadowedMesh(toGeometry(pitched), roofMaterial));
    if (details.length) group.add(createShadowedMesh(mergeParts(details), detailMaterial));
    return {
      group,
      materials: { walls: wallMaterials, roof: roofMaterial, detail: detailMaterial },
    };
  };
})();
