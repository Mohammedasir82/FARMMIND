// FarmMind SaaS Core Logic Controller
const API = 'http://localhost:8000/api';

// Platform Global State Registry
const state = {
  user: null,
  farms: [],
  activeFarm: null,
  activeSection: 'intelligence',
  theme: 'dark',
  alerts: [],
  memories: [],
  charts: {
    growth: null,
    weather: null,
    water: null
  },
  activeTimelineEditId: null
};

// ─────────────────────────── Initializer & Setup ─────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Validate authentication
  const cachedUser = sessionStorage.getItem('fm_user');
  if (!cachedUser) {
    window.location.href = '/';
    return;
  }
  state.user = JSON.parse(cachedUser);
  
  // Set user profile visuals
  document.getElementById('navUserName').innerText = state.user.name;
  document.getElementById('navUserInitials').innerText = state.user.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  
  // Retrieve settings/theme
  const cachedTheme = localStorage.getItem('fm_theme') || 'dark';
  setTheme(cachedTheme);

  // Initialize data pings
  loadUserFarms();
});

// Theme Toggle Controllers
function toggleTheme() {
  const newTheme = state.theme === 'dark' ? 'light' : 'dark';
  setTheme(newTheme);
}

function setTheme(themeName) {
  state.theme = themeName;
  document.documentElement.setAttribute('data-theme', themeName);
  localStorage.setItem('fm_theme', themeName);
  
  const themeLabel = document.getElementById('settingsThemeLabel');
  if (themeLabel) {
    themeLabel.innerText = themeName === 'dark' ? 'Dark Mode (Active)' : 'Light Mode (Active)';
  }
}

// Section Selector Engine
function showSection(sectionId) {
  state.activeSection = sectionId;
  
  // Hide all sections
  const sections = ['intelligence', 'map', 'climate', 'mentor', 'memory', 'seasons', 'whatif', 'analytics', 'alerts', 'profit', 'overview', 'chat', 'settings'];
  sections.forEach(sec => {
    const el = document.getElementById(`section-${sec}`);
    if (el) el.style.display = 'none';
    
    const nav = document.getElementById(`nav-${sec}`);
    if (nav) nav.classList.remove('active');
  });

  // Display active section
  const activeEl = document.getElementById(`section-${sectionId}`);
  if (activeEl) {
    activeEl.style.display = 'block';
    activeEl.classList.add('animate-fade-in');
  }
  
  const activeNav = document.getElementById(`nav-${sectionId}`);
  if (activeNav) activeNav.classList.add('active');

  // Trigger Section Data Loaders
  if (sectionId === 'map') initSmartFarmMap();
  if (sectionId === 'memory') loadFarmMemoryTimeline();
  if (sectionId === 'seasons') loadGhostOfSeasonsPast();
  if (sectionId === 'analytics') initializeAnalyticsCharts();
  if (sectionId === 'profit') calculateROI();
  if (sectionId === 'overview') loadFarmOverviewTab();
  if (sectionId === 'chat') loadChatHistoryWindow();
  if (sectionId === 'settings') loadSettingsTab();
}

// Toast Alert System
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast-fm ${type}`;
  const iconMap = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-triangle',
    warning: 'fa-bell',
    info: 'fa-info-circle'
  };
  
  toast.innerHTML = `
    <i class="fa ${iconMap[type]}" style="font-size: 1.25rem;"></i>
    <div style="font-size: 0.9rem; font-weight: 600;">${message}</div>
  `;
  container.appendChild(toast);
  
  setTimeout(() => {
    toast.style.animation = 'slideInRight 0.3s ease reverse forwards';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Dynamic Loaders
function showLoader(text = 'Syncing platform...') {
  document.getElementById('loadingText').innerText = text;
  document.getElementById('loadingOverlay').style.display = 'flex';
}

function hideLoader() {
  document.getElementById('loadingOverlay').style.display = 'none';
}

function logout() {
  sessionStorage.removeItem('fm_user');
  window.location.href = '/';
}

// ─────────────────────────── API bindings ────────────────────────────

async function request(endpoint, method = 'GET', body = null) {
  if (!state.user) return null;
  const headers = {
    'Content-Type': 'application/json',
    'x-user-id': state.user.id
  };
  const config = { method, headers };
  if (body) config.body = JSON.stringify(body);

  try {
    const res = await fetch(`${API}${endpoint}`, config);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'API Request failed');
    return data;
  } catch (err) {
    showToast(err.message, 'error');
    console.error(err);
    return null;
  }
}

// ─────────────────────────── Farms Management ────────────────────────

async function loadUserFarms() {
  showLoader('Provisioning user properties...');
  const res = await request('/farms');
  hideLoader();

  if (res && res.success) {
    state.farms = res.farms;
    populateFarmSelectDropdown();
    
    // Select default active farm
    if (state.farms.length > 0) {
      const prevId = localStorage.getItem('fm_active_farm_id');
      const found = state.farms.find(f => f.id == prevId);
      state.activeFarm = found ? found : state.farms[0];
      
      document.getElementById('farmSelect').value = state.activeFarm.id;
      localStorage.setItem('fm_active_farm_id', state.activeFarm.id);
      
      onActiveFarmSync();
    } else {
      showToast('Welcome to FarmMind! Please configure a new farm holding property.', 'info');
      showSection('overview');
    }
  }
}

function populateFarmSelectDropdown() {
  const select = document.getElementById('farmSelect');
  select.innerHTML = '<option value="">Choose Property...</option>';
  state.farms.forEach(f => {
    const opt = document.createElement('option');
    opt.value = f.id;
    opt.innerText = `${f.farm_name} (${f.crop})`;
    select.appendChild(opt);
  });
}

function onFarmChange() {
  const selectId = document.getElementById('farmSelect').value;
  if (!selectId) return;

  const found = state.farms.find(f => f.id == selectId);
  if (found) {
    state.activeFarm = found;
    localStorage.setItem('fm_active_farm_id', found.id);
    showToast(`Active property switched to: ${found.farm_name}`, 'success');
    onActiveFarmSync();
  }
}

async function onActiveFarmSync() {
  if (!state.activeFarm) return;
  showLoader(`Synchronizing analytics for ${state.activeFarm.farm_name}...`);
  
  await fetchSmartAlerts();
  await refreshWeatherData();
  
  showSection(state.activeSection);
  hideLoader();
}

function openAddFarmModal() {
  document.getElementById('addFarmModal').style.display = 'flex';
}
function closeAddFarmModal() {
  document.getElementById('addFarmModal').style.display = 'none';
}

async function handleNewFarmCreation(e) {
  e.preventDefault();
  const farm_name = document.getElementById('modalFarmName').value.trim();
  const location = document.getElementById('modalLocation').value.trim();
  const farm_size = parseFloat(document.getElementById('modalSize').value);
  const crop = document.getElementById('modalCrop').value.trim();
  const season = document.getElementById('modalSeason').value;
  const weather_zone = document.getElementById('modalZone').value;

  const payload = { farm_name, location, crop, farm_size, season, weather_zone };
  
  showLoader('Configuring property parameters...');
  const res = await request('/farms', 'POST', payload);
  hideLoader();

  if (res && res.success) {
    showToast(`Property ${farm_name} provisioned!`, 'success');
    closeAddFarmModal();
    loadUserFarms();
  }
}

// ─────────────────────────── SECTION 1: AI FARM INTELLIGENCE ─────────

async function generateNewRecommendation() {
  if (!state.activeFarm) {
    showToast('Please select or configure a farm first.', 'warning');
    return;
  }
  showLoader('Invoking AI recommendation engine...');
  const res = await request(`/recommend/${state.activeFarm.id}`, 'POST');
  hideLoader();

  if (res && res.success) {
    showToast('AI Platform Intelligence metrics refreshed!', 'success');
    updateIntelligenceDashboard(res);
  }
}

function updateIntelligenceDashboard(res) {
  const rec = res.recommendation;
  
  document.getElementById('intelHealthScore').innerText = `${rec.health_score || 80}/100`;
  document.getElementById('intelWeatherRisk').innerText = `${rec.risk_score || 20}%`;
  document.getElementById('intelAIConfidence').innerText = `${rec.confidence_score || 85}%`;
  document.getElementById('intelGrowthStage').innerText = rec.growth_stage || 'Vegetative';

  document.getElementById('intelSummaryText').innerText = rec.overall_summary || 'N/A';
  
  document.getElementById('intelBestWindow').innerText = rec.best_farming_window || '--';
  document.getElementById('intelEstYield').innerText = rec.estimated_yield || '--';
  
  const profitLabel = document.getElementById('intelEstProfit');
  profitLabel.innerText = rec.profit_estimate || '--';
  profitLabel.style.color = 'var(--primary)';

  const priorityBox = document.getElementById('intelTopPriority');
  const priorityAction = document.getElementById('intelPriorityAction');
  
  if (rec.irrigation_advice && rec.irrigation_advice.action) {
    priorityBox.style.display = 'block';
    priorityAction.innerHTML = `<span style="color:var(--info); font-weight:800;">[IRRIGATION]</span> ${rec.irrigation_advice.action} - ${rec.irrigation_advice.reason}`;
  } else if (rec.daily_action_plan && rec.daily_action_plan.length > 0) {
    priorityBox.style.display = 'block';
    priorityAction.innerHTML = `<span style="color:var(--primary); font-weight:800;">[DAILY PLAN]</span> ${rec.daily_action_plan[0].task}`;
  } else {
    priorityBox.style.display = 'none';
  }

  updateMentorSection(rec);
}

// ─────────────────────────── SECTION 2: CLIMATE INTELLIGENCE ─────────

async function refreshWeatherData() {
  if (!state.activeFarm) return;
  const res = await request(`/weather/${state.activeFarm.id}`);
  if (res && res.success) {
    updateWeatherUI(res.weather);
  }
}

function updateWeatherUI(data) {
  const current = data.current;
  const forecast = data.forecast;

  document.getElementById('weatherCity').innerText = `${current.location}, ${current.country}`;
  document.getElementById('weatherDesc').innerText = current.description;
  document.getElementById('weatherTemp').innerText = current.temperature;
  document.getElementById('weatherHumidity').innerText = `${current.humidity}%`;
  document.getElementById('weatherWind').innerText = `${current.wind_speed} km/h`;
  document.getElementById('weatherRainfall').innerText = `${current.rainfall} mm`;
  document.getElementById('weatherPressure').innerText = `${current.pressure} hPa`;
  document.getElementById('weatherClouds').innerText = `${current.clouds}%`;
  document.getElementById('weatherUV').innerText = `${current.uv_index || 5.0}`;

  const container = document.getElementById('forecastTimelineContainer');
  container.innerHTML = '';
  
  forecast.forEach(f => {
    const dayName = new Date(f.date).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' });
    const card = document.createElement('div');
    card.className = 'weather-time-card';
    
    let icon = 'fa-sun';
    if (f.condition.toLowerCase().includes('rain')) icon = 'fa-cloud-showers-heavy';
    else if (f.condition.toLowerCase().includes('cloud')) icon = 'fa-cloud';
    else if (f.condition.toLowerCase().includes('wind')) icon = 'fa-wind';

    card.innerHTML = `
      <div style="font-weight:700; font-size:0.8rem; color:var(--text-muted);">${dayName}</div>
      <div style="font-size:1.5rem; margin:0.3rem 0; color:var(--primary);"><i class="fa ${icon}"></i></div>
      <div style="font-size:0.95rem; font-weight:800;">${f.temp_avg}°C</div>
      <div style="font-size:0.75rem; color:var(--text-muted);">${f.temp_min}° / ${f.temp_max}°</div>
      <div style="font-size:0.75rem; color:var(--info); font-weight:700;"><i class="fa fa-umbrella me-1"></i>${f.rainfall}mm</div>
    `;
    container.appendChild(card);
  });
}

// ─────────────────────────── SECTION 3: AI FARM MENTOR ───────────────

function updateMentorSection(rec) {
  document.getElementById('mentorSummaryText').innerText = rec.overall_summary || '--';
  
  const irr = rec.irrigation_advice;
  if (irr) {
    document.getElementById('mentorIrrigation').innerHTML = `
      <strong>Action:</strong> ${irr.action || 'Maintain'}<br/>
      <strong>Interval:</strong> ${irr.frequency || 'Once daily'}<br/>
      <strong>Quantity:</strong> ${irr.amount || 'Standard'}<br/>
      <strong>Best Hour:</strong> ${irr.best_time || '6:00-8:00 AM'}<br/>
      <strong>Rationale:</strong> ${irr.reason || ''}
    `;
  }
  
  const fert = rec.fertilizer_advice;
  if (fert) {
    document.getElementById('mentorFertilizer').innerHTML = `
      <strong>Material:</strong> ${fert.recommended || 'None'}<br/>
      <strong>Timeline:</strong> ${fert.timing || ''}<br/>
      <strong>Dose:</strong> ${fert.quantity || ''}<br/>
      <strong>Rationale:</strong> ${fert.reason || ''}
    `;
  }

  document.getElementById('mentorExplanation').innerText = rec.why_this_recommendation || 'No explainable details computed.';

  const tipsList = document.getElementById('mentorCropCareList');
  tipsList.innerHTML = '';
  if (rec.crop_care_tips && rec.crop_care_tips.length > 0) {
    rec.crop_care_tips.forEach(t => {
      const li = document.createElement('li');
      li.innerText = t;
      tipsList.appendChild(li);
    });
  } else {
    tipsList.innerHTML = '<li>All standard care practices apply.</li>';
  }

  const planContainer = document.getElementById('mentorActionPlanContainer');
  planContainer.innerHTML = '';
  if (rec.daily_action_plan && rec.daily_action_plan.length > 0) {
    rec.daily_action_plan.forEach(item => {
      const el = document.createElement('div');
      el.style = 'background:var(--bg-input); padding:1rem; border-radius:var(--radius-sm); border:1px solid var(--border-color); display:flex; justify-content:space-between; align-items:center;';
      
      const badgeColor = item.priority === 'High' ? 'var(--danger)' : item.priority === 'Medium' ? 'var(--warning)' : 'var(--info)';
      el.innerHTML = `
        <div>
          <span style="font-size:0.75rem; font-weight:800; color:var(--text-muted); text-transform:uppercase;">${item.time}</span>
          <div style="font-weight:700; margin-top:0.25rem;">${item.task}</div>
        </div>
        <span style="font-size:0.72rem; font-weight:800; color:#fff; background:${badgeColor}; padding:0.15rem 0.45rem; border-radius:4px;">${item.priority}</span>
      `;
      planContainer.appendChild(el);
    });
  } else {
    planContainer.innerHTML = '<div style="color:var(--text-muted); font-size:0.9rem;">No daily schedule generated.</div>';
  }
}

// ─────────────────────────── SECTION 4: FARM MEMORY TIMELINE ─────────

async function loadFarmMemoryTimeline() {
  if (!state.activeFarm) return;
  const searchVal = document.getElementById('memorySearchInput').value.trim();
  const cropVal = document.getElementById('memoryCropSelect').value;
  const seasonVal = document.getElementById('memorySeasonSelect').value;

  let url = `/memory/${state.activeFarm.id}?limit=25`;
  if (searchVal) url += `&search=${encodeURIComponent(searchVal)}`;
  if (cropVal) url += `&crop=${encodeURIComponent(cropVal)}`;
  if (seasonVal) url += `&season=${encodeURIComponent(seasonVal)}`;

  const res = await request(url);
  if (res && res.success) {
    state.memories = res.memories;
    renderTimelineContainer();
    updateTimelineMetadata(res);
    populateMemoryFilterOptions();
  }
}

function updateTimelineMetadata(res) {
  document.getElementById('memStatsTotal').innerText = res.total;
  
  if (state.memories.length > 0) {
    const temps = state.memories.map(m => m.temperature).filter(t => t != null);
    const hums = state.memories.map(m => m.humidity).filter(h => h != null);
    
    const avgTemp = temps.length > 0 ? (temps.reduce((a,b)=>a+b, 0) / temps.length).toFixed(1) : '--';
    const avgHum = hums.length > 0 ? (hums.reduce((a,b)=>a+b, 0) / hums.length).toFixed(1) : '--';
    
    document.getElementById('memStatsAvgTemp').innerText = avgTemp !== '--' ? `${avgTemp}°C` : '--';
    document.getElementById('memStatsAvgHum').innerText = avgHum !== '--' ? `${avgHum}%` : '--';
    
    const dates = state.memories.map(m => new Date(m.date));
    const firstDate = new Date(Math.min.apply(null, dates));
    document.getElementById('memStatsFirst').innerText = firstDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  } else {
    document.getElementById('memStatsAvgTemp').innerText = '--';
    document.getElementById('memStatsAvgHum').innerText = '--';
    document.getElementById('memStatsFirst').innerText = '--';
  }
}

function populateMemoryFilterOptions() {
  const cropSelect = document.getElementById('memoryCropSelect');
  if (cropSelect.options.length <= 1 && state.farms.length > 0) {
    const crops = [...new Set(state.farms.map(f => f.crop))];
    crops.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.innerText = c;
      cropSelect.appendChild(opt);
    });
  }
}

function renderTimelineContainer() {
  const container = document.getElementById('timelineListContainer');
  container.innerHTML = '';

  if (state.memories.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:3rem 0; color:var(--text-muted);">
        <i class="fa fa-book-open" style="font-size:2.5rem; margin-bottom:1rem; opacity:0.4;"></i>
        <p style="font-weight:600;">No memories recorded matching filters.</p>
      </div>
    `;
    return;
  }

  state.memories.forEach(mem => {
    const dateFormatted = new Date(mem.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const item = document.createElement('div');
    item.className = 'timeline-item';
    
    const outcomeHtml = mem.outcome 
      ? `<div style="margin-top:0.75rem; font-size:0.88rem; background:rgba(16, 185, 129, 0.05); border:1px solid rgba(16,185,129,0.15); padding:0.75rem; border-radius:6px; color:var(--text-primary);">
           <strong style="color:var(--primary);"><i class="fa fa-circle-check me-1"></i> Outcome Log:</strong> ${mem.outcome}
         </div>`
      : `<div style="margin-top:0.75rem; font-size:0.85rem; color:var(--text-muted); cursor:pointer;" onclick="openTimelineNoteModal(${mem.id})">
           <i class="fa fa-plus-circle me-1"></i> Log your agronomic actions and outcomes...
         </div>`;

    const actionHtml = mem.farmer_action
      ? `<div style="margin-top:0.5rem; font-size:0.88rem; color:var(--text-secondary);">
           <strong>Action taken:</strong> ${mem.farmer_action}
         </div>`
      : '';

    const tagsHtml = mem.tags
      ? `<div style="display:flex; gap:0.4rem; margin-top:0.5rem; flex-wrap:wrap;">
           ${mem.tags.split(',').map(t => `<span style="font-size:0.7rem; font-weight:700; background:var(--bg-input); padding:0.15rem 0.45rem; border-radius:4px; border:1px solid var(--border-color); color:var(--text-secondary);">${t.trim()}</span>`).join('')}
         </div>`
      : '';

    item.innerHTML = `
      <div class="timeline-dot"></div>
      <div style="background:var(--bg-input); border:1px solid var(--border-color); border-radius:var(--radius-sm); padding:1.25rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
          <span style="font-weight:800; font-size:0.85rem; color:var(--primary); text-transform:uppercase;">${dateFormatted}</span>
          <div style="display:flex; align-items:center; gap:0.75rem;">
            <span style="font-size:0.75rem; font-weight:700; color:var(--text-muted);">${mem.weather_condition || ''} | ${mem.temperature || '--'}°C</span>
            <button onclick="openTimelineNoteModal(${mem.id})" class="btn-outline-fm" style="padding:0.25rem 0.5rem; font-size:0.75rem; border-radius:4px;">
              <i class="fa fa-edit"></i>
            </button>
          </div>
        </div>
        
        <p style="font-size:0.92rem; line-height:1.5; color:var(--text-secondary); font-weight:500;">
          ${mem.ai_recommendation.replace(/\n/g, '<br/>')}
        </p>

        ${actionHtml}
        ${outcomeHtml}
        ${tagsHtml}
      </div>
    `;
    container.appendChild(item);
  });
}

function onMemoryFilterChange() {
  loadFarmMemoryTimeline();
}

function openTimelineNoteModal(memoryId) {
  state.activeTimelineEditId = memoryId;
  const mem = state.memories.find(m => m.id === memoryId);
  if (!mem) return;

  document.getElementById('timelineModalSummaryPreview').innerHTML = mem.ai_recommendation.substring(0, 150) + '...';
  document.getElementById('modalFarmerActionInput').value = mem.farmer_action || '';
  document.getElementById('modalFarmerOutcomeInput').value = mem.outcome || '';
  document.getElementById('modalFarmerTagsInput').value = mem.tags || '';

  document.getElementById('timelineNoteModal').style.display = 'flex';
}

function closeTimelineNoteModal() {
  document.getElementById('timelineNoteModal').style.display = 'none';
}

async function saveTimelineLogUpdate() {
  if (!state.activeTimelineEditId) return;
  const action = document.getElementById('modalFarmerActionInput').value.trim();
  const outcome = document.getElementById('modalFarmerOutcomeInput').value.trim();
  const tags = document.getElementById('modalFarmerTagsInput').value.trim();

  const payload = {
    farmer_action: action,
    outcome: outcome,
    tags: tags
  };

  showLoader('Logging outcome variables...');
  const res = await request(`/memory/${state.activeTimelineEditId}`, 'PATCH', payload);
  hideLoader();

  if (res && res.success) {
    showToast('Timeline log successfully updated!', 'success');
    closeTimelineNoteModal();
    loadFarmMemoryTimeline();
  }
}

// ─────────────────────────── SECTION 5: GHOST OF SEASONS PAST ────────

async function loadGhostOfSeasonsPast() {
  if (!state.activeFarm) return;
  const res = await request(`/seasons/${state.activeFarm.id}`);
  if (res && res.success) {
    const tbody = document.getElementById('seasonsPastTableBody');
    tbody.innerHTML = '';
    
    res.historical_seasons.forEach(s => {
      const tr = document.createElement('tr');
      tr.style = 'border-bottom: 1px solid var(--border-color); font-weight: 500;';
      
      tr.innerHTML = `
        <td style="padding: 1.25rem; font-weight:700; color:var(--text-primary);">${s.season}</td>
        <td style="padding: 1.25rem;">${s.crop}</td>
        <td style="padding: 1.25rem;">${s.avg_temp}°C / ${s.avg_humidity}%</td>
        <td style="padding: 1.25rem; font-size:0.85rem; color:var(--text-secondary); max-width:200px;">${s.actions_taken}</td>
        <td style="padding: 1.25rem; font-weight:700; color:var(--primary);">${s.yield_tons} Tons</td>
        <td style="padding: 1.25rem; font-size:0.85rem; color:var(--text-muted); max-width:200px;">${s.lessons_learned}</td>
        <td style="padding: 1.25rem; text-align:right; font-weight:800; color:var(--primary);">${s.similarity_score}% Match</td>
      `;
      tbody.appendChild(tr);
    });
  }
}

// ─────────────────────────── SECTION 6: AI WHAT-IF SIMULATION ────────

function adjustWhatifSliderLabel() {
  const type = document.getElementById('whatifScenarioType').value;
  const val = document.getElementById('whatifSlider').value;
  
  const minLabel = document.getElementById('whatifSliderMin');
  const maxLabel = document.getElementById('whatifSliderMax');
  const sliderLabel = document.getElementById('whatifSliderLabel');

  if (type === 'rainfall_change' || type === 'fertilizer_change') {
    minLabel.innerText = '-50%';
    maxLabel.innerText = '+50%';
    sliderLabel.innerText = `Parameter Modifier: ${val}%`;
  } else if (type === 'temp_change') {
    minLabel.innerText = '-5°C';
    maxLabel.innerText = '+5°C';
    const scaledVal = (val / 10).toFixed(1);
    sliderLabel.innerText = `Parameter Modifier: ${scaledVal > 0 ? '+' : ''}${scaledVal}°C`;
  } else if (type === 'irrigation_delay') {
    minLabel.innerText = '0 Days';
    maxLabel.innerText = '15 Days';
    const scaledDays = Math.max(0, Math.round((parseFloat(val) + 50) * 0.15));
    sliderLabel.innerText = `Parameter Modifier: Delay by ${scaledDays} Days`;
  }
}

async function runWhatIfSimulation(e) {
  e.preventDefault();
  if (!state.activeFarm) return;

  const type = document.getElementById('whatifScenarioType').value;
  const sliderVal = parseFloat(document.getElementById('whatifSlider').value);
  const notes = document.getElementById('whatifNotes').value.trim();

  let finalParamValue = sliderVal;
  if (type === 'temp_change') {
    finalParamValue = parseFloat((sliderVal / 10).toFixed(1));
  } else if (type === 'irrigation_delay') {
    finalParamValue = Math.max(0, Math.round((sliderVal + 50) * 0.15));
  }

  const payload = {
    scenario_type: type,
    parameter_value: finalParamValue,
    notes: notes
  };

  const btn = document.getElementById('whatifSimBtn');
  const text = document.getElementById('whatifSimBtnText');
  const loader = document.getElementById('whatifSimBtnLoader');

  btn.disabled = true;
  text.style.display = 'none';
  loader.style.display = 'inline-flex';

  const res = await request(`/whatif/${state.activeFarm.id}`, 'POST', payload);
  
  btn.disabled = false;
  text.style.display = 'inline-block';
  loader.style.display = 'none';

  if (res && res.success) {
    showToast('AI Simulation simulation complete!', 'success');
    renderSimulationOutputs(res.simulation);
  }
}

function renderSimulationOutputs(sim) {
  document.getElementById('whatifEmptyState').style.display = 'none';
  const box = document.getElementById('whatifResultBox');
  box.style.display = 'flex';
  box.classList.add('animate-fade-in');

  const yieldVal = document.getElementById('whatifYieldValue');
  const yieldBadge = document.getElementById('whatifYieldBadge');
  yieldVal.innerText = sim.yield_impact.predicted_yield;
  
  const yChange = sim.yield_impact.change_percent;
  yieldBadge.innerText = `${yChange >= 0 ? '+' : ''}${yChange}%`;
  yieldBadge.className = `alert-badge ${yChange >= 0 ? 'critical' : 'high'}`;
  yieldBadge.style.background = yChange >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
  yieldBadge.style.color = yChange >= 0 ? 'var(--primary)' : 'var(--danger)';

  const profitVal = document.getElementById('whatifProfitValue');
  const profitBadge = document.getElementById('whatifProfitBadge');
  profitVal.innerText = sim.profit_impact.predicted_profit;
  
  const pChange = sim.profit_impact.change_percent;
  profitBadge.innerText = `${pChange >= 0 ? '+' : ''}${pChange}%`;
  profitBadge.className = `alert-badge ${pChange >= 0 ? 'critical' : 'high'}`;
  profitBadge.style.background = pChange >= 0 ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)';
  profitBadge.style.color = pChange >= 0 ? 'var(--primary)' : 'var(--danger)';

  const riskBadge = document.getElementById('whatifRiskBadge');
  riskBadge.innerText = `${sim.risk_level} RISK LEVEL`;
  
  const rLvl = sim.risk_level.toLowerCase();
  const riskColorClass = rLvl.includes('crit') ? 'critical' : rLvl.includes('high') ? 'high' : rLvl.includes('med') ? 'medium' : 'low';
  riskBadge.className = `alert-badge ${riskColorClass}`;

  const mitigationList = document.getElementById('whatifMitigationList');
  mitigationList.innerHTML = '';
  sim.mitigation_strategies.forEach(s => {
    const li = document.createElement('li');
    li.innerHTML = `<strong>${s.action}</strong> (${s.timeline}) - Priority: ${s.priority}`;
    mitigationList.appendChild(li);
  });
}

// ─────────────────────────── SECTION 7: SMART ANALYTICS ───────────────

async function initializeAnalyticsCharts() {
  if (!state.activeFarm) return;
  const res = await request(`/analytics/${state.activeFarm.id}`);
  if (!res || !res.success) return;

  const trends = res.trends;
  const water = res.water_usage;

  const fontColor = state.theme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = state.theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: gridColor }, ticks: { color: fontColor } },
      y: { grid: { color: gridColor }, ticks: { color: fontColor } }
    }
  };

  if (state.charts.growth) state.charts.growth.destroy();
  const ctxG = document.getElementById('analyticsGrowthChart').getContext('2d');
  state.charts.growth = new Chart(ctxG, {
    type: 'line',
    data: {
      labels: trends.dates,
      datasets: [{
        label: 'Growth Score',
        data: trends.crop_growth,
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        fill: true,
        tension: 0.3,
        borderWidth: 3
      }]
    },
    options: chartOptions
  });

  if (state.charts.weather) state.charts.weather.destroy();
  const ctxW = document.getElementById('analyticsWeatherChart').getContext('2d');
  state.charts.weather = new Chart(ctxW, {
    type: 'bar',
    data: {
      labels: trends.dates,
      datasets: [
        {
          label: 'Avg Temperature (°C)',
          data: trends.temperature,
          backgroundColor: 'rgba(245, 158, 11, 0.75)',
          type: 'line',
          borderColor: '#f59e0b',
          tension: 0.2
        },
        {
          label: 'Rainfall (mm)',
          data: trends.rainfall,
          backgroundColor: 'rgba(14, 165, 233, 0.55)',
          type: 'bar'
        }
      ]
    },
    options: {
      ...chartOptions,
      plugins: { legend: { display: true, labels: { color: fontColor } } }
    }
  });

  if (state.charts.water) state.charts.water.destroy();
  const ctxWater = document.getElementById('analyticsWaterChart').getContext('2d');
  state.charts.water = new Chart(ctxWater, {
    type: 'bar',
    data: {
      labels: water.dates,
      datasets: [
        {
          label: 'Irrigation Volume (L)',
          data: water.irrigation_liters,
          backgroundColor: '#8b5cf6'
        },
        {
          label: 'Rain Water Volume (L)',
          data: water.rainfall_liters,
          backgroundColor: '#0ea5e9'
        }
      ]
    },
    options: {
      ...chartOptions,
      plugins: { legend: { display: true, labels: { color: fontColor } } },
      scales: {
        x: { stacked: true, grid: { color: gridColor }, ticks: { color: fontColor } },
        y: { stacked: true, grid: { color: gridColor }, ticks: { color: fontColor } }
      }
    }
  });
}

// ─────────────────────────── SECTION 8: SMART ALERTS ─────────────────

async function fetchSmartAlerts() {
  if (!state.activeFarm) return;
  const res = await request(`/alerts/${state.activeFarm.id}`);
  if (res && res.success) {
    state.alerts = res.alerts;
    
    const alertCount = state.alerts.filter(a => a.is_read == 0).length;
    const badge = document.getElementById('sidebarAlertCount');
    if (alertCount > 0) {
      badge.innerText = alertCount;
      badge.style.display = 'inline-block';
      badge.style.animation = 'pulseGlow 2s infinite';
    } else {
      badge.style.display = 'none';
    }

    renderAlertsConsole();
  }
}

function renderAlertsConsole() {
  const container = document.getElementById('alertsConsoleListContainer');
  if (!container) return;
  container.innerHTML = '';

  if (state.alerts.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; padding:3rem 0; color:var(--text-muted);">
        <i class="fa fa-bell-slash" style="font-size: 2.5rem; margin-bottom:1rem; opacity:0.4;"></i>
        <p style="font-weight:600;">All parameters normal. No active smart alerts.</p>
      </div>
    `;
    return;
  }

  state.alerts.forEach(a => {
    const card = document.createElement('div');
    card.className = `alert-card ${a.severity}`;
    
    const actionBtn = a.is_read == 0
      ? `<button onclick="markAlertAsRead(${a.id})" class="btn-outline-fm" style="padding:0.4rem 0.8rem; font-size:0.78rem; font-weight:700; margin-left:auto; border-color:var(--border-color);">Mark Acknowledge</button>`
      : `<span style="font-size:0.8rem; color:var(--text-muted); margin-left:auto; font-weight:600;"><i class="fa fa-check me-1"></i> Acknowledged</span>`;

    card.innerHTML = `
      <div style="font-size:1.5rem; color:var(--${a.severity});"><i class="fa fa-triangle-exclamation"></i></div>
      <div style="flex:1;">
        <div style="display:flex; align-items:center; gap:0.5rem; margin-bottom:0.25rem;">
          <h4 style="font-size:0.95rem; font-weight:800;">${a.title}</h4>
          <span class="alert-badge ${a.severity}">${a.severity}</span>
        </div>
        <p style="font-size:0.88rem; color:var(--text-secondary); line-height:1.45; margin-bottom:0.5rem;">${a.message}</p>
        <div style="font-size:0.8rem; background:var(--bg-input); padding:0.5rem 0.75rem; border-radius:4px; border:1px solid var(--border-color);">
          <strong>Suggested Action:</strong> ${a.action}
        </div>
      </div>
      ${actionBtn}
    `;
    container.appendChild(card);
  });
}

async function markAlertAsRead(alertId) {
  showLoader('Acknowledging warning vector...');
  const res = await request(`/alerts/${alertId}`, 'PATCH', { is_read: true });
  hideLoader();

  if (res && res.success) {
    showToast('Alert warning acknowledged.', 'success');
    fetchSmartAlerts();
  }
}

// ─────────────────────────── SECTION 9: PROFIT & COST ANALYSIS ───────

async function calculateROI() {
  if (!state.activeFarm) return;
  const res = await request(`/analytics/${state.activeFarm.id}`);
  if (!res || !res.success) return;

  const fertCostAcre = parseFloat(document.getElementById('roiFertilizerCost').value) || 0;
  const irrCostAcre = parseFloat(document.getElementById('roiIrrigationCost').value) || 0;
  const otherCostAcre = parseFloat(document.getElementById('roiOtherCost').value) || 0;
  const salePriceTon = parseFloat(document.getElementById('roiMarketPrice').value) || 0;

  const size = state.activeFarm.farm_size || 1.0;
  const yieldEst = res.roi.estimated_yield_tons;

  const totalCost = (fertCostAcre + irrCostAcre + otherCostAcre) * size;
  const expectedRev = yieldEst * salePriceTon;
  const netProfit = Math.max(0, expectedRev - totalCost);
  const roiPercent = totalCost > 0 ? ((netProfit / totalCost) * 100).toFixed(1) : '0';

  document.getElementById('roiTotalCostLabel').innerText = `INR ${totalCost.toLocaleString()}`;
  
  const profitLabel = document.getElementById('roiProjectedProfitLabel');
  profitLabel.innerText = `INR ${netProfit.toLocaleString()}`;
  profitLabel.style.color = 'var(--primary)';

  document.getElementById('roiPercentLabel').innerText = `${roiPercent}%`;
  document.getElementById('roiProgressBar').style.width = `${Math.min(100, Math.max(0, parseFloat(roiPercent)))}%`;
}

// ─────────────────────────── SECTION 10: FARM OVERVIEW ───────────────

async function loadFarmOverviewTab() {
  if (!state.activeFarm) return;
  
  const box = document.getElementById('farmOverviewDetailsBox');
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.5rem;">
      <h3 style="font-size:1.35rem; font-weight:800;"><i class="fa fa-circle-info text-muted"></i> Active Property Details</h3>
      <button onclick="deleteActiveFarmHolding()" class="btn-outline-fm" style="color:var(--danger); border-color:rgba(239, 68, 68, 0.2); font-size:0.8rem; padding:0.4rem 0.8rem;">
        <i class="fa fa-trash-alt me-1"></i> Delete Property Record
      </button>
    </div>
    
    <div style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; background:var(--bg-input); padding:1.5rem; border-radius:var(--radius-md); border:1px solid var(--border-color); margin-bottom:1.5rem;">
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">PROPERTY REGISTRY NAME</div>
        <div style="font-size:1.1rem; font-weight:800;">${state.activeFarm.farm_name}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">GEOGRAPHICAL STATION</div>
        <div style="font-size:1.1rem; font-weight:800;">${state.activeFarm.location}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">ACTIVE CROP CULTURE</div>
        <div style="font-size:1.1rem; font-weight:800; color:var(--primary);">${state.activeFarm.crop}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">TOTAL ACREAGE RECORDED</div>
        <div style="font-size:1.1rem; font-weight:800;">${state.activeFarm.farm_size || 1.0} Acres</div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">CURRENT SEASON</div>
        <div style="font-size:1.1rem; font-weight:800;">${state.activeFarm.season || 'Kharif'}</div>
      </div>
      <div>
        <div style="font-size:0.75rem; font-weight:700; color:var(--text-muted); margin-bottom:0.25rem;">METRIC WEATHER ZONE</div>
        <div style="font-size:1.1rem; font-weight:800;">${state.activeFarm.weather_zone || 'Tropical'}</div>
      </div>
    </div>
  `;

  const holdingsContainer = document.getElementById('farmPropertiesListContainer');
  holdingsContainer.innerHTML = '';
  
  state.farms.forEach(f => {
    const card = document.createElement('div');
    card.style = `background:var(--bg-input); border: 1px solid var(--border-color); border-radius:var(--radius-sm); padding:1rem; cursor:pointer; display:flex; justify-content:space-between; align-items:center; ${f.id === state.activeFarm.id ? 'border-color:var(--primary); background:var(--primary-bg);' : ''}`;
    card.onclick = () => {
      state.activeFarm = f;
      document.getElementById('farmSelect').value = f.id;
      localStorage.setItem('fm_active_farm_id', f.id);
      onActiveFarmSync();
    };

    card.innerHTML = `
      <div>
        <div style="font-weight:700; font-size:0.9rem;">${f.farm_name}</div>
        <div style="font-size:0.78rem; color:var(--text-muted);">${f.location} • ${f.crop}</div>
      </div>
      <span style="font-size:0.8rem; font-weight:800;">${f.farm_size || 1.0} ac</span>
    `;
    holdingsContainer.appendChild(card);
  });
}

async function deleteActiveFarmHolding() {
  if (!state.activeFarm) return;
  const conf = confirm(`Are you sure you want to permanently delete farm property registry for "${state.activeFarm.farm_name}"? All associated alerts, historical chat transcripts and memories will be cascadingly purged.`);
  if (!conf) return;

  showLoader('De-provisioning property holding...');
  const res = await request(`/farms/${state.activeFarm.id}`, 'DELETE');
  hideLoader();

  if (res && res.success) {
    showToast('Farm record permanently deleted from registry.', 'success');
    localStorage.removeItem('fm_active_farm_id');
    loadUserFarms();
  }
}

// ─────────────────────────── SECTION 11: AI CHAT ASSISTANT ───────────

async function loadChatHistoryWindow() {
  if (!state.activeFarm) return;
  const res = await request(`/chat/${state.activeFarm.id}/history`);
  if (res && res.success) {
    const container = document.getElementById('chatMessagesContainer');
    container.innerHTML = `
      <div class="chat-message assistant">
        Hello, Farmer! I am FarmMind Assistant. Ask me anything about your current weather conditions, daily crop recommendations, or previous season outcomes.
      </div>
    `;

    res.history.forEach(chat => {
      const el = document.createElement('div');
      el.className = `chat-message ${chat.role === 'user' ? 'user' : 'assistant'} animate-fade-in`;
      el.innerText = chat.message;
      container.appendChild(el);
    });

    scrollToChatBottom();
  }
}

async function sendChatMessage(e) {
  e.preventDefault();
  if (!state.activeFarm) return;

  const input = document.getElementById('chatInputField');
  const msg = input.value.trim();
  if (!msg) return;

  input.value = '';
  
  const container = document.getElementById('chatMessagesContainer');
  const userEl = document.createElement('div');
  userEl.className = 'chat-message user animate-fade-in';
  userEl.innerText = msg;
  container.appendChild(userEl);
  scrollToChatBottom();

  const loaderEl = document.createElement('div');
  loaderEl.className = 'chat-message assistant animate-fade-in';
  loaderEl.innerHTML = `<i class="fa fa-spinner fa-spin"></i> Reasoning...`;
  container.appendChild(loaderEl);
  scrollToChatBottom();

  const res = await request(`/chat/${state.activeFarm.id}`, 'POST', { message: msg });
  loaderEl.remove();

  if (res && res.success) {
    const aiEl = document.createElement('div');
    aiEl.className = 'chat-message assistant animate-fade-in';
    aiEl.innerText = res.response;
    container.appendChild(aiEl);
    scrollToChatBottom();
  }
}

async function clearActiveChatHistory() {
  if (!state.activeFarm) return;
  const conf = confirm('Wipe all conversation history for the current property registry?');
  if (!conf) return;

  showLoader('Wiping message nodes...');
  const res = await request(`/chat/${state.activeFarm.id}`, 'DELETE');
  hideLoader();

  if (res && res.success) {
    showToast('Chat transcripts completely wiped.', 'success');
    loadChatHistoryWindow();
  }
}

function scrollToChatBottom() {
  const container = document.getElementById('chatMessagesContainer');
  container.scrollTop = container.scrollHeight;
}

// ─────────────────────────── SECTION 12: SETTINGS ────────────────────

async function loadSettingsTab() {
  if (!state.activeFarm) return;
  const res = await request(`/farms/${state.activeFarm.id}/settings`);
  if (res && res.success) {
    const set = res.settings;
    document.getElementById('setIrrigationType').value = set.irrigation_type || 'drip';
    document.getElementById('setSoilType').value = set.soil_type || 'loamy';
    document.getElementById('setTargetYield').value = set.target_yield_tons || 2.5;
    document.getElementById('setWaterBudget').value = set.water_budget || 100000;
    document.getElementById('setNotifyAlerts').checked = set.notify_alerts == 1;
    document.getElementById('setNotifyRecs').checked = set.notify_recommendations == 1;
  }
}

async function saveFarmSettings(e) {
  e.preventDefault();
  if (!state.activeFarm) return;

  const irrigation_type = document.getElementById('setIrrigationType').value;
  const soil_type = document.getElementById('setSoilType').value;
  const target_yield_tons = parseFloat(document.getElementById('setTargetYield').value) || 2.5;
  const water_budget = parseFloat(document.getElementById('setWaterBudget').value) || 100000;
  const notify_alerts = document.getElementById('setNotifyAlerts').checked;
  const notify_recommendations = document.getElementById('setNotifyRecs').checked;

  const payload = {
    irrigation_type,
    soil_type,
    target_yield_tons,
    water_budget,
    notify_alerts,
    notify_recommendations
  };

  showLoader('Committing settings changes...');
  const res = await request(`/farms/${state.activeFarm.id}/settings`, 'PATCH', payload);
  hideLoader();

  if (res && res.success) {
    showToast('Platform settings successfully saved!', 'success');
    loadSettingsTab();
  }
}


// ─────────────────────────── SECTION: SMART FARM MAP LOGIC ───────────────────

let mapInstance = null;
let mapFarmMarkers = [];
let mapPhotoMarkers = [];
let mapMemoryMarkers = [];
let mapSelectedFarm = null;
let manualSelectMode = false;
let manualSelectMarker = null;
let activeWeatherLayerName = 'none';
let weatherTileLayers = {};
let mapCharts = {
  weather: null,
  health: null
};

async function initSmartFarmMap() {
  // Ensure DOM container is ready and not already initialized
  const container = document.getElementById('mapContainer');
  if (!container) return;

  // Let container render first
  setTimeout(async () => {
    if (!mapInstance) {
      // Center at default coords (e.g. India center) or active farm coordinates
      let centerCoords = [20.5937, 78.9629];
      let zoomLevel = 5;

      if (state.activeFarm && state.activeFarm.latitude && state.activeFarm.longitude) {
        centerCoords = [state.activeFarm.latitude, state.activeFarm.longitude];
        zoomLevel = 10;
      }

      mapInstance = L.map('mapContainer', {
        zoomControl: true
      }).setView(centerCoords, zoomLevel);

      // Dark-themed OpenStreetMap tiles
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
      }).addTo(mapInstance);

      // Setup map click handlers for manual location selection
      mapInstance.on('click', onMapClick);
    } else {
      // Invalidate size to ensure it renders correctly after display block
      mapInstance.invalidateSize();
    }

    // Load weather API key and construct tile overlays if not already loaded
    await setupWeatherTileOverlays();

    // Load farms, draw markers
    await reloadMapFarmsAndMarkers();
  }, 100);
}

async function setupWeatherTileOverlays() {
  if (Object.keys(weatherTileLayers).length > 0) return;

  try {
    const res = await request('/config/weather-key');
    if (res && res.success && res.key) {
      const key = res.key;
      weatherTileLayers = {
        temp: L.tileLayer(`https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid=${key}`),
        rain: L.tileLayer(`https://tile.openweathermap.org/map/precipitation_new/{z}/{x}/{y}.png?appid=${key}`),
        wind: L.tileLayer(`https://tile.openweathermap.org/map/wind_new/{z}/{x}/{y}.png?appid=${key}`),
        clouds: L.tileLayer(`https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=${key}`)
      };
    }
  } catch (err) {
    console.error("Failed to load weather layers", err);
  }
}

function switchWeatherOverlay(layerName) {
  // Remove current overlay
  if (activeWeatherLayerName !== 'none' && weatherTileLayers[activeWeatherLayerName]) {
    mapInstance.removeLayer(weatherTileLayers[activeWeatherLayerName]);
  }

  activeWeatherLayerName = layerName;

  // Add new overlay
  if (layerName !== 'none' && weatherTileLayers[layerName]) {
    weatherTileLayers[layerName].addTo(mapInstance);
    showToast(`Weather layer activated: ${layerName} overlay`, 'info');
  }
}

async function reloadMapFarmsAndMarkers() {
  // Clear existing markers
  mapFarmMarkers.forEach(m => mapInstance.removeLayer(m));
  mapFarmMarkers = [];
  
  clearMemoryMarkers();
  clearPhotoMarkers();

  // Load latest farms list
  const res = await request('/farms');
  if (res && res.success) {
    state.farms = res.farms;
  }

  // Draw markers for all farms
  for (const farm of state.farms) {
    if (farm.latitude && farm.longitude) {
      // Determine severity level based on alerts
      let severity = 'low';
      try {
        const alertRes = await request(`/alerts/${farm.id}`);
        if (alertRes && alertRes.success && alertRes.alerts.length > 0) {
          const activeAlerts = alertRes.alerts.filter(a => a.is_read == 0);
          if (activeAlerts.some(a => a.severity === 'critical')) severity = 'critical';
          else if (activeAlerts.some(a => a.severity === 'high')) severity = 'high';
          else if (activeAlerts.some(a => a.severity === 'medium')) severity = 'medium';
        }
      } catch (e) {
        console.error("Error reading alert severity for marker color", e);
      }

      // Create custom pulsing divIcon
      const markerHtml = `
        <div class="marker-pin-wrapper severity-${severity}">
          <div class="marker-pulse-ring"></div>
          <div class="marker-pin-core"></div>
        </div>
      `;
      const customIcon = L.divIcon({
        html: markerHtml,
        className: 'leaflet-custom-marker',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      const marker = L.marker([farm.latitude, farm.longitude], { icon: customIcon })
        .addTo(mapInstance)
        .bindTooltip(`<strong>${farm.farm_name}</strong><br/>Crop: ${farm.crop}`, { direction: 'top', offset: [0, -10] });

      marker.on('click', () => selectFarmOnMap(farm));
      mapFarmMarkers.push(marker);
    }
  }

  // Re-enable memory and photo overlays if checked
  if (document.getElementById('chkMemoryLayer').checked) {
    await showMemoryMarkersOnMap();
  }
}

async function selectFarmOnMap(farm) {
  mapSelectedFarm = farm;
  
  // Center map on selected farm
  mapInstance.panTo([farm.latitude, farm.longitude]);
  
  // Populate active farm information
  document.getElementById('mdFarmName').innerText = farm.farm_name;
  const cropEl = document.getElementById('mdFarmCrop');
  if (cropEl) cropEl.innerText = `${farm.crop} • ${farm.farm_size || 1.0} Acres • ${farm.season || 'Kharif'}`;
  
  // Show details panel
  const panel = document.getElementById('mapDetailsPanel');
  panel.style.display = 'flex';
  panel.classList.add('animate-fade-in');

  // Load coordinates into the photo upload form coordinates input as default
  document.getElementById('mapPhotoLat').value = farm.latitude.toFixed(6);
  document.getElementById('mapPhotoLon').value = farm.longitude.toFixed(6);

  // Switch to the default advisor tab
  switchDrawerTab('advisor');

  // Load all selected farm data
  await loadSelectedFarmData(farm.id);
}

function closeMapDetailsDrawer() {
  document.getElementById('mapDetailsPanel').style.display = 'none';
  mapSelectedFarm = null;
  clearMemoryMarkers();
  clearPhotoMarkers();
}

async function loadSelectedFarmData(farmId) {
  showLoader("Synchronizing map analytical nodes...");

  const farm = mapSelectedFarm;
  if (!farm) return;

  // Fetch settings for Soil Type
  let soilType = 'Loamy'; // fallback default
  try {
    const settingsRes = await request(`/farms/${farmId}/settings`);
    if (settingsRes && settingsRes.success && settingsRes.settings) {
      soilType = settingsRes.settings.soil_type || 'Loamy';
    }
  } catch (e) {
    console.error("Error reading farm settings", e);
  }

  // Populate farm information header fields
  document.getElementById('mdFarmerName').innerText = state.user ? state.user.name : 'N/A';
  document.getElementById('mdFarmCropVal').innerText = farm.crop || 'Corn';
  document.getElementById('mdFarmSizeVal').innerText = `${farm.farm_size || 1.0} Acres`;
  document.getElementById('mdSeasonVal').innerText = farm.season || 'Kharif';
  document.getElementById('mdSoilType').innerText = soilType.charAt(0).toUpperCase() + soilType.slice(1);
  
  const updatedDate = farm.created_at ? new Date(farm.created_at).toLocaleDateString() : new Date().toLocaleDateString();
  document.getElementById('mdLastUpdatedText').innerText = updatedDate;
  
  document.getElementById('mdLatVal').innerText = farm.latitude.toFixed(5);
  document.getElementById('mdLonVal').innerText = farm.longitude.toFixed(5);
  document.getElementById('mdAddress').innerText = farm.location || 'N/A';

  // 1. Fetch current weather & alerts
  let weatherData = null;
  let alertsList = [];
  try {
    const wRes = await request(`/weather/${farmId}`);
    if (wRes && wRes.success) {
      weatherData = wRes.weather;
    }
    const aRes = await request(`/alerts/${farmId}`);
    if (aRes && aRes.success) {
      alertsList = aRes.alerts;
    }
  } catch (e) {
    console.error(e);
  }

  // Populate Weather
  let tempVal = 25.0;
  let humidityVal = 60;
  let rainfallVal = 0.0;
  let windVal = 10.0;
  let weatherCondition = 'Clear';
  let weatherIconCode = '';

  if (weatherData && weatherData.current) {
    const cur = weatherData.current;
    tempVal = cur.temperature;
    humidityVal = cur.humidity;
    rainfallVal = cur.rainfall || 0.0;
    windVal = cur.wind_speed;
    weatherCondition = cur.weather_condition;
    weatherIconCode = cur.icon || '';
    
    document.getElementById('mdTemp').innerText = `${tempVal}°C`;
    document.getElementById('mdHumidity').innerText = `${humidityVal}%`;
    document.getElementById('mdRain').innerText = `${rainfallVal} mm`;
    document.getElementById('mdWind').innerText = `${windVal} km/h`;
    document.getElementById('mdLastUpdated').innerText = new Date().toLocaleTimeString();
    
    // Set condition text
    document.getElementById('mdWeatherConditionText').innerText = cur.description || weatherCondition;
    
    // Set Weather Icon
    const iconImg = document.getElementById('mdWeatherIcon');
    if (weatherIconCode) {
      iconImg.src = `https://openweathermap.org/img/wn/${weatherIconCode}@2x.png`;
      iconImg.style.display = 'inline-block';
    } else {
      iconImg.style.display = 'none';
    }
  } else {
    document.getElementById('mdTemp').innerText = '--';
    document.getElementById('mdHumidity').innerText = '--';
    document.getElementById('mdRain').innerText = '--';
    document.getElementById('mdWind').innerText = '--';
    document.getElementById('mdWeatherConditionText').innerText = '--';
    document.getElementById('mdWeatherIcon').style.display = 'none';
  }

  // Populate Alerts List
  const alertsContainer = document.getElementById('mdAlertsList');
  alertsContainer.innerHTML = '';
  if (alertsList.length === 0) {
    alertsContainer.innerHTML = `
      <div style="text-align:center; padding:2rem 0; color:var(--text-muted); font-size:0.88rem;">
        <i class="fa fa-circle-check" style="font-size:1.8rem; margin-bottom:0.5rem; color:var(--primary);"></i>
        <p>All parameters normal. No active alerts.</p>
      </div>
    `;
  } else {
    alertsList.forEach(alert => {
      const box = document.createElement('div');
      box.className = `alert-card ${alert.severity}`;
      box.style = 'margin-bottom:0.5rem; display:flex; gap:0.75rem; padding:0.85rem; border-radius:6px; border:1px solid var(--border-color); background:var(--bg-input);';
      box.innerHTML = `
        <div style="font-size:1.2rem; color:var(--${alert.severity});"><i class="fa fa-triangle-exclamation"></i></div>
        <div style="flex:1;">
          <h5 style="font-size:0.85rem; font-weight:800; margin-bottom:0.15rem;">${alert.title}</h5>
          <p style="font-size:0.78rem; color:var(--text-secondary); line-height:1.4;">${alert.message}</p>
          <div style="font-size:0.72rem; color:var(--text-muted); margin-top:0.35rem; font-weight:700;">Action: ${alert.action}</div>
        </div>
      `;
      alertsContainer.appendChild(box);
    });
  }

  // Highlight marker color code warnings on map
  updateMarkerHighlightForAlerts(farmId, alertsList);

  // 2. Fetch latest AI recommendations
  let rec = null;
  try {
    const recRes = await request(`/recommend/${farmId}/latest`);
    if (recRes && recRes.success) {
      rec = recRes.recommendation;
    }
  } catch (e) {
    console.error(e);
  }

  // Mappings for AI Risk Analysis
  let riskScore = 15;
  let healthScore = 80;
  let confidenceScore = 85;
  let summary = 'No daily recommendation cached. Navigate to AI dashboard and Refresh.';
  let reasoning = '--';
  let irrigationFrequency = 'As needed';
  let irrigationBestTime = '--';
  let recommendedFertilizer = '--';
  let expectedYield = '--';
  let expectedProfit = '--';

  if (rec) {
    riskScore = rec.risk_score || 25;
    healthScore = rec.health_score || 80;
    confidenceScore = rec.confidence_score || 85;
    summary = rec.overall_summary || 'N/A';
    reasoning = rec.why_this_recommendation || 'Climate parameters balanced.';
    
    if (rec.irrigation_advice) {
      irrigationFrequency = rec.irrigation_advice.frequency || 'Every 2-3 days';
      irrigationBestTime = rec.irrigation_advice.best_time || 'Early Morning';
    }
    if (rec.fertilizer_advice) {
      recommendedFertilizer = rec.fertilizer_advice.recommended || 'NPK Nitrogen Fertilizer';
    }
    
    expectedYield = rec.estimated_yield || '--';
    expectedProfit = rec.profit_estimate || '--';
  }

  // Dynamic Risk Level logic
  const riskText = riskScore > 60 ? '🔴 Critical' : riskScore > 35 ? '🟡 High' : '🟢 Low';
  const riskBadge = document.getElementById('mdRiskLevelBadge');
  riskBadge.innerText = riskText;
  riskBadge.className = `badge-pill-fm ${riskScore > 60 ? 'critical' : riskScore > 35 ? 'high' : 'low'}`;
  
  // Set progress bars
  document.getElementById('mdHealthScoreVal').innerText = `${healthScore}/100`;
  document.getElementById('mdHealthProgressBar').style.width = `${healthScore}%`;
  
  document.getElementById('mdConfidenceScoreVal').innerText = `${confidenceScore}%`;
  document.getElementById('mdConfidenceProgressBar').style.width = `${confidenceScore}%`;

  // Calculated vector risks based on weather
  let diseaseRisk = 'Low';
  if (humidityVal > 85) diseaseRisk = 'High';
  else if (humidityVal > 65) diseaseRisk = 'Medium';
  
  let floodRisk = 'Low';
  if (rainfallVal > 20 || alertsList.some(a => a.alert_type === 'heavy_rain')) floodRisk = 'High';
  else if (rainfallVal > 5) floodRisk = 'Medium';

  let heatwaveRisk = 'Low';
  if (tempVal > 38 || alertsList.some(a => a.alert_type === 'frost' || a.alert_type === 'heat_wave')) heatwaveRisk = 'Critical';
  else if (tempVal > 32) heatwaveRisk = 'High';
  else if (tempVal > 28) heatwaveRisk = 'Medium';

  document.getElementById('mdDiseaseRisk').innerText = diseaseRisk;
  document.getElementById('mdFloodRisk').innerText = floodRisk;
  document.getElementById('mdHeatwaveRisk').innerText = heatwaveRisk;

  // Set recommendation info
  document.getElementById('mdRecommendationSummary').innerText = summary;
  document.getElementById('mdRecommendationReason').innerText = reasoning;
  document.getElementById('mdRecommendationOutcome').innerText = `Expected outcome: ${expectedYield} crop yield and ${expectedProfit} estimated net earnings under guided care.`;
  document.getElementById('mdRecConfidence').innerText = `${confidenceScore}%`;
  document.getElementById('mdRecRiskLevel').innerText = riskText;

  // Set insights
  document.getElementById('mdInsightYield').innerText = expectedYield !== '--' ? expectedYield : `${(2.2 * (farm.farm_size || 1.0)).toFixed(1)} Tons`;
  document.getElementById('mdInsightProfit').innerText = expectedProfit !== '--' ? expectedProfit : `INR ${(50000 * (farm.farm_size || 1.0)).toLocaleString()}`;
  document.getElementById('mdInsightIrrigation').innerText = `${irrigationFrequency} (${irrigationBestTime})`;
  document.getElementById('mdInsightFertilizer').innerText = recommendedFertilizer;

  // 3. Load Camera Photos (Photo Analysis Markers)
  await reloadMapPhotosList(farmId);

  // 4. Load Ghost of Seasons Past
  await reloadMapSeasonsComparison(farmId);

  // 5. Load Recent Memories list
  await reloadMapMemoriesList(farmId);

  // 6. Load Analytics Trends Charts
  await reloadMapAnalyticsCharts(farmId);

  hideLoader();
}

function updateMarkerHighlightForAlerts(farmId, alertsList) {
  // Find which severity is highest
  let severity = 'low';
  const active = alertsList.filter(a => a.is_read == 0);
  if (active.some(a => a.severity === 'critical')) severity = 'critical';
  else if (active.some(a => a.severity === 'high')) severity = 'high';
  else if (active.some(a => a.severity === 'medium')) severity = 'medium';

  // We find index of the selected farm in state.farms
  const idx = state.farms.findIndex(f => f.id === farmId);
  if (idx !== -1 && mapFarmMarkers[idx]) {
    const marker = mapFarmMarkers[idx];
    const markerHtml = `
      <div class="marker-pin-wrapper severity-${severity}">
        <div class="marker-pulse-ring"></div>
        <div class="marker-pin-core"></div>
      </div>
    `;
    const customIcon = L.divIcon({
      html: markerHtml,
      className: 'leaflet-custom-marker',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
    marker.setIcon(customIcon);
  }
}

function switchDrawerTab(tabId) {
  // Deactivate all tabs
  const tabs = ['advisor', 'alerts', 'photos', 'seasons', 'memories', 'analytics'];
  tabs.forEach(t => {
    const dtab = document.getElementById(`dtab-${t}`);
    const dsec = document.getElementById(`dsec-${t}`);
    if (dtab) dtab.classList.remove('active');
    if (dsec) dsec.classList.remove('active');
  });

  // Activate selected
  const targetTab = document.getElementById(`dtab-${tabId}`);
  const targetSec = document.getElementById(`dsec-${tabId}`);
  if (targetTab) targetTab.classList.add('active');
  if (targetSec) targetSec.classList.add('active');

  // Reset scroll position of the drawer to top
  const drawer = document.getElementById('mapDetailsPanel');
  if (drawer) drawer.scrollTop = 0;
}

// Locate My Farm via browser GPS
function locateCurrentFarmGPS() {
  if (!navigator.geolocation) {
    showToast("Geolocation is not supported by your browser.", "error");
    return;
  }

  showLoader("Acquiring GPS constellation nodes...");
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      hideLoader();
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;
      
      mapInstance.setView([lat, lon], 14);
      
      if (state.activeFarm) {
        const conf = confirm(`GPS Lock Acquired at: ${lat.toFixed(6)}, ${lon.toFixed(6)}. Save this as the location coordinate for active property "${state.activeFarm.farm_name}"?`);
        if (conf) {
          showLoader("Synchronizing geodata registry...");
          const res = await request(`/farms/${state.activeFarm.id}/location`, 'PATCH', { latitude: lat, longitude: lon });
          hideLoader();
          if (res && res.success) {
            showToast("Farm coordinates updated successfully!", "success");
            // Reload all
            await reloadMapFarmsAndMarkers();
          }
        }
      } else {
        showToast(`GPS Lock at ${lat.toFixed(6)}, ${lon.toFixed(6)}`, "success");
      }
    },
    (error) => {
      hideLoader();
      showToast(`GPS error: ${error.message}`, "error");
    },
    { enableHighAccuracy: true }
  );
}

// Manual Coordinate Selector Mode
function toggleManualSelectMode() {
  manualSelectMode = !manualSelectMode;
  const btn = document.getElementById('manualLocateBtn');
  if (manualSelectMode) {
    btn.innerHTML = `<i class="fa fa-times me-1"></i> Cancel Select`;
    btn.classList.add('active');
    showToast("Click anywhere on the map to set farm location.", "info");
    mapInstance.getContainer().style.cursor = 'crosshair';
  } else {
    btn.innerHTML = `<i class="fa fa-map-pin me-1"></i> Select Location`;
    btn.classList.remove('active');
    mapInstance.getContainer().style.cursor = '';
    if (manualSelectMarker) {
      mapInstance.removeLayer(manualSelectMarker);
      manualSelectMarker = null;
    }
  }
}

async function onMapClick(e) {
  if (!manualSelectMode) return;

  const lat = e.latlng.lat;
  const lon = e.latlng.lng;

  // Place/update selector marker
  if (manualSelectMarker) {
    manualSelectMarker.setLatLng(e.latlng);
  } else {
    manualSelectMarker = L.marker(e.latlng, { draggable: true }).addTo(mapInstance);
  }

  if (!state.activeFarm) {
    showToast("Please select a farm properties container to register coordinates.", "warning");
    toggleManualSelectMode();
    return;
  }

  const conf = confirm(`Place farm coordinate markers for "${state.activeFarm.farm_name}" at: ${lat.toFixed(6)}, ${lon.toFixed(6)}?`);
  if (conf) {
    showLoader("Binding coordinates to property database...");
    const res = await request(`/farms/${state.activeFarm.id}/location`, 'PATCH', { latitude: lat, longitude: lon });
    hideLoader();
    if (res && res.success) {
      showToast("Farm coordinates registered successfully!", "success");
      toggleManualSelectMode();
      await reloadMapFarmsAndMarkers();
    }
  } else {
    toggleManualSelectMode();
  }
}

function searchFarmOnMap() {
  const query = document.getElementById('mapSearchInput').value.trim().toLowerCase();
  if (!query) return;

  const found = state.farms.find(f => f.farm_name.toLowerCase().includes(query) || f.crop.toLowerCase().includes(query));
  if (found && found.latitude && found.longitude) {
    mapInstance.setView([found.latitude, found.longitude], 12);
    selectFarmOnMap(found);
  }
}

// ─────────────────────────── MEMORY LAYER INTEGRATION ────────────────────────

function toggleMemoryLayerOnMap() {
  const checked = document.getElementById('chkMemoryLayer').checked;
  if (checked) {
    showMemoryMarkersOnMap();
  } else {
    clearMemoryMarkers();
  }
}

function clearMemoryMarkers() {
  mapMemoryMarkers.forEach(m => mapInstance.removeLayer(m));
  mapMemoryMarkers = [];
}

async function showMemoryMarkersOnMap() {
  clearMemoryMarkers();

  // Load memories for the selected farm if open, or load for active farm
  const activeId = mapSelectedFarm ? mapSelectedFarm.id : (state.activeFarm ? state.activeFarm.id : null);
  if (!activeId) return;

  const res = await request(`/memory/${activeId}?limit=30`);
  if (res && res.success && res.memories.length > 0) {
    const farm = mapSelectedFarm || state.activeFarm;
    res.memories.forEach((mem, index) => {
      // Offset slightly to prevent markers overlapping at exact same farm lat/lon
      const latOffset = (Math.sin(index * 2) * 0.0006);
      const lonOffset = (Math.cos(index * 2) * 0.0006);
      const markerLat = farm.latitude + latOffset;
      const markerLon = farm.longitude + lonOffset;

      const memIcon = L.divIcon({
        html: `<div class="memory-map-marker"><i class="fa fa-book-open"></i></div>`,
        className: 'leaflet-custom-marker',
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      });

      const dateFormatted = new Date(mem.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const popupHtml = `
        <div style="font-family:var(--font-family); min-width:220px; font-size:0.85rem;">
          <h4 style="font-size:0.9rem; font-weight:800; color:var(--purple); border-bottom:1px solid var(--border-color); padding-bottom:0.3rem; margin-bottom:0.4rem;">
            📖 MEMORY: ${dateFormatted}
          </h4>
          <strong>Crop:</strong> ${mem.crop}<br/>
          <strong>Weather:</strong> ${mem.weather_condition} (${mem.temperature}°C)<br/>
          <strong>Recommendation:</strong> ${mem.ai_recommendation.substring(0, 100)}...<br/>
          <strong>Action:</strong> ${mem.farmer_action || 'Not recorded'}<br/>
          <strong>Outcome:</strong> ${mem.outcome || 'Not recorded'}
        </div>
      `;

      const marker = L.marker([markerLat, markerLon], { icon: memIcon })
        .addTo(mapInstance)
        .bindPopup(popupHtml);

      mapMemoryMarkers.push(marker);
    });
  }
}

// ─────────────────────────── PHOTO ANALYSIS INTEGRATION ──────────────────────

function clearPhotoMarkers() {
  mapPhotoMarkers.forEach(m => mapInstance.removeLayer(m));
  mapPhotoMarkers = [];
}

async function reloadMapPhotosList(farmId) {
  clearPhotoMarkers();
  const res = await request(`/photos/${farmId}`);
  const listContainer = document.getElementById('mdPhotosList');
  listContainer.innerHTML = '';

  if (res && res.success && res.photos.length > 0) {
    // Show latest photo card highlight
    const latest = res.photos[0];
    const latestCard = document.getElementById('mdLatestPhotoCard');
    if (latestCard) {
      latestCard.style.display = 'block';
      document.getElementById('mdLatestPhotoImg').src = latest.photo_path;
      document.getElementById('mdLatestPhotoScore').innerText = `Health: ${latest.health_score}/100`;
      
      const scoreBadge = document.getElementById('mdLatestPhotoScore');
      scoreBadge.className = `badge-pill-fm ${latest.health_score > 75 ? 'low' : latest.health_score > 50 ? 'medium' : 'high'} photo-latest-badge`;
      
      document.getElementById('mdLatestPhotoCrop').innerText = `${latest.crop_name} Care Diagnosis`;
      document.getElementById('mdLatestPhotoDisease').innerText = latest.disease_analysis || 'Healthy';
      document.getElementById('mdLatestPhotoAdvice').innerText = latest.ai_recommendation || 'Regular care';
      document.getElementById('mdLatestPhotoDate').innerText = new Date(latest.created_at).toLocaleDateString();
    }

    res.photos.forEach((p, idx) => {
      // Place camera markers on map
      const camIcon = L.divIcon({
        html: `<div class="camera-map-marker"><i class="fa fa-camera-retro"></i></div>`,
        className: 'leaflet-custom-marker',
        iconSize: [26, 26],
        iconAnchor: [13, 13]
      });

      const dateFormatted = new Date(p.created_at).toLocaleString();
      const popupHtml = `
        <div style="font-family:var(--font-family); min-width:240px; font-size:0.82rem;">
          <img src="${p.photo_path}" style="width:100%; height:120px; object-fit:cover; border-radius:4px; margin-bottom:0.5rem;"/>
          <h4 style="font-size:0.85rem; font-weight:800; color:var(--info); border-bottom:1px solid var(--border-color); padding-bottom:0.3rem; margin-bottom:0.4rem;">
            📷 CROP DIAGNOSIS
          </h4>
          <strong>Crop:</strong> ${p.crop_name}<br/>
          <strong>Health Score:</strong> ${p.health_score}/100<br/>
          <strong>AI Analysis:</strong> ${p.disease_analysis}<br/>
          <strong>Advice:</strong> ${p.ai_recommendation}<br/>
          <span style="font-size:0.7rem; color:var(--text-muted);">${dateFormatted}</span>
        </div>
      `;

      // Plot marker
      const marker = L.marker([p.latitude, p.longitude], { icon: camIcon })
        .addTo(mapInstance)
        .bindPopup(popupHtml);

      mapPhotoMarkers.push(marker);

      // Add details drawer list card
      const card = document.createElement('div');
      card.className = 'photo-hist-card';
      card.innerHTML = `
        <img class="photo-hist-img" src="${p.photo_path}"/>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
          <span style="font-weight:800; font-size:0.8rem; color:var(--text-primary);">${p.crop_name} Diagnosis</span>
          <span class="alert-badge text-center" style="font-size:0.75rem; font-weight:800; background:var(--primary-bg); color:var(--primary);">${p.health_score}/100</span>
        </div>
        <p style="font-size:0.78rem; line-height:1.45; color:var(--text-secondary); margin-bottom:0.35rem;">
          <strong>AI Analysis:</strong> ${p.disease_analysis}
        </p>
        <p style="font-size:0.78rem; line-height:1.45; color:var(--text-muted);">
          <strong>AI Advice:</strong> ${p.ai_recommendation}
        </p>
        <div style="font-size:0.7rem; color:var(--text-muted); margin-top:0.5rem; text-align:right;">
          ${dateFormatted}
        </div>
      `;
      listContainer.appendChild(card);
    });
  } else {
    const latestCard = document.getElementById('mdLatestPhotoCard');
    if (latestCard) latestCard.style.display = 'none';
    
    listContainer.innerHTML = `
      <div style="text-align:center; padding:2rem 0; color:var(--text-muted); font-size:0.85rem;">
        <i class="fa fa-images" style="font-size:1.8rem; margin-bottom:0.5rem; opacity:0.4;"></i>
        <p>No diagnostic photos uploaded yet.</p>
      </div>
    `;
  }
}

function setPhotoCoordsToMapCenter() {
  const center = mapInstance.getCenter();
  document.getElementById('mapPhotoLat').value = center.lat.toFixed(6);
  document.getElementById('mapPhotoLon').value = center.lng.toFixed(6);
  showToast("Coordinates captured from map viewport!", "success");
}

async function handleMapPhotoUpload(e) {
  e.preventDefault();
  if (!mapSelectedFarm) return;

  const fileInput = document.getElementById('mapPhotoFile');
  const latInput = document.getElementById('mapPhotoLat');
  const lonInput = document.getElementById('mapPhotoLon');

  if (!fileInput.files[0]) {
    showToast("Please choose an image file first.", "warning");
    return;
  }

  const formData = new FormData();
  formData.append('farm_id', mapSelectedFarm.id);
  formData.append('latitude', latInput.value);
  formData.append('longitude', lonInput.value);
  formData.append('file', fileInput.files[0]);

  // Loading animation
  const submitBtn = document.getElementById('mapPhotoSubmitBtn');
  const btnText = document.getElementById('mapPhotoBtnText');
  const loader = document.getElementById('mapPhotoBtnLoader');

  submitBtn.disabled = true;
  btnText.style.display = 'none';
  loader.style.display = 'inline-flex';

  try {
    const response = await fetch(`${API}/photos/upload`, {
      method: 'POST',
      headers: {
        'x-user-id': state.user.id
      },
      body: formData
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "Upload analysis failed");

    showToast("Crop image analyzed by Gemini successfully!", "success");
    fileInput.value = '';
    
    // Reload photo markers & list
    await reloadMapPhotosList(mapSelectedFarm.id);
  } catch (err) {
    showToast(err.message, "error");
    console.error(err);
  } finally {
    submitBtn.disabled = false;
    btnText.style.display = 'inline-block';
    loader.style.display = 'none';
  }
}

// ─────────────────────────── GHOST OF SEASONS PAST INTEGRATION ───────────────

async function reloadMapSeasonsComparison(farmId) {
  const res = await request(`/seasons/${farmId}`);
  const listContainer = document.getElementById('mdSeasonsComparisonList');
  listContainer.innerHTML = '';

  if (res && res.success && res.historical_seasons.length > 0) {
    res.historical_seasons.forEach(s => {
      const card = document.createElement('div');
      card.style = 'background:var(--bg-input); border:1px solid var(--border-color); padding:0.85rem; border-radius:6px; margin-bottom:0.5rem;';
      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
          <strong style="font-size:0.85rem; color:var(--text-primary);">${s.season} (${s.crop})</strong>
          <span style="font-size:0.75rem; font-weight:800; color:var(--primary);">${s.similarity_score}% Similar</span>
        </div>
        <div style="font-size:0.75rem; color:var(--text-muted); margin-bottom:0.4rem;">
          Temp: ${s.avg_temp}°C | Humidity: ${s.avg_humidity}%
        </div>
        <div style="font-size:0.78rem; line-height:1.4; color:var(--text-secondary); margin-bottom:0.25rem;">
          <strong>Prev Actions:</strong> ${s.actions_taken}
        </div>
        <div style="font-size:0.78rem; line-height:1.4; color:var(--text-secondary); margin-bottom:0.25rem;">
          <strong>Yield Result:</strong> ${s.yield_tons} Tons
        </div>
        <div style="font-size:0.78rem; line-height:1.4; color:var(--text-muted);">
          <strong>Lessons Learned:</strong> ${s.lessons_learned}
        </div>
      `;
      listContainer.appendChild(card);
    });
  } else {
    listContainer.innerHTML = '<div style="font-size:0.8rem; color:var(--text-muted); text-align:center;">No comparison models available.</div>';
  }
}

// ─────────────────────────── MAP MEMORY TIMELINE ─────────────────────────────

async function reloadMapMemoriesList(farmId) {
  const memoriesContainer = document.getElementById('mdMemoriesList');
  if (!memoriesContainer) return;
  memoriesContainer.innerHTML = '';

  try {
    const res = await request(`/memory/${farmId}?limit=5`);
    if (res && res.success && res.memories && res.memories.length > 0) {
      res.memories.forEach(mem => {
        const dateFormatted = new Date(mem.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const item = document.createElement('div');
        item.className = 'timeline-compact-item';
        item.style = 'margin-bottom: 0.75rem;';
        item.innerHTML = `
          <div class="timeline-compact-dot"></div>
          <div style="font-size:0.72rem; color:var(--text-muted); font-weight:700;">${dateFormatted}</div>
          <div style="font-size:0.82rem; font-weight:800; color:var(--text-primary); margin-top:0.1rem;">${mem.crop} (${mem.weather_condition || 'Normal'})</div>
          <div style="font-size:0.78rem; color:var(--text-secondary); line-height:1.4; margin-top:0.2rem;">
            <strong>AI Recommendation:</strong> ${mem.ai_recommendation.substring(0, 120)}${mem.ai_recommendation.length > 120 ? '...' : ''}
          </div>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.15rem; font-style:italic;">
            Action Taken: ${mem.farmer_action || 'None logged'} | Outcome: ${mem.outcome || 'N/A'}
          </div>
        `;
        memoriesContainer.appendChild(item);
      });
    } else {
      memoriesContainer.innerHTML = `
        <div style="text-align:center; padding:1.5rem 0; color:var(--text-muted); font-size:0.8rem;">
          <i class="fa fa-book-open" style="font-size:1.5rem; margin-bottom:0.4rem; opacity:0.4;"></i>
          <p>No historical memory logs available.</p>
        </div>
      `;
    }
  } catch (e) {
    console.error("Error reading farm memories", e);
    memoriesContainer.innerHTML = '<div style="font-size:0.8rem; color:var(--text-muted); text-align:center;">Failed to load memories.</div>';
  }
}

function quickActionGo(sectionId) {
  closeMapDetailsDrawer();
  showSection(sectionId);
}

// ─────────────────────────── ANALYTICS INTEGRATION ───────────────────────────

async function reloadMapAnalyticsCharts(farmId) {
  const res = await request(`/analytics/${farmId}`);
  if (!res || !res.success) return;

  const trends = res.trends;
  
  const fontColor = state.theme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor = state.theme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { color: gridColor }, ticks: { color: fontColor } },
      y: { grid: { color: gridColor }, ticks: { color: fontColor } }
    }
  };

  // Weather variables chart (rain + temp)
  if (mapCharts.weather) mapCharts.weather.destroy();
  const ctxW = document.getElementById('mapWeatherChart').getContext('2d');
  mapCharts.weather = new Chart(ctxW, {
    type: 'bar',
    data: {
      labels: trends.dates.slice(-7),
      datasets: [
        {
          label: 'Temp (°C)',
          data: trends.temperature.slice(-7),
          borderColor: '#f59e0b',
          backgroundColor: 'rgba(245, 158, 11, 0.4)',
          type: 'line',
          tension: 0.2
        },
        {
          label: 'Rain (mm)',
          data: trends.rainfall.slice(-7),
          backgroundColor: 'rgba(14, 165, 233, 0.5)',
          type: 'bar'
        }
      ]
    },
    options: chartOptions
  });

  // Health and growth prediction chart
  if (mapCharts.health) mapCharts.health.destroy();
  const ctxH = document.getElementById('mapHealthChart').getContext('2d');
  mapCharts.health = new Chart(ctxH, {
    type: 'line',
    data: {
      labels: trends.dates.slice(-7),
      datasets: [{
        label: 'Health Trend',
        data: trends.crop_growth.slice(-7),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        fill: true,
        tension: 0.3,
        borderWidth: 2
      }]
    },
    options: chartOptions
  });
}

