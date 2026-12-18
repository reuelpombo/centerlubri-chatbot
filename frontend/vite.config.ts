import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O nome do repositório no GitHub deve ser exatamente: centerlubri-chatbot
export default defineConfig({
  plugins: [react()],
  base: '/centerlubri-chatbot/',
});
