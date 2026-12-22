// The rim of what opens (V119, decision 1253): a lens. What lies behind bends inward over the last
// px, as at the edge of a thick piece of glass, and only further in does the frost begin
// (ui/glass.css). Chromium alone takes an SVG filter as a backdrop: elsewhere a pop-over keeps the
// plain frost.

/** How many px of the edge bend, and how far a ray is moved at the very edge. */
const RIM = 16;
const BEND = 22;
/** Filters kept: a menu opens at the few sizes its lines give it. */
const KEPT = 24;
const SVG = 'http://www.w3.org/2000/svg';

/** One size's filter in the page, and its frost's mask. */
interface Rim {
  filter: SVGFilterElement;
  frost: string;
}

const made = new Map<string, Rim>();
let holder: SVGSVGElement | undefined;

/** For a point of a box, how far inside its rounded edge it is, and which way is out. */
export function edgeOf(
  x: number,
  y: number,
  { width, height, radius }: { width: number; height: number; radius: number },
): { inside: number; out: [number, number] } {
  const px = x - width / 2;
  const py = y - height / 2;
  const qx = Math.abs(px) - (width / 2 - radius);
  const qy = Math.abs(py) - (height / 2 - radius);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  const corner = Math.hypot(ox, oy);
  const inside = radius - corner - Math.min(Math.max(qx, qy), 0);
  if (corner > 0)
    return { inside, out: [(ox / corner) * Math.sign(px), (oy / corner) * Math.sign(py)] };
  return { inside, out: qx > qy ? [Math.sign(px), 0] : [0, Math.sign(py)] };
}

/** The two pictures of a size: how far each px is moved (red across, green down), and the frost. */
function pictures(width: number, height: number, radius: number): { bend: string; frost: string } {
  const drawn = [0, 1].map(() =>
    Object.assign(document.createElement('canvas'), { width, height }),
  ) as [HTMLCanvasElement, HTMLCanvasElement];
  const [bend, frost] = drawn;
  const b = bend.getContext('2d');
  const f = frost.getContext('2d');
  if (!b || !f) return { bend: '', frost: '' };
  const bends = b.createImageData(width, height);
  const frosts = f.createImageData(width, height);
  const box = { width, height, radius };
  // Only the edge bends: the middle is one value, filled at once.
  new Uint32Array(bends.data.buffer).fill(0xff808080);
  new Uint32Array(frosts.data.buffer).fill(0xff000000);
  const deep = Math.ceil(RIM + radius);
  for (let y = 0; y < height; y++) {
    const edgeRow = y < deep || y >= height - deep;
    for (let x = 0; x < width; x++) {
      if (!edgeRow && x === deep && width > 2 * deep) x = width - deep;
      const { inside, out } = edgeOf(x + 0.5, y + 0.5, box);
      const near = Math.min(1, Math.max(0, 1 - inside / RIM));
      const much = near * near; // flat inside, steeper to the edge
      const at = (y * width + x) * 4;
      bends.data[at] = 128 - 127 * out[0] * much;
      bends.data[at + 1] = 128 - 127 * out[1] * much;
      const s = Math.min(1, Math.max(0, (inside - 1) / (RIM * 0.7)));
      frosts.data[at + 3] = 255 * s * s * (3 - 2 * s);
    }
  }
  b.putImageData(bends, 0, 0);
  f.putImageData(frosts, 0, 0);
  return { bend: bend.toDataURL(), frost: frost.toDataURL() };
}

/** The filter of a size, made once; the oldest goes when there are many. */
function rimOf(width: number, height: number, radius: number): { id: string; frost: string } {
  const id = `rim-${width}-${height}-${radius}`;
  const kept = made.get(id);
  if (kept) {
    made.delete(id);
    made.set(id, kept);
    return { id, frost: kept.frost };
  }
  if (!holder) {
    holder = document.createElementNS(SVG, 'svg');
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.setAttribute('aria-hidden', 'true');
    holder.style.position = 'absolute';
    document.body.append(holder);
  }
  const { bend, frost } = pictures(width, height, radius);
  const filter = document.createElementNS(SVG, 'filter');
  const whole = { x: 0, y: 0, width, height };
  for (const [name, value] of Object.entries({
    ...whole,
    id,
    filterUnits: 'userSpaceOnUse',
    primitiveUnits: 'userSpaceOnUse',
    'color-interpolation-filters': 'sRGB',
  }))
    filter.setAttribute(name, String(value));
  const picture = document.createElementNS(SVG, 'feImage');
  for (const [name, value] of Object.entries({ ...whole, href: bend, result: 'bend' }))
    picture.setAttribute(name, String(value));
  const lens = document.createElementNS(SVG, 'feDisplacementMap');
  for (const [name, value] of Object.entries({
    in: 'SourceGraphic',
    in2: 'bend',
    scale: BEND * 2,
    xChannelSelector: 'R',
    yChannelSelector: 'G',
  }))
    lens.setAttribute(name, String(value));
  filter.append(picture, lens);
  holder.append(filter);
  made.set(id, { filter, frost });
  const oldest = made.keys().next().value;
  if (made.size > KEPT && oldest !== undefined) {
    made.get(oldest)?.filter.remove();
    made.delete(oldest);
  }
  return { id, frost };
}

/** Whether the browser bends a backdrop: Chromium's own engine, told by its brands. */
const bends = (): boolean => {
  const { userAgentData } = navigator as { userAgentData?: { brands?: { brand: string }[] } };
  return userAgentData?.brands?.some(({ brand }) => brand === 'Chromium') ?? false;
};

/**
 * A `ref` for whatever opens over the page (`.over`): its rim bends what lies behind it, at the size
 * it has now and at any it takes. Nothing without glass, and nothing where the browser cannot.
 */
export function glassRim(element: HTMLElement | null): (() => void) | undefined {
  if (!element || document.documentElement.dataset.glass === undefined || !bends()) return;
  const draw = () => {
    const [width, height] = [element.offsetWidth, element.offsetHeight];
    // Hidden, or too thin to have a middle.
    if (width < RIM || height < RIM) return;
    const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
    const { id, frost } = rimOf(width, height, radius);
    element.style.setProperty('--rim', `url(#${id})`);
    element.style.setProperty('--frost', `url(${frost})`);
    element.classList.add('rimmed');
  };
  draw();
  const sizes = new ResizeObserver(draw);
  sizes.observe(element);
  return () => sizes.disconnect();
}
