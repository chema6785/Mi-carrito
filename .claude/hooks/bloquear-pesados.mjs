// Hook PreToolUse (Bash/PowerShell): no deja leer desde la terminal los archivos enormes u obsoletos.
// Completa las reglas deny de Read/Grep de settings.json, que no cubren comandos de terminal.
// Sale con código 2 para bloquear; git, ls, cp, etc. siguen permitidos porque no vuelcan el contenido.
let datos = '';
process.stdin.on('data', c => datos += c).on('end', () => {
  let cmd = '';
  try { cmd = JSON.parse(datos).tool_input?.command || ''; } catch { process.exit(0); }
  const pesado = /www[\/](ocr|pdf)\b|zxing\.min\.js|android-icons|\.traineddata|supabase\.sql|supabase-[234]-[\w-]*\.sql/i;
  const lee = /\b(cat|head|tail|less|more|grep|egrep|rg|sed|awk|strings|od|xxd|hexdump|base64|wc|type|Get-Content|gc|Select-String|sls|Format-Hex)\b/i;
  if (pesado.test(cmd) && lee.test(cmd)) {
    console.error('Bloqueado por .claude/hooks/bloquear-pesados.mjs: ese archivo es una librería incluida o un SQL antiguo y gastaría muchos tokens. Para el esquema usa supabase-5-esquema-completo.sql.');
    process.exit(2);
  }
  process.exit(0);
});
