/* =========================================
   STATE & CONSTANTS
   ========================================= */
const STORAGE_KEY = 'chronoHabitData';

// Initial State Structure
const defaultState = {
    activities: [
        { id: 'act_1', name: 'Work', color: '#6366f1' },
        { id: 'act_2', name: 'Study', color: '#10b981' },
        { id: 'act_3', name: 'Exercise', color: '#f59e0b' },
        { id: 'act_4', name: 'Break', color: '#64748b' }
    ],
    timeEntries: [], // { id, activityId, startTime (ms), endTime (ms), duration (ms), date (YYYY-MM-DD), notes }
    habits: [],      // { id, name, type, target, frequency, color }
    habitLogs: [],   // { id, habitId, date, value, completed }
    activeTimer: null // { activityId, startTime (ms) }
};

let appData = JSON.parse(localStorage.getItem(STORAGE_KEY)) || defaultState;

/* =========================================
   UTILITY: TIME & PRECISION (Strict HH:MM:SS)
   ========================================= */

// Format milliseconds to HH:MM:SS
function formatDuration(ms) {
    if (!ms && ms !== 0) return '00:00:00';
    const totalSeconds = Math.floor(ms / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

// Format Date object to HH:MM:SS string
function formatTimeFromDate(dateObj) {
    return `${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`;
}

// Pad numbers with leading zero
function pad(num) {
    return num.toString().padStart(2, '0');
}

// Get current date string YYYY-MM-DD
function getTodayStr() {
    return new Date().toISOString().split('T')[0];
}

// Generate unique ID
function uuid() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// Convert HH:MM:SS string input to milliseconds since start of day
function timeStringToMs(timeStr) {
    const [h, m, s] = timeStr.split(':').map(Number);
    return ((h * 3600) + (m * 60) + s) * 1000;
}

/* =========================================
   CORE FUNCTIONS
   ========================================= */

function saveData() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
}

function showNotification(msg) {
    const area = document.getElementById('notification-area');
    const div = document.createElement('div');
    div.className = 'notification';
    div.innerText = msg;
    area.appendChild(div);
    setTimeout(() => div.remove(), 3000);
}

/* =========================================
   TIME TRACKER LOGIC
   ========================================= */

let timerInterval;

function initTimeTracker() {
    renderActivities();
    checkActiveTimer();
    renderTimeline(document.getElementById('current-date-picker').value || getTodayStr());
    updateDailySummary();
}

// Render Activity Buttons
function renderActivities() {
    const grid = document.getElementById('activities-grid');
    grid.innerHTML = '';
    
    appData.activities.forEach(act => {
        const btn = document.createElement('div');
        btn.className = 'activity-btn';
        btn.innerText = act.name;
        btn.style.borderLeft = `4px solid ${act.color}`;
        
        if (appData.activeTimer && appData.activeTimer.activityId === act.id) {
            btn.classList.add('running');
        }

        btn.onclick = () => toggleTimer(act);
        grid.appendChild(btn);
    });
}

// Start/Stop Timer Logic
function toggleTimer(activity) {
    if (appData.activeTimer) {
        // If clicking the same running activity, do nothing (or stop it if desired, here we just swap)
        if (appData.activeTimer.activityId === activity.id) return;
        stopTimer(); 
    }
    startTimer(activity);
}

function startTimer(activity) {
    const now = Date.now();
    appData.activeTimer = {
        activityId: activity.id,
        startTime: now
    };
    saveData();
    renderActivities(); // Update UI active state
    checkActiveTimer();
}

function stopTimer() {
    if (!appData.activeTimer) return;

    const now = Date.now();
    const start = appData.activeTimer.startTime;
    const duration = now - start;
    const actId = appData.activeTimer.activityId;
    
    // Create Entry
    const entry = {
        id: uuid(),
        activityId: actId,
        startTime: start,
        endTime: now,
        duration: duration,
        date: new Date(start).toISOString().split('T')[0], // Assign to start date
        notes: ''
    };

    appData.timeEntries.push(entry);
    
    // Check for Habit Links (Time based habits)
    checkHabitLink(actId, duration);

    appData.activeTimer = null;
    saveData();
    
    clearInterval(timerInterval);
    document.getElementById('active-timer-card').classList.add('hidden');
    renderActivities();
    renderTimeline(document.getElementById('current-date-picker').value);
    updateDailySummary();
}

function checkActiveTimer() {
    const card = document.getElementById('active-timer-card');
    if (!appData.activeTimer) {
        card.classList.add('hidden');
        clearInterval(timerInterval);
        return;
    }

    const activity = appData.activities.find(a => a.id === appData.activeTimer.activityId);
    if (!activity) return; // Should not happen

    card.classList.remove('hidden');
    document.getElementById('timer-activity-name').innerText = activity.name;
    document.getElementById('timer-start-time').innerText = 'Started: ' + formatTimeFromDate(new Date(appData.activeTimer.startTime));

    // Update live timer
    clearInterval(timerInterval);
    const updateDisplay = () => {
        const now = Date.now();
        const diff = now - appData.activeTimer.startTime;
        document.getElementById('timer-display').innerText = formatDuration(diff);
        document.title = `▶ ${formatDuration(diff)} - ChronoHabit`;
    };
    updateDisplay();
    timerInterval = setInterval(updateDisplay, 1000);
}

document.getElementById('stop-timer-btn').addEventListener('click', stopTimer);

/* =========================================
   TIMELINE & MANUAL ENTRY
   ========================================= */

function renderTimeline(dateStr) {
    const list = document.getElementById('timeline-list');
    list.innerHTML = '';

    // Filter entries for date
    const dayEntries = appData.timeEntries.filter(e => e.date === dateStr)
        .sort((a, b) => a.startTime - b.startTime);

    if (dayEntries.length === 0) {
        list.innerHTML = '<li style="padding:1rem; text-align:center; color:#999;">No activity recorded for this day.</li>';
        return;
    }

    dayEntries.forEach(entry => {
        const act = appData.activities.find(a => a.id === entry.activityId) || { name: 'Unknown', color: '#ccc' };
        const li = document.createElement('li');
        li.className = 'timeline-item';
        li.innerHTML = `
            <div class="timeline-time">
                ${formatTimeFromDate(new Date(entry.startTime))} - ${formatTimeFromDate(new Date(entry.endTime))}
            </div>
            <div class="timeline-dot" style="background-color: ${act.color}"></div>
            <div class="timeline-content">
                <strong>${act.name}</strong>
                ${entry.notes ? `<div style="font-size:0.85rem; color:#666;">${entry.notes}</div>` : ''}
            </div>
            <div class="timeline-duration">${formatDuration(entry.duration)}</div>
        `;
        li.onclick = () => openManualEntryModal(entry);
        list.appendChild(li);
    });
}

function updateDailySummary() {
    const dateStr = document.getElementById('current-date-picker').value;
    const entries = appData.timeEntries.filter(e => e.date === dateStr);
    const totalMs = entries.reduce((acc, curr) => acc + curr.duration, 0);
    
    document.getElementById('daily-summary').innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1rem;">
            <span>Total Tracked: <strong>${formatDuration(totalMs)}</strong></span>
            <span>Unaccounted: <strong>${formatDuration((24 * 3600 * 1000) - totalMs)}</strong></span>
        </div>
    `;
}

// Date Picker Navigation
const datePicker = document.getElementById('current-date-picker');
datePicker.value = getTodayStr();

document.getElementById('prev-day-btn').onclick = () => changeDate(-1);
document.getElementById('next-day-btn').onclick = () => changeDate(1);
datePicker.onchange = () => {
    renderTimeline(datePicker.value);
    updateDailySummary();
};

function changeDate(delta) {
    const d = new Date(datePicker.value);
    d.setDate(d.getDate() + delta);
    datePicker.value = d.toISOString().split('T')[0];
    renderTimeline(datePicker.value);
    updateDailySummary();
}

/* =========================================
   HABIT TRACKER LOGIC
   ========================================= */

function initHabitTracker() {
    renderHabits();
}

function renderHabits() {
    const list = document.getElementById('habits-list');
    list.innerHTML = '';
    const today = getTodayStr();

    if (appData.habits.length === 0) {
        list.innerHTML = '<p style="text-align:center; padding:2rem; color:#888;">No habits defined yet.</p>';
        return;
    }

    appData.habits.forEach(habit => {
        // Calculate streak
        const streak = calculateStreak(habit);
        
        // Get today's log
        let log = appData.habitLogs.find(l => l.habitId === habit.id && l.date === today);
        let isDone = log ? log.completed : false;
        let progress = log ? log.value : 0;

        const el = document.createElement('div');
        el.className = 'habit-card';
        
        // Render based on type
        let actionHtml = '';
        if (habit.type === 'binary') {
            actionHtml = `
                <button class="btn ${isDone ? 'btn-success' : 'btn-outline'}" 
                    style="${isDone ? `background:${habit.color}; color:white; border:none;` : ''}"
                    onclick="toggleHabit('${habit.id}', '${today}')">
                    <i class="fa-solid fa-${isDone ? 'check' : 'circle'}"></i> ${isDone ? 'Done' : 'Mark'}
                </button>
            `;
        } else {
            // Time based
            const targetMs = habit.target * 60 * 1000;
            const pct = Math.min(100, (progress / targetMs) * 100);
            actionHtml = `
                <div style="display:flex; flex-direction:column; gap:5px; align-items:flex-end;">
                    <div style="font-size:0.8rem; font-weight:bold;">${formatDuration(progress)} / ${formatDuration(targetMs)}</div>
                    <div class="progress-bar-bg">
                        <div class="progress-bar-fill" style="width:${pct}%; background:${habit.color}"></div>
                    </div>
                    <button class="btn btn-sm btn-outline" onclick="logHabitTimeManual('${habit.id}')">+10m</button>
                </div>
            `;
        }

        el.innerHTML = `
            <div class="habit-info">
                <h4 style="color:${habit.color}">${habit.name}</h4>
                <div class="habit-streak">Current Streak: <span>${streak} days</span></div>
            </div>
            <div class="habit-actions">
                ${actionHtml}
                <button class="btn btn-sm btn-outline" onclick="deleteHabit('${habit.id}')"><i class="fa-solid fa-trash"></i></button>
            </div>
        `;
        list.appendChild(el);
    });
}

function toggleHabit(id, date) {
    let log = appData.habitLogs.find(l => l.habitId === id && l.date === date);
    if (log) {
        log.completed = !log.completed;
        log.value = log.completed ? 1 : 0;
    } else {
        appData.habitLogs.push({ id: uuid(), habitId: id, date: date, completed: true, value: 1 });
    }
    saveData();
    renderHabits();
}

function logHabitTimeManual(id) {
    const today = getTodayStr();
    let log = appData.habitLogs.find(l => l.habitId === id && l.date === today);
    const habit = appData.habits.find(h => h.id === id);
    const msToAdd = 10 * 60 * 1000; // 10 mins

    if (!log) {
        log = { id: uuid(), habitId: id, date: today, completed: false, value: 0 };
        appData.habitLogs.push(log);
    }

    log.value += msToAdd;
    if (log.value >= (habit.target * 60 * 1000)) {
        log.completed = true;
    }
    saveData();
    renderHabits();
}

// Auto-link: Time Tracker -> Habit
function checkHabitLink(activityId, durationMs) {
    const activityName = appData.activities.find(a => a.id === activityId)?.name;
    const today = getTodayStr();
    
    // Find habits with same name as activity (Simple linking logic)
    const matchingHabit = appData.habits.find(h => h.name.toLowerCase() === activityName.toLowerCase() && h.type === 'time');
    
    if (matchingHabit) {
        let log = appData.habitLogs.find(l => l.habitId === matchingHabit.id && l.date === today);
        if (!log) {
            log = { id: uuid(), habitId: matchingHabit.id, date: today, completed: false, value: 0 };
            appData.habitLogs.push(log);
        }
        log.value += durationMs;
        if (log.value >= (matchingHabit.target * 60 * 1000)) {
            log.completed = true;
            showNotification(`Habit Goal Reached: ${matchingHabit.name}!`);
        }
    }
}

function calculateStreak(habit) {
    // Sort logs descending
    const logs = appData.habitLogs
        .filter(l => l.habitId === habit.id && l.completed)
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    if (logs.length === 0) return 0;

    let streak = 0;
    let checkDate = new Date();
    // Reset checkDate to midnight
    checkDate.setHours(0,0,0,0);

    // If today is logged, start counting. If not, check if yesterday was logged to maintain streak.
    const todayStr = checkDate.toISOString().split('T')[0];
    const hasToday = logs.some(l => l.date === todayStr);
    
    if (!hasToday) {
        // If not done today, streak is valid only if done yesterday
        checkDate.setDate(checkDate.getDate() - 1);
    }

    while (true) {
        const dateStr = checkDate.toISOString().split('T')[0];
        const entry = logs.find(l => l.date === dateStr);
        if (entry) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        } else {
            break;
        }
    }
    return streak;
}

/* =========================================
   ANALYTICS LOGIC
   ========================================= */

function renderAnalytics() {
    const range = document.getElementById('analytics-range').value;
    let startDate = new Date();
    
    if (range === 'today') startDate = new Date();
    else if (range === '7days') startDate.setDate(startDate.getDate() - 7);
    else if (range === '30days') startDate.setDate(startDate.getDate() - 30);
    else if (range === 'all') startDate = new Date(2000, 0, 1);

    startDate.setHours(0,0,0,0);
    const startStr = startDate.toISOString().split('T')[0];

    // Filter Data
    const relevantEntries = appData.timeEntries.filter(e => e.date >= startStr);
    
    // Aggregation
    const totals = {};
    let grandTotal = 0;

    relevantEntries.forEach(e => {
        if (!totals[e.activityId]) totals[e.activityId] = 0;
        totals[e.activityId] += e.duration;
        grandTotal += e.duration;
    });

    // Render Table
    const tbody = document.querySelector('#analytics-table tbody');
    tbody.innerHTML = '';
    
    // Render Chart
    const chartContainer = document.getElementById('analytics-chart-container');
    chartContainer.innerHTML = '';

    if (grandTotal === 0) {
        tbody.innerHTML = '<tr><td colspan="3">No data for selected range</td></tr>';
        return;
    }

    Object.keys(totals).forEach(actId => {
        const act = appData.activities.find(a => a.id === actId) || { name: 'Deleted', color: '#ccc' };
        const val = totals[actId];
        const pct = ((val / grandTotal) * 100).toFixed(1);

        // Table Row
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><span style="display:inline-block;width:10px;height:10px;background:${act.color};margin-right:5px;border-radius:50%"></span>${act.name}</td>
            <td style="font-family:monospace">${formatDuration(val)}</td>
            <td>${pct}%</td>
        `;
        tbody.appendChild(tr);

        // Chart Bar
        const barRow = document.createElement('div');
        barRow.className = 'bar-chart-row';
        barRow.innerHTML = `
            <div class="bar-label">${act.name}</div>
            <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%; background:${act.color}"></div>
            </div>
            <div style="width:50px; text-align:right; font-size:0.8rem">${pct}%</div>
        `;
        chartContainer.appendChild(barRow);
    });
}

document.getElementById('analytics-range').onchange = renderAnalytics;

/* =========================================
   PDF GENERATION (jsPDF)
   ========================================= */

document.getElementById('download-daily-pdf').onclick = generateDailyPDF;

function generateDailyPDF() {
    const dateStr = document.getElementById('current-date-picker').value;
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Title
    doc.setFontSize(20);
    doc.text(`Daily Report: ${dateStr}`, 14, 20);
    
    // Summary Data
    const entries = appData.timeEntries.filter(e => e.date === dateStr).sort((a,b) => a.startTime - b.startTime);
    const totalMs = entries.reduce((acc, curr) => acc + curr.duration, 0);
    
    doc.setFontSize(12);
    doc.text(`Total Tracked Time: ${formatDuration(totalMs)}`, 14, 30);

    // Table
    const tableData = entries.map(e => {
        const act = appData.activities.find(a => a.id === e.activityId) || { name: 'Unknown' };
        return [
            formatTimeFromDate(new Date(e.startTime)),
            formatTimeFromDate(new Date(e.endTime)),
            act.name,
            formatDuration(e.duration),
            e.notes || ''
        ];
    });

    doc.autoTable({
        startY: 40,
        head: [['Start', 'End', 'Activity', 'Duration', 'Notes']],
        body: tableData,
    });
    
    // Habits Section
    const finalY = doc.lastAutoTable.finalY + 15;
    doc.text("Habits Status", 14, finalY);

    const habitData = appData.habits.map(h => {
        const log = appData.habitLogs.find(l => l.habitId === h.id && l.date === dateStr);
        let status = "Not Done";
        if (log && log.completed) status = "Completed";
        else if (log && h.type === 'time') status = `${formatDuration(log.value)} / ${formatDuration(h.target*60000)}`;
        return [h.name, status];
    });

    doc.autoTable({
        startY: finalY + 5,
        head: [['Habit', 'Status']],
        body: habitData
    });

    doc.save(`report-${dateStr}.pdf`);
}

/* =========================================
   SETTINGS & DATA (Backup/Restore)
   ========================================= */

document.getElementById('export-data-btn').onclick = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(appData));
    const node = document.createElement('a');
    node.setAttribute("href", dataStr);
    node.setAttribute("download", `chronohabit_backup_${getTodayStr()}.json`);
    document.body.appendChild(node);
    node.click();
    node.remove();
};

document.getElementById('import-file').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const data = JSON.parse(event.target.result);
            if (confirm('This will overwrite all current data. Are you sure?')) {
                appData = data;
                saveData();
                location.reload();
            }
        } catch (err) {
            alert('Invalid JSON file');
        }
    };
    reader.readAsText(file);
};

document.getElementById('reset-all-btn').onclick = () => {
    if (confirm("WARNING: This will delete ALL data permanently. Continue?")) {
        localStorage.removeItem(STORAGE_KEY);
        location.reload();
    }
};

/* =========================================
   UI NAVIGATION & MODALS
   ========================================= */

// Tabs
document.querySelectorAll('.nav-links li').forEach(item => {
    item.addEventListener('click', () => {
        document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active-view'));
        
        item.classList.add('active');
        const tab = item.getAttribute('data-tab');
        document.getElementById(`view-${tab}`).classList.add('active-view');
        
        if (tab === 'analytics') renderAnalytics();
        if (tab === 'habits') renderHabits();
    });
});

// Modals
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

document.querySelectorAll('.close-modal').forEach(btn => {
    btn.onclick = function() { this.closest('.modal').classList.remove('open'); };
});

window.onclick = (e) => { if (e.target.classList.contains('modal')) e.target.classList.remove('open'); };

// Activity Management
document.getElementById('manage-activities-btn').onclick = () => {
    openModal('modal-activities');
    const list = document.getElementById('manage-activities-list');
    list.innerHTML = '';
    appData.activities.forEach(act => {
        const li = document.createElement('li');
        li.innerHTML = `
            <span style="color:${act.color}; font-weight:bold;">${act.name}</span>
            <button class="btn btn-sm btn-danger" onclick="deleteActivity('${act.id}')">X</button>
        `;
        list.appendChild(li);
    });
};

document.getElementById('activity-form').onsubmit = (e) => {
    e.preventDefault();
    const name = document.getElementById('new-activity-name').value;
    const color = document.getElementById('new-activity-color').value;
    if (appData.activities.some(a => a.name.toLowerCase() === name.toLowerCase())) {
        alert('Activity exists!'); return;
    }
    appData.activities.push({ id: uuid(), name, color });
    saveData();
    renderActivities();
    document.getElementById('new-activity-name').value = '';
    closeModal('modal-activities');
};

window.deleteActivity = (id) => {
    if (confirm("Delete this activity?")) {
        appData.activities = appData.activities.filter(a => a.id !== id);
        saveData();
        renderActivities();
        closeModal('modal-activities');
    }
};

// Habit Management
document.getElementById('add-habit-btn').onclick = () => openModal('modal-habit');
document.getElementById('habit-type').onchange = (e) => {
    const targetGroup = document.getElementById('habit-target-group');
    if (e.target.value === 'time') targetGroup.classList.remove('hidden');
    else targetGroup.classList.add('hidden');
};

document.getElementById('habit-form').onsubmit = (e) => {
    e.preventDefault();
    const name = document.getElementById('habit-name').value;
    const type = document.getElementById('habit-type').value;
    const freq = document.getElementById('habit-freq').value;
    const target = document.getElementById('habit-target').value;
    const color = document.getElementById('habit-color').value;

    appData.habits.push({
        id: uuid(),
        name, type, frequency: freq, target: type === 'time' ? parseInt(target) : 1, color
    });
    saveData();
    renderHabits();
    closeModal('modal-habit');
    document.getElementById('habit-form').reset();
};

window.deleteHabit = (id) => {
    if (confirm("Delete habit?")) {
        appData.habits = appData.habits.filter(h => h.id !== id);
        saveData();
        renderHabits();
    }
};

// Manual Entry Logic
document.getElementById('add-manual-entry-btn').onclick = () => openManualEntryModal();

function openManualEntryModal(entry = null) {
    const modal = document.getElementById('modal-manual-entry');
    const form = document.getElementById('manual-entry-form');
    const actSelect = document.getElementById('entry-activity');
    
    // Populate Activities Select
    actSelect.innerHTML = '';
    appData.activities.forEach(a => {
        const opt = document.createElement('option');
        opt.value = a.id;
        opt.innerText = a.name;
        actSelect.appendChild(opt);
    });

    if (entry) {
        // Edit Mode
        document.getElementById('entry-id').value = entry.id;
        document.getElementById('entry-activity').value = entry.activityId;
        document.getElementById('entry-date').value = entry.date;
        document.getElementById('entry-start').value = formatTimeFromDate(new Date(entry.startTime));
        document.getElementById('entry-end').value = formatTimeFromDate(new Date(entry.endTime));
        document.getElementById('entry-notes').value = entry.notes || '';
        document.getElementById('delete-entry-btn').classList.remove('hidden');
        document.getElementById('delete-entry-btn').onclick = () => deleteEntry(entry.id);
    } else {
        // New Mode
        document.getElementById('entry-id').value = '';
        document.getElementById('entry-date').value = document.getElementById('current-date-picker').value;
        document.getElementById('entry-start').value = '09:00:00';
        document.getElementById('entry-end').value = '10:00:00';
        document.getElementById('entry-notes').value = '';
        document.getElementById('delete-entry-btn').classList.add('hidden');
    }
    
    openModal('modal-manual-entry');
}

document.getElementById('manual-entry-form').onsubmit = (e) => {
    e.preventDefault();
    const id = document.getElementById('entry-id').value;
    const actId = document.getElementById('entry-activity').value;
    const date = document.getElementById('entry-date').value;
    const startStr = document.getElementById('entry-start').value;
    const endStr = document.getElementById('entry-end').value;
    const notes = document.getElementById('entry-notes').value;

    // Convert to Timestamps
    const startMs = timeStringToMs(startStr);
    const endMs = timeStringToMs(endStr);
    
    // Construct Date objects
    const startObj = new Date(date + 'T' + startStr);
    const endObj = new Date(date + 'T' + endStr);

    if (endObj <= startObj) {
        alert("End time must be after start time");
        return;
    }

    const duration = endObj - startObj;
    const newEntry = {
        id: id || uuid(),
        activityId: actId,
        date: date,
        startTime: startObj.getTime(),
        endTime: endObj.getTime(),
        duration: duration,
        notes: notes
    };

    if (id) {
        // Update existing
        const idx = appData.timeEntries.findIndex(e => e.id === id);
        if (idx > -1) appData.timeEntries[idx] = newEntry;
    } else {
        // Add new
        appData.timeEntries.push(newEntry);
        // Link to habit if applicable
        checkHabitLink(actId, duration);
    }

    saveData();
    closeModal('modal-manual-entry');
    renderTimeline(document.getElementById('current-date-picker').value);
    updateDailySummary();
};

function deleteEntry(id) {
    if (confirm("Delete this time entry?")) {
        appData.timeEntries = appData.timeEntries.filter(e => e.id !== id);
        saveData();
        closeModal('modal-manual-entry');
        renderTimeline(document.getElementById('current-date-picker').value);
        updateDailySummary();
    }
}

// Previous day report reminder
window.addEventListener('load', () => {
    initTimeTracker();
    
    // Check if we viewed a report for yesterday
    const today = getTodayStr();
    const lastLogin = localStorage.getItem('last_login_date');
    
    if (lastLogin && lastLogin !== today) {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yStr = yesterday.toISOString().split('T')[0];
        
        // Show nudge
        const nudge = document.createElement('div');
        nudge.className = 'notification';
        nudge.style.background = '#eef2ff';
        nudge.innerHTML = `
            <strong>Welcome back!</strong> Do you want to download the report for yesterday (${yStr})?
            <div style="margin-top:5px">
                <button class="btn btn-sm btn-primary" id="nudge-yes">Download</button>
                <button class="btn btn-sm btn-outline" onclick="this.parentElement.parentElement.remove()">Dismiss</button>
            </div>
        `;
        document.getElementById('notification-area').appendChild(nudge);
        
        document.getElementById('nudge-yes').onclick = () => {
            document.getElementById('current-date-picker').value = yStr;
            renderTimeline(yStr);
            generateDailyPDF();
            nudge.remove();
        };
    }
    localStorage.setItem('last_login_date', today);
});