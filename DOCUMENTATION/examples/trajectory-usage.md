# Trajectory Generators - Usage Examples

This document provides practical examples of using the trajectory generation system in your code.

## Basic Usage

### Example 1: Generate and Use a Preset Trajectory

```typescript
import { getSine, trajectoryToArray } from '@/lib/trajectoryGenerators';

// Generate a sine wave trajectory
const trajectory = getSine();

// trajectory is an array of 196 TrajectoryPoint objects: { x, y, z }
console.log(`Generated ${trajectory.length} trajectory points`);

// Convert to array format if needed for API
const trajectoryArray = trajectoryToArray(trajectory);
// Returns: [[x1, y1, z1], [x2, y2, z2], ...]
```

### Example 2: Using Presets with Dropdown Selection

```typescript
import { TRAJECTORY_PRESETS } from '@/lib/trajectoryGenerators';

function TrajectorySelector() {
  const [selectedPreset, setSelectedPreset] = useState('sine');
  
  const generateTrajectory = () => {
    const preset = TRAJECTORY_PRESETS.find(p => p.id === selectedPreset);
    if (preset) {
      const trajectory = preset.generator();
      console.log(`Generated ${preset.name} with ${trajectory.length} points`);
      // Use trajectory...
    }
  };
  
  return (
    <select onChange={(e) => setSelectedPreset(e.target.value)}>
      {TRAJECTORY_PRESETS.map(preset => (
        <option key={preset.id} value={preset.id}>
          {preset.icon} {preset.name}
        </option>
      ))}
    </select>
  );
}
```

### Example 3: Create Custom Trajectory

```typescript
import { drawCurveLine } from '@/lib/trajectoryGenerators';

// Create a custom sine wave
const customTrajectory = drawCurveLine(
  [0, 1.0, 0],    // Start position [x, y, z]
  0.4,            // Wave amplitude (height variation)
  0.025,          // Step length (how far to move each frame)
  40,             // Theta step (how many frames per wave cycle)
  196             // Total frames
);

// This creates a horizontal path with vertical waves
```

## Advanced Examples

### Example 4: Visualize Trajectory on Canvas

```typescript
import { trajectoryTo2DPath } from '@/lib/trajectoryGenerators';

function visualizeTrajectory(trajectory: TrajectoryPoint[], canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  
  // Convert 3D trajectory to 2D canvas coordinates
  const path2D = trajectoryTo2DPath(trajectory, canvas.width, canvas.height);
  
  // Draw the path
  ctx.beginPath();
  ctx.moveTo(path2D[0].x, path2D[0].y);
  
  for (let i = 1; i < path2D.length; i++) {
    ctx.lineTo(path2D[i].x, path2D[i].y);
  }
  
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 2;
  ctx.stroke();
  
  // Draw start point (green)
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(path2D[0].x, path2D[0].y, 5, 0, Math.PI * 2);
  ctx.fill();
  
  // Draw end point (red)
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(path2D[path2D.length - 1].x, path2D[path2D.length - 1].y, 5, 0, Math.PI * 2);
  ctx.fill();
}

// Usage
const trajectory = getSine();
visualizeTrajectory(trajectory, myCanvas);
```

### Example 5: Blend Two Trajectories

```typescript
import { getSine, drawStraightLine, TrajectoryPoint } from '@/lib/trajectoryGenerators';

function blendTrajectories(
  traj1: TrajectoryPoint[],
  traj2: TrajectoryPoint[],
  blendFactor: number // 0 to 1
): TrajectoryPoint[] {
  return traj1.map((point, i) => ({
    x: point.x * (1 - blendFactor) + traj2[i].x * blendFactor,
    y: point.y * (1 - blendFactor) + traj2[i].y * blendFactor,
    z: point.z * (1 - blendFactor) + traj2[i].z * blendFactor,
  }));
}

// Create a trajectory that's 75% sine wave, 25% straight line
const sine = getSine();
const straight = drawStraightLine();
const blended = blendTrajectories(sine, straight, 0.25);
```

### Example 6: Apply Transformations

```typescript
import { TrajectoryPoint } from '@/lib/trajectoryGenerators';

// Scale a trajectory
function scaleTrajectory(trajectory: TrajectoryPoint[], scale: number): TrajectoryPoint[] {
  return trajectory.map(point => ({
    x: point.x * scale,
    y: point.y,
    z: point.z * scale,
  }));
}

// Translate a trajectory
function translateTrajectory(
  trajectory: TrajectoryPoint[],
  offset: { x: number; y: number; z: number }
): TrajectoryPoint[] {
  return trajectory.map(point => ({
    x: point.x + offset.x,
    y: point.y + offset.y,
    z: point.z + offset.z,
  }));
}

// Rotate trajectory around Y axis
function rotateTrajectoryY(trajectory: TrajectoryPoint[], angleRad: number): TrajectoryPoint[] {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  
  return trajectory.map(point => ({
    x: point.x * cos - point.z * sin,
    y: point.y,
    z: point.x * sin + point.z * cos,
  }));
}

// Usage
const original = getSine();
const scaled = scaleTrajectory(original, 1.5);
const moved = translateTrajectory(scaled, { x: 0.5, y: 0, z: 0 });
const rotated = rotateTrajectoryY(moved, Math.PI / 4); // 45 degrees
```

### Example 7: Analyze Trajectory

```typescript
import { TrajectoryPoint } from '@/lib/trajectoryGenerators';

function analyzeTrajectory(trajectory: TrajectoryPoint[]) {
  // Calculate total distance
  let totalDistance = 0;
  for (let i = 1; i < trajectory.length; i++) {
    const dx = trajectory[i].x - trajectory[i - 1].x;
    const dy = trajectory[i].y - trajectory[i - 1].y;
    const dz = trajectory[i].z - trajectory[i - 1].z;
    totalDistance += Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  
  // Find bounding box
  const xs = trajectory.map(p => p.x);
  const ys = trajectory.map(p => p.y);
  const zs = trajectory.map(p => p.z);
  
  const bounds = {
    min: { x: Math.min(...xs), y: Math.min(...ys), z: Math.min(...zs) },
    max: { x: Math.max(...xs), y: Math.max(...ys), z: Math.max(...zs) },
  };
  
  const dimensions = {
    width: bounds.max.x - bounds.min.x,
    height: bounds.max.y - bounds.min.y,
    depth: bounds.max.z - bounds.min.z,
  };
  
  return {
    totalDistance,
    bounds,
    dimensions,
    pointCount: trajectory.length,
  };
}

// Usage
const trajectory = drawCircleWithWaves();
const analysis = analyzeTrajectory(trajectory);
console.log(`Total distance: ${analysis.totalDistance.toFixed(2)}`);
console.log(`Dimensions: ${analysis.dimensions.width.toFixed(2)} x ${analysis.dimensions.depth.toFixed(2)}`);
```

### Example 8: Export Trajectory to Different Formats

```typescript
import { TrajectoryPoint, trajectoryToArray } from '@/lib/trajectoryGenerators';

// Export as JSON
function exportToJSON(trajectory: TrajectoryPoint[]): string {
  return JSON.stringify(trajectory, null, 2);
}

// Export as CSV
function exportToCSV(trajectory: TrajectoryPoint[]): string {
  const header = 'frame,x,y,z\n';
  const rows = trajectory.map((point, i) => 
    `${i},${point.x},${point.y},${point.z}`
  ).join('\n');
  return header + rows;
}

// Export as flat array (for ML models)
function exportFlat(trajectory: TrajectoryPoint[]): number[] {
  return trajectory.flatMap(p => [p.x, p.y, p.z]);
}

// Usage
const trajectory = getSine();

// Download as CSV
const csv = exportToCSV(trajectory);
const blob = new Blob([csv], { type: 'text/csv' });
const url = URL.createObjectURL(blob);
const link = document.createElement('a');
link.href = url;
link.download = 'trajectory.csv';
link.click();
```

## Integration with MaskControl

### Example 9: Send Trajectory to MaskControl API

```typescript
import axios from 'axios';
import { getSine } from '@/lib/trajectoryGenerators';

async function generateMotionWithTrajectory() {
  const trajectory = getSine();
  
  // Convert to 2D for API
  const path2D = trajectoryTo2DPath(trajectory, 280, 200);
  
  try {
    // Set trajectory
    await axios.post('http://api-endpoint/maskcontrol/set-trajectory', {
      path: path2D,
      canvas_width: 280,
      canvas_height: 200
    }, {
      headers: {
        'Content-Type': 'application/json',
      }
    });
    
    // Generate motion
    const response = await axios.post('http://api-endpoint/maskcontrol/generate-custom', {});
    
    const filename = response.data.filename;
    console.log(`Motion generated: ${filename}`);
    
    return filename;
  } catch (error) {
    console.error('Error generating motion:', error);
  }
}
```

## Tips and Best Practices

### 1. Frame Count
Always generate 196 frames to match the model's expectations:
```typescript
const steps = 196; // Standard frame count
const trajectory = drawCurveLine([0, 0.8, 0], 0.15, 0.01, 50, steps);
```

### 2. Y-Axis (Height)
Keep Y values reasonable for human motion (typically 0.8 to 1.5):
```typescript
const startCoord: [number, number, number] = [0, 0.9, 0]; // Good height
```

### 3. Step Length
Adjust step length based on desired speed:
```typescript
const slowMotion = drawCurveLine([0, 0.8, 0], 0.15, 0.005, 50, 196);  // Slow
const fastMotion = drawCurveLine([0, 0.8, 0], 0.15, 0.03, 50, 196);   // Fast
```

### 4. Theta Step (Wave Frequency)
Control how many frames per wave cycle:
```typescript
const tightWaves = drawCurveLine([0, 0.8, 0], 0.15, 0.01, 20, 196);   // Tight waves
const smoothWaves = drawCurveLine([0, 0.8, 0], 0.15, 0.01, 100, 196); // Smooth waves
```

## See Also

- [TrajectoryGenerators.md](../components/TrajectoryGenerators.md) - Full API reference
- [MaskControl Documentation](../maskcontrol.md) - MaskControl integration
- [Chatbot Component](../components/Chatbot.md) - UI integration

