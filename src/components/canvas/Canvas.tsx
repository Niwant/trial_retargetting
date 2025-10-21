import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { saveAs } from "file-saver";
import create_glb from "@/components/create_glb";
import { useCharacterControls } from "@/contexts/CharacterControlsContext";
import { parseAssetReference } from "@/lib/assetReference";
import { CanvasProps, RetargetResult, ModelMetadata } from "@/types/three";
import { remapClipBoneBindings } from "@/lib/three/retargeting/retargetHelpers";
import { normalizeCharacterScale } from "@/lib/three/utils/scaleNormalization";
import { getCharacterPosition, updateCameraForMultipleCharacters, zoomOutCamera } from "@/lib/three/utils/characterPositioning";
import { getSource } from "@/lib/three/loaders/bvhLoader";
import { retargetModel } from "@/lib/three/retargeting";
import { setupSkyAndClouds, setupGround, setupLighting } from "@/lib/three/scene/setupScene";
import { CanvasOverlays } from "./CanvasOverlays";

const CanvasComponent = ({ 
  bvhFile, 
  trigger, 
  selectedCharacters = [],
  onProgressChange,
  onDurationChange,
  onTrimRangeChange,
  onFileReceived,
  onSend,
  onAvatarUpdate,
  onExportHandlersReady,
  onPlaybackHandlersReady,
  onPlayStateChange,
  maskControlMode,
  avoidancePoints = [],
}: CanvasProps) => {

  const sceneRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mixersRef = useRef<THREE.AnimationMixer[]>([]);
  const clockRef = useRef(new THREE.Clock());

  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [trimRange, setTrimRange] = useState<[number, number]>([0, 0]);
  const trimRangeRef = useRef<[number, number]>([0, 0]);
  useEffect(() => { trimRangeRef.current = trimRange; }, [trimRange]);
  const [loadingCharacters, setLoadingCharacters] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const isPlayingRef = useRef(isPlaying);
  
  // MaskControl state
  const [internalMaskControlMode, setInternalMaskControlMode] = useState<import("@/components/Chatbot").MaskControlMode | undefined>(undefined);
  const [internalAvoidancePoints, setInternalAvoidancePoints] = useState<[number, number, number, number][]>([]);
  const previousPointsRef = useRef<string>('');
  const internalAvoidancePointsRef = useRef<[number, number, number, number][]>([]);

  // Update internal state when props change (only if actually different)
  useEffect(() => {
    if (maskControlMode !== undefined && maskControlMode !== internalMaskControlMode) {
      setInternalMaskControlMode(maskControlMode);
    }
  }, [maskControlMode, internalMaskControlMode]);

  useEffect(() => {
    if (avoidancePoints.length > 0) {
      const pointsString = JSON.stringify(avoidancePoints);
      if (pointsString !== previousPointsRef.current) {
        console.log('📥 Canvas: Received avoidance points from props:', avoidancePoints);
        previousPointsRef.current = pointsString;
        setInternalAvoidancePoints(avoidancePoints);
        internalAvoidancePointsRef.current = avoidancePoints; // Keep ref in sync immediately
        console.log('✅ Canvas: Updated ref immediately to:', internalAvoidancePointsRef.current);
      }
    }
  }, [avoidancePoints]);

  // Keep ref in sync with state (backup mechanism)
  useEffect(() => {
    console.log('🔄 Canvas: Syncing ref from state:', internalAvoidancePoints);
    internalAvoidancePointsRef.current = internalAvoidancePoints;
    console.log('✅ Canvas: Ref is now:', internalAvoidancePointsRef.current);
  }, [internalAvoidancePoints]);

  const modelsRef = useRef<THREE.Object3D[]>([]);
  const modelMetadataRef = useRef<ModelMetadata[]>([]);
  const skeletonHelpersRef = useRef<THREE.Object3D[]>([]);
  const sceneRef_three = useRef<THREE.Scene | null>(null);
  const animationClipsRef = useRef<THREE.AnimationClip[]>([]);
  const lastSourceRef = useRef<{ clip: THREE.AnimationClip; skeleton: THREE.Skeleton } | null>(null);
  const bvhUrlRef = useRef<string | null>(null);
  const avoidanceSpheresRef = useRef<THREE.Mesh[]>([]);

  const {
    characterScale,
    setCharacterScale,
    characterRotation,
    setCharacterRotation,
    wireframe,
    setWireframe,
    showSkeleton,
    setShowSkeleton
  } = useCharacterControls();

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const raycasterRef = useRef<THREE.Raycaster>(new THREE.Raycaster());
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2());
  const draggedSphereRef = useRef<THREE.Mesh | null>(null);
  const dragPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const intersectionPointRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const [hoveredSphere, setHoveredSphere] = useState<number | null>(null);
  const [selectedSphere, setSelectedSphere] = useState<number | null>(null);
  
  // Shape types for avoidance points
  type ShapeType = 'sphere' | 'cube' | 'cone' | 'cylinder';
  const [pointShapes, setPointShapes] = useState<ShapeType[]>(['sphere', 'sphere', 'sphere', 'sphere']);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modeRef = useRef<import("@/components/Chatbot").MaskControlMode | undefined>(undefined);
  const isDraggingRef = useRef<boolean>(false);
  const justFinishedDraggingRef = useRef<boolean>(false);
  const onDragCompleteCallbackRef = useRef<((points: [number, number, number, number][]) => void) | null>(null);

  // Keep refs in sync with state
  useEffect(() => {
    modeRef.current = internalMaskControlMode;
  }, [internalMaskControlMode]);

  // Function for CanvasOverlays to register its drag complete callback
  const registerDragCallback = useCallback((callback: (points: [number, number, number, number][]) => void) => {
    console.log('📝 Canvas: Registered drag callback from CanvasOverlays');
    onDragCompleteCallbackRef.current = callback;
  }, []);

  // Function to create a car model as a group
  const createCarModel = useCallback((radius: number, color: number) => {
    const carGroup = new THREE.Group();
    
    // Car body (main box)
    const bodyGeometry = new THREE.BoxGeometry(radius * 2, radius * 0.8, radius * 3);
    const bodyMaterial = new THREE.MeshStandardMaterial({ 
      color: color,
      emissive: color,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.7,
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = radius * 0.4;
    body.castShadow = true;
    body.receiveShadow = true;
    carGroup.add(body);
    
    // Car roof (smaller box on top)
    const roofGeometry = new THREE.BoxGeometry(radius * 1.4, radius * 0.6, radius * 1.5);
    const roof = new THREE.Mesh(roofGeometry, bodyMaterial);
    roof.position.y = radius * 1.1;
    roof.position.z = -radius * 0.3;
    roof.castShadow = true;
    roof.receiveShadow = true;
    carGroup.add(roof);
    
    // Wheels (4 cylinders)
    const wheelGeometry = new THREE.CylinderGeometry(radius * 0.3, radius * 0.3, radius * 0.2, 16);
    const wheelMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x333333,
      emissive: 0x111111,
      emissiveIntensity: 0.3,
    });
    
    // Front left wheel
    const wheel1 = new THREE.Mesh(wheelGeometry, wheelMaterial);
    wheel1.position.set(-radius * 1.1, 0, radius * 1);
    wheel1.rotation.z = Math.PI / 2;
    wheel1.castShadow = true;
    wheel1.receiveShadow = true;
    carGroup.add(wheel1);
    
    // Front right wheel
    const wheel2 = new THREE.Mesh(wheelGeometry, wheelMaterial);
    wheel2.position.set(radius * 1.1, 0, radius * 1);
    wheel2.rotation.z = Math.PI / 2;
    wheel2.castShadow = true;
    wheel2.receiveShadow = true;
    carGroup.add(wheel2);
    
    // Back left wheel
    const wheel3 = new THREE.Mesh(wheelGeometry, wheelMaterial);
    wheel3.position.set(-radius * 1.1, 0, -radius * 1);
    wheel3.rotation.z = Math.PI / 2;
    wheel3.castShadow = true;
    wheel3.receiveShadow = true;
    carGroup.add(wheel3);
    
    // Back right wheel
    const wheel4 = new THREE.Mesh(wheelGeometry, wheelMaterial);
    wheel4.position.set(radius * 1.1, 0, -radius * 1);
    wheel4.rotation.z = Math.PI / 2;
    wheel4.castShadow = true;
    wheel4.receiveShadow = true;
    carGroup.add(wheel4);
    
    return carGroup;
  }, []);

  // Function to create geometry based on shape type
  const createShapeGeometry = useCallback((shapeType: ShapeType, radius: number) => {
    switch (shapeType) {
      case 'cube':
        return new THREE.BoxGeometry(radius * 2, radius * 2, radius * 2);
      case 'cone':
        // Cone for fire hydrant
        return new THREE.ConeGeometry(radius, radius * 2, 8);
      case 'cylinder':
        // Simple cylinder (not used for car anymore)
        return new THREE.CylinderGeometry(radius, radius, radius * 1.5, 16);
      case 'sphere':
      default:
        return new THREE.SphereGeometry(radius, 32, 32);
    }
  }, []);

  // Function to update sphere radius
  const updateSphereRadius = useCallback((index: number, newRadius: number) => {
    const currentPoints = internalAvoidancePointsRef.current;
    const updatedPoints: [number, number, number, number][] = [...currentPoints];
    
    if (updatedPoints[index]) {
      updatedPoints[index][3] = newRadius; // Update radius
      
      console.log(`🔄 Updated sphere ${index} radius to ${newRadius}`);
      
      // Update state and notify parent
      setInternalAvoidancePoints(updatedPoints);
      if (onDragCompleteCallbackRef.current) {
        onDragCompleteCallbackRef.current(updatedPoints);
      }
    }
  }, []);

  // Function to update shape type
  const updateShapeType = useCallback((index: number, newShape: ShapeType) => {
    setPointShapes(prev => {
      const updated = [...prev];
      updated[index] = newShape;
      return updated;
    });
    console.log(`🔄 Updated sphere ${index} shape to ${newShape}`);
  }, []);

  const exportSelectedToGLB = useCallback(async () => {
    const models = modelsRef.current;
    if (!models || models.length === 0) {
      throw new Error("No characters available to export.");
    }

    const source = lastSourceRef.current;
    if (!source) {
      throw new Error("No animation available. Generate or load motion before exporting.");
    }

    const exporter = new GLTFExporter();
    const exportGroup = new THREE.Group();
    const exportClips: THREE.AnimationClip[] = [];

    models.forEach((model, index) => {
      const clone = SkeletonUtils.clone(model);
      clone.traverse((child: any) => {
        if (child.isMesh && child.material) {
          const mat = child.material;
          const isStandard = (mat as any).isMeshStandardMaterial;
          const isBasic = (mat as any).isMeshBasicMaterial;
          if (!isStandard && !isBasic) {
            const color = (mat.color && mat.color.isColor) ? mat.color.clone() : new THREE.Color(0xffffff);
            const skinning = Boolean(mat.skinning);
            child.material = new THREE.MeshStandardMaterial({ color, skinning, metalness: 0.1, roughness: 0.9 });
          }
        }
      });
      exportGroup.add(clone);

      const metadata = modelMetadataRef.current[index] || {
        displayName: selectedCharacters[index] || `character_${index + 1}`,
        isMixamo: false,
        source: selectedCharacters[index] || `character_${index + 1}`,
      };

      const targetWrapper = { scene: clone };
      let exportResult: RetargetResult | null;

      if (metadata.isMixamo) {
        exportResult = retargetModel(source, targetWrapper, true, metadata.source);
        normalizeCharacterScale(targetWrapper, 0.0011);
      } else {
        exportResult = retargetModel(source, targetWrapper, false, metadata.source);
      }

      if (exportResult) {
        const clip = exportResult.clip.clone();
        remapClipBoneBindings(clip, clone);
        if (!clip.name) {
          clip.name = `Animation_${exportClips.length + 1}`;
        }
        exportClips.push(clip);
        exportResult.mixer.stopAllAction();
        exportResult.mixer.uncacheRoot(clone);
      }
    });

    if (exportClips.length === 0) {
      throw new Error("Failed to retarget animation for export.");
    }

    exportGroup.updateMatrixWorld(true);

    const arrayBuffer = await exporter.parseAsync(exportGroup, {
      binary: true,
      animations: exportClips,
      onlyVisible: true,
      truncateDrawRange: true,
    });

    if (!(arrayBuffer instanceof ArrayBuffer)) {
      throw new Error("Exporter returned invalid data.");
    }

    const fileHint = selectedCharacters[0] || "avatar";
    const baseName = fileHint.split("/").pop()?.replace(/\.[^/.]+$/, "") || "avatar";
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `${baseName}-${stamp}.glb`;

    const blob = new Blob([arrayBuffer], { type: "model/gltf-binary" });
    saveAs(blob, filename);
  }, [selectedCharacters]);

  const exportCurrentBVH = useCallback(async () => {
    const bvhUrl = bvhUrlRef.current;
    if (!bvhUrl) {
      throw new Error("No BVH animation available to export.");
    }

    const response = await fetch(bvhUrl, {
      headers: {
        'ngrok-skip-browser-warning': 'true',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to download BVH (status ${response.status}).`);
    }

    const blob = await response.blob();
    let filename = bvhUrl.split('/').pop() || 'animation.bvh';
    if (!/\.bvh$/i.test(filename)) {
      const metaName = modelMetadataRef.current[0]?.displayName || 'animation';
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      filename = `${metaName}-${stamp}.bvh`;
    }

    saveAs(blob, filename);
  }, []);

  useEffect(() => {
    if (onExportHandlersReady) {
      onExportHandlersReady({ exportSelectedToGLB, exportCurrentBVH });
    }
  }, [onExportHandlersReady, exportSelectedToGLB, exportCurrentBVH]);

  useEffect(() => {
    bvhUrlRef.current = bvhFile;
  }, [bvhFile]);

  useEffect(() => {
    console.log('[DEBUG] Canvas useEffect triggered', {
      selectedCharacters,
      bvhFile,
      trigger,
      showSkeleton
    });
    if (duration > 0) {
      setTrimRange([0, duration] as [number, number]);
      if (onDurationChange) {
        onDurationChange(duration);
      }
    }
  }, [duration, onDurationChange]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    if (!sceneRef.current) return;

    const clock = clockRef.current;
    const scene = new THREE.Scene();
    sceneRef_three.current = scene;
    
    setupSkyAndClouds(scene);
    setupGround(scene);

    const container = sceneRef.current;
    const { clientWidth, clientHeight } = container;

    const viewportWidth = clientWidth > 0 ? clientWidth : window.innerWidth;
    const viewportHeight = clientHeight > 0 ? clientHeight : window.innerHeight;

    const camera = new THREE.PerspectiveCamera(
      45,
      viewportWidth / viewportHeight,
      1,
      2000
    );
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    rendererRef.current = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(viewportWidth, viewportHeight, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    if (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.minDistance = 0;
    controls.maxDistance = 1200;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI / 2;
    controls.target.set(0, 1, 0);

    // Mouse event handlers for draggable avoidance spheres
    const handleMouseMove = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycasterRef.current.setFromCamera(mouseRef.current, camera);

      if (draggedSphereRef.current && controlsRef.current) {
        // Dragging mode: move the sphere
        controlsRef.current.enabled = false;
        raycasterRef.current.ray.intersectPlane(dragPlaneRef.current, intersectionPointRef.current);
        draggedSphereRef.current.position.x = intersectionPointRef.current.x;
        draggedSphereRef.current.position.z = intersectionPointRef.current.z;
        
        // Update drag icon and label positions to follow the sphere
        const index = draggedSphereRef.current.userData.avoidanceIndex;
        const dragIcon = scene.children.find(obj => obj.name === `drag-icon-${index}`);
        const label = scene.children.find(obj => obj.name === `avoidance-label-${index}`);
        
        if (dragIcon) {
          dragIcon.position.x = intersectionPointRef.current.x;
          dragIcon.position.z = intersectionPointRef.current.z;
        }
        if (label) {
          label.position.x = intersectionPointRef.current.x;
          label.position.z = intersectionPointRef.current.z;
        }
      } else if (modeRef.current === 'avoidance' && avoidanceSpheresRef.current.length > 0) {
        // Hover detection - include children recursively for Groups (cars)
        const intersects = raycasterRef.current.intersectObjects(
          avoidanceSpheresRef.current.filter(obj => obj.name?.startsWith('avoidance-point')),
          true // Check children recursively
        );
        if (intersects.length > 0) {
          // Find the root object (avoidance-point) from the intersected object
          let targetObject = intersects[0].object;
          while (targetObject.parent && !targetObject.name?.startsWith('avoidance-point')) {
            targetObject = targetObject.parent as THREE.Object3D;
          }
          const sphere = targetObject;
          const index = sphere.userData.avoidanceIndex;
          setHoveredSphere(index);
          renderer.domElement.style.cursor = 'grab';
          
          // Enhanced highlight effect with scale animation
          // Handle both regular meshes and Groups (cars)
          if (sphere instanceof THREE.Mesh && sphere.material instanceof THREE.MeshStandardMaterial) {
            sphere.material.emissiveIntensity = 1.2;
            sphere.material.opacity = 0.95;
          } else if (sphere instanceof THREE.Group) {
            // For groups (cars), update all child materials
            sphere.traverse((child) => {
              if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                child.material.emissiveIntensity = 1.2;
                child.material.opacity = 0.95;
              }
            });
          }
          // Slightly enlarge on hover for better feedback
          sphere.scale.setScalar(1.1);
          
          // Make drag icon more visible on hover
          const dragIcon = scene.children.find(obj => obj.name === `drag-icon-${index}`);
          if (dragIcon && dragIcon instanceof THREE.Sprite) {
            (dragIcon.material as THREE.SpriteMaterial).opacity = 1.0;
          }
        } else {
          setHoveredSphere(null);
          renderer.domElement.style.cursor = 'default';
          
          // Reset all spheres and icons
          avoidanceSpheresRef.current.forEach(obj => {
            if (obj.name?.startsWith('avoidance-point')) {
              if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
                obj.material.emissiveIntensity = 0.6;
                obj.material.opacity = 0.7;
              } else if (obj instanceof THREE.Group) {
                // For groups (cars), reset all child materials
                obj.traverse((child) => {
                  if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                    child.material.emissiveIntensity = 0.6;
                    child.material.opacity = 0.7;
                  }
                });
              }
              obj.scale.setScalar(1.0);
            }
          });
          
          // Reset drag icons
          scene.children.forEach(obj => {
            if (obj.name?.startsWith('drag-icon') && obj instanceof THREE.Sprite) {
              (obj.material as THREE.SpriteMaterial).opacity = 0.8;
            }
          });
        }
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      console.log('🖱️ Mouse down', {
        mode: modeRef.current,
        spheresCount: avoidanceSpheresRef.current.length,
        mousePos: mouseRef.current
      });
      
      if (modeRef.current !== 'avoidance' || avoidanceSpheresRef.current.length === 0) {
        console.log('🖱️ Skipping - not in avoidance mode or no spheres');
        return;
      }

      raycasterRef.current.setFromCamera(mouseRef.current, camera);
      const intersects = raycasterRef.current.intersectObjects(
        avoidanceSpheresRef.current.filter(obj => obj.name?.startsWith('avoidance-point')),
        true // Check children recursively for Groups
      );
      
      console.log('🖱️ Raycaster intersects:', intersects.length);
      
      if (intersects.length > 0 && controlsRef.current) {
        // Find the root object (avoidance-point) from the intersected object
        let targetObject = intersects[0].object;
        while (targetObject.parent && !targetObject.name?.startsWith('avoidance-point')) {
          targetObject = targetObject.parent as THREE.Object3D;
        }
        
        isDraggingRef.current = true; // Mark as dragging
        draggedSphereRef.current = targetObject as any;
        renderer.domElement.style.cursor = 'grabbing';
        
        if (draggedSphereRef.current) {
          // Set drag plane at the sphere's Y position
          const sphereY = draggedSphereRef.current.position.y;
          dragPlaneRef.current.constant = -sphereY;
          
          controlsRef.current.enabled = false;
          
          console.log('🎯 Started dragging sphere', draggedSphereRef.current.userData.avoidanceIndex);
        }
      }
    };

    const handleMouseUp = () => {
      if (draggedSphereRef.current && controlsRef.current) {
        isDraggingRef.current = false;
        justFinishedDraggingRef.current = true; // Prevent immediate recreation
        controlsRef.current.enabled = true;
        renderer.domElement.style.cursor = 'grab';
        
        // Update the avoidance points array with new positions
        const index = draggedSphereRef.current.userData.avoidanceIndex;
        const newPos = draggedSphereRef.current.position;
        const radius = draggedSphereRef.current.userData.radius || 1;
        
        // Use REF to get current points (not closure value which might be stale)
        const currentPoints = internalAvoidancePointsRef.current;
        const updatedPoints: [number, number, number, number][] = [...currentPoints];
        
        console.log(`🎯 Current points from ref:`, currentPoints);
        console.log(`🎯 Updating index ${index} to:`, [newPos.x, newPos.y, newPos.z, radius]);
        
        if (updatedPoints[index]) {
          updatedPoints[index] = [newPos.x, newPos.y, newPos.z, radius];
        }
        
        console.log(`🎯 All points after update:`, updatedPoints);
        console.log(`✅ Position will be sent to backend on Generate`);
        
        // Ensure drag icon and label are in final position
        const dragIcon = scene.children.find(obj => obj.name === `drag-icon-${index}`);
        const label = scene.children.find(obj => obj.name === `avoidance-label-${index}`);
        
        if (dragIcon) {
          dragIcon.position.x = newPos.x;
          dragIcon.position.z = newPos.z;
        }
        if (label) {
          label.position.x = newPos.x;
          label.position.z = newPos.z;
        }
        
        // Update state after a brief delay to allow animation to complete
        setTimeout(() => {
          setInternalAvoidancePoints(updatedPoints);
          // Notify CanvasOverlays of the drag completion so it can update shared state
          if (onDragCompleteCallbackRef.current) {
            onDragCompleteCallbackRef.current(updatedPoints);
            console.log('✅ Notified CanvasOverlays of drag completion');
          }
          // Clear the flag after state update completes
          setTimeout(() => {
            justFinishedDraggingRef.current = false;
          }, 100);
        }, 50);
        
        draggedSphereRef.current = null;
      }
    };

    renderer.domElement.addEventListener('mousemove', handleMouseMove);
    renderer.domElement.addEventListener('mousedown', handleMouseDown);
    renderer.domElement.addEventListener('mouseup', handleMouseUp);

    // Double-click handler to open radius editor
    const handleDoubleClick = (event: MouseEvent) => {
      if (modeRef.current !== 'avoidance' || avoidanceSpheresRef.current.length === 0) return;
      
      const rect = renderer.domElement.getBoundingClientRect();
      mouseRef.current.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      
      raycasterRef.current.setFromCamera(mouseRef.current, camera);
      const intersects = raycasterRef.current.intersectObjects(
        avoidanceSpheresRef.current.filter(obj => obj.name?.startsWith('avoidance-point')),
        true // Check children recursively for Groups
      );
      
      if (intersects.length > 0) {
        // Find the root object (avoidance-point) from the intersected object
        let targetObject = intersects[0].object;
        while (targetObject.parent && !targetObject.name?.startsWith('avoidance-point')) {
          targetObject = targetObject.parent as THREE.Object3D;
        }
        
        const index = targetObject.userData.avoidanceIndex;
        setSelectedSphere(index);
        console.log(`🎯 Opened radius editor for sphere ${index}`);
      }
    };
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);

    // Keyboard listener to toggle coordinate labels on avoidance spheres
    const handleKeyPress = (event: KeyboardEvent) => {
      if (event.key === 'g' || event.key === 'G') {
        // Toggle visibility of sphere coordinate labels
        const labels = scene.children.filter(obj => obj.name.startsWith('avoidance-label'));
        const newVisibility = labels.length > 0 ? !labels[0].visible : true;
        labels.forEach(label => {
          label.visible = newVisibility;
        });
        console.log(`🏷️ Sphere labels ${newVisibility ? 'SHOWN' : 'HIDDEN'}`);
      }
      
      // Escape key to close radius editor
      if (event.key === 'Escape') {
        setSelectedSphere(null);
      }
    };
    window.addEventListener('keydown', handleKeyPress);

    setupLighting(scene);

    let mixers: THREE.AnimationMixer[] = [];
    modelsRef.current = [];
    skeletonHelpersRef.current.forEach(helper => scene.remove(helper));
    skeletonHelpersRef.current = [];

    async function setupModels() {
      const loader = new GLTFLoader();
      const fbxLoader = new FBXLoader();
      const targetModels: any[] = [];
      
      mixers = [];
      mixersRef.current = [];
      animationClipsRef.current = [];
      modelMetadataRef.current = [];

      if (selectedCharacters.length === 0) {
        try {
          const targetModel: any = await new Promise((resolve, reject) => {
            loader.load('/mesh/mesh.glb', resolve, undefined, reject);
          });

          scene.add(targetModel.scene);
          targetModel.scene.userData = targetModel.scene.userData || {};
          targetModel.scene.userData.modelName = "default";
          modelsRef.current = [targetModel.scene];
          modelMetadataRef.current = [{ displayName: "default", isMixamo: false, source: '/mesh/mesh.glb' }];

          targetModel.scene.traverse((child: any) => {
            if (child.isSkinnedMesh) {
              child.skeleton.pose();
              child.updateMatrixWorld(true);
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });

          const { scaleFactor, groundOffset } = normalizeCharacterScale(targetModel);
          targetModel.scene.userData.characterScaleMultiplier = characterScale;
          targetModel.scene.scale.setScalar(scaleFactor * characterScale);
          targetModel.scene.position.y = groundOffset;

          const box = new THREE.Box3().setFromObject(targetModel.scene);
          const size = new THREE.Vector3();
          box.getSize(size);
          const center = new THREE.Vector3();
          box.getCenter(center);

          targetModel.scene.position.x -= size.x * 0.5;

          const modelHeight = size.y;
          const distance = modelHeight * 2.2;
          camera.position.set(center.x - modelHeight * 0.5, modelHeight * 1.1, center.z + distance);
          controls.target.set(center.x, modelHeight * 0.55, center.z);
          controls.update();

          targetModels.push(targetModel);

          if (showSkeleton) {
            targetModel.scene.traverse((child: any) => {
              if (child.isSkinnedMesh) {
                const helper = new THREE.SkeletonHelper(child);
                scene.add(helper);
                skeletonHelpersRef.current.push(helper);
              }
            });
          }
        } catch (error) {
          console.error("Failed to load default mesh.glb:", error);
        }
      } else {
        setLoadingCharacters(true);
        
        for (let i = 0; i < selectedCharacters.length; i++) {
          const reference = selectedCharacters[i];
          const asset = parseAssetReference(reference);
          const label = asset.filename || reference;
          const extension = asset.extension;
          const isMixamoSource = Boolean(extension === 'fbx' || reference.includes('/mixamo/'));
          const position = getCharacterPosition(i, selectedCharacters.length);

          try {
            console.log(`Loading character ${i + 1}/${selectedCharacters.length}: ${label}`);
            let targetModel: any;

            if (isMixamoSource) {
              const fbx: any = await new Promise((resolve, reject) => {
                fbxLoader.load(asset.url, resolve, undefined, reject);
              });
              targetModel = { scene: fbx };
            } else if (extension === 'glb' || asset.url.startsWith('blob:')) {
              targetModel = await new Promise((resolve, reject) => {
                loader.load(asset.url, resolve, undefined, reject);
              });
            } else {
              await create_glb(reference);
              await new Promise(resolve => setTimeout(resolve, 500));
              targetModel = await new Promise((resolve, reject) => {
                loader.load(`/mesh/mesh.glb?t=${Date.now()}&char=${i}`, resolve, undefined, reject);
              });
            }

            scene.add(targetModel.scene);
            targetModel.scene.userData = targetModel.scene.userData || {};
            targetModel.scene.userData.modelName = label;
            modelsRef.current.push(targetModel.scene);
            modelMetadataRef.current.push({
              displayName: label,
              isMixamo: isMixamoSource,
              source: reference,
            });

            targetModel.scene.traverse((child: any) => {
              if (child.isSkinnedMesh) {
                child.skeleton.pose();
                child.updateMatrixWorld(true);
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });

            const { scaleFactor, groundOffset } = normalizeCharacterScale(targetModel, 2.0);
            targetModel.scene.userData.characterScaleMultiplier = characterScale;
            targetModel.scene.scale.setScalar(scaleFactor * characterScale);
            targetModel.scene.position.y = groundOffset;
            console.log(`Character ${i + 1} (${label}) scaled by: ${scaleFactor.toFixed(3)}`);

            targetModel.scene.position.x += position[0];
            targetModel.scene.position.z += position[2];

            targetModels.push(targetModel);

            if (showSkeleton) {
              targetModel.scene.traverse((child: any) => {
                if (child.isSkinnedMesh) {
                  const helper = new THREE.SkeletonHelper(child);
                  scene.add(helper);
                  skeletonHelpersRef.current.push(helper);
                }
              });
            }
          } catch (error) {
            console.error(`Failed to load character ${label}:`, error);
          }
        }

        updateCameraForMultipleCharacters(camera, controls, selectedCharacters.length);
        setLoadingCharacters(false);
      }

      if (bvhFile && targetModels.length > 0) {
        try {
          const sourceModel: any = await new Promise((resolve, reject) => {
            fetch(bvhFile, {
              headers: {
                'ngrok-skip-browser-warning': 'true'
              }
            })
              .then(res => res.arrayBuffer())
              .then(buffer => {
                const loader = new BVHLoader();
                const result = loader.parse(new TextDecoder().decode(buffer));
                resolve(result);
              });
          });
          // const loader = new BVHLoader();
          // const sourceModel = await new Promise((resolve, reject) => {
          //   loader.load('dance6.bvh', resolve, undefined, reject);
          // });
          const source = getSource(sourceModel);
          lastSourceRef.current = source;
          
          // Remove existing avoidance spheres
          avoidanceSpheresRef.current.forEach(sphere => {
            scene.remove(sphere);
            sphere.geometry.dispose();
            (sphere.material as THREE.Material).dispose();
          });
          avoidanceSpheresRef.current = [];

          // Add MaskControl avoidance point markers if this is a MaskControl BVH
          // Use the actual avoidance points from state (internalAvoidancePoints) if available
          const isMaskControlFile = bvhFile.includes('avoidance_output.bvh');
          if (isMaskControlFile && internalAvoidancePoints.length > 0) {
            console.log('🎯 Adding MaskControl avoidance point markers from state:', internalAvoidancePoints);
            internalAvoidancePoints.forEach((point, index) => {
              const radius = point[3] || 1; // Use actual radius from the point
              const geometry = new THREE.SphereGeometry(radius, 32, 32);
              const material = new THREE.MeshStandardMaterial({ 
                color: 0xff0000, // Red color
                emissive: 0xff0000,
                emissiveIntensity: 0.6,
                transparent: true,
                opacity: 0.5, // More transparent for result visualization
              });
              const sphere = new THREE.Mesh(geometry, material);
              sphere.position.set(point[0], point[1], point[2]);
              sphere.castShadow = true;
              sphere.receiveShadow = true;
              sphere.name = `avoidance-point-result-${index}`;
              sphere.userData.needsScaling = true; // Mark for scaling after retargeting
              scene.add(sphere);
              avoidanceSpheresRef.current.push(sphere);
            });
          }
          
          animationClipsRef.current = [];

          const retargetResults = targetModels.map((targetModel, index) => {
            const metadata = modelMetadataRef.current[index] || {
              displayName: selectedCharacters[index] || '',
              isMixamo: false,
              source: selectedCharacters[index] || '',
            };
            const { displayName, isMixamo, source: characterKey } = metadata;
            console.log(`Applying motion to character ${index + 1}: ${displayName}`);
            const retargetName = isMixamo ? characterKey : displayName;
            const result = retargetModel(source, targetModel, isMixamo, retargetName);
            return result;
          }).filter((result): result is RetargetResult => result !== null);

          // Scale avoidance spheres to match avatar scale after retargeting
          if (isMaskControlFile && targetModels.length > 0 && internalAvoidancePoints.length > 0) {
            const firstTarget = targetModels[0];
            if (firstTarget?.scene) {
              // Get the scale applied to the avatar
              const avatarScale = firstTarget.scene.scale.x; // All dimensions scaled uniformly (~0.067)
              
              // Avatar is scaled down to fit BVH space, but spheres are already in BVH space
              // Apply a multiplier to make spheres visually proportional to the scaled avatar
              const sphereScaleMultiplier = 7; // Adjust this value: higher = bigger spheres
              const sphereScale = avatarScale * sphereScaleMultiplier;
              
              console.log(`🎯 Avatar scale: ${avatarScale.toFixed(3)}, Sphere scale: ${sphereScale.toFixed(3)} (×${sphereScaleMultiplier})`);
              
              // Apply calculated scale to avoidance sphere SIZE only (not position - positions are in world space)
              avoidanceSpheresRef.current.forEach(obj => {
                if (obj.userData.needsScaling) {
                  obj.scale.setScalar(sphereScale);
                  // Don't scale position - it's already in correct world coordinates
                  delete obj.userData.needsScaling;
                }
              });
            }
          }

          mixers = retargetResults.map(result => result.mixer);
          animationClipsRef.current = retargetResults.map(result => result.clip);

          mixersRef.current = mixers;
          if (retargetResults.length > 0) {
            setDuration(retargetResults[0].clip.duration);
          } else {
            setDuration(0);
          }

          const audioPath = localStorage.getItem("audio");
          const audioEnabled = localStorage.getItem("audio_enabled") === "true";

          if (audioEnabled && audioPath) {
            audioRef.current = new Audio(audioPath);
            audioRef.current.load();
          }

          if (modelsRef.current.length > 0) {
            requestAnimationFrame(() => {
              zoomOutCamera(camera, controls, 1.3);
            });
          }
        } catch (error) {
          console.error("Failed to load BVH file:", error);
        }
      }

      if (mixersRef.current.length > 0) {
        mixersRef.current.forEach(mixer => {
          mixer.setTime(trimRangeRef.current[0]);
          mixer.update(0);
        });
      }
    }

    setupModels().then(() => {
      if (mixersRef.current.length > 0) {
        mixersRef.current.forEach(mixer => {
          mixer.setTime(trimRangeRef.current[0]);
          mixer.update(0);
        });
      }
    });

    renderer.setAnimationLoop(() => {
      const delta = clock.getDelta();

      if (mixersRef.current.length && isPlayingRef.current) {
        const currentTime = mixersRef.current[0].time;

        if (currentTime >= trimRangeRef.current[1]) {
          mixersRef.current.forEach(m => m.setTime(trimRangeRef.current[1]));
          if (audioRef.current) audioRef.current.pause();
        } else {
          mixersRef.current.forEach(m => m.update(delta));
          setProgress(currentTime);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    });

    const onWindowResize = () => {
      if (!sceneRef.current) return;
      const { clientWidth: width, clientHeight: height } = sceneRef.current;
      if (height === 0 || width === 0) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    window.addEventListener("resize", onWindowResize);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && sceneRef.current) {
      resizeObserver = new ResizeObserver(() => {
        onWindowResize();
      });
      resizeObserver.observe(sceneRef.current);
    }
    return () => {
      window.removeEventListener("resize", onWindowResize);
      if (resizeObserver && sceneRef.current) {
        resizeObserver.unobserve(sceneRef.current);
      }
      
      // Remove mouse event listeners
      renderer.domElement.removeEventListener('mousemove', handleMouseMove);
      renderer.domElement.removeEventListener('mousedown', handleMouseDown);
      renderer.domElement.removeEventListener('mouseup', handleMouseUp);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
      
      // Remove keyboard event listener
      window.removeEventListener('keydown', handleKeyPress);
      
      renderer.setAnimationLoop(null);
      renderer.dispose();
      mixers.forEach(mixer => mixer.stopAllAction());
      
      // Clean up avoidance spheres
      avoidanceSpheresRef.current.forEach(sphere => {
        scene.remove(sphere);
        sphere.geometry.dispose();
        (sphere.material as THREE.Material).dispose();
      });
      avoidanceSpheresRef.current = [];
    };
  }, [selectedCharacters, bvhFile, trigger, showSkeleton, characterScale]);

  useEffect(() => {
    modelsRef.current.forEach(model => {
      if (model) {
        const baseScale = (model as any)?.userData?.normalizedScale ?? 1;
        (model as any).userData = (model as any).userData || {};
        (model as any).userData.characterScaleMultiplier = characterScale;
        model.scale.setScalar(baseScale * characterScale);
        model.rotation.y = (characterRotation * Math.PI) / 180;
        model.traverse((child: any) => {
          if (child.isSkinnedMesh && child.material) {
            child.material.wireframe = wireframe;
            child.material.needsUpdate = true;
          }
        });
      }
    });
  }, [characterScale, characterRotation, wireframe]);

  useEffect(() => {
    const scene = sceneRef_three.current;
    if (!scene) return;

    skeletonHelpersRef.current.forEach(helper => {
      if (helper.parent) {
        helper.parent.remove(helper);
      }
    });
    skeletonHelpersRef.current = [];

    if (showSkeleton) {
      modelsRef.current.forEach(model => {
        if (model) {
          model.traverse((child: any) => {
            if (child.isSkinnedMesh) {
              const helper = new THREE.SkeletonHelper(child);
              scene.add(helper);
              skeletonHelpersRef.current.push(helper);
            }
          });
        }
      });
    }
  }, [showSkeleton]);

  const handlePlayPause = useCallback(() => {
    const mixers = mixersRef.current;

    console.log("Play button clicked, mixers:", mixers.length);

    if (mixers.length > 0) {
      if (isPlaying) {
        console.log("Pausing mixers");
        mixers.forEach((mixer, index) => {
          mixer.timeScale = 0;
          console.log(`Mixer ${index} paused, current time:`, mixer.time);
        });
      } else {
        console.log("Starting mixers from time:", mixers[0]?.time || 0);
        
        mixers.forEach((mixer, index) => {
          if (mixer.time < trimRange[0] || mixer.time >= trimRange[1]) {
            mixer.setTime(trimRange[0]);
            console.log(`Mixer ${index} reset to:`, trimRange[0]);
          }
          
          mixer.timeScale = 1;
          console.log(`Mixer ${index} started, timeScale:`, mixer.timeScale, "time:", mixer.time);
        });
        
        if (mixers[0]) {
          setProgress(mixers[0].time);
        }
      }
    } else {
      console.error("No mixers available!");
    }

    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
      } else {
        if (audioRef.current.currentTime < trimRange[0] || audioRef.current.currentTime >= trimRange[1]) {
          audioRef.current.currentTime = trimRange[0];
        }
        audioRef.current.play().catch(e => console.log("Audio play failed:", e));
      }
    }
    
    const nextState = !isPlaying;
    setIsPlaying(nextState);
    isPlayingRef.current = nextState;
    onPlayStateChange?.(nextState);
    console.log("Play state changed to:", nextState);
  }, [trimRange, onPlayStateChange, isPlaying]);

  const handleSeek = useCallback((newTime: number) => {
    const clampedTime = Math.max(trimRange[0], Math.min(newTime, trimRange[1]));
    const mixers = mixersRef.current;
    mixers.forEach(mixer => {
      mixer.setTime(clampedTime);
      mixer.update(0);
    });
    if (audioRef.current) audioRef.current.currentTime = clampedTime;
    setProgress(clampedTime);
    if (!isPlayingRef.current && rendererRef.current && sceneRef_three.current && cameraRef.current) {
      rendererRef.current.render(sceneRef_three.current, cameraRef.current);
    }
  }, [trimRange]);

  useEffect(() => {
    if (onProgressChange) {
      onProgressChange(progress);
    }
  }, [progress, onProgressChange]);

  useEffect(() => {
    if (onPlaybackHandlersReady) {
      const handlers = {
        play: () => {
          if (!isPlayingRef.current) {
            handlePlayPause();
          }
        },
        pause: () => {
          if (isPlayingRef.current) {
            handlePlayPause();
          }
        },
        seek: (time: number) => {
          handleSeek(time);
        },
        toggle: () => {
          handlePlayPause();
        },
      };
      onPlaybackHandlersReady(handlers);
    }
  }, [onPlaybackHandlersReady, handlePlayPause, handleSeek]);

  // Effect to create/update interactive avoidance spheres
  useEffect(() => {
    const scene = sceneRef_three.current;
    if (!scene) return;

    // Skip recreation if we just finished dragging to prevent flickering
    if (justFinishedDraggingRef.current) {
      console.log('🎯 Skipping sphere recreation - just finished dragging');
      return;
    }

    // Clear existing avoidance spheres
    avoidanceSpheresRef.current.forEach((obj: any) => {
      scene.remove(obj);
      
      // Handle both Meshes and Groups (cars)
      if (obj instanceof THREE.Mesh) {
        // Single mesh - dispose geometry and material
        if (obj.geometry) obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((mat: THREE.Material) => mat.dispose());
        } else if (obj.material) {
          obj.material.dispose();
        }
      } else if (obj instanceof THREE.Group) {
        // Group (car) - traverse and dispose all children
        obj.traverse((child: THREE.Object3D) => {
          if (child instanceof THREE.Mesh) {
            if (child.geometry) child.geometry.dispose();
            if (Array.isArray(child.material)) {
              child.material.forEach((mat: THREE.Material) => mat.dispose());
            } else if (child.material) {
              child.material.dispose();
            }
          }
        });
      } else if (obj instanceof THREE.Sprite) {
        // Sprite (icon/label) - dispose material and texture
        const spriteMat = obj.material as THREE.SpriteMaterial;
        if (spriteMat.map) spriteMat.map.dispose();
        spriteMat.dispose();
      }
    });
    avoidanceSpheresRef.current = [];

    // Only show spheres in MaskControl avoidance mode
    if (internalMaskControlMode === 'avoidance' && internalAvoidancePoints.length > 0) {
      console.log('🎯 Creating interactive avoidance spheres', {
        mode: internalMaskControlMode,
        points: internalAvoidancePoints,
        sceneExists: !!scene
      });
      
      internalAvoidancePoints.forEach((point, index) => {
        const radius = point[3] || 1; // Use radius from point[3], default to 1
        const shapeType = pointShapes[index] || 'sphere';
        
        // Different colors for different shapes for better distinction
        const shapeColors: Record<ShapeType, number> = {
          sphere: 0xff0000,  // Red
          cube: 0xff6600,    // Orange
          cone: 0xff3399,    // Pink (fire hydrant)
          cylinder: 0x0099ff // Blue (vehicle)
        };
        
        let shapeObject: THREE.Object3D;
        
        // Create car model for cylinder type, regular geometry for others
        if (shapeType === 'cylinder') {
          shapeObject = createCarModel(radius, shapeColors[shapeType]);
        } else {
          const geometry = createShapeGeometry(shapeType, radius);
          const material = new THREE.MeshStandardMaterial({ 
            color: shapeColors[shapeType],
            emissive: shapeColors[shapeType],
            emissiveIntensity: 0.6,
            transparent: true,
            opacity: 0.7,
          });
          shapeObject = new THREE.Mesh(geometry, material);
          (shapeObject as THREE.Mesh).castShadow = true;
          (shapeObject as THREE.Mesh).receiveShadow = true;
        }
        
        shapeObject.position.set(point[0], point[1], point[2]);
        shapeObject.name = `avoidance-point-${index}`;
        shapeObject.userData.avoidanceIndex = index;
        shapeObject.userData.interactive = true; // Mark as interactive
        shapeObject.userData.radius = radius; // Store radius in userData
        shapeObject.userData.shapeType = shapeType; // Store shape type
        scene.add(shapeObject);
        avoidanceSpheresRef.current.push(shapeObject as any);
        
        // Add a drag icon above the sphere (always visible for better UX)
        const dragIconCanvas = document.createElement('canvas');
        dragIconCanvas.width = 128;
        dragIconCanvas.height = 128;
        const iconCtx = dragIconCanvas.getContext('2d')!;
        
        // Draw a hand/move cursor icon
        iconCtx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        iconCtx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
        iconCtx.lineWidth = 3;
        
        // Draw move arrows (4 directions)
        iconCtx.beginPath();
        // Center circle
        iconCtx.arc(64, 64, 8, 0, Math.PI * 2);
        iconCtx.fill();
        iconCtx.stroke();
        
        // Up arrow
        iconCtx.beginPath();
        iconCtx.moveTo(64, 30);
        iconCtx.lineTo(54, 45);
        iconCtx.moveTo(64, 30);
        iconCtx.lineTo(74, 45);
        iconCtx.moveTo(64, 30);
        iconCtx.lineTo(64, 56);
        iconCtx.stroke();
        
        // Down arrow
        iconCtx.beginPath();
        iconCtx.moveTo(64, 98);
        iconCtx.lineTo(54, 83);
        iconCtx.moveTo(64, 98);
        iconCtx.lineTo(74, 83);
        iconCtx.moveTo(64, 98);
        iconCtx.lineTo(64, 72);
        iconCtx.stroke();
        
        // Left arrow
        iconCtx.beginPath();
        iconCtx.moveTo(30, 64);
        iconCtx.lineTo(45, 54);
        iconCtx.moveTo(30, 64);
        iconCtx.lineTo(45, 74);
        iconCtx.moveTo(30, 64);
        iconCtx.lineTo(56, 64);
        iconCtx.stroke();
        
        // Right arrow
        iconCtx.beginPath();
        iconCtx.moveTo(98, 64);
        iconCtx.lineTo(83, 54);
        iconCtx.moveTo(98, 64);
        iconCtx.lineTo(83, 74);
        iconCtx.moveTo(98, 64);
        iconCtx.lineTo(72, 64);
        iconCtx.stroke();
        
        const dragIconTexture = new THREE.CanvasTexture(dragIconCanvas);
        const dragIconMaterial = new THREE.SpriteMaterial({ 
          map: dragIconTexture,
          transparent: true,
          opacity: 0.8
        });
        const dragIcon = new THREE.Sprite(dragIconMaterial);
        
        // Calculate icon height based on shape type
        let iconHeight = radius + 0.8;
        if (shapeType === 'cone') {
          iconHeight = radius * 2 + 0.5; // Cone is taller
        } else if (shapeType === 'cylinder') {
          iconHeight = radius * 1.5 + 0.5; // Car height
        } else if (shapeType === 'cube') {
          iconHeight = radius + 0.5;
        }
        
        dragIcon.position.set(point[0], point[1] + iconHeight, point[2]);
        dragIcon.scale.set(0.5, 0.5, 1);
        dragIcon.name = `drag-icon-${index}`;
        dragIcon.userData.parentIndex = index; // Link to parent shape
        scene.add(dragIcon);
        avoidanceSpheresRef.current.push(dragIcon as any);
        
        // Add coordinate label above sphere (hidden by default, toggle with 'G' key)
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, 512, 128);
        ctx.font = '32px monospace';
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.fillText(`Point ${index}: X=${point[0].toFixed(2)}`, 256, 40);
        ctx.fillText(`Y=${point[1].toFixed(2)} Z=${point[2].toFixed(2)}`, 256, 80);
        
        const texture = new THREE.CanvasTexture(canvas);
        const labelMaterial = new THREE.SpriteMaterial({ map: texture });
        const label = new THREE.Sprite(labelMaterial);
        
        // Calculate label height based on shape type (slightly above drag icon)
        let labelHeight = iconHeight + 0.6;
        
        label.position.set(point[0], point[1] + labelHeight, point[2]);
        label.scale.set(2, 0.5, 1);
        label.name = `avoidance-label-${index}`;
        label.visible = false; // Hidden by default
        label.userData.parentIndex = index; // Link to parent shape
        scene.add(label);
        avoidanceSpheresRef.current.push(label as any);
        
        console.log(`  ✓ Created sphere ${index} at position [X=${point[0]}, Y=${point[1]}, Z=${point[2]}] with radius ${radius}`);
        console.log(`     📊 Backend will receive: [${point[0]}, ${point[1]}, ${point[2]}, ${radius}]`);
      });
      
      console.log(`🎯 Total spheres created: ${avoidanceSpheresRef.current.length}`);
    } else {
      console.log('🎯 Not creating spheres:', {
        mode: internalMaskControlMode,
        pointsLength: internalAvoidancePoints.length
      });
    }
  }, [internalMaskControlMode, internalAvoidancePoints, pointShapes, createShapeGeometry, createCarModel]);

  return (
    <div style={{ position: "relative", height: "100%" }} className="bg-slate-50">
      <div ref={sceneRef} className="h-full" />
      
      {/* Enhanced hover tooltip with drag icon - positioned near sphere */}
      {hoveredSphere !== null && (
        <div 
          className="absolute pointer-events-none z-50 bg-gradient-to-br from-blue-600 to-blue-700 text-white px-3 py-2 rounded-lg text-xs shadow-2xl border-2 border-blue-400/50 backdrop-blur-sm"
          style={{
            left: `${mouseRef.current.x * window.innerWidth / 2 + window.innerWidth / 2 + 10}px`,
            top: `${-mouseRef.current.y * window.innerHeight / 2 + window.innerHeight / 2 + 10}px`,
            transform: 'translate(-50%, 0)',
          }}
        >
          <div className="flex items-center gap-2">
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              className="h-4 w-4" 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5"
            >
              <path d="M5 9l-3 3 3 3M9 5l3-3 3 3M15 19l-3 3-3-3M19 9l3 3-3 3M12 12h.01" />
            </svg>
            <div>
              <div className="font-bold">Point {hoveredSphere + 1}</div>
              <div className="text-[10px] text-blue-100">Drag to move • Double-click to edit</div>
            </div>
          </div>
        </div>
      )}
      
      {/* Radius control panel - appears on double-click */}
      {selectedSphere !== null && internalAvoidancePoints[selectedSphere] && (
        <div 
          className="absolute z-50 bg-white rounded-xl shadow-2xl border-2 border-blue-500 p-4 w-64"
          style={{
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Avoidance Point {selectedSphere + 1}
            </h3>
            <button
              onClick={() => setSelectedSphere(null)}
              className="text-gray-400 hover:text-gray-600 transition"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          <div className="space-y-3">
            {/* Position info */}
            <div className="bg-gray-50 rounded-lg p-2 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-600">X:</span>
                <span className="font-mono font-semibold">{internalAvoidancePoints[selectedSphere][0].toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Y:</span>
                <span className="font-mono font-semibold">{internalAvoidancePoints[selectedSphere][1].toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Z:</span>
                <span className="font-mono font-semibold">{internalAvoidancePoints[selectedSphere][2].toFixed(2)}</span>
              </div>
            </div>
            
            {/* Radius slider */}
            <div>
              <label className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-gray-700">Avoidance Radius</span>
                <span className="text-sm font-mono bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                  {internalAvoidancePoints[selectedSphere][3].toFixed(1)}m
                </span>
              </label>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.1"
                value={internalAvoidancePoints[selectedSphere][3]}
                onChange={(e) => updateSphereRadius(selectedSphere, parseFloat(e.target.value))}
                className="w-full h-2 bg-blue-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-[10px] text-gray-500 mt-1">
                <span>0.5m</span>
                <span>5.0m</span>
              </div>
            </div>
            
            {/* Quick presets */}
            <div>
              <label className="text-xs font-semibold text-gray-700 mb-2 block">Quick Presets</label>
              <div className="grid grid-cols-4 gap-2">
                <button
                  onClick={() => updateSphereRadius(selectedSphere, 0.5)}
                  className="px-2 py-1 text-xs bg-gray-100 hover:bg-blue-100 hover:text-blue-700 rounded transition font-medium"
                >
                  Small
                </button>
                <button
                  onClick={() => updateSphereRadius(selectedSphere, 1)}
                  className="px-2 py-1 text-xs bg-gray-100 hover:bg-blue-100 hover:text-blue-700 rounded transition font-medium"
                >
                  Med
                </button>
                <button
                  onClick={() => updateSphereRadius(selectedSphere, 2)}
                  className="px-2 py-1 text-xs bg-gray-100 hover:bg-blue-100 hover:text-blue-700 rounded transition font-medium"
                >
                  Large
                </button>
                <button
                  onClick={() => updateSphereRadius(selectedSphere, 3)}
                  className="px-2 py-1 text-xs bg-gray-100 hover:bg-blue-100 hover:text-blue-700 rounded transition font-medium"
                >
                  XL
                </button>
              </div>
            </div>
            
            {/* Shape selector */}
            <div className="border-t pt-3">
              <label className="text-xs font-semibold text-gray-700 mb-2 flex items-center gap-2">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" />
                </svg>
                Object Shape
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => updateShapeType(selectedSphere, 'sphere')}
                  className={`px-3 py-2 text-xs rounded-lg transition font-medium flex items-center gap-2 ${
                    pointShapes[selectedSphere] === 'sphere' 
                      ? 'bg-red-500 text-white shadow-md' 
                      : 'bg-gray-100 hover:bg-red-100 text-gray-700'
                  }`}
                >
                  <span className="text-base">🔴</span>
                  <span>Ball</span>
                </button>
                <button
                  onClick={() => updateShapeType(selectedSphere, 'cube')}
                  className={`px-3 py-2 text-xs rounded-lg transition font-medium flex items-center gap-2 ${
                    pointShapes[selectedSphere] === 'cube' 
                      ? 'bg-orange-500 text-white shadow-md' 
                      : 'bg-gray-100 hover:bg-orange-100 text-gray-700'
                  }`}
                >
                  <span className="text-base">📦</span>
                  <span>Box/Crate</span>
                </button>
                <button
                  onClick={() => updateShapeType(selectedSphere, 'cone')}
                  className={`px-3 py-2 text-xs rounded-lg transition font-medium flex items-center gap-2 col-span-2 ${
                    pointShapes[selectedSphere] === 'cone' 
                      ? 'bg-pink-500 text-white shadow-md' 
                      : 'bg-gray-100 hover:bg-pink-100 text-gray-700'
                  }`}
                >
                  <span className="text-base">🚧</span>
                  <span>Cone/Hydrant</span>
                </button>
              </div>
              <div className="mt-2 bg-amber-50 border border-amber-200 rounded p-2">
                <p className="text-[10px] text-amber-800 flex items-center gap-1">
                  <span>💡</span>
                  <span>Backend treats all shapes as spheres with the same radius</span>
                </p>
              </div>
            </div>
          </div>
          
          <button
            onClick={() => setSelectedSphere(null)}
            className="mt-4 w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 rounded-lg transition"
          >
            Done
          </button>
        </div>
      )}
      
      <CanvasOverlays
        loadingCharacters={loadingCharacters}
        selectedCharacters={selectedCharacters}
        onFileReceived={onFileReceived}
        onSend={onSend}
        onAvatarUpdate={onAvatarUpdate}
        progress={progress}
        duration={duration}
        isPlaying={isPlaying}
        onTogglePlay={handlePlayPause}
        onSeek={handleSeek}
        onMaskControlModeChange={setInternalMaskControlMode}
        onAvoidancePointsChange={setInternalAvoidancePoints}
        onRegisterDragCallback={registerDragCallback}
      />
    </div>
  );
};

const Canvas = React.memo(CanvasComponent);

export default Canvas;
