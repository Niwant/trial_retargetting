# Chatbot Component

## Purpose
Interactive chat interface for generating motion animations from text prompts. Provides the main user interaction point for AI-powered motion generation.

## Props
```typescript
interface ChatbotProps {
  onFileReceived: (filename: string) => void;
  onSend: () => void;
  onAvatarUpdate: () => void;
  selectedModel?: string; // 'bamm' | 'maskcontrol' | 'momask' | 'dancemosaic'
}
```

## Key Features
- **Multi-Model Support**: Switch between BAMM, MaskControl, MoMask, and DanceMosaic
- **Dynamic Text Fields**: Add/remove prompt input fields for batch generation
- **Text-to-Motion Generation**: Convert natural language to BVH animations
- **MaskControl Modes**: Three specialized control modes (Avoidance, Trajectory, Control Joint)
- **Motion Editing**: Add prefix, in-between, and suffix motions to existing animations
- **Audio File Upload**: Integration with FileUploadButton for audio-driven motion
- **Trajectory Drawing**: Interactive canvas for path-based motion control
- **Loading States**: Visual feedback during API processing

## API Integration

### Model Endpoints
```typescript
const MODEL_ENDPOINTS = {
  bamm: "https://relaxing-guiding-sailfish.ngrok-free.app",
  maskcontrol: "https://maskcontrol.ngrok.app",
  momask: "",          // Coming soon
  dancemosaic: "",     // Coming soon
};
```

### BAMM - Text-to-Motion
**Endpoint**: `/generate-motion`
```typescript
const payload = {
  text_prompt: texts,           // Array of text prompts
  motion_length: -1,           // Auto-determine length
  repeat_times: 1,             // Single generation
  gpu_id: 0,                   // GPU selection
  seed: 1,                     // Reproducibility
  ext: "generation_fast"       // Generation mode
};
```

### MaskControl Modes

#### 1. Avoidance Mode
**Endpoint**: `/maskcontrol/generate-avoidance`
- Generates motion with preset avoidance constraints
- No additional parameters required
- Returns: `{ filename: "avoidance_output.bvh" }`

#### 2. Trajectory Mode
**Endpoint**: `/maskcontrol/set-trajectory` → `/maskcontrol/generate-custom`
- User draws or selects a preset path on canvas
- First sends trajectory, then generates motion
```typescript
// Step 1: Set trajectory
await axios.post(`${port}/maskcontrol/set-trajectory`, {
  path: trajectoryPath,      // Array of {x, y} points
  canvas_width: 280,
  canvas_height: 200
});

// Step 2: Generate motion
const response = await axios.post(`${port}/maskcontrol/generate-custom`, {});
```

#### 3. Control Joint Mode (NEW)
**Endpoint**: `/maskcontrol/generate-control-joint`
- Advanced joint control with custom constraints
- Equivalent to running: `python -m generation.control_joint --path_name ./output/control22222 --iter_each 100 --iter_last 600`
- No additional parameters required from frontend
- Returns: `{ filename: "control_joint_output.bvh" }`

### Motion Editing (BAMM Only)

#### Add Prefix
**Endpoint**: `/add-motion-prefix`
```typescript
{
  text_prompt: [prefixPrompt],
  filename: existingFileName,
  motion_length: duration,    // in seconds
  repeat_times: 1,
  gpu_id: 0,
  seed: 1,
  ext: "generation_fast"
}
```

#### Add In-Between
**Endpoint**: `/add-motion-inbetween`
```typescript
{
  text_prompt: [inBetweenPrompt],
  filename: existingFileName,
  start_time: startTime,      // in seconds
  end_time: endTime,          // in seconds
  repeat_times: 1,
  gpu_id: 0,
  seed: 1,
  ext: "generation_fast"
}
```

#### Add Suffix
**Endpoint**: `/add-motion-suffix`
```typescript
{
  text_prompt: [suffixPrompt],
  filename: existingFileName,
  motion_length: duration,    // in seconds
  repeat_times: 1,
  gpu_id: 0,
  seed: 1,
  ext: "generation_fast"
}
```

## State Management
```typescript
// Text prompts for BAMM
const [textFields, setTextFields] = useState<string[]>([""]);

// Motion editing
const [isEditing, setIsEditing] = useState<boolean>(false);
const [editOperation, setEditOperation] = useState<EditOperation>('in-between');
const [fileName, setFileName] = useState<string | null>(null);

// MaskControl modes
const [maskControlMode, setMaskControlMode] = useState<MaskControlMode>('avoidance');
const [trajectoryPath, setTrajectoryPath] = useState<{ x: number; y: number }[]>([]);

// Editing inputs
const [prefixPrompt, setPrefixPrompt] = useState("");
const [prefixDuration, setPrefixDuration] = useState(2);
const [suffixPrompt, setSuffixPrompt] = useState("");
const [suffixDuration, setSuffixDuration] = useState(2);
const [inBetweenPrompt, setInBetweenPrompt] = useState("");
const [inBetweenTime, setInBetweenTime] = useState(0);
const [inBetweenEndTime, setInBetweenEndTime] = useState(2);
```

## User Interactions

### BAMM Model

#### Adding/Removing Prompts
- **Add Field**: Plus button creates new text input
- **Remove Field**: Trash icon removes specific field
- **Minimum**: Always maintains at least one input field

#### Generation Process
1. User enters text prompts
2. Clicks "Generate"
3. API call with all prompts
4. BVH filename returned
5. `onFileReceived` callback triggered
6. Editing mode enabled (prefix/in-between/suffix)

### MaskControl Model

#### Mode Selection
Users can switch between three modes via tabs:

1. **Avoidance Mode** 🎯
   - Click "Generate Motion" to create motion with avoidance constraints
   - No configuration needed

2. **Trajectory Mode** 〰️
   - Choose from 6 preset paths OR draw custom path
   - Presets include: Straight Line, Sine Wave, Circles, etc.
   - Click "Generate Motion" to create motion following the path

3. **Control Joint Mode** 🦴 (NEW)
   - Advanced joint control with custom constraints
   - Click "Generate Motion" to execute control_joint script
   - Uses preset parameters (iter_each=100, iter_last=600)

### Motion Editing (BAMM)

After initial generation, users can add motion segments:

1. **Prefix Tab**: Add motion before the existing animation
   - Input: Text prompt + Duration (seconds)

2. **In-Between Tab**: Insert motion at specific time range
   - Input: Text prompt + Start time + End time

3. **Suffix Tab**: Add motion after the existing animation
   - Input: Text prompt + Duration (seconds)

## Dependencies
- **Internal**: `Input`, `Button`, `FileUploadButton`, `TrajectoryCanvas`
- **External**: `axios`, `lucide-react` (Send, Plus, Trash2, RotateCcw, Sparkles icons)

## Usage Example
```tsx
<Chatbot 
  onFileReceived={(filename) => setBvhFile(filename)}
  onSend={() => setGenerating(true)}
  onAvatarUpdate={() => refreshAvatars()}
  selectedModel="maskcontrol"  // or 'bamm', 'momask', 'dancemosaic'
/>
```

## UI Layout

### BAMM Mode
```
┌────────────────────────────────┐
│ 🎬 Motion Chatbot              │
│ Describe the motion...         │
├────────────────────────────────┤
│ ┌──────────────────────────┐  │
│ │ Prompt #1              X │  │
│ └──────────────────────────┘  │
│ ┌──────────────────────────┐  │
│ │ Prompt #2              X │  │
│ └──────────────────────────┘  │
│ ➕ Add prompt                  │
├────────────────────────────────┤
│ [Upload File] [Generate] →     │
└────────────────────────────────┘
```

### MaskControl Mode
```
┌────────────────────────────────┐
│ 🎬 Motion Chatbot              │
├────────────────────────────────┤
│ [Avoidance] [Trajectory] [Control Joint] │
├────────────────────────────────┤
│  🦴 Control Joint Generation    │
│  Advanced joint control with   │
│  custom constraints            │
├────────────────────────────────┤
│ [Upload File] [Generate Motion]│
└────────────────────────────────┘
```

### Editing Mode (BAMM)
```
┌────────────────────────────────┐
│ 🎬 Edit Motion                 │
│ Add new motions to animation   │
├────────────────────────────────┤
│ [Prefix] [In-between] [Suffix] │
├────────────────────────────────┤
│ Prompt: ________________       │
│ Duration: _____ seconds        │
├────────────────────────────────┤
│ [Upload File] [Add Motion] →   │
└────────────────────────────────┘
```

## Styling
- Modern chat interface design
- Responsive layout with Tailwind CSS
- Icon buttons for intuitive interaction
- Loading animations for feedback 