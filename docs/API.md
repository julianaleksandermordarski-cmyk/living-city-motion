# API notes

Each agent requires a unique id and numeric position.x, position.y and position.z. Optional fields include moving (boolean), indoors (boolean), yaw (radians) and route (array of x/z waypoints). The adapter treats snapshots as read-only and exposes derived display records. Input snapshots should be treated as immutable by callers.

Building footprints use id, kind, x, y, w and h, in grid coordinates. The current implementation converts these to world units with a fixed factor of three and adds a small padding. Parks and cemeteries are excluded from obstacle checks. Coordinates outside the supported range are rejected except the legacy hidden-indoor sentinel (-100000 on x/z). 

Movement is an interpolation aid, not a pathfinder, collision solver or game engine. Large jumps and blocked segments snap to the authoritative position. The adapter does not validate whether the authoritative state itself is physically valid. Route reconstruction uses prior accepted waypoints only. Frame durations are capped at 0.65 seconds. Nested source metadata may be shared; do not mutate it through display records.

Options: maxGlideMeters (7.2), walkSpeed (2.65), force (20). Use a new instance per simulation world.
