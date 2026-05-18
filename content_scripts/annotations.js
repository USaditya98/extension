(function() {
    if (window.captureProAnnotationsLoaded) return;
    window.captureProAnnotationsLoaded = true;

    let canvas, ctx;
    let isDrawing = false;
    let currentTool = 'none';
    let color = '#6366f1';
    let lastX = 0;
    let lastY = 0;

    function init() {
        canvas = document.createElement('canvas');
        canvas.id = 'capture-pro-canvas';
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        document.body.appendChild(canvas);
        ctx = canvas.getContext('2d');

        const toolbar = document.createElement('div');
        toolbar.className = 'capture-pro-annotation-toolbar';
        toolbar.innerHTML = `
            <button class="capture-pro-tool-btn" data-tool="pen" title="Pen">✎</button>
            <button class="capture-pro-tool-btn" data-tool="highlighter" title="Highlighter">🖌</button>
            <button class="capture-pro-tool-btn" data-tool="eraser" title="Eraser">⌫</button>
            <button class="capture-pro-tool-btn" data-tool="clear" title="Clear All">🗑</button>
        `;
        document.body.appendChild(toolbar);

        toolbar.addEventListener('click', (e) => {
            const btn = e.target.closest('.capture-pro-tool-btn');
            if (!btn) return;

            const tool = btn.dataset.tool;
            if (tool === 'clear') {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                return;
            }

            if (currentTool === tool) {
                currentTool = 'none';
                btn.classList.remove('active');
                canvas.classList.remove('active');
            } else {
                toolbar.querySelectorAll('.capture-pro-tool-btn').forEach(b => b.classList.remove('active'));
                currentTool = tool;
                btn.classList.add('active');
                canvas.classList.add('active');
            }
        });

        canvas.addEventListener('mousedown', startDrawing);
        canvas.addEventListener('mousemove', draw);
        canvas.addEventListener('mouseup', stopDrawing);
        canvas.addEventListener('mouseout', stopDrawing);

        window.addEventListener('resize', () => {
            const temp = ctx.getImageData(0, 0, canvas.width, canvas.height);
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            ctx.putImageData(temp, 0, 0);
        });
    }

    function startDrawing(e) {
        if (currentTool === 'none') return;
        isDrawing = true;
        [lastX, lastY] = [e.clientX, e.clientY];
    }

    function draw(e) {
        if (!isDrawing || currentTool === 'none') return;

        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(e.clientX, e.clientY);

        if (currentTool === 'pen') {
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.globalAlpha = 1.0;
            ctx.lineCap = 'round';
            ctx.stroke();
        } else if (currentTool === 'highlighter') {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 20;
            ctx.globalAlpha = 0.3;
            ctx.lineCap = 'square';
            ctx.stroke();
        } else if (currentTool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineWidth = 30;
            ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
        }

        [lastX, lastY] = [e.clientX, e.clientY];
    }

    function stopDrawing() {
        isDrawing = false;
    }

    init();

    // Listen for stop message
    chrome.runtime.onMessage.addListener((message) => {
        if (message.action === 'STOP_ANNOTATIONS') {
            canvas?.remove();
            document.querySelector('.capture-pro-annotation-toolbar')?.remove();
            window.captureProAnnotationsLoaded = false;
        }
    });
})();
