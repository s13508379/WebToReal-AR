let gltfLoader;
let gltfModels = [];

// Function to center model geometry like AR.js model.geometry.center()
function centerModelGeometry(model) {
    // Calculate the bounding box of the entire model
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    
    console.log('Model center before centering:', center);
    
    // Instead of modifying individual geometries, we'll adjust the model's position
    // to effectively center it, similar to how AR.js centers models
    model.position.sub(center);
    
    // Verify the centering worked
    const newBox = new THREE.Box3().setFromObject(model);
    const newCenter = newBox.getCenter(new THREE.Vector3());
    console.log('Model center after centering:', newCenter);
    
    return model;
}

function initGltfLoader() {
    if (typeof THREE.GLTFLoader !== 'undefined') {
        try {
            gltfLoader = new THREE.GLTFLoader();
            console.log('GLTF Loader initialized successfully');
            return true;
        } catch (error) {
            console.error('Error creating GLTFLoader instance:', error);
            return false;
        }
    } else {
        console.error('GLTFLoader not available');
        return false;
    }
}

// Add GLTF/GLB model function
function addGltfModel() {
    const fileInput = document.getElementById('gltfFile');
    const files = fileInput.files;

    if (files.length === 0) {
        alert('Please select GLB or GLTF files first');
        return;
    }

    if (!gltfLoader) {
        console.log('GLTFLoader not initialized, attempting to initialize...');
        if (!initGltfLoader()) {
            alert('GLTF Loader not available. Please refresh the page and try again.\n\nNote: GLTFLoader requires an internet connection to download from CDN.');
            return;
        }
    }

    Array.from(files).forEach(file => {
        console.log(`Loading GLTF file: ${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`);
        loadGltfFromFile(file);
    });

    fileInput.value = '';
}

// Load GLTF/GLB from file
function loadGltfFromFile(file) {
    const reader = new FileReader();

    reader.onload = function (event) {
        const arrayBuffer = event.target.result;

        try {
            gltfLoader.parse(arrayBuffer, '', function (gltf) {
                console.log('GLTF/GLB loaded successfully:', gltf);

                const model = gltf.scene;

                // Center the geometry like AR.js model.geometry.center()
                centerModelGeometry(model);

                model.position.set(0, 0, 0);
                model.scale.set(1, 1, 1);

                const box = new THREE.Box3().setFromObject(model);
                const size = box.getSize(new THREE.Vector3());
                const maxDimension = Math.max(size.x, size.y, size.z);

                const scaleFactor = 1 / maxDimension;
                model.scale.setScalar(scaleFactor);

                const modelGroup = new THREE.Group();
                modelGroup.add(model);
                modelGroup.position.set(0, 0.1, 0);
                // Remove the -90 degree rotation to match AR.js coordinate system
                // modelGroup.rotation.set(-90 * Math.PI / 180, 0, 0);  

                scene.add(modelGroup);


                const layer = {
                    id: layerCounter++,
                    name: file.name,
                    mesh: modelGroup, 
                    type: 'gltf',
                    gltf: gltf, 
                    model: model, 
                    originalFile: file, 
                    Position: { x: 0, y: 0.1, z: 0 }, 
                    Rotation: { x: 0, y: 0, z: 0 }, // Remove default -90 rotation
                    Scale: { x: 1, y: 1, z: 1 }, 
                    Opacity: 1,
                    originalPosition: { x: 0, y: 0.1, z: 0 },
                    originalRotation: { x: 0, y: 0, z: 0 }, // Remove default -90 rotation
                    originalScale: { x: 1, y: 1, z: 1 },
                    originalOpacity: 1,
                    internalScale: scaleFactor,
                    enableCustomAnimation: false,
                    duration: 1,
                    animationDuration: 2,
                    loopDuration: 12,
                    loopAnimation: false,
                    customAnimation: {
                        start: { x: 0, y: 0, z: 0, scale: 1, opacity: 1, rotationX: 0, rotationY: 0, rotationZ: 0 },
                        end: { x: 0, y: 0, z: 0, scale: 1, opacity: 1, rotationX: 0, rotationY: 0, rotationZ: 0 }
                    },
                    specialEffectSettings: {
                        swingRange: 90,
                        swingFreq: 8,
                        swingTargetX: 5,
                        zigzagAmp: 2,
                        zigzagFreq: 6,
                        zigzagTargetX: 5,
                        zigzagTargetY: 3,
                        pendulumRange: 60,
                        pendulumSpeed: 2,
                        waveAmp: 1.5,
                        waveFreq: 4,
                        waveTargetX: 4,
                        waveTargetY: 2,
                        bounceHeight: 2,
                        bounceFreq: 4,
                        spiralRadius: 3,
                        spiralRotations: 6,
                        slideDistance: 10,
                        rotateCycles: 1
                    }
                };

                generateGLBThumbnail(model, layer);

                if (typeof imageLayers !== 'undefined' && Array.isArray(imageLayers)) {

                    imageLayers.push(layer);
                    console.log('Adding layer to imageLayers array:', imageLayers);
                } else {
                    console.error('imageLayers array is not available');
                    return;
                }

                gltfModels.push(layer);
                updateLayersList();

                if (gltf.animations && gltf.animations.length > 0) {
                    const mixer = new THREE.AnimationMixer(model);
                    layer.mixer = mixer;

                    gltf.animations.forEach((clip, index) => {
                        const action = mixer.clipAction(clip);
                        action.setLoop(THREE.LoopRepeat);
                        action.clampWhenFinished = true;
                        action.enabled = false;
                        layer[`animation_${index}`] = action;
                        console.log(`Animation clip ${index} available:`, clip.name);
                    });

                } else {
                    console.log(`No animations found in GLTF model "${file.name}"`);
                }

                selectLayer(layer);

                updateModelAnimationControls(layer);
                if (typeof window.onLayerAdded === 'function') {
                    window.onLayerAdded();
                }

            }, function (error) {
                alert('Error loading GLTF/GLB file: ' + error.message);
            });

        } catch (error) {
            alert('Error reading GLTF/GLB file: ' + error.message);
        }
    };

    reader.onerror = function () {
        alert('Error reading file');
    };

    reader.readAsArrayBuffer(file);
}

// Update GLTF model animations in the render loop
function updateGltfAnimations(deltaTime) {
    gltfModels.forEach(layer => {
        if (layer.mixer) {
            const actions = layer.mixer._actions;
            const hasRunningActions = actions && actions.some(action => 
                action.enabled && action.isRunning() && !action.paused && action.weight > 0
            );
            if (hasRunningActions) {
                layer.mixer.update(deltaTime);
            }
        }
    });
}

// Play GLTF animations for a specific model
function playGltfAnimation(layerId, animationIndex = 0) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        
        console.log(`Before play - Animation ${animationIndex} state:`, {
            enabled: action.enabled,
            paused: action.paused,
            weight: action.weight,
            time: action.time,
            isRunning: action.isRunning()
        });
        
        action.enabled = true;
        action.paused = false;
        action.weight = 1;
        action.time = 0; 
        action.setEffectiveWeight(1); 
        action.setEffectiveTimeScale(1);
        action.reset().play();
        
        console.log(`After play - Animation ${animationIndex} state:`, {
            enabled: action.enabled,
            paused: action.paused,
            weight: action.weight,
            time: action.time,
            isRunning: action.isRunning()
        });
        
    } else {
        console.error(`Cannot play animation ${animationIndex} - layer or action not found`);
    }
}

// Stop GLTF animations for a specific model
function stopGltfAnimation(layerId, animationIndex = 0) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        action.stop();
        action.enabled = false;
        action.reset();
        console.log(`Stopped animation ${animationIndex} for model ${layer.name}`);
    }
}

// Pause GLTF animations for a specific model
function pauseGltfAnimation(layerId, animationIndex = 0) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        action.paused = true;
        console.log(`Paused animation ${animationIndex} for model ${layer.name}`);
    }
}

// Resume GLTF animations for a specific model
function resumeGltfAnimation(layerId, animationIndex = 0) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        action.paused = false;
        console.log(`Resumed animation ${animationIndex} for model ${layer.name}`);
    }
}

// Set animation speed for a specific model
function setGltfAnimationSpeed(layerId, animationIndex = 0, speed = 1) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        action.setEffectiveTimeScale(speed);
        console.log(`Set animation ${animationIndex} speed to ${speed} for model ${layer.name}`);
    }
}

// Set animation loop mode for a specific model
function setGltfAnimationLoop(layerId, animationIndex = 0, loop = true) {
    const layer = imageLayers.find(l => l.id === layerId && l.type === 'gltf');
    if (layer && layer.mixer && layer[`animation_${animationIndex}`]) {
        const action = layer[`animation_${animationIndex}`];
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
        action.clampWhenFinished = !loop; 
        console.log(`Set animation ${animationIndex} loop to ${loop} for model ${layer.name}`);
    }
}

// UI Control Functions for Model Animation Panel
function updateModelAnimationControls(layer) {
    console.log('updateModelAnimationControls called with layer:', layer);
    console.log('updateModelAnimationControls called with imageLayers:', imageLayers);

    const modelAnimationControls = document.getElementById('modelAnimationControls');
    const animationSelect = document.getElementById('modelAnimationSelect');

    if (!layer || layer.type !== 'gltf') {
        console.log('Not a GLTF layer, hiding controls');
        modelAnimationControls.style.display = 'none';
        if (typeof hide3DAnimationSection === 'function') {
            hide3DAnimationSection();
        }
        return;
    }

    modelAnimationControls.style.display = 'block';
    if (typeof show3DAnimationSection === 'function') {
        show3DAnimationSection();
    }

    animationSelect.innerHTML = '';

    if (layer.gltf && layer.gltf.animations && layer.gltf.animations.length > 0) {
        console.log(`Found ${layer.gltf.animations.length} animations`);
        layer.gltf.animations.forEach((clip, index) => {
            const option = document.createElement('option');
            option.value = index;
            option.textContent = clip.name || `Animation ${index + 1}`;
            animationSelect.appendChild(option);
            console.log(`Added animation option: ${option.textContent}`);
        });

        animationSelect.selectedIndex = 0;
        const firstClip = layer.gltf.animations[0];
        const durationElement = document.getElementById('animationDuration');
        if (durationElement) {
            durationElement.textContent = `${firstClip.duration.toFixed(1)}s`;
        }
    } else {
        console.log('No animations available');
        const option = document.createElement('option');
        option.value = -1;
        option.textContent = 'No animations available';
        animationSelect.appendChild(option);
        const durationElement = document.getElementById('animationDuration');
        if (durationElement) {
            durationElement.textContent = '-';
        }
    }

    const modelNameElement = document.getElementById('modelName');
    if (modelNameElement) {
        modelNameElement.textContent = layer.name || 'Unknown Model';
    }

    updateAnimationStatus('Ready');
    updateSpeedDisplay();

    const progressBar = document.getElementById('animationProgress');
    const progressText = document.getElementById('progressText');
    if (progressBar) progressBar.style.width = '0%';
    if (progressText) progressText.textContent = '0%';
}

// Function to play the selected model animation
function playSelectedModelAnimation() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        if (selectedLayer.gltf && selectedLayer.gltf.animations) {
            selectedLayer.gltf.animations.forEach((clip, index) => {
                if (index !== animationIndex && selectedLayer[`animation_${index}`]) {
                    selectedLayer[`animation_${index}`].stop();
                    selectedLayer[`animation_${index}`].enabled = false;
                }
            });
        }

        updateModelAnimationLoop();

        updateModelAnimationSpeed();

        playGltfAnimation(selectedLayer.id, animationIndex);

        updateAnimationStatus('Playing');

        startProgressTracking();
    }
}

// Function to handle animation selection change
function selectModelAnimation() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        console.log(`Selected animation ${animationIndex} for model ${selectedLayer.name}`);

        if (selectedLayer.gltf && selectedLayer.gltf.animations[animationIndex]) {
            const clip = selectedLayer.gltf.animations[animationIndex];
            const durationElement = document.getElementById('animationDuration');
            if (durationElement) {
                durationElement.textContent = `${clip.duration.toFixed(1)}s`;
            }
        }

        const progressBar = document.getElementById('animationProgress');
        const progressText = document.getElementById('progressText');
        if (progressBar) progressBar.style.width = '0%';
        if (progressText) progressText.textContent = '0%';

        updateAnimationStatus('Ready');
    }
}

// Function to restart the current animation
function restartModelAnimation() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('.');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        stopSelectedModelAnimation();
        setTimeout(() => {
            playSelectedModelAnimation();
        }, 100);
    }
}

// Function to update the speed display
function updateSpeedDisplay() {
    const speedInput = document.getElementById('modelAnimationSpeed');
    const speedDisplay = document.getElementById('speedDisplay');
    if (speedDisplay && speedInput) {
        speedDisplay.textContent = `Speed: ${parseFloat(speedInput.value).toFixed(1)}x`;
    }
}

// Function to update animation status
function updateAnimationStatus(status) {
    const statusElement = document.getElementById('animationStatus');
    if (statusElement) {
        statusElement.textContent = status;
        statusElement.style.color = status === 'Playing' ? '#4CAF50' :
            status === 'Paused' ? '#FF9800' : '#f44336';
    }
}

// Function to start progress tracking
function startProgressTracking() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0 && selectedLayer.gltf && selectedLayer.gltf.animations[animationIndex]) {
        const clip = selectedLayer.gltf.animations[animationIndex];
        const duration = clip.duration;

        const durationElement = document.getElementById('animationDuration');
        if (durationElement) {
            durationElement.textContent = `${duration.toFixed(1)}s`;
        }

        updateProgress();
    }
}

// Function to update progress bar
function updateProgress() {
    if (!selectedLayer || selectedLayer.type !== 'gltf' || !selectedLayer.mixer) return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0 && selectedLayer[`animation_${animationIndex}`]) {
        const action = selectedLayer[`animation_${animationIndex}`];
        const clip = selectedLayer.gltf.animations[animationIndex];

        if (action.isRunning()) {
            const progress = (action.time / clip.duration) * 100;
            const progressBar = document.getElementById('animationProgress');
            const progressText = document.getElementById('progressText');

            if (progressBar) {
                progressBar.style.width = `${Math.min(progress, 100)}%`;
            }
            if (progressText) {
                progressText.textContent = `${Math.round(progress)}%`;
            }

            if (progress < 100 || document.getElementById('loopModelAnimation').checked) {
                requestAnimationFrame(updateProgress);
            } else {
                updateAnimationStatus('Completed');
            }
        }
    }
}

function pauseSelectedModelAnimation() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        const layer = selectedLayer;
        if (layer.mixer && layer[`animation_${animationIndex}`]) {
            const action = layer[`animation_${animationIndex}`];
            
            if (action.isRunning() && !action.paused) {
                action.paused = true;
                updateAnimationStatus('Paused');
                console.log(`Paused animation ${animationIndex} for model ${layer.name}`);
            } else if (action.paused) {
                action.paused = false;
                updateAnimationStatus('Playing');
                updateProgress(); 
                console.log(`Resumed animation ${animationIndex} for model ${layer.name}`);
            } else {
                console.log(`Animation ${animationIndex} is not running - cannot pause`);
            }
        }
    }
}

function stopSelectedModelAnimation() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        const layer = selectedLayer;
        if (layer.mixer && layer[`animation_${animationIndex}`]) {
            if (layer.gltf && layer.gltf.animations) {
                layer.gltf.animations.forEach((clip, index) => {
                    if (layer[`animation_${index}`]) {
                        const otherAction = layer[`animation_${index}`];
                        otherAction.stop();
                        otherAction.enabled = false;
                        otherAction.reset();
                        otherAction.paused = false;
                        otherAction.time = 0;
                        otherAction.weight = 0; 
                    }
                });
            }
            
            
            layer.mixer.update(0);
            
            updateAnimationStatus('Stopped');
            
            const progressBar = document.getElementById('animationProgress');
            const progressText = document.getElementById('progressText');
            if (progressBar) progressBar.style.width = '0%';
            if (progressText) progressText.textContent = '0%';
            
        }
    }
}

function updateModelAnimationLoop() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const loopCheckbox = document.getElementById('loopModelAnimation');
    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        setGltfAnimationLoop(selectedLayer.id, animationIndex, loopCheckbox.checked);
    }
}

function updateModelAnimationSpeed() {
    if (!selectedLayer || selectedLayer.type !== 'gltf') return;

    const speedInput = document.getElementById('modelAnimationSpeed');
    const animationSelect = document.getElementById('modelAnimationSelect');
    const animationIndex = parseInt(animationSelect.value);

    if (animationIndex >= 0) {
        setGltfAnimationSpeed(selectedLayer.id, animationIndex, parseFloat(speedInput.value));
    }

    updateSpeedDisplay();
}

// Apply material changes to GLTF models (for transparency, etc.)
function updateGltfMaterial(layer) {
    if (layer.type === 'gltf') {
        const modelToUpdate = layer.model || layer.mesh;

        if (modelToUpdate) {
            modelToUpdate.traverse((child) => {
                if (child.isMesh && child.material) {
                    const materials = Array.isArray(child.material) ? child.material : [child.material];

                    materials.forEach(material => {
                        if (material.transparent !== undefined) {
                            material.transparent = layer.Opacity < 1;
                            material.opacity = layer.Opacity;
                            material.needsUpdate = true;
                        }
                    });
                }
            });
        }
    }
}

document.addEventListener('DOMContentLoaded', function () {
    setTimeout(() => {
        if (!gltfLoader) {
            initGltfLoader();
        }
    }, 500);

    setTimeout(() => {
        if (!gltfLoader) {
            console.warn('GLTFLoader still not available - GLB/GLTF loading will not work');
        }
    }, 2000);
});


function disposeObject(object) {
  if (!object) return;

  object.traverse((child) => {
    if (child.isMesh) {
      if (child.geometry) child.geometry.dispose();

      const disposeMat = (mat) => {
        if (!mat) return;
        for (const key in mat) {
          const val = mat[key];
          if (val && val.isTexture) val.dispose();
        }
        mat.dispose();
      };

      if (Array.isArray(child.material)) {
        child.material.forEach(disposeMat);
      } else {
        disposeMat(child.material);
      }
    }
  });
}

function generateGLBThumbnail(model, layer) {
  let thumbRenderer, thumbModel;

  try {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;

    thumbRenderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    thumbRenderer.setSize(size, size, false);
    if ('outputColorSpace' in thumbRenderer) {
      thumbRenderer.outputColorSpace = THREE.SRGBColorSpace; 
    }
    thumbRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    thumbRenderer.setClearColor(0x000000, 0); 

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 1000);

    thumbModel = model.clone(true);
    scene.add(thumbModel);

    const box = new THREE.Box3().setFromObject(thumbModel);

    if (box.isEmpty()) {
      console.warn(`Model ${layer.name} has no visible geometry; using default framing.`);
      camera.position.set(2, 1.5, 2);
      camera.lookAt(0, 0, 0);
    } else {
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const center = sphere.center.clone();
      const radius = Math.max(sphere.radius, 1e-6);

      thumbModel.position.sub(center);

      const fov = (camera.fov * Math.PI) / 180;
      const padding = 1.4; 
      const distance = (radius / Math.tan(fov / 2)) * padding;

      const dir = new THREE.Vector3(1, 0.75, 1).normalize();
      camera.position.copy(dir).multiplyScalar(distance);

      camera.near = Math.max(0.01, distance - radius * 3);
      camera.far = distance + radius * 3;
      camera.updateProjectionMatrix();

      camera.lookAt(0, 0, 0);
    }

    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(3, 5, 2);
    scene.add(dirLight);

    thumbRenderer.render(scene, camera);

    layer.thumbnailUrl = canvas.toDataURL('image/png');

    if (typeof window.timelineEditor?.renderLayersList === 'function') {
      window.timelineEditor.renderLayersList();
    }
  } catch (err) {
    console.error(`Failed to generate GLB thumbnail for ${layer.name}:`, err);
    layer.thumbnailUrl = null;
  } finally {
    if (thumbModel) disposeObject(thumbModel);
    if (thumbRenderer) thumbRenderer.dispose();
  }
}


// Function to regenerate thumbnails for all GLTF models
function regenerateAllThumbnails() {
    
    imageLayers.forEach(layer => {
        if (layer.type === 'gltf' && layer.mesh) {
            console.log(`Regenerating thumbnail for: ${layer.name}`);
            generateGLBThumbnail(layer.mesh, layer);
        }
    });
    
    // Update the layers list after regeneration
    setTimeout(() => {
        if (typeof updateLayersList === 'function') {
            updateLayersList();
        }
    }, 1000);
}

// Export functions for global access
window.generateGLBThumbnail = generateGLBThumbnail;
window.regenerateAllThumbnails = regenerateAllThumbnails;
window.addGltfModel = addGltfModel;
window.playGltfAnimation = playGltfAnimation;
window.stopGltfAnimation = stopGltfAnimation;
window.pauseGltfAnimation = pauseGltfAnimation;
window.resumeGltfAnimation = resumeGltfAnimation;
window.setGltfAnimationSpeed = setGltfAnimationSpeed;
window.setGltfAnimationLoop = setGltfAnimationLoop;
window.updateGltfAnimations = updateGltfAnimations;
window.updateGltfMaterial = updateGltfMaterial;
window.updateModelAnimationControls = updateModelAnimationControls;
window.playSelectedModelAnimation = playSelectedModelAnimation;
window.selectModelAnimation = selectModelAnimation;
window.restartModelAnimation = restartModelAnimation;
window.pauseSelectedModelAnimation = pauseSelectedModelAnimation;
window.stopSelectedModelAnimation = stopSelectedModelAnimation;
window.updateModelAnimationLoop = updateModelAnimationLoop;
window.updateModelAnimationSpeed = updateModelAnimationSpeed;
window.updateSpeedDisplay = updateSpeedDisplay;
window.updateAnimationStatus = updateAnimationStatus;
window.startProgressTracking = startProgressTracking;
window.updateProgress = updateProgress;
window.centerModelGeometry = centerModelGeometry;
