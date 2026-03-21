import React, { useRef, useEffect, useState, useCallback } from 'react';
import type { DrawTool, StrokeDataPayload, FillDataPayload, StrokeEvent } from '../../types/game';
import { useDrawing } from './useDrawing';
import { DrawTools } from './DrawTools';
import { renderStrokeBatch, floodFill, replayStrokes, denormalizePoint } from '../../utils/canvas';
import { WS_EVENTS } from '../../utils/ws-events';

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 450;

interface CanvasProps {
  isDrawer: boolean;
  pendingStrokes: StrokeDataPayload[];
  pendingFills: FillDataPayload[];
  canvasShouldClear: boolean;
  strokeReplay?: StrokeEvent[];
  onStrokeStart: (x: number, y: number, color: string, size: number, tool: DrawTool) => void;
  onStrokeMove: (points: [number, number][]) => void;
  onStrokeEnd: () => void;
  onFill: (x: number, y: number, color: string) => void;
  onClear: () => void;
  onCanvasClearAck: () => void;
  onStrokeAck: () => void;
  onFillAck: () => void;
  onUndo: () => void;
}

export function Canvas({
  isDrawer,
  pendingStrokes,
  pendingFills,
  canvasShouldClear,
  strokeReplay,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
  onFill,
  onClear,
  onCanvasClearAck,
  onStrokeAck,
  onFillAck,
  onUndo,
}: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [color, setColor] = useState('#000000');
  const [size, setSize] = useState(8);
  const [tool, setTool] = useState<DrawTool>('pen');

  // Track current receiver stroke state
  const rxState = useRef<{ color: string; size: number; tool: string; points: [number, number][] }>({
    color: '#000000', size: 8, tool: 'pen', points: []
  });

  const clearCanvas = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = '#0f0f1a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }, []);

  // Initial setup + replay on mount/replay change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    clearCanvas(ctx);
    if (strokeReplay && strokeReplay.length > 0) {
      replayStrokes(ctx, strokeReplay, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
  }, [strokeReplay, clearCanvas]);

  // Handle canvas clear signal
  useEffect(() => {
    if (!canvasShouldClear) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    clearCanvas(ctx);
    rxState.current.points = [];
    onCanvasClearAck();
  }, [canvasShouldClear, clearCanvas, onCanvasClearAck]);

  // Render incoming strokes from server (receiver side)
  useEffect(() => {
    if (isDrawer || pendingStrokes.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;

    for (const stroke of pendingStrokes) {
      if (stroke.kind === 'start') {
        rxState.current = {
          color: stroke.color ?? '#000000',
          size: stroke.size ?? 8,
          tool: stroke.tool ?? 'pen',
          points: stroke.x != null && stroke.y != null ? [[stroke.x, stroke.y]] : [],
        };
      } else if (stroke.kind === 'move' && stroke.points) {
        rxState.current.points = rxState.current.points.concat(stroke.points);
        renderStrokeBatch(
          ctx,
          rxState.current.points,
          rxState.current.color,
          rxState.current.size,
          rxState.current.tool,
          CANVAS_WIDTH,
          CANVAS_HEIGHT
        );
      } else if (stroke.kind === 'end') {
        rxState.current.points = [];
      }
    }
    onStrokeAck();
  }, [pendingStrokes, isDrawer, onStrokeAck]);

  // Render fill operations
  useEffect(() => {
    if (pendingFills.length === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    for (const fill of pendingFills) {
      const [px, py] = denormalizePoint(fill.x, fill.y, CANVAS_WIDTH, CANVAS_HEIGHT);
      floodFill(ctx, px, py, fill.color);
    }
    onFillAck();
  }, [pendingFills, onFillAck]);

  // Local drawing (drawer only) — render directly to canvas
  const handleStrokeStart = useCallback((x: number, y: number, color: string, size: number, tool: DrawTool) => {
    if (tool === 'fill') return; // Fill handled separately
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const [px, py] = denormalizePoint(x, y, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.beginPath();
    ctx.moveTo(px, py);
    onStrokeStart(x, y, color, size, tool);
  }, [onStrokeStart]);

  const handleStrokeMove = useCallback((points: [number, number][]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    renderStrokeBatch(ctx, points, color, size, tool, CANVAS_WIDTH, CANVAS_HEIGHT);
    onStrokeMove(points);
  }, [color, size, tool, onStrokeMove]);

  const handleFill = useCallback((nx: number, ny: number, c: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const [px, py] = denormalizePoint(nx, ny, CANVAS_WIDTH, CANVAS_HEIGHT);
    floodFill(ctx, px, py, c);
    onFill(nx, ny, c);
  }, [onFill]);

  useDrawing({
    canvasRef,
    enabled: isDrawer,
    drawingState: { color, size, tool },
    onStrokeStart: handleStrokeStart,
    onStrokeMove: handleStrokeMove,
    onStrokeEnd,
    onFill: handleFill,
  });

  return (
    <div className="canvas-wrapper">
      <div className="canvas-container" style={{ aspectRatio: '16/9' }}>
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className={`main-canvas ${isDrawer ? 'drawing-cursor' : 'view-cursor'}`}
          id="drawing-canvas"
        />
        {!isDrawer && (
          <div className="canvas-overlay-text">👀 Watching...</div>
        )}
      </div>
      {isDrawer && (
        <DrawTools
          color={color}
          size={size}
          tool={tool}
          onColorChange={setColor}
          onSizeChange={setSize}
          onToolChange={setTool}
          onClear={onClear}
          onUndo={onUndo}
        />
      )}
    </div>
  );
}
