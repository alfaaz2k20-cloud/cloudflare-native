/* ==========================================================================
   ALFAAZ RECRUIT — RECRUITER RESEARCH VIEW CLIENT
   ========================================================================== */

import './research.css';

document.addEventListener('DOMContentLoaded', async () => {
    const token = localStorage.getItem('alfaaz_token');
    const userData = localStorage.getItem('alfaaz_user');
    
    if (!token || !userData) {
        window.location.href = 'login.html';
        return;
    }
    
    try {
        const user = JSON.parse(userData);
        if (user.status !== 'ADMIN') {
            window.location.href = 'dashboard.html';
            return;
        }
    } catch (e) {
        localStorage.removeItem('alfaaz_token');
        localStorage.removeItem('alfaaz_user');
        window.location.href = 'login.html';
        return;
    }

  setupLogout();
  await loadSessionsList();
});

function setupLogout() {
  document.getElementById('logoutBtn')?.addEventListener('click', () => {
    localStorage.removeItem('alfaaz_token');
    window.location.href = 'login.html';
  });
}

async function loadSessionsList(selectedStatus = '') {
  const container = document.getElementById('researchContent');
  const apiBase = (window.ALFAAZ_API_URL !== undefined && window.ALFAAZ_API_URL !== null) ? window.ALFAAZ_API_URL : '';

  try {
    const token = localStorage.getItem('alfaaz_token');
    const endpoint = `/recruit/research/sessions${selectedStatus ? `?status=${encodeURIComponent(selectedStatus)}` : ''}`;
    const resp = await window.globalApiFetch(endpoint);

    if (resp.status === 401 || resp.status === 403) {
      container.innerHTML = '<div class="p-8 text-center text-sm font-mono text-[var(--accent-red-text)]">Admin clearance required. Redirecting to login...</div>';
      setTimeout(() => { window.location.href = 'login.html'; }, 1200);
      return;
    }

    const sessions = await resp.json();

    const filterToolbar = `
    <div class="panel p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
      <div>
        <h2 class="text-base sm:text-lg text-[var(--text-primary)] font-serif">Applicant Assessment Records</h2>
        <span class="text-xs text-[var(--text-secondary)] tracking-wide">Ordered strictly by submission time &middot; Real-time D1 Registry</span>
      </div>
      <div class="flex items-center gap-3 flex-wrap">
        <button id="manageInterviewHoursBtn" class="action-btn gold" style="padding: 0.45rem 0.9rem; font-size: 10px; letter-spacing: 1.5px; min-height: 34px;" title="Configure interview time windows and working days">
          <span>⏱️</span>
          <span>Interview Hours</span>
        </button>
        <div class="flex items-center gap-2">
          <label for="statusFilter" class="data-label text-[10px] uppercase tracking-wider text-[var(--text-secondary)] mb-0">Status:</label>
          <select id="statusFilter" class="px-2.5 py-1 text-xs border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-gold)]">
            <option value="" ${selectedStatus === '' ? 'selected' : ''}>All Operational Statuses</option>
            <option value="CONSENTED" ${selectedStatus === 'CONSENTED' ? 'selected' : ''}>Consented</option>
            <option value="SJT" ${selectedStatus === 'SJT' ? 'selected' : ''}>SJT</option>
            <option value="ACTIVE" ${selectedStatus === 'ACTIVE' ? 'selected' : ''}>Active (Games)</option>
            <option value="COMPLETE" ${selectedStatus === 'COMPLETE' ? 'selected' : ''}>Complete</option>
          </select>
        </div>
      </div>
    </div>
    `;

    if (!sessions || sessions.length === 0) {
      container.innerHTML = `
      ${filterToolbar}
      <div class="panel p-12 text-center mt-4 space-y-2">
        <div class="text-[var(--text-primary)] font-serif text-base">No assessment sessions found for this status.</div>
        <div class="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
          Candidate records will appear here as applicants consent and begin their assessment journeys. You can also select &ldquo;All Operational Statuses&rdquo; to review in-progress candidate sessions.
        </div>
      </div>
      `;
      document.getElementById('statusFilter')?.addEventListener('change', (e) => {
        loadSessionsList(e.target.value);
      });
      document.getElementById('manageInterviewHoursBtn')?.addEventListener('click', () => {
        openInterviewSettingsModal();
      });
      return;
    }

    const rowsHtml = sessions.map(s => {
      const booking = s.interview_booking;
      const bookingBadge = booking
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--bg-primary)] border border-[var(--grid-border)] text-[var(--accent-green-text)] text-[10px] font-medium" title="Booked slot">
            <span>📅</span>
            <span>${window.escapeHtml(booking.slot_display || `${booking.slot_date} ${booking.slot_time}`)}</span>
          </span>`
        : `<span class="text-[var(--text-secondary)] text-[10px] italic">Not scheduled</span>`;

      return `
      <tr class="border-b border-[var(--grid-border)] hover:bg-[#faf8f5] transition-colors">
        <td data-label="Applicant" class="p-4 text-sm font-medium text-[var(--text-primary)]">${window.escapeHtml(s.full_name || 'Anonymous Applicant')}</td>
        <td data-label="Email" class="p-4 text-xs text-[var(--text-secondary)]">${window.escapeHtml(s.email || '—')}</td>
        <td data-label="LinkedIn / CV" class="p-4 text-xs text-[var(--text-secondary)]">${s.linkedin_url ? `<a href="${window.escapeHtml(s.linkedin_url.startsWith('http') ? s.linkedin_url : 'https://' + s.linkedin_url)}" target="_blank" rel="noopener noreferrer" class="text-[var(--accent-gold)] hover:underline inline-flex items-center gap-1" title="${window.escapeHtml(s.linkedin_url)}">Link &nearr;</a>` : '—'}</td>
        <td data-label="Interview" class="p-4 text-xs">${bookingBadge}</td>
        <td data-label="Submitted" class="p-4 text-xs text-[var(--text-secondary)]">${s.created_at ? new Date(s.created_at).toLocaleString() : '—'}</td>
        <td data-label="Status" class="p-4 text-xs">
          <span class="px-2 py-0.5 bg-[var(--bg-primary)] border border-[var(--grid-border)] text-[10px] uppercase tracking-wider">${s.status}</span>
        </td>
        <td class="p-4 text-right cell-action">
          <button class="view-session-btn action-btn" style="padding: 0.4rem 0.8rem; font-size: 10px; letter-spacing: 1.5px; min-height: 32px;" data-id="${s.session_id}">
            View Evidence &rarr;
          </button>
        </td>
      </tr>
      `;
    }).join('');

    container.innerHTML = `
    <div class="space-y-4">
      ${filterToolbar}
      <div class="panel p-0 overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse research-responsive-table">
            <thead>
              <tr class="bg-[var(--bg-primary)] border-b border-[var(--grid-border)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                <th class="p-4">Applicant Name</th>
                <th class="p-4">Email</th>
                <th class="p-4">LinkedIn / CV</th>
                <th class="p-4">Interview Timing</th>
                <th class="p-4">Submission Date</th>
                <th class="p-4">Status</th>
                <th class="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    `;

    document.getElementById('statusFilter')?.addEventListener('change', (e) => {
      loadSessionsList(e.target.value);
    });

    document.getElementById('manageInterviewHoursBtn')?.addEventListener('click', () => {
      openInterviewSettingsModal();
    });

    container.querySelectorAll('.view-session-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const sId = btn.getAttribute('data-id');
        loadSessionDetail(sId);
      });
    });

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    console.error('Failed to load applicant assessment sessions:', err);
    container.innerHTML = `
      <div class="panel p-8 text-center space-y-3">
        <div class="text-[var(--accent-red-text)] font-medium">Unable to load applicant assessment sessions.</div>
        <div class="text-xs text-[var(--text-secondary)]">Please check your network connection or verify that the service is running.</div>
        <button id="retrySessionsBtn" class="action-btn" style="padding: 0.5rem 1.2rem; font-size: 10px; letter-spacing: 1.5px;">
          Retry
        </button>
      </div>
    `;
    document.getElementById('retrySessionsBtn')?.addEventListener('click', () => loadSessionsList(selectedStatus));
  }
}

async function loadSessionDetail(sessionId, forceRecompute = false) {
  const container = document.getElementById('researchContent');
  const apiBase = (window.ALFAAZ_API_URL !== undefined && window.ALFAAZ_API_URL !== null) ? window.ALFAAZ_API_URL : '';

  container.innerHTML = `
  <div class="mb-4">
    <button id="backToRegistryLoadingBtn" class="text-xs uppercase tracking-widest text-[var(--text-secondary)] hover:text-[var(--accent-gold)] font-medium transition-colors">&larr; Back to Registry</button>
  </div>
  <div class="panel p-12 text-center text-[var(--text-secondary)] font-serif text-lg">
    Loading applicant dossier${forceRecompute ? ' (re-analyzing telemetry)...' : '...'}
  </div>
  `;
  document.getElementById('backToRegistryLoadingBtn')?.addEventListener('click', () => loadSessionsList());

  try {
    const token = localStorage.getItem('alfaaz_token');
    const endpoint = `/recruit/research/sessions/${sessionId}${forceRecompute ? '?recompute=true' : ''}`;
    const resp = await window.globalApiFetch(endpoint);

    if (!resp.ok) {
        let errDetail = resp.statusText;
        try {
            const errJson = await resp.json();
            if (errJson && errJson.detail) errDetail = errJson.detail;
        } catch (_) {}
        throw new Error(`HTTP ${resp.status}: ${errDetail}`);
    }
    const data = await resp.json();

    const meta = data.metadata || {};
    const applicant = meta.applicant || {};
    const comparisons = data.measurement_comparisons || {};
    const deterministicInterpretation = data.interpretation || {};
    const withinPersonProfile = deterministicInterpretation.within_person_profile || {};
    
    const candidateName = window.escapeHtml(applicant.full_name || 'Candidate');
    const candidateEmail = window.escapeHtml(applicant.email || '—');
    const candidatePhone = window.escapeHtml(applicant.phone_or_contact || '—');
    const candidateLinkedin = applicant.linkedin_url ? window.escapeHtml(applicant.linkedin_url) : null;
    const durationMin = meta.duration_minutes !== null ? `${meta.duration_minutes} min` : 'In progress';
    const booking = applicant.interview_booking || null;

    const rawPhone = applicant.phone_or_contact || '';
    const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
    const whatsappDirectLink = cleanPhone ? `
      <a href="https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${applicant.full_name || ''}, this is the Alfaaz Collective recruitment team regarding your interview.`)}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-[#1e6624] hover:underline inline-flex items-center gap-1 font-medium mt-1">
        <span>💬</span> Chat on WhatsApp &nearr;
      </a>` : '';

    const dims = data.dimensions || [];
    const summary = data.profile_summary || {};
    const completeness = summary.completeness || 'INSUFFICIENT';

    const levelBadge = (lvl) => {
      if (lvl === 'RELATIVELY_STRONG') return '<span class="px-2 py-0.5 bg-[var(--bg-primary)] text-[var(--accent-gold-text)] border border-[var(--accent-gold)] text-[10px] font-semibold uppercase tracking-wider">Relatively Strong</span>';
      if (lvl === 'RELATIVELY_LOWER') return '<span class="px-2 py-0.5 bg-[var(--bg-primary)] text-[var(--text-secondary)] border border-[var(--grid-border)] text-[10px] uppercase tracking-wider">Relatively Lower</span>';
      if (lvl === 'ABOUT_EQUAL') return '<span class="px-2 py-0.5 bg-[var(--bg-primary)] text-[var(--text-primary)] border border-[var(--grid-border)] text-[10px] uppercase tracking-wider">About Equal</span>';
      if (lvl === 'RELATIVELY_MIDDLE') return '<span class="px-2 py-0.5 bg-[var(--bg-primary)] text-[var(--text-secondary)] border border-[var(--grid-border)] text-[10px] uppercase tracking-wider">Relatively Middle</span>';
      return '<span class="px-2 py-0.5 bg-[var(--bg-primary)] text-[var(--text-secondary)] border border-[var(--grid-border)] text-[10px] uppercase tracking-wider">Insufficient</span>';
    };

    const relBadge = (rel) => {
      if (rel === 'ALIGNED') return '<span class="text-[var(--accent-green-text)] font-semibold uppercase text-[10px] tracking-wider">Aligned</span>';
      if (rel === 'PARTLY_ALIGNED') return '<span class="text-[var(--text-primary)] font-semibold uppercase text-[10px] tracking-wider">Partly Aligned</span>';
      if (rel === 'DIFFERENT') return '<span class="text-[var(--accent-gold-text)] font-semibold uppercase text-[10px] tracking-wider">Different</span>';
      if (rel === 'NOT_ENOUGH_EVIDENCE') return '<span class="text-[var(--text-secondary)] text-[10px]">Not Enough Evidence</span>';
      return '<span class="text-[var(--text-secondary)] text-[10px]">Not Available</span>';
    };

    const getDossierInterpretation = (d) => {
      const deterministic = d.interpretation || null;
      if (deterministic) {
        const status = deterministic.cross_method_status;
        if (deterministic.cross_method_interpretation) {
          return window.escapeHtml(deterministic.cross_method_interpretation);
        }
        if (status === 'PARTIAL_GBA_EVIDENCE') {
          const c = deterministic.coverage || {};
          return `<span class="text-stone-500 italic">Partial GBA evidence: ${Number(c.usable_count || 0)} of ${Number(c.expected_count || 2)} intended core games are usable. Full cross-method interpretation is suppressed.</span>`;
        }
        if (status === 'DATA_QUALITY_LIMITED') {
          return '<span class="text-stone-500 italic">Data-quality flags require human review before cross-method interpretation.</span>';
        }
        if (status === 'HISTORICAL_LIMITATION') {
          return '<span class="text-stone-500 italic">Historical aggregation version; fourteen-core-game eligibility has not been newly verified.</span>';
        }
        if (status === 'LIMITED_EVIDENCE') {
          return '<span class="text-stone-500 italic">Interpretation is limited by the available evidence. Use the structured human-review prompt rather than a profile conclusion.</span>';
        }
        return `<span class="text-stone-500 italic">${window.escapeHtml(deterministic.dimension_interpretation || 'Cross-method evidence is not available.')}</span>`;
      }
      const sjtVal = (d.sjt && d.sjt.relative !== null && d.sjt.relative !== undefined) ? Number(d.sjt.relative) : null;
      const gameVal = (d.game_relative !== null && d.game_relative !== undefined)
        ? Number(d.game_relative)
        : ((d.games && d.games.relative !== null && d.games.relative !== undefined) ? Number(d.games.relative) : null);
      const deltaVal = (d.cross_method_delta !== null && d.cross_method_delta !== undefined) ? Number(d.cross_method_delta) : null;
      const rel = d.relationship || 'NOT_AVAILABLE';
      const conf = d.confidence || 'LIMITED';
      const name = window.escapeHtml(d.display_name || d.parameter || 'Dimension');

      // Case 1: Neither method available
      if (sjtVal === null && gameVal === null) {
        return '<span class="text-stone-500 italic">Insufficient observations across methods.</span>';
      }

      // Case 2: Only SJT available (Game data pending or insufficient)
      if (sjtVal !== null && gameVal === null) {
        if (sjtVal >= 0.60) {
          return `High situational intent (${sjtVal.toFixed(2)}); deliberate scenario priority pending behavioral activity verification.`;
        } else if (sjtVal >= 0.40) {
          return `Balanced situational baseline (${sjtVal.toFixed(2)}); steady trade-off priority pending behavioral activity verification.`;
        } else {
          return `Lower situational priority (${sjtVal.toFixed(2)}); selective trade-off allocation pending behavioral activity verification.`;
        }
      }

      // Case 3: Only Games available (SJT missing)
      if (sjtVal === null && gameVal !== null) {
        if (gameVal >= 0.60) {
          return `Elevated behavioral activity (${gameVal.toFixed(2)}); strong task engagement pending situational trade-off confirmation.`;
        } else if (gameVal >= 0.40) {
          return `Moderate behavioral activity (${gameVal.toFixed(2)}); standard task engagement pending situational trade-off confirmation.`;
        } else {
          return `Lower behavioral activity (${gameVal.toFixed(2)}); minimal task engagement pending situational trade-off confirmation.`;
        }
      }

      // Case 4: Both methods available - Cross-method triangulation
      const deltaStr = deltaVal !== null ? deltaVal.toFixed(2) : (Math.abs(sjtVal - gameVal)).toFixed(2);
      const confTag = conf === 'SUBSTANTIAL' 
        ? '<span class="text-emerald-700 font-medium"> [High Confidence]</span>' 
        : (conf === 'MODERATE' ? '<span class="text-stone-600"> [Moderate Confidence]</span>' : '<span class="text-amber-700"> [Limited Confidence]</span>');

      // 4A: ALIGNED (Delta <= 0.15)
      if (rel === 'ALIGNED' || (deltaVal !== null && deltaVal <= 0.15)) {
        if (sjtVal >= 0.55 && gameVal >= 0.55) {
          return `<strong>Strong convergent strength</strong> (&Delta; ${deltaStr}). High deliberate priority matches active simulation execution.${confTag}`;
        } else if (sjtVal < 0.38 && gameVal < 0.38) {
          return `<strong>Consistently lower emphasis</strong> (&Delta; ${deltaStr}). Selectively allocated away across both judgment trade-offs and simulation.${confTag}`;
        } else {
          return `<strong>Harmonious baseline</strong> (&Delta; ${deltaStr}). Stated trade-offs closely mirror practical simulation actions.${confTag}`;
        }
      }

      // 4B: PARTLY_ALIGNED (0.15 < Delta <= 0.30)
      if (rel === 'PARTLY_ALIGNED' || (deltaVal !== null && deltaVal <= 0.30)) {
        if (sjtVal > gameVal) {
          return `<strong>Moderate judgment emphasis</strong> (&Delta; ${deltaStr}). Higher conceptual importance in trade-offs than manifested in simulation.${confTag}`;
        } else {
          return `<strong>Moderate behavioral emphasis</strong> (&Delta; ${deltaStr}). Higher hands-on task engagement than expressed in judgment trade-offs.${confTag}`;
        }
      }

      // 4C: DIFFERENT (Delta > 0.30)
      if (rel === 'DIFFERENT' || (deltaVal !== null && deltaVal > 0.30)) {
        if (sjtVal > gameVal) {
          return `<strong>Marked divergence</strong> (&Delta; ${deltaStr}). High stated situational intent contrasts with lower task execution; explore aspirational values in interview.${confTag}`;
        } else {
          return `<strong>Marked divergence</strong> (&Delta; ${deltaStr}). Hands-on execution exceeds stated situational priority; suggests tacit, unstated capability. Explore in interview.${confTag}`;
        }
      }

      // Fallback for edge cases
      if (rel === 'NOT_ENOUGH_EVIDENCE') {
        return `<span class="text-stone-500 italic">Inconclusive evidence (&Delta; ${deltaStr}); observations below verification threshold.${confTag}</span>`;
      }

      return `Provisional data (&Delta; ${deltaStr}): SJT ${sjtVal.toFixed(2)}, Games ${gameVal.toFixed(2)}.${confTag}`;
    };

    let activeSortMode = 'sjt';
    const hasSjt = dims.some(d => d.sjt && d.sjt.relative !== null && d.sjt.relative !== undefined);
    const hasGame = dims.some(d => (d.game_relative !== null && d.game_relative !== undefined) || (d.games && d.games.relative !== null && d.games.relative !== undefined));
    const hasDelta = dims.some(d => d.cross_method_delta !== null && d.cross_method_delta !== undefined);

    if (!hasSjt && hasGame) {
      activeSortMode = 'game';
    }

    const sortDimensions = (mode) => {
      return [...dims].sort((a, b) => {
        let valA, valB, tieA, tieB;
        if (mode === 'game') {
          valA = a.game_relative !== null && a.game_relative !== undefined 
            ? Number(a.game_relative) 
            : ((a.games && a.games.relative !== null && a.games.relative !== undefined) ? Number(a.games.relative) : -Infinity);
          valB = b.game_relative !== null && b.game_relative !== undefined 
            ? Number(b.game_relative) 
            : ((b.games && b.games.relative !== null && b.games.relative !== undefined) ? Number(b.games.relative) : -Infinity);
          tieA = a.sjt?.relative !== null && a.sjt?.relative !== undefined ? Number(a.sjt.relative) : -Infinity;
          tieB = b.sjt?.relative !== null && b.sjt?.relative !== undefined ? Number(b.sjt.relative) : -Infinity;
        } else if (mode === 'delta') {
          valA = a.cross_method_delta !== null && a.cross_method_delta !== undefined ? Number(a.cross_method_delta) : -Infinity;
          valB = b.cross_method_delta !== null && b.cross_method_delta !== undefined ? Number(b.cross_method_delta) : -Infinity;
          tieA = a.sjt?.relative !== null && a.sjt?.relative !== undefined ? Number(a.sjt.relative) : -Infinity;
          tieB = b.sjt?.relative !== null && b.sjt?.relative !== undefined ? Number(b.sjt.relative) : -Infinity;
        } else {
          // default: 'sjt'
          valA = a.sjt?.relative !== null && a.sjt?.relative !== undefined ? Number(a.sjt.relative) : -Infinity;
          valB = b.sjt?.relative !== null && b.sjt?.relative !== undefined ? Number(b.sjt.relative) : -Infinity;
          tieA = a.game_relative !== null && a.game_relative !== undefined 
            ? Number(a.game_relative) 
            : ((a.games && a.games.relative !== null && a.games.relative !== undefined) ? Number(a.games.relative) : -Infinity);
          tieB = b.game_relative !== null && b.game_relative !== undefined 
            ? Number(b.game_relative) 
            : ((b.games && b.games.relative !== null && b.games.relative !== undefined) ? Number(b.games.relative) : -Infinity);
        }

        if (valB !== valA) return valB - valA;
        if (tieB !== tieA) return tieB - tieA;
        return (a.display_name || a.parameter || '').localeCompare(b.display_name || b.parameter || '');
      });
    };

    const renderDimensionRowsHtml = (sortedList, mode) => {
      return sortedList.map((d, index) => {
        const relDisp = relBadge(d.relationship);
        const confDisp = d.confidence || 'LIMITED';
        const safeName = window.escapeHtml(d.display_name || d.parameter);
        const bandSummary = `SJT ${window.escapeHtml(d.sjt?.band || '—')} · GBA ${window.escapeHtml(d.games?.band || '—')}`;
        const movement = d.rank_movement === null || d.rank_movement === undefined ? '—' : (d.rank_movement > 0 ? `+${d.rank_movement}` : String(d.rank_movement));
        const rankSummary = d.rank_sjt === null || d.rank_sjt === undefined || d.rank_game === null || d.rank_game === undefined
          ? 'Within-method ranks pending complete seven-dimension evidence'
          : `Ranks: SJT ${d.rank_sjt} · GBA ${d.rank_game} · movement ${movement}`;
        const sjtRel = (d.sjt && d.sjt.relative !== null && d.sjt.relative !== undefined) ? d.sjt.relative.toFixed(2) : '—';
        const gameRel = (d.game_relative !== null && d.game_relative !== undefined) ? d.game_relative.toFixed(2) : ((d.games && d.games.relative !== null && d.games.relative !== undefined) ? d.games.relative.toFixed(2) : '—');
        const coverage = d.coverage || d.games || {};
        const coverageDisp = `${Number(coverage.usable_count || 0)} / ${Number(coverage.expected_count || coverage.total_count || 2)} usable`;
        const deltaDisp = (d.cross_method_delta !== null && d.cross_method_delta !== undefined) ? d.cross_method_delta.toFixed(2) : '—';
        const obs = window.escapeHtml(d.observed_behavior || '—');
        const interp = getDossierInterpretation(d);
        const rankNum = index + 1;

        const sjtColStyle = mode === 'sjt' ? 'font-bold bg-[var(--bg-primary)]' : '';
        const gameColStyle = mode === 'game' ? 'font-bold bg-[var(--bg-primary)]' : '';
        const deltaColStyle = mode === 'delta' ? 'font-bold bg-[var(--bg-primary)]' : '';

        return `
        <tr class="group border-b border-[var(--grid-border)] hover:bg-[#faf9f6] transition-colors">
          <td scope="row" data-label="Order" class="p-3 text-center font-mono text-xs font-semibold text-[var(--text-secondary)] w-12 min-w-[48px] max-w-[48px] sticky-col-rank bg-[var(--bg-secondary)] group-hover:bg-[#faf9f6] transition-colors">${rankNum}</td>
          <td data-label="Dimension" class="p-3 font-medium text-[var(--text-primary)] min-w-[200px] sticky-col-dim bg-[var(--bg-secondary)] group-hover:bg-[#faf9f6] transition-colors cell-stack">
            <div>${safeName}</div>
             <div class="text-[10px] text-[var(--accent-gold-text)] mt-0.5">${bandSummary}</div>
             <div class="text-[10px] text-[var(--text-secondary)] mt-0.5">${rankSummary}</div>
            <div class="text-[10px] text-[var(--text-secondary)] mt-0.5 line-clamp-2" title="${obs}">${obs}</div>
          </td>
          <td data-label="SJT Rel" class="p-3 text-center font-mono text-xs ${sjtColStyle}">${sjtRel}</td>
          <td data-label="Game Rel" class="p-3 text-center font-mono text-xs ${gameColStyle}">${gameRel}</td>
          <td data-label="Core Coverage" class="p-3 text-center font-mono text-[10px] whitespace-nowrap">${coverageDisp}</td>
          <td data-label="Delta" class="p-3 text-center font-mono text-xs ${deltaColStyle}">${deltaDisp}</td>
          <td data-label="Relationship" class="p-3 text-center text-xs whitespace-nowrap">${relDisp}</td>
          <td data-label="Confidence" class="p-3 text-center text-[10px] uppercase text-[var(--text-primary)] font-semibold whitespace-nowrap">${confDisp}</td>
          <td data-label="Interpretation" class="p-3 text-xs text-[var(--text-primary)] leading-relaxed min-w-[280px] cell-stack">${interp}</td>
        </tr>
        `;
      }).join('');
    };

    const batteryVer = meta.battery_version === '2.0' ? 'V2 (14-Game Candidate Core)' : (meta.battery_version === '1.0' ? 'V1 (21-Game Historical Battery)' : (meta.battery_version || '2.0 (Candidate Core)'));
    const coreCoverage = summary.core_game_coverage || meta.telemetry_summary?.core_game_coverage || {};
    const coreCoverageDisp = `${Number(coreCoverage.usable_count || 0)} / ${Number(coreCoverage.expected_count || 14)} usable core games`;
    const taskRecords = data.task_records || [];
    const coreTasks = taskRecords.filter(t => t.battery_role === 'candidate_core' || (!t.battery_role && !['F3','A3','C3','E3','Q3','CR2','M3'].includes(t.game_id)));
    const bankTasks = taskRecords.filter(t => t.battery_role === 'research_bank' || (t.battery_role !== 'candidate_core' && ['F3','A3','C3','E3','Q3','CR2','M3'].includes(t.game_id)));
    const interpretationByParameter = new Map((deterministicInterpretation.dimensions || []).map(item => [item.parameter, item]));
    const humanReviewHtml = dims.map(d => {
      const item = interpretationByParameter.get(d.parameter);
      const prompt = item?.human_review_prompts?.[0];
      return prompt ? `<li><strong>${window.escapeHtml(d.display_name || d.parameter)}:</strong> ${window.escapeHtml(prompt)}</li>` : '';
    }).filter(Boolean).join('');
    const pairObservationsHtml = (deterministicInterpretation.cross_parameter_observations || [])
      .filter(item => item.status === 'AVAILABLE')
      .map(item => `<li><strong>${window.escapeHtml((item.parameters || []).join(' + '))}:</strong> ${window.escapeHtml(item.work_pattern)} <span class="text-[var(--text-secondary)]">SJT ${window.escapeHtml((item.method_bands?.sjt || []).join(' / '))}; GBA ${window.escapeHtml((item.method_bands?.gba || []).join(' / '))}.</span><br><em>Review:</em> ${window.escapeHtml(item.human_review_prompt)}</li>`)
      .join('');
    const suppressedPairCount = (deterministicInterpretation.cross_parameter_observations || []).filter(item => item.status === 'SUPPRESSED_LIMITED_EVIDENCE' || item.status === 'HISTORICAL_LIMITATION').length;
    const warmup = meta.warmup || { status: 'MISSING' };
    const accessibilityModes = (meta.accessibility && Array.isArray(meta.accessibility.modes_enabled)) ? meta.accessibility.modes_enabled : [];
    const warmupSummaryText = warmup.status === 'RECORDED'
      ? `Recorded · ${window.escapeHtml(warmup.pointer_type || 'pointer')} / ${window.escapeHtml(warmup.viewport_class || 'viewport')}${warmup.tap_latency_baseline_ms !== null && warmup.tap_latency_baseline_ms !== undefined ? ` · ${warmup.tap_latency_baseline_ms} ms tap` : ''}${warmup.reading_dwell_baseline_ms !== null && warmup.reading_dwell_baseline_ms !== undefined ? ` · ${warmup.reading_dwell_baseline_ms} ms dwell` : ''}`
      : 'Not recorded (context only)';
    const accessibilitySummaryText = accessibilityModes.length > 0
      ? accessibilityModes.map(m => window.escapeHtml(m)).join(', ')
      : 'Standard display';
    const profileSummaryHtml = withinPersonProfile.status === 'AVAILABLE'
      ? `<p><strong>SJT top-two margin:</strong> ${Number(withinPersonProfile.sjt?.top_two_margin).toFixed(2)}. <strong>GBA top-two margin:</strong> ${Number(withinPersonProfile.gba?.top_two_margin).toFixed(2)}. ${window.escapeHtml(withinPersonProfile.rank_movement_note || '')}</p>`
      : '<p class="text-[var(--text-secondary)] italic">A complete seven-dimension within-person profile is not available for both methods, so rank movement is suppressed.</p>';

    // Key Takeaways & Divergence summary metrics
    const validDeltas = dims
      .filter(d => d.cross_method_delta !== null && d.cross_method_delta !== undefined)
      .map(d => ({
        name: d.display_name || d.parameter || 'Dimension',
        delta: Number(d.cross_method_delta),
        sjt: (d.sjt && d.sjt.relative !== null && d.sjt.relative !== undefined) ? Number(d.sjt.relative) : null,
        game: (d.game_relative !== null && d.game_relative !== undefined) 
          ? Number(d.game_relative) 
          : ((d.games && d.games.relative !== null && d.games.relative !== undefined) ? Number(d.games.relative) : null),
        rel: d.relationship || 'NOT_AVAILABLE'
      }))
      .sort((a, b) => b.delta - a.delta);

    const topDivergence = validDeltas.length > 0 ? validDeltas[0] : null;

    const substantialConfCount = dims.filter(d => d.confidence === 'SUBSTANTIAL').length;
    const moderateConfCount = dims.filter(d => d.confidence === 'MODERATE').length;
    const limitedConfCount = dims.filter(d => d.confidence === 'LIMITED' || !d.confidence).length;

    let topDivergenceHtml = '';
    if (topDivergence && topDivergence.delta > 0.15) {
      const dirText = (topDivergence.sjt !== null && topDivergence.game !== null)
        ? (topDivergence.sjt > topDivergence.game 
            ? 'Higher situational trade-off than simulation execution' 
            : 'Higher simulation execution than situational trade-off')
        : 'Cross-method variance detected';
      topDivergenceHtml = `
        <div class="text-[var(--text-primary)] font-medium font-serif">${window.escapeHtml(topDivergence.name)} (&Delta; ${topDivergence.delta.toFixed(2)})</div>
        <div class="text-[11px] text-stone-600 mt-0.5">${dirText}. Explore balance during structured interview.</div>
      `;
    } else if (topDivergence) {
      topDivergenceHtml = `
        <div class="text-emerald-700 font-medium">Harmonious alignment across methods</div>
        <div class="text-[11px] text-stone-600 mt-0.5">Max divergence is minimal (&Delta; ${topDivergence.delta.toFixed(2)}). Stated trade-offs mirror task execution.</div>
      `;
    } else {
      topDivergenceHtml = `
        <div class="text-stone-500 italic">Method triangulation pending</div>
        <div class="text-[11px] text-stone-500 mt-0.5">Divergence metrics will populate once both situational and game observations are recorded.</div>
      `;
    }

    const confidenceDistHtml = `
      <div class="flex items-center gap-2 text-xs">
        <span class="text-emerald-700 font-mono font-medium">${substantialConfCount} High</span>
        <span class="text-stone-400">&bull;</span>
        <span class="text-stone-700 font-mono">${moderateConfCount} Moderate</span>
        <span class="text-stone-400">&bull;</span>
        <span class="text-amber-800 font-mono">${limitedConfCount} Limited</span>
      </div>
      <div class="text-[11px] text-stone-600 mt-0.5">Evidence confidence reflects observation volume and stability.</div>
    `;

    const completenessBadge = completeness === 'COMPLETE'
      ? '<span class="text-emerald-700 font-medium font-mono">COMPLETE</span>'
      : (completeness === 'PARTIAL' 
          ? '<span class="text-stone-700 font-medium font-mono">PARTIAL</span>' 
          : '<span class="text-amber-800 font-medium font-mono">INSUFFICIENT</span>');

    const completenessCardHtml = `
      <div class="text-xs">${completenessBadge} &mdash; <span class="font-mono">${batteryVer}</span></div>
      <div class="text-[11px] text-stone-600 mt-0.5">Duration: ${durationMin}. All observations remain provisional.</div>
    `;

    const renderTaskTable = (tasks, roleLabel, badgeStyle) => {
      if (!tasks || tasks.length === 0) return '';
      return `
      <div class="panel p-0 overflow-hidden mb-5">
        <div class="p-3 sm:p-4 bg-[var(--bg-primary)] border-b border-[var(--grid-border)] flex justify-between items-center">
          <h4 class="text-xs font-semibold tracking-wider uppercase text-[var(--text-primary)] flex items-center gap-2">
            <span class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider" style="${badgeStyle}">${roleLabel}</span>
            <span>Activities (${tasks.length})</span>
          </h4>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs research-responsive-table">
            <thead class="bg-[var(--bg-primary)] text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold border-b border-[var(--grid-border)]">
              <tr>
                <th class="p-3">Activity</th>
                <th class="p-3">World</th>
                <th class="p-3">Status</th>
                <th class="p-3">Descriptive Behavioral Observation</th>
              </tr>
            </thead>
            <tbody>
              ${tasks.map(t => {
                const statusBg = (t.status === 'RECORDED' || t.status === 'USABLE') ? 'background:#eaf5ea; color:#1e6624; border:1px solid #bce0bc;' : (t.status === 'NOT_DERIVED' ? 'background:#f0eeea; color:var(--text-secondary); border:1px solid var(--grid-border);' : 'background:#fdf2e9; color:#9c4221; border:1px solid #f0cdb8;');
                const dispText = t.status === 'NOT_DERIVED' ? '<span class="text-[var(--text-secondary)] italic">Unattempted &middot; Reserved in Research Bank</span>' : window.escapeHtml(t.display_text || '—');
                return `
                <tr class="border-b border-[var(--grid-border)] hover:bg-[#faf9f6] transition-colors">
                  <td data-label="Activity" class="p-3 font-semibold text-[var(--text-primary)]">${t.game_id}: ${window.escapeHtml(t.game_name || t.game_id)}</td>
                  <td data-label="World" class="p-3 text-[var(--text-secondary)]">${t.world_id}: ${window.escapeHtml(t.world_name || '')}</td>
                  <td data-label="Status" class="p-3"><span class="badge" style="font-size:10px; ${statusBg}">${t.status}</span></td>
                  <td data-label="Observation" class="p-3 text-[var(--text-primary)] leading-relaxed cell-stack">${dispText}</td>
                </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
      `;
    };

    container.innerHTML = `
    <div class="mb-4 flex justify-between items-center flex-wrap gap-2">
      <button id="backToRegistryBtn" class="text-xs uppercase tracking-widest text-[var(--text-secondary)] hover:text-[var(--accent-gold)] font-medium inline-flex items-center gap-1.5 transition-colors">&larr; Back to Registry</button>
      <button id="recomputeTelemetryBtn" class="action-btn gold" style="padding: 0.45rem 0.9rem; font-size: 10px; letter-spacing: 1.5px; min-height: 34px;" title="Re-extracts and re-scores behavioral game telemetry from scratch (opt-in recalculation)">
        Re-analyze Telemetry
      </button>
    </div>
    
    <div class="panel p-6 mb-5">
      <div class="section-label" style="color: var(--accent-gold-text); margin-bottom: 1rem;">1. Candidate &amp; Session Overview</div>
      <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 text-sm">
        <div><span class="data-label">Name</span><div class="font-medium text-[var(--text-primary)]">${candidateName}</div></div>
        <div><span class="data-label">Email</span><div class="text-xs text-[var(--text-secondary)] truncate" title="${candidateEmail}">${candidateEmail}</div></div>
        <div>
          <span class="data-label">WhatsApp / Contact</span>
          <div class="text-xs text-[var(--text-primary)]">${candidatePhone}</div>
          ${whatsappDirectLink}
        </div>
        <div>
          <span class="data-label">Interview Slot</span>
          ${booking ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--bg-primary)] border border-[var(--grid-border)] text-[var(--accent-green-text)] text-xs font-semibold">📅 ${window.escapeHtml(booking.slot_display || `${booking.slot_date} ${booking.slot_time}`)}</span>` : '<span class="text-[var(--text-secondary)] text-xs italic">Not scheduled</span>'}
        </div>
        <div><span class="data-label">LinkedIn / CV</span>${candidateLinkedin ? `<a href="${candidateLinkedin.startsWith('http') ? candidateLinkedin : 'https://' + candidateLinkedin}" target="_blank" rel="noopener noreferrer" class="text-[var(--accent-gold)] hover:underline block truncate" title="${candidateLinkedin}">Open Link &nearr;</a>` : '<span class="text-[var(--text-secondary)]">—</span>'}</div>
        <div><span class="data-label">Session Duration</span><div class="text-xs text-[var(--text-primary)]">${durationMin}</div></div>
        <div><span class="data-label">Battery Version</span><span class="badge" style="font-size:10px; background:var(--bg-primary); color:var(--text-primary); border:1px solid var(--grid-border);">${batteryVer}</span></div>
      </div>
      <div class="mt-4 pt-3 border-t border-[var(--grid-border)] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div>
          <span class="data-label" style="margin-bottom: 0.25rem;">Warm-up &amp; Device Context</span>
          <div class="text-[var(--text-primary)]">${warmupSummaryText}</div>
          <div class="text-[10px] text-[var(--text-secondary)] mt-0.5">Session context only; not applied as a game-score adjustment.</div>
        </div>
        <div>
          <span class="data-label" style="margin-bottom: 0.25rem;">Accessibility Accommodations</span>
          <div class="text-[var(--text-primary)]">${accessibilitySummaryText}</div>
        </div>
      </div>
      ${booking ? `
      <div class="mt-4 pt-3 border-t border-[var(--grid-border)] flex flex-wrap items-center justify-between gap-3 text-xs bg-[var(--bg-primary)] p-3 border border-[var(--grid-border)]">
        <div class="flex items-center gap-2 text-[var(--accent-green-text)]">
          <span class="text-base">📅</span>
          <div>
            <span class="font-semibold uppercase tracking-wider text-[10px]">Confirmed Interview Slot:</span>
            <span class="font-serif text-sm ml-1 text-[var(--text-primary)]">${window.escapeHtml(booking.slot_display || `${booking.slot_date} at ${booking.slot_time}`)}</span>
          </div>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <button id="rescheduleBtn" class="action-btn" style="padding: 0.4rem 0.8rem; font-size: 10px; letter-spacing: 1px; min-height: 32px;">Change / Reschedule Slot</button>
          ${cleanPhone ? `<a href="https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${applicant.full_name || ''}, this is the Alfaaz Collective recruitment team confirming your interview slot: ${booking.slot_display || `${booking.slot_date} ${booking.slot_time}`}.`)}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 bg-[#25D366] text-white rounded text-[11px] font-medium hover:opacity-90 inline-flex items-center gap-1">Open WhatsApp Chat &nearr;</a>` : ''}
          <a href="mailto:${window.escapeHtml(applicant.email || '')}?subject=${encodeURIComponent(`Alfaaz Collective — Interview Confirmation: ${booking.slot_display || booking.slot_date}`)}" class="action-btn gold" style="padding: 0.4rem 0.8rem; font-size: 10px; letter-spacing: 1px; min-height: 32px; text-decoration: none;">Send Email</a>
        </div>
      </div>
      ` : `
      <div class="mt-4 pt-3 border-t border-[var(--grid-border)] flex flex-wrap items-center justify-between gap-3 text-xs bg-[var(--bg-primary)] p-3 border border-[var(--grid-border)]">
        <div class="text-[var(--text-secondary)] italic">Interview timing is currently unassigned for this candidate.</div>
        <div>
          <button id="rescheduleBtn" class="action-btn" style="padding: 0.4rem 0.8rem; font-size: 10px; letter-spacing: 1px; min-height: 32px;">Assign / Schedule Slot</button>
        </div>
      </div>
      `}
    </div>

    <div class="panel border-l-4 border-l-[var(--accent-gold)] p-4 mb-5 text-xs text-[var(--text-primary)] leading-relaxed">
      <strong class="text-[var(--accent-gold-text)] uppercase tracking-wider block mb-1">Psychometric Safeguard Notice:</strong>
      This dossier provides a <em>provisional within-person relative profile</em> for exploratory human review only. It reflects the relative emphasis among dimensions for this candidate, NOT normative trait scores, clinical evaluation, or automated hiring decisions. Cross-method convergence is exploratory; empirical normative calibration is pending.
      <div class="mt-2 text-[11px] text-[var(--text-secondary)] italic">${meta.safeguards?.sjt_emphasis_note || "Relative emphasis in this SJT's trade-offs: higher / middle / lower."}</div>
       <div class="mt-2 text-[11px] text-[var(--text-secondary)]"><strong class="text-[var(--text-primary)]">Usable core-game evidence:</strong> ${coreCoverageDisp}. Session completion and GBA coverage are separate.</div>
       ${summary.historical_limitation ? `<div class="mt-2 text-[11px] text-[var(--accent-gold-text)]">${window.escapeHtml(summary.historical_limitation)}</div>` : ''}
    </div>

    <!-- Key Observations & Method Triangulation Card -->
    <details class="panel p-5 mb-5 text-xs group" open>
      <summary class="font-semibold text-xs uppercase tracking-widest text-[var(--accent-gold-text)] cursor-pointer flex justify-between items-center select-none">
        <span>Key Observations &amp; Method Triangulation</span>
        <span class="text-[10px] text-[var(--text-secondary)] font-normal lowercase tracking-normal group-open:hidden">(click to expand)</span>
        <span class="text-[10px] text-[var(--text-secondary)] font-normal lowercase tracking-normal hidden group-open:inline">(click to collapse)</span>
      </summary>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3 pt-3 border-t border-[var(--grid-border)]">
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Top Method Divergence</span>
          ${topDivergenceHtml}
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Confidence Distribution</span>
          ${confidenceDistHtml}
        </div>
        <div>
          <span class="block text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Profile Completeness</span>
          ${completenessCardHtml}
        </div>
      </div>
    </details>

    <div class="mb-6">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-3">
        <div class="flex items-center gap-3 flex-wrap">
          <h3 class="text-xs font-semibold tracking-widest uppercase text-[var(--accent-gold)]">2. Evidence by parameter</h3>
          <div class="inline-flex items-center gap-1.5 p-1 bg-[var(--bg-primary)] border border-[var(--grid-border)]" role="group" aria-label="Sort dimensions">
            <span class="text-[10px] uppercase font-mono tracking-wider text-[var(--text-secondary)] px-1.5 font-semibold">Rank By:</span>
            <button id="sortBySjtBtn" class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'sjt' ? 'bg-[var(--text-primary)] text-white' : 'text-[var(--text-secondary)] hover:bg-[#e4e1dc]'} ${!hasSjt ? 'opacity-40 cursor-not-allowed' : ''}" ${!hasSjt ? 'disabled title="No SJT data"' : 'title="Rank by Written Situational Trade-offs"'}>
              Written (SJT) ${activeSortMode === 'sjt' ? '&darr;' : ''}
            </button>
            <button id="sortByGameBtn" class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'game' ? 'bg-[var(--text-primary)] text-white' : 'text-[var(--text-secondary)] hover:bg-[#e4e1dc]'} ${!hasGame ? 'opacity-40 cursor-not-allowed' : ''}" ${!hasGame ? 'disabled title="Game data pending"' : 'title="Rank by Practical Hands-On Game Performance"'}>
              Hands-On (Games) ${activeSortMode === 'game' ? '&darr;' : ''}
            </button>
            <button id="sortByDeltaBtn" class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'delta' ? 'bg-[var(--text-primary)] text-white' : 'text-[var(--text-secondary)] hover:bg-[#e4e1dc]'} ${!hasDelta ? 'opacity-40 cursor-not-allowed' : ''}" ${!hasDelta ? 'disabled title="Requires both SJT and Game data"' : 'title="Rank by Largest Difference Between Words and Actions"'}>
              Difference (&Delta;) ${activeSortMode === 'delta' ? '&darr;' : ''}
            </button>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <div class="inline-flex items-center gap-1 p-0.5 bg-[var(--bg-primary)] border border-[var(--grid-border)]" role="group" aria-label="Table density">
            <button id="densityComfortableBtn" class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors bg-[var(--text-primary)] text-white" title="Comfortable row padding">Comfortable</button>
            <button id="densityCompactBtn" class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors text-[var(--text-secondary)] hover:bg-[#e4e1dc]" title="Compact row padding">Compact</button>
          </div>
          <span class="text-xs uppercase tracking-wider text-[var(--text-secondary)]">Profile Completeness: <strong class="text-[var(--text-primary)]">${completeness}</strong></span>
        </div>
      </div>
      <div class="panel p-0 overflow-hidden mb-5">
        <div class="overflow-x-auto max-h-[600px]">
          <table id="dimensionTable" class="w-full text-left text-sm border-collapse research-responsive-table">
            <thead class="bg-[var(--bg-primary)] text-xs uppercase tracking-wider text-[var(--text-secondary)] select-none border-b border-[var(--grid-border)]">
              <tr>
                <th scope="col" class="p-3 text-center w-12 min-w-[48px] max-w-[48px] sticky-th bg-[var(--bg-primary)] sticky-col-rank sticky-th-corner">#</th>
                <th scope="col" class="p-3 sticky-th bg-[var(--bg-primary)] sticky-col-dim">Dimension &amp; Observed Context</th>
                <th scope="col" id="thSjt" class="p-3 text-center cursor-pointer hover:bg-[#eae6dc] transition-colors sticky-th bg-[var(--bg-primary)]" title="Click to rank by SJT" aria-sort="${activeSortMode === 'sjt' ? 'descending' : 'none'}" aria-label="Rank by Written Situational Trade-offs">SJT Rel <span id="thSjtArrow">${activeSortMode === 'sjt' ? '&darr;' : ''}</span></th>
                <th scope="col" id="thGame" class="p-3 text-center cursor-pointer hover:bg-[#eae6dc] transition-colors sticky-th bg-[var(--bg-primary)]" title="Click to rank by Game" aria-sort="${activeSortMode === 'game' ? 'descending' : 'none'}" aria-label="Rank by Practical Hands-On Game Performance">Game Rel <span id="thGameArrow">${activeSortMode === 'game' ? '&darr;' : ''}</span></th>
                 <th scope="col" class="p-3 text-center sticky-th bg-[var(--bg-primary)]">Core Coverage</th>
                <th scope="col" id="thDelta" class="p-3 text-center cursor-pointer hover:bg-[#eae6dc] transition-colors sticky-th bg-[var(--bg-primary)]" title="Click to rank by Delta" aria-sort="${activeSortMode === 'delta' ? 'descending' : 'none'}" aria-label="Rank by Largest Difference Between Words and Actions">Delta <span id="thDeltaArrow">${activeSortMode === 'delta' ? '&darr;' : ''}</span></th>
                <th scope="col" class="p-3 text-center sticky-th bg-[var(--bg-primary)]">Relationship</th>
                <th scope="col" class="p-3 text-center sticky-th bg-[var(--bg-primary)]">Confidence</th>
                <th scope="col" class="p-3 sticky-th bg-[var(--bg-primary)]">Interpretation</th>
              </tr>
            </thead>
            <tbody id="dimensionTableBody">
              ${renderDimensionRowsHtml(sortDimensions(activeSortMode), activeSortMode)}
            </tbody>
          </table>
        </div>
        <div class="bg-[var(--bg-primary)] border-t border-[var(--grid-border)] p-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <strong class="text-[var(--text-primary)]">Delta is the absolute difference between the candidate's SJT-relative evidence and Game-SJT-relative evidence for this dimension.</strong> Larger Delta indicates greater divergence and reduces evidence confidence. Delta is not a measure of honesty, reliability, or validity.
        </div>
      </div>
    </div>

    <details class="panel p-5 mb-6 text-xs" open>
      <summary class="font-semibold text-xs uppercase tracking-widest text-[var(--accent-gold-text)] cursor-pointer">3. Deterministic human-review guide</summary>
      <div class="mt-3 pt-3 border-t border-[var(--grid-border)] space-y-4 leading-relaxed">
        <p class="text-[var(--text-secondary)]">Interpretation version ${window.escapeHtml(deterministicInterpretation.interpretation_version || 'not available')}. Signed gap uses SJT relative minus GBA relative. Confidence labels describe current evidence sufficiency, not psychometric reliability.</p>
        <div>
          <h4 class="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Structured interview prompts</h4>
          <ul class="list-disc pl-5 space-y-1">${humanReviewHtml || '<li>No dimension-specific prompt is available until evidence is derived.</li>'}</ul>
        </div>
        <div>
          <h4 class="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Within-person profile</h4>
          ${profileSummaryHtml}
        </div>
        <div>
          <h4 class="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] font-semibold mb-1">Within-person cross-parameter observations</h4>
          ${pairObservationsHtml ? `<ul class="list-disc pl-5 space-y-1">${pairObservationsHtml}</ul>` : '<p class="text-[var(--text-secondary)] italic">Suppressed until both dimensions have full intended core-game coverage and usable cross-method evidence.</p>'}
          ${suppressedPairCount ? `<p class="mt-2 text-[var(--text-secondary)] italic">${suppressedPairCount} pair narratives are suppressed because of limited evidence or data-quality concerns.</p>` : ''}
        </div>
        <p class="text-[10px] text-[var(--text-secondary)] italic">These observations are not correlations, causal claims, personality types, role assignments, or cross-candidate rankings.</p>
      </div>
    </details>

    <div class="mb-6">
      <div class="flex justify-between items-baseline mb-3 flex-wrap gap-2">
        <h3 class="text-xs font-semibold tracking-widest uppercase text-[var(--accent-gold)]">4. Interactive Activity Behavioral Records</h3>
        <span class="text-xs text-[var(--text-secondary)]">${data.task_records_statement || 'Descriptive task counts; not a score.'}</span>
      </div>
      ${renderTaskTable(coreTasks, 'Core Battery', 'background:#eaf5ea; color:#1e6624; border:1px solid #bce0bc;')}
      ${renderTaskTable(bankTasks, 'Research Bank', 'background:#f0eeea; color:var(--text-secondary); border:1px solid var(--grid-border);')}
    </div>
    `;
    document.getElementById('backToRegistryBtn')?.addEventListener('click', () => loadSessionsList());
    document.getElementById('recomputeTelemetryBtn')?.addEventListener('click', () => loadSessionDetail(sessionId, true));
    document.getElementById('rescheduleBtn')?.addEventListener('click', () => openRescheduleModal(sessionId, applicant, booking));

    const updateTableSort = (newMode) => {
      activeSortMode = newMode;
      const tbody = document.getElementById('dimensionTableBody');
      if (tbody) {
        tbody.innerHTML = renderDimensionRowsHtml(sortDimensions(activeSortMode), activeSortMode);
      }
      const btnSjt = document.getElementById('sortBySjtBtn');
      const btnGame = document.getElementById('sortByGameBtn');
      const btnDelta = document.getElementById('sortByDeltaBtn');
      if (btnSjt && hasSjt) {
        btnSjt.className = `px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'sjt' ? 'bg-[var(--text-primary)] text-white' : 'text-stone-700 hover:bg-[#e4e1dc]'}`;
        btnSjt.innerHTML = `Written (SJT) ${activeSortMode === 'sjt' ? '&darr;' : ''}`;
      }
      if (btnGame && hasGame) {
        btnGame.className = `px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'game' ? 'bg-[var(--text-primary)] text-white' : 'text-stone-700 hover:bg-[#e4e1dc]'}`;
        btnGame.innerHTML = `Hands-On (Games) ${activeSortMode === 'game' ? '&darr;' : ''}`;
      }
      if (btnDelta && hasDelta) {
        btnDelta.className = `px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors ${activeSortMode === 'delta' ? 'bg-[var(--text-primary)] text-white' : 'text-stone-700 hover:bg-[#e4e1dc]'}`;
        btnDelta.innerHTML = `Difference (&Delta;) ${activeSortMode === 'delta' ? '&darr;' : ''}`;
      }
      const thSjtArrow = document.getElementById('thSjtArrow');
      const thGameArrow = document.getElementById('thGameArrow');
      const thDeltaArrow = document.getElementById('thDeltaArrow');
      if (thSjtArrow) thSjtArrow.innerHTML = activeSortMode === 'sjt' ? '&darr;' : '';
      if (thGameArrow) thGameArrow.innerHTML = activeSortMode === 'game' ? '&darr;' : '';
      if (thDeltaArrow) thDeltaArrow.innerHTML = activeSortMode === 'delta' ? '&darr;' : '';

      const thSjt = document.getElementById('thSjt');
      const thGame = document.getElementById('thGame');
      const thDelta = document.getElementById('thDelta');
      if (thSjt) thSjt.setAttribute('aria-sort', activeSortMode === 'sjt' ? 'descending' : 'none');
      if (thGame) thGame.setAttribute('aria-sort', activeSortMode === 'game' ? 'descending' : 'none');
      if (thDelta) thDelta.setAttribute('aria-sort', activeSortMode === 'delta' ? 'descending' : 'none');
    };

    if (hasSjt) {
      document.getElementById('sortBySjtBtn')?.addEventListener('click', () => updateTableSort('sjt'));
      document.getElementById('thSjt')?.addEventListener('click', () => updateTableSort('sjt'));
    }
    if (hasGame) {
      document.getElementById('sortByGameBtn')?.addEventListener('click', () => updateTableSort('game'));
      document.getElementById('thGame')?.addEventListener('click', () => updateTableSort('game'));
    }
    if (hasDelta) {
      document.getElementById('sortByDeltaBtn')?.addEventListener('click', () => updateTableSort('delta'));
      document.getElementById('thDelta')?.addEventListener('click', () => updateTableSort('delta'));
    }

    const dimTable = document.getElementById('dimensionTable');
    const btnComfortable = document.getElementById('densityComfortableBtn');
    const btnCompact = document.getElementById('densityCompactBtn');

    btnComfortable?.addEventListener('click', () => {
      dimTable?.classList.remove('compact-table');
      btnComfortable.className = 'px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors bg-[var(--text-primary)] text-white';
      btnCompact.className = 'px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors text-stone-700 hover:bg-[#e4e1dc]';
    });

    btnCompact?.addEventListener('click', () => {
      dimTable?.classList.add('compact-table');
      btnCompact.className = 'px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors bg-[var(--text-primary)] text-white';
      btnComfortable.className = 'px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider transition-colors text-stone-700 hover:bg-[#e4e1dc]';
    });

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    console.error('Failed to load applicant dossier:', err);
    container.innerHTML = `
    <div class="mb-4">
      <button id="backToRegistryErrBtn" class="text-xs uppercase tracking-widest text-[var(--text-secondary)] hover:text-[var(--accent-gold)] font-medium transition-colors">&larr; Back to Registry</button>
    </div>
    <div class="panel p-8 text-center space-y-4">
      <div class="text-[var(--accent-red-text)] font-semibold">Unable to load applicant dossier</div>
      <div class="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">An error occurred while compiling the evidence record. You can attempt to reload or trigger an opt-in telemetry recalculation.</div>
      <div class="flex justify-center gap-3 pt-2">
        <button id="retryDossierBtn" class="action-btn" style="padding: 0.5rem 1.2rem; font-size: 10px; letter-spacing: 1.5px;">Retry</button>
        <button id="recomputeDossierBtn" class="action-btn gold" style="padding: 0.5rem 1.2rem; font-size: 10px; letter-spacing: 1.5px;" title="Re-extracts and re-scores behavioral game telemetry from scratch (opt-in recalculation)">Re-analyze Telemetry</button>
      </div>
    </div>
    `;
    document.getElementById('backToRegistryErrBtn')?.addEventListener('click', () => loadSessionsList());
    document.getElementById('retryDossierBtn')?.addEventListener('click', () => loadSessionDetail(sessionId, false));
    document.getElementById('recomputeDossierBtn')?.addEventListener('click', () => loadSessionDetail(sessionId, true));
  }
}

window.loadSessionsList = loadSessionsList;
window.loadSessionDetail = loadSessionDetail;

async function openInterviewSettingsModal() {
  const apiBase = (window.ALFAAZ_API_URL !== undefined && window.ALFAAZ_API_URL !== null) ? window.ALFAAZ_API_URL : '';
  const token = localStorage.getItem('alfaaz_token');
  
  let modal = document.getElementById('interviewSettingsModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'interviewSettingsModal';
    document.body.appendChild(modal);
  }
  
  modal.className = 'fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="panel max-w-lg w-full p-6 space-y-4 shadow-2xl">
      <div class="flex justify-between items-center border-b border-[var(--grid-border)] pb-3">
        <h3 class="font-serif text-lg text-[var(--text-primary)]">Interview Schedule &amp; Working Hours</h3>
        <button id="closeSettingsModalBtn" class="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xl">&times;</button>
      </div>
      <div id="settingsModalBody" class="space-y-4 text-xs">
        <div class="text-stone-500">Loading current configuration...</div>
      </div>
    </div>
  `;

  document.getElementById('closeSettingsModalBtn')?.addEventListener('click', () => modal.remove());

  try {
    const resp = await window.globalApiFetch('/recruit/research/interview-settings');
    const data = await resp.json();
    const currentSlots = (data.slots || []).join(', ');
    const skipDays = data.skip_days || ['Sunday'];
    const daysList = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    const bodyEl = document.getElementById('settingsModalBody');
    bodyEl.innerHTML = `
      <div>
        <label class="block font-semibold uppercase tracking-wider text-[11px] text-[var(--text-primary)] mb-1">
          Available Time Slots (Comma-separated)
        </label>
        <p class="text-[11px] text-stone-500 mb-2">Candidates will be offered these time windows on active interview days (e.g. 11:00 AM, 03:00 PM, 05:30 PM, 07:00 PM).</p>
        <input type="text" id="settingsSlotsInput" value="${window.escapeHtml(currentSlots)}" class="w-full p-2 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs font-mono focus:outline-none focus:border-[var(--accent-gold)]" placeholder="11:00 AM, 03:00 PM, 05:30 PM, 07:00 PM" />
      </div>

      <div>
        <label class="block font-semibold uppercase tracking-wider text-[11px] text-[var(--text-primary)] mb-1">
          Days Off / Excluded Days
        </label>
        <p class="text-[11px] text-stone-500 mb-2">Slots will not be generated for designated off-days.</p>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          ${daysList.map(d => `
            <label class="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" name="skipDayCheck" value="${d}" ${skipDays.includes(d) ? 'checked' : ''} class="accent-[var(--accent-gold)]" />
              <span>${d}</span>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="pt-3 border-t border-[var(--grid-border)] space-y-1.5">
        <label class="block font-semibold uppercase tracking-wider text-[11px] text-[var(--text-primary)]">
          Make.com Webhook Test & Data Detection
        </label>
        <p class="text-[11px] text-stone-500">
          Click &ldquo;Detect new values&rdquo; in Make.com, then click below to transmit the standard <code>to</code>, <code>subject</code>, and <code>text</code> payload.
        </p>
        <div class="flex items-center gap-2">
          <input type="text" id="customWebhookUrlInput" placeholder="Optional: Paste Webhook URL if not configured in Render" class="flex-grow p-1.5 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs font-mono focus:outline-none focus:border-[var(--accent-gold)]" />
          <button type="button" id="sendTestWebhookBtn" class="action-btn gold" style="padding: 0.4rem 0.8rem; font-size: 10px; letter-spacing: 1px; min-height: 32px; white-space: nowrap;">
            📡 Send Test Payload
          </button>
        </div>
        <div id="testWebhookFeedback" class="text-[11px] hidden"></div>
      </div>

      <div id="settingsFeedback" class="text-[11px] hidden"></div>

      <div class="pt-3 border-t border-[var(--grid-border)] flex justify-end gap-2">
        <button id="cancelSettingsBtn" class="action-btn gold" style="padding: 0.45rem 1rem; font-size: 10px; letter-spacing: 1px;">Cancel</button>
        <button id="saveSettingsBtn" class="action-btn" style="padding: 0.45rem 1.2rem; font-size: 10px; letter-spacing: 1px;">
          Save Schedule
        </button>
      </div>
    `;

    document.getElementById('sendTestWebhookBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('sendTestWebhookBtn');
      const feedback = document.getElementById('testWebhookFeedback');
      const customUrl = document.getElementById('customWebhookUrlInput')?.value.trim();

      btn.disabled = true;
      btn.innerText = 'Sending...';
      feedback.className = 'text-[11px] text-stone-500 block';
      feedback.innerText = 'Transmitting sample payload to Make.com...';

      try {
        const testResp = await window.globalApiFetch('/recruit/research/webhook-test', {
          method: 'POST',
          body: JSON.stringify({ webhook_url: customUrl || undefined })
        });

        const testData = await testResp.json();
        if (!testResp.ok) {
          throw new Error(testData.detail || 'Webhook test failed');
        }

        feedback.className = 'text-[11px] text-emerald-700 block font-medium';
        feedback.innerText = `✓ Test payload sent successfully (HTTP ${testData.response_status})! Make.com should now display 'Successfully determined'.`;
        btn.disabled = false;
        btn.innerText = '📡 Send Test Payload';
      } catch (err) {
        feedback.className = 'text-[11px] text-red-600 block';
        feedback.innerText = `Error: ${err.message}`;
        btn.disabled = false;
        btn.innerText = '📡 Send Test Payload';
      }
    });

    document.getElementById('cancelSettingsBtn')?.addEventListener('click', () => modal.remove());
    document.getElementById('saveSettingsBtn')?.addEventListener('click', async () => {
      const saveBtn = document.getElementById('saveSettingsBtn');
      const feedback = document.getElementById('settingsFeedback');
      const rawSlots = document.getElementById('settingsSlotsInput').value;
      const slots = rawSlots.split(',').map(s => s.trim()).filter(Boolean);
      if (slots.length === 0) {
        feedback.className = 'text-[11px] text-red-600 block';
        feedback.innerText = 'Please enter at least one time slot.';
        return;
      }
      const checkedDays = Array.from(document.querySelectorAll('input[name="skipDayCheck"]:checked')).map(cb => cb.value);

      saveBtn.disabled = true;
      saveBtn.innerText = 'Saving...';

      try {
        const updateResp = await window.globalApiFetch('/recruit/research/interview-settings', {
          method: 'POST',
          body: JSON.stringify({ slots, skip_days: checkedDays })
        });
        if (!updateResp.ok) throw new Error('Failed to save settings');
        feedback.className = 'text-[11px] text-emerald-700 block font-medium';
        feedback.innerText = 'Interview schedule updated successfully!';
        setTimeout(() => modal.remove(), 1200);
      } catch (e) {
        feedback.className = 'text-[11px] text-red-600 block';
        feedback.innerText = `Error: ${e.message}`;
        saveBtn.disabled = false;
        saveBtn.innerText = 'Save Schedule';
      }
    });

  } catch (err) {
    document.getElementById('settingsModalBody').innerHTML = `<div class="text-red-600">Failed to load interview settings: ${err.message}</div>`;
  }
}

async function openRescheduleModal(sessionId, applicant, currentBooking) {
  const apiBase = (window.ALFAAZ_API_URL !== undefined && window.ALFAAZ_API_URL !== null) ? window.ALFAAZ_API_URL : '';
  const token = localStorage.getItem('alfaaz_token');
  
  let modal = document.getElementById('rescheduleModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'rescheduleModal';
    document.body.appendChild(modal);
  }
  
  modal.className = 'fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4';
  modal.innerHTML = `
    <div class="panel max-w-lg w-full p-6 space-y-4 shadow-2xl">
      <div class="flex justify-between items-center border-b border-[var(--grid-border)] pb-3">
        <div>
          <h3 class="font-serif text-lg text-[var(--text-primary)]">Change / Reschedule Interview</h3>
          <div class="text-xs text-[var(--text-secondary)]">${window.escapeHtml(applicant.full_name || 'Candidate')} &middot; ${window.escapeHtml(applicant.email || '')}</div>
        </div>
        <button id="closeRescheduleModalBtn" class="text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xl">&times;</button>
      </div>

      <div id="rescheduleModalBody" class="space-y-4 text-xs">
        <div class="text-stone-500">Loading open slots...</div>
      </div>
    </div>
  `;

  document.getElementById('closeRescheduleModalBtn')?.addEventListener('click', () => modal.remove());

  try {
    const resp = await window.globalApiFetch('/recruit/interview-slots');
    const slotsData = await resp.json();
    const days = slotsData.days || [];

    const availableOptions = [];
    days.forEach(d => {
      (d.times || []).forEach(t => {
        availableOptions.push({
          date: d.date,
          time: t,
          display: `${d.date_label} at ${t} IST`,
          fullDisplay: `${d.full_date_label} at ${t} IST`
        });
      });
    });

    const currentDisplay = currentBooking ? (currentBooking.slot_display || `${currentBooking.slot_date} at ${currentBooking.slot_time}`) : 'None assigned';

    const bodyEl = document.getElementById('rescheduleModalBody');
    bodyEl.innerHTML = `
      <div class="p-3 bg-[var(--bg-primary)] border border-[var(--grid-border)]">
        <span class="data-label text-[10px] uppercase tracking-wider text-[var(--text-secondary)] block mb-1">Current Interview Slot</span>
        <span class="text-sm font-serif text-[var(--text-primary)] font-medium">${window.escapeHtml(currentDisplay)}</span>
      </div>

      <div class="space-y-2">
        <label class="block font-semibold uppercase tracking-wider text-[11px] text-[var(--text-primary)]">
          Option 1: Choose from Open System Slots
        </label>
        <select id="openSlotSelect" class="w-full p-2 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--accent-gold)]">
          <option value="">-- Choose an available slot --</option>
          ${availableOptions.map(o => `
            <option value="${o.date}|${o.time}|${o.display}">${o.fullDisplay}</option>
          `).join('')}
        </select>
      </div>

      <div class="relative flex py-1 items-center">
        <div class="flex-grow border-t border-[var(--grid-border)]"></div>
        <span class="flex-shrink mx-2 text-[10px] uppercase tracking-wider text-stone-400">or specify custom timing</span>
        <div class="flex-grow border-t border-[var(--grid-border)]"></div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block font-semibold uppercase tracking-wider text-[10px] text-stone-600 mb-1">Custom Date</label>
          <input type="date" id="customDateInput" class="w-full p-2 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--accent-gold)]" />
        </div>
        <div>
          <label class="block font-semibold uppercase tracking-wider text-[10px] text-stone-600 mb-1">Custom Time (e.g. 04:00 PM IST)</label>
          <input type="text" id="customTimeInput" placeholder="04:00 PM IST" class="w-full p-2 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--accent-gold)]" />
        </div>
      </div>

      <div>
        <label class="block font-semibold uppercase tracking-wider text-[10px] text-stone-600 mb-1">Recruiter Notes (Optional)</label>
        <input type="text" id="rescheduleNotesInput" placeholder="e.g. Candidate requested evening call" class="w-full p-2 border border-[var(--grid-border)] bg-[var(--bg-primary)] text-[var(--text-primary)] text-xs focus:outline-none focus:border-[var(--accent-gold)]" />
      </div>

      <div id="rescheduleFeedback" class="text-[11px] hidden"></div>

      <div class="pt-3 border-t border-[var(--grid-border)] flex justify-end gap-2">
        <button id="cancelRescheduleBtn" class="action-btn gold" style="padding: 0.45rem 1rem; font-size: 10px; letter-spacing: 1px;">Cancel</button>
        <button id="confirmRescheduleBtn" class="action-btn" style="padding: 0.45rem 1.2rem; font-size: 10px; letter-spacing: 1px;">
          Confirm Reschedule
        </button>
      </div>
    `;

    document.getElementById('cancelRescheduleBtn')?.addEventListener('click', () => modal.remove());
    document.getElementById('confirmRescheduleBtn')?.addEventListener('click', async () => {
      const confirmBtn = document.getElementById('confirmRescheduleBtn');
      const feedback = document.getElementById('rescheduleFeedback');
      const selectedVal = document.getElementById('openSlotSelect').value;
      const customDate = document.getElementById('customDateInput').value;
      const customTime = document.getElementById('customTimeInput').value;
      const notes = document.getElementById('rescheduleNotesInput').value;

      let slotDate, slotTime, slotDisplay;

      if (selectedVal) {
        const parts = selectedVal.split('|');
        slotDate = parts[0];
        slotTime = parts[1];
        slotDisplay = parts[2];
      } else if (customDate && customTime) {
        slotDate = customDate;
        slotTime = customTime.trim();
        slotDisplay = `${customDate} at ${customTime}`;
      } else {
        feedback.className = 'text-[11px] text-red-600 block';
        feedback.innerText = 'Please choose an available slot or enter a custom date and time.';
        return;
      }

      confirmBtn.disabled = true;
      confirmBtn.innerText = 'Updating...';

      try {
        const resp = await window.globalApiFetch(`/recruit/research/sessions/${sessionId}/reschedule`, {
          method: 'POST',
          body: JSON.stringify({
            slot_date: slotDate,
            slot_time: slotTime,
            slot_display: slotDisplay,
            notes: notes || undefined
          })
        });

        if (!resp.ok) {
          const errData = await resp.json();
          throw new Error(errData.detail || 'Failed to reschedule');
        }

        const resJson = await resp.json();
        feedback.className = 'text-[11px] text-emerald-700 block font-medium';
        feedback.innerText = 'Interview rescheduled successfully! Updating dossier...';

        setTimeout(async () => {
          modal.remove();
          await loadSessionDetail(sessionId);
          if (resJson.whatsapp_notify_url) {
            const rawPhone = applicant.phone_or_contact || '';
            const cleanPhone = rawPhone.replace(/[^0-9]/g, '');
            if (cleanPhone) {
              const openWa = confirm(`Interview updated to: ${slotDisplay}\n\nWould you like to open WhatsApp now to send the candidate the updated timing?`);
              if (openWa) {
                window.open(resJson.whatsapp_notify_url, '_blank');
              }
            }
          }
        }, 800);

      } catch (err) {
        feedback.className = 'text-[11px] text-red-600 block';
        feedback.innerText = `Error: ${err.message}`;
        confirmBtn.disabled = false;
        confirmBtn.innerText = 'Confirm Reschedule';
      }
    });

  } catch (err) {
    document.getElementById('rescheduleModalBody').innerHTML = `<div class="text-red-600">Failed to load open interview slots: ${err.message}</div>`;
  }
}

