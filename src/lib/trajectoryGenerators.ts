/**
 * Trajectory Generation Functions
 * TypeScript equivalents of Python trajectory generators for motion control
 */

export interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
}

/**
 * Generates a sine wave trajectory
 * @param startCoord Starting coordinates [x, y, z]
 * @param radius Wave amplitude (height)
 * @param stepLength Length per step
 * @param thetaStep Controls spiral tightness (loop length)
 * @param steps Total number of frames (default 196)
 */
export function drawCurveLine(
  startCoord: [number, number, number],
  radius: number,
  stepLength: number,
  thetaStep: number = 50,
  steps: number = 196
): TrajectoryPoint[] {
  const [x0, y0, z0] = startCoord;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const x = x0 + stepLength * i;
    const theta = (2 * Math.PI * i) / thetaStep;
    const z = z0 + radius * Math.sin(theta);
    const y = y0;
    
    trajectory.push({ x, y, z });
  }

  return trajectory;
}

/**
 * Generates a sine wave with up and down motion (short version with padding)
 */
export function getSineUpdown(): TrajectoryPoint[] {
  const frameWithPadding = 70 - 16;
  const startCoord: [number, number, number] = [0.2243, -0.1090, 0.0273];
  const radius = 0.5; // height
  const stepLength = 0.6 / frameWithPadding; // long
  const thetaStep = 100; // loop length
  const steps = frameWithPadding;

  const [x0, y0, z0] = startCoord;
  const trajectory: TrajectoryPoint[] = [];

  // Fill with zeros for the first 16 frames
  for (let i = 0; i < 16; i++) {
    trajectory.push({ x: 0, y: 0, z: 0 });
  }

  // Generate the actual trajectory
  for (let i = 0; i < steps; i++) {
    const x = x0 + stepLength * i;
    const theta = (2 * Math.PI * i) / thetaStep;
    const z = z0 + radius * Math.sin(theta);
    const y = y0;
    
    // Note: Python code uses (y, z, x) order
    trajectory.push({ x, y, z });
  }

  // Pad to 196 frames
  while (trajectory.length < 196) {
    trajectory.push({ x: 0, y: 0, z: 0 });
  }

  return trajectory;
}

/**
 * Generates a sine wave with up and down motion (full 196 frames)
 */
export function getSineUpdown2(): TrajectoryPoint[] {
  const frameWithPadding = 196;
  const startCoord: [number, number, number] = [0.2264, -0.3000, 1.0730];
  const radius = 0.15; // height
  const stepLength = 2.3 / frameWithPadding; // long
  const thetaStep = 60; // loop length
  const steps = frameWithPadding;

  const [x0, y0, z0] = startCoord;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const x = x0 + stepLength * i;
    const theta = (2 * Math.PI * i) / thetaStep;
    const z = z0 + radius * Math.sin(theta);
    const y = y0;
    
    trajectory.push({ x, y, z });
  }

  return trajectory;
}

/**
 * Generates a basic sine wave trajectory
 */
export function getSine(): TrajectoryPoint[] {
  const frameWithPadding = 196;
  const startCoord: [number, number, number] = [0, 0.9, 0];
  const radius = 0.15;
  const stepLength = 2.5 / frameWithPadding;
  const thetaStep = 30;
  const steps = frameWithPadding;

  const [x0, y0, z0] = startCoord;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const x = x0 + stepLength * i;
    const theta = (2 * Math.PI * i) / thetaStep;
    const z = z0 + radius * Math.sin(theta);
    const y = y0;
    
    // Note: Python returns (z, y, x) order here
    trajectory.push({ x, y, z });
  }

  return trajectory;
}

/**
 * Generates a circular trajectory with wave motion in Y axis
 */
export function drawCircleWithWaves(steps: number = 196): TrajectoryPoint[] {
  const startCoord: [number, number, number] = [0, 0.8, 0];
  const radius = 1;
  const waveAmplitude = 0.1;
  const waveFrequency = 5;

  const [x0, y0, z0] = startCoord;
  const centerX = x0;
  const centerZ = z0;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const angle = (2 * Math.PI * i) / steps;
    const x = (centerX - radius) + radius * Math.cos(angle);
    const z = centerZ + radius * Math.sin(angle);
    const y = y0 + waveAmplitude * Math.sin(waveFrequency * angle);
    
    // Note: Python returns (-x, y, z)
    trajectory.push({ x: -x, y, z });
  }

  return trajectory;
}

/**
 * Generates a circular trajectory with wave motion (variant 2, smaller radius)
 */
export function drawCircleWithWaves2(steps: number = 196): TrajectoryPoint[] {
  const startCoord: [number, number, number] = [-0.4, 1.3, 0];
  const radius = 0.6;
  const waveAmplitude = 0.1;
  const waveFrequency = 5;

  const [x0, y0, z0] = startCoord;
  const centerX = x0;
  const centerZ = z0;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const angle = (2 * Math.PI * i) / steps;
    const x = (centerX - radius) + radius * Math.cos(angle);
    const z = centerZ + radius * Math.sin(angle);
    const y = y0 + waveAmplitude * Math.sin(waveFrequency * angle);
    
    trajectory.push({ x: -x, y, z });
  }

  return trajectory;
}

/**
 * Generates a straight line trajectory
 */
export function drawStraightLine(): TrajectoryPoint[] {
  const startCoord: [number, number, number] = [0, 0.8, 0];
  const stepLength = 0.01;
  const steps = 196;

  const [x0, y0, z0] = startCoord;
  const trajectory: TrajectoryPoint[] = [];

  for (let i = 0; i < steps; i++) {
    const x = x0 + stepLength * i;
    const y = y0;
    const z = z0;
    
    // Note: Python returns (z, y, x) order
    trajectory.push({ x, y, z });
  }

  return trajectory;
}

/**
 * Helper function to convert trajectory to flat array format
 * if needed for API calls
 */
export function trajectoryToArray(trajectory: TrajectoryPoint[]): number[][] {
  return trajectory.map(point => [point.x, point.y, point.z]);
}

/**
 * Helper function to convert 3D trajectory to 2D canvas coordinates
 * Projects X-Z plane to 2D canvas (ignoring Y/height for drawing)
 */
export function trajectoryTo2DPath(
  trajectory: TrajectoryPoint[],
  canvasWidth: number,
  canvasHeight: number
): { x: number; y: number }[] {
  if (trajectory.length === 0) return [];

  // Find bounds in X-Z plane
  const xValues = trajectory.map(p => p.x);
  const zValues = trajectory.map(p => p.z);
  
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minZ = Math.min(...zValues);
  const maxZ = Math.max(...zValues);
  
  const rangeX = maxX - minX || 1;
  const rangeZ = maxZ - minZ || 1;
  
  // Add padding
  const padding = 20;
  const drawWidth = canvasWidth - 2 * padding;
  const drawHeight = canvasHeight - 2 * padding;
  
  // Map to canvas coordinates
  return trajectory.map(point => ({
    x: padding + ((point.x - minX) / rangeX) * drawWidth,
    y: padding + ((point.z - minZ) / rangeZ) * drawHeight,
  }));
}

/**
 * Helper function to create a custom trajectory with your own parameters
 */
export function createCustomTrajectory(
  type: 'sine' | 'circle' | 'circle-small' | 'line' | 'wave' | 'sine-updown' | 'sine-updown2',
  params: {
    startCoord?: [number, number, number];
    radius?: number;
    stepLength?: number;
    thetaStep?: number;
    steps?: number;
    waveAmplitude?: number;
    waveFrequency?: number;
  } = {}
): TrajectoryPoint[] {
  const defaults = {
    startCoord: [0, 0.8, 0] as [number, number, number],
    radius: 1,
    stepLength: 0.01,
    thetaStep: 50,
    steps: 196,
    waveAmplitude: 0.1,
    waveFrequency: 5,
  };

  const config = { ...defaults, ...params };

  switch (type) {
    case 'sine':
      return getSine();
    case 'circle':
      return drawCircleWithWaves(config.steps);
    case 'circle-small':
      return drawCircleWithWaves2(config.steps);
    case 'line':
      return drawStraightLine();
    case 'wave':
      return drawCurveLine(
        config.startCoord,
        config.radius,
        config.stepLength,
        config.thetaStep,
        config.steps
      );
    case 'sine-updown':
      return getSineUpdown();
    case 'sine-updown2':
      return getSineUpdown2();
    default:
      return drawStraightLine();
  }
}

/**
 * Preset trajectory configurations for quick access
 */
export const TRAJECTORY_PRESETS = [
  {
    id: 'line',
    name: 'Straight Line',
    description: 'Simple forward motion',
    icon: '→',
    generator: drawStraightLine,
  },
  {
    id: 'sine',
    name: 'Sine Wave',
    description: 'Smooth S-curve path',
    icon: '〰️',
    generator: getSine,
  },
  {
    id: 'circle',
    name: 'Large Circle',
    description: 'Circular motion with waves',
    icon: '⭕',
    generator: () => drawCircleWithWaves(),
  },
  {
    id: 'circle-small',
    name: 'Small Circle',
    description: 'Tight circular motion',
    icon: '🔵',
    generator: () => drawCircleWithWaves2(),
  },
  {
    id: 'sine-updown',
    name: 'Sine Up/Down',
    description: 'Wave with vertical motion',
    icon: '📈',
    generator: getSineUpdown,
  },
  {
    id: 'sine-updown2',
    name: 'Sine Up/Down 2',
    description: 'Extended wave motion',
    icon: '📊',
    generator: getSineUpdown2,
  },
] as const;

