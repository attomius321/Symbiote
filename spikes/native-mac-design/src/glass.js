// The rim of what floats (a popover, a menu): a lens. What lies behind bends inward over the last
// px, as at the edge of a thick piece of glass, and only further in does the frost begin. Chromium
// alone takes an SVG filter as a backdrop; elsewhere the pieces keep the plain frost of glass.css.
{
  const RIM = 16; // px of the edge that bend
  const BEND = 22; // px a ray is moved at the very edge
  const NS = 'http://www.w3.org/2000/svg';
  const holder = document.createElementNS(NS, 'svg');
  holder.setAttribute('width', 0);
  holder.setAttribute('height', 0);
  holder.setAttribute('aria-hidden', 'true');
  holder.style.position = 'absolute';
  document.body.append(holder);
  const made = new Map();

  /** For a box of this size: how far each px is moved (red: across, green: down), and where the frost lies. */
  const maps = (w, h, r) => {
    const canvas = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const bend = canvas();
    const frost = canvas();
    const [b, f] = [bend, frost].map((c) => c.getContext('2d'));
    const bi = b.createImageData(w, h);
    const fi = f.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Distance to the rounded edge, and which way is out.
        const px = x + 0.5 - w / 2;
        const py = y + 0.5 - h / 2;
        const qx = Math.abs(px) - (w / 2 - r);
        const qy = Math.abs(py) - (h / 2 - r);
        const ox = Math.max(qx, 0);
        const oy = Math.max(qy, 0);
        const corner = Math.hypot(ox, oy);
        const d = r - corner - Math.min(Math.max(qx, qy), 0);
        const [nx, ny] = corner ? [(ox / corner) * Math.sign(px), (oy / corner) * Math.sign(py)] : qx > qy ? [Math.sign(px), 0] : [0, Math.sign(py)];
        const t = Math.min(1, Math.max(0, 1 - d / RIM));
        const much = t * t; // flat inside, steeper to the edge
        const i = (y * w + x) * 4;
        bi.data[i] = 128 - 127 * nx * much;
        bi.data[i + 1] = 128 - 127 * ny * much;
        bi.data[i + 2] = 128;
        bi.data[i + 3] = 255;
        const s = Math.min(1, Math.max(0, (d - 1) / (RIM * 0.7)));
        fi.data[i + 3] = 255 * s * s * (3 - 2 * s);
      }
    b.putImageData(bi, 0, 0);
    f.putImageData(fi, 0, 0);
    return [bend.toDataURL(), frost.toDataURL()];
  };

  window.glassRim = (el) => {
    const [w, h] = [el.offsetWidth, el.offsetHeight];
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const key = `rim-${w}-${h}-${r}`;
    if (!made.has(key)) {
      const [bend, frost] = maps(w, h, r);
      const filter = document.createElementNS(NS, 'filter');
      for (const [k, v] of Object.entries({ id: key, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) filter.setAttribute(k, v);
      filter.innerHTML = `<feImage href="${bend}" x="0" y="0" width="${w}" height="${h}" result="bend"/><feDisplacementMap in="SourceGraphic" in2="bend" scale="${BEND * 2}" xChannelSelector="R" yChannelSelector="G"/>`;
      holder.append(filter);
      made.set(key, frost);
    }
    el.style.setProperty('--rim', `url(#${key})`);
    el.style.setProperty('--frost', `url(${made.get(key)})`);
    el.classList.add('rimmed');
  };
}
