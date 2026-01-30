// Add image layer
function addImageLayer() {
    const fileInput = document.getElementById('imageFile');
    const files = fileInput.files;

    if (files.length === 0) {
        alert('Please select image files first');
        return;
    }

    Array.from(files).forEach(file => {
        const img = new Image();
        img.onload = function () {
            const texture = new THREE.Texture(img);
            texture.needsUpdate = true;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;

            const aspect = img.width / img.height;
            const baseSize = 2;
            const geometry = new THREE.PlaneGeometry(baseSize * aspect, baseSize);

            const material = new THREE.MeshBasicMaterial({
                map: texture,
                transparent: true,
                side: THREE.DoubleSide,
                alphaTest: 0.1
            });

            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(0, 0.1, 0);
            mesh.rotation.set(-90 * Math.PI / 180, 0, 0);
            const layer = {
                id: layerCounter++,
                name: file.name,
                mesh: mesh,
                texture: texture,
                originalFile: file,
                Position: { x: 0, y: 0.1, z: 0 },
                Rotation: { x: -90, y: 0, z: 0 },
                Scale: { x: 1, y: 1, z: 1 },
                Opacity: 1,
                originalPosition: { x: 0, y: 0.1, z: 0 },
                originalRotation: { x: -90, y: 0, z: 0 },
                originalScale: { x: 1, y: 1, z: 1 },
                originalOpacity: 1,
                animation: null,
                enableCustomAnimation: false,
                specialEffect: 'none',
                animationSpeed: 1,
                animationDuration: 2,
                loopAnimation: false,
                aspectRatio: aspect,
                imageAspect: aspect,
                imageWidth: img.width,
                imageHeight: img.height,
                baseSize: baseSize,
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

            imageLayers.push(layer);
            scene.add(mesh);

            updateLayersList();
            selectLayer(layer);


            if (typeof window.onLayerAdded === 'function') {
                setTimeout(() => {
                    window.onLayerAdded();
                }, 100);
            } else if (typeof window.updateAnimationTimeline === 'function') {
                setTimeout(() => {
                    window.updateAnimationTimeline();
                }, 100);
            }

            console.log(`Added image: ${file.name}`);
            console.log(`Dimensions: ${img.width}x${img.height}, Aspect: ${aspect.toFixed(2)}`);
            console.log(`Three.js geometry: ${(baseSize * aspect).toFixed(2)} x ${baseSize}`);
            console.log(`This matches AR.js width="${(baseSize * aspect).toFixed(2)}" height="${baseSize}"`);
        };
        img.src = URL.createObjectURL(file);
    });

    fileInput.value = '';
}

// Update layers list
function updateLayersList() {
    const layersDiv = document.getElementById('layers');
    layersDiv.innerHTML = '';

    imageLayers.forEach(layer => {
        const layerDiv = document.createElement('div');
        layerDiv.className = 'layer-item';

        if (selectedLayer && selectedLayer.id === layer.id) {
            layerDiv.classList.add('selected');
        }
        let layerInfo = layer.type;
        console.log(`Layer type: ${layer.type}`);
        if (layer.type === 'gltf') {
            layerInfo = 'glb';
        } else if (layer.type === undefined && layer.name) {
            const nameParts = layer.name.split('.');
            if (nameParts.length > 1) {
                layerInfo = nameParts.pop().toLowerCase();
            }
        }

        const iconDiv = document.createElement('div');
        iconDiv.className = 'layer-icon';

        if (layer.type === 'gltf') {
            if (layer.thumbnailUrl) {
                console.log('Using thumbnailUrl:', layer.thumbnailUrl);
                const thumbnail = document.createElement('img');
                thumbnail.className = 'layer-thumbnail';
                thumbnail.src = layer.thumbnailUrl;
                thumbnail.alt = layer.name;
                iconDiv.appendChild(thumbnail);
            } else {
                iconDiv.innerHTML = 'error';
            }
        } else if (layer.texture && layer.texture.image) {
            const thumbnail = document.createElement('img');
            thumbnail.className = 'layer-thumbnail';
            thumbnail.src = layer.texture.image.src;
            thumbnail.alt = layer.name;
            iconDiv.appendChild(thumbnail);
        } else {
            iconDiv.innerHTML = '🖼️';
        }

        const truncatedName = layer.name.length > 20 ?
            layer.name.substring(0, 17) + '...' :
            layer.name;

        layerDiv.innerHTML = `
            <div class="layer-content">
                <div class="layer-name">${truncatedName}</div>
                <div class="layer-info">${layerInfo}</div>
            </div>
            <button class="delete-btn" onclick="deleteLayer(${layer.id})">×</button>
        `;

        // Insert the icon at the beginning
        layerDiv.insertBefore(iconDiv, layerDiv.firstChild);

        layerDiv.onclick = (e) => {
            if (e.target.classList.contains('delete-btn') || e.target.tagName === 'BUTTON') return;
            selectLayer(layer);
        };
        layersDiv.appendChild(layerDiv);
    });
}

// Delete layer
function deleteLayer(layerId) {
    const layerIndex = imageLayers.findIndex(layer => layer.id === layerId);
    if (layerIndex === -1) return;

    const layer = imageLayers[layerIndex];

    // Only remove mesh from scene if it exists (GLTF layers might not have mesh loaded)
    if (layer.mesh) {
        scene.remove(layer.mesh);
    }

    imageLayers.splice(layerIndex, 1);

    if (selectedLayer && selectedLayer.id === layerId) {
        selectedLayer = null;
    }

    updateLayersList();

    if (typeof window.updateAnimationTimeline === 'function') {
        window.updateAnimationTimeline();
    }
}


function selectLayer(layer) {

    selectedLayer = layer;

    updateLayersList();

    updateModelAnimationControls(layer);

    if (typeof updateTransformGizmoSelection === 'function') {
        updateTransformGizmoSelection();
    }

    if (!layer.mesh) {
        console.warn(`Layer "${layer.name}" has no mesh loaded yet. Using stored position/rotation values.`);
    }

    const originalPos = layer.originalPosition || { x: 0, y: 0, z: 0 };
    const originalRot = layer.originalRotation || { x: 0, y: 0, z: 0 };
    const originalScale = layer.originalScale ? layer.originalScale.x : 1;
    const originalAlpha = layer.originalOpacity !== undefined ? layer.originalOpacity : 1;

    updateUIControls(layer, originalPos, originalRot, originalScale, originalAlpha);

    if (typeof window !== 'undefined') {
        window.selectedLayer = layer;
    }
}

// Helper function to update UI controls
function updateUIControls(layer, pos, rot, scale, alpha) {

    const usePos = layer.originalPosition || pos;
    const useRot = layer.originalRotation || rot;
    const useScale = layer.originalScale ? layer.originalScale.x : scale;
    const useAlpha = layer.originalOpacity !== undefined ? layer.originalOpacity : alpha;

    const xPosInput = document.getElementById('xPos');
    const yPosInput = document.getElementById('yPos');
    const zPosInput = document.getElementById('zPos');

    if (xPosInput) xPosInput.value = usePos.x.toFixed(2);
    if (yPosInput) yPosInput.value = usePos.y.toFixed(2);
    if (zPosInput) zPosInput.value = usePos.z.toFixed(2);

    let rotXDeg, rotYDeg, rotZDeg;
    if (useRot.x !== undefined && typeof useRot.x === 'number' && Math.abs(useRot.x) > Math.PI) {
        rotXDeg = Math.round(useRot.x);
        rotYDeg = Math.round(useRot.y);
        rotZDeg = Math.round(useRot.z);
    } else {
        rotXDeg = Math.round(useRot.x / Math.PI * 180);
        rotYDeg = Math.round(useRot.y / Math.PI * 180);
        rotZDeg = Math.round(useRot.z / Math.PI * 180);
    }
    const rotXInput = document.getElementById('rotX');
    const rotYInput = document.getElementById('rotY');
    const rotZInput = document.getElementById('rotZ');

    if (rotXInput) rotXInput.value = rotXDeg;
    if (rotYInput) rotYInput.value = rotYDeg;
    if (rotZInput) rotZInput.value = rotZDeg;
    const scaleInput = document.getElementById('scale');
    const alphaInput = document.getElementById('alpha');

    if (scaleInput) scaleInput.value = Math.round(useScale * 1000) / 1000;
    if (alphaInput) alphaInput.value = Math.round(useAlpha * 100) / 100;
}

// Function to update layer position when UI controls change
function updateLayerPosition(x, y, z) {
    if (!selectedLayer || !selectedLayer.mesh) return;

    selectedLayer.mesh.position.set(x, y, z);
    selectedLayer.Position = { x: x, y: y, z: z };
    selectedLayer.originalPosition = { x: x, y: y, z: z };
}

// Function to update layer rotation when UI controls change
function updateLayerRotation(rotX, rotY, rotZ) {
    if (!selectedLayer || !selectedLayer.mesh) return;
    const radX = rotX * Math.PI / 180;
    const radY = rotY * Math.PI / 180;
    const radZ = rotZ * Math.PI / 180;

    selectedLayer.mesh.rotation.set(radX, radY, radZ);
    selectedLayer.Rotation = { x: rotX, y: rotY, z: rotZ };
    selectedLayer.originalRotation = { x: radX, y: radY, z: radZ };

}

// Function to update layer scale when UI controls change
function updateLayerScale(scale) {
    if (!selectedLayer || !selectedLayer.mesh) return;

    selectedLayer.mesh.scale.set(scale, scale, scale);
    selectedLayer.Scale = { x: scale, y: scale, z: scale };
    selectedLayer.originalScale = { x: scale, y: scale, z: scale };

}

// Function to update layer opacity when UI controls change
function updateLayerOpacity(opacity) {
    if (!selectedLayer || !selectedLayer.mesh) return;

    if (selectedLayer.type === 'gltf') {
        selectedLayer.Opacity = opacity;
        selectedLayer.originalOpacity = opacity;
        if (typeof updateGltfMaterial === 'function') {
            updateGltfMaterial(selectedLayer);
        }
    } else {
        selectedLayer.mesh.material.opacity = opacity;
        selectedLayer.Opacity = opacity;
        // Also update original opacity to maintain consistency
        selectedLayer.originalOpacity = opacity;
    }

    console.log(`Updated layer opacity to ${opacity} and updated originalOpacity`);
}

// Make the UI update function globally accessible for the timeline editor
window.updateUIControls = updateUIControls;