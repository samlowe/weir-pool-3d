"""Convert an OpenStreetMap extract of Teddington Weir into src/map-data.js.

Only needed when refreshing the map. Download the extract, then run:

    curl -o map.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3270,51.4270,-0.3130,51.4330"
    curl -o downstream.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3310,51.4295,-0.3258,51.4356"
    curl -o mallard.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3345,51.4330,-0.3225,51.4415"
    python3 tools/build_map_data.py map.osm downstream.osm mallard.osm src/map-data.js

The last extract covers the reach past Mallard Place, which is written separately, as downstream. The rest comes only from
the first two, so its lists keep their contents and order: planting and buildings are drawn from seeded random numbers, and
an entry added in the middle would reshuffle everything after it.

Output coordinates are metres from ORIGIN: x is east and z is south.
"""

import json
import math
import sys
import xml.etree.ElementTree as ET

ORIGIN_LAT, ORIGIN_LON = 51.43, -0.32
METRES_PER_LAT = 111200
METRES_PER_LON = 111320 * math.cos(math.radians(ORIGIN_LAT))
CORE_BOUNDS = {"minX": -760, "maxX": 420, "minZ": -620, "maxZ": 420}
BOUNDS = {**CORE_BOUNDS, "minZ": -860}
DOWNSTREAM_BOUNDS = {**BOUNDS, "maxZ": CORE_BOUNDS["minZ"]}
BEYOND_BOUNDS = {"minX": -1000, "maxX": 420, "minZ": -1480, "maxZ": BOUNDS["minZ"]}
BUILDING_RIVER_LIMIT = 150
BEYOND_DETAIL = 4

TIDAL_WATER = "506027492"
UPPER_WATER = "605903183"
LAUNCH_LOCK = "605903188"
BARGE_LOCK = "605903184"
SKIFF_LOCK = "605903196"
WEIR = "26455777"
SUSPENSION_BRIDGE = "45406094"
GIRDER_BRIDGE = "363151027"
WHARF_GANGWAY = "44648175"
BOATHOUSE_GANGWAY = "143827696"
ISLAND_GANGWAY = "128728099"
LIFEBOAT_STATION = "848908390"
MALLARD_PONTOON = "143827711"
MALLARD_GANGWAY = "143827708"
MALLARD_POOL = "859656673"
MALLARD_BUILDINGS = ("813719201", "813726273", "813726274")
LANDMARKS = {
    "813719183": "wharf",
    "813714831": "boathouse",
    "848908372": "flyingCloud",
    "492147577": "anglers",
    "813714832": "quayWest",
    "492147589": "tideEnd",
    "492147594": "ferryRoadTerrace",
    "492147596": "ferryRoadTerrace",
    "492147598": "ferryRoadTerrace",
    "705465657": "riversideFlats",
    "705465658": "riversideFlats",
    "705465659": "riversideFlats",
    "705465660": "riversideFlats",
    "848908384": "wharfBoathouse",
    "813719184": "fairmileHouse",
    "813719185": "admiralHouse",
    "813719186": "regattaHouse",
    "813719187": "fairwaterHouse",
    "813714833": "duncombeHouse",
    "813719181": "bowaterHouse",
    "813719182": "fevershamHouse",
    "813719188": "marlowHouse",
    "813719189": "twickenhamRoad36",
    "813719190": "winterHouse",
    "813719191": "twickenhamRoad44",
    "813719192": "twickenhamRoad42",
    "813719193": "twickenhamRoad40",
    "813719194": "stoneyDeep",
    "813719195": "stoneyDeep",
    "813719200": "kingfisherLodge",
    "47836801": "lockKeepers",
    "1411621614": "lockHut",
}


def project(node):
    """Project an OSM node onto the local metre grid."""
    x = (float(node.get("lon")) - ORIGIN_LON) * METRES_PER_LON
    z = -(float(node.get("lat")) - ORIGIN_LAT) * METRES_PER_LAT
    return x, z


def clip(points, axis, limit, keep_below):
    """Clip a polygon against one axis-aligned line (Sutherland-Hodgman)."""

    def inside(point):
        return point[axis] <= limit if keep_below else point[axis] >= limit

    clipped = []
    for index, current in enumerate(points):
        previous = points[index - 1]
        if inside(current) != inside(previous):
            t = (limit - previous[axis]) / (current[axis] - previous[axis])
            clipped.append(tuple(previous[i] + t * (current[i] - previous[i]) for i in (0, 1)))
        if inside(current):
            clipped.append(current)
    return clipped


def clip_to_bounds(points, bounds):
    """Clip a polygon to a rectangle of the map."""
    for axis, limit, keep_below in (
        (0, bounds["minX"], False),
        (0, bounds["maxX"], True),
        (1, bounds["minZ"], False),
        (1, bounds["maxZ"], True),
    ):
        points = clip(points, axis, limit, keep_below)
        if not points:
            return []
    return points


def flat(points):
    """Flatten points to a compact list of decimetre-rounded numbers."""
    return [round(value, 1) for point in points for value in point]


def open_ring(points):
    """Drop the repeated closing point of a ring."""
    return points[:-1] if points[0] == points[-1] else points


def distance_to_river(points, river):
    """Return the approximate distance between a footprint and the river outline."""
    x, z = (sum(p[i] for p in points) / len(points) for i in (0, 1))
    return min(math.dist((x, z), vertex) for vertex in river)


def densify(points, spacing=10):
    """Insert intermediate points so vertex distances approximate edge distances."""
    result = []
    for index, end in enumerate(points):
        start = points[index - 1]
        steps = max(1, int(math.dist(start, end) // spacing))
        result += [tuple(start[i] + (end[i] - start[i]) * s / steps for i in (0, 1)) for s in range(steps)]
    return result


def simplify(points, tolerance):
    """Drop points of a line that lie within a tolerance of the line without them (Douglas-Peucker)."""
    if len(points) < 3:
        return points
    (ax, az), (bx, bz) = points[0], points[-1]
    length = math.dist(points[0], points[-1]) or 1e-9
    offsets = [abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / length for x, z in points]
    furthest = max(range(len(points)), key=offsets.__getitem__)
    if offsets[furthest] <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[: furthest + 1], tolerance)[:-1] + simplify(points[furthest:], tolerance)


def is_within(points, bounds):
    """Tell whether any point lies inside a rectangle of the map."""
    return any(bounds["minX"] < x < bounds["maxX"] and bounds["minZ"] < z < bounds["maxZ"] for x, z in points)


def describe_path(points, tags):
    """Describe a path or road by its centre line."""
    return {"road": tags["highway"] not in ("footway", "path", "steps", "cycleway"), "points": flat(points)}


def simplify_ring(points, tolerance):
    """Simplify a ring, keeping the corners where it was cut at its north and south ends."""
    ends = [min(z for _, z in points), max(z for _, z in points)]
    start = next(i for i, (_, z) in enumerate(points) if z == ends[1] and points[i - 1][1] != ends[1])
    ring = points[start:] + points[:start]
    cuts = [i for i, (_, z) in enumerate(ring) if z in ends] + [len(ring)]
    result = []
    for first, last in zip(cuts, cuts[1:]):
        result += simplify((ring + ring[:1])[first : last + 1], tolerance)[:-1]
    return result


def describe_downstream(ways, used):
    """
    Describe the reach past Mallard Place, and the river beyond the modelled area that closes the view.

    Args:
        ways: Ways of the extract of that reach, from read_ways.
        used: Ids of the paths and buildings that the rest of the map already has.

    Returns:
        The downstream entry of the map data, with the same kinds of lists as the rest.
    """
    river = open_ring(ways[TIDAL_WATER][0])
    water = clip_to_bounds(river, DOWNSTREAM_BOUNDS)
    data = {
        "water": flat(water),
        "beyond": flat(simplify_ring(clip_to_bounds(river, BEYOND_BOUNDS), BEYOND_DETAIL)),
        "mallardPontoon": flat(ways[MALLARD_PONTOON][0]),
        "mallardGangway": flat(ways[MALLARD_GANGWAY][0]),
        "mallardPool": flat(open_ring(ways[MALLARD_POOL][0])),
        "piers": [],
        "woods": [],
        "paths": [],
        "buildings": [],
    }
    for way_id, (points, tags) in ways.items():
        if way_id in used or way_id in (MALLARD_PONTOON, MALLARD_GANGWAY):
            continue
        if tags.get("man_made") == "pier" and is_within(points, DOWNSTREAM_BOUNDS):
            data["piers"].append(flat(points))
        elif tags.get("natural") == "wood":
            clipped = clip_to_bounds(open_ring(points), DOWNSTREAM_BOUNDS)
            if len(clipped) > 2:
                data["woods"].append(flat(clipped))
        elif "highway" in tags and "bridge" not in tags:
            if is_within(points, DOWNSTREAM_BOUNDS) and not is_within(points, CORE_BOUNDS):
                data["paths"].append(describe_path(points, tags))
        elif "building" in tags and len(points) > 3 and all(is_within([point], DOWNSTREAM_BOUNDS) for point in points):
            ring = open_ring(points)
            if distance_to_river(ring, densify(water)) < BUILDING_RIVER_LIMIT:
                building = {"points": flat(ring)}
                if way_id in MALLARD_BUILDINGS:
                    building["landmark"] = "mallardPlace"
                data["buildings"].append(building)
    return data


def read_ways(sources):
    """Read every way from the OSM files, keeping the first copy of any that appear twice."""
    ways = {}
    for source in sources:
        root = ET.parse(source).getroot()
        nodes = {node.get("id"): project(node) for node in root.iter("node")}
        for way in root.iter("way"):
            points = [nodes[nd.get("ref")] for nd in way.iter("nd") if nd.get("ref") in nodes]
            if len(points) > 1:
                ways.setdefault(way.get("id"), (points, {tag.get("k"): tag.get("v") for tag in way.iter("tag")}))
    return ways


def main(sources, destination):
    """Read the OSM files at sources, the last covering the downstream reach, and write the JavaScript data file at destination."""
    ways = read_ways(sources[:-1])
    used = set()

    def polygon(way_id):
        return clip_to_bounds(open_ring(ways[way_id][0]), CORE_BOUNDS)

    river = densify(polygon(TIDAL_WATER)) + densify(polygon(UPPER_WATER))
    data = {
        "projection": {
            "originLat": ORIGIN_LAT,
            "originLon": ORIGIN_LON,
            "metresPerLat": METRES_PER_LAT,
            "metresPerLon": METRES_PER_LON,
        },
        "bounds": BOUNDS,
        "tidalWater": flat(polygon(TIDAL_WATER)),
        "upperWater": flat(polygon(UPPER_WATER)),
        "locks": [flat(polygon(LAUNCH_LOCK)), flat(polygon(BARGE_LOCK)), flat(polygon(SKIFF_LOCK))],
        "weir": flat(ways[WEIR][0]),
        "suspensionBridge": flat(ways[SUSPENSION_BRIDGE][0]),
        "girderBridge": flat(ways[GIRDER_BRIDGE][0]),
        "wharfGangway": flat(ways[WHARF_GANGWAY][0]),
        "boathouseGangway": flat(ways[BOATHOUSE_GANGWAY][0]),
        "islandGangway": flat(ways[ISLAND_GANGWAY][0]),
        "piers": [],
        "lockGates": [],
        "woods": [],
        "paths": [],
        "buildings": [],
    }
    for way_id, (points, tags) in ways.items():
        if way_id in (WHARF_GANGWAY, BOATHOUSE_GANGWAY, ISLAND_GANGWAY):
            continue
        if tags.get("man_made") == "pier":
            data["piers"].append(flat(points))
        elif tags.get("waterway") == "lock_gate":
            data["lockGates"].append(flat(points))
        elif tags.get("natural") == "wood":
            clipped = clip_to_bounds(open_ring(points), CORE_BOUNDS)
            if len(clipped) > 2:
                data["woods"].append(flat(clipped))
        elif "highway" in tags and "bridge" not in tags:
            if is_within(points, CORE_BOUNDS):
                used.add(way_id)
                data["paths"].append(describe_path(points, tags))
        elif "building" in tags and len(points) > 3:
            ring = open_ring(points)
            if distance_to_river(ring, river) < BUILDING_RIVER_LIMIT:
                used.add(way_id)
                building = {"points": flat(ring)}
                if "building:levels" in tags:
                    building["levels"] = float(tags["building:levels"])
                if way_id == LIFEBOAT_STATION:
                    building["station"] = True
                if way_id in LANDMARKS:
                    building["landmark"] = LANDMARKS[way_id]
                data["buildings"].append(building)
    data["downstream"] = describe_downstream(read_ways(sources[-1:]), used)

    with open(destination, "w", encoding="utf-8") as output:
        output.write("// Generated by tools/build_map_data.py. Map data (c) OpenStreetMap contributors, ODbL.\n")
        output.write("window.MAP_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print({key: len(value) for key, value in data.items()})


if __name__ == "__main__":
    main(sys.argv[1:-1], sys.argv[-1])
