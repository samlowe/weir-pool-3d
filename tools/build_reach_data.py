"""Convert OpenStreetMap extracts of the river past Radnor Gardens into one file per reach in src/map-data/.

Only needed when refreshing the map. Download the extracts, then run:

    curl -o a.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3360,51.4355,-0.3230,51.4420"
    curl -o b.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3360,51.4420,-0.3230,51.4490"
    curl -o c.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3230,51.4400,-0.3110,51.4490"
    curl -o d.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3110,51.4430,-0.2990,51.4530"
    curl -o e.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3120,51.4530,-0.2990,51.4600"
    curl -o f.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3230,51.4570,-0.3120,51.4650"
    curl -o g.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3170,51.4490,-0.3110,51.4530"
    python3 -I tools/build_reach_data.py [a-g].osm src/map-data.js src/map-data

For Petersham alone, download d and e as above, then run:

    python3 -I tools/build_reach_data.py --petersham d.osm e.osm src/map-data/ham-house.js src/map-data

This uses the existing Ham House reach to check and snap the shared cut, and writes only petersham.js.

For Richmond alone, download these, then run:

    curl -o h.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3120,51.4500,-0.2990,51.4550"
    curl -o i.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3120,51.4550,-0.2990,51.4600"
    python3 -I tools/build_reach_data.py --richmond h.osm i.osm src/map-data/petersham.js src/map-data

This likewise uses the existing Petersham reach, and writes only richmond.js. Its stub is shorter than the others', as Richmond Bridge
hides what is past it, and a spike in the mapped outline under the bridge's Middlesex land arch is removed: see RICHMOND.

For the houses and paths of the riverside below Richmond Bridge, whose river is described in src/map-data/richmond-riverside.js:

    curl -o town.osm "https://api.openstreetmap.org/api/0.6/map?bbox=-0.3200,51.4560,-0.3040,51.4660"
    python3 -I tools/build_reach_data.py --town town.osm src/map-data

This writes only richmond-town.js.

src/map-data.js is only read, for the ends of the river that the first reach must meet and the buildings that it already has.
Nothing is written unless every check passes. Coordinates are as in build_map_data.py.

Each file sets WeirPool.REACH_DATA[id], in which lists of points are flat, as x, z, x, z, and polygons do not repeat their
first point:

    bounds        The rectangle that the reach covers.
    water         The outer banks: down the left one (facing downstream), across the downstream cut and back up the right one.
                  They go round the channels in INLETS, which boats can enter from the river.
    cuts          Where the water is only cut off, not a bank. Each has the direction (upstream or downstream), the side of
                  the bounds, the neighbour it joins, the two points in the order they come in the water, and the edge: the
                  number of the first of them.
    islands       Each with a name and points, which run the opposite way round to the water, so land is on the same hand.
    centreLine    The middle of the main channel, running downstream from cut to cut.
    piers         Lines, or areas if the last point repeats the first. Each is in the reach that holds its middle.
    woods, lakes  Polygons cut to the bounds; lakes, which hold all still water, are objects with a name if they have one.
    paths         As in src/map-data.js: whole, so one that crosses the bounds is in both reaches.
    bridges       Those over water, each with its line, what it is over (river, lake or stream), and a name if known.
    buildings     Those near the river, and landmarks, but no boats. Each has an OpenStreetMap id and points, and if known a name,
                  levels and landmark.
    stub          What to draw past the downstream end if the world stops there: simplified water, islands and cuts. The
                  neighbour of its far cut is null.
"""

import heapq
import json
import math
import sys
import xml.etree.ElementTree as ET
from itertools import pairwise
from pathlib import Path

# Isolated mode, which keeps Python from loading code from beside untrusted extracts, leaves this folder out too
sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_map_data import (
    BEYOND_DETAIL,
    BUILDING_RIVER_LIMIT,
    TIDAL_WATER,
    clip_to_bounds,
    describe_path,
    distance_to_river,
    flat,
    is_within,
    open_ring,
    read_ways,
    simplify,
)

RIVER_RELATION = "318374"
# Channels open to the river that are mapped as water of their own: the way in to the Thames Young Mariners' lake
INLETS = ("506027097",)
WEIR_REACH = "weir"
SIDES = {"west": (0, "minX"), "east": (0, "maxX"), "north": (1, "minZ"), "south": (1, "maxZ")}
OPPOSITE = {"north": "south", "south": "north", "east": "west", "west": "east"}

# In order downstream, each with where to end its stub: an axis, a position on it and the range to look for the river in
REACHES = {
    "radnor": {
        "bounds": {"minX": -1080, "maxX": -440, "minZ": -1500, "maxZ": -860},
        "upstream": ("south", WEIR_REACH),
        "downstream": ("north", "eel-pie"),
        "stub_end": (0, 680, (-2140, -1340)),
    },
    "eel-pie": {
        "bounds": {"minX": -920, "maxX": 40, "minZ": -2140, "maxZ": -1500},
        "upstream": ("south", "radnor"),
        "downstream": ("east", "ham-house"),
        "stub_end": (1, -2620, (680, 1320)),
    },
    "ham-house": {
        "bounds": {"minX": 40, "maxX": 680, "minZ": -2300, "maxZ": -1340},
        "upstream": ("west", "eel-pie"),
        "downstream": ("east", "petersham"),
        "stub_end": (1, -3075, (520, 1320)),
    },
}
PETERSHAM = {
    "bounds": {"minX": 680, "maxX": 1320, "minZ": -2620, "maxZ": -1660},
    "upstream": ("west", "ham-house"),
    "downstream": ("north", "richmond"),
    "stub_end": (1, -3500, (0, 600)),
}
RICHMOND = {
    "bounds": {"minX": 840, "maxX": 1320, "minZ": -3260, "maxZ": -2620},
    "upstream": ("south", "petersham"),
    "downstream": ("west", "richmond-riverside"),
    "stub_end": (0, 240, (-3700, -3350)),
    # Richmond Bridge hides the river past it, so its end may be nearer than STUB_LENGTH
    "stub_length": 600,
    # A thin tongue of water mapped under the bridge's Middlesex land arch, which would cross the west boundary twice more
    "corrections": {
        "the spike under Richmond Bridge": (
            (861.2, -2989.9),
            (855.1, -2986.2),
            (840.7, -2974.9),
            (839.1, -2976.1),
            (837.5, -2977.9),
            (870.9, -3008.2),
        ),
    },
}
# Reaches that can each be built alone, joining the published one upstream of them
JOINING = {"petersham": PETERSHAM, "richmond": RICHMOND}

TOWN_BOUNDS = {"minX": 40, "maxX": 840, "minZ": -3900, "maxZ": -2940}
LANDMARKS = {
    "28410119": "hamHouse",
    "631392416": "orleansHouseOctagon",
    "238947899": "yorkHouse",
    "284926920": "twickenhamRowingClub",
    "506025256": "richmondYachtClub",
    "24011012": "marbleHillHouse",
}
# Boats that are mapped as buildings: the one that Hammerton's Ferry has moored at its pontoon
FLOATING = ("893021812",)
BRIDGE_NAMES = {"25694672": "Eel Pie Island Bridge", "44072079": "Swan Island Bridge"}

STUB_LENGTH = 1050
JOIN_TOLERANCE = 0.2
SNAP_LIMIT = 10
SAME_BUILDING = 0.5
CORRECTION_TOLERANCE = 0.1
CENTRE_GRID = 4
CENTRE_DETAIL = 0.3
ROOMY_CHANNEL = 30


class MapDataError(Exception):
    """Map data that would not make a sound reach."""


def middle(points):
    """Average the points of a shape, given without a repeated end."""
    return tuple(sum(point[i] for point in points) / len(points) for i in (0, 1))


def holds(bounds, point):
    """Tell whether a rectangle holds a point. One on the edge belongs to the rectangle further east or south, as in src/reaches.js."""
    return bounds["minX"] <= point[0] < bounds["maxX"] and bounds["minZ"] <= point[1] < bounds["maxZ"]


def to_points(numbers):
    """Pair up a flat list of coordinates."""
    return list(zip(numbers[::2], numbers[1::2]))


def edges_of(ring):
    """List the edges of a ring that does not repeat its first point."""
    return list(zip(ring, ring[1:] + ring[:1]))


def signed_area(ring):
    """Find the area of a ring, negative if it runs the other way round."""
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in edges_of(ring)) / 2


def is_inside(point, ring):
    """Tell whether a point is inside a ring."""
    x, z = point
    crossed = [a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]) > x for a, b in edges_of(ring) if (a[1] > z) != (b[1] > z)]
    return sum(crossed) % 2 == 1


def is_afloat(point, water, islands):
    """Tell whether a point is in water and not on an island."""
    return is_inside(point, water) and not any(is_inside(point, island) for island in islands)


def sample(line, spacing):
    """Place points along a line at most a spacing apart, keeping its own."""
    points = [line[0]]
    for start, end in pairwise(line):
        steps = max(1, math.ceil(math.dist(start, end) / spacing))
        points += [tuple(start[i] + (end[i] - start[i]) * s / steps for i in (0, 1)) for s in range(1, steps + 1)]
    return points


def do_cross(a, b, c, d):
    """Tell whether the line from a to b crosses the one from c to d."""

    def side(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0

    return side(a, b, c) != side(a, b, d) and side(c, d, a) != side(c, d, b)


def find_crossings(line, axis, limit, span):
    """
    Find where a line crosses one that is parallel to an axis.

    Args:
        line: Points of the line.
        axis: Which coordinate is fixed on the line to cross: 0 for x or 1 for z.
        limit: The value of that coordinate.
        span: The lowest and highest value of the other one to look between.

    Returns:
        The crossings in order, each as the number of the point before it and the place.
    """
    crossings = []
    for index, (start, end) in enumerate(pairwise(line)):
        if (start[axis] <= limit) == (end[axis] <= limit):
            continue
        t = (limit - start[axis]) / (end[axis] - start[axis])
        other = start[1 - axis] + t * (end[1 - axis] - start[1 - axis])
        if span[0] <= other <= span[1]:
            crossings.append((index, (limit, other) if axis == 0 else (other, limit)))
    return crossings


def find_cut(river, line, description):
    """
    Find where a line cuts across the river, from the left bank to the right.

    Args:
        river: The river's outline, down its left bank and back up its right.
        line: The axis, position and span of the line, as for find_crossings.
        description: What to call the line if it is unsuitable.

    Returns:
        The two crossings of the outline.

    Raises:
        MapDataError: If the river does not cross the line exactly once.
    """
    crossings = find_crossings(river, *line)
    if len(crossings) != 2:
        places = ", ".join(f"({x:.0f}, {z:.0f})" for _, (x, z) in crossings) or "nowhere"
        raise MapDataError(f"{description} must cut the river once, crossing its outline twice, but crosses at {places}")
    return crossings


def side_line(bounds, side):
    """Describe one side of a rectangle as an axis, position and span."""
    axis, limit = SIDES[side]
    return axis, bounds[limit], ((bounds["minZ"], bounds["maxZ"]) if axis == 0 else (bounds["minX"], bounds["maxX"]))


def find_reach_cuts(river, name, reach):
    """Find a reach's upstream and downstream cuts, checking that the river does not cross its other sides."""
    joins = {reach[direction][0]: direction for direction in ("upstream", "downstream")}
    cuts = {}
    for side in SIDES:
        line = side_line(reach["bounds"], side)
        if side in joins:
            cuts[joins[side]] = find_cut(river, line, f"{name}: the {side} boundary")
        elif crossings := find_crossings(river, *line):
            x, z = crossings[0][1]
            raise MapDataError(f"{name}: the river crosses the {side} boundary, where nothing joins, at ({x:.0f}, {z:.0f})")
    return cuts["upstream"], cuts["downstream"]


def banks_between(river, upstream, downstream, description):
    """Take the river's left and right banks between two cuts, both running downstream."""
    (left_start, left_top), (right_end, right_top) = upstream
    (left_end, left_bottom), (right_start, right_bottom) = downstream
    if not left_start <= left_end < right_start <= right_end:
        raise MapDataError(f"{description}: the cuts are not in order along the river")
    left = [left_top, *river[left_start + 1 : left_end + 1], left_bottom]
    right = [right_top, *reversed(river[right_start + 1 : right_end + 1]), right_bottom]
    return left, right


def describe_cuts(left, right, upstream, downstream):
    """
    Describe both ends of a stretch of water whose outline runs down its left bank and back up its right.

    Args:
        left: Points of the left bank.
        right: Points of the right bank, also running downstream.
        upstream: The side of the bounds that the upstream end is on, and the neighbour it joins.
        downstream: The same for the downstream end.

    Returns:
        The two cuts, for the map data.
    """
    ends = (
        ("upstream", upstream, len(left) + len(right) - 1, (right[0], left[0])),
        ("downstream", downstream, len(left) - 1, (left[-1], right[-1])),
    )
    return [
        {"direction": direction, "side": side, "neighbour": neighbour, "edge": edge, "points": flat(points)}
        for direction, (side, neighbour), edge, points in ends
    ]


def simplify_loop(ring, tolerance):
    """Simplify a ring as two lines, between its first point and the one furthest from that."""
    furthest = max(range(len(ring)), key=lambda i: math.dist(ring[0], ring[i]))
    return simplify(ring[: furthest + 1], tolerance)[:-1] + simplify(ring[furthest:] + ring[:1], tolerance)[:-1]


def describe_island(name, ring, water):
    """Describe an island, running the opposite way round to the water it is in."""
    is_same_way = (signed_area(ring) > 0) == (signed_area(water) > 0)
    return {**({"name": name} if name else {}), "points": flat(ring[::-1] if is_same_way else ring)}


def find_islands(islands, bounds, description):
    """
    List the islands in a rectangle.

    Args:
        islands: Name and ring of each island in the river.
        bounds: The rectangle.
        description: What to call the rectangle if it is unsuitable.

    Returns:
        Those islands that lie inside.

    Raises:
        MapDataError: If an island is only partly inside.
    """
    found = []
    for name, ring in islands:
        count = sum(holds(bounds, point) for point in ring)
        if 0 < count < len(ring):
            raise MapDataError(f"{description}: {name or 'an unnamed island'} crosses the boundary")
        if count:
            found.append((name, ring))
    return found


def describe_stub(river, islands, name, reach):
    """
    Describe the river past a reach's downstream end, simplified, for the distant view if the world stops there.

    Args:
        river: The river's outline, down its left bank and back up its right.
        islands: Name and ring of each island in the river.
        name: The reach's id.
        reach: Its entry in REACHES.

    Returns:
        The stub's water, islands and cuts.

    Raises:
        MapDataError: If it is too short to run out of sight, or its end cuts the river badly or through an island.
    """
    start = find_reach_cuts(river, name, reach)[1]
    axis = reach["stub_end"][0]
    end = find_cut(river, reach["stub_end"], f"{name}: the end of the stub")
    left, right = banks_between(river, start, end, f"{name}: stub")
    length = min(math.dist(a, b) for a in sample([p for _, p in start], 5) for b in sample([p for _, p in end], 5))
    least = reach.get("stub_length", STUB_LENGTH)
    if length < least:
        raise MapDataError(f"{name}: the stub ends {length:.0f} m away, nearer than the {least} m that can be seen")
    outline = left + right[::-1]
    simple_left, simple_right = (simplify(bank, BEYOND_DETAIL) for bank in (left, right))
    water = simple_left + simple_right[::-1]
    stub_islands = []
    for island_name, ring in islands:
        afloat = sum(is_inside(point, outline) for point in ring)
        if 0 < afloat < len(ring):
            raise MapDataError(f"{name}: the end of the stub crosses {island_name or 'an unnamed island'}")
        if afloat:
            simple = simplify_loop(ring, BEYOND_DETAIL)
            if not all(is_inside(point, water) for point in simple):
                raise MapDataError(f"{name}: {island_name or 'an unnamed island'} touches the bank of the simplified stub")
            stub_islands.append(describe_island(island_name, simple, water))
    side = reach["downstream"][0]
    end_side = ("west" if left[-1][0] < left[0][0] else "east") if axis == 0 else "north"
    joins = ((OPPOSITE[side], name), (end_side, None))
    return {"water": flat(water), "cuts": describe_cuts(simple_left, simple_right, *joins), "islands": stub_islands}


def find_centre_line(left, right, islands, description):
    """
    Find a line down the middle of the main channel, by the way through that keeps furthest from the banks.

    A grid of points is laid over the water, and going past each costs more the nearer it is to a bank, so the way through
    keeps to the middle and takes the wider side of an island. It is then smoothed.

    Args:
        left: Points of the left bank.
        right: Points of the right bank, also running downstream.
        islands: Rings of the islands.
        description: What to call the reach if there is no way through.

    Returns:
        Points running downstream, from the middle of one cut to the middle of the other.

    Raises:
        MapDataError: If there is no way through.
    """
    water = left + right[::-1]
    shore = [p for line in (left, right, *(ring + ring[:1] for ring in islands)) for p in sample(line, 2)]
    start, end = (middle((left[i], right[i])) for i in (0, -1))

    def place(cell):
        return tuple(start[i] + cell[i] * CENTRE_GRID for i in (0, 1))

    clearances = {}

    def clearance_at(cell):
        if cell not in clearances:
            point = place(cell)
            clearances[cell] = min(math.dist(point, p) for p in shore) if is_afloat(point, water, islands) else 0
        return clearances[cell]

    neighbours = [(x, z) for x in (-1, 0, 1) for z in (-1, 0, 1) if x or z]
    costs, previous, queue = {(0, 0): 0}, {}, [(0, (0, 0))]
    while queue:
        cost, cell = heapq.heappop(queue)
        if math.dist(place(cell), end) < CENTRE_GRID * 1.5:
            break
        if cost > costs[cell]:
            continue
        for step in neighbours:
            following = (cell[0] + step[0], cell[1] + step[1])
            clearance = clearance_at(following)
            if clearance < 1:
                continue
            total = cost + math.hypot(*step) * (1 + (ROOMY_CHANNEL / clearance) ** 2)
            if total < costs.get(following, math.inf):
                costs[following], previous[following] = total, cell
                heapq.heappush(queue, (total, following))
    else:
        raise MapDataError(f"{description}: there is no way through the water for a centre line")
    cells = [cell]
    while cells[-1] in previous:
        cells.append(previous[cells[-1]])
    return simplify(smooth([start, *(place(cell) for cell in cells[-2:0:-1]), end]), CENTRE_DETAIL)


def smooth(line, rounds=3, reach=5):
    """Smooth a line by averaging each point with those around it, as many on either side, so that its ends stay put."""
    for _ in range(rounds):
        spans = [min(i, len(line) - 1 - i, reach) for i in range(len(line))]
        line = [middle(line[i - span : i + span + 1]) for i, span in enumerate(spans)]
    return line


def check_centre_line(name, data):
    """Check that a reach's centre line runs from the middle of one cut to the other's without leaving the water."""
    line, water = to_points(data["centreLine"]), to_points(data["water"])
    islands = [to_points(island["points"]) for island in data["islands"]]
    cuts = {cut["direction"]: cut for cut in data["cuts"]}
    for end, direction in ((line[0], "upstream"), (line[-1], "downstream")):
        if math.dist(end, middle(to_points(cuts[direction]["points"]))) > JOIN_TOLERANCE:
            raise MapDataError(f"{name}: the centre line does not end in the middle of the {direction} cut")
    cut_edges = {cut["edge"] for cut in cuts.values()}
    banks = [edge for i, edge in enumerate(edges_of(water)) if i not in cut_edges]
    banks += [edge for island in islands for edge in edges_of(island)]
    for start, end in pairwise(line):
        if not is_afloat(middle((start, end)), water, islands) or any(do_cross(start, end, *edge) for edge in banks):
            raise MapDataError(f"{name}: the centre line leaves the water near ({start[0]:.0f}, {start[1]:.0f})")


def check_joins(reaches):
    """Check that each reach's downstream cut, and its centre line, meet those of the next."""
    for name, data in reaches.items():
        cut = next(cut for cut in data["cuts"] if cut["direction"] == "downstream")
        neighbour = reaches.get(cut["neighbour"])
        if not neighbour:
            continue
        other = next(cut for cut in neighbour["cuts"] if cut["direction"] == "upstream")
        pairs = list(zip(to_points(cut["points"]), to_points(other["points"])[::-1]))
        pairs.append((data["centreLine"][-2:], neighbour["centreLine"][:2]))
        gap = max(math.dist(*pair) for pair in pairs)
        if other["neighbour"] != name or gap > JOIN_TOLERANCE:
            raise MapDataError(f"{name} and {cut['neighbour']}: the cuts where they join are {gap:.1f} m apart")


def snap_to_weir(cut, weir_water, limit):
    """
    Move a cut's ends onto those of the river in src/map-data.js, and say how far apart they were.

    Args:
        cut: The upstream cut of the first reach, from find_cut.
        weir_water: Points of the water that it must meet.
        limit: The z at which that water was cut off.

    Returns:
        The cut with its ends moved.

    Raises:
        MapDataError: If the ends are so far apart that the bank itself must have changed.
    """
    ends = [point for point in weir_water if point[1] == limit]
    if len(ends) != 2:
        raise MapDataError(f"src/map-data.js has {len(ends)} ends of the river at z = {limit}, not two")
    snapped = []
    for index, place in cut:
        end = min(ends, key=lambda point: math.dist(point, place))
        drift = math.dist(end, place)
        print(f"Join with {WEIR_REACH} at ({end[0]}, {end[1]}): {drift:.2f} m from the extract", end="")
        print(", so moved" if drift > JOIN_TOLERANCE else "")
        if drift > SNAP_LIMIT:
            raise MapDataError(f"The cuts of {WEIR_REACH} and its neighbour do not match: {drift:.1f} m apart")
        snapped.append((index, end))
    return snapped


def join_ways(lines):
    """Join lines end to end into closed rings, given with their first point repeated. Any that do not close are left out."""
    remaining, rings = list(lines), []
    while remaining:
        ring = list(remaining.pop())
        while ring[0] != ring[-1]:
            following = next((line for line in remaining if ring[-1] in (line[0], line[-1])), None)
            if not following:
                break
            remaining.remove(following)
            ring += following[1:] if following[0] == ring[-1] else following[-2::-1]
        else:
            rings.append(ring)
    return rings


def read_areas(sources, ways):
    """
    Read the multipolygons that OpenStreetMap describes as relations, apart from the river.

    Args:
        sources: Paths of the OSM files.
        ways: Ways of those files, from read_ways.

    Returns:
        The outer rings, as entries like those of read_ways with r and the relation's number for an id, and the inner rings by
        the same ids.
    """
    outers, inners = {}, {}
    for source in sources:
        for relation in ET.parse(source).getroot().iter("relation"):
            tags = {tag.get("k"): tag.get("v") for tag in relation.iter("tag")}
            if tags.get("type") != "multipolygon" or relation.get("id") == RIVER_RELATION:
                continue
            rings = {
                role: join_ways(
                    ways[member.get("ref")][0]
                    for member in relation.iter("member")
                    if member.get("role") == role and member.get("ref") in ways
                )
                for role in ("outer", "inner")
            }
            for number, ring in enumerate(rings["outer"]):
                key = f"r{relation.get('id')}" + (f"-{number}" if number else "")
                outers.setdefault(key, (ring, tags))
                inners.setdefault(key, rings["inner"])
    return outers, inners


def read_islands(sources, ways):
    """Read the name and ring of each island: the inner rings of the river's relation."""
    for source in sources:
        for relation in ET.parse(source).getroot().iter("relation"):
            if relation.get("id") == RIVER_RELATION:
                refs = [m.get("ref") for m in relation.iter("member") if m.get("role") == "inner" and m.get("ref") in ways]
                return [(ways[ref][1].get("name"), open_ring(ways[ref][0])) for ref in refs]
    raise MapDataError(f"No extract has the river's relation, {RIVER_RELATION}, so its islands are unknown")


def read_levels(tags):
    """Read a building's number of storeys, or None if it is missing or unclear."""
    try:
        return float(tags["building:levels"])
    except (KeyError, ValueError):
        return None


def add_inlet(river, inlet, way_id):
    """
    Join a channel to the river that it opens from, so that the river's outline goes round it.

    Args:
        river: The river's outline, repeating its first point.
        inlet: The channel's outline, repeating its first point. It must share its mouth, two corners or more, with the river.
        way_id: The channel's id, for the message.

    Returns:
        The joined outline, repeating its first point.

    Raises:
        MapDataError: If they do not share a single stretch of bank.
    """
    ring, channel = open_ring(river), open_ring(inlet)
    shared = [i for i, point in enumerate(ring) if point in channel]
    if len(shared) < 2 or shared[-1] - shared[0] != len(shared) - 1:
        raise MapDataError(f"The inlet {way_id} does not open from one stretch of the river's bank")
    first, last = ring[shared[0]], ring[shared[-1]]
    start = channel.index(first)
    onwards = channel[start:] + channel[:start]
    backwards = onwards[:1] + onwards[:0:-1]
    mouth = set(ring[shared[0] + 1 : shared[-1]])
    ways_round = [path[: path.index(last) + 1] for path in (onwards, backwards)]
    around = next((path for path in ways_round if len(path) > 2 and not mouth & set(path)), None)
    if around is None:
        raise MapDataError(f"The inlet {way_id} has no bank of its own")
    joined = ring[: shared[0]] + around + ring[shared[-1] + 1 :]
    return joined + joined[:1]


def describe_building(way_id, ring, tags):
    """Describe a building by its footprint and what is known of it."""
    details = {"name": tags.get("name"), "levels": read_levels(tags), "landmark": LANDMARKS.get(way_id)}
    return {"id": way_id, "points": flat(ring), **{key: value for key, value in details.items() if value is not None}}


def find_what_is_under(line, river, islands, lakes, streams):
    """Tell whether a bridge is over the river, a lake or a stream, or None if none of them."""
    places = sample(line, 1)
    if any(is_afloat(place, river, islands) for place in places):
        return "river"
    if any(is_inside(place, lake) for place in places for lake in lakes):
        return "lake"
    is_over_stream = any(do_cross(*piece, *part) for piece in pairwise(line) for s in streams for part in pairwise(s))
    return "stream" if is_over_stream else None


def describe_bridge(way_id, points, tags, over):
    """Describe a bridge by its line and what it is over."""
    name = tags.get("bridge:name") or tags.get("name") or BRIDGE_NAMES.get(way_id)
    return {**({"name": name} if name else {}), "over": over, **describe_path(points, tags)}


def is_still_water(tags):
    """Tell whether tags are of a lake or pond."""
    return tags.get("natural") == "water"


def describe_features(ways, holes, bounds, river, islands):
    """
    List the piers, woods, lakes, paths, bridges and buildings of a reach.

    Args:
        ways: Ways and areas of the extracts, from read_ways and read_areas.
        holes: Inner rings of the areas, by id.
        bounds: The rectangle that the reach covers.
        river: The river's whole outline, so that a building near the end of a reach counts the banks past it.
        islands: Rings of the river's islands.

    Returns:
        The lists, for the map data.

    Raises:
        MapDataError: If a wood or lake in the reach has a hole, which the format has no room for.
    """
    lists = {key: [] for key in ("piers", "woods", "lakes", "paths", "bridges", "buildings")}
    lakes = [open_ring(points) for points, tags in ways.values() if is_still_water(tags)]
    streams = [points for points, tags in ways.values() if tags.get("waterway") in ("drain", "stream", "ditch", "canal")]
    shore = [p for line in (river, *(ring + ring[:1] for ring in islands)) for p in sample(line, 10)]
    for way_id, (points, tags) in ways.items():
        is_here = holds(bounds, middle(open_ring(points)))
        if tags.get("man_made") == "pier":
            if is_here:
                lists["piers"].append(flat(points))
        elif tags.get("natural") == "wood" or is_still_water(tags):
            clipped = clip_to_bounds(open_ring(points), bounds)
            if len(clipped) < 3:
                continue
            if any(len(clip_to_bounds(open_ring(hole), bounds)) > 2 for hole in holes.get(way_id, [])):
                raise MapDataError(f"The wood or lake {way_id} has a hole in it, which the map data cannot hold")
            if is_still_water(tags):
                lists["lakes"].append({**({"name": tags["name"]} if "name" in tags else {}), "points": flat(clipped)})
            else:
                lists["woods"].append(flat(clipped))
        elif "highway" in tags and "bridge" in tags:
            over = is_here and find_what_is_under(points, river, islands, lakes, streams)
            if over:
                lists["bridges"].append(describe_bridge(way_id, points, tags, over))
        elif "highway" in tags:
            if is_within(sample(points, 5), bounds):
                lists["paths"].append(describe_path(points, tags))
        elif "building" in tags and len(points) > 3 and is_here and way_id not in FLOATING:
            ring = open_ring(points)
            if way_id in LANDMARKS or distance_to_river(ring, shore) < BUILDING_RIVER_LIMIT:
                lists["buildings"].append(describe_building(way_id, ring, tags))
    return lists


def check_buildings(reaches, map_data):
    """
    Check that no building is in the data twice, and that every landmark is there.

    Args:
        reaches: Data of each reach, by id.
        map_data: What src/map-data.js holds. Its buildings have no ids, so all are compared by where their middles are.

    Raises:
        MapDataError: If a building appears twice, or a landmark is missing.
    """
    seen = [(WEIR_REACH, "one", middle(to_points(b["points"]))) for b in map_data["buildings"] + map_data["downstream"]["buildings"]]
    landmarks = set()
    for name, data in reaches.items():
        for building in data["buildings"]:
            place = middle(to_points(building["points"]))
            for other_name, other_id, other_place in seen:
                if other_id == building["id"] or math.dist(place, other_place) < SAME_BUILDING:
                    raise MapDataError(f"{name}: building {building['id']} is the same as {other_id} in {other_name}")
            seen.append((name, building["id"], place))
            landmarks.add(building.get("landmark"))
    if missing := set(LANDMARKS.values()) - landmarks:
        raise MapDataError(f"No reach has these landmarks: {', '.join(sorted(missing))}")


def read_map_data(path):
    """Read the data in src/map-data.js."""
    return json.loads(Path(path).read_text(encoding="utf-8").partition("window.MAP_DATA = ")[2].rstrip().rstrip(";"))


def describe_reaches(sources, map_data):
    """
    Describe every reach, and check that they are sound and fit together.

    Args:
        sources: Paths of the OSM files.
        map_data: What src/map-data.js holds.

    Returns:
        The data of each reach, by id.

    Raises:
        MapDataError: If any check fails.
    """
    ways = read_ways(sources)
    islands = read_islands(sources, ways)
    areas, holes = read_areas(sources, ways)
    river = ways[TIDAL_WATER][0]
    for way_id in INLETS:
        river = add_inlet(river, ways.pop(way_id)[0], way_id)
    rings = [ring for _, ring in islands]
    reaches = {}
    for name, reach in REACHES.items():
        bounds = reach["bounds"]
        upstream, downstream = find_reach_cuts(river, name, reach)
        if reach["upstream"][1] == WEIR_REACH:
            upstream = snap_to_weir(upstream, to_points(map_data["downstream"]["water"]), bounds["maxZ"])
        left, right = banks_between(river, upstream, downstream, name)
        water = left + right[::-1]
        found = find_islands(islands, bounds, name)
        data = {
            "bounds": bounds,
            "water": flat(water),
            "cuts": describe_cuts(left, right, reach["upstream"], reach["downstream"]),
            "islands": [describe_island(island_name, ring, water) for island_name, ring in found],
            "centreLine": flat(find_centre_line(left, right, [ring for _, ring in found], name)),
            **describe_features({**ways, **areas}, holes, bounds, river, rings),
            "stub": describe_stub(river, islands, name, reach),
        }
        check_centre_line(name, data)
        reaches[name] = data
    check_joins(reaches)
    check_buildings(reaches, map_data)
    return reaches


def write_reach(name, data, folder):
    """Write the JavaScript data file of one reach, which can be loaded before or after src/util.js."""
    path = Path(folder) / f"{name}.js"
    lines = (
        "// Generated by tools/build_reach_data.py. Map data (c) OpenStreetMap contributors, ODbL.",
        "window.WeirPool = window.WeirPool || {};",
        "WeirPool.REACH_DATA = WeirPool.REACH_DATA || {};",
        f"WeirPool.REACH_DATA[{json.dumps(name)}] = {json.dumps(data, separators=(',', ':'))};",
    )
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    counts = {key: len(value) for key, value in data.items() if isinstance(value, list)}
    print(f"{path}: {path.stat().st_size} bytes, {counts}")


def describe_town(sources):
    """
    List what stands and floats about the river in the reach below Richmond Bridge.

    Args:
        sources: Paths of the OSM files.

    Returns:
        The paths and buildings as for any reach, with the footprints of what is mapped as floating, and the mapped walls and hedges.
    """
    ways = read_ways(sources)
    islands = [ring for _, ring in read_islands(sources, ways)]
    areas, holes = read_areas(sources, ways)
    features = {**ways, **areas}
    floating = {way_id for way_id, (_, tags) in features.items() if "building" in tags and tags.get("floating") == "yes"}
    standing = {way_id: feature for way_id, feature in features.items() if way_id not in floating}
    listed = describe_features(standing, holes, TOWN_BOUNDS, ways[TIDAL_WATER][0], islands)
    here = {way_id: feature for way_id, feature in features.items() if holds(TOWN_BOUNDS, middle(open_ring(feature[0])))}
    return {
        "buildings": listed["buildings"],
        "paths": listed["paths"],
        "floating": [describe_building(way_id, open_ring(here[way_id][0]), here[way_id][1]) for way_id in sorted(floating & here.keys())],
        "barriers": [
            {"kind": tags["barrier"], "points": flat(points)}
            for points, tags in here.values()
            if tags.get("barrier") in ("wall", "hedge")
        ],
    }


def build_town(sources, folder):
    """Write the file of what stands about the river below Richmond Bridge."""
    data = describe_town(sources)
    lines = (
        "// Generated by tools/build_reach_data.py. Map data (c) OpenStreetMap contributors, ODbL.",
        "window.WeirPool = window.WeirPool || {};",
        f"WeirPool.RICHMOND_TOWN = {json.dumps(data, separators=(',', ':'))};",
    )
    path = Path(folder) / "richmond-town.js"
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{path}: {path.stat().st_size} bytes, { {key: len(value) for key, value in data.items()} }")


def main(sources, map_data_path, folder):
    """Read the OSM files at sources and src/map-data.js, and write a file for each reach in a folder."""
    try:
        reaches = describe_reaches(sources, read_map_data(map_data_path))
    except MapDataError as error:
        sys.exit(f"Nothing written. {error}")
    Path(folder).mkdir(parents=True, exist_ok=True)
    for name, data in reaches.items():
        write_reach(name, data, folder)


def remove_points(ring, unwanted, description):
    """
    Remove a run of points from an outline, to correct a flaw in the map.

    Args:
        ring: Points of the outline.
        unwanted: The consecutive points to remove, to the nearest tenth of a metre.
        description: What to call the flaw if it is not as expected.

    Returns:
        The outline without them.

    Raises:
        MapDataError: If the outline does not have them, one after the other, so the map has changed and needs checking.
    """
    for first in range(len(ring) - len(unwanted) + 1):
        if all(math.dist(a, b) <= CORRECTION_TOLERANCE for a, b in zip(ring[first:], unwanted)):
            return ring[:first] + ring[first + len(unwanted) :]
    raise MapDataError(f"The river's outline no longer has {description}, so check whether its correction is still needed")


def read_reach(path, name):
    """Read the data of a published reach from its file."""
    text = Path(path).read_text(encoding="utf-8")
    return json.loads(text.split(f'WeirPool.REACH_DATA["{name}"] = ', 1)[1].strip().rstrip(";"))


def describe_joining_reach(sources, name, previous):
    """
    Describe one reach that joins an already published one, preserving that join.

    Args:
        sources: Paths of the OSM files.
        name: The reach's id, a key of JOINING.
        previous: Data of the published reach upstream of it.

    Returns:
        The reach's data.

    Raises:
        MapDataError: If any check fails.
    """
    reach = JOINING[name]
    bounds, upstream_name = reach["bounds"], reach["upstream"][1]
    ways = read_ways(sources)
    islands = read_islands(sources, ways)
    areas, holes = read_areas(sources, ways)
    river = ways[TIDAL_WATER][0]
    for description, unwanted in reach.get("corrections", {}).items():
        river = remove_points(river, unwanted, description)
    upstream, downstream = find_reach_cuts(river, name, reach)
    joined = next(cut for cut in previous["cuts"] if cut["direction"] == "downstream")
    endpoints = to_points(joined["points"])
    if joined["neighbour"] != name or max(math.dist(p, q) for (_, p), q in zip(upstream, endpoints)) > SNAP_LIMIT:
        raise MapDataError(f"{name}: the upstream cut does not match that of {upstream_name}")
    upstream = [(crossing[0], point) for crossing, point in zip(upstream, endpoints)]
    left, right = banks_between(river, upstream, downstream, name)
    water = left + right[::-1]
    found = find_islands(islands, bounds, name)
    data = {
        "bounds": bounds,
        "water": flat(water),
        "cuts": describe_cuts(left, right, reach["upstream"], reach["downstream"]),
        "islands": [describe_island(island_name, ring, water) for island_name, ring in found],
        "centreLine": flat(find_centre_line(left, right, [ring for _, ring in found], name)),
        **describe_features({**ways, **areas}, holes, bounds, river, [ring for _, ring in islands]),
        "stub": describe_stub(river, islands, name, reach),
    }
    check_centre_line(name, data)
    check_joins({upstream_name: previous, name: data})
    seen = {building["id"] for building in previous["buildings"]}
    if any(building["id"] in seen for building in data["buildings"]):
        raise MapDataError(f"A building appears in both {upstream_name} and {name}")
    return data


def build_joining_reach(name, sources, previous_path, folder):
    """Write the file of one reach, joining the already published one upstream of it."""
    try:
        previous = read_reach(previous_path, JOINING[name]["upstream"][1])
        data = describe_joining_reach(sources, name, previous)
    except MapDataError as error:
        sys.exit(f"Nothing written. {error}")
    write_reach(name, data, folder)


if __name__ == "__main__":
    option = sys.argv[1].removeprefix("--") if len(sys.argv) > 1 else None
    if option == "town":
        build_town(sys.argv[2:-1], sys.argv[-1])
    elif option in JOINING:
        build_joining_reach(option, sys.argv[2:-2], *sys.argv[-2:])
    else:
        main(sys.argv[1:-2], *sys.argv[-2:])
