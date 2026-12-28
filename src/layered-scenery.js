/*
 * Scenery that stands still, gathered into as few meshes as possible. Every mesh in view is drawn two or three times a frame, for the
 * picture, its reflection and its shadow, so a reach built of many would be slow. One material does for them all: the textures become
 * layers of one, and what else tells their materials apart is kept with each corner.
 */
WeirPool.layeredScenery = (() => {
  const { finishSteps } = WeirPool.util;
  /**
   * Where everything about a corner is kept, in words of four bytes from its start. Besides the usual, tint is square roots of its
   * colour, as dark ones would show steps otherwise, then its layer of the texture; and finish is its roughness, metalness,
   * brightness of the sky's light and whether it takes shadows. All but position and uv are bytes. A normal has an unused fourth,
   * as graphics cards are quickest with groups of four.
   */
  const POSITION = 0;
  const NORMAL = 3;
  const UV = 4;
  const TINT = 6;
  const FINISH = 7;
  const CORNER_WORDS = 8;
  /** Corners to make room for at first in each piece of scenery. */
  const FIRST_ROOM = 4096;
  /** The most layers that the last byte of a tint has room for. */
  const MOST_LAYERS = 256;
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
      varying vec3 vLayer;
      ${vertexShader}`,
      chunk("begin_vertex"),
      `${chunk("begin_vertex")}
      vFinish = finish;
      vLayer = vec3(uv, floor(tint.w * 255.0 + 0.5));`,
    );
    const changes = {
      map_fragment: "diffuseColor *= texture(layers, vec3(vLayer.xy, floor(vLayer.z + 0.5)));",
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
      varying vec3 vLayer;
      ${shader.fragmentShader}`;
    for (const [name, code] of Object.entries(changes))
      shader.fragmentShader = swap(shader.fragmentShader, chunk(name), code);
  }

  /** Wrap RGBA layer pixels in a mipmapped sRGB DataArrayTexture and release CPU memory after upload. */
  function createLayerTexture(data, size, depth, wrapping) {
    const texture = new THREE.DataArrayTexture(data, size, size, depth);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = wrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return WeirPool.util.releaseAfterUpload(texture);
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
    return createLayerTexture(data, size, images.length + 1, THREE.RepeatWrapping);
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
      layer: map ? images.indexOf(map.image) + 1 : 0,
      isTwoSided: material.side === THREE.DoubleSide,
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
    bytes[tintAt + 3] = surface.layer;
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
          const pieceKey = mesh.castShadow
            ? pieceAt(middle(position.getX), middle(position.getZ))
            : "unshadowed";
          const key = `${pieceKey}:${surface.isTwoSided ? "double" : "front"}`;
          if (!pieces.has(key))
            pieces.set(key, {
              corners: createCorners(),
              castsShadow: mesh.castShadow,
              isTwoSided: surface.isTwoSided,
              label: pieceKey,
            });
          const { corners } = pieces.get(key);
          for (const vertex of vertices) addCorner(corners, attributes, vertex, surface);
        }
      }
      yield;
    }
    const layers = yield* createLayers(images, size);
    const hasFront = [...pieces.values()].some(({ isTwoSided }) => !isTwoSided);
    const hasDouble = [...pieces.values()].some(({ isTwoSided }) => isTwoSided);
    const frontMaterial = hasFront
      ? createMaterial(layers, {
          side: THREE.FrontSide,
          shadowSide: THREE.DoubleSide,
          ...settings,
        })
      : null;
    const doubleMaterial = hasDouble
      ? createMaterial(layers, { side: THREE.DoubleSide, ...settings })
      : null;
    const gathered = [];
    for (const { corners, castsShadow, isTwoSided, label } of pieces.values()) {
      const mesh = new THREE.Mesh(toGeometry(corners), isTwoSided ? doubleMaterial : frontMaterial);
      mesh.name = `${name}-${label}${isTwoSided ? "-double" : ""}`;
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      gathered.push(mesh);
      yield;
    }
    return [...gathered, ...meshes.filter((mesh) => !isTaken(mesh))];
  }

  /** Gather meshes at once, given and returning the same as gatherInSteps. */
  const gather = (objects, options) => finishSteps(gatherInSteps(objects, options));

  /**
   * Build a single batched mesh for painted ground tiles directly from pre-sliced layer pixels, without intermediate tile canvases.
   * @param {Array<{x0: number, x1: number, z0: number, z1: number, y: number, u0: number, u1: number, v0: number, v1: number, layer: number}>} quads
   *   Flat ground tile quads and their UV ranges.
   * @param {Uint8Array} layerData RGBA pixel data for all layers, already flipped vertically for WebGL.
   * @param {number} tileSize Width and height of each square layer in pixels.
   * @param {string} name Mesh name prefix.
   * @returns {THREE.Mesh|null} The batched ground mesh, or null if quads is empty.
   */
  function createGroundMesh(quads, layerData, tileSize, name) {
    if (!quads.length) return null;
    if (quads.length > MOST_LAYERS) throw new Error(`Too many ground tiles in ${name}`);
    const texture = createLayerTexture(
      layerData,
      tileSize,
      quads.length,
      THREE.ClampToEdgeWrapping,
    );

    const vertexCount = quads.length * 4;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Int8Array(vertexCount * 4);
    const uvs = new Float32Array(vertexCount * 2);
    const tints = new Uint8Array(vertexCount * 4);
    const finishes = new Uint8Array(vertexCount * 4);
    const indices = new Uint16Array(quads.length * 6);
    const envIntensity = Math.round(0.4 * 255);

    quads.forEach(({ x0, x1, z0, z1, y, u0, u1, v0, v1, layer }, i) => {
      const base = i * 4;
      const corners = [
        [x0, z0, u0, v0],
        [x1, z0, u1, v0],
        [x0, z1, u0, v1],
        [x1, z1, u1, v1],
      ];
      corners.forEach(([x, z, u, v], c) => {
        const vi = base + c;
        positions.set([x, y, z], vi * 3);
        normals.set([0, 127, 0, 0], vi * 4);
        uvs.set([u, v], vi * 2);
        tints.set([255, 255, 255, layer], vi * 4);
        finishes.set([255, 0, envIntensity, 255], vi * 4);
      });
      indices.set([base, base + 2, base + 1, base + 2, base + 3, base + 1], i * 6);
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 4, true));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute("tint", new THREE.BufferAttribute(tints, 4, true));
    geometry.setAttribute("finish", new THREE.BufferAttribute(finishes, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));

    const material = createMaterial(texture, { side: THREE.FrontSide, alphaTest: 0.5 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${name}-0`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  return { gather, gatherInSteps, createGroundMesh };
})();
