let scene, camera, renderer;
let imageLayers = [];
let selectedLayer = null;
let layerCounter = 0;
let backgroundAudio = null;
let audioTracks = [];
// Expose audioTracks globally for timeline editor access
window.audioTracks = audioTracks;
let clock;

let sequentialPlayback = {
    isPlaying: false,
    currentIndex: 0,
    tracks: []
};

let backgroundMusic = {
    trackId: null,
    isPlaying: false,
    originalVolume: 0.8,
    fadeVolume: 0.3
};



function updateBackgroundColor() {
    const color = document.getElementById('bgColor').value;
    scene.background = new THREE.Color(color);
}


function saveCurrentLayerSettings() {
    if (!selectedLayer) return;

    selectedLayer.loopAnimation = document.getElementById('loopAnimation').checked;
    selectedLayer.enableCustomAnimation = document.getElementById('enableCustomAnimation').checked;
    selectedLayer.specialEffect = document.getElementById('specialEffect').value;
    selectedLayer.animationSpeed = parseFloat(document.getElementById('animationSpeed').value);
    selectedLayer.animationDuration = parseFloat(document.getElementById('animationDuration').value);
}

async function exportAsAR() {
    // Prevent multiple simultaneous exports
    if (window.isExportingAR) {
        console.log('Export already in progress, please wait...');
        return;
    }

    window.isExportingAR = true;

    try {
        const name = (document.getElementById('projectName').value || 'AR_Project').trim();
        const zip = new JSZip();

        zip.file(name + '.html', generateHTMLContent());

        const imageFiles = zip.folder('images');
        const modelFiles = zip.folder('models');

        for (const layer of imageLayers) {
            if (layer.type === 'gltf') {
                // Handle GLTF/GLB files
                if (layer.originalFile) {
                    modelFiles.file(layer.name, layer.originalFile);
                }
            } else if (layer.texture && layer.texture.image && layer.texture.image.src) {
                // Handle image files
                const img = layer.texture.image;
                const canvas = document.createElement('canvas');
                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const imgBlob = await new Promise(resolve => {
                    canvas.toBlob(resolve, 'image/png');
                });
                imageFiles.file(layer.name, imgBlob);
            }
        }

        if (backgroundAudio) {
            const audioFiles = zip.folder('audio');
            audioFiles.file(backgroundAudio.fileName, backgroundAudio.blob);
        }

        if (typeof audioTracks !== 'undefined' && audioTracks.length > 0) {
            const audioFiles = zip.folder('audio');

            for (const track of audioTracks) {
                try {
                    // Get the most complete track data, preferring timeline editor data if available
                    let trackToExport = track;
                    if (typeof timelineEditor !== 'undefined' && timelineEditor) {
                        const timelineState = timelineEditor.getState();
                        const timelineTrack = timelineState.audioTracks.find(t => t.id === track.id);
                        if (timelineTrack && timelineTrack.segments) {
                            // Use timeline track which has segments data
                            trackToExport = { ...track, segments: timelineTrack.segments };
                        }
                    }

                    const audioBlob = await getAudioBlobFromElement(trackToExport.audio);
                    if (audioBlob) {
                        const safeFileName = sanitizeFileName(track.name);
                        const fileName = `${safeFileName}.mp3`;
                        audioFiles.file(fileName, audioBlob);
                    }
                } catch (error) {
                    console.log(`Failed to export audio track ${track.name}:`, error);
                }
            }

        }

        let url = document.getElementById('websiteUrl').value.trim();
        if (!url) {
            url = 'https://example.com';
        }
        if (url) {
            try {
                const qr = qrcode(0, 'M');
                qr.addData(url);
                qr.make();

                const qrCanvas = document.createElement('canvas');
                const size = 512;
                qrCanvas.width = size;
                qrCanvas.height = size;

                const ctx = qrCanvas.getContext('2d');
                const moduleCount = qr.getModuleCount();
                const moduleSize = size / moduleCount;

                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, size, size);

                ctx.fillStyle = '#000000';
                for (let row = 0; row < moduleCount; row++) {
                    for (let col = 0; col < moduleCount; col++) {
                        if (qr.isDark(row, col)) {
                            ctx.fillRect(col * moduleSize, row * moduleSize, moduleSize, moduleSize);
                        }
                    }
                }

                const qrBlob = await new Promise(resolve => {
                    qrCanvas.toBlob(resolve, 'image/png');
                });

                zip.file(name + '-qr-code.png', qrBlob);
            } catch (error) {
            }
        }

        try {
            const projectName = document.getElementById('projectName').value;
            const bgColor = document.getElementById('bgColor').value;
            const websiteUrl = document.getElementById('websiteUrl').value;

            const layersData = [];
            for (const layer of imageLayers) {
                if (layer.type === 'gltf') {
                    // Handle GLTF layers - create a simplified representation with file data
                    let fileData = null;
                    if (layer.originalFile) {
                        // Convert file to base64 for JSON storage
                        const reader = new FileReader();
                        const fileDataPromise = new Promise((resolve) => {
                            reader.onload = () => resolve(reader.result);
                            reader.readAsDataURL(layer.originalFile);
                        });
                        fileData = await fileDataPromise;
                    }

                    const layerData = {
                        id: layer.id,
                        name: layer.name,
                        type: 'gltf',
                        thumbnailUrl: layer.thumbnailUrl,
                        fileData: fileData, // Store file data for JSON export
                        position: layer.Position,
                        rotation: layer.Rotation,
                        scale: layer.Scale,
                        opacity: layer.Opacity,
                        originalPosition: layer.originalPosition,
                        originalRotation: layer.originalRotation,
                        originalScale: layer.originalScale,
                        originalOpacity: layer.originalOpacity,
                        internalScale: layer.internalScale, // Include internal scale factor for proper AR export
                        enableCustomAnimation: layer.enableCustomAnimation,
                        specialEffect: layer.specialEffect,
                        animationSpeed: layer.animationSpeed,
                        animationDuration: layer.animationDuration,
                        loopAnimation: layer.loopAnimation,
                        customAnimation: layer.customAnimation,
                        specialEffectSettings: layer.specialEffectSettings
                    };
                    layersData.push(layerData);
                } else {
                    // Handle image layers
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    const img = layer.texture.image;
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    ctx.drawImage(img, 0, 0);
                    const imageData = canvas.toDataURL('image/png');

                    const currentAspect = img.width / img.height;
                    const savedAspect = layer.aspectRatio || currentAspect;

                    const layerData = {
                        id: layer.id,
                        name: layer.name,
                        type: 'image',
                        imageData: imageData,
                        imageDetails: {
                            width: img.width,
                            height: img.height,
                            naturalWidth: img.naturalWidth,
                            naturalHeight: img.naturalHeight
                        },
                        aspectRatio: savedAspect,

                        position: getCleanTransform(layer.inputPosition, layer.mesh.position),
                        rotation: getCleanTransform(layer.inputRotation, layer.mesh.rotation),
                        scale: getCleanTransform(layer.inputScale, layer.mesh.scale),
                        opacity: getCleanValue(layer.inputOpacity, layer.mesh.material.opacity),

                        originalPosition: getCleanTransform(layer.originalInputPosition, layer.originalPosition),
                        originalRotation: getCleanTransform(layer.originalInputRotation, layer.originalRotation),
                        originalScale: getCleanTransform(layer.originalInputScale, layer.originalScale),
                        originalOpacity: getCleanValue(layer.originalInputOpacity, layer.originalOpacity),

                        inputPosition: layer.inputPosition,
                        inputRotation: layer.inputRotation,
                        inputScale: layer.inputScale,
                        inputOpacity: layer.inputOpacity,
                        originalInputPosition: layer.originalInputPosition,
                        originalInputRotation: layer.originalInputRotation,
                        originalInputScale: layer.originalInputScale,
                        originalInputOpacity: layer.originalInputOpacity,

                        enableCustomAnimation: layer.enableCustomAnimation,
                        specialEffect: layer.specialEffect,
                        animationSpeed: getCleanValue(layer.inputAnimationSpeed, layer.animationSpeed),
                        animationDuration: getCleanValue(layer.inputAnimationDuration, layer.animationDuration),
                        loopAnimation: layer.loopAnimation,

                        customAnimation: {
                            start: {
                                x: getCleanValue(layer.customAnimation.start.inputX, layer.customAnimation.start.x),
                                y: getCleanValue(layer.customAnimation.start.inputY, layer.customAnimation.start.y),
                                z: getCleanValue(layer.customAnimation.start.inputZ, layer.customAnimation.start.z),
                                scale: getCleanValue(layer.customAnimation.start.inputScale, layer.customAnimation.start.scale),
                                opacity: getCleanValue(layer.customAnimation.start.inputOpacity, layer.customAnimation.start.opacity),
                                rotationX: getCleanValue(layer.customAnimation.start.inputRotationX, layer.customAnimation.start.rotationX),
                                rotationY: getCleanValue(layer.customAnimation.start.inputRotationY, layer.customAnimation.start.rotationY),
                                rotationZ: getCleanValue(layer.customAnimation.start.inputRotationZ, layer.customAnimation.start.rotationZ),

                                inputX: layer.customAnimation.start.inputX,
                                inputY: layer.customAnimation.start.inputY,
                                inputZ: layer.customAnimation.start.inputZ,
                                inputScale: layer.customAnimation.start.inputScale,
                                inputOpacity: layer.customAnimation.start.inputOpacity,
                                inputRotationX: layer.customAnimation.start.inputRotationX,
                                inputRotationY: layer.customAnimation.start.inputRotationY,
                                inputRotationZ: layer.customAnimation.start.inputRotationZ
                            },
                            end: {
                                x: getCleanValue(layer.customAnimation.end.inputX, layer.customAnimation.end.x),
                                y: getCleanValue(layer.customAnimation.end.inputY, layer.customAnimation.end.y),
                                z: getCleanValue(layer.customAnimation.end.inputZ, layer.customAnimation.end.z),
                                scale: getCleanValue(layer.customAnimation.end.inputScale, layer.customAnimation.end.scale),
                                opacity: getCleanValue(layer.customAnimation.end.inputOpacity, layer.customAnimation.end.opacity),
                                rotationX: getCleanValue(layer.customAnimation.end.inputRotationX, layer.customAnimation.end.rotationX),
                                rotationY: getCleanValue(layer.customAnimation.end.inputRotationY, layer.customAnimation.end.rotationY),
                                rotationZ: getCleanValue(layer.customAnimation.end.inputRotationZ, layer.customAnimation.end.rotationZ),

                                inputX: layer.customAnimation.end.inputX,
                                inputY: layer.customAnimation.end.inputY,
                                inputZ: layer.customAnimation.end.inputZ,
                                inputScale: layer.customAnimation.end.inputScale,
                                inputOpacity: layer.customAnimation.end.inputOpacity,
                                inputRotationX: layer.customAnimation.end.inputRotationX,
                                inputRotationY: layer.customAnimation.end.inputRotationY,
                                inputRotationZ: layer.customAnimation.end.inputRotationZ
                            }
                        },

                        specialEffectSettings: layer.specialEffectSettings,
                        isAnimating: layer.animation !== null,
                        materialProperties: layer.mesh && layer.mesh.material ? {
                            transparent: layer.mesh.material.transparent,
                            side: layer.mesh.material.side,
                            alphaTest: layer.mesh.material.alphaTest
                        } : null
                    };
                    layersData.push(layerData);
                }
            }

            const audioData = [];
            for (const track of audioTracks) {
                try {
                    // Get the most complete track data, preferring timeline editor data if available
                    let trackToExport = track;
                    if (typeof timelineEditor !== 'undefined' && timelineEditor) {
                        const timelineState = timelineEditor.getState();
                        const timelineTrack = timelineState.audioTracks.find(t => t.id === track.id);
                        if (timelineTrack && timelineTrack.segments) {
                            // Use timeline track which has segments data
                            trackToExport = { ...track, segments: timelineTrack.segments };
                        }
                    }

                    const audioBlob = await getAudioBlobFromElement(trackToExport.audio);
                    const reader = new FileReader();
                    const audioDataUrl = await new Promise((resolve, reject) => {
                        reader.onload = () => resolve(reader.result);
                        reader.onerror = reject;
                        reader.readAsDataURL(audioBlob);
                    });

                    const trackData = {
                    id: trackToExport.id,
                    name: trackToExport.name,
                    audioData: audioDataUrl,
                    startTime: getCleanValue(trackToExport.inputStartTime, trackToExport.startTime),
                    endTime: getCleanValue(trackToExport.inputEndTime, trackToExport.endTime),
                    duration: getCleanValue(trackToExport.inputDuration, trackToExport.duration),
                    timelineActive: trackToExport.timelineActive,
                    inputStartTime: trackToExport.inputStartTime,
                    inputEndTime: trackToExport.inputEndTime,
                    inputDuration: trackToExport.inputDuration,
                    playOrder: trackToExport.playOrder,
                    isBackground: trackToExport.isBackground,
                    volume: getCleanValue(trackToExport.inputVolume, trackToExport.audio.volume),
                    inputVolume: trackToExport.inputVolume,
                    loop: trackToExport.audio.loop,
                    isPlaying: trackToExport.isPlaying,
                    currentTime: trackToExport.audio.currentTime,
                    // Include audio segments for timeline support
                    segments: trackToExport.segments || []
                    };
                    audioData.push(trackData);
                } catch (error) {
                    console.warn(`Failed to export audio track ${track.name}:`, error);
                }
            }

            // Get timeline animation data if timeline editor exists
            let timelineData = null;
            if (typeof timelineEditor !== 'undefined' && timelineEditor && typeof timelineEditor.exportTimelineData === 'function') {
                try {
                    timelineData = timelineEditor.exportTimelineData();
                    console.log('Timeline data exported successfully');
                } catch (error) {
                    console.warn('Failed to export timeline data:', error);
                }
            }

            const modelData = {
                version: "1.2",
                timestamp: new Date().toISOString(),
                projectName: projectName,
                settings: {
                    backgroundColor: bgColor,
                    websiteUrl: websiteUrl,
                    camera: camera ? {
                        position: { x: camera.position.x, y: camera.position.y, z: camera.position.z },
                        rotation: { x: camera.rotation.x, y: camera.rotation.y, z: camera.rotation.z }
                    } : null
                },
                layers: layersData,
                audio: audioData,
                animationTimeline: timelineData,
                globalTimeline: {
                    duration: globalTimeline.duration,
                    loop: globalTimeline.loop,
                    isPlaying: globalTimeline.isPlaying,
                    currentTime: globalTimeline.currentTime
                },
                metadata: {
                    layerCount: imageLayers.length,
                    audioTrackCount: audioTracks.length,
                    timelineSegmentCount: timelineData ? timelineData.totalSegments || 0 : 0,
                    exportedBy: "3D PNG Layer Animator",
                    preservesInputValues: true,
                    hasTimelineAnimation: timelineData !== null
                }
            };

            // Add JSON model data to zip
            const jsonString = JSON.stringify(modelData, null, 2);
            zip.file(name + '_model.json', jsonString);
            console.log('Added JSON model data to AR package');

        } catch (error) {
            console.error('Error adding JSON model data to AR package:', error);
        }

        // Generate and save the zip file
        try {
            const content = await zip.generateAsync({ type: "blob" });
            saveAs(content, name + "_AR_Package.zip");
            console.log(`AR Package exported successfully with JSON: ${name}_AR_Package.zip`);
        } catch (error) {
            console.error('Error generating zip file:', error);
        }

    } catch (error) {
        console.error('Error during AR export:', error);
    } finally {
        // Reset export flag
        window.isExportingAR = false;
    }
}

function sanitizeFileName(fileName) {
    const nameWithoutExt = fileName.replace(/\.[^/.]+$/, '');
    return nameWithoutExt
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .replace(/\s+/g, '_')
        .replace(/_{2,}/g, '_')
        .trim();
}

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});


// Export model to JSON file
function getCleanValue(originalValue, currentValue) {

    if (originalValue !== undefined && originalValue !== null) {
        return originalValue;
    }

    if (typeof currentValue === 'number') {

        const str = currentValue.toString();
        if (str.includes('.') && str.split('.')[1].length > 6) {

            return Math.round(currentValue * 1000000) / 1000000;
        }
    }
    return currentValue;
}

// Helper function to get clean transform values
function getCleanTransform(originalTransform, currentTransform) {
    // Provide default values if currentTransform is null/undefined
    const safeTransform = currentTransform || { x: 0, y: 0, z: 0 };
    return {
        x: getCleanValue(originalTransform?.x, safeTransform.x),
        y: getCleanValue(originalTransform?.y, safeTransform.y),
        z: getCleanValue(originalTransform?.z, safeTransform.z)
    };
}

// Export model to JSON file (PRESERVE INPUT VALUES)
async function exportAsModel() {
    try {
        const projectName = document.getElementById('projectName').value;
        const bgColor = document.getElementById('bgColor').value;
        const websiteUrl = document.getElementById('websiteUrl').value;


        const layersData = [];

        for (const layer of imageLayers) {
            if (layer.type === 'gltf') {
                // Handle GLTF layers - convert file to base64 for JSON storage
                let fileData = null;
                if (layer.originalFile) {
                    try {
                        const reader = new FileReader();
                        const fileDataPromise = new Promise((resolve) => {
                            reader.onload = () => resolve(reader.result);
                            reader.readAsDataURL(layer.originalFile);
                        });
                        fileData = await fileDataPromise;
                    } catch (error) {
                        console.warn(`Failed to convert GLTF file to base64 for layer "${layer.name}":`, error);
                    }
                }

                const layerData = {
                    id: layer.id,
                    name: layer.name,
                    type: 'gltf',
                    thumbnailUrl: layer.thumbnailUrl,
                    fileData: fileData, // Store file data as base64
                    position: layer.Position,
                    rotation: layer.Rotation,
                    scale: layer.Scale,
                    opacity: layer.Opacity,
                    originalPosition: layer.originalPosition,
                    originalRotation: layer.originalRotation,
                    originalScale: layer.originalScale,
                    originalOpacity: layer.originalOpacity,
                    internalScale: layer.internalScale, // Include internal scale factor for proper AR export
                    enableCustomAnimation: layer.enableCustomAnimation,
                    specialEffect: layer.specialEffect,
                    animationSpeed: layer.animationSpeed,
                    animationDuration: layer.animationDuration,
                    loopAnimation: layer.loopAnimation,
                    customAnimation: layer.customAnimation,
                    specialEffectSettings: layer.specialEffectSettings
                };
                layersData.push(layerData);
            } else {
                // Handle image layers
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                const img = layer.texture.image;

                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;
                console.log(img.naturalHeight, img.naturalWidth);
                ctx.drawImage(img, 0, 0);

                const imageData = canvas.toDataURL('image/png');
                console.log(getCleanTransform(layer.inputRotation, layer.mesh.rotation));

                const currentAspect = img.width / img.height;
                const savedAspect = layer.aspectRatio || currentAspect;

                const layerData = {
                    id: layer.id,
                    name: layer.name,
                    type: 'image',
                    imageData: imageData,
                    imageDetails: {
                        width: img.width,
                        height: img.height,
                        naturalWidth: img.naturalWidth,
                        naturalHeight: img.naturalHeight
                    },
                    aspectRatio: savedAspect,

                    position: getCleanTransform(layer.inputPosition, layer.mesh.position),
                    rotation: getCleanTransform(layer.inputRotation, layer.mesh.rotation),
                    scale: getCleanTransform(layer.inputScale, layer.mesh.scale),
                    opacity: getCleanValue(layer.inputOpacity, layer.mesh.material.opacity),

                    originalPosition: getCleanTransform(layer.originalInputPosition, layer.originalPosition),
                    originalRotation: getCleanTransform(layer.originalInputRotation, layer.originalRotation),
                    originalScale: getCleanTransform(layer.originalInputScale, layer.originalScale),
                    originalOpacity: getCleanValue(layer.originalInputOpacity, layer.originalOpacity),

                    inputPosition: layer.inputPosition,
                    inputRotation: layer.inputRotation,
                    inputScale: layer.inputScale,
                    inputOpacity: layer.inputOpacity,
                    originalInputPosition: layer.originalInputPosition,
                    originalInputRotation: layer.originalInputRotation,
                    originalInputScale: layer.originalInputScale,
                    originalInputOpacity: layer.originalInputOpacity,

                    enableCustomAnimation: layer.enableCustomAnimation,
                    specialEffect: layer.specialEffect,
                    animationSpeed: getCleanValue(layer.inputAnimationSpeed, layer.animationSpeed),
                    animationDuration: getCleanValue(layer.inputAnimationDuration, layer.animationDuration),
                    loopAnimation: layer.loopAnimation,

                    customAnimation: {
                        start: {
                            x: getCleanValue(layer.customAnimation.start.inputX, layer.customAnimation.start.x),
                            y: getCleanValue(layer.customAnimation.start.inputY, layer.customAnimation.start.y),
                            z: getCleanValue(layer.customAnimation.start.inputZ, layer.customAnimation.start.z),
                            scale: getCleanValue(layer.customAnimation.start.inputScale, layer.customAnimation.start.scale),
                            opacity: getCleanValue(layer.customAnimation.start.inputOpacity, layer.customAnimation.start.opacity),
                            rotationX: getCleanValue(layer.customAnimation.start.inputRotationX, layer.customAnimation.start.rotationX),
                            rotationY: getCleanValue(layer.customAnimation.start.inputRotationY, layer.customAnimation.start.rotationY),
                            rotationZ: getCleanValue(layer.customAnimation.start.inputRotationZ, layer.customAnimation.start.rotationZ),

                            inputX: layer.customAnimation.start.inputX,
                            inputY: layer.customAnimation.start.inputY,
                            inputZ: layer.customAnimation.start.inputZ,
                            inputScale: layer.customAnimation.start.inputScale,
                            inputOpacity: layer.customAnimation.start.inputOpacity,
                            inputRotationX: layer.customAnimation.start.inputRotationX,
                            inputRotationY: layer.customAnimation.start.inputRotationY,
                            inputRotationZ: layer.customAnimation.start.inputRotationZ
                        },
                        end: {
                            x: getCleanValue(layer.customAnimation.end.inputX, layer.customAnimation.end.x),
                            y: getCleanValue(layer.customAnimation.end.inputY, layer.customAnimation.end.y),
                            z: getCleanValue(layer.customAnimation.end.inputZ, layer.customAnimation.end.z),
                            scale: getCleanValue(layer.customAnimation.end.inputScale, layer.customAnimation.end.scale),
                            opacity: getCleanValue(layer.customAnimation.end.inputOpacity, layer.customAnimation.end.opacity),
                            rotationX: getCleanValue(layer.customAnimation.end.inputRotationX, layer.customAnimation.end.rotationX),
                            rotationY: getCleanValue(layer.customAnimation.end.inputRotationY, layer.customAnimation.end.rotationY),
                            rotationZ: getCleanValue(layer.customAnimation.end.inputRotationZ, layer.customAnimation.end.rotationZ),

                            inputX: layer.customAnimation.end.inputX,
                            inputY: layer.customAnimation.end.inputY,
                            inputZ: layer.customAnimation.end.inputZ,
                            inputScale: layer.customAnimation.end.inputScale,
                            inputOpacity: layer.customAnimation.end.inputOpacity,
                            inputRotationX: layer.customAnimation.end.inputRotationX,
                            inputRotationY: layer.customAnimation.end.inputRotationY,
                            inputRotationZ: layer.customAnimation.end.inputRotationZ
                        }
                    },

                    specialEffectSettings: layer.specialEffectSettings,
                    isAnimating: layer.animation !== null,
                    materialProperties: layer.mesh && layer.mesh.material ? {
                        transparent: layer.mesh.material.transparent,
                        side: layer.mesh.material.side,
                        alphaTest: layer.mesh.material.alphaTest
                    } : null
                };
                layersData.push(layerData);
            }
        }

        const audioData = [];

        console.log(`Export: Found ${audioTracks.length} audio tracks in global audioTracks array`);
        console.log('Global audioTracks:', audioTracks.map(t => ({ id: t.id, name: t.name, segments: t.segments?.length || 0 })));
        
        // Get tracks to export - prefer global audioTracks, fallback to timeline if global is empty
        let tracksToExport = audioTracks;
        if (typeof timelineEditor !== 'undefined' && timelineEditor) {
            const timelineState = timelineEditor.getState();
            console.log(`Export: Found ${timelineState.audioTracks.length} audio tracks in timeline state`);
            console.log('Timeline audioTracks:', timelineState.audioTracks.map(t => ({ id: t.id, name: t.name, segments: t.segments?.length || 0 })));
            
            // If global audioTracks is empty but timeline has tracks, use timeline tracks
            if (audioTracks.length === 0 && timelineState.audioTracks.length > 0) {
                console.log('Using timeline audio tracks as fallback');
                tracksToExport = timelineState.audioTracks;
            }
        }
        
        console.log(`Export: Using ${tracksToExport.length} tracks for export`);

        for (const track of tracksToExport) {
            try {
                // Get the most complete track data, preferring timeline editor data if available
                let trackToExport = track;
                if (typeof timelineEditor !== 'undefined' && timelineEditor) {
                    const timelineState = timelineEditor.getState();
                    const timelineTrack = timelineState.audioTracks.find(t => t.id === track.id);
                    if (timelineTrack && timelineTrack.segments) {
                        // Use timeline track which has segments data
                        trackToExport = { ...track, segments: timelineTrack.segments };
                    }
                }

                const audioBlob = await getAudioBlobFromElement(trackToExport.audio);
                const reader = new FileReader();

                const audioDataUrl = await new Promise((resolve, reject) => {
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(audioBlob);
                });

                const trackData = {
                    id: trackToExport.id,
                    name: trackToExport.name,
                    audioData: audioDataUrl,
                    startTime: getCleanValue(trackToExport.inputStartTime, trackToExport.startTime),
                    endTime: getCleanValue(trackToExport.inputEndTime, trackToExport.endTime),
                    duration: getCleanValue(trackToExport.inputDuration, trackToExport.duration),
                    timelineActive: trackToExport.timelineActive,

                    inputStartTime: trackToExport.inputStartTime,
                    inputEndTime: trackToExport.inputEndTime,
                    inputDuration: trackToExport.inputDuration,

                    playOrder: trackToExport.playOrder,
                    isBackground: trackToExport.isBackground,
                    volume: getCleanValue(trackToExport.inputVolume, trackToExport.audio.volume),
                    inputVolume: trackToExport.inputVolume,
                    loop: trackToExport.audio.loop,
                    isPlaying: trackToExport.isPlaying,
                    currentTime: trackToExport.audio.currentTime,
                    // Include audio segments for timeline support
                    segments: trackToExport.segments || []
                };

                audioData.push(trackData);
            } catch (error) {
                console.warn(`Failed to export audio track ${trackToExport.name}:`, error);
            }
        }

        // Get timeline animation data if timeline editor exists
        let timelineData = null;
        if (typeof timelineEditor !== 'undefined' && timelineEditor && typeof timelineEditor.exportTimelineData === 'function') {
            try {
                timelineData = timelineEditor.exportTimelineData();
                console.log('Timeline data exported successfully');
            } catch (error) {
                console.warn('Failed to export timeline data:', error);
            }
        }

        // Create the complete model data
        const modelData = {
            version: "1.2",
            timestamp: new Date().toISOString(),
            projectName: projectName,
            settings: {
                backgroundColor: bgColor,
                websiteUrl: websiteUrl,
                camera: camera ? {
                    position: {
                        x: camera.position.x,
                        y: camera.position.y,
                        z: camera.position.z
                    },
                    rotation: {
                        x: camera.rotation.x,
                        y: camera.rotation.y,
                        z: camera.rotation.z
                    }
                } : null
            },
            layers: layersData,
            audio: audioData,
            animationTimeline: timelineData,
            globalTimeline: {
                duration: globalTimeline.duration,
                loop: globalTimeline.loop,
                isPlaying: globalTimeline.isPlaying,
                currentTime: globalTimeline.currentTime
            },
            metadata: {
                layerCount: imageLayers.length,
                audioTrackCount: audioTracks.length,
                timelineSegmentCount: timelineData ? timelineData.totalSegments || 0 : 0,
                exportedBy: "3D PNG Layer Animator",
                preservesInputValues: true,
                hasTimelineAnimation: timelineData !== null
            }
        };

        // Convert to JSON and download
        const jsonString = JSON.stringify(modelData, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.download = `${projectName}_model.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        console.log('Model exported successfully with preserved input values');
        alert('Model exported successfully!');

    } catch (error) {
        console.error('Export failed:', error);
        alert('Export failed: ' + error.message);
    }
}

// Load model from JSON file
async function loadModel(modelData) {
    try {
        if (!modelData || !modelData.version || !modelData.layers) {
            throw new Error('Invalid model file format');
        }

        clearAllLayers();
        clearAllAudio();

        if (modelData.projectName) {
            document.getElementById('projectName').value = modelData.projectName;
        }

        if (modelData.settings) {
            if (modelData.settings.backgroundColor) {
                document.getElementById('bgColor').value = modelData.settings.backgroundColor;
                updateBackgroundColor();
            }
            if (modelData.settings.websiteUrl) {
                document.getElementById('websiteUrl').value = modelData.settings.websiteUrl;
            }
            if (modelData.settings.camera && camera) {
                const camPos = modelData.settings.camera.position;
                const camRot = modelData.settings.camera.rotation;
                if (camPos) camera.position.set(camPos.x, camPos.y, camPos.z);
                if (camRot) camera.rotation.set(camRot.x, camRot.y, camRot.z);
            }
        }

        // Restore global timeline settings
        if (modelData.globalTimeline) {
            globalTimeline.loop = modelData.globalTimeline.loop;
            globalTimeline.duration = modelData.globalTimeline.duration;
            const loopCheckbox = document.getElementById('timeline-loop');
            if (loopCheckbox) {
                loopCheckbox.checked = globalTimeline.loop;
            }
        }

        // --- FIX: Await for ALL layers and audio to finish loading before proceeding ---

        // 1. Create promises for all layer loading operations
        console.log(`Starting to load ${modelData.layers.length} layers...`);
        const layerLoadPromises = modelData.layers.map(layerData => loadLayerFromData(layerData));
        
        // 2. Wait for every single layer to be fully loaded and rendered into the scene
        await Promise.all(layerLoadPromises);
        console.log(`SUCCESS: All ${imageLayers.length} layers have been loaded.`);

        // 3. Now that layers are loaded, update the layer counter
        if (imageLayers.length > 0) {
            const maxId = Math.max(...imageLayers.map(layer => layer.id));
            layerCounter = maxId + 1;
        } else {
            layerCounter = 0;
        }
        console.log(`Layer counter set to: ${layerCounter}`);
        
        // 4. Create promises for all audio loading operations
        if (modelData.audio && Array.isArray(modelData.audio)) {
            console.log(`Starting to load ${modelData.audio.length} audio tracks...`);
            const audioLoadPromises = modelData.audio.map(audioData => loadAudioFromData(audioData, true));
            await Promise.all(audioLoadPromises);
            console.log('SUCCESS: All audio data loaded.');
        }

        // 5. With all data ready, synchronize the audio tracks with the timeline editor state
        if (typeof timelineEditor !== 'undefined' && timelineEditor) {
            try {
                console.log('Synchronizing audio tracks with timeline editor...');
                const timelineState = timelineEditor.getState();
                timelineState.audioTracks = []; // Clear existing
                
                audioTracks.forEach(globalTrack => {
                    const timelineTrack = {
                        id: globalTrack.id, name: globalTrack.name, type: 'audio',
                        audio: globalTrack.audio, isPlaying: false, currentSegment: null,
                        startTime: globalTrack.startTime || 0,
                        endTime: globalTrack.endTime || globalTrack.duration || 0,
                        duration: globalTrack.duration, volume: globalTrack.audio?.volume || 0.8,
                        muted: globalTrack.audio?.muted || false, solo: false,
                        segments: globalTrack.segments || [], color: '#FF6B35'
                    };
                    timelineState.audioTracks.push(timelineTrack);
                });
                console.log(`Synchronized ${audioTracks.length} audio tracks with timeline editor.`);
            } catch (error) {
                console.warn('Failed to synchronize audio tracks with timeline:', error);
            }
        }

        // 6. NOW it is safe to import the timeline data, as imageLayers[] is fully populated.
        if (modelData.animationTimeline && typeof timelineEditor !== 'undefined' && timelineEditor && typeof timelineEditor.importTimelineData === 'function') {
            try {
                timelineEditor.importTimelineData(modelData.animationTimeline);
            } catch (error) {
                console.warn('Failed to load animation timeline data:', error);
            }
        }

        // Update main layers list (left panel)
        updateLayersList();
        
        // 7. Finalize the UI
        setTimeout(() => {
            try {
                console.log('Finalizing UI after project load...');

                // --- FIX: Access the timeline state through the timelineEditor object ---
                let hasAnimationSegments = false;
                if (timelineEditor) {
                    const timelineState = timelineEditor.getState();
                    hasAnimationSegments = timelineState.layers.some(layer => layer.timeRanges && layer.timeRanges.length > 0);
                }
                
                const hasAudioSegments = audioTracks.some(track => track.segments && track.segments.length > 0);
                const useAnimationTimeline = hasAnimationSegments || hasAudioSegments;

                if (useAnimationTimeline && typeof switchToAnimationTimeline === 'function') {
                    console.log('Project uses segments. Switching to and refreshing the Animation Timeline.');
                    console.log(`Audio tracks before switch: ${audioTracks.length}`);
                    console.log(`Timeline audio tracks before switch: ${timelineEditor ? timelineEditor.getState().audioTracks.length : 'No timeline editor'}`);
                    
                    switchToAnimationTimeline();
                    
                    if (typeof timelineEditor !== 'undefined' && timelineEditor) {
                        // Ensure audio tracks are synced after timeline switch
                        if (typeof timelineEditor.syncAudioTracksFromGlobal === 'function') {
                            timelineEditor.syncAudioTracksFromGlobal();
                        }
                        
                        const finalState = timelineEditor.getState();
                        console.log(`Timeline audio tracks after switch: ${finalState.audioTracks.length}`);
                        console.log('Final audio tracks in timeline:', finalState.audioTracks.map(t => ({ id: t.id, name: t.name, segments: t.segments?.length || 0 })));
                        
                        timelineEditor.renderLayersList();
                        timelineEditor.renderTimelineBars();
                    }
                } else {
                    const tracksContainer = document.getElementById('audioTracks');
                    if (tracksContainer) {
                        tracksContainer.innerHTML = '';

                        updateTimelineDuration();
                    }
                }
            } catch (error) {
                console.warn('Failed to refresh audio UI after project load:', error);
            }
        }, 500); 

        if (imageLayers.length > 0) {
            selectLayer(imageLayers[0]);
        }

        alert('Model loaded successfully!');

    } catch (error) {
        console.error('Load failed:', error);
        alert('Load failed: ' + error.message);
    }
}
// Helper function to add GLTF layer from saved data
async function loadGltfFromData(layerData) {
    return new Promise(async (resolve, reject) => {
        try {
            const layer = {
                id: layerData.id,
                name: layerData.name,
                type: 'gltf',
                thumbnailUrl: layerData.thumbnailUrl || null,
                Position: layerData.position || { x: 0, y: 0, z: 0 },
                Rotation: layerData.rotation || { x: 0, y: 0, z: 0 },
                Scale: layerData.scale || { x: 1, y: 1, z: 1 },
                Opacity: layerData.opacity !== undefined ? layerData.opacity : 1,
                originalPosition: layerData.originalPosition || { x: 0, y: 0, z: 0 },
                originalRotation: layerData.originalRotation || { x: 0, y: 0, z: 0 },
                originalScale: layerData.originalScale || { x: 1, y: 1, z: 1 },
                originalOpacity: layerData.originalOpacity !== undefined ? layerData.originalOpacity : 1,
                internalScale: layerData.internalScale || 1,
                enableCustomAnimation: layerData.enableCustomAnimation || false,
                specialEffect: layerData.specialEffect || 'none',
                animationSpeed: layerData.animationSpeed || 1,
                animationDuration: layerData.animationDuration || 2,
                loopAnimation: layerData.loopAnimation || false,
                customAnimation: loadCustomAnimationData(layerData.customAnimation),
                specialEffectSettings: layerData.specialEffectSettings,
                mesh: null, 
                model: null,
                gltf: null 
            };

            if (layerData.fileData) {
                try {
                    const response = await fetch(layerData.fileData);
                    const blob = await response.blob();
                    const file = new File([blob], layerData.name, { type: blob.type });
                    layer.originalFile = file;

                    if (typeof loadGltfFromFile === 'function') {
                        await loadGltfModelFromData(layer, file);
                    } else {
                        console.warn('loadGltfFromFile function not available');
                    }
                } catch (error) {
                    console.warn(`Failed to restore GLTF file data for "${layerData.name}":`, error);
                }
            }

            imageLayers.push(layer);
            resolve(layer);

        } catch (error) {
            reject(error);
        }
    });
}

// Helper function to load GLTF model into scene from file data
async function loadGltfModelFromData(layer, file) {
    return new Promise((resolve, reject) => {
        if (typeof gltfLoader === 'undefined' || !gltfLoader) {
            if (typeof initGltfLoader === 'function') {
                console.log('GLTF loader not found, attempting to initialize...');
                if (!initGltfLoader()) {
                    console.error('Failed to initialize GLTF loader');
                    reject(new Error('GLTF loader not available'));
                    return;
                }
            } else {
                console.error('GLTF loader not available. Make sure gltfControls.js is loaded and initialized.');
                reject(new Error('GLTF loader not available'));
                return;
            }
        }

        const reader = new FileReader();

        reader.onload = function (event) {
            const arrayBuffer = event.target.result;

            try {
                gltfLoader.parse(arrayBuffer, '', function (gltf) {
                    const model = gltf.scene;

                    // Center the geometry like AR.js model.geometry.center()
                    if (typeof centerModelGeometry === 'function') {
                        centerModelGeometry(model);
                    }

                    model.position.set(0, 0, 0);
                    model.scale.set(1, 1, 1);

                    const box = new THREE.Box3().setFromObject(model);
                    const size = box.getSize(new THREE.Vector3());

                    let scaleFactor;
                    if (layer.internalScale) {
                        scaleFactor = layer.internalScale;
                        console.log(`Using saved internal scale factor: ${scaleFactor}`);
                    } else {
                        const maxDimension = Math.max(size.x, size.y, size.z);
                        scaleFactor = 1 / maxDimension;
                        console.warn(`internalScale not found in project file. Calculating new factor: ${scaleFactor}`);
                    }

                    model.scale.setScalar(scaleFactor);

                    const modelGroup = new THREE.Group();
                    modelGroup.add(model);

                    const pos = layer.originalPosition || { x: 0, y: 0, z: 0 };
                    const rot = layer.originalRotation || { x: 0, y: 0, z: 0 };
                    const scale = layer.originalScale || { x: 1, y: 1, z: 1 };

                    modelGroup.position.set(pos.x, pos.y, pos.z);
                    modelGroup.rotation.set(
                        rot.x * Math.PI / 180,
                        rot.y * Math.PI / 180,
                        rot.z * Math.PI / 180
                    );
                    modelGroup.scale.set(scale.x, scale.y, scale.z);
                    scene.add(modelGroup);

                    layer.mesh = modelGroup;
                    layer.gltf = gltf;
                    layer.model = model;
                    layer.internalScale = scaleFactor;

                    if (gltf.animations && gltf.animations.length > 0) {
                        const mixer = new THREE.AnimationMixer(model);
                        layer.mixer = mixer;

                        gltf.animations.forEach((clip, index) => {
                            const action = mixer.clipAction(clip);
                            layer[`animation_${index}`] = action;
                            console.log(`Animation clip ${index} restored:`, clip.name);
                        });

                        if (typeof gltfModels !== 'undefined' && Array.isArray(gltfModels)) {
                            gltfModels.push(layer);
                        }

                        console.log(`Animation system restored for GLTF model "${layer.name}" with ${gltf.animations.length} animations`);
                    }

                    console.log(`GLTF model loaded and added to scene for "${layer.name}"`);

                    if (layer.Opacity !== undefined && layer.Opacity !== 1) {
                        if (typeof updateGltfMaterial === 'function') {
                            updateGltfMaterial(layer);
                        }
                    }

                    if (typeof updateLayersList === 'function') {
                        updateLayersList();
                    }

                    resolve(layer);

                }, function (error) {
                    console.error('Error parsing GLTF/GLB file:', error);
                    reject(error);
                });

            } catch (error) {
                console.error('Error loading GLTF/GLB file:', error);
                reject(error);
            }
        };

        reader.onerror = function (error) {
            console.error('Error reading GLTF/GLB file:', error);
            reject(error);
        };

        reader.readAsArrayBuffer(file);
    });
}

async function loadLayerFromData(layerData) {
    console.log('Loading layer from data:', layerData);
    if (layerData.type === 'gltf') {
        return new Promise((resolve, reject) => {
            try {
                if (typeof loadGltfFromData === 'function') {
                    loadGltfFromData(layerData)
                        .then(layer => resolve(layer))
                        .catch(error => reject(error));
                } else {
                    console.warn('GLTF loader not available, creating placeholder');
                    const layer = {
                        id: layerData.id,
                        name: layerData.name,
                        type: 'gltf',
                        thumbnailUrl: layerData.thumbnailUrl || null,
                        Position: layerData.position || { x: 0, y: 0, z: 0 },
                        Rotation: layerData.rotation || { x: 0, y: 0, z: 0 },
                        Scale: layerData.scale || { x: 1, y: 1, z: 1 },
                        Opacity: layerData.opacity !== undefined ? layerData.opacity : 1,
                        originalPosition: layerData.originalPosition || { x: 0, y: 0, z: 0 },
                        originalRotation: layerData.originalRotation || { x: 0, y: 0, z: 0 },
                        originalScale: layerData.originalScale || { x: 1, y: 1, z: 1 },
                        originalOpacity: layerData.originalOpacity !== undefined ? layerData.originalOpacity : 1,
                        enableCustomAnimation: layerData.enableCustomAnimation || false,
                        specialEffect: layerData.specialEffect || 'none',
                        animationSpeed: layerData.animationSpeed || 1,
                        animationDuration: layerData.animationDuration || 2,
                        loopAnimation: layerData.loopAnimation || false,
                        customAnimation: loadCustomAnimationData(layerData.customAnimation),
                        specialEffectSettings: layerData.specialEffectSettings || {},
                        mesh: null 
                    };
                    imageLayers.push(layer);
                    resolve(layer);
                }
            } catch (error) {
                reject(error);
            }
        });
    } else {
        return new Promise((resolve, reject) => {
            try {
                if (!layerData.imageData) {
                    reject(new Error('Image data not found for image layer'));
                    return;
                }

                const img = new Image();
                img.onload = function () {
                    try {
                        if (layerData.imageDetails) {
                            console.log('Using saved imageDetails:', layerData.imageDetails);
                            Object.defineProperty(img, 'naturalWidth', {
                                value: layerData.imageDetails.width,
                                writable: false
                            });
                            Object.defineProperty(img, 'naturalHeight', {
                                value: layerData.imageDetails.height,
                                writable: false
                            });
                        }

                        const texture = new THREE.Texture(img);
                        texture.needsUpdate = true;

                        const aspect = layerData.aspectRatio || (img.width / img.height);
                        const baseSize = 2;
                        const geometry = new THREE.PlaneGeometry(baseSize * aspect, baseSize);

                        const material = new THREE.MeshBasicMaterial({
                            map: texture,
                            transparent: true,
                            side: THREE.DoubleSide,
                            alphaTest: 0.1
                        });

                        const mesh = new THREE.Mesh(geometry, material);

                        const pos = layerData.position || { x: 0, y: 0, z: 0 };
                        const rot = layerData.rotation || { x: 0, y: 0, z: 0 };
                        const scale = layerData.scale || { x: 1, y: 1, z: 1 };
                        const opacity = layerData.opacity !== undefined ? layerData.opacity : 1;

                        mesh.position.set(pos.x, pos.y, pos.z);
                        mesh.rotation.set(
                            rot.x * Math.PI / 180,
                            rot.y * Math.PI / 180,
                            rot.z * Math.PI / 180
                        );
                        mesh.scale.set(scale.x, scale.y, scale.z);
                        mesh.material.opacity = opacity;

                        scene.add(mesh);

                        const layer = {
                            id: layerData.id,
                            name: layerData.name,
                            type: 'image',
                            mesh: mesh,
                            texture: texture,
                            aspectRatio: layerData.aspectRatio,
                            inputPosition: layerData.inputPosition,
                            inputRotation: layerData.inputRotation,
                            inputScale: layerData.inputScale,
                            inputOpacity: layerData.inputOpacity,
                            originalInputPosition: layerData.originalInputPosition,
                            originalInputRotation: layerData.originalInputRotation,
                            originalInputScale: layerData.originalInputScale,
                            originalInputOpacity: layerData.originalInputOpacity,
                            originalPosition: layerData.originalPosition,
                            originalRotation: layerData.originalRotation,
                            originalScale: layerData.originalScale,
                            originalOpacity: layerData.originalOpacity,
                            enableCustomAnimation: layerData.enableCustomAnimation || false,
                            specialEffect: layerData.specialEffect || 'none',
                            animationSpeed: layerData.animationSpeed || 1,
                            animationDuration: layerData.animationDuration || 2,
                            loopAnimation: layerData.loopAnimation || false,
                            customAnimation: loadCustomAnimationData(layerData.customAnimation),
                            specialEffectSettings: layerData.specialEffectSettings || {},
                            animation: null
                        };

                        imageLayers.push(layer);
                        console.log(`Image layer "${layerData.name}" restored from saved data`);
                        resolve(layer);

                    } catch (error) {
                        reject(error);
                    }
                };

                img.onerror = function () {
                    reject(new Error(`Failed to load image for layer "${layerData.name}"`));
                };

                img.src = layerData.imageData;

            } catch (error) {
                reject(error);
            }
        });
    }
}

function roundToDecimal(value, decimals = 1) {
    return Number(Math.round(parseFloat(value + 'e' + decimals)) + 'e-' + decimals);
}

// Helper function to load custom animation data with backward compatibility
function loadCustomAnimationData(customAnimationData) {
    if (!customAnimationData) {
        return {
            start: {
                x: 0, y: 0, z: 0,
                scale: 1, opacity: 1,
                rotationX: 0, rotationY: 0, rotationZ: 0,
                inputX: 0, inputY: 0, inputZ: 0,
                inputScale: 1, inputOpacity: 1,
                inputRotationX: 0, inputRotationY: 0, inputRotationZ: 0
            },
            end: {
                x: 0, y: 0, z: 0,
                scale: 1, opacity: 1,
                rotationX: 0, rotationY: 0, rotationZ: 0,
                inputX: 0, inputY: 0, inputZ: 0,
                inputScale: 1, inputOpacity: 1,
                inputRotationX: 0, inputRotationY: 0, inputRotationZ: 0
            }
        };
    }

    const start = customAnimationData.start || {};
    const end = customAnimationData.end || {};

    return {
        start: {
            x: start.x || 0,
            y: start.y || 0,
            z: start.z || 0,
            scale: start.scale || 1,
            opacity: start.opacity || 1,
            rotationX: start.rotationX !== undefined ? start.rotationX : (start.rotation ? start.rotation.x || 0 : 0),
            rotationY: start.rotationY !== undefined ? start.rotationY : (start.rotation ? start.rotation.y || 0 : 0),
            rotationZ: start.rotationZ !== undefined ? start.rotationZ : (start.rotation ? start.rotation.z || 0 : 0),
            inputX: start.inputX !== undefined ? start.inputX : start.x || 0,
            inputY: start.inputY !== undefined ? start.inputY : start.y || 0,
            inputZ: start.inputZ !== undefined ? start.inputZ : start.z || 0,
            inputScale: start.inputScale !== undefined ? start.inputScale : start.scale || 1,
            inputOpacity: start.inputOpacity !== undefined ? start.inputOpacity : start.opacity || 1,
            inputRotationX: start.inputRotationX !== undefined ? start.inputRotationX : start.rotationX || 0,
            inputRotationY: start.inputRotationY !== undefined ? start.inputRotationY : start.rotationY || 0,
            inputRotationZ: start.inputRotationZ !== undefined ? start.inputRotationZ : start.rotationZ || 0
        },
        end: {
            x: end.x || 0,
            y: end.y || 0,
            z: end.z || 0,
            scale: end.scale || 1,
            opacity: end.opacity || 1,
            rotationX: end.rotationX !== undefined ? end.rotationX : (end.rotation ? end.rotation.x || 0 : 0),
            rotationY: end.rotationY !== undefined ? end.rotationY : (end.rotation ? end.rotation.y || 0 : 0),
            rotationZ: end.rotationZ !== undefined ? end.rotationZ : (end.rotation ? end.rotation.z || 0 : 0),
            inputX: end.inputX !== undefined ? end.inputX : end.x || 0,
            inputY: end.inputY !== undefined ? end.inputY : end.y || 0,
            inputZ: end.inputZ !== undefined ? end.inputZ : end.z || 0,
            inputScale: end.inputScale !== undefined ? end.inputScale : end.scale || 1,
            inputOpacity: end.inputOpacity !== undefined ? end.inputOpacity : end.opacity || 1,
            inputRotationX: end.inputRotationX !== undefined ? end.inputRotationX : end.rotationX || 0,
            inputRotationY: end.inputRotationY !== undefined ? end.inputRotationY : end.rotationY || 0,
            inputRotationZ: end.inputRotationZ !== undefined ? end.inputRotationZ : end.rotationZ || 0
        }
    };
}

async function loadAudioFromData(audioData, skipUI = false) {
    try {
        if (!audioData.audioData) {
            console.warn(`Skipping audio track ${audioData.name} - no audio data`);
            return;
        }

        const response = await fetch(audioData.audioData);
        const blob = await response.blob();

        const audioElement = new Audio();
        audioElement.src = URL.createObjectURL(blob);
        audioElement.loop = audioData.loop;
        const clampedVolume = Math.max(0, Math.min(1, audioData.volume || 1));
        audioElement.volume = clampedVolume;

        if (audioData.currentTime) {
            audioElement.currentTime = audioData.currentTime;
        }

        const startTime = audioData.startTime ? roundToDecimal(audioData.startTime) : 0;
        const endTime = audioData.endTime ? roundToDecimal(audioData.endTime) : null;
        const duration = audioData.duration ? roundToDecimal(audioData.duration) : null;

        const track = {
            id: audioData.id || 'audio_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            name: audioData.name,
            audio: audioElement,
            isPlaying: false,
            startTime: startTime,
            endTime: endTime,
            duration: duration,
            timelineActive: false,
            playOrder: audioData.playOrder,
            isBackground: audioData.isBackground,
            // Restore audio segments from saved data
            segments: audioData.segments || []
        };

        audioTracks.push(track);


        // Also add to timeline editor if it exists
        if (typeof timelineEditor !== 'undefined' && timelineEditor && typeof timelineEditor.getState === 'function') {
            try {
                const timelineState = timelineEditor.getState();
                const existingTimelineTrack = timelineState.audioTracks.find(t => t.id === track.id);
                
                if (!existingTimelineTrack) {
                    // Add to timeline editor
                    const timelineTrack = {
                        id: track.id,
                        name: track.name,
                        type: 'audio',
                        audio: track.audio,
                        isPlaying: false,
                        currentSegment: null,
                        startTime: track.startTime || 0,
                        endTime: track.endTime || track.duration || 0,
                        duration: track.duration,
                        volume: track.audio?.volume || 0.8,
                        muted: track.audio?.muted || false,
                        solo: false,
                        segments: track.segments || [],
                        color: '#FF6B35'
                    };
                    timelineState.audioTracks.push(timelineTrack);
                    console.log(`Added audio track to timeline editor: ${track.name} with ${track.segments.length} segments`);
                } else {
                    console.log(`Audio track already exists in timeline: ${track.name}`);
                }
            } catch (error) {
                console.warn(`Failed to add audio track to timeline editor: ${error.message}`);
            }
        }

    } catch (error) {
        console.error(`Failed to load audio track ${audioData.name}:`, error);
    }
}

// Helper function to clear all layers
function clearAllLayers() {
    imageLayers.forEach(layer => {
        if (scene) {
            scene.remove(layer.mesh);
        }
        if (layer.animation) {
            layer.animation.stop();
        }
    });

    imageLayers.length = 0;
    selectedLayer = null;

    if (typeof gltfModels !== 'undefined' && Array.isArray(gltfModels)) {
        gltfModels.length = 0;
    }
}

// Helper function to clear all audio
function clearAllAudio() {
    if (typeof stopTimeline === 'function') {
        stopTimeline();
    }

    audioTracks.forEach(track => {
        track.audio.pause();
        URL.revokeObjectURL(track.audio.src);
    });

    audioTracks.length = 0;
    // Ensure window reference stays consistent
    window.audioTracks = audioTracks;
    
    const tracksContainer = document.getElementById('audioTracks');
    if (tracksContainer) {
        tracksContainer.innerHTML = '';
    }
}

// File input handler for loading projects
function handleProjectFileSelect(input) {
    const file = input.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const modelData = JSON.parse(e.target.result);
            loadModel(modelData);
        } catch (error) {
            console.error('Failed to parse project file:', error);
            alert('Invalid project file format');
        }
    };
    reader.readAsText(file);
    input.value = '';
}

// Function to trigger file selection for loading
function loadProjectFromFile() {
    const fileInput = document.getElementById('projectFileInput');
    if (fileInput) {
        fileInput.click();
    } else {
        console.error('Project file input not found');
        alert('Project file input not found. Please check your HTML.');
    }
}

// Debug function to check audio track state
window.debugAudioTracks = function() {
    console.log('=== Audio Track Debug Info ===');
    console.log('Global audioTracks array:', audioTracks.length, audioTracks.map(t => ({ id: t.id, name: t.name, segments: t.segments?.length || 0 })));
    console.log('window.audioTracks:', window.audioTracks ? window.audioTracks.length : 'undefined');
    if (typeof timelineEditor !== 'undefined' && timelineEditor) {
        const state = timelineEditor.getState();
        console.log('Timeline state audioTracks:', state.audioTracks.length, state.audioTracks.map(t => ({ id: t.id, name: t.name, segments: t.segments?.length || 0 })));
    } else {
        console.log('Timeline editor not available');
    }
    console.log('=== End Debug Info ===');
};