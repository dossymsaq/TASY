// Сынап көруге арналған үлгі деректер. Нақты мектепте іске қоспаңыз: npm run demo
const { q, hashPassword } = require('./db');
const excel = require('./excel');
if (q.get('SELECT 1 FROM courses')) { console.error('Базада курс бар, үлгі деректер қосылмады.'); process.exit(1); }
const t = Date.now(), pw = hashPassword('demo-1234');
const user = (role, name, phone, x = {}) => q.insert('users', { role, name, phone, password_hash: pw, created_at: t, ...x });
(async () => {
  const teacher = user('teacher', 'Мұғалім (үлгі)', '77000000010');
  const kid = user('student', 'Оқушы Үлгі', '77000000020', { grade: 6, link_code: 'DEMQ2345' });
  const parent = user('parent', 'Ата-ана (үлгі)', '77000000030');
  q.insert('children', { parent_id: parent, student_id: kid });
  const course_id = q.insert('courses', { title: 'НЗМ және РФММ интенсиві (үлгі)', target: 'nis', grade: 6, description: 'Математика, логика және тілдер. Апта сайын сынақ тест.', schedule: 'Дс, Ср, Жм 17:00', published: 1, created_at: t });
  q.insert('enrollments', { course_id, user_id: kid, status: 'active', created_at: t });
  const lesson_id = q.insert('lessons', { course_id, position: 1, title: 'Сандық тізбектер', body: 'Тізбектің заңын табу үшін көрші сандардың айырмасын қара.\n\n$2, 5, 11, 23$ тізбегінде айырмалар: $3, 6, 12$.', published: 1 });
  const { questions } = await excel.parse(await excel.template());
  const ids = questions.map(({ row, ...x }) => q.insert('questions', { ...x, options: JSON.stringify(x.options), answer: JSON.stringify(x.answer), author_id: teacher, created_at: t }));
  for (const [title, l] of [['Үй тапсырмасы 1', lesson_id], ['Mock 1', null]]) {
    const test_id = q.insert('tests', { course_id, lesson_id: l, title, duration_min: 30, max_attempts: 3, published: 1, created_at: t });
    ids.forEach((question_id, i) => q.insert('test_questions', { test_id, question_id, position: i + 1, points: 5 }));
  }
  console.log('Үлгі аккаунттар (құпиясөз: demo-1234)\nмұғалім +77000000010, оқушы +77000000020, ата-ана +77000000030');
})();
