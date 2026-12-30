/**
 * List where herons stand, for createHerons. To have them somewhere else, add a roost here.
 * @returns {Array<{name: string, herons: number, perches: Array<{x: number, y: number, z: number}>}>} Each roost's name, how many
 *   herons share it, and the tops of its posts, with heights above the tidal river. A roost's perches should be in one reach.
 */
WeirPool.listHeronRoosts = () => {
  const { world, richmondBackChannel, richmondCrossings } = WeirPool;
  const { LOCK_POSTS, LOCK_ENTRANCE, LEVELS } = world;
  const [cornerX, cornerZ] = LOCK_ENTRANCE.cornerPost;
  /** Heights of the caps on the river posts, and of the quay's corner post above the ground, as src/lock-entrance.js builds them. */
  const [RIVER_POST_CAP, CORNER_POST_TOP] = [0.07, 1.7];
  return [
    {
      name: "teddington-lock",
      herons: 1,
      perches: [
        ...LOCK_POSTS.places.map(([x, z, top]) => ({ x, y: top + RIVER_POST_CAP, z })),
        { x: cornerX, y: LEVELS.ground + CORNER_POST_TOP, z: cornerZ },
      ],
    },
    { name: "corporation-island", herons: 2, perches: richmondBackChannel.perches },
    { name: "richmond-lock", herons: 2, perches: richmondCrossings.perches },
  ];
};
