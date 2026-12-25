/* The minimap: a window onto a bigger map of the river, following the boat. */

/**
 * Create the minimap.
 * @param {HTMLCanvasElement} canvas Where it is drawn.
 * @returns {{draw: Function, windowAt: Function, area: object, scale: number}} draw(boat, craft), to be called every frame; and for
 *   checks, windowAt(boat), which finds the left and top of the window in pixels of the whole map, the map's bounds in metres, and
 *   its pixels per metre.
 */
WeirPool.createChart = (canvas) => {
  const { world, util, reaches, tiles } = WeirPool;
  const SCALE = 1.2;
  const COLORS = {
    tidal: "#4f86a3",
    upper: "#33617c",
    weir: "#ffffff",
    pier: "#16303f",
    bridge: "#d8cfb4",
    craft: "rgba(240, 236, 214, 0.75)",
    boat: "#ff4a12",
  };
  const PIER_WIDTH = 2.6;
  /** Width of a line along a cut across the river, to hide the seam between the water on either side. */
  const SEAM_WIDTH = 1.5;
  /** Metres to show around a reach that does not say how much, enough for the boat to stay in the middle of the window. */
  const MARGIN = 200;
  /** How many windows wide and high the part of the map is that is kept drawn around the boat. */
  const SHEET_WINDOWS = 3;
  /** What the window can show, in metres: everywhere the boat can go, and a view of what lies past it. */
  const area = tiles.around(
    reaches.all().flatMap(({ bounds, chartArea = tiles.grow(bounds, MARGIN) }) => [
      [chartArea.minX, chartArea.minZ],
      [chartArea.maxX, chartArea.maxZ],
    ]),
  );
  const size = {
    width: Math.round((area.maxX - area.minX) * SCALE),
    height: Math.round((area.maxZ - area.minZ) * SCALE),
  };
  const context = canvas.getContext("2d");
  const sheet = document.createElement("canvas");
  sheet.width = Math.min(canvas.width * SHEET_WINDOWS, size.width);
  sheet.height = Math.min(canvas.height * SHEET_WINDOWS, size.height);
  const pen = sheet.getContext("2d");
  /** Where the sheet's left and top are in the whole map, in pixels, once it has been drawn. */
  let drawnAt = null;

  /** Begin a path through map positions on the sheet. */
  function trace(points) {
    pen.beginPath();
    for (const [x, z] of points) pen.lineTo((x - area.minX) * SCALE, (z - area.minZ) * SCALE);
  }

  /** Draw a line through map positions on the sheet, so many pixels wide. */
  function stroke(points, width, color) {
    pen.lineWidth = width;
    pen.strokeStyle = color;
    trace(points);
    pen.stroke();
  }

  /** Fill outlines on the sheet. */
  function fill(outlines, color) {
    pen.fillStyle = color;
    for (const outline of outlines) {
      trace(outline);
      pen.fill();
    }
  }

  /** Clear outlines from the sheet's water, to show land. */
  function clear(outlines) {
    pen.globalCompositeOperation = "destination-out";
    fill(outlines, "#000");
    pen.globalCompositeOperation = "source-over";
  }

  /**
   * Draw the water, the locks open to it, the weir, and the pontoons and bridges, on the part of the map that the sheet covers. Lakes
   * look like the upper river, as the boat cannot go there either.
   */
  function drawSheet() {
    const { MALLARD_PLACE, piers, downstreamPiers } = world;
    const lowerMaps = reaches.all().flatMap(({ map }) => map ?? []);
    const stub = lowerMaps[lowerMaps.length - 1]?.stub;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, sheet.width, sheet.height);
    pen.setTransform(1, 0, 0, 1, -drawnAt.left, -drawnAt.top);
    fill([world.tidalWater, world.downstreamWater, world.beyondWater], COLORS.tidal);
    fill([world.upperWater, ...lowerMaps.flatMap(({ lakes }) => lakes)], COLORS.upper);
    fill(
      world.tidalChambers.map(({ outline }) => outline),
      COLORS.tidal,
    );
    fill(
      lowerMaps.map(({ water }) => water),
      COLORS.tidal,
    );
    for (const seam of [
      world.beyondCut,
      ...lowerMaps.flatMap(({ cuts }) => cuts.map(({ points }) => points)),
      seamAcross(world.downstreamWater, world.DOWNSTREAM_SEAM),
    ])
      stroke(seam, SEAM_WIDTH, COLORS.tidal);
    clear([...lowerMaps, ...(stub ? [stub] : [])].flatMap(({ islands }) => islands));
    stroke(world.weir, 4, COLORS.weir);
    for (const pier of [...piers, ...downstreamPiers, MALLARD_PLACE.pontoon, MALLARD_PLACE.gangway])
      stroke(pier, PIER_WIDTH, COLORS.pier);
    for (const pier of lowerMaps.flatMap((map) => map.piers)) drawMappedPier(pier);
    for (const { points, over } of lowerMaps.flatMap(({ bridges }) => bridges))
      if (over === "river") stroke(points, PIER_WIDTH, COLORS.bridge);
  }

  /** Draw a pier of a lower reach: a line, or an area if it ends where it starts. */
  function drawMappedPier(pier) {
    const isArea = pier[0].every((value, axis) => value === pier[pier.length - 1][axis]);
    if (isArea) fill([pier], COLORS.pier);
    stroke(pier, isArea ? 1 : PIER_WIDTH, COLORS.pier);
  }

  /** Find the two corners of an outline that lie on a line across the river. */
  function seamAcross(outline, seam) {
    return outline.filter(([, z]) => z === seam);
  }

  /** Find the window's left and top in the whole map: centred on the boat, but stopping at the map's edges. */
  function windowAt({ x, z }) {
    return {
      left: util.clamp((x - area.minX) * SCALE - canvas.width / 2, 0, size.width - canvas.width),
      top: util.clamp((z - area.minZ) * SCALE - canvas.height / 2, 0, size.height - canvas.height),
    };
  }

  /** Redraw the sheet around the window if the window has reached the sheet's edge. */
  function coverWindow({ left, top }) {
    const isCovered =
      drawnAt &&
      left >= drawnAt.left &&
      top >= drawnAt.top &&
      left + canvas.width <= drawnAt.left + sheet.width &&
      top + canvas.height <= drawnAt.top + sheet.height;
    if (isCovered) return;
    const [aside, above] = [sheet.width - canvas.width, sheet.height - canvas.height];
    drawnAt = {
      left: util.clamp(Math.round(left - aside / 2), 0, size.width - sheet.width),
      top: util.clamp(Math.round(top - above / 2), 0, size.height - sheet.height),
    };
    drawSheet();
  }

  /** Mark the other craft with small, quiet dots. */
  function drawCraft(craft, place) {
    context.fillStyle = COLORS.craft;
    context.beginPath();
    for (const { isPresent, x, z, halfLength } of craft) {
      if (!isPresent) continue;
      const [across, down] = place(x, z);
      const radius = halfLength > 10 ? 4.5 : 3;
      context.moveTo(across + radius, down);
      context.arc(across, down, radius, 0, Math.PI * 2);
    }
    context.fill();
  }

  /** Draw the lifeboat as an arrow pointing the way it heads. */
  function drawBoat(boat, place) {
    context.save();
    context.translate(...place(boat.x, boat.z));
    context.rotate(Math.PI - boat.heading);
    context.fillStyle = COLORS.boat;
    context.strokeStyle = "#fff";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(8, 9);
    context.lineTo(-8, 9);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  /**
   * Draw the window for this frame.
   * @param {{x: number, z: number, heading: number}} boat The lifeboat.
   * @param {Array<{isPresent: boolean, x: number, z: number, halfLength: number}>} craft Everyone else afloat.
   */
  function draw(boat, craft) {
    const { left, top } = windowAt(boat);
    coverWindow({ left, top });
    const place = (x, z) => [(x - area.minX) * SCALE - left, (z - area.minZ) * SCALE - top];
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(sheet, drawnAt.left - left, drawnAt.top - top);
    drawCraft(craft, place);
    drawBoat(boat, place);
  }

  return { draw, windowAt, area, scale: SCALE };
};
