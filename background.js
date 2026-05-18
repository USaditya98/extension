// Service worker for Chrome Extension MV3
let currentSession = null;
let sessionUpdateQueue = Promise.resolve();
let focusModeEnabled = false;

// Sensitive Tab Tracking
const SENSITIVE_KEYWORDS = ['admin', 'console.aws.amazon.com', 'stripe.com/dashboard', 'digitalocean.com', 'heroku.com', 'vault', 'secrets', 'prod-'];
const SENSITIVE_TIMEOUT_MS = 30 * 60000; 
let sensitiveTabs = {}; 
let zenModeEnabled = false;

// Project Mapping State
let projectConfigs = []; // [{name: 'Project A', keywords: ['repo1', 'localhost:3000']}]

// Categorization Engine
const CATEGORIES = {
    PRODUCTIVITY: [
        'github', 'gitlab', 'bitbucket', 'stackoverflow', 'stackexchange', 'developer',
        'docs', 'notion', 'linear', 'jira', 'trello', 'figma', 'localhost',
        '127.0.0.1', 'vercel', 'netlify', 'aws', 'azure', 'cloudflare',
        'openai', 'npmjs', 'mdn', 'w3schools', 'console', 'dashboard', 'supabase',
        'firebase', 'railway', 'render', 'sentry', 'datadog', 'postman'
    ],
    SONG: [
        'spotify', 'soundcloud', 'music.youtube.com', 'music.apple.com', 'pandora', 
        'jiosaavn', 'gaana', 'wynk', 'hungama'
    ],
    ENTERTAINMENT: [
        'youtube.com', 'netflix', 'instagram', 'facebook', 'twitter', 'x.com',
        'reddit', 'tiktok', 'twitch', 'hotstar', 'primevideo', 'disneyplus', 
        'hulu', 'hbomax', '9gag', 'buzzfeed', 'roblox', 'steampowered', 'epicgames',
        'espn', 'cricbuzz'
    ],
    SHOPPING: [
        'amazon', 'ebay', 'flipkart', 'myntra', 'walmart', 'target', 'aliexpress', 
        'temu', 'ajio', 'meesho'
    ],
    RESEARCH: [
        'google.com', 'bing.com', 'duckduckgo', 'wikipedia', 'quora', 'chatgpt', 
        'gemini.google', 'claude.ai', 'perplexity'
    ]
};

let customCategories = {};

// Context Switch Detector State
let activationHistory = []; 
const SWITCH_WINDOW_MS = 10 * 60 * 1000;
const SWITCH_THRESHOLD = 18;

// Deep Work Tracking
const DEEP_WORK_THRESHOLD = 20 * 60000; 

const MIN_SESSION_MS = 1000;

function getDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getDomain(url) {
    try {
        if (!url || url.startsWith('chrome://') || url.startsWith('about:')) return 'Browser pages';
        const parsedUrl = new URL(url);
        if (parsedUrl.protocol === 'chrome-extension:') return 'Extensions';
        return parsedUrl.hostname.replace(/^www\./, '');
    } catch (e) { return 'Unknown'; }
}

function matchProject(url, title) {
    const text = (url + ' ' + title).toLowerCase();
    for (const project of projectConfigs) {
        if (project.keywords.some(k => text.includes(k.toLowerCase()))) {
            return project.name;
        }
    }
    return null;
}

function getCategory(url, domain) {
    const d = domain.toLowerCase();
    
    // 1. Check Custom Categories first
    if (customCategories[d]) return customCategories[d];

    const fullUrl = url.toLowerCase();
    if (CATEGORIES.SONG.some(k => fullUrl.includes(k))) return 'Song';
    if (CATEGORIES.PRODUCTIVITY.some(k => d.includes(k))) return 'Productivity';
    if (CATEGORIES.SHOPPING.some(k => d.includes(k))) return 'Shopping';
    if (CATEGORIES.ENTERTAINMENT.some(k => d.includes(k))) return 'Entertainment';
    if (CATEGORIES.RESEARCH.some(k => d.includes(k) || fullUrl.includes(k))) return 'Research';
    
    return 'General';
}

function createSession(tab) {
    const domain = getDomain(tab.url);
    return {
        url: tab.url,
        domain: domain,
        category: getCategory(tab.url, domain),
        title: tab.title || '',
        icon: tab.favIconUrl || '',
        startTime: Date.now()
    };
}

function queueSessionUpdate(task) {
    sessionUpdateQueue = sessionUpdateQueue.then(task).catch((err) => {
        console.error('Usage tracker update failed:', err);
    });
    return sessionUpdateQueue;
}

async function getActiveSession() {
    if (currentSession) return currentSession;
    const data = await chrome.storage.session.get(['activeSession']);
    currentSession = data.activeSession || null;
    return currentSession;
}

async function setActiveSession(session) {
    currentSession = session;
    await chrome.storage.session.set({ activeSession: session });
}

async function clearActiveSession() {
    currentSession = null;
    await chrome.storage.session.remove('activeSession');
}

function getNextLocalHour(timeMs) {
    const date = new Date(timeMs);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours() + 1).getTime();
}

function addDuration(stats, session, startMs, endMs) {
    let cursor = startMs;
    while (cursor < endMs) {
        const sliceEnd = Math.min(endMs, getNextLocalHour(cursor));
        const dateKey = getDateKey(new Date(cursor));
        const hour = new Date(cursor).getHours();
        
        if (!stats[dateKey]) stats[dateKey] = {};
        if (!stats[dateKey]._hourlyDistractions) stats[dateKey]._hourlyDistractions = new Array(24).fill(0);
        if (!stats[dateKey]._hourlyFocus) stats[dateKey]._hourlyFocus = new Array(24).fill(0);
        if (!stats[dateKey]._projectStats) stats[dateKey]._projectStats = {};

        if (!stats[dateKey][session.domain]) {
            stats[dateKey][session.domain] = { duration: 0, title: session.title, icon: session.icon, category: session.category };
        }

        const duration = sliceEnd - cursor;
        stats[dateKey][session.domain].duration += duration;

        // Project Tracking
        const projectName = matchProject(session.url, session.title);
        if (projectName) {
            if (!stats[dateKey]._projectStats[projectName]) stats[dateKey]._projectStats[projectName] = 0;
            stats[dateKey]._projectStats[projectName] += duration;
        }
        
        // Always use the latest category for this domain
        const latestCategory = customCategories[session.domain.toLowerCase()] || session.category;
        stats[dateKey][session.domain].category = latestCategory;
        
        const isDistraction = ['Entertainment', 'Shopping', 'Song'].includes(latestCategory);
        if (isDistraction) stats[dateKey]._hourlyDistractions[hour] += duration;
        else stats[dateKey]._hourlyFocus[hour] += duration;

        cursor = sliceEnd;
    }
}

async function endCurrentSession() {
    const session = await getActiveSession();
    if (!session || !session.startTime) return;
    const endTime = Date.now();
    const duration = endTime - session.startTime;
    if (duration >= MIN_SESSION_MS) {
        const data = await chrome.storage.local.get(['usageStats', 'deepWorkStats', 'customCategories']);
        const stats = data.usageStats || {};
        const dwStats = data.deepWorkStats || {};
        customCategories = data.customCategories || {};
        
        addDuration(stats, session, session.startTime, endTime);
        
        const latestCategory = customCategories[session.domain.toLowerCase()] || session.category;
        if (duration >= DEEP_WORK_THRESHOLD && latestCategory === 'Productivity') {
            const dateKey = getDateKey(new Date(session.startTime));
            if (!dwStats[dateKey]) dwStats[dateKey] = 0;
            dwStats[dateKey] += duration;
        }
        await chrome.storage.local.set({ usageStats: stats, deepWorkStats: dwStats, lastRecorded: endTime });
    }
    await clearActiveSession();
    updateActionBadge();
}

async function startSession(tab) {
    await endCurrentSession();
    if (tab && tab.url) {
        await setActiveSession(createSession(tab));
        updateActionBadge();
    }
}

function checkSensitiveTabs() {
    const now = Date.now();
    chrome.tabs.query({}, (tabs) => {
        let currentTabIds = tabs.map(t => t.id);
        Object.keys(sensitiveTabs).forEach(id => {
            if (!currentTabIds.includes(parseInt(id))) delete sensitiveTabs[id];
        });
        tabs.forEach(tab => {
            const isSensitive = SENSITIVE_KEYWORDS.some(k => tab.url.includes(k));
            if (isSensitive) {
                if (!sensitiveTabs[tab.id]) {
                    sensitiveTabs[tab.id] = { url: tab.url, startTime: now, notified: false };
                } else if (now - sensitiveTabs[tab.id].startTime > SENSITIVE_TIMEOUT_MS && !sensitiveTabs[tab.id].notified) {
                    chrome.notifications.create({
                        type: 'basic', iconUrl: 'icon128.png',
                        title: '⚠️ Sensitive Tab Exposure',
                        message: `The sensitive tab (${getDomain(tab.url)}) has been open for over 30 mins. Consider closing it if not in use.`,
                        priority: 2
                    });
                    sensitiveTabs[tab.id].notified = true;
                }
            } else { delete sensitiveTabs[tab.id]; }
        });
    });
}
setInterval(checkSensitiveTabs, 60000);

async function handleZenAutoSleep() {
    if (!zenModeEnabled) return;
    chrome.tabs.query({}, (tabs) => {
        tabs.forEach(tab => {
            if (tab.active || tab.discarded) return;
            const domain = getDomain(tab.url);
            const category = getCategory(tab.url, domain);
            if (['Entertainment', 'Shopping', 'Song'].includes(category)) {
                chrome.tabs.discard(tab.id);
            }
        });
    });
}
setInterval(handleZenAutoSleep, 30000); // Check every 30s

async function recordContextSwitch() {
    const now = Date.now();
    activationHistory.push(now);
    activationHistory = activationHistory.filter(t => now - t < SWITCH_WINDOW_MS);
    const dateKey = getDateKey();
    const storageKey = `switches_${dateKey}`;
    const data = await chrome.storage.local.get([storageKey]);
    const todayTotal = (data[storageKey] || 0) + 1;
    await chrome.storage.local.set({ [storageKey]: todayTotal });
    if (activationHistory.length >= SWITCH_THRESHOLD) {
        const lastAlert = (await chrome.storage.session.get(['lastSwitchAlert'])).lastSwitchAlert || 0;
        if (now - lastAlert > 5 * 60000) {
            chrome.notifications.create({
                type: 'basic', iconUrl: 'icon128.png', title: '⚡ Context Switch Alert',
                message: `You switched ${activationHistory.length} tabs in 10 mins. Focus pattern is breaking!`,
                priority: 2
            });
            await chrome.storage.session.set({ lastSwitchAlert: now });
        }
    }
}

chrome.tabs.onActivated.addListener(async (activeInfo) => {
    recordContextSwitch();
    try {
        const tab = await chrome.tabs.get(activeInfo.tabId);
        queueSessionUpdate(() => startSession(tab));
    } catch(e) {}
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.title) {
        if (tab.active) queueSessionUpdate(() => startSession(tab));
    }
});

chrome.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) {
        await queueSessionUpdate(endCurrentSession);
    } else {
        const [tab] = await chrome.tabs.query({ active: true, windowId });
        if (tab) queueSessionUpdate(() => startSession(tab));
    }
});

chrome.idle.setDetectionInterval(60);
chrome.idle.onStateChanged.addListener(async (state) => {
    if (state === 'idle' || state === 'locked') {
        await queueSessionUpdate(endCurrentSession);
    } else if (state === 'active') {
        const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        if (tab) queueSessionUpdate(() => startSession(tab));
    }
});

async function updateActionBadge() {
    const data = await chrome.storage.local.get(['usageStats']);
    const stats = data.usageStats || {};
    const today = stats[getDateKey()] || {};
    let total = Object.values(today).reduce((sum, info) => typeof info === 'object' ? sum + (info.duration || 0) : sum, 0);
    const active = await getActiveSession();
    if (active?.startTime) total += (Date.now() - active.startTime);
    const minutes = Math.floor(total / 60000);
    const text = minutes >= 60 ? `${Math.floor(minutes/60)}h` : (minutes > 0 ? `${minutes}m` : '');
    chrome.action.setBadgeText({ text });
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'GET_USAGE_SNAPSHOT') {
        chrome.storage.local.get(['usageStats', 'deepWorkStats', 'customCategories', 'zenModeEnabled', 'projectConfigs'], (data) => {
            customCategories = data.customCategories || {};
            zenModeEnabled = data.zenModeEnabled || false;
            projectConfigs = data.projectConfigs || [];
            getActiveSession().then(activeSession => {
                sendResponse({ 
                    usageStats: data.usageStats || {}, 
                    deepWorkStats: data.deepWorkStats || {}, 
                    customCategories,
                    zenModeEnabled,
                    projectConfigs,
                    activeSession 
                });
            });
        });
        return true;
    }
    if (request.action === 'TOGGLE_ZEN_MODE') {
        zenModeEnabled = request.enabled;
        chrome.storage.local.set({ zenModeEnabled: zenModeEnabled }, () => {
            sendResponse({ success: true, enabled: zenModeEnabled });
        });
        return true;
    }
    if (request.action === 'UPDATE_PROJECT_CONFIGS') {
        projectConfigs = request.configs;
        chrome.storage.local.set({ projectConfigs: projectConfigs }, () => {
            sendResponse({ success: true });
        });
        return true;
    }
    if (request.action === 'UPDATE_DOMAIN_CATEGORY') {
        chrome.storage.local.get(['customCategories'], (data) => {
            const cats = data.customCategories || {};
            cats[request.domain.toLowerCase()] = request.category;
            chrome.storage.local.set({ customCategories: cats }, () => {
                customCategories = cats;
                sendResponse({ success: true });
            });
        });
        return true;
    }
});

(async () => {
    const data = await chrome.storage.local.get(['customCategories', 'zenModeEnabled', 'projectConfigs']);
    customCategories = data.customCategories || {};
    zenModeEnabled = data.zenModeEnabled || false;
    projectConfigs = data.projectConfigs || [];
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab) queueSessionUpdate(() => startSession(tab));
})();
