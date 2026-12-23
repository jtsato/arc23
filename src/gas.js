#!/usr/bin/env node
// Gera a pasta gas/, uma cópia do editor pronta para o Google Apps Script. Uso: node gas.js [--check]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ler=f=>fs.readFileSync(path.join(__dirname,f),'utf8');

// O Apps Script trata // dentro de `...` como início de comentário e quebra o código.
// Aqui, // vira \/\/ dentro de textos, que dá o mesmo resultado, e os comentários de verdade saem.
function limpa(js){
  let o='',i=0;const pilha=[];let ant='';
  const texto=(fim)=>{for(;i<js.length;i++){const c=js[i];if(c==='\\'){o+=c+js[++i];continue}
    if(fim==='`'&&c==='$'&&js[i+1]==='{'){o+='${';i+=2;pilha.push('{');return false}
    if(c==='/'&&js[i+1]==='/'){o+='\\/\\/';i++;continue}o+=c;if(c===fim){i++;return true}}return true};
  while(i<js.length){const c=js[i],d=js[i+1];
    if(c==='/'&&d==='/'){while(i<js.length&&js[i]!=='\n')i++;continue}
    if(c==='/'&&d==='*'){i=js.indexOf('*/',i)+2;continue}
    if(c==='"'||c==="'"||c==='`'){o+=c;i++;if(texto(c)&&true)ant='a';else ant='{';continue}
    // uma barra depois de operador começa uma expressão regular
    if(c==='/'&&(/[(,=:[!&|?{};+\-*%<>~^\n]/.test(ant)||ant===''||/(?:return|typeof|case)$/.test(o.trimEnd()))){let cl=false;o+=c;i++;for(;i<js.length;i++){const x=js[i];o+=x;if(x==='\\'){o+=js[++i];continue}if(x==='[')cl=true;else if(x===']')cl=false;else if(x==='/'&&!cl){i++;break}}ant='a';continue}
    if(c==='{')pilha.push('(');
    if(c==='}'){const t=pilha.pop();o+=c;i++;if(t==='{'){if(!texto('`'))ant='{';else ant='a'}else ant='}';continue}
    // linha vazia só sai do código, nunca de dentro de um texto
    if(c==='\n'&&/\n[ \t]*$/.test(o)){o=o.replace(/[ \t]+$/,'');i++;continue}
    o+=c;i++;if(!/\s/.test(c))ant=c}
  return o.trim()}

function gera(){
  let h=ler('editor.html');
  h=h.replace(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g,(_,src,cod)=>{const js=limpa(src?ler(src):cod);new vm.Script(js,{filename:src||'editor.html'});return'<script>\n'+js+'\n</script>'});
  h=h.replace('<head>',()=>'<head><!-- Gerado por gas.js: não edite. Mude o editor e rode node gas.js -->');
  return{'index.html':h,
    'Code.js':`// Gerado por gas.js: não edite. Só entrega a página do editor.
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Arc23')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
`,'appsscript.json':JSON.stringify({timeZone:'America/Sao_Paulo',exceptionLogging:'STACKDRIVER',runtimeVersion:'V8',webapp:{access:'DOMAIN',executeAs:'USER_DEPLOYING'}},null,2)+'\n'}}

module.exports={limpa,gera};
if(require.main===module){
  const pasta=path.join(__dirname,'gas'),arqs=gera(),velhos=Object.entries(arqs).filter(([f,t])=>{try{return fs.readFileSync(path.join(pasta,f),'utf8')!==t}catch{return true}}).map(([f])=>f);
  if(process.argv.includes('--check')){if(velhos.length){console.error(`Outdated in gas/: ${velhos.join(', ')}. Run node gas.js and commit.`);process.exit(1)}console.log('gas/ is up to date.')}
  else{fs.mkdirSync(pasta,{recursive:true});for(const[f,t]of Object.entries(arqs))fs.writeFileSync(path.join(pasta,f),t);console.log(`Wrote gas/: ${Object.keys(arqs).join(', ')}`)}
}
