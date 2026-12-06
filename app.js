'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { user: null, courses: [], progress: null, authMode: 'login', selectedCourse: null, selectedLesson: null, lessonData: null, quizResult: null, activeNav: 'home' };

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function money(value) {
  return new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(Number(value || 0));
}
function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => toast.classList.remove('show'), 2800);
}
async function api(url, options = {}) {
  const config = { method: options.method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } };
  if (options.body !== undefined) config.body = JSON.stringify(options.body);
  const response = await fetch(url, config);
  let data = {};
  try { data = await response.json(); } catch (_e) { /* no JSON body */ }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}
function levelName(level) {
  return ['Beginner', 'Foundation', 'Intermediate', 'Advanced', 'Professional'][Math.max(0, Math.min(4, Number(level) - 1))] || `Level ${level}`;
}

function renderTopAccount() {
  const host = $('#top-account');
  if (!state.user) {
    host.innerHTML = '<a class="admin-link" href="/admin">Admin portal ↗</a><button class="button button-small button-primary" data-action="show-auth">Sign in</button>';
    return;
  }
  if (state.user.role === 'admin') {
    host.innerHTML = `<a class="admin-link" href="/admin">Open admin panel ↗</a><span class="user-chip">${escapeHtml(state.user.username)}</span><button class="button button-small button-ghost" data-action="logout">Log out</button>`;
  } else {
    host.innerHTML = `<span class="user-chip">👤 ${escapeHtml(state.user.username)}</span><button class="button button-small button-ghost" data-action="logout">Log out</button>`;
  }
}

function renderAuthPanel() {
  const panel = $('#auth-panel');
  if (!panel) return;
  const isRegister = state.authMode === 'register';
  panel.classList.remove('hidden');
  panel.innerHTML = `<div class="auth-inner">
    <div class="auth-copy"><div class="eyebrow">${isRegister ? 'CREATE YOUR PLAYER PROFILE' : 'WELCOME BACK, PLAYER'}</div>
      <h3>${isRegister ? 'Join the Tax Quest.' : 'Ready for your next mission?'}</h3>
      <p>${isRegister ? 'Create a student account to save your progress, collect XP and unlock learning worlds.' : 'Sign in to continue your learning journey and keep all your XP and completed lessons.'}</p>
      <button class="form-toggle" data-action="toggle-auth">${isRegister ? 'Already have an account? Sign in' : 'New here? Create a free student account'}</button>
    </div>
    <form class="auth-form" id="auth-form" data-mode="${isRegister ? 'register' : 'login'}">
      <input class="field" name="username" placeholder="${isRegister ? 'Choose a username' : 'Username or email'}" minlength="3" maxlength="180" required autocomplete="username">
      ${isRegister ? '<input class="field" name="email" type="email" placeholder="Email address" required autocomplete="email">' : ''}
      <input class="field ${isRegister ? '' : 'wide'}" name="password" type="password" placeholder="Password" minlength="8" maxlength="72" required autocomplete="${isRegister ? 'new-password' : 'current-password'}">
      ${isRegister ? '<input class="field" name="confirmPassword" type="password" placeholder="Confirm password" minlength="8" maxlength="72" required autocomplete="new-password">' : ''}
      <button class="button button-primary wide" type="submit">${isRegister ? 'Create student account →' : 'Sign in and continue →'}</button>
      <div class="form-message" id="auth-message"></div>
    </form>
  </div>`;
  panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function loadCourses() {
  try {
    const data = await api('/api/courses');
    state.courses = data.courses || [];
    renderCourseGrid();
  } catch (err) {
    $('#course-grid').innerHTML = `<div class="loading-card">${escapeHtml(err.message)}</div>`;
  }
}
function renderCourseGrid() {
  const grid = $('#course-grid');
  if (!state.courses.length) {
    grid.innerHTML = '<div class="empty-state">No learning worlds are published yet. Please check back soon.</div>';
    return;
  }
  const colors = ['rgba(99,221,192,.12)', 'rgba(101,186,245,.13)', 'rgba(177,146,255,.13)', 'rgba(255,207,117,.12)', 'rgba(239,144,179,.12)'];
  grid.innerHTML = state.courses.map((course, index) => {
    const total = Number(course.lesson_count || 0);
    const done = Number(course.completed_count || 0);
    const pct = total ? Math.round(done / total * 100) : 0;
    return `<article class="course-card" role="button" tabindex="0" data-course="${course.id}" style="--glow:${colors[index % colors.length]}">
      <div class="course-top"><span class="course-icon">${escapeHtml(course.icon)}</span><span class="course-level">WORLD ${String(course.level).padStart(2, '0')} · ${escapeHtml(levelName(course.level).toUpperCase())}</span></div>
      <h3>${escapeHtml(course.title)}</h3><p>${escapeHtml(course.description)}</p>
      <div class="course-footer"><span>${total} missions · ${pct}% complete</span><strong>Explore →</strong></div>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
    </article>`;
  }).join('');
}

async function loadProgress() {
  if (!state.user || state.user.role !== 'student') { state.progress = null; renderDashboard(); return; }
  try { state.progress = await api('/api/student/progress'); }
  catch (_err) { state.progress = null; }
  renderDashboard();
}
function renderDashboard() {
  const strip = $('#dashboard-strip');
  if (!state.user || state.user.role !== 'student') { strip.classList.add('hidden'); return; }
  strip.classList.remove('hidden');
  const xp = Number(state.user.xp || 0);
  const level = Math.floor(xp / 250) + 1;
  const next = level * 250;
  const completed = state.progress?.completions?.length || 0;
  const attempts = state.progress?.attempts?.attempts || 0;
  strip.innerHTML = `<div class="dash-card primary"><span>YOUR PLAYER LEVEL</span><strong>Level ${level} · ${xp} XP</strong><small>${Math.max(0, next - xp)} XP to Level ${level + 1}</small><div class="progress-track"><div class="progress-fill" style="width:${Math.round((xp % 250) / 250 * 100)}%"></div></div></div>
    <div class="dash-card"><span>MISSIONS CLEARED</span><strong>${completed}</strong><small>Keep your streak alive</small></div>
    <div class="dash-card"><span>QUIZ ATTEMPTS</span><strong>${attempts}</strong><small>Practice makes progress</small></div>
    <div class="dash-card"><span>AVERAGE SCORE</span><strong>${state.progress?.attempts?.average_score || 0}%</strong><small>Build your accuracy</small></div>`;
}

async function openCourse(id) {
  try {
    const data = await api(`/api/courses/${id}`);
    state.selectedCourse = data.course;
    state.selectedLesson = null;
    state.lessonData = null;
    const completed = data.lessons.filter(l => Number(l.completed)).length;
    const pct = data.lessons.length ? Math.round(completed / data.lessons.length * 100) : 0;
    $('#main-content').innerHTML = `<section class="content-panel">
      <button class="back-link" data-action="back-worlds">← Back to learning worlds</button>
      <div class="course-top"><span class="course-icon">${escapeHtml(data.course.icon)}</span><span class="course-level">WORLD ${String(data.course.level).padStart(2, '0')} · ${escapeHtml(levelName(data.course.level).toUpperCase())}</span></div>
      <h2>${escapeHtml(data.course.title)}</h2><p class="muted-copy">${escapeHtml(data.course.description)}</p>
      <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><p class="fine-print">${completed} of ${data.lessons.length} missions completed · ${pct}% world progress</p>
      <h3 class="subheading">Mission map</h3>
      ${data.lessons.map((lesson, i) => `<div class="lesson-row"><span class="lesson-number">${Number(lesson.completed) ? '✓' : String(i + 1).padStart(2, '0')}</span><div class="lesson-info"><b>${escapeHtml(lesson.title)}</b><small>${escapeHtml(lesson.summary)} · ${lesson.duration} min · ${lesson.xp} XP</small></div><button class="button ${Number(lesson.completed) ? 'button-ghost' : 'button-primary'} button-small" data-lesson="${lesson.id}">${Number(lesson.completed) ? 'Review' : 'Start mission'}</button></div>`).join('') || '<div class="empty-state">No missions are published in this world yet.</div>'}
    </section>`;
    $('#main-content').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) { notify(err.message); }
}

async function openLesson(id) {
  if (!state.user) { state.authMode = 'register'; renderAuthPanel(); notify('Create a student account to start missions.'); return; }
  if (state.user.role !== 'student') { window.location.href = '/admin'; return; }
  try {
    const data = await api(`/api/lessons/${id}`);
    state.selectedLesson = id;
    state.lessonData = data;
    state.quizResult = null;
    renderLesson();
    $('#main-content').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) { notify(err.message); }
}
function renderLesson() {
  const { lesson, questions, completion } = state.lessonData;
  const existing = completion ? `<div class="result-card"><div class="result-score">Mission cleared ✓</div><p class="fine-print">Best recorded score: ${completion.score}% · ${completion.xp_awarded} XP earned on first completion</p></div>` : '';
  $('#main-content').innerHTML = `<section class="content-panel">
    <button class="back-link" data-action="back-course">← Back to ${escapeHtml(lesson.course_title)}</button>
    <div class="eyebrow">WORLD ${String(lesson.course_level).padStart(2, '0')} · MISSION BRIEFING</div>
    <h2>${escapeHtml(lesson.title)}</h2><p class="muted-copy">${escapeHtml(lesson.summary)} · ${lesson.duration} min · Reward ${lesson.xp} XP</p>
    ${existing}<div class="lesson-content">${escapeHtml(lesson.content)}</div>
    <div class="quiz-card"><div class="eyebrow">KNOWLEDGE CHECK</div><h3>Mission challenge</h3><p class="quiz-hint">Answer every question. Score 60% or higher to clear this mission and earn XP.</p>
      <form id="quiz-form">${questions.map((q, i) => `<div class="question"><div class="question-title">${i + 1}. ${escapeHtml(q.prompt)}</div>${q.options.map((option, j) => `<label class="option"><input type="radio" name="question-${q.id}" value="${j}"><span>${escapeHtml(option)}</span></label>`).join('')}</div>`).join('')}
      <button class="button button-primary" type="submit">Submit answers · Check score →</button><div class="form-message" id="quiz-message"></div></form>
      <div id="quiz-result">${state.quizResult ? renderQuizResultHtml(state.quizResult) : ''}</div>
    </div>
  </section>`;
}
function renderQuizResultHtml(result) {
  return `<div class="result-card"><div class="eyebrow">${result.passed ? 'MISSION CLEARED' : 'KEEP PRACTISING'}</div><div class="result-score">${result.score}%</div><p class="fine-print">${result.correct} correct out of ${result.total}. ${result.passed ? (result.xp_awarded ? `You earned ${result.xp_awarded} XP!` : 'You already earned XP for this mission.') : 'You need at least 60% to clear this mission. Try again.'}</p>${result.feedback.map((f, i) => `<div class="feedback-item ${f.is_correct ? 'good' : 'bad'}">Question ${i + 1}: ${f.is_correct ? 'Correct' : `Correct answer: option ${f.correct_index + 1}`} — ${escapeHtml(f.explanation || '')}</div>`).join('')}</div>`;
}

function showCalculator() {
  state.activeNav = 'calculator';
  $$('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.nav === 'calculator'));
  $('#main-content').innerHTML = `<section class="content-panel"><div class="eyebrow">TAX LAB · PRACTICE TOOL</div><h2>Flat-rate tax calculator</h2><p class="muted-copy">Practise the basic percentage formula with your own assumed rate.</p>
    <div class="tax-calculator"><div><label class="field-label" for="calc-income">Illustrative taxable amount (PKR)</label><input id="calc-income" class="field" type="number" min="0" step="1" value="800000"><label class="field-label" for="calc-rate">Assumed tax rate (%)</label><input id="calc-rate" class="field" type="number" min="0" max="100" step="0.01" value="5"><p class="fine-print">Formula: taxable amount × assumed rate ÷ 100.</p><button class="button button-primary" data-action="calculate-tax">Calculate practice tax →</button></div>
    <div class="calc-result"><span>ILLUSTRATIVE TAX AMOUNT</span><strong id="calc-output">${money(40000)}</strong><span id="calc-effective">Based on an assumed 5% rate</span></div></div>
    <p class="fine-print" style="margin-top:20px">Educational calculator only. The selected rate is not an official Pakistani tax slab. Actual liability depends on the relevant tax year, applicable law, income category, exemptions, deductions, credits and other facts. Verify current rules using official sources before filing.</p>
  </section>`;
  $('#main-content').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function showHome() {
  state.activeNav = 'home';
  $$('.nav-link').forEach(button => button.classList.toggle('active', button.dataset.nav === 'home'));
  $('#main-content').innerHTML = '';
  $('#worlds').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function syncUser() {
  try {
    const data = await api('/api/me');
    state.user = data.user;
  } catch (_err) { state.user = null; }
  renderTopAccount();
  if (state.user?.role === 'student') await loadProgress(); else renderDashboard();
  if (state.user?.role === 'admin') notify('Admin account detected. Open the admin portal.');
}

async function handleAuthSubmit(form) {
  const formData = new FormData(form);
  const message = $('#auth-message');
  const mode = form.dataset.mode;
  const username = String(formData.get('username') || '').trim();
  const password = String(formData.get('password') || '');
  try {
    let data;
    if (mode === 'register') {
      const confirmPassword = String(formData.get('confirmPassword') || '');
      if (password !== confirmPassword) throw new Error('Passwords do not match.');
      data = await api('/api/auth/register', { method: 'POST', body: { username, email: formData.get('email'), password } });
    } else {
      data = await api('/api/auth/login', { method: 'POST', body: { username, password } });
    }
    state.user = data.user;
    $('#auth-panel').classList.add('hidden');
    renderTopAccount();
    if (state.user.role === 'admin') { window.location.href = '/admin'; return; }
    await loadProgress();
    await loadCourses();
    notify(mode === 'register' ? 'Your player profile is ready. Let’s begin!' : `Welcome back, ${state.user.username}!`);
  } catch (err) {
    if (message) message.textContent = err.message;
  }
}

async function handleQuizSubmit(form) {
  const questions = state.lessonData?.questions || [];
  const answers = [];
  for (const q of questions) {
    const selected = form.querySelector(`input[name="question-${q.id}"]:checked`);
    if (!selected) { $('#quiz-message').textContent = 'Please answer every question before submitting.'; return; }
    answers.push(Number(selected.value));
  }
  try {
    const result = await api(`/api/lessons/${state.selectedLesson}/submit`, { method: 'POST', body: { answers } });
    state.quizResult = result;
    state.user = result.user;
    $('#quiz-result').innerHTML = renderQuizResultHtml(result);
    $('#quiz-message').textContent = '';
    await loadProgress();
    await loadCourses();
    notify(result.passed ? (result.xp_awarded ? `Mission cleared! +${result.xp_awarded} XP` : 'Mission cleared!') : 'Good effort. Review and try again.');
  } catch (err) { $('#quiz-message').textContent = err.message; }
}

async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch (_err) { /* clear local view anyway */ }
  state.user = null; state.progress = null; state.selectedCourse = null; state.selectedLesson = null;
  renderTopAccount(); renderDashboard(); await loadCourses();
  $('#main-content').innerHTML = ''; notify('You have signed out.');
}

$('#app').addEventListener('click', async event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  const courseCard = event.target.closest('[data-course]');
  const lessonButton = event.target.closest('[data-lesson]');
  if (courseCard) { await openCourse(Number(courseCard.dataset.course)); return; }
  if (lessonButton) { await openLesson(Number(lessonButton.dataset.lesson)); return; }
  if (action === 'show-auth') { if (state.user) { $('#worlds').scrollIntoView({ behavior: 'smooth', block: 'start' }); } else { state.authMode = 'login'; renderAuthPanel(); } }
  if (action === 'toggle-auth') { state.authMode = state.authMode === 'login' ? 'register' : 'login'; renderAuthPanel(); }
  if (action === 'logout') await logout();
  if (action === 'back-worlds') { $('#main-content').innerHTML = ''; $('#worlds').scrollIntoView({ behavior: 'smooth' }); }
  if (action === 'back-course' && state.selectedCourse) await openCourse(state.selectedCourse.id);
  if (action === 'calculate-tax') {
    const income = Math.max(0, Number($('#calc-income').value || 0));
    const rate = Math.min(100, Math.max(0, Number($('#calc-rate').value || 0)));
    const tax = income * rate / 100;
    $('#calc-output').textContent = money(tax);
    $('#calc-effective').textContent = `Based on an assumed ${rate}% rate · ${money(income)} taxable amount`;
  }
});
$('#app').addEventListener('submit', async event => {
  if (event.target.id === 'auth-form') { event.preventDefault(); await handleAuthSubmit(event.target); }
  if (event.target.id === 'quiz-form') { event.preventDefault(); await handleQuizSubmit(event.target); }
});
$('#top-account').addEventListener('click', async event => {
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'show-auth') { if (state.user) $('#worlds').scrollIntoView({ behavior: 'smooth', block: 'start' }); else { state.authMode = 'login'; renderAuthPanel(); } }
  if (action === 'logout') await logout();
});
document.addEventListener('click', event => {
  const nav = event.target.closest('[data-nav]')?.dataset.nav;
  if (nav === 'home') showHome();
  if (nav === 'calculator') showCalculator();
});
document.addEventListener('keydown', async event => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-course]')) {
    event.preventDefault(); await openCourse(Number(event.target.dataset.course));
  }
});

(async function init() {
  await syncUser();
  await loadCourses();
})();
