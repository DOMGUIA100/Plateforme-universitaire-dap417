// Interface -> API Gateway (pile docker compose). Port différent : GATEWAY_URL=http://localhost:8090 npm run start:gateway
// (PowerShell : $env:GATEWAY_URL='http://localhost:8090' ; npm run start:gateway).
const target = process.env.GATEWAY_URL ?? 'http://localhost:8080';

export default {
  '/api': { target, secure: false, changeOrigin: true, logLevel: 'info' },
};
