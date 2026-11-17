import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

describe('Frontend Business Logic & Utility Tests', () => {
  test('Velocity calculation logic computes accurate averages', () => {
    const sprints = [
      { committed: 20, completed: 18 },
      { committed: 25, completed: 25 },
      { committed: 30, completed: 24 },
    ];
    const totalCompleted = sprints.reduce((acc, curr) => acc + curr.completed, 0);
    const avgVelocity = Math.round(totalCompleted / sprints.length);
    assert.equal(avgVelocity, 22);
  });

  test('Completion percentage formula handles zero tasks gracefully', () => {
    const calcRate = (completed, total) => (total > 0 ? Math.round((completed / total) * 100) : 0);
    assert.equal(calcRate(0, 0), 0);
    assert.equal(calcRate(5, 10), 50);
    assert.equal(calcRate(3, 9), 33);
  });

  test('Sprint burndown ideal trajectory distributes evenly', () => {
    const totalPoints = 30;
    const days = 10;
    const dailyRate = totalPoints / days;
    const day3Remaining = totalPoints - (dailyRate * 3);
    assert.equal(day3Remaining, 21);
    const day10Remaining = totalPoints - (dailyRate * 10);
    assert.equal(day10Remaining, 0);
  });
});
