import React, { useState, useCallback, useEffect, useRef } from "react";
import Chatbot, { MaskControlMode, EditOperation, ChatbotHandles } from "@/components/Chatbot";
import TimelinePanel from "@/components/workspace/TimelinePanel";
import { ChevronDown, Check } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

interface CanvasOverlaysProps {
  loadingCharacters: boolean;
  selectedCharacters: string[];
  onFileReceived?: (filename: string) => void;
  onSend?: () => void;
  onAvatarUpdate?: () => void;
  progress?: number;
  duration?: number;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onSeek?: (time: number) => void;
  onMaskControlModeChange?: (mode: MaskControlMode) => void;
  onAvoidancePointsChange?: (points: [number, number, number, number][]) => void;
  onRegisterDragCallback?: (callback: (points: [number, number, number, number][]) => void) => void;
}

type AIModel = {
  id: string;
  name: string;
  description: string;
  available: boolean;
};

const AI_MODELS: AIModel[] = [
  {
    id: "bamm",
    name: "BAMM",
    description: "Body-Aware Motion Model",
    available: true,
  },
  {
    id: "maskcontrol",
    name: "MaskControl",
    description: "Spatial motion with constraints",
    available: true,
  },
  {
    id: "mmm",
    name: "MMM",
    description: "Coming soon",
    available: false,
  },
  {
    id: "dancemosaic",
    name: "DanceMosaic",
    description: "Coming soon",
    available: false,
  },
];

export function CanvasOverlays({
  loadingCharacters,
  selectedCharacters,
  onFileReceived,
  onSend,
  onAvatarUpdate,
  progress = 0,
  duration = 0,
  isPlaying = false,
  onTogglePlay,
  onSeek,
  onMaskControlModeChange,
  onAvoidancePointsChange,
  onRegisterDragCallback,
}: CanvasOverlaysProps) {
  const chatbotRef = useRef<ChatbotHandles | null>(null);
  const [currentFileName, setCurrentFileName] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<AIModel>(AI_MODELS[0]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeOperation, setActiveOperation] = useState<EditOperation | null>(null);
  const operationButtons: { id: EditOperation; label: string }[] = [
    { id: "prefix", label: "Prefix" },
    { id: "in-between", label: "In-between" },
    { id: "suffix", label: "Suffix" },
  ];
  const [prefixPrompt, setPrefixPrompt] = useState("");
  const [prefixDuration, setPrefixDuration] = useState(2);
  const [suffixPrompt, setSuffixPrompt] = useState("");
  const [suffixDuration, setSuffixDuration] = useState(2);
  const [inBetweenPrompt, setInBetweenPrompt] = useState("");
  const [inBetweenStart, setInBetweenStart] = useState(0);
  const [inBetweenEnd, setInBetweenEnd] = useState(2);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const editTabsRef = useRef<HTMLDivElement | null>(null);
  const editPanelRef = useRef<HTMLDivElement | null>(null);
  
  // Shared avoidance points state - single source of truth
  // Format: [x, y, z, radius] for each point
  const [sharedAvoidancePoints, setSharedAvoidancePoints] = useState<[number, number, number, number][]>([
    // TEMPORARY: Using original working positions for testing
    [0.5, 0.9508, 1.5, 1],    // [x, y, z, radius]
    [-1.5, 0.9898, 4, 2],
    [1.5, 0.9508, 5.5, 1],
    [3, 0.9898, 3, 2],
  ]);
  
  // Handler that updates shared state and notifies Canvas (from Chatbot)
  const handlePointsUpdate = useCallback((points: [number, number, number, number][]) => {
    console.log('🔄 CanvasOverlays: Updating shared points from Chatbot', points);
    setSharedAvoidancePoints(points);
    onAvoidancePointsChange?.(points); // Notify Canvas for rendering
  }, [onAvoidancePointsChange]);
  
  // Handler for when Canvas drags spheres (updates shared state)
  const handleCanvasDrag = useCallback((points: [number, number, number, number][]) => {
    console.log('🔄 CanvasOverlays: Updating shared points from Canvas drag', points);
    setSharedAvoidancePoints(points);
  }, []);
  
  // Register the drag callback with Canvas on mount
  useEffect(() => {
    onRegisterDragCallback?.(handleCanvasDrag);
  }, [onRegisterDragCallback, handleCanvasDrag]);
  
  // Debug: Log whenever shared points change
  useEffect(() => {
    console.log('📊 CanvasOverlays: sharedAvoidancePoints updated to:', sharedAvoidancePoints);
  }, [sharedAvoidancePoints]);

  useEffect(() => {
    if (selectedModel.id === "maskcontrol") {
      setActiveOperation(null);
    }
  }, [selectedModel]);

  const hasMotionFile = Boolean(currentFileName);

  useEffect(() => {
    if (!hasMotionFile) {
      setActiveOperation(null);
    }
  }, [hasMotionFile]);

  useEffect(() => {
    if (!activeOperation) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const tabsEl = editTabsRef.current;
      const panelEl = editPanelRef.current;
      const target = event.target as Node | null;

      if (!target) return;

      if (tabsEl?.contains(target) || panelEl?.contains(target)) {
        return;
      }

      setActiveOperation(null);
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
    };
  }, [activeOperation]);

  const canSubmitEdit = (() => {
    if (!activeOperation) return false;
    switch (activeOperation) {
      case "prefix":
        return prefixPrompt.trim().length > 0 && prefixDuration > 0;
      case "suffix":
        return suffixPrompt.trim().length > 0 && suffixDuration > 0;
      case "in-between":
        return (
          inBetweenPrompt.trim().length > 0 &&
          inBetweenEnd > inBetweenStart &&
          inBetweenEnd > 0
        );
      default:
        return false;
    }
  })();

  const handleEditSubmit = async () => {
    if (!activeOperation || !chatbotRef.current) {
      return;
    }
    if (!hasMotionFile) {
      console.warn("No motion file available for editing. Generate or upload a motion first.");
      return;
    }
    setIsSubmittingEdit(true);
    try {
      if (activeOperation === "prefix") {
        await chatbotRef.current.submitEditOperation({
          operation: "prefix",
          prompt: prefixPrompt,
          duration: prefixDuration,
        });
        setPrefixPrompt("");
      } else if (activeOperation === "suffix") {
        await chatbotRef.current.submitEditOperation({
          operation: "suffix",
          prompt: suffixPrompt,
          duration: suffixDuration,
        });
        setSuffixPrompt("");
      } else if (activeOperation === "in-between") {
        await chatbotRef.current.submitEditOperation({
          operation: "in-between",
          prompt: inBetweenPrompt,
          startTime: inBetweenStart,
          endTime: inBetweenEnd,
        });
        setInBetweenPrompt("");
      }
    } catch (error) {
      console.error("Failed to submit edit operation:", error);
    } finally {
      setIsSubmittingEdit(false);
    }
  };
  
  return (
    <>
      {selectedModel.id !== "maskcontrol" && hasMotionFile && (
        <div className="absolute top-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-3">
          <div
            ref={editTabsRef}
            className="flex rounded-full border border-slate-200 bg-white/90 shadow-sm backdrop-blur"
          >
            {operationButtons.map(({ id, label }) => {
              const isActive = activeOperation === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveOperation((prev) => (prev === id ? null : id))}
                  className={`px-3 py-1.5 text-xs font-medium transition first:rounded-l-full last:rounded-r-full ${
                    isActive ? "bg-blue-600 text-white shadow" : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeOperation && (
            <div
              ref={editPanelRef}
              className="w-full max-w-[360px] rounded-xl border border-slate-200 bg-white/95 px-4 py-4 shadow-sm backdrop-blur"
            >
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-slate-800 capitalize">{activeOperation}</h4>
                <span className="text-[10px] uppercase tracking-wide text-slate-400">
                  Motion Edit
                </span>
              </div>

              {activeOperation === "prefix" && (
                <div className="flex flex-col gap-2">
                  <Input
                    value={prefixPrompt}
                    onChange={(e) => setPrefixPrompt(e.target.value)}
                    placeholder="Describe prefix motion"
                    className="bg-white/90"
                  />
                  <Input
                    type="number"
                    value={prefixDuration}
                    min={0.1}
                    step={0.1}
                    onChange={(e) => setPrefixDuration(parseFloat(e.target.value) || 0)}
                    placeholder="Duration (s)"
                    className="bg-white/90"
                  />
                </div>
              )}

              {activeOperation === "suffix" && (
                <div className="flex flex-col gap-2">
                  <Input
                    value={suffixPrompt}
                    onChange={(e) => setSuffixPrompt(e.target.value)}
                    placeholder="Describe suffix motion"
                    className="bg-white/90"
                  />
                  <Input
                    type="number"
                    value={suffixDuration}
                    min={0.1}
                    step={0.1}
                    onChange={(e) => setSuffixDuration(parseFloat(e.target.value) || 0)}
                    placeholder="Duration (s)"
                    className="bg-white/90"
                  />
                </div>
              )}

              {activeOperation === "in-between" && (
                <div className="flex flex-col gap-2">
                  <Input
                    value={inBetweenPrompt}
                    onChange={(e) => setInBetweenPrompt(e.target.value)}
                    placeholder="Describe in-between motion"
                    className="bg-white/90"
                  />
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      value={inBetweenStart}
                      min={0}
                      step={0.1}
                      onChange={(e) => setInBetweenStart(parseFloat(e.target.value) || 0)}
                      placeholder="Start time (s)"
                      className="bg-white/90"
                    />
                    <Input
                      type="number"
                      value={inBetweenEnd}
                      min={0.1}
                      step={0.1}
                      onChange={(e) => setInBetweenEnd(parseFloat(e.target.value) || 0)}
                      placeholder="End time (s)"
                      className="bg-white/90"
                    />
                  </div>
                </div>
              )}

              <div className="mt-3 flex justify-end">
                <Button
                  type="button"
                  onClick={handleEditSubmit}
                  disabled={!canSubmitEdit || !hasMotionFile || isSubmittingEdit}
                  className="bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmittingEdit ? "Applying..." : "Apply"}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="absolute top-6 left-6 z-50 flex max-w-xs flex-col gap-3">
        {loadingCharacters && (
          <div className="rounded-xl border border-slate-200 bg-white/90 px-4 py-2 text-sm text-slate-600 shadow-sm backdrop-blur">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-blue-500" />
              <span>Loading {selectedCharacters.length} character{selectedCharacters.length !== 1 ? 's' : ''}...</span>
            </div>
          </div>
        )}

        {selectedCharacters.length > 0 && !loadingCharacters && (
          <div className="rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Characters</div>
            <div className="mt-1 text-sm font-medium text-slate-700">
              {selectedCharacters.length} {selectedCharacters.length === 1 ? 'character' : 'characters'}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {selectedCharacters.map(char => char.split(' ')[0]).join(', ')}
            </div>
          </div>
        )}
      </div>

      <div className="absolute top-6 right-6 bottom-6 z-50 flex flex-col gap-4 w-72 max-w-[calc(100vw-3rem)]">
        <div className="w-full rounded-2xl border border-slate-200 bg-white/90 p-4 md:p-6 shadow-lg backdrop-blur">
          <div className="mb-3 md:mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2 md:gap-3">
              <div className="flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 text-sm md:text-base">
                🪙
              </div>
              <div>
                <h3 className="text-xs md:text-sm font-semibold text-slate-800">Credits</h3>
                <p className="text-[10px] md:text-xs text-slate-500">Token management</p>
              </div>
            </div>
            <button
              className="rounded-lg border border-slate-200 px-2 md:px-3 py-1.5 md:py-2 text-[10px] md:text-xs font-medium text-slate-600 transition hover:bg-slate-100"
              type="button"
            >
              Refill
            </button>
          </div>

          <div className="space-y-2 md:space-y-3 text-slate-600">
            <div className="rounded-xl border border-slate-200 bg-white px-2 md:px-3 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] md:text-xs font-medium text-slate-500">Available</span>
                <span className="text-sm md:text-base font-semibold text-slate-800">1,247</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] md:text-xs text-slate-500">
                <span>Usage (342 / 1,589)</span>
                <span className="font-medium text-slate-700">78%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                <div className="h-full rounded-full bg-blue-500" style={{ width: '78%' }}></div>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full flex-1 min-h-0 overflow-hidden rounded-2xl border border-slate-200 bg-white/90 shadow-lg backdrop-blur flex flex-col">
          <div className="border-b border-slate-200 px-4 md:px-6 py-3 md:py-4 flex-shrink-0">
            <div className="flex items-center gap-2 md:gap-3 mb-2 md:mb-3">
              <div className="flex h-8 w-8 md:h-9 md:w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 text-sm md:text-base">
                🤖
              </div>
              <div>
                <h3 className="text-xs md:text-sm font-semibold text-slate-800">Motion AI</h3>
                <p className="text-[10px] md:text-xs text-slate-500">Generate animations</p>
              </div>
            </div>
            
            {/* Model Selector Dropdown */}
            <div className="relative">
              <button
                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-800">{selectedModel.name}</span>
                  {!selectedModel.available && (
                    <span className="text-xs text-slate-400">(Coming soon)</span>
                  )}
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
              </button>
              
              {isDropdownOpen && (
                <>
                  <div 
                    className="fixed inset-0 z-10" 
                    onClick={() => setIsDropdownOpen(false)}
                  />
                  <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-lg shadow-lg z-20 overflow-hidden">
                    {AI_MODELS.map((model) => (
                      <button
                        key={model.id}
                        onClick={() => {
                          if (model.available) {
                            setSelectedModel(model);
                            setIsDropdownOpen(false);
                          }
                        }}
                        disabled={!model.available}
                        className={`w-full px-3 py-3 flex items-start gap-3 hover:bg-slate-50 transition-colors ${
                          !model.available ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                        } ${selectedModel.id === model.id ? 'bg-slate-50' : ''}`}
                      >
                        <div className="flex-1 text-left">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-800">{model.name}</span>
                            {!model.available && (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                Soon
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{model.description}</p>
                        </div>
                        {selectedModel.id === model.id && (
                          <Check className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          {onFileReceived && onSend && onAvatarUpdate && (
            <div className="px-4 py-4 flex-1 min-h-0 flex flex-col overflow-hidden">
              <Chatbot
                ref={chatbotRef}
                onFileReceived={onFileReceived}
                onSend={onSend}
                onAvatarUpdate={onAvatarUpdate}
                selectedModel={selectedModel.id}
                onMaskControlModeChange={onMaskControlModeChange}
                onAvoidancePointsChange={onAvoidancePointsChange}
                avoidancePointsOverride={sharedAvoidancePoints}
                onPointsUpdate={handlePointsUpdate}
                onFileNameChange={setCurrentFileName}
              />
            </div>
          )}
        </div>
      </div>

      {/* Timeline Panel - Floating at bottom */}
      <div className="absolute bottom-6 left-6 right-80 z-50">
        <div className="rounded-2xl border border-slate-200 bg-white/90 shadow-lg backdrop-blur overflow-hidden">
          <TimelinePanel
            progress={progress}
            duration={duration}
            isPlaying={isPlaying}
            onTogglePlay={onTogglePlay}
            onSeek={onSeek}
            className="border-0"
          />
        </div>
      </div>
    </>
  );
}
