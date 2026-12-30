/*
 * Relief and weathering for masonry, timber and roofs. Relief tilts a surface's normal by the light and dark of its own texture, so that
 * joints catch the light. Weathering varies its tone from place to place, streaks its walls and stains whatever stands in the tide.
 * Only a material built with settingsFor() has either, so that boats, people, signs, windows and plants are left as they are.
 */
WeirPool.surfaceEffects = (() => {
  const { effects } = WeirPool;
  /** Metres of depth that each step of a packed depth stands for. */
  const DEPTH_STEP = 0.004;
  /** Parts of a packed code: its lowest bits are how many steps deep the relief is, and the rest are flags. */
  const DEPTH_MASK = 31;
  const SUNKEN = 32;
  const WEATHERED = 64;
  /** Share of the grain up close that a surface without relief has, as much of it is smooth paint, steel or cast concrete. */
  const PLAIN_GRAIN = 0.2;
  /**
   * How far out white would stand from black in the texture of each kind of surface, in metres. It is less than zero where the
   * joints are paler than what they join. Real textures cover only a part of that range.
   */
  const DEPTHS = {
    brick: 0.044,
    paleJointedBrick: -0.028,
    facade: 0.012,
    stone: 0.06,
    render: 0.02,
    concrete: 0.032,
    boards: 0.036,
    piling: 0.032,
    tiles: 0.052,
    earth: 0.06,
    plain: 0,
  };

  /** Pack a depth in metres, and that a surface is weathered, into a code from 0 to 127. */
  function packCode(depth) {
    const steps = Math.min(Math.round(Math.abs(depth) / DEPTH_STEP), DEPTH_MASK);
    return WEATHERED + (depth < 0 ? SUNKEN : 0) + steps;
  }

  /** Read the code that a material was given by settingsFor(), or 0 if it has neither relief nor weathering. */
  const codeOf = (material) => material.userData.surfaceCode ?? 0;

  /** Whether any of this can be drawn at all, so that shaders need to be changed for it. */
  const isUsed = () => effects.isAllowed("surfaceRelief") || effects.isAllowed("weathering");

  const DECLARATIONS = `
    uniform float surfaceRelief, weathering;

    /* Pick a steady random number from 0 to 1 for a whole-numbered place. */
    float surfaceChance(vec3 place) {
      vec3 p = fract(place * 0.1031);
      p += dot(p, p.zyx + 31.32);
      return fract((p.x + p.y) * p.z);
    }

    /* Read a smooth field of noise from 0 to 1, whose lumps are about one unit across, after how it slopes along each axis. */
    vec4 surfaceNoiseSlope(vec3 place) {
      vec3 cell = floor(place);
      vec3 t = place - cell;
      vec3 share = t * t * (3.0 - 2.0 * t);
      vec3 pace = 6.0 * t * (1.0 - t);
      vec2 next = vec2(0.0, 1.0);
      vec4 near = vec4(surfaceChance(cell), surfaceChance(cell + next.yxx), surfaceChance(cell + next.xyx), surfaceChance(cell + next.yyx));
      vec4 far = vec4(surfaceChance(cell + next.xxy), surfaceChance(cell + next.yxy), surfaceChance(cell + next.xyy), surfaceChance(cell + next.yyy));
      vec4 face = mix(near, far, share.z);
      vec2 edge = mix(face.xz, face.yw, share.x);
      vec2 rightward = face.yw - face.xz;
      vec4 deeper = far - near;
      vec2 deeperEdge = mix(deeper.xz, deeper.yw, share.x);
      return vec4(
        pace * vec3(mix(rightward.x, rightward.y, share.y), edge.y - edge.x, mix(deeperEdge.x, deeperEdge.y, share.y)),
        mix(edge.x, edge.y, share.y)
      );
    }

    float surfaceNoise(vec3 place) {
      return surfaceNoiseSlope(place).w;
    }

    float surfaceHeight(vec4 texel) {
      return sqrt(dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722)));
    }

    /* Tilt a normal by how a height in metres changes along the texture, given how both change across the screen. */
    vec3 surfaceTilt(vec3 normal, vec2 slope, vec2 dUdx, vec2 dUdy, vec3 right, vec3 up) {
      vec3 rightward = cross(up, normal);
      float area = dot(right, rightward);
      vec3 lean = (dot(slope, dUdx) * rightward + dot(slope, dUdy) * cross(normal, right)) / (abs(area) < 1e-12 ? 1e-12 : area);
      return normalize(normal - lean * min(1.0, 0.9 / max(length(lean), 1e-6)));
    }

    /* Roughen a surface up close, in both height and tone, with a grain that its texture is too coarse to show. */
    void roughenSurface(vec3 place, float pixel, float strength, inout vec3 normal, inout vec3 color) {
      float clear = strength * (1.0 - smoothstep(0.004, 0.014, pixel));
      if (clear <= 0.0) return;
      vec4 lumps = surfaceNoiseSlope(place * 31.0) * vec4(vec3(31.0), 1.0) * 0.65;
      lumps += surfaceNoiseSlope(place * 83.0) * vec4(vec3(83.0), 1.0) * 0.35;
      normal = normalize(normal - (viewMatrix * vec4(lumps.xyz, 0.0)).xyz * 0.006 * clear);
      color *= 1.0 + (lumps.w - 0.5) * 0.34 * clear;
    }

    /* Keep the sun from catching on relief where the surface as a whole is turned from it, and tame it where it rakes. */
    vec3 surfaceShaded(vec3 normal, vec3 flatNormal, vec3 sunward) {
      float most = max(dot(flatNormal, sunward), 0.0) * 2.5;
      return normalize(normal - sunward * max(dot(normal, sunward) - most, 0.0));
    }

    /* Stain a surface by where in the world it is and which way it faces. */
    void weatherSurface(vec3 place, vec3 facing, float pixel, inout vec3 color, inout float roughness) {
      float broad = surfaceNoise(place * 0.13);
      float patches = surfaceNoise(place * 0.6 + 7.0);
      float tone = broad * 0.6 + patches * 0.4 - 0.5;
      color *= (1.0 + tone * 0.42) * mix(vec3(1.02, 1.0, 0.965), vec3(0.985, 1.0, 1.02), broad);
      float upright = 1.0 - smoothstep(0.6, 0.9, abs(facing.y));
      float clear = 1.0 - smoothstep(0.08, 0.3, pixel);
      if (upright * clear > 0.0) {
        float runs = surfaceNoise(vec3(place.x * 2.4, place.y * 0.2, place.z * 2.4));
        float threads = surfaceNoise(vec3(place.x * 9.0, place.y * 0.45, place.z * 9.0));
        color *= 1.0 - 0.27 * upright * clear * smoothstep(0.48, 0.85, runs) * threads;
      }
      float above = place.y - TIDE_LEVEL;
      if (above < 1.6) {
        float ragged = surfaceNoise(vec3(place.x * 3.1, place.y * 0.7, place.z * 3.1));
        float edge = 0.45 + broad * 0.5 + ragged * 0.3;
        float reached = 1.0 - smoothstep(0.85, 0.97, facing.y);
        float damp = reached * (1.0 - smoothstep(edge - 0.3, edge + 0.12, above));
        float pale = smoothstep(0.01, 0.14, dot(color, vec3(0.2126, 0.7152, 0.0722)));
        color *= mix(vec3(1.0), vec3(0.5, 0.52, 0.45), damp * mix(0.35, 1.0, pale));
        float weed = damp * smoothstep(0.3, 0.7, patches * 0.6 + ragged * 0.4) * (1.0 - smoothstep(0.1, 0.75, above));
        color = mix(color, color * vec3(0.72, 0.86, 0.5) + vec3(0.003, 0.006, 0.001), weed);
        roughness = mix(roughness, 0.55, damp * (1.0 - smoothstep(0.0, 0.45, above)));
      }
    }`;

  /**
   * Write the shader code for the effects at one spot, to go after its normal is known and before it is lit.
   * @param {object} surface What it is applied to, as shader code.
   * @param {string} surface.code The packed code, as a whole number.
   * @param {string} [surface.uv] Where the spot is in the texture. Without it there is no relief.
   * @param {string} [surface.texel] The colour already read from there.
   * @param {string} [surface.size] The size of the texture in texels.
   * @param {(uv: string) => string} [surface.read] Read the texture elsewhere, using dUdx and dUdy.
   * @returns {string} The code.
   */
  function applyingCode({ code, uv, texel, size, read }) {
    const relief = uv
      ? `float reliefDepth = float(surfaceCode & ${DEPTH_MASK}) * ${DEPTH_STEP} * ((surfaceCode & ${SUNKEN}) > 0 ? -1.0 : 1.0);
        vec2 dUdx = dFdx(${uv});
        vec2 dUdy = dFdy(${uv});
        if (surfaceRelief > 0.5 && reliefDepth != 0.0) {
          vec2 texels = vec2(${size});
          float squeezed = max(length(dUdx * texels), length(dUdy * texels));
          float nearness = 1.0 - smoothstep(1.0, 5.0, squeezed);
          if (nearness > 0.0) {
            vec2 reach = max(1.0 / texels, max(abs(dUdx), abs(dUdy)));
            float here = surfaceHeight(${texel});
            vec2 rise = vec2(
              surfaceHeight(${read(`${uv} + vec2(reach.x, 0.0)`)}),
              surfaceHeight(${read(`${uv} + vec2(0.0, reach.y)`)})
            ) - here;
            normal = surfaceTilt(normal, rise / reach * reliefDepth * nearness, dUdx, dUdy, surfaceRight, surfaceUp);
          }
        }`
      : "";
    return `
      int surfaceCode = ${code};
      if (surfaceCode > 0) {
        vec3 surfaceRight = dFdx(-vViewPosition);
        vec3 surfaceUp = dFdy(-vViewPosition);
        float surfacePixel = max(length(surfaceRight), length(surfaceUp));
        vec3 surfacePlace = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 flatNormal = normal;
        ${relief}
        if (surfaceRelief > 0.5) {
          float grain = (surfaceCode & ${DEPTH_MASK}) > 0 ? 1.0 : ${PLAIN_GRAIN};
          roughenSurface(surfacePlace, surfacePixel, grain, normal, diffuseColor.rgb);
          #if NUM_DIR_LIGHTS > 0
            normal = surfaceShaded(normal, flatNormal, directionalLights[0].direction);
          #endif
        }
        if (weathering > 0.5 && (surfaceCode & ${WEATHERED}) > 0)
          weatherSurface(surfacePlace, flatNormal * mat3(viewMatrix), surfacePixel, diffuseColor.rgb, roughnessFactor);
      }`;
  }

  /**
   * Add the effects to the shader of a standard material.
   * @param {object} shader What three.js gives to onBeforeCompile.
   * @param {object} surface The same as for applyingCode.
   * @param {string} [declarations] More shader code to declare first, such as what surface.read calls.
   */
  function addTo(shader, surface, declarations = "") {
    const { surfaceRelief, weathering } = effects.uniforms;
    Object.assign(shader.uniforms, { surfaceRelief, weathering });
    const tideLevel = WeirPool.world.LEVELS.tidal.toFixed(2);
    const chunk = "#include <normal_fragment_maps>";
    if (!shader.fragmentShader.includes(chunk)) throw new Error(`No ${chunk} in the shader`);
    shader.fragmentShader = `#define TIDE_LEVEL ${tideLevel}
      ${DECLARATIONS}
      ${declarations}
      ${shader.fragmentShader.replace(chunk, `${chunk}\n${applyingCode(surface)}`)}`;
  }

  /** Change the shader of a material that is not gathered with others. Called by three.js as the material's own method. */
  function prepareShader(shader) {
    if (!isUsed()) return;
    const code = "packedSurfaceCode";
    shader.uniforms[code] = { value: codeOf(this) };
    const mapped = {
      code,
      uv: "vMapUv",
      texel: "sampledDiffuseColor",
      size: "textureSize(map, 0)",
      read: (uv) => `textureGrad(map, ${uv}, dUdx, dUdy)`,
    };
    addTo(shader, this.map ? mapped : { code }, `uniform int ${code};`);
  }

  /**
   * Describe a kind of surface, as settings to build a standard material with.
   * @param {string} kind What it is made of, from DEPTHS.
   * @returns {object} The settings. A material cannot also have an onBeforeCompile of its own.
   */
  const settingsFor = (kind) => restore(packCode(DEPTHS[kind]));

  /** Turn the code of a material that was built elsewhere back into settings, which are empty if it had none. */
  function restore(surfaceCode) {
    if (!surfaceCode) return {};
    return {
      userData: { surfaceCode },
      onBeforeCompile: prepareShader,
      customProgramCacheKey: () => "surface-effects",
    };
  }

  return { settingsFor, restore, codeOf, isUsed, addTo };
})();
