(function() {
    let zenModeEnabled = false;
    let isDistractingSite = false;
    let shieldEl = null;
    let timerInterval = null;

    const DISTRACTING_CATEGORIES = ['Entertainment', 'Shopping', 'Song'];

    function getDomain() {
        return window.location.hostname.replace(/^www\./, '');
    }

    async function checkZenState() {
        try {
            const data = await chrome.storage.local.get(['zenModeEnabled', 'usageStats', 'customCategories']);
            zenModeEnabled = data.zenModeEnabled || false;
            
            const domain = getDomain();
            const customCats = data.customCategories || {};
            
            // Check if this domain is considered distracting
            let category = customCats[domain];
            if (!category) {
                // Fallback to basic keyword matching if stats not available
                const entertainment = ['youtube.com', 'netflix.com', 'instagram.com', 'facebook.com', 'twitter.com', 'x.com', 'reddit.com', 'tiktok.com', 'twitch.tv'];
                const shopping = ['amazon.', 'ebay.', 'flipkart.', 'walmart.'];
                if (entertainment.some(k => domain.includes(k))) category = 'Entertainment';
                else if (shopping.some(k => domain.includes(k))) category = 'Shopping';
            }

            isDistractingSite = DISTRACTING_CATEGORIES.includes(category);

            if (zenModeEnabled && isDistractingSite) {
                showShield();
            } else {
                removeShield();
            }
        } catch (e) {
            console.error('Zen Shield error:', e);
        }
    }

    function showShield() {
        if (shieldEl) return;

        shieldEl = document.createElement('div');
        shieldEl.id = 'capture-pro-zen-shield';
        shieldEl.innerHTML = `
            <div class="zen-card">
                <div class="zen-icon">🧘</div>
                <h1 class="zen-title">Focus Mode Active</h1>
                <p class="zen-subtitle">This site is categorized as <b>Distracting</b>. Your current session is dedicated to Deep Work.</p>
                
                <div class="zen-timer" id="zen-timer-display">Focusing for your future</div>
                
                <div class="zen-actions">
                    <button class="zen-btn zen-btn-primary" id="zen-back-btn">Return to Focus</button>
                    <button class="zen-btn zen-btn-ghost" id="zen-bypass-btn">I need this for work (10s)</button>
                </div>
            </div>
        `;

        document.documentElement.appendChild(shieldEl);
        
        // Trigger animation
        setTimeout(() => shieldEl.classList.add('visible'), 10);

        document.getElementById('zen-back-btn').onclick = () => {
            window.history.back();
            if (window.history.length <= 1) window.close();
        };

        const bypassBtn = document.getElementById('zen-bypass-btn');
        let countdown = 10;
        
        bypassBtn.onclick = () => {
            if (countdown > 0) return;
            removeShield(true); // Temporary bypass
        };

        timerInterval = setInterval(() => {
            if (countdown > 0) {
                countdown--;
                bypassBtn.textContent = `I need this for work (${countdown}s)`;
            } else {
                bypassBtn.textContent = 'Proceed to Site';
                bypassBtn.style.color = '#f1f5f9';
                bypassBtn.style.borderColor = 'var(--zen-primary)';
                clearInterval(timerInterval);
            }
        }, 1000);

        // Prevent scrolling
        document.body.style.overflow = 'hidden';
    }

    function removeShield(temporary = false) {
        if (!shieldEl) return;
        
        shieldEl.classList.remove('visible');
        setTimeout(() => {
            if (shieldEl && shieldEl.parentNode) {
                shieldEl.parentNode.removeChild(shieldEl);
            }
            shieldEl = null;
            document.body.style.overflow = '';
        }, 500);

        if (timerInterval) clearInterval(timerInterval);
        
        if (temporary) {
            // Re-check after 15 minutes
            setTimeout(checkZenState, 15 * 60 * 1000);
        }
    }

    // Listen for storage changes (toggling Zen Mode)
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.zenModeEnabled) {
            checkZenState();
        }
    });

    // Initial check
    checkZenState();
})();
