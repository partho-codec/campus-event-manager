/**
 * Campus Event Manager — Vanilla JS Frontend
 * Connects to all 5 backend modules via Fetch API.
 */

const state = {
  token: localStorage.getItem('cem_token') || null,
  user: JSON.parse(localStorage.getItem('cem_user') || 'null'),
  events: [],
  venues: [],
  myRsvps: [],
  notifications: [],
  authMode: 'login',
};

// -------------------- API Helper --------------------

async function apiRequest(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// -------------------- Auth UI & Actions (Module 1) --------------------

function saveSession(user, token) {
  state.user = user;
  state.token = token;
  localStorage.setItem('cem_user', JSON.stringify(user));
  localStorage.setItem('cem_token', token);
  renderAuthState();
}

function clearSession() {
  state.user = null;
  state.token = null;
  state.myRsvps = [];
  localStorage.removeItem('cem_user');
  localStorage.removeItem('cem_token');
  renderAuthState();
}

function isAdmin() {
  return Boolean(state.user && state.user.role === 'admin');
}

function renderAuthState() {
  const controls = document.getElementById('auth-controls');
  const createEventBtn = document.getElementById('create-event-btn');
  const adminVenueCard = document.getElementById('admin-venue-card');
  const adminAnnouncementCard = document.getElementById('admin-announcement-card');
  const statRole = document.getElementById('stat-role');

  if (state.user) {
    controls.innerHTML = `
      <span class="user-pill">${escapeHtml(state.user.name)} (${escapeHtml(state.user.role.toUpperCase())})</span>
      <button id="logout-btn" class="btn btn-outline btn-sm">Logout</button>
    `;
    document.getElementById('logout-btn').addEventListener('click', () => {
      clearSession();
      loadAllData();
      showToast('Logged out successfully.');
    });
    statRole.textContent = state.user.role.toUpperCase();
  } else {
    controls.innerHTML = `
      <button id="open-login-btn" class="btn btn-outline">Login</button>
      <button id="open-register-btn" class="btn btn-primary">Register</button>
    `;
    document.getElementById('open-login-btn').addEventListener('click', () => openAuthModal('login'));
    document.getElementById('open-register-btn').addEventListener('click', () => openAuthModal('register'));
    statRole.textContent = 'Guest';
  }

  createEventBtn.classList.toggle('hidden', !isAdmin());
  adminVenueCard.classList.toggle('hidden', !isAdmin());
  adminAnnouncementCard.classList.toggle('hidden', !isAdmin());
}

function openAuthModal(mode = 'login') {
  state.authMode = mode;
  document.getElementById('auth-modal-title').textContent = mode === 'login' ? 'Login' : 'Register Account';
  document.getElementById('auth-submit-btn').textContent = mode === 'login' ? 'Sign In' : 'Create Account';
  document.getElementById('auth-name-group').classList.toggle('hidden', mode === 'login');
  document.getElementById('auth-role-group').classList.toggle('hidden', mode === 'login');
  document.getElementById('auth-name').required = mode === 'register';

  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authMode === mode);
  });

  document.getElementById('auth-modal').classList.remove('hidden');
}

// -------------------- Data Loading --------------------

async function loadEvents() {
  const search = document.getElementById('event-search').value.trim();
  const type = document.getElementById('event-type-filter').value;
  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (type) params.set('type', type);
  const query = params.toString() ? `?${params.toString()}` : '';

  const { events } = await apiRequest(`/api/events${query}`);
  state.events = events;
  document.getElementById('stat-events').textContent = events.length;
  renderEvents();
}

async function loadVenues() {
  const { venues } = await apiRequest('/api/venues');
  state.venues = venues;
  document.getElementById('stat-venues').textContent = venues.length;
  renderVenues();
  populateVenueSelect();
}

async function loadMyRsvps() {
  if (!state.token) {
    state.myRsvps = [];
    renderMyRsvps();
    return;
  }
  try {
    const { registrations } = await apiRequest('/api/rsvps/my');
    state.myRsvps = registrations;
  } catch {
    state.myRsvps = [];
  }
  renderMyRsvps();
}

async function loadNotifications() {
  const { notifications } = await apiRequest('/api/notifications');
  state.notifications = notifications;
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const badge = document.getElementById('unread-badge');
  badge.textContent = unreadCount;
  badge.classList.toggle('hidden', unreadCount === 0);
  document.getElementById('stat-notifications').textContent = unreadCount;
  renderNotifications();
}

async function loadAllData() {
  try {
    await Promise.all([loadVenues(), loadMyRsvps(), loadNotifications()]);
    await loadEvents();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------- Renderers --------------------

function renderEvents() {
  const container = document.getElementById('events-list');
  if (!state.events.length) {
    container.innerHTML = '<p class="muted">No matching campus events found.</p>';
    return;
  }

  const myEventIds = new Set(state.myRsvps.map((r) => r.event_id));

  container.innerHTML = state.events
    .map((ev) => {
      const badgeColor = (ev.metadata && ev.metadata.badgeColor) || '#2563eb';
      const isFull = ev.seats_remaining <= 0;
      const isRegistered = myEventIds.has(ev.id);
      const percentFilled = Math.min(100, Math.round((ev.registered_count / ev.seat_limit) * 100));

      const chips = [];
      if (ev.metadata && ev.metadata.certificateProvided) chips.push('Certificate Provided');
      if (ev.metadata && ev.metadata.qaSessionIncluded) chips.push('Q&A Session');
      if (ev.metadata && ev.metadata.stageRequired) chips.push('Stage Program');

      let rsvpButton = '';
      if (state.user) {
        if (isRegistered) {
          rsvpButton = `<button class="btn btn-outline btn-sm" data-cancel-rsvp="${ev.id}">Cancel RSVP</button>`;
        } else if (isFull) {
          rsvpButton = `<button class="btn btn-outline btn-sm" disabled>Event Full</button>`;
        } else {
          rsvpButton = `<button class="btn btn-success btn-sm" data-rsvp-event="${ev.id}">RSVP Now</button>`;
        }
      } else {
        rsvpButton = `<button class="btn btn-outline btn-sm" data-login-prompt="true">Login to RSVP</button>`;
      }

      const adminButtons = isAdmin()
        ? `
          <button class="btn btn-outline btn-sm" data-view-attendees="${ev.id}">Attendees</button>
          <button class="btn btn-outline btn-sm" data-edit-event="${ev.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-delete-event="${ev.id}">Delete</button>
        `
        : '';

      return `
        <article class="card event-card" data-event-id="${ev.id}">
          <div class="event-card-top">
            <span class="type-badge" style="background:${escapeHtml(badgeColor)}">${escapeHtml(ev.type)}</span>
            <span class="seat-badge ${isFull ? 'full' : ''}">
              ${isFull ? 'FULL' : `${ev.seats_remaining} seats left`}
            </span>
          </div>
          <h3>${escapeHtml(ev.title)}</h3>
          <p class="muted small">${escapeHtml(ev.description)}</p>
          <div class="event-meta">
            <span>📅 <strong>${escapeHtml(ev.event_date)}</strong> • ${escapeHtml(ev.start_time)} – ${escapeHtml(ev.end_time)}</span>
            <span>📍 ${ev.venue_name ? `${escapeHtml(ev.venue_name)} (${escapeHtml(ev.venue_location)})` : 'Venue TBA'}</span>
            <span>🎟️ Registered: ${ev.registered_count} / ${ev.seat_limit}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${percentFilled}%"></div>
          </div>
          ${chips.length ? `<div class="chip-row">${chips.map((c) => `<span class="chip">${escapeHtml(c)}</span>`).join('')}</div>` : ''}
          <div class="card-actions">
            ${rsvpButton}
            ${adminButtons}
          </div>
        </article>
      `;
    })
    .join('');
}

function renderMyRsvps() {
  const container = document.getElementById('rsvps-list');
  if (!state.user) {
    container.innerHTML = '<p class="muted">Please log in to view and manage your event registrations.</p>';
    return;
  }
  if (!state.myRsvps.length) {
    container.innerHTML = '<p class="muted">You have not registered for any campus events yet.</p>';
    return;
  }

  container.innerHTML = state.myRsvps
    .map(
      (r) => `
      <article class="card">
        <div class="event-card-top">
          <span class="type-badge" style="background:#059669">${escapeHtml(r.type)}</span>
          <span class="seat-badge">Confirmed</span>
        </div>
        <h3>${escapeHtml(r.title)}</h3>
        <div class="event-meta">
          <span>📅 ${escapeHtml(r.event_date)} • ${escapeHtml(r.start_time)} – ${escapeHtml(r.end_time)}</span>
          <span>📍 ${r.venue_name ? `${escapeHtml(r.venue_name)} (${escapeHtml(r.venue_location)})` : 'Venue TBA'}</span>
        </div>
        <div class="card-actions">
          <button class="btn btn-danger btn-sm" data-cancel-rsvp="${r.event_id}">Cancel RSVP</button>
        </div>
      </article>
    `
    )
    .join('');
}

function renderVenues() {
  const container = document.getElementById('venues-list');
  if (!state.venues.length) {
    container.innerHTML = '<p class="muted">No venues configured yet.</p>';
    return;
  }

  container.innerHTML = state.venues
    .map(
      (v) => `
      <article class="card">
        <div class="event-card-top">
          <h3>${escapeHtml(v.name)}</h3>
          <span class="seat-badge">Cap: ${v.capacity}</span>
        </div>
        <div class="event-meta">
          <span>📍 ${escapeHtml(v.location)}</span>
          <span>🛠️ Resources: ${escapeHtml(v.resources || 'Standard setup')}</span>
        </div>
        ${
          isAdmin()
            ? `<div class="card-actions">
                <button class="btn btn-danger btn-sm" data-delete-venue="${v.id}">Delete Venue</button>
              </div>`
            : ''
        }
      </article>
    `
    )
    .join('');
}

function populateVenueSelect(selectedId = '') {
  const select = document.getElementById('event-venue-id');
  select.innerHTML =
    '<option value="">-- No Venue Assigned --</option>' +
    state.venues
      .map(
        (v) =>
          `<option value="${v.id}" ${String(v.id) === String(selectedId) ? 'selected' : ''}>${escapeHtml(
            v.name
          )} (Capacity: ${v.capacity})</option>`
      )
      .join('');
}

function renderNotifications() {
  const container = document.getElementById('notifications-list');
  if (!state.notifications.length) {
    container.innerHTML = '<p class="muted">No notifications yet.</p>';
    return;
  }

  container.innerHTML = state.notifications
    .map(
      (n) => `
      <div class="notification-item ${n.is_read ? 'read' : ''}">
        <div>
          <div class="notif-type">${escapeHtml(n.type.replace(/_/g, ' '))}</div>
          <strong>${escapeHtml(n.title)}</strong>
          <p class="small muted">${escapeHtml(n.message)}</p>
          <span class="small muted">${escapeHtml(n.created_at)}</span>
        </div>
        ${
          !n.is_read
            ? `<button class="btn btn-outline btn-sm" data-read-notif="${n.id}">Mark Read</button>`
            : '<span class="small muted">Read</span>'
        }
      </div>
    `
    )
    .join('');
}

// -------------------- Event Modal Helpers --------------------

function openEventModal(eventToEdit = null) {
  const titleEl = document.getElementById('event-modal-title');
  const form = document.getElementById('event-form');
  form.reset();

  if (eventToEdit) {
    titleEl.textContent = 'Edit Campus Event';
    document.getElementById('event-id').value = eventToEdit.id;
    document.getElementById('event-title').value = eventToEdit.title;
    document.getElementById('event-type').value = eventToEdit.type;
    document.getElementById('event-description').value = eventToEdit.description;
    document.getElementById('event-date').value = eventToEdit.event_date;
    document.getElementById('event-start-time').value = eventToEdit.start_time;
    document.getElementById('event-end-time').value = eventToEdit.end_time;
    document.getElementById('event-seat-limit').value = eventToEdit.seat_limit;
    populateVenueSelect(eventToEdit.venue_id || '');
  } else {
    titleEl.textContent = 'Create Campus Event';
    document.getElementById('event-id').value = '';
    document.getElementById('event-date').value = '2026-12-20';
    document.getElementById('event-start-time').value = '10:00';
    document.getElementById('event-end-time').value = '12:00';
    document.getElementById('event-seat-limit').value = 30;
    populateVenueSelect('');
  }

  document.getElementById('event-modal').classList.remove('hidden');
}

async function openAttendeesModal(eventId) {
  try {
    const data = await apiRequest(`/api/rsvps/event/${eventId}`);
    document.getElementById('attendees-modal-title').textContent = `Attendees: ${data.event.title}`;
    const body = document.getElementById('attendees-body');
    if (!data.attendees.length) {
      body.innerHTML = `<p class="muted">No students have registered yet (${data.seats_remaining} seats remaining).</p>`;
    } else {
      body.innerHTML = `
        <p class="small muted" style="margin-bottom:0.75rem;">
          Registered: <strong>${data.total_registered}</strong> / ${data.event.seat_limit}
          (${data.seats_remaining} left)
        </p>
        <ul style="list-style:none;display:flex;flex-direction:column;gap:0.5rem;">
          ${data.attendees
            .map(
              (a) =>
                `<li style="padding:0.5rem;border:1px solid #e5e7eb;border-radius:8px;">
                  <strong>${escapeHtml(a.name)}</strong> (${escapeHtml(a.role)})<br/>
                  <span class="small muted">${escapeHtml(a.email)}</span>
                </li>`
            )
            .join('')}
        </ul>
      `;
    }
    document.getElementById('attendees-modal').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// -------------------- Event Listeners --------------------

function bindEvents() {
  // Primary tabs
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // Modal close buttons
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeModal).classList.add('hidden');
    });
  });

  // Auth modal tabs & demo buttons
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.addEventListener('click', () => openAuthModal(btn.dataset.authMode));
  });

  document.getElementById('demo-admin-btn').addEventListener('click', () => {
    openAuthModal('login');
    document.getElementById('auth-email').value = 'admin@campus.edu';
    document.getElementById('auth-password').value = 'password123';
  });

  document.getElementById('demo-student-btn').addEventListener('click', () => {
    openAuthModal('login');
    document.getElementById('auth-email').value = 'student@campus.edu';
    document.getElementById('auth-password').value = 'password123';
  });

  // Auth submit
  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    try {
      let data;
      if (state.authMode === 'register') {
        const name = document.getElementById('auth-name').value.trim();
        const role = document.getElementById('auth-role').value;
        data = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, role }),
        });
        showToast('Account registered successfully!', 'success');
      } else {
        data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        showToast(`Welcome back, ${data.user.name}!`, 'success');
      }
      saveSession(data.user, data.token);
      document.getElementById('auth-modal').classList.add('hidden');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Filters & Create Event
  document.getElementById('event-search').addEventListener('input', () => loadEvents());
  document.getElementById('event-type-filter').addEventListener('change', () => loadEvents());
  document.getElementById('refresh-events-btn').addEventListener('click', () => loadAllData());
  document.getElementById('create-event-btn').addEventListener('click', () => openEventModal(null));

  // Event Create / Update submit
  document.getElementById('event-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const eventId = document.getElementById('event-id').value;
    const venueVal = document.getElementById('event-venue-id').value;
    const payload = {
      title: document.getElementById('event-title').value.trim(),
      type: document.getElementById('event-type').value,
      description: document.getElementById('event-description').value.trim(),
      event_date: document.getElementById('event-date').value,
      start_time: document.getElementById('event-start-time').value,
      end_time: document.getElementById('event-end-time').value,
      seat_limit: Number(document.getElementById('event-seat-limit').value),
      venue_id: venueVal ? Number(venueVal) : null,
    };

    try {
      if (eventId) {
        await apiRequest(`/api/events/${eventId}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Event updated and notification broadcasted!', 'success');
      } else {
        await apiRequest('/api/events', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Event created and notification broadcasted!', 'success');
      }
      document.getElementById('event-modal').classList.add('hidden');
      await loadAllData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Venue availability checker
  document.getElementById('availability-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const event_date = document.getElementById('avail-date').value;
    const start_time = document.getElementById('avail-start').value;
    const end_time = document.getElementById('avail-end').value;
    const resultEl = document.getElementById('availability-result');

    try {
      const { venues } = await apiRequest(
        `/api/venues/available?event_date=${encodeURIComponent(event_date)}&start_time=${encodeURIComponent(
          start_time
        )}&end_time=${encodeURIComponent(end_time)}`
      );
      if (!venues.length) {
        resultEl.innerHTML = '<p style="color:#dc2626;">All venues are booked for this time slot.</p>';
      } else {
        resultEl.innerHTML = `
          <p style="color:#059669;font-weight:600;margin-bottom:0.35rem;">Available Venues (${venues.length}):</p>
          <ul style="padding-left:1.2rem;">
            ${venues.map((v) => `<li>${escapeHtml(v.name)} — Cap: ${v.capacity} (${escapeHtml(v.location)})</li>`).join('')}
          </ul>
        `;
      }
    } catch (err) {
      resultEl.innerHTML = `<p style="color:#dc2626;">${escapeHtml(err.message)}</p>`;
    }
  });

  // Create venue (Admin)
  document.getElementById('create-venue-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/venues', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('venue-name').value.trim(),
          location: document.getElementById('venue-location').value.trim(),
          capacity: Number(document.getElementById('venue-capacity').value),
          resources: document.getElementById('venue-resources').value.trim(),
        }),
      });
      e.target.reset();
      showToast('Venue added successfully!', 'success');
      await loadVenues();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Publish Announcement (Admin)
  document.getElementById('announcement-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/notifications', {
        method: 'POST',
        body: JSON.stringify({
          title: document.getElementById('ann-title').value.trim(),
          message: document.getElementById('ann-message').value.trim(),
        }),
      });
      e.target.reset();
      showToast('Announcement published!', 'success');
      await loadNotifications();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Mark all notifications read
  document.getElementById('mark-all-read-btn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      await loadNotifications();
      showToast('All notifications marked as read.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Delegated click handlers for dynamic buttons
  document.addEventListener('click', async (e) => {
    const rsvpBtn = e.target.closest('[data-rsvp-event]');
    if (rsvpBtn) {
      try {
        await apiRequest('/api/rsvps', {
          method: 'POST',
          body: JSON.stringify({ event_id: Number(rsvpBtn.dataset.rsvpEvent) }),
        });
        showToast('RSVP confirmed!', 'success');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const cancelRsvpBtn = e.target.closest('[data-cancel-rsvp]');
    if (cancelRsvpBtn) {
      try {
        await apiRequest(`/api/rsvps/${cancelRsvpBtn.dataset.cancelRsvp}`, { method: 'DELETE' });
        showToast('RSVP cancelled.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    if (e.target.closest('[data-login-prompt]')) {
      openAuthModal('login');
      return;
    }

    const editBtn = e.target.closest('[data-edit-event]');
    if (editBtn) {
      const ev = state.events.find((item) => item.id === Number(editBtn.dataset.editEvent));
      if (ev) openEventModal(ev);
      return;
    }

    const deleteEventBtn = e.target.closest('[data-delete-event]');
    if (deleteEventBtn) {
      try {
        await apiRequest(`/api/events/${deleteEventBtn.dataset.deleteEvent}`, { method: 'DELETE' });
        showToast('Event deleted.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const attendeesBtn = e.target.closest('[data-view-attendees]');
    if (attendeesBtn) {
      await openAttendeesModal(Number(attendeesBtn.dataset.viewAttendees));
      return;
    }

    const deleteVenueBtn = e.target.closest('[data-delete-venue]');
    if (deleteVenueBtn) {
      try {
        await apiRequest(`/api/venues/${deleteVenueBtn.dataset.deleteVenue}`, { method: 'DELETE' });
        showToast('Venue deleted.');
        await loadAllData();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const readNotifBtn = e.target.closest('[data-read-notif]');
    if (readNotifBtn) {
      try {
        await apiRequest(`/api/notifications/${readNotifBtn.dataset.readNotif}/read`, { method: 'PATCH' });
        await loadNotifications();
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });
}

// -------------------- Bootstrap --------------------

document.addEventListener('DOMContentLoaded', () => {
  renderAuthState();
  bindEvents();
  loadAllData();
});
