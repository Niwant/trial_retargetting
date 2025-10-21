"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Send, Plus, Trash2 } from "lucide-react";
import axios from 'axios';
import FileUploadButton from "./FileUploadButton";
import TrajectoryCanvas from "./TrajectoryCanvas";

interface ChatbotProps {
  onFileReceived: (filename: string) => void;
  onSend: () => void;
  onAvatarUpdate: () => void;
  selectedModel?: string;
  onMaskControlModeChange?: (mode: MaskControlMode) => void;
  onAvoidancePointsChange?: (points: [number, number, number, number][]) => void;
  avoidancePointsOverride?: [number, number, number, number][]; // Use this if provided instead of local state
  onPointsUpdate?: (points: [number, number, number, number][]) => void; // Callback when Canvas updates points
}

// API endpoints for different models
const MODEL_ENDPOINTS = {
  bamm: "https://relaxing-guiding-sailfish.ngrok-free.app",
  maskcontrol: "https://maskcontrol.ngrok.app",
  mmm: "", // TODO: Add endpoint when available
  dancemosaic: "", // TODO: Add endpoint when available
};

export type MaskControlMode = 'avoidance' | 'trajectory' | 'control_joint';

type EditOperation = 'prefix' | 'in-between' | 'suffix';

export default function Chatbot({ 
  onFileReceived, 
  onSend, 
  onAvatarUpdate, 
  selectedModel = 'bamm',
  onMaskControlModeChange,
  onAvoidancePointsChange,
  avoidancePointsOverride,
  onPointsUpdate
}: ChatbotProps) {
  const port = MODEL_ENDPOINTS[selectedModel as keyof typeof MODEL_ENDPOINTS] || MODEL_ENDPOINTS.bamm;
  const [textFields, setTextFields] = useState<string[]>([""]);
  const [submittedData, setSubmittedData] = useState<string[] | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editOperation, setEditOperation] = useState<EditOperation>('in-between');
  const [maskControlMode, setMaskControlMode] = useState<MaskControlMode>('avoidance');
  const [trajectoryPath, setTrajectoryPath] = useState<{ x: number; y: number }[]>([]);
  const [trajectoryPrompt, setTrajectoryPrompt] = useState<string>("a person walks forward");
  const [localAvoidancePoints, setLocalAvoidancePoints] = useState<[number, number, number, number][]>([
    // TEMPORARY: Using original working positions for testing
    [0.5, 0.9508, 1.5, 1],    // [x, y, z, radius]
    [-1.5, 0.9898, 4, 2],
    [1.5, 0.9508, 5.5, 1],
    [3, 0.9898, 3, 2],
    // NEW positions (currently disabled for testing):
    // [-3, 0.9508, 2, 1],      // far left, near
    // [-1, 0.9898, 5, 2],      // left-center, mid
    // [1, 0.9508, 8, 1],       // right-center, far
    // [3, 0.9898, 11, 2],      // far right, very far
  ]);
  
  // Use override if provided, otherwise use local state
  const avoidancePoints = avoidancePointsOverride || localAvoidancePoints;
  
  // Debug: Log avoidance points changes
  useEffect(() => {
    console.log('📍 Chatbot: avoidancePoints changed to:', avoidancePoints);
    console.log('📍 Chatbot: Using override?', !!avoidancePointsOverride);
  }, [avoidancePoints, avoidancePointsOverride]);
  
  const [fileName, setFileName] = useState<string | null>(null);

  // State for new editing inputs
  const [prefixPrompt, setPrefixPrompt] = useState("");
  const [prefixDuration, setPrefixDuration] = useState(2);
  const [suffixPrompt, setSuffixPrompt] = useState("");
  const [suffixDuration, setSuffixDuration] = useState(2);
  const [inBetweenPrompt, setInBetweenPrompt] = useState("");
  const [inBetweenTime, setInBetweenTime] = useState(0);
  const [inBetweenEndTime, setInBetweenEndTime] = useState(2);

  // Notify parent when mode changes
  const handleModeChange = (mode: MaskControlMode) => {
    setMaskControlMode(mode);
    onMaskControlModeChange?.(mode);
    // Only send points if switching to avoidance mode
    if (mode === 'avoidance') {
      onAvoidancePointsChange?.(avoidancePoints);
    }
  };

  // Initialize mode on mount only
  useEffect(() => {
    if (selectedModel === 'maskcontrol') {
      onMaskControlModeChange?.('avoidance');
      // Send initial points (or shared points) to Canvas
      if (onPointsUpdate) {
        onPointsUpdate(avoidancePoints);
      } else {
        onAvoidancePointsChange?.(avoidancePoints);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModel]); // Only run when model changes

  const addTextField = (index: number) => {
    const newFields = [...textFields];
    newFields.splice(index + 1, 0, "");
    setTextFields(newFields);
  };

  const removeTextField = (index: number) => {
    if (textFields.length <= 1) return;
    const newFields = [...textFields];
    newFields.splice(index, 1);
    setTextFields(newFields);
  };

  const updateTextField = (index: number, value: string) => {
    const newFields = [...textFields];
    newFields[index] = value;
    setTextFields(newFields);
  };


// ... existing code ...

const handleInitialSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  
  // Skip text field validation for MaskControl (it doesn't use text inputs)
  if (selectedModel !== "maskcontrol" && !textFields.some(field => field.trim() !== '')) {
    return;
  }

  onSend();
  const dataArray = textFields.filter(field => field.trim() !== '');
  setSubmittedData(dataArray);

  let formData: any;
  let endpoint: string;

  if (selectedModel === "maskcontrol") {
    // MaskControl - check mode
    if (maskControlMode === 'trajectory') {
      // First, send the trajectory path
      if (trajectoryPath.length < 2) {
        alert("Please draw a trajectory path first");
        return;
      }
      
      try {
        console.log('📍 TRAJECTORY MODE: Sending path to backend');
        console.log('📍 Path length:', trajectoryPath.length);
        console.log('📍 First 5 points:', trajectoryPath.slice(0, 5));
        console.log('📍 Last 5 points:', trajectoryPath.slice(-5));
        console.log('📍 Canvas dimensions:', { width: 280, height: 200 });
        
        const trajectoryPayload = {
          path: trajectoryPath,
          canvas_width: 280,
          canvas_height: 200
        };
        
        console.log('📦 FULL TRAJECTORY PAYLOAD:');
        console.log(JSON.stringify(trajectoryPayload, null, 2));
        
        await axios.post(`${port}/maskcontrol/set-trajectory`, trajectoryPayload, {
          headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true',
          }
        });
        
        console.log('✅ Trajectory set successfully');
        
        formData = {
          text_prompt: trajectoryPrompt,  // Send user's text prompt
          motion_length: 196,
          iter_each: 100,
          iter_last: 600
        };
        
        console.log('📝 TRAJECTORY PROMPT:', trajectoryPrompt);
        console.log('📦 Motion generation payload:', JSON.stringify(formData, null, 2));
        
        endpoint = `${port}/maskcontrol/generate-custom`;
      } catch (error) {
        console.error("❌ Error setting trajectory:", error);
        return;
      }
    } else if (maskControlMode === 'control_joint') {
      // Control Joint mode
      formData = {};
      endpoint = `${port}/maskcontrol/generate-control-joint`;
    } else {
      // Avoidance mode - send custom avoidance points
      console.log('🚀 Chatbot: Preparing to send avoidance points:', avoidancePoints);
      console.log('🚀 Chatbot: Number of points:', avoidancePoints.length);
      console.log('🚀 Chatbot: Point details:');
      avoidancePoints.forEach((pt, i) => {
        console.log(`   Point ${i}: [X=${pt[0]}, Y=${pt[1]}, Z=${pt[2]}, Radius=${pt[3]}]`);
      });
      
      formData = {
        text_prompt: "a person walks forward",  // or pass UI text
        motion_length: 196,
        iter_each: 100,  // ✅ Increased from 0 to 100 for better avoidance
        iter_last: 600,  // ✅ Increased from 100 to 600 for stronger optimization
        avoidance_points: avoidancePoints
      };
      endpoint = `${port}/maskcontrol/generate-avoidance`;
      
      console.log('📦 FULL PAYLOAD BEING SENT TO BACKEND:');
      console.log(JSON.stringify(formData, null, 2));
      
    }
  } else {
    // Default BAMM or other model payload
    formData = {
      text_prompt: dataArray,
      motion_length: -1,
      repeat_times: 1,
      gpu_id: 0,
      seed: 1,
      ext: "generation_fast"
    };
    endpoint = `${port}/generate-motion`;
  }

  console.log('🚀 Chatbot: Sending request to:', endpoint);
  console.log('🚀 Chatbot: Request payload:', JSON.stringify(formData, null, 2));

  try {
    const response = await axios.post(endpoint, formData, {
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
        'Access-Control-Allow-Origin': '*',
      }
    });

    if (response.status !== 200) throw new Error(`HTTP error! Status: ${response.status}`);
    const data = response.data;

    const filename = selectedModel === "maskcontrol"
      ? data.filename      // Use API response (avoidance_output.bvh or custom_output.bvh)
      : data.filenames;

    if (filename) {
      setFileName(filename);
      localStorage.removeItem("audio_enabled");
      localStorage.removeItem("audio");
      onFileReceived(`${port}/mesh/public/${filename}`);
      if (selectedModel !== "maskcontrol") {
        setIsEditing(true); // Disable editing for maskcontrol
      }
    } else {
      console.error("No BVH files returned from backend.");
    }
  } catch (error) {
    console.error("Error sending message:", error);
  }
};
  

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onSend();

    let url = '';
    let payload: any = {};

    switch(editOperation) {
      case 'prefix':
        url = port + '/add-motion-prefix';
        payload = {
          text_prompt: [prefixPrompt],
          filename: fileName,
          motion_length: prefixDuration,
        };
        break;
      case 'in-between':
        url = port + '/add-motion-inbetween';
        payload = {
          text_prompt: [inBetweenPrompt],
          filename: fileName,
          start_time: inBetweenTime,
          end_time: inBetweenEndTime,
        };
        break;
      case 'suffix':
        url = port + '/add-motion-suffix';
        payload = {
          text_prompt: [suffixPrompt],
          filename: fileName,
          motion_length: suffixDuration,
        };
        break;
    }
    
    // Common motion generation parameters
    payload = {
      ...payload,
      repeat_times: 1,
      gpu_id: 0,
      seed: 1,
      ext: "generation_fast",
    };

    try {
      const response = await axios.post(url, payload, {
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        }
      });

      if (response.status !== 200) throw new Error(`HTTP error! Status: ${response.status}`);
      const data = response.data;

      if (data.filenames) {
        setFileName(data.filenames);
        localStorage.removeItem("audio_enabled"); // 🚫 prevent audio from playing
        localStorage.removeItem("audio");
        onFileReceived(`${port}/mesh/public/${data.filenames}`);
        onAvatarUpdate();
        
        // Reset input fields after successful submission
        setPrefixPrompt("");
        setInBetweenPrompt("");
        setSuffixPrompt("");

      } else {
        console.error("No BVH files returned from backend.");
      }
    } catch (error) {
      console.error("Error sending message:", error);
    }
  };

  return (
    <form
      onSubmit={isEditing ? handleEditSubmit : handleInitialSubmit}
      className="w-full h-full bg-transparent flex flex-col gap-2 justify-between"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xl">🎬</span>
          <span className="font-bold text-lg text-gray-800">{isEditing ? "Edit Motion" : "Motion Chatbot"}</span>
        </div>
        <span className="text-xs text-gray-500">
          {isEditing 
            ? "Add new motions to the animation using the tabs below."
            : selectedModel === 'maskcontrol'
              ? maskControlMode === 'trajectory'
                ? "Draw a path on the canvas for the character to follow."
                : maskControlMode === 'control_joint'
                  ? "Generate motion with joint control constraints."
                  : "Generate motion with preset avoidance constraints."
              : "Describe the motion you want to generate. Add multiple prompts for batch generation."}
        </span>
      </div>

      <div className="flex flex-col gap-2 flex-1 min-h-0 justify-center overflow-y-auto">
        {isEditing ? (
          <div className="flex flex-col gap-3">
            {/* TABS */}
            <div className="flex w-full bg-gray-100 rounded-lg p-1">
              <button type="button" onClick={() => setEditOperation('prefix')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${editOperation === 'prefix' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}>
                Prefix
              </button>
              <button type="button" onClick={() => setEditOperation('in-between')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${editOperation === 'in-between' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}>
                In-between
              </button>
              <button type="button" onClick={() => setEditOperation('suffix')} className={`flex-1 py-2 text-sm font-medium rounded-md transition ${editOperation === 'suffix' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}>
                Suffix
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {editOperation === 'prefix' && (
                <>
                  <Input value={prefixPrompt} onChange={e => setPrefixPrompt(e.target.value)} placeholder="Describe prefix motion" className="bg-white/90" />
                  <Input type="number" value={prefixDuration} onChange={e => setPrefixDuration(parseFloat(e.target.value) || 0)} placeholder="Duration (s)" min={0.1} step={0.1} className="bg-white/90" />
                </>
              )}
              {editOperation === 'in-between' && (
                <>
                  <Input value={inBetweenPrompt} onChange={e => setInBetweenPrompt(e.target.value)} placeholder="Describe in-between motion" className="bg-white/90"/>
                  <div className="flex gap-2">
                    <Input type="number" value={inBetweenTime} onChange={e => setInBetweenTime(parseFloat(e.target.value) || 0)} placeholder="Start time (s)" min={0} step={0.1} className="bg-white/90" />
                    <Input type="number" value={inBetweenEndTime} onChange={e => setInBetweenEndTime(parseFloat(e.target.value) || 0)} placeholder="End time (s)" min={0.1} step={0.1} className="bg-white/90" />
                  </div>
                </>
              )}
              {editOperation === 'suffix' && (
                <>
                  <Input value={suffixPrompt} onChange={e => setSuffixPrompt(e.target.value)} placeholder="Describe suffix motion" className="bg-white/90"/>
                  <Input type="number" value={suffixDuration} onChange={e => setSuffixDuration(parseFloat(e.target.value) || 0)} placeholder="Duration (s)" min={0.1} step={0.1} className="bg-white/90" />
                </>
              )}
            </div>
          </div>
        ) : selectedModel === 'maskcontrol' ? (
          // MaskControl with mode selection
          <div className="flex flex-col gap-3">
            {/* Mode tabs */}
            <div className="flex w-full bg-gray-100 rounded-lg p-1">
              <button 
                type="button" 
                onClick={() => handleModeChange('avoidance')} 
                className={`flex-1 py-2 text-xs font-medium rounded-md transition ${maskControlMode === 'avoidance' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}
              >
                Avoidance
              </button>
              <button 
                type="button" 
                onClick={() => handleModeChange('trajectory')} 
                className={`flex-1 py-2 text-xs font-medium rounded-md transition ${maskControlMode === 'trajectory' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}
              >
                Trajectory
              </button>
              <button 
                type="button" 
                onClick={() => handleModeChange('control_joint')} 
                className={`flex-1 py-2 text-xs font-medium rounded-md transition ${maskControlMode === 'control_joint' ? 'bg-white text-blue-600 shadow' : 'text-gray-500'}`}
              >
                Control Joint
              </button>
            </div>

            {/* Content based on mode */}
            {maskControlMode === 'avoidance' ? (
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="bg-blue-600 rounded-lg p-2 flex-shrink-0">
                    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3" />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h4 className="font-bold text-sm text-blue-900 mb-1">
                      Avoidance Mode
                    </h4>
                    <p className="text-xs text-blue-700 leading-relaxed">
                      Character will avoid red spheres in the scene
                    </p>
                  </div>
                </div>
                
                {/* Instructions */}
                <div className="bg-white/60 rounded-lg p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="text-base flex-shrink-0">🖱️</span>
                    <div className="text-xs text-gray-700">
                      <span className="font-semibold">Drag:</span> Click and drag spheres to reposition
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-base flex-shrink-0">🎯</span>
                    <div className="text-xs text-gray-700">
                      <span className="font-semibold">Double-click:</span> Adjust sphere radius (avoidance zone size)
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-base flex-shrink-0">↕️</span>
                    <div className="text-xs text-gray-700">
                      <span className="font-semibold">Arrow icons:</span> Indicate movable spheres
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="text-base flex-shrink-0">⚡</span>
                    <div className="text-xs text-gray-700">
                      <span className="font-semibold">Press 'G':</span> Show/hide coordinate grid
                    </div>
                  </div>
                </div>
                
                {/* Quick tip */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 flex items-center gap-2">
                  <span className="text-sm">💡</span>
                  <p className="text-[10px] text-amber-800 font-medium">
                    Larger spheres = bigger avoidance radius
                  </p>
                </div>
              </div>
            ) : maskControlMode === 'control_joint' ? (
              <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
                <div className="flex items-start gap-2">
                  <span className="text-xl">🦴</span>
                  <div>
                    <h4 className="font-semibold text-xs text-purple-900 mb-1">
                      Control Joint Generation
                    </h4>
                    <p className="text-[10px] text-purple-700 leading-relaxed">
                      Advanced joint control with custom constraints
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Text Prompt Input */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                  <label className="block text-xs font-semibold text-blue-900 mb-2">
                    Motion Description
                  </label>
                  <input
                    type="text"
                    value={trajectoryPrompt}
                    onChange={(e) => setTrajectoryPrompt(e.target.value)}
                    placeholder="e.g., a person walks forward, turns left, walks in a curve..."
                    className="w-full px-3 py-2 text-xs border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                  />
                  <p className="text-[10px] text-blue-700 mt-1.5">
                    💡 Describe the motion that matches your drawn path
                  </p>
                </div>
                
                {/* Trajectory Canvas */}
                <div>
                  <div className="text-[10px] text-gray-600 mb-1">
                    Draw the path for the character to follow:
                  </div>
                  <TrajectoryCanvas onPathComplete={setTrajectoryPath} />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {textFields.map((text, index) => (
              <div key={index} className="flex items-center gap-2 bg-white/90 border border-gray-100 rounded-lg px-3 py-2 shadow-sm relative">
                <Input
                  value={text}
                  onChange={(e) => updateTextField(index, e.target.value)}
                  placeholder={`Describe motion #${index + 1}`}
                  className="flex-grow border-none bg-transparent focus:ring-0 text-sm px-0"
                />
                {textFields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTextField(index)}
                    className="ml-2 text-gray-300 hover:text-red-500 transition"
                    aria-label="Remove prompt"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {!isEditing && selectedModel !== 'maskcontrol' && (
        <button
          type="button"
          onClick={() => addTextField(textFields.length - 1)}
          className="flex items-center gap-1 self-start text-xs text-blue-600 hover:text-blue-800 font-medium px-2 py-1 rounded transition"
        >
          <Plus className="w-4 h-4" /> Add prompt
        </button>
      )}

      <div className="flex gap-2 pt-2">
        <FileUploadButton onFileReceived={onFileReceived} />
        <Button
          type="submit"
          className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-2 rounded-lg flex items-center justify-center gap-2 shadow-md transition text-base font-semibold border-none"
        >
          <Send className="h-5 w-5" />
          {isEditing ? "Add Motion" : selectedModel === 'maskcontrol' ? "Generate Motion" : "Generate"}
        </Button>
      </div>
    </form>
  );
}