/*
 * Orleans House's Octagon, a garden pavilion of the 1720s, on its outline in OpenStreetMap. No photograph was to hand: that it is of
 * red-brown brick with pale stone, tall round-headed windows, a parapet and a shallow roof is general knowledge, and its heights, the
 * widths of its windows and the shapes of its mouldings are made up. It stands far back among trees, so little is modelled.
 */

/**
 * Build the Octagon.
 * @param {object} kit From createBuildingKit.
 */
WeirPool.addOrleansOctagon = (kit) => {
  const { surfaces, createFrame, createWall, clad, cladStrip, addPanel, addBar, archOf } = kit;
  const { addPatch } = kit;
  const { plain } = surfaces;
  const MIDDLE = [67.6, -1930.2];
  /** Metres from the middle to the corners, the parapet's top, and the middle of the roof. */
  const [RADIUS, PARAPET, CROWN] = [5.35, 11, 13.2];
  const [BRICK, STONE, PALE, GLASS, LEAD, DOOR] = [
    0x80503d, 0xcfc4ab, 0xe0d8c4, 0x39434a, 0x767c80, 0xe9e6dc,
  ];
  /** Sides with no openings in view, counting from the one that faces the river towards the right of whoever faces it. */
  const HIDDEN = [3, 4, 5];
  const frame = createFrame(MIDDLE, [1, 0]);

  /** Find the [u, v] of a corner, counted from the left end of the side facing the river. */
  const cornerAt = (i, radius = RADIUS) => {
    const angle = ((i * 2 - 5) * Math.PI) / 8;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius];
  };

  /** Build a tall window with a round head and a keystone, or the door, in the middle of a wall. */
  function addOpeningIn(wall, isDoor) {
    const middle = wall.length / 2;
    const [foot, width, height] = isDoor ? [0.4, 1.7, 5.6] : [1.7, 1.6, 4.7];
    clad(wall, archOf(middle, foot - 0.15, width + 0.6, height + 0.42), plain, PALE, 0.08);
    clad(wall, archOf(middle, foot, width, height), plain, GLASS, 0.14);
    for (const across of [-0.27, 0.27])
      addPatch(wall, [middle + across - 0.03, foot, 0.06, height - 0.12], plain, DOOR, 0.19);
    for (let y = foot + 0.75; y < foot + height - 0.5; y += 0.75)
      addPatch(wall, [middle - width / 2, y, width, 0.06], plain, DOOR, 0.19);
    addBar(
      wall,
      [middle - 0.2, middle + 0.2],
      [foot + height, foot + height + 0.6],
      [0, 0.25],
      PALE,
    );
    if (isDoor) addPatch(wall, [middle - 0.75, foot, 1.5, 2.6], plain, DOOR, 0.23);
    else addBar(wall, [middle - 1.15, middle + 1.15], [foot - 0.35, foot - 0.12], [0, 0.25], PALE);
  }

  /** Build one side with its corner strips, plinth, bands and parapet, and its opening if it can be seen. */
  function addSide(i) {
    const wall = createWall(frame, cornerAt(i), cornerAt(i + 1));
    const { length } = wall;
    cladStrip(wall, [0, PARAPET], plain, BRICK);
    for (const [low, high, out, color] of [
      [0, 0.6, 0.12, STONE],
      [7.5, 7.75, 0.12, STONE],
      [9.45, 9.75, 0.22, STONE],
      [9.75, 9.98, 0.42, PALE],
      [PARAPET - 0.2, PARAPET + 0.04, 0.14, PALE],
    ])
      addBar(wall, [-out * 0.41, length + out * 0.41], [low, high], [-0.35, out], color);
    for (const from of [0, length - 0.36])
      addPatch(wall, [from, 0.6, 0.36, 8.85], plain, STONE, 0.07);
    if (HIDDEN.includes(i)) return;
    addOpeningIn(wall, i === 0);
    addPatch(wall, [length / 2 - 0.62, 8.05, 1.24, 1.05], plain, PALE, 0.08);
    addPatch(wall, [length / 2 - 0.48, 8.18, 0.96, 0.78], plain, GLASS, 0.14);
  }

  for (let i = 0; i < 8; i++) {
    addSide(i);
    const [left, right] = [cornerAt(i, RADIUS - 0.3), cornerAt(i + 1, RADIUS - 0.3)];
    addPanel(
      plain,
      [
        frame.at(left[0], PARAPET - 0.6, left[1]),
        frame.at(right[0], PARAPET - 0.6, right[1]),
        frame.at(0, CROWN, 0),
      ],
      [
        [0, 0],
        [1, 0],
        [0, 1],
      ],
      LEAD,
    );
  }
};
