// Ready for every test, so that no model has to write these again
globalThis.differ = (expected, got) => ({ expected, got });
globalThis.near = (a, b) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
globalThis.same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
globalThis.FIXED = <<fixed>>;
