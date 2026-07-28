/*
 * Client movement contract. server/main.py implements this exact integer-tick
 * algorithm in Python. Keep both versions aligned for reconciliation to converge.
 */
export const WORLD = { width: 1120, height: 650, radius: 15, movePerTick: 8 };
export const OBSTACLES = [
  { x: 455, y: 226, w: 210, h: 28 }, { x: 546, y: 358, w: 28, h: 165 },
  { x: 149, y: 154, w: 115, h: 27 }, { x: 848, y: 457, w: 119, h: 28 },
  { x: 176, y: 459, w: 29, h: 95 }, { x: 892, y: 114, w: 29, h: 96 },
];

export function collidesWithObstacle(x, y) {
  return OBSTACLES.some((box) => {
    const closeX = Math.max(box.x, Math.min(x, box.x + box.w));
    const closeY = Math.max(box.y, Math.min(y, box.y + box.h));
    return (x - closeX) ** 2 + (y - closeY) ** 2 < (WORLD.radius + 2) ** 2;
  });
}

export function stepPosition(position, input) {
  const xAxis = Number(Boolean(input.right)) - Number(Boolean(input.left));
  const yAxis = Number(Boolean(input.down)) - Number(Boolean(input.up));
  if (!xAxis && !yAxis) return { ...position, direction: position.direction || { x: 1, y: 0 } };

  const xStep = xAxis && yAxis ? (xAxis > 0 ? 6 : -6) : xAxis * WORLD.movePerTick;
  const yStep = xAxis && yAxis ? (yAxis > 0 ? 6 : -6) : yAxis * WORLD.movePerTick;
  const x = Math.max(WORLD.radius + 14, Math.min(WORLD.width - WORLD.radius - 14, position.x + xStep));
  const y = Math.max(WORLD.radius + 14, Math.min(WORLD.height - WORLD.radius - 14, position.y + yStep));
  const resolvedX = collidesWithObstacle(x, position.y) ? position.x : x;
  return {
    ...position,
    x: resolvedX,
    // Match server/main.py: y collision is evaluated after a permitted x move.
    y: collidesWithObstacle(resolvedX, y) ? position.y : y,
    direction: { x: Math.sign(xAxis), y: Math.sign(yAxis) },
  };
}
