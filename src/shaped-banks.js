/*
 * Banks that are shaped along their length, for a reach that builds some of its own: places set out along the water's edge, and surfaces
 * laid over rows of points with a colour for each piece. src/banks.js builds the plain ones.
 */
WeirPool.shapedBanks = (() => {
  const { lerp, clamp } = WeirPool.util;

  /**
   * Set out places along a line of the water's edge.
   * @param {number[][]} line Its points as [x, z], running so that the land is on the right.
   * @param {number} every Metres from one place to the next, or a little less.
   * @returns {Array<{x: number, z: number, outX: number, outZ: number, along: number}>} The places, with the direction to land, turned
   *   gradually about the line's corners, and metres along the line.
   */
  function setOut(line, every) {
    const sides = line.slice(1).map(([bx, bz], i) => {
      const [ax, az] = line[i];
      const length = Math.hypot(bx - ax, bz - az);
      return { ax, az, bx, bz, length, outX: -(bz - az) / length, outZ: (bx - ax) / length };
    });
    const cornerAt = (i) => {
      const [before, after] = [sides[Math.max(0, i - 1)], sides[Math.min(sides.length - 1, i)]];
      const [outX, outZ] = [before.outX + after.outX, before.outZ + after.outZ];
      const size = Math.hypot(outX, outZ) || 1;
      return [outX / size, outZ / size];
    };
    let start = 0;
    return sides.flatMap(({ ax, az, bx, bz, length }, i) => {
      const [from, to] = [cornerAt(i), cornerAt(i + 1)];
      const count = Math.ceil(length / every);
      const isLast = i === sides.length - 1;
      const places = Array.from({ length: count + (isLast ? 1 : 0) }, (_, k) => {
        const share = k / count;
        return {
          x: lerp(ax, bx, share),
          z: lerp(az, bz, share),
          outX: lerp(from[0], to[0], share),
          outZ: lerp(from[1], to[1], share),
          along: start + length * share,
        };
      });
      start += length;
      return places;
    });
  }

  /** Find the point so many metres inland of a place on the water's edge, at a height. */
  const pointAt = ({ x, z, outX, outZ }, out, y) => [x + outX * out, y, z + outZ * out];

  /**
   * Lay a surface over rows of points, each row as long as the others. Rows run along the bank and the points of each inland, so that the
   * surface faces up.
   * @param {number[][][]} rows The points as [x, y, z].
   * @param {(row: number, column: number) => (number|string|THREE.Color|null)} colorAt Colour of the piece between a row and column and
   *   the next, or null to leave it out.
   * @param {number} [size] Metres that a texture covers, seen from above.
   * @returns {THREE.BufferGeometry} The surface, shaded smoothly.
   */
  function layOver(rows, colorAt, size = 1) {
    const columns = rows[0].length;
    const [index, colors] = [[], []];
    const tint = new THREE.Color();
    for (let row = 0; row < rows.length - 1; row++)
      for (let column = 0; column < columns - 1; column++) {
        const color = colorAt(row, column);
        if (color === null) continue;
        const [here, next] = [row * columns + column, (row + 1) * columns + column];
        index.push(here, here + 1, next, next, here + 1, next + 1);
        tint.set(color);
        for (let corner = 0; corner < 6; corner++) colors.push(tint.r, tint.g, tint.b);
      }
    const points = rows.flat();
    const whole = new THREE.BufferGeometry();
    whole.setAttribute("position", new THREE.Float32BufferAttribute(points.flat(), 3));
    whole.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute(
        points.flatMap(([x, , z]) => [x / size, z / size]),
        2,
      ),
    );
    whole.setIndex(index);
    whole.computeVertexNormals();
    const geometry = whole.toNonIndexed();
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }

  /** Find a height along a list of [metres, height] pairs that rise in metres, level past its ends. */
  function heightOn(line, at) {
    const next = clamp(
      line.findIndex(([metres]) => metres >= at),
      at > line[0][0] ? 1 : 0,
      line.length - 1,
    );
    if (at >= line[line.length - 1][0]) return line[line.length - 1][1];
    if (!next) return line[0][1];
    const [[from, low], [to, high]] = [line[next - 1], line[next]];
    return lerp(low, high, (at - from) / (to - from));
  }

  /** Vary smoothly but without a pattern from place to place, from 0 to 1. The finest changes are about a metre over the scale long. */
  function patchiness(x, z, scale = 1) {
    const [u, v] = [x * scale, z * scale];
    const waves =
      Math.sin(u * 1.3 + v * 0.7) +
      Math.sin(u * -0.8 + v * 1.9 + 1.7) +
      Math.sin(u * 2.9 + v * 2.3 + 0.6) * 0.6 +
      Math.sin(u * 4.7 - v * 3.9 + 2.2) * 0.4;
    return clamp(0.5 + waves / 5, 0, 1);
  }

  /** Wrap a surface with its own colours in a mesh that takes shadows. */
  function createMesh(geometry, settings = {}) {
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, ...settings }),
    );
    mesh.receiveShadow = true;
    return mesh;
  }

  return { setOut, pointAt, layOver, heightOn, patchiness, createMesh };
})();
