import assert from "node:assert/strict";
import { WORLD, collidesWithObstacle, stepPosition } from "../js/simulation.js";

const start = { x: 175, y: 323, direction: { x: 1, y: 0 } };
assert.deepEqual(stepPosition(start, { right: true }), { x: 183, y: 323, direction: { x: 1, y: 0 } });
assert.deepEqual(stepPosition(start, { right: true, down: true }), { x: 181, y: 329, direction: { x: 1, y: 1 } });
assert.equal(collidesWithObstacle(460, 230), true);
assert.equal(stepPosition({ x: WORLD.width - WORLD.radius - 14, y: 323 }, { right: true }).x, WORLD.width - WORLD.radius - 14);
console.log("client simulation contract: passed");
