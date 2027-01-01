/*
 * Serializes shared species geometry for src/reach-worker.js and hydrates zero-copy transferable reach payloads back into
 * Three.js objects on the main thread, reusing layeredScenery and plantBatches material factories (zero new shader programs).
 */
WeirPool.reachHydrate = (() => {
  /** Pack a BufferGeometry's attributes and index into plain typed-array descriptors. */
  function packGeometry(geometry, transferables = null) {
    const attributes = {};
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const copy = transferables ? attr.array : attr.array.slice();
      attributes[name] = {
        array: copy,
        itemSize: attr.itemSize,
        normalized: Boolean(attr.normalized),
      };
      if (transferables) transferables.push(copy.buffer);
    }
    let index = null;
    if (geometry.index) {
      const copy = transferables ? geometry.index.array : geometry.index.array.slice();
      index = { array: copy };
      if (transferables) transferables.push(copy.buffer);
    }
    return { attributes, index };
  }

  /** Reconstruct a BufferGeometry from a packed descriptor. */
  function unpackGeometry({ attributes, index }) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, { array, itemSize, normalized }] of Object.entries(attributes)) {
      geometry.setAttribute(name, new THREE.BufferAttribute(array, itemSize, normalized));
    }
    if (index) geometry.setIndex(new THREE.BufferAttribute(index.array, 1));
    return geometry;
  }

  /** Serialize the weir-seeded species map (LOD 0, 1, and 2 geometries) for Worker initialization. */
  function serializeSpecies(species) {
    const out = {};
    for (const [name, spec] of Object.entries(species)) {
      const lods = spec.model.userData?.lods ?? [];
      out[name] = {
        ...spec,
        model: packGeometry(spec.model),
        lods: lods.map((lod) => packGeometry(lod)),
      };
    }
    return out;
  }

  /** Hydrate a Worker-built reach payload into a THREE.Group ready for pendingUploads staging. */
  function hydrateReach(id, payload, shared) {
    const { layeredScenery, plantBatches, surfaceEffects, util } = WeirPool;
    const group = new THREE.Group();
    group.name = `${id}-reach`;
    group.userData.bounds = payload.bounds;

    const layerTextures = new Map();
    for (const tex of payload.layerTextures) {
      const texture = layeredScenery.createLayerTexture(
        tex.data,
        tex.size,
        tex.depth,
        tex.wrapping,
      );
      layerTextures.set(tex.id, texture);
    }

    let plantMaterials = null;
    if (payload.plantModelTexture) {
      const { data, width, height } = payload.plantModelTexture;
      const modelTexture = new THREE.DataTexture(
        data,
        width,
        height,
        THREE.RGBAFormat,
        THREE.FloatType,
      );
      modelTexture.needsUpdate = true;
      util.releaseAfterUpload(modelTexture);
      plantMaterials = plantBatches.createMaterials(shared.foliage, modelTexture);
    }

    for (const item of payload.items) {
      if (item.kind === "layered") {
        const geometry = unpackGeometry(item.geometry);
        const layers =
          item.layersId !== null ? layerTextures.get(item.layersId) : layeredScenery.DUMMY_LAYER;
        const layersSmall =
          item.layersSmallId !== null
            ? layerTextures.get(item.layersSmallId)
            : layeredScenery.DUMMY_LAYER;
        const settings = { side: item.side };
        if (item.shadowSide !== null && item.shadowSide !== undefined)
          settings.shadowSide = item.shadowSide;
        if (item.alphaTest) settings.alphaTest = item.alphaTest;
        const material = layeredScenery.createMaterial(
          { layers, layersSmall, smallCount: item.smallCount, isBucketed: item.isBucketed },
          settings,
        );
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = item.name;
        mesh.castShadow = item.castShadow;
        mesh.receiveShadow = item.receiveShadow;
        if (item.boundingSphere) {
          mesh.boundingSphere = new THREE.Sphere(
            new THREE.Vector3(...item.boundingSphere.center),
            item.boundingSphere.radius,
          );
        }
        group.add(mesh);
      } else if (item.kind === "plantBatch" && plantMaterials) {
        const lodGeometries = item.lods.map(({ maxCorners, plantModel }) => {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute(
            "position",
            new THREE.BufferAttribute(new Float32Array(maxCorners * 3), 3),
          );
          geometry.setAttribute("plantModel", new THREE.InstancedBufferAttribute(plantModel, 3));
          return geometry;
        });
        const mesh = new THREE.InstancedMesh(lodGeometries[0], plantMaterials.picture, item.count);
        mesh.instanceMatrix.array.set(item.instanceMatrix);
        mesh.instanceMatrix.needsUpdate = true;
        if (item.instanceColor) {
          mesh.instanceColor = new THREE.InstancedBufferAttribute(item.instanceColor, 3);
        }
        mesh.boundingSphere = new THREE.Sphere(
          new THREE.Vector3(...item.boundingSphere.center),
          item.boundingSphere.radius,
        );
        mesh.userData.plantLod = { geometries: lodGeometries, current: 0 };
        mesh.customDepthMaterial = plantMaterials.shadow;
        plantBatches.limitShadows(mesh, item.shadowedCount);
        group.add(mesh);
      } else if (item.kind === "grassTufts") {
        group.add(WeirPool.grass.createTuftMesh(item));
      } else if (item.kind === "mesh") {
        const geometry = unpackGeometry(item.geometry);
        const { surfaceCode, ...matSpec } = item.material;
        if (matSpec.map) {
          const { data, width, height, repeat, colorSpace } = matSpec.map;
          const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
          map.flipY = true;
          if (colorSpace === "srgb") map.colorSpace = THREE.SRGBColorSpace;
          if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
          map.generateMipmaps = true;
          map.minFilter = THREE.LinearMipmapLinearFilter;
          map.magFilter = THREE.LinearFilter;
          map.anisotropy = 8;
          map.needsUpdate = true;
          matSpec.map = util.releaseAfterUpload(map);
        } else {
          delete matSpec.map;
        }
        const material = new THREE.MeshStandardMaterial({
          ...matSpec,
          ...surfaceEffects.restore(surfaceCode),
        });
        let mesh;
        if (item.isInstanced) {
          mesh = new THREE.InstancedMesh(geometry, material, item.count);
          mesh.instanceMatrix.array.set(item.instanceMatrix);
          mesh.instanceMatrix.needsUpdate = true;
          if (item.instanceColor) {
            mesh.instanceColor = new THREE.InstancedBufferAttribute(item.instanceColor, 3);
          }
        } else {
          mesh = new THREE.Mesh(geometry, material);
        }
        mesh.name = item.name;
        mesh.matrix.fromArray(item.matrix);
        mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
        mesh.castShadow = item.castShadow;
        mesh.receiveShadow = item.receiveShadow;
        if (item.boundingSphere) {
          mesh.boundingSphere = new THREE.Sphere(
            new THREE.Vector3(...item.boundingSphere.center),
            item.boundingSphere.radius,
          );
        }
        group.add(mesh);
      }
    }

    if (id === "richmond") {
      const bridge = WeirPool.RICHMOND_BRIDGE;
      group.add(
        WeirPool.richmondBridgePeople.build(bridge, bridge.pavementAt),
        WeirPool.richmondBus.build(bridge.placement(), bridge.roadAt),
        WeirPool.richmondCanoeClub.build(),
      );
    }
    if (id === "richmond" && WeirPool.richmondCafePeople)
      group.add(WeirPool.richmondCafePeople.build());
    if (id === "richmond-riverside" && WeirPool.richmondStrollers)
      group.add(WeirPool.richmondStrollers.build());
    if (id === "richmond-riverside" && WeirPool.whiteCrossPeople)
      group.add(...WeirPool.whiteCrossPeople.build());
    if (id === "radnor" && WeirPool.radnorGardensPeople)
      group.add(WeirPool.radnorGardensPeople.build());
    if (id === "eel-pie" && WeirPool.eelPiePeople) group.add(...WeirPool.eelPiePeople.build());
    if (id === "ham-house" && WeirPool.hamHouseDeckchairs)
      group.add(...WeirPool.hamHouseDeckchairs.build());

    return group;
  }

  return { packGeometry, unpackGeometry, serializeSpecies, hydrateReach };
})();
