import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFlowParticles,
  stepFlowParticles,
  type FlowParticle,
} from './particles';

test('createFlowParticles builds deterministic particles within bounds', () => {
  const a = createFlowParticles(50, 1200, 800, 99);
  const b = createFlowParticles(50, 1200, 800, 99);
  assert.equal(a.length, 50);
  assert.deepEqual(a, b);
  for (const p of a) {
    assert.ok(p.x >= 0 && p.x <= 1200);
    assert.ok(p.y >= 0 && p.y <= 800);
  }
});

test('stepFlowParticles applies orbital swirl force to particles near pointer', () => {
  const p: FlowParticle = {
    x: 200,
    y: 100,
    vx: 0,
    vy: 0,
    size: 2,
    alpha: 0.8,
    phase: 0,
    speed: 1,
    hue: 'gold',
  };

  stepFlowParticles(
    [p],
    1200,
    800,
    { x: 150, y: 100, active: true },
    0,
    {
      swirlRadius: 200,
      swirlTangentialForce: 0.5,
      swirlRadialPull: 0.1,
      damping: 1,
      baseDriftSpeed: 0,
    },
  );

  // Tangent at (+dx, 0) from pointer pulls downward (-ny, nx) => vy < 0 since dx = -50, dy = 0 => nx = -1 => ny = 0, vy += nx * 0.5 < 0
  assert.ok(Math.abs(p.vy) > 0.1, 'particle near pointer should gain tangential orbital velocity');
});

test('stepFlowParticles wraps particles seamlessly across viewport boundaries', () => {
  const p: FlowParticle = {
    x: 1215,
    y: -15,
    vx: 1,
    vy: -1,
    size: 2,
    alpha: 0.7,
    phase: 0,
    speed: 1,
    hue: 'turquoise',
  };

  stepFlowParticles([p], 1200, 800, { x: 0, y: 0, active: false }, 0);
  assert.ok(p.x < 1200 && p.x >= -12);
  assert.ok(p.y > 0 && p.y <= 812);
});
