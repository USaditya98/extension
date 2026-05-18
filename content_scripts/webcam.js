(function() {
    if (window.captureProWebcamLoaded) return;
    window.captureProWebcamLoaded = true;

    let container, video, stream;

    async function init() {
        try {
            stream = await navigator.mediaDevices.getUserMedia({ 
                video: { width: 320, height: 240 }, 
                audio: false 
            });

            container = document.createElement('div');
            container.className = 'capture-pro-webcam-container';
            
            video = document.createElement('video');
            video.className = 'capture-pro-webcam-video';
            video.srcObject = stream;
            video.autoplay = true;
            video.playsInline = true;
            video.muted = true;

            const closeBtn = document.createElement('div');
            closeBtn.className = 'capture-pro-webcam-close';
            closeBtn.innerHTML = '×';
            closeBtn.onclick = stop;

            container.appendChild(video);
            container.appendChild(closeBtn);
            document.body.appendChild(container);

            makeDraggable(container);
        } catch (err) {
            console.error('Webcam access denied:', err);
            window.captureProWebcamLoaded = false;
        }
    }

    function makeDraggable(el) {
        let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
        el.onmousedown = dragMouseDown;

        function dragMouseDown(e) {
            e.preventDefault();
            pos3 = e.clientX;
            pos4 = e.clientY;
            document.onmouseup = closeDragElement;
            document.onmousemove = elementDrag;
        }

        function elementDrag(e) {
            e.preventDefault();
            pos1 = pos3 - e.clientX;
            pos2 = pos4 - e.clientY;
            pos3 = e.clientX;
            pos4 = e.clientY;
            el.style.top = (el.offsetTop - pos2) + "px";
            el.style.left = (el.offsetLeft - pos1) + "px";
            el.style.bottom = 'auto';
            el.style.right = 'auto';
        }

        function closeDragElement() {
            document.onmouseup = null;
            document.onmousemove = null;
        }
    }

    function stop() {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }
        container?.remove();
        window.captureProWebcamLoaded = false;
    }

    init();

    // Listen for stop message
    chrome.runtime.onMessage.addListener((message) => {
        if (message.action === 'STOP_WEBCAM') {
            stop();
        }
    });
})();
