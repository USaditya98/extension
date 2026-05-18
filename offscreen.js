let mediaRecorder;
let recordedChunks = [];
let stream;
let timerInterval;
let lastStartTime = 0;
let accumulatedTime = 0;

// Listen for messages from the background service worker
chrome.runtime.onMessage.addListener(async (message) => {
    if (message.target !== 'offscreen') return;

    console.log('Offscreen received message:', message.action);

    if (message.action === 'START_RECORDING') {
        startRecording(message.constraints);
    } else if (message.action === 'STOP_RECORDING') {
        stopRecording();
    } else if (message.action === 'GET_RECORDING_STATE') {
        chrome.runtime.sendMessage({
            action: 'RECORDING_STATE_UPDATE',
            state: mediaRecorder ? mediaRecorder.state : 'inactive',
            accumulatedTime,
            lastStartTime
        });
    }
});

async function startRecording(constraints) {
    try {
        console.log('Requesting display media with constraints:', constraints);
        
        // This must be triggered by a user gesture in the popup
        // which is passed through the message system in MV3
        stream = await navigator.mediaDevices.getDisplayMedia(constraints);
        
        mediaRecorder = new MediaRecorder(stream, {
            mimeType: 'video/webm;codecs=vp9,opus'
        });
        
        recordedChunks = [];

        mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                recordedChunks.push(event.data);
            }
        };

        mediaRecorder.onstart = () => {
            console.log('MediaRecorder started');
            lastStartTime = Date.now();
            accumulatedTime = 0;
            timerInterval = setInterval(() => {
                const totalMs = accumulatedTime + (Date.now() - lastStartTime);
                chrome.runtime.sendMessage({ action: 'TIMER_UPDATE', totalMs });
            }, 1000);
            chrome.runtime.sendMessage({ action: 'RECORDING_STARTED' });
        };

        mediaRecorder.onstop = () => {
            console.log('MediaRecorder stopped');
            clearInterval(timerInterval);
            
            const blob = new Blob(recordedChunks, { type: 'video/webm' });
            const url = URL.createObjectURL(blob);
            
            // Send to background for reliable download
            chrome.runtime.sendMessage({ 
                action: 'DOWNLOAD_RECORDING', 
                url: url 
            });
            
            stream.getTracks().forEach(track => track.stop());
            chrome.runtime.sendMessage({ action: 'RECORDING_STOPPED' });
        };

        mediaRecorder.start(1000); // Collect data every second
        
        // Handle case where user clicks "Stop Sharing" in the browser UI
        stream.getVideoTracks()[0].onended = () => {
            stopRecording();
        };

    } catch (err) {
        console.error('Failed to start recording in offscreen:', err);
        chrome.runtime.sendMessage({ action: 'RECORDING_FAILED', error: err.message });
    }
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
    }
}
