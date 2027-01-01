/*
 * Classic Web Worker that builds lower-reach procedural scenery off the main thread using OffscreenCanvas and transfers
 * packed BufferGeometry / DataArrayTexture ArrayBuffers back to the main thread with zero-copy postMessage.
 */
self.window = self;
self.IS_REACH_WORKER = true;

const WORKER_CORE_SCRIPTS = [
  "../vendor/three.min.js",
  "map-data.js",
  "util.js",
  "effects.js",
  "surface-effects.js",
  "tiles.js",
  "map-data/radnor.js",
  "map-data/eel-pie.js",
  "map-data/ham-house.js",
  "map-data/petersham.js",
  "map-data/richmond.js",
  "map-data/richmond-town.js",
  "map-data/richmond-riverside.js",
  "boat-shapes.js",
  "boat-fittings.js",
  "cruiser-models.js",
  "narrowboats.js",
  "barges.js",
  "working-boats.js",
  "passenger-boats.js",
  "houseboats.js",
  "sailing-dinghies.js",
  "moorings.js",
  "radnor-moorings.js",
  "eel-pie-moorings.js",
  "eel-pie-riverside-moorings.js",
  "ham-house-moorings.js",
  "petersham-moorings.js",
  "richmond-crossings.js",
  "racing-kayaks.js",
  "peggy-jean.js",
  "richmond-moorings.js",
  "richmond-back-channel.js",
  "reaches.js",
  "reach-manifest.js",
  "tiled-field.js",
  "clearance-field.js",
];

const WORKER_SCENERY_SCRIPTS = [
  "people.js",
  "jointed-figures.js",
  "occlusion.js",
  "ordinary-buildings.js",
  "cruisers.js",
  "building-kit.js",
  "pontoons.js",
  "lock-gates.js",
  "strawberry-vale.js",
  "grass.js",
  "ground.js",
  "banks.js",
  "stone-wall.js",
  "planting.js",
  "layered-scenery.js",
  "plant-batches.js",
  "reach-scenery.js",
];

importScripts(...WORKER_CORE_SCRIPTS);

const loadedScripts = new Set();
let workerShared = null;
let clearanceField = null;
let asLastField = null;

/**
 * Load whichever of some scripts the Worker does not yet have with a single importScripts call, so that they download in
 * parallel and execute in order. None is marked as loaded unless the whole call succeeds, so a later build can retry.
 * @param {string[]} urls Script paths relative to the repo root, e.g. "src/radnor.js"; repeats are ignored.
 * @throws {DOMException} If a script cannot be fetched, besides whatever a script throws as it runs.
 */
function importBatch(urls) {
  const missing = [...new Set(urls)].filter((url) => !loadedScripts.has(url));
  importScripts(...missing.map((url) => (url.startsWith("src/") ? url.slice(4) : `../${url}`)));
  for (const url of missing) loadedScripts.add(url);
}

/** Reconstruct a BufferGeometry from a packed descriptor sent during init. */
function unpackGeometry({ attributes, index }) {
  const geometry = new THREE.BufferGeometry();
  for (const [name, { array, itemSize, normalized }] of Object.entries(attributes)) {
    geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize, normalized));
  }
  if (index) geometry.setIndex(new THREE.BufferAttribute(index.array, 1));
  return geometry;
}

/** Pack a BufferGeometry and append its underlying ArrayBuffers to transferables. */
function packGeometry(geometry, transferables) {
  const attributes = {};
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    attributes[name] = {
      array: attr.array,
      itemSize: attr.itemSize,
      normalized: Boolean(attr.normalized),
    };
    transferables.push(attr.array.buffer);
  }
  let index = null;
  if (geometry.index) {
    index = { array: geometry.index.array };
    transferables.push(geometry.index.array.buffer);
  }
  return { attributes, index };
}

/** Read RGBA pixels from a CanvasTexture/OffscreenCanvas for static staysApart transfer. */
function readTexturePixels(texture, transferables) {
  const image = texture.image;
  if (!image) return null;
  const { width, height } = image;
  const canvas = WeirPool.util.createCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const data = new Uint8Array(context.getImageData(0, 0, width, height).data.buffer);
  WeirPool.util.releaseCanvas(canvas);
  transferables.push(data.buffer);
  return {
    data,
    width,
    height,
    repeat: texture.wrapS === THREE.RepeatWrapping,
    colorSpace: texture.colorSpace === THREE.SRGBColorSpace ? "srgb" : "linear",
  };
}

/** Serialize a built reach THREE.Group into a zero-copy transferable payload. */
function serializeReachGroup(group, bounds) {
  const transferables = [];
  const layerTextureMap = new Map();
  const layerTextures = [];
  let plantModelTexture = null;
  const items = [];

  /** Register a DataArrayTexture once per reach and return its numeric id (or null for DUMMY_LAYER). */
  function registerLayerTexture(texture) {
    if (!texture || texture === WeirPool.layeredScenery.DUMMY_LAYER) return null;
    if (layerTextureMap.has(texture)) return layerTextureMap.get(texture);
    const id = layerTextures.length;
    const { data, width, depth } = texture.image;
    layerTextureMap.set(texture, id);
    layerTextures.push({ id, data, size: width, depth, wrapping: texture.wrapS });
    transferables.push(data.buffer);
    return id;
  }

  group.updateMatrixWorld(true);
  for (const child of group.children) {
    if (!child.isMesh) continue;
    const sphere = child.boundingSphere
      ? { center: child.boundingSphere.center.toArray(), radius: child.boundingSphere.radius }
      : null;

    if (child.material?.userData?.layered) {
      const { isBucketed, smallCount, layers, layersSmall } = child.material.userData.layered;
      items.push({
        kind: "layered",
        name: child.name,
        geometry: packGeometry(child.geometry, transferables),
        boundingSphere: sphere,
        side: child.material.side,
        shadowSide: child.material.shadowSide,
        alphaTest: child.material.alphaTest,
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
        isBucketed,
        smallCount,
        layersId: registerLayerTexture(layers),
        layersSmallId: registerLayerTexture(layersSmall),
      });
    } else if (child.userData?.plantLod && child.userData?.plantBatch) {
      const { shadowedCount, modelTexture } = child.userData.plantBatch;
      if (!plantModelTexture && modelTexture) {
        const { data, width, height } = modelTexture.image;
        plantModelTexture = { data, width, height };
        transferables.push(data.buffer);
      }
      const lods = child.userData.plantLod.geometries.map((g) => {
        const plantModel = g.attributes.plantModel.array;
        transferables.push(plantModel.buffer);
        return { maxCorners: g.attributes.position.count, plantModel };
      });
      const instanceMatrix = child.instanceMatrix.array;
      transferables.push(instanceMatrix.buffer);
      let instanceColor = null;
      if (child.instanceColor) {
        instanceColor = child.instanceColor.array;
        transferables.push(instanceColor.buffer);
      }
      items.push({
        kind: "plantBatch",
        count: child.count,
        shadowedCount,
        instanceMatrix,
        instanceColor,
        boundingSphere: sphere,
        lods,
      });
    } else if (child.userData?.grassTufts) {
      const tufts = WeirPool.grass.describeTuftMesh(child);
      transferables.push(tufts.places.buffer, tufts.looks.buffer);
      items.push({ kind: "grassTufts", ...tufts });
    } else {
      const mat = child.material;
      const matDesc = {
        color: mat.color ? mat.color.getHex() : 0xffffff,
        roughness: mat.roughness ?? 0.85,
        metalness: mat.metalness ?? 0,
        envMapIntensity: mat.envMapIntensity ?? 1,
        vertexColors: Boolean(mat.vertexColors),
        side: mat.side ?? THREE.FrontSide,
        alphaTest: mat.alphaTest ?? 0,
        transparent: Boolean(mat.transparent),
        opacity: mat.opacity ?? 1,
        depthWrite: mat.depthWrite,
        polygonOffset: Boolean(mat.polygonOffset),
        polygonOffsetFactor: mat.polygonOffsetFactor ?? 0,
        polygonOffsetUnits: mat.polygonOffsetUnits ?? 0,
        surfaceCode: WeirPool.surfaceEffects.codeOf(mat),
        map: mat.map ? readTexturePixels(mat.map, transferables) : null,
      };
      let instanceMatrix = null;
      let instanceColor = null;
      if (child.isInstancedMesh) {
        instanceMatrix = child.instanceMatrix.array;
        transferables.push(instanceMatrix.buffer);
        if (child.instanceColor) {
          instanceColor = child.instanceColor.array;
          transferables.push(instanceColor.buffer);
        }
      }
      items.push({
        kind: "mesh",
        name: child.name,
        isInstanced: Boolean(child.isInstancedMesh),
        count: child.isInstancedMesh ? child.count : 0,
        instanceMatrix,
        instanceColor,
        matrix: child.matrix.toArray(),
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
        boundingSphere: sphere,
        geometry: packGeometry(child.geometry, transferables),
        material: matDesc,
      });
    }
  }

  return {
    payload: { bounds, layerTextures, plantModelTexture, items },
    transferables: [...new Set(transferables)],
  };
}

/** Initialize the lightweight WeirPool.world shim and shared scenery libraries inside the Worker. */
function handleInit({ worldSnapshot, speciesBuffers, bankPictures, effects }) {
  WeirPool.effects.allowOnly(effects);
  clearanceField = WeirPool.createTiledField(1);
  asLastField = WeirPool.createTiledField(1);
  const clearanceElsewhere = WeirPool.clearanceField.readUntiled(worldSnapshot.untiledWater);
  /** Metres of open tidal water around a point, as on the page. */
  const clearance = (x, z) => clearanceField.read(x, z) ?? clearanceElsewhere(x, z);
  WeirPool.TRACKSIDE_SPOTS = worldSnapshot.TRACKSIDE_SPOTS;
  WeirPool.world = {
    LEVELS: worldSnapshot.LEVELS,
    BANK_PROFILES: worldSnapshot.BANK_PROFILES,
    DOWNSTREAM_SEAM: worldSnapshot.DOWNSTREAM_SEAM,
    tidalWater: worldSnapshot.tidalWater,
    downstreamWater: worldSnapshot.downstreamWater,
    upperWater: worldSnapshot.upperWater,
    locks: worldSnapshot.locks,
    clearance,
    clearanceAsLast: () => (x, z) => asLastField.read(x, z) ?? clearance(x, z),
  };
  importBatch([
    ...WORKER_SCENERY_SCRIPTS.map((script) => `src/${script}`),
    ...(WeirPool.SHARED_SCENERY_SCRIPTS ?? []),
  ]);

  const species = {};
  for (const [name, spec] of Object.entries(speciesBuffers)) {
    const model = unpackGeometry(spec.model);
    model.userData.lods = spec.lods.map(unpackGeometry);
    species[name] = { ...spec, model };
  }
  const bankMaterials = WeirPool.banks.createMaterials(
    WeirPool.banks.restoreTextures(bankPictures),
  );
  const foliage = new THREE.MeshStandardMaterial({
    vertexColors: true,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });
  workerShared = { bankMaterials, species, foliage };
  self.postMessage({ type: "ready" });
}

/** Build one lower reach inside the Worker and transfer its buffers back to the main thread. */
function handleBuild({ id, requestId, clearancePart, asLastPart }) {
  try {
    const reach = WeirPool.reaches.find(id);
    if (!reach) throw new Error(`Unknown reach ${id}`);
    if (clearancePart) {
      clearanceField.addTiles(
        id,
        { ...clearancePart.meta, area: reach.bounds },
        clearancePart.tiles,
      );
    }
    if (asLastPart) {
      asLastField.addTiles(id, asLastPart.meta, asLastPart.tiles);
    } else {
      asLastField.remove(id);
    }
    const manifest = WeirPool.REACH_MANIFEST[id];
    importBatch([...(manifest?.deps ?? []), ...(manifest?.scripts ?? [])]);
    const group = WeirPool.util.finishSteps(WeirPool.createReachScenery(reach).build(workerShared));
    const { payload, transferables } = serializeReachGroup(group, reach.bounds);
    self.postMessage({ type: "built", id, requestId, payload }, transferables);
  } catch (error) {
    self.postMessage({ type: "error", id, requestId, message: error?.message ?? String(error) });
  } finally {
    clearanceField.remove(id);
    asLastField.remove(id);
  }
}

self.onmessage = ({ data }) => {
  if (data.type === "init") handleInit(data);
  else if (data.type === "build") handleBuild(data);
};
