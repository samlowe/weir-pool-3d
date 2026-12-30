/* Jointed figures: light, posable people for craft with moving crews. A whole crew and its gear is one draw call. */
WeirPool.figures = (() => {
  const { clamp, lerp, smoothstep } = WeirPool.util;

  /** Body measurements in metres. A figure's origin is midway between its hip joints. */
  const BODY = {
    hipSpread: 0.09,
    waist: 0.12,
    shoulderSpread: 0.18,
    shoulderRise: 0.31,
    neckRise: 0.36,
    neck: 0.17,
    upperArm: 0.29,
    foreArm: 0.26,
    grip: 0.068,
    thigh: 0.43,
    shin: 0.42,
    ankle: 0.095,
  };
  /** A shoe's shape from the side, relative to the ankle: an ellipse with everything below the sole cut off. */
  const SHOE = {
    y: -0.052,
    z: 0.052,
    halfHeight: 0.05,
    halfLength: 0.135,
    sole: -BODY.ankle + 0.002,
  };
  const REACH = BODY.upperArm + BODY.foreArm;

  const DEFAULT_LOOK = {
    skin: 0xd49a78,
    hair: 0x4a3222,
    hasPonytail: false,
    cap: null,
    top: 0x2c5a8c,
    sleeve: 0.55,
    bottoms: 0x1d2430,
    leg: 0.55,
    socks: 0xf0f0ea,
    shoes: 0x2a2d31,
    vest: null,
    headSize: 1,
    torso: null,
    hem: 0.06,
    looseSleeves: 0,
    looseLegs: 0,
    hasOpenHands: false,
  };

  /**
   * How finely figures are modelled: corners round the body and each limb, the angles of the rings that round off a limb's ends,
   * and whether they have ears, a nose, a mouth and hands with separate fingers. Coarse ones have about half the triangles.
   */
  const DETAIL = {
    fine: {
      bodySides: 12,
      limbSides: 8,
      domes: [75, 40],
      crown: [11, 5],
      shoe: [8, 6],
      hasFeatures: true,
    },
    coarse: {
      bodySides: 8,
      limbSides: 5,
      domes: [50],
      crown: [8, 3],
      shoe: [6, 4],
      hasFeatures: false,
    },
  };
  const SIDES = [1, -1];
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const SKULL = [
    [0.085, 0.045, 0.055, -0.012],
    [0.06, 0.066, 0.083, -0.012],
    [0.025, 0.075, 0.095, -0.01],
    [-0.01, 0.073, 0.093, -0.004],
    [-0.045, 0.066, 0.083, 0.006],
    [-0.08, 0.052, 0.064, 0.02],
    [-0.105, 0.033, 0.036, 0.04],
  ];
  const TORSO = [
    [0.475, 0.075, 0.062, -0.012],
    [0.45, 0.135, 0.082, -0.01],
    [0.4, 0.178, 0.103, -0.005],
    [0.31, 0.178, 0.122, 0],
    [0.2, 0.158, 0.113, 0],
    [0.12, 0.15, 0.108, 0],
    [0.03, 0.163, 0.118, -0.008],
    [-0.05, 0.168, 0.122, -0.015],
    [-0.1, 0.125, 0.095, -0.015],
  ];
  /** A looser torso than the usual one, broad enough at the shoulders to cover the tops of the arms. */
  const SHIRT = [
    [0.475, 0.075, 0.064, -0.012],
    [0.445, 0.156, 0.088, -0.01],
    [0.4, 0.19, 0.106, -0.006],
    [0.31, 0.184, 0.126, 0],
    [0.18, 0.166, 0.12, 0.002],
    [0.05, 0.172, 0.13, 0],
    [-0.07, 0.19, 0.152, 0],
    [-0.075, 0.15, 0.115, -0.014],
  ];
  const VEST = [
    [0.462, 0.125, 0.095, -0.008],
    [0.43, 0.165, 0.135, -0.003],
    [0.33, 0.196, 0.162, 0.003],
    [0.2, 0.188, 0.158, 0.004],
    [0.1, 0.18, 0.146, 0.002],
    [0.08, 0.16, 0.12, 0],
  ];

  /* ---------- Shapes ---------- */

  /**
   * Join elliptical rings into a closed skin with smooth shading.
   * @param {Array<{y: number, rx: number, rz: number, z: number, color: number}>} rings From top to bottom.
   * @param {number} sides Corners in each ring.
   * @returns {THREE.BufferGeometry} Indexed geometry with vertex colours.
   */
  function loft(rings, sides) {
    const position = [];
    const color = [];
    const index = [];
    const tint = new THREE.Color();
    const addVertex = (x, y, z, ring) => {
      position.push(x, y, z);
      color.push(...tint.set(ring.color).toArray());
      return position.length / 3 - 1;
    };
    for (const ring of rings) {
      for (let i = 0; i < sides; i++) {
        const turn = (i / sides) * Math.PI * 2;
        const { y, rx, rz, z = 0 } = ring;
        addVertex(Math.sin(turn) * rx, y, z + Math.cos(turn) * rz, ring);
      }
    }
    const top = addVertex(0, rings[0].y, rings[0].z ?? 0, rings[0]);
    const last = rings[rings.length - 1];
    const bottom = addVertex(0, last.y, last.z ?? 0, last);
    const lastStart = (rings.length - 1) * sides;
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      index.push(top, i, next, bottom, lastStart + next, lastStart + i);
      for (let start = 0; start < lastStart; start += sides) {
        const [a, b, c, d] = [start + i, start + sides + i, start + sides + next, start + next];
        index.push(a, b, c, a, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Create an ellipsoid at a position. */
  const blob = ([x, y, z], [rx, ry, rz], sides = 8, rows = 6) =>
    new THREE.SphereGeometry(1, sides, rows).scale(rx, ry, rz).translate(x, y, z);

  /**
   * Create a limb hanging down from the origin, rounded at both ends so that it meets its neighbours at any angle.
   * @param {number} length Distance between joints.
   * @param {number[][]} profile [share of the length, radius] pairs from 0 to 1.
   * @param {Array<{from: number, color: number, thickness: number, flare: number}>} bands Colours down the limb, with any
   *   extra thickness of cloth, and more of it that builds up from nothing at the top to its full amount halfway down.
   */
  function limb(length, profile, bands, { limbSides, domes } = DETAIL.fine) {
    const bandAt = (t) => bands.filter(({ from }) => t >= from).pop() ?? bands[0];
    const radiusAt = (t) => {
      const next = Math.max(
        1,
        profile.findIndex(([at]) => at >= t),
      );
      const [[t0, r0], [t1, r1]] = [profile[next - 1], profile[next]];
      const { thickness = 0, flare = 0 } = bandAt(t);
      return lerp(r0, r1, (t - t0) / (t1 - t0)) + thickness + flare * Math.min(t * 2, 1);
    };
    const hems = bands.filter(({ from }) => from > 0 && from < 1);
    const stops = [...profile.map(([t]) => t), ...hems.flatMap(({ from }) => [from - 0.002, from])];
    const rings = [...new Set(stops)]
      .sort((a, b) => a - b)
      .map((t) => {
        const radius = radiusAt(t);
        return { y: -t * length, rx: radius, rz: radius, color: bandAt(t).color };
      });
    const dome = (ring, up) =>
      domes.map((degrees) => {
        const angle = THREE.MathUtils.degToRad(degrees);
        const radius = ring.rx * Math.cos(angle);
        return { ...ring, y: ring.y + up * ring.rx * Math.sin(angle), rx: radius, rz: radius };
      });
    return loft(
      [...dome(rings[0], 1), ...rings, ...dome(rings[rings.length - 1], -1).reverse()],
      limbSides,
    );
  }

  /** Describe a limb segment that is covered with cloth for a share of its length, for use with limb. */
  function clothedTo(share, clothColor, skinColor, { looseness = 0, flare = 0 } = {}) {
    const cloth = { from: 0, color: clothColor, thickness: 0.006 + looseness, flare };
    const skin = { from: Math.max(share, 0), color: skinColor };
    if (share <= 0) return [skin];
    return share < 1 ? [cloth, skin] : [cloth];
  }

  /** Turn [y, half width, half depth, centre z] rows into rings of one colour, raised by an amount. */
  const ringsFrom = (rows, color, rise = 0) =>
    rows.map(([y, rx, rz, z]) => ({ y: y + rise, rx, rz, z, color }));

  /** Create a cap of hair or cloth over the crown, tilted back so that it is high in front and low behind. */
  const crown = (radii, tilt, extent, [across, down] = DETAIL.fine.crown) =>
    new THREE.SphereGeometry(1, across, down, 0, Math.PI * 2, 0, Math.PI * extent)
      .scale(...radii)
      .rotateX(-tilt)
      .translate(0, 0.012, -0.013);

  /* ---------- Rig ---------- */

  let clothMaterial = null;

  /** The matte vertex-coloured material shared by every rig. */
  function getClothMaterial() {
    if (!clothMaterial) {
      clothMaterial = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        envMapIntensity: 0.7,
      });
      clothMaterial.userData.shared = true;
    }
    return clothMaterial;
  }

  /** Bone matrices written directly by a rig, in the craft's own space, instead of read from bone objects. */
  class DirectSkeleton extends THREE.Skeleton {
    constructor(count) {
      super(Array.from({ length: count }, () => new THREE.Bone()));
      this.isChanged = true;
    }

    /** Called by the renderer before drawing. */
    update() {
      if (this.isChanged && this.boneTexture) this.boneTexture.needsUpdate = true;
      this.isChanged = false;
    }
  }

  /**
   * Create a rig: a set of rigid or blended parts, each moved by bones, that become a single skinned mesh.
   * Add bones, parts and figures first, call finish once, then move things and call commit once a frame.
   * @param {{isCoarse: boolean}} [options] Whether its figures are modelled coarsely, for crowds seen from a distance.
   */
  function createRig({ isCoarse = false } = {}) {
    const detail = isCoarse ? DETAIL.coarse : DETAIL.fine;
    const rests = [];
    const data = { position: [], normal: [], color: [], skinIndex: [], skinWeight: [] };
    const index = [];
    const placement = new THREE.Matrix4();
    const tint = new THREE.Color();
    let skeleton = null;

    /** Add a bone resting at [x, y, z] in the space its parts are modelled in, and return its number. */
    function addBone(rest = [0, 0, 0]) {
      return rests.push(new THREE.Vector3(...rest)) - 1;
    }

    /**
     * Add a part.
     * @param {THREE.BufferGeometry} geometry Indexed geometry, with vertex colours unless a colour is given.
     * @param {number} bone Bone that moves it.
     * @param {number} [color] Colour of the whole part.
     * @param {{bone: number, weightAt: Function}} [blend] A second bone, and its share (0 to 1) at a vertex, given as
     *   x, y, z and its number.
     */
    function addPart(geometry, bone, color, blend) {
      const start = data.position.length / 3;
      const { position, normal, color: colors } = geometry.attributes;
      if (color !== undefined) tint.set(color);
      for (let i = 0; i < position.count; i++) {
        if (color === undefined) tint.fromBufferAttribute(colors, i);
        const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        const share = blend ? Math.round(clamp(blend.weightAt(x, y, z, i), 0, 1) * 255) : 0;
        data.position.push(x, y, z);
        data.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
        data.color.push(tint.r, tint.g, tint.b);
        data.skinIndex.push(bone, blend?.bone ?? 0, 0, 0);
        data.skinWeight.push(255 - share, share, 0, 0);
      }
      for (const vertex of geometry.index.array) index.push(start + vertex);
      geometry.dispose();
    }

    /**
     * Place a bone.
     * @param {number} bone Bone number.
     * @param {THREE.Matrix4} base Space that the position and axes are given in, within the craft.
     * @param {THREE.Vector3} position Where the bone's resting point goes.
     * @param {THREE.Vector3} x Direction of the bone's X axis, and likewise y and z: all unit length and square.
     */
    function placeBone(bone, base, position, x, y, z) {
      const rest = rests[bone];
      placement.makeBasis(x, y, z);
      placement.elements[12] = position.x - x.x * rest.x - y.x * rest.y - z.x * rest.z;
      placement.elements[13] = position.y - x.y * rest.x - y.y * rest.y - z.y * rest.z;
      placement.elements[14] = position.z - x.z * rest.x - y.z * rest.y - z.z * rest.z;
      placement.premultiply(base).toArray(skeleton.boneMatrices, bone * 16);
    }

    /**
     * Build the mesh. Nothing can be added afterwards.
     * @param {number} radius Radius around the origin that the parts stay within, for culling.
     * @returns {THREE.SkinnedMesh} The mesh, which must be placed at the craft's origin.
     */
    function finish(radius) {
      const geometry = new THREE.BufferGeometry();
      for (const name of ["position", "normal", "color"])
        geometry.setAttribute(name, new THREE.Float32BufferAttribute(data[name], 3));
      const BoneNumbers =
        rests.length > 256 ? THREE.Uint16BufferAttribute : THREE.Uint8BufferAttribute;
      geometry.setAttribute("skinIndex", new BoneNumbers(data.skinIndex, 4));
      geometry.setAttribute("skinWeight", new THREE.Uint8BufferAttribute(data.skinWeight, 4, true));
      geometry.setIndex(index);
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius);
      skeleton = new DirectSkeleton(rests.length);
      const mesh = new THREE.SkinnedMesh(geometry, getClothMaterial());
      mesh.bindMode = "detached";
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.boundingSphere = geometry.boundingSphere.clone();
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    }

    /** Send this frame's bone placements to the graphics card when the mesh is next drawn. */
    const commit = () => (skeleton.isChanged = true);

    return { addBone, addPart, placeBone, finish, commit, detail };
  }

  /* ---------- Figures ---------- */

  /** Add the head and neck. */
  function addHead(rig, bones, look) {
    const { bodySides, hasFeatures } = rig.detail;
    const rise = BODY.waist + BODY.neckRise + BODY.neck;
    const size = look.headSize;
    const add = (geometry, color) =>
      rig.addPart(geometry.scale(size, size, size).translate(0, rise, 0), bones.head, color);
    const skull = ringsFrom(SKULL, look.skin);
    add(
      loft(
        [
          { ...skull[0], y: 0.097, rx: 0.015, rz: 0.02 },
          ...skull,
          { ...skull[6], y: -0.115, rx: 0.015, rz: 0.015 },
        ],
        bodySides,
      ),
    );
    if (hasFeatures) {
      add(blob([0, -0.018, 0.093], [0.011, 0.024, 0.016], 5, 4), look.skin);
      add(blob([0, -0.06, 0.084], [0.021, 0.0055, 0.008], 5, 3), 0x9a4f45);
    }
    for (const side of SIDES) {
      add(blob([side * 0.03, 0.01, 0.0835], [0.0095, 0.0065, 0.006], 5, 3), 0x231a16);
      add(blob([side * 0.03, 0.031, 0.0835], [0.018, 0.0045, 0.007], 5, 3), look.hair);
      if (hasFeatures)
        add(blob([side * 0.076, -0.008, -0.004], [0.01, 0.028, 0.017], 5, 4), look.skin);
    }
    add(crown([0.084, 0.099, 0.107], 0.62, 0.56, rig.detail.crown), look.hair);
    if (look.hasPonytail) add(blob([0, -0.04, -0.128], [0.026, 0.085, 0.03]), look.hair);
    if (look.cap !== null) {
      add(crown([0.089, 0.104, 0.112], 0.22, 0.47), look.cap);
      add(blob([0, 0.04, 0.125], [0.066, 0.008, 0.062], 10, 4), look.cap);
    }
    rig.addPart(
      limb(
        0.17,
        [
          [0, 0.054],
          [1, 0.062],
        ],
        [{ from: 0, color: look.skin }],
        rig.detail,
      ).translate(0, rise - 0.06, 0.004),
      bones.chest,
      undefined,
      { bone: bones.head, weightAt: (_, y) => smoothstep(rise - 0.18, rise - 0.07, y) },
    );
  }

  /** Add the torso, bending at the waist, and any buoyancy aid. */
  function addTorso(rig, bones, look) {
    const blend = {
      bone: bones.chest,
      weightAt: (_, y) => smoothstep(0, 0.22, y),
    };
    const rows = (look.torso ?? TORSO).map(([y, ...row]) => ({
      ...ringsFrom([[y, ...row]], y > look.hem ? look.top : look.bottoms)[0],
    }));
    const end = rows[rows.length - 1];
    rig.addPart(
      loft([...rows, { ...end, y: -0.125, rx: 0.06, rz: 0.05 }], rig.detail.bodySides),
      bones.pelvis,
      undefined,
      blend,
    );
    if (look.vest === null) return;
    rig.addPart(loft(ringsFrom(VEST, look.vest), 12), bones.pelvis, undefined, blend);
    const strap = [
      [0.235, 0.194, 0.164, 0.004],
      [0.205, 0.193, 0.163, 0.004],
    ];
    rig.addPart(loft(ringsFrom(strap, 0x1b1d20), 12), bones.pelvis, undefined, blend);
    rig.addPart(blob([0, 0.22, 0.167], [0.025, 0.018, 0.008], 6, 4), bones.chest, 0xb9bfc2);
  }

  /** Create the parts of an open hand hanging down from the wrist, palm towards -Z and fingers a little bent. */
  const openHand = (side) => [
    blob([0, -0.055, 0], [0.04, 0.056, 0.018], 7, 4),
    blob([0.002 * side, -0.122, -0.012], [0.036, 0.052, 0.013], 7, 4),
    blob([-side * 0.042, -0.062, -0.01], [0.013, 0.038, 0.014], 5, 3),
  ];

  /** Create an open hand as one flat shape hanging down from the wrist. */
  const mittenHand = () => [blob([0, -0.088, -0.006], [0.038, 0.085, 0.017], 6, 4)];

  /** Create the parts of a hand closed round a bar that runs along X. */
  const closedHand = (side) => [
    blob([0, -BODY.grip + 0.008, 0], [0.044, 0.05, 0.032], 7, 5),
    blob([-side * 0.03, -BODY.grip, 0.026], [0.022, 0.014, 0.014], 5, 3),
  ];

  /** Add one arm and its hand. */
  function addArm(rig, bones, look, side) {
    const shoulder = [side * BODY.shoulderSpread, BODY.waist + BODY.shoulderRise, 0];
    const upperBands = clothedTo(look.sleeve, look.top, look.skin, { flare: look.looseSleeves });
    const lowerBands = clothedTo(look.sleeve - 1, look.top, look.skin, {
      looseness: look.looseSleeves,
    });
    const hang = (geometry, drop) =>
      geometry.translate(shoulder[0], shoulder[1] - drop, shoulder[2]);
    const upper = [
      [0, 0.054],
      [0.35, 0.05],
      [1, 0.039],
    ];
    const lower = [
      [0, 0.039],
      [0.3, 0.04],
      [1, 0.026],
    ];
    rig.addPart(hang(limb(BODY.upperArm, upper, upperBands, rig.detail), 0), bones.upperArm);
    rig.addPart(
      hang(limb(BODY.foreArm, lower, lowerBands, rig.detail), BODY.upperArm),
      bones.foreArm,
    );
    const open = rig.detail.hasFeatures ? openHand : mittenHand;
    const parts = look.hasOpenHands ? open(side) : closedHand(side);
    for (const part of parts) rig.addPart(hang(part, REACH), bones.hand, look.skin);
  }

  /**
   * Find how far the lowest point of a shoe is below the ankle.
   * @param {number} pitch Angle that its toes are tipped up by, in radians.
   * @returns {number} The depth in metres.
   */
  function soleDepth(pitch) {
    const [sine, cosine] = [Math.sin(pitch), Math.cos(pitch)];
    const { y, z, halfHeight, halfLength, sole } = SHOE;
    const bulge = Math.hypot(halfHeight * cosine, halfLength * sine);
    const cut = sole - y;
    if ((halfHeight ** 2 * cosine) / bulge < -cut) return bulge - y * cosine - z * sine;
    const flatLength = halfLength * Math.sqrt(1 - (cut / halfHeight) ** 2);
    return -sole * cosine - (z - Math.sign(pitch) * flatLength) * sine;
  }

  /** Add one leg and its shoe. */
  function addLeg(rig, bones, look, side) {
    const hang = (geometry, drop) => geometry.translate(side * BODY.hipSpread, -drop, 0);
    const thigh = [
      [0, 0.084],
      [0.4, 0.078],
      [1, 0.054],
    ];
    const shin = [
      [0, 0.054],
      [0.3, 0.057],
      [0.7, 0.042],
      [1, 0.036],
    ];
    const thighBands = clothedTo(look.leg, look.bottoms, look.skin, { flare: look.looseLegs });
    const shinBands = clothedTo(look.leg - 1, look.bottoms, look.skin, {
      looseness: look.looseLegs,
    });
    if (look.socks !== null) shinBands.push({ from: 0.72, color: look.socks, thickness: 0.003 });
    rig.addPart(hang(limb(BODY.thigh, thigh, thighBands, rig.detail), 0), bones.thigh);
    rig.addPart(hang(limb(BODY.shin, shin, shinBands, rig.detail), BODY.thigh), bones.shin);
    const shoe = blob(
      [0, SHOE.y, SHOE.z],
      [0.045, SHOE.halfHeight, SHOE.halfLength],
      ...rig.detail.shoe,
    );
    const { position } = shoe.attributes;
    for (let i = 0; i < position.count; i++)
      position.setY(i, Math.max(position.getY(i), SHOE.sole));
    rig.addPart(hang(shoe, BODY.thigh + BODY.shin), bones.foot, look.shoes);
  }

  /** Create the adjustable pose of a figure: vectors in its own space and angles in radians. */
  const createPose = () => ({
    hips: new THREE.Vector3(),
    pitch: 0,
    curve: 0,
    twist: 0,
    sway: 0,
    turn: 0,
    tilt: 0,
    hands: SIDES.map((side) => ({
      grip: new THREE.Vector3(side * 0.25, 0, 0.1),
      bar: new THREE.Vector3(1, 0, 0),
      elbow: new THREE.Vector3(side * 0.6, -0.8, -0.1),
      wrist: null,
    })),
    feet: SIDES.map((side) => ({
      ankle: new THREE.Vector3(side * 0.1, -0.82, 0),
      pitch: 0,
      yaw: 0,
      knee: new THREE.Vector3(side * 0.15, 0.1, 1),
    })),
  });

  const work = {
    pelvis: new THREE.Quaternion(),
    chest: new THREE.Quaternion(),
    turn: new THREE.Quaternion(),
    neckLean: new THREE.Quaternion(),
    gaze: new THREE.Quaternion(),
    chestOrigin: new THREE.Vector3(),
    neck: new THREE.Vector3(),
    hip: new THREE.Vector3(),
    wrist: new THREE.Vector3(),
    back: new THREE.Vector3(),
    reach: new THREE.Vector3(),
    outward: new THREE.Vector3(),
    middle: new THREE.Vector3(),
    end: new THREE.Vector3(),
    x: new THREE.Vector3(),
    y: new THREE.Vector3(),
    z: new THREE.Vector3(),
  };

  /** Set a rotation that pitches forward, then twists to the left, then sways to the left. */
  const setLean = (target, pitch, twist, sway) =>
    target
      .setFromAxisAngle(Z_AXIS, -sway)
      .multiply(work.turn.setFromAxisAngle(Y_AXIS, twist))
      .multiply(work.turn.setFromAxisAngle(X_AXIS, pitch));

  /**
   * Add a person to a rig.
   *
   * The figure faces +Z in its own space, with +X to their left and +Y up. Set the values in pose, then call solve.
   * About 2,300 triangles, or about half as many on a coarse rig, and 15 bones.
   *
   * @param {object} rig From createRig, not yet finished.
   * @param {object} options
   * @param {THREE.Matrix4} options.base The figure's space within the craft. It may be changed between frames.
   * @param {object} [options.look] Colours for skin, hair, top, bottoms and shoes; cap, vest (buoyancy aid) and socks
   *   (null for none); hasPonytail; sleeve and leg lengths in limb segments (0.55 is mid upper arm or mid thigh, 2 is full length);
   *   looseSleeves and looseLegs, extra thickness of cloth in metres; headSize, a scale; torso, rows of [height, half width,
   *   half depth, centre z] from the neck down, with hem the height above which they take the colour of the top; and
   *   hasOpenHands, for hands that rest on things rather than hold a bar.
   * @returns {{pose: object, shoulders: THREE.Vector3[], headCentre: THREE.Vector3, bones: object,
   *   solveTorso: Function, solve: Function}}
   *   The pose has: hips position; pitch, curve (extra lean of the chest), twist and sway of the torso; turn and
   *   tilt of the head; hands [left, right], each { grip, bar (unit vector towards their left when palms are down), elbow:
   *   direction to push it, wrist: unit vector from the grip to the wrist, square to the bar, or null to follow the arm };
   *   feet [left, right], each { ankle, pitch: toes up, yaw: toes left, knee: direction to push it }. solveTorso
   *   works out only shoulders and headCentre, for finding where hands can reach.
   */
  function addFigure(rig, { base, look: lookOptions = {} }) {
    const look = { ...DEFAULT_LOOK, ...lookOptions };
    const pose = createPose();
    const shoulders = SIDES.map(() => new THREE.Vector3());
    const headCentre = new THREE.Vector3();
    const chestRise = BODY.waist + BODY.shoulderRise;
    const bones = {
      pelvis: rig.addBone(),
      chest: rig.addBone([0, BODY.waist, 0]),
      head: rig.addBone([0, BODY.waist + BODY.neckRise + BODY.neck, 0]),
      sides: SIDES.map((side) => ({
        upperArm: rig.addBone([side * BODY.shoulderSpread, chestRise, 0]),
        foreArm: rig.addBone([side * BODY.shoulderSpread, chestRise - BODY.upperArm, 0]),
        hand: rig.addBone([side * BODY.shoulderSpread, chestRise - REACH, 0]),
        thigh: rig.addBone([side * BODY.hipSpread, 0, 0]),
        shin: rig.addBone([side * BODY.hipSpread, -BODY.thigh, 0]),
        foot: rig.addBone([side * BODY.hipSpread, -BODY.thigh - BODY.shin, 0]),
      })),
    };
    addHead(rig, bones, look);
    addTorso(rig, bones, look);
    SIDES.forEach((side, i) => {
      addArm(rig, bones.sides[i], look, side);
      addLeg(rig, bones.sides[i], look, side);
    });

    /** Place a bone from a rotation. */
    function placeTurned(bone, position, rotation) {
      const { x, y, z } = work;
      x.copy(X_AXIS).applyQuaternion(rotation);
      y.copy(Y_AXIS).applyQuaternion(rotation);
      z.copy(Z_AXIS).applyQuaternion(rotation);
      rig.placeBone(bone, base, position, x, y, z);
    }

    /** Place a limb segment running from one point towards another, with its front or back facing outward. */
    function placeSegment(bone, from, to, facing) {
      const { x, y, z } = work;
      y.copy(from).sub(to).normalize();
      x.copy(y).cross(work.outward).multiplyScalar(facing).normalize();
      z.crossVectors(x, y);
      rig.placeBone(bone, base, from, x, y, z);
    }

    /** Bend a two-part limb from start to target, its middle joint pushed towards a direction. */
    function bendLimb(start, target, upper, lower, pole) {
      const { reach, outward, middle, end } = work;
      reach.copy(target).sub(start);
      const distance = clamp(reach.length(), Math.abs(upper - lower) + 0.02, upper + lower - 0.001);
      reach.normalize();
      const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
      outward.copy(pole).addScaledVector(reach, -pole.dot(reach)).normalize();
      middle
        .copy(start)
        .addScaledVector(reach, along)
        .addScaledVector(outward, Math.sqrt(Math.max(upper * upper - along * along, 0)));
      end.copy(start).addScaledVector(reach, distance);
    }

    /** Work out the torso, shoulders and middle of the head from the pose. */
    function solveTorso() {
      const { pitch, curve, twist, sway, hips } = pose;
      setLean(work.pelvis, pitch * 0.75, twist * 0.35, sway * 0.35);
      setLean(work.chest, pitch + curve, twist, sway);
      work.chestOrigin.set(0, BODY.waist, 0).applyQuaternion(work.pelvis).add(hips);
      for (let i = 0; i < 2; i++)
        shoulders[i]
          .set(SIDES[i] * BODY.shoulderSpread, BODY.shoulderRise, 0)
          .applyQuaternion(work.chest)
          .add(work.chestOrigin);
      work.neck.set(0, BODY.neckRise, 0).applyQuaternion(work.chest).add(work.chestOrigin);
      setLean(work.neckLean, (pitch + curve) * 0.6, twist * 0.8, sway * 0.8);
      headCentre.set(0, BODY.neck, 0.022).applyQuaternion(work.neckLean).add(work.neck);
    }

    /** Place one arm with its hand round the grip. */
    function solveArm({ grip, bar, elbow, wrist: chosen }, shoulder, { upperArm, foreArm, hand }) {
      const { back, wrist, middle, end, z } = work;
      if (chosen) back.copy(chosen);
      else {
        back.copy(shoulder).sub(grip).normalize();
        back.y += 0.15;
        back.addScaledVector(bar, -back.dot(bar)).normalize();
      }
      wrist.copy(grip).addScaledVector(back, BODY.grip);
      bendLimb(shoulder, wrist, BODY.upperArm, BODY.foreArm, elbow);
      placeSegment(upperArm, shoulder, middle, -1);
      placeSegment(foreArm, middle, end, -1);
      rig.placeBone(hand, base, end, bar, back, z.crossVectors(bar, back));
    }

    /** Place one leg with its shoe at the pitch and yaw asked for. */
    function solveLeg({ ankle, pitch, yaw, knee }, side, { thigh, shin, foot }) {
      const { hip, middle, end, x, y, z } = work;
      hip
        .set(side * BODY.hipSpread, 0, 0)
        .applyQuaternion(work.pelvis)
        .add(pose.hips);
      bendLimb(hip, ankle, BODY.thigh, BODY.shin, knee);
      placeSegment(thigh, hip, middle, 1);
      placeSegment(shin, middle, end, 1);
      const ahead = Math.cos(yaw);
      const aside = Math.sin(yaw);
      x.set(ahead, 0, -aside);
      y.set(-Math.sin(pitch) * aside, Math.cos(pitch), -Math.sin(pitch) * ahead);
      z.set(Math.cos(pitch) * aside, Math.sin(pitch), Math.cos(pitch) * ahead);
      rig.placeBone(foot, base, end, x, y, z);
    }

    /** Move every bone to match the pose. */
    function solve() {
      solveTorso();
      placeTurned(bones.pelvis, pose.hips, work.pelvis);
      placeTurned(bones.chest, work.chestOrigin, work.chest);
      setLean(work.gaze, -pose.tilt, pose.turn, pose.sway * 0.3);
      placeTurned(bones.head, headCentre, work.gaze);
      for (let i = 0; i < 2; i++) {
        solveArm(pose.hands[i], shoulders[i], bones.sides[i]);
        solveLeg(pose.feet[i], SIDES[i], bones.sides[i]);
      }
    }

    return { pose, shoulders, headCentre, bones, solveTorso, solve };
  }

  /* ---------- Standing people ---------- */

  const HEAD_NOTICE = { neck: 1.2, range: 1.9 };
  const sight = new THREE.Vector3();

  /** A slow drift between -1 and 1 that lingers at each end, different for each seed. */
  const drift = (time, seconds, seed) =>
    Math.tanh(
      2.2 * Math.sin((time / seconds) * Math.PI * 2 + seed) +
        0.7 * Math.sin((time / seconds) * 4.4 + seed * 3),
    );

  /**
   * Turn a person's head after the lifeboat while it is near and not behind them, and otherwise where they would look.
   * @param {object} person From addFigure, with inverse (from the craft's space into the figure's), scale, and gaze (null
   *   until first called) and interest, both kept up to date here along with distance in metres.
   * @param {THREE.Vector3} target The lifeboat, in the craft's space.
   * @param {{turn: number, tilt: number, range: number, dt: number}} rest Way they look when the boat is of no interest,
   *   how far up they look then, metres within which they notice the boat, and seconds since the last frame.
   */
  function watch(person, target, { turn: restTurn, tilt: restTilt, range, dt }) {
    const { pose, headCentre } = person;
    sight.copy(target).applyMatrix4(person.inverse).sub(headCentre);
    const bearing = Math.atan2(sight.x, sight.z);
    const flat = Math.hypot(sight.x, sight.z);
    person.distance = flat * person.scale;
    const isNoticed = person.distance < range && Math.abs(bearing) < HEAD_NOTICE.range;
    const interest = isNoticed ? 1 : 0;
    const turn = isNoticed ? clamp(bearing, -HEAD_NOTICE.neck, HEAD_NOTICE.neck) : restTurn;
    const tilt = isNoticed ? clamp(Math.atan2(sight.y, flat), -0.7, 0.2) : restTilt;
    if (person.gaze === null) {
      person.gaze = { turn, tilt };
      person.interest = interest;
    }
    const { damp } = THREE.MathUtils;
    person.gaze.turn = damp(person.gaze.turn, turn, 2.6, dt);
    person.gaze.tilt = damp(person.gaze.tilt, tilt, 2.6, dt);
    person.interest = damp(person.interest, interest, 2, dt);
    pose.turn = person.gaze.turn;
    pose.tilt = person.gaze.tilt;
  }

  /** Remember how a person stands, for shiftWeight. */
  function settle(person, { x = 0, y, z = 0, pitch = 0, curve = 0, sway = 0 }) {
    person.rest = { x, y, z, sway, curve };
    person.pose.pitch = pitch;
    person.pose.hips.set(x, y, z);
  }

  /** Rest a settled person's weight on one leg and then the other, with a slight sway of breathing. */
  function shiftWeight(person, time, seconds, seed) {
    const { pose, rest } = person;
    const lean = drift(time, seconds, seed);
    const breath = Math.sin(time * 1.5 + seed);
    pose.hips.set(rest.x + lean * 0.028, rest.y - 0.004 + 0.003 * breath, rest.z);
    pose.sway = rest.sway - lean * 0.045;
    pose.curve = rest.curve + breath * 0.007;
  }

  /** Turn a hand to hang from the wrist with its palm towards the body, given 0 for the left hand or 1 for the right. */
  function hangHand(hand, i) {
    (hand.wrist ??= new THREE.Vector3()).set(0, 1, 0);
    hand.bar.set(0, 0, -SIDES[i]);
  }

  /** Create a closed shape of one colour from [y, half width, half depth, centre z] rows, from top to bottom. */
  const shell = (rows, sides = 10) =>
    loft(
      rows.map(([y, rx, rz, z = 0]) => ({ y, rx, rz, z, color: 0xffffff })),
      sides,
    );

  return {
    createRig,
    addFigure,
    soleDepth,
    loft,
    shell,
    blob,
    limb,
    drift,
    watch,
    settle,
    shiftWeight,
    hangHand,
    SHIRT,
    BODY,
    REACH,
  };
})();
