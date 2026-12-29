/*
 * The river side of Radnor House School's grounds: the green playing terrace, the fenced gate at its upstream end, and the landing
 * stage between two pale piles. After the slideshow photograph on radnor-twickenham.org, taken from the air. Bushes hide how the gate
 * is joined to the stage there, so the steps through the river wall are made up to fit the gap between them.
 */
WeirPool.radnorSchoolGrounds = (() => {
  const { world, util, radnorMoorings } = WeirPool;
  const { SCHOOL, SCHOOL_STAGE: STAGE, bySchool, outlineByStageWall } = radnorMoorings;
  const { ground: GROUND } = world.LEVELS;
  const { span: STEPS, depth: STEPS_DEPTH } = STAGE.steps;

  /** Height of the stage's deck above the river. */
  const DECK_LEVEL = 0.45;
  /** The bare ground at the head of the steps, and the pen behind it, as metres along the river wall and back from it. */
  const LANDING = { span: [-0.3, 4], reach: [STEPS_DEPTH, 4] };
  const PEN = { span: [-0.6, 4.4], reach: [4, 7.4] };
  /** The gate in the side of the pen that faces the river, in metres along the wall. */
  const GATE = [0.9, 2.3];

  const COLOR = {
    deck: 0xa4593f,
    frame: 0x74777a,
    float: 0x3b3d3e,
    pile: 0xd6c9a2,
    earth: 0xb39a78,
    step: 0xb5ad9b,
    riser: 0x5f594e,
    rail: 0x5d6367,
    fence: 0x2f6a55,
    mesh: 0x4d8a74,
    buoy: 0xf0441c,
    coping: 0xc9b083,
    gardenWall: 0xb99a6c,
    furniture: 0x2b2d30,
  };

  /** The artificial grass between the school and the bushes on its river wall. */
  const PLAYING_TERRACE = [
    [-12.4, -8.6],
    [-12.4, -20.6],
    [-9.6, -22.6],
    [44.6, -14.6],
    [44.6, -8.6],
  ].map(([u, v]) => bySchool(u, v));

  /** What is cut out of the ground for the steps down to the stage. */
  const STEPS_CUT = outlineByStageWall(STEPS, [-0.3, STEPS_DEPTH]);

  /** The way from the gate to the stage, which bushes are kept out of. */
  const WAY_DOWN = outlineByStageWall([STEPS[0] - 0.9, STEPS[1] + 0.9], [-2.5, PEN.reach[1]]);
  const PEN_OUTLINE = outlineByStageWall(PEN.span, [LANDING.reach[0] + 0.6, PEN.reach[1]]);

  /** Tell whether a plant would stand on the way down to the stage or in the pen above it. */
  const isKeptOpen = ({ x, z }) =>
    [WAY_DOWN, PEN_OUTLINE].some((outline) => util.pointInPolygon(x, z, outline));

  /**
   * Open the river wall where the steps go through it, and wall the sides of the opening.
   * @param {Array<[number[], number[], number]>} stretches The whole wall, as for marinersEntrance.buildWalls.
   * @returns {Array<[number[], number[], number]>} The wall with its opening.
   */
  function openWallForSteps(stretches) {
    const [upstream, downstream, inlandDownstream, inlandUpstream] = outlineByStageWall(STEPS, [
      0,
      STEPS_DEPTH,
    ]);
    const isStageWall = ([[x, z]]) => x === STAGE.origin[0] && z === STAGE.origin[1];
    return stretches.flatMap((stretch) => {
      if (!isStageWall(stretch)) return [stretch];
      const [from, to, top] = stretch;
      return [
        [from, upstream, top],
        [upstream, downstream, DECK_LEVEL - 0.1],
        [downstream, to, top],
        [inlandUpstream, upstream, top],
        [downstream, inlandDownstream, top],
        [inlandDownstream, inlandUpstream, top],
      ];
    });
  }

  /**
   * Build the grounds into a kit that is shared with others, so that they are drawn together.
   * @param {object} kit From createBuildingKit, before its meshes are added.
   */
  function addTo(kit) {
    const { surfaces, createFrame, createWall, wallsOf } = kit;
    const { addMass, addBar, addBrace, addPicnicTable } = kit;
    const { plain, render, brick, timber } = surfaces;
    const byWall = createFrame(STAGE.origin, STAGE.along);
    const bySchoolFront = createFrame(SCHOOL.origin, SCHOOL.along);
    const deck = DECK_LEVEL - GROUND;

    /** Float the red deck in its grey frame between two tall piles. */
    function addStage() {
      const [[from, to], [far, near]] = [STAGE.span, STAGE.reach];
      addMass(byWall, [from, to, far, near], [deck - 0.3, deck - 0.04], plain, COLOR.frame);
      const planks = [from + 0.35, to - 0.35, far + 0.12, near - 0.12];
      addMass(byWall, planks, [deck - 0.05, deck], timber, COLOR.deck);
      for (const s of [from + 0.3, (from + to) / 2 - 0.7, to - 1.7]) {
        const float = [s, s + 1.4, far + 0.15, near - 0.15];
        addMass(byWall, float, [deck - 0.75, deck - 0.3], plain, COLOR.float);
      }
      for (const s of [from, to]) {
        const pile = [s - 0.17, s + 0.17, far - 0.36, far - 0.02];
        addMass(byWall, pile, [-GROUND - 1.5, 2.2], render, COLOR.pile);
        addMass(
          byWall,
          [s - 0.24, s + 0.24, far - 0.43, far + 0.1],
          [deck - 0.2, deck],
          plain,
          COLOR.frame,
        );
      }
    }

    /** Lead steps down through the wall to the stage, with a handrail on each side. */
    function addSteps() {
      const count = 7;
      const rise = -deck / count;
      const tread = STEPS_DEPTH / (count - 1);
      for (let i = 0; i < count - 1; i++) {
        const rect = [...STEPS, i * tread, STEPS_DEPTH];
        const top = deck + (i + 1) * rise;
        addMass(byWall, rect, [top - rise - 0.02, top - 0.07], render, COLOR.riser);
        addMass(byWall, rect, [top - 0.07, top], plain, COLOR.step);
      }
      addMass(byWall, [...STEPS, STAGE.reach[1], 0.02], [deck - 0.1, deck], plain, COLOR.frame);
      for (const s of [STEPS[0] + 0.06, STEPS[1] - 0.06]) {
        const side = createWall(byWall, [s, 0], [s, STEPS_DEPTH]);
        addBrace(side, [0, deck + rise + 0.95], [STEPS_DEPTH, 0.95], COLOR.rail, 0.06);
        for (const share of [0.02, 0.5, 0.98]) {
          const [at, foot] = [share * STEPS_DEPTH, (deck + rise) * (1 - share)];
          addBar(
            side,
            [at - 0.03, at + 0.03],
            [foot - 0.1, foot + 0.95],
            [-0.03, 0.03],
            COLOR.rail,
          );
        }
      }
      addMass(byWall, [...LANDING.span, ...LANDING.reach], [-0.1, 0.05], render, COLOR.earth);
    }

    /** Fence the pen behind the steps in green mesh between taller posts, with a way in from the terrace and a gate to the river. */
    function addPen() {
      const { front, back, left, right } = wallsOf(byWall, [...PEN.span, ...PEN.reach]);
      const gate = GATE.map((s) => s - PEN.span[0]);
      const spansOf = new Map([
        [front, [[0, gate[0]], gate, [gate[1], front.length]]],
        [
          back,
          [
            [0, 1.7],
            [3.1, back.length],
          ],
        ],
        [left, [[0, left.length]]],
        [right, [[0, right.length]]],
      ]);
      for (const [wall, spans] of spansOf)
        for (const [from, to] of spans) {
          addBar(wall, [from, to], [0.1, 1.25], [-0.015, 0.015], COLOR.mesh);
          for (const y of [0.1, 1.25])
            addBar(wall, [from, to], [y - 0.03, y + 0.03], [-0.035, 0.035], COLOR.fence);
          const bays = Math.max(1, Math.round((to - from) / 1.2));
          for (let i = 0; i <= bays; i++) {
            const s = from + ((to - from) * i) / bays;
            addBar(wall, [s - 0.05, s + 0.05], [0, 1.75], [-0.05, 0.05], COLOR.fence);
          }
        }
      const post = GATE[0] - 0.5 - PEN.span[0];
      addBar(front, [post - 0.04, post + 0.04], [0, 1.5], [0.1, 0.18], COLOR.pile);
      addBar(front, [post - 0.33, post + 0.33], [0.75, 1.5], [0.18, 0.3], COLOR.buoy);
    }

    /** Part the terrace from the garden upstream with a sloping stone wall that starts from a tall pier. */
    function addSideWall() {
      const wall = createWall(bySchoolFront, [-12.7, -8.4], [-12.7, -21]);
      const steps = 5;
      const step = wall.length / steps;
      for (let i = 0; i < steps; i++) {
        const top = 1.9 - i * 0.22;
        const span = [i * step, (i + 1) * step];
        addBar(wall, span, [-0.3, top], [-0.18, 0.18], COLOR.gardenWall, brick);
        addBar(wall, span, [top, top + 0.1], [-0.24, 0.24], COLOR.coping);
      }
      addBar(wall, [-0.35, 0.35], [-0.3, 2.7], [-0.35, 0.35], COLOR.gardenWall, brick);
      addBar(wall, [-0.45, 0.45], [2.7, 2.9], [-0.45, 0.45], COLOR.coping);
    }

    /** Set out dark benches along the foot of the river block, and tables on the grass before the veranda. */
    function addFurniture() {
      for (let u = 24.8; u < 41; u += 2.9) {
        addMass(bySchoolFront, [u, u + 2.3, -12.5, -11.95], [0.38, 0.46], plain, COLOR.furniture);
        addMass(bySchoolFront, [u, u + 2.3, -12.02, -11.92], [0.46, 0.95], plain, COLOR.furniture);
        for (const end of [u + 0.1, u + 2.1])
          addMass(
            bySchoolFront,
            [end, end + 0.1, -12.45, -11.95],
            [0, 0.4],
            plain,
            COLOR.furniture,
          );
      }
      for (const place of [
        [15.5, -11.6],
        [18.4, -11.3],
      ])
        addPicnicTable(bySchoolFront, place, COLOR.furniture);
    }

    addStage();
    addSteps();
    addPen();
    addSideWall();
    addFurniture();
  }

  return { PLAYING_TERRACE, STEPS_CUT, isKeptOpen, openWallForSteps, addTo };
})();
