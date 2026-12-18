# Publicar a demonstração no GitHub Pages

1. Crie um repositório público chamado **centerlubri-chatbot**.
2. Envie todo o conteúdo desta pasta para a raiz do repositório (incluindo `.github`).
3. No GitHub, abra **Settings > Pages**.
4. Em **Build and deployment > Source**, selecione **GitHub Actions**.
5. Abra a aba **Actions**, aguarde o workflow `Deploy CenterLubri to GitHub Pages` ficar verde.
6. O endereço será `https://SEU-USUARIO.github.io/centerlubri-chatbot/`.

## Limitações desta publicação

O GitHub Pages hospeda apenas arquivos estáticos. Esta publicação serve como demonstração do frontend: clientes fictícios e interações ficam no navegador e não são persistidos no SQLite. O backend TypeScript, o arquivo SQLite, login seguro e integrações de IA/WhatsApp não rodam no GitHub Pages. Para produção, hospede o backend em um serviço compatível com Node.js e SQLite persistente (ou migre para um banco gerenciado) e configure `VITE_API_URL` com a URL pública da API antes do build.
