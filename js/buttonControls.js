// Apply animation
function applyAnimation() {
    if (!selectedLayer) return;

    // Save current settings to the layer
    saveCurrentLayerSettings();
    updateSpecialEffectSettings();

    if (selectedLayer.animation) {
        selectedLayer.animation.stop();
    }

    selectedLayer.animation = createAnimationForLayer(selectedLayer);
}

// Preview animation (single run)
function previewAnimation() {
    if (!selectedLayer) return;

    // Save current loop setting and temporarily disable it
    const originalLoop = selectedLayer.loopAnimation;
    selectedLayer.loopAnimation = false;

    applyAnimation();

    // Restore original loop setting after animation completes
    setTimeout(() => {
        selectedLayer.loopAnimation = originalLoop;
    }, selectedLayer.animationDuration * 1000);
}

// Stop animation for selected layer
function stopAnimation() {
    if (!selectedLayer || !selectedLayer.animation) return;
    selectedLayer.animation.stop();
    
    // Reset layer to original position and refresh UI
    resetLayerToOriginalState(selectedLayer);
    
    // Refresh UI controls to show original values
    if (selectedLayer === selectedLayer) { // Check if still selected
        selectLayer(selectedLayer);
    }
}

// Helper function to reset a layer to its original state
function resetLayerToOriginalState(layer) {
    if (!layer || !layer.mesh) return;
    
    // Reset mesh to original transform values
    const pos = layer.originalPosition || { x: 0, y: 0, z: 0 };
    const rot = layer.originalRotation || { x: 0, y: 0, z: 0 };
    const scale = layer.originalScale || { x: 1, y: 1, z: 1 };
    const opacity = layer.originalOpacity !== undefined ? layer.originalOpacity : 1;
    
    layer.mesh.position.set(pos.x, pos.y, pos.z);
    layer.mesh.rotation.set(rot.x, rot.y, rot.z);
    layer.mesh.scale.set(scale.x, scale.y, scale.z);
    
    // Handle opacity based on layer type
    if (layer.type === 'gltf') {
        layer.Opacity = opacity;
        if (typeof updateGltfMaterial === 'function') {
            updateGltfMaterial(layer);
        }
    } else if (layer.mesh.material) {
        layer.mesh.material.opacity = opacity;
    }
}

// Play all animations - now uses each layer's individual settings
function playAllAnimations() {
    imageLayers.forEach(layer => {
        if (layer.enableCustomAnimation || layer.specialEffect !== 'none') {
            // Stop any existing animation for this layer
            if (layer.animation) {
                layer.animation.stop();
            }

            // Create and start new animation using the layer's own settings
            layer.animation = createAnimationForLayer(layer);
        }
    });
}

// Stop all animations
function stopAllAnimations() {
    imageLayers.forEach(layer => {
        if (layer.animation) {
            layer.animation.stop();
            resetLayerToOriginalState(layer);
        }
    });
    
    // Refresh UI controls if there's a selected layer
    if (selectedLayer) {
        selectLayer(selectedLayer);
    }
}

// Reset camera
function resetCamera() {
    camera.position.set(0, 5, 0);
    camera.lookAt(0, 0, 0);
}

// Export the resetLayerToOriginalState function for use by other modules
window.resetLayerToOriginalState = resetLayerToOriginalState;