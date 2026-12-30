import { describe, expect, test } from "vitest";
import { Clock } from "./clock.ts";

/** Ten steps of a second each. Things move in the first half of it. */
const FILM = { steps: 10, step: 1000, moves: 0.5 };
const clock = (still = false) => new Clock(FILM, still);

/** Lets time pass until nothing moves any more. */
function settle(one: Clock): number {
  let time = 0;
  while (one.running && time < 60_000) {
    one.tick(10);
    time += 10;
  }
  return time;
}

describe("playing", () => {
  test("goes to the end, takes as long as it should, and starts again from there", () => {
    const one = clock();
    one.play();
    expect(settle(one)).toBeCloseTo(9000, -2);
    expect([one.moment, one.playing]).toEqual([10, false]);
    one.play();
    expect([one.moment, one.playing]).toEqual([1, true]);
  });

  test("at another speed", () => {
    for (const speed of [0.5, 2, 4]) {
      const one = clock();
      one.speed = speed;
      one.play();
      expect(settle(one)).toBeCloseTo(9000 / speed, -2);
    }
  });

  test("a pause lets everything arrive, so it never rests between two steps", () => {
    for (const time of [10, 300, 700, 990]) {
      const one = clock();
      one.play();
      one.tick(2000 + time);
      one.pause();
      expect(one.playing).toBe(false);
      settle(one);
      expect(one.moment).toBe(4);
    }
  });

  test("one step alone has nothing to play", () => {
    const one = new Clock({ steps: 1, step: 1000, moves: 0.5 });
    one.play();
    expect(one.running).toBe(false);
  });
});

describe("single steps", () => {
  test("forward and back only take the time in which things move", () => {
    const one = clock();
    one.forward();
    expect(settle(one)).toBeCloseTo(500, -2);
    expect(one.moment).toBe(2);
    one.back();
    expect(settle(one)).toBeCloseTo(500, -2);
    expect(one.moment).toBe(1);
  });

  test("stop at both ends", () => {
    const one = clock();
    one.back();
    expect([one.moment, one.running]).toEqual([1, false]);
    one.go(10);
    one.forward();
    expect([one.moment, one.running]).toEqual([10, false]);
  });

  test("pressed quickly, each press counts", () => {
    const one = clock();
    for (let i = 0; i < 4; i++) {
      one.forward();
      one.tick(100);
    }
    settle(one);
    expect(one.moment).toBe(5);
    for (let i = 0; i < 3; i++) {
      one.back();
      one.tick(100);
    }
    settle(one);
    expect(one.moment).toBe(2);
  });

  test("back in the middle of a movement returns to where it came from, and forward goes on from there", () => {
    const one = clock();
    one.go(5);
    one.forward();
    one.tick(200);
    one.back();
    expect(one.moment).toBeCloseTo(5.2);
    settle(one);
    expect(one.moment).toBe(5);
    one.back();
    one.tick(200);
    one.forward();
    settle(one);
    expect(one.moment).toBe(5);
  });

  test("stop the playing", () => {
    const one = clock();
    one.play();
    one.tick(3200);
    one.forward();
    settle(one);
    expect([one.moment, one.playing]).toEqual([6, false]);
  });
});

test("a jump and a restart are there at once, and don't stop the playing", () => {
  const one = clock();
  one.play();
  one.tick(3200);
  one.go(8);
  expect([one.moment, one.playing]).toEqual([8, true]);
  one.restart();
  expect([one.moment, one.playing]).toEqual([1, true]);
  one.go(99);
  expect(one.moment).toBe(10);
  one.go(-3);
  expect(one.moment).toBe(1);
});

test("with less motion, single steps and pauses don't slide", () => {
  const one = clock(true);
  one.forward();
  expect([one.moment, one.running]).toEqual([2, false]);
  one.back();
  expect([one.moment, one.running]).toEqual([1, false]);
  one.play();
  one.tick(1300);
  one.pause();
  expect([one.moment, one.running]).toEqual([3, false]);
});
