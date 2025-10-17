# Trajectory Generators - Quick Reference

## 🚀 Quick Start

```typescript
import { getSine } from '@/lib/trajectoryGenerators';

const trajectory = getSine(); // Returns 196 TrajectoryPoint objects
```

## 📦 Available Presets

| Preset | Function | Icon | Use Case |
|--------|----------|------|----------|
| **Straight Line** | `drawStraightLine()` | → | Forward walking/running |
| **Sine Wave** | `getSine()` | 〰️ | Weaving, S-curves |
| **Large Circle** | `drawCircleWithWaves()` | ⭕ | Circular dance, spinning |
| **Small Circle** | `drawCircleWithWaves2()` | 🔵 | Tight circular patterns |
| **Sine Up/Down** | `getSineUpdown()` | 📈 | Wave with vertical motion |
| **Sine Up/Down 2** | `getSineUpdown2()` | 📊 | Extended wave motion |

## 🎨 In UI Components

```typescript
import TrajectoryCanvas from "@/components/TrajectoryCanvas";

<TrajectoryCanvas onPathComplete={(path) => {
  console.log(`User created path with ${path.length} points`);
}} />
```

Users can:
1. Click **"Choose Preset Path"** button
2. Select from 6 preset trajectories
3. Or draw a custom path on canvas

## 🔧 Common Operations

### Generate a Trajectory
```typescript
import { getSine } from '@/lib/trajectoryGenerators';
const traj = getSine();
// Returns: TrajectoryPoint[] = [{ x, y, z }, ...]
```

### Convert to Array Format
```typescript
import { trajectoryToArray } from '@/lib/trajectoryGenerators';
const trajArray = trajectoryToArray(traj);
// Returns: [[x1,y1,z1], [x2,y2,z2], ...]
```

### Project to 2D Canvas
```typescript
import { trajectoryTo2DPath } from '@/lib/trajectoryGenerators';
const path2D = trajectoryTo2DPath(traj, canvasWidth, canvasHeight);
// Returns: [{ x, y }, { x, y }, ...]
```

### Use All Presets
```typescript
import { TRAJECTORY_PRESETS } from '@/lib/trajectoryGenerators';

TRAJECTORY_PRESETS.forEach(preset => {
  const traj = preset.generator();
  console.log(`${preset.name}: ${traj.length} points`);
});
```

## 🎯 Custom Trajectories

### Basic Sine Wave
```typescript
import { drawCurveLine } from '@/lib/trajectoryGenerators';

const customWave = drawCurveLine(
  [0, 0.9, 0],  // Start position
  0.3,          // Wave amplitude
  0.02,         // Step length
  50,           // Frames per wave cycle
  196           // Total frames
);
```

### Using Helper Function
```typescript
import { createCustomTrajectory } from '@/lib/trajectoryGenerators';

const traj = createCustomTrajectory('sine', {
  startCoord: [0, 1.0, 0],
  radius: 0.2,
  stepLength: 0.015,
  steps: 196
});
```

## 📊 Coordinate System

```
Y (Height)
↑
|
|___→ X (Horizontal)
/
Z (Depth)
```

- **X**: Left (-) / Right (+)
- **Y**: Down (-) / Up (+)  [typically 0.8 - 1.5]
- **Z**: Back (-) / Forward (+)
- **Frames**: Always 196 for motion models

## 🔗 API Integration (MaskControl)

```typescript
import axios from 'axios';
import { getSine, trajectoryTo2DPath } from '@/lib/trajectoryGenerators';

// 1. Generate trajectory
const trajectory3D = getSine();

// 2. Convert to 2D for canvas
const path2D = trajectoryTo2DPath(trajectory3D, 280, 200);

// 3. Send to API
await axios.post(`${API_URL}/maskcontrol/set-trajectory`, {
  path: path2D,
  canvas_width: 280,
  canvas_height: 200
});

// 4. Generate motion
const response = await axios.post(`${API_URL}/maskcontrol/generate-custom`, {});
```

## 📝 Type Definitions

```typescript
interface TrajectoryPoint {
  x: number;  // Horizontal position
  y: number;  // Height
  z: number;  // Depth
}

type TrajectoryPreset = {
  id: string;
  name: string;
  description: string;
  icon: string;
  generator: () => TrajectoryPoint[];
}
```

## 🎬 Complete Example

```typescript
import { 
  TRAJECTORY_PRESETS, 
  trajectoryTo2DPath 
} from '@/lib/trajectoryGenerators';

function MyMotionGenerator() {
  const [selectedId, setSelectedId] = useState('sine');
  
  const generateMotion = async () => {
    // Find preset
    const preset = TRAJECTORY_PRESETS.find(p => p.id === selectedId);
    if (!preset) return;
    
    // Generate 3D trajectory
    const trajectory3D = preset.generator();
    
    // Convert to 2D for visualization
    const path2D = trajectoryTo2DPath(trajectory3D, 280, 200);
    
    // Send to API
    await axios.post('/api/set-trajectory', { path: path2D });
    const result = await axios.post('/api/generate-motion');
    
    console.log('Motion generated!', result.data);
  };
  
  return (
    <div>
      <select onChange={(e) => setSelectedId(e.target.value)}>
        {TRAJECTORY_PRESETS.map(p => (
          <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
        ))}
      </select>
      <button onClick={generateMotion}>Generate</button>
    </div>
  );
}
```

## 📚 Documentation Links

- **Full Documentation**: [TrajectoryGenerators.md](./components/TrajectoryGenerators.md)
- **Usage Examples**: [trajectory-usage.md](./examples/trajectory-usage.md)
- **Component Integration**: [Chatbot.md](./components/Chatbot.md)

## 💡 Tips

1. **Always use 196 frames** - Standard for motion models
2. **Keep Y between 0.8-1.5** - Realistic human height
3. **Adjust stepLength** - Control motion speed (0.005-0.03)
4. **Adjust thetaStep** - Control wave frequency (20-100)
5. **Test on canvas first** - Use `trajectoryTo2DPath()` to visualize

## 🐛 Troubleshooting

**Issue**: Trajectory looks wrong on canvas
- **Solution**: Check X-Z coordinates, Y is height (not shown in 2D)

**Issue**: Motion is too fast/slow
- **Solution**: Adjust `stepLength` parameter

**Issue**: Waves too tight/loose
- **Solution**: Adjust `thetaStep` parameter

**Issue**: Character doesn't follow path
- **Solution**: Verify trajectory sent to API matches canvas visualization

