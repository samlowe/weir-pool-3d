"""Sample terrain heights and hillside buildings of Richmond Hill into src/map-data/richmond-hill.js.

Only needed when refreshing the hill. Download the two terrain tiles and an OpenStreetMap extract into a folder outside the
repository, then run the script on that folder's files:

    curl -o tiles/t_8178_5451.png https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/8178/5451.png
    curl -o tiles/t_8178_5452.png https://s3.amazonaws.com/elevation-tiles-prod/terrarium/14/8178/5452.png
    curl -o hill.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3035,51.4460,-0.2938,51.4571"
    python3 tools/build_hill_data.py tiles hill.osm src/map-data/richmond-hill.js

Several OpenStreetMap extracts may be given. The tiles are Terrarium PNGs of the Terrain Tiles dataset, whose UK heights draw on
the Environment Agency's LIDAR terrain model. Heights are smoothed to take out what trees and roofs leave in them, then set
so that the valley floor is the game's flat ground. Output coordinates are those of tools/build_map_data.py.
"""

import json
import math
import sys
from pathlib import Path

from PIL import Image

from build_map_data import METRES_PER_LAT, METRES_PER_LON, ORIGIN_LAT, ORIGIN_LON, read_ways

ZOOM = 14
TILE_PIXELS = 256
BOUNDS = {"minX": 1160, "maxX": 1800, "minZ": -3000, "maxZ": -1800}
STEP = 20
SMOOTHING_SIGMA = 9
SMOOTHING_SPACING = 4.5
SMOOTHING_REACH = 4
VALLEY_FLOOR = 5.5
# Petersham Road and the western edge of Petersham Common, at the foot of the hill, as (z, x) from north to south.
FOOT_LINE = (
    (-3000, 1085), (-2938, 1133), (-2831, 1157), (-2742, 1188), (-2692, 1200), (-2636, 1213), (-2587, 1223),
    (-2541, 1236), (-2480, 1259), (-2434, 1284), (-2374, 1322), (-2338, 1336), (-2283, 1360), (-2253, 1381),
    (-2150, 1400), (-2080, 1420), (-1950, 1440), (-1800, 1450),
)
# Richmond Hill, the road along the top, as (z, x) from north to south.
CREST_ROAD = (
    (-3000, 1145), (-2936, 1210), (-2842, 1310), (-2760, 1360), (-2691, 1400), (-2586, 1440), (-2498, 1474),
    (-2403, 1540), (-2328, 1588), (-2250, 1632), (-1800, 1650),
)
# Metres behind the road past which the houses cannot be seen from the river, except where the town comes down the slope.
SEEN_PAST_ROAD = 45
# A tall block well behind the road that shows over the roofs in front of it.
SEEN_FROM_AFAR = ("477729142",)
TOWN_LIMIT = 1320
FOOT_SETBACK = 6
FOOT_RAMP = 34
NORTH_RAMP = 60
SOUTH_RAMP = 80
STAR_AND_GARTER = "24864723"
# Drawn by other modules: the Star and Garter by src/star-and-garter.js, Lansdowne Terrace by src/richmond-boathouses.js.
DRAWN_ELSEWHERE = (STAR_AND_GARTER, "91044505")
SIMPLIFY_TOLERANCE = 1.2
RAISED = 0.5
WOODS = ("43632080", "487954308", "982660192", "669477069", "669477071", "191055770", "330371338")
GARDENS = ("4799493",)
MEADOW_GRASS = ("4799491",)
CREDIT = "\u00a9 Environment Agency copyright and/or database right 2015. All rights reserved."


def smoothstep(low, high, value):
    """Ease from 0 at low to 1 at high."""
    share = min(max((value - low) / (high - low), 0), 1)
    return share * share * (3 - 2 * share)


class Terrain:
    """Heights above sea level read from a folder of Terrarium tiles."""

    def __init__(self, folder):
        """Keep the folder whose tiles are named t_<x>_<y>.png."""
        self.folder = Path(folder)
        self.tiles = {}

    def pixel(self, column, row):
        """Read the height in metres of one pixel of the world's tile grid."""
        key = (column // TILE_PIXELS, row // TILE_PIXELS)
        if key not in self.tiles:
            self.tiles[key] = Image.open(self.folder / f"t_{key[0]}_{key[1]}.png").convert("RGB")
        red, green, blue = self.tiles[key].getpixel((column % TILE_PIXELS, row % TILE_PIXELS))
        return red * 256 + green + blue / 256 - 32768

    def height(self, x, z):
        """Interpolate the height at a point of the game's map."""
        latitude = ORIGIN_LAT - z / METRES_PER_LAT
        longitude = ORIGIN_LON + x / METRES_PER_LON
        size = 2**ZOOM * TILE_PIXELS
        across = (longitude + 180) / 360 * size - 0.5
        down = (1 - math.asinh(math.tan(math.radians(latitude))) / math.pi) / 2 * size - 0.5
        column, row = int(across), int(down)
        right, below = across - column, down - row
        upper = self.pixel(column, row) * (1 - right) + self.pixel(column + 1, row) * right
        lower = self.pixel(column, row + 1) * (1 - right) + self.pixel(column + 1, row + 1) * right
        return upper * (1 - below) + lower * below

    def smoothed(self, x, z):
        """Average the heights about a point with Gaussian weights."""
        total = weights = 0
        for i in range(-SMOOTHING_REACH, SMOOTHING_REACH + 1):
            for j in range(-SMOOTHING_REACH, SMOOTHING_REACH + 1):
                dx, dz = i * SMOOTHING_SPACING, j * SMOOTHING_SPACING
                weight = math.exp(-(dx * dx + dz * dz) / (2 * SMOOTHING_SIGMA**2))
                total += weight * self.height(x + dx, z + dz)
                weights += weight
        return total / weights


def x_along(line, z):
    """Find the x of a north to south line of (z, x) points at a given z."""
    for (z0, x0), (z1, x1) in zip(line, line[1:]):
        if z <= z1:
            return x0 + (x1 - x0) * min(max((z - z0) / (z1 - z0), 0), 1)
    return line[-1][1]


def rise_at(terrain, x, z):
    """Find how many metres the hill stands over the flat ground, fading out at its foot and at both ends."""
    fade = (
        smoothstep(FOOT_SETBACK, FOOT_SETBACK + FOOT_RAMP, x - x_along(FOOT_LINE, z))
        * smoothstep(0, NORTH_RAMP, z - BOUNDS["minZ"])
        * smoothstep(0, SOUTH_RAMP, BOUNDS["maxZ"] - z)
    )
    return max(terrain.smoothed(x, z) - VALLEY_FLOOR, 0) * fade if fade else 0


def sample_grid(terrain):
    """Sample the rise on the grid, row by row from north to south, in decimetres."""
    columns = (BOUNDS["maxX"] - BOUNDS["minX"]) // STEP + 1
    rows = (BOUNDS["maxZ"] - BOUNDS["minZ"]) // STEP + 1
    heights = [
        round(rise_at(terrain, BOUNDS["minX"] + i * STEP, BOUNDS["minZ"] + j * STEP) * 10)
        for j in range(rows)
        for i in range(columns)
    ]
    return columns, rows, heights


def simplify(points, tolerance):
    """Thin an open line by the Douglas-Peucker method."""
    if len(points) < 3:
        return points
    (ax, az), (bx, bz) = points[0], points[-1]
    length = math.hypot(bx - ax, bz - az)

    def aside(point):
        if not length:
            return math.hypot(point[0] - ax, point[1] - az)
        return abs((bx - ax) * (az - point[1]) - (ax - point[0]) * (bz - az)) / length

    worst = max(range(1, len(points) - 1), key=lambda i: aside(points[i]))
    if aside(points[worst]) <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[: worst + 1], tolerance)[:-1] + simplify(points[worst:], tolerance)


def outline_of(points):
    """Thin a closed way into a ring without its repeated last point."""
    ring = points[:-1] if points[0] == points[-1] else points
    far = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    halves = (ring[: far + 1], ring[far:] + ring[:1])
    return [point for half in halves for point in simplify(half, SIMPLIFY_TOLERANCE)[:-1]]


def flatten(points):
    """List the coordinates of points one after another, in whole decimetres turned back into metres."""
    return [round(value, 1) for point in points for value in point]


def is_on_hill(terrain, points):
    """Tell whether any corner of a footprint stands on raised ground."""
    return any(rise_at(terrain, x, z) > RAISED for x, z in points)


def hill_buildings(terrain, ways):
    """List the buildings on the hill that can be seen from the river and that no other module draws."""
    found = []
    for way_id, (points, tags) in sorted(ways.items(), key=lambda item: int(item[0])):
        if "building" not in tags or way_id in DRAWN_ELSEWHERE or len(points) < 4:
            continue
        x, z = (sum(axis) / len(points) for axis in zip(*points))
        eastern_limit = max(TOWN_LIMIT, x_along(CREST_ROAD, z) + SEEN_PAST_ROAD)
        is_near = x <= eastern_limit or way_id in SEEN_FROM_AFAR
        within = BOUNDS["minX"] <= x and is_near and BOUNDS["minZ"] <= z <= BOUNDS["maxZ"]
        if not within or not is_on_hill(terrain, points):
            continue
        building = {"id": way_id, "points": flatten(outline_of(points))}
        levels = tags.get("building:levels", "")
        if levels.isdigit():
            building["levels"] = int(levels)
        found.append(building)
    return found


def outlines(ways, way_ids):
    """List the outlines of some mapped areas."""
    return [flatten(outline_of(ways[way_id][0])) for way_id in way_ids if way_id in ways]


def main(tile_folder, sources, destination):
    """Write the JavaScript data file from the tiles and the OpenStreetMap extracts."""
    terrain = Terrain(tile_folder)
    ways = read_ways(sources)
    columns, rows, heights = sample_grid(terrain)
    data = {
        "minX": BOUNDS["minX"],
        "minZ": BOUNDS["minZ"],
        "step": STEP,
        "columns": columns,
        "rows": rows,
        "heights": heights,
        "woods": outlines(ways, WOODS),
        "gardens": outlines(ways, GARDENS),
        "grass": outlines(ways, MEADOW_GRASS),
        "buildings": hill_buildings(terrain, ways),
    }
    body = json.dumps(data, separators=(",", ":"))
    Path(destination).write_text(
        "// Generated by tools/build_hill_data.py. Map data (c) OpenStreetMap contributors, ODbL.\n"
        f"// Terrain Tiles heights, UK data: {CREDIT}\n"
        "window.WeirPool = window.WeirPool || {};\n"
        f"WeirPool.RICHMOND_HILL_DATA = {body};\n",
        encoding="utf-8",
    )
    print(f"{columns} x {rows} heights, {len(data['buildings'])} buildings, {Path(destination).stat().st_size} bytes")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:-1], sys.argv[-1])
