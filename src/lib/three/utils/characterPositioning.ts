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

export function zoomOutCamera(camera: THREE.PerspectiveCamera, controls: OrbitControls, multiplier: number = 25) {
  if (!camera || !controls || typeof multiplier !== "number" || multiplier <= 1) {
    return;
  }

  const target = controls.target.clone();
  const offset = new THREE.Vector3().subVectors(camera.position, target);

  if (offset.lengthSq() === 0) {
    offset.set(0, 0, 1);
  }

  const newOffset = offset.multiplyScalar(2.7);
  const maxDistance = (controls as any).maxDistance;
  if (typeof maxDistance === "number" && maxDistance > 0 && newOffset.length() > maxDistance) {
    newOffset.setLength(maxDistance);
  }

  const minDistance = (controls as any).minDistance;
  if (typeof minDistance === "number" && minDistance > 0 && newOffset.length() < minDistance) {
    newOffset.setLength(minDistance);
  }

  camera.position.copy(target).add(newOffset);
  controls.update();
}
