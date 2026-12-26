/*
 * Scenery that stands still, gathered into as few meshes as possible. Every mesh in view is drawn two or three times a frame, for the
 * picture, its reflection and its shadow, so a reach built of many would be slow. One material does for them all: the textures become
 * layers of one, and what else tells their materials apart is kept with each corner.
 */
WeirPool.layeredScenery = (() => {
  const { finishSteps } = WeirPool.util;
  /**
   * Where everything about a corner is kept, in words of four bytes from its start. Besides the usual, tint is square roots of its
   * colour, as dark ones would show steps otherwise, then its layer of the texture and whether it is seen from in front only; and
   * finish is its roughness, metalness, brightness of the sky's light and whether it takes shadows. All but position and uv are
   * bytes. A normal has an unused fourth, as graphics cards are quickest with groups of four.
   */
  const POSITION = 0;
  const NORMAL = 3;
  const UV = 4;
  const TINT = 6;
  const FINISH = 7;
  const CORNER_WORDS = 8;
  /** Corners to make room for at first in each piece of scenery. */
  const FIRST_ROOM = 4096;
  /** The most layers that the last byte of a tint has room for, beside a bit for whether the corner is seen from in front only. */
  const MOST_LAYERS = 128;
  /** The most corners that an index of two bytes can tell apart, as its last value is reserved. */
  const MOST_SHORT_INDEXED = 65535;

  /** Replace some text in a shader, which must be there. */
  function swap(source, from, to) {
    if (!source.includes(from)) throw new Error(`No ${from} in the shader`);
    return source.replaceAll(from, to);
  }

  /** Change a standard material's shaders so that each corner says which layer of the texture it shows, and has its own finish. */
  function readLayers(shader) {
    const chunk = (name) => `#include <${name}>`;
    const vertexShader = swap(
      shader.vertexShader,
      chunk("color_vertex"),
      "vColor = tint.rgb * tint.rgb;",
    );
    shader.vertexShader = swap(
      `attribute vec4 finish;
      attribute vec4 tint; // square roots of the colour, and the layer
      varying vec4 vFinish;
      varying vec4 vLayer;
      ${vertexShader}`,
      chunk("begin_vertex"),
      `${chunk("begin_vertex")}
      vFinish = finish;
      float layerCode = floor(tint.w * 255.0 + 0.5);
      vLayer = vec4(uv, floor(layerCode / 2.0), mod(layerCode, 2.0));`,
    );
    const changes = {
      map_fragment: `if (vLayer.w > 0.5 && !gl_FrontFacing) discard;
        diffuseColor *= texture(layers, vec3(vLayer.xy, floor(vLayer.z + 0.5)));`,
      roughnessmap_fragment: "float roughnessFactor = vFinish.x;",
      metalnessmap_fragment: "float metalnessFactor = vFinish.y;",
      envmap_physical_pars_fragment: swap(
        THREE.ShaderChunk.envmap_physical_pars_fragment,
        "envMapIntensity",
        "vFinish.z",
      ),
      lights_fragment_begin: swap(
        THREE.ShaderChunk.lights_fragment_begin,
        "receiveShadow",
        "vFinish.w > 0.5",
      ),
    };
    shader.fragmentShader = `uniform highp sampler2DArray layers;
      varying vec4 vFinish;
      varying vec4 vLayer;
      ${shader.fragmentShader}`;
    for (const [name, code] of Object.entries(changes))
      shader.fragmentShader = swap(shader.fragmentShader, chunk(name), code);
  }

  /** Put canvases into one texture of square layers, repeating smaller ones across theirs, after a white layer for whatever has none. */
  function* createLayers(images, size) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    const data = new Uint8Array(size * size * 4 * (images.length + 1)).fill(
      255,
      0,
      size * size * 4,
    );
    for (const [i, image] of images.entries()) {
      context.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y += image.height)
        for (let x = 0; x < size; x += image.width) context.drawImage(image, x, y);
      const { data: pixels } = context.getImageData(0, 0, size, size);
      for (let row = 0; row < size; row++)
        data.set(
          pixels.subarray(row * size * 4, (row + 1) * size * 4),
          size * size * 4 * (i + 1) + (size - 1 - row) * size * 4,
        );
      yield;
    }
    canvas.width = canvas.height = 0;
    const texture = new THREE.DataArrayTexture(data, size, size, images.length + 1);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return WeirPool.util.releaseAfterUpload(texture);
  }

  /** Create the material for everything that shares a texture of layers. */
  function createMaterial(layers, settings) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, ...settings });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.layers = { value: layers };
      readLayers(shader);
    };
    return material;
  }

  /** List a mesh's geometry where it stands: once, or for an instanced mesh once for each instance. */
  function placedGeometries(mesh) {
    mesh.updateWorldMatrix(true, false);
    const { geometry } = mesh;
    if (!mesh.isInstancedMesh) return [geometry.clone().applyMatrix4(mesh.matrixWorld)];
    return Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(i, matrix);
      return geometry.clone().applyMatrix4(matrix.premultiply(mesh.matrixWorld));
    });
  }

  /** Describe what is the same all over a mesh: its finish, and which layer it shows how large. */
  function describeSurface({ material, receiveShadow }, images, size) {
    const { map } = material;
    map?.updateMatrix();
    const point = new THREE.Vector2();
    return {
      finish: [
        material.roughness,
        material.metalness,
        material.envMapIntensity,
        receiveShadow ? 1 : 0,
      ].map((value) => Math.round(value * 255)),
      layerCode:
        (map ? images.indexOf(map.image) + 1 : 0) * 2 +
        (material.side === THREE.DoubleSide ? 0 : 1),
      color: material.color,
      hasColors: material.vertexColors,
      uvAt: (uv, vertex) => {
        if (!map || !uv) return point.set(0, 0);
        point.set(uv.getX(vertex), uv.getY(vertex)).applyMatrix3(map.matrix);
        return point.set((point.x * map.image.width) / size, (point.y * map.image.height) / size);
      },
    };
  }

  /** Give corners a buffer to be kept in, seen as each kind of number. */
  function keepIn(corners, buffer) {
    corners.words = new Int32Array(buffer);
    corners.floats = new Float32Array(buffer);
    corners.signedBytes = new Int8Array(buffer);
    corners.bytes = new Uint8Array(buffer);
    return corners;
  }

  /** Start a collection of corners, which grows as they are added. */
  const createCorners = () =>
    keepIn({ count: 0 }, new ArrayBuffer(FIRST_ROOM * CORNER_WORDS * Int32Array.BYTES_PER_ELEMENT));

  /** Double the room for corners. */
  function makeRoom(corners) {
    const { words } = corners;
    keepIn(corners, new ArrayBuffer(words.byteLength * 2));
    corners.words.set(words);
  }

  /** Turn a share of a colour's full strength into the byte that is kept for it. */
  const packColor = (value) => Math.min(Math.round(Math.sqrt(value) * 255), 255);

  /** Add a vertex of a geometry to a collection of corners. */
  function addCorner(corners, { position, normal, uv, color }, vertex, surface) {
    const start = corners.count++ * CORNER_WORDS;
    if (start === corners.words.length) makeRoom(corners);
    const { floats, signedBytes, bytes } = corners;
    floats[start + POSITION] = position.getX(vertex);
    floats[start + POSITION + 1] = position.getY(vertex);
    floats[start + POSITION + 2] = position.getZ(vertex);
    const { x, y } = surface.uvAt(uv, vertex);
    floats[start + UV] = x;
    floats[start + UV + 1] = y;
    const normalAt = (start + NORMAL) * 4;
    signedBytes[normalAt] = Math.round(normal.getX(vertex) * 127);
    signedBytes[normalAt + 1] = Math.round(normal.getY(vertex) * 127);
    signedBytes[normalAt + 2] = Math.round(normal.getZ(vertex) * 127);
    const { r, g, b } = surface.color;
    const isColored = surface.hasColors && color;
    const tintAt = (start + TINT) * 4;
    bytes[tintAt] = packColor(isColored ? r * color.getX(vertex) : r);
    bytes[tintAt + 1] = packColor(isColored ? g * color.getY(vertex) : g);
    bytes[tintAt + 2] = packColor(isColored ? b * color.getZ(vertex) : b);
    bytes[tintAt + 3] = surface.layerCode;
    bytes.set(surface.finish, (start + FINISH) * 4);
  }

  /**
   * Find which corners are exact copies of earlier ones.
   * @param {{words: Int32Array, count: number}} corners The corners.
   * @returns {{firsts: Uint32Array, index: Uint32Array}} The corners that are not copies, and which of those each corner is.
   */
  function findCopies({ words, count }) {
    const slotMask = 2 ** Math.ceil(Math.log2(count * 2 + 1)) - 1;
    const slots = new Int32Array(slotMask + 1).fill(-1);
    const firsts = new Uint32Array(count);
    const index = new Uint32Array(count);
    let found = 0;

    /** Find where a corner belongs in the table: where its first copy is, or an empty slot. */
    function findSlot(corner) {
      const start = corner * CORNER_WORDS;
      let hash = 0;
      for (let k = 0; k < CORNER_WORDS; k++) {
        hash = Math.imul(hash ^ words[start + k], 0x9e3779b1);
        hash ^= hash >>> 15;
      }
      for (let slot = hash & slotMask; ; slot = (slot + 1) & slotMask) {
        if (slots[slot] < 0) return slot;
        const other = firsts[slots[slot]] * CORNER_WORDS;
        let k = 0;
        while (k < CORNER_WORDS && words[other + k] === words[start + k]) k++;
        if (k === CORNER_WORDS) return slot;
      }
    }

    for (let corner = 0; corner < count; corner++) {
      const slot = findSlot(corner);
      if (slots[slot] < 0) {
        firsts[found] = corner;
        slots[slot] = found++;
      }
      index[corner] = slots[slot];
    }
    return { firsts: firsts.slice(0, found), index };
  }

  /** Turn corners into a geometry that keeps each different one once, with an index to say where it is used. */
  function toGeometry(corners) {
    const { firsts, index } = findCopies(corners);
    const geometry = new THREE.BufferGeometry();
    const setAttribute = (name, values, start, itemSize) => {
      const stride = (CORNER_WORDS * Int32Array.BYTES_PER_ELEMENT) / values.BYTES_PER_ELEMENT;
      const offset = (start * stride) / CORNER_WORDS;
      const kept = new values.constructor(firsts.length * itemSize);
      for (let corner = 0, to = 0; corner < firsts.length; corner++) {
        const from = firsts[corner] * stride + offset;
        for (let k = 0; k < itemSize; k++) kept[to++] = values[from + k];
      }
      const isNormalized = values !== corners.floats;
      geometry.setAttribute(name, new THREE.BufferAttribute(kept, itemSize, isNormalized));
    };
    setAttribute("position", corners.floats, POSITION, 3);
    setAttribute("normal", corners.signedBytes, NORMAL, 4);
    setAttribute("uv", corners.floats, UV, 2);
    setAttribute("tint", corners.bytes, TINT, 4);
    setAttribute("finish", corners.bytes, FINISH, 4);
    const IndexArray = firsts.length <= MOST_SHORT_INDEXED ? Uint16Array : Uint32Array;
    geometry.setIndex(new THREE.BufferAttribute(IndexArray.from(index), 1));
    return geometry;
  }

  /**
   * Gather meshes that stand still into a few, a step at a time. Any that is see-through, has a texture larger than a layer, or has
   * staysApart set in its userData, as many copies of one model may, is kept as it is.
   * @param {THREE.Object3D[]} objects Meshes with standard materials, instanced or not, or groups of them.
   * @param {object} [options] How to gather them.
   * @param {string} [options.name] Name for the meshes.
   * @param {number} [options.size] Width of a layer in pixels, which the width and height of every texture must divide.
   * @param {(x: number, z: number) => number} [options.pieceAt] Number of the piece that a point belongs to, so that a piece out of
   *   sight can be left out. Only what casts shadows is divided.
   * @param {object} [options.settings] Settings of the material that are the same for all, such as alphaTest.
   * @yields {undefined} After each piece of work.
   * @returns {THREE.Mesh[]} The meshes, those that cast shadows apart from those that do not.
   */
  function* gatherInSteps(
    objects,
    { name = "", size = 512, pieceAt = () => 0, settings = {} } = {},
  ) {
    const meshes = [];
    for (const object of objects)
      object.traverse((mesh) => {
        if (mesh.isMesh && mesh.geometry.attributes.position.count) meshes.push(mesh);
      });
    const isTaken = ({ material: { map, transparent }, userData }) =>
      !userData.staysApart &&
      !transparent &&
      !(map && Math.max(map.image.width, map.image.height) > size);
    const taken = meshes.filter(isTaken);
    const images = [...new Set(taken.map(({ material }) => material.map?.image).filter(Boolean))];
    if (images.length >= MOST_LAYERS) throw new Error(`Too many textures in ${name}`);
    const pieces = new Map();
    for (const mesh of taken) {
      const surface = describeSurface(mesh, images, size);
      for (const { attributes, index } of placedGeometries(mesh)) {
        const { position } = attributes;
        const vertexAt = (i) => (index ? index.getX(i) : i);
        const { count } = index ?? position;
        for (let i = 0; i < count; i += 3) {
          const vertices = [vertexAt(i), vertexAt(i + 1), vertexAt(i + 2)];
          const middle = (axis) =>
            vertices.reduce((sum, vertex) => sum + axis.call(position, vertex), 0) / 3;
          const key = mesh.castShadow
            ? pieceAt(middle(position.getX), middle(position.getZ))
            : "unshadowed";
          if (!pieces.has(key)) pieces.set(key, createCorners());
          for (const vertex of vertices) addCorner(pieces.get(key), attributes, vertex, surface);
        }
      }
      yield;
    }
    const isTwoSided = taken.some(({ material }) => material.side === THREE.DoubleSide);
    const layers = yield* createLayers(images, size);
    const material = createMaterial(layers, {
      side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
      ...settings,
    });
    const gathered = [];
    for (const [key, corners] of pieces) {
      const mesh = new THREE.Mesh(toGeometry(corners), material);
      mesh.name = `${name}-${key}`;
      mesh.castShadow = key !== "unshadowed";
      mesh.receiveShadow = true;
      gathered.push(mesh);
      yield;
    }
    return [...gathered, ...meshes.filter((mesh) => !isTaken(mesh))];
  }

  /** Gather meshes at once, given and returning the same as gatherInSteps. */
  const gather = (objects, options) => finishSteps(gatherInSteps(objects, options));

  /**
   * Gather painted ground tiles into one mesh, a step at a time, and release their temporary canvases.
   * Plain land meshes are kept as they are, since they must give way to painted tiles where they overlap.
   * @param {THREE.Mesh[]} meshes Ground meshes returned by ground.createGround.
   * @param {string} name Name prefix for the gathered ground mesh.
   * @yields {undefined} After each piece of work.
   * @returns {THREE.Mesh[]} The gathered painted mesh followed by any plain land meshes.
   */
  function* gatherGroundInSteps(meshes, name) {
    const isPainted = ({ material }) => material.map;
    const painted = meshes.filter(isPainted);
    if (!painted.length) return meshes;
    const [{ material }] = painted;
    const gathered = yield* gatherInSteps(painted, {
      name,
      size: material.map.image.width,
      settings: { alphaTest: material.alphaTest },
    });
    for (const tile of painted) {
      const { image } = tile.material.map;
      if (image instanceof HTMLCanvasElement) image.width = image.height = 0;
    }
    return [...gathered, ...meshes.filter((mesh) => !isPainted(mesh))];
  }

  /** Gather painted ground at once, given and returning the same as gatherGroundInSteps. */
  const gatherGround = (meshes, name) => finishSteps(gatherGroundInSteps(meshes, name));

  return { gather, gatherInSteps, gatherGround, gatherGroundInSteps };
})();
