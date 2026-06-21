/**
 * BandSync - Band Rehearsal Schedule Coordinator
 * Core JavaScript Logic
 */

document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // State Management
    // ==========================================
    let members = []; // Array of { id: string, name: string, slots: Set(string) }
    let currentDays = []; // Generated 7 days list
    let hours = []; // Generating hours: '09:00' to '22:00'
    
    // UI state
    let isEditMode = false;
    let activeMemberId = null;
    let isDragging = false;
    let dragAction = 'select'; // 'select' | 'deselect'
    let isHeatmapMode = false;

    // Local Storage keys for persistence (without DB, local storage is a premium addition)
    const STORAGE_KEY = 'bandsync_members';

    // ==========================================
    // DOM Elements
    // ==========================================
    const memberForm = document.getElementById('member-form');
    const memberNameInput = document.getElementById('member-name');
    const btnSaveMember = document.getElementById('btn-save-member');
    const btnSaveText = document.getElementById('btn-save-text');
    const btnCancelEdit = document.getElementById('btn-cancel-edit');
    const formActionTitle = document.getElementById('form-action-title');
    
    const memberCountEl = document.getElementById('member-count');
    const membersEmptyEl = document.getElementById('members-empty');
    const membersListEl = document.getElementById('members-list');
    const btnClearAll = document.getElementById('btn-clear-all');
    const btnCalculate = document.getElementById('btn-calculate');
    
    const calendarGrid = document.getElementById('calendar-grid');
    const calendarModeTitle = document.getElementById('calendar-mode-title');
    const calendarModeDesc = document.getElementById('calendar-mode-desc');
    const btnClearGrid = document.getElementById('btn-clear-grid');
    const heatmapLegendContainer = document.getElementById('heatmap-legend-container');
    
    const resultsSection = document.getElementById('results-section');
    const btnCloseResults = document.getElementById('btn-close-results');
    const statMaxMembers = document.getElementById('stat-max-members');
    const statBestSlotsCount = document.getElementById('stat-best-slots-count');
    const recommendationsContainer = document.getElementById('recommendations-container');
    const shareTextarea = document.getElementById('share-text');
    const btnCopyShare = document.getElementById('btn-copy-share');
    
    const tooltip = document.getElementById('custom-tooltip');

    // ==========================================
    // Initialization
    // ==========================================
    const init = () => {
        setupTimeRanges();
        generateCalendarHeaders();
        generateCalendarRows();
        loadSavedData();
        setupGlobalEvents();
        updateUI();
    };

    // Setup dates and hours
    const setupTimeRanges = () => {
        // Generate next 7 days dynamically
        const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
        const now = new Date();
        
        for (let i = 0; i < 7; i++) {
            const date = new Date(now);
            date.setDate(now.getDate() + i);
            
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            const dateString = `${year}-${month}-${day}`;
            
            currentDays.push({
                dateString,
                dayLabel: weekdays[date.getDay()],
                displayDate: `${date.getMonth() + 1}/${date.getDate()}`,
                dayOfWeek: date.getDay()
            });
        }

        // Generate hours 09:00 to 22:00
        for (let h = 9; h <= 22; h++) {
            hours.push(String(h).padStart(2, '0') + ':00');
        }
    };

    // Load saved data from localStorage (if any)
    const loadSavedData = () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);
                // Convert arrays back to Sets
                members = parsed.map(m => ({
                    ...m,
                    slots: new Set(m.slots)
                }));
            }
        } catch (e) {
            console.error('Error loading data from localStorage', e);
        }
    };

    // Save current state to localStorage
    const saveToStorage = () => {
        try {
            const toStore = members.map(m => ({
                ...m,
                slots: Array.from(m.slots)
            }));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
        } catch (e) {
            console.error('Error saving data to localStorage', e);
        }
    };

    // ==========================================
    // Calendar Builder
    // ==========================================
    const generateCalendarHeaders = () => {
        currentDays.forEach(day => {
            const headerCell = document.createElement('div');
            headerCell.className = 'grid-header-cell';
            
            // Add weekend styling
            if (day.dayOfWeek === 0) headerCell.classList.add('weekend-sun');
            if (day.dayOfWeek === 6) headerCell.classList.add('weekend-sat');
            
            headerCell.innerHTML = `
                <span class="day-name">${day.dayLabel}</span>
                <span class="day-date">${day.displayDate}</span>
            `;
            calendarGrid.appendChild(headerCell);
        });
    };

    const generateCalendarRows = () => {
        hours.forEach(hour => {
            // 1. Add time label
            const labelCell = document.createElement('div');
            labelCell.className = 'grid-cell time-row-label';
            labelCell.textContent = hour;
            calendarGrid.appendChild(labelCell);

            // 2. Add 7 day cells
            currentDays.forEach(day => {
                const cell = document.createElement('div');
                cell.className = 'grid-cell';
                cell.setAttribute('data-date', day.dateString);
                cell.setAttribute('data-time', hour);
                cell.setAttribute('data-key', `${day.dateString}T${hour}`);
                
                // Add event listeners for click and drag selection
                setupCellEvents(cell);
                
                calendarGrid.appendChild(cell);
            });
        });
    };

    // ==========================================
    // Grid Selection & Event Handlers
    // ==========================================
    const setupCellEvents = (cell) => {
        // Drag events (Desktop)
        cell.addEventListener('mousedown', (e) => {
            if (isHeatmapMode) return;
            e.preventDefault();
            isDragging = true;
            
            if (cell.classList.contains('selected')) {
                cell.classList.remove('selected');
                dragAction = 'deselect';
            } else {
                cell.classList.add('selected');
                dragAction = 'select';
            }
        });

        cell.addEventListener('mouseenter', () => {
            if (isDragging && !isHeatmapMode) {
                if (dragAction === 'select') {
                    cell.classList.add('selected');
                } else {
                    cell.classList.remove('selected');
                }
            }
        });

        // Hover events for custom tooltip (Heatmap Mode & Normal Mode)
        cell.addEventListener('mouseover', (e) => {
            showCellTooltip(cell, e);
        });

        cell.addEventListener('mousemove', (e) => {
            positionTooltip(e);
        });

        cell.addEventListener('mouseleave', () => {
            hideTooltip();
        });

        // Mobile Tap Support
        cell.addEventListener('click', () => {
            if (isHeatmapMode) return;
            // Only toggle if not currently in a drag operation to avoid double trigger
            if (!isDragging) {
                cell.classList.toggle('selected');
            }
        });
    };

    const setupGlobalEvents = () => {
        // Global mouseup to stop dragging
        window.addEventListener('mouseup', () => {
            isDragging = false;
        });

        // Button: Save Member
        btnSaveMember.addEventListener('click', handleSaveMember);
        
        // Button: Cancel Edit
        btnCancelEdit.addEventListener('click', handleCancelEdit);

        // Button: Clear Grid
        btnClearGrid.addEventListener('click', clearGridSelection);

        // Button: Calculate Common Times
        btnCalculate.addEventListener('click', runRehearsalOverlapAnalysis);

        // Button: Clear All Data
        btnClearAll.addEventListener('click', handleClearAll);

        // Button: Close Results Panel
        btnCloseResults.addEventListener('click', exitHeatmapMode);

        // Button: Copy Share Text
        btnCopyShare.addEventListener('click', copyShareSummary);
    };

    // ==========================================
    // Tooltip Logic
    // ==========================================
    const showCellTooltip = (cell, event) => {
        const key = cell.getAttribute('data-key');
        const dateStr = cell.getAttribute('data-date');
        const timeStr = cell.getAttribute('data-time');
        
        // Parse date for tooltip header
        const dayObj = currentDays.find(d => d.dateString === dateStr);
        if (!dayObj) return;

        const timeLabel = `${dayObj.displayDate} (${dayObj.dayLabel}) ${timeStr}`;
        let tooltipContent = '';

        if (isHeatmapMode) {
            if (members.length === 0) return;
            
            const availableNames = [];
            const unavailableNames = [];

            members.forEach(m => {
                if (m.slots.has(key)) {
                    availableNames.push(m.name);
                } else {
                    unavailableNames.push(m.name);
                }
            });

            const count = availableNames.length;
            const pct = Math.round((count / members.length) * 100);

            tooltipContent = `
                <div class="tooltip-title">${timeLabel}</div>
                <div class="tooltip-body">
                    <strong>공통 가능도: ${count}명 / ${members.length}명 (${pct}%)</strong><br>
                    ${count > 0 ? `<span style="color: var(--color-cyan)">✔ 가능: ${availableNames.join(', ')}</span><br>` : ''}
                    ${unavailableNames.length > 0 ? `<span style="color: var(--color-danger)">✖ 불가능: ${unavailableNames.join(', ')}</span>` : ''}
                </div>
            `;
        } else {
            // Edit / Add mode tooltip helper
            const isSel = cell.classList.contains('selected');
            tooltipContent = `
                <div class="tooltip-title">${timeLabel}</div>
                <div class="tooltip-body">
                    ${isSel ? '선택 해제하려면 클릭 또는 드래그하세요.' : '가능한 시간으로 표시하려면 클릭 또는 드래그하세요.'}
                </div>
            `;
        }

        tooltip.innerHTML = tooltipContent;
        tooltip.classList.remove('hidden');
        positionTooltip(event);
    };

    const positionTooltip = (event) => {
        const tooltipWidth = tooltip.offsetWidth;
        const tooltipHeight = tooltip.offsetHeight;
        
        let left = event.pageX + 15;
        let top = event.pageY + 15;
        
        // Overflow checking
        if (left + tooltipWidth > window.innerWidth) {
            left = event.pageX - tooltipWidth - 15;
        }
        if (top + tooltipHeight > window.pageYOffset + window.innerHeight) {
            top = event.pageY - tooltipHeight - 15;
        }

        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
    };

    const hideTooltip = () => {
        tooltip.classList.add('hidden');
    };

    // ==========================================
    // Grid Utilities
    // ==========================================
    const clearGridSelection = () => {
        const cells = calendarGrid.querySelectorAll('.grid-cell:not(.time-row-label)');
        cells.forEach(cell => cell.classList.remove('selected'));
    };

    const getSelectedSlotsFromGrid = () => {
        const selectedCells = calendarGrid.querySelectorAll('.grid-cell.selected');
        const slots = [];
        selectedCells.forEach(cell => {
            slots.push(cell.getAttribute('data-key'));
        });
        return slots;
    };

    const setGridSelectionFromSlots = (slotsSet) => {
        clearGridSelection();
        const cells = calendarGrid.querySelectorAll('.grid-cell:not(.time-row-label)');
        cells.forEach(cell => {
            const key = cell.getAttribute('data-key');
            if (slotsSet.has(key)) {
                cell.classList.add('selected');
            }
        });
    };

    // ==========================================
    // Member Operations (Add, Edit, Delete)
    // ==========================================
    function handleSaveMember() {
        if (isHeatmapMode) {
            exitHeatmapMode();
        }

        const name = memberNameInput.value.trim();
        if (!name) {
            alert('이름을 입력해주세요.');
            memberNameInput.focus();
            return;
        }

        const selectedSlots = getSelectedSlotsFromGrid();
        if (selectedSlots.length === 0) {
            alert('가능한 시간대를 최소 한 개 이상 선택해주세요.');
            return;
        }

        if (isEditMode && activeMemberId) {
            // Edit existing member
            const memberIdx = members.findIndex(m => m.id === activeMemberId);
            if (memberIdx !== -1) {
                members[memberIdx].name = name;
                members[memberIdx].slots = new Set(selectedSlots);
            }
            
            // Exit Edit Mode
            isEditMode = false;
            activeMemberId = null;
            btnSaveText.textContent = '부원 추가';
            formActionTitle.textContent = '부원 추가하기';
            btnCancelEdit.classList.add('hidden');
        } else {
            // Add new member
            const newMember = {
                id: Date.now().toString(),
                name,
                slots: new Set(selectedSlots),
                color: getMemberColor(members.length)
            };
            members.push(newMember);
        }

        saveToStorage();
        clearGridSelection();
        memberNameInput.value = '';
        updateUI();
    }

    function handleCancelEdit() {
        isEditMode = false;
        activeMemberId = null;
        btnSaveText.textContent = '부원 추가';
        formActionTitle.textContent = '부원 추가하기';
        btnCancelEdit.classList.add('hidden');
        memberNameInput.value = '';
        clearGridSelection();
        updateUI();
    }

    const editMember = (memberId) => {
        if (isHeatmapMode) {
            exitHeatmapMode();
        }

        const member = members.find(m => m.id === memberId);
        if (!member) return;

        isEditMode = true;
        activeMemberId = memberId;
        
        memberNameInput.value = member.name;
        btnSaveText.textContent = '수정 완료';
        formActionTitle.textContent = '부원 일정 수정';
        btnCancelEdit.classList.remove('hidden');

        // Load selections to calendar
        setGridSelectionFromSlots(member.slots);
        
        // Highlight active member in list
        updateUI();
        
        // Focus the name input
        memberNameInput.focus();
    };

    const deleteMember = (memberId) => {
        if (confirm('이 부원을 목록에서 삭제하시겠습니까?')) {
            members = members.filter(m => m.id !== memberId);
            if (activeMemberId === memberId) {
                handleCancelEdit();
            } else {
                saveToStorage();
                updateUI();
            }
            
            if (isHeatmapMode) {
                // Recalculate heatmap if we deleted someone
                if (members.length > 0) {
                    runRehearsalOverlapAnalysis();
                } else {
                    exitHeatmapMode();
                }
            }
        }
    };

    function handleClearAll() {
        if (confirm('정말로 모든 부원 데이터와 일정을 초기화하시겠습니까?')) {
            members = [];
            saveToStorage();
            if (isEditMode) {
                handleCancelEdit();
            } else {
                clearGridSelection();
                exitHeatmapMode();
                updateUI();
            }
        }
    }

    // Cyclical member colors for premium styling
    const getMemberColor = (index) => {
        const colors = [
            '#6366f1', // Indigo
            '#a855f7', // Purple
            '#06b6d4', // Cyan
            '#f43f5e', // Rose
            '#10b981', // Emerald
            '#eab308', // Yellow
            '#f97316'  // Orange
        ];
        return colors[index % colors.length];
    };

    // ==========================================
    // UI Render Utilities
    // ==========================================
    const updateUI = () => {
        // 1. Update Member Counts
        memberCountEl.textContent = members.length;
        
        // 2. Render Member List
        if (members.length === 0) {
            membersEmptyEl.classList.remove('hidden');
            membersListEl.classList.add('hidden');
            btnCalculate.disabled = true;
        } else {
            membersEmptyEl.classList.add('hidden');
            membersListEl.classList.remove('hidden');
            btnCalculate.disabled = false;
            
            membersListEl.innerHTML = '';
            members.forEach(member => {
                const li = document.createElement('li');
                li.className = `member-item ${activeMemberId === member.id ? 'active-editing' : ''}`;
                
                li.innerHTML = `
                    <div class="member-info">
                        <span class="member-color-indicator" style="color: ${member.color}; background-color: ${member.color}"></span>
                        <span class="member-name">${escapeHTML(member.name)}</span>
                        <span class="member-slot-count">${member.slots.size}칸</span>
                    </div>
                    <div class="member-actions">
                        <button type="button" class="btn-icon-action edit" title="일정 수정" data-id="${member.id}">
                            <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button type="button" class="btn-icon-action delete" title="삭제" data-id="${member.id}">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                `;
                membersListEl.appendChild(li);
            });

            // Bind click handlers for dynamic elements
            membersListEl.querySelectorAll('.btn-icon-action.edit').forEach(btn => {
                btn.addEventListener('click', () => editMember(btn.getAttribute('data-id')));
            });
            membersListEl.querySelectorAll('.btn-icon-action.delete').forEach(btn => {
                btn.addEventListener('click', () => deleteMember(btn.getAttribute('data-id')));
            });
        }
    };

    // Helper to prevent HTML injections
    const escapeHTML = (str) => {
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    };

    // ==========================================
    // Overlap Calculation & Heatmap Renderer
    // ==========================================
    function runRehearsalOverlapAnalysis() {
        if (members.length === 0) return;
        
        isHeatmapMode = true;
        heatmapLegendContainer.classList.remove('hidden');
        resultsSection.classList.remove('hidden');

        // Update Title to indicate heatmap mode
        calendarModeTitle.innerHTML = `<i class="fa-solid fa-fire text-accent animate-pulse"></i> 공통 시간대 시각화`;
        calendarModeDesc.textContent = '색상이 밝을수록 더 많은 부원들이 모일 수 있는 시간대입니다.';
        
        // Hide Clear button in result mode
        btnClearGrid.classList.add('hidden');
        
        // Cancel edit if active
        if (isEditMode) {
            handleCancelEdit();
            isHeatmapMode = true; // reset since cancel edit overrides it
            heatmapLegendContainer.classList.remove('hidden');
            resultsSection.classList.remove('hidden');
        }

        // Calculate overlap map
        // key -> Array of member names available
        const overlapMap = {};
        let maxOverlapCount = 0;
        
        // Initialize keys
        currentDays.forEach(day => {
            hours.forEach(hour => {
                const key = `${day.dateString}T${hour}`;
                overlapMap[key] = [];
            });
        });

        // Populate availability
        members.forEach(member => {
            member.slots.forEach(slotKey => {
                if (overlapMap[slotKey]) {
                    overlapMap[slotKey].push(member.name);
                }
            });
        });

        // Render Heatmap on cells
        const cells = calendarGrid.querySelectorAll('.grid-cell:not(.time-row-label)');
        cells.forEach(cell => {
            const key = cell.getAttribute('data-key');
            const availableNames = overlapMap[key] || [];
            const count = availableNames.length;
            
            if (count > maxOverlapCount) {
                maxOverlapCount = count;
            }

            // Remove any select styling
            cell.classList.remove('selected');
            cell.className = 'grid-cell'; // reset classes

            // Color coding based on proportion of members
            if (count > 0 && members.length > 0) {
                const fraction = count / members.length;
                let level = 1;
                if (fraction > 0.75) level = 4;
                else if (fraction > 0.5) level = 3;
                else if (fraction > 0.25) level = 2;
                
                cell.classList.add(`heatmap-level-${level}`);
                
                // Add inline styling for exact fraction for flawless scalability
                cell.style.backgroundColor = `rgba(6, 182, 212, ${fraction * 0.95})`;
                
                // Special visual indicator if 100% matches
                if (count === members.length) {
                    cell.style.boxShadow = 'inset 0 0 10px rgba(6, 182, 212, 0.4)';
                    cell.style.border = '1px solid rgba(6, 182, 212, 0.6)';
                }
            } else {
                cell.style.backgroundColor = '';
                cell.style.boxShadow = '';
                cell.style.border = '';
            }
        });

        // Generate recommendations
        generateRecommendations(overlapMap, maxOverlapCount);
    }

    function exitHeatmapMode() {
        isHeatmapMode = false;
        heatmapLegendContainer.classList.add('hidden');
        resultsSection.classList.add('hidden');
        
        calendarModeTitle.innerHTML = `<i class="fa-regular fa-calendar-days"></i> 시간표 설정`;
        calendarModeDesc.textContent = '새로운 부원의 가능한 시간대를 선택하는 중입니다.';
        btnClearGrid.classList.remove('hidden');

        // Clear inline styles and restore standard cells
        const cells = calendarGrid.querySelectorAll('.grid-cell:not(.time-row-label)');
        cells.forEach(cell => {
            cell.className = 'grid-cell';
            cell.style.backgroundColor = '';
            cell.style.boxShadow = '';
            cell.style.border = '';
        });

        // Reload current grid if we were editing or just keep empty
        if (isEditMode && activeMemberId) {
            const member = members.find(m => m.id === activeMemberId);
            if (member) setGridSelectionFromSlots(member.slots);
        } else {
            clearGridSelection();
        }
    }

    // ==========================================
    // Recommendation & Sharing Text Engine
    // ==========================================
    const generateRecommendations = (overlapMap, maxOverlapCount) => {
        // We only care if there is at least some overlap (e.g. maxOverlap >= 2 or at least 1 if only 1 member)
        const threshold = Math.max(2, maxOverlapCount);
        const bestSlots = [];

        // Build list of slots meeting threshold
        for (const [key, names] of Object.entries(overlapMap)) {
            if (names.length >= threshold) {
                const [datePart, hourPart] = key.split('T');
                const hourVal = parseInt(hourPart.split(':')[0], 10);
                bestSlots.push({
                    key,
                    datePart,
                    hourPart,
                    hourVal,
                    count: names.length,
                    names
                });
            }
        }

        // Group slots chronologically by Date
        const groupedByDate = {};
        bestSlots.forEach(slot => {
            if (!groupedByDate[slot.datePart]) {
                groupedByDate[slot.datePart] = [];
            }
            groupedByDate[slot.datePart].push(slot);
        });

        // Group contiguous hours for clean presentation
        const recommendations = [];

        Object.keys(groupedByDate).sort().forEach(dateStr => {
            const slotsForDate = groupedByDate[dateStr];
            
            // Sort by hour integer value
            slotsForDate.sort((a, b) => a.hourVal - b.hourVal);
            
            // We want to group slots that have the SAME count of people and contiguous hours
            let i = 0;
            while (i < slotsForDate.length) {
                let startSlot = slotsForDate[i];
                let runEndHour = startSlot.hourVal;
                let j = i + 1;
                
                // Track names of available members for this chunk
                let matchNames = [...startSlot.names];

                while (j < slotsForDate.length) {
                    const nextSlot = slotsForDate[j];
                    
                    // Contiguous hourly slot check and matching count check
                    // We only group if they have exactly the same member set or very similar.
                    // For perfect synchronization, checking if availability sets match exactly is standard:
                    const setsMatch = nextSlot.names.length === startSlot.names.length &&
                                      nextSlot.names.every(n => startSlot.names.includes(n));

                    if (nextSlot.hourVal === runEndHour + 1 && setsMatch) {
                        runEndHour = nextSlot.hourVal;
                        j++;
                    } else {
                        break;
                    }
                }

                // Format slot range label
                const startHourLabel = String(startSlot.hourVal).padStart(2, '0') + ':00';
                const endHourLabel = String(runEndHour + 1).padStart(2, '0') + ':00';
                const totalHours = (runEndHour + 1) - startSlot.hourVal;

                recommendations.push({
                    dateStr,
                    startTime: startHourLabel,
                    endTime: endHourLabel,
                    duration: totalHours,
                    count: startSlot.count,
                    names: matchNames
                });

                i = j; // skip forward
            }
        });

        // Sort recommendations:
        // 1. Highest number of participants first
        // 2. Chronological order second
        recommendations.sort((a, b) => {
            if (b.count !== a.count) return b.count - a.count;
            if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
            return a.startTime.localeCompare(b.startTime);
        });

        // Render Stats Column
        statMaxMembers.textContent = `${maxOverlapCount} / ${members.length} 명`;
        statBestSlotsCount.textContent = `${recommendations.length}개`;

        // Render Recommendation cards
        recommendationsContainer.innerHTML = '';
        
        if (recommendations.length === 0) {
            recommendationsContainer.innerHTML = `
                <div class="empty-state">
                    <i class="fa-regular fa-face-frown empty-icon"></i>
                    <p>조율 가능한 시간대가 없습니다.</p>
                    <span>부원들의 일정을 수정하거나 더 다양한 시간대를 선택해 보세요.</span>
                </div>
            `;
            shareTextarea.value = '';
            return;
        }

        recommendations.forEach((rec, idx) => {
            const dayObj = currentDays.find(d => d.dateString === rec.dateStr);
            if (!dayObj) return;

            const isBest = rec.count === maxOverlapCount;
            const recCard = document.createElement('div');
            recCard.className = `recommend-item ${isBest ? 'best-match' : ''}`;
            
            const isPerfect = rec.count === members.length;
            const badgeClass = isPerfect ? 'perfect' : '';
            const badgeLabel = isPerfect ? '전원 가능' : `${rec.count}명 가능`;

            recCard.innerHTML = `
                <div class="recommend-time-info">
                    <span class="recommend-date">${dayObj.displayDate} (${dayObj.dayLabel})</span>
                    <span class="recommend-hour">${rec.startTime} ~ ${rec.endTime} (${rec.duration}시간)</span>
                </div>
                <div class="recommend-member-status">
                    <span class="recommend-badge ${badgeClass}">${badgeLabel}</span>
                    <span class="recommend-avail-names" title="${rec.names.join(', ')}">${rec.names.join(', ')}</span>
                </div>
            `;
            recommendationsContainer.appendChild(recCard);
        });

        // Build Share Text
        buildShareText(recommendations, maxOverlapCount);
    };

    const buildShareText = (recommendations, maxOverlapCount) => {
        let text = `🎸 [BandSync] 합주 일정 조율 결과 안내 🥁\n`;
        text += `───────────────────────\n`;
        text += `📅 참여 부원 (${members.length}명): ${members.map(m => m.name).join(', ')}\n\n`;
        
        text += `🔥 최다 참여 가능 인원: ${maxOverlapCount}명\n\n`;
        text += `★ 추천 합주 시간대:\n`;

        // Pick top 5 recommendations to keep message readable
        const topRecs = recommendations.slice(0, 5);
        topRecs.forEach((rec, idx) => {
            const dayObj = currentDays.find(d => d.dateString === rec.dateStr);
            if (!dayObj) return;
            
            const isPerfect = rec.count === members.length;
            const status = isPerfect ? '(전원 가능!)' : `(${rec.count}명 가능 - ${rec.names.join(', ')})`;
            
            text += `${idx + 1}. ${dayObj.displayDate} (${dayObj.dayLabel}) ${rec.startTime} ~ ${rec.endTime} ${status}\n`;
        });

        if (recommendations.length > 5) {
            text += `...외 ${recommendations.length - 5}개의 후보 시간대가 더 있습니다.\n`;
        }

        text += `───────────────────────\n`;
        text += `일정을 확인하시고 단톡방에서 최종 확정해 주세요! 😊`;
        
        shareTextarea.value = text;
    };

    function copyShareSummary() {
        if (!shareTextarea.value) return;
        
        shareTextarea.select();
        shareTextarea.setSelectionRange(0, 99999); // For mobile devices
        
        try {
            navigator.clipboard.writeText(shareTextarea.value).then(() => {
                // Visual feedback on button
                const origHTML = btnCopyShare.innerHTML;
                btnCopyShare.innerHTML = `<i class="fa-solid fa-clipboard-check"></i> 복사 완료!`;
                btnCopyShare.style.backgroundColor = 'var(--color-cyan)';
                btnCopyShare.style.color = '#080c14';
                
                setTimeout(() => {
                    btnCopyShare.innerHTML = origHTML;
                    btnCopyShare.style.backgroundColor = '';
                    btnCopyShare.style.color = '';
                }, 2000);
            });
        } catch (err) {
            console.error('Failed to copy text: ', err);
            alert('복사에 실패했습니다. 텍스트 상자의 텍스트를 직접 드래그하여 복사해주세요.');
        }
    }

    // Run app!
    init();
});
