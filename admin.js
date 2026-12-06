'use strict';

const $ = (s, r = document) => r.querySelector(s);
const root = $('#admin-root');
const state = { user: null, page: 'dashboard', courses: [], students: [], activeCourse: null, activeLesson: null, questionList: [] };
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function toast(message) { const t = $('#toast'); t.textContent = message; t.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), 2600); }
async function api(url, options = {}) {
  const config = { method: options.method || 'GET', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } };
  if (options.body !== undefined) config.body = JSON.stringify(options.body);
  const response = await fetch(url, config); let data = {};
  try { data = await response.json(); } catch (_e) {}
  if (!response.ok) { const err = new Error(data.error || `Request failed (${response.status})`); err.status = response.status; err.data = data; throw err; }
  return data;
}
function showLogin(error = '') {
  root.innerHTML = `<div class="admin-login-wrap"><section class="admin-login-card"><a class="brand" href="/"><span class="brand-mark">TQ</span><span>tax<span class="brand-accent">quest</span><small>ACADEMY</small></span></a><div class="eyebrow" style="margin-top:30px">RESTRICTED AREA · STAFF ONLY</div><h1>Admin control room</h1><p>Sign in to manage learning worlds, lessons, quizzes and student progress.</p><form id="admin-login-form" class="admin-login-form"><input class="field" name="username" placeholder="Admin username" autocomplete="username" required><input class="field" name="password" type="password" placeholder="Password" autocomplete="current-password" required><button class="button button-primary" type="submit">Enter admin panel →</button><div class="admin-message" id="admin-message">${esc(error)}</div></form><div class="admin-note">Admin access is protected by a server-side account. The initial admin password must be changed before the dashboard can be used.</div><p><a class="text-link" href="/">← Return to student website</a></p></section></div>`;
}
function showPasswordChange() {
  root.innerHTML = `<div class="admin-login-wrap"><section class="admin-login-card"><div class="eyebrow">SECURITY SETUP · REQUIRED</div><h1>Change your initial password</h1><p>Your first sign-in uses a temporary password. Choose a new password of at least 10 characters before accessing the admin panel.</p><form id="change-password-form" class="admin-login-form"><input class="field" name="currentPassword" type="password" placeholder="Current password" required><input class="field" name="newPassword" type="password" minlength="10" placeholder="New password (10+ characters)" required><input class="field" name="confirmPassword" type="password" minlength="10" placeholder="Confirm new password" required><button class="button button-primary" type="submit">Save new password →</button><div class="admin-message" id="admin-message"></div></form><div class="admin-note">Choose a unique password. Do not reuse it on other websites or share it with students.</div></section></div>`;
}
async function boot() {
  try {
    const data = await api('/api/me'); state.user = data.user;
    if (!state.user || state.user.role !== 'admin') return showLogin();
    if (state.user.must_change_password) return showPasswordChange();
    await renderShell();
  } catch (_e) { showLogin(); }
}
async function loginSubmit(form) {
  const f = new FormData(form); const message = $('#admin-message');
  try {
    const data = await api('/api/auth/login', { method: 'POST', body: { username: f.get('username'), password: f.get('password') } });
    if (data.user.role !== 'admin') { await api('/api/auth/logout', { method: 'POST', body: {} }); throw new Error('This account is not an administrator.'); }
    state.user = data.user;
    if (state.user.must_change_password) showPasswordChange(); else await renderShell();
  } catch (err) { message.textContent = err.message; }
}
async function passwordSubmit(form) {
  const f = new FormData(form), message = $('#admin-message');
  const newPassword = String(f.get('newPassword') || '');
  if (newPassword !== String(f.get('confirmPassword') || '')) { message.textContent = 'New passwords do not match.'; return; }
  try {
    const data = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: f.get('currentPassword'), newPassword } });
    state.user = data.user; toast('Password updated securely.'); await renderShell();
  } catch (err) { message.textContent = err.message; }
}
async function renderShell() {
  root.innerHTML = `<div class="admin-top"><div class="admin-top-title"><span class="brand-mark">TQ</span><div><h1>Admin control room</h1><p>Tax Quest Academy · Content and student management</p></div></div><div class="admin-user"><span>Signed in as <b>${esc(state.user.username)}</b></span><button class="button button-small button-ghost" data-admin-action="logout">Log out</button></div></div>
    <div class="admin-layout"><aside class="admin-sidebar"><button class="admin-nav ${state.page === 'dashboard' ? 'active' : ''}" data-admin-page="dashboard">▦ &nbsp; Overview</button><button class="admin-nav ${state.page === 'courses' ? 'active' : ''}" data-admin-page="courses">▤ &nbsp; Learning worlds</button><button class="admin-nav ${state.page === 'students' ? 'active' : ''}" data-admin-page="students">♙ &nbsp; Students</button><div class="sidebar-hint">Changes made here are saved to the server database and appear on the student website.</div></aside><section class="admin-main" id="admin-content"><div class="admin-loading">Loading admin workspace…</div></section></div>`;
  await renderPage(state.page);
}
async function renderPage(page) {
  state.page = page;
  $$('.admin-nav').forEach(b => b.classList.toggle('active', b.dataset.adminPage === page));
  const host = $('#admin-content');
  if (page === 'dashboard') {
    try {
      const { stats } = await api('/api/admin/stats');
      host.innerHTML = `<div class="admin-page-heading"><div><h2>Overview</h2><p>Here is what is happening inside your learning platform.</p></div><a class="text-link" href="/" target="_blank" rel="noopener">View student website ↗</a></div>
        <div class="admin-stat-grid"><div class="admin-stat"><span>REGISTERED STUDENTS</span><strong>${stats.students}</strong><small>Student profiles</small></div><div class="admin-stat"><span>LEARNING WORLDS</span><strong>${stats.courses}</strong><small>Courses in the system</small></div><div class="admin-stat"><span>LESSONS</span><strong>${stats.lessons}</strong><small>Learning missions</small></div><div class="admin-stat"><span>MISSIONS CLEARED</span><strong>${stats.completions}</strong><small>Student completions</small></div></div>
        <div class="admin-panel"><h3>Admin quick actions</h3><div class="admin-actions"><button class="button button-primary" data-admin-page="courses">Manage courses</button><button class="button button-ghost" data-admin-page="students">View students</button><a class="button button-ghost" href="/" target="_blank" rel="noopener">Open website ↗</a></div></div>
        <div class="admin-alert">Tax content is educational. Before publishing tax rates, filing instructions or legal guidance, verify them for the relevant tax year using current official sources.</div>`;
    } catch (err) { host.innerHTML = `<div class="admin-alert">${esc(err.message)}</div>`; }
  }
  if (page === 'courses') await renderCourses();
  if (page === 'students') await renderStudents();
}
async function renderCourses() {
  const host = $('#admin-content');
  try {
    const data = await api('/api/admin/courses'); state.courses = data.courses;
    host.innerHTML = `<div class="admin-page-heading"><div><h2>Learning worlds</h2><p>Create and update courses, lessons and quiz questions.</p></div><button class="button button-primary" data-admin-action="new-course">+ New learning world</button></div><div class="admin-course-list">${state.courses.map(c => `<div class="admin-course-item"><span class="course-icon">${esc(c.icon)}</span><div class="admin-course-meta"><b>${esc(c.title)}</b><small>Level ${c.level} · ${esc(c.category)} · ${c.lesson_count} lessons · ${Number(c.published) ? 'Published' : 'Draft'}</small></div><div class="admin-actions"><button class="button button-ghost" data-admin-action="lessons" data-id="${c.id}">Manage lessons</button><button class="button button-ghost" data-admin-action="edit-course" data-id="${c.id}">Edit</button><button class="button button-danger" data-admin-action="delete-course" data-id="${c.id}">Delete</button></div></div>`).join('') || '<div class="admin-empty">No learning worlds yet. Create your first course.</div>'}</div>`;
  } catch (err) { host.innerHTML = `<div class="admin-alert">${esc(err.message)}</div>`; }
}
async function renderLessons(courseId) {
  const course = state.courses.find(c => c.id === courseId) || (await api('/api/admin/courses')).courses.find(c => c.id === courseId);
  state.activeCourse = course;
  const { lessons } = await api(`/api/admin/courses/${courseId}/lessons`);
  const host = $('#admin-content');
  host.innerHTML = `<button class="admin-crumb" data-admin-page="courses">← Back to learning worlds</button><div class="admin-page-heading"><div><h2>${esc(course.title)} · Lessons</h2><p>Manage mission content and knowledge-check questions.</p></div><button class="button button-primary" data-admin-action="new-lesson">+ Add lesson</button></div><div class="admin-course-list">${lessons.map((l, i) => `<div class="admin-course-item"><span class="lesson-number">${String(i + 1).padStart(2, '0')}</span><div class="admin-course-meta"><b>${esc(l.title)}</b><small>${esc(l.summary)} · ${l.duration} min · ${l.xp} XP · ${Number(l.published) ? 'Published' : 'Draft'}</small></div><div class="admin-actions"><button class="button button-ghost" data-admin-action="questions" data-id="${l.id}">Quiz questions</button><button class="button button-ghost" data-admin-action="edit-lesson" data-id="${l.id}">Edit</button><button class="button button-danger" data-admin-action="delete-lesson" data-id="${l.id}">Delete</button></div></div>`).join('') || '<div class="admin-empty">No lessons in this world yet. Add the first mission.</div>'}</div>`;
  state.activeLessons = lessons;
}
async function renderQuestions(lessonId) {
  const lesson = (state.activeLessons || []).find(l => l.id === lessonId);
  state.activeLesson = lesson || { id: lessonId, title: 'Selected lesson' };
  const { questions } = await api(`/api/admin/lessons/${lessonId}/questions`); state.questionList = questions;
  const host = $('#admin-content');
  host.innerHTML = `<button class="admin-crumb" data-admin-action="lessons" data-id="${state.activeCourse.id}">← Back to lessons</button><div class="admin-page-heading"><div><h2>Quiz questions</h2><p>${esc(state.activeLesson.title)} · Create questions and set correct answers.</p></div><button class="button button-primary" data-admin-action="new-question">+ Add question</button></div><div class="admin-course-list">${questions.map((q, i) => `<div class="admin-row"><span class="lesson-number">${i + 1}</span><div class="question-preview"><b>${esc(q.prompt)}</b><small>${q.options.map((o, oi) => `${oi + 1}. ${esc(o)}${oi === q.correct_index ? ' ✓' : ''}`).join(' · ')}</small></div><div class="admin-actions"><button class="button button-ghost" data-admin-action="edit-question" data-id="${q.id}">Edit</button><button class="button button-danger" data-admin-action="delete-question" data-id="${q.id}">Delete</button></div></div>`).join('') || '<div class="admin-empty">No questions yet. Add at least one question so students can complete this mission.</div>'}</div>`;
}
async function renderStudents() {
  const host = $('#admin-content');
  try {
    const { students } = await api('/api/admin/students'); state.students = students;
    host.innerHTML = `<div class="admin-page-heading"><div><h2>Students</h2><p>Review student accounts, earned XP and completed missions.</p></div><span class="status-pill">${students.length} registered</span></div><div class="admin-panel"><div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Student</th><th>Email</th><th>XP</th><th>Completed</th><th>Attempts</th><th>Joined</th></tr></thead><tbody>${students.map(s => `<tr><td><b>${esc(s.username)}</b></td><td>${esc(s.email)}</td><td>${s.xp}</td><td>${s.lessons_completed}</td><td>${s.quiz_attempts}</td><td>${new Date(s.created_at + (s.created_at.includes('Z') ? '' : 'Z')).toLocaleDateString()}</td></tr>`).join('') || '<tr><td colspan="6">No student accounts yet.</td></tr>'}</tbody></table></div></div>`;
  } catch (err) { host.innerHTML = `<div class="admin-alert">${esc(err.message)}</div>`; }
}
function showModal(title, content) {
  $('#modal-root').innerHTML = `<div class="admin-modal-backdrop" data-modal-backdrop><section class="admin-modal"><div class="admin-modal-head"><h3>${esc(title)}</h3><button class="modal-close" data-admin-action="close-modal">✕</button></div>${content}</section></div>`;
}
function courseForm(course = null) {
  const c = course || { title: '', description: '', level: 1, category: 'Beginner', icon: '📘', sort_order: 0, published: 1 };
  showModal(course ? 'Edit learning world' : 'Create learning world', `<form id="course-form" data-id="${course?.id || ''}"><div class="admin-form-grid">
    <div class="full"><label class="admin-label">Course title</label><input class="field" name="title" value="${esc(c.title)}" required minlength="3" maxlength="120"></div>
    <div class="full"><label class="admin-label">Description</label><textarea class="field" name="description" maxlength="700">${esc(c.description)}</textarea></div>
    <div><label class="admin-label">Level (1–10)</label><input class="field" name="level" type="number" min="1" max="10" value="${c.level}" required></div>
    <div><label class="admin-label">Category</label><input class="field" name="category" value="${esc(c.category)}" maxlength="60"></div>
    <div><label class="admin-label">Icon / emoji</label><input class="field" name="icon" value="${esc(c.icon)}" maxlength="8"></div>
    <div><label class="admin-label">Display order</label><input class="field" name="sort_order" type="number" value="${c.sort_order}"></div>
    <label class="admin-check full"><input type="checkbox" name="published" ${Number(c.published) ? 'checked' : ''}> Publish this learning world on the student website</label>
  </div><div class="admin-modal-actions"><button type="button" class="button button-ghost" data-admin-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save course</button></div><div class="admin-message" id="modal-message"></div></form>`);
}
function lessonForm(lesson = null) {
  const l = lesson || { title: '', summary: '', content: '', duration: 10, xp: 50, sort_order: (state.activeLessons?.length || 0) + 1, published: 1 };
  showModal(lesson ? 'Edit mission lesson' : 'Add mission lesson', `<form id="lesson-form" data-id="${lesson?.id || ''}"><div class="admin-form-grid">
    <div class="full"><label class="admin-label">Lesson title</label><input class="field" name="title" value="${esc(l.title)}" required minlength="3" maxlength="140"></div>
    <div class="full"><label class="admin-label">Short summary</label><input class="field" name="summary" value="${esc(l.summary)}" maxlength="300"></div>
    <div class="full"><label class="admin-label">Lesson content</label><textarea class="field" name="content" required minlength="20" maxlength="12000" placeholder="Write your lesson. Separate paragraphs with blank lines.">${esc(l.content)}</textarea><p class="admin-help">Plain text is supported. Use clear headings, short paragraphs and examples.</p></div>
    <div><label class="admin-label">Duration (minutes)</label><input class="field" name="duration" type="number" min="1" max="240" value="${l.duration}"></div>
    <div><label class="admin-label">XP reward</label><input class="field" name="xp" type="number" min="0" max="1000" value="${l.xp}"></div>
    <div><label class="admin-label">Display order</label><input class="field" name="sort_order" type="number" value="${l.sort_order}"></div>
    <label class="admin-check" style="align-self:end"><input type="checkbox" name="published" ${Number(l.published) ? 'checked' : ''}> Published</label>
  </div><div class="admin-modal-actions"><button type="button" class="button button-ghost" data-admin-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save lesson</button></div><div class="admin-message" id="modal-message"></div></form>`);
}
function questionForm(question = null) {
  const q = question || { prompt: '', options: ['', '', '', ''], correct_index: 0, explanation: '', sort_order: (state.questionList?.length || 0) + 1 };
  const opts = q.options.join('\n');
  showModal(question ? 'Edit quiz question' : 'Add quiz question', `<form id="question-form" data-id="${question?.id || ''}"><div class="admin-form-grid">
    <div class="full"><label class="admin-label">Question</label><textarea class="field" name="prompt" required minlength="5" maxlength="700">${esc(q.prompt)}</textarea></div>
    <div class="full"><label class="admin-label">Answer options (one per line; 2 to 6)</label><textarea class="field" name="options" required>${esc(opts)}</textarea></div>
    <div><label class="admin-label">Correct option number</label><input class="field" name="correct_index" type="number" min="1" max="6" value="${Number(q.correct_index) + 1}" required></div>
    <div><label class="admin-label">Display order</label><input class="field" name="sort_order" type="number" value="${q.sort_order || 1}"></div>
    <div class="full"><label class="admin-label">Explanation shown after the quiz</label><textarea class="field" name="explanation" maxlength="700">${esc(q.explanation)}</textarea></div>
  </div><div class="admin-modal-actions"><button type="button" class="button button-ghost" data-admin-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save question</button></div><div class="admin-message" id="modal-message"></div></form>`);
}
async function handleModalSubmit(form) {
  const f = new FormData(form), id = form.dataset.id;
  const msg = $('#modal-message');
  try {
    if (form.id === 'course-form') {
      const body = { title: f.get('title'), description: f.get('description'), level: Number(f.get('level')), category: f.get('category'), icon: f.get('icon'), sort_order: Number(f.get('sort_order')), published: f.has('published') };
      await api(id ? `/api/admin/courses/${id}` : '/api/admin/courses', { method: id ? 'PUT' : 'POST', body });
      $('#modal-root').innerHTML = ''; await renderCourses(); toast('Learning world saved.');
    } else if (form.id === 'lesson-form') {
      const body = { title: f.get('title'), summary: f.get('summary'), content: f.get('content'), duration: Number(f.get('duration')), xp: Number(f.get('xp')), sort_order: Number(f.get('sort_order')), published: f.has('published') };
      await api(id ? `/api/admin/lessons/${id}` : `/api/admin/courses/${state.activeCourse.id}/lessons`, { method: id ? 'PUT' : 'POST', body });
      $('#modal-root').innerHTML = ''; await renderLessons(state.activeCourse.id); toast('Lesson saved.');
    } else if (form.id === 'question-form') {
      const options = String(f.get('options') || '').split('\n').map(v => v.trim()).filter(Boolean);
      const body = { prompt: f.get('prompt'), options, correct_index: Number(f.get('correct_index')) - 1, explanation: f.get('explanation'), sort_order: Number(f.get('sort_order')) };
      await api(id ? `/api/admin/questions/${id}` : `/api/admin/lessons/${state.activeLesson.id}/questions`, { method: id ? 'PUT' : 'POST', body });
      $('#modal-root').innerHTML = ''; await renderQuestions(state.activeLesson.id); toast('Quiz question saved.');
    }
  } catch (err) { if (msg) msg.textContent = err.message; }
}
async function confirmDelete(message) { return window.confirm(message); }
async function handleAction(button) {
  const action = button.dataset.adminAction, id = Number(button.dataset.id);
  if (action === 'logout') { await api('/api/auth/logout', { method: 'POST', body: {} }); state.user = null; showLogin(); }
  if (action === 'close-modal') $('#modal-root').innerHTML = '';
  if (action === 'new-course') courseForm();
  if (action === 'edit-course') courseForm(state.courses.find(c => c.id === id));
  if (action === 'lessons') { if (id) await renderLessons(id); else if (state.activeCourse) await renderLessons(state.activeCourse.id); }
  if (action === 'new-lesson') lessonForm();
  if (action === 'edit-lesson') lessonForm((state.activeLessons || []).find(l => l.id === id));
  if (action === 'questions') await renderQuestions(id);
  if (action === 'new-question') questionForm();
  if (action === 'edit-question') questionForm(state.questionList.find(q => q.id === id));
  if (action === 'delete-course' && await confirmDelete('Delete this course and all its lessons and questions? Student completion records for its lessons will also be removed.')) {
    try { await api(`/api/admin/courses/${id}`, { method: 'DELETE' }); await renderCourses(); toast('Course deleted.'); } catch (err) { toast(err.message); }
  }
  if (action === 'delete-lesson' && await confirmDelete('Delete this lesson and its quiz questions? Student completion records for this lesson will also be removed.')) {
    try { await api(`/api/admin/lessons/${id}`, { method: 'DELETE' }); await renderLessons(state.activeCourse.id); toast('Lesson deleted.'); } catch (err) { toast(err.message); }
  }
  if (action === 'delete-question' && await confirmDelete('Delete this quiz question?')) {
    try { await api(`/api/admin/questions/${id}`, { method: 'DELETE' }); await renderQuestions(state.activeLesson.id); toast('Question deleted.'); } catch (err) { toast(err.message); }
  }
}
root.addEventListener('click', async event => {
  const button = event.target.closest('[data-admin-action]');
  const pageButton = event.target.closest('[data-admin-page]');
  if (button) await handleAction(button);
  if (pageButton) await renderPage(pageButton.dataset.adminPage);
});
$('#modal-root').addEventListener('click', event => { if (event.target.matches('[data-modal-backdrop]')) $('#modal-root').innerHTML = ''; });
document.addEventListener('submit', async event => {
  if (event.target.id === 'admin-login-form') { event.preventDefault(); await loginSubmit(event.target); }
  if (event.target.id === 'change-password-form') { event.preventDefault(); await passwordSubmit(event.target); }
  if (['course-form', 'lesson-form', 'question-form'].includes(event.target.id)) { event.preventDefault(); await handleModalSubmit(event.target); }
});
boot();
