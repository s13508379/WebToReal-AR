// Utility function to clamp values within bounds
function clampValue(value, min, max) {
    if (isNaN(value)) return min;
    return Math.max(min, Math.min(max, value));
}

// Update position with AR.js coordinate awareness
function updatePosition() {
    if (!selectedLayer) {
        console.warn('No layer selected for position update');
        return;
    }

    const inputX = parseFloat(document.getElementById('xPos').value);
    const inputY = parseFloat(document.getElementById('yPos').value);
    const inputZ = parseFloat(document.getElementById('zPos').value);

    if (isNaN(inputX) || isNaN(inputY) || isNaN(inputZ)) {
        console.warn('Invalid position values');
        return;
    }

    selectedLayer.inputPosition = {
        x: inputX,
        y: inputY,
        z: inputZ
    };

    const x = clampValue(inputX, -10, 10);
    const y = clampValue(inputY, -10, 10);
    const z = clampValue(inputZ, -10, 10);

    selectedLayer.mesh.position.set(x, y, z);
    
    selectedLayer.originalPosition = { x, y, z };  
    selectedLayer.Position = { x, y, z };          

    document.getElementById('xPos').value = x.toFixed(2);
    document.getElementById('yPos').value = y.toFixed(2);
    document.getElementById('zPos').value = z.toFixed(2);

    console.log(`Updated ${selectedLayer.name} position: (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)})`);
    
    if (typeof transformGizmo !== 'undefined' && transformGizmo && selectedLayer.mesh) {
        transformGizmo.updateGizmoPosition();
    }
}

// Update rotation
function updateRotation() {
    if (!selectedLayer) {
        console.warn('No layer selected for rotation update');
        return;
    }

    const inputXDeg = parseFloat(document.getElementById('rotX').value);
    const inputYDeg = parseFloat(document.getElementById('rotY').value);
    const inputZDeg = parseFloat(document.getElementById('rotZ').value);

    if (isNaN(inputXDeg) || isNaN(inputYDeg) || isNaN(inputZDeg)) {
        console.warn('Invalid rotation values');
        return;
    }

    selectedLayer.inputRotation = {
        x: inputXDeg,
        y: inputYDeg,
        z: inputZDeg
    };

    const xDeg = clampValue(inputXDeg, -180, 180);
    const yDeg = clampValue(inputYDeg, -180, 180);
    const zDeg = clampValue(inputZDeg, -180, 180);

    const x = xDeg * Math.PI / 180;
    const y = yDeg * Math.PI / 180;
    const z = zDeg * Math.PI / 180;

    selectedLayer.mesh.rotation.set(x, y, z);

    selectedLayer.originalRotation = { x, y, z };  
    selectedLayer.Rotation = { x: xDeg, y: yDeg, z: zDeg };  

    document.getElementById('rotX').value = xDeg;
    document.getElementById('rotY').value = yDeg;
    document.getElementById('rotZ').value = zDeg;

    console.log(`Updated ${selectedLayer.name} rotation: (${xDeg}°, ${yDeg}°, ${zDeg}°)`);
}

// Update transparency
function updateTransparency() {
    if (!selectedLayer) {
        console.warn('No layer selected for transparency update');
        return;
    }
    
    const inputAlpha = parseFloat(document.getElementById('alpha').value);
    if (isNaN(inputAlpha)) {
        console.warn('Invalid transparency value');
        return;
    }
    
    selectedLayer.inputOpacity = inputAlpha;
    const alpha = clampValue(inputAlpha, 0, 1);
    
    if (selectedLayer.type === 'gltf') {
        selectedLayer.Opacity = alpha;
        selectedLayer.originalOpacity = alpha;
        if (typeof updateGltfMaterial === 'function') {
            updateGltfMaterial(selectedLayer);
        }
    } else {
        selectedLayer.mesh.material.opacity = alpha;
        selectedLayer.Opacity = alpha;
        selectedLayer.originalOpacity = alpha;
    }
    
    document.getElementById('alpha').value = alpha;
    console.log(`Updated ${selectedLayer.name} opacity: ${alpha}`);
}

// Update scale with 1:1 AR.js compatibility
function updateScale() {
    if (!selectedLayer) {
        console.warn('No layer selected for scale update');
        return;
    }
    
    const inputScale = parseFloat(document.getElementById('scale').value);
    if (isNaN(inputScale)) {
        console.warn('Invalid scale value');
        return;
    }
    
    selectedLayer.inputScale = inputScale;
    const scale = clampValue(inputScale, 0.01, 5);
    
    selectedLayer.mesh.scale.set(scale, scale, scale);

    selectedLayer.Scale = { x: scale, y: scale, z: scale };
    selectedLayer.originalScale = { x: scale, y: scale, z: scale };
    
    document.getElementById('scale').value = scale;
    console.log(`Updated ${selectedLayer.name} scale: ${scale}`);
}

function updateAnimationSpeed() {
    if (!selectedLayer) return;
    const inputSpeed = parseFloat(document.getElementById('animationSpeed').value);
    selectedLayer.inputAnimationSpeed = inputSpeed;
    const speed = clampValue(inputSpeed, 0.1, 3);
    selectedLayer.animationSpeed = speed;

    document.getElementById('animationSpeed').value = speed;
}

// Update animation duration
function updateAnimationDuration() {
    if (!selectedLayer) return;

    const inputDuration = parseFloat(document.getElementById('animationDuration').value);
    selectedLayer.inputAnimationDuration = inputDuration;
    const duration = clampValue(inputDuration, 0.5, 100);
    selectedLayer.animationDuration = duration;
    document.getElementById('animationDuration').value = duration;
}

// Add input validation event listeners
function addInputValidation() {

    const numberInputs = document.querySelectorAll('input[type="number"]');
    numberInputs.forEach(input => {
        input.addEventListener('blur', function () {
            const min = parseFloat(this.min);
            const max = parseFloat(this.max);
            const value = parseFloat(this.value);

            if (isNaN(value)) {
                this.value = min;
            } else if (value < min) {
                this.value = min;
            } else if (value > max) {
                this.value = max;
            }

            if (this.oninput) {
                this.oninput();
            }
        });

        input.addEventListener('keydown', function (e) {

            if (e.key === 'Enter') {
                this.blur();
            }
        });
    });
}

// Initialize validation when the page loads
document.addEventListener('DOMContentLoaded', function () {
    addInputValidation();
});

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    const currentTime = Date.now();
    const deltaTime = clock ? clock.getDelta() : 0.016;
    
    imageLayers.forEach(layer => {
        if (layer.animation && layer.animation.update) {
            layer.animation.update(currentTime);
        }
    });

    if (typeof updateGltfAnimations === 'function') {
        updateGltfAnimations(deltaTime);
    }

    renderer.render(scene, camera);
}