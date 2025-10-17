# Trajectory Generators

The trajectory generator system provides preset motion paths that can be used with the MaskControl model for trajectory-based motion generation.

## Overview

The system consists of two main parts:
1. **Trajectory Generators Library** (`src/lib/trajectoryGenerators.ts`) - Functions to generate 3D trajectory paths
2. **TrajectoryCanvas Component** (`src/components/TrajectoryCanvas.tsx`) - UI component with preset selection and custom drawing

## Available Presets

### 1. Straight Line (→)
- **Description**: Simple forward motion
- **Use Case**: Basic walking or running in a straight path
- **Generator**: `drawStraightLine()`
- **Parameters**: 196 steps, step length 0.01

### 2. Sine Wave (〰️)
- **Description**: Smooth S-curve path
- **Use Case**: Weaving, zigzag movement
- **Generator**: `getSine()`
- **Parameters**: Radius 0.15, theta step 30

### 3. Large Circle (⭕)
- **Description**: Circular motion with waves
- **Use Case**: Spinning, circular dance moves
- **Generator**: `drawCircleWithWaves()`
- **Parameters**: Radius 1.0, wave amplitude 0.1

### 4. Small Circle (🔵)
- **Description**: Tight circular motion
- **Use Case**: Small circular patterns
- **Generator**: `drawCircleWithWaves2()`
- **Parameters**: Radius 0.6, wave amplitude 0.1

### 5. Sine Up/Down (📈)
- **Description**: Wave with vertical motion (padded)
- **Use Case**: Up and down wavy motion
- **Generator**: `getSineUpdown()`
- **Parameters**: 54 active frames, padded to 196

### 6. Sine Up/Down 2 (📊)
- **Description**: Extended wave motion (full 196 frames)
- **Use Case**: Long wavy trajectory
- **Generator**: `getSineUpdown2()`
- **Parameters**: Full 196 frames, radius 0.15

## Usage

### In TrajectoryCanvas Component

The TrajectoryCanvas component automatically includes all presets:

```tsx
import TrajectoryCanvas from "@/components/TrajectoryCanvas";

<TrajectoryCanvas onPathComplete={setTrajectoryPath} />
```

Users can:
1. Click "Choose Preset Path" to see all available presets
2. Select a preset to automatically generate and visualize the path
3. Or draw a custom path on the canvas

### Programmatic Usage

You can use the trajectory generators directly in your code:

```typescript
import { 
  drawStraightLine, 
  getSine, 
  drawCircleWithWaves,
  TRAJECTORY_PRESETS 
} from '@/lib/trajectoryGenerators';

// Generate a specific trajectory
const straightPath = drawStraightLine();
// Returns: TrajectoryPoint[] - array of {x, y, z} objects

// Use a preset
const preset = TRAJECTORY_PRESETS.find(p => p.id === 'sine');
const sinePath = preset.generator();

// Convert to 2D for visualization
import { trajectoryTo2DPath } from '@/lib/trajectoryGenerators';
const path2D = trajectoryTo2DPath(sinePath, canvasWidth, canvasHeight);
```

### Custom Trajectory Creation

```typescript
import { createCustomTrajectory } from '@/lib/trajectoryGenerators';

// Create a custom sine wave
const customPath = createCustomTrajectory('wave', {
  startCoord: [0, 0.8, 0],
  radius: 0.2,
  stepLength: 0.015,
  thetaStep: 40,
  steps: 196
});
```

## Coordinate System

The trajectory generators use a 3D coordinate system:
- **X**: Horizontal movement (left/right)
- **Y**: Vertical movement (up/down, height)
- **Z**: Depth movement (forward/back)

When converted to 2D for canvas visualization, the system projects the X-Z plane (top-down view).

## API Integration

When using with MaskControl's trajectory mode:

```typescript
// The Chatbot component automatically handles this
await axios.post(`${port}/maskcontrol/set-trajectory`, {
  path: trajectoryPath,  // 2D path from TrajectoryCanvas
  canvas_width: 280,
  canvas_height: 200
});
```

The backend will convert the 2D canvas coordinates to 3D motion trajectories.

## Adding New Presets

To add a new preset trajectory:

1. **Create the generator function** in `trajectoryGenerators.ts`:

```typescript
export function myCustomTrajectory(): TrajectoryPoint[] {
  const trajectory: TrajectoryPoint[] = [];
  // Generate your trajectory
  for (let i = 0; i < 196; i++) {
    trajectory.push({ x: ..., y: ..., z: ... });
  }
  return trajectory;
}
```

2. **Add to TRAJECTORY_PRESETS** array:

```typescript
export const TRAJECTORY_PRESETS = [
  // ... existing presets
  {
    id: 'my-custom',
    name: 'My Custom',
    description: 'Custom trajectory description',
    icon: '✨',
    generator: myCustomTrajectory,
  },
];
```

3. The preset will automatically appear in the TrajectoryCanvas dropdown!

## Technical Details

### Frame Count
All trajectories generate **196 frames** by default, which is the standard length expected by the motion generation models.

### Coordinate Conversion
- **3D to 2D**: `trajectoryTo2DPath()` projects X-Z coordinates to canvas space
- **Array Format**: `trajectoryToArray()` converts to `number[][]` for API calls

### Python Equivalence
These TypeScript functions are equivalent to the Python trajectory generators used in the ML pipeline. The coordinate systems and mathematical operations match the original implementation.

## Examples

### Example 1: Using a preset in custom code

```typescript
import { TRAJECTORY_PRESETS } from '@/lib/trajectoryGenerators';

const handleGenerateMotion = () => {
  // Use the large circle preset
  const circlePreset = TRAJECTORY_PRESETS.find(p => p.id === 'circle');
  const trajectory = circlePreset.generator();
  
  console.log(`Generated ${trajectory.length} points`);
  // Process trajectory...
};
```

### Example 2: Creating a custom S-curve

```typescript
import { drawCurveLine } from '@/lib/trajectoryGenerators';

const sCurve = drawCurveLine(
  [0, 0.9, 0],    // start at origin, height 0.9
  0.3,            // amplitude of 0.3
  0.02,           // step length
  50,             // one complete wave every 50 steps
  196             // total frames
);
```

## See Also

- [MaskControl Documentation](./maskcontrol.md) - Using trajectories with MaskControl
- [Canvas Component](./Canvas.md) - 3D visualization of motion
- [Chatbot Component](./Chatbot.md) - UI integration

