/*
 * Plants of many species drawn together. src/planting.js makes an instanced mesh for each species in each cell of the map, and each is
 * drawn up to three times a frame. Here the models are put in one texture, which the vertex shader reads, so that one mesh can hold
 * every species in a cell.
 */
WeirPool.plantBatches = (() => {
  /**
   * Corners in the largest models of the small plants and of the ordinary trees. These and the few giants are kept apart, as every
   * plant costs as much as the largest that it is drawn with.
   */
  const SIZE_LIMITS = [200, 800];
  const TEXELS = 3;
  const TEXTURE_WIDTH = 768;
  /** Width in metres of each spatial plant-batch cell for tight LOD and frustum culling. */
  const CELL_SIZE = 150;

  /** Map a world point to its 150 m spatial cell key. */
  const cellAt = (x, z) => `${Math.floor(x / CELL_SIZE)}:${Math.floor(z / CELL_SIZE)}`;

  /** Put models into a texture: for each corner its position, normal and colour, with its texture coordinates beside the first two. */
  function createModelTexture(models) {
    const starts = new Map();
    let count = 0;
    for (const model of models) {
      starts.set(model, count);
      count += model.attributes.position.count;
    }
    const height = Math.ceil((count * TEXELS) / TEXTURE_WIDTH);
    const data = new Float32Array(TEXTURE_WIDTH * height * 4);
    for (const model of models) {
      const start = starts.get(model);
      const { position, normal, uv, color } = model.attributes;
      for (let i = 0; i < position.count; i++)
        data.set(
          [
            [position.getX(i), position.getY(i), position.getZ(i), uv.getX(i)],
            [normal.getX(i), normal.getY(i), normal.getZ(i), uv.getY(i)],
            [color.getX(i), color.getY(i), color.getZ(i), 1],
          ].flat(),
          (start + i) * TEXELS * 4,
        );
    }
    const texture = new THREE.DataTexture(
      data,
      TEXTURE_WIDTH,
      height,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    texture.needsUpdate = true;
    return { texture: WeirPool.util.releaseAfterUpload(texture), starts };
  }

  /** Make a shader take each corner from the models' texture instead of the geometry, or nothing past the end of its own model. */
  function readModels(shader, texture, isShadow) {
    shader.uniforms.models = { value: texture };
    shader.vertexShader = `
      uniform highp sampler2D models;
      attribute vec3 plantModel;
      vec3 modelPosition, modelNormal, modelColor;
      vec2 modelUv;
      vec4 modelTexel(int i) {
        return texelFetch(models, ivec2(i % ${TEXTURE_WIDTH}, i / ${TEXTURE_WIDTH}), 0);
      }
      void readCorner() {
        bool isDrawn = float(gl_VertexID) < plantModel.y${isShadow ? " && plantModel.z > 0.5" : ""};
        int i = (int(plantModel.x) + (isDrawn ? gl_VertexID : 0)) * ${TEXELS};
        vec4 first = modelTexel(i);
        vec4 second = modelTexel(i + 1);
        modelPosition = first.xyz;
        modelNormal = second.xyz;
        modelColor = modelTexel(i + 2).rgb;
        modelUv = vec2(first.w, second.w);
      }
      #define position modelPosition
      #define normal modelNormal
      #define color modelColor
      #define uv modelUv
      ${shader.vertexShader.replace("void main() {", "void main() {\n readCorner();")}`;
  }

  /** Create the materials for the picture and for shadows. */
  function createMaterials(foliage, texture) {
    const picture = foliage.clone();
    delete picture.userData.shared;
    picture.userData.textures = [texture];
    picture.onBeforeCompile = (shader, renderer) => {
      foliage.onBeforeCompile(shader, renderer);
      readModels(shader, texture, false);
    };
    const shadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    shadow.onBeforeCompile = (shader) => readModels(shader, texture, true);
    return { picture, shadow };
  }

  /** List every plant in some instanced meshes, with its place, size, colour and model. */
  function listPlants(meshes, models) {
    return meshes.flatMap((mesh) =>
      Array.from({ length: mesh.count }, (_, i) => {
        const [matrix, color] = [new THREE.Matrix4(), new THREE.Color()];
        mesh.getMatrixAt(i, matrix);
        mesh.getColorAt(i, color);
        return { matrix, color, model: models.indexOf(mesh.geometry), isShadowed: mesh.castShadow };
      }),
    );
  }

  /** Have only the first so many plants of a mesh drawn for shadows. */
  function limitShadows(mesh, shadowed) {
    const { count } = mesh;
    mesh.castShadow = shadowed > 0;
    mesh.onBeforeShadow = () => (mesh.count = shadowed);
    mesh.onAfterShadow = () => (mesh.count = count);
  }

  /** Build a dummy geometry and per-instance model pointer attribute for one LOD level of a batch. */
  function createLodGeometry(plants, lodModels, starts, level) {
    const corners = Math.max(
      ...plants.map(({ model }) => lodModels[model][level].attributes.position.count),
    );
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Uint8BufferAttribute(new Uint8Array(corners * 3), 3),
    );
    const choices = new Float32Array(plants.length * 3);
    plants.forEach(({ model, isShadowed }, i) => {
      const lodGeometry = lodModels[model][level];
      choices.set(
        [starts.get(lodGeometry), lodGeometry.attributes.position.count, isShadowed ? 1 : 0],
        i * 3,
      );
    });
    geometry.setAttribute("plantModel", new THREE.InstancedBufferAttribute(choices, 3));
    return geometry;
  }

  /** Draw plants with models of a like size in one mesh with 3 swappable LOD geometries, those that cast shadows first. */
  function createBatch(members, lodModels, starts, materials) {
    const plants = [...members].sort((a, b) => b.isShadowed - a.isShadowed);
    const lodGeometries = [0, 1, 2].map((level) =>
      createLodGeometry(plants, lodModels, starts, level),
    );
    const mesh = new THREE.InstancedMesh(lodGeometries[0], materials.picture, plants.length);
    mesh.boundingSphere = new THREE.Sphere().makeEmpty();
    plants.forEach(({ matrix, color, model }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
      const { boundingSphere } = lodModels[model][0];
      mesh.boundingSphere.union(boundingSphere.clone().applyMatrix4(matrix));
    });
    const shadowedCount = plants.filter(({ isShadowed }) => isShadowed).length;
    mesh.userData.plantLod = { geometries: lodGeometries, current: 0 };
    mesh.userData.plantBatch = {
      shadowedCount,
      modelTexture: materials.picture.userData.textures[0],
    };
    mesh.customDepthMaterial = materials.shadow;
    limitShadows(mesh, shadowedCount);
    return mesh;
  }

  /**
   * Swap a plant batch's active geometry to the requested LOD level (0 = full, 1 = mid, 2 = far).
   * @param {THREE.InstancedMesh} mesh A batch returned by gather().
   * @param {number} lod Target LOD index (0, 1, or 2).
   */
  function setLod(mesh, lod) {
    const target = mesh.userData.plantLod?.geometries[lod];
    if (target && mesh.geometry !== target) mesh.geometry = target;
  }

  /**
   * Gather instanced plants into up to three meshes for each cell of the map: of small plants, of trees and of giant trees.
   * @param {THREE.InstancedMesh[]} meshes From createPlants in src/planting.js.
   * @param {(x: number, z: number) => string|number} [cellKeyAt] Cell key for a point so unseen cells are culled; defaults to 150 m grid.
   * @returns {THREE.InstancedMesh[]} The same plants, with 3-tier LOD support.
   */
  function gather(meshes, cellKeyAt = cellAt) {
    if (!meshes.length) return [];
    const models = [...new Set(meshes.map(({ geometry }) => geometry))];
    const lodModels = models.map((model) => [
      model,
      model.userData.lods?.[0] ?? model,
      model.userData.lods?.[1] ?? model,
    ]);
    for (const model of models) model.computeBoundingSphere();
    const allGeometries = [...new Set(lodModels.flat())];
    const { texture, starts } = createModelTexture(allGeometries);
    const materials = createMaterials(meshes[0].material, texture);
    const batches = new Map();
    for (const plant of listPlants(meshes, models)) {
      const { elements } = plant.matrix;
      const corners = models[plant.model].attributes.position.count;
      const sizeClass = SIZE_LIMITS.filter((limit) => corners > limit).length;
      const key = `${cellKeyAt(elements[12], elements[14])}:${sizeClass}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push(plant);
    }
    return [...batches.values()].map((plants) => createBatch(plants, lodModels, starts, materials));
  }

  return { gather, setLod, createMaterials, limitShadows };
})();
