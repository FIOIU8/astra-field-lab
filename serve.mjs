import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port=Number(process.argv[2] || 18763);
if(!Number.isInteger(port) || port<1 || port>65535)throw new Error('Use a port between 1 and 65535.');
const paths=new Map([
  ['/','index.html'],['/index.html','index.html'],['/styles.css','styles.css'],
  ...['scenes','renderer','app'].map(name=>[`/js/${name}.js`,`js/${name}.js`]),
  ...['mark.svg','snow.webp','rain.webp','sand.webp'].map(name=>[`/assets/${name}`,`assets/${name}`])
]);
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'text/javascript; charset=utf-8',webp:'image/webp',svg:'image/svg+xml'};
createServer(async (req,res)=>{
  const key=req.url?.split('?')[0], file=paths.get(key);
  if(req.method!=='GET' && req.method!=='HEAD'){
    res.writeHead(405,{Allow:'GET, HEAD'}).end();return;
  }
  if(!file){res.writeHead(404).end('Not found');return;}
  try{
    const data=await readFile(new URL(file,import.meta.url));
    res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Content-Length':data.length,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(500).end('Asset unavailable');}
}).on('error',error=>{
  if(error.code==='EADDRINUSE')console.error(`Port ${port} is in use. Run node serve.mjs with a different port.`);
  else console.error(error);
  process.exitCode=1;
}).listen(port,'127.0.0.1',()=>console.log(`Astra Field Lab: http://127.0.0.1:${port}`));
