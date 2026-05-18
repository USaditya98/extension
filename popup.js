let mediaRecorder;
let recordedChunks = [];
let startTime;
let timerInterval;
let stream;
let isPaused = false;
let accumulatedTime = 0;
let lastStartTime = 0;

const timerDisplay = document.getElementById('timer');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const statusBadge = document.getElementById('status-badge');
const micToggle = document.getElementById('mic-toggle');
const webcamToggle = document.getElementById('webcam-toggle');
const drawToggle = document.getElementById('draw-toggle');
const cloudToggle = document.getElementById('cloud-toggle');
const errorMessage = document.getElementById('error-message');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
themeToggleBtn.classList.remove('hidden'); // Ensure it's visible
const openReportBtn = document.getElementById('report-btn');
const meetingModeToggle = document.getElementById('meeting-mode-toggle');
const currentDomainElement = document.getElementById('current-domain');
const totalUsageLabel = document.getElementById('total-usage-label');
const totalUsageElement = document.getElementById('total-usage-time');
const usageListElement = document.getElementById('usage-list');
const memorySavingsElement = document.getElementById('memory-savings');
const activityChartElement = document.getElementById('activity-chart');
const statusIndicator = document.getElementById('status-indicator');
const countdownOverlay = document.getElementById('countdown-overlay');
const meetingLinkInput = document.getElementById('meeting-link');
const joinRecordBtn = document.getElementById('join-record-btn');
const startMeetingBtn = document.getElementById('start-meeting-btn');
const localP2PBtn = document.getElementById('local-p2p-btn');
const shareBtn = document.getElementById('share-btn');
const chartCaptionElement = document.getElementById('chart-caption');
const focusScoreElement = document.getElementById('focus-score');
const topDomainReportElement = document.getElementById('top-domain-report');
const devTabsReportElement = document.getElementById('dev-tabs-report');
const cleanupReportElement = document.getElementById('cleanup-report');
const refreshUsageBtn = document.getElementById('refresh-usage-btn');
const exportUsageBtn = document.getElementById('export-usage-btn');
const resetTodayBtn = document.getElementById('reset-today-btn');
const rangeButtons = document.querySelectorAll('.range-btn');
const goalProgressElement = document.getElementById('goal-progress');
const productiveTimeElement = document.getElementById('productive-time');
const neutralTimeElement = document.getElementById('neutral-time');
const distractingTimeElement = document.getElementById('distracting-time');
const openTabsTotalElement = document.getElementById('open-tabs-total');
const openTabsTopElement = document.getElementById('open-tabs-top');
const tabHealthElement = document.getElementById('tab-health');
const focusTopDomainBtn = document.getElementById('focus-top-domain-btn');
const devScoreElement = document.getElementById('dev-score');
const devInsightsElement = document.getElementById('dev-insights');
const focusLocalBtn = document.getElementById('focus-local-btn');
const groupDevBtn = document.getElementById('group-dev-btn');
const groupDomainBtn = document.getElementById('group-domain-btn');
const groupCategoryBtn = document.getElementById('group-category-btn');
const groupLocalBtn = document.getElementById('group-local-btn');
const closeDupesBtn = document.getElementById('close-dupes-btn');
const muteAudibleBtn = document.getElementById('mute-audible-btn');
const sleepTabsBtn = document.getElementById('sleep-tabs-btn');
const collapseGroupsBtn = document.getElementById('collapse-groups-btn');
const expandGroupsBtn = document.getElementById('expand-groups-btn');
const focusModeToggle = document.getElementById('focus-mode-toggle');
let trackerRefreshInterval;
let selectedRange = 'today';
let latestRows = [];
let focusGoalMinutes = 120;
let topOpenDomainTab = null;
let currentTheme = 'dark';
let tabSnapshot = {
    tabs: [],
    localhostTab: null,
    duplicateTabs: [],
    audibleTabs: [],
    sleepyTabs: [],
    devTabs: [],
    groups: []
};

const PRODUCTIVE_DOMAIN_KEYWORDS = [
    'github',
    'gitlab',
    'bitbucket',
    'stackoverflow',
    'stackexchange',
    'developer',
    'docs',
    'notion',
    'linear',
    'jira',
    'trello',
    'figma',
    'localhost',
    '127.0.0.1',
    'vercel',
    'netlify',
    'aws',
    'azure',
    'cloudflare',
    'openai',
    'npmjs',
    'mdn',
    'w3schools'
];

const DEV_DOMAIN_KEYWORDS = [
    ...PRODUCTIVE_DOMAIN_KEYWORDS,
    'console',
    'dashboard',
    'supabase',
    'firebase',
    'railway',
    'render',
    'sentry',
    'datadog',
    'localhost',
    '127.0.0.1'
];

const DISTRACTING_DOMAIN_KEYWORDS = [
    'youtube',
    'netflix',
    'instagram',
    'facebook',
    'twitter',
    'x.com',
    'reddit',
    'tiktok',
    'twitch',
    'hotstar',
    'primevideo',
    'spotify'
];

async function loadTheme() {
    const data = await chrome.storage.local.get(['theme', 'focusModeEnabled', 'meetingModeEnabled']);
    applyTheme(data.theme || 'dark');
    if (focusModeToggle) {
        focusModeToggle.checked = !!data.focusModeEnabled;
    }
    if (meetingModeToggle) {
        meetingModeToggle.checked = !!data.meetingModeEnabled;
    }
    const zenToggle = document.getElementById('zen-mode-toggle-popup');
    if (zenToggle) {
        const zenData = await chrome.storage.local.get(['zenModeEnabled']);
        zenToggle.checked = !!zenData.zenModeEnabled;
    }
}

function applyTheme(theme) {
    currentTheme = theme;
    document.body.dataset.theme = theme;
    if (themeToggleBtn) {
        themeToggleBtn.textContent = theme === 'dark' ? '\u25d0' : '\u25d1';
    }
}

async function toggleTheme() {
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    await chrome.storage.local.set({ theme: nextTheme });
}

function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    return [hours, minutes, seconds]
        .map(v => v.toString().padStart(2, '0'))
        .join(':');
}

function updateTimer() {
    if (isPaused) return;
    const now = Date.now();
    const currentElapsed = now - lastStartTime;
    if (timerDisplay) {
        timerDisplay.textContent = formatTime(accumulatedTime + currentElapsed);
    }
}

function pauseRecording() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.pause();
        isPaused = true;
        accumulatedTime += (Date.now() - lastStartTime);
        
        if (statusBadge) {
            statusBadge.textContent = 'Paused (Idle)';
            statusBadge.classList.replace('recording', 'stopped');
            statusBadge.style.background = 'rgba(234, 179, 8, 0.1)';
            statusBadge.style.color = '#eab308';
            statusBadge.style.border = '1px solid rgba(234, 179, 8, 0.2)';
        }
    }
}

function resumeRecording() {
    if (mediaRecorder && mediaRecorder.state === 'paused') {
        mediaRecorder.resume();
        isPaused = false;
        lastStartTime = Date.now();
        
        if (statusBadge) {
            statusBadge.textContent = 'Recording';
            statusBadge.classList.replace('stopped', 'recording');
            statusBadge.style.background = '';
            statusBadge.style.color = '';
            statusBadge.style.border = '';
        }
    }
}

async function startRecording() {
    try {
        errorMessage.classList.add('hidden');

        // Start Countdown Sequence
        await startCountdown();
        
        const constraints = {
            video: { cursor: "always" },
            audio: micToggle.checked ? {
                echoCancellation: true,
                noiseSuppression: true,
                sampleRate: 44100
            } : false
        };

        // Delegate to background/offscreen
        await sendRuntimeMessage({ 
            action: 'START_RECORD_PERSISTENT', 
            constraints 
        });

        // Trigger webcam/annotations on the active tab immediately
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        
        if (tab && (tab.url.startsWith('http') || tab.url.startsWith('https'))) {
            if (webcamToggle && webcamToggle.checked) {
                try {
                    await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content_scripts/webcam.css'] });
                    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content_scripts/webcam.js'] });
                } catch (e) {
                    console.error("Webcam injection failed:", e);
                }
            }
            if (drawToggle && drawToggle.checked) {
                try {
                    await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['content_scripts/annotations.css'] });
                    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content_scripts/annotations.js'] });
                } catch (e) {
                    console.error("Annotation injection failed:", e);
                }
            }
        } else if (tab) {
            console.warn("Cannot inject tools into non-web page:", tab.url);
            if (webcamToggle.checked || drawToggle.checked) {
                errorMessage.textContent = 'Tools (Webcam/Drawing) only work on web pages, not browser system pages.';
                errorMessage.classList.remove('hidden');
            }
        }

    } catch (err) {
        console.error("Error starting recording:", err);
        errorMessage.textContent = 'An error occurred: ' + err.message;
        errorMessage.classList.remove('hidden');
    }
}

async function stopRecording() {
    await sendRuntimeMessage({ action: 'STOP_RECORD_PERSISTENT' });
    
    // Stop local tab tools
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: 'STOP_WEBCAM' }).catch(() => {});
            chrome.tabs.sendMessage(tab.id, { action: 'STOP_ANNOTATIONS' }).catch(() => {});
        }
    });

    if (cloudToggle && cloudToggle.checked) {
        simulateCloudUpload();
    }
}

// Tab Switching Logic
const tabLinks = document.querySelectorAll('.tab-link');
const recorderSection = document.getElementById('recorder-section');
const trackerSection = document.getElementById('tracker-section');

tabLinks.forEach(link => {
    link.addEventListener('click', () => {
        const tab = link.getAttribute('data-tab');
        
        // Update active class
        tabLinks.forEach(l => l.classList.remove('active'));
        link.classList.add('active');

        // Show/Hide sections
        if (tab === 'recorder') {
            recorderSection.classList.remove('hidden');
            trackerSection.classList.add('hidden');
            stopTrackerAutoRefresh();
        } else {
            recorderSection.classList.add('hidden');
            trackerSection.classList.remove('hidden');
            loadTrackerData();
            startTrackerAutoRefresh();
        }
    });
});

// Tracker Data Logic
function getDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${totalSeconds}s`;
}

function getNextLocalMidnight(timeMs) {
    const date = new Date(timeMs);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}

function addLiveDuration(stats, session, startMs, endMs) {
    let cursor = startMs;

    while (cursor < endMs) {
        const sliceEnd = Math.min(endMs, getNextLocalMidnight(cursor));
        const dateKey = getDateKey(new Date(cursor));

        if (!stats[dateKey]) stats[dateKey] = {};
        if (!stats[dateKey][session.domain]) {
            stats[dateKey][session.domain] = {
                duration: 0,
                title: session.title,
                icon: session.icon
            };
        }

        stats[dateKey][session.domain].duration += sliceEnd - cursor;
        cursor = sliceEnd;
    }
}

function getDomainFromUrl(url) {
    try {
        if (!url || url.startsWith('chrome://') || url.startsWith('about:')) return 'Browser pages';
        const parsedUrl = new URL(url);
        if (parsedUrl.protocol === 'chrome-extension:') return 'Extensions';
        return parsedUrl.hostname.replace(/^www\./, '');
    } catch (err) {
        return 'Unknown';
    }
}

function getRangeDateKeys(range) {
    const keys = [];
    const days = range === 'week' ? 7 : 1;
    const date = new Date();

    for (let index = 0; index < days; index++) {
        keys.push(getDateKey(date));
        date.setDate(date.getDate() - 1);
    }

    return keys;
}

function buildRangeStats(stats, range) {
    const rangeStats = {};

    getRangeDateKeys(range).forEach((dateKey) => {
        const dayStats = stats[dateKey] || {};

        Object.entries(dayStats).forEach(([domain, info]) => {
            if (!rangeStats[domain]) {
                rangeStats[domain] = {
                    duration: 0,
                    title: info.title,
                    icon: info.icon
                };
            }

            rangeStats[domain].duration += info.duration || 0;
            rangeStats[domain].title = info.title || rangeStats[domain].title;
            rangeStats[domain].icon = info.icon || rangeStats[domain].icon;
        });
    });

    return rangeStats;
}

function getDayLabel(dateKey) {
    const [, month, day] = dateKey.split('-');
    return `${Number(month)}/${Number(day)}`;
}

function buildDailyTotals(stats) {
    return getRangeDateKeys('week')
        .reverse()
        .map((dateKey) => {
            const dayStats = stats[dateKey] || {};
            const total = Object.values(dayStats).reduce((sum, info) => sum + (info.duration || 0), 0);
            return { dateKey, total };
        });
}

function getDomainCategory(domain) {
    const normalizedDomain = domain.toLowerCase();

    if (PRODUCTIVE_DOMAIN_KEYWORDS.some((keyword) => normalizedDomain.includes(keyword))) {
        return 'productive';
    }

    if (DISTRACTING_DOMAIN_KEYWORDS.some((keyword) => normalizedDomain.includes(keyword))) {
        return 'distracting';
    }

    return 'neutral';
}

function isDeveloperDomain(domain) {
    const normalizedDomain = domain.toLowerCase();
    return DEV_DOMAIN_KEYWORDS.some((keyword) => normalizedDomain.includes(keyword));
}

function isLocalhostTab(tab) {
    const url = tab.url || tab.pendingUrl || '';
    return url.startsWith('http://localhost')
        || url.startsWith('https://localhost')
        || url.startsWith('http://127.0.0.1')
        || url.startsWith('https://127.0.0.1');
}

function isNormalWebTab(tab) {
    const url = tab.url || tab.pendingUrl || '';
    return url.startsWith('http://') || url.startsWith('https://');
}

function calculateFocusScore(stats, activeSession) {
    const today = getDateKey();
    const dayStats = stats[today] || {};
    let productive = 0;
    let total = 0;
    Object.entries(dayStats).forEach(([domain, info]) => {
        total += info.duration;
        if (getDomainCategory(domain) === 'productive') productive += info.duration;
    });
    return total > 0 ? Math.round((productive / total) * 100) : 0;
}

function getGroupColor(seed) {
    const colors = ['blue', 'green', 'purple', 'cyan', 'orange', 'pink', 'yellow', 'grey'];
    let hash = 0;
    for (let index = 0; index < seed.length; index++) {
        hash = (hash + seed.charCodeAt(index) * (index + 1)) % colors.length;
    }
    return colors[hash];
}

function updateProductivitySummary(rows) {
    const totals = {
        productive: 0,
        neutral: 0,
        distracting: 0
    };

    rows.forEach((row) => {
        totals[row.category] += row.duration;
    });

    const goalMs = focusGoalMinutes * 60 * 1000;
    const progress = goalMs > 0 ? Math.min((totals.productive / goalMs) * 100, 100) : 0;

    if (productiveTimeElement) productiveTimeElement.textContent = formatDuration(totals.productive);
    if (neutralTimeElement) neutralTimeElement.textContent = formatDuration(totals.neutral);
    if (distractingTimeElement) distractingTimeElement.textContent = formatDuration(totals.distracting);
    if (goalProgressElement) goalProgressElement.style.width = `${progress}%`;
}

function renderActivityChart(stats) {
    const dailyTotals = buildDailyTotals(stats);
    const maxTotal = Math.max(...dailyTotals.map((day) => day.total), 1);

    if (activityChartElement) {
        activityChartElement.textContent = '';
        dailyTotals.forEach((day) => {
            const bar = document.createElement('div');
            bar.className = 'chart-bar';
            bar.style.setProperty('--bar-height', `${Math.max((day.total / maxTotal) * 100, day.total > 0 ? 8 : 2)}%`);
            bar.title = `${getDayLabel(day.dateKey)} - ${formatDuration(day.total)}`;

            const fill = document.createElement('span');
            const label = document.createElement('small');
            label.textContent = getDayLabel(day.dateKey);

            bar.append(fill, label);
            activityChartElement.appendChild(bar);
        });
    }

    if (chartCaptionElement) chartCaptionElement.textContent = `${formatDuration(dailyTotals.reduce((sum, day) => sum + day.total, 0))} this week`;
}

function updateReport(rows, rangeTotal) {
    const productive = rows
        .filter((row) => row.category === 'productive')
        .reduce((sum, row) => sum + row.duration, 0);
    const focusScore = rangeTotal > 0 ? Math.round((productive / rangeTotal) * 100) : 0;
    const topDomain = rows[0]?.domain || 'None';
    const cleanupItems = tabSnapshot.duplicateTabs.length + tabSnapshot.audibleTabs.length + tabSnapshot.sleepyTabs.length;

    if (focusScoreElement) focusScoreElement.textContent = `${focusScore}%`;
    if (topDomainReportElement) topDomainReportElement.textContent = topDomain;
    if (devTabsReportElement) devTabsReportElement.textContent = String(tabSnapshot.devTabs.length);
    if (cleanupReportElement) cleanupReportElement.textContent = String(cleanupItems);
}

async function updateOpenTabsSummary() {
    const [tabs, groups] = await Promise.all([
        chrome.tabs.query({}),
        chrome.tabGroups.query({})
    ]);
    const domainCounts = {};
    const firstTabs = {};
    const tabUrls = tabs.map((tab) => tab.url || tab.pendingUrl || '').filter(Boolean);
    const duplicateCount = Math.max(tabUrls.length - new Set(tabUrls).size, 0);
    const audibleCount = tabs.filter((tab) => tab.audible).length;
    const pinnedCount = tabs.filter((tab) => tab.pinned).length;
    const discardedCount = tabs.filter((tab) => tab.discarded).length;
    const duplicateSeen = new Set();
    const duplicateTabs = [];

    tabs.forEach((tab) => {
        const domain = getDomainFromUrl(tab.url);
        domainCounts[domain] = (domainCounts[domain] || 0) + 1;
        if (!firstTabs[domain]) firstTabs[domain] = tab;

        const url = tab.url || tab.pendingUrl || '';
        if (!url) return;

        if (duplicateSeen.has(url)) {
            duplicateTabs.push(tab);
        } else {
            duplicateSeen.add(url);
        }
    });

    const sortedDomains = Object.entries(domainCounts).sort((a, b) => b[1] - a[1]);
    const [topDomain, topCount] = sortedDomains[0] || [];
    const now = Date.now();
    const sleepyTabs = tabs.filter((tab) => {
        const lastAccessed = tab.lastAccessed || now;
        const inactiveMinutes = (now - lastAccessed) / 60000;
        return isNormalWebTab(tab)
            && !tab.active
            && !tab.pinned
            && !tab.audible
            && !tab.discarded
            && inactiveMinutes >= 30;
    });
    const devTabs = tabs.filter((tab) => isDeveloperDomain(getDomainFromUrl(tab.url)));
    const localhostTab = tabs.find(isLocalhostTab) || null;

    tabSnapshot = {
        tabs,
        localhostTab,
        duplicateTabs,
        audibleTabs: tabs.filter((tab) => tab.audible && !tab.mutedInfo?.muted),
        sleepyTabs,
        devTabs,
        groups
    };

    if (openTabsTotalElement) openTabsTotalElement.textContent = `${tabs.length} open tab${tabs.length === 1 ? '' : 's'}`;

    if (!topDomain) {
        if (openTabsTopElement) openTabsTopElement.textContent = 'No active domain';
        if (tabHealthElement) tabHealthElement.textContent = 'No tab signals yet';
        topOpenDomainTab = null;
        if (focusTopDomainBtn) focusTopDomainBtn.disabled = true;
        updateDeveloperCockpit();
        return;
    }

    topOpenDomainTab = firstTabs[topDomain];
    if (focusTopDomainBtn) focusTopDomainBtn.disabled = false;
    if (openTabsTopElement) openTabsTopElement.textContent = `${topDomain} has ${topCount} tab${topCount === 1 ? '' : 's'}`;
    if (tabHealthElement) tabHealthElement.textContent = `${duplicateCount} duplicates, ${audibleCount} audible, ${pinnedCount} pinned, ${discardedCount} sleeping`;
    updateDeveloperCockpit();
}

function getEstimatedMemory(tab) {
    // Very rough estimate in MB
    const domain = getDomainFromUrl(tab.url);
    if (domain.includes('google') || domain.includes('facebook') || domain.includes('youtube')) return 150;
    if (DEV_DOMAIN_KEYWORDS.some(k => domain.includes(k))) return 120;
    return 60;
}

function updateDeveloperCockpit() {
    const totalMemory = tabSnapshot.tabs.reduce((sum, tab) => sum + getEstimatedMemory(tab), 0);
    const potentialSavings = [
        ...tabSnapshot.duplicateTabs,
        ...tabSnapshot.sleepyTabs
    ].reduce((sum, tab) => sum + getEstimatedMemory(tab), 0);

    const signals = [
        tabSnapshot.localhostTab ? 'local app ready' : '',
        tabSnapshot.devTabs.length ? `${tabSnapshot.devTabs.length} dev tabs` : '',
        tabSnapshot.duplicateTabs.length ? `${tabSnapshot.duplicateTabs.length} duplicates` : '',
        tabSnapshot.audibleTabs.length ? `${tabSnapshot.audibleTabs.length} noisy` : '',
        tabSnapshot.sleepyTabs.length ? `${tabSnapshot.sleepyTabs.length} idle` : ''
    ].filter(Boolean);

    if (devScoreElement) devScoreElement.textContent = `${signals.length} signal${signals.length === 1 ? '' : 's'}`;
    if (devInsightsElement) devInsightsElement.textContent = potentialSavings > 0 
        ? `Potential savings: ~${potentialSavings}MB memory` 
        : (signals.length ? signals.join(' / ') : 'Workspace is clean');
    
    if (focusLocalBtn) focusLocalBtn.disabled = !tabSnapshot.localhostTab;
    if (groupDevBtn) groupDevBtn.disabled = tabSnapshot.devTabs.length < 2;
    if (groupDomainBtn) groupDomainBtn.disabled = tabSnapshot.tabs.filter(isNormalWebTab).length < 2;
    if (groupCategoryBtn) groupCategoryBtn.disabled = tabSnapshot.tabs.filter(isNormalWebTab).length < 2;
    if (groupLocalBtn) groupLocalBtn.disabled = tabSnapshot.tabs.filter(isLocalhostTab).length < 2;
    if (closeDupesBtn) closeDupesBtn.disabled = tabSnapshot.duplicateTabs.length === 0;
    if (muteAudibleBtn) muteAudibleBtn.disabled = tabSnapshot.audibleTabs.length === 0;
    if (sleepTabsBtn) sleepTabsBtn.disabled = tabSnapshot.sleepyTabs.length === 0;
    if (collapseGroupsBtn) collapseGroupsBtn.disabled = tabSnapshot.groups.length === 0;
    if (expandGroupsBtn) expandGroupsBtn.disabled = tabSnapshot.groups.length === 0;
}

async function focusTab(tab) {
    await chrome.windows.update(tab.windowId, { focused: true });
    await chrome.tabs.update(tab.id, { active: true });
}

async function groupDeveloperTabs() {
    const windowId = tabSnapshot.devTabs[0]?.windowId;
    const tabIds = tabSnapshot.devTabs
        .filter((tab) => tab.windowId === windowId)
        .filter((tab) => typeof tab.id === 'number')
        .map((tab) => tab.id);

    if (tabIds.length < 2) return;

    const groupId = await chrome.tabs.group({ tabIds });
    await chrome.tabGroups.update(groupId, {
        title: 'Dev Workspace',
        color: 'blue',
        collapsed: false
    });
}

async function groupTabs(tabIds, title, color = 'blue') {
    if (tabIds.length < 2) return;

    const groupId = await chrome.tabs.group({ tabIds });
    await chrome.tabGroups.update(groupId, {
        title,
        color,
        collapsed: false
    });
}

async function groupTabsByDomain() {
    const tabsByWindow = new Map();

    tabSnapshot.tabs.filter(isNormalWebTab).forEach((tab) => {
        if (!tabsByWindow.has(tab.windowId)) tabsByWindow.set(tab.windowId, {});
        const domain = getDomainFromUrl(tab.url);
        const windowGroups = tabsByWindow.get(tab.windowId);
        if (!windowGroups[domain]) windowGroups[domain] = [];
        windowGroups[domain].push(tab.id);
    });

    for (const windowGroups of tabsByWindow.values()) {
        for (const [domain, tabIds] of Object.entries(windowGroups)) {
            await groupTabs(tabIds, domain.slice(0, 28), getGroupColor(domain));
        }
    }
}

async function groupTabsByCategory() {
    const categories = {
        productive: [],
        neutral: [],
        distracting: []
    };

    tabSnapshot.tabs.filter(isNormalWebTab).forEach((tab) => {
        categories[getDomainCategory(getDomainFromUrl(tab.url))].push(tab.id);
    });

    await groupTabs(categories.productive, 'Productive', 'green');
    await groupTabs(categories.neutral, 'Neutral', 'grey');
    await groupTabs(categories.distracting, 'Distracting', 'red');
}

async function groupLocalhostTabs() {
    const tabIds = tabSnapshot.tabs
        .filter(isLocalhostTab)
        .map((tab) => tab.id);
    await groupTabs(tabIds, 'Local Apps', 'green');
}

async function groupTabsByProject() {
    const snapshot = await sendRuntimeMessage({ action: 'GET_USAGE_SNAPSHOT' });
    const configs = snapshot.projectConfigs || [];
    
    if (configs.length === 0) {
        // Fallback to basic title matching if no configs
        const projects = {};
        tabSnapshot.tabs.filter(isNormalWebTab).forEach(tab => {
            let projectName = '';
            const bracketMatch = tab.title.match(/\[(.*?)\]/);
            const splitMatch = tab.title.split(/[:\-\|]/);
            if (bracketMatch) projectName = bracketMatch[1];
            else if (splitMatch.length > 1) projectName = splitMatch[0].trim();
            
            if (projectName && projectName.length > 2 && projectName.length < 20) {
                if (!projects[projectName]) projects[projectName] = [];
                projects[projectName].push(tab.id);
            }
        });
        for (const [name, ids] of Object.entries(projects)) {
            if (ids.length >= 2) await groupTabs(ids, name, getGroupColor(name));
        }
        return;
    }

    const projectsToGroup = {};
    tabSnapshot.tabs.filter(isNormalWebTab).forEach(tab => {
        const text = (tab.url + ' ' + tab.title).toLowerCase();
        for (const config of configs) {
            if (config.keywords.some(k => text.includes(k.toLowerCase()))) {
                if (!projectsToGroup[config.name]) projectsToGroup[config.name] = [];
                projectsToGroup[config.name].push(tab.id);
                break;
            }
        }
    });

    for (const [name, ids] of Object.entries(projectsToGroup)) {
        if (ids.length >= 2) {
            await groupTabs(ids, name, getGroupColor(name));
        }
    }
}

async function shareLocalPulse() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url.startsWith('http')) return;
        
        const dataUrl = await chrome.tabs.captureVisibleTab(null, { format: 'jpeg', quality: 30 });
        const { serverUrl = 'ws://localhost:8765', employeeName = 'Employee' } = await chrome.storage.local.get(['serverUrl', 'employeeName']);
        
        const ws = new WebSocket(serverUrl);
        ws.onopen = () => {
            ws.send(JSON.stringify({
                type: 'LOCAL_PULSE_SHARE',
                from: employeeName,
                image: dataUrl,
                domain: getDomainFromUrl(tab.url),
                title: tab.title
            }));
            setTimeout(() => ws.close(), 1000);
            
            const originalText = sharePulseBtn.textContent;
            sharePulseBtn.textContent = 'Pulse Shared! ✅';
            sharePulseBtn.style.background = 'var(--success)';
            setTimeout(() => {
                sharePulseBtn.textContent = originalText;
                sharePulseBtn.style.background = '';
            }, 2000);
        };
    } catch (e) {
        console.error("Pulse share failed:", e);
    }
}

async function setAllGroupsCollapsed(collapsed) {
    await Promise.all(tabSnapshot.groups.map((group) => (
        chrome.tabGroups.update(group.id, { collapsed })
    )));
}

async function closeDuplicateTabs() {
    const tabIds = tabSnapshot.duplicateTabs
        .filter((tab) => typeof tab.id === 'number' && !tab.active && !tab.pinned)
        .map((tab) => tab.id);

    if (tabIds.length) await chrome.tabs.remove(tabIds);
}

async function muteAudibleTabs() {
    await Promise.all(tabSnapshot.audibleTabs.map((tab) => (
        chrome.tabs.update(tab.id, { muted: true })
    )));
}

async function sleepInactiveTabs() {
    await Promise.all(tabSnapshot.sleepyTabs.map((tab) => chrome.tabs.discard(tab.id)));
}

function cloneStats(stats) {
    return JSON.parse(JSON.stringify(stats || {}));
}

function sendRuntimeMessage(message) {
    return new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(message, (response) => {
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
            }

            resolve(response);
        });
    });
}

function setEmptyUsage(message) {
    if (!usageListElement) return;
    usageListElement.textContent = '';
    const emptyState = document.createElement('div');
    emptyState.className = 'usage-empty';
    emptyState.textContent = message;
    usageListElement.appendChild(emptyState);
}

async function loadTrackerData() {
    try {
        const snapshot = await sendRuntimeMessage({ action: 'GET_USAGE_SNAPSHOT' });
        const stats = cloneStats(snapshot.usageStats);
        const activeSession = snapshot.activeSession;
        const now = Date.now();
        const currentLabels = [];

        if (activeSession && activeSession.startTime) {
            addLiveDuration(stats, activeSession, activeSession.startTime, now);
            currentLabels.push(activeSession.domain);
        }

        if (currentDomainElement) {
            currentDomainElement.textContent = currentLabels.length
                ? `Currently tracking: ${currentLabels.join(', ')}`
                : 'Currently tracking: none';
        }

        const rangeStats = buildRangeStats(stats, selectedRange);

        let rangeTotal = 0;
        Object.values(rangeStats).forEach(s => {
            rangeTotal += s.duration;
        });
        if (totalUsageLabel) totalUsageLabel.textContent = selectedRange === 'week' ? 'Total Active 7 Days' : 'Total Active Today';
        if (totalUsageElement) totalUsageElement.textContent = formatDuration(rangeTotal);

        const sortedDomains = Object.entries(rangeStats).sort((a, b) => b[1].duration - a[1].duration);
        latestRows = sortedDomains.map(([domain, info]) => ({
            domain,
            duration: info.duration,
            percent: rangeTotal > 0 ? Math.round((info.duration / rangeTotal) * 100) : 0,
            category: getDomainCategory(domain)
        }));
        updateProductivitySummary(latestRows);
        renderActivityChart(stats);
        await updateOpenTabsSummary();

        if (sortedDomains.length === 0) {
            latestRows = [];
            updateReport(latestRows, rangeTotal);
            setEmptyUsage('No activity tracked yet');
            return;
        }

        updateReport(latestRows, rangeTotal);
        renderUsageList(stats, activeSession);

    } catch (err) {
        console.error('Error loading tracker data:', err);
        if (totalUsageElement) totalUsageElement.textContent = '0s';
        if (currentDomainElement) currentDomainElement.textContent = 'Currently tracking: unavailable';
        setEmptyUsage('Tracker data unavailable');
    }
}

function getUsageRows(stats, activeSession) {
    const today = getDateKey();
    const todayStats = stats[today] || {};
    const totalMs = Object.values(todayStats).reduce((sum, s) => sum + s.duration, 0);

    return Object.entries(todayStats)
        .sort((a, b) => b[1].duration - a[1].duration)
        .map(([domain, info]) => ({
            domain,
            duration: info.duration,
            percent: totalMs > 0 ? Math.round((info.duration / totalMs) * 100) : 0,
            category: getDomainCategory(domain)
        }));
}

function renderUsageList(stats, activeSession) {
    if (!usageListElement) return;
    usageListElement.innerHTML = '';
    
    const rows = getUsageRows(stats, activeSession);
    if (rows.length === 0) {
        usageListElement.innerHTML = '<div style="text-align:center; padding:20px; color:var(--text-muted); font-size:12px;">No activity tracked yet</div>';
        return;
    }

    rows.forEach((row) => {
        const item = document.createElement('div');
        item.style.display = 'flex';
        item.style.justifyContent = 'space-between';
        item.style.alignItems = 'center';
        item.style.padding = '10px 0';
        item.style.borderBottom = '1px solid rgba(255, 255, 255, 0.05)';

        const left = document.createElement('div');
        left.style.display = 'flex';
        left.style.flexDirection = 'column';

        const domain = document.createElement('span');
        domain.textContent = row.domain;
        domain.style.fontSize = '13px';
        domain.style.fontWeight = '600';
        domain.style.color = 'var(--text-main)';

        const category = document.createElement('span');
        category.textContent = row.category;
        category.style.fontSize = '10px';
        category.style.color = 'var(--text-muted)';
        category.style.textTransform = 'uppercase';
        category.style.letterSpacing = '0.5px';

        left.appendChild(domain);
        left.appendChild(category);

        const right = document.createElement('div');
        right.style.textAlign = 'right';

        const duration = document.createElement('div');
        duration.textContent = formatDuration(row.duration);
        duration.style.fontSize = '12px';
        duration.style.fontWeight = '700';
        duration.style.color = row.category === 'Distracting' ? 'var(--danger)' : 'var(--text-main)';

        const percent = document.createElement('div');
        percent.textContent = `${row.percent}%`;
        percent.style.fontSize = '10px';
        percent.style.color = 'var(--text-muted)';

        right.appendChild(duration);
        right.appendChild(percent);

        item.appendChild(left);
        item.appendChild(right);
        usageListElement.appendChild(item);
    });

    // Update Focus Score & Memory Savings
    if (focusScoreElement) {
        const score = calculateFocusScore(stats, activeSession);
        focusScoreElement.textContent = `${score}%`;
    }

    if (memorySavingsElement) {
        const savings = (tabSnapshot.duplicateTabs.length * 40) + (tabSnapshot.sleepyTabs.length * 80);
        memorySavingsElement.textContent = `${savings} MB`;
    }
}

async function exportUsageData() {
    const snapshot = await sendRuntimeMessage({ action: 'GET_USAGE_SNAPSHOT' });
    const stats = snapshot.usageStats || {};
    
    let csv = 'Date,Domain,Duration (ms),Category\n';
    
    Object.entries(stats).forEach(([date, domains]) => {
        Object.entries(domains).forEach(([domain, info]) => {
            csv += `${date},${domain},${info.duration},${getDomainCategory(domain)}\n`;
        });
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `capture_pro_usage_${getDateKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

if (exportUsageBtn) {
    exportUsageBtn.addEventListener('click', exportUsageData);
}

if (openReportBtn) {
    openReportBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: 'dashboard.html' });
    });
}

function startTrackerAutoRefresh() {
    stopTrackerAutoRefresh();
    trackerRefreshInterval = setInterval(loadTrackerData, 1000);
}

function stopTrackerAutoRefresh() {
    if (trackerRefreshInterval) {
        clearInterval(trackerRefreshInterval);
        trackerRefreshInterval = null;
    }
}

// Ensure buttons still work
if (startBtn) startBtn.addEventListener('click', startRecording);
if (stopBtn) stopBtn.addEventListener('click', stopRecording);
if (themeToggleBtn) themeToggleBtn.addEventListener('click', toggleTheme);
if (openReportBtn) {
    openReportBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    });
}
if (refreshUsageBtn) refreshUsageBtn.addEventListener('click', loadTrackerData);
if (exportUsageBtn) {
    exportUsageBtn.addEventListener('click', () => {
        if (!latestRows || latestRows.length === 0) return;

        const rows = [
            ['Range', 'Domain', 'Category', 'Duration Seconds', 'Duration', 'Percent'],
            ...latestRows.map((row) => [
                selectedRange === 'week' ? '7 Days' : 'Today',
                row.domain,
                row.category,
                Math.round(row.duration / 1000),
                formatDuration(row.duration),
                `${row.percent}%`
            ])
        ];
        const csv = rows
            .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
            .join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `capture-pro-${selectedRange}-${getDateKey()}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    });
}
if (focusTopDomainBtn) {
    focusTopDomainBtn.addEventListener('click', async () => {
        if (!topOpenDomainTab) return;

        await focusTab(topOpenDomainTab);
    });
}
if (focusLocalBtn) {
    focusLocalBtn.addEventListener('click', async () => {
        if (!tabSnapshot.localhostTab) return;
        await focusTab(tabSnapshot.localhostTab);
    });
}
if (groupDevBtn) {
    groupDevBtn.addEventListener('click', async () => {
        await groupDeveloperTabs();
        await loadTrackerData();
    });
}
if (groupDomainBtn) {
    groupDomainBtn.addEventListener('click', async () => {
        await groupTabsByDomain();
        await loadTrackerData();
    });
}
if (groupCategoryBtn) {
    groupCategoryBtn.addEventListener('click', async () => {
        await groupTabsByCategory();
        await loadTrackerData();
    });
}
if (groupLocalBtn) {
    groupLocalBtn.addEventListener('click', async () => {
        await groupLocalhostTabs();
        await loadTrackerData();
    });
}
if (closeDupesBtn) {
    closeDupesBtn.addEventListener('click', async () => {
        await closeDuplicateTabs();
        await loadTrackerData();
    });
}
if (muteAudibleBtn) {
    muteAudibleBtn.addEventListener('click', async () => {
        await muteAudibleTabs();
        await loadTrackerData();
    });
}
const groupProjectBtn = document.getElementById('group-project-btn');
if (groupProjectBtn) {
    groupProjectBtn.addEventListener('click', async () => {
        await groupTabsByProject();
        await loadTrackerData();
    });
}

const zenTogglePopup = document.getElementById('zen-mode-toggle-popup');
if (zenTogglePopup) {
    zenTogglePopup.onchange = (e) => {
        sendRuntimeMessage({ action: 'TOGGLE_ZEN_MODE', enabled: e.target.checked });
    };
}
const sharePulseBtn = document.getElementById('share-pulse-btn');
if (sharePulseBtn) {
    sharePulseBtn.addEventListener('click', async () => {
        await shareLocalPulse();
    });
}
if (sleepTabsBtn) {
    sleepTabsBtn.addEventListener('click', async () => {
        await sleepInactiveTabs();
        await loadTrackerData();
    });
}
if (collapseGroupsBtn) {
    collapseGroupsBtn.addEventListener('click', async () => {
        await setAllGroupsCollapsed(true);
        await loadTrackerData();
    });
}
if (expandGroupsBtn) {
    expandGroupsBtn.addEventListener('click', async () => {
        await setAllGroupsCollapsed(false);
        await loadTrackerData();
    });
}
if (resetTodayBtn) {
    resetTodayBtn.addEventListener('click', async () => {
        const shouldReset = confirm('Reset all usage tracked for today?');
        if (!shouldReset) return;

        await sendRuntimeMessage({ action: 'RESET_TODAY_USAGE' });
        await loadTrackerData();
    });
}

// Message Listener for System Events
chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'SYSTEM_IDLE') {
        pauseRecording();
    } else if (message.action === 'SYSTEM_ACTIVE') {
        resumeRecording();
    } else if (message.action === 'RECORDING_STARTED') {
        if (startBtn) startBtn.classList.add('hidden');
        if (stopBtn) stopBtn.classList.remove('hidden');
        if (statusBadge) statusBadge.textContent = 'Recording session';
        if (statusIndicator) statusIndicator.classList.add('recording');
        
        // Initialize local timer variables
        accumulatedTime = 0;
        lastStartTime = Date.now();
        
        if (!timerInterval) timerInterval = setInterval(updateTimer, 100);
    } else if (message.action === 'RECORDING_STOPPED') {
        if (startBtn) startBtn.classList.remove('hidden');
        if (stopBtn) stopBtn.classList.add('hidden');
        if (shareBtn) shareBtn.style.display = 'flex'; // Show share button after stop
        if (statusBadge) statusBadge.textContent = 'Ready to record';
        if (statusIndicator) statusIndicator.classList.remove('recording');
        clearInterval(timerInterval);
        timerInterval = null;
    } else if (message.action === 'TIMER_UPDATE') {
        if (timerDisplay) timerDisplay.textContent = formatTime(message.totalMs);
    } else if (message.action === 'RECORDING_STATE_UPDATE') {
        if (message.state === 'recording') {
            if (startBtn) startBtn.classList.add('hidden');
            if (stopBtn) stopBtn.classList.remove('hidden');
            if (statusBadge) statusBadge.textContent = 'Recording session';
            if (statusIndicator) statusIndicator.classList.add('recording');
            
            // Sync local timer variables for smooth update
            accumulatedTime = message.totalMs;
            lastStartTime = Date.now();
            
            if (timerDisplay) timerDisplay.textContent = formatTime(message.totalMs);
            if (!timerInterval) timerInterval = setInterval(updateTimer, 100);
        }
    } else if (message.action === 'RECORDING_FAILED') {
        if (errorMessage) {
            errorMessage.textContent = 'Recording failed: ' + message.error;
            errorMessage.classList.remove('hidden');
        }
        if (statusBadge) statusBadge.textContent = 'Ready to record';
        if (statusIndicator) statusIndicator.classList.remove('recording');
    }
});

if (focusModeToggle) {
    focusModeToggle.addEventListener('change', async () => {
        await sendRuntimeMessage({ 
            action: 'SET_FOCUS_MODE', 
            enabled: focusModeToggle.checked 
        });
        await chrome.storage.local.set({ focusModeEnabled: focusModeToggle.checked });
    });
}

if (meetingModeToggle) {
    meetingModeToggle.addEventListener('change', async () => {
        await chrome.storage.local.set({ meetingModeEnabled: meetingModeToggle.checked });
    });
}

async function simulateCloudUpload() {
    if (statusBadge) {
        statusBadge.textContent = 'Uploading...';
        statusBadge.classList.replace('stopped', 'recording');
        statusBadge.style.background = 'rgba(99, 102, 241, 0.1)';
        statusBadge.style.color = '#6366f1';
    }
    
    // Simulate delay
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    if (statusBadge) {
        statusBadge.textContent = 'Done!';
        setTimeout(() => {
            if (statusBadge) {
                statusBadge.textContent = 'Stopped';
                statusBadge.classList.replace('recording', 'stopped');
                statusBadge.style.background = '';
                statusBadge.style.color = '';
            }
        }, 3000);
    }

    chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icon128.png',
        title: 'Capture Pro Cloud',
        message: 'Your recording has been uploaded successfully! Link copied to clipboard.'
    });
}

async function startCountdown() {
    return new Promise((resolve) => {
        if (countdownOverlay) {
            countdownOverlay.classList.remove('hidden');
            let count = 3;
            countdownOverlay.textContent = count;

            const interval = setInterval(() => {
                count--;
                if (count > 0) {
                    countdownOverlay.textContent = count;
                } else {
                    clearInterval(interval);
                    countdownOverlay.classList.add('hidden');
                    resolve();
                }
            }, 1000);
        } else {
            resolve();
        }
    });
}

if (joinRecordBtn) {
    joinRecordBtn.addEventListener('click', async () => {
        const link = meetingLinkInput.value.trim();
        if (!link) return;

        // Open meeting in new tab
        const tab = await chrome.tabs.create({ url: link });
        
        // Wait for tab to load slightly
        setTimeout(() => {
            meetingModeToggle.checked = true;
            chrome.storage.local.set({ meetingModeEnabled: true });
            startRecording();
        }, 2000);
    });
}

if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
        await simulateCloudUpload();
        shareBtn.textContent = 'Link Copied!';
        setTimeout(() => {
            if (shareBtn) {
                shareBtn.style.display = 'none';
                shareBtn.textContent = 'Create Share Link';
            }
        }, 3000);
    });
}

if (startMeetingBtn) {
    startMeetingBtn.addEventListener('click', async () => {
        // Generate a unique meeting ID
        const meetingId = 'CapturePro-' + Math.random().toString(36).substring(2, 10);
        const meetingLink = `https://meet.jit.si/${meetingId}`;
        
        // Copy to clipboard
        await navigator.clipboard.writeText(meetingLink);
        
        startMeetingBtn.textContent = 'Link Copied & Joining...';
        
        // Open meeting and start recording
        const tab = await chrome.tabs.create({ url: meetingLink });
        
        setTimeout(() => {
            if (meetingModeToggle) meetingModeToggle.checked = true;
            chrome.storage.local.set({ meetingModeEnabled: true });
            startRecording();
            
            setTimeout(() => {
                if (startMeetingBtn) startMeetingBtn.textContent = 'Generate Private Meeting Link';
            }, 5000);
        }, 3000);
        
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icon128.png',
            title: 'Meeting Created!',
            message: 'Your private meeting link has been copied to the clipboard. Share it to start the call!'
        });
    });
}

if (localP2PBtn) {
    localP2PBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('meeting.html') });
    });
}

if (openReportBtn) {
    openReportBtn.addEventListener('click', () => {
        chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
    });
}

// Global initialization
loadTheme();
// Sync recording state
sendRuntimeMessage({ action: 'GET_RECORDING_STATE' }).catch(() => {});
