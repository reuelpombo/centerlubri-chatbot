import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.FRONTEND_URL?.split(',') || 'http://localhost:5173' }));
app.use(express.json({ limit: '5mb' }));
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbFile = process.env.SQLITE_FILE
  ? path.resolve(process.env.SQLITE_FILE)
  : path.resolve(__dirname, '../data/centerlubri.sqlite');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new Database(dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

type Customer = {
  id: number; name: string; phone: string; plate: string; vehicle: string; year: number;
  currentKm: number; lastServiceKm: number; nextServiceKm: number; oil: string;
  lastServiceAt: string; status: string;
};
type Service = { id: number; customerId: number; km: number; oil: string; intervalKm: number; nextKm: number; notes: string; createdAt: string };

function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'operator', active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL,
      plate TEXT NOT NULL UNIQUE, vehicle TEXT NOT NULL, year INTEGER NOT NULL,
      current_km INTEGER NOT NULL DEFAULT 0, last_service_km INTEGER NOT NULL DEFAULT 0,
      next_service_km INTEGER NOT NULL, oil TEXT NOT NULL, last_service_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Em acompanhamento', consent_whatsapp INTEGER NOT NULL DEFAULT 0,
      consent_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
    CREATE INDEX IF NOT EXISTS idx_customers_next_km ON customers(next_service_km);
    CREATE TABLE IF NOT EXISTS oil_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, km INTEGER NOT NULL,
      oil TEXT NOT NULL, interval_km INTEGER NOT NULL, next_km INTEGER NOT NULL, notes TEXT,
      service_date TEXT NOT NULL, created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_services_customer_date ON oil_services(customer_id, service_date);
    CREATE TABLE IF NOT EXISTS odometer_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL, km INTEGER NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual', image_url TEXT,
      captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL,
      channel TEXT NOT NULL DEFAULT 'web_demo', status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
      direction TEXT NOT NULL, body TEXT NOT NULL, provider_message_id TEXT,
      sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER NOT NULL,
      reminder_type TEXT NOT NULL, scheduled_at TEXT NOT NULL, sent_at TEXT,
      status TEXT NOT NULL DEFAULT 'pending', payload TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(status, scheduled_at);
  `);
}

const toCustomer = (r: any): Customer => ({
  id: Number(r.id), name: r.name, phone: r.phone, plate: r.plate, vehicle: r.vehicle,
  year: Number(r.year), currentKm: Number(r.current_km), lastServiceKm: Number(r.last_service_km),
  nextServiceKm: Number(r.next_service_km), oil: r.oil, lastServiceAt: String(r.last_service_at).slice(0, 10), status: r.status,
});
const toService = (r: any): Service => ({
  id: Number(r.id), customerId: Number(r.customer_id), km: Number(r.km), oil: r.oil,
  intervalKm: Number(r.interval_km), nextKm: Number(r.next_km), notes: r.notes || '', createdAt: r.service_date,
});
function getCustomer(id: number): Customer | undefined {
  const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  return row ? toCustomer(row) : undefined;
}
function allCustomers(): Customer[] {
  return (db.prepare('SELECT * FROM customers ORDER BY id DESC').all() as any[]).map(toCustomer);
}
function seedDemoData(adminHash: string) {
  db.prepare(`INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')`)
    .run('Administrador CenterLubri', 'admin@centerlubri.com', adminHash);
  const count = Number((db.prepare('SELECT COUNT(*) AS total FROM customers').get() as any).total);
  if (count > 0) return;
  const insertCustomer = db.prepare(`INSERT INTO customers
    (name,phone,plate,vehicle,year,current_km,last_service_km,next_service_km,oil,last_service_at,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  const insertService = db.prepare(`INSERT INTO oil_services(customer_id,km,oil,interval_km,next_km,notes,service_date)
    VALUES(?,?,?,?,?,?,?)`);
  const samples = [
    ['Mariana Costa','(51) 99912-3456','IYZ-4A21','Honda Civic EXL',2021,68420,65000,75000,'5W30 Sintético','2026-11-20','Em acompanhamento'],
    ['Rafael Mendes','(51) 99876-5432','JAK-8B92','Chevrolet Onix LT',2022,41200,40000,50000,'5W30 Sintético','2026-12-02','Aguardando retorno'],
    ['Camila Rocha','(51) 99123-7788','ABC-1D23','Toyota Corolla XEi',2020,92300,90000,100000,'0W20 Sintético','2026-10-14','Em acompanhamento'],
  ];
  const transaction = db.transaction(() => {
    for (const row of samples) {
      const result = insertCustomer.run(...row);
      insertService.run(result.lastInsertRowid, row[6], row[8], 10000, row[7], 'Troca de óleo e filtro (dado fictício).', row[9]);
    }
  });
  transaction();
}

function localReply(q: string, c: Customer) {
  const s = q.toLowerCase(); const left = Math.max(0, c.nextServiceKm - c.currentKm);
  if (/quando|próxima|proxima|troca|voltar/.test(s)) return `Olá, ${c.name.split(' ')[0]}! 🚗 Sua última troca foi registrada em ${new Date(c.lastServiceAt + 'T12:00:00').toLocaleDateString('pt-BR')}, com ${c.lastServiceKm.toLocaleString('pt-BR')} km. A próxima está prevista para ${c.nextServiceKm.toLocaleString('pt-BR')} km, usando óleo ${c.oil}. A leitura mais recente é ${c.currentKm.toLocaleString('pt-BR')} km; faltam aproximadamente ${left.toLocaleString('pt-BR')} km. A recomendação final deve seguir o manual do fabricante e as condições de uso.`;
  if (/óleo|oleo|viscosidade/.test(s)) return `Na última visita do seu ${c.vehicle}, registramos o óleo ${c.oil}. Confirme sempre a especificação no manual do fabricante e com a equipe CenterLubri.`;
  if (/quilometr|hod[oô]metro|km/.test(s)) return `A última leitura registrada para ${c.plate} é ${c.currentKm.toLocaleString('pt-BR')} km. Se já rodou mais, informe a quilometragem atual ou envie uma foto nítida do painel para atualizarmos a previsão.`;
  if (/agend|horário|visita/.test(s)) return 'Será um prazer receber você! Entre em contato com a equipe CenterLubri pelo telefone (51) 3333-2020 para confirmar horários e disponibilidade.';
  return `Oi, ${c.name.split(' ')[0]}! Sou o assistente virtual da CenterLubri. Posso consultar sua próxima troca, explicar o óleo registrado, atualizar sua quilometragem ou orientar sobre uma visita. Como posso ajudar?`;
}
async function assistantReply(message: string, c: Customer) {
  if (!process.env.OPENAI_API_KEY) return localReply(message, c);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4o-mini', temperature: .3, messages: [
        { role: 'system', content: `Você é o assistente de pós-venda da CenterLubri. Responda em português brasileiro, com simpatia e objetividade. Use somente estes dados fictícios: cliente ${c.name}; veículo ${c.vehicle} ${c.year}; placa ${c.plate}; última troca ${c.lastServiceKm} km; próxima ${c.nextServiceKm} km; km atual ${c.currentKm}; óleo registrado ${c.oil}. Nunca invente especificação técnica nem altere intervalos; recomende conferir o manual do fabricante. Se não souber, encaminhe para a equipe. Não afirme que mensagens reais foram enviadas.` },
        { role: 'user', content: message },
      ] }),
    });
    if (!response.ok) throw new Error('IA indisponível');
    const data: any = await response.json(); return data.choices?.[0]?.message?.content || localReply(message, c);
  } catch { return localReply(message, c); }
}

app.get('/api/health', (_req, res) => res.json({ ok: true, mode: 'sqlite', database: path.basename(dbFile), ai: !!process.env.OPENAI_API_KEY }));
app.post('/api/auth/login', async (req, res) => {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(8) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Dados de login inválidos.' });
  const user: any = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(parsed.data.email);
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) return res.status(401).json({ message: 'E-mail ou senha incorretos.' });
  const token = jwt.sign({ sub: String(user.id), role: user.role }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { name: user.name, email: user.email } });
});
app.get('/api/customers', (_req, res) => res.json(allCustomers()));
app.get('/api/customers/:id', (req, res) => {
  const c = getCustomer(Number(req.params.id));
  if (!c) return res.status(404).json({ message: 'Cliente não encontrado.' });
  res.json(c);
});
app.post('/api/customers', (req, res) => {
  const schema = z.object({ name: z.string().min(3), phone: z.string().min(8), plate: z.string().min(7), vehicle: z.string().min(2), year: z.number(), currentKm: z.number().nonnegative(), lastServiceKm: z.number().nonnegative(), nextServiceKm: z.number().positive(), oil: z.string(), lastServiceAt: z.string(), status: z.string() });
  const p = schema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Confira os dados do cadastro.' });
  try {
    const d = p.data;
    const result = db.prepare(`INSERT INTO customers(name,phone,plate,vehicle,year,current_km,last_service_km,next_service_km,oil,last_service_at,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .run(d.name, d.phone, d.plate, d.vehicle, d.year, d.currentKm, d.lastServiceKm, d.nextServiceKm, d.oil, d.lastServiceAt, d.status);
    res.status(201).json(getCustomer(Number(result.lastInsertRowid)));
  } catch (error: any) {
    if (String(error?.code).includes('SQLITE_CONSTRAINT_UNIQUE')) return res.status(409).json({ message: 'Já existe um veículo cadastrado com essa placa.' });
    throw error;
  }
});
app.post('/api/customers/:id/complete-service', (req, res) => {
  const p = z.object({ km: z.number().positive(), oil: z.string().min(2), intervalKm: z.number().positive(), notes: z.string().optional() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Dados de serviço inválidos.' });
  const c = getCustomer(Number(req.params.id));
  if (!c) return res.status(404).json({ message: 'Cliente não encontrado.' });
  const nextKm = p.data.km + p.data.intervalKm; const date = new Date().toISOString().slice(0, 10);
  const tx = db.transaction(() => {
    db.prepare(`UPDATE customers SET current_km=?,last_service_km=?,next_service_km=?,oil=?,last_service_at=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(p.data.km, p.data.km, nextKm, p.data.oil, date, 'Em acompanhamento', c.id);
    db.prepare(`INSERT INTO oil_services(customer_id,km,oil,interval_km,next_km,notes,service_date) VALUES(?,?,?,?,?,?,?)`)
      .run(c.id, p.data.km, p.data.oil, p.data.intervalKm, nextKm, p.data.notes || '', date);
  });
  tx(); res.json({ ok: true, customer: getCustomer(c.id), message: 'Serviço registrado.' });
});
app.post('/api/customers/:id/odometer', (req, res) => {
  const p = z.object({ km: z.number().positive() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Quilometragem inválida.' });
  const c = getCustomer(Number(req.params.id));
  if (!c) return res.status(404).json({ message: 'Cliente não encontrado.' });
  if (p.data.km < c.currentKm) return res.status(400).json({ message: 'A quilometragem não pode ser menor que a última leitura.' });
  const tx = db.transaction(() => {
    db.prepare('UPDATE customers SET current_km=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(p.data.km, c.id);
    db.prepare(`INSERT INTO odometer_readings(customer_id,km,source) VALUES(?,?,'manual')`).run(c.id, p.data.km);
  });
  tx(); const updated = getCustomer(c.id)!;
  res.json({ ok: true, customer: updated, kmToNext: Math.max(0, updated.nextServiceKm - p.data.km) });
});
app.get('/api/customers/:id/services', (req, res) => {
  const rows = db.prepare('SELECT * FROM oil_services WHERE customer_id=? ORDER BY service_date DESC,id DESC').all(Number(req.params.id));
  res.json((rows as any[]).map(toService));
});
app.post('/api/chat', async (req, res) => {
  const p = z.object({ customerId: z.number().int().positive(), message: z.string().min(1).max(2000) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ message: 'Mensagem inválida.' });
  const c = getCustomer(p.data.customerId);
  if (!c) return res.status(404).json({ message: 'Cliente não encontrado.' });
  const reply = await assistantReply(p.data.message, c);
  res.json({ reply, provider: process.env.OPENAI_API_KEY ? 'openai' : 'local' });
});
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err); res.status(500).json({ message: 'Erro interno do servidor.' });
});

async function start() {
  initializeDatabase();
  const adminHash = await bcrypt.hash('CenterLubri@2026', 10);
  seedDemoData(adminHash);
  app.listen(PORT, () => console.log(`CenterLubri API em http://localhost:${PORT} | SQLite: ${dbFile}`));
}
start().catch((error) => { console.error('Falha ao inicializar SQLite:', error); process.exit(1); });
