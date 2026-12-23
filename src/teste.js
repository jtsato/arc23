// node --test teste.js
const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process'),D=require('./desenho.js');
const ex=path.join(__dirname,'example/arquitetura.arc'),tmp=()=>fs.mkdtempSync(path.join(os.tmpdir(),'arc23-'));
const cli=(...a)=>spawnSync('node',[path.join(__dirname,'cli.js'),...a],{encoding:'utf8'});
test('uma imagem por nível, sempre igual',()=>{
  const d=tmp();assert.equal(cli(ex,d).status,0);
  assert.deepEqual(fs.readdirSync(d).sort(),['overview.svg','store-orders.svg','store.svg']);
  assert.match(cli(ex,d).stdout,/unchanged .*store\.svg/);assert.equal(cli(ex,d,'--check').status,0)});
test('conferir acusa imagem desatualizada e nível removido some',()=>{
  const d=tmp(),m=path.join(d,'m.arc'),s=path.join(d,'s');fs.writeFileSync(m,'a = sistema "A" {\n b = banco "B"\n}');cli(m,s);
  fs.writeFileSync(path.join(s,'minha.svg'),'<svg/>');fs.writeFileSync(m,'a = sistema "A"');
  assert.equal(cli(m,s,'--check').status,1);cli(m,s);assert.deepEqual(fs.readdirSync(s).sort(),['minha.svg','overview.svg'])});
test('erro aponta a linha e falha a pipeline',()=>{
  const m=path.join(tmp(),'m.arc');fs.writeFileSync(m,'a = web "A"\na -> naoexiste');const r=cli(m,tmp());
  assert.equal(r.status,1);assert.match(r.stderr,/:2: "naoexiste" is not defined/)});
test('ligação sobe para a caixa visível',()=>{
  const M=D.parse('a = web "A"\ns = sistema "S" {\n b = servico "B"\n}\na -> s.b "x"'),S=D.montar(M,'');
  assert.deepEqual(S.edges.map(e=>[e.a,e.b]),[['a','s']])});
test('texto do modelo não vira marcação',()=>assert.ok(!D.svg(D.parse('a = web "<script>x</script>"'),'').includes('<script')));
test('estilo C4 mostra tipo, tecnologia e dono pela cor',()=>{
  const M=D.parse('u = pessoa "U"\ns = sistema "S" {\n b = cloudsql "B" "Dados"\n}\ne = externo "E"\nu -> s.b "Lê" "SQL"\ns.b --> e "Avisa"'),c=D.cores(M),x=D.svg(M,'s','auto','c4');
  for(const t of['[Person]','[Container: Cloud SQL]','[Software System]','[SQL]','[async]','Containers: S'])assert.ok(x.includes(t),t);
  assert.equal(c('s.b'),c('s'));assert.equal(new Set([c('u'),c('s'),c('e')]).size,3)});
const DICA='u = pessoa "U"\ns = sistema "S" {\n a = web "A"\n b = servico "B"\n c = banco "C"\n a -> b "x"\n b -> c "y"\n#\n}\ne = externo "E"\nu -> s.a\ns.b -> e';
const acha=(S,i)=>S.nodes.find(n=>n.id===i);
test('dica põe a caixa no lugar e a seta troca de lado',()=>{
  for(const est of D.ESTILOS)for(const dir of['horizontal','vertical']){
    const S=D.montar(D.parse(DICA.replace('#',' c abaixo-de b\n b direita-de a')),'s',1200,750,dir,est),b=acha(S,'s.b'),c=acha(S,'s.c'),a=acha(S,'s.a');
    assert.ok(Math.abs(b.x-c.x)<1&&c.y>=b.y+D.H+100&&b.x>=a.x+D.W+150&&Math.abs(a.y-b.y)<1);
    const p=S.edges.find(e=>e.a==='s.b'&&e.b==='s.c').pts,q=S.edges.find(e=>e.a==='s.a').pts;
    assert.ok(p[0][1]>b.y+D.H-20&&p.at(-1)[1]<c.y+20,'sai por baixo, chega por cima');assert.ok(q[0][0]>a.x+D.W-30&&q.at(-1)[0]<b.x+30,'sai pela direita, chega pela esquerda')}});
test('caixa de fora continua fora da moldura',()=>{for(const l of Object.keys({abaixo:1,acima:1,direita:1,esquerda:1})){const S=D.montar(D.parse(DICA.replace('#',` e ${l}-de b`)),'s'),e=acha(S,'e'),f=S.fr;assert.ok(e.x>f[2]||e.x+D.W<f[0]||e.y>f[3]||e.y+D.H<f[1],l)}});
test('dicas erradas apontam a linha',()=>{const er=t=>{try{D.parse(DICA.replace('#',t));return''}catch(e){return e.line+': '+e.m}};
  assert.match(er(' a abaixo-de b\n b abaixo-de a'),/lines 8 and 9 contradict/);assert.match(er(' a abaixo-de b\n a acima-de c'),/^9: .*line 8/);assert.match(er(' a abaixo-de e'),/outer one/);assert.match(er(' a abaixo-de zz'),/is not defined/)});
test('direção escrita no modelo vale sobre o tamanho da tela',()=>{const M=D.parse(DICA.replace('#',' direcao vertical'));assert.equal(D.montar(M,'s',3000,300).LR,false);assert.equal(D.montar(M,'s',300,3000).LR,false)});
const com=c=>{const d=tmp();for(const f of['cli.js','desenho.js'])fs.copyFileSync(path.join(__dirname,f),path.join(d,f));if(c!==null)fs.writeFileSync(path.join(d,'colors.js'),`module.exports=${c}`);fs.writeFileSync(path.join(d,'m'),'a = auth "A"\nb = banco "B"\na --> b');
  const r=spawnSync('node',[path.join(d,'cli.js'),path.join(d,'m'),path.join(d,'s')],{encoding:'utf8'});return{r,x:r.status?'':fs.readFileSync(path.join(d,'s/overview.svg'),'utf8')}};
test('colors.js muda cor e papel, e a legenda acompanha',()=>{
  const p=com(null);assert.equal(p.r.status,0);assert.ok(p.x.includes('Entry')&&!p.x.includes('Support'));
  const{x}=com("{sketch:{data:'#00ffcc',support:'yellow'},roles:{auth:'support'}}");assert.ok(x.includes('#00ffcc')&&x.includes('#ffd43b')&&x.includes('Support')&&!x.includes('Entry'))});
test('cor errada para a pipeline com uma mensagem clara',()=>{const{r}=com("{sketch:{data:'verdinho',dado:'blue'}}");assert.equal(r.status,1);assert.match(r.stderr,/"verdinho" in sketch\.data/);assert.match(r.stderr,/"dado" in sketch/)});
test('português e inglês dão o mesmo diagrama, e a tradução não mexe em títulos nem nomes',()=>{
  const pt='título "Banco"  // titulo\nbanco = pessoa "pessoa = fila"\ns = sistema "S" {\n f = fila "F"\n g = serviço "G"\n f -> g "banco"\n direcao vertical\n g abaixo-de f\n}\nbanco -> s.f',en=D.emIngles(pt);
  assert.equal(en,'title "Banco"  // titulo\nbanco = person "pessoa = fila"\ns = system "S" {\n f = queue "F"\n g = service "G"\n f -> g "banco"\n direction vertical\n g below f\n}\nbanco -> s.f');
  for(const e of D.ESTILOS)assert.equal(D.svg(D.parse(pt),'s','auto',e),D.svg(D.parse(en),'s','auto',e));assert.equal(D.emIngles(en),en);
  for(const[l,c]of Object.entries({above:'acima',below:'abaixo','right-of':'direita','left-of':'esquerda'}))assert.equal(D.parse(`a = web "A"\nb = web "B"\na ${l} b`).dicas[0].lado,c)});
test('imagem do C4 não mistura idiomas',()=>{const M=D.parse(fs.readFileSync(ex,'utf8'));for(const lv of D.niveis(M))assert.doesNotMatch(D.svg(M,lv,'auto','c4'),/Pessoas?[\]<]|Contêiner|Componente|Sistema de|Ligação|assíncrono|Contexto|Fila|Banco de dados</)});
test('texto de seta não fica atrás de caixa nem em cima de outro texto nos exemplos',()=>{for(const arq of['arquitetura','agente-sempre-ativo']){const M=D.parse(fs.readFileSync(path.join(__dirname,'example',arq+'.arc'),'utf8'));for(const est of D.ESTILOS)for(const dir of['horizontal','vertical'])for(const lv of D.niveis(M)){const S=D.montar(M,lv,1200,750,dir,est);
  for(const e of S.edges){const w=Math.max(...e.text.map((t,i)=>t.length*(i>=e.text.length-e.np?3.1:3.6))),h=e.text.length*8;for(const n of S.nodes)assert.ok(!(e.lp[0]+w>n.x&&e.lp[0]-w<n.x+D.W&&e.lp[1]+h>n.y&&e.lp[1]-h<n.y+D.H),`${est} ${dir} ${lv}: ${e.text.join(' ')}`);e.cx=[w,h]}
  S.edges.forEach((a,i)=>S.edges.slice(i+1).forEach(b=>assert.ok(!(Math.abs(a.lp[0]-b.lp[0])<a.cx[0]+b.cx[0]&&Math.abs(a.lp[1]-b.lp[1])<a.cx[1]+b.cx[1]),`${est} ${dir} ${lv}: ${a.text.join(' ')} x ${b.text.join(' ')}`)))}}});
const DONO='loja = system "Loja" {\n  api = service "API" { // porta\n    r = rules "R"\n  }\n  db = database "Banco" "B"\n  api.r -> db "Lê o" "SQL"\n  direction vertical\n  db below api\n}\npag = external "Pag"\nloja.db --> pag "Avisa o"';
test('mudar de dono leva as ligações, mantém o tipo e tira a dica antiga',()=>{
  const q=D.mover(DONO,'loja.db',''),M=D.parse(q.src);assert.deepEqual([q.id,q.setas,q.dicas],['db',2,1]);assert.equal(M.nodes.get('db').kind,'database');assert.equal(D.tipoC4(M,M.nodes.get('db')),'Software System');
  assert.deepEqual(M.rels.map(r=>[r.a,r.b,r.dash,r.label]),[['loja.api.r','db',false,'Lê o'],['db','pag',true,'Avisa o']]);
  const v=D.parse(D.mover(q.src,'db','loja').src);assert.deepEqual(v.rels.map(r=>[r.a,r.b]),[['loja.api.r','loja.db'],['loja.db','pag']]);
  const x=D.mover(DONO,'loja.api','');assert.match(x.src,/^api = service "API" \{ \/\/ porta\n  r = rules/m);assert.ok(D.parse(x.src).nodes.has('api.r'));
  assert.ok(D.parse(D.mover(DONO,'pag','loja.db').src).nodes.has('loja.db.pag'),'abre uma caixa que não tinha nada dentro')});
test('mudar de dono não confunde caixas de mesmo nome',()=>{
  const s='a = system "A" {\n  db = database "Um"\n  x = service "X"\n  x -> db\n}\ndb = database "Dois"\na.x -> db',q=D.mover(s,'a.db',''),M=D.parse(q.src);assert.notEqual(q.id,'db');assert.equal(M.nodes.get(q.id).title,'Um');assert.deepEqual(M.rels.map(r=>M.nodes.get(r.b).title),['Um','Um'].map((_,i)=>['Um',D.parse(s).nodes.get(D.parse(s).rels[1].b).title][i]));
  assert.throws(()=>D.mover(s,'a','a.x'),e=>/inside itself/.test(e.m));assert.throws(()=>D.mover('p = person "P"\ns = system "S"','p','s'),e=>/people/.test(e.m))});
test('linha nova na própria coluna e abaixo de duas caixas',()=>{
  const b='s = system "S" {\n a = web "A"\n b = service "B"\n c = database "C"\n d = database "D"\n a -> b\n b -> c\n b -> d\n#}',S0=D.montar(D.parse(b.replace('#','')),'s',1200,750,'horizontal');
  for(const est of D.ESTILOS){const S=D.montar(D.parse(b.replace('#',' b below d own-column\n')),'s',1200,750,'horizontal',est),x=acha(S,'s.b'),d=acha(S,'s.d');assert.ok(Math.abs(x.x-acha(S0,'s.b').x)<1&&x.y>=d.y+D.H+50,'desce sem trocar de coluna');assert.ok(S.fr[3]>x.y+D.H,'a moldura cresce')}
  const S=D.montar(D.parse(b.replace('#',' b below a, c, d\n')),'s',1200,750,'horizontal'),x=acha(S,'s.b');assert.ok(Math.abs(x.x-acha(S,'s.a').x)<1&&['s.a','s.c','s.d'].every(i=>x.y>=acha(S,i).y+D.H+50));
  assert.throws(()=>D.parse(b.replace('#',' b below c own-row\n')),e=>/own-column/.test(e.m));assert.throws(()=>D.parse(b.replace('#',' b below c, d\n d below b\n')),e=>/contradict/.test(e.m))});
test('caixa solta não esconde quem se liga só a ela',()=>{
  const s='app = system "App" {\n  run = service "Run"\n  proxy = auth "Proxy"\n  run -> proxy\n}\nout = external "Out"\nfar = external "Far"\napp.proxy -> out\nout -> far',M=D.parse(D.mover(s,'app.proxy','').src);
  for(const est of D.ESTILOS)for(const dir of['horizontal','vertical']){const S=D.montar(M,'app',1200,750,dir,est),ids=S.nodes.map(n=>n.id).sort();assert.deepEqual(ids,['app.run','out','proxy']);assert.ok(S.edges.some(e=>e.a==='proxy'&&e.b==='out'));
    const p=acha(S,'proxy'),o=acha(S,'out');assert.ok(Math.abs(p.x-o.x)>=D.W||Math.abs(p.y-o.y)>=D.H)}});
test('título do Esboço no centro, sem fundo na moldura',()=>{const x=D.svg(D.parse(fs.readFileSync(ex,'utf8')),'store','horizontal','sketch');assert.match(x,/rx="34" fill="none"/);assert.match(x,/text-anchor="middle" font-size="22"[^>]*fill="#f2f2f2"[^>]*>Loja na GCP</)});
test('repetir o produto da GCP na tecnologia não duplica',()=>{const t=x=>D.parse(`a = cloudrun "A" "" "${x}"`).nodes.get('a').tech;assert.equal(t('Cloud Run'),'Cloud Run');assert.equal(t('Java'),'Cloud Run, Java')});
test('caixa ligada só ao sistema inteiro fica pendente e não entra na imagem',()=>{
  const b='s = system "S" {\n  a = web "A"\n}\nx = ai "Modelo X"\nu = person "U"\ns -> x\nu -> s.a\nu -> s',M=D.parse(b),S=D.montar(M,'s');
  assert.deepEqual(S.pend.map(p=>[p.id,p.rs.length]),[['x',1]]);assert.ok(!D.svg(M,'s').includes('Modelo X'));assert.equal(D.montar(M,'').pend.length,0);
  const N=D.parse(b.replace('s -> x','s.a -> x'));assert.equal(D.montar(N,'s').pend.length,0);assert.ok(D.svg(N,'s').includes('Modelo X'))});
test('a cópia para o Apps Script está em dia e se comporta igual',()=>{
  const G=require('./gas.js'),r=spawnSync('node',[path.join(__dirname,'gas.js'),'--check'],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const js=[...G.gera()['index.html'].matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.equal(js.length,3);for(const j of js)assert.doesNotMatch(j,/\/\//,'o Google trata // como comentário dentro de texto');
  const m={exports:{}};new Function('module','require',js[1])(m,f=>f==='./colors.js'?require('./colors.js'):require(f));const M=D.parse(fs.readFileSync(ex,'utf8'));for(const e of D.ESTILOS)for(const l of D.niveis(M))assert.equal(m.exports.svg(M,l,'auto',e),D.svg(M,l,'auto',e));
  const exemplo=t=>new Function('return '+t.match(/const EXEMPLO=(`[\s\S]*?`);/)[1])();assert.equal(exemplo(js[2]),exemplo(fs.readFileSync(path.join(__dirname,'editor.html'),'utf8')))});
test('imagens feitas com o nome antigo ainda são atualizadas',()=>{const d=tmp();fs.writeFileSync(path.join(d,'overview.svg'),'<svg><!-- gerado por niveis: x --></svg>');fs.writeFileSync(path.join(d,'velho.svg'),'<svg><!-- gerado por niveis: x --></svg>');assert.equal(cli(ex,d).status,0);assert.ok(!fs.existsSync(path.join(d,'velho.svg')));assert.match(fs.readFileSync(path.join(d,'overview.svg'),'utf8'),/generated by arc23/)});
test('mudar de dono em modelos sorteados: as mesmas caixas e ligações, na ida e na volta',()=>{
  let s=1,n=0;const R=k=>{s=s*48271%2147483647;return s%k},pai=i=>i.includes('.')?i.slice(0,i.lastIndexOf('.')):'';
  for(let t=0;t<400;t++){const ids=[],L=[],gera=(p,d,r)=>{const u=[];for(const c of'abcde')if(R(3)){const i=(p?p+'.':'')+c,k=!d&&!R(4)?'person':['service','database','system'][R(3)];ids.push(i);u.push(c);if(k!=='person'&&d<2&&R(2)){L.push(`${r}${c} = ${k} "T${i}" { // x`);gera(i,d+1,r+'  ');L.push(r+'}')}else L.push(`${r}${c} = ${k} "T${i}"`)}if(p&&u.length>1&&R(2))L.push(`${r}${u[0]} below ${u[1]}`,`${r}${u[1]} --> ${u[0]} "l"`)};
    gera('',0,'');for(let i=0;i<6&&ids.length>1;i++){const a=ids[R(ids.length)],b=ids[R(ids.length)];if(a!==b)L.push(`${a} -> ${b} "r${i}"`)}
    const src=L.join('\n'),M=D.parse(src),pode=[''].concat(ids.filter(i=>M.nodes.get(i).kind!=='person')),x=ids[R(ids.length)];if(!x||M.nodes.get(x).kind==='person')continue;const alvos=pode.filter(i=>i!==x&&!i.startsWith(x+'.')),q=D.mover(src,x,alvos[R(alvos.length)]),N=D.parse(q.src);
    const setas=K=>K.rels.map(r=>[K.nodes.get(r.a).title,K.nodes.get(r.b).title,r.label,r.dash]+'').sort();assert.deepEqual(setas(N),setas(M));assert.deepEqual([...N.nodes.values()].map(c=>c.title+c.kind).sort(),[...M.nodes.values()].map(c=>c.title+c.kind).sort());
    assert.deepEqual(setas(D.parse(D.mover(q.src,q.id,pai(x)).src)),setas(M));n++}
  assert.ok(n>200)});
test('texto de seta muito longo não encosta em caixa nem sai da imagem',()=>{const M=D.parse('a = web "A"\nb = web "B"\na -> b "Encaminha cada pagamento já validado e com o câmbio calculado para o" "gRPC com mTLS, porta 8443, tempo máximo de 2 segundos"');for(const e of D.ESTILOS){const S=D.montar(M,'',1200,750,'vertical',e),q=S.edges[0],h=q.text.length*8,[a,b]=S.nodes;assert.ok(q.lp[1]-h>a.y+D.H&&q.lp[1]+h<b.y)}});
