'use strict';

require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const SQLiteStoreFactory = require('connect-sqlite3');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { db, seedAdmin } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('Production requires SESSION_SECRET to be set to at least 32 random characters.');
}
if (isProduction && (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === 'admin123')) {
  console.warn('Set a strong ADMIN_PASSWORD before the first production start. Existing admin passwords are not reset by this setting.');
}
const dataDir = path.resolve('./data');
const SQLiteStore = SQLiteStoreFactory(session);

if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: isProduction ? [] : null
    }
  }
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(session({
  name: 'taxquest.sid',
  secret: process.env.SESSION_SECRET || 'local-development-secret-change-before-deploying-2026',
  resave: false,
  saveUninitialized: false,
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: dataDir, table: 'sessions' }),
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: 1000 * 60 * 60 * 12
  }
}));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please try again in 15 minutes.' } });

function cleanText(value, max = 5000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id, username: row.username, email: row.email || '', role: row.role,
    xp: row.xp, level: Math.floor((row.xp || 0) / 250) + 1,
    must_change_password: Boolean(row.must_change_password), created_at: row.created_at
  };
}
function currentUser(req) {
  if (!req.session.userId) return null;
  return db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId) || null;
}
function requireLogin(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });
  req.user = user;
  next();
}
function requireStudent(req, res, next) {
  requireLogin(req, res, () => {
    if (req.user.role !== 'student') return res.status(403).json({ error: 'This action is for student accounts.' });
    next();
  });
}
function requireAdmin(req, res, next) {
  requireLogin(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access is required.' });
    if (req.user.must_change_password) return res.status(403).json({ error: 'Change the initial admin password before using the admin panel.', must_change_password: true });
    next();
  });
}
function validateCourse(body) {
  const title = cleanText(body.title, 120);
  const description = cleanText(body.description, 700);
  const level = Number(body.level);
  const category = cleanText(body.category || 'Taxation', 60);
  const icon = cleanText(body.icon || '📘', 8);
  const sort_order = Number(body.sort_order || 0);
  const published = body.published === false || body.published === 0 || body.published === '0' ? 0 : 1;
  if (title.length < 3) return { error: 'Course title must have at least 3 characters.' };
  if (!Number.isInteger(level) || level < 1 || level > 10) return { error: 'Course level must be between 1 and 10.' };
  if (!Number.isFinite(sort_order)) return { error: 'Course order must be a number.' };
  return { value: { title, description, level, category, icon, sort_order, published } };
}
function validateLesson(body) {
  const title = cleanText(body.title, 140);
  const summary = cleanText(body.summary, 300);
  const content = cleanText(body.content, 12000);
  const duration = Number(body.duration || 10);
  const xp = Number(body.xp || 50);
  const sort_order = Number(body.sort_order || 0);
  const published = body.published === false || body.published === 0 || body.published === '0' ? 0 : 1;
  if (title.length < 3) return { error: 'Lesson title must have at least 3 characters.' };
  if (content.length < 20) return { error: 'Lesson content must have at least 20 characters.' };
  if (!Number.isInteger(duration) || duration < 1 || duration > 240) return { error: 'Duration must be between 1 and 240 minutes.' };
  if (!Number.isInteger(xp) || xp < 0 || xp > 1000) return { error: 'XP must be between 0 and 1000.' };
  return { value: { title, summary, content, duration, xp, sort_order, published } };
}
function validateQuestion(body) {
  const prompt = cleanText(body.prompt, 700);
  const options = Array.isArray(body.options) ? body.options.map(x => cleanText(x, 250)).filter(Boolean).slice(0, 6) : [];
  const correct_index = Number(body.correct_index);
  const explanation = cleanText(body.explanation, 700);
  const sort_order = Number(body.sort_order || 0);
  if (prompt.length < 5) return { error: 'Question must have at least 5 characters.' };
  if (options.length < 2) return { error: 'Add at least two non-empty answer options.' };
  if (!Number.isInteger(correct_index) || correct_index < 0 || correct_index >= options.length) return { error: 'Select a valid correct answer.' };
  return { value: { prompt, options_json: JSON.stringify(options), correct_index, explanation, sort_order } };
}

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'Tax Quest Academy' }));

app.post('/api/auth/register', authLimiter, async (req, res, next) => {
  try {
    const username = cleanText(req.body.username, 24);
    const email = cleanText(req.body.email, 180).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) return res.status(400).json({ error: 'Username must be 3–24 characters and use letters, numbers or underscores.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
    if (password.length < 8 || password.length > 72) return res.status(400).json({ error: 'Password must be 8–72 characters.' });
    const hash = await bcrypt.hash(password, 12);
    const result = db.prepare(`INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, 'student')`).run(username, email, hash);
    req.session.userId = result.lastInsertRowid;
    const user = currentUser(req);
    res.status(201).json({ user: publicUser(user) });
  } catch (err) {
    if (String(err.code || '').includes('SQLITE_CONSTRAINT_UNIQUE')) return res.status(409).json({ error: 'That username or email is already registered.' });
    next(err);
  }
});

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  try {
    const username = cleanText(req.body.username, 180);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE').get(username, username);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Incorrect username or password.' });
    await new Promise((resolve, reject) => req.session.regenerate(err => err ? reject(err) : resolve()));
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  } catch (err) { next(err); }
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('taxquest.sid', { httpOnly: true, sameSite: 'strict', secure: isProduction });
    res.json({ ok: true });
  });
});

app.get('/api/me', (req, res) => res.json({ user: publicUser(currentUser(req)) }));

app.post('/api/auth/change-password', requireLogin, async (req, res, next) => {
  try {
    const currentPassword = typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
    const user = req.user;
    if (!(await bcrypt.compare(currentPassword, user.password_hash))) return res.status(400).json({ error: 'Current password is incorrect.' });
    if (newPassword.length < 10 || newPassword.length > 72) return res.status(400).json({ error: 'New password must be 10–72 characters.' });
    const hash = await bcrypt.hash(newPassword, 12);
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(hash, user.id);
    res.json({ ok: true, user: publicUser(currentUser(req)) });
  } catch (err) { next(err); }
});

app.get('/api/courses', (req, res) => {
  const user = currentUser(req);
  const courses = db.prepare(`
    SELECT c.*, COUNT(DISTINCT l.id) AS lesson_count,
      COUNT(DISTINCT CASE WHEN lc.user_id = ? THEN lc.lesson_id END) AS completed_count
    FROM courses c
    LEFT JOIN lessons l ON l.course_id = c.id AND l.published = 1
    LEFT JOIN lesson_completions lc ON lc.lesson_id = l.id
    WHERE c.published = 1
    GROUP BY c.id ORDER BY c.sort_order, c.level, c.id
  `).all(user?.id || -1);
  res.json({ courses });
});

app.get('/api/courses/:id', (req, res) => {
  const id = Number(req.params.id);
  const course = db.prepare('SELECT * FROM courses WHERE id = ? AND published = 1').get(id);
  if (!course) return res.status(404).json({ error: 'Course not found.' });
  const lessons = db.prepare(`SELECT l.id, l.course_id, l.title, l.summary, l.duration, l.xp, l.sort_order,
    CASE WHEN lc.id IS NULL THEN 0 ELSE 1 END AS completed
    FROM lessons l LEFT JOIN lesson_completions lc ON lc.lesson_id = l.id AND lc.user_id = ?
    WHERE l.course_id = ? AND l.published = 1 ORDER BY l.sort_order, l.id`).all(currentUser(req)?.id || -1, id);
  res.json({ course, lessons });
});

app.get('/api/lessons/:id', requireLogin, (req, res) => {
  const id = Number(req.params.id);
  const lesson = db.prepare(`SELECT l.*, c.title AS course_title, c.level AS course_level
    FROM lessons l JOIN courses c ON c.id = l.course_id
    WHERE l.id = ? AND l.published = 1 AND c.published = 1`).get(id);
  if (!lesson) return res.status(404).json({ error: 'Lesson not found.' });
  const questions = db.prepare('SELECT id, prompt, options_json FROM questions WHERE lesson_id = ? ORDER BY sort_order, id').all(id)
    .map(q => ({ id: q.id, prompt: q.prompt, options: JSON.parse(q.options_json) }));
  const completion = req.user.role === 'student' ? db.prepare('SELECT score, xp_awarded, completed_at FROM lesson_completions WHERE user_id = ? AND lesson_id = ?').get(req.user.id, id) : null;
  res.json({ lesson, questions, completion: completion || null });
});

app.get('/api/student/progress', requireStudent, (req, res) => {
  const completions = db.prepare(`SELECT lc.lesson_id, lc.score, lc.xp_awarded, lc.completed_at, l.title AS lesson_title, c.title AS course_title
    FROM lesson_completions lc JOIN lessons l ON l.id = lc.lesson_id JOIN courses c ON c.id = l.course_id
    WHERE lc.user_id = ? ORDER BY lc.completed_at DESC`).all(req.user.id);
  const attempts = db.prepare(`SELECT COUNT(*) AS attempts, COALESCE(ROUND(AVG(score)), 0) AS average_score
    FROM lesson_attempts WHERE user_id = ?`).get(req.user.id);
  const totalLessons = db.prepare('SELECT COUNT(*) AS n FROM lessons WHERE published = 1').get().n;
  res.json({ completions, attempts, totalLessons });
});

app.post('/api/lessons/:id/submit', requireStudent, (req, res) => {
  const lessonId = Number(req.params.id);
  const lesson = db.prepare(`SELECT l.id, l.xp FROM lessons l JOIN courses c ON c.id = l.course_id
    WHERE l.id = ? AND l.published = 1 AND c.published = 1`).get(lessonId);
  if (!lesson) return res.status(404).json({ error: 'Lesson not found.' });
  const questions = db.prepare('SELECT id, correct_index, explanation FROM questions WHERE lesson_id = ? ORDER BY sort_order, id').all(lessonId);
  if (questions.length === 0) return res.status(400).json({ error: 'This lesson does not have a quiz yet.' });
  const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
  if (answers.length !== questions.length || answers.some(a => !Number.isInteger(a) || a < 0 || a > 5)) return res.status(400).json({ error: 'Please answer every quiz question.' });
  const correct = questions.reduce((sum, q, i) => sum + (answers[i] === q.correct_index ? 1 : 0), 0);
  const score = Math.round((correct / questions.length) * 100);
  const passed = score >= 60;
  db.prepare('INSERT INTO lesson_attempts (user_id, lesson_id, score, total, passed) VALUES (?, ?, ?, ?, ?)').run(req.user.id, lessonId, score, questions.length, passed ? 1 : 0);
  let xpAwarded = 0;
  if (passed) {
    const firstCompletion = db.prepare('INSERT OR IGNORE INTO lesson_completions (user_id, lesson_id, score, xp_awarded) VALUES (?, ?, ?, ?)').run(req.user.id, lessonId, score, lesson.xp);
    if (firstCompletion.changes > 0) {
      xpAwarded = lesson.xp;
      db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(xpAwarded, req.user.id);
    } else {
      db.prepare('UPDATE lesson_completions SET score = MAX(score, ?) WHERE user_id = ? AND lesson_id = ?').run(score, req.user.id, lessonId);
    }
  }
  const feedback = questions.map((q, i) => ({ question_id: q.id, correct_index: q.correct_index, is_correct: answers[i] === q.correct_index, explanation: q.explanation }));
  res.json({ score, correct, total: questions.length, passed, xp_awarded: xpAwarded, feedback, user: publicUser(currentUser(req)) });
});

// Admin API: all write operations are protected by server-side role checks.
app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const stats = {
    students: db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'student'").get().n,
    courses: db.prepare('SELECT COUNT(*) AS n FROM courses').get().n,
    lessons: db.prepare('SELECT COUNT(*) AS n FROM lessons').get().n,
    completions: db.prepare('SELECT COUNT(*) AS n FROM lesson_completions').get().n
  };
  res.json({ stats });
});
app.get('/api/admin/courses', requireAdmin, (_req, res) => {
  const courses = db.prepare(`SELECT c.*, COUNT(DISTINCT l.id) AS lesson_count
    FROM courses c LEFT JOIN lessons l ON l.course_id = c.id
    GROUP BY c.id ORDER BY c.sort_order, c.id`).all();
  res.json({ courses });
});
app.post('/api/admin/courses', requireAdmin, (req, res) => {
  const checked = validateCourse(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.value;
  const result = db.prepare('INSERT INTO courses (title, description, level, category, icon, sort_order, published) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(v.title, v.description, v.level, v.category, v.icon, v.sort_order, v.published);
  res.status(201).json({ course: db.prepare('SELECT * FROM courses WHERE id = ?').get(result.lastInsertRowid) });
});
app.put('/api/admin/courses/:id', requireAdmin, (req, res) => {
  const checked = validateCourse(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.value;
  const result = db.prepare('UPDATE courses SET title=?, description=?, level=?, category=?, icon=?, sort_order=?, published=? WHERE id=?')
    .run(v.title, v.description, v.level, v.category, v.icon, v.sort_order, v.published, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Course not found.' });
  res.json({ course: db.prepare('SELECT * FROM courses WHERE id = ?').get(Number(req.params.id)) });
});
app.delete('/api/admin/courses/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM courses WHERE id = ?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Course not found.' });
  res.json({ ok: true });
});
app.get('/api/admin/courses/:id/lessons', requireAdmin, (req, res) => {
  const lessons = db.prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY sort_order, id').all(Number(req.params.id));
  res.json({ lessons });
});
app.post('/api/admin/courses/:id/lessons', requireAdmin, (req, res) => {
  const checked = validateLesson(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const course = db.prepare('SELECT id FROM courses WHERE id = ?').get(Number(req.params.id));
  if (!course) return res.status(404).json({ error: 'Course not found.' });
  const v = checked.value;
  const result = db.prepare('INSERT INTO lessons (course_id, title, summary, content, duration, xp, sort_order, published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(course.id, v.title, v.summary, v.content, v.duration, v.xp, v.sort_order, v.published);
  res.status(201).json({ lesson: db.prepare('SELECT * FROM lessons WHERE id=?').get(result.lastInsertRowid) });
});
app.put('/api/admin/lessons/:id', requireAdmin, (req, res) => {
  const checked = validateLesson(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.value;
  const result = db.prepare('UPDATE lessons SET title=?, summary=?, content=?, duration=?, xp=?, sort_order=?, published=? WHERE id=?')
    .run(v.title, v.summary, v.content, v.duration, v.xp, v.sort_order, v.published, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Lesson not found.' });
  res.json({ lesson: db.prepare('SELECT * FROM lessons WHERE id=?').get(Number(req.params.id)) });
});
app.delete('/api/admin/lessons/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM lessons WHERE id = ?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Lesson not found.' });
  res.json({ ok: true });
});
app.get('/api/admin/lessons/:id/questions', requireAdmin, (req, res) => {
  const questions = db.prepare('SELECT * FROM questions WHERE lesson_id = ? ORDER BY sort_order, id').all(Number(req.params.id))
    .map(q => ({ ...q, options: JSON.parse(q.options_json) }));
  res.json({ questions });
});
app.post('/api/admin/lessons/:id/questions', requireAdmin, (req, res) => {
  const checked = validateQuestion(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const lesson = db.prepare('SELECT id FROM lessons WHERE id = ?').get(Number(req.params.id));
  if (!lesson) return res.status(404).json({ error: 'Lesson not found.' });
  const v = checked.value;
  const result = db.prepare('INSERT INTO questions (lesson_id, prompt, options_json, correct_index, explanation, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
    .run(lesson.id, v.prompt, v.options_json, v.correct_index, v.explanation, v.sort_order);
  res.status(201).json({ question: db.prepare('SELECT * FROM questions WHERE id=?').get(result.lastInsertRowid) });
});
app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const checked = validateQuestion(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.value;
  const result = db.prepare('UPDATE questions SET prompt=?, options_json=?, correct_index=?, explanation=?, sort_order=? WHERE id=?')
    .run(v.prompt, v.options_json, v.correct_index, v.explanation, v.sort_order, Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Question not found.' });
  res.json({ ok: true });
});
app.delete('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM questions WHERE id = ?').run(Number(req.params.id));
  if (!result.changes) return res.status(404).json({ error: 'Question not found.' });
  res.json({ ok: true });
});
app.get('/api/admin/students', requireAdmin, (_req, res) => {
  const students = db.prepare(`SELECT u.id, u.username, u.email, u.xp, u.created_at,
      COUNT(DISTINCT lc.lesson_id) AS lessons_completed,
      COUNT(DISTINCT la.id) AS quiz_attempts
    FROM users u LEFT JOIN lesson_completions lc ON lc.user_id = u.id
    LEFT JOIN lesson_attempts la ON la.user_id = u.id
    WHERE u.role = 'student' GROUP BY u.id ORDER BY u.created_at DESC`).all();
  res.json({ students });
});

app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'], maxAge: isProduction ? '1h' : 0 }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

seedAdmin().then(() => {
  app.listen(PORT, () => console.log(`Tax Quest Academy running on http://localhost:${PORT}`));
}).catch(err => {
  console.error('Could not initialise the admin account:', err);
  process.exit(1);
});
