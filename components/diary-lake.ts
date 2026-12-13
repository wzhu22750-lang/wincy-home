// 冬日湖畔，所有笔触按固定种子绘制
type Point = [number, number];
export function paintLake(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d");
  if (!c) return;
  canvas.width = 2100;
  canvas.height = 600;
  c.scale(3, 3);
  let seed = 902;
  const r = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296,
    j = (n = 1) => n * (r() - 0.5);
  const line = (
    ps: Point[],
    w = 0.5,
    a = 0.85,
    col: string | CanvasGradient = "#161616",
    fill = false,
  ) => {
    c.beginPath();
    c.moveTo(...ps[0]);
    ps.slice(1).forEach((p) => c.lineTo(...p));
    c.globalAlpha = a;
    c.strokeStyle = c.fillStyle = col;
    c.lineWidth = w;
    c.lineCap = c.lineJoin = "round";
    if (fill) c.fill();
    else c.stroke();
  };
  const ink = (p: Point[], a = 1, color?: string | CanvasGradient) =>
      line(p, 1, a, color, true),
    stroke = (
      x: number,
      y: number,
      u: number,
      v: number,
      w: number,
      a = 0.85,
    ) =>
      line(
        [
          [x, y],
          [u, v],
        ],
        w,
        a,
      );
  const hill = (coords: Point[], alpha: number) => {
    let edge: Point[] = [],
      f = 0;
    for (let i = 1; i < coords.length; i++) {
      let [x, y] = coords[i - 1],
        [X, Y] = coords[i];
      for (let k = x; k < X; k++) {
        f = f * 0.92 + j(1.8);
        let h = y + ((Y - y) * (k - x)) / (X - x) + f + j(1);
        edge.push([k, h]);
        for (let t = 0; t < 6; t++) {
          let l = r() ** 2 * 24;
          stroke(
            k + j(2),
            h + l,
            k - 2 - r() * 4,
            h + l + r() * 7,
            0.35,
            alpha * r(),
          );
        }
      }
    }
    let grad = c.createLinearGradient(0, 52, 0, 139);
    grad.addColorStop(0, "#363636");
    grad.addColorStop(1, "#fff");
    ink([...edge, [700, 142], [0, 142]], alpha, grad);
    line(edge, 0.55, alpha);
  };
  hill(
    [
      [0, 142],
      [110, 114],
      [160, 119],
      [248, 91],
      [280, 95],
      [312, 86],
      [380, 98],
      [480, 67],
      [512, 75],
      [567, 56],
      [700, 106],
    ],
    0.23,
  );
  hill(
    [
      [0, 142],
      [70, 137],
      [156, 124],
      [196, 125],
      [290, 103],
      [320, 113],
      [369, 105],
      [420, 83],
      [450, 91],
      [488, 96],
      [600, 76],
      [700, 98],
    ],
    0.32,
  );
  hill(
    [
      [0, 147],
      [285, 136],
      [360, 115],
      [415, 106],
      [446, 108],
      [500, 100],
      [625, 110],
      [700, 105],
    ],
    0.43,
  );
  const house = (x: number, y: number, s: number) => {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    ink(
      [
        [-20, 0],
        [-20, -14],
        [20, -14],
        [20, 0],
      ],
      0.8,
      "#fafafa",
    );
    for (let i = -18; i <= 18; i += 3) stroke(i, 0, i, -13, 1.5, 0.7);
    for (let i = 0; i < 3; i++) stroke(-22, -i * 2, 22, -i * 2, 0.8, 0.8);
    ink(
      [
        [-28, -17],
        [-22, -16],
        [-9, -23],
        [0, -30],
        [11, -22],
        [23, -16],
        [29, -17],
        [21, -12],
        [-21, -12],
      ],
      0.9,
    );
    for (let i = -24; i < 25; i += 2) stroke(i * 0.35, -22, i, -14, 0.45, 0.5);
    stroke(-30, -18, -21, -15, 0.8, 0.9);
    stroke(30, -18, 21, -15, 0.8, 0.9);
    stroke(0, -29, 0, -35, 1, 0.8);
    c.restore();
  };
  for (let i = 0; i < 14; i++)
    house(327 + 18 * i, 128 + j(6), 0.32 + r() * 0.32);
  for (let i = 0; i < 3; i++) house(419, 106 - i * 10, 0.69 - i * 0.11);
  function tree(
    x: number,
    y: number,
    h: number,
    w: number,
    n: number,
    angle: number,
    alpha: number,
  ) {
    let X = x + h * Math.sin(angle),
      Y = y - h * Math.cos(angle),
      mx = (x + X) / 2 + j(h * 0.19),
      my = (y + Y) / 2 + j(2);
    line(
      [
        [x, y],
        [mx, my],
        [X, Y],
      ],
      w,
      alpha,
    );
    if (n <= 0) return;
    tree(
      X,
      Y,
      h * (0.68 + r() * 0.18),
      w * 0.72,
      n - 1,
      angle + j(0.91),
      alpha,
    );
    tree(
      X,
      Y,
      h * (0.54 + r() * 0.35),
      w * 0.54,
      n - 1,
      angle + (r() < 0.5 ? -1 : 1) * (0.36 + r() * 0.62),
      alpha,
    );
    if (r() < 0.54)
      tree(mx, my, h * 0.69, w * 0.53, n - 1, angle + j(2.2), alpha);
  }
  for (let i = 0; i < 120; i++) {
    let x = 265 + r() * 420,
      y = 134 + j(6);
    tree(
      x,
      y,
      (r() * 6 + 1) * Math.min((x - 260) / 80, 1),
      0.9,
      4,
      j(0.65),
      0.18 + r() * 0.4,
    );
    for (let a = 0; a < 19; a++)
      stroke(x + j(8), y + j(6), x + j(13), y + j(4), r(), 0.3);
  }
  for (let i = 0; i < 220; i++) {
    let x = 210 + r() * 485,
      y = 138 + j(6);
    stroke(x, y, x + j(86), y + j(1), r(), r() * 0.32);
  }
  for (let i = 0; i < 3; i++)
    tree(601 + i * 32, 149, 26 + r() * 12, 3.3, 8, -0.36 + j(0.58), 0.8);
  tree(561, 147, 32, 4.5, 8, -0.41, 0.95);
  tree(547, 147, 18, 2, 7, -0.28, 0.86);
  for (let i = 0; i < 65; i++)
    tree(487 + r() * 186, 149, r() * 5, 1.4, 5, j(1.7), 0.8);
  for (let i = 0; i < 760; i++) {
    let x = 473 + r() * 208,
      y = 149 + j(11);
    stroke(x, y, x + j(47), y + j(2), r() * 1.6, 0.64);
  }
  for (let i = 0; i < 1000; i++) {
    let x = 15 + r() * 665,
      y = 137 + r() * 55;
    stroke(x, y, x + j(41), y + j(0.8), 0.15 + r() * 0.6, r() * 0.26);
  }
  for (let i = 0; i < 660; i++) {
    let x = 540 + j(133),
      y = 155 + r() ** 2 * 40;
    stroke(x, y, x + j(30), y + j(1.3), r() * 1.2, r() * 0.33);
  }
  for (let [x, y, s] of [
    [190, 68, 1],
    [215, 58, 0.8],
    [224, 70, 0.55],
    [244, 51, 0.65],
    [171, 77, 0.6],
    [238, 63, 0.42],
  ]) {
    line(
      [
        [x - 6 * s, y - 3 * s],
        [x - 2 * s, y - 2 * s],
        [x, y],
        [x + 3 * s, y - 4 * s],
        [x + 6 * s, y - 5 * s],
      ],
      s,
      0.97,
    );
  }
  ink(
    [
      [137, 163],
      [153, 165],
      [193, 165],
      [204, 163],
      [196, 168],
      [148, 168],
    ],
    1,
  );
  ink(
    [
      [167, 164],
      [170, 157],
      [174, 155],
      [187, 155],
      [191, 158],
      [192, 165],
    ],
    0.95,
  );
  for (let i = 0; i < 5; i++)
    stroke(169 + i * 4, 157, 168 + i * 4, 164, 0.65, 0.4);
  ink([
    [151, 164],
    [155, 153],
    [157, 153],
    [160, 164],
  ]);
  ink([
    [152, 153],
    [156, 150],
    [160, 153],
  ]);
  stroke(155, 156, 164, 159, 1);
  stroke(165, 157, 139, 173, 0.85);
  for (let i = 0; i < 90; i++) {
    let x = 170 + j(55),
      y = 169 + r() ** 2 * 12;
    stroke(x, y, x + j(25), y + j(1), r(), 0.33);
  }
  c.globalCompositeOperation = "destination-in";
  let g = c.createLinearGradient(0, 0, 700, 0);
  for (let [v, a] of [
    [0, 0],
    [0.22, 1],
    [0.82, 1],
    [1, 0],
  ])
    g.addColorStop(v, "rgba(0,0,0," + a + ")");
  c.globalAlpha = 1;
  c.fillStyle = g;
  c.fillRect(0, 0, 700, 200);
  g = c.createLinearGradient(0, 0, 0, 200);
  for (let [v, a] of [
    [0, 0],
    [0.15, 1],
    [0.8, 1],
    [1, 0],
  ])
    g.addColorStop(v, "rgba(0,0,0," + a + ")");
  c.fillStyle = g;
  c.fillRect(0, 0, 700, 200);
}
