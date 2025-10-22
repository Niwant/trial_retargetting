"use client";

import { useRef, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { RotateCcw, Sparkles } from "lucide-react";
import { 
  TRAJECTORY_PRESETS, 
  trajectoryTo2DPath
} from "@/lib/trajectoryGenerators";

interface TrajectoryCanvasProps {
  onPathComplete: (path: { x: number; y: number }[]) => void;
}

export default function TrajectoryCanvas({ onPathComplete }: TrajectoryCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [path, setPath] = useState<{ x: number; y: number }[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [showPresets, setShowPresets] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear and draw grid
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 20) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, canvas.height);
      ctx.stroke();
    }
    for (let i = 0; i < canvas.height; i += 20) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(canvas.width, i);
      ctx.stroke();
    }

    // Draw center line
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 0);
    ctx.lineTo(canvas.width / 2, canvas.height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw path
    if (path.length > 1) {
      ctx.strokeStyle = "#3b82f6";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) {
        ctx.lineTo(path[i].x, path[i].y);
      }
      ctx.stroke();

      // Draw start point
      ctx.fillStyle = "#10b981";
      ctx.beginPath();
      ctx.arc(path[0].x, path[0].y, 5, 0, Math.PI * 2);
      ctx.fill();

      // Draw end point
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(path[path.length - 1].x, path[path.length - 1].y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [path]);

  useEffect(() => {
    if (path.length > 0) {
      onPathComplete(path);
    }
  }, [path, onPathComplete]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    setSelectedPreset(null); // Clear preset when drawing custom
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setPath([{ x, y }]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setPath((prev) => [...prev, { x, y }]);
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
  };

  const handleClear = () => {
    setPath([]);
    setIsDrawing(false);
    setSelectedPreset(null);
  };

  const handlePresetSelect = (presetId: string) => {
    const preset = TRAJECTORY_PRESETS.find(p => p.id === presetId);
    if (!preset) return;

    // Generate 3D trajectory
    const trajectory3D = preset.generator();
    
    // Convert to 2D canvas coordinates
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const path2D = trajectoryTo2DPath(
      trajectory3D,
      canvas.width,
      canvas.height
    );
    
    setPath(path2D);
    setSelectedPreset(presetId);
    setShowPresets(false);
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Canvas */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={280}
          height={200}
          className="border-2 border-blue-200 rounded-lg cursor-crosshair bg-slate-50"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
        {path.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-xs text-gray-400 text-center px-4">
              Draw the motion path<br/>you want the character to follow
            </span>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {path.length > 0 
            ? selectedPreset 
              ? `Preset: ${TRAJECTORY_PRESETS.find(p => p.id === selectedPreset)?.name} (${path.length} points)`
              : `Custom (${path.length} points)`
            : "Draw your path or choose a preset below"}
        </span>
        <Button
          type="button"
          onClick={handleClear}
          variant="ghost"
          size="sm"
          className="h-6 px-2 text-xs"
          disabled={path.length === 0}
        >
          <RotateCcw className="w-3 h-3 mr-1" />
          Clear
        </Button>
      </div>

      {/* Preset Trajectories Button - Moved to bottom */}
      <div className="relative">
        <Button
          type="button"
          onClick={() => setShowPresets(!showPresets)}
          variant="outline"
          size="sm"
          className="w-full h-9 text-xs bg-gradient-to-r from-purple-50 to-blue-50 border-purple-200 hover:from-purple-100 hover:to-blue-100"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          {selectedPreset 
            ? `Using: ${TRAJECTORY_PRESETS.find(p => p.id === selectedPreset)?.name}`
            : 'Choose Preset Path'}
        </Button>
        
        {/* Preset Dropdown - Opens upward */}
        {showPresets && (
          <>
            <div 
              className="fixed inset-0 z-10" 
              onClick={() => setShowPresets(false)}
            />
            <div className="absolute bottom-full left-0 right-0 mb-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 max-h-64 overflow-y-auto">
              {TRAJECTORY_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetSelect(preset.id)}
                  className={`w-full px-3 py-2 flex items-start gap-2 hover:bg-blue-50 transition-colors text-left ${
                    selectedPreset === preset.id ? 'bg-blue-50' : ''
                  }`}
                >
                  <span className="text-lg flex-shrink-0">{preset.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-800">
                      {preset.name}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {preset.description}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

