# CenterLubri — Chatbot de pós-venda (MVP 1.1 SQLite)

Protótipo TypeScript com painel do profissional + conversa estilo WhatsApp. O objetivo é registrar a troca de óleo, informar a próxima quilometragem e acompanhar o cliente com atualização manual do hodômetro.

## Banco de dados: SQLite

Esta versão usa **SQLite local**. Você não precisa instalar MySQL, abrir o Workbench, criar conexão ou executar SQL manualmente. Na primeira inicialização, o backend cria automaticamente a pasta `backend/data/`, o arquivo `centerlubri.sqlite`, todas as tabelas e três clientes fictícios para demonstração.

O arquivo do banco fica em `backend/data/centerlubri.sqlite` e permanece salvo entre reinicializações. Para fazer backup, pare o servidor e copie esse arquivo.

## Requisitos
- Node.js 20 ou superior (recomendado Node 22 LTS)
- npm 10+

## Inicialização rápida — Windows
1. Extraia o ZIP em uma pasta, por exemplo `C:\Projetos\centerlubri-chatbot`.
2. Abra essa pasta no VS Code (ou abra um terminal dentro dela).
3. Copie `backend/.env.example` para `backend/.env`.
4. No terminal, execute:
   ```bash
   npm install
   ```
5. Inicie frontend e backend:
   ```bash
   npm run dev
   ```
6. Abra http://localhost:5173

A API fica em http://localhost:3000/api. A primeira inicialização cria o banco SQLite automaticamente. Não é necessário abrir o arquivo `.sqlite` nem executar `database/schema.sql`.

## Login demonstrativo
- E-mail: `admin@centerlubri.com`
- Senha: `CenterLubri@2026`

O hash da senha é gerado com bcryptjs e armazenado na tabela `users` do SQLite. O login é demonstrativo; antes de produção, implementar autenticação obrigatória nas rotas, gestão de usuários e troca de senha.

## Estrutura do banco
- `users`: usuários administrativos e operadores.
- `customers`: clientes, veículos, placas, quilometragem e próxima troca.
- `oil_services`: histórico de trocas de óleo.
- `odometer_readings`: histórico de leituras do hodômetro.
- `conversations` e `messages`: estrutura para histórico de conversas.
- `reminders`: estrutura para lembretes agendados.

O script `database/schema.sql` contém o schema SQLite para consulta e uso manual opcional. O backend executa a criação equivalente automaticamente.

## IA opcional
Sem chave de IA, o assistente usa respostas locais baseadas nos dados do cliente. Para ativar integração OpenAI, configure no `backend/.env`:
```env
OPENAI_API_KEY=sua_chave
OPENAI_MODEL=gpt-4o-mini
```

## Estrutura
```text
centerlubri-chatbot/
├── assets/logo-centerlubri.webp
├── database/schema.sql
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── src/server.ts
├── frontend/
│   ├── public/logo-centerlubri.webp
│   └── src/ (React + TypeScript)
├── package.json
└── README.md
```

## Fluxo da versão 1.0
1. Recepção cadastra cliente e veículo.
2. Cliente recebe boas-vindas (mensagem demonstrativa no chat web).
3. Mecânico finaliza serviço e registra km, óleo e intervalo recomendado.
4. Sistema calcula `next_service_km = service_km + interval_km`.
5. Chat apresenta mensagem de veículo pronto e previsão da próxima troca.
6. Cliente informa km atual manualmente; o sistema salva cada leitura.

## Limitações importantes
- Este é um mockup/MVP. Não envia mensagens pelo WhatsApp real nem executa lembretes em segundo plano.
- O botão de foto representa a simulação; ainda não há upload/OCR de hodômetro.
- Para WhatsApp real, configurar WhatsApp Business Platform, webhook, templates aprovados e consentimento explícito.
- Para lembretes automáticos, adicionar agendador/fila e logs de entrega.
- Intervalos de troca variam por veículo, óleo, uso e fabricante. O sistema usa o intervalo informado pelo profissional; não presume que 10.000 km é universal.
- Usar dados fictícios nesta demonstração. Antes de produção, implementar controle de acesso, proteção das rotas, rate limit, backups e adequação à LGPD.

## Publicar demonstração no GitHub Pages

Consulte `GITHUB-PAGES.md`. O repositório deve se chamar `centerlubri-chatbot` para corresponder ao caminho configurado em `frontend/vite.config.ts`.

**Importante:** GitHub Pages publica somente o frontend. Backend Node.js e SQLite precisam de hospedagem separada; nesta publicação, a interface usa os dados fictícios locais do modo demonstração.
