'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');

const dbPath = path.resolve(process.env.DB_PATH || './data/taxquest.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student' CHECK(role IN ('student','admin')),
  xp INTEGER NOT NULL DEFAULT 0,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  level INTEGER NOT NULL DEFAULT 1,
  category TEXT NOT NULL DEFAULT 'Taxation',
  icon TEXT NOT NULL DEFAULT '📘',
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  duration INTEGER NOT NULL DEFAULT 10,
  xp INTEGER NOT NULL DEFAULT 50,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS lesson_completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0,
  xp_awarded INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS lesson_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  score INTEGER NOT NULL,
  total INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  attempted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_lessons_course ON lessons(course_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_questions_lesson ON questions(lesson_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_completions_user ON lesson_completions(user_id);
`);

const seedCourses = [
  {
    title: 'Taxation Starter Zone', level: 1, category: 'Beginner', icon: '🌱',
    description: 'Build a strong foundation: what tax means, why governments collect it, and the language used in taxation.',
    lessons: [
      { title: 'Your First Tax Lesson', summary: 'Understand tax, taxation and public revenue.', duration: 8, xp: 40,
        content: `Welcome to Tax Quest! Tax is a compulsory payment imposed under law by a government to finance public needs. Taxation is the system used to create, assess and collect those taxes.\n\nWhy do governments collect taxes? To fund public services such as schools, hospitals, roads, public safety and administration. Taxation can also support economic policy and the fair distribution of resources.\n\nRemember: a tax is not normally a payment for one specific service delivered directly to the person paying it. The benefit is generally shared across society.\n\nKEY WORDS\n• Tax: a compulsory government charge created by law.\n• Taxpayer: a person or entity responsible for tax under the law.\n• Revenue: money received by the government.\n• Tax year: the period used by the relevant tax law to measure income or activity.`,
        questions: [
          ['What is tax?', ['A voluntary donation', 'A compulsory payment under law', 'A private loan', 'A shop discount'], 1, 'Tax is a compulsory payment imposed under law.'],
          ['Which is a common purpose of taxation?', ['Funding public services', 'Giving every person a private salary', 'Replacing all businesses', 'Making all prices zero'], 0, 'Tax revenue helps pay for public services and government functions.'],
          ['What does government revenue mean?', ['Money received by government', 'A student grade', 'A bank password', 'A shop inventory list'], 0, 'Revenue is money received by an organisation or government.']
        ]
      },
      { title: 'Direct and Indirect Taxes', summary: 'Tell the difference between taxes on income and taxes on spending.', duration: 10, xp: 50,
        content: `Taxes are commonly grouped as direct or indirect. A direct tax is imposed on a person or organisation and is generally paid by the person or organisation legally responsible for it. Income tax is a familiar example.\n\nAn indirect tax is charged in relation to goods or services. A seller may collect it and pass it to the relevant authority, while the cost may be borne partly or fully by the customer. Sales tax is a familiar example.\n\nEXAMPLE\nA person pays income tax on taxable income: this is a direct-tax example. A customer buys a taxable product and pays a price that includes sales tax: this is an indirect-tax example.\n\nThe legal treatment and exact scope of each tax depend on the applicable law and tax period.`,
        questions: [
          ['Income tax is commonly classified as:', ['Direct tax', 'Indirect tax', 'A donation', 'A fine'], 0, 'Income tax is a common example of a direct tax.'],
          ['Sales tax is commonly classified as:', ['Direct tax', 'Indirect tax', 'Property ownership', 'A bank deposit'], 1, 'Sales tax is an indirect tax on taxable supplies or transactions.'],
          ['Who may collect an indirect tax at the point of sale?', ['A seller', 'Only a school teacher', 'A customer’s neighbour', 'No one'], 0, 'A registered seller may collect tax where the law requires it.']
        ]
      }
    ]
  },
  {
    title: 'Pakistan Tax Explorer', level: 2, category: 'Foundation', icon: '🇵🇰',
    description: 'Explore the tax framework in Pakistan, the role of FBR, tax registration and return basics.',
    lessons: [
      { title: 'Who Manages Federal Taxes?', summary: 'Learn the role of the Federal Board of Revenue.', duration: 10, xp: 55,
        content: `The Federal Board of Revenue (FBR) is Pakistan’s federal tax authority. It administers federal taxes and customs-related functions assigned by law.\n\nIts work includes taxpayer registration, receiving returns and statements, collecting federal revenue, audits and enforcement, and providing information and services to taxpayers.\n\nProvincial and local authorities also administer certain taxes. Therefore, not every tax in Pakistan is collected by FBR.\n\nPRACTICAL NOTE\nAlways confirm which authority administers a particular tax before registration, filing or payment. Use official government sources for current procedures.`,
        questions: [
          ['What does FBR stand for?', ['Federal Board of Revenue', 'Finance Banking Register', 'Federal Business Rules', 'Foreign Budget Review'], 0, 'FBR means Federal Board of Revenue.'],
          ['Does FBR administer every tax in Pakistan?', ['Yes, every single tax', 'No, provincial and local authorities also administer taxes', 'Only school fees', 'Only private bank charges'], 1, 'Some taxes are administered by provincial or local authorities.'],
          ['Where should a learner verify current filing procedures?', ['Official government sources', 'Unverified social-media comments only', 'Old notes only', 'A random message'], 0, 'Use current official government guidance before filing.']
        ]
      },
      { title: 'Taxpayer, NTN and Registration', summary: 'Understand taxpayer identity and why correct registration matters.', duration: 11, xp: 60,
        content: `A taxpayer is a person or entity that has responsibilities under a tax law. Registration is the process of recording the taxpayer’s relevant details with the proper tax authority.\n\nIn Pakistan, NTN is commonly used to refer to a National Tax Number or tax registration identifier, depending on the taxpayer and applicable system. An individual’s CNIC may be used as the tax identifier in FBR systems.\n\nRegistration does not automatically mean that every person must pay tax. Tax liability depends on the applicable law, income, transactions, exemptions and other facts.\n\nPRACTICAL CHECKLIST\n• Use accurate personal or business details.\n• Keep records and supporting documents.\n• Protect login credentials and verification codes.\n• Check the official portal for current requirements.`,
        questions: [
          ['What is the main purpose of tax registration?', ['To record taxpayer details with the authority', 'To guarantee a loan', 'To create a social-media account', 'To avoid keeping records'], 0, 'Registration records relevant taxpayer details.'],
          ['Does registration always mean tax is payable?', ['Yes, in every case', 'No, liability depends on law and facts', 'Only on weekends', 'Only for students'], 1, 'Registration and actual tax liability are different questions.'],
          ['What should be protected carefully?', ['Tax portal passwords and verification codes', 'Public road signs', 'Weather forecasts', 'Printed advertisements'], 0, 'Never share passwords or one-time verification codes.']
        ]
      }
    ]
  },
  {
    title: 'Income Tax Workshop', level: 3, category: 'Intermediate', icon: '🧮',
    description: 'Practise income classification, taxable income and basic tax computations.',
    lessons: [
      { title: 'Income and Taxable Income', summary: 'Separate total receipts, exempt amounts and taxable income.', duration: 12, xp: 70,
        content: `Income tax is generally charged on income according to the applicable tax law. Before calculating tax, identify the income source and the rules that apply to it.\n\nA simplified learning model is: Taxable Income = Total income included by law − allowable deductions or reliefs. This is only a teaching formula; actual rules may require classification, adjustments, limits and specific conditions.\n\nWORKED EXAMPLE (illustrative only)\nSalary: Rs. 600,000\nOther taxable income: Rs. 80,000\nAssumed allowable deduction: Rs. 20,000\nIllustrative taxable income = 600,000 + 80,000 − 20,000 = Rs. 660,000.\n\nDo not treat this example as an official return computation. Actual treatment depends on the applicable tax year and law.`,
        questions: [
          ['Which amount is used as the starting point in the simplified example?', ['Total income included by law', 'Only a bank balance', 'The price of a car', 'A student’s XP'], 0, 'Identify income included by law before applying allowable deductions.'],
          ['In the example, what is Rs. 600,000?', ['Salary', 'Tax rate', 'Fine', 'Tax refund'], 0, 'The example lists Rs. 600,000 as salary.'],
          ['Is the simplified formula a substitute for current tax law?', ['Yes', 'No, actual rules and conditions must be checked', 'Only for companies', 'Only for imports'], 1, 'Real computations require the applicable law and tax-year rules.']
        ]
      },
      { title: 'Tax Rate and Tax Liability', summary: 'Calculate a simple illustrative tax amount using a given rate.', duration: 10, xp: 70,
        content: `A tax rate is the percentage or amount applied under a tax rule. Tax liability is the amount legally due after applying the relevant provisions, credits, adjustments and payments.\n\nBASIC PRACTICE FORMULA\nIllustrative tax = taxable amount × assumed rate ÷ 100.\n\nEXAMPLE\nAssumed taxable amount: Rs. 800,000\nAssumed flat practice rate: 5%\nIllustrative tax = 800,000 × 5 ÷ 100 = Rs. 40,000.\n\nThe 5% rate is selected only for arithmetic practice. It is not presented as a current Pakistani tax rate. Real income-tax systems may use slabs, fixed amounts, credits and special rules.`,
        questions: [
          ['What is the practice formula for a flat percentage rate?', ['Taxable amount × rate ÷ 100', 'Rate + 100', 'Taxable amount ÷ 0', 'Income × 0'], 0, 'Convert the percentage to a decimal by dividing the rate by 100.'],
          ['What is 5% of Rs. 800,000?', ['Rs. 4,000', 'Rs. 40,000', 'Rs. 400,000', 'Rs. 800,000'], 1, '800,000 × 5 ÷ 100 = 40,000.'],
          ['The 5% rate in this lesson is:', ['An official current tax slab', 'An assumed practice rate', 'A late-filing penalty', 'A registration fee'], 1, 'It is an assumed rate used only to practise arithmetic.']
        ]
      }
    ]
  },
  {
    title: 'Business Tax & Sales Tax', level: 4, category: 'Advanced', icon: '🏢',
    description: 'Study business records, sales tax concepts, invoices and withholding at a learning level.',
    lessons: [
      { title: 'Sales Tax: The Supply Chain', summary: 'Understand taxable supplies, collection and documentation.', duration: 13, xp: 80,
        content: `Sales tax is an indirect tax applied to specified supplies, imports or transactions under the relevant law. The exact tax treatment depends on the product or service, registration status, place and time of supply, exemptions and applicable rules.\n\nA tax invoice is an important record. Depending on the law, it may contain supplier details, registration information, description of goods or services, value, tax amount and date.\n\nBUSINESS HABIT\nKeep invoices, purchase records, sales records and payment evidence organised. Reconcile records regularly and use the official tax portal or professional advice for compliance decisions.`,
        questions: [
          ['Sales tax is generally what type of tax?', ['Indirect tax', 'A personal gift', 'A salary', 'A loan'], 0, 'Sales tax is generally categorised as an indirect tax.'],
          ['Why are tax invoices important?', ['They support transaction records and compliance', 'They replace all laws', 'They guarantee a refund', 'They erase accounting records'], 0, 'Invoices provide evidence about the supply and tax charged.'],
          ['What determines the exact sales-tax treatment?', ['Applicable law and transaction facts', 'The customer’s favourite colour', 'The seller’s music choice', 'The day of the week only'], 0, 'Tax treatment depends on law and transaction-specific facts.']
        ]
      },
      { title: 'Withholding Tax Basics', summary: 'Learn how tax may be deducted or collected at source.', duration: 12, xp: 80,
        content: `Withholding tax is tax deducted or collected by a person designated under law when making specified payments or transactions. The person deducting or collecting it may have duties to deposit the amount and submit required statements or records.\n\nThe rate, threshold, exemption, adjustment and compliance process can change by tax year and transaction category. Never assume one rate applies to every payment.\n\nPRACTICE SCENARIO\nA business makes a payment that falls within a withholding provision. It checks the current law, determines whether deduction is required, records the deduction and deposits/reports it as required.`,
        questions: [
          ['Withholding tax is commonly deducted or collected:', ['At source on specified payments or transactions', 'Only after retirement', 'Only by students', 'Only on gifts between friends'], 0, 'Withholding tax is collected at source where the law requires it.'],
          ['Should one rate be assumed for all payments?', ['Yes', 'No, category and tax year matter', 'Only on Fridays', 'Only for cash payments'], 1, 'Rates and conditions depend on the applicable provision.'],
          ['What should a business keep?', ['Payment and deduction records', 'No records', 'Only advertisements', 'Personal passwords of customers'], 0, 'Good records support compliance and reconciliation.']
        ]
      }
    ]
  },
  {
    title: 'Professional Tax Practice', level: 5, category: 'Professional', icon: '🏆',
    description: 'Apply professional habits through document checks, case studies and compliance workflows.',
    lessons: [
      { title: 'Build a Tax File', summary: 'Organise source documents and create a reliable workpaper trail.', duration: 15, xp: 100,
        content: `A professional tax file should make it possible for another reviewer to understand the work performed and the evidence used. The exact document list depends on the taxpayer and tax matter.\n\nA basic file may include client identification and authorisation, prior returns, income evidence, expense records, bank statements, invoices, tax deductions, correspondence and a computation working paper.\n\nPROFESSIONAL WORKFLOW\n1. Confirm the client’s identity and authority to act.\n2. Define the tax period and scope.\n3. Collect and check documents.\n4. Reconcile figures to source records.\n5. Research current official law and guidance.\n6. Prepare, review and explain the return or advice.\n7. Keep records securely and respect confidentiality.`,
        questions: [
          ['Why keep a tax workpaper file?', ['To show evidence and steps behind the work', 'To hide amounts', 'To replace the tax authority', 'To avoid client approval'], 0, 'A workpaper file makes the work traceable and reviewable.'],
          ['What should be confirmed before acting for a client?', ['Identity and authority to act', 'Favourite sports team', 'Social-media password', 'Phone wallpaper'], 0, 'Identity and proper authorisation are essential professional checks.'],
          ['What is a professional duty?', ['Protect client confidentiality', 'Share client passwords publicly', 'Invent supporting records', 'Ignore current law'], 0, 'Tax professionals must protect confidential information.']
        ]
      },
      { title: 'Tax Case Study: Review Before Filing', summary: 'Use a structured checklist to spot missing information.', duration: 15, xp: 110,
        content: `CASE STUDY\nA small business owner provides a sales summary, a bank statement and some invoices. The totals do not agree. The owner asks you to file immediately.\n\nA responsible professional does not guess or create unsupported figures. Ask for missing invoices, reconcile the sales records with bank and accounting records, identify timing differences, document explanations and review the applicable filing rules.\n\nDECISION RULE\nIf information is incomplete or inconsistent, pause and resolve the issue. Explain what evidence is needed and keep a record of the work. Escalate complex legal questions to a qualified tax professional.\n\nThis educational case does not provide individual tax or legal advice.`,
        questions: [
          ['What should you do when totals do not agree?', ['Reconcile and request supporting evidence', 'Guess a number', 'Delete the records', 'File without checking'], 0, 'Resolve inconsistencies and document the evidence before filing.'],
          ['Should unsupported figures be invented?', ['Yes', 'No'], 1, 'Never invent figures or supporting documents.'],
          ['What should happen with a complex legal issue?', ['Escalate to a qualified professional', 'Ignore it', 'Ask a stranger for a password', 'Change the numbers'], 0, 'Complex legal issues should be referred to a qualified professional.']
        ]
      }
    ]
  }
];

function seedContent() {
  const courseCount = db.prepare('SELECT COUNT(*) AS n FROM courses').get().n;
  if (courseCount === 0) {
    const insertCourse = db.prepare('INSERT INTO courses (title, description, level, category, icon, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    const insertLesson = db.prepare('INSERT INTO lessons (course_id, title, summary, content, duration, xp, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const insertQuestion = db.prepare('INSERT INTO questions (lesson_id, prompt, options_json, correct_index, explanation, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    const seed = db.transaction(() => {
      seedCourses.forEach((course, cIndex) => {
        const c = insertCourse.run(course.title, course.description, course.level, course.category, course.icon, cIndex + 1);
        course.lessons.forEach((lesson, lIndex) => {
          const l = insertLesson.run(c.lastInsertRowid, lesson.title, lesson.summary, lesson.content, lesson.duration, lesson.xp, lIndex + 1);
          lesson.questions.forEach((q, qIndex) => insertQuestion.run(l.lastInsertRowid, q[0], JSON.stringify(q[1]), q[2], q[3], qIndex + 1));
        });
      });
    });
    seed();
  }
}

async function seedAdmin() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  const exists = db.prepare('SELECT id FROM users WHERE role = ? LIMIT 1').get('admin');
  if (!exists) {
    if (process.env.NODE_ENV === 'production' && (!process.env.ADMIN_PASSWORD || password === 'admin123')) {
      throw new Error('Set a strong ADMIN_PASSWORD environment variable before the first production start.');
    }
    const hash = await bcrypt.hash(password, 12);
    db.prepare(`INSERT INTO users (username, email, password_hash, role, must_change_password) VALUES (?, ?, ?, 'admin', 1)`)
      .run(username, null, hash);
    console.log(`Initial admin account created for username: ${username}`);
    console.log('The admin must change the initial password at first login.');
  }
}

seedContent();

module.exports = { db, seedAdmin };
