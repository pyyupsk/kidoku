export type Hsl = { hue: number; saturation: number; lightness: number };

// Reads #RRGGBB. A color that is not ready yet starts as a middle red.
export function readHsl(color: string): Hsl {
  if (!/^#[\da-f]{6}/i.test(color)) {
    return { hue: 0, saturation: 70, lightness: 50 };
  }

  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (at) => Number.parseInt(color.slice(at, at + 2), 16) / 255,
  );
  const max = Math.max(red, green, blue);
  const range = max - Math.min(red, green, blue);
  const lightness = max - range / 2;
  let hue = 0;

  if (range > 0 && max === red) {
    hue = ((green - blue) / range + 6) % 6;
  } else if (range > 0 && max === green) {
    hue = (blue - red) / range + 2;
  } else if (range > 0) {
    hue = (red - green) / range + 4;
  }

  return {
    hue: Math.round(hue * 60),
    saturation: Math.round(range > 0 ? (range / (1 - Math.abs(2 * lightness - 1))) * 100 : 0),
    lightness: Math.round(lightness * 100),
  };
}

export function printHex({ hue, saturation, lightness }: Hsl) {
  const light = lightness / 100;
  const reach = (saturation / 100) * Math.min(light, 1 - light);
  const parts = [0, 8, 4].map((offset) => {
    const turn = (offset + hue / 30) % 12;
    const part = light - reach * Math.max(-1, Math.min(turn - 3, 9 - turn, 1));

    return Math.round(part * 255)
      .toString(16)
      .padStart(2, '0');
  });

  return `#${parts.join('')}`.toUpperCase();
}
