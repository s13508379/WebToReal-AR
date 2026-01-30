function generateHTMLContent() {
    const name = (document.getElementById('projectName').value || 'AR_Project').trim();

    let htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${name} - AR Experience</title>
    <script src="https://aframe.io/releases/1.4.0/aframe.min.js"><\/script>
    <script src="https://cdn.jsdelivr.net/gh/AR-js-org/AR.js/aframe/build/aframe-ar.js"><\/script>
    <style>
        /* Fix for AR image flickering */
        a-scene {
            image-rendering: -webkit-optimize-contrast;
            image-rendering: optimize-contrast;
        }
        
        a-plane[src] {
            backface-visibility: hidden;
            -webkit-backface-visibility: hidden;
        }
    </style>
</head>

<body>

    <a-scene vr-mode-ui="enabled: false" embedded
        arjs="sourceType: webcam; debugUIEnabled: false; detectionMode: mono_and_matrix; matrixCodeType: 3x3; trackingMethod: best; maxDetectionRate: 60; canvasWidth: 640; canvasHeight: 480;"
        renderer="logarithmicDepthBuffer: true; colorManagement: true; sortObjects: true; antialias: true;"
        background="transparent: true">

        <a-assets>`;

    imageLayers.forEach(layer => {
        if (layer.type === 'gltf') {
            htmlContent += `
            <a-asset-item id="gltf-${layer.id}" src="models/${layer.name}"></a-asset-item>`;
        } else {
            htmlContent += `
            <img id="img-${layer.id}" src="images/${layer.name}" crossorigin="anonymous">`;
        }
    });

    if (typeof audioTracks !== 'undefined' && audioTracks.length > 0) {
        audioTracks.forEach(track => {
            const safeFileName = sanitizeFileName(track.name);
            htmlContent += `
            <audio id="audio-${track.id}" src="audio/${safeFileName}.mp3" preload="auto"></audio>`;
        });
    }

    htmlContent += `
        </a-assets>

        <a-marker type="pattern" url="pattern-${name}-qr-code.patt">`;

    imageLayers.forEach(layer => {
        const pos = layer.originalPosition;
        const rot = layer.originalRotation;
        const scale = layer.originalScale;
        const opacity = layer.originalOpacity;

        function transformCoordinatesForAR(position, rotation) {

            
            const result = {
                x: position.x,      
                y: position.y,     
                z: position.z
            };
            
            return result;
        }
        
        const arPos = transformCoordinatesForAR(pos, rot);

        const rotX = (rot.x * 180 / Math.PI).toFixed(2);
        const rotY = (rot.y * 180 / Math.PI).toFixed(2);
        const rotZ = (rot.z * 180 / Math.PI).toFixed(2);

        const customStartJSON = JSON.stringify(layer.customAnimation.start).replace(/"/g, '"');
        const customEndJSON = JSON.stringify(layer.customAnimation.end).replace(/"/g, '"');
        const specialEffectSettingsJSON = JSON.stringify(layer.specialEffectSettings).replace(/"/g, '"');

        const originalPosJSON = JSON.stringify(pos).replace(/"/g, '"');
        const originalRotJSON = JSON.stringify(rot).replace(/"/g, '"');
        const originalScaleJSON = JSON.stringify(scale).replace(/"/g, '"');

        if (layer.type === 'gltf') {
            const userScale = layer.originalScale;


            const internalScaleFactor = layer.internalScale || 1; 

            const finalScale = {
                x: userScale.x * internalScaleFactor,
                y: userScale.y * internalScaleFactor,
                z: userScale.z * internalScaleFactor
            };

            const finalScaleJSON = JSON.stringify(finalScale).replace(/"/g, '"');

            htmlContent += `
            <a-entity id="layer-${layer.id}" gltf-model="#gltf-${layer.id}"
                position="${arPos.x.toFixed(2)} ${arPos.y.toFixed(2)} ${arPos.z.toFixed(2)}"
                rotation="${rotX} ${rotY} ${rotZ}"
                scale="${finalScale.x.toFixed(4)} ${finalScale.y.toFixed(4)} ${finalScale.z.toFixed(4)}"
                data-layer-type="gltf"
                data-original-position='${arPos.x.toFixed(2)} ${arPos.y.toFixed(2)} ${arPos.z.toFixed(2)}'
                data-original-rotation='${originalRotJSON}'
                data-original-scale='${finalScaleJSON}'
                data-original-opacity='${opacity.toFixed(2)}'
                data-has-gltf-animations='${layer.gltf && layer.gltf.animations && layer.gltf.animations.length > 0}'
                data-animation-count='${layer.gltf && layer.gltf.animations ? layer.gltf.animations.length : 0}'
                data-animation-names='${layer.gltf && layer.gltf.animations ? JSON.stringify(layer.gltf.animations.map(anim => anim.name)).replace(/"/g, '&quot;') : '[]'}'>
            </a-entity>`;
        } else {
            const aspect = layer.aspectRatio || 1;
            const baseSize = layer.baseSize || 2;

            const arWidth = (baseSize * aspect * scale.x).toFixed(3);
            const arHeight = (baseSize * scale.y).toFixed(3);

            htmlContent += `
            <a-plane id="layer-${layer.id}" src="#img-${layer.id}"
                position="${pos.x.toFixed(2)} ${pos.y.toFixed(2)} ${pos.z.toFixed(2)}"
                rotation="${rotX} ${rotY} ${rotZ}"
                width="${arWidth}"
                height="${arHeight}"
                material="transparent: true; opacity: ${opacity.toFixed(2)}; side: double; alphaTest: 0.1"
                data-layer-type="image"
                data-animation-enabled="${layer.enableCustomAnimation}" 
                data-special-effect="${layer.specialEffect}"
                data-animation-speed="${layer.animationSpeed}" 
                data-animation-duration="${layer.animationDuration}"
                data-loop-animation="${layer.loopAnimation}"
                data-custom-start='${customStartJSON}'
                data-custom-end='${customEndJSON}'
                data-special-settings='${specialEffectSettingsJSON}'
                data-original-position='${originalPosJSON}'
                data-original-rotation='${originalRotJSON}'
                data-original-scale='${originalScaleJSON}'
                data-original-opacity="${opacity.toFixed(2)}"
                data-base-size="${baseSize}"
                data-image-aspect="${aspect.toFixed(3)}">
            </a-plane>`;
        }
    });

    htmlContent += `
        </a-marker>

        <a-entity camera></a-entity>
    </a-scene>

    <script>
    let animationIntervals = [];
    let audioTracks = [];
    let markerVisible = false;
    
    let globalTimeline = {
        isPlaying: false,
        startTime: 0,
        currentTime: 0,
        duration: 0,
        loop: true,
        animationId: null,
        lastUpdateTime: 0
    };

    let timelineData = ${JSON.stringify(typeof timelineEditor !== 'undefined' && timelineEditor ? timelineEditor.exportTimelineData() : null)};

    function initializeTimelineData() {
        if (timelineData) {
            console.log('=== Timeline Data Embedded ===');
            
            globalTimeline.duration = timelineData.loopDuration || timelineData.duration || 12;
            console.log('Timeline duration set to:', globalTimeline.duration);
            
            if (timelineData.audioTracks) {
                console.log('Audio tracks in timeline:', timelineData.audioTracks.length);
                timelineData.audioTracks.forEach(track => {
                    console.log('Audio timeline track:', track.name, 'segments:', track.timeRanges?.length || 0);
                });
            }
        } else {
            console.log('No timeline data available');
        }
    }

    function applyTimelineEffects(currentTime) {
        if (!timelineData || !timelineData.layers) return;

        // Process layer timeline effects
        timelineData.layers.forEach(function(timelineLayer) {
            if (!timelineLayer.visible || !timelineLayer.timeRanges) return;

            const element = document.getElementById('layer-' + timelineLayer.id);
            if (!element) return;

            const originalPosAttr = element.getAttribute('data-original-position');
            let originalPos;
            
            const layerType = element.getAttribute('data-layer-type');
            if (layerType === 'gltf') {
                // GLTF uses space-separated AR coordinates
                const originalPosArray = originalPosAttr.split(' ').map(parseFloat);
                originalPos = {x: originalPosArray[0], y: originalPosArray[1], z: originalPosArray[2]};
            } else {
                // Images use JSON Three.js coordinates
                originalPos = JSON.parse(originalPosAttr);
            }
            
            const originalRot = JSON.parse(element.getAttribute('data-original-rotation'));
            const originalScale = JSON.parse(element.getAttribute('data-original-scale'));
            const originalOpacity = parseFloat(element.getAttribute('data-original-opacity'));

            let positionOffset = { x: 0, y: 0, z: 0 }; 
            let rotationOffset = { x: 0, y: 0, z: 0 }; 
            let scaleMultiplier = { x: 1, y: 1, z: 1 }; 
            let opacityMultiplier = 1; 

            let activeGltfSegments = [];
            let activeTransformSegments = [];
            let hasStopEffect = false;

            timelineLayer.timeRanges.forEach(function(segment) {
                if (currentTime >= segment.startTime && currentTime <= segment.endTime) {
                    const progress = (segment.endTime - segment.startTime) > 0 ? (currentTime - segment.startTime) / (segment.endTime - segment.startTime) : 1;
                    
                    if (segment.effect === 'gltfAnimation') {
                        activeGltfSegments.push({ segment: segment, progress: progress });
                    } else if (segment.effect === 'stop') {
                        hasStopEffect = true;
                    }
                    activeTransformSegments.push({ segment: segment, progress: progress });
                }
            });

            if (activeTransformSegments.length > 0) {
                 activeTransformSegments.forEach(activeSegment => {
                    const segmentEffect = calculateTimelineSegmentEffect(activeSegment.segment, activeSegment.progress);
                    
                    positionOffset.x += segmentEffect.position.x;
                    positionOffset.y += segmentEffect.position.y;
                    positionOffset.z += segmentEffect.position.z;

                    rotationOffset.x += segmentEffect.rotation.x;
                    rotationOffset.y += segmentEffect.rotation.y;
                    rotationOffset.z += segmentEffect.rotation.z;

                    scaleMultiplier.x *= segmentEffect.scale.x;
                    scaleMultiplier.y *= segmentEffect.scale.y;
                    scaleMultiplier.z *= segmentEffect.scale.z;

                    opacityMultiplier *= segmentEffect.opacity;
                });
            }

            // Calculate final position based on layer type
            let finalPosAR;
            if (layerType === 'gltf') {
                // GLTF: originalPos is already in AR coordinates, apply offsets directly
                finalPosAR = {
                    x: originalPos.x + positionOffset.x,
                    y: originalPos.y + positionOffset.y,
                    z: originalPos.z + positionOffset.z
                };
            } else {
                // Images: originalPos is in Three.js coordinates, transform to AR coordinates first
                const transformedPos = {
                    x: originalPos.x,      // X-axis remains unchanged
                    y: originalPos.y,      // Y-axis remains unchanged 
                    z: originalPos.z      // Z-axis inverted for AR
                };
                finalPosAR = {
                    x: transformedPos.x + positionOffset.x,
                    y: transformedPos.y + positionOffset.y,
                    z: transformedPos.z + positionOffset.z
                };
            }
            
            const finalRot = {
                x: originalRot.x + rotationOffset.x,
                y: originalRot.y + rotationOffset.y,
                z: originalRot.z + rotationOffset.z
            };
            const finalScale = {
                x: originalScale.x * scaleMultiplier.x,
                y: originalScale.y * scaleMultiplier.y,
                z: originalScale.z * scaleMultiplier.z
            };
            let finalOpacity = originalOpacity * opacityMultiplier;
            activeTransformSegments.forEach(s => {
                 if (s.segment.parameters.startOpacity !== undefined || s.segment.parameters.endOpacity !== undefined) {
                    const segmentEffect = calculateTimelineSegmentEffect(s.segment, s.progress);
                    finalOpacity = segmentEffect.opacity; 
                 }
            });

            if (layerType === 'gltf') {
                if (hasStopEffect) {
                    // Stop effect: freeze all GLTF animations at current frame
                    freezeGltfAnimations(element);
                } else if (activeGltfSegments.length > 0) {
                    applyGltfAnimationEffects(element, activeGltfSegments);
                } else {
                    stopAllGltfAnimations(element);
                }
            }

            // No coordinate transformation needed - already in AR coordinates
            element.setAttribute('position', finalPosAR.x.toFixed(3) + ' ' + finalPosAR.y.toFixed(3) + ' ' + finalPosAR.z.toFixed(3));
            element.setAttribute('rotation', (finalRot.x * 180 / Math.PI).toFixed(2) + ' ' + (finalRot.y * 180 / Math.PI).toFixed(2) + ' ' + (finalRot.z * 180 / Math.PI).toFixed(2));

            if (layerType === 'gltf') {
                element.setAttribute('scale', finalScale.x.toFixed(4) + ' ' + finalScale.y.toFixed(4) + ' ' + finalScale.z.toFixed(4));
                 const model = element.getObject3D('mesh');
                 if (model) {
                     model.traverse(function (child) {
                         if (child.isMesh && child.material) {
                            const materials = Array.isArray(child.material) ? child.material : [child.material];
                            materials.forEach(material => {
                                material.transparent = true;
                                material.opacity = finalOpacity;
                                material.needsUpdate = true;
                            });
                         }
                     });
                 }

            } else { 
                scaleARElement(element, finalScale.x);
                element.setAttribute('material', 'transparent: true; opacity: ' + finalOpacity.toFixed(3) + '; side: double; alphaTest: 0.1');
            }
        });

        // Process audio timeline effects
        if (timelineData.audioTracks) {
            timelineData.audioTracks.forEach(function(timelineAudioTrack) {
                if (!timelineAudioTrack.visible || !timelineAudioTrack.timeRanges) return;
                
                const audioTrack = audioTracks.find(track => track.id === timelineAudioTrack.id);
                if (!audioTrack || !audioTrack.audio) return;

                let activeAudioSegments = [];
                
                timelineAudioTrack.timeRanges.forEach(function(segment) {
                    if (currentTime >= segment.startTime && currentTime <= segment.endTime) {
                        const progress = (segment.endTime - segment.startTime) > 0 ? 
                            (currentTime - segment.startTime) / (segment.endTime - segment.startTime) : 1;
                        activeAudioSegments.push({ segment: segment, progress: progress });
                    }
                });

                // Apply audio effects from timeline segments
                if (activeAudioSegments.length > 0) {
                    activeAudioSegments.forEach(activeSegment => {
                        const segmentEffect = calculateAudioSegmentEffect(activeSegment.segment, activeSegment.progress);
                        applyAudioEffect(audioTrack, segmentEffect);
                    });
                } else {
                    // Reset to default audio properties when no active segments
                    resetAudioToDefaults(audioTrack);
                }
            });
        }
    }

  
    function calculateTimelineSegmentEffect(segment, progress) {
        const params = segment.parameters || {};

        let easedProgress;
        switch (params.easingFunction || 'easeInOut') {
            case 'easeIn':
                easedProgress = progress * progress;
                break;
            case 'easeOut':
                easedProgress = 1 - Math.pow(1 - progress, 2);
                break;
            case 'easeInOut':
                easedProgress = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
                break;
            default: 
                easedProgress = progress;
        }

        let effectPosition = { x: 0, y: 0, z: 0 };
        let effectRotation = { x: 0, y: 0, z: 0 };
        let effectScale = { x: 1, y: 1, z: 1 };
        let effectOpacity = 1;

        const hasCustomPosition = params.startPosition !== undefined || params.endPosition !== undefined;
        const hasCustomRotation = params.startRotation !== undefined || params.endRotation !== undefined;
        const hasCustomScale = params.startScale !== undefined || params.endScale !== undefined;
        const hasCustomOpacity = params.startOpacity !== undefined || params.endOpacity !== undefined;

        if (hasCustomPosition) {
            const startX = params.startPosition?.x || 0;
            const startY = params.startPosition?.y || 0;
            const startZ = params.startPosition?.z || 0;
            const endX = params.endPosition?.x ?? startX;
            const endY = params.endPosition?.y ?? startY;
            const endZ = params.endPosition?.z ?? startZ;

            effectPosition.x = startX + (endX - startX) * easedProgress;
            effectPosition.y = startY + (endY - startY) * easedProgress;
            effectPosition.z = startZ + (endZ - startZ) * easedProgress;
        }

        if (hasCustomRotation) {
            const startRotX = params.startRotation?.x || 0;
            const startRotY = params.startRotation?.y || 0;
            const startRotZ = params.startRotation?.z || 0;
            const endRotX = params.endRotation?.x ?? startRotX;
            const endRotY = params.endRotation?.y ?? startRotY;
            const endRotZ = params.endRotation?.z ?? startRotZ;

            effectRotation.x = (startRotX + (endRotX - startRotX) * easedProgress) * Math.PI / 180;
            effectRotation.y = (startRotY + (endRotY - startRotY) * easedProgress) * Math.PI / 180;
            effectRotation.z = (startRotZ + (endRotZ - startRotZ) * easedProgress) * Math.PI / 180;
        }

        if (hasCustomScale) {
            const startScale = params.startScale ?? 1;
            const endScale = params.endScale ?? startScale;
            const scaleValue = startScale + (endScale - startScale) * easedProgress;
            effectScale = { x: scaleValue, y: scaleValue, z: scaleValue };
        }

        if (hasCustomOpacity) {
            const startOpacity = params.startOpacity ?? 1;
            const endOpacity = params.endOpacity ?? startOpacity;
            effectOpacity = startOpacity + (endOpacity - startOpacity) * easedProgress;
           
        }
        
        switch (segment.effect) {
            case 'swingToTarget':
                const swingAmplitude = (1 - easedProgress) * (params.swingRange || 90);
                const swingAngle = Math.sin(progress * (params.swingFreq || 8) * Math.PI) * swingAmplitude;
                effectRotation.z += (swingAngle * Math.PI / 180);
                effectPosition.x += (params.swingTargetX || 2) * easedProgress;
                break;

            case 'zigzagToTarget':
                const zigzagAmplitude = (1 - easedProgress) * (params.zigzagAmp || 2);
                const zigzagOffset = Math.sin(progress * (params.zigzagFreq || 6) * Math.PI) * zigzagAmplitude;
                effectPosition.x += (params.zigzagTargetX || 2) * easedProgress + zigzagOffset;
                effectPosition.y += (params.zigzagTargetY || 2) * easedProgress;
                break;

            case 'pendulumMove':
                const pendulumAngle = Math.sin(progress * Math.PI * 2 * (params.pendulumSpeed || 2)) * (params.pendulumRange || 60);
                effectRotation.z += (pendulumAngle * Math.PI / 180);
                break;

            case 'waveToTarget':
                const waveY = Math.sin(progress * (params.waveFreq || 4) * Math.PI) * (params.waveAmp || 1.5) * (1 - easedProgress);
                effectPosition.y += waveY;
                effectPosition.x += (params.waveTargetX || 2) * easedProgress;
                effectPosition.y += (params.waveTargetY || 2) * easedProgress;
                effectRotation.z += (waveY * 0.2);
                break;
            
            case 'bounce':
                 const bounceHeight = params.bounceHeight || 2;
                 const bounceFreq = params.bounceFreq || 4;
                 const bounceAmount = Math.abs(Math.sin(progress * Math.PI * bounceFreq)) * bounceHeight;
                 if (params.bounceType === 'horizontal') {
                    effectPosition.x += bounceAmount;
                 } else {
                    effectPosition.y += bounceAmount;
                 }
                break;

            case 'spiral':
                const spiralRadius = (params.spiralRadius || 3) * (1 - easedProgress);
                const spiralRotations = params.spiralRotations || 6;
                const spiralDirection = params.spiralDirection === 'counterclockwise' ? -1 : 1;
                const spiralAngle = progress * Math.PI * 2 * spiralRotations * spiralDirection;
                effectPosition.x += spiralRadius * Math.cos(spiralAngle);
                effectPosition.y += spiralRadius * Math.sin(spiralAngle);
                break;

            case 'elasticMove':
                const elasticStrength = params.elasticStrength || 1.5;
                const scaleElastic = 1 + Math.sin(progress * 10 * Math.PI) * 0.1 * elasticStrength * (1 - progress);
                effectScale.x *= scaleElastic;
                effectScale.y *= scaleElastic;
                const elasticProgress = 1 - Math.pow(1 - progress, 3); 
                effectPosition.x += (params.elasticTargetX || 2) * elasticProgress;
                effectPosition.y += (params.elasticTargetY || 2) * elasticProgress;
                break;

            case 'shake':
                const shakeIntensity = params.shakeIntensity || 1;
                const shakeFrequency = params.shakeFrequency || 20;
                const time = globalTimeline.currentTime;
                
                const shakeX = Math.sin(time * shakeFrequency) * shakeIntensity * 0.05;
                const shakeY = Math.cos(time * shakeFrequency * 1.2) * shakeIntensity * 0.05;
                
                if (params.shakeDirection === 'horizontal' || params.shakeDirection === 'both') {
                    effectPosition.x += shakeX;
                }
                if (params.shakeDirection === 'vertical' || params.shakeDirection === 'both') {
                    effectPosition.y += shakeY;
                }
                break;

            case 'stop':
                break;
            
        }

        return {
            position: effectPosition,
            rotation: effectRotation,
            scale: effectScale,
            opacity: effectOpacity
        };
    }

    // GLTF Animation control functions for timeline segments
    function applyGltfAnimationEffects(element, activeSegments) {
        if (!activeSegments || activeSegments.length === 0) return;

        const { segment, progress } = activeSegments[0];
        const params = segment.parameters || {};
        
        const animationIndex = params.gltfAnimationIndex || 0;
        const animationSpeed = params.gltfAnimationSpeed || 1;
        const shouldLoop = params.gltfAnimationLoop !== false;
        
        const segmentDuration = segment.endTime - segment.startTime;
        
        const model = element.getObject3D('mesh');
        if (!model || !model.animations || model.animations.length === 0) {
            return;
        }
        
        if (animationIndex >= model.animations.length) {
            return;
        }
        
        const clip = model.animations[animationIndex];
        
        let mixerData = gltfMixers.find(m => m.elementId === element.id);
        if (!mixerData) {
            const mixer = new THREE.AnimationMixer(model);
            mixerData = { 
                mixer: mixer, 
                elementId: element.id, 
                actions: {},
            };
            gltfMixers.push(mixerData);
        }
        
        Object.keys(mixerData.actions).forEach(key => {
            const actionIndexNum = parseInt(key);
            if (actionIndexNum !== animationIndex) {
                const action = mixerData.actions[key];
                if (action.isRunning()) {
                    action.fadeOut(0.1);
                }
            }
        });
        
        // Get or create action for this animation
        if (!mixerData.actions[animationIndex]) {
            const action = mixerData.mixer.clipAction(clip);
            action.setLoop(shouldLoop ? THREE.LoopRepeat : THREE.LoopOnce);
            action.clampWhenFinished = true;
            mixerData.actions[animationIndex] = action;
        }
        
        const action = mixerData.actions[animationIndex];
        
        // Calculate animation time based on progress
        let animationTime;
        
        if (shouldLoop) {
            const timeInSegment = progress * segmentDuration;
            const scaledTime = timeInSegment * animationSpeed;
            animationTime = scaledTime % clip.duration;
        } else {
            const effectiveDuration = segmentDuration / animationSpeed;
            const timeInSegment = progress * effectiveDuration;
            animationTime = Math.min(timeInSegment, clip.duration);
        }

        // Reset and play if not already running for this clip
        if (!action.isRunning()) {
            action.reset().play();
            action.fadeIn(0.1);
        }

        // Set the time of the animation
        action.time = animationTime;
        action.timeScale = animationSpeed;
        action.weight = 1.0;
    }

    function stopAllGltfAnimations(element) {
        const mixerData = gltfMixers.find(m => m.elementId === element.id);
        if (!mixerData) return;
        
        Object.values(mixerData.actions).forEach(action => {
            if (action.isRunning()) {
                 action.fadeOut(0.2);
            }
        });
    }

    function freezeGltfAnimations(element) {
        const mixerData = gltfMixers.find(m => m.elementId === element.id);
        if (!mixerData) return;
        
        Object.values(mixerData.actions).forEach(action => {
            if (action.isRunning()) {
                // Store the current time before freezing
                const currentTime = action.time;
                
                // Pause the animation (don't reset it)
                action.paused = true;
                action.enabled = false;
                action.timeScale = 0; // Stop time progression
                
                // Keep the animation at its current frame
                action.time = currentTime;
                
                console.log('Froze GLTF animation at time ' + currentTime.toFixed(2) + 's');
            }
        });
        
        // Update the mixer one final time to apply the frozen state
        if (mixerData.mixer) {
            mixerData.mixer.update(0);
        }
    }

    // Audio timeline effect functions
    function calculateAudioSegmentEffect(segment, progress) {
        const params = segment.parameters || {};

        let easedProgress;
        switch (params.easingFunction || 'linear') {
            case 'easeIn':
                easedProgress = progress * progress;
                break;
            case 'easeOut':
                easedProgress = 1 - Math.pow(1 - progress, 2);
                break;
            case 'easeInOut':
                easedProgress = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
                break;
            default: 
                easedProgress = progress;
        }

        let effectVolume = 1;
        let effectPlaybackRate = 1;

        // Volume effects
        if (params.startVolume !== undefined || params.endVolume !== undefined) {
            const startVolume = params.startVolume ?? 1;
            const endVolume = params.endVolume ?? startVolume;
            effectVolume = startVolume + (endVolume - startVolume) * easedProgress;
        }

        // Playback rate effects (speed)
        if (params.startPlaybackRate !== undefined || params.endPlaybackRate !== undefined) {
            const startRate = params.startPlaybackRate ?? 1;
            const endRate = params.endPlaybackRate ?? startRate;
            effectPlaybackRate = startRate + (endRate - startRate) * easedProgress;
        }

        // Apply specific audio effects
        switch (segment.effect) {
            case 'fadeIn':
                effectVolume = progress;
                break;
            case 'fadeOut':
                effectVolume = 1 - progress;
                break;
            case 'speedUp':
                effectPlaybackRate = 1 + progress * (params.speedMultiplier || 1);
                break;
            case 'slowDown':
                effectPlaybackRate = 1 - progress * (params.slowMultiplier || 0.5);
                break;
            case 'volumePulse':
                const pulseFreq = params.pulseFrequency || 2;
                const pulseAmp = params.pulseAmplitude || 0.5;
                const baseVolume = params.baseVolume || 0.5;
                effectVolume = baseVolume + Math.sin(progress * pulseFreq * Math.PI * 2) * pulseAmp;
                break;
        }

        return {
            volume: Math.max(0, Math.min(1, effectVolume)),
            playbackRate: Math.max(0.1, Math.min(4, effectPlaybackRate))
        };
    }

    function applyAudioEffect(audioTrack, effect) {
        if (!audioTrack || !audioTrack.audio) return;

        // Apply volume with smooth transition
        if (effect.volume !== undefined) {
            audioTrack.audio.volume = effect.volume;
        }

        // Apply playback rate with smooth transition
        if (effect.playbackRate !== undefined && audioTrack.audio.playbackRate !== undefined) {
            audioTrack.audio.playbackRate = effect.playbackRate;
        }
    }

    function resetAudioToDefaults(audioTrack) {
        if (!audioTrack || !audioTrack.audio) return;
        
        // Reset to original volume
        audioTrack.audio.volume = audioTrack.originalVolume || audioTrack.volume || 0.8;
        
        // Reset playback rate
        if (audioTrack.audio.playbackRate !== undefined) {
            audioTrack.audio.playbackRate = audioTrack.originalPlaybackRate || 1.0;
        }
    }

    // Initialize audio tracks from HTML audio elements
    function initializeAudioTracks() {
        audioTracks = [];`;

    // Generate audio track initialization if audioTracks exist
    if (typeof audioTracks !== 'undefined' && audioTracks.length > 0) {
        audioTracks.forEach(track => {
            const safeFileName = sanitizeFileName(track.name);
            htmlContent += `
        audioTracks.push({
            id: "${track.id}",
            name: "${track.name}",
            audio: document.getElementById("audio-${track.id}"),
            playOrder: ${track.playOrder},
            startTime: ${track.startTime},
            endTime: ${track.endTime || track.startTime + (track.duration || 0)},
            duration: ${track.duration || 0},
            timelineActive: false,
            currentSegmentId: null,
            segmentAudioStart: null,
            segmentAudioEnd: null,
            segmentAudioDuration: null,
            volume: ${track.audio ? track.audio.volume : 0.8},
            originalVolume: ${track.audio ? track.audio.volume : 0.8},
            originalPlaybackRate: 1.0,
            isPlaying: false
        });`;
        });
    }

    htmlContent += `
        
        // Set audio properties and calculate timeline duration
        let maxAudioEndTime = 0;
        audioTracks.forEach(track => {
            if (track.audio) {
                const clampedVolume = Math.max(0, Math.min(1, track.volume || 1));
                track.audio.volume = clampedVolume;
                track.audio.loop = false; // We handle looping manually for segments
                
                // Add event listener for audio ending to handle segment looping
                track.audio.addEventListener('ended', function() {
                    if (track.timelineActive && track.currentSegmentId && track.segmentAudioStart !== null) {
                        // Loop back to the start of the audio segment
                        track.audio.currentTime = track.segmentAudioStart;
                        track.audio.play().catch(e => console.log('Audio segment auto-loop failed:', e));
                    }
                });
                
                // Add event listener to check for reaching segment end during playback
                track.audio.addEventListener('timeupdate', function() {
                    if (track.timelineActive && track.currentSegmentId && track.segmentAudioEnd !== null) {
                        if (track.audio.currentTime >= track.segmentAudioEnd) {
                            // Loop back to the start of the audio segment
                            track.audio.currentTime = track.segmentAudioStart || 0;
                        }
                    }
                });
            }
            if (track.endTime > maxAudioEndTime) {
                maxAudioEndTime = track.endTime;
            }
        });
        
        // The final timeline duration is the max of audio and animation times
        globalTimeline.duration = Math.max(globalTimeline.duration, maxAudioEndTime);
    }

    // Function to properly scale elements in AR.js
    function scaleARElement(element, scaleValue) {
        const baseSize = parseFloat(element.getAttribute('data-base-size')) || 2;
        const aspect = parseFloat(element.getAttribute('data-image-aspect')) || 1;
        
        const newWidth = baseSize * aspect * scaleValue;
        const newHeight = baseSize * scaleValue;
        
        element.setAttribute('width', newWidth);
        element.setAttribute('height', newHeight);
    }
    
    // Play timeline (Adobe AE style)
    function playTimeline() {
        if (globalTimeline.isPlaying) {
            stopTimeline();
            return;
        }
        
        globalTimeline.isPlaying = true;
        globalTimeline.startTime = performance.now() - (globalTimeline.currentTime * 1000);
        
        updateTimeline();
    }

    // Stop timeline
    function stopTimeline() {
        globalTimeline.isPlaying = false;
        
        if (globalTimeline.animationId) {
            cancelAnimationFrame(globalTimeline.animationId);
            globalTimeline.animationId = null;
        }
        
        // Stop all tracks
        audioTracks.forEach(track => {
            if (track.audio) {
                track.audio.pause();
            }
            track.timelineActive = false;
            track.currentSegmentId = null;
            track.segmentAudioStart = null;
            track.segmentAudioEnd = null;
            track.segmentAudioDuration = null;
        });
    }

    // Reset timeline to the beginning
    function resetTimeline() {
        stopTimeline();
        globalTimeline.currentTime = 0;
        audioTracks.forEach(track => {
            if (track.audio) {
                 track.audio.currentTime = 0;
            }
            track.currentSegmentId = null;
            track.segmentAudioStart = null;
            track.segmentAudioEnd = null;
            track.segmentAudioDuration = null;
        });
        applyTimelineEffects(0);
    }

    // Update timeline (main timeline loop)
    function updateTimeline() {
        if (!globalTimeline.isPlaying) return;
        
        const now = performance.now();
        let elapsed = (now - globalTimeline.startTime) / 1000;
        
        if (elapsed >= globalTimeline.duration) {
            if (globalTimeline.loop) {
                elapsed = elapsed % globalTimeline.duration;
                globalTimeline.startTime = now - (elapsed * 1000);
                
                 // Reset audio tracks for looping
                audioTracks.forEach(track => {
                    if (track.audio) {
                        track.audio.pause();
                        track.audio.currentTime = 0;
                    }
                    track.timelineActive = false;
                    track.currentSegmentId = null;
                    track.segmentAudioStart = null;
                    track.segmentAudioEnd = null;
                    track.segmentAudioDuration = null;
                });
            } else {
                resetTimeline();
                return;
            }
        }
        globalTimeline.currentTime = elapsed;

        const deltaTime = (now - (globalTimeline.lastUpdateTime || now)) / 1000;
        globalTimeline.lastUpdateTime = now;

        updateGLTFAnimations(deltaTime);
        
        // Apply timeline animation effects
        applyTimelineEffects(globalTimeline.currentTime);

        // --- CORRECTED AUDIO LOGIC START ---
        // Update audio tracks with timeline segment support
        audioTracks.forEach(function(track) {
            if (!track.audio) return;

            const timelineAudioTrack = timelineData?.audioTracks?.find(t => t.id === track.id);
            const isTimelineManaged = timelineAudioTrack && timelineAudioTrack.timeRanges && timelineAudioTrack.timeRanges.length > 0;

            if (isTimelineManaged) {
                // Logic for tracks controlled by the timeline editor
                const activeAudioSegment = timelineAudioTrack.timeRanges.find(segment =>
                    globalTimeline.currentTime >= segment.startTime && globalTimeline.currentTime < segment.endTime
                );

                if (activeAudioSegment) {
                    // An audio segment should be active
                    if (!track.timelineActive || track.currentSegmentId !== activeAudioSegment.id) {
                        // Starting a new segment
                        track.timelineActive = true;
                        track.currentSegmentId = activeAudioSegment.id;

                        const audioStartTime = activeAudioSegment.parameters?.audioStartTime || 0;
                        const audioEndTime = activeAudioSegment.parameters?.audioEndTime || track.duration || 0;

                        track.audio.currentTime = audioStartTime;
                        track.segmentAudioStart = audioStartTime;
                        track.segmentAudioEnd = audioEndTime;

                        if (track.audio.paused) {
                            track.audio.play().catch(e => console.log('Audio segment play failed:', e));
                        }
                    } else {
                        // Continue playing current segment, check for loop
                        const audioStart = track.segmentAudioStart || 0;
                        const audioEnd = track.segmentAudioEnd || track.duration || 0;
                        if (track.audio.currentTime >= audioEnd || track.audio.ended) {
                            track.audio.currentTime = audioStart;
                            if (track.audio.paused) {
                                track.audio.play().catch(e => console.log('Audio segment loop play failed:', e));
                            }
                        }
                    }
                } else {
                    // No active audio segment, so explicitly pause the audio
                    if (track.timelineActive) {
                        track.timelineActive = false;
                        track.currentSegmentId = null;
                        track.audio.pause();
                    }
                }
            } else {
                // Fallback logic for tracks NOT controlled by the timeline editor
                const shouldPlay = globalTimeline.currentTime >= track.startTime && globalTimeline.currentTime < track.endTime;

                if (shouldPlay && !track.timelineActive) {
                    track.timelineActive = true;
                    track.currentSegmentId = null; // Not segment based
                    track.audio.currentTime = globalTimeline.currentTime - track.startTime;
                    track.audio.play().catch(e => console.log('Audio play failed:', e));
                } else if (!shouldPlay && track.timelineActive) {
                    track.timelineActive = false;
                    track.audio.pause();
                }
            }
        });
        // --- CORRECTED AUDIO LOGIC END ---
        
        globalTimeline.animationId = requestAnimationFrame(updateTimeline);
    }

    // Call initialization when page loads
    window.addEventListener('load', function() {
        console.log('=== Page Loaded - Initializing Systems ===');
        initializeAudioTracks();
        initializeTimelineData();
        setupMarkerEvents();
    });
    
    // GLTF Animation System - Timeline Based
    let gltfMixers = [];
    
    function initializeGLTFAnimations() {
        console.log('=== Initializing GLTF Animations for Timeline ===');
        const gltfLayers = document.querySelectorAll('[data-layer-type="gltf"]');
        
        gltfLayers.forEach(function(layer) {
            const hasAnimations = layer.getAttribute('data-has-gltf-animations') === 'true';
            if (hasAnimations && !gltfMixers.some(m => m.elementId === layer.id)) {
                 layer.addEventListener('model-loaded', function() {
                             const layerType = element.getAttribute('data-layer-type');
                    const model = layer.getObject3D('mesh');
                    if (model && model.animations && model.animations.length > 0) {
                        const mixer = new THREE.AnimationMixer(model);
                        const mixerData = {
                            mixer: mixer,
                            elementId: layer.id,
                            actions: {} 
                        };
                         // Pre-create actions
                        model.animations.forEach((clip, index) => {
                           mixerData.actions[index] = mixer.clipAction(clip);
                        });
                        gltfMixers.push(mixerData);
                    }
                }, { once: true });
            }
        });
    }

    function updateGLTFAnimations(deltaTime) {
        // Update all mixers based on timeline-controlled actions
        for (const mixerData of gltfMixers) {
            if (mixerData.mixer) {
                mixerData.mixer.update(deltaTime);
            }
        }
    }
    

    // Marker event handlers
    function setupMarkerEvents() {
        const marker = document.querySelector('a-marker');
        if (!marker) {
            setTimeout(setupMarkerEvents, 1000);
            return;
        }

        marker.addEventListener('markerFound', function() {
            if (markerVisible) return;
            markerVisible = true;
            console.log('=== AR Marker Found ===');
            initializeGLTFAnimations();
            resetTimeline();
            playTimeline();
        });

        marker.addEventListener('markerLost', function() {
            if (!markerVisible) return;
            markerVisible = false;
            console.log('=== AR Marker Lost ===');
            resetTimeline();
        });

         // Spacebar to toggle for testing without a marker
        document.addEventListener('keydown', function(event) {
            if (event.code === 'Space') {
                event.preventDefault();
                if (globalTimeline.isPlaying) {
                    stopTimeline();
                } else {
                    playTimeline();
                }
            }
        });
    }
        
    <\/script>
</body>
</html>`;

    return htmlContent;
}