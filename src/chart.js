/* The minimap: a window onto a bigger map of the river, following the boat. */

/**
 * Create the minimap.
 * @param {HTMLCanvasElement} canvas Where it is drawn.
 * @returns {{draw: Function, windowAt: Function, area: object, scale: number}} draw(boat, craft), to be called every frame; and for
 *   checks, windowAt(boat), which finds the left and top of the window in pixels of the whole map, the map's bounds in metres, and
 *   its pixels per metre.
 */
WeirPool.createChart = (canvas) => {
  const { world, util } = WeirPool;
  const SCALE = 1.2;
  const COLORS = {
    tidal: "#4f86a3",
    upper: "#33617c",
    weir: "#ffffff",
    pier: "#16303f",
    craft: "rgba(240, 236, 214, 0.75)",
    boat: "#ff4a12",
  };
  /** The part of the river that the window can show, in metres: everywhere the boat can go, and a view of what lies past it. */
  const area = { minX: -760, maxX: 146, minZ: -940, maxZ: 110 };
  const whole = drawWholeMap();
  const context = canvas.getContext("2d");

  /** Draw the water, the locks open to it, the weir and the pontoons, once. */
  function drawWholeMap() {
    const map = document.createElement("canvas");
    map.width = Math.round((area.maxX - area.minX) * SCALE);
    map.height = Math.round((area.maxZ - area.minZ) * SCALE);
    const pen = map.getContext("2d");
    const trace = (points) => {
      pen.beginPath();
      for (const [x, z] of points) pen.lineTo((x - area.minX) * SCALE, (z - area.minZ) * SCALE);
    };
    const stroke = (points, width, color) => {
      pen.lineWidth = width;
      pen.strokeStyle = color;
      trace(points);
      pen.stroke();
    };
    for (const [polygon, color] of [
      [world.tidalWater, COLORS.tidal],
      [world.downstreamWater, COLORS.tidal],
      [world.beyondWater, COLORS.tidal],
      [world.upperWater, COLORS.upper],
      ...world.tidalChambers.map(({ outline }) => [outline, COLORS.tidal]),
    ]) {
      pen.fillStyle = color;
      trace(polygon);
      pen.fill();
    }
    stroke([world.beyondWater[0], world.beyondWater[1]], 1.5, COLORS.tidal);
    stroke(seamAcross(world.downstreamWater, world.DOWNSTREAM_SEAM), 1.5, COLORS.tidal);
    stroke(world.weir, 4, COLORS.weir);
    const { MALLARD_PLACE, piers, downstreamPiers } = world;
    for (const pier of [...piers, ...downstreamPiers, MALLARD_PLACE.pontoon, MALLARD_PLACE.gangway])
      stroke(pier, 2.6, COLORS.pier);
    return map;
  }

  /** Find the two corners of an outline that lie on a line across the river. */
  function seamAcross(outline, seam) {
    return outline.filter(([, z]) => z === seam);
  }

  /** Find the window's left and top in the whole map: centred on the boat, but stopping at the map's edges. */
  function windowAt({ x, z }) {
    return {
      left: util.clamp((x - area.minX) * SCALE - canvas.width / 2, 0, whole.width - canvas.width),
      top: util.clamp((z - area.minZ) * SCALE - canvas.height / 2, 0, whole.height - canvas.height),
    };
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
    const place = (x, z) => [(x - area.minX) * SCALE - left, (z - area.minZ) * SCALE - top];
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(whole, -left, -top);
    drawCraft(craft, place);
    drawBoat(boat, place);
  }

  return { draw, windowAt, area, scale: SCALE };
};
