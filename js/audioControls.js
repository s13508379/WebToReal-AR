let controlsHeightChanged = false;
let globalTimeline = {
    isPlaying: false,
    startTime: 0,
    currentTime: 0,
    duration: 0,
    loop: true,
    animationId: null
};


function updateTimelineDuration() {
    let maxEndTime = 0;
    audioTracks.forEach(track => {
        if (track.endTime && track.endTime > maxEndTime) {
            maxEndTime = track.endTime;
        }
    });
    globalTimeline.duration = maxEndTime;

}

function playTimeline() {
    if (globalTimeline.isPlaying) {
        stopTimeline();
        return;
    }

    globalTimeline.isPlaying = true;
    globalTimeline.startTime = Date.now();
    globalTimeline.currentTime = 0;

    const playBtn = document.getElementById('timeline-play-btn');
    if (playBtn) {
        playBtn.textContent = 'Stop Timeline';
        playBtn.style.background = '#ff4444';
    }

    console.log(`Starting timeline playback (Duration: ${globalTimeline.duration}s, Loop: ${globalTimeline.loop})`);

    updateTimeline();
}

function stopTimeline() {
    globalTimeline.isPlaying = false;
    globalTimeline.currentTime = 0;

    if (globalTimeline.animationId) {
        cancelAnimationFrame(globalTimeline.animationId);
        globalTimeline.animationId = null;
    }

    const playBtn = document.getElementById('timeline-play-btn');
    if (playBtn) {
        playBtn.textContent = 'Play Timeline';
        playBtn.style.background = '#4CAF50';
    }

    audioTracks.forEach(track => {
        track.audio.pause();
        track.audio.currentTime = 0;
        track.timelineActive = false;

        const timeDisplay = document.getElementById(`time-${track.id}`);
        if (timeDisplay) {
            timeDisplay.textContent = '0:00';
        }
    });

    const currentSpan = document.getElementById('timeline-current');
    if (currentSpan) {
        currentSpan.textContent = '0:00';
    }

    console.log('Timeline stopped and reset');
}

function updateTimeline() {
    if (!globalTimeline.isPlaying) return;

    const elapsed = (Date.now() - globalTimeline.startTime) / 1000;
    globalTimeline.currentTime = elapsed;

    if (elapsed % 0.1 < 0.016) { 
        const currentSpan = document.getElementById('timeline-current');
        if (currentSpan) {
            const minutes = Math.floor(elapsed / 60);
            const seconds = Math.floor(elapsed % 60);
            currentSpan.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
        }
    }

    if (elapsed >= globalTimeline.duration) {
        if (globalTimeline.loop) {
            console.log('Timeline loop - restarting');
            globalTimeline.startTime = Date.now();
            globalTimeline.currentTime = 0;
            audioTracks.forEach(track => {
                track.audio.pause();
                track.audio.currentTime = 0;
                track.timelineActive = false;
            });
        } else {
            stopTimeline();
            return;
        }
    }

    audioTracks.forEach(track => {
        const shouldPlay = elapsed >= track.startTime && elapsed < track.endTime;

        if (shouldPlay && !track.timelineActive) {
            track.timelineActive = true;
            track.audio.currentTime = 0;
            track.audio.play().catch(e => console.log('Audio play failed:', e));

        } else if (!shouldPlay && track.timelineActive) {
            track.timelineActive = false;
            track.audio.pause();
            track.audio.currentTime = 0;
        }
 
        if (track.timelineActive && elapsed % 0.2 < 0.016) { 
            const timeDisplay = document.getElementById(`time-${track.id}`);
            if (timeDisplay) {
                const trackTime = track.audio.currentTime;
                const minutes = Math.floor(trackTime / 60);
                const seconds = Math.floor(trackTime % 60);
                timeDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
            }
        }
    });

    globalTimeline.animationId = requestAnimationFrame(updateTimeline);
}




async function getAudioBlobFromElement(audioElement) {
    return new Promise((resolve, reject) => {
        try {
            if (audioElement.src.startsWith('blob:')) {
                fetch(audioElement.src)
                    .then(response => response.blob())
                    .then(blob => resolve(blob))
                    .catch(reject);
            } else {
                fetch(audioElement.src)
                    .then(response => {
                        if (!response.ok) {
                            throw new Error(`HTTP error! status: ${response.status}`);
                        }
                        return response.blob();
                    })
                    .then(blob => resolve(blob))
                    .catch(reject);
            }
        } catch (error) {
            reject(error);
        }
    });
}