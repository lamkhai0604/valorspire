const SIZE = { width: 853, height: 1280 } as const;
const done = new Map<string, Promise<HTMLCanvasElement>>();

/**
 * The full-body paintings are on off-white paper, a little different for each.
 * This lifts the paper to pure white, so `mix-blend-mode: multiply` hides it
 * and the painted shadow stays.
 */
export function paperArt(url: string): Promise<HTMLCanvasElement> {
  const known = done.get(url);
  if (known) return known;
  const work = (async () => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(image, 0, 0, SIZE.width, SIZE.height);
    const picture = g.getImageData(0, 0, SIZE.width, SIZE.height);
    const { data } = picture;
    // The top rows are always bare paper.
    const paper = [0, 1, 2].map((c) => {
      let sum = 0;
      for (let i = c; i < SIZE.width * 20 * 4; i += 4) sum += data[i]!;
      return sum / (SIZE.width * 20) - 6;
    });
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, (data[i + c]! * 255) / paper[c]!);
    g.putImageData(picture, 0, 0);
    return canvas;
  })();
  done.set(url, work);
  work.catch(() => done.delete(url));
  return work;
}
