import { useRef, useCallback, useEffect } from 'react';
import type { DrawTool } from '../../types/game';
import { normalizePoint } from '../../utils/canvas';

const THROTTLE_MS = 16; // ~60fps

export interface DrawingState {
  color: string;
  size: number;
  tool: DrawTool;
}

export interface UseDrawingOptions {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled: boolean;       // only true when this player is the drawer
  drawingState: DrawingState;
  onStrokeStart: (x: number, y: number, color: string, size: number, tool: DrawTool) => void;
  onStrokeMove: (points: [number, number][]) => void;
  onStrokeEnd: () => void;
  onFill: (x: number, y: number, color: string) => void;
}

export function useDrawing({
  canvasRef,
  enabled,
  drawingState,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
  onFill,
}: UseDrawingOptions) {
  const isDrawing = useRef(false);
  const pointBuffer = useRef<[number, number][]>([]);
  const lastSentRef = useRef(0);
  const currentPoints = useRef<[number, number][]>([]); // for local rendering

  const getCanvasPos = useCallback((e: MouseEvent | TouchEvent): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }, [canvasRef]);

  const handlePointerDown = useCallback((e: MouseEvent | TouchEvent) => {
    if (!enabled) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    if (!pos) return;

    const canvas = canvasRef.current!;
    const W = canvas.width;
    const H = canvas.height;
    const [nx, ny] = normalizePoint(pos.x, pos.y, W, H);

    if (drawingState.tool === 'fill') {
      onFill(nx, ny, drawingState.color);
      return;
    }

    isDrawing.current = true;
    currentPoints.current = [[nx, ny]];
    pointBuffer.current = [[nx, ny]];
    lastSentRef.current = Date.now();

    onStrokeStart(nx, ny, drawingState.color, drawingState.size, drawingState.tool);
  }, [enabled, drawingState, getCanvasPos, canvasRef, onStrokeStart, onFill]);

  const handlePointerMove = useCallback((e: MouseEvent | TouchEvent) => {
    if (!enabled || !isDrawing.current) return;
    e.preventDefault();
    const pos = getCanvasPos(e);
    if (!pos) return;

    const canvas = canvasRef.current!;
    const W = canvas.width;
    const H = canvas.height;
    const [nx, ny] = normalizePoint(pos.x, pos.y, W, H);

    currentPoints.current.push([nx, ny]);
    pointBuffer.current.push([nx, ny]);

    const now = Date.now();
    if (now - lastSentRef.current >= THROTTLE_MS && pointBuffer.current.length > 0) {
      onStrokeMove([...pointBuffer.current]);
      pointBuffer.current = [];
      lastSentRef.current = now;
    }
  }, [enabled, getCanvasPos, canvasRef, onStrokeMove]);

  const handlePointerUp = useCallback((e: MouseEvent | TouchEvent) => {
    if (!enabled || !isDrawing.current) return;
    e.preventDefault();
    isDrawing.current = false;
    if (pointBuffer.current.length > 0) {
      onStrokeMove([...pointBuffer.current]);
      pointBuffer.current = [];
    }
    onStrokeEnd();
    currentPoints.current = [];
  }, [enabled, onStrokeMove, onStrokeEnd]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.addEventListener('mousedown', handlePointerDown);
    canvas.addEventListener('mousemove', handlePointerMove);
    canvas.addEventListener('mouseup', handlePointerUp);
    canvas.addEventListener('mouseleave', handlePointerUp);
    canvas.addEventListener('touchstart', handlePointerDown, { passive: false });
    canvas.addEventListener('touchmove', handlePointerMove, { passive: false });
    canvas.addEventListener('touchend', handlePointerUp);

    return () => {
      canvas.removeEventListener('mousedown', handlePointerDown);
      canvas.removeEventListener('mousemove', handlePointerMove);
      canvas.removeEventListener('mouseup', handlePointerUp);
      canvas.removeEventListener('mouseleave', handlePointerUp);
      canvas.removeEventListener('touchstart', handlePointerDown);
      canvas.removeEventListener('touchmove', handlePointerMove);
      canvas.removeEventListener('touchend', handlePointerUp);
    };
  }, [canvasRef, handlePointerDown, handlePointerMove, handlePointerUp]);

  return { isDrawing, currentPoints };
}
