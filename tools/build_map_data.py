"""Convert an OpenStreetMap extract of Teddington Weir into src/map-data.js.

Only needed when refreshing the map. Download the extract, then run:

    curl -o map.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3270,51.4270,-0.3130,51.4330"
    curl -o downstream.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3310,51.4295,-0.3258,51.4356"
    python3 tools/build_map_data.py map.osm downstream.osm src/map-data.js

Output coordinates are metres from ORIGIN: x is east and z is south.
"""

import json
import math
import sys
import xml.etree.ElementTree as ET

ORIGIN_LAT, ORIGIN_LON = 51.43, -0.32
METRES_PER_LAT = 111200
METRES_PER_LON = 111320 * math.cos(math.radians(ORIGIN_LAT))
BOUNDS = {"minX": -760, "maxX": 420, "minZ": -620, "maxZ": 420}
BUILDING_RIVER_LIMIT = 150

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


def clip_to_bounds(points):
    """Clip a polygon to the modelled area."""
    for axis, limit, keep_below in (
        (0, BOUNDS["minX"], False),
        (0, BOUNDS["maxX"], True),
        (1, BOUNDS["minZ"], False),
        (1, BOUNDS["maxZ"], True),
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
    """Read the OSM files at sources and write the JavaScript data file at destination."""
    ways = read_ways(sources)

    def polygon(way_id):
        return clip_to_bounds(open_ring(ways[way_id][0]))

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
            clipped = clip_to_bounds(open_ring(points))
            if len(clipped) > 2:
                data["woods"].append(flat(clipped))
        elif "highway" in tags and "bridge" not in tags:
            if any(BOUNDS["minX"] < x < BOUNDS["maxX"] and BOUNDS["minZ"] < z < BOUNDS["maxZ"] for x, z in points):
                data["paths"].append({"road": tags["highway"] not in ("footway", "path", "steps", "cycleway"), "points": flat(points)})
        elif "building" in tags and len(points) > 3:
            ring = open_ring(points)
            if distance_to_river(ring, river) < BUILDING_RIVER_LIMIT:
                building = {"points": flat(ring)}
                if "building:levels" in tags:
                    building["levels"] = float(tags["building:levels"])
                if way_id == LIFEBOAT_STATION:
                    building["station"] = True
                if way_id in LANDMARKS:
                    building["landmark"] = LANDMARKS[way_id]
                data["buildings"].append(building)

    with open(destination, "w", encoding="utf-8") as output:
        output.write("// Generated by tools/build_map_data.py. Map data (c) OpenStreetMap contributors, ODbL.\n")
        output.write("window.MAP_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
    print({key: len(value) for key, value in data.items()})


if __name__ == "__main__":
    main(sys.argv[1:-1], sys.argv[-1])
