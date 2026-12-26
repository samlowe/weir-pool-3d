/* The string of craft and vacant buoys off the Middlesex bank, placed by eye from the view upstream from River Lane. */
WeirPool.petershamMoorings = (() => {
  const { besideLine, outlinesOf } = WeirPool.moorings;
  const line = [
    [726, -2049],
    [797.6, -2090.8],
    [821.2, -2109.5],
    [869.7, -2158.6],
    [892.7, -2181.4],
  ];
  const boats = [
    [5, 7, 1],
    [37, 8, 2],
    [66, 6.2, 0],
    [94, 8.6, 4],
    [112, 7.5, 1],
    [127, 6, 3],
  ].map(([along, length, style]) => ({
    ...besideLine(line, along, 12, length),
    style,
  }));
  const buoys = [145, 162, 182].map((along) => besideLine(line, along, 12, 0.45));
  /** Include the hulls in the clearance field as well as drawing them on the river. */
  function draw({ context, trace }) {
    context.fillStyle = "#000";
    for (const outline of outlinesOf(boats, [])) {
      trace(outline);
      context.fill();
    }
  }
  return { boats, buoys, draw };
})();
