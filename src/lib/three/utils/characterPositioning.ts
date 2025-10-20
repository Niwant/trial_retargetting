import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export function getCharacterPosition(index: number, totalCharacters: number): [number, number, number] {
  if (totalCharacters === 1) return [0, 0, 0];
  
  const spacing = 3;
  const startOffset = -(totalCharacters - 1) * spacing / 2;
  return [startOffset + index * spacing, 0, 0];
}

export function updateCameraForMultipleCharacters(camera: THREE.PerspectiveCamera, controls: OrbitControls, characterCount: number) {
  const baseDistance = 3;
  const distance = baseDistance + (characterCount - 1) * 1.2;
  const height = 2 + (characterCount - 1) * 0.3;
  
  camera.position.set(0, height, distance);
  controls.target.set(0, 1, 0);
  controls.update();
}

export function fitCameraToCharacters(camera: THREE.PerspectiveCamera, controls: OrbitControls, characters: THREE.Object3D[]) {
  if (!characters || characters.length === 0) {
    return;
  }

  const bounds = new THREE.Box3();
  characters.forEach(character => {
    bounds.expandByObject(character);
  });

  if (!Number.isFinite(bounds.min.y) || !Number.isFinite(bounds.max.y)) {
    return;
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  bounds.getSize(size);
  bounds.getCenter(center);

  const verticalFieldOfView = THREE.MathUtils.degToRad(camera.fov);
  const horizontalFieldOfView = 2 * Math.atan(Math.tan(verticalFieldOfView / 2) * camera.aspect);

  const halfHeight = size.y ;
  const halfHorizontalSpan = Math.max(size.x, size.z) * 0.5;

  const distanceForHeight = halfHeight / Math.tan(verticalFieldOfView / 2);
  const distanceForWidth = halfHorizontalSpan / Math.tan(horizontalFieldOfView / 2);

  const distance = Math.max(distanceForHeight, distanceForWidth) * 1.35 + 0.5;
  const targetY = bounds.min.y + halfHeight;

  camera.position.set(center.x * 50, targetY * 3.5, center.z + distance * 20);
  controls.target.set(center.x * 50, targetY * 3.5, center.z * 20);
  controls.update();
}
