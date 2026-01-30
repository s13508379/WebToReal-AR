
function createAnimationTimelineEditor() {
    let state = {
        isPlaying: false,
        currentTime: 0,
        duration: 12,
        loopDuration: 12,
        isLooping: true,
        zoom: 1,
        playhead: null,
        timeRulerCanvas: null,
        animationId: null,
        startTime: null,
        selectedTrack: null,
        tracks: [],
        layers: [],
        audioTracks: [],
        selectedSegment: null,
        selectedAudioSegment: null,
        lastLayerCount: 0,
        layerWatcher: null,
        dragState: null,
        animationSpeed: 1,
        pageSize: 12,
        currentPage: 0,
        totalDuration: 12,
        viewStartTime: 0,
        viewEndTime: 12,
        imageLayersRef: []
    };

    function addAudioTrack(audioFile) {
        const trackId = `audio_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const audioElement = new Audio();
        audioElement.src = URL.createObjectURL(audioFile);
        audioElement.loop = false;
        audioElement.volume = 0.8;
        audioElement.preload = 'auto';

        const audioTrack = {
            id: trackId,
            name: audioFile.name,
            type: 'audio',
            audio: audioElement,
            isPlaying: false,
            currentSegment: null,
            startTime: 0,
            endTime: null,
            duration: null,
            volume: 0.8,
            muted: false,
            solo: false,
            segments: [],
            timeRanges: [],
            visible: true,
            color: '#ffda35ff',
            lastPositionUpdate: null,
            lastPauseCheck: null
        };

        audioElement.addEventListener('loadedmetadata', () => {
            audioTrack.duration = audioElement.duration;
            if (audioTrack.endTime === null) {
                audioTrack.endTime = audioTrack.startTime + audioTrack.duration;
            }
            updateTimelineDuration();
            renderLayersList();
            renderTimelineBars();
            console.log(`Audio track loaded: ${audioTrack.name}, Duration: ${audioTrack.duration}s`);
        });

        audioElement.addEventListener('ended', () => {
            if (audioTrack.isPlaying && audioTrack.currentSegment) {
                const segment = audioTrack.currentSegment;
                const audioRangeDuration = segment.audioEndTime - segment.audioStartTime;

                if (state.currentTime < segment.endTime) {

                    const timelineElapsed = state.currentTime - segment.startTime;
                    const loopPosition = timelineElapsed % audioRangeDuration;
                    const newAudioPosition = segment.audioStartTime + loopPosition;

                    audioElement.currentTime = Math.max(0, Math.min(newAudioPosition, audioTrack.duration || 0));
                    audioElement.play().catch(e => console.log('Audio loop restart failed:', e));
                    console.log(`Audio looped to position ${newAudioPosition.toFixed(2)}s`);
                }
            }
        });

        state.audioTracks.push(audioTrack);

        if (typeof window.audioTracks !== 'undefined' && Array.isArray(window.audioTracks)) {
            window.audioTracks.push(audioTrack);
            console.log(`Added audio track to global array. Global audioTracks now has ${window.audioTracks.length} tracks`);
        } else {
            console.warn('window.audioTracks is not available or not an array:', typeof window.audioTracks);
        }

        updateTimelineDuration();
        renderLayersList();
        renderTimelineBars();

        return audioTrack;
    }

    function removeAudioTrack(trackId) {
        const trackIndex = state.audioTracks.findIndex(t => t.id === trackId);
        if (trackIndex > -1) {
            const track = state.audioTracks[trackIndex];
            track.audio.pause();
            URL.revokeObjectURL(track.audio.src);
            state.audioTracks.splice(trackIndex, 1);

            if (typeof window.audioTracks !== 'undefined' && Array.isArray(window.audioTracks)) {
                const globalIndex = window.audioTracks.findIndex(t => t.id === trackId);
                if (globalIndex > -1) {
                    window.audioTracks.splice(globalIndex, 1);
                }
            }

            updateTimelineDuration();
            renderLayersList();
            renderTimelineBars();
            console.log(`Removed audio track: ${track.name}`);
        }
    }

    function updateAudioTrackVolume(trackId, volume) {
        const track = state.audioTracks.find(t => t.id === trackId);
        if (track) {
            const clampedVolume = clampVolume(volume);
            track.volume = clampedVolume;
            track.audio.volume = clampedVolume;
        }
    }

    function toggleAudioTrackMute(trackId) {
        const track = state.audioTracks.find(t => t.id === trackId);
        if (track) {
            track.muted = !track.muted;
            track.audio.muted = track.muted;
        }
    }

    // Audio segment management functions
    function addAudioSegment(audioTrack) {
        const segmentId = `audioseg_${audioTrack.id}_${Date.now()}`;

        let startTime = 0;
        if (audioTrack.segments && audioTrack.segments.length > 0) {
            const latestEndTime = Math.max(...audioTrack.segments.map(seg => seg.endTime));
            startTime = latestEndTime;
        }

        let audioStartTime = 0;

        const fullAudioDuration = audioTrack.duration || 0;

        const segmentDuration = fullAudioDuration; // Use actual audio duration, not forced minimum
        const segmentNumber = (audioTrack.segments ? audioTrack.segments.length : 0) + 1;
        const segmentName = `${audioTrack.name.replace(/\.[^/.]+$/, '')} - Part ${segmentNumber}`;

        const audioSegment = {
            id: segmentId,
            name: segmentName,
            startTime: startTime,
            endTime: startTime + segmentDuration,
            audioStartTime: 0,
            audioEndTime: fullAudioDuration,
            volume: 1.0
        };

        audioTrack.segments.push(audioSegment);
        validateAudioSegments(audioTrack);
        selectAudioSegment(audioTrack, audioSegment);

        updateTimelineDuration();
        renderLayersList();
        renderTimelineBars();

        return audioSegment;
    }

    // Function to create a segment covering a specific part of the audio file
    function addAudioSegmentWithRange(audioTrack, audioStartTime, audioEndTime, segmentName = null) {
        const segmentId = `audioseg_${audioTrack.id}_${Date.now()}`;

        let startTime = 0;
        if (audioTrack.segments && audioTrack.segments.length > 0) {
            const latestEndTime = Math.max(...audioTrack.segments.map(seg => seg.endTime));
            startTime = latestEndTime;
        }

        const maxAudioTime = audioTrack.duration || 0;
        const clampedAudioStart = Math.max(0, Math.min(maxAudioTime, audioStartTime));
        const clampedAudioEnd = Math.max(clampedAudioStart + 0.01, Math.min(maxAudioTime, audioEndTime)); // Reduced minimum from 0.1 to 0.01

        const segmentDuration = clampedAudioEnd - clampedAudioStart;

        if (!segmentName) {
            const segmentNumber = (audioTrack.segments ? audioTrack.segments.length : 0) + 1;
            segmentName = `${audioTrack.name.replace(/\.[^/.]+$/, '')} - ${clampedAudioStart.toFixed(1)}s-${clampedAudioEnd.toFixed(1)}s`;
        }

        const audioSegment = {
            id: segmentId,
            name: segmentName,
            startTime: startTime,
            endTime: startTime + segmentDuration,
            audioStartTime: clampedAudioStart,
            audioEndTime: clampedAudioEnd,
            volume: 1.0
        };

        audioTrack.segments.push(audioSegment);
        validateAudioSegments(audioTrack);
        selectAudioSegment(audioTrack, audioSegment);

        updateTimelineDuration();
        renderLayersList();
        renderTimelineBars();

        console.log(`Added audio segment with range: ${segmentName} (Audio: ${clampedAudioStart.toFixed(1)}s-${clampedAudioEnd.toFixed(1)}s)`);
        return audioSegment;
    }

    // Function to sync audio tracks from global state to timeline state
    function syncAudioTracksFromGlobal() {
        try {
            const tracks = Array.isArray(window.audioTracks) ? window.audioTracks : [];
            console.log(`Syncing ${tracks.length} audio tracks from global to timeline state`);

            state.audioTracks = tracks.map(globalTrack => ({
                id: globalTrack.id,
                name: globalTrack.name,
                type: 'audio',
                audio: globalTrack.audio,
                isPlaying: false,
                currentSegment: null,
                startTime: globalTrack.startTime || 0,
                endTime: globalTrack.endTime || globalTrack.duration || 0,
                duration: globalTrack.duration,
                volume: globalTrack.audio?.volume || 0.8,
                muted: globalTrack.audio?.muted || false,
                solo: !!globalTrack.solo,
                segments: Array.isArray(globalTrack.segments) ? globalTrack.segments.map(s => ({ ...s })) : [],
                timeRanges: [],
                visible: true,
                color: globalTrack.color || '#ffda35ff'
            }));

            return true;
        } catch (e) {
            console.warn('Failed to sync audio tracks from global state:', e);
            return false;
        }
    }

    // Helper function to clamp volume values
// Corrected clampVolume function
function clampVolume(volume) {
    let numVolume = parseFloat(volume);
    if (isNaN(numVolume)) {
        numVolume = 1;
    }
    return Math.max(0, Math.min(1, numVolume));
}

    // Initialize audio context for better performance
    function initializeAudioContext() {
        if (!state.audioContext) {
            try {
                state.audioContext = new (window.AudioContext || window.webkitAudioContext)();
                console.log('Audio context initialized for better performance');
            } catch (e) {
                console.warn('Web Audio API not supported, using fallback');
            }
        }
    }

    // Function to validate and fix audio segment overlaps
    function validateAudioSegments(audioTrack) {
        if (!audioTrack.segments || audioTrack.segments.length <= 1) return;

        audioTrack.segments.sort((a, b) => a.startTime - b.startTime);

        for (let i = 0; i < audioTrack.segments.length - 1; i++) {
            const currentSegment = audioTrack.segments[i];
            const nextSegment = audioTrack.segments[i + 1];

            if (nextSegment.startTime < currentSegment.endTime) {
                const duration = nextSegment.endTime - nextSegment.startTime;
                nextSegment.startTime = currentSegment.endTime;
                nextSegment.endTime = nextSegment.startTime + duration;

            }

        }
    }

    function selectAudioSegment(audioTrack, segment) {
        state.selectedSegment = null;
        state.selectedAudioSegment = { audioTrack, segment };

        document.querySelectorAll('.segment-bar').forEach(bar => {
            bar.classList.remove('selected');
            bar.style.border = '1px solid rgba(74, 144, 226, 0.6)';
            bar.style.boxShadow = '0 1px 3px rgba(0,0,0,0.3)';
        });

        const audioSegmentBar = document.querySelector(`[data-segment-id="${segment.id}"][data-audio-id="${audioTrack.id}"]`);
        if (audioSegmentBar) {
            audioSegmentBar.classList.add('selected');
        }

        renderTimelineBars();
        updatePropertiesPanel();

    }

    function copyAudioSegment() {
        if (!state.selectedAudioSegment) return;

        const { audioTrack, segment } = state.selectedAudioSegment;

        const baseName = segment.name.replace(/\s*Copy\s*$/, '');
        const copyNumber = audioTrack.segments.filter(s => s.name.includes(baseName) && s.name.includes('Copy')).length + 1;
        const newSegmentName = copyNumber > 1 ? `${baseName} Copy ${copyNumber}` : `${baseName} Copy`;

        const newSegment = {
            ...segment,
            id: `audioseg_${audioTrack.id}_${Date.now()}`,
            startTime: segment.endTime,
            endTime: segment.endTime + (segment.endTime - segment.startTime),
            name: newSegmentName
        };

        audioTrack.segments.push(newSegment);
        validateAudioSegments(audioTrack);
        selectAudioSegment(audioTrack, newSegment);

        updateTimelineDuration();
        renderLayersList();
        renderTimelineBars();
    }

    function deleteAudioSegment() {
        if (!state.selectedAudioSegment) return;

        const { audioTrack, segment } = state.selectedAudioSegment;
        const segmentIndex = audioTrack.segments.indexOf(segment);

        if (segmentIndex > -1) {
            audioTrack.segments.splice(segmentIndex, 1);
            state.selectedAudioSegment = null;

            updateTimelineDuration();
            renderLayersList();
            renderTimelineBars();
            updatePropertiesPanel();
        }
    }

    function deleteAudioTrack(trackId) {
        const track = state.audioTracks.find(t => t.id === trackId);
        if (!track) {
            alert('Audio track not found.');
            return;
        }
        
        const confirmDelete = confirm(`Delete audio track "${track.name}" and all its segments?`);
        
        if (confirmDelete) {
            // Clear selection if the deleted track contains the selected segment
            if (state.selectedAudioSegment && state.selectedAudioSegment.audioTrack.id === trackId) {
                state.selectedAudioSegment = null;
                updatePropertiesPanel();
            }
            
            removeAudioTrack(trackId);
        }
    }

    function updateAudioSegmentProperty(property, value) {
        if (!state.selectedAudioSegment) return;

        const { segment, audioTrack } = state.selectedAudioSegment;

        if (property === 'startTime' || property === 'endTime') {
            value = Math.round(value * 100) / 100;
            if (property === 'startTime') {
                value = Math.max(0, Math.min(segment.endTime - 0.01, value)); // Reduced from 0.1 to 0.01
            } else if (property === 'endTime') {
                value = Math.max(segment.startTime + 0.01, value); // Reduced from 0.1 to 0.01
            }
        } else if (property === 'audioStartTime' || property === 'audioEndTime') {
            // Handle audio position properties with proper validation
            const originalValue = value;
            value = Math.round(value * 100) / 100;
            const maxAudioTime = audioTrack.duration || 0;
            
            if (property === 'audioStartTime') {
                value = Math.max(0, Math.min(maxAudioTime, value));
                // Ensure it doesn't exceed current audio end time
                if (value >= segment.audioEndTime) {
                    value = Math.max(0, segment.audioEndTime - 0.01);
                }
                console.log(`Setting audio start time: ${originalValue} → ${value} (max: ${maxAudioTime}, current end: ${segment.audioEndTime})`);
            } else if (property === 'audioEndTime') {
                value = Math.max(0, Math.min(maxAudioTime, value));
                // Ensure it's at least 0.01 seconds after start time
                if (value <= segment.audioStartTime) {
                    value = Math.min(maxAudioTime, segment.audioStartTime + 0.01);
                }
                console.log(`Setting audio end time: ${originalValue} → ${value} (max: ${maxAudioTime}, current start: ${segment.audioStartTime})`);
            }
            
            // Critical fix: Update timeline duration to match audio range
            if (property === 'audioStartTime') {
                // When start time changes, calculate new timeline duration
                const audioDuration = segment.audioEndTime - value;
                segment.endTime = segment.startTime + audioDuration;
                console.log(`Updated timeline duration based on audio range: ${audioDuration.toFixed(2)}s (${value.toFixed(2)}s - ${segment.audioEndTime.toFixed(2)}s)`);
            } else if (property === 'audioEndTime') {
                // When end time changes, calculate new timeline duration  
                const audioDuration = value - segment.audioStartTime;
                segment.endTime = segment.startTime + audioDuration;
                console.log(`Updated timeline duration based on audio range: ${audioDuration.toFixed(2)}s (${segment.audioStartTime.toFixed(2)}s - ${value.toFixed(2)}s)`);
            }
        }

        segment[property] = value;

        if (state.selectedAudioSegment && state.selectedAudioSegment.audioTrack) {
            validateAudioSegments(state.selectedAudioSegment.audioTrack);
        }

        // Force audio to stop if currently playing beyond the new range
        if ((property === 'audioStartTime' || property === 'audioEndTime') && audioTrack.audio) {
            if (audioTrack.audio.currentTime < segment.audioStartTime || 
                audioTrack.audio.currentTime >= segment.audioEndTime) {
                audioTrack.audio.pause();
                audioTrack.isPlaying = false;
                audioTrack.currentSegment = null;
                console.log(`Stopped audio due to range change - current position ${audioTrack.audio.currentTime.toFixed(2)}s outside range ${segment.audioStartTime.toFixed(2)}s-${segment.audioEndTime.toFixed(2)}s`);
            }
        }

        updateTimelineDuration();
        renderTimelineBars();
        updatePropertiesPanel();

    }

    function getAvailableEffects() {
        return {
            'fadeIn': {
                intensity: 1, direction: 'up', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 0,
                endOpacity: 1
            },

            'scaleIn': {
                intensity: 1, direction: 'center', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 0,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'bounce': {
                intensity: 3, direction: 'up', rotation: 0, scale: 1.2,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1.2,
                startOpacity: 1,
                endOpacity: 1
            },
            'shake': {
                intensity: 10, direction: 'horizontal', rotation: 5, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'swingToTarget': {
                intensity: 1, direction: 'swing', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'zigzagToTarget': {
                intensity: 1, direction: 'zigzag', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'pendulumMove': {
                intensity: 1, direction: 'pendulum', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'waveToTarget': {
                intensity: 1, direction: 'wave', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'elasticMove': {
                intensity: 1, direction: 'elastic', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'spiral': {
                intensity: 1, direction: 'spiral', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1
            },
            'gltfAnimation': {
                intensity: 1, direction: 'none', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1,
                gltfAnimationIndex: 0,
                gltfAnimationSpeed: 1,
                gltfAnimationLoop: true
            },
            'stop': {
                intensity: 1, direction: 'none', rotation: 0, scale: 1,
                startPosition: { x: 0, y: 0, z: 0 },
                endPosition: { x: 0, y: 0, z: 0 },
                startRotation: { x: 0, y: 0, z: 0 },
                endRotation: { x: 0, y: 0, z: 0 },
                startScale: 1,
                endScale: 1,
                startOpacity: 1,
                endOpacity: 1,
                stopGltfAnimation: true
            }
        };
    }
    function generateEffectDetailControls(segment) {
        const effect = segment.effect;
        let controlsHTML = '';

        switch (effect) {
            case 'swingToTarget':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Swing Effect Details</label>
                        <div class="property-row">
                            <label>Swing Range (degrees):</label>
                            <input type="number" id="swingRange" class="property-input" min="0" max="180" step="1" 
                                   value="${segment.parameters.swingRange || 90}"
                                   onchange="timelineEditor.updateSegmentParameter('swingRange', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Swing Frequency:</label>
                            <input type="number" id="swingFreq" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.swingFreq || 8}"
                                   onchange="timelineEditor.updateSegmentParameter('swingFreq', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target X:</label>
                            <input type="number" id="swingTargetX" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.swingTargetX || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('swingTargetX', parseFloat(this.value))">
                        </div>
                    </div>`;
                break;

            case 'zigzagToTarget':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Zigzag Effect Details</label>
                        <div class="property-row">
                            <label>Zigzag Amplitude:</label>
                            <input type="number" id="zigzagAmp" class="property-input" min="0" max="10" step="0.1" 
                                   value="${segment.parameters.zigzagAmp || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('zigzagAmp', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Zigzag Frequency:</label>
                            <input type="number" id="zigzagFreq" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.zigzagFreq || 6}"
                                   onchange="timelineEditor.updateSegmentParameter('zigzagFreq', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target X:</label>
                            <input type="number" id="zigzagTargetX" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.zigzagTargetX || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('zigzagTargetX', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target Y:</label>
                            <input type="number" id="zigzagTargetY" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.zigzagTargetY || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('zigzagTargetY', parseFloat(this.value))">
                        </div>
                    </div>`;
                break;

            case 'pendulumMove':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Pendulum Effect Details</label>
                        <div class="property-row">
                            <label>Pendulum Range (degrees):</label>
                            <input type="number" id="pendulumRange" class="property-input" min="0" max="180" step="1" 
                                   value="${segment.parameters.pendulumRange || 60}"
                                   onchange="timelineEditor.updateSegmentParameter('pendulumRange', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Pendulum Speed:</label>
                            <input type="number" id="pendulumSpeed" class="property-input" min="0.1" max="10" step="0.1" 
                                   value="${segment.parameters.pendulumSpeed || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('pendulumSpeed', parseFloat(this.value))">
                        </div>
                    </div>`;
                break;

            case 'waveToTarget':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Wave Effect Details</label>
                        <div class="property-row">
                            <label>Wave Amplitude:</label>
                            <input type="number" id="waveAmp" class="property-input" min="0" max="10" step="0.1" 
                                   value="${segment.parameters.waveAmp || 1.5}"
                                   onchange="timelineEditor.updateSegmentParameter('waveAmp', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Wave Frequency:</label>
                            <input type="number" id="waveFreq" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.waveFreq || 4}"
                                   onchange="timelineEditor.updateSegmentParameter('waveFreq', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target X:</label>
                            <input type="number" id="waveTargetX" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.waveTargetX || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('waveTargetX', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target Y:</label>
                            <input type="number" id="waveTargetY" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.waveTargetY || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('waveTargetY', parseFloat(this.value))">
                        </div>
                    </div>`;
                break;

            case 'elasticMove':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Elastic Effect Details</label>
                        <div class="property-row">
                            <label>Elastic Strength:</label>
                            <input type="number" id="elasticStrength" class="property-input" min="0.1" max="5" step="0.1" 
                                   value="${segment.parameters.elasticStrength || 1.5}"
                                   onchange="timelineEditor.updateSegmentParameter('elasticStrength', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Elastic Frequency:</label>
                            <input type="number" id="elasticFreq" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.elasticFreq || 4}"
                                   onchange="timelineEditor.updateSegmentParameter('elasticFreq', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target X:</label>
                            <input type="number" id="elasticTargetX" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.elasticTargetX || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('elasticTargetX', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Target Y:</label>
                            <input type="number" id="elasticTargetY" class="property-input" min="-20" max="20" step="0.1" 
                                   value="${segment.parameters.elasticTargetY || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('elasticTargetY', parseFloat(this.value))">
                        </div>
                    </div>`;
                break;

            case 'spiral':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Spiral Effect Details</label>
                        <div class="property-row">
                            <label>Spiral Radius:</label>
                            <input type="number" id="spiralRadius" class="property-input" min="0.1" max="10" step="0.1" 
                                   value="${segment.parameters.spiralRadius || 3}"
                                   onchange="timelineEditor.updateSegmentParameter('spiralRadius', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Spiral Rotations:</label>
                            <input type="number" id="spiralRotations" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.spiralRotations || 6}"
                                   onchange="timelineEditor.updateSegmentParameter('spiralRotations', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Direction:</label>
                            <select id="spiralDirection" class="property-input" onchange="timelineEditor.updateSegmentParameter('spiralDirection', this.value)">
                                <option value="clockwise" ${segment.parameters.spiralDirection === 'clockwise' ? 'selected' : ''}>Clockwise</option>
                                <option value="counterclockwise" ${segment.parameters.spiralDirection === 'counterclockwise' ? 'selected' : ''}>Counter-clockwise</option>
                            </select>
                        </div>
                    </div>`;
                break;

            case 'bounce':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Bounce Effect Details</label>
                        <div class="property-row">
                            <label>Bounce Height:</label>
                            <input type="number" id="bounceHeight" class="property-input" min="0.1" max="10" step="0.1" 
                                   value="${segment.parameters.bounceHeight || 2}"
                                   onchange="timelineEditor.updateSegmentParameter('bounceHeight', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Bounce Frequency:</label>
                            <input type="number" id="bounceFreq" class="property-input" min="0.1" max="20" step="0.1" 
                                   value="${segment.parameters.bounceFreq || 4}"
                                   onchange="timelineEditor.updateSegmentParameter('bounceFreq', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Bounce Type:</label>
                            <select id="bounceType" class="property-input" onchange="timelineEditor.updateSegmentParameter('bounceType', this.value)">
                                <option value="vertical" ${segment.parameters.bounceType === 'vertical' ? 'selected' : ''}>Vertical</option>
                                <option value="horizontal" ${segment.parameters.bounceType === 'horizontal' ? 'selected' : ''}>Horizontal</option>
                                <option value="both" ${segment.parameters.bounceType === 'both' ? 'selected' : ''}>Both</option>
                            </select>
                        </div>
                    </div>`;
                break;

            case 'shake':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Shake Effect Details</label>
                        <div class="property-row">
                            <label>Shake Intensity:</label>
                            <input type="number" id="shakeIntensity" class="property-input" min="0.1" max="5" step="0.1" 
                                   value="${segment.parameters.shakeIntensity || 1}"
                                   onchange="timelineEditor.updateSegmentParameter('shakeIntensity', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Shake Frequency:</label>
                            <input type="number" id="shakeFrequency" class="property-input" min="1" max="100" step="1" 
                                   value="${segment.parameters.shakeFrequency || 20}"
                                   onchange="timelineEditor.updateSegmentParameter('shakeFrequency', parseFloat(this.value))">
                        </div>
                        <div class="property-row">
                            <label>Shake Direction:</label>
                            <select id="shakeDirection" class="property-input" onchange="timelineEditor.updateSegmentParameter('shakeDirection', this.value)">
                                <option value="horizontal" ${segment.parameters.shakeDirection === 'horizontal' ? 'selected' : ''}>Horizontal</option>
                                <option value="vertical" ${segment.parameters.shakeDirection === 'vertical' ? 'selected' : ''}>Vertical</option>
                                <option value="both" ${segment.parameters.shakeDirection === 'both' ? 'selected' : ''}>Both</option>
                            </select>
                        </div>
                    </div>`;
                break;
            case 'scaleIn':
                break;
            case 'gltfAnimation':
                const layer = state.selectedSegment ? state.selectedSegment.layer : null;
                if (layer && layer.layer && layer.layer.gltf && layer.layer.gltf.animations && layer.layer.gltf.animations.length > 0) {
                    controlsHTML += `
                        <div class="property-group effect-details">
                            <label class="property-label">3D Animation Details</label>
                            <div class="property-row">
                                <label>Animation:</label>
                                <select id="gltfAnimationIndex" class="property-input" onchange="timelineEditor.updateSegmentParameter('gltfAnimationIndex', parseInt(this.value))">`;

                    layer.layer.gltf.animations.forEach((clip, index) => {
                        const selected = (segment.parameters.gltfAnimationIndex || 0) === index ? 'selected' : '';
                        controlsHTML += `<option value="${index}" ${selected}>${clip.name || `Animation ${index + 1}`} (${clip.duration.toFixed(1)}s)</option>`;
                    });

                    controlsHTML += `
                                </select>
                            </div>
                            <div class="property-row">
                                <label>Animation Speed:</label>
                                <input type="number" id="gltfAnimationSpeed" class="property-input" min="0.1" max="5" step="0.1" 
                                       value="${segment.parameters.gltfAnimationSpeed || 1}"
                                       onchange="timelineEditor.updateSegmentParameter('gltfAnimationSpeed', parseFloat(this.value))">
                            </div>
                            <div class="property-row">
                                <label>Loop Animation:</label>
                                <input type="checkbox" id="gltfAnimationLoop" class="property-input" 
                                       ${segment.parameters.gltfAnimationLoop !== false ? 'checked' : ''}
                                       onchange="timelineEditor.updateSegmentParameter('gltfAnimationLoop', this.checked)">
                            </div>
                        </div>`;
                } else {
                    controlsHTML += `
                        <div class="property-group effect-details">
                            <label class="property-label">3D Animation Details</label>
                            <div class="property-row">
                                <span style="color: #ff6b6b;">No 3D animations available for this layer</span>
                            </div>
                        </div>`;
                }
                break;
            case 'stop':
                controlsHTML += `
                    <div class="property-group effect-details">
                        <label class="property-label">Stop Effect Details</label>
                        <div class="property-row">
                            <span style="color: #ffa500;">This effect freezes all 3D animations at their current frame.</span>
                        </div>
                    </div>`;
                break;
        }

        return controlsHTML;
    }

    function init() {

        if (state.totalDuration < state.pageSize) {
            state.totalDuration = state.pageSize;
        }

        state.timeRulerCanvas = document.getElementById('timeRulerCanvas');
        state.playhead = document.getElementById('playhead');

        initializeAudioContext();

        if (state.timeRulerCanvas) {
            setupCanvasEvents();
            drawTimeRuler();
        }

        setupTrackList();
        updateTimeDisplay();
        updatePageInfo();

        synchronizeScrolling();

        startLayerWatching();

        if (state.layers && state.layers.length > 0) {
            setTimeout(() => {
                renderLayersList();
                renderTimelineBars();
                updateTimelineDuration();
            }, 100);
        }
    }

    function setupCanvasEvents() {
        const canvas = state.timeRulerCanvas;
        const container = canvas.parentElement;

        canvas.addEventListener('click', (e) => {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const timePercent = x / rect.width;
            const relativeTime = timePercent * state.pageSize;
            state.currentTime = Math.max(state.viewStartTime, Math.min(state.viewEndTime, state.viewStartTime + relativeTime));

            state.selectedSegment = null;
            state.selectedAudioSegment = null;

            updatePlayhead();
            updateTimeDisplay();
            renderTimelineBars();
            updatePropertiesPanel();
        });

        let isDragging = false;
        canvas.addEventListener('mousedown', (e) => {
            isDragging = true;
            canvas.style.cursor = 'grabbing';
        });

        canvas.addEventListener('mousemove', (e) => {
            if (isDragging) {
                const rect = canvas.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const timePercent = Math.max(0, Math.min(1, x / rect.width));
                const relativeTime = timePercent * state.pageSize;
                state.currentTime = Math.max(state.viewStartTime, Math.min(state.viewEndTime, state.viewStartTime + relativeTime));
                updatePlayhead();
                updateTimeDisplay();
            }
        });

        canvas.addEventListener('mouseup', () => {
            isDragging = false;
            canvas.style.cursor = 'pointer';
        });

        canvas.addEventListener('mouseleave', () => {
            isDragging = false;
            canvas.style.cursor = 'pointer';
        });

        document.addEventListener('keydown', (e) => {
            if (document.getElementById('animationTimeline').style.display !== 'none') {
                switch (e.code) {
                    case 'Space':
                        e.preventDefault();
                        state.isPlaying ? pause() : play();
                        break;
                    case 'ArrowLeft':
                        e.preventDefault();
                        if (e.ctrlKey || e.metaKey) {

                            previousPage();
                        } else {

                            previousFrame();
                        }
                        break;
                    case 'ArrowRight':
                        e.preventDefault();
                        if (e.ctrlKey || e.metaKey) {

                            nextPage();
                        } else {

                            nextFrame();
                        }
                        break;
                    case 'Home':
                        e.preventDefault();
                        jumpToStart();
                        break;
                    case 'End':
                        e.preventDefault();
                        jumpToEnd();
                        break;
                    case 'PageUp':
                        e.preventDefault();
                        previousPage();
                        break;
                    case 'PageDown':
                        e.preventDefault();
                        nextPage();
                        break;
                    case 'KeyG':
                        if (e.ctrlKey || e.metaKey) {
                            e.preventDefault();

                            autoSwitchToTimeRange(state.currentTime);
                        }
                        break;
                }
            }
        });

        const resizeCanvas = () => {
            const containerWidth = container.offsetWidth;
            canvas.width = containerWidth;
            drawTimeRuler();
            updatePlayhead();
        };

        window.addEventListener('resize', resizeCanvas);
        setTimeout(resizeCanvas, 100);
    }

    function drawTimeRuler() {
        const canvas = state.timeRulerCanvas;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;


        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#333';
        ctx.fillRect(0, 0, width, height);

        const pixelsPerSecond = width / state.pageSize;
        const viewDuration = state.pageSize;

        let majorTickInterval, mediumTickInterval, minorTickInterval;

        if (viewDuration <= 2) {
            majorTickInterval = 0.5;
            mediumTickInterval = 0.1;
            minorTickInterval = 0.05;
        } else if (viewDuration <= 6) {
            majorTickInterval = 1;
            mediumTickInterval = 0.5;
            minorTickInterval = 0.1;
        } else if (viewDuration <= 15) {
            majorTickInterval = 1;
            mediumTickInterval = 0.5;
            minorTickInterval = 0.25;
        } else {
            majorTickInterval = 2;
            mediumTickInterval = 1;
            minorTickInterval = 0.5;
        }

        const drawTick = (time, label, tickHeight, color, lineWidth = 1) => {
            const x = (time - state.viewStartTime) * pixelsPerSecond;

            if (x < 0 || x > width) return;

            const snappedX = Math.round(x);

            ctx.strokeStyle = color;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            ctx.moveTo(snappedX, height);
            ctx.lineTo(snappedX, height - tickHeight);
            ctx.stroke();

            if (label) {
                ctx.fillStyle = color;
                ctx.font = '10px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(label, snappedX, height - tickHeight - 2);
            }
        };

        const startTime = Math.floor(state.viewStartTime / minorTickInterval) * minorTickInterval;
        const endTime = state.viewEndTime;

        for (let t = startTime; t <= endTime; t += minorTickInterval) {
            const time = parseFloat(t.toFixed(4));

            const tolerance = minorTickInterval / 2;

            if (time % majorTickInterval < tolerance) {
                const label = `${time}s`;
                drawTick(time, label, height - 10, '#fff', 1);
            } else if (time % mediumTickInterval < tolerance) {
                const label = viewDuration <= 15 ? `${time}` : null;
                drawTick(time, label, height / 2, '#aaa', 1);
            } else {
                drawTick(time, null, height / 4, '#666', 1);
            }
        }


    }


    function goToPage(pageIndex, preserveCurrentTime = false) {
        const totalPages = Math.ceil(state.totalDuration / state.pageSize);

        if (pageIndex < 0 || pageIndex >= totalPages) {
            return false;
        }

        state.currentPage = pageIndex;
        state.viewStartTime = pageIndex * state.pageSize;
        state.viewEndTime = Math.min(state.viewStartTime + state.pageSize, state.totalDuration);


        if (!preserveCurrentTime && (state.currentTime < state.viewStartTime || state.currentTime >= state.viewEndTime)) {
            state.currentTime = state.viewStartTime;
        }

        drawTimeRuler();
        updatePlayhead();
        renderTimelineBars();
        updateTimeDisplay();
        updatePageInfo();

        return true;
    }


    function nextPage() {
        const result = goToPage(state.currentPage + 1, false);
        if (!result) {
            console.log('Already at last page');
        }
        return result;
    }


    function previousPage() {
        const result = goToPage(state.currentPage - 1, false);
        if (!result) {
            console.log('Already at first page');
        }
        return result;
    }


    function updatePageInfo() {
        const pageInfoElement = document.getElementById('pageInfo');
        if (pageInfoElement) {
            const totalPages = Math.ceil(state.totalDuration / state.pageSize);
            pageInfoElement.textContent = `Page ${state.currentPage + 1}/${totalPages}`;
        }


        const prevBtn = document.getElementById('prevPageBtn');
        const nextBtn = document.getElementById('nextPageBtn');

        if (prevBtn) {
            prevBtn.disabled = state.currentPage <= 0;
            prevBtn.style.opacity = state.currentPage <= 0 ? '0.5' : '1';
        }

        if (nextBtn) {
            const totalPages = Math.ceil(state.totalDuration / state.pageSize);
            nextBtn.disabled = state.currentPage >= totalPages - 1;
            nextBtn.style.opacity = state.currentPage >= totalPages - 1 ? '0.5' : '1';
        }
    }


    function setTotalDuration(duration) {
        state.totalDuration = Math.max(duration, state.pageSize);


        const totalPages = Math.ceil(state.totalDuration / state.pageSize);
        if (state.currentPage >= totalPages) {
            goToPage(totalPages - 1, false);
        } else {

            state.viewEndTime = Math.min(state.viewStartTime + state.pageSize, state.totalDuration);
            drawTimeRuler();
            renderTimelineBars();
            updatePageInfo();
        }

        console.log(`Total duration set to ${duration}s, total pages: ${totalPages}`);
    }


    function autoSwitchToTimeRange(time) {
        const targetPage = Math.floor(time / state.pageSize);
        if (targetPage !== state.currentPage) {
            goToPage(targetPage, true);
        }
    }

    function setupTrackList() {

        const existingLayers = [...state.layers];
        state.layers = [];

        if (typeof imageLayers !== 'undefined' && Array.isArray(imageLayers)) {
            state.imageLayersRef = imageLayers;
        }

        if (typeof imageLayers !== 'undefined' && imageLayers.length > 0) {
            imageLayers.forEach((layer, index) => {

                const existingLayer = existingLayers.find(l => l.id == layer.id);

                if (existingLayer) {

                    const preservedLayer = {
                        ...existingLayer,
                        name: layer.name || existingLayer.name,
                        type: layer.type === 'gltf' ? 'gltf' : (layer.mesh ? 'image' : 'unknown'),
                        layer: layer,
                        mesh: layer.mesh,
                        texture: layer.texture,
                        originalFile: layer.originalFile,
                        thumbnailUrl: layer.thumbnailUrl
                    };
                    state.layers.push(preservedLayer);
                } else {

                    const newTimelineLayer = {
                        id: layer.id,
                        name: layer.name || `Layer ${index + 1}`,
                        type: layer.type === 'gltf' ? 'gltf' : (layer.mesh ? 'image' : 'unknown'),
                        visible: true,
                        layer: layer,
                        mesh: layer.mesh,
                        texture: layer.texture,
                        originalFile: layer.originalFile,
                        thumbnailUrl: layer.thumbnailUrl,
                        timeRanges: []
                    };

                    state.layers.push(newTimelineLayer);

                }
            });
        } else {

            state.layers = [];
            console.log('No imageLayers found');
        }

        state.selectedSegment = null;

        console.log(`Setup complete: ${state.layers.length} timeline layers created`);

        if (typeof audioTracks !== 'undefined' && Array.isArray(audioTracks)) {
            const existingAudioTracks = [...state.audioTracks];
            audioTracks.forEach(globalTrack => {
                const existingTrack = existingAudioTracks.find(t => t.id === globalTrack.id);

                if (!existingTrack) {
                    const newAudioTrack = {
                        id: globalTrack.id,
                        name: globalTrack.name,
                        type: 'audio',
                        audio: globalTrack.audio,
                        isPlaying: globalTrack.isPlaying || false,
                        currentSegment: null,
                        startTime: globalTrack.startTime || 0,
                        endTime: globalTrack.endTime || globalTrack.duration || 0,
                        duration: globalTrack.duration,
                        volume: globalTrack.audio?.volume || 0.8,
                        muted: globalTrack.audio?.muted || false,
                        solo: false,
                        segments: [],
                        color: '#ffda35ff'
                    };
                    existingAudioTracks.push(newAudioTrack);
                }
            });

            state.audioTracks = existingAudioTracks;
        }

        updateTimelineDuration();

        renderLayersList();
        renderTimelineBars();
    }


    function addSegment(layerId) {

        const layer = state.layers.find(l => l.id == layerId);
        if (!layer) {
            console.error(`Layer with ID ${layerId} not found. Available layers:`, state.layers.map(l => ({ id: l.id, name: l.name })));
            return;
        }

        let startTime = 0;
        if (layer.timeRanges && layer.timeRanges.length > 0) {
            startTime = Math.max(...layer.timeRanges.map(r => r.endTime));
        }

        let defaultEffect = 'fadeIn';
        let defaultParameters = { ...getAvailableEffects()['fadeIn'] };

        if (layer.type === 'gltf' && layer.layer && layer.layer.gltf &&
            layer.layer.gltf.animations && layer.layer.gltf.animations.length > 0) {
            defaultEffect = 'gltfAnimation';
            defaultParameters = { ...getAvailableEffects()['gltfAnimation'] };
        }

        const newSegment = {
            id: `segment_${layerId}_${Date.now()}`,
            startTime: startTime,
            endTime: startTime + 2.00,
            effect: defaultEffect,
            parameters: {
                ...defaultParameters,
                easingFunction: 'easeInOut' // Default easing for smooth transitions
            }
        };

        if (!layer.timeRanges) {
            layer.timeRanges = [];
        }

        layer.timeRanges.push(newSegment);

        updateTimelineDuration();

        if (newSegment.startTime >= state.viewEndTime || newSegment.endTime <= state.viewStartTime) {
            autoSwitchToTimeRange(newSegment.startTime);
        }

        requestAnimationFrame(() => {
            renderLayersList();
            renderTimelineBars();

            synchronizeHeights();
            synchronizeScrolling();
        });


        selectSegment(layer, newSegment);

    }


    function synchronizeHeights() {
        const trackListElement = document.getElementById('timelineTrackList');
        const timelineTracksElement = document.getElementById('timelineTracks');

        if (!trackListElement || !timelineTracksElement) return;

        const layerElements = Array.from(trackListElement.children).filter(el =>
            el.classList.contains('layer-item'));
        const timelineLayerElements = Array.from(timelineTracksElement.children);


        if (layerElements.length !== timelineLayerElements.length) {
            return;
        }


        layerElements.forEach((layerEl, index) => {
            if (timelineLayerElements[index]) {
                const layerId = layerEl.dataset.layerId;
                const layer = state.layers.find(l => l.id == layerId);
                if (layer) {
                    const height = calculateLayerHeight(layer);
                    layerEl.style.height = `${height}px`;
                    layerEl.style.minHeight = `${height}px`;
                    layerEl.style.maxHeight = `${height}px`;
                    layerEl.style.boxSizing = 'border-box';

                    timelineLayerElements[index].style.height = `${height}px`;
                    timelineLayerElements[index].style.minHeight = `${height}px`;
                    timelineLayerElements[index].style.maxHeight = `${height}px`;
                    timelineLayerElements[index].style.boxSizing = 'border-box';
                }
            }
        });

    }

    function calculateLayerHeight(layer) {
        return 32;
    }

    function renderLayersList() {
        const trackListElement = document.getElementById('timelineTrackList');
        if (!trackListElement) {
            console.warn('timelineTrackList element not found');
            return;
        }


        trackListElement.innerHTML = '';

        state.layers.forEach((layer, layerIndex) => {
            const layerElement = document.createElement('div');
            layerElement.className = 'layer-item';
            layerElement.dataset.layerId = layer.id;
            layerElement.dataset.layerIndex = layerIndex;

            let thumbnailHTML = '';
            if (layer.type === 'gltf') {
                thumbnailHTML = `<img src="${layer.thumbnailUrl}" alt="${layer.name}" class="timeline-layer-thumbnail" />`;
            } else if (layer.type === 'image' && layer.layer && layer.layer.croppedThumbnailUrl) {
                thumbnailHTML = `<img src="${layer.layer.croppedThumbnailUrl}" alt="${layer.name}" class="timeline-layer-thumbnail" />`;
            } else if (layer.type === 'image' && layer.layer && layer.layer.texture && layer.layer.texture.image) {

                thumbnailHTML = `<img src="${layer.layer.texture.image.src}" alt="${layer.name}" class="timeline-layer-thumbnail" />`;
            } else {

                const layerTypeIcon = layer.type === 'gltf' ? '🧊' :
                    layer.type === 'image' ? '🖼️' : '📁';
                thumbnailHTML = `<div class="timeline-layer-icon">${layerTypeIcon}</div>`;
            }


            const layerHeight = calculateLayerHeight(layer);

            layerElement.style.height = `${layerHeight}px`;
            layerElement.style.display = 'flex';
            layerElement.style.alignItems = 'center';
            layerElement.style.borderBottom = '1px solid #2a2a2a';

            layerElement.innerHTML = `
                <div class="layer-visibility ${layer.visible ? '' : 'hidden'}" onclick="timelineEditor.toggleLayerVisibility('${layer.id}')">
                    ${layer.visible ? '👁' : '👁‍🗨'}
                </div>
                <div class="layer-thumbnail-container">${thumbnailHTML}</div>
                <div class="layer-name" title="${layer.name}">${layer.name}</div>
                <div class="add-segment-btn" onclick="timelineEditor.addSegment('${layer.id}')" title="Add Segment">➕</div>
            `;

            setupLayerDragAndDrop(layerElement, layer, layerIndex);

            trackListElement.appendChild(layerElement);
        });

        state.audioTracks.forEach((audioTrack, audioIndex) => {
            const audioElement = document.createElement('div');
            audioElement.className = 'layer-item audio-track-item';
            audioElement.dataset.layerId = audioTrack.id;
            audioElement.dataset.layerIndex = state.layers.length + audioIndex;

            const audioHeight = 32;
            audioElement.style.height = `${audioHeight}px`;
            audioElement.style.display = 'flex';
            audioElement.style.alignItems = 'center';
            audioElement.style.borderBottom = '1px solid #2a2a2a';
            audioElement.style.backgroundColor = '#2d1f0f';

            audioElement.innerHTML = `
                <div class="layer-visibility" onclick="timelineEditor.toggleAudioTrackMute('${audioTrack.id}')">
                    ${audioTrack.muted ? '🔇' : '🔊'}
                </div>
                <div class="layer-thumbnail-container">
                    <div class="timeline-layer-icon">🎵</div>
                </div>
                <div class="layer-name" title="${audioTrack.name}">${audioTrack.name}</div>
                <div class="delete-audio-btn" onclick="timelineEditor.deleteAudioTrack('${audioTrack.id}')" title="Delete Audio Track">🗑️</div>
                <div class="add-segment-btn" onclick="timelineEditor.addAudioSegment(timelineEditor.getAudioTracks().find(t => t.id === '${audioTrack.id}'))" title="Add Audio Segment">➕</div>
            `;

            trackListElement.appendChild(audioElement);
        });

        if (state.layers.length === 0 && state.audioTracks.length === 0) {
            trackListElement.innerHTML = '<div class="no-layers-message">Add layers using the Image or GLTF controls, or add audio tracks</div>';
        }

        setTimeout(() => {
            synchronizeHeights();
            synchronizeScrolling();
            forceScrollSync();
        }, 10);
    }

    function renderTimelineBars() {
        const tracksElement = document.getElementById('timelineTracks');
        if (!tracksElement) {
            console.warn('timelineTracks element not found');
            return;
        }

        tracksElement.innerHTML = '';

        state.layers.forEach((layer, layerIndex) => {
            const layerContainer = document.createElement('div');
            layerContainer.className = 'timeline-layer';
            layerContainer.dataset.layerId = layer.id;
            layerContainer.dataset.layerIndex = layerIndex;

            const layerHeight = calculateLayerHeight(layer);

            layerContainer.style.height = `${layerHeight}px`;
            layerContainer.style.borderBottom = '1px solid #2a2a2a';
            layerContainer.style.position = 'relative';
            layerContainer.style.background = '#1e1e1e';
            layerContainer.style.minHeight = '32px';

            if (layer.visible && layer.timeRanges) {

                layer.timeRanges.forEach((segment) => {
                    const segmentBar = createSegmentBar(layer, segment);
                    if (segmentBar) {
                        layerContainer.appendChild(segmentBar);
                    }
                });
            }

            tracksElement.appendChild(layerContainer);
        });

        state.audioTracks.forEach((audioTrack, audioIndex) => {

            const audioContainer = document.createElement('div');
            audioContainer.className = 'timeline-layer audio-timeline';
            audioContainer.dataset.layerId = audioTrack.id;
            audioContainer.dataset.layerIndex = state.layers.length + audioIndex;

            const audioHeight = 32;
            audioContainer.style.height = `${audioHeight}px`;
            audioContainer.style.borderBottom = '1px solid #2a2a2a';
            audioContainer.style.position = 'relative';
            audioContainer.style.background = '#2d1f0f';
            audioContainer.style.minHeight = '32px';

            if (audioTrack.segments && audioTrack.segments.length > 0) {
                audioTrack.segments.forEach((segment) => {
                    const segmentBar = createAudioSegmentBar(audioTrack, segment);
                    if (segmentBar) {
                        audioContainer.appendChild(segmentBar);
                    }
                });
            }

            tracksElement.appendChild(audioContainer);
        });

        setTimeout(() => {
            synchronizeHeights();
            synchronizeScrolling();
            forceScrollSync();
        }, 10);
    }


    function setupLayerDragAndDrop(layerElement, layer, layerIndex) {
        let isDragging = false;
        let dragStartY = 0;
        let dragStartIndex = layerIndex;
        let dragIndicator = null;
        layerElement.style.cursor = 'grab';
        layerElement.addEventListener('mousedown', (e) => {
            if (e.target.closest('.layer-visibility, .add-segment-btn')) {
                return;
            }

            isDragging = true;
            dragStartY = e.clientY;
            dragStartIndex = layerIndex;
            layerElement.style.cursor = 'grabbing';
            layerElement.style.opacity = '0.7';
            layerElement.style.zIndex = '1000';

            dragIndicator = document.createElement('div');
            dragIndicator.style.cssText = `
                position: absolute;
                left: 0;
                right: 0;
                height: 2px;
                background: #4CAF50;
                z-index: 1001;
                pointer-events: none;
            `;

            e.preventDefault();

            document.addEventListener('mousemove', handleLayerDragMove);
            document.addEventListener('mouseup', handleLayerDragEnd);
        });

        function handleLayerDragMove(e) {
            if (!isDragging) return;
            const deltaY = e.clientY - dragStartY;
            const trackListElement = document.getElementById('timelineTrackList');
            const timelineTracksElement = document.getElementById('timelineTracks');

            if (!trackListElement || !timelineTracksElement) return;

            const layerElements = Array.from(trackListElement.children).filter(el =>
                el.classList.contains('layer-item'));
            const timelineLayerElements = Array.from(timelineTracksElement.children);

            let targetIndex = dragStartIndex;

            for (let i = 0; i < layerElements.length; i++) {
                const elementRect = layerElements[i].getBoundingClientRect();
                const elementCenter = elementRect.top + elementRect.height / 2;

                if (e.clientY < elementCenter) {
                    targetIndex = i;
                    break;
                }
                targetIndex = i + 1;
            }

            targetIndex = Math.max(0, Math.min(state.layers.length, targetIndex));

            if (dragIndicator && targetIndex < layerElements.length) {
                const targetElement = layerElements[targetIndex];
                const rect = targetElement.getBoundingClientRect();
                const containerRect = trackListElement.getBoundingClientRect();

                dragIndicator.style.top = `${rect.top - containerRect.top}px`;
                if (!dragIndicator.parentElement) {
                    trackListElement.appendChild(dragIndicator);
                }
            }

            if (targetIndex < timelineLayerElements.length) {
                timelineLayerElements.forEach((el, index) => {
                    if (index === targetIndex) {
                        el.style.opacity = '0.5';
                        el.style.background = 'rgba(76, 175, 80, 0.2)';
                        el.style.border = '2px dashed #4CAF50';

                        const segmentBars = el.querySelectorAll('.segment-bar');
                        segmentBars.forEach(segmentBar => {
                            segmentBar.style.boxShadow = '0 0 8px rgba(76, 175, 80, 0.8)';
                            segmentBar.style.borderColor = '#4CAF50';
                        });
                    } else {
                        el.style.opacity = '1';
                        el.style.background = '#1e1e1e';
                        el.style.border = '1px solid #2a2a2a';

                        const segmentBars = el.querySelectorAll('.segment-bar');
                        segmentBars.forEach(segmentBar => {
                            segmentBar.style.boxShadow = '';
                            segmentBar.style.borderColor = 'rgba(255,255,255,0.2)';
                        });
                    }
                });
                const targetTimelineElement = timelineLayerElements[targetIndex];
                if (targetTimelineElement) {
                    targetTimelineElement.style.transform = 'translateX(2px)';
                    setTimeout(() => {
                        targetTimelineElement.style.transform = '';
                    }, 100);
                }
            }
        }

        function handleLayerDragEnd(e) {
            if (!isDragging) return;

            isDragging = false;
            layerElement.style.cursor = 'grab';
            layerElement.style.opacity = '1';
            layerElement.style.zIndex = '';

            if (dragIndicator && dragIndicator.parentElement) {
                dragIndicator.parentElement.removeChild(dragIndicator);
                dragIndicator = null;
            }

            const timelineTracksElement = document.getElementById('timelineTracks');
            if (timelineTracksElement) {
                Array.from(timelineTracksElement.children).forEach(el => {
                    el.style.opacity = '1';
                    el.style.background = '#1e1e1e';
                    el.style.border = '1px solid #2a2a2a';
                    el.style.transform = '';
                    const segmentBars = el.querySelectorAll('.segment-bar');
                    segmentBars.forEach(segmentBar => {
                        segmentBar.style.boxShadow = '';
                        segmentBar.style.borderColor = 'rgba(255,255,255,0.2)';
                    });
                });
            }

            const trackListElement = document.getElementById('timelineTrackList');
            if (trackListElement) {
                const layerElements = Array.from(trackListElement.children).filter(el =>
                    el.classList.contains('layer-item'));

                let targetIndex = dragStartIndex;

                for (let i = 0; i < layerElements.length; i++) {
                    const elementRect = layerElements[i].getBoundingClientRect();
                    const elementCenter = elementRect.top + elementRect.height / 2;

                    if (e.clientY < elementCenter) {
                        targetIndex = i;
                        break;
                    }
                    targetIndex = i + 1;
                }

                targetIndex = Math.max(0, Math.min(state.layers.length - 1, targetIndex));

                if (targetIndex !== dragStartIndex) {
                    reorderLayer(dragStartIndex, targetIndex);
                }
            }

            document.removeEventListener('mousemove', handleLayerDragMove);
            document.removeEventListener('mouseup', handleLayerDragEnd);
        }
    }

    function reorderLayer(fromIndex, toIndex) {
        if (fromIndex === toIndex) return;

        const movedLayer = state.layers.splice(fromIndex, 1)[0];
        state.layers.splice(toIndex, 0, movedLayer);

        requestAnimationFrame(() => {
            renderLayersList();
            renderTimelineBars();

            setTimeout(() => {
                synchronizeHeights();
                synchronizeScrolling();
                forceScrollSync();

                const trackListElement = document.getElementById('timelineTrackList');
                const timelineTracksElement = document.getElementById('timelineTracks');
                if (trackListElement && timelineTracksElement) {
                    timelineTracksElement.scrollTop = trackListElement.scrollTop;
                }

                console.log('Layer reordering complete with full synchronization');
            }, 5);
        });
    }


    function synchronizeScrolling() {
        const trackListElement = document.getElementById('timelineTrackList');
        const timelineTracksElement = document.getElementById('timelineTracks');

        if (!trackListElement || !timelineTracksElement) {
            console.warn('Timeline elements not found for scroll synchronization');
            return;
        }

        let isScrollingTrackList = false;
        let isScrollingTimelineTracks = false;


        if (!trackListElement._scrollHandler) {
            trackListElement._scrollHandler = function (e) {
                if (isScrollingTimelineTracks) return;
                isScrollingTrackList = true;

                requestAnimationFrame(() => {
                    timelineTracksElement.scrollTop = trackListElement.scrollTop;
                    console.log(`Track list scrolled to: ${trackListElement.scrollTop}px`);
                });

                setTimeout(() => { isScrollingTrackList = false; }, 16);
            };
        }

        if (!timelineTracksElement._scrollHandler) {
            timelineTracksElement._scrollHandler = function (e) {
                if (isScrollingTrackList) return;
                isScrollingTimelineTracks = true;


                requestAnimationFrame(() => {
                    trackListElement.scrollTop = timelineTracksElement.scrollTop;
                    console.log(`Timeline tracks scrolled to: ${timelineTracksElement.scrollTop}px`);
                });

                setTimeout(() => { isScrollingTimelineTracks = false; }, 16);
            };
        }

        trackListElement.removeEventListener('scroll', trackListElement._scrollHandler);
        timelineTracksElement.removeEventListener('scroll', timelineTracksElement._scrollHandler);

        trackListElement.addEventListener('scroll', trackListElement._scrollHandler, { passive: true });
        timelineTracksElement.addEventListener('scroll', timelineTracksElement._scrollHandler, { passive: true });

        if (trackListElement.scrollTop !== timelineTracksElement.scrollTop) {
            timelineTracksElement.scrollTop = trackListElement.scrollTop;
        }


        const trackListHeight = trackListElement.scrollHeight;
        const timelineTracksHeight = timelineTracksElement.scrollHeight;

        if (Math.abs(trackListHeight - timelineTracksHeight) > 10) {
            setTimeout(() => {
                synchronizeHeights();
                forceScrollSync();
            }, 50);
        }
    }

    function forceScrollSync() {
        const trackListElement = document.getElementById('timelineTrackList');
        const timelineTracksElement = document.getElementById('timelineTracks');

        if (trackListElement && timelineTracksElement) {
            timelineTracksElement.scrollTop = trackListElement.scrollTop;
        }
    }

    function createSegmentBar(layer, segment) {

        if (segment.endTime <= state.viewStartTime || segment.startTime >= state.viewEndTime) {
            return null;
        }

        const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
        const pixelsPerSecond = containerWidth / state.pageSize;

        const visibleStartTime = Math.max(segment.startTime, state.viewStartTime);
        const visibleEndTime = Math.min(segment.endTime, state.viewEndTime);

        const relativeStartTime = visibleStartTime - state.viewStartTime;
        const relativeEndTime = visibleEndTime - state.viewStartTime;

        const left = relativeStartTime * pixelsPerSecond;
        const width = (relativeEndTime - relativeStartTime) * pixelsPerSecond;

        const segmentBar = document.createElement('div');
        segmentBar.className = 'segment-bar';
        segmentBar.dataset.segmentId = segment.id;
        segmentBar.dataset.layerId = layer.id;

        if (state.selectedSegment && state.selectedSegment.segment.id === segment.id) {
            segmentBar.classList.add('selected');
        }

        const effectColors = {
            'fadeIn': '#4CAF50',
            'scaleIn': '#795548',
            'bounce': '#E91E63',
            'shake': '#FFC107',
            'swingToTarget': '#8BC34A',
            'zigzagToTarget': '#CDDC39',
            'pendulumMove': '#009688',
            'waveToTarget': '#3F51B5',
            'elasticMove': '#673AB7',
            'spiral': '#00BCD4',
            'gltfAnimation': '#FF5722'
        };

        const color = effectColors[segment.effect] || '#666';

        const segmentHeight = 20;
        const topOffset = 6;

        const baseZIndex = 10;
        const zIndexOffset = Math.floor(segment.startTime * 100);
        const calculatedZIndex = baseZIndex + zIndexOffset;

        let borderStyle = '1px solid rgba(255,255,255,0.2)';
        if (segment.startTime < state.viewStartTime) {
            borderStyle = '1px solid rgba(255,255,0,0.8)';
        }
        if (segment.endTime > state.viewEndTime) {
            borderStyle = '1px solid rgba(255,0,255,0.8)';
        }
        if (segment.startTime < state.viewStartTime && segment.endTime > state.viewEndTime) {
            borderStyle = '1px solid rgba(255,128,0,0.8)';
        }

        segmentBar.style.cssText = `
            position: absolute;
            left: ${left}px;
            width: ${width}px;
            height: ${segmentHeight}px;
            top: ${topOffset}px;
            background: linear-gradient(90deg, ${color}, ${color}aa);
            border: ${borderStyle};
            border-radius: 3px;
            cursor: grab;
            color: white;
            font-size: 10px;
            padding: 2px 5px;
            box-sizing: border-box;
            overflow: hidden;
            white-space: nowrap;
            user-select: none;
            z-index: ${calculatedZIndex};
            transition: left 0.1s, width 0.1s;
        `;

        let segmentDisplayText = `${segment.effect} (${(segment.endTime - segment.startTime).toFixed(1)}s)`;

        if (segment.effect === 'gltfAnimation' && layer.layer && layer.layer.gltf && layer.layer.gltf.animations) {
            const animationIndex = segment.parameters.gltfAnimationIndex || 0;
            const animations = layer.layer.gltf.animations;

            if (animationIndex < animations.length) {
                const clipName = animations[animationIndex].name || `Animation ${animationIndex + 1}`;
                segmentDisplayText = `${clipName} (${(segment.endTime - segment.startTime).toFixed(1)}s)`;
            }
        }

        segmentBar.textContent = segmentDisplayText;

        const leftHandle = createResizeHandle('left');
        const rightHandle = createResizeHandle('right');

        segmentBar.appendChild(leftHandle);
        segmentBar.appendChild(rightHandle);

        setupSegmentInteractions(segmentBar, layer, segment, leftHandle, rightHandle);

        return segmentBar;
    }


    function createAudioSegmentBar(audioTrack, segment) {
        if (segment.endTime <= state.viewStartTime || segment.startTime >= state.viewEndTime) {
            return null;
        }

        const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
        const pixelsPerSecond = containerWidth / state.pageSize;

        const visibleStartTime = Math.max(segment.startTime, state.viewStartTime);
        const visibleEndTime = Math.min(segment.endTime, state.viewEndTime);

        const relativeStartTime = visibleStartTime - state.viewStartTime;
        const relativeEndTime = visibleEndTime - state.viewStartTime;

        const left = relativeStartTime * pixelsPerSecond;
        const width = Math.max(10, (relativeEndTime - relativeStartTime) * pixelsPerSecond);

        const segmentBar = document.createElement('div');
        segmentBar.className = 'segment-bar audio-segment-bar';
        segmentBar.dataset.audioId = audioTrack.id;
        segmentBar.dataset.segmentId = segment.id;

        const segmentHeight = 20;
        const topOffset = 6;

        const isSelected = state.selectedAudioSegment &&
            state.selectedAudioSegment.segment.id === segment.id;

        if (isSelected) {
            segmentBar.classList.add('selected');
        }
        const baseZIndex = 10;
        const zIndexOffset = Math.floor(segment.startTime * 100);
        const calculatedZIndex = baseZIndex + zIndexOffset;

        const audioColor = '#ffda35ff';
        const gradient = `linear-gradient(90deg, ${audioColor}, ${audioColor}aa)`;

        let borderStyle = '1px solid rgba(255,255,255,0.2)';
        if (segment.startTime < state.viewStartTime) {
            borderStyle = '1px solid rgba(255,255,0,0.8)';
        }
        if (segment.endTime > state.viewEndTime) {
            borderStyle = '1px solid rgba(255,0,255,0.8)';
        }
        if (segment.startTime < state.viewStartTime && segment.endTime > state.viewEndTime) {
            borderStyle = '1px solid rgba(255,128,0,0.8)';
        }

        segmentBar.style.cssText = `
            position: absolute;
            left: ${left}px;
            width: ${width}px;
            height: ${segmentHeight}px;
            top: ${topOffset}px;
            background: ${gradient};
            border: ${borderStyle};
            border-radius: 3px;
            cursor: grab;
            color: white;
            font-size: 10px;
            padding: 2px 5px;
            box-sizing: border-box;
            overflow: hidden;
            white-space: nowrap;
            user-select: none;
            z-index: ${calculatedZIndex};
            transition: left 0.1s, width 0.1s;
        `;

        const timelineDuration = segment.endTime - segment.startTime;
        const displayText = segment.name.length > 15 ?
            `${segment.name.substring(0, 12)}...` :
            segment.name;
        segmentBar.textContent = `🎵 ${displayText} (${timelineDuration.toFixed(1)}s)`;

        const audioRange = `${segment.audioStartTime.toFixed(1)}s-${segment.audioEndTime.toFixed(1)}s`;
        segmentBar.title = `${segment.name}\nTimeline: ${segment.startTime.toFixed(1)}s-${segment.endTime.toFixed(1)}s (${timelineDuration.toFixed(1)}s)\nAudio: ${audioRange} (fixed)\n💡 Resize only affects timeline position`;

        const leftHandle = createResizeHandle('left');
        const rightHandle = createResizeHandle('right');

        segmentBar.appendChild(leftHandle);
        segmentBar.appendChild(rightHandle);

        segmentBar.addEventListener('mouseenter', () => {
            leftHandle.style.opacity = '1';
            rightHandle.style.opacity = '1';
        });

        segmentBar.addEventListener('mouseleave', () => {
            leftHandle.style.opacity = '0';
            rightHandle.style.opacity = '0';
        });

        segmentBar.addEventListener('click', (e) => {
            e.stopPropagation();
            selectAudioSegment(audioTrack, segment);
        });

        leftHandle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            startAudioSegmentResize(e, audioTrack, segment, 'left');
        });

        rightHandle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            startAudioSegmentResize(e, audioTrack, segment, 'right');
        });

        segmentBar.addEventListener('mousedown', (e) => {
            if (e.target === segmentBar) {
                selectAudioSegment(audioTrack, segment);
                startAudioSegmentDrag(e, audioTrack, segment);
            }
        });

        return segmentBar;
    }

    function startAudioSegmentDrag(e, audioTrack, segment) {
        const startX = e.clientX;
        const originalStartTime = segment.startTime;
        const originalEndTime = segment.endTime;
        const segmentDuration = originalEndTime - originalStartTime;

        state.dragState = {
            isDragging: true,
            mode: 'move',
            audioTrack: audioTrack,
            segment: segment,
            startX: startX,
            originalStartTime: originalStartTime,
            originalEndTime: originalEndTime
        };

        function onMouseMove(e) {
            const deltaX = e.clientX - startX;
            const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
            const pixelsPerSecond = containerWidth / state.pageSize;
            const deltaTime = deltaX / pixelsPerSecond;

            let newStartTime = originalStartTime + deltaTime;
            let newEndTime = originalEndTime + deltaTime;

            newStartTime = Math.round(newStartTime * 4) / 4;
            newEndTime = newStartTime + segmentDuration;

            if (newStartTime < 0) {
                newStartTime = 0;
                newEndTime = segmentDuration;
            }

            segment.startTime = newStartTime;
            segment.endTime = newEndTime;

            renderTimelineBars();
        }

        function onMouseUp() {
            state.dragState = null;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);

            validateAudioSegments(audioTrack);

            updateTimelineDuration();
            renderTimelineBars();
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        e.preventDefault();
    }

    function startAudioSegmentResize(e, audioTrack, segment, side) {
        const startX = e.clientX;
        const originalStartTime = segment.startTime;
        const originalEndTime = segment.endTime;

        state.dragState = {
            isDragging: true,
            mode: `resize-${side}`,
            audioTrack: audioTrack,
            segment: segment,
            startX: startX,
            originalStartTime: originalStartTime,
            originalEndTime: originalEndTime
        };

        function onMouseMove(e) {
            const deltaX = e.clientX - startX;
            const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
            const pixelsPerSecond = containerWidth / state.pageSize;
            const deltaTime = deltaX / pixelsPerSecond;

            let newStartTime = originalStartTime;
            let newEndTime = originalEndTime;

            if (side === 'left') {
                newStartTime = originalStartTime + deltaTime;
                newStartTime = Math.round(newStartTime * 4) / 4;
                if (newStartTime >= originalEndTime - 0.25) {
                    newStartTime = originalEndTime - 0.25;
                }
                if (newStartTime < 0) newStartTime = 0;
            } else {
                newEndTime = originalEndTime + deltaTime;
                newEndTime = Math.round(newEndTime * 4) / 4;
                if (newEndTime <= originalStartTime + 0.25) {
                    newEndTime = originalStartTime + 0.25;
                }
            }

            segment.startTime = newStartTime;
            segment.endTime = newEndTime;

            renderTimelineBars();
            updatePropertiesPanel();
        }

        function onMouseUp() {
            state.dragState = null;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);

            validateAudioSegments(audioTrack);

            updateTimelineDuration();
            renderTimelineBars();
            console.log(`Resized audio segment timeline: ${segment.startTime.toFixed(2)}s - ${segment.endTime.toFixed(2)}s (audio range unchanged: ${segment.audioStartTime.toFixed(2)}s-${segment.audioEndTime.toFixed(2)}s)`);
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        e.preventDefault();
    }

    function handleAudioDragMove(e) {
        if (!state.dragState || !state.dragState.isDragging || !state.dragState.audioTrack) return;

        const deltaX = e.clientX - state.dragState.startX;
        const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
        const pixelsPerSecond = containerWidth / state.pageSize;
        const deltaTime = deltaX / pixelsPerSecond;

        const audioTrack = state.dragState.audioTrack;
        let newStartTime, newEndTime;

        switch (state.dragState.mode) {
            case 'move':
                newStartTime = state.dragState.originalStartTime + deltaTime;
                newEndTime = state.dragState.originalEndTime + deltaTime;
                break;
            case 'resize-left':
                newStartTime = state.dragState.originalStartTime + deltaTime;
                newEndTime = state.dragState.originalEndTime;
                if (newStartTime >= newEndTime - 0.1) {
                    newStartTime = newEndTime - 0.1;
                }
                break;
            case 'resize-right':
                newStartTime = state.dragState.originalStartTime;
                newEndTime = state.dragState.originalEndTime + deltaTime;
                if (newEndTime <= newStartTime + 0.1) {
                    newEndTime = newStartTime + 0.1;
                }
                break;
        }

        audioTrack.startTime = Math.max(0, Math.round(newStartTime * 100) / 100);
        audioTrack.endTime = Math.round(newEndTime * 100) / 100;

        updateTimelineDuration();
        renderTimelineBars();
    }

    function createResizeHandle(side) {
        const handle = document.createElement('div');
        handle.className = `segment-resize-handle ${side}`;
        handle.style.cssText = `
            position: absolute;
            ${side}: 0;
            top: 0;
            width: 8px;
            height: 100%;
            background: rgba(255,255,255,0.3);
            cursor: ew-resize;
            opacity: 0;
            transition: opacity 0.2s;
        `;
        return handle;
    }

    function setupSegmentInteractions(segmentBar, layer, segment, leftHandle, rightHandle) {

        segmentBar.addEventListener('mouseenter', () => {
            leftHandle.style.opacity = '1';
            rightHandle.style.opacity = '1';
        });

        segmentBar.addEventListener('mouseleave', () => {
            leftHandle.style.opacity = '0';
            rightHandle.style.opacity = '0';
        });


        leftHandle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            startDrag(e, 'resize-left', segment);
        });

        rightHandle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            startDrag(e, 'resize-right', segment);
        });

        segmentBar.addEventListener('mousedown', (e) => {
            if (e.target === segmentBar) {
                selectSegment(layer, segment);
                startDrag(e, 'move', segment);
            }
        });

        segmentBar.addEventListener('click', (e) => {
            if (!state.dragState || !state.dragState.isDragging) {
                selectSegment(layer, segment);
            }
        });
    }


    function startDrag(e, mode, segment) {
        state.dragState = {
            isDragging: true,
            mode: mode,
            segment: segment,
            startX: e.clientX,
            originalStartTime: segment.startTime,
            originalEndTime: segment.endTime
        };

        document.body.style.cursor = mode === 'move' ? 'grabbing' : 'ew-resize';

        document.addEventListener('mousemove', handleDragMove);
        document.addEventListener('mouseup', handleDragEnd);
    }

    function handleDragMove(e) {
        if (!state.dragState || !state.dragState.isDragging) return;

        const deltaX = e.clientX - state.dragState.startX;
        const containerWidth = state.timeRulerCanvas ? state.timeRulerCanvas.width : 800;
        const pixelsPerSecond = containerWidth / state.duration;
        const deltaTime = deltaX / pixelsPerSecond;

        const segment = state.dragState.segment;
        const layer = state.layers.find(l => l.timeRanges && l.timeRanges.includes(segment));

        let newStartTime, newEndTime;

        switch (state.dragState.mode) {
            case 'resize-left':
                newStartTime = Math.max(0, Math.min(state.dragState.originalEndTime - 0.1, state.dragState.originalStartTime + deltaTime));
                newEndTime = segment.endTime;
                break;

            case 'resize-right':
                newStartTime = segment.startTime;
                newEndTime = Math.max(state.dragState.originalStartTime + 0.1, state.dragState.originalEndTime + deltaTime);
                break;

            case 'move':
                const duration = state.dragState.originalEndTime - state.dragState.originalStartTime;
                newStartTime = Math.max(0, state.dragState.originalStartTime + deltaTime);
                newEndTime = newStartTime + duration;

                if (layer) {
                    const otherSegments = layer.timeRanges.filter(s => s.id !== segment.id);
                    for (const other of otherSegments) {
                        if (Math.abs(newStartTime - other.endTime) < 0.1) {
                            newStartTime = other.endTime;
                            newEndTime = newStartTime + duration;
                            break;
                        }
                        if (Math.abs(newEndTime - other.startTime) < 0.1) {
                            newEndTime = other.startTime;
                            newStartTime = newEndTime - duration;
                            break;
                        }
                    }
                }
                break;
        }

        segment.startTime = Math.round(newStartTime * 100) / 100;
        segment.endTime = Math.round(newEndTime * 100) / 100;

        updateTimelineDuration();
        renderTimelineBars();
        updatePropertiesPanel();
    }


    function handleDragEnd(e) {
        if (state.dragState) {
            const { segment } = state.dragState;
            const layer = state.layers.find(l => l.timeRanges && l.timeRanges.includes(segment));

            if (layer && state.dragState.mode === 'move') {
                const otherSegments = layer.timeRanges.filter(s => s.id !== segment.id);
                let segmentDuration = segment.endTime - segment.startTime;

                for (const other of otherSegments) {
                    if (segment.startTime < other.endTime && segment.endTime > other.startTime) {

                        segment.startTime = other.endTime;
                        segment.endTime = segment.startTime + segmentDuration;

                        const segmentBar = document.querySelector(`[data-segment-id="${segment.id}"]`);
                        if (segmentBar) {
                            segmentBar.style.borderColor = '#FFC107';
                            setTimeout(() => { segmentBar.style.borderColor = 'rgba(255,255,255,0.2)'; }, 500);
                        }
                    }
                }
            }

            state.dragState.isDragging = false;
            state.dragState = null;
        }

        document.body.style.cursor = '';
        document.removeEventListener('mousemove', handleDragMove);
        document.removeEventListener('mouseup', handleDragEnd);

        renderTimelineBars();
        updatePropertiesPanel();
    }

    function selectSegment(layer, segment) {
        state.selectedSegment = { layer, segment };
        state.selectedAudioSegment = null;

        document.querySelectorAll('.segment-bar.selected').forEach(bar => {
            bar.classList.remove('selected');
        });

        const segmentBar = document.querySelector(`[data-segment-id="${segment.id}"]`);
        if (segmentBar) {
            segmentBar.classList.add('selected');
        }

        if (state.imageLayersRef && Array.isArray(state.imageLayersRef)) {
            const mainLayerToSelect = state.imageLayersRef.find(l => l.id === layer.id);
            if (mainLayerToSelect) {
                if (typeof window.selectLayer === 'function') {
                    window.selectLayer(mainLayerToSelect);
                } else {
                    console.warn('The global selectLayer function is not available.');
                }
            } else {
                console.warn(`Could not find the main layer with ID: ${layer.id} in the timeline's layer reference.`);
            }
        } else {
            console.warn('Timeline editor does not have a valid reference to the main imageLayers array.');
        }

        updatePropertiesPanel();
    }


    function toggleLayerVisibility(layerId) {
        const layer = state.layers.find(l => l.id == layerId);
        if (layer) {
            layer.visible = !layer.visible;
            renderLayersList();
            renderTimelineBars();
        } else {
            console.warn(`Layer with ID ${layerId} not found for visibility toggle`);
        }
    }


    function applyEffects() {

        if (typeof applyEffectsWithMultiSupport === 'function') {
            applyEffectsWithMultiSupport();
            return;
        }


        if (!state.layers) return;

        state.layers.forEach(layer => {
            if (!layer.visible) return;


            const imageLayer = imageLayers.find(l => l.id === layer.id);
            if (!imageLayer) return;

            const activeSegments = [];
            layer.timeRanges.forEach(segment => {

                if (state.currentTime >= segment.startTime && state.currentTime <= segment.endTime) {

                    const progress = (state.currentTime - segment.startTime) / (segment.endTime - segment.startTime);
                    activeSegments.push({ segment, progress });
                }
            });


            if (activeSegments.length > 0) {
                applyMultipleSegmentsToLayer(imageLayer, activeSegments);
            } else {

                stopAllAnimationsForLayer(imageLayer);
                restoreLayerToOriginalState(imageLayer);
            }
        });
    }

    function applyMultipleSegmentsToLayer(imageLayer, activeSegments) {

        if (!imageLayer.originalPosition) {
            imageLayer.originalPosition = {
                x: imageLayer.Position?.x || imageLayer.mesh?.position?.x || 0,
                y: imageLayer.Position?.y || imageLayer.mesh?.position?.y || 0,
                z: imageLayer.Position?.z || imageLayer.mesh?.position?.z || 0
            };
        }
        if (!imageLayer.originalRotation) {
            imageLayer.originalRotation = {
                x: imageLayer.Rotation?.x || imageLayer.mesh?.rotation?.x || 0,
                y: imageLayer.Rotation?.y || imageLayer.mesh?.rotation?.y || 0,
                z: imageLayer.Rotation?.z || imageLayer.mesh?.rotation?.z || 0
            };
        }
        if (!imageLayer.originalScale) {

            const originalScaleX = imageLayer.Scale?.x || imageLayer.mesh?.scale?.x || 1;
            const originalScaleY = imageLayer.Scale?.y || imageLayer.mesh?.scale?.y || 1;
            const originalScaleZ = imageLayer.Scale?.z || imageLayer.mesh?.scale?.z || 1;

            if (imageLayer.type === 'gltf') {
                const uniformScale = originalScaleX;
                imageLayer.originalScale = {
                    x: uniformScale,
                    y: uniformScale,
                    z: uniformScale
                };
            } else {
                imageLayer.originalScale = {
                    x: originalScaleX,
                    y: originalScaleY,
                    z: originalScaleZ
                };
            }
        }
        if (imageLayer.originalOpacity === undefined) {
            imageLayer.originalOpacity = imageLayer.Opacity !== undefined ? imageLayer.Opacity : (imageLayer.mesh?.material?.opacity || 1);
        }

        let accumulatedPosition = { ...imageLayer.originalPosition };
        let accumulatedRotation = { ...imageLayer.originalRotation };
        let accumulatedScale = { ...imageLayer.originalScale };
        let accumulatedOpacity = imageLayer.originalOpacity;


        activeSegments.forEach(({ segment, progress }) => {
            const segmentEffect = calculateSegmentEffect(segment, progress);
            const params = segment.parameters;


            accumulatedPosition.x += segmentEffect.position.x;
            accumulatedPosition.y += segmentEffect.position.y;
            accumulatedPosition.z += segmentEffect.position.z;


            accumulatedRotation.x += segmentEffect.rotation.x;
            accumulatedRotation.y += segmentEffect.rotation.y;
            accumulatedRotation.z += segmentEffect.rotation.z;


            const baseScaleValue = imageLayer.originalScale.x;
            const timelineScaleMultiplier = segmentEffect.scale.x;
            const finalUniformScale = baseScaleValue * timelineScaleMultiplier;

            accumulatedScale.x = finalUniformScale;
            accumulatedScale.y = finalUniformScale;
            accumulatedScale.z = finalUniformScale;

            const hasCustomOpacity = params.startOpacity !== undefined || params.endOpacity !== undefined;
            if (hasCustomOpacity) {
                accumulatedOpacity = segmentEffect.opacity;
            } else {
                accumulatedOpacity *= segmentEffect.opacity;
            }
        });

        if (imageLayer.mesh) {
            imageLayer.mesh.position.set(accumulatedPosition.x, accumulatedPosition.y, accumulatedPosition.z);
            imageLayer.mesh.rotation.set(accumulatedRotation.x, accumulatedRotation.y, accumulatedRotation.z);

            if (imageLayer.type === 'gltf') {
                const uniformScale = accumulatedScale.x;
                imageLayer.mesh.scale.set(uniformScale, uniformScale, uniformScale);
            } else {
                imageLayer.mesh.scale.set(accumulatedScale.x, accumulatedScale.y, accumulatedScale.z);
            }

            if (imageLayer.mesh.material) {
                if (imageLayer.type === 'gltf') {
                    imageLayer.mesh.traverse((child) => {
                        if (child.isMesh && child.material) {
                            const materials = Array.isArray(child.material) ? child.material : [child.material];
                            materials.forEach(material => {
                                material.transparent = accumulatedOpacity < 1;
                                material.opacity = accumulatedOpacity;
                                material.needsUpdate = true;
                            });
                        }
                    });
                } else {
                    imageLayer.mesh.material.opacity = Math.max(0, Math.min(1, accumulatedOpacity));
                    imageLayer.mesh.material.needsUpdate = true;
                }
            }
        }

        imageLayer.Position = accumulatedPosition;
        imageLayer.Rotation = accumulatedRotation;
        if (imageLayer.type === 'gltf') {
            const uniformScale = accumulatedScale.x;
            imageLayer.Scale = {
                x: uniformScale,
                y: uniformScale,
                z: uniformScale
            };
        } else {
            imageLayer.Scale = accumulatedScale;
        }

        imageLayer.Opacity = accumulatedOpacity;
    }


    function calculateSegmentEffect(segment, progress) {
        const params = segment.parameters;

        let easedProgress = progress;
        // Corrected Easing Logic
        switch (params.easingFunction || 'easeInOut') {
            case 'linear':
                easedProgress = progress;
                break;
            case 'easeIn':
                easedProgress = progress * progress;
                break;
            case 'easeOut':
                easedProgress = 1 - Math.pow(1 - progress, 2);
                break;
            case 'easeInOut':
            default:
                easedProgress = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
                break;
        }


        let effectPosition = { x: 0, y: 0, z: 0 };
        let effectRotation = { x: 0, y: 0, z: 0 };
        let effectScale = { x: 1, y: 1, z: 1 };
        let effectOpacity = 1;


        const hasCustomStartPos = params.startX !== undefined || params.startY !== undefined || params.startZ !== undefined;
        const hasCustomEndPos = params.endX !== undefined || params.endY !== undefined || params.endZ !== undefined;
        const hasCustomPosition = hasCustomStartPos || hasCustomEndPos;

        const hasCustomStartRot = params.startRotationX !== undefined || params.startRotationY !== undefined || params.startRotationZ !== undefined;
        const hasCustomEndRot = params.endRotationX !== undefined || params.endRotationY !== undefined || params.endRotationZ !== undefined;
        const hasCustomRotation = hasCustomStartRot || hasCustomEndRot;


        const hasCustomScale = params.startScale !== undefined || params.endScale !== undefined;
        const hasCustomOpacity = params.startOpacity !== undefined || params.endOpacity !== undefined;

        if (hasCustomPosition) {
            const startX = params.startX !== undefined ? params.startX : 0;
            const startY = params.startY !== undefined ? params.startY : 0;
            const startZ = params.startZ !== undefined ? params.startZ : 0;
            const endX = params.endX !== undefined ? params.endX : startX;
            const endY = params.endY !== undefined ? params.endY : startY;
            const endZ = params.endZ !== undefined ? params.endZ : startZ;

            effectPosition.x = startX + (endX - startX) * easedProgress;
            effectPosition.y = startY + (endY - startY) * easedProgress;
            effectPosition.z = startZ + (endZ - startZ) * easedProgress;
        }

        if (hasCustomRotation) {

            const startRotX = params.startRotationX !== undefined ? params.startRotationX : 0;
            const startRotY = params.startRotationY !== undefined ? params.startRotationY : 0;
            const startRotZ = params.startRotationZ !== undefined ? params.startRotationZ : 0;
            const endRotX = params.endRotationX !== undefined ? params.endRotationX : startRotX;
            const endRotY = params.endRotationY !== undefined ? params.endRotationY : startRotY;
            const endRotZ = params.endRotationZ !== undefined ? params.endRotationZ : startRotZ;

            effectRotation.x = startRotX + (endRotX - startRotX) * easedProgress;
            effectRotation.y = startRotY + (endRotY - startRotY) * easedProgress;
            effectRotation.z = startRotZ + (endRotZ - startRotZ) * easedProgress;
        }

        if (hasCustomScale) {

            const startScaleMultiplier = params.startScale !== undefined ? params.startScale : 1;
            const endScaleMultiplier = params.endScale !== undefined ? params.endScale : startScaleMultiplier;

            const scaleMultiplier = startScaleMultiplier + (endScaleMultiplier - startScaleMultiplier) * easedProgress;

            effectScale = { x: scaleMultiplier, y: scaleMultiplier, z: scaleMultiplier };
        }

        if (hasCustomOpacity) {

            const startOpacity = params.startOpacity !== undefined ? params.startOpacity : 1;
            const endOpacity = params.endOpacity !== undefined ? params.endOpacity : startOpacity;

            effectOpacity = startOpacity + (endOpacity - startOpacity) * easedProgress;
        }


        if (!hasCustomPosition && !hasCustomRotation && !hasCustomScale && !hasCustomOpacity) {

            switch (segment.effect) {
                case 'swingToTarget':
                    const swingAngle = Math.sin(easedProgress * Math.PI * (params.swingFreq || 8)) * (params.swingRange || 90) * (Math.PI / 180);
                    effectPosition.x = Math.sin(swingAngle) * (params.swingTargetX || 5);
                    effectPosition.y = Math.cos(swingAngle) * (params.swingTargetX || 5) - (params.swingTargetX || 5);
                    break;

                case 'zigzagToTarget':
                    const zigzagX = Math.sin(easedProgress * Math.PI * (params.zigzagFreq || 6)) * (params.zigzagAmp || 2);
                    effectPosition.x = (params.zigzagTargetX || 5) * easedProgress + zigzagX;
                    effectPosition.y = (params.zigzagTargetY || 3) * easedProgress + Math.cos(easedProgress * Math.PI * (params.zigzagFreq || 6)) * (params.zigzagAmp || 2);
                    break;

                case 'pendulumMove':
                    const pendulumAngle = Math.sin(easedProgress * Math.PI * (params.pendulumSpeed || 2)) * (params.pendulumRange || 60) * (Math.PI / 180);
                    effectPosition.x = Math.sin(pendulumAngle) * 3;
                    effectPosition.y = Math.cos(pendulumAngle) * 2 - 2;
                    break;

                case 'waveMotion':
                    effectPosition.x = (params.waveTargetX || 4) * easedProgress;
                    effectPosition.y = (params.waveTargetY || 2) * easedProgress + Math.sin(easedProgress * Math.PI * (params.waveFreq || 4)) * (params.waveAmp || 1.5);
                    break;

                case 'bounceToTarget':
                    effectPosition.x = (params.bounceTargetX || 0) * easedProgress;
                    effectPosition.y = (params.bounceTargetY || 0) * easedProgress + Math.abs(Math.sin(easedProgress * Math.PI * (params.bounceFreq || 4))) * (params.bounceHeight || 2);
                    break;

                case 'spiralMove':
                    const spiralAngle = easedProgress * Math.PI * 2 * (params.spiralRotations || 6);
                    const spiralRadius = (params.spiralRadius || 3) * (1 - easedProgress);
                    effectPosition.x = Math.cos(spiralAngle) * spiralRadius;
                    effectPosition.y = Math.sin(spiralAngle) * spiralRadius;
                    break;

                case 'elasticToTarget':
                    const elasticFactor = 1 + Math.sin(easedProgress * Math.PI * (params.elasticFreq || 4)) * (params.elasticStrength || 1.5) * (1 - easedProgress);
                    effectPosition.x = (params.elasticTargetX || 3) * easedProgress * elasticFactor;
                    effectPosition.y = (params.elasticTargetY || 2) * easedProgress * elasticFactor;
                    break;

                case 'shakeEffect':
                    effectPosition.x = (Math.random() - 0.5) * (params.shakeIntensity || 2);
                    effectPosition.y = (Math.random() - 0.5) * (params.shakeIntensity || 2);
                    break;

                case 'rotateEffect':
                    effectRotation.z = easedProgress * Math.PI * 2 * (params.rotateCycles || 1);
                    break;

                case 'scaleEffect':
                    const scaleValue = 1 + (params.scaleAmount || 1) * easedProgress;
                    effectScale.x = effectScale.y = effectScale.z = scaleValue;
                    break;

                case 'slideEffect':
                    effectPosition.x = (params.slideDistance || 10) * easedProgress;
                    break;

                case 'fadeEffect':
                    effectOpacity = 1 - easedProgress * (params.fadeAmount || 1);
                    break;
            }
        }

        return {
            position: effectPosition,
            rotation: effectRotation,
            scale: effectScale,
            opacity: effectOpacity
        };
    }


    function applySegmentEffectWithUnifiedSystem(imageLayer, segment, progress) {
        const params = segment.parameters;

        if (!imageLayer.originalPosition) {
            imageLayer.originalPosition = {
                x: imageLayer.Position?.x || imageLayer.mesh?.position?.x || 0,
                y: imageLayer.Position?.y || imageLayer.mesh?.position?.y || 0,
                z: imageLayer.Position?.z || imageLayer.mesh?.position?.z || 0
            };
        }
        if (!imageLayer.originalRotation) {
            imageLayer.originalRotation = {
                x: imageLayer.Rotation?.x || imageLayer.mesh?.rotation?.x || 0,
                y: imageLayer.Rotation?.y || imageLayer.mesh?.rotation?.y || 0,
                z: imageLayer.Rotation?.z || imageLayer.mesh?.rotation?.z || 0
            };
        }
        if (!imageLayer.originalScale) {
            imageLayer.originalScale = {
                x: imageLayer.Scale?.x || imageLayer.mesh?.scale?.x || 1,
                y: imageLayer.Scale?.y || imageLayer.mesh?.scale?.y || 1,
                z: imageLayer.Scale?.z || imageLayer.mesh?.scale?.z || 1
            };
        }
        if (!imageLayer.originalOpacity) {
            imageLayer.originalOpacity = imageLayer.Opacity || imageLayer.mesh?.material?.opacity || 1;
        }


        const tempLayer = {
            mesh: imageLayer.mesh,
            originalPosition: imageLayer.originalPosition,
            originalRotation: imageLayer.originalRotation,
            originalScale: imageLayer.originalScale,
            originalOpacity: imageLayer.originalOpacity,
            specialEffect: segment.effect,
            enableCustomAnimation: false,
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
                rotateCycles: 1,
                elasticStrength: 1.5,
                elasticFreq: 4,
                elasticTargetX: 3,
                elasticTargetY: 2
            }
        };

        applyUnifiedSpecialEffect(tempLayer, progress, imageLayer, segment);
    }


    function applyUnifiedSpecialEffect(tempLayer, progress, imageLayer, segment) {
        if (!tempLayer.mesh || (segment.effect === 'none' && !segment.parameters.startPosition)) return;

        if (segment.effect === 'gltfAnimation') {
            applyGltfAnimationEffect(imageLayer, segment, progress);
        }

        if (segment.effect === 'stop') {
            applyStopEffect(imageLayer, segment, progress);
            return; 
        }

        const mesh = tempLayer.mesh;
        const settings = tempLayer.specialEffectSettings;
        const params = segment.parameters;

        let easedProgress;
        // Corrected Easing Logic
        switch (params.easingFunction || 'easeInOut') {
            case 'linear':
                easedProgress = progress;
                break;
            case 'easeIn':
                easedProgress = progress * progress;
                break;
            case 'easeOut':
                easedProgress = 1 - Math.pow(1 - progress, 2);
                break;
            case 'easeInOut':
            default:
                easedProgress = progress < 0.5 ? 2 * progress * progress : -1 + (4 - 2 * progress) * progress;
                break;
        }


        let finalX = tempLayer.originalPosition.x;
        let finalY = tempLayer.originalPosition.y;
        let finalZ = tempLayer.originalPosition.z;
        let finalRotX = tempLayer.originalRotation.x;
        let finalRotY = tempLayer.originalRotation.y;
        let finalRotZ = tempLayer.originalRotation.z;
        let finalScaleX = tempLayer.originalScale.x;
        let finalScaleY = tempLayer.originalScale.y;
        let finalScaleZ = tempLayer.originalScale.z;
        let finalOpacity = tempLayer.originalOpacity;

        const hasCustomPosition = params.startPosition && params.endPosition;
        const hasCustomRotation = params.startRotation && params.endRotation;

        if (hasCustomPosition) {
            finalX += params.startPosition.x + (params.endPosition.x - params.startPosition.x) * easedProgress;
            finalY += params.startPosition.y + (params.endPosition.y - params.startPosition.y) * easedProgress;
            finalZ += params.startPosition.z + (params.endPosition.z - params.startPosition.z) * easedProgress;
        }

        if (hasCustomRotation) {
            finalRotX += (params.startRotation.x + (params.endRotation.x - params.startRotation.x) * easedProgress) * Math.PI / 180;
            finalRotY += (params.startRotation.y + (params.endRotation.y - params.startRotation.y) * easedProgress) * Math.PI / 180;
            finalRotZ += (params.startRotation.z + (params.endRotation.z - params.startRotation.z) * easedProgress) * Math.PI / 180;
        }

        switch (segment.effect) {
            case 'swingToTarget':
                const swingAmplitude = (1 - easedProgress) * (params.swingRange || settings.swingRange);
                const swingAngle = Math.sin(progress * (params.swingFreq || settings.swingFreq) * Math.PI) * swingAmplitude;
                finalRotZ += (swingAngle * Math.PI / 180);
                finalX += (params.swingTargetX || settings.swingTargetX) * easedProgress;
                break;

            case 'zigzagToTarget':
                const zigzagAmplitude = (1 - easedProgress) * (params.zigzagAmp || settings.zigzagAmp);
                const zigzagOffset = Math.sin(progress * (params.zigzagFreq || settings.zigzagFreq) * Math.PI) * zigzagAmplitude;
                finalX += (params.zigzagTargetX || settings.zigzagTargetX) * easedProgress + zigzagOffset;
                finalY += (params.zigzagTargetY || settings.zigzagTargetY) * easedProgress;
                break;

            case 'pendulumMove':
                const pendulumAngle = Math.sin(progress * Math.PI * 2 * (params.pendulumSpeed || settings.pendulumSpeed)) * (params.pendulumRange || settings.pendulumRange);
                finalRotZ += (pendulumAngle * Math.PI / 180);
                break;

            case 'waveToTarget':
                const waveY = Math.sin(progress * (params.waveFreq || settings.waveFreq) * Math.PI) * (params.waveAmp || settings.waveAmp) * (1 - easedProgress);
                finalY += waveY;
                finalX += (params.waveTargetX || settings.waveTargetX) * easedProgress;
                finalY += (params.waveTargetY || settings.waveTargetY) * easedProgress;
                finalRotZ += (waveY * 0.2);
                break;

            case 'elasticMove':
                const elasticStrength = params.elasticStrength || settings.elasticStrength;
                const scaleElastic = 1 + Math.sin(progress * 10 * Math.PI) * 0.1 * elasticStrength * (1 - progress);
                finalScaleX *= scaleElastic;
                finalScaleY *= scaleElastic;
                const elasticEase = (t) => {
                    if (t === 0) return 0; if (t === 1) return 1;
                    const c4 = (2 * Math.PI) / 3;
                    return t < 0.5 ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * c4)) / 2 : (Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * c4)) / 2 + 1;
                };
                const elasticProgress = elasticEase(progress);
                finalX += (params.elasticTargetX || settings.elasticTargetX) * elasticProgress;
                finalY += (params.elasticTargetY || settings.elasticTargetY) * elasticProgress;
                break;
            case 'bounce':
                const bounceHeight = params.bounceHeight || settings.bounceHeight;
                const bounceFreq = params.bounceFreq || settings.bounceFreq;
                const bounceAmount = Math.abs(Math.sin(progress * Math.PI * bounceFreq)) * bounceHeight;
                if (params.bounceType === 'horizontal') { finalX += bounceAmount; } else { finalY += bounceAmount; }
                break;
            case 'spiral':
                const spiralRadius = (params.spiralRadius || settings.spiralRadius) * (1 - easedProgress);
                const spiralRotations = params.spiralRotations || settings.spiralRotations;
                const spiralAngle = easedProgress * Math.PI * spiralRotations;
                finalX += spiralRadius * Math.cos(spiralAngle);
                finalY += spiralRadius * Math.sin(spiralAngle);
                break;
            case 'shake':
                const shakeIntensity = params.shakeIntensity || 1;
                const shakeFrequency = params.shakeFrequency || 20;
                const time = state.currentTime;

                const shakeX = Math.sin(time * shakeFrequency * 2 * Math.PI + Math.sin(time * 17.3) * 0.5) * shakeIntensity * 0.02;
                const shakeY = Math.cos(time * shakeFrequency * 2 * Math.PI * 1.1 + Math.sin(time * 13.7) * 0.3) * shakeIntensity * 0.02;

                if (params.shakeDirection === 'horizontal' || params.shakeDirection === 'both') {
                    finalX += shakeX;
                }
                if (params.shakeDirection === 'vertical' || params.shakeDirection === 'both') {
                    finalY += shakeY;
                }
                break;
        }


        if (params.startScale !== undefined && params.endScale !== undefined) {
            const startScaleMultiplier = params.startScale;
            const endScaleMultiplier = params.endScale;
            const scaleMultiplier = startScaleMultiplier + (endScaleMultiplier - startScaleMultiplier) * easedProgress;

            finalScaleX = tempLayer.originalScale.x * scaleMultiplier;
            finalScaleY = tempLayer.originalScale.y * scaleMultiplier;
            finalScaleZ = tempLayer.originalScale.z * scaleMultiplier;

        }

        if (params.startOpacity !== undefined && params.endOpacity !== undefined) {
            finalOpacity = params.startOpacity + (params.endOpacity - params.startOpacity) * easedProgress;
        }


        if (segment.effect !== 'gltfAnimation' || hasCustomPosition || hasCustomRotation ||
            params.startScale !== undefined || params.startOpacity !== undefined) {

            if (segment.effect !== 'gltfAnimation' || hasCustomPosition) {
                mesh.position.set(finalX, finalY, finalZ);
            }

            if (segment.effect !== 'gltfAnimation' || hasCustomRotation) {
                mesh.rotation.set(finalRotX, finalRotY, finalRotZ);
            }


            if (segment.effect !== 'gltfAnimation' || params.startScale !== undefined) {

                if (imageLayer.type === 'gltf') {
                    const uniformScale = finalScaleX;
                    mesh.scale.set(uniformScale, uniformScale, uniformScale);
                } else {
                    mesh.scale.set(finalScaleX, finalScaleY, finalScaleZ);
                }
            }

            if ((segment.effect !== 'gltfAnimation' || params.startOpacity !== undefined)) {
                const applyOpacityToMesh = (targetMesh, opacity) => {
                    if (!targetMesh) return;
                    if (targetMesh.material) {
                        const mats = Array.isArray(targetMesh.material) ? targetMesh.material : [targetMesh.material];
                        mats.forEach(mat => {
                            if (!mat) return;
                            mat.opacity = opacity;
                            const makeTransparent = opacity < 1;
                            if (typeof mat.transparent === 'boolean') mat.transparent = makeTransparent;
                            if (typeof mat.depthWrite === 'boolean') mat.depthWrite = !makeTransparent;
                            mat.needsUpdate = true;
                        });
                    }
                    if (targetMesh.children && targetMesh.children.length) {
                        targetMesh.children.forEach(child => applyOpacityToMesh(child, opacity));
                    }
                };
                applyOpacityToMesh(mesh, finalOpacity);
            }
        }

        if (!imageLayer.Position) { imageLayer.Position = {}; }
        if (!imageLayer.Rotation) { imageLayer.Rotation = {}; }
        if (!imageLayer.Scale) { imageLayer.Scale = {}; }

        imageLayer.Position.x = finalX;
        imageLayer.Position.y = finalY;
        imageLayer.Position.z = finalZ;
        imageLayer.Rotation.x = finalRotX * 180 / Math.PI;
        imageLayer.Rotation.y = finalRotY * 180 / Math.PI;
        imageLayer.Rotation.z = finalRotZ * 180 / Math.PI;
        imageLayer.Scale.x = finalScaleX;
        imageLayer.Scale.y = finalScaleY;
        imageLayer.Scale.z = finalScaleZ;
        imageLayer.Opacity = finalOpacity;
    }

    function applyGltfAnimationEffect(imageLayer, segment, progress) {
        if (!imageLayer || imageLayer.type !== 'gltf' || !imageLayer.gltf || !imageLayer.gltf.animations) {
            console.warn('Cannot apply GLTF animation: layer is not a valid GLTF model with animations');
            return;
        }

        const currentTime = state.currentTime;
        if (currentTime < segment.startTime || currentTime > segment.endTime) {
            const params = segment.parameters;
            const animationIndex = params.gltfAnimationIndex || 0;

            if (imageLayer[`animation_${animationIndex}`]) {
                const action = imageLayer[`animation_${animationIndex}`];
                action.stop();
                action.reset();
            }

            if (imageLayer.gltf && imageLayer.gltf.animations) {
                imageLayer.gltf.animations.forEach((_, index) => {
                    if (index !== animationIndex && imageLayer[`animation_${index}`]) {
                        const otherAction = imageLayer[`animation_${index}`];
                        otherAction.stop();
                        otherAction.reset();
                    }
                });
            }
            return;
        }

        const params = segment.parameters;
        const animationIndex = params.gltfAnimationIndex || 0;
        const animationSpeed = params.gltfAnimationSpeed || 1;
        const shouldLoop = params.gltfAnimationLoop !== false;

        const animations = imageLayer.gltf.animations;
        if (animationIndex >= animations.length) {
            console.warn(`Animation index ${animationIndex} out of range for model with ${animations.length} animations`);
            return;
        }

        const clip = animations[animationIndex];
        const segmentDuration = segment.endTime - segment.startTime;

        animations.forEach((_, index) => {
            if (index !== animationIndex && imageLayer[`animation_${index}`]) {
                const otherAction = imageLayer[`animation_${index}`];
                if (otherAction.isRunning()) {
                    otherAction.stop();
                    otherAction.reset();
                }
            }
        });

        let animationTime;

        if (shouldLoop) {

            const timeInSegment = progress * segmentDuration;
            const scaledTime = timeInSegment * animationSpeed;
            animationTime = scaledTime % clip.duration;

        } else {
            const animationScaleFactor = clip.duration / segmentDuration;
            animationTime = Math.min(progress * clip.duration, clip.duration);

            if (animationSpeed !== 1) {
                animationTime = Math.min(progress * segmentDuration * animationSpeed * animationScaleFactor, clip.duration);
            }

        }

        if (!imageLayer[`animation_${animationIndex}`]) {
            let mixer = imageLayer.mixer;
            if (!mixer && typeof window.mixer !== 'undefined') {
                mixer = window.mixer;
                imageLayer.mixer = mixer;
            }

            if (!mixer) {
                console.warn('No animation mixer available for GLTF animation');
                return;
            }

            const action = mixer.clipAction(clip);
            action.setLoop(shouldLoop ? THREE.LoopRepeat : THREE.LoopOnce);
            action.clampWhenFinished = true;
            imageLayer[`animation_${animationIndex}`] = action;
        }

        const action = imageLayer[`animation_${animationIndex}`];

        if (progress < 0.001) {
            action.reset();
            action.time = 0;
        }

        let timeScale = animationSpeed;
        if (!shouldLoop) {

            const animationScaleFactor = clip.duration / segmentDuration;
            timeScale = animationSpeed / animationScaleFactor;
        }


        action.time = animationTime;
        action.timeScale = timeScale;
        action.enabled = true;
        action.weight = 1.0;

        if (!action.isRunning()) {
            action.play();
        }

        if (imageLayer.mixer) {
            imageLayer.mixer.update(0);
        }

    }

    function applyStopEffect(imageLayer, segment, progress) {
        if (imageLayer && imageLayer.type === 'gltf') {
            freezeAnimationsAtCurrentState(imageLayer);
        }

        if (imageLayer.mesh) {
        }
    }

    function freezeAnimationsAtCurrentState(imageLayer) {
        if (!imageLayer || imageLayer.type !== 'gltf' || !imageLayer.gltf || !imageLayer.gltf.animations) {
            return;
        }

        imageLayer.gltf.animations.forEach((_, index) => {
            const actionKey = `animation_${index}`;
            if (imageLayer[actionKey]) {
                const action = imageLayer[actionKey];
                if (action.isRunning()) {
                    const currentTime = action.time;

                    action.paused = true;
                    action.enabled = false;
                    action.timeScale = 0; 

                    action.time = currentTime;

                    console.log(`Froze animation ${index} at time ${currentTime.toFixed(2)}s`);
                }
            }
        });

        if (imageLayer.mixer) {
            imageLayer.mixer.update(0);
        }
    }

    function stopAllAnimationsForLayer(imageLayer) {
        if (!imageLayer || imageLayer.type !== 'gltf' || !imageLayer.gltf || !imageLayer.gltf.animations) {
            return;
        }

        imageLayer.gltf.animations.forEach((_, index) => {
            const actionKey = `animation_${index}`;
            if (imageLayer[actionKey]) {
                const action = imageLayer[actionKey];
                if (action.isRunning()) {
                    action.stop();
                    action.reset();
                    action.time = 0;
                    console.log(`Stopped and reset animation ${index}`);
                }
            }
        });

        if (imageLayer.mixer) {
            imageLayer.mixer.update(0);
        }
    }

    function restoreLayerToOriginalState(imageLayer) {
        if (!imageLayer || !imageLayer.mesh) {
            return;
        }

        if (imageLayer.Position) {
            imageLayer.mesh.position.set(imageLayer.Position.x, imageLayer.Position.y, imageLayer.Position.z);
        }

        if (imageLayer.Rotation) {

            const radX = (imageLayer.Rotation.x || 0) * Math.PI / 180;
            const radY = (imageLayer.Rotation.y || 0) * Math.PI / 180;
            const radZ = (imageLayer.Rotation.z || 0) * Math.PI / 180;
            imageLayer.mesh.rotation.set(radX, radY, radZ);
        }

        if (imageLayer.Scale) {

            if (imageLayer.type === 'gltf') {
                const uniformScale = imageLayer.Scale.x;
                imageLayer.mesh.scale.set(uniformScale, uniformScale, uniformScale);
                console.log(`Restored uniform scale ${uniformScale.toFixed(3)} to GLTF model on all axes`);
            } else {
                imageLayer.mesh.scale.set(imageLayer.Scale.x, imageLayer.Scale.y, imageLayer.Scale.z);
            }
        }

        if (imageLayer.Opacity !== undefined && imageLayer.mesh.material) {
            if (imageLayer.type === 'gltf') {
                if (typeof updateGltfMaterial === 'function') {
                    updateGltfMaterial(imageLayer);
                }
            } else {
                imageLayer.mesh.material.opacity = imageLayer.Opacity;
            }
        }

    }


    function updateTimelineDuration() {
        let maxEndTime = state.pageSize;

        state.layers.forEach(layer => {
            if (layer.timeRanges) {
                layer.timeRanges.forEach(segment => {
                    if (segment.endTime > maxEndTime) {
                        maxEndTime = segment.endTime;
                    }
                });
            }
        });

        state.audioTracks.forEach(audioTrack => {
            if (audioTrack.segments) {
                audioTrack.segments.forEach(segment => {
                    if (segment.endTime > maxEndTime) {
                        maxEndTime = segment.endTime;
                    }
                });
            }
        });

        const newTotalDuration = Math.ceil(maxEndTime / state.pageSize) * state.pageSize;

        if (newTotalDuration !== state.totalDuration) {
            setTotalDuration(newTotalDuration);
            console.log(`Timeline duration extended to ${state.totalDuration}s`);
        }
    }

    function updatePropertiesPanel() {
        const propertiesContent = document.getElementById('propertiesContent');
        if (!propertiesContent) return;

        const currentState = {
            hasAudioSegment: !!state.selectedAudioSegment,
            hasLayerSegment: !!state.selectedSegment,
            audioSegmentId: state.selectedAudioSegment?.segment?.id,
            layerSegmentId: state.selectedSegment?.segment?.id,
            segmentEffect: state.selectedSegment?.segment?.effect
        };
        
        if (!state.lastPropertiesState || 
            JSON.stringify(state.lastPropertiesState) !== JSON.stringify(currentState)) {
            
            state.lastPropertiesState = currentState;
        } else {
            return;
        }

        if (state.selectedAudioSegment) {
            updateAudioPropertiesPanel();
            return;
        }

        if (!state.selectedSegment) {
            propertiesContent.innerHTML = '<p style="color: #ccc; text-align: center; padding: 20px;">Select a segment to edit properties</p>';
            return;
        }

        const { layer, segment } = state.selectedSegment;
        
        // --- ADDED LOG ---
        // Log the entire segment object to the console for debugging
        console.log("Selected Segment State:", JSON.parse(JSON.stringify(segment)));
        // --- END ADDED LOG ---
        
        const effects = getAvailableEffects();

        let effectOptions = '';
        Object.keys(effects).forEach(effectName => {
            effectOptions += `<option value="${effectName}" ${segment.effect === effectName ? 'selected' : ''}>${effectName}</option>`;
        });

        const segmentEasing = segment.parameters.easingFunction || 'easeInOut';

        let propertiesHTML = `
            <div class="property-group">
                <label class="property-label">Start Time (s)</label>
                <input type="number" class="property-input" value="${segment.startTime.toFixed(2)}" 
                       min="0" max="${state.duration}" step="0.01"
                       onchange="timelineEditor.updateSegmentProperty('startTime', parseFloat(this.value))">
            </div>
            
            <div class="property-group">
                <label class="property-label">End Time (s)</label>
                <input type="number" class="property-input" value="${segment.endTime.toFixed(2)}" 
                       min="0.1" step="0.01"
                       onchange="timelineEditor.updateSegmentProperty('endTime', parseFloat(this.value))">
            </div>
            
            <div class="property-group">
                <label class="property-label">Special Effect</label>
                <select class="property-input" onchange="timelineEditor.updateSegmentProperty('effect', this.value)">
                    <option value="">None</option>
                    ${effectOptions}
                </select>
            </div>

            <div class="property-group">
                <label class="property-label">Easing Function</label>
                <select class="property-input" onchange="timelineEditor.updateSegmentParameter('easingFunction', this.value)">
                    <option value="linear" ${segmentEasing === 'linear' ? 'selected' : ''}>Linear</option>
                    <option value="easeIn" ${segmentEasing === 'easeIn' ? 'selected' : ''}>Ease In</option>
                    <option value="easeOut" ${segmentEasing === 'easeOut' ? 'selected' : ''}>Ease Out</option>
                    <option value="easeInOut" ${segmentEasing === 'easeInOut' ? 'selected' : ''}>Ease In/Out</option>
                </select>
            </div>

            ${generateEffectDetailControls(segment)}

            <div class="property-group">
                <label class="property-label">Start Position (XYZ)</label>
                <div class="property-row xyz-controls">
                    <div class="xyz-input-group">
                        <label>X:</label>
                        <input type="number" id="startX" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.startPosition?.x || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Y:</label>
                        <input type="number" id="startY" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.startPosition?.y || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Z:</label>
                        <input type="number" id="startZ" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.startPosition?.z || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                </div>
            </div>

            <div class="property-group">
                <label class="property-label">End Position (XYZ)</label>
                <div class="property-row xyz-controls">
                    <div class="xyz-input-group">
                        <label>X:</label>
                        <input type="number" id="endX" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.endPosition?.x || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Y:</label>
                        <input type="number" id="endY" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.endPosition?.y || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Z:</label>
                        <input type="number" id="endZ" class="property-input xyz-input" min="-50" max="50" step="0.1" 
                               value="${segment.parameters.endPosition?.z || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">units</span>
                    </div>
                </div>
            </div>

            <div class="property-group">
                <label class="property-label">Start Rotation (XYZ Degrees)</label>
                <div class="property-row xyz-controls">
                    <div class="xyz-input-group">
                        <label>X:</label>
                        <input type="number" id="startRotationX" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.startRotation?.x || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Y:</label>
                        <input type="number" id="startRotationY" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.startRotation?.y || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Z:</label>
                        <input type="number" id="startRotationZ" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.startRotation?.z || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                </div>
            </div>

            <div class="property-group">
                <label class="property-label">End Rotation (XYZ Degrees)</label>
                <div class="property-row xyz-controls">
                    <div class="xyz-input-group">
                        <label>X:</label>
                        <input type="number" id="endRotationX" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.endRotation?.x || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Y:</label>
                        <input type="number" id="endRotationY" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.endRotation?.y || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                    <div class="xyz-input-group">
                        <label>Z:</label>
                        <input type="number" id="endRotationZ" class="property-input xyz-input" min="-360" max="360" step="1" 
                               value="${segment.parameters.endRotation?.z || 0}"
                               onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                        <span class="xyz-unit">°</span>
                    </div>
                </div>
            </div>

            <div class="property-group">
                <label class="property-label">Scale & Opacity</label>
                <div class="property-row">
                    <label>Start Scale (Multiplier):</label>
                    <input type="number" id="startScale" class="property-input" min="0.01" max="10" step="0.01" 
                           value="${segment.parameters.startScale || 1}"
                           title="Multiplier applied to Image Controls base scale (1.0 = no change)"
                           onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                </div>
                <div class="property-row">
                    <label>End Scale (Multiplier):</label>
                    <input type="number" id="endScale" class="property-input" min="0.01" max="10" step="0.01" 
                           value="${segment.parameters.endScale || 1}"
                           title="Multiplier applied to Image Controls base scale (1.0 = no change)"
                           onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                </div>
                <div class="property-row">
                    <label>Start Opacity:</label>
                    <input type="number" id="startOpacity" class="property-input" min="0" max="1" step="0.01" 
                           value="${segment.parameters.startOpacity || 1}"
                           onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                </div>
                <div class="property-row">
                    <label>End Opacity:</label>
                    <input type="number" id="endOpacity" class="property-input" min="0" max="1" step="0.01" 
                           value="${segment.parameters.endOpacity || 1}"
                           onchange="timelineEditor.updateCustomValues()" oninput="timelineEditor.updateLivePreview()">
                </div>
            </div>

    <div class="property-group">
        <label class="property-label">Animation Control</label>
        <div class="property-row">
            <label>Animation Speed:</label>
            <input type="number" id="animationSpeed" class="property-input" min="0.1" max="100" step="0.1"
                value="${segment.parameters.animationSpeed || 1}" readonly>
        </div>
    </div>

            
            <div class="property-group">
                <div style="display: flex; gap: 8px;">
                    <button class="property-button" onclick="timelineEditor.copySegment()" style="background: linear-gradient(135deg, #4CAF50 0%, #388E3C 100%); flex: 1;">Copy Segment</button>
                    <button class="property-button delete-button" onclick="timelineEditor.deleteSegment()" style="flex: 1;">Delete Segment</button>
                </div>
            </div>
        `;

        propertiesContent.innerHTML = propertiesHTML;

        const secondaryEffectSelect = document.getElementById('secondaryEffect');
        if (secondaryEffectSelect && segment.parameters.secondaryEffect) {
            secondaryEffectSelect.value = segment.parameters.secondaryEffect;
        }
    }

    function updateAudioPropertiesPanel() {
        const propertiesContent = document.getElementById('propertiesContent');
        if (!propertiesContent || !state.selectedAudioSegment) return;

        const { audioTrack, segment } = state.selectedAudioSegment;
        const audioDuration = audioTrack.duration || 10; // Total audio file duration

        let propertiesHTML = `
            <div class="property-group">
                <h4 style="color: #ffda35ff; margin: 0 0 12px 0;">🎵 Audio Segment Properties</h4>
            </div>

            <div class="property-group">
                <label class="property-label">Segment Name</label>
                <input type="text" class="property-input" value="${segment.name}" 
                       onchange="timelineEditor.updateAudioSegmentProperty('name', this.value)">
            </div>
            
            <div class="property-group">
                <label class="property-label">Timeline Start Time (s)</label>
                <input type="number" class="property-input" value="${segment.startTime.toFixed(2)}" 
                       min="0" max="${state.duration}" step="0.01"
                       onchange="timelineEditor.updateAudioSegmentProperty('startTime', parseFloat(this.value))">
            </div>
            
            <div class="property-group">
                <label class="property-label">Timeline End Time (s)</label>
                <input type="number" class="property-input" value="${segment.endTime.toFixed(2)}" 
                       min="0.1" step="0.01"
                       onchange="timelineEditor.updateAudioSegmentProperty('endTime', parseFloat(this.value))">
            </div>

            <div class="property-group">
                <label class="property-label">Audio Start Position (s)</label>
                <input type="number" class="property-input" value="${segment.audioStartTime.toFixed(2)}" 
                       min="0" max="${audioDuration.toFixed(2)}" step="0.01"
                       onchange="timelineEditor.updateAudioSegmentProperty('audioStartTime', parseFloat(this.value))"
                       title="Start position in the original audio file">
                <small style="color: #999;">From original audio file (0-${audioDuration.toFixed(1)}s)</small>
            </div>

            <div class="property-group">
                <label class="property-label">Audio End Position (s)</label>
                <input type="number" class="property-input" value="${segment.audioEndTime.toFixed(2)}" 
                       min="0.01" max="${audioDuration.toFixed(2)}" step="0.01"
                       onchange="timelineEditor.updateAudioSegmentProperty('audioEndTime', parseFloat(this.value))"
                       title="End position in the original audio file">
                <small style="color: #999;">From original audio file (0-${audioDuration.toFixed(1)}s)</small>
            </div>

            <div class="property-group">
                <label class="property-label">Volume</label>
                <input type="range" class="property-input" min="0" max="1" step="0.01" 
                       value="${segment.volume}"
                       onchange="timelineEditor.updateAudioSegmentProperty('volume', parseFloat(this.value))"
                       oninput="document.getElementById('audioVolumeLabel').textContent = Math.round(this.value * 100) + '%' ">
                <span id="audioVolumeLabel" style="color: #999; margin-left: 8px;">${Math.round(segment.volume * 100)}%</span>
            </div>

            <div class="property-group">
                <div style="display: flex; gap: 8px;">
                    <button class="property-button" onclick="timelineEditor.copyAudioSegment()" 
                            style="background: linear-gradient(135deg, #4CAF50 0%, #388E3C 100%); flex: 1;">
                        Copy Segment
                    </button>
                    <button class="property-button delete-button" onclick="timelineEditor.deleteAudioSegment()" style="flex: 1;">
                        Delete Segment
                    </button>
                </div>
            </div>
        `;

        propertiesContent.innerHTML = propertiesHTML;
    }

    function updateSegmentProperty(property, value) {
        if (!state.selectedSegment) return;

        const { segment } = state.selectedSegment;

        if (property === 'startTime' || property === 'endTime') {
            value = Math.round(value * 100) / 100;

            if (property === 'startTime') {
                value = Math.max(0, Math.min(segment.endTime - 0.1, value));
            } else if (property === 'endTime') {
                value = Math.max(segment.startTime + 0.1, value);
            }
        }

        if (property === 'effect') {
            segment.effect = value;

            segment.parameters = { ...getAvailableEffects()[value] };
        } else {
            segment[property] = value;
        }

        updateTimelineDuration();

        renderTimelineBars();
        updatePropertiesPanel();

        console.log(`Updated segment ${property} to ${value}`);
    }


    function updateSegmentParameter(parameter, value) {
        if (!state.selectedSegment) return;

        state.selectedSegment.segment.parameters[parameter] = value;

        if (parameter === 'gltfAnimationIndex') {
            renderTimelineBars();
        }
        
        // Re-render properties panel if easing is changed to update the dropdown
        if (parameter === 'easingFunction') {
            updatePropertiesPanel();
        }

        console.log(`Updated segment parameter ${parameter} to ${value}`);
    }




    function updateCustomValues() {
        console.log('updateCustomValues called');

        if (!state.selectedSegment) {
            console.warn('No segment selected');
            return;
        }

        const segment = state.selectedSegment.segment;
        console.log('Current segment:', segment.id);

        const startX = parseFloat(document.getElementById('startX')?.value || 0);
        const startY = parseFloat(document.getElementById('startY')?.value || 0);
        const startZ = parseFloat(document.getElementById('startZ')?.value || 0);

        const endX = parseFloat(document.getElementById('endX')?.value || 0);
        const endY = parseFloat(document.getElementById('endY')?.value || 0);
        const endZ = parseFloat(document.getElementById('endZ')?.value || 0);

        const startScale = parseFloat(document.getElementById('startScale')?.value || 1);
        const startOpacity = parseFloat(document.getElementById('startOpacity')?.value || 1);

        const endScale = parseFloat(document.getElementById('endScale')?.value || 1);
        const endOpacity = parseFloat(document.getElementById('endOpacity')?.value || 1);

        const startRotationX = parseFloat(document.getElementById('startRotationX')?.value || 0);
        const startRotationY = parseFloat(document.getElementById('startRotationY')?.value || 0);
        const startRotationZ = parseFloat(document.getElementById('startRotationZ')?.value || 0);

        const endRotationX = parseFloat(document.getElementById('endRotationX')?.value || 0);
        const endRotationY = parseFloat(document.getElementById('endRotationY')?.value || 0);
        const endRotationZ = parseFloat(document.getElementById('endRotationZ')?.value || 0);

        segment.parameters.startPosition = { x: startX, y: startY, z: startZ };
        segment.parameters.endPosition = { x: endX, y: endY, z: endZ };
        segment.parameters.startRotation = { x: startRotationX, y: startRotationY, z: startRotationZ };
        segment.parameters.endRotation = { x: endRotationX, y: endRotationY, z: endRotationZ };
        segment.parameters.startScale = startScale;
        segment.parameters.endScale = endScale;
        segment.parameters.startOpacity = startOpacity;
        segment.parameters.endOpacity = endOpacity;

        console.log(`Updated XYZ controls - startPos: (${startX}, ${startY}, ${startZ}), endPos: (${endX}, ${endY}, ${endZ})`);
    }

    function updateAnimationSpeed() {
        const speed = parseFloat(document.getElementById('animationSpeed')?.value || 1);

        state.animationSpeed = speed;

        if (state.selectedSegment) {
            state.selectedSegment.segment.parameters.animationSpeed = speed;
        }

        console.log(`Animation speed updated to: ${speed}x`);
    }

    function updateLivePreview() {
        if (!state.selectedSegment || state.isPlaying) return;

        if (!state.dragState || !state.dragState.isDragging) {
            updateCustomValues();
            const currentTime = state.currentTime;
            const segment = state.selectedSegment.segment;
            if (currentTime >= segment.startTime && currentTime <= segment.endTime) {
                applyEffects();
            }
        }
    }

    // Reset position utilities
    function resetPosition(type) {
        if (!state.selectedSegment) return;

        if (type === 'start') {
            document.getElementById('startX').value = 0;
            document.getElementById('startY').value = 0;
            document.getElementById('startZ').value = 0;
        } else {
            document.getElementById('endX').value = 0;
            document.getElementById('endY').value = 0;
            document.getElementById('endZ').value = 0;
        }
        updateCustomValues();
    }

    let copiedPosition = { x: 0, y: 0, z: 0 };

    function copyPosition(type) {
        if (type === 'start') {
            copiedPosition = {
                x: parseFloat(document.getElementById('startX').value || 0),
                y: parseFloat(document.getElementById('startY').value || 0),
                z: parseFloat(document.getElementById('startZ').value || 0)
            };
        }
        console.log('Position copied:', copiedPosition);
    }

    function pastePosition(type) {
        if (type === 'end') {
            document.getElementById('endX').value = copiedPosition.x;
            document.getElementById('endY').value = copiedPosition.y;
            document.getElementById('endZ').value = copiedPosition.z;
            updateCustomValues();
        }
    }

    // Enhanced apply effects with multi-effect support
    function applyEffectsWithMultiSupport() {
        if (!state.layers) return;

        state.layers.forEach(layer => {
            if (!layer.visible) return;

            const imageLayer = imageLayers.find(l => l.id === layer.id);
            if (!imageLayer) return;

            layer.timeRanges.forEach(segment => {
                if (state.currentTime >= segment.startTime && state.currentTime <= segment.endTime) {
                    const progress = (state.currentTime - segment.startTime) / (segment.endTime - segment.startTime);

                    applySegmentEffectWithUnifiedSystem(imageLayer, segment, progress);

                    if (segment.parameters.enableMultipleEffects && segment.parameters.secondaryEffect) {
                        const secondarySegment = {
                            ...segment,
                            effect: segment.parameters.secondaryEffect,
                            parameters: {
                                ...segment.parameters,
                                intensity: (segment.parameters.intensity || 1) * 0.5
                            }
                        };
                        applySegmentEffectWithUnifiedSystem(imageLayer, secondarySegment, progress);
                    }
                }
            });
        });
    }

    // Delete selected segment
    function deleteSegment() {
        if (!state.selectedSegment) {
            console.log('No segment selected for deletion');
            return;
        }

        const { layer, segment } = state.selectedSegment;
        const segmentIndex = layer.timeRanges.findIndex(s => s.id === segment.id);

        console.log(`Deleting segment from layer: ${layer.name}, current segments: ${layer.timeRanges.length}`);

        if (segmentIndex !== -1) {
            layer.timeRanges.splice(segmentIndex, 1);
            state.selectedSegment = null;

            renderLayersList();
            renderTimelineBars();
            updatePropertiesPanel();

            console.log(`Successfully deleted segment from layer: ${layer.name}`);
        } else {
            console.error('Selected segment not found in layer timeRanges array');
        }
    }

    function copySegment() {
        if (!state.selectedSegment) {
            console.log('No segment selected for copying');
            return;
        }

        const { layer, segment } = state.selectedSegment;

        const copiedParameters = JSON.parse(JSON.stringify(segment.parameters));

        const newStartTime = segment.endTime;
        const duration = segment.endTime - segment.startTime;

        const copiedSegment = {
            id: `segment_${layer.id}_${Date.now()}_copy`,
            startTime: newStartTime,
            endTime: newStartTime + duration,
            effect: segment.effect,
            parameters: copiedParameters
        };

        if (!layer.timeRanges) {
            layer.timeRanges = [];
        }

        layer.timeRanges.push(copiedSegment);

        console.log(`Copied segment from layer: ${layer.name}. Original: ${segment.startTime}-${segment.endTime}, Copy: ${copiedSegment.startTime}-${copiedSegment.endTime}`);

        updateTimelineDuration();

        if (copiedSegment.startTime >= state.viewEndTime || copiedSegment.endTime <= state.viewStartTime) {
            autoSwitchToTimeRange(copiedSegment.startTime);
        }

        requestAnimationFrame(() => {
            renderLayersList();
            renderTimelineBars();
            synchronizeHeights();
            synchronizeScrolling();
        });

        selectSegment(layer, copiedSegment);

        console.log(`Successfully copied and selected segment: ${copiedSegment.id}`);

        return copiedSegment;
    }

    function duplicateSegmentAtPosition(targetTime) {
        if (!state.selectedSegment) {
            console.log('No segment selected for duplication');
            return;
        }

        const { layer, segment } = state.selectedSegment;
        const copiedParameters = JSON.parse(JSON.stringify(segment.parameters));
        const duration = segment.endTime - segment.startTime;
        const duplicatedSegment = {
            id: `segment_${layer.id}_${Date.now()}_dup`,
            startTime: targetTime,
            endTime: targetTime + duration,
            effect: segment.effect,
            parameters: copiedParameters
        };

        const overlappingSegment = layer.timeRanges.find(s =>
            s.id !== segment.id &&
            ((duplicatedSegment.startTime >= s.startTime && duplicatedSegment.startTime < s.endTime) ||
                (duplicatedSegment.endTime > s.startTime && duplicatedSegment.endTime <= s.endTime) ||
                (duplicatedSegment.startTime <= s.startTime && duplicatedSegment.endTime >= s.endTime))
        );

        if (overlappingSegment) {
            duplicatedSegment.startTime = overlappingSegment.endTime;
            duplicatedSegment.endTime = duplicatedSegment.startTime + duration;
            console.log(`Adjusted duplicated segment position to avoid overlap: ${duplicatedSegment.startTime}-${duplicatedSegment.endTime}`);
        }

        if (!layer.timeRanges) {
            layer.timeRanges = [];
        }

        layer.timeRanges.push(duplicatedSegment);

        console.log(`Duplicated segment from layer: ${layer.name} at position ${targetTime}`);

        updateTimelineDuration();

        if (duplicatedSegment.startTime >= state.viewEndTime || duplicatedSegment.endTime <= state.viewStartTime) {
            autoSwitchToTimeRange(duplicatedSegment.startTime);
        }

        requestAnimationFrame(() => {
            renderLayersList();
            renderTimelineBars();
            synchronizeHeights();
            synchronizeScrolling();
        });

        selectSegment(layer, duplicatedSegment);

        console.log(`Successfully duplicated and selected segment: ${duplicatedSegment.id}`);

        return duplicatedSegment;
    }

    function updatePlayhead() {
        if (!state.playhead || !state.timeRulerCanvas) return;

        const containerWidth = state.timeRulerCanvas.width;


        if (state.currentTime >= state.viewStartTime && state.currentTime < state.viewEndTime) {
            const relativeTime = state.currentTime - state.viewStartTime;
            const percent = relativeTime / state.pageSize;
            const x = percent * containerWidth;
            state.playhead.style.left = `${x}px`;
            state.playhead.style.display = 'block';
            state.playhead.style.backgroundColor = '#ff0000';
        } else {

            if (state.isPlaying) {

                if (state.currentTime < state.viewStartTime) {

                    state.playhead.style.left = '0px';
                    state.playhead.style.backgroundColor = '#ffa500';
                } else {

                    state.playhead.style.left = (containerWidth - 2) + 'px';
                    state.playhead.style.backgroundColor = '#00ff00';
                }
                state.playhead.style.display = 'block';
            } else {
                state.playhead.style.display = 'none';
            }
        }
    }

    function updateTimeDisplay() {
        const timeDisplay = document.getElementById('timeDisplay');
        if (!timeDisplay) return;

        const minutes = Math.floor(state.currentTime / 60);
        const seconds = state.currentTime % 60;
        const formattedTime = `${minutes.toString().padStart(2, '0')}:${seconds.toFixed(2).padStart(5, '0')}`;
        timeDisplay.textContent = formattedTime;

        if (!timeDisplay.hasAttribute('data-clickable')) {
            timeDisplay.setAttribute('data-clickable', 'true');
            timeDisplay.style.cursor = 'pointer';
            timeDisplay.title = 'Click to set time directly';

            timeDisplay.addEventListener('click', () => {
                const newTime = prompt(`Enter time (seconds, current: ${state.currentTime.toFixed(2)}s):`, state.currentTime.toFixed(2));
                if (newTime !== null && !isNaN(parseFloat(newTime))) {
                    state.currentTime = Math.max(0, Math.min(state.duration, parseFloat(newTime)));
                    updatePlayhead();
                    updateTimeDisplay();
                    console.log(`Timeline set to: ${state.currentTime.toFixed(2)}s`);
                }
            });
        }
    }

    function play() {
        if (state.isPlaying) return;

        const effectiveDuration = state.isLooping ? (state.loopDuration || state.totalDuration) : state.totalDuration;
        if (state.currentTime >= effectiveDuration - 0.1) {
            state.currentTime = 0;
        }

        state.isPlaying = true;
        const playStartTime = performance.now();
        state.startTime = playStartTime - (state.currentTime * 1000);
        state.lastFrameTime = playStartTime; 

        frameDropCount = 0;
        totalFrames = 0;
        performanceIssueDetected = false;


        state.audioTracks.forEach(track => {
            track.isPlaying = false;
            track.currentSegment = null;
            track.lastPositionUpdate = null;
            track.lastPauseCheck = null;
            if (!track.audio.paused) {
                track.audio.pause();
            }
        });

        const playPauseBtn = document.getElementById('playPauseBtn');
        if (playPauseBtn) {
            playPauseBtn.textContent = '⏸';
            playPauseBtn.classList.add('playing');
        }

        animate();
        console.log('Timeline playback started with clean audio state');
    }

    function pause() {
        state.isPlaying = false;

        const playPauseBtn = document.getElementById('playPauseBtn');
        if (playPauseBtn) {
            playPauseBtn.textContent = '▶';
            playPauseBtn.classList.remove('playing');
        }

        if (state.animationId) {
            cancelAnimationFrame(state.animationId);
        }

        state.audioTracks.forEach(track => {
            if (track.isPlaying) {
                track.audio.pause();
                track.isPlaying = false;
                track.currentSegment = null;
            }
        });
    }

    function stop() {
        pause();
        state.currentTime = 0;
        updatePlayhead();
        updateTimeDisplay();
        stopAllGltfAnimations();
        state.audioTracks.forEach(track => {
            track.audio.pause();
            track.audio.currentTime = 0;
            track.isPlaying = false;
        });
    }

    function stopAllGltfAnimations() {
        if (!imageLayers) return;

        imageLayers.forEach(layer => {
            if (layer.type === 'gltf' && layer.gltf && layer.gltf.animations) {
                layer.gltf.animations.forEach((clip, index) => {
                    const action = layer[`animation_${index}`];
                    if (action) {
                        action.stop();
                        action.weight = 0;
                        action.enabled = false;
                        console.log(`Stopped GLTF animation ${index} for layer ${layer.name}`);
                    }
                });
            }
        });
    }

    let frameDropCount = 0;
    let totalFrames = 0;
    let performanceIssueDetected = false;

    function animate() {
        if (!state.isPlaying) return;

        const now = performance.now();
        const rawDelta = (now - (state.lastFrameTime || now)) / 1000;

        totalFrames++;
        if (rawDelta > 1 / 30) { 
            frameDropCount++;
            if (frameDropCount > 10 && !performanceIssueDetected) {
                performanceIssueDetected = true;
            }
        }

        const maxDelta = performanceIssueDetected ? 1 / 15 : 1 / 20; 
        const cappedDelta = Math.min(rawDelta, maxDelta);

        const previousTime = state.currentTime;
        state.currentTime = Math.max(0, previousTime + cappedDelta);
        state.lastFrameTime = now;

        const effectiveDuration = state.isLooping ? (state.loopDuration || state.totalDuration) : state.totalDuration;

        if (state.currentTime >= effectiveDuration) {
            if (state.isLooping) {

                const overshoot = state.currentTime - effectiveDuration;
                state.currentTime = overshoot;
                state.startTime = now - (state.currentTime * 1000);
                state.lastFrameTime = now;

                frameDropCount = 0;
                totalFrames = 0;
                performanceIssueDetected = false;


                state.audioTracks.forEach(track => {
                    track.audio.pause();
                    track.audio.currentTime = 0;
                    track.isPlaying = false;
                    track.currentSegment = null;
                    track.lastPositionUpdate = null; // Use null to ensure clean state 
                    track.lastPauseCheck = null; // Reset pause checking as well
                });

                setTimeout(() => {
                    state.audioTracks.forEach(track => {
                        if (!track.isPlaying) {
                            track.audio.currentTime = 0;
                        }
                    });
                }, 10);

                if (state.currentPage !== 0) {
                    goToPage(0, false);
                }
            } else {
                state.currentTime = effectiveDuration;
                pause();
                updatePlayhead();
                updateTimeDisplay();
                return;
            }
        }

        if (state.currentTime >= state.viewEndTime) {

            const totalPages = Math.ceil(state.totalDuration / state.pageSize);
            if (state.currentPage < totalPages - 1) {
                goToPage(state.currentPage + 1, true);
            }
        } else if (state.currentTime < state.viewStartTime) {

            autoSwitchToTimeRange(state.currentTime);
        }

        state.audioTracks.forEach(track => {
            let trackHasActiveSegment = false;
            let currentSegment = null;
            track.segments.forEach(segment => {
                const shouldPlay = state.currentTime >= segment.startTime && state.currentTime < segment.endTime;

                if (shouldPlay && !track.muted) {
                    trackHasActiveSegment = true;
                    currentSegment = segment;
                }
            });

            if (trackHasActiveSegment && currentSegment) {
                const isNewSegment = !track.currentSegment || track.currentSegment.id !== currentSegment.id;
                if (isNewSegment) {
                    track.isPlaying = true;
                    track.currentSegment = currentSegment;
                    
                    // Calculate precise audio position based on timeline position
                    const timelineElapsed = Math.max(0, state.currentTime - currentSegment.startTime);
                    const audioRangeDuration = currentSegment.audioEndTime - currentSegment.audioStartTime;
                    let actualAudioPosition;
                    
                    if (audioRangeDuration > 0) {
                        const loopPosition = timelineElapsed % audioRangeDuration;
                        actualAudioPosition = currentSegment.audioStartTime + loopPosition;
                    } else {
                        actualAudioPosition = currentSegment.audioStartTime;
                    }

                    // Ensure audio position is within valid bounds
                    const finalAudioPosition = Math.max(0, Math.min(actualAudioPosition, track.duration || 0));
                    track.audio.currentTime = finalAudioPosition;
                    
                    const calculatedVolume = clampVolume(currentSegment.volume * (track.volume || 1));
                    track.audio.volume = calculatedVolume;

                    track.lastPositionUpdate = state.currentTime;

                    track.audio.play().catch(e => console.log('Audio play failed:', e));

                    console.log(`Started audio segment: ${currentSegment.name} at timeline ${state.currentTime.toFixed(2)}s, audio position ${finalAudioPosition.toFixed(2)}s (range: ${currentSegment.audioStartTime.toFixed(2)}-${currentSegment.audioEndTime.toFixed(2)}s)`);
                } else {
                    // Update volume for continuing segment
                    const calculatedVolume = clampVolume(currentSegment.volume * (track.volume || 1));
                    track.audio.volume = calculatedVolume;

                    // Periodic sync check - only sync if we haven't updated recently
                    const lastUpdateTime = track.lastPositionUpdate;
                    const timeSinceUpdate = lastUpdateTime !== null ? (state.currentTime - lastUpdateTime) : 999;
                    
                    if (timeSinceUpdate > 2.0) {
                        const timelineElapsed = Math.max(0, state.currentTime - currentSegment.startTime);
                        const audioRangeDuration = currentSegment.audioEndTime - currentSegment.audioStartTime;
                        let expectedAudioPosition;
                        
                        if (audioRangeDuration > 0) {
                            const loopPosition = timelineElapsed % audioRangeDuration;
                            expectedAudioPosition = currentSegment.audioStartTime + loopPosition;
                        } else {
                            expectedAudioPosition = currentSegment.audioStartTime;
                        }

                        const expectedBounded = Math.max(0, Math.min(expectedAudioPosition, track.duration || 0));
                        const currentAudioTime = track.audio.currentTime;
                        
                        // Only sync if there's a significant drift (more than 1 second)
                        if (Math.abs(currentAudioTime - expectedBounded) > 1.0) {
                            track.audio.currentTime = expectedBounded;
                            track.lastPositionUpdate = state.currentTime;
                            console.log(`Audio sync: ${track.name} corrected from ${currentAudioTime.toFixed(2)}s to ${expectedBounded.toFixed(2)}s`);
                        }
                    }
                }
            } else if (!trackHasActiveSegment && track.isPlaying) {
                track.isPlaying = false;
                track.currentSegment = null;
                track.audio.pause();
                track.lastPositionUpdate = null;
                track.lastPauseCheck = null;
                console.log(`Stopped audio track: ${track.name}`);
            }
        });

        state.audioTracks.forEach(track => {
            if (track.isPlaying && track.currentSegment) {
                // Check if audio has gone beyond the intended segment range
                const currentAudioTime = track.audio.currentTime;
                const segment = track.currentSegment;
                
                if (currentAudioTime < segment.audioStartTime || currentAudioTime >= segment.audioEndTime) {
                    console.log(`Audio ${track.name} went beyond range (${currentAudioTime.toFixed(2)}s), stopping. Expected range: ${segment.audioStartTime.toFixed(2)}s-${segment.audioEndTime.toFixed(2)}s`);
                    track.audio.pause();
                    track.isPlaying = false;
                    track.currentSegment = null;
                    track.lastPositionUpdate = null;
                    return; // Skip other checks for this track
                }
                
                // Only check for unexpected pauses every 500ms to avoid spam
                const now = performance.now();
                const timeSinceLastCheck = now - (track.lastPauseCheck || 0);
                
                if (timeSinceLastCheck > 500) { // Check every 500ms
                    track.lastPauseCheck = now;
                    
                    if (track.audio.paused && !track.audio.ended) {
                        // Only restart if the audio should be playing and hasn't been manually paused
                        const shouldBePlayingNow = state.currentTime >= track.currentSegment.startTime && 
                                                   state.currentTime < track.currentSegment.endTime;
                        
                        if (shouldBePlayingNow) {
                            console.warn(`Audio track ${track.name} was paused unexpectedly, attempting restart...`);
                            track.audio.play().catch(e => {
                                console.log('Audio restart failed (user interaction may be required):', e);
                                // Don't spam restart attempts if play() fails
                                track.lastPauseCheck = now + 2000; // Wait 2 seconds before next check
                            });
                        }
                    }
                }

                if (track.audio.ended) {
                    console.log(`Audio track ${track.name} reached end naturally`);
                    track.isPlaying = false;
                    track.currentSegment = null;
                }
            }
        });

        if (state.currentTime % 0.1 < cappedDelta * 2) {
            updatePlayhead();
            updateTimeDisplay();
        }

        if (state.currentTime % 0.05 < cappedDelta * 2) {
            applyEffects();
        }

        state.animationId = requestAnimationFrame(() => animate());
    }

    function previousFrame() {
        state.currentTime = Math.max(0, state.currentTime - 1 / 30);

        autoSwitchToTimeRange(state.currentTime);

        updatePlayhead();
        updateTimeDisplay();
    }

    function nextFrame() {
        state.currentTime = Math.min(state.totalDuration, state.currentTime + 1 / 30);


        autoSwitchToTimeRange(state.currentTime);

        updatePlayhead();
        updateTimeDisplay();
    }

    function jumpToStart() {
        state.currentTime = 0;


        if (state.currentPage !== 0) {
            goToPage(0, false);
        }

        updatePlayhead();
        updateTimeDisplay();
        console.log('Timeline jumped to start');
    }

    function jumpToEnd() {
        state.currentTime = state.totalDuration;


        const lastPage = Math.ceil(state.totalDuration / state.pageSize) - 1;
        if (state.currentPage !== lastPage) {
            goToPage(lastPage, false);
        }

        updatePlayhead();
        updateTimeDisplay();
        console.log('Timeline jumped to end');
    }

    function setTime(timeInSeconds) {
        state.currentTime = Math.max(0, Math.min(state.totalDuration, timeInSeconds));

        autoSwitchToTimeRange(state.currentTime);
        state.audioTracks.forEach(track => {
            const shouldPlay = state.currentTime >= track.startTime && state.currentTime < track.endTime;

            if (shouldPlay && !track.muted) {
                const audioTime = state.currentTime - track.startTime;
                if (audioTime >= 0 && audioTime < (track.duration || Infinity)) {
                    track.audio.currentTime = audioTime;
                    if (state.isPlaying && !track.isPlaying) {
                        track.isPlaying = true;
                        track.audio.play().catch(e => console.log('Audio sync play failed:', e));
                    }
                }
            } else if (track.isPlaying) {
                track.audio.pause();
                track.isPlaying = false;
            }
        });

        updatePlayhead();
        updateTimeDisplay();
    }

    function skipBack(seconds = 5) {
        state.currentTime = Math.max(0, state.currentTime - seconds);

        autoSwitchToTimeRange(state.currentTime);

        updatePlayhead();
        updateTimeDisplay();
    }

    function skipForward(seconds = 5) {
        state.currentTime = Math.min(state.totalDuration, state.currentTime + seconds);

        autoSwitchToTimeRange(state.currentTime);

        updatePlayhead();
        updateTimeDisplay();
    }

    function updateZoom(zoomValue) {
        state.zoom = zoomValue;
        drawTimeRuler();
        renderTimelineBars();

        const zoomDisplay = document.getElementById('zoomDisplay');
        if (zoomDisplay) {
            zoomDisplay.textContent = `${zoomValue.toFixed(1)}x`;
        }
    }

    function refreshTracks() {
        setupTrackList();
    }

    function startLayerWatching() {
        state.lastLayerCount = (window.imageLayers || []).length;
        state.layerWatcher = setInterval(() => {
            checkLayerChanges();
        }, 250);
    }

    function checkLayerChanges() {
        const currentLayerCount = (window.imageLayers || []).length;

        if (currentLayerCount !== state.lastLayerCount) {
            console.log('Layer count changed:', state.lastLayerCount, '->', currentLayerCount);

            setupTrackList();

            state.lastLayerCount = currentLayerCount;
            renderLayersList();
            renderTimelineBars();

            if (currentLayerCount > 0) {
                const animationTimeline = document.getElementById('animationTimeline');
                const audioControls = document.getElementById('audioControls');

                if (animationTimeline && audioControls) {
                    const isAnimationTimelineVisible = animationTimeline.style.display === 'flex';

                    if (!isAnimationTimelineVisible) {
                        console.log('Auto-switching to animation timeline because layers were added');
                        switchToAnimationTimeline();
                    }
                }
            }
        }
    }

    function stopLayerWatching() {
        if (state.layerWatcher) {
            clearInterval(state.layerWatcher);
            state.layerWatcher = null;
        }
    }

    function importTimelineData(timelineData) {
        try {

            if (!timelineData || typeof timelineData !== 'object') {
                console.warn('Invalid timeline data provided');
                return false;
            }

            if (window.imageLayers) {
                console.log('ImageLayer IDs:', window.imageLayers.map(l => `${l.id}: ${l.name}`));
            }

            state.duration = timelineData.duration || 12;
            state.loopDuration = timelineData.loopDuration || 12;
            state.currentTime = timelineData.currentTime || 0;
            state.zoom = timelineData.zoom || 1;
            state.isPlaying = false;

            state.layers = [];

            if (timelineData.layers && Array.isArray(timelineData.layers)) {
                for (const layerData of timelineData.layers) {
                    const imageLayer = window.imageLayers?.find(l => l.id === layerData.id);
                    if (imageLayer) {

                        const timelineLayer = {
                            id: layerData.id,
                            name: layerData.name || imageLayer.name,
                            type: layerData.type || imageLayer.type,
                            visible: layerData.visible !== false,
                            timeRanges: []
                        };

                        if (layerData.timeRanges && Array.isArray(layerData.timeRanges)) {
                            timelineLayer.timeRanges = layerData.timeRanges.map(segment => {
                                return {
                                    id: segment.id,
                                    startTime: segment.startTime,
                                    endTime: segment.endTime,
                                    effect: segment.effect,
                                    parameters: { ...segment.parameters }
                                };
                            });
                        } else {
                            console.log(`No timeRanges found for layer ${layerData.name}`);
                        }

                        state.layers.push(timelineLayer);
                    } else {
                        const timelineLayer = {
                            id: layerData.id,
                            name: layerData.name || `Layer ${layerData.id}`,
                            type: layerData.type || 'image',
                            visible: layerData.visible !== false,
                            timeRanges: []
                        };

                        if (layerData.timeRanges && Array.isArray(layerData.timeRanges)) {
                            console.log(`Creating orphaned timeline layer with ${layerData.timeRanges.length} segments`);
                            timelineLayer.timeRanges = layerData.timeRanges.map(segment => ({
                                id: segment.id,
                                startTime: segment.startTime,
                                endTime: segment.endTime,
                                effect: segment.effect,
                                parameters: { ...segment.parameters }
                            }));
                        }

                        state.layers.push(timelineLayer);
                    }
                }
            }

            console.log(`Total timeline layers created: ${state.layers.length}`);
            const totalSegments = state.layers.reduce((total, layer) => total + (layer.timeRanges?.length || 0), 0);
            console.log(`Total segments imported: ${totalSegments}`);

            setTimeout(() => {

                const loopDurationInput = document.getElementById('timelineLoopDuration');
                if (loopDurationInput) {
                    loopDurationInput.value = state.loopDuration;
                    console.log(`Updated loop duration input field to: ${state.loopDuration}`);
                }

                drawTimeRuler();
                renderLayersList();
                renderTimelineBars();
                updateTimeDisplay();
                updatePlayhead();
                console.log('Timeline UI refreshed after import');
            }, 100);

            console.log(`Successfully imported ${state.layers.length} timeline layers with animation data`);

            return true;

        } catch (error) {
            console.error('Failed to import timeline data:', error);
            return false;
        }
    }

    function exportTimelineData() {
        const timelineData = {
            duration: state.duration,
            loopDuration: state.loopDuration,
            currentTime: state.currentTime,
            zoom: state.zoom,
            isPlaying: state.isPlaying,
            layers: state.layers.map(layer => ({
                id: layer.id,
                name: layer.name,
                type: layer.type,
                visible: layer.visible,
                timeRanges: layer.timeRanges.map(segment => ({
                    id: segment.id,
                    startTime: segment.startTime,
                    endTime: segment.endTime,
                    effect: segment.effect,
                    parameters: { ...segment.parameters }
                }))
            })),
            audioTracks: (state.audioTracks || []).map(track => ({
                id: track.id,
                name: track.name,
                visible: track.visible !== false,
                timeRanges: (track.segments || track.timeRanges || []).map(segment => ({
                    id: segment.id,
                    startTime: segment.startTime,
                    endTime: segment.endTime,
                    effect: segment.effect || 'volume',
                    parameters: {
                        ...segment.parameters,
                        audioStartTime: segment.audioStartTime,
                        audioEndTime: segment.audioEndTime,
                        volume: segment.volume
                    }
                }))
            }))
        };

        timelineData.totalSegments = state.layers.reduce((total, layer) => total + (layer.timeRanges?.length || 0), 0);
        timelineData.totalAudioSegments = (state.audioTracks || []).reduce((total, track) => total + ((track.segments || track.timeRanges)?.length || 0), 0);

        return timelineData;
    }

    // Return the public API
    return {
        init,
        play,
        pause,
        stop,

        // Time control
        previousFrame,
        nextFrame,
        jumpToStart,
        jumpToEnd,
        setTime,
        skipBack,
        skipForward,

        // Layer and segment management
        addSegment,
        deleteSegment,
        copySegment,
        duplicateSegmentAtPosition,
        selectSegment,
        toggleLayerVisibility,
        refreshTracks,
        synchronizeHeights,
        synchronizeScrolling,
        forceScrollSync,

        // Property updates
        updateSegmentProperty,
        updateSegmentParameter,
        updateCustomValues,
        updateAnimationSpeed,
        updateLivePreview,
        resetPosition,
        copyPosition,
        pastePosition,

        // Timeline control
        updateZoom,

        nextPage,
        previousPage,
        goToPage,
        setTotalDuration,
        autoSwitchToTimeRange,
        autoSwitchToCurrentTime: function () {
            autoSwitchToTimeRange(state.currentTime);
        },
        getCurrentPage: function () {
            return state.currentPage;
        },
        getTotalPages: function () {
            return Math.ceil(state.totalDuration / state.pageSize);
        },
        getPageInfo: function () {
            return {
                currentPage: state.currentPage + 1,
                totalPages: Math.ceil(state.totalDuration / state.pageSize),
                viewStartTime: state.viewStartTime,
                viewEndTime: state.viewEndTime,
                pageSize: state.pageSize
            };
        },

        // Data management
        importTimelineData,
        exportTimelineData,

        // UI refresh
        refreshUI: function () {
            console.log('Refreshing timeline UI...');
            drawTimeRuler();
            renderLayersList();
            renderTimelineBars();
            updateTimeDisplay();
            updatePlayhead();
            console.log('Timeline UI refreshed');
        },

        // Rendering
        renderLayersList,
        renderTimelineBars,
        updatePropertiesPanel,
        generateEffectDetailControls,

        // Layer watching
        startLayerWatching,
        stopLayerWatching,

        // State access (for debugging/external access)
        getState: () => state,
        getCurrentTime: () => state.currentTime,
        getDuration: () => state.duration,
        getIsPlaying: () => state.isPlaying,
        getSelectedSegment: () => state.selectedSegment,
        getLayers: () => state.layers,

        // Audio track management
        addAudioTrack,
        removeAudioTrack,
        updateAudioTrackVolume,
        toggleAudioTrackMute,
        getAudioTracks: () => state.audioTracks,
        syncAudioTracksFromGlobal,

        // Audio segment management
        addAudioSegment,
        addAudioSegmentWithRange,
        selectAudioSegment,
        copyAudioSegment,
        deleteAudioSegment,
        deleteAudioTrack,
        updateAudioSegmentProperty,
        getSelectedAudioSegment: () => state.selectedAudioSegment,


        // Animation
        applyEffects,
        applyEffectsWithMultiSupport,
        applyGltfAnimationEffect,
        stopAllGltfAnimations
    };
}


let timelineEditor = null;

// Timeline control functions
function switchToAnimationTimeline() {
    const audioControlsEl = document.getElementById('audioControls');
    if (audioControlsEl) {
        audioControlsEl.style.display = 'none';
    }
    const animationTimelineEl = document.getElementById('animationTimeline');
    if (animationTimelineEl) {
        animationTimelineEl.style.display = 'flex';
    }

    if (!timelineEditor) {
        timelineEditor = createAnimationTimelineEditor();
        timelineEditor.init();
    } else {

        timelineEditor.init();
        console.log('Refreshing timeline with current layers...');
        timelineEditor.refreshTracks();


        setTimeout(() => {
            try {
                timelineEditor.renderLayersList();
                timelineEditor.renderTimelineBars();


                if (window.updatePanelHeights) {
                    window.updatePanelHeights();
                }

                window.dispatchEvent(new Event('resize'));
            } catch (error) {
                console.error('Error refreshing timeline UI:', error);
            }
        }, 50);
    }

    try {
        const tracks = Array.isArray(window.audioTracks) ? window.audioTracks : [];
        if (timelineEditor && typeof timelineEditor.getState === 'function' && tracks.length > 0) {
            if (typeof timelineEditor.syncAudioTracksFromGlobal === 'function') {
                timelineEditor.syncAudioTracksFromGlobal();
            } else {
                const tState = timelineEditor.getState();
                console.log(`Syncing ${tracks.length} global audio tracks to timeline state`);
                tState.audioTracks = tracks.map(globalTrack => ({
                    id: globalTrack.id,
                    name: globalTrack.name,
                    type: 'audio',
                    audio: globalTrack.audio,
                    isPlaying: false,
                    currentSegment: null,
                    startTime: globalTrack.startTime || 0,
                    endTime: globalTrack.endTime || globalTrack.duration || 0,
                    duration: globalTrack.duration,
                    volume: globalTrack.audio?.volume || 0.8,
                    muted: globalTrack.audio?.muted || false,
                    solo: !!globalTrack.solo,
                    segments: Array.isArray(globalTrack.segments) ? globalTrack.segments.map(s => ({ ...s })) : [],
                    color: globalTrack.color || '#ffda35ff'
                }));
                console.log(`Timeline now has ${tState.audioTracks.length} audio tracks`);
            }
            timelineEditor.renderTimelineBars();
        }
    } catch (e) {
        console.warn('Failed to seed audio tracks into timeline:', e);
    }

    if (window.updatePanelHeights) {
        window.updatePanelHeights();
    }
    window.dispatchEvent(new Event('resize'));

    console.log(`Animation timeline opened with ${imageLayers?.length || 0} layers`);
    console.log(`Timeline has ${timelineEditor.getState().layers?.length || 0} timeline layers with animation data`);
}


function togglePlayback() {
    if (!timelineEditor) return;

    const state = timelineEditor.getState();
    if (state.isPlaying) {
        timelineEditor.pause();
    } else {
        timelineEditor.play();
    }
}

function stopPlayback() {
    if (!timelineEditor) return;
    timelineEditor.stop();
}

function previousFrame() {
    if (!timelineEditor) return;
    timelineEditor.previousFrame();
}

function previousFrame() {
    if (!timelineEditor) return;
    timelineEditor.nextFrame();
}


// Auto-update function for when layers change
function updateAnimationTimeline() {
    if (timelineEditor) {
        timelineEditor.refreshTracks();

        if (typeof imageLayers !== 'undefined' && imageLayers.length > 0) {
            const animationTimeline = document.getElementById('animationTimeline');
            const audioControls = document.getElementById('audioControls');

            if (animationTimeline && audioControls) {
                const isAnimationTimelineVisible = animationTimeline.style.display === 'flex';
                console.log('Current timeline visibility:', isAnimationTimelineVisible ? 'Animation Timeline' : 'Audio Timeline');

                if (!isAnimationTimelineVisible) {
                    console.log('Auto-switching to animation timeline due to layer update');
                    switchToAnimationTimeline();
                } else {
                    console.log('Animation timeline already visible, refreshing UI');
                    timelineEditor.renderLayersList();
                    timelineEditor.renderTimelineBars();
                }
            }
        }
    } else {


        timelineEditor = createAnimationTimelineEditor();
        timelineEditor.init();

        if (typeof imageLayers !== 'undefined' && imageLayers.length > 0) {
            setTimeout(() => {
                switchToAnimationTimeline();
            }, 100);
        }
    }
}

// Update timeline loop duration
function updateTimelineLoopDuration() {
    const loopDurationInput = document.getElementById('timelineLoopDuration');
    if (!loopDurationInput || !timelineEditor) return;

    const newLoopDuration = Math.max(0.5, parseFloat(loopDurationInput.value) || 12);

    const clampedValue = Math.min(100, Math.max(0.5, newLoopDuration));
    loopDurationInput.value = clampedValue;

    const state = timelineEditor.getState();
    state.loopDuration = clampedValue;

    timelineEditor.renderTimelineBars();
}

// Toggle timeline loop
function toggleTimelineLoop() {
    if (!timelineEditor) return;

    const state = timelineEditor.getState();
    state.isLooping = !state.isLooping;

    const loopBtn = document.getElementById('loopBtn');
    if (loopBtn) {
        if (state.isLooping) {
            loopBtn.style.background = '#4CAF50';
            loopBtn.style.color = 'white';
            loopBtn.title = 'Loop: ON - Click to disable';
        } else {
            loopBtn.style.background = '';
            loopBtn.style.color = '';
            loopBtn.title = 'Loop: OFF - Click to enable';
        }
    }

}

// Global function to be called when layers are added/removed
window.onLayersChanged = function () {
    updateAnimationTimeline();
};

function onLayerAdded() {

    if (timelineEditor) {
        timelineEditor.refreshTracks();

        const animationTimeline = document.getElementById('animationTimeline');
        const hasLayers = typeof imageLayers !== 'undefined' && imageLayers.length > 0;
        const isTimelineVisible = animationTimeline.style.display === 'flex';

        if (hasLayers && !isTimelineVisible) {
            console.log('Auto-switching to animation timeline due to layer update');
            switchToAnimationTimeline();
        }
    } else {

        updateAnimationTimeline();
    }
}
window.onLayerAdded = onLayerAdded;

// Global wrapper functions for timeline editor properties
window.updateCustomValues = function () {
    console.log('Global updateCustomValues called');
    if (window.timelineEditor && typeof window.timelineEditor.updateCustomValues === 'function') {
        window.timelineEditor.updateCustomValues();
    } else {
        console.error('Timeline editor or updateCustomValues function not available');
    }
};

window.updateAnimationSpeed = function () {
    console.log('Global updateAnimationSpeed called');
    if (window.timelineEditor && typeof window.timelineEditor.updateAnimationSpeed === 'function') {
        window.timelineEditor.updateAnimationSpeed();
    } else {
        console.error('Timeline editor or updateAnimationSpeed function not available');
    }
};

// Global function to add audio tracks to the timeline
window.addAudioToTimeline = function (files) {
    console.log('Adding audio tracks to timeline:', files.length);

    if (!timelineEditor) {
        console.error('Timeline editor not initialized');
        return;
    }

    for (let file of files) {
        const audioTrack = timelineEditor.addAudioTrack(file);
        console.log(`Added audio track to timeline: ${audioTrack.name}`);
    }
};


document.addEventListener('DOMContentLoaded', function () {
    if (!timelineEditor) {
        timelineEditor = createAnimationTimelineEditor();
        timelineEditor.init();
    }
});
