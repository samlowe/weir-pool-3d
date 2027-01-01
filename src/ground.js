/*
 * The flat ground: what is painted on it, the painted tiles near the river, and the plain land everywhere else.
 *
 * A painting is a list of shapes, in the order they are painted, from grassPatches, area, line, eraseArea and eraseLine. All are
 * given in metres on the map, so that the same painting can be done at any scale.
 */
WeirPool.ground = (() => {
  const { world, tiles, util } = WeirPool;
  const { LEVELS } = world;
  const { canvasTexture, mergeParts } = util;

  const GRASS = "#6d8442";
  const GRASS_PATCHES = ["#7b9049", "#5e7738", "#8b9654", "#657c3d", "#97995c"];
  const PATCH_OPACITY = 0.22;
  /** What grass with its patches averages out to, for land too far off to paint. */
  const MEADOW = "#6f8543";
  const PIXELS_PER_METRE = 2;
  /** Metres painted past each side of a tile, so that what blurs into its edges with distance is what its neighbour has there. */
  const BORDER = 4;
  /** Metres that each piece of ground overlaps its neighbours, or specks of sky show through the joins. */
  const OVERLAP = 2;
  /** Metres between the points of plain land that are given a colour, which must divide a tile. */
  const PLAIN_STEP = 10;
  /** How many samples of the painting to take across each step, to average for a point's colour. */
  const SAMPLES = 4;
  /** Metres that plain land goes on for past the world's edge, beyond where the haze hides it. */
  const FAR = 1400;

  /** Find the rectangle around some points, with a margin. */
  function boxAround(points, margin = 0) {
    const [xs, zs] = [0, 1].map((axis) => points.map((point) => point[axis]));
    return {
      minX: Math.min(...xs) - margin,
      maxX: Math.max(...xs) + margin,
      minZ: Math.min(...zs) - margin,
      maxZ: Math.max(...zs) + margin,
    };
  }

  /**
   * Trace round rectangles that meet edge to edge, as those of the reaches do.
   * @param {object[]} rectangles Each with minX, maxX, minZ and maxZ.
   * @returns {Array<number[][]>} Loops of [x, z] corners, each running the same way round the rectangles.
   */
  function outlineOf(rectangles) {
    const sortedSides = (...sides) =>
      [...new Set(rectangles.flatMap((box) => sides.map((side) => box[side])))].sort(
        (a, b) => a - b,
      );
    const [xs, zs] = [sortedSides("minX", "maxX"), sortedSides("minZ", "maxZ")];
    const isCovered = (column, row) =>
      rectangles.some(
        ({ minX, maxX, minZ, maxZ }) =>
          minX <= xs[column] && maxX >= xs[column + 1] && minZ <= zs[row] && maxZ >= zs[row + 1],
      );
    const edges = new Map();
    for (let row = 0; row < zs.length - 1; row++)
      for (let column = 0; column < xs.length - 1; column++) {
        if (!isCovered(column, row)) continue;
        const [west, east, north, south] = [column, column + 1, row, row + 1];
        for (const [from, to, across, down] of [
          [[west, north], [east, north], 0, -1],
          [[east, north], [east, south], 1, 0],
          [[east, south], [west, south], 0, 1],
          [[west, south], [west, north], -1, 0],
        ])
          if (!isCovered(column + across, row + down)) edges.set(from.join(), to);
      }
    const loops = [];
    while (edges.size) {
      const loop = [];
      let [corner] = edges.keys();
      while (edges.has(corner)) {
        const [column, row] = edges.get(corner);
        edges.delete(corner);
        loop.push([xs[column], zs[row]]);
        corner = `${column},${row}`;
      }
      loops.push(loop);
    }
    return loops;
  }

  /** Trace outlines or a line as one path, moved and scaled from metres to pixels. */
  function trace(context, outlines, { minX, minZ }, scale) {
    context.beginPath();
    for (const points of outlines)
      points.forEach(([x, z], i) => {
        const [left, top] = [(x - minX) * scale, (z - minZ) * scale];
        if (i) context.lineTo(left, top);
        else context.moveTo(left, top);
      });
  }

  /** Paint a polygon of [x, z] pairs in a colour, apart from any holes in it, which must run the opposite way round to it. */
  const area = (points, color, holes = []) => ({
    box: boxAround(points),
    paint: (context, origin, scale) => {
      context.fillStyle = color;
      trace(context, [points, ...holes], origin, scale);
      context.fill();
    },
  });

  /** Paint a line through [x, z] pairs in a colour, so many metres wide, with ends that are "round" or "butt". */
  const line = (points, color, metres, ends = "round") => ({
    box: boxAround(points, metres),
    paint: (context, origin, scale) => {
      context.strokeStyle = color;
      context.lineWidth = metres * scale;
      context.lineCap = ends;
      context.lineJoin = "round";
      trace(context, [points], origin, scale);
      context.stroke();
    },
  });

  /** Make a shape cut the ground away instead of colouring it. */
  const erase = (shape) => ({ ...shape, isErased: true });
  /** Cut away a polygon, such as a river, apart from any holes in it, such as islands. */
  const eraseArea = (points, holes) => erase(area(points, "#000", holes));
  /** Cut away a line so many metres wide. */
  const eraseLine = (points, metres, ends) => erase(line(points, "#000", metres, ends));

  /** Paint one patch of another green on the grass. */
  function grassPatch({ x, z, radiusX, radiusZ, turn, color }) {
    const reach = Math.max(radiusX, radiusZ);
    return {
      box: boxAround([[x, z]], reach),
      paint: (context, { minX, minZ }, scale) => {
        context.globalAlpha = PATCH_OPACITY;
        context.fillStyle = color;
        context.beginPath();
        context.ellipse(
          (x - minX) * scale,
          (z - minZ) * scale,
          radiusX * scale,
          radiusZ * scale,
          turn,
          0,
          7,
        );
        context.fill();
        context.globalAlpha = 1;
      },
    };
  }

  /**
   * Mottle a rectangle of grass with patches of other greens.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} rectangle Where their middles lie.
   * @param {number} count How many. The weir's reach has about one for each 470 square metres.
   * @param {() => number} chance Random numbers from 0 to 1, of which each patch takes five.
   * @returns {object[]} Shapes for a painting.
   */
  function grassPatches({ minX, maxX, minZ, maxZ }, count, chance) {
    return Array.from({ length: count }, (_, i) =>
      grassPatch({
        x: minX + chance() * (maxX - minX),
        z: minZ + chance() * (maxZ - minZ),
        radiusX: (5 + chance() * 46) / 2,
        radiusZ: (4 + chance() * 22) / 2,
        turn: chance() * 3,
        color: GRASS_PATCHES[i % GRASS_PATCHES.length],
      }),
    );
  }

  /** Paint grass over a whole canvas, then those shapes that touch it. */
  function paint(context, painting, { minX, minZ }, scale) {
    const { width, height } = context.canvas;
    const [maxX, maxZ] = [minX + width / scale, minZ + height / scale];
    context.fillStyle = GRASS;
    context.fillRect(0, 0, width, height);
    for (const { box, isErased, paint: paintShape } of painting) {
      if (box.minX > maxX || box.maxX < minX || box.minZ > maxZ || box.maxZ < minZ) continue;
      context.globalCompositeOperation = isErased ? "destination-out" : "source-over";
      paintShape(context, { minX, minZ }, scale);
    }
  }

  /** Light every kind of ground alike, so that it does not show where one ends and another starts. */
  const createGroundMaterial = (options) =>
    new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.4, ...options });

  /** Build a flat rectangle at ground level. */
  const flatRectangle = ({ minX, maxX, minZ, maxZ }) =>
    new THREE.PlaneGeometry(maxX - minX, maxZ - minZ)
      .rotateX(-Math.PI / 2)
      .translate((minX + maxX) / 2, LEVELS.ground, (minZ + maxZ) / 2);

  /** Create the material of land with no texture, which gives way to painted ground where they overlap. */
  const createPlainMaterial = (options) =>
    createGroundMaterial({
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
      ...options,
    });

  /** Create a mesh of ground. */
  function createGroundMesh(geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Find the part of a tile that lies within a rectangle. */
  function partWithin(tile, bounds) {
    const { minX, maxX, minZ, maxZ } = tiles.boundsOf(tile);
    return {
      minX: Math.max(minX, bounds.minX),
      maxX: Math.min(maxX, bounds.maxX),
      minZ: Math.max(minZ, bounds.minZ),
      maxZ: Math.min(maxZ, bounds.maxZ),
    };
  }

  /**
   * Paint a whole reach on one canvas. Its tiles are cut from there, rather than each being painted by itself, because a browser may
   * smooth the edge of a shape a little differently where it runs off the canvas.
   */
  function paintSheet({ minX, maxX, minZ, maxZ }, painting) {
    const canvas = util.createCanvas(
      (maxX - minX) * PIXELS_PER_METRE,
      (maxZ - minZ) * PIXELS_PER_METRE,
    );
    paint(
      canvas.getContext("2d", { willReadFrequently: true }),
      painting,
      { minX, minZ },
      PIXELS_PER_METRE,
    );
    return canvas;
  }

  /** Free a canvas's memory at once, as some browsers are slow to do so and allow only so much. */
  function releaseCanvas(canvas) {
    canvas.width = canvas.height = 0;
  }

  /** Copy a sheet onto a smaller canvas, its corner at a position there, stretching its outermost pixels over any part it does not reach. */
  function copyFromSheet(context, sheet, left, top) {
    const { canvas } = context;
    const [right, bottom] = [left + sheet.width, top + sheet.height];
    const { width, height } = canvas;
    context.imageSmoothingEnabled = false;
    context.drawImage(sheet, left, top);
    if (left > 0) context.drawImage(canvas, left, 0, 1, height, 0, 0, left, height);
    if (right < width)
      context.drawImage(canvas, right - 1, 0, 1, height, right, 0, width - right, height);
    if (top > 0) context.drawImage(canvas, 0, top, width, 1, 0, 0, width, top);
    if (bottom < height)
      context.drawImage(canvas, 0, bottom - 1, width, 1, 0, bottom, width, height - bottom);
  }

  /**
   * Describe a ground tile's texture origin, world quad extents (with overlap), and UV bounds so batched and unbatched
   * ground paths stay identical.
   * @param {{column: number, row: number}} tile Grid tile coordinates.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} bounds Reach bounds in metres.
   * @returns {{origin: {minX: number, minZ: number}, size: number, x0: number, x1: number, z0: number, z1: number, u0: number, u1: number, v0: number, v1: number}}
   *   Tile texture origin, side length in metres, overlapped quad corners, and corresponding UVs.
   */
  function describeTile(tile, bounds) {
    const square = tiles.boundsOf(tile);
    const origin = { minX: square.minX - BORDER, minZ: square.minZ - BORDER };
    const size = tiles.SIZE + BORDER * 2;
    const { minX, maxX, minZ, maxZ } = partWithin(tile, bounds);
    const [x0, x1, z0, z1] = [minX - OVERLAP, maxX + OVERLAP, minZ - OVERLAP, maxZ + OVERLAP];
    return {
      origin,
      size,
      x0,
      x1,
      z0,
      z1,
      u0: (x0 - origin.minX) / size,
      u1: (x1 - origin.minX) / size,
      v0: 1 - (z0 - origin.minZ) / size,
      v1: 1 - (z1 - origin.minZ) / size,
    };
  }

  /**
   * Cut one tile of ground out of a painted sheet, and build the part of it within a reach's bounds.
   * @param {{column: number, row: number}} tile Which one.
   * @param {object} bounds The rectangle that the reach covers.
   * @param {HTMLCanvasElement} sheet The painted ground.
   * @param {object} corner The rectangle that the sheet covers.
   * @returns {THREE.Mesh} The tile.
   */
  function createTile(tile, bounds, sheet, corner) {
    const { origin, size, x0, x1, z0, z1 } = describeTile(tile, bounds);
    const pixels = size * PIXELS_PER_METRE;
    const map = canvasTexture(pixels, pixels, (context) =>
      copyFromSheet(
        context,
        sheet,
        (corner.minX - origin.minX) * PIXELS_PER_METRE,
        (corner.minZ - origin.minZ) * PIXELS_PER_METRE,
      ),
    );
    map.premultiplyAlpha = false;
    const geometry = flatRectangle({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (position.getX(i) - origin.minX) / size,
        1 - (position.getZ(i) - origin.minZ) / size,
      );
    return createGroundMesh(geometry, createGroundMaterial({ map, alphaTest: 0.5 }));
  }

  /** Precomputed sRGB byte to linear float lookup table for fast plain-ground colour averaging. */
  const SRGB_TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
    const s = i / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  /** Plain-land squares processed per generator step in createPlainSquaresInSteps. */
  const PLAIN_SQUARES_PER_STEP = 8;

  /**
   * Paint a rectangle coarsely, to find roughly what colour the ground would be anywhere in it.
   * @returns {(x: number, z: number, out: number[]) => void} Appends the average linear RGB colour about a point to out.
   */
  function sampleColors({ minX, maxX, minZ, maxZ }, painting) {
    const canvas = util.createCanvas(
      Math.ceil((maxX - minX) / PLAIN_STEP + 1) * SAMPLES,
      Math.ceil((maxZ - minZ) / PLAIN_STEP + 1) * SAMPLES,
    );
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const origin = { minX: minX - PLAIN_STEP / 2, minZ: minZ - PLAIN_STEP / 2 };
    const dryLand = painting.filter(({ isErased }) => !isErased);
    paint(context, dryLand, origin, SAMPLES / PLAIN_STEP);
    const { data, width } = context.getImageData(0, 0, canvas.width, canvas.height);
    releaseCanvas(canvas);
    const invSamplesSq = 1 / (SAMPLES * SAMPLES);
    return (x, z, out) => {
      const column = Math.floor((x - origin.minX) / PLAIN_STEP) * SAMPLES;
      const row = Math.floor((z - origin.minZ) / PLAIN_STEP) * SAMPLES;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SAMPLES; dy++) {
        const rowBase = (row + dy) * width + column;
        for (let dx = 0; dx < SAMPLES; dx++) {
          const offset = (rowBase + dx) * 4;
          r += SRGB_TO_LINEAR[data[offset]];
          g += SRGB_TO_LINEAR[data[offset + 1]];
          b += SRGB_TO_LINEAR[data[offset + 2]];
        }
      }
      out.push(r * invSamplesSq, g * invSamplesSq, b * invSamplesSq);
    };
  }

  /** Lay flat squares with no texture, coloured roughly as they would have been painted, yielding periodically. */
  function* createPlainSquaresInSteps(squares, bounds, painting) {
    const pushColorAt = sampleColors(bounds, painting);
    yield;
    /** Find how far to push a point out, to overlap the next square, from its number and that of the last. */
    const overlapAt = (i, last) => (i === 0 ? -OVERLAP : i === last ? OVERLAP : 0);
    const [positions, normals, colors, indices] = [[], [], [], []];
    for (let s = 0; s < squares.length; s++) {
      const { minX, maxX, minZ, maxZ } = partWithin(squares[s], bounds);
      const columns = Math.ceil((maxX - minX) / PLAIN_STEP);
      const rows = Math.ceil((maxZ - minZ) / PLAIN_STEP);
      const first = positions.length / 3;
      for (let row = 0; row <= rows; row++)
        for (let column = 0; column <= columns; column++) {
          const x = Math.min(minX + column * PLAIN_STEP, maxX);
          const z = Math.min(minZ + row * PLAIN_STEP, maxZ);
          positions.push(x + overlapAt(column, columns), LEVELS.ground, z + overlapAt(row, rows));
          normals.push(0, 1, 0);
          pushColorAt(x, z, colors);
          if (row === rows || column === columns) continue;
          const corner = first + row * (columns + 1) + column;
          const below = corner + columns + 1;
          indices.push(corner, below, corner + 1, below, below + 1, corner + 1);
        }
      if ((s + 1) % PLAIN_SQUARES_PER_STEP === 0) yield;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return createGroundMesh(geometry, createPlainMaterial({ vertexColors: true }));
  }

  /** Lay flat squares at once, given and returning the same as createPlainSquaresInSteps. */
  const createPlainSquares = (squares, bounds, painting) =>
    WeirPool.util.finishSteps(createPlainSquaresInSteps(squares, bounds, painting));

  /**
   * Lay the ground of a reach: painted tiles near water, cut away over it, and plain land in the squares between.
   * @param {object} reach What to lay.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} reach.bounds The rectangle to cover.
   * @param {Array<number[][]>} reach.waters Outlines of the water that tiles are needed near, as [x, z] pairs.
   * @param {object[]} [reach.extraGround] Rectangles to paint although far from water.
   * @param {object[]} reach.painting The shapes to paint, in order.
   * @param {boolean} [reach.isContinued] Whether the painting takes in the reaches around, so that tiles which overlap at the edge
   *   between two of them show the same thing.
   * @yields {undefined} After each piece of work.
   * @returns {THREE.Mesh[]} A mesh for each painted tile, and one for the plain land if there is any.
   */
  function* layGround({ bounds, waters, extraGround, painting, isContinued = false }) {
    const needed = tiles.neededIn(bounds, { waters, extraGround });
    const neededKeys = new Set(needed.map(tiles.key));
    const painted = isContinued ? tiles.grow(bounds, BORDER) : bounds;
    const sheet = paintSheet(painted, painting);
    const plain = tiles.covering(bounds).filter((tile) => !neededKeys.has(tiles.key(tile)));
    yield;
    const meshes = [];
    for (const tile of needed) {
      meshes.push(createTile(tile, bounds, sheet, painted));
      yield;
    }
    releaseCanvas(sheet);
    return [...meshes, ...(plain.length ? [createPlainSquares(plain, bounds, painting)] : [])];
  }

  /**
   * Copy one square tile of RGBA pixels from a painted sheet into a DataArrayTexture layer buffer, clamping at sheet edges
   * and flipping rows vertically to match WebGL texture coordinates.
   * @param {Uint8ClampedArray} sheetPixels Flat RGBA pixels of the painted sheet.
   * @param {number} sheetWidth Sheet width in pixels.
   * @param {number} sheetHeight Sheet height in pixels.
   * @param {number} offsetX Sheet x coordinate corresponding to tile pixel 0.
   * @param {number} offsetY Sheet y coordinate corresponding to tile pixel 0.
   * @param {number} tileSize Width and height of the square tile in pixels.
   * @param {Uint8Array} target Destination DataArrayTexture byte buffer.
   * @param {number} targetOffset Byte offset in target where this tile's layer starts.
   */
  function extractTilePixels(
    sheetPixels,
    sheetWidth,
    sheetHeight,
    offsetX,
    offsetY,
    tileSize,
    target,
    targetOffset,
  ) {
    const rowBytes = tileSize * 4;
    const sheetRowBytes = sheetWidth * 4;
    const maxX = sheetWidth - 1;
    const maxY = sheetHeight - 1;
    const insideStart = Math.min(tileSize, Math.max(0, -offsetX));
    const insideEnd = Math.max(0, Math.min(tileSize, sheetWidth - offsetX));
    for (let ty = 0; ty < tileSize; ty++) {
      const sy = Math.min(maxY, Math.max(0, ty + offsetY));
      const srcRowStart = sy * sheetRowBytes;
      const dstRowStart = targetOffset + (tileSize - 1 - ty) * rowBytes;
      if (insideStart < insideEnd) {
        const srcCopyStart = srcRowStart + (insideStart + offsetX) * 4;
        const srcCopyEnd = srcRowStart + (insideEnd + offsetX) * 4;
        target.set(sheetPixels.subarray(srcCopyStart, srcCopyEnd), dstRowStart + insideStart * 4);
      }
      if (insideStart > 0) {
        const leftPixel = srcRowStart;
        for (let tx = 0; tx < insideStart; tx++) {
          const dst = dstRowStart + tx * 4;
          target[dst] = sheetPixels[leftPixel];
          target[dst + 1] = sheetPixels[leftPixel + 1];
          target[dst + 2] = sheetPixels[leftPixel + 2];
          target[dst + 3] = sheetPixels[leftPixel + 3];
        }
      }
      if (insideEnd < tileSize) {
        const rightPixel = srcRowStart + maxX * 4;
        for (let tx = insideEnd; tx < tileSize; tx++) {
          const dst = dstRowStart + tx * 4;
          target[dst] = sheetPixels[rightPixel];
          target[dst + 1] = sheetPixels[rightPixel + 1];
          target[dst + 2] = sheetPixels[rightPixel + 2];
          target[dst + 3] = sheetPixels[rightPixel + 3];
        }
      }
    }
  }

  /**
   * Make a function that reads a painted sheet's colour at a point.
   * @param {Uint8ClampedArray} pixels The sheet's bytes, four to a pixel.
   * @param {number} width The sheet's width in pixels.
   * @param {number} height The sheet's height in pixels.
   * @param {{minX: number, minZ: number}} covered The rectangle that the sheet covers.
   * @returns {(x: number, z: number) => number[]} Gives the red, green, blue and alpha bytes at a point. Every call returns the
   *   same array, so copy anything that has to outlast the next one.
   */
  function createColorReader(pixels, width, height, { minX, minZ }) {
    const color = [0, 0, 0, 0];
    return (x, z) => {
      const column = util.clamp(Math.floor((x - minX) * PIXELS_PER_METRE), 0, width - 1);
      const row = util.clamp(Math.floor((z - minZ) * PIXELS_PER_METRE), 0, height - 1);
      const offset = (row * width + column) * 4;
      for (let channel = 0; channel < 4; channel++) color[channel] = pixels[offset + channel];
      return color;
    };
  }

  /**
   * Lay a reach's ground directly as one batched layered-scenery mesh (plus plain land if any), slicing CPU sheet pixels
   * straight into the DataArrayTexture without intermediate tile canvases or GPU readbacks.
   * @param {object} reach As for layGround, with reach.name as the mesh name prefix. If given, reach.onPainted is called with a function
   *   that reads the painting's colour at a point, before the painting is let go of.
   * @yields {undefined} After each piece of work.
   * @returns {THREE.Mesh[]} The batched ground mesh (if any painted tiles exist) followed by any plain land mesh.
   */
  function* layBatchedGround({
    bounds,
    waters,
    extraGround,
    painting,
    isContinued = false,
    name,
    onPainted,
  }) {
    const needed = tiles.neededIn(bounds, { waters, extraGround });
    const neededKeys = new Set(needed.map(tiles.key));
    const plain = tiles.covering(bounds).filter((tile) => !neededKeys.has(tiles.key(tile)));
    const meshes = [];
    if (needed.length) {
      const painted = isContinued ? tiles.grow(bounds, BORDER) : bounds;
      const sheet = paintSheet(painted, painting);
      const { width: sheetWidth, height: sheetHeight } = sheet;
      const sheetPixels = sheet
        .getContext("2d", { willReadFrequently: true })
        .getImageData(0, 0, sheetWidth, sheetHeight).data;
      releaseCanvas(sheet);
      onPainted?.(createColorReader(sheetPixels, sheetWidth, sheetHeight, painted));
      yield;

      const size = tiles.SIZE + BORDER * 2;
      const tilePixels = size * PIXELS_PER_METRE;
      const layerBytes = tilePixels * tilePixels * 4;
      const layerData = new Uint8Array(layerBytes * needed.length);
      const quads = [];

      for (let i = 0; i < needed.length; i++) {
        const { origin, x0, x1, z0, z1, u0, u1, v0, v1 } = describeTile(needed[i], bounds);
        const offsetX = Math.round((origin.minX - painted.minX) * PIXELS_PER_METRE);
        const offsetY = Math.round((origin.minZ - painted.minZ) * PIXELS_PER_METRE);
        extractTilePixels(
          sheetPixels,
          sheetWidth,
          sheetHeight,
          offsetX,
          offsetY,
          tilePixels,
          layerData,
          i * layerBytes,
        );
        quads.push({ x0, x1, z0, z1, y: LEVELS.ground, u0, u1, v0, v1, layer: i });
        yield;
      }
      const batched = WeirPool.layeredScenery.createGroundMesh(quads, layerData, tilePixels, name);
      if (batched) meshes.push(batched);
    }
    if (plain.length) meshes.push(yield* createPlainSquaresInSteps(plain, bounds, painting));
    return meshes;
  }

  /** Lay batched ground at once, given and returning the same as layBatchedGround. */
  const createBatchedGround = (reach) => WeirPool.util.finishSteps(layBatchedGround(reach));

  /** Lay the ground of a reach at once, given and returning the same as layGround. */
  const createGround = (reach) => WeirPool.util.finishSteps(layGround(reach));

  /**
   * Lay plain land around the world, out to where the haze hides it.
   * @param {Array<number[][]>} holes Outlines, as [x, z] pairs, of what it goes round: the reaches and the river past them.
   * @param {Array<number[][]>} [islands] Outlines of land within the holes.
   * @returns {THREE.Mesh} One mesh of it all.
   */
  function createSurround(holes, islands = []) {
    const toVectors = (outline) => outline.map(([x, z]) => new THREE.Vector2(x, -z));
    const { minX, maxX, minZ, maxZ } = boxAround(holes.flat(), FAR);
    const mainland = new THREE.Shape(
      toVectors([
        [minX, minZ],
        [maxX, minZ],
        [maxX, maxZ],
        [minX, maxZ],
      ]),
    );
    mainland.holes = holes.map((hole) => new THREE.Path(toVectors(hole)));
    const parts = [mainland, ...islands.map((island) => new THREE.Shape(toVectors(island)))].map(
      (shape) => ({
        geometry: new THREE.ShapeGeometry(shape)
          .rotateX(-Math.PI / 2)
          .translate(0, LEVELS.ground, 0),
      }),
    );
    return createGroundMesh(mergeParts(parts), createPlainMaterial({ color: MEADOW }));
  }

  /** Flatten an ordered list of reach layer objects into one painting in river order per layer. */
  function flattenLayers(reachLayers) {
    return ["patches", "cover", "paths", "cuts"].flatMap((layer) =>
      reachLayers.flatMap((layers) => (layers ? layers[layer] : [])),
    );
  }

  /** Tell whether two axis-aligned boxes overlap. */
  const boxesOverlap = (a, b) =>
    a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;

  /**
   * Build the minimal ground layers from a neighbouring reach whose shapes overlap targetBounds (expanded for tile border
   * and overlap), using only static map metadata so no neighbouring reach design needs to be loaded.
   * @param {{minX: number, maxX: number, minZ: number, maxZ: number}} targetBounds Bounds of the reach being painted.
   * @param {object} neighbour Neighbour reach entry from WeirPool.reaches (or null).
   * @param {object} [options] Optional seam details.
   * @param {object[]} [options.boundarySteps] Traced boundary bank steps from banks.joinAtCut.
   * @param {number[][][]} [options.extraCuts] Additional cut outlines touching the seam.
   * @returns {{patches: object[], cover: object[], paths: object[], cuts: object[]}} Seam layers for neighbour.
   */
  function seamLayersFor(targetBounds, neighbour, { boundarySteps = [], extraCuts = [] } = {}) {
    if (!neighbour) return { patches: [], cover: [], paths: [], cuts: [] };
    const margin = BORDER + OVERLAP + 2;
    const padded = {
      minX: targetBounds.minX - margin,
      maxX: targetBounds.maxX + margin,
      minZ: targetBounds.minZ - margin,
      maxZ: targetBounds.maxZ + margin,
    };
    const keep = (shapes) => shapes.filter(({ box }) => boxesOverlap(box, padded));
    const { toPoints, seededRandom } = util;
    const { BANK_PROFILES } = world;
    const slopeCuts = boundarySteps.length
      ? WeirPool.banks
          .slopeOutlines([
            { profile: BANK_PROFILES.tidal, level: LEVELS.tidal, steps: boundarySteps },
          ])
          .map((slope) => eraseArea(slope))
      : [];
    if (neighbour.id === "weir") {
      const { bounds } = neighbour;
      const upstreamDepth = bounds.maxZ - world.DOWNSTREAM_SEAM;
      const downstreamArea = { ...bounds, maxZ: world.DOWNSTREAM_SEAM };
      const downstreamPatches = Math.round(
        (2600 * (downstreamArea.maxZ - downstreamArea.minZ)) / upstreamDepth,
      );
      const patches = keep(grassPatches(downstreamArea, downstreamPatches, seededRandom(83)));
      const cover = keep(MAP_DATA.downstream.woods.map((w) => area(toPoints(w), "#56603a")));
      const paths = keep(
        MAP_DATA.downstream.paths.map(({ points, road }) =>
          line(toPoints(points), road ? "#74736f" : "#b9ac90", road ? 5.5 : 2.4),
        ),
      );
      const cuts = keep([
        eraseArea(world.downstreamWater),
        ...slopeCuts,
        ...extraCuts.map((outline) => eraseArea(outline)),
      ]);
      return { patches, cover, paths, cuts };
    }
    const { bounds, map, seed } = neighbour;
    const data = WeirPool.REACH_DATA?.[neighbour.id];
    const size = (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ);
    const patches =
      seed !== undefined
        ? keep(grassPatches(bounds, Math.round(size / 470), seededRandom(seed)))
        : [];
    const cover = keep([
      ...(map?.woods ?? []).map((wood) => area(wood, "#56603a")),
      ...(neighbour.seamCoverLines ?? []).map(({ points, color, width, ends }) =>
        line(points, color, width, ends),
      ),
    ]);
    const weirPaths = new Set(
      [...MAP_DATA.paths, ...MAP_DATA.downstream.paths].map(({ points }) => points.join()),
    );
    const paths = keep(
      (data?.paths ?? [])
        .filter(({ points }) => !weirPaths.has(points.join()))
        .map(({ points, road }) =>
          line(toPoints(points), road ? "#74736f" : "#b9ac90", road ? 5.5 : 2.4),
        ),
    );
    const cuts = keep([
      ...(map ? [eraseArea(map.water, map.islands)] : []),
      ...(map?.lakes ?? []).map((lake) => eraseArea(lake)),
      ...slopeCuts,
      ...extraCuts.map((outline) => eraseArea(outline)),
    ]);
    return { patches, cover, paths, cuts };
  }

  return {
    outlineOf,
    grassPatches,
    area,
    line,
    eraseArea,
    eraseLine,
    flattenLayers,
    seamLayersFor,
    layGround,
    createGround,
    layBatchedGround,
    createBatchedGround,
    createSurround,
  };
})();
