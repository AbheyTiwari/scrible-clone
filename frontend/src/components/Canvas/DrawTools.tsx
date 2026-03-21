import React from 'react';
import type { DrawTool } from '../../types/game';

const COLORS = [
  '#ffffff', '#d4d4d4', '#737373', '#000000',
  '#ef4444', '#f97316', '#eab308', '#22c55e',
  '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899',
  '#a16207', '#065f46', '#1e3a5f', '#7c2d12',
];

const SIZES = [4, 8, 16, 24, 36];

interface DrawToolsProps {
  color: string;
  size: number;
  tool: DrawTool;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onToolChange: (tool: DrawTool) => void;
  onClear: () => void;
  onUndo: () => void;
}

export function DrawTools({ color, size, tool, onColorChange, onSizeChange, onToolChange, onClear, onUndo }: DrawToolsProps) {
  return (
    <div className="draw-tools">
      {/* Color Palette */}
      <div className="tool-section">
        <div className="color-grid">
          {COLORS.map(c => (
            <button
              key={c}
              className={`color-swatch ${c === color ? 'active' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => { onColorChange(c); onToolChange('pen'); }}
              aria-label={`Color ${c}`}
              id={`color-${c.replace('#', '')}`}
            />
          ))}
        </div>
      </div>

      {/* Brush Sizes */}
      <div className="tool-section">
        <div className="size-row">
          {SIZES.map(s => (
            <button
              key={s}
              className={`size-btn ${s === size ? 'active' : ''}`}
              onClick={() => onSizeChange(s)}
              aria-label={`Size ${s}px`}
              id={`size-${s}`}
            >
              <span className="size-dot" style={{ width: Math.min(s, 24), height: Math.min(s, 24) }} />
            </button>
          ))}
        </div>
      </div>

      {/* Tool buttons */}
      <div className="tool-section tool-row">
        <button
          className={`btn-secondary ${tool === 'pen' ? 'active' : ''}`}
          onClick={() => onToolChange('pen')}
          id="tool-pen"
        >
          Pen
        </button>
        <button
          className={`btn-secondary ${tool === 'eraser' ? 'active' : ''}`}
          onClick={() => onToolChange('eraser')}
          id="tool-eraser"
        >
          Eraser
        </button>
        <button
          className={`btn-secondary ${tool === 'fill' ? 'active' : ''}`}
          onClick={() => onToolChange('fill')}
          id="tool-fill"
        >
          Fill
        </button>
        <button
          className="btn-secondary"
          onClick={onUndo}
          id="tool-undo"
        >
          Undo
        </button>
        <button
          className="btn-secondary danger"
          onClick={onClear}
          id="tool-clear"
        >
          Clear
        </button>
      </div>
    </div>
  );
}
