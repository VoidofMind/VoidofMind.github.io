(() => {
  "use strict";

  const WIDTH = 256;
  const HEIGHT = 256;
  const INTERVAL_MS = 5000;

  const random = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = t => t * t * (3 - 2 * t);

  function makeGrid(size) {
    return {
      width: size,
      height: size,
      values: Float32Array.from({ length: size * size }, () => Math.random())
    };
  }

  function sampleGrid(grid, x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const tx = smooth(x - x0), ty = smooth(y - y0);
    const wrapX = n => (n % grid.width + grid.width) % grid.width;
    const wrapY = n => (n % grid.height + grid.height) % grid.height;
    const at = (ix, iy) => grid.values[wrapY(iy) * grid.width + wrapX(ix)];

    const a = at(x0, y0), b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
    const top = a + (b - a) * tx;
    const bottom = c + (d - c) * tx;
    return top + (bottom - top) * ty;
  }

  function generateTexture() {
    // Randomize all three controls for every generation.
    const parameters = {
      noiseScale: Math.round(random(2, 12) * 10) / 10,
      filmOpacity: Math.round(random(5, 65) * 10) / 10, // percent
      patchSize: Math.round(random(12, 70) * 10) / 10  // pixels
    };

    const grids = [];
    for (let octave = 0; octave < 5; octave++) {
      const side = Math.max(3, Math.ceil(parameters.noiseScale * (2 ** octave)) + 2);
      grids.push(makeGrid(side));
    }

    function noise(x, y) {
      let total = 0, amplitude = 0.55, normalization = 0;
      for (const grid of grids) {
        total += sampleGrid(grid, x / WIDTH * grid.width, y / HEIGHT * grid.height) * amplitude;
        normalization += amplitude;
        amplitude *= 0.52;
      }
      return total / normalization;
    }

    const colors = Array.from({ length: 18 }, () => ({
      x: random(0, WIDTH),
      y: random(0, HEIGHT),
      radius: random(parameters.patchSize * 0.55, parameters.patchSize * 1.8),
      rgb: [random(35, 255), random(35, 255), random(35, 255)],
      strength: random(0.25, 0.9)
    }));

    const rgba = new Uint8Array(WIDTH * HEIGHT * 4);

    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const n = noise(x, y);
        const ridge = Math.max(0, 1 - Math.abs(n - 0.52) * 2.15);

        let r = 35 + n * 105 + ridge * 22;
        let g = 42 + n * 100 + ridge * 18;
        let b = 52 + n * 92 + ridge * 14;

        let weight = 0, filmR = 0, filmG = 0, filmB = 0;
        for (const color of colors) {
          const dx = x - color.x, dy = y - color.y;
          const influence = Math.exp(-(dx * dx + dy * dy) /
            (2 * color.radius * color.radius)) * color.strength;
          weight += influence;
          filmR += color.rgb[0] * influence;
          filmG += color.rgb[1] * influence;
          filmB += color.rgb[2] * influence;
        }

        if (weight > 0) {
          const alpha = Math.min(parameters.filmOpacity / 100,
            weight * parameters.filmOpacity / 100 * 1.7);
          r = r * (1 - alpha) + (filmR / weight) * alpha;
          g = g * (1 - alpha) + (filmG / weight) * alpha;
          b = b * (1 - alpha) + (filmB / weight) * alpha;
        }

        const index = (y * WIDTH + x) * 4;
        rgba[index] = clamp(Math.round(r), 0, 255);
        rgba[index + 1] = clamp(Math.round(g), 0, 255);
        rgba[index + 2] = clamp(Math.round(b), 0, 255);
        rgba[index + 3] = 255;
      }
    }

    return {
      id: `texture-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      generatedAt: new Date().toISOString(),
      width: WIDTH,
      height: HEIGHT,
      format: "RGBA8",
      parameters,
      // Raw pixel bytes in row-major RGBA order.
      data: rgba
    };
  }

  let intervalId = null;

  function startTextureStream(onData, intervalMs = INTERVAL_MS) {
    if (typeof onData !== "function") {
      throw new TypeError("startTextureStream requires an onData callback.");
    }
    stopTextureStream();

    const emit = () => onData(generateTexture());
    emit(); // Return the first data set immediately.
    intervalId = setInterval(emit, intervalMs);

    return stopTextureStream;
  }

  function stopTextureStream() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  const api = { generateTexture, startTextureStream, stopTextureStream };

  // Browser global and CommonJS support.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    globalThis.TextureGenerator = api;
  }
})();
