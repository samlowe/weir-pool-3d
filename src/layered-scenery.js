/*
 * Scenery that stands still, gathered into as few meshes as possible. Every mesh in view is drawn two or three times a frame, for the
 * picture, its reflection and its shadow, so a reach built of many would be slow. One material does for them all: the textures become
 * layers of one, and what else tells their materials apart is kept with each corner.
 */
WeirPool.layeredScenery = (() => {
  /**
   * What each corner is given, and how many numbers of it are collected. Besides the usual, finish is its roughness, metalness, brightness of
   * the sky's light and whether it takes shadows; and layer is the layer of the texture that it shows, and whether from in front only.
   */
  const ATTRIBUTE_SIZES = { position: 3, normal: 3, uv: 2, color: 3, finish: 4, layer: 2 };
  /** The most layers that the last byte of a tint has room for, beside a bit for whether the corner is seen from in front only. */
  const MOST_LAYERS = 128;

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
  function createLayers(images, size) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingEnabled = false;
    const data = new Uint8Array(size * size * 4 * (images.length + 1)).fill(
      255,
      0,
      size * size * 4,
    );
    images.forEach((image, i) => {
      context.clearRect(0, 0, size, size);
      for (let y = 0; y < size; y += image.height)
        for (let x = 0; x < size; x += image.width) context.drawImage(image, x, y);
      const { data: pixels } = context.getImageData(0, 0, size, size);
      for (let row = 0; row < size; row++)
        data.set(
          pixels.subarray(row * size * 4, (row + 1) * size * 4),
          size * size * 4 * (i + 1) + (size - 1 - row) * size * 4,
        );
    });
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

  /** List a mesh's geometry where it stands, as separate triangles: once, or for an instanced mesh once for each instance. */
  function placedGeometries(mesh) {
    mesh.updateWorldMatrix(true, false);
    const { geometry } = mesh;
    const triangles = geometry.index ? geometry.toNonIndexed() : geometry;
    if (!mesh.isInstancedMesh) return [triangles.clone().applyMatrix4(mesh.matrixWorld)];
    return Array.from({ length: mesh.count }, (_, i) => {
      const matrix = new THREE.Matrix4();
      mesh.getMatrixAt(i, matrix);
      return triangles.clone().applyMatrix4(matrix.premultiply(mesh.matrixWorld));
    });
  }

  /** Describe what is the same all over a mesh: its finish, and which layer it shows how large. */
  function describeSurface({ material, receiveShadow }, images, size) {
    const { map } = material;
    map?.updateMatrix();
    return {
      finish: [
        material.roughness,
        material.metalness,
        material.envMapIntensity,
        receiveShadow ? 1 : 0,
      ],
      layer: [map ? images.indexOf(map.image) + 1 : 0, material.side === THREE.DoubleSide ? 0 : 1],
      color: material.color,
      hasColors: material.vertexColors,
      uvAt: (uv, i) => {
        if (!map || !uv) return [0, 0];
        const { x, y } = new THREE.Vector2(uv.getX(i), uv.getY(i)).applyMatrix3(map.matrix);
        return [(x * map.image.width) / size, (y * map.image.height) / size];
      },
    };
  }

  /** Append a triangle's three corners to raw geometry arrays. */
  function pushTriangle(target, { position, normal, uv, color }, first, surface) {
    for (let i = first; i < first + 3; i++) {
      target.position.push(position.getX(i), position.getY(i), position.getZ(i));
      target.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      target.uv.push(...surface.uvAt(uv, i));
      const { r, g, b } = surface.color;
      const tint =
        surface.hasColors && color ? [color.getX(i), color.getY(i), color.getZ(i)] : [1, 1, 1];
      target.color.push(r * tint[0], g * tint[1], b * tint[2]);
      target.finish.push(...surface.finish);
      target.layer.push(...surface.layer);
    }
  }

  /** Pack normals into bytes, with an unused fourth for each, as graphics cards are quickest with groups of four. */
  function packNormals(normals) {
    const packed = new Int8Array((normals.length / 3) * 4);
    for (let from = 0, to = 0; from < normals.length; from += 3, to += 4)
      for (let k = 0; k < 3; k++) packed[to + k] = Math.round(normals[from + k] * 127);
    return new THREE.BufferAttribute(packed, 4, true);
  }

  /** Pack colours and layers into four bytes a corner. Square roots of the colours are kept, as dark ones would show steps otherwise. */
  function packTints(colors, layers) {
    const packed = new Uint8ClampedArray((colors.length / 3) * 4);
    for (let corner = 0; corner < packed.length / 4; corner++) {
      for (let k = 0; k < 3; k++)
        packed[corner * 4 + k] = Math.round(Math.sqrt(colors[corner * 3 + k]) * 255);
      packed[corner * 4 + 3] = layers[corner * 2] * 2 + layers[corner * 2 + 1];
    }
    return new THREE.BufferAttribute(new Uint8Array(packed.buffer), 4, true);
  }

  /** Pack finishes into four bytes a corner. */
  const packFinishes = (finishes) =>
    new THREE.BufferAttribute(
      Uint8Array.from(finishes, (value) => Math.round(value * 255)),
      4,
      true,
    );

  /** Turn raw arrays into a buffer geometry, with whatever needs little precision in bytes. */
  function toGeometry({ position, normal, uv, color, finish, layer }) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", packNormals(normal));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute("tint", packTints(color, layer));
    geometry.setAttribute("finish", packFinishes(finish));
    return geometry;
  }

  /**
   * Gather meshes that stand still into a few. Any that is see-through, has a texture larger than a layer, or has
   * staysApart set in its userData, as many copies of one model may, is kept as it is.
   * @param {THREE.Object3D[]} objects Meshes with standard materials, instanced or not, or groups of them.
   * @param {object} [options] How to gather them.
   * @param {string} [options.name] Name for the meshes.
   * @param {number} [options.size] Width of a layer in pixels, which the width and height of every texture must divide.
   * @param {(x: number, z: number) => number} [options.pieceAt] Number of the piece that a point belongs to, so that a piece out of
   *   sight can be left out. Only what casts shadows is divided.
   * @param {object} [options.settings] Settings of the material that are the same for all, such as alphaTest.
   * @returns {THREE.Mesh[]} The meshes, those that cast shadows apart from those that do not.
   */
  function gather(objects, { name = "", size = 512, pieceAt = () => 0, settings = {} } = {}) {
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
      for (const { attributes } of placedGeometries(mesh))
        for (let i = 0; i < attributes.position.count; i += 3) {
          const middle = (axis) =>
            (axis.call(attributes.position, i) +
              axis.call(attributes.position, i + 1) +
              axis.call(attributes.position, i + 2)) /
            3;
          const { getX, getZ } = attributes.position;
          const key = mesh.castShadow ? pieceAt(middle(getX), middle(getZ)) : "unshadowed";
          if (!pieces.has(key))
            pieces.set(
              key,
              Object.fromEntries(Object.keys(ATTRIBUTE_SIZES).map((each) => [each, []])),
            );
          pushTriangle(pieces.get(key), attributes, i, surface);
        }
    }
    const isTwoSided = taken.some(({ material }) => material.side === THREE.DoubleSide);
    const material = createMaterial(createLayers(images, size), {
      side: isTwoSided ? THREE.DoubleSide : THREE.FrontSide,
      ...settings,
    });
    const gathered = [...pieces].map(([key, arrays]) => {
      const mesh = new THREE.Mesh(toGeometry(arrays), material);
      mesh.name = `${name}-${key}`;
      mesh.castShadow = key !== "unshadowed";
      mesh.receiveShadow = true;
      return mesh;
    });
    return [...gathered, ...meshes.filter((mesh) => !isTaken(mesh))];
  }

  /**
   * Gather painted ground tiles into one mesh and release their temporary canvases.
   * Plain land meshes are kept as they are, since they must give way to painted tiles where they overlap.
   * @param {THREE.Mesh[]} meshes Ground meshes returned by ground.createGround.
   * @param {string} name Name prefix for the gathered ground mesh.
   * @returns {THREE.Mesh[]} The gathered painted mesh followed by any plain land meshes.
   */
  function gatherGround(meshes, name) {
    const isPainted = ({ material }) => material.map;
    const painted = meshes.filter(isPainted);
    if (!painted.length) return meshes;
    const [{ material }] = painted;
    const gathered = gather(painted, {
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

  return { gather, gatherGround };
})();
