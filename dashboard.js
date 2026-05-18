const DIARY_KEYWORDS = {
    'Laravel': ['laravel', 'php', 'artisan', 'blade', 'eloquent'],
    'Frontend': ['react', 'vue', 'angular', 'svelte', 'css', 'html', 'tailwind', 'figma'],
    'API/Backend': ['api', 'rest', 'json', 'node', 'express', 'python', 'django', 'flask', 'endpoint', 'postman'],
    'Debugging': ['debug', 'error', 'bug', 'issue', 'console', 'sentry', 'stacktrace', 'fix', 'problem'],
    'Infrastructure': ['aws', 'azure', 'cloud', 'docker', 'kubernetes', 'deploy', 'vercel', 'netlify', 'server'],
    'Documentation': ['docs', 'manual', 'mdn', 'w3schools', 'wiki', 'notion', 'guide'],
    'Research': ['stackoverflow', 'reddit', 'google', 'search', 'query', 'chatgpt', 'openai', 'gemini', 'claude'],
    'Project Management': ['jira', 'linear', 'trello', 'asana', 'board', 'sprint', 'ticket']
};

const MANAGER_TRANSLATIONS = {
    'Laravel': 'Backend System Development',
    'Frontend': 'User Interface Enhancements',
    'API/Backend': 'External System Integrations',
    'Debugging': 'Issue Investigation & Resolution',
    'Infrastructure': 'Cloud Infrastructure Management',
    'Documentation': 'Technical Documentation Review',
    'Research': 'Strategic Problem Solving',
    'Project Management': 'Project Coordination & Planning'
};

const CATEGORY_LIST = ['Productivity', 'Song', 'Entertainment', 'Shopping', 'Research', 'General'];

let selectedRange = 'today';
let customCategories = {};

const els = {
    todayTotal: document.getElementById('total-focused-time'),
    focusScore: document.getElementById('avg-focus-score'),
    deepWorkTime: document.getElementById('deep-work-time'),
    recordingsCount: document.getElementById('recordings-count'),
    chart: document.getElementById('activity-chart'),
    domainTable: document.getElementById('usage-tbody'),
    tabInventory: document.getElementById('tab-inventory'),
    refreshInventory: document.getElementById('refresh-inventory-btn'),
    exportBtn: document.getElementById('export-btn'),
    resetBtn: document.getElementById('reset-btn'),
    memoryMap: document.getElementById('memory-pressure-map'),
    summaryText: document.getElementById('session-summary-text'),
    managerSummaryText: document.getElementById('manager-summary-text'),
    copySummaryBtn: document.getElementById('copy-summary-btn'),
    copyManagerBtn: document.getElementById('copy-manager-btn'),
    codingRatioBar: document.getElementById('coding-ratio-bar'),
    codingRatioVal: document.getElementById('coding-ratio-val'),
    browsingRatioVal: document.getElementById('browsing-ratio-val'),
    heatmap: document.getElementById('distraction-heatmap'),
    topDevTools: document.getElementById('top-dev-tools'),
    zenToggle: document.getElementById('zen-mode-toggle'),
    projectDist: document.getElementById('project-distribution')
};

const DEFAULT_PROJECTS = [
    { name: 'Capture Pro Core', keywords: ['capture-pro', 'meeting.html', 'dashboard.js'] },
    { name: 'Research & Stack', keywords: ['stackoverflow', 'github.com', 'npmjs.com', 'mdn'] },
    { name: 'Cloud & Deploy', keywords: ['aws.amazon.com', 'vercel.com', 'netlify.com'] }
];

function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m`;
    return `${totalSeconds}s`;
}

function getDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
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

function getRangeDateKeys(days) {
    const keys = [];
    const date = new Date();
    for (let index = 0; index < days; index++) {
        keys.push(getDateKey(date));
        date.setDate(date.getDate() - 1);
    }
    return keys;
}

function getDayLabel(dateKey) {
    const [, month, day] = dateKey.split('-');
    return `${Number(month)}/${Number(day)}`;
}

function getDomainFromUrl(url) {
    try {
        if (!url || url.startsWith('chrome://') || url.startsWith('about:')) return 'Browser pages';
        const parsedUrl = new URL(url);
        if (parsedUrl.protocol === 'chrome-extension:') return 'Extensions';
        return parsedUrl.hostname.replace(/^www\./, '');
    } catch (err) { return 'Unknown'; }
}

function buildRangeStats(stats, days) {
    const rangeStats = {};
    const globalHourlyDistractions = new Array(24).fill(0);
    getRangeDateKeys(days).forEach((dateKey) => {
        const dayStats = stats[dateKey] || {};
        if (dayStats._hourlyDistractions) {
            dayStats._hourlyDistractions.forEach((v, h) => globalHourlyDistractions[h] += v);
        }
        Object.entries(dayStats).forEach(([domain, info]) => {
            if (domain.startsWith('_')) return;
            const d = domain.toLowerCase();
            const category = customCategories[d] || info.category || 'General';
            if (!rangeStats[domain]) rangeStats[domain] = { total: 0, today: 0, title: info.title || '', category: category };
            rangeStats[domain].total += info.duration || 0;
            if (dateKey === getDateKey()) rangeStats[domain].today += info.duration || 0;
            rangeStats[domain].category = category;
        });
    });
    return { rangeStats, globalHourlyDistractions };
}

function generateSummary(rows) {
    if (!rows || rows.length === 0) return "No activity tracked today yet.";
    const topRows = rows.slice(0, 8);
    const discoveredCategories = new Set();
    const specificActivities = [];
    topRows.forEach(row => {
        const textToAnalyze = (row.domain + ' ' + (row.title || '')).toLowerCase();
        Object.entries(DIARY_KEYWORDS).forEach(([category, keywords]) => {
            if (keywords.some(k => textToAnalyze.includes(k))) discoveredCategories.add(category);
        });
        if (row.category === 'Productivity' && row.domain !== 'localhost' && !row.domain.includes('google')) {
            specificActivities.push(row.domain);
        }
    });
    const categories = Array.from(discoveredCategories);
    if (categories.length === 0) return "You've been navigating through various domains today.";
    let summary = `Today you worked on: ${categories.join(', ')}.`;
    if (specificActivities.length > 0) {
        const uniqueSpecific = [...new Set(specificActivities)].slice(0, 3);
        summary += ` Specifically using ${uniqueSpecific.join(', ')}.`;
    }
    return summary;
}

function generateManagerSummary(rows) {
    if (!rows || rows.length === 0) return "No professional activity tracked for today.";
    const discoveredCategories = new Set();
    rows.slice(0, 10).forEach(row => {
        const textToAnalyze = (row.domain + ' ' + (row.title || '')).toLowerCase();
        Object.entries(DIARY_KEYWORDS).forEach(([category, keywords]) => {
            if (keywords.some(k => textToAnalyze.includes(k))) discoveredCategories.add(category);
        });
    });
    const translations = Array.from(discoveredCategories).map(cat => MANAGER_TRANSLATIONS[cat]).filter(Boolean);
    if (translations.length === 0) return "General operational tasks and research.";
    return `Today's priorities: ${translations.join(', ')}. Focus was on project stability and system enhancements.`;
}

function renderChart(stats) {
    if (!els.chart) return;
    const dailyTotals = getRangeDateKeys(14).reverse().map((dateKey) => ({
        dateKey,
        total: Object.values(stats[dateKey] || {}).reduce((sum, info) => typeof info === 'object' ? sum + (info.duration || 0) : sum, 0)
    }));
    const maxTotal = Math.max(...dailyTotals.map((day) => day.total), 1);
    els.chart.innerHTML = '';
    dailyTotals.forEach((day) => {
        const bar = document.createElement('div');
        bar.className = 'chart-bar';
        bar.style.setProperty('--bar-height', `${Math.max((day.total / maxTotal) * 100, day.total ? 6 : 2)}%`);
        bar.title = `${getDayLabel(day.dateKey)} - ${formatDuration(day.total)}`;
        const fill = document.createElement('span');
        const label = document.createElement('small');
        label.textContent = getDayLabel(day.dateKey);
        bar.append(fill, label);
        els.chart.appendChild(bar);
    });
}

function renderDomainTable(rows, totalTime) {
    if (!els.domainTable) return;
    els.domainTable.innerHTML = '';
    rows.slice(0, 15).forEach((row) => {
        const tr = document.createElement('tr');
        const tdDomain = document.createElement('td');
        tdDomain.innerHTML = `<div style="display:flex;align-items:center;gap:8px;">
            <img src="https://www.google.com/s2/favicons?domain=${row.domain}&sz=32" style="width:16px;height:16px;border-radius:2px;">
            <span style="font-weight:600;">${row.domain}</span>
        </div>`;
        tr.appendChild(tdDomain);
        
        const tdCat = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = `badge ${row.category}`;
        badge.style.cursor = 'pointer';
        badge.textContent = row.category;
        badge.title = 'Click to change category';
        
        badge.onclick = (e) => {
            const currentIndex = CATEGORY_LIST.indexOf(row.category);
            const nextIndex = (currentIndex + 1) % CATEGORY_LIST.length;
            const nextCategory = CATEGORY_LIST[nextIndex];
            updateCategory(row.domain, nextCategory);
        };
        
        tdCat.appendChild(badge);
        tr.appendChild(tdCat);
        
        const tdTime = document.createElement('td');
        tdTime.textContent = formatDuration(row.total);
        tr.appendChild(tdTime);
        const tdImpact = totalTime ? Math.round((row.total / totalTime) * 100) : 0;
        const tdImpactEl = document.createElement('td');
        tdImpactEl.innerHTML = `
            <div style="display:flex;align-items:center;gap:8px;">
                <div style="flex:1;height:4px;background:rgba(255,255,255,0.05);border-radius:2px;">
                    <div style="width:${tdImpact}%;height:100%;background:var(--primary);border-radius:2px;"></div>
                </div>
                <span style="font-size:10px;color:var(--text-muted);">${tdImpact}%</span>
            </div>
        `;
        tr.appendChild(tdImpactEl);
        els.domainTable.appendChild(tr);
    });
}

async function updateCategory(domain, category) {
    await sendRuntimeMessage({ action: 'UPDATE_DOMAIN_CATEGORY', domain, category });
    loadReport();
}

function renderTabInventory(tabs) {
    if (!els.tabInventory) return;
    els.tabInventory.innerHTML = '';
    tabs.forEach((tab) => {
        const item = document.createElement('div');
        item.className = 'tab-item-compact';
        const domain = getDomainFromUrl(tab.url);
        item.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
                <img src="https://www.google.com/s2/favicons?domain=${domain}&sz=32" style="width:14px; height:14px; flex-shrink:0;">
                <div style="overflow:hidden;">
                    <div class="tab-title-text">${tab.title || domain}</div>
                    <div style="font-size:9px; color:var(--text-muted);">${domain}</div>
                </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
                ${tab.audible ? '<span title="Playing Sound">🔊</span>' : ''}
                <span class="status-dot ${tab.discarded ? 'discarded' : 'active'}"></span>
                <button class="close-tab-mini" data-id="${tab.id}" title="Close Tab">&times;</button>
            </div>
        `;
        item.onclick = (e) => {
            if (e.target.classList.contains('close-tab-mini')) {
                chrome.tabs.remove(tab.id, () => loadReport());
                return;
            }
            chrome.tabs.update(tab.id, { active: true });
            chrome.windows.update(tab.windowId, { focused: true });
        };
        els.tabInventory.appendChild(item);
    });
}

function renderMemoryPressureMap(tabs) {
    if (!els.memoryMap) return;
    els.memoryMap.innerHTML = '';
    tabs.forEach(tab => {
        const domain = getDomainFromUrl(tab.url);
        let weight = 10;
        if (tab.audible) weight = 30;
        if (tab.discarded) weight = 2;
        const block = document.createElement('div');
        block.style.flex = weight;
        block.style.height = '100%';
        block.style.borderRadius = '2px';
        let color = 'var(--success)';
        if (weight > 15) color = 'var(--gold)';
        if (weight > 25) color = 'var(--danger)';
        if (tab.discarded) color = 'rgba(255,255,255,0.05)';
        block.style.background = color;
        block.title = `${tab.title || domain} (Est. ${weight * 10}MB)`;
        els.memoryMap.appendChild(block);
    });
}

function renderHeatmap(hourlyData) {
    if (!els.heatmap) return;
    const maxVal = Math.max(...hourlyData, 1);
    els.heatmap.innerHTML = '';
    hourlyData.forEach(val => {
        const block = document.createElement('div');
        const opacity = val > 0 ? Math.max(val / maxVal, 0.1) : 0.02;
        block.style.background = `rgba(244, 63, 94, ${opacity})`;
        block.style.borderRadius = '2px';
        block.title = `${formatDuration(val)} distracting time`;
        els.heatmap.appendChild(block);
    });
}

function renderTopDevTools(rows) {
    if (!els.topDevTools) return;
    const devTools = rows.filter(r => r && r.domain && r.category === 'Productivity').slice(0, 5);
    els.topDevTools.innerHTML = '';
    devTools.forEach(tool => {
        const item = document.createElement('div');
        item.className = 'tab-item-compact';
        item.style.cursor = 'default';
        item.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px;">
                <img src="https://www.google.com/s2/favicons?domain=${tool.domain}&sz=32" style="width:14px; height:14px;">
                <span style="font-size:12px; font-weight:600;">${tool.domain}</span>
            </div>
            <span style="font-size:10px; color:var(--primary); font-weight:700;">${formatDuration(tool.total)}</span>
        `;
        els.topDevTools.appendChild(item);
    });
}

async function loadReport() {
    try {
        const snapshot = await sendRuntimeMessage({ action: 'GET_USAGE_SNAPSHOT' });
        const tabs = await chrome.tabs.query({});
        customCategories = snapshot.customCategories || {};
        const usageStats = cloneStats(snapshot.usageStats);
        const days = selectedRange === 'today' ? 1 : 7;
        const { rangeStats, globalHourlyDistractions } = buildRangeStats(usageStats, days);
        const totalTime = Object.values(rangeStats).reduce((sum, info) => sum + info.total, 0);
        const rows = Object.entries(rangeStats)
            .map(([domain, info]) => ({ domain, ...info }))
            .sort((a, b) => b.total - a.total);
        
        const focusTime = rows.filter(r => ['Productivity', 'Research'].includes(r.category)).reduce((sum, r) => sum + r.total, 0);
        const productivityTime = rows.filter(r => r.category === 'Productivity').reduce((sum, r) => sum + r.total, 0);
        
        const dwStats = snapshot.deepWorkStats || {};
        const deepWorkTotal = getRangeDateKeys(days).reduce((sum, k) => sum + (dwStats[k] || 0), 0);
        const dateKey = getDateKey();
        const switchData = await chrome.storage.local.get([`switches_${dateKey}`]);
        const switchesToday = switchData[`switches_${dateKey}`] || 0;
        const switchPenalty = Math.floor(switchesToday / 20) * 5;
        const rawScore = totalTime ? Math.round((focusTime / totalTime) * 100) : 0;
        const finalScore = Math.max(rawScore - switchPenalty, 0);

        if (els.todayTotal) els.todayTotal.textContent = formatDuration(totalTime);
        if (els.focusScore) {
            els.focusScore.textContent = `${finalScore}%`;
            els.focusScore.parentElement.querySelector('.kpi-trend').textContent = `${switchesToday} Context Switches`;
        }
        if (els.deepWorkTime) els.deepWorkTime.textContent = formatDuration(deepWorkTotal);
        
        const codingPct = totalTime ? Math.round((productivityTime / totalTime) * 100) : 0;
        if (els.codingRatioBar) els.codingRatioBar.style.width = `${codingPct}%`;
        if (els.codingRatioVal) els.codingRatioVal.textContent = `${codingPct}%`;
        if (els.browsingRatioVal) els.browsingRatioVal.textContent = `${100 - codingPct}%`;

        renderHeatmap(globalHourlyDistractions);
        renderTopDevTools(rows);
        if (els.summaryText) els.summaryText.textContent = generateSummary(rows);
        if (els.managerSummaryText) els.managerSummaryText.textContent = generateManagerSummary(rows);
        
        // Handle Projects
        const projectConfigs = snapshot.projectConfigs || [];
        if (projectConfigs.length === 0) {
            await sendRuntimeMessage({ action: 'UPDATE_PROJECT_CONFIGS', configs: DEFAULT_PROJECTS });
        }
        
        const aggregatedProjectStats = {};
        getRangeDateKeys(days).forEach(dateKey => {
            const dayProjects = usageStats[dateKey]?._projectStats || {};
            Object.entries(dayProjects).forEach(([name, time]) => {
                aggregatedProjectStats[name] = (aggregatedProjectStats[name] || 0) + time;
            });
        });
        renderProjects(aggregatedProjectStats);

        if (els.zenToggle) els.zenToggle.checked = snapshot.zenModeEnabled || false;

        renderChart(usageStats);
        renderDomainTable(rows, totalTime);
        renderTabInventory(tabs);
        renderMemoryPressureMap(tabs);
    } catch (e) { console.error("Dashboard error:", e); }
}

async function runGlobalAction(action) {
    const tabs = await chrome.tabs.query({});
    if (action === 'close-dupes') {
        const urls = new Set();
        const toClose = [];
        tabs.forEach(t => { if (urls.has(t.url)) toClose.push(t.id); else urls.add(t.url); });
        if (toClose.length) await chrome.tabs.remove(toClose);
    } else if (action === 'sleep-all') {
        tabs.forEach(t => { if (!t.active && !t.discarded) chrome.tabs.discard(t.id); });
    }
    loadReport();
}

document.addEventListener('click', (e) => {
    if (e.target.id === 'close-dupes-btn-dash') runGlobalAction('close-dupes');
    if (e.target.id === 'sleep-all-btn-dash') runGlobalAction('sleep-all');
    if (e.target.dataset.range) {
        document.querySelectorAll('.range-selector button').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        selectedRange = e.target.dataset.range;
        loadReport();
    }
});

if (els.copySummaryBtn) {
    els.copySummaryBtn.onclick = () => {
        navigator.clipboard.writeText(els.summaryText.textContent).then(() => {
            const original = els.copySummaryBtn.textContent;
            els.copySummaryBtn.textContent = 'Copied!';
            setTimeout(() => els.copySummaryBtn.textContent = original, 2000);
        });
    };
}
if (els.copyManagerBtn) {
    els.copyManagerBtn.onclick = () => {
        navigator.clipboard.writeText(els.managerSummaryText.textContent).then(() => {
            const original = els.copyManagerBtn.textContent;
            els.copyManagerBtn.textContent = 'Copied!';
            setTimeout(() => els.copyManagerBtn.textContent = original, 2000);
        });
    };
}

if (els.zenToggle) {
    els.zenToggle.onchange = (e) => {
        sendRuntimeMessage({ action: 'TOGGLE_ZEN_MODE', enabled: e.target.checked });
    };
}

loadReport();
setInterval(loadReport, 10000);
