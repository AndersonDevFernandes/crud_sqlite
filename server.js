// ---------------------------------------------------------
// Backend mínimo com Express + SQLite (better-sqlite3).
// Expõe rotas para inserir e listar funcionários.
// Totalmente comentado para aprendizado.
// ---------------------------------------------------------

// Importa dependências
const express = require('express');   // Framework HTTP
const cors = require('cors');         // Libera chamadas do front (outras origens)
const Database = require('better-sqlite3'); // Driver SQLite síncrono, simples e rápido
const path = require('path');
const fs = require('fs');

// Instancia o app Express
const app = express();

// Middlewares globais
app.use(cors());            // Permite o front (outra origem) chamar a API
app.use(express.json());    // Faz parse de JSON no corpo das requisições

// Serve o index.html e arquivos estáticos da raiz do projeto
app.use(express.static(__dirname));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Cria/abre o arquivo do banco de dados SQLite (se não existir, será criado)
const db = new Database('cadastro.db');

// Cria a tabela se ainda não existir (DDL idempotente)
// Adicionamos a coluna 'name' aqui 
db.exec(`
  CREATE TABLE IF NOT EXISTS funcionarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    data TEXT,
    filhos INTEGER,
    email TEXT UNIQUE,
    position TEXT,
    salary REAL,
    department TEXT
  )
`);


// Função utilitária: valida formato básico de email
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Função utilitária: normaliza salário string para número (suporta vírgula)
function toNumberSalary(s) {
  if (typeof s === 'number') return s;
  if (typeof s !== 'string') return NaN;
  const cleaned = s.replace(/[^\d.,-]/g, '');
  const normalized = cleaned.replace(',', '.');
  return Number(normalized);
}

// -------------------- ROTAS --------------------

// [POST] /funcionarios  -> cadastra um novo funcionário
app.post('/funcionarios', (req, res) => {
  try {
    // 1. Desestruturamos todos os campos do corpo da requisição, incluindo 'name'
    const { name, data, filhos, email, position, salary, department } = req.body || {};

    // 2. Validações de todos os campos
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return res.status(400).json({ error: "Campo 'name' é obrigatório." });
    }
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      return res.status(400).json({ error: "Campo 'data' é obrigatório no formato YYYY-MM-DD." });
    }
    const filhosInt = Number(filhos);
    if (!Number.isInteger(filhosInt) || filhosInt < 0) {
      return res.status(400).json({ error: "Campo 'filhos' deve ser inteiro >= 0." });
    }
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: "Campo 'email' inválido." });
    }
    if (!position || typeof position !== 'string') {
      return res.status(400).json({ error: "Campo 'position' é obrigatório." });
    }
    if (!department || typeof department !== 'string') {
      return res.status(400).json({ error: "Campo 'department' é obrigatório." });
    }

    const salaryNum = toNumberSalary(salary);
    if (!Number.isFinite(salaryNum) || salaryNum <= 0) {
      return res.status(400).json({ error: "Campo 'salary' inválido." });
    }

    // 3. Prepara a instrução de inserção (SQL)
    // Adicionamos a coluna 'name' e o '?' para o valor
    const insert = db.prepare(`
      INSERT INTO funcionarios (name, data, filhos, email, position, salary, department)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    // 4. Executa a instrução com os valores
    // Passamos o 'name' como primeiro parâmetro
    const info = insert.run(name.trim(), data, filhosInt, email.trim(), position.trim(), salaryNum, department.trim());

    // 5. Retorna o funcionário recém-criado
    const getById = db.prepare(`SELECT * FROM funcionarios WHERE id = ?`);
    const created = getById.get(info.lastInsertRowid);

    return res.status(201).json(created);
  } catch (err) {
    if (String(err.message).includes('UNIQUE constraint failed: funcionarios.email')) {
      return res.status(409).json({ error: 'Email já cadastrado.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro interno ao cadastrar.' });
  }
});

// [GET] /funcionarios -> lista todos os funcionários
app.get('/funcionarios', (req, res) => {
  try {
    const rows = db.prepare(`SELECT * FROM funcionarios ORDER BY id DESC`).all();
    return res.json(rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro interno ao listar.' });
  }
});

// [GET] /funcionarios/:id -> obtém um funcionário por id
app.get('/funcionarios/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const row = db.prepare(`SELECT * FROM funcionarios WHERE id = ?`).get(id);
    if (!row) return res.status(404).json({ error: 'Não encontrado.' });
    return res.json(row);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro interno ao buscar.' });
  }
});

// Sobe o servidor HTTP na porta 3000
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API rodando em http://localhost:${PORT}`);
});