import type { StrokeDataPayload, FillDataPayload } from '../types/game';

// ── Coordinate helpers ───────────────────────────────────────────────────────

export function normalizePoint(
  x: number,
  y: number,
  canvasWidth: number,
  canvasHeight: number
): [number, number] {
  return [x / canvasWidth, y / canvasHeight];
}

export function denormalizePoint(
  nx: number,
  ny: number,
  canvasWidth: number,
  canvasHeight: number
): [number, number] {
  return [nx * canvasWidth, ny * canvasHeight];
}

// ── Stroke rendering ─────────────────────────────────────────────────────────

/**
 * Renders a batch of normalized points onto a canvas context using
 * quadratic bezier curves for smooth strokes (no jagged polylines).
 */
export function renderStrokeBatch(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  color: string,
  size: number,
  tool: string,
  W: number,
  H: number
) {
  const denorm = points.map(([x, y]) => [x * W, y * H] as [number, number]);
  if (denorm.length < 2) {
    if (denorm.length === 1) {
      ctx.fillStyle = tool === 'eraser' ? '#0f0f1a' : color;
      ctx.beginPath();
      ctx.arc(denorm[0][0], denorm[0][1], size / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size;
  ctx.strokeStyle = tool === 'eraser' ? '#0f0f1a' : color;

  if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'source-over';
  } else {
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.beginPath();
  ctx.moveTo(denorm[0][0], denorm[0][1]);
  for (let i = 1; i < denorm.length - 1; i++) {
    const mx = (denorm[i][0] + denorm[i + 1][0]) / 2;
    const my = (denorm[i][1] + denorm[i + 1][1]) / 2;
    ctx.quadraticCurveTo(denorm[i][0], denorm[i][1], mx, my);
  }
  ctx.lineTo(denorm[denorm.length - 1][0], denorm[denorm.length - 1][1]);
  ctx.stroke();
}

// ── Flood fill (bucket tool) ─────────────────────────────────────────────────

export function floodFill(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillColorHex: string
) {
  const canvas = ctx.canvas;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const fillColor = hexToRgba(fillColorHex);
  const startIdx = (Math.floor(startY) * canvas.width + Math.floor(startX)) * 4;
  const startColor = [data[startIdx], data[startIdx + 1], data[startIdx + 2], data[startIdx + 3]];

  // Don't fill if same color
  if (colorMatch(startColor, fillColor)) return;

  const stack: number[] = [startIdx];
  const visited = new Uint8Array(data.length / 4);

  while (stack.length > 0) {
    const idx = stack.pop()!;
    const pixIdx = idx;
    if (visited[pixIdx / 4]) continue;
    visited[pixIdx / 4] = 1;

    if (!colorMatch([data[pixIdx], data[pixIdx + 1], data[pixIdx + 2], data[pixIdx + 3]], startColor)) continue;

    data[pixIdx] = fillColor[0];
    data[pixIdx + 1] = fillColor[1];
    data[pixIdx + 2] = fillColor[2];
    data[pixIdx + 3] = fillColor[3];

    const x = (pixIdx / 4) % canvas.width;
    const y = Math.floor((pixIdx / 4) / canvas.width);

    if (x > 0) stack.push(pixIdx - 4);
    if (x < canvas.width - 1) stack.push(pixIdx + 4);
    if (y > 0) stack.push(pixIdx - canvas.width * 4);
    if (y < canvas.height - 1) stack.push(pixIdx + canvas.width * 4);
  }

  ctx.putImageData(imageData, 0, 0);
}

function hexToRgba(hex: string): [number, number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b, 255];
}

function colorMatch(a: number[], b: number[]): boolean {
  return Math.abs(a[0] - b[0]) < 15 &&
    Math.abs(a[1] - b[1]) < 15 &&
    Math.abs(a[2] - b[2]) < 15 &&
    Math.abs(a[3] - b[3]) < 15;
}

// ── Replay helpers ────────────────────────────────────────────────────────────

/** Replay all strokes from the buffer instantly (for late joiners). */
export function replayStrokes(
  ctx: CanvasRenderingContext2D,
  events: { type: string; payload: Record<string, unknown>; player_id: string }[],
  W: number,
  H: number
) {
  let currentPoints: [number, number][] = [];
  let currentColor = '#ffffff';
  let currentSize = 4;
  let currentTool = 'pen';
  let startX = 0;
  let startY = 0;

  for (const ev of events) {
    if (ev.type === 'stroke_start') {
      const p = ev.payload as { x: number; y: number; color: string; size: number; tool: string };
      currentColor = p.color;
      currentSize = p.size;
      currentTool = p.tool;
      startX = p.x;
      startY = p.y;
      currentPoints = [[p.x, p.y]];
    } else if (ev.type === 'stroke_move') {
      const p = ev.payload as { points: [number, number][] };
      currentPoints = currentPoints.concat(p.points);
    } else if (ev.type === 'stroke_end') {
      renderStrokeBatch(ctx, currentPoints, currentColor, currentSize, currentTool, W, H);
      currentPoints = [];
    } else if (ev.type === 'fill') {
      const p = ev.payload as { x: number; y: number; color: string };
      floodFill(ctx, p.x * W, p.y * H, p.color);
    }
  }
}
